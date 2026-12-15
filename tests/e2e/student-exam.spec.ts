// Chuc nang quan trong 2: hoc sinh lam de va nop bai
import { expect, test, type Browser, type Page } from "@playwright/test";
import { FULL_EXAM, FULL_EXAM_CODE, FULL_EXAM_RIGHT } from "./support/fixtures.ts";
import { PROCTOR_PASSWORD, STUDENT_PASSWORD } from "./support/env.ts";
import { acceptDialogs, answerCurrent, dbState, leaveExam, loginStudent, resetDb, returnToExam, seed, seedStudent, updateRow, type StudentAnswer, submitExam } from "./support/helpers.ts";

let examId: number;

test.beforeEach(async () => {
  await resetDb();
  [{ id: examId }] = (await seed("exams", [FULL_EXAM])) as { id: number }[];
});

test("đăng nhập: hiện lời nhắn 1 lần, bấm Đóng là tắt; tải lại trang không hiện lại; có nút Tải lại danh sách", async ({ page }) => {
  await seedStudent("hs_chao");
  await page.goto("/index.html");
  await page.locator("#username").fill("hs_chao");
  await page.locator("#password").fill(STUDENT_PASSWORD);
  await page.locator("#submitBtn").click();
  const modal = page.locator("#welcomeModal");
  await expect(modal).toBeVisible();
  await expect(modal).toContainText("Lời nhắn từ chị Thảo");
  await expect(modal.locator(".welcome-tier")).toHaveText([/7 đến 8 điểm\s*5k/, /9 đến 10 điểm\s*15k/]);
  await modal.getByRole("button", { name: "Đóng" }).click();
  await expect(modal).toBeHidden();

  await page.reload();
  await expect(page.locator(".card", { hasText: FULL_EXAM.title })).toBeVisible();
  await expect(modal).toBeHidden();

  // Tai lai danh sach: de moi tao sau khi vao trang hien ra ma khong can tai lai ca trang
  await seed("exams", [{ ...FULL_EXAM, title: "Đề mới thêm" }]);
  await page.getByRole("button", { name: "Tải lại" }).click();
  await expect(page.locator(".card", { hasText: "Đề mới thêm" })).toBeVisible();
});

async function startExam(page: Page, student: string): Promise<void> {
  await loginStudent(page, student);
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await expect(page.locator("#viewShield")).toBeHidden(); // khong bi man che lockdown chan
  // Cho bai thi vao han che do thi (toan man hinh xong) truoc khi gia lap roi trang
  // (Lockdown khai bao bang const o pham vi toan cuc cua trang, khong nam tren window -> goi theo ten)
  await page.waitForFunction("typeof Lockdown !== 'undefined' && Lockdown.wasOk === true");
}

async function answerAll(page: Page, answers: StudentAnswer[]): Promise<void> {
  for (const [i, answer] of answers.entries()) {
    await answerCurrent(page, answer);
    if (i < answers.length - 1) await page.locator("#btnNext").click();
  }
}

test("đề gửi về trình duyệt không chứa đáp án", async ({ page }) => {
  const examResponse = page.waitForResponse(r => r.url().includes("/api/exam?"));
  await startExam(page, "hs_khong_lo");
  const body = await (await examResponse).text();
  expect(body).not.toMatch(new RegExp(`is_correct|is_true|"answer"|"answers"|solution|proctor_code|${FULL_EXAM_CODE}`));
  expect(body).toContain(FULL_EXAM.questions[0].question);
});

