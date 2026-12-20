// Tu luan: dien ket qua cuoi (bat buoc) -> canh bao do chua thoi gian chup anh -> nop xong chup toi da 3 anh
// -> "Hoan thanh tu luan" -> admin thay ket qua cuoi + anh. Han nop anh = luc nop + 10 phut.
import { expect, test, type Page } from "@playwright/test";
import { FULL_EXAM, FULL_EXAM_RIGHT } from "./support/fixtures.ts";
import { answerCurrent, dbState, loginAdmin, loginStudent, resetDb, seed, studentHeaders } from "./support/helpers.ts";
import { APP_URL } from "./support/env.ts";

// Anh PNG 1x1 hop le (trinh duyet doc duoc -> nen lai thanh JPEG truoc khi gui)
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const photo = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

let examId: unknown;

test.beforeEach(async () => {
  await resetDb();
  [{ id: examId }] = await seed("exams", [FULL_EXAM]);
});

// Hop thoai goc (alert / confirm) bi cam o trang hoc sinh (luat R2)
function failOnNativeDialog(page: Page): void {
  page.on("dialog", d => { throw new Error(`Không được dùng hộp thoại gốc: ${d.message()}`); });
}

async function answerAllAndSubmit(page: Page): Promise<void> {
  for (const [i, a] of FULL_EXAM_RIGHT.entries()) {
    await page.locator(".q-nav-btn").nth(i).click();
    await answerCurrent(page, a);
  }
  await page.locator("#btnSubmit").click();
  await expect(page.locator("#submitEssayWarn")).toBeVisible();
  await expect(page.locator("#submitEssayWarn")).toContainText("PHẢI chụp ảnh");
  await page.locator("#btnSubmitConfirm").click();
  await expect(page.locator("#viewLockScreen")).toBeVisible();
}

