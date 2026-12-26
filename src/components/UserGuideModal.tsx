import React from 'react';
import { Boxes, Wrench, ShoppingCart, ArrowRight, X, FlaskConical, BookOpen } from 'lucide-react';
import { TabId } from '../types/erpi';

interface UserGuideModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateTab: (tab: TabId) => void;
  isDemoMode: boolean;
  onEnterDemo: () => void;
}

export const UserGuideModal: React.FC<UserGuideModalProps> = ({
  open,
  onClose,
  onNavigateTab,
  isDemoMode,
  onEnterDemo,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#0284C7] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">
                Hướng dẫn sử dụng ERPi (Luồng 3 bước)
              </h2>
              <p className="text-xs text-slate-500">
                Quản lý kho đa ngành, định mức vật tư động (BOM) & tính lãi ròng tự động
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Đóng hướng dẫn"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="w-8 h-8 rounded-lg bg-[#0284C7] text-white flex items-center justify-center mb-2.5">
                <Boxes className="w-4 h-4" />
              </div>
              <div className="text-xs font-bold text-[#0284C7] uppercase">Bước 1</div>
              <h3 className="font-bold text-sm text-[#0F172A] mt-0.5">Kho vật tư</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Khai báo danh mục, sản phẩm và nhập kho theo lô. Hệ thống tự quy đổi đơn vị nhập sang đơn vị cơ sở và tính giá vốn thực tế.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onNavigateTab('inventory');
                onClose();
              }}
              className="text-xs font-semibold text-[#0284C7] hover:underline inline-flex items-center gap-1"
            >
              Mở Kho vật tư <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center mb-2.5">
                <Wrench className="w-4 h-4" />
              </div>
              <div className="text-xs font-bold text-amber-600 uppercase">Bước 2 (Tùy chọn)</div>
              <h3 className="font-bold text-sm text-[#0F172A] mt-0.5">Lắp ráp BOM</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Tạo công thức định mức (BOM) từ nhiều vật tư để xuất xưởng thành phẩm, tự động trừ kho nguyên liệu và tạo mã QR bảo hành.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onNavigateTab('assembly');
                onClose();
              }}
              className="text-xs font-semibold text-amber-600 hover:underline inline-flex items-center gap-1"
            >
              Mở Lắp ráp BOM <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="w-8 h-8 rounded-lg bg-[#16A34A] text-white flex items-center justify-center mb-2.5">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <div className="text-xs font-bold text-[#16A34A] uppercase">Bước 3</div>
              <h3 className="font-bold text-sm text-[#0F172A] mt-0.5">Đơn hàng</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Bán trực tiếp vật tư lẻ hoặc thành phẩm. Hệ thống tự động trừ tồn kho, tách phí ship thu hộ và tính chính xác lãi ròng.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onNavigateTab('orders');
                onClose();
              }}
              className="text-xs font-semibold text-[#16A34A] hover:underline inline-flex items-center gap-1"
            >
              Mở Đơn hàng <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
          <span>
            <strong>Mẹo:</strong> Bạn có thể bật Chế độ Demo bất cứ lúc nào để thao tác thử mà không ảnh hưởng dữ liệu thật.
          </span>
          {!isDemoMode && (
            <button
              type="button"
              onClick={() => {
                onEnterDemo();
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold inline-flex items-center gap-1.5"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Thử Dữ liệu mẫu
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
