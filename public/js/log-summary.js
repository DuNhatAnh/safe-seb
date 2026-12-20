// =====================================================================
// TONG HOP NHAT KY THAO TAC 1 BAI LAM (trang admin: cua so "Xem chi tiet")
// Ham thuan (khong dung DOM) -> unit test duoc (tests/log-summary.test.ts).
//
// Bai moi (co log CHUYEN_CAU): tinh CHINH XAC thoi gian xem tung cau, so lan mo cau.
//   CHUYEN_CAU: question_index = cau vua roi (1..n), selected_option = cau den (1..n).
// Bai cu (chua co CHUYEN_CAU): chi UOC LUONG tu khoang cach giua cac lan tra loi.
// =====================================================================

const SUMMARY_IDLE_MS = 5 * 60 * 1000; // khoang trong khong thao tac dang chu y
const SUMMARY_FAST_MS = 5 * 1000;      // tra loi "rat nhanh"
const SUMMARY_FAST_STREAK = 5;         // so cau lien tiep rat nhanh, khong doi dap an -> canh bao

const ANSWER_LOG_TYPES = ["CHON_DAP_AN", "NHAP_DAP_AN"];
const CHANGE_MARKERS = ["(đổi từ", "(trước:"];
const AWAY_START_TYPES = ["MAT_TIEU_DIEM", "ROI_MAN_HINH"];
// Bai cu chua co QUAY_LAI: lan roi ket thuc o thao tac dau tien tren bai thi. CUA_SO_NOI cung la thao tac:
// app chi ghi khi hoc sinh da cham lai vao bai thi (bai #35). Bai moi: QUAY_LAI den sau se ghi de uoc luong nay.
const AWAY_ACTION_TYPES = ["CHON_DAP_AN", "NHAP_DAP_AN", "CHUYEN_CAU", "DANH_DAU", "BO_DANH_DAU", "KHOI_PHUC", "CUA_SO_NOI"];
const AWAY_ROUNDING_MS = 1000; // QUAY_LAI ghi so giay lam tron -> moc bat dau tinh nguoc co the lech
const AWAY_FINISH_TYPES = ["NOP_BAI", "HET_GIO", "THOAT_KHAN_CAP"];

function summaryTime(log) {
  const t = Date.parse(log && log.timestamp);
  return Number.isFinite(t) ? t : null;
}

// Gop cac khoang roi bai chong lan va tim lan tra loi dau tien sau khi quay lai
function mergeAwayPeriods(raw, answerEvents) {
  const sorted = [...raw].sort((a, b) => a.from - b.from || a.to - b.to);
  const merged = [];
  for (const cur of sorted) {
    const prev = merged[merged.length - 1];
    if (prev && cur.from < prev.to) {
      // Reload khi dang roi: QUAY_LAI chinh xac ghi de uoc luong cua KHOI_PHUC
      if (!cur.estimated && prev.estimated && cur.from <= prev.from + 1500 && cur.to >= prev.to) {
        prev.estimated = false;
        if (cur.question) prev.question = cur.question;
      } else {
        prev.estimated = prev.estimated || cur.estimated;
      }
      if (cur.to >= prev.to) prev.unreturned = cur.unreturned;
      prev.to = Math.max(prev.to, cur.to);
      prev.question = prev.question ?? cur.question;
    } else {
      merged.push({ ...cur });
    }
  }
  return merged.map((p, idx) => {
    const nextFrom = idx + 1 < merged.length ? merged[idx + 1].from : Infinity;
    const ans = !p.estimated && !p.unreturned ? answerEvents.find(a => a.t >= p.to && a.t < nextFrom) : null;
    return {
      from: p.from,
      to: p.to,
      ms: Math.max(0, p.to - p.from),
      question: p.question ?? null,
      estimated: !!p.estimated,
      unreturned: !!p.unreturned,
      firstAnswerAfterMs: ans ? ans.t - p.to : null,
      firstAnswerQuestion: ans ? ans.q : null
    };
  });
}

