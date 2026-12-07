import React, { useState, useEffect } from 'react';
import {
  ProspectiveLogEntry,
  computeProspectiveReliabilityMetrics,
  deletePredictionLog,
  getProspectivePredictionLogs,
  verifyPredictionOutcome,
} from '../services/predictionLogger';
import { Language, RiskLevel } from '../types/hab';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Download,
  Trash2,
  ShieldCheck,
  FileSpreadsheet,
  HelpCircle,
  PlusCircle,
} from 'lucide-react';

interface ProspectiveVerificationViewProps {
  lang: Language;
}

export const ProspectiveVerificationView: React.FC<ProspectiveVerificationViewProps> = ({ lang }) => {
  const isMalay = lang === 'bm';
  const [logs, setLogs] = useState<ProspectiveLogEntry[]>([]);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [outcomeInput, setOutcomeInput] = useState<ProspectiveLogEntry['outcome']>('normal_clean');
  const [sourceInput, setSourceInput] = useState<ProspectiveLogEntry['verificationSource']>('dof_malaysia');
  const [notesInput, setNotesInput] = useState<string>('');

  const refreshLogs = () => {
    setLogs(getProspectivePredictionLogs());
  };

  useEffect(() => {
    refreshLogs();
  }, []);

  const metrics = computeProspectiveReliabilityMetrics(logs);

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntryId) return;
    verifyPredictionOutcome(selectedEntryId, outcomeInput, sourceInput, notesInput);
    setSelectedEntryId(null);
    setNotesInput('');
    refreshLogs();
  };

  const handleExportCsv = () => {
    if (logs.length === 0) return;
    const headers = [
      'ID',
      'Prediction_Date',
      'Area_ID',
      'Area_Name',
      'Predicted_Risk_Score',
      'Predicted_Risk_Level',
      'Outcome_Status',
      'Verification_Source',
      'Verification_Notes',
      'Logged_At_ISO',
      'Verified_At_ISO',
    ];
    const rows = logs.map((l) => [
      l.id,
      l.predictionDate,
      l.areaId,
      `"${l.areaName.replace(/"/g, '""')}"`,
      l.predictedRiskScore,
      l.predictedRiskLevel,
      l.outcome,
      l.verificationSource ?? '',
      `"${(l.verificationNotes || '').replace(/"/g, '""')}"`,
      l.loggedAt,
      l.verifiedAt ?? '',
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `johor_hab_prospective_verification_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getLevelBadge = (level: RiskLevel) => {
    switch (level) {
      case 'high_risk':
        return 'bg-rose-950 text-rose-300 border-rose-800';
      case 'warning':
        return 'bg-amber-950 text-amber-300 border-amber-800';
      case 'watch':
        return 'bg-yellow-950 text-yellow-300 border-yellow-800';
      default:
        return 'bg-emerald-950 text-emerald-300 border-emerald-800';
    }
  };

  return (
    <div className="space-y-5 text-slate-200">
      {/* Overview Explanation Banner */}
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5 shadow-md">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-cyan-400" />
          <h3 className="font-bold text-sm text-white">
            {isMalay
              ? 'Penjejak Ketulenan Prospektif (Prospective Ground-Truth Tracker)'
              : 'Prospective Ground-Truth Verification Tracker'}
          </h3>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          {isMalay
            ? 'Setiap ramalan harian direkodkan secara automatik dan dibandingkan dengan laporan lapangan sebenar (Jabatan Perikanan Malaysia DOF, SFA Singapura, atau laporan penternak). Ini membina kadar Ketepatan (Precision) dan Kadar Amaran Palsu (False Alarm Rate) secara telus dari masa ke masa tanpa berat sebelah atau overfit.'
            : 'Every daily prediction is automatically snapshotted and matched against real field outcomes (DOF Malaysia notices, Singapore SFA alerts, or farm observations). This builds true prospective Precision and False Alarm Rate statistics over time without retrospective overfitting.'}
        </p>
      </div>

      {/* Confusion Matrix Scorecards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
            {isMalay ? 'Jumlah Ramalan Direkod' : 'Predictions Logged'}
          </div>
          <div className="text-2xl font-black font-mono text-white mt-0.5">{metrics.totalLogged}</div>
          <div className="text-[10px] text-slate-500 font-mono mt-0.5">
            {metrics.totalVerified} {isMalay ? 'disahkan' : 'verified'} • {metrics.pendingCount} {isMalay ? 'menunggu' : 'pending'}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-900/50">
          <div className="text-[10px] uppercase font-bold tracking-wider text-emerald-400">
            {isMalay ? 'Ketepatan Ramalan (Hits)' : 'True Positives (Hits)'}
          </div>
          <div className="text-2xl font-black font-mono text-emerald-300 mt-0.5">{metrics.truePositives}</div>
          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
            Precision: <strong className="text-emerald-400">{metrics.precisionPct != null ? `${metrics.precisionPct}%` : 'N/A'}</strong>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-900/50">
          <div className="text-[10px] uppercase font-bold tracking-wider text-amber-400">
            {isMalay ? 'Amaran Palsu (False Alarms)' : 'False Alarms (FP)'}
          </div>
          <div className="text-2xl font-black font-mono text-amber-300 mt-0.5">{metrics.falsePositives}</div>
          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
            FAR: <strong className="text-amber-400">{metrics.falseAlarmRatePct != null ? `${metrics.falseAlarmRatePct}%` : 'N/A'}</strong>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950 border border-rose-900/50">
          <div className="text-[10px] uppercase font-bold tracking-wider text-rose-400">
            {isMalay ? 'Ledakan Terlepas (Misses)' : 'Missed Events (FN)'}
          </div>
          <div className="text-2xl font-black font-mono text-rose-300 mt-0.5">{metrics.falseNegatives}</div>
          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
            Recall: <strong className="text-rose-400">{metrics.recallPct != null ? `${metrics.recallPct}%` : 'N/A'}</strong>
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-bold text-slate-300">
          {isMalay ? 'Senarai Ramalan Harian & Padanan Lapangan' : 'Daily Prediction Snapshots & Field Verification'}
        </span>
        <button
          onClick={handleExportCsv}
          disabled={logs.length === 0}
          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-cyan-400" />
          <span>{isMalay ? 'Eksport Dataset Pengesahan (.CSV)' : 'Export Verification Data (.CSV)'}</span>
        </button>
      </div>

      {/* Verification Modal / Form if an entry is selected */}
      {selectedEntryId && (
        <form onSubmit={handleVerify} className="p-4 rounded-xl bg-slate-950 border border-cyan-600/70 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-cyan-300 uppercase">
              {isMalay ? 'Sahkan Keputusan Sebenar untuk Ramalan:' : 'Verify Real Field Outcome for:'} {logs.find((l) => l.id === selectedEntryId)?.predictionDate} (
              {logs.find((l) => l.id === selectedEntryId)?.areaName})
            </span>
            <button
              type="button"
              onClick={() => setSelectedEntryId(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-400 font-semibold mb-1">
                {isMalay ? 'Keadaan Sebenar di Laut:' : 'Actual Observed Condition in the Water:'}
              </label>
              <select
                value={outcomeInput}
                onChange={(e) => setOutcomeInput(e.target.value as ProspectiveLogEntry['outcome'])}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
              >
                <option value="normal_clean">🟢 {isMalay ? 'Air Bersih / Tiada Ledakan (Normal / Clean)' : 'Clean Water / No Bloom'}</option>
                <option value="bloom_confirmed">🔴 {isMalay ? 'Ledakan Alga / Ikan Mati Disahkan (Bloom Confirmed)' : 'Bloom Confirmed / Fish Mortality'}</option>
                <option value="missed_event">⚠️ {isMalay ? 'Ledakan Berlaku tetapi Model Meramal Normal (Missed Event)' : 'Bloom Occurred but Model Missed It'}</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-400 font-semibold mb-1">
                {isMalay ? 'Sumber Pengesahan:' : 'Verification Source:'}
              </label>
              <select
                value={sourceInput}
                onChange={(e) => setSourceInput(e.target.value as ProspectiveLogEntry['verificationSource'])}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
              >
                <option value="dof_malaysia">Jabatan Perikanan Malaysia (DOF Notice / Lab)</option>
                <option value="sfa_singapore">Singapore Food Agency (SFA Bulletin)</option>
                <option value="farmer_report">Laporan Penternak Sangkar / Nelayan (Farm Observation)</option>
                <option value="satellite_manual">Manual High-Resolution Satellite (Sentinel-2 10m Inspection)</option>
                <option value="unverified">Pemerhatian Visual Lapangan (General Visual)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 font-semibold mb-1 text-xs">
              {isMalay ? 'Catatan Tambahan (cth. No. Notis DOF, spesies, atau nilai DO):' : 'Verification Notes (e.g., DOF Notice #, species, or DO level):'}
            </label>
            <input
              type="text"
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="e.g. DOF Melaka kupang advisory #4 or normal routine cage inspection"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs font-mono"
            />
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-xs cursor-pointer shadow-md"
          >
            {isMalay ? 'Simpan Pengesahan Lapangan' : 'Save Field Verification'}
          </button>
        </form>
      )}

      {/* Prediction Logs Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-lg">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {isMalay
              ? 'Tiada ramalan harian direkodkan lagi. Buka papan pemuka untuk merekodkan ramalan harian secara automatik.'
              : 'No daily predictions logged yet. Opening any monitoring area will automatically record today’s snapshot.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 border-b border-slate-800 text-slate-400 font-semibold text-[11px]">
                  <th className="p-3">Prediction Date</th>
                  <th className="p-3">Area</th>
                  <th className="p-3">Model Prediction</th>
                  <th className="p-3">Telemetry</th>
                  <th className="p-3">Field Ground-Truth</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                {logs.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-900/50">
                    <td className="p-3 font-bold text-white">{item.predictionDate}</td>
                    <td className="p-3 text-slate-300 font-sans">{item.areaName}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getLevelBadge(item.predictedRiskLevel)}`}>
                        {item.predictedRiskScore}/100 ({item.predictedRiskLevel})
                      </span>
                    </td>
                    <td className="p-3 text-slate-400 text-[10px]">
                      Chl-a: {item.chlaMedian ?? '--'} • SST: {item.sstMedian ?? '--'}°C • Wind: {item.windSpeed ?? '--'} m/s
                    </td>
                    <td className="p-3 font-sans">
                      {item.outcome === 'bloom_confirmed' && (
                        <span className="inline-flex items-center gap-1 text-rose-400 font-bold text-[10px]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Bloom Confirmed ({item.verificationSource})</span>
                        </span>
                      )}
                      {item.outcome === 'normal_clean' && (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold text-[10px]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Remained Clean ({item.verificationSource})</span>
                        </span>
                      )}
                      {item.outcome === 'missed_event' && (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-bold text-[10px]">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Missed Event ({item.verificationSource})</span>
                        </span>
                      )}
                      {item.outcome === 'pending' && (
                        <span className="inline-flex items-center gap-1 text-slate-500 text-[10px]">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Pending Field Outcome</span>
                        </span>
                      )}
                      {item.verificationNotes && (
                        <div className="text-[10px] text-slate-400 italic mt-0.5">{item.verificationNotes}</div>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <button
                          onClick={() => {
                            setSelectedEntryId(item.id);
                            setOutcomeInput(item.outcome !== 'pending' ? item.outcome : 'normal_clean');
                            setSourceInput(item.verificationSource || 'dof_malaysia');
                            setNotesInput(item.verificationNotes || '');
                          }}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-[10px] font-sans font-semibold cursor-pointer"
                        >
                          {item.outcome === 'pending' ? (isMalay ? 'Sahkan' : 'Verify') : (isMalay ? 'Kemas Kini' : 'Edit')}
                        </button>
                        <button
                          onClick={() => {
                            deletePredictionLog(item.id);
                            refreshLogs();
                          }}
                          className="p-1 rounded bg-slate-900 hover:bg-rose-950 text-slate-500 hover:text-rose-400 cursor-pointer"
                          title="Delete snapshot"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
