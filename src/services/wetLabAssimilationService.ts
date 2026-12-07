import { DailyIndicator, WetLabFieldSample } from '../types/hab';
import { computeBloomDriftForecast } from './oceanDriftService';

const STORAGE_KEY_WET_LAB_SAMPLES = 'johor_hab_wet_lab_samples_v1';

export function getWetLabSamples(): WetLabFieldSample[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_WET_LAB_SAMPLES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getActiveWetLabSampleForArea(areaId: string, referenceDateIso?: string): WetLabFieldSample | null {
  const samples = getWetLabSamples();
  const nowMs = referenceDateIso ? new Date(referenceDateIso + 'T23:59:59Z').getTime() : Date.now();
  const active = samples.filter((s) => {
    if (s.areaId !== areaId) return false;
    const expMs = new Date(s.expiresAt).getTime();
    const createdMs = new Date(s.timestamp).getTime();
    return nowMs >= createdMs - 24 * 3600 * 1000 && nowMs <= expMs;
  });
  if (active.length === 0) return null;
  return active.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
}

export function computeWetLabBayesianScore(sample: {
  dominantSpecies: string;
  cellDensityCellsL: number;
  pspToxinUg100g: number | null;
  dissolvedOxygenMgL: number | null;
}): number {
  const sp = sample.dominantSpecies.toLowerCase();
  const cells = Math.max(0, sample.cellDensityCellsL || 0);
  const psp = sample.pspToxinUg100g ?? 0;
  const doMgL = sample.dissolvedOxygenMgL;

  let baseScore = 20;

  // 1. Paralytic Shellfish Poisoning (PSP) producers: Alexandrium / Pyrodinium / Gymnodinium
  if (sp.includes('alexandrium') || sp.includes('pyrodinium') || sp.includes('gymnodinium')) {
    if (psp >= 80 || cells >= 5000) baseScore = 94;
    else if (psp >= 40 || cells >= 1000) baseScore = 78;
    else if (psp >= 15 || cells >= 300) baseScore = 56;
    else baseScore = 35;
  }
  // 2. Ichthyotoxic gill-damaging dinoflagellates & raphidophytes: Karlodinium / Margalefidinium / Karenia / Chattonella
  else if (
    sp.includes('karlodinium') ||
    sp.includes('margalefidinium') ||
    sp.includes('cochlodinium') ||
    sp.includes('karenia') ||
    sp.includes('chattonella') ||
    sp.includes('heterosigma')
  ) {
    if (cells >= 500000) baseScore = 92;
    else if (cells >= 200000) baseScore = 76;
    else if (cells >= 50000) baseScore = 58;
    else if (cells >= 10000) baseScore = 40;
    else baseScore = 25;
  }
  // 3. Benign coastal diatoms (Skeletonema, Chaetoceros, Thalassiosira, Nitzschia)
  else if (
    sp.includes('skeletonema') ||
    sp.includes('chaetoceros') ||
    sp.includes('thalassiosira') ||
    sp.includes('benign') ||
    sp.includes('diatom')
  ) {
    // Benign diatoms suppress false-positive optical satellite alarms unless biomass causes extreme hypoxia
    if (cells >= 3000000) baseScore = 54;
    else if (cells >= 1000000) baseScore = 34;
    else baseScore = 18;
  } else {
    // General phytoplankton assemblage
    if (cells >= 500000) baseScore = 70;
    else if (cells >= 150000) baseScore = 50;
    else baseScore = 26;
  }

  // 4. Dissolved Oxygen hypoxia modifier (Garcia & Gordon / DOF cage mortality threshold < 4.0 mg/L)
  if (doMgL != null) {
    if (doMgL < 2.5) baseScore = Math.max(baseScore, 95);
    else if (doMgL < 3.8) baseScore = Math.max(baseScore + 16, 75);
    else if (doMgL < 4.8) baseScore += 8;
  }

  // 5. Explicit ELISA / HPLC PSP Toxin override (Regulatory closure limit = 80 µg STX eq / 100g)
  if (psp >= 80) {
    baseScore = Math.max(baseScore, 96);
  } else if (psp >= 40) {
    baseScore = Math.max(baseScore, 76);
  }

  return Math.max(5, Math.min(99, Math.round(baseScore)));
}

export function addWetLabSample(
  input: Omit<WetLabFieldSample, 'id' | 'timestamp' | 'expiresAt' | 'bayesianRiskOverride'>
): WetLabFieldSample {
  const now = new Date();
  const expires = new Date(now.getTime() + 72 * 3600 * 1000); // 72-hour valid assimilation window
  const bayesianRiskOverride = computeWetLabBayesianScore({
    dominantSpecies: input.dominantSpecies,
    cellDensityCellsL: input.cellDensityCellsL,
    pspToxinUg100g: input.pspToxinUg100g,
    dissolvedOxygenMgL: input.dissolvedOxygenMgL,
  });

  const record: WetLabFieldSample = {
    ...input,
    id: `wetlab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: now.toISOString(),
    expiresAt: expires.toISOString(),
    bayesianRiskOverride,
  };

  const existing = getWetLabSamples();
  const updated = [record, ...existing].slice(0, 50);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY_WET_LAB_SAMPLES, JSON.stringify(updated));
    } catch {
      // ignore storage errors
    }
  }
  return record;
}

export function deleteWetLabSample(id: string): void {
  const existing = getWetLabSamples().filter((s) => s.id !== id);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY_WET_LAB_SAMPLES, JSON.stringify(existing));
    } catch {
      // ignore
    }
  }
}

/**
 * Generates a standardized peer-review-ready CSV dataset of the 60-day multi-parameter indicators
 * for R, Python (pandas), MATLAB, or Excel analysis.
 */
export function exportIndicatorsToCsv(areaId: string, areaName: string, indicators: DailyIndicator[]): string {
  const headers = [
    'Date_ISO',
    'Area_ID',
    'Area_Name',
    'Risk_Score_0_100',
    'Risk_CI95_Lower',
    'Risk_CI95_Upper',
    'Uncertainty_Margin_95',
    'Risk_Level',
    'Chla_Median_mg_m3',
    'Chla_CMEMS_Baseline_mg_m3',
    'Chla_ZScore_SD',
    'Chla_3Day_Growth_Rate',
    'SST_Median_C',
    'SST_CMEMS_Baseline_C',
    'SST_Anomaly_C',
    'Kd490_Turbidity_m_inv',
    'Simpson_Stratification_Phi_J_m3',
    'Water_Column_State',
    'Dominant_Algal_Group',
    'Spectral_Discrimination_Ratio',
    'Offshore_Bloom_Extension_km',
    'Wind_Speed_Mean_m_s',
    'Wind_Stagnation_Days',
    'Rain_Daily_mm',
    'Rain_7Day_Sum_mm',
    'River_Discharge_m3_s',
    'Tidal_Phase',
    'Valid_Optical_Pixel_Pct',
    'Optical_Pass_Age_Days',
    'West_Strait_Salinity_PSU',
    'Central_Strait_Salinity_PSU',
    'East_Strait_Salinity_PSU',
    'Wet_Lab_Assimilated',
  ];

  const rows = indicators.map((ind) => {
    const westSal = ind.straitSubZones?.find((z) => z.id === 'west')?.salinityEstimatePsu ?? '';
    const centralSal = ind.straitSubZones?.find((z) => z.id === 'central')?.salinityEstimatePsu ?? '';
    const eastSal = ind.straitSubZones?.find((z) => z.id === 'east')?.salinityEstimatePsu ?? '';

    const vals = [
      ind.date,
      areaId,
      `"${areaName.replace(/"/g, '""')}"`,
      ind.riskScore ?? '',
      ind.riskScoreCi95Lower ?? '',
      ind.riskScoreCi95Upper ?? '',
      ind.uncertaintyMargin95 ?? '',
      ind.riskLevel,
      ind.chlaMedian ?? '',
      ind.cmemsBaselineChla ?? ind.chlaBaselineMean ?? '',
      ind.chlaZScore ?? '',
      ind.chla3DayGrowthRate ?? '',
      ind.sstMedian ?? '',
      ind.cmemsBaselineSst ?? ind.sstBaselineMean ?? '',
      ind.sstAnomaly ?? '',
      ind.kd490Median ?? '',
      ind.simpsonStratificationPhi ?? '',
      ind.waterColumnStratificationState ?? '',
      ind.dominantAlgalGroup ?? '',
      ind.spectralDiscriminationRatio ?? '',
      ind.offshoreBloomExtensionKm ?? '',
      ind.windSpeedMean ?? '',
      ind.windStagnationDays ?? '',
      ind.rainDaily ?? '',
      ind.rain7DaySum ?? '',
      ind.riverDischargeDaily ?? '',
      ind.tidalPhase ?? '',
      ind.validPixelPct ?? '',
      ind.opticalPassAgeDays ?? 0,
      westSal,
      centralSal,
      eastSal,
      ind.wetLabAssimilated ? 'TRUE' : 'FALSE',
    ];
    return vals.join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Generates an OGC-compliant GeoJSON FeatureCollection containing:
 * 1. Satellite ocean-color grid cells (Chl-a, SST)
 * 2. 72-Hour Lagrangian particle drift trajectory LineString & Milestone Points
 * 3. Threatened coastal aquaculture zones
 */
