// Nhat ky chuyen cau + danh dau cau + tinh trang lam bai duoi nut "Cau tiep";
// admin: tong hop thoi gian tung phan / tung cau, nhat ky phan trang, loc mac dinh 3 ngay gan nhat
import { expect, test, type Page } from "@playwright/test";
import { FULL_EXAM, FULL_EXAM_RIGHT } from "./support/fixtures.ts";
import { acceptDialogs, answerCurrent, dbState, loginAdmin, loginStudent, resetDb, seed, submitExam } from "./support/helpers.ts";

type Log = { type: string; detail: string; question_index: number | null; selected_option: unknown };
const logs = (page: Page) => page.evaluate("tracker.getLogs()") as Promise<Log[]>;

let examId: number;

test.beforeEach(async () => {
  await resetDb();
  [{ id: examId }] = (await seed("exams", [FULL_EXAM])) as { id: number }[];
});

async function startExam(page: Page, student: string): Promise<void> {
  await loginStudent(page, student);
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await page.waitForFunction("typeof Lockdown !== 'undefined' && Lockdown.wasOk === true");
}

test("học sinh: mọi lần chuyển câu đều ghi log (Câu tiếp / Câu trước / bảng số câu), log ghi rõ đổi đáp án", async ({ page }) => {
  await startExam(page, "hs_chuyen_cau");
  await answerCurrent(page, { kind: "option", index: 0 });
  await answerCurrent(page, { kind: "option", index: 1 }); // doi dap an
  await page.locator("#btnNext").click();
  await page.locator("#btnPrev").click();
  await page.locator(".q-nav-btn").nth(2).click(); // bang so cau -> cau 3 (Phan II)

  const list = await logs(page);
  const nav = list.filter(l => l.type === "CHUYEN_CAU");
  expect(nav.map(l => [l.question_index, l.selected_option])).toEqual([[1, 2], [2, 1], [1, 3]]);
  expect(nav[0].detail).toMatch(/^Câu 1 \(PHẦN I · Câu 1\) → Câu 2 \(PHẦN I · Câu 2\) \(bấm Câu tiếp\) · ở câu 1: \d+ giây$/);
  expect(nav[1].detail).toContain("(bấm Câu trước)");
  expect(nav[2].detail).toContain("→ Câu 3 (PHẦN II · Câu 1) (bấm bảng số câu)");
  const answers = list.filter(l => l.type === "CHON_DAP_AN").map(l => l.detail);
  expect(answers).toEqual(["Câu 1: chọn A", "Câu 1: chọn B (đổi từ A)"]);

  // Bam lai dung cau dang mo: khong ghi chuyen cau
  await page.locator(".q-nav-btn").nth(2).click();
  expect((await logs(page)).filter(l => l.type === "CHUYEN_CAU")).toHaveLength(3);
});

test("học sinh: nhập bằng bàn phím số rồi chuyển câu ngay vẫn có log, không ghi trùng", async ({ page }) => {
  await startExam(page, "hs_nhap_nhanh");
  await page.locator(".q-nav-btn").nth(3).click(); // cau 4: tra loi ngan, ban phim so
  for (const k of ["0", ",", "5"]) await page.locator(`#optionsContainer [data-key="${k}"]`).click();
  await page.locator("#btnNext").click(); // chuyen ngay, khong doi 1,2 giay
  await page.waitForTimeout(1500);        // het han gio ghi log cua ban phim: khong duoc ghi them

  let typed = (await logs(page)).filter(l => l.type === "NHAP_DAP_AN");
  expect(typed.map(l => l.detail)).toEqual(['Câu 4: nhập "0,5"']);
  // Log nhap nam truoc log chuyen cau
  const types = (await logs(page)).map(l => l.type);
  expect(types.lastIndexOf("NHAP_DAP_AN")).toBeLessThan(types.lastIndexOf("CHUYEN_CAU"));

  // Sua dap an: ghi kem gia tri truoc
  await page.locator("#btnPrev").click();
  await page.locator('#optionsContainer [data-key="back"]').click();
  await page.locator('#optionsContainer [data-key="6"]').click();
  await page.locator("#btnNext").click();
  typed = (await logs(page)).filter(l => l.type === "NHAP_DAP_AN");
  expect(typed.map(l => l.detail)).toEqual(['Câu 4: nhập "0,5"', 'Câu 4: nhập "0,6" (trước: "0,5")']);
});

