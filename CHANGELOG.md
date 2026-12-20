# Lịch sử phiên bản

Phiên bản hiện tại nằm trong file [`VERSION`](VERSION), dạng **LỚN.NHỎ** (vd `1.0`, `1.1`, `2.0`).
Hiện ở cuối mọi trang ("Phiên bản 1.1 · mã commit"), trong app Android ("App v1.1"), và trong tên file tải app (`safe-exam-v1.1.apk`).

## Quy tắc đặt phiên bản

| Loại thay đổi | Cách tăng | Ví dụ |
|---|---|---|
| **Cập nhật nhỏ**: sửa lỗi, thêm / chỉnh chức năng, đổi giao diện — học sinh vẫn dùng như cũ | tăng số **sau** dấu chấm | 1.0 → 1.1 → 1.2 |
| **Cập nhật lớn**: đổi cách thi / đăng nhập, thay đổi lớn về khoá máy, bắt buộc mọi người làm lại từ đầu | tăng số **trước** dấu chấm, số sau về 0 | 1.5 → 2.0 |

- **Gom nhiều việc vào 1 phiên bản.** Mỗi PR (`feat`/`fix`) chỉ thêm 1 dòng vào mục **Chưa phát hành** bên dưới, **không** tăng `VERSION`.
- **Phát hành** khi: người dùng yêu cầu ("phát hành"), **hoặc** đợt đó có sửa app Android (`android/`) — vì file `.apk` và việc chặn app cũ dựa vào số phiên bản.
- Phát hành: `npm run version:small` (nhỏ) hoặc `npm run version:big` (lớn) — tự sửa `VERSION` và biến mục **Chưa phát hành** thành mục phiên bản mới (kèm ngày).
- Mỗi lần deploy, các mục trong file này được **đồng bộ vào bảng `app_versions`** (trang admin › Phiên bản). Mục có dòng "**App Android: cần gỡ app cũ, cài lại.**" → app Android cũ hơn phiên bản đó bị chặn, phải tải bản mới (chỉ chặn khi file .apk mới đã build xong).
- Giữa hai lần phát hành, bản đang chạy nhận biết bằng **mã commit** ở cuối trang ("Phiên bản 1.14 · abc1234").
- Có sửa app Android (thư mục `android/`) → học sinh phải **gỡ app cũ, cài lại** bản mới. Ghi rõ trong mục của phiên bản đó.

---

## Chưa phát hành

- Sửa: thời gian rời bài của bài cũ bị tính dư (nay dừng ở lúc chạm lại vào bài thi); hai lần rời sát nhau không còn bị gộp thành một.
- Nhật ký & thống kê thời gian rời bài: ghi nhận `QUAY_LAI` kèm câu đang mở và số giây đã rời (khi `blur` hoặc ẩn trang kết thúc, giữ mốc qua tải lại trang, chốt nếu nộp / hết giờ / thoát khẩn cấp lúc đang rời); trang admin hiện số lần rời, tổng thời gian (% giờ làm) và từng lần (bài cũ ghi rõ tối đa).
- Sửa: thông báo tự luận che hết màn hình điện thoại, không thấy nút thoát. Nay **chạm chỗ bất kỳ là ẩn** (khung chụp ảnh: chạm ra ngoài khung); vẫn nộp ảnh được từ thẻ đề khi còn hạn.
- Tự luận: thời gian chụp và nộp ảnh sau khi nộp bài tăng **từ 7 lên 10 phút**.
- Bảo mật: server lấy tên học sinh từ phiên đăng nhập, không xem / nộp bài thay người khác được. Phiên hết hạn giữa lúc thi → đăng nhập lại ngay trong trang, bài vẫn giữ.
- **Học sinh đăng nhập bằng tên + mật khẩu** (admin cấp ở trang Học sinh). Sai 5 lần tạm khoá 5 phút.
- Admin: trang **Học sinh** quản lý tài khoản học sinh (thêm, nhập danh sách, đặt lại mật khẩu, khoá, xoá). Có sẵn tài khoản Nguyên Nguyền và anh123.
- Admin: modal chi tiết bài làm to hơn, **kéo thanh giữa để đổi độ rộng 2 cột**, nút **Phóng to nhật ký** để xem nhật ký thao tác cả màn hình.
- Admin: menu ⋮ của đề có **Xem lượt làm bài** → mở trang Kết quả chỉ của đề đó (mọi ngày).

