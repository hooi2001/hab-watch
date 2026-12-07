import React, { useState, useRef } from 'react';
import { AquacultureSector, AreaConfig, Language, ValidationEvent, ValidationEventType } from '../types/hab';
import {
  addValidationEvent,
  deleteValidationEvent,
  clearValidationEvents,
  generateCsvTemplate,
  exportEventsToCsv,
  parseEventsFromCsv,
  saveValidationEvents,
} from '../services/validationStorage';
import {
  Calendar,
  Download,
  Upload,
  Plus,
  Trash2,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  MapPin,
  FileText,
  HelpCircle,
  Database,
  ArrowDownToLine,
  ArrowUpFromLine,
  Globe,
  Sparkles,
  RefreshCw,
  Radio,
} from 'lucide-react';
import {
  getStoredHarvesterState,
  pollAndIngestGlobalHabEvents,
  GLOBAL_HAB_FEEDS,
} from '../services/globalFeedHarvester';

interface ValidationEventsViewProps {
  events: ValidationEvent[];
  onEventsChange: (events: ValidationEvent[]) => void;
  areas: AreaConfig[];
  lang: Language;
}

export const ValidationEventsView: React.FC<ValidationEventsViewProps> = ({
  events,
  onEventsChange,
  areas,
  lang,
}) => {
  const isMalay = lang === 'bm';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  // Malaysian waters priority HAB species presets
  const PRESET_SPECIES = [
    { name: 'Karlodinium australe', common: 'Fish-killing unarmoured dinoflagellate (Johor Strait / Lim et al., 2014)', toxic: 'Karlotoxins (gill damage, fish kill)' },
    { name: 'Margalefidinium polykrikoides', common: 'Cochlodinium / Rust tide (Penang, Perak, Sabah)', toxic: 'Acute ichthyotoxin, reactive oxygen species' },
    { name: 'Pyrodinium bahamense var. compressum', common: 'Red tide organism (Sabah West Coast / Brunei Bay)', toxic: 'Saxitoxins (Paralytic Shellfish Poisoning - PSP)' },
    { name: 'Noctiluca scintillans', common: 'Green / Red bioluminescent bloom (Penang, Johor)', toxic: 'Ammonia release, severe dissolved oxygen depletion' },
    { name: 'Alexandrium tamiyavanichii', common: 'Toxic armored dinoflagellate (Pahang, Melaka, Sabah)', toxic: 'High saxitoxin potency (PSP)' },
    { name: 'Alexandrium minutum', common: 'PSP dinoflagellate (Tumpat, Kelantan lagoon)', toxic: 'Saxitoxin (PSP in bivalves)' },
    { name: 'Gymnodinium catenatum', common: 'Chain-forming toxic dinoflagellate (Sabah, Johor)', toxic: 'Paralytic Shellfish Toxins' },
    { name: 'Skeletonema costatum', common: 'Chain-forming diatom (Dense blooms in estuaries)', toxic: 'Non-toxic, causes oxygen crash & mucus clogging' },
    { name: 'Chaetoceros spp.', common: 'Spiny diatom (Peninsular & Sabah aquaculture)', toxic: 'Mechanical gill abrasion in caged fish' },
    { name: 'Dinophysis caudata / acuminata', common: 'Diarrhetic shellfish dinoflagellate (Malacca Strait)', toxic: 'Okadaic acid / Dinophysistoxins (DSP)' },
    { name: 'Pseudo-nitzschia spp.', common: 'Pennate diatom (Coastal waters)', toxic: 'Domoic acid (Amnesic Shellfish Poisoning - ASP)' },
  ];

  // Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [formPubYear, setFormPubYear] = useState('');
  const [formTargetSector, setFormTargetSector] = useState<AquacultureSector>('fish_cage');
  const [formBiotoxinType, setFormBiotoxinType] = useState('');
  const [formBiotoxinLevel, setFormBiotoxinLevel] = useState('');
  const [formLat, setFormLat] = useState('1.46');
  const [formLon, setFormLon] = useState('103.82');
  const [formArea, setFormArea] = useState(areas[0]?.id || 'johor-strait');
  const [formType, setFormType] = useState<ValidationEventType>('fish_kill');
  const [formSpecies, setFormSpecies] = useState('');
  const [isCustomSpecies, setIsCustomSpecies] = useState(false);
  const [formCellDensity, setFormCellDensity] = useState('');
  const [formCellDensityUnit, setFormCellDensityUnit] = useState<'cells/L' | 'cells/mL'>('cells/L');
  const [formSamplingDepth, setFormSamplingDepth] = useState('');
  const [formSource, setFormSource] = useState('');
  const [formLink, setFormLink] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Global Harvester Stream State
  const [harvesterState, setHarvesterState] = useState(() => getStoredHarvesterState());
  const [isSyncingGlobal, setIsSyncingGlobal] = useState(false);

  const handleSyncGlobalFeeds = async () => {
    setIsSyncingGlobal(true);
    try {
      const res = await pollAndIngestGlobalHabEvents();
      onEventsChange(res.allEvents);
      setHarvesterState(getStoredHarvesterState());
      setNotification({
        type: 'success',
        message: isMalay
          ? `Suapan Dunia Dikemaskini: ${res.addedCount} peristiwa baharu berjaya ditangkap & dimasukkan ke dalam sistem!`
          : `World Feeds Updated: ${res.addedCount} new verified events captured & ingested into system! (Total: ${res.totalCaptured})`,
      });
      setTimeout(() => setNotification(null), 5000);
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: isMalay ? 'Gagal menyegerak suapan global.' : 'Failed to sync global HAB feeds.',
      });
    } finally {
      setIsSyncingGlobal(false);
    }
  };

  // Status message
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Filter state
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [speciesFilter, setSpeciesFilter] = useState<string>('all');

  // Unique list of species in recorded events for filtering
  const existingSpecies = Array.from(
    new Set(events.map((e) => e.species).filter((s): s is string => Boolean(s)))
  );

  const filteredEvents = events.filter((e) => {
    if (typeFilter !== 'all' && e.type !== typeFilter) return false;
    if (areaFilter !== 'all' && e.area !== areaFilter) return false;
    if (sectorFilter !== 'all' && e.targetSector !== sectorFilter) return false;
    if (speciesFilter !== 'all' && e.species !== speciesFilter) return false;
    return true;
  });

  const getEventBadge = (type: ValidationEventType) => {
    switch (type) {
      case 'fish_kill':
        return { label: isMalay ? 'Kematian Ikan' : 'Fish Kill', color: 'bg-rose-950 text-rose-300 border-rose-800' };
      case 'discoloured_water':
        return { label: isMalay ? 'Air Berwarna' : 'Discoloured Water', color: 'bg-amber-950 text-amber-300 border-amber-800' };
      case 'red_tide':
        return { label: isMalay ? 'Air Merah (Red Tide)' : 'Red Tide', color: 'bg-red-950 text-red-300 border-red-800' };
      case 'shellfish_warning':
        return { label: isMalay ? 'Amaran Kerang-kerangan' : 'Shellfish Warning', color: 'bg-orange-950 text-orange-300 border-orange-800' };
      default:
        return { label: isMalay ? 'Lain-lain' : 'Other Event', color: 'bg-slate-800 text-slate-300 border-slate-700' };
    }
  };

  const getSectorBadge = (sector?: AquacultureSector) => {
    switch (sector) {
      case 'fish_cage':
        return { label: isMalay ? '🐟 Sangkar Ikan' : '🐟 Fish Cage', color: 'bg-blue-950/80 text-blue-300 border-blue-800' };
      case 'kupang_mussel':
        return { label: isMalay ? '🦪 Kupang' : '🦪 Mussel (Kupang)', color: 'bg-emerald-950/80 text-emerald-300 border-emerald-800' };
      case 'kerang_cockle':
        return { label: isMalay ? '🐚 Kerang' : '🐚 Cockle (Kerang)', color: 'bg-amber-950/80 text-amber-300 border-amber-800' };
      case 'shrimp_pond':
        return { label: isMalay ? '🦐 Kolam Udang' : '🦐 Shrimp Pond', color: 'bg-pink-950/80 text-pink-300 border-pink-800' };
      case 'wild_marine':
        return { label: isMalay ? '🌊 Marin Liar' : '🌊 Wild Marine', color: 'bg-cyan-950/80 text-cyan-300 border-cyan-800' };
      default:
        return null;
    }
  };

  // Handle Add Form Submit
  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const latNum = parseFloat(formLat);
    const lonNum = parseFloat(formLon);

    if (isNaN(latNum) || isNaN(lonNum)) {
      setFormError(isMalay ? 'Sila masukkan koordinat Lat dan Lon yang sah.' : 'Please enter valid numerical latitude and longitude.');
      return;
    }

    if (!formSource.trim()) {
      setFormError(isMalay ? 'Sila masukkan nama sumber laporan (cth. Jabatan Perikanan / Makmal Marin).' : 'Source name is required (e.g. DOF, University Lab, Field Survey).');
      return;
    }

    const cellDensityNum = formCellDensity.trim() ? parseFloat(formCellDensity) : undefined;
    const depthNum = formSamplingDepth.trim() ? parseFloat(formSamplingDepth) : undefined;
    const pubYearNum = formPubYear.trim() ? parseInt(formPubYear, 10) : undefined;

    const newEvent = addValidationEvent({
      date: formDate,
      publicationYear: pubYearNum != null && !isNaN(pubYearNum) ? pubYearNum : undefined,
      targetSector: formTargetSector,
      biotoxinType: formBiotoxinType.trim() || undefined,
      biotoxinLevel: formBiotoxinLevel.trim() || undefined,
      lat: Number(latNum.toFixed(4)),
      lon: Number(lonNum.toFixed(4)),
      area: formArea,
      type: formType,
      species: formSpecies.trim() || undefined,
      cellDensity: cellDensityNum != null && !isNaN(cellDensityNum) ? cellDensityNum : undefined,
      cellDensityUnit: formCellDensityUnit,
      samplingDepth: depthNum != null && !isNaN(depthNum) ? depthNum : undefined,
      source_name: formSource.trim(),
      source_link: formLink.trim() || undefined,
      notes: formNotes.trim() || undefined,
    });

    onEventsChange([newEvent, ...events]);
    setShowAddForm(false);
    setFormSpecies('');
    setIsCustomSpecies(false);
    setFormCellDensity('');
    setFormSamplingDepth('');
    setFormPubYear('');
    setFormBiotoxinType('');
    setFormBiotoxinLevel('');
    setFormSource('');
    setFormLink('');
    setFormNotes('');
    setNotification({
      type: 'success',
      message: isMalay ? 'Peristiwa pengesahan & data plankton berjaya disimpan!' : 'Validation event & plankton sampling data saved successfully!',
    });
    setTimeout(() => setNotification(null), 4000);
  };

  // Download Blank CSV Template
  const handleDownloadTemplate = () => {
    const csv = generateCsvTemplate();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'johor_hab_validation_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export Events to CSV
  const handleExportCsv = () => {
    if (events.length === 0) {
      alert(isMalay ? 'Tiada peristiwa untuk dieksport.' : 'No validation events to export.');
      return;
    }
    const csv = exportEventsToCsv(events);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `johor_hab_validation_events_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export Events to JSON
  const handleExportJson = () => {
    if (events.length === 0) {
      alert(isMalay ? 'Tiada peristiwa untuk dieksport.' : 'No validation events to export.');
      return;
    }
    const jsonStr = JSON.stringify(events, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `johor_hab_validation_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Handle CSV File Upload
  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const { events: parsedEvents, errors } = parseEventsFromCsv(text);

      if (errors.length > 0) {
        setNotification({
          type: 'error',
          message: `${isMalay ? 'Ralat memproses CSV: ' : 'CSV parsing error: '} ${errors.join(', ')}`,
        });
        return;
      }

      if (parsedEvents.length === 0) {
        setNotification({
          type: 'error',
          message: isMalay ? 'Tiada data peristiwa ditemui dalam fail CSV.' : 'No valid event rows found in CSV.',
        });
        return;
      }

      // Merge with existing events
      const merged = [...parsedEvents, ...events];
      saveValidationEvents(merged);
      onEventsChange(merged);
      setNotification({
        type: 'success',
        message: isMalay
          ? `Berjaya mengimport ${parsedEvents.length} peristiwa daripada CSV!`
          : `Successfully imported ${parsedEvents.length} validation events from CSV!`,
      });
      setTimeout(() => setNotification(null), 5000);
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Handle JSON File Import
  const handleJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed)) {
          throw new Error('Imported JSON is not an array of events.');
        }
        saveValidationEvents(parsed);
        onEventsChange(parsed);
        setNotification({
          type: 'success',
          message: isMalay ? `Berjaya mengimport ${parsed.length} peristiwa dari JSON!` : `Imported ${parsed.length} events from JSON backup!`,
        });
        setTimeout(() => setNotification(null), 5000);
      } catch (err: any) {
        setNotification({
          type: 'error',
          message: `${isMalay ? 'Ralat import JSON: ' : 'JSON import failed: '} ${err.message}`,
        });
      }
    };
    reader.readAsText(file);
    if (jsonInputRef.current) jsonInputRef.current.value = '';
  };

  const handleDelete = (id: string) => {
    if (window.confirm(isMalay ? 'Padamkan peristiwa pengesahan ini?' : 'Delete this validation event?')) {
      deleteValidationEvent(id);
      const updated = events.filter((e) => e.id !== id);
      onEventsChange(updated);
    }
  };

  const handleClearAll = () => {
    if (window.confirm(isMalay ? 'Adakah anda pasti mahu memadamkan SEMUA peristiwa?' : 'Are you sure you want to clear ALL validation events? This cannot be undone.')) {
      clearValidationEvents();
      onEventsChange([]);
    }
  };

  return (
    <div className="space-y-6 w-full max-w-[1920px] mx-auto animate-fade-in text-slate-100">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-sky-950 text-sky-400 rounded-xl border border-sky-800">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">
              {isMalay ? 'Peristiwa Pengesahan Lapangan (In-Situ)' : 'Ground-Truth Validation Events'}
            </h2>
            <p className="text-xs text-slate-400">
              {isMalay
                ? 'Rekod laporan sebenar seperti kematian ikan atau air merah bagi tujuan backtest dan verifikasi'
                : 'In-situ historical bloom reports, fish kills, or water discolourations for empirical model backtesting'}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Continuous World Event Sync Button */}
          <button
            onClick={handleSyncGlobalFeeds}
            disabled={isSyncingGlobal}
            className="px-3 py-1.5 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-md shadow-sky-900/40 disabled:opacity-50"
            title="Scan and ingest newest global events from NOAA, FWC, Japan FRA, Chile IFOP, Spain INTECMAR, and IOC-UNESCO"
          >
            {isSyncingGlobal ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-200" />
            ) : (
              <Globe className="w-3.5 h-3.5 text-sky-200" />
            )}
            <span>
              {isSyncingGlobal
                ? isMalay
                  ? 'Menyegerak Suapan Dunia...'
                  : 'Syncing World Feeds...'
                : isMalay
                ? '⚡ Segerak Suapan Dunia'
                : '⚡ Ingest World Feeds Now'}
            </span>
          </button>

          <button
            onClick={() => setShowAddForm(true)}
            className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isMalay ? 'Tambah Peristiwa' : 'Add Event'}</span>
          </button>

          <button
            onClick={handleDownloadTemplate}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors"
            title="Download blank CSV template"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isMalay ? 'Muat Turun Templat CSV' : 'CSV Template'}</span>
          </button>

          <label className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            <span>{isMalay ? 'Muat Naik CSV' : 'Upload CSV'}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </label>

          {/* Import / Export JSON */}
          <div className="flex items-center border-l border-slate-700 pl-2 gap-1.5">
            <button
              onClick={handleExportCsv}
              disabled={events.length === 0}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 disabled:opacity-40"
              title="Export to CSV"
            >
              <ArrowDownToLine className="w-4 h-4 text-cyan-400" />
            </button>
            <label
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
              title="Import JSON backup"
            >
              <ArrowUpFromLine className="w-4 h-4 text-amber-400" />
              <input
                ref={jsonInputRef}
                type="file"
                accept=".json"
                onChange={handleJsonImport}
                className="hidden"
              />
            </label>
            {events.length > 0 && (
              <button
                onClick={handleClearAll}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-slate-800"
                title="Clear all events"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Global Live Feed Harvester Status Bar */}
      <div className="bg-slate-900/90 border border-sky-500/30 rounded-2xl p-4 shadow-xl backdrop-blur-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-sky-950/80 border border-sky-800 text-sky-400 shadow-inner">
              <Radio className="w-5 h-5 animate-pulse text-sky-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-sky-400" />
                  {isMalay
                    ? 'Penyegerak Berterusan Peristiwa HAB Global'
                    : 'Continuous World HAB Event Capture Stream'}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-800/80">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  {isMalay ? 'AUTO-SEGERAK AKTIF' : 'AUTO-SYNC ACTIVE'}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  8 Rangkaian Dunia / World Networks
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {isMalay
                  ? 'Sistem secara berterusan menangkap laporan disahkan dari NOAA & FWC (AS), FRA Akashio (Jepun), IFOP/CREAN (Chile), INTECMAR (Sepanyol), SMHI (Baltik), Cawthron (NZ), IOC-UNESCO, dan DOF (Malaysia) untuk mengekalkan ketepatan ramalan.'
                  : 'Continuously capturing verified outbreak reports from NOAA & FWC (USA), FRA Akashio (Japan), IFOP/CREAN (Chile), INTECMAR (Spain), SMHI (Baltic), Cawthron (NZ), IOC-UNESCO, and DOF (Malaysia) to continuously train prediction models.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-end lg:self-center">
            <div className="text-right">
              <div className="text-[11px] text-slate-400 font-mono">
                {isMalay ? 'Jumlah Peristiwa Ditangkap' : 'Events Ingested'}:
                <span className="text-cyan-300 font-bold ml-1 text-xs">{events.length}</span>
              </div>
              <div className="text-[10px] text-slate-500">
                {isMalay ? 'Imbasan Terakhir' : 'Last Ping'}:{' '}
                {harvesterState.lastSyncTimestamp
                  ? new Date(harvesterState.lastSyncTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : 'Just now'}
              </div>
            </div>
            <button
              onClick={handleSyncGlobalFeeds}
              disabled={isSyncingGlobal}
              className="px-3 py-1.5 bg-sky-950 hover:bg-sky-900 border border-sky-700/60 text-sky-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGlobal ? 'animate-spin' : ''}`} />
              <span>{isMalay ? 'Penyegerakan Segera' : 'Fast Sync'}</span>
            </button>
          </div>
        </div>

        {/* Feeds Badges List */}
        <div className="flex items-center gap-1.5 flex-wrap mt-3 pt-3 border-t border-slate-800/80 text-[11px]">
          <span className="text-slate-400 font-medium mr-1">{isMalay ? 'Suapan Disambung:' : 'Connected Feeds:'}</span>
          {GLOBAL_HAB_FEEDS.map((feed) => (
            <span
              key={feed.id}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/80 border border-slate-700 text-slate-200"
              title={`${feed.agency} - ${feed.updateFrequency}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span className="font-medium">{feed.country}</span>
              <span className="text-[10px] text-slate-400">({feed.agency.split(' ')[0]})</span>
            </span>
          ))}
        </div>
      </div>

      {/* Notification Banner */}
      {notification && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 shadow-md ${
            notification.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-700 text-emerald-200'
              : 'bg-rose-950/80 border-rose-700 text-rose-200'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Add Event Form Modal */}
      {showAddForm && (
        <div className="bg-slate-900/95 border border-cyan-500/40 rounded-xl p-4 sm:p-5 shadow-2xl relative space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="font-bold text-sm text-cyan-300 flex items-center gap-2">
              <Plus className="w-4 h-4" />
              <span>{isMalay ? 'Tambah Peristiwa Pengesahan Baru' : 'Add New Validation Event'}</span>
            </h3>
            <button
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              Cancel
            </button>
          </div>

          {formError && (
            <div className="bg-rose-950 border border-rose-700 text-rose-200 p-2.5 rounded-lg text-xs">
              {formError}
            </div>
          )}

          <form onSubmit={handleAddSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1 font-semibold">{isMalay ? 'Tarikh Lapangan (In-Situ)' : 'In-Situ Field Date'} *</label>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono"
                />
                <span className="text-[10px] text-slate-500 block mt-0.5">{isMalay ? 'Daripada teks artikel (bukan thn terbit)' : 'From journal text (not pub year)'}</span>
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-semibold">{isMalay ? 'Sektor Akuakultur' : 'Target Sector'} *</label>
                <select
                  value={formTargetSector}
                  onChange={(e) => setFormTargetSector(e.target.value as AquacultureSector)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                >
                  <option value="fish_cage">{isMalay ? '🐟 Sangkar Ikan' : '🐟 Marine Fish Cage'}</option>
                  <option value="kupang_mussel">{isMalay ? '🦪 Kupang (Mussels)' : '🦪 Kupang (Green Mussel)'}</option>
                  <option value="kerang_cockle">{isMalay ? '🐚 Kerang (Cockles)' : '🐚 Kerang (Blood Cockle)'}</option>
                  <option value="shrimp_pond">{isMalay ? '🦐 Kolam Udang' : '🦐 Shrimp Pond'}</option>
                  <option value="wild_marine">{isMalay ? '🌊 Marin Liar' : '🌊 Wild Marine Fishery'}</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-semibold">{isMalay ? 'Tahun Terbitan Jurnal' : 'Publication Year'}</label>
                <input
                  type="number"
                  placeholder="e.g. 2015"
                  min="1990"
                  max="2030"
                  value={formPubYear}
                  onChange={(e) => setFormPubYear(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono"
                />
                <span className="text-[10px] text-slate-500 block mt-0.5">{isMalay ? 'Tahun artikel diterbitkan' : 'Year article was published'}</span>
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-semibold">{isMalay ? 'Kawasan' : 'Area / Sector'} *</label>
                <select
                  value={formArea}
                  onChange={(e) => setFormArea(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                >
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {isMalay ? a.nameBM : a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-semibold">{isMalay ? 'Latitude' : 'Latitude (°N)'} *</label>
                <input
                  type="number"
                  step="0.0001"
                  value={formLat}
                  onChange={(e) => setFormLat(e.target.value)}
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-semibold">{isMalay ? 'Longitude' : 'Longitude (°E)'} *</label>
                <input
                  type="number"
                  step="0.0001"
                  value={formLon}
                  onChange={(e) => setFormLon(e.target.value)}
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-semibold">{isMalay ? 'Jenis Peristiwa' : 'Event Type'} *</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as ValidationEventType)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                >
                  <option value="fish_kill">Fish Kill (Kematian Ikan)</option>
                  <option value="discoloured_water">Discoloured Water (Air Berwarna)</option>
                  <option value="red_tide">Red Tide (Alga Merah)</option>
                  <option value="shellfish_warning">Shellfish Warning (Amaran Kerang)</option>
                  <option value="other">Other / Plankton Survey (Lain-lain / Tinjauan Plankton)</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-semibold">{isMalay ? 'Biotoksin / Tahap' : 'Biotoxin & Level'}</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="e.g. Saxitoxin (PSP)"
                    value={formBiotoxinType}
                    onChange={(e) => setFormBiotoxinType(e.target.value)}
                    className="w-1/2 bg-slate-800 border border-slate-700 rounded-lg p-2 text-white text-xs font-mono"
                  />
                  <input
                    type="text"
                    placeholder="e.g. >80 µg/100g"
                    value={formBiotoxinLevel}
                    onChange={(e) => setFormBiotoxinLevel(e.target.value)}
                    className="w-1/2 bg-slate-800 border border-slate-700 rounded-lg p-2 text-white text-xs font-mono"
                  />
                </div>
              </div>

              {/* Enhanced Plankton Species Input (Preset Selector + Custom Addition) */}
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-400 font-semibold text-xs flex items-center gap-1.5">
                    <span>🔬 {isMalay ? 'Spesies Alga / Plankton' : 'Plankton / HAB Species'}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomSpecies(!isCustomSpecies);
                      if (isCustomSpecies) setFormSpecies('');
                    }}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 underline font-semibold flex items-center gap-1"
                  >
                    <span>{isCustomSpecies ? (isMalay ? '← Pilih dari Senarai Lazim' : '← Pick from Common Presets') : (isMalay ? '+ Tambah Spesies Lain' : '+ Enter Custom Species')}</span>
                  </button>
                </div>

                {!isCustomSpecies ? (
                  <select
                    value={formSpecies}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setIsCustomSpecies(true);
                        setFormSpecies('');
                      } else {
                        setFormSpecies(e.target.value);
                      }
                    }}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono text-xs focus:ring-1 focus:ring-cyan-500"
                  >
                    <option value="">{isMalay ? '-- Pilih Spesies Plankton (atau tambah tersuai) --' : '-- Select Target HAB Plankton (or add custom) --'}</option>
                    <optgroup label="Priority Malaysian Harmful Dinoflagellates">
                      {PRESET_SPECIES.filter((s) => s.toxic.includes('Saxitoxin') || s.toxic.includes('Karlotoxin') || s.toxic.includes('ichthyo') || s.toxic.includes('Ammonia') || s.toxic.includes('DSP')).map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.name} — {s.common}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Diatoms & Bloom Forming Organisms">
                      {PRESET_SPECIES.filter((s) => !s.toxic.includes('Saxitoxin') && !s.toxic.includes('Karlotoxin') && !s.toxic.includes('ichthyo') && !s.toxic.includes('Ammonia') && !s.toxic.includes('DSP')).map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.name} — {s.common}
                        </option>
                      ))}
                    </optgroup>
                    <option value="__custom__" className="text-cyan-400 font-bold">
                      {isMalay ? '✏️ Tambah Spesies Baharu / Lain...' : '✏️ Add Other / Custom Plankton Species...'}
                    </option>
                  </select>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="e.g. Chattonella subsalsa, Trichodesmium erythraeum, etc."
                      value={formSpecies}
                      onChange={(e) => setFormSpecies(e.target.value)}
                      className="w-full bg-slate-800 border border-cyan-500/70 rounded-lg p-2 text-white font-mono text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500"
                      autoFocus
                    />
                  </div>
                )}
                {formSpecies && !isCustomSpecies && (
                  <p className="text-[10px] text-purple-300 mt-1 italic">
                    ℹ️ {PRESET_SPECIES.find((s) => s.name === formSpecies)?.toxic}
                  </p>
                )}
              </div>

              {/* In-Situ Cell Density (Target Plankton Count) */}
              <div>
                <label className="text-slate-400 block mb-1 font-semibold text-xs flex items-center justify-between">
                  <span>🧪 {isMalay ? 'Kepadatan Sel (Cell Density)' : 'Cell Density (In-Situ)'}</span>
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="1"
                    min="0"
                    placeholder="e.g. 250000"
                    value={formCellDensity}
                    onChange={(e) => setFormCellDensity(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono text-xs"
                  />
                  <select
                    value={formCellDensityUnit}
                    onChange={(e) => setFormCellDensityUnit(e.target.value as 'cells/L' | 'cells/mL')}
                    className="bg-slate-800 border border-slate-700 rounded-lg px-2 text-slate-300 text-xs shrink-0 font-mono"
                  >
                    <option value="cells/L">cells/L</option>
                    <option value="cells/mL">cells/mL</option>
                  </select>
                </div>
              </div>

              {/* Sampling Depth */}
              <div>
                <label className="text-slate-400 block mb-1 font-semibold text-xs">
                  📏 {isMalay ? 'Kedalaman Persampelan (m)' : 'Sampling Depth (meters)'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  placeholder="e.g. 0.5 (surface) or 5.0"
                  value={formSamplingDepth}
                  onChange={(e) => setFormSamplingDepth(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono text-xs"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-semibold">{isMalay ? 'Nama Sumber' : 'Source / Lab Name'} *</label>
                <input
                  type="text"
                  placeholder="e.g. Makmal Biologi Marin / Fisheries Research"
                  value={formSource}
                  onChange={(e) => setFormSource(e.target.value)}
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1 font-semibold">{isMalay ? 'Pautan Sumber / Laporan' : 'Source URL / Report (Optional)'}</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={formLink}
                  onChange={(e) => setFormLink(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono"
                />
              </div>
            </div>

            <div>
              <label className="text-slate-400 block mb-1 text-xs font-semibold">{isMalay ? 'Nota Tambahan' : 'Notes & Impact Summary'}</label>
              <textarea
                rows={2}
                placeholder={isMalay ? 'Catatan ringkas mengenai insiden...' : 'Brief description of fish mortality, affected fish cages, water coloration, etc.'}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
              >
                {isMalay ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-lg text-xs shadow-md"
              >
                {isMalay ? 'Simpan Peristiwa' : 'Save Event'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Information Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs text-slate-300 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-3">
          <Database className="w-5 h-5 text-cyan-400 shrink-0" />
          <div>
            <strong className="text-white block">
              {isMalay ? 'Penyimpanan Tempatan Selamat (localStorage)' : 'Persistent Client Storage (localStorage)'}
            </strong>
            <p className="text-slate-400 text-[11px] mt-0.5">
              {isMalay
                ? 'Semua peristiwa disimpan dalam pelayar anda dan dipaparkan serta-merta pada peta dan garis masa (slider).'
                : 'All events are preserved in your browser localStorage and automatically rendered as pins on the map and time slider markers.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-slate-400 font-mono text-[11px] shrink-0">
          <span>{isMalay ? 'Jumlah Peristiwa:' : 'Total Events:'}</span>
          <span className="px-2 py-0.5 bg-slate-800 rounded-full text-cyan-300 font-bold border border-slate-700">
            {events.length}
          </span>
        </div>
      </div>

      {/* Events Table and Filters */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg space-y-0">
        {/* Table Filters */}
        <div className="p-3 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400">{isMalay ? 'Tapis Jenis:' : 'Filter Type:'}</span>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="bg-slate-800 border border-slate-700 text-slate-200 text-xs rounded-lg px-2 py-1"
              >
                <option value="all">{isMalay ? 'Semua Jenis' : 'All Types'}</option>
                <option value="fish_kill">Fish Kill</option>
                <option value="discoloured_water">Discoloured Water</option>
                <option value="red_tide">Red Tide</option>
                <option value="shellfish_warning">Shellfish Warning</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400">{isMalay ? 'Tapis Kawasan:' : 'Filter Area:'}</span>
              <select
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
                className="bg-slate-800 border border-slate-700 text-slate-200 text-xs rounded-lg px-2 py-1"
              >
                <option value="all">{isMalay ? 'Semua Kawasan' : 'All Areas'}</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {isMalay ? a.nameBM : a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400">{isMalay ? 'Tapis Sektor:' : 'Filter Sector:'}</span>
              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="bg-slate-800 border border-slate-700 text-slate-200 text-xs rounded-lg px-2 py-1"
              >
                <option value="all">{isMalay ? 'Semua Sektor' : 'All Sectors'}</option>
                <option value="fish_cage">{isMalay ? '🐟 Sangkar Ikan' : '🐟 Fish Cage'}</option>
                <option value="kupang_mussel">{isMalay ? '🦪 Kupang' : '🦪 Mussel (Kupang)'}</option>
                <option value="kerang_cockle">{isMalay ? '🐚 Kerang' : '🐚 Cockle (Kerang)'}</option>
                <option value="shrimp_pond">{isMalay ? '🦐 Kolam Udang' : '🦐 Shrimp Pond'}</option>
                <option value="wild_marine">{isMalay ? '🌊 Marin Liar' : '🌊 Wild Marine'}</option>
              </select>
            </div>

            {existingSpecies.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-400">{isMalay ? 'Tapis Spesies:' : 'Filter Species:'}</span>
                <select
                  value={speciesFilter}
                  onChange={(e) => setSpeciesFilter(e.target.value)}
                  className="bg-slate-800 border border-slate-700 text-purple-300 text-xs rounded-lg px-2 py-1 font-mono"
                >
                  <option value="all">{isMalay ? 'Semua Spesies' : 'All Species'}</option>
                  {existingSpecies.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="text-[11px] text-slate-400">
            Showing {filteredEvents.length} of {events.length} events
          </div>
        </div>

        {/* Table Body or Empty State */}
        {events.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-12 h-12 bg-slate-800 rounded-2xl flex items-center justify-center mx-auto text-slate-500">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white">
                {isMalay ? 'Pangkalan Data Peristiwa Masih Kosong' : 'Validation Database is Empty'}
              </h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
                {isMalay
                  ? 'Tiada peristiwa yang dipra-isi. Muat turun templat CSV, isi insiden sebenar atau tambah secara manual di atas untuk memulakan backtest model.'
                  : 'No fabricated events are pre-filled. Download the blank CSV template above or click "Add Event" to record real historical bloom observations for statistical backtesting.'}
              </p>
            </div>
            <div className="pt-2 flex justify-center gap-2">
              <button
                onClick={handleDownloadTemplate}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-400 rounded-lg text-xs font-semibold border border-slate-700 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isMalay ? 'Muat Turun Templat CSV' : 'Download CSV Template'}</span>
              </button>
              <button
                onClick={() => setShowAddForm(true)}
                className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg text-xs font-bold"
              >
                {isMalay ? 'Tambah Manual Pertama' : 'Add First Event'}
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/80 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="p-3">{isMalay ? 'Tarikh Lapangan' : 'In-Situ Date'}</th>
                  <th className="p-3">{isMalay ? 'Sektor & Kawasan' : 'Sector & Area'}</th>
                  <th className="p-3">{isMalay ? 'Jenis' : 'Event Type'}</th>
                  <th className="p-3">{isMalay ? 'Koordinat' : 'Coordinates'}</th>
                  <th className="p-3">{isMalay ? 'Spesies & Biotoksin' : 'Species & Biotoxins'}</th>
                  <th className="p-3">{isMalay ? 'Kepadatan Sel & Kedalaman' : 'Cell Density & Depth'}</th>
                  <th className="p-3">{isMalay ? 'Sumber Laporan' : 'Source & Reference'}</th>
                  <th className="p-3">{isMalay ? 'Nota' : 'Notes'}</th>
                  <th className="p-3 text-right">{isMalay ? 'Tindakan' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-sans">
                {filteredEvents.map((ev) => {
                  const badge = getEventBadge(ev.type);
                  const sectorBadge = getSectorBadge(ev.targetSector);
                  const normalizedArea = ev.area === 'sedili' ? 'johor-east-coast' : ev.area === 'kukup' ? 'johor-west-coast' : ev.area;
                  const areaObj = areas.find((a) => a.id === ev.area || a.id === normalizedArea);
                  const areaTitle = areaObj ? (isMalay ? areaObj.nameBM : areaObj.name) : ev.area;

                  return (
                    <tr key={ev.id} className="hover:bg-slate-850/50 transition-colors">
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-white text-xs">
                          {ev.date}
                        </div>
                        {ev.publicationYear && (
                          <div className="text-[10px] text-cyan-400 font-medium mt-0.5">
                            {isMalay ? `Terbitan: ${ev.publicationYear}` : `Pub: ${ev.publicationYear}`}
                          </div>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {sectorBadge && (
                          <div className="mb-1">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${sectorBadge.color}`}>
                              {sectorBadge.label}
                            </span>
                          </div>
                        )}
                        <div className="text-slate-300 font-medium text-xs">
                          {areaTitle}
                        </div>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.color}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-cyan-400 whitespace-nowrap text-[11px]">
                        {ev.lat.toFixed(4)}°N, {ev.lon.toFixed(4)}°E
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {ev.species ? (
                          <div className="font-mono text-purple-300 font-semibold italic flex items-center gap-1">
                            <span>🔬</span>
                            <span>{ev.species}</span>
                          </div>
                        ) : (
                          <span className="text-slate-500 italic">Unspecified</span>
                        )}
                        {(ev.biotoxinType || ev.biotoxinLevel) && (
                          <div className="text-[10px] text-amber-300 mt-0.5 font-medium flex items-center gap-1">
                            <span>⚠️</span>
                            <span>{ev.biotoxinType || 'Biotoxin'}</span>
                            {ev.biotoxinLevel && <span className="text-amber-400 font-bold">({ev.biotoxinLevel})</span>}
                          </div>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap font-mono">
                        {ev.cellDensity != null ? (
                          <div>
                            <span className="font-bold text-emerald-400">
                              {ev.cellDensity.toLocaleString()} {ev.cellDensityUnit || 'cells/L'}
                            </span>
                            {ev.samplingDepth != null && (
                              <div className="text-[10px] text-slate-400">
                                Depth: {ev.samplingDepth} m
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="p-3 max-w-xs">
                        <div className="font-medium text-slate-200 truncate">{ev.source_name}</div>
                        {ev.source_link && (
                          <a
                            href={ev.source_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-cyan-400 hover:underline flex items-center gap-1 text-[11px] truncate mt-0.5"
                          >
                            <span>Link</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </td>
                      <td className="p-3 max-w-sm text-slate-400 text-[11px] truncate" title={ev.notes}>
                        {ev.notes || '—'}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => handleDelete(ev.id)}
                          className="p-1 hover:bg-rose-950/60 text-slate-500 hover:text-rose-400 rounded transition-colors"
                          title="Delete event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
