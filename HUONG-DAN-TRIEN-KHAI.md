# Hướng dẫn triển khai — Sổ lưu trú Thảo Nguyên Hotel (phiên bản 2.0)

## Mô hình hoạt động

```
Điện thoại / máy tính (ứng dụng trên màn hình chính)
        │  đăng nhập tài khoản, đọc – ghi dữ liệu
        ▼
Máy chủ Google Apps Script (miễn phí, chạy trong tài khoản Google của khách sạn)
        │
        ▼
Google Sheet “Sổ theo dõi khách lưu trú”  ←  NGUỒN DỮ LIỆU DUY NHẤT
```

- Mọi lượt nhận phòng, thu tiền, trả phòng… được ghi thẳng vào sheet **Sổ theo dõi**: mỗi khách một dòng, đúng các cột của sổ Excel cũ.
- Sửa trực tiếp trên bảng tính thì ứng dụng trên mọi máy tự cập nhật trong khoảng 20 giây.
- Mất mạng vẫn dùng được: máy giữ bản sao, ghi tạm và tự gửi lên khi có mạng lại.
- Muốn xem hay đọc dữ liệu đều phải đăng nhập bằng tài khoản trong sheet **Tài khoản**. Mật khẩu chỉ lưu ở dạng mã hoá.

Cần chuẩn bị:

| Thứ cần có | Ghi chú |
|---|---|
| 1 tài khoản Google của khách sạn | Nên bật xác minh 2 bước. Đây là chủ sở hữu dữ liệu. |
| 1 tài khoản GitHub | Đăng ký miễn phí tại github.com |
| File `So theo doi khach luu tru - Thao Nguyen Hotel.xlsx` | Bảng tính nguồn |
| File `ThaoNguyen-Hotel-PWA.zip` | Ứng dụng (giải nén ra thư mục `thaonguyen-hotel`) |
| 1 máy tính có trình duyệt Chrome hoặc Edge | Dùng để cài đặt ban đầu |

Thời gian: khoảng 30–40 phút cho lần đầu. Làm lần lượt **Bước 1 → Bước 6**, không đổi thứ tự.

---

## Bước 1. Đưa file Excel lên Google Sheet

1. Đăng nhập tài khoản Google của khách sạn, mở **drive.google.com**.
2. Bấm **+ Mới → Tải tệp lên**, chọn file `So theo doi khach luu tru - Thao Nguyen Hotel.xlsx`.
3. Bấm đúp vào file vừa tải lên để mở.
4. Trên thanh menu chọn **Tệp → Lưu dưới dạng Google Trang tính**. Một bản Google Sheet mới sẽ mở ra trong tab mới. **Từ đây chỉ dùng bản Google Sheet này** (biểu tượng màu xanh lá). File .xlsx gốc có thể xoá hoặc giữ làm bản lưu.
5. Kiểm tra bản Google Sheet có đủ 8 sheet: Sổ theo dõi, TỔNG HỢP, Phòng, Dịch vụ, Tài khoản, Giao ca, Lịch sử, Cài đặt.
6. Vào **Tệp → Cài đặt → Múi giờ**, chọn **(GMT+07:00) Bangkok/Hanoi/Jakarta** rồi **Lưu cài đặt**.

> Không chèn thêm cột vào giữa các cột A đến AG của sheet Sổ theo dõi, và không đổi tên các sheet. Ứng dụng đọc dữ liệu theo đúng vị trí cột và tên sheet.

## Bước 2. Cài máy chủ Apps Script

1. Trong Google Sheet vừa tạo, chọn **Tiện ích mở rộng → Apps Script**. Một tab mới mở ra.
2. Bấm vào tên **Dự án không có tiêu đề** ở góc trên, đặt tên `Thao Nguyen Hotel - May chu`.
3. Ở file `Code.gs` bên trái, **xoá hết** đoạn mã mẫu có sẵn.
4. Mở file `gas/Code.gs` trong thư mục ứng dụng bằng Notepad (Windows) hoặc TextEdit (Mac). Chọn tất cả (Ctrl+A), sao chép (Ctrl+C), rồi dán vào trình soạn thảo Apps Script.
5. Bấm biểu tượng **Lưu** (hình đĩa mềm) hoặc Ctrl+S.
6. Trên thanh công cụ, ở ô chọn hàm cạnh nút **Chạy**, chọn **caiDat**, rồi bấm **Chạy**.
7. Google sẽ hỏi cấp quyền (chỉ một lần):
   - Bấm **Xem xét quyền** rồi chọn tài khoản Google của khách sạn.
   - Nếu hiện “Google chưa xác minh ứng dụng này”: bấm **Nâng cao → Đi tới Thao Nguyen Hotel - May chu (không an toàn)**. Cảnh báo này xuất hiện vì mã do chính bạn tạo, không phải ứng dụng công khai.
   - Bấm **Cho phép**.
