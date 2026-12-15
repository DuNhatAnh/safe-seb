// Web thuong chi cho tai khoan duoc phep (WEB_STUDENT_ACCOUNTS, mac dinh anh123); hoc sinh phai dung app / SEB.
// Server e2e mo cho moi tai khoan ("*") -> gia lap cau tra loi chan cua server bang page.route.
// Luat chan o server: unit test "đăng nhập học sinh: web thường chỉ cho anh123".
import { expect, test } from "@playwright/test";
import { loginStudent, resetDb } from "./support/helpers.ts";

const BLOCK_MSG = "Trên trình duyệt web chỉ tài khoản quản trị được đăng nhập.";

test.beforeEach(async () => { await resetDb(); });

test("web: tài khoản không được phép bị chặn ngay ở trang đăng nhập, không có hộp thoại gốc", async ({ page }) => {
  page.on("dialog", d => { throw new Error(`Không được dùng hộp thoại gốc: ${d.message()}`); });
  await page.route("**/api/student-login", route => route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: BLOCK_MSG, needsApp: true }) }));
  await page.goto("/index.html");
  await page.locator("#username").fill("hocsinh1");
  await page.locator("#password").fill("1234");
  await page.locator("#submitBtn").click();
  await expect(page.locator("#loginErrorBox")).toContainText(BLOCK_MSG);
  await expect(page).toHaveURL(/index\.html/);
  await expect(page.locator("#submitBtn")).toBeEnabled();
});

test("server báo 'app' nhưng không có KioskBridge (trình duyệt trong Zalo / Facebook) → chặn", async ({ page }) => {
  await page.route("**/api/student-login", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ via: "app" }) }));
  await page.goto("/index.html");
  await page.locator("#username").fill("hocsinh1");
  await page.locator("#password").fill("1234");
  await page.locator("#submitBtn").click();
  await expect(page.locator("#loginErrorBox")).toContainText("app OWL SEB");
  await expect(page).toHaveURL(/index\.html/);
});

test("được phép (anh123 trên web) → vào trang đề như cũ", async ({ page }) => {
  await loginStudent(page, "anh123");
  await expect(page.locator("#examListContainer")).toBeVisible();
});

test("mở thẳng exam.html?user=... khi bị chặn → báo cần app, có nút về trang đăng nhập", async ({ page }) => {
  await page.route("**/api/exams?**", route => route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: BLOCK_MSG, needsApp: true }) }));
  await page.goto("/exam.html?user=hocsinh1");
  const welcome = page.locator("#btnCloseWelcome");
  if (await welcome.isVisible()) await welcome.click();
  await expect(page.locator("#needsAppBox")).toContainText(BLOCK_MSG);
  await page.locator("#needsAppBox a", { hasText: "Về trang đăng nhập" }).click();
  await expect(page).toHaveURL(/index\.html/);
});