// logs: action_logs cua bai; answers: mang answers da cham (moi phan tu co type, part) - dung de biet so cau + phan
function summarizeAttempt(logs, answers) {
  const list = (Array.isArray(logs) ? logs : []).filter(l => l && summaryTime(l) !== null);
  const entries = Array.isArray(answers) ? answers : [];
  const count = Math.max(entries.length, ...list.map(l => Number.isInteger(l.question_index) ? l.question_index : 0), 0);

  // So thu tu trong phan (Phan II · Cau 1) de admin doi chieu voi man hinh hoc sinh
  const partCounter = {};
  const questions = Array.from({ length: count }, (_, i) => {
    const e = entries[i] || {};
    const part = Number.isInteger(e.part) ? e.part : 0;
    partCounter[part] = (partCounter[part] || 0) + 1;
    return {
      num: i + 1, part, partNum: partCounter[part], type: e.type || null,
      visits: 0, viewMs: 0, firstAnswerAfterMs: null, answerEvents: 0, changes: 0, flagged: false
    };
  });
  const result = {
    precise: list.some(l => l.type === "CHUYEN_CAU"),
    start: null, end: null, totalMs: 0,
    questions, parts: [], idleGaps: [], fastStreaks: [],
    awayPeriods: [], awayTotalMs: 0, awayEstimated: false,
    firstAnswerAt: null, lastAnswerAt: null, afterLastAnswerMs: null
  };
  if (!list.length) return result;

  result.start = summaryTime(list[0]);
  let cur = 0;            // cau dang mo (index)
  let segStart = result.start;
  let prevTime = result.start;
  let ended = false;
  const firstAnswers = []; // { q, ms } lan tra loi dau tien cua moi cau, theo thu tu
  const answerEvents = []; // { t, q } moi lan tra loi (de tinh thoi gian tra loi sau khi quay lai)
  const rawAway = [];
  let openAwayStart = null;
  let openAwayQuestion = null;
  let lastReturnTime = null;
  if (questions[0]) questions[0].visits = 1;

  const closeSegment = t => {
    if (questions[cur] && t > segStart) questions[cur].viewMs += t - segStart;
    segStart = t;
  };

  for (const log of list) {
    const t = summaryTime(log);
    const gap = t - prevTime;
    if (gap > SUMMARY_IDLE_MS) result.idleGaps.push({ from: prevTime, to: t, ms: gap, beforeType: log.type });

    if (AWAY_START_TYPES.includes(log.type)) {
      if (openAwayStart === null) {
        openAwayStart = t;
        openAwayQuestion = Number.isInteger(log.question_index) ? log.question_index : (result.precise ? cur + 1 : null);
      }
    } else if (log.type === "QUAY_LAI") {
      const hasSecs = log.selected_option !== null && log.selected_option !== undefined && Number.isFinite(Number(log.selected_option));
      const unreturned = /chưa quay lại/i.test(String(log.detail || ""));
      const q = Number.isInteger(log.question_index) ? log.question_index : openAwayQuestion;
      if (openAwayStart !== null) {
        rawAway.push({ from: openAwayStart, to: t, question: q, estimated: false, unreturned });
        openAwayStart = null;
        openAwayQuestion = null;
        lastReturnTime = t;
      } else if (hasSecs) {
        const secs = Math.max(0, Number(log.selected_option));
        let from = Math.max(result.start, t - secs * 1000);
        // Lan roi bi luoc MAT_TIEU_DIEM (< 2s sau lan truoc): tranh giao nhau gia do lam tron giay
        if (lastReturnTime !== null && from < lastReturnTime && lastReturnTime - from <= AWAY_ROUNDING_MS) from = lastReturnTime;
        rawAway.push({ from, to: t, question: q, estimated: false, unreturned });
        lastReturnTime = t;
      }
    } else if (openAwayStart !== null && (AWAY_ACTION_TYPES.includes(log.type) || AWAY_FINISH_TYPES.includes(log.type))) {
      rawAway.push({
        from: openAwayStart,
        to: t,
        question: openAwayQuestion,
        estimated: true,
        unreturned: AWAY_FINISH_TYPES.includes(log.type)
      });
      openAwayStart = null;
      openAwayQuestion = null;
    }

    if (log.type === "CHON_DE") {
      segStart = t;
    } else if (log.type === "KHOI_PHUC") {
      // App bi dong roi mo lai: khong biet hoc sinh lam gi luc tat app -> khong tinh vao cau nao
      closeSegment(prevTime);
      cur = 0;
      segStart = t;
      if (questions[0]) questions[0].visits++;
    } else if (log.type === "CHUYEN_CAU") {
      const to = Number(log.selected_option) - 1;
      closeSegment(t);
      if (questions[to]) {
        cur = to;
        questions[to].visits++;
      }
    } else if (ANSWER_LOG_TYPES.includes(log.type) && Number.isInteger(log.question_index)) {
      answerEvents.push({ t, q: log.question_index });
      const q = questions[log.question_index - 1];
      if (q) {
        q.answerEvents++;
        if (CHANGE_MARKERS.some(m => String(log.detail || "").includes(m))) q.changes++;
        if (q.firstAnswerAfterMs === null) {
          // Bai moi: tu luc mo cau den luc chon; bai cu: tu thao tac ngay truoc do
          q.firstAnswerAfterMs = result.precise && cur === log.question_index - 1 ? t - segStart : gap;
          firstAnswers.push({ q: log.question_index - 1, ms: q.firstAnswerAfterMs });
        }
        if (result.firstAnswerAt === null) result.firstAnswerAt = t;
        result.lastAnswerAt = t;
      }
    } else if (log.type === "DANH_DAU" || log.type === "BO_DANH_DAU") {
      const q = questions[log.question_index - 1];
      if (q) q.flagged = log.type === "DANH_DAU";
    } else if (log.type === "NOP_BAI" || log.type === "HET_GIO") {
      closeSegment(t);
      result.end = t;
      ended = true;
    }
    prevTime = t;
  }
  if (!ended) {
    closeSegment(prevTime);
    result.end = prevTime;
  }
  if (openAwayStart !== null) {
    rawAway.push({ from: openAwayStart, to: result.end, question: openAwayQuestion, estimated: true, unreturned: true });
  }
  result.awayPeriods = mergeAwayPeriods(rawAway, answerEvents);
  result.awayTotalMs = result.awayPeriods.reduce((sum, p) => sum + p.ms, 0);
  result.awayEstimated = result.awayPeriods.some(p => p.estimated);
  result.totalMs = result.end - result.start;
  if (result.lastAnswerAt !== null) result.afterLastAnswerMs = result.end - result.lastAnswerAt;

  // Tong theo phan: bai moi = tong thoi gian xem; bai cu = tong thoi gian truoc moi lan tra loi dau
  const byPart = new Map();
  for (const q of questions) {
    if (!byPart.has(q.part)) byPart.set(q.part, { part: q.part, count: 0, ms: 0, answered: 0 });
    const p = byPart.get(q.part);
    p.count++;
    if (q.firstAnswerAfterMs !== null) p.answered++;
    p.ms += result.precise ? q.viewMs : (q.firstAnswerAfterMs || 0);
  }
  result.parts = [...byPart.values()].sort((a, b) => a.part - b.part);

  // Chuoi >= SUMMARY_FAST_STREAK cau lien tiep: tra loi < 5 giay va khong doi dap an
  let streak = [];
  const flush = () => {
    if (streak.length >= SUMMARY_FAST_STREAK) {
      result.fastStreaks.push({
        from: streak[0].q + 1, to: streak[streak.length - 1].q + 1, count: streak.length,
        avgMs: Math.round(streak.reduce((s, x) => s + x.ms, 0) / streak.length)
      });
    }
    streak = [];
  };
  for (const a of firstAnswers) {
    if (a.ms < SUMMARY_FAST_MS && questions[a.q].changes === 0) streak.push(a);
    else flush();
  }
  flush();
  return result;
}

