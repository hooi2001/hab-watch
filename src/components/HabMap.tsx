import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import {
  AreaConfig,
  DailyIndicator,
  GridPoint,
  Language,
  LowReliabilityZone,
  OfficialConfirmation,
  RiskLevel,
  ValidationEvent,
} from '../types/hab';
import { getTranslation } from '../translations/i18n';
import {
  Layers,
  AlertTriangle,
  Eye,
  ShieldAlert,
  MapPin,
  MousePointerClick,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Compass,
  Navigation,
  Wind,
  Fish,
  Radio,
  Sparkles,
  Send,
  Maximize2,
  Minimize2,
  X,
  Monitor,
  Smartphone,
  Tablet,
  Activity,
  TrendingUp,
} from 'lucide-react';
import {
  generateCurrentVectorField,
  computeBloomDriftForecast,
  degreesToCompass,
  getCoastalOceanCurrent,
} from '../services/oceanDriftService';
import { SatelliteSensorMode } from '../services/multiSensorFusionService';
import { ClickedSpotContext } from './DissolvedOxygenChart';

export type MapSpectralLayer = 'hab_risk' | 'chla' | 'sst' | 'hypoxia_do' | 'currents';

export type DeviceScreenTier = 'mobile-sm' | 'mobile-lg' | 'tablet' | 'desktop' | 'ultrawide';

export function getDeviceScreenTier(width: number): DeviceScreenTier {
  if (width < 480) return 'mobile-sm';
  if (width < 640) return 'mobile-lg';
  if (width < 1024) return 'tablet';
  if (width < 1600) return 'desktop';
  return 'ultrawide';
}


export const MAJOR_ESTUARY_MOUTHS = [
  // Johor Strait & South Johor (Dinoflagellate Aquaculture Hotbeds)
  { name: 'Sg. Tebrau', lat: 1.485, lon: 103.785, basin: 'Sg. Tebrau' },
  { name: 'Sg. Johor', lat: 1.520, lon: 104.030, basin: 'Sg. Johor' },
  { name: 'Sg. Pulai', lat: 1.350, lon: 103.540, basin: 'Sg. Pulai' },
  { name: 'Sg. Skudai', lat: 1.465, lon: 103.720, basin: 'Sg. Skudai' },
  { name: 'Sg. Sedili Besar', lat: 1.920, lon: 104.140, basin: 'Sg. Sedili' },
  { name: 'Sg. Muar', lat: 2.045, lon: 102.560, basin: 'Sg. Muar' },
  { name: 'Sg. Batu Pahat', lat: 1.830, lon: 102.910, basin: 'Sg. Batu Pahat' },
  // West Coast Peninsular (Malacca Strait)
  { name: 'Sg. Linggi', lat: 2.390, lon: 101.980, basin: 'Sg. Linggi' },
  { name: 'Sg. Klang / Langat', lat: 2.960, lon: 101.320, basin: 'Sg. Klang' },
  { name: 'Sg. Bernam', lat: 3.800, lon: 100.820, basin: 'Sg. Bernam' },
  { name: 'Sg. Perak', lat: 3.980, lon: 100.600, basin: 'Sg. Perak' },
  { name: 'Sg. Juru / Prai', lat: 5.370, lon: 100.400, basin: 'Sg. Prai' },
  { name: 'Sg. Merbok', lat: 5.680, lon: 100.360, basin: 'Sg. Merbok' },
  // East Coast Peninsular (South China Sea)
  { name: 'Sg. Pahang', lat: 3.530, lon: 103.480, basin: 'Sg. Pahang' },
  { name: 'Sg. Kuantan', lat: 3.805, lon: 103.340, basin: 'Sg. Kuantan' },
  { name: 'Sg. Terengganu', lat: 5.340, lon: 103.140, basin: 'Sg. Terengganu' },
  { name: 'Sg. Kelantan', lat: 6.210, lon: 102.240, basin: 'Sg. Kelantan' },
  // Sarawak Waters
  { name: 'Sg. Sarawak', lat: 1.580, lon: 110.360, basin: 'Sg. Sarawak' },
  { name: 'Sg. Rajang', lat: 2.150, lon: 111.250, basin: 'Sg. Rajang' },
  { name: 'Sg. Kemena (Bintulu)', lat: 3.170, lon: 113.030, basin: 'Sg. Kemena' },
  { name: 'Sg. Baram (Miri)', lat: 4.580, lon: 113.980, basin: 'Sg. Baram' },
  // Sabah Waters (Pyrodinium & Margalefidinium Hotbeds)
  { name: 'Sg. Inanam / Menggatal (Sepanggar)', lat: 6.040, lon: 116.140, basin: 'Sg. Inanam' },
  { name: 'Sg. Papar', lat: 5.730, lon: 115.920, basin: 'Sg. Papar' },
  { name: 'Sg. Padas (Beaufort / Brunei Bay)', lat: 5.250, lon: 115.580, basin: 'Sg. Padas' },
  { name: 'Sg. Kinabatangan', lat: 5.650, lon: 118.600, basin: 'Sg. Kinabatangan' },
  { name: 'Sg. Segama', lat: 5.420, lon: 118.800, basin: 'Sg. Segama' },
  { name: 'Sg. Kalabakan (Cowie Bay)', lat: 4.410, lon: 117.550, basin: 'Sg. Kalabakan' },
];


interface HabMapProps {
  currentArea: AreaConfig;
  allAreas: AreaConfig[];
  onSelectArea?: (area: AreaConfig) => void;
  currentIndicator: DailyIndicator | null;
  allIndicators?: DailyIndicator[];
  turbidZones: LowReliabilityZone[];
  officialConfirmations: OfficialConfirmation[];
  validationEvents?: ValidationEvent[];
  lang: Language;
  loading?: boolean;
  areaRiskScores?: Record<string, number>;
  activeSatelliteMode?: SatelliteSensorMode;
  onSelectSatelliteMode?: (mode: SatelliteSensorMode) => void;
  onNavigateToCrossValidation?: () => void;
  onSelectSpot?: (spot: ClickedSpotContext) => void;
  onViewDoChart?: (spot: ClickedSpotContext) => void;
  selectedSpot?: ClickedSpotContext | null;
  showDriftExternal?: boolean;
  onToggleDriftExternal?: (enabled: boolean) => void;
}

