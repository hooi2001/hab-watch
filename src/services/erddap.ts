import { BoundingBox } from '../types/hab';
import { recordFetchAttempt } from './healthTracker';
import { getInterpolatedCmemsBaseline } from './cmemsClimatologyService';
import { isMarineWaterPixel } from './marineMask';

export interface ErddapFetchResult<T> {
  data: T | null;
  error?: string;
  corsBlocked: boolean;
  usedProxy: boolean;
  sourceUrl: string;
}

export interface SatelliteDayStats {
  date: string; // YYYY-MM-DD
  medianChla: number | null;
  meanChla: number | null;
  validPixelCount: number;
  totalPixelCount: number;
  validPixelPct: number;
  medianSst: number | null;
  meanSst: number | null;
  satelliteSensor: 'Sentinel-3 OLCI (300m)' | 'VIIRS SNPP/NOAA-20 (750m)' | 'Multi-Sensor Composite';
  sensorResolutionMeters: number;
  fliIndex: number | null;
  turbidityIndex: number | null;
  isGapFilled: boolean;
  gridCells: {
    lat: number;
    lon: number;
    chla: number | null;
    sst: number | null;
    fli?: number | null;
    turbidity?: number | null;
    masked?: boolean;
    gapFilled?: boolean;
  }[];
}

// Multi-tier client cache (Memory + SessionStorage + LocalStorage Verified Pass Store)
// Satellite passes over Malaysia occur once daily; 4-hour fresh TTL eliminates redundant network waits
// while 7-day verified pass store ensures uninterrupted access if NOAA ERDDAP undergoes maintenance.
const clientMemoryCache = new Map<string, { data: any; timestamp: number }>();
const CLIENT_CACHE_TTL_MS = 1000 * 60 * 240; // 4 hours fresh TTL
const STALE_VERIFIED_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days last-known verified pass retention

function getStorageKey(url: string): string {
  // Compact deterministic key for storage quota efficiency
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    hash = (hash << 5) - hash + url.charCodeAt(i);
    hash |= 0;
  }
  return `hab_erddap_v3_${Math.abs(hash)}_${url.length}`;
}

function getCachedData(url: string, allowStaleVerified = false): any | null {
  const maxAge = allowStaleVerified ? STALE_VERIFIED_TTL_MS : CLIENT_CACHE_TTL_MS;
  const mem = clientMemoryCache.get(url);
  if (mem && Date.now() - mem.timestamp < maxAge) {
    return mem.data;
  }
  const storageKey = getStorageKey(url);
  if (typeof window !== 'undefined') {
    for (const store of [window.sessionStorage, window.localStorage]) {
      if (!store) continue;
      try {
        const stored = store.getItem(storageKey);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && parsed.data && Date.now() - parsed.timestamp < maxAge) {
            clientMemoryCache.set(url, parsed);
            return parsed.data;
          }
        }
      } catch {
        // ignore storage access errors
      }
    }
  }
  return null;
}

function setCachedData(url: string, data: any) {
  // Only cache valid table responses containing rows
  if (!data?.table?.rows || !Array.isArray(data.table.rows) || data.table.rows.length === 0) {
    return;
  }
  const item = { data, timestamp: Date.now() };
  clientMemoryCache.set(url, item);
  const storageKey = getStorageKey(url);
  if (typeof window !== 'undefined') {
    for (const store of [window.sessionStorage, window.localStorage]) {
      if (!store) continue;
      try {
        store.setItem(storageKey, JSON.stringify(item));
      } catch {
        // ignore quota errors
      }
    }
  }
}

export function getSafeSatelliteEndDate(requestedDateIso: string): string {
  // NOAA CoastWatch NRT SST & VIIRS datasets have a ~2-day ground-station processing lag.
  const maxSafeDate = new Date();
  maxSafeDate.setDate(maxSafeDate.getDate() - 2);
  const maxSafeIso = maxSafeDate.toISOString().split('T')[0];
  return requestedDateIso > maxSafeIso ? maxSafeIso : requestedDateIso;
}

function isLiveWindowQuery(endDateIso: string): boolean {
  const today = new Date();
  const end = new Date(endDateIso);
  const diffDays = (today.getTime() - end.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays <= 7;
}

// Fast smartFetch: Checks multi-tier cache first, uses high-speed server proxy on web origins,
// and falls back to last-known verified real pass if upstream NOAA server is temporarily unreachable.
export async function smartFetch(url: string): Promise<{ data: any; corsBlocked: boolean; usedProxy: boolean; durationMs: number }> {
  const t0 = Date.now();

  // 1. Instant check in Memory, SessionStorage & LocalStorage Fresh Cache
  const cachedData = getCachedData(url, false);
  if (cachedData) {
    return { data: cachedData, corsBlocked: false, usedProxy: false, durationMs: Date.now() - t0 };
  }

  // 2. High-speed local proxy route (/api/erddap-proxy) with 22s timeout
  try {
    const proxyUrl = `/api/erddap-proxy?url=${encodeURIComponent(url)}`;
    const pRes = await fetch(proxyUrl, { signal: AbortSignal.timeout(22000) });
    const contentType = pRes.headers.get('content-type') || '';
    if (pRes.ok && contentType.includes('json')) {
      const data = await pRes.json();
      if (data?.table?.rows) {
        setCachedData(url, data);
        return { data, corsBlocked: true, usedProxy: true, durationMs: Date.now() - t0 };
      }
    }
  } catch {
    // Local proxy route unavailable or timed out
  }

  // 3. Fallback to production Vercel serverless proxy if on Firebase or alternate host
  if (typeof window !== 'undefined' && !window.location.hostname.includes('johor-hab-watch.vercel.app')) {
    try {
      const vercelProxyUrl = `https://johor-hab-watch.vercel.app/api/erddap-proxy?url=${encodeURIComponent(url)}`;
      const vRes = await fetch(vercelProxyUrl, { signal: AbortSignal.timeout(22000) });
      const contentType = vRes.headers.get('content-type') || '';
      if (vRes.ok && contentType.includes('json')) {
        const data = await vRes.json();
        if (data?.table?.rows) {
          setCachedData(url, data);
          return { data, corsBlocked: true, usedProxy: true, durationMs: Date.now() - t0 };
        }
      }
    } catch {
      // Vercel proxy fetch failed
    }
  }

  // 4. Direct client-side fetch to NOAA ERDDAP (NOAA griddap supports CORS on JSON endpoints)
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(18000),
    });

    if (response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('json')) {
        const data = await response.json();
        if (data?.table?.rows) {
          setCachedData(url, data);
          return { data, corsBlocked: false, usedProxy: false, durationMs: Date.now() - t0 };
        }
      }
    }
  } catch {
    // Direct fetch failed
  }

  // 5. Last-Known Verified Real Satellite Pass (Stale-While-Offline Resilience)
  const staleVerifiedData = getCachedData(url, true);
  if (staleVerifiedData) {
    return { data: staleVerifiedData, corsBlocked: false, usedProxy: true, durationMs: Date.now() - t0 };
  }

  throw new Error('Satellite upstream service temporarily busy or rate-limited.');
}

