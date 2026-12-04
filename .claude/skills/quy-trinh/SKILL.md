---
name: quy-trinh
description: Quy trình làm việc bắt buộc của dự án safe-seb — lên kế hoạch, review kế hoạch với code, code, review code, kiểm tra hồi quy chức năng cũ, báo cáo. Dùng cho MỌI yêu cầu thêm/sửa chức năng, sửa lỗi, refactor, deploy trong repo này, kể cả khi người dùng không nhắc đến "quy trình".
---

# Quy trình làm việc safe-seb

Luật cứng nằm trong `CLAUDE.md` (R1–R6). Skill này là các bước chi tiết. Không bỏ bước nào.

## Bước 1 — Lên kế hoạch

Trình bày cho người dùng (ngắn, gạch đầu dòng):

- **Hiểu yêu cầu**: viết lại yêu cầu bằng lời của mình. Có chỗ mơ hồ hoặc mâu thuẫn với luật hiện hành → hỏi trước, đừng đoán.
- **Phạm vi**: file/module sẽ đụng (`public/`, `lib/...`, `android/...`, `database/migrations/`).
- **Rủi ro**: chức năng cũ nào có thể vỡ; có đụng R1–R6 không.
- **Cách kiểm chứng**: test nào sẽ thêm/sửa, chạy gì để chứng minh.

Yêu cầu lớn (≥ 3 file hoặc đụng DB/Android/khoá bài) → dừng lại chờ người dùng đồng ý kế hoạch. Yêu cầu nhỏ → nêu kế hoạch 2–3 dòng rồi làm luôn.

## Bước 2 — Review kế hoạch với code thật

Trước khi sửa, đọc code thật để kiểm kế hoạch:

- Mở đúng các file sẽ sửa; tìm (`Grep`) mọi chỗ gọi hàm/route/biến sẽ đổi.
- Kiểm tra đã có hàm/component dùng lại được chưa (không viết trùng).
- Đối chiếu `docs/spec.md` và các test liên quan trong `tests/`.
- Kế hoạch sai so với code → sửa kế hoạch và nói cho người dùng biết đã đổi gì.

## Bước 3 — Code

- `git checkout main && git pull` rồi tạo nhánh tiếng Anh ngắn theo `docs/quy-tac/quy-tac-dat-ten.md` (vd `fix/android-nav-bar-exit`). Mỗi việc 1 nhánh.
- Tên file, biến, hàm, bảng, cột mới theo `docs/quy-tac/quy-tac-dat-ten.md`.
- Sửa tối thiểu, đúng phạm vi đã nêu. Không tiện tay "dọn" chỗ khác.
- Sửa lỗi: **viết test tái hiện lỗi trước** (fail), rồi sửa cho pass.
- Chức năng mới: thêm test unit (`tests/*.test.ts`) cho logic và e2e (`tests/e2e/*.spec.ts`) cho luồng giao diện quan trọng.

## Bước 4 — Review code

Tự review diff (`git diff`) theo danh sách:

- [ ] Đúng yêu cầu, không thừa, không thiếu nhánh lỗi.
- [ ] Không vi phạm R1–R6 (đặc biệt: không `alert/confirm/prompt` ở trang học sinh; danh sách có phân trang).
- [ ] Dữ liệu: server kiểm tra quyền và dữ liệu đầu vào; không lộ mật khẩu/khoá ra client hay log.
- [ ] DB: có migration nếu đổi bảng; không sửa migration cũ.
- [ ] Biến môi trường mới đã cập nhật `.env.example` + `lib/infra/env.ts` + README.
- [ ] Không còn code chết, `console.log` gỡ lỗi.
- [ ] Tên nhánh, file, biến, cột đúng `docs/quy-tac/quy-tac-dat-ten.md`.

Thay đổi lớn hoặc đụng bảo mật/khoá bài → chạy thêm `/code-review` trên diff.

## Bước 5 — Kiểm tra hồi quy chức năng cũ (KHÔNG được bỏ)

1. Chạy `npm run check` (typecheck + unit + e2e). Phải xanh. Fail → sửa, không được báo xong.
2. Đi qua checklist dưới đây, đánh dấu từng dòng: ✅ đã kiểm (test tự động / chạy thử) · ⚪ không liên quan · ⚠️ cần người dùng test tay.

