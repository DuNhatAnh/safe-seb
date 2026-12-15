// Dang nhap hoc sinh bang ten + mat khau (tai khoan admin cap): dung -> vao trang de, sai -> bao loi trong trang
import { expect, test } from "@playwright/test";
import { hashStudentPassword } from "../../lib/security/studentPassword.ts";
import { loginAdmin, resetDb, seedStudent, updateRow, dbState } from "./support/helpers.ts";

test.beforeEach(async () => {
  await resetDb();
  await seedStudent("Nguyên Nguyền", hashStudentPassword("1201"));
});

test("học sinh: đúng tên + mật khẩu (không phân biệt hoa / thường) → vào trang đề với tên hiển thị; có vé đăng nhập", async ({ page }) => {
  page.on("dialog", d => { throw new Error(`Không được dùng hộp thoại gốc: ${d.message()}`); });
  await page.goto("/index.html");
  await expect(page.locator("#password")).toBeVisible(); // o mat khau luon hien
  await page.locator("#username").fill("  nguyên   NGUYỀN ");
  await page.locator("#password").fill("1201");
  await page.locator("#submitBtn").click();
  await expect(page).toHaveURL(/exam\.html\?user=Nguy%C3%AAn%20Nguy%E1%BB%81n/);
  await expect(page.locator("#studentBadge")).toHaveText("Nguyên Nguyền");
  expect(await page.evaluate(() => sessionStorage.getItem("safe_exam_student_token"))).toMatch(/^[\w-]+\.[\w-]+$/);
});

test("học sinh: sai mật khẩu / không có tài khoản / bỏ trống → báo lỗi trong trang, ở lại trang đăng nhập", async ({ page }) => {
  page.on("dialog", d => { throw new Error(`Không được dùng hộp thoại gốc: ${d.message()}`); });
  await page.goto("/index.html");
  const err = page.locator("#loginErrorBox");
  await page.locator("#username").fill("Nguyên Nguyền");
  await page.locator("#submitBtn").click();
  await expect(err).toHaveText("Nhập mật khẩu.");

  await page.locator("#password").fill("0000");
  await page.locator("#submitBtn").click();
  await expect(err).toContainText("Sai tên tài khoản hoặc mật khẩu");
  await expect(page.locator("#password")).toHaveValue("");
  await expect(page).toHaveURL(/index\.html/);

  await page.locator("#username").fill("chua_co_tai_khoan");
  await page.locator("#password").fill("1201");
  await page.locator("#submitBtn").click();
  await expect(err).toContainText("Sai tên tài khoản hoặc mật khẩu");
  await expect(page.locator("#submitBtn")).toBeEnabled();
});

test("học sinh: tài khoản bị khoá không đăng nhập được", async ({ page }) => {
  const acc = (await dbState()).student_accounts[0];
  await updateRow("student_accounts", acc.id, { is_locked: true });
  await page.goto("/index.html");
  await page.locator("#username").fill("Nguyên Nguyền");
  await page.locator("#password").fill("1201");
  await page.locator("#submitBtn").click();
  await expect(page.locator("#loginErrorBox")).toContainText("Tài khoản đang bị khoá");
});

test("vé học sinh không dùng được cho API quản trị; về trang đăng nhập là xoá vé", async ({ page, request }) => {
  const res = await request.post("/api/student-login", { data: { student: "Nguyên Nguyền", password: "1201" } });
  expect(res.status()).toBe(200);
  const { token, student } = await res.json();
  expect(student).toBe("Nguyên Nguyền");
  const admin = await request.post("/api/admin/rest", { headers: { Authorization: `Bearer ${token}` }, data: { method: "GET", path: "exams" } });
  expect(admin.status()).toBe(401);

  await page.goto("/index.html");
  await page.evaluate(() => sessionStorage.setItem("safe_exam_student_token", "x.y"));
  await page.reload();
  expect(await page.evaluate(() => sessionStorage.getItem("safe_exam_student_token"))).toBeNull();
});

test("admin vẫn đăng nhập bằng admin + mật khẩu quản trị", async ({ page }) => {
  await loginAdmin(page);
  await expect(page).toHaveURL(/admin\.html/);
});
