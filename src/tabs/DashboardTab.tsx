import React, { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  Wallet,
  Boxes,
  AlertTriangle,
  Award,
  ArrowRight,
  CalendarRange,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useErpi } from '../context/ErpiContext';
import { formatNumber, formatVND } from '../utils/format';

interface DashboardTabProps {
  onQuickInbound: (productId: string) => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({ onQuickInbound }) => {
  const { db } = useErpi();
  const [chartRange, setChartRange] = useState<'week' | 'month'>('week');
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const kpis = useMemo(() => {
    const activeOrders = db.orders.filter((o) => o.status !== 'cancelled');
    const revenue = activeOrders.reduce((sum, o) => sum + Math.max(0, o.goodsTotal - o.discount), 0);
    const grossProfit = activeOrders.reduce((sum, o) => sum + o.netProfit, 0);
    const totalOverhead = db.overheads.reduce((sum, ov) => sum + ov.amount, 0);
    const netProfitAfterOverhead = grossProfit - totalOverhead;

    const materialCapital = db.batches.reduce((sum, b) => sum + b.remainingQty * b.unitCost, 0);
    const fgCapital = db.finishedGoods.reduce((sum, f) => sum + f.remainingQty * f.unitCogs, 0);

    return {
      revenue,
      grossProfit,
      totalOverhead,
      netProfitAfterOverhead,
      inventoryCapital: materialCapital + fgCapital,
      materialCapital,
      fgCapital,
      orderCount: activeOrders.length,
    };
  }, [db.orders, db.overheads, db.batches, db.finishedGoods]);

  const lowStockItems = useMemo(() => {
    return db.products
      .map((p) => {
        const stock = db.batches
          .filter((b) => b.productId === p.id)
          .reduce((sum, b) => sum + b.remainingQty, 0);
        return { product: p, stock };
      })
      .filter((item) => item.stock <= item.product.lowStockThreshold)
      .sort((a, b) => a.stock - b.stock);
  }, [db.products, db.batches]);

  const topSellers = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
    for (const o of db.orders) {
      if (o.status === 'cancelled') continue;
      for (const item of o.items) {
        const key = item.name;
        const cur = map.get(key) || { name: item.name, qty: 0, revenue: 0, profit: 0 };
        cur.qty += item.qty;
        cur.revenue += item.unitPrice * item.qty;
        cur.profit += (item.unitPrice - item.unitCogs) * item.qty;
        map.set(key, cur);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [db.orders]);

  const chartData = useMemo(() => {
    const days = chartRange === 'week' ? 7 : 30;
    const buckets: { label: string; key: string; revenue: number; profit: number }[] = [];
    const now = new Date();

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets.push({ label, key, revenue: 0, profit: 0 });
    }

    for (const o of db.orders) {
      if (o.status === 'cancelled') continue;
      const key = o.orderDate.slice(0, 10);
      const bucket = buckets.find((b) => b.key === key);
      if (bucket) {
        bucket.revenue += Math.max(0, o.goodsTotal - o.discount);
        bucket.profit += o.netProfit;
      }
    }

    if (chartRange === 'month') {
      // Gộp theo 5 ngày để biểu đồ gọn và dễ đọc trên cả điện thoại lẫn laptop
      const grouped: { label: string; revenue: number; profit: number }[] = [];
      for (let i = 0; i < buckets.length; i += 5) {
        const slice = buckets.slice(i, i + 5);
        grouped.push({
          label: `${slice[0].label}-${slice[slice.length - 1].label}`,
          revenue: slice.reduce((s, x) => s + x.revenue, 0),
          profit: slice.reduce((s, x) => s + x.profit, 0),
        });
      }
      return grouped;
    }

    return buckets;
  }, [db.orders, chartRange]);

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* KPI Cards */}
      <div data-tour="kpi-cards" className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-7 lg:py-6 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs lg:text-[13px] font-semibold uppercase tracking-wider text-slate-500">
              Doanh thu thực nhận
            </span>
            <div className="w-9 h-9 lg:w-11 lg:h-11 rounded-xl bg-sky-50 text-[#0284C7] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
          </div>
          <div className="mt-3 text-2xl lg:text-[32px] lg:leading-tight font-extrabold text-[#0F172A]">
            {formatVND(kpis.revenue)}
          </div>
          <div className="mt-1 text-xs lg:text-[14px] text-slate-500">
            Tiền hàng thuần từ <span className="font-semibold text-slate-700">{kpis.orderCount}</span> đơn (không tính phí ship thu hộ)
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-7 lg:py-6 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs lg:text-[13px] font-semibold uppercase tracking-wider text-slate-500">
              Lợi nhuận ròng
            </span>
            <div
              className={`w-9 h-9 lg:w-11 lg:h-11 rounded-xl flex items-center justify-center shrink-0 ${
                kpis.netProfitAfterOverhead >= 0
                  ? 'bg-emerald-50 text-[#16A34A]'
                  : 'bg-red-50 text-[#DC2626]'
              }`}
            >
              <Wallet className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
          </div>
          <div
            className={`mt-3 text-2xl lg:text-[32px] lg:leading-tight font-extrabold ${
              kpis.netProfitAfterOverhead >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
            }`}
          >
            {formatVND(kpis.netProfitAfterOverhead)}
          </div>
          <div className="mt-1 text-xs lg:text-[14px] text-slate-500">
            Lãi gộp {formatVND(kpis.grossProfit)} − Tiêu hao {formatVND(kpis.totalOverhead)}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-7 lg:py-6 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs lg:text-[13px] font-semibold uppercase tracking-wider text-slate-500">
              Tổng vốn đọng trong kho
            </span>
            <div className="w-9 h-9 lg:w-11 lg:h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Boxes className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
          </div>
          <div className="mt-3 text-2xl lg:text-[32px] lg:leading-tight font-extrabold text-[#0F172A]">
            {formatVND(kpis.inventoryCapital)}
          </div>
          <div className="mt-1 text-xs lg:text-[14px] text-slate-500">
            Vật tư: {formatVND(kpis.materialCapital)} • Thành phẩm: {formatVND(kpis.fgCapital)}
          </div>
        </div>
      </div>

