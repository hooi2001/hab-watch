import React, { useMemo, useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  Line,
  Bar,
} from 'recharts';
import {
  AreaConfig,
  DailyIndicator,
  Language,
  RiskThresholds,
  RiskWeights,
  ValidationEvent,
} from '../types/hab';
import { runBacktest, normalizeAreaId } from '../services/backtestEngine';
import { GLOBAL_BENCHMARK_CORPUS } from '../data/globalBenchmarkCorpus';
import { PrecisionValidationModal } from './PrecisionValidationModal';
import {
  loadHistoricalHindcastIndicators,
  recomputeCachedHindcastIndicators,
  ScoredHindcastIndicator,
} from '../services/historicalHindcastLoader';
import {
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  BellRing,
  HelpCircle,
  FileSpreadsheet,
  Calendar,
  Layers,
  ArrowRight,
  Globe,
  Flag,
  Target,
} from 'lucide-react';

interface BacktestViewProps {
  events: ValidationEvent[];
  indicators: DailyIndicator[];
  areas: AreaConfig[];
  weights: RiskWeights;
  thresholds: RiskThresholds;
  lang: Language;
  onNavigateToEvents?: () => void;
  onNavigateToTuning?: () => void;
}

const renderDominantSignature = (sig: string | null | undefined, isMalay: boolean) => {
  if (!sig) return isMalay ? 'Tiada data pencerapan awal (Data Gap)' : 'No prior observation data in memory (Data Gap)';
  if (isMalay) return sig;
  return sig
    .replace(/Hujan Lebat & Efluen Nutrien \(Rainfall Runoff\)/g, 'Heavy Rainfall Runoff & Nutrient Influx')
    .replace(/Genangan Angin Tenang \(Wind Stagnation\)/g, 'Calm Wind Stagnation')
    .replace(/Pemanasan Suhu Laut \(Thermal Surge\)/g, 'Thermal Marine Surge')
    .replace(/Pertumbuhan Klorofil Pesat \(Algal Surge\)/g, 'Rapid Chlorophyll Surge')
    .replace(/Keadaan Oseanografi Lazim/g, 'Typical Baseline Oceanographic Conditions');
};

const renderImpactDesc = (desc: string | null | undefined, sector: string | undefined, isMalay: boolean) => {
  if (!desc) return isMalay ? 'Tiada catatan impak khusus' : 'No specific in-situ impact notes';
  if (isMalay) return desc;
  if (desc.includes('Saxitoxin') || sector === 'kupang_mussel') {
    return 'Saxitoxin (PSP) bioaccumulation in mussel meat without bivalve mortality';
  } else if (desc.includes('hipoksia') || sector === 'kerang_cockle') {
    return 'Benthic bottom hypoxia & salinity plunge across mudflat cockle beds';
  } else if (sector === 'fish_cage') {
    return 'Gill tissue damage & nocturnal DO crash (Fish cage mortality)';
  }
  return desc;
};

const renderRecoveryState = (state: string | null | undefined, isMalay: boolean) => {
  if (!state) return isMalay ? 'Tiada data cerapan pasca-kejadian' : 'No post-event observation data';
  if (isMalay) return state;
  return 'Mechanical dispersal & bloom collapse remineralization in benthic sediments';
};

const renderHypoxiaLabel = (risk: string | null | undefined, isMalay: boolean) => {
  if (!risk) return 'N/A';
  if (isMalay) {
    if (risk === 'severe') return 'Kritikal';
    if (risk === 'moderate') return 'Sederhana';
    return 'Rendah';
  }
  return risk.toUpperCase();
};

const MALAYSIAN_SECTORS = new Set([
  'johor-strait',
  'johor-west-coast',
  'johor-east-coast',
  'peninsular-west-north',
  'peninsular-west-central',
  'peninsular-east-north',
  'sabah-west-coast',
  'sabah-east-coast',
  'sarawak-waters',
  'labuan-brunei-bay',
  'sedili',
  'kukup',
  'melaka-straits',
]);

const isMalaysianEvent = (ev: ValidationEvent): boolean => {
  if (ev.region === 'global_training') return false;
  if (ev.countryCode && ev.countryCode !== 'MYS') return false;
  if (MALAYSIAN_SECTORS.has(ev.area)) return true;
  if (ev.area === 'all-malaysia') {
    return ev.lat >= 0.8 && ev.lat <= 7.6 && ev.lon >= 99.5 && ev.lon <= 119.5;
  }
  return false;
};

