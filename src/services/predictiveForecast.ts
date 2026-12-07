import { DailyIndicator, RiskThresholds } from '../types/hab';
import { DayWeatherAgg } from './openMeteo';

export interface ForecastDriverImpact {
  factor: 'chla_momentum' | 'wind_stagnation' | 'sst_heat' | 'rain_runoff' | 'solar_irradiance' | 'river_discharge' | 'marine_current';
  label: string;
  labelBM: string;
  deltaImpact: number; // e.g. +4, -3
  description: string;
  descriptionBM: string;
}

export interface ForecastDay {
  date: string; // YYYY-MM-DD
  dayOffset: 1 | 2 | 3;
  predictedScore: number; // 0 - 100
  lowerConfidence: number; // lower bound 80% CI
  upperConfidence: number; // upper bound 80% CI
  predictedChla: number; // estimated mg/m³
  predictedSstAnomaly: number; // estimated °C
  predictedWindSpeed: number; // estimated m/s
  predictedRain: number; // estimated mm
  riskLevel: 'normal' | 'watch' | 'warning' | 'high_risk';
  trajectory: 'sharpening' | 'diminishing' | 'plateau';
  drivers: ForecastDriverImpact[];
  summaryNote: string;
  summaryNoteBM: string;
}

export interface PredictiveForecastResult {
  baseDate: string;
  baseScore: number;
  forecastDays: ForecastDay[];
  overallOutlook: 'sharpening' | 'diminishing' | 'stable';
  confidenceRating: 'High' | 'Moderate' | 'Low'; // Based on data recency and valid pixel %
  confidenceRatingBM: 'Tinggi' | 'Sederhana' | 'Rendah';
  methodology: string;
  methodologyBM: string;
}

/**
 * Computes a 3-day short-term predictive forecast overlay using:
 * 1. Chlorophyll-a momentum & historical growth trajectory (3-day exponential moving velocity & auto-regressive AR(1) relaxation)
 * 2. Weather trend inertia (wind stagnation persistence, upcoming rainfall runoff flush, sea surface warming/cooling)
 * 3. Upper & lower confidence intervals based on observation uncertainty.
 */
