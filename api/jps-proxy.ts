const jpsCache = new Map<string, { body: any; expires: number }>();

export interface JpsStationReading {
  stationId: string;
  stationName: string;
  district: string;
  mainBasin: string;
  subBasin: string;
  lastUpdated: string;
  waterLevelM: number | null;
  thresholds: {
    normalM: number | null;
    alertM: number | null;
    warningM: number | null;
    dangerM: number | null;
  };
  exceedanceTier: 'Normal' | 'Alert' | 'Warning' | 'Danger';
}

function parseNumberOrNull(raw: string | undefined): number | null {
  if (!raw || raw === '-' || raw.includes('Off')) return null;
  const n = parseFloat(raw.replace(/[^0-9.-]/g, ''));
  return isNaN(n) ? null : n;
}

export function parseJpsHtmlTable(html: string): JpsStationReading[] {
  const stations: JpsStationReading[] = [];
  const rowMatches = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];

  for (const row of rowMatches) {
    const cells = [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) =>
      m[1]
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    );

    // Data rows have 12 columns: [No, StationID, StationName, District, MainBasin, SubBasin, LastUpdated, WaterLevel, Normal, Alert, Warning, Danger]
    if (cells.length >= 11 && /^\d+$/.test(cells[0])) {
      const waterLevelM = parseNumberOrNull(cells[7]);
      const normalM = parseNumberOrNull(cells[8]);
      const alertM = parseNumberOrNull(cells[9]);
      const warningM = parseNumberOrNull(cells[10]);
      const dangerM = parseNumberOrNull(cells[11]);

      let exceedanceTier: 'Normal' | 'Alert' | 'Warning' | 'Danger' = 'Normal';
      if (waterLevelM != null) {
        if (dangerM != null && waterLevelM >= dangerM) exceedanceTier = 'Danger';
        else if (warningM != null && waterLevelM >= warningM) exceedanceTier = 'Warning';
        else if (alertM != null && waterLevelM >= alertM) exceedanceTier = 'Alert';
      }

      stations.push({
        stationId: cells[1],
        stationName: cells[2],
        district: cells[3],
        mainBasin: cells[4],
        subBasin: cells[5],
        lastUpdated: cells[6],
        waterLevelM,
        thresholds: {
          normalM,
          alertM,
          warningM,
          dangerM,
        },
        exceedanceTier,
      });
    }
  }

  return stations;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const stateCode = String(req.query.state || 'JHR').toUpperCase().replace(/[^A-Z]/g, '');
  const cacheKey = `jps_${stateCode}`;
  const cached = jpsCache.get(cacheKey);
  if (cached && Date.now() < cached.expires) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Cache', 'HIT');
    res.json(cached.body);
    return;
  }

  const jpsUrl = `https://publicinfobanjir.water.gov.my/aras-air/data-paras-air/aras-air-data/?state=${stateCode}&district=ALL&station=ALL&lang=en`;

  try {
    const response = await fetch(jpsUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) HABWatch/2.0 (Marine Hydrological Telemetry)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      res.status(response.status).json({
        error: `JPS PublicInfobanjir returned status ${response.status}`,
      });
      return;
    }

    const html = await response.text();
    const stations = parseJpsHtmlTable(html);

    const payload = {
      source: 'JPS Malaysia (Jabatan Pengairan dan Saliran) PublicInfobanjir Live Telemetry',
      endpoint: jpsUrl,
      state: stateCode,
      fetchedAt: new Date().toISOString(),
      stationCount: stations.length,
      stations,
    };

    if (stations.length > 0) {
      jpsCache.set(cacheKey, { body: payload, expires: Date.now() + 1000 * 60 * 15 });
    }

    res.setHeader('Content-Type', 'application/json');
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      error: 'Failed to fetch from JPS Malaysia PublicInfobanjir',
      details: error?.message || 'Unknown error',
    });
  }
}