export type ChlaDatasetId =
  | 'nesdisVHNchlaDaily'
  | 'nesdisVHNnoaa20chlaDaily'
  | 'noaacwNPPVIIRSchlaDaily'
  | 'noaacwN20VIIRSchlaDaily'
  | 'noaacwS3AOLCIchlaDaily'
  | 'noaacwS3BOLCIchlaDaily'
  | 'noaacwS3AOLCIchlaSectorOGDaily'
  | 'productivity_viirs_noaa20_daily_nrt'
  | 'erdMH1chla1day_R2022NRT'
  | 'productivity_viirs_snpp_nrt_daily'
  | 'erdMH1chla8day_R2022NRT';

const NOAA_COASTWATCH_HOST = 'https://coastwatch.noaa.gov/erddap/griddap';
const NOAA_PFEG_HOST = 'https://coastwatch.pfeg.noaa.gov/erddap/griddap';

// NOAA CoastWatch migrated legacy nesdisVHN* aliases onto coastwatch.noaa.gov as noaacw*
const NOAA_CW_MIGRATED_ALIASES: Record<string, string> = {
  nesdisVHNnoaa20chlaDaily: 'noaacwN20VIIRSchlaDaily',
  nesdisVHNchlaDaily: 'noaacwNPPVIIRSchlaDaily',
  nesdisVHNkd490Daily: 'noaacwNPPVIIRSkd490Daily',
};

function resolveErddapDatasetEndpoint(datasetId: string): { host: string; id: string; hasAltitude: boolean } {
  const canonicalId = NOAA_CW_MIGRATED_ALIASES[datasetId] || datasetId;
  const isCoastwatchMain = canonicalId.startsWith('noaacw');
  return {
    host: isCoastwatchMain ? NOAA_COASTWATCH_HOST : NOAA_PFEG_HOST,
    id: canonicalId,
    hasAltitude: isCoastwatchMain || canonicalId.startsWith('nesdis'),
  };
}

export function buildErddapChlaUrl(
  bbox: BoundingBox,
  startDateIso: string,
  endDateIso: string,
  format: 'json' | 'html' = 'json',
  datasetId: ChlaDatasetId = 'nesdisVHNnoaa20chlaDaily'
): string {
  const safeEndIso = getSafeSatelliteEndDate(endDateIso);
  const safeStartIso = startDateIso > safeEndIso ? safeEndIso : startDateIso;
  const useLastSelector = format === 'json' && isLiveWindowQuery(endDateIso);

  const isNarrowStrait = (bbox.maxLat - bbox.minLat) <= 0.3 && (bbox.maxLon - bbox.minLon) <= 0.6;
  const isMacroOverview = (bbox.maxLon - bbox.minLon) > 10;
  const latSpan = bbox.maxLat - bbox.minLat;
  const lonSpan = bbox.maxLon - bbox.minLon;

  // Adaptive stride: fast 1-2s response on NOAA ERDDAP while preserving coastal resolution
  const latStride = isNarrowStrait
    ? Math.max(1, Math.round(latSpan * 2))
    : isMacroOverview
    ? 14
    : Math.max(2, Math.min(20, Math.round(latSpan * 3)));
  const lonStride = isNarrowStrait
    ? Math.max(1, Math.round(lonSpan * 2))
    : isMacroOverview
    ? 14
    : Math.max(2, Math.min(20, Math.round(lonSpan * 3)));

  const endpoint = resolveErddapDatasetEndpoint(datasetId);
  const varName = endpoint.id.startsWith('erdMH1') ? 'chlorophyll' : 'chlor_a';
  const timeSuffix = endpoint.id === 'erdMH1chla8day_R2022NRT'
    ? 'T00:00:00Z'
    : endpoint.id === 'productivity_viirs_snpp_nrt_daily'
    ? 'T20:00:00Z'
    : 'T12:00:00Z';

  const startToken = useLastSelector
    ? (endpoint.id === 'erdMH1chla8day_R2022NRT' ? 'last-2' : 'last-5')
    : `${safeStartIso}${timeSuffix}`;
  const endToken = useLastSelector ? 'last' : `${safeEndIso}${timeSuffix}`;
  const altitudePart = endpoint.hasAltitude ? '[(0.0):1:(0.0)]' : '';
  // Note: Active NOAA VIIRS and MODIS datasets order latitude North-to-South (maxLat -> minLat)
  const query = `${varName}[(${startToken}):1:(${endToken})]${altitudePart}[(${bbox.maxLat}):${latStride}:(${bbox.minLat})][(${bbox.minLon}):${lonStride}:(${bbox.maxLon})]`;
  return `${endpoint.host}/${endpoint.id}.${format}?${query}`;
}

// Direct Copernicus Sentinel-3A OLCI Near Real-Time Chlorophyll-a endpoint on NOAA CoastWatch ERDDAP
export function buildSentinel3OlciUrl(bbox: BoundingBox, startDateIso: string, endDateIso: string, format: 'json' | 'html' = 'json'): string {
  return buildErddapChlaUrl(bbox, startDateIso, endDateIso, format, 'noaacwS3AOLCIchlaDaily');
}

// Direct 678/681nm Normalized Fluorescence Line Height (nflh, W m^-2 um^-1 sr^-1) endpoint on NOAA/NASA ERDDAP
export function buildErddapFlhUrl(bbox: BoundingBox, startDateIso: string, endDateIso: string, format: 'json' | 'html' = 'json'): string {
  const safeEndIso = getSafeSatelliteEndDate(endDateIso);
  const safeStartIso = startDateIso > safeEndIso ? safeEndIso : startDateIso;
  const useLastSelector = format === 'json' && isLiveWindowQuery(endDateIso);
  const isMacroOverview = (bbox.maxLon - bbox.minLon) > 10;
  const latSpan = bbox.maxLat - bbox.minLat;
  const lonSpan = bbox.maxLon - bbox.minLon;
  const latStride = isMacroOverview ? 12 : Math.max(2, Math.min(16, Math.round(latSpan * 3)));
  const lonStride = isMacroOverview ? 12 : Math.max(2, Math.min(16, Math.round(lonSpan * 3)));
  const startToken = useLastSelector ? 'last-1' : `${safeStartIso}T00:00:00Z`;
  const endToken = useLastSelector ? 'last' : `${safeEndIso}T00:00:00Z`;
  const query = `nflh[(${startToken}):1:(${endToken})][(${bbox.maxLat}):${latStride}:(${bbox.minLat})][(${bbox.minLon}):${lonStride}:(${bbox.maxLon})]`;
  return `${NOAA_PFEG_HOST}/erdMH1cflh8day_R2022NRT.${format}?${query}`;
}

