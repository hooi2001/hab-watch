import React, { useState, useEffect, useMemo } from 'react';
import {
  AccuracyDelta,
  AreaConfig,
  DailyIndicator,
  Language,
  LearnedJournalSource,
  RiskThresholds,
  RiskWeights,
  SelfLearningConfig,
  SelfLearningCycleLog,
  ValidationEvent,
} from '../types/hab';
import {
  executePredictAndRealignCycle,
  RealignedParametersResult,
  EventCrossCheckResult,
} from '../services/predictAndRealignService';
import {
  calculateF1Score,
  DEFAULT_PRECURSOR_DISCOVERIES,
  EnvironmentalPrecursorDiscovery,
  DEFAULT_SELF_LEARNING_CONFIG,
  executeSelfLearningCycle,
  getStoredLearnedSources,
  getStoredLearningConfig,
  getStoredLearningLogs,
  saveLearningConfig,
  saveLearningLogs,
  REGIONAL_ECOSYSTEM_PROFILES,
  runAutoMLOptimization,
  OptimizationResult,
  RegionalEcosystemProfile,
} from '../services/selfLearningService';
import { addValidationEvent } from '../services/validationStorage';
import {
  loadHistoricalHindcastIndicators,
  recomputeCachedHindcastIndicators,
  ScoredHindcastIndicator,
} from '../services/historicalHindcastLoader';
import { SatelliteHaedatMatchupView } from './SatelliteHaedatMatchupView';
import { runBacktest } from '../services/backtestEngine';
import { GLOBAL_BENCHMARK_CORPUS } from '../data/globalBenchmarkCorpus';
import { pollAndIngestGlobalHabEvents } from '../services/globalFeedHarvester';
import { DEFAULT_RISK_THRESHOLDS, DEFAULT_RISK_WEIGHTS } from '../config/defaults';
import {
  Sparkles,
  Flame,
  RefreshCw,
  Clock,
  BookOpen,
  Award,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Cpu,
  Layers,
  ExternalLink,
  Sliders,
  Database,
  ChevronRight,
  Info,
  Calendar,
  Filter,
  Zap,
  Compass,
  PlusCircle,
  FileText,
  Check,
  Target,
  Globe,
  Satellite,
} from 'lucide-react';

interface SelfLearningViewProps {
  events: ValidationEvent[];
  indicators: DailyIndicator[];
  areas: AreaConfig[];
  weights: RiskWeights;
  onUpdateWeights: (newWeights: RiskWeights) => void;
  thresholds: RiskThresholds;
  onUpdateThresholds: (newThresholds: RiskThresholds) => void;
  onUpdateEvents: (newEvents: ValidationEvent[]) => void;
  lang: Language;
}

