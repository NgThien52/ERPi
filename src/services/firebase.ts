import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User,
  Auth,
} from 'firebase/auth';
import {
  getDatabase,
  ref,
  onValue,
  set,
  get,
  remove,
  update,
  runTransaction,
  Database,
  goOnline,
  goOffline,
  serverTimestamp,
} from 'firebase/database';
import { ErpiDatabase, PublicWarrantyRecord } from '../types/erpi';
import { SecurityConfig } from '../security/lockLayer2';
import { DailySnapshot } from '../storage/snapshotManager';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const OWNER_EMAIL = (import.meta.env.VITE_OWNER_EMAIL || '').trim().toLowerCase();

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.databaseURL && firebaseConfig.projectId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Database | null = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);
  goOnline(db);
  getRedirectResult(auth).catch(() => {});
}

async function enforceOwnerEmailIfConfigured(user: User): Promise<User> {
  if (OWNER_EMAIL && user.email?.toLowerCase() !== OWNER_EMAIL) {
    if (auth) await signOut(auth);
    throw new Error(`Tài khoản ${user.email} không có quyền truy cập hệ thống ERPi.`);
  }
  return user;
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth) {
    throw new Error('Firebase chưa được cấu hình. Đang dùng lưu trữ cục bộ.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(auth, provider);
    return enforceOwnerEmailIfConfigured(result.user);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
      throw new Error('Đang chuyển hướng sang trang đăng nhập Google...');
    }
    throw err;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  if (!auth) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return enforceOwnerEmailIfConfigured(result.user);
}

export async function registerWithEmail(email: string, password: string): Promise<User> {
  if (!auth) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  return enforceOwnerEmailIfConfigured(result.user);
}

export async function signOutGoogle(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export function subscribeErpiData(
  uid: string,
  onData: (data: ErpiDatabase | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || !uid) return () => {};
  const rootRef = ref(db, `erpi_private/${uid}`);
  return onValue(
    rootRef,
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.val() as ErpiDatabase) : null);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function saveFullErpiData(uid: string, data: ErpiDatabase): Promise<void> {
  if (!db || !uid) return;
  await set(ref(db, `erpi_private/${uid}`), data);
}

export async function savePartialErpiData(
  uid: string,
  patch: Partial<ErpiDatabase>
): Promise<void> {
  if (!db || !uid) return;
  await update(ref(db, `erpi_private/${uid}`), patch);
}

/**
 * Tối ưu vòng đời kết nối Firebase cho quy mô 10.000+ người dùng:
 * Tự ngắt kết nối (goOffline) sau 60 giây ẩn tab/app, và kết nối lại (goOnline) khi quay lại.
 */
export function initFirebaseLifecycle(): () => void {
  if (!db || typeof document === 'undefined') return () => {};
  let idleTimer: number | null = null;

  const handleVisibility = () => {
    if (!db) return;
    if (document.hidden) {
      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        if (db && document.hidden) {
          goOffline(db);
        }
      }, 60_000);
    } else {
      if (idleTimer) {
        window.clearTimeout(idleTimer);
        idleTimer = null;
      }
      goOnline(db);
    }
  };

  document.addEventListener('visibilitychange', handleVisibility);
  return () => {
    if (idleTimer) window.clearTimeout(idleTimer);
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}

export async function saveSecurityConfigRemote(
  uid: string,
  securityConfig: SecurityConfig
): Promise<void> {
  if (!db || !uid) return;
  await set(ref(db, `erpi_private/${uid}/securityConfig`), securityConfig);
}

export async function saveSnapshotRemote(
  uid: string,
  snapshot: DailySnapshot
): Promise<void> {
  if (!db || !uid) return;
  const id = snapshot.snapshotId || snapshot.dateKey;
  await set(ref(db, `erpi_snapshots/${uid}/${id}`), snapshot);
}

export async function deleteSnapshotRemote(uid: string, snapshotId: string): Promise<void> {
  if (!db || !uid || !snapshotId) return;
  await remove(ref(db, `erpi_snapshots/${uid}/${snapshotId}`));
}

export async function listSnapshotsRemote(uid: string): Promise<DailySnapshot[]> {
  if (!db || !uid) return [];
  const snap = await get(ref(db, `erpi_snapshots/${uid}`));
  if (!snap.exists()) return [];
  const val = snap.val() as Record<string, DailySnapshot>;
  return Object.values(val).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

/**
 * Giao dịch nguyên tử (runTransaction) để trừ/cộng tồn kho an toàn tuyệt đối khi đồng bộ nhiều thiết bị
 */
export async function runStockTransaction(
  path: string,
  delta: number
): Promise<{ committed: boolean; newValue: number }> {
  if (!db) {
    return { committed: true, newValue: delta };
  }
  const targetRef = ref(db, path);
  const res = await runTransaction(targetRef, (currentVal: number | null) => {
    const cur = typeof currentVal === 'number' ? currentVal : 0;
    const next = cur + delta;
    if (next < 0) {
      return;
    }
    return next;
  });
  return {
    committed: res.committed,
    newValue: typeof res.snapshot.val() === 'number' ? res.snapshot.val() : 0,
  };
}

/**
 * Đẩy thông số bảo hành công khai sang /public/warranty/{serialCode}
 */
export async function publishPublicWarranty(record: PublicWarrantyRecord): Promise<void> {
  if (!db) return;
  const safeKey = record.serialCode.replace(/[.#$/[\]]/g, '_');
  await set(ref(db, `public/warranty/${safeKey}`), {
    ...record,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Đồng bộ bảng giá bán lẻ công khai sang NTT Store (/public/ntt_store_prices)
 */
export async function syncPricesToNttStore(
  priceList: Array<{ sku: string; name: string; unit: string; price: number; inStock: number }>
): Promise<void> {
  if (!db) return;
  await set(ref(db, 'public/ntt_store_prices'), {
    syncedAt: new Date().toISOString(),
    items: priceList,
  });
}
