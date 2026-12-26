import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  Search,
  Wrench,
  Wallet,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  X,
} from 'lucide-react';
import { useErpi } from '../context/ErpiContext';
import { DebtLedgerRecord, SalesOrder } from '../types/erpi';
import { formatDateVN, formatVND } from '../utils/format';

const LEDGER_CATEGORIES = [
  'Dụng cụ & Thiết bị',
  'Vật tư đóng gói',
  'Phí sàn & Quảng cáo',
  'Vận chuyển ngoài đơn',
  'Chi phí khác',
  'Thu ngoài đơn',
];

export const WarrantyFinanceTab: React.FC = () => {
  const {
    db,
    addWarrantyClaim,
    updateWarrantyClaimStatus,
    addOperatingLedgerEntry,
    deleteOperatingLedgerEntry,
    recordDebtPayment,
    showToast,
  } = useErpi();

  // --- SECTION 1: WARRANTY LOOKUP & RMA ---
  const [warrantyQuery, setWarrantyQuery] = useState('');
  const [rmaOrder, setRmaOrder] = useState<SalesOrder | null>(null);
  const [rmaProduct, setRmaProduct] = useState('');
  const [rmaDate, setRmaDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rmaIssue, setRmaIssue] = useState('');
  const [rmaResolution, setRmaResolution] = useState('');
  const [rmaCost, setRmaCost] = useState('0');

  // --- SECTION 2: OPERATING LEDGER ---
  const [ledgerType, setLedgerType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [ledgerCategory, setLedgerCategory] = useState('Dụng cụ & Thiết bị');
  const [ledgerAmount, setLedgerAmount] = useState('');
  const [ledgerDate, setLedgerDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [ledgerDesc, setLedgerDesc] = useState('');

  // --- SECTION 3: DEBT LEDGER ---
  const [payDebtTarget, setPayDebtTarget] = useState<DebtLedgerRecord | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payNoteInput, setPayNoteInput] = useState('');

  const eligibleOrders = useMemo(() => {
    const q = warrantyQuery.trim().toLowerCase();
    const list = db.orders.filter(
      (o) => !o.deleted && o.status !== 'cancelled' && o.deliveryStatus !== 'RETURNED'
    );
    if (!q) return list.slice(0, 12);
    return list.filter(
      (o) =>
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q)
    );
  }, [db.orders, warrantyQuery]);

  const claims = db.warrantyClaims || [];
  const ledgerEntries = (db.operatingLedger || []).filter((e) => !e.deleted);

  const totalExpense = useMemo(
    () => ledgerEntries.filter((e) => e.type === 'EXPENSE').reduce((s, e) => s + e.amount, 0),
    [ledgerEntries]
  );
  const totalIncome = useMemo(
    () => ledgerEntries.filter((e) => e.type === 'INCOME').reduce((s, e) => s + e.amount, 0),
    [ledgerEntries]
  );

  const debts = db.debtLedger || [];
  const totalReceivable = useMemo(
    () => debts.filter((d) => d.direction === 'RECEIVABLE').reduce((s, d) => s + d.remainingDebt, 0),
    [debts]
  );
  const totalPayable = useMemo(
    () => debts.filter((d) => d.direction === 'PAYABLE').reduce((s, d) => s + d.remainingDebt, 0),
    [debts]
  );

  const computeWarrantyBadge = (order: SalesOrder) => {
    const months = order.warrantyMonths ?? 0;
    if (months <= 0 && !order.warrantyExpiry) {
      return { label: 'Không bảo hành', active: false, expiryText: '—' };
    }
    let expiryMs: number;
    if (order.warrantyExpiry) {
      expiryMs = Date.parse(order.warrantyExpiry);
    } else {
      const d = new Date(order.orderDate);
      d.setMonth(d.getMonth() + months);
      expiryMs = d.getTime();
    }
    const diffDays = Math.ceil((expiryMs - Date.now()) / (24 * 60 * 60 * 1000));
    const expiryText = formatDateVN(new Date(expiryMs).toISOString());
    if (diffDays >= 0) {
      return {
        label: `Còn bảo hành (còn ${diffDays} ngày)`,
        active: true,
        expiryText,
      };
    }
    return { label: 'Đã hết hạn', active: false, expiryText };
  };

  const handleAddLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(ledgerAmount);
    if (!amount || amount <= 0) {
      showToast('Vui lòng nhập số tiền hợp lệ (> 0).', 'error');
      return;
    }
    await addOperatingLedgerEntry({
      date: ledgerDate,
      type: ledgerType,
      category: ledgerCategory,
      description: ledgerDesc.trim() || ledgerCategory,
      amount,
    });
    setLedgerAmount('');
    setLedgerDesc('');
  };

  return (
    <div className="space-y-5">
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
      {/* PHÂN KHU 1: TRA CỨU BẢO HÀNH & TIẾP NHẬN SỬA CHỮA (RMA) */}
      <div className="space-y-4">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="font-bold text-[#0F172A] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#1D4ED8]" />
              Tra cứu Bảo hành &amp; Tiếp nhận Sửa chữa (RMA)
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              {claims.length} phiếu RMA
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={warrantyQuery}
              onChange={(e) => setWarrantyQuery(e.target.value)}
              placeholder="Nhập SĐT khách hàng, Tên khách hoặc Mã đơn (VD: 0912..., DH-...)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
            />
          </div>

          <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
            {eligibleOrders.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                Không tìm thấy đơn hàng phù hợp để tra cứu bảo hành.
              </p>
            ) : (
              eligibleOrders.map((o) => {
                const wb = computeWarrantyBadge(o);
                return (
                  <div key={o.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#0284C7]">{o.orderCode}</span>
                        <span className="font-bold text-[#0F172A]">{o.customerName}</span>
                        {o.customerPhone && (
                          <span className="text-slate-500">({o.customerPhone})</span>
                        )}
                      </div>
                      <div className="text-slate-600 truncate">
                        {o.items.map((it) => `${it.qty}x ${it.name}`).join(', ')}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span>Mua: {formatDateVN(o.orderDate)}</span>
                        <span>• BH {o.warrantyMonths || 0} tháng</span>
                        <span>• Hết hạn: {wb.expiryText}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            wb.active
                              ? 'bg-emerald-50 text-[#16A34A]'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {wb.label}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRmaOrder(o);
                        setRmaProduct(o.items.map((i) => i.name).join(', '));
                        setRmaDate(new Date().toISOString().slice(0, 10));
                        setRmaIssue('');
                        setRmaResolution('');
                        setRmaCost('0');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0284C7] font-semibold shrink-0 inline-flex items-center gap-1"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      Tiếp nhận bảo hành
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Lịch sử tiếp nhận RMA */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
          <h3 className="font-bold text-[#0F172A] text-sm">
            Lịch sử Bảo hành &amp; Sửa chữa ({claims.length})
          </h3>
          {claims.length === 0 ? (
            <p className="text-xs text-slate-400">Chưa có phiếu tiếp nhận bảo hành nào.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
              {claims.map((c) => (
                <div key={c.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#0284C7]">{c.orderCode}</span>
                      <span className="font-bold text-[#0F172A]">{c.customerName}</span>
                      <span className="text-slate-400">{c.receivedDate}</span>
                    </div>
                    <div className="text-slate-700 font-medium">{c.productName}</div>
                    <div className="text-[11px] text-slate-500">
                      Lỗi: {c.issueDescription}
                      {c.resolutionAction ? ` → Xử lý: ${c.resolutionAction}` : ''}
                      {c.repairCost > 0 ? ` • Chi phí LK: ${formatVND(c.repairCost)}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void updateWarrantyClaimStatus(
                        c.id,
                        c.status === 'COMPLETED' ? 'PROCESSING' : 'COMPLETED'
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 shrink-0 ${
                      c.status === 'COMPLETED'
                        ? 'bg-emerald-50 text-[#16A34A]'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {c.status === 'COMPLETED' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã trả khách
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        Đang xử lý
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* PHÂN KHU 2: SỔ THU CHI VẬN HÀNH NGOÀI ĐƠN HÀNG */}
      <div className="space-y-4">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="font-bold text-[#0F172A] flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#1D4ED8]" />
              Sổ Thu Chi Vận Hành Ngoài Đơn Hàng
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-red-100 bg-red-50/60 p-3">
              <div className="text-[11px] font-semibold text-slate-500">Tổng chi vận hành</div>
              <div className="text-lg font-extrabold text-[#DC2626] mt-0.5">
                {formatVND(totalExpense)}
              </div>
            </div>
            <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3">
              <div className="text-[11px] font-semibold text-slate-500">Tổng thu ngoài đơn</div>
              <div className="text-lg font-extrabold text-[#1D4ED8] mt-0.5">
                {formatVND(totalIncome)}
              </div>
            </div>
          </div>

          <form onSubmit={handleAddLedger} className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Loại phiếu</label>
                <select
                  value={ledgerType}
                  onChange={(e) => setLedgerType(e.target.value as 'EXPENSE' | 'INCOME')}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold bg-white"
                >
                  <option value="EXPENSE">Khoản chi vận hành</option>
                  <option value="INCOME">Khoản thu ngoài đơn</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Danh mục</label>
                <select
                  value={ledgerCategory}
                  onChange={(e) => setLedgerCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold bg-white"
                >
                  {LEDGER_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số tiền (VNĐ)
                </label>
                <input
                  type="number"
                  min={1}
                  value={ledgerAmount}
                  onChange={(e) => setLedgerAmount(e.target.value)}
                  placeholder="VD: 150000"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngày phát sinh
                </label>
                <input
                  type="date"
                  value={ledgerDate}
                  onChange={(e) => setLedgerDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                value={ledgerDesc}
                onChange={(e) => setLedgerDesc(e.target.value)}
                placeholder="VD: Mua mũi hàn, băng keo đóng gói, chạy quảng cáo..."
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Ghi nhận phiếu {ledgerType === 'EXPENSE' ? 'chi vận hành' : 'thu ngoài đơn'}
            </button>
          </form>
        </div>

        {/* Danh sách các phiếu thu chi */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
          <h3 className="font-bold text-[#0F172A] text-sm">
            Danh sách Phiếu Thu Chi ({ledgerEntries.length})
          </h3>
          {ledgerEntries.length === 0 ? (
            <p className="text-xs text-slate-400">Chưa có phiếu thu chi nào được ghi nhận.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
              {ledgerEntries.map((entry) => (
                <div key={entry.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          entry.type === 'INCOME'
                            ? 'bg-sky-50 text-[#1D4ED8]'
                            : 'bg-red-50 text-[#DC2626]'
                        }`}
                      >
                        {entry.type === 'INCOME' ? 'THU' : 'CHI'}
                      </span>
                      <span className="font-bold text-[#0F172A]">{entry.category}</span>
                      <span className="text-slate-400">{entry.date}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {entry.description}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-bold ${
                        entry.type === 'INCOME' ? 'text-[#1D4ED8]' : 'text-[#DC2626]'
                      }`}
                    >
                      {entry.type === 'INCOME' ? '+' : '−'}
                      {formatVND(entry.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void deleteOperatingLedgerEntry(entry.id)}
                      className="p-1 text-slate-400 hover:text-[#DC2626]"
                      title="Xóa phiếu"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal tiếp nhận RMA */}
      {rmaOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="font-bold text-[#0F172A] text-sm">
                Tiếp nhận Bảo hành — {rmaOrder.orderCode}
              </h3>
              <button
                type="button"
                onClick={() => setRmaOrder(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await addWarrantyClaim({
                  orderId: rmaOrder.id,
                  orderCode: rmaOrder.orderCode,
                  customerName: rmaOrder.customerName,
                  customerPhone: rmaOrder.customerPhone,
                  productName: rmaProduct.trim() || 'Sản phẩm',
                  receivedDate: rmaDate,
                  issueDescription: rmaIssue.trim() || 'Kiểm tra bảo hành',
                  resolutionAction: rmaResolution.trim() || 'Đang kiểm tra',
                  repairCost: Math.max(0, Number(rmaCost) || 0),
                  status: 'PROCESSING',
                });
                setRmaOrder(null);
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sản phẩm</label>
                <input
                  type="text"
                  value={rmaProduct}
                  onChange={(e) => setRmaProduct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ngày tiếp nhận
                  </label>
                  <input
                    type="date"
                    value={rmaDate}
                    onChange={(e) => setRmaDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Chi phí linh kiện BH (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={rmaCost}
                    onChange={(e) => setRmaCost(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mô tả lỗi thực tế
                </label>
                <input
                  type="text"
                  value={rmaIssue}
                  onChange={(e) => setRmaIssue(e.target.value)}
                  placeholder="VD: Sụt áp cell, lỗi mạch bảo vệ..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hướng xử lý
                </label>
                <input
                  type="text"
                  value={rmaResolution}
                  onChange={(e) => setRmaResolution(e.target.value)}
                  placeholder="VD: Thay cell mới, hàn lại kẽm, đổi mới..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRmaOrder(null)}
                  className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold"
                >
                  Lưu phiếu bảo hành
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>

      {/* PHÂN KHU 3: SỔ THEO DÕI CÔNG NỢ (PHẢI THU KHÁCH & PHẢI TRẢ NCC) */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h2 className="font-bold text-[#0F172A] flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#1D4ED8]" />
            Sổ Theo Dõi Công Nợ (Phải thu khách &amp; Phải trả Nhà cung cấp)
          </h2>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-sky-50 text-[#1D4ED8] font-bold">
              Phải thu khách: {formatVND(totalReceivable)}
            </span>
            <span className="px-3 py-1 rounded-full bg-red-50 text-[#DC2626] font-bold">
              Phải trả NCC: {formatVND(totalPayable)}
            </span>
          </div>
        </div>

        {debts.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Chưa có khoản công nợ nào. Tích chọn &quot;Ghi nợ&quot; khi tạo Đơn hàng hoặc Nhập kho để theo dõi công nợ đối tác.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-2.5 px-3 text-left">Loại</th>
                  <th className="py-2.5 px-3 text-left">Đối tác</th>
                  <th className="py-2.5 px-3 text-left">Mã tham chiếu</th>
                  <th className="py-2.5 px-3 text-right">Tổng gốc</th>
                  <th className="py-2.5 px-3 text-right">Đã trả</th>
                  <th className="py-2.5 px-3 text-right">Còn nợ</th>
                  <th className="py-2.5 px-3 text-center">Trạng thái</th>
                  <th className="py-2.5 px-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {debts.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          d.direction === 'RECEIVABLE'
                            ? 'bg-sky-50 text-[#1D4ED8]'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {d.direction === 'RECEIVABLE' ? 'Phải thu' : 'Phải trả'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-[#0F172A]">{d.partnerName}</div>
                      {d.partnerPhone && <div className="text-[11px] text-slate-400">{d.partnerPhone}</div>}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#0284C7]">
                      {d.referenceCode}
                      {d.dueDate && (
                        <div className="text-[10px] font-sans text-slate-400">Hẹn: {d.dueDate}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold">{formatVND(d.totalAmount)}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-700 font-semibold">
                      {formatVND(d.paidAmount)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#DC2626]">
                      {formatVND(d.remainingDebt)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          d.status === 'SETTLED'
                            ? 'bg-emerald-50 text-[#16A34A]'
                            : d.status === 'PARTIAL'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-red-50 text-[#DC2626]'
                        }`}
                      >
                        {d.status === 'SETTLED'
                          ? 'Đã tất toán'
                          : d.status === 'PARTIAL'
                            ? 'Trả một phần'
                            : 'Chưa trả'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {d.status !== 'SETTLED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayDebtTarget(d);
                            setPayAmountInput(String(d.remainingDebt));
                            setPayNoteInput('');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[11px] font-semibold"
                        >
                          Ghi nhận thanh toán / Tất toán
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Thanh toán / Tất toán công nợ */}
      {payDebtTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="font-bold text-[#0F172A] text-sm">
                Thanh toán công nợ — {payDebtTarget.partnerName}
              </h3>
              <button
                type="button"
                onClick={() => setPayDebtTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await recordDebtPayment(
                  payDebtTarget.id,
                  Math.max(0, Number(payAmountInput) || 0),
                  payNoteInput
                );
                setPayDebtTarget(null);
              }}
              className="p-5 space-y-3"
            >
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex justify-between text-xs">
                <span>Số nợ còn lại ({payDebtTarget.referenceCode}):</span>
                <strong className="text-[#DC2626]">{formatVND(payDebtTarget.remainingDebt)}</strong>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số tiền thanh toán đợt này (VNĐ)
                </label>
                <input
                  type="number"
                  min={1}
                  max={payDebtTarget.remainingDebt}
                  value={payAmountInput}
                  onChange={(e) => setPayAmountInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-bold"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
                <input
                  type="text"
                  value={payNoteInput}
                  onChange={(e) => setPayNoteInput(e.target.value)}
                  placeholder="VD: Chuyển khoản VCB đợt 1..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayDebtTarget(null)}
                  className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold"
                >
                  Xác nhận thanh toán
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
