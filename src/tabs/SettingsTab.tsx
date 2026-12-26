import React, { useEffect, useRef, useState } from 'react';
import {
  Shield,
  Database,
  FileSpreadsheet,
  Download,
  Upload,
  History,
  RefreshCw,
  Send,
  Plus,
  Trash2,
  Store,
  KeyRound,
  RotateCcw,
  BookOpen,
  FlaskConical,
  LogOut,
  Fingerprint,
  Lock,
  Copy,
} from 'lucide-react';
import { useErpi } from '../context/ErpiContext';
import {
  PasscodeMode,
  validatePasscodeForMode,
} from '../security/lockLayer2';
import { verifyBiometric } from '../security/biometricAuth';
import {
  exportBackupJson,
  exportS1HkdCsv,
  exportS1HkdExcel,
  sendGoogleSheetsWebhook,
} from '../services/exportService';
import { exportFullErpiExcel } from '../utils/excelExporter';
import appsScriptCode from '../../docs/GoogleAppsScript_Sync.gs?raw';
import { checkAndApplyOtaUpdate } from '../services/otaUpdater';
import { formatDateTimeVN, formatVND, generateId } from '../utils/format';
import { CarrierType, ErpiDatabase } from '../types/erpi';
import { PinAuditModal } from '../components/PinAuditModal';
import pkg from '../../package.json';

interface SettingsTabProps {
  onOpenGuide?: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({ onOpenGuide }) => {
  const {
    db,
    isFirebaseReady,
    user,
    isDemoMode,
    securityConfig,
    loginGoogle,
    logoutGoogle,
    enterDemoMode,
    exitDemoMode,
    updateSettings,
    updateLayer2Security,
    updateAutoLockMinutes,
    toggleBiometric,
    verifyPin,
    saveCategory,
    deleteCategory,
    saveSupplier,
    deleteSupplier,
    saveProduct,
    deleteProduct,
    deleteBomTemplate,
    restoreBackupData,
    resetDemoData,
    syncNttStore,
    lastSheetsSyncAt,
    syncSheetsNow,
    snapshots,
    createManualSnapshot,
    restoreFromSnapshot,
    trashItems,
    restoreFromTrash,
    permanentDeleteFromTrash,
    emptyTrash,
    showToast,
  } = useErpi();

  const [section, setSection] = useState<'general' | 'catalog' | 'reports' | 'logs'>('general');

  // General settings form
  const [shopName, setShopName] = useState(db.settings.shopName);
  const [industry, setIndustry] = useState(db.settings.industry || '');
  const [shopPhone, setShopPhone] = useState(db.settings.shopPhone);
  const [defaultLowStockThreshold, setDefaultLowStockThreshold] = useState(
    String(db.settings.defaultLowStockThreshold ?? 3)
  );
  const [defaultWarrantyMonths, setDefaultWarrantyMonths] = useState(
    String(db.settings.defaultWarrantyMonths ?? 6)
  );
  const [defaultShippingCarrier, setDefaultShippingCarrier] = useState<CarrierType>(
    db.settings.defaultShippingCarrier || 'SPX'
  );
  const [defaultShippingFee, setDefaultShippingFee] = useState(
    String(db.settings.defaultShippingFee ?? 0)
  );
  const [orderCodePrefix, setOrderCodePrefix] = useState(db.settings.orderCodePrefix || 'DH');
  const [lotCodePrefix, setLotCodePrefix] = useState(db.settings.lotCodePrefix || 'LO');
  const [qrLabelSize, setQrLabelSize] = useState<'50x30' | '40x30' | 'A6'>(
    db.settings.qrLabelSize || '50x30'
  );
  const [qrShowHotline, setQrShowHotline] = useState(db.settings.qrShowHotline ?? true);
  const [qrShowWarranty, setQrShowWarranty] = useState(db.settings.qrShowWarranty ?? true);
  const [webhookUrl, setWebhookUrl] = useState(db.settings.googleSheetsWebhookUrl);
  const [twoWaySync, setTwoWaySync] = useState(Boolean(db.settings.googleSheetsTwoWaySync));
  const [showScriptGuide, setShowScriptGuide] = useState(false);
  const [githubRepo, setGithubRepo] = useState(db.settings.githubRepo);

  useEffect(() => {
    setShopName(db.settings.shopName);
    setIndustry(db.settings.industry || '');
    setShopPhone(db.settings.shopPhone);
    setDefaultLowStockThreshold(String(db.settings.defaultLowStockThreshold ?? 3));
    setDefaultWarrantyMonths(String(db.settings.defaultWarrantyMonths ?? 6));
    setDefaultShippingCarrier(db.settings.defaultShippingCarrier || 'SPX');
    setDefaultShippingFee(String(db.settings.defaultShippingFee ?? 0));
    setOrderCodePrefix(db.settings.orderCodePrefix || 'DH');
    setLotCodePrefix(db.settings.lotCodePrefix || 'LO');
    setQrLabelSize(db.settings.qrLabelSize || '50x30');
    setQrShowHotline(db.settings.qrShowHotline ?? true);
    setQrShowWarranty(db.settings.qrShowWarranty ?? true);
    setWebhookUrl(db.settings.googleSheetsWebhookUrl);
    setTwoWaySync(Boolean(db.settings.googleSheetsTwoWaySync));
    setGithubRepo(db.settings.githubRepo);
  }, [db.settings]);

  // Layer 2 Security form
  const [selectedMode, setSelectedMode] = useState<PasscodeMode>(securityConfig.passcodeMode);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [bioToggling, setBioToggling] = useState(false);

  useEffect(() => {
    setSelectedMode(securityConfig.passcodeMode);
  }, [securityConfig.passcodeMode]);

  // Quick add catalog forms
  const [newCatName, setNewCatName] = useState('');
  const [newCatCode, setNewCatCode] = useState('');

  const [newSupName, setNewSupName] = useState('');
  const [newSupCode, setNewSupCode] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');

  const [newProdSku, setNewProdSku] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdCat, setNewProdCat] = useState(db.categories[0]?.id || '');
  const [newProdBaseUnit, setNewProdBaseUnit] = useState('cái');
  const [newProdBuyUnit, setNewProdBuyUnit] = useState('cái');
  const [newProdConv, setNewProdConv] = useState('1');
  const [newProdLow, setNewProdLow] = useState(String(db.settings.defaultLowStockThreshold ?? 3));
  const [newProdPrice, setNewProdPrice] = useState('100000');

