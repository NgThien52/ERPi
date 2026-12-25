import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

const STORAGE_VERSION_KEY = 'erpi_ota_version_code';

export interface OtaVersionManifest {
  version: string;
  versionCode: number;
  url?: string;
  notes?: string;
}

export interface OtaCheckResult {
  status: 'up_to_date' | 'updated' | 'web_skipped' | 'error';
  message: string;
  remoteVersion?: string;
}

function getBaseReleaseUrl(githubRepo: string): string {
  const cleanRepo = (githubRepo || 'NgThien52/ERPi').trim().replace(/^\/+|\/+$/g, '');
  return `https://github.com/${cleanRepo}/releases/download/latest`;
}

export async function initOtaUpdater(
  githubRepo: string,
  onStatus?: (msg: string) => void
): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  try {
    // Thông báo ứng dụng khởi động thành công để tránh rollback
    await CapacitorUpdater.notifyAppReady();
  } catch (err) {
    console.warn('[OTA] notifyAppReady error:', err);
  }

  // Kiểm tra cập nhật ngay khi mở app
  checkAndApplyOtaUpdate(githubRepo, onStatus).catch(() => {});

  // Kiểm tra lại mỗi khi người dùng đưa app từ nền lên foreground
  const listener = await App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      checkAndApplyOtaUpdate(githubRepo, onStatus).catch(() => {});
    }
  });

  return () => {
    listener.remove();
  };
}

export async function checkAndApplyOtaUpdate(
  githubRepo: string,
  onStatus?: (msg: string) => void
): Promise<OtaCheckResult> {
  if (!Capacitor.isNativePlatform()) {
    return {
      status: 'web_skipped',
      message: 'Đang chạy trên trình duyệt Web (OTA chỉ kích hoạt trên Android APK).',
    };
  }

  try {
    const baseUrl = getBaseReleaseUrl(githubRepo);
    const versionUrl = `${baseUrl}/version.json?t=${Date.now()}`;
    const resp = await fetch(versionUrl, { cache: 'no-store' });
    if (!resp.ok) {
      return { status: 'error', message: `Không thể tải version.json (HTTP ${resp.status})` };
    }

    const manifest = (await resp.json()) as OtaVersionManifest;
    const localVersionCode = Number(localStorage.getItem(STORAGE_VERSION_KEY) || '0');

    if (!manifest.versionCode || manifest.versionCode <= localVersionCode) {
      return {
        status: 'up_to_date',
        message: `Đã ở phiên bản mới nhất (${manifest.version || localVersionCode})`,
        remoteVersion: manifest.version,
      };
    }

    onStatus?.(`Đang tải ngầm bản cập nhật OTA v${manifest.version}...`);
    const bundleUrl = manifest.url || `${baseUrl}/web-bundle.zip`;
    const bundle = await CapacitorUpdater.download({
      url: bundleUrl,
      version: String(manifest.versionCode),
    });

    localStorage.setItem(STORAGE_VERSION_KEY, String(manifest.versionCode));
    onStatus?.(`Đang áp dụng bản cập nhật v${manifest.version}...`);
    await CapacitorUpdater.set(bundle);

    return {
      status: 'updated',
      message: `Đã cập nhật thành công lên v${manifest.version}`,
      remoteVersion: manifest.version,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi không xác định khi kiểm tra OTA';
    return { status: 'error', message: msg };
  }
}
