import { TidePoint, TideExtreme, TideStation, TideSummary } from '../types/tide';

export const MALAYSIA_TIDE_STATIONS: TideStation[] = [
  // --- Johor Strait ---
  {
    id: 'johor-causeway',
    name: 'Johor Bahru / Stulang Laut (Central Causeway)',
    nameBM: 'Johor Bahru / Stulang Laut (Tambak Johor)',
    state: 'Johor',
    lat: 1.468,
    lon: 103.785,
    sectorId: 'johor-strait',
    isPrimary: true,
  },
  {
    id: 'johor-senibong',
    name: 'Senibong Cove & Pasir Gudang (East Strait)',
    nameBM: 'Teluk Senibong & Pasir Gudang (Selat Timur)',
    state: 'Johor',
    lat: 1.472,
    lon: 103.845,
    sectorId: 'johor-strait',
  },
  {
    id: 'johor-teluk-jawa',
    name: 'Teluk Jawa Cage Aquaculture Demarcation',
    nameBM: 'Zon Sangkar Akuakultur Teluk Jawa',
    state: 'Johor',
    lat: 1.482,
    lon: 103.835,
    sectorId: 'johor-strait',
  },
  {
    id: 'johor-kukup',
    name: 'Kukup & Tanjung Pelepas (West Strait)',
    nameBM: 'Kukup & Pelabuhan Tanjung Pelepas (Selat Barat)',
    state: 'Johor',
    lat: 1.315,
    lon: 103.525,
    sectorId: 'johor-west-coast',
    isPrimary: true,
  },

  // --- Malacca Strait (West Coast Peninsular) ---
  {
    id: 'klang-port',
    name: 'Port Klang / Northport Approach',
    nameBM: 'Pelabuhan Klang / Laluan Northport',
    state: 'Selangor',
    lat: 3.000,
    lon: 101.350,
    sectorId: 'peninsular-west-central',
    isPrimary: true,
  },
  {
    id: 'penang-teluk-bahang',
    name: 'Penang / Teluk Bahang (CEMACS USM Marine Transect)',
    nameBM: 'Pulau Pinang / Teluk Bahang (Stesen Marin CEMACS USM)',
    state: 'Pulau Pinang',
    lat: 5.460,
    lon: 100.210,
    sectorId: 'peninsular-west-north',
    isPrimary: true,
  },
  {
    id: 'penang-swettenham',
    name: 'Penang Port / George Town Harbor',
    nameBM: 'Pelabuhan Pulau Pinang / George Town',
    state: 'Pulau Pinang',
    lat: 5.418,
    lon: 100.344,
    sectorId: 'peninsular-west-north',
  },
  {
    id: 'melaka-sebatu',
    name: 'Sebatu & Tanjung Kling (Mussel Raft Zone)',
    nameBM: 'Sebatu & Tanjung Kling (Zon Rakit Kupang Melaka)',
    state: 'Melaka',
    lat: 2.180,
    lon: 102.250,
    sectorId: 'peninsular-west-central',
  },
  {
    id: 'perak-lumut',
    name: 'Lumut Naval Base & Pulau Pangkor',
    nameBM: 'Pangkalan TLDM Lumut & Pulau Pangkor',
    state: 'Perak',
    lat: 4.230,
    lon: 100.620,
    sectorId: 'peninsular-west-central',
  },
  {
    id: 'kedah-langkawi',
    name: 'Kuah Harbor & Tanjung Rhu, Langkawi',
    nameBM: 'Pelabuhan Kuah & Tanjung Rhu, Langkawi',
    state: 'Kedah',
    lat: 6.310,
    lon: 99.850,
    sectorId: 'peninsular-west-north',
  },
  {
    id: 'kedah-kuala-muda',
    name: 'Kuala Muda & Tanjung Dawai (Pantai Merdeka), Kedah',
    nameBM: 'Kuala Muda & Tanjung Dawai (Pantai Merdeka), Kedah',
    state: 'Kedah',
    lat: 5.580,
    lon: 100.350,
    sectorId: 'peninsular-west-north',
  },
  {
    id: 'kedah-kuala-kedah',
    name: 'Kuala Kedah Passenger & Fishing Terminal',
    nameBM: 'Terminal Penumpang & Jeti Nelayan Kuala Kedah',
    state: 'Kedah',
    lat: 6.110,
    lon: 100.285,
    sectorId: 'peninsular-west-north',
  },
  {
    id: 'johor-muar',
    name: 'Muar Estuary & Parit Jawa Cockle Flats',
    nameBM: 'Muara Muar & Dataran Kerang Parit Jawa',
    state: 'Johor',
    lat: 1.980,
    lon: 102.550,
    sectorId: 'johor-west-coast',
  },

  // --- South China Sea (East Coast Peninsular) ---
  {
    id: 'johor-mersing-sedili',
    name: 'Tanjung Sedili & Mersing Coastal Approach',
    nameBM: 'Tanjung Sedili & Laluan Pantai Mersing',
    state: 'Johor',
    lat: 2.180,
    lon: 104.120,
    sectorId: 'johor-east-coast',
    isPrimary: true,
  },
  {
    id: 'pahang-kuantan',
    name: 'Kuantan Deepwater Port & Teluk Chempedak',
    nameBM: 'Pelabuhan Kuantan & Teluk Chempedak',
    state: 'Pahang',
    lat: 3.970,
    lon: 103.430,
    sectorId: 'peninsular-east-north',
    isPrimary: true,
  },
  {
    id: 'terengganu-kemaman',
    name: 'Kemaman & Kuala Terengganu Coastal Waterway',
    nameBM: 'Kemaman & Perairan Kuala Terengganu',
    state: 'Terengganu',
    lat: 5.330,
    lon: 103.140,
    sectorId: 'peninsular-east-north',
  },
  {
    id: 'pahang-tioman',
    name: 'Pulau Tioman Marine Sanctuary (Tekek)',
    nameBM: 'Taman Laut Pulau Tioman (Tekek)',
    state: 'Pahang',
    lat: 2.810,
    lon: 104.160,
    sectorId: 'johor-east-coast',
  },
  {
    id: 'kelantan-tumpat',
    name: 'Tumpat & Tok Bali Marine Fishing Port',
    nameBM: 'Pelabuhan Perikanan Tumpat & Tok Bali',
    state: 'Kelantan',
    lat: 6.200,
    lon: 102.160,
    sectorId: 'peninsular-east-north',
  },

  // --- Sabah & Federal Territories ---
  {
    id: 'sabah-kk-sepanggar',
    name: 'Sepanggar Bay & Kota Kinabalu Port',
    nameBM: 'Teluk Sepanggar & Pelabuhan Kota Kinabalu',
    state: 'Sabah',
    lat: 5.990,
    lon: 116.080,
    sectorId: 'sabah-west-coast',
    isPrimary: true,
  },
  {
    id: 'sabah-sandakan',
    name: 'Sandakan Bay & Sulu Sea Gateway',
    nameBM: 'Teluk Sandakan & Pintu Masuk Laut Sulu',
    state: 'Sabah',
    lat: 5.830,
    lon: 118.120,
    sectorId: 'sabah-east-coast',
    isPrimary: true,
  },
  {
    id: 'sabah-tawau',
    name: 'Tawau Harbor & Cowie Bay',
    nameBM: 'Pelabuhan Tawau & Teluk Cowie',
    state: 'Sabah',
    lat: 4.240,
    lon: 117.880,
    sectorId: 'sabah-east-coast',
  },
  {
    id: 'ft-labuan',
    name: 'Victoria Harbor & Deepwater Terminal, Labuan',
    nameBM: 'Pelabuhan Victoria & Terminal Laut Dalam, Labuan',
    state: 'W.P. Labuan',
    lat: 5.280,
    lon: 115.240,
    sectorId: 'labuan-brunei-bay',
    isPrimary: true,
  },
  {
    id: 'ft-labuan-kuraman',
    name: 'Pulau Kuraman & Rusukan Marine Sanctuary, Labuan',
    nameBM: 'Taman Laut Pulau Kuraman & Rusukan, Labuan',
    state: 'W.P. Labuan',
    lat: 5.220,
    lon: 115.215,
    sectorId: 'labuan-brunei-bay',
  },
  {
    id: 'ft-labuan-menumbok',
    name: 'Labuan Strait & Menumbok Channel Approach',
    nameBM: 'Selat Labuan & Laluan Feri Menumbok',
    state: 'W.P. Labuan / Sabah',
    lat: 5.310,
    lon: 115.340,
    sectorId: 'labuan-brunei-bay',
  },
  {
    id: 'sabah-lahad-datu',
    name: 'Darvel Bay & Lahad Datu Aquaculture Zone',
    nameBM: 'Teluk Darvel & Zon Akuakultur Lahad Datu',
    state: 'Sabah',
    lat: 5.020,
    lon: 118.330,
    sectorId: 'sabah-east-coast',
  },

  // --- Sarawak ---
  {
    id: 'sarawak-kuching-muara',
    name: 'Muara Tebas & Kuching Estuary (Santubong)',
    nameBM: 'Muara Tebas & Muara Kuching (Santubong)',
    state: 'Sarawak',
    lat: 1.640,
    lon: 110.500,
    sectorId: 'sarawak-waters',
    isPrimary: true,
  },
  {
    id: 'sarawak-bintulu',
    name: 'Bintulu Deepwater Port & Tg. Kidurong',
    nameBM: 'Pelabuhan Bintulu & Tanjung Kidurong',
    state: 'Sarawak',
    lat: 3.260,
    lon: 113.060,
    sectorId: 'sarawak-waters',
    isPrimary: true,
  },
  {
    id: 'sarawak-miri',
    name: 'Miri Offshore Marina & Baram Delta',
    nameBM: 'Marina Pesisir Miri & Delta Baram',
    state: 'Sarawak',
    lat: 4.380,
    lon: 113.970,
    sectorId: 'sarawak-waters',
  },
  {
    id: 'sarawak-rajang',
    name: 'Tanjung Manis Port & Rajang River Mouth',
    nameBM: 'Pelabuhan Tanjung Manis & Muara Sungai Rajang',
    state: 'Sarawak',
    lat: 2.150,
    lon: 111.340,
    sectorId: 'sarawak-waters',
  },
];

