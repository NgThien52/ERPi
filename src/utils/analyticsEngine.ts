import { ErpiDatabase, SalesOrder } from '../types/erpi';

export type ChartRange = '7d' | '30d' | '1y' | 'all_time';

export interface ChartBucket {
  bucketKey: string;
  label: string;
  rangeDetail: string;
  revenue: number;
  cogs: number;
  operatingCost: number;
  netProfit: number;
  orderCount: number;
}

export interface CarrierStat {
  carrier: string;
  orderCount: number;
  totalCod: number;
  totalShippingFee: number;
}

export interface RecentStockEvent {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
  type: 'inbound' | 'assembly' | 'overhead';
}

export interface DashboardSummary {
  kpi: {
    totalRevenue: number;
    totalOrders: number;
    netProfit: number;
    grossProfit: number;
    totalConsumableCost: number;
    netMarginPercent: number;
    avgOrderValue: number;
    totalInventoryCapital: number;
    rawMaterialCapital: number;
    finishedProductCapital: number;
    totalReceivable: number;
    totalPayable: number;
  };
  channelBreakdown: {
    assembledRevenue: number;
    assembledProfit: number;
    retailRevenue: number;
    retailProfit: number;
  };
  carrierStats: CarrierStat[];
  recentOrders: SalesOrder[];
  recentStockLogs: RecentStockEvent[];
}

function fmtShortDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function fmtFullDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

