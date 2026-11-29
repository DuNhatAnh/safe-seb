// Chuc nang quan trong 1: admin dang nhap, nhap de bang JSON, xuat ban
import { expect, test } from "@playwright/test";
import { PROCTOR_PASSWORD } from "./support/env.ts";
import { FULL_EXAM, IMPORT_JSON, IMPORT_JSON_NEW_STRUCTURE } from "./support/fixtures.ts";
import { acceptDialogs, dbState, importJson, loginAdmin, resetDb, seed, examMenu } from "./support/helpers.ts";

test.beforeEach(async () => {
  await resetDb();
});

test("sai mật khẩu admin thì không vào được trang quản trị", async ({ page }) => {
  await loginAdmin(page, "mat-khau-sai");
  await expect(page.locator("#loginErrorBox")).toContainText("không chính xác");
  await expect(page).toHaveURL(/index\.html/);
});

test("trang admin không có token thì bị đẩy về đăng nhập", async ({ page }) => {
  const dialogs = acceptDialogs(page);
  await page.goto("/admin.html");
  await expect(page).toHaveURL(/index\.html/);
  expect(dialogs.join(" ")).toContain("đăng nhập");
});

test("nhập đề JSON → xem trước → xuất bản → lưu vào DB kèm đáp án", async ({ page }) => {
  const dialogs = acceptDialogs(page);
  await loginAdmin(page);
  await expect(page).toHaveURL(/admin\.html/);

  await importJson(page, IMPORT_JSON);

  // Nhan moi cau truc (khong can mau), tu dien tieu de + thoi gian
  await expect(page.locator("#uploadStatus")).toContainText("Đã nhập 3 câu hỏi, 2 phần");
  await expect(page.locator("#examTitle")).toHaveValue(IMPORT_JSON.title);
  await expect(page.locator("#examDuration")).toHaveValue("15");
  await expect(page.locator("#previewCount")).toHaveText("3");
  await expect(page.locator("#previewErrors")).toBeHidden();
  // KaTeX da render cong thuc
  await expect(page.locator("#previewList .katex").first()).toBeVisible();

  await page.locator("#btnSaveExam").click();
  await expect.poll(() => dialogs.join(" ")).toContain("Đã xuất bản đề thi");

  // Danh sach de + DB
  await expect(page.locator("#examTableBody")).toContainText(IMPORT_JSON.title);
  const { exams } = await dbState();
  expect(exams).toHaveLength(1);
  expect(exams[0]).toMatchObject({ title: IMPORT_JSON.title, duration_minutes: 15 });
  expect(exams[0].proctor_code).toMatch(/^\d{6}$/); // server tu gan mat khau rieng 6 so cua de
  const questions = exams[0].questions as Record<string, unknown>[];
  expect(questions).toHaveLength(3);
  expect(questions[0]).toMatchObject({ type: "single", part: 0 });
  // "essay" cu duoc luu thanh dang dien; diem lay mac dinh cua dang (trac nghiem 0,25 · dien 0,5)
  expect(questions[0]).toMatchObject({ points: 0.25 });
  expect(questions[2]).toMatchObject({ type: "fill", part: 1, answers: ["2"], keypad: "number", points: 0.5 });
});

test("JSON cấu trúc tuỳ ý (phần lặp lại dạng, thứ tự lạ) → nhập thẳng, không hỏi mẫu, thêm phần mới bằng tay", async ({ page }) => {
  const dialogs = acceptDialogs(page);
  await loginAdmin(page);
  await importJson(page, IMPORT_JSON_NEW_STRUCTURE);

  await expect(page.locator("#uploadStatus")).toContainText("Đã nhập 2 câu hỏi, 2 phần");
  await expect(page.locator("#previewErrors")).toBeHidden();
  await expect(page.locator(".part-block")).toHaveCount(2);
  // Cau tra loi ngan: dang dien 4 ky tu, ban phim so
  await expect(page.locator(".part-block").nth(1)).toContainText("tối đa 4 ký tự");

  // Them PHAN III (tu luan) bang tay
  await page.locator("#newPartKind").selectOption("essay_manual");
  await page.getByRole("button", { name: "+ Thêm phần" }).click();
  await page.locator("#modalQText").fill("Chứng minh bất đẳng thức.");
  await page.locator("#questionModal").getByRole("button", { name: "Lưu câu hỏi" }).click();
  await expect(page.locator(".part-block")).toHaveCount(3);
  await expect(page.locator(".part-block").nth(2)).toContainText("PHẦN III");

  // Dat diem ca phan I
  await page.locator(".part-points[data-part=\"0\"]").fill("2");
  await page.locator(".part-block").first().getByRole("button", { name: "Áp dụng cả phần" }).click();
  await expect(page.locator("#previewPoints")).toHaveText("3,5");

  await page.locator("#btnSaveExam").click();
  await expect.poll(() => dialogs.join(" ")).toContain("Đã xuất bản đề thi");
  const questions = (await dbState()).exams[0].questions as Record<string, unknown>[];
  expect(questions.map(q => [q.type, q.part, q.points])).toEqual([["true_false", 0, 2], ["fill", 1, 0.5], ["essay_manual", 2, 1]]);
  expect(questions[1]).toMatchObject({ max_length: 4, keypad: "number", answers: ["0,5"] });
});

