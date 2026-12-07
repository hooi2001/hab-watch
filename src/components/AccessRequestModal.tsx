import React, { useState, useEffect } from 'react';
import { Language } from '../types/hab';
import {
  submitAccessRequest,
  loginWithApprovedEmail,
  loginWithGoogle,
  checkGoogleRedirectResult,
  isAutoApprovedDomain,
  CurrentUserSession,
} from '../services/accessControlService';
import {
  Lock,
  X,
  Send,
  CheckCircle2,
  AlertTriangle,
  Shield,
  KeyRound,
  UserCheck,
  Building,
  Mail,
  User,
  Phone,
  Sparkles,
} from 'lucide-react';

const GoogleIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.65v3.03h3.88c2.27-2.09 3.665-5.17 3.665-9.12z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.03c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.13C3.27 21.39 7.35 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.57H1.25C.45 8.16 0 9.98 0 12s.45 3.84 1.25 5.43l4.03-3.14z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.27 2.61 1.25 6.57l4.03 3.14c.95-2.83 3.6-4.96 6.72-4.96z"
    />
  </svg>
);

interface AccessRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (session: CurrentUserSession) => void;
  lang: Language;
}

export const AccessRequestModal: React.FC<AccessRequestModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  lang,
}) => {
  const isMalay = lang === 'bm';
  const [mode, setMode] = useState<'request' | 'login'>('request');

  // Request Form
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [organization, setOrganization] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [purpose, setPurpose] = useState<string>('Ternakan Ikan / Kerang Pesisir Pantai');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [requestSubmitted, setRequestSubmitted] = useState<boolean>(false);

  // Sign In Form
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPasscode, setLoginPasscode] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState<boolean>(false);

  const isDofEmail = isAutoApprovedDomain(email);
  const isDofLoginEmail = isAutoApprovedDomain(loginEmail);

  if (!isOpen) return null;

  // Check for returning Google OAuth redirect on page load
  useEffect(() => {
    checkGoogleRedirectResult().then((session) => {
      if (session) {
        onLoginSuccess(session);
        onClose();
      }
    });
  }, [onLoginSuccess, onClose]);

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    setErrorMessage(null);
    try {
      const res = await loginWithGoogle();
      setIsGoogleLoading(false);
      if (res.success && res.session) {
        onLoginSuccess(res.session);
        onClose();
      } else if (res.error) {
        setErrorMessage(res.error);
      }
    } catch (err: any) {
      setIsGoogleLoading(false);
      setErrorMessage(
        err?.message || (isMalay ? 'Ralat Google OAuth Provider.' : 'Google OAuth Provider error.')
      );
    }
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = submitAccessRequest({
        fullName,
        email,
        organization: organization || (isDofEmail ? 'Jabatan Perikanan Malaysia (DOF)' : ''),
        phone,
        purpose: purpose || (isDofEmail ? 'Penguatkuasaan Agensi Kerajaan (DOF/JAS/APMM)' : ''),
      });

      setIsSubmitting(false);
      if (res.success) {
        setRequestSubmitted(true);
      } else {
        setErrorMessage(res.message);
      }
    } catch {
      setIsSubmitting(false);
      setErrorMessage(isMalay ? 'Ralat menghantar permohonan.' : 'Failed to submit access request.');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const res = await loginWithApprovedEmail(loginEmail, loginPasscode);
    if (res.success && res.session) {
      onLoginSuccess(res.session);
      onClose();
    } else {
      setErrorMessage(res.error || (isMalay ? 'Akses ditolak atau belum diluluskan.' : 'Access denied or pending approval.'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="p-4 bg-gradient-to-r from-slate-900 via-slate-800 to-cyan-950/70 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                {isMalay ? 'Kawalan Akses Sistem HAB' : 'Restricted System Access'}
              </h2>
              <p className="text-xs text-slate-400">
                {isMalay
                  ? 'Akses terhad kepada penternak, penyelidik & agensi berdaftar.'
                  : 'Restricted to authorized farm operators, researchers & agencies.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Toggle: Request Access vs Sign In */}
        <div className="flex border-b border-slate-800 bg-slate-950/50 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('request');
              setErrorMessage(null);
            }}
            className={`flex-1 py-2.5 text-center transition-colors border-b-2 flex items-center justify-center gap-1.5 ${
              mode === 'request'
                ? 'border-cyan-400 text-cyan-400 bg-slate-900 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isMalay ? 'Mohon Kebenaran Akses' : 'Request Access'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMessage(null);
            }}
            className={`flex-1 py-2.5 text-center transition-colors border-b-2 flex items-center justify-center gap-1.5 ${
              mode === 'login'
                ? 'border-cyan-400 text-cyan-400 bg-slate-900 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{isMalay ? 'Log Masuk Emel Sah' : 'Sign In with Approved Email'}</span>
          </button>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="bg-rose-950/80 border-b border-rose-800 p-3 text-rose-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Body Form */}
        <div className="p-5 text-xs overflow-y-auto max-h-[75vh]">
          {/* Official Google OAuth Fast Sign-In */}
          <div className="mb-4 p-3.5 rounded-xl bg-gradient-to-r from-slate-950 via-slate-900 to-cyan-950/60 border border-cyan-500/40 shadow-lg">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-sm">🏛️</span>
                <span className="text-xs font-bold text-white">
                  {isMalay ? 'Log Masuk Rasmi Google OAuth (@dof.gov.my)' : 'Official Google OAuth Sign In (@dof.gov.my)'}
                </span>
              </div>
              <span className="text-[9.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-emerald-400" />
                <span>{isMalay ? 'Auto-Lulus' : 'Auto-Approved'}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mb-3 leading-relaxed">
              {isMalay
                ? 'Akaun rasmi Google (@dof.gov.my) disahkan secara langsung melalui Google OAuth Provider dengan auto-kelulusan serta-merta.'
                : 'Official @dof.gov.my Google accounts authenticate directly via Google OAuth Provider with instant auto-approval.'}
            </p>

            {/* Primary Google OAuth Button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isGoogleLoading}
              className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-black text-xs flex items-center justify-center gap-2.5 transition-all shadow-md hover:shadow-lg cursor-pointer disabled:opacity-60"
            >
              <GoogleIcon />
              <span>
                {isGoogleLoading
                  ? (isMalay ? 'Menyambung ke Google OAuth...' : 'Connecting to Google OAuth...')
                  : (isMalay ? 'Log Masuk dengan Google OAuth Provider' : 'Sign In with Google OAuth Provider')}
              </span>
            </button>
          </div>

          <div className="relative flex py-1.5 items-center mb-3">
            <div className="flex-grow border-t border-slate-800"></div>
            <span className="flex-shrink mx-2 text-[9.5px] uppercase font-mono tracking-wider text-slate-400">
              {isMalay ? 'Atau Borang Emel' : 'Or Via Email'}
            </span>
            <div className="flex-grow border-t border-slate-800"></div>
          </div>

          {mode === 'request' ? (
            requestSubmitted ? (
              <div className="text-center py-6 space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/40">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-bold text-white">
                  {isDofEmail
                    ? isMalay
                      ? 'Akses Rasmi DOF Diluluskan Serta-merta!'
                      : 'Official DOF Access Auto-Approved!'
                    : isMalay
                    ? 'Permohonan Berjaya Dihantar!'
                    : 'Access Request Submitted!'}
                </h3>
                <p className="text-slate-300 leading-relaxed text-[11.5px]">
                  {isDofEmail
                    ? isMalay
                      ? `Emel rasmi ${email} telah diluluskan secara automatik tanpa memerlukan kelulusan pentadbir. Anda boleh terus log masuk.`
                      : `Official email ${email} has been automatically approved with zero manual admin review. You can log in immediately.`
                    : isMalay
                    ? 'Permohonan anda telah dihantar kepada pemilik sistem (yeuhooi@gmail.com). Anda akan menerima kelulusan dan kod akses setelah disahkan.'
                    : 'Your request has been routed to the system owner (yeuhooi@gmail.com). You will receive an approval notification once verified.'}
                </p>
                <div className="pt-3">
                  <button
                    onClick={onClose}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-bold"
                  >
                    {isMalay ? 'Tutup & Teruskan' : 'Close & Continue'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRequestSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isMalay ? 'Nama Penuh Anda:' : 'Your Full Name:'}</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Tan Ah Hock / Dr. Noraini"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white placeholder-slate-500 focus:ring-1 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isMalay ? 'Alamat Emel (Untuk Kelulusan):' : 'Email Address (For Whitelist):'}</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@dof.gov.my"
                    className={`w-full bg-slate-950 border rounded-lg p-2 text-white placeholder-slate-500 font-mono ${
                      isDofEmail ? 'border-emerald-500 focus:ring-1 focus:ring-emerald-400' : 'border-slate-700 focus:ring-1 focus:ring-cyan-500'
                    }`}
                  />
                  {isDofEmail && (
                    <div className="mt-1 p-1.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[10.5px] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{isMalay ? 'Domain rasmi DOF: Auto-diluluskan tanpa semakan pentadbir!' : 'Official DOF domain: Auto-approved without admin review!'}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isMalay ? 'Nama Sangkar / Agensi / Syarikat:' : 'Fish Farm / Agency / Organization:'}</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder={isDofEmail ? 'Jabatan Perikanan Malaysia (DOF)' : 'e.g. Sangkar Ikan Kukup Laut No. 4 / DOF Johor'}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white placeholder-slate-500 focus:ring-1 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isMalay ? 'No. Telefon / WhatsApp (Pilihan):' : 'Phone / WhatsApp (Optional):'}</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+6012-3456789"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white placeholder-slate-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    {isMalay ? 'Tujuan Akses:' : 'Purpose of Access:'}
                  </label>
                  <select
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 text-white rounded-lg p-2"
                  >
                    <option value="Penguatkuasaan Agensi Kerajaan (DOF/JAS/APMM)">
                      {isMalay ? 'Penguatkuasaan Agensi Kerajaan (DOF/JAS/APMM)' : 'Government / Fisheries Regulatory'}
                    </option>
                    <option value="Ternakan Ikan Sangkar (Pemantauan Kematian Ikan)">
                      {isMalay ? 'Ternakan Ikan Sangkar (Pemantauan Kematian Ikan)' : 'Fish Cage Aquaculture (Fish Kill Prevention)'}
                    </option>
                    <option value="Ternakan Kupang & Kerang (Pemantauan Toksin PSP)">
                      {isMalay ? 'Ternakan Kupang & Kerang (Pemantauan Toksin PSP)' : 'Mussel/Cockle Farming (Biotoxin PSP Tracking)'}
                    </option>
                    <option value="Penyelidikan Marin & Ekologi Universiti">
                      {isMalay ? 'Penyelidikan Marin & Ekologi Universiti' : 'Marine & Ecological Research'}
                    </option>
                  </select>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`w-full py-2.5 font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                      isDofEmail
                        ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 text-slate-950 ring-2 ring-emerald-400/50'
                        : 'bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 text-slate-950'
                    }`}
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {isDofEmail
                        ? (isMalay ? '🏛️ Aktifkan Akses Rasmi DOF Serta-merta' : '🏛️ Activate Official DOF Access (Auto-Approved)')
                        : (isMalay ? 'Hantar Permohonan kepada Pemilik' : 'Submit Access Request to Owner')}
                    </span>
                  </button>
                </div>
              </form>
            )
          ) : (
            /* Sign In Tab */
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 leading-relaxed text-[11px]">
                {isMalay
                  ? 'Masukkan emel yang telah diluluskan atau emel rasmi @dof.gov.my untuk membuka sesi papan pemuka.'
                  : 'Enter your approved email or official @dof.gov.my email to unlock the dashboard session.'}
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{isMalay ? 'Emel yang Diluluskan:' : 'Approved Email Address:'}</span>
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="nama@dof.gov.my"
                  className={`w-full bg-slate-950 border rounded-lg p-2 text-white font-mono placeholder-slate-500 ${
                    isDofLoginEmail ? 'border-emerald-500 focus:ring-1 focus:ring-emerald-400' : 'border-slate-700'
                  }`}
                />
                {isDofLoginEmail && (
                  <div className="mt-1 p-1.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[10.5px] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{isMalay ? 'Emel rasmi @dof.gov.my dikesan: Passcode tidak wajib.' : 'Official @dof.gov.my email: Passcode optional.'}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{isMalay ? 'Kod Pas / Kata Laluan Akses:' : 'Access Passcode:'}</span>
                </label>
                <input
                  type="password"
                  value={loginPasscode}
                  onChange={(e) => setLoginPasscode(e.target.value)}
                  placeholder={
                    isDofLoginEmail
                      ? (isMalay ? 'Boleh ditinggalkan kosong untuk DOF' : 'Can be empty for DOF')
                      : 'e.g. 6-digit code'
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white font-mono placeholder-slate-500"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className={`w-full py-2.5 font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    isDofLoginEmail
                      ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 text-slate-950 ring-2 ring-emerald-400/50'
                      : 'bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 text-slate-950'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  <span>
                    {isDofLoginEmail
                      ? (isMalay ? '🏛️ Buka Akses Rasmi DOF Serta-merta' : '🏛️ Unlock Official DOF Access Instantly')
                      : (isMalay ? 'Buka Kunci Akses Berdaftar' : 'Verify & Unlock Access')}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
