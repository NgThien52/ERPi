import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import {
  LayoutDashboard,
  Boxes,
  Wrench,
  ShoppingCart,
  Settings,
  Lock,
  CheckCircle2,
  AlertCircle,
  Info,
  FlaskConical,
  RotateCcw,
  LogOut,
  BookOpen,
  ShieldCheck,
  Menu,
  X,
} from 'lucide-react';
import { useErpi } from './context/ErpiContext';
import { TabId } from './types/erpi';
import { LockScreen } from './components/LockScreen';
import { ProductTour } from './components/ProductTour';
import { TabInfoModal } from './components/TabInfoModal';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { DashboardTab } from './tabs/DashboardTab';
import { InventoryTab } from './tabs/InventoryTab';
import { AssemblyTab } from './tabs/AssemblyTab';
import { OrdersTab } from './tabs/OrdersTab';
import { WarrantyFinanceTab } from './tabs/WarrantyFinanceTab';
import { SettingsTab } from './tabs/SettingsTab';
import { initOtaUpdater } from './services/otaUpdater';

const NAV_ITEMS: { id: TabId; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: LayoutDashboard },
  { id: 'inventory', label: 'Kho vật tư', shortLabel: 'Kho', icon: Boxes },
  { id: 'assembly', label: 'Lắp ráp BOM', shortLabel: 'Lắp ráp', icon: Wrench },
  { id: 'orders', label: 'Đơn hàng', shortLabel: 'Đơn hàng', icon: ShoppingCart },
  { id: 'warranty_finance', label: 'Bảo hành & Thu chi', shortLabel: 'BH & Thu chi', icon: ShieldCheck },
  { id: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings },
];

