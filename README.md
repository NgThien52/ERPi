# ERPi — Hệ thống Quản trị Kho, Lắp ráp BOM & Bán hàng Đa năng

Ứng dụng quản lý kho vận, lắp ráp sản phẩm BOM động và bán hàng đa ngành (Arduino/ESP32, cảm biến, dây điện, đồ in 3D, cell pin/mạch BMS, thành phẩm lắp ráp và bán lẻ trực tiếp).

- **Nền tảng**: Web App (GitHub Pages) + Android APK (Capacitor + tự cập nhật OTA `@capgo/capacitor-updater`).
- **Tuyệt đối không dùng PWA** (không có `manifest.json` hay `sw.js`).
- **CI/CD**: Duy nhất 1 workflow tại `.github/workflows/release.yml`.

## 1. Chạy kiểm thử ngay trên Laptop (Mock Data)

```bash
npm install
npm run dev
```

Mở trình duyệt tại địa chỉ hiển thị (mặc định `http://localhost:5173`):
- **Mã PIN mở khóa mặc định (Demo)**: `123456`
- Hệ thống đã nạp sẵn dữ liệu mẫu đa ngành (ESP32-S3, Arduino Uno, DHT22, Cell Pin EVE 21700, Mạch BMS 4S, Dây Silicone 16AWG, Vỏ hộp in 3D, mẫu BOM, thành phẩm lắp ráp và đơn hàng).

## 2. Kết nối Firebase thật

1. Sao chép `.env.example` thành `.env` và điền thông tin dự án Firebase của bạn (`VITE_FIREBASE_*` và `VITE_OWNER_EMAIL`).
2. Áp dụng file `database.rules.json` vào **Firebase Realtime Database Rules** (nhớ thay `YOUR_OWNER_EMAIL@gmail.com` bằng email Google của bạn).
3. Bật phương thức đăng nhập **Google** trong **Firebase Authentication**.

## 3. Cấu hình GitHub Secrets cho CI/CD (`.github/workflows/release.yml`)

Trong GitHub Repo → **Settings → Secrets and variables → Actions**, thêm:
- Các biến Firebase: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_OWNER_EMAIL`.
- Ký APK cố định (tùy chọn): `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

Mỗi khi `push` lên nhánh `main`, GitHub Actions tự động:
1. Build & deploy Web App lên **GitHub Pages**.
2. Build **ERPi.apk**, đóng gói `web-bundle.zip` + `version.json` và ghi đè vào **GitHub Release tag `latest`** để Android APK tự cập nhật OTA ngầm.
