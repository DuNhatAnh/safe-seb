// Admin: modal chi tiet bai lam — cot nhat ky thao tac (ben phai) du lon, keo doi do rong 2 cot (chuot / phim), nho do rong
import { expect, test, type Page } from "@playwright/test";
import { acceptDialogs, loginAdmin, resetDb, seed } from "./support/helpers.ts";

test.beforeEach(async () => {
  await resetDb();
});

const widths = (page: Page) => page.evaluate(() => {
  const cols = document.querySelectorAll("#detailModal .detail-col");
  return [cols[0].getBoundingClientRect().width, cols[1].getBoundingClientRect().width];
});

async function openDetail(page: Page): Promise<void> {
  await page.locator('.sidebar-item[data-page="pageResults"]').click();
  await page.locator("#resultsTableBody").getByRole("button", { name: "Xem" }).click();
  await expect(page.locator("#detailModal")).toBeVisible();
}

test("admin: nhật ký thao tác chiếm phần lớn chiều cao; kéo thanh giữa đổi độ rộng, nhớ sau khi tải lại", async ({ page }) => {
  acceptDialogs(page);
  await page.setViewportSize({ width: 1400, height: 900 });
  const [exam] = await seed("exams", [{ title: "Đề log dài", duration_minutes: 10, questions: [] }]);
  const t0 = Date.parse("2026-12-15T01:00:00Z");
  const logs = Array.from({ length: 80 }, (_, i) => ({ type: "CHON_DAP_AN", detail: `Câu ${i + 1}: chọn A`, timestamp: new Date(t0 + i * 5000).toISOString() }));
  await seed("exam_results", [{ exam_id: exam.id, student_name: "hs_log_dai", score: 5, answers: [], action_logs: logs, submitted_at: new Date().toISOString() }]);
  await loginAdmin(page);
  await openDetail(page);

  // Cot phai (nhat ky) rong hon cot trai; danh sach log cao >= 45% man hinh va cuon duoc
  const [left, right] = await widths(page);
  expect(right).toBeGreaterThan(left);
  const list = page.locator("#modalLogsList");
  const box = await list.boundingBox();
  expect(box!.height).toBeGreaterThan(900 * 0.4);
  expect(await list.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);

  // Phong to nhat ky: an cot trai + phan thoi gian, log chiem gan het modal; bam lai thi ve 2 cot
  await page.getByRole("button", { name: "⤢ Phóng to nhật ký" }).click();
  await expect(page.locator("#modalAnswersList")).toBeHidden();
  await expect(page.locator("#modalTimeSection")).toBeHidden();
  expect((await list.boundingBox())!.height).toBeGreaterThan(900 * 0.65);
  expect((await list.boundingBox())!.width).toBeGreaterThan(1200);
  await page.getByRole("button", { name: "⤡ Thu nhỏ" }).click();
  await expect(page.locator("#modalAnswersList")).toBeVisible();

  // Keo thanh giua sang trai -> cot phai rong them
  const bar = page.locator("#detailResizer");
  const b = (await bar.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x - 250, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up();
  const [, rightAfter] = await widths(page);
  expect(rightAfter).toBeGreaterThan(right + 150);

  // Phim mui ten cung doi duoc; gioi han 20%–75%
  await bar.focus();
  for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowLeft");
  await expect(bar).toHaveAttribute("aria-valuenow", "20");

  // Tai lai trang: van giu do rong da keo
  await page.reload();
  await openDetail(page);
  await expect(bar).toHaveAttribute("aria-valuenow", "20");
  const [l2, r2] = await widths(page);
  expect(r2).toBeGreaterThan(l2 * 3);
  // Dang phong to roi mo bai khac -> ve lai 2 cot
  await page.getByRole("button", { name: "⤢ Phóng to nhật ký" }).click();
  await page.locator("#detailModal").getByRole("button", { name: "Đóng" }).click();
  await page.locator("#resultsTableBody").getByRole("button", { name: "Xem" }).click();
  await expect(page.locator("#modalAnswersList")).toBeVisible();
});

test("admin trên điện thoại: 2 cột xếp dọc, không có thanh kéo", async ({ page }) => {
  acceptDialogs(page);
  await page.setViewportSize({ width: 390, height: 800 });
  const [exam] = await seed("exams", [{ title: "Đề log mobile", duration_minutes: 10, questions: [] }]);
  await seed("exam_results", [{ exam_id: exam.id, student_name: "hs_log_mobile", score: 5, answers: [], action_logs: [{ type: "CHON_DAP_AN", detail: "Câu 1: chọn A", timestamp: new Date().toISOString() }], submitted_at: new Date().toISOString() }]);
  await loginAdmin(page);
  await openDetail(page);
  await expect(page.locator("#detailResizer")).toBeHidden();
  await expect(page.locator("#modalLogsList")).toContainText("Câu 1: chọn A");
});