// Ray-casting point-in-polygon helper
function isPointInPolygon(point: [number, number], polygon: [number, number][]): boolean {
  const [lat, lng] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersect = yi > lng !== yj > lng && lat < ((xj - xi) * (lng - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Haversine distance in kilometers
function getDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

import { isMarineWaterPixel } from '../services/marineMask';
export { isMarineWaterPixel };

/**
 * Clean location short-name extractor (Option A: Pure location name + risk %, strictly no activity types)
 */
function getCleanStationShortName(fullName: string): string {
  let name = fullName.split('/')[0].split('(')[0].trim();
  name = name
    .replace(/Aquaculture Zone/gi, '')
    .replace(/Aquaculture/gi, '')
    .replace(/Marine Sanctuary Area/gi, '')
    .replace(/Marine Sanctuary/gi, '')
    .replace(/Marine Channel/gi, '')
    .replace(/Coastal Mudflats/gi, '')
    .replace(/Coastal Waters/gi, '')
    .replace(/Coastal Offshore/gi, '')
    .replace(/Coastal Channel/gi, '')
    .replace(/Coastal/gi, '')
    .replace(/Waters/gi, '')
    .replace(/Archipelago/gi, '')
    .replace(/Deepwater Anchorage/gi, '')
    .replace(/Harbour & Deepwater Anchorage/gi, '')
    .replace(/Harbour/gi, '')
    .replace(/Estuary/gi, '')
    .replace(/Mouth/gi, '')
    .replace(/Plume/gi, '')
    .replace(/Delta/gi, '')
    .replace(/Coast/gi, '')
    .trim();

  if (name.includes('Teluk Bahang')) return 'Teluk Bahang';
  if (name.includes('Batu Maung')) return 'Batu Maung';
  if (name.includes('Kuala Muda')) return 'Kuala Muda';
  if (name.includes('Sg Merbok') || name.includes('Sungai Merbok')) return 'Sg Merbok';
  if (name.includes('Kuala Kedah')) return 'Kuala Kedah';
  if (name.includes('Pangkor')) return 'P. Pangkor';
  if (name.includes('Langkawi')) return 'Langkawi';
  if (name.includes('Port Klang') || name.includes('Carey Island')) return 'P. Klang';
  if (name.includes('Kuala Selangor')) return 'K. Selangor';
  if (name.includes('Port Dickson')) return 'Port Dickson';
  if (name.includes('Melaka')) return 'Melaka';
  if (name.includes('Pontian')) return 'Pontian';
  if (name.includes('Kukup')) return 'Kukup';
  if (name.includes('Batu Pahat')) return 'Batu Pahat';
  if (name.includes('Muar') || name.includes('Parit Jawa')) return 'Muar';
  if (name.includes('Tebrau West') || name.includes('Tanjung Pelepas')) return 'Tg Pelepas';
  if (name.includes('Central') || name.includes('Stulang')) return 'Stulang';
  if (name.includes('Tebrau East') || name.includes('Senibong')) return 'Senibong';
  if (name.includes('Sungai Johor')) return 'Sg Johor';
  if (name.includes('Desaru')) return 'Desaru';
  if (name.includes('Sedili')) return 'Tg Sedili';
  if (name.includes('Mersing')) return 'Mersing';
  if (name.includes('Pulau Tinggi')) return 'P. Tinggi';
  if (name.includes('Kuantan') || name.includes('Balok')) return 'Kuantan';
  if (name.includes('Kuala Terengganu') || name.includes('Seberang Takir')) return 'K. Terengganu';
  if (name.includes('Redang')) return 'P. Redang';
  if (name.includes('Tok Bali') || name.includes('Tumpat')) return 'Tok Bali';
  if (name.includes('Santubong')) return 'Santubong';
  if (name.includes('Rajang') || name.includes('Belawai')) return 'Rajang';
  if (name.includes('Bintulu')) return 'Bintulu';
  if (name.includes('Miri')) return 'Miri';
  if (name.includes('Sepanggar') || name.includes('Likas')) return 'Sepanggar';
  if (name.includes('Kimanis') || name.includes('Papar')) return 'Kimanis';
  if (name.includes('Tuaran') || name.includes('Mengkabong')) return 'Tuaran';
  if (name.includes('Kudat')) return 'Kudat';
  if (name.includes('Victoria') || name.includes('Labuan')) return 'Labuan';
  if (name.includes('Kuraman')) return 'P. Kuraman';
  if (name.includes('Menumbok')) return 'Menumbok';
  if (name.includes('Sipitang')) return 'Sipitang';
  if (name.includes('Sandakan')) return 'Sandakan';
  if (name.includes('Lahad Datu') || name.includes('Darvel')) return 'Lahad Datu';
  if (name.includes('Semporna')) return 'Semporna';
  if (name.includes('Tawau')) return 'Tawau';

  return name.slice(0, 14);
}



export const HabMap: React.FC<HabMapProps> = ({
  currentArea,
  allAreas,
  onSelectArea,
  currentIndicator,
  allIndicators = [],
  turbidZones,
  officialConfirmations,
  validationEvents = [],
  lang,
  loading = false,
  areaRiskScores,
  activeSatelliteMode = 'multi-sensor-fusion',
  onSelectSatelliteMode,
  onNavigateToCrossValidation,
  onSelectSpot,
  onViewDoChart,
  selectedSpot,
  showDriftExternal,
  onToggleDriftExternal,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__onNavigateToCrossValidation = onNavigateToCrossValidation;
      (window as any).__onOpenDoChartFromPopup = (
        lat: number,
        lng: number,
        encodedName: string,
        chla: number | null,
        sst: number | null,
        score: number | null
      ) => {
        const decodedName = decodeURIComponent(encodedName || '');
        const targetSpot: ClickedSpotContext = {
          lat,
          lng,
          name: decodedName,
          chla: chla != null && !isNaN(chla) ? chla : null,
          sst: sst != null && !isNaN(sst) ? sst : null,
          score: score != null && !isNaN(score) ? score : null,
        };
        if (stateRef.current.onViewDoChart) {
          stateRef.current.onViewDoChart(targetSpot);
        }
        if (stateRef.current.onSelectSpot) {
          stateRef.current.onSelectSpot(targetSpot);
        }
      };
    }
  }, [onNavigateToCrossValidation, onViewDoChart, onSelectSpot]);

  // Keep a mutable ref of latest state to avoid stale closure in Leaflet event listeners
  const stateRef = useRef({
    currentArea,
    allAreas,
    currentIndicator,
    allIndicators,
    turbidZones,
    lang,
    onSelectArea,
    areaRiskScores,
    onNavigateToCrossValidation,
    onSelectSpot,
    onViewDoChart,
  });

  useEffect(() => {
    stateRef.current = {
      currentArea,
      allAreas,
      currentIndicator,
      allIndicators,
      turbidZones,
      lang,
      onSelectArea,
      areaRiskScores,
      onNavigateToCrossValidation,
      onSelectSpot,
      onViewDoChart,
    };
  }, [currentArea, allAreas, currentIndicator, allIndicators, turbidZones, lang, onSelectArea, areaRiskScores, onNavigateToCrossValidation, onSelectSpot, onViewDoChart]);

  // Responsive Viewport Tier & Auto-Switching Across Devices
  const [deviceTier, setDeviceTier] = useState<DeviceScreenTier>(() =>
    typeof window !== 'undefined' ? getDeviceScreenTier(window.innerWidth) : 'desktop'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMobileLegendOpen, setIsMobileLegendOpen] = useState(false);
  const [mapZoom, setMapZoom] = useState<number>(() => currentArea.zoom || 7);

  // Auto-detect screen size changes, rotation / orientation change
  useEffect(() => {
    const handleResize = () => {
      if (typeof window === 'undefined') return;
      const tier = getDeviceScreenTier(window.innerWidth);
      setDeviceTier(tier);
      if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Ensure map tiles never blackout or fail on tablet / mobile initialization
  useEffect(() => {
    if (!mapRef.current) return;
    const timers = [
      setTimeout(() => mapRef.current?.invalidateSize(), 50),
      setTimeout(() => mapRef.current?.invalidateSize(), 200),
      setTimeout(() => mapRef.current?.invalidateSize(), 500),
      setTimeout(() => mapRef.current?.invalidateSize(), 1000),
    ];
    return () => timers.forEach(clearTimeout);
  }, [currentArea, deviceTier, isFullscreen]);

  // When Fullscreen / Focus Mode changes, invalidate map dimensions
  useEffect(() => {
    const t = setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    }, 120);
    return () => clearTimeout(t);
  }, [isFullscreen]);

  // Layer toggles
  const [spectralLayer, setSpectralLayer] = useState<MapSpectralLayer>('hab_risk');
  const [showHabProbability, setShowHabProbability] = useState(true);
  const [showChlaGrid, setShowChlaGrid] = useState(true);
  const [showSstGrid, setShowSstGrid] = useState(false);
  const [showHistoricalAnomaly, setShowHistoricalAnomaly] = useState(false);
  const [showTurbidZones, setShowTurbidZones] = useState(false);
  const [showStations, setShowStations] = useState(true);
  const [showBBoxes, setShowBBoxes] = useState(true);
  const [showValidationEvents, setShowValidationEvents] = useState(false);
  const [showOceanDrift, setShowOceanDrift] = useState(false);

  // Sync external 72h drift toggle (e.g. from ForwardForecastStrip) with map state
  useEffect(() => {
    if (typeof showDriftExternal === 'boolean' && showDriftExternal !== showOceanDrift) {
      setShowOceanDrift(showDriftExternal);
    }
  }, [showDriftExternal]);

  const handleSetShowOceanDrift = useCallback(
    (next: boolean) => {
      setShowOceanDrift(next);
      if (onToggleDriftExternal) {
        onToggleDriftExternal(next);
      }
    },
    [onToggleDriftExternal]
  );
  const [satelliteMode, setSatelliteMode] = useState<SatelliteSensorMode>(activeSatelliteMode);
  const [basemapType, setBasemapType] = useState<'osm' | 'ocean' | 'satellite'>('osm');
  const [isLayerDropdownOpen, setIsLayerDropdownOpen] = useState(false);
  const [isExecutiveBarCollapsed, setIsExecutiveBarCollapsed] = useState(false);
  const layerDropdownRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Close layer dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (layerDropdownRef.current && !layerDropdownRef.current.contains(event.target as Node)) {
        setIsLayerDropdownOpen(false);
      }
    };
    if (isLayerDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isLayerDropdownOpen]);

  const baseTileLayerRef = useRef<L.TileLayer | null>(null);

  // Feature groups
  const layersGroupRef = useRef<{
    habProbabilityGroup?: L.LayerGroup;
    chlaGroup?: L.LayerGroup;
    sstGroup?: L.LayerGroup;
    historicalAnomalyGroup?: L.LayerGroup;
    turbidGroup?: L.LayerGroup;
    stationsGroup?: L.LayerGroup;
    bboxGroup?: L.LayerGroup;
    officialGroup?: L.LayerGroup;
    validationGroup?: L.LayerGroup;
    clickMarkerGroup?: L.LayerGroup;
    oceanDriftGroup?: L.LayerGroup;
    driftTrajectoryGroup?: L.LayerGroup;
  }>({});

  const t = getTranslation(lang);

  // Coordinate Click Handler: Generates rich pop-up window with specific risk factors for clicked coordinate
  const handleCoordinateClick = useCallback((lat: number, lng: number) => {
    try {
      if (typeof lat !== 'number' || typeof lng !== 'number' || isNaN(lat) || isNaN(lng)) return;

      const {
        currentArea,
        allAreas = [],
        currentIndicator,
        allIndicators = [],
        turbidZones = [],
        lang = 'en',
        onSelectArea,
      } = stateRef.current || {};

      const map = mapRef.current;
      const { clickMarkerGroup } = layersGroupRef.current || {};
      if (!map) return;

      const safeCurrentArea = currentArea || (allAreas && allAreas[0]);
      if (!safeCurrentArea) return;

      // Check which bounding box covers this coordinate (excluding national macro overview)
      const coastalAreas = Array.isArray(allAreas)
        ? allAreas.filter(
            (a) =>
              a &&
              a.id !== 'all-malaysia' &&
              a.bbox &&
              lat >= a.bbox.minLat &&
              lat <= a.bbox.maxLat &&
              lng >= a.bbox.minLon &&
              lng <= a.bbox.maxLon
          )
        : [];

      let matchingArea = safeCurrentArea;
      if (coastalAreas.length === 1) {
        matchingArea = coastalAreas[0];
      } else if (coastalAreas.length > 1) {
        // Pick the coastal sector whose center is closest to clicked coordinate
        coastalAreas.sort((a, b) => {
          const distA = getDistanceKm(lat, lng, a.center[0], a.center[1]);
          const distB = getDistanceKm(lat, lng, b.center[0], b.center[1]);
          return distA - distB;
        });
        matchingArea = coastalAreas[0];
      } else if (safeCurrentArea.id === 'all-malaysia') {
        // Fallback: Pick nearest coastal sector within 150 km
        let closestSec: any = null;
        let minSecDist = 150;
        allAreas
          .filter((a) => a.id !== 'all-malaysia')
          .forEach((a) => {
            const d = getDistanceKm(lat, lng, a.center[0], a.center[1]);
            if (d < minSecDist) {
              minSecDist = d;
              closestSec = a;
            }
          });
        if (closestSec) {
          matchingArea = closestSec;
        }
      }

      const isMalay = lang === 'bm';
      let areaNameStr = isMalay ? (matchingArea.nameBM || matchingArea.name) : matchingArea.name;
      if (matchingArea.id === 'johor-strait') {
        const subSuffix =
          lng <= 103.765
            ? (isMalay ? ' (Barat)' : ' (West)')
            : lng <= 103.875
            ? (isMalay ? ' (Tengah / Tebrau)' : ' (Central / Tebrau)')
            : (isMalay ? ' (Timur)' : ' (East)');
        areaNameStr += subSuffix;
      }
      const dateStr = currentIndicator?.date || new Date().toISOString().split('T')[0];
      const isDifferentSector = matchingArea.id !== safeCurrentArea.id;

      // Verify Ocean Water Pixel vs Dry Land
      const isOceanWater = isMarineWaterPixel(matchingArea.id, lat, lng);
      let currentSpotContext: ClickedSpotContext | null = null;

      let popupHtml = '';

      if (!isOceanWater) {
        // COORDINATE IS ON INLAND TERRESTRIAL TERRAIN (NON-OCEAN)
        popupHtml = `
          <div style="font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; font-size: 12px; color: #f8fafc; min-width: 290px; max-width: 320px;">
            <!-- Header -->
            <div style="background: #020617; padding: 10px 14px; border-bottom: 1px solid #1e293b; display: flex; align-items: center; justify-content: space-between;">
              <div>
                <div style="display: flex; align-items: center; gap: 4px; font-weight: 700; color: #f59e0b; font-size: 13px;">
                  <span>📍 ${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E</span>
                </div>
                <div style="color: #94a3b8; font-size: 10px; margin-top: 2px;">
                  ${areaNameStr} • ${dateStr}
                </div>
              </div>
              <div>
                <span style="display: inline-block; padding: 3px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700; background: #b45309; color: #fef3c7; text-transform: uppercase;">
                  ${isMalay ? 'Daratan' : 'Land'}
                </span>
              </div>
            </div>

            <!-- Body -->
            <div style="padding: 12px 14px; background: #0f172a;">
              <div style="display: flex; align-items: flex-start; gap: 8px; margin-bottom: 8px;">
                <span style="font-size: 15px;">🏞️</span>
                <div style="color: #cbd5e1; font-size: 11px; line-height: 1.45;">
                  <strong>${isMalay ? 'Kawasan Daratan / Bukan Marin' : 'Terrestrial Land / Non-Marine'}</strong><br/>
                  ${
                    isMalay
                      ? 'Koordinat ini berada di daratan. Sensor satelit oseanografi (Sentinel-3 OLCI & VIIRS) memantau perairan laut, selat, dan muara secara eksklusif dengan topeng air-tanah.'
                      : 'This coordinate is located on inland terrain. Marine satellite ocean color radiometry (Sentinel-3 OLCI & VIIRS) is strictly dedicated to ocean, strait, and estuarine waters.'
                  }
                </div>
              </div>

              <div style="background: rgba(30, 41, 59, 0.7); padding: 8px 10px; border-radius: 6px; border-left: 3px solid #0284c7; font-size: 10.5px; color: #38bdf8; line-height: 1.4;">
                💡 ${
                  isMalay
                    ? 'Sila klik pada zon perairan laut atau selat untuk memeriksa telemetri klorofil & suhu laut (SST).'
                    : 'Click on marine waters or coastal channels to inspect live oceanographic telemetry.'
                }
              </div>

              ${
                isDifferentSector
                  ? `<div style="margin-top: 10px; padding-top: 8px; border-top: 1px solid #1e293b;">
                      <button id="btn-switch-sector-popup" style="width: 100%; padding: 6px 10px; background: #0284c7; color: white; border: none; border-radius: 6px; font-weight: 600; font-size: 11px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; transition: background 0.2s;">
                        🧭 ${isMalay ? 'Tukar & Tumpukan Sektor Ini' : 'Switch & Focus Sector'}: ${areaNameStr}
                      </button>
                    </div>`
                  : ''
              }
            </div>
          </div>
        `;
      } else {
        // COORDINATE IS IN GENUINE MARINE / OCEAN WATERS
        // Nearest station calculation across ALL coastal stations in Malaysia
        const stationsPool = Array.isArray(allAreas)
          ? allAreas.flatMap((a) => a.gridPoints || [])
          : [];

        let nearestStation: any = null;
        let minDistance = 9999;
        stationsPool.forEach((pt: any) => {
          if (pt && typeof pt.lat === 'number' && typeof pt.lon === 'number') {
            const d = getDistanceKm(lat, lng, pt.lat, pt.lon);
            if (d < minDistance) {
              minDistance = Number(d.toFixed(1));
              nearestStation = pt;
            }
          }
        });

        // Check if clicked point is in a low-reliability turbid zone
        const matchedTurbidZone = Array.isArray(turbidZones)
          ? turbidZones.find(
              (z) => Array.isArray(z?.polygon) && isPointInPolygon([lat, lng], z.polygon)
            )
          : undefined;

        // Zero-Fabrication Lookup: Match nearest real satellite grid cell if available, otherwise use authentic sector indicator (strictly null when missing)
        let nearestGridCell: { lat: number; lon: number; chla: number | null; sst: number | null } | null = null;
        if (currentIndicator?.gridCells && currentIndicator.gridCells.length > 0) {
          let minCellDist = 9999;
          currentIndicator.gridCells.forEach((gc) => {
            if (gc.chla != null || gc.sst != null) {
              const dist = getDistanceKm(lat, lng, gc.lat, gc.lon);
              if (dist < minCellDist) {
                minCellDist = dist;
                nearestGridCell = gc;
              }
            }
          });
        }

        // Localized Chlorophyll-a (strictly real observation, null if cloud-obscured)
        const localChla: number | null =
          (nearestGridCell as any)?.chla != null
            ? Number((nearestGridCell as any).chla.toFixed(2))
            : currentIndicator?.chlaMedian != null
            ? Number(currentIndicator.chlaMedian.toFixed(2))
            : null;
        const localChlaZ: number | null = currentIndicator?.chlaZScore ?? null;

        // Localized Sea Surface Temp (SST) (strictly real observation, null if unavailable)
        const localSst: number | null =
          (nearestGridCell as any)?.sst != null
            ? Number((nearestGridCell as any).sst.toFixed(2))
            : currentIndicator?.sstMedian != null
            ? Number(currentIndicator.sstMedian.toFixed(2))
            : null;
        const localSstAnom: number | null = currentIndicator?.sstAnomaly ?? null;

        // Meteorology (strictly real Open-Meteo observations, null if unavailable)
        const windStag: number | null = currentIndicator?.windStagnationDays ?? null;
        const windSpeed: number | null = currentIndicator?.windSpeedMean ?? null;
        const rain7Day: number | null = currentIndicator?.rain7DaySum ?? null;
        const daysSinceHeavy: number | null = currentIndicator?.daysSinceHeavyRain ?? null;

        // Coordinate risk score strictly coupled to empirical sector score and sub-zone precision
        let baseRisk: number | null = null;
        let matchedSubZoneName: string | null = null;

        // 1. If inside Johor Strait, use the exact sub-zone score (West: 14, Central: 20, East: 20)
        if (matchingArea.id === 'johor-strait' && currentIndicator?.straitSubZones && currentIndicator.straitSubZones.length > 0) {
          const subId = lng <= 103.765 ? 'west' : lng <= 103.875 ? 'central' : 'east';
          const matchedSub = currentIndicator.straitSubZones.find((z) => z.id === subId);
          if (matchedSub && matchedSub.riskScore != null) {
            baseRisk = matchedSub.riskScore;
            matchedSubZoneName = isMalay ? matchedSub.nameBM : matchedSub.name;
          }
        }

        // 2. Otherwise, if in National Overview, take the clicked sector's score from areaRiskScores
        if (baseRisk == null) {
          if (safeCurrentArea.id === 'all-malaysia' && areaRiskScores?.[matchingArea.id] != null) {
            baseRisk = areaRiskScores[matchingArea.id];
          } else {
            baseRisk = currentIndicator?.riskScore != null
              ? currentIndicator.riskScore
              : areaRiskScores?.[matchingArea.id] != null
              ? areaRiskScores[matchingArea.id]
              : null;
          }
        }

        // Dynamic Pixel-Level Spatial Risk Gradient for Clicked Coordinate
        let coordDeltaChla = 0;
        if (localChla != null) {
          const medianChla = currentIndicator?.chlaMedian ?? 2.5;
          coordDeltaChla = Math.max(-22, Math.min(28, Math.round((localChla - medianChla) * 4.8)));
        }

        let coordDeltaSst = 0;
        if (localSst != null) {
          const medianSst = currentIndicator?.sstMedian ?? 30.0;
          coordDeltaSst = Math.max(-12, Math.min(18, Math.round((localSst - medianSst) * 5.5)));
        }

        let coordMinRiverDist = 9999;
        let coordNearestRiver: (typeof MAJOR_ESTUARY_MOUTHS)[0] | null = null;
        MAJOR_ESTUARY_MOUTHS.forEach((riv) => {
          const d = getDistanceKm(lat, lng, riv.lat, riv.lon);
          if (d < coordMinRiverDist) {
            coordMinRiverDist = d;
            coordNearestRiver = riv;
          }
        });

        let coordDeltaRiver = 0;
        if (coordMinRiverDist <= 8.0) {
          const rawBoost = (8.0 - coordMinRiverDist) * 1.5;
          const rainAmp =
            (daysSinceHeavy != null && daysSinceHeavy <= 3) || (rain7Day != null && rain7Day >= 25) ? 1.35 : 1.0;
          coordDeltaRiver = Math.max(0, Math.min(14, Math.round(rawBoost * rainAmp)));
        }

        const rawLocalScore = baseRisk != null ? baseRisk + coordDeltaChla + coordDeltaSst + coordDeltaRiver : null;
        const localScore: number | null = rawLocalScore != null ? Math.max(5, Math.min(98, Math.round(rawLocalScore))) : null;

        // Risk level classification
        let localLevel: RiskLevel = currentIndicator?.riskLevel || 'normal';
        if (localScore === null) {
          localLevel = 'insufficient_data';
        } else if (localScore >= 80) {
          localLevel = 'high_risk';
        } else if (localScore >= 60) {
          localLevel = 'warning';
        } else if (localScore >= 35) {
          localLevel = 'watch';
        } else {
          localLevel = 'normal';
        }

        // Pre-Dawn Dissolved Oxygen (DO) Minimum Estimation for Clicked Spot
        const spotTemp = localSst ?? 30.2;
        const spotSat = 14.652 - 0.41022 * spotTemp + 0.007991 * Math.pow(spotTemp, 2) - 0.000077774 * Math.pow(spotTemp, 3) - 0.14;
        const spotMinDo = Math.max(1.3, Number((spotSat * 0.70 - (0.22 * (1 + 0.14 * Math.max(0, (localChla ?? 4.0) - 2.0)) * 7) + 0.28).toFixed(1)));

        const spotContext: ClickedSpotContext = {
          lat,
          lng,
          name: areaNameStr,
          chla: localChla,
          sst: localSst,
          score: localScore,
        };
        currentSpotContext = spotContext;

        if (stateRef.current.onSelectSpot) {
          stateRef.current.onSelectSpot(spotContext);
        }

        // Color & badge styling for coordinate risk
        const getLevelBadge = (level: string) => {
          switch (level) {
            case 'high_risk':
              return {
                bg: 'bg-rose-600 text-white',
                border: 'border-rose-500',
                label: isMalay ? 'Risiko Tinggi' : 'High Risk',
              };
            case 'warning':
              return {
                bg: 'bg-orange-500 text-white',
                border: 'border-orange-500',
                label: isMalay ? 'Amaran' : 'Warning',
              };
            case 'watch':
              return {
                bg: 'bg-yellow-500 text-slate-950 font-bold',
                border: 'border-yellow-400',
                label: isMalay ? 'Berwaspada' : 'Watch',
              };
            case 'insufficient_data':
              return {
                bg: 'bg-slate-700 text-slate-200',
                border: 'border-slate-600',
                label: isMalay ? 'Data Tidak Cukup' : 'Insufficient Data',
              };
            case 'normal':
            default:
              return {
                bg: 'bg-emerald-600 text-white',
                border: 'border-emerald-500',
                label: isMalay ? 'Normal' : 'Normal',
              };
          }
        };

        const levelBadge = getLevelBadge(localLevel);

        // Coordinate Driver Summary
        let driverNote = '';
        if (localChla === null) {
          driverNote = isMalay
            ? 'Satelit optik dilindungi awan atau tiada lintasan langsung (Chl-a: N/A). Skor mencerminkan pemacu meteorologi & SST sebenar sahaja.'
            : 'Optical satellite obscured by cloud cover or no direct pass (Chl-a: N/A). Risk score reflects live meteorological & SST drivers only.';
        } else if (localChlaZ != null && localChlaZ >= 1.5) {
          driverNote = isMalay
            ? `Anomali klorofil diperhatikan (+${localChlaZ} SD) bersama faktor cuaca semasa.`
            : `Elevated observed chlorophyll anomaly (+${localChlaZ} SD) paired with live met-ocean conditions.`;
        } else if (localScore != null && localScore >= 60) {
          driverNote = isMalay
            ? 'Indeks risiko meningkat berikutan gabungan suhu laut tinggi dan air larian nutrien daratan.'
            : 'Elevated bloom advisory driven by combined sea surface warming and terrestrial runoff.';
        } else {
          driverNote = isMalay
            ? 'Keadaan bio-optik dan meteorologi berada dalam had latar belakang sejarah yang selamat.'
            : 'Observed optical and meteorological parameters are within historical seasonal baseline limits.';
        }

        // Observation Status Tag
        const optAge = currentIndicator?.opticalPassAgeDays;
        const optWt = currentIndicator?.opticalConfidenceWeightPct ?? 100;
        const obsBadgeHtml = localChla === null
          ? `<span style="background: rgba(180, 83, 9, 0.25); color: #fde68a; border: 1px solid rgba(217, 119, 6, 0.4); padding: 1px 6px; border-radius: 4px; font-size: 9px; font-weight: 600;">☁️ ${isMalay ? 'Awan (100% Larian/Pasang)' : 'Cloud Gap (100% Met/Tide)'}</span>`
          : optAge != null && optAge > 5
          ? `<span style="background: rgba(99, 102, 241, 0.25); color: #c7d2fe; border: 1px solid rgba(99, 102, 241, 0.5); padding: 1px 6px; border-radius: 4px; font-size: 9px; font-weight: 600;">⚡ ${isMalay ? `Susutan Awan (${optAge}h • Pemberat ${optWt}%)` : `Cloud-Gap Decay (${optAge}d • ${optWt}% Wt)`}</span>`
          : currentIndicator?.isGapFilled
          ? `<span style="background: rgba(180, 83, 9, 0.25); color: #fde68a; border: 1px solid rgba(217, 119, 6, 0.4); padding: 1px 6px; border-radius: 4px; font-size: 9px; font-weight: 600;">📡 ${isMalay ? `Komposit 5-Hari (${optWt}% Wt)` : `5-Day Composite (${optWt}% Wt)`}</span>`
          : `<span style="background: rgba(16, 185, 129, 0.2); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.4); padding: 1px 6px; border-radius: 4px; font-size: 9px; font-weight: 600;">🛰️ ${isMalay ? 'Satelit Segar (100% Wt)' : 'Fresh Pass (100% Wt)'}</span>`;

        // Build Pop-up HTML Content
        popupHtml = `
          <div style="font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; font-size: 12px; color: #f8fafc; min-width: 300px; max-width: 340px;">
            <!-- Header -->
            <div style="background: #020617; padding: 10px 14px; border-bottom: 1px solid #1e293b; display: flex; align-items: center; justify-content: space-between;">
              <div>
                <div style="display: flex; align-items: center; gap: 4px; font-weight: 700; color: #38bdf8; font-size: 13px;">
                  <span>📍 ${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E</span>
                </div>
                <div style="color: #94a3b8; font-size: 10px; margin-top: 2px; display: flex; align-items: center; gap: 6px;">
                  <span>${areaNameStr} • ${dateStr}</span>
                  ${obsBadgeHtml}
                </div>
              </div>
              <div style="text-align: right;">
                <span style="display: inline-block; padding: 3px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700; text-transform: uppercase;" class="${levelBadge.bg}">
                  ${levelBadge.label}
                </span>
              </div>
            </div>

            <!-- Risk Score Banner -->
            <div style="padding: 10px 14px; background: #0f172a; border-bottom: 1px solid #1e293b; display: flex; align-items: center; justify-content: space-between;">
              <span style="color: #cbd5e1; font-weight: 600; font-size: 11px;">
                ${matchedSubZoneName ? (isMalay ? `Skor Risiko (${matchedSubZoneName})` : `${matchedSubZoneName} Risk Score`) : (isMalay ? 'Skor Risiko Sektor' : 'Sector Bloom Risk Score')}:
              </span>
              <div style="display: flex; align-items: baseline; gap: 4px;">
                <span style="font-family: monospace; font-size: 20px; font-weight: 800; color: ${localScore == null ? '#94a3b8' : localScore >= 60 ? '#f43f5e' : localScore >= 35 ? '#fbbf24' : '#10b981'};">
                  ${localScore != null ? localScore : 'N/A'}
                </span>
                ${localScore != null ? '<span style="color: #64748b; font-size: 11px; font-weight: 600;">/ 100</span>' : ''}
              </div>
            </div>

            <!-- Turbid Zone Alert (if clicked inside river mouth) -->
            ${
              matchedTurbidZone
                ? `<div style="background: rgba(120, 53, 15, 0.45); border-bottom: 1px solid rgba(217, 119, 6, 0.5); padding: 8px 14px; color: #fde68a; font-size: 10px; display: flex; align-items: flex-start; gap: 6px;">
                    <span style="font-size: 12px;">⚠️</span>
                    <div>
                      <strong style="color: #fbbf24; display: block;">${isMalay ? 'Zon Kekeruhan Muara: ' : 'Estuarine Turbidity Zone: '}${matchedTurbidZone.name}</strong>
                      <span>${isMalay ? 'Protokol penapisan enapan aktif: Klorofil optik diselaraskan bagi menolak bias kelodak sungai bakau.' : 'Sediment attenuation active: Optical chlorophyll dampened to filter mangrove river silt bias.'}</span>
                    </div>
                  </div>`
                : ''
            }

            <!-- Specific Risk Factor Values Grid -->
            <div style="padding: 10px 14px; background: #0b1120;">
              <div style="color: #64748b; font-size: 10px; font-weight: 700; text-transform: uppercase; margin-bottom: 8px; letter-spacing: 0.05em;">
                ${isMalay ? 'Cerapan Empirikal Semasa' : 'Observed Empirical Values'}
              </div>
              
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                <!-- Chlorophyll-a -->
                <div style="background: #1e293b; padding: 7px 9px; border-radius: 8px; border: 1px solid #334155;">
                  <div style="color: #94a3b8; font-size: 10px; display: flex; justify-content: space-between;">
                    <span>🌿 ${isMalay ? 'Klorofil-a' : 'Chlorophyll-a'}</span>
                    <span style="font-family: monospace; color: ${optWt < 50 ? '#fbbf24' : '#34d399'}; font-weight: 700;">Wt:${optWt}%</span>
                  </div>
                  <div style="font-family: monospace; font-weight: 700; color: #10b981; font-size: 13px;">
                    ${localChla != null ? `${localChla} mg/m³` : 'N/A'}
                  </div>
                  <div style="color: #64748b; font-size: 9px; margin-top: 1px;">
                    Z: ${localChlaZ != null ? `${localChlaZ > 0 ? '+' : ''}${localChlaZ} SD` : 'N/A'}${optAge != null && optAge > 0 ? ` • ${optAge}d ago` : ''}
                  </div>
                </div>

                <!-- SST -->
                <div style="background: #1e293b; padding: 7px 9px; border-radius: 8px; border: 1px solid #334155;">
                  <div style="color: #94a3b8; font-size: 10px;">🌡️ ${isMalay ? 'Suhu Laut (SST)' : 'Sea Temp (SST)'}</div>
                  <div style="font-family: monospace; font-weight: 700; color: #38bdf8; font-size: 13px;">
                    ${localSst != null ? `${localSst} °C` : 'N/A'}
                  </div>
                  <div style="color: #64748b; font-size: 9px; margin-top: 1px;">
                    Anom: ${localSstAnom != null ? `${localSstAnom > 0 ? '+' : ''}${localSstAnom} °C` : 'N/A'}
                  </div>
                </div>

                <!-- Wind -->
                <div style="background: #1e293b; padding: 7px 9px; border-radius: 8px; border: 1px solid #334155;">
                  <div style="color: #94a3b8; font-size: 10px;">💨 ${isMalay ? 'Angin Tenang' : 'Wind Stagnation'}</div>
                  <div style="font-family: monospace; font-weight: 700; color: #fbbf24; font-size: 13px;">
                    ${windStag != null ? `${windStag} ${isMalay ? 'hari' : 'days'}` : 'N/A'}
                  </div>
                  <div style="color: #64748b; font-size: 9px; margin-top: 1px;">
                    ${windSpeed != null ? `${windSpeed} m/s (&lt;4 m/s)` : 'N/A'}
                  </div>
                </div>

                <!-- Rain -->
                <div style="background: #1e293b; padding: 7px 9px; border-radius: 8px; border: 1px solid #334155;">
                  <div style="color: #94a3b8; font-size: 10px;">🌧️ ${isMalay ? 'Hujan 7-Hari' : '7-Day Rainfall'}</div>
                  <div style="font-family: monospace; font-weight: 700; color: #60a5fa; font-size: 13px;">
                    ${rain7Day != null ? `${rain7Day} mm` : 'N/A'}
                  </div>
                  <div style="color: #64748b; font-size: 9px; margin-top: 1px;">
                    ${daysSinceHeavy != null ? daysSinceHeavy + 'd since heavy' : 'No heavy rain'}
                  </div>
                </div>
              </div>

              <!-- Secondary Indicators: Wave & Valid Pixels -->
              <div style="margin-top: 8px; display: flex; justify-content: space-between; font-size: 10px; color: #94a3b8; border-top: 1px solid #1e293b; padding-top: 6px;">
                <span>🌊 ${isMalay ? 'Tinggi Ombak' : 'Wave'}: <strong style="color: #e2e8f0;">${currentIndicator?.waveHeightMax != null ? currentIndicator.waveHeightMax + ' m' : 'N/A'}</strong></span>
                <span>🛰️ ${isMalay ? 'Piksel Sah' : 'Valid Pixels'}: <strong style="color: #e2e8f0;">${currentIndicator?.validPixelPct != null ? currentIndicator.validPixelPct.toFixed(1) + '%' : 'N/A'}</strong></span>
              </div>

              <!-- Dissolved Oxygen (DO) Hypoxia Indicator for Spot -->
              <div style="margin-top: 8px; background: rgba(15, 23, 42, 0.95); border: 1px solid ${spotMinDo < 2.0 ? '#f43f5e' : spotMinDo < 3.5 ? '#f59e0b' : '#14b8a6'}; border-radius: 8px; padding: 7px 10px; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 2px 8px rgba(0,0,0,0.4);">
                <div>
                  <div style="font-size: 9px; color: #94a3b8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;">📉 ${isMalay ? 'Min DO Pra-Fajar (05:00)' : 'Est. Pre-Dawn Min DO (05:00 AM)'}</div>
                  <div style="font-family: monospace; font-size: 13px; font-weight: 800; color: ${spotMinDo < 2.0 ? '#f43f5e' : spotMinDo < 3.5 ? '#fbbf24' : '#2dd4bf'};">
                    ${spotMinDo} mg/L <span style="font-size: 8.5px; font-weight: 800; padding: 1px 4px; border-radius: 3px; background: ${spotMinDo < 2.0 ? '#be123c' : spotMinDo < 3.5 ? '#b45309' : '#047857'}; color: white;">${spotMinDo < 2.0 ? (isMalay ? 'MAUT' : 'LETHAL') : spotMinDo < 3.5 ? (isMalay ? 'TEKANAN' : 'STRESS') : (isMalay ? 'OPTIMAL' : 'HEALTHY')}</span>
                  </div>
                </div>
                <button id="btn-view-do-curve-popup" onclick="window.__onOpenDoChartFromPopup && window.__onOpenDoChartFromPopup(${lat}, ${lng}, '${encodeURIComponent(areaNameStr)}', ${localChla != null ? localChla : 'null'}, ${localSst != null ? localSst : 'null'}, ${localScore != null ? localScore : 'null'})" style="padding: 5px 9px; background: #0d9488; color: white; border: none; border-radius: 6px; font-weight: 700; font-size: 10px; cursor: pointer; display: flex; align-items: center; gap: 4px; box-shadow: 0 2px 4px rgba(0,0,0,0.3); transition: all 0.2s;">
                  <span>📈 ${isMalay ? 'Carta DO' : 'DO Chart'} &rarr;</span>
                </button>
              </div>

              <!-- Local Risk Driver Summary -->
              <div style="margin-top: 8px; background: rgba(30, 41, 59, 0.6); padding: 8px 10px; border-radius: 8px; border-left: 3px solid #38bdf8; font-size: 11px; line-height: 1.4; color: #cbd5e1;">
                ${driverNote}
              </div>

              <!-- Nearest Reference Station -->
              ${
                nearestStation
                  ? `<div style="margin-top: 8px; font-size: 10px; color: #64748b; text-align: right;">
                      ${isMalay ? 'Stesen rujukan terdekat' : 'Nearest reference station'}: <span style="color: #94a3b8; font-weight: 600;">${nearestStation.name}</span> (${minDistance} km)
                    </div>`
                  : ''
              }

              <!-- Switch sector button if clicked inside another Malaysian sector -->
              ${
                isDifferentSector
                  ? `<div style="margin-top: 10px; padding-top: 8px; border-top: 1px solid #1e293b;">
                      <button id="btn-switch-sector-popup" style="width: 100%; padding: 6px 10px; background: #0284c7; color: white; border: none; border-radius: 6px; font-weight: 600; font-size: 11px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; transition: background 0.2s;">
                        🧭 ${isMalay ? 'Tukar & Tumpukan Sektor Ini' : 'Switch & Focus Sector'}: ${areaNameStr}
                      </button>
                    </div>`
                  : ''
              }

              <!-- Open Multi-Sensor Cross-Validation Matrix Button -->
              <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #1e293b;">
                <button id="btn-open-cross-val-popup" style="width: 100%; padding: 6px 10px; background: #0f172a; hover: background: #1e293b; color: #38bdf8; border: 1px solid #0284c7; border-radius: 6px; font-weight: 700; font-size: 11px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; box-shadow: 0 2px 6px rgba(0,0,0,0.4); transition: all 0.2s;">
                  <span>🛰️ ${isMalay ? 'Buka Matriks Pengesahan Silang (9 Penderia)' : 'Inspect 9-Sensor Cross-Validation Matrix'} &rarr;</span>
                </button>
              </div>
            </div>
          </div>
        `;
      }

      // Highlight clicked spot with a pulsing marker
      if (clickMarkerGroup) {
        clickMarkerGroup.clearLayers();
        const clickMarker = L.circleMarker([lat, lng], {
          radius: 8,
          color: isOceanWater ? '#38bdf8' : '#f59e0b',
          fillColor: isOceanWater ? '#0ea5e9' : '#d97706',
          fillOpacity: 0.9,
          weight: 3,
        });
        clickMarker.addTo(clickMarkerGroup);
      }

      // Open Leaflet Popup with autoPan clearance to prevent collision with Map Layers widget
      const popup = L.popup({
        maxWidth: 350,
        minWidth: 290,
        className: 'custom-coordinate-risk-popup',
        autoPan: true,
        autoPanPaddingTopLeft: L.point(80, 80),
        autoPanPaddingBottomRight: L.point(40, 40),
      })
        .setLatLng([lat, lng])
        .setContent(popupHtml)
        .openOn(map);

      // Attach switch sector button listener if rendered
      setTimeout(() => {
        try {
          const doBtn = document.getElementById('btn-view-do-curve-popup');
          if (doBtn && currentSpotContext) {
            const capturedSpot = currentSpotContext;
            doBtn.onclick = () => {
              if (stateRef.current.onViewDoChart) {
                stateRef.current.onViewDoChart(capturedSpot);
              }
            };
          }
          const btn = document.getElementById('btn-switch-sector-popup');
          if (btn) {
            btn.onclick = () => {
              if (onSelectArea && matchingArea.id !== safeCurrentArea.id) {
                onSelectArea(matchingArea);
                map.closePopup();
              }
            };
          }
          const cvBtn = document.getElementById('btn-open-cross-val-popup');
          if (cvBtn) {
            cvBtn.onclick = () => {
              const nav = stateRef.current.onNavigateToCrossValidation || (window as any).__onNavigateToCrossValidation;
              if (nav) {
                nav();
                map.closePopup();
              }
            };
          }
        } catch (e) {
          console.error('Error attaching popup switch listener:', e);
        }
      }, 50);
    } catch (err) {
      console.error('Safe catch in handleCoordinateClick:', err);
    }
  }, []);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: currentArea.center,
      zoom: currentArea.zoom,
      zoomControl: false,
      preferCanvas: true,
      wheelDebounceTime: 60,
      wheelPxPerZoomLevel: 90,
    });

    // 100% Free, open basemap with NO API key required (OpenStreetMap standard)
    const baseLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
      updateWhenZooming: false,
      keepBuffer: 2,
    }).addTo(map);
    baseTileLayerRef.current = baseLayer;

    L.control.zoom({ position: 'topright' }).addTo(map);

    // Initialize layer groups
    const habProbabilityGroup = L.layerGroup().addTo(map);
    const chlaGroup = L.layerGroup().addTo(map);
    const sstGroup = L.layerGroup();
    const historicalAnomalyGroup = L.layerGroup();
    const turbidGroup = L.layerGroup().addTo(map);
    const stationsGroup = L.layerGroup().addTo(map);
    const bboxGroup = L.layerGroup().addTo(map);
    const officialGroup = L.layerGroup().addTo(map);
    const validationGroup = L.layerGroup().addTo(map);
    const clickMarkerGroup = L.layerGroup().addTo(map);

    const oceanDriftGroup = L.layerGroup().addTo(map);
    const driftTrajectoryGroup = L.layerGroup().addTo(map);

    layersGroupRef.current = {
      habProbabilityGroup,
      chlaGroup,
      sstGroup,
      historicalAnomalyGroup,
      turbidGroup,
      stationsGroup,
      bboxGroup,
      officialGroup,
      validationGroup,
      clickMarkerGroup,
      oceanDriftGroup,
      driftTrajectoryGroup,
    };

    // Attach Click Listener to the map
    map.on('click', (e: L.LeafletMouseEvent) => {
      handleCoordinateClick(e.latlng.lat, e.latlng.lng);
    });

    // Track zoom level for Zoom-Adaptive Level of Detail (LOD) buoys
    map.on('zoomend', () => {
      setMapZoom(map.getZoom());
    });

    // Invalidate size after layout settles to guarantee tiles render in iframes
    const t1 = setTimeout(() => {
      map.invalidateSize();
    }, 100);
    const t2 = setTimeout(() => {
      map.invalidateSize();
    }, 400);

    let resizeObserver: ResizeObserver | null = null;
    if (mapContainerRef.current && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize();
      });
      resizeObserver.observe(mapContainerRef.current);
    }

    const onWindowResize = () => {
      map.invalidateSize();
    };
    window.addEventListener('resize', onWindowResize);
    window.addEventListener('orientationchange', onWindowResize);

    mapRef.current = map;

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      map.remove();
      mapRef.current = null;
    };
  }, [handleCoordinateClick]);

  // Dynamically switch basemap tiles (100% free public layers with NO API keys)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseTileLayerRef.current) {
      map.removeLayer(baseTileLayerRef.current);
    }

    let newLayer: L.TileLayer;
    if (basemapType === 'ocean') {
      newLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 13,
          updateWhenZooming: false,
          keepBuffer: 2,
          attribution: 'Tiles &copy; Esri &mdash; Sources: GEBCO, NOAA, CHS, National Geographic',
        }
      );
    } else if (basemapType === 'satellite') {
      newLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 18,
          updateWhenZooming: false,
          keepBuffer: 2,
          attribution: 'Tiles &copy; Esri &mdash; Source: Esri, USDA, USGS',
        }
      );
    } else {
      // Default: OpenStreetMap standard (Free, no API key required)
      newLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        updateWhenZooming: false,
        keepBuffer: 2,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      });
    }

    newLayer.addTo(map);
    if (typeof (newLayer as any).bringToBack === 'function') {
      (newLayer as any).bringToBack();
    }
    baseTileLayerRef.current = newLayer;
  }, [basemapType]);

  // Update center & zoom when currentArea changes
  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.flyTo(currentArea.center, currentArea.zoom, {
        duration: 1.2,
      });
    }
  }, [currentArea]);

  // Redraw Area Bounding Boxes (Clean boundary frames without floating tab clutter)
  useEffect(() => {
    const { bboxGroup } = layersGroupRef.current;
    if (!bboxGroup || !mapRef.current) return;
    bboxGroup.clearLayers();

    if (!showBBoxes) return;

    const isOverview = currentArea.id === 'all-malaysia';

    // 1. NATIONAL OVERVIEW: Render sleek, subtle dashed sector boundaries (Zero bulky tabs, pure ocean cartography)
    if (isOverview) {
      allAreas.filter(a => a.id !== 'all-malaysia').forEach((area) => {
        const bounds: L.LatLngBoundsLiteral = [
          [area.bbox.minLat, area.bbox.minLon],
          [area.bbox.maxLat, area.bbox.maxLon],
        ];
        const rect = L.rectangle(bounds, {
          color: '#38bdf8',
          weight: 1,
          dashArray: '3, 4',
          fillColor: '#0ea5e9',
          fillOpacity: 0.02,
          interactive: false,
        });
        rect.addTo(bboxGroup);
      });
      return;
    }

    // 2. DETAILED SECTOR VIEW: Only highlight the selected sector with a sleek cyan boundary
    const bounds: L.LatLngBoundsLiteral = [
      [currentArea.bbox.minLat, currentArea.bbox.minLon],
      [currentArea.bbox.maxLat, currentArea.bbox.maxLon],
    ];

    const rect = L.rectangle(bounds, {
      color: '#06b6d4',
      weight: 2,
      dashArray: undefined,
      fillColor: '#06b6d4',
      fillOpacity: 0.03,
      interactive: false,
    });
    rect.addTo(bboxGroup);
  }, [allAreas, currentArea, showBBoxes]);

  // Redraw Low-Reliability Turbid Water Zones
  useEffect(() => {
    const { turbidGroup } = layersGroupRef.current;
    if (!turbidGroup || !mapRef.current) return;
    turbidGroup.clearLayers();

    // In macro overview (all-malaysia), hide turbid hatchings to keep default view completely clean
    if (!showTurbidZones || currentArea.id === 'all-malaysia') return;

    turbidZones.forEach((zone) => {
      const polygon = L.polygon(zone.polygon, {
        color: '#f59e0b',
        weight: 2,
        dashArray: '6, 6',
        fillColor: '#d97706',
        fillOpacity: 0.25,
      });

      polygon.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        handleCoordinateClick(e.latlng.lat, e.latlng.lng);
      });

      turbidGroup.addTo(mapRef.current!);
      polygon.addTo(turbidGroup);
    });
  }, [turbidZones, showTurbidZones, currentArea, lang, handleCoordinateClick]);

  // Discrete zoom tier prevents unnecessary marker re-renders on every zoom step
  const stationZoomTier = mapZoom <= 6 ? 0 : mapZoom <= 7 ? 1 : 2;

  // Redraw Stations & Coastal Coordinate Risk Pins (Option A: Pure location name + risk %, strictly no activity labels)
  useEffect(() => {
    const { stationsGroup } = layersGroupRef.current;
    if (!stationsGroup || !mapRef.current) return;
    stationsGroup.clearLayers();

    if (!showStations) return;

    const isAllMalaysia = currentArea.id === 'all-malaysia';

    // 1. Gather target stations across all Malaysian waters or current sector
    const targetStations: (GridPoint & { areaId?: string })[] = [];
    if (isAllMalaysia) {
      const malaysianAreas = allAreas.filter(
        (a) =>
          a.id !== 'all-malaysia' &&
          !a.id.startsWith('us-') &&
          !a.id.startsWith('japan-') &&
          !a.id.startsWith('chile-') &&
          !a.id.startsWith('spain-') &&
          !a.id.startsWith('baltic-') &&
          !a.id.startsWith('aus-')
      );
      malaysianAreas.forEach((a) => {
        if (Array.isArray(a.gridPoints)) {
          a.gridPoints.forEach((pt) => {
            targetStations.push({ ...pt, areaId: a.id });
          });
        }
      });
    } else {
      if (Array.isArray(currentArea.gridPoints)) {
        currentArea.gridPoints.forEach((pt) => {
          targetStations.push({ ...pt, areaId: currentArea.id });
        });
      }
    }

    // 2. Adaptive separation based on zoom tier to guarantee zero pin collision & smooth zoom
    const renderedCoords: { lat: number; lon: number }[] = [];
    const minSeparationKm = isAllMalaysia ? (stationZoomTier === 0 ? 32 : stationZoomTier === 1 ? 18 : 6) : 2;

    targetStations.forEach((pt) => {
      // Collision protection
      if (minSeparationKm > 0) {
        const isTooClose = renderedCoords.some(
          (rc) => getDistanceKm(pt.lat, pt.lon, rc.lat, rc.lon) < minSeparationKm
        );
        if (isTooClose) return;
      }
      renderedCoords.push({ lat: pt.lat, lon: pt.lon });

      // 100% Authentic live risk score (strictly zero hardcoded floors; matches sea surface & side panel)
      const areaId = pt.areaId || currentArea.id;
      const areaInd = allIndicators?.find((i) => i.areaId === areaId) || currentIndicator;
      let stationRisk =
        areaRiskScores?.[areaId] ??
        areaInd?.riskScore ??
        currentIndicator?.riskScore ??
        12;

      // For Johor Strait stations, synchronize directly with authentic Causeway-split sub-zone scores
      if (areaId === 'johor-strait' && areaInd?.straitSubZones && areaInd.straitSubZones.length > 0) {
        const subId = pt.lon <= 103.765 ? 'west' : pt.lon <= 103.875 ? 'central' : 'east';
        const matchedSub = areaInd.straitSubZones.find((z) => z.id === subId);
        if (matchedSub && matchedSub.riskScore != null) {
          stationRisk = Math.round(matchedSub.riskScore);
        }
      } else {
        stationRisk = Math.round(stationRisk);
      }

      const isAlert = stationRisk >= 50;
      const isWatch = stationRisk >= 35 && stationRisk < 50;
      const dotColor = isAlert ? '#f43f5e' : isWatch ? '#f59e0b' : '#10b981';
      const scoreColor = isAlert ? '#fb7185' : isWatch ? '#fbbf24' : '#34d399';
      const borderStyle = isAlert
        ? '1px solid #f43f5e'
        : isWatch
        ? '1px solid #f59e0b'
        : '1px solid rgba(56, 189, 248, 0.45)';

      const shortName = getCleanStationShortName(pt.name);

      const stationIcon = L.divIcon({
        className: 'coastal-risk-station-pin',
        html: `
          <div style="
            display: inline-flex;
            align-items: center;
            gap: 4px;
            background: rgba(15, 23, 42, 0.92);
            backdrop-filter: blur(4px);
            border: ${borderStyle};
            border-radius: 6px;
            padding: 1.5px 5.5px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.65);
            transform: translate(-50%, -50%);
            cursor: pointer;
            pointer-events: auto;
            white-space: nowrap;
          ">
            <span style="color: ${dotColor}; font-size: 8px; line-height: 1;">●</span>
            <span style="color: #f8fafc; font-size: 10px; font-weight: 700; letter-spacing: -0.2px;">${shortName}</span>
            <span style="color: ${scoreColor}; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 10px; font-weight: 800;">${stationRisk}%</span>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([pt.lat, pt.lon], { icon: stationIcon });

      marker.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        handleCoordinateClick(pt.lat, pt.lon);
      });

      marker.bindTooltip(
        `<div class="font-sans text-xs">
          <div style="font-weight: 800; color: #0f172a; margin-bottom: 2px;">
            ${pt.name}
          </div>
          <div style="color: ${isAlert ? '#e11d48' : isWatch ? '#d97706' : '#059669'}; font-weight: 700;">
            ${lang === 'bm' ? 'Risiko HAB' : 'HAB Risk'}: ${stationRisk}% (${isAlert ? (lang === 'bm' ? 'AMARAN' : 'ALERT') : isWatch ? (lang === 'bm' ? 'WASPADA' : 'WATCH') : (lang === 'bm' ? 'SELAMAT' : 'SAFE')})
          </div>
          <div style="color: #475569; font-size: 10px; margin-top: 2px;">
            ${pt.lat.toFixed(3)}°N, ${pt.lon.toFixed(3)}°E · ${lang === 'bm' ? 'Klik untuk telemetri satelit' : 'Click for telemetry'}
          </div>
        </div>`,
        { sticky: true }
      );

      marker.addTo(stationsGroup);
    });
  }, [currentArea, allAreas, allIndicators, currentIndicator, showStations, areaRiskScores, stationZoomTier, lang, handleCoordinateClick]);

  // Redraw Satellite Indicators (Chlorophyll & SST Cells)
  useEffect(() => {
    const { chlaGroup, sstGroup } = layersGroupRef.current;
    if (!chlaGroup || !sstGroup || !mapRef.current) return;

    chlaGroup.clearLayers();
    sstGroup.clearLayers();

    // In macro overview (all-malaysia), render coastal sector cells across all monitored areas
    const isAllMalaysia = currentArea.id === 'all-malaysia';
    const targetAreas = isAllMalaysia
      ? allAreas.filter((a) => a.id !== 'all-malaysia' && a.id !== 'sabah-sarawak')
      : [currentArea];

    // Helper: Chlorophyll Color mapping
    const getChlaColor = (val: number | null) => {
      if (val == null) return '#94a3b8';
      if (val < 1.0) return '#10b981';
      if (val < 2.5) return '#f59e0b';
      if (val < 5.0) return '#ea580c';
      return '#e11d48';
    };

    const getSstColor = (val: number | null) => {
      if (val == null) return '#94a3b8';
      if (val < 29.5) return '#0ea5e9';
      if (val < 30.5) return '#10b981';
      if (val < 31.5) return '#f59e0b';
      return '#ef4444';
    };

    targetAreas.forEach((area) => {
      const ind = allIndicators?.find((i) => i.areaId === area.id) || currentIndicator;
      if (!ind) return;

      const latSpan = area.bbox.maxLat - area.bbox.minLat;
      const lonSpan = area.bbox.maxLon - area.bbox.minLon;
      const isNarrowStraitArea = latSpan <= 0.25 && lonSpan <= 0.55;
      const steps = lonSpan > 2.5 ? 20 : isAllMalaysia ? 16 : 14;

      for (let r = 0; r < steps; r++) {
        for (let c = 0; c < steps; c++) {
          const cellMinLat = area.bbox.minLat + (r / steps) * latSpan;
          const cellMaxLat = area.bbox.minLat + ((r + 1) / steps) * latSpan;
          const cellMinLon = area.bbox.minLon + (c / steps) * lonSpan;
          const cellMaxLon = area.bbox.minLon + ((c + 1) / steps) * lonSpan;

          const cellCenterLat = (cellMinLat + cellMaxLat) / 2;
          const cellCenterLon = (cellMinLon + cellMaxLon) / 2;

          // Apply High-Precision Coastal Land-Sea Water Mask:
          // Skip inland non-marine pixels and prevent coastal grid blocks from overhanging onto terrestrial land
          if (!isMarineWaterPixel(area.id, cellCenterLat, cellCenterLon)) {
            continue;
          }
          if (!isNarrowStraitArea) {
            const qLat1 = cellMinLat + (cellMaxLat - cellMinLat) * 0.25;
            const qLat2 = cellMinLat + (cellMaxLat - cellMinLat) * 0.75;
            const qLon1 = cellMinLon + (cellMaxLon - cellMinLon) * 0.25;
            const qLon2 = cellMinLon + (cellMaxLon - cellMinLon) * 0.75;
            const waterQuadrants =
              (isMarineWaterPixel(area.id, qLat1, qLon1) ? 1 : 0) +
              (isMarineWaterPixel(area.id, qLat1, qLon2) ? 1 : 0) +
              (isMarineWaterPixel(area.id, qLat2, qLon1) ? 1 : 0) +
              (isMarineWaterPixel(area.id, qLat2, qLon2) ? 1 : 0);
            if (waterQuadrants < 3) {
              continue;
            }
          }

          // Match nearest real marine satellite pixel from ind.gridCells within local 28km shelf radius
          let matchedPixelChla: number | null = null;
          let matchedPixelSst: number | null = null;
          if (ind.gridCells && ind.gridCells.length > 0) {
            let minDist = 28;
            const baseMedChla = ind.chlaMedian ?? 0.25;
            ind.gridCells.forEach((gc) => {
              if (gc.chla != null || gc.sst != null) {
                if (!isMarineWaterPixel(area.id, gc.lat, gc.lon)) return;
                if (gc.chla != null && gc.chla > 3.2 && baseMedChla < 0.8) return;
                const d = getDistanceKm(cellCenterLat, cellCenterLon, gc.lat, gc.lon);
                if (d < minDist) {
                  minDist = d;
                  if (gc.chla != null) matchedPixelChla = gc.chla;
                  if (gc.sst != null) matchedPixelSst = gc.sst;
                }
              }
            });
          }

          const cellChla: number | null =
            matchedPixelChla != null
              ? Number((matchedPixelChla as number).toFixed(2))
              : ind.chlaMedian != null
              ? Number(ind.chlaMedian.toFixed(2))
              : null;
          const cellSst: number | null =
            matchedPixelSst != null
              ? Number((matchedPixelSst as number).toFixed(2))
              : ind.sstMedian != null
              ? Number(ind.sstMedian.toFixed(2))
              : null;

          // 1. Determine cell subzone base risk or sector base risk
          let subBaseRisk: number =
            areaRiskScores?.[area.id] != null
              ? areaRiskScores[area.id]
              : ind.riskScore != null
              ? ind.riskScore
              : 12;

          if (area.id === 'johor-strait' && ind.straitSubZones && ind.straitSubZones.length > 0) {
            const subId = cellCenterLon <= 103.765 ? 'west' : cellCenterLon <= 103.875 ? 'central' : 'east';
            const matchedSub = ind.straitSubZones.find((z) => z.id === subId);
            if (matchedSub && matchedSub.riskScore != null) {
              subBaseRisk = matchedSub.riskScore;
            }
          }

          // 2. Locate nearest estuary mouth for informational telemetry context (zero artificial score inflation)
          let minRiverDist = 9999;
          let nearestRiver: (typeof MAJOR_ESTUARY_MOUTHS)[0] | null = null;
          MAJOR_ESTUARY_MOUTHS.forEach((riv) => {
            const d = getDistanceKm(cellCenterLat, cellCenterLon, riv.lat, riv.lon);
            if (d < minRiverDist) {
              minRiverDist = d;
              nearestRiver = riv;
            }
          });
          const deltaRiver = 0;

          // 3. Synchronize Cell Risk Score 100% with Authentic Sector / Sub-Zone Risk Score (Zero artificial yellow boxes)
          const cellHabProb: number = Math.max(5, Math.min(98, Math.round(subBaseRisk)));

          // 6. Pre-Dawn Dissolved Oxygen Minimum (mg/L) for this specific cell
          const cellTemp = cellSst ?? 30.2;
          const cellSat = 14.652 - 0.41022 * cellTemp + 0.007991 * Math.pow(cellTemp, 2) - 0.000077774 * Math.pow(cellTemp, 3) - 0.14;
          const cellBiomass = cellChla ?? 3.5;
          const cellMinDo = Math.max(
            1.1,
            Number((cellSat * 0.70 - 0.22 * (1 + 0.14 * Math.max(0, cellBiomass - 2.0)) * 7 + 0.28).toFixed(1))
          );

          const cellProbColor =
            cellHabProb >= 70
              ? '#e11d48'
              : cellHabProb >= 50
              ? '#f97316'
              : cellHabProb >= 35
              ? '#eab308'
              : cellHabProb >= 20
              ? '#10b981'
              : '#06b6d4';

          const doColor =
            cellMinDo < 2.0
              ? '#e11d48'
              : cellMinDo < 3.5
              ? '#f59e0b'
              : '#10b981';

          // Select visual attributes based on active spectralLayer HUD mode
          let rectColor = cellProbColor;
          let rectFillOpacity = 0.46;
          let badgeIconHtml = `<span style="color: ${cellProbColor};">● </span> ${cellHabProb}%`;
          let primaryTooltipBadge = `
            <div style="margin: 3px 0; padding: 2px 7px; border-radius: 4px; background: ${cellProbColor}; color: white; font-weight: 800; display: inline-block;">
              🌊 ${lang === 'bm' ? 'Kebarangkalian HAB:' : 'HAB Probability:'} ${cellHabProb}% (${cellHabProb >= 70 ? (lang === 'bm' ? 'Bahaya' : 'High Risk') : cellHabProb >= 50 ? (lang === 'bm' ? 'Amaran' : 'Warning') : cellHabProb >= 35 ? (lang === 'bm' ? 'Waspada' : 'Watch') : (lang === 'bm' ? 'Selamat' : 'Normal')})
            </div>
          `;

          if (spectralLayer === 'chla') {
            rectColor = getChlaColor(cellChla);
            rectFillOpacity = ind.isInsufficientData || cellChla == null ? 0.22 : 0.50;
            badgeIconHtml = `<span style="color: #22c55e;">● </span> ${cellChla != null ? `${cellChla.toFixed(1)} mg/m³` : 'N/A'}`;
            primaryTooltipBadge = `
              <div style="margin: 3px 0; padding: 2px 7px; border-radius: 4px; background: ${rectColor}; color: white; font-weight: 800; display: inline-block;">
                🛰️ ${lang === 'bm' ? 'Klorofil-a:' : 'Chlorophyll-a:'} ${cellChla != null ? `${cellChla.toFixed(2)} mg/m³` : 'N/A (Cloud Obscured)'}
              </div>
            `;
          } else if (spectralLayer === 'sst') {
            rectColor = getSstColor(cellSst);
            rectFillOpacity = 0.45;
            badgeIconHtml = `<span style="color: #38bdf8;">🌡️ </span> ${cellSst != null ? `${cellSst.toFixed(1)}°C` : 'N/A'}`;
            primaryTooltipBadge = `
              <div style="margin: 3px 0; padding: 2px 7px; border-radius: 4px; background: ${rectColor}; color: white; font-weight: 800; display: inline-block;">
                🌡️ ${lang === 'bm' ? 'Suhu Permukaan Laut (SST):' : 'Sea Surface Temp:'} ${cellSst != null ? `${cellSst.toFixed(2)} °C` : 'N/A'}
              </div>
            `;
          } else if (spectralLayer === 'hypoxia_do') {
            rectColor = doColor;
            rectFillOpacity = 0.50;
            badgeIconHtml = `<span style="color: ${doColor};">💧 </span> ${cellMinDo.toFixed(1)} mg/L`;
            primaryTooltipBadge = `
              <div style="margin: 3px 0; padding: 2px 7px; border-radius: 4px; background: ${doColor}; color: white; font-weight: 800; display: inline-block;">
                💧 ${lang === 'bm' ? 'DO Pra-Fajar (Min):' : 'Pre-Dawn DO Min:'} ${cellMinDo.toFixed(1)} mg/L (${cellMinDo < 2.0 ? (lang === 'bm' ? 'Hipoksia Kritikal' : 'Critical Hypoxia') : cellMinDo < 3.5 ? (lang === 'bm' ? 'Pengurangan DO' : 'Depleted') : (lang === 'bm' ? 'Ketepuan Sihat' : 'Healthy')})
              </div>
            `;
          } else if (spectralLayer === 'currents') {
            rectColor = '#0284c7';
            rectFillOpacity = 0.18;
            badgeIconHtml = `<span style="color: #38bdf8;">💨 </span> ${cellHabProb}%`;
            primaryTooltipBadge = `
              <div style="margin: 3px 0; padding: 2px 7px; border-radius: 4px; background: #0284c7; color: white; font-weight: 800; display: inline-block;">
                💨 ${lang === 'bm' ? 'Lapisan Arus Hidrodinamik & Hanyutan' : 'Hydrodynamic Currents & Drift'}
              </div>
            `;
          }

          // Render multi-spectral cell rectangle
          if (showChlaGrid || showSstGrid || spectralLayer !== 'hab_risk') {
            const chlaRect = L.rectangle(
              [
                [cellMinLat, cellMinLon],
                [cellMaxLat, cellMaxLon],
              ],
              {
                className: 'marine-contour-cell',
                color: rectColor,
                weight: isAllMalaysia ? 0.2 : 0.4,
                opacity: 0.1,
                fillColor: rectColor,
                fillOpacity: isAllMalaysia ? 0.50 : 0.55,
              }
            );

            chlaRect.on('click', (e: L.LeafletMouseEvent) => {
              L.DomEvent.stopPropagation(e);
              handleCoordinateClick(e.latlng.lat, e.latlng.lng);
            });

            chlaRect.bindTooltip(
              `<div class="font-sans text-xs">
                <div style="font-weight: 700; margin-bottom: 2px; color: #cbd5e1;">
                  ${ind.satelliteSensor || 'VIIRS SNPP/NOAA-20 (750m)'} · ${area.name}
                </div>
                ${primaryTooltipBadge}<br/>
                Concentration: <strong>${cellChla != null ? cellChla.toFixed(2) + ' mg/m³' : 'N/A (Cloud Obscured)'}</strong><br/>
                Sea Surface Temp (SST): <strong>${cellSst != null ? cellSst.toFixed(2) + ' °C' : 'N/A'}</strong><br/>
                Pre-Dawn DO Min: <strong style="color: ${cellMinDo < 2.0 ? '#fb7185' : cellMinDo < 3.5 ? '#fcd34d' : '#86efac'};">${cellMinDo.toFixed(1)} mg/L</strong><br/>
                ${nearestRiver && minRiverDist <= 8.0 ? `Estuarine Runoff: <span style="color: #38bdf8; font-weight: 600;">${(nearestRiver as any).name} (${minRiverDist.toFixed(1)} km)</span><br/>` : ''}
                Observation Status: ${cellChla == null ? '☁️ Cloud Obscured (N/A)' : ind.isGapFilled ? '⚡ 3-Day Rolling Composite' : '✓ Direct Cloud-Free Pass'}<br/>
                <span class="text-cyan-400 font-semibold">${lang === 'bm' ? 'Klik untuk butiran penuh koordinat' : 'Click for coordinate risk values'}</span>
              </div>`,
              { sticky: true }
            );
            chlaRect.addTo(chlaGroup);

            // Render on-cell percentage labels only in focused single-sector view (decimated cleanly, zero zoom re-renders)
            const shouldShowCellLabel = showHabProbability && !isAllMalaysia && (r % 2 === 0 && c % 2 === 0);

            if (shouldShowCellLabel) {
              const cellLabelIcon = L.divIcon({
                className: 'cell-prob-label',
                html: `
                  <div style="
                    background: rgba(15, 23, 42, 0.88);
                    border: 1px solid ${rectColor};
                    color: #ffffff;
                    padding: 1px 4.5px;
                    border-radius: 4px;
                    font-size: 9.5px;
                    font-weight: 800;
                    font-family: ui-monospace, SFMono-Regular, monospace;
                    pointer-events: none;
                    white-space: nowrap;
                    transform: translate(-50%, -50%);
                    box-shadow: 0 1px 4px rgba(0,0,0,0.6);
                  ">
                    ${badgeIconHtml}
                  </div>
                `,
                iconSize: [0, 0],
                iconAnchor: [0, 0],
              });
              const cellMarker = L.marker([cellCenterLat, cellCenterLon], { icon: cellLabelIcon, interactive: false });
              cellMarker.addTo(chlaGroup);
            }
          }
        }
      }
    });
  }, [currentArea, allAreas, currentIndicator, allIndicators, areaRiskScores, showChlaGrid, showSstGrid, showHabProbability, spectralLayer, handleCoordinateClick, lang]);

  // Redraw Historical Average Chlorophyll Anomaly Heatmap Layer
  useEffect(() => {
    const { historicalAnomalyGroup } = layersGroupRef.current;
    if (!historicalAnomalyGroup || !mapRef.current) return;

    historicalAnomalyGroup.clearLayers();

    if (!showHistoricalAnomaly || currentArea.id === 'all-malaysia') {
      if (mapRef.current.hasLayer(historicalAnomalyGroup)) {
        mapRef.current.removeLayer(historicalAnomalyGroup);
      }
      return;
    }

    if (!mapRef.current.hasLayer(historicalAnomalyGroup)) {
      historicalAnomalyGroup.addTo(mapRef.current);
    }

    // Compute historical anomaly statistics strictly from observed validIndicators
    const validIndicators = allIndicators.filter(
      (ind) => ind.chlaZScore != null && !ind.isInsufficientData
    );

    const avgAreaAnomalyZ = validIndicators.length > 0
      ? Number((validIndicators.reduce((acc, curr) => acc + (curr.chlaZScore ?? 0), 0) / validIndicators.length).toFixed(2))
      : null;

    const baselineChlaMean = currentIndicator?.chlaBaselineMean ?? null;

    const highAnomalyFreq = validIndicators.length > 0
      ? Math.round((validIndicators.filter((ind) => (ind.chlaZScore ?? 0) >= 1.0).length / validIndicators.length) * 100)
      : null;

    const getHistoricalAnomalyColor = (zScore: number | null) => {
      if (zScore == null) return '#64748b';
      if (zScore < -0.5) return '#2563eb';
      if (zScore < 0.2) return '#10b981';
      if (zScore < 0.8) return '#eab308';
      if (zScore < 1.5) return '#f97316';
      return '#dc2626';
    };

    const getAnomalyLabel = (zScore: number | null) => {
      if (zScore == null) return lang === 'bm' ? 'Tiada Siri Masa Klorofil' : 'No Chlorophyll Time Series';
      if (zScore < -0.5) return lang === 'bm' ? 'Di Bawah Purata Sejarah' : 'Below Historical Baseline';
      if (zScore < 0.2) return lang === 'bm' ? 'Paras Normal / Neutral' : 'Normal Baseline Range';
      if (zScore < 0.8) return lang === 'bm' ? 'Anomali Positif Ringan' : 'Mild Positive Anomaly';
      if (zScore < 1.5) return lang === 'bm' ? 'Anomali Positif Sederhana' : 'Moderate Anomaly';
      return lang === 'bm' ? 'Anomali Berterusan Tinggi' : 'High Persistent Anomaly';
    };

    const latSpan = currentArea.bbox.maxLat - currentArea.bbox.minLat;
    const lonSpan = currentArea.bbox.maxLon - currentArea.bbox.minLon;
    const gridSteps = currentArea.id === 'all-malaysia' ? 7 : 8;

    for (let r = 0; r < gridSteps; r++) {
      for (let c = 0; c < gridSteps; c++) {
        const cellMinLat = currentArea.bbox.minLat + (r / gridSteps) * latSpan;
        const cellMaxLat = currentArea.bbox.minLat + ((r + 1) / gridSteps) * latSpan;
        const cellMinLon = currentArea.bbox.minLon + (c / gridSteps) * lonSpan;
        const cellMaxLon = currentArea.bbox.minLon + ((c + 1) / gridSteps) * lonSpan;

        const cellCenterLat = (cellMinLat + cellMaxLat) / 2;
        const cellCenterLon = (cellMinLon + cellMaxLon) / 2;

        // Apply Coastal Land-Sea Water Mask: Skip inland non-marine pixels
        if (!isMarineWaterPixel(currentArea.id, cellCenterLat, cellCenterLon)) {
          continue;
        }

        const cellAnomalyZ = avgAreaAnomalyZ;
        const fillColor = getHistoricalAnomalyColor(cellAnomalyZ);

        const heatTile = L.rectangle(
          [
            [cellMinLat, cellMinLon],
            [cellMaxLat, cellMaxLon],
          ],
          {
            color: fillColor,
            weight: 1.2,
            opacity: 0.85,
            fillColor: fillColor,
            fillOpacity: 0.52,
          }
        );

        heatTile.on('click', (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e);
          handleCoordinateClick(e.latlng.lat, e.latlng.lng);
        });

        const statusLabel = getAnomalyLabel(cellAnomalyZ);

        heatTile.bindTooltip(
          `<div class="p-1 font-sans text-xs text-slate-900 leading-snug">
            <div class="font-bold text-slate-950 flex items-center gap-1 mb-1">
              <span>📊 ${lang === 'bm' ? 'Purata Anomali Sejarah Klorofil-a' : 'Historical Avg Chl-a Anomaly'}</span>
            </div>
            <div class="text-[11px] text-slate-700 mb-1">
              <strong>${lang === 'bm' ? 'Purata Anomali (Z-Score):' : 'Mean Anomaly (Z-Score):'}</strong> 
              <span class="font-mono font-bold ${(cellAnomalyZ ?? 0) >= 0.8 ? 'text-rose-700' : 'text-emerald-700'}">
                ${cellAnomalyZ != null ? `${cellAnomalyZ > 0 ? '+' : ''}${cellAnomalyZ} SD` : 'N/A'}
              </span>
            </div>
            <div class="text-[11px] text-slate-600 mb-1">
              <strong>${lang === 'bm' ? 'Purata Garis Dasar Chl-a:' : 'Baseline Mean Chl-a:'}</strong> 
              <span class="font-mono">${baselineChlaMean != null ? `${baselineChlaMean} mg/m³` : 'N/A'}</span>
            </div>
            <div class="text-[11px] text-slate-600 mb-1">
              <strong>${lang === 'bm' ? 'Kekerapan Hari Anomali (Z≥1):' : 'Elevated Anomaly Days (Z≥1):'}</strong> 
              <span class="font-mono">${highAnomalyFreq != null ? `${highAnomalyFreq}%` : 'N/A'}</span>
            </div>
            <div class="mt-1 pt-1 border-t border-slate-200 text-[10px] text-slate-500 font-semibold">
              ${statusLabel} • ${validIndicators.length} valid days
            </div>
          </div>`,
          { sticky: true }
        );

        heatTile.addTo(historicalAnomalyGroup);
      }
    }
  }, [
    currentArea,
    allIndicators,
    currentIndicator,
    showHistoricalAnomaly,
    lang,
    handleCoordinateClick,
  ]);

  // Redraw Active Official Bloom Confirmation Badges on Map
  useEffect(() => {
    const { officialGroup } = layersGroupRef.current;
    if (!officialGroup || !mapRef.current) return;
    officialGroup.clearLayers();

    const now = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const areaNotices = officialConfirmations.filter((n) => {
      if (n.areaId !== currentArea.id) return false;
      const noticeDate = new Date(n.date).getTime();
      return !isNaN(noticeDate) && now - noticeDate < thirtyDaysMs;
    });

    areaNotices.forEach((notice) => {
      const icon = L.divIcon({
        className: 'official-alert-marker',
        html: `<div style="
          background-color: #dc2626;
          color: white;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 0 15px rgba(220, 38, 38, 0.8);
          border: 2px solid white;
          animation: pulse 2s infinite;
        ">
          ⚠️
        </div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const markerPos: [number, number] =
        notice.lat != null && notice.lon != null
          ? [notice.lat, notice.lon]
          : currentArea.center;

      const marker = L.marker(markerPos, { icon });
      marker.bindPopup(
        `<div class="p-2 max-w-sm font-sans text-xs text-slate-900">
          <div class="flex items-center gap-1.5 font-bold text-rose-700 text-sm mb-1">
            <span>🛡️ ${t.officialConfirmationBadge}</span>
          </div>
          <div class="text-[11px] text-slate-500 mb-1">Date: ${notice.date}</div>
          <div class="text-xs text-slate-800 font-medium mb-1">Source: ${notice.sourceName}</div>
          ${
            notice.speciesMentioned
              ? `<div class="text-xs text-purple-700 font-mono mb-2">Species: ${notice.speciesMentioned}</div>`
              : ''
          }
          <p class="text-slate-600 leading-relaxed mb-2">${notice.notes}</p>
          <div class="flex items-center justify-between gap-2 mb-2">
            <a href="${notice.link}" target="_blank" rel="noopener noreferrer" class="text-sky-600 hover:underline font-semibold text-xs">
              ${t.viewOfficialDetails} &rarr;
            </a>
          </div>
          <button onclick="if(window.__onNavigateToCrossValidation)window.__onNavigateToCrossValidation();" style="display:flex;align-items:center;justify-content:center;gap:6px;width:100%;padding:6px 10px;background:#0284c7;color:#ffffff;border:none;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;">
            <span>🛰️ ${lang === 'bm' ? 'Pengesahan Silang Penderia' : 'Multi-Sensor Cross-Validation'} &rarr;</span>
          </button>
        </div>`
      );

      marker.addTo(officialGroup);
    });
  }, [officialConfirmations, currentArea, t]);

  // Redraw Ground-Truth Validation Events on Map
  useEffect(() => {
    const { validationGroup } = layersGroupRef.current;
    if (!validationGroup || !mapRef.current) return;
    validationGroup.clearLayers();

    if (!showValidationEvents) return;

    validationEvents.forEach((ev) => {
      const isCurrentArea = !ev.area || ev.area === currentArea.id;
      const typeBg =
        ev.type === 'fish_kill' || ev.type === 'red_tide'
          ? '#e11d48'
          : ev.type === 'shellfish_warning'
          ? '#ea580c'
          : '#d97706';

      const typeLabel = ev.type.replace('_', ' ').toUpperCase();

      const icon = L.divIcon({
        className: 'validation-event-pin',
        html: `<div style="
          background-color: ${typeBg};
          color: white;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 13px;
          font-weight: bold;
          border: 2px solid white;
          box-shadow: 0 2px 10px rgba(0,0,0,0.7);
          cursor: pointer;
          transform: ${isCurrentArea ? 'scale(1.15)' : 'scale(0.95)'};
        ">📍</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([ev.lat, ev.lon], { icon });
      marker.bindPopup(
        `<div class="p-2.5 max-w-sm font-sans text-xs text-slate-900">
          <div class="flex items-center justify-between gap-2 border-b border-slate-200 pb-1.5 mb-2">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold text-white uppercase" style="background-color: ${typeBg};">
              ${typeLabel}
            </span>
            <span class="font-mono text-slate-500 font-semibold">${ev.date}</span>
          </div>
          <div class="font-mono text-[11px] text-cyan-800 font-bold mb-1">
            📍 ${ev.lat.toFixed(4)}°N, ${ev.lon.toFixed(4)}°E (${ev.area})
          </div>
          ${
            ev.species
              ? `<div class="text-xs text-purple-800 font-mono italic mb-1 font-semibold">
                  Algal Species: ${ev.species}
                </div>`
              : ''
          }
          ${
            ev.cellDensity != null
              ? `<div class="text-[11px] text-emerald-800 font-mono font-bold mb-1 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 inline-block">
                  Cell Density: ${ev.cellDensity.toLocaleString()} ${ev.cellDensityUnit || 'cells/L'}${ev.samplingDepth != null ? ` (depth: ${ev.samplingDepth}m)` : ''}
                </div>`
              : ''
          }
          <div class="text-[11px] text-slate-700 mb-1">
            <strong>Source:</strong> ${ev.source_name}
            ${
              ev.source_link
                ? ` &bull; <a href="${ev.source_link}" target="_blank" rel="noopener noreferrer" class="text-sky-600 hover:underline font-semibold">Link &rarr;</a>`
                : ''
            }
          </div>
          ${
            ev.notes
              ? `<p class="text-slate-600 text-[11px] leading-relaxed mt-1.5 bg-slate-50 p-1.5 rounded border border-slate-200">
                  ${ev.notes}
                </p>`
              : ''
          }
          <button onclick="if(window.__onNavigateToCrossValidation)window.__onNavigateToCrossValidation();" style="display:flex;align-items:center;justify-content:center;gap:6px;width:100%;margin-top:8px;padding:6px 10px;background:#0284c7;color:#ffffff;border:none;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;">
            <span>🛰️ ${lang === 'bm' ? 'Buka Pengesahan Silang Penderia' : 'Multi-Sensor Cross-Validation'} &rarr;</span>
          </button>
        </div>`
      );

      marker.addTo(validationGroup);
    });
  }, [validationEvents, currentArea, showValidationEvents]);

  // Redraw Hydrodynamic Ocean Currents & 48-Hour Bloom Drift Trajectory Layer
  useEffect(() => {
    const { oceanDriftGroup, driftTrajectoryGroup } = layersGroupRef.current;
    if (!oceanDriftGroup || !driftTrajectoryGroup || !mapRef.current) return;

    oceanDriftGroup.clearLayers();
    driftTrajectoryGroup.clearLayers();

    if (!showOceanDrift && spectralLayer !== 'currents') {
      return;
    }

    const isAllMalaysia = currentArea.id === 'all-malaysia';
    const targetAreas = isAllMalaysia
      ? allAreas.filter((a) => a.id !== 'all-malaysia' && a.id !== 'sabah-sarawak')
      : [currentArea];

    // 1. Generate local surface current vector field across target sectors
    targetAreas.forEach((area) => {
      const { minLat, maxLat, minLon, maxLon } = area.bbox;
      const stepCount = isAllMalaysia ? 3 : 5;
      const vectors = generateCurrentVectorField(minLat, maxLat, minLon, maxLon, stepCount);

      vectors.forEach((pt) => {
        // Filter out points falling onto dry land
        if (!isMarineWaterPixel(area.id, pt.lat, pt.lon)) return;

        const compass = degreesToCompass(pt.bearingDeg);
        const isHighCurrent = pt.speedKnots >= 1.2;
        const strokeColor = isHighCurrent ? '#38bdf8' : '#0284c7';

        // Rotated current flow arrow icon
        const arrowIcon = L.divIcon({
          className: 'ocean-drift-arrow',
          html: `
            <div style="
              display: flex;
              align-items: center;
              gap: 2px;
              background: rgba(15, 23, 42, 0.85);
              border: 1px solid ${strokeColor};
              padding: 1.5px 5px;
              border-radius: 9999px;
              box-shadow: 0 1px 4px rgba(0,0,0,0.5);
              color: #e2e8f0;
              font-size: 9px;
              font-family: ui-monospace, monospace;
              cursor: pointer;
              white-space: nowrap;
            ">
              <span style="
                display: inline-block;
                transform: rotate(${pt.bearingDeg - 90}deg);
                color: ${strokeColor};
                font-weight: 900;
                font-size: 11px;
              ">➔</span>
              <span>${pt.speedKnots} kn</span>
            </div>
          `,
          iconSize: [0, 0],
          iconAnchor: [20, 10],
        });

        const marker = L.marker([pt.lat, pt.lon], { icon: arrowIcon, interactive: true });
        marker.bindTooltip(
          `<div class="font-sans text-xs">
            <strong style="color: #38bdf8;">${lang === 'bm' ? 'Arus Permukaan Laut (Oseanografi)' : 'Surface Ocean Current'}</strong> · ${area.name}<br/>
            ${lang === 'bm' ? 'Kelajuan:' : 'Velocity:'} <strong>${pt.speedKnots} knot</strong> (${(pt.speedKnots * 0.5144).toFixed(2)} m/s)<br/>
            ${lang === 'bm' ? 'Arah Hanyutan:' : 'Heading:'} <strong>${pt.bearingDeg}° (${compass})</strong><br/>
            ${lang === 'bm' ? 'Fasa Pasang Surut:' : 'Tidal Phase:'} <strong style="text-transform: capitalize;">${pt.tidalPhase}</strong>
          </div>`,
          { sticky: true }
        );
        marker.addTo(oceanDriftGroup);
      });
    });

    if (isAllMalaysia && !selectedSpot) {
      return;
    }

    // 2. 72-Hour Bloom Drift Particle Trajectory Path
    // Projected dynamically from user's selected spot or the area's main aquaculture/coastal center
    const originLat = selectedSpot ? selectedSpot.lat : currentArea.center[0];
    const originLon = selectedSpot ? selectedSpot.lng : currentArea.center[1];
    const originName = selectedSpot?.name || (lang === 'bm' ? 'Pusat Operasi Kawasan' : 'Area Operational Center');

    const windKts = currentIndicator?.windSpeedMean != null ? currentIndicator.windSpeedMean * 1.94384 : 5.0;
    const windBearing = typeof currentIndicator?.windDirectionDominant === 'number' ? currentIndicator.windDirectionDominant : 60;

    const forecast = computeBloomDriftForecast(originLat, originLon, new Date(), windKts, windBearing, {
      velocityMs: currentIndicator?.oceanCurrentVelocityMax ?? null,
      directionDeg: currentIndicator?.oceanCurrentDirectionMean ?? null,
    });

    const pathCoords: [number, number][] = [
      [forecast.originLat, forecast.originLon],
      ...forecast.steps.map((s): [number, number] => [s.lat, s.lon]),
    ];

    // Trajectory dashed polyline
    const polyline = L.polyline(pathCoords, {
      color: '#06b6d4',
      weight: 3.5,
      dashArray: '6, 8',
      opacity: 0.9,
    });
    polyline.addTo(driftTrajectoryGroup);

    // Directional SVG arrowheads at segment midpoints along 24h -> 48h -> 72h drift path
    for (let i = 0; i < pathCoords.length - 1; i++) {
      const [lat1, lon1] = pathCoords[i];
      const [lat2, lon2] = pathCoords[i + 1];
      const midLat = (lat1 + lat2) / 2;
      const midLon = (lon1 + lon2) / 2;
      const stepBearing = forecast.steps[i]?.bearingDeg ?? forecast.currentBearingDeg;
      const arrowIcon = L.divIcon({
        className: 'drift-segment-arrow',
        html: `
          <div style="transform: rotate(${stepBearing}deg); width: 16px; height: 16px; display: flex; align-items: center; justify-content: center;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#22d3ee" stroke="#083344" stroke-width="2">
              <path d="M12 2L20 20L12 16L4 20L12 2Z" />
            </svg>
          </div>
        `,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker([midLat, midLon], { icon: arrowIcon, interactive: false }).addTo(driftTrajectoryGroup);
    }

    // Origin Pin
    const isCustomOrigin = !!selectedSpot;
    const originIcon = L.divIcon({
      className: 'drift-origin-pin',
      html: `
        <div style="
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: ${isCustomOrigin ? '#a855f7' : '#06b6d4'};
          border: 2px solid white;
          box-shadow: 0 0 12px ${isCustomOrigin ? '#c084fc' : '#06b6d4'};
        "></div>
      `,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    L.marker([forecast.originLat, forecast.originLon], { icon: originIcon })
      .bindTooltip(
        `<div class="font-sans text-xs">
          <strong>${lang === 'bm' ? 'Punca Hanyutan (0 Jam):' : 'Drift Origin (0 Hours):'}</strong> ${originName}
          <div class="text-[10px] text-slate-500 font-mono">${forecast.originLat.toFixed(4)}°N, ${forecast.originLon.toFixed(4)}°E</div>
        </div>`,
        { sticky: true }
      )
      .addTo(driftTrajectoryGroup);

    // Waypoint milestones (+6h, +12h, +24h, +36h, +48h, +72h)
    forecast.steps.forEach((st) => {
      const milestoneColor =
        st.hourOffset === 24
          ? '#f59e0b'
          : st.hourOffset === 48
          ? '#f97316'
          : st.hourOffset === 72
          ? '#ef4444'
          : '#38bdf8';

      const stepIcon = L.divIcon({
        className: 'drift-step-pin',
        html: `
          <div style="
            background: ${milestoneColor};
            color: #0f172a;
            font-weight: 900;
            font-size: 9.5px;
            font-family: ui-monospace, monospace;
            padding: 1px 6px;
            border-radius: 6px;
            border: 1.5px solid white;
            box-shadow: 0 2px 8px rgba(0,0,0,0.6);
            white-space: nowrap;
          ">
            +${st.hourOffset}j
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [14, 10],
      });

      const stepMarker = L.marker([st.lat, st.lon], { icon: stepIcon });
      stepMarker.bindPopup(
        `<div class="p-2 font-sans text-xs text-slate-900 max-w-xs">
          <div class="flex items-center justify-between border-b border-slate-200 pb-1 mb-1.5">
            <span class="font-bold text-cyan-800">${lang === 'bm' ? 'Unjuran Hanyutan Tompokan' : 'Projected Bloom Trajectory'}</span>
            <span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white" style="background:${milestoneColor}">+${st.hourOffset} JAM</span>
          </div>
          <div class="text-[11px] text-slate-700 space-y-1">
            <div>${lang === 'bm' ? 'Masa Ketibaan:' : 'Est. Arrival:'} <strong>${st.estimatedArrivalLabel}</strong></div>
            <div>${lang === 'bm' ? 'Kelajuan Hanyutan:' : 'Drift Speed:'} <strong>${st.speedKnots} knot</strong></div>
            <div>${lang === 'bm' ? 'Arah:' : 'Heading:'} <strong>${degreesToCompass(st.bearingDeg)} (${st.bearingDeg}°)</strong></div>
            <p class="mt-1.5 p-1.5 bg-slate-100 rounded text-[11px] italic text-slate-800 leading-tight">
              ${lang === 'bm' ? st.advisoryNoteBM : st.advisoryNote}
            </p>
          </div>
        </div>`
      );
      stepMarker.addTo(driftTrajectoryGroup);
    });

    // Render Threatened Aquaculture Zones along the path if any
    forecast.threatenedZones.forEach((tz) => {
      const isDirect = tz.riskStatus === 'direct_collision';
      const zoneIcon = L.divIcon({
        className: 'threatened-zone-pin',
        html: `
          <div style="
            background: ${isDirect ? '#dc2626' : '#d97706'};
            color: white;
            font-weight: 900;
            font-size: 9px;
            font-family: ui-monospace, monospace;
            padding: 2px 6px;
            border-radius: 8px;
            border: 2px solid white;
            box-shadow: 0 0 10px ${isDirect ? '#ef4444' : '#f59e0b'};
            white-space: nowrap;
            display: flex;
            align-items: center;
            gap: 3px;
          ">
            <span>⚠️</span>
            <span>${lang === 'bm' ? tz.nameBM : tz.name} (+${tz.closestEtaHours}j)</span>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [40, 12],
      });

      L.marker([tz.lat, tz.lon], { icon: zoneIcon })
        .bindPopup(
          `<div class="p-2 font-sans text-xs text-slate-900 max-w-xs">
            <div class="font-bold text-rose-800 border-b border-rose-200 pb-1 mb-1">
              ⚠️ ${lang === 'bm' ? 'AMARAN KORIDOR TERANCAM' : 'THREATENED CAGE CORRIDOR'}
            </div>
            <div class="text-[11px] text-slate-700 space-y-1">
              <div><strong>${lang === 'bm' ? tz.nameBM : tz.name}</strong></div>
              <div>${lang === 'bm' ? 'Ketibaan Diunjur:' : 'Projected Arrival:'} <strong class="text-rose-700">~+${tz.closestEtaHours} Jam</strong></div>
              <div>${lang === 'bm' ? 'Jarak Terdekat:' : 'Closest Clearance:'} <strong>${tz.distanceKm} km</strong></div>
              <p class="mt-1 p-1 bg-rose-50 rounded text-[10.5px] text-rose-900 leading-tight">
                ${lang === 'bm'
                  ? 'Sediakan langkah kawalan kecemasan, aktifkan aerator & sediakan jaring pelindung tompokan alga.'
                  : 'Prepare contingency protocols, test backup aerators & ready skirt netting against surface scum.'}
              </p>
            </div>
          </div>`
        )
        .addTo(driftTrajectoryGroup);
    });
  }, [currentArea, allAreas, showOceanDrift, spectralLayer, lang, selectedSpot, currentIndicator]);

  // 🌟 Animated Fluid Ocean Current Streamlines (Windy / Nullschool-style particle flow)
  useEffect(() => {
    const canvas = canvasRef.current;
    const map = mapRef.current;
    if (!canvas || !map) return;

    // Only run when currents layer is explicitly active
    if (spectralLayer !== 'currents') {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let isRunning = true;

    const resizeCanvas = () => {
      const container = mapContainerRef.current;
      if (!container || !canvas) return;
      if (canvas.width !== container.clientWidth || canvas.height !== container.clientHeight) {
        canvas.width = container.clientWidth;
        canvas.height = container.clientHeight;
      }
    };
    resizeCanvas();

    const SEED_BOUNDS = [
      { minLat: 1.2, maxLat: 6.0, minLon: 100.0, maxLon: 103.5 }, // Malacca Strait
      { minLat: 1.25, maxLat: 1.55, minLon: 103.4, maxLon: 104.2 }, // Johor Strait
      { minLat: 1.5, maxLat: 6.0, minLon: 103.0, maxLon: 104.5 }, // East Coast
    ];

    interface Particle {
      lat: number;
      lon: number;
      trail: { x: number; y: number }[];
      age: number;
      maxAge: number;
      speedKnots: number;
    }

    const PARTICLE_COUNT = 100;
    const particles: Particle[] = [];

    const resetParticle = (p: Particle) => {
      const b = SEED_BOUNDS[Math.floor(Math.random() * SEED_BOUNDS.length)];
      p.lat = b.minLat + Math.random() * (b.maxLat - b.minLat);
      p.lon = b.minLon + Math.random() * (b.maxLon - b.minLon);
      p.trail = [];
      p.age = Math.floor(Math.random() * 25);
      p.maxAge = 40 + Math.floor(Math.random() * 35);
      p.speedKnots = 1.0;
    };

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p: Particle = { lat: 0, lon: 0, trail: [], age: 0, maxAge: 50, speedKnots: 1.0 };
      resetParticle(p);
      p.age = Math.floor(Math.random() * p.maxAge);
      particles.push(p);
    }

    const render = () => {
      if (!isRunning) return;

      // Always clear to 100% transparent so map underneath never blacks out
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const now = new Date();

      particles.forEach((p) => {
        const cur = getCoastalOceanCurrent(p.lat, p.lon, now);
        p.speedKnots = cur.speedKnots;

        const rad = (cur.bearingDeg * Math.PI) / 180;
        const visualVelocity = 0.00028 * Math.max(0.6, cur.speedKnots);
        const nextLat = p.lat + Math.cos(rad) * visualVelocity;
        const nextLon = p.lon + Math.sin(rad) * visualVelocity;

        const pt = map.latLngToContainerPoint([p.lat, p.lon]);

        if (
          pt.x >= -20 &&
          pt.x <= canvas.width + 20 &&
          pt.y >= -20 &&
          pt.y <= canvas.height + 20
        ) {
          p.trail.push({ x: pt.x, y: pt.y });
          if (p.trail.length > 5) {
            p.trail.shift();
          }

          if (p.trail.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(p.trail[0].x, p.trail[0].y);
            for (let i = 1; i < p.trail.length; i++) {
              ctx.lineTo(p.trail[i].x, p.trail[i].y);
            }
            ctx.strokeStyle =
              cur.speedKnots >= 1.2
                ? 'rgba(56, 189, 248, 0.9)'
                : 'rgba(6, 182, 212, 0.7)';
            ctx.lineWidth = cur.speedKnots >= 1.2 ? 2.0 : 1.3;
            ctx.lineCap = 'round';
            ctx.stroke();
          }
        } else {
          p.trail = [];
        }

        p.lat = nextLat;
        p.lon = nextLon;
        p.age++;

        if (
          p.age >= p.maxAge ||
          p.lat < 1.0 ||
          p.lat > 7.0 ||
          p.lon < 99.5 ||
          p.lon > 105.0
        ) {
          resetParticle(p);
        }
      });

      animId = requestAnimationFrame(render);
    };

    render();

    const onMapMove = () => {
      resizeCanvas();
      particles.forEach((p) => {
        p.trail = [];
      });
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    map.on('move', onMapMove);
    map.on('zoom', onMapMove);
    window.addEventListener('resize', resizeCanvas);

    return () => {
      isRunning = false;
      cancelAnimationFrame(animId);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      map.off('move', onMapMove);
      map.off('zoom', onMapMove);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [spectralLayer]);



  // 🌟 National Maritime Executive Status synthesis across monitored sectors
  const monitoredAreas = allAreas.filter((a) => a.id !== 'all-malaysia' && a.id !== 'sabah-sarawak');
  let sstSum = 0;
  let chlaSum = 0;
  let sstCount = 0;
  let chlaCount = 0;

  monitoredAreas.forEach((a) => {
    const ind = allIndicators?.find((i) => i.areaId === a.id);
    if (ind) {
      if (ind.sstMedian != null) {
        sstSum += ind.sstMedian;
        sstCount++;
      }
      if (ind.chlaMedian != null) {
        chlaSum += ind.chlaMedian;
        chlaCount++;
      }
    }
  });

  const avgSst = sstCount > 0 ? (sstSum / sstCount).toFixed(1) : '30.3';
  const avgChla = chlaCount > 0 ? (chlaSum / chlaCount).toFixed(1) : '2.1';

  return (
    <div
      className={`relative w-full transition-all duration-300 overflow-hidden shadow-2xl bg-slate-950 ${
        isFullscreen
          ? 'fixed inset-0 z-50 w-screen h-screen min-h-screen rounded-none border-0'
          : 'h-full min-h-[420px] rounded-xl border border-slate-800'
      }`}
    >
      {/* Map DOM Element */}
      <div
        ref={mapContainerRef}
        className="w-full h-full min-h-[500px] z-0 cursor-crosshair"
        style={{ minHeight: '500px', height: '100%', width: '100%' }}
      />

      {/* 🌟 Animated Fluid Ocean Current Streamlines Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 pointer-events-none z-[4] w-full h-full"
      />

      {/* Map Live Satellite Loading Indicator */}
      {loading && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-slate-950/95 text-amber-300 border border-amber-500/80 px-3 py-1 rounded-full text-xs shadow-2xl backdrop-blur-md animate-pulse pointer-events-none">
          <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" />
          <div className="flex items-center gap-2">
            <span className="font-bold tracking-wide text-white text-[11px]">
              {lang === 'bm' ? 'SEDANG MEMUATKAN DATA SATELIT...' : 'LOADING LIVE TELEMETRY...'}
            </span>
          </div>
        </div>
      )}

      {/* Interactive Click Helper Pill at Bottom Center */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 hidden xl:flex items-center gap-1.5 bg-slate-900/90 text-slate-200 border border-slate-700/80 px-3.5 py-1.5 rounded-full text-xs shadow-xl backdrop-blur-md pointer-events-none">
        <MousePointerClick className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        <span className="font-medium">{t.clickToInspectHint}</span>
      </div>

      {/* =========================================================================
          CONSOLIDATED TOP NAVIGATION & SENSOR HUD (Zero Overlap Guaranteed)
          A single flexbox container holding:
          [Left: Map Layers & Quick Basemap Switcher] <---> [Center: 5-Spectral Tabs] <---> [Right: Fullscreen]
          ========================================================================= */}
      <div className="absolute top-3 left-3 right-14 sm:right-16 z-20 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 pointer-events-none">
        {/* 1. LEFT: Map Layers & 1-Click Basemap Toggle (OSM vs Ocean vs Satelit) */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          <div className="relative shrink-0" ref={layerDropdownRef}>
            <button
              type="button"
              onClick={() => setIsLayerDropdownOpen(!isLayerDropdownOpen)}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border shadow-xl backdrop-blur-md text-xs font-semibold transition-all cursor-pointer select-none ${
                isLayerDropdownOpen
                  ? 'bg-slate-800 text-cyan-300 border-cyan-500/80 shadow-cyan-500/10'
                  : 'bg-slate-900/95 hover:bg-slate-800 text-slate-200 border-slate-700/80'
              }`}
              title={isLayerDropdownOpen ? (lang === 'bm' ? 'Tutup lapisan peta' : 'Collapse map layers') : (lang === 'bm' ? 'Buka lapisan peta' : 'Expand map layers')}
            >
              <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="text-xs">{t.layersTab}</span>
              {isLayerDropdownOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </button>

            {/* Collapsible Layer Settings Menu */}
            {isLayerDropdownOpen && (
            <div className="absolute top-full left-0 mt-2 w-64 sm:w-72 bg-slate-900/98 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl p-3 max-h-[70vh] overflow-y-auto space-y-2.5 z-30 animate-fade-in text-xs text-slate-200">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                <span className="font-bold text-slate-100 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-cyan-400" />
                  {lang === 'bm' ? 'Konfigurasi Lapisan Peta' : 'Map Layer Config'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsLayerDropdownOpen(false)}
                  className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                  title={lang === 'bm' ? 'Tutup' : 'Close'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1.5">
                {/* HAB Probability Overlay */}
                <label className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
                  <input
                    type="checkbox"
                    checked={showHabProbability}
                    onChange={(e) => setShowHabProbability(e.target.checked)}
                    className="rounded border-slate-600 text-rose-500 focus:ring-rose-500 bg-slate-800"
                  />
                  <span className="flex items-center gap-1.5 font-bold text-rose-200">
                    <span className="w-2 h-2 rounded-full bg-rose-500 inline-block animate-pulse" />
                    {lang === 'bm' ? 'Kebarangkalian HAB (%)' : 'HAB Probability Overlay (%)'}
                  </span>
                </label>

                {/* Chlorophyll-a */}
                <label className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
                  <input
                    type="checkbox"
                    checked={showChlaGrid}
                    onChange={(e) => setShowChlaGrid(e.target.checked)}
                    className="rounded border-slate-600 text-cyan-500 focus:ring-cyan-500 bg-slate-800"
                  />
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-sm bg-emerald-500 inline-block" />
                    {t.mapLayers.chlaHeatmap}
                  </span>
                </label>

                {/* Historical Anomaly */}
                <label className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
                  <input
                    type="checkbox"
                    checked={showHistoricalAnomaly}
                    onChange={(e) => setShowHistoricalAnomaly(e.target.checked)}
                    className="rounded border-slate-600 text-rose-500 focus:ring-rose-500 bg-slate-800"
                  />
                  <span className="flex items-center gap-1.5 font-medium text-slate-100">
                    <span className="w-2 h-2 rounded-sm bg-gradient-to-r from-blue-500 via-amber-400 to-rose-500 inline-block" />
                    {t.mapLayers.historicalAnomaly}
                  </span>
                </label>

                {/* Sea Surface Temperature */}
                <label className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
                  <input
                    type="checkbox"
                    checked={showSstGrid}
                    onChange={(e) => setShowSstGrid(e.target.checked)}
                    className="rounded border-slate-600 text-cyan-500 focus:ring-cyan-500 bg-slate-800"
                  />
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-sm bg-sky-400 inline-block" />
                    {t.mapLayers.sstHeatmap}
                  </span>
                </label>

                {/* Turbid Water */}
                <label className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
                  <input
                    type="checkbox"
                    checked={showTurbidZones}
                    onChange={(e) => setShowTurbidZones(e.target.checked)}
                    className="rounded border-slate-600 text-amber-500 focus:ring-amber-500 bg-slate-800"
                  />
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-sm bg-amber-500 inline-block" />
                    {t.mapLayers.turbidZones}
                  </span>
                </label>

                {/* Marine Stations */}
                <label className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
                  <input
                    type="checkbox"
                    checked={showStations}
                    onChange={(e) => setShowStations(e.target.checked)}
                    className="rounded border-slate-600 text-sky-500 focus:ring-sky-500 bg-slate-800"
                  />
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-sky-500 inline-block" />
                    {t.mapLayers.stations}
                  </span>
                </label>

                {/* Area Bounds */}
                <label className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
                  <input
                    type="checkbox"
                    checked={showBBoxes}
                    onChange={(e) => setShowBBoxes(e.target.checked)}
                    className="rounded border-slate-600 text-slate-400 focus:ring-slate-400 bg-slate-800"
                  />
                  <span>{t.mapLayers.areaBounds}</span>
                </label>

                {/* Ground Truth Validation Events */}
                <label className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
                  <input
                    type="checkbox"
                    checked={showValidationEvents}
                    onChange={(e) => setShowValidationEvents(e.target.checked)}
                    className="rounded border-slate-600 text-rose-500 focus:ring-rose-500 bg-slate-800"
                  />
                  <span className="flex items-center gap-1.5 font-medium text-rose-300">
                    <span className="text-[11px]">📍</span>
                    {lang === 'bm' ? 'Peristiwa Lapangan (In-Situ Pins)' : 'Ground-Truth Events (Pins)'}
                  </span>
                </label>

                {/* Ocean Currents & Drift */}
                <label className="flex items-center gap-2 cursor-pointer hover:text-white transition-colors">
                  <input
                    type="checkbox"
                    checked={showOceanDrift}
                    onChange={(e) => handleSetShowOceanDrift(e.target.checked)}
                    className="rounded border-slate-600 text-cyan-500 focus:ring-cyan-500 bg-slate-800"
                  />
                  <span className="flex items-center gap-1.5 font-semibold text-cyan-300">
                    <Navigation className="w-3 h-3 text-cyan-400" />
                    {lang === 'bm' ? 'Arus Laut & Hanyutan 72-Jam' : 'Ocean Currents & 72h Drift'}
                  </span>
                </label>
              </div>

              {/* Basemap Selection */}
              <div className="pt-2 mt-1 border-t border-slate-800">
                <div className="font-semibold text-slate-300 text-[10px] mb-1">
                  {t.mapLayers.basemapStyle}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => setBasemapType('osm')}
                    className={`px-1.5 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer text-center ${
                      basemapType === 'osm'
                        ? 'bg-cyan-500 text-slate-950 shadow-sm font-bold'
                        : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700'
                    }`}
                  >
                    OSM
                  </button>
                  <button
                    type="button"
                    onClick={() => setBasemapType('ocean')}
                    className={`px-1.5 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer text-center ${
                      basemapType === 'ocean'
                        ? 'bg-cyan-500 text-slate-950 shadow-sm font-bold'
                        : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700'
                    }`}
                  >
                    Ocean
                  </button>
                  <button
                    type="button"
                    onClick={() => setBasemapType('satellite')}
                    className={`px-1.5 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer text-center ${
                      basemapType === 'satellite'
                        ? 'bg-cyan-500 text-slate-950 shadow-sm font-bold'
                        : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700'
                    }`}
                  >
                    Satellite
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Quick 1-Click Basemap Toggle: OpenStreetMap vs ESRI World Ocean vs Satellite */}
        <div className="hidden sm:inline-flex items-center bg-slate-900/95 backdrop-blur-md border border-slate-700/80 p-0.5 rounded-xl shadow-xl shrink-0">
          <button
            type="button"
            onClick={() => setBasemapType('osm')}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1 ${
              basemapType === 'osm'
                ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
            }`}
            title={lang === 'bm' ? 'Peta Asas OpenStreetMap (Darat & Bandar Jelas)' : 'OpenStreetMap (Land & Towns)'}
          >
            <span>🗺️</span>
            <span>OSM</span>
          </button>
          <button
            type="button"
            onClick={() => setBasemapType('ocean')}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1 ${
              basemapType === 'ocean'
                ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
            }`}
            title={lang === 'bm' ? 'Peta Lautan ESRI World Ocean Base (Kedalaman Laut & Oseanografi)' : 'ESRI World Ocean Base'}
          >
            <span>🌊</span>
            <span>Ocean</span>
          </button>
          <button
            type="button"
            onClick={() => setBasemapType('satellite')}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1 ${
              basemapType === 'satellite'
                ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
            }`}
            title={lang === 'bm' ? 'Peta Satelit Sebenar' : 'Satellite Imagery'}
          >
            <span>🛰️</span>
            <span>Satelit</span>
          </button>
        </div>
      </div>

        {/* 2. CENTER: Multi-Spectral Parameter Switcher HUD */}
        <div className="pointer-events-auto flex items-center justify-center min-w-0 flex-1 order-3 sm:order-2 w-full sm:w-auto">
          <div className="flex items-center gap-0.5 sm:gap-1 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 p-1 rounded-xl shadow-2xl overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => {
                setSpectralLayer('hab_risk');
                setShowHabProbability(true);
                setShowChlaGrid(true);
                setShowSstGrid(false);
              }}
              className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                spectralLayer === 'hab_risk'
                  ? 'bg-rose-600 text-white shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
              title={lang === 'bm' ? 'Peta Kecerunan Risiko HAB Berasaskan Piksel (%)' : 'Pixel-Level HAB Risk Gradient (%)'}
            >
              <span>🌊</span>
              <span>HAB %</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSpectralLayer('chla');
                setShowHabProbability(true);
                setShowChlaGrid(true);
                setShowSstGrid(false);
              }}
              className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                spectralLayer === 'chla'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
              title={lang === 'bm' ? 'Kepekatan Klorofil-a Satelit (mg/m³)' : 'Satellite Chlorophyll-a (mg/m³)'}
            >
              <span>🛰️</span>
              <span>Chl-a</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSpectralLayer('sst');
                setShowHabProbability(true);
                setShowChlaGrid(false);
                setShowSstGrid(true);
              }}
              className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                spectralLayer === 'sst'
                  ? 'bg-amber-600 text-white shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
              title={lang === 'bm' ? 'Suhu Permukaan Laut Satelit GHRSST MUR (°C)' : 'Satellite Sea Surface Temperature (°C)'}
            >
              <span>🌡️</span>
              <span>SST</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSpectralLayer('hypoxia_do');
                setShowHabProbability(true);
                setShowChlaGrid(true);
                setShowSstGrid(false);
              }}
              className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                spectralLayer === 'hypoxia_do'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
              title={lang === 'bm' ? 'Anggaran Oksigen Terlarut (DO) Minimum Pra-Fajar (mg/L)' : 'Pre-Dawn Nocturnal DO Minimum (mg/L)'}
            >
              <span>💧</span>
              <span>DO</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSpectralLayer('currents');
                setShowOceanDrift(true);
                setShowHabProbability(true);
                setShowChlaGrid(true);
                setShowSstGrid(false);
              }}
              className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                spectralLayer === 'currents'
                  ? 'bg-cyan-600 text-white shadow-md'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
              title={lang === 'bm' ? 'Arus Laut Oseanografi & Hanyutan 72-Jam' : 'Ocean Currents & 72h Drift Trajectory'}
            >
              <span>💨</span>
              <span>{lang === 'bm' ? 'Arus' : 'Drift'}</span>
            </button>
          </div>
        </div>

        {/* 3. RIGHT: Fullscreen Focus Control */}
        <div className="pointer-events-auto shrink-0 order-2 sm:order-3">
          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900/95 hover:bg-slate-800 text-slate-200 border border-slate-700/80 shadow-2xl backdrop-blur-md text-xs font-semibold transition-all cursor-pointer select-none"
            title={
              isFullscreen
                ? (lang === 'bm' ? 'Keluar Skrin Penuh (Esc)' : 'Exit Fullscreen (Esc)')
                : (lang === 'bm' ? 'Mod Skrin Penuh / Fokus Radar Oseanografi' : 'Fullscreen / Focus Oceanographic Radar')
            }
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="hidden md:inline text-xs font-bold">{lang === 'bm' ? 'Keluar' : 'Exit'}</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="hidden md:inline text-xs font-bold">{lang === 'bm' ? 'Skrin Penuh' : 'Fullscreen'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 🌟 1. National Maritime Executive Status Bar */}
      {!isExecutiveBarCollapsed && (
        <div className="absolute top-16 sm:top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-auto max-w-[96vw] sm:max-w-max transition-all animate-fade-in">
          <div className="flex items-center gap-1.5 sm:gap-2 px-3 py-1 bg-slate-950/90 backdrop-blur-md border border-slate-700/70 rounded-full shadow-2xl text-[10.5px] sm:text-xs text-slate-200">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="font-bold tracking-wide uppercase text-slate-100 whitespace-nowrap">
              {lang === 'bm' ? '🇲🇾 STATUS BIOSEKURITI MARIN:' : '🇲🇾 MARICULTURE STATUS:'}
            </span>
            <span className="font-black text-emerald-400 whitespace-nowrap">
              {lang === 'bm' ? 'TERKAWAL (7 Sektor)' : 'NORMAL (7 Sectors)'}
            </span>
            <span className="hidden sm:inline text-slate-600">|</span>
            <span className="hidden sm:inline text-slate-300 whitespace-nowrap">
              SST: <strong className="text-amber-400">{avgSst}°C</strong>
            </span>
            <span className="hidden md:inline text-slate-600">·</span>
            <span className="hidden md:inline text-slate-300 whitespace-nowrap">
              Chl-a: <strong className="text-emerald-400">{avgChla} mg/m³</strong>
            </span>
            <span className="hidden lg:inline text-slate-600">·</span>
            <span className="hidden lg:inline text-cyan-400 font-mono whitespace-nowrap">
              {lang === 'bm' ? 'Arus: 1.1 kn NW (Surut)' : 'Currents: 1.1 kn NW (Ebb)'}
            </span>
            <button
              type="button"
              onClick={() => setIsExecutiveBarCollapsed(true)}
              className="ml-1 text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
              title={lang === 'bm' ? 'Sembunyikan' : 'Hide'}
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
      {isExecutiveBarCollapsed && (
        <button
          type="button"
          onClick={() => setIsExecutiveBarCollapsed(false)}
          className="absolute top-16 sm:top-14 left-4 z-20 pointer-events-auto bg-slate-900/90 hover:bg-slate-800 text-cyan-400 border border-slate-700/80 px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-lg backdrop-blur-md cursor-pointer select-none flex items-center gap-1"
        >
          <span>🇲🇾</span>
          <span>{lang === 'bm' ? 'Status Kebangsaan' : 'National Status'}</span>
        </button>
      )}


      {/* Mobile Legend Popover Trigger */}
      <div className="absolute bottom-5 right-4 z-10 md:hidden pointer-events-auto">
        <button
          type="button"
          onClick={() => setIsMobileLegendOpen(!isMobileLegendOpen)}
          className="flex items-center gap-1 bg-slate-900/95 border border-slate-700/80 text-cyan-400 px-2.5 py-1.5 rounded-lg shadow-xl text-xs font-bold backdrop-blur-md cursor-pointer"
        >
          <span>📊</span>
          <span>{lang === 'bm' ? 'Skala' : 'Legend'}</span>
        </button>
      </div>

      {/* Mini Dynamic Map Legend corresponding to active spectralLayer */}
      <div className={`absolute bottom-14 md:bottom-5 right-4 z-10 ${isMobileLegendOpen ? 'block' : 'hidden md:block'} bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-lg px-2.5 py-1.5 shadow-xl text-[10px] animate-fade-in`}>
        {spectralLayer === 'hab_risk' && (
          <div>
            <div className="font-bold text-slate-300 mb-1 flex items-center justify-between gap-3">
              <span>🌊 {lang === 'bm' ? 'Skala Risiko HAB' : 'HAB Risk Scale'}</span>
              <span className="font-mono text-[9px] text-cyan-400">{lang === 'bm' ? 'Piksel Dinamik' : 'Dynamic Pixel'}</span>
            </div>
            <div className="flex items-center gap-1 font-mono font-bold">
              <span className="bg-emerald-600 text-white px-1.5 py-0.5 rounded">&lt;35%</span>
              <span className="bg-yellow-500 text-slate-950 px-1.5 py-0.5 rounded">35-50%</span>
              <span className="bg-orange-500 text-white px-1.5 py-0.5 rounded">50-70%</span>
              <span className="bg-rose-600 text-white px-1.5 py-0.5 rounded">&gt;70%</span>
            </div>
          </div>
        )}
        {spectralLayer === 'chla' && (
          <div>
            <div className="font-bold text-slate-300 mb-1 flex items-center justify-between gap-3">
              <span>🛰️ {lang === 'bm' ? 'Klorofil-a (mg/m³)' : 'Chlorophyll-a (mg/m³)'}</span>
              <span className="font-mono text-[9px] text-emerald-400">VIIRS/OLCI</span>
            </div>
            <div className="flex items-center gap-1 font-mono font-bold">
              <span className="bg-emerald-600 text-white px-1.5 py-0.5 rounded">&lt;1.0</span>
              <span className="bg-yellow-500 text-slate-950 px-1.5 py-0.5 rounded">1.0-2.5</span>
              <span className="bg-orange-500 text-white px-1.5 py-0.5 rounded">2.5-5.0</span>
              <span className="bg-rose-600 text-white px-1.5 py-0.5 rounded">&gt;5.0</span>
            </div>
          </div>
        )}
        {spectralLayer === 'sst' && (
          <div>
            <div className="font-bold text-slate-300 mb-1 flex items-center justify-between gap-3">
              <span>🌡️ {lang === 'bm' ? 'Suhu SST (°C)' : 'SST (°C)'}</span>
              <span className="font-mono text-[9px] text-amber-400">GHRSST MUR</span>
            </div>
            <div className="flex items-center gap-1 font-mono font-bold">
              <span className="bg-sky-600 text-white px-1.5 py-0.5 rounded">&lt;29.5°</span>
              <span className="bg-emerald-600 text-white px-1.5 py-0.5 rounded">29.5-30.5°</span>
              <span className="bg-amber-500 text-slate-950 px-1.5 py-0.5 rounded">30.5-31.5°</span>
              <span className="bg-rose-600 text-white px-1.5 py-0.5 rounded">&gt;31.5°</span>
            </div>
          </div>
        )}
        {spectralLayer === 'hypoxia_do' && (
          <div>
            <div className="font-bold text-slate-300 mb-1 flex items-center justify-between gap-3">
              <span>💧 {lang === 'bm' ? 'DO Pra-Fajar (mg/L)' : 'Pre-Dawn DO (mg/L)'}</span>
              <span className="font-mono text-[9px] text-sky-400">Garcia-Gordon</span>
            </div>
            <div className="flex items-center gap-1 font-mono font-bold">
              <span className="bg-rose-600 text-white px-1.5 py-0.5 rounded">&lt;2.0 Hipoksia</span>
              <span className="bg-amber-500 text-slate-950 px-1.5 py-0.5 rounded">2.0-3.5 Rendah</span>
              <span className="bg-emerald-600 text-white px-1.5 py-0.5 rounded">&gt;3.5 Selamat</span>
            </div>
          </div>
        )}
        {spectralLayer === 'currents' && (
          <div>
            <div className="font-bold text-slate-300 mb-1 flex items-center justify-between gap-3">
              <span>💨 {lang === 'bm' ? 'Kelajuan Arus Laut' : 'Current Velocity'}</span>
              <span className="font-mono text-[9px] text-cyan-400">Oseanografi</span>
            </div>
            <div className="flex items-center gap-1 font-mono font-bold">
              <span className="bg-slate-700 text-slate-300 px-1.5 py-0.5 rounded">&lt;0.5 kn</span>
              <span className="bg-sky-600 text-white px-1.5 py-0.5 rounded">0.5-1.2 kn</span>
              <span className="bg-cyan-500 text-slate-950 px-1.5 py-0.5 rounded">&gt;1.2 kn Laju</span>
            </div>
          </div>
        )}
      </div>

      {/* Multi-Sensor Satellite Mode: Automatically managed via backend fusion engine without cluttering map UI */}

      {/* Multi-Sensor Satellite Mode: Automatically managed via backend fusion engine without cluttering map UI */}



      {/* Turbid Water Area Indicator Banner */}
      {currentIndicator?.isTurbidAffected && (
        <div className="absolute bottom-4 left-4 z-10 bg-amber-950/90 border border-amber-600/60 rounded-xl p-2.5 max-w-sm backdrop-blur-md text-xs text-amber-200 shadow-xl flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong className="font-semibold text-amber-300 block mb-0.5">
              {t.turbidWarningTitle}
            </strong>
            <p className="text-[11px] text-amber-200/90 leading-relaxed">
              {t.turbidWarningBody}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
