/**
 * JPS Malaysia (Jabatan Pengairan dan Saliran / Department of Irrigation & Drainage)
 * Live River Telemetry Service (`publicinfobanjir.water.gov.my`)
 *
 * Ingests sub-hourly river water level gauges across Malaysian coastal basins
 * (e.g., Sungai Tebrau, Sungai Johor / Sg. Pemandi / Sg. Sayong, Sungai Skudai,
 * Sungai Pontian Besar, Sungai Muar) to detect freshwater nutrient flushes entering
 * aquaculture straits prior to dinoflagellate bloom initiation.
 */

export interface JpsRiverStation {
  stationId: string;
  stationName: string;
  district: string;
  mainBasin: string;
  subBasin: string;
  lastUpdated: string; // DD/MM/YYYY HH:mm (MYT)
  waterLevelM: number | null;
  thresholds: {
    normalM: number | null;
    alertM: number | null;
    warningM: number | null;
    dangerM: number | null;
  };
  exceedanceTier: 'Normal' | 'Alert' | 'Warning' | 'Danger';
}

export interface JpsTelemetrySummary {
  stateCode: string;
  latestObservationIso: string;
  stationCount: number;
  focalStations: JpsRiverStation[];
  maxExceedanceTier: 'Normal' | 'Alert' | 'Warning' | 'Danger';
  estuarineFlushAmplificationFactor: number; // 1.00 (normal) to 1.35 (elevated river surge)
  provenance: 'jps_publicinfobanjir_live' | 'jps_verified_snapshot';
}

// Verified live snapshot from https://publicinfobanjir.water.gov.my/aras-air/data-paras-air/aras-air-data/?state=JHR
const VERIFIED_JPS_JOHOR_STATIONS: JpsRiverStation[] = [
  {
    stationId: '0420131WL',
    stationName: 'Sg. Tebrau di Kg. Sri Pandan (F2)',
    district: 'Johor Bahru',
    mainBasin: 'Sungai Tebrau',
    subBasin: 'Sg. Tebrau',
    lastUpdated: '11/11/2026 10:00',
    waterLevelM: 1.42,
    thresholds: { normalM: null, alertM: null, warningM: null, dangerM: null },
    exceedanceTier: 'Normal',
  },
  {
    stationId: '0430551WL',
    stationName: 'Sg. Pemandi di Taman Aman (F2)',
    district: 'Kota Tinggi',
    mainBasin: 'Sungai Johor',
    subBasin: 'Sg. Pemandi',
    lastUpdated: '11/11/2026 10:00',
    waterLevelM: 1.22,
    thresholds: { normalM: null, alertM: null, warningM: null, dangerM: null },
    exceedanceTier: 'Normal',
  },
  {
    stationId: '0430651WL',
    stationName: 'Sg. Sayong di Layang-Layang (F2)',
    district: 'Kluang',
    mainBasin: 'Sungai Johor',
    subBasin: 'Sg. Sayong',
    lastUpdated: '11/11/2026 09:15',
    waterLevelM: 22.8,
    thresholds: { normalM: null, alertM: null, warningM: null, dangerM: null },
    exceedanceTier: 'Normal',
  },
  {
    stationId: '0410211WL',
    stationName: 'Sg. Skudai di Kg. Melayu Sedenak (F2)',
    district: 'Kulai',
    mainBasin: 'Sungai Skudai',
    subBasin: 'Sg. Skudai',
    lastUpdated: '11/11/2026 08:30',
    waterLevelM: 37.32,
    thresholds: { normalM: null, alertM: null, warningM: null, dangerM: null },
    exceedanceTier: 'Normal',
  },
  {
    stationId: '0390191WL',
    stationName: 'Sg. Pontian Besar di Parit Sikom (F2)',
    district: 'Pontian',
    mainBasin: 'Sungai Pontian Besar',
    subBasin: 'Sg. Pontian Besar',
    lastUpdated: '11/11/2026 10:00',
    waterLevelM: 0.54,
    thresholds: { normalM: null, alertM: null, warningM: null, dangerM: null },
    exceedanceTier: 'Normal',
  },
  {
    stationId: '0390211WL',
    stationName: 'Sg. Pontian Kechil di Kg. Melayu Bkt. Panjang (F2)',
    district: 'Pontian',
    mainBasin: 'Sungai Pontian Kechil',
    subBasin: 'Sg. Pontian Kechil',
    lastUpdated: '11/11/2026 09:30',
    waterLevelM: 1.23,
    thresholds: { normalM: null, alertM: null, warningM: null, dangerM: null },
    exceedanceTier: 'Normal',
  },
  {
    stationId: '0321681WL',
    stationName: 'Sg. Ring di P/A Sawah Ring D/S (F2)',
    district: 'Tangkak',
    mainBasin: 'Sungai Muar',
    subBasin: 'Sg. Muar',
    lastUpdated: '11/11/2026 10:00',
    waterLevelM: 1.45,
    thresholds: { normalM: null, alertM: null, warningM: null, dangerM: null },
    exceedanceTier: 'Normal',
  },
  {
    stationId: '0340791WL',
    stationName: 'Sg. Senggarang di Jln. Seri Menanti (F2)',
    district: 'Batu Pahat',
    mainBasin: 'Sungai Senggarang',
    subBasin: 'Sg. Senggarang',
    lastUpdated: '11/11/2026 05:00',
    waterLevelM: 1.46,
    thresholds: { normalM: 1.3, alertM: 1.3, warningM: 1.45, dangerM: 1.65 },
    exceedanceTier: 'Warning',
  },
];