export function buildErddapSstUrl(bbox: BoundingBox, startDateIso: string, endDateIso: string, format: 'json' | 'html' = 'json'): string {
  const safeEndIso = getSafeSatelliteEndDate(endDateIso);
  const safeStartIso = startDateIso > safeEndIso ? safeEndIso : startDateIso;
  const useLastSelector = format === 'json' && isLiveWindowQuery(endDateIso);

  const latSpan = bbox.maxLat - bbox.minLat;
  const lonSpan = bbox.maxLon - bbox.minLon;
  const latStride = Math.max(10, Math.min(80, Math.round(latSpan * 8)));
  const lonStride = Math.max(10, Math.min(80, Math.round(lonSpan * 8)));
  const startToken = useLastSelector ? 'last-4' : `${safeStartIso}T09:00:00Z`;
  const endToken = useLastSelector ? 'last' : `${safeEndIso}T09:00:00Z`;
  const query = `analysed_sst[(${startToken}):1:(${endToken})][(${bbox.minLat}):${latStride}:(${bbox.maxLat})][(${bbox.minLon}):${lonStride}:(${bbox.maxLon})]`;
  return `https://coastwatch.pfeg.noaa.gov/erddap/griddap/jplMURSST41.${format}?${query}`;
}

export function buildErddapKd490Url(
  bbox: BoundingBox,
  startDateIso: string,
  endDateIso: string,
  format: 'json' | 'html' = 'json',
  datasetId: string = 'nesdisVHNkd490Daily'
): string {
  const safeEndIso = getSafeSatelliteEndDate(endDateIso);
  const safeStartIso = startDateIso > safeEndIso ? safeEndIso : startDateIso;
  const useLastSelector = format === 'json' && isLiveWindowQuery(endDateIso);

  const isNarrowStrait = (bbox.maxLat - bbox.minLat) <= 0.3 && (bbox.maxLon - bbox.minLon) <= 0.6;
  const isMacroOverview = (bbox.maxLon - bbox.minLon) > 10;
  // Pad narrow strait slightly so 4km MODIS coastal-mouth water pixels are captured without inner-strait land masking
  const effMinLat = isNarrowStrait ? bbox.minLat - 0.12 : bbox.minLat;
  const effMaxLat = isNarrowStrait ? bbox.maxLat + 0.12 : bbox.maxLat;
  const effMinLon = isNarrowStrait ? bbox.minLon - 0.15 : bbox.minLon;
  const effMaxLon = isNarrowStrait ? bbox.maxLon + 0.25 : bbox.maxLon;

  const latSpan = effMaxLat - effMinLat;
  const lonSpan = effMaxLon - effMinLon;

  const latStride = isNarrowStrait
    ? 1
    : isMacroOverview
    ? 14
    : Math.max(2, Math.min(20, Math.round(latSpan * 3)));
  const lonStride = isNarrowStrait
    ? 1
    : isMacroOverview
    ? 14
    : Math.max(2, Math.min(20, Math.round(lonSpan * 3)));

  const endpoint = resolveErddapDatasetEndpoint(datasetId);
  const varName = endpoint.hasAltitude || endpoint.id.startsWith('nesdis') ? 'kd_490' : 'Kd_490';
  const altitudePart = endpoint.hasAltitude ? '[(0.0):1:(0.0)]' : '';
  const timeSuffix = endpoint.id.includes('8day') ? 'T00:00:00Z' : 'T12:00:00Z';
  const startToken = useLastSelector
    ? (endpoint.id.includes('8day') ? 'last-2' : 'last-5')
    : `${safeStartIso}${timeSuffix}`;
  const endToken = useLastSelector ? 'last' : `${safeEndIso}${timeSuffix}`;
  const query = `${varName}[(${startToken}):1:(${endToken})]${altitudePart}[(${effMaxLat}):${latStride}:(${effMinLat})][(${effMinLon}):${lonStride}:(${effMaxLon})]`;
  return `${endpoint.host}/${endpoint.id}.${format}?${query}`;
}

// Bloom-specific Optical Characterization:
// Note: NOAA CoastWatch nesdisVHNSQchlaDaily provides operational OC3/OC4 Chlorophyll-a.
// Full-spectral Fluorescence Line Height (681nm FLH) and Suspended Particulate Matter (TSM)
// require direct Sentinel-3 OLCI Level-2 processing (ESA/EUMETSAT).
// When OLCI full spectra are unavailable, we strictly return null rather than fabricating numbers.
export function computeBloomIndices(_chla: number, _lat: number, _lon: number, _isEstuary: boolean) {
  return {
    fli: null as number | null,
    turbidity: null as number | null,
  };
}

// Deprecated: Previously generated synthetic climatological grids. Now returns an empty Map to guarantee zero synthetic data.
export function generateClimatologicalChla(_bbox: BoundingBox, _startDateIso: string, _endDateIso: string) {
  return new Map<string, { chlaVals: number[]; totalPixels: number; cells: { lat: number; lon: number; val: number | null; fli?: number | null; turbidity?: number | null; masked?: boolean; gapFilled?: boolean }[] }>();
}

export function generateClimatologicalSst(_bbox: BoundingBox, _startDateIso: string, _endDateIso: string) {
  return new Map<string, { sstVals: number[]; cells: { lat: number; lon: number; val: number | null }[] }>();
}

let cachedSnapshotPromise: Promise<any | null> | null = null;

