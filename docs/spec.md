# BẢN ĐẶC TẢ YÊU CẦU KỸ THUẬT VÀ KIẾN TRÚC HỆ THỐNG (SPEC V2)

Dự án: Safe Exam System (safe-seb)
Ngày cập nhật: 18/11/2026
Mục đích: Bản đặc tả chi tiết toàn bộ luồng hoạt động, cấu trúc dữ liệu, giao diện và logic kỹ thuật của hệ thống kiểm tra bài thi an toàn.

---

## 1. TỔNG QUAN HỆ THỐNG VÀ CÔNG NGHỆ

### 1.1. Mục tiêu cốt lõi
- Xây dựng hệ thống thi trực tuyến có cơ chế khóa màn hình nghiêm ngặt (Kiosk Mode trên Android Native và Fullscreen trên trình duyệt web), ngăn chặn thí sinh thoát ứng dụng hoặc can thiệp hệ thống trong và sau khi hoàn thành bài thi.
- Đảm bảo an toàn dữ liệu tuyệt đối theo nguyên tắc "Lưu trước - Khóa sau": Dữ liệu bài làm phải được xác nhận lưu thành công trên Supabase trước khi thiết bị chuyển sang trạng thái khóa cứng.
- Phía thí sinh trên điện thoại đảm bảo tải nhẹ nhất (dưới 50 KB tải về, file cài đặt APK dưới 3 MB).
- Quản trị viên (Admin) nhập đề qua định dạng JSON chuẩn (tự động nhận diện tiêu đề, thời lượng làm bài), tạo/sửa câu hỏi thủ công kèm xem trước công thức toán học KaTeX, hỗ trợ trắc nghiệm, đúng sai, dạng điền và tự luận (giáo viên chấm), đề nhận mọi cấu trúc, xóa cứng đề thi, và theo dõi chi tiết toàn bộ nhật ký thao tác (Action Logs) của thí sinh.
- Toàn bộ giao diện tuân thủ quy chuẩn màu chủ đạo Xanh biển - Trắng, CSS tập trung tại một file duy nhất, không sử dụng icon hay emoji.

### 1.2. Công nghệ lựa chọn
- Giao diện người dùng (Frontend): HTML5, CSS3, JavaScript thuần (Vanilla JS), không dùng framework (React/Vue/Angular) hay build tool phức tạp.
- Công thức toán học: KaTeX tĩnh phiên bản 0.16.x được đóng gói trực tiếp trong thư mục `public/vendor/katex/`, hỗ trợ hoạt động offline và trong môi trường Kiosk nội bộ.
- Cơ sở dữ liệu và Backend: Giao tiếp trực tiếp với cơ sở dữ liệu Supabase qua REST API với Row Level Security (RLS). Server Node.js nội bộ đóng vai trò phục vụ static files và bảo vệ đường dẫn (chống Path Traversal).
- Ứng dụng di động (Android Client): Viết bằng ngôn ngữ Kotlin Native, nhúng WebView siêu nhẹ và kích hoạt trực tiếp API cấp hệ điều hành `startLockTask()` để khóa cứng thiết bị.

---

## 2. QUẢN TRỊ VIÊN (ADMIN PANEL)

Giao diện quản trị hoạt động trên máy tính của giám thị (`admin.html`), phục vụ các chức năng sau:

### 2.1. Đăng nhập và Xác thực
- Cơ chế đăng nhập 2 bước bảo mật:
  - Nhập tên tài khoản: Nếu nhập `admin`, hệ thống mới hiển thị ô nhập mật khẩu quản trị.
  - Mật khẩu kiểm tra trên server (`ADMIN_PASSWORD`). Đúng thì server trả token ký HMAC hạn 12 giờ, lưu ở `sessionStorage`; mọi thao tác admin gửi kèm token qua proxy `/api/admin/rest` (chỉ các bảng `exams`, `exam_results`, `exam_events`, `app_settings`). Sai 5 lần tạm khoá 5 phút.

### 2.1b. Phân quyền và tài khoản học sinh
| Vai trò | Đăng nhập | Được làm |
|---|---|---|
| Quản trị (`admin`) | `admin` + `ADMIN_PASSWORD` | Mọi chức năng trang quản trị, kể cả quản lý tài khoản học sinh |
| Học sinh | Tên + mật khẩu do admin cấp (bảng `student_accounts`, migration `0015`) | Chỉ đề, bài làm, lịch sử, ảnh tự luận của chính mình |

- Trang **Học sinh** (admin): danh sách phân trang ở server (`PAGING.adminStudents` = 20), tìm theo tên; **thêm 1 học sinh**; **nhập danh sách** (mỗi dòng `Tên, mật khẩu`, ngăn cách bằng dấu phẩy / tab / `;`, tối đa 500 dòng; tên đã có → đặt lại mật khẩu; dòng lỗi được báo lại); **đặt lại mật khẩu** (modal trong trang); **khoá / mở khoá**; **xoá** (bài làm cũ giữ nguyên).
- Tên: 1–60 ký tự, không phân biệt hoa / thường và bỏ khoảng trắng thừa khi so khớp (`username_key`); tên hiển thị (`display_name`) là tên ghi vào bài làm / lịch sử. Không dùng được tên `admin`.
- Mật khẩu: 4–50 ký tự, chỉ lưu dạng băm scrypt có salt (`lib/security/studentPassword.ts`); admin không xem được mật khẩu cũ.
- Tài khoản mặc định (tạo bởi migration `0015`): **Nguyên Nguyền** / `1201`, **anh123** / `123456`.
- API: `POST /api/admin/students` (danh sách), `.../create`, `.../import`, `.../reset-password`, `.../lock`, `.../delete` — đều cần token admin. Bảng `student_accounts` không đi qua proxy `/api/admin/rest` (không lộ mật khẩu băm).

### 2.2. Bố cục Sidebar
- Trang quản trị dùng sidebar trái gồm các mục: **Tạo đề thi**, **Dạng câu hỏi**, **Học sinh**, **Phiên bản**, **Kết quả & nhật ký**. Dưới 768px sidebar chuyển thành thanh ngang ở đầu trang.

### 2.3. Dạng câu hỏi
- Toàn bộ logic theo dạng câu (kiểm tra JSON, xem trước, form thêm/sửa, giao diện thí sinh, đọc đáp án, chấm điểm, hiển thị kết quả, quy tắc định dạng) nằm tập trung ở `public/js/question-types.js` (registry `QUESTION_TYPES`). Thêm dạng gốc mới chỉ cần thêm 1 entry.
- 4 **dạng gốc** (`type` lưu trong câu hỏi):

| `type` | Tên | Dữ liệu | Chấm |
|---|---|---|---|
| `single` | Trắc nghiệm | `options: [{text, is_correct}]`, 2–6 phương án, đúng 1 đáp án đúng | Đúng = đủ điểm câu |
| `true_false` | Trắc nghiệm đúng sai | `statements: [{text, is_true}]`, đúng 4 ý | Thang THPT: đúng 1/2/3/4 ý = 0,1 / 0,25 / 0,5 / 1 × điểm câu |
| `fill` | Dạng điền | `answers: [...]` các đáp án chấp nhận; `max_length` (số ký tự tối đa, không có = không giới hạn); `keypad`: `number` (bàn phím số riêng) / `sci` (bàn phím số khoa học ×10ⁿ) / `chem` (bàn phím Hóa học) / `text` (bàn phím của máy) | Mọi đáp án là số: so theo giá trị (`1/2` = `0,5`). Chữ: bỏ hoa/thường, khoảng trắng thừa |
| `essay_manual` | Tự luận (giáo viên chấm) | `solution` (tuỳ chọn) | Thí sinh làm trên giấy, **bắt buộc điền "kết quả cuối"** vào máy (không tự chấm), nộp xong chụp tối đa 3 ảnh bài làm (mục 3.3b); giáo viên nhập điểm ở trang Kết quả |