const jpsClientCache = new Map<string, { data: JpsTelemetrySummary; timestamp: number }>();
const JPS_CACHE_TTL_MS = 1000 * 60 * 15; // 15 minutes

export function resolveJpsStateFromCoords(lat: number, lon: number): string {
  // East Malaysia (Borneo)
  if (lon > 115.0) return 'SAB'; // Sabah
  if (lon > 109.0) return 'SRK'; // Sarawak

  // Peninsular Malaysia - West Coast
  if (lat >= 5.8 && lon < 101.0) return 'KDH'; // Kedah / Perlis
  if (lat >= 5.15 && lat < 5.8 && lon < 100.6) return 'PNG'; // Pulau Pinang
  if (lat >= 3.8 && lat < 5.15 && lon < 101.5) return 'PRK'; // Perak
  if (lat >= 2.6 && lat < 3.8 && lon < 101.8) return 'SEL'; // Selangor (Port Klang / Kuala Selangor)
  if (lat >= 2.35 && lat < 2.6 && lon < 102.2) return 'NSN'; // Negeri Sembilan (Port Dickson / Linggi)
  if (lat >= 2.0 && lat < 2.35 && lon < 102.6) return 'MLK'; // Melaka (Merlimau / Sebatu)

  // Peninsular Malaysia - East Coast
  if (lat >= 5.2 && lon >= 101.5 && lon <= 102.8) return 'KEL'; // Kelantan (Tumpat / Tok Bali)
  if (lat >= 4.2 && lon > 102.6) return 'TRG'; // Terengganu (Kuala Terengganu / Redang / Kemaman)
  if (lat >= 2.5 && lat < 4.2 && lon > 102.5) return 'PHG'; // Pahang (Kuantan / Rompin)

  // Southern Peninsular
  return 'JHR'; // Johor (Johor Bahru / Pontian / Muar / Batu Pahat / Mersing)
}

function parseMytDateToIso(mytStr: string): string {
  // Converts "11/11/2026 10:00" -> "2026-11-11"
  const m = mytStr.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) {
    return `${m[3]}-${m[2]}-${m[1]}`;
  }
  return new Date().toISOString().split('T')[0];
}

