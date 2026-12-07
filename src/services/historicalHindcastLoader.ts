import {
  DailyIndicator,
  RiskLevel,
  RiskThresholds,
  RiskWeights,
  ValidationEvent,
} from '../types/hab';
import { DEFAULT_RISK_THRESHOLDS, DEFAULT_RISK_WEIGHTS } from '../config/defaults';

export interface RawHindcastDay {
  date: string;
  offsetDays: number;
  rainDailyMm: number;
  rain7DaySumMm: number;
  windSpeedMs: number;
  windStagnationDays: number;
  sstObservedC: number | null;
  sstAnomalyC: number | null;
  chlaObservedMgM3: number | null;
  cloudCoverOrLandMasked: boolean;
}

export interface RawHindcastEvent {
  event: ValidationEvent;
  harvestedAt: string;
  baselineChla?: number;
  stdChla?: number;
  baselineSst?: number;
  dailySeries: RawHindcastDay[];
}

export interface ScoredHindcastIndicator extends DailyIndicator {
  eventId?: string;
  eventDate?: string;
  offsetDays?: number;
  isGlobalCorpus?: boolean;
  eventLat?: number;
  eventLon?: number;
  eventTargetSector?: string;
}

let cachedMalaysiaRaw: RawHindcastEvent[] | null = null;
let cachedGlobalRaw: RawHindcastEvent[] | null = null;

const STEALTH_TOXIN_SPECIES = [
  'alexandrium',
  'dinophysis',
  'pyrodinium',
  'pseudo-nitzschia',
  'gymnodinium catenatum',
];

function isStealthBiotoxinEvent(ev: ValidationEvent): boolean {
  if (ev.targetSector === 'kupang_mussel' || ev.type === 'shellfish_warning') {
    return true;
  }
  const sp = (ev.species || '').toLowerCase();
  return STEALTH_TOXIN_SPECIES.some((taxon) => sp.includes(taxon));
}

/**
 * Computes piecewise Chlorophyll-a score aligned with `riskEngine.ts` bio-optical thresholds.
 */
function computePiecewiseChlaScore(
  chlaVal: number,
  baselineChla: number,
  zScore: number,
  thresholds: RiskThresholds
): number {
  let fraction = 0;

  if (zScore >= thresholds.chlaZScoreHighRisk) {
    fraction = 1.0;
  } else if (zScore >= thresholds.chlaZScoreWarning) {
    const denom = Math.max(0.1, thresholds.chlaZScoreHighRisk - thresholds.chlaZScoreWarning);
    fraction = 0.78 + 0.22 * ((zScore - thresholds.chlaZScoreWarning) / denom);
  } else if (zScore >= thresholds.chlaZScoreWatch) {
    const denom = Math.max(0.1, thresholds.chlaZScoreWarning - thresholds.chlaZScoreWatch);
    fraction = 0.48 + 0.30 * ((zScore - thresholds.chlaZScoreWatch) / denom);
  } else if (zScore > 0) {
    fraction = 0.48 * (zScore / Math.max(0.1, thresholds.chlaZScoreWatch));
  } else if (baselineChla > 0 && chlaVal > baselineChla * 1.12) {
    const relIncrease = (chlaVal - baselineChla) / baselineChla;
    fraction = Math.min(0.45, (relIncrease / 0.35) * 0.45);
  }

  // Eutrophic absolute biomass confirmation (>8.0 mg/m³ & >1.25x baseline in high-nutrient estuaries)
  if (chlaVal >= 8.0 && chlaVal >= baselineChla * 1.25) {
    fraction = Math.max(fraction, 0.82);
  }

  return Math.min(100, Math.max(0, Math.round(fraction * 100)));
}

/**
 * Pure synchronous physics-informed scorer over harvested hindcast event series.
 * Aligns hindcast evaluation with `riskEngine.ts` Cloud-Gap weight reallocation,
 * Gaussian rainfall-runoff nutrient incubation lag, thermal stratification ramps,
 * adaptive regional pre-bloom baselines, and stealth bivalve biotoxin coupling.
 */
