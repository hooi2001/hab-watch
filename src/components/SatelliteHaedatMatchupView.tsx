import React, { useState, useMemo } from 'react';
import { Language } from '../types/hab';
import {
  SATELLITE_HAEDAT_MATCHUP_CORPUS,
  SatelliteHaedatMatchup,
  computeMatchupStatistics,
  MatchupConcordanceType,
} from '../services/satelliteHaedatMatchupService';
import {
  Satellite,
  Database,
  CheckCircle2,
  AlertTriangle,
  CloudOff,
  Layers,
  ArrowRight,
  ExternalLink,
  ShieldAlert,
  Info,
  Waves,
  Filter,
  Eye,
  Thermometer,
  Wind,
  CloudRain,
  Activity,
  Check,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';

interface SatelliteHaedatMatchupViewProps {
  lang: Language;
}

export function SatelliteHaedatMatchupView({ lang }: SatelliteHaedatMatchupViewProps) {
  const isMalay = lang === 'bm';
  const stats = useMemo(() => computeMatchupStatistics(), []);

  // Filter state
  const [filterConcordance, setFilterConcordance] = useState<string>('all');
  const [filterRegion, setFilterRegion] = useState<string>('all');
  const [selectedMatchupId, setSelectedMatchupId] = useState<string>(
    SATELLITE_HAEDAT_MATCHUP_CORPUS[0]?.id || ''
  );

  const filteredCorpus = useMemo(() => {
    return SATELLITE_HAEDAT_MATCHUP_CORPUS.filter((item) => {
      if (filterConcordance !== 'all' && item.comparison.concordance !== filterConcordance) {
        return false;
      }
      if (filterRegion === 'sea' && !['MYS', 'BRN', 'PHL'].includes(item.countryCode)) {
        return false;
      }
      if (filterRegion === 'global' && ['MYS', 'BRN', 'PHL'].includes(item.countryCode)) {
        return false;
      }
      return true;
    });
  }, [filterConcordance, filterRegion]);

  const activeMatchup = useMemo(() => {
    return (
      filteredCorpus.find((m) => m.id === selectedMatchupId) ||
      filteredCorpus[0] ||
      SATELLITE_HAEDAT_MATCHUP_CORPUS[0]
    );
  }, [filteredCorpus, selectedMatchupId]);

  const getConcordanceBadge = (type: MatchupConcordanceType) => {
    switch (type) {
      case 'concordant_hit':
        return {
          label: isMalay ? 'Sesuai (Dikesan Satelit)' : 'Concordant Hit (Detected)',
          bg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
          icon: CheckCircle2,
        };
      case 'optical_blindspot':
        return {
          label: isMalay ? 'Titik Buta Optikal (Biojisim Rendah)' : 'Optical Blindspot (Low Biomass)',
          bg: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
          icon: AlertTriangle,
        };
      case 'cloud_obscured':
        return {
          label: isMalay ? 'Terganggu Awan Monsun' : 'Cloud Cover Obscured',
          bg: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
          icon: CloudOff,
        };
      case 'subsurface_thin_layer':
        return {
          label: isMalay ? 'Lapisan Bawah Permukaan' : 'Sub-surface Thin Layer',
          bg: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
          icon: Layers,
        };
    }
  };

  return (
    <div className="space-y-6 text-slate-200">
      {/* Top Banner / Scientific Context */}
      <div className="rounded-xl border border-sky-800/40 bg-gradient-to-br from-sky-950/40 via-slate-900/60 to-slate-950 p-5 shadow-xl backdrop-blur-md">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-sky-500/20 border border-sky-400/30 text-sky-400 mt-1">
              <Satellite className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-400 bg-sky-950/80 px-2 py-0.5 rounded border border-sky-800/50">
                  {isMalay ? 'Kaedah Pembandingan Hindcast' : 'Hindcast Matchup Method'}
                </span>
                <span className="text-xs text-slate-400">
                  IOC-UNESCO HAEDAT vs. Earth Observation
                </span>
              </div>
              <h2 className="text-xl font-bold text-white mt-1">
                {isMalay
                  ? 'Pembandingan Imej Satelit Mengikut Masa vs. Data Sebenar HAEDAT'
                  : 'Time-Specific Satellite Imagery vs. HAEDAT Ground-Truth Matchup'}
              </h2>
              <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                {isMalay
                  ? 'Membandingkan imej dan petunjuk satelit (Sentinel-3, MODIS, VIIRS) pada tarikh dan koordinat tertentu secara langsung dengan pangkalan data peristiwa UNESCO-IOC HAEDAT. Kaedah ini membuktikan secara empirikal bilakah satelit berjaya mengesan alga dan bilakah satelit buta akibat awan monsun atau alga bertoksik biojisim rendah (Alexandrium).'
                  : 'Direct spatiotemporal comparison between satellite passes (Sentinel-3, MODIS, VIIRS) and certified UNESCO-IOC HAEDAT incident records. Empirically validates when satellites capture blooms and uncovers optical blindspots where deadly low-biomass dinoflagellates or tropical clouds evade raw satellite ocean color.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://haedat.iode.org"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-xs text-sky-300 transition-colors shadow-sm"
            >
              <Database className="w-3.5 h-3.5 text-sky-400" />
              <span>UNESCO HAEDAT Portal</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </a>
          </div>
        </div>

        {/* Statistical Scoreboard */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 mt-5 pt-4 border-t border-slate-800/80 text-xs">
          <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-800">
            <span className="text-slate-400 block text-[11px]">
              {isMalay ? 'Peristiwa Dinilai' : 'Corpus Matchups'}
            </span>
            <span className="text-lg font-bold text-white">{stats.totalEvents}</span>
            <span className="text-[10px] text-slate-500 block">HAEDAT & Ground Truth</span>
          </div>

          <div className="bg-slate-900/80 rounded-lg p-2.5 border border-emerald-900/40">
            <span className="text-emerald-400 block text-[11px]">
              {isMalay ? 'Kesesuaian Satelit Sahaja' : 'Satellite-Only Hits'}
            </span>
            <span className="text-lg font-bold text-emerald-300">
              {stats.concordantHitRatePct}%
            </span>
            <span className="text-[10px] text-emerald-400/70 block">
              {stats.concordantHits}/{stats.totalEvents} {isMalay ? 'kes dikesan satelit' : 'detected by ocean color'}
            </span>
          </div>

          <div className="bg-slate-900/80 rounded-lg p-2.5 border border-amber-900/40">
            <span className="text-amber-400 block text-[11px]">
              {isMalay ? 'Titik Buta Biojisim Rendah' : 'Low-Biomass Blindspots'}
            </span>
            <span className="text-lg font-bold text-amber-300">
              {stats.opticalBlindspotRatePct}%
            </span>
            <span className="text-[10px] text-amber-400/70 block">
              {stats.opticalBlindspots} {isMalay ? 'alga toksik tetapi Chl normal' : 'toxic but normal Chl-a'}
            </span>
          </div>

          <div className="bg-slate-900/80 rounded-lg p-2.5 border border-indigo-900/40">
            <span className="text-indigo-400 block text-[11px]">
              {isMalay ? 'Halangan Awan Monsun' : 'Cloud Cover Gaps'}
            </span>
            <span className="text-lg font-bold text-indigo-300">
              {stats.cloudObscurationRatePct}%
            </span>
            <span className="text-[10px] text-indigo-400/70 block">
              {stats.cloudObscurations} {isMalay ? 'terlindung litupan awan >70%' : 'obscured by >70% cloud'}
            </span>
          </div>

          <div className="bg-gradient-to-br from-cyan-950/60 to-slate-900 rounded-lg p-2.5 border border-cyan-700/50 col-span-2 sm:col-span-1">
            <span className="text-cyan-300 block text-[11px] font-medium">
              {isMalay ? 'Pemulihan Model Fusi' : 'Fusion Model Recovery'}
            </span>
            <span className="text-lg font-bold text-cyan-200">
              {stats.fusionRecoveryRatePct}%
            </span>
            <span className="text-[10px] text-cyan-400/80 block">
              {isMalay ? 'SST + Angin + Hujan' : 'Hydrodynamic Precursors'}
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Event Selector Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900/80 p-3 rounded-lg border border-slate-800 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <span className="text-slate-400 font-medium">{isMalay ? 'Tapis Kesesuaian:' : 'Concordance:'}</span>
          <button
            onClick={() => setFilterConcordance('all')}
            className={`px-2.5 py-1 rounded transition-colors ${
              filterConcordance === 'all'
                ? 'bg-sky-600 text-white font-semibold'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {isMalay ? 'Semua (8)' : 'All (8)'}
          </button>
          <button
            onClick={() => setFilterConcordance('concordant_hit')}
            className={`px-2.5 py-1 rounded transition-colors ${
              filterConcordance === 'concordant_hit'
                ? 'bg-emerald-600 text-white font-semibold'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {isMalay ? 'Sesuai (4)' : 'Concordant Hits (4)'}
          </button>
          <button
            onClick={() => setFilterConcordance('optical_blindspot')}
            className={`px-2.5 py-1 rounded transition-colors ${
              filterConcordance === 'optical_blindspot'
                ? 'bg-amber-600 text-white font-semibold'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {isMalay ? 'Titik Buta (2)' : 'Blindspots (2)'}
          </button>
          <button
            onClick={() => setFilterConcordance('cloud_obscured')}
            className={`px-2.5 py-1 rounded transition-colors ${
              filterConcordance === 'cloud_obscured'
                ? 'bg-indigo-600 text-white font-semibold'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {isMalay ? 'Awan Monsun (1)' : 'Cloud Gap (1)'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-400 font-medium">{isMalay ? 'Wilayah:' : 'Region:'}</span>
          <select
            value={filterRegion}
            onChange={(e) => setFilterRegion(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-slate-200 focus:outline-none focus:border-sky-500"
          >
            <option value="all">{isMalay ? 'Semua Wilayah' : 'All Global Regions'}</option>
            <option value="sea">{isMalay ? 'Asia Tenggara / Malaysia (4)' : 'SE Asia / Malaysia (4)'}</option>
            <option value="global">{isMalay ? 'Penanda Aras Global (4)' : 'Global Benchmarks (4)'}</option>
          </select>
        </div>
      </div>

      {/* Main Comparison Layout: Selector List + Side-by-Side Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Matchup Event Quick Selector (4 cols) */}
        <div className="lg:col-span-4 space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <Eye className="w-3.5 h-3.5 text-sky-400" />
            <span>{isMalay ? 'Pilih Peristiwa Perbandingan' : 'Select Matchup Case'}</span>
            <span className="text-[11px] text-slate-500 font-normal">({filteredCorpus.length})</span>
          </h3>

          <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
            {filteredCorpus.map((item) => {
              const badge = getConcordanceBadge(item.comparison.concordance);
              const isSelected = item.id === activeMatchup?.id;
              const BadgeIcon = badge.icon;

              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedMatchupId(item.id)}
                  className={`p-3 rounded-lg border text-left cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-sky-950/70 border-sky-500 shadow-md ring-1 ring-sky-500/50'
                      : 'bg-slate-900/60 border-slate-800 hover:bg-slate-850 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-[11px] font-mono text-sky-400">{item.haedatId}</span>
                    <span className="text-[10px] text-slate-400 font-medium">{item.eventDate}</span>
                  </div>

                  <h4 className="text-xs font-bold text-white line-clamp-1">
                    {isMalay ? item.eventNameBM : item.eventName}
                  </h4>

                  <div className="text-[11px] text-slate-300 italic flex items-center gap-1 mt-0.5">
                    <span>{item.haedatData.species}</span>
                    <span className="text-slate-500">• {item.country}</span>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${badge.bg}`}
                    >
                      <BadgeIcon className="w-3 h-3" />
                      <span>{badge.label}</span>
                    </span>

                    <span className="text-slate-400 font-mono">
                      {item.satelliteMatchup.chlaZScore !== null ? `Z=${item.satelliteMatchup.chlaZScore > 0 ? '+' : ''}${item.satelliteMatchup.chlaZScore}` : 'Cloud 100%'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: In-Depth Side-by-Side Comparison (8 cols) */}
        {activeMatchup && (
          <div className="lg:col-span-8 space-y-4">
            {/* Header Card */}
            <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/80 shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-sky-950 text-sky-300 border border-sky-800/60 font-mono">
                      {activeMatchup.haedatId}
                    </span>
                    <span className="text-xs text-slate-400">
                      {activeMatchup.country} • {activeMatchup.region}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-white mt-1">
                    {isMalay ? activeMatchup.eventNameBM : activeMatchup.eventName}
                  </h3>
                  <div className="text-xs text-slate-400">
                    {isMalay ? 'Tarikh Kejadian:' : 'Event Date:'} <span className="text-slate-200 font-semibold">{activeMatchup.eventDate}</span> |{' '}
                    {isMalay ? 'Koordinat:' : 'Coordinates:'}{' '}
                    <span className="text-slate-300 font-mono">
                      {activeMatchup.lat.toFixed(3)}°N, {activeMatchup.lon.toFixed(3)}°E
                    </span>
                  </div>
                </div>

                {/* Concordance Status Pill */}
                {(() => {
                  const badge = getConcordanceBadge(activeMatchup.comparison.concordance);
                  const BadgeIcon = badge.icon;
                  return (
                    <div className={`px-3 py-1.5 rounded-lg border flex items-center gap-2 ${badge.bg}`}>
                      <BadgeIcon className="w-4 h-4" />
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider">{isMalay ? 'Status Kesesuaian' : 'Concordance Verdict'}</div>
                        <div className="text-xs font-semibold">{badge.label}</div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Side-by-Side Comparison Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                {/* Panel A: Satellite Imagery at That Time */}
                <div className="p-3.5 rounded-lg border border-sky-900/50 bg-sky-950/20 space-y-3">
                  <div className="flex items-center justify-between border-b border-sky-900/40 pb-2">
                    <div className="flex items-center gap-2 text-sky-400 font-bold text-xs uppercase tracking-wide">
                      <Satellite className="w-4 h-4" />
                      <span>{isMalay ? 'Cerapan Satelit Pada Masa Itu' : 'Satellite Imagery at Time T'}</span>
                    </div>
                    <span className="text-[10px] text-sky-300 font-mono">
                      {activeMatchup.satelliteMatchup.passDate}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded">
                      <span className="text-slate-400">{isMalay ? 'Sensor & Resolusi:' : 'Sensor & Res:'}</span>
                      <span className="text-slate-200 font-medium">
                        {activeMatchup.satelliteMatchup.sensor} ({activeMatchup.satelliteMatchup.spatialResolutionMeters}m)
                      </span>
                    </div>

                    <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded">
                      <span className="text-slate-400">{isMalay ? 'Klorofil-a Tercerap:' : 'Observed Chl-a:'}</span>
                      <span className="font-mono font-bold text-emerald-400">
                        {activeMatchup.satelliteMatchup.chlaObservedMgM3 !== null
                          ? `${activeMatchup.satelliteMatchup.chlaObservedMgM3} mg/m³`
                          : isMalay ? 'Terhalang Awan' : 'Cloud Masked'}
                        <span className="text-[10px] text-slate-400 font-normal ml-1">
                          (Asas: {activeMatchup.satelliteMatchup.chlaBaselineMgM3} mg/m³)
                        </span>
                      </span>
                    </div>

                    <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded">
                      <span className="text-slate-400">{isMalay ? 'Anomali Skor-Z Chl-a:' : 'Chl-a Z-Score:'}</span>
                      <span
                        className={`font-mono font-bold ${
                          (activeMatchup.satelliteMatchup.chlaZScore ?? 0) >= 2.0
                            ? 'text-red-400'
                            : (activeMatchup.satelliteMatchup.chlaZScore ?? 0) >= 1.0
                            ? 'text-amber-400'
                            : 'text-slate-300'
                        }`}
                      >
                        {activeMatchup.satelliteMatchup.chlaZScore !== null
                          ? `${activeMatchup.satelliteMatchup.chlaZScore > 0 ? '+' : ''}${activeMatchup.satelliteMatchup.chlaZScore} SD`
                          : 'N/A (Cloud)'}
                      </span>
                    </div>

                    <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded">
                      <span className="text-slate-400">{activeMatchup.satelliteMatchup.opticalIndexName}:</span>
                      <span className="font-mono text-cyan-300">
                        {activeMatchup.satelliteMatchup.opticalIndexValue !== null
                          ? activeMatchup.satelliteMatchup.opticalIndexValue
                          : 'N/A'}
                      </span>
                    </div>

                    {/* Meteorological Precursors At That Time */}
                    <div className="grid grid-cols-3 gap-1.5 pt-1 text-[11px]">
                      <div className="bg-slate-900/80 p-1.5 rounded text-center border border-slate-800">
                        <span className="text-slate-400 block text-[9px] flex items-center justify-center gap-1">
                          <Thermometer className="w-2.5 h-2.5 text-rose-400" /> SST Anomaly
                        </span>
                        <span className="font-bold text-rose-300">
                          +{activeMatchup.satelliteMatchup.sstAnomalyC}°C
                        </span>
                      </div>
                      <div className="bg-slate-900/80 p-1.5 rounded text-center border border-slate-800">
                        <span className="text-slate-400 block text-[9px] flex items-center justify-center gap-1">
                          <Wind className="w-2.5 h-2.5 text-blue-400" /> Wind Speed
                        </span>
                        <span className="font-bold text-blue-300">
                          {activeMatchup.satelliteMatchup.windSpeedDailyMs} m/s
                        </span>
                      </div>
                      <div className="bg-slate-900/80 p-1.5 rounded text-center border border-slate-800">
                        <span className="text-slate-400 block text-[9px] flex items-center justify-center gap-1">
                          <CloudRain className="w-2.5 h-2.5 text-indigo-400" /> 3-Day Rain
                        </span>
                        <span className="font-bold text-indigo-300">
                          {activeMatchup.satelliteMatchup.rain3DaySumMm} mm
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-400 pt-1 flex items-center justify-between">
                      <span>{isMalay ? 'Litupan Awan Piksel:' : 'Cloud Cover:'}</span>
                      <span
                        className={`font-mono font-semibold ${
                          activeMatchup.satelliteMatchup.cloudCoverPct > 50 ? 'text-amber-400' : 'text-slate-300'
                        }`}
                      >
                        {activeMatchup.satelliteMatchup.cloudCoverPct}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Panel B: UNESCO-IOC HAEDAT Certified Ground Truth */}
                <div className="p-3.5 rounded-lg border border-emerald-900/50 bg-emerald-950/20 space-y-3">
                  <div className="flex items-center justify-between border-b border-emerald-900/40 pb-2">
                    <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wide">
                      <Database className="w-4 h-4" />
                      <span>{isMalay ? 'Data Sah HAEDAT & Lapangan' : 'HAEDAT Ground-Truth Record'}</span>
                    </div>
                    <span className="text-[10px] text-emerald-300 font-mono">
                      {activeMatchup.haedatData.taxonomicGroup}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded">
                      <span className="text-slate-400">{isMalay ? 'Spesies Penyebab:' : 'Causative Species:'}</span>
                      <span className="font-bold text-white italic">
                        {activeMatchup.haedatData.species}
                      </span>
                    </div>

                    <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded">
                      <span className="text-slate-400">{isMalay ? 'Ketumpatan Sel Lapangan:' : 'In-situ Cell Density:'}</span>
                      <span className="font-mono font-bold text-amber-300">
                        {activeMatchup.haedatData.cellDensityCellsL.toLocaleString()} cells/L
                      </span>
                    </div>

                    <div className="flex justify-between items-center bg-slate-900/60 p-2 rounded">
                      <span className="text-slate-400">{isMalay ? 'Jenis Biotoksin:' : 'Biotoxin Family:'}</span>
                      <span className="text-rose-300 font-semibold">
                        {activeMatchup.haedatData.biotoxinType}
                      </span>
                    </div>

                    <div className="bg-slate-900/60 p-2 rounded text-[11px]">
                      <span className="text-slate-400 block mb-0.5">{isMalay ? 'Kepekatan Toksin / Kesan Biologi:' : 'Bioassay / Toxin Level:'}</span>
                      <span className="text-rose-200 font-medium">
                        {activeMatchup.haedatData.biotoxinLevel}
                      </span>
                    </div>

                    <div className="bg-slate-900/60 p-2 rounded text-[11px]">
                      <span className="text-slate-400 block mb-0.5">{isMalay ? 'Impak Sosio-Ekonomi / Kuarantin:' : 'Socio-Economic & Regulatory Impact:'}</span>
                      <span className="text-slate-200 leading-tight">
                        {isMalay ? activeMatchup.haedatData.socioEconomicImpactBM : activeMatchup.haedatData.socioEconomicImpact}
                      </span>
                    </div>

                    <div className="text-[10px] text-slate-400 pt-1 flex items-center justify-between">
                      <span className="truncate max-w-[200px]">{activeMatchup.haedatData.reportingAgency}</span>
                      {activeMatchup.haedatData.haedatLink && (
                        <a
                          href={activeMatchup.haedatData.haedatLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-400 hover:text-sky-300 inline-flex items-center gap-1"
                        >
                          <span>HAEDAT Record</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Scientific Verdict & Fusion Remedy Box */}
              <div className="mt-4 p-3.5 rounded-lg border border-slate-800 bg-slate-950/70 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                  <Activity className="w-4 h-4 text-sky-400" />
                  <span>{isMalay ? 'Analisis Sains Pembandingan (Hindcast Verdict)' : 'Scientific Matchup Analysis & Physical Verdict'}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {isMalay ? activeMatchup.comparison.scientificAnalysisBM : activeMatchup.comparison.scientificAnalysis}
                </p>

                <div className="pt-2 border-t border-slate-800/80 flex items-start gap-2 text-xs">
                  <ShieldAlert className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-cyan-300">
                      {isMalay ? 'Penyelesaian Fusi Pelbagai Sensor HAB Watch:' : 'HAB Watch Multi-Sensor Remedy:'}{' '}
                    </span>
                    <span className="text-slate-300">
                      {isMalay ? activeMatchup.comparison.fusionRemedyBM : activeMatchup.comparison.fusionRemedy}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Methodology Takeaways */}
            <div className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 text-xs space-y-2">
              <h4 className="font-bold text-white flex items-center gap-2">
                <Info className="w-4 h-4 text-sky-400" />
                <span>{isMalay ? 'Prinsip Saintifik: Mengapa Satelit Semata-Mata Tidak Memadai' : 'Scientific Principles: Why Satellite Imagery Alone Is Insufficient'}</span>
              </h4>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-slate-300 text-[11px] list-disc list-inside">
                <li>
                  <strong>{isMalay ? 'Had Optikal Biojisim Rendah:' : 'Low-Biomass Optical Limit:'}</strong>{' '}
                  {isMalay
                    ? 'Alexandrium boleh membunuh kerang atau manusia pada kepekatan 300–1,000 sel/L, di mana klorofil-a tidak berubah secara ketara pada satelit.'
                    : 'Alexandrium induces lethal PSP shellfish toxicity at only 300–1,000 cells/L, where satellite chlorophyll-a displays zero detectable optical anomaly.'}
                </li>
                <li>
                  <strong>{isMalay ? 'Gangguan Awan Monsun Tropika:' : 'Tropical Monsoon Cloud Gaps:'}</strong>{' '}
                  {isMalay
                    ? 'Di Selat Johor dan Melaka, litupan awan mencapai 70–90% semasa peralihan monsun—hari di mana alga paling kerap meledak.'
                    : 'In Johor Straits and Malacca, cloud cover reaches 70–90% during monsoon transitions—the exact time when stagnant conditions foster blooms.'}
                </li>
                <li>
                  <strong>{isMalay ? 'Stratifikasi Lapangan (Simpson φ):' : 'Pycnocline Stratification:'}</strong>{' '}
                  {isMalay
                    ? 'Satelit hanya melihat 1-2 meter permukaan air. Alga yang berkumpul di kedalaman 4-8m hanya dapat dikesan melalui model kestabilan fizik.'
                    : 'Satellites only see the top 1-2 meters. Dinoflagellates thin-layering at 4-8m depths require hydrodynamic stratification modeling.'}
                </li>
                <li>
                  <strong>{isMalay ? 'Fusi Isyarat Perintis (Precursors):' : 'Precursor Signal Fusion:'}</strong>{' '}
                  {isMalay
                    ? 'Menjejak genangan angin (<2.5 m/s selama 3+ hari) dan limpahan hujan nutrien membolehkan ramalan dikeluarkan sebelum warna air berubah.'
                    : 'Tracking wind lulls (<2.5 m/s for ≥3 days) and runoff pulses allows forecasting before physical water discoloration even appears.'}
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
