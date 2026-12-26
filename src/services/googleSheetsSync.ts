import { ErpiDatabase } from '../types/erpi';
import { formatDateTimeVN } from '../utils/format';

export interface TwoWaySyncPayload {
  meta: {
    action: 'SYNC_TWO_WAY';
    lastSyncTimestamp: number;
    shopName: string;
    source: 'ERPI_CLIENT';
  };
  sheets: {
    Kho_Vat_Tu: Array<Record<string, unknown>>;
    Lap_Rap_BOM: Array<Record<string, unknown>>;
    Don_Hang: Array<Record<string, unknown>>;
  };
}

let pushTimer: number | null = null;

export function buildTwoWaySyncPayload(db: ErpiDatabase): TwoWaySyncPayload {
  const now = Date.now();
  return {
    meta: {
      action: 'SYNC_TWO_WAY',
      lastSyncTimestamp: now,
      shopName: db.settings.shopName,
      source: 'ERPI_CLIENT',
    },
    sheets: {
      Kho_Vat_Tu: db.batches.map((b) => {
        const p = db.products.find((x) => x.id === b.productId);
        const cat = p ? db.categories.find((c) => c.id === p.categoryId) : undefined;
        const sup = db.suppliers.find((s) => s.id === b.supplierId);
        return {
          id: b.id,
          updatedAt: b.updatedAt || new Date(b.receivedDate).getTime() || now,
          deleted: Boolean(b.deleted),
          lotCode: b.batchCode,
          name: p?.name || '',
          category: cat?.name || 'Vật tư chính',
          supplier: sup?.name || '',
          quantity: b.remainingQty,
          minStock: p?.lowStockThreshold ?? 3,
          unitCost: b.unitCost,
          totalValue: Math.round(b.remainingQty * b.unitCost),
        };
      }),
      Lap_Rap_BOM: db.finishedGoods.map((fg) => ({
        id: fg.id,
        updatedAt: fg.updatedAt || new Date(fg.assembledDate).getTime() || now,
        deleted: Boolean(fg.deleted),
        productCode: fg.serialCode,
        productName: fg.name,
        quantity: fg.remainingQty,
        materialCost: fg.materialCostPerUnit,
        consumableFee: fg.flatFeePerUnit,
        unitCost: fg.unitCogs,
        suggestedPrice: fg.suggestedPrice,
        warrantyMonths: fg.warrantyMonths,
        note: fg.note || '',
      })),
      Don_Hang: db.orders.map((o) => ({
        id: o.id,
        updatedAt: o.updatedAt || new Date(o.orderDate).getTime() || now,
        deleted: Boolean(o.deleted),
        orderCode: o.orderCode,
        createdAt: formatDateTimeVN(o.orderDate),
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        shippingAddress: o.customerAddress,
        itemsSummary: o.items.map((i) => `${i.qty}x ${i.name}`).join('; '),
        carrier: o.carrier,
        trackingCode: o.trackingCode || '',
        productRevenue: Math.max(0, o.goodsTotal - o.discount),
        shippingFee: o.shippingFee,
        discount: o.discount,
        totalCod: o.totalCollect,
        cogs: o.totalCogs,
        netProfit: o.netProfit,
        Thoi_Han_Bao_Hanh: o.warrantyMonths ?? 0,
        note: o.note || '',
      })),
    },
  };
}

export async function pushChangesToSheets(
  webhookUrl: string,
  db: ErpiDatabase
): Promise<boolean> {
  const url = webhookUrl.trim();
  if (!url) return false;
  try {
    const payload = buildTwoWaySyncPayload(db);
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    return true;
  } catch (err) {
    console.warn('Google Sheets push failed:', err);
    return false;
  }
}

export function schedulePushToSheets(
  webhookUrl: string,
  db: ErpiDatabase,
  onSynced?: () => void
): void {
  if (!webhookUrl.trim()) return;
  if (pushTimer) window.clearTimeout(pushTimer);
  pushTimer = window.setTimeout(async () => {
    const ok = await pushChangesToSheets(webhookUrl, db);
    if (ok && onSynced) onSynced();
  }, 800);
}

