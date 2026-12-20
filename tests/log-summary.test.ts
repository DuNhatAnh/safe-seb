// Tong hop nhat ky thao tac (public/js/log-summary.js) cho cua so "Xem chi tiet" cua admin
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(import.meta.dirname, "..", "public", "js", "log-summary.js"), "utf8"), context);
const { summarizeAttempt, formatDuration } = vm.runInContext("({ summarizeAttempt, formatDuration })", context);

const T0 = Date.parse("2026-12-03T12:06:35.000Z");
const at = (sec: number) => new Date(T0 + sec * 1000).toISOString();
const log = (sec: number, type: string, detail = "", question_index: number | null = null, selected_option: unknown = null) =>
  ({ time: "", timestamp: at(sec), type, detail, question_index, selected_option });
const single = (part = 0) => ({ type: "single", part });

test("bài cũ (không có CHUYEN_CAU): ước lượng, bắt khoảng trống dài + chuỗi trả lời nhanh không đổi đáp án", () => {
  // Giong bai #26: 10 phut khong thao tac roi chon 6 cau, moi cau 2-4 giay
  const logs = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(594, "CHON_DAP_AN", "Câu 1: chọn B", 1, 1),
    log(597, "CHON_DAP_AN", "Câu 2: chọn A", 2, 0),
    log(600, "CHON_DAP_AN", "Câu 3: chọn C", 3, 2),
    log(602, "CHON_DAP_AN", "Câu 4: chọn B", 4, 1),
    log(605, "CHON_DAP_AN", "Câu 5: chọn C", 5, 2),
    log(608, "CHON_DAP_AN", "Câu 6: chọn A", 6, 0),
    log(1838, "NOP_BAI", "Gửi bài")
  ];
  const s = summarizeAttempt(logs, [single(), single(), single(), single(), single(), single(), { type: "essay_manual", part: 1 }]);
  assert.equal(s.precise, false);
  assert.equal(s.totalMs, 1838_000);
  assert.equal(s.firstAnswerAt - s.start, 594_000);
  assert.equal(s.afterLastAnswerMs, 1230_000);
  // Cau 1 cach thao tac truoc 594 giay -> khong nam trong chuoi nhanh; cau 2-6: 5 cau < 5 giay
  assert.deepEqual(JSON.parse(JSON.stringify(s.fastStreaks)), [{ from: 2, to: 6, count: 5, avgMs: 2800 }]);
  assert.equal(s.idleGaps.length, 2); // 594 giay dau bai + 1230 giay truoc khi nop
  assert.equal(s.idleGaps[1].beforeType, "NOP_BAI");
  assert.equal(s.questions[6].partNum, 1); // Phan II · Cau 1
  assert.equal(s.parts.length, 2);
});

test("bài mới (có CHUYEN_CAU): thời gian xem từng câu, số lần mở, đổi đáp án, đánh dấu", () => {
  const logs = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(30, "CHON_DAP_AN", "Câu 1: chọn A", 1, 0),
    log(40, "CHON_DAP_AN", "Câu 1: chọn B (đổi từ A)", 1, 1),
    log(45, "CHUYEN_CAU", "Câu 1 → Câu 2 (bấm Câu tiếp) · ở câu 1: 45 giây", 1, 2),
    log(47, "DANH_DAU", "Câu 2: đánh dấu để xem lại", 2),
    log(60, "CHUYEN_CAU", "Câu 2 → Câu 3 (bấm bảng số câu) · ở câu 2: 15 giây", 2, 3),
    log(64, "NHAP_DAP_AN", "Câu 3: nhập \"12\"", 3, "12"),
    log(70, "CHUYEN_CAU", "Câu 3 → Câu 2 (bấm Câu trước) · ở câu 3: 10 giây", 3, 2),
    log(78, "CHON_DAP_AN", "Câu 2: chọn D", 2, 3),
    log(80, "BO_DANH_DAU", "Câu 2: bỏ đánh dấu", 2),
    log(100, "NOP_BAI", "Gửi bài")
  ];
  const s = summarizeAttempt(logs, [single(), single(), { type: "fill", part: 1 }]);
  assert.equal(s.precise, true);
  const [q1, q2, q3] = s.questions;
  assert.equal(q1.visits, 1);
  assert.equal(q1.viewMs, 45_000);
  assert.equal(q1.firstAnswerAfterMs, 30_000);
  assert.equal(q1.answerEvents, 2);
  assert.equal(q1.changes, 1);
  assert.equal(q2.visits, 2);
  assert.equal(q2.viewMs, 15_000 + 30_000); // 45->60 va 70->100 (nop bai)
  assert.equal(q2.firstAnswerAfterMs, 8_000); // mo lai luc 70, chon luc 78
  assert.equal(q2.flagged, false); // da bo danh dau
  assert.equal(q3.viewMs, 10_000);
  assert.equal(q3.firstAnswerAfterMs, 4_000);
  // Tong thoi gian xem = tong thoi gian bai (khong co khoang nao bi bo sot)
  assert.equal(s.questions.reduce((sum: number, q: { viewMs: number }) => sum + q.viewMs, 0), s.totalMs);
  assert.deepEqual(JSON.parse(JSON.stringify(s.parts.map((p: { part: number; ms: number }) => [p.part, p.ms]))), [[0, 90_000], [1, 10_000]]);
  assert.equal(s.fastStreaks.length, 0);
});

