import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { User } from 'firebase/auth';
import {
  AppSettings,
  AssemblyComponentUsed,
  AuditAction,
  AuditLog,
  BomTemplate,
  CategoryItem,
  DebtLedgerRecord,
  DefectiveSupplierItem,
  DeliveryIssue,
  ErpiDatabase,
  FinishedGood,
  InventoryBatch,
  OperatingLedgerRecord,
  OrderDeliveryStatus,
  OrderLineItem,
  OverheadExpense,
  ProductCatalog,
  SalesOrder,
  Supplier,
  WarrantyClaimRecord,
} from '../types/erpi';
import { createDemoPresetData, createEmptyDatabase } from '../data/demoPreset';
import { createDefaultSettings } from '../config/defaultSettings';
import { AUDIT_LOG_POLICY, pruneExcessAuditLogs } from '../utils/auditLogger';
import { sanitizeLegacyData } from '../utils/dataIntegrityGuard';
import {
  initFirebaseLifecycle,
  isFirebaseConfigured,
  listSnapshotsRemote,
  deleteSnapshotRemote,
  publishPublicWarranty,
  registerWithEmail as firebaseRegisterWithEmail,
  runStockTransaction,
  saveFullErpiData,
  savePartialErpiData,
  saveSecurityConfigRemote,
  saveSnapshotRemote,
  signInWithEmail as firebaseSignInWithEmail,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuth,
  subscribeErpiData,
  syncPricesToNttStore,
} from '../services/firebase';
import {
  idbEnqueueOfflineSync,
  idbGetOfflineQueue,
  idbLoadDatabase,
  idbRemoveOfflineQueueItems,
  idbSaveDatabase,
} from '../storage/indexedDbStore';
import {
  computeDataFingerprint,
  createSnapshotObject,
  DailySnapshot,
  deleteSnapshotsLocal,
  listSnapshotsLocal,
  pruneExpiredSnapshots,
  saveSnapshotLocal,
} from '../storage/snapshotManager';
import {
  getTrashItems,
  purgeExpiredTrashInDb,
  restoreSoftDeletedRecord,
  softDeleteRecord,
  TrashItemView,
} from '../storage/recycleBinManager';
import {
  pullChangesFromSheets,
  pushChangesToSheets,
  schedulePushToSheets,
} from '../services/googleSheetsSync';
import {
  createDefaultSecurityConfig,
  createUpdatedPasscodeConfig,
  loadSecurityConfigLocal,
  PasscodeMode,
  saveSecurityConfigLocal,
  SecurityConfig,
  verifyLayer2Passcode,
} from '../security/lockLayer2';
import { enrollBiometric, verifyBiometric } from '../security/biometricAuth';
import { sendGoogleSheetsWebhook } from '../services/exportService';
import {
  addMonthsISO,
  generateBatchCode,
  generateId,
  generateOrderCode,
  hashPin,
  maskPhone,
} from '../utils/format';

const getRealStorageKey = (uid?: string | null) =>
  uid ? `erpi_real_db_${uid}` : 'erpi_real_db_v1';
const DEMO_SANDBOX_KEY = 'erpi_demo_sandbox_v1';
const DEMO_ACTIVE_KEY = 'erpi_demo_active_v1';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface ErpiContextValue {
  db: ErpiDatabase;
  isFirebaseReady: boolean;
  user: User | null;
  authLoading: boolean;
  isDemoMode: boolean;
  isUnlocked: boolean;
  securityConfig: SecurityConfig;
  toast: ToastMessage | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  loginGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string) => Promise<void>;
  logoutGoogle: () => Promise<void>;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  unlockApp: (pin: string) => Promise<boolean>;
  unlockWithBiometric: () => Promise<{ ok: boolean; error?: string }>;
  toggleBiometric: (enable: boolean) => Promise<{ ok: boolean; error?: string }>;
  updateLayer2Security: (mode: PasscodeMode, newPasscode: string, reason: string) => Promise<void>;
  updateAutoLockMinutes: (minutes: number) => Promise<void>;
  verifyPin: (pin: string) => Promise<boolean>;
  lockApp: () => void;
  updatePin: (newPin: string, reason: string) => Promise<void>;
  // Inventory
  addInboundBatch: (input: {
    productId: string;
    supplierId: string;
    purchaseQty: number;
    conversionFactor: number;
    totalCost: number;
    minStock?: number;
    isDebt?: boolean;
    paidAmount?: number;
    dueDate?: string;
    supplierRating: number;
    deliveryIssues: DeliveryIssue[];
    note?: string;
  }) => Promise<InventoryBatch>;
  adjustBatchStock: (batchId: string, actualQty: number, reason: string) => Promise<void>;
  reportDefectiveBatchItem: (lotId: string, defectQty: number, defectReason: string) => Promise<void>;
  resolveDefectiveItem: (defectiveId: string, resolution: 'EXCHANGED' | 'REFUNDED') => Promise<void>;
  updateInboundBatch: (
    id: string,
    patch: Partial<Pick<InventoryBatch, 'remainingQty' | 'minStock' | 'totalCost' | 'unitCost' | 'note'>>,
    reason: string
  ) => Promise<void>;
  deleteInboundBatch: (id: string, reason: string) => Promise<void>;
  // Overhead
  addOverhead: (input: Omit<OverheadExpense, 'id'>) => Promise<void>;
  deleteOverhead: (id: string, reason: string) => Promise<void>;
  // Assembly
  createAssembly: (input: {
    name: string;
    skuPrefix: string;
    quantity: number;
    components: AssemblyComponentUsed[];
    flatFeePerUnit: number;
    suggestedPrice: number;
    warrantyMonths: number;
    note?: string;
  }) => Promise<FinishedGood>;
  updateFinishedGood: (
    id: string,
    patch: Partial<Pick<FinishedGood, 'name' | 'remainingQty' | 'suggestedPrice' | 'warrantyMonths' | 'note'>>,
    reason: string
  ) => Promise<void>;
  deleteFinishedGood: (id: string, reason: string, restoreMaterials?: boolean) => Promise<void>;
  // Orders
  createOrder: (input: {
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    items: OrderLineItem[];
    shippingFee: number;
    discount: number;
    depositAmount?: number;
    isDebt?: boolean;
    dueDate?: string;
    carrier: SalesOrder['carrier'];
    trackingCode: string;
    status: SalesOrder['status'];
    deliveryStatus?: OrderDeliveryStatus;
    warrantyMonths?: number;
    note?: string;
  }) => Promise<SalesOrder>;
  updateOrderDeliveryStatus: (
    orderId: string,
    nextStatus: OrderDeliveryStatus,
    returnShippingLoss?: number
  ) => Promise<void>;
  updateOrder: (
    id: string,
    patch: Partial<
      Pick<
        SalesOrder,
        'customerName' | 'customerPhone' | 'customerAddress' | 'carrier' | 'trackingCode' | 'status' | 'deliveryStatus' | 'shippingFee' | 'discount' | 'depositAmount' | 'note'
      >
    >,
    reason: string
  ) => Promise<void>;
  deleteOrder: (id: string, reason: string, restoreStock?: boolean) => Promise<void>;
  // Warranty RMA & Operating Ledger
  addWarrantyClaim: (input: Omit<WarrantyClaimRecord, 'id' | 'updatedAt'>) => Promise<void>;
  updateWarrantyClaimStatus: (
    claimId: string,
    status: 'PROCESSING' | 'COMPLETED',
    resolutionAction?: string,
    repairCost?: number
  ) => Promise<void>;
  addOperatingLedgerEntry: (input: Omit<OperatingLedgerRecord, 'id' | 'updatedAt'>) => Promise<void>;
  deleteOperatingLedgerEntry: (id: string) => Promise<void>;
  // Debt Ledger (A/R & A/P)
  recordDebtPayment: (debtId: string, amount: number, note?: string) => Promise<void>;
  // Settings & Catalogs
  saveCategory: (cat: CategoryItem) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  saveSupplier: (sup: Supplier) => Promise<void>;
  deleteSupplier: (id: string) => Promise<void>;
  saveProduct: (prod: ProductCatalog) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  saveBomTemplate: (tpl: BomTemplate) => Promise<void>;
  deleteBomTemplate: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>, reason?: string) => Promise<void>;
  restoreBackupData: (incoming: ErpiDatabase, reason: string) => Promise<void>;
  resetDemoData: () => Promise<void>;
  syncNttStore: () => Promise<void>;
  lastSheetsSyncAt: string | null;
  syncSheetsNow: () => Promise<void>;
  // Offline & Durable Storage
  isOnline: boolean;
  offlineQueueCount: number;
  // Layer 3: Snapshots
  snapshots: DailySnapshot[];
  createManualSnapshot: () => Promise<void>;
  restoreFromSnapshot: (dateKey: string) => Promise<void>;
  // Layer 4: 30-day Soft Trash
  trashItems: TrashItemView[];
  restoreFromTrash: (entityType: TrashItemView['entityType'], id: string) => Promise<void>;
  permanentDeleteFromTrash: (entityType: TrashItemView['entityType'], id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
}

const ErpiContext = createContext<ErpiContextValue | null>(null);

function loadRealDb(uid?: string | null): ErpiDatabase {
  const key = getRealStorageKey(uid);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as ErpiDatabase;
      if (parsed && Array.isArray(parsed.products) && parsed.settings) {
        parsed.settings = { ...createDefaultSettings(), ...parsed.settings };
        if (!parsed.settings.githubRepo || parsed.settings.githubRepo === 'your-username/ERPi') {
          parsed.settings.githubRepo = 'NgThien52/ERPi';
          localStorage.setItem(key, JSON.stringify(parsed));
        }
        return sanitizeLegacyData(parsed).db;
      }
    }
  } catch {
    // Fallback to clean empty workspace
  }
  const empty = createEmptyDatabase();
  try {
    localStorage.setItem(key, JSON.stringify(empty));
  } catch {
    // Ignore storage quota errors
  }
  return empty;
}

function loadDemoDb(): ErpiDatabase {
  try {
    const raw = sessionStorage.getItem(DEMO_SANDBOX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ErpiDatabase;
      if (parsed && Array.isArray(parsed.products) && parsed.settings) {
        return parsed;
      }
    }
  } catch {
    // Fallback to preset demo data
  }
  const preset = createDemoPresetData();
  try {
    sessionStorage.setItem(DEMO_SANDBOX_KEY, JSON.stringify(preset));
  } catch {
    // Ignore storage quota errors
  }
  return preset;
}

