import * as XLSX from 'xlsx';
import { ErpiDatabase, SalesOrder } from '../types/erpi';
import { formatDateVN } from '../utils/format';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Xuất file sao lưu toàn bộ dữ liệu định dạng JSON (loại bỏ mật mã bảo mật Lớp 2)
 */
export function exportBackupJson(data: ErpiDatabase) {
  const { securityConfig: _sec, ...rest } = data;
  const { pinHash: _pin, ...safeSettings } = data.settings;
  const payload = {
    app: 'ERPi',
    exportedAt: new Date().toISOString(),
    data: {
      ...rest,
      settings: safeSettings,
    },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const dateTag = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `ERPi-Backup-${dateTag}.json`);
}

/**
 * Xây dựng dữ liệu bảng kê chuẩn Mẫu S1-HKD (Sổ chi tiết doanh thu bán hàng hóa, dịch vụ)
 * Tách bạch rõ Tiền hàng (doanh thu chịu thuế) và Phí ship thu hộ
 */
function buildS1HkdRows(orders: SalesOrder[]) {
  const validOrders = orders
    .filter((o) => !o.deleted && o.status !== 'cancelled' && o.deliveryStatus !== 'RETURNED')
    .sort((a, b) => new Date(a.orderDate).getTime() - new Date(b.orderDate).getTime());

  return validOrders.map((o, idx) => {
    const goodsNet = Math.max(0, o.goodsTotal - o.discount);
    const itemsSummary = o.items.map((i) => `${i.name} (x${i.qty})`).join('; ');
    return {
      STT: idx + 1,
      'Ngày ghi sổ': formatDateVN(o.orderDate),
      'Số chứng từ': o.orderCode,
      'Khách hàng': o.customerName,
      'SĐT': o.customerPhone,
      'Diễn giải hàng hóa': itemsSummary,
      'Doanh thu tiền hàng (VNĐ)': goodsNet,
      'Phí ship thu hộ (VNĐ)': o.shippingFee,
      'Tổng thu khách (VNĐ)': o.totalCollect,
      'Giá vốn hàng bán (VNĐ)': o.totalCogs,
      'Lợi nhuận ròng (VNĐ)': o.netProfit,
      'Đơn vị vận chuyển': o.carrier,
      'Mã vận đơn': o.trackingCode || '',
      'Ghi chú': o.note || '',
    };
  });
}

export function exportS1HkdExcel(orders: SalesOrder[], shopName: string) {
  const rows = buildS1HkdRows(orders);
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 16 },
    { wch: 22 },
    { wch: 14 },
    { wch: 42 },
    { wch: 22 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
    { wch: 24 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Mau_S1_HKD');
  const dateTag = new Date().toISOString().slice(0, 10);
  const safeShop = shopName.replace(/[^A-Za-z0-9]/g, '_').slice(0, 20) || 'ERPi';
  XLSX.writeFile(wb, `Mau_S1_HKD_${safeShop}_${dateTag}.xlsx`);
}

export function exportS1HkdCsv(orders: SalesOrder[]) {
  const rows = buildS1HkdRows(orders);
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const dateTag = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `Mau_S1_HKD_${dateTag}.csv`);
}

/**
 * Gửi dữ liệu tự động qua Webhook (Google Apps Script URL) sang Google Sheets
 */
export async function sendGoogleSheetsWebhook(
  webhookUrl: string,
  eventType: 'ORDER_CREATED' | 'INBOUND_CREATED' | 'OVERHEAD_CREATED' | 'TEST_PING',
  payload: unknown
): Promise<{ ok: boolean; message: string }> {
  const url = webhookUrl.trim();
  if (!url) {
    return { ok: false, message: 'Chưa cấu hình URL Webhook Google Sheets.' };
  }
  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'ERPi',
        eventType,
        timestamp: new Date().toISOString(),
        payload,
      }),
    });
    return { ok: true, message: 'Đã gửi dữ liệu sang Google Sheets Webhook.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Lỗi kết nối Webhook Google Sheets',
    };
  }
}