- **Dạng điền** gộp 2 dạng cũ "Trắc nghiệm trả lời ngắn" (`short_number`) và "Tự luận tự chấm" (`essay`). Đề / kết quả cũ **không phải sửa dữ liệu**: câu `short_number` được đọc là dạng điền tối đa 4 ký tự, bàn phím số, ô đáp án kiểu phiếu; câu `essay` / `short` là dạng điền, đáp án là số thì bàn phím số, chữ thì bàn phím của máy. Mở đề cũ ra sửa rồi lưu thì câu được lưu lại thành `fill`. Điểm chấm không đổi.
- Dạng điền có `keypad: "number"` và `max_length` > 0 thì hiện ô đáp án kiểu phiếu; server gửi cho thí sinh `keypad` + `max_length` (không gửi đáp án).
- **Bàn phím Hóa học** (`keypad: "chem"`, dạng có sẵn `fill_chem` = "Điền công thức / phương trình Hóa", 0,5đ): chấm theo công thức — **phân biệt chữ hoa / thường** (`CO` ≠ `Co`), bỏ dấu cách, `->` / `→` / `=` là một mũi tên, `<=>` / `⇌` là một, chỉ số / số mũ Unicode (`₂`, `²⁻`) như chữ số thường, bỏ qua `↑ ↓`, `^`, `{}` và vỏ `\ce{...}`. Dạng điền thường (không phải bàn phím Hóa) vẫn so chữ không phân biệt hoa / thường như cũ.
- **Bàn phím số khoa học** (`keypad: "sci"`, dạng có sẵn `fill_sci` = "Điền số khoa học (×10ⁿ)", 0,5đ; dùng cho số rất lớn / rất nhỏ, vd Vật lí): đáp án viết `1,6×10^-19` (nhận cả `1.6e-19`, `1,6.10^-19`, `1,6*10^-19`, `1,6·10^-19`, `3x10^8`, `10⁻¹⁹`, số thường / phân số / hỗn số). Chấm theo giá trị với sai lệch **tương đối** 1e-9 (`1,6×10^-19` = `16×10^-20`, nhưng ≠ `1,7×10^-19`). Câu không ghi `keypad` mà mọi đáp án dạng a×10^n thì tự dùng bàn phím này. Hàm `parseNumber` của bàn phím số thường không đổi (`parseSciNumber` riêng).
- Câu không có `type` được coi là `single`.
- Trường chung mọi câu: `question` (bắt buộc), `points` (điểm riêng), `image` (hình vẽ: link hoặc ảnh dán vào form, được nén và nhúng vào đề). Nội dung hỗ trợ `$...$`, `$$...$$`, xuống dòng `\n`, dòng bắt đầu `- ` là gạch đầu dòng.

### 2.3b. Không còn mẫu cấu trúc đề — trang "Dạng câu hỏi"
- Bỏ hẳn mẫu cấu trúc đề (trước đây "Toán THPT 2025", "Trắc nghiệm + Tự luận ngắn"; key `exam_templates` cũ để nguyên, không dùng). Đề **nhận mọi cấu trúc**: JSON có bao nhiêu phần, phần nào dạng gì, thứ tự thế nào, bao nhiêu câu thì đề như vậy. Không kiểm tra số câu.
- **Dạng câu** = tên dùng ở `"type"` của JSON: 1 dạng gốc + cài đặt sẵn + điểm mặc định mỗi câu. Dạng có sẵn: `single` (0,25đ), `true_false` (1đ), `fill` (0,5đ), `short_number` = Trả lời ngắn (phiếu 4 ô): dạng điền tối đa 4 ký tự + bàn phím số (0,5đ), `fill_chem` = dạng điền + bàn phím Hóa học (0,5đ), `fill_sci` = dạng điền + bàn phím số khoa học ×10ⁿ (0,5đ), `essay_manual` (1đ). Tên cũ `essay` / `short` vẫn nhận (= `fill`).
- Trang **Dạng câu hỏi**: bảng các dạng; **Thêm dạng** (tên, mã chữ thường không dấu 2–40 ký tự, dạng gốc, điểm mặc định; với dạng điền: số ký tự tối đa + bàn phím). Lưu ở `app_settings` key `question_kinds` (`[{ id, name, base, points, settings? }]`); chưa có bảng thì lưu trên trình duyệt. Không được trùng mã dạng có sẵn.
- Khi nhập, cài đặt của dạng được **chép vào từng câu** (`type` của câu = dạng gốc), nên sửa / xoá dạng sau này không làm đổi đề đã tạo.
- **Điểm mỗi câu**: `points` của câu → `points` của phần → điểm mặc định của dạng. Câu đã lưu (có `part`) mà không có `points` (đề rất cũ) giữ nguyên = 1 điểm.
- Câu hỏi lưu phẳng trong `exams.questions`, mỗi câu có `part` (chỉ số phần, đánh lại liên tục 0, 1, 2...; phần rỗng bị bỏ) và `points`. Số La Mã và lời dẫn từng phần sinh tự động theo dạng của phần; mỗi phần đánh số lại từ Câu 1.
- Điểm bài = tổng điểm đạt / tổng điểm tối đa × 10. Câu giáo viên chấm được đánh dấu `pending` cho tới khi có điểm.