test("học sinh: đánh dấu câu (cờ ở bảng số câu, giữ khi tải lại trang), số câu đã làm / chưa làm dưới nút Câu tiếp, nhắc khi nộp", async ({ page }) => {
  acceptDialogs(page);
  await startExam(page, "hs_danh_dau");
  const progress = page.locator(".answer-progress");
  // Nam ngay duoi nut Cau truoc / Cau tiep
  const nextBox = await page.locator("#btnNext").boundingBox();
  const progressBox = await progress.boundingBox();
  expect(progressBox!.y).toBeGreaterThan(nextBox!.y + nextBox!.height - 1);
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 0 / 5");
  await expect(page.locator("#unansweredStatus")).toHaveText("Chưa làm: 5");
  await expect(page.locator("#flaggedStatus")).toBeHidden();

  await page.locator("#btnNext").click();
  await page.locator("#btnFlag").click(); // danh dau cau 2
  await expect(page.locator("#btnFlag")).toHaveText("🚩 Bỏ đánh dấu");
  await expect(page.locator(".q-nav-btn").nth(1)).toHaveClass(/flagged/);
  await expect(page.locator("#flaggedStatus")).toHaveText("🚩 Đánh dấu: 1");
  await answerCurrent(page, FULL_EXAM_RIGHT[1]);
  await expect(page.locator("#unansweredStatus")).toHaveText("Chưa làm: 4");

  // Tai lai trang (acceptDialogs da tu dong y hop thoai "roi trang?") -> tiep tuc lam bai: co van con
  await page.reload();
  await page.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await expect(page.locator(".q-nav-btn").nth(1)).toHaveClass(/flagged/);
  await expect(page.locator("#flaggedStatus")).toHaveText("🚩 Đánh dấu: 1");

  // Lam du bai -> nop: hop xac nhan nhac cau dang danh dau (khong chan nop)
  for (const [i, a] of FULL_EXAM_RIGHT.entries()) {
    await page.locator(".q-nav-btn").nth(i).click();
    await answerCurrent(page, a);
  }
  await expect(page.locator("#unansweredStatus")).toHaveText("Chưa làm: 0");
  await page.locator("#btnSubmit").click();
  await expect(page.locator("#submitConfirmText")).toContainText("Còn 1 câu đang đánh dấu 🚩 (câu 2)");
  await page.locator("#btnSubmitConfirm").click();
  await expect(page.locator("#viewLockScreen")).toBeVisible();

  const saved = (await dbState()).exam_results[0].action_logs as Log[];
  expect(saved.filter(l => l.type === "DANH_DAU").map(l => l.question_index)).toEqual([2]);
  expect(saved.find(l => l.type === "NOP_BAI")!.detail).toMatch(/1 câu còn đánh dấu\) · đang ở câu \d: \d+ giây$/);
});