test("trang Dạng câu hỏi: thêm dạng mới → nhập JSON dùng dạng đó, cài đặt + điểm được chép vào câu", async ({ page }) => {
  const dialogs = acceptDialogs(page);
  await loginAdmin(page);
  await page.getByRole("button", { name: "Dạng câu hỏi" }).click();
  await expect(page.locator("#kindTableBody")).toContainText("short_number");

  await page.getByRole("button", { name: "+ Thêm dạng" }).click();
  await page.locator("#kindName").fill("Điền công thức Hóa");
  await page.locator("#kindId").fill("dien-hoa");
  await page.locator("#kindBase").selectOption("fill");
  await page.locator("#kindPoints").fill("0.25");
  await page.locator("#kindKeypad").selectOption("text");
  await page.getByRole("button", { name: "Lưu dạng" }).click();
  await expect(page.locator("#kindTableBody")).toContainText("dien-hoa");
  const kinds = (await dbState()).app_settings.find(s => s.key === "question_kinds")?.value as { id: string }[];
  expect(kinds.map(k => k.id)).toEqual(["dien-hoa"]);

  // Trung ma dang co san -> bao loi, khong luu
  await page.getByRole("button", { name: "+ Thêm dạng" }).click();
  await page.locator("#kindName").fill("Trùng");
  await page.locator("#kindId").fill("single");
  await page.locator("#kindPoints").fill("1");
  await page.getByRole("button", { name: "Lưu dạng" }).click();
  await expect(page.locator("#kindError")).toContainText("trùng dạng có sẵn");
  await page.locator("#kindModal").getByRole("button", { name: "Huỷ" }).click();

  await page.getByRole("button", { name: "Tạo đề thi" }).click();
  await importJson(page, { title: "Đề Hóa", duration_minutes: 10, parts: [{ type: "dien-hoa", questions: [{ question: "Công thức của nước?", answers: ["H2O"] }] }] });
  await expect(page.locator("#uploadStatus")).toContainText("Đã nhập 1 câu hỏi");
  await page.locator("#btnSaveExam").click();
  await expect.poll(() => dialogs.join(" ")).toContain("Đã xuất bản đề thi");
  expect((await dbState()).exams[0].questions).toEqual([{ type: "fill", question: "Công thức của nước?", answers: ["H2O"], keypad: "text", part: 0, points: 0.25 }]);
});

test("JSON hỏng hoặc sai dữ liệu thì báo lỗi, không xuất bản", async ({ page }) => {
  await loginAdmin(page);

  await importJson(page, "{ \"title\": \"thiếu ngoặc\" ");
  await expect(page.locator("#jsonModalError")).toContainText("JSON không hợp lệ");

  // Trac nghiem khong co dap an dung
  await page.locator("#jsonInputArea").fill(JSON.stringify({
    title: "Sai dữ liệu",
    parts: [{ type: "single", questions: [{ question: "?", options: [{ text: "a" }, { text: "b" }] }] }]
  }));
  await page.getByRole("button", { name: "Nhập đề thi" }).click();
  await expect(page.locator("#jsonModalError")).toBeVisible();
  await expect(page.locator("#previewSection")).toBeHidden();
  expect((await dbState()).exams).toHaveLength(0);
});

test("icon chìa khoá: xem mật khẩu riêng của đề + mật khẩu chung, đổi mật khẩu riêng; bật / tắt cho làm lại nhiều lần (mặc định tắt)", async ({ page }) => {
  acceptDialogs(page);
  const [exam] = await seed("exams", [{ title: "Đề có mã", duration_minutes: 10, questions: [], proctor_code: "111222" }]);
  await loginAdmin(page);

  const row = page.locator("#examTableBody tr", { hasText: "Đề có mã" });
  await examMenu(page, exam.id, "Mật khẩu & cài đặt");
  const code = page.locator("#proctorCodeValue");
  await expect(code).toHaveText("111222");
  await expect(page.locator("#commonPasswordValue")).toHaveText(PROCTOR_PASSWORD);
  await page.getByRole("button", { name: "Đổi mật khẩu riêng" }).click();
  await expect(code).toHaveText(/^\d{6}$/);
  await expect(code).not.toHaveText("111222");
  expect((await dbState()).exams[0].proctor_code).toBe(await code.textContent());

  const retake = page.locator("#allowRetakeEnabled");
  await expect(retake).not.toBeChecked();
  await retake.check();
  await expect(row).toContainText("Làm lại tối đa 3 lần");
  expect((await dbState()).exams[0].allow_retake).toBe(true);
  await retake.uncheck();
  await expect(row).not.toContainText("Làm lại tối đa 3 lần");
  expect((await dbState()).exams[0].allow_retake).toBe(false);
});

// Loi cu: de co dang cau khong nam trong mau de -> xem truoc ve theo dang cua PHAN -> loi JS.
// Nay khong con mau: de cu (short_number / essay) mo ra du cac phan, ve dung dang tung cau, khong bao loi.
test("sửa đề cũ đủ 5 dạng: xem trước vẽ đúng dạng từng câu, đủ các phần, không lỗi JS", async ({ page }) => {
  acceptDialogs(page);
  const pageErrors: string[] = [];
  page.on("pageerror", e => pageErrors.push(e.message));
  const [exam] = await seed("exams", [{ ...FULL_EXAM }]);
  await loginAdmin(page);
  await examMenu(page, exam.id, "✎ Sửa");
  await expect(page.locator("#examEditorHeading")).toHaveText(`Sửa đề thi #${exam.id}`);
  await expect(page.locator("#previewList .pv-card")).toHaveCount(FULL_EXAM.questions.length);
  await expect(page.locator(".part-block")).toHaveCount(5);
  const essay = page.locator("#previewList .pv-card", { hasText: "Thủ đô của Việt Nam?" });
  await expect(essay).toContainText("Hà Nội");
  await expect(page.locator("#previewErrors")).toBeHidden();
  await expect(page.locator("#btnSaveExam")).toBeEnabled();
  await expect(page.locator("#examTableBody tr", { hasText: FULL_EXAM.title })).toContainText("Đang sửa");
  expect(pageErrors).toEqual([]);
});