### 2.4. Nhập đề thi bằng JSON
- Dán JSON vào modal (không cần file). Định dạng: `{ "title", "duration_minutes", "parts": [{ "type", "points"?, "questions": [...] }] }`. Vẫn nhận mảng câu hỏi phẳng: câu có `part` giữ phần đó, câu không có `part` thì các câu liền nhau cùng dạng gom thành 1 phần. Tiêu đề và thời gian được tự điền.
- Chế độ "Nối thêm": các phần của JSON xếp sau các phần đang có.
- Chỉ chặn lỗi dữ liệu: dạng không tồn tại, lỗi theo từng câu (thiếu đáp án, đáp án quá số ký tự, bàn phím số mà đáp án không phải số...). Lỗi báo theo từng câu ngay trong modal.
- Tự sửa dấu `\` thiếu trước lệnh LaTeX (`\frac`, `\{`, `\,` → `\\frac`...) trước khi parse, nhưng giữ `\n` là xuống dòng.
- Modal **Quy tắc định dạng**: một khối văn bản duy nhất, sao chép bằng 1 nút. Sinh tự động từ các dạng câu (có sẵn + admin thêm): cách chia phần, danh sách mã dạng + điểm mặc định, khung JSON, quy tắc từng dạng gốc, công thức toán, hướng dẫn chuyển từ đề PDF, JSON mẫu. Sửa & lưu được (`app_settings` key `format_rules`, khoá `all`; quy tắc đã sửa riêng theo mẫu cũ không dùng nữa). Có thể dán khối này cùng file PDF đề vào ChatGPT/Claude để chuyển đề sang JSON.

### 2.5. Danh sách câu sau khi import
- Chỉ hiện sau khi đã import. Câu hỏi nhóm theo phần, có tiêu đề PHẦN I, II... kèm lời dẫn và số câu/yêu cầu; có nút **Huỷ import**.
- Mỗi câu có nút Sửa / Xoá. Cuối mỗi phần là nút **＋** để thêm câu thủ công vào phần đó (form theo dạng, xem trước KaTeX, chọn/dán hình vẽ, điểm câu).
- Câu hỏi chỉ nằm trong bộ nhớ trình duyệt, không lưu file. Nút xuất bản bị khoá khi còn lỗi.

### 2.6. Xuất bản và Quản lý danh sách đề thi
- **Mã đề** = số ngẫu nhiên 5 chữ số (10000–99999, không trùng), database tự cấp (`random_exam_id()`, ràng buộc `exams_id_five_digits`). Đề cũ đã được đổi mã, kết quả / sự cố trỏ theo.
- Nhập đề không qua giao diện: `npm run exam:import -- file.json [--dry-run]`.
- Xuất bản đề thi lên Supabase: Lưu thông tin đề thi và toàn bộ mảng câu hỏi có cấu trúc vào bảng `exams`.
- Danh sách đề thi đã tạo: Hiển thị mã đề, tên đề thi, **môn**, thời gian làm bài, ngày tạo. Lọc theo môn (Mọi môn / Toán / Vật lí / Hóa học) và tìm theo tên, cả hai ở server (`subject=eq.`, phân trang).
- **Môn của đề** (`exams.subject`, migration `0013`): `toan` (mặc định, mọi đề cũ thành đề Toán) | `vat_li` | `hoa_hoc`; database chặn giá trị khác (`exams_subject_valid`). Danh sách môn khai báo 1 chỗ: `EXAM_SUBJECTS` trong `public/js/question-types.js` (server nạp qua `GradingService`); thêm môn mới phải sửa cả ràng buộc bằng migration mới.
  - Khung soạn đề có ô **Môn**. Nhập JSON: lấy `"subject"` (sai mã → lỗi); không có thì đoán theo tiêu đề ("Vật lí/Vật lý/Lý 10–12" → Vật lí, "Hóa học/Hoá học/Hóa 10–12" → Hóa học, "Toán" → Toán); không đoán được thì giữ môn đang chọn. Sửa đề đổi được môn. `npm run exam:import` cũng ghi môn (không có → Toán).
- Cột thao tác chỉ có **nút ⋮**: bấm mở menu (nổi trên trang, bấm ra ngoài / Esc / cuộn là đóng; bấm được bằng chuột và cảm ứng) gồm **Mật khẩu & cài đặt**, **Xem lượt làm bài** (mở trang Kết quả lọc theo mã đề, bỏ lọc ngày và tên thí sinh), **SEB · Safe Exam Browser**, **✎ Sửa**, **Ẩn đề / Hiện đề**, **Xoá** (chữ đỏ, cuối menu).
- **Ẩn / hiện đề** (`exams.is_hidden`, mặc định `false` = hiện; migration `0012`): đề ẩn có nhãn "Đang ẩn" ở trang admin.
  - Học sinh **không thấy** đề ẩn trong danh sách (lọc ở server, phân trang / tổng số không tính đề ẩn) và **không bắt đầu lượt mới** được (`GET /api/exam` trả 409 `hidden`: "Đề thi này hiện không mở").
  - Ai **đang làm dở** (có vé lượt hợp lệ) vẫn vào lại, làm tiếp và nộp được: trình duyệt gửi kèm mã các đề có bản nháp (`GET /api/exams?resume=12,34`, tối đa 20), server trả đề ẩn trong số đó ở `resuming`; trang 1 hiện thẻ đó với nhãn "Đề đã đóng · chỉ làm tiếp bài đang dở".
  - Kết quả đã nộp của đề ẩn giữ nguyên (lịch sử học sinh, trang kết quả admin). Hiện lại là học sinh thấy và vào làm như cũ.
- Xóa cứng đề thi: Cung cấp nút "Xóa" cho từng đề thi trong danh sách. Khi quản trị viên xác nhận, hệ thống gửi lệnh `DELETE` trực tiếp lên Supabase để xóa vĩnh viễn đề thi khỏi cơ sở dữ liệu.

### 2.7. Theo dõi kết quả và Nhật ký thao tác (Audit Logs)
- Danh sách kết quả nộp bài: Hiển thị tên thí sinh, điểm số (/10), tổng số câu hỏi, thời lượng làm bài thực tế, thời điểm nộp bài. Dưới tên thí sinh: nhãn **App / Web / SEB** + đời máy (từ log `THIET_BI`, bài từ bản 1.13).
- Bộ lọc dùng chung cho Kết quả + Sự cố: **Từ ngày – Đến ngày**, thí sinh, mã đề; nút Hôm nay / Hôm qua / 3 ngày gần nhất / Tất cả ngày. **Mặc định: 3 ngày gần nhất** (tính cả hôm nay, `RESULT_FILTER_DEFAULT_DAYS`). Lọc + phân trang ở server.
- Số mục / trang của mọi danh sách đặt ở **một file**: `public/js/paging-config.js` (`PAGING`: đề học sinh 3, lịch sử 3, đề admin 10, kết quả 20, sự cố 10, tài khoản học sinh 20, nhật ký thao tác 30). Server vẫn giới hạn tối đa 50 / lần.
- Modal xem chi tiết kết quả:
  1. Chi tiết từng câu trả lời của thí sinh kèm đánh giá Đúng/Sai, chấm tự luận.
  2. **Thời gian làm bài** (`public/js/log-summary.js`, chỉ đọc log, không cần dữ liệu mới):
     - Thiết bị (đời máy, Android/iOS, bản app / bản web + trình duyệt).
     - Tổng thời gian, thời gian đến lần trả lời đầu, từ lần trả lời cuối đến lúc nộp; thời gian từng phần (I, II, III, IV) và trung bình / câu.
     - Bảng từng câu: số lần mở, tổng thời gian xem, thời gian từ lúc mở đến lúc chọn, số lần trả lời / đổi đáp án, cờ đánh dấu.
     - Cảnh báo tự động: số lần rời bài + tổng thời gian rời (% giờ làm) và từng lần (câu đang mở, khoảng giờ, thời gian, thời gian trả lời sau khi quay lại; bài cũ chưa có `QUAY_LAI` tính đến thao tác kế tiếp trên bài thi, kể cả `CUA_SO_NOI` (đã chạm lại vào bài), và ghi rõ **tối đa**); ≥ 5 câu liên tiếp trả lời dưới 5 giây mà không đổi đáp án; khoảng > 5 phút không thao tác; câu còn đánh dấu lúc nộp.
     - Bài có log `CHUYEN_CAU` (từ bản 1.13): tính **chính xác**. Bài cũ: chỉ **ước lượng** từ khoảng cách giữa các lần trả lời (ghi rõ trên màn hình).
  3. Nhật ký thao tác (Action Logs) **phân trang** (`PAGING.actionLogs`), lọc nhóm Tất cả / Trả lời / Chuyển câu – đánh dấu / Vi phạm; mỗi dòng có số thứ tự, giờ, thời điểm tính từ lúc bắt đầu, khoảng cách với dòng trước.
  - Bố cục modal: cột phải (thời gian + nhật ký) mặc định rộng hơn; **thanh kéo giữa 2 cột** (chuột / chạm / phím ←→, cột trái 20–75%, nhớ ở `localStorage`); nút **Phóng to nhật ký** ẩn cột trái + phần thời gian để nhật ký chiếm cả modal. Màn hẹp (≤ 900px): 2 cột xếp dọc, không có thanh kéo.

---

## 2b. BẢO MẬT PHÍA SERVER (`lib/`: Router → controllers → services → repositories → interface Database → SupabaseDatabase)

- Trình duyệt không giữ khoá Supabase, mật khẩu admin hay mật khẩu giám thị. Server dùng khoá `service_role` từ biến môi trường; migration `0004_close_public_access` bật RLS, bỏ mọi policy công khai và thu hồi quyền của `anon`/`authenticated`.
- Thí sinh nhận đề đã lọc đáp án (`GradingService.sanitizeQuestion`: bỏ `is_correct`, `is_true`, `answer`, `answers`, `solution`; câu tự luận chỉ kèm cờ `numeric`).
- Server chấm bằng chính registry `question-types.js` (`GradingService` nạp vào vm), bỏ qua mọi điểm số client gửi. Thời lượng bị giới hạn tối đa bằng thời gian đề + 1 phút.
- Mỗi thí sinh chỉ nộp 1 lần mỗi đề: nộp lại trả 409 kèm kết quả cũ (dùng khi lần trước đã lưu nhưng mất phản hồi).
- Mật khẩu đề (mật khẩu chung `PROCTOR_PASSWORD` hoặc mật khẩu riêng của đề, xem 3.4b) kiểm tra ở `/api/proctor-exit`; đúng hay sai đều ghi `exam_events`. Sai 5 lần tạm khoá 5 phút. Không có mạng thì không thoát được.

| Route | Quyền | Việc |
|---|---|---|
| `GET /api/exams` | công khai | danh sách đề đang hiện (không có câu hỏi); `subject` → chỉ đề của môn đó (không gửi = mọi môn, môn sai → 400); `resume` → kèm `resuming` (đề ẩn đang làm dở, trả ở mọi tab) |
| `GET /api/exam?id=&student=` | công khai | đề đã lọc đáp án; đã nộp → 409 |
| `GET /api/history?student=` | công khai | lịch sử điểm của thí sinh |
| `POST /api/submit` | công khai | server chấm và lưu bài |
| `POST /api/proctor-exit` | mật khẩu giám thị | ghi sự cố thoát |
| `POST /api/admin/login` | mật khẩu admin | cấp token |
| `POST /api/admin/rest` | token admin | proxy REST các bảng hệ thống |

## 2c. HẠ TẦNG DATABASE (`lib/infra/`) VÀ MIGRATION

- Repository chỉ dùng interface `Database` (`lib/infra/database/Database.ts`: `select / insert / update / remove` với bộ lọc, sắp xếp, giới hạn, chọn cột). Cài đặt: `SupabaseDatabase` (REST + service_role; nơi duy nhất biết cú pháp PostgREST), `MemoryDatabase` (test). Đổi database = viết thêm 1 lớp cài đặt.
- Trang admin vẫn gửi truy vấn PostgREST thô qua proxy → đi qua interface riêng `RestGateway`, tách khỏi nghiệp vụ.
- Thay đổi schema = file `database/migrations/NNNN_ten.sql` (tạo: `npm run db:new -- ten`). Bảng `schema_migrations` ghi file đã chạy + checksum; mỗi file chạy trong 1 transaction (lỗi → rollback); khoá advisory chống chạy trùng; file đã chạy mà bị sửa → báo lỗi (không sửa migration cũ, tạo file mới).
- Tự áp: `npm run dev` và build Vercel chạy `db migrate --if-configured` trước (bỏ qua nếu chưa có `DATABASE_URL`). Chạy tay: `npm run db:status`, `npm run db:migrate`.
- `DATABASE_URL`: Supabase › Connect › Session pooler (IPv4). Chỉ dùng cho migration; app chạy bằng REST.

## 3. GIAO DIỆN THÍ SINH (EXAM CLIENT)

Giao diện thí sinh (`exam.html`) được thiết kế tối ưu kép: Hoạt động trơn tru trên trình duyệt web và bên trong ứng dụng Android Kiosk Mode.

### 3.0. Đăng nhập thí sinh: nơi được phép
- **App Android** (WebView, User-Agent có `; wv)`) và **Safe Exam Browser** (`SEB/x.y`): mọi tên tài khoản.
- **Trình duyệt web thường**: chỉ `admin` (trang quản trị) và các tài khoản trong biến `WEB_STUDENT_ACCOUNTS` (mặc định `anh123`, để giáo viên thử; nhiều tên cách nhau dấu phẩy, không phân biệt hoa / thường).
- Học sinh đăng nhập bằng **tên + mật khẩu** (tài khoản admin cấp, xem 2.1b). Trang đăng nhập 1 bước: ô tên + ô mật khẩu luôn hiện; tên `admin` → đăng nhập quản trị, tên khác → `POST /api/student-login { student, password }`.
- Server kiểm tra **nơi được phép trước** (403 `needsApp` như dưới), rồi tên + mật khẩu: sai → 401 "Sai tên tài khoản hoặc mật khẩu" (sai 5 lần / tài khoản tạm khoá 5 phút, dùng chung giới hạn theo IP với ô mật khẩu đề); tài khoản bị khoá → 401. Đúng → `{ via, student (tên hiển thị), token }`: **vé đăng nhập** ký HMAC (`SESSION_SECRET`, vai trò `student`, hạn 24 giờ), lưu `sessionStorage` (`safe_exam_student_token`), gửi kèm mọi API qua header `X-Student-Token`. Vé học sinh không dùng được cho API quản trị. Mở lại trang đăng nhập (đăng xuất) là xoá vé.
- **Mọi API của học sinh bắt buộc có vé** (`exams`, `exam`, `history`, `submit`, `proctor-exit`, `retake`, `essay-*`): server lấy tên thí sinh **từ vé**, bỏ qua tên client gửi (`?student=`, `student_name`, `student`) → không xem lịch sử / nộp bài / nộp ảnh thay người khác được. Thiếu / sai / hết hạn vé → 401 `{ needsLogin: true }`. API công khai giữ nguyên: `version`, `app-download`, `seb-config`, `student-login`.
- Vé mất / hết hạn giữa chừng (vd bản cập nhật lên khi học sinh đang thi): trang đề hiện modal **Đăng nhập lại** ngay trong trang (z-index 160, trên mọi lớp che; có Huỷ; không rời trang nên không bị khoá bài), nhập đúng mật khẩu của chính tài khoản đang làm → gửi lại yêu cầu vừa lỗi (vd nộp bài). Huỷ ở danh sách đề → hiện nút **Về trang đăng nhập**.
- Trang đăng nhập gọi `POST /api/student-login` trước khi vào; bị chặn → 403 `{ needsApp: true }`, hiện lời nhắn dùng app / SEB (máy Android hiện link tải app). Server trả `via: "app"` mà trang không có `KioskBridge` (trình duyệt trong Zalo / Facebook) → cũng chặn.
- `GET /api/exams` và `GET /api/exam` kiểm tra lại cùng luật (mở thẳng `exam.html?user=...` vẫn bị chặn). **Nộp bài không bị chặn** (không mất bài đang làm).
- Kiểm tra theo User-Agent: mức cơ bản, công cụ chuyên dụng giả mạo được. iPhone / iPad chưa có app → dùng Safe Exam Browser.

### 3.1. Cơ chế Tải chậm (Lazy Load)
- Khi thí sinh đăng nhập: Nạp danh sách các đề thi hiện có (chỉ lấy mã, tiêu đề, thời lượng, môn).
- **Tab môn học** trên danh sách đề: **Toán | Vật lí | Hóa học** (mặc định Toán). Mỗi tab chỉ hiện đề của môn đó, lọc + phân trang ở server (`GET /api/exams?subject=...`, 3 đề / trang); đổi tab về trang 1, giữ ô tìm kiếm; tab đang chọn nhớ trong `sessionStorage` (`examSubject`), tải lại trang không mất. Đề ẩn mà thí sinh đang làm dở hiện ở mọi tab (kèm nhãn môn nếu khác tab) để không mất bài. Tab bấm được bằng chuột và chạm.
- Khi thí sinh bấm "Vào làm bài": Mới tải chi tiết nội dung câu hỏi của đề thi đã chọn về bộ nhớ máy, tiết kiệm tối đa băng thông và đảm bảo tính bảo mật.

### 3.2. Quá trình làm bài thi
- Kích hoạt Kiosk Mode: Trên ứng dụng Android, gọi `window.KioskBridge.startLock()` để khóa phím cứng, thanh thông báo và cử chỉ. Trên trình duyệt web, tự động bật chế độ toàn màn hình.
- Hiển thị nội dung câu hỏi và công thức toán học: Mọi công thức KaTeX trong đề bài và các phương án đều được hiển thị sắc nét bằng engine KaTeX tĩnh.
- Mỗi dạng câu được hiển thị bằng `renderExam` của registry:
  - Trắc nghiệm: nút phương án cảm ứng lớn.
  - Đúng sai: bảng 4 ý, mỗi ý bấm Đ hoặc S.
  - Dạng điền: ô nhập (bàn phím số riêng nếu `keypad: "number"`; `max_length` giới hạn số ký tự, vd trả lời ngắn 4 ký tự kiểu phiếu).
- Kiểm tra định dạng trực tiếp (debounce 300ms): gõ sai định dạng số (vd `3//4`) thì viền đỏ, hiện cảnh báo và câu đó không tính là đã trả lời. Khi nộp bài, hộp xác nhận liệt kê các câu đang sai định dạng.
- Lưới điều hướng câu chia theo phần (I: 1–12, II: 1–2...), tô xanh câu đã làm, đỏ câu sai định dạng, nét đứt câu tự luận giấy. Mỗi câu hiển thị tiêu đề phần và lời dẫn như đề giấy.
- Nút **🚩 Đánh dấu** ở mỗi câu (bấm được bằng chuột và chạm): câu đã đánh dấu có cờ ở lưới điều hướng; lưu trong bản nháp (`flags`), tải lại trang vẫn còn. Lúc nộp, hộp xác nhận nhắc "Còn N câu đang đánh dấu" — **chỉ nhắc, không chặn nộp**.
- Ngay dưới nút **Câu trước / Câu tiếp**: "Đã trả lời: X / Y · Chưa làm: N · 🚩 Đánh dấu: M".
- Dạng điền có bàn phím số và giới hạn ký tự (vd trả lời ngắn) dùng ô "Đáp án" kiểu phiếu thi. Câu tự luận (giáo viên chấm): thí sinh làm trên giấy, điền **kết quả cuối** (tối đa 200 ký tự, bàn phím của máy) vào ô dưới đề — bắt buộc như mọi câu khác; khung đỏ nhắc nộp xong phải chụp ảnh.
- Nộp bài khi còn câu tự luận: trang tổng kết hiện điểm phần chấm tự động (vd `2,25 / 7`) và báo phần chờ giáo viên chấm.
- Nút **Đăng xuất** chỉ hiện ở màn danh sách đề, ẩn khi đang làm bài.
- Lưu trữ nháp an toàn (Offline Draft): Mọi thao tác làm bài được lưu tự động vào `localStorage` kèm mốc thời hạn `deadline`. Nếu bị tắt nguồn hoặc tải lại trang, bài làm và thời gian còn lại sẽ được khôi phục nguyên vẹn.
- Bộ đếm thời gian: Tính toán chính xác theo mốc deadline tuyệt đối (`deadline - Date.now()`), không bị ảnh hưởng khi tab trình duyệt bị throttle trong nền.

