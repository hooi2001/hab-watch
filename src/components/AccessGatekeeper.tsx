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
  Shield,
  Lock,
  Waves,
  CheckCircle2,
  AlertTriangle,
  Send,
  KeyRound,
  Mail,
  User,
  Building,
  Phone,
  Globe,
  ShieldCheck,
  Radar,
  Activity,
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

interface AccessGatekeeperProps {
  onLoginSuccess: (session: CurrentUserSession) => void;
  onAdminBypass: () => void;
  lang: Language;
  onToggleLang: () => void;
}

export const AccessGatekeeper: React.FC<AccessGatekeeperProps> = ({
  onLoginSuccess,
  onAdminBypass,
  lang,
  onToggleLang,
}) => {
  const isMalay = lang === 'bm';
  const [tab, setTab] = useState<'request' | 'login'>('request');

  // Request Form
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [organization, setOrganization] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [purpose, setPurpose] = useState<string>(
    isMalay ? 'Operasi Ternakan Ikan Sangkar / Kerang Pesisir' : 'Fish Cage Aquaculture & Shellfish Farming'
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [requestSubmitted, setRequestSubmitted] = useState<boolean>(false);
  const [submittedPasscode, setSubmittedPasscode] = useState<string | null>(null);

  // Sign In Form
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPasscode, setLoginPasscode] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState<boolean>(false);

  const isDofEmail = isAutoApprovedDomain(email);
  const isDofLoginEmail = isAutoApprovedDomain(loginEmail);

  // Check for returning Google OAuth redirect on page load (e.g. mobile Safari / Chrome)
  useEffect(() => {
    checkGoogleRedirectResult().then((session) => {
      if (session) {
        onLoginSuccess(session);
      }
    });
  }, [onLoginSuccess]);

  const handleGoogleLogin = async () => {
    setIsGoogleLoading(true);
    setErrorMessage(null);
    try {
      const res = await loginWithGoogle();
      setIsGoogleLoading(false);
      if (res.success && res.session) {
        onLoginSuccess(res.session);
      } else if (res.error) {
        setErrorMessage(res.error);
      }
    } catch (err: any) {
      setIsGoogleLoading(false);
      setErrorMessage(
        err?.message ||
          (isMalay ? 'Ralat Google OAuth Provider.' : 'Google OAuth Provider error.')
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
        purpose: purpose || (isDofEmail ? 'Pemantauan Biosekuriti & Amaran HAB' : ''),
      });

      setIsSubmitting(false);
      if (res.success) {
        setRequestSubmitted(true);
        if (res.request?.accessPasscode) {
          setSubmittedPasscode(res.request.accessPasscode);
        }
      } else {
        setErrorMessage(res.message);
      }
    } catch {
      setIsSubmitting(false);
      setErrorMessage(
        isMalay ? 'Ralat semasa menghantar permohonan.' : 'An error occurred while submitting your request.'
      );
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const res = await loginWithApprovedEmail(loginEmail, loginPasscode);
    if (res.success && res.session) {
      onLoginSuccess(res.session);
    } else {
      setErrorMessage(
        res.error ||
          (isMalay
            ? 'Emel belum diluluskan oleh pentadbir atau passcode tidak sah.'
            : 'Email not approved or invalid access passcode.')
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-hidden font-sans selection:bg-cyan-500 selection:text-slate-950">
      {/* Background Ambience & Grid Pattern */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(6,182,212,0.15),rgba(15,23,42,0)_60%)] pointer-events-none" />
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent pointer-events-none" />

      {/* Top Header */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md px-4 sm:px-6 py-3.5 flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-emerald-600 flex items-center justify-center shadow-lg shadow-cyan-950/50 ring-1 ring-cyan-400/30">
            <Waves className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>HAB Watch</span>
              <span className="text-[10px] uppercase font-bold px-1.5 py-0.2 rounded bg-amber-950 text-amber-300 border border-amber-800">
                Gatekeeper
              </span>
            </h1>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              {isMalay
                ? 'Sistem Operasi Amaran Awal Ledakan Alga Berbahaya & Telemetri Satelit Marin'
                : 'Operational Satellite Bio-Optical Radiometry & Marine Early Warning System'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Language Toggle */}
          <button
            onClick={onToggleLang}
            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1 transition-colors"
            title="Tukar Bahasa / Switch Language"
          >
            <Globe className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isMalay ? 'BM' : 'EN'}</span>
          </button>

          {/* Owner / Admin 2FA Login */}
          <button
            onClick={onAdminBypass}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-amber-500/20 to-cyan-500/20 hover:from-amber-500/30 hover:to-cyan-500/30 text-amber-300 border border-amber-500/40 flex items-center gap-1.5 transition-all shadow-sm"
            title="Log masuk Pentadbir Sistem (yeuhooi@gmail.com)"
          >
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>{isMalay ? 'Pentadbir' : 'Admin Login'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 relative z-10">
        <div className="max-w-2xl w-full bg-slate-900/90 border border-slate-800 rounded-3xl shadow-2xl backdrop-blur-xl overflow-hidden animate-fade-in flex flex-col">
          {/* Gatekeeper Hero Banner */}
          <div className="p-6 sm:p-8 bg-gradient-to-b from-cyan-950/40 via-slate-900/80 to-slate-900 border-b border-slate-800 text-center relative">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-cyan-950/80 border border-cyan-500/40 flex items-center justify-center shadow-lg shadow-cyan-950/50 mb-4 ring-4 ring-cyan-500/10">
              <Shield className="w-7 h-7 text-cyan-400" />
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-950/80 text-amber-300 border border-amber-800/80 text-xs font-semibold mb-3">
              <Lock className="w-3 h-3 text-amber-400" />
              <span>{isMalay ? 'Kawalan Keselamatan Akses' : 'Restricted Operational Access'}</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              {isMalay
                ? 'Sistem Telemetri Satelit & Amaran Awal Alga Berbahaya'
                : 'Operational Satellite Telemetry & Marine Algal Bloom Advisory System'}
            </h2>

            <p className="text-xs sm:text-sm text-slate-300 mt-2.5 max-w-lg mx-auto leading-relaxed">
              {isMalay
                ? 'Bagi memelihara integriti data radiometri satelit beresolusi tinggi serta keselamatan biosekuriti operasi akuakultur pesisir, akses platform dihadkan kepada pemegang taruh dan agensi yang disahkan.'
                : 'To safeguard the integrity of high-resolution satellite bio-optical radiometry and coastal aquaculture biosecurity advisories, access is restricted to authorized stakeholders and partner agencies.'}
            </p>

            <div className="mt-3 inline-block px-3 py-1 rounded-lg bg-slate-800/90 border border-slate-700/80 text-[11px] text-slate-300">
              <span>{isMalay ? 'Pentadbir / Pemilik: ' : 'System Administrator: '}</span>
              <span className="font-mono font-semibold text-cyan-300">yeuhooi@gmail.com</span>
            </div>
          </div>

          {/* Tab Selector */}
          <div className="flex border-b border-slate-800 bg-slate-950/60 text-xs font-semibold">
            <button
              onClick={() => {
                setTab('request');
                setErrorMessage(null);
              }}
              className={`flex-1 py-3 px-4 text-center transition-all flex items-center justify-center gap-2 border-b-2 ${
                tab === 'request'
                  ? 'border-cyan-400 text-cyan-400 bg-slate-900 font-bold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isMalay ? '1. Mohon Kebenaran Akses' : '1. Request System Access'}</span>
            </button>

            <button
              onClick={() => {
                setTab('login');
                setErrorMessage(null);
              }}
              className={`flex-1 py-3 px-4 text-center transition-all flex items-center justify-center gap-2 border-b-2 ${
                tab === 'login'
                  ? 'border-cyan-400 text-cyan-400 bg-slate-900 font-bold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{isMalay ? '2. Log Masuk Emel Diluluskan' : '2. Sign In (Approved Stakeholders)'}</span>
            </button>
          </div>

          {/* Form Content */}
          <div className="p-6 sm:p-8">
            {/* 🌟 Official Google OAuth Provider Fast Sign-In (@dof.gov.my) */}
            <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-cyan-950/60 border border-cyan-500/40 shadow-xl">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-base">🏛️</span>
                  <span className="text-xs font-bold text-white tracking-wide">
                    {isMalay ? 'Log Masuk Rasmi Google OAuth (@dof.gov.my)' : 'Official Google OAuth Sign In (@dof.gov.my)'}
                  </span>
                </div>
                <span className="text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-emerald-400" />
                  <span>{isMalay ? 'Auto-Kelulusan Serta-merta' : 'Instant Auto-Approval'}</span>
                </span>
              </div>
              <p className="text-[11.5px] text-slate-300 mb-3.5 leading-relaxed">
                {isMalay
                  ? 'Pegawai dengan akaun Google rasmi (@dof.gov.my) disahkan terus melalui Google OAuth 2.0 Provider dan diberikan akses serta-merta tanpa perlukan semakan pentadbir.'
                  : 'Officers with official @dof.gov.my Google accounts authenticate directly via Google OAuth 2.0 Provider with instant auto-approval.'}
              </p>

              {/* Primary Google OAuth Button */}
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isGoogleLoading}
                className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-black text-sm flex items-center justify-center gap-3 transition-all shadow-lg hover:shadow-xl cursor-pointer disabled:opacity-60"
              >
                <GoogleIcon />
                <span>
                  {isGoogleLoading
                    ? (isMalay ? 'Menghubungkan ke Google OAuth...' : 'Connecting to Google OAuth...')
                    : (isMalay ? 'Log Masuk dengan Google OAuth (@dof.gov.my)' : 'Sign In with Google OAuth (@dof.gov.my)')}
                </span>
              </button>
            </div>

            <div className="relative flex py-2 items-center mb-4">
              <div className="flex-grow border-t border-slate-800"></div>
              <span className="flex-shrink mx-3 text-[10px] uppercase font-mono tracking-wider text-slate-400">
                {isMalay ? 'Atau Borang Emel Manual' : 'Or Manual Email Form'}
              </span>
              <div className="flex-grow border-t border-slate-800"></div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="mb-5 p-3.5 rounded-xl bg-rose-950/80 border border-rose-800 text-rose-200 text-xs flex items-center gap-2.5 shadow-md">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* TAB 1: Request Access Form */}
            {tab === 'request' && (
              <>
                {requestSubmitted ? (
                  <div className="text-center py-6 space-y-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-950/80 border border-emerald-500/50 flex items-center justify-center mx-auto text-emerald-400 shadow-lg">
                      <CheckCircle2 className="w-8 h-8" />
                    </div>

                    <h3 className="text-lg font-bold text-white">
                      {isDofEmail
                        ? isMalay
                          ? 'Akses Rasmi DOF Diluluskan Serta-merta!'
                          : 'Official DOF Access Auto-Approved!'
                        : isMalay
                        ? 'Permohonan Akses Berjaya Dihantar!'
                        : 'Access Request Submitted!'}
                    </h3>

                    <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
                      {isDofEmail
                        ? isMalay
                          ? `Akaun emel rasmi Jabatan Perikanan Malaysia (${email}) telah disahkan dan diluluskan secara automatik tanpa memerlukan kelulusan pentadbir.`
                          : `Your official Department of Fisheries Malaysia email (${email}) has been verified and automatically approved with zero manual admin approval needed.`
                        : isMalay
                        ? `Permohonan anda (${email}) telah direkodkan dan dimajukan kepada pemilik sistem (yeuhooi@gmail.com). Anda akan dimaklumkan sebaik sahaja akaun anda disahkan.`
                        : `Your access application (${email}) has been submitted to the system administrator (yeuhooi@gmail.com). You will be notified once reviewed.`}
                    </p>

                    {submittedPasscode && (
                      <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 inline-block text-left text-xs max-w-sm">
                        <span className="text-slate-400 block mb-1">
                          {isMalay ? 'Kod Passcode Akses Sementara Anda:' : 'Your Temporary Access Passcode:'}
                        </span>
                        <code className="text-cyan-400 font-mono text-base font-bold tracking-wider">
                          {submittedPasscode}
                        </code>
                        <span className="text-[10px] text-slate-400 block mt-1">
                          {isMalay
                            ? 'Simpan passcode ini untuk log masuk setelah akaun anda diluluskan.'
                            : 'Save this passcode to log in once your email is approved.'}
                        </span>
                      </div>
                    )}

                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                      <button
                        onClick={() => {
                          setTab('login');
                          setLoginEmail(email);
                          if (submittedPasscode) setLoginPasscode(submittedPasscode);
                        }}
                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{isMalay ? 'Pergi ke Log Masuk' : 'Proceed to Sign In'}</span>
                      </button>

                      <button
                        onClick={() => {
                          setRequestSubmitted(false);
                          setEmail('');
                          setFullName('');
                          setPhone('');
                        }}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition-colors"
                      >
                        {isMalay ? 'Hantar Permohonan Lain' : 'Submit Another Request'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleRequestSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Full Name */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-cyan-400" />
                          <span>{isMalay ? 'Nama Penuh Pemohon' : 'Full Name'} *</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Tan Ah Seng / Dr. Mohd Hafiz"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 text-xs text-slate-100 placeholder-slate-400 outline-none transition-colors"
                        />
                      </div>

                      {/* Email Address */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-cyan-400" />
                          <span>{isMalay ? 'Emel Rasmi / Pengguna' : 'Email Address'} *</span>
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nama@dof.gov.my"
                          className={`w-full px-3 py-2 rounded-xl bg-slate-950 border text-xs text-slate-100 placeholder-slate-400 outline-none transition-colors ${
                            isDofEmail
                              ? 'border-emerald-500 focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400'
                              : 'border-slate-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500'
                          }`}
                        />
                        {isDofEmail && (
                          <div className="mt-1.5 p-2 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[11px] flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>
                              {isMalay
                                ? 'Domain Rasmi DOF Dikesan: Kelulusan serta-merta tanpa perlu semakan pentadbir!'
                                : 'Official DOF Domain Detected: Instant auto-approval without needing admin review!'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Farm / Organization */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                          <Building className="w-3.5 h-3.5 text-cyan-400" />
                          <span>{isMalay ? 'Nama Sangkar / Agensi / Syarikat' : 'Farm / Agency / Organization'} *</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={organization}
                          onChange={(e) => setOrganization(e.target.value)}
                          placeholder={isDofEmail ? 'Jabatan Perikanan Malaysia (DOF)' : (isMalay ? 'cth. Pengusaha Akuakultur / Agensi Marin' : 'e.g. Coastal Aquaculture Operator / Marine Agency')}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 text-xs text-slate-100 placeholder-slate-400 outline-none transition-colors"
                        />
                      </div>

                      {/* Phone / WhatsApp */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-cyan-400" />
                          <span>{isMalay ? 'No. Telefon / WhatsApp' : 'Phone / WhatsApp'}</span>
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+60 12-345 6789"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 text-xs text-slate-100 placeholder-slate-400 outline-none transition-colors"
                        />
                      </div>
                    </div>

                    {/* Purpose of Access */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                        <Radar className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{isMalay ? 'Tujuan Penggunaan & Sektor Pesisir' : 'Purpose of Access & Areas'} *</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={purpose}
                        onChange={(e) => setPurpose(e.target.value)}
                        placeholder={
                          isMalay
                            ? 'cth. Pemantauan biosekuriti sangkar marikutur & amaran awal kualiti air'
                            : 'e.g. Aquaculture biosecurity monitoring & algal bloom early warning surveillance'
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 text-xs text-slate-100 placeholder-slate-400 outline-none transition-colors"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className={`w-full py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-lg disabled:opacity-50 cursor-pointer ${
                          isDofEmail
                            ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 shadow-emerald-950/40 ring-2 ring-emerald-400/50'
                            : 'bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 shadow-cyan-950/40'
                        }`}
                      >
                        <Send className="w-4 h-4" />
                        <span>
                          {isSubmitting
                            ? isMalay
                              ? 'Menghantar Permohonan...'
                              : 'Submitting Application...'
                            : isDofEmail
                            ? isMalay
                              ? '🏛️ Aktifkan Akses Rasmi DOF Serta-merta (Auto-Lulus)'
                              : '🏛️ Activate Official DOF Access (Instant Auto-Approval)'
                            : isMalay
                            ? 'Hantar Permohonan Akses kepada Pentadbir'
                            : 'Submit Access Request to Owner'}
                        </span>
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-400 text-center">
                      {isDofEmail
                        ? isMalay
                          ? 'Emel domain @dof.gov.my diluluskan secara automatik tanpa memerlukan kelulusan pentadbir.'
                          : 'Emails under @dof.gov.my domain are automatically approved with zero admin review.'
                        : isMalay
                        ? 'Permohonan bukan domain rasmi akan dihantar terus ke peti semakan pentadbir (yeuhooi@gmail.com).'
                        : 'Applications from standard domains are sent to the administrator review queue (yeuhooi@gmail.com).'}
                    </p>
                  </form>
                )}
              </>
            )}

            {/* TAB 2: Sign In Form */}
            {tab === 'login' && (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isMalay ? 'Emel Yang Telah Diluluskan' : 'Approved Email Address'} *</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="nama@dof.gov.my atau nama@example.com"
                    className={`w-full px-3 py-2 rounded-xl bg-slate-950 border text-xs text-slate-100 placeholder-slate-400 outline-none transition-colors ${
                      isDofLoginEmail
                        ? 'border-emerald-500 focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400'
                        : 'border-slate-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500'
                    }`}
                  />
                  {isDofLoginEmail && (
                    <div className="mt-1.5 p-2 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[11px] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>
                        {isMalay
                          ? 'Akaun rasmi @dof.gov.my dikesan! Anda boleh terus log masuk tanpa sekatan atau passcode.'
                          : 'Official @dof.gov.my account detected! You can log in directly without passcode restrictions.'}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                    <span>
                      {isDofLoginEmail
                        ? isMalay
                          ? 'Passcode Akses (Pilihan / Tidak Wajib untuk DOF)'
                          : 'Access Passcode (Optional for DOF)'
                        : isMalay
                        ? 'Passcode Akses (Jika Ada)'
                        : 'Access Passcode (Optional / Assigned)'}
                    </span>
                  </label>
                  <input
                    type="password"
                    value={loginPasscode}
                    onChange={(e) => setLoginPasscode(e.target.value)}
                    placeholder={
                      isDofLoginEmail
                        ? isMalay
                          ? 'Boleh ditinggalkan kosong untuk pegawai @dof.gov.my'
                          : 'Can be left empty for @dof.gov.my officers'
                        : isMalay
                        ? 'Masukkan passcode kelulusan anda'
                        : 'Enter your assigned passcode'
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 text-xs text-slate-100 placeholder-slate-400 outline-none transition-colors font-mono"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    {isDofLoginEmail
                      ? isMalay
                        ? 'Akaun rasmi Jabatan Perikanan Malaysia tidak memerlukan passcode kelulusan manual.'
                        : 'Official Department of Fisheries Malaysia accounts do not require manual approval passcodes.'
                      : isMalay
                      ? 'Pemilik sistem boleh log masuk dengan passcode pentadbir.'
                      : 'The system owner can sign in using their administrator passcode.'}
                  </p>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className={`w-full py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer ${
                      isDofLoginEmail
                        ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 shadow-emerald-950/40 ring-2 ring-emerald-400/50'
                        : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-cyan-950/40'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {isDofLoginEmail
                        ? isMalay
                          ? '🏛️ Buka Papan Pemuka DOF Serta-merta'
                          : '🏛️ Unlock DOF Dashboard Instantly'
                        : isMalay
                        ? 'Sahkan & Buka Papan Pemuka'
                        : 'Verify & Unlock Dashboard'}
                    </span>
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] text-slate-300 flex items-start gap-2">
                  <Activity className="w-3.5 h-3.5 text-cyan-400 mt-0.5 shrink-0" />
                  <span>
                    {isMalay
                      ? 'Belum memohon? Sila beralih ke tab "Mohon Kebenaran Akses" untuk mendaftar emel anda (emel @dof.gov.my diluluskan serta-merta).'
                      : 'Not approved yet? Switch to "Request System Access" tab to apply (@dof.gov.my emails are approved instantly).'}
                  </span>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 px-4 py-3 text-center text-[11px] text-slate-400 relative z-10">
        <p>
          HAB Watch • Operational Satellite Bio-Optical Radiometry & Marine Biosecurity Advisory System
        </p>
        <p className="mt-0.5 text-slate-400">
          Owner: <span className="text-cyan-300 font-mono">yeuhooi@gmail.com</span> • Confidential & Proprietary Operational Infrastructure
        </p>
      </footer>
    </div>
  );
};