## 2.1 · 2026-12-11

- **Tự luận: điền kết quả cuối (bắt buộc), nộp xong chụp tối đa 3 ảnh bài làm** rồi bấm "Hoàn thành tự luận" (hạn: 7 phút sau khi bấm nộp bài; cảnh báo đỏ lúc vào đề, khi còn 10 phút và khi nộp). Admin xem kết quả cuối + ảnh khi chấm. Ảnh lưu 5 ngày gần nhất có ảnh. Chụp ảnh ngay trong app.
- **App Android: cần gỡ app cũ, cài lại.** (chụp ảnh bài tự luận trong app)
- Tải nhanh hơn: API chạy ở Tokyo cạnh cơ sở dữ liệu, trình duyệt giữ sẵn file js/css/ảnh, logo nhẹ hơn 10 lần.
- Giao diện theo màu logo (xanh đậm + kem), font Be Vietnam Pro, bỏ các dòng chú thích thừa.
- Sửa lỗi giao diện vặt: bảng admin trên điện thoại không còn vỡ chữ (cuộn ngang), bộ lọc kết quả gọn 1 hàng, phím "Dấu cách" không tràn, trang tổng kết ghi rõ điểm chưa gồm tự luận.

## 2.0 · 2026-12-04

- **Đổi tên thành OWL SEB, logo mới con cú xanh nước biển** (web, biểu tượng tab, app Android).
- **App Android: cần gỡ app cũ, cài lại.** (tên và biểu tượng app mới)
- **Trình duyệt web chỉ cho `admin` và tài khoản thử `anh123`** đăng nhập. Học sinh phải làm bài bằng app Android hoặc Safe Exam Browser (iPhone / iPad: Safe Exam Browser). Đổi danh sách bằng biến `WEB_STUDENT_ACCOUNTS`.

## 1.14 · 2026-12-04

- Sửa: vừa vào bài (giây thứ 4–6) bị báo **cửa sổ nổi** (`CUA_SO_NOI`), hiện màn che và tính một lần rời bài — đề bật khoá thì **bị khoá ngay**. Nguyên nhân: thông báo "Đã ghim ứng dụng" của Android đè lên màn hình. Nay 8 giây đầu sau khi vào bài / vừa ghim chỉ ghi `CUA_SO_HE_THONG` (không vi phạm, không che bài). Sau 8 giây vẫn bắt bong bóng chat như cũ; app vẫn chặn mọi cú chạm bị che.
- Không đổi app Android: **không cần cài lại app**.

## 1.13 · 2026-12-04

- **Ghi log mọi lần chuyển câu** (Câu tiếp / Câu trước / bấm bảng số câu) kèm số giây ở câu vừa rời; log trả lời ghi rõ **đổi đáp án** ("chọn D (đổi từ B)", "nhập "0,6" (trước: "0,5")").
- **Đánh dấu câu 🚩** để quay lại: cờ hiện ở bảng số câu, giữ khi tải lại trang; lúc nộp nhắc còn câu đang đánh dấu (không chặn nộp).
- Dưới nút **Câu tiếp**: số câu đã trả lời, **chưa làm**, đang đánh dấu.
- Ghi **thiết bị** khi vào bài: đời máy, Android / iOS, **bản app hay bản web** (kèm phiên bản app / trình duyệt). Trang Kết quả hiện nhãn App / Web dưới tên thí sinh.
- Admin › Xem chi tiết: mục mới **Thời gian làm bài** — thời gian từng phần, từng câu (số lần mở, thời gian xem, từ lúc mở đến lúc chọn), cảnh báo trả lời liên tiếp quá nhanh / khoảng lâu không thao tác. Bài cũ hiện số **ước lượng**.
- Nhật ký thao tác trong Xem chi tiết **phân trang** (30 dòng / trang) và lọc theo nhóm (Trả lời / Chuyển câu / Vi phạm).
- Trang Kết quả & nhật ký: lọc theo **khoảng ngày**, **mặc định 3 ngày gần nhất**. Số mục / trang của mọi danh sách gom vào 1 file cấu hình.
- Sửa: nhập đáp án bằng bàn phím số rồi chuyển câu ngay thì không có dòng log.
- Không đổi app Android: **không cần cài lại app**.

