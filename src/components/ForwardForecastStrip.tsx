import React from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Navigation,
  Wind,
  CloudRain,
  Waves,
  Sparkles,
  CalendarClock,
} from 'lucide-react';
import { ForwardForecastResult } from '../services/forwardForecastService';
import { Language, RiskLevel } from '../types/hab';

interface ForwardForecastStripProps {
  forecast: ForwardForecastResult | null;
  lang: Language;
  showDriftOnMap: boolean;
  onToggleDriftOnMap: () => void;
}

function getRiskStyle(level: RiskLevel) {
  switch (level) {
    case 'high_risk':
      return {
        border: 'border-rose-500/60',
        bg: 'bg-rose-950/40',
        text: 'text-rose-300',
        badge: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
        labelEN: 'HIGH RISK',
        labelBM: 'RISIKO TINGGI',
      };
    case 'warning':
      return {
        border: 'border-amber-500/60',
        bg: 'bg-amber-950/35',
        text: 'text-amber-300',
        badge: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
        labelEN: 'WARNING',
        labelBM: 'AMARAN',
      };
    case 'watch':
      return {
        border: 'border-yellow-500/50',
        bg: 'bg-yellow-950/25',
        text: 'text-yellow-300',
        badge: 'bg-yellow-500/15 text-yellow-200 border-yellow-500/40',
        labelEN: 'WATCH',
        labelBM: 'WASPADA',
      };
    default:
      return {
        border: 'border-emerald-500/40',
        bg: 'bg-emerald-950/20',
        text: 'text-emerald-300',
        badge: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40',
        labelEN: 'NORMAL',
        labelBM: 'NORMAL',
      };
  }
}