// In-memory cache for API tide requests (30-minute TTL)
const tideMemoryCache = new Map<string, { data: TideSummary; timestamp: number }>();
const TIDE_CACHE_TTL_MS = 1000 * 60 * 30;

/**
 * Finds the closest Malaysian coastal tide station to given coordinates
 */
export function getClosestStation(lat: number, lon: number, sectorId?: string): TideStation {
  if (sectorId && sectorId !== 'all-malaysia') {
    const sectorStation = MALAYSIA_TIDE_STATIONS.find(
      (s) => s.sectorId === sectorId && s.isPrimary
    );
    if (sectorStation) return sectorStation;
  }

  let closest = MALAYSIA_TIDE_STATIONS[0];
  let minDistance = Infinity;

  for (const station of MALAYSIA_TIDE_STATIONS) {
    const dLat = station.lat - lat;
    const dLon = station.lon - lon;
    const distSq = dLat * dLat + dLon * dLon;
    if (distSq < minDistance) {
      minDistance = distSq;
      closest = station;
    }
  }

  return closest;
}

/**
 * Generates astronomical harmonic tides as fallback or when offline
 */
export function generateHarmonicTides(
  station: TideStation,
  startDate: Date = new Date(),
  totalHours: number = 96
): TideSummary {
  const points: TidePoint[] = [];
  const startEpoch = startDate.getTime() - 24 * 3600 * 1000; // start 24h ago

  // Harmonic constituents calibrated for Malaysian shallow seas (M2, S2, K1, O1)
  const isMalaccaStrait = station.lon < 103.5 && station.lat < 6.5;
  const isEastCoast = station.lon >= 103.5 && station.lat > 2.0 && station.lat < 7.0;
  const isBorneo = station.lon > 109.0;

  let m2Amp = 1.35;
  let s2Amp = 0.50;
  let k1Amp = 0.35;
  let o1Amp = 0.25;

  if (isMalaccaStrait) {
    m2Amp = 1.45;
    s2Amp = 0.55;
    k1Amp = 0.28;
    o1Amp = 0.20;
  } else if (isEastCoast) {
    m2Amp = 0.95;
    s2Amp = 0.35;
    k1Amp = 0.55;
    o1Amp = 0.40;
  } else if (isBorneo) {
    m2Amp = 1.10;
    s2Amp = 0.40;
    k1Amp = 0.48;
    o1Amp = 0.35;
  }

  const nowEpoch = Date.now();

  for (let i = 0; i < totalHours; i++) {
    const tEpoch = startEpoch + i * 3600 * 1000;
    const tHours = (tEpoch - startEpoch) / (1000 * 3600);
    const d = new Date(tEpoch);
    const isoStr = d.toISOString().slice(0, 16);

    // M2 (12.42h), S2 (12.00h), K1 (23.93h), O1 (25.82h)
    const h =
      m2Amp * Math.cos((2 * Math.PI * tHours) / 12.42 + 0.8) +
      s2Amp * Math.cos((2 * Math.PI * tHours) / 12.00 + 0.3) +
      k1Amp * Math.cos((2 * Math.PI * tHours) / 23.93 + 1.2) +
      o1Amp * Math.cos((2 * Math.PI * tHours) / 25.82 + 2.1);

    const roundedH = Math.round(h * 100) / 100;
    const isCurrent = Math.abs(tEpoch - nowEpoch) < 30 * 60 * 1000;

    points.push({
      time: isoStr,
      height: roundedH,
      isCurrent,
    });
  }

  return processTidePoints(points, station, 'astronomical-harmonic');
}

