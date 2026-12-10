// Loi giao dien vat: bang admin tren dien thoai khong gay chu giua tieu de cot, cuon ngang thay vi bop cot
import { expect, test } from "@playwright/test";
import { FULL_EXAM } from "./support/fixtures.ts";
import { loginAdmin, resetDb, seed } from "./support/helpers.ts";

test.beforeEach(async () => {
  await resetDb();
});

test("admin trên điện thoại: tiêu đề cột bảng đề nằm 1 dòng, bảng cuộn ngang", async ({ browser }) => {
  await seed("exams", [{ ...FULL_EXAM, subject: "toan" }]);
  const page = await (await browser.newContext({ viewport: { width: 412, height: 900 } })).newPage();
  await loginAdmin(page);
  const table = page.locator(".wrap-table").first();
  await expect(table.locator("tbody tr")).toHaveCount(1);
  // "Thời gian" khong bi xe thanh "Thờ / i / gia / n": chieu cao tieu de = 1 dong
  const heights = await table.locator("th").evaluateAll(ths => ths.map(th => {
    const lh = parseFloat(getComputedStyle(th).lineHeight) || 20;
    return th.getBoundingClientRect().height / lh;
  }));
  for (const lines of heights) expect(lines).toBeLessThan(2.5);
  const wrap = page.locator(".table-responsive").first();
  expect(await wrap.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
});