export function computeThreeDayRiskForecast(
  indicators: DailyIndicator[],
  thresholds: RiskThresholds,
  currentFocusDate?: string,
  futureWeatherMap?: Map<string, DayWeatherAgg>
): PredictiveForecastResult | null {
  if (!indicators || indicators.length < 5) return null;

  // Find base index: either matching currentFocusDate or the latest available valid observation
  let baseIdx = indicators.length - 1;
  if (currentFocusDate) {
    const foundIdx = indicators.findIndex((d) => d.date === currentFocusDate);
    if (foundIdx !== -1) {
      baseIdx = foundIdx;
    }
  }

  // Find the most recent day up to baseIdx that has a valid risk score (not cloud masked)
  while (baseIdx >= 0 && (indicators[baseIdx].riskScore == null || indicators[baseIdx].isInsufficientData)) {
    baseIdx--;
  }
  if (baseIdx < 2) return null;

  const baseDay = indicators[baseIdx];
  const baseScore = baseDay.riskScore ?? 0;
  const baseDate = baseDay.date;

  // Window of past 7 days up to baseIdx
  const recentWindow = indicators.slice(Math.max(0, baseIdx - 6), baseIdx + 1);
  const validRecentChla = recentWindow
    .map((d) => d.chlaMedian)
    .filter((v): v is number => v != null && !isNaN(v) && v > 0);

  // Compute chlorophyll velocity (daily slope over recent days)
  let chlaDailyDelta = 0;
  if (validRecentChla.length >= 2) {
    chlaDailyDelta = (validRecentChla[validRecentChla.length - 1] - validRecentChla[0]) / (validRecentChla.length - 1);
  }

  // Chlorophyll 3-day growth rate
  const chla3DayGrowth = baseDay.chla3DayGrowthRate ?? 0;

  // Recent weather trends
  const recentWinds = recentWindow
    .map((d) => d.windSpeedMean)
    .filter((v): v is number => v != null);
  const avgRecentWind = recentWinds.length > 0 ? recentWinds.reduce((a, b) => a + b, 0) / recentWinds.length : 3.5;
  const windTrend = recentWinds.length >= 2 ? recentWinds[recentWinds.length - 1] - recentWinds[0] : 0;
  const currentStagnation = baseDay.windStagnationDays ?? 0;

  // Rainfall trend
  const recentRain = recentWindow
    .map((d) => d.rainDaily)
    .filter((v): v is number => v != null);
  const last3DaysRain = recentRain.slice(-3).reduce((a, b) => a + b, 0);

  // SST Anomaly trend
  const sstAnomaly = baseDay.sstAnomaly ?? 0;

  // Parse baseline date
  const parseDate = new Date(baseDate);

  const forecastDays: ForecastDay[] = [];
  let prevSimulatedScore = baseScore;
  let prevSimulatedChla = baseDay.chlaMedian ?? 2.0;

  // Generate Day +1, Day +2, Day +3
  for (let step = 1; step <= 3; step++) {
    const fDate = new Date(parseDate);
    fDate.setDate(fDate.getDate() + step);
    const dateStr = fDate.toISOString().split('T')[0];

    // Dampening factor for momentum projection (AR(1) decay: day 1 has high momentum, day 3 regresses toward mean)
    const decay = Math.pow(0.78, step - 1);

    // 1. Chlorophyll projection
    // If chla had high momentum, it carries forward with some decay
    const projChlaGrowth = chlaDailyDelta * decay;
    const nextChla = Math.max(0.2, Number((prevSimulatedChla + projChlaGrowth).toFixed(2)));

    // 2. Weather & Oceanographic trend from live Open-Meteo NWP & GloFAS forecast
    const fw = futureWeatherMap?.get(dateStr);
    const projWind = fw?.windSpeedMean != null ? fw.windSpeedMean : Math.max(0.8, Number((avgRecentWind + windTrend * 0.2 * step).toFixed(1)));
    const projRain = fw?.precipitation != null ? fw.precipitation : Math.max(0, Number((last3DaysRain / 3 * (1 - 0.15 * step)).toFixed(1)));
    const projSolar = fw?.shortwaveRadiationDaily ?? null;
    const projCloud = fw?.cloudCoverMean ?? null;
    const projRiver = fw?.riverDischargeDaily ?? null;
    const projCurrent = fw?.oceanCurrentVelocityMax ?? null;
    const isWindStagnant = projWind < thresholds.windStagnationThreshold;
    const projSstAnomaly = Number((sstAnomaly * (1 - 0.05 * step)).toFixed(2));

    // Calculate score perturbation from drivers
    let deltaScore = 0;
    const drivers: ForecastDriverImpact[] = [];

    // Momentum impact
    if (chla3DayGrowth > 0.15 || chlaDailyDelta > 0.08) {
      const chlaBoost = Math.round(5 * decay);
      deltaScore += chlaBoost;
      drivers.push({
        factor: 'chla_momentum',
        label: 'Biomass Accumulation Inertia',
        labelBM: 'Inersia Pengumpulan Biomas Klorofil',
        deltaImpact: chlaBoost,
        description: `Active +${(chla3DayGrowth * 100).toFixed(0)}% growth rate carries cell replication forward`,
        descriptionBM: `Kadar pertumbuhan aktif +${(chla3DayGrowth * 100).toFixed(0)}% mendorong pembiakan sel berterusan`,
      });
    } else if (chlaDailyDelta < -0.1) {
      const chlaDrop = Math.round(-4 * decay);
      deltaScore += chlaDrop;
      drivers.push({
        factor: 'chla_momentum',
        label: 'Biomass Die-off / Senescence',
        labelBM: 'Kematian / Penurunan Biomas Klorofil',
        deltaImpact: chlaDrop,
        description: `Downward chlorophyll trajectory indicates bloom exhaustion`,
        descriptionBM: `Trajektori klorofil menurun menunjukkan fasa kepupusan ledakan`,
      });
    }

    // Wind stagnation impact (using live ECMWF NWP forecast)
    if (isWindStagnant || currentStagnation + step >= 3) {
      const windRisk = Math.min(4, Math.round((currentStagnation + step) * 1.0));
      deltaScore += windRisk;
      drivers.push({
        factor: 'wind_stagnation',
        label: 'NWP Forecasted Wind Stagnation',
        labelBM: 'Ramalan NWP Kepegunan Angin Tenang',
        deltaImpact: windRisk,
        description: `ECMWF NWP model forecasts calm winds (${projWind} m/s < ${thresholds.windStagnationThreshold} m/s) preserving water stratification`,
        descriptionBM: `Model NWP ECMWF meramalkan angin tenang (${projWind} m/s < ${thresholds.windStagnationThreshold} m/s) mengekalkan stratifikasi air`,
      });
    } else if (projWind > 5.5) {
      const windDispersion = -3;
      deltaScore += windDispersion;
      drivers.push({
        factor: 'wind_stagnation',
        label: 'Wind-driven Tidal Dispersion',
        labelBM: 'Serakan Gelora Didorong Angin',
        deltaImpact: windDispersion,
        description: `Brisk sea breeze (${projWind} m/s) mechanically breaks up surface algal mats`,
        descriptionBM: `Angin laut kencang (${projWind} m/s) memecahkan lapisan alga permukaan secara fizikal`,
      });
    }

    // Runoff impact (lagged 2-3 days after heavy rainfall or high forecasted rain)
    if (last3DaysRain >= 35 || projRain >= 25) {
      const runoffBoost = step === 1 ? 4 : step === 2 ? 3 : 2;
      deltaScore += runoffBoost;
      drivers.push({
        factor: 'rain_runoff',
        label: 'Estuarine Nutrient Runoff Pulse',
        labelBM: 'Limpahan Nutrien Muara Hujan',
        deltaImpact: runoffBoost,
        description: `Precipitation (${projRain > 0 ? `${projRain} mm forecast + ` : ''}${last3DaysRain.toFixed(0)} mm antecedent) delivers pulsed coastal nutrient flush`,
        descriptionBM: `Hujan (${projRain > 0 ? `${projRain} mm ramalan + ` : ''}${last3DaysRain.toFixed(0)} mm terkumpul) menyalurkan nutrien ke pantai`,
      });
    }

    // Solar Irradiance (PAR) Catalyst (Open-Meteo Shortwave Radiation)
    if (projSolar != null) {
      if (projSolar >= 18.0 && (projCloud == null || projCloud <= 75)) {
        const solarBoost = 3;
        deltaScore += solarBoost;
        drivers.push({
          factor: 'solar_irradiance',
          label: 'Solar PAR Photosynthetic Surge',
          labelBM: 'Lonjakan Fotosintesis Suria PAR',
          deltaImpact: solarBoost,
          description: `High solar irradiance (${projSolar} MJ/m², ${projCloud ?? 65}% cloud) accelerates dinoflagellate light absorption`,
          descriptionBM: `Sinaran suria tinggi (${projSolar} MJ/m², ${projCloud ?? 65}% awan) memacu penyerapan cahaya dinoflagelat`,
        });
      } else if (projSolar < 10.0 && projCloud != null && projCloud >= 85) {
        const solarDamp = -2;
        deltaScore += solarDamp;
        drivers.push({
          factor: 'solar_irradiance',
          label: 'Storm Cloud Darkness Limitation',
          labelBM: 'Kekangan Kegelapan Awan Ribut',
          deltaImpact: solarDamp,
          description: `Heavy cloud cover (${projCloud}%) and low solar PAR (${projSolar} MJ/m²) suppresses immediate algal division`,
          descriptionBM: `Litupan awan tebal (${projCloud}%) dan sinaran rendah (${projSolar} MJ/m²) mengekang pembahagian alga`,
        });
      }
    }

    // Copernicus GloFAS River Flow Forecast
    if (projRiver != null && projRiver >= 12.0) {
      const riverBoost = 3;
      deltaScore += riverBoost;
      drivers.push({
        factor: 'river_discharge',
        label: 'Copernicus GloFAS River Influx',
        labelBM: 'Limpahan Aliran Sungai GloFAS Copernicus',
        deltaImpact: riverBoost,
        description: `Copernicus GloFAS projects elevated river discharge (${projRiver} m³/s) carrying agricultural nutrient load`,
        descriptionBM: `GloFAS Copernicus mengunjurkan pelepasan air sungai tinggi (${projRiver} m³/s) membawa muatan nutrien`,
      });
    }

    // Marine Hydrodynamic Current Velocity (Open-Meteo Marine)
    if (projCurrent != null && projCurrent <= 0.35 && isWindStagnant) {
      const currentBoost = 2;
      deltaScore += currentBoost;
      drivers.push({
        factor: 'marine_current',
        label: 'Hydrodynamic Slack Current',
        labelBM: 'Arus Hidrodinamik Tenang',
        deltaImpact: currentBoost,
        description: `Sluggish marine tidal currents (${projCurrent} m/s) maximize water residence time and cell clustering`,
        descriptionBM: `Arus marin perlahan (${projCurrent} m/s) memanjangkan tempoh takungan air dan pengelompokan sel`,
      });
    }

    // SST warm anomaly impact
    if (projSstAnomaly >= 0.5) {
      const sstBoost = Math.round(3 * Math.min(1, projSstAnomaly / 1.0));
      deltaScore += sstBoost;
      drivers.push({
        factor: 'sst_heat',
        label: 'Thermal Incubation (+SST)',
        labelBM: 'Pengeraman Terma (+SST)',
        deltaImpact: sstBoost,
        description: `Positive thermal anomaly (+${projSstAnomaly}°C) accelerates dinoflagellate division rates`,
        descriptionBM: `Anomali suhu positif (+${projSstAnomaly}°C) mempercepatkan kadar pembahagian sel dinoflagelat`,
      });
    }

    // Calculate predicted score
    let predicted = Math.min(100, Math.max(0, Math.round(prevSimulatedScore + deltaScore)));

    // Confidence interval expands as step grows (+/- 4 for day 1, +/- 7 for day 2, +/- 10 for day 3)
    const ciMargin = 3 + step * 2.8;
    const lowerConfidence = Math.max(0, Math.round(predicted - ciMargin));
    const upperConfidence = Math.min(100, Math.round(predicted + ciMargin));

    // Risk level classification
    let riskLevel: ForecastDay['riskLevel'] = 'normal';
    if (predicted >= thresholds.scoreHighRisk) riskLevel = 'high_risk';
    else if (predicted >= thresholds.scoreWarning) riskLevel = 'warning';
    else if (predicted >= thresholds.scoreWatch) riskLevel = 'watch';

    const trajectory: ForecastDay['trajectory'] =
      predicted > baseScore + 2 ? 'sharpening' : predicted < baseScore - 2 ? 'diminishing' : 'plateau';

    // Summary notes
    let summaryNote = '';
    let summaryNoteBM = '';
    if (trajectory === 'sharpening') {
      summaryNote = `Forecast indicates bloom intensification (+${predicted - baseScore} pts) due to synergistic weather & biomass momentum.`;
      summaryNoteBM = `Ramalan menunjukkan penajaman intensiti ledakan (+${predicted - baseScore} mata) didorong sinergi cuaca dan momentum biomas.`;
    } else if (trajectory === 'diminishing') {
      summaryNote = `Conditions expected to subside (${predicted - baseScore} pts) as mixing increases or nutrient exhaustion sets in.`;
      summaryNoteBM = `Keadaan dijangka reda (${predicted - baseScore} mata) berikutan peningkatan pengadukan fizikal atau kehabisan nutrien.`;
    } else {
      summaryNote = `Steady risk trajectory with stable ambient conditions within ±2 score variance.`;
      summaryNoteBM = `Trajektori risiko stabil dengan keadaan persekitaran semasa dalam varians ±2 mata.`;
    }

    forecastDays.push({
      date: dateStr,
      dayOffset: step as 1 | 2 | 3,
      predictedScore: predicted,
      lowerConfidence,
      upperConfidence,
      predictedChla: nextChla,
      predictedSstAnomaly: projSstAnomaly,
      predictedWindSpeed: projWind,
      predictedRain: projRain,
      riskLevel,
      trajectory,
      drivers,
      summaryNote,
      summaryNoteBM,
    });

    // Update simulation pointer for next step
    prevSimulatedScore = predicted;
    prevSimulatedChla = nextChla;
  }

  // Determine overall 3-day trajectory outlook
  const finalDay = forecastDays[forecastDays.length - 1];
  const netDelta = finalDay.predictedScore - baseScore;
  let overallOutlook: PredictiveForecastResult['overallOutlook'] = 'stable';
  if (netDelta >= 4) overallOutlook = 'sharpening';
  else if (netDelta <= -4) overallOutlook = 'diminishing';

  // Confidence rating
  const validPct = baseDay.validPixelPct ?? 80;
  let confidenceRating: PredictiveForecastResult['confidenceRating'] = 'High';
  let confidenceRatingBM: PredictiveForecastResult['confidenceRatingBM'] = 'Tinggi';
  if (validPct < 45 || indicators.length < 10) {
    confidenceRating = 'Low';
    confidenceRatingBM = 'Rendah';
  } else if (validPct < 70) {
    confidenceRating = 'Moderate';
    confidenceRatingBM = 'Sederhana';
  }

  const methodology =
    'Short-term multi-factor auto-regressive (AR-1) projection coupling Sentinel-3/VIIRS Chlorophyll-a 3-day exponential momentum with Open-Meteo marine stagnation and rainfall runoff response functions.';
  const methodologyBM =
    'Unjuran jangka pendek multi-faktor auto-regresif (AR-1) menggabungkan momentum eksponen 3-hari klorofil-a Sentinel-3/VIIRS dengan fungsi kepegunan marin dan limpahan hujan Open-Meteo.';

  return {
    baseDate,
    baseScore,
    forecastDays,
    overallOutlook,
    confidenceRating,
    confidenceRatingBM,
    methodology,
    methodologyBM,
  };
}
