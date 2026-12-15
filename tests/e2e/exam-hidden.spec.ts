// Admin: menu thao tac cua de (nut ⋮) + an / hien de voi hoc sinh
import { expect, test } from "@playwright/test";
import { FULL_EXAM, FULL_EXAM_RIGHT } from "./support/fixtures.ts";
import { acceptDialogs, answerCurrent, dbState, examMenu, loginAdmin, loginStudent, resetDb, seed, submitExam } from "./support/helpers.ts";

test.beforeEach(async () => {
  await resetDb();
});

test("admin: nút ⋮ mở menu đủ thao tác; bấm ra ngoài / Esc là đóng; các mục cũ vẫn chạy", async ({ page }) => {
  acceptDialogs(page);
  const [exam] = await seed("exams", [{ ...FULL_EXAM }]);
  await loginAdmin(page);
  const row = page.locator("#examTableBody tr", { hasText: FULL_EXAM.title });
  // Chi con 1 nut trong cot thao tac
  await expect(row.locator("td").last().getByRole("button")).toHaveCount(1);

  const kebab = page.getByRole("button", { name: `Thao tác đề #${exam.id}` });
  const menu = page.locator("#examActionMenu");
  await kebab.click();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem")).toHaveText(["Mật khẩu & cài đặt", "📋 Xem lượt làm bài", "SEB · Safe Exam Browser", "✎ Sửa", "🚫 Ẩn đề", "Xoá"]);
  await page.locator("h1, h2, h3").first().click(); // bam ra ngoai
  await expect(menu).toBeHidden();
  await kebab.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  // Cham (cam ung) cung mo duoc
  await kebab.dispatchEvent("click");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");

  // Cac muc cu: mat khau, SEB, sua
  await examMenu(page, exam.id, "Mật khẩu & cài đặt");
  await expect(page.locator("#proctorCodeValue")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.reload();
  await examMenu(page, exam.id, /^SEB/);
  await expect(page.locator("#sebModal")).toBeVisible();
  await page.reload();
  await examMenu(page, exam.id, "✎ Sửa");
  await expect(page.locator("#examEditorHeading")).toHaveText(`Sửa đề thi #${exam.id}`);
});

test("ẩn đề: học sinh không thấy, ai đang làm dở vẫn làm tiếp và nộp được; hiện lại thì học sinh thấy lại", async ({ browser, page }) => {
  acceptDialogs(page);
  await seed("exams", [{ ...FULL_EXAM, title: "Đề còn hiện" }]);
  const [exam] = await seed("exams", [{ ...FULL_EXAM }]);

  // Hoc sinh A vao lam do truoc khi de bi an
  const ctxA = await browser.newContext();
  const studentA = await ctxA.newPage();
  acceptDialogs(studentA);
  await loginStudent(studentA, "hs_dang_lam");
  await studentA.locator(".card", { hasText: FULL_EXAM.title }).getByRole("button", { name: "Vào làm bài" }).click();
  await expect(studentA.locator("#viewExamPlay")).toBeVisible();
  await answerCurrent(studentA, FULL_EXAM_RIGHT[0]);

  // Admin an de
  await loginAdmin(page);
  await examMenu(page, exam.id, "🚫 Ẩn đề");
  const row = page.locator("#examTableBody tr", { hasText: FULL_EXAM.title });
  await expect(row).toContainText("Đang ẩn");
  expect((await dbState()).exams.find(e => e.id === exam.id)?.is_hidden).toBe(true);

  // Hoc sinh moi: khong thay de an, de khac van thay
  const ctxB = await browser.newContext();
  const studentB = await ctxB.newPage();
  await loginStudent(studentB, "hs_moi");
  await expect(studentB.locator(".card", { hasText: "Đề còn hiện" })).toBeVisible();
  await expect(studentB.locator(".card", { hasText: FULL_EXAM.title })).toHaveCount(0);

  // Hoc sinh A tai lai trang: van co the "Tiep tuc lam bai" (kem nhan de da dong), lam tiep va nop duoc
  await studentA.reload();
  const card = studentA.locator(".card", { hasText: FULL_EXAM.title });
  await expect(card).toContainText("Đề đã đóng");
  await card.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await expect(studentA.locator("#viewExamPlay")).toBeVisible();
  await expect(studentA.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");
  for (const [i, a] of FULL_EXAM_RIGHT.entries()) {
    await studentA.locator(".q-nav-btn").nth(i).click();
    await answerCurrent(studentA, a);
  }
  await submitExam(studentA);
  await expect(studentA.locator("#finalScore")).toHaveText("5 / 5");
  expect((await dbState()).exam_results).toHaveLength(1);

  // Hien lai: hoc sinh moi thay lai de
  await page.reload();
  await examMenu(page, exam.id, "👁 Hiện đề");
  await expect(row).not.toContainText("Đang ẩn");
  await studentB.reload();
  await expect(studentB.locator(".card", { hasText: FULL_EXAM.title })).toBeVisible();
  await ctxA.close();
  await ctxB.close();
});