## 1.12 · 2026-11-29

- **Bàn phím số khoa học** cho câu điền (Vật lí): phím **×10ⁿ** để nhập số rất lớn / rất nhỏ như 1,6×10⁻¹⁹; xem trước số mũ ngay dưới ô; số nhập dở (vd thiếu số mũ) được báo sai định dạng.
- Dạng mới **Điền số khoa học** (`fill_sci`): chấm theo giá trị, nhiều cách viết đều đúng (1,6×10^-19 = 1.6e-19 = 16×10^-20), số khác nhau dù rất nhỏ vẫn chấm sai.

## 1.11 · 2026-11-29

- **Bàn phím Hóa học** cho câu điền: 2 trang (Nguyên tố / Số & ký hiệu), có → ⇌ ↑ ↓ và điện tích; xem trước công thức với chỉ số dưới (H2SO4 → H₂SO₄). Điện thoại không bật bàn phím riêng.
- Dạng mới **Điền công thức / phương trình Hóa** (`fill_chem`): chấm phân biệt chữ hoa / thường (CO khác Co), không tính dấu cách, các kiểu mũi tên như nhau.
- Công thức Hóa trong đề (`$\ce{...}$`) hiển thị đúng; chỉ tải thêm khi đề có công thức Hóa.

## 1.10 · 2026-11-29

- **Tab môn học** ở danh sách đề của học sinh: **Toán | Vật lí | Hóa học**. Mỗi tab chỉ hiện đề của môn đó; tải lại trang vẫn giữ tab đang chọn. Đề cũ được xếp vào Toán.
- Trang admin: chọn **Môn** khi tạo / sửa đề (nhập JSON tự nhận môn từ `"subject"` hoặc từ tiêu đề), danh sách đề có cột Môn và **lọc theo môn**.
- Database: migration `0013` (`exams.subject`).

## 1.9 · 2026-11-29

- **Bỏ mẫu cấu trúc đề**: nhập JSON nhận mọi cấu trúc — đề có bao nhiêu phần, phần nào dạng gì, bao nhiêu câu thì nhập đúng như vậy, không còn hỏi tạo mẫu mới.
- **Dạng điền** gộp "trả lời ngắn" và "tự luận ngắn": chọn số ký tự tối đa (4 = phiếu THPT) và bàn phím (bàn phím số / bàn phím của máy). Đề và kết quả cũ vẫn hiển thị, chấm điểm như trước.
- **Trang Dạng câu hỏi** (thay "Định dạng cấu trúc đề"): xem các dạng, **thêm dạng mới** (dạng gốc + cài đặt + điểm mặc định mỗi câu) để dùng ở `"type"` khi nhập JSON.
- Khung soạn đề: **+ Thêm phần** mới, đặt **điểm mỗi câu cho cả phần** một lần. JSON không ghi điểm thì lấy điểm mặc định của dạng (trắc nghiệm 0,25 · đúng sai 1 · điền 0,5 · tự luận 1).

## 1.8 · 2026-11-29

- Sửa lỗi: **Sửa đề** có câu thuộc dạng không nằm trong mẫu đề đang chọn thì khung xem trước bị trống và bảng đề không cập nhật. Giờ mỗi câu hiển thị đúng dạng của nó, câu ngoài mẫu được báo lỗi cấu trúc ngay tại câu.

## 1.7 · 2026-11-29

- **Menu thao tác ⋮** ở danh sách đề (trang admin): Mật khẩu & cài đặt, SEB, Sửa, Ẩn / Hiện đề, Xoá gộp vào 1 nút.
- **Ẩn / hiện đề**: đề ẩn không hiện với học sinh và không vào làm mới được; ai đang làm dở vẫn làm tiếp và nộp được. Kết quả đã nộp giữ nguyên.
- Database: migration `0012` (`exams.is_hidden`).

