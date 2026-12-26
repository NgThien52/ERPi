import { TabId } from '../types/erpi';

export type TourPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center';

export interface TourStep {
  id: string;
  routeTab: TabId;
  targetSelector: string;
  fallbackSelector?: string;
  stepNumber: number;
  totalSteps: number;
  title: string;
  description: string;
  placement: TourPlacement;
  highlightPadding: number;
}

export const PRODUCT_TOUR_STEPS: TourStep[] = [
  {
    id: 'step-sidebar-nav',
    routeTab: 'dashboard',
    targetSelector: "[data-tour='sidebar-nav']",
    fallbackSelector: "[data-tour='mobile-nav']",
    stepNumber: 1,
    totalSteps: 10,
    title: '5 phân hệ cốt lõi của ERPi',
    description:
      'Thanh điều hướng giúp bạn chuyển nhanh giữa Tổng quan, Kho vật tư, Lắp ráp BOM, Đơn hàng và Cài đặt chỉ với 1 chạm.',
    placement: 'right',
    highlightPadding: 8,
  },
  {
    id: 'step-kpi-cards',
    routeTab: 'dashboard',
    targetSelector: "[data-tour='kpi-cards']",
    stepNumber: 2,
    totalSteps: 10,
    title: 'Tổng hợp tài chính tự động',
    description:
      'Hệ thống tự động tính Doanh thu thực nhận, Lợi nhuận ròng (đã trừ giá vốn & chi phí tiêu hao) và Tổng vốn đọng trong kho theo thời gian thực.',
    placement: 'bottom',
    highlightPadding: 8,
  },
  {
    id: 'step-demo-status',
    routeTab: 'dashboard',
    targetSelector: "[data-tour='demo-status']",
    fallbackSelector: "[data-tour='header-status']",
    stepNumber: 3,
    totalSteps: 10,
    title: 'Phân biệt Dữ liệu thực & Chế độ Demo',
    description:
      'Kiểm tra nhanh trạng thái dữ liệu đang dùng. Bạn có thể bật Chế độ Demo trong Cài đặt để thử nghiệm an toàn mà không ảnh hưởng sổ sách thật.',
    placement: 'right',
    highlightPadding: 8,
  },
  {
    id: 'step-inventory-subtabs',
    routeTab: 'inventory',
    targetSelector: "[data-tour='inventory-subtabs']",
    stepNumber: 4,
    totalSteps: 10,
    title: 'Phân loại 3 nhóm kho tách biệt',
    description:
      'Kho được tách rõ thành Vật tư chính (theo lô), Chi phí tiêu hao dùng chung và Thành phẩm sau lắp ráp để quản lý giá vốn chính xác.',
    placement: 'bottom',
    highlightPadding: 8,
  },
  {
    id: 'step-btn-import-stock',
    routeTab: 'inventory',
    targetSelector: "[data-tour='btn-import-stock']",
    stepNumber: 5,
    totalSteps: 10,
    title: 'Nhập kho vật tư chỉ với 1 chạm',
    description:
      'Bấm vào đây để thêm nguyên vật liệu, linh kiện hoặc hàng hóa nhập kho. Hệ thống tự quy đổi đơn vị và quản lý lô theo FIFO.',
    placement: 'left',
    highlightPadding: 8,
  },
  {
    id: 'step-bom-workspace',
    routeTab: 'assembly',
    targetSelector: "[data-tour='bom-workspace']",
    stepNumber: 6,
    totalSteps: 10,
    title: 'Lắp ráp định mức động (Dynamic BOM)',
    description:
      'Ghép nhiều linh kiện hoặc nguyên liệu theo công thức định mức thành 1 thành phẩm hoàn chỉnh, cộng thêm phụ phí gia công (nếu có).',
    placement: 'right',
    highlightPadding: 8,
  },
  {
    id: 'step-btn-export-qr',
    routeTab: 'assembly',
    targetSelector: "[data-tour='btn-export-qr']",
    stepNumber: 7,
    totalSteps: 10,
    title: 'Xuất xưởng & Tạo tem bảo hành QR',
    description:
      'Khi bấm Xuất xưởng, hệ thống tự động trừ tồn kho từng lô linh kiện thành phần, cộng tồn thành phẩm và sinh mã QR truy xuất bảo hành.',
    placement: 'top',
    highlightPadding: 8,
  },
  {
    id: 'step-smart-paste',
    routeTab: 'orders',
    targetSelector: "[data-tour='smart-paste']",
    stepNumber: 8,
    totalSteps: 10,
    title: 'Smart Paste — Tách nhanh thông tin khách',
    description:
      'Dán nguyên tin nhắn đặt hàng của khách vào đây và bấm Tách tự động để hệ thống điền ngay Tên, Số điện thoại và Địa chỉ giao hàng.',
    placement: 'bottom',
    highlightPadding: 8,
  },
  {
    id: 'step-order-checkout',
    routeTab: 'orders',
    targetSelector: "[data-tour='order-checkout']",
    stepNumber: 9,
    totalSteps: 10,
    title: 'Bán kết hợp & Chốt đơn trừ tồn kho',
    description:
      'Có thể bán cùng lúc thành phẩm lắp ráp và vật tư lẻ trên một đơn. Hệ thống tự tính lãi ròng (tách phí ship thu hộ) và trừ tồn kho ngay khi chốt.',
    placement: 'left',
    highlightPadding: 8,
  },
  {
    id: 'step-settings-security',
    routeTab: 'settings',
    targetSelector: "[data-tour='settings-security']",
    stepNumber: 10,
    totalSteps: 10,
    title: 'Cài đặt, Chế độ Demo & Bảo mật 2 Lớp',
    description:
      'Nơi quản lý đồng bộ tài khoản đám mây, bật/tắt mở khóa vân tay, thiết lập mã PIN/mật mã đánh lừa và bật lại Hướng dẫn tương tác bất cứ lúc nào.',
    placement: 'left',
    highlightPadding: 8,
  },
];