test("làm đủ mới nộp được → server chấm đúng → lưu kết quả + nhật ký → hiện lịch sử", async ({ page }) => {
  acceptDialogs(page);
  await startExam(page, "hs_lam_dung");

  const submit = page.locator("#btnSubmit");
  await expect(submit).toBeDisabled();
  await expect(page.locator("#submitHint")).toContainText("Còn 6 câu chưa trả lời");

  // Lam thieu 1 cau van chua nop duoc
  await answerAll(page, FULL_EXAM_RIGHT.slice(0, 4));
  await expect(submit).toBeDisabled();
  await page.locator("#btnNext").click();
  await answerCurrent(page, FULL_EXAM_RIGHT[4]);
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 5 / 6");
  // Cau tu luan: bat buoc dien ket qua cuoi moi nop duoc
  await expect(submit).toBeDisabled();
  await page.locator("#btnNext").click();
  await answerCurrent(page, FULL_EXAM_RIGHT[5]);
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 6 / 6");
  await expect(submit).toBeEnabled();

  await submitExam(page);

  // Man ket qua: diem phan tu dong 5/5, 1 cau tu luan cho giao vien cham
  await expect(page.locator("#viewLockScreen")).toBeVisible();
  await expect(page.locator("#finalScore")).toHaveText("5 / 5");
  await expect(page.locator("#finalScoreNote")).toBeVisible();
  await expect(page.locator("#finalSummary")).toContainText("1 câu tự luận");

  // DB: diem do server cham (5/6 * 10), nhat ky co bat dau + nop bai
  const { exam_results } = await dbState();
  expect(exam_results).toHaveLength(1);
  const result = exam_results[0];
  expect(result).toMatchObject({ exam_id: examId, student_name: "hs_lam_dung", score: 8.33, total_questions: 6 });
  const logTypes = (result.action_logs as { type: string }[]).map(l => l.type);
  expect(logTypes).toEqual(expect.arrayContaining(["BAT_DAU", "CHON_DAP_AN", "NHAP_DAP_AN", "NOP_BAI"]));

  // Lich su; de da nop chi con nut "Lam lai" (can ma giam thi)
  // "Xem lich su" -> modal lich su cua chinh de vua nop
  await page.getByRole("button", { name: "Xem lịch sử làm bài" }).click();
  await expect(page.locator("#historyModal")).toBeVisible();
  await expect(page.locator("#historyTitle")).toContainText(FULL_EXAM.title);
  await expect(page.locator("#historyContainer")).toContainText("8,33/10");
  await page.getByRole("button", { name: "Đóng" }).click();
  await expect(page.locator("#historyModal")).toBeHidden();
  // The de da nop: nut Lich su + Lam lai; khong con phan lich su o cuoi trang
  await expect(page.getByRole("button", { name: "Lịch sử", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Làm lại" })).toBeVisible();
  await expect(page.locator("#historySection")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Vào làm bài" })).toHaveCount(0);
});

test("làm lại lần 2 (mặc định): phải nhập đúng mật khẩu đề, có ghi nhật ký", async ({ page }) => {
  acceptDialogs(page);
  await startExam(page, "hs_lam_lai");
  // Lan 1: sai cau 1, dung 4 cau con lai -> 4/5 phan tu dong
  await answerAll(page, [{ kind: "option", index: 0 }, ...FULL_EXAM_RIGHT.slice(1)]);
  await submitExam(page);
  await expect(page.locator("#viewLockScreen")).toBeVisible();
  await page.getByRole("button", { name: "Xem lịch sử làm bài" }).click();
  await page.getByRole("button", { name: "Đóng" }).click();

  // Bam Lam lai -> hop thoai ma giam thi
  await page.getByRole("button", { name: "Làm lại" }).click();
  const dialog = page.locator("#viewUnlockModal");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#exitTitle")).toHaveText("Làm lại bài thi");

  // Sai mat khau -> bao loi that tu server
  await dialog.locator("#proctorInput").fill("000000");
  await dialog.locator("#btnConfirmExit").click();
  // Cho loi THAT tu server (o loi co san chu mac dinh khi an)
  await expect(dialog.locator("#unlockError")).toBeVisible();
  await expect(dialog.locator("#unlockError")).toContainText("Còn 4 lần thử");

  await dialog.locator("#proctorInput").fill(PROCTOR_PASSWORD);
  await dialog.locator("#btnConfirmExit").click();

  // Vao lan 2: bai trong, lam lai tu dau
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 0 / 6");
  await answerAll(page, FULL_EXAM_RIGHT);
  await submitExam(page);
  await expect(page.locator("#finalScore")).toHaveText("5 / 5");

  const { exam_results, exam_events } = await dbState();
  expect(exam_results.map(r => r.score)).toEqual([6.67, 8.33]);
  expect(exam_events.map(e => e.type)).toEqual(["SAI_MAT_KHAU", "CHO_LAM_LAI"]);

  // Lan 3 lai can ma
  await page.getByRole("button", { name: "Xem lịch sử làm bài" }).click();
  await expect(page.locator("#historyContainer tbody tr")).toHaveCount(2); // 2 lan lam de nay
  await page.getByRole("button", { name: "Đóng" }).click();
  await page.getByRole("button", { name: "Làm lại" }).click();
  await expect(page.locator("#viewUnlockModal")).toBeVisible();

  // Lan 3: mat khau rieng cua de cung cho lam lai duoc (mat khau khong tu doi)
  await page.locator("#proctorInput").fill(FULL_EXAM_CODE);
  await page.locator("#btnConfirmExit").click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
});

test("đề bật cho làm lại: 3 lần đầu bấm Làm lại là vào ngay; lần 4 phải nhập mật khẩu đề", async ({ page }) => {
  acceptDialogs(page);
  await updateRow("exams", examId, { allow_retake: true });
  await startExam(page, "hs_lam_nhieu");
  for (let lan = 1; lan <= 3; lan++) {
    await answerAll(page, FULL_EXAM_RIGHT);
    await submitExam(page);
    await expect(page.locator("#viewLockScreen")).toBeVisible();
    await page.getByRole("button", { name: "Về trang chủ" }).click();
    if (lan < 3) {
      await page.getByRole("button", { name: "Làm lại" }).click();
      await expect(page.locator("#viewUnlockModal")).toBeHidden();
      await expect(page.locator("#viewExamPlay")).toBeVisible();
    }
  }
  let { exam_results, exam_events } = await dbState();
  expect(exam_results).toHaveLength(3);
  expect(exam_events.filter(e => e.type === "CHO_LAM_LAI")).toHaveLength(0);

  // Lan 4: hoi mat khau de (mat khau rieng cua de dung duoc)
  await page.getByRole("button", { name: "Làm lại" }).click();
  await expect(page.locator("#viewUnlockModal")).toBeVisible();
  await expect(page.locator("#exitTitle")).toHaveText("Làm lại bài thi");
  await page.locator("#proctorInput").fill(FULL_EXAM_CODE);
  await page.locator("#btnConfirmExit").click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  ({ exam_events } = await dbState());
  expect(exam_events.filter(e => e.type === "CHO_LAM_LAI")).toHaveLength(1);

  // Lan 4: thoat khan cap bang mat khau rieng cua de bi tu choi, mat khau mac dinh thi duoc
  await page.getByRole("button", { name: "Thoát khẩn cấp (Giám thị)" }).first().click();
  await page.locator("#proctorInput").fill(FULL_EXAM_CODE);
  await page.locator("#btnConfirmExit").click();
  await expect(page.locator("#unlockError")).toBeVisible(); // cho loi THAT tu server (o loi co san chu mac dinh khi an)
  await expect(page.locator("#unlockError")).toContainText("Mật khẩu đề không đúng");
  await page.locator("#proctorInput").fill(PROCTOR_PASSWORD);
  await page.locator("#btnConfirmExit").click();
  await expect(page.locator("#viewExamList")).toBeVisible();
});

test("bàn phím số riêng: bấm phím nhập được dấu - , . / và số; Xoá / Xoá hết; tối đa 4 ký tự", async ({ page }) => {
  await startExam(page, "hs_ban_phim");
  await page.locator(".q-nav-btn").nth(3).click(); // cau tra loi ngan (so)
  const input = page.locator("#optionsContainer [data-ans=input]");
  await expect(input).toHaveAttribute("inputmode", "none"); // dien thoai khong bat ban phim cua may
  const pad = page.locator(".num-keypad");
  const press = async (...keys: string[]) => { for (const k of keys) await pad.locator(`[data-key="${k}"]`).click(); };
  await press("-", "1", "/", "2");
  await expect(input).toHaveValue("-1/2");
  await press("3"); // qua 4 ky tu -> bo qua
  await expect(input).toHaveValue("-1/2");
  await press("back", "back", "back", "back", "0", ",", "5");
  await expect(input).toHaveValue("0,5");
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");
  await press("clear");
  await expect(input).toHaveValue("");
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 0 / 6");
  await press("2", ".", "5");
  await expect(input).toHaveValue("2.5");
});

test("đang làm lượt 2 thì admin tắt \"làm lại nhiều lần\": tải lại trang vẫn làm tiếp và nộp được, không mất bài", async ({ page }) => {
  acceptDialogs(page);
  await updateRow("exams", examId, { allow_retake: true });
  await startExam(page, "hs_doi_cai_dat");
  await answerAll(page, [{ kind: "option", index: 0 }, ...FULL_EXAM_RIGHT.slice(1)]);
  await submitExam(page);
  await page.getByRole("button", { name: "Về trang chủ" }).click();
  await page.getByRole("button", { name: "Làm lại" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await answerCurrent(page, FULL_EXAM_RIGHT[0]);

  await updateRow("exams", examId, { allow_retake: false });
  await page.reload();
  await expect(page.locator("#welcomeModal")).toBeHidden(); // tai lai trang: khong hien lai loi nhan
  // Dang lam do luot 2 -> the de hien "Dang lam do" (khong phai "Da nop")
  await expect(page.locator(".card", { hasText: FULL_EXAM.title })).toContainText("Đang làm dở");
  await page.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await expect(page.locator("#viewUnlockModal")).toBeHidden();
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");
  for (const [i, a] of FULL_EXAM_RIGHT.entries()) {
    await page.locator(".q-nav-btn").nth(i).click();
    await answerCurrent(page, a);
  }
  await submitExam(page);
  await expect(page.locator("#finalScore")).toHaveText("5 / 5");
  const { exam_results } = await dbState();
  expect(exam_results.map(r => r.score)).toEqual([6.67, 8.33]);
});

test("cùng 1 trình duyệt: bài làm dở của thí sinh này không hiện / không mở được ở thí sinh khác", async ({ page }) => {
  await startExam(page, "hs_mot");
  await answerCurrent(page, FULL_EXAM_RIGHT[0]);
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");

  // Thi sinh khac dang nhap tren cung trinh duyet
  page.on("dialog", d => void d.accept());
  await loginStudent(page, "hs_hai");
  const card = page.locator(".card", { hasText: FULL_EXAM.title });
  await expect(card).not.toContainText("Đang làm dở");
  await card.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 0 / 6");

  // Thi sinh dau quay lai: bai lam do van con nguyen
  await loginStudent(page, "hs_mot");
  await expect(page.locator(".card", { hasText: FULL_EXAM.title })).toContainText("Đang làm dở");
  await page.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");
});

test("app Android báo có bong bóng chat / mất tiêu điểm → che bài thi, ghi vi phạm; đề bật khoá thì khoá bài", async ({ page }) => {
  await updateRow("exams", examId, { lock_on_leave: true });
  await startExam(page, "hs_bong_bong");
  const native = (type: string) => page.evaluate(t => window.dispatchEvent(new CustomEvent("safeexam-native", { detail: { type: t } })), type);
  const logs = () => page.evaluate("tracker.getLogs().map(l => l.type)") as Promise<string[]>;

  // Bam vao bong bong chat (man hinh mat tieu diem) -> tinh roi bai -> khoa
  await native("blur");
  await expect(page.locator("#viewShield")).toBeVisible();
  await expect(page.locator("#shieldTitle")).toHaveText("BÀI THI ĐÃ BỊ KHOÁ");
  expect(await logs()).toContain("MAT_TIEU_DIEM");
  await native("focus");
  await expect(page.locator("#shieldTitle")).toHaveText("BÀI THI ĐÃ BỊ KHOÁ"); // van khoa: can giam thi
});

// Gia lap da qua khoang 8 giay dau bai / sau khi ghim (Lockdown khai bao bang const -> goi theo ten)
const pastPinGrace = (page: Page) => page.evaluate("Lockdown.startedAt = Lockdown.pinnedAt = Date.now() - 60000");

test("app Android báo có cửa sổ nổi (đề không khoá): hiện màn che bảo tắt bong bóng chat, tắt xong quay lại làm tiếp", async ({ page }) => {
  await startExam(page, "hs_cua_so_noi");
  await pastPinGrace(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("safeexam-native", { detail: { type: "overlay" } })));
  await expect(page.locator("#viewShield")).toBeVisible();
  await expect(page.locator("#shieldReason")).toContainText("bong bóng chat");
  expect(await page.evaluate("tracker.getLogs().map(l => l.type)")).toContain("CUA_SO_NOI");
  await page.locator("#btnShieldResume").click();
  await expect(page.locator("#viewShield")).toBeHidden();
});

// Loi that (bai #18, #19, #26): thong bao "Da ghim ung dung" cua Android de len man hinh vai giay sau khi ghim
// -> app bao "overlay" -> trang che bai, tinh roi bai (de bat khoa thi khoa ngay giay thu 4), ghi vi pham CUA_SO_NOI
test("cửa sổ nổi trong 8 giây đầu / vừa ghim (thông báo ghim của Android): không che bài, không vi phạm, không khoá; sau đó vẫn bắt như cũ", async ({ page }) => {
  await updateRow("exams", examId, { lock_on_leave: true });
  await startExam(page, "hs_vua_ghim");
  const native = (type: string) => page.evaluate(t => window.dispatchEvent(new CustomEvent("safeexam-native", { detail: { type: t } })), type);
  const logs = () => page.evaluate("tracker.getLogs()") as Promise<{ type: string; detail: string }[]>;

  // Vua vao bai: 2 lan cham bi thong bao ghim che (giong bai #26: giay 4 va giay 6)
  await native("overlay");
  await native("overlay");
  await expect(page.locator("#viewShield")).toBeHidden();
  let list = await logs();
  expect(list.map(l => l.type)).not.toContain("CUA_SO_NOI");
  expect(list.filter(l => l.type === "CUA_SO_HE_THONG")).toHaveLength(2);
  expect(await page.evaluate("Lockdown.leaves")).toBe(0);
  expect(await page.evaluate("Lockdown.locked")).toBe(false);
  await answerCurrent(page, FULL_EXAM_RIGHT[0]); // van lam bai binh thuong
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");

  // Bi go ghim roi ghim lai: thong bao ghim hien lai -> 8 giay dau sau khi ghim lai cung bo qua
  await pastPinGrace(page);
  await native("pinned");
  await native("overlay");
  await expect(page.locator("#viewShield")).toBeHidden();

  // Qua 8 giay: cua so noi that (bong bong chat) -> bat nhu cu: vi pham + che + de bat khoa thi khoa
  await pastPinGrace(page);
  await native("overlay");
  await expect(page.locator("#viewShield")).toBeVisible();
  await expect(page.locator("#shieldTitle")).toHaveText("BÀI THI ĐÃ BỊ KHOÁ");
  list = await logs();
  expect(list.map(l => l.type)).toContain("CUA_SO_NOI");
});

test("điện thoại: chạm giữ lâu ghi GIU_LAU (không tính vi phạm), không ghi \"Bấm chuột phải\"; chuột phải thật vẫn ghi CHUOT_PHAI", async ({ page }) => {
  await startExam(page, "hs_cham_giu");
  const fire = (pointerType: string) => page.evaluate(pt => {
    const el = document.getElementById("questionText")!;
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: pt }));
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  }, pointerType);
  await fire("touch");
  let types = await page.evaluate("tracker.getLogs().map(l => l.type)") as string[];
  expect(types).toContain("GIU_LAU");
  expect(types).not.toContain("CHUOT_PHAI");
  await fire("mouse");
  types = await page.evaluate("tracker.getLogs().map(l => l.type)") as string[];
  expect(types).toContain("CHUOT_PHAI");
});

// Gia lap app Android (window.KioskBridge) tren 1 man hinh 1280px rong bang cua so
async function androidPage(browser: Browser, apps = ""): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, screen: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  await page.addInitScript(a => {
    Object.assign(window, {
      KioskBridge: {
        startLock() { }, stopLock() { }, unlock() { }, isDeviceOwner: () => false, releaseDevice() { },
        appVersion: () => "v1.3", accessibilityServices: () => a
      }
    });
  }, apps);
  return page;
}

test("bắt thêm trường hợp (app Android): chia đôi / thu nhỏ cửa sổ che bài", async ({ browser }) => {
  const page = await androidPage(browser);
  await loginStudent(page, "hs_chia_doi");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await expect(page.locator("#viewShield")).toBeHidden();
  const logs = () => page.evaluate("tracker.getLogs().map(l => l.type)") as Promise<string[]>;

  // Cua so hep di so voi man hinh (chia doi man hinh): che bai; lai rong nhu man hinh thi tu het che
  // (Playwright doi ca screen khi doi viewport -> gia lap man hinh rong gap doi cua so)
  const setScreenWidth = (w: number) => page.evaluate(sw => {
    Object.defineProperty(window.screen, "width", { configurable: true, get: () => sw });
    window.dispatchEvent(new Event("resize"));
  }, w);
  await setScreenWidth(2560);
  await expect(page.locator("#viewShield")).toBeVisible();
  await expect(page.locator("#shieldReason")).toContainText("chia đôi / thu nhỏ");
  expect(await logs()).toContain("CHIA_MAN_HINH");
  await setScreenWidth(1280);
  await expect(page.locator("#viewShield")).toBeHidden(); // het chia doi -> tu an man che

  // App bao chia doi man hinh
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("safeexam-native", { detail: { type: "split" } })));
  await expect(page.locator("#viewShield")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("safeexam-native", { detail: { type: "split-off" } })));
  await expect(page.locator("#viewShield")).toBeHidden();
});

