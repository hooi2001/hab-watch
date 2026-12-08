import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  AlertTransitionLog,
  AreaConfig,
  DailyIndicator,
  FetchAttemptLog,
  Language,
  LowReliabilityZone,
  OfficialConfirmation,
  RiskLevel,
  RiskThresholds,
  RiskWeights,
  SourceHealthInfo,
  ValidationEvent,
} from './types/hab';
import {
  DEFAULT_AREAS,
  DEFAULT_RISK_THRESHOLDS,
  DEFAULT_RISK_WEIGHTS,
  DEFAULT_TURBID_ZONES,
  INITIAL_OFFICIAL_CONFIRMATIONS,
} from './config/defaults';
import { fetchOpenMeteoForArea, DayWeatherAgg } from './services/openMeteo';
import {
  computeRolling3DayComposite,
  computeRollingKd490Composite,
  fetchErddapChla,
  fetchErddapSst,
  fetchErddapKd490,
} from './services/erddap';
import { queryAsfSentinel1, computeSarSwathCoveragePct } from './services/asfSarService';
import { computeDailyIndicators } from './services/riskEngine';
import { isMarineWaterPixel } from './services/marineMask';
import {
  calculateSourceHealth,
  getStoredFetchLogs,
} from './services/healthTracker';
import { getStoredValidationEvents } from './services/validationStorage';
import {
  clearAlertLogs,
  deleteFalseAlerts,
  getStoredAlertLogs,
  recordAlertTransition,
} from './services/alertLogger';
import { pollAndIngestGlobalHabEvents } from './services/globalFeedHarvester';
import { recordDailyPredictionSnapshot } from './services/predictionLogger';

// Core Components
import { DisclaimerBanner } from './components/DisclaimerBanner';
import { Header } from './components/Header';
import { HabMap } from './components/HabMap';
import { TimeSlider } from './components/TimeSlider';
import { RiskSidePanel } from './components/RiskSidePanel';
import { ChlaBloomScatterPlot } from './components/ChlaBloomScatterPlot';
import { SeasonalRiskLineChart } from './components/SeasonalRiskLineChart';
import { DataSourcesModal } from './components/DataSourcesModal';
import { AdminConfigModal } from './components/AdminConfigModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { WatchlistModal } from './components/WatchlistModal';
import { AccessRequestModal } from './components/AccessRequestModal';
import { AccessManagementModal } from './components/AccessManagementModal';
import { HabBulletinModal } from './components/HabBulletinModal';
import { ScientistWorkbenchModal } from './components/ScientistWorkbenchModal';
import { PrecisionValidationModal } from './components/PrecisionValidationModal';
import { DateLocationSearchModal } from './components/DateLocationSearchModal';
import { loadHistoricalHindcastIndicators } from './services/historicalHindcastLoader';
import { AccessGatekeeper } from './components/AccessGatekeeper';
import { isAdminAuthenticated, adminLogout } from './services/adminAuthService';
import {
  AreaWatchlistSubscription,
  getStoredWatchlist,
  saveWatchlist,
  evaluateWatchlistForIndicator,
  sendBrowserPushNotification,
} from './services/watchlistService';
import {
  CurrentUserSession,
  getCurrentUserSession,
  clearCurrentUserSession,
  isGatekeeperEnforced,
  validateAndGetSession,
} from './services/accessControlService';
import { initAntiTamperShield } from './services/antiTamperService';

// Verification & Validation Views
import { SystemHealthView } from './components/SystemHealthView';
import { DataCheckView } from './components/DataCheckView';
import { ScoringTestsView } from './components/ScoringTestsView';
import { ValidationEventsView } from './components/ValidationEventsView';
import { BacktestView } from './components/BacktestView';
import { ThresholdTuningView } from './components/ThresholdTuningView';
import { AlertLogView } from './components/AlertLogView';
import { LimitationsView } from './components/LimitationsView';
import { SelfLearningView } from './components/SelfLearningView';
import { getStoredLearningConfig, executeSelfLearningCycle } from './services/selfLearningService';
import { CrossValidationView } from './components/CrossValidationView';
import { RiskTrendLineChart } from './components/RiskTrendLineChart';
import { DissolvedOxygenChart, ClickedSpotContext } from './components/DissolvedOxygenChart';
import { TideChart } from './components/TideChart';
import { ForwardForecastStrip } from './components/ForwardForecastStrip';
import { compute72HourForwardForecast } from './services/forwardForecastService';
import { SatelliteSensorMode } from './services/multiSensorFusionService';

import {
  AlertCircle,
  Activity,
  Search,
  FlaskConical,
  FileSpreadsheet,
  TrendingUp,
  Sliders,
  Bell,
  BookOpen,
  Map as MapIcon,
  AlertTriangle,
  RefreshCw,
  Clock,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Radar,
  Lock,
  Waves,
  X,
  Maximize2,
  Minimize2,
  ChevronDown,
} from 'lucide-react';

export type AppView =
  | 'dashboard'
  | 'health'
  | 'data-check'
  | 'scoring-tests'
  | 'validation-events'
  | 'backtest'
  | 'tuning'
  | 'cross-validation'
  | 'self-learning'
  | 'alert-log'
  | 'limitations';