export const ErpiProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [realDb, setRealDb] = useState<ErpiDatabase>(() => loadRealDb());
  const [demoDb, setDemoDb] = useState<ErpiDatabase>(() => loadDemoDb());
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DEMO_ACTIVE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [securityConfig, setSecurityConfig] = useState<SecurityConfig>(() =>
    loadSecurityConfigLocal(null)
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [lastSheetsSyncAt, setLastSheetsSyncAt] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(0);
  const [snapshots, setSnapshots] = useState<DailySnapshot[]>([]);
  const [snapshotsLoaded, setSnapshotsLoaded] = useState<boolean>(false);

  const db = isDemoMode ? demoDb : realDb;

  const toastTimerRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = generateId('toast');
    setToast({ id, message, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  // Persist helper (isolated: Demo -> sessionStorage only; Real -> localStorage + Firebase)
  const persistDb = useCallback(
    async (rawNext: ErpiDatabase) => {
      const next: ErpiDatabase =
        rawNext.logs && rawNext.logs.length > AUDIT_LOG_POLICY.MAX_ENTRIES
          ? { ...rawNext, logs: pruneExcessAuditLogs(rawNext.logs) }
          : rawNext;
      if (isDemoMode) {
        setDemoDb(next);
        try {
          sessionStorage.setItem(DEMO_SANDBOX_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return;
      }

      setRealDb(next);
      const storageKey = getRealStorageKey(user?.uid);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      void idbSaveDatabase(storageKey, next);

      if (isFirebaseConfigured && user) {
        const patch: Partial<ErpiDatabase> = {};
        if (next.categories !== realDb.categories) patch.categories = next.categories;
        if (next.suppliers !== realDb.suppliers) patch.suppliers = next.suppliers;
        if (next.products !== realDb.products) patch.products = next.products;
        if (next.batches !== realDb.batches) patch.batches = next.batches;
        if (next.overheads !== realDb.overheads) patch.overheads = next.overheads;
        if (next.bomTemplates !== realDb.bomTemplates) patch.bomTemplates = next.bomTemplates;
        if (next.finishedGoods !== realDb.finishedGoods) patch.finishedGoods = next.finishedGoods;
        if (next.orders !== realDb.orders) patch.orders = next.orders;
        if (next.warrantyClaims !== realDb.warrantyClaims) patch.warrantyClaims = next.warrantyClaims;
        if (next.operatingLedger !== realDb.operatingLedger) patch.operatingLedger = next.operatingLedger;
        if (next.defectiveItems !== realDb.defectiveItems) patch.defectiveItems = next.defectiveItems;
        if (next.debtLedger !== realDb.debtLedger) patch.debtLedger = next.debtLedger;
        if (next.logs !== realDb.logs) patch.logs = next.logs;
        if (next.settings !== realDb.settings) patch.settings = next.settings;

        if (!isOnline) {
          await idbEnqueueOfflineSync({
            id: generateId('q'),
            uid: user.uid,
            timestamp: Date.now(),
            patch: Object.keys(patch).length > 0 ? patch : next,
          });
          const q = await idbGetOfflineQueue(user.uid);
          setOfflineQueueCount(q.length);
          showToast('Đang ngoại tuyến: thay đổi đã lưu vào hàng đợi IndexedDB.', 'info');
        } else {
          try {
            if (Object.keys(patch).length > 0 && Object.keys(patch).length < 10) {
              await savePartialErpiData(user.uid, patch);
            } else {
              await saveFullErpiData(user.uid, next);
            }
          } catch (err) {
            console.error('Firebase sync error:', err);
            await idbEnqueueOfflineSync({
              id: generateId('q'),
              uid: user.uid,
              timestamp: Date.now(),
              patch: Object.keys(patch).length > 0 ? patch : next,
            });
            const q = await idbGetOfflineQueue(user.uid);
            setOfflineQueueCount(q.length);
            showToast('Mất kết nối máy chủ, đã lưu vào hàng đợi đồng bộ.', 'info');
          }
        }
      }

      if (next.settings.googleSheetsTwoWaySync && next.settings.googleSheetsWebhookUrl) {
        schedulePushToSheets(next.settings.googleSheetsWebhookUrl, next, () => {
          setLastSheetsSyncAt(new Date().toLocaleTimeString('vi-VN', { hour12: false }));
        });
      }
    },
    [user, isDemoMode, isOnline, realDb, showToast]
  );

  const pruneAndSyncSnapshots = useCallback(
    async (uid: string, list: DailySnapshot[]) => {
      const { kept, removedIds } = pruneExpiredSnapshots(list);
      if (removedIds.length > 0) {
        await deleteSnapshotsLocal(uid, removedIds);
        if (user && isFirebaseConfigured && navigator.onLine) {
          for (const sid of removedIds) {
            await deleteSnapshotRemote(user.uid, sid).catch(() => {});
          }
        }
      }
      setSnapshots(kept);
      return kept;
    },
    [user]
  );

  // Hydrate from IndexedDB & purge expired 30-day trash on startup / uid change
  useEffect(() => {
    const uid = user?.uid || null;
    const key = getRealStorageKey(uid);
    let cancelled = false;
    setSnapshotsLoaded(false);
    void (async () => {
      const idbData = await idbLoadDatabase(key);
      if (!cancelled && idbData && idbData.settings) {
        const { nextDb } = purgeExpiredTrashInDb(idbData);
        setRealDb(nextDb);
      }
      const localSnaps = await listSnapshotsLocal(uid || 'local');
      if (!cancelled) {
        await pruneAndSyncSnapshots(uid || 'local', localSnaps);
      }

      if (uid && isFirebaseConfigured && navigator.onLine) {
        const remoteSnaps = await listSnapshotsRemote(uid);
        if (!cancelled && remoteSnaps.length > 0) {
          for (const s of remoteSnaps) {
            await saveSnapshotLocal(uid, s);
          }
          const merged = await listSnapshotsLocal(uid);
          if (!cancelled) {
            await pruneAndSyncSnapshots(uid, merged);
          }
        }
      }
      if (!cancelled) setSnapshotsLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, pruneAndSyncSnapshots]);

  // Online / Offline listeners + flush offline queue
  useEffect(() => {
    const flushQueue = async () => {
      if (!user || !isFirebaseConfigured || !navigator.onLine) return;
      const queued = await idbGetOfflineQueue(user.uid);
      setOfflineQueueCount(queued.length);
      if (queued.length === 0) return;

      const flushedIds: string[] = [];
      for (const item of queued) {
        try {
          await savePartialErpiData(user.uid, item.patch);
          flushedIds.push(item.id);
        } catch {
          break;
        }
      }
      if (flushedIds.length > 0) {
        await idbRemoveOfflineQueueItems(flushedIds);
        const remaining = await idbGetOfflineQueue(user.uid);
        setOfflineQueueCount(remaining.length);
        showToast(`Đã đồng bộ ${flushedIds.length} thao tác ngoại tuyến lên đám mây!`);
      }
    };

    const handleOnline = () => {
      setIsOnline(true);
      void flushQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    void flushQueue();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user, showToast]);

  // Layer 3: Auto-Snapshot once per app open (when data changed & 7-day retention)
  useEffect(() => {
    if (isDemoMode || !snapshotsLoaded) return;
    try {
      if (sessionStorage.getItem('erpi_session_snapshot_taken') === '1') return;
    } catch {
      // Ignore storage errors
    }

    const hasData =
      realDb.products.length > 0 ||
      realDb.batches.length > 0 ||
      realDb.orders.length > 0;
    if (!hasData) return;

    const fingerprint = computeDataFingerprint(realDb);
    const latest = snapshots[0];
    if (latest && latest.dataFingerprint === fingerprint) {
      try {
        sessionStorage.setItem('erpi_session_snapshot_taken', '1');
      } catch {
        // Ignore storage errors
      }
      return;
    }

    const uid = user?.uid || 'local';
    const snap = createSnapshotObject(realDb, 'APP_OPEN');
    try {
      sessionStorage.setItem('erpi_session_snapshot_taken', '1');
    } catch {
      // Ignore storage errors
    }

    void (async () => {
      await saveSnapshotLocal(uid, snap);
      if (user && isFirebaseConfigured && navigator.onLine) {
        await saveSnapshotRemote(user.uid, snap).catch(() => {});
      }
      const updated = await listSnapshotsLocal(uid);
      await pruneAndSyncSnapshots(uid, updated);
    })();
  }, [isDemoMode, snapshotsLoaded, realDb, user, snapshots, pruneAndSyncSnapshots]);

  // Firebase Connection Lifecycle (goOffline after 60s hidden)
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    return initFirebaseLifecycle();
  }, []);

  // Two-Way Google Sheets Polling (every 10s & on window focus)
  useEffect(() => {
    if (isDemoMode) return;
    const url = realDb.settings.googleSheetsWebhookUrl?.trim();
    const enabled = Boolean(realDb.settings.googleSheetsTwoWaySync && url);
    if (!enabled || !url) return;

    let cancelled = false;
    const runPull = async () => {
      if (cancelled || document.hidden) return;
      const { updatedDb, changedCount } = await pullChangesFromSheets(url, realDb);
      if (!cancelled && changedCount > 0) {
        setRealDb(updatedDb);
        try {
          localStorage.setItem(getRealStorageKey(user?.uid), JSON.stringify(updatedDb));
        } catch {
          // Ignore quota errors
        }
        if (isFirebaseConfigured && user) {
          void savePartialErpiData(user.uid, {
            batches: updatedDb.batches,
            finishedGoods: updatedDb.finishedGoods,
            orders: updatedDb.orders,
          });
        }
        setLastSheetsSyncAt(new Date().toLocaleTimeString('vi-VN', { hour12: false }));
        showToast('Đã đồng bộ thay đổi mới từ Google Sheets', 'info');
      }
    };

    const intervalId = window.setInterval(() => {
      void runPull();
    }, 10_000);
    const onFocus = () => {
      void runPull();
    };
    window.addEventListener('focus', onFocus);

    const trashItems = getTrashItems(db);

  const createManualSnapshot = useCallback(async () => {
    const uid = user?.uid || 'local';
    const snap = createSnapshotObject(db, 'MANUAL');
    await saveSnapshotLocal(uid, snap);
    if (user && isFirebaseConfigured && navigator.onLine && !isDemoMode) {
      await saveSnapshotRemote(user.uid, snap).catch(() => {});
    }
    const updated = await listSnapshotsLocal(uid);
    setSnapshots(updated);
    showToast(`Đã chụp nhanh dữ liệu (${snap.dateKey})!`);
  }, [db, user, isDemoMode, showToast]);

  const restoreFromSnapshot = useCallback(
    async (dateKey: string) => {
      const target = snapshots.find((s) => s.dateKey === dateKey);
      if (!target) {
        showToast('Không tìm thấy bản ảnh chụp nhanh đã chọn.', 'error');
        return;
      }
      const uid = user?.uid || 'local';
      const preSnap = createSnapshotObject(db, 'PRE_RESTORE');
      await saveSnapshotLocal(uid, preSnap);
      if (user && isFirebaseConfigured && navigator.onLine && !isDemoMode) {
        await saveSnapshotRemote(user.uid, preSnap).catch(() => {});
      }
      const restored: ErpiDatabase = {
        ...target.payload,
        settings: {
          ...createDefaultSettings(),
          ...target.payload.settings,
          pinHash: db.settings.pinHash,
        },
      };
      await persistDb(restored);
      const updatedSnaps = await listSnapshotsLocal(uid);
      setSnapshots(updatedSnaps);
      showToast(`Đã khôi phục dữ liệu từ bản chụp ${dateKey} (đã tự tạo bản dự phòng PRE_RESTORE).`);
    },
    [snapshots, db, user, isDemoMode, persistDb, showToast]
  );

  const restoreFromTrash = useCallback(
    async (entityType: TrashItemView['entityType'], id: string) => {
      if (entityType === 'batch') {
        const target = db.batches.find((b) => b.id === id);
        if (!target) return;
        const log = makeLog('UPDATE', 'inbound', id, `Khôi phục lô ${target.batchCode} từ Thùng rác`, 'Khôi phục từ Thùng rác 30 ngày');
        await persistDb({
          ...db,
          batches: db.batches.map((b) => (b.id === id ? restoreSoftDeletedRecord(b) : b)),
          logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
        });
        showToast(`Đã khôi phục lô ${target.batchCode}.`);
        return;
      }

      if (entityType === 'finished_good') {
        const target = db.finishedGoods.find((f) => f.id === id);
        if (!target) return;
        let nextBatches = db.batches;
        if (target.deletedRestoredMaterials && target.remainingQty > 0) {
          nextBatches = db.batches.map((b) => {
            const matched = target.components.filter((c) => c.batchId === b.id);
            if (matched.length === 0) return b;
            const deduct = matched.reduce((s, c) => s + c.qty * target.remainingQty, 0);
            return { ...b, remainingQty: Math.max(0, Number((b.remainingQty - deduct).toFixed(4))) };
          });
        }
        const restored = restoreSoftDeletedRecord(target);
        delete restored.deletedRestoredMaterials;
        const log = makeLog('UPDATE', 'assembly', id, `Khôi phục thành phẩm ${target.serialCode} từ Thùng rác`, 'Khôi phục từ Thùng rác 30 ngày');
        await persistDb({
          ...db,
          batches: nextBatches,
          finishedGoods: db.finishedGoods.map((f) => (f.id === id ? restored : f)),
          logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
        });
        showToast(`Đã khôi phục thành phẩm ${target.serialCode}.`);
        return;
      }

      const target = db.orders.find((o) => o.id === id);
      if (!target) return;
      let nextBatches = db.batches;
      let nextFg = db.finishedGoods;
      if (target.deletedRestoredStock && target.status !== 'cancelled') {
        nextBatches = db.batches.map((b) => {
          const deduct = target.items
            .filter((i) => i.sourceType === 'material_batch' && i.sourceId === b.id)
            .reduce((s, i) => s + i.qty, 0);
          return deduct > 0 ? { ...b, remainingQty: Math.max(0, Number((b.remainingQty - deduct).toFixed(4))) } : b;
        });
        nextFg = db.finishedGoods.map((f) => {
          const deduct = target.items
            .filter((i) => i.sourceType === 'finished_good' && i.sourceId === f.id)
            .reduce((s, i) => s + i.qty, 0);
          return deduct > 0 ? { ...f, remainingQty: Math.max(0, Number((f.remainingQty - deduct).toFixed(4))) } : f;
        });
      }
      const restored = restoreSoftDeletedRecord(target);
      delete restored.deletedRestoredStock;
      const log = makeLog('UPDATE', 'order', id, `Khôi phục đơn hàng ${target.orderCode} từ Thùng rác`, 'Khôi phục từ Thùng rác 30 ngày');
      await persistDb({
        ...db,
        batches: nextBatches,
        finishedGoods: nextFg,
        orders: db.orders.map((o) => (o.id === id ? restored : o)),
        logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
      });
      showToast(`Đã khôi phục đơn hàng ${target.orderCode}.`);
    },
    [db, makeLog, persistDb, showToast]
  );

  const permanentDeleteFromTrash = useCallback(
    async (entityType: TrashItemView['entityType'], id: string) => {
      await persistDb({
        ...db,
        batches: entityType === 'batch' ? db.batches.filter((b) => b.id !== id) : db.batches,
        finishedGoods:
          entityType === 'finished_good'
            ? db.finishedGoods.filter((f) => f.id !== id)
            : db.finishedGoods,
        orders: entityType === 'order' ? db.orders.filter((o) => o.id !== id) : db.orders,
      });
      showToast('Đã xóa vĩnh viễn bản ghi khỏi Thùng rác.');
    },
    [db, persistDb, showToast]
  );

  const emptyTrash = useCallback(async () => {
    await persistDb({
      ...db,
      batches: db.batches.filter((b) => !b.deleted),
      finishedGoods: db.finishedGoods.filter((f) => !f.deleted),
      orders: db.orders.filter((o) => !o.deleted),
    });
    showToast('Đã dọn sạch toàn bộ Thùng rác.');
  }, [db, persistDb, showToast]);

  return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [
    isDemoMode,
    realDb,
    user,
    showToast,
  ]);

  const persistSecurityConfig = useCallback(
    async (nextSec: SecurityConfig) => {
      setSecurityConfig(nextSec);
      saveSecurityConfigLocal(user?.uid, nextSec);
      if (isFirebaseConfigured && user && !isDemoMode) {
        try {
          await saveSecurityConfigRemote(user.uid, nextSec);
        } catch (err) {
          console.error('Security config sync error:', err);
        }
      }
    },
    [user, isDemoMode]
  );

  // Firebase Auth subscription
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthLoading(false);
      return;
    }
    const unsub = subscribeAuth((u) => {
      setUser(u);
      if (u) {
        setRealDb(loadRealDb(u.uid));
        setSecurityConfig(loadSecurityConfigLocal(u.uid));
      } else {
        setSecurityConfig(loadSecurityConfigLocal(null));
      }
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  // Firebase Realtime Database subscription (Real Mode only)
  useEffect(() => {
    if (!isFirebaseConfigured || !user || isDemoMode) return;
    const unsub = subscribeErpiData(
      user.uid,
      (remoteData) => {
        if (remoteData && remoteData.settings) {
          const synced: ErpiDatabase = {
            categories: remoteData.categories || [],
            suppliers: remoteData.suppliers || [],
            products: remoteData.products || [],
            batches: remoteData.batches || [],
            overheads: remoteData.overheads || [],
            bomTemplates: remoteData.bomTemplates || [],
            finishedGoods: remoteData.finishedGoods || [],
            orders: remoteData.orders || [],
            logs: remoteData.logs || [],
            settings: { ...createDefaultSettings(), ...remoteData.settings },
            securityConfig: remoteData.securityConfig,
          };
          setRealDb(synced);
          if (remoteData.securityConfig) {
            const mergedSec: SecurityConfig = {
              ...createDefaultSecurityConfig(),
              ...remoteData.securityConfig,
            };
            setSecurityConfig(mergedSec);
            saveSecurityConfigLocal(user.uid, mergedSec);
          }
          try {
            localStorage.setItem(getRealStorageKey(user.uid), JSON.stringify(synced));
          } catch {
            // Ignore quota errors
          }
        }
      },
      (err) => {
        showToast(`Lỗi kết nối Realtime DB: ${err.message}`, 'error');
      }
    );
    return unsub;
  }, [user, isDemoMode, showToast]);

  // Auto-lock after N minutes of inactivity (0 = disabled)
  useEffect(() => {
    if (!isUnlocked) return;
    const minutes = securityConfig.autoLockMinutes;
    if (minutes === 0) return;
    const timeoutMs = Math.max(1, minutes || 5) * 60 * 1000;

    const resetIdleTimer = () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => {
        setIsUnlocked(false);
      }, timeoutMs);
    };

    const events = ['mousedown', 'mousemove', 'keydown', 'touchstart', 'scroll'];
    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));
    resetIdleTimer();

    const syncSheetsNow = useCallback(async () => {
    const url = db.settings.googleSheetsWebhookUrl?.trim();
    if (!url) {
      showToast('Chưa cấu hình Google Sheets Webhook URL.', 'error');
      return;
    }
    const pushed = await pushChangesToSheets(url, db);
    const { updatedDb, changedCount } = await pullChangesFromSheets(url, db);
    if (changedCount > 0 && !isDemoMode) {
      await persistDb(updatedDb);
    }
    const timeStr = new Date().toLocaleTimeString('vi-VN', { hour12: false });
    setLastSheetsSyncAt(timeStr);
    if (changedCount > 0) {
      showToast(`Đã đồng bộ ${changedCount} thay đổi từ Google Sheets!`);
    } else if (pushed) {
      showToast(`Đã đồng bộ 2 chiều với Google Sheets (${timeStr}).`);
    } else {
      showToast('Không thể kết nối Google Sheets Webhook.', 'error');
    }
  }, [db, isDemoMode, persistDb, showToast]);

  const trashItems = getTrashItems(db);

  const createManualSnapshot = useCallback(async () => {
    const uid = user?.uid || 'local';
    const snap = createSnapshotObject(db, 'MANUAL');
    await saveSnapshotLocal(uid, snap);
    if (user && isFirebaseConfigured && navigator.onLine && !isDemoMode) {
      await saveSnapshotRemote(user.uid, snap).catch(() => {});
    }
    const updated = await listSnapshotsLocal(uid);
    setSnapshots(updated);
    showToast(`Đã chụp nhanh dữ liệu (${snap.dateKey})!`);
  }, [db, user, isDemoMode, showToast]);

  const restoreFromSnapshot = useCallback(
    async (dateKey: string) => {
      const target = snapshots.find((s) => s.dateKey === dateKey);
      if (!target) {
        showToast('Không tìm thấy bản ảnh chụp nhanh đã chọn.', 'error');
        return;
      }
      const uid = user?.uid || 'local';
      const preSnap = createSnapshotObject(db, 'PRE_RESTORE');
      await saveSnapshotLocal(uid, preSnap);
      if (user && isFirebaseConfigured && navigator.onLine && !isDemoMode) {
        await saveSnapshotRemote(user.uid, preSnap).catch(() => {});
      }
      const restored: ErpiDatabase = {
        ...target.payload,
        settings: {
          ...createDefaultSettings(),
          ...target.payload.settings,
          pinHash: db.settings.pinHash,
        },
      };
      await persistDb(restored);
      const updatedSnaps = await listSnapshotsLocal(uid);
      setSnapshots(updatedSnaps);
      showToast(`Đã khôi phục dữ liệu từ bản chụp ${dateKey} (đã tự tạo bản dự phòng PRE_RESTORE).`);
    },
    [snapshots, db, user, isDemoMode, persistDb, showToast]
  );

  const restoreFromTrash = useCallback(
    async (entityType: TrashItemView['entityType'], id: string) => {
      if (entityType === 'batch') {
        const target = db.batches.find((b) => b.id === id);
        if (!target) return;
        const log = makeLog('UPDATE', 'inbound', id, `Khôi phục lô ${target.batchCode} từ Thùng rác`, 'Khôi phục từ Thùng rác 30 ngày');
        await persistDb({
          ...db,
          batches: db.batches.map((b) => (b.id === id ? restoreSoftDeletedRecord(b) : b)),
          logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
        });
        showToast(`Đã khôi phục lô ${target.batchCode}.`);
        return;
      }

      if (entityType === 'finished_good') {
        const target = db.finishedGoods.find((f) => f.id === id);
        if (!target) return;
        let nextBatches = db.batches;
        if (target.deletedRestoredMaterials && target.remainingQty > 0) {
          nextBatches = db.batches.map((b) => {
            const matched = target.components.filter((c) => c.batchId === b.id);
            if (matched.length === 0) return b;
            const deduct = matched.reduce((s, c) => s + c.qty * target.remainingQty, 0);
            return { ...b, remainingQty: Math.max(0, Number((b.remainingQty - deduct).toFixed(4))) };
          });
        }
        const restored = restoreSoftDeletedRecord(target);
        delete restored.deletedRestoredMaterials;
        const log = makeLog('UPDATE', 'assembly', id, `Khôi phục thành phẩm ${target.serialCode} từ Thùng rác`, 'Khôi phục từ Thùng rác 30 ngày');
        await persistDb({
          ...db,
          batches: nextBatches,
          finishedGoods: db.finishedGoods.map((f) => (f.id === id ? restored : f)),
          logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
        });
        showToast(`Đã khôi phục thành phẩm ${target.serialCode}.`);
        return;
      }

      const target = db.orders.find((o) => o.id === id);
      if (!target) return;
      let nextBatches = db.batches;
      let nextFg = db.finishedGoods;
      if (target.deletedRestoredStock && target.status !== 'cancelled') {
        nextBatches = db.batches.map((b) => {
          const deduct = target.items
            .filter((i) => i.sourceType === 'material_batch' && i.sourceId === b.id)
            .reduce((s, i) => s + i.qty, 0);
          return deduct > 0 ? { ...b, remainingQty: Math.max(0, Number((b.remainingQty - deduct).toFixed(4))) } : b;
        });
        nextFg = db.finishedGoods.map((f) => {
          const deduct = target.items
            .filter((i) => i.sourceType === 'finished_good' && i.sourceId === f.id)
            .reduce((s, i) => s + i.qty, 0);
          return deduct > 0 ? { ...f, remainingQty: Math.max(0, Number((f.remainingQty - deduct).toFixed(4))) } : f;
        });
      }
      const restored = restoreSoftDeletedRecord(target);
      delete restored.deletedRestoredStock;
      const log = makeLog('UPDATE', 'order', id, `Khôi phục đơn hàng ${target.orderCode} từ Thùng rác`, 'Khôi phục từ Thùng rác 30 ngày');
      await persistDb({
        ...db,
        batches: nextBatches,
        finishedGoods: nextFg,
        orders: db.orders.map((o) => (o.id === id ? restored : o)),
        logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
      });
      showToast(`Đã khôi phục đơn hàng ${target.orderCode}.`);
    },
    [db, makeLog, persistDb, showToast]
  );

  const permanentDeleteFromTrash = useCallback(
    async (entityType: TrashItemView['entityType'], id: string) => {
      await persistDb({
        ...db,
        batches: entityType === 'batch' ? db.batches.filter((b) => b.id !== id) : db.batches,
        finishedGoods:
          entityType === 'finished_good'
            ? db.finishedGoods.filter((f) => f.id !== id)
            : db.finishedGoods,
        orders: entityType === 'order' ? db.orders.filter((o) => o.id !== id) : db.orders,
      });
      showToast('Đã xóa vĩnh viễn bản ghi khỏi Thùng rác.');
    },
    [db, persistDb, showToast]
  );

  const emptyTrash = useCallback(async () => {
    await persistDb({
      ...db,
      batches: db.batches.filter((b) => !b.deleted),
      finishedGoods: db.finishedGoods.filter((f) => !f.deleted),
      orders: db.orders.filter((o) => !o.deleted),
    });
    showToast('Đã dọn sạch toàn bộ Thùng rác.');
  }, [db, persistDb, showToast]);

  return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [isUnlocked, securityConfig.autoLockMinutes]);

  const actorName = isDemoMode ? 'Chủ sở hữu (Demo)' : user?.email || 'Chủ sở hữu';

  const makeLog = useCallback(
    (
      action: AuditAction,
      entity: AuditLog['entity'],
      entityId: string,
      summary: string,
      reason: string,
      oldValue?: unknown,
      newValue?: unknown
    ): AuditLog => ({
      id: generateId('log'),
      timestamp: new Date().toISOString(),
      action,
      entity,
      entityId,
      summary,
      reason,
      oldValue,
      newValue,
      actor: actorName,
    }),
    [actorName]
  );

  const verifyPin = useCallback(
    async (pin: string): Promise<boolean> => {
      const result = await verifyLayer2Passcode(securityConfig, pin);
      if (result.nextConfig !== securityConfig) {
        await persistSecurityConfig(result.nextConfig);
      }
      return result.ok;
    },
    [securityConfig, persistSecurityConfig]
  );

  const unlockApp = useCallback(
    async (pin: string): Promise<boolean> => {
      const result = await verifyLayer2Passcode(securityConfig, pin);
      if (result.nextConfig !== securityConfig) {
        await persistSecurityConfig(result.nextConfig);
      }
      if (result.ok) {
        setIsUnlocked(true);
      }
      return result.ok;
    },
    [securityConfig, persistSecurityConfig]
  );

  const unlockWithBiometric = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!securityConfig.biometricEnabled) {
      return { ok: false, error: 'Chưa bật mở khóa vân tay.' };
    }
    const res = await verifyBiometric(securityConfig.biometricCredentialId);
    if (res.ok) {
      const resetSec: SecurityConfig = {
        ...securityConfig,
        failedAttempts: 0,
        lockoutUntil: 0,
      };
      await persistSecurityConfig(resetSec);
      setIsUnlocked(true);
    }
    return res;
  }, [securityConfig, persistSecurityConfig]);

  const toggleBiometric = useCallback(
    async (enable: boolean): Promise<{ ok: boolean; error?: string }> => {
      if (!enable) {
        const nextSec: SecurityConfig = {
          ...securityConfig,
          biometricEnabled: false,
          biometricCredentialId: '',
        };
        await persistSecurityConfig(nextSec);
        showToast('Đã tắt mở khóa nhanh bằng vân tay.', 'info');
        return { ok: true };
      }

      const res = await enrollBiometric(user?.uid || 'local', user?.email || db.settings.shopName);
      if (!res.ok) {
        showToast(res.error || 'Không thể bật vân tay trên thiết bị này.', 'error');
        return res;
      }

      const nextSec: SecurityConfig = {
        ...securityConfig,
        biometricEnabled: true,
        biometricCredentialId: res.credentialId || '',
      };
      await persistSecurityConfig(nextSec);
      showToast('Đã kích hoạt mở khóa nhanh bằng vân tay!');
      return { ok: true };
    },
    [securityConfig, persistSecurityConfig, user, db.settings.shopName, showToast]
  );

  const updateLayer2Security = useCallback(
    async (mode: PasscodeMode, newPasscode: string, reason: string) => {
      const nextSec = await createUpdatedPasscodeConfig(securityConfig, mode, newPasscode);
      await persistSecurityConfig(nextSec);
      const newHash = await hashPin(newPasscode);
      const log = makeLog(
        'SECURITY',
        'settings',
        'layer2_passcode',
        `Cập nhật bảo mật Lớp 2 (${mode})`,
        reason
      );
      await persistDb({
        ...db,
        settings: { ...db.settings, pinHash: newHash },
        logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
      });
      showToast('Đã cập nhật mật mã Lớp 2 (băm SHA-256 + Salt) thành công.');
    },
    [securityConfig, persistSecurityConfig, db, makeLog, persistDb, showToast]
  );

  const updateAutoLockMinutes = useCallback(
    async (minutes: number) => {
      const nextSec: SecurityConfig = { ...securityConfig, autoLockMinutes: minutes };
      await persistSecurityConfig(nextSec);
      showToast(
        minutes === 0
          ? 'Đã tắt tự động khóa màn hình.'
          : `Đã đặt tự động khóa sau ${minutes} phút.`
      );
    },
    [securityConfig, persistSecurityConfig, showToast]
  );

  const lockApp = useCallback(() => {
    setIsUnlocked(false);
  }, []);

  const updatePin = useCallback(
    async (newPin: string, reason: string) => {
      await updateLayer2Security(securityConfig.passcodeMode, newPin, reason);
    },
    [updateLayer2Security, securityConfig.passcodeMode]
  );

  const loginGoogle = useCallback(async () => {
    try {
      await signInWithGoogle();
      setIsDemoMode(false);
      showToast('Đăng nhập Google thành công.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Đăng nhập thất bại', 'error');
      throw err;
    }
  }, [showToast]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        await firebaseSignInWithEmail(email, password);
        setIsDemoMode(false);
        showToast('Đăng nhập bằng Email thành công.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Đăng nhập Email thất bại', 'error');
        throw err;
      }
    },
    [showToast]
  );

  const registerWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        await firebaseRegisterWithEmail(email, password);
        setIsDemoMode(false);
        showToast('Đã tạo tài khoản và đồng bộ đám mây thành công.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Đăng ký tài khoản thất bại', 'error');
        throw err;
      }
    },
    [showToast]
  );

  const logoutGoogle = useCallback(async () => {
    await signOutGoogle();
    setIsUnlocked(false);
    showToast('Đã đăng xuất tài khoản Google.', 'info');
  }, [showToast]);

  const enterDemoMode = useCallback(() => {
    setDemoDb(loadDemoDb());
    try {
      sessionStorage.setItem(DEMO_ACTIVE_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
    setIsDemoMode(true);
    showToast('Đang xem Dữ liệu mẫu (Demo). Mọi thao tác không ảnh hưởng dữ liệu thật.', 'info');
  }, [showToast]);

  const exitDemoMode = useCallback(() => {
    try {
      sessionStorage.removeItem(DEMO_ACTIVE_KEY);
    } catch {
      // Ignore storage errors
    }
    setIsDemoMode(false);
    showToast('Đã thoát Demo và quay về dữ liệu thật.', 'info');
  }, [showToast]);

  // --- INVENTORY ---
  const addInboundBatch: ErpiContextValue['addInboundBatch'] = async (input) => {
    const product = db.products.find((p) => p.id === input.productId);
    const supplier = db.suppliers.find((s) => s.id === input.supplierId);
    if (!product || !supplier) throw new Error('Thiếu thông tin sản phẩm hoặc nhà cung cấp.');

    const now = new Date();
    const batchCode = generateBatchCode(
      product.sku,
      supplier.shortCode,
      db.batches.map((b) => b.batchCode),
      now,
      'LO'
    );

    const initialQty = Number((input.purchaseQty * input.conversionFactor).toFixed(4));
    const unitCost = initialQty > 0 ? Math.round(input.totalCost / initialQty) : 0;

    const batch: InventoryBatch = {
      id: generateId('bat'),
      batchCode,
      productId: input.productId,
      supplierId: input.supplierId,
      receivedDate: now.toISOString(),
      purchaseQty: input.purchaseQty,
      conversionFactor: input.conversionFactor,
      initialQty,
      remainingQty: initialQty,
      minStock: input.minStock ?? product.lowStockThreshold ?? 3,
      totalCost: input.totalCost,
      unitCost,
      supplierRating: input.supplierRating,
      deliveryIssues: input.deliveryIssues,
      note: input.note?.trim() || undefined,
      updatedAt: now.getTime(),
    };

    // Update supplier rating & issue history
    const updatedSuppliers = db.suppliers.map((s) => {
      if (s.id !== supplier.id) return s;
      const newCount = s.ratingCount + 1;
      const newAvg = Number(((s.avgRating * s.ratingCount + input.supplierRating) / newCount).toFixed(2));
      const nextIssues =
        input.deliveryIssues.length > 0
          ? [
              { date: now.toISOString(), issues: input.deliveryIssues, note: input.note },
              ...s.recentIssues,
            ].slice(0, 10)
          : s.recentIssues;
      return {
        ...s,
        avgRating: newAvg,
        ratingCount: newCount,
        recentIssues: nextIssues,
      };
    });

    const log = makeLog(
      'CREATE',
      'inbound',
      batch.id,
      `Nhập lô ${batchCode}: +${initialQty} ${product.baseUnit} (${product.name})`,
      'Nhập kho mới',
      undefined,
      batch
    );

    let nextDebtLedger = db.debtLedger || [];
    if (input.isDebt) {
      const paid = Math.max(0, Math.min(input.totalCost, input.paidAmount ?? 0));
      const rem = Math.max(0, input.totalCost - paid);
      if (rem > 0) {
        const debtRec: DebtLedgerRecord = {
          id: generateId('debt'),
          direction: 'PAYABLE',
          partnerName: supplier.name,
          partnerPhone: supplier.phone || '',
          referenceCode: batchCode,
          totalAmount: input.totalCost,
          paidAmount: paid,
          remainingDebt: rem,
          dueDate: input.dueDate || undefined,
          status: paid > 0 ? 'PARTIAL' : 'OPEN',
          paymentHistory:
            paid > 0
              ? [{ paymentId: generateId('pay'), paidAt: now.toISOString(), amount: paid, note: 'Trả trước khi nhập kho' }]
              : [],
          updatedAt: now.getTime(),
        };
        nextDebtLedger = [debtRec, ...nextDebtLedger];
      }
    }

    await persistDb({
      ...db,
      suppliers: updatedSuppliers,
      batches: [batch, ...db.batches],
      debtLedger: nextDebtLedger,
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });

    if (db.settings.googleSheetsWebhookUrl) {
      sendGoogleSheetsWebhook(db.settings.googleSheetsWebhookUrl, 'INBOUND_CREATED', {
        batchCode,
        product: product.name,
        supplier: supplier.name,
        qty: initialQty,
        unit: product.baseUnit,
        totalCost: input.totalCost,
        unitCost,
      }).catch(() => {});
    }

    showToast(`Đã nhập kho lô ${batchCode} (+${initialQty} ${product.baseUnit}).`);
    return batch;
  };

  const updateInboundBatch: ErpiContextValue['updateInboundBatch'] = async (id, patch, reason) => {
    const existing = db.batches.find((b) => b.id === id);
    if (!existing) return;
    const updated: InventoryBatch = { ...existing, ...patch };
    const log = makeLog(
      'UPDATE',
      'inbound',
      id,
      `Sửa lô nhập ${existing.batchCode}`,
      reason,
      existing,
      updated
    );
    await persistDb({
      ...db,
      batches: db.batches.map((b) => (b.id === id ? updated : b)),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã cập nhật lô ${existing.batchCode} và ghi Audit Log.`);
  };

  const deleteInboundBatch: ErpiContextValue['deleteInboundBatch'] = async (id, reason) => {
    const existing = db.batches.find((b) => b.id === id);
    if (!existing) return;
    const log = makeLog(
      'DELETE',
      'inbound',
      id,
      `Chuyển lô ${existing.batchCode} vào Thùng rác (30 ngày)`,
      reason,
      existing,
      null
    );
    await persistDb({
      ...db,
      batches: db.batches.map((b) => (b.id === id ? softDeleteRecord(b, reason) : b)),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã chuyển lô ${existing.batchCode} vào Thùng rác (lưu 30 ngày).`);
  };

  // --- OVERHEAD ---
  const addOverhead: ErpiContextValue['addOverhead'] = async (input) => {
    const item: OverheadExpense = { ...input, id: generateId('ov') };
    const log = makeLog(
      'CREATE',
      'overhead',
      item.id,
      `Ghi sổ chi phí tiêu hao: ${item.title} (${item.amount.toLocaleString('vi-VN')}đ)`,
      'Nhập hóa đơn chi phí tiêu hao',
      undefined,
      item
    );
    await persistDb({
      ...db,
      overheads: [item, ...db.overheads],
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    if (db.settings.googleSheetsWebhookUrl) {
      sendGoogleSheetsWebhook(db.settings.googleSheetsWebhookUrl, 'OVERHEAD_CREATED', item).catch(
        () => {}
      );
    }
    showToast('Đã ghi nhận chi phí vật tư tiêu hao.');
  };

  const deleteOverhead: ErpiContextValue['deleteOverhead'] = async (id, reason) => {
    const existing = db.overheads.find((o) => o.id === id);
    if (!existing) return;
    const log = makeLog(
      'DELETE',
      'overhead',
      id,
      `Xóa khoản chi tiêu hao: ${existing.title}`,
      reason,
      existing,
      null
    );
    await persistDb({
      ...db,
      overheads: db.overheads.filter((o) => o.id !== id),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast('Đã xóa khoản chi phí tiêu hao.');
  };

  // --- ASSEMBLY (BOM) ---
  const createAssembly: ErpiContextValue['createAssembly'] = async (input) => {
    // Validate stock
    for (const comp of input.components) {
      const batch = db.batches.find((b) => b.id === comp.batchId);
      const needed = comp.qty * input.quantity;
      if (!batch || batch.remainingQty < needed) {
        throw new Error(`Lô ${comp.batchCode} không đủ tồn kho (cần ${needed} ${comp.unit}).`);
      }
    }

    // Atomic transactions on Firebase when connected
    if (isFirebaseConfigured && user && !isDemoMode) {
      for (const comp of input.components) {
        const idx = db.batches.findIndex((b) => b.id === comp.batchId);
        if (idx >= 0) {
          const tx = await runStockTransaction(
            `erpi_private/batches/${idx}/remainingQty`,
            -(comp.qty * input.quantity)
          );
          if (!tx.committed) {
            throw new Error(`Giao dịch tồn kho thất bại cho lô ${comp.batchCode}.`);
          }
        }
      }
    }

    const updatedBatches = db.batches.map((b) => {
      const matched = input.components.filter((c) => c.batchId === b.id);
      if (matched.length === 0) return b;
      const totalDeduct = matched.reduce((sum, c) => sum + c.qty * input.quantity, 0);
      return { ...b, remainingQty: Math.max(0, Number((b.remainingQty - totalDeduct).toFixed(4))) };
    });

    const now = new Date();
    const serialCode = generateBatchCode(
      input.skuPrefix,
      'ERPI',
      db.finishedGoods.map((f) => f.serialCode),
      now
    );

    const materialCostPerUnit = input.components.reduce((sum, c) => sum + c.subtotal, 0);
    const unitCogs = Math.round(materialCostPerUnit + input.flatFeePerUnit);

    const fg: FinishedGood = {
      id: generateId('fg'),
      serialCode,
      name: input.name,
      skuPrefix: input.skuPrefix.toUpperCase(),
      assembledDate: now.toISOString(),
      quantity: input.quantity,
      remainingQty: input.quantity,
      components: input.components,
      materialCostPerUnit,
      flatFeePerUnit: input.flatFeePerUnit,
      unitCogs,
      suggestedPrice: input.suggestedPrice,
      warrantyMonths: input.warrantyMonths,
      note: input.note?.trim() || undefined,
      qrPayload: `ERPI:WARRANTY:${serialCode}`,
      updatedAt: now.getTime(),
    };

    const log = makeLog(
      'CREATE',
      'assembly',
      fg.id,
      `Xuất xưởng ${fg.quantity}x ${fg.name} (${serialCode}) — Giá vốn ${unitCogs.toLocaleString('vi-VN')}đ`,
      'Lệnh lắp ráp xuất xưởng',
      undefined,
      fg
    );

    await persistDb({
      ...db,
      batches: updatedBatches,
      finishedGoods: [fg, ...db.finishedGoods],
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });

    // Publish public warranty record
    publishPublicWarranty({
      serialCode: fg.serialCode,
      productName: fg.name,
      assembledDate: fg.assembledDate,
      warrantyMonths: fg.warrantyMonths,
      status: 'in_stock',
      shopName: db.settings.shopName,
    }).catch(() => {});

    showToast(`Xuất xưởng thành công ${fg.quantity}x ${serialCode}!`);
    return fg;
  };

  const updateFinishedGood: ErpiContextValue['updateFinishedGood'] = async (id, patch, reason) => {
    const existing = db.finishedGoods.find((f) => f.id === id);
    if (!existing) return;
    const updated = { ...existing, ...patch };
    const log = makeLog(
      'UPDATE',
      'assembly',
      id,
      `Sửa thành phẩm ${existing.serialCode}`,
      reason,
      existing,
      updated
    );
    await persistDb({
      ...db,
      finishedGoods: db.finishedGoods.map((f) => (f.id === id ? updated : f)),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã cập nhật thành phẩm ${existing.serialCode}.`);
  };

  const deleteFinishedGood: ErpiContextValue['deleteFinishedGood'] = async (
    id,
    reason,
    restoreMaterials = true
  ) => {
    const existing = db.finishedGoods.find((f) => f.id === id);
    if (!existing) return;

    let nextBatches = db.batches;
    if (restoreMaterials && existing.remainingQty > 0) {
      nextBatches = db.batches.map((b) => {
        const matched = existing.components.filter((c) => c.batchId === b.id);
        if (matched.length === 0) return b;
        const restoreQty = matched.reduce((sum, c) => sum + c.qty * existing.remainingQty, 0);
        return { ...b, remainingQty: Number((b.remainingQty + restoreQty).toFixed(4)) };
      });
    }

    const log = makeLog(
      'DELETE',
      'assembly',
      id,
      `Chuyển thành phẩm ${existing.serialCode} vào Thùng rác (30 ngày)${restoreMaterials ? ' (đã hoàn vật tư)' : ''}`,
      reason,
      existing,
      null
    );

    await persistDb({
      ...db,
      batches: nextBatches,
      finishedGoods: db.finishedGoods.map((f) =>
        f.id === id
          ? {
              ...softDeleteRecord(f, reason),
              deletedRestoredMaterials: restoreMaterials,
            }
          : f
      ),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã chuyển ${existing.serialCode} vào Thùng rác (lưu 30 ngày).`);
  };

  // --- SALES ORDERS ---
  const createOrder: ErpiContextValue['createOrder'] = async (input) => {
    if (input.items.length === 0) throw new Error('Đơn hàng phải có ít nhất 1 sản phẩm.');

    // Validate stock
    for (const item of input.items) {
      if (item.sourceType === 'finished_good') {
        const fg = db.finishedGoods.find((f) => f.id === item.sourceId);
        if (!fg || fg.remainingQty < item.qty) {
          throw new Error(`Thành phẩm ${item.code} không đủ tồn kho.`);
        }
      } else {
        const bat = db.batches.find((b) => b.id === item.sourceId);
        if (!bat || bat.remainingQty < item.qty) {
          throw new Error(`Vật tư lô ${item.code} không đủ tồn kho.`);
        }
      }
    }

    // Deduct stock atomically
    if (isFirebaseConfigured && user && !isDemoMode) {
      for (const item of input.items) {
        if (item.sourceType === 'finished_good') {
          const idx = db.finishedGoods.findIndex((f) => f.id === item.sourceId);
          if (idx >= 0) {
            await runStockTransaction(`erpi_private/finishedGoods/${idx}/remainingQty`, -item.qty);
          }
        } else {
          const idx = db.batches.findIndex((b) => b.id === item.sourceId);
          if (idx >= 0) {
            await runStockTransaction(`erpi_private/batches/${idx}/remainingQty`, -item.qty);
          }
        }
      }
    }

    const nextBatches = db.batches.map((b) => {
      const deduct = input.items
        .filter((i) => i.sourceType === 'material_batch' && i.sourceId === b.id)
        .reduce((sum, i) => sum + i.qty, 0);
      return deduct > 0 ? { ...b, remainingQty: Math.max(0, Number((b.remainingQty - deduct).toFixed(4))) } : b;
    });

    const nextFg = db.finishedGoods.map((f) => {
      const deduct = input.items
        .filter((i) => i.sourceType === 'finished_good' && i.sourceId === f.id)
        .reduce((sum, i) => sum + i.qty, 0);
      return deduct > 0 ? { ...f, remainingQty: Math.max(0, Number((f.remainingQty - deduct).toFixed(4))) } : f;
    });

    const now = new Date();
    const orderCode = generateOrderCode(
      db.orders.map((o) => o.orderCode),
      now,
      'DH'
    );

    const goodsTotal = input.items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
    const totalCogs = input.items.reduce((sum, i) => sum + i.unitCogs * i.qty, 0);
    const netGoods = Math.max(0, goodsTotal - input.discount);
    const depositAmount = Math.max(0, input.depositAmount ?? 0);
    const totalCollect = netGoods + input.shippingFee;
    const remainingCod = Math.max(0, totalCollect - depositAmount);
    const deliveryStatus: OrderDeliveryStatus =
      input.deliveryStatus ||
      (input.status === 'completed' ? 'DELIVERED' : input.status === 'cancelled' ? 'RETURNED' : 'SHIPPING');
    const netProfit = netGoods - totalCogs;
    const profitMarginPct = netGoods > 0 ? Number(((netProfit / netGoods) * 100).toFixed(2)) : 0;

    const maxItemWarranty = input.items.reduce((max, i) => Math.max(max, i.warrantyMonths || 0), 0);
    const effectiveWarranty =
      input.warrantyMonths !== undefined ? Math.max(0, input.warrantyMonths) : maxItemWarranty;
    const warrantyExpiry =
      effectiveWarranty > 0 ? addMonthsISO(now.toISOString(), effectiveWarranty) : undefined;

    const order: SalesOrder = {
      id: generateId('ord'),
      orderCode,
      orderDate: now.toISOString(),
      customerName: input.customerName.trim() || 'Khách lẻ',
      customerPhone: input.customerPhone.trim(),
      customerAddress: input.customerAddress.trim(),
      items: input.items,
      goodsTotal,
      shippingFee: input.shippingFee,
      discount: input.discount,
      depositAmount,
      remainingCod,
      returnShippingLoss: 0,
      totalCollect,
      totalCogs,
      netProfit,
      profitMarginPct,
      carrier: input.carrier,
      trackingCode: input.trackingCode.trim(),
      status: input.status,
      deliveryStatus,
      warrantyMonths: effectiveWarranty,
      warrantyExpiry,
      note: input.note?.trim() || undefined,
      updatedAt: now.getTime(),
    };

    const log = makeLog(
      'CREATE',
      'order',
      order.id,
      `Tạo đơn ${orderCode} — ${order.customerName} (Tiền hàng: ${netGoods.toLocaleString('vi-VN')}đ, Lãi: ${netProfit.toLocaleString('vi-VN')}đ)`,
      'Chốt đơn bán hàng',
      undefined,
      order
    );

    let nextDebtLedger = db.debtLedger || [];
    if (input.isDebt && remainingCod > 0) {
      const debtRec: DebtLedgerRecord = {
        id: generateId('debt'),
        direction: 'RECEIVABLE',
        partnerName: order.customerName,
        partnerPhone: order.customerPhone,
        referenceCode: orderCode,
        totalAmount: totalCollect,
        paidAmount: depositAmount,
        remainingDebt: remainingCod,
        dueDate: input.dueDate || undefined,
        status: depositAmount > 0 ? 'PARTIAL' : 'OPEN',
        paymentHistory:
          depositAmount > 0
            ? [{ paymentId: generateId('pay'), paidAt: now.toISOString(), amount: depositAmount, note: 'Khách trả trước khi tạo đơn' }]
            : [],
        updatedAt: now.getTime(),
      };
      nextDebtLedger = [debtRec, ...nextDebtLedger];
    }

    await persistDb({
      ...db,
      batches: nextBatches,
      finishedGoods: nextFg,
      orders: [order, ...db.orders],
      debtLedger: nextDebtLedger,
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });

    // Update public warranty for sold finished goods
    for (const item of input.items) {
      if (item.sourceType === 'finished_good') {
        publishPublicWarranty({
          serialCode: item.code,
          productName: item.name,
          assembledDate: now.toISOString(),
          warrantyMonths: item.warrantyMonths,
          warrantyExpiry,
          customerPhoneMasked: maskPhone(order.customerPhone),
          status: 'sold',
          shopName: db.settings.shopName,
        }).catch(() => {});
      }
    }

    // Trigger Google Sheets Webhook
    if (db.settings.googleSheetsWebhookUrl) {
      sendGoogleSheetsWebhook(db.settings.googleSheetsWebhookUrl, 'ORDER_CREATED', order).catch(
        () => {}
      );
    }

    showToast(`Đã chốt đơn ${orderCode} thành công!`);
    return order;
  };

  const updateOrder: ErpiContextValue['updateOrder'] = async (id, patch, reason) => {
    const existing = db.orders.find((o) => o.id === id);
    if (!existing) return;
    const nextShipping = patch.shippingFee ?? existing.shippingFee;
    const nextDiscount = patch.discount ?? existing.discount;
    const netGoods = Math.max(0, existing.goodsTotal - nextDiscount);
    const totalCollect = netGoods + nextShipping;
    const netProfit = netGoods - existing.totalCogs;
    const profitMarginPct = netGoods > 0 ? Number(((netProfit / netGoods) * 100).toFixed(2)) : 0;

    const updated: SalesOrder = {
      ...existing,
      ...patch,
      totalCollect,
      netProfit,
      profitMarginPct,
    };

    const log = makeLog(
      'UPDATE',
      'order',
      id,
      `Sửa đơn hàng ${existing.orderCode}`,
      reason,
      existing,
      updated
    );
    await persistDb({
      ...db,
      orders: db.orders.map((o) => (o.id === id ? updated : o)),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã cập nhật đơn ${existing.orderCode} và lưu Audit Log.`);
  };

  const deleteOrder: ErpiContextValue['deleteOrder'] = async (id, reason, restoreStock = true) => {
    const existing = db.orders.find((o) => o.id === id);
    if (!existing) return;

    let nextBatches = db.batches;
    let nextFg = db.finishedGoods;

    if (restoreStock && existing.status !== 'cancelled') {
      nextBatches = db.batches.map((b) => {
        const add = existing.items
          .filter((i) => i.sourceType === 'material_batch' && i.sourceId === b.id)
          .reduce((s, i) => s + i.qty, 0);
        return add > 0 ? { ...b, remainingQty: Number((b.remainingQty + add).toFixed(4)) } : b;
      });
      nextFg = db.finishedGoods.map((f) => {
        const add = existing.items
          .filter((i) => i.sourceType === 'finished_good' && i.sourceId === f.id)
          .reduce((s, i) => s + i.qty, 0);
        return add > 0 ? { ...f, remainingQty: Number((f.remainingQty + add).toFixed(4)) } : f;
      });
    }

    const log = makeLog(
      'DELETE',
      'order',
      id,
      `Chuyển đơn hàng ${existing.orderCode} vào Thùng rác (30 ngày)${restoreStock ? ' (đã hoàn tồn kho)' : ''}`,
      reason,
      existing,
      null
    );

    await persistDb({
      ...db,
      batches: nextBatches,
      finishedGoods: nextFg,
      orders: db.orders.map((o) =>
        o.id === id
          ? {
              ...softDeleteRecord(o, reason),
              deletedRestoredStock: restoreStock,
            }
          : o
      ),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã chuyển đơn ${existing.orderCode} vào Thùng rác (lưu 30 ngày).`);
  };

  // --- PHYSICAL STOCK AUDIT ---
  const adjustBatchStock: ErpiContextValue['adjustBatchStock'] = async (batchId, actualQty, reason) => {
    const existing = db.batches.find((b) => b.id === batchId);
    if (!existing) return;
    const prod = db.products.find((p) => p.id === existing.productId);
    const oldQty = existing.remainingQty;
    const safeActual = Math.max(0, Number(actualQty.toFixed(4)));
    const diff = Number((safeActual - oldQty).toFixed(4));
    const log = makeLog(
      'UPDATE',
      'inbound',
      batchId,
      `Kiểm kê cân bằng lô ${existing.batchCode} (${prod?.name || ''}): ${oldQty} → ${safeActual} (${diff >= 0 ? `+${diff}` : diff})`,
      reason || 'Kiểm kê thực tế ngoài kệ',
      { remainingQty: oldQty },
      { remainingQty: safeActual }
    );
    await persistDb({
      ...db,
      batches: db.batches.map((b) =>
        b.id === batchId ? { ...b, remainingQty: safeActual, updatedAt: Date.now() } : b
      ),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã cân bằng tồn kho ${existing.batchCode}: ${safeActual} ${prod?.baseUnit || ''}.`);
  };

  // --- ORDER DELIVERY STATUS & RETURN TO STOCK ---
  const updateOrderDeliveryStatus: ErpiContextValue['updateOrderDeliveryStatus'] = async (
    orderId,
    nextStatus,
    returnShippingLoss = 0
  ) => {
    const existing = db.orders.find((o) => o.id === orderId);
    if (!existing) return;
    const prevStatus: OrderDeliveryStatus =
      existing.deliveryStatus ||
      (existing.status === 'cancelled'
        ? 'RETURNED'
        : existing.status === 'shipping'
          ? 'SHIPPING'
          : 'DELIVERED');
    if (prevStatus === nextStatus && nextStatus !== 'RETURNED') return;

    let nextBatches = db.batches;
    let nextFg = db.finishedGoods;
    const loss = Math.max(0, returnShippingLoss);
    const netGoods = Math.max(0, existing.goodsTotal - existing.discount);

    if (prevStatus !== 'RETURNED' && nextStatus === 'RETURNED') {
      // Restore stock back to inventory & finished goods
      nextBatches = db.batches.map((b) => {
        const add = existing.items
          .filter((i) => i.sourceType === 'material_batch' && i.sourceId === b.id)
          .reduce((s, i) => s + i.qty, 0);
        return add > 0
          ? { ...b, remainingQty: Number((b.remainingQty + add).toFixed(4)), updatedAt: Date.now() }
          : b;
      });
      nextFg = db.finishedGoods.map((f) => {
        const add = existing.items
          .filter((i) => i.sourceType === 'finished_good' && i.sourceId === f.id)
          .reduce((s, i) => s + i.qty, 0);
        return add > 0
          ? { ...f, remainingQty: Number((f.remainingQty + add).toFixed(4)), updatedAt: Date.now() }
          : f;
      });
    } else if (prevStatus === 'RETURNED' && nextStatus !== 'RETURNED') {
      // Re-deduct stock if reverting from RETURNED
      for (const item of existing.items) {
        if (item.sourceType === 'finished_good') {
          const fg = db.finishedGoods.find((f) => f.id === item.sourceId);
          if (!fg || fg.remainingQty < item.qty) {
            showToast(`Không đủ tồn kho thành phẩm ${item.code} để khôi phục trạng thái đơn.`, 'error');
            return;
          }
        } else {
          const bat = db.batches.find((b) => b.id === item.sourceId);
          if (!bat || bat.remainingQty < item.qty) {
            showToast(`Không đủ tồn kho vật tư ${item.code} để khôi phục trạng thái đơn.`, 'error');
            return;
          }
        }
      }
      nextBatches = db.batches.map((b) => {
        const deduct = existing.items
          .filter((i) => i.sourceType === 'material_batch' && i.sourceId === b.id)
          .reduce((s, i) => s + i.qty, 0);
        return deduct > 0
          ? { ...b, remainingQty: Math.max(0, Number((b.remainingQty - deduct).toFixed(4))), updatedAt: Date.now() }
          : b;
      });
      nextFg = db.finishedGoods.map((f) => {
        const deduct = existing.items
          .filter((i) => i.sourceType === 'finished_good' && i.sourceId === f.id)
          .reduce((s, i) => s + i.qty, 0);
        return deduct > 0
          ? { ...f, remainingQty: Math.max(0, Number((f.remainingQty - deduct).toFixed(4))), updatedAt: Date.now() }
          : f;
      });
    }

    const mappedStatus: SalesOrder['status'] =
      nextStatus === 'RETURNED' ? 'cancelled' : nextStatus === 'DELIVERED' ? 'completed' : 'shipping';
    const nextNetProfit = nextStatus === 'RETURNED' ? -loss : netGoods - existing.totalCogs;
    const statusLabel =
      nextStatus === 'RETURNED'
        ? `Hoàn hàng (hoàn kho${loss > 0 ? `, lỗ ship ${loss.toLocaleString('vi-VN')}đ` : ''})`
        : nextStatus === 'DELIVERED'
          ? 'Đã giao & Thu tiền'
          : 'Đang giao';

    const log = makeLog(
      'UPDATE',
      'order',
      orderId,
      `Đổi trạng thái đơn ${existing.orderCode}: ${statusLabel}`,
      'Cập nhật trạng thái giao hàng',
      { deliveryStatus: prevStatus },
      { deliveryStatus: nextStatus, returnShippingLoss: loss }
    );

    await persistDb({
      ...db,
      batches: nextBatches,
      finishedGoods: nextFg,
      orders: db.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: mappedStatus,
              deliveryStatus: nextStatus,
              returnShippingLoss: nextStatus === 'RETURNED' ? loss : 0,
              netProfit: nextNetProfit,
              updatedAt: Date.now(),
            }
          : o
      ),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã cập nhật đơn ${existing.orderCode}: ${statusLabel}.`);
  };

  // --- WARRANTY RMA & OPERATING LEDGER ---
  const addWarrantyClaim: ErpiContextValue['addWarrantyClaim'] = async (input) => {
    const claim: WarrantyClaimRecord = {
      ...input,
      id: generateId('rma'),
      updatedAt: Date.now(),
    };
    const log = makeLog(
      'CREATE',
      'warranty',
      claim.id,
      `Tiếp nhận bảo hành đơn ${claim.orderCode} — ${claim.customerName} (${claim.productName})`,
      claim.issueDescription || 'Tiếp nhận bảo hành RMA',
      undefined,
      claim
    );
    await persistDb({
      ...db,
      warrantyClaims: [claim, ...(db.warrantyClaims || [])],
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã ghi nhận phiếu bảo hành cho đơn ${claim.orderCode}.`);
  };

  const updateWarrantyClaimStatus: ErpiContextValue['updateWarrantyClaimStatus'] = async (
    claimId,
    status,
    resolutionAction,
    repairCost
  ) => {
    const existing = (db.warrantyClaims || []).find((c) => c.id === claimId);
    if (!existing) return;
    const nextClaim: WarrantyClaimRecord = {
      ...existing,
      status,
      resolutionAction: resolutionAction ?? existing.resolutionAction,
      repairCost: repairCost ?? existing.repairCost,
      updatedAt: Date.now(),
    };
    const log = makeLog(
      'UPDATE',
      'warranty',
      claimId,
      `Cập nhật bảo hành ${existing.orderCode}: ${status === 'COMPLETED' ? 'Đã trả khách' : 'Đang xử lý'}`,
      nextClaim.resolutionAction || 'Cập nhật xử lý bảo hành',
      existing,
      nextClaim
    );
    await persistDb({
      ...db,
      warrantyClaims: (db.warrantyClaims || []).map((c) => (c.id === claimId ? nextClaim : c)),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã cập nhật phiếu bảo hành ${existing.orderCode}.`);
  };

  const addOperatingLedgerEntry: ErpiContextValue['addOperatingLedgerEntry'] = async (input) => {
    const entry: OperatingLedgerRecord = {
      ...input,
      id: generateId('fin'),
      updatedAt: Date.now(),
    };
    const log = makeLog(
      'CREATE',
      'finance',
      entry.id,
      `${entry.type === 'INCOME' ? 'Thu ngoài đơn' : 'Chi vận hành'} (${entry.category}): ${entry.amount.toLocaleString('vi-VN')}đ`,
      entry.description || entry.category,
      undefined,
      entry
    );
    await persistDb({
      ...db,
      operatingLedger: [entry, ...(db.operatingLedger || [])],
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã lưu phiếu ${entry.type === 'INCOME' ? 'thu' : 'chi'} ${entry.amount.toLocaleString('vi-VN')}đ.`);
  };

  const deleteOperatingLedgerEntry: ErpiContextValue['deleteOperatingLedgerEntry'] = async (id) => {
    const existing = (db.operatingLedger || []).find((e) => e.id === id);
    if (!existing) return;
    const log = makeLog(
      'DELETE',
      'finance',
      id,
      `Xóa phiếu ${existing.type === 'INCOME' ? 'thu' : 'chi'} ${existing.amount.toLocaleString('vi-VN')}đ (${existing.category})`,
      'Xóa phiếu thu chi ngoài đơn',
      existing,
      null
    );
    await persistDb({
      ...db,
      operatingLedger: (db.operatingLedger || []).filter((e) => e.id !== id),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast('Đã xóa phiếu thu/chi.');
  };

  // --- SUPPLIER DEFECTIVE RMA ---
  const reportDefectiveBatchItem: ErpiContextValue['reportDefectiveBatchItem'] = async (
    lotId,
    defectQty,
    defectReason
  ) => {
    const batch = db.batches.find((b) => b.id === lotId);
    if (!batch) return;
    if (defectQty <= 0 || defectQty > batch.remainingQty) {
      showToast('Số lượng hàng lỗi không hợp lệ hoặc vượt quá tồn kho khả dụng.', 'error');
      return;
    }
    const prod = db.products.find((p) => p.id === batch.productId);
    const sup = db.suppliers.find((s) => s.id === batch.supplierId);
    const item: DefectiveSupplierItem = {
      id: generateId('def'),
      lotId: batch.id,
      lotCode: batch.batchCode,
      itemName: prod?.name || batch.batchCode,
      supplierName: sup?.name || 'Nhà cung cấp',
      defectQuantity: defectQty,
      unitCost: batch.unitCost,
      defectReason: defectReason.trim() || 'Lỗi kỹ thuật đầu vào',
      status: 'PENDING_EXCHANGE',
      reportedAt: Date.now(),
      resolvedAt: null,
    };
    const log = makeLog(
      'UPDATE',
      'inbound',
      batch.id,
      `Tách ${defectQty} ${prod?.baseUnit || ''} hàng lỗi từ lô ${batch.batchCode} (NCC: ${item.supplierName})`,
      item.defectReason,
      { remainingQty: batch.remainingQty },
      { remainingQty: batch.remainingQty - defectQty, defectiveItem: item }
    );
    await persistDb({
      ...db,
      batches: db.batches.map((b) =>
        b.id === lotId
          ? { ...b, remainingQty: Math.max(0, Number((b.remainingQty - defectQty).toFixed(4))), updatedAt: Date.now() }
          : b
      ),
      defectiveItems: [item, ...(db.defectiveItems || [])],
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã tách ${defectQty} hàng lỗi từ ${batch.batchCode} sang danh sách chờ đổi trả NCC.`);
  };

  const resolveDefectiveItem: ErpiContextValue['resolveDefectiveItem'] = async (
    defectiveId,
    resolution
  ) => {
    const existing = (db.defectiveItems || []).find((d) => d.id === defectiveId);
    if (!existing || existing.status !== 'PENDING_EXCHANGE') return;

    let nextBatches = db.batches;
    let nextLedger = db.operatingLedger || [];

    if (resolution === 'EXCHANGED') {
      nextBatches = db.batches.map((b) =>
        b.id === existing.lotId
          ? {
              ...b,
              remainingQty: Number((b.remainingQty + existing.defectQuantity).toFixed(4)),
              updatedAt: Date.now(),
            }
          : b
      );
    } else {
      const refundAmount = Math.round(existing.defectQuantity * existing.unitCost);
      if (refundAmount > 0) {
        const finEntry: OperatingLedgerRecord = {
          id: generateId('fin'),
          date: new Date().toISOString().slice(0, 10),
          type: 'INCOME',
          category: 'Hoàn tiền hàng lỗi NCC',
          description: `NCC ${existing.supplierName} hoàn/trừ tiền ${existing.defectQuantity}x ${existing.itemName} (${existing.lotCode})`,
          amount: refundAmount,
          updatedAt: Date.now(),
        };
        nextLedger = [finEntry, ...nextLedger];
      }
    }

    const log = makeLog(
      'UPDATE',
      'inbound',
      defectiveId,
      resolution === 'EXCHANGED'
        ? `NCC ${existing.supplierName} đã đổi mới ${existing.defectQuantity}x ${existing.itemName} vào lô ${existing.lotCode}`
        : `NCC ${existing.supplierName} đã hoàn tiền ${Math.round(existing.defectQuantity * existing.unitCost).toLocaleString('vi-VN')}đ cho hàng lỗi ${existing.lotCode}`,
      'Xử lý đổi trả hàng lỗi nhà cung cấp',
      existing,
      { ...existing, status: resolution }
    );

    await persistDb({
      ...db,
      batches: nextBatches,
      operatingLedger: nextLedger,
      defectiveItems: (db.defectiveItems || []).map((d) =>
        d.id === defectiveId ? { ...d, status: resolution, resolvedAt: Date.now() } : d
      ),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(
      resolution === 'EXCHANGED'
        ? `Đã cộng hoàn ${existing.defectQuantity} linh kiện mới vào lô ${existing.lotCode}.`
        : 'Đã ghi nhận hoàn tiền hàng lỗi vào Sổ thu chi.'
    );
  };

  // --- DEBT LEDGER PAYMENTS ---
  const recordDebtPayment: ErpiContextValue['recordDebtPayment'] = async (
    debtId,
    amount,
    note = ''
  ) => {
    const existing = (db.debtLedger || []).find((d) => d.id === debtId);
    if (!existing || amount <= 0) return;
    const pay = Math.min(existing.remainingDebt, Math.round(amount));
    const nextPaid = existing.paidAmount + pay;
    const nextRem = Math.max(0, existing.totalAmount - nextPaid);
    const nextStatus: DebtLedgerRecord['status'] = nextRem === 0 ? 'SETTLED' : 'PARTIAL';

    const nextRecord: DebtLedgerRecord = {
      ...existing,
      paidAmount: nextPaid,
      remainingDebt: nextRem,
      status: nextStatus,
      paymentHistory: [
        {
          paymentId: generateId('pay'),
          paidAt: new Date().toISOString(),
          amount: pay,
          note: note.trim() || (nextRem === 0 ? 'Tất toán công nợ' : 'Thanh toán một phần'),
        },
        ...existing.paymentHistory,
      ],
      updatedAt: Date.now(),
    };

    const log = makeLog(
      'UPDATE',
      'finance',
      debtId,
      `${existing.direction === 'RECEIVABLE' ? 'Thu nợ khách' : 'Trả nợ NCC'} ${existing.partnerName} (${existing.referenceCode}): ${pay.toLocaleString('vi-VN')}đ — Còn nợ: ${nextRem.toLocaleString('vi-VN')}đ`,
      nextRecord.paymentHistory[0].note,
      existing,
      nextRecord
    );

    await persistDb({
      ...db,
      debtLedger: (db.debtLedger || []).map((d) => (d.id === debtId ? nextRecord : d)),
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(
      nextRem === 0
        ? `Đã tất toán công nợ ${existing.partnerName} (${existing.referenceCode}).`
        : `Đã ghi nhận thanh toán ${pay.toLocaleString('vi-VN')}đ.`
    );
  };

  // --- CATALOGS & SETTINGS ---
  const saveCategory = async (cat: CategoryItem) => {
    const exists = db.categories.some((c) => c.id === cat.id);
    const categories = exists
      ? db.categories.map((c) => (c.id === cat.id ? cat : c))
      : [...db.categories, cat];
    await persistDb({ ...db, categories });
    showToast(exists ? 'Đã cập nhật danh mục.' : 'Đã thêm danh mục mới.');
  };

  const deleteCategory = async (id: string) => {
    await persistDb({ ...db, categories: db.categories.filter((c) => c.id !== id) });
    showToast('Đã xóa danh mục.');
  };

  const saveSupplier = async (sup: Supplier) => {
    const exists = db.suppliers.some((s) => s.id === sup.id);
    const suppliers = exists
      ? db.suppliers.map((s) => (s.id === sup.id ? sup : s))
      : [...db.suppliers, sup];
    await persistDb({ ...db, suppliers });
    showToast(exists ? 'Đã cập nhật nhà cung cấp.' : 'Đã thêm nhà cung cấp mới.');
  };

  const deleteSupplier = async (id: string) => {
    await persistDb({ ...db, suppliers: db.suppliers.filter((s) => s.id !== id) });
    showToast('Đã xóa nhà cung cấp.');
  };

  const saveProduct = async (prod: ProductCatalog) => {
    const exists = db.products.some((p) => p.id === prod.id);
    const products = exists
      ? db.products.map((p) => (p.id === prod.id ? prod : p))
      : [...db.products, prod];
    await persistDb({ ...db, products });
    showToast(exists ? 'Đã cập nhật sản phẩm.' : 'Đã thêm sản phẩm vào thư viện.');
  };

  const deleteProduct = async (id: string) => {
    await persistDb({ ...db, products: db.products.filter((p) => p.id !== id) });
    showToast('Đã xóa sản phẩm khỏi thư viện.');
  };

  const saveBomTemplate = async (tpl: BomTemplate) => {
    const exists = db.bomTemplates.some((t) => t.id === tpl.id);
    const bomTemplates = exists
      ? db.bomTemplates.map((t) => (t.id === tpl.id ? tpl : t))
      : [...db.bomTemplates, tpl];
    await persistDb({ ...db, bomTemplates });
    showToast(exists ? 'Đã cập nhật mẫu lắp ráp.' : 'Đã lưu mẫu lắp ráp BOM mới.');
  };

  const deleteBomTemplate = async (id: string) => {
    await persistDb({ ...db, bomTemplates: db.bomTemplates.filter((t) => t.id !== id) });
    showToast('Đã xóa mẫu lắp ráp.');
  };

  const updateSettings = async (patch: Partial<AppSettings>, reason = 'Cập nhật cấu hình') => {
    const nextSettings = { ...db.settings, ...patch };
    const log = makeLog('UPDATE', 'settings', 'app_settings', 'Cập nhật cài đặt hệ thống', reason);
    await persistDb({
      ...db,
      settings: nextSettings,
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast('Đã lưu cài đặt hệ thống.');
  };

  const restoreBackupData = async (incoming: ErpiDatabase, reason: string) => {
    const log = makeLog('SYNC', 'settings', 'restore', 'Khôi phục dữ liệu từ file JSON Backup', reason);
    const mergedSettings = {
      ...createDefaultSettings(),
      ...incoming.settings,
      pinHash: incoming.settings?.pinHash || db.settings.pinHash,
    };
    const sanitized = sanitizeLegacyData({
      ...incoming,
      settings: mergedSettings,
      logs: [log, ...(incoming.logs || [])].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    }).db;
    await persistDb(sanitized);
    showToast('Đã khôi phục toàn bộ dữ liệu từ file sao lưu!');
  };

  const resetDemoData = async () => {
    const fresh = createDemoPresetData();
    setDemoDb(fresh);
    try {
      sessionStorage.setItem(DEMO_SANDBOX_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore storage errors
    }
    showToast('Đã đặt lại dữ liệu mẫu Demo về mặc định.', 'info');
  };

  const syncNttStore = async () => {
    const priceList: Array<{ sku: string; name: string; unit: string; price: number; inStock: number }> = [];

    for (const p of db.products) {
      const stock = db.batches
        .filter((b) => b.productId === p.id)
        .reduce((sum, b) => sum + b.remainingQty, 0);
      priceList.push({
        sku: p.sku,
        name: p.name,
        unit: p.baseUnit,
        price: p.defaultRetailPrice,
        inStock: stock,
      });
    }

    for (const fg of db.finishedGoods) {
      if (fg.remainingQty > 0) {
        priceList.push({
          sku: fg.serialCode,
          name: fg.name,
          unit: 'bộ',
          price: fg.suggestedPrice,
          inStock: fg.remainingQty,
        });
      }
    }

    if (isFirebaseConfigured && user && !isDemoMode) {
      await syncPricesToNttStore(priceList);
    }

    const syncedAt = new Date().toISOString();
    const log = makeLog(
      'SYNC',
      'settings',
      'ntt_store',
      `Đồng bộ ${priceList.length} mặt hàng sang bảng giá NTT Store`,
      'Đồng bộ bảng giá công khai'
    );

    await persistDb({
      ...db,
      settings: { ...db.settings, nttStoreLastSync: syncedAt },
      logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
    });
    showToast(`Đã đồng bộ ${priceList.length} mặt hàng sang NTT Store!`);
  };

  const syncSheetsNow = useCallback(async () => {
    const url = db.settings.googleSheetsWebhookUrl?.trim();
    if (!url) {
      showToast('Chưa cấu hình Google Sheets Webhook URL.', 'error');
      return;
    }
    const pushed = await pushChangesToSheets(url, db);
    const { updatedDb, changedCount } = await pullChangesFromSheets(url, db);
    if (changedCount > 0 && !isDemoMode) {
      await persistDb(updatedDb);
    }
    const timeStr = new Date().toLocaleTimeString('vi-VN', { hour12: false });
    setLastSheetsSyncAt(timeStr);
    if (changedCount > 0) {
      showToast(`Đã đồng bộ ${changedCount} thay đổi từ Google Sheets!`);
    } else if (pushed) {
      showToast(`Đã đồng bộ 2 chiều với Google Sheets (${timeStr}).`);
    } else {
      showToast('Không thể kết nối Google Sheets Webhook.', 'error');
    }
  }, [db, isDemoMode, persistDb, showToast]);

  const trashItems = getTrashItems(db);

  const createManualSnapshot = useCallback(async () => {
    const uid = user?.uid || 'local';
    const snap = createSnapshotObject(db, 'MANUAL');
    await saveSnapshotLocal(uid, snap);
    if (user && isFirebaseConfigured && navigator.onLine && !isDemoMode) {
      await saveSnapshotRemote(user.uid, snap).catch(() => {});
    }
    const updated = await listSnapshotsLocal(uid);
    setSnapshots(updated);
    showToast(`Đã chụp nhanh dữ liệu (${snap.dateKey})!`);
  }, [db, user, isDemoMode, showToast]);

  const restoreFromSnapshot = useCallback(
    async (dateKey: string) => {
      const target = snapshots.find((s) => s.dateKey === dateKey);
      if (!target) {
        showToast('Không tìm thấy bản ảnh chụp nhanh đã chọn.', 'error');
        return;
      }
      const uid = user?.uid || 'local';
      const preSnap = createSnapshotObject(db, 'PRE_RESTORE');
      await saveSnapshotLocal(uid, preSnap);
      if (user && isFirebaseConfigured && navigator.onLine && !isDemoMode) {
        await saveSnapshotRemote(user.uid, preSnap).catch(() => {});
      }
      const restored: ErpiDatabase = {
        ...target.payload,
        settings: {
          ...createDefaultSettings(),
          ...target.payload.settings,
          pinHash: db.settings.pinHash,
        },
      };
      await persistDb(restored);
      const updatedSnaps = await listSnapshotsLocal(uid);
      setSnapshots(updatedSnaps);
      showToast(`Đã khôi phục dữ liệu từ bản chụp ${dateKey} (đã tự tạo bản dự phòng PRE_RESTORE).`);
    },
    [snapshots, db, user, isDemoMode, persistDb, showToast]
  );

  const restoreFromTrash = useCallback(
    async (entityType: TrashItemView['entityType'], id: string) => {
      if (entityType === 'batch') {
        const target = db.batches.find((b) => b.id === id);
        if (!target) return;
        const log = makeLog('UPDATE', 'inbound', id, `Khôi phục lô ${target.batchCode} từ Thùng rác`, 'Khôi phục từ Thùng rác 30 ngày');
        await persistDb({
          ...db,
          batches: db.batches.map((b) => (b.id === id ? restoreSoftDeletedRecord(b) : b)),
          logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
        });
        showToast(`Đã khôi phục lô ${target.batchCode}.`);
        return;
      }

      if (entityType === 'finished_good') {
        const target = db.finishedGoods.find((f) => f.id === id);
        if (!target) return;
        let nextBatches = db.batches;
        if (target.deletedRestoredMaterials && target.remainingQty > 0) {
          nextBatches = db.batches.map((b) => {
            const matched = target.components.filter((c) => c.batchId === b.id);
            if (matched.length === 0) return b;
            const deduct = matched.reduce((s, c) => s + c.qty * target.remainingQty, 0);
            return { ...b, remainingQty: Math.max(0, Number((b.remainingQty - deduct).toFixed(4))) };
          });
        }
        const restored = restoreSoftDeletedRecord(target);
        delete restored.deletedRestoredMaterials;
        const log = makeLog('UPDATE', 'assembly', id, `Khôi phục thành phẩm ${target.serialCode} từ Thùng rác`, 'Khôi phục từ Thùng rác 30 ngày');
        await persistDb({
          ...db,
          batches: nextBatches,
          finishedGoods: db.finishedGoods.map((f) => (f.id === id ? restored : f)),
          logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
        });
        showToast(`Đã khôi phục thành phẩm ${target.serialCode}.`);
        return;
      }

      const target = db.orders.find((o) => o.id === id);
      if (!target) return;
      let nextBatches = db.batches;
      let nextFg = db.finishedGoods;
      if (target.deletedRestoredStock && target.status !== 'cancelled') {
        nextBatches = db.batches.map((b) => {
          const deduct = target.items
            .filter((i) => i.sourceType === 'material_batch' && i.sourceId === b.id)
            .reduce((s, i) => s + i.qty, 0);
          return deduct > 0 ? { ...b, remainingQty: Math.max(0, Number((b.remainingQty - deduct).toFixed(4))) } : b;
        });
        nextFg = db.finishedGoods.map((f) => {
          const deduct = target.items
            .filter((i) => i.sourceType === 'finished_good' && i.sourceId === f.id)
            .reduce((s, i) => s + i.qty, 0);
          return deduct > 0 ? { ...f, remainingQty: Math.max(0, Number((f.remainingQty - deduct).toFixed(4))) } : f;
        });
      }
      const restored = restoreSoftDeletedRecord(target);
      delete restored.deletedRestoredStock;
      const log = makeLog('UPDATE', 'order', id, `Khôi phục đơn hàng ${target.orderCode} từ Thùng rác`, 'Khôi phục từ Thùng rác 30 ngày');
      await persistDb({
        ...db,
        batches: nextBatches,
        finishedGoods: nextFg,
        orders: db.orders.map((o) => (o.id === id ? restored : o)),
        logs: [log, ...db.logs].slice(0, AUDIT_LOG_POLICY.MAX_ENTRIES),
      });
      showToast(`Đã khôi phục đơn hàng ${target.orderCode}.`);
    },
    [db, makeLog, persistDb, showToast]
  );

  const permanentDeleteFromTrash = useCallback(
    async (entityType: TrashItemView['entityType'], id: string) => {
      await persistDb({
        ...db,
        batches: entityType === 'batch' ? db.batches.filter((b) => b.id !== id) : db.batches,
        finishedGoods:
          entityType === 'finished_good'
            ? db.finishedGoods.filter((f) => f.id !== id)
            : db.finishedGoods,
        orders: entityType === 'order' ? db.orders.filter((o) => o.id !== id) : db.orders,
      });
      showToast('Đã xóa vĩnh viễn bản ghi khỏi Thùng rác.');
    },
    [db, persistDb, showToast]
  );

  const emptyTrash = useCallback(async () => {
    await persistDb({
      ...db,
      batches: db.batches.filter((b) => !b.deleted),
      finishedGoods: db.finishedGoods.filter((f) => !f.deleted),
      orders: db.orders.filter((o) => !o.deleted),
    });
    showToast('Đã dọn sạch toàn bộ Thùng rác.');
  }, [db, persistDb, showToast]);

  return (
    <ErpiContext.Provider
      value={{
        db,
        isFirebaseReady: isFirebaseConfigured,
        user,
        authLoading,
        isDemoMode,
        isUnlocked,
        securityConfig,
        toast,
        showToast,
        loginGoogle,
        loginWithEmail,
        registerWithEmail,
        logoutGoogle,
        enterDemoMode,
        exitDemoMode,
        unlockApp,
        unlockWithBiometric,
        toggleBiometric,
        updateLayer2Security,
        updateAutoLockMinutes,
        verifyPin,
        lockApp,
        updatePin,
        addInboundBatch,
        adjustBatchStock,
        reportDefectiveBatchItem,
        resolveDefectiveItem,
        updateInboundBatch,
        deleteInboundBatch,
        addOverhead,
        deleteOverhead,
        createAssembly,
        updateFinishedGood,
        deleteFinishedGood,
        createOrder,
        updateOrderDeliveryStatus,
        updateOrder,
        deleteOrder,
        addWarrantyClaim,
        updateWarrantyClaimStatus,
        addOperatingLedgerEntry,
        deleteOperatingLedgerEntry,
        recordDebtPayment,
        saveCategory,
        deleteCategory,
        saveSupplier,
        deleteSupplier,
        saveProduct,
        deleteProduct,
        saveBomTemplate,
        deleteBomTemplate,
        updateSettings,
        restoreBackupData,
        resetDemoData,
        syncNttStore,
        lastSheetsSyncAt,
        syncSheetsNow,
        isOnline,
        offlineQueueCount,
        snapshots,
        createManualSnapshot,
        restoreFromSnapshot,
        trashItems,
        restoreFromTrash,
        permanentDeleteFromTrash,
        emptyTrash,
      }}
    >
      {children}
    </ErpiContext.Provider>
  );
};

export function useErpi(): ErpiContextValue {
  const ctx = useContext(ErpiContext);
  if (!ctx) throw new Error('useErpi must be used inside ErpiProvider');
  return ctx;
}