test("vào lại bài dở dang (KHOI_PHUC): thời gian tắt app không tính cho câu nào, mở lại ở câu 1", () => {
  const logs = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(20, "CHUYEN_CAU", "", 1, 2),
    log(50, "CHON_DAP_AN", "Câu 2: chọn A", 2, 0),
    log(500, "KHOI_PHUC", "Vào lại bài làm dở dang"),
    log(510, "NOP_BAI", "Gửi bài")
  ];
  const s = summarizeAttempt(logs, [single(), single()]);
  assert.equal(s.questions[0].visits, 2);
  assert.equal(s.questions[0].viewMs, 20_000 + 10_000);
  assert.equal(s.questions[1].viewMs, 30_000); // 20 -> 50 (log cuoi truoc khi tat app)
});

test("không có log / log hỏng: không lỗi", () => {
  assert.equal(summarizeAttempt([], []).start, null);
  assert.equal(summarizeAttempt(null, null).questions.length, 0);
  const s = summarizeAttempt([{ type: "BAT_DAU", timestamp: "sai" }, log(0, "CHON_DE"), log(5, "CHUYEN_CAU", "", 1, 99)], [single()]);
  assert.equal(s.questions[0].viewMs, 5_000);
});

test("formatDuration: giây có phẩy, phút + giây, giờ", () => {
  assert.equal(formatDuration(4200), "4,2 giây");
  assert.equal(formatDuration(588_600), "9 phút 49 giây");
  assert.equal(formatDuration(120_000), "2 phút");
  assert.equal(formatDuration(3_725_000), "1 giờ 2 phút 5 giây");
  assert.equal(formatDuration(null), "--");
});

test("rời bài 1 lần (có QUAY_LAI): tính đúng câu, thời gian rời và thời gian trả lời sau khi quay lại", () => {
  const logs = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(10, "CHUYEN_CAU", "", 1, 2),
    log(20, "MAT_TIEU_DIEM", "Màn hình bài thi mất tiêu điểm"),
    log(186, "QUAY_LAI", "Quay lại bài thi sau 2 phút 46 giây (đang ở câu 2)", 2, 166),
    log(227, "CHON_DAP_AN", "Câu 2: chọn A", 2, 0),
    log(240, "NOP_BAI", "Gửi bài")
  ];
  const s = summarizeAttempt(logs, [single(), single()]);
  assert.equal(s.awayEstimated, false);
  assert.equal(s.awayTotalMs, 166_000);
  assert.equal(s.awayPeriods.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(s.awayPeriods[0])), {
    from: Date.parse(at(20)),
    to: Date.parse(at(186)),
    ms: 166_000,
    question: 2,
    estimated: false,
    unreturned: false,
    firstAnswerAfterMs: 41_000,
    firstAnswerQuestion: 2
  });
});

