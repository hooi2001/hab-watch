import { AlertTransitionLog, DailyIndicator, Language, RiskLevel } from '../types/hab';

const STORAGE_KEY_ALERT_LOGS = 'hab_alert_transitions_v1';
const MAX_ALERT_LOGS = 100;

export function getStoredAlertLogs(): AlertTransitionLog[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ALERT_LOGS);
    if (!raw) return [];
    const parsed: AlertTransitionLog[] = JSON.parse(raw);
    // National overview is a macro map layer; only coastal farm sectors generate local alert records
    return parsed.filter((l) => l.areaId !== 'all-malaysia');
  } catch (e) {
    console.warn('Failed to load alert transition logs from localStorage:', e);
    return [];
  }
}

export function saveAlertLogs(logs: AlertTransitionLog[]): void {
  try {
    const sanitized = logs.filter((l) => l.areaId !== 'all-malaysia');
    localStorage.setItem(STORAGE_KEY_ALERT_LOGS, JSON.stringify(sanitized.slice(0, MAX_ALERT_LOGS)));
  } catch (e) {
    console.warn('Failed to save alert transition logs:', e);
  }
}

export function recordAlertTransition(
  log: Omit<AlertTransitionLog, 'id' | 'timestamp'>
): AlertTransitionLog {
  const current = getStoredAlertLogs();
  const newEntry: AlertTransitionLog = {
    ...log,
    id: `alt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    timestamp: new Date().toISOString(),
  };

  // Do not record alert transition logs for national macro overview
  if (log.areaId === 'all-malaysia') {
    return newEntry;
  }

  // Only record if oldLevel !== newLevel or first log for this date/area
  const updated = [newEntry, ...current].slice(0, MAX_ALERT_LOGS);
  saveAlertLogs(updated);
  return newEntry;
}

export function deleteAlertLog(id: string): void {
  const current = getStoredAlertLogs();
  const updated = current.filter((l) => l.id !== id);
  saveAlertLogs(updated);
}

export function deleteFalseAlerts(): number {
  const current = getStoredAlertLogs();
  const filtered = current.filter((l) => {
    const isFalse =
      l.isFalseAlert === true ||
      l.areaId === 'all-malaysia' ||
      l.id.startsWith('demo-') ||
      l.id.startsWith('alt-demo-') ||
      (l.reasons && l.reasons.some((r) => /demo|simulat|synthetic/i.test(r)));
    return !isFalse;
  });
  const countRemoved = current.length - filtered.length;
  saveAlertLogs(filtered);
  return countRemoved;
}

export function markAlertAsFalseAlert(id: string, isFalse: boolean = true): void {
  const current = getStoredAlertLogs();
  const updated = current.map((l) => {
    if (l.id === id) {
      return { ...l, isFalseAlert: isFalse };
    }
    return l;
  });
  saveAlertLogs(updated);
}

export function clearAlertLogs(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_ALERT_LOGS);
  } catch (e) {
    console.warn('Failed to clear alert logs:', e);
  }
}

// Generate bilingual text suitable for WhatsApp
export function generateWhatsAppAlertMessage(
  areaName: string,
  indicator: DailyIndicator,
  lang: Language = 'en'
): string {
  const levelLabelsEN: Record<RiskLevel, string> = {
    normal: 'NORMAL (Low Risk)',
    watch: 'WATCH (Elevated Conditions)',
    warning: 'WARNING (High Bloom Potential)',
    high_risk: 'HIGH RISK (Critical Biomass / Runoff)',
    insufficient_data: 'INSUFFICIENT DATA (Cloud Covered)',
  };

  const levelLabelsBM: Record<RiskLevel, string> = {
    normal: 'NORMAL (Risiko Rendah)',
    watch: 'BERWASPADA (Keadaan Meningkat)',
    warning: 'AMARAN (Potensi Ledakan Tinggi)',
    high_risk: 'RISIKO TINGGI (Biomas Kritikal)',
    insufficient_data: 'DATA TIDAK MENCUKUPI (Litupan Awan)',
  };

  const levelIcon: Record<RiskLevel, string> = {
    normal: '🟢',
    watch: '🟡',
    warning: '🟠',
    high_risk: '🔴',
    insufficient_data: '⚪',
  };

  const scoreStr = indicator.riskScore !== null ? `${indicator.riskScore}/100` : 'N/A';
  const icon = levelIcon[indicator.riskLevel] || '⚠️';

  const reasonsEN = indicator.reasons.slice(0, 3).map((r) => ` • ${r}`).join('\n');
  const reasonsBM = indicator.reasonsBM.slice(0, 3).map((r) => ` • ${r}`).join('\n');

  return `🚨 *HAB PREDICTION ADVISORY / PERINGATAN RISIKO LEDAKAN ALGA*

📅 *Date / Tarikh:* ${indicator.date}
📍 *Sector / Kawasan:* ${areaName}
${icon} *Advisory Level:* ${levelLabelsEN[indicator.riskLevel]}
${icon} *Tahap Nasihat:* ${levelLabelsBM[indicator.riskLevel]}
📊 *Risk Score / Skor Risiko:* ${scoreStr}

🔍 *Key Environmental Drivers (English):*
${reasonsEN || ' • Parameters within historical limits.'}

🔍 *Faktor Pemacu Utama (Bahasa Malaysia):*
${reasonsBM || ' • Parameter dalam had latar belakang.'}

⚠️ *MANDATORY DISCLAIMER / PENAFIAN RASMI:*
Satellite-based advisory only. Chlorophyll does not confirm toxicity. Follow official Department of Fisheries Malaysia announcements. / Nasihat berasaskan satelit sahaja. Kepekatan klorofil tidak mengesahkan ketoksikan. Sila rujuk pengumuman rasmi Jabatan Perikanan Malaysia.

🌐 *Dashboard Link:* https://ais-dev-fofsmobp3yqxbnn2ukrrsm-896192035050.asia-southeast1.run.app/`;
}

// Export alert transition logs to CSV
export function exportAlertLogsToCsv(logs: AlertTransitionLog[]): string {
  const headers = ['id', 'timestamp', 'date', 'area_id', 'area_name', 'old_level', 'new_level', 'risk_score', 'reasons', 'is_false_alert'];
  const rows = logs.map((l) => [
    l.id,
    l.timestamp,
    l.date,
    l.areaId,
    `"${(l.areaName || '').replace(/"/g, '""')}"`,
    l.oldLevel,
    l.newLevel,
    l.riskScore ?? '',
    `"${(l.reasons || []).join('; ').replace(/"/g, '""')}"`,
    l.isFalseAlert ? 'TRUE' : 'FALSE',
  ].join(','));

  return [headers.join(','), ...rows].join('\n');
}
