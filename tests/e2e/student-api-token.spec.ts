// Moi API cua hoc sinh lay ten tu VE DANG NHAP (X-Student-Token), khong tin ten client gui.
// Ve mat / het han giua luc lam bai -> dang nhap lai NGAY TRONG TRANG (khong roi trang -> khong bi khoa bai), bai van nop duoc.
import { expect, test } from "@playwright/test";
import { FULL_EXAM, FULL_EXAM_RIGHT } from "./support/fixtures.ts";
import { STUDENT_PASSWORD } from "./support/env.ts";
import { answerCurrent, dbState, loginStudent, resetDb, seed, seedStudent, studentHeaders, submitExam } from "./support/helpers.ts";

let examId: number;

test.beforeEach(async () => {
  await resetDb();
  [{ id: examId }] = (await seed("exams", [FULL_EXAM])) as { id: number }[];
});

test("không có vé / vé giả → mọi API học sinh trả 401 needsLogin", async ({ request }) => {
  const calls: [string, string, object?][] = [
    ["GET", `/api/exams?student=hs`], ["GET", `/api/exam?id=${examId}&student=hs`], ["GET", `/api/history?student=hs`],
    ["POST", "/api/submit", { exam_id: examId, student_name: "hs", answers: {} }],
    ["POST", "/api/proctor-exit", { type: "THOAT_KHAN_CAP", student_name: "hs", exam_id: examId, password: "x" }],
    ["POST", "/api/retake", { exam_id: examId, student_name: "hs", password: "x" }],
    ["GET", `/api/essay-status?student=hs&ids=1`], ["GET", `/api/essay-photos?result_id=1&student=hs`],
    ["POST", "/api/essay-photos/upload", { result_id: 1, student: "hs" }], ["POST", "/api/essay-photos/delete", { result_id: 1, student: "hs" }],
    ["POST", "/api/essay-photos/complete", { result_id: 1, student: "hs" }]
  ];
  const variants: Record<string, string>[] = [{}, { "X-Student-Token": "gia.mao" }];
  for (const headers of variants) {
    for (const [method, url, data] of calls) {
      const res = method === "GET" ? await request.get(url, { headers }) : await request.post(url, { headers, data });
      expect(res.status(), `${method} ${url}`).toBe(401);
      expect(await res.json(), url).toMatchObject({ needsLogin: true });
    }
  }
  // API cong khai van mo
  expect((await request.get("/api/version")).status()).toBe(200);
});

test("vé của A mà gửi tên B → server dùng tên A (không xem được lịch sử / nộp thay người khác)", async ({ page, request }) => {
  await seed("exam_results", [{ exam_id: examId, student_name: "hs_b", score: 9, answers: [], submitted_at: new Date().toISOString() }]);
  await loginStudent(page, "hs_a");
  const headers = await studentHeaders(page);
  const history = await (await request.get(`/api/history?student=hs_b&exam_id=${examId}`, { headers })).json();
  expect(history.total).toBe(0);

  const res = await request.post("/api/submit", { headers, data: { exam_id: examId, student_name: "hs_b", answers: {}, submission_key: "k-a-1" } });
  expect(res.status()).toBe(200);
  const names = (await dbState()).exam_results.map(r => r.student_name).sort();
  expect(names).toEqual(["hs_a", "hs_b"]);
});

test("đang làm bài mất vé → bấm nộp hiện modal đăng nhập lại (trên mọi lớp che, có Huỷ), đúng mật khẩu thì nộp được, không bị khoá bài", async ({ page }) => {
  page.on("dialog", d => { throw new Error(`Không được dùng hộp thoại gốc: ${d.message()}`); });
  await loginStudent(page, "hs_mat_ve");
  await page.locator(".card", { hasText: FULL_EXAM.title }).getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await page.waitForFunction("typeof Lockdown !== 'undefined' && Lockdown.wasOk === true");
  for (const a of FULL_EXAM_RIGHT) {
    await answerCurrent(page, a);
    if (await page.locator("#btnNext").isEnabled()) await page.locator("#btnNext").click();
  }
  await page.evaluate(() => sessionStorage.removeItem("safe_exam_student_token"));

  await submitExam(page);
  const modal = page.locator("#reloginModal");
  await expect(modal).toBeVisible();
  await expect(modal).toContainText("hs_mat_ve");
  // Nam tren cung: bam duoc nut (khong bi lop che de)
  await page.locator("#reloginPassword").fill("sai-mat-khau");
  await page.locator("#btnRelogin").click();
  await expect(page.locator("#reloginError")).toContainText("Sai tên tài khoản hoặc mật khẩu");
  await page.locator("#reloginPassword").fill(STUDENT_PASSWORD);
  await page.locator("#btnRelogin").click();
  await expect(modal).toBeHidden();
  await expect(page.locator("#viewLockScreen")).toContainText("ĐÃ NỘP BÀI THÀNH CÔNG");

  const state = await dbState();
  expect(state.exam_results.map(r => r.student_name)).toEqual(["hs_mat_ve"]);
  expect(state.exam_results[0].action_logs as { type: string }[]).not.toContainEqual(expect.objectContaining({ type: "KHOA_BAI" }));
});

test("mở trang đề không có vé → modal đăng nhập lại; Huỷ → nút Về trang đăng nhập", async ({ page }) => {
  await seedStudent("hs_khong_ve");
  await page.goto("/exam.html?user=hs_khong_ve");
  const welcome = page.locator("#btnCloseWelcome");
  if (await welcome.isVisible()) await welcome.click();
  await expect(page.locator("#reloginModal")).toBeVisible();
  await page.locator("#btnReloginCancel").click();
  await expect(page.locator("#reloginModal")).toBeHidden();
  await expect(page.locator("#needsAppBox")).toContainText("Phiên đăng nhập đã hết hạn");
  await page.locator("#needsAppBox a", { hasText: "Về trang đăng nhập" }).click();
  await expect(page).toHaveURL(/index\.html/);
});

test("mở trang đề không có vé → đăng nhập lại trong modal là thấy danh sách đề", async ({ page }) => {
  await seedStudent("hs_khong_ve2");
  await page.goto("/exam.html?user=hs_khong_ve2");
  const welcome = page.locator("#btnCloseWelcome");
  if (await welcome.isVisible()) await welcome.click();
  await page.locator("#reloginPassword").fill(STUDENT_PASSWORD);
  await page.locator("#btnRelogin").click();
  await expect(page.locator(".card", { hasText: FULL_EXAM.title })).toBeVisible();
});