8. Ô **Nhật ký thực thi** ở dưới hiện dòng “Đã cài đặt xong…” là thành công.

## Bước 3. Triển khai máy chủ thành ứng dụng web

1. Trong Apps Script, bấm nút **Triển khai** (góc trên bên phải) → **Tùy chọn triển khai mới**.
2. Bấm biểu tượng bánh răng cạnh “Chọn loại” → chọn **Ứng dụng web**.
3. Điền như sau:
   - Nội dung mô tả: `Phiên bản 2.0`
   - Thực thi với tư cách: **Tôi** (email của khách sạn)
   - Người có quyền truy cập: **Bất kỳ ai**
4. Bấm **Triển khai**, rồi sao chép **URL ứng dụng web**. Địa chỉ có dạng `https://script.google.com/macros/s/AKfy…/exec`.
5. Kiểm tra: dán URL vào một tab trình duyệt mới. Nếu thấy dòng chữ có `"Máy chủ dữ liệu Thảo Nguyên Hotel đang hoạt động"` là đúng.

> “Bất kỳ ai” nghĩa là ứng dụng gọi được tới máy chủ. Người ngoài không đọc được dữ liệu vì mọi yêu cầu đều phải đăng nhập đúng tài khoản trong sheet Tài khoản.

**Khi cần cập nhật mã máy chủ sau này:** dán mã mới vào và Lưu, rồi vào **Triển khai → Quản lý các bản triển khai** → bấm biểu tượng bút chì → ở mục Phiên bản chọn **Phiên bản mới** → **Triển khai**. Làm như vậy thì URL giữ nguyên, không phải sửa lại ứng dụng.

## Bước 4. Ghi địa chỉ máy chủ vào ứng dụng

1. Giải nén `ThaoNguyen-Hotel-PWA.zip`, mở thư mục `thaonguyen-hotel`.
2. Mở file `config.js` bằng Notepad/TextEdit. Tìm dòng cuối cùng:
   ```js
   window.TN_CONFIG = { api: '' };
   ```
   Dán URL ở Bước 3 vào **giữa hai dấu nháy**:
   ```js
   window.TN_CONFIG = { api: 'https://script.google.com/macros/s/AKfy…/exec' };
   ```
3. Lưu file. Để nguyên tên file và đuôi `.js`.

## Bước 5. Đưa ứng dụng lên GitHub Pages

1. Đăng nhập **github.com**, bấm **+ → New repository**.
   - Repository name: `thaonguyen-hotel`
   - Chọn **Public**. GitHub Pages miễn phí cho kho công khai. Kho chỉ chứa mã ứng dụng, **không chứa dữ liệu khách**.
   - Bấm **Create repository**.
2. Trên trang kho mới, bấm liên kết **uploading an existing file**.
3. Mở thư mục `thaonguyen-hotel` trên máy, chọn **tất cả bên trong** (Ctrl+A): `index.html`, `config.js`, `sw.js`, `manifest.webmanifest`, `README.md`, `HUONG-DAN-TRIEN-KHAI.md`, các thư mục `assets` và `gas`. Kéo thả vào trang GitHub. Kéo cả thư mục được, GitHub giữ nguyên cấu trúc thư mục con.
4. Đợi tải xong, bấm **Commit changes**.
5. Vào **Settings → Pages**. Ở mục Build and deployment: Source chọn **Deploy from a branch**, Branch chọn **main** và **/ (root)**, rồi bấm **Save**.
6. Đợi 1–3 phút rồi tải lại trang. Phía trên sẽ hiện địa chỉ `https://<tên-tài-khoản>.github.io/thaonguyen-hotel/`. Đây là địa chỉ ứng dụng.

> Kiểm tra: trong kho phải thấy `index.html` nằm **ngay ở gốc**, không nằm trong một thư mục con. Nếu GitHub tạo thêm một tầng `thaonguyen-hotel/`, hãy xoá kho và tải lại phần **bên trong** thư mục.

