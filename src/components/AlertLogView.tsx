import React, { useState } from 'react';
import {
  AlertTransitionLog,
  AreaConfig,
  DailyIndicator,
  Language,
  RiskLevel,
} from '../types/hab';
import {
  clearAlertLogs,
  deleteAlertLog,
  deleteFalseAlerts,
  generateWhatsAppAlertMessage,
  markAlertAsFalseAlert,
} from '../services/alertLogger';
import { ProspectiveVerificationView } from './ProspectiveVerificationView';
import {
  Bell,
  Copy,
  Check,
  Download,
  Trash2,
  Share2,
  Info,
  AlertTriangle,
  ArrowRight,
  MessageSquare,
  Server,
  Globe,
  ShieldAlert,
  Filter,
} from 'lucide-react';

interface AlertLogViewProps {
  logs: AlertTransitionLog[];
  onRefreshLogs: () => void;
  currentArea: AreaConfig;
  currentIndicator: DailyIndicator | null;
  lang: Language;
}

export const AlertLogView: React.FC<AlertLogViewProps> = ({
  logs,
  onRefreshLogs,
  currentArea,
  currentIndicator,
  lang,
}) => {
  const isMalay = lang === 'bm';
  const [copied, setCopied] = useState(false);
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);
  const [filterArea, setFilterArea] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'valid' | 'false_only'>('all');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'prospective_tracker' | 'whatsapp_logs'>('prospective_tracker');

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 3500);
  };

  const areaName = isMalay ? currentArea.nameBM : currentArea.name;

  const falseAlertsCount = logs.filter(
    (l) =>
      l.isFalseAlert === true ||
      l.id.startsWith('demo-') ||
      l.id.startsWith('alt-demo-') ||
      (l.reasons && l.reasons.some((r) => /demo|simulat|synthetic/i.test(r)))
  ).length;

  const filteredLogs = logs.filter((l) => {
    if (filterArea !== 'all' && l.areaId !== filterArea) return false;
    const isFalse =
      l.isFalseAlert === true ||
      l.id.startsWith('demo-') ||
      l.id.startsWith('alt-demo-') ||
      (l.reasons && l.reasons.some((r) => /demo|simulat|synthetic/i.test(r)));
    if (filterStatus === 'valid' && isFalse) return false;
    if (filterStatus === 'false_only' && !isFalse) return false;
    return true;
  });

  const getLevelBadge = (level: RiskLevel) => {
    switch (level) {
      case 'high_risk':
        return { label: 'High Risk', cls: 'bg-rose-950 text-rose-300 border-rose-800' };
      case 'warning':
        return { label: 'Warning', cls: 'bg-amber-950 text-amber-300 border-amber-800' };
      case 'watch':
        return { label: 'Watch', cls: 'bg-yellow-950 text-yellow-300 border-yellow-800' };
      case 'insufficient_data':
        return { label: 'Cloud Covered', cls: 'bg-slate-800 text-slate-300 border-slate-700' };
      case 'normal':
      default:
        return { label: 'Normal', cls: 'bg-emerald-950 text-emerald-300 border-emerald-800' };
    }
  };

  // Copy current indicator WhatsApp text
  const handleCopyCurrent = () => {
    if (!currentIndicator) return;
    const msg = generateWhatsAppAlertMessage(areaName, currentIndicator, lang);
    navigator.clipboard.writeText(msg);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  // Copy historical log WhatsApp message
  const handleCopyFromLog = (log: AlertTransitionLog) => {
    // Fabricate pseudo daily indicator from log to use generator
    const pseudoIndicator: DailyIndicator = {
      date: log.date,
      areaId: log.areaId,
      chlaMedian: null,
      chlaMean: null,
      chlaZScore: null,
      chla3DayGrowthRate: null,
      validPixelPct: 80,
      chlaBaselineMean: null,
      chlaBaselineStd: null,
      sstMedian: null,
      sstMean: null,
      sstAnomaly: null,
      sstBaselineMean: null,
      rainDaily: null,
      rain7DaySum: null,
      daysSinceHeavyRain: null,
      windSpeedMean: null,
      windSpeedMax: null,
      windStagnationDays: 0,
      waveHeightMax: null,
      riskScore: log.riskScore,
      riskLevel: log.newLevel,
      reasons: log.reasons,
      reasonsBM: log.reasonsBM,
      isTurbidAffected: false,
      isInsufficientData: log.newLevel === 'insufficient_data',
    };

    const msg = generateWhatsAppAlertMessage(log.areaName, pseudoIndicator, lang);
    navigator.clipboard.writeText(msg);
    setCopiedLogId(log.id);
    setTimeout(() => setCopiedLogId(null), 3000);
  };

  // Export logs to CSV
  const handleExportCsv = () => {
    if (logs.length === 0) return;
    const headers = ['id', 'timestamp', 'date', 'areaId', 'areaName', 'oldLevel', 'newLevel', 'riskScore', 'reasons'];
    const rows = logs.map((l) => [
      l.id,
      l.timestamp,
      l.date,
      `"${l.areaId}"`,
      `"${l.areaName.replace(/"/g, '""')}"`,
      l.oldLevel,
      l.newLevel,
      l.riskScore ?? '',
      `"${(l.reasons || []).join('; ').replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `johor_hab_alert_transitions_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 w-full max-w-[1920px] mx-auto animate-fade-in text-slate-100">
      {/* Top Sub-Tab Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        <button
          onClick={() => setSubTab('prospective_tracker')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'prospective_tracker'
              ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-950/50'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>{isMalay ? '1. Penjejak Pengesahan Lapangan Sebenar (Prospective Tracker)' : '1. Prospective Ground-Truth Verification Tracker'}</span>
        </button>

        <button
          onClick={() => setSubTab('whatsapp_logs')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'whatsapp_logs'
              ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-950/50'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>{isMalay ? '2. Log Pertukaran Amaran & Mesej WhatsApp' : '2. Alert Transition Log & WhatsApp Message'}</span>
        </button>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-rose-950 text-rose-400 rounded-xl border border-rose-800">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">
              {isMalay ? 'Log Perubahan Amaran & Perkongsian WhatsApp' : 'Alert Level Transition Log & WhatsApp Share'}
            </h2>
            <p className="text-xs text-slate-400">
              {isMalay
                ? 'Rekod setiap pertukaran tahap amaran (Normal, Watch, Warning, High Risk) dan format mesej dwibahasa'
                : 'Auditing every change in advisory level with bilingual instant messaging distribution'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {falseAlertsCount > 0 && (
            <button
              onClick={() => {
                const count = deleteFalseAlerts();
                onRefreshLogs();
                showNotice(
                  isMalay
                    ? `Berjaya memadam ${count} amaran palsu.`
                    : `Successfully deleted ${count} false alert(s).`
                );
              }}
              className="px-3 py-1.5 bg-rose-950 hover:bg-rose-900 text-rose-200 border border-rose-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
              title={isMalay ? 'Padam semua amaran palsu & demo' : 'Delete all false and demo alerts'}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
              <span>
                {isMalay
                  ? `Padam ${falseAlertsCount} Amaran Palsu`
                  : `Delete ${falseAlertsCount} False Alert${falseAlertsCount > 1 ? 's' : ''}`}
              </span>
            </button>
          )}

          <button
            onClick={handleExportCsv}
            disabled={logs.length === 0}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isMalay ? 'Eksport CSV' : 'Export CSV'}</span>
          </button>

          {logs.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm(isMalay ? 'Kosongkan semua rekod log amaran?' : 'Clear all alert transition records?')) {
                  clearAlertLogs();
                  onRefreshLogs();
                  showNotice(isMalay ? 'Semua log telah dikosongkan.' : 'All alert logs cleared.');
                }
              }}
              className="px-3 py-1.5 bg-slate-900 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 border border-slate-800 rounded-lg text-xs flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isMalay ? 'Kosongkan' : 'Clear Log'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Action Notification Banner */}
      {actionNotice && (
        <div className="bg-emerald-950/80 border border-emerald-600 rounded-xl px-4 py-2.5 text-emerald-200 text-xs flex items-center gap-2 shadow-md animate-fade-in">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Backend Limitation Notice (Explicitly required by prompt) */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs text-slate-300 flex items-start gap-3 shadow-md">
        <Server className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="text-white font-bold block text-sm">
            {isMalay ? 'Nota Senibina Pelayan (Backend Architecture Notice):' : 'Client-Only Notice: Automated Notification Limitations'}
          </strong>
          <p className="text-slate-400 leading-relaxed text-[11px]">
            {isMalay
              ? 'Penghantaran automatik e-mel atau notifikasi bot Telegram berjadual memerlukan perkhidmatan backend (pelayan latar belakang cron job dan webhook). Versi ini beroperasi sepenuhnya pada pelayar klien. Sila gunakan butang "Salin Mesej Amaran" di bawah untuk berkongsi notifikasi terus ke kumpulan WhatsApp nelayan, penternak sangkar dan komuniti.'
              : 'Automatic email dispatches, SMS gateways, and Telegram background bot triggers require an active server-side daemon or cron scheduler and are not included in this browser-based version. Use the one-click "Copy Alert Message" button below to format and paste pre-styled bilingual advisories into WhatsApp farmer & fisheries chat groups.'}
          </p>
        </div>
      </div>

      {/* Quick WhatsApp Alert Share Box */}
      <div className="bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-600/50 rounded-xl p-4 sm:p-5 shadow-lg space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-400" />
            <h3 className="font-bold text-sm text-white">
              {isMalay ? 'Format Mesej WhatsApp Terkini' : 'Ready-to-Send WhatsApp Advisory Message'}
            </h3>
          </div>

          <button
            onClick={handleCopyCurrent}
            disabled={!currentIndicator}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-md ${
              copied
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? (isMalay ? 'Disalin ke Papan Keratan!' : 'Copied to Clipboard!') : (isMalay ? 'Salin Mesej Amaran' : 'Copy Alert Message')}</span>
          </button>
        </div>

        {currentIndicator ? (
          <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800 font-mono text-xs text-slate-300 whitespace-pre-line leading-relaxed max-h-60 overflow-y-auto">
            {generateWhatsAppAlertMessage(areaName, currentIndicator, lang)}
          </div>
        ) : (
          <div className="text-slate-500 text-xs py-4 text-center">
            No active observation selected on timeline.
          </div>
        )}
      </div>

      {/* Alert Transition Log Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg space-y-0">
        <div className="p-3 bg-slate-950/80 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-300">
              {isMalay ? 'Sejarah Pertukaran Tahap Amaran' : 'Alert Level Transition History'}
            </h3>
            <span className="text-[11px] text-slate-400 font-mono">
              ({filteredLogs.length} of {logs.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <div className="inline-flex rounded-lg bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
              <button
                onClick={() => setFilterStatus('all')}
                className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                  filterStatus === 'all'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isMalay ? 'Semua' : 'All'} ({logs.length})
              </button>
              <button
                onClick={() => setFilterStatus('valid')}
                className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                  filterStatus === 'valid'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isMalay ? 'Sah Sahaja' : 'Real Alerts'} ({logs.length - falseAlertsCount})
              </button>
              {falseAlertsCount > 0 && (
                <button
                  onClick={() => setFilterStatus('false_only')}
                  className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                    filterStatus === 'false_only'
                      ? 'bg-rose-600 text-white'
                      : 'text-rose-400 hover:text-rose-200'
                  }`}
                >
                  {isMalay ? 'Amaran Palsu' : 'False Alerts'} ({falseAlertsCount})
                </button>
              )}
            </div>

            {/* Area Filter */}
            <select
              value={filterArea}
              onChange={(e) => setFilterArea(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:border-cyan-500"
            >
              <option value="all">{isMalay ? 'Semua Sektor' : 'All Sectors'}</option>
              <option value="johor-strait">Johor Strait</option>
              <option value="johor-west-coast">Johor West Coast</option>
              <option value="peninsular-west-north">Peninsular West (North)</option>
              <option value="peninsular-west-central">Peninsular West (Central)</option>
              <option value="peninsular-east-north">Peninsular East (North)</option>
              <option value="sarawak-waters">Sarawak Waters</option>
              <option value="sabah-west-coast">Sabah West Coast</option>
              <option value="sabah-east-coast">Sabah East Coast</option>
              <option value="all-malaysia">All Malaysia Marine Waters</option>
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs space-y-2">
            <p>
              {filterStatus === 'false_only'
                ? (isMalay ? 'Tiada amaran palsu ditemui.' : 'No false alerts recorded.')
                : logs.length === 0
                ? (isMalay
                    ? 'Tiada rekod peralihan amaran lagi. Sebarang perubahan tahap amaran pada data harian akan direkodkan secara automatik di sini.'
                    : 'No alert level transitions recorded yet. Changes in alert levels across sectors will automatically populate here.')
                : (isMalay ? 'Tiada rekod sepadan dengan penapis yang dipilih.' : 'No records match the selected filter.')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/90 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="p-3">{isMalay ? 'Masa Log' : 'Timestamp'}</th>
                  <th className="p-3">{isMalay ? 'Tarikh Data' : 'Data Date'}</th>
                  <th className="p-3">{isMalay ? 'Kawasan' : 'Sector'}</th>
                  <th className="p-3">{isMalay ? 'Tahap Lama' : 'Old Level'}</th>
                  <th className="p-3 text-center">&rarr;</th>
                  <th className="p-3">{isMalay ? 'Tahap Baru' : 'New Level'}</th>
                  <th className="p-3">{isMalay ? 'Skor' : 'Risk Score'}</th>
                  <th className="p-3">{isMalay ? 'Sebab / Faktor Pencetus' : 'Reasons & Drivers'}</th>
                  <th className="p-3 text-right">{isMalay ? 'Tindakan' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-sans">
                {filteredLogs.map((log) => {
                  const oldBadge = getLevelBadge(log.oldLevel);
                  const newBadge = getLevelBadge(log.newLevel);
                  const isCopied = copiedLogId === log.id;
                  const isFalse =
                    log.isFalseAlert === true ||
                    log.id.startsWith('demo-') ||
                    log.id.startsWith('alt-demo-') ||
                    (log.reasons && log.reasons.some((r) => /demo|simulat|synthetic/i.test(r)));

                  return (
                    <tr
                      key={log.id}
                      className={`transition-colors ${
                        isFalse
                          ? 'bg-rose-950/20 hover:bg-rose-950/30 text-slate-400'
                          : 'hover:bg-slate-850/50'
                      }`}
                    >
                      <td className="p-3 font-mono text-slate-400 whitespace-nowrap text-[11px]">
                        {new Date(log.timestamp).toLocaleString()}
                        {isFalse && (
                          <span className="block text-[9px] text-rose-400 font-sans font-bold uppercase tracking-wider">
                            {isMalay ? 'Amaran Palsu' : 'False Alert'}
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-mono font-bold text-white whitespace-nowrap">
                        {log.date}
                      </td>
                      <td className="p-3 text-slate-300 font-medium whitespace-nowrap">
                        {log.areaName}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${oldBadge.cls}`}>
                          {oldBadge.label}
                        </span>
                      </td>
                      <td className="p-3 text-slate-500 text-center font-bold">
                        &rarr;
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${newBadge.cls}`}>
                          {newBadge.label}
                        </span>
                      </td>
                      <td className="p-3 font-mono font-bold text-cyan-400 whitespace-nowrap">
                        {log.riskScore != null ? `${log.riskScore}/100` : '—'}
                      </td>
                      <td className="p-3 max-w-xs text-[11px] text-slate-300">
                        {(isMalay ? log.reasonsBM : log.reasons).join('; ') || 'Parameter baseline'}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            onClick={() => handleCopyFromLog(log)}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[11px] font-semibold border border-slate-700 inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Copy bilingual WhatsApp text"
                          >
                            {isCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{isCopied ? 'Copied' : 'WhatsApp'}</span>
                          </button>

                          <button
                            onClick={() => {
                              markAlertAsFalseAlert(log.id, !isFalse);
                              onRefreshLogs();
                              showNotice(
                                isFalse
                                  ? (isMalay ? 'Amaran ditandai sebagai sah semula.' : 'Alert marked as valid.')
                                  : (isMalay ? 'Amaran ditandai sebagai amaran palsu.' : 'Alert marked as false alert.')
                              );
                            }}
                            className={`p-1 rounded text-[11px] border transition-colors cursor-pointer ${
                              isFalse
                                ? 'bg-amber-950/80 border-amber-700 text-amber-300 hover:bg-amber-900'
                                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-amber-300 hover:border-amber-700'
                            }`}
                            title={isFalse ? (isMalay ? 'Nyah-tanda amaran palsu' : 'Unmark false alert') : (isMalay ? 'Tandakan sebagai amaran palsu' : 'Flag as false alert')}
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              deleteAlertLog(log.id);
                              onRefreshLogs();
                              showNotice(isMalay ? 'Amaran telah dipadam.' : 'Alert deleted.');
                            }}
                            className="p-1 rounded bg-slate-800 hover:bg-rose-950/80 text-slate-400 hover:text-rose-300 border border-slate-700 hover:border-rose-800 transition-colors cursor-pointer"
                            title={isMalay ? 'Padam rekod amaran ini' : 'Delete this alert record'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
