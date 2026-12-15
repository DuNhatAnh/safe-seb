// Admin: trang "Hoc sinh" - them / nhap danh sach / tim / phan trang / dat lai mat khau / khoa / xoa tai khoan hoc sinh
import { expect, test } from "@playwright/test";
import { verifyStudentPassword } from "../../lib/security/studentPassword.ts";
import { acceptDialogs, dbState, loginAdmin, resetDb } from "./support/helpers.ts";

test.beforeEach(async () => {
  await resetDb();
});

test("admin: thêm, nhập danh sách, tìm, đặt lại mật khẩu (modal trong trang), khoá / mở khoá, xoá", async ({ page }) => {
  acceptDialogs(page);
  await loginAdmin(page);
  await page.locator('.sidebar-item[data-page="pageStudents"]').click();
  await expect(page.locator("#studentTableBody")).toContainText("Chưa có tài khoản học sinh nào.");

  // Them 1 hoc sinh
  await page.locator("#newStudentName").fill("Nguyên Nguyền");
  await page.locator("#newStudentPassword").fill("1201");
  await page.getByRole("button", { name: "Thêm tài khoản" }).click();
  await expect(page.locator("#studentMsg")).toContainText('Đã thêm tài khoản "Nguyên Nguyền"');
  await expect(page.locator("#studentTableBody tr")).toHaveCount(1);
  // Trung ten (khong phan biet hoa / thuong) -> bao loi
  await page.locator("#newStudentName").fill("nguyên nguyền");
  await page.locator("#newStudentPassword").fill("9999");
  await page.getByRole("button", { name: "Thêm tài khoản" }).click();
  await expect(page.locator("#studentMsg")).toContainText("Đã có tài khoản");

  // Nhap danh sach: 2 moi, 1 dong loi
  await page.locator("#studentImportText").fill("anh123, 123456\nTrần Bình, 5678\nthieu_mat_khau");
  await page.getByRole("button", { name: "Nhập danh sách" }).click();
  await expect(page.locator("#studentMsg")).toContainText("Thêm mới 2, đặt lại mật khẩu 0");
  await expect(page.locator("#studentMsg")).toContainText("Dòng 3");
  await expect(page.locator("#studentTableBody tr")).toHaveCount(3);

  // Mat khau luu dang bam, khong co mat khau goc
  let rows = (await dbState()).student_accounts;
  expect(JSON.stringify(rows)).not.toContain("5678");
  const binh = rows.find(r => r.display_name === "Trần Bình")!;
  expect(verifyStudentPassword("5678", String(binh.password_hash))).toBe(true);

  // Tim
  await page.locator("#studentSearch").fill("bình");
  await expect(page.locator("#studentTableBody tr")).toHaveCount(1);
  const row = page.locator("#studentTableBody tr", { hasText: "Trần Bình" });

  // Dat lai mat khau: modal trong trang, co Huy, mat khau ngan bao loi
  await row.getByRole("button", { name: "Đặt lại mật khẩu" }).click();
  await expect(page.locator("#studentPasswordModal")).toBeVisible();
  await page.locator("#studentPasswordModal").getByRole("button", { name: "Huỷ" }).click();
  await expect(page.locator("#studentPasswordModal")).toBeHidden();
  await row.getByRole("button", { name: "Đặt lại mật khẩu" }).click();
  await page.locator("#studentNewPassword").fill("12");
  await page.getByRole("button", { name: "Lưu mật khẩu" }).click();
  await expect(page.locator("#studentPasswordError")).toContainText("Mật khẩu 4–50 ký tự");
  await page.locator("#studentNewPassword").fill("abcd");
  await page.getByRole("button", { name: "Lưu mật khẩu" }).click();
  await expect(page.locator("#studentPasswordModal")).toBeHidden();
  rows = (await dbState()).student_accounts;
  expect(verifyStudentPassword("abcd", String(rows.find(r => r.display_name === "Trần Bình")!.password_hash))).toBe(true);

  // Khoa / mo khoa
  await row.getByRole("button", { name: "Khoá", exact: true }).click();
  await expect(row).toContainText("Đã khoá");
  expect((await dbState()).student_accounts.find(r => r.display_name === "Trần Bình")!.is_locked).toBe(true);
  await row.getByRole("button", { name: "Mở khoá" }).click();
  await expect(row).toContainText("Đang dùng");

  // Xoa
  await row.getByRole("button", { name: "Xoá" }).click();
  await expect(page.locator("#studentTableBody")).toContainText("Không có tài khoản khớp.");
  expect((await dbState()).student_accounts.map(r => r.display_name).sort()).toEqual(["Nguyên Nguyền", "anh123"].sort());
});

test("admin: danh sách học sinh phân trang ở server (20 / trang)", async ({ page }) => {
  acceptDialogs(page);
  await loginAdmin(page);
  const requests: string[] = [];
  page.on("request", r => { if (r.url().endsWith("/api/admin/students")) requests.push(r.postData() || ""); });
  await page.locator('.sidebar-item[data-page="pageStudents"]').click();
  await page.locator("#studentImportText").fill(Array.from({ length: 25 }, (_, i) => `hs${String(i).padStart(2, "0")}, 1234`).join("\n"));
  await page.getByRole("button", { name: "Nhập danh sách" }).click();
  await expect(page.locator("#studentMsg")).toContainText("Thêm mới 25");
  await expect(page.locator("#studentTableBody tr")).toHaveCount(20);
  await expect(page.locator("#studentPager")).toContainText("Trang 1/2 · 25 mục");
  await page.locator("#studentPager").getByRole("button", { name: "Sau ›" }).click();
  await expect(page.locator("#studentTableBody tr")).toHaveCount(5);
  expect(requests.every(b => b.includes('"size":20'))).toBe(true);
});

test("API tài khoản học sinh cần token admin", async ({ request }) => {
  for (const route of ["admin/students", "admin/students/create", "admin/students/import", "admin/students/reset-password", "admin/students/lock", "admin/students/delete"]) {
    const res = await request.post(`/api/${route}`, { data: { name: "x", password: "1234", id: 1 } });
    expect(res.status(), route).toBe(401);
  }
});
