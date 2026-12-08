/**
 * Deterministic 72-Hour Forward Physical HAB Risk Forecast Service (RM 0 Open-Access)
 *
 * Uses live Open-Meteo ECMWF NWP (7-day wind, rainfall, solar PAR), Open-Meteo Marine
 * (waves & ocean currents), Copernicus GloFAS river discharge, and exact 29.53-day
 * astronomical lunar tidal phase to project T+24h, T+48h, and T+72h physical risk
 * trajectories anchored to today's observed satellite/biophysical state.
 *
 * Scientific Honesty Policy:
 * Satellites cannot observe the future. This service NEVER fabricates future Chl-a
 * readings; it projects deterministic physical forcing deltas (stagnation, post-rain
 * nutrient lag, river flush, solar incubation, neap-tide trapping, and wind mixing)
 * on top of today's observed baseline.
 */

import { DailyIndicator, RiskLevel, RiskThresholds } from '../types/hab';
import { DayWeatherAgg } from './openMeteo';
import { degreesToCompass } from './oceanDriftService';

export interface ForwardForecastDay {
  dayOffset: 1 | 2 | 3; // T+1 (+24h), T+2 (+48h), T+3 (+72h)
  date: string; // YYYY-MM-DD
  labelEN: string;
  labelBM: string;
  projectedScore: number; // 0 - 100
  deltaFromToday: number; // e.g. +6, -4, 0
  riskLevel: RiskLevel;
  trend: 'rising' | 'falling' | 'steady';
  windSpeedMean: number | null; // m/s
  precipitationMm: number | null; // mm
  waveHeightMax: number | null; // m
  solarRadiationMj: number | null; // MJ/m2/day
  riverDischargeRatio: number | null; // discharge / climatological mean
  tidalStage: 'neap' | 'spring' | 'moderate';
  driftSpeedKnots: number | null;
  driftBearingDeg: number | null;
  driftCompass: string | null;
  driversEN: string[];
  driversBM: string[];
  hasForecastWeather: boolean;
}

export interface ForwardForecastResult {
  baseDate: string;
  baseScore: number;
  baseRiskLevel: RiskLevel;
  days: ForwardForecastDay[];
  peakScore72h: number;
  peakRiskLevel72h: RiskLevel;
  outlookSummaryEN: string;
  outlookSummaryBM: string;
}

const SYNODIC_MONTH_DAYS = 29.53058867;
// Reference New Moon: 2000-01-06T18:14:00Z
const REF_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

function getAstronomicalTidalStage(isoDate: string): 'neap' | 'spring' | 'moderate' {
  const ts = Date.parse(`${isoDate}T12:00:00Z`);
  if (isNaN(ts)) return 'moderate';
  const daysSinceRef = (ts - REF_NEW_MOON_MS) / (1000 * 60 * 60 * 24);
  const lunarAge = ((daysSinceRef % SYNODIC_MONTH_DAYS) + SYNODIC_MONTH_DAYS) % SYNODIC_MONTH_DAYS;
  const phaseFrac = lunarAge / SYNODIC_MONTH_DAYS; // 0 = New, 0.25 = 1st Qtr, 0.5 = Full, 0.75 = 3rd Qtr

  const distToSpring = Math.min(phaseFrac, Math.abs(phaseFrac - 0.5), 1 - phaseFrac);
  const distToNeap = Math.min(Math.abs(phaseFrac - 0.25), Math.abs(phaseFrac - 0.75));

  if (distToNeap <= 0.085) return 'neap';
  if (distToSpring <= 0.085) return 'spring';
  return 'moderate';
}

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (isNaN(d.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + days);
    return fallback.toISOString().split('T')[0];
  }
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split('T')[0];
}

function classifyScore(score: number, thresholds: RiskThresholds): RiskLevel {
  if (score >= thresholds.scoreHighRisk) return 'high_risk';
  if (score >= thresholds.scoreWarning) return 'warning';
  if (score >= thresholds.scoreWatch) return 'watch';
  return 'normal';
}

