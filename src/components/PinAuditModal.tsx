import React, { useState } from 'react';
import { ShieldAlert, X, KeyRound, FileText } from 'lucide-react';
import { useErpi } from '../context/ErpiContext';

interface PinAuditModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  children?: React.ReactNode;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}

export const PinAuditModal: React.FC<PinAuditModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Xác nhận & Lưu vết Audit',
  danger = false,
  children,
  onClose,
  onConfirm,
}) => {
  const { verifyPin } = useErpi();
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!reason.trim() || reason.trim().length < 4) {
      setError('Vui lòng nhập lý do cụ thể (ít nhất 4 ký tự) để lưu vào Audit Trail.');
      return;
    }
    if (!pin.trim()) {
      setError('Vui lòng nhập Mã PIN / Mật khẩu xác nhận.');
      return;
    }
    setSubmitting(true);
    try {
      const ok = await verifyPin(pin.trim());
      if (!ok) {
        setError('Mật khẩu / Mã PIN xác nhận không chính xác.');
        setSubmitting(false);
        return;
      }
      await onConfirm(reason.trim());
      setPin('');
      setReason('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                danger ? 'bg-red-50 text-[#DC2626]' : 'bg-sky-50 text-[#0284C7]'
              }`}
            >
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[#0F172A] text-base">{title}</h3>
              <p className="text-xs text-slate-500">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {children}

          <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#0284C7]" />
                Lý do chỉnh sửa / xóa (Bắt buộc ghi Audit Trail)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="VD: Nhập nhầm số lượng thực tế, khách đổi mã vận đơn..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 outline-none text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#0284C7]" />
                Mật khẩu / Mã PIN xác nhận
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Nhập mã PIN 6 số..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 outline-none text-sm tracking-widest font-semibold"
                required
              />
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-[#DC2626] bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition disabled:opacity-50 ${
                danger
                  ? 'bg-[#DC2626] hover:bg-red-700'
                  : 'bg-[#0284C7] hover:bg-[#0369A1]'
              }`}
            >
              {submitting ? 'Đang xử lý...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
