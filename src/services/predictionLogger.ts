import { DailyIndicator, RiskLevel } from '../types/hab';

export type ProspectiveOutcome =
  | 'pending' // Still waiting for field report / time window
  | 'bloom_confirmed' // True positive: real bloom / fish kill confirmed
  | 'normal_clean' // True negative or false alarm: sea remained clean
  | 'missed_event'; // False negative: bloom occurred but model predicted normal

export interface ProspectiveLogEntry {
  id: string;
  loggedAt: string; // ISO string
  predictionDate: string; // YYYY-MM-DD
  areaId: string;
  areaName: string;
  predictedRiskScore: number;
  predictedRiskLevel: RiskLevel;
  chlaMedian: number | null;
  sstMedian: number | null;
  windSpeed: number | null;
  rainSum7Day: number | null;
  outcome: ProspectiveOutcome;
  verificationSource?: 'dof_malaysia' | 'sfa_singapore' | 'farmer_report' | 'satellite_manual' | 'unverified';
  verificationNotes?: string;
  verifiedAt?: string;
}

const STORAGE_KEY_PREDICTION_LOG = 'johor_hab_prospective_log_v1';

export function getProspectivePredictionLogs(): ProspectiveLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PREDICTION_LOG);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProspectivePredictionLogs(logs: ProspectiveLogEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY_PREDICTION_LOG, JSON.stringify(logs.slice(0, 365)));
  } catch {
    // ignore
  }
}

/**
 * Automatically logs today's prediction for an area if not already logged today.
 */
export function recordDailyPredictionSnapshot(
  areaId: string,
  areaName: string,
  indicator: DailyIndicator
): ProspectiveLogEntry {
  const existing = getProspectivePredictionLogs();
  const existingToday = existing.find(
    (e) => e.areaId === areaId && e.predictionDate === indicator.date
  );

  if (existingToday) {
    // Update existing snapshot with latest computed indicator
    existingToday.predictedRiskScore = indicator.riskScore ?? 0;
    existingToday.predictedRiskLevel = indicator.riskLevel;
    existingToday.chlaMedian = indicator.chlaMedian;
    existingToday.sstMedian = indicator.sstMedian;
    existingToday.windSpeed = indicator.windSpeedMean;
    existingToday.rainSum7Day = indicator.rain7DaySum;
    saveProspectivePredictionLogs(existing);
    return existingToday;
  }

  const newEntry: ProspectiveLogEntry = {
    id: `pred-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    loggedAt: new Date().toISOString(),
    predictionDate: indicator.date,
    areaId,
    areaName,
    predictedRiskScore: indicator.riskScore ?? 0,
    predictedRiskLevel: indicator.riskLevel,
    chlaMedian: indicator.chlaMedian,
    sstMedian: indicator.sstMedian,
    windSpeed: indicator.windSpeedMean,
    rainSum7Day: indicator.rain7DaySum,
    outcome: 'pending',
  };

  const updated = [newEntry, ...existing];
  saveProspectivePredictionLogs(updated);
  return newEntry;
}

export function verifyPredictionOutcome(
  id: string,
  outcome: ProspectiveOutcome,
  verificationSource: ProspectiveLogEntry['verificationSource'],
  notes: string = ''
): void {
  const existing = getProspectivePredictionLogs();
  const updated = existing.map((item) => {
    if (item.id === id) {
      return {
        ...item,
        outcome,
        verificationSource,
        verificationNotes: notes,
        verifiedAt: new Date().toISOString(),
      };
    }
    return item;
  });
  saveProspectivePredictionLogs(updated);
}

export function deletePredictionLog(id: string): void {
  const existing = getProspectivePredictionLogs().filter((e) => e.id !== id);
  saveProspectivePredictionLogs(existing);
}

export interface ProspectiveReliabilityMetrics {
  totalLogged: number;
  totalVerified: number;
  pendingCount: number;
  truePositives: number; // Predicted High/Warning -> Bloom confirmed
  falsePositives: number; // Predicted High/Warning -> Remained clean (False Alarm)
  trueNegatives: number; // Predicted Normal/Watch -> Remained clean
  falseNegatives: number; // Predicted Normal/Watch -> Bloom occurred (Miss)
  precisionPct: number | null; // TP / (TP + FP)
  recallPct: number | null; // TP / (TP + FN)
  falseAlarmRatePct: number | null; // FP / (FP + TN)
}

export function computeProspectiveReliabilityMetrics(
  logs: ProspectiveLogEntry[]
): ProspectiveReliabilityMetrics {
  const verified = logs.filter((l) => l.outcome !== 'pending');
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const entry of verified) {
    const isAlert = entry.predictedRiskLevel === 'high_risk' || entry.predictedRiskLevel === 'warning';
    const isClean = entry.outcome === 'normal_clean';
    const isBloom = entry.outcome === 'bloom_confirmed';

    if (isAlert && isBloom) {
      tp++;
    } else if (isAlert && isClean) {
      fp++;
    } else if (!isAlert && isClean) {
      tn++;
    } else if (!isAlert && (isBloom || entry.outcome === 'missed_event')) {
      fn++;
    }
  }

  const precisionPct = tp + fp > 0 ? Number(((tp / (tp + fp)) * 100).toFixed(1)) : null;
  const recallPct = tp + fn > 0 ? Number(((tp / (tp + fn)) * 100).toFixed(1)) : null;
  const falseAlarmRatePct = fp + tn > 0 ? Number(((fp / (fp + tn)) * 100).toFixed(1)) : null;

  return {
    totalLogged: logs.length,
    totalVerified: verified.length,
    pendingCount: logs.length - verified.length,
    truePositives: tp,
    falsePositives: fp,
    trueNegatives: tn,
    falseNegatives: fn,
    precisionPct,
    recallPct,
    falseAlarmRatePct,
  };
}
