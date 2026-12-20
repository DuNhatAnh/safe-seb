// Nhat ky QUAY_LAI + do thoi gian roi bai (lockdown.js, exam.js, log-summary.js, admin.js)
import { expect, test, type Browser, type Page } from "@playwright/test";
import { FULL_EXAM } from "./support/fixtures.ts";
import { PROCTOR_PASSWORD } from "./support/env.ts";
import { acceptDialogs, dbState, leaveExam, loginAdmin, loginStudent, resetDb, returnToExam, seed, updateRow } from "./support/helpers.ts";

type Log = { type: string; detail: string; question_index: number | null; selected_option: unknown };
const logs = (page: Page) => page.evaluate("tracker.getLogs()") as Promise<Log[]>;

let examId: number;

test.beforeEach(async () => {
  await resetDb();
  [{ id: examId }] = (await seed("exams", [FULL_EXAM])) as { id: number }[];
});

async function androidPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, screen: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    Object.assign(window, {
      KioskBridge: {
        startLock() { }, stopLock() { }, unlock() { }, isDeviceOwner: () => false, releaseDevice() { },
        isPinned: () => true, appVersion: () => "v2.1", accessibilityServices: () => ""
      }
    });
  });
  return page;
}

const native = (page: Page, type: string) =>
  page.evaluate(t => window.dispatchEvent(new CustomEvent("safeexam-native", { detail: { type: t } })), type);

test("app Android: blur → focus ghi đúng một QUAY_LAI, đúng câu và số giây; không tính vi phạm", async ({ browser }) => {
  const page = await androidPage(browser);
  await loginStudent(page, "hs_quay_lai");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();

  await page.locator(".q-nav-btn").nth(2).click(); // cau 3
  await native(page, "blur");
  await page.waitForTimeout(1100);
  await native(page, "focus");

  const list = await logs(page);
  const returns = list.filter(l => l.type === "QUAY_LAI");
  expect(returns).toHaveLength(1);
  expect(returns[0].question_index).toBe(3);
  expect(Number(returns[0].selected_option)).toBeGreaterThanOrEqual(1);
  expect(returns[0].detail).toContain("đang ở câu 3");
  // Vi pham chi dem 1 lan MAT_TIEU_DIEM (khong dem QUAY_LAI)
  expect(await page.evaluate("Lockdown.violations")).toBe(1);
  await page.close();
});

test("blur kèm ẩn trang không ghi trùng; hai lần rời dưới 2 giây vẫn đủ cả hai QUAY_LAI", async ({ browser }) => {
  const page = await androidPage(browser);
  await loginStudent(page, "hs_trung_va_nhanh");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();

  // 1) blur kem an trang: giu moc blur, het an trang van chua quay lai, het blur moi ghi 1 QUAY_LAI
  await native(page, "blur");
  await leaveExam(page);
  await page.waitForTimeout(200);
  await returnToExam(page);
  expect((await logs(page)).filter(l => l.type === "QUAY_LAI")).toHaveLength(0);
  await native(page, "focus");
  expect((await logs(page)).filter(l => l.type === "QUAY_LAI")).toHaveLength(1);

  // 2) hai lan roi cach nhau duoi 2 giay -> lan 2 bi luoc MAT_TIEU_DIEM nhung van ghi du 2 QUAY_LAI
  await page.waitForTimeout(2100);
  await native(page, "blur");
  await page.waitForTimeout(150);
  await native(page, "focus");
  await page.waitForTimeout(150);
  await native(page, "blur");
  await page.waitForTimeout(150);
  await native(page, "focus");

  const list = await logs(page);
  expect(list.filter(l => l.type === "MAT_TIEU_DIEM")).toHaveLength(2); // lan 1 + lan dau cum 2
  expect(list.filter(l => l.type === "QUAY_LAI")).toHaveLength(3);
  await page.close();
});

test("tải lại trang khi đang rời: vẫn giữ mốc rời bài và câu đang mở, vào lại thì ghi QUAY_LAI", async ({ browser }) => {
  const page = await androidPage(browser);
  acceptDialogs(page);
  await loginStudent(page, "hs_reload_roi");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();

  await page.locator(".q-nav-btn").nth(1).click(); // cau 2
  await native(page, "blur");
  await page.waitForTimeout(1100);

  await page.reload();
  await page.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();

  const returns = (await logs(page)).filter(l => l.type === "QUAY_LAI");
  expect(returns).toHaveLength(1);
  expect(returns[0].question_index).toBe(2);
  expect(Number(returns[0].selected_option)).toBeGreaterThanOrEqual(1);
  await page.close();
});

