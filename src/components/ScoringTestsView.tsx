import React, { useState } from 'react';
import { Language, RiskThresholds, RiskWeights, ScoringTestRunResult } from '../types/hab';
import { runAllScoringTests } from '../services/scoringTestSuite';
import {
  FlaskConical,
  Play,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';

interface ScoringTestsViewProps {
  weights: RiskWeights;
  thresholds: RiskThresholds;
  lang: Language;
}

export const ScoringTestsView: React.FC<ScoringTestsViewProps> = ({
  weights,
  thresholds,
  lang,
}) => {
  const isMalay = lang === 'bm';
  const [testResults, setTestResults] = useState<ScoringTestRunResult[]>(() =>
    runAllScoringTests(weights, thresholds)
  );
  const [running, setRunning] = useState<boolean>(false);

  const handleRunTests = () => {
    setRunning(true);
    setTimeout(() => {
      const results = runAllScoringTests(weights, thresholds);
      setTestResults(results);
      setRunning(false);
    }, 250);
  };

  const totalTests = testResults.length;
  const passedCount = testResults.filter((r) => r.passed).length;
  const allPassed = passedCount === totalTests;

  const getLevelBadge = (level: string) => {
    switch (level) {
      case 'high_risk':
        return 'bg-rose-950 text-rose-300 border-rose-700';
      case 'warning':
        return 'bg-orange-950 text-orange-300 border-orange-700';
      case 'watch':
        return 'bg-yellow-950 text-yellow-300 border-yellow-700';
      case 'insufficient_data':
        return 'bg-slate-800 text-slate-300 border-slate-700';
      case 'normal':
      default:
        return 'bg-emerald-950 text-emerald-300 border-emerald-700';
    }
  };

  return (
    <div className="space-y-6 w-full max-w-[1920px] mx-auto animate-fade-in text-slate-100">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-purple-950 text-purple-400 rounded-xl border border-purple-800">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">
              {isMalay ? 'Ujian Enjin Pemarkahan Terbina Dalam' : 'Built-In Scoring Engine Test Suite'}
            </h2>
            <p className="text-xs text-slate-400">
              {isMalay
                ? 'Jalankan senario peraturan bio-optik dan meteorologi untuk mengesahkan kestabilan pengelasan risiko'
                : 'Execute synthetic baseline and extreme scenarios against the risk scoring function to verify rule compliance'}
            </p>
          </div>
        </div>

        <button
          onClick={handleRunTests}
          disabled={running}
          className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-2 transition-all shadow-md disabled:opacity-50 cursor-pointer"
        >
          <Play className={`w-4 h-4 fill-current ${running ? 'animate-spin' : ''}`} />
          <span>{running ? (isMalay ? 'Menjalankan...' : 'Executing Tests...') : (isMalay ? 'Jalankan Semua Ujian' : 'Run All Tests')}</span>
        </button>
      </div>

      {/* Summary KPI Banner */}
      <div
        className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          allPassed
            ? 'bg-emerald-950/40 border-emerald-600/70 text-emerald-200'
            : 'bg-rose-950/40 border-rose-600/70 text-rose-200'
        }`}
      >
        <div className="flex items-center gap-3">
          {allPassed ? (
            <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
          ) : (
            <XCircle className="w-7 h-7 text-rose-400 shrink-0" />
          )}
          <div>
            <h3 className="text-sm font-bold text-white">
              {allPassed
                ? (isMalay ? 'Semua Ujian Peraturan Berjaya (100% Lulus)' : 'All Scoring Rule Tests Passed (100% Pass Rate)')
                : `${passedCount} of ${totalTests} Tests Passed`}
            </h3>
            <p className="text-xs text-slate-300">
              {isMalay
                ? 'Enjin pengiraan mematuhi kesemua 5 peraturan teras: pengasingan anomali, ambang awan 30%, mitigasi kekeruhan, dan pengelasan risiko tinggi.'
                : 'The scoring function strictly adheres to all 5 core rules: single-driver capping, 30% cloud cutoff, turbid sediment mitigation, and compounding high-risk triggers.'}
            </p>
          </div>
        </div>

        <div className="font-mono text-base font-extrabold px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-center">
          {passedCount} / {totalTests} PASSED
        </div>
      </div>

      {/* Test Scenarios List */}
      <div className="space-y-4">
        {testResults.map((tr, idx) => {
          const sc = tr.scenario;
          const inp = sc.inputs;

          return (
            <div
              key={sc.id}
              className={`p-4 rounded-xl border bg-slate-900 shadow-lg space-y-3 transition-colors ${
                tr.passed ? 'border-slate-800' : 'border-rose-600/80 bg-rose-950/20'
              }`}
            >
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">
                    #{idx + 1}
                  </span>
                  <span className="font-bold text-sm text-slate-100">
                    {isMalay ? sc.nameBM : sc.name}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider border ${
                      tr.passed
                        ? 'bg-emerald-950 text-emerald-400 border-emerald-700'
                        : 'bg-rose-950 text-rose-300 border-rose-700'
                    }`}
                  >
                    {tr.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    {tr.passed ? 'PASSED' : 'FAILED'}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                {sc.description}
              </p>

              {/* Inputs Matrix */}
              <div className="bg-slate-950/80 p-3 rounded-lg border border-slate-800 space-y-1.5">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                  Test Inputs Matrix
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 text-xs font-mono">
                  <div className="bg-slate-900 p-1.5 rounded">
                    <span className="text-slate-500 text-[10px] block">Chl-a Anomaly</span>
                    <span className="text-emerald-400 font-semibold">{inp.chlaZScore != null ? `${inp.chlaZScore > 0 ? '+' : ''}${inp.chlaZScore} SD` : 'N/A'}</span>
                  </div>
                  <div className="bg-slate-900 p-1.5 rounded">
                    <span className="text-slate-500 text-[10px] block">Valid Pixels</span>
                    <span className={inp.validPixelPct < 30 ? 'text-rose-400 font-bold' : 'text-purple-400'}>{inp.validPixelPct}%</span>
                  </div>
                  <div className="bg-slate-900 p-1.5 rounded">
                    <span className="text-slate-500 text-[10px] block">SST Anomaly</span>
                    <span className="text-sky-400 font-semibold">{inp.sstAnomaly != null ? `+${inp.sstAnomaly}°C` : 'N/A'}</span>
                  </div>
                  <div className="bg-slate-900 p-1.5 rounded">
                    <span className="text-slate-500 text-[10px] block">Wind Stagnation</span>
                    <span className="text-amber-400 font-semibold">{inp.windStagnationDays} days</span>
                  </div>
                  <div className="bg-slate-900 p-1.5 rounded">
                    <span className="text-slate-500 text-[10px] block">7-Day Rain</span>
                    <span className="text-blue-400 font-semibold">{inp.rain7DaySum} mm</span>
                  </div>
                  <div className="bg-slate-900 p-1.5 rounded">
                    <span className="text-slate-500 text-[10px] block">Turbid Zone</span>
                    <span className="text-slate-300 font-semibold">{inp.isTurbidAffected ? 'Yes (Sediment)' : 'No'}</span>
                  </div>
                </div>
              </div>

              {/* Outputs vs Expected */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-950/50 p-2.5 rounded-lg border border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Expected Classification:</span>
                  <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase border ${getLevelBadge(sc.expectedLevel)}`}>
                    {sc.expectedLevel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Computed Output:</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-200">
                      Score: {tr.computedScore !== null ? `${tr.computedScore}/100` : 'N/A'}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase border ${getLevelBadge(tr.computedLevel)}`}>
                      {tr.computedLevel}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-400">
                <strong>Rule Rationale: </strong>
                <span>{sc.ruleExplanation}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