export function exportSpatialGeoJson(
  areaId: string,
  areaName: string,
  indicator: DailyIndicator,
  anchorLat: number,
  anchorLon: number
): string {
  const windKnots = (indicator.windSpeedMean ?? 2.5) * 1.94384;
  const windDeg = typeof indicator.windDirectionDominant === 'number' ? indicator.windDirectionDominant : 60;
  const drift = computeBloomDriftForecast(
    anchorLat,
    anchorLon,
    new Date(indicator.date + 'T12:00:00Z'),
    windKnots,
    windDeg
  );

  const features: any[] = [];

  // 1. Anchor & 72h Trajectory LineString
  if (drift.steps.length > 0) {
    const coords = [
      [anchorLon, anchorLat],
      ...drift.steps.map((pt) => [pt.lon, pt.lat]),
    ];
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: coords,
      },
      properties: {
        featureType: 'lagrangian_72h_drift_trajectory',
        areaId,
        areaName,
        date: indicator.date,
        riskScore: indicator.riskScore,
        riskScoreCi95: [indicator.riskScoreCi95Lower, indicator.riskScoreCi95Upper],
        currentSpeedKnots: drift.currentSpeedKnots,
        currentCompass: drift.bearingCompass,
        dominantAlgalGroup: indicator.dominantAlgalGroup,
        simpsonStratificationPhiJm3: indicator.simpsonStratificationPhi,
      },
    });

    for (const pt of drift.steps) {
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [pt.lon, pt.lat],
        },
        properties: {
          featureType: 'drift_milestone_point',
          hoursAhead: pt.hourOffset,
          label: pt.estimatedArrivalLabel,
          speedKnots: pt.speedKnots,
          advisoryNote: pt.advisoryNote,
        },
      });
    }
  }

  // 2. Satellite Grid Cells
  if (indicator.gridCells && indicator.gridCells.length > 0) {
    for (const cell of indicator.gridCells) {
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [cell.lon, cell.lat],
        },
        properties: {
          featureType: 'satellite_pixel_observation',
          date: indicator.date,
          chla_mg_m3: cell.chla,
          sst_C: cell.sst,
          gapFilled: cell.gapFilled ?? false,
        },
      });
    }
  }

  return JSON.stringify(
    {
      type: 'FeatureCollection',
      metadata: {
        generator: 'HAB Watch Scientific Research Workbench v2.5',
        generatedAt: new Date().toISOString(),
        areaId,
        areaName,
        observationDate: indicator.date,
        crs: 'EPSG:4326 (WGS84)',
      },
      features,
    },
    null,
    2
  );
}

export function generateBibtexCitation(areaName: string, dateIso: string): string {
  const year = dateIso.slice(0, 4) || new Date().getFullYear().toString();
  return `@misc{hab_watch_${year},
  title        = {HAB Watch: Multi-Sensor Satellite & Hydrodynamic Early Warning System for Harmful Algal Blooms (${areaName})},
  author       = {{HAB Watch Research Consortium}},
  year         = {${year}},
  url          = {https://johor-hab-watch.vercel.app},
  note         = {Incorporating CMEMS 40-Year GlobColour Climatology, Leong et al. (2011) Estuarine Salinity-CDOM Coupling, Kahru et al. (2021) Spectral UV-MAA Discrimination, and 72-Hour M2 Tidal Lagrangian Drift. Observation Date: ${dateIso}}
}`;
}