### Học sinh
- [ ] Đăng nhập, modal nội quy khi đăng nhập hiển thị đúng
- [ ] Danh sách đề phân trang, tìm kiếm
- [ ] Vào đề: mật khẩu đề (bật/tắt), giới hạn số lần làm, làm tiếp bài đang dở
- [ ] Làm bài các dạng: trắc nghiệm, đúng/sai, tự luận ngắn (bàn phím riêng, `2.5` = `2,5`), tự luận
- [ ] Hình ảnh câu hỏi hiển thị đúng
- [ ] Nộp bài, xem lịch sử (modal), về trang đề

### Đường thoát (R1) — bắt buộc khi đụng trang học sinh / Android / lockdown
- [ ] Esc, F11, Alt+Tab, chuột phải, phím tắt trình duyệt không thoát được
- [ ] Thoát khẩn cấp: đúng mật khẩu thì thoát, sai thì không; nút trong modal bấm được (Chromium + Edge)
- [ ] Log thao tác thoát / vi phạm ghi về admin
- [ ] Android: ghim màn hình tự bật, thanh điều hướng/thông báo không thoát được, chặn chia màn hình & cửa sổ nổi (⚠️ cần test máy thật)
- [ ] Bản app cũ bị chặn và hiện link tải bản mới

### Admin
- [ ] Đăng nhập admin
- [ ] Import JSON (tự nhận dạng mẫu, ảnh base64, file lớn ~1500 dòng), báo lỗi định dạng dễ hiểu
- [ ] Sửa đề trong modal, bật/tắt mật khẩu đề, lấy/đổi mật khẩu 6 số, chế độ làm lại nhiều lần
- [ ] Xem kết quả, lịch sử, log thao tác (phân trang)

Phát hiện chỗ cũ bị vỡ → quay lại Bước 3. Cập nhật **Sổ lỗi lặp lại** trong `CLAUDE.md` nếu là lỗi người dùng từng báo.

## Bước 6 — PR và merge (người dùng đã cho phép, không cần hỏi lại)

1. Commit theo `docs/quy-tac/quy-tac-commit.md`: **tiếng Anh, ngắn**, mỗi commit một việc. Không thêm Co-Authored-By.
2. Có `feat`/`fix` → thêm 1 dòng tiếng Việt vào mục `## Chưa phát hành` của `CHANGELOG.md`. **Không** tăng phiên bản (R7).
3. `git push -u origin <nhánh>` → `gh pr create` (tiêu đề = commit, nội dung 2–4 dòng tiếng Anh: what / why / test).
4. Chờ kiểm tra trên PR xanh (`gh pr checks --watch`: Vercel preview, Actions nếu có). Đỏ → sửa trên nhánh, push lại.
5. `gh pr merge --squash --delete-branch` → `git checkout main && git pull`.
6. Theo dõi Vercel production đúng commit mới (R5); có sửa `android/` thì theo dõi Actions build APK.

## Bước 7 — Báo cáo

Ngắn gọn, theo thứ tự:
1. Đã làm gì (1–3 dòng) + file chính, link PR, hash commit trên `main`.
2. Kết quả kiểm chứng: `npm run check` (số test pass/fail), checklist hồi quy (chỉ liệt kê ✅ quan trọng và mọi ⚠️).
3. Việc người dùng cần làm: test tay trên máy Android, thêm biến trên Vercel, cài APK mới...
4. Rủi ro còn lại / chỗ chưa chắc.

Không nói "xong" nếu còn bước chưa chạy — nói rõ bước nào chưa chạy và vì sao.

## Bước 8 — Phát hành phiên bản (chỉ khi người dùng nói "phát hành", hoặc đợt đó sửa `android/`)

1. Nhánh `release/vX.Y` từ `main` mới nhất.
2. `npm run version:small` (hoặc `version:big` nếu đổi cách đăng nhập / cách thi / BREAKING) → mục `## Chưa phát hành` thành `## X.Y · ngày`.
3. Commit `release: vX.Y` → PR → merge như Bước 6.
4. Theo dõi đến khi xong: Vercel đúng commit, GitHub Actions build APK thành công, `npm run db:status` không còn migration chờ.
   Build Vercel tự đồng bộ `app_versions` (log: "Đã đồng bộ ... phiên bản"). `/api/version` chỉ nâng `min_app_version` sau khi APK mới build xong + hết bộ nhớ đệm (~5 phút) — chờ rồi kiểm lại, không cần chạy tay.
5. Báo lại kèm bằng chứng: hash commit, phiên bản, trạng thái từng bước, link tải `https://safe-seb.vercel.app/tai-app`.
