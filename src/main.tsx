import React from 'react';
import ReactDOM from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { ErpiProvider } from './context/ErpiContext';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import App from './App';
import './index.css';

// Prevent white flash on Android WebView / browser boot
if (typeof document !== 'undefined') {
  document.documentElement.style.backgroundColor = '#DCE2EA';
  document.body.style.backgroundColor = '#DCE2EA';
}

// Safely notify @capgo/capacitor-updater on native Android
if (Capacitor.isNativePlatform()) {
  try {
    void CapacitorUpdater.notifyAppReady().catch(() => {});
  } catch {
    // Ignore if plugin unavailable
  }
}

// Global error fallback banner (never leave a blank white screen)
function showFatalFallbackBanner(msg: string) {
  if (typeof document === 'undefined') return;
  if (document.getElementById('erpi-fatal-banner')) return;
  const bar = document.createElement('div');
  bar.id = 'erpi-fatal-banner';
  bar.style.cssText =
    'position:fixed;bottom:16px;left:16px;right:16px;z-index:99999;background:#1E293B;color:#F8FAFC;padding:12px 16px;border-radius:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-family:sans-serif;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,0.25);';
  const text = document.createElement('span');
  text.textContent = `Đã phát hiện lỗi tạm thời: ${msg.slice(0, 90)}`;
  const btn = document.createElement('button');
  btn.textContent = 'Tải lại giao diện';
  btn.style.cssText =
    'background:#1D4ED8;color:#fff;border:none;padding:8px 12px;border-radius:8px;font-weight:600;cursor:pointer;flex-shrink:0;';
  btn.onclick = () => window.location.reload();
  bar.appendChild(text);
  bar.appendChild(btn);
  document.body.appendChild(bar);
}

if (typeof window !== 'undefined') {
  window.addEventListener('error', (ev) => {
    if (ev?.message) showFatalFallbackBanner(ev.message);
  });
  window.addEventListener('unhandledrejection', (ev) => {
    const reason = ev?.reason instanceof Error ? ev.reason.message : String(ev?.reason || '');
    if (reason && !reason.includes('auth/popup-closed-by-user')) {
      showFatalFallbackBanner(reason);
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary fallbackTitle="ERPi gặp sự cố hiển thị">
      <ErpiProvider>
        <App />
      </ErpiProvider>
    </AppErrorBoundary>
  </React.StrictMode>
);