## Bước 6. Đăng nhập lần đầu và thiết lập

Mở địa chỉ ứng dụng trên máy tính:

1. Đăng nhập tài khoản **admin**, mật khẩu **Thaonguyen@2026**. Màn hình đăng nhập phải ghi “Dữ liệu nguồn: bảng tính Google của khách sạn”. Nếu ghi “Chế độ dùng thử”, xem lại Bước 4.
2. **Cài đặt → Đổi mật khẩu của tôi**: đổi ngay mật khẩu admin.
3. **Cài đặt → Thông tin khách sạn**: nhập tên, địa chỉ, số điện thoại.
4. **Cài đặt → Phòng và giá**: sửa danh sách phòng mẫu (101–305) cho đúng số phòng và giá thực tế. Thêm hoặc xoá phòng nếu cần.
5. **Cài đặt → Nước, mì và dịch vụ**: sửa tên và giá 5 mặt hàng. Mỗi mặt hàng ứng với một cột K–O của sổ.
6. **Cài đặt → Thanh toán chuyển khoản**: nhập ngân hàng, số tài khoản, chủ tài khoản để hiện mã QR khi thu tiền.
7. **Cài đặt → Tài khoản nhân viên**: tạo tài khoản cho từng lễ tân và quản lý. Mỗi người một tài khoản để lịch sử ghi đúng người làm.
8. **Cài đặt → Phân quyền theo vai trò**: bật/tắt quyền cho Quản lý và Lễ tân.

Mở lại Google Sheet sẽ thấy các thay đổi trên đã nằm ở sheet Phòng, Dịch vụ, Tài khoản, Cài đặt.

---

## Cài ứng dụng lên màn hình chính

Sau khi cài, ứng dụng mở toàn màn hình, không còn thanh địa chỉ, có biểu tượng chữ **TN** của khách sạn và dùng như một ứng dụng bình thường.

### Android (Samsung, Xiaomi, Oppo…)
1. Mở **Chrome**, vào địa chỉ ứng dụng.
2. Nếu hiện thanh “Cài đặt ứng dụng” ở dưới màn hình thì bấm **Cài đặt**.
3. Nếu không hiện: bấm menu **⋮** (góc trên bên phải) → **Cài đặt ứng dụng** hoặc **Thêm vào màn hình chính** → **Cài đặt**.
4. Ra màn hình chính, mở biểu tượng **Thảo Nguyên**, đăng nhập và tích **Ghi nhớ đăng nhập trên máy này**.

### iPhone, iPad
1. Mở **Safari** (nên dùng Safari), vào địa chỉ ứng dụng.
2. Bấm nút **Chia sẻ** (hình vuông có mũi tên lên) ở thanh dưới.
3. Kéo xuống, chọn **Thêm vào MH chính** → **Thêm**.
4. Mở ứng dụng **từ biểu tượng trên màn hình chính**, đăng nhập và tích **Ghi nhớ đăng nhập**.

> Trên iPhone, ứng dụng ở màn hình chính và tab Safari không dùng chung phiên đăng nhập. Hãy đăng nhập trong ứng dụng ở màn hình chính, không đăng nhập trong Safari.

### Máy tính quầy lễ tân (Windows/Mac)
1. Mở **Chrome** hoặc **Edge**, vào địa chỉ ứng dụng.
2. Bấm biểu tượng **Cài đặt** (màn hình có mũi tên) ở cuối thanh địa chỉ. Trên Edge: menu **…** → **Ứng dụng → Cài đặt trang web này dưới dạng ứng dụng**.
3. Ứng dụng mở trong cửa sổ riêng, có thanh điều hướng bên trái, và có biểu tượng trên Desktop/Start/Dock.

Phím tắt trên máy tính: `N` nhận phòng, `/` tìm khách, `Esc` đóng cửa sổ.

---

## Vận hành hằng ngày