test("admin: mặc định lọc 3 ngày gần nhất; Xem chi tiết có tổng hợp thời gian, nhật ký phân trang + lọc nhóm", async ({ page }) => {
  acceptDialogs(page);
  const day = 24 * 3600 * 1000;
  const t0 = Date.now() - 2 * 3600 * 1000;
  const at = (sec: number) => new Date(t0 + sec * 1000).toISOString();
  const L = (sec: number, type: string, detail: string, q: number | null = null, sel: unknown = null) =>
    ({ time: "", timestamp: at(sec), type, detail, question_index: q, selected_option: sel });
  // Bai cu kieu #26: 10 phut khong thao tac, roi 5 cau lien tiep 2-3 giay; them nhieu log de co 2 trang
  const oldLogs = [L(0, "BAT_DAU", "Bắt đầu"), L(0, "CHON_DE", "Bắt đầu làm đề"),
    ...[1, 2, 3, 4, 5, 6].map(n => L(600 + n * 3, "CHON_DAP_AN", `Câu ${n}: chọn A`, n, 0)),
    ...Array.from({ length: 30 }, (_, i) => L(700 + i, "MAT_MANG", "Mất kết nối mạng")),
    L(800, "CUA_SO_NOI", "Có bong bóng chat"), L(900, "NOP_BAI", "Gửi bài")];
  const answers = [0, 0, 0, 0, 0, 0].map(() => ({ type: "single", part: 0, points: 1, max: 1 }));
  await seed("exam_results", [
    { exam_id: examId, student_name: "hs_hom_nay", score: 9, answers, action_logs: oldLogs, submitted_at: new Date().toISOString() },
    { exam_id: examId, student_name: "hs_2_ngay_truoc", score: 7, answers: [], action_logs: [], submitted_at: new Date(Date.now() - 2 * day).toISOString() },
    { exam_id: examId, student_name: "hs_5_ngay_truoc", score: 5, answers: [], action_logs: [], submitted_at: new Date(Date.now() - 5 * day).toISOString() }
  ]);

  await loginAdmin(page);
  await page.locator('.sidebar-item[data-page="pageResults"]').click();
  const rows = page.locator("#resultsTableBody tr");
  await expect(rows).toHaveCount(2); // hom nay + 2 ngay truoc; 5 ngay truoc bi loc
  await expect(page.locator("#resultsTableBody")).not.toContainText("hs_5_ngay_truoc");
  await page.getByRole("button", { name: "Tất cả ngày" }).click();
  await expect(rows).toHaveCount(3);
  await page.getByRole("button", { name: "Hôm nay" }).click();
  await expect(rows).toHaveCount(1);

  await rows.first().getByRole("button", { name: "Xem" }).click();
  const summary = page.locator("#modalTimeSummary");
  await expect(summary).toContainText("ước lượng");
  await expect(summary).toContainText("Tổng thời gian: 15 phút");
  await expect(summary).toContainText("Đến lần trả lời đầu: 10 phút 3 giây");
  await expect(summary).toContainText("5 câu liên tiếp (câu 2 → 6) trả lời dưới 5 giây/câu");
  await expect(summary).toContainText("10 phút 3 giây không có thao tác nào");

  // Nhat ky: 40 dong, 30 / trang; loc nhom Vi pham
  const logRows = page.locator("#modalLogsList .log-row");
  await expect(logRows).toHaveCount(30);
  await expect(page.locator("#modalLogsPager")).toContainText("Trang 1/2 · 40 mục");
  await expect(logRows.first()).toContainText("#1");
  await page.locator("#modalLogsPager").getByRole("button", { name: "Sau ›" }).click();
  await expect(logRows).toHaveCount(10);
  await expect(page.locator("#modalLogsList")).toContainText("NOP_BAI");
  await page.locator("#modalLogsPager").getByRole("button", { name: /^Vi phạm/ }).click();
  await expect(logRows).toHaveCount(1);
  await expect(logRows.first()).toContainText("CUA_SO_NOI");
  await expect(logRows.first()).toHaveClass(/log-violation/);
});

test("học sinh làm bài thật → admin thấy thời gian xem từng câu (chính xác, từ log chuyển câu)", async ({ page, browser }) => {
  acceptDialogs(page);
  await startExam(page, "hs_that");
  for (const [i, a] of FULL_EXAM_RIGHT.entries()) {
    if (i) await page.locator("#btnNext").click();
    await answerCurrent(page, a);
  }
  await submitExam(page);
  await expect(page.locator("#viewLockScreen")).toBeVisible();
  // Log thiet bi: trinh duyet Playwright (khong phai app) -> "Ban web (Chrome ...)"
  const saved = (await dbState()).exam_results[0].action_logs as Log[];
  expect(saved.find(l => l.type === "THIET_BI")?.detail).toMatch(/ · Bản web \(Chrome \d+\)$/);

  const admin = await browser.newPage();
  acceptDialogs(admin);
  await loginAdmin(admin);
  await admin.locator('.sidebar-item[data-page="pageResults"]').click();
  const row = admin.locator("#resultsTableBody tr").first();
  await expect(row.locator(".device-cell")).toContainText("Web");
  await row.getByRole("button", { name: /Xem|Chấm bài/ }).click();
  const summary = admin.locator("#modalTimeSummary");
  await expect(summary.locator(".device-line")).toContainText("Bản web (Chrome");
  await expect(summary).toContainText("Tính chính xác từ log chuyển câu");
  await summary.locator("summary").click();
  // 6 cau, moi cau mo 1 lan
  const qRows = summary.locator(".time-details tbody tr");
  await expect(qRows).toHaveCount(6);
  for (let i = 0; i < 6; i++) await expect(qRows.nth(i).locator("td").nth(2)).toHaveText("1");
  await admin.close();
});