export function computeDashboardSummary(db: ErpiDatabase): DashboardSummary {
  const activeBatches = db.batches.filter((b) => !b.deleted);
  const activeFinished = db.finishedGoods.filter((f) => !f.deleted);
  const allNonDeletedOrders = db.orders.filter((o) => !o.deleted);
  const activeOrders = allNonDeletedOrders.filter(
    (o) => o.status !== 'cancelled' && o.deliveryStatus !== 'RETURNED'
  );
  const returnedOrders = allNonDeletedOrders.filter(
    (o) => o.status === 'cancelled' || o.deliveryStatus === 'RETURNED'
  );
  const ledger = (db.operatingLedger || []).filter((e) => !e.deleted);
  const otherIncome = ledger
    .filter((e) => e.type === 'INCOME')
    .reduce((sum, e) => sum + e.amount, 0);
  const operatingExpenses = ledger
    .filter((e) => e.type === 'EXPENSE')
    .reduce((sum, e) => sum + e.amount, 0);
  const warrantyRepairCosts = (db.warrantyClaims || []).reduce(
    (sum, c) => sum + (c.repairCost || 0),
    0
  );
  const returnLossTotal = returnedOrders.reduce(
    (sum, o) => sum + (o.returnShippingLoss || 0),
    0
  );

  const orderRevenue = activeOrders.reduce(
    (sum, o) => sum + Math.max(0, o.goodsTotal - o.discount),
    0
  );
  const totalRevenue = orderRevenue + otherIncome;
  const grossProfit = activeOrders.reduce((sum, o) => sum + o.netProfit, 0);
  const totalConsumableCost = db.overheads.reduce((sum, ov) => sum + ov.amount, 0);
  const netProfit =
    grossProfit +
    otherIncome -
    totalConsumableCost -
    returnLossTotal -
    warrantyRepairCosts -
    operatingExpenses;
  const totalOrders = activeOrders.length;
  const netMarginPercent =
    totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0;
  const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;

  const rawMaterialCapital = activeBatches.reduce(
    (sum, b) => sum + b.remainingQty * b.unitCost,
    0
  );
  const finishedProductCapital = activeFinished.reduce(
    (sum, f) => sum + f.remainingQty * f.unitCogs,
    0
  );
  const totalInventoryCapital = rawMaterialCapital + finishedProductCapital;

  const debts = db.debtLedger || [];
  const totalReceivable = debts
    .filter((d) => d.direction === 'RECEIVABLE')
    .reduce((sum, d) => sum + d.remainingDebt, 0);
  const totalPayable = debts
    .filter((d) => d.direction === 'PAYABLE')
    .reduce((sum, d) => sum + d.remainingDebt, 0);

  // Channel breakdown (Assembled BOM vs Retail Materials)
  let assembledRevenue = 0;
  let assembledProfit = 0;
  let retailRevenue = 0;
  let retailProfit = 0;

  for (const o of activeOrders) {
    const orderScale = o.goodsTotal > 0 ? Math.max(0, o.goodsTotal - o.discount) / o.goodsTotal : 1;
    for (const item of o.items) {
      const rev = Math.round(item.unitPrice * item.qty * orderScale);
      const cogs = item.unitCogs * item.qty;
      const profit = rev - cogs;
      if (item.sourceType === 'finished_good') {
        assembledRevenue += rev;
        assembledProfit += profit;
      } else {
        retailRevenue += rev;
        retailProfit += profit;
      }
    }
  }

  // Carrier stats
  const carrierMap = new Map<string, CarrierStat>();
  for (const o of activeOrders) {
    const key = o.carrier || 'Khác';
    const cur = carrierMap.get(key) || {
      carrier: key,
      orderCount: 0,
      totalCod: 0,
      totalShippingFee: 0,
    };
    cur.orderCount += 1;
    cur.totalCod += o.totalCollect;
    cur.totalShippingFee += o.shippingFee;
    carrierMap.set(key, cur);
  }
  const carrierStats = Array.from(carrierMap.values()).sort(
    (a, b) => b.orderCount - a.orderCount || b.totalCod - a.totalCod
  );

  // Recent 5 orders
  const recentOrders = [...allNonDeletedOrders]
    .sort((a, b) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime())
    .slice(0, 5);

  // Recent 5 stock events (from batches + finishedGoods + overheads)
  const stockEvents: RecentStockEvent[] = [
    ...activeBatches.map((b) => {
      const p = db.products.find((x) => x.id === b.productId);
      return {
        id: b.id,
        timestamp: b.receivedDate,
        title: `Nhập lô ${b.batchCode}`,
        detail: `${p?.name || 'Vật tư'} (+${b.initialQty} ${p?.baseUnit || ''})`,
        type: 'inbound' as const,
      };
    }),
    ...activeFinished.map((f) => ({
      id: f.id,
      timestamp: f.assembledDate,
      title: `Xuất xưởng ${f.serialCode}`,
      detail: `${f.name} (+${f.quantity} bộ)`,
      type: 'assembly' as const,
    })),
    ...db.overheads.map((ov) => ({
      id: ov.id,
      timestamp: ov.date,
      title: `Tiêu hao: ${ov.title}`,
      detail: `${ov.category}`,
      type: 'overhead' as const,
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 5);

  return {
    kpi: {
      totalRevenue,
      totalOrders,
      netProfit,
      grossProfit,
      totalConsumableCost,
      netMarginPercent,
      avgOrderValue,
      totalInventoryCapital,
      rawMaterialCapital,
      finishedProductCapital,
      totalReceivable,
      totalPayable,
    },
    channelBreakdown: {
      assembledRevenue,
      assembledProfit,
      retailRevenue,
      retailProfit,
    },
    carrierStats,
    recentOrders,
    recentStockLogs: stockEvents,
  };
}

interface RawWindow {
  bucketKey: string;
  label: string;
  start: Date;
  end: Date;
}

function buildChartWindows(range: ChartRange, orders: SalesOrder[]): {
  windows: RawWindow[];
  hasOrders: boolean;
} {
  const now = new Date();
  const todayEnd = endOfDay(now);
  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  const hasOrders = activeOrders.length > 0;

  if (range === '7d') {
    const windows: RawWindow[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      windows.push({
        bucketKey: d.toISOString().slice(0, 10),
        label: fmtShortDate(d),
        start: startOfDay(d),
        end: endOfDay(d),
      });
    }
    return { windows, hasOrders };
  }

  if (range === '30d' || (range === 'all_time' && !hasOrders)) {
    const windows: RawWindow[] = [];
    for (let i = 5; i >= 0; i--) {
      const endD = new Date(now);
      endD.setDate(now.getDate() - i * 5);
      const startD = new Date(endD);
      startD.setDate(endD.getDate() - 4);
      windows.push({
        bucketKey: `${startD.toISOString().slice(0, 10)}_${endD.toISOString().slice(0, 10)}`,
        label: `${fmtShortDate(startD)}-${fmtShortDate(endD)}`,
        start: startOfDay(startD),
        end: endOfDay(endD),
      });
    }
    return { windows, hasOrders };
  }

  if (range === '1y') {
    const windows: RawWindow[] = [];
    for (let i = 11; i >= 0; i--) {
      const mStart = new Date(now.getFullYear(), now.getMonth() - i, 1, 0, 0, 0, 0);
      const mEnd = new Date(mStart.getFullYear(), mStart.getMonth() + 1, 0, 23, 59, 59, 999);
      const yy = String(mStart.getFullYear()).slice(-2);
      windows.push({
        bucketKey: `${mStart.getFullYear()}-${String(mStart.getMonth() + 1).padStart(2, '0')}`,
        label: `T${mStart.getMonth() + 1}/${yy}`,
        start: mStart,
        end: mEnd > todayEnd ? todayEnd : mEnd,
      });
    }
    return { windows, hasOrders };
  }

  // all_time with existing orders
  const sortedDates = activeOrders
    .filter((o) => Math.max(0, o.goodsTotal - o.discount) > 0)
    .map((o) => new Date(o.orderDate).getTime())
    .sort((a, b) => a - b);

  const firstMs = sortedDates[0] ?? now.getTime();
  const firstDate = startOfDay(new Date(firstMs));
  const totalDays = Math.max(
    1,
    Math.ceil((todayEnd.getTime() - firstDate.getTime()) / (24 * 60 * 60 * 1000))
  );

  const windows: RawWindow[] = [];

  if (totalDays <= 14) {
    for (let i = 0; i < totalDays; i++) {
      const d = new Date(firstDate);
      d.setDate(firstDate.getDate() + i);
      windows.push({
        bucketKey: d.toISOString().slice(0, 10),
        label: fmtShortDate(d),
        start: startOfDay(d),
        end: endOfDay(d),
      });
    }
    return { windows, hasOrders };
  }

  if (totalDays <= 90) {
    // Weekly buckets (7 days)
    let cursor = new Date(firstDate);
    while (cursor <= todayEnd) {
      const wStart = startOfDay(cursor);
      const wEndRaw = new Date(cursor);
      wEndRaw.setDate(cursor.getDate() + 6);
      const wEnd = wEndRaw > todayEnd ? todayEnd : endOfDay(wEndRaw);
      windows.push({
        bucketKey: wStart.toISOString().slice(0, 10),
        label: `${fmtShortDate(wStart)}-${fmtShortDate(wEnd)}`,
        start: wStart,
        end: wEnd,
      });
      cursor = new Date(cursor);
      cursor.setDate(cursor.getDate() + 7);
    }
    return { windows, hasOrders };
  }

  if (totalDays <= 730) {
    // Monthly buckets
    let cursor = new Date(firstDate.getFullYear(), firstDate.getMonth(), 1);
    while (cursor <= todayEnd) {
      const mStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 0, 0, 0, 0);
      const mEndRaw = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 23, 59, 59, 999);
      const mEnd = mEndRaw > todayEnd ? todayEnd : mEndRaw;
      const yy = String(mStart.getFullYear()).slice(-2);
      windows.push({
        bucketKey: `${mStart.getFullYear()}-${String(mStart.getMonth() + 1).padStart(2, '0')}`,
        label: `T${mStart.getMonth() + 1}/${yy}`,
        start: mStart,
        end: mEnd,
      });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
    return { windows, hasOrders };
  }

  // > 2 years: Quarterly buckets
  const startQ = Math.floor(firstDate.getMonth() / 3);
  let cursor = new Date(firstDate.getFullYear(), startQ * 3, 1);
  while (cursor <= todayEnd) {
    const qStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 0, 0, 0, 0);
    const qEndRaw = new Date(cursor.getFullYear(), cursor.getMonth() + 3, 0, 23, 59, 59, 999);
    const qEnd = qEndRaw > todayEnd ? todayEnd : qEndRaw;
    const qNum = Math.floor(qStart.getMonth() / 3) + 1;
    const yy = String(qStart.getFullYear()).slice(-2);
    windows.push({
      bucketKey: `${qStart.getFullYear()}-Q${qNum}`,
      label: `Q${qNum}/${yy}`,
      start: qStart,
      end: qEnd,
    });
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 3, 1);
  }
  return { windows, hasOrders };
}