test("hết giờ khi đang rời: chốt log chưa quay lại trước khi gửi bài lên server", async ({ browser }) => {
  const page = await androidPage(browser);
  await loginStudent(page, "hs_het_gio_roi");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();

  await page.locator(".q-nav-btn").nth(3).click(); // cau 4
  await native(page, "blur");
  await page.waitForTimeout(300);
  // Ep het gio ngay trong luc dang roi bai
  await page.evaluate("deadline = Date.now() - 1000; tick();");
  await expect(page.locator("#viewLockScreen")).toBeVisible();

  const saved = (await dbState()).exam_results[0].action_logs as Log[];
  const idxReturn = saved.findIndex(l => l.type === "QUAY_LAI");
  const idxTimeout = saved.findIndex(l => l.type === "HET_GIO");
  const idxSubmit = saved.findIndex(l => l.type === "NOP_BAI");
  expect(idxReturn).toBeGreaterThan(-1);
  expect(idxReturn).toBeLessThan(idxTimeout);
  expect(idxTimeout).toBeLessThan(idxSubmit);
  expect(saved[idxReturn].question_index).toBe(4);
  expect(saved[idxReturn].detail).toContain("Chưa quay lại");
  await page.close();
});

test("thoát khẩn cấp khi đang rời: chốt log chưa quay lại trước THOAT_KHAN_CAP", async ({ page }) => {
  await loginStudent(page, "hs_thoat_roi");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await page.waitForFunction("typeof Lockdown !== 'undefined' && Lockdown.wasOk === true");

  await page.locator(".q-nav-btn").nth(1).click(); // cau 2
  // Mo phong dang an trang khi giam thi bam thoat khan cap
  await leaveExam(page);
  await page.getByRole("button", { name: "Thoát khẩn cấp (Giám thị)" }).last().click();
  await page.locator("#exitReason").fill("Máy treo khi chuyển cửa sổ");
  await page.locator("#proctorInput").fill(PROCTOR_PASSWORD);
  await page.locator("#btnConfirmExit").click();
  await expect(page.locator("#viewExamList")).toBeVisible();

  const { exam_events } = await dbState();
  const ev = exam_events.find(e => e.type === "THOAT_KHAN_CAP") as { action_logs?: Log[] };
  const eventLogs = ev.action_logs || [];
  const idxReturn = eventLogs.findIndex(l => l.type === "QUAY_LAI");
  const idxExit = eventLogs.findIndex(l => l.type === "THOAT_KHAN_CAP");
  expect(idxReturn).toBeGreaterThan(-1);
  expect(idxReturn).toBeLessThan(idxExit);
  expect(eventLogs[idxReturn].question_index).toBe(2);
  expect(eventLogs[idxReturn].detail).toContain("Chưa quay lại");
});

test("đề bật khoá: có focus vẫn ghi QUAY_LAI và vẫn khoá bài", async ({ browser }) => {
  await updateRow("exams", examId, { lock_on_leave: true });
  const page = await androidPage(browser);
  await loginStudent(page, "hs_khoa_quay_lai");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();

  await native(page, "blur");
  await expect(page.locator("#shieldTitle")).toHaveText("BÀI THI ĐÃ BỊ KHOÁ");
  await native(page, "focus");
  await expect(page.locator("#shieldTitle")).toHaveText("BÀI THI ĐÃ BỊ KHOÁ");
  expect((await logs(page)).filter(l => l.type === "QUAY_LAI")).toHaveLength(1);
  await page.close();
});

