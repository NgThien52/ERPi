import { ErpiDatabase, OrderDeliveryStatus } from '../types/erpi';
import { computeDashboardSummary } from './analyticsEngine';
import { pruneExcessAuditLogs } from './auditLogger';

export interface SystemIntegrityReport {
  checkedAt: number;
  repairedRecordsCount: number;
  financialConsistency: {
    dashboardNetRevenue: number;
    ordersSumNetRevenue: number;
    isMatched: boolean;
  };
  inventoryConsistency: {
    negativeStockLotIds: string[];
    unlinkedDefectiveIds: string[];
  };
}

function safeNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Tự động vá lỗi tương thích ngược dữ liệu (chuẩn hóa trường thiếu, số NaN/âm).
 */
export function sanitizeLegacyData(raw: ErpiDatabase): {
  db: ErpiDatabase;
  repairedCount: number;
} {
  let repairedCount = 0;

  const products = Array.isArray(raw.products) ? raw.products : [];
  const productMap = new Map(products.map((p) => [p.id, p]));

  const batches = (Array.isArray(raw.batches) ? raw.batches : []).map((b) => {
    const prod = productMap.get(b.productId);
    let changed = false;
    const rem = Math.max(0, safeNum(b.remainingQty, 0));
    if (rem !== b.remainingQty) changed = true;
    const unitCost = Math.max(0, safeNum(b.unitCost, 0));
    if (unitCost !== b.unitCost) changed = true;
    const minStock =
      typeof b.minStock === 'number' && Number.isFinite(b.minStock)
        ? b.minStock
        : prod?.lowStockThreshold ?? 3;
    if (b.minStock === undefined) changed = true;
    if (changed) repairedCount += 1;
    return {
      ...b,
      remainingQty: rem,
      unitCost,
      minStock,
    };
  });

  const finishedGoods = (Array.isArray(raw.finishedGoods) ? raw.finishedGoods : []).map((fg) => {
    const rem = Math.max(0, safeNum(fg.remainingQty, 0));
    if (rem !== fg.remainingQty) repairedCount += 1;
    return {
      ...fg,
      remainingQty: rem,
      unitCogs: Math.max(0, safeNum(fg.unitCogs, 0)),
      suggestedPrice: Math.max(0, safeNum(fg.suggestedPrice, 0)),
    };
  });

  const orders = (Array.isArray(raw.orders) ? raw.orders : []).map((o) => {
    let changed = false;
    const goodsTotal = Math.max(0, safeNum(o.goodsTotal, 0));
    const discount = Math.max(0, safeNum(o.discount, 0));
    const shippingFee = Math.max(0, safeNum(o.shippingFee, 0));
    const depositAmount = Math.max(0, safeNum(o.depositAmount, 0));
    const returnShippingLoss = Math.max(0, safeNum(o.returnShippingLoss, 0));
    const totalCollect = Math.max(0, goodsTotal - discount) + shippingFee;
    const remainingCod =
      typeof o.remainingCod === 'number' && Number.isFinite(o.remainingCod)
        ? Math.max(0, o.remainingCod)
        : Math.max(0, totalCollect - depositAmount);
    const deliveryStatus: OrderDeliveryStatus =
      o.deliveryStatus ||
      (o.status === 'cancelled'
        ? 'RETURNED'
        : o.status === 'shipping'
          ? 'SHIPPING'
          : 'DELIVERED');
    const warrantyMonths = Math.max(0, safeNum(o.warrantyMonths, 0));

    if (
      o.depositAmount === undefined ||
      o.deliveryStatus === undefined ||
      o.remainingCod === undefined
    ) {
      changed = true;
    }
    if (changed) repairedCount += 1;

    return {
      ...o,
      goodsTotal,
      discount,
      shippingFee,
      depositAmount,
      returnShippingLoss,
      totalCollect,
      remainingCod,
      deliveryStatus,
      warrantyMonths,
    };
  });

  const sanitized: ErpiDatabase = {
    ...raw,
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    suppliers: Array.isArray(raw.suppliers) ? raw.suppliers : [],
    products,
    batches,
    overheads: Array.isArray(raw.overheads) ? raw.overheads : [],
    bomTemplates: Array.isArray(raw.bomTemplates) ? raw.bomTemplates : [],
    finishedGoods,
    orders,
    warrantyClaims: Array.isArray(raw.warrantyClaims) ? raw.warrantyClaims : [],
    operatingLedger: Array.isArray(raw.operatingLedger) ? raw.operatingLedger : [],
    defectiveItems: Array.isArray(raw.defectiveItems) ? raw.defectiveItems : [],
    debtLedger: Array.isArray(raw.debtLedger) ? raw.debtLedger : [],
    logs: pruneExcessAuditLogs(Array.isArray(raw.logs) ? raw.logs : []),
  };

  return { db: sanitized, repairedCount };
}

/**
 * Kiểm tra toàn vẹn dữ liệu chéo giữa Tổng quan, Đơn hàng, Kho và Hàng lỗi NCC.
 */
export function verifySystemIntegrity(raw: ErpiDatabase): SystemIntegrityReport {
  const { db, repairedCount } = sanitizeLegacyData(raw);
  const summary = computeDashboardSummary(db);

  const activeOrders = db.orders.filter(
    (o) => !o.deleted && o.status !== 'cancelled' && o.deliveryStatus !== 'RETURNED'
  );
  const orderRev = activeOrders.reduce(
    (s, o) => s + Math.max(0, o.goodsTotal - o.discount),
    0
  );
  const otherIncome = (db.operatingLedger || [])
    .filter((e) => !e.deleted && e.type === 'INCOME')
    .reduce((s, e) => s + e.amount, 0);
  const ordersSumNetRevenue = orderRev + otherIncome;

  const lotIdSet = new Set(db.batches.map((b) => b.id));
  const negativeStockLotIds = db.batches
    .filter((b) => b.remainingQty < 0)
    .map((b) => b.batchCode);
  const unlinkedDefectiveIds = (db.defectiveItems || [])
    .filter((d) => !lotIdSet.has(d.lotId))
    .map((d) => d.id);

  return {
    checkedAt: Date.now(),
    repairedRecordsCount: repairedCount,
    financialConsistency: {
      dashboardNetRevenue: summary.kpi.totalRevenue,
      ordersSumNetRevenue,
      isMatched: summary.kpi.totalRevenue === ordersSumNetRevenue,
    },
    inventoryConsistency: {
      negativeStockLotIds,
      unlinkedDefectiveIds,
    },
  };
}