export function computeChartSeries(
  db: ErpiDatabase,
  range: ChartRange
): { buckets: ChartBucket[]; hasOrders: boolean } {
  const activeOrders = db.orders.filter((o) => !o.deleted && o.status !== 'cancelled');
  const { windows, hasOrders } = buildChartWindows(range, activeOrders);

  const buckets: ChartBucket[] = windows.map((w) => {
    const sMs = w.start.getTime();
    const eMs = w.end.getTime();

    const winOrders = activeOrders.filter((o) => {
      const t = new Date(o.orderDate).getTime();
      return t >= sMs && t <= eMs;
    });
    const winOverheads = db.overheads.filter((ov) => {
      const t = new Date(ov.date).getTime();
      return t >= sMs && t <= eMs;
    });

    const revenue = winOrders.reduce(
      (sum, o) => sum + Math.max(0, o.goodsTotal - o.discount),
      0
    );
    const cogs = winOrders.reduce((sum, o) => sum + o.totalCogs, 0);
    const operatingCost = winOverheads.reduce((sum, ov) => sum + ov.amount, 0);
    const netProfit = revenue - cogs - operatingCost;

    return {
      bucketKey: w.bucketKey,
      label: w.label,
      rangeDetail: `${fmtFullDate(w.start)} - ${fmtFullDate(w.end)}`,
      revenue,
      cogs,
      operatingCost,
      netProfit,
      orderCount: winOrders.length,
    };
  });

  return { buckets, hasOrders };
}