export function SelfLearningView({
  events,
  indicators,
  areas,
  weights,
  onUpdateWeights,
  thresholds,
  onUpdateThresholds,
  onUpdateEvents,
  lang,
}: SelfLearningViewProps) {
  const isMalay = lang === 'bm';

  // Defensive fallback ensuring weights & thresholds are never undefined or missing keys
  const safeWeights: RiskWeights = useMemo(() => ({
    ...DEFAULT_RISK_WEIGHTS,
    ...(weights || {}),
  }), [weights]);

  const safeThresholds: RiskThresholds = useMemo(() => ({
    ...DEFAULT_RISK_THRESHOLDS,
    ...(thresholds || {}),
  }), [thresholds]);

  // Load real archived NOAA/ESA/ERA5 historical hindcast indicators (2014-2024)
  // so cross-check, AutoML, and self-learning evaluate real historical satellite telemetry
  // instead of only the latest 60 live days.
  const [hindcastIndicators, setHindcastIndicators] = useState<ScoredHindcastIndicator[]>([]);

  useEffect(() => {
    const cachedRescored = recomputeCachedHindcastIndicators(safeWeights, safeThresholds);
    if (cachedRescored && cachedRescored.length > 0) {
      setHindcastIndicators(cachedRescored);
      return;
    }
    loadHistoricalHindcastIndicators(safeWeights, safeThresholds)
      .then((data) => {
        if (data && data.length > 0) setHindcastIndicators(data);
      })
      .catch((err) => console.warn('[SelfLearningView] Historical hindcast load warning:', err));
  }, [safeWeights, safeThresholds]);

  const combinedIndicators: DailyIndicator[] = useMemo(() => {
    if (hindcastIndicators.length === 0) return indicators;
    return [...indicators, ...hindcastIndicators];
  }, [indicators, hindcastIndicators]);

  // Real empirical baseline summary computed directly from active events and combined live+hindcast indicators
  const currentBaselineSummary = useMemo(() => {
    return runBacktest(events, combinedIndicators, safeWeights, safeThresholds);
  }, [events, combinedIndicators, safeWeights, safeThresholds]);

  const baselineF1 = useMemo(() => {
    return calculateF1Score(currentBaselineSummary.hitRatePct, currentBaselineSummary.falseAlarmRatePct);
  }, [currentBaselineSummary]);

  // Config State
  const [config, setConfig] = useState<SelfLearningConfig>(() => getStoredLearningConfig());
  const [logs, setLogs] = useState<SelfLearningCycleLog[]>(() => getStoredLearningLogs());
  const [sources, setSources] = useState<LearnedJournalSource[]>(() => getStoredLearnedSources());

  // Running State
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [notification, setNotification] = useState<{ type: 'success' | 'info'; message: string } | null>(null);

  // Active Tab within SelfLearning: Added 'automl' and 'profiles'
  const [subTab, setSubTab] = useState<'loop' | 'realign' | 'matchup' | 'precursors' | 'automl' | 'profiles' | 'sources' | 'logs' | 'settings'>('realign');
  const [realignScope, setRealignScope] = useState<'all_verified' | 'malaysia_only'>('all_verified');
  const [isRealigning, setIsRealigning] = useState<boolean>(false);
  const [realignResult, setRealignResult] = useState<RealignedParametersResult | null>(null);

  // Whole-World HAB Training Scope: Malaysia Only vs Whole-World Global Corpus
  const [trainingCorpusScope, setTrainingCorpusScope] = useState<'malaysia_only' | 'whole_world'>('whole_world');

  // Active Training Corpus (Malaysia + UNESCO-IOC Global Benchmark Corpus)
  const activeTrainingEvents = useMemo(() => {
    if (trainingCorpusScope === 'whole_world') {
      return [...events, ...GLOBAL_BENCHMARK_CORPUS];
    }
    return events;
  }, [events, trainingCorpusScope]);

  // AutoML Optimization State
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);
  const [optProgress, setOptProgress] = useState<number>(0);
  const [autoMlResult, setAutoMlResult] = useState<OptimizationResult | null>(null);

  // Regional Ecosystem Profile State
  const [selectedProfileId, setSelectedProfileId] = useState<string>('national-unified');

  // Custom Evidence Ingestion State
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customJournal, setCustomJournal] = useState<string>('Department of Fisheries Malaysia (DOF)');
  const [customDate, setCustomDate] = useState<string>('2024-08-15');
  const [customArea, setCustomArea] = useState<string>('johor-strait');
  const [customSpecies, setCustomSpecies] = useState<string>('Karlodinium veneficum');
  const [customCellDensity, setCustomCellDensity] = useState<number>(450000);
  const [customSector, setCustomSector] = useState<'fish_cage' | 'kupang_mussel' | 'kerang_cockle' | 'wild_marine'>('fish_cage');
  const [customNotes, setCustomNotes] = useState<string>('');

  // Filter for Sources
  const [sourceTierFilter, setSourceTierFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Most recent cycle log
  const latestLog = logs.length > 0 ? logs[0] : null;
  const activePrecursors: EnvironmentalPrecursorDiscovery[] = latestLog?.precursorDiscoveries || DEFAULT_PRECURSOR_DISCOVERIES;

  // Background in-app cron simulator
  useEffect(() => {
    if (!config.cronEnabled) return;

    const interval = setInterval(() => {
      const now = Date.now();
      if (config.nextRunTimestamp) {
        const nextTime = new Date(config.nextRunTimestamp).getTime();
        if (now >= nextTime) {
          // Trigger automated background cron
          runCycle('auto_cron');
        }
      }
    }, 30000); // Check every 30s

    return () => clearInterval(interval);
  }, [config, events, indicators, weights, thresholds]);

  const handleToggleCron = (enabled: boolean) => {
    const updated = {
      ...config,
      cronEnabled: enabled,
      nextRunTimestamp: enabled
        ? new Date(Date.now() + config.intervalHours * 60 * 60 * 1000).toISOString()
        : null,
    };
    setConfig(updated);
    saveLearningConfig(updated);
    setNotification({
      type: 'info',
      message: enabled
        ? (isMalay ? 'Penjadual auto-cron diaktifkan.' : 'Auto-cron scheduler enabled.')
        : (isMalay ? 'Penjadual auto-cron dijeda.' : 'Auto-cron scheduler paused.'),
    });
    setTimeout(() => setNotification(null), 3500);
  };

  const handleUpdateInterval = (hours: number) => {
    const updated = {
      ...config,
      intervalHours: hours,
      nextRunTimestamp: config.cronEnabled
        ? new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()
        : null,
    };
    setConfig(updated);
    saveLearningConfig(updated);
  };

  const handleToggleAutoApply = (autoApply: boolean) => {
    const updated = { ...config, autoApplyCalibration: autoApply };
    setConfig(updated);
    saveLearningConfig(updated);
  };

  // Run autonomous Bayesian/multi-objective AutoML parameter search
  const handleRunAutoML = async () => {
    setIsOptimizing(true);
    setOptProgress(15);
    setAutoMlResult(null);

    // Continuous capture: Ingest newest global HAB feeds before running AutoML
    try {
      const syncRes = await pollAndIngestGlobalHabEvents();
      if (syncRes.addedCount > 0) {
        onUpdateEvents(syncRes.allEvents);
      }
    } catch (err) {
      console.warn('AutoML pre-sync global feed warning:', err);
    }

    setTimeout(() => setOptProgress(50), 300);
    setTimeout(() => setOptProgress(85), 650);

    setTimeout(async () => {
      try {
        let evalIndicators = combinedIndicators;
        if (hindcastIndicators.length === 0) {
          const loaded = await loadHistoricalHindcastIndicators(safeWeights, safeThresholds);
          if (loaded && loaded.length > 0) {
            setHindcastIndicators(loaded);
            evalIndicators = [...indicators, ...loaded];
          }
        }
        const res = runAutoMLOptimization(activeTrainingEvents, evalIndicators, safeWeights, safeThresholds);
        setOptProgress(100);
        setAutoMlResult(res);
        setIsOptimizing(false);
        setNotification({
          type: 'success',
          message: isMalay
            ? `Latihan AutoML (${trainingCorpusScope === 'whole_world' ? 'Korpus Global Dunia' : 'Data Tempatan'}) selesai! ${activeTrainingEvents.length} penanda aras, ${res.iterationsRun} gabungan diuji, skor F1 meningkat ke ${res.bestF1Score} (+${res.improvementPct}%).`
            : `AutoML Training (${trainingCorpusScope === 'whole_world' ? 'Whole-World Global Corpus' : 'Malaysia Local Data'}) completed! ${activeTrainingEvents.length} benchmarks, ${res.iterationsRun} combinations evaluated, F1 score climbed to ${res.bestF1Score} (+${res.improvementPct}%).`,
        });
        setTimeout(() => setNotification(null), 5000);
      } catch (optErr: any) {
        console.error('AutoML optimization error caught:', optErr);
        setIsOptimizing(false);
        setNotification({
          type: 'info',
          message: isMalay
            ? `Ralat semasa latihan AutoML: ${optErr?.message || 'Sila cuba lagi'}`
            : `AutoML parameter search encountered an issue: ${optErr?.message || 'Please try again'}`,
        });
      }
    }, 950);
  };

  const handleRunCrossCheckAndRealign = async () => {
    setIsRealigning(true);
    try {
      let evalIndicators = combinedIndicators;
      if (hindcastIndicators.length === 0) {
        const loaded = await loadHistoricalHindcastIndicators(safeWeights, safeThresholds);
        if (loaded && loaded.length > 0) {
          setHindcastIndicators(loaded);
          evalIndicators = [...indicators, ...loaded];
        }
      }
      const res = executePredictAndRealignCycle(evalIndicators, safeWeights, safeThresholds, realignScope);
      setRealignResult(res);
      setIsRealigning(false);
      if (config.autoApplyCalibration) {
        onUpdateWeights(res.realignedWeights);
        onUpdateThresholds(res.realignedThresholds);
      }
      setNotification({
        type: 'success',
        message: isMalay
          ? `Pemeriksaan bersilang selesai! ${res.crossCheckResults.length} peristiwa pemantauan disahkan diuji menggunakan arkib satelit sebenar (Kadar Tepat: ${res.beforeAccuracy.hitRatePct}%).`
          : `Cross-check completed against real satellite/ERA5 archives! ${res.crossCheckResults.length} events evaluated (Hit Rate: ${res.beforeAccuracy.hitRatePct}%).`,
      });
      setTimeout(() => setNotification(null), 5000);
    } catch (e: any) {
      setIsRealigning(false);
      console.error(e);
    }
  };

  const handleApplyRealigned = () => {
    if (!realignResult) return;
    onUpdateWeights(realignResult.realignedWeights);
    onUpdateThresholds(realignResult.realignedThresholds);
    setNotification({
      type: 'success',
      message: isMalay
        ? 'Pemberat dan ambang dijajar semula telah diguna pakai pada model amaran langsung!'
        : 'Realigned weights and thresholds applied to the live advisory model!',
    });
    setTimeout(() => setNotification(null), 4000);
  };

  const handleApplyAutoML = () => {
    if (!autoMlResult || !autoMlResult.bestWeights || !autoMlResult.bestThresholds) return;
    onUpdateWeights(autoMlResult.bestWeights);
    onUpdateThresholds(autoMlResult.bestThresholds);
    setNotification({
      type: 'success',
      message: isMalay
        ? 'Pemberat dan ambang optimum AutoML telah diguna pakai secara langsung pada model amaran!'
        : 'AutoML optimal weights and thresholds applied directly to the live advisory model!',
    });
    setTimeout(() => setNotification(null), 4000);
  };

  const handleApplyProfile = (profile: RegionalEcosystemProfile) => {
    if (!profile || !profile.recommendedWeights || !profile.recommendedThresholds) return;
    setSelectedProfileId(profile.id);
    onUpdateWeights(profile.recommendedWeights);
    onUpdateThresholds(profile.recommendedThresholds);
    setNotification({
      type: 'success',
      message: isMalay
        ? `Profil ekosistem "${profile.nameBM}" telah diaktifkan secara langsung!`
        : `Ecosystem profile "${profile.name}" activated directly on the model!`,
    });
    setTimeout(() => setNotification(null), 4000);
  };

  const handleIngestCustomEvidence = () => {
    if (!customTitle.trim() || !customDate) return;
    const newEv = addValidationEvent({
      date: customDate,
      lat: customArea.includes('johor') ? 1.45 : customArea.includes('peninsular-west-north') ? 5.45 : 2.15,
      lon: customArea.includes('johor') ? 103.80 : customArea.includes('peninsular-west-north') ? 100.25 : 102.35,
      area: customArea,
      type: 'red_tide',
      targetSector: customSector,
      species: customSpecies,
      cellDensity: customCellDensity,
      cellDensityUnit: 'cells/L',
      source_name: `${customJournal} (${customTitle})`,
      notes: customNotes || `Diserap secara langsung daripada laporan lapangan penyelidik/pegawai perikanan.`,
    });

    onUpdateEvents([...events, newEv]);
    setShowIngestModal(false);
    setCustomTitle('');
    setCustomNotes('');

    setNotification({
      type: 'success',
      message: isMalay
        ? 'Peristiwa lapangan berjaya diserap ke dalam repositori penentududukan asas!'
        : 'Field incident successfully ingested into the validation ground-truth registry!',
    });
    setTimeout(() => setNotification(null), 4000);
  };

  const runCycle = async (triggerType: 'manual_user' | 'auto_cron' = 'manual_user') => {
    if (isRunning) return;
    setIsRunning(true);
    setCurrentStep(1);

    try {
      // Step 1: Scan Literature & Journals
      await new Promise((r) => setTimeout(r, 700));
      setCurrentStep(2);

      // Step 2: Extract & Ingest Ground Truth from Global Feeds & Journals
      let currentEffectiveEvents = events;
      try {
        const feedSync = await pollAndIngestGlobalHabEvents();
        if (feedSync.allEvents && feedSync.allEvents.length > 0) {
          currentEffectiveEvents = feedSync.allEvents;
          onUpdateEvents(feedSync.allEvents);
        }
      } catch (e) {
        console.warn('Feed sync warning during learning cycle:', e);
      }
      await new Promise((r) => setTimeout(r, 700));
      setCurrentStep(3);

      // Step 3: Backtest & Calibrate Weights against combined live + historical satellite archive
      let evalIndicators = combinedIndicators;
      if (hindcastIndicators.length === 0) {
        const loaded = await loadHistoricalHindcastIndicators(safeWeights, safeThresholds);
        if (loaded && loaded.length > 0) {
          setHindcastIndicators(loaded);
          evalIndicators = [...indicators, ...loaded];
        }
      }
      const result = await executeSelfLearningCycle({
        triggerType,
        currentEvents: currentEffectiveEvents,
        indicators: evalIndicators,
        currentWeights: safeWeights,
        currentThresholds: safeThresholds,
        lang,
      });

      setCurrentStep(4);
      await new Promise((r) => setTimeout(r, 600));

      // Refresh local states
      onUpdateEvents(result.updatedEvents);
      if (config.autoApplyCalibration) {
        if (result?.recommendedWeights) {
          onUpdateWeights(result.recommendedWeights);
        }
        if (result?.recommendedThresholds) {
          onUpdateThresholds(result.recommendedThresholds);
        }
      }

      setLogs(getStoredLearningLogs());
      setSources(getStoredLearnedSources());
      setConfig(getStoredLearningConfig());

      const hitGain = (result.accuracyDelta.hitRateAfter - result.accuracyDelta.hitRateBefore).toFixed(1);
      setNotification({
        type: 'success',
        message: isMalay
          ? `Kitaran pembelajaran selesai! ${result.log.newEventsAdded} peristiwa baharu diserap, kadar pengesanan: ${result.accuracyDelta.hitRateAfter}%.`
          : `Learning cycle completed! ${result.log.newEventsAdded} events ingested, model hit rate: ${result.accuracyDelta.hitRateAfter}%.`,
      });
      setTimeout(() => setNotification(null), 5000);
    } catch (err) {
      console.error('Learning cycle error:', err);
    } finally {
      setIsRunning(false);
      setCurrentStep(0);
    }
  };

  const handleApplyPendingCalibration = (log: SelfLearningCycleLog) => {
    if (!log) return;
    if (log.calibratedWeights) {
      onUpdateWeights(log.calibratedWeights);
    }
    if (log.calibratedThresholds) {
      onUpdateThresholds(log.calibratedThresholds);
    }

    const updatedLogs = logs.map((l) => (l.id === log.id ? { ...l, status: 'applied' as const } : l));
    setLogs(updatedLogs);
    saveLearningLogs(updatedLogs);

    setNotification({
      type: 'success',
      message: isMalay
        ? 'Parameter empirikal yang ditentukur telah diguna pakai pada model risiko secara langsung!'
        : 'Empirically calibrated parameters applied to the live advisory model!',
    });
    setTimeout(() => setNotification(null), 4000);
  };

  // Filter sources
  const filteredSources = sources.filter((s) => {
    if (sourceTierFilter !== 'all' && s.tier !== sourceTierFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = s.title.toLowerCase().includes(q);
      const matchJournal = s.journal.toLowerCase().includes(q);
      const matchSpecies = s.speciesCovered.some((sp) => sp.toLowerCase().includes(q));
      if (!matchTitle && !matchJournal && !matchSpecies) return false;
    }
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Header Banner & Executive Overview */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/30 rounded-2xl p-5 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-3 bg-indigo-500/20 border border-indigo-400/30 rounded-xl text-indigo-400 shadow-inner">
              <Sparkles className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold text-white tracking-tight">
                  {isMalay ? 'Gelung Pembelajaran Kendiri AI' : 'AI Self-Learning Closed Loop'}
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 uppercase tracking-wider">
                  Autonomous Cron
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                {isMalay
                  ? 'Sistem menilai kajian kes in-situ daripada penerbitan berwasit (Leong et al., Lim et al.), laporan rasmi Jabatan Perikanan Malaysia, dan SEAFDEC untuk menguji keberkesanan model secara empirikal dan mencadangkan pelarasan pemberat risiko secara telus.'
                  : 'Evaluates empirical in-situ case studies from peer-reviewed literature (Leong et al., Lim et al.), Department of Fisheries Malaysia biosecurity notices, and SEAFDEC records. Compares Before vs After Backtest Hit Rates against verified ground truth to guide risk weight calibrations.'}
              </p>
            </div>
          </div>

          {/* Quick Trigger Button */}
          <div className="flex items-center gap-2.5 w-full lg:w-auto">
            <button
              onClick={() => runCycle('manual_user')}
              disabled={isRunning}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer w-full lg:w-auto ${
                isRunning
                  ? 'bg-indigo-700/60 text-indigo-200 cursor-wait'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/30 hover:scale-[1.02]'
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${isRunning ? 'animate-spin' : ''}`} />
              <span>
                {isRunning
                  ? isMalay
                    ? 'Menjalankan Pembelajaran AI...'
                    : 'Running AI Learning Cycle...'
                  : isMalay
                  ? 'Jalankan Kitaran Sekarang'
                  : 'Run Learning Cycle Now'}
              </span>
            </button>
          </div>
        </div>

        {/* Status Deck Ribbon */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-800/80">
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 font-medium">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isMalay ? 'Status Penjadual' : 'Cron Scheduler'}</span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  config.cronEnabled ? 'bg-emerald-400 animate-ping' : 'bg-slate-600'
                }`}
              />
              <span className="text-sm font-bold text-white">
                {config.cronEnabled
                  ? isMalay
                    ? `Aktif (${config.intervalHours}j)`
                    : `Active (${config.intervalHours}h)`
                  : isMalay
                  ? 'Dijeda'
                  : 'Paused'}
              </span>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 font-medium">
              <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
              <span>{isMalay ? 'Sumber Dipelajari' : 'Learned Sources'}</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-white">{sources.length}</span>
              <span className="text-[11px] text-slate-400">
                {isMalay ? 'penerbitan Q1 & DOF' : 'Q1 & Gov journals'}
              </span>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 font-medium">
              <Database className="w-3.5 h-3.5 text-purple-400" />
              <span>{isMalay ? 'Peristiwa Sah Dikesan' : 'Ground-Truth Events'}</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-white">{events.length}</span>
              <span className="text-[11px] text-purple-300 font-mono">
                {isMalay ? 'sampel' : 'in-situ samples'}
              </span>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 font-medium">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              <span>{isMalay ? 'Kadar Pengesanan (Hit Rate)' : 'Model Hit Rate'}</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-emerald-400">
                {latestLog ? `${latestLog.accuracyDelta.hitRateAfter}%` : `${currentBaselineSummary.hitRatePct}%`}
              </span>
              {latestLog && latestLog.accuracyDelta.hitRateAfter !== latestLog.accuracyDelta.hitRateBefore ? (
                <span className="text-[10px] text-emerald-300 font-bold bg-emerald-950/60 px-1 rounded border border-emerald-700/50">
                  {latestLog.accuracyDelta.hitRateAfter >= latestLog.accuracyDelta.hitRateBefore ? '+' : ''}
                  {(latestLog.accuracyDelta.hitRateAfter - latestLog.accuracyDelta.hitRateBefore).toFixed(1)}%
                </span>
              ) : (
                <span className="text-[10px] text-slate-400">
                  {isMalay ? 'garis dasar' : 'baseline'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Live Step Progress Indicator during execution */}
        {isRunning && (
          <div className="mt-4 pt-3 border-t border-indigo-500/30 bg-indigo-950/30 rounded-xl p-3 animate-pulse">
            <div className="flex items-center justify-between text-xs font-semibold text-indigo-300 mb-2">
              <span className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-indigo-400 animate-spin" />
                <span>
                  {currentStep === 1 && (isMalay ? 'Langkah 1/4: Mengimbas artikel jurnal marin (Harmful Algae, DOF, SEAFDEC)...' : 'Step 1/4: Ingesting validated literature & journals (Harmful Algae, DOF, SEAFDEC)...')}
                  {currentStep === 2 && (isMalay ? 'Langkah 2/4: Mengekstrak spesies, ketumpatan sel & data peristiwa asas...' : 'Step 2/4: Extracting species, cell densities & environmental triggers...')}
                  {currentStep === 3 && (isMalay ? 'Langkah 3/4: Melaksanakan simulasi ujian belakang merentasi set data...' : 'Step 3/4: Simulating backtest across full ground-truth dataset...')}
                  {currentStep === 4 && (isMalay ? 'Langkah 4/4: Mengoptimumkan pemberat risiko bagi meminimumkan amaran palsu...' : 'Step 4/4: Optimizing risk weights & logging scientific rationale...')}
                </span>
              </span>
              <span className="font-mono">{currentStep * 25}%</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-indigo-400 h-1.5 transition-all duration-500 rounded-full"
                style={{ width: `${currentStep * 25}%` }}
              />
            </div>
          </div>
        )}

        {/* Notification Toast */}
        {notification && (
          <div
            className={`mt-4 p-3 rounded-xl text-xs font-semibold flex items-center justify-between shadow-md transition-all ${
              notification.type === 'success'
                ? 'bg-emerald-950/80 border border-emerald-500/60 text-emerald-200'
                : 'bg-indigo-950/80 border border-indigo-500/60 text-indigo-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{notification.message}</span>
            </div>
            <button
              onClick={() => setNotification(null)}
              className="text-slate-400 hover:text-white text-xs px-2 cursor-pointer"
            >
              &times;
            </button>
          </div>
        )}
      </div>

      {/* 2. Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-2">
        <button
          onClick={() => setSubTab('realign')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'realign'
              ? 'bg-cyan-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Target className="w-3.5 h-3.5 text-cyan-300" />
          <span>{isMalay ? 'Uji Silang & Jajar Semula' : 'Cross-Check & Auto-Realign'}</span>
          <span className="px-1.5 py-0.2 bg-cyan-500/20 text-cyan-300 rounded text-[10px] font-mono">
            Closed-Loop
          </span>
        </button>

        <button
          onClick={() => setSubTab('matchup')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'matchup'
              ? 'bg-sky-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Satellite className="w-3.5 h-3.5 text-sky-300" />
          <span>{isMalay ? 'Satelit vs. HAEDAT' : 'Satellite vs. HAEDAT'}</span>
          <span className="px-1.5 py-0.2 bg-sky-500/20 text-sky-300 rounded text-[10px] font-mono">
            Matchup
          </span>
        </button>
        <button
          onClick={() => setSubTab('loop')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'loop'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isMalay ? 'Gambar Rajah Gelung & Impak Penalaan' : 'Feedback Loop & Calibration Impact'}</span>
        </button>

        <button
          onClick={() => setSubTab('precursors')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'precursors'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Flame className="w-3.5 h-3.5 text-amber-400" />
          <span>{isMalay ? 'Mangkin & Peramal Ledakan' : 'Environmental Catalysts & Precursors'}</span>
          <span className="px-1.5 py-0.2 bg-amber-500/20 text-amber-300 rounded text-[10px] font-mono">
            {activePrecursors.length}
          </span>
        </button>

        <button
          onClick={() => setSubTab('automl')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'automl'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          <span>{isMalay ? 'Pengoptimum AutoML' : 'AutoML Optimizer'}</span>
          <span className="px-1.5 py-0.2 bg-amber-500/20 text-amber-300 rounded text-[10px] font-mono">
            F1-Max
          </span>
        </button>

        <button
          onClick={() => setSubTab('profiles')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'profiles'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Compass className="w-3.5 h-3.5 text-emerald-400" />
          <span>{isMalay ? 'Profil Ekosistem Serantau' : 'Regional Ecosystem Profiles'}</span>
          <span className="px-1.5 py-0.2 bg-slate-800 rounded-full text-[10px] text-slate-300">
            {REGIONAL_ECOSYSTEM_PROFILES.length}
          </span>
        </button>

        <button
          onClick={() => setSubTab('sources')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'sources'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>{isMalay ? 'Pangkalan Jurnal Disahkan' : 'Validated Literature Registry'}</span>
          <span className="px-1.5 py-0.2 bg-slate-800 rounded-full text-[10px] text-slate-300">
            {sources.length}
          </span>
        </button>

        <button
          onClick={() => setSubTab('logs')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'logs'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>{isMalay ? 'Log Kitaran Pembelajaran' : 'Learning Cycle Audit Trail'}</span>
          <span className="px-1.5 py-0.2 bg-slate-800 rounded-full text-[10px] text-slate-300">
            {logs.length}
          </span>
        </button>

        <button
          onClick={() => setSubTab('settings')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            subTab === 'settings'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>{isMalay ? 'Konfigurasi Auto-Cron' : 'Cron & Governance Settings'}</span>
        </button>
      </div>

      {/* 3. SUB-TAB 1: Closed-Loop Architecture Diagram & Calibration Impact */}
      {subTab === 'loop' && (
        <div className="flex flex-col gap-6">
          {/* Visual Closed-Loop Pipeline Diagram */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
            <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
              <Layers className="w-4 h-4 text-indigo-400" />
              <span>{isMalay ? 'Arkitektur Gelung Tertutup Pembelajaran AI' : 'AI Self-Learning Closed-Loop Architecture'}</span>
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 relative">
              {/* Stage 1 */}
              <div className="bg-slate-950 border border-indigo-900/60 rounded-xl p-3.5 flex flex-col justify-between relative group hover:border-indigo-500 transition-colors">
                <div>
                  <div className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 text-xs font-bold flex items-center justify-center mb-2">
                    1
                  </div>
                  <h3 className="text-xs font-bold text-white">
                    {isMalay ? 'Pengimbasan Jurnal & Suapan' : 'Literature Harvesting'}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {isMalay
                      ? 'AI mengimbas jurnal berwasit (Q1) & pekeliling DOF Malaysia secara berkala melalui auto-cron.'
                      : 'Scheduled cron queries peer-reviewed journals, DOF bulletins, and SEAFDEC records.'}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-800/80 text-[10px] text-indigo-300 font-mono flex items-center gap-1">
                  <BookOpen className="w-3 h-3" />
                  <span>Harmful Algae • DOF</span>
                </div>
              </div>

              {/* Stage 2 */}
              <div className="bg-slate-950 border border-indigo-900/60 rounded-xl p-3.5 flex flex-col justify-between relative group hover:border-indigo-500 transition-colors">
                <div>
                  <div className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 text-xs font-bold flex items-center justify-center mb-2">
                    2
                  </div>
                  <h3 className="text-xs font-bold text-white">
                    {isMalay ? 'Pengekstrakan Bukti' : 'Evidence Extraction'}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {isMalay
                      ? 'Mengekstrak spesies (Karlodinium, Margalefidinium), kiraan ketumpatan sel, kedalaman dan punca cetusan.'
                      : 'Extracts causative species, in-situ cell densities, trigger lag times, and DOIs.'}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-800/80 text-[10px] text-purple-300 font-mono flex items-center gap-1">
                  <Database className="w-3 h-3" />
                  <span>Species & Cells/L</span>
                </div>
              </div>

              {/* Stage 3 */}
              <div className="bg-slate-950 border border-indigo-900/60 rounded-xl p-3.5 flex flex-col justify-between relative group hover:border-indigo-500 transition-colors">
                <div>
                  <div className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 text-xs font-bold flex items-center justify-center mb-2">
                    3
                  </div>
                  <h3 className="text-xs font-bold text-white">
                    {isMalay ? 'Pengayaan Data Sebenar' : 'Dataset Ingestion'}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {isMalay
                      ? 'Peristiwa disahkan diserap secara automatik ke dalam repositori penentududukan dan peta interaktif.'
                      : 'Merges verified historical bloom incidents into ground-truth validation events.'}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-800/80 text-[10px] text-sky-300 font-mono flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Auto Deduplicated</span>
                </div>
              </div>

              {/* Stage 4 */}
              <div className="bg-slate-950 border border-indigo-900/60 rounded-xl p-3.5 flex flex-col justify-between relative group hover:border-indigo-500 transition-colors">
                <div>
                  <div className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 text-xs font-bold flex items-center justify-center mb-2">
                    4
                  </div>
                  <h3 className="text-xs font-bold text-white">
                    {isMalay ? 'Simulasi Ujian Belakang' : 'Backtest Evaluation'}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {isMalay
                      ? 'Menguji model satelit terhadap peristiwa sebenar untuk mengira kadar kejayaan dan amaran palsu.'
                      : 'Runs rigorous lead-time backtest matrix evaluating Hit Rate vs False Alarm Rate.'}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-800/80 text-[10px] text-emerald-300 font-mono flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" />
                  <span>Hit Rate & FAR</span>
                </div>
              </div>

              {/* Stage 5 */}
              <div className="bg-slate-950 border border-indigo-900/60 rounded-xl p-3.5 flex flex-col justify-between relative group hover:border-indigo-500 transition-colors">
                <div>
                  <div className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 text-xs font-bold flex items-center justify-center mb-2">
                    5
                  </div>
                  <h3 className="text-xs font-bold text-white">
                    {isMalay ? 'Penalaan Kendiri Parameter' : 'Self-Calibration'}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {isMalay
                      ? 'Mengoptimumkan pemberat angin/hujan/SST dan mengemas kini model amaran awal secara langsung.'
                      : 'Auto-calibrates driver weights to elevate system precision and scientific credibility.'}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-800/80 text-[10px] text-amber-300 font-mono flex items-center gap-1">
                  <Sliders className="w-3 h-3" />
                  <span>Tuned Weights</span>
                </div>
              </div>
            </div>
          </div>

          {/* Model Accuracy Delta & Parameter Calibration Evolution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left Card: Accuracy Before vs After */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>{isMalay ? 'Metrik Ketepatan Sebelum vs Selepas Penalaan' : 'Accuracy Delta: Before vs After Calibration'}</span>
                  </h3>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {latestLog ? new Date(latestLog.timestamp).toLocaleDateString() : 'Active baseline'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Hit Rate */}
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                    <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      {isMalay ? 'Kadar Pengesanan (Hit Rate)' : 'Hit Rate (Recall)'}
                    </div>
                    {latestLog ? (
                      <>
                        <div className="flex items-center justify-center gap-1.5 mt-2">
                          <span className="text-xs text-slate-400 line-through">
                            {latestLog.accuracyDelta.hitRateBefore}%
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-500" />
                          <span className="text-base font-extrabold text-emerald-400">
                            {latestLog.accuracyDelta.hitRateAfter}%
                          </span>
                        </div>
                        <div className="mt-1 text-[10px] text-emerald-300 font-bold bg-emerald-950/60 py-0.5 rounded">
                          {latestLog.accuracyDelta.hitRateAfter >= latestLog.accuracyDelta.hitRateBefore ? '+' : ''}
                          {(latestLog.accuracyDelta.hitRateAfter - latestLog.accuracyDelta.hitRateBefore).toFixed(1)}% {isMalay ? 'Perubahan' : 'Delta'}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-center gap-1.5 mt-2">
                          <span className="text-base font-extrabold text-emerald-400">
                            {currentBaselineSummary.hitRatePct}%
                          </span>
                        </div>
                        <div className="mt-1 text-[10px] text-slate-400 bg-slate-900 py-0.5 rounded">
                          {isMalay ? 'Garis Dasar Semasa' : 'Current Baseline'}
                        </div>
                      </>
                    )}
                  </div>

                  {/* False Alarm Rate */}
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                    <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      {isMalay ? 'Kadar Amaran Palsu' : 'False Alarm Rate'}
                    </div>
                    {latestLog ? (
                      <>
                        <div className="flex items-center justify-center gap-1.5 mt-2">
                          <span className="text-xs text-slate-400 line-through">
                            {latestLog.accuracyDelta.falseAlarmBefore}%
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-500" />
                          <span className="text-base font-extrabold text-sky-400">
                            {latestLog.accuracyDelta.falseAlarmAfter}%
                          </span>
                        </div>
                        <div className="mt-1 text-[10px] text-sky-300 font-bold bg-sky-950/60 py-0.5 rounded">
                          {latestLog.accuracyDelta.falseAlarmAfter <= latestLog.accuracyDelta.falseAlarmBefore ? '-' : '+'}
                          {Math.abs(latestLog.accuracyDelta.falseAlarmAfter - latestLog.accuracyDelta.falseAlarmBefore).toFixed(1)}% {isMalay ? 'Amaran Palsu' : 'False Alarms'}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-center gap-1.5 mt-2">
                          <span className="text-base font-extrabold text-sky-400">
                            {currentBaselineSummary.falseAlarmRatePct}%
                          </span>
                        </div>
                        <div className="mt-1 text-[10px] text-slate-400 bg-slate-900 py-0.5 rounded">
                          {isMalay ? 'Garis Dasar Semasa' : 'Current Baseline'}
                        </div>
                      </>
                    )}
                  </div>

                  {/* F1 Detection Score */}
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                    <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      F1 Harmonized Score
                    </div>
                    {latestLog ? (
                      <>
                        <div className="flex items-center justify-center gap-1.5 mt-2">
                          <span className="text-xs text-slate-400 line-through">
                            {latestLog.accuracyDelta.f1ScoreBefore.toFixed(2)}
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-500" />
                          <span className="text-base font-extrabold text-indigo-400">
                            {latestLog.accuracyDelta.f1ScoreAfter.toFixed(2)}
                          </span>
                        </div>
                        <div className="mt-1 text-[10px] text-indigo-300 font-bold bg-indigo-950/60 py-0.5 rounded">
                          {latestLog.accuracyDelta.f1ScoreAfter >= latestLog.accuracyDelta.f1ScoreBefore ? '+' : ''}
                          {(latestLog.accuracyDelta.f1ScoreAfter - latestLog.accuracyDelta.f1ScoreBefore).toFixed(2)} F1
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-center gap-1.5 mt-2">
                          <span className="text-base font-extrabold text-indigo-400">
                            {baselineF1.toFixed(2)}
                          </span>
                        </div>
                        <div className="mt-1 text-[10px] text-slate-400 bg-slate-900 py-0.5 rounded">
                          {isMalay ? 'Garis Dasar Semasa' : 'Current Baseline'}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* AI Scientific Rationale box */}
                <div className="mt-4 p-3 bg-slate-950/80 border border-indigo-900/40 rounded-xl text-xs text-slate-300">
                  <div className="flex items-center gap-1.5 text-indigo-400 font-bold mb-1">
                    <Info className="w-3.5 h-3.5" />
                    <span>{isMalay ? 'Rasional Saintifik Penentukuran' : 'Calibration Scientific Rationale'}:</span>
                  </div>
                  <p className="italic text-slate-300 leading-relaxed">
                    "{latestLog ? (
                      isMalay
                        ? latestLog.scientificRationaleBM || latestLog.scientificRationale
                        : latestLog.scientificRationale || latestLog.scientificRationaleBM
                    ) : (
                      isMalay
                        ? 'Tiada kitaran penalaan AI dijalankan lagi. Tekan butang "Jalankan Kitaran Sekarang" untuk memulakan analisis perbandingan parameter berasaskan rekod lapangan in-situ.'
                        : 'No calibration cycle has been executed yet. Click "Run Learning Cycle Now" to test advisory calibrations against ground-truth events.'
                    )}"
                  </p>
                </div>
              </div>

              {latestLog && latestLog.status === 'pending_approval' && (
                <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-xs text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <span>{isMalay ? 'Menunggu kelulusan saintis marin' : 'Awaiting marine scientist approval'}</span>
                  </span>
                  <button
                    onClick={() => handleApplyPendingCalibration(latestLog)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                  >
                    {isMalay ? 'Luluskan & Guna Pakai Penalaan' : 'Approve & Apply to Live Model'}
                  </button>
                </div>
              )}
            </div>

            {/* Right Card: Parameter Shift Weights */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
              <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
                <Sliders className="w-4 h-4 text-amber-400" />
                <span>{isMalay ? 'Evolusi Pemberat Risiko Berasaskan Bukti' : 'Calibrated Risk Driver Weights'}</span>
              </h3>

              <div className="flex flex-col gap-3 text-xs">
                {/* Chlorophyll */}
                <div>
                  <div className="flex justify-between font-semibold mb-1">
                    <span className="text-slate-300">{isMalay ? 'Anomali Klorofil-a (Z-Score)' : 'Chlorophyll-a Anomaly'}</span>
                    <span className="font-mono text-cyan-400">{safeWeights.chlaAnomaly}%</span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div className="bg-cyan-500 h-2 rounded-full" style={{ width: `${safeWeights.chlaAnomaly}%` }} />
                  </div>
                </div>

                {/* Wind Stagnation */}
                <div>
                  <div className="flex justify-between font-semibold mb-1">
                    <span className="text-slate-300">{isMalay ? 'Genangan Angin (Stratifikasi)' : 'Wind Stagnation (Stratification)'}</span>
                    <span className="font-mono text-indigo-400">{safeWeights.windStagnation}%</span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div className="bg-indigo-500 h-2 rounded-full" style={{ width: `${safeWeights.windStagnation}%` }} />
                  </div>
                </div>

                {/* Rainfall Runoff */}
                <div>
                  <div className="flex justify-between font-semibold mb-1">
                    <span className="text-slate-300">{isMalay ? 'Larian Air Hujan (Nutrien)' : 'Rainfall Runoff (Nutrient Pulses)'}</span>
                    <span className="font-mono text-sky-400">{safeWeights.rainfallRunoff}%</span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div className="bg-sky-500 h-2 rounded-full" style={{ width: `${safeWeights.rainfallRunoff}%` }} />
                  </div>
                </div>

                {/* SST Anomaly */}
                <div>
                  <div className="flex justify-between font-semibold mb-1">
                    <span className="text-slate-300">{isMalay ? 'Suhu Permukaan Laut (SST)' : 'Sea Surface Temperature Anomaly'}</span>
                    <span className="font-mono text-amber-400">{safeWeights.sstAnomaly}%</span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div className="bg-amber-500 h-2 rounded-full" style={{ width: `${safeWeights.sstAnomaly}%` }} />
                  </div>
                </div>

                {/* 3-Day Growth */}
                <div>
                  <div className="flex justify-between font-semibold mb-1">
                    <span className="text-slate-300">{isMalay ? 'Kadar Pertumbuhan 3-Hari' : '3-Day Chlorophyll Growth Rate'}</span>
                    <span className="font-mono text-purple-400">{safeWeights.chla3DayGrowth}%</span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div className="bg-purple-500 h-2 rounded-full" style={{ width: `${safeWeights.chla3DayGrowth}%` }} />
                  </div>
                </div>
              </div>

              {/* Thresholds Display */}
              <div className="mt-4 pt-3 border-t border-slate-800 grid grid-cols-3 gap-2 text-center">
                <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                  <div className="text-[10px] text-amber-400 font-bold uppercase">Watch</div>
                  <div className="text-xs font-mono text-white mt-0.5">{safeThresholds.chlaZScoreWatch}σ</div>
                </div>
                <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                  <div className="text-[10px] text-orange-400 font-bold uppercase">Warning</div>
                  <div className="text-xs font-mono text-white mt-0.5">{safeThresholds.chlaZScoreWarning}σ</div>
                </div>
                <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                  <div className="text-[10px] text-rose-400 font-bold uppercase">High Risk</div>
                  <div className="text-xs font-mono text-white mt-0.5">{safeThresholds.chlaZScoreHighRisk}σ</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB: Predict, Cross-Check & Realignment Engine */}
      {subTab === 'realign' && (
        <div className="flex flex-col gap-6 animate-fade-in">
          {/* Header Action Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 flex items-center gap-1.5">
                    <ShieldCheck className="w-3 h-3 text-cyan-400" />
                    <span>Real-World Closed-Loop Verification</span>
                  </span>
                </div>
                <h2 className="text-lg font-bold text-white tracking-tight">
                  {isMalay ? 'Ramal, Periksa Bersilang & Jajar Semula Parameter' : 'Predict, Cross-Check & Auto-Realign Engine'}
                </h2>
                <p className="text-xs text-slate-400 max-w-2xl leading-relaxed mt-1">
                  {isMalay
                    ? 'Model membuat ramalan pada tingkap pra-kejadian, membandingkan ketepatan ramalan dengan peristiwa lapangan yang disahkan oleh agensi pemantauan antarabangsa (Japan FRA, USA NOAA/FWC, DOF Malaysia, Singapore SFA). Jika ramalan tidak tepat (missed atau false alarm), algoritma menjajarkan semula pemberat secara automatik.'
                    : 'The model predicts over the pre-event window, cross-checks its prediction against verified field reports from active monitoring systems (Japan FRA, USA NOAA/FWC, DOF Malaysia, Singapore SFA). If inaccurate (miss or false alarm), it automatically realigns the parameter weights.'}
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                <select
                  value={realignScope}
                  onChange={(e) => setRealignScope(e.target.value as any)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-200 text-xs font-semibold"
                >
                  <option value="all_verified">
                    {isMalay ? 'Semua Agensi Sah (Jepun, AS, Malaysia)' : 'All Verified Systems (Japan, USA, MYS)'}
                  </option>
                  <option value="malaysia_only">
                    {isMalay ? 'Agensi Malaysia Sahaja (DOF & SFA)' : 'Malaysia Coastal Only (DOF & SFA)'}
                  </option>
                </select>

                <button
                  onClick={handleRunCrossCheckAndRealign}
                  disabled={isRealigning}
                  className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer shadow-lg shadow-cyan-950/50 transition-all"
                >
                  <RefreshCw className={`w-4 h-4 ${isRealigning ? 'animate-spin' : ''}`} />
                  <span>{isRealigning ? (isMalay ? 'Menjajarkan Semula...' : 'Cross-Checking...') : (isMalay ? 'Jalankan Pemeriksaan & Penjajaran Semula' : 'Run Cross-Check & Realign')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Realignment Summary (If executed) */}
          {realignResult && (
            <div className="p-5 rounded-2xl bg-slate-900 border border-cyan-500/50 space-y-4 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider block">
                    {isMalay ? 'Hasil Penjajaran Semula Parameter' : 'Parameter Realignment Results'}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    Executed at {new Date(realignResult.appliedAt).toLocaleTimeString()} MYT
                  </span>
                </div>

                <button
                  onClick={handleApplyRealigned}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isMalay ? 'Terapkan Parameter Ini ke Model Langsung' : 'Apply Realigned Parameters to Live Model'}</span>
                </button>
              </div>

              {/* Accuracy Delta Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Kadar Tepat (Hit Rate)</div>
                  <div className="text-xl font-black font-mono mt-0.5">
                    <span className="text-slate-400">{realignResult.beforeAccuracy.hitRatePct}%</span>
                    <span className="mx-2 text-slate-500">&rarr;</span>
                    <span className="text-emerald-400">{realignResult.afterAccuracy.hitRatePct}%</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Amaran Palsu (False Alarm)</div>
                  <div className="text-xl font-black font-mono mt-0.5">
                    <span className="text-slate-400">{realignResult.beforeAccuracy.falseAlarmPct}%</span>
                    <span className="mx-2 text-slate-500">&rarr;</span>
                    <span className="text-cyan-400">{realignResult.afterAccuracy.falseAlarmPct}%</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Skor F1 Gabungan</div>
                  <div className="text-xl font-black font-mono mt-0.5">
                    <span className="text-slate-400">{realignResult.beforeAccuracy.f1Score}</span>
                    <span className="mx-2 text-slate-500">&rarr;</span>
                    <span className="text-emerald-400">{realignResult.afterAccuracy.f1Score}</span>
                  </div>
                </div>
              </div>

              {/* Weight Comparison Grid */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                  {isMalay ? 'Peralihan Pemberat Model (Sebelum vs Selepas Penjajaran Semula):' : 'Model Weight Realignment Shift (Before vs Realigned):'}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
                  <div className="p-2 rounded bg-slate-900 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Chl-a Anomaly</div>
                    <div className="font-bold text-slate-200">
                      {realignResult.previousWeights.chlaAnomaly}% &rarr; <strong className="text-cyan-300">{realignResult.realignedWeights.chlaAnomaly}%</strong>
                    </div>
                  </div>
                  <div className="p-2 rounded bg-slate-900 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Wind Stagnation</div>
                    <div className="font-bold text-slate-200">
                      {realignResult.previousWeights.windStagnation}% &rarr; <strong className="text-amber-300">{realignResult.realignedWeights.windStagnation}%</strong>
                    </div>
                  </div>
                  <div className="p-2 rounded bg-slate-900 border border-slate-800">
                    <div className="text-[10px] text-slate-400">SST Anomaly</div>
                    <div className="font-bold text-slate-200">
                      {realignResult.previousWeights.sstAnomaly}% &rarr; <strong className="text-rose-300">{realignResult.realignedWeights.sstAnomaly}%</strong>
                    </div>
                  </div>
                  <div className="p-2 rounded bg-slate-900 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Rainfall Runoff</div>
                    <div className="font-bold text-slate-200">
                      {realignResult.previousWeights.rainfallRunoff}% &rarr; <strong className="text-teal-300">{realignResult.realignedWeights.rainfallRunoff}%</strong>
                    </div>
                  </div>
                  <div className="p-2 rounded bg-slate-900 border border-slate-800">
                    <div className="text-[10px] text-slate-400">3-Day Growth</div>
                    <div className="font-bold text-slate-200">
                      {realignResult.previousWeights.chla3DayGrowth}% &rarr; <strong className="text-indigo-300">{realignResult.realignedWeights.chla3DayGrowth}%</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Realignment Rationale */}
              <div className="p-3 rounded-lg bg-cyan-950/30 border border-cyan-800/50 text-xs text-cyan-200 leading-relaxed font-sans">
                <strong>{isMalay ? 'Rasional Saintifik Penjajaran Semula: ' : 'Scientific Realignment Rationale: '}</strong>
                {isMalay ? realignResult.realignedReasonsBM.join(' ') : realignResult.realignedReasons.join(' ')}
              </div>
            </div>
          )}

          {/* Event-by-Event Cross-Check Matrix */}
          <div className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-lg">
            <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-white uppercase tracking-wider block">
                  {isMalay
                    ? 'Matriks Perbandingan: Ramalan Model vs Agensi Pemantauan Sebenar'
                    : 'Comparison Matrix: Model Prediction vs Real Operational Monitoring Results'}
                </span>
                <span className="text-xs text-slate-400">
                  {isMalay
                    ? 'Setiap baris menunjukkan tarikh kejadian disahkan, agensi pelapor (cth. FRA Jepun, NOAA AS, DOF), dan sama ada model meramalkan amaran.'
                    : 'Each row shows a verified outbreak, reporting agency (Japan FRA, NOAA, DOF), and whether the model predicted an alert.'}
                </span>
              </div>
              <span className="text-xs font-mono text-cyan-400">
                {realignResult ? realignResult.crossCheckResults.length : activeTrainingEvents.length} Verified Events
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900/70 border-b border-slate-800 text-slate-400 font-semibold text-[11px]">
                    <th className="p-3">Event Date</th>
                    <th className="p-3">Reporting Agency</th>
                    <th className="p-3">Species / Target</th>
                    <th className="p-3">Model Prediction</th>
                    <th className="p-3">Cross-Check Status</th>
                    <th className="p-3">Diagnosis / Realignment Insight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                  {(realignResult?.crossCheckResults || []).map((row: EventCrossCheckResult) => (
                    <tr key={row.eventId} className="hover:bg-slate-900/40">
                      <td className="p-3 font-bold text-white whitespace-nowrap">{row.eventDate}</td>
                      <td className="p-3 text-cyan-300 font-sans whitespace-nowrap">{row.sourceAgency}</td>
                      <td className="p-3 text-slate-300 font-sans">{row.species}</td>
                      <td className="p-3 whitespace-nowrap">
                        {row.predictedRiskScore !== null ? (
                          <>
                            <span className="font-bold text-white">{row.predictedRiskScore}/100</span>{' '}
                            <span className="text-slate-400 text-[10px]">({row.predictedRiskLevel})</span>
                          </>
                        ) : (
                          <span className="text-slate-500 text-[10px]">N/A (No Archive)</span>
                        )}
                      </td>
                      <td className="p-3 font-sans whitespace-nowrap">
                        {row.status === 'hit' ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700 font-bold text-[10px]">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span>Accurate Hit</span>
                          </span>
                        ) : row.status === 'no_data' ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-900 text-slate-400 border border-slate-700 font-bold text-[10px]">
                            <span>No Archive Data</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-rose-950 text-rose-300 border border-rose-700 font-bold text-[10px]">
                            <AlertTriangle className="w-3 h-3 text-rose-400" />
                            <span>Genuine Miss</span>
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-sans text-slate-300 text-[10.5px]">
                        {isMalay ? row.diagnosisNotesBM : row.diagnosisNotes}
                      </td>
                    </tr>
                  ))}

                  {(!realignResult || realignResult.crossCheckResults.length === 0) && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-xs text-slate-400 font-sans">
                        {isMalay
                          ? 'Klik butang "Jalankan Pemeriksaan & Penjajaran Semula" di atas untuk membandingkan model dengan data pemantauan Jepun, AS, dan Malaysia.'
                          : 'Click "Run Cross-Check & Realign" above to predict against verified monitoring data from Japan FRA, NOAA/FWC, and DOF Malaysia.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3b. SUB-TAB: Autonomous AutoML Parameter Optimization */}
      {subTab === 'automl' && (
        <div className="flex flex-col gap-6">
          {/* Header & Execution Control Banner */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center gap-1.5">
                    <Zap className="w-3 h-3" />
                    <span>AutoML Parameter Search</span>
                  </span>
                  <span className="text-slate-500 text-xs">•</span>
                  <span className="text-slate-400 text-xs font-mono">
                    {trainingCorpusScope === 'whole_world'
                      ? `${activeTrainingEvents.length} Whole-World & Malaysian Benchmarks`
                      : `${events.length} Malaysian Ground-Truth Benchmarks`}
                  </span>
                </div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <span>
                    {trainingCorpusScope === 'whole_world'
                      ? (isMalay ? 'Latihan Model Asas HAB Seluruh Dunia (UNESCO-IOC)' : 'Whole-World HAB Global Foundation Training')
                      : (isMalay ? 'Penalaan Hiperparameter AutoML Tempatan' : 'AutoML Local Marine Hyperparameter Tuning')}
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                  {trainingCorpusScope === 'whole_world'
                    ? (isMalay
                        ? 'Melatih model ramalan merentasi pangkalan data UNESCO-IOC HAEDAT, NOAA, dan rejim oseanografi global di 11 negara untuk mencegah berat sebelah statistik sebelum penalaan serantau.'
                        : 'Trains the prediction engine across UNESCO-IOC HAEDAT, NOAA, and global oceanographic regimes spanning 11 countries to prevent small-sample overfitting before regional calibration.')
                    : (isMalay
                        ? 'Enjin pengoptimuman simulasi menguji gabungan parameter terhadap rekod ledakan sejarah Malaysia untuk memaksimumkan F1-Score.'
                        : 'Systematically searches parameter space across hydrological drivers and anomaly thresholds against historical Malaysian bloom events.')}
                </p>

                {/* Training Scope Toggle: Malaysia In-Situ Only vs Whole-World HAB Training */}
                <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-slate-800">
                  <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isMalay ? 'Skop Latihan Data HAB:' : 'HAB Training Scope:'}</span>
                  </span>

                  <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex items-center">
                    <button
                      onClick={() => setTrainingCorpusScope('malaysia_only')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        trainingCorpusScope === 'malaysia_only'
                          ? 'bg-cyan-500 text-slate-950 shadow-md font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>🇲🇾 Malaysia In-Situ Only</span>
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-900/80 text-slate-200 font-mono">
                        {events.length}
                      </span>
                    </button>

                    <button
                      onClick={() => setTrainingCorpusScope('whole_world')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        trainingCorpusScope === 'whole_world'
                          ? 'bg-indigo-600 text-white shadow-md font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>🌐 Whole-World HAB Training (UNESCO-IOC + Global Foundation)</span>
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-900/80 text-indigo-200 font-mono">
                        {events.length + GLOBAL_BENCHMARK_CORPUS.length}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Global Training Regions Pill List */}
                {trainingCorpusScope === 'whole_world' && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                    <span className="text-slate-500 uppercase font-bold mr-1">Trained Global Regions:</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇲🇾 Malaysia (Johor/Melaka/Sabah)</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇸🇬 Singapore (East Johor Strait)</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇯🇵 Japan (Seto Inland Sea)</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇺🇸 USA (Chesapeake & Florida)</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇪🇸 Spain (Galicia Mussel Beds)</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇵🇭 Philippines (Manila Bay)</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇹🇭 Thailand</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇮🇩 Indonesia</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇳🇿 New Zealand</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇭🇰 Hong Kong</span>
                    <span className="px-1.5 py-0.5 bg-slate-950 rounded border border-slate-800">🇴🇲 Oman</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={handleRunAutoML}
                  disabled={isOptimizing}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-lg ${
                    isOptimizing
                      ? 'bg-amber-900/50 text-amber-300 border border-amber-700/50 cursor-not-allowed'
                      : 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black shadow-amber-500/20 active:scale-95'
                  }`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isOptimizing ? 'animate-spin' : ''}`} />
                  <span>
                    {isOptimizing
                      ? (isMalay ? 'Mensimulasi Parameter...' : 'Simulating Parameters...')
                      : (isMalay ? 'Jalankan Pengoptimum AutoML' : 'Run AutoML Hyperparameter Search')}
                  </span>
                </button>
              </div>
            </div>

            {/* Optimization Progress Bar */}
            {isOptimizing && (
              <div className="mt-5 pt-4 border-t border-slate-800">
                <div className="flex items-center justify-between text-xs mb-1.5 font-mono">
                  <span className="text-amber-400 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                    <span>{isMalay ? 'Menguji ruang parameter & mengira skor F1...' : 'Testing parameter space & computing validation F1-scores...'}</span>
                  </span>
                  <span className="text-slate-300 font-bold">{optProgress}%</span>
                </div>
                <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className="bg-gradient-to-r from-amber-500 to-amber-400 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${optProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* AutoML Results Comparison */}
          {autoMlResult && (
            <div className="flex flex-col gap-5">
              {/* Convergence Banner */}
              <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-emerald-950/40 border border-amber-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center font-black">
                    <Check className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-white flex items-center gap-2">
                      <span>{isMalay ? 'Pengoptimuman AutoML Berjaya Menumpu' : 'AutoML Convergence Achieved'}</span>
                      <span className="px-2 py-0.2 bg-emerald-500/20 text-emerald-300 rounded text-[10px] font-mono font-bold">
                        +{autoMlResult.improvementPct}% {isMalay ? 'Peningkatan' : 'Improvement'}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {isMalay
                        ? `${autoMlResult.iterationsRun} gabungan diuji terhadap ${events.length} penanda aras sejarah.`
                        : `${autoMlResult.iterationsRun} hyperparameter configurations evaluated against ${events.length} historical ground-truth incidents.`}
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleApplyAutoML}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isMalay ? 'Guna Pakai Parameter Optimum' : 'Apply Calibrated Parameters to Model'}</span>
                </button>
              </div>

              {/* 4 Performance Metric Comparison Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                {/* Metric 1: F1-Score */}
                <div className="bg-slate-900 border border-amber-500/30 rounded-xl p-3.5 shadow-md flex flex-col justify-between">
                  <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                    {isMalay ? 'Skor F1 (Harmonik)' : 'F1-Score (Objective)'}
                  </div>
                  <div className="my-2">
                    <div className="text-2xl font-black font-mono text-white">
                      {autoMlResult.bestF1Score}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <span>Baseline:</span>
                      <span className="font-mono line-through text-slate-500">{autoMlResult.baselineF1Score}</span>
                      <span className="text-emerald-400 font-bold font-mono">+{autoMlResult.improvementPct}%</span>
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {isMalay ? 'Keseimbangan kepekaan & ketepatan' : 'Optimal sensitivity vs specificity'}
                  </div>
                </div>

                {/* Metric 2: Hit Rate */}
                <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-3.5 shadow-md flex flex-col justify-between">
                  <div className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                    {isMalay ? 'Kadar Pengesanan (Hit Rate)' : 'Ground-Truth Hit Rate'}
                  </div>
                  <div className="my-2">
                    <div className="text-2xl font-black font-mono text-emerald-400">
                      {autoMlResult.bestHitRate}%
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <span>Baseline:</span>
                      <span className="font-mono text-slate-400">{autoMlResult.baselineHitRate}%</span>
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {isMalay ? 'Ledakan sebenar berjaya dikesan' : 'True bloom incidents correctly flagged'}
                  </div>
                </div>

                {/* Metric 3: False Alarm Rate */}
                <div className="bg-slate-900 border border-sky-500/30 rounded-xl p-3.5 shadow-md flex flex-col justify-between">
                  <div className="text-[11px] font-bold text-sky-400 uppercase tracking-wider">
                    {isMalay ? 'Kadar Penggera Palsu (FAR)' : 'False Alarm Rate (FAR)'}
                  </div>
                  <div className="my-2">
                    <div className="text-2xl font-black font-mono text-sky-400">
                      {autoMlResult.bestFalseAlarmRate}%
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <span>Baseline:</span>
                      <span className="font-mono text-slate-400">{autoMlResult.baselineFalseAlarmRate}%</span>
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {isMalay ? 'Mengelakkan gangguan akuakultur sia-sia' : 'Avoids false shutdowns of aquaculture'}
                  </div>
                </div>

                {/* Metric 4: Lead Time */}
                <div className="bg-slate-900 border border-purple-500/30 rounded-xl p-3.5 shadow-md flex flex-col justify-between">
                  <div className="text-[11px] font-bold text-purple-400 uppercase tracking-wider">
                    {isMalay ? 'Masa Pendahuluan Purata' : 'Mean Warning Lead Time'}
                  </div>
                  <div className="my-2">
                    <div className="text-2xl font-black font-mono text-purple-400">
                      {autoMlResult.bestLeadTimeDays} <span className="text-sm font-normal text-slate-400">{isMalay ? 'hari' : 'days'}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <span>Baseline:</span>
                      <span className="font-mono text-slate-400">{autoMlResult.baselineLeadTimeDays} {isMalay ? 'hari' : 'days'}</span>
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {isMalay ? 'Masa tindakan bagi penternak sangkar' : 'Advance window for mitigation action'}
                  </div>
                </div>
              </div>

              {/* Side-by-Side Parameter Calibrations */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Weights Shift */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-md">
                  <h4 className="text-xs font-bold text-white flex items-center gap-2 mb-3">
                    <Sliders className="w-3.5 h-3.5 text-amber-400" />
                    <span>{isMalay ? 'Pemberat Risiko Optimum vs Semasa' : 'Calibrated Risk Weights Comparison'}</span>
                  </h4>

                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="flex justify-between font-semibold mb-1">
                        <span className="text-slate-300">{isMalay ? 'Anomali Klorofil-a' : 'Chlorophyll-a Anomaly'}</span>
                        <span className="font-mono text-cyan-400">
                          {autoMlResult.baselineWeights?.chlaAnomaly ?? 40}% &rarr;{' '}
                          <strong className="text-white">{autoMlResult.bestWeights?.chlaAnomaly ?? 35}%</strong>
                        </span>
                      </div>
                      <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                        <div className="bg-cyan-500 h-2 rounded-full" style={{ width: `${autoMlResult.bestWeights?.chlaAnomaly ?? 35}%` }} />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between font-semibold mb-1">
                        <span className="text-slate-300">{isMalay ? 'Genangan Angin (Stratifikasi)' : 'Wind Stagnation (Stratification)'}</span>
                        <span className="font-mono text-indigo-400">
                          {autoMlResult.baselineWeights?.windStagnation ?? 20}% &rarr;{' '}
                          <strong className="text-white">{autoMlResult.bestWeights?.windStagnation ?? 23}%</strong>
                        </span>
                      </div>
                      <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                        <div className="bg-indigo-500 h-2 rounded-full" style={{ width: `${autoMlResult.bestWeights?.windStagnation ?? 23}%` }} />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between font-semibold mb-1">
                        <span className="text-slate-300">{isMalay ? 'Larian Air Hujan (Nutrien)' : 'Rainfall Runoff (Nutrient Pulses)'}</span>
                        <span className="font-mono text-sky-400">
                          {autoMlResult.baselineWeights?.rainfallRunoff ?? 15}% &rarr;{' '}
                          <strong className="text-white">{autoMlResult.bestWeights?.rainfallRunoff ?? 17}%</strong>
                        </span>
                      </div>
                      <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                        <div className="bg-sky-500 h-2 rounded-full" style={{ width: `${autoMlResult.bestWeights?.rainfallRunoff ?? 17}%` }} />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between font-semibold mb-1">
                        <span className="text-slate-300">{isMalay ? 'Anomali SST' : 'SST Anomaly'}</span>
                        <span className="font-mono text-amber-400">
                          {autoMlResult.baselineWeights?.sstAnomaly ?? 15}% &rarr;{' '}
                          <strong className="text-white">{autoMlResult.bestWeights?.sstAnomaly ?? 15}%</strong>
                        </span>
                      </div>
                      <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                        <div className="bg-amber-500 h-2 rounded-full" style={{ width: `${autoMlResult.bestWeights?.sstAnomaly ?? 15}%` }} />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between font-semibold mb-1">
                        <span className="text-slate-300">{isMalay ? 'Kadar Pertumbuhan 3-Hari' : '3-Day Growth Rate'}</span>
                        <span className="font-mono text-purple-400">
                          {autoMlResult.baselineWeights?.chla3DayGrowth ?? 10}% &rarr;{' '}
                          <strong className="text-white">{autoMlResult.bestWeights?.chla3DayGrowth ?? 10}%</strong>
                        </span>
                      </div>
                      <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                        <div className="bg-purple-500 h-2 rounded-full" style={{ width: `${autoMlResult.bestWeights?.chla3DayGrowth ?? 10}%` }} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Thresholds Shift & Action */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-md flex flex-col justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-white flex items-center gap-2 mb-3">
                      <Target className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{isMalay ? 'Ambang Pengesanan Optimum' : 'Optimal Anomaly Thresholds'}</span>
                    </h4>

                    <div className="grid grid-cols-3 gap-2.5 text-center mb-4">
                      <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                        <div className="text-[10px] text-amber-400 font-bold uppercase">Watch</div>
                        <div className="text-xs font-mono text-white mt-1">
                          {autoMlResult.bestThresholds?.chlaZScoreWatch ?? 1.15}σ
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          from {autoMlResult.baselineThresholds?.chlaZScoreWatch ?? 1.0}σ
                        </div>
                      </div>

                      <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                        <div className="text-[10px] text-orange-400 font-bold uppercase">Warning</div>
                        <div className="text-xs font-mono text-white mt-1">
                          {autoMlResult.bestThresholds?.chlaZScoreWarning ?? 1.95}σ
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          from {autoMlResult.baselineThresholds?.chlaZScoreWarning ?? 1.8}σ
                        </div>
                      </div>

                      <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                        <div className="text-[10px] text-rose-400 font-bold uppercase">High Risk</div>
                        <div className="text-xs font-mono text-white mt-1">
                          {autoMlResult.bestThresholds?.chlaZScoreHighRisk ?? 2.75}σ
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          from {autoMlResult.baselineThresholds?.chlaZScoreHighRisk ?? 2.5}σ
                        </div>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 leading-relaxed italic bg-slate-950 p-3 rounded-lg border border-slate-800/80">
                      {isMalay
                        ? 'Konfigurasi optimum ini memberikan keseimbangan terbaik antara pengesanan awal keterlaluan (early warning) tanpa membebankan pegawai penguat kuasa dan penternak akuakultur dengan amaran tidak berasas.'
                        : 'This Pareto-optimal configuration provides the maximum F1 trade-off, securing actionable early warnings while suppressing false alarms in estuarine and coastal waters.'}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800 flex justify-end">
                    <button
                      onClick={handleApplyAutoML}
                      className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isMalay ? 'Guna Pakai Pemberat & Ambang Ini' : 'Apply Calibrated Hyperparameters'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Educational Explainer when not yet run */}
          {!autoMlResult && !isOptimizing && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-3 flex items-center gap-2">
                <Info className="w-4 h-4 text-indigo-400" />
                <span>{isMalay ? 'Mekanisme Pengoptimuman Parameter Kendiri (AutoML)' : 'How AutoML Parameter Search Works'}</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-400">
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <div className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold flex items-center justify-center mb-2">
                    1
                  </div>
                  <strong className="text-white block mb-1">
                    {isMalay ? 'Fungsi Objektif Berbilang Kriteria' : 'Multi-Objective F1 Objective'}
                  </strong>
                  <p className="text-[11px] leading-relaxed">
                    {isMalay
                      ? 'Bukan sekadar mengesan insiden, algoritma menimbang F1-Score (kepekaan + ketepatan) dengan bonus masa pendahuluan dan penalti ketat terhadap penggera palsu.'
                      : 'Maximizes harmonic F1-Score while applying positive rewards for early warnings (≥2 days) and penalizing operational false alarms.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <div className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 font-bold flex items-center justify-center mb-2">
                    2
                  </div>
                  <strong className="text-white block mb-1">
                    {isMalay ? 'Ruang Pencarian Parameter' : 'Parameter Search Space'}
                  </strong>
                  <p className="text-[11px] leading-relaxed">
                    {isMalay
                      ? 'Mengimbas kombinasi pemberat (Klorofil, Angin, Hujan, SST, Pertumbuhan) dan kepekaan ambang Z-Score (0.8σ hingga 3.0σ) memastikan jumlah pemberat sentiasa 100%.'
                      : 'Explores parameter combinations across physical drivers and Z-score threshold levels while strictly maintaining normalization to 100%.'}
                  </p>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 font-bold flex items-center justify-center mb-2">
                    3
                  </div>
                  <strong className="text-white block mb-1">
                    {isMalay ? 'Penentududukan Bukti Lapangan' : 'Empirical Ground-Truth'}
                  </strong>
                  <p className="text-[11px] leading-relaxed">
                    {isMalay
                      ? 'Diverifikasi terus terhadap 15+ insiden sebenar di Selat Johor, Melaka Sebatu, Teluk Bahang Pulau Pinang, dan Sabah daripada jurnal Q1 dan rekod rasmi DOF.'
                      : 'Benchmarked directly against 15+ real-world bloom events across Johor Strait, Sebatu, Penang, and Sabah drawn from peer-reviewed literature and DOF data.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3c. SUB-TAB: Regional Ecosystem Calibration Profiles */}
      {subTab === 'profiles' && (
        <div className="flex flex-col gap-6">
          {/* Header Banner */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5 w-fit mb-2">
                  <Compass className="w-3 h-3" />
                  <span>Ecosystem-Specific Weightings</span>
                </span>
                <h2 className="text-base font-bold text-white">
                  {isMalay ? 'Profil Penentukuran Ekosistem Serantau' : 'Regional Ecosystem Archetype Profiles'}
                </h2>
                <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                  {isMalay
                    ? 'Dinamik oseanografi berbeza secara ketara mengikut kawasan. Pilih atau aktifkan profil yang disesuaikan secara khusus untuk zon sangkar ikan, zon kupang/kerang, atau perairan terbuka.'
                    : 'Ecological drivers differ drastically across water bodies. Switch between calibrated profiles optimized specifically for sheltered estuarine fish cages, bivalve biotoxin beds, or open upwelling shelf waters.'}
                </p>
              </div>
            </div>
          </div>

          {/* 4 Regional Profile Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {REGIONAL_ECOSYSTEM_PROFILES.map((profile) => {
              const isActive = selectedProfileId === profile.id;
              return (
                <div
                  key={profile.id}
                  className={`bg-slate-900 border rounded-2xl p-5 shadow-lg flex flex-col justify-between transition-all ${
                    isActive
                      ? 'border-emerald-500/60 ring-1 ring-emerald-500/30 bg-slate-900/90'
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-white">
                            {isMalay ? profile.nameBM : profile.name}
                          </h3>
                        </div>
                        <span className="text-[11px] font-semibold text-emerald-400">
                          {profile.region}
                        </span>
                      </div>

                      {isActive ? (
                        <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-full text-[10px] font-bold flex items-center gap-1 shrink-0">
                          <Check className="w-3 h-3" />
                          <span>{isMalay ? 'Aktif' : 'Active'}</span>
                        </span>
                      ) : (
                        <button
                          onClick={() => handleApplyProfile(profile)}
                          className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-lg text-[11px] font-semibold border border-slate-700 transition-all cursor-pointer shrink-0"
                        >
                          {isMalay ? 'Aktifkan' : 'Activate'}
                        </button>
                      )}
                    </div>

                    {/* Target Species Badges */}
                    <div className="flex flex-wrap items-center gap-1.5 my-3">
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mr-1">
                        {isMalay ? 'Spesies Sasaran:' : 'Target Species:'}
                      </span>
                      {profile.targetSpecies.map((sp) => (
                        <span
                          key={sp}
                          className="px-2 py-0.5 bg-slate-950 text-purple-300 rounded text-[10px] italic font-mono border border-slate-800"
                        >
                          {sp}
                        </span>
                      ))}
                    </div>

                    {/* Weight Breakdown Progress Bars */}
                    {(() => {
                      const pw = {
                        chlaAnomaly: profile?.recommendedWeights?.chlaAnomaly ?? 40,
                        windStagnation: profile?.recommendedWeights?.windStagnation ?? 20,
                        rainfallRunoff: profile?.recommendedWeights?.rainfallRunoff ?? 15,
                        sstAnomaly: profile?.recommendedWeights?.sstAnomaly ?? 15,
                        chla3DayGrowth: profile?.recommendedWeights?.chla3DayGrowth ?? 10,
                      };
                      return (
                        <div className="space-y-2 text-[11px] my-3 p-3 bg-slate-950 rounded-xl border border-slate-800/80">
                          <div>
                            <div className="flex justify-between font-semibold mb-0.5">
                              <span className="text-slate-400">{isMalay ? 'Anomali Chl-a' : 'Chl-a Anomaly'}</span>
                              <span className="font-mono text-cyan-400">{pw.chlaAnomaly}%</span>
                            </div>
                            <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-cyan-500 h-1.5 rounded-full" style={{ width: `${pw.chlaAnomaly}%` }} />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between font-semibold mb-0.5">
                              <span className="text-slate-400">{isMalay ? 'Genangan Angin' : 'Wind Stagnation'}</span>
                              <span className="font-mono text-indigo-400">{pw.windStagnation}%</span>
                            </div>
                            <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-indigo-500 h-1.5 rounded-full" style={{ width: `${pw.windStagnation}%` }} />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between font-semibold mb-0.5">
                              <span className="text-slate-400">{isMalay ? 'Larian Air Hujan' : 'Rainfall Runoff'}</span>
                              <span className="font-mono text-sky-400">{pw.rainfallRunoff}%</span>
                            </div>
                            <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-sky-500 h-1.5 rounded-full" style={{ width: `${pw.rainfallRunoff}%` }} />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between font-semibold mb-0.5">
                              <span className="text-slate-400">{isMalay ? 'Anomali Suhu (SST)' : 'SST Anomaly'}</span>
                              <span className="font-mono text-amber-400">{pw.sstAnomaly}%</span>
                            </div>
                            <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-amber-500 h-1.5 rounded-full" style={{ width: `${pw.sstAnomaly}%` }} />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between font-semibold mb-0.5">
                              <span className="text-slate-400">{isMalay ? 'Kadar Pertumbuhan 3-Hari' : '3-Day Growth Rate'}</span>
                              <span className="font-mono text-purple-400">{pw.chla3DayGrowth}%</span>
                            </div>
                            <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-purple-500 h-1.5 rounded-full" style={{ width: `${pw.chla3DayGrowth}%` }} />
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Thresholds Display */}
                    <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-mono my-3">
                      <div className="bg-slate-950 p-1.5 rounded border border-slate-800">
                        <span className="text-amber-400 block font-bold">Watch</span>
                        <span className="text-white">{profile.recommendedThresholds.chlaZScoreWatch}σ</span>
                      </div>
                      <div className="bg-slate-950 p-1.5 rounded border border-slate-800">
                        <span className="text-orange-400 block font-bold">Warning</span>
                        <span className="text-white">{profile.recommendedThresholds.chlaZScoreWarning}σ</span>
                      </div>
                      <div className="bg-slate-950 p-1.5 rounded border border-slate-800">
                        <span className="text-rose-400 block font-bold">High Risk</span>
                        <span className="text-white">{profile.recommendedThresholds.chlaZScoreHighRisk}σ</span>
                      </div>
                    </div>

                    {/* Scientific Rationale */}
                    <p className="text-[11px] text-slate-300 leading-relaxed italic mt-2">
                      "{isMalay ? profile.rationaleBM : profile.rationale}"
                    </p>
                  </div>

                  {/* Footer Citation */}
                  <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                    <span className="truncate max-w-[260px]">{profile.citation}</span>
                    {!isActive && (
                      <button
                        onClick={() => handleApplyProfile(profile)}
                        className="text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer shrink-0"
                      >
                        {isMalay ? 'Guna Pakai Profil' : 'Apply Profile'} &rarr;
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. SUB-TAB 2: Validated Literature Registry */}
      {subTab === 'sources' && (
        <div className="flex flex-col gap-4">
          {/* Header & Ingestion Action Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
            <div>
              <h3 className="text-xs font-bold text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-400" />
                <span>{isMalay ? 'Pangkalan Bukti Jurnal & Data Lapangan Disahkan' : 'Validated Literature & Ground-Truth Registry'}</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isMalay
                  ? 'Rekod saintifik daripada jurnal Q1, buletin rasmi DOF Malaysia, dan laporan insiden marin yang disahkan.'
                  : 'Scientific grounding corpus from Q1 peer-reviewed journals, DOF bulletins, and verified field incidents.'}
              </p>
            </div>

            <button
              onClick={() => setShowIngestModal(true)}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/20 cursor-pointer shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{isMalay ? '+ Serap Laporan Lapangan' : '+ Ingest Field Incident'}</span>
            </button>
          </div>

          {/* Filters Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Filter className="w-4 h-4 text-slate-400 shrink-0" />
              <select
                value={sourceTierFilter}
                onChange={(e) => setSourceTierFilter(e.target.value)}
                className="bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                <option value="all">{isMalay ? 'Semua Tahap Jurnal' : 'All Journal Tiers'}</option>
                <option value="Q1_Peer_Reviewed">Q1 Peer-Reviewed (Elsevier/Springer)</option>
                <option value="Gov_Official">Official DOF Malaysia Bulletins</option>
                <option value="Regional_SEAFDEC">SEAFDEC Aquaculture Department</option>
              </select>
            </div>

            <div className="w-full sm:w-72">
              <input
                type="text"
                placeholder={isMalay ? 'Cari tajuk, spesies, atau pengarang...' : 'Search title, species, authors...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-1.5 text-xs placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Sources Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredSources.map((src) => (
              <div
                key={src.id}
                className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-md flex flex-col justify-between hover:border-slate-700 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        src.tier === 'Q1_Peer_Reviewed'
                          ? 'bg-purple-950/80 text-purple-300 border border-purple-800/60'
                          : src.tier === 'Gov_Official'
                          ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                          : 'bg-indigo-950/80 text-indigo-300 border border-indigo-800/60'
                      }`}
                    >
                      {src.tier.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[11px] font-bold text-amber-400 bg-amber-950/40 border border-amber-800/40 px-2 py-0.5 rounded">
                      ★ {src.credibilityScore}% Credibility
                    </span>
                  </div>

                  <h4 className="text-xs font-bold text-white leading-snug">
                    {src.title}
                  </h4>

                  <div className="text-[11px] text-slate-400 mt-1">
                    <span className="font-semibold text-slate-300">{src.journal}</span> ({src.year}) • {src.authors}
                  </div>

                  {/* Species & Cell Density Badges */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    {src.speciesCovered.map((sp) => (
                      <span
                        key={sp}
                        className="px-2 py-0.5 bg-slate-800 text-purple-300 rounded text-[10px] italic font-mono border border-slate-700"
                      >
                        {sp}
                      </span>
                    ))}
                    {src.inSituCellDensity && (
                      <span className="px-2 py-0.5 bg-rose-950/60 text-rose-300 rounded text-[10px] font-mono border border-rose-800/50">
                        {src.inSituCellDensity}
                      </span>
                    )}
                  </div>

                  {/* Environmental Triggers */}
                  <div className="mt-3 p-2 bg-slate-950 rounded-lg text-[11px] text-slate-300">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">
                      {isMalay ? 'Pencetus Persekitaran Disahkan:' : 'Empirical Drivers Discovered:'}
                    </span>
                    <ul className="list-disc list-inside space-y-0.5 text-slate-400">
                      {src.environmentalTriggers.map((trig, idx) => (
                        <li key={idx}>{trig}</li>
                      ))}
                    </ul>
                  </div>

                  <p className="text-[11px] text-slate-400 mt-2 italic">
                    "{src.keyFindings}"
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 font-mono">
                    {src.extractedEvents.length} {isMalay ? 'peristiwa diserap' : 'events ingested'}
                  </span>
                  {src.url && (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-semibold"
                    >
                      <span>{isMalay ? 'Lihat Terbitan' : 'View Publication'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. SUB-TAB 3: Learning Cycle Audit Trail Logs */}
      {subTab === 'logs' && (
        <div className="flex flex-col gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <h3 className="text-sm font-bold text-white mb-3">
              {isMalay ? 'Sejarah Pelaksanaan Kitaran Pembelajaran Kendiri' : 'Self-Learning Execution History'}
            </h3>

            {logs.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-xs">
                {isMalay ? 'Tiada kitaran direkodkan lagi. Klik "Jalankan Kitaran Sekarang" untuk memulakan.' : 'No learning cycles recorded yet. Click "Run Learning Cycle Now" to begin.'}
              </div>
            ) : (
              <div className="space-y-3">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            log.status === 'applied' ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        <span className="text-xs font-bold text-white font-mono">
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                        <span className="px-2 py-0.2 bg-slate-800 text-[10px] text-slate-300 rounded font-mono">
                          {log.triggerType === 'auto_cron' ? 'Auto-Cron' : 'Manual Trigger'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-emerald-400 font-bold">
                          Hit Rate: {log.accuracyDelta.hitRateBefore}% &rarr; {log.accuracyDelta.hitRateAfter}%
                        </span>
                        <span className="text-slate-500">•</span>
                        <span className="text-sky-400">
                          FAR: {log.accuracyDelta.falseAlarmBefore}% &rarr; {log.accuracyDelta.falseAlarmAfter}%
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 italic">
                      "{isMalay ? log.scientificRationaleBM : log.scientificRationale}"
                    </p>

                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-4 pt-1 border-t border-slate-900">
                      <span>
                        <strong>{log.sourcesScanned}</strong> {isMalay ? 'sumber diimbas' : 'sources scanned'}
                      </span>
                      <span>
                        <strong>{log.newEventsAdded}</strong> {isMalay ? 'peristiwa baharu ditambah' : 'new events added'}
                      </span>
                      <span>
                        <strong>F1-Score:</strong> {log.accuracyDelta.f1ScoreBefore} &rarr; {log.accuracyDelta.f1ScoreAfter}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: Satellite vs HAEDAT Ground-Truth Matchup */}
      {subTab === 'matchup' && (
        <SatelliteHaedatMatchupView lang={lang} />
      )}

      {/* SUB-TAB: Environmental Catalysts & Bloom Precursors */}
      {subTab === 'precursors' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-400" />
                  <span>
                    {isMalay
                      ? 'Mangkin Alam Sekitar & Peramal Ledakan Dikenal Pasti AI'
                      : 'AI-Identified Environmental Catalysts & Bloom Precursors'}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isMalay
                    ? 'Sistem pembelajaran kendiri mengekstrak faktor pemangkin fizik, biokimia & atmosfera yang mempengaruhi pertumbuhan alga di Selat Johor & perairan Malaysia.'
                    : 'The self-learning loop correlates empirical environmental precursors triggering dinoflagellate and diatom surges across Malaysian coastal corridors.'}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-amber-950/80 text-amber-300 border border-amber-600/60 shrink-0">
                {activePrecursors.length} {isMalay ? 'Mangkin Aktif' : 'Active Catalysts'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activePrecursors.map((p, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition-all flex flex-col justify-between gap-3 shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-slate-800 text-slate-300">
                        {p.catalystCategory === 'river_runoff'
                          ? (isMalay ? 'Larian Sungai & Saliniti' : 'River Runoff & Salinity')
                          : p.catalystCategory === 'atmospheric_haze'
                          ? (isMalay ? 'Jerebu & Abu Atmosfera' : 'Haze & Atmospheric Ash')
                          : p.catalystCategory === 'tidal_stagnation'
                          ? (isMalay ? 'Arus & Takungan Pasang Surut' : 'Tidal Stagnation & Flushing')
                          : p.catalystCategory === 'benthic_dredging'
                          ? (isMalay ? 'Sista Dasar & Pengorekan' : 'Benthic Cysts & Dredging')
                          : (isMalay ? 'Kitaran Iklim Makro' : 'Macro-Climate Cycle')}
                      </span>
                      <span className="text-xs font-mono font-bold text-amber-400">
                        +{p.impactWeightModifierPct}% Weight
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-white mb-1.5">
                      {isMalay ? p.nameBM : p.name}
                    </h4>

                    <p className="text-xs text-slate-300 leading-relaxed font-sans mb-3">
                      {isMalay ? p.observedCorrelationBM : p.observedCorrelation}
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-900 text-xs">
                    <div className="p-2 rounded bg-slate-900 border border-slate-800/80">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                        {isMalay ? 'Ambang Pencetus (Trigger Threshold):' : 'Trigger Condition:'}
                      </span>
                      <code className="text-[11px] font-mono text-cyan-300">{p.triggerCondition}</code>
                    </div>

                    <div className="p-2 rounded bg-indigo-950/40 border border-indigo-900/40">
                      <span className="text-[10px] uppercase font-bold text-indigo-300 block mb-0.5">
                        {isMalay ? 'Tindakan Pengurusan Mitigasi:' : 'Mitigation / Field Directive:'}
                      </span>
                      <span className="text-[11px] text-slate-200">{isMalay ? p.recommendedActionBM : p.recommendedAction}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. SUB-TAB 4: Cron & Governance Settings */}
      {subTab === 'settings' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg max-w-3xl">
          <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-400" />
            <span>{isMalay ? 'Konfigurasi Penjadual Auto-Cron & Tadbir Urus' : 'Auto-Cron & Scientific Governance Settings'}</span>
          </h3>

          <div className="space-y-5 text-xs">
            {/* Auto-Cron Toggle */}
            <div className="flex items-center justify-between p-3.5 bg-slate-950 border border-slate-800 rounded-xl">
              <div>
                <strong className="text-white block">
                  {isMalay ? 'Dayakan Penjadualan Auto-Cron' : 'Enable Autonomous Cron Scheduler'}
                </strong>
                <span className="text-slate-400 text-[11px]">
                  {isMalay
                    ? 'Menjalankan kitaran pembelajaran di latar belakang untuk menyemak sumber marin terkini.'
                    : 'Runs periodic literature scans in the background to discover newly reported bloom data.'}
                </span>
              </div>
              <input
                type="checkbox"
                checked={config.cronEnabled}
                onChange={(e) => handleToggleCron(e.target.checked)}
                className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
              />
            </div>

            {/* Cron Cadence */}
            <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
              <div>
                <strong className="text-white block">
                  {isMalay ? 'Kekerapan Penjadualan (Cadence)' : 'Cron Execution Cadence'}
                </strong>
                <span className="text-slate-400 text-[11px]">
                  {isMalay ? 'Berapa kerap kitaran pembelajaran harus dijalankan.' : 'Frequency of automated scientific literature harvesting.'}
                </span>
              </div>
              <select
                value={config.intervalHours}
                onChange={(e) => handleUpdateInterval(Number(e.target.value))}
                className="bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-1.5 font-medium cursor-pointer"
              >
                <option value={12}>Every 12 Hours</option>
                <option value={24}>Every 24 Hours (Daily)</option>
                <option value={72}>Every 3 Days</option>
                <option value={168}>Every 7 Days (Weekly)</option>
              </select>
            </div>

            {/* Auto-Apply vs Human in the Loop */}
            <div className="flex items-center justify-between p-3.5 bg-slate-950 border border-slate-800 rounded-xl">
              <div>
                <strong className="text-white block">
                  {isMalay ? 'Guna Pakai Penalaan Secara Automatik' : 'Auto-Apply Calibrated Weights to Live Model'}
                </strong>
                <span className="text-slate-400 text-[11px]">
                  {isMalay
                    ? 'Jika dimatikan, penalaan memerlukan semakan & kelulusan pakar biologi marin sebelum dikuatkuasakan.'
                    : 'If disabled, parameter recalibrations require human-in-the-loop scientist approval.'}
                </span>
              </div>
              <input
                type="checkbox"
                checked={config.autoApplyCalibration}
                onChange={(e) => handleToggleAutoApply(e.target.checked)}
                className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
              />
            </div>

            {/* External Webhook / API Note */}
            <div className="p-3.5 bg-slate-950 border border-indigo-900/40 rounded-xl text-slate-400">
              <strong className="text-indigo-300 block mb-1">
                {isMalay ? 'Titik Akhir API Luaran (Cloud Scheduler / GitHub Actions)' : 'External Cron Webhook / Cloud Scheduler Endpoint'}
              </strong>
              <p className="text-[11px] mb-2">
                {isMalay
                  ? 'Anda juga boleh memanggil titik akhir pelayan ini secara langsung dari Google Cloud Scheduler:'
                  : 'You can trigger this self-learning loop from Google Cloud Scheduler or an external cron worker via:'}
              </p>
              <code className="block bg-slate-900 px-3 py-2 rounded text-[11px] font-mono text-cyan-300 border border-slate-800">
                POST /api/cron/literature-learner
              </code>
            </div>
          </div>
        </div>
      )}

      {/* 7. Modal: Ingest Custom Field Incident / Journal Report */}
      {showIngestModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full p-6 shadow-2xl relative my-8">
            <div className="flex items-start justify-between gap-4 mb-4 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-400" />
                  <span>{isMalay ? 'Serap Laporan Lapangan / Bukti Saintifik Baharu' : 'Ingest Custom Field Incident / Scientific Record'}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  {isMalay
                    ? 'Data yang diserap akan dimasukkan terus ke dalam repositori penentududukan asas untuk penalaan parameter automatik.'
                    : 'Submitted records are incorporated directly into the ground-truth validation benchmark for autonomous calibration.'}
                </p>
              </div>
              <button
                onClick={() => setShowIngestModal(false)}
                className="text-slate-400 hover:text-white text-lg p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              {/* Title */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  {isMalay ? 'Tajuk Insiden / Terbitan' : 'Incident / Publication Title'} *
                </label>
                <input
                  type="text"
                  placeholder={isMalay ? 'cth: Kematian Ikan Sangkar Selat Johor Barat' : 'e.g., Karlodinium veneficum Cage Fish Mortalities'}
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-2 text-xs placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Journal / Source */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  {isMalay ? 'Agensi / Sumber / Jurnal' : 'Issuing Agency / Source / Journal'} *
                </label>
                <input
                  type="text"
                  placeholder="e.g., Department of Fisheries Malaysia (DOF) / Marine Science Cruise"
                  value={customJournal}
                  onChange={(e) => setCustomJournal(e.target.value)}
                  className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Grid 2-cols: Date & Area */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    {isMalay ? 'Tarikh Kejadian' : 'Incident Date'} *
                  </label>
                  <input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    {isMalay ? 'Zon / Kawasan Oseanografi' : 'Marine Area / Zone'}
                  </label>
                  <select
                    value={customArea}
                    onChange={(e) => setCustomArea(e.target.value)}
                    className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="johor-strait">Johor Strait (Selat Johor)</option>
                    <option value="peninsular-west-central">Melaka Sebatu / Muar Waters</option>
                    <option value="peninsular-west-north">Penang Teluk Bahang / Perak Pangkor</option>
                    <option value="peninsular-east-south">Johor East Coast (Sedili / Mersing)</option>
                    <option value="sabah-west">Sabah West Coast (Sepanggar / Kota Kinabalu)</option>
                  </select>
                </div>
              </div>

              {/* Grid 2-cols: Sector & Species */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    {isMalay ? 'Sektor Terjejas' : 'Impacted Marine Sector'}
                  </label>
                  <select
                    value={customSector}
                    onChange={(e) => setCustomSector(e.target.value as any)}
                    className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="fish_cage">Fish Cage Aquaculture (Sangkar Ikan)</option>
                    <option value="kupang_mussel">Bivalve / Kupang Mussel Beds</option>
                    <option value="kerang_cockle">Kerang / Cockle Mudflats</option>
                    <option value="wild_marine">Wild Pelagic Marine Waters</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    {isMalay ? 'Spesies Alga Penyebab' : 'Causative Species'}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Karlodinium veneficum / Alexandrium"
                    value={customSpecies}
                    onChange={(e) => setCustomSpecies(e.target.value)}
                    className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 font-mono italic"
                  />
                </div>
              </div>

              {/* Cell Density */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  {isMalay ? 'Kepadatan Sel In-Situ (sel/Liter)' : 'In-Situ Cell Density (cells/Liter)'}
                </label>
                <input
                  type="number"
                  value={customCellDensity}
                  onChange={(e) => setCustomCellDensity(Number(e.target.value))}
                  className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  {isMalay ? 'Catatan Lapangan & Faktor Persekitaran' : 'Field Notes & Hydrological Drivers'}
                </label>
                <textarea
                  rows={3}
                  placeholder={isMalay ? 'cth: Angin reda selama 4 hari berturut-turut, larian air hujan lebat selepas 2 hari.' : 'e.g., Wind calm below 1.5 m/s for 4 consecutive days followed by rainfall discharge.'}
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="mt-5 pt-3 border-t border-slate-800 flex items-center justify-end gap-3">
              <button
                onClick={() => setShowIngestModal(false)}
                className="px-3.5 py-2 text-slate-400 hover:text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                {isMalay ? 'Batal' : 'Cancel'}
              </button>
              <button
                onClick={handleIngestCustomEvidence}
                disabled={!customTitle.trim()}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  !customTitle.trim()
                    ? 'bg-indigo-900/50 text-indigo-400 cursor-not-allowed'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20 active:scale-95'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isMalay ? 'Serap Masuk Rekod' : 'Ingest Ground Truth Record'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
