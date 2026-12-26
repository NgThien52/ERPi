import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Delete,
  LogIn,
  Database,
  AlertCircle,
  Fingerprint,
  Eye,
  EyeOff,
  Mail,
  LogOut,
} from 'lucide-react';
import { useErpi } from '../context/ErpiContext';
import { DEFAULT_PIN_4 } from '../security/lockLayer2';

export const LockScreen: React.FC = () => {
  const {
    isFirebaseReady,
    user,
    isDemoMode,
    securityConfig,
    loginGoogle,
    loginWithEmail,
    registerWithEmail,
    logoutGoogle,
    enterDemoMode,
    unlockApp,
    unlockWithBiometric,
    db,
  } = useErpi();

  // Layer 1 Email/Password state
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Layer 2 Passcode state
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [error, setError] = useState('');
  const [shakeError, setShakeError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const needsGoogleAuth = isFirebaseReady && !user && !isDemoMode;
  const mode = securityConfig.passcodeMode || 'PIN_4';
  const lockoutRemainingSec =
    securityConfig.lockoutUntil && securityConfig.lockoutUntil > nowMs
      ? Math.ceil((securityConfig.lockoutUntil - nowMs) / 1000)
      : 0;

  useEffect(() => {
    if (!securityConfig.lockoutUntil || securityConfig.lockoutUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [securityConfig.lockoutUntil]);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password || authBusy) return;
    setAuthBusy(true);
    setAuthError('');
    try {
      if (authMode === 'login') {
        await loginWithEmail(email, password);
      } else {
        await registerWithEmail(email, password);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Xác thực tài khoản thất bại.');
    } finally {
      setAuthBusy(false);
    }
  };

  const attemptUnlock = async (value: string) => {
    if (busy || lockoutRemainingSec > 0) return;
    setBusy(true);
    const ok = await unlockApp(value);
    setBusy(false);
    if (!ok) {
      setError('Mật mã không chính xác. Vui lòng thử lại.');
      setPasscode('');
      setShakeError(true);
      window.setTimeout(() => setShakeError(false), 320);
      setNowMs(Date.now());
    }
  };

  const handleDigit = (digit: string) => {
    if (busy || lockoutRemainingSec > 0) return;
    const maxLen = mode === 'PIN_4' ? 4 : mode === 'DECOY_4_TO_9' ? 9 : 32;
    if (passcode.length >= maxLen) return;

    const next = passcode + digit;
    setPasscode(next);
    setError('');
  };

  const handleBackspace = () => {
    setPasscode((prev) => prev.slice(0, -1));
    setError('');
  };

  const isSubmitReady = passcode.length >= 4;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSubmitReady || busy || lockoutRemainingSec > 0) return;
    await attemptUnlock(passcode);
  };

  const handleBiometricUnlock = async () => {
    if (bioBusy || lockoutRemainingSec > 0) return;
    setBioBusy(true);
    setError('');
    const res = await unlockWithBiometric();
    setBioBusy(false);
    if (!res.ok) {
      setError(res.error || 'Không thể mở khóa bằng vân tay.');
    }
  };

  // Decoy mode always shows exactly 4 indicator dots; digits 5..9 keep 4 dots filled
  const visibleDotCount = Math.min(4, passcode.length);
  const isDecoyOverflow = mode === 'DECOY_4_TO_9' && passcode.length > 4;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 safe-top safe-bottom">
      <div className={`w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl shadow-sm p-6 sm:p-8 erpi-modal-panel ${shakeError ? 'erpi-shake-error' : ''}`}>
        <div className="flex flex-col items-center text-center mb-6">
          <img
            src="./logo.png"
            alt="ERPi Logo"
            className="w-20 h-20 rounded-2xl object-contain bg-white border border-[#E2E8F0] shadow-xs p-1.5 mb-3"
          />
          <h1 className="text-xl font-bold text-[#0F172A] tracking-tight">ERPi — Bảo Mật 2 Lớp</h1>
          <p className="text-sm text-slate-500 mt-1">
            {needsGoogleAuth
              ? 'Lớp 1: Đăng nhập để đồng bộ dữ liệu đa thiết bị'
              : mode === 'ALPHANUMERIC'
                ? `Lớp 2: Nhập mật khẩu mở khóa hệ thống (${db.settings.shopName})`
                : 'Lớp 2: Nhập mã PIN 4 số để mở khóa hệ thống'}
          </p>
        </div>

        {needsGoogleAuth ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => loginGoogle().catch(() => {})}
              className="w-full py-3 px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold flex items-center justify-center gap-2 transition"
            >
              <LogIn className="w-5 h-5" />
              Tiếp tục với Google
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[11px] font-semibold text-slate-400 uppercase">
                hoặc dùng Email & Mật khẩu
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-3">
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email tài khoản..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#0284C7] outline-none text-sm"
                  required
                />
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mật khẩu (tối thiểu 6 ký tự)..."
                  minLength={6}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#0284C7] outline-none text-sm"
                  required
                />
              </div>

              {authError && (
                <div className="flex items-center gap-2 text-xs font-medium text-[#DC2626] bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold text-sm transition"
              >
                {authBusy
                  ? 'Đang xác thực...'
                  : authMode === 'login'
                    ? 'Đăng nhập bằng Email'
                    : 'Tạo tài khoản mới'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setAuthMode((m) => (m === 'login' ? 'register' : 'login'));
                  setAuthError('');
                }}
                className="w-full text-xs text-[#0284C7] font-semibold hover:underline"
              >
                {authMode === 'login'
                  ? 'Chưa có tài khoản? Tạo tài khoản bằng Email'
                  : 'Đã có tài khoản? Quay lại Đăng nhập'}
              </button>
            </form>

            <button
              type="button"
              onClick={enterDemoMode}
              className="w-full py-2.5 px-4 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 font-medium text-sm flex items-center justify-center gap-2 transition"
            >
              <Database className="w-4 h-4" />
              Trải nghiệm với Dữ liệu mẫu (Demo)
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Fixed 4 PIN Dots for PIN_4 and DECOY_4_TO_9 */}
            {mode !== 'ALPHANUMERIC' && (
              <div className="flex items-center justify-center gap-3.5 py-2">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full border-2 transition-all ${
                      idx < visibleDotCount
                        ? 'bg-[#0284C7] border-[#0284C7] scale-110'
                        : 'bg-slate-100 border-slate-300'
                    } ${idx === 3 && isDecoyOverflow ? 'ring-2 ring-[#0284C7]/30' : ''}`}
                  />
                ))}
              </div>
            )}

            {/* Direct input */}
            {mode === 'ALPHANUMERIC' ? (
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPasscode ? 'text' : 'password'}
                  value={passcode}
                  onChange={(e) => {
                    if (e.target.value.length <= 32) {
                      setPasscode(e.target.value);
                      setError('');
                    }
                  }}
                  placeholder="Nhập mật khẩu (chữ, số, ký hiệu)..."
                  autoFocus
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 outline-none font-semibold text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Hiện/ẩn mật khẩu"
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            ) : (
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  value={passcode}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/\D/g, '');
                    const maxLen = mode === 'PIN_4' ? 4 : 9;
                    const trimmed = digitsOnly.slice(0, maxLen);
                    setPasscode(trimmed);
                    setError('');
                  }}
                  placeholder="Nhập mã PIN..."
                  autoFocus
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 outline-none text-center tracking-widest font-semibold text-[#0F172A]"
                />
              </div>
            )}

            {(error || lockoutRemainingSec > 0) && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#DC2626] bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  {lockoutRemainingSec > 0
                    ? `Nhập sai quá 5 lần. Vui lòng thử lại sau ${lockoutRemainingSec} giây.`
                    : error}
                </span>
              </div>
            )}

            {/* Numeric Keypad for PIN_4 and DECOY_4_TO_9 */}
            {mode !== 'ALPHANUMERIC' && (
              <div className="grid grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={lockoutRemainingSec > 0}
                    onClick={() => handleDigit(digit)}
                    className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-[#E2E8F0] text-lg font-bold text-[#0F172A] disabled:opacity-50 transition"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setPasscode('');
                    setError('');
                  }}
                  className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 border border-[#E2E8F0] text-xs font-semibold text-slate-600 transition"
                >
                  Xóa hết
                </button>
                <button
                  type="button"
                  disabled={lockoutRemainingSec > 0}
                  onClick={() => handleDigit('0')}
                  className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-[#E2E8F0] text-lg font-bold text-[#0F172A] disabled:opacity-50 transition"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handleBackspace}
                  className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-slate-700 transition"
                  aria-label="Xóa 1 số"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !isSubmitReady || lockoutRemainingSec > 0}
              className={`w-full py-3 rounded-xl font-semibold transition ${
                isSubmitReady && !busy && lockoutRemainingSec === 0
                  ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-[#F8FAFC] shadow-sm'
                  : 'bg-[#7FB5D5] text-[#F8FAFC] opacity-65 cursor-not-allowed'
              }`}
            >
              {busy ? 'Đang xác thực...' : 'Mở khóa hệ thống'}
            </button>

            {securityConfig.biometricEnabled && (
              <button
                type="button"
                disabled={bioBusy || lockoutRemainingSec > 0}
                onClick={handleBiometricUnlock}
                className="w-full py-2.5 px-4 rounded-xl border border-[#0284C7]/30 bg-sky-50 hover:bg-sky-100 text-[#0284C7] font-semibold text-sm flex items-center justify-center gap-2 transition"
              >
                <Fingerprint className="w-5 h-5" />
                {bioBusy ? 'Đang quét vân tay...' : 'Mở khóa bằng vân tay'}
              </button>
            )}

            {securityConfig.isDefaultPin && (
              <div className="text-center text-xs text-slate-500 bg-sky-50 border border-sky-100 rounded-xl p-2.5">
                Mã PIN mặc định ban đầu là{' '}
                <span className="font-bold text-[#0284C7] tracking-wider">{DEFAULT_PIN_4}</span>.
                {securityConfig.autoLockMinutes > 0
                  ? ` Tự khóa lại sau ${securityConfig.autoLockMinutes} phút không thao tác.`
                  : ''}
              </div>
            )}

            {user && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span className="truncate max-w-[200px]">{user.email}</span>
                <button
                  type="button"
                  onClick={() => logoutGoogle()}
                  className="text-slate-600 hover:text-[#DC2626] font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đổi tài khoản / Đăng xuất Lớp 1
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
