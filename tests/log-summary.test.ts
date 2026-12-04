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
