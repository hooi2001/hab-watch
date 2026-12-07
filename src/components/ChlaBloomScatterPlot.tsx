import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { DailyIndicator, Language, ValidationEvent } from '../types/hab';
import {
  Activity,
  AlertTriangle,
  FileSpreadsheet,
  Info,
  Maximize2,
  Minimize2,
  Sparkles,
  TrendingUp,
} from 'lucide-react';

interface ChlaBloomScatterPlotProps {
  indicators: DailyIndicator[];
  validationEvents: ValidationEvent[];
  isDemoMode: boolean;
  lang: Language;
  onNavigateToValidationEvents?: () => void;
  onSelectDate?: (date: string) => void;
  className?: string;
  isCompact?: boolean;
}

interface ScatterPoint {
  date: string;
  x: number;
  y: number;
  chlaValue: number;
  chlaZScore: number;
  riskScore: number;
  riskLevel: string;
  sstValue: number | null;
  validPixelPct: number;
  isEvent: boolean;
  eventDetails?: {
    type: string;
    species?: string;
    sourceName: string;
    notes?: string;
  };
}

// Event type to numeric severity mapping for categorical Y-axis
const EVENT_SEVERITY_MAP: Record<string, number> = {
  other: 1,
  discoloured_water: 2,
  shellfish_warning: 3,
  fish_kill: 4,
  red_tide: 4,
};