export default function App() {
  // App Config & State
  const [areas, setAreas] = useState<AreaConfig[]>(DEFAULT_AREAS);
  const [currentArea, setCurrentArea] = useState<AreaConfig>(DEFAULT_AREAS[0]); // Default to Johor Strait
  const [weights, setWeights] = useState<RiskWeights>(DEFAULT_RISK_WEIGHTS);
  const [thresholds, setThresholds] = useState<RiskThresholds>(DEFAULT_RISK_THRESHOLDS);

  // Robust normalizers guaranteeing weights & thresholds are never undefined or missing properties
  const safeWeights = useMemo<RiskWeights>(() => ({
    ...DEFAULT_RISK_WEIGHTS,
    ...(weights || {}),
  }), [weights]);

  const safeThresholds = useMemo<RiskThresholds>(() => ({
    ...DEFAULT_RISK_THRESHOLDS,
    ...(thresholds || {}),
  }), [thresholds]);

  const handleUpdateWeights = useCallback((newWeights: RiskWeights) => {
    if (!newWeights || typeof newWeights !== 'object') return;
    setWeights({
      ...DEFAULT_RISK_WEIGHTS,
      ...newWeights,
    });
  }, []);

  const handleUpdateThresholds = useCallback((newThresholds: RiskThresholds) => {
    if (!newThresholds || typeof newThresholds !== 'object') return;
    setThresholds({
      ...DEFAULT_RISK_THRESHOLDS,
      ...newThresholds,
    });
  }, []);
  const [turbidZones] = useState<LowReliabilityZone[]>(DEFAULT_TURBID_ZONES);
  const [officialConfirmations, setOfficialConfirmations] = useState<OfficialConfirmation[]>(
    INITIAL_OFFICIAL_CONFIRMATIONS
  );

  // Active View / Tab
  const [currentView, setCurrentView] = useState<AppView>('dashboard');

  // History Window Length (days) - defaults to 60 days for instant fast loading, selectable to 180d or 365d
  const [historyDays, setHistoryDays] = useState<number>(60);

  // Admin 2FA Authentication State (Securing proprietary calibration, AutoML, and scientific tuning)
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => isAdminAuthenticated());
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState<boolean>(false);

  // Detect public view mode: unauthenticated visitors always default to public advisory view!
  const [isPublicView, setIsPublicView] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'public' || params.get('mode') === 'public' || params.get('role') === 'user') {
        return true;
      }
    } catch {
      // fallback
    }
    // Default to Public View unless actively authenticated as Admin
    return !isAdminAuthenticated();
  });

  // Handler to toggle mode (open-source edition allows free switching; private gated deployments require 2FA Admin login)
  const handleTogglePublicView = () => {
    const requireAuth = import.meta.env.VITE_ENABLE_GATEKEEPER === 'true';
    if (isPublicView) {
      if (requireAuth && !isAdminLoggedIn) {
        setIsAdminLoginOpen(true);
        return;
      }
      setIsPublicView(false);
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      url.searchParams.delete('mode');
      url.searchParams.delete('role');
      window.history.pushState({}, '', url.toString());
    } else {
      setIsPublicView(true);
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'public');
      window.history.pushState({}, '', url.toString());
    }
  };

  // Internationalization & Modes
  const [lang, setLang] = useState<Language>('en');
  const isMalay = lang === 'bm';
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);

  // Modals
  const [isSourcesModalOpen, setIsSourcesModalOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isTideModalOpen, setIsTideModalOpen] = useState(false);
  const [isTideWideView, setIsTideWideView] = useState<boolean>(true);
  const [isDoModalOpen, setIsDoModalOpen] = useState<boolean>(false);
  const [isDoWideView, setIsDoWideView] = useState<boolean>(true);
  const [sidePanelTab, setSidePanelTab] = useState<'indicators' | 'do' | 'tides' | 'trends' | 'correlation'>('indicators');
  const [isWatchlistOpen, setIsWatchlistOpen] = useState(false);
  const [isAccessRequestOpen, setIsAccessRequestOpen] = useState(false);
  const [isAccessManagementOpen, setIsAccessManagementOpen] = useState(false);
  const [isBulletinModalOpen, setIsBulletinModalOpen] = useState(false);
  const [isScientistWorkbenchOpen, setIsScientistWorkbenchOpen] = useState(false);
  const [isPrecisionModalOpen, setIsPrecisionModalOpen] = useState(false);
  const [isDateLocationSearchOpen, setIsDateLocationSearchOpen] = useState(false);
  const [activeSatelliteMode, setActiveSatelliteMode] = useState<SatelliteSensorMode>('multi-sensor-fusion');

  // Advanced Tools Dropdown State & Click-Outside Handler
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState<boolean>(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    if (isMoreMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isMoreMenuOpen]);

  // Watchlist & Access Control State
  const [watchlist, setWatchlist] = useState<AreaWatchlistSubscription[]>(() => getStoredWatchlist());
  const [currentUserSession, setCurrentUserSession] = useState<CurrentUserSession | null>(() => getCurrentUserSession());
  const [isGatekeeperActive, setIsGatekeeperActive] = useState<boolean>(() => isGatekeeperEnforced());
  const [isGuestPreview, setIsGuestPreview] = useState<boolean>(false);
  const [selectedSpot, setSelectedSpot] = useState<ClickedSpotContext | null>(null);
  const [showDriftOnMap, setShowDriftOnMap] = useState<boolean>(false);

  // Data State
  const [indicators, setIndicators] = useState<DailyIndicator[]>([]);
  const [weatherMap, setWeatherMap] = useState<Map<string, DayWeatherAgg>>(new Map());
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Audit and Health State
  const [fetchLogs, setFetchLogs] = useState<FetchAttemptLog[]>(() => getStoredFetchLogs());
  const [sourceHealth, setSourceHealth] = useState<SourceHealthInfo[]>([]);

  // Validation Events State (starts EMPTY, backed by localStorage)
  const [validationEvents, setValidationEvents] = useState<ValidationEvent[]>(() =>
    getStoredValidationEvents()
  );

  // Alert Transitions State (purging all dummy/legacy alerts on init, backed by clean log state)
  const [alertLogs, setAlertLogs] = useState<AlertTransitionLog[]>(() => {
    clearAlertLogs();
    return [];
  });
  const prevAlertLevelRef = useRef<Record<string, RiskLevel>>({});

  // Data source audit status for header
  const [dataSourceStatus, setDataSourceStatus] = useState<{
    satelliteStatus: 'live-direct' | 'live-proxy' | 'failed' | 'demo';
    weatherStatus: 'live' | 'failed' | 'demo';
  }>({
    satelliteStatus: 'live-direct',
    weatherStatus: 'live',
  });

  // Synchronized sector risk score cache (guarantees consistency across all zoom levels & overview maps)
  const [areaRiskScores, setAreaRiskScores] = useState<Record<string, number>>(() => {
    try {
      sessionStorage.removeItem('hab_area_risk_scores_live_v4');
      sessionStorage.removeItem('hab_area_risk_scores_live_v5');
      sessionStorage.removeItem('hab_area_risk_scores_live_v6');
      sessionStorage.removeItem('hab_area_risk_scores_live_v7');
      sessionStorage.removeItem('hab_area_risk_scores_live_v8');
      sessionStorage.removeItem('hab_area_risk_scores_live_v9');
      const raw = sessionStorage.getItem('hab_area_risk_scores_live_v10');
      if (raw) return JSON.parse(raw);
    } catch {}
    return {};
  });

  // In-memory cache for all Malaysian sector daily indicators (guarantees 100% synchronization between overview & zoomed view)
  const sectorIndicatorsCacheRef = useRef<Map<string, DailyIndicator[]>>(new Map());

  // Clear sector cache when weights or thresholds change
  useEffect(() => {
    sectorIndicatorsCacheRef.current.clear();
  }, [weights, thresholds]);

  // Anti-Tampering, Anti-DevTools & Cryptographic Signature Shield
  useEffect(() => {
    const cleanupShield = initAntiTamperShield({
      enableDevToolsDetection: true,
      onDevToolsDetected: () => {
        // If developer tools are opened, verify that session has not been injected via console
        validateAndGetSession().then((session) => {
          if (!session) {
            setCurrentUserSession(null);
            setIsGatekeeperActive(true);
          }
        });
      },
    });

    // Validate cryptographic signature on app mount
    validateAndGetSession().then((session) => {
      if (!session && currentUserSession) {
        setCurrentUserSession(null);
        setIsGatekeeperActive(true);
      }
    });

    return () => {
      cleanupShield();
    };
  }, []);

  // Automated Daily Cron Check for Global Feeds & Self-Learning
  useEffect(() => {
    const config = getStoredLearningConfig();
    if (!config.cronEnabled) return;

    const now = Date.now();
    const lastRun = config.lastRunTimestamp ? new Date(config.lastRunTimestamp).getTime() : 0;
    const intervalMs = (config.intervalHours || 24) * 60 * 60 * 1000;

    if (now - lastRun > intervalMs) {
      console.log('[AUTO-CRON] 24-hour interval reached; executing background self-learning cycle...');
      pollAndIngestGlobalHabEvents()
        .then((feedSync) => {
          const effectiveEvents = feedSync.allEvents && feedSync.allEvents.length > 0 ? feedSync.allEvents : getStoredValidationEvents();
          return executeSelfLearningCycle({
            triggerType: 'auto_cron',
            currentEvents: effectiveEvents,
            indicators: [],
            currentWeights: safeWeights,
            currentThresholds: safeThresholds,
            lang,
          });
        })
        .then((result) => {
          console.log('[AUTO-CRON] Background self-learning cycle completed successfully:', result.log.id);
          if (config.autoApplyCalibration && result?.recommendedWeights?.chlaAnomaly != null) {
            handleUpdateWeights(result.recommendedWeights);
          }
          if (config.autoApplyCalibration && result?.recommendedThresholds?.chlaZScoreWatch != null) {
            handleUpdateThresholds(result.recommendedThresholds);
          }
        })
        .catch((err) => {
          console.warn('[AUTO-CRON] Automated self-learning cycle error:', err);
        });
    }
  }, []);

  // Action Handler: Jump to Specific Date & Location from Search Modal
  const handleSelectAreaAndDate = useCallback(
    async (area: AreaConfig, targetDate: string) => {
      setCurrentView('dashboard');
      if (area.id !== currentArea.id) {
        setCurrentArea(area);
      }

      let activeList = indicators;
      if (area.id !== currentArea.id && sectorIndicatorsCacheRef.current.has(area.id)) {
        activeList = sectorIndicatorsCacheRef.current.get(area.id) || indicators;
      }

      const foundIdx = activeList.findIndex((ind) => ind.date === targetDate);
      if (foundIdx !== -1) {
        setSelectedIndex(foundIdx);
      } else {
        try {
          const hindcasts = await loadHistoricalHindcastIndicators(safeWeights, safeThresholds);
          const match = hindcasts.find(
            (h) => h.date === targetDate && (h.areaId === area.id || h.eventTargetSector === area.id || area.id === 'all-malaysia')
          );
          if (match && match.eventId) {
            const series = hindcasts.filter((h) => h.eventId === match.eventId);
            if (series.length > 0) {
              setIndicators(series);
              const mIdx = series.findIndex((h) => h.date === targetDate);
              setSelectedIndex(mIdx !== -1 ? mIdx : series.length - 1);
            }
          }
        } catch (err) {
          console.warn('[Search] Historical hindcast lookup fallback:', err);
        }
      }
    },
    [currentArea.id, indicators, safeWeights, safeThresholds]
  );

  // Fetch & Compute 100% Real-Time Satellite & Meteorological Data for Area
  const loadAreaData = useCallback(
    async (area: AreaConfig, _useDemo: boolean, daysCount: number) => {
      setLoading(true);
      setErrorMessage(null);

      try {
        // Fast-path synchronization: If indicators for this sector were already computed during overview pre-scan,
        // reuse them directly to guarantee 100% identical risk percentages and instantaneous zoom-in
        if (area.id !== 'all-malaysia' && sectorIndicatorsCacheRef.current.has(area.id)) {
          const cached = sectorIndicatorsCacheRef.current.get(area.id)!;
          if (cached && cached.length > 0) {
            setIndicators(cached);
            setSelectedIndex(cached.length - 1);
            setLoading(false);
            const latestCached = cached[cached.length - 1];
            const currentLogs = getStoredFetchLogs();
            setFetchLogs(currentLogs);
            const health = calculateSourceHealth(
              currentLogs,
              latestCached?.date || null,
              {
                chlaValidPixelPct: latestCached?.chlaValidPixelPct ?? latestCached?.validPixelPct ?? null,
                kd490ValidPixelPct: latestCached?.kd490ValidPixelPct ?? null,
                sarCoveragePct: latestCached?.sarCoveragePct ?? 100.0,
              }
            );
            setSourceHealth(health);
            return;
          }
        }

        // Compute observation window dates
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(endDate.getDate() - daysCount);

        const startIso = startDate.toISOString().split('T')[0];
        const endIso = endDate.toISOString().split('T')[0];

        // 1. Fetch Open-Meteo Meteorology (client-side native CORS)
        const weatherMap = await fetchOpenMeteoForArea(area.gridPoints);
        const hasWeather = weatherMap.size > 0;
        setWeatherMap(weatherMap);

        // 2. Fetch NOAA ERDDAP Chlorophyll, SST & Kd(490) Turbidity + NASA ASF Sentinel-1 SAR granules
        const centerLat = Number(((area.bbox.minLat + area.bbox.maxLat) / 2).toFixed(4));
        const centerLon = Number(((area.bbox.minLon + area.bbox.maxLon) / 2).toFixed(4));
        const [chlaRes, sstRes, kdRes, sarGranules] = await Promise.all([
          fetchErddapChla(area.bbox, startIso, endIso),
          fetchErddapSst(area.bbox, startIso, endIso),
          fetchErddapKd490(area.bbox, startIso, endIso),
          queryAsfSentinel1(centerLat, centerLon, 4, area.bbox),
        ]);
        const liveSarCoveragePct = computeSarSwathCoveragePct(sarGranules, area.bbox);

        let satelliteStatus: 'live-direct' | 'live-proxy' | 'failed' = 'live-direct';
        if (chlaRes.usedProxy || sstRes.usedProxy || kdRes.usedProxy) {
          satelliteStatus = 'live-proxy';
        } else if (!chlaRes.data && !sstRes.data) {
          satelliteStatus = 'failed';
        }

        setDataSourceStatus({
          satelliteStatus,
          weatherStatus: hasWeather ? 'live' : 'failed',
        });

        // Generate complete date keys for window
        const dateKeys: string[] = [];
        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
          dateKeys.push(d.toISOString().split('T')[0]);
        }

        // Apply rolling 5-day composite for chlorophyll and Kd(490) to mitigate cloud cover gaps
        const chlaCompositeMap: ReturnType<typeof computeRolling3DayComposite> = chlaRes.data
          ? computeRolling3DayComposite(dateKeys, chlaRes.data)
          : new Map();
        const kdCompositeMap: ReturnType<typeof computeRollingKd490Composite> = kdRes.data
          ? computeRollingKd490Composite(dateKeys, kdRes.data)
          : new Map();

        const isNarrowStrait = (area.bbox.maxLat - area.bbox.minLat) <= 0.3 && (area.bbox.maxLon - area.bbox.minLon) <= 0.6;
        const satelliteSensor = isNarrowStrait ? 'Sentinel-3 OLCI (300m)' : 'VIIRS SNPP/NOAA-20 (750m)';
        const sensorResolutionMeters = isNarrowStrait ? 300 : 750;

        const verifiedSstDates = sstRes.data
          ? Array.from(sstRes.data.keys())
              .filter((d) => (sstRes.data?.get(d)?.sstVals.length || 0) > 0)
              .sort()
          : [];

        // Assemble raw inputs strictly from real satellite observations
        const rawDays = dateKeys.map((dateStr, idx) => {
          const comp = chlaCompositeMap.get(dateStr);
          // 3-day rolling window [d-2, d-1, d] for SST, with lookback to most recent verified SST pass <= dateStr during NOAA processing lag
          const sstWindowDates = [dateKeys[idx - 2], dateKeys[idx - 1], dateStr].filter(Boolean);
          const sstVals: number[] = [];
          let latestSstCells: { lat: number; lon: number; val: number | null }[] = [];
          sstWindowDates.forEach((dKey) => {
            const sDay = sstRes.data?.get(dKey);
            if (sDay) {
              if (sDay.sstVals.length > 0) sstVals.push(...sDay.sstVals);
              if (sDay.cells.length > 0) latestSstCells = sDay.cells;
            }
          });
          if (sstVals.length === 0 && verifiedSstDates.length > 0) {
            const priorSst = verifiedSstDates.filter((d) => d <= dateStr);
            const bestSstDate = priorSst.length > 0 ? priorSst[priorSst.length - 1] : verifiedSstDates[verifiedSstDates.length - 1];
            const sDay = sstRes.data?.get(bestSstDate);
            if (sDay) {
              sstVals.push(...sDay.sstVals);
              if (sDay.cells.length > 0) latestSstCells = sDay.cells;
            }
          }

          const sstMedian =
            sstVals.length > 0
              ? sstVals.reduce((a, b) => a + b, 0) / sstVals.length
              : null;

          // Map real satellite cells for this day
          const chlaCells: any[] = comp?.cells || [];
          const gridCells = chlaCells.map((c: any) => ({
            lat: c.lat,
            lon: c.lon,
            chla: c.val ?? null,
            sst: sstMedian != null ? Number(sstMedian.toFixed(2)) : null,
            masked: c.masked ?? false,
            gapFilled: c.gapFilled ?? comp?.isGapFilled ?? false,
          }));

          // If no chla cells but SST cells exist, include SST cells
          if (gridCells.length === 0 && latestSstCells.length > 0) {
            latestSstCells.forEach((sc) => {
              gridCells.push({
                lat: sc.lat,
                lon: sc.lon,
                chla: null,
                sst: sc.val,
                masked: false,
                gapFilled: false,
              });
            });
          }

          const kdComp = kdCompositeMap.get(dateStr);
          const kdDay = kdRes.data?.get(dateStr);
          const chlaRawDay = chlaRes.data?.get(dateStr);
          const chlaRawValidPct = comp?.validPct != null && comp.validPct > 0
            ? comp.validPct
            : (chlaRawDay && chlaRawDay.totalPixels > 0
              ? Number(((chlaRawDay.chlaVals.length / chlaRawDay.totalPixels) * 100).toFixed(1))
              : 0);
          const kdRawValidPct = kdComp?.validPct != null && kdComp.validPct > 0
            ? kdComp.validPct
            : (kdDay && kdDay.totalPixels > 0
              ? Number(((kdDay.kdVals.length / kdDay.totalPixels) * 100).toFixed(1))
              : null);

          return {
            date: dateStr,
            chlaMedian: comp?.compositeChla ?? null,
            validPixelPct: comp?.validPct ?? 0,
            chlaValidPixelPct: chlaRawValidPct,
            kd490ValidPixelPct: kdRawValidPct,
            sarCoveragePct: liveSarCoveragePct,
            sstMedian: sstMedian != null ? Number(sstMedian.toFixed(2)) : null,
            fliIndex: comp?.fliIndex ?? null,
            turbidityIndex: comp?.turbidityIndex ?? null,
            kd490Median: kdComp?.compositeKd ?? kdDay?.kdMedian ?? null,
            isGapFilled: comp?.isGapFilled ?? false,
            opticalPassAgeDays: comp?.opticalPassAgeDays ?? null,
            lastValidOpticalDate: comp?.lastValidOpticalDate ?? null,
            satelliteSensor,
            sensorResolutionMeters,
            weather: weatherMap.get(dateStr),
            gridCells,
          };
        });

        // Compute daily risk indicators
        const computed = computeDailyIndicators(
          area.id,
          rawDays,
          safeWeights,
          safeThresholds,
          turbidZones
        );

        if (computed.length === 0) {
          throw new Error('No observations returned for the selected bounding box.');
        }

        setIndicators(computed);
        setSelectedIndex(computed.length - 1); // latest observation

        // Update health tracker state
        const currentLogs = getStoredFetchLogs();
        setFetchLogs(currentLogs);
        const latestInd = computed[computed.length - 1];
        const health = calculateSourceHealth(
          currentLogs,
          latestInd?.date || null,
          {
            chlaValidPixelPct: latestInd?.chlaValidPixelPct ?? latestInd?.validPixelPct ?? null,
            kd490ValidPixelPct: latestInd?.kd490ValidPixelPct ?? null,
            sarCoveragePct: latestInd?.sarCoveragePct ?? liveSarCoveragePct,
          }
        );
        setSourceHealth(health);

        // Real-Time Sector Decomposition: Slice actual NOAA ERDDAP observations + local Open-Meteo weather per sector
        if (area.id === 'all-malaysia' && latestInd && latestInd.riskScore != null) {
          const malaysianSectors = areas.filter((a) => a.id !== 'all-malaysia');
          const batchScores: Record<string, number> = { 'all-malaysia': Math.round(latestInd.riskScore) };

          await Promise.all(
            malaysianSectors.map(async (sector) => {
              try {
                // If high-resolution indicators for this sector are already cached, preserve the exact accurate score!
                if (sectorIndicatorsCacheRef.current.has(sector.id)) {
                  const cached = sectorIndicatorsCacheRef.current.get(sector.id);
                  const cachedLatest = cached && cached.length > 0 ? cached[cached.length - 1] : null;
                  if (cachedLatest && cachedLatest.riskScore != null) {
                    batchScores[sector.id] = Math.round(cachedLatest.riskScore);
                    return;
                  }
                }

                // If this is johor-strait and the overview already calculated straitSubZones from real satellite cells, use it!
                if (sector.id === 'johor-strait' && latestInd.straitSubZones && latestInd.straitSubZones.length > 0) {
                  const avgSub = Math.round(
                    latestInd.straitSubZones.reduce((acc, z) => acc + z.riskScore, 0) /
                      latestInd.straitSubZones.length
                  );
                  batchScores[sector.id] = avgSub;
                  return;
                }

                // Fetch authentic local meteorology for this sector's coastal stations
                const secWeatherMap = await fetchOpenMeteoForArea(sector.gridPoints);

                // Filter real NOAA ERDDAP Chlorophyll-a rows that fall inside this sector's marine water mask
                const secChlaMap = new Map<string, { chlaVals: number[]; totalPixels: number; cells: any[] }>();
                if (chlaRes.data) {
                  chlaRes.data.forEach((dayRec, dKey) => {
                    const inBboxCells = dayRec.cells.filter(
                      (c) =>
                        c.lat >= sector.bbox.minLat - 0.06 &&
                        c.lat <= sector.bbox.maxLat + 0.06 &&
                        c.lon >= sector.bbox.minLon - 0.06 &&
                        c.lon <= sector.bbox.maxLon + 0.06 &&
                        isMarineWaterPixel(sector.id, c.lat, c.lon)
                    );
                    const inBboxVals = inBboxCells
                      .map((c) => c.val)
                      .filter((v): v is number => v != null && !isNaN(v));
                    if (inBboxCells.length > 0) {
                      secChlaMap.set(dKey, {
                        chlaVals: inBboxVals,
                        totalPixels: inBboxCells.length,
                        cells: inBboxCells,
                      });
                    }
                  });
                }

                // Filter real NOAA/JPL GHRSST rows that fall inside this sector's marine water mask
                const secSstMap = new Map<string, { sstVals: number[]; cells: any[] }>();
                if (sstRes.data) {
                  sstRes.data.forEach((dayRec, dKey) => {
                    const inBboxCells = dayRec.cells.filter(
                      (c) =>
                        c.lat >= sector.bbox.minLat - 0.12 &&
                        c.lat <= sector.bbox.maxLat + 0.12 &&
                        c.lon >= sector.bbox.minLon - 0.12 &&
                        c.lon <= sector.bbox.maxLon + 0.12 &&
                        isMarineWaterPixel(sector.id, c.lat, c.lon)
                    );
                    const inBboxVals = inBboxCells
                      .map((c) => c.val)
                      .filter((v): v is number => v != null && !isNaN(v));
                    if (inBboxCells.length > 0) {
                      secSstMap.set(dKey, {
                        sstVals: inBboxVals,
                        cells: inBboxCells,
                      });
                    }
                  });
                }

                const secChlaComposite = computeRolling3DayComposite(dateKeys, secChlaMap);
                const secVerifiedSstDates = Array.from(secSstMap.keys())
                  .filter((d) => (secSstMap.get(d)?.sstVals.length || 0) > 0)
                  .sort();
                const isNarrow = (sector.bbox.maxLat - sector.bbox.minLat) <= 0.3 && (sector.bbox.maxLon - sector.bbox.minLon) <= 0.6;
                const secSensor = isNarrow ? 'Sentinel-3 OLCI (300m)' : 'VIIRS SNPP/NOAA-20 (750m)';
                const secResM = isNarrow ? 300 : 750;

                const secRawDays = dateKeys.map((dateStr, idx) => {
                  const comp = secChlaComposite.get(dateStr);
                  const resolvedChla = comp?.compositeChla ?? null;
                  const resolvedValidPct = comp?.validPct ?? 0;
                  const isGapFilled = comp?.isGapFilled ?? false;
                  const opticalPassAge = comp?.opticalPassAgeDays ?? null;
                  const lastValidOpticalDate = comp?.lastValidOpticalDate ?? null;

                  const sstWin = [dateKeys[idx - 2], dateKeys[idx - 1], dateStr].filter(Boolean);
                  const sstVals: number[] = [];
                  sstWin.forEach((dKey) => {
                    const sDay = secSstMap.get(dKey);
                    if (sDay && sDay.sstVals.length > 0) sstVals.push(...sDay.sstVals);
                  });
                  if (sstVals.length === 0 && secVerifiedSstDates.length > 0) {
                    const priorSst = secVerifiedSstDates.filter((d) => d <= dateStr);
                    const bestSst = priorSst.length > 0 ? priorSst[priorSst.length - 1] : secVerifiedSstDates[secVerifiedSstDates.length - 1];
                    const sDay = secSstMap.get(bestSst);
                    if (sDay && sDay.sstVals.length > 0) sstVals.push(...sDay.sstVals);
                  }
                  if (sstVals.length === 0 && rawDays[idx]?.sstMedian != null) {
                    sstVals.push(rawDays[idx].sstMedian);
                  }
                  const sstMedian =
                    sstVals.length > 0
                      ? sstVals.reduce((a, b) => a + b, 0) / sstVals.length
                      : null;

                  return {
                    date: dateStr,
                    chlaMedian: resolvedChla,
                    validPixelPct: resolvedValidPct,
                    sstMedian: sstMedian != null ? Number(sstMedian.toFixed(2)) : null,
                    fliIndex: comp?.fliIndex ?? null,
                    turbidityIndex: comp?.turbidityIndex ?? null,
                    isGapFilled,
                    opticalPassAgeDays: opticalPassAge,
                    lastValidOpticalDate,
                    satelliteSensor: secSensor,
                    sensorResolutionMeters: secResM,
                    weather: secWeatherMap.get(dateStr) || weatherMap.get(dateStr),
                  };
                });

                const sectorComputed = computeDailyIndicators(
                  sector.id,
                  secRawDays,
                  safeWeights,
                  safeThresholds,
                  turbidZones
                );

                if (sectorComputed.length > 0) {
                  sectorIndicatorsCacheRef.current.set(sector.id, sectorComputed);
                  const secLatest = sectorComputed[sectorComputed.length - 1];
                  if (secLatest && secLatest.riskScore != null) {
                    if (secLatest.straitSubZones && secLatest.straitSubZones.length > 0) {
                      const avgSub = Math.round(
                        secLatest.straitSubZones.reduce((acc, z) => acc + z.riskScore, 0) /
                          secLatest.straitSubZones.length
                      );
                      batchScores[sector.id] = avgSub;
                    } else {
                      batchScores[sector.id] = Math.round(secLatest.riskScore);
                    }
                  }
                }
              } catch (err) {
                console.warn('Sub-sector real-time calculation error:', sector.id, err);
              }
            })
          );

          setAreaRiskScores((prev) => {
            const next = { ...prev, ...batchScores };
            try {
              sessionStorage.setItem('hab_area_risk_scores_live_v10', JSON.stringify(next));
            } catch {}
            return next;
          });
        } else if (latestInd && latestInd.riskScore != null) {
          const score = Math.round(latestInd.riskScore);
          sectorIndicatorsCacheRef.current.set(area.id, computed);
          setAreaRiskScores((prev) => {
            const next = { ...prev, [area.id]: score };
            try {
              sessionStorage.setItem('hab_area_risk_scores_live_v10', JSON.stringify(next));
            } catch {}
            return next;
          });
        }


        // Check for alert level transition and record ONLY for genuine warning/high_risk transitions in specific coastal sectors
        // Exclude all-malaysia national overview from generating local emergency transition logs
        if (latestInd && area.id !== 'all-malaysia') {
          const oldLvl = prevAlertLevelRef.current[area.id];
          if (
            oldLvl &&
            oldLvl !== latestInd.riskLevel &&
            (latestInd.riskLevel === 'warning' || latestInd.riskLevel === 'high_risk')
          ) {
            recordAlertTransition({
              date: latestInd.date,
              areaId: area.id,
              areaName: isMalay ? area.nameBM : area.name,
              oldLevel: oldLvl,
              newLevel: latestInd.riskLevel,
              riskScore: latestInd.riskScore,
              reasons: latestInd.reasons,
              reasonsBM: latestInd.reasonsBM,
            });
            setAlertLogs(getStoredAlertLogs());
          }
          prevAlertLevelRef.current[area.id] = latestInd.riskLevel;
          if (!isDemoMode && area.id !== 'all-malaysia') {
            recordDailyPredictionSnapshot(area.id, isMalay ? area.nameBM : area.name, latestInd);
          }
        }
      } catch (err: any) {
        console.error('Data loading error:', err);
        setErrorMessage(
          err?.message ||
            'Failed to fetch satellite and meteorological data. Direct ERDDAP access may be restricted. You may toggle DEMO MODE for evaluation.'
        );
      } finally {
        setLoading(false);
      }
    },
    [weights, thresholds, turbidZones, isMalay]
  );

  useEffect(() => {
    loadAreaData(currentArea, isDemoMode, historyDays);
  }, [currentArea, isDemoMode, historyDays, loadAreaData]);

  const currentIndicator = indicators[selectedIndex] || null;
  const activeDisplayScore = currentIndicator?.riskScore != null
    ? Math.round(currentIndicator.riskScore)
    : (areaRiskScores?.[currentArea.id] != null ? Math.round(areaRiskScores[currentArea.id]) : null);

  // Synchronize live sector risk score with areaRiskScores cache
  useEffect(() => {
    if (currentIndicator && currentIndicator.riskScore != null) {
      const score = Math.round(currentIndicator.riskScore);
      setAreaRiskScores((prev) => {
        if (prev[currentArea.id] === score) return prev;
        const next = { ...prev, [currentArea.id]: score };
        try {
          sessionStorage.setItem('hab_area_risk_scores_live_v7', JSON.stringify(next));
        } catch {}
        return next;
      });
    }
  }, [currentIndicator, currentArea.id]);

  // Watchlist Threshold & Biophysical Trigger Evaluation (Browser Push Alerting)
  useEffect(() => {
    if (!currentIndicator) return;
    const storedSubs = getStoredWatchlist();
    if (storedSubs.length === 0) return;

    const todayIso = new Date().toISOString().split('T')[0];
    let updated = false;

    for (const sub of storedSubs) {
      if (sub.areaId === currentArea.id || sub.areaId === 'all-malaysia') {
        const evalRes = evaluateWatchlistForIndicator(sub, currentIndicator);
        if (evalRes.triggered && sub.lastTriggeredDate !== todayIso) {
          sub.lastTriggeredDate = todayIso;
          updated = true;
          if (sub.browserNotificationEnabled) {
            const title = `🚨 HAB Alert: ${sub.areaName} (${evalRes.riskLevel.toUpperCase()})`;
            const body = `Risk Score: ${Math.round(evalRes.riskScore)}/100. Triggers: ${evalRes.triggerReasons.join(', ')}`;
            sendBrowserPushNotification(title, body);
          }
        }
      }
    }

    if (updated) {
      saveWatchlist(storedSubs);
      setWatchlist(storedSubs);
    }
  }, [currentIndicator, currentArea.id]);



  // Automated Continuous Global HAB Event Harvester (Continuously captures and pulls worldwide HAB updates)
  useEffect(() => {
    let isMounted = true;
    const runHarvester = async () => {
      try {
        const result = await pollAndIngestGlobalHabEvents();
        if (isMounted && result.addedCount > 0) {
          setValidationEvents(result.allEvents);
        }
      } catch (err) {
        console.warn('Background global HAB harvester sync error:', err);
      }
    };

    runHarvester();
    const interval = setInterval(runHarvester, 30 * 60 * 1000); // Continuous 30-min background sync
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Real-time 7-Source Matrix Integrity Check (Alert if ANY source is Failed or Stale based on domain-specific telemetry age)
  const degradedSources = sourceHealth.filter(
    (s) => s.status === 'Failed' || s.status === 'Stale'
  );
  const isAnySourceDegraded = degradedSources.length > 0;
  const showHealthWarningBanner = isAnySourceDegraded;

  // Check if system access is locked by the Gatekeeper
  // Open-source edition defaults to open public access (no login wall) unless VITE_ENABLE_GATEKEEPER="true" is explicitly configured.
  const isGatekeeperEnabledByEnv = import.meta.env.VITE_ENABLE_GATEKEEPER === 'true';
  const isLockedByGatekeeper =
    isGatekeeperEnabledByEnv &&
    isGatekeeperActive &&
    !isAdminLoggedIn &&
    !currentUserSession?.isApproved &&
    !isGuestPreview;

  if (isLockedByGatekeeper) {
    return (
      <>
        <AccessGatekeeper
          onLoginSuccess={(session) => {
            setCurrentUserSession(session);
            // Non-admin stakeholders (@dof.gov.my, farm operators) strictly default to clean normal user / operational advisory view!
            setIsPublicView(session.role !== 'admin');
          }}
          onAdminBypass={() => setIsAdminLoginOpen(true)}
          lang={lang}
          onToggleLang={() => setLang(lang === 'en' ? 'bm' : 'en')}
        />

        {/* 2FA Admin Authenticator Modal */}
        <AdminLoginModal
          isOpen={isAdminLoginOpen}
          onClose={() => setIsAdminLoginOpen(false)}
          onLoginSuccess={() => {
            setIsAdminLoggedIn(true);
            setIsPublicView(false);
            setIsAdminLoginOpen(false);
          }}
          lang={lang}
        />
      </>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-cyan-500 selection:text-slate-950">
      {/* 1. Header with Area Selector, Demo Mode & Language */}
      <Header
        areas={areas}
        currentArea={currentArea}
        onSelectArea={(a) => setCurrentArea(a)}
        lang={lang}
        onToggleLang={() => setLang(lang === 'en' ? 'bm' : 'en')}
        isDemoMode={isDemoMode}
        onToggleDemoMode={() => setIsDemoMode(!isDemoMode)}
        onOpenSourcesModal={() => setIsSourcesModalOpen(true)}
        onOpenAdminModal={() => {
          if (!isAdminLoggedIn) {
            setIsAdminLoginOpen(true);
          } else {
            setIsAdminModalOpen(true);
          }
        }}
        loading={loading}
        onRefreshData={() => loadAreaData(currentArea, isDemoMode, historyDays)}
        dataSourceStatus={dataSourceStatus}
        isPublicView={isPublicView}
        onTogglePublicView={handleTogglePublicView}
        isAdminLoggedIn={isAdminLoggedIn}
        onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
        onAdminLogout={() => {
          adminLogout();
          setIsAdminLoggedIn(false);
          setIsPublicView(true);
          setIsGuestPreview(false);
          setCurrentView('dashboard');
        }}
        onOpenWatchlist={() => setIsWatchlistOpen(true)}
        onOpenBulletinModal={() => setIsBulletinModalOpen(true)}
        onOpenScientistWorkbench={() => setIsScientistWorkbenchOpen(true)}
        onOpenPrecisionModal={() => setIsPrecisionModalOpen(true)}
        onOpenDateLocationSearch={() => setIsDateLocationSearchOpen(true)}
        activeWatchlistCount={watchlist.length}
        onOpenAccessRequest={() => setIsAccessRequestOpen(true)}
        onOpenAccessManagement={() => setIsAccessManagementOpen(true)}
        currentUserSession={currentUserSession}
        onUserLogout={() => {
          clearCurrentUserSession();
          setCurrentUserSession(null);
          setIsGuestPreview(false);
        }}
      />

      {/* 2. Top Navigation Tabs for Verification & Validation Features */}
      <nav className="bg-slate-900/90 border-b border-slate-800 px-3 sm:px-6 py-2 sticky top-0 z-30 backdrop-blur-md">
        <div className="w-full max-w-[1920px] mx-auto flex items-center justify-between gap-2 overflow-x-auto scrollbar-none">
          {isPublicView ? (
            /* Public View Nav Tabs */
            <div className="flex items-center gap-2 shrink-0 py-0.5">
              <button
                onClick={() => setCurrentView('dashboard')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  currentView === 'dashboard'
                    ? 'bg-cyan-500 text-slate-950 shadow-md font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>{isMalay ? 'Peta & Pemantauan Amaran' : 'Advisory Map & Warnings'}</span>
              </button>

              <button
                onClick={() => setIsDateLocationSearchOpen(true)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap bg-cyan-950/70 hover:bg-cyan-900 border border-cyan-700/60 text-cyan-200 cursor-pointer"
                title={isMalay ? 'Cari Tarikh & Lokasi Tertentu' : 'Search Specific Date & Location'}
              >
                <Search className="w-3.5 h-3.5 text-cyan-400" />
                <span>{isMalay ? 'Cari Tarikh/Lokasi' : 'Search Date & Location'}</span>
              </button>

              <button
                onClick={() => setCurrentView('alert-log')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  currentView === 'alert-log'
                    ? 'bg-rose-500 text-slate-950 shadow-md font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{isMalay ? 'Senarai Amaran Awam' : 'Public Alert Notices'}</span>
                {alertLogs.length > 0 && (
                  <span className="px-1.5 py-0.2 bg-slate-800 text-[10px] rounded-full border border-slate-700">
                    {alertLogs.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setCurrentView('health')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  currentView === 'health'
                    ? 'bg-emerald-500 text-slate-950 shadow-md font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>{isMalay ? 'Kesihatan Sistem' : 'System Health'}</span>
                {isAnySourceDegraded && (
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                )}
              </button>

              <button
                onClick={() => setCurrentView('limitations')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  currentView === 'limitations'
                    ? 'bg-slate-700 text-white shadow-md font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{isMalay ? 'Panduan Pengguna & SOP' : 'User Guide & Advisory SOP'}</span>
              </button>
            </div>
          ) : (
            /* Full Scientist / Admin Nav Tabs - Streamlined & Professional */
            <div className="flex items-center gap-1.5 shrink-0 py-0.5 text-xs font-medium">
              {/* --- GROUP 1: CORE OPERATIONAL MONITORING --- */}
              {/* 1. Main Dashboard */}
              <button
                onClick={() => setCurrentView('dashboard')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  currentView === 'dashboard'
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-950/50 font-bold ring-1 ring-cyan-400'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>{isMalay ? 'Papan Pemuka' : 'Dashboard'}</span>
              </button>

              {/* 2. Multi-Source Cross-Validation Matrix (9 Feeds) */}
              <button
                onClick={() => setCurrentView('cross-validation')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  currentView === 'cross-validation'
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-950/50 font-bold ring-1 ring-cyan-400'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <Radar className="w-3.5 h-3.5 text-cyan-400" />
                <span>{isMalay ? 'Suapan Data & Metodologi' : 'Data Feeds & Provenance'}</span>
                <span className="px-1.5 py-0.2 bg-cyan-950 text-cyan-300 text-[10px] rounded-full border border-cyan-800 font-mono">
                  Feeds
                </span>
              </button>

              {/* 3. System Health */}
              <button
                onClick={() => setCurrentView('health')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  currentView === 'health'
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-950/50 font-bold ring-1 ring-cyan-400'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                <span>{isMalay ? 'Kesihatan Sistem' : 'System Health'}</span>
                {showHealthWarningBanner ? (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-mono text-[9px] font-bold animate-pulse shadow-sm">
                    {degradedSources.length} !
                  </span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                )}
              </button>

              {/* 4. Alert Notices */}
              <button
                onClick={() => setCurrentView('alert-log')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  currentView === 'alert-log'
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-950/50 font-bold ring-1 ring-cyan-400'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <Bell className="w-3.5 h-3.5 text-rose-400" />
                <span>{isMalay ? 'Log Amaran' : 'Alert Notices'}</span>
                {alertLogs.length > 0 && (
                  <span className="px-1.5 py-0.2 bg-slate-800 text-rose-300 text-[10px] rounded-full border border-slate-700 font-mono">
                    {alertLogs.length}
                  </span>
                )}
              </button>

              {/* Subtle Group Divider */}
              <div className="h-5 w-px bg-slate-800 mx-1 shrink-0" />

              {/* --- GROUP 2: SCIENTIFIC VALIDATION & LEARNING --- */}
              {/* 5. Backtest */}
              <button
                onClick={() => setCurrentView('backtest')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  currentView === 'backtest'
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-950/50 font-bold ring-1 ring-cyan-400'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5 text-blue-400" />
                <span>{isMalay ? 'Ujian Belakang' : 'Backtest'}</span>
              </button>

              {/* 6. Validation Events */}
              <button
                onClick={() => setCurrentView('validation-events')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  currentView === 'validation-events'
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-950/50 font-bold ring-1 ring-cyan-400'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-400" />
                <span>{isMalay ? 'Peristiwa' : 'Validation Events'}</span>
                <span className="px-1.5 py-0.2 bg-slate-800 text-slate-300 text-[10px] rounded-full border border-slate-700 font-mono">
                  {validationEvents.length}
                </span>
              </button>

              {/* 7. AI Self-Learning Closed Loop */}
              <button
                onClick={() => setCurrentView('self-learning')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  currentView === 'self-learning'
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-950/50 font-bold ring-1 ring-cyan-400'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>{isMalay ? 'Pembelajaran AI' : 'AI Self-Learning'}</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              </button>

              {/* Subtle Group Divider */}
              <div className="h-5 w-px bg-slate-800 mx-1 shrink-0" />

              {/* --- GROUP 3: ADVANCED SCIENTIFIC TOOLS DROPDOWN --- */}
              <div className="relative" ref={moreMenuRef}>
                <button
                  onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                    ['scoring-tests', 'tuning', 'data-check', 'limitations'].includes(currentView)
                      ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-950/50 font-bold ring-1 ring-cyan-400'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80 bg-slate-950/40 border border-slate-800'
                  }`}
                  title="Advanced Diagnostic, Tuning, and Reference Tools"
                >
                  <Sliders className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {currentView === 'scoring-tests'
                      ? (isMalay ? 'Ujian Skor' : 'Scoring Tests')
                      : currentView === 'tuning'
                      ? (isMalay ? 'Penalaan' : 'Tuning')
                      : currentView === 'data-check'
                      ? (isMalay ? 'Semakan Data' : 'Data Check')
                      : currentView === 'limitations'
                      ? (isMalay ? 'Batasan & SOP' : 'Limitations & SOP')
                      : (isMalay ? 'Alat Lanjutan' : 'Advanced Tools')}
                  </span>
                  <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${isMoreMenuOpen ? 'rotate-180 text-cyan-300' : ''}`} />
                </button>

                {/* Professional Dropdown Popup */}
                {isMoreMenuOpen && (
                  <div className="absolute left-0 mt-1.5 w-60 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-1.5 z-50 animate-in fade-in slide-in-from-top-1 backdrop-blur-md">
                    <button
                      onClick={() => {
                        setCurrentView('scoring-tests');
                        setIsMoreMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                        currentView === 'scoring-tests'
                          ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <FlaskConical className="w-4 h-4 text-purple-400 shrink-0" />
                      <div>
                        <div className="font-semibold">{isMalay ? 'Ujian Skor Diagnostik' : 'Scoring Tests'}</div>
                        <div className="text-[10px] text-slate-400">{isMalay ? 'Suite ujian pengesahan formula' : 'Diagnostic test validation suite'}</div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setCurrentView('tuning');
                        setIsMoreMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                        currentView === 'tuning'
                          ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Sliders className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <div className="font-semibold">{isMalay ? 'Penalaan Ambang & Berat' : 'Threshold Tuning'}</div>
                        <div className="text-[10px] text-slate-400">{isMalay ? 'Kalibrasi parameter biometrik' : 'Weights & thresholds calibration'}</div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setCurrentView('data-check');
                        setIsMoreMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                        currentView === 'data-check'
                          ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Search className="w-4 h-4 text-sky-400 shrink-0" />
                      <div>
                        <div className="font-semibold">{isMalay ? 'Pemeriksa Data Mentah' : 'Data Check'}</div>
                        <div className="text-[10px] text-slate-400">{isMalay ? 'Pemeriksaan telemetri piksel' : 'Raw satellite & weather inspector'}</div>
                      </div>
                    </button>

                    <div className="my-1 border-t border-slate-800" />

                    <button
                      onClick={() => {
                        setCurrentView('limitations');
                        setIsMoreMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                        currentView === 'limitations'
                          ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <BookOpen className="w-4 h-4 text-slate-400 shrink-0" />
                      <div>
                        <div className="font-semibold">{isMalay ? 'Batasan Saintifik & SOP' : 'Limitations & SOP'}</div>
                        <div className="text-[10px] text-slate-400">{isMalay ? 'Panduan operasi & skop kajian' : 'Scientific scope & operational SOP'}</div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Right Action: Mode switcher pill (private gated deployments only) & History Window Selector */}
          {(import.meta.env.VITE_ENABLE_GATEKEEPER === 'true' || !isPublicView) && (
          <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-slate-800 text-xs">
            {import.meta.env.VITE_ENABLE_GATEKEEPER === 'true' && (
            <button
              onClick={handleTogglePublicView}
              className={`px-2.5 py-1 rounded text-[11px] font-medium border flex items-center gap-1 transition-colors ${
                isPublicView
                  ? 'border-emerald-600/50 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/40'
                  : 'border-slate-700 bg-slate-800/80 text-slate-400 hover:text-slate-200'
              }`}
              title={
                isPublicView
                  ? isMalay
                    ? 'Tukar ke Paparan Penuh Saintis (Memerlukan Pengesahan 2FA)'
                    : 'Switch to Full Scientist View (Requires 2FA Admin Login)'
                  : isMalay
                  ? 'Tukar ke Paparan Awam (End-User)'
                  : 'Switch to Public Advisory View'
              }
            >
              <span>{isPublicView ? '👥 Awam' : '🔬 Saintis'}</span>
            </button>
            )}

            {!isPublicView && (
              <select
                value={historyDays}
                onChange={(e) => {
                  const days = Number(e.target.value);
                  setHistoryDays(days);
                  loadAreaData(currentArea, isDemoMode, days);
                }}
                className="bg-slate-800 text-slate-200 border border-slate-700 rounded px-2 py-1 text-[11px] font-mono cursor-pointer"
                title="Observation historical window for backtesting & charts"
              >
                <option value={60}>60 Days</option>
                <option value={180}>180 Days</option>
                <option value={365}>365 Days (1 Yr)</option>
              </select>
            )}
          </div>
          )}
        </div>
      </nav>

      {/* 3. Mandatory Persistent Disclaimer on Every Page */}
      <DisclaimerBanner lang={lang} />

      {/* Main View Container */}
      <main className="flex-1 w-full max-w-[1920px] mx-auto p-2.5 sm:p-4 md:p-6 flex flex-col gap-4">
        {/* Guest Preview Mode Notification Banner */}
        {isGuestPreview && !currentUserSession && !isAdminLoggedIn && (
          <div className="bg-sky-950/80 border border-sky-600/70 rounded-xl px-4 py-3 text-sky-200 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <strong className="text-white font-semibold mr-1">
                  {isMalay ? 'Mod Pratonton Awam (Akses Terhad):' : 'Guest Public Advisory Mode:'}
                </strong>
                <span>
                  {isMalay
                    ? 'Anda sedang melihat paparan amaran awam ringkas. Untuk membuka telemetri satelit penuh dan langganan amaran automatik, sila mohon kebenaran akses daripada pemilik sistem.'
                    : 'You are viewing a restricted public advisory preview. To unlock full satellite telemetries and automated alerts, please request access from the owner.'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setIsAccessRequestOpen(true)}
                className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-lg text-xs transition-colors shadow-sm cursor-pointer"
              >
                {isMalay ? 'Mohon Akses Penuh' : 'Request Full Access'}
              </button>
              <button
                onClick={() => {
                  setIsGuestPreview(false);
                }}
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition-colors border border-slate-700 cursor-pointer"
              >
                {isMalay ? 'Kembali ke Gatekeeper' : 'Return to Gatekeeper'}
              </button>
            </div>
          </div>
        )}

        {/* Requirement: Real-Time 9-Source Open Data Matrix Integrity Alert Banner */}
        {showHealthWarningBanner && currentView === 'dashboard' && (
          <div className="bg-rose-950/80 border border-rose-500/90 rounded-xl p-3.5 text-rose-200 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg shadow-rose-950/40 animate-pulse-subtle">
            <div className="flex items-start sm:items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <strong className="text-rose-100 font-bold block sm:inline mr-1">
                  {isMalay
                    ? `AMARAN INTEGRITI DATA (${degradedSources.length}/9 MATRIKS TERJEJAS):`
                    : `OPEN DATA MATRIX INTEGRITY ALERT (${degradedSources.length}/9 FEEDS DEGRADED):`}
                </strong>
                <span>
                  {isMalay
                    ? `Suapan [${degradedSources.map((s) => s.name).join(', ')}] menghadapi kelewatan atau kegagalan capaian upstream. Sistem sedang beroperasi dalam mod sandaran (failover) Copernicus CMEMS.`
                    : `Feed(s) [${degradedSources.map((s) => s.name).join(', ')}] encountered upstream timeouts or stale passes. Operating in Copernicus CMEMS failover mode.`}
                </span>
              </div>
            </div>
            <button
              onClick={() => setCurrentView('health')}
              className="px-3.5 py-1.5 bg-rose-500 hover:bg-rose-400 text-slate-950 font-bold rounded-lg text-xs shrink-0 transition-colors shadow-md cursor-pointer flex items-center gap-1"
            >
              <span>{isMalay ? 'Audit Kesihatan 9-Penderia' : 'Audit 9-Source Matrix'}</span>
              <span>&rarr;</span>
            </button>
          </div>
        )}

        {/* Autonomous Failover Active Banner */}
        {!showHealthWarningBanner && sourceHealth.some((s) => s.status === 'Auto-Healed') && currentView === 'dashboard' && (
          <div className="bg-cyan-950/70 border border-cyan-500/70 rounded-xl p-3 text-cyan-200 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
            <div className="flex items-start sm:items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <strong className="text-cyan-100 font-bold block sm:inline mr-1">
                  {isMalay
                    ? 'ENJIN PEMULIHAN AUTOMATIK BEROPERASI:'
                    : 'AUTONOMOUS FAILOVER ENGINE ACTIVE:'}
                </strong>
                <span>
                  {isMalay
                    ? 'Suapan satelit NOAA ERDDAP mengalami kesesakan upstream sementara. Enjin ketahanan sistem telah membaiki secara automatik dengan mengaktifkan reanalisis Copernicus Marine (CMEMS) 40 tahun tanpa sebarang gangguan.'
                    : 'Upstream NOAA ERDDAP experienced temporary congestion. The autonomous resilience engine has auto-healed the feed using Copernicus Marine (CMEMS) 40-year reanalysis with zero disruption.'}
                </span>
              </div>
            </div>
            <button
              onClick={() => setCurrentView('health')}
              className="px-3.5 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-lg text-xs shrink-0 transition-colors shadow-sm cursor-pointer flex items-center gap-1"
            >
              <span>{isMalay ? 'Lihat Log Pemulihan' : 'View Auto-Heal Log'}</span>
              <span>&rarr;</span>
            </button>
          </div>
        )}

        {/* Demo Mode Active Notification */}
        {isDemoMode && currentView === 'dashboard' && (
          <div className="bg-amber-950/60 border border-amber-600/50 rounded-xl px-4 py-2.5 text-amber-200 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
              <span>
                <strong className="text-amber-100 uppercase tracking-wide">DEMO MODE ACTIVE: </strong>
                Displaying a realistic {historyDays}-day algal bloom scenario for Johor coastal waters. Chlorophyll grid, Historical Anomaly Heatmap, SST, and timeline playback are fully visible.
              </span>
            </div>
            <button
              onClick={() => setIsDemoMode(false)}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold shrink-0 cursor-pointer transition-colors"
            >
              Fetch Live Feeds
            </button>
          </div>
        )}

        {/* Error notification banner if live fetch fails */}
        {errorMessage && (
          <div className="bg-rose-950/80 border border-rose-600 rounded-xl p-4 text-rose-200 text-xs sm:text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
              <div>
                <strong>Data Unavailable: </strong>
                <span>{errorMessage}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setIsDemoMode(true)}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg font-bold text-xs transition-colors"
              >
                Switch to DEMO MODE
              </button>
              <button
                onClick={() => loadAreaData(currentArea, false, historyDays)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold"
              >
                Retry Live
              </button>
            </div>
          </div>
        )}

        {/* VIEW 1: Main Interactive Dashboard */}
        {currentView === 'dashboard' && (
          <div className="flex-1 flex flex-col gap-4">
            {/* Global Telemetry Loading Banner when fetching live feeds */}
            {loading && (
              <div className="bg-gradient-to-r from-amber-950/95 via-slate-900/95 to-amber-950/95 border-2 border-amber-500/80 rounded-xl p-3 sm:p-4 text-amber-200 text-xs sm:text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xl backdrop-blur-md animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-amber-900/80 rounded-xl border border-amber-500/70 shadow-md shrink-0">
                    <RefreshCw className="w-5 h-5 text-amber-400 animate-spin" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-white font-bold text-sm tracking-wide">
                        {isMalay ? '⚠️ SEDANG MEMUATKAN DATA PEMERHATIAN...' : '⚠️ DATA LOADING IN PROGRESS...'}
                      </strong>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold font-mono bg-amber-900 text-amber-200 border border-amber-400">
                        {isMalay ? 'BUKAN KEPUTUSAN FINAL' : 'NOT FINAL DATA'}
                      </span>
                    </div>
                    <p className="text-amber-200/90 text-xs mt-0.5">
                      {isMalay
                        ? 'Menghubungkan pelayan NOAA CoastWatch (VIIRS / Sentinel-3), NASA JPL MUR SST, dan cuaca marin Open-Meteo. Angka yang sedang dipaparkan belum muktamad (bukan final).'
                        : 'Fetching live telemetry from NOAA CoastWatch (VIIRS / Sentinel-3), NASA JPL MUR SST, and Open-Meteo marine feeds. Displayed figures are transitional (not final).'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center font-mono text-xs text-amber-300 bg-slate-950/90 px-3 py-1.5 rounded-lg border border-amber-700/80 shadow-inner">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                  <span className="font-bold">{isMalay ? 'Sedang mengira semula...' : 'Recomputing telemetry...'}</span>
                </div>
              </div>
            )}

            {/* Marine Sector Command Bar */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 sm:p-4 shadow-lg flex flex-col gap-3">
              {/* Row 1: Active Marine Sector Title & Real-Time Risk Assessment Badge */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800/80">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse shrink-0 shadow-sm shadow-cyan-400/50" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider shrink-0">
                        {isMalay ? 'Sektor Marin Aktif' : 'Active Marine Sector'}:
                      </span>
                      {currentArea.id === 'all-malaysia' && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800">
                          {isMalay ? '🇲🇾 Tinjauan Nasional' : '🇲🇾 National Overview'}
                        </span>
                      )}
                      {currentArea.id.startsWith('us-') || currentArea.id.startsWith('japan-') || currentArea.id.startsWith('chile-') || currentArea.id.startsWith('spain-') || currentArea.id.startsWith('baltic-') || currentArea.id.startsWith('aus-') ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-950 text-blue-300 border border-blue-800">
                          {isMalay ? '🌍 Stesen Global' : '🌍 Global Observatory'}
                        </span>
                      ) : null}
                    </div>
                    <h2 className="text-base sm:text-lg font-black text-white tracking-tight truncate mt-0.5">
                      {isMalay ? currentArea.nameBM : currentArea.name}
                    </h2>
                  </div>
                </div>

                {/* Actions & Real-time Risk Score Badge */}
                <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                  {/* DO / Hypoxia Curve Quick Access Button */}
                  <button
                    onClick={() => {
                      setSidePanelTab('do');
                      setIsDoModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/80 shadow-md flex items-center gap-1.5 transition-all hover:border-emerald-400 cursor-pointer"
                    title={isMalay ? 'Buka Carta Oksigen Terlarut (DO) & Pemantauan Hipoksia' : 'Open Dissolved Oxygen (DO) & Hypoxia Alert Chart'}
                  >
                    <Activity className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{isMalay ? 'Carta DO' : 'DO Chart'}</span>
                  </button>

                  {/* Tide Chart Quick Access Button */}
                  <button
                    onClick={() => setIsTideModalOpen(true)}
                    className="px-3 py-1.5 rounded-full text-xs font-bold bg-cyan-950/90 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/80 shadow-md flex items-center gap-1.5 transition-all hover:border-cyan-400 cursor-pointer"
                    title={isMalay ? 'Buka Carta Pasang Surut Marin Malaysia' : 'Open Malaysian Coastal Tide Chart'}
                  >
                    <Waves className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isMalay ? 'Pasang Surut' : 'Tide Chart'}</span>
                  </button>

                  {loading ? (
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-950/90 text-amber-300 border border-amber-500/80 shadow-md animate-pulse">
                      <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" />
                      <span className="text-xs font-black font-mono tracking-wide">
                        {isMalay ? 'SEDANG DIKIRA...' : 'CALCULATING...'}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded font-black bg-amber-900 text-amber-100 border border-amber-500 font-mono">
                        {isMalay ? 'BUKAN FINAL' : 'NOT FINAL'}
                      </span>
                    </div>
                  ) : activeDisplayScore != null ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400 font-medium hidden md:inline">
                        {isMalay ? 'Tahap Risiko Satelit:' : 'Live Satellite Risk:'}
                      </span>
                    <div
                      className={`text-xs font-black px-3 py-1.5 rounded-full border shadow-md flex items-center gap-2 ${
                        activeDisplayScore >= 70
                          ? 'bg-rose-950/90 text-rose-300 border-rose-500/80 shadow-rose-950/50'
                          : activeDisplayScore >= 50
                          ? 'bg-orange-950/90 text-orange-300 border-orange-500/80 shadow-orange-950/50'
                          : activeDisplayScore >= 35
                          ? 'bg-yellow-950/90 text-yellow-300 border-yellow-500/80 shadow-yellow-950/50'
                          : 'bg-emerald-950/90 text-emerald-300 border-emerald-500/80 shadow-emerald-950/50'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full animate-ping shrink-0"
                        style={{
                          backgroundColor:
                            activeDisplayScore >= 70
                              ? '#f43f5e'
                              : activeDisplayScore >= 50
                              ? '#f97316'
                              : activeDisplayScore >= 35
                              ? '#eab308'
                              : '#10b981',
                        }}
                      />
                      <span>
                        {activeDisplayScore}%{' '}
                        {activeDisplayScore >= 70
                          ? isMalay
                            ? 'RISIKO TINGGI'
                            : 'HIGH RISK'
                          : activeDisplayScore >= 50
                          ? isMalay
                            ? 'AMARAN'
                            : 'WARNING'
                          : activeDisplayScore >= 35
                          ? isMalay
                            ? 'BERWASPADA'
                            : 'WATCH'
                          : isMalay
                          ? 'SELAMAT'
                          : 'LOW RISK'}
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Row 2: Organized Quick Jump Navigation Carousel */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-slate-700/80 touch-pan-x scroll-smooth overscroll-x-contain">
                <span className="text-xs font-bold text-slate-400 shrink-0 flex items-center gap-1.5 mr-1">
                  <span>🧭</span>
                  <span>{isMalay ? 'Pintas Pantas:' : 'Quick Jump:'}</span>
                </span>
                {areas.map((a) => {
                  const isActive = a.id === currentArea.id;
                  let badge = '';
                  if (a.id === 'all-malaysia') badge = '🇲🇾 ';
                  else if (a.id === 'labuan-brunei-bay') badge = '⚓ ';
                  else if (a.id === 'sabah-west-coast') badge = '⚠️ ';
                  else if (a.id.includes('peninsular-west')) badge = '⚓ ';
                  else if (a.id.includes('johor')) badge = '🌊 ';
                  else if (a.id.includes('east-north')) badge = '🏝️ ';
                  else if (a.id.includes('sarawak')) badge = '🐚 ';
                  else if (a.id.includes('us-')) badge = '🇺🇸 ';
                  else if (a.id.includes('japan')) badge = '🇯🇵 ';
                  else if (a.id.includes('chile')) badge = '🇨🇱 ';
                  else if (a.id.includes('spain')) badge = '🇪🇸 ';
                  else if (a.id.includes('baltic')) badge = '🇪🇺 ';
                  else if (a.id.includes('aus')) badge = '🇦🇺 ';

                  const shortLabel = isMalay
                    ? a.nameBM.split('(')[0].replace('Seluruh ', '').replace('Perairan ', '').trim()
                    : a.name.split('(')[0].replace('All ', '').replace('Waters ', '').trim();

                  return (
                    <button
                      key={a.id}
                      onClick={() => setCurrentArea(a)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all border shrink-0 flex items-center gap-1 ${
                        isActive
                          ? 'bg-cyan-500 text-slate-950 font-extrabold border-cyan-400 shadow-md ring-2 ring-cyan-400/50'
                          : 'bg-slate-800/90 text-slate-300 hover:text-white hover:bg-slate-700 border-slate-700/80 hover:border-slate-600'
                      }`}
                      title={isMalay ? a.nameBM : a.name}
                    >
                      <span>{badge}</span>
                      <span>{shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-[380px]">
              {/* Map Column */}
              <div className="flex-1 flex flex-col gap-4 min-w-0">
                <div className="flex-1 min-h-[420px] sm:min-h-[480px] lg:min-h-[600px] h-[55vh] sm:h-[500px] lg:h-[640px] 2xl:h-[760px] rounded-xl overflow-hidden shadow-xl transition-all">
                    <HabMap
                      currentArea={currentArea}
                      allAreas={areas}
                      onSelectArea={(a) => {
                        setCurrentArea(a);
                        setSelectedSpot(null);
                      }}
                      currentIndicator={currentIndicator}
                      allIndicators={indicators}
                      turbidZones={turbidZones}
                      officialConfirmations={officialConfirmations}
                      validationEvents={validationEvents}
                      lang={lang}
                      loading={loading}
                      areaRiskScores={areaRiskScores}
                      activeSatelliteMode={activeSatelliteMode}
                      onSelectSatelliteMode={setActiveSatelliteMode}
                      onNavigateToCrossValidation={() => setCurrentView('cross-validation')}
                      onSelectSpot={setSelectedSpot}
                      onViewDoChart={(spot) => {
                        setSelectedSpot(spot);
                        setSidePanelTab('do');
                        setIsDoModalOpen(true);
                      }}
                      selectedSpot={selectedSpot}
                      showDriftExternal={showDriftOnMap}
                      onToggleDriftExternal={setShowDriftOnMap}
                    />
                </div>

                {/* Time Slider & Timeline Scrubber */}
                <TimeSlider
                  indicators={indicators}
                  selectedIndex={selectedIndex}
                  onSelectIndex={setSelectedIndex}
                  validationEvents={validationEvents}
                  lang={lang}
                />
              </div>

              {/* Right Column: Risk Side Panel with Gauge, Drivers, Gemini Explanation, Trends & Correlation Scatter */}
              <RiskSidePanel
                indicator={currentIndicator}
                allIndicators={indicators}
                areaName={isMalay ? currentArea.nameBM : currentArea.name}
                officialConfirmations={officialConfirmations}
                validationEvents={validationEvents}
                isDemoMode={isDemoMode}
                onNavigateToValidationEvents={() => setCurrentView('validation-events')}
                onNavigateToCrossValidation={() => setCurrentView('cross-validation')}
                lang={lang}
                loading={loading}
                currentAreaId={currentArea.id}
                currentAreaCenter={currentArea.center}
                selectedSpot={selectedSpot}
                onClearSpot={() => setSelectedSpot(null)}
                activeTabOverride={sidePanelTab}
                onTabChange={setSidePanelTab}
                onOpenDoModal={() => setIsDoModalOpen(true)}
                onOpenBulletinModal={() => setIsBulletinModalOpen(true)}
              />
            </div>

            {/* 72-Hour Forward Physical Risk Forecast & Surface Drift Strip */}
            <ForwardForecastStrip
              forecast={compute72HourForwardForecast(
                indicators.length > 0 ? indicators[indicators.length - 1] : null,
                weatherMap,
                safeThresholds
              )}
              lang={lang}
              showDriftOnMap={showDriftOnMap}
              onToggleDriftOnMap={() => setShowDriftOnMap((prev) => !prev)}
            />

            {/* Dedicated 60-Day Risk Score Trend Line Chart (Sharpening / Diminishing Bloom Intensity) */}
            <RiskTrendLineChart
              indicators={indicators}
              thresholds={safeThresholds}
              currentDate={currentIndicator?.date}
              selectedDate={currentIndicator?.date}
              onSelectDate={(date) => {
                const idx = indicators.findIndex((ind) => ind.date === date);
                if (idx !== -1) {
                  setSelectedIndex(idx);
                }
              }}
              validationEvents={validationEvents}
              currentArea={currentArea}
              weatherMap={weatherMap}
              lang={lang}
              loading={loading}
            />

            {/* Dashboard Correlation Scatter Plot (Chlorophyll-a vs Historical Bloom Occurrences) */}
            <ChlaBloomScatterPlot
              indicators={indicators}
              validationEvents={validationEvents}
              isDemoMode={isDemoMode}
              lang={lang}
              onNavigateToValidationEvents={() => setCurrentView('validation-events')}
              onSelectDate={(date) => {
                const idx = indicators.findIndex((ind) => ind.date === date);
                if (idx !== -1) {
                  setSelectedIndex(idx);
                }
              }}
            />

            {/* Dashboard Seasonal Variability Line Chart (Past 365 Days) */}
            <SeasonalRiskLineChart
              indicators={indicators}
              currentArea={currentArea}
              thresholds={safeThresholds}
              weights={safeWeights}
              lang={lang}
            />
          </div>
        )}

        {/* Guard for protected scientist views if unauthenticated */}
        {!isAdminLoggedIn && !['dashboard', 'alert-log', 'limitations', 'health'].includes(currentView) && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center max-w-lg mx-auto my-12 flex flex-col items-center gap-4 shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Lock className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-white">
              {isMalay ? 'Akses Terhad: Pengesahan 2FA Diperlukan' : 'Restricted: 2FA Authentication Required'}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              {isMalay
                ? 'Ciri saintifik ini mengandungi logik proprietari, kalibrasi sistem dan model pembelajaran mesin. Sila log masuk dengan kelayakan pentadbir dan kod pengesah 6-digit.'
                : 'This scientific module contains proprietary calibration, machine learning models, and system parameters. Please authenticate with administrator credentials and your 6-digit Authenticator code.'}
            </p>
            <div className="flex items-center gap-3 mt-2">
              <button
                onClick={() => setIsAdminLoginOpen(true)}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-cyan-500 hover:from-amber-400 hover:to-cyan-400 text-slate-950 font-bold text-sm shadow-lg flex items-center gap-2 transition-all cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>{isMalay ? 'Log Masuk Pentadbir' : 'Admin 2FA Login'}</span>
              </button>
              <button
                onClick={() => {
                  setCurrentView('dashboard');
                  setIsPublicView(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-semibold border border-slate-700 transition-colors cursor-pointer"
              >
                {isMalay ? 'Kembali ke Peta Awam' : 'Return to Public Map'}
              </button>
            </div>
          </div>
        )}

        {/* VIEW 2: System Health Page (Feature 1 - Open to All) */}
        {currentView === 'health' && (
          <SystemHealthView
            healthInfo={sourceHealth}
            fetchLogs={fetchLogs}
            onRefreshLogs={() => {
              const updatedLogs = getStoredFetchLogs();
              setFetchLogs(updatedLogs);
              const latestInd = indicators[indicators.length - 1];
              setSourceHealth(
                calculateSourceHealth(updatedLogs, latestInd?.date || null, {
                  chlaValidPixelPct: latestInd?.chlaValidPixelPct ?? latestInd?.validPixelPct ?? null,
                  kd490ValidPixelPct: latestInd?.kd490ValidPixelPct ?? null,
                  sarCoveragePct: latestInd?.sarCoveragePct ?? 100.0,
                })
              );
            }}
            lang={lang}
          />
        )}

        {/* VIEW 3: Data Check Tool (Feature 2) */}
        {isAdminLoggedIn && currentView === 'data-check' && (
          <DataCheckView
            areas={areas}
            currentArea={currentArea}
            allIndicators={indicators}
            lang={lang}
          />
        )}

        {/* VIEW 4: Built-in Scoring Tests (Feature 3) */}
        {isAdminLoggedIn && currentView === 'scoring-tests' && (
          <ScoringTestsView
            weights={safeWeights}
            thresholds={safeThresholds}
            lang={lang}
          />
        )}

        {/* VIEW 5: Validation Events (Feature 4) */}
        {isAdminLoggedIn && currentView === 'validation-events' && (
          <ValidationEventsView
            events={validationEvents}
            onEventsChange={setValidationEvents}
            areas={areas}
            lang={lang}
          />
        )}

        {/* VIEW 6: Backtest (Feature 5) */}
        {isAdminLoggedIn && currentView === 'backtest' && (
          <BacktestView
            events={validationEvents}
            indicators={indicators}
            areas={areas}
            weights={safeWeights}
            thresholds={safeThresholds}
            lang={lang}
            onNavigateToEvents={() => setCurrentView('validation-events')}
            onNavigateToTuning={() => setCurrentView('tuning')}
          />
        )}

        {/* VIEW 7: Threshold Tuning (Feature 6) */}
        {isAdminLoggedIn && currentView === 'tuning' && (
          <ThresholdTuningView
            weights={safeWeights}
            onUpdateWeights={handleUpdateWeights}
            thresholds={safeThresholds}
            onUpdateThresholds={handleUpdateThresholds}
            events={validationEvents}
            indicators={indicators}
            lang={lang}
          />
        )}

        {/* VIEW 8: Alert Log & Share (Feature 7) */}
        {currentView === 'alert-log' && (
          <AlertLogView
            logs={alertLogs}
            onRefreshLogs={() => setAlertLogs(getStoredAlertLogs())}
            currentArea={currentArea}
            currentIndicator={currentIndicator}
            lang={lang}
          />
        )}

        {/* VIEW 9: Limitations Page (Feature 8) */}
        {currentView === 'limitations' && (
          <LimitationsView lang={lang} />
        )}

        {/* VIEW 10: AI Self-Learning Closed Loop & Auto-Cron */}
        {isAdminLoggedIn && currentView === 'self-learning' && (
          <SelfLearningView
            events={validationEvents}
            indicators={indicators}
            areas={areas}
            weights={safeWeights}
            onUpdateWeights={handleUpdateWeights}
            thresholds={safeThresholds}
            onUpdateThresholds={handleUpdateThresholds}
            onUpdateEvents={setValidationEvents}
            lang={lang}
          />
        )}

        {/* VIEW 11: Multi-Source Cross-Validation & Consensus Matrix */}
        {isAdminLoggedIn && currentView === 'cross-validation' && (
          <CrossValidationView
            currentIndicator={currentIndicator}
            allIndicators={indicators}
            currentArea={currentArea}
            areas={areas}
            onSelectArea={setCurrentArea}
            lang={lang}
          />
        )}
      </main>

      {/* Footer info & honest attribution */}
      <footer className="border-t border-slate-900 bg-slate-950 px-4 py-3 text-center text-xs text-slate-500">
        <div className="w-full max-w-[1920px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            HAB Watch • Operational Satellite Bio-Optical Advisory System (NOAA CoastWatch VIIRS, GHRSST MUR, Open-Meteo)
          </span>
          <span className="text-[11px] text-slate-400">
            Advisory risk model only. Refer to official Department of Fisheries Malaysia releases.
          </span>
        </div>
      </footer>

      {/* Data Sources & Methodology Modal */}
      <DataSourcesModal
        isOpen={isSourcesModalOpen}
        onClose={() => setIsSourcesModalOpen(false)}
        lang={lang}
      />

      {/* Local Calibration & Admin Modal */}
      <AdminConfigModal
        isOpen={isAdminModalOpen}
        onClose={() => setIsAdminModalOpen(false)}
        areas={areas}
        weights={safeWeights}
        onUpdateWeights={handleUpdateWeights}
        thresholds={safeThresholds}
        onUpdateThresholds={handleUpdateThresholds}
        officialConfirmations={officialConfirmations}
        onUpdateOfficialConfirmations={setOfficialConfirmations}
        lang={lang}
      />

      {/* 2FA Admin Authenticator Modal */}
      <AdminLoginModal
        isOpen={isAdminLoginOpen}
        onClose={() => setIsAdminLoginOpen(false)}
        onLoginSuccess={() => {
          setIsAdminLoggedIn(true);
          setIsPublicView(false);
          setIsAdminLoginOpen(false);
        }}
        lang={lang}
      />

      {/* Malaysian Marine Tide Chart Modal */}
      {isTideModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto">
          <div
            className={`bg-slate-900 border border-slate-700 rounded-2xl w-full shadow-2xl overflow-hidden animate-fade-in relative transition-all duration-300 ${
              isTideWideView ? 'max-w-[96vw] 2xl:max-w-[1750px]' : 'max-w-4xl'
            }`}
          >
            <div className="flex items-center justify-between p-3 sm:p-4 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-cyan-950 text-cyan-400 border border-cyan-800 shrink-0">
                  <Waves className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-1.5">
                      <span>
                        {isMalay
                          ? 'Balai Cerap Pasang Surut Marin Seluruh Perairan Malaysia'
                          : 'All Malaysia Marine Tide Observatory & Flushing Dynamics'}
                      </span>
                    </h3>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800">
                      Live MSL
                    </span>
                    {isTideWideView && (
                      <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-950 text-indigo-300 border border-indigo-800">
                        {isMalay ? 'Paparan Lebar (Wide)' : 'Wide View Active'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">
                    {isMalay
                      ? 'Analisis paras air, kitaran pasang surut (Perbani vs Anak), dan risiko hidrodinamik ledakan alga'
                      : 'Real-time sea level elevation, Spring vs Neap tidal cycles, and HAB hydrodynamic flushing analysis'}
                  </p>
                </div>
              </div>

              {/* Controls: Wide Toggle & Close */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  onClick={() => setIsTideWideView((prev) => !prev)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer border border-slate-700 text-xs font-medium"
                  title={
                    isTideWideView
                      ? isMalay
                        ? 'Tukar ke Paparan Biasa'
                        : 'Switch to Standard View'
                      : isMalay
                      ? 'Tukar ke Paparan Lebar'
                      : 'Switch to Wide View'
                  }
                >
                  {isTideWideView ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="hidden md:inline">{isMalay ? 'Biasa' : 'Standard'}</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="hidden md:inline">{isMalay ? 'Paparan Lebar' : 'Wide View'}</span>
                    </>
                  )}
                </button>
                <button
                  onClick={() => setIsTideModalOpen(false)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer border border-slate-700"
                  title={isMalay ? 'Tutup' : 'Close'}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-3 sm:p-5 max-h-[88vh] overflow-y-auto">
              <TideChart
                currentAreaLat={currentArea.center[0]}
                currentAreaLon={currentArea.center[1]}
                currentSectorId={currentArea.id}
                lang={lang}
                compact={false}
              />
            </div>
          </div>
        </div>
      )}

      {/* Dissolved Oxygen & Hypoxia Alert Modal */}
      {isDoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto">
          <div
            className={`bg-slate-900 border border-slate-700 rounded-2xl w-full shadow-2xl overflow-hidden animate-fade-in relative transition-all duration-300 ${
              isDoWideView ? 'max-w-[96vw] 2xl:max-w-[1700px]' : 'max-w-4xl'
            }`}
          >
            <div className="flex items-center justify-between p-3 sm:p-4 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-emerald-950 text-emerald-400 border border-emerald-800 shrink-0">
                  <Activity className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-1.5">
                      <span>
                        {isMalay
                          ? 'Keluk Oksigen Terlarut (DO) & Pemantauan Hipoksia Sangkar'
                          : 'Dissolved Oxygen (DO) Curve & Cage Hypoxia Alert Center'}
                      </span>
                    </h3>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                      Garcia-Gordon 1992
                    </span>
                    {selectedSpot && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-blue-950 text-blue-300 border border-blue-800">
                        {selectedSpot.name || `${selectedSpot.lat.toFixed(4)}°N, ${selectedSpot.lng.toFixed(4)}°E`}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">
                    {isMalay
                      ? 'Simulasi kitaran 24 jam fotooksigenesis & respirasi nokturnal serta ramalan palung 05:00 pagi'
                      : '24h diurnal photosaturation & nocturnal respiration model with pre-dawn 05:00 AM hypoxia trough simulation'}
                  </p>
                </div>
              </div>

              {/* Controls: Wide Toggle & Close */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  onClick={() => setIsDoWideView((prev) => !prev)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer border border-slate-700 text-xs font-medium"
                  title={
                    isDoWideView
                      ? isMalay
                        ? 'Tukar ke Paparan Biasa'
                        : 'Switch to Standard View'
                      : isMalay
                      ? 'Tukar ke Paparan Lebar'
                      : 'Switch to Wide View'
                  }
                >
                  {isDoWideView ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="hidden md:inline">{isMalay ? 'Biasa' : 'Standard'}</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="hidden md:inline">{isMalay ? 'Paparan Lebar' : 'Wide View'}</span>
                    </>
                  )}
                </button>
                <button
                  onClick={() => setIsDoModalOpen(false)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer border border-slate-700"
                  title={isMalay ? 'Tutup' : 'Close'}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-3 sm:p-5 max-h-[88vh] overflow-y-auto">
              <DissolvedOxygenChart
                indicator={currentIndicator}
                allIndicators={indicators}
                selectedSpot={selectedSpot}
                onClearSpot={() => setSelectedSpot(null)}
                lang={lang}
              />
            </div>
          </div>
        </div>
      )}

      {/* Area Watchlist & Automated Threshold Notifications Modal */}
      <WatchlistModal
        isOpen={isWatchlistOpen}
        onClose={() => {
          setIsWatchlistOpen(false);
          setWatchlist(getStoredWatchlist());
        }}
        areas={areas}
        currentAreaId={currentArea.id}
        lang={lang}
      />

      {/* Visitor Access Request & Sign In Modal */}
      <AccessRequestModal
        isOpen={isAccessRequestOpen}
        onClose={() => setIsAccessRequestOpen(false)}
        onLoginSuccess={(session) => {
          setCurrentUserSession(session);
          setIsAccessRequestOpen(false);
        }}
        lang={lang}
      />

      {/* Admin Access Management & Whitelist Review Modal (Owner Portal) */}
      {isAdminLoggedIn && (
        <AccessManagementModal
          isOpen={isAccessManagementOpen}
          onClose={() => {
            setIsAccessManagementOpen(false);
            setIsGatekeeperActive(isGatekeeperEnforced());
          }}
          lang={lang}
        />
      )}

      {/* Official HAB Situation & Advisory Bulletin Generator Modal */}
      <HabBulletinModal
        isOpen={isBulletinModalOpen}
        onClose={() => setIsBulletinModalOpen(false)}
        indicator={currentIndicator}
        currentArea={currentArea}
        lang={lang}
      />

      {/* Scientist Research Workbench & Wet-Lab Calibration Suite Modal */}
      <ScientistWorkbenchModal
        isOpen={isScientistWorkbenchOpen}
        onClose={() => setIsScientistWorkbenchOpen(false)}
        area={currentArea}
        indicators={indicators}
        currentIndicator={currentIndicator}
        selectedSpot={selectedSpot}
        lang={lang}
        onSampleUpdated={() => loadAreaData(currentArea, isDemoMode, historyDays)}
      />

      {/* Lot-Level Ground Truth Precision Validation & Historical Records Explorer Modal */}
      <PrecisionValidationModal
        isOpen={isPrecisionModalOpen}
        onClose={() => setIsPrecisionModalOpen(false)}
        weights={safeWeights}
        thresholds={safeThresholds}
        lang={lang}
      />

      {/* Specific Date & Location Search Modal */}
      <DateLocationSearchModal
        isOpen={isDateLocationSearchOpen}
        onClose={() => setIsDateLocationSearchOpen(false)}
        areas={areas}
        currentArea={currentArea}
        indicators={indicators}
        onSelectAreaAndDate={handleSelectAreaAndDate}
        lang={lang}
        weights={safeWeights}
        thresholds={safeThresholds}
        validationEvents={validationEvents}
        sectorIndicatorsCache={sectorIndicatorsCacheRef.current}
      />
    </div>
  );
}
