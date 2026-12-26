import { ErpiDatabase } from '../types/erpi';

export const TRASH_RETENTION_DAYS = 30;
const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export interface SoftDeletable {
  deleted?: boolean;
  deletedAt?: number;
  deletedReason?: string;
}

export interface TrashItemView {
  id: string;
  entityType: 'batch' | 'finished_good' | 'order';
  code: string;
  title: string;
  deletedAt: number;
  deletedReason: string;
  daysRemaining: number;
}

export function softDeleteRecord<T extends SoftDeletable>(record: T, reason: string): T {
  return {
    ...record,
    deleted: true,
    deletedAt: Date.now(),
    deletedReason: reason,
  };
}

export function restoreSoftDeletedRecord<T extends SoftDeletable>(record: T): T {
  const copy = { ...record };
  delete copy.deleted;
  delete copy.deletedAt;
  delete copy.deletedReason;
  return copy;
}

export function purgeExpiredTrash<T extends SoftDeletable>(
  records: T[],
  now = Date.now()
): { kept: T[]; purgedCount: number } {
  let purgedCount = 0;
  const kept = records.filter((r) => {
    if (!r.deleted) return true;
    const delAt = r.deletedAt || now;
    if (now - delAt > TRASH_RETENTION_MS) {
      purgedCount += 1;
      return false;
    }
    return true;
  });
  return { kept, purgedCount };
}

export function purgeExpiredTrashInDb(db: ErpiDatabase): {
  nextDb: ErpiDatabase;
  totalPurged: number;
} {
  const now = Date.now();
  const b = purgeExpiredTrash(db.batches, now);
  const f = purgeExpiredTrash(db.finishedGoods, now);
  const o = purgeExpiredTrash(db.orders, now);
  const totalPurged = b.purgedCount + f.purgedCount + o.purgedCount;

  if (totalPurged === 0) {
    return { nextDb: db, totalPurged: 0 };
  }

  return {
    nextDb: {
      ...db,
      batches: b.kept,
      finishedGoods: f.kept,
      orders: o.kept,
    },
    totalPurged,
  };
}

export function getTrashItems(db: ErpiDatabase): TrashItemView[] {
  const now = Date.now();
  const calcDays = (deletedAt?: number) => {
    if (!deletedAt) return TRASH_RETENTION_DAYS;
    const elapsedDays = Math.floor((now - deletedAt) / (24 * 60 * 60 * 1000));
    return Math.max(0, TRASH_RETENTION_DAYS - elapsedDays);
  };

  const items: TrashItemView[] = [];

  for (const b of db.batches) {
    if (!b.deleted) continue;
    const prod = db.products.find((p) => p.id === b.productId);
    items.push({
      id: b.id,
      entityType: 'batch',
      code: b.batchCode,
      title: `${prod?.name || 'Lô vật tư'} (Còn ${b.remainingQty})`,
      deletedAt: b.deletedAt || now,
      deletedReason: b.deletedReason || 'Không rõ lý do',
      daysRemaining: calcDays(b.deletedAt),
    });
  }

  for (const fg of db.finishedGoods) {
    if (!fg.deleted) continue;
    items.push({
      id: fg.id,
      entityType: 'finished_good',
      code: fg.serialCode,
      title: `${fg.name} (Còn ${fg.remainingQty}/${fg.quantity})`,
      deletedAt: fg.deletedAt || now,
      deletedReason: fg.deletedReason || 'Không rõ lý do',
      daysRemaining: calcDays(fg.deletedAt),
    });
  }

  for (const o of db.orders) {
    if (!o.deleted) continue;
    items.push({
      id: o.id,
      entityType: 'order',
      code: o.orderCode,
      title: `${o.customerName} (${o.totalCollect.toLocaleString('vi-VN')}đ)`,
      deletedAt: o.deletedAt || now,
      deletedReason: o.deletedReason || 'Không rõ lý do',
      daysRemaining: calcDays(o.deletedAt),
    });
  }

  return items.sort((a, b) => b.deletedAt - a.deletedAt);
}
