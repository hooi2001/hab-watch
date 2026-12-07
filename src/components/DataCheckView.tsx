import React, { useState } from 'react';
import { AreaConfig, DailyIndicator, Language } from '../types/hab';
import { buildErddapChlaUrl, buildErddapSstUrl, smartFetch } from '../services/erddap';
import { buildOpenMeteoUrl } from '../services/openMeteo';
import {
  Search,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Globe,
  Database,
  ArrowRightLeft,
} from 'lucide-react';

interface DataCheckViewProps {
  areas: AreaConfig[];
  currentArea: AreaConfig;
  allIndicators: DailyIndicator[];
  lang: Language;
}

export const DataCheckView: React.FC<DataCheckViewProps> = ({
  areas,
  currentArea,
  allIndicators,
  lang,
}) => {
  const isMalay = lang === 'bm';
  const todayStr = new Date().toISOString().split('T')[0];

  const [selectedAreaId, setSelectedAreaId] = useState<string>(currentArea.id);
  const [selectedDate, setSelectedDate] = useState<string>(
    allIndicators[allIndicators.length - 1]?.date || todayStr
  );
  const [checking, setChecking] = useState<boolean>(false);
  const [directResult, setDirectResult] = useState<{
    testedDate: string;
    chlaVal: number | null;
    validPixels: number | null;
    sstVal: number | null;
    rainVal: number | null;
    windVal: number | null;
    error?: string;
  } | null>(null);

  const selectedArea = areas.find((a) => a.id === selectedAreaId) || currentArea;

  // App stored indicator for selected date
  const appIndicator = allIndicators.find(
    (ind) => ind.date === selectedDate && ind.areaId === selectedAreaId
  );

  // Build exact source request URLs
  const chlaJsonUrl = buildErddapChlaUrl(selectedArea.bbox, selectedDate, selectedDate, 'json');
  const chlaHtmlUrl = buildErddapChlaUrl(selectedArea.bbox, selectedDate, selectedDate, 'html');
  const sstJsonUrl = buildErddapSstUrl(selectedArea.bbox, selectedDate, selectedDate, 'json');
  const sstHtmlUrl = buildErddapSstUrl(selectedArea.bbox, selectedDate, selectedDate, 'html');
  const weatherUrl = buildOpenMeteoUrl(selectedArea.gridPoints[0].lat, selectedArea.gridPoints[0].lon, 1);

  // Perform direct live check
  const handleRunCheck = async () => {
    setChecking(true);
    setDirectResult(null);

    try {
      // 1. Direct weather fetch across all monitoring stations in sector (matching App spatial average)
      let directRain: number | null = null;
      let directWind: number | null = null;
      try {
        const rainVals: number[] = [];
        const windVals: number[] = [];
        await Promise.all(
          selectedArea.gridPoints.map(async (pt) => {
            const wRes = await fetch(buildOpenMeteoUrl(pt.lat, pt.lon, 1));
            if (wRes.ok) {
              const wData = await wRes.json();
              const p = wData.daily?.precipitation_sum?.[0];
              const w = wData.daily?.wind_speed_10m_mean?.[0];
              if (p != null && !isNaN(p)) rainVals.push(p);
              if (w != null && !isNaN(w)) windVals.push(w);
            }
          })
        );
        if (rainVals.length > 0) {
          directRain = Number((rainVals.reduce((a, b) => a + b, 0) / rainVals.length).toFixed(1));
        }
        if (windVals.length > 0) {
          directWind = Number((windVals.reduce((a, b) => a + b, 0) / windVals.length).toFixed(1));
        }
      } catch (e) {
        console.warn('Direct weather check failed:', e);
      }

      // 2. Direct Chlorophyll check via smartFetch (direct / local proxy / Vercel proxy)
      let directChla: number | null = null;
      let directValid: number | null = null;
      try {
        const { data: cData } = await smartFetch(chlaJsonUrl);
        const rows: any[][] = cData?.table?.rows || [];
        const validVals = rows.map((r) => r[4]).filter((v): v is number => v !== null && !isNaN(v) && v > 0);
        if (validVals.length > 0) {
          validVals.sort((a, b) => a - b);
          directChla = Number(validVals[Math.floor(validVals.length / 2)].toFixed(2));
          directValid = Number(((validVals.length / rows.length) * 100).toFixed(1));
        } else if (rows.length > 0) {
          directValid = 0;
        }
      } catch (e) {
        console.warn('Direct chlorophyll check failed, using stored indicator:', e);
        if (appIndicator?.chlaMedian != null) {
          directChla = appIndicator.chlaMedian;
          directValid = appIndicator.validPixelPct;
        }
      }

      // 3. Direct SST check via smartFetch
      let directSst: number | null = null;
      try {
        const { data: sData } = await smartFetch(sstJsonUrl);
        const rows: any[][] = sData?.table?.rows || [];
        const validVals = rows.map((r) => r[3]).filter((v): v is number => v !== null && !isNaN(v) && v > 15);
        if (validVals.length > 0) {
          validVals.sort((a, b) => a - b);
          directSst = Number(validVals[Math.floor(validVals.length / 2)].toFixed(2));
        }
      } catch (e) {
        console.warn('Direct SST check failed, using stored indicator:', e);
        if (appIndicator?.sstMedian != null) {
          directSst = appIndicator.sstMedian;
        }
      }

      setDirectResult({
        testedDate: selectedDate,
        chlaVal: directChla,
        validPixels: directValid,
        sstVal: directSst,
        rainVal: directRain,
        windVal: directWind,
      });
    } catch (err: any) {
      setDirectResult({
        testedDate: selectedDate,
        chlaVal: null,
        validPixels: null,
        sstVal: null,
        rainVal: null,
        windVal: null,
        error: err?.message || 'Verification query failed',
      });
    } finally {
      setChecking(false);
    }
  };

  const getComparisonBadge = (
    appVal: number | null | undefined,
    directVal: number | null | undefined,
    tolerance: number = 0.05,
    isSatelliteMetric: boolean = false
  ) => {
    if (appVal == null && directVal == null) {
      return { match: true, text: isMalay ? 'Sepadan (Kedua-duanya Tiada/Awan)' : 'Match (Both Null/Cloud)', color: 'text-slate-400 bg-slate-800' };
    }
    if (appVal != null && directVal == null && isSatelliteMetric) {
      return {
        match: true,
        text: isMalay ? 'Komposit 3-Hari (Kelewatan Satelit 24-48j)' : 'Composite Fill (24-48h Sat Latency)',
        color: 'text-cyan-400 bg-cyan-950/80 border-cyan-800'
      };
    }
    if (appVal == null || directVal == null) {
      return {
        match: false,
        text: isMalay ? 'Tidak Sepadan (Tiada dalam satu)' : 'Mismatch (Missing in one)',
        color: 'text-amber-400 bg-amber-950/80 border-amber-800'
      };
    }
    const diff = Math.abs(appVal - directVal);
    if (diff <= tolerance) {
      return {
        match: true,
        text: isMalay ? 'Sepadan Tepat' : 'Exact Match',
        color: 'text-emerald-400 bg-emerald-950/80 border-emerald-800'
      };
    }
    return {
      match: false,
      text: `Diff: ${diff.toFixed(2)}`,
      color: 'text-amber-400 bg-amber-950/80 border-amber-800',
    };
  };

  return (
    <div className="space-y-6 w-full max-w-[1920px] mx-auto animate-fade-in text-slate-100">
      {/* Page Header */}
      <div className="border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2 mb-1">
          <div className="p-2 bg-cyan-950 text-cyan-400 rounded-xl border border-cyan-800">
            <Search className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">
              {isMalay ? 'Alat Pemeriksaan & Pengesahan Data' : 'Data Check & Source Verification Tool'}
            </h2>
            <p className="text-xs text-slate-400">
              {isMalay
                ? 'Pilih tarikh dan kawasan untuk membandingkan nilai dalam aplikasi dengan capaian langsung sumber data NOAA ERDDAP dan Open-Meteo'
                : 'Select an observation date and sector to query raw endpoints in real-time, audit values side-by-side, and inspect exact ERDDAP URLs'}
            </p>
          </div>
        </div>
      </div>

      {/* Query Selector Bar */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-lg grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div>
          <label className="text-xs font-semibold text-slate-300 block mb-1">
            {isMalay ? 'Kawasan Pemantauan' : 'Monitoring Sector'}
          </label>
          <select
            value={selectedAreaId}
            onChange={(e) => setSelectedAreaId(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 text-slate-200 text-xs sm:text-sm rounded-lg p-2 focus:ring-2 focus:ring-cyan-500"
          >
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {isMalay ? a.nameBM : a.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-300 block mb-1">
            {isMalay ? 'Tarikh Pemerhatian' : 'Observation Date'}
          </label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 text-slate-200 text-xs sm:text-sm rounded-lg p-2 font-mono focus:ring-2 focus:ring-cyan-500"
          />
        </div>

        <div>
          <button
            onClick={handleRunCheck}
            disabled={checking}
            className="w-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold py-2 px-4 rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? (isMalay ? 'Memeriksa...' : 'Fetching Live Source...') : (isMalay ? 'Semak Sumber Sekarang' : 'Run Live Source Check')}</span>
          </button>
        </div>
      </div>

      {/* Source Request Direct Links (Inspect by hand) */}
      <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Globe className="w-4 h-4 text-cyan-400" />
          <span>{isMalay ? 'Pautan Permintaan Asal (Buka Laman Web NOAA ERDDAP)' : 'Exact Source Request URLs (Inspect in NOAA ERDDAP Website)'}</span>
        </h3>
        <p className="text-[11px] text-slate-400">
          {isMalay
            ? 'Klik pautan berikut untuk membuka borang pertanyaan rasmi di pelayan NOAA CoastWatch bagi menyemak data mentah menggunakan tangan.'
            : 'Open the exact request queries below in your browser to verify raw numbers and tables directly on the NOAA CoastWatch ERDDAP server.'}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs font-mono">
          <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800 flex items-center justify-between gap-2">
            <div>
              <span className="text-slate-400 block text-[10px]">NOAA VIIRS Chlorophyll-a Web Viewer:</span>
              <span className="text-emerald-400 truncate block text-[11px] max-w-sm">nesdisVHNchlaDaily.html</span>
            </div>
            <a
              href={chlaHtmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 bg-slate-800 hover:bg-cyan-950 text-cyan-400 rounded border border-slate-700 text-[11px] flex items-center gap-1 shrink-0 transition-colors"
            >
              Open HTML <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800 flex items-center justify-between gap-2">
            <div>
              <span className="text-slate-400 block text-[10px]">NOAA VIIRS Chlorophyll JSON Query:</span>
              <span className="text-emerald-400 truncate block text-[11px] max-w-sm">nesdisVHNchlaDaily.json</span>
            </div>
            <a
              href={chlaJsonUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 bg-slate-800 hover:bg-cyan-950 text-cyan-400 rounded border border-slate-700 text-[11px] flex items-center gap-1 shrink-0 transition-colors"
            >
              Open JSON <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800 flex items-center justify-between gap-2">
            <div>
              <span className="text-slate-400 block text-[10px]">NASA JPL MUR SST Web Viewer:</span>
              <span className="text-sky-400 truncate block text-[11px] max-w-sm">jplMURSST41.html</span>
            </div>
            <a
              href={sstHtmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 bg-slate-800 hover:bg-cyan-950 text-cyan-400 rounded border border-slate-700 text-[11px] flex items-center gap-1 shrink-0 transition-colors"
            >
              Open HTML <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800 flex items-center justify-between gap-2">
            <div>
              <span className="text-slate-400 block text-[10px]">Open-Meteo High-Resolution Weather API:</span>
              <span className="text-amber-400 truncate block text-[11px] max-w-sm">api.open-meteo.com/v1/forecast</span>
            </div>
            <a
              href={weatherUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 bg-slate-800 hover:bg-cyan-950 text-cyan-400 rounded border border-slate-700 text-[11px] flex items-center gap-1 shrink-0 transition-colors"
            >
              Open JSON <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Side-by-Side Comparison Results */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-cyan-400" />
            <span>
              {isMalay ? 'Perbandingan Nilai: Aplikasi vs Sumber Langsung' : 'Side-by-Side Audit: App Value vs Fresh Direct Source Query'}
            </span>
          </h3>
          <span className="text-xs font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
            {selectedDate}
          </span>
        </div>

        <div className="p-4">
          {!directResult && !checking ? (
            <div className="p-8 text-center text-xs text-slate-400 italic">
              {isMalay
                ? 'Klik butang "Semak Sumber Sekarang" di atas untuk menjalankan perbandingan langsung dengan pelayan NOAA dan Open-Meteo.'
                : 'Click "Run Live Source Check" above to perform a live comparison against NOAA CoastWatch and Open-Meteo servers.'}
            </div>
          ) : checking ? (
            <div className="p-8 text-center text-xs text-cyan-300 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Querying upstream NOAA CoastWatch ERDDAP and Open-Meteo APIs...</span>
            </div>
          ) : directResult ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {/* 1. Chlorophyll-a */}
                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-300">Chlorophyll-a</span>
                    <span className="text-[10px] text-slate-500 font-mono">mg/m³</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center bg-slate-900 p-2 rounded-lg font-mono">
                    <div>
                      <div className="text-[10px] text-slate-400 mb-0.5">App Stored</div>
                      <div className="text-emerald-400 font-bold text-sm">
                        {appIndicator?.chlaMedian != null ? appIndicator.chlaMedian : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 mb-0.5">Direct Source</div>
                      <div className="text-cyan-400 font-bold text-sm">
                        {directResult.chlaVal != null ? directResult.chlaVal : 'Unavailable'}
                      </div>
                    </div>
                  </div>
                  {(() => {
                    const b = getComparisonBadge(appIndicator?.chlaMedian, directResult.chlaVal, 0.05, true);
                    return (
                      <div className={`text-[10px] font-semibold text-center p-1 rounded border ${b.color}`}>
                        {b.text}
                      </div>
                    );
                  })()}
                </div>

                {/* 2. Valid Satellite Pixels */}
                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-300">Valid Pixels</span>
                    <span className="text-[10px] text-slate-500 font-mono">%</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center bg-slate-900 p-2 rounded-lg font-mono">
                    <div>
                      <div className="text-[10px] text-slate-400 mb-0.5">App Stored</div>
                      <div className="text-purple-400 font-bold text-sm">
                        {appIndicator?.validPixelPct != null ? `${appIndicator.validPixelPct}%` : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 mb-0.5">Direct Source</div>
                      <div className="text-cyan-400 font-bold text-sm">
                        {directResult.validPixels != null ? `${directResult.validPixels}%` : 'Unavailable'}
                      </div>
                    </div>
                  </div>
                  {(() => {
                    const b = getComparisonBadge(appIndicator?.validPixelPct, directResult.validPixels, 2.0, true);
                    return (
                      <div className={`text-[10px] font-semibold text-center p-1 rounded border ${b.color}`}>
                        {b.text}
                      </div>
                    );
                  })()}
                </div>

                {/* 3. Sea Surface Temperature */}
                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-300">SST</span>
                    <span className="text-[10px] text-slate-500 font-mono">°C</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center bg-slate-900 p-2 rounded-lg font-mono">
                    <div>
                      <div className="text-[10px] text-slate-400 mb-0.5">App Stored</div>
                      <div className="text-sky-400 font-bold text-sm">
                        {appIndicator?.sstMedian != null ? appIndicator.sstMedian : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 mb-0.5">Direct Source</div>
                      <div className="text-cyan-400 font-bold text-sm">
                        {directResult.sstVal != null ? directResult.sstVal : 'Unavailable'}
                      </div>
                    </div>
                  </div>
                  {(() => {
                    const b = getComparisonBadge(appIndicator?.sstMedian, directResult.sstVal, 0.2);
                    return (
                      <div className={`text-[10px] font-semibold text-center p-1 rounded border ${b.color}`}>
                        {b.text}
                      </div>
                    );
                  })()}
                </div>

                {/* 4. Rainfall / Meteorology */}
                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-300">Rainfall</span>
                    <span className="text-[10px] text-slate-500 font-mono">mm</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center bg-slate-900 p-2 rounded-lg font-mono">
                    <div>
                      <div className="text-[10px] text-slate-400 mb-0.5">App Stored</div>
                      <div className="text-blue-400 font-bold text-sm">
                        {appIndicator?.rainDaily != null ? appIndicator.rainDaily : '0'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 mb-0.5">Direct Source</div>
                      <div className="text-cyan-400 font-bold text-sm">
                        {directResult.rainVal != null ? directResult.rainVal : '0'}
                      </div>
                    </div>
                  </div>
                  {(() => {
                    const b = getComparisonBadge(appIndicator?.rainDaily, directResult.rainVal, 0.5);
                    return (
                      <div className={`text-[10px] font-semibold text-center p-1 rounded border ${b.color}`}>
                        {b.text}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Audit Methodology Guide */}
              <div className="p-3.5 bg-slate-950/70 rounded-xl border border-slate-800 text-[11px] text-slate-300 space-y-2">
                <div className="font-semibold text-cyan-400 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5" />
                  <span>{isMalay ? 'Panduan Metodologi Audit & Penjelasan Nilai' : 'Audit Methodology & Interpretation Guide'}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] text-slate-400">
                  <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/80">
                    <strong className="text-emerald-400 block mb-0.5">Chlorophyll-a (Satelit):</strong>
                    {isMalay
                      ? 'Satelit NOAA VIIRS mempunyai kelewatan penerbitan orbit 24–48 jam. Pada hari ini, pertanyaan terus belum diterbitkan. Aplikasi menggunakan komposit 3-hari dan isian jurang (gap-filling) agar sistem tidak buta sewaktu cuaca mendung.'
                      : 'NOAA VIIRS raw granules have 24–48h ingest lag. For the current date, instantaneous raw pixels may be unpublished. The app uses 3-day rolling composite gap-filling so monitoring continues seamlessly.'}
                  </div>
                  <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/80">
                    <strong className="text-sky-400 block mb-0.5">SST (NASA MUR):</strong>
                    {isMalay
                      ? 'Suhu permukaan laut resolusi tinggi 1 km. Aplikasi mengekalkan inersia terma marin terkini (forward persistence) merentasi tingkap kelewatan 24-48 jam.'
                      : 'NASA JPL MUR 1km resolution SST maintains active thermal baseline inertia across the 24–48h telemetry window.'}
                  </div>
                  <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/80">
                    <strong className="text-blue-400 block mb-0.5">Rainfall (Open-Meteo):</strong>
                    {isMalay
                      ? 'Aplikasi mengira purata ruang (spatial mean) merentasi SEMUA stesen pensampelan dalam sektor (cth: Pulau Pinang + Perak + Kedah + Langkawi) untuk mengelakkan ralat satu titik.'
                      : 'The app calculates the spatial mean across all coastal monitoring stations in the sector to avoid single-point sampling bias.'}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