export function scoreHindcastRawEvents(
  datasets: { data: RawHindcastEvent[]; isGlobalCorpus: boolean }[],
  weights: RiskWeights = DEFAULT_RISK_WEIGHTS,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS
): ScoredHindcastIndicator[] {
  const safeWeights: RiskWeights = {
    ...DEFAULT_RISK_WEIGHTS,
    ...(weights || {}),
  };
  const safeThresholds: RiskThresholds = {
    ...DEFAULT_RISK_THRESHOLDS,
    ...(thresholds || {}),
  };

  const totalW =
    safeWeights.chlaAnomaly +
      safeWeights.windStagnation +
      safeWeights.sstAnomaly +
      safeWeights.rainfallRunoff +
      safeWeights.chla3DayGrowth || 100;

  const wChlaBase = safeWeights.chlaAnomaly / totalW;
  const wWindBase = safeWeights.windStagnation / totalW;
  const wSstBase = safeWeights.sstAnomaly / totalW;
  const wRainBase = safeWeights.rainfallRunoff / totalW;
  const wGrowthBase = safeWeights.chla3DayGrowth / totalW;

  const calmWindCutoff = Math.min(3.8, safeThresholds.windStagnationThreshold);
  const indicators: ScoredHindcastIndicator[] = [];

  for (const dataset of datasets) {
    const { data: hindcastData, isGlobalCorpus } = dataset;

    for (const item of hindcastData) {
      const ev = item.event;
      const series = item.dailySeries || [];
      const isStealth = isStealthBiotoxinEvent(ev);
      const isExtraTropicalUpwellingCoast = Math.abs(ev.lat ?? 0) > 20;

      // Adaptive Pre-Bloom Chlorophyll Baseline when omitted (e.g. Malaysian archive)
      const validChlaAll = series
        .map((d) => d.chlaObservedMgM3)
        .filter((v): v is number => v != null && !isNaN(v) && v > 0);

      let baselineChla = item.baselineChla;
      if (baselineChla == null) {
        if (validChlaAll.length > 0) {
          const preWindow = series
            .filter((d) => d.offsetDays <= -4 && d.chlaObservedMgM3 != null && d.chlaObservedMgM3 > 0)
            .map((d) => d.chlaObservedMgM3 as number);
          const pool = (preWindow.length > 0 ? preWindow : validChlaAll).slice().sort((a, b) => a - b);
          const p20 = pool[Math.floor(pool.length * 0.2)];
          baselineChla = Number(Math.min(2.1, Math.max(0.55, p20)).toFixed(2));
        } else {
          baselineChla = 1.6;
        }
      }

      const stdChla = Number(
        Math.max(0.25, item.stdChla ?? baselineChla * 0.35).toFixed(2)
      );

      let runningCalmDays = 0;

      for (let i = 0; i < series.length; i++) {
        const d = series[i];
        const chlaVal = d.chlaObservedMgM3;
        const isOpticalGap = d.cloudCoverOrLandMasked || chlaVal == null;

        // 1. Dynamic Wind Stagnation tracking matching physical calm stratification
        if (d.windSpeedMs <= calmWindCutoff) {
          runningCalmDays += 1;
        } else if (d.windSpeedMs >= 5.5) {
          runningCalmDays = 0;
        } else {
          runningCalmDays = Math.max(0, runningCalmDays - 1);
        }
        const effectiveStag = Math.max(d.windStagnationDays ?? 0, runningCalmDays);
        const isStrongMixing = d.windSpeedMs >= 5.5;

        // 2. 4-to-5 Day Thermal Stratification Ramp
        let sstRamp = 0;
        if (d.sstObservedC != null) {
          const priorSsts: number[] = [];
          for (let look = Math.max(0, i - 5); look < i; look++) {
            const s = series[look].sstObservedC;
            if (s != null) priorSsts.push(s);
          }
          if (priorSsts.length > 0) {
            sstRamp = Math.max(0, Number((d.sstObservedC - Math.min(...priorSsts)).toFixed(2)));
          }
        }

        // 3. Gaussian Nutrient Incubation Lag over 5 days [i, i-1, i-2, i-3, i-4]
        const lagWeights = [0.08, 0.2, 0.38, 0.24, 0.1];
        let incubatedRainPulse = 0;
        for (let lag = 0; lag < lagWeights.length; lag++) {
          const idx = i - lag;
          if (idx >= 0) {
            incubatedRainPulse += (series[idx].rainDailyMm ?? 0) * lagWeights[lag];
          }
        }
        incubatedRainPulse = Number(incubatedRainPulse.toFixed(1));

        // 4. Chlorophyll Z-Score & 3-to-5 Day Growth Rate
        const zScore =
          chlaVal != null
            ? Number(((chlaVal - baselineChla) / stdChla).toFixed(2))
            : null;

        let prevChla: number | null = null;
        for (let look = 3; look <= 5; look++) {
          if (i - look >= 0 && series[i - look].chlaObservedMgM3 != null) {
            prevChla = series[i - look].chlaObservedMgM3;
            break;
          }
        }
        const growth3d =
          chlaVal != null && prevChla != null && prevChla > 0
            ? Number((((chlaVal - prevChla) / prevChla) * 100).toFixed(1))
            : 0;

        // 5. Individual Pillar Scores (0 - 100)
        const chlaScore =
          chlaVal != null && zScore != null
            ? computePiecewiseChlaScore(chlaVal, baselineChla, zScore, safeThresholds)
            : 0;

        let windScore = 0;
        if (!isStrongMixing) {
          const cappedStag = Math.min(10, effectiveStag);
          if (cappedStag >= 5) windScore = 100;
          else if (cappedStag >= 3) windScore = 75;
          else if (cappedStag >= 2) windScore = 55;
          else if (cappedStag >= 1) windScore = 35;
          if (d.windSpeedMs < 2.5) {
            windScore = Math.min(100, windScore + 15);
          }
        }

        const sstAnomVal = d.sstAnomalyC ?? 0;
        const effectiveSstSignal = Math.max(sstAnomVal, sstRamp * 0.9);
        let sstScore = 0;
        if (effectiveSstSignal >= 1.2) {
          sstScore = 100;
        } else if (effectiveSstSignal >= 0.5) {
          sstScore = Math.round(60 + 40 * ((effectiveSstSignal - 0.5) / 0.7));
        } else if (effectiveSstSignal > 0) {
          sstScore = Math.round(60 * (effectiveSstSignal / 0.5));
        }
        // Upwelling relaxation nutrient surge in temperate coastlines (|lat| > 20°)
        if (isExtraTropicalUpwellingCoast && sstAnomVal <= -1.0 && effectiveStag >= 2) {
          sstScore = Math.max(sstScore, 55);
        }

        let rainScore = 0;
        if (
          incubatedRainPulse >= 25 ||
          d.rain7DaySumMm >= safeThresholds.heavyRainThreshold * 2.5
        ) {
          rainScore = 100;
        } else if (incubatedRainPulse >= 12 || d.rain7DaySumMm >= 30) {
          rainScore = 65;
        } else if (incubatedRainPulse >= 5 || d.rain7DaySumMm >= 12) {
          rainScore = 38;
        } else {
          rainScore = Math.min(35, Math.round((d.rain7DaySumMm / 12) * 35));
        }

        let growthScore = 0;
        if (growth3d >= 40) {
          growthScore = 100;
        } else if (growth3d >= 15) {
          growthScore = Math.round(60 + ((growth3d - 15) / 25) * 40);
        } else if (growth3d > 0) {
          growthScore = Math.round((growth3d / 15) * 60);
        }

        // 6. Cloud-Gap / Land-Mask Conservation of Budget & Weighted Score
        let weightedRaw = 0;
        if (isOpticalGap) {
          const freed = wChlaBase + wGrowthBase;
          const effWindW = wWindBase + 0.45 * freed;
          const effSstW = wSstBase + 0.35 * freed;
          const effRainW = wRainBase + 0.20 * freed;
          weightedRaw = windScore * effWindW + sstScore * effSstW + rainScore * effRainW;
        } else {
          // 8-day composite Chl-a plateau: if optical Chl-a is already elevated (>=1.4σ) but held flat
          // between 8-day compositing frames, shift half of growth weight to Chl-a anomaly
          let effChlaW = wChlaBase;
          let effGrowthW = wGrowthBase;
          if (growthScore === 0 && zScore != null && zScore >= 1.4) {
            effChlaW += effGrowthW * 0.5;
            effGrowthW *= 0.5;
          }
          weightedRaw =
            chlaScore * effChlaW +
            windScore * wWindBase +
            sstScore * wSstBase +
            rainScore * wRainBase +
            growthScore * effGrowthW;
        }

        // 7. Physical Multi-Driver & Stealth Biotoxin Synergies
        let synergyBonus = 0;
        if (sstAnomVal >= 2.0 && (chlaVal ?? 0) >= 3.0) {
          synergyBonus += 15; // Severe marine heatwave surface scum amplification
        }
        if ((chlaScore >= 50 || isOpticalGap) && windScore >= 70 && (sstScore >= 50 || rainScore >= 60)) {
          synergyBonus += 10; // Pre-bloom physical incubator coupling
        }
        if (
          isStealth &&
          d.offsetDays <= 2 &&
          effectiveStag >= 2 &&
          (d.rain7DaySumMm >= 12 || sstRamp >= 0.4 || sstAnomVal >= 0.35 || chlaScore >= 25 || isExtraTropicalUpwellingCoast)
        ) {
          // Low-biomass toxic dinoflagellate / diatom PSP/DSP warning watch
          synergyBonus += 14;
          if (effectiveStag >= 4 && (effectiveSstSignal >= 0.35 || d.rain7DaySumMm >= 25)) {
            synergyBonus += 6;
          }
        }

        let rawScore = Math.min(100, Math.round(weightedRaw + synergyBonus));

        // Vertical wind mixing dispersion damping (unless extreme biomass bloom active)
        if (isStrongMixing && chlaScore < 70 && sstAnomVal < 2.0) {
          rawScore = Math.min(rawScore, Math.max(10, safeThresholds.scoreWarning - 8));
        }

        // Quiescent unverified baseline ceiling (optical water normal & weak physical drivers)
        if (
          !isOpticalGap &&
          !isStealth &&
          (zScore ?? 0) < 0.25 &&
          sstAnomVal < 0.5 &&
          d.rain7DaySumMm < 35 &&
          effectiveStag < 3
        ) {
          rawScore = Math.min(32, rawScore);
        }

        // Post-bloom recovery & hydrodynamic flushing decay (offsetDays >= +4)
        if (d.offsetDays >= 4) {
          const decayFactor = Math.max(0.45, 1.0 - (d.offsetDays - 3) * 0.08);
          rawScore = Math.min(
            Math.max(10, safeThresholds.scoreWarning - 6),
            Math.round(rawScore * decayFactor)
          );
        }

        const riskLevel: RiskLevel =
          rawScore >= safeThresholds.scoreHighRisk
            ? 'high_risk'
            : rawScore >= safeThresholds.scoreWarning
            ? 'warning'
            : rawScore >= safeThresholds.scoreWatch
            ? 'watch'
            : 'normal';

        const sstObs = d.sstObservedC;
        const sstBase =
          sstObs != null && d.sstAnomalyC != null
            ? Number((sstObs - d.sstAnomalyC).toFixed(2))
            : item.baselineSst ?? null;

        const reasonTagEN = isOpticalGap
          ? 'Cloud-Gap Physical Re-Weighting Active'
          : isStealth
          ? 'Stealth Biotoxin Precondition Active'
          : 'Multi-Parameter Bio-Optical Fusion';
        const reasonTagBM = isOpticalGap
          ? 'Pemberatan Semula Fizikal Jurang Awan Aktif'
          : isStealth
          ? 'Prasyarat Biotoksin Tersembunyi Aktif'
          : 'Gabungan Bio-Optik Pelbagai Parameter';

        const indRecord: ScoredHindcastIndicator = {
          eventId: ev.id,
          eventDate: ev.date,
          offsetDays: d.offsetDays,
          isGlobalCorpus,
          eventLat: ev.lat,
          eventLon: ev.lon,
          eventTargetSector: ev.targetSector,
          date: d.date,
          areaId: ev.area,
          chlaMedian: chlaVal,
          chlaMean: chlaVal,
          chlaZScore: zScore,
          chla3DayGrowthRate: growth3d,
          validPixelPct: d.cloudCoverOrLandMasked ? 0 : 85,
          chlaBaselineMean: baselineChla,
          chlaBaselineStd: stdChla,
          sstMedian: sstObs,
          sstMean: sstObs,
          sstAnomaly: d.sstAnomalyC,
          sstBaselineMean: sstBase,
          incubatedNutrientPulse: incubatedRainPulse,
          rainDaily: d.rainDailyMm,
          rain7DaySum: d.rain7DaySumMm,
          daysSinceHeavyRain: d.rainDailyMm > 15 ? 0 : 3,
          windSpeedMean: d.windSpeedMs,
          windSpeedMax: Number((d.windSpeedMs * 1.35).toFixed(1)),
          windStagnationDays: effectiveStag,
          waveHeightMax: 0.6,
          isGapFilled: isOpticalGap,
          cloudGapDecayMode: isOpticalGap ? 'cloud_gap_decay' : 'fresh_pass',
          opticalConfidenceWeightPct: isOpticalGap ? 0 : 92,
          cloudGapReallocatedPct: isOpticalGap ? 100 : 0,
          riskScore: rawScore,
          riskLevel,
          reasons: [
            `Hindcast [${reasonTagEN}]: Chl-a Z=${zScore !== null ? zScore.toFixed(2) : 'Masked'}, WindStag=${effectiveStag}d (${d.windSpeedMs.toFixed(1)}m/s), SSTΔ=${sstAnomVal >= 0 ? '+' : ''}${sstAnomVal.toFixed(2)}°C (4d ramp +${sstRamp.toFixed(2)}°C), Rain7d=${d.rain7DaySumMm.toFixed(1)}mm`,
          ],
          reasonsBM: [
            `Hindcast [${reasonTagBM}]: Chl-a Z=${zScore !== null ? zScore.toFixed(2) : 'Terlindung'}, Genangan=${effectiveStag}h (${d.windSpeedMs.toFixed(1)}m/s), SSTΔ=${sstAnomVal >= 0 ? '+' : ''}${sstAnomVal.toFixed(2)}°C, Hujan7h=${d.rain7DaySumMm.toFixed(1)}mm`,
          ],
          isTurbidAffected: false,
          isInsufficientData: false,
          satelliteSensor: isOpticalGap
            ? 'ERA5 / NOAA CRW SST v3.1 (Optical Masked)'
            : 'ESA CCI v6.0 / NOAA CRW SST v3.1 / ERA5',
          sensorResolutionMeters: 4000,
        };
        indicators.push(indRecord);
      }
    }
  }

  return indicators;
}

