import React, { useState } from 'react';
import { Lock, ShieldCheck, KeyRound, Delete, LogIn, Database, AlertCircle } from 'lucide-react';
import { useErpi } from '../context/ErpiContext';
import { DEFAULT_DEMO_PIN } from '../data/mockData';

export const LockScreen: React.FC = () => {
  const { isFirebaseReady, user, isDemoMode, loginGoogle, enterDemoMode, unlockApp, db } = useErpi();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const needsGoogleAuth = isFirebaseReady && !user && !isDemoMode;

  const handleDigit = async (digit: string) => {
    if (pin.length >= 6 || busy) return;
    const next = pin + digit;
    setPin(next);
    setError('');
    if (next.length === 6) {
      setBusy(true);
      const ok = await unlockApp(next);
      setBusy(false);
      if (!ok) {
        setError('Mã PIN không chính xác. Vui lòng thử lại.');
        setPin('');
      }
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim() || busy) return;
    setBusy(true);
    const ok = await unlockApp(pin.trim());
    setBusy(false);
    if (!ok) {
      setError('Mã PIN / Mật khẩu không chính xác.');
      setPin('');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl shadow-sm p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-[#0284C7]/10 text-[#0284C7] flex items-center justify-center mb-3">
            {needsGoogleAuth ? <ShieldCheck className="w-7 h-7" /> : <Lock className="w-7 h-7" />}
          </div>
          <h1 className="text-xl font-bold text-[#0F172A] tracking-tight">ERPi — Bảo Mật 2 Lớp</h1>
          <p className="text-sm text-slate-500 mt-1">
            {needsGoogleAuth
              ? 'Lớp 1: Xác thực tài khoản chủ sở hữu qua Google Auth'
              : `Lớp 2: Nhập Mã PIN 6 số để mở khóa số liệu (${db.settings.shopName})`}
          </p>
        </div>

        {needsGoogleAuth ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => loginGoogle().catch(() => {})}
              className="w-full py-3 px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold flex items-center justify-center gap-2 transition"
            >
              <LogIn className="w-5 h-5" />
              Đăng nhập bằng Google
            </button>
            <button
              type="button"
              onClick={enterDemoMode}
              className="w-full py-2.5 px-4 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 font-medium text-sm flex items-center justify-center gap-2 transition"
            >
              <Database className="w-4 h-4" />
              Dùng thử với dữ liệu mẫu (Mock Data)
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* PIN Dots */}
            <div className="flex items-center justify-center gap-3 py-2">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  className={`w-4 h-4 rounded-full border-2 transition-all ${
                    idx < pin.length
                      ? 'bg-[#0284C7] border-[#0284C7] scale-110'
                      : 'bg-slate-100 border-slate-300'
                  }`}
                />
              ))}
            </div>

            {/* Direct password input for desktop keyboard */}
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  setError('');
                }}
                placeholder="Nhập mã PIN 6 số hoặc mật khẩu..."
                autoFocus
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 outline-none text-center tracking-widest font-semibold text-[#0F172A]"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#DC2626] bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Mobile-friendly Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleDigit(digit)}
                  className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-[#E2E8F0] text-lg font-bold text-[#0F172A] transition"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPin('');
                  setError('');
                }}
                className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 border border-[#E2E8F0] text-xs font-semibold text-slate-600 transition"
              >
                Xóa hết
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-[#E2E8F0] text-lg font-bold text-[#0F172A] transition"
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

            <button
              type="submit"
              disabled={busy || pin.length === 0}
              className="w-full py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white font-semibold transition"
            >
              {busy ? 'Đang xác thực...' : 'Mở khóa hệ thống'}
            </button>

            {isDemoMode && (
              <div className="text-center text-xs text-slate-500 bg-sky-50 border border-sky-100 rounded-xl p-2.5">
                Chế độ kiểm thử: Mã PIN mặc định là{' '}
                <span className="font-bold text-[#0284C7] tracking-wider">{DEFAULT_DEMO_PIN}</span>.
                Tự khóa lại sau {db.settings.autoLockMinutes} phút không thao tác.
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
