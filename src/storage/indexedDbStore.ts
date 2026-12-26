import { ErpiDatabase } from '../types/erpi';
import { pruneExcessAuditLogs } from '../utils/auditLogger';

const DB_NAME = 'erpi_persistent_db';
const DB_VERSION = 1;
const STORE_DATABASES = 'databases';
const STORE_SNAPSHOTS = 'snapshots';
const STORE_QUEUE = 'offline_queue';

export interface OfflineSyncItem {
  id: string;
  uid: string;
  timestamp: number;
  patch: Partial<ErpiDatabase>;
}

function openErpiIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DATABASES)) {
        db.createObjectStore(STORE_DATABASES, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbSaveDatabase(key: string, data: ErpiDatabase): Promise<void> {
  try {
    const sanitizedData: ErpiDatabase = {
      ...data,
      logs: pruneExcessAuditLogs(data.logs || []),
    };
    const db = await openErpiIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DATABASES, 'readwrite');
      tx.objectStore(STORE_DATABASES).put({ key, data: sanitizedData, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback handled by localStorage
  }
}

export async function idbLoadDatabase(key: string): Promise<ErpiDatabase | null> {
  try {
    const db = await openErpiIdb();
    const res = await new Promise<ErpiDatabase | null>((resolve, reject) => {
      const tx = db.transaction(STORE_DATABASES, 'readonly');
      const req = tx.objectStore(STORE_DATABASES).get(key);
      req.onsuccess = () => resolve(req.result ? (req.result.data as ErpiDatabase) : null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function idbSaveSnapshot<T extends { dateKey?: string; snapshotId?: string }>(
  uid: string,
  snapshot: T
): Promise<void> {
  try {
    const db = await openErpiIdb();
    const keyPart = snapshot.snapshotId || snapshot.dateKey || String(Date.now());
    const id = `${uid || 'local'}_${keyPart}`;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
      tx.objectStore(STORE_SNAPSHOTS).put({ ...snapshot, id, uid: uid || 'local' });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IDB errors
  }
}

export async function idbDeleteSnapshots(uid: string, snapshotIds: string[]): Promise<void> {
  if (snapshotIds.length === 0) return;
  try {
    const db = await openErpiIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
      const store = tx.objectStore(STORE_SNAPSHOTS);
      for (const sid of snapshotIds) {
        store.delete(`${uid || 'local'}_${sid}`);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IDB errors
  }
}

export async function idbListSnapshots<T>(uid: string): Promise<T[]> {
  try {
    const db = await openErpiIdb();
    const targetUid = uid || 'local';
    const res = await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
      const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as Array<T & { uid?: string; createdAt?: number }>;
        resolve(
          rows
            .filter((r) => r.uid === targetUid)
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        );
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return [];
  }
}

export async function idbEnqueueOfflineSync(item: OfflineSyncItem): Promise<void> {
  try {
    const db = await openErpiIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IDB errors
  }
}

export async function idbGetOfflineQueue(uid: string): Promise<OfflineSyncItem[]> {
  try {
    const db = await openErpiIdb();
    const res = await new Promise<OfflineSyncItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const items = (req.result || []) as OfflineSyncItem[];
        resolve(
          items
            .filter((i) => i.uid === uid)
            .sort((a, b) => a.timestamp - b.timestamp)
        );
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return [];
  }
}

export async function idbRemoveOfflineQueueItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    const db = await openErpiIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_QUEUE);
      for (const id of ids) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IDB errors
  }
}