test("nhiều lần rời + lần rời bị lược MAT_TIEU_DIEM (dưới 2 giây): vẫn đủ số lần và tổng thời gian", () => {
  const logs = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    { ...log(10, "MAT_TIEU_DIEM"), timestamp: new Date(T0 + 10_000).toISOString() },
    { ...log(10, "QUAY_LAI", "Quay lại bài thi sau 1 giây (đang ở câu 1)", 1, 1), timestamp: new Date(T0 + 10_500).toISOString() },
    // Lan 2 bat dau luc 10.8s (duoi 2s -> bi luoc MAT_TIEU_DIEM), quay lai luc 11.4s (lam tron 1s)
    { ...log(11, "QUAY_LAI", "Quay lại bài thi sau 1 giây (đang ở câu 1)", 1, 1), timestamp: new Date(T0 + 11_400).toISOString() },
    log(50, "MAT_TIEU_DIEM"),
    log(80, "QUAY_LAI", "Quay lại bài thi sau 30 giây (đang ở câu 1)", 1, 30),
    log(100, "NOP_BAI")
  ];
  const s = summarizeAttempt(logs, [single()]);
  assert.equal(s.awayPeriods.length, 3);
  assert.equal(s.awayTotalMs, 500 + 900 + 30_000);
});

test("các khoảng rời bài chồng nhau được gộp lại, không cộng trùng thời gian", () => {
  const logs = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(10, "MAT_TIEU_DIEM"),
    log(15, "ROI_MAN_HINH"),
    log(30, "QUAY_LAI", "Quay lại bài thi sau 20 giây (đang ở câu 1)", 1, 20),
    // Gia su them 1 QUAY_LAI khac chong lan vao khoang [20, 35]
    log(35, "QUAY_LAI", "Quay lại bài thi sau 15 giây (đang ở câu 1)", 1, 15),
    log(50, "NOP_BAI")
  ];
  const s = summarizeAttempt(logs, [single()]);
  assert.equal(s.awayPeriods.length, 1);
  assert.equal(s.awayTotalMs, 25_000);
  assert.equal(s.awayPeriods[0].from, Date.parse(at(10)));
  assert.equal(s.awayPeriods[0].to, Date.parse(at(35)));
});

test("bài cũ (không có QUAY_LAI): gộp các MAT_TIEU_DIEM liên tiếp, tính tối đa đến thao tác kế tiếp", () => {
  // Kieu bai #34/#35: nhieu blur lien tiep roi moi chon dap an
  const logs = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(10, "CHUYEN_CAU", "", 1, 2),
    log(20, "MAT_TIEU_DIEM"),
    log(25, "MAT_TIEU_DIEM"),
    log(32, "MAT_MANG"), // log mang khong phai thao tac quay lai
    log(65, "CHON_DAP_AN", "Câu 2: chọn C", 2, 2),
    log(100, "NOP_BAI")
  ];
  const s = summarizeAttempt(logs, [single(), single()]);
  assert.equal(s.awayEstimated, true);
  assert.equal(s.awayPeriods.length, 1);
  assert.equal(s.awayPeriods[0].estimated, true);
  assert.equal(s.awayPeriods[0].question, 2);
  assert.equal(s.awayPeriods[0].from, Date.parse(at(20)));
  assert.equal(s.awayPeriods[0].to, Date.parse(at(65)));
  assert.equal(s.awayTotalMs, 45_000);
});

test("chưa quay lại đến lúc nộp (mới & cũ): ghi nhận khoảng rời kết thúc ở lúc nộp", () => {
  const logsNew = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(30, "MAT_TIEU_DIEM"),
    log(90, "QUAY_LAI", "Chưa quay lại bài thi đến lúc nộp bài (rời 1 phút, đang ở câu 1)", 1, 60),
    log(90, "NOP_BAI")
  ];
  const sNew = summarizeAttempt(logsNew, [single()]);
  assert.equal(sNew.awayPeriods.length, 1);
  assert.equal(sNew.awayPeriods[0].unreturned, true);
  assert.equal(sNew.awayPeriods[0].estimated, false);
  assert.equal(sNew.awayPeriods[0].firstAnswerAfterMs, null);
  assert.equal(sNew.awayTotalMs, 60_000);

  const logsOld = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(30, "MAT_TIEU_DIEM"),
    log(90, "NOP_BAI")
  ];
  const sOld = summarizeAttempt(logsOld, [single()]);
  assert.equal(sOld.awayPeriods.length, 1);
  assert.equal(sOld.awayPeriods[0].unreturned, true);
  assert.equal(sOld.awayPeriods[0].estimated, true);
  assert.equal(sOld.awayTotalMs, 60_000);
});

