# CLAUDE.md — safe-seb

Luôn trả lời bằng **tiếng Việt**. Mọi việc sửa/thêm code đều đi theo quy trình ở skill
[`.claude/skills/quy-trinh/SKILL.md`](.claude/skills/quy-trinh/SKILL.md) — đọc skill đó **trước khi** sửa code.

## Quy trình bắt buộc (tóm tắt)

1. **Lên kế hoạch** → 2. **Review kế hoạch với code thật** → 3. Code (trên nhánh riêng) → 4. **Review code** →
5. **Kiểm tra lại chức năng cũ** (regression) → 6. **PR → merge** → 7. Về `main`, `git pull` → 8. Báo cáo.

Người dùng đã cho phép lâu dài: **mỗi việc 1 nhánh → test → PR → merge luôn** (không cần hỏi lại), rồi về `main` pull code mới để làm việc tiếp.
Tên nhánh, commit, mô tả PR: **tiếng Anh, ngắn gọn** (xem quy tắc commit). Không thêm dòng Co-Authored-By / "Generated with".

Không được bỏ bước. Việc nhỏ (sửa chữ, đổi màu) được làm gọn bước 1–2 trong 2–3 dòng, nhưng **bước 5 không bao giờ bỏ**.

## Luật cứng (sinh ra từ lỗi đã lặp lại ≥ 3 lần — KHÔNG được vi phạm)

### R1. Khoá bài / thoát khỏi bài thi (đã lặp 5 lần: Esc, chuột, chạm, thanh điều hướng Android, cửa sổ nổi)
- Mọi thay đổi đụng `public/` trang học sinh, `android/`, `lib/` phần lockdown/exit → **bắt buộc** chạy lại toàn bộ
  checklist "Đường thoát" trong skill (mục Regression) và ghi rõ kết quả từng dòng.
- Không được gỡ/đổi bất kỳ cơ chế chặn nào (pinning, chặn phím, chặn chuột phải, fullscreen, chặn thông báo,
  chặn chia màn hình / cửa sổ nổi) nếu người dùng không yêu cầu đích danh.
- Thay đổi file Android (`MainActivity.kt`, `KioskManager.kt`, `AndroidManifest.xml`, Gradle) phải nói rõ cho người dùng
  **cần cài APK mới và test trên máy thật** — e2e trên PC không chứng minh được Android.

### R2. Không dùng hộp thoại gốc ở trang học sinh (đã lặp 3 lần: nộp bài Android, kẹt thao tác, nút Edge không bấm được)
- Cấm `alert()`, `confirm()`, `prompt()` ở mọi trang học sinh và luồng thoát/đăng xuất. Chỉ dùng modal tự viết trong trang.
- Modal mới phải: bấm được bằng chuột **và** cảm ứng, có nút huỷ, không bị lớp khoá (overlay/fullscreen) đè lên, test trên Chromium **và** Edge.

### R3. Mật khẩu & số lần làm bài (đã lặp ≥ 3 lần thay đổi/hiểu sai)
- Trước khi sửa, **đọc lại luật hiện hành** trong code + `docs/spec.md` và viết lại bằng lời trong kế hoạch, hỏi người dùng nếu yêu cầu mới mâu thuẫn.
- Luật hiện hành phải ghi trong `docs/spec.md` mỗi khi đổi (mật khẩu đề, mật khẩu chung, mật khẩu admin mặc định, giới hạn lần làm, khi nào cần mật khẩu thoát).

### R4. Biến môi trường & migration (đã lặp ≥ 3 lần: thiếu SERVICE_ROLE_KEY, thiếu bảng `exam_events`, trùng biến Vercel)
- Thêm biến môi trường → cập nhật cùng lúc `.env.example`, `lib/infra/env.ts`, README, và **nhắc người dùng thêm trên Vercel**.
- Thêm/đổi bảng → tạo migration (`npm run db:new`), chạy `npm run db:status` + `npm run db:migrate`, xác nhận bảng tồn tại. Không bao giờ sửa migration đã chạy.
- Không in giá trị bí mật ra màn hình, không commit `.env*`.