### 3.3. Cơ chế Nộp bài và Khóa an toàn ("Lưu trước - Khóa sau")
1. Thí sinh bấm "Nộp bài" hoặc đồng hồ đếm ngược về 00:00.
2. Kiểm tra xác nhận: modal trong trang **"Bạn có chắc chắn đã hoàn thành bài thi chưa?"** (số câu đã trả lời; đề có tự luận thì thêm dòng đỏ "nộp xong PHẢI chụp ảnh bài làm... Hạn nộp ảnh: HH:MM") với 2 nút **Huỷ – làm tiếp** / **Nộp bài**; còn câu chưa làm thì modal báo và không nộp. Không dùng `confirm()`/`alert()` của trình duyệt (luật R2). Hết giờ thì nộp luôn, không hỏi.
3. Chấm điểm tự động và gửi gói dữ liệu lên Supabase qua REST API.
4. Kiểm tra phản hồi từ Supabase:
   - Nếu gặp lỗi kết nối hoặc mất mạng: Giữ nguyên toàn bộ bài làm, thông báo lỗi mạng (modal trong trang) và cho phép thí sinh bấm "Thử nộp lại". Tuyệt đối không khóa máy để tránh làm mất bài của thí sinh.
   - Nếu Supabase xác nhận lưu thành công (HTTP 201/200): Xóa bộ nhớ tạm và chuyển sang màn hình Khóa an toàn.
