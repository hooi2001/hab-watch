import React, { useState, useEffect } from 'react';
import { AreaConfig, Language } from '../types/hab';
import {
  AreaWatchlistSubscription,
  getStoredWatchlist,
  saveWatchlist,
  requestBrowserNotificationPermission,
  sendBrowserPushNotification,
} from '../services/watchlistService';
import {
  Bell,
  X,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  Smartphone,
  Mail,
  Shield,
  Send,
  Droplets,
  CloudRain,
  Wind,
} from 'lucide-react';

interface WatchlistModalProps {
  isOpen: boolean;
  onClose: () => void;
  areas: AreaConfig[];
  currentAreaId: string;
  lang: Language;
}

export const WatchlistModal: React.FC<WatchlistModalProps> = ({
  isOpen,
  onClose,
  areas,
  currentAreaId,
  lang,
}) => {
  const isMalay = lang === 'bm';
  const [watchlist, setWatchlist] = useState<AreaWatchlistSubscription[]>([]);
  const [browserPermGranted, setBrowserPermGranted] = useState<boolean>(false);

  // Form state for adding/editing a subscription
  const [isAdding, setIsAdding] = useState<boolean>(false);
  const [selectedAreaId, setSelectedAreaId] = useState<string>(currentAreaId || areas[0]?.id || 'johor-strait');
  const [minRiskScore, setMinRiskScore] = useState<number>(60);
  const [notifyOnChlaSpike, setNotifyOnChlaSpike] = useState<boolean>(true);
  const [notifyOnNeapRunoff, setNotifyOnNeapRunoff] = useState<boolean>(true);
  const [notifyOnHazeAsh, setNotifyOnHazeAsh] = useState<boolean>(true);
  const [userEmail, setUserEmail] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const stored = getStoredWatchlist();
      setWatchlist(stored);
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setBrowserPermGranted(Notification.permission === 'granted');
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRequestPermission = async () => {
    const granted = await requestBrowserNotificationPermission();
    setBrowserPermGranted(granted);
    if (granted) {
      sendBrowserPushNotification(
        isMalay ? '✅ Pemberitahuan Diaktifkan!' : '✅ Notifications Enabled!',
        isMalay
          ? 'Anda akan menerima amaran automatik sekiranya risiko alga meningkat.'
          : 'You will receive instant alerts when algal bloom risk exceeds your threshold.'
      );
      setFeedbackMsg(isMalay ? 'Kebenaran pemberitahuan diberikan!' : 'Notification permission granted!');
    } else {
      setFeedbackMsg(isMalay ? 'Pemberitahuan disekat oleh pelayar.' : 'Notifications blocked by browser.');
    }
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const handleTestNotification = () => {
    sendBrowserPushNotification(
      '⚠️ UJIAN AMARAN HAB: Selat Johor',
      'Skor Risiko: 72/100 (AMARAN TINGGI). Lonjakan klorofil dikesan semasa Pasang Anak. Sila sediakan pengudaraan sangkar.'
    );
    setFeedbackMsg(isMalay ? 'Ujian pemberitahuan dihantar!' : 'Test notification sent!');
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const handleSaveSubscription = (e: React.FormEvent) => {
    e.preventDefault();
    const area = areas.find((a) => a.id === selectedAreaId);
    const areaName = area ? (isMalay ? area.nameBM : area.name) : selectedAreaId;

    const newSub: AreaWatchlistSubscription = {
      id: `sub-${Date.now()}`,
      areaId: selectedAreaId,
      areaName,
      minRiskScore,
      notifyOnChlaSpike,
      notifyOnNeapRunoff,
      notifyOnHazeAsh,
      browserNotificationEnabled: browserPermGranted,
      userEmail: userEmail.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const updated = [newSub, ...watchlist.filter((w) => w.areaId !== selectedAreaId)];
    setWatchlist(updated);
    saveWatchlist(updated);
    setIsAdding(false);
    setFeedbackMsg(isMalay ? 'Langganan amaran disimpan!' : 'Alert subscription saved successfully!');
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const handleDeleteSubscription = (id: string) => {
    const updated = watchlist.filter((w) => w.id !== id);
    setWatchlist(updated);
    saveWatchlist(updated);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-slate-900 via-slate-800 to-cyan-950/60 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>{isMalay ? 'Langganan Amaran & Zon Pantauan' : 'My Watchlist & Custom Alerts'}</span>
              </h2>
              <p className="text-xs text-slate-400">
                {isMalay
                  ? 'Tetapkan kawasan sangkar atau pesisir anda dan terima amaran automatik bila melepasi ambang.'
                  : 'Define your area of interest and receive instant alerts when danger thresholds trigger.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback Alert */}
        {feedbackMsg && (
          <div className="bg-cyan-950/80 border-b border-cyan-700/80 px-4 py-2 text-xs text-cyan-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}

        {/* Body Content */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1 text-xs">
          {/* Browser Push Permission Banner */}
          <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Smartphone className={`w-5 h-5 shrink-0 ${browserPermGranted ? 'text-emerald-400' : 'text-amber-400'}`} />
              <div>
                <span className="font-bold text-white block">
                  {isMalay ? 'Pemberitahuan Pelayar (Push Alert)' : 'Browser Push Notifications'}
                </span>
                <span className="text-slate-400 text-[11px]">
                  {browserPermGranted
                    ? isMalay
                      ? '✓ Aktif — Telefon & komputer anda akan berbunyi bila amaran dikesan.'
                      : '✓ Active — Your phone or laptop will ring when a risk surge occurs.'
                    : isMalay
                    ? 'Diperlukan untuk menerima amaran walaupun aplikasi ditutup.'
                    : 'Required to receive background alert chimes even when tab is closed.'}
                </span>
              </div>
            </div>
            {browserPermGranted ? (
              <button
                onClick={handleTestNotification}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 font-bold border border-slate-700 transition-colors shrink-0"
              >
                {isMalay ? 'Uji Bunyi' : 'Test Ring'}
              </button>
            ) : (
              <button
                onClick={handleRequestPermission}
                className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold shadow-md transition-colors shrink-0"
              >
                {isMalay ? 'Aktifkan' : 'Enable'}
              </button>
            )}
          </div>

          {/* Add Subscription Form */}
          {isAdding ? (
            <form onSubmit={handleSaveSubscription} className="p-4 rounded-xl bg-slate-950 border border-cyan-800/80 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                  <Sliders className="w-4 h-4" />
                  {isMalay ? 'Konfigurasi Zon & Ambang Amaran' : 'Configure Monitored Zone & Trigger'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Area Selection */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  {isMalay ? 'Pilih Kawasan / Zon Sangkar:' : 'Select Area / Fish Farm Sector:'}
                </label>
                <select
                  value={selectedAreaId}
                  onChange={(e) => setSelectedAreaId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg p-2 font-medium"
                >
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {isMalay ? a.nameBM : a.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Risk Score Threshold */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1 flex items-center justify-between">
                  <span>{isMalay ? 'Bila Hendak Diberi Amaran?' : 'When to Trigger Alert?'}</span>
                  <span className="font-mono text-cyan-400 font-bold">Skor ≥ {minRiskScore}/100</span>
                </label>
                <div className="grid grid-cols-3 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setMinRiskScore(35)}
                    className={`py-1.5 px-2 rounded-lg border text-center transition-all ${
                      minRiskScore === 35
                        ? 'bg-amber-950 text-amber-200 border-amber-500 font-bold ring-1 ring-amber-500'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    Watch (≥35)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMinRiskScore(60)}
                    className={`py-1.5 px-2 rounded-lg border text-center transition-all ${
                      minRiskScore === 60
                        ? 'bg-orange-950 text-orange-200 border-orange-500 font-bold ring-1 ring-orange-500'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    Warning (≥60) 🌟
                  </button>
                  <button
                    type="button"
                    onClick={() => setMinRiskScore(80)}
                    className={`py-1.5 px-2 rounded-lg border text-center transition-all ${
                      minRiskScore === 80
                        ? 'bg-rose-950 text-rose-200 border-rose-500 font-bold ring-1 ring-rose-500'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    High Risk (≥80)
                  </button>
                </div>
              </div>

              {/* Specific Trigger Checkboxes */}
              <div className="space-y-2 pt-1 border-t border-slate-800">
                <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold block">
                  {isMalay ? 'Pemicu Bio-Fizikal Tambahan:' : 'Additional Environmental Triggers:'}
                </span>

                <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white">
                  <input
                    type="checkbox"
                    checked={notifyOnChlaSpike}
                    onChange={(e) => setNotifyOnChlaSpike(e.target.checked)}
                    className="rounded bg-slate-900 border-slate-700 text-cyan-500"
                  />
                  <Droplets className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isMalay ? 'Lonjakan Klorofil Mendadak (> 3.5 mg/m³)' : 'Sudden Chlorophyll Surge (> 3.5 mg/m³)'}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white">
                  <input
                    type="checkbox"
                    checked={notifyOnNeapRunoff}
                    onChange={(e) => setNotifyOnNeapRunoff(e.target.checked)}
                    className="rounded bg-slate-900 border-slate-700 text-cyan-500"
                  />
                  <CloudRain className="w-3.5 h-3.5 text-blue-400" />
                  <span>{isMalay ? 'Pasang Anak (Air Pegun) + Larian Hujan Lebat' : 'Neap Tide Stagnation + Heavy Rain Runoff'}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white">
                  <input
                    type="checkbox"
                    checked={notifyOnHazeAsh}
                    onChange={(e) => setNotifyOnHazeAsh(e.target.checked)}
                    className="rounded bg-slate-900 border-slate-700 text-cyan-500"
                  />
                  <Wind className="w-3.5 h-3.5 text-amber-400" />
                  <span>{isMalay ? 'Jerebu Merentas Sempadan / Enapan Abu' : 'Transboundary Haze & Aerosol Deposition'}</span>
                </label>
              </div>

              {/* Notification Email */}
              <div className="pt-1">
                <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{isMalay ? 'Emel untuk Salinan Amaran (Pilihan):' : 'Alert Email Copy (Optional):'}</span>
                </label>
                <input
                  type="email"
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                  placeholder="penternak@gmail.com"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-white placeholder-slate-500 font-mono text-xs"
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  {isMalay ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold shadow-md"
                >
                  {isMalay ? 'Simpan Langganan' : 'Save Subscription'}
                </button>
              </div>
            </form>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-slate-200">
                  {isMalay ? 'Zon Pantauan Aktif Anda:' : 'Your Active Watchlist Sectors:'}
                </span>
                <button
                  onClick={() => setIsAdding(true)}
                  className="px-3 py-1.5 bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-bold rounded-lg flex items-center gap-1.5 shadow-md"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isMalay ? 'Tambah Kawasan' : 'Add Monitored Area'}</span>
                </button>
              </div>

              {watchlist.length === 0 ? (
                <div className="p-8 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-2">
                  <Bell className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="text-slate-400 font-medium">
                    {isMalay
                      ? 'Anda belum menetapkan sebarang zon amaran khusus.'
                      : 'You do not have any custom monitored sectors yet.'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {isMalay
                      ? 'Klik butang "Tambah Kawasan" di atas untuk memilih sangkar atau teluk anda.'
                      : 'Click "Add Monitored Area" above to get alerted when your bay enters danger.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {watchlist.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 flex items-start justify-between gap-3 shadow-md transition-all"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-white">{item.areaName}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-950 text-amber-300 border border-amber-800">
                            Trigger: Skor ≥ {item.minRiskScore}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          {item.notifyOnChlaSpike && <span>• Klorofil &gt;3.5</span>}
                          {item.notifyOnNeapRunoff && <span>• Pasang Anak + Hujan</span>}
                          {item.notifyOnHazeAsh && <span>• Jerebu/Abu</span>}
                          {item.userEmail && <span className="font-mono text-cyan-400">✉️ {item.userEmail}</span>}
                        </div>
                      </div>

                      <button
                        onClick={() => handleDeleteSubscription(item.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-900 rounded-lg transition-colors cursor-pointer"
                        title="Delete subscription"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
