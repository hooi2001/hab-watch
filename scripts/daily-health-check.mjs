/**
 * Automated Daily Live Health & Data Integrity Check (RM 0)
 *
 * Verifies:
 *  1. Live Vercel production site responds HTTP 200
 *  2. Live NOAA ERDDAP snapshot JSON is valid, non-empty, and fresh (<= 48h)
 *  3. Core open-access upstream APIs & Vercel proxies respond HTTP 200
 */

const SITE_URL = (process.env.HEALTH_SITE_URL || 'https://hab-watch.vercel.app').replace(/\/$/, '');
const MAX_SNAPSHOT_AGE_HOURS = Number(process.env.MAX_SNAPSHOT_AGE_HOURS || 48);

async function checkEndpoint(name, url, critical = true) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'HABWatch-HealthAudit/1.0' },
    });
    const ms = Date.now() - t0;
    if (!res.ok) {
      const msg = `${name}: HTTP ${res.status} (${ms}ms) -> ${url}`;
      if (critical) {
        console.error(`[FAIL] ${msg}`);
        return { ok: false, critical: true, msg };
      }
      console.warn(`[WARN] ${msg}`);
      return { ok: false, critical: false, msg };
    }
    const text = await res.text();
    console.log(`[PASS] ${name}: HTTP ${res.status} (${text.length} bytes, ${ms}ms)`);
    return { ok: true, critical, text };
  } catch (err) {
    const ms = Date.now() - t0;
    const msg = `${name}: ${err?.message || err} (${ms}ms)`;
    if (critical) {
      console.error(`[FAIL] ${msg}`);
      return { ok: false, critical: true, msg };
    }
    console.warn(`[WARN] ${msg}`);
    return { ok: false, critical: false, msg };
  }
}

async function main() {
  console.log(`=== HAB Watch Daily Health Audit (${new Date().toISOString()}) ===`);
  console.log(`Target Site: ${SITE_URL}\n`);

  const failures = [];

  // 1. Live Vercel Site
  const siteRes = await checkEndpoint('Live Vercel Site', SITE_URL, true);
  if (!siteRes.ok) failures.push(siteRes.msg);

  // 2. Live NOAA ERDDAP Snapshot Freshness & Integrity
  const snapRes = await checkEndpoint(
    'Live NOAA ERDDAP Snapshot JSON',
    `${SITE_URL}/data/verified-erddap-snapshot.json`,
    true
  );
  if (!snapRes.ok) {
    failures.push(snapRes.msg);
  } else {
    try {
      const snap = JSON.parse(snapRes.text);
      const genMs = Date.parse(snap.generatedAt || '');
      const ageHours = isNaN(genMs) ? Infinity : (Date.now() - genMs) / (1000 * 60 * 60);
      const allMyRows = snap?.sectors?.['all-malaysia']?.chlaRows?.length || 0;
      const sectorCount = Object.keys(snap?.sectors || {}).length;

      if (sectorCount < 6 || allMyRows < 10) {
        const msg = `Snapshot integrity issue: sectors=${sectorCount}, all-malaysia chlaRows=${allMyRows}`;
        console.error(`[FAIL] ${msg}`);
        failures.push(msg);
      } else if (ageHours > MAX_SNAPSHOT_AGE_HOURS) {
        const msg = `Snapshot stale: generatedAt=${snap.generatedAt} (${ageHours.toFixed(1)}h > ${MAX_SNAPSHOT_AGE_HOURS}h limit)`;
        console.error(`[FAIL] ${msg}`);
        failures.push(msg);
      } else {
        console.log(
          `[PASS] Snapshot Freshness & Integrity: generatedAt=${snap.generatedAt} (${ageHours.toFixed(1)}h old, ${sectorCount} sectors, ${allMyRows} national Chl-a rows)`
        );
      }
    } catch (e) {
      const msg = `Snapshot JSON parse error: ${e?.message || e}`;
      console.error(`[FAIL] ${msg}`);
      failures.push(msg);
    }
  }

  // 3. Core Open-Access Upstream APIs (critical)
  const coreChecks = [
    [
      'Open-Meteo Weather Forecast (7-day NWP)',
      'https://api.open-meteo.com/v1/forecast?latitude=1.45&longitude=103.8&daily=precipitation_sum,wind_speed_10m_mean&forecast_days=3&timezone=Asia%2FSingapore',
      true,
    ],
    [
      'Open-Meteo Marine (Waves & Surface Currents)',
      'https://marine-api.open-meteo.com/v1/marine?latitude=1.45&longitude=103.8&daily=wave_height_max&forecast_days=3&timezone=Asia%2FSingapore',
      true,
    ],
    [
      'Open-Meteo GloFAS (River Discharge)',
      'https://flood-api.open-meteo.com/v1/flood?latitude=1.48&longitude=103.78&daily=river_discharge&forecast_days=3',
      true,
    ],
    [
      'Open-Meteo CAMS Air Quality (Haze)',
      'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=1.45&longitude=103.8&hourly=pm2_5&forecast_days=1',
      false,
    ],
    [
      'NEA Singapore 5-Min Coastal Wind',
      'https://api-open.data.gov.sg/v2/real-time/api/wind-speed',
      false,
    ],
    [
      'Vercel JPS Malaysia River Proxy (JHR)',
      `${SITE_URL}/api/jps-proxy?state=JHR`,
      false,
    ],
    [
      'Vercel NASA ASF Sentinel-1 SAR Proxy',
      `${SITE_URL}/api/asf-proxy?lat=1.45&lon=103.8&daysBack=14`,
      false,
    ],
  ];

  for (const [name, url, critical] of coreChecks) {
    const r = await checkEndpoint(name, url, critical);
    if (!r.ok && r.critical) failures.push(r.msg);
  }

  console.log('\n=== SUMMARY ===');
  if (failures.length > 0) {
    console.error(`CRITICAL FAILURES (${failures.length}):`);
    for (const f of failures) console.error(` - ${f}`);
    process.exit(1);
  }
  console.log('ALL CRITICAL LIVE CHECKS PASSED (100% HEALTHY).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