5. Trang tổng kết (`#viewLockScreen`):
   - Tên đề, tên thí sinh, điểm, bảng: điểm câu đạt / tổng, số câu đã trả lời, số câu tự luận chờ chấm (nếu có), thời gian làm bài, giờ nộp. **Không hiện đáp án đúng / sai từng câu** (tránh lộ đáp án cho lượt làm lại / bạn thi sau).
   - Chỉ có 2 nút (không có nút thoát): **🏠 Về trang chủ** (danh sách đề của thí sinh) và **Xem lịch sử làm bài**, đều không cần mật khẩu.
   - Riêng khi chạy trong Safe Exam Browser: thêm nút **Thoát Safe Exam Browser** (server trả `seb_quit_url` khi nộp) → SEB tự đóng.
   - App Android: nộp xong **tự bỏ ghim** màn hình và hiện lại thanh điều hướng (nút Home); trang tổng kết báo trước: *"Một số điện thoại sẽ yêu cầu nhập mã khoá máy"* (tuỳ chọn "Yêu cầu mã PIN trước khi bỏ ghim" của Android, app không tắt được, xem `docs/android-kiosk.md`). Thanh trạng thái / điều hướng chỉ bị ẩn khi đang làm bài. Đóng app: màn đăng nhập › **Thoát ứng dụng (Quản trị)** (mật khẩu quản trị).
   - Chống nộp trùng: mỗi lượt làm bài có khoá ngẫu nhiên (`submission_key`, lưu ở trình duyệt, gửi kèm khi nộp). Mất phản hồi rồi bấm "Thử nộp lại" cùng khoá → server trả lại kết quả đã lưu (409 kèm `result`), không tạo bản ghi mới.

### 3.3b. Ảnh bài tự luận (nộp sau khi thi)
Luật hiện hành (`lib/services/EssayPhotoService.ts`, giao diện `public/js/essay-photos.js`):
- **Hạn nộp ảnh = lúc bấm nộp bài + 10 phút** (`PHOTO_WINDOW_MINUTES` ở server, `ESSAY_PHOTO_MINUTES` ở trang học sinh), không phụ thuộc thời gian còn lại của đề (kể cả khi hết giờ tự nộp). Server ghi vào `exam_results.photo_deadline_at` lúc nhận bài; không ghi được thì tính = `submitted_at` + 10 phút. Bài nộp trước khi đổi 7 → 10 phút giữ hạn đã ghi.
- **Cảnh báo chừa thời gian chụp** (đề có tự luận): modal đỏ khi vào đề (không hiện lại khi khôi phục bản nháp), dải đỏ dưới đồng hồ suốt bài kèm giờ hạn nộp ảnh, modal nhắc 1 lần khi còn 10 phút (dải đỏ nhấp nháy), dòng đỏ trong modal nộp bài.
- Trang tổng kết: khung đỏ **"⚠ CHƯA XONG! Chụp ảnh bài tự luận"** + đếm ngược hạn + nút **📷 Nộp ảnh tự luận**. Thẻ đề / lịch sử làm bài: nhãn đỏ "Chưa nộp ảnh tự luận · hạn HH:MM" + nút **📷 Nộp ảnh**; xanh "Đã nộp ảnh tự luận"; xám "Hết hạn nộp ảnh tự luận". Học sinh thi trên máy tính / SEB có thể đăng nhập cùng tên trên app điện thoại để nộp ảnh trong hạn.
- **Chạm để ẩn** (trừ 0,6 giây đầu): cảnh báo tự luận chạm đâu cũng đóng; trang tổng kết (mọi đề) chạm ngoài các nút là về trang chủ (trừ khi chạy trong SEB: giữ lại vì nút thoát SEB chỉ có ở đây); khung chụp ảnh chạm vùng tối bên ngoài là ẩn hết (đang gửi ảnh thì không).
- Màn nộp ảnh: **tối đa 3 ảnh / bài**, chụp hoặc chọn ảnh (app Android: chọn máy ảnh hoặc thư viện — chỉ mở khi không đang thi), ảnh được nén trên máy (cạnh dài ≤ 1600px, JPEG 80%), xoá ảnh để chụp lại. Bấm **Hoàn thành tự luận** (cần ≥ 1 ảnh) thì khoá: không thêm / xoá được nữa (`exam_results.essay_completed_at`).
- Server kiểm tra: đúng thí sinh của bài, bài có câu tự luận, chưa hoàn thành, chưa quá hạn (403), ≤ 3 ảnh (409), file là ảnh thật (JPEG / PNG / WEBP theo byte đầu file), ≤ 3 MB (413).
- Lưu trữ: file ở **Supabase Storage**, bucket riêng tư `essay-photos` (tạo bởi migration `0014`), đường dẫn `<ngày VN>/<mã bài>/<thời điểm>-<ngẫu nhiên>.jpg`; bảng `essay_photos` ghi ảnh nào của bài nào. Trình duyệt chỉ xem qua link ký sẵn hạn 1 giờ.
- **Chỉ giữ ảnh của 5 ngày gần nhất có ảnh** (ngày theo giờ Việt Nam): khi có ngày thứ 6 có ảnh thì xoá toàn bộ ảnh của ngày xa nhất (file + dòng). Nghỉ nhiều ngày không thi thì ảnh cũ vẫn còn. Dọn chạy kèm lúc tải ảnh lên / admin mở ảnh, tối đa 1 lần / giờ mỗi máy chủ.
- Admin: ô chấm câu tự luận hiện **kết quả cuối**; dưới danh sách câu có mục **📷 Ảnh bài tự luận (n/3)** (bấm ảnh mở cỡ lớn ở tab mới) + trạng thái: đã hoàn thành lúc..., đang nộp (hạn), hoặc không bấm Hoàn thành. Đã hoàn thành mà không còn ảnh = ảnh đã tự xoá do quá hạn lưu.