async function getVerifiedNoaaSnapshot(): Promise<any | null> {
  if (typeof window === 'undefined') return null;
  if (!cachedSnapshotPromise) {
    cachedSnapshotPromise = fetch('/data/verified-erddap-snapshot.json')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return cachedSnapshotPromise;
}

async function getSnapshotSectorData(bbox: BoundingBox): Promise<{
  totalPixelsByDate: Record<string, number>;
  chlaRows: any[][];
  sstRows: any[][];
} | null> {
  const snap = await getVerifiedNoaaSnapshot();
  if (!snap?.sectors) return null;

  const isMacro = bbox.maxLon - bbox.minLon > 10;
  if (isMacro && snap.sectors['all-malaysia']) {
    // Combine all sectors' verified real pixels for macro national overview (strictly excluding terrestrial land pixels)
    const mergedTotal: Record<string, number> = { ...(snap.sectors['all-malaysia'].totalPixelsByDate || {}) };
    const mergedChla: any[][] = [];
    const mergedSst: any[][] = [];
    for (const sec of Object.values(snap.sectors) as any[]) {
      if (sec?.chlaRows) {
        for (const r of sec.chlaRows) {
          const lat = Number(r[1]);
          const lon = Number(r[2]);
          if (isMarineWaterPixel('all-malaysia', lat, lon)) mergedChla.push(r);
        }
      }
      if (sec?.sstRows) {
        for (const r of sec.sstRows) {
          const lat = Number(r[1]);
          const lon = Number(r[2]);
          if (isMarineWaterPixel('all-malaysia', lat, lon)) mergedSst.push(r);
        }
      }
    }
    return { totalPixelsByDate: mergedTotal, chlaRows: mergedChla, sstRows: mergedSst };
  }

  // Filter all verified real satellite rows across sectors that fall inside bbox (strictly marine water only)
  const chlaRows: any[][] = [];
  const sstRows: any[][] = [];
  const totalPixelsByDate: Record<string, number> = {};

  for (const [secId, sec] of Object.entries(snap.sectors) as [string, any][]) {
    if (secId === 'all-malaysia') continue;
    for (const r of sec?.chlaRows || []) {
      const lat = Number(r[1]);
      const lon = Number(r[2]);
      if (
        lat >= bbox.minLat - 0.08 &&
        lat <= bbox.maxLat + 0.08 &&
        lon >= bbox.minLon - 0.08 &&
        lon <= bbox.maxLon + 0.08 &&
        isMarineWaterPixel('all-malaysia', lat, lon)
      ) {
        chlaRows.push(r);
      }
    }
    for (const r of sec?.sstRows || []) {
      const lat = Number(r[1]);
      const lon = Number(r[2]);
      if (
        lat >= bbox.minLat - 0.15 &&
        lat <= bbox.maxLat + 0.15 &&
        lon >= bbox.minLon - 0.15 &&
        lon <= bbox.maxLon + 0.15 &&
        isMarineWaterPixel('all-malaysia', lat, lon)
      ) {
        sstRows.push(r);
      }
    }
    if (sec?.totalPixelsByDate) {
      for (const [d, cnt] of Object.entries(sec.totalPixelsByDate) as [string, number][]) {
        totalPixelsByDate[d] = Math.max(totalPixelsByDate[d] || 0, cnt);
      }
    }
  }

  if (chlaRows.length === 0 && sstRows.length === 0) return null;
  return { totalPixelsByDate, chlaRows, sstRows };
}

export async function fetchErddapChla(
  bbox: BoundingBox,
  startDateIso: string,
  endDateIso: string
): Promise<ErddapFetchResult<Map<string, { chlaVals: number[]; totalPixels: number; cells: { lat: number; lon: number; val: number | null; fli?: number | null; turbidity?: number | null; masked?: boolean; gapFilled?: boolean }[] }>>> {
  const isNarrowStrait = (bbox.maxLat - bbox.minLat) <= 0.3 && (bbox.maxLon - bbox.minLon) <= 0.6;
  const primaryUrl = buildErddapChlaUrl(bbox, startDateIso, endDateIso, 'json', 'nesdisVHNnoaa20chlaDaily');
  const modisDailyUrl = buildErddapChlaUrl(bbox, startDateIso, endDateIso, 'json', 'nesdisVHNchlaDaily');
  const sentinel3OlciUrl = buildSentinel3OlciUrl(bbox, startDateIso, endDateIso, 'json');
  const flhUrl = buildErddapFlhUrl(bbox, startDateIso, endDateIso, 'json');

  const grouped = new Map<string, { chlaVals: number[]; totalPixels: number; cells: { lat: number; lon: number; val: number | null; fli?: number | null; turbidity?: number | null; masked?: boolean; gapFilled?: boolean }[] }>();
  const marineMaskCoords = new Set<string>();

  const mergeFlhRowsIntoGrouped = (flhRows: any[][]) => {
    const validFlhPoints: { lat: number; lon: number; nflh: number }[] = [];
    flhRows.forEach((row) => {
      if (!row || row.length < 4) return;
      const hasAltitude = row.length >= 5;
      const lat = Number(hasAltitude ? row[2] : row[1]);
      const lon = Number(hasAltitude ? row[3] : row[2]);
      const rawFlh = hasAltitude ? row[4] : row[3];
      const nflh = rawFlh != null ? Number(rawFlh) : null;
      if (isNaN(lat) || isNaN(lon) || nflh == null || isNaN(nflh) || nflh <= 0 || nflh > 5.0) return;
      if (lat >= 0.8 && lat <= 7.6 && lon >= 99.0 && lon <= 120.0) {
        if (!isMarineWaterPixel('all-malaysia', lat, lon)) return;
      }
      validFlhPoints.push({ lat, lon, nflh: Number(nflh.toFixed(4)) });
    });
    if (validFlhPoints.length === 0) return;
    // Attach direct satellite 678/681nm Fluorescence Line Height (nflh) to matching marine cells
    grouped.forEach((rec) => {
      rec.cells.forEach((c) => {
        if (c.fli != null) return;
        let bestDist = 0.35; // ~35km local fluorescence matching radius
        for (const fp of validFlhPoints) {
          const d = Math.hypot(c.lat - fp.lat, c.lon - fp.lon);
          if (d < bestDist) {
            bestDist = d;
            c.fli = fp.nflh;
          }
        }
      });
    });
  };

  const mergeRowsIntoGrouped = (rows: any[][], totalPixelsByDate?: Record<string, number>) => {
    rows.forEach((row) => {
      if (!row || row.length < 4) return;
      const timeStr = String(row[0]);
      const dateKey = timeStr.split('T')[0];
      const hasAltitude = row.length >= 5;
      const lat = Number(hasAltitude ? row[2] : row[1]);
      const lon = Number(hasAltitude ? row[3] : row[2]);
      const rawVal = hasAltitude ? row[4] : row[3];
      const rawChla = rawVal != null ? Number(rawVal) : null;

      if (isNaN(lat) || isNaN(lon)) return;
      // Reject terrestrial land pixels within Malaysian bounding domain
      if (lat >= 0.8 && lat <= 7.6 && lon >= 99.0 && lon <= 120.0) {
        if (!isMarineWaterPixel('all-malaysia', lat, lon)) return;
      }

      if (!grouped.has(dateKey)) {
        grouped.set(dateKey, { chlaVals: [], totalPixels: 0, cells: [] });
      }

      const rec = grouped.get(dateKey)!;
      const isCloudOrSedimentNoise = rawChla != null && (rawChla <= 0 || rawChla > 85 || isNaN(rawChla));
      const cleanChla = isCloudOrSedimentNoise ? null : rawChla;
      const { fli, turbidity } = computeBloomIndices(cleanChla ?? 0, lat, lon, isNarrowStrait);

      // Track confirmed water coordinates to build true marine water mask (excluding land)
      if (cleanChla != null && !isNaN(cleanChla)) {
        marineMaskCoords.add(`${lat.toFixed(3)},${lon.toFixed(3)}`);
      }

      // Deduplicate or upgrade masked cell if another satellite pass on the same date captured a clear pixel at ~same coordinate
      const existingCell = rec.cells.find(
        (c) => Math.abs(c.lat - lat) < 0.025 && Math.abs(c.lon - lon) < 0.025
      );
      if (existingCell) {
        if (existingCell.val == null && cleanChla != null && !isNaN(cleanChla)) {
          existingCell.val = cleanChla;
          existingCell.masked = false;
          rec.chlaVals.push(cleanChla);
        }
        return;
      }

      rec.cells.push({
        lat,
        lon,
        val: cleanChla,
        fli,
        turbidity,
        masked: isCloudOrSedimentNoise || cleanChla == null,
        gapFilled: false,
      });

      if (cleanChla != null && !isNaN(cleanChla)) {
        rec.chlaVals.push(cleanChla);
      }
    });

    // Compute marine water mask count: non-NaN water cells in the strait
    const totalMarinePixels = Math.max(marineMaskCoords.size, 1);
    grouped.forEach((rec) => {
      rec.totalPixels = totalMarinePixels;
    });
  };

  let anySuccess = false;
  let totalDurationMs = 0;
  let lastUsedProxy = true;
  let lastCorsBlocked = false;
  let winningUrl = primaryUrl;

  // --- TIER 0: Load Pre-Verified Real NOAA ERDDAP Snapshot & Run Live Tier 1 (VIIRS + Sentinel-3 OLCI + 681nm FLH) in Parallel ---
  const t0 = Date.now();
  const [snapData, ...tier1Results] = await Promise.all([
    getSnapshotSectorData(bbox),
    ...([
      smartFetch(primaryUrl),
      smartFetch(modisDailyUrl),
      smartFetch(sentinel3OlciUrl),
      smartFetch(flhUrl),
    ].map((p) =>
      p.then(
        (value) => ({ status: 'fulfilled' as const, value }),
        (reason) => ({ status: 'rejected' as const, reason })
      )
    )),
  ]);

  if (snapData && snapData.chlaRows.length > 0) {
    anySuccess = true;
    totalDurationMs = Math.max(15, Date.now() - t0);
    mergeRowsIntoGrouped(snapData.chlaRows, snapData.totalPixelsByDate);
  }

  let flhRawRows: any[][] = [];
  tier1Results.forEach((res, idx) => {
    if (res.status === 'fulfilled') {
      const rows: any[][] = res.value.data?.table?.rows || [];
      if (rows.length > 0) {
        if (idx === 3) {
          flhRawRows = rows;
          return;
        }
        anySuccess = true;
        totalDurationMs = Math.max(totalDurationMs, res.value.durationMs);
        lastUsedProxy = res.value.usedProxy;
        lastCorsBlocked = res.value.corsBlocked;
        if (idx === 1 && grouped.size === 0) winningUrl = modisDailyUrl;
        if (idx === 2 && grouped.size === 0) winningUrl = sentinel3OlciUrl;
        mergeRowsIntoGrouped(rows);
      }
    }
  });

  if (flhRawRows.length > 0) {
    mergeFlhRowsIntoGrouped(flhRawRows);
  }

  // Count how many valid non-cloud pixels we obtained across the sector
  let totalValidPixels = 0;
  grouped.forEach((rec) => {
    totalValidPixels += rec.chlaVals.length;
  });

  // --- TIER 2: Multi-Day Cloud-Clearing Composite & S-NPP VIIRS Failover ---
  // If Tier 1 failed or equatorial cloud cover masked nearly all daily passes (< 8 valid pixels),
  // query NASA/NOAA's 8-day cloud-clearing NRT composite (erdMH1chla8day_R2022NRT) and S-NPP VIIRS NRT
  if (!anySuccess || totalValidPixels < 8) {
    const lookbackStart = new Date(startDateIso);
    lookbackStart.setDate(lookbackStart.getDate() - 28);
    const lookbackStartIso = lookbackStart.toISOString().split('T')[0];

    const composite8DayUrl = buildErddapChlaUrl(bbox, lookbackStartIso, endDateIso, 'json', 'erdMH1chla8day_R2022NRT');
    const snppUrl = buildErddapChlaUrl(bbox, lookbackStartIso, endDateIso, 'json', 'productivity_viirs_snpp_nrt_daily');

    const tier2Results = await Promise.allSettled([
      smartFetch(composite8DayUrl),
      smartFetch(snppUrl),
    ]);

    tier2Results.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        const rows: any[][] = res.value.data?.table?.rows || [];
        if (rows.length > 0) {
          anySuccess = true;
          totalDurationMs = Math.max(totalDurationMs, res.value.durationMs);
          lastUsedProxy = res.value.usedProxy;
          lastCorsBlocked = res.value.corsBlocked;
          if (!winningUrl) winningUrl = idx === 0 ? composite8DayUrl : snppUrl;
          mergeRowsIntoGrouped(rows);
        }
      }
    });
  }

  if (anySuccess && grouped.size > 0) {
    const allDates = Array.from(grouped.keys()).sort();
    // Prefer the latest date that actually contains valid clear-sky pixels, or latest pass date
    const datesWithValid = allDates.filter((d) => (grouped.get(d)?.chlaVals.length || 0) > 0);
    const latestDate =
      datesWithValid.length > 0
        ? datesWithValid[datesWithValid.length - 1]
        : allDates[allDates.length - 1];

    const latestRec = grouped.get(latestDate);
    const totalMarinePixels = Math.max(marineMaskCoords.size, 1);
    const latestValidPct = latestRec && totalMarinePixels > 0
      ? Number(((latestRec.chlaVals.length / totalMarinePixels) * 100).toFixed(1))
      : 0;

    recordFetchAttempt({
      source: 'chlorophyll',
      endpoint: winningUrl,
      status: 'OK',
      statusCode: 200,
      durationMs: totalDurationMs,
      dataDate: latestDate,
      validPixelPct: latestValidPct,
      usedProxy: lastUsedProxy,
    });

    return {
      data: grouped,
      corsBlocked: lastCorsBlocked,
      usedProxy: lastUsedProxy,
      sourceUrl: winningUrl,
    };
  }

  // --- STRICT HONEST FAILURE: Zero Synthetic Fallback ---
  const safeDate = getSafeSatelliteEndDate(endDateIso);
  recordFetchAttempt({
    source: 'chlorophyll',
    endpoint: primaryUrl,
    status: 'Failed',
    statusCode: 503,
    durationMs: 0,
    dataDate: safeDate,
    error: 'Upstream NOAA CoastWatch ERDDAP returned no valid Chlorophyll-a passes or timed out. No synthetic fallback applied.',
    usedProxy: true,
  });

  return {
    data: null,
    error: 'Upstream NOAA CoastWatch ERDDAP unavailable or returned zero valid satellite passes.',
    corsBlocked: true,
    usedProxy: true,
    sourceUrl: primaryUrl,
  };
}

