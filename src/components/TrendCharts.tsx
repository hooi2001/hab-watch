import React, { useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Legend,
} from 'recharts';
import { DailyIndicator, Language } from '../types/hab';
import { getTranslation } from '../translations/i18n';

interface TrendChartsProps {
  indicators: DailyIndicator[];
  currentDate: string;
  lang: Language;
}

export const TrendCharts: React.FC<TrendChartsProps> = ({
  indicators,
  currentDate,
  lang,
}) => {
  const [windowRange, setWindowRange] = useState<'30' | '60'>('30');
  const t = getTranslation(lang);

  // Filter indicators based on 30 vs 60 days
  const sliceCount = windowRange === '30' ? 30 : 60;
  const chartData = indicators.slice(-sliceCount);

  // Custom Dark Tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-900/95 border border-slate-700 p-2.5 rounded-lg shadow-xl text-xs backdrop-blur-md">
          <p className="font-mono font-bold text-slate-200 mb-1.5 border-b border-slate-800 pb-1">
            {label}
          </p>
          {payload.map((entry: any, index: number) => (
            <div key={`item-${index}`} className="flex items-center justify-between gap-4 py-0.5">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span
                  className="w-2 h-2 rounded-full inline-block"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.name}:
              </span>
              <span className="font-mono font-semibold text-white">
                {entry.value != null ? entry.value : 'N/A'}{' '}
                {entry.unit || ''}
              </span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-4">
      {/* Window Range Toggle */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          {windowRange}-Day Historical Trends
        </span>
        <div className="flex bg-slate-800 p-0.5 rounded-lg border border-slate-700">
          <button
            onClick={() => setWindowRange('30')}
            className={`px-2.5 py-1 text-xs rounded font-medium transition-all ${
              windowRange === '30'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            30 Days
          </button>
          <button
            onClick={() => setWindowRange('60')}
            className={`px-2.5 py-1 text-xs rounded font-medium transition-all ${
              windowRange === '60'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            60 Days
          </button>
        </div>
      </div>

      {/* Premier Chart: Risk Score Trend over 30/60 Days */}
      <div className="bg-slate-950/70 p-3 rounded-xl border border-cyan-900/50 shadow-inner">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse inline-block" />
            <h4 className="text-xs font-bold text-cyan-300">
              {lang === 'bm' ? 'Skor Risiko HAB (Trend Garis)' : 'HAB Risk Score Trend'}
            </h4>
          </div>
          <span className="text-[10px] text-cyan-400/90 font-mono font-semibold">0 - 100 Index</span>
        </div>
        <p className="text-[10px] text-slate-400 mb-2">
          {lang === 'bm'
            ? 'Kenal pasti pengukuhan (menajam) atau kelemahan (mereda) keamatan ledakan alga.'
            : 'Track sharpening or diminishing bloom intensity over the observation window.'}
        </p>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} tickFormatter={(val) => val.slice(5)} />
              <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={[0, 100]} ticks={[0, 35, 60, 80, 100]} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={35} stroke="#eab308" strokeDasharray="3 3" label={{ value: 'Watch', fill: '#eab308', fontSize: 9 }} />
              <ReferenceLine y={60} stroke="#ea580c" strokeDasharray="3 3" label={{ value: 'Warn', fill: '#ea580c', fontSize: 9 }} />
              <ReferenceLine y={80} stroke="#e11d48" strokeDasharray="3 3" label={{ value: 'High', fill: '#e11d48', fontSize: 9 }} />
              <ReferenceLine x={currentDate} stroke="#38bdf8" strokeDasharray="2 2" label="Current" />
              <Line
                type="monotone"
                dataKey="riskScore"
                name="Risk Score"
                unit="/100"
                stroke="#06b6d4"
                strokeWidth={2.5}
                dot={{ r: 2, fill: '#06b6d4' }}
                activeDot={{ r: 5, fill: '#22d3ee' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 1: Chlorophyll-a vs Baseline */}
      <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-semibold text-emerald-400">
            {t.charts.chlaTitle}
          </h4>
          <span className="text-[10px] text-slate-400">NOAA VIIRS (mg/m³)</span>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} tickFormatter={(val) => val.slice(5)} />
              <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine x={currentDate} stroke="#38bdf8" strokeDasharray="2 2" label="Current" />
              <Line
                type="monotone"
                dataKey="chlaBaselineMean"
                name="60-d Baseline"
                unit="mg/m³"
                stroke="#64748b"
                strokeDasharray="4 4"
                dot={false}
                strokeWidth={1.5}
              />
              <Line
                type="monotone"
                dataKey="chlaMedian"
                name="Chlorophyll-a"
                unit="mg/m³"
                stroke="#10b981"
                strokeWidth={2.5}
                dot={{ r: 2, fill: '#10b981' }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2: SST & Anomaly */}
      <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-semibold text-sky-400">
            {t.charts.sstTitle}
          </h4>
          <span className="text-[10px] text-slate-400">ERDDAP MUR (°C)</span>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} tickFormatter={(val) => val.slice(5)} />
              <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={['dataMin - 0.5', 'dataMax + 0.5']} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine x={currentDate} stroke="#38bdf8" strokeDasharray="2 2" />
              <Line
                type="monotone"
                dataKey="sstBaselineMean"
                name="Mean Baseline"
                unit="°C"
                stroke="#64748b"
                strokeDasharray="4 4"
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="sstMedian"
                name="Sea Surface Temp"
                unit="°C"
                stroke="#0ea5e9"
                strokeWidth={2}
                dot={{ r: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 3: Meteorological Drivers (Rainfall & Wind) */}
      <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-semibold text-amber-400">
            {t.charts.weatherTitle}
          </h4>
          <span className="text-[10px] text-slate-400">Open-Meteo</span>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} tickFormatter={(val) => val.slice(5)} />
              <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={4} stroke="#f59e0b" strokeDasharray="3 3" label={{ value: '4m/s calm', fill: '#f59e0b', fontSize: 10 }} />
              <Bar dataKey="rainDaily" name="Rainfall" unit="mm" fill="#3b82f6" opacity={0.7} />
              <Line
                type="monotone"
                dataKey="windSpeedMean"
                name="Mean Wind"
                unit="m/s"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 4: Cloud Valid Pixel Coverage */}
      <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
        <div className="flex items-center justify-between mb-1">
          <h4 className="text-xs font-semibold text-slate-300">
            {t.charts.cloudTitle}
          </h4>
          <span className="text-[10px] text-slate-400">Quality Filter</span>
        </div>
        <p className="text-[10px] text-slate-400 mb-2">
          {t.charts.insufficientDataNote}
        </p>
        <div className="h-36 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 10 }} tickFormatter={(val) => val.slice(5)} />
              <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={[0, 100]} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={30} stroke="#ef4444" strokeDasharray="3 3" label={{ value: '30% cutoff', fill: '#ef4444', fontSize: 10 }} />
              <Line
                type="monotone"
                dataKey="validPixelPct"
                name="Valid Pixels"
                unit="%"
                stroke="#a855f7"
                strokeWidth={2}
                dot={{ r: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