### 3.4. Lịch sử làm bài và điều kiện nộp
- Màn danh sách đề có mục **Lịch sử làm bài** (đề, điểm, chờ chấm tự luận, thời lượng, thời điểm nộp) lấy từ `exam_results` theo tên thí sinh.
- Mặc định mỗi đề 1 lượt (làm lại cần mật khẩu đề, xem 3.4b; đề bật "Cho làm lại nhiều lần" thì không cần): đề đã nộp hiện "Đã nộp · điểm" + nút "Làm lại", đề làm dở hiện "Tiếp tục làm bài", bản nháp quá hạn hiện "Nộp bài" và tự nộp khi mở.
- Ô đáp án dạng điền dùng bàn phím số (`keypad: "number"`, vd trả lời ngắn) có **bàn phím số riêng** ngay bên dưới: 0–9, `-`, `,`, `.`, `/`, dấu cách, Xoá, Xoá hết (`numberKeypadHtml` trong `question-types.js`, xử lý ở `pressKeypad` trong `exam.js`). Ô đặt `inputmode="none"` nên điện thoại không bật bàn phím của máy (bàn phím số của nhiều máy thiếu `-` / `/`); máy tính vẫn gõ phím bình thường. Dạng điền `keypad: "text"` (đáp án chữ) vẫn dùng bàn phím của máy.
- **Bàn phím Hóa học** (`keypad: "chem"`, `chemKeypadHtml` trong `question-types.js`): ô nhập `inputmode="none"` (không bật bàn phím điện thoại), bàn phím 2 trang đổi bằng nút **Nguyên tố** / **Số & ký hiệu** (phím `page:...`, xử lý ở `switchKeypadPage` trong `exam.js`): 24 nguyên tố hay gặp (H, C, N, O, S, P, Cl, Br, I, F, Si, Na, K, Li, Mg, Ca, Ba, Al, Fe, Cu, Zn, Ag, Pb, Mn); chữ số, `( ) + − → ⇌ ↑ ↓ ⁺ ⁻ ² ³ , .`; Dấu cách, Xoá, Xoá hết. Phím có thể nhiều ký tự (`Cl` chèn 2 ký tự). Dòng **xem trước** dưới ô: chữ số đứng sau nguyên tố / ngoặc đóng thành chỉ số dưới (`H2SO4` → H₂SO₄), hệ số đầu chất giữ nguyên.
- **Bàn phím số khoa học** (`keypad: "sci"`, `SCI_KEYPAD_ROWS` + `numberKeypadHtml`): như bàn phím số nhưng phím Dấu cách thay bằng **×10ⁿ** (chèn `×10^`, sau đó nhập số mũ, có `-`). Ô nhập `inputmode="none"`. Dòng **xem trước** dưới ô hiện số mũ (`1,6×10^-19` → 1,6×10⁻¹⁹). Số dở dang (vd `1,6×10^`) báo sai định dạng, chưa tính là đã trả lời.
- Công thức Hóa trong đề / phương án viết `$\ce{...}$` (KaTeX + `mhchem`). Trang học sinh chỉ tải `vendor/katex/contrib/mhchem.min.js` (~33 KB) khi đề có `\ce` (`needsMhchem` / `loadMhchem` trong `app.js`, chờ tối đa 5 giây; lỗi / mất mạng thì vẫn vào bài, công thức hiện dạng lỗi). Trang admin nạp sẵn.
- Thanh tiêu đề trang thí sinh có nút **Tải lại** (chỉ hiện ở danh sách đề): tải lại danh sách, giữ trang và ô tìm kiếm đang dùng.
- Sau mỗi lần đăng nhập, trang đề thi hiện 1 lời nhắn (modal có nút **Đóng**); trang đăng nhập đặt cờ `sessionStorage.welcomePending`, trang đề thi hiện 1 lần rồi xoá cờ (tải lại trang không hiện lại).
- Nút **Nộp bài** chỉ bật khi đã trả lời đủ mọi câu (câu tự luận: đã điền kết quả cuối). Hết giờ thì tự nộp bất kể.

### 3.4b. Mật khẩu đề và làm lại
- Ô nhập mật khẩu **vào đề (nếu bật), cho làm lại, mở khoá bài** nhận **một trong hai** (`lib/security/examPassword.ts`). Thoát khẩn cấp cũng nhận cả hai, **trừ khi đang làm lượt thứ 4 trở đi** (`FREE_RETAKE_ATTEMPTS + 1`): lúc đó chỉ nhận mật khẩu chung:
  - **Mật khẩu chung (mặc định) của mọi đề**: biến môi trường `PROCTOR_PASSWORD`. Đổi bằng cách sửa biến môi trường; chỉ đổi khi không có ca thi (vé vào đề cũ hết hiệu lực).
  - **Mật khẩu riêng 6 số của đề** (`exams.proctor_code`): server tự gắn khi xuất bản (`crypto.randomInt`). Mật khẩu riêng của đề khác không dùng được.
- Thí sinh không bao giờ nhận được 2 mật khẩu này (đề gửi về trình duyệt không có `proctor_code`).
- Trang admin, danh sách đề: nút chìa khoá → xem / sao chép mật khẩu riêng, **Đổi mật khẩu riêng** (mật khẩu riêng cũ hết hiệu lực ngay), xem mật khẩu chung. Đề cũ chưa có mật khẩu riêng được tạo khi bấm xem.
- Làm lại (mặc định): mỗi thí sinh 1 lượt/đề. Đề đã nộp hiện nút **Làm lại** → giám thị nhập mật khẩu đề → server ghi `CHO_LAM_LAI` kèm `attempt` = số lần đã nộp + 1 (mở **đúng 1 lượt** tính từ số lần đã nộp). Số lượt được phép = max(1 + số lần `CHO_LAM_LAI`, `attempt` lớn nhất); sự cố cũ không có `attempt` vẫn tính +1 lượt. Mật khẩu đề không tự đổi sau khi cho làm lại.
- **Cho làm lại tối đa 3 lần** (nút chìa khoá, `exams.allow_retake`, mặc định tắt; số lượt: `FREE_RETAKE_ATTEMPTS` trong `AttemptService`): bật thì thí sinh bấm "Làm lại" là vào làm ngay, không cần mật khẩu, tối đa 3 lượt (tính cả lần đầu). Từ lượt thứ 4 giám thị nhập mật khẩu đề, mỗi lần mở thêm 1 lượt. Tắt lại thì về mặc định; thí sinh đã làm nhiều lượt muốn làm tiếp thì giám thị nhập mật khẩu → mở thêm đúng 1 lượt.
- **Vé lượt** (`attempt_ticket` = HMAC(đề, thí sinh, số lần đã nộp), trình duyệt lưu và gửi lại qua header `X-Exam-Attempt` / khi nộp): thí sinh đã được vào lượt nào thì tải lại trang / nộp lượt đó được dù admin đổi cài đặt giữa chừng (vd tắt "làm lại nhiều lần"). Nộp xong số lần đã nộp tăng → vé hết hạn.
- Bấm "cho làm lại" 2 lần cùng lúc: cùng ghi 1 số lượt → chỉ mở 1 lượt.
- Bản nháp trên máy đã được nộp (mất phản hồi): khi vào lại, trình duyệt gửi khoá chống nộp trùng (`X-Exam-Submission`); server thấy đã có bài nộp với khoá đó → trả `draft_submitted` → trình duyệt bỏ bản nháp, làm lượt mới.
- Mỗi lượt là một bài nộp riêng trong `exam_results`, lịch sử hiện đủ các lần.
- Mọi lần nhập mật khẩu (đúng/sai) ghi vào `exam_events`. Chống dò: sai 5 lần / thí sinh tạm khoá 5 phút; thêm giới hạn theo máy (IP) dùng chung cho mọi ô nhập mật khẩu: sai 30 lần trong 10 phút (các lần sai cách nhau quá 10 phút thì đếm lại) khoá 10 phút; nhập đúng thì xoá đếm của IP đó (ngưỡng cao vì cả trường có thể chung 1 IP wifi).

