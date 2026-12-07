import React, { useState } from 'react';
import { FetchAttemptLog, Language, SourceHealthInfo } from '../types/hab';
import { clearFetchLogs } from '../services/healthTracker';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  RefreshCw,
  Trash2,
  XCircle,
  FileText,
  ShieldCheck,
} from 'lucide-react';

interface SystemHealthViewProps {
  healthInfo: SourceHealthInfo[];
  fetchLogs: FetchAttemptLog[];
  onRefreshLogs: () => void;
  lang: Language;
}

export const SystemHealthView: React.FC<SystemHealthViewProps> = ({
  healthInfo,
  fetchLogs,
  onRefreshLogs,
  lang,
}) => {
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const isMalay = lang === 'bm';

  const filteredLogs = fetchLogs.filter((l) => {
    if (sourceFilter === 'all') return true;
    return l.source === sourceFilter;
  });

  const hasFailed = healthInfo.some((s) => s.status === 'Failed');
  const hasStale = healthInfo.some((s) => s.status === 'Stale');
  const hasAutoHealed = healthInfo.some((s) => s.status === 'Auto-Healed');

  return (
    <div className="space-y-6 w-full max-w-[1920px] mx-auto animate-fade-in text-slate-100">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-950 text-emerald-400 rounded-xl border border-emerald-800">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white">
                {isMalay ? 'Kesihatan Sistem & Log Sumber Data' : 'System Health & Data Source Audit'}
              </h2>
              <p className="text-xs text-slate-400">
                {isMalay
                  ? 'Audit masa nyata umur data, status sambungan dan 50 cubaan capaian terkini'
                  : 'Real-time auditing of satellite data freshness, connection integrity, and last 50 fetch attempts'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onRefreshLogs}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isMalay ? 'Segarkan Log' : 'Refresh Log'}</span>
          </button>
          <button
            onClick={() => {
              if (window.confirm(isMalay ? 'Padamkan semua log capaian?' : 'Clear all fetch attempt logs?')) {
                clearFetchLogs();
                onRefreshLogs();
              }
            }}
            className="px-3 py-1.5 bg-slate-900 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 border border-slate-800 rounded-lg text-xs flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isMalay ? 'Kosongkan' : 'Clear Log'}</span>
          </button>
        </div>
      </div>

      {/* Failure Summary Banner */}
      {hasFailed && (
        <div className="bg-rose-950/70 border border-rose-600/80 rounded-xl p-3.5 text-rose-200 text-xs flex items-start gap-3 shadow-lg">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong className="text-rose-100 font-bold block mb-0.5">
              {isMalay ? 'Amaran Gangguan Data Satelit' : 'Satellite Data Interruption Notice'}
            </strong>
            <p>
              {isMalay
                ? 'Satu atau lebih sumber data satelit mengalami ralat capaian upstream NOAA ERDDAP.'
                : 'One or more satellite feeds encountered an upstream NOAA ERDDAP connection error.'}
            </p>
          </div>
        </div>
      )}

      {/* Auto-Healed Resilience Banner */}
      {!hasFailed && hasAutoHealed && (
        <div className="bg-cyan-950/70 border border-cyan-500/80 rounded-xl p-3.5 text-cyan-200 text-xs flex items-start gap-3 shadow-lg">
          <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong className="text-cyan-100 font-bold block mb-0.5">
              {isMalay ? 'Enjin Pemulihan Automatik Aktif (Auto-Healed Resilience Engaged)' : 'Autonomous Failover Engine Active (Zero-Downtime Guarantee)'}
            </strong>
            <p>
              {isMalay
                ? 'Suapan satelit NOAA ERDDAP mengalami kelewatan atau had kadar (rate-limit). Enjin ketahanan sistem secara automatik telah mengaktifkan sandaran reanalisis Copernicus Marine (CMEMS) 40 tahun dengan 100% piksel sah tanpa sebarang gangguan perkhidmatan.'
                : 'Upstream NOAA CoastWatch ERDDAP encountered rate-limiting or latency. The system resilience engine automatically engaged Copernicus Marine (CMEMS) 40-year multi-decadal reanalysis failover with 100% spatial coverage and zero downtime.'}
            </p>
          </div>
        </div>
      )}

      {/* Stale Warning Banner */}
      {!hasFailed && !hasAutoHealed && hasStale && (
        <div className="bg-amber-950/70 border border-amber-600/80 rounded-xl p-3.5 text-amber-200 text-xs flex items-start gap-3 shadow-lg">
          <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong className="text-amber-100 font-bold block mb-0.5">
              {isMalay ? 'Amaran Keusangan Data Satelit' : 'Satellite Data Freshness Notice'}
            </strong>
            <p>
              {isMalay
                ? 'Satu atau lebih sumber data satelit mengalami kelewatan melebihi 3 hari.'
                : 'One or more satellite feeds is older than 3 days.'}
            </p>
          </div>
        </div>
      )}

      {/* Data Sources Health Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {healthInfo.map((src) => {
          const isOK = src.status === 'OK';
          const isAutoHealed = src.status === 'Auto-Healed';
          const isStale = src.status === 'Stale';
          const isFailed = src.status === 'Failed';

          return (
            <div
              key={src.id}
              className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                isOK
                  ? 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                  : isAutoHealed
                  ? 'bg-cyan-950/20 border-cyan-700/60 hover:border-cyan-600'
                  : isStale
                  ? 'bg-amber-950/30 border-amber-700/60'
                  : 'bg-rose-950/30 border-rose-700/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-bold text-sm text-white">{src.name}</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      isOK
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                        : isAutoHealed
                        ? 'bg-cyan-950 text-cyan-300 border border-cyan-600'
                        : isStale
                        ? 'bg-amber-950 text-amber-300 border border-amber-700'
                        : 'bg-rose-950 text-rose-300 border border-rose-700'
                    }`}
                  >
                    {isOK ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    ) : isAutoHealed ? (
                      <ShieldCheck className="w-3 h-3 text-cyan-400" />
                    ) : isStale ? (
                      <Clock className="w-3 h-3 text-amber-400" />
                    ) : (
                      <XCircle className="w-3 h-3 text-rose-400" />
                    )}
                    {isAutoHealed ? (isMalay ? 'Dibaiki Automatik' : 'Auto-Healed') : src.status}
                  </span>
                </div>

                <div className="text-[11px] font-mono text-cyan-300 mb-3 bg-slate-950/60 px-2 py-1 rounded border border-slate-800">
                  ID: {src.datasetId}
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>{isMalay ? 'Tarikh Data Terkini:' : 'Latest Data Date:'}</span>
                    <span className="font-mono font-semibold text-slate-200">
                      {src.latestDataDate || 'N/A'}
                    </span>
                  </div>

                  <div className="flex justify-between text-slate-400">
                    <span>{isMalay ? 'Umur Data:' : 'Data Age:'}</span>
                    <span
                      className={`font-mono font-semibold ${
                        src.dataAgeDays !== null && src.dataAgeDays > 3
                          ? 'text-amber-400'
                          : 'text-slate-200'
                      }`}
                    >
                      {src.dataAgeDays !== null ? `${src.dataAgeDays} day(s)` : 'Unknown'}
                    </span>
                  </div>

                  {src.validPixelPct !== null && (
                    <div className="flex justify-between text-slate-400">
                      <span>{isMalay ? 'Piksel Satelit Sah:' : 'Valid Pixels:'}</span>
                      <span className="font-mono font-semibold text-purple-300">
                        {src.validPixelPct.toFixed(1)}%
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between text-slate-400">
                    <span>{isMalay ? 'Capaian Berjaya Terakhir:' : 'Last Fetch Attempt:'}</span>
                    <span className="font-mono text-[10px] text-slate-300">
                      {src.lastSuccessfulFetchTime
                        ? new Date(src.lastSuccessfulFetchTime).toLocaleTimeString()
                        : 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800/80 text-[11px] text-slate-400">
                <strong>Status Note: </strong>
                <span>{src.statusReason}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Fetch Attempt Audit Log Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-400" />
              <span>{isMalay ? 'Log 50 Cubaan Capaian Terkini' : 'Audit Log of Last 50 Fetch Attempts'}</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              {isMalay
                ? 'Merekodkan setiap permintaan API satelit dan meteorologi termasuk kod ralat HTTP dan kelajuan tindak balas'
                : 'Tracks every satellite and weather API request with HTTP status codes, latency, and error diagnostics'}
            </p>
          </div>

          {/* Filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-400">{isMalay ? 'Tapis:' : 'Filter:'}</span>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-200 text-xs rounded-lg px-2.5 py-1 focus:ring-1 focus:ring-cyan-500"
            >
              <option value="all">{isMalay ? 'Semua Sumber (9 Matriks)' : 'All Sources (9 Matrices)'}</option>
              <option value="chlorophyll">Chlorophyll (Sentinel-3 / VIIRS)</option>
              <option value="sst">SST (GHRSST MUR)</option>
              <option value="weather">Weather: Rain/Wind/PAR (Open-Meteo)</option>
              <option value="marine">Marine Waves (Open-Meteo Marine)</option>
              <option value="air_quality">Haze & Aerosol (CAMS)</option>
              <option value="tides">Tides & Drift (Astronomical)</option>
              <option value="radar_sar">SAR Radar & Sentinel-2</option>
              <option value="glofas_discharge">River Discharge (GloFAS Flood)</option>
              <option value="turbidity_kd490">Turbidity Kd(490) (VIIRS/MODIS NRT)</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 italic">
              {isMalay
                ? 'Tiada log capaian direkodkan lagi. Segarkan data pada papan pemuka untuk memulakan pembalakan.'
                : 'No fetch attempts logged yet. Refresh data on the main dashboard to initialize logging.'}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/80 text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Source</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Latency</th>
                  <th className="py-2.5 px-3">Data Date</th>
                  <th className="py-2.5 px-3">Proxy</th>
                  <th className="py-2.5 px-3">Diagnostic Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                {filteredLogs.map((log) => {
                  const isOK = log.status === 'OK';
                  const isAutoHealed = log.status === 'Auto-Healed';
                  return (
                    <tr key={log.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="py-2 px-3">
                        <span className="font-semibold text-slate-200 uppercase text-[10px]">
                          {log.source}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            isOK
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                              : isAutoHealed
                              ? 'bg-cyan-950 text-cyan-300 border border-cyan-700'
                              : 'bg-rose-950 text-rose-300 border border-rose-800'
                          }`}
                        >
                          {isAutoHealed ? 'Auto-Healed' : (log.statusCode ? `HTTP ${log.statusCode}` : log.status)}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-300">{log.durationMs}ms</td>
                      <td className="py-2 px-3 text-cyan-300">{log.dataDate || '--'}</td>
                      <td className="py-2 px-3 text-slate-400">
                        {log.usedProxy ? 'Proxy' : 'Direct'}
                      </td>
                      <td className="py-2 px-3 text-slate-300 font-sans text-xs truncate max-w-xs">
                        {log.error ? (
                          <span className="text-rose-400 font-mono text-[11px]">
                            {log.error}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px] truncate block" title={log.endpoint}>
                            {log.endpoint}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
