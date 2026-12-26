import { AppSettings, SalesOrder } from '../types/erpi';
import { formatDateVN, formatVND } from './format';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Kết xuất Ảnh Phiếu Bảo Hành & Xác Nhận Đơn Hàng Điện Tử (1080 x 1350 px) bằng HTML5 Canvas.
 */
export function renderWarrantyCardDataUrl(order: SalesOrder, settings: AppSettings): string {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background
  ctx.fillStyle = '#EDF1F6';
  ctx.fillRect(0, 0, width, height);

  // Outer Card
  drawRoundedRect(ctx, 44, 44, width - 88, height - 88, 28);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1D4ED8';
  ctx.stroke();

  // Header Banner
  drawRoundedRect(ctx, 44, 44, width - 88, 190, 28);
  ctx.fillStyle = '#1D4ED8';
  ctx.fill();
  ctx.fillRect(44, 180, width - 88, 54); // Flatten bottom corners of header

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 42px "Segoe UI", Arial, sans-serif';
  ctx.fillText(settings.shopName || 'ERPi Store', 88, 118);

  ctx.font = '600 26px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#DBEAFE';
  ctx.fillText(
    `PHIẾU BẢO HÀNH & XÁC NHẬN ĐƠN HÀNG${settings.shopPhone ? ` • Hotline/Zalo: ${settings.shopPhone}` : ''}`,
    88,
    172
  );

  // Order Meta Box
  let y = 276;
  drawRoundedRect(ctx, 84, y, width - 168, 168, 18);
  ctx.fillStyle = '#EDF1F6';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();

  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Mã đơn: ${order.orderCode}`, 114, y + 52);
  ctx.font = '600 24px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText(`Ngày lập: ${formatDateVN(order.orderDate)}`, 640, y + 52);

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Khách hàng: ${order.customerName}`, 114, y + 102);
  ctx.fillText(`SĐT: ${order.customerPhone || '—'}`, 640, y + 102);

  ctx.font = '500 22px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#475569';
  const addr = (order.customerAddress || 'Mua trực tiếp / Không có địa chỉ').slice(0, 68);
  ctx.fillText(`Địa chỉ: ${addr}`, 114, y + 144);

  // Items List
  y = 482;
  ctx.fillStyle = '#1D4ED8';
  ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText('DANH SÁCH SẢN PHẨM', 84, y);

  y += 22;
  drawRoundedRect(ctx, 84, y, width - 168, 320, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  let itemY = y + 48;
  const visibleItems = order.items.slice(0, 5);
  for (const item of visibleItems) {
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 24px "Segoe UI", Arial, sans-serif';
    const label = `${item.qty}x ${item.name}`.slice(0, 44);
    ctx.fillText(label, 114, itemY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#1D4ED8';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText(formatVND(item.unitPrice * item.qty), width - 114, itemY);
    ctx.textAlign = 'left';

    itemY += 56;
  }
  if (order.items.length > 5) {
    ctx.fillStyle = '#64748B';
    ctx.font = 'italic 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`... và ${order.items.length - 5} sản phẩm khác`, 114, itemY);
  }

  // Highlighted Warranty Box
  y = 856;
  drawRoundedRect(ctx, 84, y, width - 168, 130, 18);
  ctx.fillStyle = '#DBEAFE';
  ctx.fill();
  ctx.strokeStyle = '#1D4ED8';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const wMonths = order.warrantyMonths ?? 0;
  let expiryText = 'Không áp dụng bảo hành';
  if (wMonths > 0 || order.warrantyExpiry) {
    if (order.warrantyExpiry) {
      expiryText = formatDateVN(order.warrantyExpiry);
    } else {
      const d = new Date(order.orderDate);
      d.setMonth(d.getMonth() + wMonths);
      expiryText = formatDateVN(d.toISOString());
    }
  }

  ctx.fillStyle = '#1E3A8A';
  ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Thời hạn bảo hành: ${wMonths} tháng`, 114, y + 54);
  ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Hạn bảo hành đến ngày: ${expiryText}`, 114, y + 100);

  // Payment Summary Box
  y = 1016;
  drawRoundedRect(ctx, 84, y, width - 168, 224, 18);
  ctx.fillStyle = '#EDF1F6';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  const netGoods = Math.max(0, order.goodsTotal - order.discount);
  const deposit = order.depositAmount ?? 0;
  const remaining = order.remainingCod ?? Math.max(0, order.totalCollect - deposit);

  const summaryRows: [string, string, string][] = [
    ['Tổng tiền hàng (sau giảm giá):', formatVND(netGoods), '#1E293B'],
    ['Phí vận chuyển:', formatVND(order.shippingFee), '#475569'],
    ['Đã đặt cọc / Đã thanh toán:', formatVND(deposit), '#047857'],
    ['Số tiền thanh toán còn lại (COD):', formatVND(remaining), '#1D4ED8'],
  ];

  let sy = y + 48;
  summaryRows.forEach(([lbl, val, color], idx) => {
    ctx.fillStyle = idx === 3 ? '#0F172A' : '#475569';
    ctx.font = idx === 3 ? 'bold 28px "Segoe UI", Arial, sans-serif' : '600 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText(lbl, 114, sy);

    ctx.textAlign = 'right';
    ctx.fillStyle = color;
    ctx.font = idx === 3 ? 'bold 30px "Segoe UI", Arial, sans-serif' : 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText(val, width - 114, sy);
    ctx.textAlign = 'left';
    sy += 48;
  });

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '600 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Cảm ơn quý khách đã tin tưởng & ủng hộ! Vui lòng giữ ảnh phiếu để đối chiếu bảo hành.', 84, 1280);

  return canvas.toDataURL('image/png');
}

export function downloadWarrantyCardPng(order: SalesOrder, settings: AppSettings): void {
  const dataUrl = renderWarrantyCardDataUrl(order, settings);
  if (!dataUrl) return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `Phieu-Bao-Hanh-${order.orderCode}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