### 3.4c. Mật khẩu vào đề (mặc định tắt)
- Admin: nút chìa khoá của đề → mục **Mật khẩu vào đề**: bật/tắt (`exams.require_password`, mặc định `false`). Học sinh nhập mật khẩu đề (chung hoặc riêng, xem 3.4b). Cột `exams.entry_password` cũ không còn dùng.
- Lưu ý: mật khẩu đọc cho cả phòng cũng dùng được để cho làm lại / mở khoá / thoát khẩn cấp. Nên đọc **mật khẩu riêng của đề** (chỉ dùng được ở đề đó), không đọc mật khẩu chung.
- Bật: `GET /api/exam` cần header `X-Exam-Password` (lần đầu) hoặc `X-Exam-Entry` (vé vào đề server cấp khi nhập đúng = HMAC theo đề + thí sinh + `PROCTOR_PASSWORD`). Vé lưu ở trình duyệt nên tải lại trang / vào lại sau thoát khẩn cấp không phải nhập lại. Đổi `PROCTOR_PASSWORD` thì vé cũ hết hiệu lực; đổi mật khẩu riêng của đề thì **không** (học sinh đang làm vẫn nộp được). `POST /api/submit` phải kèm `entry_token` hợp lệ.
- Nhập sai: ghi `SAI_MAT_KHAU` ("Nhập sai mật khẩu vào đề."), sai 5 lần tạm khoá 5 phút.

### 3.5. Thoát khẩn cấp
- Nút **Thoát khẩn cấp (Giám thị)** trong lúc làm bài: nhập mật khẩu đề (chung hoặc riêng; từ lượt làm thứ 4 chỉ nhận mật khẩu chung) + lý do (tuỳ chọn).
- Server xác thực mật khẩu rồi ghi `THOAT_KHAN_CAP` (lý do, số câu đã làm, thời gian còn lại, số lần sai mật khẩu) vào `exam_events` kèm toàn bộ nhật ký tới thời điểm đó. Bài làm giữ ở bản nháp, đồng hồ vẫn chạy theo deadline.
- Thoát xong thí sinh **về danh sách đề** bằng cách tải lại trang `exam.html?user=...` (trình duyệt bỏ sạch trạng thái toàn màn hình / khoá bàn phím; không đăng xuất, không đóng app / SEB; app Android bỏ ghim màn hình). Đề hiện "Đang làm dở" → "Tiếp tục làm bài" để vào lại.
- Mỗi lần nhập sai mật khẩu ghi `SAI_MAT_KHAU` vào nhật ký bài và `exam_events`.
- Admin xem ở bảng **Sự cố phòng thi** (trang Kết quả). Bảng kết quả gắn nhãn "Vi phạm N" / "Thoát khẩn cấp N".

### 3.5b. Safe Exam Browser (SEB) theo từng đề
- Admin, danh sách đề → nút **SEB**: bật/tắt **Bắt buộc SEB** (`exams.require_seb`), link mở SEB (`sebs://<host>/api/seb-config?exam_id=N`, chạy local là `seb://`), tải file `.seb`, mật khẩu thoát SEB dự phòng (`exams.seb_quit_password`, chuỗi ngẫu nhiên 16 ký tự, đổi được).
- File `.seb` (XML plist, `SebConfigService`) công khai: `startURL` = trang đăng nhập, `quitURL` = `/seb-quit.html?exam=N&k=<HMAC>` riêng từng đề, `hashedQuitPassword` = SHA-256 mật khẩu thoát (không dùng mã 6 số vì SHA-256 của 6 chữ số dò ngược được ngay), toàn màn hình, tắt tải lại / quay lại. Khoá Alt+Tab, phím Windows, ứng dụng khác dùng mặc định kiosk của SEB.
- Đề bắt buộc SEB: server từ chối `GET /api/exam` và `POST /api/submit` nếu User-Agent không có `SEB/<phiên bản>` (403 `needsSeb`). Trình duyệt thường chỉ thấy nút "Mở bằng Safe Exam Browser".
- Thoát khẩn cấp trong SEB: như trình duyệt thường, về danh sách đề (SEB không đóng). Đóng SEB: nút **Thoát Safe Exam Browser** chỉ có ở màn kết quả ngay sau khi nộp (mở `seb_quit_url` → SEB tự đóng). Đã bấm "Về trang đề thi" hoặc sau thoát khẩn cấp thì chỉ đóng SEB được bằng mật khẩu thoát SEB dự phòng (nút SEB của đề ở trang admin).
- Giới hạn: nhận diện SEB qua User-Agent là mức cơ bản (chặn trình duyệt thường; công cụ chuyên dụng có thể giả mạo). Mức chặt hơn: kiểm tra header `X-SafeExamBrowser-ConfigKeyHash` (file `.seb` đã bật `sendBrowserExamKey`) — cần thử với SEB thật trước khi bật.

