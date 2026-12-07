import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from 'recharts';
import {
  MALAYSIA_TIDE_STATIONS,
  getClosestStation,
  fetchTideForStation,
} from '../services/tideService';
import { TideStation, TideSummary, TidePoint } from '../types/tide';
import { Language } from '../types/hab';
import {
  Waves,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Calendar,
  Compass,
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  Anchor,
} from 'lucide-react';

interface TideChartProps {
  currentAreaLat?: number;
  currentAreaLon?: number;
  currentSectorId?: string;
  lang: Language;
  onSelectStation?: (station: TideStation) => void;
  compact?: boolean;
}

// Helper formatters for live date and time
const formatLiveFullDate = (d: Date, malay: boolean) => {
  return d.toLocaleDateString(malay ? 'ms-MY' : 'en-MY', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const formatLiveTime = (d: Date, malay: boolean) => {
  return d.toLocaleTimeString(malay ? 'ms-MY' : 'en-MY', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

const formatExtremeDay = (isoString?: string, malay: boolean = false) => {
  if (!isoString) return '';
  const target = new Date(isoString);
  const now = new Date();

  const isToday =
    target.getDate() === now.getDate() &&
    target.getMonth() === now.getMonth() &&
    target.getFullYear() === now.getFullYear();

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    target.getDate() === tomorrow.getDate() &&
    target.getMonth() === tomorrow.getMonth() &&
    target.getFullYear() === tomorrow.getFullYear();

  if (isToday) {
    return malay ? 'Hari Ini' : 'Today';
  } else if (isTomorrow) {
    return malay ? 'Esok' : 'Tomorrow';
  } else {
    return target.toLocaleDateString(malay ? 'ms-MY' : 'en-MY', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }
};

export const TideChart: React.FC<TideChartProps> = ({
  currentAreaLat = 1.468,
  currentAreaLon = 103.785,
  currentSectorId = 'johor-strait',
  lang,
  compact = false,
}) => {
  const isMalay = lang === 'bm';

  // Selected Tide Station State
  const [selectedStation, setSelectedStation] = useState<TideStation>(() =>
    getClosestStation(currentAreaLat, currentAreaLon, currentSectorId)
  );

  // Auto-sync when sector changes
  useEffect(() => {
    const station = getClosestStation(currentAreaLat, currentAreaLon, currentSectorId);
    setSelectedStation(station);
  }, [currentSectorId, currentAreaLat, currentAreaLon]);

  const [tideData, setTideData] = useState<TideSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [timeWindow, setTimeWindow] = useState<'24h' | '48h' | 'all'>('24h');
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  // Live timer tick every 10 seconds to keep clock and 'NOW' marker accurate
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // Load tide data when station changes
  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    fetchTideForStation(selectedStation)
      .then((data) => {
        if (isMounted) {
          setTideData(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error('Error fetching tide:', err);
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedStation]);

  // Filter chart points based on time window
  const chartPoints = React.useMemo(() => {
    if (!tideData?.hourlyPoints) return [];
    const nowTime = Date.now();
    const points = tideData.hourlyPoints;

    // Find index of current hour
    const currentIndex = points.findIndex((p) => {
      const pTime = new Date(p.time).getTime();
      return Math.abs(pTime - nowTime) < 30 * 60 * 1000;
    });

    const safeCurrentIndex = currentIndex !== -1 ? currentIndex : 24;

    if (timeWindow === '24h') {
      // 12 hours before to 24 hours after
      const start = Math.max(0, safeCurrentIndex - 6);
      const end = Math.min(points.length, safeCurrentIndex + 24);
      return points.slice(start, end);
    } else if (timeWindow === '48h') {
      const start = Math.max(0, safeCurrentIndex - 12);
      const end = Math.min(points.length, safeCurrentIndex + 48);
      return points.slice(start, end);
    }
    return points;
  }, [tideData, timeWindow]);

  // Active chart date range string
  const chartDateRange = React.useMemo(() => {
    if (!chartPoints.length) return '';
    const first = new Date(chartPoints[0].time);
    const last = new Date(chartPoints[chartPoints.length - 1].time);

    const firstStr = first.toLocaleDateString(isMalay ? 'ms-MY' : 'en-MY', {
      day: 'numeric',
      month: 'short',
    });
    const lastStr = last.toLocaleDateString(isMalay ? 'ms-MY' : 'en-MY', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    if (
      firstStr ===
      last.toLocaleDateString(isMalay ? 'ms-MY' : 'en-MY', {
        day: 'numeric',
        month: 'short',
      })
    ) {
      return `${firstStr} ${first.getFullYear()}`;
    }
    return `${firstStr} – ${lastStr}`;
  }, [chartPoints, isMalay]);

  // Current time marker for reference line
  const nowPoint = React.useMemo(() => {
    if (!chartPoints.length) return null;
    const nowTime = Date.now();
    let closest = chartPoints[0];
    let minDiff = Infinity;
    for (const p of chartPoints) {
      const diff = Math.abs(new Date(p.time).getTime() - nowTime);
      if (diff < minDiff) {
        minDiff = diff;
        closest = p;
      }
    }
    return closest;
  }, [chartPoints]);

  // Custom Chart Tooltip
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data: TidePoint = payload[0].payload;
      const d = new Date(data.time);
      const timeStr = d.toLocaleTimeString(isMalay ? 'ms-MY' : 'en-MY', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      const dateStr = d.toLocaleDateString(isMalay ? 'ms-MY' : 'en-MY', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      return (
        <div className="bg-slate-900/95 border border-slate-700 p-2.5 rounded-xl shadow-2xl text-xs backdrop-blur-md">
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1 mb-1.5">
            <span className="font-semibold text-slate-300 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-cyan-400" />
              {dateStr}
            </span>
            <span className="font-mono text-cyan-400 font-bold">{timeStr}</span>
          </div>
          <div className="flex items-center justify-between gap-4 py-0.5">
            <span className="text-slate-400 flex items-center gap-1">
              <Waves className="w-3.5 h-3.5 text-cyan-400" />
              {isMalay ? 'Paras Air (MSL):' : 'Sea Level (MSL):'}
            </span>
            <span className="font-mono font-black text-white text-sm">
              {data.height > 0 ? `+${data.height}` : data.height} m
            </span>
          </div>
          {data.type && (
            <div className="mt-1 pt-1 border-t border-slate-800 flex items-center gap-1">
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  data.type === 'high'
                    ? 'bg-cyan-950 text-cyan-300 border border-cyan-800'
                    : 'bg-indigo-950 text-indigo-300 border border-indigo-800'
                }`}
              >
                {data.type === 'high'
                  ? isMalay
                    ? '▲ Air Pasang Puncak'
                    : '▲ High Tide Peak'
                  : isMalay
                  ? '▼ Air Surut Minimum'
                  : '▼ Low Tide Trough'}
              </span>
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-slate-900/95 border border-slate-800 rounded-xl p-3 sm:p-4 shadow-xl flex flex-col gap-3">
      {/* Header, Live Time & Station Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-2.5 border-b border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 text-cyan-400 shrink-0">
            <Waves className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-1.5">
                <span>{isMalay ? 'Carta Pasang Surut Marin' : 'Marine Tide Chart'}</span>
                <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800">
                  🇲🇾 Malaysia
                </span>
              </h3>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {isMalay ? selectedStation.nameBM : selectedStation.name} • {selectedStation.state}
            </p>
          </div>
        </div>

        {/* Live System Clock & Station Selector */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Live Date & Time Widget */}
          <div className="flex items-center gap-1.5 text-xs font-mono bg-slate-950/80 px-2.5 py-1.5 rounded-lg border border-slate-800 shadow-inner">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <Calendar className="w-3.5 h-3.5 text-cyan-400 ml-1" />
            <span className="font-semibold text-slate-200">
              {formatLiveFullDate(currentTime, isMalay)}
            </span>
            <span className="text-slate-600">|</span>
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-bold text-amber-300">
              {formatLiveTime(currentTime, isMalay)}
            </span>
            <span className="text-[10px] text-slate-500 uppercase font-sans font-medium">MYT</span>
          </div>

          {/* Station Selector Dropdown */}
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] font-medium text-slate-400 hidden lg:inline">
              <Anchor className="w-3.5 h-3.5 inline mr-1 text-cyan-400" />
              {isMalay ? 'Stesen:' : 'Station:'}
            </label>
            <select
              value={selectedStation.id}
              onChange={(e) => {
                const found = MALAYSIA_TIDE_STATIONS.find((s) => s.id === e.target.value);
                if (found) setSelectedStation(found);
              }}
              className="bg-slate-800 border border-slate-700 hover:border-cyan-500 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-cyan-500 font-medium cursor-pointer max-w-[200px] sm:max-w-[300px] md:max-w-[420px] lg:max-w-[480px] truncate"
            >
              <optgroup label={isMalay ? '🌊 Selat Johor' : '🌊 Johor Strait'}>
                {MALAYSIA_TIDE_STATIONS.filter((s) => s.sectorId === 'johor-strait' || s.id.includes('johor')).map(
                  (s) => (
                    <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                      {isMalay ? s.nameBM : s.name}
                    </option>
                  )
                )}
              </optgroup>
              <optgroup label={isMalay ? '⚓ Selat Melaka (Pantai Barat)' : '⚓ Malacca Strait (West Coast)'}>
                {MALAYSIA_TIDE_STATIONS.filter(
                  (s) =>
                    s.sectorId === 'peninsular-west-central' ||
                    s.sectorId === 'peninsular-west-north'
                ).map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                    {isMalay ? s.nameBM : s.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label={isMalay ? '🏝️ Laut China Selatan (Pantai Timur)' : '🏝️ South China Sea (East Coast)'}>
                {MALAYSIA_TIDE_STATIONS.filter(
                  (s) =>
                    s.sectorId === 'johor-east-coast' ||
                    s.sectorId === 'peninsular-east-north'
                ).map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                    {isMalay ? s.nameBM : s.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label={isMalay ? '🐚 Sabah & W.P. Labuan' : '🐚 Sabah & Labuan'}>
                {MALAYSIA_TIDE_STATIONS.filter(
                  (s) =>
                    s.sectorId === 'sabah-west-coast' ||
                    s.sectorId === 'sabah-east-coast' ||
                    s.sectorId === 'labuan-brunei-bay'
                ).map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                    {isMalay ? s.nameBM : s.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label={isMalay ? '🌊 Perairan Sarawak' : '🌊 Sarawak Waters'}>
                {MALAYSIA_TIDE_STATIONS.filter((s) => s.sectorId === 'sarawak-waters').map(
                  (s) => (
                    <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                      {isMalay ? s.nameBM : s.name}
                    </option>
                  )
                )}
              </optgroup>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center text-center space-y-2">
          <RefreshCw className="w-6 h-6 text-cyan-400 animate-spin" />
          <span className="text-xs text-slate-400">
            {isMalay ? 'Memuatkan data pasang surut marin...' : 'Fetching marine tide levels...'}
          </span>
        </div>
      ) : tideData ? (
        <>
          {/* Key Metrics / KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {/* 1. Current Sea Level */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    {isMalay ? 'Paras Semasa (MSL)' : 'Current Sea Level'}
                  </span>
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-800">
                    LIVE
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-xl sm:text-2xl font-black font-mono text-cyan-300">
                    {tideData.currentHeight > 0 ? `+${tideData.currentHeight}` : tideData.currentHeight}
                  </span>
                  <span className="text-xs font-semibold text-slate-400">m</span>
                </div>
                <div className="flex items-center gap-1 text-[11px] font-bold mt-0.5">
                  {tideData.trend === 'rising' ? (
                    <span className="text-emerald-400 flex items-center gap-0.5">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      {isMalay ? 'Air Pasang' : 'Rising (Flood)'}
                    </span>
                  ) : (
                    <span className="text-amber-400 flex items-center gap-0.5">
                      <ArrowDownRight className="w-3.5 h-3.5" />
                      {isMalay ? 'Air Surut' : 'Falling (Ebb)'}
                    </span>
                  )}
                </div>
              </div>

              {/* Exact Observation Time */}
              <div className="mt-2 pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400">
                <span className="text-slate-500 font-medium">
                  {isMalay ? 'Waktu Semasa:' : 'Observed At:'}
                </span>
                <span className="font-mono text-cyan-300 font-bold">
                  {currentTime.toLocaleTimeString(isMalay ? 'ms-MY' : 'en-MY', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                  })}
                </span>
              </div>
            </div>

            {/* 2. Next High Tide */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                  {isMalay ? 'Pasang Seterusnya' : 'Next High Tide'}
                </span>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-base sm:text-lg font-bold font-mono text-white">
                    {tideData.nextHighTide?.formattedTime || '--:--'}
                  </span>
                  <span className="text-[11px] text-cyan-300 font-mono font-semibold">
                    {tideData.nextHighTide
                      ? `${tideData.nextHighTide.height > 0 ? '+' : ''}${tideData.nextHighTide.height} m`
                      : 'N/A'}
                  </span>
                </div>
              </div>

              {/* Date of Next High Tide */}
              <div className="mt-2 pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[10px]">
                <span className="text-slate-500">{isMalay ? 'Tarikh:' : 'Date:'}</span>
                <span className="font-mono text-slate-300 font-medium">
                  {formatExtremeDay(tideData.nextHighTide?.time, isMalay)}
                </span>
              </div>
            </div>

            {/* 3. Next Low Tide */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                  {isMalay ? 'Surut Seterusnya' : 'Next Low Tide'}
                </span>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-base sm:text-lg font-bold font-mono text-white">
                    {tideData.nextLowTide?.formattedTime || '--:--'}
                  </span>
                  <span className="text-[11px] text-indigo-300 font-mono font-semibold">
                    {tideData.nextLowTide
                      ? `${tideData.nextLowTide.height > 0 ? '+' : ''}${tideData.nextLowTide.height} m`
                      : 'N/A'}
                  </span>
                </div>
              </div>

              {/* Date of Next Low Tide */}
              <div className="mt-2 pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[10px]">
                <span className="text-slate-500">{isMalay ? 'Tarikh:' : 'Date:'}</span>
                <span className="font-mono text-slate-300 font-medium">
                  {formatExtremeDay(tideData.nextLowTide?.time, isMalay)}
                </span>
              </div>
            </div>

            {/* 4. Tidal Phase & Flushing Status */}
            <div
              className={`border rounded-xl p-2.5 flex flex-col justify-between ${
                tideData.tidalPhase === 'spring'
                  ? 'bg-emerald-950/40 border-emerald-800/80 text-emerald-300'
                  : tideData.tidalPhase === 'neap'
                  ? 'bg-amber-950/40 border-amber-800/80 text-amber-300'
                  : 'bg-slate-950/70 border-slate-800 text-slate-200'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-90">
                {isMalay ? 'Fasa Pasang Surut' : 'Tidal Phase'}
              </span>
              <div className="mt-1 font-bold text-xs sm:text-sm">
                {tideData.tidalPhase === 'spring'
                  ? isMalay
                    ? '🌊 Pasang Perbani'
                    : '🌊 Spring Tide'
                  : tideData.tidalPhase === 'neap'
                  ? isMalay
                    ? '⚠️ Pasang Anak'
                    : '⚠️ Neap Tide'
                  : isMalay
                  ? 'Ayunan Sederhana'
                  : 'Moderate Tide'}
              </div>
              <span className="text-[10px] opacity-80 font-mono">
                {isMalay ? 'Julat 24j:' : '24h Range:'} {tideData.tidalRange24h} m
              </span>
            </div>
          </div>

          {/* Operational & HAB Oceanographic Advisories (Side-by-side in Wide View) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
            {/* Boat Departure & Navigational Clearance Advisory (For Fishermen, Cage Farms & Patrol Boats) */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex flex-col justify-between gap-2.5 shadow-md">
              <div className="flex items-start gap-3">
                <div
                  className={`p-2.5 rounded-xl border text-lg shrink-0 flex items-center justify-center ${
                    tideData.currentHeight >= 0.8
                      ? 'bg-emerald-950/80 border-emerald-500/80 text-emerald-300 shadow-sm shadow-emerald-950'
                      : tideData.currentHeight >= 0.2
                      ? 'bg-amber-950/80 border-amber-500/80 text-amber-300 shadow-sm shadow-amber-950'
                      : 'bg-rose-950/80 border-rose-500/80 text-rose-300 shadow-sm shadow-rose-950 animate-pulse'
                  }`}
                >
                  🛥️
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                      {isMalay ? 'Panduan Keluar Masuk Bot & Pangkalan' : 'Boat Launch & Navigational Clearance'}
                    </span>
                    <span
                      className={`px-2 py-0.2 rounded text-[10px] font-bold border ${
                        tideData.currentHeight >= 0.8
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                          : tideData.currentHeight >= 0.2
                          ? 'bg-amber-950 text-amber-300 border-amber-700'
                          : 'bg-rose-950 text-rose-300 border-rose-700 animate-pulse'
                      }`}
                    >
                      {tideData.currentHeight >= 0.8
                        ? isMalay
                          ? '🟢 PARAS SELAMAT'
                          : '🟢 SAFE DRAFT'
                        : tideData.currentHeight >= 0.2
                        ? isMalay
                          ? '🟡 BERHATI-HATI'
                          : '🟡 CAUTION'
                        : isMalay
                        ? '🔴 AWAS AIR SURUT / CETEK'
                        : '🔴 SHALLOW WATER'}
                    </span>
                  </div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-white mt-1">
                    {tideData.currentHeight >= 0.8
                      ? isMalay
                        ? 'Paras Air Dalam: Laluan Bot & Enjin Selamat Keluar/Masuk Jeti'
                        : 'Deep Water Draft: Favorable for Boat Launch & Jetty Return'
                      : tideData.currentHeight >= 0.2
                      ? isMalay
                        ? 'Paras Air Sederhana: Bot Draf Rendah Sahaja / Perhatikan Alur Muara'
                        : 'Moderate Depth: Low-Draft Boats Only / Watch Estuary Channels'
                      : isMalay
                      ? 'Awas Air Surut: Bot Sukar Keluar / Risiko Terkandas di Beting Pasir & Tebing Lumpur'
                      : 'Low Tide Alert: Boats Grounded / High Risk of Striking Estuary Sandbars'}
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    {tideData.currentHeight < 0.2
                      ? isMalay
                        ? `Paras air kini ${tideData.currentHeight > 0 ? '+' : ''}${tideData.currentHeight}m MSL. Sebaiknya tunggu air mula pasang naik menjelang ${tideData.nextHighTide?.formattedTime || 'beberapa jam lagi'} untuk mengelakkan enjin bot tersangkut lumpur.`
                        : `Current level is ${tideData.currentHeight > 0 ? '+' : ''}${tideData.currentHeight}m MSL. Recommend postponing boat departure until flood tide approaches near ${tideData.nextHighTide?.formattedTime || 'next cycle'} to avoid hull grounding.`
                      : isMalay
                      ? `Kedalaman mencukupi (${tideData.currentHeight > 0 ? '+' : ''}${tideData.currentHeight}m MSL). ${tideData.trend === 'rising' ? 'Air sedang pasang naik (arus masuk).' : 'Air sedang surut turun, rancang waktu balik pangkalan.'}`
                      : `Navigable water depth (${tideData.currentHeight > 0 ? '+' : ''}${tideData.currentHeight}m MSL). ${tideData.trend === 'rising' ? 'Flooding tide.' : 'Ebbing tide, plan return before low water.'}`}
                  </p>
                </div>
              </div>

              {tideData.nextHighTide && (
                <div className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 flex items-center justify-between text-xs font-mono mt-1">
                  <span className="text-[10px] text-slate-400 font-sans uppercase font-bold">
                    {isMalay ? 'Puncak Air Pasang Seterusnya:' : 'Next High Water Peak:'}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-400 font-sans">
                      {formatExtremeDay(tideData.nextHighTide.time, isMalay)}
                    </span>
                    <span className="font-bold text-cyan-300">
                      {tideData.nextHighTide.formattedTime} ({tideData.nextHighTide.height > 0 ? '+' : ''}{tideData.nextHighTide.height}m)
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* HAB Ecological Oceanographic Advisory */}
            <div
              className={`p-3 rounded-xl border text-xs flex flex-col justify-between gap-2 shadow-md ${
                tideData.habFlushingStatus === 'stagnant_bloom_risk'
                  ? 'bg-amber-950/60 border-amber-600/70 text-amber-200'
                  : 'bg-cyan-950/40 border-cyan-800/60 text-cyan-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {tideData.habFlushingStatus === 'stagnant_bloom_risk' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <strong className="font-semibold block mb-1 text-white">
                    {isMalay ? 'Hubungkait Dinamik HAB & Pasang Surut:' : 'HAB Tidal Dynamics & Flushing:'}
                  </strong>
                  <p className="text-[11px] leading-relaxed opacity-90">
                    {isMalay ? tideData.habRiskImplicationBM : tideData.habRiskImplication}
                  </p>
                </div>
              </div>

              <div className="bg-slate-950/60 border border-slate-800/60 rounded-lg px-2.5 py-1.5 flex items-center justify-between text-[11px] font-mono mt-auto">
                <span className="text-slate-400">
                  {isMalay ? 'Status Hidrodinamik Arus:' : 'Hydrodynamic State:'}
                </span>
                <span
                  className={`font-bold ${
                    tideData.habFlushingStatus === 'high_flushing'
                      ? 'text-emerald-400'
                      : tideData.habFlushingStatus === 'moderate_flushing'
                      ? 'text-cyan-400'
                      : 'text-amber-400'
                  }`}
                >
                  {tideData.habFlushingStatus === 'high_flushing'
                    ? isMalay
                      ? 'Pembersihan Kuat (Flushing)'
                      : 'High Tidal Flushing'
                    : tideData.habFlushingStatus === 'moderate_flushing'
                    ? isMalay
                      ? 'Ayunan Sederhana'
                      : 'Moderate Tidal Flow'
                    : isMalay
                    ? 'Risiko Takungan Alga (Stagnant)'
                    : 'Stagnant Water / Bloom Risk'}
                </span>
              </div>
            </div>
          </div>

          {/* Time Window Selector & Active Chart Range */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs pt-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                {isMalay ? 'Lekuk Pasang Surut (Jam)' : 'Hourly Tide Curve'}
              </span>
              {chartDateRange && (
                <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950/60 border border-cyan-800/60 px-2 py-0.5 rounded-md flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-cyan-400" />
                  {chartDateRange}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 self-start sm:self-auto">
              <button
                onClick={() => setTimeWindow('24h')}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                  timeWindow === '24h'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                24j
              </button>
              <button
                onClick={() => setTimeWindow('48h')}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                  timeWindow === '48h'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                48j
              </button>
              <button
                onClick={() => setTimeWindow('all')}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                  timeWindow === 'all'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {isMalay ? '4 Hari' : '4 Days'}
              </button>
            </div>
          </div>

          {/* Recharts Continuous Area Chart */}
          <div className="h-[200px] sm:h-[240px] md:h-[270px] lg:h-[310px] w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartPoints} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="tideGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.8} />
                    <stop offset="50%" stopColor="#0284c7" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#0f172a" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} vertical={false} />
                <XAxis
                  dataKey="time"
                  stroke="#64748b"
                  fontSize={10}
                  tickFormatter={(val) => {
                    const d = new Date(val);
                    const timeStr = d.toLocaleTimeString(isMalay ? 'ms-MY' : 'en-MY', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    });
                    // For 48h and all views: include day/month prefix so multi-day curves are obvious
                    if (timeWindow === 'all' || timeWindow === '48h') {
                      const dayMonth = `${d.getDate()}/${d.getMonth() + 1}`;
                      return `${dayMonth} ${timeStr}`;
                    }
                    // For 24h: show date at midnight (00:00)
                    if (d.getHours() === 0) {
                      const dayMonth = `${d.getDate()}/${d.getMonth() + 1}`;
                      return `${dayMonth} 00:00`;
                    }
                    return timeStr;
                  }}
                />
                <YAxis
                  stroke="#64748b"
                  fontSize={10}
                  tickFormatter={(val) => `${val}m`}
                  domain={['auto', 'auto']}
                />
                <Tooltip content={<CustomTooltip />} />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="2 2" />
                {nowPoint && (
                  <ReferenceLine
                    x={nowPoint.time}
                    stroke="#f59e0b"
                    strokeWidth={2}
                    label={{
                      value: `${isMalay ? 'KINI' : 'NOW'} (${currentTime.toLocaleTimeString(
                        isMalay ? 'ms-MY' : 'en-MY',
                        { hour: '2-digit', minute: '2-digit', hour12: false }
                      )})`,
                      position: 'top',
                      fill: '#f59e0b',
                      fontSize: 10,
                      fontWeight: 'bold',
                    }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="height"
                  stroke="#38bdf8"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#tideGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Upcoming High & Low Cycles Quick Strip */}
          {!compact && tideData.extremes.length > 0 && (
            <div className="mt-1 pt-2 border-t border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                {isMalay ? 'Kitaran Puncak Pasang & Surut Seterusnya:' : 'Upcoming High & Low Tide Peaks:'}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {tideData.extremes.slice(0, 4).map((ext, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-2 text-xs flex items-center justify-between"
                  >
                    <div>
                      <span
                        className={`text-[10px] font-bold block ${
                          ext.type === 'high' ? 'text-cyan-400' : 'text-indigo-400'
                        }`}
                      >
                        {ext.type === 'high'
                          ? isMalay
                            ? '▲ Pasang'
                            : '▲ High'
                          : isMalay
                          ? '▼ Surut'
                          : '▼ Low'}
                      </span>
                      <span className="text-[11px] text-slate-200 font-bold block font-mono">
                        {ext.formattedTime}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono block">
                        {formatExtremeDay(ext.time, isMalay)}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-white text-xs">
                      {ext.height > 0 ? `+${ext.height}` : ext.height}m
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Chart Metadata & Timestamp Footer */}
          <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-500 gap-1 font-mono">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-cyan-400/80" />
              <span>
                {isMalay
                  ? `Zon Piawai: UTC+8 (Waktu Malaysia) • Kemaskini: ${formatLiveFullDate(currentTime, true)} ${formatLiveTime(currentTime, true)}`
                  : `Standard Zone: UTC+8 (Malaysia Time) • Refreshed: ${formatLiveFullDate(currentTime, false)} ${formatLiveTime(currentTime, false)}`}
              </span>
            </span>
            <span className="text-[10px] text-slate-500 font-sans">
              {tideData.source === 'open-meteo-marine' ? 'Model Hidrodinamik Open-Meteo Marine' : 'Harmoni Astronomi Laut'}
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
};
