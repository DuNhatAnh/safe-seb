# Safe Exam Browser (safe-seb)

Hệ thống thi trực tuyến: khoá máy khi thi, ghi log thao tác, lưu kết quả trên Supabase.

## Link production

| Trang | Link |
|---|---|
| Học sinh | https://safe-seb.vercel.app/ |
| Admin | https://safe-seb.vercel.app/admin.html |
| Tải app Android | https://safe-seb.vercel.app/tai-app |

## Đăng nhập

- Học sinh: tên + mật khẩu do admin cấp ở trang **Học sinh** (có sẵn `Nguyên Nguyền` / `1201`, `anh123` / `123456`). Chỉ làm bài được trong app Android hoặc Safe Exam Browser; trình duyệt thường chỉ cho tài khoản trong `WEB_STUDENT_ACCOUNTS`.
- Admin: tài khoản `admin`, mật khẩu là `ADMIN_PASSWORD` trên server.

## Chạy trên máy

```bash
cp .env.example .env   # điền biến môi trường, không commit .env
npm install
npm run dev            # http://localhost:3000
npm run check          # typecheck + unit test + e2e (lần đầu: npx playwright install chromium)
```

Biến môi trường: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD`, `PROCTOR_PASSWORD`, `SESSION_SECRET`, `DATABASE_URL`, `WEB_STUDENT_ACCOUNTS` (tuỳ chọn). Khai báo giống hệt trên Vercel.

## Database

```bash
npm run db:status              # migration đã / chưa chạy
npm run db:migrate             # chạy migration mới
npm run db:new -- them_cot_x   # tạo migration mới
```

Vercel tự chạy migration khi build (cần `DATABASE_URL`: Supabase › Connect › Session pooler). Không sửa migration đã chạy.

## Phát hành

Mỗi PR chỉ ghi 1 dòng vào mục "Chưa phát hành" của [CHANGELOG.md](CHANGELOG.md). Chỉ tăng phiên bản (`npm run version:small` / `version:big`) khi phát hành hoặc có sửa app Android. Push lên `main` thì Vercel tự deploy và GitHub Actions tự build APK.

## Tài liệu

- Đặc tả: [docs/spec.md](docs/spec.md)
- App Android: [docs/android-kiosk.md](docs/android-kiosk.md)
- Nhập đề từ file: `npm run exam:import -- docs/de-mau/ten-de.json [--dry-run]`