test("đề có tự luận: cảnh báo đỏ lúc vào đề, bắt buộc điền kết quả cuối, nộp xong phải chụp ảnh (tối đa 3) rồi Hoàn thành", async ({ page }) => {
  failOnNativeDialog(page);
  await loginStudent(page, "hs_tu_luan");
  await page.removeLocatorHandler(page.locator("#essayStartModal")); // test nay tu bam canh bao
  await page.getByRole("button", { name: "Vào làm bài" }).click();

  // Canh bao do luc vao de + dai do nhac suot bai
  const warn = page.locator("#essayStartModal");
  await expect(warn).toBeVisible();
  await expect(warn).toContainText("chừa thời gian chụp ảnh");
  await expect(warn).toContainText("chỉ có 10 phút");
  await page.locator("#btnEssayStartOk").click();
  await expect(warn).toBeHidden();
  await expect(page.locator("#essayBanner")).toBeVisible();
  await expect(page.locator("#essayBanner")).toContainText("10 phút để chụp và nộp ảnh");

  // Cau tu luan: o ket qua cuoi; chua dien thi chua nop duoc
  for (const [i, a] of FULL_EXAM_RIGHT.slice(0, 5).entries()) {
    await page.locator(".q-nav-btn").nth(i).click();
    await answerCurrent(page, a);
  }
  await expect(page.locator("#btnSubmit")).toBeDisabled();
  await page.locator(".q-nav-btn").nth(5).click();
  await expect(page.locator("#optionsContainer .essay-note")).toContainText("phải chụp ảnh bài làm");
  await expect(page.locator("#optionsContainer [data-ans=input]")).toHaveAttribute("placeholder", "Nhập kết quả cuối...");
  await answerAllAndSubmit(page);

  // Trang tong ket: hop do + dem nguoc + nut nop anh
  const box = page.locator("#essayResultBox");
  await expect(box).toBeVisible();
  await expect(box).toContainText("CHƯA XONG");
  await expect(page.locator("#essayResultCountdown")).toContainText("để nộp ảnh");
  await expect(page.locator("#essayResultCountdown")).toContainText(/Còn (09|10):\d\d để nộp ảnh/); // nop xong con 10 phut
  await expect(page.locator("#resultSavedNote")).toBeHidden();

  // Nop 3 anh (chon 4 -> chi lay 3), xoa 1, chup lai, hoan thanh
  await page.locator("#btnEssayAfterSubmit").click();
  const modal = page.locator("#essayModal");
  await expect(modal).toBeVisible();
  await expect(page.locator("#btnEssayComplete")).toBeDisabled();
  await expect(page.locator("#essayFileInput")).toBeEnabled(); // tai xong trang thai moi chon anh duoc
  await page.locator("#essayFileInput").setInputFiles([photo("1.png"), photo("2.png"), photo("3.png"), photo("4.png")]);
  await expect(modal.locator(".essay-photo img")).toHaveCount(3);
  await expect(page.locator("#essayModalError")).toContainText("Chỉ nộp thêm được 3 ảnh");
  await expect(page.locator("#essayFileInput")).toBeDisabled();
  // Anh hien duoc (link ky san tu Storage)
  await expect.poll(() => modal.locator(".essay-photo img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  await modal.getByRole("button", { name: "Xoá ảnh 1" }).click();
  await expect(modal.locator(".essay-photo img")).toHaveCount(2);
  await expect(page.locator("#essayFileInput")).toBeEnabled();

  let state = await dbState();
  expect(state.essay_photos).toHaveLength(2);
  expect(state.__storage).toHaveLength(2);
  expect(state.__storage.every(f => f.startsWith("essay-photos/") && f.endsWith(".jpg"))).toBe(true);

  await page.locator("#btnEssayComplete").click();
  await expect(page.locator("#essayModalState")).toContainText("Đã hoàn thành tự luận");
  await expect(page.locator("#essayModalActions")).toBeHidden();
  await expect(modal.getByRole("button", { name: /Xoá ảnh/ })).toHaveCount(0);
  await page.locator("#btnEssayClose").click();
  await expect(box).toContainText("Đã hoàn thành tự luận");

  state = await dbState();
  const result = state.exam_results[0];
  expect(result.essay_completed_at).toBeTruthy();
  // Ket qua cuoi luu trong bai lam, cho giao vien cham
  expect((result.answers as { type: string; answer: unknown; pending: boolean }[]).find(e => e.type === "essay_manual"))
    .toMatchObject({ answer: "Phản chứng", pending: true });

  // Ve danh sach: the de bao da nop anh
  await page.getByRole("button", { name: "🏠 Về trang chủ" }).click();
  await expect(page.locator(".exam-card")).toContainText("Đã nộp ảnh tự luận");
});

test("ngoài bài thi: thẻ đề / lịch sử báo chưa nộp ảnh và mở được màn nộp ảnh; quá hạn thì khoá", async ({ page, request }) => {
  failOnNativeDialog(page);
  const essayAnswers = [{ question_index: 6, part: 4, type: "essay_manual", answer: "x", max: 1, points: null, pending: true }];
  const now = Date.now();
  // Bai cu: nop 2 gio truoc, de 30 phut -> da het han nop anh
  await seed("exam_results", [{
    exam_id: examId, student_name: "hs_ngoai", score: 8, total_questions: 6, duration_minutes: 30,
    answers: essayAnswers, submitted_at: new Date(now - 2 * 3600 * 1000).toISOString(), essay_completed_at: null
  }]);
  await loginStudent(page, "hs_ngoai");
  const card = page.locator(".exam-card", { hasText: FULL_EXAM.title });
  await expect(card).toContainText("Hết hạn nộp ảnh tự luận");
  await expect(card.getByRole("button", { name: "📷 Nộp ảnh" })).toHaveCount(0);

  // Server cung chan (khong chi an nut)
  const [old] = (await dbState()).exam_results;
  const res = await request.post(`${APP_URL}/api/essay-photos/upload`, {
    headers: await studentHeaders(page),
    data: { result_id: old.id, student: "hs_ngoai", image: `data:image/png;base64,${PNG.toString("base64")}` }
  });
  expect(res.status()).toBe(403);

  // Bai moi nop 5 phut truoc, lam 10 / 30 phut -> con han (20 + 5 phut)
  await seed("exam_results", [{
    exam_id: examId, student_name: "hs_ngoai", score: 8, total_questions: 6, duration_minutes: 10,
    answers: essayAnswers, submitted_at: new Date(now - 5 * 60 * 1000).toISOString(), essay_completed_at: null
  }]);
  await page.getByRole("button", { name: "Tải lại" }).click();
  await expect(card).toContainText("Chưa nộp ảnh tự luận");
  await card.getByRole("button", { name: "📷 Nộp ảnh" }).click();
  await expect(page.locator("#essayModal")).toBeVisible();
  await expect(page.locator("#essayModalCountdown")).toContainText("để nộp ảnh");
  await expect(page.locator("#essayFileInput")).toBeEnabled();
  await page.locator("#essayFileInput").setInputFiles([photo("a.png")]);
  await expect(page.locator("#essayModal .essay-photo img")).toHaveCount(1);
  await page.locator("#btnEssayClose").click();

  // Lich su: cot anh tu luan, bai cu het han / bai moi chua hoan thanh
  await card.getByRole("button", { name: "Lịch sử" }).click();
  const history = page.locator("#historyModal");
  await expect(history.locator("th", { hasText: "Ảnh tự luận" })).toBeVisible();
  await expect(history).toContainText("Chưa nộp ảnh tự luận");
  await expect(history).toContainText("Hết hạn nộp ảnh tự luận");
});

test("admin: ô chấm tự luận hiện kết quả cuối + ảnh học sinh nộp", async ({ page, browser }) => {
  await loginStudent(page, "hs_admin_xem");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await answerAllAndSubmit(page);
  await page.locator("#btnEssayAfterSubmit").click();
  await expect(page.locator("#essayFileInput")).toBeEnabled();
  await page.locator("#essayFileInput").setInputFiles([photo("1.png"), photo("2.png")]);
  await expect(page.locator("#essayModal .essay-photo img")).toHaveCount(2);
  await page.locator("#btnEssayComplete").click();
  await expect(page.locator("#essayModalState")).toContainText("Đã hoàn thành tự luận");

  const admin = await (await browser.newContext()).newPage();
  admin.on("dialog", d => d.accept());
  await loginAdmin(admin);
  await admin.locator('.sidebar-item[data-page="pageResults"]').click();
  await admin.locator("#resultsTableBody tr", { hasText: "hs_admin_xem" }).getByRole("button", { name: /Chấm bài|Xem/ }).click();
  await expect(admin.locator("#modalAnswersList [data-final-answer]")).toContainText("Kết quả cuối");
  await expect(admin.locator("#modalAnswersList [data-final-answer]")).toContainText("Phản chứng");
  const photos = admin.locator("#modalEssayPhotos");
  await expect(photos).toContainText("Ảnh bài tự luận (2/3)");
  await expect(photos).toContainText("Đã hoàn thành tự luận");
  await expect(photos.locator("img")).toHaveCount(2);
  await expect.poll(() => photos.locator("img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("còn 10 phút: nhắc lại phải chừa thời gian chụp ảnh (1 lần), dải đỏ nhấp nháy", async ({ page }) => {
  await page.clock.install();
  await loginStudent(page, "hs_nhac_10p");
  await page.removeLocatorHandler(page.locator("#essayStartModal"));
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await page.locator("#btnEssayStartOk").click();
  // De 30 phut: tua toi luc con 9 phut 59 giay
  await page.clock.fastForward("20:01");
  const warn = page.locator("#essayStartModal");
  await expect(warn).toBeVisible();
  await expect(warn.locator("#essayStartTitle")).toHaveText("⏰ Còn 10 phút!");
  await expect(page.locator("#essayBanner")).toHaveClass(/urgent/);
  await page.locator("#btnEssayStartOk").click();
  await page.clock.fastForward("01:00");
  await expect(warn).toBeHidden(); // khong nhac lai
});

test("điện thoại: chạm chỗ bất kỳ là ẩn cảnh báo / trang tổng kết / khung chụp ảnh, vẫn nộp ảnh lại được từ thẻ đề", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })).newPage();
  failOnNativeDialog(page);
  await loginStudent(page, "hs_cham_an");
  await page.removeLocatorHandler(page.locator("#essayStartModal"));
  await page.getByRole("button", { name: "Vào làm bài" }).click();

  // Canh bao luc vao de: cham vao chu cung dong, van dang trong bai thi
  const warn = page.locator("#essayStartModal");
  await expect(warn).toBeVisible();
  await page.waitForTimeout(700); // 0,6 giay dau bo qua cham (bam dup)
  await page.locator("#essayStartText").tap();
  await expect(warn).toBeHidden();
  await expect(page.locator("#viewExamPlay")).toBeVisible();

  await answerAllAndSubmit(page);
  const result = page.locator("#viewLockScreen");
  // Cham ngay khi vua hien (bam dup nut Nop bai): khong duoc tat mat thong bao
  await page.evaluate(() => {
    (window as unknown as { showEssayResultBox(r: null): void }).showEssayResultBox(null);
    document.getElementById("resultTable")!.click();
  });
  await expect(result).toBeVisible();

  // Cham vao noi dung trang tong ket -> ve trang chu, the de van nhac nop anh
  await page.waitForTimeout(700);
  await page.locator("#resultTable").tap();
  await expect(result).toBeHidden();
  const card = page.locator(".exam-card", { hasText: FULL_EXAM.title });
  await expect(card).toContainText("Chưa nộp ảnh tự luận");

  // Khung chup anh: cham ben trong khong dong, cham vung toi ben ngoai thi dong
  await card.getByRole("button", { name: "📷 Nộp ảnh" }).tap();
  const modal = page.locator("#essayModal");
  await expect(page.locator("#essayFileInput")).toBeEnabled();
  await page.waitForTimeout(700);
  await page.locator("#essayPhotoGrid").tap();
  await expect(modal).toBeVisible();
  await page.touchscreen.tap(180, 8);
  await expect(modal).toBeHidden();
  await expect(card.getByRole("button", { name: "📷 Nộp ảnh" })).toBeVisible();
});

