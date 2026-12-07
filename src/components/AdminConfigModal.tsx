import React, { useState } from 'react';
import {
  AreaConfig,
  Language,
  OfficialConfirmation,
  RiskThresholds,
  RiskWeights,
} from '../types/hab';
import { getTranslation } from '../translations/i18n';
import {
  X,
  Sliders,
  ShieldAlert,
  RotateCcw,
  Save,
  Plus,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import {
  DEFAULT_RISK_THRESHOLDS,
  DEFAULT_RISK_WEIGHTS,
} from '../config/defaults';

interface AdminConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  areas: AreaConfig[];
  weights: RiskWeights;
  onUpdateWeights: (weights: RiskWeights) => void;
  thresholds: RiskThresholds;
  onUpdateThresholds: (thresholds: RiskThresholds) => void;
  officialConfirmations: OfficialConfirmation[];
  onUpdateOfficialConfirmations: (confirmations: OfficialConfirmation[]) => void;
  lang: Language;
}

export const AdminConfigModal: React.FC<AdminConfigModalProps> = ({
  isOpen,
  onClose,
  areas,
  weights,
  onUpdateWeights,
  thresholds,
  onUpdateThresholds,
  officialConfirmations,
  onUpdateOfficialConfirmations,
  lang,
}) => {
  if (!isOpen) return null;
  const t = getTranslation(lang);

  const [localWeights, setLocalWeights] = useState<RiskWeights>(() => ({
    ...DEFAULT_RISK_WEIGHTS,
    ...(weights || {}),
  }));
  const [localThresholds, setLocalThresholds] = useState<RiskThresholds>(() => ({
    ...DEFAULT_RISK_THRESHOLDS,
    ...(thresholds || {}),
  }));
  const [localConfirmations, setLocalConfirmations] = useState<OfficialConfirmation[]>([
    ...officialConfirmations,
  ]);

  // Form for adding a new official confirmation
  const [newNoticeAreaId, setNewNoticeAreaId] = useState(areas[0]?.id || 'johor-strait');
  const [newNoticeSource, setNewNoticeSource] = useState('');
  const [newNoticeLink, setNewNoticeLink] = useState('');
  const [newNoticeDate, setNewNoticeDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [newNoticeSpecies, setNewNoticeSpecies] = useState('');
  const [newNoticeNotes, setNewNoticeNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const safeLocalWeights: RiskWeights = {
    chlaAnomaly: localWeights?.chlaAnomaly ?? 40,
    windStagnation: localWeights?.windStagnation ?? 20,
    sstAnomaly: localWeights?.sstAnomaly ?? 15,
    rainfallRunoff: localWeights?.rainfallRunoff ?? 15,
    chla3DayGrowth: localWeights?.chla3DayGrowth ?? 10,
  };

  const weightSum =
    safeLocalWeights.chlaAnomaly +
    safeLocalWeights.windStagnation +
    safeLocalWeights.sstAnomaly +
    safeLocalWeights.rainfallRunoff +
    safeLocalWeights.chla3DayGrowth;

  const handleSave = () => {
    onUpdateWeights(localWeights);
    onUpdateThresholds(localThresholds);
    onUpdateOfficialConfirmations(localConfirmations);
    onClose();
  };

  const handleResetDefaults = () => {
    setLocalWeights({ ...DEFAULT_RISK_WEIGHTS });
    setLocalThresholds({ ...DEFAULT_RISK_THRESHOLDS });
  };

  const handleAddNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoticeSource.trim() || !newNoticeLink.trim() || !newNoticeDate.trim()) {
      setFormError('Source name, official URL link, and date are required fields.');
      return;
    }

    const newNotice: OfficialConfirmation = {
      id: `conf-${Date.now()}`,
      areaId: newNoticeAreaId,
      sourceName: newNoticeSource.trim(),
      link: newNoticeLink.trim(),
      date: newNoticeDate.trim(),
      speciesMentioned: newNoticeSpecies.trim() || undefined,
      notes: newNoticeNotes.trim() || 'Official advisory notice issued by fisheries authority.',
    };

    setLocalConfirmations([newNotice, ...localConfirmations]);
    setNewNoticeSource('');
    setNewNoticeLink('');
    setNewNoticeSpecies('');
    setNewNoticeNotes('');
    setFormError(null);
  };

  const handleDeleteNotice = (id: string) => {
    setLocalConfirmations(localConfirmations.filter((c) => c.id !== id));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-950 text-amber-400 rounded-xl border border-amber-800/80">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                {t.adminModal.title}
              </h2>
              <p className="text-xs text-slate-400">
                {t.adminModal.subtitle}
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
          {/* Section 1: Risk Indicator Weights */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-200 uppercase tracking-wider text-xs">
                {t.adminModal.weightsTitle}
              </h3>
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                  weightSum === 100
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                    : 'bg-rose-950 text-rose-400 border border-rose-800'
                }`}
              >
                Sum: {weightSum} / 100
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Chlorophyll Anomaly Weight (Z-Score): {safeLocalWeights.chlaAnomaly}
                </label>
                <input
                  type="range"
                  min={0}
                  max={70}
                  value={safeLocalWeights.chlaAnomaly}
                  onChange={(e) =>
                    setLocalWeights({ ...safeLocalWeights, chlaAnomaly: Number(e.target.value) })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Wind Stagnation Weight (&lt;4 m/s): {safeLocalWeights.windStagnation}
                </label>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={safeLocalWeights.windStagnation}
                  onChange={(e) =>
                    setLocalWeights({ ...safeLocalWeights, windStagnation: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  SST Thermal Anomaly Weight: {safeLocalWeights.sstAnomaly}
                </label>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={safeLocalWeights.sstAnomaly}
                  onChange={(e) =>
                    setLocalWeights({ ...safeLocalWeights, sstAnomaly: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Rainfall / Runoff Shock Weight: {safeLocalWeights.rainfallRunoff}
                </label>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={safeLocalWeights.rainfallRunoff}
                  onChange={(e) =>
                    setLocalWeights({ ...safeLocalWeights, rainfallRunoff: Number(e.target.value) })
                  }
                  className="w-full accent-blue-400"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  3-Day Chlorophyll Growth Rate Weight: {safeLocalWeights.chla3DayGrowth}
                </label>
                <input
                  type="range"
                  min={0}
                  max={30}
                  value={safeLocalWeights.chla3DayGrowth}
                  onChange={(e) =>
                    setLocalWeights({ ...safeLocalWeights, chla3DayGrowth: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Trigger Thresholds */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-3">
            <h3 className="font-bold text-slate-200 uppercase tracking-wider text-xs">
              {t.adminModal.thresholdsTitle}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Wind Stagnation Threshold (m/s)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={localThresholds.windStagnationThreshold}
                  onChange={(e) =>
                    setLocalThresholds({
                      ...localThresholds,
                      windStagnationThreshold: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono text-xs focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Heavy Rain Threshold (mm/day)
                </label>
                <input
                  type="number"
                  step="5"
                  value={localThresholds.heavyRainThreshold}
                  onChange={(e) =>
                    setLocalThresholds({
                      ...localThresholds,
                      heavyRainThreshold: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono text-xs focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Min Valid Pixels (%)
                </label>
                <input
                  type="number"
                  step="5"
                  value={localThresholds.validPixelMinPercent}
                  onChange={(e) =>
                    setLocalThresholds({
                      ...localThresholds,
                      validPixelMinPercent: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono text-xs focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Z-Score Watch Trigger (SD)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={localThresholds.chlaZScoreWatch}
                  onChange={(e) =>
                    setLocalThresholds({
                      ...localThresholds,
                      chlaZScoreWatch: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono text-xs focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Z-Score Warning Trigger (SD)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={localThresholds.chlaZScoreWarning}
                  onChange={(e) =>
                    setLocalThresholds({
                      ...localThresholds,
                      chlaZScoreWarning: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono text-xs focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Z-Score High Risk Trigger (SD)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={localThresholds.chlaZScoreHighRisk}
                  onChange={(e) =>
                    setLocalThresholds({
                      ...localThresholds,
                      chlaZScoreHighRisk: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono text-xs focus:ring-1 focus:ring-cyan-500"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Official Confirmation Management */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-500" />
              <div>
                <h3 className="font-bold text-slate-200 uppercase tracking-wider text-xs">
                  {t.adminModal.officialNoticesTitle}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Required fields: Source Name, Official Link, Date. Appears on dashboard and map.
                </p>
              </div>
            </div>

            {/* Existing notices */}
            <div className="space-y-2">
              {localConfirmations.length === 0 ? (
                <div className="p-3 bg-slate-900/50 rounded-lg text-slate-500 text-xs italic">
                  No active official confirmations recorded.
                </div>
              ) : (
                localConfirmations.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex items-start justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-bold text-rose-400">{item.sourceName}</span>
                        <span className="font-mono text-[10px] bg-slate-800 px-1.5 py-0.5 rounded text-slate-300">
                          {item.date}
                        </span>
                        <span className="text-[10px] bg-cyan-950 text-cyan-300 px-1.5 py-0.5 rounded">
                          {areas.find((a) => a.id === item.areaId)?.name || item.areaId}
                        </span>
                      </div>
                      <p className="text-slate-300 text-[11px] mb-1">{item.notes}</p>
                      {item.speciesMentioned && (
                        <div className="text-[10px] font-mono text-purple-400 mb-1">
                          Species: {item.speciesMentioned}
                        </div>
                      )}
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-cyan-400 hover:underline text-[10px] font-mono"
                      >
                        {item.link}
                      </a>
                    </div>
                    <button
                      onClick={() => handleDeleteNotice(item.id)}
                      className="p-1 text-slate-400 hover:text-rose-400 transition-colors"
                      title="Delete notice"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Add New Notice Form */}
            <form
              onSubmit={handleAddNotice}
              className="bg-slate-900/80 p-3.5 rounded-xl border border-slate-700/80 space-y-2.5 text-xs"
            >
              <div className="font-bold text-slate-200 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-cyan-400" />
                {t.adminModal.addNotice}
              </div>

              {formError && (
                <div className="p-2 bg-rose-950/60 border border-rose-800 text-rose-300 rounded text-[11px] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-0.5">
                    Target Area
                  </label>
                  <select
                    value={newNoticeAreaId}
                    onChange={(e) => setNewNoticeAreaId(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-1.5 text-slate-200"
                  >
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-0.5">
                    Notice Date (YYYY-MM-DD) *
                  </label>
                  <input
                    type="date"
                    value={newNoticeDate}
                    onChange={(e) => setNewNoticeDate(e.target.value)}
                    required
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-1.5 text-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-0.5">
                    Official Source Name *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Department of Fisheries Malaysia (DOF)"
                    value={newNoticeSource}
                    onChange={(e) => setNewNoticeSource(e.target.value)}
                    required
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-1.5 text-slate-200"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-0.5">
                    Official Source URL Link *
                  </label>
                  <input
                    type="url"
                    placeholder="https://www.dof.gov.my/..."
                    value={newNoticeLink}
                    onChange={(e) => setNewNoticeLink(e.target.value)}
                    required
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-1.5 text-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-0.5">
                    Phytoplankton Species (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Karlodinium veneficum"
                    value={newNoticeSpecies}
                    onChange={(e) => setNewNoticeSpecies(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-1.5 text-slate-200"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-0.5">
                    Advisory Summary Notes
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Precautionary red tide alert issued for aquaculture..."
                    value={newNoticeNotes}
                    onChange={(e) => setNewNoticeNotes(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-1.5 text-slate-200"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-semibold text-xs flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Official Notice
              </button>
            </form>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <button
            onClick={handleResetDefaults}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.adminModal.resetDefaults}
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              {t.adminModal.saveChanges}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
