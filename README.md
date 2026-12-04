# Thảo Nguyên Hotel · Sổ lưu trú (phiên bản 2.0)

Ứng dụng web cài lên màn hình chính (PWA) để theo dõi khách lưu trú. **Nguồn dữ liệu duy nhất là Google Sheet “Sổ theo dõi khách lưu trú”**, có cùng cấu trúc với file Excel của khách sạn. Ứng dụng đọc và ghi thẳng vào sheet đó qua Google Apps Script.

👉 Các bước cài đặt nằm trong **[HUONG-DAN-TRIEN-KHAI.md](HUONG-DAN-TRIEN-KHAI.md)**.

## Tóm tắt

1. Tải file Excel nguồn lên Google Drive rồi lưu thành Google Sheet.
2. Dán `gas/Code.gs` vào Apps Script của Google Sheet, chạy hàm `caiDat`, rồi triển khai thành ứng dụng web và lấy URL `/exec`.
3. Ghi URL vào `config.js`.
4. Tải thư mục này lên GitHub và bật GitHub Pages.
5. Mở địa chỉ GitHub Pages, đăng nhập `admin` / `Thaonguyen@2026` rồi đổi mật khẩu ngay.
6. Cài lên màn hình chính trên Android, iPhone hoặc máy tính.

Khi `config.js` để trống, ứng dụng chạy ở **chế độ dùng thử**: dữ liệu chỉ lưu trên từng máy.

## Cấu trúc

```
index.html, manifest.webmanifest, sw.js   Ứng dụng PWA (cài được, chạy ngoại tuyến)
config.js                                 Địa chỉ máy chủ Apps Script ← sửa file này
assets/js/core.js       Dữ liệu, phân quyền, cách tính tiền
assets/js/remote.js     Kết nối Google Sheet: đăng nhập, tải dữ liệu, hàng đợi khi mất mạng
assets/js/app.js        Đăng nhập, điều hướng, cài đặt PWA
assets/js/views.js      Tổng quan, sơ đồ phòng, lưu trú, báo cáo, giao ca, lịch sử
assets/js/stays.js      Nhận phòng, quét CCCD, thu tiền, trả phòng
assets/js/settings.js   Cài đặt và tuỳ biến cho quản trị
assets/js/export.js     Xuất Excel, PDF, in
gas/Code.gs             Máy chủ dữ liệu (Google Apps Script)
```

## Sheet trong bảng tính nguồn

| Sheet | Nội dung |
|---|---|
| Sổ theo dõi | Mỗi khách một dòng. Cột A–V giữ nguyên như sổ cũ; W–AD là giảm giá, khai báo, trạng thái, dự kiến trả, giới tính, quốc tịch, loại giấy tờ, SĐT; AE–AG do ứng dụng quản lý |
| TỔNG HỢP | Tổng hợp theo tháng (đổi ô B3) |
| Phòng, Dịch vụ, Tài khoản, Cài đặt | Danh mục và cấu hình |
| Giao ca, Lịch sử | Biên bản giao ca, nhật ký thao tác |
