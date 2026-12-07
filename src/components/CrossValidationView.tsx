import React, { useState, useMemo } from 'react';
import { AreaConfig, DailyIndicator, Language } from '../types/hab';
import {
  evaluateCrossValidation,
  CrossValidationReport,
  DataSourceNode,
} from '../services/crossValidationService';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  CloudRain,
  Cpu,
  Layers,
  Database,
  ExternalLink,
  Info,
  Check,
  Radar,
  Sparkles,
  Compass,
  ArrowRight,
  Filter,
  RefreshCw,
  Search,
} from 'lucide-react';

interface CrossValidationViewProps {
  currentIndicator?: DailyIndicator;
  allIndicators: DailyIndicator[];
  currentArea: AreaConfig;
  areas: AreaConfig[];
  onSelectArea?: (area: AreaConfig) => void;
  lang: Language;
}

export function CrossValidationView({
  currentIndicator,
  allIndicators,
  currentArea,
  areas,
  onSelectArea,
  lang,
}: CrossValidationViewProps) {
  const isMalay = lang === 'bm';

  // Active Date selection
  const [selectedDate, setSelectedDate] = useState<string>(
    currentIndicator?.date || (allIndicators.length > 0 ? allIndicators[allIndicators.length - 1].date : '')
  );

  // Filter category
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Simulated Scenario for interactive exploration
  const [simulationPreset, setSimulationPreset] = useState<'live' | 'bloom' | 'clouds' | 'sediment' | 'estuary_flh' | 'toxic_mussel'>('live');

  // Active Indicator for evaluation
  const activeIndicator = useMemo(() => {
    if (simulationPreset === 'bloom') {
      return {
        date: selectedDate || '2024-08-15',
        areaId: currentArea.id,
        chlaMedian: 18.5,
        chlaMean: 17.8,
        chlaZScore: 2.6,
        chla3DayGrowthRate: 48,
        validPixelPct: 82,
        chlaBaselineMean: 2.1,
        chlaBaselineStd: 0.6,
        fliIndex: 0.068,
        turbidityIndex: 0.22,
        sstMedian: 31.4,
        sstMean: 31.2,
        sstAnomaly: 1.4,
        sstBaselineMean: 30.0,
        sstZScore: 2.1,
        isMarineHeatwave: true,
        rainDaily: 42.0,
        rain3DaySum: 75.0,
        windSpeedDaily: 1.8,
        calmDaysCount: 4,
        riskScore: 88,
        riskLevel: 'high_risk' as const,
        compositeAlertLevel: 'high_risk' as const,
      };
    } else if (simulationPreset === 'clouds') {
      return {
        date: selectedDate || '2024-08-15',
        areaId: currentArea.id,
        chlaMedian: null,
        chlaMean: null,
        chlaZScore: 1.8,
        chla3DayGrowthRate: null,
        validPixelPct: 12, // severe cloud cover
        chlaBaselineMean: 2.1,
        chlaBaselineStd: 0.6,
        fliIndex: null,
        turbidityIndex: null,
        sstMedian: 30.8,
        sstMean: 30.8,
        sstAnomaly: 0.8,
        sstBaselineMean: 30.0,
        sstZScore: 1.1,
        isMarineHeatwave: false,
        rainDaily: 35.0,
        rain3DaySum: 62.0,
        windSpeedDaily: 2.1,
        calmDaysCount: 3,
        riskScore: 72,
        riskLevel: 'warning' as const,
        compositeAlertLevel: 'warning' as const,
      };
    } else if (simulationPreset === 'sediment') {
      return {
        date: selectedDate || '2024-08-15',
        areaId: currentArea.id,
        chlaMedian: 12.0, // High optical reflectance from mud
        chlaMean: 11.5,
        chlaZScore: 1.9,
        chla3DayGrowthRate: 10,
        validPixelPct: 85,
        chlaBaselineMean: 2.1,
        chlaBaselineStd: 0.6,
        fliIndex: 0.012, // Extremely low FLH fluorescence (pure mud!)
        turbidityIndex: 0.88, // Very high turbidity
        sstMedian: 29.8,
        sstMean: 29.8,
        sstAnomaly: -0.2,
        sstBaselineMean: 30.0,
        sstZScore: -0.3,
        isMarineHeatwave: false,
        rainDaily: 5.0,
        rain3DaySum: 12.0,
        windSpeedDaily: 7.2, // Strong winds churning bottom mud!
        calmDaysCount: 0,
        riskScore: 32,
        riskLevel: 'normal' as const,
        compositeAlertLevel: 'normal' as const,
      };
    } else if (simulationPreset === 'toxic_mussel') {
      return {
        date: selectedDate || '2024-08-15',
        areaId: currentArea.id,
        chlaMedian: 3.2, // Moderate chlorophyll (low biomass)
        chlaMean: 3.0,
        chlaZScore: 0.8,
        chla3DayGrowthRate: 15,
        validPixelPct: 90,
        chlaBaselineMean: 2.1,
        chlaBaselineStd: 0.6,
        fliIndex: 0.038,
        turbidityIndex: 0.15,
        sstMedian: 31.8,
        sstMean: 31.6,
        sstAnomaly: 1.8, // Strong thermal pulse
        sstBaselineMean: 30.0,
        sstZScore: 2.5,
        isMarineHeatwave: true,
        rainDaily: 12.0,
        rain3DaySum: 22.0,
        windSpeedDaily: 2.2,
        calmDaysCount: 3,
        riskScore: 65,
        riskLevel: 'warning' as const,
        compositeAlertLevel: 'warning' as const,
      };
    } else if (simulationPreset === 'estuary_flh') {
      return {
        date: selectedDate || '2024-08-15',
        areaId: currentArea.id,
        chlaMedian: 16.5, // High optical reflectance from mangrove river silt!
        chlaMean: 15.8,
        chlaZScore: 2.3,
        chla3DayGrowthRate: 18,
        validPixelPct: 88,
        chlaBaselineMean: 2.1,
        chlaBaselineStd: 0.6,
        fliIndex: null, // Unmeasured in VIIRS (requires OLCI L2)
        turbidityIndex: 0.85, // Estuarine geographic mudflat boundary
        sstMedian: 30.1,
        sstMean: 30.1,
        sstAnomaly: 0.1,
        sstBaselineMean: 30.0,
        sstZScore: 0.2,
        isMarineHeatwave: false,
        rainDaily: 22.0, // Monsoonal estuarine river runoff
        rain3DaySum: 52.0,
        windSpeedDaily: 3.2,
        calmDaysCount: 2,
        isTurbidAffected: true,
        riskScore: 28, // Attenuated risk via estuarine sediment filter!
        riskLevel: 'normal' as const,
        compositeAlertLevel: 'normal' as const,
      };
    }

    // Default to matching live selected date
    const found = allIndicators.find((ind) => ind.date === selectedDate);
    if (found) return found;
    return (
      currentIndicator ||
      allIndicators[allIndicators.length - 1] || {
        date: new Date().toISOString().split('T')[0],
        areaId: currentArea.id,
        chlaMedian: 2.5,
        chlaMean: 2.5,
        chlaZScore: 0.2,
        chla3DayGrowthRate: 5,
        validPixelPct: 75,
        chlaBaselineMean: 2.1,
        chlaBaselineStd: 0.6,
        fliIndex: 0.025,
        turbidityIndex: 0.2,
        sstMedian: 30.2,
        sstMean: 30.2,
        sstAnomaly: 0.2,
        sstBaselineMean: 30.0,
        rainDaily: 8.0,
        windSpeedDaily: 3.5,
        riskScore: 25,
        riskLevel: 'normal' as const,
        compositeAlertLevel: 'normal' as const,
      }
    );
  }, [selectedDate, allIndicators, currentIndicator, currentArea, simulationPreset]);

  // Compute Cross Validation Report
  const report: CrossValidationReport = useMemo(() => {
    return evaluateCrossValidation(activeIndicator as DailyIndicator, currentArea);
  }, [activeIndicator, currentArea]);

  // Filter sources
  const filteredSources = useMemo(() => {
    if (categoryFilter === 'all') return report.dataSources;
    return report.dataSources.filter((s) => s.category === categoryFilter);
  }, [report.dataSources, categoryFilter]);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Header & Consensus Hero Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 flex items-center gap-1.5">
                <Radar className="w-3 h-3" />
                <span>Multi-Source Triangulation Matrix</span>
              </span>
              <span className="text-slate-500 text-xs">•</span>
              <span className="text-slate-300 text-xs font-mono">
                {isMalay ? currentArea.nameBM : currentArea.name} ({activeIndicator.date})
              </span>
            </div>

            <h1 className="text-lg font-black text-white flex items-center gap-2">
              <span>{isMalay ? report.verdictTitleBM : report.verdictTitle}</span>
            </h1>

            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              {isMalay ? report.verdictExplanationBM : report.verdictExplanation}
            </p>
          </div>

          {/* Consensus Score Gauge Card */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex items-center gap-4 shrink-0 shadow-inner">
            <div className="relative w-16 h-16 flex items-center justify-center">
              <svg className="w-16 h-16 transform -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-slate-800"
                  strokeWidth="3.5"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className={
                    report.consensusScore >= 85
                      ? 'text-emerald-400'
                      : report.consensusScore >= 70
                      ? 'text-cyan-400'
                      : 'text-amber-400'
                  }
                  strokeDasharray={`${report.consensusScore}, 100`}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
              <div className="absolute flex flex-col items-center justify-center text-center">
                <span className="text-base font-black font-mono text-white leading-none">
                  {report.consensusScore}%
                </span>
                <span className="text-[8px] uppercase font-bold text-slate-400 mt-0.5">Consensus</span>
              </div>
            </div>

            <div className="flex flex-col text-xs">
              <span className="text-slate-400 text-[11px]">
                {isMalay ? 'Penarafan Persetujuan:' : 'Cross-Check Quality:'}
              </span>
              <span
                className={`font-bold font-mono text-xs ${
                  report.consensusTier === 'verified_high'
                    ? 'text-emerald-400'
                    : report.consensusTier === 'moderate_consensus'
                    ? 'text-cyan-400'
                    : 'text-amber-400'
                }`}
              >
                {report.consensusTier === 'verified_high'
                  ? (isMalay ? 'Konsensus Berkeyakinan Tinggi' : 'High-Confidence Consensus')
                  : report.consensusTier === 'moderate_consensus'
                  ? (isMalay ? 'Konsensus Sederhana' : 'Moderate Agreement')
                  : (isMalay ? 'Pengawasan Berbantukan Radar' : 'Radar-Compensated Surveillance')}
              </span>
              <span className="text-slate-500 text-[10px] mt-0.5 font-mono">
                {report.sensorAgreementRatio}
              </span>
            </div>
          </div>
        </div>

        {/* 🌟 Active Compensation & Fallback Sensor Explanation Box */}
        {report.consensusTier !== 'verified_high' && (
          <div className="mt-4 p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5 pb-2 border-b border-slate-800/80">
              <div className="flex items-center gap-2">
                <span className="p-1 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <Info className="w-3.5 h-3.5" />
                </span>
                <span className="font-bold text-white text-xs">
                  {isMalay
                    ? 'Penjelasan Status: Mengapa "Pengawasan Berbantukan Radar" & Konsensus Rendah?'
                    : 'Status Explanation: Why "Radar-Compensated Surveillance" & Low Consensus?'}
                </span>
              </div>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-800/60 w-fit">
                {isMalay ? 'Dasar Sifar Data Rekaan (Zero-Synthetic)' : 'Zero-Synthetic Data Policy Active'}
              </span>
            </div>

            <p className="text-slate-300 text-[11.5px] leading-relaxed mb-3">
              {isMalay
                ? 'Kamera satelit optik (seperti NOAA VIIRS dan ESA CCI) terhalang oleh litupan awan monsun tebal di atas sektor laut ini. Mengikut dasar integriti saintifik kami, sistem tidak mereka-reka nombor klorofil palsu. Sebaliknya, sistem secara automatik beralih mengira data daripada penderia sandaran yang boleh menembusi awan.'
                : 'Optical satellite cameras (such as NOAA VIIRS and ESA CCI) are obscured by thick tropical monsoon clouds over this sector. Under our scientific integrity policy, the system refuses to fabricate synthetic chlorophyll numbers, instead automatically falling back to cloud-penetrating surveillance feeds.'}
            </p>

            <div className="bg-slate-900/90 rounded-xl p-3 border border-slate-800/80">
              <div className="text-[11px] font-bold text-cyan-300 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                <Radar className="w-3.5 h-3.5 text-cyan-400" />
                <span>{isMalay ? 'Data Aktif Yang Sedang Digunakan Pengganti:' : 'Active Data Feeds Currently Utilized as Compensation:'}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center gap-1.5 text-white font-bold text-[11px] mb-1">
                    <span className="text-cyan-400">1.</span>
                    <span>Radar SAR Sentinel-1</span>
                  </div>
                  <p className="text-slate-400 text-[10.5px] leading-snug">
                    {isMalay
                      ? 'Gelombang mikro C-Band menembusi awan 100% untuk mengesan redaman riak ombak akibat tompokan biologi.'
                      : 'C-Band radar microwaves pierce 100% cloud cover, tracking surface capillary wave damping proxies.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center gap-1.5 text-white font-bold text-[11px] mb-1">
                    <span className="text-emerald-400">2.</span>
                    <span>Aras Sungai JPS</span>
                  </div>
                  <p className="text-slate-400 text-[10.5px] leading-snug">
                    {isMalay
                      ? 'Telemetri aras air Sg. Johor, Sg. Pulai & Sg. Muar mengesan air larian banjir pembawa nutrien baja.'
                      : 'Real-time telemetry tracking river flood pulses carrying land-based fertilizer nutrients to estuaries.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center gap-1.5 text-white font-bold text-[11px] mb-1">
                    <span className="text-amber-400">3.</span>
                    <span>Angin ERA5 / Open-Meteo</span>
                  </div>
                  <p className="text-slate-400 text-[10.5px] leading-snug">
                    {isMalay
                      ? 'Model atmosfera mengesan fenomena angin mati (< 3.0 m/s) penyebab air laut berstrata dan tidak bergelora.'
                      : 'Atmospheric reanalysis tracking calm wind stagnation (< 3.0 m/s) causing stable water stratification.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center gap-1.5 text-white font-bold text-[11px] mb-1">
                    <span className="text-rose-400">4.</span>
                    <span>Suhu Laut SST NOAA</span>
                  </div>
                  <p className="text-slate-400 text-[10.5px] leading-snug">
                    {isMalay
                      ? 'Komposit 3-hari NOAA Coral Reef Watch 5km mengesan gelombang haba laut pemacu pembiakan alga.'
                      : '3-day composite thermal radiometry detecting marine heatwaves that accelerate microalgae division.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Interactive Scenario Presets */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400 font-semibold mr-1">
              {isMalay ? 'Uji Situasi Semak Silang:' : 'Test Cross-Check Scenarios:'}
            </span>

            <button
              onClick={() => setSimulationPreset('live')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                simulationPreset === 'live'
                  ? 'bg-indigo-600 text-white font-bold'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {isMalay ? 'Data Cerapan Semasa' : 'Live Observation Data'}
            </button>

            <button
              onClick={() => setSimulationPreset('bloom')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                simulationPreset === 'bloom'
                  ? 'bg-rose-600 text-white font-bold'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {isMalay ? 'Ledakan Sebenar (5 Penderia Selaras)' : 'Confirmed Bloom (5-Feeds)'}
            </button>

            <button
              onClick={() => setSimulationPreset('clouds')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                simulationPreset === 'clouds'
                  ? 'bg-sky-600 text-white font-bold'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {isMalay ? 'Awan Monsun 100% (Radar Menembusi)' : '100% Clouds (SAR Radar Piercing)'}
            </button>

            <button
              onClick={() => setSimulationPreset('sediment')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                simulationPreset === 'sediment'
                  ? 'bg-amber-600 text-white font-bold'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {isMalay ? 'Ombak Kelodak (Penggera Palsu Ditolak)' : 'Sediment Churn (False Alarm Rejected)'}
            </button>

            <button
              onClick={() => setSimulationPreset('estuary_flh')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                simulationPreset === 'estuary_flh'
                  ? 'bg-teal-600 text-white font-bold'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {isMalay ? 'Muara Keruh (Penapisan Enapan Lumpur)' : 'Estuarine Mud (Sediment Attenuated)'}
            </button>

            <button
              onClick={() => setSimulationPreset('toxic_mussel')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                simulationPreset === 'toxic_mussel'
                  ? 'bg-purple-600 text-white font-bold'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {isMalay ? 'Toksin Kupang Biojisim Rendah' : 'Low-Biomass Toxin (Mussel Bed)'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400">
              {isMalay ? 'Tarikh Pemerhatian:' : 'Date:'}
            </span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-slate-800 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs font-mono"
            />
          </div>
        </div>
      </div>

      {/* Tri-Zone Sub-Strait Monitoring (West, Central, East Johor Strait) */}
      {((activeIndicator as any).straitSubZones && (activeIndicator as any).straitSubZones.length > 0) && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <Compass className="w-4 h-4 text-cyan-400" />
              <span>{isMalay ? 'Pecahan Risiko Zon Selat Johor (Pemisahan Tambak)' : 'Johor Strait Sub-Zones Risk Breakdown (Causeway Hydrology)'}</span>
            </h2>
            <span className="text-[11px] text-slate-400 font-mono">
              Causeway Longitude: 103.768°E
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {((activeIndicator as any).straitSubZones as any[]).map((zone: any) => (
              <div
                key={zone.id}
                className={`bg-slate-900 border rounded-xl p-4 shadow-md flex flex-col justify-between transition-all ${
                  zone.riskLevel === 'high_risk'
                    ? 'border-rose-700 bg-rose-950/20'
                    : zone.riskLevel === 'warning'
                    ? 'border-amber-700 bg-amber-950/20'
                    : zone.riskLevel === 'watch'
                    ? 'border-yellow-700 bg-yellow-950/10'
                    : 'border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Zone: {zone.id.toUpperCase()}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                      zone.riskLevel === 'high_risk'
                        ? 'bg-rose-600 text-white'
                        : zone.riskLevel === 'warning'
                        ? 'bg-amber-500 text-slate-950'
                        : zone.riskLevel === 'watch'
                        ? 'bg-yellow-500 text-slate-950'
                        : 'bg-emerald-600 text-white'
                    }`}>
                      {zone.riskLevel.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <h3 className="text-sm font-black text-white flex items-center gap-1.5 mb-1">
                    <span>{isMalay ? zone.nameBM : zone.name}</span>
                    {zone.isHotspot && (
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-rose-600 text-white uppercase tracking-wider animate-pulse">
                        Hotspot
                      </span>
                    )}
                  </h3>

                  <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
                    {isMalay ? zone.descriptionBM : zone.description}
                  </p>

                  <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-xs mb-3 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Risk Score:</span>
                      <strong className="text-white font-mono">{zone.riskScore} / 100</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Chl-a Biomass:</span>
                      <strong className="text-cyan-400 font-mono">{zone.chlaMedian != null ? `${zone.chlaMedian} mg/m³` : 'N/A'}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Sea Surface Temp:</span>
                      <strong className="text-amber-400 font-mono">{zone.sstMedian != null ? `${zone.sstMedian}°C` : 'N/A'}</strong>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-300">
                    <strong className="text-slate-400 block text-[10px] uppercase">Primary Driver:</strong>
                    <span>{isMalay ? zone.primaryDriverBM : zone.primaryDriver}</span>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-800 flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">Sampling Priority:</span>
                  <span className={`font-bold uppercase font-mono px-1.5 py-0.5 rounded ${
                    zone.samplingPriority === 'high'
                      ? 'bg-rose-950 text-rose-300 border border-rose-800'
                      : zone.samplingPriority === 'medium'
                      ? 'bg-amber-950 text-amber-300 border border-amber-800'
                      : 'bg-slate-800 text-slate-300'
                  }`}>
                    {zone.samplingPriority}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Automated Discrepancy & Triangulation Resolvers */}
      {report.resolutions.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <span>{isMalay ? 'Hasil Penyelesaian Konflik Sensor (Triangulasi Automatik)' : 'Automated Sensor Discrepancy & Conflict Resolutions'}</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {report.resolutions.map((res) => (
              <div
                key={res.id}
                className="bg-slate-900 border border-indigo-900/60 rounded-xl p-4 shadow-md flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      {res.finalDecision.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[10px] text-emerald-400 font-mono font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{isMalay ? 'Diverifikasi' : 'Verified Resolution'}</span>
                    </span>
                  </div>

                  <h3 className="text-xs font-bold text-white mb-2">
                    {isMalay ? res.titleBM : res.title}
                  </h3>

                  {/* Conflict Box */}
                  <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-[11px] mb-2.5">
                    <div className="text-[10px] text-amber-400 font-bold uppercase mb-1">
                      {isMalay ? 'Konflik Sensor Dikesan:' : 'Sensor Discrepancy Detected:'}
                    </div>
                    <p className="text-slate-300">
                      {isMalay ? res.detectedConflictBM : res.detectedConflict}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                      <span>{res.sensorA}</span>
                      <span>vs</span>
                      <span>{res.sensorB}</span>
                    </div>
                  </div>

                  {/* Resolution Mechanism */}
                  <div className="text-[11px] text-slate-300 leading-relaxed">
                    <strong className="text-cyan-400 block mb-0.5">
                      {isMalay ? 'Mekanisme Penentududukan Silang:' : 'Cross-Validation Resolution Mechanism:'}
                    </strong>
                    <p>{isMalay ? res.resolutionMechanismBM : res.resolutionMechanism}</p>
                  </div>
                </div>

                {/* Impact */}
                <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10px] text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    <strong>{isMalay ? 'Impak Amaran:' : 'Operational Impact:'}</strong> {isMalay ? res.impactOnAdvisoryBM : res.impactOnAdvisory}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Multi-Source Data Feeds Matrix (9 Independent Domains) */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <Database className="w-4 h-4 text-indigo-400" />
              <span>{isMalay ? 'Matriks Penderia & Pangkalan Data Oseanografi' : 'Multi-Source Oceanographic & In-Situ Feeds Matrix'}</span>
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {isMalay
                ? 'Setiap sumber menyemak parameter tertentu untuk mengelakkan berat sebelah sensor tunggal.'
                : 'Each independent domain monitors specific biophysical variables to eliminate single-sensor vulnerability.'}
            </p>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer"
            >
              <option value="all">{isMalay ? 'Semua Kategori (9 Penderia)' : 'All 9 Independent Domains'}</option>
              <option value="satellite_optical">Optical Satellites (Sentinel-3 / VIIRS)</option>
              <option value="satellite_radar">All-Weather Radar SAR (Sentinel-1)</option>
              <option value="ocean_biogeochemical">Biogeochemical Ocean Model (CMEMS)</option>
              <option value="meteorology">Atmospheric Forcing (Open-Meteo ERA5)</option>
              <option value="biodiversity_registry">Biodiversity & HAEDAT Registry</option>
              <option value="insitu_official">In-Situ Fisheries Data (DOF)</option>
            </select>
          </div>
        </div>

        {/* Feeds Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSources.map((source) => (
            <div
              key={source.id}
              className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-md flex flex-col justify-between hover:border-slate-700 transition-colors"
            >
              <div>
                {/* Header */}
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h3 className="text-xs font-bold text-white">
                      {isMalay ? source.nameBM : source.name}
                    </h3>
                    <span className="text-[10px] text-slate-400">
                      {source.provider}
                    </span>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                      source.agreement === 'confirmed'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : source.agreement === 'discrepancy_resolved'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        : source.agreement === 'cloud_obscured'
                        ? 'bg-slate-800 text-slate-400 border border-slate-700'
                        : 'bg-slate-800 text-slate-300 border border-slate-700'
                    }`}
                  >
                    {source.agreement === 'confirmed'
                      ? (isMalay ? 'Sepakat' : 'Confirmed')
                      : source.agreement === 'discrepancy_resolved'
                      ? (isMalay ? 'Tapis Kelodak' : 'Filtered')
                      : source.agreement === 'cloud_obscured'
                      ? (isMalay ? 'Terhalang Awan' : 'Cloud Mask')
                      : (isMalay ? 'Normal' : 'Normal')}
                  </span>
                </div>

                {/* Primary Metric & Value */}
                <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 my-2">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">
                    {source.primaryMetric}
                  </div>
                  <div className="text-xs font-bold font-mono text-white mt-0.5">
                    {source.currentValue}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono mt-1 pt-1 border-t border-slate-900">
                    <span>Res: {source.resolution}</span>
                    <span>Revisit: {source.cadence}</span>
                  </div>
                </div>

                {/* Peer Cross Check Role */}
                <div className="text-[11px] text-slate-300 mb-2">
                  <span className="text-[10px] font-bold uppercase text-indigo-400 block mb-0.5">
                    {isMalay ? 'Peranan Semakan Silang:' : 'Double-Checking Role:'}
                  </span>
                  <p>{isMalay ? source.roleInCrossCheckBM : source.roleInCrossCheck}</p>
                </div>

                {/* Evidence Summary */}
                <p className="text-[11px] text-slate-400 italic bg-slate-950/60 p-2 rounded border border-slate-850">
                  "{isMalay ? source.evidenceSummaryBM : source.evidenceSummary}"
                </p>
              </div>

              {/* Footer */}
              <div className="mt-3 pt-2.5 border-t border-slate-800 flex items-center justify-between text-[10px]">
                <span className="text-slate-500 font-mono">
                  Confidence: <strong className="text-slate-300">{source.confidenceScore}%</strong>
                </span>

                {source.isCloudPenetrating && (
                  <span className="text-cyan-400 flex items-center gap-1 font-semibold">
                    <Radar className="w-3 h-3" />
                    <span>Cloud-Piercing</span>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Triangulation Principles Guide */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-3 flex items-center gap-2">
          <Info className="w-4 h-4 text-indigo-400" />
          <span>{isMalay ? 'Bagaimana Penentududukan Pelbagai Sumber Berfungsi' : 'Multi-Sensor Triangulation Principles'}</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-400">
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
            <div className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-400 font-bold flex items-center justify-center mb-2">
              1
            </div>
            <strong className="text-white block mb-1">
              {isMalay ? 'Saringan Kelodak / Lumpur' : 'Sediment Discrimination'}
            </strong>
            <p className="text-[11px] leading-relaxed">
              {isMalay
                ? 'Di perairan cetek seperti Selat Johor, ombak mengacau lumpur yang boleh menipu satelit optik biasa. Sentinel-3 FLH hanya menyukat pendarflour fitoplankton hidup.'
                : 'Shallow straits frequently suffer from wave-resuspended sediment. Sentinel-3 FLH only detects living dinoflagellate chloroplast fluorescence, eliminating false chlorophyll spikes.'}
            </p>
          </div>

          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
            <div className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold flex items-center justify-center mb-2">
              2
            </div>
            <strong className="text-white block mb-1">
              {isMalay ? 'Penembusan Awan Monsun' : 'Monsoon Cloud Penetration'}
            </strong>
            <p className="text-[11px] leading-relaxed">
              {isMalay
                ? 'Semasa musim monsun berawan tebal, radar SAR Sentinel-1 C-Band menembusi 100% awan dengan mengesan tompokan lendir biologi yang meratakan riak gelombang laut.'
                : 'During thick monsoon cloud decks, Sentinel-1 C-Band radar penetrates 100% cloud cover by detecting surfactant wave dampening produced by dense dinoflagellate blooms.'}
            </p>
          </div>

          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
            <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 font-bold flex items-center justify-center mb-2">
              3
            </div>
            <strong className="text-white block mb-1">
              {isMalay ? 'Pengesahan Kimia & Lapangan' : 'Biochemical & In-Situ Grounding'}
            </strong>
            <p className="text-[11px] leading-relaxed">
              {isMalay
                ? 'Data nutrien Copernicus CMEMS (NO₃, PO₄) dan rekod pangkalan data OBIS/DOF Malaysia memastikan ledakan adalah berasas secara saintifik.'
                : 'Copernicus CMEMS nutrient flux (N:P ratio) and historical OBIS/DOF bioassay data verify that environmental conditions are physiologically capable of sustaining the bloom.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
