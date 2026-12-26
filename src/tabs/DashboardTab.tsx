import React, { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  Wallet,
  Boxes,
  AlertTriangle,
  Award,
  ArrowRight,
  CalendarRange,
  Percent,
  Layers,
  Truck,
  Activity,
  FileSpreadsheet,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useErpi } from '../context/ErpiContext';
import { useAnimatedNumber } from '../utils/motionEngine';
import { formatDateTimeVN, formatNumber, formatVND } from '../utils/format';
import { exportFullErpiExcel } from '../utils/excelExporter';
import {
  ChartBucket,
  ChartRange,
  computeChartSeries,
  computeDashboardSummary,
} from '../utils/analyticsEngine';

interface DashboardTabProps {
  onQuickInbound: (productId: string) => void;
}

type SeriesKey = 'revenue' | 'cogs' | 'operatingCost' | 'netProfit';

const SERIES_META: { key: SeriesKey; label: string; color: string }[] = [
  { key: 'revenue', label: 'Doanh thu thuần', color: '#1D4ED8' },
  { key: 'cogs', label: 'Giá vốn hàng bán', color: '#475569' },
  { key: 'operatingCost', label: 'Tiêu hao & phụ phí', color: '#B45309' },
  { key: 'netProfit', label: 'Lợi nhuận ròng', color: '#0284C7' },
];

const RANGE_OPTIONS: { id: ChartRange; label: string }[] = [
  { id: '7d', label: '7 ngày qua' },
  { id: '30d', label: '30 ngày qua' },
  { id: '1y', label: '1 năm qua' },
  { id: 'all_time', label: 'Từ lúc có doanh thu' },
];

