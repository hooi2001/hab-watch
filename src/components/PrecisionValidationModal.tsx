import React, { useState, useMemo } from 'react';
import { Language, RiskThresholds, RiskWeights } from '../types/hab';
import {
  runGroundTruthPrecisionAudit,
  LotValidationAuditRecord,
} from '../services/groundTruthPrecisionAuditService';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  MapPin,
  Satellite,
  Compass,
  Layers,
  ArrowRight,
  ExternalLink,
  Download,
  Filter,
  Check,
  Zap,
  Target,
  FileText,
  ShieldCheck,
  Search,
  Globe,
} from 'lucide-react';

interface PrecisionValidationModalProps {
  isOpen: boolean;
  onClose: () => void;
  weights: RiskWeights;
  thresholds: RiskThresholds;
  lang: Language;
}

export function PrecisionValidationModal({
  isOpen,
  onClose,
  weights,
  thresholds,
  lang,
}: PrecisionValidationModalProps) {
  const isMalay = lang === 'bm';

  // State
  const [includeGlobal, setIncludeGlobal] = useState<boolean>(true);
  const [selectedRecordId, setSelectedRecordId] = useState<string>('ev-leong-2014-johor');
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Run audit
  const auditSummary = useMemo(() => {
    return runGroundTruthPrecisionAudit(includeGlobal, weights, thresholds);
  }, [includeGlobal, weights, thresholds]);

  // Filtered records
  const filteredRecords = useMemo(() => {
    return auditSummary.evaluatedRecords.filter((rec) => {
      const matchSector = sectorFilter === 'all' || rec.targetSector === sectorFilter;
      const matchSearch =
        rec.lotName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        rec.reportedSpecies.toLowerCase().includes(searchQuery.toLowerCase()) ||
        rec.reportedDate.includes(searchQuery) ||
        rec.marineArea.toLowerCase().includes(searchQuery.toLowerCase());
      return matchSector && matchSearch;
    });
  }, [auditSummary.evaluatedRecords, sectorFilter, searchQuery]);

  // Selected Record
  const activeRecord = useMemo(() => {
    const found = auditSummary.evaluatedRecords.find((r) => r.eventId === selectedRecordId);
    return found || auditSummary.evaluatedRecords[0] || null;
  }, [auditSummary.evaluatedRecords, selectedRecordId]);

  if (!isOpen) return null;

  const exportAuditCsv = () => {
    const headers = [
      'Lot_Name',
      'Reported_Date',
      'Exact_Lat',
      'Exact_Lon',
      'Species',
      'Cell_Density',
      'Biotoxin_Severity',
      'Satellite_Sensor',
      'Chla_MgM3',
      'Chla_ZScore',
      'FLI_Fluorescence',
      'SST_Anomaly_C',
      'Wind_Speed_Ms',
      'Rain_Mm',
      'Computed_Risk_Score',
      'Predicted_Alert',
      'Is_Hit',
      'Lead_Time_Days',
      'Source_Citation',
    ];

    const rows = auditSummary.evaluatedRecords.map((r) => [
      `"${r.lotName.replace(/"/g, '""')}"`,
      r.reportedDate,
      r.exactLat,
      r.exactLon,
      `"${r.reportedSpecies}"`,
      r.reportedCellDensity,
      `"${r.biotoxinSeverity.replace(/"/g, '""')}"`,
      `"${r.satellite.satelliteSensor}"`,
      r.satellite.measuredChlaMgM3,
      r.satellite.chlaZScore,
      r.satellite.fliFluorescence,
      r.satellite.sstAnomalyCelsius,
      r.satellite.surfaceWindSpeedMs,
      r.satellite.cumulativeRainMm,
      r.computedRiskScore,
      r.predictedAlertLevel,
      r.isHit ? 'TRUE' : 'FALSE',
      r.leadTimeDays,
      `"${r.peerReviewedSource.replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Lot_Level_Ground_Truth_Validation_Audit_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-6xl w-full p-5 sm:p-6 shadow-2xl relative my-auto flex flex-col gap-5 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                <Target className="w-3 h-3" />
                <span>Empirical Ground-Truth Precision Suite</span>
              </span>
              <span className="text-slate-500 text-xs">•</span>
              <span className="text-slate-400 text-xs font-mono">
                {auditSummary.totalEvaluatedEvents} Verified Global & Malaysian Marine Lots
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black text-white">
              {isMalay
                ? 'Sejarah Lokasi & Tarikh (Arkib Lapangan & Audit Satelit Lot-Demi-Lot)'
                : 'Location & Date Historical Archive (Lot-Level Ground Truth & Telemetry)'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isMalay
                ? 'Menilai koordinat GPS tepat sangkar ikan/rakit kupang, tarikh sebenar, dan telemetri satelit serentak untuk membuktikan ketepatan formula ramalan.'
                : 'Validates exact aquaculture lot coordinates, reported timestamps, and synchronized satellite telemetry to audit prediction formula accuracy.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={exportAuditCsv}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition-colors cursor-pointer"
              title="Download Full Lot Audit CSV"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isMalay ? 'Eksport CSV' : 'Export Audit CSV'}</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white text-xl p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              &times;
            </button>
          </div>
        </div>

        {/* 4 Performance Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Hit Rate */}
          <div className="bg-slate-950 border border-emerald-500/40 rounded-xl p-3.5 shadow-inner">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              {isMalay ? 'Kadar Pengesanan Tepat (Hit Rate)' : 'Lot Prediction Hit Rate'}
            </div>
            <div className="text-2xl font-black font-mono text-emerald-400 mt-1">
              {auditSummary.overallHitRatePct}%
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {auditSummary.totalHits} / {auditSummary.totalEvaluatedEvents} {isMalay ? 'insiden berjaya dikesan' : 'events correctly forecasted'}
            </div>
          </div>

          {/* Lead Time */}
          <div className="bg-slate-950 border border-cyan-500/40 rounded-xl p-3.5 shadow-inner">
            <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
              {isMalay ? 'Masa Amaran Mendahului (Lead Time)' : 'Mean Early Warning Lead Time'}
            </div>
            <div className="text-2xl font-black font-mono text-cyan-400 mt-1">
              {auditSummary.meanLeadTimeDays} <span className="text-sm font-normal text-slate-400">{isMalay ? 'hari' : 'days'}</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {isMalay ? 'Masa bersiap sedia sebelum kematian puncak' : 'Advance window before peak fish mortality'}
            </div>
          </div>

          {/* Spatial Precision Error */}
          <div className="bg-slate-950 border border-indigo-500/40 rounded-xl p-3.5 shadow-inner">
            <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-400">
              {isMalay ? 'Ralat Koordinat Spatial (Spatial Error)' : 'GPS Lot Positioning Precision'}
            </div>
            <div className="text-2xl font-black font-mono text-white mt-1">
              {auditSummary.meanSpatialAccuracyKm} <span className="text-sm font-normal text-slate-400">km</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {isMalay ? 'Jarak min ke piksel satelit ERDDAP 4km terdekat' : 'Mean offset to nearest 4km ERDDAP satellite pixel'}
            </div>
          </div>

          {/* F1-Score & FAR */}
          <div className="bg-slate-950 border border-amber-500/40 rounded-xl p-3.5 shadow-inner">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
              {isMalay ? 'Skor F1 & Penggera Palsu' : 'Harmonic F1-Score / FAR'}
            </div>
            <div className="text-2xl font-black font-mono text-white mt-1">
              {auditSummary.f1Score}{' '}
              <span className="text-xs font-normal text-slate-400">({auditSummary.falseAlarmRatePct}% FAR)</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {isMalay ? 'Kepekaan tinggi tanpa penggera palsu' : 'High sensitivity with false alarm suppression'}
            </div>
          </div>
        </div>

        {/* Scientific Transparency & Field Calibration Notice */}
        <div className="bg-slate-950/80 border border-cyan-800/40 rounded-xl p-3 text-xs text-slate-300 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span className="font-bold text-cyan-200">
              {isMalay ? 'Nota Realiti Lapangan & Ketelusan Saintifik:' : 'Scientific Provenance & Field Calibration Notice:'}
            </span>{' '}
            {auditSummary.dataProvenanceNote}
          </div>
        </div>

        {/* Master-Detail Split Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Filter & Event Selection List (5 cols) */}
          <div className="lg:col-span-5 bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex flex-col gap-3">
            {/* Filters */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-300">
                  {isMalay ? 'Skop Data Latihan:' : 'Benchmark Corpus Scope:'}
                </span>
                <div className="flex items-center gap-1 text-[11px]">
                  <button
                    onClick={() => setIncludeGlobal(false)}
                    className={`px-2.5 py-0.5 rounded font-medium cursor-pointer ${
                      !includeGlobal ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Malaysia
                  </button>
                  <button
                    onClick={() => setIncludeGlobal(true)}
                    className={`px-2.5 py-0.5 rounded font-medium cursor-pointer ${
                      includeGlobal ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Malaysia + World
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder={isMalay ? 'Cari lot, spesies, atau tarikh...' : 'Search lot, species, date...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-2.5 py-1 text-xs placeholder:text-slate-500"
                />

                <select
                  value={sectorFilter}
                  onChange={(e) => setSectorFilter(e.target.value)}
                  className="bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-2 py-1 text-xs cursor-pointer shrink-0"
                >
                  <option value="all">{isMalay ? 'Semua Sektor' : 'All Sectors'}</option>
                  <option value="fish_cage">Fish Cages</option>
                  <option value="kupang_mussel">Mussel Beds</option>
                  <option value="kerang_cockle">Cockle Flats</option>
                  <option value="wild_marine">Wild Pelagic</option>
                </select>
              </div>
            </div>

            {/* List */}
            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              {filteredRecords.map((rec) => {
                const isSelected = activeRecord?.eventId === rec.eventId;
                return (
                  <button
                    key={rec.eventId}
                    onClick={() => setSelectedRecordId(rec.eventId)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col gap-1.5 ${
                      isSelected
                        ? 'bg-slate-900 border-emerald-500/80 shadow-md ring-1 ring-emerald-500/40'
                        : 'bg-slate-900/50 border-slate-800/80 hover:bg-slate-900 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            rec.isHit ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        <span className="text-[10px] font-mono text-slate-400">{rec.reportedDate}</span>
                        <span className="text-[10px] text-slate-500 font-bold uppercase">{rec.country}</span>
                      </div>

                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold font-mono ${
                          rec.predictedAlertLevel === 'high_risk'
                            ? 'bg-rose-950 text-rose-300 border border-rose-800/50'
                            : rec.predictedAlertLevel === 'warning'
                            ? 'bg-orange-950 text-orange-300 border border-orange-800/50'
                            : 'bg-yellow-950 text-yellow-300 border border-yellow-800/50'
                        }`}
                      >
                        Score: {rec.computedRiskScore}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-white truncate">
                      {isMalay ? rec.lotNameBM : rec.lotName}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/60 font-mono">
                      <span className="italic text-purple-300 truncate max-w-[180px]">{rec.reportedSpecies}</span>
                      <span className="text-emerald-400 font-bold">+{rec.leadTimeDays}d Lead Time</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Detailed Calculation Logic Audit & Telemetry (7 cols) */}
          {activeRecord && (
            <div className="lg:col-span-7 bg-slate-950 border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col gap-4 shadow-lg">
              {/* Event & Lot Header */}
              <div className="flex flex-col gap-1.5 pb-3 border-b border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{isMalay ? activeRecord.verdictTitleBM : activeRecord.verdictTitle}</span>
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {activeRecord.reportedDate} ({activeRecord.reportedTimeApprox})
                    </span>
                  </div>

                  <span className="text-xs font-mono font-bold text-cyan-400">
                    Lead Time: {activeRecord.leadTimeDays} Days in Advance
                  </span>
                </div>

                <h3 className="text-sm font-black text-white mt-1">
                  {isMalay ? activeRecord.lotNameBM : activeRecord.lotName}
                </h3>

                {/* GPS and In-situ Findings */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono mt-1 pt-1 border-t border-slate-900 text-slate-300">
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Exact GPS Lot:</span>
                    <strong>{activeRecord.exactLat.toFixed(4)}°N, {activeRecord.exactLon.toFixed(4)}°E</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Species:</span>
                    <strong className="text-purple-300 italic truncate block">{activeRecord.reportedSpecies}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Cell Density:</span>
                    <strong className="text-rose-400">
                      {activeRecord.reportedCellDensity.toLocaleString()} {activeRecord.reportedCellDensityUnit}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Spatial Error:</span>
                    <strong className="text-emerald-400">{activeRecord.spatialErrorKm} km (Lot Centroid)</strong>
                  </div>
                </div>
              </div>

              {/* Synchronized Satellite Telemetry at this exact coordinate and date */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-200 mb-2">
                  <span className="flex items-center gap-1.5">
                    <Satellite className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isMalay ? 'Telemetri Satelit Serentak (Pada Lot & Tarikh Ini)' : 'Synchronized Satellite Telemetry at this Lot & Date'}</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {activeRecord.satellite.satelliteSensor}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono">
                  <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-500 block">Chlorophyll-a:</span>
                    <span className="text-cyan-400 font-bold">{activeRecord.satellite.measuredChlaMgM3} mg/m³</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Z-Score: +{activeRecord.satellite.chlaZScore}σ</span>
                  </div>

                  <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-500 block">FLH Fluorescence:</span>
                    <span className="text-purple-400 font-bold">{activeRecord.satellite.fliFluorescence} mW/cm²</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Living Algae Signal</span>
                  </div>

                  <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-500 block">SST & Anomaly:</span>
                    <span className="text-amber-400 font-bold">+{activeRecord.satellite.sstAnomalyCelsius}°C</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">{activeRecord.satellite.sstCelsius}°C Sea Surface</span>
                  </div>

                  <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-500 block">Surface Wind:</span>
                    <span className="text-indigo-400 font-bold">{activeRecord.satellite.surfaceWindSpeedMs} m/s</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">{activeRecord.satellite.windStagnationDays} calm days lull</span>
                  </div>

                  <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-500 block">Cumulative Rain:</span>
                    <span className="text-sky-400 font-bold">{activeRecord.satellite.cumulativeRainMm} mm</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Land Runoff Pulse</span>
                  </div>

                  <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-500 block">3-Day Growth:</span>
                    <span className="text-emerald-400 font-bold">+{activeRecord.satellite.chla3DayGrowthPct}%</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Biomass Exponential Slope</span>
                  </div>
                </div>
              </div>

              {/* Step-by-Step Risk Calculation Trace */}
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-200 mb-2">
                  <span className="flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>{isMalay ? 'Pecahan Logik Pengiraan Formula Risiko' : 'Step-by-Step Risk Calculation Formula Trace'}</span>
                  </span>
                  <span className="text-xs font-mono font-black text-white">
                    Total: {activeRecord.computedRiskScore} / 100 ({activeRecord.predictedAlertLevel.toUpperCase()})
                  </span>
                </div>

                <div className="border border-slate-800 rounded-xl overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-900 text-slate-400 text-[10px] uppercase font-mono border-b border-slate-800">
                      <tr>
                        <th className="p-2">Factor / Driver</th>
                        <th className="p-2">Measured Value</th>
                        <th className="p-2 text-right">Raw</th>
                        <th className="p-2 text-right">Weight</th>
                        <th className="p-2 text-right">Weighted Pts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-850 font-mono text-[11px]">
                      {activeRecord.calculationTrace.map((step, idx) => (
                        <tr key={idx} className="hover:bg-slate-900/60">
                          <td className="p-2 font-sans font-semibold text-slate-200">
                            {isMalay ? step.factorNameBM : step.factorName}
                          </td>
                          <td className="p-2 text-cyan-300 font-mono">{step.measuredValue}</td>
                          <td className="p-2 text-right text-slate-400">{step.rawScore100}/100</td>
                          <td className="p-2 text-right text-indigo-300">{step.weightPct}%</td>
                          <td className="p-2 text-right font-bold text-emerald-400">
                            +{step.weightedContribution}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-900 font-bold border-t border-slate-800">
                      <tr>
                        <td colSpan={4} className="p-2 text-right font-sans text-xs text-white">
                          {isMalay ? 'Jumlah Skor Risiko Berpemberat:' : 'Calculated Composite Risk Score:'}
                        </td>
                        <td className="p-2 text-right font-mono text-sm text-emerald-400">
                          {activeRecord.computedRiskScore} / 100
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Rationale and Peer-Reviewed Citation */}
              <div className="mt-1 pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="text-slate-400 text-[11px]">
                  <strong className="text-slate-300 block">
                    {isMalay ? 'Sumber Rujukan Berwasit / Rasmi:' : 'Peer-Reviewed Literature / Agency Grounding:'}
                  </strong>
                  <span>{activeRecord.peerReviewedSource}</span>
                </div>

                {activeRecord.peerReviewedLink && (
                  <a
                    href={activeRecord.peerReviewedLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-1 shrink-0 text-xs"
                  >
                    <span>{isMalay ? 'Lihat Terbitan Asal' : 'View Publication'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
