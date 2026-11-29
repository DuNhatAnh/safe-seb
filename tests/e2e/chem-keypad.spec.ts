// Ban phim Hoa hoc (dang dien keypad "chem") + cong thuc $\ce{...}$ trong de (mhchem chi nap khi can)
import { expect, test, type Page } from "@playwright/test";
import { loginStudent, resetDb, seed, submitExam } from "./support/helpers.ts";

const CHEM_EXAM = {
  title: "Kiểm tra 15 phút Hóa học 10",
  subject: "hoa_hoc",
  duration_minutes: 15,
  questions: [
    { part: 0, points: 1, type: "fill", keypad: "chem", question: "Muối tạo thành khi $\\ce{H2SO4}$ tác dụng với $\\ce{NaOH}$ dư là?", answers: ["Na2SO4"] },
    { part: 0, points: 1, type: "fill", keypad: "chem", question: "Hoàn thành: $\\ce{Fe + 2HCl -> ? + H2 ^}$", answers: ["FeCl2"] }
  ]
};

async function tapKeys(page: Page, keys: string[]): Promise<void> {
  const pad = page.locator("#optionsContainer .chem-keypad");
  for (const k of keys) await pad.locator(`[data-key="${k}"]`).tap();
}

test.beforeEach(async () => {
  await resetDb();
});

test("học sinh: bàn phím Hóa (chạm) nhập công thức, đổi trang, xem trước chỉ số; đề có \\ce hiện đúng; nộp được điểm", async ({ browser }) => {
  await seed("exams", [CHEM_EXAM]);
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("dialog", d => { errors.push(`hộp thoại gốc: ${d.message()}`); void d.dismiss(); });
  const mhchemRequests: string[] = [];
  page.on("request", r => { if (r.url().includes("mhchem")) mhchemRequests.push(r.url()); });

  await loginStudent(page, "hs_hoa");
  await page.locator("#subjectTabs").getByRole("tab", { name: "Hóa học" }).tap();
  await page.locator(".card", { hasText: CHEM_EXAM.title }).getByRole("button", { name: "Vào làm bài" }).tap();

  // Cong thuc trong de: mhchem da nap, KaTeX ve duoc \ce. Lenh la / loi cu phap KaTeX to do (#cc0000) ma khong
  // co class katex-error -> kiem tra ca 2 dau hieu (ma goc \ce{...} van nam trong MathML an cho trinh doc man hinh).
  const formulaOk = async () => {
    await expect(page.locator("#questionText .katex").first()).toBeVisible();
    await expect(page.locator("#questionText .katex-error")).toHaveCount(0);
    expect(await page.locator("#questionText").innerHTML()).not.toMatch(/cc0000/i);
  };
  await formulaOk();
  expect(mhchemRequests.length).toBe(1);

  const input = page.locator("#optionsContainer [data-ans=input]");
  await expect(input).toHaveAttribute("inputmode", "none"); // khong bat ban phim cua dien thoai
  const pad = page.locator("#optionsContainer .chem-keypad");
  await expect(pad.locator('[data-key="Na"]')).toBeVisible();
  await expect(pad.locator('[data-key="4"]')).toBeHidden(); // trang 2 dang an

  await tapKeys(page, ["Na", "page:symbols", "2", "page:elements", "S", "O", "page:symbols", "4"]);
  await expect(input).toHaveValue("Na2SO4");
  await expect(page.locator("#optionsContainer .chem-preview sub")).toHaveText(["2", "4"]);

  // Xoa 1 ky tu roi go lai
  await tapKeys(page, ["back"]);
  await expect(input).toHaveValue("Na2SO");
  await tapKeys(page, ["4"]);

  await page.locator("#btnNext").tap();
  await formulaOk(); // cau 2: phuong trinh co mui ten + khi bay len (^)
  await tapKeys(page, ["Fe", "Cl", "page:symbols", "2"]);
  await expect(input).toHaveValue("FeCl2");

  await submitExam(page);
  await expect(page.locator("#finalScore")).toHaveText("10");
  expect(errors).toEqual([]);
  await context.close();
});

test("đề không có công thức Hóa thì không tải mhchem (trang học sinh nhẹ)", async ({ page }) => {
  await seed("exams", [{ title: "Đề Toán", duration_minutes: 10, questions: [{ part: 0, points: 1, type: "fill", question: "$1+1=?$", answers: ["2"] }] }]);
  const mhchemRequests: string[] = [];
  page.on("request", r => { if (r.url().includes("mhchem")) mhchemRequests.push(r.url()); });
  await loginStudent(page, "hs_toan");
  await page.locator(".card", { hasText: "Đề Toán" }).getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#optionsContainer .num-keypad")).toBeVisible();
  expect(mhchemRequests).toEqual([]);
});
