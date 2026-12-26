import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X, ShieldCheck } from 'lucide-react';
import { FinishedGood } from '../types/erpi';
import { formatDateVN, formatVND } from '../utils/format';

interface WarrantyLabelModalProps {
  item: FinishedGood | null;
  shopName: string;
  shopPhone: string;
  labelSize?: '50x30' | '40x30' | 'A6';
  showHotline?: boolean;
  showWarranty?: boolean;
  onClose: () => void;
}

export const WarrantyLabelModal: React.FC<WarrantyLabelModalProps> = ({
  item,
  shopName,
  shopPhone,
  labelSize = '50x30',
  showHotline = true,
  showWarranty = true,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!item) return;
    QRCode.toDataURL(item.qrPayload || `ERPI:WARRANTY:${item.serialCode}`, {
      width: 240,
      margin: 1,
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [item]);

  if (!item) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-2xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#0284C7]" />
            <h3 className="font-bold text-[#0F172A] text-sm">
              Tem Bảo Hành Nhiệt ({labelSize === 'A6' ? 'A6' : `${labelSize.replace('x', '×')} mm`})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center bg-slate-50">
          {/* Preview khổ tem 75mm x 100mm */}
          <div
            id="thermal-label-print-area"
            className="w-[283px] min-h-[378px] bg-white border-2 border-dashed border-slate-300 rounded-xl p-4 flex flex-col justify-between text-[#0F172A] shadow-xs"
          >
            <div className="border-b-2 border-slate-900 pb-2 text-center">
              <div className="text-xs font-extrabold uppercase tracking-wider">{shopName}</div>
              {showHotline && shopPhone && (
                <div className="text-[11px] font-medium text-slate-600">Hotline/Zalo: {shopPhone}</div>
              )}
            </div>

            <div className="py-2 text-center">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                TEM ĐỊNH DANH & BẢO HÀNH ĐIỆN TỬ
              </div>
              <div className="text-sm font-bold leading-snug mt-1">{item.name}</div>
              <div className="mt-1 inline-block px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-xs font-bold tracking-wider">
                {item.serialCode}
              </div>
            </div>

            <div className="flex flex-col items-center justify-center my-1">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt={item.serialCode} className="w-36 h-36 object-contain" />
              ) : (
                <div className="w-36 h-36 bg-slate-100 rounded flex items-center justify-center text-xs text-slate-400">
                  Đang tạo QR...
                </div>
              )}
              <span className="text-[10px] text-slate-500 mt-1">
                Quét mã QR để tra cứu bảo hành công khai
              </span>
            </div>

            <div className="border-t border-slate-300 pt-2 text-[11px] space-y-0.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Ngày xuất xưởng:</span>
                <span className="font-semibold">{formatDateVN(item.assembledDate)}</span>
              </div>
              {showWarranty && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Thời hạn BH:</span>
                  <span className="font-bold">{item.warrantyMonths} tháng</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Giá niêm yết:</span>
                <span className="font-semibold">{formatVND(item.suggestedPrice)}</span>
              </div>
            </div>
          </div>

          <div className="w-full flex items-center gap-2.5 mt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" />
              In tem ({labelSize === 'A6' ? 'A6' : `${labelSize.replace('x', '×')} mm`})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