export const BacktestView: React.FC<BacktestViewProps> = ({
  events,
  indicators,
  areas,
  weights,
  thresholds,
  lang,
  onNavigateToEvents,
  onNavigateToTuning,
}) => {
  const isMalay = lang === 'bm';
  const [selectedAreaFilter, setSelectedAreaFilter] = useState<string>('all');
  const [corpusScope, setCorpusScope] = useState<'malaysia_only' | 'with_global_training'>('malaysia_only');
  const [isPrecisionModalOpen, setIsPrecisionModalOpen] = useState<boolean>(false);
  const [hindcastIndicators, setHindcastIndicators] = useState<ScoredHindcastIndicator[]>([]);

  // Load verified multi-parameter empirical hindcasts once and re-score synchronously on weight/threshold updates
  useEffect(() => {
    const cachedRescored = recomputeCachedHindcastIndicators(weights, thresholds);
    if (cachedRescored && cachedRescored.length > 0) {
      setHindcastIndicators(cachedRescored);
      return;
    }

    loadHistoricalHindcastIndicators(weights, thresholds)
      .then((data) => {
        if (data && data.length > 0) {
          setHindcastIndicators(data);
        }
      })
      .catch((err) => {
        console.warn('Failed to load historical hindcast indicators:', err);
      });
  }, [weights, thresholds]);

  // Separate strictly Malaysian ground truth from international / harvested feeds
  const malaysiaEvents = useMemo(() => {
    return events.filter(isMalaysianEvent);
  }, [events]);

  const withGlobalEvents = useMemo(() => {
    const seen = new Set<string>();
    const combined: ValidationEvent[] = [];
    for (const ev of [...events, ...GLOBAL_BENCHMARK_CORPUS]) {
      const key = `${ev.date}_${normalizeAreaId(ev.area)}_${(ev.species || '').toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(ev);
      }
    }
    return combined;
  }, [events]);

  // Active dataset depending on whether Global Training Corpus is toggled
  const activeEvents = useMemo(() => {
    return corpusScope === 'with_global_training' ? withGlobalEvents : malaysiaEvents;
  }, [corpusScope, withGlobalEvents, malaysiaEvents]);

  // Scope-matched indicators: exclude un-evaluated global series in Malaysia-only mode
  const scopedIndicators = useMemo(() => {
    const matchedHindcasts = hindcastIndicators.filter((ind) => {
      if (corpusScope === 'malaysia_only' && ind.isGlobalCorpus) return false;
      return activeEvents.some(
        (ev) =>
          ind.eventId === ev.id ||
          (ind.eventDate === ev.date &&
            (normalizeAreaId(ind.areaId) === normalizeAreaId(ev.area) || ev.area === 'all-malaysia'))
      );
    });
    const scopedLive = indicators.filter((ind) => {
      if (corpusScope === 'with_global_training') return true;
      return MALAYSIAN_SECTORS.has(ind.areaId) || ind.areaId === 'all-malaysia';
    });
    return [...scopedLive, ...matchedHindcasts];
  }, [indicators, hindcastIndicators, corpusScope, activeEvents]);

  // Filter indicators and events if area filter applied
  const filteredEvents = useMemo(() => {
    if (selectedAreaFilter === 'all') return activeEvents;
    const normFilter = normalizeAreaId(selectedAreaFilter);
    return activeEvents.filter((e) => normalizeAreaId(e.area) === normFilter);
  }, [activeEvents, selectedAreaFilter]);

  const filteredIndicators = useMemo(() => {
    if (selectedAreaFilter === 'all') return scopedIndicators;
    const normFilter = normalizeAreaId(selectedAreaFilter);
    return scopedIndicators.filter((i) => normalizeAreaId(i.areaId) === normFilter);
  }, [scopedIndicators, selectedAreaFilter]);

  // Run backtest
  const summary = useMemo(() => {
    return runBacktest(filteredEvents, filteredIndicators, weights, thresholds);
  }, [filteredEvents, filteredIndicators, weights, thresholds]);

  const isFewEvents = summary.totalEvents < 10;

  const getAlertBadge = (level: string | null) => {
    switch (level) {
      case 'high_risk':
        return {
          label: isMalay ? 'Risiko Tinggi' : 'High Risk',
          bg: 'bg-rose-950 text-rose-300 border-rose-800',
        };
      case 'warning':
        return {
          label: isMalay ? 'Amaran' : 'Warning',
          bg: 'bg-amber-950 text-amber-300 border-amber-800',
        };
      case 'watch':
        return {
          label: isMalay ? 'Pengawasan' : 'Watch',
          bg: 'bg-yellow-950 text-yellow-300 border-yellow-800',
        };
      case 'normal':
        return {
          label: isMalay ? 'Biasa' : 'Normal',
          bg: 'bg-emerald-950 text-emerald-300 border-emerald-800',
        };
      case 'insufficient_data':
        return {
          label: isMalay ? 'Litupan Awan' : 'Cloud Covered',
          bg: 'bg-slate-800 text-slate-300 border-slate-700',
        };
      default:
        return {
          label: isMalay ? 'Tiada Data Awal' : 'No Prior Data',
          bg: 'bg-slate-900 text-slate-500 border-slate-800',
        };
    }
  };

  // Prepare chart data: combine timeline scores and event flags
  const chartData = useMemo(() => {
    return summary.timelineScores.map((pt) => ({
      date: pt.date.slice(5), // MM-DD for cleaner axis
      fullDate: pt.date,
      riskScore: pt.riskScore ?? 0,
      eventMarker: pt.hasEvent ? 95 : null,
      eventType: pt.eventType || null,
      riskLevel: pt.riskLevel,
    }));
  }, [summary.timelineScores]);

  return (
    <div className="space-y-6 w-full max-w-[1920px] mx-auto animate-fade-in text-slate-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-indigo-950 text-indigo-400 rounded-xl border border-indigo-800">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">
              {isMalay ? 'Ujian Belakang Model (Empirical Backtest)' : 'Model Validation Backtest'}
            </h2>
            <p className="text-xs text-slate-400">
              {isMalay
                ? 'Penilaian ketepatan amaran awal model 1 hingga 14 hari sebelum peristiwa lapangan berlaku'
                : 'Evaluating early warning efficacy (Watch or higher) within 1 to 14 days prior to recorded events'}
            </p>
          </div>
        </div>

        {/* Filter Controls: Scope & Sector */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Scope Toggle: Malaysia Only vs With Global Benchmark */}
          <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex items-center">
            <button
              onClick={() => setCorpusScope('malaysia_only')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                corpusScope === 'malaysia_only'
                  ? 'bg-cyan-500 text-slate-950 shadow-md font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{isMalay ? '🇲🇾 Kes Malaysia Sahaja' : '🇲🇾 Malaysia Ground Truth'}</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-900/60 text-slate-200">
                {malaysiaEvents.length}
              </span>
            </button>

            <button
              onClick={() => setCorpusScope('with_global_training')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                corpusScope === 'with_global_training'
                  ? 'bg-indigo-600 text-white shadow-md font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{isMalay ? '🌐 + Korpus Asas Dunia (UNESCO)' : '🌐 + Global Benchmark'}</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-900/60 text-indigo-200">
                +{Math.max(0, withGlobalEvents.length - malaysiaEvents.length)}
              </span>
            </button>
          </div>

          {/* Filter by sector */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-400">{isMalay ? 'Kawasan:' : 'Sector:'}</span>
            <select
              value={selectedAreaFilter}
              onChange={(e) => setSelectedAreaFilter(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            >
              <option value="all">{isMalay ? 'Semua Kawasan (All Sectors)' : 'All Sectors'}</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {isMalay ? a.nameBM : a.name}
                </option>
              ))}
            </select>
          </div>

          {/* Lot-Level Precision & Logic Audit Button */}
          <button
            onClick={() => setIsPrecisionModalOpen(true)}
            className="px-3.5 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all cursor-pointer shrink-0 active:scale-95"
          >
            <Target className="w-3.5 h-3.5" />
            <span>{isMalay ? 'Audit Ketepatan Lot & Logik Pengiraan' : 'Lot-Level Precision & Logic Audit'}</span>
          </button>
        </div>
      </div>

      {/* Statistical Significance Banner: Malaysia Ground-Truth vs Global Benchmark Training */}
      {corpusScope === 'with_global_training' ? (
        <div className="bg-indigo-950/70 border border-indigo-500/80 rounded-xl p-4 text-indigo-200 text-xs flex items-start gap-3 shadow-lg">
          <Globe className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <strong className="text-indigo-100 font-bold block text-sm">
              {isMalay
                ? 'Mod Latihan Korpus Asas Dunia Diaktifkan (Global Pre-training Mode)'
                : 'Global Benchmark & Pre-training Corpus Active'}
            </strong>
            <p className="text-indigo-200 leading-relaxed">
              {isMalay
                ? `Sistem kini diperkaya dengan ${summary.totalEvents} peristiwa pengesahan (rekod lapangan tempatan Malaysia + korpus penanda aras global UNESCO-IOC HAEDAT / NOAA merangkumi Singapura, Filipina, Vietnam, Indonesia, Brunei, Jepun, Korea, Australia, New Zealand, Eropah, dan Amerika Utara). Ini menyediakan sampel statistik komprehensif bagi menentukur biokinetik alga secara universal.`
                : `Currently evaluated on ${summary.totalEvents} ground-truth and benchmark events across Malaysia and international UNESCO-IOC HAEDAT / NOAA monitoring networks. Provides robust statistical power ensuring model weights reflect universal biological kinetics rather than localized noise.`}
            </p>
          </div>
        </div>
      ) : isFewEvents ? (
        <div className="bg-amber-950/70 border border-amber-600/80 rounded-xl p-4 text-amber-200 text-xs flex items-start gap-3 shadow-lg">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <strong className="text-amber-100 font-bold block text-sm">
              {isMalay ? 'Mod Pengesahan Lapangan Tempatan Malaysia Sahaja:' : 'Malaysia Ground-Truth Mode (Local Field In-Situ)'}
            </strong>
            <p className="text-amber-300 leading-relaxed">
              {isMalay
                ? `Dinilai khusus terhadap ${summary.totalEvents} peristiwa in-situ berwasit di Malaysia (Leong et al. Johor, Lim et al. Pulau Pinang, DOF Sebatu Melaka Kupang, Kukup Kerang, dan Sedili). Untuk melatih enjin dengan sampel statistik yang lebih luas, anda boleh mengaktifkan butang "+ Korpus Asas Dunia (UNESCO)" di atas.`
                : `Currently evaluated strictly on ${summary.totalEvents} Malaysian ground-truth events. You can toggle "+ Global Benchmark (UNESCO)" above to test generalized statistical accuracy against worldwide historical blooms.`}
            </p>
          </div>
        </div>
      ) : null}

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Hit Rate */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-md">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>{isMalay ? 'Kadar Pengesanan (Hit Rate)' : 'Hit Rate (1-14d Lead)'}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-emerald-400">
            {summary.totalEvents > 0 ? `${summary.hitRatePct}%` : 'N/A'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {isMalay
              ? `${summary.hitCount} drp ${summary.totalEvents} peristiwa menerima amaran Pengawasan+`
              : `${summary.hitCount} of ${summary.totalEvents} events had Watch+ alert`}
          </div>
        </div>

        {/* False Alarm Rate */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-md">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>{isMalay ? 'Kadar Amaran Palsu' : 'False Alarm Rate'}</span>
            <BellRing className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-amber-400">
            {summary.falseAlarmRatePct}%
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {isMalay
              ? `${summary.falseAlarmCount} hari amaran tinggi tanpa ledakan dlm 14 hari`
              : `${summary.falseAlarmCount} high-alert days without bloom within 14d`}
          </div>
        </div>

        {/* Average Lead Time */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-md">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>{isMalay ? 'Purata Masa Amaran Awal' : 'Avg Lead Time'}</span>
            <Clock className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-cyan-400">
            {summary.averageLeadTimeDays != null
              ? (isMalay ? `${summary.averageLeadTimeDays} hari` : `${summary.averageLeadTimeDays} days`)
              : 'N/A'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {isMalay ? 'Amaran terawal sebelum peristiwa dikesan' : 'Earliest elevated alert prior to event'}
          </div>
        </div>

        {/* Total Sample Events */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-md">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>{isMalay ? 'Jumlah Peristiwa Dinilai' : 'Evaluated Events'}</span>
            <FileSpreadsheet className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-white">
            {summary.totalEvents}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {isMalay
              ? `Merangkumi ${filteredIndicators.length} langkah cerapan harian`
              : `Across ${filteredIndicators.length} daily observation steps`}
          </div>
        </div>
      </div>

      {/* Risk Score Timeline with Event Markers */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 shadow-lg space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-cyan-400" />
              <span>{isMalay ? 'Garis Masa Skor Risiko & Penanda Peristiwa' : 'Risk Score Timeline with Validation Event Markers'}</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              {isMalay
                ? 'Garisan skor risiko (0-100) dengan garisan ambang (Watch: 35, Warning: 60, High: 80) dan titik peristiwa lapangan'
                : 'Score progression against alert thresholds with red diamond pins denoting ground-truth event occurrences'}
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
              <span className="text-slate-300 text-[11px]">Risk Score</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 bg-rose-500" />
              <span className="text-slate-300 text-[11px]">Ground Event</span>
            </div>
          </div>
        </div>

        <div className="h-72 w-full pt-2">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 15, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} stroke="#64748b" tick={{ fontSize: 10 }} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="bg-slate-950 border border-slate-700 p-2.5 rounded-lg shadow-xl text-xs space-y-1">
                        <div className="font-bold text-white font-mono">{d.fullDate}</div>
                        <div className="text-cyan-400 font-bold">Risk Score: {d.riskScore}/100</div>
                        <div className="text-slate-400 capitalize">Level: {d.riskLevel}</div>
                        {d.eventType && (
                          <div className="text-rose-400 font-bold border-t border-slate-800 pt-1 mt-1">
                            📍 Event: {d.eventType}
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                {/* Threshold Reference Lines */}
                <ReferenceLine y={thresholds.scoreWatch} stroke="#eab308" strokeDasharray="3 3" label={{ value: 'Watch (35)', fill: '#eab308', fontSize: 10, position: 'right' }} />
                <ReferenceLine y={thresholds.scoreWarning} stroke="#f97316" strokeDasharray="3 3" label={{ value: 'Warning (60)', fill: '#f97316', fontSize: 10, position: 'right' }} />
                <ReferenceLine y={thresholds.scoreHighRisk} stroke="#f43f5e" strokeDasharray="3 3" label={{ value: 'High Risk (80)', fill: '#f43f5e', fontSize: 10, position: 'right' }} />
                
                {/* Score Line */}
                <Line type="monotone" dataKey="riskScore" stroke="#06b6d4" strokeWidth={2} dot={false} />
                
                {/* Event Marker Scatter Bar */}
                <Bar dataKey="eventMarker" barSize={6} fill="#f43f5e" />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-slate-500 text-xs">
              No daily indicators available in current window
            </div>
          )}
        </div>
      </div>

      {/* Detailed Event Backtest Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg space-y-0">
        <div className="p-3.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
          <h3 className="font-bold text-xs uppercase tracking-wider text-slate-300">
            {isMalay ? 'Jadual Perincian Setiap Peristiwa' : 'Per-Event Backtest Verification Table'}
          </h3>
          <span className="text-[11px] text-slate-400">
            {summary.matches.length} {isMalay ? 'rekod dinilai' : 'events evaluated'}
          </span>
        </div>

        {summary.matches.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs space-y-2">
            <p>{isMalay ? 'Tiada peristiwa pengesahan ditambah lagi.' : 'No validation events added yet.'}</p>
            {onNavigateToEvents && (
              <button
                onClick={onNavigateToEvents}
                className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg font-bold text-xs cursor-pointer"
              >
                {isMalay ? 'Pergi ke Peristiwa Pengesahan \u2192' : 'Go to Validation Events \u2192'}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full min-w-[860px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/90 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="p-3 w-[105px] shrink-0">{isMalay ? 'Tarikh Lapangan' : 'In-Situ Date'}</th>
                  <th className="p-3 min-w-[150px] max-w-[210px]">{isMalay ? 'Sektor & Kawasan' : 'Sector & Area'}</th>
                  <th className="p-3 min-w-[170px] max-w-[250px]">{isMalay ? 'Jenis & Spesies' : 'Type & Species'}</th>
                  <th className="p-3 w-[130px] shrink-0">{isMalay ? 'Amaran Tertinggi (1-14 Hari)' : 'Highest Alert Prior 14d'}</th>
                  <th className="p-3 w-[85px] shrink-0 text-center">{isMalay ? 'Skor Tertinggi' : 'Max Score'}</th>
                  <th className="p-3 w-[85px] shrink-0 text-center">{isMalay ? 'Masa Amaran' : 'Lead Time'}</th>
                  <th className="p-3 min-w-[140px] max-w-[200px]">{isMalay ? 'Petunjuk Pencetus' : 'Triggering Indicators'}</th>
                  <th className="p-3 w-[90px] shrink-0 text-center">{isMalay ? 'Keputusan' : 'Outcome'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-sans">
                {summary.matches.map((m) => {
                  const alertBadge = getAlertBadge(m.highestAlertPrior14Days);
                  const normalizedArea = m.event.area === 'sedili' ? 'johor-east-coast' : m.event.area === 'kukup' ? 'johor-west-coast' : m.event.area;
                  const areaObj = areas.find((a) => a.id === m.event.area || a.id === normalizedArea);
                  const areaTitle = areaObj ? (isMalay ? areaObj.nameBM : areaObj.name) : m.event.area;

                  const sectorBadge = (() => {
                    switch (m.event.targetSector) {
                      case 'fish_cage':
                        return { label: isMalay ? '🐟 Sangkar Ikan' : '🐟 Fish Cage', color: 'bg-blue-950/80 text-blue-300 border-blue-800' };
                      case 'kupang_mussel':
                        return { label: isMalay ? '🦪 Kupang' : '🦪 Mussel (Kupang)', color: 'bg-emerald-950/80 text-emerald-300 border-emerald-800' };
                      case 'kerang_cockle':
                        return { label: isMalay ? '🐚 Kerang' : '🐚 Cockle (Kerang)', color: 'bg-amber-950/80 text-amber-300 border-amber-800' };
                      case 'shrimp_pond':
                        return { label: isMalay ? '🦐 Kolam Udang' : '🦐 Shrimp Pond', color: 'bg-pink-950/80 text-pink-300 border-pink-800' };
                      case 'wild_marine':
                        return { label: isMalay ? '🌊 Marin Liar' : '🌊 Wild Marine', color: 'bg-cyan-950/80 text-cyan-300 border-cyan-800' };
                      default:
                        return null;
                    }
                  })();

                  return (
                    <React.Fragment key={m.event.id}>
                      <tr className="hover:bg-slate-850/50 transition-colors">
                        <td className="p-3 align-top whitespace-nowrap">
                          <div className="font-mono font-bold text-white text-xs">
                            {m.event.date}
                          </div>
                          {m.event.publicationYear && (
                            <div className="text-[10px] text-cyan-400 font-medium mt-0.5">
                              {isMalay ? `Terbitan: ${m.event.publicationYear}` : `Pub: ${m.event.publicationYear}`}
                            </div>
                          )}
                        </td>
                        <td className="p-3 align-top min-w-[150px] max-w-[210px]">
                          {sectorBadge && (
                            <div className="mb-1">
                              <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${sectorBadge.color}`}>
                                {sectorBadge.label}
                              </span>
                            </div>
                          )}
                          <div className="text-slate-300 font-medium text-xs leading-snug break-words">
                            {areaTitle}
                          </div>
                        </td>
                        <td className="p-3 align-top min-w-[170px] max-w-[250px]">
                          <div className="font-semibold text-slate-200 capitalize leading-tight">
                            {m.event.type.replace('_', ' ')}
                          </div>
                          {m.event.species && (
                            <div className="text-[11px] text-purple-300 italic font-mono mt-0.5 leading-snug break-words">
                              {m.event.species}
                            </div>
                          )}
                          {m.event.cellDensity != null && (
                            <div className="text-[10px] text-emerald-400 font-mono font-bold mt-0.5">
                              {m.event.cellDensity.toLocaleString()} {m.event.cellDensityUnit || 'cells/L'}
                            </div>
                          )}
                          {(m.event.biotoxinType || m.event.biotoxinLevel) && (
                            <div className="text-[10px] text-amber-300 mt-1 font-medium leading-tight break-words bg-amber-950/40 p-1 rounded border border-amber-800/50">
                              ⚠️ {m.event.biotoxinType} {m.event.biotoxinLevel && `(${m.event.biotoxinLevel})`}
                            </div>
                          )}
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${alertBadge.bg}`}>
                            {alertBadge.label}
                          </span>
                        </td>
                        <td className="p-3 align-top font-mono font-bold text-slate-200 whitespace-nowrap text-center">
                          {m.highestScorePrior14Days != null ? `${m.highestScorePrior14Days}/100` : '—'}
                        </td>
                        <td className="p-3 align-top font-mono text-cyan-400 whitespace-nowrap font-semibold text-center">
                          {m.leadTimeDays != null
                            ? (isMalay ? `${m.leadTimeDays} hari` : `${m.leadTimeDays} days`)
                            : (isMalay ? '0 hari' : '0 days')}
                        </td>
                        <td className="p-3 align-top min-w-[140px] max-w-[200px] text-[11px] text-slate-300">
                          {m.triggeringIndicators.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {m.triggeringIndicators.map((trig, idx) => (
                                <span
                                  key={idx}
                                  className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] border border-slate-700 leading-tight"
                                >
                                  {trig}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-500 italic text-[11px]">{isMalay ? 'Tiada' : 'None'}</span>
                          )}
                        </td>
                        <td className="p-3 align-top text-center whitespace-nowrap">
                          <div className="flex items-center justify-center">
                            {m.isHit ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-700">
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                <span>{isMalay ? 'PADANAN' : 'HIT'}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-950 text-rose-300 border border-rose-800">
                                <XCircle className="w-3 h-3 text-rose-400" />
                                <span>{isMalay ? 'TERLEPAS' : 'MISS'}</span>
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                      {/* 3-Phase Forensics Drawer Row */}
                      {m.threePhaseProfile && (
                        <tr key={`${m.event.id}-forensics`} className="bg-slate-950/70 border-b border-slate-800/80">
                          <td colSpan={8} className="p-3">
                            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 text-xs space-y-2 max-w-full overflow-hidden">
                              <div className="flex items-center justify-between border-b border-slate-800/80 pb-1.5 flex-wrap gap-1">
                                <span className="font-bold text-cyan-300 text-[11px] flex items-center gap-1.5">
                                  <span>🔬</span>
                                  <span>
                                    {isMalay
                                      ? 'Profil Hubungkait 3-Fasa Oseanografi (Sebelum - Semasa - Selepas)'
                                      : '3-Phase Oceanographic Forensics Signature (Before - During - After)'}
                                  </span>
                                </span>
                                <div className="flex items-center gap-2">
                                  {m.threePhaseProfile.hasSatelliteData ? (
                                    <span className="text-[10px] text-emerald-400 font-mono bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/60">
                                      ✓ {isMalay ? 'Cerapan Satelit Disahkan' : 'Satellite Time-Series Verified'}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-amber-400 font-mono bg-amber-950/60 px-2 py-0.5 rounded border border-amber-800/60">
                                      ⚠️ {isMalay ? 'Tiada Siri Masa Satelit (Data Gap)' : 'No Satellite Series in Memory (Data Gap)'}
                                    </span>
                                  )}
                                  <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
                                    VIIRS SNPP + GHRSST MUR + Open-Meteo
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 pt-1 text-[11px]">
                                {/* Before Phase */}
                                <div className="bg-slate-950/80 border border-indigo-900/50 p-2.5 rounded-lg space-y-1 min-w-0 overflow-hidden">
                                  <div className="text-[10px] uppercase font-bold text-indigo-400 flex items-center justify-between">
                                    <span>{isMalay ? '1. SEBELUM (-14h ke -1h)' : '1. BEFORE (-14d to -1d)'}</span>
                                    <span className="text-[9px] bg-indigo-950 px-1.5 py-0.2 rounded border border-indigo-800">
                                      {isMalay ? 'Pencetus' : 'Trigger'}
                                    </span>
                                  </div>
                                  <div className="text-slate-300 font-semibold text-[11px] leading-tight break-words">
                                    {renderDominantSignature(m.threePhaseProfile.beforePhase.dominantSignature, isMalay)}
                                  </div>
                                  <div className="text-[10px] text-slate-400 space-y-0.5 pt-1 font-mono">
                                    <div>🌧️ {isMalay ? 'Hujan Terkumpul' : 'Cumulative Rain'}: <span className="text-cyan-300 font-bold">{m.threePhaseProfile.beforePhase.cumulativeRainfallMm != null ? `${m.threePhaseProfile.beforePhase.cumulativeRainfallMm} mm` : 'N/A'}</span></div>
                                    <div>💨 {isMalay ? 'Genangan Angin' : 'Wind Stagnation'}: <span className="text-amber-300 font-bold">{m.threePhaseProfile.beforePhase.consecutiveWindStagnationDays != null ? `${m.threePhaseProfile.beforePhase.consecutiveWindStagnationDays} ${isMalay ? 'hari berturut' : 'consecutive days'}` : 'N/A'}</span></div>
                                    <div>🌡️ {isMalay ? 'Anomali SST' : 'SST Anomaly'}: <span className="text-rose-300 font-bold">{m.threePhaseProfile.beforePhase.peakSstAnomaly != null ? `+${m.threePhaseProfile.beforePhase.peakSstAnomaly}°C` : 'N/A'}</span></div>
                                  </div>
                                </div>

                                {/* During Phase */}
                                <div className="bg-slate-950/80 border border-rose-900/50 p-2.5 rounded-lg space-y-1 min-w-0 overflow-hidden">
                                  <div className="text-[10px] uppercase font-bold text-rose-400 flex items-center justify-between">
                                    <span>{isMalay ? '2. SEMASA (0h ke +3h)' : '2. DURING (0d to +3d)'}</span>
                                    <span className="text-[9px] bg-rose-950 px-1.5 py-0.2 rounded border border-rose-800">
                                      {isMalay ? 'Kemuncak' : 'Peak'}
                                    </span>
                                  </div>
                                  <div className="text-slate-300 font-semibold text-[11px] leading-tight break-words">
                                    {renderImpactDesc(m.threePhaseProfile.duringPhase.impactType, m.event.targetSector, isMalay)}
                                  </div>
                                  <div className="text-[10px] text-slate-400 space-y-0.5 pt-1 font-mono">
                                    <div>🛰️ {isMalay ? 'Puncak Chl-a' : 'Peak Chl-a'}: <span className="text-emerald-300 font-bold">{m.threePhaseProfile.duringPhase.chlaZScore != null ? `Z-score +${m.threePhaseProfile.duringPhase.chlaZScore}σ` : 'N/A'}</span></div>
                                    <div>💨 {isMalay ? 'Purata Angin' : 'Avg Wind'}: <span className="text-slate-200">{m.threePhaseProfile.duringPhase.windSpeedAvg != null ? `${m.threePhaseProfile.duringPhase.windSpeedAvg} m/s` : 'N/A'}</span></div>
                                    <div>🌡️ {isMalay ? 'Anomali Suhu' : 'SST Anomaly'}: <span className="text-amber-300 font-bold">{m.threePhaseProfile.duringPhase.sstAnomaly != null ? `+${m.threePhaseProfile.duringPhase.sstAnomaly}°C` : 'N/A'}</span></div>
                                  </div>
                                </div>

                                {/* After Phase */}
                                <div className="bg-slate-950/80 border border-emerald-900/50 p-2.5 rounded-lg space-y-1 min-w-0 overflow-hidden">
                                  <div className="text-[10px] uppercase font-bold text-emerald-400 flex items-center justify-between">
                                    <span>{isMalay ? '3. SELEPAS (+4h ke +14h)' : '3. AFTER (+4d to +14d)'}</span>
                                    <span className="text-[9px] bg-emerald-950 px-1.5 py-0.2 rounded border border-emerald-800">
                                      {isMalay ? 'Pemulihan' : 'Recovery'}
                                    </span>
                                  </div>
                                  <div className="text-slate-300 font-semibold text-[11px] leading-tight break-words">
                                    {renderRecoveryState(m.threePhaseProfile.afterPhase.ecosystemRecoveryState, isMalay)}
                                  </div>
                                  <div className="text-[10px] text-slate-400 space-y-0.5 pt-1 font-mono">
                                    <div>📉 {isMalay ? 'Penurunan Chl-a' : 'Chl-a Decline'}: <span className="text-cyan-300 font-bold">{m.threePhaseProfile.afterPhase.chlaDeclinePct != null ? `-${m.threePhaseProfile.afterPhase.chlaDeclinePct}%` : 'N/A'}</span></div>
                                    <div>🐚 {isMalay ? 'Detoksifikasi Kerang' : 'Bivalve Depuration'}: <span className="text-amber-300 font-bold">{m.threePhaseProfile.afterPhase.bivalveDepurationWeeksNeeded != null ? `${m.threePhaseProfile.afterPhase.bivalveDepurationWeeksNeeded} ${isMalay ? 'minggu' : 'weeks'}` : 'N/A'}</span></div>
                                    <div>⚠️ {isMalay ? 'Risiko Hipoksia Bentik' : 'Benthic Hypoxia Risk'}: <span className="text-rose-300 font-bold uppercase">{renderHypoxiaLabel(m.threePhaseProfile.afterPhase.benthicHypoxiaRisk, isMalay)}</span></div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Link to Threshold Tuning */}
      {onNavigateToTuning && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div>
            <strong className="text-white block font-semibold">
              {isMalay ? 'Ingin melaraskan ambang dan berat risiko?' : 'Want to tune weights and evaluate before vs. after performance?'}
            </strong>
            <p className="text-slate-400 text-[11px]">
              {isMalay
                ? 'Gunakan halaman Pelarasan Ambang untuk mengubah nilai z-score, berat klorofil, dan bandingkan kesan terhadap kadar ketepatan.'
                : 'Visit the Threshold Tuning settings page to adjust z-score triggers and compare before vs. after hit rate & false alarms.'}
            </p>
          </div>
          <button
            onClick={onNavigateToTuning}
            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg font-semibold border border-slate-700 shrink-0"
          >
            {isMalay ? 'Buka Pelarasan Ambang' : 'Open Threshold Tuning'} &rarr;
          </button>
        </div>
      )}

      {/* Lot-Level Ground Truth Precision Validation & Calculation Logic Audit Modal */}
      <PrecisionValidationModal
        isOpen={isPrecisionModalOpen}
        onClose={() => setIsPrecisionModalOpen(false)}
        weights={weights}
        thresholds={thresholds}
        lang={lang}
      />
    </div>
  );
};