export const DashboardTab: React.FC<DashboardTabProps> = ({ onQuickInbound }) => {
  const { db } = useErpi();
  const [chartRange, setChartRange] = useState<ChartRange>('7d');
  const [recentTab, setRecentTab] = useState<'orders' | 'stock'>('orders');
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    revenue: true,
    cogs: true,
    operatingCost: true,
    netProfit: true,
  });
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const summary = useMemo(() => computeDashboardSummary(db), [db]);
  const animRevenue = useAnimatedNumber(summary.kpi.totalRevenue, 350);
  const animNetProfit = useAnimatedNumber(summary.kpi.netProfit, 350);
  const animCapital = useAnimatedNumber(summary.kpi.totalInventoryCapital, 350);
  const animAvgOrder = useAnimatedNumber(summary.kpi.avgOrderValue, 350);
  const { buckets: chartData, hasOrders } = useMemo(
    () => computeChartSeries(db, chartRange),
    [db, chartRange]
  );

  const lowStockItems = useMemo(() => {
    return db.products
      .map((p) => {
        const prodBatches = db.batches.filter((b) => !b.deleted && b.productId === p.id);
        const stock = prodBatches.reduce((sum, b) => sum + b.remainingQty, 0);
        const customThresholds = prodBatches
          .map((b) => b.minStock)
          .filter((v): v is number => typeof v === 'number');
        const threshold =
          customThresholds.length > 0
            ? Math.max(...customThresholds)
            : p.lowStockThreshold ?? 3;
        return { product: p, stock, threshold };
      })
      .filter((item) => item.stock <= item.threshold)
      .sort((a, b) => a.stock - b.stock);
  }, [db.products, db.batches]);

  const topSellers = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
    for (const o of db.orders) {
      if (o.deleted || o.status === 'cancelled') continue;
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

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const totalChannelRev =
    summary.channelBreakdown.assembledRevenue + summary.channelBreakdown.retailRevenue;
  const assembledPct =
    totalChannelRev > 0
      ? Math.round((summary.channelBreakdown.assembledRevenue / totalChannelRev) * 100)
      : 0;
  const retailPct = totalChannelRev > 0 ? 100 - assembledPct : 0;

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Quick Export Toolbar */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => exportFullErpiExcel(db)}
          className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#1E293B] text-xs lg:text-[14px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition"
        >
          <FileSpreadsheet className="w-4 h-4 text-[#059669]" />
          Xuất Excel (.xlsx)
        </button>
      </div>

      {/* TẦNG 1: 4 KPI CARDS */}
      <div
        data-tour="kpi-cards"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-6"
      >
        {/* KPI 1: Doanh thu */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-6 lg:py-6 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs lg:text-[13px] font-semibold uppercase tracking-wider text-slate-500">
              Doanh thu thực nhận
            </span>
            <div className="w-9 h-9 lg:w-11 lg:h-11 rounded-xl bg-sky-50 text-[#1D4ED8] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
          </div>
          <div className="mt-3 text-2xl lg:text-[30px] lg:leading-tight font-extrabold text-[#0F172A]">
            {formatVND(animRevenue)}
          </div>
          <div className="mt-1 text-xs lg:text-[14px] text-slate-500">
            Tiền hàng thuần từ{' '}
            <span className="font-semibold text-slate-700">{summary.kpi.totalOrders}</span> đơn
          </div>
        </div>

        {/* KPI 2: Lợi nhuận ròng */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-6 lg:py-6 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs lg:text-[13px] font-semibold uppercase tracking-wider text-slate-500">
              Lợi nhuận ròng
            </span>
            <div
              className={`w-9 h-9 lg:w-11 lg:h-11 rounded-xl flex items-center justify-center shrink-0 ${
                summary.kpi.netProfit >= 0
                  ? 'bg-[#DCE6F7] text-[#0369A1]'
                  : 'bg-red-50 text-[#DC2626]'
              }`}
            >
              <Wallet className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
          </div>
          <div
            className={`mt-3 text-2xl lg:text-[30px] lg:leading-tight font-extrabold ${
              summary.kpi.netProfit >= 0 ? 'text-[#0369A1]' : 'text-[#DC2626]'
            }`}
          >
            {formatVND(animNetProfit)}
          </div>
          <div className="mt-1 text-xs lg:text-[14px] text-slate-500">
            Lãi gộp {formatVND(summary.kpi.grossProfit)} − Tiêu hao{' '}
            {formatVND(summary.kpi.totalConsumableCost)}
          </div>
        </div>

        {/* KPI 3: Tổng vốn đọng */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-6 lg:py-6 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs lg:text-[13px] font-semibold uppercase tracking-wider text-slate-500">
              Tổng vốn đọng trong kho
            </span>
            <div className="w-9 h-9 lg:w-11 lg:h-11 rounded-xl bg-amber-50 text-[#D97706] flex items-center justify-center shrink-0">
              <Boxes className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
          </div>
          <div className="mt-3 text-2xl lg:text-[30px] lg:leading-tight font-extrabold text-[#0F172A]">
            {formatVND(animCapital)}
          </div>
          <div className="mt-1 text-xs lg:text-[14px] text-slate-500">
            Vật tư: {formatVND(summary.kpi.rawMaterialCapital)} • Thành phẩm:{' '}
            {formatVND(summary.kpi.finishedProductCapital)}
          </div>
          {(summary.kpi.totalReceivable > 0 || summary.kpi.totalPayable > 0) && (
            <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="text-[#1D4ED8]">
                Phải thu: {formatVND(summary.kpi.totalReceivable)}
              </span>
              <span className="text-[#DC2626]">
                • Phải trả: {formatVND(summary.kpi.totalPayable)}
              </span>
            </div>
          )}
        </div>

        {/* KPI 4: Hiệu quả đơn hàng (MỚI) */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-6 lg:py-6 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs lg:text-[13px] font-semibold uppercase tracking-wider text-slate-500">
              Hiệu quả đơn hàng
            </span>
            <div className="w-9 h-9 lg:w-11 lg:h-11 rounded-xl bg-indigo-50 text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Percent className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
          </div>
          <div
            className={`mt-3 text-2xl lg:text-[30px] lg:leading-tight font-extrabold ${
              summary.kpi.netMarginPercent >= 0 ? 'text-[#1D4ED8]' : 'text-[#DC2626]'
            }`}
          >
            {summary.kpi.netMarginPercent}%
          </div>
          <div className="mt-1 text-xs lg:text-[14px] text-slate-500">
            Giá trị ĐH trung bình:{' '}
            <span className="font-semibold text-slate-700">
              {formatVND(animAvgOrder)}/đơn
            </span>
          </div>
        </div>
      </div>

      {/* TẦNG 2: CẢNH BÁO ĐỎ TỒN KHO THẤP */}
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
            {lowStockItems.map(({ product, stock, threshold }) => (
              <div
                key={product.id}
                className="bg-white border border-red-200 rounded-xl p-3 lg:p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs lg:text-[13px] font-mono font-bold text-[#DC2626]">
                    {product.sku}
                  </div>
                  <div className="text-sm lg:text-[15.5px] font-semibold text-[#0F172A]">
                    {product.name}
                  </div>
                  <div className="text-xs lg:text-[14px] text-slate-500 mt-0.5">
                    Còn <span className="font-bold text-[#DC2626]">{formatNumber(stock)}</span> /
                    ngưỡng {threshold} {product.baseUnit}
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

      {/* TẦNG 3: BIỂU ĐỒ TÀI CHÍNH 4 CỘT (65%) & TOP MẶT HÀNG BÁN CHẠY (35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,65%)_minmax(0,35%)] gap-4 lg:gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-7 lg:py-6 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2 flex-wrap">
              <CalendarRange className="w-5 h-5 lg:w-6 lg:h-6 text-[#1D4ED8]" />
              <h2 className="font-bold text-[#0F172A] lg:text-[19px]">
                Biểu đồ Tài chính 4 chỉ số
              </h2>
              {chartRange === 'all_time' && !hasOrders && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500">
                  Chưa phát sinh đơn hàng
                </span>
              )}
            </div>

            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 gap-0.5">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setChartRange(opt.id)}
                  className={`px-2.5 py-1 lg:px-3 lg:py-1.5 rounded-lg text-xs lg:text-[13.5px] font-semibold transition ${
                    chartRange === opt.id
                      ? 'bg-white text-[#1D4ED8] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 lg:h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#C8D1DE" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: isDesktop ? 13 : 11, fill: '#475569' }}
                />
                <YAxis
                  tick={{ fontSize: isDesktop ? 13 : 11, fill: '#475569' }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const b = payload[0].payload as ChartBucket;
                    const marginPct =
                      b.revenue > 0 ? Number(((b.netProfit / b.revenue) * 100).toFixed(1)) : 0;
                    return (
                      <div className="rounded-xl border border-[#BFC9D6] bg-[#EDF1F6] p-3 shadow-lg text-xs lg:text-[13.5px] space-y-1.5 min-w-[230px]">
                        <div className="font-bold text-[#1E293B] border-b border-slate-300 pb-1">
                          {b.label} ({b.rangeDetail})
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#1D4ED8] font-medium">Doanh thu thuần:</span>
                          <span className="font-bold">{formatVND(b.revenue)}</span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#475569] font-medium">Giá vốn hàng bán:</span>
                          <span className="font-bold">{formatVND(b.cogs)}</span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#B45309] font-medium">Tiêu hao &amp; phụ phí:</span>
                          <span className="font-bold">{formatVND(b.operatingCost)}</span>
                        </div>
                        <div className="flex justify-between gap-4 pt-1 border-t border-slate-300">
                          <span className="text-[#0369A1] font-semibold">Lợi nhuận ròng:</span>
                          <span className="font-extrabold text-[#0369A1]">
                            {formatVND(b.netProfit)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4 text-[11px] lg:text-xs text-slate-500">
                          <span>Số đơn: {b.orderCount}</span>
                          <span>Biên lợi nhuận: {marginPct}%</span>
                        </div>
                      </div>
                    );
                  }}
                />
                {visibleSeries.revenue && (
                  <Bar
                    dataKey="revenue"
                    name="Doanh thu thuần"
                    fill="#1D4ED8"
                    radius={[4, 4, 0, 0]}
                  />
                )}
                {visibleSeries.cogs && (
                  <Bar
                    dataKey="cogs"
                    name="Giá vốn hàng bán"
                    fill="#475569"
                    radius={[4, 4, 0, 0]}
                  />
                )}
                {visibleSeries.operatingCost && (
                  <Bar
                    dataKey="operatingCost"
                    name="Tiêu hao & phụ phí"
                    fill="#B45309"
                    radius={[4, 4, 0, 0]}
                  />
                )}
                {visibleSeries.netProfit && (
                  <Bar
                    dataKey="netProfit"
                    name="Lợi nhuận ròng"
                    fill="#0284C7"
                    radius={[4, 4, 0, 0]}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Interactive Clickable Legend */}
          <div className="mt-3 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-center gap-3">
            {SERIES_META.map((s) => {
              const active = visibleSeries[s.key];
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => toggleSeries(s.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs lg:text-[13.5px] font-semibold transition border ${
                    active
                      ? 'bg-slate-50 border-slate-200 text-[#1E293B]'
                      : 'bg-transparent border-transparent text-slate-400 line-through opacity-60'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-xs shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Top Sellers */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-7 lg:py-6 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-5 h-5 lg:w-6 lg:h-6 text-[#1D4ED8]" />
            <h2 className="font-bold text-[#0F172A] lg:text-[19px]">Top mặt hàng bán chạy</h2>
          </div>

          {topSellers.length === 0 ? (
            <p className="text-sm lg:text-[15.5px] text-slate-400 text-center py-10">
              Chưa có dữ liệu bán hàng.
            </p>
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
                      <div className="text-xs lg:text-[14px] text-slate-500">
                        Đã bán: {formatNumber(item.qty)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm lg:text-[15.5px] font-bold text-[#1D4ED8]">
                      {formatVND(item.revenue)}
                    </div>
                    <div className="text-[11px] lg:text-[13.5px] font-medium text-[#0369A1]">
                      +{formatVND(item.profit)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* TẦNG 4: HÀNG 3 KHỐI PHÂN TÍCH VẬN HÀNH CHUYÊN SÂU */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
        {/* Khối 4.1: Cơ cấu Doanh thu & Lãi theo Loại hình */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-6 lg:py-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="font-bold text-[#0F172A] lg:text-[18px]">
              Cơ cấu Doanh thu &amp; Lãi
            </h2>
          </div>

          <div className="space-y-2">
            <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden flex">
              {totalChannelRev > 0 && (
                <>
                  <div
                    className="h-full bg-[#1D4ED8] transition-all"
                    style={{ width: `${assembledPct}%` }}
                  />
                  <div
                    className="h-full bg-[#0284C7] transition-all"
                    style={{ width: `${retailPct}%` }}
                  />
                </>
              )}
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500 font-semibold">
              <span>Thành phẩm BOM ({assembledPct}%)</span>
              <span>Bán lẻ vật tư ({retailPct}%)</span>
            </div>
          </div>

          <div className="space-y-2.5 pt-1 text-xs lg:text-[14px]">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1D4ED8]" />
                <span className="font-semibold text-[#0F172A]">Thành phẩm lắp ráp</span>
              </div>
              <div className="text-right">
                <div className="font-bold text-[#1D4ED8]">
                  {formatVND(summary.channelBreakdown.assembledRevenue)}
                </div>
                <div className="text-[11px] lg:text-xs text-[#0369A1]">
                  Lãi: {formatVND(summary.channelBreakdown.assembledProfit)}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
                <span className="font-semibold text-[#0F172A]">Bán lẻ vật tư rời</span>
              </div>
              <div className="text-right">
                <div className="font-bold text-[#0F172A]">
                  {formatVND(summary.channelBreakdown.retailRevenue)}
                </div>
                <div className="text-[11px] lg:text-xs text-[#0369A1]">
                  Lãi: {formatVND(summary.channelBreakdown.retailProfit)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Khối 4.2: Thống kê Đơn vị vận chuyển & Thu hộ */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-6 lg:py-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="font-bold text-[#0F172A] lg:text-[18px]">
              Đơn vị vận chuyển &amp; Thu hộ
            </h2>
          </div>

          {summary.carrierStats.length === 0 ? (
            <p className="text-sm lg:text-[15px] text-slate-400 text-center py-8">
              Chưa phát sinh đơn vận chuyển.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs lg:text-[13px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                    <th className="py-2 pr-1.5">Đơn vị</th>
                    <th className="py-2 px-1 text-center">Đơn</th>
                    <th className="py-2 px-1.5 text-right">Tổng COD</th>
                    <th className="py-2 pl-1.5 text-right">Phí ship</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.carrierStats.map((c) => (
                    <tr key={c.carrier}>
                      <td className="py-2.5 pr-1.5 font-bold text-[#0F172A] whitespace-nowrap">{c.carrier}</td>
                      <td className="py-2.5 px-1 text-center font-semibold">{c.orderCount}</td>
                      <td className="py-2.5 px-1.5 text-right font-bold text-[#1D4ED8] whitespace-nowrap">
                        {formatVND(c.totalCod)}
                      </td>
                      <td className="py-2.5 pl-1.5 text-right text-slate-600 whitespace-nowrap">
                        {formatVND(c.totalShippingFee)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Khối 4.3: Hoạt động gần đây */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 lg:px-6 lg:py-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#1D4ED8]" />
              <h2 className="font-bold text-[#0F172A] lg:text-[18px]">Hoạt động gần đây</h2>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setRecentTab('orders')}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  recentTab === 'orders'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Đơn hàng mới nhất
              </button>
              <button
                type="button"
                onClick={() => setRecentTab('stock')}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  recentTab === 'stock'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Biến động kho
              </button>
            </div>
          </div>

          {recentTab === 'orders' ? (
            summary.recentOrders.length === 0 ? (
              <p className="text-sm lg:text-[15px] text-slate-400 text-center py-8">
                Chưa có đơn hàng nào.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs lg:text-[13.5px]">
                {summary.recentOrders.map((o) => (
                  <div key={o.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[#0F172A] truncate">
                        {o.orderCode} • {o.customerName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatDateTimeVN(o.orderDate)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-[#1D4ED8]">{formatVND(o.totalCollect)}</div>
                      <div
                        className={`text-[11px] font-semibold ${
                          o.netProfit >= 0 ? 'text-[#0369A1]' : 'text-[#DC2626]'
                        }`}
                      >
                        Lãi: {formatVND(o.netProfit)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : summary.recentStockLogs.length === 0 ? (
            <p className="text-sm lg:text-[15px] text-slate-400 text-center py-8">
              Chưa có biến động kho nào.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs lg:text-[13.5px]">
              {summary.recentStockLogs.map((ev) => (
                <div key={ev.id} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0F172A] truncate">{ev.title}</span>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {formatDateTimeVN(ev.timestamp)}
                    </span>
                  </div>
                  <div className="text-slate-600 truncate">{ev.detail}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