test("bắt thêm trường hợp (máy tính): cửa sổ chưa phóng to không bị coi là chia đôi; PrintScreen, kéo thả, in trang được ghi lại", async ({ page }) => {
  await startExam(page, "hs_truong_hop"); // man hinh gia lap 1920px, cua so 1280px
  await expect(page.locator("#viewShield")).toBeHidden();
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "PrintScreen" }));
    const drop = new Event("drop", { bubbles: true, cancelable: true });
    document.getElementById("questionText")!.dispatchEvent(drop);
    window.dispatchEvent(new Event("beforeprint"));
  });
  const types = await page.evaluate("tracker.getLogs().map(l => l.type)") as string[];
  for (const t of ["CHUP_MAN_HINH", "KEO_THA", "IN_TRANG"]) expect(types).toContain(t);
  expect(types).not.toContain("CHIA_MAN_HINH");
});

test("app Android: ghi tên ứng dụng trợ năng đang bật khi bắt đầu làm bài (không tính vi phạm)", async ({ browser }) => {
  const page = await androidPage(browser, "com.giai.bai.ai, com.tu.dong.bam");
  await loginStudent(page, "hs_tro_nang");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  const logs = await page.evaluate("tracker.getLogs()") as { type: string; detail: string }[];
  const row = logs.find(l => l.type === "UNG_DUNG_TRO_NANG");
  expect(row?.detail).toContain("com.giai.bai.ai, com.tu.dong.bam");
});

