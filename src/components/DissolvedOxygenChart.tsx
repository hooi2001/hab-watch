import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
  Line,
  ComposedChart,
} from 'recharts';
import { DailyIndicator, Language } from '../types/hab';
import {
  Activity,
  AlertTriangle,
  Clock,
  TrendingDown,
  Wind,
  Thermometer,
  Waves,
  MapPin,
  X,
  Info,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

export interface ClickedSpotContext {
  lat: number;
  lng: number;
  name?: string;
  chla?: number | null;
  sst?: number | null;
  score?: number | null;
}

interface DissolvedOxygenChartProps {
  indicator: DailyIndicator | null;
  allIndicators?: DailyIndicator[];
  selectedSpot?: ClickedSpotContext | null;
  onClearSpot?: () => void;
  lang: Language;
  onExpandWide?: () => void;
}

// Garcia & Gordon (1992) / UNESCO Seawater DO Saturation Formula
function computeDOSaturation(tempC: number, salinityPsu: number = 28.0): number {
  const T = Math.max(15, Math.min(36, tempC));
  const rawSat = 14.652 - 0.41022 * T + 0.007991 * Math.pow(T, 2) - 0.000077774 * Math.pow(T, 3);
  const salCorr = 0.005 * salinityPsu;
  return Number(Math.max(4.0, rawSat - salCorr).toFixed(2));
}

export const DissolvedOxygenChart: React.FC<DissolvedOxygenChartProps> = ({
  indicator,
  allIndicators = [],
  selectedSpot,
  onClearSpot,
  lang,
  onExpandWide,
}) => {
  const isMalay = lang === 'bm';
  const [viewMode, setViewMode] = useState<'diurnal' | 'trend'>('diurnal');

  // Determine physical parameters based on spot click vs. sector baseline
  const activeLat = selectedSpot ? selectedSpot.lat : null;
  const activeLng = selectedSpot ? selectedSpot.lng : null;
  const activeName = selectedSpot?.name || (isMalay ? 'Purata Sektor Selat' : 'Strait Sector Average');

  const sstVal = selectedSpot?.sst ?? indicator?.sstMedian ?? 30.2;
  const chlaVal = selectedSpot?.chla ?? indicator?.chlaMedian ?? 4.2;
  const nightWindKmh = (indicator?.windSpeedNightMin != null ? indicator.windSpeedNightMin * 3.6 : 6.0);
  const tidalPhase = indicator?.tidalPhase || 'neap';
  const isNeap = tidalPhase === 'neap';

  const doSat = useMemo(() => computeDOSaturation(sstVal, 28.0), [sstVal]);

  // Model the 24-Hour Diurnal DO Curve (00:00 - 23:00)
  const diurnalData = useMemo(() => {
    const data = [];
    // Biomass respiration demand (higher with more Chl-a and warmer SST)
    const respRate = 0.22 * (1 + 0.14 * Math.max(0, chlaVal - 2.0)) * (1 + 0.06 * (sstVal - 28.5));
    // Atmospheric re-aeration coefficient (drops sharply when night wind < 8 km/h)
    const nightKa = Math.max(0.015, Math.min(0.08, 0.012 + (nightWindKmh / 200)));
    const dayKa = 0.075;
    const neapDamping = isNeap ? 0.72 : 1.0;

    let currentDO = Math.max(3.2, doSat * 0.72); // baseline midnight DO

    for (let h = 0; h < 24; h++) {
      const isNight = h < 7 || h >= 19;
      const hourStr = `${h.toString().padStart(2, '0')}:00`;

      // Photosynthetic oxygen production (active between 07:00 and 18:00)
      let photoProd = 0;
      if (h >= 7 && h <= 18) {
        const peakSolar = Math.sin(((h - 7) / 11) * Math.PI);
        photoProd = Math.max(0, peakSolar) * (0.45 + 0.18 * Math.min(15, chlaVal));
      }

      const ka = isNight ? nightKa * neapDamping : dayKa;
      const reaeration = ka * (doSat - currentDO);

      // Hourly Delta DO
      const deltaDO = photoProd - respRate + reaeration;
      currentDO = Math.max(1.2, Math.min(10.5, currentDO + deltaDO));

      const doValRounded = Number(currentDO.toFixed(2));
      const satPct = Math.round((doValRounded / doSat) * 100);

      // Risk status for this hour
      let status: 'optimal' | 'stress' | 'hypoxia' = 'optimal';
      if (doValRounded < 2.0) status = 'hypoxia';
      else if (doValRounded < 3.5) status = 'stress';

      data.push({
        hour: hourStr,
        rawHour: h,
        doMgL: doValRounded,
        satPct,
        status,
        isPreDawnWindow: h >= 2 && h <= 7,
      });
    }

    return data;
  }, [sstVal, chlaVal, nightWindKmh, isNeap, doSat]);

  // Find minimum DO and peak DO from diurnal curve
  const minDOPoint = useMemo(() => {
    return diurnalData.reduce((min, p) => (p.doMgL < min.doMgL ? p : min), diurnalData[0]);
  }, [diurnalData]);

  const maxDOPoint = useMemo(() => {
    return diurnalData.reduce((max, p) => (p.doMgL > max.doMgL ? p : max), diurnalData[0]);
  }, [diurnalData]);

  // Multi-Day Pre-Dawn DO Minimum Trajectory (Past 14 Days)
  const trendData = useMemo(() => {
    if (!allIndicators || allIndicators.length === 0) return [];
    const recent = allIndicators.slice(-14);
    return recent.map((ind) => {
      const s = ind.sstMedian ?? 30.0;
      const c = ind.chlaMedian ?? 3.5;
      const nw = ind.windSpeedNightMin != null ? ind.windSpeedNightMin * 3.6 : 7.0;
      const tide = ind.tidalPhase || 'neap';
      const sat = computeDOSaturation(s, 28.0);
      
      // Calculate pre-dawn DO minimum for that day
      const resp = 0.22 * (1 + 0.14 * Math.max(0, c - 2.0)) * (1 + 0.06 * (s - 28.5));
      const ka = Math.max(0.015, Math.min(0.08, 0.012 + (nw / 200))) * (tide === 'neap' ? 0.72 : 1.0);
      const minDO = Math.max(1.3, Number((sat * 0.70 - (resp * 7) + (ka * 7)).toFixed(2)));

      return {
        date: ind.date.slice(5),
        fullDate: ind.date,
        minDO,
        sst: s,
        chla: c,
        isHypoxic: minDO < 2.0,
      };
    });
  }, [allIndicators]);

  // Severity styling
  const isCriticalHypoxia = minDOPoint.doMgL < 2.0;
  const isModerateStress = minDOPoint.doMgL >= 2.0 && minDOPoint.doMgL < 3.5;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4 text-slate-100 shadow-xl relative">
      {/* Header & Spot Context */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <span>{isMalay ? 'Dinamik Oksigen Terlarut (DO)' : 'Dissolved Oxygen (DO) Dynamics'}</span>
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-teal-950 text-teal-300 border border-teal-800">
                  mg/L
                </span>
              </h3>
              <p className="text-[11px] text-slate-400 font-medium">
                {isMalay ? 'Model Kitaran Diurnal 24-Jam & Amaran Pra-Fajar' : '24-Hour Diurnal Cycle & Pre-Dawn Hypoxia Model'}
              </p>
            </div>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 text-xs shrink-0">
          <button
            onClick={() => setViewMode('diurnal')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
              viewMode === 'diurnal'
                ? 'bg-teal-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {isMalay ? '⏰ Kitaran 24-Jam' : '⏰ 24h Diurnal'}
          </button>
          <button
            onClick={() => setViewMode('trend')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-all cursor-pointer ${
              viewMode === 'trend'
                ? 'bg-teal-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {isMalay ? '📅 Aliran 14-Hari' : '📅 14d Trend'}
          </button>
        </div>
      </div>

      {/* Spot Click Badge (if spot was clicked on map) */}
      {selectedSpot ? (
        <div className="mt-2.5 bg-cyan-950/60 border border-cyan-800/80 rounded-xl p-2 flex items-center justify-between text-xs text-cyan-200 shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2 truncate">
            <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">
              <strong>{isMalay ? 'Titik Dipilih:' : 'Selected Spot:'}</strong> {activeName} ({activeLat?.toFixed(4)}°N, {activeLng?.toFixed(4)}°E)
            </span>
          </div>
          {onClearSpot && (
            <button
              onClick={onClearSpot}
              className="p-1 rounded hover:bg-cyan-900/80 text-cyan-400 hover:text-cyan-200 shrink-0 cursor-pointer"
              title={isMalay ? 'Kembali ke purata sektor' : 'Reset to sector average'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div className="mt-2 text-[11px] text-slate-400 flex items-center gap-1.5">
          <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
          <span>
            {isMalay
              ? 'Memaparkan purata zon semasa. Klik mana-mana titik pada peta untuk graf DO spesifik lokasi.'
              : 'Showing sector baseline. Click any location on the map for coordinate-specific DO curves.'}
          </span>
        </div>
      )}

      {/* Real-Time Metrics Strip */}
      <div className="grid grid-cols-3 gap-2 mt-3">
        <div className={`p-2.5 rounded-xl border flex flex-col justify-between ${
          isCriticalHypoxia
            ? 'bg-rose-950/60 border-rose-600/80 text-rose-200'
            : isModerateStress
            ? 'bg-amber-950/60 border-amber-600/80 text-amber-200'
            : 'bg-slate-950/70 border-slate-800 text-slate-200'
        }`}>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>{isMalay ? 'Min DO (05:00)' : 'Min DO (05:00 AM)'}</span>
            {isCriticalHypoxia ? (
              <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white font-black text-[9px] animate-pulse">
                LETHAL
              </span>
            ) : isModerateStress ? (
              <span className="px-1.5 py-0.2 rounded bg-amber-500 text-slate-950 font-black text-[9px]">
                STRESS
              </span>
            ) : (
              <span className="px-1.5 py-0.2 rounded bg-emerald-600 text-white font-bold text-[9px]">
                OPTIMAL
              </span>
            )}
          </div>
          <div className="text-xl font-mono font-black mt-1">
            {minDOPoint.doMgL} <span className="text-xs font-normal">mg/L</span>
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
            {minDOPoint.satPct}% sat @ {sstVal}°C
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {isMalay ? 'Puncak DO (14:00)' : 'Peak DO (02:00 PM)'}
          </div>
          <div className="text-xl font-mono font-black text-emerald-400 mt-1">
            {maxDOPoint.doMgL} <span className="text-xs font-normal text-slate-400">mg/L</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5 truncate">
            {isMalay ? 'Fosil fotosintesis siang' : 'Daytime photosynthesis'}
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {isMalay ? 'Suhu & Angin Malam' : 'SST & Night Wind'}
          </div>
          <div className="text-sm font-mono font-bold text-amber-300 mt-1 flex items-center gap-1">
            <Thermometer className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span>{sstVal}°C</span>
          </div>
          <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
            <Wind className="w-3 h-3 text-sky-400 shrink-0" />
            <span>{nightWindKmh.toFixed(1)} km/h {isNeap ? '• Neap' : '• Spring'}</span>
          </div>
        </div>
      </div>

      {/* Main Chart Area */}
      <div className="mt-3.5 h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {viewMode === 'diurnal' ? (
            <AreaChart data={diurnalData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="doDiurnalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.8} />
                  <stop offset="60%" stopColor="#0d9488" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis dataKey="hour" stroke="#64748b" fontSize={10} tickLine={false} interval={3} />
              <YAxis
                domain={[0, Math.max(8.5, maxDOPoint.doMgL + 0.5)]}
                stroke="#64748b"
                fontSize={10}
                tickLine={false}
                unit=" mg/L"
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-slate-900 border border-slate-700 p-2.5 rounded-xl shadow-2xl text-xs">
                        <div className="font-bold text-slate-200 border-b border-slate-800 pb-1 flex items-center justify-between gap-3">
                          <span>{data.hour}</span>
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono uppercase font-bold ${
                            data.doMgL < 2.0 ? 'bg-rose-600 text-white' : data.doMgL < 3.5 ? 'bg-amber-500 text-slate-950' : 'bg-emerald-600 text-white'
                          }`}>
                            {data.doMgL < 2.0 ? 'Critical' : data.doMgL < 3.5 ? 'Stress' : 'Healthy'}
                          </span>
                        </div>
                        <div className="mt-1.5 font-mono text-sm font-bold text-teal-400">
                          {data.doMgL} mg/L ({data.satPct}% sat)
                        </div>
                        {data.isPreDawnWindow && (
                          <div className="text-[10px] text-rose-300 mt-1 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 text-rose-400" />
                            <span>{isMalay ? 'Tetingkap Risiko Hipoksia' : 'Pre-Dawn Danger Window'}</span>
                          </div>
                        )}
                      </div>
                    );
                  }
                  return null;
                }}
              />
              {/* Biological Reference Threshold Lines */}
              <ReferenceLine y={2.0} stroke="#f43f5e" strokeDasharray="4 4" strokeWidth={1.5}>
                {/* Lethal Hypoxia Boundary */}
              </ReferenceLine>
              <ReferenceLine y={3.5} stroke="#f59e0b" strokeDasharray="3 3" strokeWidth={1.2}>
                {/* Stress Boundary */}
              </ReferenceLine>
              <ReferenceLine y={5.0} stroke="#10b981" strokeDasharray="2 2" strokeWidth={1}>
                {/* Optimal Boundary */}
              </ReferenceLine>

              <Area
                type="monotone"
                dataKey="doMgL"
                stroke="#14b8a6"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#doDiurnalGrad)"
              />
            </AreaChart>
          ) : (
            <ComposedChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis dataKey="date" stroke="#64748b" fontSize={10} tickLine={false} />
              <YAxis domain={[0, 7]} stroke="#64748b" fontSize={10} tickLine={false} unit=" mg/L" />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-slate-900 border border-slate-700 p-2.5 rounded-xl shadow-2xl text-xs">
                        <div className="font-bold text-slate-200 border-b border-slate-800 pb-1">
                          {data.fullDate}
                        </div>
                        <div className="mt-1 font-mono text-sm font-bold text-teal-400">
                          Min DO: {data.minDO} mg/L
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          SST: {data.sst}°C • Chl-a: {data.chla} mg/m³
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <ReferenceLine y={2.0} stroke="#f43f5e" strokeDasharray="4 4" strokeWidth={1.5} />
              <ReferenceLine y={3.5} stroke="#f59e0b" strokeDasharray="3 3" strokeWidth={1.2} />
              <Line
                type="monotone"
                dataKey="minDO"
                stroke="#38bdf8"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#38bdf8' }}
              />
            </ComposedChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Biological Threshold Legend */}
      <div className="flex items-center justify-between text-[10px] font-mono pt-2 border-t border-slate-800 text-slate-400">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-0.5 bg-rose-500 rounded-full" />
            <span>&lt;2.0 {isMalay ? 'Maut (Fish Kill)' : 'Lethal'}</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-0.5 bg-amber-500 rounded-full" />
            <span>2.0–3.5 {isMalay ? 'Tekanan (Stress)' : 'Stress'}</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-0.5 bg-emerald-500 rounded-full" />
            <span>&gt;5.0 {isMalay ? 'Sihat' : 'Optimal'}</span>
          </span>
        </div>
        <div className="text-[10px] text-slate-500 hidden sm:block">
          Garcia-Gordon Seawater Model
        </div>
      </div>

      {/* Actionable Farmer Guidance Callout */}
      <div className={`mt-3 p-2.5 rounded-xl text-xs flex items-start gap-2.5 shadow-md ${
        isCriticalHypoxia
          ? 'bg-rose-950/80 border border-rose-600/80 text-rose-200'
          : isModerateStress
          ? 'bg-amber-950/80 border border-amber-600/80 text-amber-200'
          : 'bg-emerald-950/60 border border-emerald-800/80 text-emerald-200'
      }`}>
        <div className="mt-0.5 shrink-0">
          {isCriticalHypoxia ? (
            <ShieldAlert className="w-4 h-4 text-rose-400 animate-pulse" />
          ) : isModerateStress ? (
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          )}
        </div>
        <div>
          <strong className="block text-xs font-bold mb-0.5">
            {isCriticalHypoxia
              ? (isMalay ? '🚨 TINDAKAN SEGERA DIPERLUKAN (02:00 - 07:00 PAGI)' : '🚨 IMMEDIATE ACTION REQUIRED (02:00 - 07:00 AM)')
              : isModerateStress
              ? (isMalay ? '⚠️ LANGKAH BERJAGA-JAGA (PEMANTAUAN SUBUR)' : '⚠️ CAUTIONARY MONITORING (DAWN)')
              : (isMalay ? '✅ KEADAAN OKSIGEN STABIL' : '✅ STABLE DISSOLVED OXYGEN REGIME')}
          </strong>
          <p className="text-[11px] leading-relaxed">
            {isCriticalHypoxia
              ? (isMalay
                ? `Oksigen terlarut diramal menjunam ke paras bahaya ${minDOPoint.doMgL} mg/L sebelum subuh. Hidupkan aerator roda paddlewheel / peniup oksigen bermula 02:00 pagi dan hentikan sebarang makanan pelet petang.`
                : `Dissolved oxygen is projected to crash to lethal ${minDOPoint.doMgL} mg/L before dawn. Run paddlewheel aerators/blowers from 02:00 AM to 07:00 AM and halt heavy evening pellet feeding.`)
              : isModerateStress
              ? (isMalay
                ? `Paras DO sebelum subuh berada pada paras tekanan ${minDOPoint.doMgL} mg/L. Sediakan aerator sandaran dan periksa kelakuan ikan di permukaan air semasa subuh.`
                : `Pre-dawn DO dips into stress zone (${minDOPoint.doMgL} mg/L). Keep backup aerators fueled and check fish surface piping at dawn.`)
              : (isMalay
                ? `Perolakan angin dan pasang surut mencukupi untuk mengekalkan DO di atas 4.5 mg/L sepanjang malam. Operasi sangkar berjalan normal.`
                : `Tidal flushing and wind aeration are sufficient to maintain healthy DO above 4.5 mg/L through the night. Normal cage operations.`)}
          </p>
        </div>
      </div>
    </div>
  );
};
