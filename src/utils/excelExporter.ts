import * as XLSX from 'xlsx';
import { ErpiDatabase } from '../types/erpi';
import { computeDashboardSummary } from './analyticsEngine';
import { formatDateTimeVN } from './format';

function autoFitColumns(rows: Record<string, unknown>[]): XLSX.ColInfo[] {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    let maxLen = key.length;
    for (const row of rows) {
      const val = row[key];
      const len = val === null || val === undefined ? 0 : String(val).length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(48, Math.max(12, maxLen + 3)) };
  });
}

/**
 * Xuất báo cáo Excel (.xlsx) 4 trang tính:
 * 1. Tong_Quan_Tai_Chinh
 * 2. Kho_Vat_Tu
 * 3. Lap_Rap_BOM
 * 4. Don_Hang
 */
export function exportFullErpiExcel(db: ErpiDatabase): void {
  const summary = computeDashboardSummary(db);
  const wb = XLSX.utils.book_new();

  // Sheet 1: Tong_Quan_Tai_Chinh
  const overviewRows = [
    {
      'Chỉ số tài chính': 'Doanh thu thực nhận (VNĐ)',
      'Giá trị': summary.kpi.totalRevenue,
      'Ghi chú': `Từ ${summary.kpi.totalOrders} đơn hàng hợp lệ`,
    },
    {
      'Chỉ số tài chính': 'Giá vốn hàng bán (VNĐ)',
      'Giá trị': summary.kpi.totalRevenue - summary.kpi.grossProfit,
      'Ghi chú': 'Tổng giá nhập linh kiện / vật tư đã bán',
    },
    {
      'Chỉ số tài chính': 'Chi phí tiêu hao & phụ phí (VNĐ)',
      'Giá trị': summary.kpi.totalConsumableCost,
      'Ghi chú': `${db.overheads.length} khoản tiêu hao`,
    },
    {
      'Chỉ số tài chính': 'Lợi nhuận ròng (VNĐ)',
      'Giá trị': summary.kpi.netProfit,
      'Ghi chú': 'Lãi gộp trừ chi phí tiêu hao',
    },
    {
      'Chỉ số tài chính': 'Biên lợi nhuận ròng (%)',
      'Giá trị': summary.kpi.netMarginPercent,
      'Ghi chú': `Giá trị ĐH trung bình: ${summary.kpi.avgOrderValue} đ`,
    },
    {
      'Chỉ số tài chính': 'Tổng vốn tồn kho (VNĐ)',
      'Giá trị': summary.kpi.totalInventoryCapital,
      'Ghi chú': `Vật tư: ${summary.kpi.rawMaterialCapital} đ | Thành phẩm: ${summary.kpi.finishedProductCapital} đ`,
    },
  ];
  const wsOverview = XLSX.utils.json_to_sheet(overviewRows);
  wsOverview['!cols'] = autoFitColumns(overviewRows);
  XLSX.utils.book_append_sheet(wb, wsOverview, 'Tong_Quan_Tai_Chinh');

  // Sheet 2: Kho_Vat_Tu
  const activeBatches = db.batches.filter((b) => !b.deleted);
  const inventoryRows =
    activeBatches.length > 0
      ? activeBatches.map((b) => {
          const prod = db.products.find((p) => p.id === b.productId);
          const cat = prod ? db.categories.find((c) => c.id === prod.categoryId) : undefined;
          const sup = db.suppliers.find((s) => s.id === b.supplierId);
          return {
            'Mã lô': b.batchCode,
            'Tên vật tư': prod?.name || '—',
            'Phân loại': cat?.name || 'Vật tư chính',
            'Nhà cung cấp': sup?.name || '—',
            'SL tồn': b.remainingQty,
            'Đơn vị': prod?.baseUnit || '',
            'Ngưỡng cảnh báo': prod?.lowStockThreshold ?? 0,
            'Đơn giá vốn (VNĐ)': b.unitCost,
            'Thành tiền tồn (VNĐ)': Math.round(b.remainingQty * b.unitCost),
          };
        })
      : [
          {
            'Mã lô': '—',
            'Tên vật tư': 'Chưa có dữ liệu tồn kho',
            'Phân loại': '',
            'Nhà cung cấp': '',
            'SL tồn': 0,
            'Đơn vị': '',
            'Ngưỡng cảnh báo': 0,
            'Đơn giá vốn (VNĐ)': 0,
            'Thành tiền tồn (VNĐ)': 0,
          },
        ];
  const wsInventory = XLSX.utils.json_to_sheet(inventoryRows);
  wsInventory['!cols'] = autoFitColumns(inventoryRows);
  XLSX.utils.book_append_sheet(wb, wsInventory, 'Kho_Vat_Tu');

  // Sheet 3: Lap_Rap_BOM
  const activeFinished = db.finishedGoods.filter((fg) => !fg.deleted);
  const bomRows =
    activeFinished.length > 0
      ? activeFinished.map((fg) => ({
          'Mã thành phẩm': fg.serialCode,
          'Tên thành phẩm': fg.name,
          'SL xuất xưởng': fg.quantity,
          'Tồn kho': fg.remainingQty,
          'Chi phí linh kiện (VNĐ)': fg.materialCostPerUnit,
          'Phụ phí tiêu hao (VNĐ)': fg.flatFeePerUnit,
          'Giá vốn / bộ (VNĐ)': fg.unitCogs,
          'Giá bán gợi ý (VNĐ)': fg.suggestedPrice,
          'Bảo hành (tháng)': fg.warrantyMonths,
        }))
      : [
          {
            'Mã thành phẩm': '—',
            'Tên thành phẩm': 'Chưa có lệnh lắp ráp',
            'SL xuất xưởng': 0,
            'Tồn kho': 0,
            'Chi phí linh kiện (VNĐ)': 0,
            'Phụ phí tiêu hao (VNĐ)': 0,
            'Giá vốn / bộ (VNĐ)': 0,
            'Giá bán gợi ý (VNĐ)': 0,
            'Bảo hành (tháng)': 0,
          },
        ];
  const wsBom = XLSX.utils.json_to_sheet(bomRows);
  wsBom['!cols'] = autoFitColumns(bomRows);
  XLSX.utils.book_append_sheet(wb, wsBom, 'Lap_Rap_BOM');

  // Sheet 4: Don_Hang
  const activeOrders = db.orders.filter((o) => !o.deleted);
  const orderRows =
    activeOrders.length > 0
      ? activeOrders.map((o) => ({
          'Mã đơn': o.orderCode,
          'Ngày tạo': formatDateTimeVN(o.orderDate),
          'Khách hàng': o.customerName,
          'SĐT': o.customerPhone,
          'Địa chỉ': o.customerAddress,
          'Sản phẩm': o.items.map((i) => `${i.qty}x ${i.name}`).join('; '),
          'Đơn vị VC': o.carrier,
          'Mã vận đơn': o.trackingCode || '',
          'Tiền hàng thuần (VNĐ)': Math.max(0, o.goodsTotal - o.discount),
          'Phí ship thu hộ (VNĐ)': o.shippingFee,
          'Giảm giá (VNĐ)': o.discount,
          'Tiền đặt cọc (VNĐ)': o.depositAmount ?? 0,
          'COD còn lại (VNĐ)': o.remainingCod ?? Math.max(0, o.totalCollect - (o.depositAmount ?? 0)),
          'Phí ship hoàn lỗ (VNĐ)': o.returnShippingLoss ?? 0,
          'Tổng thu COD (VNĐ)': o.totalCollect,
          'Giá vốn (VNĐ)': o.totalCogs,
          'Lãi ròng (VNĐ)': o.netProfit,
          'Thời hạn bảo hành (tháng)': o.warrantyMonths ?? 0,
          'Trạng thái giao hàng':
            o.deliveryStatus === 'RETURNED' || o.status === 'cancelled'
              ? 'Hoàn hàng'
              : o.deliveryStatus === 'DELIVERED' || o.status === 'completed'
                ? 'Đã giao & Thu tiền'
                : 'Đang giao',
        }))
      : [
          {
            'Mã đơn': '—',
            'Ngày tạo': '',
            'Khách hàng': 'Chưa có đơn hàng',
            'SĐT': '',
            'Địa chỉ': '',
            'Sản phẩm': '',
            'Đơn vị VC': '',
            'Mã vận đơn': '',
            'Tiền hàng thuần (VNĐ)': 0,
            'Phí ship thu hộ (VNĐ)': 0,
            'Giảm giá (VNĐ)': 0,
            'Tiền đặt cọc (VNĐ)': 0,
            'COD còn lại (VNĐ)': 0,
            'Phí ship hoàn lỗ (VNĐ)': 0,
            'Tổng thu COD (VNĐ)': 0,
            'Giá vốn (VNĐ)': 0,
            'Lãi ròng (VNĐ)': 0,
            'Thời hạn bảo hành (tháng)': 0,
            'Trạng thái giao hàng': '',
          },
        ];
  const wsOrders = XLSX.utils.json_to_sheet(orderRows);
  wsOrders['!cols'] = autoFitColumns(orderRows);
  XLSX.utils.book_append_sheet(wb, wsOrders, 'Don_Hang');

  // Sheet 5: Thu_Chi_Bao_Hanh
  const ledgerRows = (db.operatingLedger || [])
    .filter((e) => !e.deleted)
    .map((e) => ({
      'Phân hệ': 'Thu chi vận hành',
      'Ngày': e.date,
      'Loại': e.type === 'INCOME' ? 'Khoản thu ngoài đơn' : 'Khoản chi vận hành',
      'Danh mục / Mã đơn': e.category,
      'Nội dung': e.description,
      'Số tiền (VNĐ)': e.type === 'INCOME' ? e.amount : -e.amount,
      'Trạng thái': 'Đã ghi nhận',
    }));
  const rmaRows = (db.warrantyClaims || []).map((c) => ({
    'Phân hệ': 'Bảo hành RMA',
    'Ngày': c.receivedDate,
    'Loại': 'Tiếp nhận bảo hành',
    'Danh mục / Mã đơn': `${c.orderCode} - ${c.customerName}`,
    'Nội dung': `${c.productName}: ${c.issueDescription} (${c.resolutionAction})`,
    'Số tiền (VNĐ)': -(c.repairCost || 0),
    'Trạng thái': c.status === 'COMPLETED' ? 'Đã trả khách' : 'Đang xử lý',
  }));
  const combinedFinanceRows =
    ledgerRows.length + rmaRows.length > 0
      ? [...ledgerRows, ...rmaRows]
      : [
          {
            'Phân hệ': '—',
            'Ngày': '',
            'Loại': '',
            'Danh mục / Mã đơn': '',
            'Nội dung': 'Chưa có dữ liệu thu chi hoặc bảo hành',
            'Số tiền (VNĐ)': 0,
            'Trạng thái': '',
          },
        ];
  const wsFinance = XLSX.utils.json_to_sheet(combinedFinanceRows);
  wsFinance['!cols'] = autoFitColumns(combinedFinanceRows);
  XLSX.utils.book_append_sheet(wb, wsFinance, 'Thu_Chi_Bao_Hanh');

  // Sheet 6: Cong_No_Doi_Tac
  const debtRows =
    (db.debtLedger || []).length > 0
      ? (db.debtLedger || []).map((d) => ({
          'Loại công nợ': d.direction === 'RECEIVABLE' ? 'Phải thu khách' : 'Phải trả NCC',
          'Đối tác': d.partnerName,
          'SĐT': d.partnerPhone || '',
          'Mã tham chiếu': d.referenceCode,
          'Tổng gốc (VNĐ)': d.totalAmount,
          'Đã thanh toán (VNĐ)': d.paidAmount,
          'Còn nợ (VNĐ)': d.remainingDebt,
          'Hạn thanh toán': d.dueDate || '',
          'Trạng thái':
            d.status === 'SETTLED'
              ? 'Đã tất toán'
              : d.status === 'PARTIAL'
                ? 'Trả một phần'
                : 'Chưa trả',
        }))
      : [
          {
            'Loại công nợ': '—',
            'Đối tác': 'Chưa có công nợ',
            'SĐT': '',
            'Mã tham chiếu': '',
            'Tổng gốc (VNĐ)': 0,
            'Đã thanh toán (VNĐ)': 0,
            'Còn nợ (VNĐ)': 0,
            'Hạn thanh toán': '',
            'Trạng thái': '',
          },
        ];
  const wsDebts = XLSX.utils.json_to_sheet(debtRows);
  wsDebts['!cols'] = autoFitColumns(debtRows);
  XLSX.utils.book_append_sheet(wb, wsDebts, 'Cong_No_Doi_Tac');

  // Sheet 7: Hang_Loi_NCC
  const defectRows =
    (db.defectiveItems || []).length > 0
      ? (db.defectiveItems || []).map((d) => ({
          'Mã lô': d.lotCode,
          'Tên vật tư': d.itemName,
          'Nhà cung cấp': d.supplierName,
          'SL lỗi': d.defectQuantity,
          'Đơn giá vốn (VNĐ)': d.unitCost,
          'Giá trị lỗi (VNĐ)': Math.round(d.defectQuantity * d.unitCost),
          'Mô tả lỗi': d.defectReason,
          'Trạng thái':
            d.status === 'EXCHANGED'
              ? 'Đã đổi hàng mới'
              : d.status === 'REFUNDED'
                ? 'Đã hoàn tiền'
                : 'Chờ đổi trả',
        }))
      : [
          {
            'Mã lô': '—',
            'Tên vật tư': 'Chưa có hàng lỗi NCC',
            'Nhà cung cấp': '',
            'SL lỗi': 0,
            'Đơn giá vốn (VNĐ)': 0,
            'Giá trị lỗi (VNĐ)': 0,
            'Mô tả lỗi': '',
            'Trạng thái': '',
          },
        ];
  const wsDefects = XLSX.utils.json_to_sheet(defectRows);
  wsDefects['!cols'] = autoFitColumns(defectRows);
  XLSX.utils.book_append_sheet(wb, wsDefects, 'Hang_Loi_NCC');

  const dateTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `ERPi-Bao-Cao-${dateTag}.xlsx`);
}
