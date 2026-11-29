// Tab mon hoc (Toan / Vat li / Hoa hoc): hoc sinh xem de theo mon (loc + phan trang o server), admin chon mon cho de
import { expect, test } from "@playwright/test";
import { acceptDialogs, dbState, importJson, loginAdmin, loginStudent, resetDb, seed, examMenu } from "./support/helpers.ts";

test.beforeEach(async () => {
  await resetDb();
});

test("học sinh: tab Toán / Vật lí / Hóa học chỉ hiện đề của môn đó, phân trang + tìm trong tab, nhớ tab khi tải lại", async ({ page }) => {
  await seed("exams", [
    { title: "Toán cũ (không ghi môn)", duration_minutes: 45, questions: [] }, // de cu -> mac dinh Toan
    { title: "Lý 10", subject: "vat_li", duration_minutes: 45, questions: [] },
    { title: "Lý 11", subject: "vat_li", duration_minutes: 45, questions: [] },
    { title: "Lý 12", subject: "vat_li", duration_minutes: 45, questions: [] },
    { title: "Lý 12 nâng cao", subject: "vat_li", duration_minutes: 45, questions: [] }
  ]);
  const requests: string[] = [];
  page.on("request", r => { if (r.url().includes("/api/exams")) requests.push(r.url()); });
  const pageErrors: string[] = [];
  page.on("pageerror", e => pageErrors.push(e.message));
  page.on("dialog", d => { pageErrors.push(`hộp thoại gốc: ${d.message()}`); void d.dismiss(); });

  await loginStudent(page, "hs_tab_mon");
  const titles = page.locator(".exam-card-title");
  const tab = (name: string) => page.locator("#subjectTabs").getByRole("tab", { name });
  await expect(tab("Toán")).toHaveAttribute("aria-selected", "true");
  await expect(titles).toHaveText(["Toán cũ (không ghi môn)"]);

  await tab("Vật lí").click();
  await expect(tab("Vật lí")).toHaveAttribute("aria-selected", "true");
  await expect(titles).toHaveText(["Lý 12 nâng cao", "Lý 12", "Lý 11"]);
  await expect(page.locator("#examPager")).toContainText("Trang 1/2 · 4 mục");
  expect(requests.at(-1)).toMatch(/subject=vat_li/);
  expect(requests.at(-1)).toMatch(/size=3/);

  await page.locator("#examSearch").fill("12");
  await expect(titles).toHaveText(["Lý 12 nâng cao", "Lý 12"]);

  // Tai lai trang: van o tab Vat li
  await page.locator("#examSearch").fill("");
  await page.reload();
  await expect(tab("Vật lí")).toHaveAttribute("aria-selected", "true");
  await expect(titles).toHaveText(["Lý 12 nâng cao", "Lý 12", "Lý 11"]);

  await tab("Hóa học").click();
  await expect(page.locator("#examListContainer")).toContainText("Hiện chưa có đề Hóa học nào.");
  expect(pageErrors).toEqual([]);
});

test("học sinh: tab bấm được bằng chạm (điện thoại)", async ({ browser }) => {
  await seed("exams", [{ title: "Hóa 11", subject: "hoa_hoc", duration_minutes: 45, questions: [] }]);
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
  const page = await context.newPage();
  await loginStudent(page, "hs_cham_tab");
  await page.locator("#subjectTabs").getByRole("tab", { name: "Hóa học" }).tap();
  await expect(page.locator(".exam-card-title")).toHaveText(["Hóa 11"]);
  await context.close();
});

test("admin: JSON có subject / tiêu đề có tên môn → tự chọn môn, lưu vào đề; danh sách có cột Môn và lọc theo môn; sửa đề đổi môn", async ({ page }) => {
  const dialogs = acceptDialogs(page);
  await seed("exams", [{ title: "Đề Toán có sẵn", duration_minutes: 45, questions: [] }]);
  await loginAdmin(page);
  const single = { question: "Chọn", options: [{ text: "a", is_correct: true }, { text: "b", is_correct: false }] };

  // Doan theo tieu de
  await importJson(page, { title: "Kiểm tra giữa kì I - Vật lí 11", duration_minutes: 45, parts: [{ type: "single", questions: [single] }] });
  await expect(page.locator("#examSubject")).toHaveValue("vat_li");
  await expect(page.locator("#uploadStatus")).toContainText("Môn: Vật lí");
  await page.locator("#btnSaveExam").click();
  await expect.poll(() => dialogs.join(" ")).toContain("Đã xuất bản đề thi");

  // "subject" trong JSON
  await importJson(page, { title: "Đề 15 phút", subject: "hoa_hoc", duration_minutes: 15, parts: [{ type: "single", questions: [single] }] });
  await expect(page.locator("#examSubject")).toHaveValue("hoa_hoc");
  await page.locator("#btnSaveExam").click();
  await expect.poll(() => dialogs.filter(d => d.includes("Đã xuất bản")).length).toBe(2);

  const { exams } = await dbState();
  const subjectOf = (title: string) => exams.find(e => e.title === title)?.subject;
  expect([subjectOf("Kiểm tra giữa kì I - Vật lí 11"), subjectOf("Đề 15 phút"), subjectOf("Đề Toán có sẵn")]).toEqual(["vat_li", "hoa_hoc", "toan"]);

  // Cot Mon + loc theo mon (o server)
  await expect(page.locator("#examTableBody tr", { hasText: "Đề 15 phút" })).toContainText("Hóa học");
  await page.locator("#adminExamSubject").selectOption("vat_li");
  await expect(page.locator("#examTableBody tr")).toHaveCount(1);
  await expect(page.locator("#examTableBody")).toContainText("Kiểm tra giữa kì I - Vật lí 11");

  // Sua de: doi mon Vat li -> Toan
  const id = exams.find(e => e.title === "Kiểm tra giữa kì I - Vật lí 11")!.id as number;
  await examMenu(page, id, "✎ Sửa");
  await expect(page.locator("#examSubject")).toHaveValue("vat_li");
  await page.locator("#examSubject").selectOption("toan");
  await page.locator("#btnSaveExam").click();
  await expect.poll(() => dialogs.join(" ")).toContain(`Đã lưu thay đổi đề thi #${id}`);
  expect((await dbState()).exams.find(e => e.id === id)?.subject).toBe("toan");
});