export const App: React.FC = () => {
  const {
    db,
    isUnlocked,
    authLoading,
    isDemoMode,
    isFirebaseReady,
    user,
    isOnline,
    offlineQueueCount,
    enterDemoMode,
    exitDemoMode,
    resetDemoData,
    lockApp,
    toast,
    showToast,
  } = useErpi();
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [quickInboundProdId, setQuickInboundProdId] = useState<string | null>(null);
  const [showUserGuide, setShowUserGuide] = useState<boolean>(false);
  const [showTabInfo, setShowTabInfo] = useState<boolean>(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
  const lastBackPressRef = useRef<number>(0);

  // Initialize Capacitor OTA Updater (Android APK)
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    initOtaUpdater(db.settings.githubRepo, (msg) => showToast(msg, 'info')).then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [db.settings.githubRepo, showToast]);

  // Android Hardware Back Button handling (Global Rule 10)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let removeListener: (() => void) | undefined;

    CapApp.addListener('backButton', () => {
      if (mobileDrawerOpen) {
        setMobileDrawerOpen(false);
        return;
      }
      if (showTabInfo) {
        setShowTabInfo(false);
        return;
      }
      if (showUserGuide) {
        setShowUserGuide(false);
        return;
      }
      if (activeTab !== 'dashboard') {
        setActiveTab('dashboard');
        return;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        CapApp.exitApp();
      } else {
        lastBackPressRef.current = now;
        showToast('Nhấn Back lần nữa để thoát ứng dụng ERPi.', 'info');
      }
    }).then((handle) => {
      removeListener = () => handle.remove();
    });

    return () => {
      removeListener?.();
    };
  }, [activeTab, mobileDrawerOpen, showTabInfo, showUserGuide, showToast]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Đang khởi tạo hệ thống ERPi...</div>
      </div>
    );
  }

  if (!isUnlocked) {
    return <LockScreen />;
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col lg:flex-row desktop-workspace">
      {/* DESKTOP LEFT SIDEBAR */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[250px] lg:fixed lg:inset-y-0 bg-white border-r border-[#E2E8F0] z-30">
        <div className="px-5 py-5 border-b border-[#E2E8F0] flex items-center gap-3">
          <img
            src="./logo.png"
            alt="ERPi"
            className="w-10 h-10 rounded-xl object-contain bg-white border border-[#E2E8F0] p-0.5 shadow-xs shrink-0"
          />
          <div className="min-w-0">
            <div className="font-extrabold text-base lg:text-[20px] tracking-tight text-[#0F172A] leading-none">
              ERPi
            </div>
            <div className="text-[11px] lg:text-[13.5px] text-slate-500 truncate mt-1">{db.settings.shopName}</div>
          </div>
        </div>

        <nav data-tour="sidebar-nav" className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 lg:px-4 lg:py-3 rounded-xl text-sm lg:text-[15.5px] font-semibold transition ${
                  active
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E2E8F0] space-y-2">
          <div
            data-tour="demo-status"
            className="px-3 py-2 rounded-xl bg-slate-50 border border-[#E2E8F0] text-[11px] space-y-0.5"
          >
            <div className="font-bold text-[#0F172A] truncate">{db.settings.shopName}</div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Trạng thái:</span>
              <span
                className={`font-bold ${
                  isDemoMode
                    ? 'text-[#B45309]'
                    : isFirebaseReady && user
                      ? 'text-[#16A34A]'
                      : 'text-[#0284C7]'
                }`}
              >
                {isDemoMode
                  ? 'Đang xem Dữ liệu mẫu (Demo)'
                  : isFirebaseReady && user
                    ? 'Dữ liệu thực • Đã đồng bộ'
                    : 'Dữ liệu thực (Cục bộ)'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowUserGuide(true)}
            className="w-full py-2.5 px-3.5 rounded-[10px] border border-[#BFC9D6] bg-[#EDF1F6] hover:bg-slate-200/70 text-[#1E293B] text-[14px] font-semibold flex items-center justify-center gap-2 transition"
          >
            <BookOpen className="w-4 h-4 text-[#0369A1]" />
            Hướng dẫn sử dụng
          </button>
          <button
            type="button"
            onClick={isDemoMode ? exitDemoMode : enterDemoMode}
            title="Chế độ thử nghiệm tách biệt hoàn toàn, không ảnh hưởng dữ liệu thật"
            className={`w-full py-2.5 px-3.5 rounded-[10px] text-[14px] font-semibold flex items-center justify-center gap-2 transition ${
              isDemoMode
                ? 'bg-[#B45309] hover:bg-amber-800 text-[#F8FAFC] shadow-xs'
                : 'border border-[#BFC9D6] bg-[#EDF1F6] hover:bg-slate-200/70 text-[#0369A1]'
            }`}
          >
            {isDemoMode ? (
              <>
                <LogOut className="w-4 h-4" />
                Thoát Chế độ Demo
              </>
            ) : (
              <>
                <FlaskConical className="w-4 h-4" />
                Bật Chế độ Demo
              </>
            )}
          </button>
          <button
            type="button"
            onClick={lockApp}
            className="w-full py-2.5 px-3.5 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition"
          >
            <Lock className="w-4 h-4 text-[#0284C7]" />
            Khóa màn hình ngay
          </button>
        </div>
      </aside>

      {/* MOBILE SLIDE-OUT DRAWER (< 1024px) */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs erpi-modal-backdrop"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-[#E2E8F0] flex flex-col z-10 safe-top safe-bottom shadow-xl erpi-drawer-enter">
            <div className="px-4 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="./logo.png"
                  alt="ERPi"
                  className="w-9 h-9 rounded-xl object-contain bg-white border border-[#E2E8F0] p-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-extrabold text-base text-[#0F172A] leading-none">ERPi</div>
                  <div className="text-xs text-slate-500 truncate mt-1">{db.settings.shopName}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100"
                aria-label="Đóng danh mục"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileDrawerOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                      active
                        ? 'bg-[#1D4ED8] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-[#E2E8F0] space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  setShowUserGuide(true);
                }}
                className="w-full min-h-[44px] py-2.5 px-3.5 rounded-[10px] border border-[#BFC9D6] bg-[#EDF1F6] text-[#1E293B] text-sm font-semibold flex items-center justify-center gap-2"
              >
                <BookOpen className="w-4 h-4 text-[#0369A1]" />
                Hướng dẫn sử dụng
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  if (isDemoMode) exitDemoMode();
                  else enterDemoMode();
                }}
                className={`w-full min-h-[44px] py-2.5 px-3.5 rounded-[10px] text-sm font-semibold flex items-center justify-center gap-2 ${
                  isDemoMode
                    ? 'bg-[#B45309] text-[#F8FAFC]'
                    : 'border border-[#BFC9D6] bg-[#EDF1F6] text-[#0369A1]'
                }`}
              >
                {isDemoMode ? (
                  <>
                    <LogOut className="w-4 h-4" />
                    Thoát Chế độ Demo
                  </>
                ) : (
                  <>
                    <FlaskConical className="w-4 h-4" />
                    Bật Chế độ Demo
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  lockApp();
                }}
                className="w-full min-h-[44px] py-2.5 px-3.5 rounded-xl border border-[#E2E8F0] text-slate-700 text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4 text-[#0284C7]" />
                Khóa màn hình ngay
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 lg:pl-[250px] flex flex-col min-w-0">
        {/* TOP HEADER (Mobile & Desktop) */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0] safe-top">
          <div className="px-4 sm:px-6 lg:px-7 h-14 lg:h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-200/60"
                aria-label="Mở danh mục điều hướng"
              >
                <Menu className="w-6 h-6" />
              </button>
              <img
                src="./logo.png"
                alt="ERPi"
                className="lg:hidden w-8 h-8 rounded-lg object-contain bg-white border border-[#E2E8F0] p-0.5 shrink-0"
              />
              <div className="min-w-0 flex items-center gap-2.5">
                <h1 className="font-bold text-base sm:text-lg lg:text-[26px] text-[#0F172A] truncate">
                  {currentNav?.label}
                </h1>
                <button
                  type="button"
                  onClick={() => setShowTabInfo(true)}
                  title="Xem giải thích tính năng của trang này"
                  aria-label="Thông tin chi tiết trang"
                  className="w-8 h-8 rounded-full border border-[#BFC9D6] bg-[#EDF1F6] hover:bg-[#DCE6F7] text-[#0369A1] flex items-center justify-center transition shrink-0"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {(!isOnline || offlineQueueCount > 0) && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] lg:text-[13px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  {!isOnline
                    ? `Ngoại tuyến (Chờ đồng bộ: ${offlineQueueCount})`
                    : `Đang đồng bộ: ${offlineQueueCount}`}
                </span>
              )}
              <button
                type="button"
                onClick={lockApp}
                className="lg:hidden p-2 rounded-xl border border-[#E2E8F0] text-slate-600 hover:bg-slate-50"
                aria-label="Khóa ứng dụng"
              >
                <Lock className="w-4 h-4 text-[#0284C7]" />
              </button>
            </div>
          </div>
        </header>

        {/* DEMO MODE BANNER */}
        {isDemoMode && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-900 font-medium">
              <FlaskConical className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Đang xem <strong>Dữ liệu mẫu (Demo)</strong> — Mọi thao tác thử nghiệm sẽ không ảnh hưởng đến dữ liệu thật của bạn
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetDemoData}
                className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-800 font-semibold inline-flex items-center gap-1 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Đặt lại dữ liệu mẫu
              </button>
              <button
                type="button"
                onClick={exitDemoMode}
                className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold inline-flex items-center gap-1 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Thoát Demo & Quay về dữ liệu thật
              </button>
            </div>
          </div>
        )}

        {/* TAB VIEWPORT */}
        <main className="flex-1 p-4 sm:p-6 lg:px-7 lg:py-6 pb-24 lg:pb-8 w-full max-w-none">
          <AppErrorBoundary key={activeTab}>
            <div key={activeTab} className="erpi-page-enter">
              {activeTab === 'dashboard' && (
                <DashboardTab
                  onQuickInbound={(prodId) => {
                    setQuickInboundProdId(prodId);
                    setActiveTab('inventory');
                  }}
                />
              )}
              {activeTab === 'inventory' && (
                <InventoryTab
                  preselectedProductId={quickInboundProdId}
                  onClearPreselect={() => setQuickInboundProdId(null)}
                />
              )}
              {activeTab === 'assembly' && <AssemblyTab />}
              {activeTab === 'orders' && <OrdersTab />}
              {activeTab === 'warranty_finance' && <WarrantyFinanceTab />}
              {activeTab === 'settings' && <SettingsTab />}
            </div>
          </AppErrorBoundary>
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav
        data-tour="mobile-nav"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8F0] safe-bottom shadow-[0_-2px_10px_rgba(15,23,42,0.04)]"
      >
        <div className="grid grid-cols-6 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 transition ${
                  active ? 'text-[#0284C7]' : 'text-slate-500'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : ''}`} />
                <span className="text-[10px] font-semibold">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* TAB FEATURE INFO MODAL (i) */}
      <TabInfoModal
        open={showTabInfo}
        tabId={activeTab}
        onClose={() => setShowTabInfo(false)}
      />

      {/* INTERACTIVE SPOTLIGHT PRODUCT TOUR */}
      <ProductTour
        open={showUserGuide}
        activeTab={activeTab}
        onNavigateTab={(tab) => setActiveTab(tab)}
        onClose={() => setShowUserGuide(false)}
      />

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2.5 ${
              toast.type === 'error'
                ? 'bg-red-600 border-red-700 text-white'
                : toast.type === 'info'
                  ? 'bg-slate-900 border-slate-800 text-white'
                  : 'bg-[#16A34A] border-emerald-700 text-white'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : toast.type === 'info' ? (
              <Info className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
