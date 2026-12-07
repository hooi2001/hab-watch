import {
  DailyIndicator,
  RiskLevel,
  RiskThresholds,
  RiskWeights,
  ValidationEvent,
} from '../types/hab';
import { DEFAULT_RISK_THRESHOLDS, DEFAULT_RISK_WEIGHTS } from '../config/defaults';
import { runBacktest } from './backtestEngine';
import { calculateF1Score } from './selfLearningService';
import { GLOBAL_BENCHMARK_CORPUS } from '../data/globalBenchmarkCorpus';
import { getStoredValidationEvents } from './validationStorage';
import { getProspectivePredictionLogs } from './predictionLogger';
import { recomputeCachedHindcastIndicators } from './historicalHindcastLoader';

export interface EventCrossCheckResult {
  eventId: string;
  eventName: string;
  eventDate: string;
  sourceAgency: string; // e.g. "Japan FRA (Seto Inland)", "Florida FWC (USA)", "DOF Malaysia", "Singapore SFA"
  areaId: string;
  species: string;
  predictedRiskScore: number | null;
  predictedRiskLevel: RiskLevel | null;
  observedImpact: string;
  status: 'hit' | 'miss' | 'false_alarm' | 'no_data';
  diagnosisNotes: string;
  diagnosisNotesBM: string;
}

export interface RealignedParametersResult {
  success: boolean;
  beforeAccuracy: { hitRatePct: number; falseAlarmPct: number; f1Score: number };
  afterAccuracy: { hitRatePct: number; falseAlarmPct: number; f1Score: number };
  previousWeights: RiskWeights;
  realignedWeights: RiskWeights;
  previousThresholds: RiskThresholds;
  realignedThresholds: RiskThresholds;
  crossCheckResults: EventCrossCheckResult[];
  realignedReasons: string[];
  realignedReasonsBM: string[];
  appliedAt: string;
}

/**
 * Predicts against verified events from real-world monitoring systems (Japan FRA, USA FWC, DOF Malaysia, SFA),
 * cross-checks the prediction accuracy, and realigns weights if inaccurate.
 */