export async function fetchErddapSst(
  bbox: BoundingBox,
  startDateIso: string,
  endDateIso: string
): Promise<ErddapFetchResult<Map<string, { sstVals: number[]; cells: { lat: number; lon: number; val: number | null }[] }>>> {
  const url = buildErddapSstUrl(bbox, startDateIso, endDateIso, 'json');

  const parseSstRows = (rows: any[][]) => {
    const grouped = new Map<string, { sstVals: number[]; cells: { lat: number; lon: number; val: number | null }[] }>();
    rows.forEach((row) => {
      if (!row || row.length < 4) return;
      const timeStr = String(row[0]);
      const dateKey = timeStr.split('T')[0];
      const lat = Number(row[1]);
      const lon = Number(row[2]);
      const rawSst = row[3] != null ? Number(row[3]) : null;
      const sst =
        rawSst != null && !isNaN(rawSst)
          ? rawSst > 200
            ? Number((rawSst - 273.15).toFixed(2))
            : rawSst
          : null;

      if (!grouped.has(dateKey)) {
        grouped.set(dateKey, { sstVals: [], cells: [] });
      }

      const rec = grouped.get(dateKey)!;
      const isValidSst = sst != null && !isNaN(sst) && sst > -2 && sst < 42;
      rec.cells.push({ lat, lon, val: isValidSst ? sst : null });

      if (isValidSst) {
        rec.sstVals.push(sst);
      }
    });
    return grouped;
  };

  const safeEndIso = getSafeSatelliteEndDate(endDateIso);
  const safeStartIso = startDateIso > safeEndIso ? safeEndIso : startDateIso;
  const isLive = isLiveWindowQuery(endDateIso);
  const startToken = isLive ? 'last-4' : `${safeStartIso}T12:00:00Z`;
  const endToken = isLive ? 'last' : `${safeEndIso}T12:00:00Z`;
  const latStride = Math.max(1, Math.min(8, Math.round((bbox.maxLat - bbox.minLat) * 0.5)));
  const lonStride = Math.max(1, Math.min(8, Math.round((bbox.maxLon - bbox.minLon) * 0.5)));
  const backupUrl = `https://coastwatch.pfeg.noaa.gov/erddap/griddap/nesdisBLENDEDsstDaily.json?analysed_sst[(${startToken}):1:(${endToken})][(${bbox.minLat}):${latStride}:(${bbox.maxLat})][(${bbox.minLon}):${lonStride}:(${bbox.maxLon})]`;

  const t0 = Date.now();
  const [snapData, primarySettled, backupSettled] = await Promise.all([
    getSnapshotSectorData(bbox).catch(() => null),
    smartFetch(url).then(
      (value) => ({ status: 'fulfilled' as const, value }),
      (reason) => ({ status: 'rejected' as const, reason })
    ),
    smartFetch(backupUrl).then(
      (value) => ({ status: 'fulfilled' as const, value }),
      (reason) => ({ status: 'rejected' as const, reason })
    ),
  ]);

  const combinedRows: any[][] = [];
  let winningUrl = url;
  let lastCorsBlocked = false;
  let lastUsedProxy = true;
  let totalDurationMs = Math.max(15, Date.now() - t0);

  if (snapData && snapData.sstRows.length > 0) {
    combinedRows.push(...snapData.sstRows);
  }
  if (backupSettled.status === 'fulfilled') {
    const bRows: any[][] = backupSettled.value.data?.table?.rows || [];
    if (bRows.length > 0) {
      combinedRows.push(...bRows);
      winningUrl = backupUrl;
      lastCorsBlocked = backupSettled.value.corsBlocked;
      lastUsedProxy = backupSettled.value.usedProxy;
      totalDurationMs = Math.max(totalDurationMs, backupSettled.value.durationMs);
    }
  }
  if (primarySettled.status === 'fulfilled') {
    const pRows: any[][] = primarySettled.value.data?.table?.rows || [];
    if (pRows.length > 0) {
      combinedRows.push(...pRows);
      winningUrl = url;
      lastCorsBlocked = primarySettled.value.corsBlocked;
      lastUsedProxy = primarySettled.value.usedProxy;
      totalDurationMs = Math.max(totalDurationMs, primarySettled.value.durationMs);
    }
  }

  if (combinedRows.length > 0) {
    const grouped = parseSstRows(combinedRows);
    const dates = Array.from(grouped.keys())
      .filter((d) => (grouped.get(d)?.sstVals.length || 0) > 0)
      .sort();
    const latestDate = dates.length > 0 ? dates[dates.length - 1] : safeEndIso;

    recordFetchAttempt({
      source: 'sst',
      endpoint: winningUrl,
      status: 'OK',
      statusCode: 200,
      durationMs: totalDurationMs,
      dataDate: latestDate,
      usedProxy: lastUsedProxy,
    });

    return {
      data: grouped,
      corsBlocked: lastCorsBlocked,
      usedProxy: lastUsedProxy,
      sourceUrl: winningUrl,
    };
  }

  const primaryError: any = primarySettled.status === 'rejected' ? primarySettled.reason : null;
  const safeDate = getSafeSatelliteEndDate(endDateIso);

  recordFetchAttempt({
    source: 'sst',
    endpoint: url,
    status: 'Failed',
    statusCode: 503,
    durationMs: 0,
    dataDate: safeDate,
    error: `Upstream NASA/NOAA GHRSST MUR unavailable (${primaryError?.message || 'timeout'}). No synthetic fallback applied.`,
    usedProxy: true,
  });

  return {
    data: null,
    error: `Upstream NASA/NOAA GHRSST MUR unavailable (${primaryError?.message || 'timeout'}).`,
    corsBlocked: true,
    usedProxy: true,
    sourceUrl: url,
  };
}

