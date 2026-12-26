import type { SecurityConfig } from '../security/lockLayer2';

export type TabId = 'dashboard' | 'inventory' | 'assembly' | 'orders' | 'warranty_finance' | 'settings';

export type DeliveryIssue =
  | 'Thiếu hàng'
  | 'Hàng lỗi / móp méo'
  | 'Giao trễ hẹn'
  | 'Sai thông số kỹ thuật'
  | 'Đóng gói kém';

export interface CategoryItem {
  id: string;
  name: string;
  code: string;
  color: string;
}

export interface Supplier {
  id: string;
  name: string;
  shortCode: string; // e.g., HSHOP, NSHOP, VNC, CELLVN
  phone?: string;
  note?: string;
  avgRating: number;
  ratingCount: number;
  recentIssues: {
    date: string;
    issues: DeliveryIssue[];
    note?: string;
  }[];
}

export interface ProductCatalog {
  id: string;
  sku: string; // Mã SP (e.g., ESP32S3, CELL21700, BMS4S, PLA-BLK)
  name: string;
  categoryId: string;
  baseUnit: string; // Đơn vị cơ sở (cái, mét, gram, cell)
  purchaseUnit: string; // Đơn vị nhập (hộp, cuộn, kg, cái)
  conversionFactor: number; // 1 purchaseUnit = conversionFactor * baseUnit
  lowStockThreshold: number; // Ngưỡng cảnh báo đỏ theo baseUnit
  defaultRetailPrice: number; // Giá bán lẻ gợi ý / baseUnit
  isAssembledProduct?: boolean;
}

export interface InventoryBatch {
  id: string;
  batchCode: string; // [Mã SP]-[Viết tắt NCC]-[DDMMYY]
  productId: string;
  supplierId: string;
  receivedDate: string; // ISO string
  purchaseQty: number; // Số lượng theo đơn vị nhập
  conversionFactor: number;
  initialQty: number; // Tổng số lượng quy đổi ra baseUnit
  remainingQty: number; // Tồn kho hiện tại theo baseUnit
  minStock?: number; // Ngưỡng cảnh báo sắp hết tồn riêng cho lô/vật tư này (mặc định 3)
  totalCost: number; // Tổng tiền nhập lô
  unitCost: number; // Giá vốn thực tế / baseUnit
  supplierRating: number; // 1 - 5
  deliveryIssues: DeliveryIssue[];
  note?: string;
  updatedAt?: number;
  deleted?: boolean;
  deletedAt?: number;
  deletedReason?: string;
}

export interface OverheadExpense {
  id: string;
  date: string; // ISO string
  title: string; // Cuộn giấy cách điện, kẽm hàn, dây điện, thiếc hàn...
  category: string;
  amount: number;
  supplierId?: string;
  note?: string;
}

export interface BomTemplateItem {
  productId: string;
  qty: number;
}

export interface BomTemplate {
  id: string;
  name: string;
  skuPrefix: string; // e.g. PIN12V, KITESP
  defaultFlatFee: number;
  defaultRetailPrice: number;
  defaultWarrantyMonths: number;
  items: BomTemplateItem[];
}

export interface AssemblyComponentUsed {
  batchId: string;
  batchCode: string;
  productId: string;
  productName: string;
  qty: number;
  unit: string;
  unitCost: number;
  subtotal: number;
}

export interface FinishedGood {
  id: string;
  serialCode: string; // Mã lô thành phẩm [Mã SP]-[Viết tắt NCC/ERPI]-[DDMMYY]
  name: string;
  skuPrefix: string;
  assembledDate: string; // ISO string
  quantity: number; // Tổng số lượng xuất xưởng trong lô
  remainingQty: number; // Còn tồn kho thành phẩm
  components: AssemblyComponentUsed[];
  materialCostPerUnit: number;
  flatFeePerUnit: number; // Phụ phí vật tư tiêu hao & gia công
  unitCogs: number; // Giá vốn chốt thực tế / thành phẩm
  suggestedPrice: number;
  warrantyMonths: number;
  note?: string;
  qrPayload: string;
  updatedAt?: number;
  deleted?: boolean;
  deletedAt?: number;
  deletedReason?: string;
  deletedRestoredMaterials?: boolean;
}

export type OrderItemSource = 'finished_good' | 'material_batch';

export interface OrderLineItem {
  id: string;
  sourceType: OrderItemSource;
  sourceId: string; // finishedGood.id hoặc inventoryBatch.id
  code: string; // serialCode hoặc batchCode
  name: string;
  qty: number;
  unit: string;
  unitCogs: number;
  unitPrice: number;
  warrantyMonths: number;
}

