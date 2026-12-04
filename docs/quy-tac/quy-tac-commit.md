# Quy tắc commit

Theo chuẩn **Conventional Commits** (https://www.conventionalcommits.org/vi/v1.0.0/), viết **tiếng Anh, ngắn gọn**.
Tên nhánh và mô tả PR cũng tiếng Anh ngắn gọn. `CHANGELOG.md` vẫn viết tiếng Việt (người dùng đọc).

## Mẫu

```
<loại>(<phạm vi>): <mô tả ngắn>

<nội dung chi tiết - tuỳ chọn>

<chân trang - tuỳ chọn>
```

- **Mô tả ngắn**: tiếng Anh, ≤ 50 ký tự, động từ nguyên mẫu, viết thường, không dấu chấm cuối (vd: "fix submit button not responding").
- **Nội dung chi tiết** (tuỳ chọn): tiếng Anh, tối đa vài dòng `- ` nói *vì sao*.
- **Chân trang**: `BREAKING CHANGE: ...` khi là thay đổi lớn; `Closes #12` khi đóng issue.

## Loại commit

| Loại | Dùng khi | Ví dụ |
|---|---|---|
| `feat` | Thêm chức năng mới | `feat(exam): paginate exam list` |
| `fix` | Sửa lỗi | `fix(android): allow submit in webview` |
| `docs` | Chỉ sửa tài liệu | `docs: add android install guide` |
| `style` | Định dạng code, không đổi logic | `style: reformat admin.js` |
| `refactor` | Sắp xếp lại code, không đổi chức năng | `refactor(api): split SupabaseDatabase` |
| `perf` | Tăng tốc độ | `perf(exam): load current page only` |
| `test` | Thêm / sửa test | `test(e2e): lock exam on leave` |
| `build` | Công cụ build, thư viện | `build: bump typescript to 7.0` |
| `ci` | GitHub Actions, Vercel | `ci: add version to apk name` |
| `chore` | Việc lặt vặt khác | `chore: update .gitignore` |
| `revert` | Hoàn tác commit trước | `revert: feat(exam): paginate exam list` |
| `release` | Đưa ra phiên bản mới | `release: v1.1` |

## Phạm vi (tuỳ chọn) của dự án này

`exam` (trang học sinh) · `admin` · `api` (backend `lib/`) · `db` (migration) · `android` · `seb` · `lockdown` (khoá bài) · `e2e` / `test`

## Phiên bản: gom nhiều PR vào 1 lần phát hành

- PR có `feat` / `fix` → thêm 1 dòng (tiếng Việt, cho người dùng đọc) vào mục `## Chưa phát hành` của `CHANGELOG.md`. **Không** tăng `VERSION`.
- Chỉ phát hành (`npm run version:small` / `version:big`, commit `release: vX.Y`) khi người dùng yêu cầu, hoặc đợt đó sửa `android/`.
- Lớn hay nhỏ: có `BREAKING CHANGE` / `feat!` / đổi cách đăng nhập, cách thi → **lớn** (1.5 → 2.0); còn lại → **nhỏ** (1.0 → 1.1).

## Ví dụ đầy đủ

```
fix(android): allow submit in webview

- WebView silently returned "cancel" for confirm()
- Reinstall app required
```

```
feat(exam)!: require app or SEB for students

BREAKING CHANGE: students can no longer take exams in a normal browser.
```

## Quy trình mỗi việc (PR)

1. `git checkout main && git pull` → tạo nhánh `<loại>/<short-english-name>`.
2. Code + test, `npm run check` xanh.
3. Commit, push, mở PR (tiêu đề = mô tả commit, nội dung vài dòng tiếng Anh).
4. Chờ kiểm tra trên PR (Vercel preview, Actions) xanh → **merge** (squash) → xoá nhánh.
5. Về `main`, `git pull`, làm việc tiếp theo.

## Lưu ý

- Mỗi commit một việc; không gộp "sửa lỗi + thêm chức năng + đổi giao diện" vào một commit.
- Không commit file bí mật (`.env`, `.env.*`, khoá, mật khẩu).
- Chạy `npm run check` trước khi push.