export const ChlaBloomScatterPlot: React.FC<ChlaBloomScatterPlotProps> = ({
  indicators,
  validationEvents,
  isDemoMode,
  lang,
  onNavigateToValidationEvents,
  onSelectDate,
  className = '',
  isCompact = false,
}) => {
  const isMalay = lang === 'bm';

  // State toggles
  const [xAxisMode, setXAxisMode] = useState<'absolute' | 'zscore'>('absolute');
  const [yAxisMode, setYAxisMode] = useState<'riskScore' | 'eventSeverity'>('riskScore');
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  // Match indicators with events or demo blooms
  const { normalPoints, eventPoints, correlationStats } = useMemo(() => {
    if (!indicators || indicators.length === 0) {
      return {
        normalPoints: [],
        eventPoints: [],
        correlationStats: { r: 0, meanBloomChla: 0, meanNormalChla: 0, totalBloomCount: 0 },
      };
    }

    const normals: ScatterPoint[] = [];
    const events: ScatterPoint[] = [];

    // Filter valid indicators with chlorophyll data
    const validIndicators = indicators.filter(
      (ind) => ind.chlaMedian !== null && !isNaN(ind.chlaMedian)
    );

    // Build event lookup map by date
    const eventMap = new Map<string, ValidationEvent[]>();
    validationEvents.forEach((ev) => {
      const existing = eventMap.get(ev.date) || [];
      existing.push(ev);
      eventMap.set(ev.date, existing);
    });

    // Check if we have real validation events
    const hasRealEvents = validationEvents.length > 0;

    validIndicators.forEach((ind) => {
      const chlaVal = ind.chlaMedian ?? 0;
      const zScore = ind.chlaZScore ?? 0;
      const rScore = ind.riskScore ?? 0;

      const dayEvents = eventMap.get(ind.date);
      let isBloomDay = false;
      let matchedEvent: ValidationEvent | undefined;

      if (dayEvents && dayEvents.length > 0) {
        isBloomDay = true;
        matchedEvent = dayEvents[0];
      }

      // X-value
      const x = xAxisMode === 'absolute' ? Number(chlaVal.toFixed(2)) : Number(zScore.toFixed(2));

      // Y-value
      let y = rScore;
      if (yAxisMode === 'eventSeverity') {
        if (isBloomDay && matchedEvent) {
          y = EVENT_SEVERITY_MAP[matchedEvent.type] || 2;
        } else {
          y = 0; // Baseline / No Event
        }
      }

      const point: ScatterPoint = {
        date: ind.date,
        x,
        y,
        chlaValue: Number(chlaVal.toFixed(2)),
        chlaZScore: Number(zScore.toFixed(2)),
        riskScore: rScore,
        riskLevel: ind.riskLevel,
        sstValue: ind.sstMedian,
        validPixelPct: ind.validPixelPct,
        isEvent: isBloomDay,
        eventDetails: matchedEvent
          ? {
              type: matchedEvent.type,
              species: matchedEvent.species,
              sourceName: matchedEvent.source_name,
              notes: matchedEvent.notes,
            }
          : undefined,
      };

      if (isBloomDay) {
        events.push(point);
      } else {
        normals.push(point);
      }
    });

    // Statistical correlation (Pearson r between X and Y)
    const allPoints = [...normals, ...events];
    let r = 0;
    let meanBloomChla = 0;
    let meanNormalChla = 0;

    if (allPoints.length > 1) {
      const n = allPoints.length;
      const sumX = allPoints.reduce((acc, p) => acc + p.x, 0);
      const sumY = allPoints.reduce((acc, p) => acc + p.y, 0);
      const sumXY = allPoints.reduce((acc, p) => acc + p.x * p.y, 0);
      const sumX2 = allPoints.reduce((acc, p) => acc + p.x * p.x, 0);
      const sumY2 = allPoints.reduce((acc, p) => acc + p.y * p.y, 0);

      const numerator = n * sumXY - sumX * sumY;
      const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
      r = denominator !== 0 ? numerator / denominator : 0;

      if (events.length > 0) {
        meanBloomChla = events.reduce((acc, p) => acc + p.chlaValue, 0) / events.length;
      }
      if (normals.length > 0) {
        meanNormalChla = normals.reduce((acc, p) => acc + p.chlaValue, 0) / normals.length;
      }
    }

    return {
      normalPoints: normals,
      eventPoints: events,
      correlationStats: {
        r: Number(r.toFixed(2)),
        meanBloomChla: Number(meanBloomChla.toFixed(2)),
        meanNormalChla: Number(meanNormalChla.toFixed(2)),
        totalBloomCount: events.length,
      },
    };
  }, [indicators, validationEvents, isDemoMode, xAxisMode, yAxisMode]);

  // Labels
  const xLabel =
    xAxisMode === 'absolute'
      ? isMalay
        ? 'Klorofil-a (mg/m³)'
        : 'Chlorophyll-a (mg/m³)'
      : isMalay
      ? 'Anomali Klorofil (Z-Score SD)'
      : 'Chlorophyll Anomaly (Z-Score SD)';

  const xUnit = xAxisMode === 'absolute' ? ' mg/m³' : ' SD';

  const yLabel =
    yAxisMode === 'riskScore'
      ? isMalay
        ? 'Skor Risiko HAB (0–100)'
        : 'HAB Risk Score (0–100)'
      : isMalay
      ? 'Keterukan Peristiwa (0=Tiada, 4=Mati/HAB)'
      : 'Event Severity (0=None, 4=Fish Kill/HAB)';

  const yUnit = yAxisMode === 'riskScore' ? ' pts' : '';

  // Custom Rich Tooltip for Scatter
  const CustomScatterTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data: ScatterPoint = payload[0].payload;
      return (
        <div className="bg-slate-900/95 border border-slate-700 p-3 rounded-xl shadow-2xl text-xs backdrop-blur-md max-w-xs z-50">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5 mb-2">
            <span className="font-mono font-bold text-slate-100">{data.date}</span>
            {data.isEvent ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                {isMalay ? 'Peristiwa Ledakan' : 'Bloom Occurrence'}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-400">
                {isMalay ? 'Pemerhatian Normal' : 'Baseline Observation'}
              </span>
            )}
          </div>

          <div className="space-y-1 font-mono text-[11px]">
            <div className="flex justify-between text-slate-300">
              <span className="text-slate-400">Chlorophyll-a:</span>
              <span className="font-bold text-emerald-400">
                {data.chlaValue} mg/m³ ({data.chlaZScore > 0 ? '+' : ''}
                {data.chlaZScore} SD)
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span className="text-slate-400">HAB Risk Score:</span>
              <span className="font-bold text-amber-400">{data.riskScore} / 100</span>
            </div>
            {data.sstValue !== null && (
              <div className="flex justify-between text-slate-300">
                <span className="text-slate-400">Sea Surface Temp:</span>
                <span className="font-semibold text-sky-400">{data.sstValue} °C</span>
              </div>
            )}
            <div className="flex justify-between text-slate-300">
              <span className="text-slate-400">Satellite Pixels:</span>
              <span className="font-semibold text-purple-400">
                {data.validPixelPct.toFixed(0)}% valid
              </span>
            </div>
          </div>

          {/* Click to inspect prompt */}
          <div className="mt-2 pt-1.5 border-t border-slate-800 text-[10px] text-cyan-400 font-semibold flex items-center gap-1">
            <span>🖱️</span>
            <span>{isMalay ? 'Klik titik untuk tumpukan tarikh ini pada peta & panel' : 'Click point to inspect this date on map & panel'}</span>
          </div>
        </div>
      );
    }
    return null;
  };

  const chartHeight = isExpanded ? 420 : isCompact ? 240 : 290;

  return (
    <div
      className={`bg-slate-950/70 border border-slate-800 rounded-xl p-3 sm:p-4 transition-all flex flex-col gap-3 ${className} ${
        isExpanded ? 'shadow-2xl ring-1 ring-cyan-500/30' : ''
      }`}
    >
      {/* 1. Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-emerald-950/80 text-emerald-400 rounded-lg border border-emerald-800/60">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-slate-100 flex items-center gap-1.5">
              <span>
                {isMalay
                  ? 'Korelasi Klorofil-a & Kejadian Ledakan HAB'
                  : 'Chlorophyll-a vs Bloom Occurrences'}
              </span>
              <span className="px-1.5 py-0.2 rounded bg-slate-800 text-[10px] font-mono text-cyan-400 border border-slate-700">
                Scatter Plot
              </span>
            </h4>
            <p className="text-[10px] text-slate-400">
              {isMalay
                ? 'Visualisasi hubungan antara paras kepekatan klorofil satelit dan kejadian ledakan'
                : 'Empirical correlation between satellite chlorophyll levels and validated bloom events'}
            </p>
          </div>
        </div>

        {/* Expand / Minimize Toggle */}
        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            title={isExpanded ? 'Collapse chart' : 'Expand chart to wide view'}
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* 2. Statistical Correlation Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        {/* Metric 1: Pearson r */}
        <div className="bg-slate-900/90 border border-slate-800/80 rounded-lg p-2 flex flex-col">
          <span className="text-[10px] text-slate-400 font-medium">
            {isMalay ? 'Pekali Korelasi (r)' : 'Pearson Correlation (r)'}
          </span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span
              className={`text-base font-bold font-mono ${
                correlationStats.r > 0.5
                  ? 'text-emerald-400'
                  : correlationStats.r > 0.2
                  ? 'text-cyan-400'
                  : 'text-slate-300'
              }`}
            >
              {correlationStats.r > 0 ? `+${correlationStats.r}` : correlationStats.r}
            </span>
            <span className="text-[9px] text-slate-400">
              {correlationStats.r >= 0.6
                ? 'Strong'
                : correlationStats.r >= 0.3
                ? 'Moderate'
                : 'Weak / Baseline'}
            </span>
          </div>
        </div>

        {/* Metric 2: Bloom Day Mean Chl-a */}
        <div className="bg-slate-900/90 border border-slate-800/80 rounded-lg p-2 flex flex-col">
          <span className="text-[10px] text-slate-400 font-medium">
            {isMalay ? 'Purata Klorofil (Hari Ledakan)' : 'Bloom Day Mean Chl-a'}
          </span>
          <div className="flex items-baseline gap-1 mt-0.5 font-mono">
            <span className="text-base font-bold text-rose-400">
              {correlationStats.totalBloomCount > 0 ? correlationStats.meanBloomChla : '--'}
            </span>
            <span className="text-[10px] text-slate-400">mg/m³</span>
          </div>
        </div>

        {/* Metric 3: Baseline Normal Chl-a */}
        <div className="bg-slate-900/90 border border-slate-800/80 rounded-lg p-2 flex flex-col">
          <span className="text-[10px] text-slate-400 font-medium">
            {isMalay ? 'Purata Klorofil (Hari Biasa)' : 'Normal Baseline Mean'}
          </span>
          <div className="flex items-baseline gap-1 mt-0.5 font-mono">
            <span className="text-base font-bold text-emerald-400">
              {correlationStats.meanNormalChla}
            </span>
            <span className="text-[10px] text-slate-400">mg/m³</span>
          </div>
        </div>

        {/* Metric 4: Total Event Points */}
        <div className="bg-slate-900/90 border border-slate-800/80 rounded-lg p-2 flex flex-col">
          <span className="text-[10px] text-slate-400 font-medium">
            {isMalay ? 'Titik Peristiwa Dikesan' : 'Event Data Points'}
          </span>
          <div className="flex items-baseline gap-1 mt-0.5 font-mono">
            <span className="text-base font-bold text-cyan-400">
              {correlationStats.totalBloomCount}
            </span>
            <span className="text-[10px] text-slate-400">
              / {indicators.length} {isMalay ? 'hari' : 'days'}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Interactive Axis Switcher Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-900/60 p-2 rounded-lg border border-slate-800/70">
        {/* X-Axis Selector */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-400 font-medium">
            {isMalay ? 'Paksi X:' : 'X-Axis:'}
          </span>
          <div className="flex bg-slate-800 p-0.5 rounded border border-slate-700">
            <button
              onClick={() => setXAxisMode('absolute')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                xAxisMode === 'absolute'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Chl-a (mg/m³)
            </button>
            <button
              onClick={() => setXAxisMode('zscore')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                xAxisMode === 'zscore'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Z-Score (SD)
            </button>
          </div>
        </div>

        {/* Y-Axis Selector */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-400 font-medium">
            {isMalay ? 'Paksi Y:' : 'Y-Axis:'}
          </span>
          <div className="flex bg-slate-800 p-0.5 rounded border border-slate-700">
            <button
              onClick={() => setYAxisMode('riskScore')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                yAxisMode === 'riskScore'
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {isMalay ? 'Skor Risiko (0-100)' : 'Risk Score (0-100)'}
            </button>
            <button
              onClick={() => setYAxisMode('eventSeverity')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                yAxisMode === 'eventSeverity'
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {isMalay ? 'Status Kejadian' : 'Event Severity'}
            </button>
          </div>
        </div>
      </div>

      {/* 4. Empty / Information Notice */}
      {validationEvents.length === 0 && !isDemoMode && (
        <div className="p-3 bg-amber-950/40 border border-amber-800/60 rounded-xl text-amber-200 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {isMalay
                ? 'Tiada peristiwa pengesahan lapangan dimasukkan lagi (bermula KOSONG mengikut peraturan integriti). Anda boleh menambah peristiwa atau muat naik CSV untuk mengaitkannya dengan data satelit.'
                : 'No ground-truth validation events recorded yet in database (starts EMPTY per honesty rules). Points plotted represent daily baseline observations.'}
            </span>
          </div>
          {onNavigateToValidationEvents && (
            <button
              onClick={onNavigateToValidationEvents}
              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded text-[11px] shrink-0 transition-colors"
            >
              {isMalay ? 'Tambah Peristiwa' : 'Add Validation Events'} &rarr;
            </button>
          )}
        </div>
      )}

      {/* Notice when in Demo Mode */}
      {isDemoMode && validationEvents.length === 0 && (
        <div className="px-3 py-1.5 bg-cyan-950/40 border border-cyan-800/50 rounded-lg text-cyan-200 text-[11px] flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>
            {isMalay
              ? 'Mod Demo: Memplot lonjakan simulasi ledakan sebagai titik merah untuk menunjukkan korelasi dengan paras klorofil tinggi.'
              : 'Demo Mode: Plotting simulated bloom surge window as high-contrast red points to illustrate correlation with elevated chlorophyll.'}
          </span>
        </div>
      )}

      {/* 5. The Recharts Scatter Plot */}
      <div className="w-full relative" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 15, right: 15, bottom: 20, left: -15 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis
              type="number"
              dataKey="x"
              name={xLabel}
              unit={xUnit}
              stroke="#64748b"
              tick={{ fontSize: 10 }}
              domain={['auto', 'auto']}
              label={{
                value: xLabel,
                position: 'insideBottom',
                offset: -12,
                fill: '#94a3b8',
                fontSize: 10,
              }}
            />
            <YAxis
              type="number"
              dataKey="y"
              name={yLabel}
              unit={yUnit}
              stroke="#64748b"
              tick={{ fontSize: 10 }}
              domain={yAxisMode === 'riskScore' ? [0, 100] : [0, 4.5]}
              label={{
                value: yLabel,
                angle: -90,
                position: 'insideLeft',
                offset: 15,
                fill: '#94a3b8',
                fontSize: 10,
              }}
            />
            <Tooltip content={<CustomScatterTooltip />} />
            <Legend
              wrapperStyle={{ paddingTop: '10px', fontSize: '11px' }}
              iconType="circle"
            />

            {/* Advisory threshold reference lines */}
            {yAxisMode === 'riskScore' && (
              <>
                <ReferenceLine
                  y={35}
                  stroke="#eab308"
                  strokeDasharray="3 3"
                  label={{ value: 'Watch (35)', fill: '#eab308', fontSize: 9, position: 'right' }}
                />
                <ReferenceLine
                  y={60}
                  stroke="#f97316"
                  strokeDasharray="3 3"
                  label={{ value: 'Warning (60)', fill: '#f97316', fontSize: 9, position: 'right' }}
                />
              </>
            )}

            {xAxisMode === 'zscore' && (
              <ReferenceLine
                x={1.8}
                stroke="#ef4444"
                strokeDasharray="3 3"
                label={{ value: '+1.8 SD Anomaly', fill: '#ef4444', fontSize: 9, position: 'top' }}
              />
            )}

            {/* Series 1: Normal Observations (Baseline) */}
            <Scatter
              name={isMalay ? 'Pemerhatian Biasa (Tiada Ledakan)' : 'Normal Observations (No Event)'}
              data={normalPoints}
              fill="#38bdf8"
              opacity={0.65}
              cursor="pointer"
              onClick={(e: any) => {
                if (e && e.payload && e.payload.date && onSelectDate) {
                  onSelectDate(e.payload.date);
                }
              }}
            />

            {/* Series 2: Bloom Event Occurrences (Ground-Truth or Simulated) */}
            <Scatter
              name={isMalay ? 'Kejadian Ledakan Alga (Disahkan)' : 'Historical Bloom Occurrences'}
              data={eventPoints}
              fill="#f43f5e"
              shape="diamond"
              cursor="pointer"
              onClick={(e: any) => {
                if (e && e.payload && e.payload.date && onSelectDate) {
                  onSelectDate(e.payload.date);
                }
              }}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      {/* 6. Scientific Interpretation Footer */}
      <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80 text-[11px] text-slate-400 leading-relaxed flex items-start gap-2">
        <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
        <div>
          <strong className="text-slate-200">
            {isMalay ? 'Wawasan Saintifik: ' : 'Ecological Correlation Insight: '}
          </strong>
          {isMalay
            ? 'Titik merah menunjukkan kepekatan klorofil-a semasa peristiwa ledakan. Perhatikan bahawa di kawasan muara keruh (Selat Johor / Muar), paras klorofil mutlak tinggi tidak sentiasa bermakna ledakan toksik; anomali Z-score digandingkan dengan air tenang dan suhu panas memberikan korelasi sebenar yang lebih tepat.'
            : 'Red markers cluster during bloom episodes. Note that in estuarine sectors (Johor Strait / Muar), high absolute chlorophyll alone can be optical sediment; checking the Z-score anomaly alongside thermal stratification and wind stagnation yields the strongest true positive correlation.'}
        </div>
      </div>
    </div>
  );
};
