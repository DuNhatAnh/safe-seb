// Trang thai phien thi hien tai
let currentStudent = "";
let currentExam = null;
let currentQuestions = [];
let userAnswers = {};   // { [questionIndex]: dap an hop le (dinh dang theo tung dang, xem question-types.js) }
let invalidInputs = {}; // { [questionIndex]: chuoi thi sinh go sai dinh dang }
let currentQuestionIndex = 0;
let remainingSeconds = 0;
let deadline = 0;
let timerInterval = null;
let tracker = null;
let isSubmitting = false;
let inputDebounceTimer = null;
let submittedByExam = {}; // { [examId]: lan nop gan nhat } -> lam lai (mac dinh) can giam thi nhap mat khau de
let exitMode = null;      // "emergency" (dang lam bai) | "entry" (mat khau vao de) | "retake" (cho lam lai)
let currentSubmissionKey = null; // khoa chong nop trung cua luot dang lam
let currentAttemptTicket = null; // ve luot dang lam (gui kem khi nop)
let lastSebQuitUrl = null;       // nop xong trong Safe Exam Browser: trang thoat SEB
let dialogExamId = null;  // de dang xin lam lai / nhap mat khau vao de
let currentEntryToken = null; // ve vao de (de co mat khau), gui kem khi nop bai
let wrongPasswordCount = 0;
let flaggedQuestions = {};  // { [questionIndex]: true } cau thi sinh danh dau de quay lai (luu trong ban nhap)
let questionEnteredAt = 0;  // thoi diem mo cau dang xem (tinh "o cau X bao nhieu giay" khi chuyen cau)
let loggedInputs = {};      // { [questionIndex]: gia tri o nhap da ghi log gan nhat } -> khong ghi trung, ghi "truoc: ..."

// Khoi tao khi tai trang
window.addEventListener("DOMContentLoaded", () => {
  const urlParams = new URLSearchParams(window.location.search);
  // Ten do server tra luc dang nhap (dung voi ve dang nhap); trang mo kieu cu chi co ?user=
  let savedName = "";
  try { savedName = sessionStorage.getItem("safe_exam_student_name") || ""; } catch (_) { }
  currentStudent = (savedName || urlParams.get("user") || "").trim();
  if (!currentStudent) {
    window.location.href = "index.html";
    return;
  }
  document.getElementById("studentBadge").textContent = currentStudent;
  showWelcomeOnce();

  // Lang nghe thao tac tra loi cho moi dang cau (phan tu co data-ans do registry sinh ra)
  const container = document.getElementById("optionsContainer");
  // Ban phim so rieng: giu con tro trong o nhap (khong cuop focus), bam phim -> chen ky tu
  container.addEventListener("mousedown", e => { if (e.target.closest("[data-key]")) e.preventDefault(); });
  container.addEventListener("click", e => {
    const key = e.target.closest("[data-key]");
    if (key) return pressKeypad(key.dataset.key);
    const el = e.target.closest("[data-ans]");
    if (el && el.tagName !== "INPUT") handleAnswer(el, true);
  });
  container.addEventListener("input", e => {
    if (e.target.dataset.ans !== "input") return;
    clearTimeout(inputDebounceTimer);
    inputDebounceTimer = setTimeout(() => handleAnswer(e.target, false), 300);
  });
  container.addEventListener("change", e => {
    if (e.target.dataset.ans !== "input") return;
    clearTimeout(inputDebounceTimer);
    handleAnswer(e.target, true);
  });

  renderSubjectTabs();
  loadAssignedExams();
});

// Luu ban nhap (dap an + han nop + nhat ky) de khoi phuc khi mat mang / tai lai trang
function saveDraftNow() {
  if (!currentExam || isSubmitting) return;
  StorageHelper.saveDraft(currentExam.id, currentStudent, userAnswers, deadline, tracker ? tracker.getLogs() : null, Lockdown.active ? Lockdown.state() : null, flaggedQuestions);
}

// Loi nhan sau khi dang nhap: trang dang nhap dat co, o day hien 1 lan roi xoa (tai lai trang khong hien lai)
function showWelcomeOnce() {
  try {
    if (sessionStorage.getItem("welcomePending") !== "1") return;
    sessionStorage.removeItem("welcomePending");
  } catch (_) {
    return;
  }
  openModal("welcomeModal");
}

// =================================================== DANG NHAP LAI TRONG TRANG
// apiRequest (app.js) goi khi server bao 401 { needsLogin }: hien modal, tra ve true neu dang nhap lai thanh cong.
// Nhieu yeu cau loi cung luc dung chung 1 lan hoi.
let reloginWaiter = null;
window.requestStudentRelogin = () => {
  if (reloginWaiter) return reloginWaiter.promise;
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  reloginWaiter = { promise, resolve };
  document.getElementById("reloginName").textContent = currentStudent;
  document.getElementById("reloginPassword").value = "";
  document.getElementById("reloginError").style.display = "none";
  document.getElementById("reloginModal").style.display = "flex";
  setTimeout(() => document.getElementById("reloginPassword").focus(), 0);
  return promise;
};

function finishRelogin(ok) {
  document.getElementById("reloginModal").style.display = "none";
  const waiter = reloginWaiter;
  reloginWaiter = null;
  if (waiter) waiter.resolve(ok);
}

function cancelRelogin() {
  finishRelogin(false);
}

const normalizeName = n => String(n || "").normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

