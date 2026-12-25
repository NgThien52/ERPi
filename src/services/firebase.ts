import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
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
  runTransaction,
  Database,
  goOnline,
  serverTimestamp,
} from 'firebase/database';
import { ErpiDatabase, PublicWarrantyRecord } from '../types/erpi';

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
    throw new Error('Firebase chưa được cấu hình. Đang sử dụng Chế độ Kiểm thử (Mock Data).');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  if (OWNER_EMAIL && result.user.email?.toLowerCase() !== OWNER_EMAIL) {
    await signOut(auth);
    throw new Error(`Tài khoản ${result.user.email} không có quyền truy cập hệ thống ERPi.`);
  }
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export function subscribeErpiData(
  onData: (data: ErpiDatabase | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) return () => {};
  const rootRef = ref(db, 'erpi_private');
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

export async function saveFullErpiData(data: ErpiDatabase): Promise<void> {
  if (!db) return;
  await set(ref(db, 'erpi_private'), data);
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
      return; // Hủy giao dịch nếu tồn kho âm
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
