import React, { useState, useEffect } from 'react';
import {
  AreaConfig,
  DailyIndicator,
  Language,
  RiskThresholds,
  RiskWeights,
  ValidationEvent,
} from '../types/hab';
import {
  DEFAULT_RISK_THRESHOLDS,
  DEFAULT_RISK_WEIGHTS,
} from '../config/defaults';
import { runBacktest } from '../services/backtestEngine';
import {
  loadHistoricalHindcastIndicators,
  recomputeCachedHindcastIndicators,
  ScoredHindcastIndicator,
} from '../services/historicalHindcastLoader';
import {
  Sliders,
  RotateCcw,
  Play,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Info,
  ShieldAlert,
  ArrowRight,
  Database,
} from 'lucide-react';

interface ThresholdTuningViewProps {
  weights: RiskWeights;
  onUpdateWeights: (weights: RiskWeights) => void;
  thresholds: RiskThresholds;
  onUpdateThresholds: (thresholds: RiskThresholds) => void;
  events: ValidationEvent[];
  indicators: DailyIndicator[];
  lang: Language;
}

export const ThresholdTuningView: React.FC<ThresholdTuningViewProps> = ({
  weights,
  onUpdateWeights,
  thresholds,
  onUpdateThresholds,
  events,
  indicators,
  lang,
}) => {
  const isMalay = lang === 'bm';

  // Local draft states so the user can tweak sliders before applying / backtesting
  const [draftWeights, setDraftWeights] = useState<RiskWeights>(() => ({
    ...DEFAULT_RISK_WEIGHTS,
    ...(weights || {}),
  }));
  const [draftThresholds, setDraftThresholds] = useState<RiskThresholds>(() => ({
    ...DEFAULT_RISK_THRESHOLDS,
    ...(thresholds || {}),
  }));

  // Before vs After backtest comparison
  const [comparisonResult, setComparisonResult] = useState<{
    before: {
      hitRate: number;
      falseAlarmRate: number;
      hits: number;
      falseAlarms: number;
    };
    after: {
      hitRate: number;
      falseAlarmRate: number;
      hits: number;
      falseAlarms: number;
    };
    ranAt: string;
  } | null>(null);

  const safeDraftWeights: RiskWeights = {
    chlaAnomaly: draftWeights?.chlaAnomaly ?? 40,
    windStagnation: draftWeights?.windStagnation ?? 20,
    sstAnomaly: draftWeights?.sstAnomaly ?? 15,
    rainfallRunoff: draftWeights?.rainfallRunoff ?? 15,
    chla3DayGrowth: draftWeights?.chla3DayGrowth ?? 10,
  };

  const totalWeight =
    safeDraftWeights.chlaAnomaly +
    safeDraftWeights.windStagnation +
    safeDraftWeights.sstAnomaly +
    safeDraftWeights.rainfallRunoff +
    safeDraftWeights.chla3DayGrowth;

  const handleResetDefaults = () => {
    setDraftWeights(DEFAULT_RISK_WEIGHTS);
    setDraftThresholds(DEFAULT_RISK_THRESHOLDS);
    onUpdateWeights(DEFAULT_RISK_WEIGHTS);
    onUpdateThresholds(DEFAULT_RISK_THRESHOLDS);
    setComparisonResult(null);
  };

  const [hindcastIndicators, setHindcastIndicators] = useState<ScoredHindcastIndicator[]>([]);

  useEffect(() => {
    const cached = recomputeCachedHindcastIndicators(weights, thresholds);
    if (cached && cached.length > 0) {
      setHindcastIndicators(cached);
      return;
    }
    loadHistoricalHindcastIndicators(weights, thresholds)
      .then((d) => {
        if (d && d.length > 0) setHindcastIndicators(d);
      })
      .catch(() => {});
  }, [weights, thresholds]);

  const handleApplyAndReRunBacktest = async () => {
    // Ensure real 2014-2024 archived satellite/ERA5 hindcasts are loaded
    let activeHindcasts = hindcastIndicators;
    if (activeHindcasts.length === 0) {
      activeHindcasts = await loadHistoricalHindcastIndicators(weights, thresholds).catch(() => []);
      if (activeHindcasts.length > 0) setHindcastIndicators(activeHindcasts);
    }

    // 1. Calculate BEFORE stats using current active weights/thresholds on live + real historical archive
    const beforeIndicators = [...indicators, ...activeHindcasts];
    const beforeStats = runBacktest(events, beforeIndicators, weights, thresholds);

    // 2. Commit the new draft weights and thresholds to the app
    onUpdateWeights(draftWeights);
    onUpdateThresholds(draftThresholds);

    // 3. Re-score historical archive with draft weights/thresholds and calculate AFTER stats
    const rescoredAfter = recomputeCachedHindcastIndicators(draftWeights, draftThresholds) || activeHindcasts;
    const afterIndicators = [...indicators, ...rescoredAfter];
    const afterStats = runBacktest(events, afterIndicators, draftWeights, draftThresholds);

    setComparisonResult({
      before: {
        hitRate: beforeStats.hitRatePct,
        falseAlarmRate: beforeStats.falseAlarmRatePct,
        hits: beforeStats.hitCount,
        falseAlarms: beforeStats.falseAlarmCount,
      },
      after: {
        hitRate: afterStats.hitRatePct,
        falseAlarmRate: afterStats.falseAlarmRatePct,
        hits: afterStats.hitCount,
        falseAlarms: afterStats.falseAlarmCount,
      },
      ranAt: new Date().toLocaleTimeString(),
    });
  };

  return (
    <div className="space-y-6 w-full max-w-[1920px] mx-auto animate-fade-in text-slate-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-amber-950 text-amber-400 rounded-xl border border-amber-800">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">
              {isMalay ? 'Penalaan Ambang & Berat Risiko' : 'Model Threshold & Weight Tuning'}
            </h2>
            <p className="text-xs text-slate-400">
              {isMalay
                ? 'Ubahsuai sensitiviti model dan jalankan semula backtest bagi membandingkan kadar pengesanan sebelum vs selepas'
                : 'Adjust individual environmental driver weights, anomaly triggers, and evaluate before vs. after backtest accuracy'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleResetDefaults}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isMalay ? 'Tetapkan Semula ke Asal' : 'Reset to Defaults'}</span>
          </button>

          <button
            onClick={handleApplyAndReRunBacktest}
            className="px-3.5 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-md transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isMalay ? 'Jalankan Semula Backtest' : 'Re-run Backtest with These Settings'}</span>
          </button>
        </div>
      </div>

      {/* Overfitting Warning Notice */}
      <div className="bg-rose-950/70 border border-rose-600/80 rounded-xl p-4 text-rose-200 text-xs flex items-start gap-3 shadow-lg">
        <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="text-rose-100 font-bold block text-sm">
            {isMalay
              ? 'Amaran Terlebih Sesuaian (Overfitting Warning):'
              : 'Caution: Risk of Empirical Overfitting'}
          </strong>
          <p className="text-rose-200 leading-relaxed">
            {isMalay
              ? 'Penalaan ambang berasaskan bilangan sampel peristiwa yang sedikit (kurang daripada 10-20 insiden) membawa risiko "overfitting" yang tinggi terhadap noise rawak dan keadaan cuaca setempat, dan tidak mencerminkan fizik oseanografi umum bagi ledakan alga masa hadapan.'
              : 'Tuning thresholds and weights on a small set of validation events risks overfitting the model to idiosyncratic historical noise rather than generalized oceanographic physics. Changes should be verified against in-situ laboratory water quality samples from Department of Fisheries Malaysia and UTM/UPM research stations.'}
          </p>
        </div>
      </div>

      {/* Before vs After Comparison Card */}
      {comparisonResult && (
        <div className="bg-slate-900 border border-cyan-500/50 rounded-xl p-4 sm:p-5 shadow-xl space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-cyan-400" />
              <h3 className="font-bold text-sm text-cyan-200">
                {isMalay ? 'Keputusan Perbandingan Sebelum vs. Selepas Penalaan' : 'Backtest Performance: Before vs. After Tuning'}
              </h3>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              Tested at {comparisonResult.ranAt} ({events.length} events)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Hit Rate Comparison */}
            <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2">
              <span className="text-xs font-semibold text-slate-300 block">
                {isMalay ? 'Kadar Pengesanan (Hit Rate - Amaran Watch/Warning/High)' : 'Hit Rate (Watch or higher in 1-14 days)'}
              </span>
              <div className="flex items-center justify-between gap-3 text-center">
                <div className="flex-1 bg-slate-900 p-2 rounded-lg">
                  <div className="text-[10px] text-slate-400 uppercase">Before</div>
                  <div className="text-lg font-mono font-bold text-slate-300">
                    {comparisonResult.before.hitRate}%
                  </div>
                  <div className="text-[10px] text-slate-500">{comparisonResult.before.hits} hits</div>
                </div>

                <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />

                <div className="flex-1 bg-slate-900 p-2 rounded-lg border border-cyan-500/30">
                  <div className="text-[10px] text-cyan-400 uppercase font-semibold">After</div>
                  <div className={`text-lg font-mono font-bold ${
                    comparisonResult.after.hitRate >= comparisonResult.before.hitRate ? 'text-emerald-400' : 'text-rose-400'
                  }`}>
                    {comparisonResult.after.hitRate}%
                  </div>
                  <div className="text-[10px] text-slate-400">{comparisonResult.after.hits} hits</div>
                </div>
              </div>
            </div>

            {/* False Alarm Rate Comparison */}
            <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2">
              <span className="text-xs font-semibold text-slate-300 block">
                {isMalay ? 'Kadar Amaran Palsu (False Alarm Rate)' : 'False Alarm Rate (Warning+ without bloom)'}
              </span>
              <div className="flex items-center justify-between gap-3 text-center">
                <div className="flex-1 bg-slate-900 p-2 rounded-lg">
                  <div className="text-[10px] text-slate-400 uppercase">Before</div>
                  <div className="text-lg font-mono font-bold text-slate-300">
                    {comparisonResult.before.falseAlarmRate}%
                  </div>
                  <div className="text-[10px] text-slate-500">{comparisonResult.before.falseAlarms} alerts</div>
                </div>

                <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />

                <div className="flex-1 bg-slate-900 p-2 rounded-lg border border-amber-500/30">
                  <div className="text-[10px] text-amber-400 uppercase font-semibold">After</div>
                  <div className={`text-lg font-mono font-bold ${
                    comparisonResult.after.falseAlarmRate <= comparisonResult.before.falseAlarmRate ? 'text-emerald-400' : 'text-amber-400'
                  }`}>
                    {comparisonResult.after.falseAlarmRate}%
                  </div>
                  <div className="text-[10px] text-slate-400">{comparisonResult.after.falseAlarms} alerts</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sliders Grid: Weights & Physical Thresholds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Column 1: Component Weights */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 shadow-lg space-y-4">
          <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-cyan-400" />
                <span>{isMalay ? 'Berat Komponen Risiko (Jumlah: 100)' : 'Risk Component Weights (Target: 100)'}</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                {isMalay ? 'Sumbangan peratusan bagi setiap faktor alam sekitar' : 'Relative contribution of each environmental driver'}
              </p>
            </div>
            <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
              totalWeight === 100 ? 'bg-emerald-950 text-emerald-300 border border-emerald-700' : 'bg-amber-950 text-amber-300 border border-amber-700'
            }`}>
              Sum: {totalWeight}
            </span>
          </div>

          <div className="space-y-4 text-xs">
            {/* Chla Anomaly */}
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-200">
                  {isMalay ? 'Anomali Klorofil-a (Z-Score)' : 'Chlorophyll-a Anomaly (Z-Score)'}
                </span>
                <span className="font-mono text-cyan-400 font-bold">{safeDraftWeights.chlaAnomaly} pts</span>
              </div>
              <input
                type="range"
                min={10}
                max={70}
                value={safeDraftWeights.chlaAnomaly}
                onChange={(e) => setDraftWeights({ ...safeDraftWeights, chlaAnomaly: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
              <span className="text-[10px] text-slate-500 block">Default: 40 • Phytoplankton biomass surge vs 60d baseline</span>
            </div>

            {/* Wind Stagnation */}
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-200">
                  {isMalay ? 'Genangan Angin (Tenang < 4 m/s)' : 'Wind Stagnation (< 4 m/s)'}
                </span>
                <span className="font-mono text-cyan-400 font-bold">{safeDraftWeights.windStagnation} pts</span>
              </div>
              <input
                type="range"
                min={5}
                max={40}
                value={safeDraftWeights.windStagnation}
                onChange={(e) => setDraftWeights({ ...safeDraftWeights, windStagnation: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
              <span className="text-[10px] text-slate-500 block">Default: 20 • Water column stratification and low dispersal</span>
            </div>

            {/* SST Anomaly */}
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-200">
                  {isMalay ? 'Anomali Suhu Permukaan Laut (SST)' : 'SST Thermal Anomaly'}
                </span>
                <span className="font-mono text-cyan-400 font-bold">{safeDraftWeights.sstAnomaly} pts</span>
              </div>
              <input
                type="range"
                min={5}
                max={30}
                value={safeDraftWeights.sstAnomaly}
                onChange={(e) => setDraftWeights({ ...safeDraftWeights, sstAnomaly: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
              <span className="text-[10px] text-slate-500 block">Default: 15 • Water warming encouraging dinoflagellate metabolic rates</span>
            </div>

            {/* Rainfall Runoff */}
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-200">
                  {isMalay ? 'Hujan Lebat / Larian Muara (7 Hari)' : 'Rainfall & Terrestrial Runoff (7-day)'}
                </span>
                <span className="font-mono text-cyan-400 font-bold">{safeDraftWeights.rainfallRunoff} pts</span>
              </div>
              <input
                type="range"
                min={5}
                max={30}
                value={safeDraftWeights.rainfallRunoff}
                onChange={(e) => setDraftWeights({ ...safeDraftWeights, rainfallRunoff: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
              <span className="text-[10px] text-slate-500 block">Default: 15 • Nutrient loading pulse from agricultural & urban runoff</span>
            </div>

            {/* Chla 3-Day Growth */}
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-200">
                  {isMalay ? 'Kadar Pertumbuhan 3-Hari Klorofil' : '3-Day Chlorophyll Growth Velocity'}
                </span>
                <span className="font-mono text-cyan-400 font-bold">{safeDraftWeights.chla3DayGrowth} pts</span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                value={safeDraftWeights.chla3DayGrowth}
                onChange={(e) => setDraftWeights({ ...safeDraftWeights, chla3DayGrowth: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
              <span className="text-[10px] text-slate-500 block">Default: 10 • Rapid exponential biomass acceleration</span>
            </div>
          </div>
        </div>

        {/* Column 2: Specific Environmental & Alert Level Thresholds */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 shadow-lg space-y-4">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span>{isMalay ? 'Ambang Fizikal & Tahap Amaran' : 'Environmental & Alert Cutoff Thresholds'}</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              {isMalay ? 'Nilai ambang kuantitatif bagi mencetuskan status risiko' : 'Specific quantitative cutoffs for physical triggers'}
            </p>
          </div>

          <div className="space-y-4 text-xs">
            {/* Chla Z-Score Watch */}
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-200">Watch Z-Score Cutoff</span>
                <span className="font-mono text-amber-400 font-bold">+{draftThresholds.chlaZScoreWatch} SD</span>
              </div>
              <input
                type="range"
                step="0.1"
                min={0.5}
                max={2.0}
                value={draftThresholds.chlaZScoreWatch}
                onChange={(e) => setDraftThresholds({ ...draftThresholds, chlaZScoreWatch: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
              <span className="text-[10px] text-slate-500 block">Default: +1.0 SD • Standard deviation above baseline</span>
            </div>

            {/* Chla Z-Score Warning */}
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-200">Warning Z-Score Cutoff</span>
                <span className="font-mono text-orange-400 font-bold">+{draftThresholds.chlaZScoreWarning} SD</span>
              </div>
              <input
                type="range"
                step="0.1"
                min={1.2}
                max={3.0}
                value={draftThresholds.chlaZScoreWarning}
                onChange={(e) => setDraftThresholds({ ...draftThresholds, chlaZScoreWarning: Number(e.target.value) })}
                className="w-full accent-orange-400"
              />
              <span className="text-[10px] text-slate-500 block">Default: +1.8 SD • Substantial anomaly</span>
            </div>

            {/* Score Cutoffs (Watch, Warning, High Risk) */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800">
              <div>
                <label className="text-slate-400 text-[10px] block mb-1">Score Watch</label>
                <input
                  type="number"
                  min={20}
                  max={50}
                  value={draftThresholds.scoreWatch}
                  onChange={(e) => setDraftThresholds({ ...draftThresholds, scoreWatch: Number(e.target.value) })}
                  className="w-full bg-slate-800 border border-slate-700 rounded p-1.5 font-mono text-yellow-400 text-center font-bold"
                />
              </div>

              <div>
                <label className="text-slate-400 text-[10px] block mb-1">Score Warning</label>
                <input
                  type="number"
                  min={40}
                  max={75}
                  value={draftThresholds.scoreWarning}
                  onChange={(e) => setDraftThresholds({ ...draftThresholds, scoreWarning: Number(e.target.value) })}
                  className="w-full bg-slate-800 border border-slate-700 rounded p-1.5 font-mono text-orange-400 text-center font-bold"
                />
              </div>

              <div>
                <label className="text-slate-400 text-[10px] block mb-1">Score High Risk</label>
                <input
                  type="number"
                  min={70}
                  max={95}
                  value={draftThresholds.scoreHighRisk}
                  onChange={(e) => setDraftThresholds({ ...draftThresholds, scoreHighRisk: Number(e.target.value) })}
                  className="w-full bg-slate-800 border border-slate-700 rounded p-1.5 font-mono text-rose-400 text-center font-bold"
                />
              </div>
            </div>

            {/* Wind Stagnation Threshold */}
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-200">Wind Stagnation Cutoff (m/s)</span>
                <span className="font-mono text-cyan-400 font-bold">{draftThresholds.windStagnationThreshold} m/s</span>
              </div>
              <input
                type="range"
                step="0.5"
                min={2.0}
                max={6.0}
                value={draftThresholds.windStagnationThreshold}
                onChange={(e) => setDraftThresholds({ ...draftThresholds, windStagnationThreshold: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </div>

            {/* Heavy Rain Threshold */}
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-200">Heavy Rainfall Threshold (mm/day)</span>
                <span className="font-mono text-cyan-400 font-bold">{draftThresholds.heavyRainThreshold} mm</span>
              </div>
              <input
                type="range"
                step="5"
                min={10}
                max={50}
                value={draftThresholds.heavyRainThreshold}
                onChange={(e) => setDraftThresholds({ ...draftThresholds, heavyRainThreshold: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </div>

            {/* Valid Pixel Min Cutoff */}
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-200">Min Valid Pixel Cutoff (%)</span>
                <span className="font-mono text-cyan-400 font-bold">{draftThresholds.validPixelMinPercent}%</span>
              </div>
              <input
                type="range"
                step="5"
                min={15}
                max={50}
                value={draftThresholds.validPixelMinPercent}
                onChange={(e) => setDraftThresholds({ ...draftThresholds, validPixelMinPercent: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
              <span className="text-[10px] text-slate-500 block">Default: 30% • Observations below this trigger Insufficient Data</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