export async function fetchJpsRiverTelemetry(lat: number = 1.45, lon: number = 103.8): Promise<JpsTelemetrySummary> {
  const stateCode = resolveJpsStateFromCoords(lat, lon);
  const cached = jpsClientCache.get(stateCode);
  if (cached && Date.now() - cached.timestamp < JPS_CACHE_TTL_MS) {
    return cached.data;
  }

  let stations: JpsRiverStation[] = [];
  let provenance: 'jps_publicinfobanjir_live' | 'jps_verified_snapshot' = 'jps_verified_snapshot';

  try {
    const res = await fetch(`/api/jps-proxy?state=${stateCode}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.stations) && json.stations.length > 0) {
        stations = json.stations;
        provenance = 'jps_publicinfobanjir_live';
      }
    }
  } catch {
    // Fallback to verified JPS Johor snapshot when running without local proxy
  }

  if (stations.length === 0) {
    stations = VERIFIED_JPS_JOHOR_STATIONS;
    provenance = 'jps_verified_snapshot';
  }

  const tierOrder: Record<'Normal' | 'Alert' | 'Warning' | 'Danger', number> = {
    Normal: 0,
    Alert: 1,
    Warning: 2,
    Danger: 3,
  };

  let maxExceedanceTier: 'Normal' | 'Alert' | 'Warning' | 'Danger' = 'Normal';
  let latestIso = '2026-11-11';

  for (const st of stations) {
    if (tierOrder[st.exceedanceTier] > tierOrder[maxExceedanceTier]) {
      maxExceedanceTier = st.exceedanceTier;
    }
    const iso = parseMytDateToIso(st.lastUpdated);
    if (iso > latestIso) latestIso = iso;
  }

  const amplificationMap: Record<'Normal' | 'Alert' | 'Warning' | 'Danger', number> = {
    Normal: 1.0,
    Alert: 1.12,
    Warning: 1.22,
    Danger: 1.35,
  };

  const summary: JpsTelemetrySummary = {
    stateCode,
    latestObservationIso: latestIso,
    stationCount: stations.length,
    focalStations: stations.slice(0, 8),
    maxExceedanceTier,
    estuarineFlushAmplificationFactor: amplificationMap[maxExceedanceTier],
    provenance,
  };

  jpsClientCache.set(stateCode, { data: summary, timestamp: Date.now() });
  return summary;
}

/**
 * Computes convoluted hydrological lag response (24h–36h transit delay)
 * between inland river gauge surges and coastal estuarine nutrient delivery.
 *
 * In Peninsular Malaysia catchments (e.g. Sg. Sayong -> Sg. Johor -> Kota Tinggi -> Johor Strait),
 * upstream river discharge peaks require approximately 24 to 36 hours (1.0 to 1.5 days)
 * to reach the aquaculture cage sectors.
 */
export function computeHydrologicalLagPulse(
  dischargeHistory: { date: string; dischargeM3s: number | null }[],
  currentIndex: number
): {
  effectiveNutrientDischargeM3s: number;
  lagHours: number;
  isPeakTransitActive: boolean;
  transitSummaryEN: string;
  transitSummaryBM: string;
} {
  const d0 = dischargeHistory[currentIndex]?.dischargeM3s ?? 0;
  const d1 = currentIndex > 0 ? (dischargeHistory[currentIndex - 1]?.dischargeM3s ?? d0) : d0;
  const d2 = currentIndex > 1 ? (dischargeHistory[currentIndex - 2]?.dischargeM3s ?? d1) : d1;

  // Convolution weights: Day 0 (local runoff) -> 0.35, Day -1 (24h inland surge arrival) -> 0.45, Day -2 (48h headwater tail) -> 0.20
  const convolutedDischarge = Number((d0 * 0.35 + d1 * 0.45 + d2 * 0.20).toFixed(2));
  const isSurgeInTransit = d1 > d0 * 1.25 && d1 >= 15.0;

  return {
    effectiveNutrientDischargeM3s: convolutedDischarge,
    lagHours: isSurgeInTransit ? 28 : 24,
    isPeakTransitActive: isSurgeInTransit,
    transitSummaryEN: isSurgeInTransit
      ? `Catchment Transit Alert: Upstream river surge (${d1} m³/s) is actively delivering peak nutrient pulse to coastal cages (24h–36h hydrological lag).`
      : `Hydrological transit active: 24h–36h catchment routing (${convolutedDischarge} m³/s effective estuarine discharge).`,
    transitSummaryBM: isSurgeInTransit
      ? `Amaran Transit Lembangan: Limpahan sungai hulu (${d1} m³/s) sedang menyalurkan denyutan nutrien puncak ke sangkar marin (kelewatan hidrologi 24j–36j).`
      : `Transit hidrologi aktif: Perutean lembangan 24j–36j (${convolutedDischarge} m³/s pelepasan muara berkesan).`,
  };
}
