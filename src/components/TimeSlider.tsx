import React, { useEffect, useState } from 'react';
import { DailyIndicator, Language, RiskLevel, ValidationEvent } from '../types/hab';
import { getTranslation } from '../translations/i18n';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  FastForward,
  Calendar,
  Clock,
  MapPin,
} from 'lucide-react';

interface TimeSliderProps {
  indicators: DailyIndicator[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  validationEvents?: ValidationEvent[];
  lang: Language;
}

export const TimeSlider: React.FC<TimeSliderProps> = ({
  indicators,
  selectedIndex,
  onSelectIndex,
  validationEvents = [],
  lang,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const t = getTranslation(lang);

  const total = indicators.length;
  const currentIndicator = indicators[selectedIndex] || indicators[total - 1];

  // Play / Pause auto advance
  useEffect(() => {
    if (!isPlaying || total === 0) return;

    const interval = setInterval(() => {
      if (selectedIndex >= total - 1) {
        setIsPlaying(false);
      } else {
        onSelectIndex(selectedIndex + 1);
      }
    }, 1000 / speedMultiplier);

    return () => clearInterval(interval);
  }, [isPlaying, total, speedMultiplier, selectedIndex, onSelectIndex]);

  if (total === 0) return null;

  const getRiskColor = (level?: RiskLevel) => {
    switch (level) {
      case 'high_risk':
        return 'bg-rose-500';
      case 'warning':
        return 'bg-amber-500';
      case 'watch':
        return 'bg-yellow-400';
      case 'normal':
        return 'bg-emerald-500';
      case 'insufficient_data':
      default:
        return 'bg-slate-600';
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-4 text-slate-100 shadow-xl relative z-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
        {/* Date Display & Direct Date Picker */}
        <div className="flex items-center gap-3">
          <label
            className="flex items-center gap-2 bg-slate-800 hover:bg-slate-750 px-3 py-1.5 rounded-lg border border-slate-700 cursor-pointer transition-colors group"
            title={lang === 'bm' ? 'Klik untuk pilih tarikh tertentu secara terus' : 'Click to select a specific date directly'}
          >
            <Calendar className="w-4 h-4 text-cyan-400 shrink-0 group-hover:scale-110 transition-transform" />
            <input
              type="date"
              value={currentIndicator?.date || ''}
              min={indicators[0]?.date}
              max={indicators[total - 1]?.date}
              onChange={(e) => {
                const targetDate = e.target.value;
                if (!targetDate) return;
                const idx = indicators.findIndex((ind) => ind.date === targetDate);
                if (idx !== -1) {
                  onSelectIndex(idx);
                }
              }}
              className="bg-transparent font-mono text-sm sm:text-base font-bold text-white tracking-wider cursor-pointer focus:outline-none [color-scheme:dark]"
            />
          </label>

          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {lang === 'bm'
                ? `Hari ${selectedIndex + 1} drpd ${total}`
                : `Day ${selectedIndex + 1} of ${total}`}
            </span>
          </div>
        </div>

        {/* Controls: Play/Pause, Step, Speed */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onSelectIndex(Math.max(0, selectedIndex - 1))}
            disabled={selectedIndex <= 0}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 transition-colors"
            title="Previous Day"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className={`px-3 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 transition-all shadow-md ${
              isPlaying
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4" />
                <span>{t.timeControl.pause}</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>{t.timeControl.play}</span>
              </>
            )}
          </button>

          <button
            onClick={() => onSelectIndex(Math.min(total - 1, selectedIndex + 1))}
            disabled={selectedIndex >= total - 1}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 transition-colors"
            title="Next Day"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          {/* Speed Toggle */}
          <button
            onClick={() => {
              setSpeedMultiplier((curr: number) => (curr === 1 ? 2 : curr === 2 ? 4 : 1));
            }}
            className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-cyan-300 border border-slate-700 flex items-center gap-1"
            title="Playback Speed"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>{speedMultiplier}x</span>
          </button>

          {/* Jump to latest */}
          <button
            onClick={() => onSelectIndex(total - 1)}
            disabled={selectedIndex === total - 1}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-300 border border-slate-700"
          >
            {t.timeControl.latest}
          </button>
        </div>
      </div>

      {/* Interactive Track with color ticks */}
      <div className="relative pt-2 pb-1">
        <input
          type="range"
          min={0}
          max={total - 1}
          value={selectedIndex}
          onChange={(e) => {
            setIsPlaying(false);
            onSelectIndex(Number(e.target.value));
          }}
          className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400 focus:outline-none"
        />

        {/* Timeline tick strips showing daily risk color and ground-truth events */}
        <div className="flex w-full h-3 rounded overflow-hidden mt-1 gap-px items-stretch relative">
          {indicators.map((ind, i) => {
            const dayEvents = validationEvents.filter((e) => e.date === ind.date);
            const hasEvent = dayEvents.length > 0;

            return (
              <div
                key={ind.date}
                onClick={() => onSelectIndex(i)}
                className={`flex-1 h-full cursor-pointer hover:opacity-100 transition-all flex flex-col justify-end items-center relative ${
                  i === selectedIndex
                    ? 'ring-2 ring-white z-10 scale-y-125'
                    : 'opacity-75'
                } ${getRiskColor(ind.riskLevel)}`}
                title={`${ind.date}: ${ind.riskLevel} (${ind.riskScore ?? 'N/A'}/100)${
                  hasEvent ? ` • 📍 ${dayEvents.length} Ground Event(s): ${dayEvents.map((e) => e.type).join(', ')}` : ''
                }`}
              >
                {hasEvent && (
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 ring-1 ring-white mb-0.5 animate-pulse" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1">
        <span>{indicators[0]?.date}</span>
        <span className="text-slate-500">
          60-day observation window (NOAA CoastWatch & Open-Meteo)
        </span>
        <span>{indicators[total - 1]?.date}</span>
      </div>
    </div>
  );
};