test("app Android giữ ghim: mới vào chưa ghim thì chỉ che (không vi phạm); đã ghim mà bị gỡ thì che + GO_GHIM + khoá; Quay lại thì hỏi ghim lại", async ({ browser }) => {
  await updateRow("exams", examId, { lock_on_leave: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, screen: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const w = window as unknown as { __pinRequests: number };
    w.__pinRequests = 0;
    Object.assign(window, {
      KioskBridge: {
        startLock() { w.__pinRequests++; }, stopLock() { }, unlock() { }, isDeviceOwner: () => false, releaseDevice() { },
        appVersion: () => "v1.4", accessibilityServices: () => ""
      }
    });
  });
  const native = (t: string) => page.evaluate(x => window.dispatchEvent(new CustomEvent("safeexam-native", { detail: { type: x } })), t);
  const types = () => page.evaluate("tracker.getLogs().map(l => l.type)") as Promise<string[]>;
  await loginStudent(page, "hs_ghim");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();

  // Moi vao: Android hoi "Ghim ung dung?" -> chua ghim: che bai, khong tinh roi bai, khong khoa
  await native("unpinned");
  await expect(page.locator("#viewShield")).toBeVisible();
  await expect(page.locator("#shieldReason")).toContainText("Bấm \"Ghim\"");
  await expect(page.locator("#shieldTitle")).not.toHaveText("BÀI THI ĐÃ BỊ KHOÁ");
  expect(await types()).not.toContain("GO_GHIM");
  await native("pinned");
  await expect(page.locator("#viewShield")).toBeHidden();

  // Da ghim roi bi go ghim: ghi GO_GHIM, tinh roi bai -> de bat khoa thi khoa
  await native("unpinned");
  await expect(page.locator("#viewShield")).toBeVisible();
  await expect(page.locator("#shieldTitle")).toHaveText("BÀI THI ĐÃ BỊ KHOÁ");
  expect(await types()).toContain("GO_GHIM");
  await ctx.close();
});