function computeCombinedSurfaceDrift(weather?: DayWeatherAgg): {
  speedKnots: number | null;
  bearingDeg: number | null;
  compass: string | null;
} {
  if (!weather) return { speedKnots: null, bearingDeg: null, compass: null };

  let uMs = 0;
  let vMs = 0;
  let hasComponent = false;

  // 1. Live Open-Meteo Marine surface current (oceanographic TOWARD bearing)
  if (
    typeof weather.oceanCurrentVelocityMax === 'number' &&
    !isNaN(weather.oceanCurrentVelocityMax) &&
    typeof weather.oceanCurrentDirectionMean === 'number' &&
    !isNaN(weather.oceanCurrentDirectionMean)
  ) {
    // Use 70% of daily max as representative mean advective current
    const curSpeed = weather.oceanCurrentVelocityMax * 0.7;
    const rad = (weather.oceanCurrentDirectionMean * Math.PI) / 180;
    uMs += curSpeed * Math.sin(rad);
    vMs += curSpeed * Math.cos(rad);
    hasComponent = true;
  }

  // 2. 3% Surface Wind Leeway (meteorological FROM bearing -> +180 deg TOWARD bearing)
  if (
    typeof weather.windSpeedMean === 'number' &&
    !isNaN(weather.windSpeedMean) &&
    typeof weather.windDirectionDominant === 'number' &&
    !isNaN(weather.windDirectionDominant)
  ) {
    const pushDeg = (weather.windDirectionDominant + 180) % 360;
    const rad = (pushDeg * Math.PI) / 180;
    const leewayMs = weather.windSpeedMean * 0.03;
    uMs += leewayMs * Math.sin(rad);
    vMs += leewayMs * Math.cos(rad);
    hasComponent = true;
  }

  if (!hasComponent) return { speedKnots: null, bearingDeg: null, compass: null };

  const speedMs = Math.sqrt(uMs * uMs + vMs * vMs);
  const speedKnots = Number((speedMs * 1.94384).toFixed(2));
  let bearingDeg = (Math.atan2(uMs, vMs) * 180) / Math.PI;
  if (bearingDeg < 0) bearingDeg += 360;
  bearingDeg = Math.round(bearingDeg);

  return {
    speedKnots,
    bearingDeg,
    compass: degreesToCompass(bearingDeg),
  };
}

