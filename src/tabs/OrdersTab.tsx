import React, { useEffect, useMemo, useState } from 'react';
import {
  ShoppingCart,
  Sparkles,
  Plus,
  Trash2,
  AlertTriangle,
  Truck,
  UserCheck,
  Search,
  Pencil,
  CheckCircle2,
  FileSpreadsheet,
  Image as ImageIcon,
  Download,
  X,
} from 'lucide-react';
import { useErpi } from '../context/ErpiContext';
import { CarrierType, OrderDeliveryStatus, OrderLineItem, SalesOrder } from '../types/erpi';
import {
  formatDateVN,
  formatNumber,
  formatVND,
  generateId,
  parseSmartPaste,
} from '../utils/format';
import { exportFullErpiExcel } from '../utils/excelExporter';
import { downloadWarrantyCardPng, renderWarrantyCardDataUrl } from '../utils/warrantyCardCanvas';
import { PinAuditModal } from '../components/PinAuditModal';

const CARRIERS: CarrierType[] = ['SPX', 'GHTK', 'ViettelPost', 'J&T', 'Grab/Ahamove', 'Trực tiếp'];

export const OrdersTab: React.FC = () => {
  const { db, createOrder, updateOrderDeliveryStatus, updateOrder, deleteOrder, showToast } = useErpi();

  // Smart Paste & Customer Info
  const [pasteText, setPasteText] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [carrier, setCarrier] = useState<CarrierType>('SPX');
  const [trackingCode, setTrackingCode] = useState('');
  const [shippingFee, setShippingFee] = useState(30000);
  const [warrantyMonths, setWarrantyMonths] = useState(6);
  const [discount, setDiscount] = useState(0);
  const [depositAmount, setDepositAmount] = useState(0);
  const [deliveryStatus, setDeliveryStatus] = useState<OrderDeliveryStatus>('SHIPPING');
  const [isDebt, setIsDebt] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');

  // Warranty card preview modal
  const [warrantyPreviewOrder, setWarrantyPreviewOrder] = useState<SalesOrder | null>(null);
  const [warrantyPreviewUrl, setWarrantyPreviewUrl] = useState('');

  // Return order modal
  const [returnTarget, setReturnTarget] = useState<SalesOrder | null>(null);
  const [returnLossInput, setReturnLossInput] = useState('0');

  // Cart items
  const [cart, setCart] = useState<OrderLineItem[]>([]);
  const [pickerType, setPickerType] = useState<'finished_good' | 'material_batch'>('finished_good');
  const [selectedSourceId, setSelectedSourceId] = useState('');

  // Search orders
  const [orderSearch, setOrderSearch] = useState('');

  // Edit / Delete Audit modals
  const [editOrder, setEditOrder] = useState<SalesOrder | null>(null);
  const [editTracking, setEditTracking] = useState('');
  const [editStatus, setEditStatus] = useState<SalesOrder['status']>('completed');
  const [editShipping, setEditShipping] = useState('');
  const [deleteOrderTarget, setDeleteOrderTarget] = useState<SalesOrder | null>(null);

  const availableFinished = useMemo(
    () => db.finishedGoods.filter((f) => !f.deleted && f.remainingQty > 0),
    [db.finishedGoods]
  );

  const availableBatches = useMemo(
    () =>
      db.batches
        .filter((b) => !b.deleted && b.remainingQty > 0)
        .sort((a, b) => new Date(a.receivedDate).getTime() - new Date(b.receivedDate).getTime()),
    [db.batches]
  );

  // Lookup returning customers by last 4 digits of phone
  const matchingCustomers = useMemo(() => {
    const digits = customerPhone.replace(/\D/g, '');
    if (digits.length < 4) return [];
    const last4 = digits.slice(-4);
    const seen = new Map<
      string,
      { name: string; phone: string; address: string; orderCount: number }
    >();
    for (const o of db.orders) {
      const oDigits = o.customerPhone.replace(/\D/g, '');
      if (oDigits.endsWith(last4)) {
        const cur = seen.get(oDigits) || {
          name: o.customerName,
          phone: o.customerPhone,
          address: o.customerAddress,
          orderCount: 0,
        };
        cur.orderCount += 1;
        seen.set(oDigits, cur);
      }
    }
    return Array.from(seen.values());
  }, [customerPhone, db.orders]);

  const handleSmartPaste = () => {
    const parsed = parseSmartPaste(pasteText);
    if (!parsed.name && !parsed.phone && !parsed.address) {
      showToast('Không nhận diện được thông tin từ đoạn văn bản đã dán.', 'error');
      return;
    }
    if (parsed.name) setCustomerName(parsed.name);
    if (parsed.phone) setCustomerPhone(parsed.phone);
    if (parsed.address) setCustomerAddress(parsed.address);
    showToast('Đã tự động bóc tách Tên, SĐT và Địa chỉ khách hàng!');
  };

  const handleAddToCart = () => {
    const targetId =
      selectedSourceId ||
      (pickerType === 'finished_good' ? availableFinished[0]?.id : availableBatches[0]?.id);
    if (!targetId) {
      showToast('Không có mặt hàng khả dụng để thêm vào đơn.', 'error');
      return;
    }

    if (pickerType === 'finished_good') {
      const fg = availableFinished.find((f) => f.id === targetId);
      if (!fg) return;
      const existing = cart.find((c) => c.sourceType === 'finished_good' && c.sourceId === fg.id);
      if (existing) {
        if (existing.qty + 1 > fg.remainingQty) {
          showToast(`Chỉ còn tồn ${fg.remainingQty} bộ ${fg.serialCode}.`, 'error');
          return;
        }
        setCart((prev) =>
          prev.map((c) => (c.id === existing.id ? { ...c, qty: c.qty + 1 } : c))
        );
        return;
      }
      setCart((prev) => [
        ...prev,
        {
          id: generateId('oi'),
          sourceType: 'finished_good',
          sourceId: fg.id,
          code: fg.serialCode,
          name: fg.name,
          qty: 1,
          unit: 'bộ',
          unitCogs: fg.unitCogs,
          unitPrice: fg.suggestedPrice,
          warrantyMonths: fg.warrantyMonths,
        },
      ]);
    } else {
      const bat = availableBatches.find((b) => b.id === targetId);
      if (!bat) return;
      const prod = db.products.find((p) => p.id === bat.productId);
      if (!prod) return;
      const existing = cart.find((c) => c.sourceType === 'material_batch' && c.sourceId === bat.id);
      if (existing) {
        if (existing.qty + 1 > bat.remainingQty) {
          showToast(`Lô ${bat.batchCode} chỉ còn ${bat.remainingQty} ${prod.baseUnit}.`, 'error');
          return;
        }
        setCart((prev) =>
          prev.map((c) => (c.id === existing.id ? { ...c, qty: c.qty + 1 } : c))
        );
        return;
      }
      setCart((prev) => [
        ...prev,
        {
          id: generateId('oi'),
          sourceType: 'material_batch',
          sourceId: bat.id,
          code: bat.batchCode,
          name: prod.name,
          qty: 1,
          unit: prod.baseUnit,
          unitCogs: bat.unitCost,
          unitPrice: prod.defaultRetailPrice,
          warrantyMonths: 3,
        },
      ]);
    }
  };

  const updateCartItem = (id: string, patch: Partial<OrderLineItem>) => {
    setCart((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeCartItem = (id: string) => {
    setCart((prev) => prev.filter((c) => c.id !== id));
  };

  // Live financial calculations
  const financials = useMemo(() => {
    const goodsTotal = cart.reduce((s, i) => s + i.unitPrice * i.qty, 0);
    const totalCogs = cart.reduce((s, i) => s + i.unitCogs * i.qty, 0);
    const netGoods = Math.max(0, goodsTotal - (Number(discount) || 0));
    const totalCollect = netGoods + (Number(shippingFee) || 0);
    const safeDeposit = Math.max(0, Number(depositAmount) || 0);
    const remainingCod = Math.max(0, totalCollect - safeDeposit);
    const netProfit = netGoods - totalCogs;
    const marginPct = netGoods > 0 ? Number(((netProfit / netGoods) * 100).toFixed(1)) : 0;
    const isLoss = cart.length > 0 && netProfit < 0;
    return {
      goodsTotal,
      totalCogs,
      netGoods,
      totalCollect,
      safeDeposit,
      remainingCod,
      netProfit,
      marginPct,
      isLoss,
    };
  }, [cart, discount, shippingFee, depositAmount]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      showToast('Vui lòng thêm ít nhất 1 sản phẩm vào đơn hàng.', 'error');
      return;
    }
    try {
      const effectiveStatus: SalesOrder['status'] =
        deliveryStatus === 'RETURNED'
          ? 'cancelled'
          : deliveryStatus === 'DELIVERED' || carrier === 'Trực tiếp'
            ? 'completed'
            : 'shipping';
      const effectiveDeliveryStatus: OrderDeliveryStatus =
        carrier === 'Trực tiếp' && deliveryStatus === 'SHIPPING' ? 'DELIVERED' : deliveryStatus;

      await createOrder({
        customerName,
        customerPhone,
        customerAddress,
        items: cart,
        shippingFee: Number(shippingFee) || 0,
        discount: Number(discount) || 0,
        depositAmount: Number(depositAmount) || 0,
        isDebt,
        dueDate: dueDate || undefined,
        carrier,
        trackingCode,
        status: effectiveStatus,
        deliveryStatus: effectiveDeliveryStatus,
        warrantyMonths,
        note,
      });
      setCart([]);
      setPasteText('');
      setCustomerName('');
      setCustomerPhone('');
      setCustomerAddress('');
      setTrackingCode('');
      setDiscount(0);
      setDepositAmount(0);
      setIsDebt(false);
      setDueDate('');
      setDeliveryStatus('SHIPPING');
      setNote('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi tạo đơn hàng.', 'error');
    }
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    const active = db.orders.filter((o) => !o.deleted);
    if (!q) return active;
    return active.filter(
      (o) =>
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.includes(q) ||
        o.trackingCode.toLowerCase().includes(q)
    );
  }, [db.orders, orderSearch]);

  return (
    <div className="space-y-5">
      {/* CREATE ORDER FORM */}
      <form
        onSubmit={handleCreateOrder}
        className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#0284C7] flex items-center justify-center">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-[#0F172A]">Tạo Đơn Hàng (Thành phẩm & Bán lẻ)</h2>
              <p className="text-xs text-slate-500">
                Xuất bán hỗn hợp thành phẩm lắp ráp và linh kiện bán lẻ trên cùng 1 đơn
              </p>
            </div>
          </div>
        </div>

        {/* SMART PASTE + CUSTOMER INFO */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div
            data-tour="smart-paste"
            className="space-y-2.5 bg-sky-50/60 border border-sky-100 rounded-xl p-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0284C7] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                Smart Paste (Dán tin nhắn khách gửi)
              </span>
              <button
                type="button"
                onClick={handleSmartPaste}
                className="px-3 py-1 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold transition"
              >
                Tách tự động
              </button>
            </div>
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="VD: Nguyễn Văn Nam - 0912.345.678 - 25 Võ Văn Tần, Phường 6, Quận 3, TP.HCM"
              className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-sm lg:text-[15px] focus:border-[#0284C7] outline-none resize-none"
            />
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SĐT (hoặc gõ 4 số cuối tra khách cũ)
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0912345678 hoặc 4567"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên khách hàng
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
                />
              </div>
            </div>

            {matchingCustomers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {matchingCustomers.map((c) => (
                  <button
                    key={c.phone}
                    type="button"
                    onClick={() => {
                      setCustomerName(c.name);
                      setCustomerPhone(c.phone);
                      setCustomerAddress(c.address);
                      showToast(`Đã điền thông tin khách quen ${c.name} (${c.orderCount} đơn).`, 'info');
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Khách cũ: {c.name} ({c.phone}) • {c.orderCount} đơn
                  </button>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Địa chỉ giao hàng</label>
              <input
                type="text"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/TP"
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm focus:border-[#0284C7] outline-none"
              />
            </div>
          </div>
        </div>

        {/* ITEM PICKER (MIX FINISHED GOODS & RETAIL MATERIALS) */}
        <div className="bg-slate-50 border border-[#E2E8F0] rounded-xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap bg-white border border-[#E2E8F0] rounded-xl p-1 shadow-xs gap-1">
              <button
                type="button"
                onClick={() => {
                  setPickerType('finished_good');
                  setSelectedSourceId('');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  pickerType === 'finished_good'
                    ? 'bg-[#0284C7] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Thành phẩm lắp ráp ({availableFinished.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setPickerType('material_batch');
                  setSelectedSourceId('');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  pickerType === 'material_batch'
                    ? 'bg-[#0284C7] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Bán lẻ từ kho vật tư ({availableBatches.length})
              </button>
            </div>

            <select
              value={selectedSourceId}
              onChange={(e) => setSelectedSourceId(e.target.value)}
              className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-medium outline-none focus:border-[#0284C7]"
            >
              {pickerType === 'finished_good' ? (
                availableFinished.length === 0 ? (
                  <option value="">Hết tồn thành phẩm</option>
                ) : (
                  availableFinished.map((f) => (
                    <option key={f.id} value={f.id}>
                      [{f.serialCode}] {f.name} — Còn {f.remainingQty} bộ | Giá gợi ý{' '}
                      {formatVND(f.suggestedPrice)}
                    </option>
                  ))
                )
              ) : availableBatches.length === 0 ? (
                <option value="">Hết tồn vật tư</option>
              ) : (
                availableBatches.map((b) => {
                  const p = db.products.find((x) => x.id === b.productId);
                  return (
                    <option key={b.id} value={b.id}>
                      [{b.batchCode}] {p?.name} — Còn {formatNumber(b.remainingQty)} {p?.baseUnit} |
                      Vốn {formatVND(b.unitCost)}
                    </option>
                  );
                })
              )}
            </select>

            <button
              type="button"
              onClick={handleAddToCart}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4" />
              Thêm vào đơn
            </button>
          </div>

          {/* CART ITEMS */}
          {cart.length > 0 && (
            <div className="space-y-2 pt-1">
              {cart.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-2.5 grid grid-cols-12 gap-2 items-center text-xs"
                >
                  <div className="col-span-12 sm:col-span-5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          item.sourceType === 'finished_good'
                            ? 'bg-sky-50 text-[#0284C7]'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {item.sourceType === 'finished_good' ? 'Thành phẩm' : 'Bán lẻ'}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">{item.code}</span>
                    </div>
                    <div className="font-semibold text-[#0F172A] truncate mt-0.5">{item.name}</div>
                    <div className="text-[11px] text-slate-400">
                      Giá vốn: {formatVND(item.unitCogs)}/{item.unit}
                    </div>
                  </div>

                  <div className="col-span-3 sm:col-span-2">
                    <label className="text-[10px] text-slate-400 block">SL ({item.unit})</label>
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      value={item.qty}
                      onChange={(e) =>
                        updateCartItem(item.id, { qty: Math.max(0.1, Number(e.target.value) || 0) })
                      }
                      className="w-full px-2 py-1 rounded-lg border border-[#E2E8F0] font-bold text-center"
                    />
                  </div>

                  <div className="col-span-4 sm:col-span-2">
                    <label className="text-[10px] text-slate-400 block">Đơn giá bán</label>
                    <input
                      type="number"
                      min={0}
                      value={item.unitPrice}
                      onChange={(e) =>
                        updateCartItem(item.id, { unitPrice: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2 py-1 rounded-lg border border-[#E2E8F0] font-bold text-right"
                    />
                  </div>

                  <div className="col-span-3 sm:col-span-2">
                    <label className="text-[10px] text-slate-400 block">BH (Tháng)</label>
                    <input
                      type="number"
                      min={0}
                      value={item.warrantyMonths}
                      onChange={(e) =>
                        updateCartItem(item.id, { warrantyMonths: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2 py-1 rounded-lg border border-[#E2E8F0] text-center"
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() => removeCartItem(item.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* SHIPPING & MARGIN CHECK */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="space-y-3">
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#0284C7]" />
                Đơn vị vận chuyển
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CARRIERS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setCarrier(c);
                      if (c === 'Trực tiếp') setShippingFee(0);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      carrier === c
                        ? 'bg-[#0284C7] border-[#0284C7] text-white'
                        : 'bg-white border-[#E2E8F0] text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã vận đơn</label>
                <input
                  type="text"
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  placeholder="SPXVN..."
                  className="w-full px-2.5 py-2 rounded-xl border border-[#E2E8F0] text-xs font-mono"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phí ship thu hộ
                </label>
                <input
                  type="number"
                  min={0}
                  value={shippingFee}
                  onChange={(e) => setShippingFee(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-right"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Giảm giá</label>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-right"
                />
              </div>
              <div className="col-span-2 sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Thời hạn bảo hành
                </label>
                <div className="flex gap-1">
                  <select
                    value={[0, 1, 3, 6, 12].includes(warrantyMonths) ? String(warrantyMonths) : 'custom'}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') {
                        setWarrantyMonths(Number(e.target.value));
                      }
                    }}
                    className="flex-1 min-w-0 px-2 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
                  >
                    <option value="0">Không BH (0 tháng)</option>
                    <option value="1">1 tháng</option>
                    <option value="3">3 tháng</option>
                    <option value="6">6 tháng</option>
                    <option value="12">12 tháng</option>
                    <option value="custom">Tự nhập</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(Math.max(0, Number(e.target.value) || 0))}
                    className="w-14 px-2 py-2 rounded-xl border border-[#E2E8F0] text-xs font-bold text-center"
                    title="Số tháng bảo hành"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tiền khách đặt cọc (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-right"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Trạng thái giao hàng
                </label>
                <select
                  value={deliveryStatus}
                  onChange={(e) => setDeliveryStatus(e.target.value as OrderDeliveryStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold bg-white"
                >
                  <option value="SHIPPING">Đang giao</option>
                  <option value="DELIVERED">Đã giao &amp; Thu tiền</option>
                  <option value="RETURNED">Hoàn hàng</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDebt}
                  onChange={(e) => setIsDebt(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Ghi nợ / Thanh toán một phần (đẩy phần còn lại vào Sổ Công nợ)
              </label>
              {isDebt && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500 shrink-0">Hẹn thanh toán:</span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] text-xs bg-white"
                  />
                </div>
              )}
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú đơn hàng..."
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
            />
          </div>

          {/* LIVE PROFIT MARGIN CARD */}
          <div
            className={`rounded-2xl border p-4 space-y-2 transition ${
              financials.isLoss
                ? 'bg-red-50 border-[#DC2626] ring-2 ring-red-200'
                : 'bg-slate-50 border-[#E2E8F0]'
            }`}
          >
            {financials.isLoss && (
              <div className="flex items-center gap-2 text-xs font-bold text-[#DC2626] animate-pulse pb-1 border-b border-red-200">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                CẢNH BÁO BÁN LỖ! Giá bán đang thấp hơn giá vốn.
              </div>
            )}

            <div className="flex justify-between text-xs text-slate-600">
              <span>Tiền hàng thuần (ghi doanh thu S1-HKD):</span>
              <span className="font-bold text-[#0F172A]">{formatVND(financials.netGoods)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-600">
              <span>Phí ship thu hộ (tách bạch):</span>
              <span className="font-semibold">{formatVND(shippingFee)}</span>
            </div>
            {financials.safeDeposit > 0 && (
              <div className="flex justify-between text-xs text-emerald-700">
                <span>Tiền khách đã đặt cọc:</span>
                <span className="font-bold">−{formatVND(financials.safeDeposit)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-extrabold text-[#0284C7] pt-1 border-t border-slate-200">
              <span>Tiền thu hộ (COD) còn lại:</span>
              <span>{formatVND(financials.remainingCod)}</span>
            </div>
            <div className="flex justify-between text-xs pt-1">
              <span className="text-slate-500">
                Giá vốn: {formatVND(financials.totalCogs)} • Lãi ròng:
              </span>
              <span
                className={`font-extrabold ${
                  financials.isLoss
                    ? 'text-[#DC2626]'
                    : 'text-[#16A34A]'
                }`}
              >
                {formatVND(financials.netProfit)} ({financials.marginPct}%)
              </span>
            </div>

            <button
              type="submit"
              data-tour="order-checkout"
              disabled={cart.length === 0}
              className="w-full mt-2 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              Chốt đơn & Trừ tồn kho
            </button>
          </div>
        </div>
      </form>

      {/* ORDERS HISTORY */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-[#0F172A]">Danh sách đơn hàng ({filteredOrders.length})</h3>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => exportFullErpiExcel(db)}
              className="px-3 py-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#1E293B] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#059669]" />
              Xuất Excel (.xlsx)
            </button>
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Tìm mã đơn, tên, 4 số cuối SĐT, mã vận đơn..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs outline-none focus:border-[#0284C7]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-[#E2E8F0] text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 px-4">Mã đơn / Ngày</th>
                <th className="py-3 px-4">Khách hàng & Vận đơn</th>
                <th className="py-3 px-4">Sản phẩm</th>
                <th className="py-3 px-4 text-right">Tiền hàng / Ship</th>
                <th className="py-3 px-4 text-right">Lãi ròng</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Chưa có đơn hàng nào khớp tìm kiếm.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const isOrderLoss = o.netProfit < 0;
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-bold text-[#0284C7]">{o.orderCode}</div>
                        <div className="text-[11px] text-slate-400">{formatDateVN(o.orderDate)}</div>
                        {(() => {
                          const ds: OrderDeliveryStatus =
                            o.deliveryStatus ||
                            (o.status === 'cancelled'
                              ? 'RETURNED'
                              : o.status === 'shipping'
                                ? 'SHIPPING'
                                : 'DELIVERED');
                          return (
                            <select
                              value={ds}
                              onChange={(e) => {
                                const next = e.target.value as OrderDeliveryStatus;
                                if (next === 'RETURNED') {
                                  setReturnTarget(o);
                                  setReturnLossInput(String(o.returnShippingLoss || 0));
                                } else {
                                  void updateOrderDeliveryStatus(o.id, next, 0);
                                }
                              }}
                              className={`mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border outline-none cursor-pointer ${
                                ds === 'DELIVERED'
                                  ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                                  : ds === 'SHIPPING'
                                    ? 'bg-sky-50 text-[#0284C7] border-sky-200'
                                    : 'bg-red-50 text-[#DC2626] border-red-200'
                              }`}
                            >
                              <option value="SHIPPING">Đang giao</option>
                              <option value="DELIVERED">Đã giao &amp; Thu tiền</option>
                              <option value="RETURNED">Hoàn hàng</option>
                            </select>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F172A]">{o.customerName}</div>
                        <div className="text-xs text-slate-500">{o.customerPhone}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-semibold text-slate-700">{o.carrier}</span>
                          {o.trackingCode ? ` • ${o.trackingCode}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="space-y-0.5 text-xs">
                          {o.items.map((it) => (
                            <div key={it.id} className="truncate">
                              <span className="font-bold text-[#0284C7]">{it.qty}x</span> {it.name}
                            </div>
                          ))}
                        </div>
                        {(o.warrantyMonths !== undefined ? o.warrantyMonths > 0 : Boolean(o.warrantyExpiry)) && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-sky-50 text-[#0369A1] text-[10px] font-bold">
                            BH {o.warrantyMonths || 0} tháng{o.warrantyExpiry ? ` (đến ${formatDateVN(o.warrantyExpiry)})` : ''}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="font-bold text-[#0F172A]">
                          {formatVND(Math.max(0, o.goodsTotal - o.discount))}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Ship: {formatVND(o.shippingFee)}
                        </div>
                        {(o.depositAmount || 0) > 0 && (
                          <div className="text-[11px] font-semibold text-emerald-700">
                            Cọc: {formatVND(o.depositAmount || 0)} • COD: {formatVND(o.remainingCod ?? Math.max(0, o.totalCollect - (o.depositAmount || 0)))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div
                          className={`font-bold ${
                            isOrderLoss ? 'text-[#DC2626]' : 'text-[#16A34A]'
                          }`}
                        >
                          {formatVND(o.netProfit)}
                        </div>
                        <div className="text-[11px] text-slate-500">{o.profitMarginPct}%</div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setWarrantyPreviewOrder(o);
                              setWarrantyPreviewUrl(renderWarrantyCardDataUrl(o, db.settings));
                            }}
                            className="px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#1D4ED8] text-[11px] font-semibold inline-flex items-center gap-1"
                            title="Xuất ảnh Phiếu bảo hành & Xác nhận đơn (.png)"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            Ảnh phiếu BH
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditOrder(o);
                              setEditTracking(o.trackingCode);
                              setEditStatus(o.status);
                              setEditShipping(String(o.shippingFee));
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#0284C7] hover:bg-sky-50"
                            title="Sửa đơn hàng (yêu cầu PIN + Lý do)"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteOrderTarget(o)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50"
                            title="Xóa đơn hàng (yêu cầu PIN + Lý do)"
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

      {/* AUDIT MODALS */}
      <PinAuditModal
        open={Boolean(editOrder)}
        title={`Sửa đơn hàng ${editOrder?.orderCode || ''}`}
        description="Cập nhật trạng thái giao hàng, mã vận đơn hoặc phí ship"
        onClose={() => setEditOrder(null)}
        onConfirm={async (reason) => {
          if (!editOrder) return;
          await updateOrder(
            editOrder.id,
            {
              trackingCode: editTracking,
              status: editStatus,
              shippingFee: Number(editShipping) || 0,
            },
            reason
          );
        }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as SalesOrder['status'])}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm bg-white"
            >
              <option value="completed">Hoàn thành</option>
              <option value="shipping">Đang giao</option>
              <option value="cancelled">Đã hủy</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mã vận đơn</label>
            <input
              type="text"
              value={editTracking}
              onChange={(e) => setEditTracking(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phí ship</label>
            <input
              type="number"
              value={editShipping}
              onChange={(e) => setEditShipping(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
            />
          </div>
        </div>
      </PinAuditModal>

      <PinAuditModal
        open={Boolean(deleteOrderTarget)}
        title={`Xóa đơn hàng ${deleteOrderTarget?.orderCode || ''}`}
        description="Tồn kho vật tư / thành phẩm trong đơn sẽ được tự động hoàn trả lại kho"
        confirmLabel="Xóa đơn & Hoàn tồn kho"
        danger
        onClose={() => setDeleteOrderTarget(null)}
        onConfirm={async (reason) => {
          if (deleteOrderTarget) await deleteOrder(deleteOrderTarget.id, reason, true);
        }}
      />

      {/* Return Order Modal */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-xl p-5 space-y-4">
            <h3 className="font-bold text-[#0F172A] text-base">
              Xác nhận Hoàn hàng — {returnTarget.orderCode}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Hệ thống sẽ tự động <strong>cộng hoàn lại toàn bộ số lượng sản phẩm</strong> của đơn này vào kho, đồng thời loại bỏ doanh thu đơn hoàn khỏi Tổng quan.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phí ship hoàn đơn chịu lỗ (VNĐ)
              </label>
              <input
                type="number"
                min={0}
                value={returnLossInput}
                onChange={(e) => setReturnLossInput(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  await updateOrderDeliveryStatus(
                    returnTarget.id,
                    'RETURNED',
                    Math.max(0, Number(returnLossInput) || 0)
                  );
                  setReturnTarget(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold"
              >
                Xác nhận Hoàn hàng &amp; Hoàn kho
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Warranty Card PNG Preview Modal */}
      {warrantyPreviewOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-[#E2E8F0] shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="font-bold text-[#0F172A] text-sm flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#1D4ED8]" />
                Ảnh Phiếu Bảo Hành — {warrantyPreviewOrder.orderCode}
              </h3>
              <button
                type="button"
                onClick={() => setWarrantyPreviewOrder(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-[#DCE2EA] overflow-y-auto flex justify-center">
              {warrantyPreviewUrl && (
                <img
                  src={warrantyPreviewUrl}
                  alt={`Phiếu bảo hành ${warrantyPreviewOrder.orderCode}`}
                  className="max-h-[60vh] rounded-xl shadow-md border border-slate-300"
                />
              )}
            </div>
            <div className="px-5 py-3.5 border-t border-[#E2E8F0] flex justify-end gap-2 bg-white">
              <button
                type="button"
                onClick={() => setWarrantyPreviewOrder(null)}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => downloadWarrantyCardPng(warrantyPreviewOrder, db.settings)}
                className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                Tải ảnh về máy (.png)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
