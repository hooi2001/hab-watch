import React, { useState } from 'react';
import {
  DailyIndicator,
  Language,
  OfficialConfirmation,
  RiskLevel,
  ValidationEvent,
} from '../types/hab';
import { getTranslation } from '../translations/i18n';
import { explainAlertWithGemini } from '../services/gemini';
import { TrendCharts } from './TrendCharts';
import { D3ChlaAnomalyChart } from './D3ChlaAnomalyChart';
import { ChlaBloomScatterPlot } from './ChlaBloomScatterPlot';
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  ExternalLink,
  Droplets,
  Wind,
  Thermometer,
  CloudSun,
  Activity,
  FileText,
  Compass,
  TrendingUp,
  RefreshCw,
  Radar,
  Waves,
  Sun,
} from 'lucide-react';
import { TideChart } from './TideChart';
import { DissolvedOxygenChart, ClickedSpotContext } from './DissolvedOxygenChart';

interface RiskSidePanelProps {
  indicator: DailyIndicator | null;
  allIndicators: DailyIndicator[];
  areaName: string;
  officialConfirmations: OfficialConfirmation[];
  validationEvents?: ValidationEvent[];
  isDemoMode?: boolean;
  onNavigateToValidationEvents?: () => void;
  onNavigateToCrossValidation?: () => void;
  lang: Language;
  loading?: boolean;
  currentAreaId?: string;
  currentAreaCenter?: [number, number];
  selectedSpot?: ClickedSpotContext | null;
  onClearSpot?: () => void;
  activeTabOverride?: 'indicators' | 'do' | 'tides' | 'trends' | 'correlation';
  onTabChange?: (tab: 'indicators' | 'do' | 'tides' | 'trends' | 'correlation') => void;
  onOpenDoModal?: () => void;
  onOpenBulletinModal?: () => void;
}

