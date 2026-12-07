import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { AreaConfig, DailyIndicator, Language, RiskThresholds, RiskWeights } from '../types/hab';
import {
  Calendar,
  AlertTriangle,
  Sun,
  CloudRain,
  Wind,
  TrendingUp,
  Info,
  Maximize2,
  Minimize2,
  Filter,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

interface SeasonalRiskLineChartProps {
  indicators: DailyIndicator[];
  currentArea: AreaConfig;
  thresholds: RiskThresholds;
  weights: RiskWeights;
  lang: Language;
  className?: string;
  isCompact?: boolean;
}

interface MonthlyAggregate {
  monthKey: string; // YYYY-MM
  monthLabel: string; // 'Jan 2026'
  monthShort: string; // 'Jan'
  daysCount: number;
  validDaysCount: number;
  cloudDaysCount: number;
  avgRiskScore: number;
  maxRiskScore: number;
  highRiskDays: number;
  warningDays: number;
  watchDays: number;
  normalDays: number;
  avgChla: number | null;
  avgSst: number | null;
  totalRain: number;
  stagnantWindDays: number;
  predominantSeason: string;
  seasonCategory: 'NE Monsoon' | 'Inter-monsoon 1' | 'SW Monsoon' | 'Inter-monsoon 2';
}

const MONTH_NAMES_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const MONTH_NAMES_BM = [
  'Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun',
  'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'
];

export const SeasonalRiskLineChart: React.FC<SeasonalRiskLineChartProps> = ({
  indicators,
  currentArea,
  thresholds,
  weights,
  lang,
  className = '',
  isCompact = false,
}) => {
  const isMalay = lang === 'bm';
  const [viewMode, setViewMode] = useState<'daily' | 'monthly'>('monthly');
  const [metricMode, setMetricMode] = useState<'score' | 'risk_days' | 'multi_driver'>('score');
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  // Group and aggregate indicators by calendar month (covering past 365 days / available range)
  const monthlyData = useMemo<MonthlyAggregate[]>(() => {
    if (!indicators || indicators.length === 0) return [];

    const map = new Map<string, {
      monthKey: string;
      items: DailyIndicator[];
    }>();

    indicators.forEach((ind) => {
      const monthKey = ind.date.slice(0, 7); // '2026-04'
      if (!map.has(monthKey)) {
        map.set(monthKey, { monthKey, items: [] });
      }
      map.get(monthKey)!.items.push(ind);
    });

    const monthKeys = Array.from(map.keys()).sort();

    return monthKeys.map((key) => {
      const { items } = map.get(key)!;
      const parts = key.split('-');
      const monthIndex = parseInt(parts[1], 10) - 1;
      const year = parts[0];
      const mName = isMalay ? MONTH_NAMES_BM[monthIndex] : MONTH_NAMES_EN[monthIndex];
      const monthLabel = `${mName} '${year.slice(2)}`;
      const monthShort = mName;

      // Identify Southeast Asia / Johor monsoon season
      let seasonCategory: MonthlyAggregate['seasonCategory'] = 'SW Monsoon';
      let predominantSeason = isMalay ? 'Monsun Barat Daya (Jun-Sep)' : 'Southwest Monsoon (Jun-Sep)';
      if (monthIndex === 10 || monthIndex === 11 || monthIndex === 0 || monthIndex === 1) {
        seasonCategory = 'NE Monsoon';
        predominantSeason = isMalay ? 'Monsun Timur Laut (Nov-Feb - Basah)' : 'Northeast Monsoon (Nov-Feb - Wet & Cloud)';
      } else if (monthIndex === 2 || monthIndex === 3 || monthIndex === 4) {
        seasonCategory = 'Inter-monsoon 1';
        predominantSeason = isMalay ? 'Peralihan Monsun 1 (Mac-Mei - Panas & Tenang)' : 'Inter-monsoon 1 (Mar-May - Warm & Stagnant)';
      } else if (monthIndex === 8 || monthIndex === 9) {
        seasonCategory = 'Inter-monsoon 2';
        predominantSeason = isMalay ? 'Peralihan Monsun 2 (Sep-Okt - Ribut Petir)' : 'Inter-monsoon 2 (Sep-Oct - Thunderstorms)';
      }

      let scoreSum = 0;
      let scoreCount = 0;
      let maxScore = 0;
      let highRiskDays = 0;
      let warningDays = 0;
      let watchDays = 0;
      let normalDays = 0;
      let cloudDays = 0;
      let chlaSum = 0;
      let chlaCount = 0;
      let sstSum = 0;
      let sstCount = 0;
      let totalRain = 0;
      let stagnantWindDays = 0;

      items.forEach((item) => {
        if (item.isInsufficientData) {
          cloudDays += 1;
        } else {
          if (item.riskScore != null) {
            scoreSum += item.riskScore;
            scoreCount += 1;
            if (item.riskScore > maxScore) maxScore = item.riskScore;
          }
          if (item.riskLevel === 'high_risk') highRiskDays += 1;
          else if (item.riskLevel === 'warning') warningDays += 1;
          else if (item.riskLevel === 'watch') watchDays += 1;
          else normalDays += 1;
        }

        if (item.chlaMedian != null) {
          chlaSum += item.chlaMedian;
          chlaCount += 1;
        }
        if (item.sstMedian != null) {
          sstSum += item.sstMedian;
          sstCount += 1;
        }
        if (item.rainDaily != null) {
          totalRain += item.rainDaily;
        }
        if (item.windSpeedMean != null && item.windSpeedMean < thresholds.windStagnationThreshold) {
          stagnantWindDays += 1;
        }
      });

      const avgRiskScore = scoreCount > 0 ? Number((scoreSum / scoreCount).toFixed(1)) : 0;
      const avgChla = chlaCount > 0 ? Number((chlaSum / chlaCount).toFixed(2)) : null;
      const avgSst = sstCount > 0 ? Number((sstSum / sstCount).toFixed(2)) : null;

      return {
        monthKey: key,
        monthLabel,
        monthShort,
        daysCount: items.length,
        validDaysCount: scoreCount,
        cloudDaysCount: cloudDays,
        avgRiskScore,
        maxRiskScore: maxScore,
        highRiskDays,
        warningDays,
        watchDays,
        normalDays,
        avgChla,
        avgSst,
        totalRain: Number(totalRain.toFixed(0)),
        stagnantWindDays,
        predominantSeason,
        seasonCategory,
      };
    });
  }, [indicators, isMalay, thresholds.windStagnationThreshold]);

  // Identify highest risk months
  const seasonalStats = useMemo(() => {
    if (monthlyData.length === 0) return null;

    // Sort to find month with highest average risk score
    const byAvg = [...monthlyData].sort((a, b) => b.avgRiskScore - a.avgRiskScore);
    const highestAvgMonth = byAvg[0];

    // Find month with most alert days (warning + high risk)
    const byAlertDays = [...monthlyData].sort(
      (a, b) => (b.highRiskDays + b.warningDays) - (a.highRiskDays + a.warningDays)
    );
    const mostAlertMonth = byAlertDays[0];

    // Total counts
    const totalHighRisk = monthlyData.reduce((acc, m) => acc + m.highRiskDays, 0);
    const totalWarning = monthlyData.reduce((acc, m) => acc + m.warningDays, 0);
    const totalWatch = monthlyData.reduce((acc, m) => acc + m.watchDays, 0);

    return {
      highestAvgMonth,
      mostAlertMonth,
      totalHighRisk,
      totalWarning,
      totalWatch,
    };
  }, [monthlyData]);

  // Daily timeline data for detailed 365-day line view
  const dailyTimelineData = useMemo(() => {
    if (!indicators || indicators.length === 0) return [];
    return indicators.map((ind) => {
      const monthIndex = parseInt(ind.date.slice(5, 7), 10) - 1;
      const isWarmIntermonsoon = monthIndex === 3 || monthIndex === 4;
      return {
        date: ind.date,
        shortDate: ind.date.slice(5), // MM-DD
        riskScore: ind.riskScore,
        chlaZScore: ind.chlaZScore,
        chlaMedian: ind.chlaMedian,
        sstAnomaly: ind.sstAnomaly,
        sstMedian: ind.sstMedian,
        rain7DaySum: ind.rain7DaySum,
        riskLevel: ind.riskLevel,
        isInsufficientData: ind.isInsufficientData,
        isWarmIntermonsoon,
      };
    });
  }, [indicators]);

  return (
    <div
      className={`bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-4 text-slate-200 transition-all ${
        isExpanded ? 'fixed inset-4 z-50 overflow-y-auto bg-slate-950/98 border-cyan-500/50 shadow-2xl p-6' : ''
      } ${className}`}
    >
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-cyan-950/60 border border-cyan-800/80 text-cyan-400">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white tracking-wide">
                {isMalay ? 'Variasi Bermusim & Bulan Berisiko Tinggi' : 'Seasonal Risk Variability (Past 365 Days)'}
              </h3>
              <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800/60">
                {indicators.length} {isMalay ? 'hari cerapan' : 'daily records'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {isMalay
                ? `Menganalisis kitaran monsun tahunan & mengenal pasti bulan berisiko tinggi bagi zon ${currentArea.nameBM || currentArea.name}`
                : `Analyzing annual monsoon patterns & identifying high-risk bloom months for ${currentArea.name}`}
            </p>
          </div>
        </div>

        {/* Action buttons & toggle */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          {/* Mode Selector */}
          <div className="inline-flex rounded-lg bg-slate-950 p-1 border border-slate-800 text-xs">
            <button
              onClick={() => setViewMode('monthly')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                viewMode === 'monthly'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {isMalay ? 'Bulan (Purata & Puncak)' : 'Monthly Profile'}
            </button>
            <button
              onClick={() => setViewMode('daily')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                viewMode === 'daily'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {isMalay ? 'Garis Harian (365 Hari)' : 'Daily 365d Line'}
            </button>
          </div>

          {viewMode === 'monthly' && (
            <div className="inline-flex rounded-lg bg-slate-950 p-1 border border-slate-800 text-xs">
              <button
                onClick={() => setMetricMode('score')}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                  metricMode === 'score'
                    ? 'bg-slate-700 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Risk score trajectory (0-100)"
              >
                {isMalay ? 'Skor Risiko' : 'Risk Score (0-100)'}
              </button>
              <button
                onClick={() => setMetricMode('risk_days')}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                  metricMode === 'risk_days'
                    ? 'bg-slate-700 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Number of Watch / Warning / High Risk days per month"
              >
                {isMalay ? 'Kekerapan Hari Amaran' : 'Alert Day Count'}
              </button>
              <button
                onClick={() => setMetricMode('multi_driver')}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                  metricMode === 'multi_driver'
                    ? 'bg-slate-700 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Compare Chl-a, SST, and Rainfall drivers"
              >
                {isMalay ? 'Pendorong Bio-Fizikal' : 'Bio-Physical Drivers'}
              </button>
            </div>
          )}

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors"
            title={isExpanded ? 'Minimize' : 'Expand full screen'}
          >
            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Summary KPI Badges: High Risk Months Identification */}
      {seasonalStats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* High-Risk Month KPI */}
          <div className="bg-rose-950/40 border border-rose-800/70 rounded-xl p-3 flex items-start gap-3">
            <div className="p-2 rounded-lg bg-rose-900/60 text-rose-300 shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-rose-300 uppercase tracking-wider">
                {isMalay ? 'Bulan Risiko Tertinggi' : 'Peak Risk Month'}
              </div>
              <div className="text-base font-bold text-white mt-0.5 flex items-baseline gap-1.5">
                <span>{seasonalStats.highestAvgMonth.monthLabel}</span>
                <span className="text-xs text-rose-300 font-mono font-medium">
                  ({seasonalStats.highestAvgMonth.avgRiskScore} avg / {seasonalStats.highestAvgMonth.maxRiskScore} max)
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                {seasonalStats.highestAvgMonth.predominantSeason}
              </p>
            </div>
          </div>

          {/* Most Alert Days Month */}
          <div className="bg-amber-950/40 border border-amber-800/70 rounded-xl p-3 flex items-start gap-3">
            <div className="p-2 rounded-lg bg-amber-900/60 text-amber-300 shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider">
                {isMalay ? 'Hari Amaran Terbanyak' : 'Most Alert Days'}
              </div>
              <div className="text-base font-bold text-white mt-0.5 flex items-baseline gap-1.5">
                <span>{seasonalStats.mostAlertMonth.monthLabel}</span>
                <span className="text-xs text-amber-300 font-mono font-medium">
                  {seasonalStats.mostAlertMonth.highRiskDays + seasonalStats.mostAlertMonth.warningDays} {isMalay ? 'hari amaran' : 'warn/high days'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {seasonalStats.mostAlertMonth.highRiskDays} {isMalay ? 'Tinggi' : 'High'}, {seasonalStats.mostAlertMonth.warningDays} {isMalay ? 'Amaran' : 'Warn'}
              </p>
            </div>
          </div>

          {/* Inter-monsoon Warming Note */}
          <div className="bg-cyan-950/40 border border-cyan-800/70 rounded-xl p-3 flex items-start gap-3">
            <div className="p-2 rounded-lg bg-cyan-900/60 text-cyan-300 shrink-0">
              <Sun className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-cyan-300 uppercase tracking-wider">
                {isMalay ? 'Fasa Panas Peralihan' : 'Inter-Monsoon Warmth'}
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                {isMalay ? 'Mac – Mei (SST Puncak & Angin Pegun)' : 'March – May (Peak SST & Calm)'}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isMalay ? 'Suhu air laut >30°C memacu pembahagian sel dinoflagelat' : 'Sea temperatures >30°C and low wind accelerate bloom initiation'}
              </p>
            </div>
          </div>

          {/* Northeast Monsoon Wet Note */}
          <div className="bg-indigo-950/40 border border-indigo-800/70 rounded-xl p-3 flex items-start gap-3">
            <div className="p-2 rounded-lg bg-indigo-900/60 text-indigo-300 shrink-0">
              <CloudRain className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
                {isMalay ? 'Limpahan Monsun T/Laut' : 'NE Monsoon Runoff'}
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                {isMalay ? 'Nov – Feb (Hujan & Litupan Awan)' : 'Nov – Feb (Rainfall & Clouds)'}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isMalay ? 'Limpahan sungai membawa fosfat/nitrat muara' : 'High nutrient flushing downriver; highest cloud obstruction'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main Chart Visualization */}
      <div className={`w-full ${isExpanded ? 'h-[500px]' : 'h-72 sm:h-80'} bg-slate-950/80 rounded-xl p-3 border border-slate-800/90 relative`}>
        {viewMode === 'monthly' ? (
          /* MONTHLY AGGREGATED CHART */
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={monthlyData} margin={{ top: 12, right: 20, left: -10, bottom: 20 }}>
              <defs>
                <linearGradient id="riskScoreGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.1} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
              <XAxis
                dataKey="monthLabel"
                stroke="#94a3b8"
                fontSize={11}
                tickLine={{ stroke: '#475569' }}
                interval={0}
              />
              <YAxis
                stroke="#94a3b8"
                fontSize={11}
                domain={metricMode === 'score' ? [0, 100] : [0, 'auto']}
                tickLine={{ stroke: '#475569' }}
                label={{
                  value:
                    metricMode === 'score'
                      ? isMalay ? 'Skor Risiko (0-100)' : 'Risk Score (0-100)'
                      : metricMode === 'risk_days'
                      ? isMalay ? 'Bilangan Hari' : 'Days Count'
                      : isMalay ? 'Nilai Pendorong' : 'Driver Levels',
                  angle: -90,
                  position: 'insideLeft',
                  fill: '#94a3b8',
                  fontSize: 10,
                  offset: 15,
                }}
              />
              <Tooltip content={<CustomMonthlyTooltip isMalay={isMalay} metricMode={metricMode} />} />
              <Legend
                verticalAlign="top"
                align="right"
                height={30}
                iconType="circle"
                wrapperStyle={{ fontSize: '11px', color: '#cbd5e1' }}
              />

              {/* Reference Lines for Standard Alert Levels if metricMode === 'score' */}
              {metricMode === 'score' && (
                <>
                  <ReferenceLine
                    y={thresholds.scoreHighRisk}
                    stroke="#ef4444"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: isMalay ? 'Ambang Risiko Tinggi (65)' : 'High Risk Threshold (65)',
                      fill: '#ef4444',
                      fontSize: 10,
                      position: 'insideTopRight',
                    }}
                  />
                  <ReferenceLine
                    y={thresholds.scoreWarning}
                    stroke="#f59e0b"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                    label={{
                      value: isMalay ? 'Amaran (45)' : 'Warning (45)',
                      fill: '#f59e0b',
                      fontSize: 10,
                      position: 'insideTopRight',
                    }}
                  />
                  <ReferenceLine
                    y={thresholds.scoreWatch}
                    stroke="#eab308"
                    strokeDasharray="2 2"
                    strokeWidth={1}
                  />

                  {/* Monthly Average Risk Score Line */}
                  <Line
                    type="monotone"
                    dataKey="avgRiskScore"
                    name={isMalay ? 'Purata Skor Risiko Bulanan' : 'Avg Monthly Risk Score'}
                    stroke="#06b6d4"
                    strokeWidth={3}
                    dot={{ fill: '#06b6d4', r: 5, strokeWidth: 2, stroke: '#083344' }}
                    activeDot={{ r: 7, fill: '#38bdf8' }}
                  />

                  {/* Monthly Maximum Peak Score Line */}
                  <Line
                    type="monotone"
                    dataKey="maxRiskScore"
                    name={isMalay ? 'Skor Puncak Tertinggi' : 'Monthly Peak Score'}
                    stroke="#f43f5e"
                    strokeWidth={2}
                    strokeDasharray="5 3"
                    dot={{ fill: '#f43f5e', r: 4 }}
                  />
                </>
              )}

              {metricMode === 'risk_days' && (
                <>
                  <Bar
                    dataKey="highRiskDays"
                    name={isMalay ? 'Hari Risiko Tinggi' : 'High Risk Days'}
                    fill="#ef4444"
                    stackId="alertDays"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="warningDays"
                    name={isMalay ? 'Hari Amaran' : 'Warning Days'}
                    fill="#f59e0b"
                    stackId="alertDays"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="watchDays"
                    name={isMalay ? 'Hari Berjaga-jaga' : 'Watch Days'}
                    fill="#eab308"
                    stackId="alertDays"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="normalDays"
                    name={isMalay ? 'Hari Normal' : 'Normal Days'}
                    fill="#10b981"
                    stackId="alertDays"
                    radius={[4, 4, 0, 0]}
                  />
                </>
              )}

              {metricMode === 'multi_driver' && (
                <>
                  <Line
                    type="monotone"
                    dataKey="avgChla"
                    name={isMalay ? 'Purata Klorofil-a (mg/m³)' : 'Avg Chlorophyll-a (mg/m³)'}
                    stroke="#10b981"
                    strokeWidth={2.5}
                    dot={{ fill: '#10b981', r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="avgSst"
                    name={isMalay ? 'Purata SST (°C)' : 'Avg Sea Temp (°C)'}
                    stroke="#f97316"
                    strokeWidth={2.5}
                    dot={{ fill: '#f97316', r: 4 }}
                  />
                  <Bar
                    dataKey="stagnantWindDays"
                    name={isMalay ? 'Hari Angin Pegun (<3m/s)' : 'Stagnant Wind Days (<3m/s)'}
                    fill="#38bdf8"
                    opacity={0.6}
                    radius={[4, 4, 0, 0]}
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          /* DAILY 365-DAY CONTINUOUS LINE */
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={dailyTimelineData} margin={{ top: 12, right: 20, left: -10, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
              <XAxis
                dataKey="shortDate"
                stroke="#94a3b8"
                fontSize={10}
                tickLine={{ stroke: '#475569' }}
                interval={Math.max(1, Math.floor(dailyTimelineData.length / 12))}
              />
              <YAxis
                stroke="#94a3b8"
                fontSize={10}
                domain={[0, 100]}
                tickLine={{ stroke: '#475569' }}
              />
              <Tooltip content={<CustomDailyTooltip isMalay={isMalay} />} />
              <Legend
                verticalAlign="top"
                align="right"
                height={26}
                iconType="plainline"
                wrapperStyle={{ fontSize: '11px', color: '#cbd5e1' }}
              />

              <ReferenceLine
                y={thresholds.scoreHighRisk}
                stroke="#ef4444"
                strokeDasharray="3 3"
                strokeWidth={1}
                label={{
                  value: 'High Risk (65)',
                  fill: '#ef4444',
                  fontSize: 10,
                  position: 'insideTopRight',
                }}
              />
              <ReferenceLine
                y={thresholds.scoreWarning}
                stroke="#f59e0b"
                strokeDasharray="2 2"
                strokeWidth={1}
                label={{
                  value: 'Warning (45)',
                  fill: '#f59e0b',
                  fontSize: 10,
                  position: 'insideTopRight',
                }}
              />
              <ReferenceLine
                y={thresholds.scoreWatch}
                stroke="#eab308"
                strokeDasharray="2 2"
                strokeWidth={1}
              />

              <Line
                type="monotone"
                dataKey="riskScore"
                name={isMalay ? 'Skor Risiko Harian (0-100)' : 'Daily Risk Score (0-100)'}
                stroke="#06b6d4"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 6, fill: '#f43f5e', stroke: '#fff', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Seasonal Insights Breakdown & University / Fisheries Guidance */}
      <div className="bg-slate-950/60 rounded-xl p-3.5 border border-slate-800 text-xs text-slate-300">
        <div className="flex items-center gap-2 mb-2">
          <Sparkles className="w-4 h-4 text-cyan-400" />
          <span className="font-semibold text-white">
            {isMalay ? 'Korelasi Monsun Semenanjung Selatan & Analisis Risiko' : 'Monsoonal Correlation & Seasonal Risk Interpretation'}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-slate-300 text-[11px] leading-relaxed">
          <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80">
            <strong className="text-amber-300 block mb-1">
              {isMalay ? '1. Peralihan Monsun (Mac–Mei & Okt) – Puncak Keterukan' : '1. Inter-Monsoon Windows (Mar–May & Oct) – Highest Bloom Likelihood'}
            </strong>
            <p>
              {isMalay
                ? 'Semasa fasa peralihan monsun, angin perairan Johor menjadi sangat lemah dan pegun (< 3 m/s). Suhu air laut (SST) memuncak mencecah >30°C. Ketiadaan pergolakan air membolehkan dinoflagelat (seperti Karlodinium & Cochlodinium) berkumpul di lapisan atas dan membentuk ledakan.'
                : 'During the inter-monsoon periods, regional winds become weak and calm (< 3 m/s) with peak solar insolation. SST warms significantly (>30°C). Water column stratification enables flagellates to concentrate and multiply in surface layers without being dispersed.'}
            </p>
          </div>
          <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80">
            <strong className="text-indigo-300 block mb-1">
              {isMalay ? '2. Monsun Timur Laut (Nov–Feb) – Limpahan Nutrien Estuari' : '2. Northeast Monsoon (Nov–Feb) – Terrestrial Nutrient Influx'}
            </strong>
            <p>
              {isMalay
                ? 'Hujan monsun lebat membasuh nutrien pertanian dan bandar ke dalam Selat Johor melalui Sungai Skudai dan Sungai Tebrau. Walaupun angin kuat mencampuradukkan air, kejadian tenang selepas hujan sering memulakan pertambahan fitoplankton secara mendadak.'
                : 'Heavy tropical monsoon rains deliver pulses of land-based nitrates and phosphates via major river basins (Sg. Skudai, Sg. Tebrau). Brief calm interludes post-storm often trigger rapid biomass pulses, though optical cloud obstruction is highest during these months.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

// Custom Tooltip for Monthly View
function CustomMonthlyTooltip({ active, payload, isMalay, metricMode }: any) {
  if (!active || !payload || !payload.length) return null;
  const data: MonthlyAggregate = payload[0].payload;

  return (
    <div className="bg-slate-950/95 border border-slate-700 rounded-xl p-3 shadow-2xl text-xs text-slate-200 min-w-[220px]">
      <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2">
        <span className="font-bold text-white text-sm">{data.monthLabel}</span>
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
          {data.seasonCategory}
        </span>
      </div>

      <div className="space-y-1.5 text-[11px]">
        <div className="flex justify-between items-center">
          <span className="text-slate-400">{isMalay ? 'Purata Skor Risiko:' : 'Avg Risk Score:'}</span>
          <span className="font-mono font-bold text-cyan-300">{data.avgRiskScore} / 100</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-400">{isMalay ? 'Puncak Skor Tertinggi:' : 'Peak Risk Score:'}</span>
          <span className="font-mono font-bold text-rose-400">{data.maxRiskScore} / 100</span>
        </div>

        <div className="border-t border-slate-800/80 pt-1.5">
          <div className="flex justify-between items-center">
            <span className="text-slate-400">{isMalay ? 'Hari Risiko Tinggi (Merah):' : 'High Risk Days:'}</span>
            <span className="font-mono font-semibold text-rose-300">{data.highRiskDays}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-400">{isMalay ? 'Hari Amaran (Jingga):' : 'Warning Days:'}</span>
            <span className="font-mono font-semibold text-amber-300">{data.warningDays}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-400">{isMalay ? 'Hari Berjaga (Kuning):' : 'Watch Days:'}</span>
            <span className="font-mono font-semibold text-yellow-300">{data.watchDays}</span>
          </div>
        </div>

        <div className="border-t border-slate-800/80 pt-1.5 text-slate-400 text-[10px]">
          <div>{isMalay ? 'Klorofil-a Purata:' : 'Avg Chl-a:'} <span className="text-emerald-300 font-mono">{data.avgChla ?? 'N/A'} mg/m³</span></div>
          <div>{isMalay ? 'Suhu Permukaan (SST):' : 'Avg SST:'} <span className="text-orange-300 font-mono">{data.avgSst ?? 'N/A'} °C</span></div>
          <div>{isMalay ? 'Jumlah Hujan:' : 'Total Rainfall:'} <span className="text-blue-300 font-mono">{data.totalRain} mm</span></div>
          <div>{isMalay ? 'Hari Litupan Awan Tebal:' : 'Heavy Cloud Days:'} <span className="text-slate-300 font-mono">{data.cloudDaysCount}</span></div>
        </div>
      </div>
    </div>
  );
}

// Custom Tooltip for Daily Continuous View
function CustomDailyTooltip({ active, payload, isMalay }: any) {
  if (!active || !payload || !payload.length) return null;
  const pt = payload[0].payload;

  return (
    <div className="bg-slate-950/95 border border-slate-700 rounded-xl p-2.5 shadow-2xl text-xs text-slate-200">
      <div className="font-bold text-white mb-1">{pt.date}</div>
      <div className="space-y-1 text-[11px]">
        {pt.isInsufficientData ? (
          <div className="text-slate-400 italic">
            {isMalay ? 'Data Tidak Mencukupi (Awan > 70%)' : 'Insufficient Data (Cloud > 70%)'}
          </div>
        ) : (
          <>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">{isMalay ? 'Skor Risiko:' : 'Risk Score:'}</span>
              <span className="font-mono font-bold text-cyan-300">{pt.riskScore}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">{isMalay ? 'Tahap:' : 'Level:'}</span>
              <span className="font-semibold uppercase text-xs">{pt.riskLevel?.replace('_', ' ')}</span>
            </div>
          </>
        )}
        {pt.chlaMedian != null && (
          <div className="flex justify-between gap-4 text-slate-400 text-[10px]">
            <span>Chl-a:</span>
            <span className="font-mono text-emerald-300">{pt.chlaMedian} mg/m³ (Z: {pt.chlaZScore ?? '0'})</span>
          </div>
        )}
        {pt.sstMedian != null && (
          <div className="flex justify-between gap-4 text-slate-400 text-[10px]">
            <span>SST:</span>
            <span className="font-mono text-orange-300">{pt.sstMedian} °C</span>
          </div>
        )}
      </div>
    </div>
  );
}
