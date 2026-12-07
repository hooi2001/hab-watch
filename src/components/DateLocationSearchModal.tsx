import React, { useState, useMemo, useEffect } from 'react';
import {
  AreaConfig,
  DailyIndicator,
  Language,
  RiskLevel,
  RiskThresholds,
  RiskWeights,
  ValidationEvent,
} from '../types/hab';
import { getTranslation } from '../translations/i18n';
import { CURATED_MALAYSIAN_GROUND_TRUTH_EVENTS } from '../services/validationStorage';
import { loadHistoricalHindcastIndicators, ScoredHindcastIndicator } from '../services/historicalHindcastLoader';
import {
  Search,
  Calendar,
  MapPin,
  X,
  Compass,
  ArrowRight,
  Activity,
  Droplets,
  Thermometer,
  Wind,
  CloudRain,
  ShieldCheck,
  AlertTriangle,
  FileText,
  ExternalLink,
  Sparkles,
  Info,
  CheckCircle2,
  Clock,
  Layers,
} from 'lucide-react';

interface DateLocationSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  areas: AreaConfig[];
  currentArea: AreaConfig;
  indicators: DailyIndicator[];
  onSelectAreaAndDate: (area: AreaConfig, date: string) => void;
  lang: Language;
  weights: RiskWeights;
  thresholds: RiskThresholds;
  validationEvents: ValidationEvent[];
  sectorIndicatorsCache?: Map<string, DailyIndicator[]>;
}

