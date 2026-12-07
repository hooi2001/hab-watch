import React from 'react';
import { X, ExternalLink, Database, AlertTriangle, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Language } from '../types/hab';
import { getTranslation } from '../translations/i18n';

interface DataSourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
}

export const DataSourcesModal: React.FC<DataSourcesModalProps> = ({
  isOpen,
  onClose,
  lang,
}) => {
  if (!isOpen) return null;
  const t = getTranslation(lang);

  const sources = [
    {
      title: 'Copernicus Sentinel-3A OLCI & 678/681 nm FLH Fluorescence',
      provider: 'EUMETSAT / NOAA CoastWatch ERDDAP',
      datasetId: 'noaacwS3AOLCIchlaDaily / erdMH1cflh8day_R2022NRT',
      variable: 'chlor_a (mg/m³), nflh (678/681 nm Normalized Fluorescence Line Height)',
      url: 'https://coastwatch.pfeg.noaa.gov/erddap/griddap/noaacwS3AOLCIchlaDaily.html',
      corsStatus: 'Direct CORS blocked; proxied via /api/erddap-proxy with strict zero-fabrication cloud policy',
      description:
        'Sentinel-3A OLCI ocean colour paired with 678/681 nm chlorophyll fluorescence line height (nflh) to separate living photosynthetic algae from suspended estuarine river mud.',
    },
    {
      title: 'Chlorophyll-a & Turbidity Kd(490) (VIIRS NOAA-20 + S-NPP + MODIS Aqua NRT)',
      provider: 'NOAA CoastWatch / ERDDAP',
      datasetId: 'nesdisVHNnoaa20chlaDaily / nesdisVHNchlaDaily / nesdisVHNkd490Daily',
      variable: 'chlor_a (mg/m³), kd_490 (m⁻¹)',
      url: 'https://coastwatch.pfeg.noaa.gov/erddap/griddap/nesdisVHNchlaDaily.html',
      corsStatus: 'Multi-constellation failover + Edge Cache (/api/erddap-proxy)',
      description:
        'Daily 750 m–4 km Near-Real-Time chlorophyll-a and diffuse light attenuation Kd(490) derived from VIIRS (NOAA-20, Suomi-NPP) and MODIS Aqua, with 3–5 day rolling compositing.',
    },
    {
      title: 'High-Resolution Sea Surface Temperature (GHRSST MUR)',
      provider: 'NASA JPL / NOAA CoastWatch ERDDAP',
      datasetId: 'jplMURSST41',
      variable: 'analysed_sst (°C)',
      url: 'https://coastwatch.pfeg.noaa.gov/erddap/griddap/jplMURSST41.html',
      corsStatus: 'Direct CORS blocked by NOAA; automatically resolved via transparent proxy (/api/erddap-proxy)',
      description:
        'Multi-scale Ultra-high Resolution (MUR) Sea Surface Temperature analysis combining infrared and microwave satellite observations with in-situ buoys at 0.01° (~1 km) resolution.',
    },
    {
      title: 'Meteorology: Precipitation, Wind & GloFAS River Discharge',
      provider: 'Open-Meteo Weather & Copernicus GloFAS API',
      datasetId: 'open-meteo/forecast + open-meteo/flood (past_days=60)',
      variable: 'precipitation_sum (mm), wind_speed_10m_mean (m/s), river_discharge (m³/s)',
      url: 'https://open-meteo.com/en/docs',
      corsStatus: 'Native CORS enabled — Fetched directly from client',
      description:
        'ECMWF / GFS numerical weather forecasts, solar PAR radiation, and Copernicus GloFAS estuarine river discharge sampled across coastal monitoring nodes.',
    },
    {
      title: 'Transboundary Coastal Wind & Rain (Johor Strait Physical Ground-Truth)',
      provider: 'National Environment Agency (NEA) Singapore via data.gov.sg v2',
      datasetId: 'api-open.data.gov.sg/v2/real-time/api/{wind-speed,rainfall}',
      variable: '5-minute physical anemometers (knots → m/s) & rain gauges (mm)',
      url: 'https://data.gov.sg',
      corsStatus: 'Native Open API (No API key required; 10-min cache + graceful Open-Meteo fallback)',
      description:
        'Physical 5-minute anemometers & rain gauges located 1–3 km across the Johor Strait (Pulau Ubin S106, Woodlands S104, Tengah S23, Nanyang S44, Sembawang S80, Punggol S81) anchoring narrow-strait wind stagnation.',
    },
    {
      title: 'Malaysian Catchment River Telemetry & Marine Wave Height',
      provider: 'JPS Malaysia (PublicInfoBanjir) & Open-Meteo Marine',
      datasetId: 'jps-publicinfobanjir + open-meteo/marine',
      variable: 'Real-time river water levels (14 Malaysian states), wave_height_max (m)',
      url: 'https://publicinfobanjir.water.gov.my',
      corsStatus: 'Proxied JPS telemetry + native CORS marine API',
      description:
        'Hourly Malaysian catchment river stage levels tracking estuarine freshwater runoff pulses alongside coastal wave mixing energy.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-cyan-950 text-cyan-400 rounded-xl border border-cyan-800/80">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                {t.dataSourcesModal.title}
              </h2>
              <p className="text-xs text-slate-400">
                {t.dataSourcesModal.subtitle}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-5 overflow-y-auto space-y-6 text-xs sm:text-sm">
          {/* Scientific Limitations & Honesty Rules */}
          <div className="bg-amber-950/40 border border-amber-600/50 rounded-xl p-4 text-amber-200">
            <div className="flex items-center gap-2 font-bold text-amber-300 text-sm mb-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>{t.dataSourcesModal.limitationsTitle}</span>
            </div>
            <ul className="space-y-2 text-xs text-amber-200/90 leading-relaxed list-disc list-inside">
              <li>
                <strong>Satellite Chlorophyll Does Not Confirm Toxicity:</strong> Satellite optical sensors measure total photosynthetic pigment (chlorophyll-a). High chlorophyll can result from harmless diatoms (*Chaetoceros*, *Skeletonema*). Conversely, severe toxic bloom species such as *Alexandrium* (Saxitoxin), *Dinophysis* (Okadaic acid), or *Karlodinium* can cause shellfish contamination or fish kills at low cell densities undetectable as a macro chlorophyll spike.
              </li>
              <li>
                <strong>Cloud Cover Gap Management:</strong> In equatorial Johor, monsoon cloud cover frequently obscures satellite views. If valid cloud-free pixels fall below <strong>30%</strong>, risk scoring is automatically withheld as <em>"Insufficient Data"</em>. A rolling composite of up to 3 days is applied to bridge cloud gaps transparently.
              </li>
              <li>
                <strong>Turbid Water Optical Interference:</strong> The enclosed Johor Strait and major river mouths (Sungai Johor, Sungai Skudai, Muar, Batu Pahat) feature high concentrations of Colored Dissolved Organic Matter (CDOM) and suspended sediment. These cause satellite bio-optical algorithms to falsely overestimate chlorophyll. The system therefore relies on <strong>z-score anomalies against the rolling 60-day baseline</strong> rather than raw values, and marks turbid sectors on the map.
              </li>
              <li>
                <strong>Advisory Phrasing:</strong> This system strictly issues <strong>"bloom RISK"</strong> estimates and never asserts a "confirmed toxic bloom" without official in-situ laboratory microscopy from the Department of Fisheries Malaysia (Jabatan Perikanan Malaysia).
              </li>
            </ul>
          </div>

          {/* Sources List */}
          <div className="space-y-3">
            <h3 className="font-bold text-slate-200 uppercase tracking-wider text-xs">
              Verified Public Data Endpoints
            </h3>

            {sources.map((src, i) => (
              <div
                key={i}
                className="bg-slate-950/70 p-3.5 rounded-xl border border-slate-800 space-y-2"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div className="font-bold text-slate-100 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>{src.title}</span>
                  </div>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-400 hover:text-cyan-300 font-mono text-xs flex items-center gap-1"
                  >
                    Documentation <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                  <div>
                    <span className="text-slate-500">Provider:</span>{' '}
                    <span className="text-slate-300">{src.provider}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Dataset ID:</span>{' '}
                    <span className="text-cyan-300">{src.datasetId}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500">Variable(s):</span>{' '}
                    <span className="text-emerald-400">{src.variable}</span>
                  </div>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  {src.description}
                </p>

                <div className="text-[11px] text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-800/80">
                  <span className="font-semibold text-slate-300">CORS Note:</span>
                  <span>{src.corsStatus}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition-colors"
          >
            Close Audit Panel
          </button>
        </div>
      </div>
    </div>
  );
};