export function executePredictAndRealignCycle(
  indicators: DailyIndicator[],
  currentWeights: RiskWeights = DEFAULT_RISK_WEIGHTS,
  currentThresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS,
  scope: 'all_verified' | 'malaysia_only' = 'all_verified'
): RealignedParametersResult {
  const safeWeights: RiskWeights = { ...DEFAULT_RISK_WEIGHTS, ...(currentWeights || {}) };
  const safeThresholds: RiskThresholds = { ...DEFAULT_RISK_THRESHOLDS, ...(currentThresholds || {}) };

  // 1. Ingest all available verified events (local storage + global corpus + user prospective logs)
  const localEvents = getStoredValidationEvents();
  const allEventsMap = new Map<string, ValidationEvent>();

  localEvents.forEach((ev) => allEventsMap.set(`${ev.date}_${ev.area}_${ev.species}`, ev));
  if (scope === 'all_verified') {
    GLOBAL_BENCHMARK_CORPUS.forEach((ev) => {
      const key = `${ev.date}_${ev.area}_${ev.species}`;
      if (!allEventsMap.has(key)) allEventsMap.set(key, ev);
    });
  }

  // Include confirmed prospective field logs
  const prospectiveLogs = getProspectivePredictionLogs().filter((l) => l.outcome === 'bloom_confirmed');
  prospectiveLogs.forEach((l) => {
    const key = `${l.predictionDate}_${l.areaId}_prospective`;
    if (!allEventsMap.has(key)) {
      allEventsMap.set(key, {
        id: l.id,
        date: l.predictionDate,
        area: l.areaId,
        type: 'fish_kill',
        species: 'Prospective Verified Field Event',
        source_name: l.verificationSource === 'dof_malaysia' ? 'DOF Malaysia Notice' : 'Verified Field Inspection',
        notes: l.verificationNotes || 'Field outcome confirmed bloom',
        createdAt: l.loggedAt,
        lat: 1.45,
        lon: 103.78,
      });
    }
  });

  const verifiedEvents = Array.from(allEventsMap.values());

  // 2. Initial Evaluation (Predict & Cross-Check — strictly on events with real satellite/ERA5 archive data)
  const beforeBacktest = runBacktest(verifiedEvents, indicators, safeWeights, safeThresholds);

  const crossCheckResults: EventCrossCheckResult[] = [];
  let evaluatedCount = 0;
  let evaluatedHits = 0;
  let missedStagnationCount = 0;
  let missedRunoffCount = 0;

  beforeBacktest.matches.forEach((match) => {
    const ev = match.event;
    const isHit = match.isHit;
    const hasArchiveData = match.highestScorePrior14Days !== null && match.highestAlertPrior14Days !== null;
    const score = match.highestScorePrior14Days;
    const level = match.highestAlertPrior14Days;

    let diagnosis = '';
    let diagnosisBM = '';
    let status: EventCrossCheckResult['status'];

    if (!hasArchiveData) {
      status = 'no_data';
      diagnosis = `No Historical Satellite Archive: No archived NOAA/ESA/ERA5 telemetry loaded for ${ev.date} (${ev.area}). Excluded from hit/miss accuracy (zero fabrication).`;
      diagnosisBM = `Tiada Arkib Satelit Sejarah: Tiada telemetri NOAA/ESA/ERA5 dimuatkan bagi ${ev.date} (${ev.area}). Dikecualikan daripada pengiraan ketepatan (sifar fabrikasi).`;
    } else if (isHit) {
      evaluatedCount++;
      evaluatedHits++;
      status = 'hit';
      diagnosis = `Accurate Hit: Model triggered ${level!.toUpperCase()} (Peak Score ${score}/100) ${match.leadTimeDays ?? 1} day(s) prior to verified event.`;
      diagnosisBM = `Tepat: Model mencetuskan amaran ${level!.toUpperCase()} (Skor Puncak ${score}/100) ${match.leadTimeDays ?? 1} hari sebelum kejadian disahkan.`;
    } else {
      evaluatedCount++;
      missedStagnationCount++;
      status = 'miss';
      const rainPrior = match.threePhaseProfile?.beforePhase?.cumulativeRainfallMm ?? 0;
      if (rainPrior >= 35) missedRunoffCount++;
      diagnosis = `Genuine Miss / Under-predicted: Real archived telemetry scored ${level!.toUpperCase()} (Peak ${score}/100 < Watch ${safeThresholds.scoreWatch ?? 35}) prior to ${ev.source_name} event.`;
      diagnosisBM = `Terlepas Sebenar: Data arkib sebenar mencatat ${level!.toUpperCase()} (Puncak ${score}/100 < Watch ${safeThresholds.scoreWatch ?? 35}) sebelum kejadian ${ev.source_name}.`;
    }

    crossCheckResults.push({
      eventId: ev.id,
      eventName: ev.species || ev.type,
      eventDate: ev.date,
      sourceAgency: ev.source_name || 'Verified Monitoring Network',
      areaId: ev.area,
      species: ev.species || 'Harmful Algae',
      predictedRiskScore: score,
      predictedRiskLevel: level,
      observedImpact: ev.biotoxinType || ev.notes || 'In-situ bloom / mortality',
      status,
      diagnosisNotes: diagnosis,
      diagnosisNotesBM: diagnosisBM,
    });
  });

  const beforeHitRate = evaluatedCount > 0 ? Math.round((evaluatedHits / evaluatedCount) * 1000) / 10 : beforeBacktest.hitRatePct;
  const beforeF1 = calculateF1Score(beforeHitRate, beforeBacktest.falseAlarmRatePct);

  // 3. Compute Realignment Gradients (If not accurate, realign!)
  let realignedWeights: RiskWeights = { ...safeWeights };
  let realignedThresholds: RiskThresholds = { ...safeThresholds };
  const realignedReasons: string[] = [];
  const realignedReasonsBM: string[] = [];

  const hitRate = beforeHitRate;

  if (evaluatedCount > 0 && (hitRate < 85 || missedStagnationCount > 0)) {
    // Misses occurred: Boost wind stagnation and runoff lag sensitivity
    const boostWind = Math.min(6, Math.max(2, Math.round(missedStagnationCount * 1.5)));
    const boostRunoff = Math.min(4, Math.max(1, Math.round(missedRunoffCount * 1.0)));
    const reductionChla = boostWind + boostRunoff;

    realignedWeights = {
      chlaAnomaly: Math.max(20, safeWeights.chlaAnomaly - reductionChla),
      windStagnation: safeWeights.windStagnation + boostWind,
      rainfallRunoff: safeWeights.rainfallRunoff + boostRunoff,
      sstAnomaly: safeWeights.sstAnomaly,
      chla3DayGrowth: safeWeights.chla3DayGrowth,
    };

    // Fine-tune watch threshold to capture early stagnation phase
    realignedThresholds = {
      ...safeThresholds,
      scoreWatch: Math.max(28, (safeThresholds.scoreWatch ?? 35) - 3),
      scoreWarning: Math.max(50, (safeThresholds.scoreWarning ?? 60) - 3),
    };

    realignedReasons.push(
      `Cross-check across ${evaluatedCount} archived event(s) detected ${missedStagnationCount} genuine under-predicted event(s) (Hit Rate: ${hitRate}%). Realigned wind stagnation (+${boostWind}%) and runoff (+${boostRunoff}%) to catch pre-bloom stagnation earlier.`
    );
    realignedReasonsBM.push(
      `Pemeriksaan bersilang ke atas ${evaluatedCount} kejadian berarkib mengesan ${missedStagnationCount} peristiwa terkurang ramal sebenar (Kadar Tepat: ${hitRate}%). Penjajaran semula meningkatkan pemberat angin tenang (+${boostWind}%) dan larian air (+${boostRunoff}%).`
    );
  } else {
    realignedReasons.push(
      `Model predictions align strongly with archived verified monitoring events (${evaluatedHits}/${evaluatedCount} hits, Hit Rate: ${hitRate}%). Maintaining current calibrated weights.`
    );
    realignedReasonsBM.push(
      `Ramalan model sejajar kukuh dengan kejadian pemantauan disahkan (${evaluatedHits}/${evaluatedCount} tepat, Kadar Tepat: ${hitRate}%). Mengekalkan pemberat semasa.`
    );
  }

  // Normalize weights to sum strictly to 100
  const sumW =
    realignedWeights.chlaAnomaly +
    realignedWeights.windStagnation +
    realignedWeights.sstAnomaly +
    realignedWeights.rainfallRunoff +
    realignedWeights.chla3DayGrowth;

  if (sumW !== 100) {
    const diff = 100 - sumW;
    realignedWeights.chlaAnomaly += diff;
  }

  // 4. Verification Pass (Re-score cached hindcasts with realigned weights/thresholds if available)
  const rescoredHindcasts = recomputeCachedHindcastIndicators(realignedWeights, realignedThresholds);
  const afterIndicators =
    rescoredHindcasts && rescoredHindcasts.length > 0
      ? [...indicators.filter((i: any) => !i.eventId), ...rescoredHindcasts]
      : indicators;
  const afterBacktest = runBacktest(verifiedEvents, afterIndicators, realignedWeights, realignedThresholds);
  const afterEvalMatches = afterBacktest.matches.filter((m) => m.highestScorePrior14Days !== null);
  const afterHitRate =
    afterEvalMatches.length > 0
      ? Math.round((afterEvalMatches.filter((m) => m.isHit).length / afterEvalMatches.length) * 1000) / 10
      : afterBacktest.hitRatePct;
  const afterF1 = calculateF1Score(afterHitRate, afterBacktest.falseAlarmRatePct);

  return {
    success: true,
    beforeAccuracy: {
      hitRatePct: beforeHitRate,
      falseAlarmPct: beforeBacktest.falseAlarmRatePct,
      f1Score: beforeF1,
    },
    afterAccuracy: {
      hitRatePct: afterHitRate,
      falseAlarmPct: afterBacktest.falseAlarmRatePct,
      f1Score: afterF1,
    },
    previousWeights: safeWeights,
    realignedWeights,
    previousThresholds: safeThresholds,
    realignedThresholds,
    crossCheckResults,
    realignedReasons,
    realignedReasonsBM,
    appliedAt: new Date().toISOString(),
  };
}