- **Lễ tân** chỉ cần dùng ứng dụng, không cần quyền mở Google Sheet. Không chia sẻ Google Sheet cho nhân viên nếu không cần thiết.
- **Quản lý / chủ khách sạn** mở Google Sheet để xem sổ, lọc, in hoặc tải về Excel (**Tệp → Tải xuống → Microsoft Excel**).
- **TỔNG HỢP**: đổi ô **B3** (ngày bất kỳ trong tháng) để xem số liệu của tháng đó.
- **Sửa trên bảng tính**: được phép sửa tiền phòng, tiền nước/mì, tiền mặt, chuyển khoản, ghi chú, khai báo, trạng thái… Ứng dụng nhận thay đổi trong khoảng 20 giây, hoặc ngay khi bấm nút đồng bộ (mũi tên vòng) trên ứng dụng.
- **Nhập tay một khách mới trên bảng tính**: ghi vào dòng trống tiếp theo, tối thiểu cột C (họ tên, xuống dòng bằng Alt+Enter rồi ghi số CCCD), F (số phòng), G (ngày giờ nhận). Ứng dụng tự gán mã lượt ở cột AE.
- **Các cột AE, AF, AG** (Mã lượt, Dữ liệu ứng dụng, ID) do ứng dụng quản lý. Không xoá, không sửa.
- **Khôi phục khi lỡ tay**: trong Google Sheet chọn **Tệp → Nhật ký phiên bản → Xem nhật ký phiên bản**, chọn thời điểm trước khi lỡ tay rồi **Khôi phục phiên bản này**.
- **Nút đồng bộ có số đỏ**: là số thay đổi đang chờ gửi lên (thường do mất mạng). Có mạng lại thì tự gửi.

## Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Màn hình đăng nhập ghi “Chế độ dùng thử” | `config.js` chưa có địa chỉ /exec hoặc sai cú pháp. Sửa lại theo Bước 4, tải lên GitHub, đợi 1–2 phút rồi mở lại ứng dụng. |
| “Không kết nối được máy chủ bảng tính” | Kiểm tra mạng. Mở thử URL /exec trên trình duyệt (Bước 3, mục 5). Kiểm tra bản triển khai có “Người có quyền truy cập: Bất kỳ ai”. |
| “Tên đăng nhập hoặc mật khẩu không đúng” với admin | Mở sheet Tài khoản, kiểm tra cột “Được đăng nhập” là **Có**. Nếu mất mật khẩu admin: xoá dòng admin trong sheet Tài khoản, chạy lại hàm `caiDat` trong Apps Script. Mật khẩu sẽ trở về `Thaonguyen@2026`. |
| “Phiên đăng nhập đã hết hạn” | Đăng nhập lại. Mỗi phiên kéo dài 30 ngày. Tài khoản bị khoá cũng bị đăng xuất. |
| “Bảng tính từ chối thay đổi: Tài khoản không có quyền…” | Vào Phân quyền để cấp quyền cho vai trò đó. |
| Sửa trên bảng tính nhưng ứng dụng chưa đổi | Bấm nút đồng bộ (mũi tên vòng) trên thanh trên cùng. |
| Đã cập nhật file mới lên GitHub nhưng máy chưa đổi | Mở ứng dụng, đợi thông báo “Đã có phiên bản mới” rồi bấm **Cập nhật**. Có thể phải đóng và mở lại ứng dụng một lần. |

## Cập nhật phiên bản ứng dụng

1. Tải các file mới lên GitHub, ghi đè file cũ. **Giữ nguyên `config.js` của bạn**, không ghi đè bằng file trống.
2. Mỗi lần phát hành, số phiên bản trong `sw.js` (dòng `const CACHE = 'thaonguyen-v…'`) phải tăng lên. Các bản tôi gửi đã tăng sẵn. Nếu tự sửa mã thì tự tăng số này.
3. Nếu bản mới có kèm `gas/Code.gs` mới: cập nhật máy chủ theo hướng dẫn ở cuối Bước 3.

## Lưu ý bảo mật và dữ liệu cá nhân

- Google Sheet chứa thông tin cá nhân của khách (họ tên, CCCD, ngày sinh, địa chỉ). Chỉ chia sẻ cho người thật sự cần, và bật xác minh 2 bước cho tài khoản Google của khách sạn.
- Kho GitHub công khai chỉ chứa mã giao diện và địa chỉ máy chủ. Không có dữ liệu, không có mật khẩu.
- Mật khẩu được mã hoá một chiều. Phiên đăng nhập hết hạn sau 30 ngày. Nhập sai 5 lần liên tiếp thì bị tạm khoá 1 phút.
- Nhân viên nghỉ việc: vào Cài đặt → Tài khoản nhân viên, tắt “Cho phép đăng nhập”. Máy của người đó sẽ bị đăng xuất ngay ở lần kết nối tiếp theo.
- Ứng dụng hỗ trợ theo dõi nội bộ. Việc khai báo lưu trú vẫn thực hiện trên hệ thống theo quy định.
