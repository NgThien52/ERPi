import { TabId } from '../types/erpi';

export interface TabFeatureItem {
  name: string;
  detail: string;
}

export interface TabInfoSpecification {
  tabId: TabId;
  tabTitle: string;
  overview: string;
  features: TabFeatureItem[];
  workflowTip: string;
}

export const TAB_INFO_MAP: Record<TabId, TabInfoSpecification> = {
  dashboard: {
    tabId: 'dashboard',
    tabTitle: 'Tổng quan điều hành',
    overview:
      'Theo dõi sức khỏe tài chính, hiệu quả đơn hàng, giá trị tồn kho và biến động doanh thu — lợi nhuận theo thời gian thực.',
    features: [
      {
        name: '4 thẻ chỉ số tài chính (KPI)',
        detail:
          'Doanh thu thực nhận chỉ tính tiền hàng thuần (không gộp phí ship thu hộ). Lợi nhuận ròng = Doanh thu thuần − Giá vốn hàng bán − Chi phí tiêu hao & phụ phí. Tổng vốn đọng tách bạch vốn vật tư rời và thành phẩm. Hiệu quả đơn hàng hiển thị Biên lợi nhuận ròng (%) và Giá trị trung bình mỗi đơn.',
      },
      {
        name: 'Biểu đồ Tài chính 4 chỉ số',
        detail:
          'Hiển thị đồng thời 4 cột (Doanh thu thuần, Giá vốn, Tiêu hao & phụ phí, Lợi nhuận ròng) theo 4 mốc: 7 ngày qua, 30 ngày qua, 1 năm qua và Từ lúc có doanh thu. Bấm trực tiếp vào từng nhãn chú thích để ẩn/hiện cột cần so sánh.',
      },
      {
        name: 'Cảnh báo đỏ & Top bán chạy',
        detail:
          'Tự động hiển thị Cảnh báo đỏ khi có vật tư dưới ngưỡng tồn kho tối thiểu (kèm nút Nhập nhanh). Thống kê Top 5 mặt hàng mang lại doanh thu và lợi nhuận cao nhất.',
      },
      {
        name: 'Phân tích vận hành chuyên sâu & Xuất Excel',
        detail:
          'So sánh tỷ trọng doanh thu/lãi giữa Thành phẩm BOM và Bán lẻ vật tư, thống kê số đơn & tiền thu hộ (COD) theo từng nhà vận chuyển, theo dõi 5 đơn/biến động kho mới nhất và xuất báo cáo Excel (.xlsx) 4 trang tính.',
      },
    ],
    workflowTip:
      'Kiểm tra mục Cảnh báo đỏ mỗi sáng để nhập bù kịp thời các vật tư sắp hết trước khi lên lệnh lắp ráp hoặc chốt đơn mới.',
  },
  inventory: {
    tabId: 'inventory',
    tabTitle: 'Kho vật tư',
    overview:
      'Quản lý tập trung toàn bộ vật tư chính, chi phí tiêu hao dùng chung và thành phẩm sau lắp ráp theo từng lô nhập.',
    features: [
      {
        name: '3 nhóm kho tách biệt',
        detail:
          'Vật tư chính (nguyên liệu/linh kiện quản lý theo từng lô nhập với đơn giá vốn riêng), Tiêu hao (chi phí vật tư phụ trợ như kẽm hàn, thiếc, giấy cách điện...) và Thành phẩm (sản phẩm đã xuất xưởng từ Lắp ráp BOM).',
      },
      {
        name: 'Nhập kho 1 chạm (Zero-Typing)',
        detail:
          'Tự động sinh mã lô chuẩn LO-..., tự quy đổi đơn vị nhập (thùng, cuộn, hộp) sang đơn vị cơ sở (cái, mét, cell) để tính chính xác đơn giá vốn từng đơn vị, đồng thời chấm điểm và ghi nhận sự cố giao hàng của nhà cung cấp.',
      },
      {
        name: 'Tìm kiếm & Lọc tức thì',
        detail:
          'Lọc nhanh theo danh mục hàng hóa hoặc tìm theo mã lô, tên sản phẩm, SKU và tên nhà cung cấp.',
      },
      {
        name: 'Thùng rác mềm 30 ngày & Audit Log',
        detail:
          'Mọi thao tác sửa/xóa lô đều yêu cầu xác thực PIN và ghi lý do vào Nhật ký Audit Trail. Lô đã xóa được giữ an toàn 30 ngày trong Thùng rác để khôi phục khi cần.',
      },
    ],
    workflowTip:
      'Khai báo danh mục, nhà cung cấp và sản phẩm trong Cài đặt → Thư viện & NCC trước khi bấm Nhập kho 1 chạm để chọn nhanh trong 5 giây.',
  },
  assembly: {
    tabId: 'assembly',
    tabTitle: 'Lắp ráp BOM (Định mức động)',
    overview:
      'Ghép nhiều vật tư/linh kiện từ kho thành sản phẩm hoàn chỉnh, tự động tính giá vốn thực tế và cập nhật tồn kho 2 đầu.',
    features: [
      {
        name: 'Xuất linh kiện ưu tiên FIFO',
        detail:
          'Khi chọn linh kiện cấu thành, hệ thống ưu tiên gợi ý các lô nhập cũ nhất còn tồn (First-In, First-Out) để đảm bảo xoay vòng hàng hóa và tính đúng giá vốn thực tế của lô đó.',
      },
      {
        name: 'Công thức giá vốn xuất xưởng',
        detail:
          'Giá vốn chốt / bộ = Tổng giá vốn linh kiện cấu thành + Phụ phí vật tư tiêu hao & gia công / 1 bộ. Từ đó đối chiếu với Giá bán gợi ý để ước tính ngay Biên lợi nhuận dự kiến (%).',
      },
      {
        name: 'Mẫu công thức BOM (Templates)',
        detail:
          'Lưu sẵn các cấu hình lắp ráp hay dùng để lần sau chỉ cần chọn mẫu là hệ thống tự điền toàn bộ linh kiện và tự bắt lô FIFO mới nhất.',
      },
      {
        name: 'Xác nhận Xuất xưởng',
        detail:
          'Tự động trừ tồn kho từng lô linh kiện thành phần và cộng tăng tồn kho thành phẩm vào kho chỉ với 1 lần bấm.',
      },
    ],
    workflowTip:
      'Nếu bạn chỉ bán thương mại (mua đi bán lại không lắp ráp), bạn có thể bỏ qua bước này và bán trực tiếp từ kho vật tư ở trang Đơn hàng.',
  },
  orders: {
    tabId: 'orders',
    tabTitle: 'Đơn hàng',
    overview:
      'Lên đơn bán hàng kết hợp thành phẩm và vật tư lẻ, tự động tách thông tin khách, tính lãi ròng và trừ tồn kho tức thì.',
    features: [
      {
        name: 'Smart Paste (Tách tin nhắn khách)',
        detail:
          'Dán nguyên đoạn tin nhắn đặt hàng của khách và bấm Tách tự động — hệ thống tự nhận diện Họ tên, Số điện thoại và Địa chỉ giao hàng; đồng thời gõ 4 số cuối SĐT để tự điền khách quen.',
      },
      {
        name: 'Bán kết hợp Thành phẩm & Vật tư lẻ',
        detail:
          'Trên cùng một đơn hàng có thể chọn đồng thời nhiều Thành phẩm lắp ráp và Vật tư bán lẻ từ kho, kèm lựa chọn Thời hạn bảo hành (0–120 tháng) trực tiếp cho từng đơn.',
      },
      {
        name: 'Tách bạch Phí ship & Tính Lãi ròng chuẩn',
        detail:
          'Doanh thu thuần = Tiền hàng − Giảm giá (không tính phí ship thu hộ). Lãi ròng = Doanh thu thuần − Giá vốn các sản phẩm trong đơn. Tổng thu khách (COD) = Doanh thu thuần + Phí ship thu hộ.',
      },
      {
        name: 'Chốt đơn & Trừ tồn kho tự động',
        detail:
          'Ngay khi chốt đơn (tự sinh mã đơn DH-...), tồn kho vật tư và thành phẩm bị trừ nguyên tử, đồng thời hỗ trợ xuất báo cáo Excel (.xlsx) và Sổ chi tiết S1-HKD.',
      },
    ],
    workflowTip:
      'Khi chọn hình thức giao Trực tiếp, phí ship tự động đưa về 0đ và đơn chuyển ngay sang trạng thái Hoàn thành.',
  },
  warranty_finance: {
    tabId: 'warranty_finance',
    tabTitle: 'Bảo hành & Thu chi',
    overview:
      'Tra cứu nhanh thời hạn bảo hành theo SĐT/Mã đơn, tiếp nhận phiếu sửa chữa RMA và ghi chép Sổ Thu Chi vận hành ngoài đơn hàng.',
    features: [
      {
        name: 'Tra cứu Bảo hành & Tiếp nhận RMA',
        detail:
          'Nhập SĐT khách hàng, Tên khách hoặc Mã đơn hàng để xem ngay ngày hết hạn bảo hành và số ngày còn lại. Bấm Tiếp nhận bảo hành để lưu lỗi thực tế, hướng xử lý và chi phí linh kiện bảo hành.',
      },
      {
        name: 'Sổ Thu Chi Vận Hành Ngoài Đơn Hàng',
        detail:
          'Ghi nhận các khoản chi (dụng cụ, vật tư đóng gói, phí sàn, quảng cáo) hoặc khoản thu ngoài đơn. Các khoản này tự động hạch toán vào Lợi nhuận ròng trên Tổng quan và xuất kèm trong tệp Excel (.xlsx).',
      },
    ],
    workflowTip:
      'Mọi chi phí linh kiện bảo hành và thu/chi ngoài đơn đều tự động trừ/cộng vào Lợi nhuận ròng trên Tổng quan để phản ánh đúng lãi thực tế của cửa hàng.',
  },
  settings: {
    tabId: 'settings',
    tabTitle: 'Cài đặt hệ thống',
    overview:
      'Quản lý tập trung qua 5 phân mục rõ ràng (Cấu hình & Bảo mật, Dữ liệu & Đồng bộ, Thư viện & NCC, Thuế S1-HKD, Audit Logs) cùng kiến trúc bảo vệ dữ liệu 5 tầng vận hành ngầm.',
    features: [
      {
        name: '1. Cấu hình & Bảo mật (Khóa Ứng Dụng & Sinh Trắc Học)',
        detail:
          'Thiết lập thông tin cửa hàng/xưởng, kiểm tra cập nhật Android OTA, bật mở khóa vân tay (Android/WebAuthn), tự động khóa màn hình và chọn 3 chế độ mật khẩu mở khóa (PIN 4 số, Mật mã đánh lừa 4–9 số, hoặc Mật khẩu hỗn hợp) băm SHA-256 + Salt.',
      },
      {
        name: '2. Dữ liệu & Đồng bộ',
        detail:
          'Quản lý Tài khoản Đám mây (Firebase), đồng bộ 2 chiều Google Sheets, xuất Excel tổng hợp (.xlsx), đồng bộ bảng giá sang NTT Store, sao lưu/khôi phục tệp JSON, Snapshots theo phiên mở (7 ngày) và Thùng rác dữ liệu mềm (30 ngày).',
      },
      {
        name: 'Kiến trúc Bảo vệ Dữ liệu 5 Tầng (Vận hành toàn hệ thống)',
        detail:
          '• Tầng 1 — Lưu đệm ngoại tuyến bền vững (IndexedDB): Giữ toàn bộ thao tác an toàn trên thiết bị khi mất mạng và tự động đẩy bù khi có mạng trở lại.\n• Tầng 2 — Đồng bộ đám mây theo tài khoản (Firebase): Neo dữ liệu vào tài khoản cá nhân để thông suốt giữa nhiều thiết bị.\n• Tầng 3 — Phản chiếu hai chiều sang bảng tính (Google Sheets): Duy trì một bản sổ sách độc lập theo thời gian thực.\n• Tầng 4 — Bản sao lưu nhanh theo phiên mở (Snapshots): Tự động đóng băng trạng thái hệ thống mỗi khi mở ứng dụng (lưu giữ 7 ngày) kèm nút lưu thủ công.\n• Tầng 5 — Thùng rác mềm 30 ngày & Tệp sao lưu ngoại tuyến (.JSON): Khôi phục từng bản ghi lỡ xóa trong 30 ngày và hỗ trợ xuất tệp rời cất giữ lâu dài.',
      },
      {
        name: '3. Thư viện & NCC, 4. Thuế S1-HKD & 5. Audit Logs',
        detail:
          'Quản lý danh mục/nhà cung cấp chuẩn hóa, xuất Sổ chi tiết doanh thu Mẫu S1-HKD (.xlsx / .csv) và tra cứu tối đa 2.000 thao tác gần nhất trong Audit Logs (tự động xóa bản cũ nhất khi vượt ngưỡng).',
      },
    ],
    workflowTip:
      'Nên đăng nhập Tài khoản Đám mây (Firebase) và bật Đồng bộ 2 chiều Google Sheets trong mục Dữ liệu & Đồng bộ để luôn có bản sao dữ liệu song song giữa điện thoại và máy tính.',
  },
};
