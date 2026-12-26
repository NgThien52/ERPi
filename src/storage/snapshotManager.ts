import { ErpiDatabase } from '../types/erpi';
import { idbDeleteSnapshots, idbListSnapshots, idbSaveSnapshot } from './indexedDbStore';

export type SnapshotTriggerSource = 'APP_OPEN' | 'MANUAL' | 'PRE_RESTORE' | 'AUTO_DAILY';

export const SNAPSHOT_RETENTION_DAYS = 7;
const SNAPSHOT_RETENTION_MS = SNAPSHOT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const MAX_SNAPSHOTS_KEPT = 30;

export interface DailySnapshot {
  snapshotId: string;
  dateKey: string; // Kept equal to snapshotId for backward compatibility
  createdAt: number;
  triggerSource: SnapshotTriggerSource;
  dataFingerprint: string;
  summary: {
    inventoryCount: number;
    bomCount: number;
    orderCount: number;
    totalRevenue: number;
  };
  payload: ErpiDatabase;
}

export type SessionSnapshotRecord = DailySnapshot;

/**
 * Deterministic fast FNV-1a fingerprint of business data to avoid duplicate APP_OPEN snapshots.
 */
export function computeDataFingerprint(db: ErpiDatabase): string {
  const source = JSON.stringify({
    products: db.products,
    batches: db.batches,
    overheads: db.overheads,
    bomTemplates: db.bomTemplates,
    finishedGoods: db.finishedGoods,
    orders: db.orders,
    settingsShop: db.settings.shopName,
  });
  let hash = 2166136261;
  for (let i = 0; i < source.length; i++) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fp_${(hash >>> 0).toString(16)}_${source.length}`;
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

  const tag = triggerSource === 'APP_OPEN' ? 'OPEN' : triggerSource;
  const snapshotId = `${baseDate}_${timeSuffix}_${tag}`;
  const { securityConfig: _sec, ...safePayload } = db;

  return {
    snapshotId,
    dateKey: snapshotId,
    createdAt: now.getTime(),
    triggerSource,
    dataFingerprint: computeDataFingerprint(db),
    summary: {
      inventoryCount: db.batches.filter((b) => !b.deleted).length,
      bomCount: db.finishedGoods.filter((f) => !f.deleted).length,
      orderCount: db.orders.filter((o) => !o.deleted).length,
      totalRevenue,
    },
    payload: safePayload as ErpiDatabase,
  };
}

export function pruneExpiredSnapshots(
  snapshots: DailySnapshot[],
  now = Date.now()
): { kept: DailySnapshot[]; removedIds: string[] } {
  const sorted = [...snapshots].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const kept: DailySnapshot[] = [];
  const removedIds: string[] = [];

  for (const snap of sorted) {
    const id = snap.snapshotId || snap.dateKey;
    const isExpired = snap.createdAt ? now - snap.createdAt > SNAPSHOT_RETENTION_MS : false;
    if (isExpired || kept.length >= MAX_SNAPSHOTS_KEPT) {
      removedIds.push(id);
    } else {
      kept.push(snap);
    }
  }

  return { kept, removedIds };
}

export async function saveSnapshotLocal(uid: string, snapshot: DailySnapshot): Promise<void> {
  await idbSaveSnapshot(uid, snapshot);
}

export async function listSnapshotsLocal(uid: string): Promise<DailySnapshot[]> {
  return idbListSnapshots<DailySnapshot>(uid);
}

export async function deleteSnapshotsLocal(uid: string, snapshotIds: string[]): Promise<void> {
  await idbDeleteSnapshots(uid, snapshotIds);
}
