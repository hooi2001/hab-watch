/**
 * Transboundary Johor Strait Ground-Truth Weather Assimilation
 * Source: National Environment Agency (NEA) Singapore via data.gov.sg v2 Open API
 *
 * Uses physical 5-minute coastal anemometers & rain gauges located 1–3 km across
 * the Johor Strait (Woodlands S104, Pulau Ubin S106, Tengah S23, Nanyang S44,
 * Sembawang S80, Punggol S81, Kranji S211) to anchor wind stagnation and rainfall
 * accuracy for the narrow 1–2 km Johor Strait aquaculture corridors.
 */

import { recordFetchAttempt } from './healthTracker';

export interface NeaStraitGroundTruth {
  date: string; // YYYY-MM-DD (SGT/MYT)
  timestamp: string;
  windSpeedMs: number | null; // Converted from knots (1 kt = 0.514444 m/s)
  rainfall5MinMm: number | null;
  windStationsUsed: string[];
  rainStationsUsed: string[];
  subBasin: 'west' | 'central' | 'east';
}

interface CachedNeaRaw {
  timestamp: number;
  windJson: any | null;
  rainJson: any | null;
}

const NEA_CACHE_TTL_MS = 1000 * 60 * 10; // 10 minutes
let neaCache: CachedNeaRaw | null = null;

const KNOTS_TO_MS = 0.514444;

const SUB_BASIN_WIND_STATIONS: Record<'west' | 'central' | 'east', string[]> = {
  west: ['S44', 'S23', 'S121'], // Nanyang Ave, Tengah, Old Choa Chu Kang (opp. Tg. Pelepas / Gelang Patah)
  central: ['S104', 'S109'], // Woodlands Ave 9 (1 km across Causeway from Stulang), Ang Mo Kio
  east: ['S106', 'S199'], // Pulau Ubin (opp. Pasir Gudang / Tg. Langsat / Sg. Johor), Changi
};

export function isJohorStraitCoordinate(lat: number, lon: number): boolean {
  return lat >= 1.25 && lat <= 1.56 && lon >= 103.50 && lon <= 104.12;
}

function classifyJohorStraitSubBasin(lon: number): 'west' | 'central' | 'east' {
  if (lon < 103.75) return 'west';
  if (lon <= 103.86) return 'central';
  return 'east';
}

async function fetchRawNeaFeeds(): Promise<CachedNeaRaw | null> {
  const now = Date.now();
  if (neaCache && now - neaCache.timestamp < NEA_CACHE_TTL_MS) {
    return neaCache;
  }

  const t0 = Date.now();
  try {
    const [windRes, rainRes] = await Promise.all([
      fetch('https://api-open.data.gov.sg/v2/real-time/api/wind-speed', {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      }).catch(() => null),
      fetch('https://api-open.data.gov.sg/v2/real-time/api/rainfall', {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      }).catch(() => null),
    ]);

    const windJson = windRes && windRes.ok ? await windRes.json().catch(() => null) : null;
    const rainJson = rainRes && rainRes.ok ? await rainRes.json().catch(() => null) : null;

    if (!windJson && !rainJson) {
      recordFetchAttempt({
        source: 'nea_singapore',
        endpoint: 'api-open.data.gov.sg/v2/real-time/api/wind-speed',
        status: 'Stale',
        durationMs: Date.now() - t0,
        error: 'NEA Singapore API temporarily unavailable — Open-Meteo fallback active',
      });
      return neaCache; // Graceful fallback to last cached reading if available
    }

    const latestTs: string =
      windJson?.data?.readings?.[0]?.timestamp || rainJson?.data?.readings?.[0]?.timestamp || '';
    recordFetchAttempt({
      source: 'nea_singapore',
      endpoint: 'api-open.data.gov.sg/v2/real-time/api/{wind-speed,rainfall}',
      status: 'OK',
      statusCode: 200,
      durationMs: Date.now() - t0,
      dataDate: latestTs ? latestTs.slice(0, 10) : new Date().toISOString().split('T')[0],
    });

    neaCache = { timestamp: now, windJson, rainJson };
    return neaCache;
  } catch {
    return neaCache;
  }
}

export async function fetchNeaJohorStraitGroundTruth(
  lat: number,
  lon: number
): Promise<NeaStraitGroundTruth | null> {
  if (!isJohorStraitCoordinate(lat, lon)) return null;

  const raw = await fetchRawNeaFeeds();
  if (!raw) return null;

  const subBasin = classifyJohorStraitSubBasin(lon);
  const targetWindIds = new Set(SUB_BASIN_WIND_STATIONS[subBasin]);

  // 1. Parse physical wind anemometers (knots -> m/s)
  let windSpeedMs: number | null = null;
  const windStationsUsed: string[] = [];
  let timestamp = '';

  const windReading = raw.windJson?.data?.readings?.[0];
  const windStations: Array<{ id: string; name: string }> = raw.windJson?.data?.stations ?? [];
  const windNameMap = new Map(windStations.map((s) => [s.id, s.name]));

  if (windReading?.data && Array.isArray(windReading.data)) {
    timestamp = windReading.timestamp || '';
    const vals: number[] = [];
    for (const item of windReading.data) {
      if (targetWindIds.has(item.stationId) && typeof item.value === 'number' && !Number.isNaN(item.value)) {
        vals.push(item.value * KNOTS_TO_MS);
        windStationsUsed.push(`${item.stationId} (${windNameMap.get(item.stationId) || item.stationId})`);
      }
    }
    if (vals.length > 0) {
      windSpeedMs = Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
    }
  }

  // 2. Parse physical coastal rain gauges along northern Singapore shoreline
  let rainfall5MinMm: number | null = null;
  const rainStationsUsed: string[] = [];

  const rainReading = raw.rainJson?.data?.readings?.[0];
  const rainStations: Array<{ id: string; name: string; location?: { latitude: number; longitude: number } }> =
    raw.rainJson?.data?.stations ?? [];
  const rainMetaMap = new Map(rainStations.map((s) => [s.id, s]));

  if (rainReading?.data && Array.isArray(rainReading.data)) {
    if (!timestamp) timestamp = rainReading.timestamp || '';
    const rainVals: number[] = [];
    for (const item of rainReading.data) {
      const meta = rainMetaMap.get(item.stationId);
      const sLat = meta?.location?.latitude;
      const sLon = meta?.location?.longitude;
      if (sLat == null || sLon == null || typeof item.value !== 'number') continue;

      const inSubBasin =
        (subBasin === 'west' && sLat >= 1.34 && sLon <= 103.76) ||
        (subBasin === 'central' && sLat >= 1.40 && sLon > 103.76 && sLon <= 103.86) ||
        (subBasin === 'east' && sLat >= 1.38 && sLon > 103.86);

      if (inSubBasin) {
        rainVals.push(item.value);
        rainStationsUsed.push(meta?.name || item.stationId);
      }
    }
    if (rainVals.length > 0) {
      rainfall5MinMm = Number((rainVals.reduce((a, b) => a + b, 0) / rainVals.length).toFixed(2));
    }
  }

  if (windSpeedMs === null && rainfall5MinMm === null) return null;

  const date = timestamp ? timestamp.slice(0, 10) : new Date().toISOString().slice(0, 10);
  return {
    date,
    timestamp,
    windSpeedMs,
    rainfall5MinMm,
    windStationsUsed,
    rainStationsUsed: rainStationsUsed.slice(0, 4),
    subBasin,
  };
}
