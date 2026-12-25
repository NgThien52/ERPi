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
} from 'lucide-react';
import { useErpi } from './context/ErpiContext';
import { TabId } from './types/erpi';
import { LockScreen } from './components/LockScreen';
import { DashboardTab } from './tabs/DashboardTab';
import { InventoryTab } from './tabs/InventoryTab';
import { AssemblyTab } from './tabs/AssemblyTab';
import { OrdersTab } from './tabs/OrdersTab';
import { SettingsTab } from './tabs/SettingsTab';
import { initOtaUpdater } from './services/otaUpdater';

const NAV_ITEMS: { id: TabId; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: LayoutDashboard },
  { id: 'inventory', label: 'Kho vật tư', shortLabel: 'Kho', icon: Boxes },
  { id: 'assembly', label: 'Lắp ráp BOM', shortLabel: 'Lắp ráp', icon: Wrench },
  { id: 'orders', label: 'Đơn hàng', shortLabel: 'Đơn hàng', icon: ShoppingCart },
  { id: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings },
];

export const App: React.FC = () => {
  const { db, isUnlocked, authLoading, isDemoMode, lockApp, toast, showToast } = useErpi();
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [quickInboundProdId, setQuickInboundProdId] = useState<string | null>(null);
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
  }, [activeTab, showToast]);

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
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col lg:flex-row">
      {/* DESKTOP LEFT SIDEBAR */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#E2E8F0] z-30">
        <div className="px-5 py-5 border-b border-[#E2E8F0] flex items-center gap-3">
          <img
            src="./logo.png"
            alt="ERPi"
            className="w-10 h-10 rounded-xl object-contain bg-white border border-[#E2E8F0] p-0.5 shadow-xs shrink-0"
          />
          <div className="min-w-0">
            <div className="font-extrabold text-base tracking-tight text-[#0F172A] leading-none">
              ERPi
            </div>
            <div className="text-[11px] text-slate-500 truncate mt-1">{db.settings.shopName}</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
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
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-[#E2E8F0] text-[11px] flex items-center justify-between">
            <span className="text-slate-500">Dữ liệu:</span>
            <span className={`font-bold ${isDemoMode ? 'text-amber-600' : 'text-[#16A34A]'}`}>
              {isDemoMode ? 'Mock Demo' : 'Firebase Live'}
            </span>
          </div>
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

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* TOP HEADER (Mobile & Desktop) */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0] safe-top">
          <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="./logo.png"
                alt="ERPi"
                className="lg:hidden w-8 h-8 rounded-lg object-contain bg-white border border-[#E2E8F0] p-0.5 shrink-0"
              />
              <div className="min-w-0">
                <h1 className="font-bold text-base sm:text-lg text-[#0F172A] truncate">
                  {currentNav?.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  isDemoMode ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-[#16A34A]'
                }`}
              >
                {isDemoMode ? 'Chế độ Kiểm thử (Mock)' : 'Đồng bộ Real-time'}
              </span>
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

        {/* TAB VIEWPORT */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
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
          {activeTab === 'settings' && <SettingsTab />}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8F0] safe-bottom shadow-[0_-2px_10px_rgba(15,23,42,0.04)]">
        <div className="grid grid-cols-5 h-16">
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