test("app Android: gỡ ghim (đề không khoá) → che bài; bấm Quay lại bài thi thì hỏi ghim lại, ghim xong làm tiếp", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, screen: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const w = window as unknown as { __pinRequests: number };
    w.__pinRequests = 0;
    Object.assign(window, {
      KioskBridge: {
        startLock() { w.__pinRequests++; }, stopLock() { }, unlock() { }, isDeviceOwner: () => false, releaseDevice() { },
        appVersion: () => "v1.4", accessibilityServices: () => ""
      }
    });
  });
  const native = (t: string) => page.evaluate(x => window.dispatchEvent(new CustomEvent("safeexam-native", { detail: { type: x } })), t);
  await loginStudent(page, "hs_ghim_2");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await native("pinned");
  await native("unpinned");
  await expect(page.locator("#shieldReason")).toContainText("đã bị gỡ ghim");
  const before = await page.evaluate("window.__pinRequests") as number;
  await page.locator("#btnShieldResume").click();
  expect(await page.evaluate("window.__pinRequests")).toBe(before + 1);
  await expect(page.locator("#viewShield")).toBeVisible(); // van chua ghim
  await native("pinned");
  await expect(page.locator("#viewShield")).toBeHidden();
  await ctx.close();
});

test("app Android: vào bài lúc chưa ghim (hỏi isPinned) → che bài chờ bấm Ghim, không tính vi phạm", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, screen: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    Object.assign(window, {
      KioskBridge: {
        startLock() { }, stopLock() { }, unlock() { }, isDeviceOwner: () => false, releaseDevice() { },
        appVersion: () => "v1.4", accessibilityServices: () => "", isPinned: () => false
      }
    });
  });
  await loginStudent(page, "hs_ghim_3");
  await page.getByRole("button", { name: "Vào làm bài" }).click();
  await expect(page.locator("#viewShield")).toBeVisible();
  await expect(page.locator("#shieldReason")).toContainText("Bấm \"Ghim\"");
  expect(await page.evaluate("tracker.getLogs().map(l => l.type)")).not.toContain("GO_GHIM");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("safeexam-native", { detail: { type: "pinned" } })));
  await expect(page.locator("#viewShield")).toBeHidden();
  await ctx.close();
});