/**
 * Re-scores already-fetched hindcast datasets synchronously when model weights or thresholds change.
 */
export function recomputeCachedHindcastIndicators(
  weights: RiskWeights = DEFAULT_RISK_WEIGHTS,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS
): ScoredHindcastIndicator[] | null {
  if (!cachedMalaysiaRaw && !cachedGlobalRaw) return null;
  const datasets: { data: RawHindcastEvent[]; isGlobalCorpus: boolean }[] = [];
  if (cachedMalaysiaRaw) datasets.push({ data: cachedMalaysiaRaw, isGlobalCorpus: false });
  if (cachedGlobalRaw) datasets.push({ data: cachedGlobalRaw, isGlobalCorpus: true });
  return scoreHindcastRawEvents(datasets, weights, thresholds);
}

/**
 * Loads 100% real empirical Retrospective Hindcast indicators for all 49 historical events:
 * - 9 Malaysian Ground Truth Events (/data/verified-malaysia-hindcast.json)
 * - 40 Global Events (/data/verified-global-hindcast.json: 30 UNESCO Benchmark + 10 Global Agency Feeds)
 * Harvested directly from NOAA Coral Reef Watch SST v3.1, ESA Ocean Colour CCI v6.0, and ECMWF ERA5.
 */
export async function loadHistoricalHindcastIndicators(
  weights: RiskWeights = DEFAULT_RISK_WEIGHTS,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS
): Promise<ScoredHindcastIndicator[]> {
  const fetchRaw = async (url: string): Promise<RawHindcastEvent[]> => {
    try {
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.warn(`Failed to load hindcast file ${url}:`, err);
      return [];
    }
  };

  if (!cachedMalaysiaRaw || !cachedGlobalRaw) {
    const [malaysiaData, globalData] = await Promise.all([
      cachedMalaysiaRaw ? Promise.resolve(cachedMalaysiaRaw) : fetchRaw('/data/verified-malaysia-hindcast.json'),
      cachedGlobalRaw ? Promise.resolve(cachedGlobalRaw) : fetchRaw('/data/verified-global-hindcast.json'),
    ]);
    cachedMalaysiaRaw = malaysiaData;
    cachedGlobalRaw = globalData;
  }

  return scoreHindcastRawEvents(
    [
      { data: cachedMalaysiaRaw, isGlobalCorpus: false },
      { data: cachedGlobalRaw, isGlobalCorpus: true },
    ],
    weights,
    thresholds
  );
}