export async function pullChangesFromSheets(
  webhookUrl: string,
  currentDb: ErpiDatabase
): Promise<{ updatedDb: ErpiDatabase; changedCount: number }> {
  const url = webhookUrl.trim();
  if (!url) return { updatedDb: currentDb, changedCount: 0 };

  try {
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}action=PULL_CHANGES&_t=${Date.now()}`, {
      method: 'GET',
    });
    if (!res.ok) return { updatedDb: currentDb, changedCount: 0 };

    const json = (await res.json()) as {
      ok?: boolean;
      sheets?: {
        Kho_Vat_Tu?: Array<Record<string, unknown>>;
        Lap_Rap_BOM?: Array<Record<string, unknown>>;
        Don_Hang?: Array<Record<string, unknown>>;
      };
    };
    if (!json || !json.ok || !json.sheets) {
      return { updatedDb: currentDb, changedCount: 0 };
    }

    let changedCount = 0;

    // 1. Merge Kho_Vat_Tu updates onto existing batches
    const sheetBatches = new Map<string, Record<string, unknown>>();
    for (const r of json.sheets.Kho_Vat_Tu || []) {
      if (r && r.id) sheetBatches.set(String(r.id), r);
    }

    const nextBatches = currentDb.batches
      .filter((b) => {
        const remote = sheetBatches.get(b.id);
        if (!remote) return true;
        const remoteTs = Number(remote.updatedAt || 0);
        const localTs = b.updatedAt || new Date(b.receivedDate).getTime() || 0;
        if (remoteTs > localTs && (remote.deleted === true || remote.deleted === 'TRUE')) {
          changedCount += 1;
          return false;
        }
        return true;
      })
      .map((b) => {
        const remote = sheetBatches.get(b.id);
        if (!remote) return b;
        const remoteTs = Number(remote.updatedAt || 0);
        const localTs = b.updatedAt || new Date(b.receivedDate).getTime() || 0;
        if (remoteTs > localTs) {
          changedCount += 1;
          const nextQty = Number(remote.quantity);
          const nextCost = Number(remote.unitCost);
          return {
            ...b,
            remainingQty: Number.isFinite(nextQty) ? Math.max(0, nextQty) : b.remainingQty,
            unitCost: Number.isFinite(nextCost) ? Math.max(0, nextCost) : b.unitCost,
            updatedAt: remoteTs,
          };
        }
        return b;
      });

    // 2. Merge Lap_Rap_BOM updates onto existing finishedGoods
    const sheetBoms = new Map<string, Record<string, unknown>>();
    for (const r of json.sheets.Lap_Rap_BOM || []) {
      if (r && r.id) sheetBoms.set(String(r.id), r);
    }

    const nextFinishedGoods = currentDb.finishedGoods
      .filter((fg) => {
        const remote = sheetBoms.get(fg.id);
        if (!remote) return true;
        const remoteTs = Number(remote.updatedAt || 0);
        const localTs = fg.updatedAt || new Date(fg.assembledDate).getTime() || 0;
        if (remoteTs > localTs && (remote.deleted === true || remote.deleted === 'TRUE')) {
          changedCount += 1;
          return false;
        }
        return true;
      })
      .map((fg) => {
        const remote = sheetBoms.get(fg.id);
        if (!remote) return fg;
        const remoteTs = Number(remote.updatedAt || 0);
        const localTs = fg.updatedAt || new Date(fg.assembledDate).getTime() || 0;
        if (remoteTs > localTs) {
          changedCount += 1;
          const nextQty = Number(remote.quantity);
          const nextPrice = Number(remote.suggestedPrice);
          return {
            ...fg,
            name: remote.productName ? String(remote.productName) : fg.name,
            remainingQty: Number.isFinite(nextQty) ? Math.max(0, nextQty) : fg.remainingQty,
            suggestedPrice: Number.isFinite(nextPrice) ? Math.max(0, nextPrice) : fg.suggestedPrice,
            note: remote.note !== undefined ? String(remote.note) : fg.note,
            updatedAt: remoteTs,
          };
        }
        return fg;
      });

    // 3. Merge Don_Hang updates onto existing orders
    const sheetOrders = new Map<string, Record<string, unknown>>();
    for (const r of json.sheets.Don_Hang || []) {
      if (r && r.id) sheetOrders.set(String(r.id), r);
    }

    const nextOrders = currentDb.orders
      .filter((o) => {
        const remote = sheetOrders.get(o.id);
        if (!remote) return true;
        const remoteTs = Number(remote.updatedAt || 0);
        const localTs = o.updatedAt || new Date(o.orderDate).getTime() || 0;
        if (remoteTs > localTs && (remote.deleted === true || remote.deleted === 'TRUE')) {
          changedCount += 1;
          return false;
        }
        return true;
      })
      .map((o) => {
        const remote = sheetOrders.get(o.id);
        if (!remote) return o;
        const remoteTs = Number(remote.updatedAt || 0);
        const localTs = o.updatedAt || new Date(o.orderDate).getTime() || 0;
        if (remoteTs > localTs) {
          changedCount += 1;
          return {
            ...o,
            customerName: remote.customerName ? String(remote.customerName) : o.customerName,
            customerPhone: remote.customerPhone ? String(remote.customerPhone) : o.customerPhone,
            customerAddress: remote.shippingAddress
              ? String(remote.shippingAddress)
              : o.customerAddress,
            trackingCode:
              remote.trackingCode !== undefined ? String(remote.trackingCode) : o.trackingCode,
            note: remote.note !== undefined ? String(remote.note) : o.note,
            updatedAt: remoteTs,
          };
        }
        return o;
      });

    if (changedCount === 0) {
      return { updatedDb: currentDb, changedCount: 0 };
    }

    return {
      updatedDb: {
        ...currentDb,
        batches: nextBatches,
        finishedGoods: nextFinishedGoods,
        orders: nextOrders,
      },
      changedCount,
    };
  } catch {
    return { updatedDb: currentDb, changedCount: 0 };
  }
}