  // Restore JSON modal
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = useState<ErpiDatabase | null>(null);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      shopName: shopName.trim() || 'ERPi',
      industry: industry.trim(),
      shopPhone: shopPhone.trim(),
      defaultLowStockThreshold: Math.max(0, Number(defaultLowStockThreshold) || 3),
      defaultWarrantyMonths: Math.max(0, Number(defaultWarrantyMonths) || 6),
      defaultShippingCarrier,
      defaultShippingFee: Math.max(0, Number(defaultShippingFee) || 0),
      orderCodePrefix: orderCodePrefix.trim().toUpperCase() || 'DH',
      lotCodePrefix: lotCodePrefix.trim().toUpperCase() || 'LO',
      qrLabelSize,
      qrShowHotline,
      qrShowWarranty,
      googleSheetsWebhookUrl: webhookUrl.trim(),
      googleSheetsTwoWaySync: twoWaySync,
      githubRepo: githubRepo.trim(),
    });
  };

  const handleChangeLayer2Passcode = async (e: React.FormEvent, useBiometricCheck = false) => {
    e.preventDefault();
    const check = validatePasscodeForMode(selectedMode, newPin);
    if (!check.valid) {
      showToast(check.error || 'Mật mã không hợp lệ.', 'error');
      return;
    }
    if (newPin !== confirmPin) {
      showToast('Xác nhận mật mã mới không khớp.', 'error');
      return;
    }

    if (useBiometricCheck) {
      const bio = await verifyBiometric(securityConfig.biometricCredentialId);
      if (!bio.ok) {
        showToast(bio.error || 'Xác thực vân tay thất bại.', 'error');
        return;
      }
    } else {
      const ok = await verifyPin(oldPin);
      if (!ok) {
        showToast('Mật mã hiện tại không chính xác.', 'error');
        return;
      }
    }

    await updateLayer2Security(
      selectedMode,
      newPin,
      `Đổi cấu hình mật mã Lớp 2 sang chế độ ${selectedMode}`
    );
    setOldPin('');
    setNewPin('');
    setConfirmPin('');
  };

  const handleToggleBiometric = async () => {
    if (bioToggling) return;
    setBioToggling(true);
    await toggleBiometric(!securityConfig.biometricEnabled);
    setBioToggling(false);
  };

  const handleTestWebhook = async () => {
    const res = await sendGoogleSheetsWebhook(webhookUrl, 'TEST_PING', {
      message: 'Kết nối thử nghiệm từ ERPi thành công!',
      shopName: db.settings.shopName,
    });
    showToast(res.message, res.ok ? 'success' : 'error');
  };

  const handleCheckOta = async () => {
    const res = await checkAndApplyOtaUpdate(githubRepo, (msg) => showToast(msg, 'info'));
    showToast(res.message, res.status === 'error' ? 'error' : 'info');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incoming = parsed.data ? parsed.data : parsed;
        if (!incoming || !Array.isArray(incoming.products) || !incoming.settings) {
          showToast('File JSON không đúng định dạng sao lưu ERPi.', 'error');
          return;
        }
        setPendingRestore(incoming as ErpiDatabase);
      } catch {
        showToast('Không thể đọc file JSON sao lưu.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="inline-flex flex-wrap bg-white border border-[#E2E8F0] rounded-xl p-1 shadow-xs gap-1">
        <button
          type="button"
          onClick={() => setSection('general')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
            section === 'general' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Shield className="w-4 h-4" />
          Cấu hình & Bảo mật
        </button>
        <button
          type="button"
          onClick={() => setSection('catalog')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
            section === 'catalog' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Thư viện & NCC
        </button>
        <button
          type="button"
          onClick={() => setSection('reports')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
            section === 'reports' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          Thuế S1-HKD & Backup
        </button>
        <button
          type="button"
          onClick={() => setSection('logs')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
            section === 'logs' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <History className="w-4 h-4" />
          Audit Logs ({db.logs.length})
        </button>
      </div>

      {/* SECTION 1: GENERAL & SECURITY */}
      {section === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={handleSaveGeneral}
            className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-5 h-fit"
          >
            {/* Khối 1: Thông tin Cửa hàng & Mặc định Vận hành */}
            <div className="space-y-3.5">
              <h3 className="font-bold text-[#0F172A]">
                1. Thông tin Cửa hàng & Mặc định Vận hành
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên cửa hàng (in trên tem QR)
                  </label>
                  <input
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ngành hàng / Lĩnh vực
                  </label>
                  <input
                    type="text"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="Điện tử, gia dụng, bán lẻ..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số điện thoại / Zalo hỗ trợ
                  </label>
                  <input
                    type="text"
                    value={shopPhone}
                    onChange={(e) => setShopPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Thời hạn bảo hành mặc định (tháng)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={defaultWarrantyMonths}
                    onChange={(e) => setDefaultWarrantyMonths(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ngưỡng cảnh báo hết tồn mặc định
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={defaultLowStockThreshold}
                    onChange={(e) => setDefaultLowStockThreshold(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Đơn vị vận chuyển ưu tiên
                  </label>
                  <select
                    value={defaultShippingCarrier}
                    onChange={(e) => setDefaultShippingCarrier(e.target.value as CarrierType)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
                  >
                    <option value="SPX">SPX</option>
                    <option value="GHTK">GHTK</option>
                    <option value="ViettelPost">ViettelPost</option>
                    <option value="J&T">J&amp;T</option>
                    <option value="Grab/Ahamove">Grab/Ahamove</option>
                    <option value="Trực tiếp">Trực tiếp</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phí giao hàng mặc định (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={defaultShippingFee}
                    onChange={(e) => setDefaultShippingFee(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tiền tố mã đơn hàng
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={orderCodePrefix}
                    onChange={(e) => setOrderCodePrefix(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tiền tố mã lô nhập
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={lotCodePrefix}
                    onChange={(e) => setLotCodePrefix(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Khổ tem in QR mặc định
                  </label>
                  <select
                    value={qrLabelSize}
                    onChange={(e) => setQrLabelSize(e.target.value as '50x30' | '40x30' | 'A6')}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-sm font-semibold"
                  >
                    <option value="50x30">50×30 mm</option>
                    <option value="40x30">40×30 mm</option>
                    <option value="A6">A6</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-semibold text-slate-700">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qrShowHotline}
                    onChange={(e) => setQrShowHotline(e.target.checked)}
                    className="rounded border-slate-300 text-[#0284C7]"
                  />
                  In SĐT lên tem QR
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qrShowWarranty}
                    onChange={(e) => setQrShowWarranty(e.target.checked)}
                    className="rounded border-slate-300 text-[#0284C7]"
                  />
                  In hạn bảo hành lên tem QR
                </label>
              </div>
            </div>

            {/* Khối 2: Tích hợp Google Sheets & Cập nhật ứng dụng (OTA) */}
            <div className="pt-4 border-t border-slate-200 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-[#0F172A]">
                  2. Tích hợp Google Sheets &amp; Cập nhật ứng dụng (OTA)
                </h3>
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-sky-50 text-[#0284C7]">
                  v{pkg.version}
                </span>
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Google Sheets Webhook URL (Google Apps Script)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleTestWebhook}
                    className="px-3 py-2 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5 text-[#0284C7]" />
                    Thử gửi
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-slate-50/70 p-3 text-xs">
                  <label className="inline-flex items-center gap-2 font-semibold text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={twoWaySync}
                      onChange={(e) => setTwoWaySync(e.target.checked)}
                      className="rounded border-slate-300 text-[#0284C7]"
                    />
                    Bật đồng bộ 2 chiều thời gian thực
                  </label>
                  {lastSheetsSyncAt && (
                    <span className="text-[11px] font-semibold text-[#16A34A]">
                      Vừa đồng bộ xong • {lastSheetsSyncAt}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(appsScriptCode);
                        showToast('Đã sao chép mã Google Apps Script vào bộ nhớ tạm!');
                      } catch {
                        showToast('Không thể sao chép tự động, hãy mở hướng dẫn để copy.', 'error');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#0284C7]" />
                    Sao chép mã Google Apps Script
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowScriptGuide((v) => !v)}
                    className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                  >
                    {showScriptGuide ? 'Ẩn hướng dẫn' : 'Hướng dẫn 3 bước'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void syncSheetsNow()}
                    className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Đồng bộ 2 chiều ngay
                  </button>
                  <button
                    type="button"
                    onClick={() => exportFullErpiExcel(db)}
                    className="px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Xuất Excel (.xlsx)
                  </button>
                </div>

                {showScriptGuide && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs text-slate-700 space-y-1">
                    <div className="font-bold text-[#0284C7]">Cài đặt Google Sheets 2 chiều (3 bước):</div>
                    <div>1. Mở Google Trang tính → <strong>Tiện ích mở rộng → Apps Script</strong>.</div>
                    <div>2. Xóa mã cũ, dán mã vừa sao chép vào và bấm Lưu.</div>
                    <div>3. Bấm <strong>Triển khai → Tùy chọn triển khai mới → Ứng dụng web</strong> (quyền: <em>Bất kỳ ai</em>), rồi dán URL vào ô trên.</div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kho GitHub cập nhật OTA Android (owner/repo)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={githubRepo}
                    onChange={(e) => setGithubRepo(e.target.value)}
                    placeholder="NgThien52/ERPi"
                    className="flex-1 px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleCheckOta}
                    className="px-3 py-2 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#0284C7]" />
                    Kiểm tra OTA
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold"
            >
              Lưu cấu hình hệ thống
            </button>
          </form>

          <div className="space-y-4">
            {/* Layer 1 + Layer 2 + Biometric Security Card */}
            <div
              data-tour="settings-security"
              className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#0284C7]" />
                  Bảo mật 2 Lớp & Đồng bộ Thiết bị
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-[#0284C7]">
                  SHA-256 + Salt
                </span>
              </div>

              {/* Layer 1 Account Info */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-[#0F172A] truncate">
                    Lớp 1 (Đám mây):{' '}
                    {user ? user.email || 'Đã xác thực' : 'Chưa đăng nhập Firebase'}
                  </div>
                  <div className="text-slate-500 font-mono text-[11px]">
                    {user
                      ? `UID: ${user.uid.slice(0, 10)}... • /erpi_private/${user.uid.slice(0, 8)}...`
                      : isFirebaseReady
                        ? 'Đăng nhập để đồng bộ máy tính & điện thoại'
                        : 'Chế độ lưu trữ cục bộ'}
                  </div>
                </div>
                {isFirebaseReady && (
                  <button
                    type="button"
                    onClick={() => (user ? logoutGoogle() : loginGoogle().catch(() => {}))}
                    className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-[#0284C7] shrink-0"
                  >
                    {user ? 'Đăng xuất tài khoản' : 'Đăng nhập Google'}
                  </button>
                )}
              </div>

              {/* Biometric Toggle & Auto-Lock */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#E2E8F0] p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                      <Fingerprint className="w-4 h-4 text-[#0284C7]" />
                      Mở khóa bằng Vân tay
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {securityConfig.biometricEnabled ? 'Đang bật' : 'Đang tắt'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={bioToggling}
                    onClick={handleToggleBiometric}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      securityConfig.biometricEnabled
                        ? 'bg-[#16A34A] text-white hover:bg-emerald-700'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {bioToggling
                      ? 'Đang xử lý...'
                      : securityConfig.biometricEnabled
                        ? 'Đang BẬT'
                        : 'Đang TẮT'}
                  </button>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] p-3">
                  <label className="block text-xs font-bold text-[#0F172A] mb-1">
                    Tự động khóa màn hình
                  </label>
                  <select
                    value={String(securityConfig.autoLockMinutes)}
                    onChange={(e) => void updateAutoLockMinutes(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-white"
                  >
                    <option value="1">Sau 1 phút không thao tác</option>
                    <option value="5">Sau 5 phút không thao tác</option>
                    <option value="15">Sau 15 phút không thao tác</option>
                    <option value="30">Sau 30 phút không thao tác</option>
                    <option value="0">Không tự động khóa</option>
                  </select>
                </div>
              </div>

              {/* Layer 2 Passcode Mode & Update Form */}
              <form
                onSubmit={(e) => void handleChangeLayer2Passcode(e, false)}
                className="space-y-3 pt-2 border-t border-slate-100"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Chế độ mật mã Lớp 2
                  </label>
                  <select
                    value={selectedMode}
                    onChange={(e) => {
                      setSelectedMode(e.target.value as PasscodeMode);
                      setNewPin('');
                      setConfirmPin('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold bg-white"
                  >
                    <option value="PIN_4">
                      1. Mã PIN 4 số tiêu chuẩn (Tự mở ngay khi đủ 4 số)
                    </option>
                    <option value="DECOY_4_TO_9">
                      2. Mật mã đánh lừa độ dài (Hiển thị giả 4 số, đặt thật 4–9 số)
                    </option>
                    <option value="ALPHANUMERIC">
                      3. Mật khẩu hỗn hợp (Chữ cái, số & ký hiệu đặc biệt 4–32 ký tự)
                    </option>
                  </select>
                  {selectedMode === 'DECOY_4_TO_9' && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1.5">
                      Chế độ đánh lừa: Màn hình khóa luôn chỉ hiển thị 4 chấm tròn, nhưng mật mã thật dài từ 4 đến 9 chữ số (bấm Mở khóa để xác nhận).
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="password"
                    value={oldPin}
                    onChange={(e) => setOldPin(e.target.value)}
                    placeholder={
                      securityConfig.isDefaultPin
                        ? 'Mã hiện tại (mặc định 1234)'
                        : 'Mật mã hiện tại'
                    }
                    className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
                    required
                  />
                  <input
                    type="password"
                    inputMode={selectedMode === 'ALPHANUMERIC' ? 'text' : 'numeric'}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder={
                      selectedMode === 'PIN_4'
                        ? 'Mã PIN mới (4 số)'
                        : selectedMode === 'DECOY_4_TO_9'
                          ? 'Mã mới (4–9 chữ số)'
                          : 'Mật khẩu mới (4–32 ký tự)'
                    }
                    className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
                    required
                  />
                  <input
                    type="password"
                    inputMode={selectedMode === 'ALPHANUMERIC' ? 'text' : 'numeric'}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    placeholder="Xác nhận mật mã mới"
                    className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
                    required
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Lưu mật mã Lớp 2
                  </button>
                  {securityConfig.biometricEnabled && (
                    <button
                      type="button"
                      onClick={(e) => void handleChangeLayer2Passcode(e, true)}
                      className="px-3.5 py-2 rounded-xl border border-[#0284C7]/30 bg-sky-50 hover:bg-sky-100 text-[#0284C7] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Fingerprint className="w-3.5 h-3.5" />
                      Xác nhận đổi bằng Vân tay
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* NTT Store Sync & Firebase Status */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                    <Store className="w-4 h-4 text-[#0284C7]" />
                    Đồng bộ bảng giá sang NTT Store
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {db.settings.nttStoreLastSync
                      ? `Lần đồng bộ cuối: ${formatDateTimeVN(db.settings.nttStoreLastSync)}`
                      : 'Chưa đồng bộ bảng giá công khai'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={syncNttStore}
                  className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Đồng bộ ngay
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#0284C7]" />
                  <span>
                    Trạng thái DB:{' '}
                    <strong className={isDemoMode ? 'text-amber-600' : 'text-[#16A34A]'}>
                      {isDemoMode
                        ? 'Chế độ Demo (Sandbox cục bộ)'
                        : user
                          ? `Firebase Realtime (${user.email})`
                          : 'Dữ liệu thực (Lưu cục bộ)'}
                    </strong>
                  </span>
                </div>
                {isFirebaseReady && (
                  <button
                    type="button"
                    onClick={() => (user ? logoutGoogle() : loginGoogle().catch(() => {}))}
                    className="text-[#0284C7] font-semibold hover:underline"
                  >
                    {user ? 'Đăng xuất' : 'Đăng nhập Google'}
                  </button>
                )}
              </div>
            </div>

            {/* User Guide & Demo Mode Controls */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <div>
                <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-amber-500" />
                  Hướng dẫn sử dụng & Dữ liệu mẫu (Demo)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Xem lại hướng dẫn 3 bước hoặc chuyển sang Chế độ Demo để thử nghiệm tính năng mà không ảnh hưởng dữ liệu thật.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {onOpenGuide && (
                  <button
                    type="button"
                    onClick={onOpenGuide}
                    className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#0284C7]" />
                    Xem hướng dẫn sử dụng
                  </button>
                )}
                {!isDemoMode ? (
                  <button
                    type="button"
                    onClick={enterDemoMode}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    Bật Chế độ Demo
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={resetDemoData}
                      className="px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Đặt lại dữ liệu mẫu
                    </button>
                    <button
                      type="button"
                      onClick={exitDemoMode}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Thoát Demo & Quay về dữ liệu thật
                    </button>
                  </>
                )}
              </div>
            </div>
            {/* Backup & Restore JSON */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <div>
                <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#0284C7]" />
                  Sao lưu &amp; Khôi phục Dữ liệu (JSON)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Xuất toàn bộ dữ liệu cửa hàng, kho, BOM và đơn hàng ra tệp JSON (không bao gồm mật mã bảo mật) hoặc khôi phục lại từ tệp sao lưu.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => exportBackupJson(db)}
                  className="px-3.5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Xuất tệp sao lưu (.json)
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Khôi phục từ tệp (.json)
                </button>
              </div>
            </div>
            {/* Layer 3: Daily Auto-Snapshots */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                    <History className="w-4 h-4 text-[#0284C7]" />
                    Lớp 3: Ảnh chụp nhanh định kỳ (Snapshots)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tự động chụp mỗi ngày vào IndexedDB &amp; /erpi_snapshots. Tự tạo bản dự phòng PRE_RESTORE trước khi khôi phục.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void createManualSnapshot()}
                  className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold shrink-0"
                >
                  Chụp nhanh ngay
                </button>
              </div>
              {snapshots.length === 0 ? (
                <p className="text-xs text-slate-400">Chưa có ảnh chụp nhanh nào.</p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto text-xs">
                  {snapshots.slice(0, 10).map((s) => (
                    <div key={s.dateKey} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F172A] font-mono">
                          {s.dateKey}{' '}
                          <span className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {s.triggerSource}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {s.summary.inventoryCount} lô • {s.summary.bomCount} BOM •{' '}
                          {s.summary.orderCount} đơn ({formatVND(s.summary.totalRevenue)})
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void restoreFromSnapshot(s.dateKey)}
                        className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] hover:bg-slate-50 text-xs font-semibold text-[#0284C7] shrink-0"
                      >
                        Khôi phục
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Layer 4: 30-Day Soft Recycle Bin */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                    <Trash2 className="w-4 h-4 text-[#DC2626]" />
                    Lớp 4: Thùng rác mềm (Lưu 30 ngày) ({trashItems.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Các lô vật tư, thành phẩm và đơn hàng đã xóa được giữ an toàn 30 ngày trước khi tự động dọn.
                  </p>
                </div>
                {trashItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void emptyTrash()}
                    className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#DC2626] text-xs font-semibold shrink-0"
                  >
                    Dọn sạch thùng rác
                  </button>
                )}
              </div>
              {trashItems.length === 0 ? (
                <p className="text-xs text-slate-400">Thùng rác đang trống.</p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto text-xs">
                  {trashItems.map((item) => (
                    <div
                      key={`${item.entityType}_${item.id}`}
                      className="py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F172A] truncate">
                          <span className="font-mono text-[#0284C7] mr-1.5">[{item.code}]</span>
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Lý do: {item.deletedReason} • Còn {item.daysRemaining} ngày
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void restoreFromTrash(item.entityType, item.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#16A34A] font-semibold"
                        >
                          Khôi phục
                        </button>
                        <button
                          type="button"
                          onClick={() => void permanentDeleteFromTrash(item.entityType, item.id)}
                          className="px-2 py-1 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50"
                          title="Xóa vĩnh viễn"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* SECTION 2: CATALOGS (CATEGORIES, SUPPLIERS, PRODUCTS, TEMPLATES) */}
      {section === 'catalog' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Categories */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <h3 className="font-bold text-[#0F172A] text-sm">Danh mục hàng hóa</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCatCode}
                  onChange={(e) => setNewCatCode(e.target.value.toUpperCase())}
                  placeholder="Mã (MCU)"
                  className="w-24 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-mono uppercase"
                />
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Tên danh mục..."
                  className="flex-1 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newCatName.trim()) return;
                    await saveCategory({
                      id: generateId('cat'),
                      code: newCatCode.trim() || 'CAT',
                      name: newCatName.trim(),
                      color: '#0284C7',
                    });
                    setNewCatName('');
                    setNewCatCode('');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#0284C7] text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {db.categories.map((c) => (
                  <div key={c.id} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-mono font-bold text-[#0284C7] mr-2">[{c.code}]</span>
                      <span className="font-medium">{c.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCategory(c.id)}
                      className="text-slate-400 hover:text-[#DC2626]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Suppliers */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <h3 className="font-bold text-[#0F172A] text-sm">Nhà cung cấp (NCC)</h3>
              <div className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newSupCode}
                  onChange={(e) => setNewSupCode(e.target.value.toUpperCase())}
                  placeholder="Viết tắt"
                  className="col-span-3 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-mono uppercase"
                />
                <input
                  type="text"
                  value={newSupName}
                  onChange={(e) => setNewSupName(e.target.value)}
                  placeholder="Tên NCC..."
                  className="col-span-5 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs"
                />
                <input
                  type="text"
                  value={newSupPhone}
                  onChange={(e) => setNewSupPhone(e.target.value)}
                  placeholder="SĐT"
                  className="col-span-3 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newSupName.trim() || !newSupCode.trim()) return;
                    await saveSupplier({
                      id: generateId('sup'),
                      shortCode: newSupCode.trim().toUpperCase(),
                      name: newSupName.trim(),
                      phone: newSupPhone.trim(),
                      avgRating: 5,
                      ratingCount: 1,
                      recentIssues: [],
                    });
                    setNewSupName('');
                    setNewSupCode('');
                    setNewSupPhone('');
                  }}
                  className="col-span-1 flex items-center justify-center rounded-xl bg-[#0284C7] text-white"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {db.suppliers.map((s) => (
                  <div key={s.id} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-mono font-bold text-[#0284C7] mr-2">
                        [{s.shortCode}]
                      </span>
                      <span className="font-medium">{s.name}</span>
                      <span className="text-amber-600 ml-2 font-semibold">★ {s.avgRating}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteSupplier(s.id)}
                      className="text-slate-400 hover:text-[#DC2626]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Products Catalog */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
            <h3 className="font-bold text-[#0F172A] text-sm">
              Thư viện Vật tư / Linh kiện ({db.products.length})
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              <input
                type="text"
                value={newProdSku}
                onChange={(e) => setNewProdSku(e.target.value.toUpperCase())}
                placeholder="Mã SP (SKU)"
                className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-mono uppercase"
              />
              <input
                type="text"
                value={newProdName}
                onChange={(e) => setNewProdName(e.target.value)}
                placeholder="Tên vật tư..."
                className="col-span-2 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs"
              />
              <select
                value={newProdCat}
                onChange={(e) => setNewProdCat(e.target.value)}
                className="px-2 py-1.5 rounded-xl border border-[#E2E8F0] text-xs bg-white"
              >
                {db.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newProdBaseUnit}
                onChange={(e) => setNewProdBaseUnit(e.target.value)}
                placeholder="ĐV cơ sở (cái)"
                className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs"
              />
              <input
                type="number"
                value={newProdConv}
                onChange={(e) => setNewProdConv(e.target.value)}
                placeholder="Hệ số QĐ"
                title="Hệ số quy đổi (VD: 1 cuộn = 100 mét -> nhập 100)"
                className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs"
              />
              <input
                type="number"
                value={newProdPrice}
                onChange={(e) => setNewProdPrice(e.target.value)}
                placeholder="Giá bán lẻ"
                className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newProdSku.trim() || !newProdName.trim()) return;
                  await saveProduct({
                    id: generateId('prod'),
                    sku: newProdSku.trim().toUpperCase(),
                    name: newProdName.trim(),
                    categoryId: newProdCat || db.categories[0]?.id || '',
                    baseUnit: newProdBaseUnit.trim() || 'cái',
                    purchaseUnit: newProdBuyUnit.trim() || newProdBaseUnit.trim() || 'cái',
                    conversionFactor: Math.max(1, Number(newProdConv) || 1),
                    lowStockThreshold: Math.max(1, Number(newProdLow) || 5),
                    defaultRetailPrice: Number(newProdPrice) || 0,
                  });
                  setNewProdSku('');
                  setNewProdName('');
                }}
                className="px-3 py-1.5 rounded-xl bg-[#0284C7] text-white text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm
              </button>
            </div>

            <div className="divide-y divide-slate-100 text-xs max-h-64 overflow-y-auto">
              {db.products.map((p) => (
                <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-[#0284C7] mr-2">[{p.sku}]</span>
                    <span className="font-semibold text-[#0F172A]">{p.name}</span>
                    <span className="text-slate-400 ml-2">
                      (QĐ: {p.conversionFactor} {p.baseUnit} • Cảnh báo ≤ {p.lowStockThreshold} •
                      Bán lẻ {formatVND(p.defaultRetailPrice)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteProduct(p.id)}
                    className="text-slate-400 hover:text-[#DC2626]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* BOM Templates */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-2">
            <h3 className="font-bold text-[#0F172A] text-sm">
              Mẫu lắp ráp BOM ({db.bomTemplates.length})
            </h3>
            <div className="divide-y divide-slate-100 text-xs">
              {db.bomTemplates.map((t) => (
                <div key={t.id} className="py-2 flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold text-[#0284C7] mr-2">[{t.skuPrefix}]</span>
                    <span className="font-semibold">{t.name}</span>
                    <span className="text-slate-400 ml-2">
                      ({t.items.length} linh kiện • Phụ phí {formatVND(t.defaultFlatFee)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteBomTemplate(t.id)}
                    className="text-slate-400 hover:text-[#DC2626]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: TAX REPORTS (S1-HKD) & BACKUP */}
      {section === 'reports' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
            <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[#16A34A]" />
              Báo cáo Thuế Hộ Kinh Doanh (Mẫu S1-HKD)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Xuất Sổ chi tiết doanh thu bán hàng hóa, dịch vụ theo chuẩn Mẫu S1-HKD. Tự động tách
              bạch <strong>Tiền hàng chịu thuế</strong> và <strong>Phí ship thu hộ</strong>, kèm giá
              vốn & lợi nhuận ròng từng đơn.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => exportS1HkdExcel(db.orders, db.settings.shopName)}
                className="px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Xuất Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => exportS1HkdCsv(db.orders)}
                className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Xuất CSV (.csv)
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
            <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
              <Database className="w-5 h-5 text-[#0284C7]" />
              Sao lưu & Khôi phục toàn bộ dữ liệu (.JSON)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Tải xuống toàn bộ dữ liệu kho, thành phẩm, đơn hàng, nhà cung cấp và Audit Logs dưới
              dạng file JSON để lưu trữ ngoại tuyến chống mất dữ liệu.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => exportBackupJson(db)}
                className="px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Tải Backup JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                Khôi phục JSON
              </button>
              {isDemoMode && (
                <button
                  type="button"
                  onClick={resetDemoData}
                  className="px-3.5 py-2.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Nạp lại Mock Data
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: AUDIT TRAIL LOGS */}
      {section === 'logs' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
              <History className="w-5 h-5 text-[#0284C7]" />
              Nhật ký Audit Trail (/erpi_private/logs)
            </h3>
            <span className="text-xs text-slate-500">Lưu tối đa 500 thao tác gần nhất</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {db.logs.map((log) => (
              <div key={log.id} className="py-3 space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        log.action === 'DELETE'
                          ? 'bg-red-50 text-[#DC2626]'
                          : log.action === 'UPDATE'
                            ? 'bg-amber-50 text-amber-700'
                            : log.action === 'SECURITY'
                              ? 'bg-purple-50 text-purple-700'
                              : 'bg-sky-50 text-[#0284C7]'
                      }`}
                    >
                      {log.action}
                    </span>
                    <span className="font-semibold text-[#0F172A]">{log.summary}</span>
                  </div>
                  <span className="text-slate-400">{formatDateTimeVN(log.timestamp)}</span>
                </div>
                <div className="text-slate-600">
                  Lý do: <span className="font-medium text-slate-800">{log.reason}</span> • Bởi:{' '}
                  <span className="text-slate-500">{log.actor}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <PinAuditModal
        open={Boolean(pendingRestore)}
        title="Xác nhận khôi phục dữ liệu từ Backup JSON"
        description="Toàn bộ dữ liệu hiện tại sẽ được thay thế bằng nội dung trong file sao lưu"
        confirmLabel="Khôi phục dữ liệu"
        danger
        onClose={() => setPendingRestore(null)}
        onConfirm={async (reason) => {
          if (pendingRestore) await restoreBackupData(pendingRestore, reason);
        }}
      />
    </div>
  );
};