test("bài cũ: CUA_SO_NOI (chạm lại vào bài thi) kết thúc lần rời, không tính dồn đến lúc trả lời (mốc thật bài #35)", () => {
  const m = (min: number, sec: number) => min * 60 + sec;
  const logs = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(m(9, 25), "CHUYEN_CAU", "", 13, 14),
    log(m(14, 54), "MAT_TIEU_DIEM"),
    log(m(18, 16), "CUA_SO_NOI"), log(m(18, 20), "CUA_SO_NOI"), log(m(18, 22), "CUA_SO_NOI"),
    log(m(18, 26), "CHON_DAP_AN", "Câu 14: ý d chọn Đúng", 14, 1),
    log(m(26, 52), "CHUYEN_CAU", "", 18, 19),
    log(m(27, 45), "MAT_TIEU_DIEM"),
    log(m(34, 23), "CUA_SO_NOI"),
    log(m(35, 24), "NHAP_DAP_AN", "Câu 19", 19),
    log(m(35, 24), "CHUYEN_CAU", "", 19, 20),
    log(m(38, 36), "MAT_TIEU_DIEM"),
    log(m(42, 1), "CUA_SO_NOI"),
    log(m(42, 1), "MAT_TIEU_DIEM"), // vua cham lai thi mat tieu diem lan nua -> lan roi thu 4
    log(m(43, 48), "NHAP_DAP_AN", "Câu 20", 20),
    log(m(51, 27), "NOP_BAI")
  ];
  const s = summarizeAttempt(logs, Array.from({ length: 21 }, () => single()));
  assert.equal(s.awayEstimated, true);
  assert.deepEqual(Array.from(s.awayPeriods as { question: number; ms: number }[], p => [p.question, p.ms / 1000]),
    [[14, m(3, 22)], [19, m(6, 38)], [20, m(3, 25)], [20, m(1, 47)]]);
});

test("bài mới: CUA_SO_NOI trước QUAY_LAI không làm tách / sai lần rời chính xác", () => {
  const logs = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(20, "MAT_TIEU_DIEM"),
    log(200, "CUA_SO_NOI"),
    log(203, "QUAY_LAI", "Quay lại bài thi sau 3 phút 3 giây (đang ở câu 1)", 1, 183),
    log(300, "NOP_BAI")
  ];
  const s = summarizeAttempt(logs, [single()]);
  assert.equal(s.awayPeriods.length, 1);
  assert.equal(s.awayEstimated, false);
  assert.equal(s.awayTotalMs, 183_000);
});

test("đóng rồi mở lại bong bóng dưới nửa giây, lần sau rời lâu: vẫn là 2 lần rời", () => {
  const logs = [
    log(0, "BAT_DAU"), log(0, "CHON_DE"),
    log(10, "MAT_TIEU_DIEM"),
    log(10.8, "QUAY_LAI", "Quay lại bài thi sau 1 giây (đang ở câu 1)", 1, 1),
    // Roi lai luc 11.0s (MAT_TIEU_DIEM bi luoc), quay lai sau 180.6s -> ghi tron 181 giay
    log(191.6, "QUAY_LAI", "Quay lại bài thi sau 3 phút 1 giây (đang ở câu 1)", 1, 181),
    log(300, "NOP_BAI")
  ];
  const s = summarizeAttempt(logs, [single()]);
  assert.equal(s.awayPeriods.length, 2);
  assert.equal(s.awayTotalMs, 800 + 180_800);
});