// Thiet bi + ban app / web lay tu log THIET_BI (tu ban 1.13) va MOI_TRUONG (moi ban).
// Tra ve { env: "app" | "web" | "seb" | null, envLabel, device } - device rong neu bai cu chua co log THIET_BI.
function deviceSummary(logs) {
  const list = Array.isArray(logs) ? logs : [];
  const last = type => [...list].reverse().find(l => l && l.type === type);
  const envLog = last("MOI_TRUONG");
  const text = String(envLog ? envLog.detail : "");
  const env = /Android/.test(text) ? "app" : /Safe Exam Browser/.test(text) ? "seb" : /web/i.test(text) ? "web" : null;
  const envLabel = { app: "Bản app Android", seb: "Safe Exam Browser", web: "Bản web" }[env] || "Không rõ";
  const deviceLog = last("THIET_BI");
  return { env, envLabel, device: deviceLog ? String(deviceLog.detail || "") : "" };
}

// "9 phút 49 giây" / "4,2 giây" / "--"
function formatDuration(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "--";
  const s = ms / 1000;
  if (s < 60) return `${(Math.round(s * 10) / 10).toString().replace(".", ",")} giây`;
  const total = Math.round(s);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
  return (h ? `${h} giờ ` : "") + `${m} phút` + (sec ? ` ${sec} giây` : "");
}