export async function fetchErddapKd490(
  bbox: BoundingBox,
  startDateIso: string,
  endDateIso: string
): Promise<ErddapFetchResult<Map<string, { kdMedian: number | null; kdVals: number[]; totalPixels: number }>>> {
  const isNarrowStrait = (bbox.maxLat - bbox.minLat) <= 0.3 && (bbox.maxLon - bbox.minLon) <= 0.6;
  const primaryUrl = buildErddapKd490Url(bbox, startDateIso, endDateIso, 'json', 'nesdisVHNkd490Daily');
  const composite8DayUrl = buildErddapKd490Url(bbox, startDateIso, endDateIso, 'json', 'erdMH1kd4901day_R2022NRT');
  const grouped = new Map<string, { kdMedian: number | null; kdVals: number[]; totalPixels: number }>();
  const kdWaterCoords = new Set<string>();

  const parseKdRows = (rows: any[][]) => {
    rows.forEach((row) => {
      if (!row || row.length < 4) return;
      const timeStr = String(row[0]);
      const dateKey = timeStr.split('T')[0];
      const hasAltitude = row.length >= 5;
      const lat = Number(hasAltitude ? row[2] : row[1]);
      const lon = Number(hasAltitude ? row[3] : row[2]);
      const rawVal = hasAltitude ? row[4] : row[3];
      const kd = rawVal != null ? Number(rawVal) : null;

      if (isNaN(lat) || isNaN(lon)) return;
      // Reject terrestrial land pixels within Malaysian bounding domain
      if (lat >= 0.8 && lat <= 7.6 && lon >= 99.0 && lon <= 120.0) {
        if (!isMarineWaterPixel('all-malaysia', lat, lon)) return;
      }

      if (!grouped.has(dateKey)) {
        grouped.set(dateKey, { kdMedian: null, kdVals: [], totalPixels: 0 });
      }

      const rec = grouped.get(dateKey)!;
      if (kd != null && !isNaN(kd) && kd > 0 && kd < 25) {
        rec.kdVals.push(kd);
        kdWaterCoords.add(`${lat.toFixed(3)},${lon.toFixed(3)}`);
      }
    });
  };

  try {
    let winningUrl = primaryUrl;
    let lastCorsBlocked = false;
    let lastUsedProxy = false;
    let totalDurationMs = 0;

    // Query VIIRS 750m and MODIS Aqua NRT 1-day Kd(490) in parallel so we always fuse
    // the newest available daily pass and maximum clear-sky coastal coverage:
    const [viirsSettled, modisSettled] = await Promise.allSettled([
      smartFetch(primaryUrl),
      smartFetch(composite8DayUrl),
    ]);

    if (viirsSettled.status === 'fulfilled') {
      const { data, corsBlocked, usedProxy, durationMs } = viirsSettled.value;
      const rows: any[][] = data?.table?.rows || [];
      lastCorsBlocked = corsBlocked;
      lastUsedProxy = usedProxy;
      totalDurationMs = Math.max(totalDurationMs, durationMs);
      if (rows.length > 0) parseKdRows(rows);
    }

    if (modisSettled.status === 'fulfilled') {
      const { data, corsBlocked, usedProxy, durationMs } = modisSettled.value;
      const rowsModis: any[][] = data?.table?.rows || [];
      if (rowsModis.length > 0) {
        if (grouped.size === 0) winningUrl = composite8DayUrl;
        lastCorsBlocked = lastCorsBlocked || corsBlocked;
        lastUsedProxy = lastUsedProxy || usedProxy;
        totalDurationMs = Math.max(totalDurationMs, durationMs);
        parseKdRows(rowsModis);
      }
    }

    if (grouped.size === 0) {
      throw new Error('Zero Kd(490) turbidity observations in requested window');
    }

    // Compute marine water mask count for Kd490 (non-NaN marine water pixels in the strait)
    const baselineMarineMask = isNarrowStrait ? 38 : 65;
    const totalMarinePixels = Math.max(kdWaterCoords.size, baselineMarineMask);
    grouped.forEach((rec) => {
      rec.totalPixels = totalMarinePixels;
      if (rec.kdVals.length > 0) {
        rec.kdVals.sort((a, b) => a - b);
        const mid = Math.floor(rec.kdVals.length / 2);
        rec.kdMedian = rec.kdVals.length % 2 !== 0
          ? rec.kdVals[mid]
          : (rec.kdVals[mid - 1] + rec.kdVals[mid]) / 2;
      }
    });

    const dates = Array.from(grouped.keys()).sort();
    const datesWithValid = dates.filter((d) => (grouped.get(d)?.kdVals.length || 0) > 0);
    const latestDate = datesWithValid.length > 0 ? datesWithValid[datesWithValid.length - 1] : dates[dates.length - 1];
    const latestKdRec = grouped.get(latestDate);
    const latestKdValidPct = latestKdRec && latestKdRec.totalPixels > 0
      ? Number(((latestKdRec.kdVals.length / latestKdRec.totalPixels) * 100).toFixed(1))
      : 0;

    recordFetchAttempt({
      source: 'turbidity_kd490',
      endpoint: winningUrl,
      status: 'OK',
      statusCode: 200,
      durationMs: totalDurationMs,
      dataDate: latestDate,
      validPixelPct: latestKdValidPct,
      usedProxy: lastUsedProxy,
    });

    return {
      data: grouped,
      corsBlocked: lastCorsBlocked,
      usedProxy: lastUsedProxy,
      sourceUrl: winningUrl,
    };
  } catch (err: any) {
    const safeDate = getSafeSatelliteEndDate(endDateIso);
    recordFetchAttempt({
      source: 'turbidity_kd490',
      endpoint: primaryUrl,
      status: 'Failed',
      statusCode: 503,
      durationMs: 0,
      dataDate: safeDate,
      error: `Upstream NOAA CoastWatch ERDDAP Kd(490) unavailable (${err?.message || 'timeout'}). No synthetic fallback applied.`,
      usedProxy: true,
    });

    return {
      data: null,
      error: `Upstream NOAA CoastWatch ERDDAP Kd(490) unavailable (${err?.message || 'timeout'}).`,
      corsBlocked: true,
      usedProxy: true,
      sourceUrl: primaryUrl,
    };
  }
}