async function submitRelogin(e) {
  e.preventDefault();
  const err = document.getElementById("reloginError");
  const btn = document.getElementById("btnRelogin");
  const password = document.getElementById("reloginPassword").value.trim();
  const fail = msg => { err.textContent = msg; err.style.display = "block"; };
  if (!password) return fail("Nhập mật khẩu.");
  btn.disabled = true;
  try {
    const res = await fetch("/api/student-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student: currentStudent, password })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) throw new Error(data.error || `Không đăng nhập được (${res.status})`);
    if (normalizeName(data.student) !== normalizeName(currentStudent)) throw new Error("Không đúng tài khoản đang làm bài.");
    sessionStorage.setItem(STUDENT_TOKEN_KEY, data.token);
    sessionStorage.setItem("safe_exam_student_name", data.student);
    finishRelogin(true);
  } catch (ex) {
    document.getElementById("reloginPassword").value = "";
    fail(ex.message || "Không kết nối được máy chủ.");
  } finally {
    btn.disabled = false;
  }
}

function logoutStudent() {
  openModal("logoutConfirmModal"); // modal trong trang, khong dung confirm() (luat R2)
}

// Dem so cau da tra loi hop le
// Cau tu luan giao vien cham: bat buoc dien "ket qua cuoi" (finalAnswer) nen cung tinh. Dang cham tay khong co o nhap thi bo qua.
function answerableIndexes() {
  return currentQuestions.map((q, i) => i).filter(i => { const t = getType(currentQuestions[i]); return !t.manual || t.finalAnswer; });
}

// Cau tu luan (lam tren giay, dien ket qua cuoi, nop xong chup anh)
function essayIndexes() {
  return currentQuestions.map((q, i) => i).filter(i => getType(currentQuestions[i]).finalAnswer);
}

function getAnsweredCount() {
  return answerableIndexes().filter(i => getType(currentQuestions[i]).isAnswered(userAnswers[i])).length;
}

function flaggedIndexes() {
  return Object.keys(flaggedQuestions).map(Number).filter(i => flaggedQuestions[i] && currentQuestions[i]).sort((a, b) => a - b);
}

// Tinh trang lam bai (duoi nut Cau truoc / Cau tiep) + nut danh dau cua cau dang xem
function updateAnsweredStatus() {
  const missing = missingCount();
  document.getElementById("answeredStatus").textContent = `Đã trả lời: ${getAnsweredCount()} / ${answerableIndexes().length}`;
  const missingEl = document.getElementById("unansweredStatus");
  missingEl.textContent = `Chưa làm: ${missing}`;
  missingEl.classList.toggle("zero", missing === 0);
  const flagged = flaggedIndexes().length;
  const flagEl = document.getElementById("flaggedStatus");
  flagEl.textContent = `🚩 Đánh dấu: ${flagged}`;
  flagEl.style.display = flagged ? "" : "none";
  const flagBtn = document.getElementById("btnFlag");
  const on = !!flaggedQuestions[currentQuestionIndex];
  flagBtn.classList.toggle("active", on);
  flagBtn.setAttribute("aria-pressed", on ? "true" : "false");
  flagBtn.textContent = on ? "🚩 Bỏ đánh dấu" : "🚩 Đánh dấu";
  renderQuestionNav();
  updateSubmitState();
}

// Ten cau dung trong log: so thu tu chung (giong log tra loi "Cau 13: ..."), de chia phan thi kem "Phan II · Cau 1"
function logQuestionName(index) {
  const n = `Câu ${index + 1}`;
  return hasParts() ? `${n} (${questionLabel(currentQuestions, index).text})` : n;
}

// Danh dau / bo danh dau cau dang xem de quay lai sau. Khong anh huong nop bai.
function toggleFlag() {
  if (!tracker || isSubmitting || Lockdown.locked) return;
  const i = currentQuestionIndex;
  if (flaggedQuestions[i]) {
    delete flaggedQuestions[i];
    tracker.addLog("BO_DANH_DAU", `${logQuestionName(i)}: bỏ đánh dấu`, i + 1, null);
  } else {
    flaggedQuestions[i] = true;
    tracker.addLog("DANH_DAU", `${logQuestionName(i)}: đánh dấu để xem lại`, i + 1, null);
  }
  saveDraftNow();
  updateAnsweredStatus();
}

// Chi cho nop khi da tra loi du (het gio thi tu dong nop bat ke)
function missingCount() {
  return answerableIndexes().length - getAnsweredCount();
}

function updateSubmitState() {
  if (isSubmitting) return;
  const missing = missingCount();
  const invalid = Object.keys(invalidInputs).length;
  const btn = document.getElementById("btnSubmit");
  const hint = document.getElementById("submitHint");
  btn.disabled = missing > 0 && remainingSeconds > 0;
  if (missing > 0) {
    hint.textContent = `Còn ${missing} câu chưa trả lời${invalid ? ` (${invalid} câu sai định dạng)` : ""}. Làm đủ tất cả các câu mới nộp được bài.`;
    hint.style.display = "block";
  } else {
    hint.style.display = "none";
  }
}

// De co chia phan (I, II, III...) hay la de cu (danh sach phang)
function hasParts() {
  return currentQuestions.some(q => Number.isInteger(q.part));
}

// Luoi dieu huong cau hoi, chia theo phan
function renderQuestionNav() {
  const groups = groupByPart(currentQuestions);
  document.getElementById("questionNav").innerHTML = groups.map(g => `
    <div class="q-nav-part">
      ${hasParts() ? `<span class="q-nav-label">${ROMAN[g.part] || g.part + 1}</span>` : ""}
      ${g.items.map(({ q, index, num }) => {
        const t = getType(q);
        const cls = [
          index === currentQuestionIndex ? "current" : "",
          t.isAnswered(userAnswers[index]) ? "done" : t.manual ? "manual" : "",
          invalidInputs[index] !== undefined ? "invalid" : "",
          flaggedQuestions[index] ? "flagged" : ""
        ].join(" ");
        return `<button type="button" class="q-nav-btn ${cls}" onclick="goToQuestion(${index})">${hasParts() ? num : index + 1}</button>`;
      }).join("")}
    </div>`).join("");
}

function goToQuestion(index) {
  moveToQuestion(index, "bấm bảng số câu");
}

// Moi lan chuyen cau (Cau truoc / Cau tiep / bang so cau) deu ghi log CHUYEN_CAU:
//   "Cau 3 → Cau 4 (bam Cau tiep) · o cau 3: 12 giay"
//   question_index = cau vua roi (1..n), selected_option = cau den (1..n) -> trang admin tinh thoi gian xem tung cau.
function moveToQuestion(target, how) {
  if (!Number.isInteger(target) || target < 0 || target >= currentQuestions.length) return;
  const from = currentQuestionIndex;
  if (target === from) return;
  flushPendingInput(true); // dap an vua nhap duoc ghi log truoc khi roi cau
  if (tracker && !isSubmitting) {
    const secs = questionEnteredAt ? Math.round((Date.now() - questionEnteredAt) / 1000) : 0;
    tracker.addLog("CHUYEN_CAU", `${logQuestionName(from)} → ${logQuestionName(target)} (${how}) · ở câu ${from + 1}: ${secs} giây`, from + 1, target + 1);
  }
  currentQuestionIndex = target;
  questionEnteredAt = Date.now();
  renderQuestion();
}

// 1. Danh sach de + lich su lam bai: phan trang PHIA SERVER (3 muc / trang, moi nhat truoc),
//    chi tai trang dang xem; tim de theo ten (gui len server sau khi ngung go 350ms)
// So muc / trang lay tu paging-config.js (PAGING)
// Tab mon hoc (Toan / Vat li / Hoa hoc): loc o server; tab dang chon nho trong phien (sessionStorage)
const SUBJECT_KEY = "examSubject";
let examQuery = { q: "", page: 1, subject: savedSubject() };

function savedSubject() {
  try {
    const s = sessionStorage.getItem(SUBJECT_KEY);
    return isSubject(s) ? s : DEFAULT_SUBJECT;
  } catch (_) {
    return DEFAULT_SUBJECT;
  }
}

function renderSubjectTabs() {
  document.getElementById("subjectTabs").innerHTML = EXAM_SUBJECTS.map(s => `
    <button type="button" role="tab" class="subject-tab ${s.id === examQuery.subject ? "active" : ""}"
      aria-selected="${s.id === examQuery.subject}" data-subject="${s.id}" onclick="selectSubject('${s.id}')">${escapeHtml(s.label)}</button>`).join("");
}

// Doi tab: ve trang 1, giu o tim kiem
function selectSubject(id) {
  if (!isSubject(id) || id === examQuery.subject) return;
  examQuery = { q: examQuery.q, page: 1, subject: id };
  try { sessionStorage.setItem(SUBJECT_KEY, id); } catch (_) { }
  renderSubjectTabs();
  loadExamPage(1);
}
let historyPage = 1;
let historyExam = null;    // { id, title } de dang xem lich su (modal)
let examSearchTimer = null;

function loadAssignedExams() {
  return loadExamPage(examQuery.page);
}

// Nut "Tai lai" tren thanh tieu de (chi hien o danh sach de): tai lai trang hien tai, giu o tim kiem
async function reloadExamList() {
  const btn = document.getElementById("btnReload");
  btn.disabled = true;
  btn.textContent = "Đang tải...";
  try {
    await loadAssignedExams();
  } finally {
    btn.disabled = false;
    btn.textContent = "Tải lại";
  }
}

function onExamSearch(value) {
  clearTimeout(examSearchTimer);
  examSearchTimer = setTimeout(() => {
    examQuery = { ...examQuery, q: value.trim(), page: 1 };
    loadExamPage(1);
  }, 350);
}

async function loadExamPage(page) {
  examQuery.page = page;
  const container = document.getElementById("examListContainer");
  const pager = document.getElementById("examPager");
  try {
    const resume = StorageHelper.draftExamIds(currentStudent).join(",");
    const subject = examQuery.subject;
    const data = await StudentApi.listExams({ q: examQuery.q, page, size: PAGING.studentExams, student: currentStudent, resume, subject });
    if (subject !== examQuery.subject) return; // da doi tab trong luc tai: bo ket qua cu
    // Trang vuot qua cuoi (vd: vua xoa de) -> ve trang cuoi
    if (!data.items.length && data.total && page > 1) return loadExamPage(Math.ceil(data.total / data.size));
    // De giao vien da an nhung thi sinh dang lam do tren may: hien o dau trang 1 de con "Tiep tuc lam bai"
    const resuming = page === 1 && !examQuery.q ? (data.resuming || []) : [];
    [...data.items, ...resuming].forEach(e => { if (e.my_result) submittedByExam[e.id] = e.my_result; else delete submittedByExam[e.id]; });
    pager.innerHTML = pagerHtml(data, "loadExamPage");
    if (!data.items.length && !resuming.length) {
      container.innerHTML = `
        <div class="card" style="text-align: center; padding: 24px;">
          <p>${examQuery.q ? `Không có đề ${escapeHtml(subjectLabel(examQuery.subject))} nào khớp "${escapeHtml(examQuery.q)}".` : `Hiện chưa có đề ${escapeHtml(subjectLabel(examQuery.subject))} nào.`}</p>
        </div>`;
      return;
    }
    container.innerHTML = [...resuming.map(e => examCardHtml(e, true)), ...data.items.map(e => examCardHtml(e))].join("");
    decorateEssayCards([...resuming, ...data.items]);
  } catch (err) {
    console.error("Lỗi khi tải danh sách đề thi:", err);
    // Web thuong, tai khoan khong duoc phep (vd mo thang exam.html?user=...): ve trang dang nhap
    // Chua dang nhap / het phien ma bam Huy o modal dang nhap lai: cung hien nut ve trang dang nhap
    if ((err.status === 403 && err.data && err.data.needsApp) || (err.status === 401 && err.data && err.data.needsLogin)) {
      pager.innerHTML = "";
      container.innerHTML = `<div class="card alert-box alert-danger" id="needsAppBox">${escapeHtml(err.message)}
        <div style="margin-top:10px"><a class="btn btn-primary" href="index.html">Về trang đăng nhập</a></div></div>`;
      return;
    }
    // Co ma loi = server da tra loi (vd: chua cau hinh) -> hien dung loi; khong co = mat mang
    const reason = err.status
      ? `Máy chủ báo lỗi: ${escapeHtml(err.message)}`
      : "Không kết nối được máy chủ. Vui lòng kiểm tra kết nối mạng.";
    pager.innerHTML = "";
    container.innerHTML = `<div class="card alert-box alert-danger">Không thể tải danh sách đề thi. ${reason}</div>`;
  }
}

// hidden: de giao vien da an (chi con hien vi thi sinh dang lam do)
function examCardHtml(exam, hidden = false) {
  const done = exam.my_result;
  const draft = StorageHelper.getDraft(exam.id, currentStudent);
  // Ban nhap dang lam (ke ca luot lam lai sau khi da nop) uu tien hon "Da nop": hien "Tiep tuc lam bai"
  const inProgress = !!(draft && draft.deadline);
  const expired = inProgress && draft.deadline <= Date.now();
  let status = "";
  let action = `<button class="btn btn-primary" onclick="startExam(${exam.id})">Vào làm bài</button>`;
  if (exam.require_seb && !Seb.isActive()) {
    // De bat buoc SEB, dang o trinh duyet thuong: chi cho mo bang SEB
    status = `<span class="badge badge-amber">Bắt buộc Safe Exam Browser</span>`;
    action = `<div class="exam-card-action">
        <a class="btn btn-primary" href="${Seb.link(exam.id)}">Mở bằng Safe Exam Browser</a>
        <div class="field-hint">Chưa cài? <a href="${Seb.DOWNLOAD_URL}" target="_blank" rel="noopener">Tải Safe Exam Browser</a></div>
      </div>`;
  } else if (expired) {
    status = `<span class="badge badge-red">Đã hết giờ, chưa nộp</span>`;
    action = `<button class="btn btn-primary" onclick="startExam(${exam.id})">Nộp bài</button>`;
  } else if (inProgress) {
    status = `<span class="badge badge-amber">Đang làm dở</span>`;
    action = `<button class="btn btn-primary" onclick="startExam(${exam.id})">Tiếp tục làm bài</button>`;
  } else if (done) {
    status = `<span class="badge badge-green">Đã nộp · ${scoreText(done)}</span>`;
    // Bai co tu luan: nhan + nut nop anh dien sau (decorateEssayCards, essay-photos.js)
    if (done.has_essay) status += ` <span data-essay-badge="${Number(done.id)}"></span>`;
    action = `<div class="exam-card-action">
        ${done.has_essay ? `<span data-essay-action="${Number(done.id)}"></span>` : ""}
        <button class="btn btn-outline" onclick="openExamHistory(${exam.id})">Lịch sử</button>
        <button class="btn btn-outline" onclick="startExam(${exam.id})">Làm lại</button>
      </div>`;
  }
  if (exam.require_password && !done) status += ` <span class="badge badge-blue">Cần mật khẩu</span>`;
  if (hidden) status += ` <span class="badge badge-muted">Đề đã đóng · chỉ làm tiếp bài đang dở</span>`;
  // De dang lam do (resuming) hien o moi tab: ghi mon neu khac tab dang xem
  if (exam.subject && exam.subject !== examQuery.subject) status += ` <span class="badge badge-blue">${escapeHtml(subjectLabel(exam.subject))}</span>`;
  examTitles[exam.id] = exam.title;
  return `
    <div class="card exam-card">
      <div class="exam-card-info">
        <h3 class="exam-card-title">${escapeHtml(exam.title)}</h3>
        <p class="exam-card-meta">Mã đề ${exam.id} · ${exam.duration_minutes} phút ${status}</p>
      </div>
      ${action}
    </div>`;
}

// Ten de dang hien tren trang (tieu de modal lich su)
const examTitles = {};

// Lich su lam bai cua 1 de: modal, phan trang phia server (3 lan / trang, moi nhat truoc)
function openExamHistory(examId) {
  historyExam = { id: examId, title: examTitles[examId] || `Đề #${examId}` };
  document.getElementById("historyTitle").textContent = `Lịch sử · ${historyExam.title}`;
  document.getElementById("historyContainer").innerHTML = '<p class="field-hint">Đang tải...</p>';
  document.getElementById("historyPager").innerHTML = "";
  document.getElementById("historyModal").style.display = "flex";
  loadHistoryPage(1);
}

function closeExamHistory() {
  document.getElementById("historyModal").style.display = "none";
  historyExam = null;
}

// Diem hien thi: con cau giao vien cham -> ghi chu "cho cham"
function scoreText(r) {
  const pending = r.pending || 0;
  return pending ? `${fmtNum(Number(r.score))}/10 (chờ chấm ${pending} câu)` : `${fmtNum(Number(r.score))}/10`;
}

async function loadHistoryPage(page) {
  historyPage = page;
  if (!historyExam) return;
  const box = document.getElementById("historyContainer");
  const pager = document.getElementById("historyPager");
  let data;
  try {
    data = await StudentApi.history(currentStudent, page, PAGING.studentHistory, historyExam.id);
  } catch (err) {
    console.warn("Khong tai duoc lich su lam bai:", err.message);
    pager.innerHTML = "";
    box.innerHTML = '<p class="field-hint">Không tải được lịch sử làm bài.</p>';
    return;
  }
  if (!data.items.length && data.total && page > 1) return loadHistoryPage(Math.ceil(data.total / data.size));
  pager.innerHTML = pagerHtml(data, "loadHistoryPage");
  if (!data.items.length) {
    box.innerHTML = '<p class="field-hint">Bạn chưa nộp đề này lần nào.</p>';
    return;
  }
  // Bai co tu luan: them cot anh tu luan (trang thai + nut nop anh, dien sau)
  const essayCol = data.items.some(r => r.has_essay);
  box.innerHTML = `
    <div class="table-responsive">
      <table class="wrap-table">
        <thead><tr><th>Lần</th><th>Điểm</th><th>Thời lượng</th><th>Nộp lúc</th>${essayCol ? "<th>Ảnh tự luận</th>" : ""}</tr></thead>
        <tbody>
          ${data.items.map((r, i) => `
            <tr>
              <td>${data.total - (data.page - 1) * data.size - i}</td>
              <td><strong>${scoreText(r)}</strong></td>
              <td>${r.duration_minutes || "--"} phút</td>
              <td>${r.submitted_at ? new Date(r.submitted_at).toLocaleString("vi-VN") : "--"}</td>
              ${essayCol ? `<td data-essay-history="${Number(r.id)}">${r.has_essay ? "..." : "--"}</td>` : ""}
            </tr>`).join("")}
        </tbody>
      </table>
    </div>`;
  if (essayCol) decorateEssayHistory(data.items);
}

// 2. Bat dau lam bai thi (Lazy load chi tiet de thi)
async function startExam(examId) {
  try {
    // Server tra de da bo dap an; da nop roi -> 409; de co mat khau -> gui ve vao de da luu (neu co)
    // Ban nhap dang co tren may -> gui ve luot + khoa chong nop trung de server biet luot do con lam tiep duoc / da nop chua
    const hasDraft = !!(StorageHelper.getDraft(examId, currentStudent) || {}).deadline;
    const examDetail = await StudentApi.getExam(examId, currentStudent, {
      token: EntryToken.get(examId, currentStudent),
      attemptTicket: hasDraft ? AttemptTicket.get(examId, currentStudent) : null,
      submissionKey: hasDraft ? SubmissionKey.get(examId, currentStudent) : null
    });
    currentEntryToken = examDetail.entry_token || null;
    if (currentEntryToken) EntryToken.set(examId, currentStudent, currentEntryToken);
    currentAttemptTicket = examDetail.attempt_ticket || null;
    if (currentAttemptTicket) AttemptTicket.set(examId, currentStudent, currentAttemptTicket);
    // Ban nhap tren may da duoc nop (mat phan hoi luc nop) -> bo, lam luot moi (khong khoi phuc bai da nop)
    if (examDetail.draft_submitted) {
      StorageHelper.clearDraft(examId, currentStudent);
      SubmissionKey.clear(examId, currentStudent);
    }
    if (!examDetail || !examDetail.questions || examDetail.questions.length === 0) {
      showExamNotice("Không vào được đề", "Đề thi này chưa có nội dung câu hỏi!");
      return;
    }

    // De co cong thuc Hoa ($\ce{...}$): nap them mhchem cho KaTeX truoc khi ve cau hoi (khong duoc thi van vao bai)
    if (needsMhchem(examDetail.questions)) await loadMhchem();

    currentExam = examDetail;
    currentQuestions = examDetail.questions;
    currentQuestionIndex = 0;
    userAnswers = {};
    invalidInputs = {};
    isSubmitting = false;

    wrongPasswordCount = 0;

    // Khoi phuc ban nhap neu con han (mat mang / tat nguon / tai lai trang / thoat khan cap)
    const draft = StorageHelper.getDraft(examId, currentStudent);
    // Ban nhap da qua han (vd: thoat khan cap roi het gio) van duoc khoi phuc -> tick() tu nop ngay
    const resume = !!(draft && draft.deadline);
    currentSubmissionKey = SubmissionKey.ensure(examId, currentStudent, !resume);
    userAnswers = resume ? (draft.answers || {}) : {};
    flaggedQuestions = resume && draft.flags && typeof draft.flags === "object" ? { ...draft.flags } : {};
    // Dap an o nhap da co (khoi phuc) coi nhu da ghi log -> lan nhap sau ghi "(truoc: ...)"
    loggedInputs = Object.fromEntries(Object.entries(userAnswers).filter(([, v]) => typeof v === "string"));
    questionEnteredAt = Date.now();
    deadline = resume ? draft.deadline : Date.now() + (currentExam.duration_minutes || 45) * 60000;
    // Tinh ngay (truoc khi ve cau hoi): nut Nop dua vao thoi gian con lai, = 0 bi hieu la het gio -> cho nop
    remainingSeconds = Math.max(0, Math.round((deadline - Date.now()) / 1000));

    // Bo theo doi thao tac: tiep noi nhat ky cu neu khoi phuc, moi log deu luu vao ban nhap
    tracker = null;
    tracker = new ActionTracker(resume ? draft.logs : null, saveDraftNow);
    if (resume) tracker.addLog("KHOI_PHUC", `Vào lại bài làm dở dang: ${getAnsweredCount()} câu đã trả lời`);
    else tracker.addLog("CHON_DE", `Bắt đầu làm đề: ${currentExam.title}`, null, null);
    saveDraftNow();

    // Kich hoat Kiosk Mode tren Android neu co; tren web Lockdown bat toan man hinh + khoa phim
    if (window.KioskBridge && typeof window.KioskBridge.startLock === "function") {
      window.KioskBridge.startLock();
    }

    // Chuyen giao dien
    document.getElementById("viewExamList").style.display = "none";
    document.getElementById("btnLogout").style.display = "none";
    document.getElementById("btnReload").style.display = "none";
    document.getElementById("viewExamPlay").style.display = "block";
    document.getElementById("headerTitle").textContent = currentExam.title;
    document.getElementById("btnSubmit").textContent = "Nộp bài thi";
    // Khoi phuc so lan roi bai + trang thai khoa (tai lai trang khong go duoc khoa)
    const lock = resume && draft.lock ? draft.lock : {};
    // strict = admin bat "Khoa bai khi roi trang" cho de nay (mac dinh tat: roi trang chi canh bao + ghi log)
    const strict = !!examDetail.lock_on_leave;
    Lockdown.start(tracker, {
      leaves: lock.leaves || 0,
      locked: strict && !!lock.locked,
      awayAt: lock.awayAt || 0,
      awayQuestion: lock.awayQuestion ?? null,
      getQuestion: () => currentQuestionIndex + 1,
      onChange: saveDraftNow,
      strict
    });
    saveDraftNow();

    // Khoi dong dong ho dem nguoc
    document.getElementById("timerDisplay").style.display = "block";
    renderQuestion();
    setupEssayWarnings(resume);
    tick();
    timerInterval = setInterval(tick, 1000);
  } catch (err) {
    // Het luot lam bai -> giam thi nhap mat khau de de cho lam them 1 luot
    if (err.status === 409 && err.data && err.data.needsProctor) return showExitDialog("retake", examId);
    // De co mat khau ma chua co ve hop le -> hoi mat khau
    if (err.status === 401 && err.data && err.data.needsPassword) {
      EntryToken.clear(examId, currentStudent);
      return showExitDialog("entry", examId);
    }
    // Web thuong, tai khoan khong duoc phep thi tren web
    if (err.status === 403 && err.data && err.data.needsApp) {
      showExamNotice("Cần app OWL SEB", err.message);
      return loadAssignedExams();
    }
    // De bat buoc SEB ma dang o trinh duyet thuong
    if (err.status === 403 && err.data && err.data.needsSeb) {
      showExamNotice("Cần Safe Exam Browser", "Đề này bắt buộc làm trên Safe Exam Browser. Hãy bấm \"Mở bằng Safe Exam Browser\" ở danh sách đề.");
      return loadAssignedExams();
    }
    showExamNotice("Không vào được đề", err.status === 409 ? err.message : "Lỗi khi tải đề thi: " + err.message);
    if (err.status === 409) loadAssignedExams();
  }
}

function tick() {
  remainingSeconds = Math.max(0, Math.round((deadline - Date.now()) / 1000));
  updateTimerText();
  remindEssayPhotos();
  if (remainingSeconds <= 0) {
    clearInterval(timerInterval);
    Lockdown.finishAway("lúc hết giờ");
    tracker.addLog("HET_GIO", "Đồng hồ về 00:00, tự động nộp bài");
    doSubmitExam();
  }
}

// Hien thi cau hoi hien tai (giao dien theo dang lay tu registry)
function renderQuestion() {
  const i = currentQuestionIndex;
  const q = currentQuestions[i];
  if (!q) return;

  const label = questionLabel(currentQuestions, i);
  const header = document.getElementById("partHeader");
  if (hasParts()) {
    const group = groupByPart(currentQuestions).find(g => g.part === label.part);
    header.innerHTML = `<strong>${partLabel(label.part)}.</strong> ${escapeHtml(getType(q).intro(group.items.length))}`;
    header.style.display = "block";
    document.getElementById("questionCounter").textContent = `Câu ${label.num} · ${fmtNum(maxPoints(q))} điểm`;
  } else {
    header.style.display = "none";
    document.getElementById("questionCounter").textContent = `Câu ${i + 1} / ${currentQuestions.length} · ${getType(q).label}`;
  }
  updateAnsweredStatus();
  document.getElementById("questionText").innerHTML = (hasParts() ? `<strong>Câu ${label.num}.</strong> ` : "") + renderMath(q.question);
  const img = document.getElementById("questionImage");
  img.style.display = q.image ? "block" : "none";
  if (q.image) img.src = q.image;

  const container = document.getElementById("optionsContainer");
  container.innerHTML = getType(q).renderExam(q, userAnswers[i], invalidInputs[i]);
  const input = container.querySelector("[data-ans=input]");
  if (input && invalidInputs[i] !== undefined) showInputError(input, getType(q).update(q, null, input).invalid);

  document.getElementById("btnPrev").disabled = i === 0;
  document.getElementById("btnNext").disabled = i === currentQuestions.length - 1;
}

// Xu ly 1 thao tac tra loi. commit=true: ghi log (click, roi o nhap)
function handleAnswer(el, commit) {
  if (isSubmitting || Lockdown.locked) return;
  const i = currentQuestionIndex;
  const q = currentQuestions[i];
  const result = getType(q).update(q, userAnswers[i], el);
  const isInput = el.tagName === "INPUT";

  if (result.invalid) {
    delete userAnswers[i];
    invalidInputs[i] = el.value;
  } else {
    delete invalidInputs[i];
    if (result.value === undefined) delete userAnswers[i];
    else userAnswers[i] = result.value;
  }

  if (commit && tracker) {
    const typed = isInput ? el.value.trim() : "";
    const before = loggedInputs[i] ?? "";
    // O nhap: khong ghi lai neu gia tri khong doi (vd het 1,2 giay sau ban phim + roi o nhap + chuyen cau)
    if (!isInput || typed !== before) {
      let detail = result.invalid ? `nhập sai định dạng "${typed}"` : (result.log || "xoá đáp án");
      if (isInput && before) detail += ` (trước: "${before}")`;
      if (isInput) loggedInputs[i] = typed;
      tracker.addLog(isInput ? "NHAP_DAP_AN" : "CHON_DAP_AN", `Câu ${i + 1}: ${detail}`, i + 1, result.value ?? null);
    }
  }

  saveDraftNow();

  if (isInput) {
    showInputError(el, result.invalid);
    // Dong xem truoc (ban phim Hoa: chi so duoi)
    const preview = el.parentElement.querySelector("[data-live-preview]");
    if (preview && getType(q).livePreview) preview.innerHTML = getType(q).livePreview(q, el.value);
    updateAnsweredStatus();
  } else {
    renderQuestion();
  }
}

function showInputError(input, message) {
  if (!input) return;
  const box = input.parentElement.querySelector(".field-error");
  input.classList.toggle("input-invalid", !!message);
  box.textContent = message || "";
  box.style.display = message ? "block" : "none";
}

// Luu o nhap dang go do (truoc khi chuyen cau / nop bai)
// Ban phim so rieng (question-types.js numberKeypadHtml): chen / xoa ky tu tai con tro cua o dap an
let keypadCommitTimer = null;
// Ban phim rieng (so / Hoa hoc): phim co the la nhieu ky tu (vd "Cl"); "page:..." doi trang ban phim Hoa
function pressKeypad(k) {
  if (k.startsWith("page:")) return switchKeypadPage(k);
  const input = document.querySelector("#optionsContainer [data-ans=input]");
  if (!input || input.disabled || isSubmitting || Lockdown.locked) return;
  const v = input.value;
  const focused = document.activeElement === input;
  let start = focused && input.selectionStart !== null ? input.selectionStart : v.length;
  const end = focused && input.selectionEnd !== null ? input.selectionEnd : v.length;
  let next;
  if (k === "clear") {
    next = "";
    start = 0;
  } else if (k === "back") {
    if (start === end && start > 0) start--;
    next = v.slice(0, start) + v.slice(end);
  } else {
    const ch = k === "space" ? " " : k;
    if (input.maxLength > 0 && v.length - (end - start) + ch.length > input.maxLength) return; // het cho
    next = v.slice(0, start) + ch + v.slice(end);
    start += ch.length;
  }
  input.value = next;
  if (focused) try { input.setSelectionRange(start, start); } catch (e) { }
  clearTimeout(inputDebounceTimer);
  handleAnswer(input, false);
  // Ghi nhat ky 1 lan sau khi ngung bam (khong ghi tung phim); doi cau thi bo qua
  const idx = currentQuestionIndex;
  clearTimeout(keypadCommitTimer);
  keypadCommitTimer = setTimeout(() => {
    if (currentQuestionIndex === idx && document.contains(input)) handleAnswer(input, true);
  }, 1200);
}

function switchKeypadPage(key) {
  const pad = document.querySelector("#optionsContainer .chem-keypad");
  if (!pad) return;
  pad.dataset.page = key.slice("page:".length);
  pad.querySelectorAll(".kp-tab").forEach(b => b.classList.toggle("active", b.dataset.key === key));
}

// commit=true (chuyen cau / nop bai): ghi log ngay gia tri dang go do neu chua ghi
// (truoc day: bam ban phim roi chuyen cau trong 1,2 giay thi mat dong log NHAP_DAP_AN)
function flushPendingInput(commit = false) {
  clearTimeout(inputDebounceTimer);
  if (commit) clearTimeout(keypadCommitTimer);
  const input = document.querySelector("#optionsContainer [data-ans=input]");
  if (input) handleAnswer(input, commit);
}

// Dieu huong qua lai giua cac cau
function navigateQuestion(step) {
  moveToQuestion(currentQuestionIndex + step, step > 0 ? "bấm Câu tiếp" : "bấm Câu trước");
}

// Dong ho dem nguoc
function updateTimerText() {
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const timerElem = document.getElementById("timerDisplay");
  timerElem.textContent = `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;

  if (remainingSeconds < 300) {
    timerElem.classList.add("warning");
  } else {
    timerElem.classList.remove("warning");
  }
}

// Xac nhan nop bai: chi khi da tra loi du tat ca cac cau
function confirmSubmit() {
  if (isSubmitting) return;

  flushPendingInput(true);
  if (remainingSeconds <= 0) return doSubmitExam(); // het gio, lan nop tu dong truoc bi loi mang

  const missing = missingCount();
  if (missing > 0) {
    updateSubmitState();
    showExamNotice("Chưa làm đủ bài", `Còn ${missing} câu chưa trả lời. Bạn cần làm đủ tất cả các câu mới được nộp bài.`, "Quay lại làm bài");
    return;
  }

  // Modal trong trang (KHONG dung confirm(): Android WebView / Edge co the khong bam duoc - luat R2)
  let msg = `Bạn đã trả lời ${getAnsweredCount()} / ${answerableIndexes().length} câu.`;
  // De co tu luan: nhac do ngay trong modal nop bai
  const essays = essayIndexes().length;
  const essayWarn = document.getElementById("submitEssayWarn");
  essayWarn.style.display = essays ? "" : "none";
  essayWarn.textContent = essays
    ? `⚠ Có ${essays} câu tự luận: nộp xong PHẢI chụp ảnh bài làm trên giấy (tối đa ${ESSAY_MAX_PHOTOS} ảnh) rồi bấm "Hoàn thành tự luận". Bạn chỉ có ${ESSAY_PHOTO_MINUTES} phút sau khi bấm nộp.`
    : "";
  // Chi nhac, khong chan nop: cau da danh dau co the da xem lai xong
  const flagged = flaggedIndexes();
  if (flagged.length) msg += ` Còn ${flagged.length} câu đang đánh dấu 🚩 (câu ${flagged.map(i => questionLabel(currentQuestions, i).num).join(", ")}), bấm "Huỷ – làm tiếp" nếu muốn xem lại.`;
  msg += " Sau khi nộp sẽ không sửa được bài.";
  document.getElementById("submitConfirmText").textContent = msg;
  document.getElementById("btnSubmitConfirm").disabled = false;
  document.getElementById("submitConfirmModal").style.display = "flex";
}

function closeSubmitConfirm() {
  document.getElementById("submitConfirmModal").style.display = "none";
}

function acceptSubmitConfirm() {
  const btn = document.getElementById("btnSubmitConfirm");
  if (btn.disabled) return; // cham 2 lan lien tiep
  btn.disabled = true;
  closeSubmitConfirm();
  if (!isSubmitting) doSubmitExam();
}

// Thong bao trong trang hoc sinh (thay alert() - luat R2)
function showExamNotice(title, text, button = "Đóng") {
  document.getElementById("examNoticeCard").classList.remove("notice-danger");
  document.getElementById("examNoticeTitle").textContent = title;
  document.getElementById("examNoticeText").textContent = text;
  document.getElementById("btnExamNoticeOk").textContent = button;
  document.getElementById("examNoticeModal").style.display = "flex";
}

// Thuc hien nop bai ("Luu truoc - Khoa sau")
async function doSubmitExam() {
  if (isSubmitting) return;
  flushPendingInput(true); // het gio giua luc dang go: dap an + log van duoc giu
  isSubmitting = true;
  if (timerInterval) clearInterval(timerInterval);
  closeSubmitConfirm(); // het gio luc modal xac nhan dang mo
  Lockdown.finishAway("lúc nộp bài");

  const btnSubmit = document.getElementById("btnSubmit");
  btnSubmit.disabled = true;
  btnSubmit.textContent = "Đang nộp bài...";

  const durationSpent = Math.max(1, Math.round(((currentExam.duration_minutes || 45) * 60 - remainingSeconds) / 60));
  const lastSecs = questionEnteredAt ? Math.round((Date.now() - questionEnteredAt) / 1000) : 0;
  const flagNote = flaggedIndexes().length ? `, ${flaggedIndexes().length} câu còn đánh dấu` : "";
  tracker.addLog("NOP_BAI", `Gửi bài lên máy chủ (${getAnsweredCount()}/${answerableIndexes().length} câu đã trả lời${flagNote}) · đang ở câu ${currentQuestionIndex + 1}: ${lastSecs} giây`, null, null);

  // Server tu cham diem theo dap an chi server biet ("Luu truoc - Khoa sau")
  let result;
  try {
    result = await StudentApi.submit({
      exam_id: currentExam.id,
      student_name: currentStudent,
      answers: userAnswers,
      duration_minutes: durationSpent,
      action_logs: tracker.getLogs(),
      entry_token: currentEntryToken,
      submission_key: currentSubmissionKey,
      attempt_ticket: currentAttemptTicket
    });
  } catch (err) {
    if (err.status === 409 && err.data && err.data.result) {
      result = err.data.result; // lan nop truoc da luu nhung mat phan hoi
    } else {
      console.error("Lỗi khi nộp bài:", err);
      isSubmitting = false;
      btnSubmit.disabled = false;
      btnSubmit.textContent = "Thử nộp lại";
      const network = !err.status || err.status >= 500;
      showExamNotice("Chưa nộp được bài", network
        ? "Không thể nộp bài do lỗi kết nối. Vui lòng kiểm tra Wifi/4G và bấm Thử nộp lại. Bài làm của bạn vẫn được giữ nguyên!"
        : "Không nộp được bài: " + err.message, "Quay lại làm bài");
      return;
    }
  }

  // Luu thanh cong -> Xoa ban nhap -> Ngung theo doi -> Man hinh ket qua (thiet bi van o che do Kiosk)
  StorageHelper.clearDraft(currentExam.id, currentStudent);
  SubmissionKey.clear(currentExam.id, currentStudent);
  AttemptTicket.clear(currentExam.id, currentStudent);
  tracker.stop();
  Lockdown.stop();
  document.getElementById("timerDisplay").style.display = "none";
  // Nop xong: tu bo ghim man hinh (app Android) + bao truoc Android co the hoi ma khoa may.
  // Trang tong ket: ve trang chu / xem lich su (+ "Thoat Safe Exam Browser" neu dang chay trong SEB).
  lastSebQuitUrl = result.seb_quit_url || null;
  document.getElementById("btnSebQuit").style.display = lastSebQuitUrl ? "" : "none";
  document.getElementById("resultTapHint").style.display = lastSebQuitUrl ? "none" : "";
  const inApp = !!(window.KioskBridge && typeof window.KioskBridge.unlock === "function");
  if (inApp) window.KioskBridge.unlock();
  document.getElementById("resultUnpinNote").style.display = inApp ? "" : "none";

  const minutes = result.duration_minutes || durationSpent;
  showResultSummary(result, minutes);
  // So to "5 / 5" khi con tu luan de doc nham la diem ca bai -> ghi chu ngay duoi
  document.getElementById("finalScoreNote").style.display = result.pending ? "" : "none";
  showEssayResultBox(result);
  if (result.pending) {
    // Con cau tu luan cho cham: chi bao diem phan tu dong
    document.getElementById("finalScore").textContent = `${fmtNum(result.earned)} / ${fmtNum(result.autoMax)}`;
    document.getElementById("finalSummary").textContent = `Điểm phần chấm tự động. ${result.pending} câu tự luận (${fmtNum(result.total - result.autoMax)} điểm) chờ giáo viên chấm. Thời gian: ${minutes} phút.`;
  } else {
    document.getElementById("finalScore").textContent = fmtNum(result.score);
    document.getElementById("finalSummary").textContent = `Đạt ${fmtNum(result.earned)} / ${fmtNum(result.total)} điểm câu (Thời gian: ${minutes} phút)`;
  }
  document.getElementById("viewExamPlay").style.display = "none";
  document.getElementById("viewLockScreen").style.display = "flex";
}

// Bang tong ket (khong hien dap an tung cau: tranh lo dap an cho luot lam lai / ban thi sau)
function showResultSummary(result, minutes) {
  const set = (id, text) => { document.getElementById(id).textContent = text; };
  set("resultExamTitle", currentExam.title || "");
  set("resultStudent", `Thí sinh: ${currentStudent}`);
  set("resultPoints", result.pending
    ? `${fmtNum(result.earned)} / ${fmtNum(result.autoMax)} (phần tự động)`
    : `${fmtNum(result.earned)} / ${fmtNum(result.total)}`);
  set("resultAnswered", `${getAnsweredCount()} / ${answerableIndexes().length}`);
  document.getElementById("resultPendingRow").style.display = result.pending ? "" : "none";
  set("resultPending", result.pending ? `${result.pending} câu` : "");
  set("resultDuration", `${minutes} phút`);
  const at = result.submitted_at ? new Date(result.submitted_at) : new Date();
  set("resultSubmittedAt", at.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }));
}

// Sau khi nop: xem lich su
// showHistory: nut "Xem lich su lam bai" sau khi nop -> mo lich su cua de vua nop
// Nop xong trong Safe Exam Browser: mo trang thoat cua de -> SEB tu dong (khong can mat khau)
function quitSebAfterSubmit() {
  if (lastSebQuitUrl) window.location.href = lastSebQuitUrl;
}

function backToList(showHistory = false) {
  stopEssayResultCountdown();
  const justDone = currentExam;
  currentExam = null;
  document.getElementById("viewLockScreen").style.display = "none";
  document.getElementById("viewExamPlay").style.display = "none";
  document.getElementById("viewExamList").style.display = "block";
  document.getElementById("btnLogout").style.display = "";
  document.getElementById("btnReload").style.display = "";
  document.getElementById("headerTitle").textContent = "OWL SEB";
  loadAssignedExams();
  if (showHistory && justDone) {
    examTitles[justDone.id] = justDone.title;
    openExamHistory(justDone.id);
  }
}

// 4. Giam thi nhap MAT KHAU DE (ma rieng cua de hoac mat khau chung, admin xem o trang quan tri). Moi lan nhap deu ghi log len admin (exam_events)
//    mode "emergency": thoat khan cap khi dang lam bai (giu ban nhap de vao lam tiep)
//    mode "entry": mat khau vao de (de bat mat khau)
//    mode "retake": cho thi sinh lam them 1 luot de da nop
const EXIT_DIALOG = {
  emergency: {
    title: "Thoát khẩn cấp",
    text: "Chỉ giám thị được thực hiện: nhập mật khẩu đề (từ lần làm thứ 4 trở đi phải dùng mật khẩu mặc định của admin). Bài làm được giữ lại, thời gian vẫn tiếp tục chạy. Thao tác được ghi vào nhật ký gửi về quản trị viên.",
    button: "Xác nhận thoát"
  },
  entry: {
    title: "Mật khẩu đề thi",
    text: "Đề này cần mật khẩu. Hỏi giám thị phòng thi để lấy mật khẩu vào đề.",
    button: "Vào làm bài"
  },
  retake: {
    title: "Làm lại bài thi",
    text: "Bạn đã nộp bài thi này. Giám thị nhập mật khẩu đề để cho làm thêm 1 lượt. Thao tác được ghi vào nhật ký gửi về quản trị viên.",
    button: "Cho làm lại"
  }
};

function showExitDialog(mode, examId = null) {
  exitMode = mode;
  dialogExamId = mode === "retake" || mode === "entry" ? examId : null;
  const cfg = EXIT_DIALOG[mode];
  document.getElementById("exitTitle").textContent = cfg.title;
  document.getElementById("exitText").textContent = cfg.text;
  document.getElementById("btnConfirmExit").textContent = cfg.button;
  document.getElementById("btnConfirmExit").disabled = false;
  document.getElementById("exitReasonGroup").style.display = mode === "emergency" ? "block" : "none";
  document.getElementById("exitReason").value = "";
  document.getElementById("proctorInput").value = "";
  document.getElementById("proctorInput").placeholder = "Mật khẩu đề";
  document.getElementById("unlockError").style.display = "none";
  document.getElementById("viewUnlockModal").style.display = "flex";
  if (mode === "emergency" && tracker && tracker.active) tracker.addLog("YEU_CAU_THOAT", "Mở hộp thoại thoát khẩn cấp");
  document.getElementById("proctorInput").focus();
}

function hideUnlockDialog() {
  document.getElementById("viewUnlockModal").style.display = "none";
  if (exitMode === "emergency" && tracker && tracker.active) tracker.addLog("HUY_THOAT", "Huỷ yêu cầu thoát khẩn cấp");
  exitMode = null;
  dialogExamId = null;
}

// Loi khi giam thi nhap ma: hien loi, cho nhap lai
function showProctorError(err, actionLabel) {
  const btn = document.getElementById("btnConfirmExit");
  const errBox = document.getElementById("unlockError");
  btn.disabled = false;
  btn.textContent = EXIT_DIALOG[exitMode] ? EXIT_DIALOG[exitMode].button : "Xác nhận";
  document.getElementById("proctorInput").value = "";
  if (err.status === 401 || err.status === 429) {
    wrongPasswordCount++;
    if (tracker && tracker.active) tracker.addLog("SAI_MAT_KHAU", `Nhập sai mật khẩu đề khi ${actionLabel} (lần ${wrongPasswordCount})`);
    errBox.textContent = err.message;
  } else {
    errBox.textContent = "Không kết nối được máy chủ để xác thực giám thị. Kiểm tra mạng rồi thử lại.";
  }
  errBox.style.display = "block";
}

// Bai bi khoa vi roi trang nhieu lan: giam thi nhap ma 6 so cua de tren man che -> server ghi MO_KHOA
async function unlockLockedExam() {
  const input = document.getElementById("shieldCode");
  const errBox = document.getElementById("shieldError");
  const btn = document.getElementById("btnShieldUnlock");
  const password = input.value.trim();
  if (!password || !currentExam) return;
  btn.disabled = true;
  errBox.style.display = "none";
  const detail = `Giám thị mở khoá bài thi (thí sinh đã rời bài ${Lockdown.leaves} lần).`;
  try {
    await StudentApi.proctorExit({
      password,
      type: "MO_KHOA",
      student_name: currentStudent,
      exam_id: currentExam.id,
      exam_title: currentExam.title,
      detail,
      action_logs: tracker ? tracker.getLogs() : []
    });
  } catch (err) {
    btn.disabled = false;
    input.value = "";
    if (err.status === 401 || err.status === 429) {
      if (tracker && tracker.active) tracker.addLog("SAI_MAT_KHAU", "Nhập sai mật khẩu đề khi mở khoá bài thi");
      errBox.textContent = err.message;
    } else {
      errBox.textContent = "Không kết nối được máy chủ để xác thực giám thị. Kiểm tra mạng rồi thử lại.";
    }
    errBox.style.display = "block";
    return;
  }
  btn.disabled = false;
  tracker.addLog("MO_KHOA", detail);
  Lockdown.unlock();
  await Lockdown.resume(); // bam nut = thao tac nguoi dung -> vao lai toan man hinh duoc
}

// Mat khau vao de: dung -> server cap ve vao de, luu lai roi vao bai
async function verifyEntry(password) {
  const examId = dialogExamId;
  try {
    const exam = await StudentApi.getExam(examId, currentStudent, { password });
    if (exam.entry_token) EntryToken.set(examId, currentStudent, exam.entry_token);
  } catch (err) {
    return showProctorError(err, "vào đề");
  }
  hideUnlockDialog();
  startExam(examId);
}

// Giam thi nhap dung ma -> server ghi CHO_LAM_LAI va cap them 1 luot
async function verifyRetake(password) {
  const examId = dialogExamId;
  try {
    await StudentApi.retake({ password, student_name: currentStudent, exam_id: examId });
  } catch (err) {
    // 409: van con luot (vd: da duoc cho lam lai nhung chua vao) -> vao thang
    if (err.status !== 409) return showProctorError(err, "cho làm lại");
  }
  hideUnlockDialog();
  StorageHelper.clearDraft(examId, currentStudent); // lan lam moi, khong dung ban nhap cu
  delete submittedByExam[examId];
  startExam(examId);
}

async function verifyUnlock() {
  const password = document.getElementById("proctorInput").value.trim();
  if (!password) return;
  const btn = document.getElementById("btnConfirmExit");
  btn.disabled = true;
  btn.textContent = "Đang xác thực...";
  document.getElementById("unlockError").style.display = "none";
  if (exitMode === "retake") return verifyRetake(password);
  if (exitMode === "entry") return verifyEntry(password);

  // Con lai: thoat khan cap khi dang lam bai (nut chi co trong luc lam bai)
  if (!currentExam) return hideUnlockDialog();
  flushPendingInput();
  const wrongNote = wrongPasswordCount ? ` Sai mật khẩu đề ${wrongPasswordCount} lần trước đó.` : "";
  const reason = document.getElementById("exitReason").value.trim() || "không ghi lý do";
  const mins = Math.floor(remainingSeconds / 60), secs = remainingSeconds % 60;
  const detail = `Giám thị cho thoát khẩn cấp. Lý do: ${reason}. Đã trả lời ${getAnsweredCount()}/${answerableIndexes().length} câu, còn ${mins} phút ${secs} giây.${wrongNote}`;

  const awayLog = Lockdown.awayLogPayload("lúc thoát khẩn cấp");
  const exitLog = { time: new Date().toLocaleTimeString("vi-VN"), timestamp: new Date().toISOString(), type: "THOAT_KHAN_CAP", detail };
  try {
    // Mat khau chi server biet; dung -> server ghi su co vao exam_events
    await StudentApi.proctorExit({
      password,
      type: "THOAT_KHAN_CAP",
      student_name: currentStudent,
      exam_id: currentExam.id,
      exam_title: currentExam.title,
      detail,
      action_logs: [...tracker.getLogs(), ...(awayLog ? [awayLog] : []), exitLog]
    });
  } catch (err) {
    return showProctorError(err, "thoát khẩn cấp");
  }

  if (timerInterval) clearInterval(timerInterval);
  if (awayLog) {
    Lockdown.clearAway();
    tracker.addLog(awayLog.type, awayLog.detail, awayLog.question_index, awayLog.selected_option);
  }
  tracker.addLog("THOAT_KHAN_CAP", detail);
  saveDraftNow(); // giu bai lam + nhat ky de vao lam tiep ("Tiep tuc lam bai" o danh sach de)
  tracker.stop();
  Lockdown.stop();
  Lockdown.exitFullscreen();
  // Bo ghim man hinh (app Android) nhung KHONG dong app; SEB cung khong dong: chi ve danh sach de
  if (window.KioskBridge && typeof window.KioskBridge.unlock === "function") window.KioskBridge.unlock();
  // Tai lai trang danh sach de (KHONG o lai trang cu): trinh duyet bo sach trang thai toan man hinh / khoa ban phim /
  // lich su da them. O lai trang cu tren Edge co the treo ca trang (ke ca hop confirm cua trinh duyet).
  window.location.replace(`exam.html?user=${encodeURIComponent(currentStudent)}`);
}
