import { ErpiDatabase } from '../types/erpi';
import { idbListSnapshots, idbSaveSnapshot } from './indexedDbStore';

export type SnapshotTriggerSource = 'AUTO_DAILY' | 'PRE_RESTORE' | 'MANUAL';

export interface DailySnapshot {
  dateKey: string; // YYYY-MM-DD (or YYYY-MM-DD_HHMMSS for PRE_RESTORE/MANUAL)
  createdAt: number;
  triggerSource: SnapshotTriggerSource;
  summary: {
    inventoryCount: number;
    bomCount: number;
    orderCount: number;
    totalRevenue: number;
  };
  payload: ErpiDatabase;
}

export function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createSnapshotObject(
  db: ErpiDatabase,
  triggerSource: SnapshotTriggerSource
): DailySnapshot {
  const activeOrders = db.orders.filter((o) => !o.deleted && o.status !== 'cancelled');
  const totalRevenue = activeOrders.reduce(
    (sum, o) => sum + Math.max(0, o.goodsTotal - o.discount),
    0
  );

  const now = new Date();
  const baseDate = now.toISOString().slice(0, 10);
  const timeSuffix = `${String(now.getHours()).padStart(2, '0')}${String(
    now.getMinutes()
  ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;

  const dateKey =
    triggerSource === 'AUTO_DAILY' ? baseDate : `${baseDate}_${triggerSource}_${timeSuffix}`;

  const { securityConfig: _sec, ...safePayload } = db;

  return {
    dateKey,
    createdAt: now.getTime(),
    triggerSource,
    summary: {
      inventoryCount: db.batches.filter((b) => !b.deleted).length,
      bomCount: db.finishedGoods.filter((f) => !f.deleted).length,
      orderCount: db.orders.filter((o) => !o.deleted).length,
      totalRevenue,
    },
    payload: safePayload as ErpiDatabase,
  };
}

export async function saveSnapshotLocal(uid: string, snapshot: DailySnapshot): Promise<void> {
  await idbSaveSnapshot(uid, snapshot);
}

export async function listSnapshotsLocal(uid: string): Promise<DailySnapshot[]> {
  return idbListSnapshots<DailySnapshot>(uid);
}