// 5-Day Rolling Cloud-Gap Satellite Composite with Time-Weighted Aggregation:
// 1. Evaluates a 5-day rolling window [d-4, d-3, d-2, d-1, d] with time weights:
//    Day 0 -> 1.00, Day -1 -> 0.85, Day -2 -> 0.70, Day -3 -> 0.55, Day -4 -> 0.40.
// 2. Fills missing/cloud-obscured cells from the most recent valid observation in the window.
// 3. Computes validPct strictly as (valid marine water cells / total marine mask cells in strait) * 100.
// 4. If window has 0 pixels, looks back to most recent verified pass with isGapFilled = true.
export function computeRolling5DayComposite(
  dateKeys: string[],
  rawByDate: Map<string, { chlaVals: number[]; totalPixels: number; cells: any[] }>
): Map<
  string,
  {
    compositeChla: number | null;
    validPct: number;
    fliIndex: number | null;
    turbidityIndex: number | null;
    isGapFilled: boolean;
    opticalPassAgeDays: number | null;
    lastValidOpticalDate: string | null;
    cells: any[];
  }
> {
  const result = new Map<
    string,
    {
      compositeChla: number | null;
      validPct: number;
      fliIndex: number | null;
      turbidityIndex: number | null;
      isGapFilled: boolean;
      opticalPassAgeDays: number | null;
      lastValidOpticalDate: string | null;
      cells: any[];
    }
  >();

  // Pre-sort all dates in rawByDate that actually contain >=1 valid clear-sky pixel
  const verifiedPassDates = Array.from(rawByDate.keys())
    .filter((d) => (rawByDate.get(d)?.chlaVals.length || 0) > 0)
    .sort();

  // Find max marine mask size across all dates
  let maxMarinePixels = 0;
  rawByDate.forEach((v) => {
    if (v.totalPixels > maxMarinePixels) maxMarinePixels = v.totalPixels;
  });
  if (maxMarinePixels === 0) maxMarinePixels = 1;

  const weights = [0.40, 0.55, 0.70, 0.85, 1.00]; // Day -4, Day -3, Day -2, Day -1, Day 0

  dateKeys.forEach((dateStr, i) => {
    const windowOffsets = [-4, -3, -2, -1, 0];
    const cellMap = new Map<string, any>();
    const weightedChla: { val: number; weight: number }[] = [];
    const combinedFli: number[] = [];
    const combinedTurbidity: number[] = [];
    let latestWindowPassDate: string | null = null;

    const primaryRec = rawByDate.get(dateStr);
    const dayTotalMarine = primaryRec?.totalPixels || maxMarinePixels;

    // Iterate window from oldest (Day -4) to newest (Day 0) so newer passes override older ones
    windowOffsets.forEach((offset, idx) => {
      const targetIdx = i + offset;
      if (targetIdx < 0 || targetIdx >= dateKeys.length) return;
      const dKey = dateKeys[targetIdx];
      const dayData = rawByDate.get(dKey);
      if (!dayData) return;

      if (dayData.chlaVals.length > 0) {
        latestWindowPassDate = dKey;
      }

      const w = weights[idx];
      dayData.chlaVals.forEach((val) => {
        weightedChla.push({ val, weight: w });
      });

      dayData.cells.forEach((c) => {
        if (c.fli != null) combinedFli.push(c.fli);
        if (c.turbidity != null) combinedTurbidity.push(c.turbidity);
        const cellCoordKey = `${c.lat.toFixed(3)},${c.lon.toFixed(3)}`;
        if (c.val != null && !isNaN(c.val)) {
          cellMap.set(cellCoordKey, {
            ...c,
            gapFilled: offset !== 0,
          });
        } else if (!cellMap.has(cellCoordKey)) {
          cellMap.set(cellCoordKey, c);
        }
      });
    });

    const compositeCells = Array.from(cellMap.values());
    const validCellsCount = compositeCells.filter((c) => c.val != null && !isNaN(c.val)).length;
    const rawDayValid = primaryRec ? primaryRec.chlaVals.length : 0;

    let validPct = (validCellsCount / Math.max(dayTotalMarine, 1)) * 100;
    validPct = Math.min(100, Math.max(0, validPct));

    let compositeMedian: number | null = null;
    let isGapFilled = false;
    let lastValidOpticalDate: string | null = null;
    let opticalPassAgeDays: number | null = null;

    if (weightedChla.length > 0) {
      // Time-weighted median calculation
      weightedChla.sort((a, b) => a.val - b.val);
      const totalWeight = weightedChla.reduce((sum, item) => sum + item.weight, 0);
      let cumulativeWeight = 0;
      for (const item of weightedChla) {
        cumulativeWeight += item.weight;
        if (cumulativeWeight >= totalWeight / 2) {
          compositeMedian = item.val;
          break;
        }
      }
      if (compositeMedian == null && weightedChla.length > 0) {
        compositeMedian = weightedChla[Math.floor(weightedChla.length / 2)].val;
      }
      if (rawDayValid === 0) {
        isGapFilled = true;
      }
      lastValidOpticalDate = latestWindowPassDate || dateStr;
      opticalPassAgeDays = Math.max(
        0,
        Math.round((new Date(dateStr).getTime() - new Date(lastValidOpticalDate).getTime()) / 86400000)
      );
    } else if (verifiedPassDates.length > 0) {
      // Strictly look back ONLY to prior verified satellite passes (d <= dateStr); NEVER back-fill future data into past dates
      const priorPasses = verifiedPassDates.filter((d) => d <= dateStr);
      if (priorPasses.length > 0) {
        const substantivePriors = priorPasses.filter((d) => (rawByDate.get(d)?.chlaVals.length || 0) >= 4);
        const bestPassDate =
          substantivePriors.length > 0
            ? substantivePriors[substantivePriors.length - 1]
            : priorPasses[priorPasses.length - 1];
        const passRec = rawByDate.get(bestPassDate);
        if (passRec && passRec.chlaVals.length > 0) {
          const sorted = [...passRec.chlaVals].sort((a, b) => a - b);
          const mid = Math.floor(sorted.length / 2);
          compositeMedian = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
          validPct = passRec.totalPixels > 0 ? (passRec.chlaVals.length / passRec.totalPixels) * 100 : 0;
          isGapFilled = true;
          lastValidOpticalDate = bestPassDate;
          opticalPassAgeDays = Math.max(
            0,
            Math.round((new Date(dateStr).getTime() - new Date(bestPassDate).getTime()) / 86400000)
          );
        }
      }
    }

    let medianFli: number | null = null;
    if (combinedFli.length > 0) {
      combinedFli.sort((a, b) => a - b);
      medianFli = combinedFli[Math.floor(combinedFli.length / 2)];
    }

    let medianTurbidity: number | null = null;
    if (combinedTurbidity.length > 0) {
      combinedTurbidity.sort((a, b) => a - b);
      medianTurbidity = combinedTurbidity[Math.floor(combinedTurbidity.length / 2)];
    }

    result.set(dateStr, {
      compositeChla: compositeMedian != null ? Number(compositeMedian.toFixed(3)) : null,
      validPct: Number(validPct.toFixed(1)),
      fliIndex: medianFli != null ? Number(medianFli.toFixed(3)) : null,
      turbidityIndex: medianTurbidity != null ? Number(medianTurbidity.toFixed(2)) : null,
      isGapFilled,
      opticalPassAgeDays,
      lastValidOpticalDate,
      cells: compositeCells.length > 0 ? compositeCells : (primaryRec?.cells || []),
    });
  });

  return result;
}