test("trình duyệt web: blur (mất tiêu điểm > 150ms) → focus ghi đúng 1 QUAY_LAI", async ({ page }) => {
  await loginStudent(page, "hs_web_blur");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await page.waitForFunction("typeof Lockdown !== 'undefined' && Lockdown.wasOk === true");

  await page.locator(".q-nav-btn").nth(4).click(); // cau 5
  await page.evaluate(() => {
    Object.defineProperty(document, "hasFocus", { configurable: true, value: () => false });
    window.dispatchEvent(new Event("blur"));
  });
  await page.waitForTimeout(300); // > 150ms doi kiem tra iframe
  expect((await logs(page)).filter(l => l.type === "MAT_TIEU_DIEM")).toHaveLength(1);
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    Object.defineProperty(document, "hasFocus", { configurable: true, value: () => true });
    window.dispatchEvent(new Event("focus"));
  });

  const returns = (await logs(page)).filter(l => l.type === "QUAY_LAI");
  expect(returns).toHaveLength(1);
  expect(returns[0].question_index).toBe(5);
  expect(Number(returns[0].selected_option)).toBeGreaterThanOrEqual(1);
});

test("admin: hiện cảnh báo thời gian rời bài cho bài mới (chính xác) và bài cũ (tối đa); nhãn Vi phạm giữ cách đếm cũ", async ({ page }) => {
  acceptDialogs(page);
  const t0 = Date.now() - 20 * 60 * 1000;
  const at = (sec: number) => new Date(t0 + sec * 1000).toISOString();
  const L = (sec: number, type: string, detail: string, q: number | null = null, sel: unknown = null) =>
    ({ time: "", timestamp: at(sec), type, detail, question_index: q, selected_option: sel });
  const answers = [0, 0, 0, 0, 0, 0].map(() => ({ type: "single", part: 0, points: 1, max: 1 }));

  const newLogs = [
    L(0, "BAT_DAU", "Bắt đầu"), L(0, "CHON_DE", "Bắt đầu làm đề"),
    L(10, "CHUYEN_CAU", "", 1, 2),
    L(20, "MAT_TIEU_DIEM", "Mất tiêu điểm"),
    L(186, "QUAY_LAI", "Quay lại bài thi sau 2 phút 46 giây (đang ở câu 2)", 2, 166),
    L(227, "CHON_DAP_AN", "Câu 2: chọn A", 2, 0),
    L(1000, "NOP_BAI", "Nộp bài")
  ];
  const oldLogs = [
    L(0, "BAT_DAU", "Bắt đầu"), L(0, "CHON_DE", "Bắt đầu làm đề"),
    L(20, "MAT_TIEU_DIEM", "Mất tiêu điểm 1"),
    L(25, "MAT_TIEU_DIEM", "Mất tiêu điểm 2"),
    L(65, "CHON_DAP_AN", "Câu 1: chọn B", 1, 1),
    L(200, "NOP_BAI", "Nộp bài")
  ];

  await seed("exam_results", [
    { exam_id: examId, student_name: "hs_bai_moi", score: 8, answers, action_logs: newLogs, submitted_at: new Date().toISOString() },
    { exam_id: examId, student_name: "hs_bai_cu", score: 7, answers, action_logs: oldLogs, submitted_at: new Date(Date.now() - 1000).toISOString() }
  ]);

  await loginAdmin(page);
  await page.locator('.sidebar-item[data-page="pageResults"]').click();

  // Nhan Vi pham o bang: bai moi 1 (khong dem QUAY_LAI), bai cu 2
  const rowNew = page.locator("#resultsTableBody tr", { hasText: "hs_bai_moi" });
  const rowOld = page.locator("#resultsTableBody tr", { hasText: "hs_bai_cu" });
  await expect(rowNew).toContainText("Vi phạm 1");
  await expect(rowOld).toContainText("Vi phạm 2");

  // Xem chi tiet bai moi
  await rowNew.getByRole("button", { name: "Xem" }).click();
  const summary = page.locator("#modalTimeSummary");
  await expect(summary).toContainText("Rời bài 1 lần, tổng 2 phút 46 giây (17% giờ làm)");
  await expect(summary).toContainText("Lần 1: câu 2 · 0:20 → 3:06 · 2 phút 46 giây · trả lời câu 2 sau khi quay lại 41 giây");
  await page.locator("#detailModal").getByRole("button", { name: "Đóng" }).click();

  // Xem chi tiet bai cu
  await rowOld.getByRole("button", { name: "Xem" }).click();
  await expect(summary).toContainText("Rời bài 1 lần, tổng tối đa 45 giây");
  await expect(summary).toContainText("Lần 1: 0:20 → 1:05 · tối đa 45 giây");
});
