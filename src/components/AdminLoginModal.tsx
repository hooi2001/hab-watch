import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { Language } from '../types/hab';
import {
  validateAdminStep1,
  validateAdminStep2,
  is2FABound,
  getTotpUri,
  getResolvedTotpSecret,
  verifyHardOpenPassword,
} from '../services/adminAuthService';
import {
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Smartphone,
  RefreshCw,
  Copy,
  Check,
  QrCode,
  Shield,
  KeyRound,
} from 'lucide-react';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: () => void;
  lang: Language;
}

export function AdminLoginModal({
  isOpen,
  onClose,
  onLoginSuccess,
  lang,
}: AdminLoginModalProps) {
  const isMalay = lang === 'bm';

  // Step: 1 (Credentials) | 2 (2FA Authenticator) | 3 (Success)
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState<string>('yeuhooi@gmail.com');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [authCode, setAuthCode] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);

  // 2FA Binding State (Permanently bound & QR hidden by default!)
  const isBound = is2FABound();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showManualKey, setShowManualKey] = useState<boolean>(false);
  const [copiedSecret, setCopiedSecret] = useState<boolean>(false);

  // Hard-Open Master Password Challenge State
  const [showHardOpenInput, setShowHardOpenInput] = useState<boolean>(false);
  const [hardOpenPassword, setHardOpenPassword] = useState<string>('');
  const [hardOpenError, setHardOpenError] = useState<string | null>(null);
  const [isHardOpenUnlocked, setIsHardOpenUnlocked] = useState<boolean>(false);

  // Generate QR Code ONLY if explicitly unlocked via master password verification
  useEffect(() => {
    if (isOpen && step === 2 && isHardOpenUnlocked) {
      const uri = getTotpUri('yeuhooi@gmail.com');
      QRCode.toDataURL(uri, {
        width: 240,
        margin: 2,
        color: {
          dark: '#020617',
          light: '#ffffff',
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => console.error('Failed to generate 2FA QR Code:', err));
    } else {
      setQrDataUrl(null);
    }
  }, [isOpen, step, isHardOpenUnlocked]);

  if (!isOpen) return null;

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsVerifying(true);

    try {
      const res = await validateAdminStep1(email, password);
      setIsVerifying(false);
      if (res.success) {
        setStep(2);
      } else {
        setErrorMsg(
          res.error ||
            (isMalay
              ? 'Kelayakan tidak sah. Akses ditolak.'
              : 'Invalid credentials. Access denied.')
        );
      }
    } catch {
      setIsVerifying(false);
      setErrorMsg('Authentication error. Please try again.');
    }
  };

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsVerifying(true);

    try {
      const res = await validateAdminStep2(authCode);
      setIsVerifying(false);
      if (res.success) {
        setIsHardOpenUnlocked(false);
        setStep(3);
        setTimeout(() => {
          onLoginSuccess();
          handleModalClose();
        }, 800);
      } else {
        setErrorMsg(
          res.error ||
            (isMalay
              ? 'Kod pengesahan 2FA tidak sah. Sila semak aplikasi telefon anda.'
              : 'Invalid 2FA authenticator code. Check your phone authenticator app.')
        );
      }
    } catch {
      setIsVerifying(false);
      setErrorMsg('Verification failed. Please retry.');
    }
  };

  const handleCopySecret = () => {
    navigator.clipboard.writeText(getResolvedTotpSecret());
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  };

  const handleVerifyHardOpen = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setHardOpenError(null);
    if (!hardOpenPassword.trim()) {
      setHardOpenError(isMalay ? 'Sila masukkan kata laluan master.' : 'Please enter master password.');
      return;
    }
    const isValid = await verifyHardOpenPassword(hardOpenPassword);
    if (isValid) {
      setIsHardOpenUnlocked(true);
      setShowHardOpenInput(false);
      setHardOpenPassword('');
    } else {
      setHardOpenError(
        isMalay
          ? 'Kata laluan salah. Kod QR kekal dikunci & dilindungi.'
          : 'Incorrect master password. QR code remains locked & hidden.'
      );
    }
  };

  const handleLockAgain = () => {
    setIsHardOpenUnlocked(false);
    setShowHardOpenInput(false);
    setHardOpenPassword('');
    setHardOpenError(null);
    setQrDataUrl(null);
    setShowManualKey(false);
  };

  const handleModalClose = () => {
    handleLockAgain();
    setPassword('');
    setAuthCode('');
    setErrorMsg(null);
    setStep(1);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl relative my-auto">
        {/* Close Button */}
        <button
          onClick={handleModalClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white text-lg p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          &times;
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-4 pb-3 border-b border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center shrink-0">
            {step === 2 ? <Smartphone className="w-5 h-5 text-cyan-400" /> : <Shield className="w-5 h-5 text-amber-400" />}
          </div>
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <span>{isMalay ? 'Log Masuk Pemilik Sistem (2FA)' : 'Owner Authentication (2FA)'}</span>
              <span className="px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 rounded text-[9px] font-mono uppercase font-bold border border-emerald-500/30">
                Encrypted
              </span>
            </h2>
            <p className="text-[11px] text-slate-400">
              {step === 1
                ? isMalay
                  ? 'Akses eksklusif pemilik berdaftar.'
                  : 'Exclusive Owner Access (SHA-256 Verified)'
                : isMalay
                ? 'Aplikasi pengesah telah terikat pada telefon anda.'
                : 'Authenticator bound to your phone(s).'}
            </p>
          </div>
        </div>

        {/* Error Notification */}
        {errorMsg && (
          <div className="mb-4 p-3 bg-rose-950/80 border border-rose-700/80 rounded-xl text-xs text-rose-300 flex items-center gap-2 shadow-sm animate-pulse-subtle">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STEP 1: Admin Credentials Form */}
        {step === 1 && (
          <form onSubmit={handleStep1Submit} className="space-y-4 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-300 font-semibold">
                  {isMalay ? 'Emel Pemilik' : 'Owner Email'}
                </label>
                <span className="text-[10px] text-emerald-400 font-mono font-semibold">
                  Protected
                </span>
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="yeuhooi@gmail.com"
                className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 font-mono"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-300 font-semibold">
                  {isMalay ? 'Kata Laluan Utama' : 'Master Password'}
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-slate-400 hover:text-slate-200 text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{showPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••••••"
                className="w-full bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 font-mono"
                required
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 text-slate-400 hover:text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                {isMalay ? 'Batal' : 'Cancel'}
              </button>

              <button
                type="submit"
                disabled={isVerifying || !password}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isVerifying || !password
                    ? 'bg-indigo-900/50 text-indigo-400 cursor-not-allowed'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30'
                }`}
              >
                {isVerifying ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5" />
                )}
                <span>{isMalay ? 'Seterusnya: Pengesahan 2FA' : 'Next: 2FA Confirmation'}</span>
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: 2FA Authenticator Binding & Confirmation */}
        {step === 2 && (
          <form onSubmit={handleStep2Submit} className="space-y-4 text-xs">
            {/* Condition 1: When Hard-Open UNLOCKED -> Temporarily display QR Code */}
            {isHardOpenUnlocked ? (
              <div className="p-3.5 bg-slate-950 border border-amber-500/70 rounded-xl space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <QrCode className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-bold text-white text-xs">
                          {isMalay ? '📱 Kod QR Dibuka (Hard Open Sah)' : '📱 QR Code Unlocked (Master Authorized)'}
                        </h3>
                        <span className="bg-amber-900/90 text-amber-200 border border-amber-500/80 text-[9.5px] font-mono px-1.5 py-0.2 rounded font-bold">
                          UNLOCKED
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        {isMalay
                          ? 'Buka Google Authenticator atau Apple Passwords untuk imbas. Kunci semula selepas selesai.'
                          : 'Open Google Authenticator or Apple Passwords to scan. Re-lock immediately once finished.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLockAgain}
                    className="px-2.5 py-1 bg-rose-950 hover:bg-rose-900 text-rose-300 border border-rose-700/80 rounded-lg text-[10.5px] font-bold flex items-center gap-1 shrink-0 cursor-pointer shadow-sm"
                    title={isMalay ? 'Kunci dan sembunyikan kod QR serta-merta' : 'Lock and re-hide QR code immediately'}
                  >
                    <Lock className="w-3 h-3 text-rose-400" />
                    <span>{isMalay ? 'Kunci Semula' : 'Re-Lock'}</span>
                  </button>
                </div>

                {/* QR Code Container */}
                <div className="flex flex-col items-center justify-center p-3 bg-white rounded-xl shadow-lg border border-slate-700 w-fit mx-auto">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="2FA TOTP QR Code"
                      className="w-44 h-44 rounded-lg block"
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center text-slate-500">
                      <RefreshCw className="w-6 h-6 animate-spin text-slate-700" />
                    </div>
                  )}
                  <span className="text-[10px] font-mono text-slate-900 font-bold mt-1.5">
                    HAB Watch (2FA Binding)
                  </span>
                </div>

                {/* Manual Secret Key Toggle (Hidden by default) */}
                <div className="text-center">
                  {!showManualKey ? (
                    <button
                      type="button"
                      onClick={() => setShowManualKey(true)}
                      className="text-[10px] text-slate-500 hover:text-cyan-400 underline cursor-pointer"
                    >
                      {isMalay ? 'Masalah kamera? Papar kunci rahsia manual' : 'Cannot scan? Show manual secret key'}
                    </button>
                  ) : (
                    <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800 flex items-center justify-between gap-2 text-left">
                      <div className="truncate">
                        <span className="text-[10px] text-slate-400 block">
                          Manual Base32 Secret Key:
                        </span>
                        <span className="font-mono text-cyan-300 text-[11px] font-bold tracking-wider select-all">
                          {getResolvedTotpSecret()}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopySecret}
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-xs flex items-center gap-1 shrink-0 border border-slate-700 cursor-pointer"
                        title="Copy Secret Key"
                      >
                        {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Condition 2: By DEFAULT -> Permanently Bound, QR Code strictly HIDDEN */
              <div className="p-3.5 bg-emerald-950/40 border border-emerald-800/60 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="font-bold text-emerald-200 text-xs">
                      {isMalay ? 'Telefon Berjaya Diikat (Kod QR Tersembunyi)' : 'Authenticator Bound (QR Code Protected)'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowHardOpenInput(!showHardOpenInput);
                      setHardOpenError(null);
                    }}
                    className="text-[10.5px] text-slate-400 hover:text-amber-400 underline cursor-pointer font-medium flex items-center gap-1"
                    title={isMalay ? 'Buka kunci kod QR dengan kata laluan master' : 'Unlock QR code with master password'}
                  >
                    <Lock className="w-3 h-3 text-slate-400" />
                    <span>{isMalay ? 'Buka Kunci QR?' : 'Hard Open QR?'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {isMalay
                    ? 'Kod QR disembunyikan secara automatik untuk melindungi keselamatan sistem. Sila masukkan kod 6-digit semasa daripada aplikasi telefon anda.'
                    : 'The QR code is securely hidden to safeguard system access. Please enter the current 6-digit code from your phone app.'}
                </p>

                {/* Hard-Open Password Challenge Box (Revealed only when requested) */}
                {showHardOpenInput && (
                  <div className="mt-2.5 pt-2.5 border-t border-emerald-800/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-amber-300 font-bold flex items-center gap-1">
                        <KeyRound className="w-3 h-3 text-amber-400" />
                        {isMalay ? 'Pengesahan Kata Laluan Master (Hard Open):' : 'Master Password Verification (Hard Open):'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowHardOpenInput(false)}
                        className="text-[10px] text-slate-500 hover:text-slate-300"
                      >
                        {isMalay ? 'Batal' : 'Cancel'}
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={hardOpenPassword}
                        onChange={(e) => setHardOpenPassword(e.target.value)}
                        placeholder={isMalay ? 'Kata laluan master...' : 'Master password...'}
                        className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={handleVerifyHardOpen}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-xs cursor-pointer shrink-0 transition-colors"
                      >
                        {isMalay ? 'Buka Kod QR' : 'Unlock QR'}
                      </button>
                    </div>
                    {hardOpenError && (
                      <p className="text-[10.5px] text-rose-400 font-medium">{hardOpenError}</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 6-Digit Authenticator Code Input */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                {isMalay
                  ? 'Masukkan Kod 6-Digit Daripada Aplikasi Telefon Anda'
                  : 'Enter 6-Digit Rolling Code from Phone App'}
              </label>
              <input
                type="text"
                maxLength={6}
                value={authCode}
                onChange={(e) => setAuthCode(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="••••••"
                autoFocus
                className="w-full bg-slate-800 text-cyan-300 border border-slate-700 rounded-lg px-3 py-2.5 text-center text-xl font-mono tracking-widest focus:outline-none focus:border-cyan-500 font-black"
                required
              />
              <span className="text-[10px] text-slate-400 mt-1 block text-center">
                {isMalay
                  ? 'Kod berubah setiap 30 saat dalam aplikasi pengesah anda.'
                  : 'Code refreshes every 30 seconds inside Google/Microsoft Authenticator.'}
              </span>
            </div>

            <div className="pt-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-slate-400 hover:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                &larr; {isMalay ? 'Kembali' : 'Back'}
              </button>

              <button
                type="submit"
                disabled={isVerifying || authCode.length < 6}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isVerifying || authCode.length < 6
                    ? 'bg-cyan-900/50 text-cyan-400 cursor-not-allowed'
                    : 'bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-black shadow-md shadow-cyan-500/20'
                }`}
              >
                {isVerifying ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5" />
                )}
                <span>
                  {!isBound
                    ? isMalay
                      ? 'Ikat Telefon & Buka Kunci'
                      : 'Bind Authenticator & Unlock'
                    : isMalay
                    ? 'Sahkan & Buka Kunci'
                    : 'Verify & Unlock'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: Verification Success */}
        {step === 3 && (
          <div className="py-6 flex flex-col items-center justify-center text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/40 animate-bounce">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-bold text-white">
              {isMalay ? 'Pengesahan Pemilik Berjaya!' : 'Owner Verified Successfully!'}
            </h3>
            <p className="text-xs text-slate-400">
              {isMalay
                ? 'Telefon anda telah diikat. Kod QR telah dipadam secara automatik.'
                : 'Phone bound successfully. QR code automatically destroyed.'}
            </p>
          </div>
        )}

        {/* Proprietary Legal Watermark */}
        <div className="mt-4 pt-3 border-t border-slate-800 text-[10px] text-slate-500 text-center font-mono">
          Sole Owner Protected • All Rights Reserved © 2026
        </div>
      </div>
    </div>
  );
}
