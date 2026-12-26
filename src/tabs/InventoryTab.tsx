import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Package,
  Receipt,
  Cpu,
  Star,
  AlertTriangle,
  Pencil,
  Trash2,
  X,
  FileSpreadsheet,
  ClipboardCheck,
} from 'lucide-react';
import { useErpi } from '../context/ErpiContext';
import { DeliveryIssue, FinishedGood, InventoryBatch } from '../types/erpi';
import { formatDateVN, formatNumber, formatVND, generateBatchCode } from '../utils/format';
import { exportFullErpiExcel } from '../utils/excelExporter';
import { PinAuditModal } from '../components/PinAuditModal';

const DELIVERY_ISSUES: DeliveryIssue[] = [
  'Thiếu hàng',
  'Hàng lỗi / móp méo',
  'Giao trễ hẹn',
  'Sai thông số kỹ thuật',
  'Đóng gói kém',
];

interface InventoryTabProps {
  preselectedProductId?: string | null;
  onClearPreselect?: () => void;
  autoOpenInbound?: boolean;
  onClearAutoOpen?: () => void;
}

export const InventoryTab: React.FC<InventoryTabProps> = ({
  preselectedProductId,
  onClearPreselect,
  autoOpenInbound,
  onClearAutoOpen,
}) => {
  const {
    db,
    addInboundBatch,
    adjustBatchStock,
    reportDefectiveBatchItem,
    resolveDefectiveItem,
    updateInboundBatch,
    deleteInboundBatch,
    addOverhead,
    deleteOverhead,
    updateFinishedGood,
    deleteFinishedGood,
    showToast,
  } = useErpi();

  const [subTab, setSubTab] = useState<'materials' | 'overhead' | 'finished' | 'defects'>('materials');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Inbound modal state
  const [showInboundModal, setShowInboundModal] = useState(false);
  const [inProductId, setInProductId] = useState(db.products[0]?.id || '');
  const [inSupplierId, setInSupplierId] = useState(db.suppliers[0]?.id || '');
  const [inPurchaseQty, setInPurchaseQty] = useState('1');
  const [inConversion, setInConversion] = useState('1');
  const [inTotalCost, setInTotalCost] = useState('');
  const [inMinStock, setInMinStock] = useState('3');
  const [inIsDebt, setInIsDebt] = useState(false);
  const [inPaidAmount, setInPaidAmount] = useState('0');
  const [inDueDate, setInDueDate] = useState('');
  const [inRating, setInRating] = useState(5);
  const [inIssues, setInIssues] = useState<DeliveryIssue[]>([]);
  const [inNote, setInNote] = useState('');

  // Defective supplier item modal state
  const [defectTargetBatch, setDefectTargetBatch] = useState<InventoryBatch | null>(null);
  const [defectQtyInput, setDefectQtyInput] = useState('1');
  const [defectReasonInput, setDefectReasonInput] = useState('');

  // Physical stock audit modal state
  const [showStockAuditModal, setShowStockAuditModal] = useState(false);
  const [auditBatchId, setAuditBatchId] = useState('');
  const [auditActualQty, setAuditActualQty] = useState('');
  const [auditReason, setAuditReason] = useState('');

  // Overhead form state
  const [ovTitle, setOvTitle] = useState('');
  const [ovCategory, setOvCategory] = useState('Vật tư đóng pin');
  const [ovAmount, setOvAmount] = useState('');
  const [ovNote, setOvNote] = useState('');

  // Audit modals
  const [editBatch, setEditBatch] = useState<InventoryBatch | null>(null);
  const [editBatchQty, setEditBatchQty] = useState('');
  const [editBatchCost, setEditBatchCost] = useState('');
  const [editBatchNote, setEditBatchNote] = useState('');
  const [deleteBatchTarget, setDeleteBatchTarget] = useState<InventoryBatch | null>(null);
  const [deleteOverheadId, setDeleteOverheadId] = useState<string | null>(null);

  const [editFg, setEditFg] = useState<FinishedGood | null>(null);
  const [editFgQty, setEditFgQty] = useState('');
  const [editFgPrice, setEditFgPrice] = useState('');
  const [deleteFgTarget, setDeleteFgTarget] = useState<FinishedGood | null>(null);

  // Sync product conversion factor & default minStock when product changes
  useEffect(() => {
    const p = db.products.find((x) => x.id === inProductId);
    if (p) {
      setInConversion(String(p.conversionFactor || 1));
      setInMinStock(String(p.lowStockThreshold ?? 3));
    }
  }, [inProductId, db.products]);

  // Handle quick inbound jump from Dashboard Low-Stock alert
  useEffect(() => {
    if (preselectedProductId) {
      setSubTab('materials');
      setInProductId(preselectedProductId);
      setShowInboundModal(true);
      onClearPreselect?.();
    }
  }, [preselectedProductId, onClearPreselect]);

  // Handle onboarding jump to open inbound modal
  useEffect(() => {
    if (autoOpenInbound) {
      setSubTab('materials');
      setShowInboundModal(true);
      onClearAutoOpen?.();
    }
  }, [autoOpenInbound, onClearAutoOpen]);

  const selectedProduct = db.products.find((p) => p.id === inProductId);
  const selectedSupplier = db.suppliers.find((s) => s.id === inSupplierId);

  const previewBatchCode = useMemo(() => {
    if (!selectedProduct || !selectedSupplier) return '—';
    return generateBatchCode(
      selectedProduct.sku,
      selectedSupplier.shortCode,
      db.batches.map((b) => b.batchCode),
      new Date(),
      'LO'
    );
  }, [selectedProduct, selectedSupplier, db.batches]);

  const previewInitialQty = (Number(inPurchaseQty) || 0) * (Number(inConversion) || 1);
  const previewUnitCost =
    previewInitialQty > 0 ? Math.round((Number(inTotalCost) || 0) / previewInitialQty) : 0;

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.batches.filter((b) => {
      if (b.deleted) return false;
      const p = db.products.find((x) => x.id === b.productId);
      if (selectedCat !== 'all' && p?.categoryId !== selectedCat) return false;
      if (!q) return true;
      const s = db.suppliers.find((x) => x.id === b.supplierId);
      return (
        b.batchCode.toLowerCase().includes(q) ||
        (p?.name.toLowerCase().includes(q) ?? false) ||
        (p?.sku.toLowerCase().includes(q) ?? false) ||
        (s?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [db.batches, db.products, db.suppliers, selectedCat, search]);

  const totalOverheadMonth = useMemo(() => {
    return db.overheads.reduce((sum, o) => sum + o.amount, 0);
  }, [db.overheads]);

  const handleToggleIssue = (issue: DeliveryIssue) => {
    setInIssues((prev) =>
      prev.includes(issue) ? prev.filter((i) => i !== issue) : [...prev, issue]
    );
  };

  const handleCreateInbound = async (e: React.FormEvent) => {
    e.preventDefault();
    const pQty = Number(inPurchaseQty);
    const conv = Number(inConversion);
    const cost = Number(inTotalCost);
    if (!inProductId || !inSupplierId || pQty <= 0 || conv <= 0 || cost < 0) {
      showToast('Vui lòng nhập đầy đủ số lượng và tổng tiền nhập hợp lệ.', 'error');
      return;
    }
    await addInboundBatch({
      productId: inProductId,
      supplierId: inSupplierId,
      purchaseQty: pQty,
      conversionFactor: conv,
      totalCost: cost,
      minStock: Math.max(0, Number(inMinStock) || 0),
      isDebt: inIsDebt,
      paidAmount: inIsDebt ? Math.max(0, Number(inPaidAmount) || 0) : cost,
      dueDate: inDueDate || undefined,
      supplierRating: inRating,
      deliveryIssues: inIssues,
      note: inNote,
    });
    setShowInboundModal(false);
    setInPurchaseQty('1');
    setInTotalCost('');
    setInIsDebt(false);
    setInPaidAmount('0');
    setInDueDate('');
    setInRating(5);
    setInIssues([]);
    setInNote('');
  };

  const handleAddOverhead = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(ovAmount);
    if (!ovTitle.trim() || amount <= 0) {
      showToast('Vui lòng nhập tên vật tư tiêu hao và số tiền hợp lệ.', 'error');
      return;
    }
    await addOverhead({
      date: new Date().toISOString(),
      title: ovTitle.trim(),
      category: ovCategory,
      amount,
      note: ovNote.trim() || undefined,
    });
    setOvTitle('');
    setOvAmount('');
    setOvNote('');
  };

  return (
    <div className="space-y-4">
      {/* Sub-tab header + Quick Inbound CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          data-tour="inventory-subtabs"
          className="inline-flex bg-white border border-[#E2E8F0] rounded-xl p-1 shadow-xs"
        >
          <button
            type="button"
            onClick={() => setSubTab('materials')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
              subTab === 'materials'
                ? 'bg-[#0284C7] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Package className="w-4 h-4" />
            Vật tư chính ({db.batches.filter((b) => !b.deleted && b.remainingQty > 0).length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('overhead')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
              subTab === 'overhead'
                ? 'bg-[#0284C7] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Receipt className="w-4 h-4" />
            Tiêu hao ({db.overheads.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('finished')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
              subTab === 'finished'
                ? 'bg-[#0284C7] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Cpu className="w-4 h-4" />
            Thành phẩm ({db.finishedGoods.filter((f) => !f.deleted).reduce((s, f) => s + f.remainingQty, 0)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('defects')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
              subTab === 'defects'
                ? 'bg-[#DC2626] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            Hàng lỗi NCC ({(db.defectiveItems || []).filter((d) => d.status === 'PENDING_EXCHANGE').length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportFullErpiExcel(db)}
            className="px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#1E293B] text-sm font-semibold flex items-center gap-1.5 shadow-xs transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#059669]" />
            Xuất Excel (.xlsx)
          </button>
          {subTab === 'materials' && (
            <>
              <button
                type="button"
                onClick={() => {
                  const active = db.batches.filter((b) => !b.deleted);
                  const first = active[0];
                  setAuditBatchId(first?.id || '');
                  setAuditActualQty(first ? String(first.remainingQty) : '');
                  setAuditReason('');
                  setShowStockAuditModal(true);
                }}
                className="px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#1E293B] text-sm font-semibold flex items-center gap-1.5 shadow-xs transition"
              >
                <ClipboardCheck className="w-4 h-4 text-[#1D4ED8]" />
                Kiểm kê thực tế
              </button>
              <button
                type="button"
                data-tour="btn-import-stock"
                onClick={() => setShowInboundModal(true)}
                className="px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold flex items-center gap-2 shadow-xs transition"
              >
                <Plus className="w-4 h-4" />
              Nhập kho 1 chạm
            </button>
            </>
          )}
        </div>
      </div>

      {/* SUB-TAB 1: MAIN MATERIALS */}
      {subTab === 'materials' && (
        <div className="space-y-3">
          {/* Filters */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mã lô, tên linh kiện, SKU hoặc nhà cung cấp..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => setSelectedCat('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition ${
                  selectedCat === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Tất cả
              </button>
              {db.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCat(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition ${
                    selectedCat === cat.id
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Table (Desktop) & Cards (Mobile) */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-[#E2E8F0] text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-3 px-4">Mã lô / Ngày</th>
                    <th className="py-3 px-4">Vật tư & Danh mục</th>
                    <th className="py-3 px-4">Nhà cung cấp</th>
                    <th className="py-3 px-4 text-right">Tồn / Nhập</th>
                    <th className="py-3 px-4 text-right">Đơn giá vốn</th>
                    <th className="py-3 px-4 text-right">Giá trị tồn</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredBatches.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Không tìm thấy lô vật tư nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredBatches.map((batch) => {
                      const prod = db.products.find((p) => p.id === batch.productId);
                      const sup = db.suppliers.find((s) => s.id === batch.supplierId);
                      const cat = db.categories.find((c) => c.id === prod?.categoryId);
                      const threshold = batch.minStock ?? prod?.lowStockThreshold ?? 3;
                      const isLow = batch.remainingQty <= threshold;
                      return (
                        <tr key={batch.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono text-xs font-bold text-[#0284C7]">
                              {batch.batchCode}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {formatDateVN(batch.receivedDate)}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#0F172A]">{prod?.name || '—'}</div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {cat && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                  {cat.name}
                                </span>
                              )}
                              {batch.conversionFactor > 1 && (
                                <span className="text-[10px] text-slate-500">
                                  Quy đổi: 1 {prod?.purchaseUnit} = {batch.conversionFactor}{' '}
                                  {prod?.baseUnit}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-xs font-medium text-slate-700">
                              {sup?.name || '—'}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-600">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                {batch.supplierRating}
                              </span>
                              {batch.deliveryIssues.length > 0 && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-[#DC2626]">
                                  {batch.deliveryIssues[0]}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span
                              className={`font-bold ${
                                batch.remainingQty === 0
                                  ? 'text-slate-400'
                                  : isLow
                                    ? 'text-[#DC2626]'
                                    : 'text-[#16A34A]'
                              }`}
                            >
                              {formatNumber(batch.remainingQty)}
                            </span>
                            <span className="text-xs text-slate-400">
                              {' '}
                              / {formatNumber(batch.initialQty)} {prod?.baseUnit}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap font-medium">
                            {formatVND(batch.unitCost)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap font-bold text-[#0F172A]">
                            {formatVND(batch.remainingQty * batch.unitCost)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {batch.remainingQty > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDefectTargetBatch(batch);
                                    setDefectQtyInput('1');
                                    setDefectReasonInput('');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-semibold"
                                  title="Tách hàng lỗi chờ đổi trả NCC"
                                >
                                  Tách hàng lỗi
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditBatch(batch);
                                  setEditBatchQty(String(batch.remainingQty));
                                  setEditBatchCost(String(batch.unitCost));
                                  setEditBatchNote(batch.note || '');
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0284C7] hover:bg-sky-50"
                                title="Sửa lô (yêu cầu PIN + Lý do)"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteBatchTarget(batch)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50"
                                title="Xóa lô (yêu cầu PIN + Lý do)"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: OVERHEAD CONSUMABLES */}
      {subTab === 'overhead' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form
            onSubmit={handleAddOverhead}
            className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-3.5 h-fit shadow-xs"
          >
            <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#0284C7]" />
              Ghi sổ vật tư tiêu hao (Overhead)
            </h3>
            <p className="text-xs text-slate-500">
              Nhập hóa đơn vật tư cắt lẻ khó đo đếm (giấy cách điện, kẽm hàn, thiếc, nhựa thông, băng
              keo...) để khấu trừ thẳng vào lợi nhuận tháng.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nội dung / Tên vật tư
              </label>
              <input
                type="text"
                value={ovTitle}
                onChange={(e) => setOvTitle(e.target.value)}
                placeholder="VD: Cuộn kẽm hàn 0.15mm + Giấy dán cực"
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nhóm chi phí</label>
                <select
                  value={ovCategory}
                  onChange={(e) => setOvCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm bg-white focus:border-[#0284C7] outline-none"
                >
                  <option>Vật tư đóng pin</option>
                  <option>Vật tư hàn mạch</option>
                  <option>Đóng gói & Tiêu hao</option>
                  <option>Điện / Khấu hao in 3D</option>
                  <option>Khác</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiền (VNĐ)</label>
                <input
                  type="number"
                  min={0}
                  value={ovAmount}
                  onChange={(e) => setOvAmount(e.target.value)}
                  placeholder="150000"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                value={ovNote}
                onChange={(e) => setOvNote(e.target.value)}
                placeholder="Ghi chú thêm (không bắt buộc)"
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold transition"
            >
              Lưu khoản chi tiêu hao
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-[#0F172A]">Sổ chi phí tiêu hao đã ghi</h3>
              <span className="text-sm font-extrabold text-[#DC2626]">
                Tổng: {formatVND(totalOverheadMonth)}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {db.overheads.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">Chưa có khoản chi nào.</p>
              ) : (
                db.overheads.map((ov) => (
                  <div key={ov.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F172A]">{ov.title}</div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                        <span>{formatDateVN(ov.date)}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                          {ov.category}
                        </span>
                        {ov.note && <span className="italic">{ov.note}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-[#DC2626] text-sm">{formatVND(ov.amount)}</span>
                      <button
                        type="button"
                        onClick={() => setDeleteOverheadId(ov.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: FINISHED GOODS */}
      {subTab === 'finished' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-[#E2E8F0] text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3 px-4">Mã thành phẩm / Ngày</th>
                  <th className="py-3 px-4">Tên thành phẩm</th>
                  <th className="py-3 px-4 text-right">Tồn / Xuất xưởng</th>
                  <th className="py-3 px-4 text-right">Giá vốn thực tế</th>
                  <th className="py-3 px-4 text-right">Giá bán gợi ý</th>
                  <th className="py-3 px-4 text-center">Bảo hành</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {db.finishedGoods.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      Chưa có thành phẩm lắp ráp nào. Hãy sang tab Lắp Ráp để xuất xưởng.
                    </td>
                  </tr>
                ) : (
                  db.finishedGoods.map((fg) => (
                    <tr key={fg.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-bold text-[#0284C7]">
                          {fg.serialCode}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {formatDateVN(fg.assembledDate)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F172A]">{fg.name}</div>
                        <div className="text-[11px] text-slate-500">
                          Vật tư: {formatVND(fg.materialCostPerUnit)} + Phụ phí:{' '}
                          {formatVND(fg.flatFeePerUnit)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            fg.remainingQty > 0 ? 'text-[#16A34A]' : 'text-slate-400'
                          }`}
                        >
                          {fg.remainingQty}
                        </span>
                        <span className="text-xs text-slate-400"> / {fg.quantity} bộ</span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-bold text-[#0F172A]">
                        {formatVND(fg.unitCogs)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-semibold text-[#0284C7]">
                        {formatVND(fg.suggestedPrice)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#0284C7] text-xs font-semibold">
                          {fg.warrantyMonths} tháng
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditFg(fg);
                              setEditFgQty(String(fg.remainingQty));
                              setEditFgPrice(String(fg.suggestedPrice));
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#0284C7] hover:bg-sky-50"
                            title="Sửa thành phẩm"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteFgTarget(fg)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50"
                            title="Xóa thành phẩm"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: DEFECTIVE SUPPLIER ITEMS */}
      {subTab === 'defects' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-[#0F172A] text-sm">
                Danh sách Hàng lỗi chờ đổi trả Nhà cung cấp ({(db.defectiveItems || []).length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Hàng lỗi đã tách khỏi tồn kho khả dụng để tránh bốc nhầm khi lắp ráp.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4 text-left font-semibold">Lô / Vật tư</th>
                  <th className="py-3 px-4 text-left font-semibold">Nhà cung cấp</th>
                  <th className="py-3 px-4 text-right font-semibold">SL lỗi</th>
                  <th className="py-3 px-4 text-right font-semibold">Giá trị</th>
                  <th className="py-3 px-4 text-left font-semibold">Mô tả lỗi</th>
                  <th className="py-3 px-4 text-right font-semibold">Xử lý đổi trả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(db.defectiveItems || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      Chưa có hàng lỗi nào được tách từ kho.
                    </td>
                  </tr>
                ) : (
                  (db.defectiveItems || []).map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs font-bold text-[#0284C7]">{d.lotCode}</div>
                        <div className="font-semibold text-[#0F172A] text-xs">{d.itemName}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-700">{d.supplierName}</td>
                      <td className="py-3 px-4 text-right font-bold text-[#DC2626]">{d.defectQuantity}</td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-700">
                        {formatVND(d.defectQuantity * d.unitCost)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{d.defectReason}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {d.status === 'PENDING_EXCHANGE' ? (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void resolveDefectiveItem(d.id, 'EXCHANGED')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#16A34A] text-xs font-semibold"
                            >
                              Đã nhận hàng đổi mới
                            </button>
                            <button
                              type="button"
                              onClick={() => void resolveDefectiveItem(d.id, 'REFUNDED')}
                              className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#1D4ED8] text-xs font-semibold"
                            >
                              Đã trừ tiền / Hoàn tiền
                            </button>
                          </div>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                            {d.status === 'EXCHANGED' ? 'Đã đổi hàng mới' : 'Đã hoàn tiền'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: 1-TAP INBOUND FORM */}
      {showInboundModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-2xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <div>
                <h3 className="font-bold text-[#0F172A]">Nhập Kho 1 Chạm (Zero-Typing)</h3>
                <p className="text-xs text-slate-500">
                  Mã lô tự sinh:{' '}
                  <span className="font-mono font-bold text-[#0284C7]">{previewBatchCode}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInboundModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateInbound} className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Chọn Vật tư / Linh kiện
                  </label>
                  <select
                    value={inProductId}
                    onChange={(e) => setInProductId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm bg-white focus:border-[#0284C7] outline-none"
                  >
                    {db.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.sku}] {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Chọn Nhà cung cấp
                  </label>
                  <select
                    value={inSupplierId}
                    onChange={(e) => setInSupplierId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm bg-white focus:border-[#0284C7] outline-none"
                  >
                    {db.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        [{s.shortCode}] {s.name} (★ {s.avgRating})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Supplier past issue warning */}
              {selectedSupplier && selectedSupplier.recentIssues.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      Cảnh báo lịch sử NCC {selectedSupplier.name} (★ {selectedSupplier.avgRating}):
                    </div>
                    <div className="mt-0.5">
                      Lần gần nhất ({formatDateVN(selectedSupplier.recentIssues[0].date)}):{' '}
                      <span className="font-semibold text-[#DC2626]">
                        {selectedSupplier.recentIssues[0].issues.join(', ')}
                      </span>
                      {selectedSupplier.recentIssues[0].note
                        ? ` — ${selectedSupplier.recentIssues[0].note}`
                        : ''}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    SL nhập ({selectedProduct?.purchaseUnit || 'đv'})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={inPurchaseQty}
                    onChange={(e) => setInPurchaseQty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hệ số quy đổi ({selectedProduct?.baseUnit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={inConversion}
                    onChange={(e) => setInConversion(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tổng tiền lô (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={inTotalCost}
                    onChange={(e) => setInTotalCost(e.target.value)}
                    placeholder="VD: 850000"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ngưỡng cảnh báo hết tồn ({selectedProduct?.baseUnit || 'đv'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={inMinStock}
                    onChange={(e) => setInMinStock(e.target.value)}
                    placeholder="Mặc định: 3"
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
                  />
                </div>
                <div className="text-[11px] text-slate-500 pt-4">
                  Cảnh báo đỏ khi tồn kho của lô này ≤ ngưỡng đã đặt.
                </div>
              </div>

              <div className="bg-sky-50 border border-sky-100 rounded-xl p-3 flex items-center justify-between text-xs">
                <span>
                  Tổng nhập kho:{' '}
                  <strong className="text-[#0F172A]">
                    {formatNumber(previewInitialQty)} {selectedProduct?.baseUnit}
                  </strong>
                </span>
                <span>
                  Đơn giá vốn thực tế:{' '}
                  <strong className="text-[#0284C7] text-sm">
                    {formatVND(previewUnitCost)}/{selectedProduct?.baseUnit}
                  </strong>
                </span>
              </div>

              {/* Supplier Rating & Delivery Issues */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inIsDebt}
                    onChange={(e) => setInIsDebt(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Ghi nợ Nhà cung cấp (thanh toán gối đầu / một phần)
                </label>
                {inIsDebt && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Đã trả trước (VNĐ)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={inPaidAmount}
                        onChange={(e) => setInPaidAmount(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs bg-white font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Hẹn thanh toán
                      </label>
                      <input
                        type="date"
                        value={inDueDate}
                        onChange={(e) => setInDueDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-[#E2E8F0] pt-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Chấm điểm Nhà cung cấp (1–5 sao)
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setInRating(star)}
                        className="p-1"
                      >
                        <Star
                          className={`w-5 h-5 transition ${
                            star <= inRating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tick nhanh lỗi giao hàng (cảnh báo lần sau)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DELIVERY_ISSUES.map((issue) => {
                      const active = inIssues.includes(issue);
                      return (
                        <button
                          key={issue}
                          type="button"
                          onClick={() => handleToggleIssue(issue)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                            active
                              ? 'bg-red-50 border-[#DC2626] text-[#DC2626]'
                              : 'bg-white border-[#E2E8F0] text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {issue}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <input
                  type="text"
                  value={inNote}
                  onChange={(e) => setInNote(e.target.value)}
                  placeholder="Ghi chú lô hàng (nội trở cell, phiên bản mạch...)"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInboundModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-sm font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold"
                >
                  Xác nhận Nhập Kho
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AUDIT MODALS */}
      <PinAuditModal
        open={Boolean(editBatch)}
        title={`Sửa lô nhập ${editBatch?.batchCode || ''}`}
        description="Điều chỉnh tồn kho hoặc đơn giá vốn của lô vật tư"
        onClose={() => setEditBatch(null)}
        onConfirm={async (reason) => {
          if (!editBatch) return;
          const nextQty = Number(editBatchQty);
          const nextUnitCost = Number(editBatchCost);
          await updateInboundBatch(
            editBatch.id,
            {
              remainingQty: Number.isFinite(nextQty) ? nextQty : editBatch.remainingQty,
              unitCost: Number.isFinite(nextUnitCost) ? nextUnitCost : editBatch.unitCost,
              note: editBatchNote,
            },
            reason
          );
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn kho hiện tại</label>
            <input
              type="number"
              step="any"
              value={editBatchQty}
              onChange={(e) => setEditBatchQty(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn giá vốn (VNĐ)</label>
            <input
              type="number"
              value={editBatchCost}
              onChange={(e) => setEditBatchCost(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
            <input
              type="text"
              value={editBatchNote}
              onChange={(e) => setEditBatchNote(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
        </div>
      </PinAuditModal>

      <PinAuditModal
        open={Boolean(deleteBatchTarget)}
        title={`Xóa lô nhập ${deleteBatchTarget?.batchCode || ''}`}
        description="Hành động xóa lô vật tư sẽ được lưu vết đầy đủ vào Audit Trail"
        confirmLabel="Xóa lô vĩnh viễn"
        danger
        onClose={() => setDeleteBatchTarget(null)}
        onConfirm={async (reason) => {
          if (deleteBatchTarget) await deleteInboundBatch(deleteBatchTarget.id, reason);
        }}
      />

      <PinAuditModal
        open={Boolean(deleteOverheadId)}
        title="Xóa khoản chi tiêu hao"
        description="Xác nhận xóa mục chi phí vật tư tiêu hao khỏi sổ tháng"
        confirmLabel="Xóa khoản chi"
        danger
        onClose={() => setDeleteOverheadId(null)}
        onConfirm={async (reason) => {
          if (deleteOverheadId) await deleteOverhead(deleteOverheadId, reason);
        }}
      />

      <PinAuditModal
        open={Boolean(editFg)}
        title={`Sửa thành phẩm ${editFg?.serialCode || ''}`}
        description="Điều chỉnh tồn kho thành phẩm hoặc giá bán niêm yết"
        onClose={() => setEditFg(null)}
        onConfirm={async (reason) => {
          if (!editFg) return;
          await updateFinishedGood(
            editFg.id,
            {
              remainingQty: Number(editFgQty) || 0,
              suggestedPrice: Number(editFgPrice) || editFg.suggestedPrice,
            },
            reason
          );
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn thành phẩm</label>
            <input
              type="number"
              min={0}
              value={editFgQty}
              onChange={(e) => setEditFgQty(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Giá bán gợi ý</label>
            <input
              type="number"
              min={0}
              value={editFgPrice}
              onChange={(e) => setEditFgPrice(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
        </div>
      </PinAuditModal>

      <PinAuditModal
        open={Boolean(deleteFgTarget)}
        title={`Xóa lô thành phẩm ${deleteFgTarget?.serialCode || ''}`}
        description="Vật tư của các bộ chưa bán sẽ được tự động hoàn trả lại kho gốc"
        confirmLabel="Xóa & Hoàn vật tư"
        danger
        onClose={() => setDeleteFgTarget(null)}
        onConfirm={async (reason) => {
          if (deleteFgTarget) await deleteFinishedGood(deleteFgTarget.id, reason, true);
        }}
      />

      {/* Physical Stock Audit Modal */}
      {showStockAuditModal && (() => {
        const activeBatches = db.batches.filter((b) => !b.deleted);
        const selectedAuditBatch = activeBatches.find((b) => b.id === auditBatchId);
        const selectedAuditProd = selectedAuditBatch
          ? db.products.find((p) => p.id === selectedAuditBatch.productId)
          : undefined;
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-[#1D4ED8]" />
                  Kiểm kê &amp; Cân bằng kho thực tế
                </h3>
                <button
                  type="button"
                  onClick={() => setShowStockAuditModal(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!auditBatchId) return;
                  const actual = Number(auditActualQty);
                  if (Number.isNaN(actual) || actual < 0) {
                    showToast('Số lượng đếm thực tế không hợp lệ.', 'error');
                    return;
                  }
                  await adjustBatchStock(
                    auditBatchId,
                    actual,
                    auditReason.trim() || 'Kiểm kê định kỳ thực tế ngoài kệ'
                  );
                  setShowStockAuditModal(false);
                }}
                className="p-5 space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Chọn lô vật tư cần kiểm kê
                  </label>
                  <select
                    value={auditBatchId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setAuditBatchId(nextId);
                      const b = activeBatches.find((x) => x.id === nextId);
                      setAuditActualQty(b ? String(b.remainingQty) : '');
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm bg-white"
                    required
                  >
                    {activeBatches.map((b) => {
                      const p = db.products.find((x) => x.id === b.productId);
                      return (
                        <option key={b.id} value={b.id}>
                          [{b.batchCode}] {p?.name || '—'} (Sổ sách: {b.remainingQty} {p?.baseUnit || ''})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {selectedAuditBatch && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between text-xs">
                    <span className="text-slate-600">Tồn kho trên sổ sách:</span>
                    <strong className="text-[#0F172A] text-sm">
                      {formatNumber(selectedAuditBatch.remainingQty)} {selectedAuditProd?.baseUnit || ''}
                    </strong>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số lượng đếm thực tế ngoài kệ ({selectedAuditProd?.baseUnit || 'đv'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={auditActualQty}
                    onChange={(e) => setAuditActualQty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lý do chênh lệch
                  </label>
                  <input
                    type="text"
                    value={auditReason}
                    onChange={(e) => setAuditReason(e.target.value)}
                    placeholder="VD: Hao hụt kẽm/màng co khi hàn, hỏng linh kiện..."
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowStockAuditModal(false)}
                    className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold"
                  >
                    Xác nhận cân bằng kho
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Report Defective Supplier Item Modal */}
      {defectTargetBatch && (() => {
        const defectProd = db.products.find((p) => p.id === defectTargetBatch.productId);
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                <h3 className="font-bold text-[#0F172A] text-sm">
                  Tách hàng lỗi — {defectTargetBatch.batchCode}
                </h3>
                <button
                  type="button"
                  onClick={() => setDefectTargetBatch(null)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const qty = Number(defectQtyInput);
                  await reportDefectiveBatchItem(
                    defectTargetBatch.id,
                    qty,
                    defectReasonInput.trim() || 'Lỗi kỹ thuật đầu vào'
                  );
                  setDefectTargetBatch(null);
                }}
                className="p-5 space-y-3"
              >
                <div className="text-xs text-slate-600">
                  Sản phẩm: <strong>{defectProd?.name}</strong> (Tồn khả dụng:{' '}
                  <strong>{defectTargetBatch.remainingQty} {defectProd?.baseUnit}</strong>)
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số lượng hàng lỗi cần tách ({defectProd?.baseUnit || 'đv'})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    max={defectTargetBatch.remainingQty}
                    step="any"
                    value={defectQtyInput}
                    onChange={(e) => setDefectQtyInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mô tả lỗi kỹ thuật
                  </label>
                  <input
                    type="text"
                    value={defectReasonInput}
                    onChange={(e) => setDefectReasonInput(e.target.value)}
                    placeholder="VD: Sụt áp dưới ngưỡng, lỗi mạch bảo vệ..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
                    required
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDefectTargetBatch(null)}
                    className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-600"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold"
                  >
                    Xác nhận tách hàng lỗi
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
