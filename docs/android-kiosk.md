# App Android: cài về máy rồi làm bài

## Cách dùng (không cần cài đặt gì)

1. Trên điện thoại Android, mở trang đăng nhập hệ thống thi → bấm **Tải app OWL SEB (.apk)**
   (hoặc mở thẳng link: https://github.com/DuNhatAnh/safe-seb/releases/download/apk-latest/safe-exam.apk).
2. Mở file vừa tải → **Cài đặt** (nếu được hỏi, cho phép cài từ "nguồn không xác định").
3. Mở app **OWL SEB** → khi Android hỏi **"Ghim ứng dụng?"** bấm **Ghim / OK** → đăng nhập, làm bài.

Khi đã ghim: không có Home, đa nhiệm, thanh thông báo. Android vẫn cho học sinh thao tác gỡ ghim (giữ Back + đa nhiệm / vuốt lên giữ),
nhưng **đang làm bài mà bị gỡ ghim thì app tự hiện lại hộp "Ghim ứng dụng?"** (mỗi vài giây tới khi ghim), bài thi bị che, ghi `GO_GHIM`
và tính là rời bài. Chỉ hết ghim khi nộp bài xong hoặc giám thị nhập mật khẩu thoát khẩn cấp. Ngoài ra
**rời khỏi app là bài thi bị khoá ngay**, chỉ giám thị nhập mật khẩu đề (mật khẩu chung hoặc mật khẩu riêng của đề) mới làm tiếp. Mọi lần khoá / mở khoá đều ghi nhật ký cho admin.

### Nộp bài xong bị khoá máy, phải nhập mã điện thoại?

Nộp bài xong app **tự bỏ ghim** màn hình và hiện lại nút Home. Nếu trong Cài đặt của máy đang bật
**"Yêu cầu mã PIN / hình mở khoá trước khi bỏ ghim"**, Android sẽ **khoá máy ngay khi bỏ ghim**, kể cả khi chính app bỏ ghim.
Đây là cơ chế bảo vệ của Android: app không đọc hay đổi được tuỳ chọn này. Học sinh chỉ cần nhập mã khoá máy của mình là dùng tiếp;
trang tổng kết đã báo trước điều này. Muốn không bị hỏi thì tắt tuỳ chọn đó (lúc thi **vẫn bị ghim như cũ**):

| Hãng | Đường dẫn (tên có thể khác chút theo đời máy) |
|---|---|
| Samsung | Cài đặt › Bảo mật và quyền riêng tư › Cài đặt bảo mật khác › Ghim ứng dụng › tắt **Yêu cầu mã PIN trước khi bỏ ghim** |
| Xiaomi / Redmi / POCO | Cài đặt › Mật khẩu và bảo mật › Quyền riêng tư (hoặc Cài đặt bổ sung) › Ghim màn hình › tắt **Yêu cầu mật khẩu / mã khoá khi bỏ ghim** |
| Oppo / Realme | Cài đặt › Mật khẩu và bảo mật › Bảo mật hệ thống › Ghim màn hình › tắt **Yêu cầu mật khẩu màn hình khoá để bỏ ghim** |
| Android gốc (Pixel...) | Cài đặt › Bảo mật › Cài đặt khác › Ghim ứng dụng › tắt **Hỏi mã PIN trước khi bỏ ghim** |

Thanh trạng thái / điều hướng chỉ bị ẩn **trong lúc làm bài**; ở màn đăng nhập, danh sách đề, trang tổng kết luôn có nút Home.
Máy của trường muốn không bao giờ bị hỏi mã: đặt Device Owner (phần dưới), khi đó bỏ khoá không hỏi mã.

### Chụp ảnh bài tự luận trong app

Nộp bài xong (app đã bỏ ghim), đề có tự luận thì học sinh bấm **📷 Nộp ảnh tự luận** → **Chụp / chọn ảnh**:
Android hỏi dùng **máy ảnh** hay **ảnh trong máy** (`MainActivity.openFileChooser`, ảnh chụp ghi vào file tạm của app qua `FileProvider`).
App không xin quyền CAMERA (gọi app máy ảnh của máy). **Đang làm bài thì app từ chối mở máy ảnh / thư viện** (không thành đường thoát).
Cần app bản có tính năng này (phiên bản mới nhất ở `/tai-app`); app cũ bấm chọn ảnh sẽ không có phản ứng.

File `.apk` do GitHub tự build mỗi khi code trong `android/` thay đổi (`.github/workflows/android-apk.yml`).
Địa chỉ hệ thống thi trong app = biến `SAFE_EXAM_URL` (GitHub › Settings › Secrets and variables › Actions › Variables), không đặt thì lấy `safeExamUrl` trong `android/gradle.properties`.

---

# Tuỳ chọn: khoá cứng hẳn (Device Owner)

Khi app **OWL SEB** là *Device Owner* (chủ quản lý thiết bị), điện thoại bị khoá thật trong lúc mở app:

- Không có nút Home, đa nhiệm, thanh thông báo, menu giữ nút nguồn. **Không gỡ ghim được.**
- Cấm khởi động vào Safe mode, cấm khôi phục cài đặt gốc từ Cài đặt, cấm thêm người dùng.
- Học sinh giữ nút nguồn để khởi động lại máy giữa giờ thi → máy lên lại là **app tự mở**.
- Chặn chụp / quay màn hình; app chỉ mở trang của hệ thống thi.

Chỉ cần khi muốn chặn cả việc gỡ ghim. Không làm bước này thì app vẫn dùng bình thường theo cách ở trên.

## Yêu cầu

- Điện thoại **dùng riêng cho thi** (của trường), Android 9 trở lên (Android 8 vẫn khoá nhưng ít tuỳ chọn hơn).
- **Không có tài khoản nào trên máy** (Google, Samsung, Xiaomi...). Có tài khoản thì Android từ chối đặt Device Owner → gỡ hết tài khoản trong Cài đặt › Tài khoản, hoặc khôi phục cài đặt gốc rồi bỏ qua bước đăng nhập.
- Máy tính có Android Studio (đã kèm `adb` ở `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe`).

## Cài đặt (1 lần cho mỗi máy)

1. **Địa chỉ hệ thống thi**: sửa `safeExamUrl` trong [android/gradle.properties](../android/gradle.properties)
   (cùng Wi-Fi: `http://<IP máy tính>:3000/index.html`; đã deploy: `https://<tên-miền>/index.html`).
2. **Bật gỡ lỗi USB** trên điện thoại: Cài đặt › Thông tin điện thoại › bấm "Số hiệu bản tạo" 7 lần → Tuỳ chọn nhà phát triển › bật **Gỡ lỗi USB**.
   Xiaomi: bật thêm "Cài đặt qua USB" và "Gỡ lỗi USB (Cài đặt bảo mật)".
3. Cắm cáp USB, trên điện thoại chọn **Cho phép gỡ lỗi**.
4. **Cài app**: mở thư mục `android` bằng Android Studio, bấm ▶ **Run** (hoặc build APK rồi `adb install app-debug.apk`).
5. **Đặt Device Owner** (cửa sổ dòng lệnh trên máy tính):

   ```
   adb shell dpm set-device-owner com.safe.exam/.AdminReceiver
   ```

   Thành công sẽ in `Success: Device owner set to package com.safe.exam`.
   Báo lỗi *"already some accounts on the device"* → quay lại phần Yêu cầu, gỡ hết tài khoản.
6. Kiểm tra: `adb shell dpm list-owners` có dòng `com.safe.exam`. Rút cáp, mở app **OWL SEB**: màn hình bị khoá ngay.

## Dùng hằng ngày

| Việc | Cách làm |
|---|---|
| Học sinh thi | Mở app → đăng nhập → làm bài. Máy khoá suốt lúc app mở. |
| Thoát khẩn cấp (đang làm bài) | Giám thị nhập **mật khẩu đề**: mật khẩu chung hoặc mật khẩu riêng của đề (admin xem ở nút chìa khoá). Thí sinh về danh sách đề, app bỏ ghim màn hình. |
| Bong bóng chat / cửa sổ nổi của app khác (Messenger, Zalo...) | Android 12+: app tự ẩn mọi cửa sổ nổi khi đang mở (`setHideOverlayWindows`). Máy là Device Owner (mọi đời Android): trong lúc làm bài cấm app khác tạo cửa sổ nổi (`DISALLOW_CREATE_WINDOWS`), ra khỏi bài thì bỏ cấm. Android 8–11 cài thường: không ẩn được, nhưng **không cho làm bài khi còn bong bóng**: chạm vào bài thi lúc còn cửa sổ nổi trên màn hình (Android đánh dấu "bị che") → app không nhận chạm, trang hiện màn che "Tắt bong bóng chat...", ghi `CUA_SO_NOI`; bấm vào bong bóng (màn hình bài thi mất tiêu điểm) → ghi `MAT_TIEU_DIEM`, tính là rời bài (đề bật "Khoá bài khi rời trang" thì khoá). |
| Sau khi nộp | Không có nút thoát: chỉ **Xem lịch sử làm bài** / **Về trang đề thi**; màn hình đã bỏ ghim. |
| Thoát app khi chưa có ai thi | Màn đăng nhập › **Thoát ứng dụng (Quản trị)** › mật khẩu quản trị. |
| Trả điện thoại về bình thường | Màn đăng nhập › **Gỡ khoá thiết bị** › mật khẩu quản trị. Muốn khoá lại thì làm lại bước 5. |

Mật khẩu quản trị và mật khẩu đề đều do server kiểm tra (không lưu trong app). **Điện thoại phải có mạng** tới hệ thống thi mới thoát / gỡ khoá được.

## Khi kẹt (mất mạng, server hỏng, quên mật khẩu)

- Máy vẫn cắm được `adb` (bản cài bằng nút Run của Android Studio):
  `adb shell dpm remove-active-admin com.safe.exam/.AdminReceiver`
- Không còn cách nào khác: khôi phục cài đặt gốc bằng **phím cứng** (chế độ Recovery, thường là giữ Nguồn + Tăng âm lượng khi máy tắt). Cách này xoá toàn bộ dữ liệu trên máy.
