import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  FlaskConical,
  Database,
  Code2,
  CheckCircle2,
  Copy,
  Trash2,
  PlusCircle,
  FileSpreadsheet,
  Globe,
  Sparkles,
} from 'lucide-react';
import { AreaConfig, DailyIndicator, Language, WetLabFieldSample } from '../types/hab';
import {
  addWetLabSample,
  computeWetLabBayesianScore,
  deleteWetLabSample,
  exportIndicatorsToCsv,
  exportSpatialGeoJson,
  generateBibtexCitation,
  getWetLabSamples,
} from '../services/wetLabAssimilationService';

interface ScientistWorkbenchModalProps {
  isOpen: boolean;
  onClose: () => void;
  area: AreaConfig;
  indicators: DailyIndicator[];
  currentIndicator: DailyIndicator | null;
  selectedSpot?: { lat: number; lng?: number; lon?: number; label?: string } | null;
  lang: Language;
  onSampleUpdated: () => void;
}

export const ScientistWorkbenchModal: React.FC<ScientistWorkbenchModalProps> = ({
  isOpen,
  onClose,
  area,
  indicators,
  currentIndicator,
  selectedSpot,
  lang,
  onSampleUpdated,
}) => {
  const isMalay = lang === 'bm';
  const [activeTab, setActiveTab] = useState<'export' | 'wetlab' | 'api'>('export');

  // Wet-Lab Form State
  const [samplerName, setSamplerName] = useState('DOF Biosecurity Lab Johor / USM CEMACS');
  const [dominantSpecies, setDominantSpecies] = useState('Karlodinium veneficum');
  const [cellDensityCellsL, setCellDensityCellsL] = useState<number>(380000);
  const [pspToxinUg100g, setPspToxinUg100g] = useState<string>('0');
  const [dissolvedOxygenMgL, setDissolvedOxygenMgL] = useState<string>('3.6');
  const [salinityPsu, setSalinityPsu] = useState<string>('27.4');
  const [samplingDepthM, setSamplingDepthM] = useState<number>(0.5);
  const [assayMethod, setAssayMethod] = useState<WetLabFieldSample['assayMethod']>('lugol_microscopy');
  const [notes, setNotes] = useState('');
  const [samples, setSamples] = useState<WetLabFieldSample[]>([]);
  const [copiedBibtex, setCopiedBibtex] = useState(false);
  const [apiResponseJson, setApiResponseJson] = useState<string>('');
  const [apiLoading, setApiLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSamples(getWetLabSamples());
    }
  }, [isOpen]);

  if (!isOpen || !currentIndicator) return null;

  const anchorLat = selectedSpot ? selectedSpot.lat : area.center[0];
  const anchorLon = selectedSpot ? (selectedSpot.lon ?? selectedSpot.lng ?? area.center[1]) : area.center[1];
  const areaTitle = isMalay ? area.nameBM : area.name;

  // Live preview of Bayesian score
  const previewWetLabScore = computeWetLabBayesianScore({
    dominantSpecies,
    cellDensityCellsL,
    pspToxinUg100g: pspToxinUg100g !== '' ? Number(pspToxinUg100g) : null,
    dissolvedOxygenMgL: dissolvedOxygenMgL !== '' ? Number(dissolvedOxygenMgL) : null,
  });
  const satPrior = currentIndicator.riskScore ?? 30;
  const previewPosterior = Math.round(satPrior * 0.3 + previewWetLabScore * 0.7);

  const handleDownloadCsv = () => {
    const csv = exportIndicatorsToCsv(area.id, areaTitle, indicators);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `johor-hab-scientific-timeseries-${area.id}-${currentIndicator.date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadGeoJson = () => {
    const geojson = exportSpatialGeoJson(area.id, areaTitle, currentIndicator, anchorLat, anchorLon);
    const blob = new Blob([geojson], { type: 'application/geo+json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `johor-hab-spatial-drift-${area.id}-${currentIndicator.date}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyBibtex = () => {
    const bib = generateBibtexCitation(areaTitle, currentIndicator.date);
    navigator.clipboard.writeText(bib);
    setCopiedBibtex(true);
    setTimeout(() => setCopiedBibtex(false), 2500);
  };

  const handleAddSample = (e: React.FormEvent) => {
    e.preventDefault();
    addWetLabSample({
      areaId: area.id,
      samplerName,
      lat: Number(anchorLat.toFixed(4)),
      lon: Number(anchorLon.toFixed(4)),
      samplingDepthM,
      dominantSpecies,
      cellDensityCellsL: Number(cellDensityCellsL),
      pspToxinUg100g: pspToxinUg100g !== '' ? Number(pspToxinUg100g) : null,
      dissolvedOxygenMgL: dissolvedOxygenMgL !== '' ? Number(dissolvedOxygenMgL) : null,
      salinityPsu: salinityPsu !== '' ? Number(salinityPsu) : null,
      waterTempC: currentIndicator.sstMedian ?? 30.2,
      assayMethod,
      notes,
    });
    setSamples(getWetLabSamples());
    onSampleUpdated();
  };

  const handleDeleteSample = (id: string) => {
    deleteWetLabSample(id);
    setSamples(getWetLabSamples());
    onSampleUpdated();
  };

  const handleTestRestApi = async () => {
    setApiLoading(true);
    try {
      const res = await fetch(`/api/v1/scientific-telemetry?area=${encodeURIComponent(area.id)}`);
      const data = await res.json();
      setApiResponseJson(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setApiResponseJson(JSON.stringify({ error: err?.message || 'API request failed' }, null, 2));
    } finally {
      setApiLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/90 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-indigo-950/90 via-slate-900 to-cyan-950/90 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-300">
              <FlaskConical className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                  {isMalay
                    ? 'Meja Kerja Penyelidikan Saintis & Penentukuran Makmal'
                    : 'Scientist Research Workbench & Wet-Lab Calibration Suite'}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/40">
                  RESEARCH PROTOTYPE
                </span>
              </div>
              <p className="text-xs text-slate-300">
                {isMalay
                  ? `Eksport siri masa mentah (CSV/GeoJSON), asimilasi sampel mikroskopi makmal basah (Bayes 72j), dan API terbuka untuk ${areaTitle}`
                  : `Raw dataset export (CSV/GeoJSON), 72h Bayesian wet-lab sample assimilation, and open REST API for ${areaTitle}`}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Sub-Tabs */}
        <div className="px-5 pt-3 bg-slate-950/70 border-b border-slate-800 flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('export')}
            className={`px-3.5 py-2 rounded-t-lg text-xs font-bold flex items-center gap-2 border-b-2 transition-colors cursor-pointer shrink-0 ${
              activeTab === 'export'
                ? 'border-cyan-400 text-cyan-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>{isMalay ? '1. Eksport Data Mentah (CSV / GeoJSON)' : '1. Raw Dataset Export (CSV / GeoJSON)'}</span>
          </button>

          <button
            onClick={() => setActiveTab('wetlab')}
            className={`px-3.5 py-2 rounded-t-lg text-xs font-bold flex items-center gap-2 border-b-2 transition-colors cursor-pointer shrink-0 ${
              activeTab === 'wetlab'
                ? 'border-purple-400 text-purple-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FlaskConical className="w-4 h-4" />
            <span>{isMalay ? '2. Asimilasi Sampel Makmal Basah (In-Situ)' : '2. Wet-Lab Sample Assimilation (In-Situ)'}</span>
            {samples.filter((s) => s.areaId === area.id).length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-purple-500 text-slate-950 text-[10px] font-black">
                {samples.filter((s) => s.areaId === area.id).length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('api')}
            className={`px-3.5 py-2 rounded-t-lg text-xs font-bold flex items-center gap-2 border-b-2 transition-colors cursor-pointer shrink-0 ${
              activeTab === 'api'
                ? 'border-emerald-400 text-emerald-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="w-4 h-4" />
            <span>{isMalay ? '3. Ketidakpastian ±95% CI & API REST' : '3. ±95% CI Uncertainty & Open REST API'}</span>
          </button>
        </div>

        {/* Main Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5 text-slate-200">
          {/* TAB 1: RAW DATASET EXPORT */}
          {activeTab === 'export' && (
            <div className="space-y-5">
              {/* Export Action Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>{isMalay ? 'Siri Masa 60-Hari (.CSV)' : '60-Day Multi-Parameter Time-Series (.CSV)'}</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">{indicators.length} rows × 33 cols</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {isMalay
                        ? 'Mengandungi Klorofil-a, skor-Z klimatologi CMEMS 40-tahun, SST, Kd(490), anomali stratifikasi Simpson φ (J/m³), nisbah spektrum UV/Biru, saliniti sub-zon Selat Johor, dan selang keyakinan ±95% CI untuk analisis R, Python (pandas), atau MATLAB.'
                        : 'Includes Chlorophyll-a, 40-year CMEMS climatology Z-scores, SST, Kd(490), Simpson stratification φ (J/m³), UV/Blue spectral ratios, Johor Strait sub-zone salinities, and ±95% CI bounds for R, Python (pandas), or MATLAB.'}
                    </p>
                  </div>
                  <button
                    onClick={handleDownloadCsv}
                    className="w-full py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isMalay ? 'Muat Turun Dataset Saintifik (.CSV)' : 'Download Scientific Time-Series (.CSV)'}</span>
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-teal-400 flex items-center gap-1.5">
                        <Globe className="w-4 h-4" />
                        <span>{isMalay ? 'Vektor Hanyutan 72j & Piksel (.GeoJSON)' : 'Spatial Grid & 72h Drift Vector (.GeoJSON)'}</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">EPSG:4326 (WGS84)</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {isMalay
                        ? 'Eksport FeatureCollection GeoJSON piawai OGC yang mengandungi poligon trajektori zarah Lagrangian 72-jam (+6j hingga +72j), jejari serakan, dan sel grid satelit ERDDAP bagi pemetaan terus dalam QGIS atau ArcGIS Pro.'
                        : 'Exports an OGC-compliant GeoJSON FeatureCollection containing the 72-hour Lagrangian particle drift LineString (+6h to +72h milestones), dispersion radii, and ERDDAP satellite grid cells for direct import into QGIS or ArcGIS Pro.'}
                    </p>
                  </div>
                  <button
                    onClick={handleDownloadGeoJson}
                    className="w-full py-2.5 px-4 rounded-lg bg-teal-600 hover:bg-teal-500 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isMalay ? 'Muat Turun Vektor Spasial (.GeoJSON)' : 'Download Spatial & Drift Vector (.GeoJSON)'}</span>
                  </button>
                </div>
              </div>

              {/* Live Preview Table of Recent 7 Days */}
              <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">
                    {isMalay ? 'Pratonton Matriks Telemetri Saintifik (7 Hari Terkini)' : 'Scientific Telemetry Matrix Preview (Latest 7 Days)'}
                  </span>
                  <span className="text-[11px] font-mono text-cyan-400">
                    {area.id} ({anchorLat.toFixed(3)}°N, {anchorLon.toFixed(3)}°E)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px] font-mono">
                    <thead>
                      <tr className="bg-slate-900/60 text-slate-400 border-b border-slate-800">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Risk [Heuristic Margin]</th>
                        <th className="py-2 px-3">Chl-a (Z)</th>
                        <th className="py-2 px-3">SST (ΔT)</th>
                        <th className="py-2 px-3">Simpson φ</th>
                        <th className="py-2 px-3">Spectral Ratio</th>
                        <th className="py-2 px-3">Valid Pix %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {indicators
                        .slice(-7)
                        .reverse()
                        .map((row) => (
                          <tr key={row.date} className="hover:bg-slate-900/40">
                            <td className="py-2 px-3 font-bold text-slate-200">{row.date}</td>
                            <td className="py-2 px-3">
                              <span className="font-bold text-cyan-300">{row.riskScore ?? '--'}</span>{' '}
                              <span className="text-slate-400 text-[10px]">
                                [{row.riskScoreCi95Lower ?? '--'}–{row.riskScoreCi95Upper ?? '--'}]
                              </span>
                            </td>
                            <td className="py-2 px-3">
                              {row.chlaMedian ?? '--'} mg/m³{' '}
                              <span className="text-amber-300">
                                ({row.chlaZScore != null ? `${row.chlaZScore >= 0 ? '+' : ''}${row.chlaZScore}σ` : '--'})
                              </span>
                            </td>
                            <td className="py-2 px-3">
                              {row.sstMedian ?? '--'}°C{' '}
                              <span className="text-rose-300">
                                ({row.sstAnomaly != null ? `${row.sstAnomaly >= 0 ? '+' : ''}${row.sstAnomaly}°C` : '--'})
                              </span>
                            </td>
                            <td className="py-2 px-3 text-indigo-300">
                              {row.simpsonStratificationPhi != null ? `${row.simpsonStratificationPhi} J/m³` : '--'}
                            </td>
                            <td className="py-2 px-3 text-teal-300">
                              {row.spectralDiscriminationRatio ?? '--'} ({row.dominantAlgalGroup ?? 'n/a'})
                            </td>
                            <td className="py-2 px-3 text-emerald-300">{row.validPixelPct}%</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* BibTeX Citation Block */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    {isMalay ? 'Petikan Akademik BibTeX & Rujukan Metodologi' : 'Academic BibTeX Citation & Methodology Reference'}
                  </span>
                  <button
                    onClick={handleCopyBibtex}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedBibtex ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedBibtex ? (isMalay ? 'Disalin!' : 'Copied!') : (isMalay ? 'Salin BibTeX' : 'Copy BibTeX')}</span>
                  </button>
                </div>
                <pre className="text-[11px] font-mono text-slate-300 bg-slate-900 p-3 rounded-lg border border-slate-800 overflow-x-auto">
                  {generateBibtexCitation(areaTitle, currentIndicator.date)}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 2: WET-LAB SAMPLE ASSIMILATION */}
          {activeTab === 'wetlab' && (
            <div className="space-y-5">
              {/* Quick Preset Buttons for Scientists */}
              <div className="p-3.5 rounded-xl bg-purple-950/30 border border-purple-700/50">
                <div className="text-xs font-bold text-purple-200 mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-purple-400" />
                  <span>
                    {isMalay
                      ? 'Uji Senario Penentukuran Makmal Basah (Klik untuk muatkan nilai ujian):'
                      : 'Test Wet-Lab Calibration Scenarios (Click to populate realistic field readings):'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDominantSpecies('Skeletonema costatum (Benign Diatom)');
                      setCellDensityCellsL(420000);
                      setPspToxinUg100g('0');
                      setDissolvedOxygenMgL('6.4');
                      setSalinityPsu('28.5');
                      setAssayMethod('lugol_microscopy');
                      setNotes('Water sample confirms harmless coastal diatom bloom after rain; suppresses false satellite chlorophyll alarm.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-600/60 text-emerald-200 text-xs font-semibold cursor-pointer"
                  >
                    🟢 {isMalay ? 'Senario 1: Diatom Tidak Berbahaya (Tolak Amaran Palsu)' : 'Scenario 1: Benign Diatom (Suppress False Alarm)'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDominantSpecies('Alexandrium tamiyavanichii');
                      setCellDensityCellsL(2400);
                      setPspToxinUg100g('94');
                      setDissolvedOxygenMgL('5.8');
                      setSalinityPsu('29.2');
                      setAssayMethod('elisa_psp_kit');
                      setNotes('ELISA tissue assay exceeds 80 µg STX eq/100g regulatory limit in Perna viridis (kupang) despite low optical Chl-a.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-600/60 text-rose-200 text-xs font-semibold cursor-pointer"
                  >
                    🔴 {isMalay ? 'Senario 2: Toksin PSP Kupang (Alexandrium >80 µg/100g)' : 'Scenario 2: Toxic PSP Kupang (Alexandrium >80 µg/100g)'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDominantSpecies('Karlodinium veneficum');
                      setCellDensityCellsL(680000);
                      setPspToxinUg100g('0');
                      setDissolvedOxygenMgL('3.1');
                      setSalinityPsu('26.2');
                      setAssayMethod('qpcr_molecular');
                      setNotes('High-density ichthyotoxic Karlodinium bloom with severe nocturnal DO depletion in fish cages.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-600/60 text-amber-200 text-xs font-semibold cursor-pointer"
                  >
                    🟠 {isMalay ? 'Senario 3: Krisis Sangkar Ikan (Karlodinium + DO Rendah)' : 'Scenario 3: Fish Cage Crisis (Karlodinium + Low DO)'}
                  </button>
                </div>
              </div>

              {/* Input Form */}
              <form onSubmit={handleAddSample} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">
                      {isMalay ? 'Makmal / Pegawai Penyampel' : 'Laboratory / Field Officer'}
                    </label>
                    <input
                      type="text"
                      value={samplerName}
                      onChange={(e) => setSamplerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">
                      {isMalay ? 'Spesies Fitoplankton Dominan' : 'Dominant Phytoplankton Species'}
                    </label>
                    <input
                      type="text"
                      value={dominantSpecies}
                      onChange={(e) => setDominantSpecies(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-italic"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">
                      {isMalay ? 'Kaedah Ujian Makmal' : 'Laboratory Assay Method'}
                    </label>
                    <select
                      value={assayMethod}
                      onChange={(e) => setAssayMethod(e.target.value as WetLabFieldSample['assayMethod'])}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
                    >
                      <option value="lugol_microscopy">Lugol&apos;s Iodine Inverted Microscopy (Utermöhl)</option>
                      <option value="qpcr_molecular">Molecular qPCR / rRNA Sandwich Hybridization</option>
                      <option value="elisa_psp_kit">ELISA / HPLC Saxitoxin (PSP) Bivalve Assay</option>
                      <option value="spr_rna_biosensor">Portable SPR Optical Biosensor (Wollschläger 2019)</option>
                      <option value="ysi_multiprobe">YSI Multiparameter Water Quality Sonde</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">
                      {isMalay ? 'Kiraan Sel (sel/L)' : 'In-Situ Cell Density (cells/L)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={cellDensityCellsL}
                      onChange={(e) => setCellDensityCellsL(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">
                      {isMalay ? 'Toksin PSP (µg STX eq/100g; Had=80)' : 'PSP Biotoxin (µg STX eq/100g; Limit=80)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={pspToxinUg100g}
                      onChange={(e) => setPspToxinUg100g(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 font-semibold mb-1">
                      {isMalay ? 'Oksigen Terlarut DO (mg/L; Kritikal <4.0)' : 'Dissolved Oxygen DO (mg/L; Critical <4.0)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={15}
                      step={0.1}
                      value={dissolvedOxygenMgL}
                      onChange={(e) => setDissolvedOxygenMgL(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono"
                    />
                  </div>
                </div>

                {/* Live Bayesian Fusion Preview Bar */}
                <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    <span className="text-slate-400">
                      {isMalay ? 'Pratonton Penentukuran Sampel Lapangan (Pemberat Heuristik 30% Satelit + 70% Sampel):' : 'Field Sample Calibration Preview (Heuristic Weighted 30% Satellite Prior + 70% Sample):'}
                    </span>
                    <div className="font-mono font-bold text-sm mt-0.5">
                      <span className="text-slate-300">Satellite Prior: {satPrior}/100</span>
                      <span className="mx-2 text-slate-500">→</span>
                      <span className="text-purple-300">Lab Score: {previewWetLabScore}/100</span>
                      <span className="mx-2 text-slate-500">→</span>
                      <span className="text-cyan-300 underline">Calibrated Posterior: {previewPosterior}/100</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-black text-xs flex items-center gap-2 cursor-pointer shadow-lg"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>{isMalay ? 'Terapkan Penentukuran Makmal (Aktif 72j)' : 'Assimilate Wet-Lab Sample (72h Active)'}</span>
                  </button>
                </div>
              </form>

              {/* Active Assimilated Samples List */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {isMalay ? 'Rekod Sampel Makmal Basah Aktif (Semua Kawasan)' : 'Active Wet-Lab Calibration Samples'}
                </h3>
                {samples.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400 text-center">
                    {isMalay
                      ? 'Tiada sampel makmal basah aktif. Masukkan bacaan mikroskopi atau ELISA di atas untuk menentukur skor satelit.'
                      : 'No active wet-lab samples. Submit a microscopy, qPCR, or ELISA reading above to calibrate the live satellite risk score.'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {samples.map((s) => (
                      <div
                        key={s.id}
                        className="p-3 rounded-xl bg-slate-950 border border-purple-700/50 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-purple-900/80 text-purple-200 font-mono font-bold text-[10px]">
                              {s.areaId}
                            </span>
                            <span className="font-bold text-white">{s.dominantSpecies}</span>
                            <span className="font-mono text-cyan-300">{s.cellDensityCellsL.toLocaleString()} cells/L</span>
                            {s.pspToxinUg100g != null && s.pspToxinUg100g > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-700 font-mono text-[10px]">
                                PSP: {s.pspToxinUg100g} µg/100g
                              </span>
                            )}
                            {s.dissolvedOxygenMgL != null && (
                              <span className="font-mono text-amber-300">DO: {s.dissolvedOxygenMgL} mg/L</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1">
                            {s.samplerName} • Assay: {s.assayMethod} • Lab Score: <strong>{s.bayesianRiskOverride}/100</strong>
                          </div>
                        </div>

                        <button
                          onClick={() => handleDeleteSample(s.id)}
                          className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800 cursor-pointer"
                          title="Remove sample calibration"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: ±95% CI UNCERTAINTY & OPEN REST API */}
          {activeTab === 'api' && (
            <div className="space-y-5">
              {/* Uncertainty Budget Card */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    {isMalay
                      ? 'Bajet Ketidakpastian Kuantitatif (±95% Selang Keyakinan)'
                      : 'Quantitative Uncertainty Budget (±95% Confidence Interval)'}
                  </span>
                  <span className="font-mono text-xs font-bold text-cyan-300">
                    Score: {currentIndicator.riskScore} [Heuristic Margin: {currentIndicator.riskScoreCi95Lower}–{currentIndicator.riskScoreCi95Upper}] (±{currentIndicator.uncertaintyMargin95})
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {isMalay
                    ? 'Pengulas jurnal saintifik memerlukan julat ralat eksplisit bagi setiap anggaran berasaskan satelit. Lebar separuh ±CI95 dikira secara dinamik daripada liputan piksel bebas awan, usia lintasan optik, dan status asimilasi makmal basah:'
                    : 'Note: This is an engineered heuristic uncertainty margin reflecting cloud-cover attenuation and optical pass lag, NOT a fitted statistical 95% confidence interval:'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-slate-400 text-[10px]">1. INSTRUMENT BASELINE</div>
                    <div className="text-sm font-bold text-white mt-0.5">±3.5 pts</div>
                    <div className="text-[10px] text-slate-400">OC3/OC4 & MUR SST sensor noise floor</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-slate-400 text-[10px]">2. CLOUD & LAG PENALTY</div>
                    <div className="text-sm font-bold text-amber-300 mt-0.5">
                      +{(((100 - (currentIndicator.validPixelPct ?? 50)) / 100) * 11.5 + (currentIndicator.opticalPassAgeDays ?? 0) * 2.2).toFixed(1)} pts
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Valid Pixels: {currentIndicator.validPixelPct}% | Lag: {currentIndicator.opticalPassAgeDays ?? 0}d
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-slate-400 text-[10px]">3. WET-LAB VARIANCE REDUCTION</div>
                    <div className="text-sm font-bold text-purple-300 mt-0.5">
                      {currentIndicator.wetLabAssimilated ? '-55% Uncertainty' : '0% (No Lab Sample)'}
                    </div>
                    <div className="text-[10px] text-slate-400">In-situ ground truth shrinks error bars</div>
                  </div>
                </div>
              </div>

              {/* Open Scientific REST API Spec */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 block">
                      Open Scientific REST API Endpoint (GET /api/v1/scientific-telemetry)
                    </span>
                    <span className="text-xs text-slate-400">
                      CORS-enabled JSON endpoint for university R/Python scripts and smart-farm IoT data loggers
                    </span>
                  </div>
                  <button
                    onClick={handleTestRestApi}
                    disabled={apiLoading}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    {apiLoading ? 'Querying...' : isMalay ? 'Uji Endpoint API Langsung' : 'Test Live API Endpoint'}
                  </button>
                </div>

                <div className="p-2.5 rounded bg-slate-900 border border-slate-800 font-mono text-xs text-emerald-300">
                  curl -s &quot;https://johor-hab-watch.vercel.app/api/v1/scientific-telemetry?area={area.id}&quot; | jq .
                </div>

                {apiResponseJson && (
                  <pre className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-200 max-h-60 overflow-y-auto">
                    {apiResponseJson}
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