test("trả lời sai được chấm 0, đúng sai chấm theo thang THPT", async ({ page }) => {
  acceptDialogs(page);
  await startExam(page, "hs_lam_sai");
  await answerAll(page, [
    { kind: "option", index: 0 },                       // sai
    { kind: "option", index: 0 },                       // dung
    { kind: "tf", values: [true, true, true, true] },   // dung 2/4 y -> 0,25
    { kind: "text", value: "0,6" },                     // sai
    { kind: "text", value: "Hà Nội" },                  // dung
    { kind: "text", value: "Phản chứng" }               // tu luan: ket qua cuoi (giao vien cham)
  ]);
  await submitExam(page);
  await expect(page.locator("#finalScore")).toHaveText("2,25 / 5");
});

test("ô số nhập sai định dạng thì báo lỗi và không tính là đã trả lời", async ({ page }) => {
  await startExam(page, "hs_sai_dinh_dang");
  await page.locator(".q-nav-btn").nth(3).click(); // cau tra loi ngan
  await answerCurrent(page, { kind: "text", value: "3//4" });
  await expect(page.locator(".field-error")).toBeVisible();
  await expect(page.locator(".q-nav-btn").nth(3)).toHaveClass(/invalid/);
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 0 / 6");
});

test("đề bật khoá khi rời trang: tải lại giữa chừng giữ bài làm nhưng bài bị khoá", async ({ page }) => {
  await updateRow("exams", examId, { lock_on_leave: true });
  await startExam(page, "hs_tai_lai");
  await answerCurrent(page, FULL_EXAM_RIGHT[0]);
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");

  page.on("dialog", d => void d.accept()); // hop thoai "roi trang?"
  await page.reload();
  await page.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await expect(page.locator("#shieldTitle")).toHaveText("BÀI THI ĐÃ BỊ KHOÁ");
  await page.locator("#shieldCode").fill(PROCTOR_PASSWORD);
  await page.locator("#btnShieldUnlock").click();
  await expect(page.locator("#viewShield")).toBeHidden();
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");
});

test("thoát khẩn cấp: sai mật khẩu bị ghi log, đúng mật khẩu thì thoát và giữ bài", async ({ page }) => {
  await startExam(page, "hs_thoat");
  await answerCurrent(page, FULL_EXAM_RIGHT[0]);

  await page.getByRole("button", { name: "Thoát khẩn cấp (Giám thị)" }).first().click();
  await page.locator("#exitReason").fill("Thí sinh mệt");
  await page.locator("#proctorInput").fill("sai-mat-khau");
  await page.locator("#btnConfirmExit").click();
  await expect(page.locator("#unlockError")).toBeVisible();
  await expect(page.locator("#unlockError")).toContainText("Còn 4 lần thử");

  await page.locator("#proctorInput").fill(PROCTOR_PASSWORD);
  await page.locator("#btnConfirmExit").click();
  // Ve danh sach de (khong dang xuat, khong dong app)
  await expect(page.locator("#viewExamList")).toBeVisible();
  await expect(page.locator("#viewExamPlay")).toBeHidden();
  await expect(page).toHaveURL(/exam\.html\?user=hs_thoat/);

  const { exam_events, exam_results } = await dbState();
  expect(exam_events.map(e => e.type)).toEqual(["SAI_MAT_KHAU", "THOAT_KHAN_CAP"]);
  expect(exam_events[1]).toMatchObject({ exam_id: examId, student_name: "hs_thoat" });
  expect(String(exam_events[1].detail)).toContain("Thí sinh mệt");
  expect(exam_results).toHaveLength(0); // chua nop

  // Vao lai ngay tu danh sach de: bai lam con nguyen
  await expect(page.locator(".card", { hasText: FULL_EXAM.title })).toContainText("Đang làm dở");
  await page.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");
});

