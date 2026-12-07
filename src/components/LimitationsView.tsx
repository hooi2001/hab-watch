import React from 'react';
import { Language } from '../types/hab';
import {
  AlertTriangle,
  CloudOff,
  Waves,
  EyeOff,
  SlidersHorizontal,
  Building2,
  GraduationCap,
  Mail,
  ExternalLink,
  ShieldAlert,
  Info,
  CheckCircle2,
} from 'lucide-react';

interface LimitationsViewProps {
  lang: Language;
}

export const LimitationsView: React.FC<LimitationsViewProps> = ({ lang }) => {
  const isMalay = lang === 'bm';

  return (
    <div className="space-y-6 w-full max-w-[1920px] mx-auto animate-fade-in text-slate-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-amber-950 text-amber-400 rounded-xl border border-amber-800">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">
              {isMalay ? 'Batasan Saintifik & Panduan Ketelusan' : 'Scientific Limitations & Operational Boundaries'}
            </h2>
            <p className="text-xs text-slate-400">
              {isMalay
                ? 'Ringkasan bahasa mudah mengenai faktor ketidakpastian satelit, kawasan muara keruh, dan kerjasama in-situ'
                : 'Plain-language review of optical satellite constraints, turbidity artifacts, and in-situ academic partnerships'}
            </p>
          </div>
        </div>
      </div>

      {/* Mandatory Top Callout */}
      <div className="bg-rose-950/70 border border-rose-600/80 rounded-xl p-4 text-rose-200 text-xs flex items-start gap-3 shadow-lg">
        <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="text-rose-100 font-bold block text-sm">
            {isMalay ? 'PENAFIAN KESELAMATAN & STATUS NASIHAT:' : 'OPERATIONAL ADVISORY STATUS & DISCLAIMER:'}
          </strong>
          <p className="text-rose-200 leading-relaxed">
            {isMalay
              ? 'HAB Prediction adalah model amaran awal berasaskan satelit dan data oseanografi terbuka. Ia BUKAN instrumen peraturan atau pengesahan makmal rasmi. Kepekatan klorofil-a tidak mengesahkan ketoksikan alga atau keselamatan makanan laut. Sentiasa patuhi arahan dan kenyataan rasmi Jabatan Perikanan Malaysia.'
              : 'HAB Prediction is a satellite-based early warning advisory model. It is NOT an official regulatory or seafood safety determination. Optical chlorophyll-a concentration does NOT confirm cellular toxicity. Follow official bulletins released by the Department of Fisheries Malaysia (Jabatan Perikanan Malaysia).'}
          </p>
        </div>
      </div>

      {/* The 4 Core Scientific Limitations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. Cloud Cover */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-3">
          <div className="flex items-center gap-2.5 text-cyan-400">
            <div className="p-2 bg-slate-850 rounded-lg border border-slate-700">
              <CloudOff className="w-5 h-5 text-sky-400" />
            </div>
            <h3 className="font-bold text-sm text-white">
              {isMalay ? '1. Litupan Awan Khatulistiwa (Cloud Masking)' : '1. Equatorial Cloud Cover & Gaps'}
            </h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {isMalay
              ? 'Sensor optik satelit (VIIRS SNPP & NOAA-20) tidak dapat menembusi awan tebal di rantau khatulistiwa Selat Johor. Semasa musim monsun barat daya dan peralihan monsun, litupan awan boleh menutup kawasan melebihi beberapa hari berturut-turut.'
              : 'Optical satellite sensors (VIIRS SNPP & NOAA-20) cannot penetrate thick clouds across the tropical Johor maritime corridor. During active monsoon troughs and convective thunderstorms, coastal waters may be obscured for multiple consecutive days.'}
          </p>
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-[11px] text-slate-400">
            <strong className="text-slate-200 block mb-1">
              {isMalay ? 'Cara Sistem Mengendalikannya:' : 'How the System Mitigates This:'}
            </strong>
            {isMalay
              ? 'Aplikasi menggunakan komposit bergerak 3-hari (rolling 3-day composite). Sekiranya peratusan piksel sah kurang daripada 30%, model secara telus menandakan status "Data Tidak Mencukupi" dan enggan menjana skor risiko palsu.'
              : 'A rolling 3-day spatial composite stitches cloud-free observations. If valid pixel coverage remains under 30%, the system withholds automated scoring and marks the day as "Insufficient Data" rather than guessing.'}
          </div>
        </div>

        {/* 2. Turbid Water False Positives */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-3">
          <div className="flex items-center gap-2.5 text-amber-400">
            <div className="p-2 bg-slate-850 rounded-lg border border-slate-700">
              <Waves className="w-5 h-5 text-amber-400" />
            </div>
            <h3 className="font-bold text-sm text-white">
              {isMalay ? '2. Positif Palsu Air Keruh Muara (Turbid Zones)' : '2. Turbid Estuarine False Positives (Case-2 Waters)'}
            </h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {isMalay
              ? 'Muara Sungai Muar, Sungai Batu Pahat, dan Sungai Johor mengalirkan lumpur terampai (suspended sediment) dan bahan organik terlarut berwarna (CDOM). Partikel ini memantulkan cahaya pada panjang gelombang yang sering disalah tafsir oleh algoritma satelit sebagai klorofil-a tinggi.'
              : 'Inshore estuaries along Sungai Muar, Sungai Batu Pahat, Pontian, and Sungai Johor carry heavy loads of suspended sediment, silt, and Coloured Dissolved Organic Matter (CDOM). In shallow Case-2 waters, inorganic sediment scattering mimics phytoplankton optical signatures, creating artificial chlorophyll spikes.'}
          </p>
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-[11px] text-slate-400">
            <strong className="text-slate-200 block mb-1">
              {isMalay ? 'Cara Sistem Mengendalikannya:' : 'How the System Mitigates This:'}
            </strong>
            {isMalay
              ? 'Zon muara dipetakan secara eksplisit sebagai "Zon Kebolehpercayaan Rendah". Model mengutamakan anomali relatif (z-score terhadap baseline 60 hari) berbanding nilai klorofil mutlak untuk mengelakkan amaran palsu enapan.'
              : 'Turbid zones are polygon-flagged on the map. The risk engine penalizes baseline optical noise by evaluating standardized z-score anomalies rather than raw chlorophyll values, and suppresses false Warning alerts if anomaly remains normal.'}
          </div>
        </div>

        {/* 3. Chlorophyll Not Equal to Toxicity */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-3">
          <div className="flex items-center gap-2.5 text-rose-400">
            <div className="p-2 bg-slate-850 rounded-lg border border-slate-700">
              <EyeOff className="w-5 h-5 text-rose-400" />
            </div>
            <h3 className="font-bold text-sm text-white">
              {isMalay ? '3. Klorofil ≠ Ketoksikan (Chlorophyll ≠ Toxicity)' : '3. Chlorophyll ≠ Toxicity or Species Identification'}
            </h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {isMalay
              ? 'Satelit hanya mengukur pigmen fotosintesis klorofil-a secara am. Satelit TIDAK DAPAT membezakan diatom yang tidak berbahaya daripada dinoflagelat toksik seperti Karlodinium veneficum, Margalefidinium polykrikoides, atau Dinophysis caudata.'
              : 'Satellite ocean color radiometers measure total photosynthetic pigment biomass. Satellites CANNOT identify microscopic species or distinguish harmless diatom blooms from lethal ichthyotoxic dinoflagellates (e.g., Karlodinium veneficum, Margalefidinium, Dinophysis).'}
          </p>
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-[11px] text-slate-400">
            <strong className="text-slate-200 block mb-1">
              {isMalay ? 'Fakta Penting:' : 'Critical Biological Reality:'}
            </strong>
            {isMalay
              ? 'Sebilangan spesies toksik boleh membunuh ikan atau mencemari kerang pada kepadatan sel yang rendah di mana klorofil satelit kelihatan normal. Sebaliknya, ledakan diatom besar boleh menyebabkan air bertukar warna tanpa sebarang racun.'
              : 'Certain deadly dinoflagellates cause severe fish kills or paralytic shellfish poisoning (PSP) at low cell densities that produce negligible chlorophyll anomalies. Conversely, benign diatom blooms create intense green water without producing toxins.'}
          </div>
        </div>

        {/* 4. Thresholds Not Calibrated */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-3">
          <div className="flex items-center gap-2.5 text-purple-400">
            <div className="p-2 bg-slate-850 rounded-lg border border-slate-700">
              <SlidersHorizontal className="w-5 h-5 text-purple-400" />
            </div>
            <h3 className="font-bold text-sm text-white">
              {isMalay ? '4. Ambang Belum Dikalibrasi Penuh (Uncalibrated Operational Weights)' : '4. Initial Heuristic Weights Require Field Calibration'}
            </h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {isMalay
              ? 'Berat pemarkahan awal (Klorofil: 40, Genangan Angin: 20, SST: 15, Hujan: 15, Pertumbuhan: 10) adalah anggaran heuristik oseanografi berasaskan literatur saintifik rantau Asia Tenggara, dan BELUM diselaraskan secara rasmi dengan rekod jangka panjang Johor.'
              : 'The default weighting matrix (Chlorophyll: 40, Wind stagnation: 20, SST: 15, Rain: 15, Growth: 10) represents a literature-derived heuristic for tropical shallow straits. It has NOT yet undergone multi-year multi-site calibration with local fishery mortality datasets.'}
          </p>
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-[11px] text-slate-400">
            <strong className="text-slate-200 block mb-1">
              {isMalay ? 'Tindakan Pengesahan:' : 'Validation Recommendation:'}
            </strong>
            {isMalay
              ? 'Gunakan halaman Ujian Belakang (Backtest) dan Penalaan Ambang (Threshold Tuning) untuk menguji model terhadap data sebenar sebelum membuat keputusan operasi maritim.'
              : 'Administrators and researchers should use the built-in Backtest and Threshold Tuning modules to empirically test sensitivity before making operational management decisions.'}
          </div>
        </div>
      </div>

      {/* Suggested In-Situ Partnerships Section */}
      <div className="bg-slate-900 border border-cyan-500/30 rounded-xl p-5 shadow-xl space-y-4">
        <div className="flex items-center gap-2.5">
          <Building2 className="w-5 h-5 text-cyan-400" />
          <div>
            <h3 className="text-base font-bold text-white">
              {isMalay
                ? 'Cadangan Kerjasama Pengesahan In-Situ & Makmal'
                : 'Recommended In-Situ Partnerships & Academic Contacts'}
            </h3>
            <p className="text-xs text-slate-400">
              {isMalay
                ? 'Bagi mendapatkan data pensampelan air laut dan taksonomi mikroskopik yang sah, hubungi institusi berikut:'
                : 'To obtain verified phytoplankton cell counts, microscopy species taxonomy, and water quality ground-truth:'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {/* 1. Department of Fisheries Johor */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200">Department of Fisheries Johor</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800">DOF</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Jabatan Perikanan Negeri Johor (Cawangan Biosekuriti Perikanan & Institut Penyelidikan Perikanan Gelang Patah).
            </p>
            <div className="text-[11px] text-slate-500 font-mono">
              Web: <a href="https://www.dof.gov.my" target="_blank" rel="noopener noreferrer" className="text-cyan-400 hover:underline">dof.gov.my</a>
            </div>
          </div>

          {/* 2. UTM Johor */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200">Universiti Teknologi Malaysia (UTM)</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-950 text-purple-400 border border-purple-800">Skudai</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Fakulti Sains & Fakulti Kejuruteraan Awam (Pusat Kejuruteraan Pantai dan Oseanografi UTM Johor Bahru).
            </p>
            <div className="text-[11px] text-slate-500 font-mono">
              Web: <a href="https://www.utm.my" target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:underline">utm.my</a>
            </div>
          </div>

          {/* 3. UPM */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200">Universiti Putra Malaysia (UPM)</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800">I-AQUAS</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Institut Akuakultur dan Sains Akuatik Antarabangsa (I-AQUAS) UPM (Pakar HAB & plankton marin).
            </p>
            <div className="text-[11px] text-slate-500 font-mono">
              Web: <a href="https://i-aquas.upm.edu.my" target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:underline">i-aquas.upm.edu.my</a>
            </div>
          </div>

          {/* 4. USM CEMACS */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200">Universiti Sains Malaysia (USM)</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-sky-950 text-sky-400 border border-sky-800">CEMACS</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Pusat Pengajian Sains Marin dan Pantai (Centre for Marine and Coastal Studies - CEMACS).
            </p>
            <div className="text-[11px] text-slate-500 font-mono">
              Web: <a href="https://cemacs.usm.my" target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">cemacs.usm.my</a>
            </div>
          </div>

          {/* 5. UMT INOS */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200">Universiti Malaysia Terengganu (UMT)</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-950 text-blue-400 border border-blue-800">INOS</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Institut Oseanografi dan Sekitaran (INOS) UMT (Pangkalan data HAB kebangsaan dan oseanografi fizikal).
            </p>
            <div className="text-[11px] text-slate-500 font-mono">
              Web: <a href="https://inos.umt.edu.my" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">inos.umt.edu.my</a>
            </div>
          </div>

          {/* 6. UMS BMRI (Sabah) */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200">Universiti Malaysia Sabah (UMS)</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-950 text-amber-400 border border-amber-800">BMRI</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Borneo Marine Research Institute (BMRI) & Jabatan Perikanan Sabah (Pusat rujukan Pyrodinium & toksin PSP).
            </p>
            <div className="text-[11px] text-slate-500 font-mono">
              Web: <a href="https://www.ums.edu.my/ipmb" target="_blank" rel="noopener noreferrer" className="text-amber-400 hover:underline">ums.edu.my/ipmb</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
