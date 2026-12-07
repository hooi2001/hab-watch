import React, { useState } from 'react';
import { AreaConfig, Language } from '../types/hab';
import {
  FishermanReport,
  WaterColorObservation,
  WaterOdorObservation,
  FishBehaviorObservation,
  submitFishermanReport,
} from '../services/fishermanReportService';
import {
  X,
  Send,
  MapPin,
  Compass,
  AlertTriangle,
  CheckCircle2,
  Fish,
  Waves,
  Eye,
  Crosshair,
  User,
  Phone,
} from 'lucide-react';

interface FishermanReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  areas: AreaConfig[];
  currentArea: AreaConfig;
  lang: Language;
  onReportSubmitted: (newReport: FishermanReport) => void;
}

export const FishermanReportModal: React.FC<FishermanReportModalProps> = ({
  isOpen,
  onClose,
  areas,
  currentArea,
  lang,
  onReportSubmitted,
}) => {
  const isMalay = lang === 'bm';

  const [selectedAreaId, setSelectedAreaId] = useState<string>(currentArea.id);
  const [locationName, setLocationName] = useState<string>(
    isMalay ? `Zon Sangkar / Pesisir ${currentArea.nameBM}` : `Cage Cluster / Coastal ${currentArea.name}`
  );
  const [lat, setLat] = useState<number>(currentArea.center[0]);
  const [lon, setLon] = useState<number>(currentArea.center[1]);
  const [isLocating, setIsLocating] = useState<boolean>(false);

  // Form Fields
  const [reporterRole, setReporterRole] = useState<'cage_farmer' | 'fisherman' | 'mussel_farmer' | 'public'>('cage_farmer');
  const [reporterName, setReporterName] = useState<string>('');
  const [contactNumber, setContactNumber] = useState<string>('');
  const [waterColor, setWaterColor] = useState<WaterColorObservation>('red_rust');
  const [waterOdor, setWaterOdor] = useState<WaterOdorObservation>('normal');
  const [fishBehavior, setFishBehavior] = useState<FishBehaviorObservation>('gasping_surface');
  const [notes, setNotes] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submittedSuccess, setSubmittedSuccess] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert(isMalay ? 'Peranti anda tidak menyokong fungsi GPS.' : 'Geolocation is not supported by your device.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(5)));
        setLon(Number(pos.coords.longitude.toFixed(5)));
        setIsLocating(false);
      },
      (err) => {
        console.warn('Geolocation error:', err);
        setIsLocating(false);
        alert(
          isMalay
            ? 'Tidak dapat mengesan koordinat GPS bot secara automatik. Sila gunakan koordinat kawasan sedia ada.'
            : 'Could not acquire GPS coordinates. Using default area center.'
        );
      },
      { timeout: 8000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const created = await submitFishermanReport({
        areaId: selectedAreaId,
        locationName: locationName.trim() || (isMalay ? 'Perairan Sangkar' : 'Aquaculture Zone'),
        lat,
        lon,
        reporterRole,
        reporterName: reporterName.trim() || undefined,
        contactNumber: contactNumber.trim() || undefined,
        waterColor,
        waterOdor,
        fishBehavior,
        notes: notes.trim() || undefined,
      });

      onReportSubmitted(created);
      setSubmittedSuccess(true);
      setTimeout(() => {
        setSubmittedSuccess(false);
        onClose();
      }, 1800);
    } catch (err) {
      console.error('Submit report failed:', err);
      alert(isMalay ? 'Gagal menghantar laporan. Sila cuba lagi.' : 'Failed to submit report. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col text-slate-100">
        
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between sticky top-0 bg-slate-900/95 backdrop-blur z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-rose-600 flex items-center justify-center shadow-lg shadow-amber-950/50">
              <Fish className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                {isMalay ? '📝 Laporan Lapangan Sangkar & Nelayan' : '📝 In-Situ Field Observation Report'}
                <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-800 px-2 py-0.5 rounded-full font-semibold uppercase">
                  Ground-Truth
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                {isMalay
                  ? 'Input langsung daripada krew bot & penternak untuk kalibrasi skor risiko model'
                  : 'Direct field observations to auto-calibrate local satellite risk predictions'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        {submittedSuccess ? (
          <div className="p-10 text-center space-y-4 animate-scale-in">
            <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-950">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <h3 className="text-lg font-bold text-white">
              {isMalay ? 'Laporan Berjaya Diterima!' : 'Report Successfully Submitted!'}
            </h3>
            <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
              {isMalay
                ? 'Terima kasih atas laporan lapangan anda. Model ramalan bagi sektor ini telah ditala secara langsung berdasarkan pengesahan in-situ ini.'
                : 'Thank you for your ground-truth report. Local risk models have been recalibrated in real time.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5">
            {/* Sector & GPS Location */}
            <div className="bg-slate-850 p-4 rounded-xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-cyan-400" />
                  {isMalay ? 'Pilih Kawasan & Koordinat Laut' : 'Maritime Sector & Coordinates'}
                </label>
                <button
                  type="button"
                  onClick={handleGetCurrentLocation}
                  disabled={isLocating}
                  className="px-2.5 py-1 text-[11px] rounded-lg bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/80 flex items-center gap-1.5 transition-colors"
                >
                  <Crosshair className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                  {isLocating ? (isMalay ? 'Mengesan GPS...' : 'Locating...') : (isMalay ? 'Guna GPS Bot' : 'Use Boat GPS')}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400 mb-1 block">
                    {isMalay ? 'Sektor Maritim:' : 'Sector:'}
                  </label>
                  <select
                    value={selectedAreaId}
                    onChange={(e) => {
                      setSelectedAreaId(e.target.value);
                      const found = areas.find((a) => a.id === e.target.value);
                      if (found) {
                        setLat(found.center[0]);
                        setLon(found.center[1]);
                        setLocationName(isMalay ? `Zon Sangkar ${found.nameBM}` : `Cage Cluster ${found.name}`);
                      }
                    }}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                  >
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {isMalay ? a.nameBM : a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 mb-1 block">
                    {isMalay ? 'Nama Jeti / Nombor Lot Sangkar:' : 'Jetty / Cage Farm Name:'}
                  </label>
                  <input
                    type="text"
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    placeholder={isMalay ? 'Cth: Sangkar No. 12 Tanjung Kupang' : 'e.g. Tanjung Kupang Cage 12'}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono bg-slate-900/60 p-2 rounded border border-slate-800/80">
                <span>Lat: <strong className="text-cyan-300">{lat}</strong></span>
                <span>•</span>
                <span>Lon: <strong className="text-cyan-300">{lon}</strong></span>
              </div>
            </div>

            {/* Observation 1: Water Color */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Waves className="w-4 h-4 text-sky-400" />
                {isMalay ? '1. Warna Air Laut Semasa (Pencerapan Visual):' : '1. Current Sea Water Color (Visual):'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { id: 'normal', labelBM: 'Biru/Hijau Biasa', labelEN: 'Normal Blue/Green', color: 'border-slate-700 hover:border-sky-500' },
                  { id: 'brown_tea', labelBM: 'Kuning Teh / Lumpur', labelEN: 'Brown Tea (Mud/Sediment)', color: 'border-amber-700/60 hover:border-amber-500' },
                  { id: 'red_rust', labelBM: '🔴 Merah Karat (Red Tide)', labelEN: '🔴 Rust Red (Red Tide)', color: 'border-rose-600 bg-rose-950/30' },
                  { id: 'deep_green', labelBM: '🟢 Hijau Pekat / Lumut', labelEN: '🟢 Deep Green Algae', color: 'border-emerald-600 bg-emerald-950/30' },
                  { id: 'black_oily', labelBM: 'Hitam / Berminyak', labelEN: 'Black / Oily Slick', color: 'border-slate-600 bg-slate-900' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setWaterColor(item.id as WaterColorObservation)}
                    className={`p-2.5 rounded-xl border text-left text-xs transition-all ${item.color} ${
                      waterColor === item.id
                        ? 'ring-2 ring-cyan-400 bg-cyan-950/50 text-white font-bold'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {isMalay ? item.labelBM : item.labelEN}
                  </button>
                ))}
              </div>
            </div>

            {/* Observation 2: Fish & Organism Behavior */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Fish className="w-4 h-4 text-emerald-400" />
                {isMalay ? '2. Keadaan Ikan & Hidupan Laut:' : '2. Fish & Organism Behavior:'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  { id: 'healthy', labelBM: '🟢 Sihat & Makan Aktif', labelEN: '🟢 Active & Eating Normally' },
                  { id: 'sluggish', labelBM: '🟡 Kurang Aktif / Enggan Makan', labelEN: '🟡 Sluggish / Off Feed' },
                  { id: 'gasping_surface', labelBM: '⚠️ Mencungap di Permukaan (Kurang O2)', labelEN: '⚠️ Gasping at Surface (Hypoxia)' },
                  { id: 'early_mortality', labelBM: '🚨 Kematian Ikan Mula Dikesan', labelEN: '🚨 Early Mortality Starting' },
                  { id: 'mass_mortality', labelBM: '☠️ Kematian Beramai-ramai Kritikal', labelEN: '☠️ Critical Mass Mortality' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFishBehavior(item.id as FishBehaviorObservation)}
                    className={`p-2.5 rounded-xl border text-left text-xs transition-all ${
                      fishBehavior === item.id
                        ? 'border-rose-500 ring-2 ring-rose-400 bg-rose-950/50 text-rose-100 font-bold'
                        : 'border-slate-800 text-slate-300 hover:bg-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {isMalay ? item.labelBM : item.labelEN}
                  </button>
                ))}
              </div>
            </div>

            {/* Observation 3: Odor & Surface Scum */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300">
                {isMalay ? '3. Bau & Buih Permukaan Laut:' : '3. Water Odor & Surface Scum:'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'normal', labelBM: 'Normal (Tiada bau aneh)', labelEN: 'Normal (No odor)' },
                  { id: 'foul_odor', labelBM: 'Hanyir Busuk / Pekat', labelEN: 'Strong Foul Odor' },
                  { id: 'thick_foam', labelBM: 'Buih Lendir Tebal', labelEN: 'Thick Mucilage Foam' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setWaterOdor(item.id as WaterOdorObservation)}
                    className={`p-2 rounded-lg border text-center text-xs transition-all ${
                      waterOdor === item.id
                        ? 'border-amber-500 bg-amber-950/50 text-amber-200 font-semibold'
                        : 'border-slate-800 text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    {isMalay ? item.labelBM : item.labelEN}
                  </button>
                ))}
              </div>
            </div>

            {/* Reporter Profile */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div>
                <label className="text-[11px] text-slate-400 mb-1 block">
                  {isMalay ? 'Peranan Pelapor:' : 'Reporter Role:'}
                </label>
                <select
                  value={reporterRole}
                  onChange={(e: any) => setReporterRole(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                >
                  <option value="cage_farmer">{isMalay ? 'Penternak Sangkar Ikan' : 'Fish Cage Farmer'}</option>
                  <option value="mussel_farmer">{isMalay ? 'Penternak Kupang/Kerang' : 'Mussel/Cockle Farmer'}</option>
                  <option value="fisherman">{isMalay ? 'Nelayan Bot Pantai' : 'Coastal Fisherman'}</option>
                  <option value="public">{isMalay ? 'Awam / Pelancong' : 'Public Observer'}</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-slate-400 mb-1 block">
                  {isMalay ? 'Nama / Panggilan (Pilihan):' : 'Name / Callsign (Optional):'}
                </label>
                <input
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder={isMalay ? 'Cth: Wak Din' : 'e.g. Captain Joe'}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-400 mb-1 block">
                  {isMalay ? 'No. Tel WhatsApp (Pilihan):' : 'WhatsApp Contact (Optional):'}
                </label>
                <input
                  type="text"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="01X-XXXXXXX"
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                />
              </div>
            </div>

            {/* Additional Notes */}
            <div>
              <label className="text-[11px] text-slate-400 mb-1 block">
                {isMalay ? 'Catatan Tambahan (cth: kedalaman jaring, tindakan yang telah diambil):' : 'Notes / Actions Taken:'}
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder={isMalay ? 'Cth: Telah pasang pam aerasi kecemasan...' : 'e.g. Activated emergency aeration pumps...'}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
            </div>

            {/* Submit Buttons */}
            <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                {isMalay ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-400 hover:to-rose-500 flex items-center gap-2 shadow-lg shadow-rose-950 transition-all disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {isSubmitting
                  ? (isMalay ? 'Menghantar...' : 'Submitting...')
                  : (isMalay ? 'Hantar & Kalibrasi Model Serta-Merta' : 'Submit & Calibrate Model Now')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