/**
 * Identifies local peaks (high tide) and troughs (low tide) from continuous hourly data
 */
function findExtremes(points: TidePoint[]): TideExtreme[] {
  const extremes: TideExtreme[] = [];

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1].height;
    const curr = points[i].height;
    const next = points[i + 1].height;

    const d = new Date(points[i].time);
    const formattedTime = d.toLocaleTimeString('en-MY', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const formattedDate = d.toLocaleDateString('en-MY', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });

    if (curr > prev && curr >= next) {
      points[i].type = 'high';
      points[i].label = 'Air Pasang';
      extremes.push({
        time: points[i].time,
        height: curr,
        type: 'high',
        formattedTime,
        formattedDate,
      });
    } else if (curr < prev && curr <= next) {
      points[i].type = 'low';
      points[i].label = 'Air Surut';
      extremes.push({
        time: points[i].time,
        height: curr,
        type: 'low',
        formattedTime,
        formattedDate,
      });
    }
  }

  return extremes;
}

/**
 * Processes raw hourly tide heights into a complete TideSummary object
 */
function processTidePoints(
  points: TidePoint[],
  station: TideStation,
  source: 'open-meteo-marine' | 'astronomical-harmonic'
): TideSummary {
  const extremes = findExtremes(points);
  const now = new Date();
  const nowTime = now.getTime();

  // Find current height (closest point to now)
  let closestPoint = points[0];
  let minDiff = Infinity;
  let currentIndex = 0;

  points.forEach((p, idx) => {
    const pTime = new Date(p.time).getTime();
    const diff = Math.abs(pTime - nowTime);
    if (diff < minDiff) {
      minDiff = diff;
      closestPoint = p;
      currentIndex = idx;
    }
  });

  const currentHeight = closestPoint.height;

  // Determine rising or falling trend
  const nextPoint = points[Math.min(currentIndex + 1, points.length - 1)];
  const trend: 'rising' | 'falling' = nextPoint.height >= currentHeight ? 'rising' : 'falling';

  // Find next upcoming high tide and low tide
  const futureExtremes = extremes.filter((e) => new Date(e.time).getTime() > nowTime);
  const nextHighTide = futureExtremes.find((e) => e.type === 'high') || null;
  const nextLowTide = futureExtremes.find((e) => e.type === 'low') || null;

  // Calculate 24-hour tidal range (spring vs neap)
  const next24hExtremes = futureExtremes.filter(
    (e) => new Date(e.time).getTime() <= nowTime + 24 * 3600 * 1000
  );
  let maxH = currentHeight;
  let minH = currentHeight;

  if (next24hExtremes.length > 0) {
    maxH = Math.max(...next24hExtremes.map((e) => e.height));
    minH = Math.min(...next24hExtremes.map((e) => e.height));
  } else {
    const next24Points = points.slice(currentIndex, currentIndex + 24);
    if (next24Points.length > 0) {
      maxH = Math.max(...next24Points.map((p) => p.height));
      minH = Math.min(...next24Points.map((p) => p.height));
    }
  }

  const tidalRange24h = Math.round((maxH - minH) * 100) / 100;

  // Oceanographic Tidal Phase Classification:
  // Spring Tide (Air Pasang Perbani / Besar): > 2.0m range
  // Moderate: 1.2m - 2.0m
  // Neap Tide (Air Pasang Anak): < 1.2m
  let tidalPhase: 'spring' | 'neap' | 'moderate' = 'moderate';
  let habFlushingStatus: 'high_flushing' | 'moderate_flushing' | 'stagnant_bloom_risk' = 'moderate_flushing';
  let habRiskImplication = '';
  let habRiskImplicationBM = '';

  if (tidalRange24h >= 2.0) {
    tidalPhase = 'spring';
    habFlushingStatus = 'high_flushing';
    habRiskImplication =
      'Spring Tide (Air Pasang Perbani / Besar) active. High tidal range and strong hydrodynamic flushing help disperse phytoplankton biomass and break up surface scums in coastal channels.';
    habRiskImplicationBM =
      'Air Pasang Perbani / Besar aktif. Julat pasang surut tinggi dan arus hidrodinamik kuat membantu menyuraikan biojisim fitoplankton serta memecahkan lapisan alga di laluan perairan.';
  } else if (tidalRange24h <= 1.2) {
    tidalPhase = 'neap';
    habFlushingStatus = 'stagnant_bloom_risk';
    habRiskImplication =
      'Neap Tide (Air Pasang Anak) active. Sluggish tidal currents and low exchange rate increase water residence time, heightening the risk of bloom accumulation and stagnation in semi-enclosed straits and aquaculture cage zones.';
    habRiskImplicationBM =
      'Air Pasang Anak aktif. Arus pasang surut perlahan dan kadar pertukaran air rendah meningkatkan tempoh takungan air, menaikkan risiko pengumpulan dan kepekatan ledakan alga di zon sangkar akuakultur dan selat terlindung.';
  } else {
    tidalPhase = 'moderate';
    habFlushingStatus = 'moderate_flushing';
    habRiskImplication =
      'Moderate tidal range. Normal diurnal/semi-diurnal tidal oscillations providing standard coastal water circulation.';
    habRiskImplicationBM =
      'Julat pasang surut sederhana. Ayunan pasang surut biasa memberikan peredaran air pantai yang stabil.';
  }

  return {
    currentHeight,
    trend,
    nextHighTide,
    nextLowTide,
    tidalRange24h,
    tidalPhase,
    habFlushingStatus,
    habRiskImplication,
    habRiskImplicationBM,
    hourlyPoints: points,
    extremes,
    stationName: station.name,
    stationNameBM: station.nameBM,
    source,
  };
}

