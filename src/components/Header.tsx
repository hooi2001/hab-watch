import React from 'react';
import { AreaConfig, Language } from '../types/hab';
import { getTranslation } from '../translations/i18n';
import {
  Waves,
  FileText,
  Database,
  Sliders,
  RefreshCw,
  Lock,
  ShieldCheck,
  Bell,
  UserPlus,
  Users,
  MapPin,
  ChevronDown,
  FlaskConical,
  History,
  Search,
  Calendar,
} from 'lucide-react';
import { CurrentUserSession } from '../services/accessControlService';

interface HeaderProps {
  areas: AreaConfig[];
  currentArea: AreaConfig;
  onSelectArea: (area: AreaConfig) => void;
  lang: Language;
  onToggleLang: () => void;
  isDemoMode: boolean;
  onToggleDemoMode: () => void;
  onOpenSourcesModal: () => void;
  onOpenAdminModal: () => void;
  loading: boolean;
  onRefreshData: () => void;
  dataSourceStatus: {
    satelliteStatus: 'live-direct' | 'live-proxy' | 'failed' | 'demo';
    weatherStatus: 'live' | 'failed' | 'demo';
  };
  isPublicView?: boolean;
  onTogglePublicView?: () => void;
  isAdminLoggedIn?: boolean;
  onOpenAdminLogin?: () => void;
  onAdminLogout?: () => void;
  onOpenWatchlist?: () => void;
  activeWatchlistCount?: number;
  onOpenAccessRequest?: () => void;
  onOpenAccessManagement?: () => void;
  currentUserSession?: CurrentUserSession | null;
  onUserLogout?: () => void;
  onOpenBulletinModal?: () => void;
  onOpenScientistWorkbench?: () => void;
  onOpenPrecisionModal?: () => void;
  onOpenDateLocationSearch?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  areas,
  currentArea,
  onSelectArea,
  lang,
  onToggleLang,
  isDemoMode,
  onToggleDemoMode,
  onOpenSourcesModal,
  onOpenAdminModal,
  loading,
  onRefreshData,
  dataSourceStatus,
  isPublicView = false,
  isAdminLoggedIn = false,
  onOpenAdminLogin,
  onAdminLogout,
  onOpenWatchlist,
  activeWatchlistCount = 0,
  onOpenAccessRequest,
  onOpenAccessManagement,
  currentUserSession,
  onUserLogout,
  onOpenBulletinModal,
  onOpenScientistWorkbench,
  onOpenPrecisionModal,
  onOpenDateLocationSearch,
}) => {
  const t = getTranslation(lang);
  const isMalay = lang === 'bm';

  return (
    <header className="bg-slate-900/95 border-b border-slate-800 text-slate-100 px-3 sm:px-5 py-2 shrink-0 shadow-lg relative z-20 backdrop-blur-md">
      <div className="w-full max-w-[1920px] mx-auto flex items-center justify-between gap-2 sm:gap-3 overflow-x-auto scrollbar-none">
        {/* Left Section: Brand & Streamlined Active Location Pill */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Brand Identity */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-emerald-600 flex items-center justify-center shadow-md shadow-cyan-950/50 ring-1 ring-cyan-400/40 shrink-0">
              <Waves className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap">
                  {t.appTitle}
                </span>
                <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-cyan-950/80 text-cyan-300 border border-cyan-700/60 shadow-sm shrink-0">
                  Advisory
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium hidden 2xl:block leading-tight truncate max-w-[240px]">
                {t.appSubtitle}
              </p>
            </div>
          </div>

          {/* Vertical Divider */}
          <div className="hidden sm:block h-6 w-px bg-slate-800 shrink-0" />

          {/* Sleek, Non-Overlapping Location Selector Pill (Zero Overlap with Right Toolbar) */}
          <div className="flex items-center gap-1 bg-slate-950/80 border border-slate-700/80 hover:border-cyan-500/60 rounded-xl px-2 py-1 transition-all shadow-inner shrink-0">
            {onOpenDateLocationSearch ? (
              <button
                type="button"
                onClick={onOpenDateLocationSearch}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-cyan-300 cursor-pointer group"
                title={isMalay ? 'Klik untuk tukar lokasi atau cari tarikh' : 'Click to switch location or search date'}
              >
                <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0 group-hover:scale-110 transition-transform" />
                <span className="max-w-[110px] sm:max-w-[145px] md:max-w-[170px] truncate font-medium">
                  {isMalay ? currentArea.nameBM : currentArea.name}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-400 group-hover:text-cyan-400 shrink-0" />
              </button>
            ) : (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="max-w-[110px] sm:max-w-[150px] truncate">
                  {isMalay ? currentArea.nameBM : currentArea.name}
                </span>
              </div>
            )}

            <button
              onClick={onRefreshData}
              disabled={loading}
              title={isMalay ? 'Segarkan data kawasan' : 'Refresh area data'}
              className="p-1 rounded-md hover:bg-slate-800 text-slate-400 hover:text-cyan-300 disabled:opacity-50 transition-colors shrink-0 cursor-pointer ml-0.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
            </button>
          </div>
        </div>

        {/* Right Section: Clean, Cohesive Operations Toolbar */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Loading Indicator */}
          {loading && (
            <div className="px-2 py-1 rounded-lg text-xs font-semibold bg-amber-950/80 text-amber-300 border border-amber-600/70 flex items-center gap-1 shadow-sm animate-pulse shrink-0">
              <RefreshCw className="w-3 h-3 text-amber-400 animate-spin shrink-0" />
              <span className="hidden sm:inline">{isMalay ? 'Memuatkan...' : 'Loading...'}</span>
            </div>
          )}

          {/* Live Satellite Status Pill */}
          <div
            className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-950/60 text-emerald-300 border border-emerald-700/60 select-none shadow-sm shrink-0"
            title="Real-time NOAA ERDDAP VIIRS/MODIS & Open-Meteo weather/marine telemetry"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[11px] font-semibold">{isMalay ? 'Satelit & Cuaca' : 'NOAA & Weather'}</span>
          </div>

          {/* Area Watchlist Button */}
          {onOpenWatchlist && (
            <button
              onClick={onOpenWatchlist}
              className="relative px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 hover:border-cyan-500/60 flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer shrink-0"
              title={isMalay ? 'Kawasan Amaran & Tetapan Ambang' : 'Area Watchlist & Threshold Alerts'}
            >
              <Bell className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="hidden 2xl:inline">{isMalay ? 'Amaran' : 'Watchlist'}</span>
              {activeWatchlistCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-cyan-500 text-slate-950 font-bold text-[10px] leading-tight">
                  {activeWatchlistCount}
                </span>
              )}
            </button>
          )}

          {/* Official HAB Situation Bulletin Button */}
          {onOpenBulletinModal && (
            <button
              onClick={onOpenBulletinModal}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-teal-950/80 hover:bg-teal-900 text-teal-200 border border-teal-600/70 hover:border-teal-400 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-sm"
              title={isMalay ? 'Jana Ringkasan Situasi Penyelidikan (PDF)' : 'Generate Research Advisory Summary (PDF)'}
            >
              <FileText className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span className="hidden xl:inline">{isMalay ? 'Ringkasan PDF' : 'Summary PDF'}</span>
            </button>
          )}

          {/* Scientist Research & Wet-Lab Calibration Workbench Button */}
          {onOpenScientistWorkbench && (
            <button
              onClick={onOpenScientistWorkbench}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-950/80 hover:bg-indigo-900 text-indigo-200 border border-indigo-600/70 hover:border-indigo-400 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-sm"
              title={isMalay ? 'Meja Kerja Saintis: Eksport CSV/GeoJSON & Asimilasi Makmal Basah' : 'Scientist Workbench: Raw CSV/GeoJSON Export & Wet-Lab Sample Assimilation'}
            >
              <FlaskConical className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="hidden xl:inline">{isMalay ? 'Makmal & Data' : 'Research & Lab'}</span>
            </button>
          )}

          {/* Search Date & Location Button */}
          {onOpenDateLocationSearch && (
            <button
              onClick={onOpenDateLocationSearch}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-cyan-950/80 hover:bg-cyan-900 text-cyan-200 border border-cyan-600/70 hover:border-cyan-400 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-sm"
              title={isMalay ? 'Cari Tarikh & Lokasi Tertentu' : 'Search Specific Date & Location'}
            >
              <Search className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="hidden 2xl:inline">{isMalay ? 'Cari Tarikh/Lokasi' : 'Search Date & Location'}</span>
            </button>
          )}

          {/* Historical Location & Date Explorer Button */}
          {onOpenPrecisionModal && (
            <button
              onClick={onOpenPrecisionModal}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-sky-950/80 hover:bg-sky-900 text-sky-200 border border-sky-600/70 hover:border-sky-400 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-sm"
              title={isMalay ? 'Sejarah Lokasi & Tarikh (Arkib Validasi Lapangan)' : 'Historical Records by Date & Location (Field Ground Truth)'}
            >
              <History className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="hidden xl:inline">{isMalay ? 'Sejarah Lokasi' : 'Location History'}</span>
            </button>
          )}

          {/* Data Sources Button */}
          <button
            onClick={onOpenSourcesModal}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 hover:border-cyan-500/60 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            title={isMalay ? 'Lihat Sumber Data & Metodologi' : 'View exact data sources & methodology'}
          >
            <Database className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="hidden 2xl:inline">{t.dataSourcesBtn}</span>
            <span className="hidden xl:inline 2xl:hidden">Sources</span>
          </button>

          {/* Unified Profile & Access Management Box */}
          {isAdminLoggedIn ? (
            /* Single Consolidated Admin Hub with Calibration inside it */
            <div className="flex items-center gap-1 bg-slate-800/90 border border-emerald-600/70 rounded-lg p-0.5 shadow-sm shrink-0">
              <div className="flex items-center gap-1 px-1.5 sm:px-2 py-0.5 text-xs font-bold text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-[10px] sm:text-[11px] uppercase tracking-wide">
                  {isMalay ? 'Admin' : 'Admin'}
                </span>
              </div>

              {onOpenAccessManagement && (
                <button
                  onClick={onOpenAccessManagement}
                  className="px-1.5 sm:px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-medium bg-slate-700/80 hover:bg-indigo-900/90 text-indigo-200 hover:text-white transition-colors flex items-center gap-1 border border-slate-600/50 cursor-pointer"
                  title={isMalay ? 'Urus Pengguna' : 'Manage User Access'}
                >
                  <Users className="w-3 h-3 text-indigo-400 shrink-0" />
                  <span className="hidden sm:inline">{isMalay ? 'Akses' : 'Users'}</span>
                </button>
              )}

              {/* Admin Calibration Button integrated into Admin Hub */}
              <button
                onClick={onOpenAdminModal}
                className="px-1.5 sm:px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-medium bg-slate-700/80 hover:bg-amber-950 text-amber-300 hover:text-amber-100 transition-colors flex items-center gap-1 border border-slate-600/50 cursor-pointer"
                title="Expert thresholds & weights"
              >
                <Sliders className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="hidden sm:inline">Config</span>
              </button>

              <button
                onClick={() => {
                  if (onAdminLogout) onAdminLogout();
                  if (onUserLogout) onUserLogout();
                }}
                className="px-1.5 sm:px-2 py-0.5 rounded bg-slate-700/60 hover:bg-rose-950/80 hover:text-rose-200 text-slate-300 text-[10px] sm:text-[11px] font-medium transition-colors border border-slate-600/40 cursor-pointer"
                title={isMalay ? 'Log keluar' : 'Logout'}
              >
                {isMalay ? 'Keluar' : 'Logout'}
              </button>
            </div>
          ) : currentUserSession ? (
            /* Standard Approved User Profile */
            <div className="flex items-center gap-1.5 bg-slate-800/90 border border-sky-600/60 rounded-lg px-2 py-1 text-xs text-sky-200 shadow-sm shrink-0">
              <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0" />
              <span className="font-medium max-w-[90px] sm:max-w-[120px] truncate" title={currentUserSession.email}>
                {currentUserSession.fullName.split(' ')[0] || currentUserSession.email.split('@')[0]}
              </span>
              <span className="text-[9px] uppercase font-bold px-1.5 py-0.2 rounded bg-sky-900/60 text-sky-300 border border-sky-700/60 hidden sm:inline">
                {currentUserSession.role === 'farm_operator' ? 'Farmer' : currentUserSession.role}
              </span>
              {onUserLogout && (
                <button
                  onClick={onUserLogout}
                  className="ml-0.5 px-1.5 py-0.2 rounded bg-slate-700 hover:bg-rose-950 hover:text-rose-200 text-slate-300 text-[10px] transition-colors border border-slate-600 cursor-pointer"
                  title="Sign out"
                >
                  {isMalay ? 'Keluar' : 'Logout'}
                </button>
              )}
            </div>
          ) : import.meta.env.VITE_ENABLE_GATEKEEPER === 'true' ? (
            /* Visitor Login / Access Request (only shown when institutional gatekeeper is enabled) */
            <button
              onClick={onOpenAccessRequest || onOpenAdminLogin}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 hover:border-cyan-500/60 flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer shrink-0"
              title={isMalay ? 'Mohon Akses / Log Masuk' : 'Request Access / Sign In'}
            >
              <Lock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>{isMalay ? 'Log Masuk' : 'Sign In'}</span>
            </button>
          ) : null}

          {/* Professional Segmented Language Toggle */}
          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-800/90 p-0.5 text-xs font-bold shadow-sm shrink-0">
            <button
              onClick={() => lang !== 'en' && onToggleLang()}
              className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                lang === 'en'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              EN
            </button>
            <button
              onClick={() => lang !== 'bm' && onToggleLang()}
              className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                lang === 'bm'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              BM
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
