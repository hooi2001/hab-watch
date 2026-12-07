import { DailyIndicator } from '../types/hab';

export interface AreaWatchlistSubscription {
  id: string;
  areaId: string;
  areaName: string;
  minRiskScore: number; // default: 60 (Warning) or 35 (Watch)
  notifyOnChlaSpike: boolean; // Chl-a > 3.5 mg/m³
  notifyOnNeapRunoff: boolean; // Neap tide + heavy rain runoff
  notifyOnHazeAsh: boolean; // Transboundary haze or ash fallout
  browserNotificationEnabled: boolean;
  userEmail?: string;
  createdAt: string;
  lastTriggeredDate?: string;
}

const STORAGE_KEY_WATCHLIST = 'hab_user_watchlist_v1';
const STORAGE_KEY_ALERT_HISTORY = 'hab_watchlist_alert_history_v1';

export function getStoredWatchlist(): AreaWatchlistSubscription[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_WATCHLIST);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveWatchlist(watchlist: AreaWatchlistSubscription[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_WATCHLIST, JSON.stringify(watchlist));
  } catch (e) {
    console.warn('Failed to save watchlist to localStorage:', e);
  }
}

export async function requestBrowserNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission === 'granted') {
    return true;
  }
  if (Notification.permission !== 'denied') {
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  }
  return false;
}

export function sendBrowserPushNotification(title: string, body: string, iconUrl?: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: iconUrl || '/favicon.ico',
        badge: '/favicon.ico',
        tag: 'hab-early-warning',
      });
    } catch (e) {
      console.warn('Could not trigger Notification API:', e);
    }
  }
}

export interface WatchlistEvaluationResult {
  triggered: boolean;
  subscription: AreaWatchlistSubscription;
  riskScore: number;
  riskLevel: string;
  triggerReasons: string[];
}

export function evaluateWatchlistForIndicator(
  sub: AreaWatchlistSubscription,
  indicator: DailyIndicator
): WatchlistEvaluationResult {
  const reasons: string[] = [];

  // Check 1: Minimum Risk Score Threshold
  const score = indicator.riskScore ?? 0;
  if (score >= sub.minRiskScore) {
    reasons.push(`Risk Score reached ${score}/100 (Threshold: ≥${sub.minRiskScore})`);
  }

  // Check 2: Chlorophyll Surge (> 3.5 mg/m³)
  if (sub.notifyOnChlaSpike && indicator.chlaMedian != null && indicator.chlaMedian >= 3.5) {
    reasons.push(`Chlorophyll-a surge detected at ${indicator.chlaMedian} mg/m³`);
  }

  // Check 3: Neap Tide + Heavy Rain Stagnation
  if (
    sub.notifyOnNeapRunoff &&
    indicator.tidalPhase === 'neap' &&
    ((indicator.rain7DaySum ?? 0) >= 30 || (indicator.incubatedNutrientPulse ?? 0) >= 15)
  ) {
    reasons.push('Neap tide (air pasang anak) stagnation combined with post-rain nutrient runoff');
  }

  // Check 4: Transboundary Haze / Ash Fallout
  if (sub.notifyOnHazeAsh && indicator.hazeStatus && indicator.hazeStatus !== 'clear') {
    reasons.push(`Transboundary haze detected (AOD: ${indicator.aerosolOpticalDepth ?? '--'})`);
  }

  return {
    triggered: reasons.length > 0,
    subscription: sub,
    riskScore: score,
    riskLevel: indicator.riskLevel,
    triggerReasons: reasons,
  };
}
