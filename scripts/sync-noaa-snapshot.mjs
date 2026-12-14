import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';

const SECTORS = [
  { id: 'all-malaysia', bbox: { minLat: 0.80, maxLat: 7.60, minLon: 99.50, maxLon: 119.50 }, chlaStride: 14, sstStride: 35 },
  { id: 'peninsular-west-north', bbox: { minLat: 4.10, maxLat: 6.75, minLon: 99.50, maxLon: 101.20 }, chlaStride: 2, sstStride: 10 },
  { id: 'peninsular-west-central', bbox: { minLat: 1.90, maxLat: 4.10, minLon: 100.50, maxLon: 102.60 }, chlaStride: 2, sstStride: 10 },
  { id: 'johor-straits', bbox: { minLat: 1.15, maxLat: 2.65, minLon: 103.30, maxLon: 104.55 }, chlaStride: 1, sstStride: 8 },
  { id: 'peninsular-east', bbox: { minLat: 2.65, maxLat: 6.35, minLon: 102.00, maxLon: 104.60 }, chlaStride: 3, sstStride: 12 },
  { id: 'sarawak-waters', bbox: { minLat: 1.40, maxLat: 5.10, minLon: 109.50, maxLon: 115.50 }, chlaStride: 4, sstStride: 15 },
  { id: 'sabah-west-labuan', bbox: { minLat: 5.00, maxLat: 7.30, minLon: 115.00, maxLon: 117.10 }, chlaStride: 2, sstStride: 10 },
  { id: 'sabah-east-sulu-celebes', bbox: { minLat: 4.00, maxLat: 7.50, minLon: 117.10, maxLon: 119.50 }, chlaStride: 3, sstStride: 12 },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchIpv4Json(url) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(30000),
    headers: {
      'User-Agent': 'HABPrediction-Sync/2.2 (NOAA CoastWatch ERDDAP Multi-Tier Satellite Verifier)',
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} from ${url}: ${body.slice(0, 120)}`);
  }
  return res.json();
}

async function run() {
  const now = new Date();
  const outDir = path.resolve('public/data');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'verified-erddap-snapshot.json');

  let existingSnapshot = { sectors: {} };
  if (fs.existsSync(outPath)) {
    try {
      existingSnapshot = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    } catch {
      existingSnapshot = { sectors: {} };
    }
  }

  const snapshot = {
    generatedAt: now.toISOString(),
    source: 'NOAA CoastWatch ERDDAP Multi-Tier Satellite Ingestion (NOAA-20 VIIRS + NESDIS + MODIS Aqua + JPL MUR SST)',
    sectors: {},
  };

  for (const s of SECTORS) {
    const b = s.bbox;
    const prevSector = existingSnapshot?.sectors?.[s.id] || {};
    console.log(`\nFetching real NOAA satellite passes for ${s.id}...`);

    // Multi-tier satellite optical telemetry using fast ERDDAP relative index (last-5..last)
    // to prevent NOAA NetCDF worker 503 timeouts:
    const chlaUrls = [
      `https://coastwatch.noaa.gov/erddap/griddap/noaacwN20VIIRSchlaDaily.json?chlor_a[(last-5):1:(last)][(0.0):1:(0.0)][(${b.maxLat}):${s.chlaStride}:(${b.minLat})][(${b.minLon}):${s.chlaStride}:(${b.maxLon})]`,
      `https://coastwatch.noaa.gov/erddap/griddap/noaacwNPPVIIRSchlaDaily.json?chlor_a[(last-5):1:(last)][(0.0):1:(0.0)][(${b.maxLat}):${s.chlaStride}:(${b.minLat})][(${b.minLon}):${s.chlaStride}:(${b.maxLon})]`,
      `https://coastwatch.pfeg.noaa.gov/erddap/griddap/erdMH1chla8day_R2022NRT.json?chlorophyll[(last-1):1:(last)][(${b.maxLat}):${s.chlaStride}:(${b.minLat})][(${b.minLon}):${s.chlaStride}:(${b.maxLon})]`,
    ];

    const blendedStride = Math.max(1, Math.round(s.sstStride / 5));
    const sstUrls = [
      `https://coastwatch.pfeg.noaa.gov/erddap/griddap/nesdisBLENDEDsstDaily.json?analysed_sst[(last-3):1:(last)][(${b.minLat}):${blendedStride}:(${b.maxLat})][(${b.minLon}):${blendedStride}:(${b.maxLon})]`,
      `https://coastwatch.pfeg.noaa.gov/erddap/griddap/jplMURSST41.json?analysed_sst[(last)][(${b.minLat}):${s.sstStride}:(${b.maxLat})][(${b.minLon}):${s.sstStride}:(${b.maxLon})]`,
    ];

    // Keep only compact valid & latest day rows to keep snapshot file small and fast (< 400KB)
    // Seed with recent verified passes (last 14 days) from previous snapshot so a single NOAA
    // server timeout (e.g., pfeg MODIS 8-day hiccup) never wipes out previously verified recent data.
    const retentionCutoffIso = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];

    const chlaByDate = new Map();
    for (const prevRow of prevSector.chlaRows || []) {
      const dateKey = String(prevRow[0] || '').split('T')[0];
      if (dateKey && dateKey >= retentionCutoffIso && prevRow[3] != null) {
        if (!chlaByDate.has(dateKey)) chlaByDate.set(dateKey, []);
        chlaByDate.get(dateKey).push(prevRow);
      }
    }
    for (const u of chlaUrls) {
      try {
        await sleep(500); // Polite throttling to prevent ERDDAP 503 rate-limiting
        const j = await fetchIpv4Json(u);
        const rows = j?.table?.rows || [];
        for (const r of rows) {
          const dateKey = String(r[0]).split('T')[0];
          // Handle both 5-column (nesdis with altitude) and 4-column (erdMH1) formats
          const hasAltitude = r.length >= 5;
          const lat = Number(hasAltitude ? r[2] : r[1]);
          const lon = Number(hasAltitude ? r[3] : r[2]);
          const rawVal = hasAltitude ? r[4] : r[3];
          const val = rawVal != null ? Number(rawVal) : null;
          if (!chlaByDate.has(dateKey)) chlaByDate.set(dateKey, []);
          chlaByDate.get(dateKey).push([
            r[0],
            Number(lat.toFixed(4)),
            Number(lon.toFixed(4)),
            val != null && val > 0 && val <= 85 ? Number(val.toFixed(4)) : null,
          ]);
        }
      } catch (e) {
        console.warn(`  Warning on ${s.id} chla source:`, e.message);
      }
    }

    // Keep only dates that have at least 1 valid pixel, plus the latest 3 dates
    const sortedChlaDates = Array.from(chlaByDate.keys()).sort();
    const datesWithValid = sortedChlaDates.filter((d) =>
      chlaByDate.get(d).some((row) => row[3] !== null)
    );
    const keepChlaDates = new Set([
      ...datesWithValid.slice(-6),
      ...sortedChlaDates.slice(-3),
    ]);
    const compactChlaRows = [];
    const totalPixelsByDate = {};
    for (const d of Array.from(keepChlaDates).sort()) {
      const dayRows = chlaByDate.get(d) || [];
      // Deduplicate by coordinate (prefer non-null)
      const byCoord = new Map();
      for (const row of dayRows) {
        const key = `${row[1]},${row[2]}`;
        if (!byCoord.has(key) || (byCoord.get(key)[3] === null && row[3] !== null)) {
          byCoord.set(key, row);
        }
      }
      totalPixelsByDate[d] = Math.max(byCoord.size, prevSector.totalPixelsByDate?.[d] || 0);
      for (const row of byCoord.values()) {
        if (row[3] !== null) {
          compactChlaRows.push(row);
        }
      }
    }

    let compactSstRows = [];
    const sstByDate = new Map();
    for (const prevRow of prevSector.sstRows || []) {
      const dateKey = String(prevRow[0] || '').split('T')[0];
      if (dateKey && dateKey >= retentionCutoffIso && prevRow[3] != null) {
        if (!sstByDate.has(dateKey)) sstByDate.set(dateKey, []);
        sstByDate.get(dateKey).push(prevRow);
      }
    }
    for (const sstUrl of sstUrls) {
      try {
        await sleep(500);
        const sstJson = await fetchIpv4Json(sstUrl);
        const rows = sstJson?.table?.rows || [];
        for (const r of rows) {
          if (r[3] == null) continue;
          const dateKey = String(r[0]).split('T')[0];
          const rawSst = Number(r[3]);
          const sstC = rawSst > 200 ? Number((rawSst - 273.15).toFixed(2)) : Number(rawSst.toFixed(2));
          if (isNaN(sstC) || sstC < -2 || sstC > 42) continue;
          if (!sstByDate.has(dateKey)) sstByDate.set(dateKey, []);
          sstByDate.get(dateKey).push([
            r[0],
            Number(Number(r[1]).toFixed(4)),
            Number(Number(r[2]).toFixed(4)),
            sstC,
          ]);
        }
      } catch (e) {
        console.warn(`  Warning on ${s.id} sst source:`, e.message);
      }
    }
    const sortedSstDates = Array.from(sstByDate.keys()).sort().slice(-4);
    for (const d of sortedSstDates) {
      const byCoord = new Map();
      for (const row of sstByDate.get(d) || []) {
        byCoord.set(`${row[1]},${row[2]}`, row);
      }
      compactSstRows.push(...byCoord.values());
    }

    const finalChlaRows = compactChlaRows.length > 0 ? compactChlaRows : (prevSector.chlaRows || []);
    const finalSstRows = compactSstRows.length > 0 ? compactSstRows : (prevSector.sstRows || []);
    const finalTotalPixels = Object.keys(totalPixelsByDate).length > 0 ? totalPixelsByDate : (prevSector.totalPixelsByDate || {});

    console.log(
      `  -> ${s.id}: ${finalChlaRows.length} valid clear-sky chla pixels, ${finalSstRows.length} valid sst pixels`
    );

    snapshot.sectors[s.id] = {
      totalPixelsByDate: finalTotalPixels,
      chlaRows: finalChlaRows,
      sstRows: finalSstRows,
    };
  }

  fs.writeFileSync(outPath, JSON.stringify(snapshot));
  console.log(`\nSaved verified multi-tier satellite snapshot to ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
