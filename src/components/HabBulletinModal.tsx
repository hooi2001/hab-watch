import React, { useEffect, useState, useRef } from 'react';
import QRCode from 'qrcode';
import {
  DailyIndicator,
  Language,
  AreaConfig,
  StraitSubZone,
} from '../types/hab';
import {
  BloomDriftForecast,
  computeBloomDriftForecast,
  degreesToCompass,
} from '../services/oceanDriftService';
import {
  Printer,
  Download,
  X,
  ShieldCheck,
  AlertTriangle,
  Waves,
  Activity,
  Compass,
  Microscope,
  FileText,
  Calendar,
  Clock,
  CheckCircle2,
} from 'lucide-react';

interface HabBulletinModalProps {
  isOpen: boolean;
  onClose: () => void;
  indicator: DailyIndicator | null;
  currentArea: AreaConfig;
  lang: Language;
}

export const HabBulletinModal: React.FC<HabBulletinModalProps> = ({
  isOpen,
  onClose,
  indicator,
  currentArea,
  lang,
}) => {
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const printAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      QRCode.toDataURL(
        'https://johor-hab-watch.vercel.app',
        { width: 120, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } },
        (err, url) => {
          if (!err && url) setQrCodeUrl(url);
        }
      );
    }
  }, [isOpen]);

  if (!isOpen || !indicator) return null;

  const dateStr = indicator.date || new Date().toISOString().split('T')[0];
  const bulletinRef = `HAB-MY-${dateStr.replace(/-/g, '')}-${currentArea.id.toUpperCase().slice(0, 5)}`;
  const issueTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isMalay = lang === 'bm';

  // Compute 72h drift forecast
  const windKts = indicator.windSpeedMean != null ? indicator.windSpeedMean * 1.94384 : 5.0;
  const windBearing = typeof indicator.windDirectionDominant === 'number' ? indicator.windDirectionDominant : 60;
  const driftForecast: BloomDriftForecast = computeBloomDriftForecast(
    currentArea.center[0],
    currentArea.center[1],
    new Date(),
    windKts,
    windBearing
  );

  const riskScore = indicator.riskScore ?? 25;
  const riskLevel = indicator.riskLevel ?? 'normal';

  const getRiskBadge = () => {
    switch (riskLevel) {
      case 'high_risk':
        return {
          bg: 'bg-rose-700 text-white',
          border: 'border-rose-800',
          title: isMalay ? 'TAHAP AMARAN TINGGI (MERAH)' : 'HIGH RISK ALERT (RED)',
          desc: isMalay
            ? 'Kepekatan biojisim alga mencapai tahap ancaman kritikal. Pengudaraan sangkar kecemasan dan penghentian tuaian disyorkan.'
            : 'Algal biomass and hydro-environmental conditions indicate critical bloom risk. Emergency aeration and harvest precautions advised.',
        };
      case 'warning':
        return {
          bg: 'bg-amber-600 text-white',
          border: 'border-amber-700',
          title: isMalay ? 'TAHAP AMARAN (JINGGA)' : 'WARNING STAGE (ORANGE)',
          desc: isMalay
            ? 'Petunjuk bio-optik dan takungan nutrien tinggi. Pemantauan rapi sangkar ternakan dan pensampelan air di tapak diperlukan.'
            : 'Elevated bio-optical signatures and nutrient loading detected. Intense monitoring of aquaculture cages and site sampling advised.',
        };
      case 'watch':
        return {
          bg: 'bg-yellow-500 text-slate-950 font-black',
          border: 'border-yellow-600',
          title: isMalay ? 'TAHAP BERWASPADA (KUNING)' : 'WATCH STAGE (YELLOW)',
          desc: isMalay
            ? 'Keadaan perairan menunjukkan tanda-tanda awal percampuran nutrien atau pemanasan suhu laut. Pemantauan rutin dipertingkat.'
            : 'Pre-bloom physical conditions detected. Water column heating or freshwater nutrient flush observed; surveillance frequency escalated.',
        };
      default:
        return {
          bg: 'bg-emerald-700 text-white',
          border: 'border-emerald-800',
          title: isMalay ? 'TAHAP NORMAL / LATAR BELAKANG (HIJAU)' : 'NORMAL / BASELINE STAGE (GREEN)',
          desc: isMalay
            ? 'Semua parameter bio-optik, klorofil-a, dan peredaran arus berada dalam julat kestabilan normal.'
            : 'All bio-optical, Chlorophyll-a, and hydrodynamic indicators remain within seasonal baseline limits.',
        };
    }
  };

  const riskBadge = getRiskBadge();

  const handlePrint = () => {
    window.print();
  };

  const handleShareWhatsApp = () => {
    const siteName = isMalay ? currentArea.nameBM || currentArea.name : currentArea.name;
    const tierLabel = riskBadge.title;
    const scoreVal = indicator.riskScore ?? '--';
    const advisory = isMalay
      ? indicator.samplingAdvisoryBM || riskBadge.desc
      : indicator.samplingAdvisory || riskBadge.desc;
    const doWarning = indicator.isPreDawnHypoxiaRisk
      ? (isMalay ? '\n⚠️ *AMARAN DO PRA-FAJAR:* Periksa Oksigen Terlarut (DO) sangkar jam 04:00 AM!' : '\n⚠️ *PRE-DAWN DO WARNING:* Inspect cage Dissolved Oxygen at 04:00 AM!')
      : '';
    const confirmationNote = indicator.isPending48hConfirmation
      ? (isMalay ? '\nℹ️ *Nota Pintu 48J:* Anomali Hari 1 dikesan; menunggu pengesahan berturut-turut.' : '\nℹ️ *48h Persistence Note:* Day 1 anomaly; awaiting consecutive confirmation.')
      : (indicator.consecutiveElevatedDays && indicator.consecutiveElevatedDays >= 2
        ? (isMalay ? `\n✅ *Status:* Disahkan ${indicator.consecutiveElevatedDays} hari berturut-turut.` : `\n✅ *Status:* Confirmed ${indicator.consecutiveElevatedDays} consecutive days.`)
        : '');

    const text = `🚨 *HAB WATCH — BULETIN BIOSEKURITI* 🚨\n` +
      `📅 *Tarikh/Date:* ${dateStr} (Ref: ${bulletinRef})\n` +
      `📍 *Zon/Sector:* ${siteName}\n` +
      `🌊 *Tahap Risiko / Alert Tier:* ${tierLabel} (Skor: ${scoreVal}/100)\n` +
      `🔬 *Tindakan Disyorkan / Action:* ${advisory}${doWarning}${confirmationNote}\n` +
      `\n🔗 *Semak Pengesahan Langsung / Live Verification:* https://johor-hab-watch.vercel.app`;

    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank');
  };

  const handleShareTelegram = () => {
    const siteName = isMalay ? currentArea.nameBM || currentArea.name : currentArea.name;
    const tierLabel = riskBadge.title;
    const scoreVal = indicator.riskScore ?? '--';
    const advisory = isMalay
      ? indicator.samplingAdvisoryBM || riskBadge.desc
      : indicator.samplingAdvisory || riskBadge.desc;
    const text = `🚨 HAB WATCH — BIOSECURITY BULLETIN\n` +
      `📅 Date: ${dateStr} | Ref: ${bulletinRef}\n` +
      `📍 Sector: ${siteName}\n` +
      `🌊 Alert Tier: ${tierLabel} (Score: ${scoreVal}/100)\n` +
      `🔬 Action: ${advisory}\n` +
      `🔗 Live: https://johor-hab-watch.vercel.app`;
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent('https://johor-hab-watch.vercel.app')}&text=${encodeURIComponent(text)}`;
    window.open(tgUrl, '_blank');
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4 overflow-y-auto">
      {/* Top Floating Action Header */}
      <div className="fixed top-4 right-4 z-50 flex items-center gap-2 print:hidden flex-wrap justify-end">
        <button
          onClick={handleShareWhatsApp}
          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg flex items-center gap-1.5 transition-all cursor-pointer border border-emerald-400"
          title={isMalay ? 'Kongsi ke Kumpulan WhatsApp Penternak' : 'Share to Farmers WhatsApp Group'}
        >
          <span className="text-base leading-none">📱</span>
          <span>WhatsApp</span>
        </button>
        <button
          onClick={handleShareTelegram}
          className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg flex items-center gap-1.5 transition-all cursor-pointer border border-sky-400"
          title={isMalay ? 'Salurkan ke Saluran Telegram' : 'Forward to Telegram Channel'}
        >
          <span className="text-base leading-none">✈️</span>
          <span>Telegram</span>
        </button>
        <button
          onClick={handlePrint}
          className="px-4 py-2 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg flex items-center gap-2 transition-all cursor-pointer border border-teal-400"
        >
          <Printer className="w-4 h-4" />
          <span>{isMalay ? 'Cetak / Muat Turun PDF' : 'Print / Download PDF'}</span>
        </button>
        <button
          onClick={onClose}
          className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl border border-slate-700 shadow-lg cursor-pointer transition-colors"
          title="Close Bulletin"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Printable Bulletin Card */}
      <div
        ref={printAreaRef}
        id="official-hab-bulletin-print"
        className="w-full max-w-4xl bg-white text-slate-900 shadow-2xl rounded-2xl overflow-hidden my-8 print:my-0 print:shadow-none print:rounded-none font-sans border border-slate-300 print:border-none"
      >
        {/* Document Header */}
        <div className="border-b-4 border-slate-900 p-6 sm:p-8 bg-gradient-to-b from-slate-50 to-white">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-slate-900 text-cyan-400 flex items-center justify-center shrink-0 shadow-md">
                <Waves className="w-8 h-8" />
              </div>
              <div>
                <div className="text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-slate-600">
                  {isMalay ? 'HAB WATCH • SISTEM SARINGAN RISIKO OPERASI' : 'HAB WATCH • OPERATIONAL RISK SCREENING SYSTEM'}
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-950 uppercase tracking-tight leading-tight">
                  {isMalay ? 'RINGKASAN SITUASI & SARINGAN RISIKO HAB' : 'HAB SITUATION & PRECURSOR SCREENING SUMMARY'}
                </h1>
                <div className="text-xs sm:text-sm font-semibold text-slate-700">
                  {isMalay ? 'Model Keputusan Awal Berasaskan Satelit & Meteorologi (Bukan Notis Rasmi Kerajaan)' : 'Satellite & Meteorological Decision-Support Model (Not an Official Regulatory Notice)'}
                </div>
              </div>
            </div>

            {/* Document Reference Box */}
            <div className="border border-slate-300 rounded-lg p-2.5 bg-slate-50 text-right shrink-0 min-w-[200px]">
              <div className="text-[10px] font-mono uppercase text-slate-500">Document Ref / No. Siri:</div>
              <div className="text-xs font-mono font-black text-slate-900">{bulletinRef}</div>
              <div className="text-[10px] text-slate-600 mt-1 flex items-center justify-end gap-1">
                <Clock className="w-3 h-3 text-slate-500" />
                <span>{dateStr} | {issueTime} MYT</span>
              </div>
            </div>
          </div>

          {/* Prominent Legal & Safety Notice */}
          <div className="mt-4 p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong className="font-bold">{isMalay ? 'NOTIS KESELAMATAN & PERUNDANGAN: ' : 'IMPORTANT SAFETY & REGULATORY NOTICE: '}</strong>
              {isMalay
                ? 'Ringkasan ini dijana oleh model prototaip penyelidikan berasaskan suapan satelit dan cuaca terbuka. Ia BUKAN notis perundangan rasmi Jabatan Perikanan Malaysia (DOF) atau pihak berkuasa keselamatan makanan. Satelit tidak dapat mengesahkan ketoksikan secara langsung. Sebarang penutupan tuaian atau jaminan keselamatan WAJIB merujuk kepada analisis makmal rasmi DOF Malaysia.'
                : 'This summary is generated by an experimental research screening model using open satellite and weather telemetry. It is NOT an official regulatory bulletin from the Department of Fisheries Malaysia (DOF) or food-safety authorities. Satellites cannot directly verify toxicity. For legal harvest closures or seafood safety certification, always follow official DOF Malaysia announcements.'}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 pt-3 border-t border-slate-200 text-xs">
            <div>
              <span className="text-slate-500 text-[10px] uppercase block">{isMalay ? 'Kawasan Sasaran:' : 'Target Area:'}</span>
              <strong className="text-slate-900">{currentArea.name} ({currentArea.nameBM})</strong>
            </div>
            <div>
              <span className="text-slate-500 text-[10px] uppercase block">{isMalay ? 'Fasa Pasang Surut:' : 'Tidal Phase:'}</span>
              <strong className="text-slate-900">{indicator.tidalPhase ? indicator.tidalPhase.toUpperCase() : 'M2 CYCLE'}</strong>
            </div>
            <div>
              <span className="text-slate-500 text-[10px] uppercase block">{isMalay ? 'Tempoh Sah Unjuran:' : 'Validity Horizon:'}</span>
              <strong className="text-slate-900">+72 Jam (Modelled Drift)</strong>
            </div>
            <div>
              <span className="text-slate-500 text-[10px] uppercase block">{isMalay ? 'Status Dokumen:' : 'Document Status:'}</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 uppercase">
                {isMalay ? 'SARINGAN AWAL PENYELIDIKAN' : 'RESEARCH SCREENING DRAFT'}
              </span>
            </div>
          </div>
        </div>

        {/* Section 1: Alert Level Banner */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className={`p-4 rounded-xl border ${riskBadge.border} ${riskBadge.bg} shadow-sm`}>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-7 h-7 shrink-0" />
                <div>
                  <div className="text-xs uppercase tracking-wider font-semibold opacity-90">
                    {isMalay ? 'Status Ancaman Semasa' : 'Current Threat Level'}
                  </div>
                  <div className="text-lg sm:text-xl font-black tracking-tight">{riskBadge.title}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight">{riskScore} / 100</div>
                <div className="text-[10px] uppercase font-bold tracking-wider opacity-90">
                  {isMalay ? 'Indeks Risiko Komposit' : 'Composite Risk Score'}
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs sm:text-sm opacity-95 leading-relaxed pt-2 border-t border-white/20">
              {riskBadge.desc}
            </p>
          </div>

          {/* Section 2: Causeway Tri-Zone Breakdown (West, Central, East) */}
          {indicator.straitSubZones && indicator.straitSubZones.length > 0 && (
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
              <div className="flex items-center justify-between mb-3 border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-base">📍</span>
                  <h3 className="font-bold text-slate-900 text-xs sm:text-sm uppercase tracking-wide">
                    {isMalay ? 'Matriks Hidrologi Zon Sub-Selat Johor (Berasaskan Tambak)' : 'Johor Strait Sub-Zones Hydro-Salinity Matrix (Causeway-Split)'}
                  </h3>
                </div>
                <span className="text-[10px] font-mono text-slate-500">Leong, Tkalich & Patrikalakis (2011) Model</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-200/80 text-slate-700 font-bold text-[10.5px]">
                      <th className="p-2 border border-slate-300">{isMalay ? 'Zon Sub-Selat' : 'Sub-Zone'}</th>
                      <th className="p-2 border border-slate-300 text-center">{isMalay ? 'Skor Risiko' : 'Risk Score'}</th>
                      <th className="p-2 border border-slate-300 text-center">Chl-a (mg/m³)</th>
                      <th className="p-2 border border-slate-300 text-center">SST (°C)</th>
                      <th className="p-2 border border-slate-300 text-center">{isMalay ? 'Saliniti (PSU)' : 'Salinity (PSU)'}</th>
                      <th className="p-2 border border-slate-300 text-center">CDOM(250)</th>
                      <th className="p-2 border border-slate-300 text-center">{isMalay ? 'Faktor Surut' : 'Tidal Ebb'}</th>
                      <th className="p-2 border border-slate-300">{isMalay ? 'Punca Dominan' : 'Primary Driver'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {indicator.straitSubZones.map((z: StraitSubZone) => (
                      <tr key={z.id} className="border-b border-slate-200 hover:bg-white transition-colors">
                        <td className="p-2 border border-slate-200 font-bold text-slate-900">
                          {isMalay ? z.nameBM : z.name}
                        </td>
                        <td className="p-2 border border-slate-200 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            z.riskLevel === 'high_risk'
                              ? 'bg-rose-100 text-rose-800'
                              : z.riskLevel === 'warning'
                              ? 'bg-amber-100 text-amber-800'
                              : z.riskLevel === 'watch'
                              ? 'bg-yellow-100 text-yellow-900'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {z.riskScore}/100
                          </span>
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-mono font-bold text-slate-800">
                          {z.chlaMedian != null ? `${z.chlaMedian}` : '--'}
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-mono text-slate-800">
                          {z.sstMedian != null ? `${z.sstMedian}°` : '--'}
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-mono font-bold text-teal-800">
                          {z.salinityEstimatePsu != null ? `${z.salinityEstimatePsu}` : '--'}
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-mono text-amber-800">
                          {z.cdomProxyIndex != null ? `${z.cdomProxyIndex}` : '--'}
                        </td>
                        <td className="p-2 border border-slate-200 text-center font-mono text-sky-800 font-bold">
                          {z.tidalBiomassModulationFactor != null ? `×${z.tidalBiomassModulationFactor}` : '--'}
                        </td>
                        <td className="p-2 border border-slate-200 text-[10.5px] text-slate-600">
                          {isMalay ? z.primaryDriverBM : z.primaryDriver}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Section 3: Phytoplankton Taxonomic & Biotoxin Discrimination */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
            <div className="flex items-center justify-between mb-3 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <Microscope className="w-4 h-4 text-slate-800" />
                <h3 className="font-bold text-slate-900 text-xs sm:text-sm uppercase tracking-wide">
                  {isMalay ? 'Diskriminasi Taksonomi Fitoplankton & Profil Toksin' : 'Phytoplankton Taxonomic Discrimination & Biotoxin Profile'}
                </h3>
              </div>
              <span className="text-[10px] font-mono text-slate-500">Kahru (2021) & Shen (2012) Bio-Optical Models</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block mb-1">
                  {isMalay ? 'Kumpulan Alga Dominan:' : 'Dominant Algal Group:'}
                </span>
                <div className="font-black text-sm text-slate-900 uppercase">
                  {indicator.dominantAlgalGroup === 'dinoflagellate'
                    ? (isMalay ? 'Dinoflagelat (Biotoksin Toksik)' : 'Dinoflagellate (Toxic Bloom)')
                    : indicator.dominantAlgalGroup === 'diatom'
                    ? (isMalay ? 'Himpunan Diatom (Risiko Hipoksia)' : 'Diatom Bloom (Hypoxia Risk)')
                    : (isMalay ? 'Campuran / Latar Belakang' : 'Mixed / Baseline Oligotrophic')}
                </div>
                <div className="text-[10px] text-slate-600 mt-1">
                  {isMalay
                    ? 'Berdasarkan serapan UV asid amino (MAA) & spektrum pantulan satelit.'
                    : 'Classified using UV mycosporine-like amino acid absorption & band ratios.'}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block mb-1">
                  {isMalay ? 'Nisbah Pantulan Spektral:' : 'Spectral Discrimination Ratio:'}
                </span>
                <div className="font-mono font-black text-base text-teal-800">
                  {indicator.spectralDiscriminationRatio != null ? indicator.spectralDiscriminationRatio.toFixed(2) : '--'}
                  <span className="text-[10px] font-normal text-slate-500 ml-1">
                    {indicator.dominantAlgalGroup === 'dinoflagellate' ? '(Rrs 380/443 < 1.0)' : '(Rrs 555/469 > 1.2)'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-600 mt-1">
                  {indicator.dominantAlgalGroup === 'dinoflagellate'
                    ? 'Serapan UV MAA ketara oleh dinoflagelat (Alexandrium / Karlodinium).'
                    : 'Puncak pantulan diatom hijau di bawah percampuran turbulen.'}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block mb-1">
                  {isMalay ? 'Lanjutan Luar Pantai (Pelagik):' : 'Offshore Extension (Pelagic):'}
                </span>
                <div className="font-mono font-black text-base text-sky-800">
                  {indicator.offshoreBloomExtensionKm != null ? `${indicator.offshoreBloomExtensionKm} km` : '--'}
                  <span className="text-[10px] font-normal text-slate-500 ml-1">
                    {indicator.isOffshoreExtendingBloom ? '(Pelagik Sah)' : '(Pesisir/Muara)'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-600 mt-1">
                  {isMalay
                    ? 'Mengesahkan tompokan melebihi zon sedimen 2km (Nezlin et al.).'
                    : 'Confirms true pelagic bloom extension beyond 2km sediment artifact zone.'}
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-700 mt-3 p-2.5 rounded-lg bg-slate-100 leading-relaxed font-sans">
              <strong>{isMalay ? 'Ringkasan Diagnostik:' : 'Diagnostic Summary:'}</strong>{' '}
              {isMalay ? indicator.taxonomicRiskSummaryBM : indicator.taxonomicRiskSummary}
            </p>
          </div>

          {/* Section 4: 24-Hour Dissolved Oxygen (DO) & Nocturnal Hypoxia Alert */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
            <div className="flex items-center justify-between mb-3 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-rose-700" />
                <h3 className="font-bold text-slate-900 text-xs sm:text-sm uppercase tracking-wide">
                  {isMalay ? 'Unjuran Kitaran Oksigen Terlarut (DO) & Hipoksia Pra-Fajar' : '24-Hour Dissolved Oxygen (DO) Dynamics & Pre-Dawn Hypoxia Advisory'}
                </h3>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                indicator.isPreDawnHypoxiaRisk ? 'bg-rose-600 text-white animate-pulse' : 'bg-emerald-600 text-white'
              }`}>
                {indicator.isPreDawnHypoxiaRisk
                  ? (isMalay ? 'AMARAN HIPOKSIA KRITIKAL' : 'CRITICAL HYPOXIA RISK')
                  : (isMalay ? 'DO NORMAL' : 'DO STABLE')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block">{isMalay ? 'Waktu Risiko Puncak:' : 'Critical Risk Window:'}</span>
                <strong className="text-rose-700 font-mono text-sm">02:00 — 07:00 MYT</strong>
                <div className="text-[10px] text-slate-500 mt-0.5">{isMalay ? 'Penyusutan sebelum subuh' : 'Pre-dawn respiration depletion'}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block">{isMalay ? 'Suhu Permukaan Laut (SST):' : 'Sea Surface Temp (SST):'}</span>
                <strong className="text-slate-800 font-mono text-sm">{indicator.sstMedian != null ? `${indicator.sstMedian}°C` : '--'}</strong>
                <div className="text-[10px] text-slate-500 mt-0.5">{isMalay ? 'Keterlarutan gas berkurang' : 'Thermal gas solubility ceiling'}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block">{isMalay ? 'Tindakan Aerator Diwajibkan:' : 'Mandatory Aeration Directive:'}</span>
                <strong className="text-amber-800 font-bold text-xs">{isMalay ? 'AKTIFKAN PENGUDARAAN MEKANIKAL' : 'DEPLOY MECHANICAL AERATORS'}</strong>
                <div className="text-[10px] text-slate-500 mt-0.5">{isMalay ? 'Bagi mengelakkan kematian ikan' : 'Prevent pre-dawn mortality'}</div>
              </div>
            </div>
          </div>

          {/* Section 5: 72-Hour Ocean Drift & Downstream Threatened Aquaculture Corridors */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
            <div className="flex items-center justify-between mb-3 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-cyan-700" />
                <h3 className="font-bold text-slate-900 text-xs sm:text-sm uppercase tracking-wide">
                  {isMalay ? 'Unjuran Hanyutan Tompokan Alga 72-Jam & Koridor Sangkar Terancam' : '72-Hour Hydrodynamic Particle Drift & Downstream Aquaculture Threat'}
                </h3>
              </div>
              <span className="text-[10px] font-mono text-slate-500">M2 Tidal Reversal + 3% Wind Leeway</span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed mb-3">
              {isMalay ? driftForecast.summaryAdvisoryBM : driftForecast.summaryAdvisory}
            </p>

            {driftForecast.threatenedZones.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-rose-50 text-rose-900 font-bold text-[10.5px]">
                      <th className="p-2 border border-rose-200">{isMalay ? 'Zon Sangkar Terancam' : 'Threatened Farm Zone'}</th>
                      <th className="p-2 border border-rose-200 text-center">{isMalay ? 'Anggaran Masa Ketibaan (ETA)' : 'Projected Arrival (ETA)'}</th>
                      <th className="p-2 border border-rose-200 text-center">{isMalay ? 'Jarak Lintasan Min.' : 'Closest Approach'}</th>
                      <th className="p-2 border border-rose-200 text-center">{isMalay ? 'Tahap Ancaman' : 'Threat Level'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {driftForecast.threatenedZones.map((tz) => (
                      <tr key={tz.id} className="border-b border-rose-100">
                        <td className="p-2 border border-rose-100 font-bold text-slate-900">
                          {isMalay ? tz.nameBM : tz.name}
                        </td>
                        <td className="p-2 border border-rose-100 text-center font-mono font-bold text-rose-700">
                          +{tz.closestEtaHours} Jam (~{tz.closestEtaHours}h)
                        </td>
                        <td className="p-2 border border-rose-100 text-center font-mono text-slate-800">
                          {tz.distanceKm} km
                        </td>
                        <td className="p-2 border border-rose-100 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            tz.riskStatus === 'direct_collision'
                              ? 'bg-rose-600 text-white animate-pulse'
                              : 'bg-amber-500 text-slate-950 font-bold'
                          }`}>
                            {tz.riskStatus === 'direct_collision'
                              ? (isMalay ? 'PERLANGGARAN TERUS' : 'DIRECT COLLISION')
                              : (isMalay ? 'LALUAN BERHAMPIRAN' : 'NEAR PASSAGE')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {isMalay
                    ? 'Tiada sangkar akuakultur berdaftar dikesan dalam laluan perlanggaran terus dalam tempoh 72 jam akan datang.'
                    : 'No registered aquaculture cage clusters are in the direct collision trajectory over the next 72 hours.'}
                </span>
              </div>
            )}
          </div>

          {/* Section 6: Actionable Operating Directives (SOP) */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
            <h3 className="font-bold text-slate-900 text-xs sm:text-sm uppercase tracking-wide mb-2.5 flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-800" />
              <span>{isMalay ? 'Arahan Tindakan Lapangan & Prosedur Operasi Standard (SOP)' : 'Actionable Field Directives & Standard Operating Procedures (SOP)'}</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <div className="font-bold text-slate-900 uppercase text-[11px] mb-1 text-teal-800">
                  {isMalay ? '1. Penternak Ikan Sangkar' : '1. Aquaculture Farmers'}
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-700 text-[11px]">
                  <li>{isMalay ? 'Sediakan generator & aerator sebelum 01:00 pagi.' : 'Test backup generator & start aerators before 01:00 AM.'}</li>
                  <li>{isMalay ? 'Kurangkan pemberian makanan ikan sebanyak 50% untuk jimatkan DO.' : 'Halt or reduce fish feeding by 50% to conserve DO.'}</li>
                  <li>{isMalay ? 'Turunkan jaring sangkar jika tompokan alga berada di permukaan.' : 'Lower cage nets below surface if scum layer concentrates.'}</li>
                </ul>
              </div>

              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <div className="font-bold text-slate-900 uppercase text-[11px] mb-1 text-cyan-800">
                  {isMalay ? '2. Pasukan Pensampelan Lapangan' : '2. Field Sampling Teams'}
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-700 text-[11px]">
                  <li>{isMalay ? 'Lakukan kutipan sampel air botol Van Dorn pada 0.5m & 2.0m.' : 'Collect Van Dorn water bottle samples at 0.5m & 2.0m depth.'}</li>
                  <li>{isMalay ? 'Jalankan ujian pantas biosensor optik SPR untuk saringan saxitoxin.' : 'Deploy portable Surface Plasmon Resonance (SPR) biosensors for PSP toxin.'}</li>
                  <li>{isMalay ? 'Hantar sampel fiksatif Lugol ke makmal rujukan untuk kiraan sel.' : 'Preserve samples in Lugol solution for inverted microscope cell counts.'}</li>
                </ul>
              </div>

              <div className="p-3 rounded-lg bg-white border border-slate-200">
                <div className="font-bold text-slate-900 uppercase text-[11px] mb-1 text-indigo-800">
                  {isMalay ? '3. Keselamatan Makanan & Awam' : '3. Public & Food Safety'}
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-700 text-[11px]">
                  <li>{isMalay ? 'Kerang-kerangan dwicangkerang tertakluk kepada pemantauan bio-toksin.' : 'Bivalve shellfish subject to strict biotoxin bioassay monitoring.'}</li>
                  <li>{isMalay ? 'Ikan berinsang selamat dimakan jika isi dibersihkan & organ dibuang.' : 'Finned fish safe if eviscerated and gills removed completely.'}</li>
                  <li>{isMalay ? 'Laporkan air pasang merah melalui modul maklum balas nelayan.' : 'Submit visual red-tide observations via Fisherman Report module.'}</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Footer & Verification Stamp */}
          <div className="pt-4 border-t-2 border-slate-900 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
            <div className="flex items-center gap-3">
              {qrCodeUrl && (
                <img
                  src={qrCodeUrl}
                  alt="QR Verification"
                  className="w-16 h-16 border border-slate-300 rounded p-1 shrink-0"
                />
              )}
              <div>
                <div className="font-bold text-slate-900 text-[11px] uppercase">
                  {isMalay ? 'PENGESAHAN TELEMETRI DIGITAL' : 'DIGITAL TELEMETRY VERIFICATION'}
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  Portal: https://johor-hab-watch.vercel.app
                </div>
                <div className="text-[10px] text-slate-500">
                  Sentinel-3 OLCI • Sentinel-2 MSI • Sentinel-1 SAR • NOAA GFS
                </div>
              </div>
            </div>

            <div className="text-center sm:text-right">
              <div className="text-[10px] font-mono text-slate-400 uppercase">
                {isMalay ? 'Disediakan Oleh Platform Penyelidikan Terbuka' : 'Prepared by Open Research Platform (Prototype)'}
              </div>
              <div className="font-bold text-slate-900 text-xs mt-0.5">
                HAB WATCH (DECISION-SUPPORT SYSTEM)
              </div>
              <div className="text-[9px] text-slate-500 italic mt-0.5">
                Experimental Model • In-situ water sample verification required before operational decisions
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