export const ForwardForecastStrip: React.FC<ForwardForecastStripProps> = ({
  forecast,
  lang,
  showDriftOnMap,
  onToggleDriftOnMap,
}) => {
  if (!forecast || forecast.days.length === 0) return null;
  const isMalay = lang === 'bm';

  return (
    <section className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 sm:p-4 shadow-lg">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <div className="p-2 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 shrink-0">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-bold text-white tracking-tight">
                {isMalay
                  ? 'Unjuran Risiko Fizikal 72 Jam & Hanyutan Permukaan'
                  : '72-Hour Forward Physical Risk Forecast & Surface Drift'}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-950/80 text-cyan-300 border border-cyan-700/60">
                {isMalay ? 'ECMWF NWP + Arus Laut + Pasang Surut' : 'ECMWF NWP + Marine Currents + Lunar Tides'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {isMalay ? forecast.outlookSummaryBM : forecast.outlookSummaryEN}
            </p>
          </div>
        </div>

        <button
          onClick={onToggleDriftOnMap}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer shrink-0 self-start sm:self-center ${
            showDriftOnMap
              ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md shadow-cyan-950/50 font-bold'
              : 'bg-slate-800/90 hover:bg-slate-700 text-cyan-200 border-cyan-700/60'
          }`}
          title={
            isMalay
              ? 'Papar atau sembunyikan anak panah hanyutan 24–72 jam pada peta'
              : 'Toggle 24–72h surface bloom drift arrows on the map'
          }
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>
            {showDriftOnMap
              ? isMalay
                ? 'Anak Panah Hanyutan 72j: AKTIF'
                : '72h Drift Arrows: ON'
              : isMalay
              ? 'Papar Hanyutan 24–72j di Peta'
              : 'Show 24–72h Drift on Map'}
          </span>
        </button>
      </div>

      {/* 3-Day Forward Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {forecast.days.map((day) => {
          const style = getRiskStyle(day.riskLevel);
          const drivers = isMalay ? day.driversBM : day.driversEN;
          const deltaLabel =
            day.deltaFromToday > 0
              ? `+${day.deltaFromToday}`
              : day.deltaFromToday < 0
              ? `${day.deltaFromToday}`
              : '0';

          return (
            <div
              key={day.date}
              className={`rounded-xl border p-3 ${style.border} ${style.bg} flex flex-col justify-between gap-2`}
            >
              {/* Top: Day label + Risk badge */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white">
                    {isMalay ? day.labelBM : day.labelEN}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">{day.date}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${style.badge}`}>
                  {isMalay ? style.labelBM : style.labelEN}
                </span>
              </div>

              {/* Middle: Projected Score + Trend Delta + Drift Vector */}
              <div className="flex items-end justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className={`text-2xl font-extrabold font-mono leading-none ${style.text}`}>
                    {day.projectedScore}%
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 text-[11px] font-mono font-bold ${
                      day.trend === 'rising'
                        ? 'text-amber-300'
                        : day.trend === 'falling'
                        ? 'text-emerald-300'
                        : 'text-slate-400'
                    }`}
                  >
                    {day.trend === 'rising' ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : day.trend === 'falling' ? (
                      <TrendingDown className="w-3 h-3" />
                    ) : (
                      <Minus className="w-3 h-3" />
                    )}
                    {deltaLabel}
                  </span>
                </div>

                {/* Live Surface Drift Speed & Bearing */}
                {day.driftSpeedKnots != null && day.driftCompass && (
                  <div
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950/60 border border-cyan-800/50 text-[10px] text-cyan-200 font-mono"
                    title={
                      isMalay
                        ? 'Hanyutan permukaan gabungan (Arus Marin + 3% Angin)'
                        : 'Combined surface drift (Marine Current + 3% Wind Leeway)'
                    }
                  >
                    <Navigation
                      className="w-3 h-3 text-cyan-400 shrink-0"
                      style={{ transform: `rotate(${day.driftBearingDeg ?? 0}deg)` }}
                    />
                    <span>
                      {day.driftSpeedKnots} kt {day.driftCompass}
                    </span>
                  </div>
                )}
              </div>

              {/* Metrics mini-bar */}
              <div className="flex items-center flex-wrap gap-2 text-[10px] text-slate-300 font-mono pt-1 border-t border-slate-800/80">
                {day.windSpeedMean != null && (
                  <span className="inline-flex items-center gap-1">
                    <Wind className="w-3 h-3 text-sky-400" />
                    {day.windSpeedMean} m/s
                  </span>
                )}
                {day.precipitationMm != null && (
                  <span className="inline-flex items-center gap-1">
                    <CloudRain className="w-3 h-3 text-blue-400" />
                    {day.precipitationMm} mm
                  </span>
                )}
                {day.waveHeightMax != null && (
                  <span className="inline-flex items-center gap-1">
                    <Waves className="w-3 h-3 text-teal-400" />
                    {day.waveHeightMax} m
                  </span>
                )}
                <span className="ml-auto text-[9px] uppercase px-1.5 py-0.2 rounded bg-slate-800/90 text-slate-300 border border-slate-700/70">
                  {day.tidalStage === 'neap'
                    ? isMalay
                      ? 'Pasang Anak'
                      : 'Neap Tide'
                    : day.tidalStage === 'spring'
                    ? isMalay
                      ? 'Pasang Besar'
                      : 'Spring Tide'
                    : isMalay
                    ? 'Pasang Sederhana'
                    : 'Mid Tide'}
                </span>
              </div>

              {/* Dominant Physical Drivers */}
              <div className="flex flex-wrap gap-1">
                {drivers.map((drv, idx) => (
                  <span
                    key={idx}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-slate-950/60 text-slate-300 border border-slate-800"
                  >
                    {drv}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Scientific Honesty Footer */}
      <div className="mt-2.5 flex items-center gap-1.5 text-[10px] text-slate-400">
        <Sparkles className="w-3 h-3 text-cyan-400 shrink-0" />
        <span>
          {isMalay
            ? 'Nota Saintifik: Unjuran 72 jam ini menggunakan ramalan fizikal terbuka (Open-Meteo NWP, Arus Marin, GloFAS & Pasang Surut Lunar) berasaskan bacaan satelit hari ini — tiada data satelit masa hadapan direka.'
            : 'Scientific Note: 72-hour outlook uses open-access physical forecasts (Open-Meteo NWP, Marine Currents, GloFAS & Lunar Tides) anchored to today’s satellite pass — no future satellite pixels are fabricated.'}
        </span>
      </div>
    </section>
  );
};
