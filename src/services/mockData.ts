import { AreaConfig, DailyIndicator, LowReliabilityZone, RiskThresholds, RiskWeights } from '../types/hab';
import { computeDailyIndicators } from './riskEngine';
import { getStoredFetchLogs, recordFetchAttempt } from './healthTracker';

export function generateDemoData(
  area: AreaConfig,
  weights: RiskWeights,
  thresholds: RiskThresholds,
  turbidZones: LowReliabilityZone[],
  daysCount: number = 60
): DailyIndicator[] {
  const today = new Date();
  const rawDays: any[] = [];

  // Base parameters calibrated per Malaysian marine zone
  let baseChla = 1.6; // mg/m³
  let baseSst = 29.6; // °C
  if (area.id === 'johor-strait') {
    baseChla = 2.8; // Estuarine semi-enclosed strait
  } else if (area.id === 'johor-west-coast') {
    baseChla = 2.2;
  } else if (area.id === 'peninsular-west-north') {
    baseChla = 2.4; // Penang & Perak high aquaculture cage nutrient load
    baseSst = 30.0;
  } else if (area.id === 'peninsular-west-central') {
    baseChla = 2.1; // Port Klang & Melaka coastal mudflats
    baseSst = 29.7;
  } else if (area.id === 'peninsular-east-north') {
    baseChla = 1.2; // Open South China Sea shelf
    baseSst = 29.4;
  } else if (area.id === 'sarawak-waters') {
    baseChla = 1.6; // Continental shelf with Rajang river discharge
    baseSst = 29.7;
  } else if (area.id === 'labuan-brunei-bay') {
    baseChla = 2.0; // W.P. Labuan & Brunei Bay - Pyrodinium corridor
    baseSst = 30.1; // Warm sheltered marine park & anchorage
  } else if (area.id === 'sabah-west-coast') {
    baseChla = 2.0; // Kota Kinabalu & Sepanggar Bay - Pyrodinium hotspot
    baseSst = 30.2; // Warm, sheltered bays
  } else if (area.id === 'sabah-east-coast') {
    baseChla = 1.3; // Coral reef & Sulu/Celebes deep trench waters
    baseSst = 29.5;
  } else if (area.id === 'all-malaysia') {
    baseChla = 1.7;
    baseSst = 29.8;
  } else if (area.id === 'us-gulf-florida') {
    baseChla = 1.8; // Subtropical Gulf of Mexico coastal shelf
    baseSst = 27.5;
  } else if (area.id === 'japan-seto-inland') {
    baseChla = 2.2; // Temperate semi-enclosed inland sea
    baseSst = 22.8;
  } else if (area.id === 'chile-patagonia-fjords') {
    baseChla = 1.9; // Cold subantarctic glacial fjord salmon waters
    baseSst = 13.5;
  } else if (area.id === 'spain-galicia-rias') {
    baseChla = 2.4; // Coastal upwelling ria with rich nutrients
    baseSst = 17.2;
  } else if (area.id === 'baltic-sea-nordic') {
    baseChla = 3.1; // Brackish, low-salinity summer cyanobacteria waters
    baseSst = 16.8;
  } else if (area.id === 'aus-tasman-shelf') {
    baseChla = 1.5; // Southern ocean shelf waters
    baseSst = 15.4;
  }

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];

    // Simulate tropical seasonal & meteorological cycles for Southeast Asia / Johor:
    // - Northeast Monsoon (Nov-Feb): Stronger winds, high cloud cover, heavy rainfall surges
    // - Inter-monsoon 1 (Mar-May): Calm stagnant winds, peak thermal SST warming (April-May), high bloom risk
    // - Southwest Monsoon (Jun-Sep): Moderate southerly winds, localized coastal upwelling & nutrient surges
    // - Inter-monsoon 2 (Oct-Nov): Convective afternoon thunderstorms, transition into NE monsoon
    const month = d.getMonth(); // 0 = Jan, 1 = Feb, ..., 11 = Dec
    const isInterMonsoonWarmth = month === 3 || month === 4; // April-May (historically warmest, calmest)
    const isNEMonsoon = month === 10 || month === 11 || month === 0 || month === 1; // Nov-Feb (wet, cloudy)
    const isSWMonsoon = month >= 5 && month <= 8; // Jun-Sep

    // Base seasonal offsets
    const seasonalSstOffset = isInterMonsoonWarmth ? 0.9 : isNEMonsoon ? -0.5 : 0.2;
    const seasonalWindOffset = isInterMonsoonWarmth ? -1.2 : isNEMonsoon ? 1.5 : 0.4;
    const seasonalRainFactor = isNEMonsoon ? 1.8 : isInterMonsoonWarmth ? 0.6 : 1.0;

    // Ambient baseline observations - NO synthetic or fake bloom spikes
    const isBloomWindow = false;

    // Cloud cover days (higher in NE monsoon, sparse in dry periods; i > 0 so today i=0 has clear valid data)
    const isCloudCoverDay = i > 0 && (isNEMonsoon ? (i % 7 === 0 || i % 11 === 0) : (i % 19 === 0));

    let windMean = Math.max(1.8, 3.4 + seasonalWindOffset + Math.sin(i * 0.35) * 1.5);
    let windMax = windMean + 2.0;
    let precip = Math.max(0, Math.sin(i * 0.45) * 4 * seasonalRainFactor);

    if (isBloomWindow) {
      windMean = 2.0; // Stagnation under 3 m/s
      windMax = 3.1;
    }

    // SST variation
    let sst = baseSst + seasonalSstOffset + Math.sin(i * 0.08) * 0.4;
    if (isBloomWindow) {
      sst += 0.95; // Thermal warming pulse
    }

    // Chlorophyll baseline + seasonal natural variation
    let chla = baseChla + (isInterMonsoonWarmth ? 0.6 : 0) + Math.sin(i * 0.25) * 0.35;

    // Cloud valid pixel % (high valid pixel percentage on today i=0)
    let validPixelPct = i === 0 ? 84.5 : isNEMonsoon ? (55 + Math.abs(Math.sin(i * 1.7)) * 35) : (75 + Math.abs(Math.cos(i * 1.3)) * 20);
    if (isCloudCoverDay) {
      validPixelPct = 16.5; // Trigger "Insufficient data"
      chla = baseChla;
    }

    // Simulate Bloom-specific optical indices
    const isEstuary = area.id === 'johor-strait' || area.id === 'johor-west-coast';
    const isNarrowStrait = (area.bbox.maxLat - area.bbox.minLat) <= 0.3 && (area.bbox.maxLon - area.bbox.minLon) <= 0.6;
    const satelliteSensor = isNarrowStrait ? 'Sentinel-3 OLCI (300m)' : 'VIIRS SNPP/NOAA-20 (750m)';
    const sensorResolutionMeters = isNarrowStrait ? 300 : 750;

    // During true blooms, FLI increases significantly (>0.15); during non-bloom muddy periods, FLI is near zero
    const fliIndex = isBloomWindow
      ? Number((0.22 + Math.sin(i * 0.4) * 0.08).toFixed(3))
      : Number((0.02 + (isEstuary ? -0.01 : 0.02)).toFixed(3));

    const turbidityIndex = isEstuary
      ? Number((0.68 + Math.sin(i * 0.2) * 0.15).toFixed(2))
      : Number((0.18 + Math.sin(i * 0.2) * 0.06).toFixed(2));

    const isGapFilled = isCloudCoverDay;

    rawDays.push({
      date: dateStr,
      chlaMedian: chla,
      validPixelPct,
      sstMedian: sst,
      fliIndex,
      turbidityIndex,
      isGapFilled,
      satelliteSensor,
      sensorResolutionMeters,
      weather: {
        date: dateStr,
        precipitation: Number(precip.toFixed(1)),
        windSpeedMean: Number(windMean.toFixed(1)),
        windSpeedMax: Number(windMax.toFixed(1)),
        waveHeightMax: Number((0.4 + Math.sin(i) * 0.2).toFixed(2)),
      },
    });
  }

  return computeDailyIndicators(
    area.id,
    rawDays,
    weights,
    thresholds,
    turbidZones
  );
}