### R5. "Xong" nghĩa là đã kiểm chứng (người dùng đã phải hỏi lại "build xong chưa" nhiều lần)
- Sau push: tự theo dõi Vercel deploy + GitHub Actions APK + migration đến khi kết thúc, rồi mới báo "xong" kèm bằng chứng (commit, trạng thái, phiên bản).
- Không báo "đã sửa" khi chưa chạy `npm run check` (hoặc giải thích rõ phần nào chưa chạy được và vì sao).

### R7. Không tăng phiên bản cho từng PR (người dùng than "lạm dụng nâng version" 1.13 → 1.14 → ...)
- Mỗi PR `feat`/`fix` chỉ thêm 1 dòng vào mục `## Chưa phát hành` của `CHANGELOG.md`; **không** chạy `npm run version:*`, không sửa `VERSION`.
- Chỉ phát hành (bump + commit `release: vX.Y`) khi người dùng nói "phát hành", **hoặc** đợt đó có sửa `android/` (APK và chặn app cũ cần số phiên bản mới) — khi đó báo trước cho người dùng.

### R6. Danh sách phải phân trang
- Danh sách đề, lịch sử làm bài, log: luôn phân trang/tải theo trang ở server, không tải hết rồi lọc ở client.

## Lệnh hay dùng

| Việc | Lệnh |
|---|---|
| Chạy dev | `npm run dev` (cổng 3000, cả FE và API) |
| Kiểm tra toàn bộ | `npm run check` = typecheck + unit + e2e |
| Migration | `npm run db:status` · `npm run db:migrate` · `npm run db:new` |
| Phát hành (chỉ khi được yêu cầu / có sửa Android) | `npm run version:small` / `npm run version:big` |

Quy tắc commit: [docs/quy-tac/quy-tac-commit.md](docs/quy-tac/quy-tac-commit.md). Đặt tên nhánh / file / code / DB: [docs/quy-tac/quy-tac-dat-ten.md](docs/quy-tac/quy-tac-dat-ten.md). Đặc tả: [docs/spec.md](docs/spec.md). Android: [docs/android-kiosk.md](docs/android-kiosk.md).

## Sổ lỗi lặp lại

Khi một lỗi xuất hiện lại: lần 2 → **bắt buộc viết test hồi quy** cho nó; lần 3 → **thêm luật cứng** vào mục trên.
Cập nhật bảng này mỗi khi sửa lỗi người dùng báo.

| Lỗi | Số lần | Biện pháp |
|---|---|---|
| Thoát được khỏi bài thi (Esc/chuột/chạm/thanh Android/cửa sổ nổi) | 5 | R1 |
| Hộp thoại gốc không bấm được (Android WebView, Edge) — lần 4: `confirm()` nộp bài | 4 | R2 (v1.6: trang học sinh hết `alert/confirm`; e2e bắt lỗi nếu có hộp thoại gốc) |
| Nộp xong bị khoá máy (Android hỏi mã khi bỏ ghim) / mất nút Home | 1 | Báo trước ở trang tổng kết, chỉ ẩn thanh hệ thống khi đang thi |
| Luật mật khẩu / lần làm bài bị sai hoặc hiểu sai | 3+ | R3 |
| Thiếu biến môi trường / bảng chưa migrate | 3+ | R4 |
| Báo xong khi build/deploy chưa kiểm | 3+ | R5 |
| Tải toàn bộ danh sách | 1 | R6 (phòng ngừa) |
| Tăng phiên bản cho từng PR (quá nhiều bản) | 1 | R7 — gom vào mục "Chưa phát hành" |
| Báo nhầm `CUA_SO_NOI` ở giây 4–6 (thông báo ghim của Android), che bài + tính rời bài | 1 | v1.14: bỏ qua 8 giây đầu / sau khi ghim (`PIN_GRACE_MS`), có test e2e |
| Thông báo / trang tổng kết tự luận che hết màn hình điện thoại, nút thoát nằm ngoài tầm nhìn | 1 | Chạm chỗ bất kỳ là ẩn, có test e2e màn hình 360×640 |