      {/* Low-Stock Alert Banner (only when real/demo alerts exist) */}
      {lowStockItems.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 sm:p-5 lg:px-7 lg:py-6">
          <div className="flex items-center justify-between gap-2 mb-3 lg:mb-4">
            <div className="flex items-center gap-2 text-[#DC2626]">
              <AlertTriangle className="w-5 h-5 lg:w-6 lg:h-6 shrink-0" />
              <h2 className="font-bold text-sm sm:text-base lg:text-[19px]">
                Cảnh báo đỏ: {lowStockItems.length} mặt hàng sắp hết tồn kho
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-2.5 lg:gap-4">
            {lowStockItems.map(({ product, stock }) => (
              <div
                key={product.id}
                className="bg-white border border-red-200 rounded-xl p-3 lg:p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs lg:text-[13px] font-mono font-bold text-[#DC2626]">{product.sku}</div>
                  <div className="text-sm lg:text-[15.5px] font-semibold text-[#0F172A]">{product.name}</div>
                  <div className="text-xs lg:text-[14px] text-slate-500 mt-0.5">
                    Còn <span className="font-bold text-[#DC2626]">{formatNumber(stock)}</span> / ngưỡng{' '}
                    {product.lowStockThreshold} {product.baseUnit}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickInbound(product.id)}
                  className="shrink-0 px-3 py-1.5 lg:px-3.5 lg:py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs lg:text-[14.5px] font-semibold flex items-center gap-1 transition"
                >
                  Nhập
                  <ArrowRight className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Charts + Top Sellers (62% / 38% on Desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,62%)_minmax(0,38%)] gap-4 lg:gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-7 lg:py-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <CalendarRange className="w-5 h-5 lg:w-6 lg:h-6 text-[#0284C7]" />
              <h2 className="font-bold text-[#0F172A] lg:text-[19px]">Biểu đồ Doanh thu & Lợi nhuận</h2>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setChartRange('week')}
                className={`px-3 py-1 lg:px-3.5 lg:py-1.5 rounded-lg text-xs lg:text-[14px] font-semibold transition ${
                  chartRange === 'week'
                    ? 'bg-white text-[#0284C7] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                7 ngày qua
              </button>
              <button
                type="button"
                onClick={() => setChartRange('month')}
                className={`px-3 py-1 lg:px-3.5 lg:py-1.5 rounded-lg text-xs lg:text-[14px] font-semibold transition ${
                  chartRange === 'month'
                    ? 'bg-white text-[#0284C7] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                30 ngày qua
              </button>
            </div>
          </div>

          <div className="h-64 lg:h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: isDesktop ? 13.5 : 11, fill: '#64748B' }} />
                <YAxis
                  tick={{ fontSize: isDesktop ? 13.5 : 11, fill: '#64748B' }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value: number) => formatVND(value)}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    fontSize: isDesktop ? '14px' : '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: isDesktop ? '13.5px' : '12px' }} />
                <Bar dataKey="revenue" name="Doanh thu" fill="#0284C7" radius={[6, 6, 0, 0]} />
                <Bar dataKey="profit" name="Lợi nhuận" fill="#16A34A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Sellers */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-7 lg:py-6 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-5 h-5 lg:w-6 lg:h-6 text-[#0284C7]" />
            <h2 className="font-bold text-[#0F172A] lg:text-[19px]">Top mặt hàng bán chạy</h2>
          </div>

          {topSellers.length === 0 ? (
            <p className="text-sm lg:text-[15.5px] text-slate-400 text-center py-10">Chưa có dữ liệu bán hàng.</p>
          ) : (
            <div className="space-y-3 lg:space-y-4">
              {topSellers.map((item, idx) => (
                <div
                  key={item.name}
                  className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 last:border-0 last:pb-0"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 lg:w-7 lg:h-7 rounded-lg text-xs lg:text-[14px] font-bold flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm lg:text-[15.5px] font-semibold text-[#0F172A] leading-snug">
                        {item.name}
                      </div>
                      <div className="text-xs lg:text-[14px] text-slate-500">Đã bán: {formatNumber(item.qty)}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm lg:text-[15.5px] font-bold text-[#0284C7]">{formatVND(item.revenue)}</div>
                    <div className="text-[11px] lg:text-[13.5px] font-medium text-[#16A34A]">
                      +{formatVND(item.profit)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