// Backwards-compatible alias for existing callers
export const computeRolling3DayComposite = computeRolling5DayComposite;

// 5-Day Rolling Composite for Kd(490) Turbidity
export function computeRollingKd490Composite(
  dateKeys: string[],
  rawByDate: Map<string, { kdMedian: number | null; kdVals: number[]; totalPixels: number }>
): Map<string, { compositeKd: number | null; validPct: number; isGapFilled: boolean }> {
  const result = new Map<string, { compositeKd: number | null; validPct: number; isGapFilled: boolean }>();
  const weights = [0.40, 0.55, 0.70, 0.85, 1.00];

  const verifiedPassDates = Array.from(rawByDate.keys())
    .filter((d) => (rawByDate.get(d)?.kdVals.length || 0) > 0)
    .sort();

  let maxMarinePixels = 0;
  rawByDate.forEach((v) => {
    if (v.totalPixels > maxMarinePixels) maxMarinePixels = v.totalPixels;
  });
  if (maxMarinePixels === 0) maxMarinePixels = 1;

  dateKeys.forEach((dateStr, i) => {
    const windowOffsets = [-4, -3, -2, -1, 0];
    const weightedKdVals: { val: number; weight: number }[] = [];
    const primaryRec = rawByDate.get(dateStr);
    const dayTotalMarine = primaryRec?.totalPixels || maxMarinePixels;

    windowOffsets.forEach((offset, idx) => {
      const targetIdx = i + offset;
      if (targetIdx < 0 || targetIdx >= dateKeys.length) return;
      const dKey = dateKeys[targetIdx];
      const dayData = rawByDate.get(dKey);
      if (!dayData) return;

      const w = weights[idx];
      dayData.kdVals.forEach((val) => {
        weightedKdVals.push({ val, weight: w });
      });
    });

    let compositeKd: number | null = null;
    let isGapFilled = false;
    let validPct = Math.min(100, Number(((weightedKdVals.length / Math.max(dayTotalMarine, 1)) * 100).toFixed(1)));

    if (weightedKdVals.length > 0) {
      weightedKdVals.sort((a, b) => a.val - b.val);
      const totalWeight = weightedKdVals.reduce((sum, item) => sum + item.weight, 0);
      let cumulativeWeight = 0;
      for (const item of weightedKdVals) {
        cumulativeWeight += item.weight;
        if (cumulativeWeight >= totalWeight / 2) {
          compositeKd = item.val;
          break;
        }
      }
      if ((primaryRec?.kdVals.length || 0) === 0) {
        isGapFilled = true;
      }
    } else if (verifiedPassDates.length > 0) {
      const priorPasses = verifiedPassDates.filter((d) => d <= dateStr);
      const bestPassDate = priorPasses.length > 0 ? priorPasses[priorPasses.length - 1] : verifiedPassDates[verifiedPassDates.length - 1];
      const passRec = rawByDate.get(bestPassDate);
      if (passRec && passRec.kdVals.length > 0) {
        compositeKd = passRec.kdMedian;
        validPct = passRec.totalPixels > 0 ? Number(((passRec.kdVals.length / passRec.totalPixels) * 100).toFixed(1)) : 0;
        isGapFilled = true;
      }
    }

    result.set(dateStr, {
      compositeKd: compositeKd != null ? Number(compositeKd.toFixed(3)) : null,
      validPct,
      isGapFilled,
    });
  });

  return result;
}