/**
 * Fetches real-time hourly tide predictions for a Malaysian coastal location
 * from Open-Meteo Marine API, with automatic fallback to astronomical harmonic calculation.
 */
export async function fetchTideForStation(station: TideStation): Promise<TideSummary> {
  const cacheKey = `tide_${station.id}`;
  const cached = tideMemoryCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < TIDE_CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    // Open-Meteo Marine API: past 1 day + forecast 3 days = 96 continuous hours
    const url = `https://marine-api.open-meteo.com/v1/marine?latitude=${station.lat}&longitude=${station.lon}&hourly=sea_level_height_msl&past_days=1&forecast_days=3&timezone=Asia%2FSingapore`;

    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });

    if (!res.ok) {
      throw new Error(`Tide API returned HTTP ${res.status}`);
    }

    const data = await res.json();
    const times: string[] = data.hourly?.time || [];
    const heights: (number | null)[] = data.hourly?.sea_level_height_msl || [];

    if (!times.length || !heights.length) {
      throw new Error('No tide data received from marine endpoint');
    }

    const nowEpoch = Date.now();
    const points: TidePoint[] = [];

    for (let i = 0; i < times.length; i++) {
      const h = heights[i];
      if (h != null && !isNaN(h)) {
        const tEpoch = new Date(times[i]).getTime();
        const isCurrent = Math.abs(tEpoch - nowEpoch) < 30 * 60 * 1000;
        points.push({
          time: times[i],
          height: Math.round(h * 100) / 100,
          isCurrent,
        });
      }
    }

    if (points.length < 24) {
      throw new Error('Insufficient tide data points received');
    }

    const summary = processTidePoints(points, station, 'open-meteo-marine');
    tideMemoryCache.set(cacheKey, { data: summary, timestamp: Date.now() });
    return summary;
  } catch (err) {
    console.warn(`[TideService] Live marine tide fetch failed for ${station.name}, using astronomical harmonic fallback:`, err);
    const fallbackSummary = generateHarmonicTides(station);
    return fallbackSummary;
  }
}