## 1.6 · 2026-11-29

- Trang học sinh không còn hộp thoại của trình duyệt: **Đăng xuất** hỏi lại bằng hộp trong trang (Huỷ / Đăng xuất); lỗi khi vào đề (đề chưa có câu hỏi, đề bắt buộc Safe Exam Browser, lỗi tải đề) báo bằng hộp trong trang có nút Đóng.

## 1.5 · 2026-11-29

- **Nộp bài xong có lại nút Home** (app Android): thanh trạng thái / điều hướng chỉ bị ẩn khi đang làm bài; nộp bài hoặc thoát khẩn cấp là hiện lại.
- **Báo trước khi bỏ ghim**: một số điện thoại bật "Yêu cầu mã PIN trước khi bỏ ghim" nên Android khoá máy khi bỏ ghim (cơ chế của Android, app không tắt được). Trang tổng kết báo trước; cách tắt tuỳ chọn này theo hãng ở `docs/android-kiosk.md`.
- **Hỏi "Bạn có chắc chắn đã hoàn thành bài thi chưa?"** bằng hộp trong trang (Huỷ – làm tiếp / Nộp bài) thay hộp thoại của trình duyệt; báo "còn câu chưa làm" và lỗi mạng khi nộp cũng vậy.
- **Trang tổng kết sau khi nộp**: tên đề, thí sinh, điểm, điểm câu đạt, số câu đã trả lời, tự luận chờ chấm, thời gian làm, giờ nộp (không hiện đáp án từng câu) + nút **🏠 Về trang chủ**.
- **App Android: cần gỡ app cũ, cài lại.** Link tải cố định: https://safe-seb.vercel.app/tai-app

## 1.4 · 2026-11-20

- **App Android giữ ghim màn hình khi đang làm bài**: bị gỡ ghim (giữ Quay lại + Đa nhiệm / vuốt lên giữ) thì bài thi bị che, app tự hỏi "Ghim ứng dụng?" lại tới khi ghim, ghi `GO_GHIM` và tính rời bài (đề bật khoá thì khoá). Chỉ hết ghim khi nộp bài hoặc giám thị nhập mật khẩu thoát khẩn cấp.
- Mới vào bài chưa bấm "Ghim": che bài, nhắc bấm Ghim, không tính vi phạm.
- **App Android: cần gỡ app cũ, cài lại.** Link tải cố định: https://safe-seb.vercel.app/tai-app

## 1.3 · 2026-11-20

- **Làm lại tối đa 3 lần** (đề bật "Cho làm lại"): 3 lần đầu không cần mật khẩu; từ lần thứ 4 giám thị nhập mật khẩu đề, mỗi lần thêm 1 lượt.
- **Thoát khẩn cấp**: lần làm 1–3 nhận mật khẩu riêng của đề hoặc mật khẩu mặc định; từ lần thứ 4 chỉ nhận mật khẩu mặc định của admin.
- **Bàn phím số riêng** dưới ô đáp án số (0–9, `-` `,` `.` `/`, dấu cách, Xoá): không phụ thuộc bàn phím điện thoại (nhiều máy thiếu `-` `/`).
- **Logo mới** (giấy thi + ổ khoá) cho web, tab trình duyệt và **biểu tượng app Android**; logo rất nhẹ, trình duyệt lưu cache.
- **Bong bóng chat / cửa sổ nổi**: Android 12+ ẩn hẳn; Android 8–11 không cho làm bài khi còn bong bóng; bấm vào bong bóng tính là rời bài.
- Bắt thêm: chia đôi màn hình, phím chụp màn hình, in trang, kéo thả, số giây rời bài, mất mạng, ứng dụng trợ năng đang bật. Điện thoại chạm giữ lâu không còn bị ghi là "chuột phải".
- **Lịch sử phiên bản** (admin › Phiên bản, bảng `app_versions` tự đồng bộ từ file này khi deploy). App Android cũ hơn bản bắt buộc → chặn, yêu cầu tải app mới; trang mở từ bản cũ → yêu cầu tải lại trang (không chặn giữa lúc làm bài).
- Sửa: hộp chìa khoá admin cuộn được khi dài hơn màn hình.
- Database: migration `0011` (`app_versions`).
- **App Android: cần gỡ app cũ, cài lại.** Link tải cố định: https://safe-seb.vercel.app/tai-app