export type CarrierType = 'SPX' | 'GHTK' | 'ViettelPost' | 'J&T' | 'Grab/Ahamove' | 'Trực tiếp';

export type OrderStatus = 'completed' | 'shipping' | 'cancelled';

export type OrderDeliveryStatus = 'SHIPPING' | 'DELIVERED' | 'RETURNED';

export interface WarrantyClaimRecord {
  id: string;
  orderId: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  productName: string;
  receivedDate: string;
  issueDescription: string;
  resolutionAction: string;
  repairCost: number;
  status: 'PROCESSING' | 'COMPLETED';
  updatedAt: number;
}

export interface OperatingLedgerRecord {
  id: string;
  date: string;
  type: 'EXPENSE' | 'INCOME';
  category: string;
  description: string;
  amount: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface DefectiveSupplierItem {
  id: string;
  lotId: string;
  lotCode: string;
  itemName: string;
  supplierName: string;
  defectQuantity: number;
  unitCost: number;
  defectReason: string;
  status: 'PENDING_EXCHANGE' | 'EXCHANGED' | 'REFUNDED';
  reportedAt: number;
  resolvedAt?: number | null;
}

export type DebtDirection = 'RECEIVABLE' | 'PAYABLE';

export interface DebtLedgerRecord {
  id: string;
  direction: DebtDirection;
  partnerName: string;
  partnerPhone: string;
  referenceCode: string;
  totalAmount: number;
  paidAmount: number;
  remainingDebt: number;
  dueDate?: string;
  status: 'OPEN' | 'PARTIAL' | 'SETTLED';
  paymentHistory: {
    paymentId: string;
    paidAt: string;
    amount: number;
    note: string;
  }[];
  updatedAt: number;
}

export interface SalesOrder {
  id: string;
  orderCode: string;
  orderDate: string; // ISO string
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  items: OrderLineItem[];
  goodsTotal: number; // Tiền hàng (tách bạch với ship)
  shippingFee: number; // Phí ship thu hộ
  discount: number;
  depositAmount?: number; // Tiền khách đã đặt cọc trước
  remainingCod?: number; // Tiền thu hộ (COD) còn lại
  returnShippingLoss?: number; // Phí ship chịu lỗ khi hoàn đơn
  totalCollect: number; // Tổng thu khách (goodsTotal - discount + shippingFee)
  totalCogs: number;
  netProfit: number; // goodsTotal - discount - totalCogs (hoặc -returnShippingLoss nếu hoàn)
  profitMarginPct: number; // % lợi nhuận
  carrier: CarrierType;
  trackingCode: string;
  status: OrderStatus;
  deliveryStatus?: OrderDeliveryStatus;
  warrantyMonths?: number;
  warrantyExpiry?: string; // ISO string hạn bảo hành cao nhất trong đơn
  note?: string;
  updatedAt?: number;
  deleted?: boolean;
  deletedAt?: number;
  deletedReason?: string;
  deletedRestoredStock?: boolean;
}

export type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'SYNC' | 'SECURITY';

export interface AuditLog {
  id: string;
  timestamp: string;
  action: AuditAction;
  entity: 'inbound' | 'overhead' | 'assembly' | 'order' | 'warranty' | 'finance' | 'settings';
  entityId: string;
  summary: string;
  reason: string;
  oldValue?: unknown;
  newValue?: unknown;
  actor: string;
}

export interface AppSettings {
  pinHash: string; // Simple SHA-256 or plain in local demo (stored securely)
  googleSheetsWebhookUrl: string;
  googleSheetsTwoWaySync?: boolean;
  googleSheetsLastSync?: string;
  shopName: string;
  industry?: string;
  shopPhone: string;
  shopAddress: string;
  nttStoreLastSync?: string;
  githubRepo: string;
}

export interface ErpiDatabase {
  categories: CategoryItem[];
  suppliers: Supplier[];
  products: ProductCatalog[];
  batches: InventoryBatch[];
  overheads: OverheadExpense[];
  bomTemplates: BomTemplate[];
  finishedGoods: FinishedGood[];
  orders: SalesOrder[];
  warrantyClaims?: WarrantyClaimRecord[];
  operatingLedger?: OperatingLedgerRecord[];
  defectiveItems?: DefectiveSupplierItem[];
  debtLedger?: DebtLedgerRecord[];
  logs: AuditLog[];
  settings: AppSettings;
  securityConfig?: SecurityConfig;
}

export interface PublicWarrantyRecord {
  serialCode: string;
  productName: string;
  assembledDate: string;
  warrantyMonths: number;
  warrantyExpiry?: string;
  customerPhoneMasked?: string;
  status: 'in_stock' | 'sold';
  shopName: string;
}
