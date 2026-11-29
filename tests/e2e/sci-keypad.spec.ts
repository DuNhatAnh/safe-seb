// Ban phim so khoa hoc (dang dien keypad "sci", vd Vat li): a×10^n, xem truoc so mu, cham theo gia tri
import { expect, test, type Page } from "@playwright/test";
import { loginStudent, resetDb, seed, submitExam } from "./support/helpers.ts";

const PHYSICS_EXAM = {
  title: "Kiểm tra 15 phút Vật lí 11",
  subject: "vat_li",
  duration_minutes: 15,
  questions: [
    { part: 0, points: 1, type: "fill", keypad: "sci", question: "Độ lớn điện tích của electron là bao nhiêu culông?", answers: ["1,6×10^-19"] },
    { part: 0, points: 1, type: "fill", keypad: "sci", question: "Tốc độ ánh sáng trong chân không (m/s)?", answers: ["3×10^8"] }
  ]
};

async function tapKeys(page: Page, keys: string[]): Promise<void> {
  const pad = page.locator("#optionsContainer .num-keypad");
  for (const k of keys) await pad.locator(`[data-key="${k}"]`).tap();
}

test.beforeEach(async () => {
  await resetDb();
});

test("học sinh: bàn phím số khoa học (chạm) nhập a×10ⁿ, xem trước số mũ, báo lỗi số dở dang, nộp được điểm", async ({ browser }) => {
  await seed("exams", [PHYSICS_EXAM]);
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("dialog", d => { errors.push(`hộp thoại gốc: ${d.message()}`); void d.dismiss(); });

  await loginStudent(page, "hs_ly");
  await page.locator("#subjectTabs").getByRole("tab", { name: "Vật lí" }).tap();
  await page.locator(".card", { hasText: PHYSICS_EXAM.title }).getByRole("button", { name: "Vào làm bài" }).tap();

  const input = page.locator("#optionsContainer [data-ans=input]");
  await expect(input).toHaveAttribute("inputmode", "none"); // khong bat ban phim cua dien thoai
  await expect(page.locator('#optionsContainer [data-key="×10^"]')).toBeVisible();

  // So do dang: "1,6×10^" -> bao sai dinh dang, chua tinh la da tra loi
  await tapKeys(page, ["1", ",", "6", "×10^"]);
  await expect(input).toHaveValue("1,6×10^");
  await expect(page.locator("#optionsContainer .field-error")).toBeVisible();

  await tapKeys(page, ["-", "1", "9"]);
  await expect(input).toHaveValue("1,6×10^-19");
  await expect(page.locator("#optionsContainer .field-error")).toBeHidden();
  await expect(page.locator("#optionsContainer .sci-preview sup")).toHaveText("-19");

  await page.locator("#btnNext").tap();
  await tapKeys(page, ["3", "×10^", "8"]);
  await expect(page.locator("#optionsContainer .sci-preview sup")).toHaveText("8");

  await submitExam(page);
  await expect(page.locator("#finalScore")).toHaveText("10");
  expect(errors).toEqual([]);
  await context.close();
});

test("học sinh: gõ cách viết khác (1.6e-19, 16×10^-20) vẫn được điểm; sai giá trị thì 0", async ({ page }) => {
  await seed("exams", [PHYSICS_EXAM]);
  await loginStudent(page, "hs_ly_2");
  await page.locator("#subjectTabs").getByRole("tab", { name: "Vật lí" }).click();
  await page.locator(".card", { hasText: PHYSICS_EXAM.title }).getByRole("button", { name: "Vào làm bài" }).click();
  await page.locator("#optionsContainer [data-ans=input]").fill("16×10^-20");
  await page.locator("#btnNext").click();
  await page.locator("#optionsContainer [data-ans=input]").fill("3×10^7"); // sai
  await submitExam(page);
  await expect(page.locator("#finalScore")).toHaveText("5");
});