## 1.2 · 2026-11-20

- **Mật khẩu đề**: mọi ô nhập mật khẩu (vào đề nếu bật, cho làm lại, mở khoá bài, thoát khẩn cấp) nhận **mật khẩu chung** (`PROCTOR_PASSWORD`, mặc định cho mọi đề) **hoặc mật khẩu riêng 6 số của đề**. Nút chìa khoá bên admin hiện cả 2, đổi được mật khẩu riêng. Mật khẩu không còn tự đổi sau khi cho làm lại.
- **Cho làm lại nhiều lần** (mỗi đề, mặc định tắt): bật thì học sinh bấm "Làm lại" là vào làm ngay, không cần mật khẩu. Đang làm dở mà admin tắt vẫn nộp được lượt đó.
- **Thoát khẩn cấp** đúng mật khẩu → về **danh sách đề** (không đăng xuất, không đóng app / SEB), bài làm giữ để "Tiếp tục làm bài".
- **Nộp bài xong** chỉ còn "Xem lịch sử làm bài" và "Về trang đề thi" (trong Safe Exam Browser thêm nút "Thoát Safe Exam Browser").
- Trang học sinh: nút **Tải lại** danh sách đề; lời nhắn + nguyên tắc thưởng sau khi đăng nhập; câu tự luận ghi "Nguyên cứ làm ra giấy rồi gửi cho chị Thảo chấm nha".
- Sửa lỗi: bài làm dở bị dùng chung giữa các tên đăng nhập trên cùng 1 trình duyệt; nộp trùng khi mất mạng rồi bấm "Thử nộp lại"; kẹt làm lại sau khi tắt "cho làm lại nhiều lần"; thẻ đề hiện "Đã nộp" khi đang làm dở lượt mới.
- Chống dò mật khẩu: thêm giới hạn theo máy (IP) dùng chung cho mọi ô nhập mật khẩu (30 lần sai trong 10 phút).
- Database: migration `0009` (`exams.allow_retake`), `0010` (`exam_events.attempt`, `exam_results.submission_key`).
- Cần đặt `PROCTOR_PASSWORD` trên Vercel. Bản nháp làm dở lưu theo cách cũ (chưa gắn tên học sinh) không còn hiện. App Android **không** cần cài lại.

## 1.1 · 2026-11-20

- Tên file tải app kèm phiên bản: `safe-exam-v1.1.apk`; link tải ngắn cố định **https://safe-seb.vercel.app/tai-app** (luôn trỏ tới bản mới nhất).
- Phiên bản dạng LỚN.NHỎ + quy tắc đặt phiên bản (file này). App hiện "App v1.1". Quy tắc commit: `docs/quy-tac/quy-tac-commit.md`.
- Lịch sử làm bài xem theo **từng đề**: nút "Lịch sử" trên thẻ đề mở hộp lịch sử (3 lần / trang, mới nhất trước); bỏ phần lịch sử ở cuối trang.
- Mỗi lần giám thị cho làm lại, **mã giám thị của đề tự đổi** (mã cũ hết hiệu lực) — xem mã mới ở nút chìa khoá bên admin.
- **App Android: cần gỡ app cũ, cài lại.**

## 1.0 · 2026-11-20

- App Android: sửa lỗi bấm "Nộp bài" không có tác dụng; chỉ ghim màn hình khi bấm vào đề; nộp xong tự bỏ ghim.
- Thoát sau khi nộp không cần mã giám thị (mã chỉ cần khi thoát giữa chừng).
- Admin: công tắc "Khoá bài khi học sinh rời trang" cho từng đề (mặc định tắt).
- Danh sách đề + lịch sử làm bài phân trang 3 mục, mới nhất trước, tìm đề theo tên.
- Admin: kết quả + sự cố lọc theo ngày (mặc định hôm nay), thí sinh, mã đề; phân trang.
- Tên dài hiện đầy đủ. Hiện phiên bản ở cuối trang.