### 3.6. Khoá trình duyệt (`public/js/lockdown.js`)
- Web thường: bắt buộc toàn màn hình + Keyboard Lock API (Chrome/Edge: phải giữ Esc mới thoát được). Thoát toàn màn hình, chuyển tab, Alt+Tab, mất tiêu điểm -> ghi log và che kín đề cho tới khi bấm "Quay lại bài thi".
- Chặn: chuột phải, sao chép/cắt/dán, bôi đen, kéo thả, F5/Ctrl+R, F12/Ctrl+Shift+I, Ctrl+P/S/U, Alt+←, nút Back; cảnh báo khi đóng/tải lại trang. Chuột rời cửa sổ (màn hình thứ 2) -> ghi log.
- Log vi phạm: `ROI_MAN_HINH`, `MAT_TIEU_DIEM`, `THOAT_TOAN_MAN_HINH`, `PHIM_BI_CHAN`, `CHUOT_PHAI`, `SAO_CHEP`, `CHUOT_RA_NGOAI`, `TAI_LAI_TRANG`, `NUT_BACK`, `SAI_MAT_KHAU`, `CUA_SO_NOI` (app Android: có bong bóng chat / cửa sổ nổi trên màn hình) (mỗi loại tối đa 1 log / 2 giây).
- Thêm: `CHIA_MAN_HINH` (app Android / SEB - nơi không bắt buộc toàn màn hình: cửa sổ bài thi hẹp hơn 70% chiều ngang màn hình, tức chia đôi màn hình / cửa sổ nhỏ; app Android còn cấm chia đôi bằng `resizeableActivity="false"` và báo `split` nếu máy vẫn cho) → che bài như rời bài; `CHUP_MAN_HINH` (phím PrintScreen trên máy tính, chỉ ghi lại); `IN_TRANG` (mở in trang); `KEO_THA` (kéo thả nội dung từ ngoài vào, bị chặn). Không tính vi phạm: `QUAY_LAI` (`question_index` = câu đang mở, `selected_option` = số giây rời bài; đo thống nhất từ lúc `blur` hoặc ẩn trang đến khi cả hai kết thúc, lưu mốc vào bản nháp, chốt trước khi nộp / hết giờ / thoát khẩn cấp nếu đang rời), `MAT_MANG` / `CO_MANG`, `UNG_DUNG_TRO_NANG` (app Android: tên các ứng dụng trợ năng đang bật lúc bắt đầu làm bài).
- Nhật ký làm bài (không tính vi phạm, `exam.js`):
  - `CHUYEN_CAU`: **mọi** lần chuyển câu (Câu tiếp / Câu trước / bấm lưới số câu), vd `Câu 3 (PHẦN I · Câu 3) → Câu 4 (...) (bấm Câu tiếp) · ở câu 3: 12 giây`; `question_index` = câu vừa rời, `selected_option` = câu đến (đánh số chung 1..n như log trả lời).
  - `CHON_DAP_AN` ghi rõ đổi đáp án: `chọn D (đổi từ B)`, `ý a chọn Sai (đổi từ Đúng)`, `(bấm lại)`. `NHAP_DAP_AN` ghi `(trước: "32")` khi sửa, không ghi trùng cùng giá trị; chuyển câu / nộp bài ngay sau khi bấm bàn phím vẫn ghi (trước đây mất log nếu chuyển câu trong 1,2 giây).
  - `DANH_DAU` / `BO_DANH_DAU`; `NOP_BAI` kèm số câu còn đánh dấu và thời gian ở câu cuối.
  - `THIET_BI`: đời máy + hệ điều hành + bản app (kèm phiên bản app) / bản web (kèm trình duyệt) / SEB, đọc từ User-Agent; Chrome Android rút gọn User-Agent thì hỏi thêm `navigator.userAgentData`. Không đọc được đời máy thì ghi "Không rõ đời máy".
- Màn hình cảm ứng: chạm giữ lâu trình duyệt cũng báo như chuột phải → ghi `GIU_LAU` (không tính vi phạm), không ghi `CHUOT_PHAI`; không ghi `CHUOT_RA_NGOAI` khi không dùng chuột.
- App Android báo cho trang qua sự kiện `safeexam-native` (`MainActivity.notifyWeb`): `pinned` / `unpinned` (kiểm tra mỗi giây khi đang làm bài; bị gỡ ghim thì app tự hỏi ghim lại, trang che bài, gỡ ghim sau khi đã ghim ghi `GO_GHIM` + tính rời bài; mới vào bài chưa bấm "Ghim" thì chỉ che, không tính), `blur` / `focus` (mất / lấy lại tiêu điểm khi đã ghim, vd bấm vào bong bóng chat) và `overlay` (chạm lúc màn hình bị cửa sổ nổi che; chạm đó bị chặn). **Trong 8 giây đầu** kể từ lúc vào bài hoặc lúc vừa ghim lại (`PIN_GRACE_MS`), `overlay` là thông báo "Đã ghim ứng dụng" của Android → chỉ ghi `CUA_SO_HE_THONG` (không vi phạm, không che bài, không tính rời bài); cú chạm vẫn bị app chặn. Sau 8 giây: ghi `CUA_SO_NOI` như cũ. `lockdown.js` coi như rời bài: hiện màn che, đề bật khoá thì khoá.
- Android Kiosk và Safe Exam Browser (nhận diện qua User-Agent `SEB/`) không bắt buộc toàn màn hình vì hệ điều hành đã khoá.
- **Khoá bài khi rời trang** (`FREE_LEAVES = 0` trong `lockdown.js` = không có lần cảnh báo): rời bài (thoát toàn màn hình, chuyển tab/cửa sổ, tải lại / đóng trang) là bài bị **khoá ngay** (log `KHOA_BAI`): màn che không còn nút quay lại, chỉ giám thị nhập **mật khẩu đề** (chung hoặc riêng) mới mở được (server ghi `MO_KHOA`). Trạng thái khoá lưu trong bản nháp nên tải lại trang không gỡ được. Đã mở khoá mà rời tiếp thì khoá lại ngay. Đồng hồ vẫn chạy khi bị khoá; hết giờ vẫn tự nộp.
- Giới hạn: trang web không thể ngăn người dùng đóng tab, Alt+Tab, phím Windows (bảo vệ của trình duyệt). Khoá cứng cần ứng dụng khoá máy: app Android (Kiosk) hoặc Safe Exam Browser.

---

## 4. CẤU TRÚC DỮ LIỆU SUPABASE

### 4.1. Bảng `exams` (Quản lý đề thi)
```sql
create table if not exists exams (
  id bigint generated by default as identity primary key,
  title text not null,
  duration_minutes int default 45,
  assigned_to text default 'all',
  questions jsonb not null default '[]'::jsonb,
  created_at timestamp with time zone default now()
);
-- Cac cot them sau (migration): proctor_code, require_seb, seb_quit_password, require_password,
-- lock_on_leave, allow_retake, is_hidden boolean not null default false (0012: an de voi hoc sinh)
-- subject text not null default 'toan' check (subject in ('toan','vat_li','hoa_hoc')) (0013: mon / tab hoc sinh)
```

### 4.2. Bảng `exam_results` (Kết quả thi và Nhật ký thao tác)
```sql
create table if not exists exam_results (
  id bigint generated by default as identity primary key,
  exam_id bigint references exams(id) on delete set null,
  student_name text not null,
  score numeric not null,
  total_questions int not null,
  duration_minutes int not null,
  answers jsonb default '[]'::jsonb,
  action_logs jsonb default '[]'::jsonb,
  submitted_at timestamp with time zone default now()
);
```
- `answers`: mảng `{question_index, part, type, answer, points, max, pending}`. Câu giáo viên chấm có `points: null, pending: true` cho tới khi giáo viên nhập điểm (server sửa qua khoá service_role); `answer` của câu tự luận là kết quả cuối thí sinh điền.
- `essay_completed_at` (migration `0014`): lúc thí sinh bấm "Hoàn thành tự luận" (null = chưa).

### 4.2b. Bảng `essay_photos` (Ảnh bài tự luận, migration `0014`)
- `id, result_id, exam_id, student_name, storage_path` (trong bucket `essay-photos`), `size_bytes, day` (`YYYY-MM-DD` giờ VN, dùng để xoá theo ngày), `created_at`. Bật RLS, thu hồi quyền `anon` / `authenticated` như các bảng khác.

### 4.3. Bảng `app_settings` (Cấu hình hệ thống)
```sql
create table app_settings (
  key text primary key,          -- vd: 'question_kinds', 'format_rules'
  value jsonb not null           -- vd: [{ "id", "name", "parts": [{ "type", "count", "points" }] }]
);
```

---

## 5. NGUYÊN TẮC THIẾT KẾ GIAO DIỆN VÀ MÃ NGUỒN

1. Tối giản tối đa (Ponytail & DRY):
   - Không sử dụng thư viện ngoài nếu API thuần đáp ứng được.
   - Toàn bộ giao diện tập trung tại `public/css/style.css` với bảng màu chuẩn: Xanh biển (`#1d4ed8`), Trắng (`#ffffff`), Nền xám nhạt (`#f8fafc`).
   - Tuyệt đối không sử dụng icon hay emoji ở bất kỳ đâu trên giao diện và mã nguồn.
2. Chuẩn hóa tiếng Việt:
   - Toàn bộ văn bản giao diện người dùng có đầy đủ dấu câu tiếng Việt chuẩn xác.
3. Bảo vệ dữ liệu và đường dẫn:
   - Server Node.js chuẩn hóa đường dẫn với `path.normalize`, chặn hoàn toàn Path Traversal.
