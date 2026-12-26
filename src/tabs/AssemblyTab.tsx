import React, { useEffect, useMemo, useState } from 'react';
import {
  Wrench,
  Plus,
  Trash2,
  QrCode,
  Layers,
  CheckCircle2,
  BookmarkCheck,
  AlertCircle,
} from 'lucide-react';
import { useErpi } from '../context/ErpiContext';
import { AssemblyComponentUsed, FinishedGood } from '../types/erpi';
import { formatDateVN, formatNumber, formatVND, generateBatchCode } from '../utils/format';
import { WarrantyLabelModal } from '../components/WarrantyLabelModal';
import { PinAuditModal } from '../components/PinAuditModal';

interface BomRowDraft {
  id: string;
  batchId: string;
  qty: number;
}

const FLAT_FEE_PRESETS = [5000, 10000, 15000, 20000];

export const AssemblyTab: React.FC = () => {
  const { db, createAssembly, deleteFinishedGood, showToast } = useErpi();

  // Only in-stock main material batches, sorted FIFO (oldest first)
  const fifoBatches = useMemo(() => {
    return db.batches
      .filter((b) => !b.deleted && b.remainingQty > 0)
      .sort((a, b) => new Date(a.receivedDate).getTime() - new Date(b.receivedDate).getTime());
  }, [db.batches]);

  const [productName, setProductName] = useState('');
  const [skuPrefix, setSkuPrefix] = useState('PIN4S');
  const [quantity, setQuantity] = useState(1);
  const [flatFee, setFlatFee] = useState(15000);
  const [suggestedPrice, setSuggestedPrice] = useState(395000);
  const [warrantyMonths, setWarrantyMonths] = useState(
    db.settings.defaultWarrantyMonths ?? 6
  );

  useEffect(() => {
    setWarrantyMonths(db.settings.defaultWarrantyMonths ?? 6);
  }, [db.settings.defaultWarrantyMonths]);
  const [note, setNote] = useState('');
  const [rows, setRows] = useState<BomRowDraft[]>(() =>
    fifoBatches[0] ? [{ id: 'row_1', batchId: fifoBatches[0].id, qty: 1 }] : []
  );

  const [labelTarget, setLabelTarget] = useState<FinishedGood | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FinishedGood | null>(null);

  const applyTemplate = (templateId: string) => {
    const tpl = db.bomTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    setProductName(tpl.name);
    setSkuPrefix(tpl.skuPrefix);
    setFlatFee(tpl.defaultFlatFee);
    setSuggestedPrice(tpl.defaultRetailPrice);
    setWarrantyMonths(tpl.defaultWarrantyMonths);

    const mappedRows: BomRowDraft[] = [];
    for (const item of tpl.items) {
      // Pick oldest FIFO batch with remainingQty > 0 for this product
      const fifo = fifoBatches.find((b) => b.productId === item.productId);
      if (fifo) {
        mappedRows.push({
          id: `tpl_${item.productId}_${Math.random().toString(36).slice(2, 5)}`,
          batchId: fifo.id,
          qty: item.qty,
        });
      }
    }
    setRows(mappedRows);
    showToast(`Đã nạp mẫu lắp ráp "${tpl.name}" (tự chọn lô FIFO).`, 'info');
  };

  const addRow = () => {
    if (fifoBatches.length === 0) {
      showToast('Không còn lô vật tư nào có tồn kho để lắp ráp.', 'error');
      return;
    }
    setRows((prev) => [
      ...prev,
      { id: `r_${Date.now()}_${Math.random()}`, batchId: fifoBatches[0].id, qty: 1 },
    ]);
  };

  const updateRow = (id: string, patch: Partial<BomRowDraft>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const resolvedComponents = useMemo<AssemblyComponentUsed[]>(() => {
    return rows
      .map((r) => {
        const batch = db.batches.find((b) => b.id === r.batchId);
        const prod = batch ? db.products.find((p) => p.id === batch.productId) : undefined;
        if (!batch || !prod) return null;
        return {
          batchId: batch.id,
          batchCode: batch.batchCode,
          productId: prod.id,
          productName: prod.name,
          qty: r.qty,
          unit: prod.baseUnit,
          unitCost: batch.unitCost,
          subtotal: Math.round(batch.unitCost * r.qty),
        };
      })
      .filter((x): x is AssemblyComponentUsed => Boolean(x));
  }, [rows, db.batches, db.products]);

  const materialCostPerUnit = useMemo(
    () => resolvedComponents.reduce((sum, c) => sum + c.subtotal, 0),
    [resolvedComponents]
  );
  const unitCogs = materialCostPerUnit + (Number(flatFee) || 0);
  const estMarginPct =
    suggestedPrice > 0 ? Number((((suggestedPrice - unitCogs) / suggestedPrice) * 100).toFixed(1)) : 0;

  const previewSerialCode = useMemo(() => {
    return generateBatchCode(
      skuPrefix || 'TP',
      'ERPI',
      db.finishedGoods.map((f) => f.serialCode)
    );
  }, [skuPrefix, db.finishedGoods]);

  const stockErrors = useMemo(() => {
    const neededByBatch = new Map<string, number>();
    for (const r of rows) {
      neededByBatch.set(r.batchId, (neededByBatch.get(r.batchId) || 0) + r.qty * quantity);
    }
    const errs: string[] = [];
    neededByBatch.forEach((needed, batchId) => {
      const b = db.batches.find((x) => x.id === batchId);
      if (!b || b.remainingQty < needed) {
        errs.push(`Lô ${b?.batchCode || batchId} cần ${needed}, chỉ còn ${b?.remainingQty ?? 0}`);
      }
    });
    return errs;
  }, [rows, quantity, db.batches]);

  const handleSubmitAssembly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim()) {
      showToast('Vui lòng nhập tên thành phẩm xuất xưởng.', 'error');
      return;
    }
    if (resolvedComponents.length === 0) {
      showToast('Vui lòng thêm ít nhất 1 linh kiện vào công thức BOM.', 'error');
      return;
    }
    if (stockErrors.length > 0) {
      showToast(stockErrors[0], 'error');
      return;
    }
    try {
      const created = await createAssembly({
        name: productName.trim(),
        skuPrefix: skuPrefix.trim() || 'TP',
        quantity: Math.max(1, Number(quantity) || 1),
        components: resolvedComponents,
        flatFeePerUnit: Number(flatFee) || 0,
        suggestedPrice: Number(suggestedPrice) || 0,
        warrantyMonths: Number(warrantyMonths) || 0,
        note,
      });
      setLabelTarget(created);
      setNote('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi xuất xưởng.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* LEFT: DYNAMIC BOM BUILDER */}
        <form
          data-tour="bom-workspace"
          onSubmit={handleSubmitAssembly}
          className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#0284C7] flex items-center justify-center">
                <Wrench className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-[#0F172A] lg:text-[19px]">Lắp Ráp / Sản Xuất (Dynamic BOM)</h2>
                <p className="text-xs text-slate-500">
                  Mã thành phẩm tự sinh:{' '}
                  <span className="font-mono font-bold text-[#0284C7]">{previewSerialCode}</span>
                </p>
              </div>
            </div>

            {/* Quick Template Loader */}
            {db.bomTemplates.length > 0 && (
              <div className="flex items-center gap-1.5">
                <BookmarkCheck className="w-4 h-4 text-[#0284C7]" />
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) applyTemplate(e.target.value);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-700 bg-slate-50 focus:border-[#0284C7] outline-none"
                >
                  <option value="" disabled>
                    Nạp mẫu BOM có sẵn...
                  </option>
                  {db.bomTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tên thành phẩm lắp ráp
              </label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="VD: Khối Pin 4S 14.8V 4000mAh vỏ in 3D"
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tiền tố mã SP</label>
              <input
                type="text"
                value={skuPrefix}
                onChange={(e) => setSkuPrefix(e.target.value.toUpperCase())}
                placeholder="PIN4S"
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-mono uppercase focus:border-[#0284C7] outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SL xuất xưởng</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-bold text-center focus:border-[#0284C7] outline-none"
              />
            </div>
          </div>

          {/* Dynamic Components List (FIFO Batches Only) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs lg:text-[14px] font-bold text-slate-700 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#0284C7]" />
                Định mức linh kiện cho 1 thành phẩm (Ưu tiên FIFO)
              </span>
              <button
                type="button"
                onClick={addRow}
                className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0284C7] text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm linh kiện
              </button>
            </div>

            {rows.length === 0 ? (
              <div className="border border-dashed border-slate-300 rounded-xl p-5 text-center text-xs text-slate-400">
                Chưa có linh kiện nào. Nhấn &ldquo;Thêm linh kiện&rdquo; hoặc chọn mẫu BOM phía trên.
              </div>
            ) : (
              <div className="space-y-2">
                {rows.map((row, idx) => {
                  const batch = db.batches.find((b) => b.id === row.batchId);
                  const prod = batch ? db.products.find((p) => p.id === batch.productId) : undefined;
                  const subCost = (batch?.unitCost || 0) * row.qty;
                  return (
                    <div
                      key={row.id}
                      className="grid grid-cols-12 gap-2 items-center bg-slate-50 border border-[#E2E8F0] rounded-xl p-2.5"
                    >
                      <div className="col-span-12 sm:col-span-7">
                        <select
                          value={row.batchId}
                          onChange={(e) => updateRow(row.id, { batchId: e.target.value })}
                          className="w-full px-2.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium focus:border-[#0284C7] outline-none"
                        >
                          {fifoBatches.map((b, bIdx) => {
                            const p = db.products.find((x) => x.id === b.productId);
                            return (
                              <option key={b.id} value={b.id}>
                                {bIdx === 0 ? '[FIFO] ' : ''}
                                {p?.name} — Lô {b.batchCode} (Còn {formatNumber(b.remainingQty)}{' '}
                                {p?.baseUnit} | {formatVND(b.unitCost)})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                      <div className="col-span-5 sm:col-span-2 flex items-center gap-1">
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={row.qty}
                          onChange={(e) =>
                            updateRow(row.id, { qty: Math.max(0.01, Number(e.target.value) || 0) })
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-bold text-center"
                        />
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {prod?.baseUnit || ''}
                        </span>
                      </div>
                      <div className="col-span-5 sm:col-span-2 text-right text-xs font-bold text-[#0F172A]">
                        {formatVND(subCost)}
                      </div>
                      <div className="col-span-2 sm:col-span-1 text-right">
                        <button
                          type="button"
                          onClick={() => removeRow(row.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50"
                          aria-label={`Xóa dòng ${idx + 1}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Flat Fee (Phụ phí vật tư tiêu hao & gia công) */}
          <div className="bg-slate-50 border border-[#E2E8F0] rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs lg:text-[14px] font-bold text-slate-700">
                Phụ phí vật tư tiêu hao & gia công / 1 bộ (Flat Fee)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {FLAT_FEE_PRESETS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setFlatFee(val)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                      flatFee === val
                        ? 'bg-[#0284C7] border-[#0284C7] text-white'
                        : 'bg-white border-[#E2E8F0] text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    +{val / 1000}k
                  </button>
                ))}
                <input
                  type="number"
                  min={0}
                  value={flatFee}
                  onChange={(e) => setFlatFee(Number(e.target.value) || 0)}
                  className="w-24 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-bold text-right"
                  placeholder="Nhập tay"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Giá bán gợi ý / bộ (VNĐ)
              </label>
              <input
                type="number"
                min={0}
                value={suggestedPrice}
                onChange={(e) => setSuggestedPrice(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-semibold focus:border-[#0284C7] outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bảo hành (Tháng)
              </label>
              <input
                type="number"
                min={0}
                value={warrantyMonths}
                onChange={(e) => setWarrantyMonths(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú kỹ thuật</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Đã test xả tải 25A..."
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
              />
            </div>
          </div>

          {stockErrors.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-[#DC2626] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>{stockErrors.join(' • ')}</div>
            </div>
          )}

          {/* Summary Bar & Submit */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <div className="text-xs space-y-0.5">
              <div>
                Giá vốn chốt / bộ:{' '}
                <strong className="text-base text-[#0F172A]">{formatVND(unitCogs)}</strong>{' '}
                <span className="text-slate-500">
                  (Vật tư {formatVND(materialCostPerUnit)} + Phụ phí {formatVND(flatFee)})
                </span>
              </div>
              <div>
                Biên lợi nhuận dự kiến:{' '}
                <strong
                  className={
                    estMarginPct < 0
                      ? 'text-[#DC2626]'
                      : 'text-[#16A34A]'
                  }
                >
                  {estMarginPct}%
                </strong>{' '}
                • Tổng xuất xưởng ({quantity} bộ):{' '}
                <strong>{formatVND(unitCogs * quantity)}</strong>
              </div>
            </div>

            <button
              type="submit"
              data-tour="btn-export-qr"
              disabled={stockErrors.length > 0 || resolvedComponents.length === 0}
              className="px-5 py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              Xuất xưởng & Tạo QR
            </button>
          </div>
        </form>

        {/* RIGHT: RECENT FINISHED GOODS */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3 h-fit">
          <h2 className="font-bold text-[#0F172A] lg:text-[19px]">
            Lịch sử xuất xưởng & Tem QR
          </h2>
          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto pr-1">
            {db.finishedGoods.filter((fg) => !fg.deleted).length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">Chưa có lệnh lắp ráp nào.</p>
            ) : (
              db.finishedGoods
                .filter((fg) => !fg.deleted)
                .map((fg) => (
                <div key={fg.id} className="py-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold text-[#0284C7]">
                        {fg.serialCode}
                      </div>
                      <div className="text-sm font-semibold text-[#0F172A] leading-snug">
                        {fg.name}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setLabelTarget(fg)}
                        className="p-1.5 rounded-lg bg-sky-50 text-[#0284C7] hover:bg-sky-100"
                        title="In tem QR 75x100mm"
                      >
                        <QrCode className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(fg)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50"
                        title="Xóa lệnh lắp ráp"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {formatDateVN(fg.assembledDate)} • Còn{' '}
                      <strong className="text-[#16A34A]">{fg.remainingQty}</strong>/{fg.quantity}
                    </span>
                    <span className="font-bold text-[#0F172A]">Vốn: {formatVND(fg.unitCogs)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <WarrantyLabelModal
        item={labelTarget}
        shopName={db.settings.shopName}
        shopPhone={db.settings.shopPhone}
        labelSize={db.settings.qrLabelSize}
        showHotline={db.settings.qrShowHotline}
        showWarranty={db.settings.qrShowWarranty}
        onClose={() => setLabelTarget(null)}
      />

      <PinAuditModal
        open={Boolean(deleteTarget)}
        title={`Xóa lệnh lắp ráp ${deleteTarget?.serialCode || ''}`}
        description="Vật tư tương ứng với số thành phẩm còn tồn sẽ được hoàn lại kho gốc"
        confirmLabel="Xóa lệnh lắp ráp"
        danger
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (reason) => {
          if (deleteTarget) await deleteFinishedGood(deleteTarget.id, reason, true);
        }}
      />
    </div>
  );
};