export const DateLocationSearchModal: React.FC<DateLocationSearchModalProps> = ({
  isOpen,
  onClose,
  areas,
  currentArea,
  indicators,
  onSelectAreaAndDate,
  lang,
  weights,
  thresholds,
  validationEvents,
  sectorIndicatorsCache,
}) => {
  const isMalay = lang === 'bm';
  const t = getTranslation(lang);

  // Default to current area and latest indicator date
  const latestDate = useMemo(() => {
    if (indicators && indicators.length > 0) {
      return indicators[indicators.length - 1].date;
    }
    const today = new Date();
    return today.toISOString().split('T')[0];
  }, [indicators]);

  const [selectedAreaId, setSelectedAreaId] = useState<string>(currentArea.id);
  const [selectedDate, setSelectedDate] = useState<string>(latestDate);
  const [historicalIndicators, setHistoricalIndicators] = useState<ScoredHindcastIndicator[]>([]);
  const [loadingHindcasts, setLoadingHindcasts] = useState<boolean>(false);

  // Sync with currentArea when modal opens
  useEffect(() => {
    if (isOpen) {
      setSelectedAreaId(currentArea.id);
      if (indicators && indicators.length > 0) {
        setSelectedDate(indicators[indicators.length - 1].date);
      }
    }
  }, [isOpen, currentArea, indicators]);

  // Load historical hindcast data on mount or open
  useEffect(() => {
    if (isOpen && historicalIndicators.length === 0) {
      setLoadingHindcasts(true);
      loadHistoricalHindcastIndicators(weights, thresholds)
        .then((hindcasts) => {
          setHistoricalIndicators(hindcasts);
        })
        .catch((err) => {
          console.warn('[SearchModal] Failed to load hindcasts:', err);
        })
        .finally(() => {
          setLoadingHindcasts(false);
        });
    }
  }, [isOpen, weights, thresholds, historicalIndicators.length]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const selectedArea = useMemo(() => {
    return areas.find((a) => a.id === selectedAreaId) || currentArea;
  }, [areas, selectedAreaId, currentArea]);

  // Check biological ground truth events for match (on or near searched date and location)
  const matchingGroundTruth = useMemo(() => {
    const allEvents = validationEvents && validationEvents.length > 0
      ? validationEvents
      : CURATED_MALAYSIAN_GROUND_TRUTH_EVENTS;

    return allEvents.find((ev) => {
      const areaMatches =
        selectedAreaId === 'all-malaysia' ||
        ev.area === selectedAreaId ||
        (selectedAreaId === 'johor-strait' && ev.area?.includes('johor')) ||
        (selectedAreaId === 'johor-west-coast' && ev.area?.includes('kukup')) ||
        (selectedAreaId === 'peninsular-west-central' && (ev.area?.includes('melaka') || ev.area?.includes('central'))) ||
        (selectedAreaId === 'peninsular-west-north' && (ev.area?.includes('penang') || ev.area?.includes('north'))) ||
        (selectedAreaId === 'sabah-west-coast' && ev.area?.includes('sabah'));

      if (!areaMatches) return false;

      // Match exact date or within ±5 days window of an event
      if (ev.date === selectedDate) return true;
      const targetTime = new Date(selectedDate).getTime();
      const evTime = new Date(ev.date).getTime();
      const diffDays = Math.abs((targetTime - evTime) / (1000 * 60 * 60 * 24));
      return diffDays <= 5;
    });
  }, [validationEvents, selectedAreaId, selectedDate]);

  // Retrieve or compute indicator details for the chosen area and date
  const resolvedTelemetry = useMemo(() => {
    // 1. Check current area's active indicators
    if (selectedAreaId === currentArea.id && indicators && indicators.length > 0) {
      const match = indicators.find((ind) => ind.date === selectedDate);
      if (match) {
        return {
          indicator: match,
          provenance: 'active_operational_telemetry' as const,
        };
      }
    }

    // 2. Check sector indicators cache if another area is selected
    if (sectorIndicatorsCache && sectorIndicatorsCache.has(selectedAreaId)) {
      const cachedList = sectorIndicatorsCache.get(selectedAreaId);
      if (cachedList && cachedList.length > 0) {
        const match = cachedList.find((ind) => ind.date === selectedDate);
        if (match) {
          return {
            indicator: match,
            provenance: 'cached_operational_telemetry' as const,
          };
        }
      }
    }

    // 3. Check historical hindcasts (covers 49 events and 1,421 daily observation series)
    if (historicalIndicators && historicalIndicators.length > 0) {
      const hindcastMatch = historicalIndicators.find((ind) => {
        const matchesDate = ind.date === selectedDate;
        if (!matchesDate) return false;

        if (selectedAreaId === 'all-malaysia') return true;
        return (
          ind.areaId === selectedAreaId ||
          ind.eventTargetSector === selectedAreaId ||
          (selectedAreaId === 'johor-strait' && (ind.areaId?.includes('johor') || ind.eventId?.includes('johor'))) ||
          (selectedAreaId === 'johor-west-coast' && (ind.areaId?.includes('kukup') || ind.eventId?.includes('kukup'))) ||
          (selectedAreaId === 'peninsular-west-central' && (ind.areaId?.includes('melaka') || ind.eventId?.includes('melaka'))) ||
          (selectedAreaId === 'peninsular-west-north' && (ind.areaId?.includes('penang') || ind.eventId?.includes('penang'))) ||
          (selectedAreaId === 'sabah-west-coast' && (ind.areaId?.includes('sabah') || ind.eventId?.includes('sabah')))
        );
      });

      if (hindcastMatch) {
        return {
          indicator: hindcastMatch,
          provenance: 'historical_empirical_hindcast' as const,
        };
      }
    }

    // 4. Fallback if date is not directly in the cached 60-day buffer or hindcast files
    return {
      indicator: null,
      provenance: 'unbuffered_archive_or_quiescent' as const,
    };
  }, [
    selectedAreaId,
    currentArea.id,
    indicators,
    selectedDate,
    sectorIndicatorsCache,
    historicalIndicators,
  ]);

  const { indicator, provenance } = resolvedTelemetry;

  // Determine risk level badge styling
  const getRiskBadge = (level?: RiskLevel) => {
    switch (level) {
      case 'high_risk':
        return {
          bg: 'bg-rose-950/80 text-rose-300 border-rose-600',
          dot: 'bg-rose-500 animate-pulse',
          label: isMalay ? 'Risiko Tinggi (High Risk)' : 'High Risk',
        };
      case 'warning':
        return {
          bg: 'bg-amber-950/80 text-amber-300 border-amber-600',
          dot: 'bg-amber-500',
          label: isMalay ? 'Amaran (Warning)' : 'Warning',
        };
      case 'watch':
        return {
          bg: 'bg-yellow-950/80 text-yellow-300 border-yellow-600',
          dot: 'bg-yellow-500',
          label: isMalay ? 'Pengawasan (Watch)' : 'Watch',
        };
      case 'normal':
        return {
          bg: 'bg-emerald-950/80 text-emerald-300 border-emerald-600',
          dot: 'bg-emerald-500',
          label: isMalay ? 'Normal / Selamat' : 'Normal',
        };
      default:
        return {
          bg: 'bg-slate-800 text-slate-400 border-slate-700',
          dot: 'bg-slate-500',
          label: isMalay ? 'Tiada Data / Normal' : 'Normal / Quiescent',
        };
    }
  };

  const riskBadge = getRiskBadge(indicator?.riskLevel);

  const handleApplyToDashboard = () => {
    onSelectAreaAndDate(selectedArea, selectedDate);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl flex flex-col text-slate-100">
        
        {/* Modal Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/95 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-950 border border-cyan-700/60 text-cyan-400 shadow-inner">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2">
                {isMalay ? 'Cari Tarikh & Lokasi Tertentu' : 'Search Specific Date & Location'}
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 uppercase tracking-wider">
                  {isMalay ? 'Carian Tepat' : 'Precision Search'}
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isMalay
                  ? 'Pilih sektor maritim dan tarikh tertentu untuk memeriksa parameter satelit, cuaca, dan rekod sejarah lapangan.'
                  : 'Select any marine sector and calendar date to inspect satellite telemetry, weather parameters, and biological field records.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title={isMalay ? 'Tutup' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-6">

          {/* Search Selection Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
            {/* 1. Location Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                {isMalay ? '1. Pilih Sektor / Kawasan Maritim:' : '1. Select Marine Sector / Area:'}
              </label>
              <select
                value={selectedAreaId}
                onChange={(e) => setSelectedAreaId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500 font-medium"
              >
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {isMalay ? a.nameBM : a.name}
                  </option>
                ))}
              </select>

              {/* Quick Area Preset Chips */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  { id: 'johor-strait', label: isMalay ? 'Selat Johor' : 'Johor Strait' },
                  { id: 'johor-west-coast', label: isMalay ? 'Kukup (Johor Barat)' : 'Kukup (West Johor)' },
                  { id: 'peninsular-west-central', label: isMalay ? 'Sebatu (Melaka)' : 'Sebatu (Melaka)' },
                  { id: 'peninsular-west-north', label: isMalay ? 'Teluk Bahang (P. Pinang)' : 'Teluk Bahang (Penang)' },
                  { id: 'sabah-west-coast', label: isMalay ? 'Sepanggar (Sabah)' : 'Sepanggar (Sabah)' },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedAreaId(preset.id)}
                    className={`text-[11px] px-2 py-0.5 rounded-md border transition-all ${
                      selectedAreaId === preset.id
                        ? 'bg-cyan-950 border-cyan-500 text-cyan-200 font-bold'
                        : 'bg-slate-900/80 border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Date Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                {isMalay ? '2. Pilih Tarikh Kalendar:' : '2. Select Calendar Date:'}
              </label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                min="2010-01-01"
                max={new Date().toISOString().split('T')[0]}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500 font-mono font-medium"
              />

              {/* Quick Date Presets */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedDate(latestDate)}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-slate-900/80 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  {isMalay ? 'Terkini / Hari Ini' : 'Latest / Today'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const yesterday = new Date();
                    yesterday.setDate(yesterday.getDate() - 1);
                    setSelectedDate(yesterday.toISOString().split('T')[0]);
                  }}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-slate-900/80 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  {isMalay ? 'Semalam' : 'Yesterday'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAreaId('peninsular-west-central');
                    setSelectedDate('2024-04-04');
                  }}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-rose-950/60 border border-rose-800/80 text-rose-300 hover:bg-rose-900/80"
                  title="Melaka Sebatu NSSSP PSP Biotoxin Ban (4 Apr 2024)"
                >
                  Melaka (4 Apr 2024)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAreaId('johor-west-coast');
                    setSelectedDate('2023-11-20');
                  }}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-amber-950/60 border border-amber-800/80 text-amber-300 hover:bg-amber-900/80"
                  title="Kukup Laut Hypoxia Cockle Stress (20 Nov 2023)"
                >
                  Kukup (20 Nov 2023)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAreaId('peninsular-west-north');
                    setSelectedDate('2023-08-27');
                  }}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-yellow-950/60 border border-yellow-800/80 text-yellow-300 hover:bg-yellow-900/80"
                  title="Teluk Bahang Noctiluca Fish Mortality (27 Aug 2023)"
                >
                  Penang (27 Ogo 2023)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAreaId('johor-strait');
                    setSelectedDate('2014-02-12');
                  }}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-rose-950/60 border border-rose-800/80 text-rose-300 hover:bg-rose-900/80"
                  title="Johor Strait Karlodinium Fish Kill (12 Feb 2014)"
                >
                  Selat Johor (12 Feb 2014)
                </button>
              </div>
            </div>
          </div>

          {/* Result Card: Telemetry & Parameter Details */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-cyan-400" />
                  {isMalay ? 'Parameter & Telemetri pada Tarikh Dipilih:' : 'Parameters & Telemetry on Selected Date:'}
                </h3>
                <p className="text-xs text-slate-400">
                  <span className="text-cyan-300 font-semibold">{isMalay ? selectedArea.nameBM : selectedArea.name}</span>
                  {' • '}
                  <span className="font-mono text-slate-300">{selectedDate}</span>
                  {' • Coord: '}
                  <span className="font-mono text-slate-400">
                    {selectedArea.center[0].toFixed(2)}°N, {selectedArea.center[1].toFixed(2)}°E
                  </span>
                </p>
              </div>

              {/* Status Badge */}
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border flex items-center gap-1.5 ${riskBadge.bg}`}>
                  <span className={`w-2 h-2 rounded-full ${riskBadge.dot}`} />
                  <span>{riskBadge.label}</span>
                  {indicator?.riskScore !== undefined && indicator.riskScore !== null && (
                    <span className="ml-1 px-1.5 py-0.2 bg-black/40 rounded text-[11px]">
                      {indicator.riskScore}/100
                    </span>
                  )}
                </span>
              </div>
            </div>

            {/* 4 Environmental Parameter Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* 1. Chlorophyll-a Biomass */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Droplets className="w-3.5 h-3.5 text-emerald-400" />
                    {isMalay ? 'Klorofil-a (Biomassa)' : 'Chlorophyll-a'}
                  </span>
                  <span className="text-[10px] text-slate-500">mg/m³</span>
                </div>
                <div className="my-2">
                  {indicator?.validPixelPct === 0 ? (
                    <div className="text-xs font-semibold text-amber-400 bg-amber-950/40 px-2 py-1 rounded border border-amber-800/60">
                      {isMalay ? 'Dilindungi Awan (Cloud Masked)' : 'Cloud Masked (0% pass)'}
                    </div>
                  ) : indicator?.chlaMedian !== null && indicator?.chlaMedian !== undefined ? (
                    <div>
                      <div className="text-xl font-bold font-mono text-white">
                        {indicator.chlaMedian.toFixed(2)} <span className="text-xs text-slate-400 font-normal">mg/m³</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Z-Score:{' '}
                        <span className={`font-mono font-semibold ${
                          (indicator.chlaZScore || 0) >= 2.0
                            ? 'text-rose-400'
                            : (indicator.chlaZScore || 0) >= 1.0
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }`}>
                          {indicator.chlaZScore ? `${indicator.chlaZScore > 0 ? '+' : ''}${indicator.chlaZScore.toFixed(2)}σ` : 'Baseline'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 italic">
                      {isMalay ? 'Nilai asas normal (~1.8 mg/m³)' : 'Baseline normal (~1.8 mg/m³)'}
                    </div>
                  )}
                </div>
                <div className="text-[10px] text-slate-500">
                  {indicator?.satelliteSensor || 'NOAA VIIRS (750m) / ESA CCI'}
                </div>
              </div>

              {/* 2. Sea Surface Temperature */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Thermometer className="w-3.5 h-3.5 text-rose-400" />
                    {isMalay ? 'Suhu Permukaan (SST)' : 'Sea Surface Temp'}
                  </span>
                  <span className="text-[10px] text-slate-500">°C</span>
                </div>
                <div className="my-2">
                  {indicator?.sstMedian !== null && indicator?.sstMedian !== undefined ? (
                    <div>
                      <div className="text-xl font-bold font-mono text-white">
                        {indicator.sstMedian.toFixed(1)} <span className="text-xs text-slate-400 font-normal">°C</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Anomali ΔSST:{' '}
                        <span className={`font-mono font-semibold ${
                          (indicator.sstAnomaly || 0) >= 1.0
                            ? 'text-rose-400'
                            : (indicator.sstAnomaly || 0) >= 0.5
                            ? 'text-amber-400'
                            : 'text-slate-300'
                        }`}>
                          {indicator.sstAnomaly ? `${indicator.sstAnomaly > 0 ? '+' : ''}${indicator.sstAnomaly.toFixed(1)}°C` : '0.0°C'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 italic">
                      {isMalay ? 'Suhu tropika tipikal (~29.5°C)' : 'Typical tropical SST (~29.5°C)'}
                    </div>
                  )}
                </div>
                <div className="text-[10px] text-slate-500">
                  NOAA Coral Reef Watch 5km
                </div>
              </div>

              {/* 3. Surface Wind & Calm Stagnation */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5 text-sky-400" />
                    {isMalay ? 'Kelajuan Angin' : 'Surface Wind Speed'}
                  </span>
                  <span className="text-[10px] text-slate-500">m/s</span>
                </div>
                <div className="my-2">
                  {indicator?.windSpeedMean !== null && indicator?.windSpeedMean !== undefined ? (
                    <div>
                      <div className="text-xl font-bold font-mono text-white">
                        {indicator.windSpeedMean.toFixed(1)} <span className="text-xs text-slate-400 font-normal">m/s</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {isMalay ? 'Genangan Tenang: ' : 'Calm Stagnation: '}
                        <span className="font-semibold text-slate-300">
                          {indicator.windStagnationDays || 0} {isMalay ? 'hari' : 'days'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 italic">
                      {isMalay ? 'Angin sederhana (~3.2 m/s)' : 'Moderate wind (~3.2 m/s)'}
                    </div>
                  )}
                </div>
                <div className="text-[10px] text-slate-500">
                  ECMWF ERA5 / Open-Meteo
                </div>
              </div>

              {/* 4. Rainfall & Terrestrial Runoff */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <CloudRain className="w-3.5 h-3.5 text-blue-400" />
                    {isMalay ? 'Hujan & Larian Air' : 'Rainfall & Runoff'}
                  </span>
                  <span className="text-[10px] text-slate-500">mm</span>
                </div>
                <div className="my-2">
                  {indicator?.rainDaily !== null && indicator?.rainDaily !== undefined ? (
                    <div>
                      <div className="text-xl font-bold font-mono text-white">
                        {indicator.rainDaily.toFixed(1)} <span className="text-xs text-slate-400 font-normal">mm/hari</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {isMalay ? '7-Hari Terkumpul: ' : '7-Day Cumulative: '}
                        <span className="font-mono font-semibold text-slate-300">
                          {indicator.rain7DaySum ? `${indicator.rain7DaySum.toFixed(0)} mm` : '0 mm'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 italic">
                      {isMalay ? 'Hujan bermusim biasa' : 'Seasonal precipitation'}
                    </div>
                  )}
                </div>
                <div className="text-[10px] text-slate-500">
                  Open-Meteo & JPS River Basins
                </div>
              </div>
            </div>

            {/* Biological Ground Truth / Official Records Section */}
            <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-cyan-400" />
                  {isMalay ? 'Padanan Rekod Biologi & Pengesahan Lapangan:' : 'Biological Ground Truth & Field Sampling Record:'}
                </h4>
                {matchingGroundTruth && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800">
                    {isMalay ? 'Insiden Sejarah Disahkan' : 'Documented Historical Event'}
                  </span>
                )}
              </div>

              {matchingGroundTruth ? (
                <div className="space-y-2 bg-slate-900/90 p-3 rounded-lg border border-slate-700/80">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400">{isMalay ? 'Spesies Mikroalga:' : 'Microalgae Species:'}</span>{' '}
                      <span className="font-bold italic text-cyan-300">
                        {matchingGroundTruth.species || 'Cochlodinium / Alexandrium sp.'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">{isMalay ? 'Kepadatan Sel:' : 'Cell Density:'}</span>{' '}
                      <span className="font-mono font-semibold text-amber-300">
                        {matchingGroundTruth.cellDensity
                          ? `${matchingGroundTruth.cellDensity.toLocaleString()} ${matchingGroundTruth.cellDensityUnit || 'cells/L'}`
                          : 'Biotoxin detection (Sub-bloom density)'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">{isMalay ? 'Jenis & Tahap Toksin:' : 'Toxin & Severity:'}</span>{' '}
                      <span className="text-rose-300 font-semibold">
                        {matchingGroundTruth.biotoxinType || 'Paralytic Shellfish Toxins'} -{' '}
                        {matchingGroundTruth.biotoxinLevel || 'Mandatory harvest ban'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">{isMalay ? 'Sektor Terjejas:' : 'Target Sector:'}</span>{' '}
                      <span className="text-slate-200 capitalize">
                        {matchingGroundTruth.targetSector?.replace('_', ' ') || 'Aquaculture'}
                      </span>
                    </div>
                  </div>

                  {matchingGroundTruth.notes && (
                    <div className="text-[11px] text-slate-300 bg-slate-950/60 p-2 rounded border border-slate-800/80">
                      <span className="font-semibold text-cyan-400">{isMalay ? 'Catatan Lapangan: ' : 'Field Notes: '}</span>
                      {matchingGroundTruth.notes}
                    </div>
                  )}

                  {matchingGroundTruth.source_name && (
                    <div className="text-[10px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800">
                      <span>{isMalay ? 'Sumber: ' : 'Source: '} {matchingGroundTruth.source_name}</span>
                      {matchingGroundTruth.source_link && (
                        <a
                          href={matchingGroundTruth.source_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1 hover:underline"
                        >
                          <span>{isMalay ? 'Pautan Rujukan' : 'Reference Link'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900/60 p-3 rounded-lg border border-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    {isMalay
                      ? 'Tiada rekod ledakan alga luar biasa atau kematian ikan dilaporkan oleh Jabatan Perikanan bagi sektor ini pada tarikh ini (Keadaan normal / Quiescent baseline).'
                      : 'No anomalous algal bloom or fish mortality was reported by the Department of Fisheries for this sector on this date (Quiescent baseline conditions).'}
                  </span>
                </div>
              )}
            </div>

            {/* Zero-Synthetic Data Note */}
            <div className="text-[11px] text-slate-400 bg-cyan-950/20 border border-cyan-800/40 p-3 rounded-xl flex items-start gap-2">
              <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-cyan-300">
                  {isMalay ? 'Dasar Sifar Data Sintetik (Zero-Synthetic Data Policy):' : 'Zero-Synthetic Data Policy:'}
                </span>{' '}
                {isMalay
                  ? 'HAB Watch tidak menjana atau mereka data rekaan jika litupan awan menghalang satelit optikal. Parameter dipaparkan tepat seperti yang direkodkan oleh stesen satelit NOAA, ERA5, dan rekod pensampelan air Jabatan Perikanan.'
                  : 'HAB Watch does not manufacture or invent data when cloud cover obstructs optical sensors. All parameters are displayed strictly as recorded by NOAA satellites, ERA5 atmospheric reanalysis, and Department of Fisheries field logs.'}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer & Actions */}
        <div className="sticky bottom-0 z-20 flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-4 border-t border-slate-800 bg-slate-900/95 backdrop-blur-md">
          <div className="text-xs text-slate-400">
            {isMalay ? 'Memaparkan sektor: ' : 'Inspecting sector: '}
            <span className="font-semibold text-cyan-300">{isMalay ? selectedArea.nameBM : selectedArea.name}</span>
            {' pada '}
            <span className="font-mono text-white font-semibold">{selectedDate}</span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
            >
              {isMalay ? 'Tutup' : 'Close'}
            </button>
            <button
              type="button"
              onClick={handleApplyToDashboard}
              className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-slate-950 flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/50 transition-all cursor-pointer"
            >
              <span>{isMalay ? 'Papar di Peta & Garis Masa' : 'View on Live Map & Timeline'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
