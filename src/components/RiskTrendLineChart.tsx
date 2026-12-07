import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  Area,
  ComposedChart,
} from 'recharts';
import {
  AreaConfig,
  DailyIndicator,
  Language,
  RiskLevel,
  RiskThresholds,
  ValidationEvent,
} from '../types/hab';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  HelpCircle,
  Calendar,
  Activity,
  Layers,
  Sparkles,
  ChevronRight,
  Maximize2,
  Minimize2,
  Compass,
  Wind,
  Droplets,
  Thermometer,
  Info,
  RefreshCw,
} from 'lucide-react';
import {
  computeThreeDayRiskForecast,
  PredictiveForecastResult,
} from '../services/predictiveForecast';
import { DayWeatherAgg } from '../services/openMeteo';

interface RiskTrendLineChartProps {
  indicators: DailyIndicator[];
  thresholds: RiskThresholds;
  currentDate?: string;
  selectedDate?: string;
  onSelectDate?: (date: string) => void;
  validationEvents?: ValidationEvent[];
  currentArea?: AreaConfig;
  weatherMap?: Map<string, DayWeatherAgg>;
  lang: Language;
  loading?: boolean;
  className?: string;
}

export const RiskTrendLineChart: React.FC<RiskTrendLineChartProps> = ({
  indicators,
  thresholds,
  currentDate,
  selectedDate,
  onSelectDate,
  validationEvents = [],
  currentArea,
  weatherMap,
  lang,
  loading = false,
  className = '',
}) => {
  const isMalay = lang === 'bm';
  const [windowDays, setWindowDays] = useState<30 | 60 | 90>(60);
  const [showThresholdBands, setShowThresholdBands] = useState<boolean>(true);
  const [showDriverOverlay, setShowDriverOverlay] = useState<boolean>(false);
  const [showForecast, setShowForecast] = useState<boolean>(true);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  // Active highlighted date
  const activeFocusDate = selectedDate || currentDate || (indicators[indicators.length - 1]?.date);

  // Compute 3-day short-term predictive forecast from weather trends & historical chlorophyll patterns
  const forecastResult = useMemo(() => {
    return computeThreeDayRiskForecast(indicators, thresholds, activeFocusDate, weatherMap);
  }, [indicators, thresholds, activeFocusDate, weatherMap]);

  // Filter the indicators to the requested window (default 60 days) and append 3-day forecast if enabled
  const chartData = useMemo(() => {
    if (!indicators || indicators.length === 0) return [];
    const sliced = indicators.slice(-windowDays);

    const historical = sliced.map((ind) => {
      // Check if there is an in-situ confirmed validation event for this date
      const matchedEvents = validationEvents.filter(
        (ev) =>
          ev.date === ind.date &&
          (!currentArea || ev.area === currentArea.id || ev.area === 'all-malaysia')
      );

      return {
        date: ind.date,
        shortDate: ind.date.slice(5), // MM-DD
        riskScore: ind.riskScore,
        riskLevel: ind.riskLevel,
        chlaMedian: ind.chlaMedian,
        chlaZScore: ind.chlaZScore,
        sstAnomaly: ind.sstAnomaly,
        sstMedian: ind.sstMedian,
        windSpeedMean: ind.windSpeedMean,
        rainDaily: ind.rainDaily,
        validPixelPct: ind.validPixelPct,
        isInsufficientData: ind.isInsufficientData,
        hasValidationEvent: matchedEvents.length > 0,
        validationEventSpecies: matchedEvents[0]?.species || undefined,
        validationEventType: matchedEvents[0]?.type || undefined,
        isForecast: false,
        forecastScore: null as number | null,
        lowerConfidence: null as number | null,
        upperConfidence: null as number | null,
        confidenceRange: null as [number, number] | null,
        forecastTrajectory: null as string | null,
        forecastDrivers: [] as any[],
        forecastSummary: '' as string,
        forecastSummaryBM: '' as string,
      };
    });

    if (!showForecast || !forecastResult || forecastResult.forecastDays.length === 0) {
      return historical;
    }

    // Connect historical line smoothly to forecast line at base date
    const baseIdx = historical.findIndex((d) => d.date === forecastResult.baseDate);
    if (baseIdx !== -1) {
      historical[baseIdx].forecastScore = historical[baseIdx].riskScore;
      historical[baseIdx].lowerConfidence = historical[baseIdx].riskScore;
      historical[baseIdx].upperConfidence = historical[baseIdx].riskScore;
      historical[baseIdx].confidenceRange = [
        historical[baseIdx].riskScore ?? 0,
        historical[baseIdx].riskScore ?? 0,
      ];
    }

    // Append 3-day forecast points
    const forecastPoints = forecastResult.forecastDays.map((fDay) => ({
      date: fDay.date,
      shortDate: `${fDay.date.slice(5)} (+${fDay.dayOffset}d)`,
      riskScore: null as number | null, // Historical risk score is null for future dates
      riskLevel: fDay.riskLevel,
      chlaMedian: fDay.predictedChla,
      chlaZScore: null,
      sstAnomaly: fDay.predictedSstAnomaly,
      sstMedian: null,
      windSpeedMean: fDay.predictedWindSpeed,
      rainDaily: fDay.predictedRain,
      validPixelPct: 100,
      isInsufficientData: false,
      hasValidationEvent: false,
      validationEventSpecies: undefined,
      validationEventType: undefined,
      isForecast: true,
      dayOffset: fDay.dayOffset,
      forecastScore: fDay.predictedScore,
      lowerConfidence: fDay.lowerConfidence,
      upperConfidence: fDay.upperConfidence,
      confidenceRange: [fDay.lowerConfidence, fDay.upperConfidence] as [number, number],
      forecastTrajectory: fDay.trajectory,
      forecastDrivers: fDay.drivers,
      forecastSummary: fDay.summaryNote,
      forecastSummaryBM: fDay.summaryNoteBM,
    }));

    return [...historical, ...forecastPoints];
  }, [indicators, windowDays, validationEvents, currentArea, showForecast, forecastResult]);

  // Compute 60-day trend velocity & intensity sharpening/diminishing statistics
  const trendAnalysis = useMemo(() => {
    if (chartData.length < 2) return null;

    const validPoints = chartData.filter((d) => d.riskScore !== null && !d.isInsufficientData);
    if (validPoints.length < 2) return null;

    const latest = validPoints[validPoints.length - 1];
    const latestScore = latest.riskScore ?? 0;

    // Point 7 days prior (or 10% back)
    const weekAgoIdx = Math.max(0, validPoints.length - 8);
    const weekAgoScore = validPoints[weekAgoIdx].riskScore ?? 0;
    const delta7d = latestScore - weekAgoScore;

    // Point 14 days prior
    const twoWeeksAgoIdx = Math.max(0, validPoints.length - 15);
    const twoWeeksAgoScore = validPoints[twoWeeksAgoIdx].riskScore ?? 0;
    const delta14d = latestScore - twoWeeksAgoScore;

    // Max score and min score in window
    let maxScore = -1;
    let maxDate = '';
    let minScore = 999;
    let sumScore = 0;
    let highRiskCount = 0;
    let warningCount = 0;
    let watchCount = 0;

    validPoints.forEach((p) => {
      const s = p.riskScore ?? 0;
      sumScore += s;
      if (s > maxScore) {
        maxScore = s;
        maxDate = p.date;
      }
      if (s < minScore) {
        minScore = s;
      }
      if (s >= thresholds.scoreHighRisk) highRiskCount++;
      else if (s >= thresholds.scoreWarning) warningCount++;
      else if (s >= thresholds.scoreWatch) watchCount++;
    });

    const avgScore = Number((sumScore / validPoints.length).toFixed(1));

    // Linear regression slope over the window for true trajectory
    const n = validPoints.length;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;
    validPoints.forEach((p, idx) => {
      const x = idx;
      const y = p.riskScore ?? 0;
      sumX += x;
      sumY += y;
      sumXY += x * y;
      sumXX += x * x;
    });
    const slope = n > 1 ? (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX) : 0;

    // Velocity classification: Sharpening vs Diminishing vs Stable
    let velocity: 'sharpening_rapid' | 'sharpening_moderate' | 'diminishing_rapid' | 'diminishing_moderate' | 'stable';
    if (delta7d >= 15 || slope > 0.8) {
      velocity = 'sharpening_rapid';
    } else if (delta7d >= 6 || slope > 0.25) {
      velocity = 'sharpening_moderate';
    } else if (delta7d <= -15 || slope < -0.8) {
      velocity = 'diminishing_rapid';
    } else if (delta7d <= -6 || slope < -0.25) {
      velocity = 'diminishing_moderate';
    } else {
      velocity = 'stable';
    }

    return {
      latestScore,
      latestDate: latest.date,
      delta7d,
      delta14d,
      maxScore,
      maxDate,
      minScore: minScore === 999 ? 0 : minScore,
      avgScore,
      highRiskCount,
      warningCount,
      watchCount,
      slope,
      velocity,
    };
  }, [chartData, thresholds]);

  // Custom Recharts Tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const dataPoint = payload[0]?.payload;
    if (!dataPoint) return null;

    const isForecast = dataPoint.isForecast;
    const score = isForecast ? dataPoint.forecastScore : dataPoint.riskScore;
    const isCloud = dataPoint.isInsufficientData;

    let badgeClass = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    let badgeLabel = isMalay ? 'Normal (Tiada Risiko)' : 'Normal Risk';
    if (isForecast) {
      badgeClass =
        score >= thresholds.scoreHighRisk
          ? 'bg-rose-500/30 text-rose-300 border-rose-500/60'
          : score >= thresholds.scoreWarning
          ? 'bg-orange-500/30 text-orange-300 border-orange-500/60'
          : score >= thresholds.scoreWatch
          ? 'bg-amber-500/30 text-amber-300 border-amber-500/60'
          : 'bg-indigo-500/30 text-indigo-300 border-indigo-500/60';
      badgeLabel = isMalay
        ? `RAMALAN +${dataPoint.dayOffset}H`
        : `+${dataPoint.dayOffset}D FORECAST`;
    } else if (isCloud) {
      badgeClass = 'bg-slate-700/50 text-slate-300 border-slate-600';
      badgeLabel = isMalay ? 'Data Tidak Mencukupi (Litupan Awan)' : 'Insufficient Data (Cloud Mask)';
    } else if (score >= thresholds.scoreHighRisk) {
      badgeClass = 'bg-rose-500/20 text-rose-300 border-rose-500/50 animate-pulse';
      badgeLabel = isMalay ? 'RISIKO TINGGI (High Risk)' : 'CRITICAL (High Risk)';
    } else if (score >= thresholds.scoreWarning) {
      badgeClass = 'bg-orange-500/20 text-orange-300 border-orange-500/50';
      badgeLabel = isMalay ? 'AMARAN (Warning)' : 'WARNING (Warning)';
    } else if (score >= thresholds.scoreWatch) {
      badgeClass = 'bg-amber-500/20 text-amber-300 border-amber-500/50';
      badgeLabel = isMalay ? 'BERWASPADA (Watch)' : 'WATCH (Watch)';
    }

    return (
      <div className="bg-slate-950/95 backdrop-blur-md border border-slate-700 rounded-xl p-3 shadow-2xl text-xs max-w-xs z-50">
        <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2 gap-3">
          <div className="flex items-center gap-1.5 font-mono font-bold text-slate-200">
            {isForecast ? (
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            ) : (
              <Calendar className="w-3.5 h-3.5 text-cyan-400" />
            )}
            <span>{dataPoint.date}</span>
          </div>
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badgeClass}`}>
            {badgeLabel}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between py-0.5 bg-slate-900/60 px-2 rounded">
            <span className="text-slate-400 font-medium">
              {isForecast
                ? isMalay
                  ? 'Unjuran Skor Risiko'
                  : 'Predicted Risk Score'
                : isMalay
                ? 'Skor Risiko HAB'
                : 'Bloom Risk Score'}
              :
            </span>
            <div className="text-right">
              <span
                className={`font-mono text-sm font-extrabold ${
                  isForecast ? 'text-indigo-300' : 'text-white'
                }`}
              >
                {score != null ? score : 'N/A'}{' '}
                <span className="text-[10px] text-slate-400 font-normal">/ 100</span>
              </span>
              {isForecast && dataPoint.lowerConfidence != null && (
                <div className="text-[9px] text-slate-400 font-mono">
                  80% CI: [{dataPoint.lowerConfidence} – {dataPoint.upperConfidence}]
                </div>
              )}
            </div>
          </div>

          {isForecast && (
            <div className="bg-indigo-950/50 border border-indigo-700/50 p-2 rounded-lg text-indigo-200 space-y-1">
              <div className="text-[10px] font-semibold text-indigo-300 flex items-center justify-between">
                <span>{isMalay ? 'Dorongan Model Ramalan:' : 'Key Predictive Drivers:'}</span>
                <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-indigo-900/80 border border-indigo-600/40 font-mono">
                  {dataPoint.forecastTrajectory}
                </span>
              </div>
              <p className="text-[10px] text-slate-300 italic leading-snug">
                {isMalay ? dataPoint.forecastSummaryBM : dataPoint.forecastSummary}
              </p>
              {dataPoint.forecastDrivers && dataPoint.forecastDrivers.length > 0 && (
                <div className="pt-1 border-t border-indigo-900/60 space-y-0.5">
                  {dataPoint.forecastDrivers.slice(0, 2).map((drv: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between text-[9px]">
                      <span className="text-slate-300">{isMalay ? drv.labelBM : drv.label}</span>
                      <span
                        className={`font-mono font-bold ${
                          drv.deltaImpact > 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {drv.deltaImpact > 0 ? `+${drv.deltaImpact}` : drv.deltaImpact} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {dataPoint.hasValidationEvent && (
            <div className="bg-rose-950/70 border border-rose-600/50 p-2 rounded-lg text-rose-200">
              <div className="font-bold flex items-center gap-1 text-[11px] text-rose-300">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                {isMalay ? 'Pensampelan / Kes Disahkan' : 'In-situ Confirmed Sampling'}
              </div>
              {dataPoint.validationEventSpecies && (
                <div className="text-[10px] italic font-mono text-rose-200/90 mt-0.5">
                  {dataPoint.validationEventSpecies}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px] text-slate-300">
            <div className="bg-slate-900/40 p-1.5 rounded">
              <span className="text-slate-500 block text-[9px] uppercase">
                {isForecast ? 'Proj. Chlorophyll' : 'Chlorophyll-a'}
              </span>
              <span className="font-mono font-semibold text-emerald-400">
                {dataPoint.chlaMedian != null ? `${dataPoint.chlaMedian} mg/m³` : 'N/A'}
              </span>
              {!isForecast && dataPoint.chlaZScore != null && (
                <span className="text-[9px] text-slate-400 block font-mono">
                  (z: {dataPoint.chlaZScore > 0 ? `+${dataPoint.chlaZScore}` : dataPoint.chlaZScore}σ)
                </span>
              )}
            </div>

            <div className="bg-slate-900/40 p-1.5 rounded">
              <span className="text-slate-500 block text-[9px] uppercase">
                {isForecast ? 'Proj. SST Anom.' : 'SST Anomaly'}
              </span>
              <span className="font-mono font-semibold text-sky-400">
                {dataPoint.sstAnomaly != null
                  ? `${dataPoint.sstAnomaly > 0 ? `+${dataPoint.sstAnomaly}` : dataPoint.sstAnomaly}°C`
                  : 'N/A'}
              </span>
              {!isForecast && (
                <span className="text-[9px] text-slate-400 block font-mono">
                  {dataPoint.sstMedian != null ? `${dataPoint.sstMedian}°C abs` : ''}
                </span>
              )}
            </div>

            <div className="bg-slate-900/40 p-1.5 rounded">
              <span className="text-slate-500 block text-[9px] uppercase">
                {isForecast ? 'Proj. Rain' : 'Rainfall'}
              </span>
              <span className="font-mono font-semibold text-blue-400">
                {dataPoint.rainDaily != null ? `${dataPoint.rainDaily} mm` : '0 mm'}
              </span>
            </div>

            <div className="bg-slate-900/40 p-1.5 rounded">
              <span className="text-slate-500 block text-[9px] uppercase">
                {isForecast ? 'Proj. Wind' : 'Wind Speed'}
              </span>
              <span className="font-mono font-semibold text-amber-400">
                {dataPoint.windSpeedMean != null ? `${dataPoint.windSpeedMean} m/s` : 'N/A'}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-2 text-[10px] text-cyan-400/80 border-t border-slate-800/80 pt-1 text-center font-medium">
          {isForecast
            ? isMalay
              ? 'Unjuran 3-hari berdasarkan trend cuaca & biomas'
              : '3-day predictive overlay derived from weather & biomass'
            : isMalay
            ? 'Klik titik untuk sync Garis Masa & Peta'
            : 'Click point to jump timeline on map'}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-4 backdrop-blur-sm ${
        isExpanded ? 'fixed inset-4 z-50 overflow-y-auto bg-slate-950/98 border-cyan-500/50' : ''
      } ${className}`}
    >
      {/* Header with Title, Trend Velocity Badge, and Interactive Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/40 text-cyan-400 shadow-md">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                {isMalay
                  ? `Trend Skor Risiko HAB (${windowDays} Hari Lepas)`
                  : `HAB Risk Score Trend (Last ${windowDays} Days)`}
              </h3>

              {/* Dynamic Velocity Badge: Sharpening vs Diminishing */}
              {trendAnalysis && (
                <div
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1.5 border shadow-sm ${
                    trendAnalysis.velocity === 'sharpening_rapid'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/60 animate-pulse'
                      : trendAnalysis.velocity === 'sharpening_moderate'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : trendAnalysis.velocity === 'diminishing_rapid'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60'
                      : trendAnalysis.velocity === 'diminishing_moderate'
                      ? 'bg-teal-500/20 text-teal-300 border-teal-500/50'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {trendAnalysis.velocity.startsWith('sharpening') ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : trendAnalysis.velocity.startsWith('diminishing') ? (
                    <TrendingDown className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {trendAnalysis.velocity === 'sharpening_rapid'
                      ? isMalay
                        ? 'INTENSITI MENAJAM PANTAS'
                        : 'RAPIDLY SHARPENING BLOOM'
                      : trendAnalysis.velocity === 'sharpening_moderate'
                      ? isMalay
                        ? 'Intensiti Sedang Meningkat'
                        : 'Sharpening Trend'
                      : trendAnalysis.velocity === 'diminishing_rapid'
                      ? isMalay
                        ? 'INTENSITI MEROSOT KETARA'
                        : 'RAPIDLY DIMINISHING'
                      : trendAnalysis.velocity === 'diminishing_moderate'
                      ? isMalay
                        ? 'Intensiti Beransur Pulih'
                        : 'Diminishing Bloom'
                      : isMalay
                        ? 'Keamatan Stabil'
                        : 'Stable Intensity'}
                  </span>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-400 mt-0.5">
              {isMalay
                ? `Visualisasi keamatan ledakan alga merentasi masa untuk mengesan permulaan mendadak atau tempoh reda.`
                : `Time-series trajectory tracking sudden bloom intensification or subsiding conditions across ${
                    currentArea?.name || 'monitored Malaysian waters'
                  }.`}
            </p>
          </div>
        </div>

        {/* Action Controls & Window Filters */}
        <div className="flex items-center gap-2 flex-wrap self-end md:self-auto">
          {/* 3-Day Predictive Forecast Overlay Toggle */}
          <button
            onClick={() => setShowForecast(!showForecast)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all ${
              showForecast
                ? 'bg-indigo-500/25 text-indigo-300 border-indigo-400 shadow-sm shadow-indigo-500/20'
                : 'bg-slate-800/80 text-slate-400 border-slate-700 hover:text-slate-200'
            }`}
            title="Toggle 3-day short-term predictive forecast overlay (+1d, +2d, +3d projection with confidence band)"
          >
            <Sparkles className="w-3 h-3 text-indigo-400" />
            <span className="font-bold">{isMalay ? 'Unjuran 3-Hari' : '3-Day Forecast'}</span>
          </button>

          {/* Driver Overlay Toggle */}
          <button
            onClick={() => setShowDriverOverlay(!showDriverOverlay)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all ${
              showDriverOverlay
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400'
                : 'bg-slate-800/80 text-slate-400 border-slate-700 hover:text-slate-200'
            }`}
            title="Toggle secondary drivers (Chlorophyll-a & SST Anomaly overlay)"
          >
            <Layers className="w-3 h-3" />
            <span className="hidden sm:inline">Drivers</span>
          </button>

          {/* Threshold Bands Toggle */}
          <button
            onClick={() => setShowThresholdBands(!showThresholdBands)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all ${
              showThresholdBands
                ? 'bg-amber-500/20 text-amber-300 border-amber-400/60'
                : 'bg-slate-800/80 text-slate-400 border-slate-700 hover:text-slate-200'
            }`}
            title="Toggle Watch / Warning / High Risk threshold color zones"
          >
            <AlertTriangle className="w-3 h-3" />
            <span className="hidden sm:inline">{isMalay ? 'Zon Ambang' : 'Thresholds'}</span>
          </button>

          {/* Time Window Selector (30d / 60d / 90d) */}
          <div className="flex bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-xs">
            <button
              onClick={() => setWindowDays(30)}
              className={`px-2.5 py-1 rounded font-semibold transition-all ${
                windowDays === 30
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              30d
            </button>
            <button
              onClick={() => setWindowDays(60)}
              className={`px-2.5 py-1 rounded font-semibold transition-all ${
                windowDays === 60
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              60d
            </button>
            <button
              onClick={() => setWindowDays(90)}
              className={`px-2.5 py-1 rounded font-semibold transition-all ${
                windowDays === 90
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              90d
            </button>
          </div>

          {/* Expand Fullscreen Button */}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 border border-slate-700 transition-colors"
            title={isExpanded ? 'Collapse' : 'Expand full width'}
          >
            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* KPI Stats Ribbon Skeleton while loading */}
      {loading && !trendAnalysis && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-2.5 h-20 animate-pulse flex flex-col justify-between">
              <div className="h-2.5 w-16 bg-slate-800 rounded" />
              <div className="h-6 w-12 bg-slate-800/90 rounded mt-1" />
              <div className="h-2 w-20 bg-slate-800/60 rounded" />
            </div>
          ))}
        </div>
      )}

      {/* KPI Stats Ribbon (Last 60 Days Intensity Snapshot) */}
      {trendAnalysis && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs">
          {/* Latest Risk Score */}
          <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 flex flex-col justify-between">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">
              {isMalay ? 'Skor Semasa' : 'Latest Score'}
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span
                className={`text-xl font-black font-mono ${
                  trendAnalysis.latestScore >= thresholds.scoreHighRisk
                    ? 'text-rose-400'
                    : trendAnalysis.latestScore >= thresholds.scoreWarning
                    ? 'text-orange-400'
                    : trendAnalysis.latestScore >= thresholds.scoreWatch
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
              >
                {trendAnalysis.latestScore}
              </span>
              <span className="text-[10px] text-slate-500 font-mono">/ 100</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">
              {trendAnalysis.latestDate}
            </span>
          </div>

          {/* 7-Day Velocity Delta (Sharpening / Diminishing) */}
          <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 flex flex-col justify-between">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">
              {isMalay ? 'Perubahan 7-Hari' : '7-Day Delta'}
            </span>
            <div className="flex items-center gap-1.5 mt-1">
              {trendAnalysis.delta7d > 0 ? (
                <TrendingUp className="w-4 h-4 text-rose-400" />
              ) : trendAnalysis.delta7d < 0 ? (
                <TrendingDown className="w-4 h-4 text-emerald-400" />
              ) : (
                <Minus className="w-4 h-4 text-slate-400" />
              )}
              <span
                className={`text-xl font-black font-mono ${
                  trendAnalysis.delta7d > 5
                    ? 'text-rose-400'
                    : trendAnalysis.delta7d < -5
                    ? 'text-emerald-400'
                    : 'text-slate-300'
                }`}
              >
                {trendAnalysis.delta7d > 0 ? `+${trendAnalysis.delta7d}` : trendAnalysis.delta7d}
              </span>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">
              {trendAnalysis.delta7d > 0
                ? isMalay ? 'Menajam (+Intensiti)' : 'Sharpening (+bloom)'
                : trendAnalysis.delta7d < 0
                ? isMalay ? 'Merosot (-Intensiti)' : 'Diminishing (-bloom)'
                : isMalay ? 'Tiada perubahan' : 'No net change'}
            </span>
          </div>

          {/* Peak Intensity in Window */}
          <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 flex flex-col justify-between">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">
              {isMalay ? 'Kemuncak Skor' : 'Peak Score'}
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-xl font-black font-mono text-white">
                {trendAnalysis.maxScore}
              </span>
              <span className="text-[10px] text-slate-500 font-mono">/ 100</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">
              {isMalay ? 'Pada' : 'on'} {trendAnalysis.maxDate}
            </span>
          </div>

          {/* 60-Day Average Score */}
          <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 flex flex-col justify-between">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">
              {isMalay ? 'Purata Tingkap' : 'Window Mean'}
            </span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-xl font-black font-mono text-cyan-400">
                {trendAnalysis.avgScore}
              </span>
              <span className="text-[10px] text-slate-500 font-mono">/ 100</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono mt-0.5">
              {chartData.length} {isMalay ? 'hari rekod' : 'recorded days'}
            </span>
          </div>

          {/* High Risk Days Count */}
          <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 flex flex-col justify-between">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">
              {isMalay ? 'Hari Risiko Tinggi' : 'High Risk Days'}
            </span>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span
                className={`text-xl font-black font-mono ${
                  trendAnalysis.highRiskCount > 0 ? 'text-rose-400' : 'text-slate-400'
                }`}
              >
                {trendAnalysis.highRiskCount}
              </span>
              <span className="text-[10px] text-slate-500">
                ({trendAnalysis.warningCount} {isMalay ? 'amaran' : 'warn'})
              </span>
            </div>
            <span className="text-[10px] text-slate-500">
              &gt; {thresholds.scoreHighRisk} pts
            </span>
          </div>

          {/* Bloom Alert Trajectory Interpretation */}
          <div className="bg-gradient-to-br from-slate-950 to-slate-900 border border-cyan-900/40 rounded-xl p-2.5 flex flex-col justify-between col-span-2 sm:col-span-4 lg:col-span-1">
            <span className="text-[10px] text-cyan-400 uppercase font-semibold flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-cyan-400" />
              {isMalay ? 'Status Trajektori' : 'Trajectory Status'}
            </span>
            <div className="text-xs font-bold text-slate-200 mt-1 leading-tight">
              {trendAnalysis.latestScore >= thresholds.scoreHighRisk
                ? isMalay ? 'Krisis Aktif' : 'Active Peak Bloom'
                : trendAnalysis.delta7d >= 10
                ? isMalay ? 'Amaran Awal Menajam' : 'Sharpening Alert'
                : trendAnalysis.delta7d <= -10
                ? isMalay ? 'Sedang Reda' : 'Subsiding Bloom'
                : isMalay ? 'Tiada Anomali Ketara' : 'Stable Conditions'}
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5">
              {trendAnalysis.slope > 0 ? '↗' : trendAnalysis.slope < 0 ? '↘' : '→'}{' '}
              {Math.abs(trendAnalysis.slope).toFixed(2)} pts/day
            </span>
          </div>
        </div>
      )}

      {/* 3-Day Predictive Forecast Overlay Intelligence Panel */}
      {showForecast && forecastResult && (
        <div className="bg-gradient-to-r from-indigo-950/60 via-slate-900/90 to-purple-950/50 border border-indigo-500/40 rounded-xl p-3 shadow-inner">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-indigo-900/60 pb-2 mb-2.5">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                <Compass className="w-4 h-4 text-indigo-400" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    {isMalay ? 'Unjuran Ramalan Jangka Pendek 3-Hari' : '3-Day Short-Term Predictive Forecast'}
                  </span>
                  <span
                    className={`px-2 py-0.2 rounded-full text-[10px] font-bold border ${
                      forecastResult.overallOutlook === 'sharpening'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                        : forecastResult.overallOutlook === 'diminishing'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                        : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/50'
                    }`}
                  >
                    {forecastResult.overallOutlook === 'sharpening'
                      ? isMalay
                        ? 'MENAJAM (INTENSIFIKASI)'
                        : 'SHARPENING INTENSITY'
                      : forecastResult.overallOutlook === 'diminishing'
                      ? isMalay
                        ? 'BERANSUR REDA'
                        : 'SUBSIDING OUTLOOK'
                      : isMalay
                      ? 'TRAJEKTORI STABIL'
                      : 'STABLE OUTLOOK'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-300 mt-0.5">
                  {isMalay ? forecastResult.methodologyBM : forecastResult.methodology}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto text-[11px] font-mono shrink-0">
              <span className="text-slate-400">
                {isMalay ? 'Keyakinan Model:' : 'Model Confidence:'}
              </span>
              <span className="px-2 py-0.5 rounded bg-indigo-950/80 border border-indigo-600/40 text-indigo-300 font-bold">
                {isMalay ? forecastResult.confidenceRatingBM : forecastResult.confidenceRating}
              </span>
            </div>
          </div>

          {/* 3 Step Day Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {forecastResult.forecastDays.map((fDay) => {
              const delta = fDay.predictedScore - forecastResult.baseScore;
              let scoreColor = 'text-emerald-400';
              if (fDay.predictedScore >= thresholds.scoreHighRisk) scoreColor = 'text-rose-400';
              else if (fDay.predictedScore >= thresholds.scoreWarning) scoreColor = 'text-orange-400';
              else if (fDay.predictedScore >= thresholds.scoreWatch) scoreColor = 'text-amber-400';

              return (
                <div
                  key={fDay.dayOffset}
                  className="bg-slate-950/80 border border-indigo-900/60 hover:border-indigo-500/50 rounded-lg p-2.5 transition-all text-xs flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-1">
                    <span className="font-bold text-slate-200 flex items-center gap-1 text-[11px]">
                      <Sparkles className="w-3 h-3 text-indigo-400" />
                      {isMalay ? `Hari +${fDay.dayOffset}` : `Day +${fDay.dayOffset}`} ({fDay.date.slice(5)})
                    </span>
                    <span
                      className={`font-mono font-bold text-[10px] px-1.5 py-0.2 rounded border ${
                        delta > 0
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                          : delta < 0
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta} pts
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase">
                        {isMalay ? 'Unjuran Skor' : 'Projected Score'}
                      </div>
                      <div className="flex items-baseline gap-1 mt-0.5">
                        <span className={`text-xl font-black font-mono ${scoreColor}`}>
                          {fDay.predictedScore}
                        </span>
                        <span className="text-[10px] text-slate-500">/ 100</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] text-slate-500 uppercase">80% Range</div>
                      <div className="font-mono text-[11px] text-indigo-300">
                        {fDay.lowerConfidence} – {fDay.upperConfidence}
                      </div>
                    </div>
                  </div>

                  {/* Multi-parameter drivers snapshot */}
                  <div className="grid grid-cols-2 gap-1 text-[10px] bg-slate-900/60 p-1.5 rounded border border-slate-800/80 font-mono">
                    <div className="text-emerald-400 truncate" title="Projected Chlorophyll-a">
                      🌱 {fDay.predictedChla} mg/m³
                    </div>
                    <div className="text-sky-400 truncate" title="Projected SST Anomaly">
                      🌡️ {fDay.predictedSstAnomaly > 0 ? `+${fDay.predictedSstAnomaly}` : fDay.predictedSstAnomaly}°C
                    </div>
                    <div className="text-amber-400 truncate" title="Projected Wind Speed">
                      💨 {fDay.predictedWindSpeed} m/s
                    </div>
                    <div className="text-blue-400 truncate" title="Projected Rainfall">
                      🌧️ {fDay.predictedRain} mm
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-400 italic line-clamp-2">
                    {isMalay ? fDay.summaryNoteBM : fDay.summaryNote}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Recharts Line Chart Container */}
      <div className="h-64 sm:h-72 md:h-80 w-full relative">
        {loading || chartData.length === 0 ? (
          <div className="h-full w-full flex flex-col items-center justify-center bg-slate-950/60 rounded-xl border border-slate-800/80 p-6 relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(#06b6d4_1px,transparent_1px)] [background-size:20px_20px] opacity-15 animate-pulse" />
            <div className="relative z-10 flex flex-col items-center text-center max-w-md space-y-3">
              <div className="p-3 bg-cyan-950/90 rounded-2xl border border-cyan-800/70 shadow-lg shadow-cyan-950/60">
                <RefreshCw className="w-6 h-6 text-cyan-400 animate-spin" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white tracking-wide">
                  {isMalay ? 'Memuatkan Data Trend Risiko...' : 'Loading Risk Score Trend...'}
                </h4>
                <p className="text-xs text-slate-400 mt-1">
                  {isMalay
                    ? 'Sistem sedang memproses data klorofil satelit, anomali suhu laut & unjuran 60-hari. Sila tunggu sebentar...'
                    : 'Processing satellite chlorophyll, SST anomalies & 60-day trajectory. Please wait...'}
                </p>
              </div>
              <div className="w-56 h-1.5 bg-slate-800/80 rounded-full overflow-hidden p-0.5">
                <div className="h-full w-24 bg-gradient-to-r from-cyan-500 via-sky-400 to-cyan-500 rounded-full animate-pulse" />
              </div>
            </div>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 10, right: 15, left: -15, bottom: 5 }}
            onClick={(e: any) => {
              if (e && e.activePayload && e.activePayload.length && onSelectDate) {
                const clickedDate = e.activePayload[0].payload.date;
                onSelectDate(clickedDate);
              }
            }}
          >
            <defs>
              {/* Linear gradient for risk score area under line */}
              <linearGradient id="riskScoreAreaGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
              </linearGradient>

              {/* High risk accent gradient */}
              <linearGradient id="highRiskAccentGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
              </linearGradient>

              {/* 3-day forecast area gradient */}
              <linearGradient id="forecastAreaGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#818cf8" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
              </linearGradient>

              {/* 80% CI confidence band gradient */}
              <linearGradient id="forecastCiGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#a5b4fc" stopOpacity={0.2} />
                <stop offset="100%" stopColor="#6366f1" stopOpacity={0.08} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.8} />

            <XAxis
              dataKey="date"
              stroke="#64748b"
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              tickFormatter={(val: string) => val.slice(5)} // MM-DD
              minTickGap={20}
            />

            <YAxis
              stroke="#64748b"
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              domain={[0, 100]}
              ticks={[0, 20, 35, 60, 80, 100]}
            />

            <Tooltip content={<CustomTooltip />} />

            {/* Threshold Reference Bands (Normal, Watch, Warning, High Risk) */}
            {showThresholdBands && (
              <>
                {/* Watch Zone Band (35 - 60) */}
                <ReferenceArea
                  y1={thresholds.scoreWatch}
                  y2={thresholds.scoreWarning}
                  fill="#eab308"
                  fillOpacity={0.06}
                  strokeOpacity={0}
                />
                {/* Warning Zone Band (60 - 80) */}
                <ReferenceArea
                  y1={thresholds.scoreWarning}
                  y2={thresholds.scoreHighRisk}
                  fill="#f97316"
                  fillOpacity={0.09}
                  strokeOpacity={0}
                />
                {/* High Risk Critical Zone Band (80 - 100) */}
                <ReferenceArea
                  y1={thresholds.scoreHighRisk}
                  y2={100}
                  fill="#ef4444"
                  fillOpacity={0.14}
                  strokeOpacity={0}
                />

                {/* Score Watch Line (35) */}
                <ReferenceLine
                  y={thresholds.scoreWatch}
                  stroke="#eab308"
                  strokeDasharray="4 4"
                  strokeWidth={1}
                  label={{
                    value: `Watch (${thresholds.scoreWatch})`,
                    position: 'insideRight',
                    fill: '#eab308',
                    fontSize: 10,
                  }}
                />

                {/* Score Warning Line (60) */}
                <ReferenceLine
                  y={thresholds.scoreWarning}
                  stroke="#ea580c"
                  strokeDasharray="4 4"
                  strokeWidth={1}
                  label={{
                    value: `Warning (${thresholds.scoreWarning})`,
                    position: 'insideRight',
                    fill: '#ea580c',
                    fontSize: 10,
                  }}
                />

                {/* Score High Risk Line (80) */}
                <ReferenceLine
                  y={thresholds.scoreHighRisk}
                  stroke="#e11d48"
                  strokeDasharray="3 3"
                  strokeWidth={1.5}
                  label={{
                    value: `High Risk (${thresholds.scoreHighRisk})`,
                    position: 'insideRight',
                    fill: '#e11d48',
                    fontSize: 10,
                  }}
                />
              </>
            )}

            {/* Current Selected Date Marker */}
            {activeFocusDate && (
              <ReferenceLine
                x={activeFocusDate}
                stroke="#38bdf8"
                strokeWidth={2}
                strokeDasharray="2 2"
                label={{
                  value: isMalay ? 'Dipilih' : 'Selected',
                  position: 'top',
                  fill: '#38bdf8',
                  fontSize: 10,
                }}
              />
            )}

            {/* Area under Historical Risk Score */}
            <Area
              type="monotone"
              dataKey="riskScore"
              fill="url(#riskScoreAreaGradient)"
              stroke="none"
              isAnimationActive={true}
            />

            {/* 3-Day Forecast 80% Confidence Interval Band (Upper to Lower) */}
            {showForecast && (
              <>
                <Area
                  type="monotone"
                  dataKey="confidenceRange"
                  name={isMalay ? 'Sela Keyakinan 80%' : '80% Confidence Interval'}
                  fill="url(#forecastCiGradient)"
                  stroke="#818cf8"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                  strokeOpacity={0.6}
                  isAnimationActive={true}
                />
                <Area
                  type="monotone"
                  dataKey="forecastScore"
                  fill="url(#forecastAreaGradient)"
                  stroke="none"
                  isAnimationActive={true}
                />
              </>
            )}

            {/* Forecast Origin Demarcation Line */}
            {showForecast && forecastResult && (
              <ReferenceLine
                x={forecastResult.baseDate}
                stroke="#818cf8"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                label={{
                  value: isMalay ? 'Garis Mula Ramalan' : 'Forecast Start',
                  position: 'insideTopLeft',
                  fill: '#a5b4fc',
                  fontSize: 10,
                  fontWeight: 'bold',
                }}
              />
            )}

            {/* Primary Risk Score Line (Historical Observed) */}
            <Line
              type="monotone"
              dataKey="riskScore"
              name={isMalay ? 'Skor Risiko Dicerap' : 'Observed Risk Score'}
              unit="/100"
              stroke="#06b6d4"
              strokeWidth={2.5}
              dot={(props: any) => {
                const { cx, cy, payload } = props;
                if (!cx || !cy || payload.riskScore == null || payload.isForecast) return <React.Fragment key={props.key} />;

                const isSelected = payload.date === activeFocusDate;
                const isHigh = payload.riskScore >= thresholds.scoreHighRisk;
                const isWarn = payload.riskScore >= thresholds.scoreWarning && !isHigh;
                const isWatch = payload.riskScore >= thresholds.scoreWatch && !isWarn && !isHigh;
                const hasEvent = payload.hasValidationEvent;

                let fillColor = '#06b6d4';
                if (isHigh) fillColor = '#f43f5e';
                else if (isWarn) fillColor = '#f97316';
                else if (isWatch) fillColor = '#eab308';
                else fillColor = '#10b981';

                return (
                  <g key={`dot-${payload.date}`} className="cursor-pointer">
                    {/* Ring if in-situ confirmed sampling event occurred on this day */}
                    {hasEvent && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={8}
                        fill="none"
                        stroke="#f43f5e"
                        strokeWidth={2}
                        className="animate-ping opacity-60"
                      />
                    )}
                    {isSelected && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={7}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={2.5}
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 4.5 : hasEvent ? 4.5 : 2.5}
                      fill={fillColor}
                      stroke="#0f172a"
                      strokeWidth={1.5}
                    />
                  </g>
                );
              }}
              activeDot={{
                r: 6,
                fill: '#22d3ee',
                stroke: '#ffffff',
                strokeWidth: 2,
              }}
            />

            {/* 3-Day Short-Term Predictive Forecast Line (Dashed Indigo Overlay) */}
            {showForecast && (
              <Line
                type="monotone"
                dataKey="forecastScore"
                name={isMalay ? 'Unjuran Ramalan (+1-3 Hari)' : 'Predictive Forecast (+1-3 Days)'}
                unit="/100"
                stroke="#818cf8"
                strokeWidth={2.5}
                strokeDasharray="5 4"
                connectNulls={false}
                dot={(props: any) => {
                  const { cx, cy, payload } = props;
                  if (!cx || !cy || payload.forecastScore == null || !payload.isForecast) {
                    return <React.Fragment key={props.key} />;
                  }

                  const isHigh = payload.forecastScore >= thresholds.scoreHighRisk;
                  const isWarn = payload.forecastScore >= thresholds.scoreWarning && !isHigh;
                  const isWatch = payload.forecastScore >= thresholds.scoreWatch && !isWarn && !isHigh;

                  let markerColor = '#818cf8';
                  if (isHigh) markerColor = '#f43f5e';
                  else if (isWarn) markerColor = '#fb923c';
                  else if (isWatch) markerColor = '#facc15';

                  return (
                    <g key={`forecast-dot-${payload.date}`} className="cursor-pointer">
                      {/* Pulsing ring for high risk forecasted peaks */}
                      {isHigh && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={9}
                          fill="none"
                          stroke="#f43f5e"
                          strokeWidth={2}
                          strokeDasharray="2 2"
                          className="animate-spin"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={5}
                        fill={markerColor}
                        stroke="#1e1b4b"
                        strokeWidth={2}
                      />
                      <circle cx={cx} cy={cy} r={2} fill="#ffffff" />
                    </g>
                  );
                }}
                activeDot={{
                  r: 7,
                  fill: '#a5b4fc',
                  stroke: '#ffffff',
                  strokeWidth: 2,
                }}
              />
            )}

            {/* Optional Drivers Overlay for multi-parameter correlation */}
            {showDriverOverlay && (
              <>
                <Line
                  type="monotone"
                  dataKey="chlaMedian"
                  name="Chlorophyll-a"
                  unit="mg/m³"
                  stroke="#10b981"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="windSpeedMean"
                  name="Wind Speed"
                  unit="m/s"
                  stroke="#fbbf24"
                  strokeWidth={1.2}
                  dot={false}
                />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
        )}
      </div>

      {/* Legend & Interactive Guidance Footer */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs text-slate-400 border-t border-slate-800/80 pt-3">
        {/* Risk Level Color Keys */}
        <div className="flex items-center gap-3 flex-wrap text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
            <span>Normal (&lt;{thresholds.scoreWatch})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
            <span>Watch ({thresholds.scoreWatch}–{thresholds.scoreWarning - 1})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" />
            <span>Warning ({thresholds.scoreWarning}–{thresholds.scoreHighRisk - 1})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block animate-pulse" />
            <span>High Risk (&ge;{thresholds.scoreHighRisk})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border border-rose-500 ring-2 ring-rose-500/40 inline-block" />
            <span>In-situ Sampling Event</span>
          </div>
          {showForecast && (
            <>
              <div className="flex items-center gap-1.5 border-l border-slate-700 pl-3">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-indigo-400 inline-block" />
                <span className="text-indigo-300 font-semibold">{isMalay ? 'Unjuran Ramalan (+1-3 Hari)' : 'Forecast (+1-3d)'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-2 bg-indigo-500/20 border border-indigo-400/40 rounded-sm inline-block" />
                <span className="text-indigo-300/80">{isMalay ? 'Sela Keyakinan 80%' : '80% CI Band'}</span>
              </div>
            </>
          )}
        </div>

        {/* User Interaction Cue */}
        <div className="flex items-center gap-1 text-[11px] text-cyan-400 font-medium">
          <span>{isMalay ? 'Klik mana-mana titik untuk semak tarikh' : 'Click any point on line to jump map timeline'}</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </div>
  );
};