test("đề bật khoá khi rời trang: rời bài là khoá ngay; tải lại không gỡ được; chỉ mã giám thị mở được", async ({ page }) => {
  await updateRow("exams", examId, { lock_on_leave: true });
  await startExam(page, "hs_roi_bai");
  await answerCurrent(page, FULL_EXAM_RIGHT[0]);
  const shield = page.locator("#viewShield");

  // Roi bai lan dau: khoa ngay, quay lai van bi che, khong co nut quay lai
  await leaveExam(page);
  await returnToExam(page);
  await expect(shield).toBeVisible();
  await expect(page.locator("#shieldTitle")).toHaveText("BÀI THI ĐÃ BỊ KHOÁ");
  await expect(page.locator("#btnShieldResume")).toBeHidden();

  // Tai lai trang de "thoat khoa" -> van bi khoa
  page.on("dialog", d => void d.accept());
  await page.reload();
  await page.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await expect(page.locator("#shieldTitle")).toHaveText("BÀI THI ĐÃ BỊ KHOÁ");
  await expect(shield).toBeVisible();

  // Sai ma -> bao loi; dung ma cua de -> mo khoa, bai lam con nguyen
  await page.locator("#shieldCode").fill("000000");
  await page.locator("#btnShieldUnlock").click();
  await expect(page.locator("#shieldError")).toBeVisible();
  await expect(page.locator("#shieldError")).toContainText("Còn 4 lần thử");
  await page.locator("#shieldCode").fill(PROCTOR_PASSWORD);
  await page.locator("#btnShieldUnlock").click();
  await expect(shield).toBeHidden();
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");

  const { exam_events } = await dbState();
  expect(exam_events.map(e => e.type)).toEqual(["SAI_MAT_KHAU", "MO_KHOA"]);

  // Roi tiep -> khoa lai ngay
  await leaveExam(page);
  await returnToExam(page);
  await expect(page.locator("#shieldTitle")).toHaveText("BÀI THI ĐÃ BỊ KHOÁ");
});

test("mặc định (tắt khoá): rời trang chỉ cảnh báo + ghi nhật ký, tự quay lại làm tiếp, không cần mã", async ({ page }) => {
  await startExam(page, "hs_mac_dinh");
  await leaveExam(page);
  await expect(page.locator("#viewShield")).toBeVisible();
  await expect(page.locator("#shieldTitle")).toHaveText("BẠN ĐÃ RỜI BÀI THI");
  await expect(page.locator("#shieldLocked")).toBeHidden();
  await returnToExam(page);
  await expect(page.locator("#viewShield")).toBeHidden();
  await leaveExam(page);
  await returnToExam(page);
  await expect(page.locator("#viewShield")).toBeHidden(); // khong bao gio bi khoa
  await answerCurrent(page, FULL_EXAM_RIGHT[0]);
  await expect(page.locator("#answeredStatus")).toHaveText("Đã trả lời: 1 / 6");
});

test("nộp bài xong: không có nút thoát, chỉ xem lịch sử hoặc về trang đề thi", async ({ page }) => {
  acceptDialogs(page);
  await startExam(page, "hs_sau_nop");
  await answerAll(page, FULL_EXAM_RIGHT);
  await submitExam(page);
  const done = page.locator("#viewLockScreen");
  await expect(done).toBeVisible();
  await expect(done.getByRole("button")).toHaveText(["📷 Nộp ảnh tự luận", "🏠 Về trang chủ", "Xem lịch sử làm bài"]);
  await done.getByRole("button", { name: "Về trang chủ" }).click();
  await expect(page.locator("#viewExamList")).toBeVisible();
  await expect(page.locator(".card", { hasText: FULL_EXAM.title })).toContainText("Đã nộp");
});