export const RiskSidePanel: React.FC<RiskSidePanelProps> = ({
  indicator,
  allIndicators,
  areaName,
  officialConfirmations,
  validationEvents = [],
  isDemoMode = false,
  onNavigateToValidationEvents,
  onNavigateToCrossValidation,
  lang,
  loading = false,
  currentAreaId,
  currentAreaCenter,
  selectedSpot,
  onClearSpot,
  activeTabOverride,
  onTabChange,
  onOpenDoModal,
  onOpenBulletinModal,
}) => {
  const [activeTab, setActiveTab] = useState<'indicators' | 'do' | 'tides' | 'trends' | 'correlation'>('indicators');

  React.useEffect(() => {
    if (activeTabOverride) {
      setActiveTab(activeTabOverride);
    }
  }, [activeTabOverride]);
  const [explanationText, setExplanationText] = useState<string | null>(null);
  const [explanationSource, setExplanationSource] = useState<string | null>(null);
  const [isExplaining, setIsExplaining] = useState<boolean>(false);

  const t = getTranslation(lang);

  // If loading while data is being fetched
  if (loading && !indicator) {
    return (
      <div className="w-full lg:w-[380px] xl:w-[410px] 2xl:w-[460px] bg-slate-900 border border-slate-800 rounded-xl p-6 sm:p-8 text-slate-300 flex flex-col items-center justify-center text-center space-y-3 shadow-xl">
        <div className="p-3 bg-cyan-950/80 rounded-2xl border border-cyan-800/60 shadow-lg">
          <RefreshCw className="w-7 h-7 text-cyan-400 animate-spin" />
        </div>
        <div>
          <h3 className="text-base font-bold text-white tracking-wide">
            {lang === 'bm' ? 'Memuatkan Analisis Risiko...' : 'Loading Risk Assessment...'}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            {lang === 'bm'
              ? 'Menghubungkan suapan satelit dan sensor oseanografi marin...'
              : 'Fetching satellite telemetry and marine oceanographic sensors...'}
          </p>
        </div>
        <div className="w-36 h-1 bg-slate-800 rounded-full overflow-hidden">
          <div className="h-full bg-cyan-400 rounded-full animate-pulse" />
        </div>
      </div>
    );
  }

  // If no data is available
  if (!indicator) {
    return (
      <div className="w-full lg:w-96 bg-slate-900 border border-slate-800 rounded-xl p-6 text-slate-400 flex flex-col items-center justify-center text-center">
        <HelpCircle className="w-10 h-10 text-slate-500 mb-2" />
        <h3 className="text-base font-semibold text-slate-200">Data Unavailable</h3>
        <p className="text-xs text-slate-400 mt-1">
          No observation data currently loaded for this date and area.
        </p>
      </div>
    );
  }

  // Active official confirmation for this area (active within past 30 days only)
  const now = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const activeOfficialNotice = officialConfirmations.find((n) => {
    if (n.areaId !== indicator.areaId) return false;
    const noticeDate = new Date(n.date).getTime();
    return !isNaN(noticeDate) && now - noticeDate < thirtyDaysMs;
  });

  // Risk Level Config
  const getRiskStyle = (level: RiskLevel) => {
    switch (level) {
      case 'high_risk':
        return {
          bg: 'bg-rose-950/60 border-rose-500/80 text-rose-200',
          badge: 'bg-rose-600 text-white',
          gaugeColor: '#e11d48',
          icon: ShieldAlert,
          title: t.riskLevels.high_risk,
          desc: t.riskLevelDescriptions.high_risk,
        };
      case 'warning':
        return {
          bg: 'bg-orange-950/60 border-orange-500/80 text-orange-200',
          badge: 'bg-orange-500 text-white',
          gaugeColor: '#ea580c',
          icon: AlertTriangle,
          title: t.riskLevels.warning,
          desc: t.riskLevelDescriptions.warning,
        };
      case 'watch':
        return {
          bg: 'bg-amber-950/60 border-yellow-500/80 text-yellow-200',
          badge: 'bg-yellow-500 text-slate-950 font-bold',
          gaugeColor: '#eab308',
          icon: AlertTriangle,
          title: t.riskLevels.watch,
          desc: t.riskLevelDescriptions.watch,
        };
      case 'insufficient_data':
        return {
          bg: 'bg-slate-900 border-slate-700 text-slate-300',
          badge: 'bg-slate-700 text-slate-200',
          gaugeColor: '#64748b',
          icon: HelpCircle,
          title: t.riskLevels.insufficient_data,
          desc: t.riskLevelDescriptions.insufficient_data,
        };
      case 'normal':
      default:
        return {
          bg: 'bg-emerald-950/60 border-emerald-500/80 text-emerald-200',
          badge: 'bg-emerald-600 text-white',
          gaugeColor: '#10b981',
          icon: CheckCircle2,
          title: t.riskLevels.normal,
          desc: t.riskLevelDescriptions.normal,
        };
    }
  };

  const style = getRiskStyle(indicator.riskLevel);
  const IconComponent = style.icon;

  const handleExplain = async () => {
    setIsExplaining(true);
    try {
      const res = await explainAlertWithGemini(areaName, indicator, lang);
      setExplanationText(res.explanation);
      setExplanationSource(res.source);
    } catch (e) {
      console.error(e);
    } finally {
      setIsExplaining(false);
    }
  };

  const reasonsList = lang === 'bm' ? indicator.reasonsBM : indicator.reasons;

  return (
    <div className="w-full lg:w-[380px] xl:w-[410px] 2xl:w-[460px] bg-slate-900/95 border border-slate-800 rounded-xl flex flex-col shadow-2xl overflow-hidden shrink-0 relative">
      {/* High-Visibility Loading Alert: Warns user that data is currently being fetched and NOT final */}
      {loading && (
        <div className="bg-gradient-to-r from-amber-950 via-slate-900 to-amber-950 border-b-2 border-amber-500 p-3 text-amber-200 flex items-center gap-3 animate-pulse shadow-xl z-20">
          <div className="p-2 bg-amber-900/80 rounded-lg border border-amber-500/60 shrink-0">
            <RefreshCw className="w-5 h-5 text-amber-400 animate-spin" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-black text-xs text-amber-300 uppercase tracking-wide">
                {lang === 'bm' ? '⚠️ SEDANG MEMUATKAN DATA...' : '⚠️ TELEMETRY IN PROGRESS...'}
              </span>
              <span className="bg-amber-900 text-amber-100 text-[10px] font-extrabold px-2 py-0.5 rounded border border-amber-400 font-mono">
                {lang === 'bm' ? 'BUKAN KEPUTUSAN FINAL' : 'NOT FINAL DATA'}
              </span>
            </div>
            <p className="text-[11px] text-amber-200/90 leading-tight mt-0.5">
              {lang === 'bm'
                ? 'Sistem sedang memproses suapan satelit & oseanografi terkini. Nilai di bawah sedang dikira semula.'
                : 'System is computing current satellite & oceanographic feeds. Values below are updating.'}
            </p>
          </div>
        </div>
      )}

      {/* Top Banner: Alert Level & Gauge */}
      <div className={`p-4 border-b ${style.bg} transition-colors duration-300`}>
        <div className="flex items-center justify-between gap-3 mb-2">
          <div className="flex items-center gap-2">
            <IconComponent className="w-6 h-6 shrink-0" />
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider opacity-80 block">
                {lang === 'bm' ? 'Tahap Risiko Ledakan' : 'Bloom Risk Level'}
              </span>
              <h2 className="text-lg font-black tracking-tight">{style.title}</h2>
            </div>
          </div>

          {/* Risk Score Pill */}
          <div className="text-right">
            <div className="text-2xl font-black font-mono tracking-tight leading-none">
              {indicator.riskScore != null ? indicator.riskScore : '--'}
              <span className="text-xs font-normal text-slate-400"> / 100</span>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[10px] uppercase font-semibold text-slate-400">
                Risk Score
              </span>
              {indicator.riskScoreCi95Lower != null && indicator.riskScoreCi95Upper != null && (
                <span className="text-[9.5px] font-mono text-cyan-300/90 mt-0.5" title="Heuristic model uncertainty margin based on cloud cover and optical pass lag (not a fitted statistical 95% CI)">
                  Heuristic Margin: [{indicator.riskScoreCi95Lower}–{indicator.riskScoreCi95Upper}] (±{indicator.uncertaintyMargin95})
                </span>
              )}
              {indicator.wetLabAssimilated && (
                <span className="inline-flex items-center gap-1 text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-purple-950/90 text-purple-200 border border-purple-500/80 mt-0.5">
                  🧪 {lang === 'bm' ? 'DITENTUKUR MAKMAL' : 'WET-LAB CALIBRATED'}
                </span>
              )}
              {loading && (
                <span className="inline-flex items-center gap-1 text-[9.5px] font-black px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/80 animate-pulse mt-0.5">
                  <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                  {lang === 'bm' ? 'BUKAN FINAL' : 'NOT FINAL'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Gauge bar */}
        <div className="w-full bg-slate-950/80 h-2.5 rounded-full overflow-hidden border border-slate-800/80 my-2">
          <div
            className="h-full transition-all duration-500 rounded-full"
            style={{
              width: `${indicator.riskScore ?? 0}%`,
              backgroundColor: style.gaugeColor,
            }}
          />
        </div>

        <p className="text-xs leading-relaxed opacity-90 mt-1">{style.desc}</p>

        {/* Multi-Source Triangulation & Cross-Validation Pill */}
        <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-1.5 text-slate-300">
            <Radar className="w-3.5 h-3.5 text-cyan-400" />
            <span className="font-semibold text-slate-200">
              {lang === 'bm' ? 'Semakan 9 Penderia:' : '9-Source Cross-Check:'}
            </span>
            <span className={`font-mono font-bold ${
              indicator.chlaMedian == null
                ? 'text-amber-400'
                : indicator.isGapFilled
                ? 'text-cyan-400'
                : 'text-emerald-400'
            }`}>
              {indicator.chlaMedian == null
                ? (lang === 'bm' ? '⚠️ Awan / Tiada Chl-a (Met Sahaja)' : '⚠️ Cloud Gap (Met & SST Only)')
                : indicator.isGapFilled
                ? (lang === 'bm' ? '⚡ Komposit Satelit 5-Hari' : '⚡ 5-Day Rolling Composite')
                : (lang === 'bm' ? '✓ Data Satelit & Met Aktif' : '✓ Live Satellite & Met Active')}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onOpenBulletinModal && (
              <button
                onClick={onOpenBulletinModal}
                className="px-2 py-0.5 rounded bg-teal-950/80 hover:bg-teal-900 text-teal-300 border border-teal-600/70 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                title={lang === 'bm' ? 'Jana Buletin Rasmi HAB (PDF)' : 'Generate Official HAB Bulletin (PDF)'}
              >
                <FileText className="w-3 h-3 text-teal-400" />
                <span>{lang === 'bm' ? 'Buletin PDF' : 'Bulletin PDF'}</span>
              </button>
            )}
            {onNavigateToCrossValidation && (
              <button
                onClick={onNavigateToCrossValidation}
                className="text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-0.5 cursor-pointer transition-colors text-[10.5px]"
              >
                <span>{lang === 'bm' ? 'Matriks' : 'Matrix'}</span>
                &rarr;
              </button>
            )}
          </div>
        </div>

        {/* Official HAB Bulletin PDF Generation Card */}
        {onOpenBulletinModal && (
          <button
            onClick={onOpenBulletinModal}
            className="mt-3 w-full p-2.5 rounded-xl bg-gradient-to-r from-teal-950/90 via-slate-900 to-cyan-950/90 hover:from-teal-900 hover:to-cyan-900 border border-teal-500/60 hover:border-teal-400 text-white flex items-center justify-between gap-2.5 transition-all cursor-pointer shadow-md group text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-teal-900/90 text-teal-300 flex items-center justify-center shrink-0 border border-teal-400/40 group-hover:scale-105 transition-transform">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-black uppercase tracking-wider text-teal-200">
                  {lang === 'bm' ? 'Jana Buletin Rasmi HAB (PDF)' : 'Generate Official HAB Bulletin (PDF)'}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {lang === 'bm' ? 'Zon Tambak, Saliniti, DO & Hanyutan 72j' : 'Causeway Zones, Salinity, DO & 72h Drift'}
                </div>
              </div>
            </div>
            <span className="px-2 py-1 rounded bg-teal-800 text-teal-100 font-mono text-[10px] font-bold uppercase shrink-0 border border-teal-500/60">
              PDF &rarr;
            </span>
          </button>
        )}

        {/* Early Alert & Field Sampling Advisory Banner */}
        {indicator.samplingAdvisory && (
          <div className="mt-3 p-3 rounded-xl bg-sky-950/70 border border-sky-800/80 text-xs shadow-md">
            <div className="flex items-center justify-between gap-1.5 font-bold text-sky-300 text-[11px] mb-1.5">
              <span className="flex items-center gap-1.5">
                <span className="text-sm">🎯</span>
                <span className="tracking-wide">{lang === 'bm' ? 'Panduan Pensampelan Lapangan:' : 'Field Sampling Advisory:'}</span>
              </span>
              {indicator.tidalPhase && (
                <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider ${
                  indicator.tidalPhase === 'neap'
                    ? 'bg-amber-950 text-amber-300 border border-amber-600/70 shadow-sm'
                    : indicator.tidalPhase === 'spring'
                    ? 'bg-blue-950 text-blue-300 border border-blue-600/70 shadow-sm'
                    : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}>
                  {indicator.tidalPhase === 'neap'
                    ? (lang === 'bm' ? 'Pasang Anak (Air Pegun)' : 'Neap Tide (Low Mixing)')
                    : indicator.tidalPhase === 'spring'
                    ? (lang === 'bm' ? 'Pasang Besar (Arus Deras)' : 'Spring Tide (High Flush)')
                    : (lang === 'bm' ? 'Pasang Sederhana' : 'Moderate Tide')}
                </span>
              )}
            </div>
            <p className="text-[11px] text-sky-200/90 leading-relaxed font-sans">
              {lang === 'bm' ? indicator.samplingAdvisoryBM : indicator.samplingAdvisory}
            </p>
          </div>
        )}

        {/* 48-Hour Nowcast Multiplier Banner */}
        {indicator.isNowcastProjected && indicator.nowcastProjectionMultiplier && (
          <div className="mt-3 p-3 rounded-xl bg-purple-950/70 border border-purple-800/80 text-xs shadow-md">
            <div className="flex items-center justify-between gap-1.5 font-bold text-purple-300 text-[11px] mb-1">
              <span className="flex items-center gap-1.5">
                <span className="text-sm">⚡</span>
                <span>{lang === 'bm' ? 'Unjuran Nowcast 48-Jam' : '48-Hour Lag Nowcast Multiplier'}</span>
              </span>
              <span className="px-2 py-0.5 rounded font-mono font-black bg-purple-900 text-purple-200 border border-purple-500/80 text-[11px]">
                ×{indicator.nowcastProjectionMultiplier.toFixed(2)}
              </span>
            </div>
            <p className="text-[10.5px] text-purple-200/90 leading-relaxed font-sans">
              {lang === 'bm' ? indicator.nowcastExplanationBM : indicator.nowcastExplanation}
            </p>
          </div>
        )}

        {/* Dynamic Confidence Weighting & Cloud-Gap Decay Indicator */}
        {indicator.opticalConfidenceWeightPct != null && (
          <div className={`mt-3 p-3 rounded-xl border text-xs shadow-md ${
            indicator.cloudGapDecayMode === 'cloud_gap_decay'
              ? 'bg-indigo-950/75 border-indigo-700/80 text-indigo-100'
              : 'bg-slate-900/80 border-slate-700/80 text-slate-200'
          }`}>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="flex items-center gap-1.5 font-bold text-[11px] text-cyan-300">
                <Radar className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>
                  {lang === 'bm'
                    ? 'Pemberat Keyakinan Dinamik (Susutan Jurang Awan)'
                    : 'Dynamic Confidence Weighting (Cloud-Gap Decay)'}
                </span>
              </span>
              <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${
                indicator.cloudGapDecayMode === 'fresh_pass'
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                  : indicator.cloudGapDecayMode === 'rolling_composite'
                  ? 'bg-sky-950 text-sky-300 border border-sky-700'
                  : 'bg-amber-950 text-amber-300 border border-amber-700'
              }`}>
                {indicator.opticalPassAgeDays != null
                  ? lang === 'bm'
                    ? `Usia Optik: ${indicator.opticalPassAgeDays}h`
                    : `Optical Age: ${indicator.opticalPassAgeDays}d`
                  : lang === 'bm'
                  ? 'Litupan Awan 100%'
                  : '100% Cloud Gap'}
              </span>
            </div>

            {/* Visual Weight Allocation Split Bar */}
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden flex my-1.5 border border-slate-700">
              <div
                className="bg-emerald-500 h-full transition-all duration-300"
                style={{ width: `${indicator.opticalConfidenceWeightPct}%` }}
                title={`Optical Satellite Weight: ${indicator.opticalConfidenceWeightPct}%`}
              />
              <div
                className="bg-cyan-500 h-full transition-all duration-300"
                style={{ width: `${indicator.cloudGapReallocatedPct ?? 0}%` }}
                title={`Reallocated Runoff + Neap Tide + SST + SAR Weight: ${indicator.cloudGapReallocatedPct ?? 0}%`}
              />
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono text-slate-300 mb-1">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                {lang === 'bm' ? 'Satelit Chl-a:' : 'Optical Chl-a:'}{' '}
                <strong className="text-emerald-300">{indicator.opticalConfidenceWeightPct}%</strong>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-cyan-400 inline-block" />
                {lang === 'bm' ? 'Larian + Pasang Anak + SAR:' : 'Runoff + Neap Tide + SAR:'}{' '}
                <strong className="text-cyan-300">+{indicator.cloudGapReallocatedPct ?? 0}%</strong>
              </span>
            </div>

            <p className="text-[10px] text-slate-300/90 leading-relaxed">
              {indicator.cloudGapDecayMode === 'cloud_gap_decay'
                ? lang === 'bm'
                  ? `Piksel satelit berusia >5 hari (${indicator.lastValidOpticalDate || 'lama'}) disusutkan secara eksponen ke ${indicator.opticalConfidenceWeightPct}% supaya data lama tidak mencairkan amaran. +${indicator.cloudGapReallocatedPct}% pemberat dipindahkan kepada Inkubasi Larian Sungai (48–96j), Pasang Anak Pegun, SST & Radar.`
                  : `Satellite pass >5 days old (${indicator.lastValidOpticalDate || 'stale'}) is exponentially decayed to ${indicator.opticalConfidenceWeightPct}% so old pixels never dilute active risk. +${indicator.cloudGapReallocatedPct}% weight is shifted to live 48–96h River Runoff Lag, Neap Tide Stagnation, SST & Radar.`
                : lang === 'bm'
                ? `Lintasan satelit optik segar (${indicator.lastValidOpticalDate || indicator.date}) aktif dengan keyakinan tinggi (${indicator.opticalConfidenceWeightPct}%).`
                : `Fresh optical satellite pass (${indicator.lastValidOpticalDate || indicator.date}) active with ${indicator.opticalConfidenceWeightPct}% optical confidence weight.`}
            </p>
          </div>
        )}

        {/* Pre-Dawn Hypoxia / DO Depletion Warning */}
        {indicator.isPreDawnHypoxiaRisk && (
          <div className={`mt-3 p-3 rounded-xl border text-xs shadow-md ${
            indicator.hypoxiaRiskLevel === 'critical'
              ? 'bg-rose-950/80 border-rose-700 text-rose-200'
              : 'bg-amber-950/80 border-amber-700 text-amber-200'
          }`}>
            <div className="flex items-center justify-between gap-1.5 font-black text-[11px] mb-1">
              <span className="flex items-center gap-1.5">
                <span className="text-sm">⚠️</span>
                <span>{lang === 'bm' ? 'Amaran Hipoksia Pra-Fajar (Oksigen Terlarut Rendah)' : 'Pre-Dawn Hypoxia Alert (DO Depletion)'}</span>
              </span>
              <span className={`px-2 py-0.5 rounded font-mono font-bold uppercase text-[10px] ${
                indicator.hypoxiaRiskLevel === 'critical'
                  ? 'bg-rose-600 text-white'
                  : 'bg-amber-500 text-slate-950'
              }`}>
                {indicator.hypoxiaRiskLevel}
              </span>
            </div>
            <p className="text-[10.5px] leading-relaxed">
              {lang === 'bm'
                ? `Pernafasan sel alga pada waktu malam + suhu panas (${indicator.sstMedian ?? '--'}°C) + angin malam pegun (${((indicator.windSpeedNightMin ?? 1.5) * 3.6).toFixed(1)} km/j) boleh menyebabkan penyusutan DO kritikal sebelum subuh. Aktifkan aerator sangkar!`
                : `Dense algae nocturnal respiration + warm water (${indicator.sstMedian ?? '--'}°C) + calm night wind (${((indicator.windSpeedNightMin ?? 1.5) * 3.6).toFixed(1)} km/h) risks lethal pre-dawn DO drop. Deploy cage aeration!`}
            </p>

            <button
              onClick={() => {
                setActiveTab('do');
                if (onTabChange) onTabChange('do');
                if (onOpenDoModal) onOpenDoModal();
              }}
              className="mt-2 w-full py-2 px-3 rounded-xl bg-gradient-to-r from-rose-900/80 to-amber-900/80 hover:from-rose-800 hover:to-amber-800 border border-rose-500/80 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
            >
              <Activity className="w-4 h-4 text-teal-300 animate-pulse" />
              <span>{lang === 'bm' ? 'Buka Carta DO & Jadual Aerator 02:00-07:00' : 'View 24h DO Curve & Aerator Schedule'} &rarr;</span>
            </button>
          </div>
        )}

        {/* Onshore Advection Drift Indicator */}
        {indicator.isOnshoreAdvectionRisk && (
          <div className="mt-3 p-2.5 rounded-xl bg-teal-950/60 border border-teal-800/80 text-[11px] text-teal-200 flex items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-teal-400 shrink-0" />
              <span>
                <strong>{lang === 'bm' ? 'Olakan Ke Pantai:' : 'Onshore Advection:'}</strong>{' '}
                {lang === 'bm'
                  ? `Arus (${indicator.oceanCurrentBearingDeg ?? '--'}°) & angin menolak tompokan ke teluk sangkar.`
                  : `Current (${indicator.oceanCurrentBearingDeg ?? '--'}°) & wind pushing biomass into cage bays.`}
              </span>
            </div>
            <span className="px-2 py-0.5 rounded bg-teal-900 text-teal-300 font-mono font-bold text-[10px] uppercase shrink-0">
              Active Drift
            </span>
          </div>
        )}

        {/* Multi-Zone Strait Monitoring (West, Central, East Johor Strait) */}
        {indicator.straitSubZones && indicator.straitSubZones.length > 0 && (
          <div className="mt-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs shadow-md">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="font-bold text-slate-300 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                <span>📍</span>
                <span>{lang === 'bm' ? 'Zon Sub-Selat Johor (Berasaskan Tambak)' : 'Johor Strait Sub-Zones (Causeway-Split)'}</span>
              </span>
              <span className="text-[10px] text-slate-400 font-mono">3 Zones</span>
            </div>

            <div className="flex flex-col gap-2">
              {indicator.straitSubZones.map((zone) => (
                <div
                  key={zone.id}
                  className={`p-2.5 rounded-lg border flex flex-col gap-1 transition-all ${
                    zone.riskLevel === 'high_risk'
                      ? 'bg-rose-950/40 border-rose-800/80 text-rose-200'
                      : zone.riskLevel === 'warning'
                      ? 'bg-amber-950/40 border-amber-800/80 text-amber-200'
                      : zone.riskLevel === 'watch'
                      ? 'bg-yellow-950/30 border-yellow-800/60 text-yellow-200'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-xs text-white flex items-center gap-1">
                      {lang === 'bm' ? zone.nameBM : zone.name}
                      {zone.isHotspot && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-rose-600 text-white uppercase tracking-wider animate-pulse">
                          Hotspot
                        </span>
                      )}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-black ${
                      zone.riskLevel === 'high_risk'
                        ? 'bg-rose-600 text-white'
                        : zone.riskLevel === 'warning'
                        ? 'bg-amber-500 text-slate-950'
                        : zone.riskLevel === 'watch'
                        ? 'bg-yellow-500 text-slate-950'
                        : 'bg-emerald-600 text-white'
                    }`}>
                      {zone.riskScore} / 100
                    </span>
                  </div>

                  <div className="text-[10.5px] text-slate-400">
                    {lang === 'bm' ? zone.descriptionBM : zone.description}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/60 text-[10px] font-mono text-slate-400">
                    <span>Chl-a: <strong className="text-white">{zone.chlaMedian != null ? `${zone.chlaMedian} mg/m³` : 'N/A'}</strong></span>
                    <span>SST: <strong className="text-white">{zone.sstMedian != null ? `${zone.sstMedian}°C` : 'N/A'}</strong></span>
                    <span className="text-[9.5px] uppercase font-bold text-cyan-400">
                      {zone.samplingPriority} Priority
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 pt-1 border-t border-slate-800/40 text-[9.5px] font-mono text-slate-400">
                    <div>
                      Salinity: <strong className="text-teal-300">{zone.salinityEstimatePsu != null ? `${zone.salinityEstimatePsu} PSU` : '--'}</strong>
                    </div>
                    <div>
                      CDOM(250): <strong className="text-amber-300">{zone.cdomProxyIndex != null ? `${zone.cdomProxyIndex} m⁻¹` : '--'}</strong>
                    </div>
                    <div>
                      Tidal Ebb: <strong className="text-sky-300">{zone.tidalBiomassModulationFactor != null ? `×${zone.tidalBiomassModulationFactor}` : '--'}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 text-[9px] text-slate-400 font-mono flex items-center justify-between px-1">
              <span>Leong, Tkalich & Patrikalakis (2011) IEEE Model</span>
              <span className="text-slate-400">Salinity vs Chl-a r²=0.45</span>
            </div>
          </div>
        )}

        {/* Phytoplankton Taxonomic & Spectral Discrimination (Kahru et al. 2021, Shen et al. 2012, Wollschläger et al. 2019) */}
        {indicator.dominantAlgalGroup && (
          <div className="mt-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs shadow-md">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="font-bold text-slate-300 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                <span className="text-sm">🔬</span>
                <span>{lang === 'bm' ? 'Anggaran Nic Fitoplankton (Dimodelkan)' : 'Phytoplankton Niche Estimation (Modelled)'}</span>
              </span>
              <span className={`px-2 py-0.5 rounded font-mono font-bold text-[9.5px] uppercase ${
                indicator.dominantAlgalGroup === 'dinoflagellate'
                  ? 'bg-rose-950 text-rose-300 border border-rose-700/80'
                  : indicator.dominantAlgalGroup === 'diatom'
                  ? 'bg-amber-950 text-amber-300 border border-amber-700/80'
                  : 'bg-emerald-950 text-emerald-300 border border-emerald-700/80'
              }`}>
                {indicator.dominantAlgalGroup === 'dinoflagellate'
                  ? (lang === 'bm' ? 'Dinoflagelat (Biotoksin)' : 'Dinoflagellate (Toxic)')
                  : indicator.dominantAlgalGroup === 'diatom'
                  ? (lang === 'bm' ? 'Himpunan Diatom' : 'Diatom Bloom')
                  : indicator.dominantAlgalGroup === 'mixed_assemblage'
                  ? (lang === 'bm' ? 'Himpunan Campuran' : 'Mixed Assemblage')
                  : (lang === 'bm' ? 'Oligotrofik Bersih' : 'Oligotrophic Clean')}
              </span>
            </div>

            <p className="text-[10.5px] text-slate-300 leading-relaxed mb-2 font-sans">
              {lang === 'bm' ? indicator.taxonomicRiskSummaryBM : indicator.taxonomicRiskSummary}
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-800/80 text-[10px] font-mono">
              <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
                <div className="text-slate-400 text-[9px] uppercase tracking-wider mb-0.5">
                  {indicator.dominantAlgalGroup === 'dinoflagellate' ? 'Modelled UV Ratio Proxy' : 'Modelled Green/Blue Proxy'}
                </div>
                <div className="font-bold text-teal-300">
                  {indicator.spectralDiscriminationRatio != null ? indicator.spectralDiscriminationRatio.toFixed(2) : '--'}
                  <span className="text-[9px] text-slate-400 font-normal ml-1">
                    {indicator.dominantAlgalGroup === 'dinoflagellate' ? '(<1.0 MAA dip)' : '(>1.2 diatom peak)'}
                  </span>
                </div>
                <div className="text-[8.5px] text-slate-400 mt-0.5">
                  {indicator.dominantAlgalGroup === 'dinoflagellate' ? 'Kahru et al. (Proxy)' : 'Shen et al. (Proxy)'}
                </div>
              </div>

              <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
                <div className="text-slate-400 text-[9px] uppercase tracking-wider mb-0.5">
                  {lang === 'bm' ? 'Lanjutan Luar Pantai' : 'Offshore Extension'}
                </div>
                <div className="font-bold text-sky-300">
                  {indicator.offshoreBloomExtensionKm != null ? `${indicator.offshoreBloomExtensionKm} km` : '--'}
                  <span className="text-[9px] text-slate-400 font-normal ml-1">
                    {indicator.isOffshoreExtendingBloom ? '(Pelagic Verified)' : '(Nearshore/Estuary)'}
                  </span>
                </div>
                <div className="text-[8.5px] text-slate-400 mt-0.5">
                  Nezlin, Sutula et al.
                </div>
              </div>
            </div>

            {indicator.simpsonStratificationPhi != null && (
              <div className="mt-2 p-2 rounded bg-slate-900/90 border border-slate-800 flex items-center justify-between text-[10px] font-mono">
                <div>
                  <div className="text-slate-400 text-[9px] uppercase tracking-wider">
                    {lang === 'bm' ? 'Stratifikasi Turus Air (Proksi φ Dimodelkan)' : 'Water-Column Stratification (Modelled φ Proxy)'}
                  </div>
                  <div className="text-[8.5px] text-slate-400 mt-0.5">Heuristic solar/runoff vs wind proxy (Not in-situ CTD profile)</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-indigo-300">
                    φ = {indicator.simpsonStratificationPhi} J/m³
                  </div>
                  <div className="text-[9px] text-slate-300">
                    {indicator.waterColumnStratificationState === 'strongly_stratified_pycnocline'
                      ? (lang === 'bm' ? 'Piknoklin Kuat (Dinoflagelat)' : 'Strong Pycnocline (Dinoflagellate)')
                      : indicator.waterColumnStratificationState === 'moderately_stratified'
                      ? (lang === 'bm' ? 'Stratifikasi Sederhana' : 'Moderately Stratified')
                      : (lang === 'bm' ? 'Tercampur Baik (Diatom)' : 'Well-Mixed Column')}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Officially Confirmed Badge Section */}
      {activeOfficialNotice && (
        <div className="bg-rose-950/80 border-b border-rose-800/80 p-3 text-rose-200 text-xs">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-bold flex items-center gap-1.5 text-rose-300">
              <ShieldAlert className="w-4 h-4 text-rose-400" />
              {t.officialConfirmationBadge}
            </span>
            <span className="font-mono text-[10px] text-rose-400 font-semibold">
              {activeOfficialNotice.date}
            </span>
          </div>
          <div className="text-[11px] font-medium text-rose-300 mb-0.5">
            {activeOfficialNotice.sourceName}
          </div>
          {activeOfficialNotice.speciesMentioned && (
            <div className="text-[11px] font-mono text-rose-300/90 mb-1">
              Organisms: {activeOfficialNotice.speciesMentioned}
            </div>
          )}
          <p className="text-[11px] text-rose-200/80 leading-relaxed mb-2">
            {activeOfficialNotice.notes}
          </p>
          <a
            href={activeOfficialNotice.link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-400 hover:text-cyan-300 font-bold inline-flex items-center gap-1 text-[11px]"
          >
            {t.viewOfficialDetails}
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-800 bg-slate-950/40 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('indicators')}
          className={`flex-1 py-2 text-center transition-colors border-b-2 flex items-center justify-center gap-1 ${
            activeTab === 'indicators'
              ? 'border-cyan-400 text-cyan-400 bg-slate-900 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>{t.indicatorsTab}</span>
        </button>
        <button
          onClick={() => setActiveTab('do')}
          className={`flex-1 py-2 text-center transition-colors border-b-2 flex items-center justify-center gap-1 ${
            activeTab === 'do'
              ? 'border-teal-400 text-teal-300 bg-slate-900 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
          title={lang === 'bm' ? 'Carta Oksigen Terlarut & Ramalan Hipoksia' : 'Dissolved Oxygen & Hypoxia Curve'}
        >
          <Activity className="w-3.5 h-3.5 text-teal-400" />
          <span>{lang === 'bm' ? 'Carta DO' : 'DO Curve'}</span>
          {indicator?.isPreDawnHypoxiaRisk && (
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('tides')}
          className={`flex-1 py-2 text-center transition-colors border-b-2 flex items-center justify-center gap-1 ${
            activeTab === 'tides'
              ? 'border-cyan-400 text-cyan-400 bg-slate-900 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
          title={lang === 'bm' ? 'Carta Pasang Surut Marin' : 'Marine Tide Chart'}
        >
          <Waves className="w-3.5 h-3.5 text-cyan-400" />
          <span>{t.tidesTab || (lang === 'bm' ? 'Pasang Surut' : 'Tides')}</span>
        </button>
        <button
          onClick={() => setActiveTab('trends')}
          className={`flex-1 py-2 text-center transition-colors border-b-2 flex items-center justify-center gap-1 ${
            activeTab === 'trends'
              ? 'border-cyan-400 text-cyan-400 bg-slate-900 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>{t.trendsTab}</span>
        </button>
        <button
          onClick={() => setActiveTab('correlation')}
          className={`flex-1 py-2 text-center transition-colors border-b-2 flex items-center justify-center gap-1 ${
            activeTab === 'correlation'
              ? 'border-cyan-400 text-cyan-400 bg-slate-900 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>{t.correlationTab || 'Scatter'}</span>
        </button>
      </div>

      {/* Panel Content Body */}
      <div className={`p-4 flex-1 overflow-y-auto space-y-4 max-h-[calc(100vh-280px)] transition-opacity duration-300 ${loading ? 'opacity-55' : 'opacity-100'}`}>
        {activeTab === 'indicators' ? (
          <>
            {/* Plain Language "WHY" Contributing Factors */}
            <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  {t.reasonsTitle}
                </h3>
                <span className="text-[10px] text-slate-500 font-mono">
                  Transparent Drivers
                </span>
              </div>
              <ul className="space-y-1.5">
                {reasonsList.map((reason, idx) => (
                  <li
                    key={idx}
                    className="text-xs text-slate-300 leading-relaxed flex items-start gap-2"
                  >
                    <span className="text-cyan-400 font-bold shrink-0 mt-0.5">•</span>
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* AI Explanation Button & Box */}
            <div className="bg-gradient-to-br from-slate-950 to-slate-900 p-3 rounded-xl border border-cyan-900/40 relative">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  Gemini Advisory Synthesis
                </span>
                <button
                  onClick={handleExplain}
                  disabled={isExplaining}
                  className="px-2.5 py-1 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg text-xs font-bold transition-all shadow-md flex items-center gap-1 disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className={`w-3 h-3 ${isExplaining ? 'animate-spin' : ''}`} />
                  {isExplaining ? t.explainingText : t.explainAlertBtn}
                </button>
              </div>

              {explanationText ? (
                <div className="mt-2 text-xs text-slate-200 leading-relaxed bg-slate-900/90 p-2.5 rounded-lg border border-slate-700/80">
                  <p>{explanationText}</p>
                  <div className="text-[10px] text-slate-400 mt-2 flex items-center justify-between border-t border-slate-800 pt-1">
                    <span>Source: {explanationSource}</span>
                    <span className="text-amber-400/90 font-mono">3-sentence verified output</span>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 mt-1">
                  {lang === 'bm'
                    ? 'Klik butang di atas untuk merumuskan petunjuk risiko ini ke dalam 3 ayat ringkas oleh Gemini.'
                    : 'Click above to summarize the current risk drivers in 3 concise, grounded sentences.'}
                </p>
              )}
            </div>

            {/* D3 3-Day Rolling Chlorophyll Anomaly Chart */}
            <D3ChlaAnomalyChart
              indicators={allIndicators}
              currentDate={indicator.date}
              lang={lang}
            />

            {/* Key Indicators Grid */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                {t.indicatorsTab} ({indicator.date})
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {/* Satellite Sensor & Spatial Resolution */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800 col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-cyan-400" />
                      Satellite Sensor / Optical Resolution:
                    </span>
                    <span className="font-mono text-xs font-bold text-cyan-300 bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-800">
                      {indicator.satelliteSensor || 'Sentinel-3 OLCI (300m)'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                    <span>
                      Pixel Footprint: {indicator.sensorResolutionMeters ?? 300}m fine coastal mesh
                    </span>
                    <span className={indicator.isGapFilled ? 'text-amber-400 font-semibold' : 'text-emerald-400'}>
                      {indicator.isGapFilled ? '⚡ Gap-Filled (Spatio-Temporal)' : '✓ Clear Observation'}
                    </span>
                  </div>
                </div>

                {/* Copernicus Marine (CMEMS) 40-Year Multi-Decadal Calibration Banner */}
                {indicator.cmemsBaselineChla != null && (
                  <div className="bg-slate-950/70 p-2.5 rounded-lg border border-cyan-900/40 col-span-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-300 flex items-center gap-1 font-semibold">
                        <Activity className="w-3.5 h-3.5 text-cyan-400" />
                        {lang === 'bm' ? 'Kalibrasi 40-Tahun Copernicus (CMEMS):' : 'Copernicus Marine 40-Year Reanalysis:'}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-cyan-300 bg-cyan-950/90 px-2 py-0.5 rounded border border-cyan-800">
                        {indicator.monsoonSeason ?? 'SE Asia Basin'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mt-2 text-[11px] font-mono">
                      <div className="bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                        <span className="text-[9.5px] text-slate-500 block">40y Chl-a Norm</span>
                        <span className="text-emerald-400 font-bold">{indicator.cmemsBaselineChla} mg/m³</span>
                      </div>
                      <div className="bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                        <span className="text-[9.5px] text-slate-500 block">P90 Threshold</span>
                        <span className="text-amber-400 font-bold">{indicator.cmemsP90Chla ?? '--'} mg/m³</span>
                      </div>
                      <div className="bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                        <span className="text-[9.5px] text-slate-500 block">40y SST Norm</span>
                        <span className="text-sky-400 font-bold">{indicator.cmemsBaselineSst ?? '--'} °C</span>
                      </div>
                    </div>
                    {indicator.cmemsProfileName && (
                      <div className="text-[9.5px] text-slate-500 mt-1.5 flex items-center justify-between font-mono">
                        <span>Ecoregion: {indicator.cmemsProfileName}</span>
                        <span className="text-cyan-400/80">CMEMS OCEANCOLOUR_GLO_BGC_L4_MY</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Chlorophyll Median */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-emerald-400" />
                    {t.indicators.chlaMedian}
                  </div>
                  <div className="text-base font-bold font-mono text-emerald-400">
                    {indicator.chlaMedian != null
                      ? `${indicator.chlaMedian} ${t.units.chla}`
                      : 'Data unavailable'}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 flex flex-col gap-0.5">
                    <div>
                      {indicator.chlaLogZScore != null
                        ? `Z(ln): ${indicator.chlaLogZScore > 0 ? '+' : ''}${indicator.chlaLogZScore} SD`
                        : indicator.chlaZScore != null
                        ? `Anomaly: ${indicator.chlaZScore > 0 ? '+' : ''}${indicator.chlaZScore} SD`
                        : 'Anomaly: N/A'}
                    </div>
                    {indicator.cmemsBaselineChla != null && (
                      <div className="text-cyan-400/90 font-mono text-[9.5px] flex items-center justify-between">
                        <span>CMEMS 40y:</span>
                        <span>{indicator.cmemsBaselineChla} mg/m³</span>
                      </div>
                    )}
                    {indicator.cusumChlaAnomaly != null && indicator.cusumChlaAnomaly > 0 && (
                      <div className="text-amber-400 font-mono text-[9px] flex items-center gap-1 font-semibold">
                        <span>CUSUM:</span>
                        <span>+{indicator.cusumChlaAnomaly} SD accum.</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bloom-Specific Index: FLI (Fluorescence Line Height) */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center gap-1">
                    <Activity className="w-3 h-3 text-fuchsia-400" />
                    FLI / Red-Tide Index
                  </div>
                  <div className="text-base font-bold font-mono text-fuchsia-400">
                    {indicator.fliIndex != null
                      ? `${indicator.fliIndex > 0 ? '+' : ''}${indicator.fliIndex}`
                      : '--'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {indicator.fliIndex != null
                      ? indicator.fliIndex > 0.12
                        ? 'Cellular Chlorophyll Peak (Living Bloom)'
                        : 'Sediment / Inorganic scattering'
                      : 'Optical baseline'}
                  </div>
                </div>

                {/* SST & Thermal Anomaly */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center gap-1">
                    <Thermometer className="w-3 h-3 text-sky-400" />
                    {t.indicators.sstMedian}
                  </div>
                  <div className="text-base font-bold font-mono text-sky-400">
                    {indicator.sstMedian != null
                      ? `${indicator.sstMedian} ${t.units.temp}`
                      : 'Data unavailable'}
                  </div>
                  <div className={`text-[10px] mt-0.5 ${indicator.isMarineHeatwave ? 'text-rose-400 font-bold' : 'text-slate-500'}`}>
                    {indicator.sstAnomaly != null
                      ? `Anomaly: ${indicator.sstAnomaly > 0 ? '+' : ''}${indicator.sstAnomaly} °C ${indicator.isMarineHeatwave ? '🔥 (Heatwave)' : ''}`
                      : 'Anomaly: N/A'}
                    {indicator.cmemsBaselineSst != null && (
                      <div className="text-sky-400/80 font-mono text-[9.5px] mt-0.5">
                        CMEMS 40y: {indicator.cmemsBaselineSst} °C
                      </div>
                    )}
                  </div>
                </div>

                {/* Turbidity & Optical Sediment Index */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center gap-1">
                    <CloudSun className="w-3 h-3 text-amber-400" />
                    Turbidity / SPM Index
                  </div>
                  <div className="text-base font-bold font-mono text-amber-400">
                    {indicator.turbidityIndex != null
                      ? `${(indicator.turbidityIndex * 100).toFixed(0)}%`
                      : '--'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {indicator.turbidityIndex != null
                      ? indicator.turbidityIndex > 0.5
                        ? 'Sediment mask applied'
                        : 'Clear water transmittance'
                      : 'Real-time optical SPM'}
                  </div>
                </div>

                {/* Wind Stagnation */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center gap-1">
                    <Wind className="w-3 h-3 text-amber-400" />
                    {t.indicators.windStagnation}
                  </div>
                  <div className="text-base font-bold font-mono text-amber-400">
                    {indicator.windStagnationDays} {t.units.days}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Mean: {indicator.windSpeedMean ?? 'N/A'} m/s (cutoff &lt;4)
                  </div>
                </div>

                {/* 7-Day Rainfall & 48h-72h Incubation */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Droplets className="w-3 h-3 text-blue-400" />
                      {t.indicators.rain7Day}
                    </span>
                    {indicator.incubatedNutrientPulse != null && indicator.incubatedNutrientPulse >= 15 && (
                      <span className="font-mono text-[9px] text-amber-300 bg-amber-950 px-1 rounded border border-amber-800">
                        Peak Pulse
                      </span>
                    )}
                  </div>
                  <div className="text-base font-bold font-mono text-blue-400">
                    {indicator.rain7DaySum != null
                      ? `${indicator.rain7DaySum} ${t.units.rain}`
                      : '--'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 flex items-center justify-between">
                    <span>
                      {indicator.daysSinceHeavyRain != null ? `${indicator.daysSinceHeavyRain}d post-storm` : 'No storm'}
                    </span>
                    <span className="text-cyan-400/90 font-mono">
                      Lag: {indicator.incubatedNutrientPulse != null ? `${indicator.incubatedNutrientPulse}mm` : '--'}
                    </span>
                  </div>
                </div>

                {/* Satellite Valid Pixels */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center gap-1">
                    <CloudSun className="w-3 h-3 text-purple-400" />
                    {t.indicators.validPixels}
                  </div>
                  <div
                    className={`text-base font-bold font-mono ${
                      indicator.validPixelPct < 30 ? 'text-rose-400' : 'text-purple-400'
                    }`}
                  >
                    {indicator.validPixelPct.toFixed(1)}%
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {indicator.isGapFilled ? 'Gap-filled interpolation' : indicator.validPixelPct < 30 ? 'Under 30% cutoff' : 'Composite valid'}
                  </div>
                </div>

                {/* Wave Height */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center gap-1">
                    <Activity className="w-3 h-3 text-teal-400" />
                    {t.indicators.waveHeight}
                  </div>
                  <div className="text-base font-bold font-mono text-teal-400">
                    {indicator.waveHeightMax != null
                      ? `${indicator.waveHeightMax} ${t.units.meters}`
                      : '--'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Open-Meteo Marine
                  </div>
                </div>

                {/* Solar Irradiance / PAR (Post-Rain Photosynthetic Trigger) */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-amber-900/40">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center gap-1">
                    <Sun className="w-3 h-3 text-amber-400" />
                    <span>{lang === 'bm' ? 'Sinaran Suria (PAR)' : 'Solar PAR Irradiance'}</span>
                  </div>
                  <div className="text-base font-bold font-mono text-amber-400">
                    {indicator.shortwaveRadiationDaily != null
                      ? `${indicator.shortwaveRadiationDaily} MJ/m²`
                      : '--'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 flex items-center justify-between">
                    <span>Awan: {indicator.cloudCoverMean != null ? `${indicator.cloudCoverMean}%` : 'N/A'}</span>
                    <span className="text-amber-300 font-mono text-[9.5px]">
                      {indicator.shortwaveRadiationDaily != null && indicator.shortwaveRadiationDaily >= 18
                        ? (lang === 'bm' ? 'Pencetus Aktif' : 'Trigger Active')
                        : (lang === 'bm' ? 'Sederhana' : 'Moderate')}
                    </span>
                  </div>
                </div>

                {/* Copernicus GloFAS River Flow */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-blue-900/40">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center gap-1">
                    <Waves className="w-3 h-3 text-blue-400" />
                    <span>{lang === 'bm' ? 'Aliran Sungai (GloFAS)' : 'River Flow (GloFAS)'}</span>
                  </div>
                  <div className="text-base font-bold font-mono text-sky-400">
                    {indicator.riverDischargeDaily != null
                      ? `${indicator.riverDischargeDaily} m³/s`
                      : '--'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Copernicus GloFAS Influx
                  </div>
                </div>

                {/* Live Atmospheric Haze & Aerosol Optical Depth (CAMS PM2.5 & AOD) */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-amber-900/40 col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <CloudSun className="w-3.5 h-3.5 text-amber-400" />
                      {lang === 'bm' ? 'Telemetri Jerebu & Aerosol (CAMS):' : 'Atmospheric Haze & Aerosol (CAMS):'}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                        indicator.hazeStatus === 'dense_haze'
                          ? 'bg-rose-950 text-rose-300 border-rose-700'
                          : indicator.hazeStatus === 'moderate_haze'
                          ? 'bg-amber-950 text-amber-300 border-amber-700'
                          : 'bg-emerald-950 text-emerald-300 border-emerald-800'
                      }`}
                    >
                      {indicator.hazeStatus === 'dense_haze'
                        ? lang === 'bm'
                          ? '🌫️ JEREBU TEBAL (Penapis Aktif)'
                          : '🌫️ DENSE HAZE (Filter Active)'
                        : indicator.hazeStatus === 'moderate_haze'
                        ? lang === 'bm'
                          ? '🌫️ JEREBU SEDERHANA (AOD Tinggi)'
                          : '🌫️ MODERATE HAZE (Elevated AOD)'
                        : lang === 'bm'
                        ? '✓ UDARA BERSIH'
                        : '✓ CLEAR ATMOSPHERE'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-1 text-[11px] font-mono">
                    <div className="bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                      <span className="text-[9.5px] text-slate-500 block">PM2.5</span>
                      <span className="text-amber-300 font-bold">
                        {indicator.pm25Mean != null ? `${indicator.pm25Mean} µg/m³` : '--'}
                      </span>
                    </div>
                    <div className="bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                      <span className="text-[9.5px] text-slate-500 block">AOD (550nm)</span>
                      <span className="text-cyan-300 font-bold">
                        {indicator.aerosolOpticalDepth != null ? indicator.aerosolOpticalDepth : '--'}
                      </span>
                    </div>
                    <div className="bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                      <span className="text-[9.5px] text-slate-500 block">Ash Fe/P Pulse</span>
                      <span className="text-emerald-300 font-bold">
                        {indicator.hazeAshNutrientPulse != null ? `+${indicator.hazeAshNutrientPulse}` : '0.0'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Phase 1: Sentinel-2 10m Red-Edge NDCI */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Droplets className="w-3 h-3 text-emerald-400" />
                      Sentinel-2 Red-Edge NDCI
                    </span>
                    <span className="font-mono text-[9px] text-slate-400 bg-slate-900 px-1 rounded border border-slate-700">
                      10m L2A
                    </span>
                  </div>
                  <div className="text-base font-bold font-mono text-slate-400">
                    {indicator.sentinel2Ndci != null ? (indicator.sentinel2Ndci > 0 ? '+' : '') + indicator.sentinel2Ndci : 'N/A'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {indicator.sentinel2Ndci != null
                      ? 'Direct B5/B4 ratio'
                      : lang === 'bm' ? 'Tiada suapan L2A langsung' : 'Not ingested (ERDDAP OC3/OC4 only)'}
                  </div>
                </div>

                {/* Sentinel-1 SAR C-Band Radar */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[11px] text-slate-400 mb-0.5 flex items-center justify-between">
                    <span className="flex items-center gap-1 font-semibold text-slate-300">
                      <Radar className="w-3 h-3 text-cyan-400" />
                      Sentinel-1 SAR (C-Band)
                    </span>
                    <span className="font-mono text-[9px] px-1 rounded border bg-slate-900 text-slate-400 border-slate-700">
                      {indicator.sarRoughnessDampingDb != null ? 'GRD Active' : 'No GRD Feed'}
                    </span>
                  </div>
                  <div className="text-base font-bold font-mono text-slate-400 flex items-baseline gap-1">
                    <span>
                      {indicator.sarRoughnessDampingDb != null
                        ? `${indicator.sarRoughnessDampingDb} dB`
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                    {indicator.sarBiogenicSlickProb != null
                      ? `Slick Prob: ${indicator.sarBiogenicSlickProb}%`
                      : lang === 'bm' ? 'Tiada raster SAR GRD didekod' : 'No SAR GRD raster decoded'}
                  </div>
                </div>

                {/* Phase 1: Ocean Surface Current & Drift Heading */}
                <div className="bg-slate-950/70 p-2.5 rounded-lg border border-sky-900/40 col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Compass className="w-3 h-3 text-sky-400" />
                      {lang === 'bm' ? 'Vektor Arus Permukaan & Hanyutan:' : 'Surface Current & Drift Vector:'}
                    </span>
                    <span className="font-mono text-xs font-bold text-sky-300 bg-sky-950 px-2 py-0.5 rounded border border-sky-800">
                      {indicator.oceanCurrentSpeedKnots != null
                        ? `${indicator.oceanCurrentSpeedKnots} knot • ${indicator.oceanCurrentCompass || '--'}`
                        : '--'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    {lang === 'bm'
                      ? 'Adveksi pasang surut M2 & monsun meramal tompokan alga bergerak merentasi sangkar dalam 24 jam.'
                      : 'M2 tidal advection & monsoon residual stream carries plume across cage corridors in 24 hours.'}
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : activeTab === 'do' ? (
          <DissolvedOxygenChart
            indicator={indicator}
            allIndicators={allIndicators}
            selectedSpot={selectedSpot}
            onClearSpot={onClearSpot}
            lang={lang}
          />
        ) : activeTab === 'tides' ? (
          <TideChart
            currentAreaLat={currentAreaCenter?.[0] ?? 1.468}
            currentAreaLon={currentAreaCenter?.[1] ?? 103.785}
            currentSectorId={currentAreaId ?? 'johor-strait'}
            lang={lang}
            compact={true}
          />
        ) : activeTab === 'trends' ? (
          <TrendCharts
            indicators={allIndicators}
            currentDate={indicator.date}
            lang={lang}
          />
        ) : (
          <ChlaBloomScatterPlot
            indicators={allIndicators}
            validationEvents={validationEvents}
            isDemoMode={isDemoMode}
            lang={lang}
            onNavigateToValidationEvents={onNavigateToValidationEvents}
            isCompact={true}
          />
        )}
      </div>
    </div>
  );
};