test("mở khung chụp ảnh từ trang tổng kết: chạm ra ngoài là ẩn hết, về trang chủ", async ({ page }) => {
  failOnNativeDialog(page);
  await loginStudent(page, "hs_an_het");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await answerAllAndSubmit(page);
  await page.locator("#btnEssayAfterSubmit").click();
  await expect(page.locator("#essayFileInput")).toBeEnabled();
  await page.waitForTimeout(700);
  await page.mouse.click(8, 8);
  await expect(page.locator("#essayModal")).toBeHidden();
  await expect(page.locator("#viewLockScreen")).toBeHidden();
  await expect(page.locator(".exam-card")).toContainText("Chưa nộp ảnh tự luận");
});

test("trong Safe Exam Browser: chạm trang tổng kết không làm mất nút Thoát SEB", async ({ page }) => {
  await page.route("**/api/submit", async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), seb_quit_url: `${APP_URL}/seb-quit.html` } });
  });
  await loginStudent(page, "hs_seb_cham");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await answerAllAndSubmit(page);
  await expect(page.locator("#resultTapHint")).toBeHidden();
  await page.waitForTimeout(700);
  await page.locator("#resultTable").click();
  await expect(page.locator("#btnSebQuit")).toBeVisible();
  // Khung chup anh: cham ngoai chi dong khung, van con trang tong ket
  await page.locator("#btnEssayAfterSubmit").click();
  await expect(page.locator("#essayFileInput")).toBeEnabled();
  await page.waitForTimeout(700);
  await page.mouse.click(8, 8);
  await expect(page.locator("#essayModal")).toBeHidden();
  await expect(page.locator("#btnSebQuit")).toBeVisible();
});