// Luat R2: nop bai dung modal trong trang, KHONG dung confirm()/alert() cua trinh duyet
test("nộp bài: modal \"Bạn có chắc chắn đã hoàn thành bài thi chưa?\" (Huỷ / Nộp) → trang tổng kết → về trang chủ", async ({ page }) => {
  const nativeDialogs: string[] = [];
  page.on("dialog", d => { nativeDialogs.push(d.message()); void d.dismiss(); });
  await startExam(page, "hs_modal_nop");
  await answerAll(page, FULL_EXAM_RIGHT);

  // Huy: van o bai, chua luu gi
  await page.locator("#btnSubmit").click();
  const modal = page.locator("#submitConfirmModal");
  await expect(modal).toBeVisible();
  await expect(modal.locator("#submitConfirmTitle")).toHaveText("Bạn có chắc chắn đã hoàn thành bài thi chưa?");
  await expect(modal.locator("#submitConfirmText")).toContainText("6 / 6 câu");
  await modal.locator("#btnSubmitCancel").click();
  await expect(modal).toBeHidden();
  await expect(page.locator("#viewExamPlay")).toBeVisible();
  await expect(page.locator("#viewShield")).toBeHidden(); // modal trong trang khong tinh la roi bai
  expect((await dbState()).exam_results).toHaveLength(0);

  // Nop: cham bang tay (cam ung) cung bam duoc
  await page.locator("#btnSubmit").click();
  await expect(modal).toBeVisible();
  await modal.locator("#btnSubmitConfirm").dispatchEvent("click");
  const done = page.locator("#viewLockScreen");
  await expect(done).toBeVisible();
  await expect(modal).toBeHidden();
  await expect(done.locator("#resultExamTitle")).toHaveText(FULL_EXAM.title);
  await expect(done.locator("#resultStudent")).toContainText("hs_modal_nop");
  await expect(done.locator("#resultPoints")).toContainText("5 / 5");
  await expect(done.locator("#resultAnswered")).toHaveText("6 / 6");
  await expect(done.locator("#resultPendingRow")).toBeVisible();
  await expect(done.locator("#resultPending")).toHaveText("1 câu");
  await expect(done.locator("#resultDuration")).toContainText("phút");
  await expect(done.locator("#resultSubmittedAt")).not.toHaveText("--");
  await expect(done.locator("#resultUnpinNote")).toBeHidden(); // trinh duyet thuong: khong co ghim man hinh
  expect((await dbState()).exam_results).toHaveLength(1);

  await done.getByRole("button", { name: "Về trang chủ" }).click();
  await expect(page.locator("#viewExamList")).toBeVisible();
  expect(nativeDialogs).toEqual([]);
});

test("app Android: nộp xong tự bỏ ghim đúng 1 lần + báo trước Android có thể hỏi mã khoá máy", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, screen: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, number>;
    w.__locks = 0; w.__unlocks = 0;
    Object.assign(window, {
      KioskBridge: {
        startLock() { w.__locks++; }, stopLock() { }, unlock() { w.__unlocks++; }, isDeviceOwner: () => false, releaseDevice() { },
        isPinned: () => true, appVersion: () => "v1.4", accessibilityServices: () => ""
      }
    });
  });
  const nativeDialogs: string[] = [];
  page.on("dialog", d => { nativeDialogs.push(d.message()); void d.dismiss(); });
  await startExam(page, "hs_android_nop");
  expect(await page.evaluate("window.__locks")).toBeGreaterThan(0);
  await answerAll(page, FULL_EXAM_RIGHT);
  await page.locator("#btnSubmit").click();
  await page.locator("#submitConfirmModal #btnSubmitCancel").click();
  expect(await page.evaluate("window.__unlocks")).toBe(0); // huy: van ghim
  await submitExam(page);
  await expect(page.locator("#viewLockScreen")).toBeVisible();
  await expect(page.locator("#resultUnpinNote")).toBeVisible();
  await expect(page.locator("#resultUnpinNote")).toContainText("mã khoá máy");
  expect(await page.evaluate("window.__unlocks")).toBe(1);
  expect(nativeDialogs).toEqual([]);
  await ctx.close();
});

// Luat R2: trang hoc sinh khong con hop thoai goc nao (dang xuat, loi vao de)
test("đăng xuất và lỗi vào đề dùng modal trong trang (Huỷ / Đăng xuất, Đóng), không có hộp thoại gốc", async ({ page }) => {
  const nativeDialogs: string[] = [];
  page.on("dialog", d => { nativeDialogs.push(d.message()); void d.dismiss(); });
  await seed("exams", [{ ...FULL_EXAM, title: "Đề rỗng", questions: [] }]);
  await loginStudent(page, "hs_dang_xuat");

  // De chua co cau hoi -> modal thong bao, van o danh sach de
  await page.locator(".card", { hasText: "Đề rỗng" }).getByRole("button", { name: "Vào làm bài" }).click();
  const notice = page.locator("#examNoticeModal");
  await expect(notice).toBeVisible();
  await expect(notice.locator("#examNoticeText")).toContainText("chưa có nội dung câu hỏi");
  await notice.getByRole("button", { name: "Đóng" }).click();
  await expect(notice).toBeHidden();
  await expect(page.locator("#viewExamList")).toBeVisible();

  // Dang xuat: Huy thi o lai, Dang xuat thi ve trang dang nhap
  await page.locator("#btnLogout").click();
  const modal = page.locator("#logoutConfirmModal");
  await expect(modal).toBeVisible();
  await modal.getByRole("button", { name: "Huỷ" }).click();
  await expect(modal).toBeHidden();
  await expect(page).toHaveURL(/exam\.html/);
  await page.locator("#btnLogout").click();
  await modal.locator("#btnLogoutConfirm").dispatchEvent("click"); // cham (cam ung)
  await expect(page).toHaveURL(/index\.html/);
  expect(nativeDialogs).toEqual([]);
});
