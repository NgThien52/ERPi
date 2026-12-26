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
import { AUDIT_LOG_POLICY } from '../utils/auditLogger';
import appsScriptCode from '../../docs/GoogleAppsScript_Sync.gs?raw';
import { checkAndApplyOtaUpdate } from '../services/otaUpdater';
import { formatDateTimeVN, formatVND, generateId } from '../utils/format';
import { ErpiDatabase } from '../types/erpi';
import { PinAuditModal } from '../components/PinAuditModal';
import pkg from '../../package.json';

export const SettingsTab: React.FC = () => {
  const {
    db,
    isFirebaseReady,
    user,
    isDemoMode,
    securityConfig,
    loginGoogle,
    logoutGoogle,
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

  const [section, setSection] = useState<'general' | 'data_sync' | 'catalog' | 'reports' | 'logs'>('general');
  const [logSearch, setLogSearch] = useState('');
  const [logModuleFilter, setLogModuleFilter] = useState<'ALL' | 'inbound' | 'overhead' | 'assembly' | 'order' | 'settings'>('ALL');
  const [logVisibleCount, setLogVisibleCount] = useState(50);

  // General settings form
  const [shopName, setShopName] = useState(db.settings.shopName);
  const [industry, setIndustry] = useState(db.settings.industry || '');
  const [shopPhone, setShopPhone] = useState(db.settings.shopPhone);
  const [webhookUrl, setWebhookUrl] = useState(db.settings.googleSheetsWebhookUrl);
  const [showScriptGuide, setShowScriptGuide] = useState(false);
  const [githubRepo, setGithubRepo] = useState(db.settings.githubRepo);

  useEffect(() => {
    setShopName(db.settings.shopName);
    setIndustry(db.settings.industry || '');
    setShopPhone(db.settings.shopPhone);
    setWebhookUrl(db.settings.googleSheetsWebhookUrl);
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
  const [newProdLow, setNewProdLow] = useState('3');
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
      googleSheetsWebhookUrl: webhookUrl.trim(),
      githubRepo: githubRepo.trim(),
    });
  };

  const handleToggleTwoWaySync = async () => {
    const isCurrentlyOn = Boolean(db.settings.googleSheetsTwoWaySync);
    if (isCurrentlyOn) {
      await updateSettings(
        { googleSheetsTwoWaySync: false },
        'Tắt chế độ tự động Đồng bộ 2 chiều Google Sheets'
      );
      showToast('Đã tắt tự động Đồng bộ 2 chiều.', 'info');
      return;
    }
    const url = webhookUrl.trim();
    if (!url) {
      showToast('Vui lòng nhập Google Sheets Webhook URL trước khi bật Đồng bộ 2 chiều.', 'error');
      return;
    }
    await updateSettings(
      {
        googleSheetsWebhookUrl: url,
        googleSheetsTwoWaySync: true,
      },
      'Bật chế độ tự động Đồng bộ 2 chiều Google Sheets'
    );
    await syncSheetsNow();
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
          onClick={() => setSection('data_sync')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
            section === 'data_sync' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Database className="w-4 h-4" />
          Dữ liệu &amp; Đồng bộ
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
          Thuế S1-HKD
        </button>
        <button
          type="button"
          onClick={() => setSection('logs')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
            section === 'logs' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <History className="w-4 h-4" />
          Audit Logs ({db.logs.length.toLocaleString('vi-VN')} / 2.000)
        </button>
      </div>

      {/* SECTION 1: GENERAL & SECURITY */}
      {section === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={handleSaveGeneral}
            className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-5 h-fit"
          >
            {/* Khối 1: Thông tin Cửa hàng / Xưởng */}
            <div className="space-y-3.5">
              <h3 className="font-bold text-[#0F172A]">
                1. Thông tin Cửa hàng / Xưởng
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên cửa hàng / Xưởng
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
            </div>

            {/* Khối 2: Cập nhật ứng dụng Android (OTA) */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-[#0F172A]">
                  2. Cập nhật ứng dụng Android (OTA)
                </h3>
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-sky-50 text-[#0284C7]">
                  v{pkg.version}
                </span>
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
            {/* Khóa Ứng Dụng & Sinh Trắc Học */}
            <div
              data-tour="settings-security"
              className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#0284C7]" />
                  Khóa Ứng Dụng &amp; Sinh Trắc Học
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-[#0284C7]">
                  SHA-256 + Salt
                </span>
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
                    Chế độ mật khẩu mở khóa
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
                      1. Mã PIN 4 số tiêu chuẩn (Xác nhận bằng nút Mở khóa)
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
                    Lưu mật khẩu mới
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
          </div>
        </div>
      )}

      {/* SECTION 2: DATA, SYNC & BACKUP CENTER */}
      {section === 'data_sync' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {/* Cột trái: Đồng bộ & Xuất dữ liệu */}
          <div className="space-y-4">
            {/* Tài khoản Đám mây & Đồng bộ Thiết bị (Firebase) */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#0284C7]" />
                  Tài khoản Đám mây &amp; Đồng bộ Thiết bị (Firebase)
                </h3>
                {user ? (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#16A34A]">
                    Đã kết nối Đám mây
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    Đang lưu cục bộ trên thiết bị này
                  </span>
                )}
              </div>

              {user ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] truncate">
                      {user.email || 'Đã xác thực'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      UID: {user.uid.slice(0, 10)}... • /erpi_private/{user.uid.slice(0, 8)}...
                    </div>
                  </div>
                  {isFirebaseReady && (
                    <button
                      type="button"
                      onClick={() => logoutGoogle()}
                      className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-red-50 hover:text-[#DC2626] text-xs font-semibold text-slate-700 shrink-0 transition"
                    >
                      Đăng xuất
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 flex-1 min-w-[200px]">
                    Đăng nhập tài khoản Google hoặc thư điện tử để tự động đồng bộ dữ liệu giữa máy tính và điện thoại.
                  </p>
                  {isFirebaseReady ? (
                    <button
                      type="button"
                      onClick={() => loginGoogle().catch(() => {})}
                      className="px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold shrink-0 transition"
                    >
                      Đăng nhập Đồng bộ Đám mây
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-slate-400">
                      Chưa cấu hình Firebase
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Google Sheets 2 chiều & Xuất Excel */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3.5">
              <div>
                <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#0284C7]" />
                  Đồng bộ 2 chiều Google Sheets &amp; Xuất Excel
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kết nối Google Apps Script để đồng bộ dữ liệu hai chiều tự động hoặc xuất toàn bộ 4 bảng ra tệp Excel (.xlsx).
                </p>
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Google Sheets Webhook URL (Google Apps Script)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleTestWebhook}
                    className="px-3 py-2 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5 text-[#0284C7]" />
                    Thử gửi
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateSettings({ googleSheetsWebhookUrl: webhookUrl.trim() });
                      showToast('Đã lưu cấu hình đồng bộ Google Sheets!');
                    }}
                    className="px-3 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold"
                  >
                    Lưu cấu hình đồng bộ
                  </button>
                </div>

                {lastSheetsSyncAt && (
                  <div className="text-[11px] font-semibold text-[#0369A1]">
                    Lần đồng bộ gần nhất • {lastSheetsSyncAt}
                  </div>
                )}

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
                    onClick={() => void handleToggleTwoWaySync()}
                    className={`px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                      db.settings.googleSheetsTwoWaySync
                        ? 'bg-[#0369A1] hover:bg-[#1E40AF]'
                        : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
                    }`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${db.settings.googleSheetsTwoWaySync ? 'animate-spin' : ''}`} />
                    {db.settings.googleSheetsTwoWaySync
                      ? 'Đang bật Đồng bộ 2 chiều (Bấm để tắt)'
                      : 'Đồng bộ 2 chiều'}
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
            </div>

            {/* NTT Store Sync */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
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
                  className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Đồng bộ ngay
                </button>
              </div>
            </div>

            {/* Backup & Restore JSON (duy nhất) */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <div>
                <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#0284C7]" />
                  Sao lưu &amp; Khôi phục Toàn bộ Dữ liệu (.JSON)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Tải xuống toàn bộ dữ liệu cửa hàng, kho, thành phẩm, đơn hàng, nhà cung cấp và Audit Logs dưới dạng tệp JSON (không bao gồm mật mã bảo mật) hoặc khôi phục lại từ tệp sao lưu.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => exportBackupJson(db)}
                  className="px-3.5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải Backup JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Khôi phục JSON
                </button>
                {isDemoMode && (
                  <button
                    type="button"
                    onClick={resetDemoData}
                    className="px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Nạp lại Mock Data
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Cột phải: Bảo vệ & Khôi phục đa tầng */}
          <div className="space-y-4">
            {/* Layer 3: Session Open Snapshots (7-day retention) */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                    <History className="w-4 h-4 text-[#0284C7]" />
                    Bản sao lưu nhanh theo phiên mở (Snapshots)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tự động lưu đóng băng toàn bộ dữ liệu mỗi lần mở ứng dụng (nếu có thay đổi) và tự động dọn dẹp sau 7 ngày.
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
                <p className="text-xs text-slate-400">Chưa có bản sao lưu nhanh nào.</p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto text-xs">
                  {snapshots.slice(0, 15).map((s) => {
                    const sourceLabel =
                      s.triggerSource === 'APP_OPEN'
                        ? 'Tự động khi mở app'
                        : s.triggerSource === 'PRE_RESTORE'
                          ? 'Dự phòng trước khôi phục'
                          : s.triggerSource === 'MANUAL'
                            ? 'Lưu thủ công'
                            : 'Tự động hằng ngày';
                    const keyId = s.snapshotId || s.dateKey;
                    return (
                      <div key={keyId} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F172A]">
                            {s.createdAt ? formatDateTimeVN(new Date(s.createdAt).toISOString()) : keyId}{' '}
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-[#0369A1] ml-1">
                              {sourceLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {s.summary.inventoryCount} lô • {s.summary.bomCount} BOM •{' '}
                            {s.summary.orderCount} đơn ({formatVND(s.summary.totalRevenue)})
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void restoreFromSnapshot(keyId)}
                          className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] hover:bg-slate-50 text-xs font-semibold text-[#0284C7] shrink-0"
                        >
                          Khôi phục
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Layer 4: 30-Day Soft Recycle Bin */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                    <Trash2 className="w-4 h-4 text-[#DC2626]" />
                    Thùng rác dữ liệu mềm (Lưu giữ 30 ngày) ({trashItems.length})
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
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto text-xs">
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
                          Khôi phục ngay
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

      {/* SECTION 3: TAX REPORTS (S1-HKD) */}
      {section === 'reports' && (
        <div className="max-w-2xl">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3">
            <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[#16A34A]" />
              Báo cáo Thuế Hộ / Cá Nhân Kinh Doanh (Mẫu S1-HKD)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Xuất Sổ chi tiết doanh thu bán hàng hóa, dịch vụ theo chuẩn Mẫu S1-HKD. Tự động tách
              bạch <strong>Tiền hàng chịu thuế</strong> và <strong>Phí ship thu hộ</strong>, kèm giá
              vốn &amp; lợi nhuận ròng từng đơn.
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
        </div>
      )}

      {/* SECTION 4: AUDIT TRAIL LOGS */}
      {section === 'logs' && (() => {
        const q = logSearch.trim().toLowerCase();
        const filteredLogs = db.logs.filter((log) => {
          if (logModuleFilter !== 'ALL' && log.entity !== logModuleFilter) return false;
          if (!q) return true;
          return (
            log.summary.toLowerCase().includes(q) ||
            log.reason.toLowerCase().includes(q) ||
            log.actor.toLowerCase().includes(q) ||
            log.entityId.toLowerCase().includes(q) ||
            log.action.toLowerCase().includes(q)
          );
        });
        const visibleLogs = filteredLogs.slice(0, logVisibleCount);
        const usagePercent = Math.min(100, Math.round((db.logs.length / AUDIT_LOG_POLICY.MAX_ENTRIES) * 100));

        return (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
                  <History className="w-5 h-5 text-[#0284C7]" />
                  Nhật ký Audit Trail (/erpi_private/logs)
                </h3>
                <div className="mt-1.5 flex items-center gap-2.5 text-xs text-slate-500">
                  <div className="w-36 h-2 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                    <div
                      className="h-full bg-[#1D4ED8] transition-all"
                      style={{ width: `${usagePercent}%` }}
                    />
                  </div>
                  <span className="font-mono font-semibold text-slate-700">
                    {db.logs.length.toLocaleString('vi-VN')} / 2.000 dòng ({usagePercent}%)
                  </span>
                </div>
              </div>
              <span className="text-xs text-slate-500">
                Lưu tối đa 2.000 thao tác gần nhất (tự động xóa bản cũ nhất khi vượt ngưỡng)
              </span>
            </div>

            {/* Tìm kiếm & Lọc theo phân hệ */}
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={logSearch}
                onChange={(e) => {
                  setLogSearch(e.target.value);
                  setLogVisibleCount(50);
                }}
                placeholder="Tìm nhanh theo nội dung, lý do, mã hoặc người thao tác..."
                className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs"
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'inbound', label: 'Kho vật tư' },
                  { id: 'assembly', label: 'Lắp ráp BOM' },
                  { id: 'order', label: 'Đơn hàng' },
                  { id: 'overhead', label: 'Chi phí' },
                  { id: 'settings', label: 'Cài đặt & Bảo mật' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setLogModuleFilter(m.id as typeof logModuleFilter);
                      setLogVisibleCount(50);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      logModuleFilter === m.id
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
              {visibleLogs.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  Không tìm thấy bản ghi nhật ký phù hợp.
                </p>
              ) : (
                visibleLogs.map((log) => (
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
                ))
              )}
            </div>

            {filteredLogs.length > logVisibleCount && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setLogVisibleCount((c) => c + 50)}
                  className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#1D4ED8] transition"
                >
                  Tải thêm 50 dòng cũ hơn (còn {filteredLogs.length - logVisibleCount} dòng)
                </button>
              </div>
            )}
          </div>
        );
      })()}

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