export function compute72HourForwardForecast(
  latestIndicator: DailyIndicator | null,
  weatherMap: Map<string, DayWeatherAgg>,
  thresholds: RiskThresholds
): ForwardForecastResult | null {
  if (!latestIndicator) return null;

  const baseDate = latestIndicator.date || new Date().toISOString().split('T')[0];
  const baseScore = Math.max(0, Math.min(100, Math.round(latestIndicator.riskScore ?? 0)));
  const baseRiskLevel = classifyScore(baseScore, thresholds);

  // Recent 48h rainfall context (for 24-72h post-rain nutrient lag)
  const rainTMinus1 = weatherMap.get(addDaysIso(baseDate, -1))?.precipitation ?? 0;
  const rainT0 = weatherMap.get(baseDate)?.precipitation ?? latestIndicator.rainfallMm ?? 0;

  let runningScore = baseScore;
  const days: ForwardForecastDay[] = [];
  const offsets: (1 | 2 | 3)[] = [1, 2, 3];

  for (const offset of offsets) {
    const targetDate = addDaysIso(baseDate, offset);
    const w = weatherMap.get(targetDate);
    const prevW = weatherMap.get(addDaysIso(targetDate, -1));
    const prev2W = weatherMap.get(addDaysIso(targetDate, -2));

    const tidalStage = getAstronomicalTidalStage(targetDate);
    const driversEN: string[] = [];
    const driversBM: string[] = [];

    let stepDelta = 0;

    if (w) {
      // 1. Wind stagnation vs vertical mixing
      if (w.windSpeedMean <= 2.5) {
        stepDelta += 6;
        driversEN.push(`Calm wind (${w.windSpeedMean.toFixed(1)} m/s)`);
        driversBM.push(`Angin tenang (${w.windSpeedMean.toFixed(1)} m/s)`);
      } else if (w.windSpeedMean <= thresholds.windStagnationThreshold) {
        stepDelta += 3;
        driversEN.push(`Light wind (${w.windSpeedMean.toFixed(1)} m/s)`);
        driversBM.push(`Angin perlahan (${w.windSpeedMean.toFixed(1)} m/s)`);
      } else if (w.windSpeedMean >= 6.0) {
        stepDelta -= 7;
        driversEN.push(`Strong mixing (${w.windSpeedMean.toFixed(1)} m/s)`);
        driversBM.push(`Percampuran kuat (${w.windSpeedMean.toFixed(1)} m/s)`);
      } else if (w.windSpeedMean >= 4.8) {
        stepDelta -= 3;
        driversEN.push(`Breezy flush (${w.windSpeedMean.toFixed(1)} m/s)`);
        driversBM.push(`Angin sederhana (${w.windSpeedMean.toFixed(1)} m/s)`);
      }

      // 2. Post-rain 24-72h nutrient runoff lag
      const lagRain =
        (offset === 1 ? rainT0 + rainTMinus1 : (prevW?.precipitation ?? 0) + (prev2W?.precipitation ?? 0));
      if (lagRain >= 25 && w.windSpeedMean <= 4.2) {
        stepDelta += 6;
        driversEN.push(`Post-rain runoff lag (${Math.round(lagRain)} mm)`);
        driversBM.push(`Larian nutrien pasca-hujan (${Math.round(lagRain)} mm)`);
      } else if (lagRain >= 12 && w.windSpeedMean <= 3.8) {
        stepDelta += 3;
        driversEN.push(`Nutrient runoff pulse (${Math.round(lagRain)} mm)`);
        driversBM.push(`Nadi larian nutrien (${Math.round(lagRain)} mm)`);
      }

      // Active heavy rain washout + wave mixing suppresses immediate surface bloom
      if (w.precipitation >= 40) {
        stepDelta -= 3;
        driversEN.push(`Heavy rain dilution (${Math.round(w.precipitation)} mm)`);
        driversBM.push(`Pencairan hujan lebat (${Math.round(w.precipitation)} mm)`);
      }

      // 3. GloFAS River Discharge Surge
      const riverRatio =
        w.riverDischargeDaily != null &&
        w.riverDischargeMeanDaily != null &&
        w.riverDischargeMeanDaily > 0.5
          ? w.riverDischargeDaily / w.riverDischargeMeanDaily
          : null;

      if (riverRatio != null && riverRatio >= 1.5) {
        stepDelta += 5;
        driversEN.push(`River flush (${riverRatio.toFixed(1)}× mean)`);
        driversBM.push(`Limpahan sungai (${riverRatio.toFixed(1)}× purata)`);
      }

      // 4. Solar PAR Incubation vs Overcast
      if (w.shortwaveRadiationDaily != null) {
        if (w.shortwaveRadiationDaily >= 18.5 && w.windSpeedMean <= 4.0) {
          stepDelta += 3;
          driversEN.push(`High solar PAR (${w.shortwaveRadiationDaily.toFixed(0)} MJ/m²)`);
          driversBM.push(`Cahaya suria tinggi (${w.shortwaveRadiationDaily.toFixed(0)} MJ/m²)`);
        } else if (w.shortwaveRadiationDaily < 10.0) {
          stepDelta -= 2;
          driversEN.push(`Overcast / low light`);
          driversBM.push(`Mendung / cahaya rendah`);
        }
      }

      // 5. Wave mixing
      if (w.waveHeightMax != null && w.waveHeightMax >= 1.1) {
        stepDelta -= 4;
        driversEN.push(`Wave mixing (${w.waveHeightMax.toFixed(1)} m)`);
        driversBM.push(`Ombak tinggi (${w.waveHeightMax.toFixed(1)} m)`);
      }
    }

    // 6. Astronomical Neap vs Spring Tide
    if (tidalStage === 'neap') {
      stepDelta += 3;
      driversEN.push('Neap-tide trapping');
      driversBM.push('Perangkap air pasang anak');
    } else if (tidalStage === 'spring') {
      stepDelta -= 2;
      driversEN.push('Spring-tide flushing');
      driversBM.push('Bilasan air pasang besar');
    }

    // Gentle physical damping when score is already low and no strong growth triggers exist
    if (stepDelta > 0 && baseScore < 20) {
      // Without an active optical bloom seed, pure weather preconditions cap below Warning (<= 48)
      runningScore = Math.min(48, Math.max(0, Math.round(runningScore + stepDelta * 0.75)));
    } else {
      runningScore = Math.min(100, Math.max(0, Math.round(runningScore + stepDelta)));
    }

    const deltaFromToday = runningScore - baseScore;
    const trend: 'rising' | 'falling' | 'steady' =
      deltaFromToday >= 3 ? 'rising' : deltaFromToday <= -3 ? 'falling' : 'steady';

    const drift = computeCombinedSurfaceDrift(w);
    const riverRatioOut =
      w?.riverDischargeDaily != null &&
      w?.riverDischargeMeanDaily != null &&
      w.riverDischargeMeanDaily > 0.5
        ? Number((w.riverDischargeDaily / w.riverDischargeMeanDaily).toFixed(2))
        : null;

    if (driversEN.length === 0) {
      driversEN.push('Steady baseline conditions');
      driversBM.push('Keadaan asas stabil');
    }

    days.push({
      dayOffset: offset,
      date: targetDate,
      labelEN: offset === 1 ? '+24h (Tomorrow)' : offset === 2 ? '+48h (Day 2)' : '+72h (Day 3)',
      labelBM: offset === 1 ? '+24j (Esok)' : offset === 2 ? '+48j (Hari 2)' : '+72j (Hari 3)',
      projectedScore: runningScore,
      deltaFromToday,
      riskLevel: classifyScore(runningScore, thresholds),
      trend,
      windSpeedMean: w ? Number(w.windSpeedMean.toFixed(1)) : null,
      precipitationMm: w ? Number(w.precipitation.toFixed(1)) : null,
      waveHeightMax: w?.waveHeightMax != null ? Number(w.waveHeightMax.toFixed(2)) : null,
      solarRadiationMj:
        w?.shortwaveRadiationDaily != null ? Number(w.shortwaveRadiationDaily.toFixed(1)) : null,
      riverDischargeRatio: riverRatioOut,
      tidalStage,
      driftSpeedKnots: drift.speedKnots,
      driftBearingDeg: drift.bearingDeg,
      driftCompass: drift.compass,
      driversEN: driversEN.slice(0, 3),
      driversBM: driversBM.slice(0, 3),
      hasForecastWeather: Boolean(w),
    });
  }

  const peakScore72h = Math.max(baseScore, ...days.map((d) => d.projectedScore));
  const peakRiskLevel72h = classifyScore(peakScore72h, thresholds);
  const maxDelta = Math.max(...days.map((d) => d.deltaFromToday));
  const minDelta = Math.min(...days.map((d) => d.deltaFromToday));

  let outlookSummaryEN = 'Stable 72-hour physical conditions expected.';
  let outlookSummaryBM = 'Keadaan fizikal 72 jam dijangka stabil.';

  if (peakScore72h >= thresholds.scoreWarning && maxDelta >= 5) {
    outlookSummaryEN = `Escalating 72h physical risk (peak ${peakScore72h}%) — calm stratification & runoff favor bloom growth. Pre-position sampling.`;
    outlookSummaryBM = `Risiko fizikal 72j meningkat (puncak ${peakScore72h}%) — air tenang & larian nutrien menyokong pertumbuhan alga. Sedia pensampelan awal.`;
  } else if (maxDelta >= 6) {
    outlookSummaryEN = `Gradual 72h warming/stagnation trend (+${maxDelta} pts to ${peakScore72h}%) — monitor optical pass & pre-dawn DO.`;
    outlookSummaryBM = `Trend peningkatan 72j (+${maxDelta} mata ke ${peakScore72h}%) — pantau imbasan satelit & oksigen terlarut subuh.`;
  } else if (minDelta <= -6) {
    outlookSummaryEN = `Improving 72h outlook (${minDelta} pts) — stronger wind/tidal flushing favors dispersion.`;
    outlookSummaryBM = `Unjuran 72j bertambah baik (${minDelta} mata) — angin/pasang surut lebih kuat membantu penyuraian.`;
  }

  return {
    baseDate,
    baseScore,
    baseRiskLevel,
    days,
    peakScore72h,
    peakRiskLevel72h,
    outlookSummaryEN,
    outlookSummaryBM,
  };
}
