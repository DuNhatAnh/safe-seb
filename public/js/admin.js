// Dieu phoi UI admin. Logic dang cau + cac phan cua de nam o question-types.js.
let parsedQuestions = [];   // Cau hoi phang (co part, points), chi giu trong bo nho
let allResultsData = [];    // ket qua cua TRANG dang xem (phan trang phia server)
let customKinds = [];       // dang cau admin them (app_settings "question_kinds")
let editingKindId = null;   // dang cau dang sua trong modal (null = them moi)
let editing = null;         // { index | null, part, typeId, preset } cau dang sua trong modal
let editingExamId = null;   // de da xuat ban dang duoc sua (null = tao de moi)
let customRules = {};       // { all: quy tac dinh dang da chinh sua } (app_settings "format_rules")
const RULES_KEY = "all";
let detailIndex = null;    // ket qua dang xem
let detailExam = null;      // de thi cua ket qua dang xem (de hien noi dung cau tu luan)
let allEvents = [];         // su co phong thi cua trang dang xem
// So muc / trang lay tu paging-config.js (PAGING)
const ADMIN_EXAM_PAGE = PAGING.adminExams, RESULT_PAGE = PAGING.adminResults, EVENT_PAGE = PAGING.adminEvents;
let adminExamState = { q: "", page: 1, subject: "", visibility: "" }; // subject "" = moi mon, visibility "" = tat ca
let resultPage = 1, eventPage = 1;
let adminSearchTimer = null, resultFilterTimer = null;

function clone(v) { return JSON.parse(JSON.stringify(v)); }

window.addEventListener("DOMContentLoaded", async () => {
  if (!sessionStorage.getItem(ADMIN_TOKEN_KEY)) {
    alert("Vui lòng đăng nhập tài khoản quản trị!");
    window.location.href = "index.html";
    return;
  }
  await loadKinds();
  renderSubjectSelects();
  loadExistingExams();
  loadResults();

  // Dan anh truc tiep (Ctrl+V) khi dang mo modal cau hoi
  document.addEventListener("paste", e => {
    if (document.getElementById("questionModal").style.display !== "flex") return;
    const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith("image/"));
    if (file) { e.preventDefault(); onImagePicked(file); }
  });
});

function logoutAdmin() {
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  window.location.href = "index.html";
}

function showPage(pageId) {
  document.querySelectorAll(".page").forEach(p => { p.hidden = p.id !== pageId; });
  document.querySelectorAll(".sidebar-item").forEach(b => b.classList.toggle("active", b.dataset.page === pageId));
  if (pageId === "pageCreate") loadExistingExams();
  if (pageId === "pageKinds") renderKindsPage();
  if (pageId === "pageResults") loadResults();
  if (pageId === "pageVersions") loadVersions();
  if (pageId === "pageStudents") loadStudentAccounts(1);
}

// =================================================== TAI KHOAN HOC SINH (phan trang o server)
let studentPage = 1;
let studentRows = [];
let studentSearchTimer = null;
let studentPasswordId = null;

function showStudentMsg(text, ok = true) {
  const box = document.getElementById("studentMsg");
  box.className = `alert-box ${ok ? "alert-info" : "alert-danger"}`;
  box.textContent = text;
  box.style.display = text ? "block" : "none";
}

async function loadStudentAccounts(page = studentPage) {
  studentPage = page;
  const tbody = document.getElementById("studentTableBody");
  const q = document.getElementById("studentSearch").value.trim();
  try {
    const data = await apiRequest("admin/students", { method: "POST", body: { q, page, size: PAGING.adminStudents } });
    studentRows = data.items;
    document.getElementById("studentPager").innerHTML = pagerHtml(data, "loadStudentAccounts");
    tbody.innerHTML = studentRows.length
      ? studentRows.map(s => `
        <tr>
          <td><strong>${escapeHtml(s.display_name)}</strong></td>
          <td>${s.is_locked ? '<span class="badge badge-red">Đã khoá</span>' : '<span class="badge badge-green">Đang dùng</span>'}</td>
          <td>${s.created_at ? new Date(s.created_at).toLocaleDateString("vi-VN") : "--"}</td>
          <td><div class="student-actions">
            <button type="button" class="btn btn-outline btn-sm" onclick="openStudentPassword(${s.id})">Đặt lại mật khẩu</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="setStudentLocked(${s.id}, ${!s.is_locked})">${s.is_locked ? "Mở khoá" : "Khoá"}</button>
            <button type="button" class="btn btn-outline btn-sm btn-danger-outline" onclick="deleteStudentAccount(${s.id})">Xoá</button>
          </div></td>
        </tr>`).join("")
      : `<tr><td colspan="4" style="text-align: center; color: var(--text-muted);">${q ? "Không có tài khoản khớp." : "Chưa có tài khoản học sinh nào."}</td></tr>`;
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--danger);">Không tải được tài khoản: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function onStudentSearch() {
  clearTimeout(studentSearchTimer);
  studentSearchTimer = setTimeout(() => loadStudentAccounts(1), 350);
}

async function createStudentAccount(e) {
  e.preventDefault();
  const name = document.getElementById("newStudentName");
  const password = document.getElementById("newStudentPassword");
  try {
    const acc = await apiRequest("admin/students/create", { method: "POST", body: { name: name.value, password: password.value } });
    showStudentMsg(`Đã thêm tài khoản "${acc.display_name}".`);
    name.value = "";
    password.value = "";
    loadStudentAccounts(1);
  } catch (err) {
    showStudentMsg(err.message, false);
  }
}

async function importStudentAccounts(e) {
  e.preventDefault();
  const text = document.getElementById("studentImportText");
  try {
    const r = await apiRequest("admin/students/import", { method: "POST", body: { text: text.value } });
    showStudentMsg(`Thêm mới ${r.created}, đặt lại mật khẩu ${r.updated} tài khoản.${r.errors.length ? `\nBỏ qua ${r.errors.length} dòng lỗi:\n${r.errors.join("\n")}` : ""}`, !r.errors.length);
    if (!r.errors.length) text.value = "";
    loadStudentAccounts(1);
  } catch (err) {
    showStudentMsg(err.message, false);
  }
}

function openStudentPassword(id) {
  const s = studentRows.find(r => r.id === id);
  if (!s) return;
  studentPasswordId = id;
  document.getElementById("studentPasswordTitle").textContent = `Đặt lại mật khẩu · ${s.display_name}`;
  document.getElementById("studentNewPassword").value = "";
  document.getElementById("studentPasswordError").style.display = "none";
  openModal("studentPasswordModal");
  document.getElementById("studentNewPassword").focus();
}

async function saveStudentPassword(e) {
  e.preventDefault();
  const err = document.getElementById("studentPasswordError");
  try {
    const acc = await apiRequest("admin/students/reset-password", { method: "POST", body: { id: studentPasswordId, password: document.getElementById("studentNewPassword").value } });
    closeModal("studentPasswordModal");
    showStudentMsg(`Đã đặt mật khẩu mới cho "${acc.display_name}".`);
  } catch (ex) {
    err.textContent = ex.message;
    err.style.display = "block";
  }
}

async function setStudentLocked(id, locked) {
  try {
    await apiRequest("admin/students/lock", { method: "POST", body: { id, locked } });
    loadStudentAccounts();
  } catch (err) {
    showStudentMsg(err.message, false);
  }
}

async function deleteStudentAccount(id) {
  const s = studentRows.find(r => r.id === id);
  if (!s || !confirm(`Xoá tài khoản "${s.display_name}"? Bài làm cũ vẫn giữ.`)) return;
  try {
    await apiRequest("admin/students/delete", { method: "POST", body: { id } });
    showStudentMsg(`Đã xoá tài khoản "${s.display_name}".`);
    loadStudentAccounts();
  } catch (err) {
    showStudentMsg(err.message, false);
  }
}

// =================================================== LICH SU PHIEN BAN (bang app_versions)
// Noi dung thay doi la markdown don gian tu CHANGELOG.md: "- " dong, **dam**, `ma`
function changelogHtml(md) {
  const inline = s => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`(.+?)`/g, "<code>$1</code>");
  const items = String(md || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  return `<ul class="version-notes">${items.map(l => `<li>${inline(l.replace(/^[-*]\s+/, ""))}</li>`).join("")}</ul>`;
}

const cmpVersion = (a, b) => {
  const p = v => (/(\d+)\.(\d+)/.exec(String(v)) || [0, 0, 0]).slice(1).map(Number);
  const [x, y] = [p(a), p(b)];
  return x[0] - y[0] || x[1] - y[1];
};

async function loadVersions() {
  const body = document.getElementById("versionTableBody");
  const current = document.getElementById("versionCurrent");
  try {
    const [rows, info] = await Promise.all([
      supabaseRequest("app_versions?select=version,released_at,notes,requires_app_update"),
      fetch("/api/version", { cache: "no-store" }).then(r => r.json()).catch(() => null)
    ]);
    const list = (rows || []).sort((a, b) => cmpVersion(b.version, a.version));
    current.innerHTML = info
      ? `Đang chạy bản <strong>${escapeHtml(info.version)}</strong> (${escapeHtml(info.commit)}). ` +
        (info.min_app_version ? `App Android phải từ bản <strong>${escapeHtml(info.min_app_version)}</strong> trở lên.` : "Hiện không chặn app Android cũ.")
      : "Không đọc được phiên bản đang chạy.";
    body.innerHTML = list.length ? list.map(v => `
      <tr>
        <td><strong>${escapeHtml(v.version)}</strong>${info && v.version === info.version ? ' <span class="badge badge-blue">Đang chạy</span>' : ""}</td>
        <td class="nowrap">${v.released_at ? new Date(v.released_at).toLocaleDateString("vi-VN") : "--"}</td>
        <td>${changelogHtml(v.notes)}</td>
        <td>${v.requires_app_update ? '<span class="badge badge-red">Bắt buộc cài lại app</span>' : '<span class="badge badge-muted">Không cần</span>'}</td>
      </tr>`).join("") : '<tr><td colspan="4">Chưa có dữ liệu (chạy npm run db:versions hoặc deploy lại).</td></tr>';
  } catch (err) {
    body.innerHTML = `<tr><td colspan="4">Không tải được lịch sử phiên bản: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function showErrorList(boxId, title, errors) {
  const box = document.getElementById(boxId);
  box.innerHTML = (title ? `<strong>${escapeHtml(title)}</strong><br>` : "") + errors.map(e => `- ${escapeHtml(e)}`).join("<br>");
  box.style.display = errors.length ? "block" : "none";
}

// =================================================== DANG CAU HOI
// Khong con mau cau truc de: de nhan moi cau truc khi nhap JSON. Trang "Dang cau hoi" chi them dang
// (1 dang goc + cai dat san + diem mac dinh moi cau), luu o app_settings key "question_kinds".
async function loadKinds() {
  const saved = await SettingsService.get("question_kinds");
  customKinds = [];
  (Array.isArray(saved) ? saved : []).forEach(k => {
    const r = normalizeKind(k, customKinds);
    if (!r.errors.length) customKinds.push(r.kind);
  });
  const rules = await SettingsService.get("format_rules");
  customRules = rules && typeof rules === "object" && !Array.isArray(rules) ? rules : {};
}

function kindOptionsHtml(selectedId) {
  return BUILTIN_KINDS.concat(customKinds).map(k =>
    `<option value="${escapeHtml(k.id)}" ${k.id === selectedId ? "selected" : ""}>${escapeHtml(k.name)}</option>`).join("");
}

function renderKindsPage() {
  document.getElementById("kindsLocalNote").style.display = SettingsService.isLocal ? "block" : "none";
  const row = (k, custom) => `
    <tr>
      <td><code>${escapeHtml(k.id)}</code></td>
      <td><strong>${escapeHtml(k.name)}</strong>${custom ? "" : ' <span class="badge badge-muted">Có sẵn</span>'}</td>
      <td>${escapeHtml(QUESTION_TYPES[k.base].label)}</td>
      <td>${escapeHtml(kindSettingsText(k) || "—")}</td>
      <td>${fmtNum(k.points)}</td>
      <td class="nowrap">${custom ? `
        <button class="btn btn-outline btn-sm" onclick="openKindModal('${escapeHtml(k.id)}')">Sửa</button>
        <button class="btn btn-outline btn-sm btn-danger-outline" onclick="deleteKind('${escapeHtml(k.id)}')">Xoá</button>` : ""}</td>
    </tr>`;
  document.getElementById("kindTableBody").innerHTML =
    BUILTIN_KINDS.map(k => row(k, false)).join("") + customKinds.map(k => row(k, true)).join("");

  document.getElementById("typeCards").innerHTML = Object.entries(QUESTION_TYPES).map(([id, type]) => `
    <div class="type-card">
      <div class="type-card-head"><div><strong>${escapeHtml(type.label)}</strong> <code>${id}</code></div></div>
      <p class="type-card-desc">${escapeHtml(type.description)}</p>
      <div class="type-card-example">
        <div style="margin-bottom: 6px;">${renderMath(type.example.question)}</div>
        ${type.renderPreview(type.example)}
      </div>
    </div>`).join("");
}

function openKindModal(id = null) {
  const k = id ? customKinds.find(x => x.id === id) : null;
  editingKindId = k ? k.id : null;
  document.getElementById("kindModalTitle").textContent = k ? `Sửa dạng "${k.name}"` : "Thêm dạng câu hỏi";
  document.getElementById("kindName").value = k?.name || "";
  document.getElementById("kindId").value = k?.id || "";
  document.getElementById("kindBase").innerHTML = Object.entries(QUESTION_TYPES).map(([tid, t]) =>
    `<option value="${tid}" ${tid === (k?.base || "fill") ? "selected" : ""}>${escapeHtml(t.label)}</option>`).join("");
  document.getElementById("kindPoints").value = k ? k.points : 0.5;
  document.getElementById("kindMaxLength").value = k?.settings?.max_length || 0;
  document.getElementById("kindKeypad").value = k?.settings?.keypad || "";
  document.getElementById("kindError").style.display = "none";
  onKindBaseChange();
  openModal("kindModal");
  document.getElementById("kindName").focus();
}

function onKindBaseChange() {
  document.getElementById("kindFillSettings").style.display = document.getElementById("kindBase").value === "fill" ? "" : "none";
}

async function saveKind() {
  const base = document.getElementById("kindBase").value;
  const raw = {
    id: document.getElementById("kindId").value,
    name: document.getElementById("kindName").value,
    base,
    points: document.getElementById("kindPoints").value,
    settings: base === "fill" ? {
      max_length: Number(document.getElementById("kindMaxLength").value) || 0,
      keypad: document.getElementById("kindKeypad").value
    } : undefined
  };
  const others = customKinds.filter(k => k.id !== editingKindId);
  const { kind, errors } = normalizeKind(raw, others);
  if (errors.length) return showErrorList("kindError", "", errors);
  const next = editingKindId ? customKinds.map(k => (k.id === editingKindId ? kind : k)) : customKinds.concat(kind);
  try {
    await SettingsService.set("question_kinds", next);
  } catch (err) {
    return showErrorList("kindError", "Không lưu được dạng:", [err.message]);
  }
  customKinds = next;
  closeModal("kindModal");
  renderKindsPage();
  showToast("Đã lưu dạng câu hỏi.");
}

// Xoa dang chi anh huong lan nhap JSON sau: de da tao giu nguyen (cai dat da chep vao tung cau)
async function deleteKind(id) {
  const k = customKinds.find(x => x.id === id);
  if (!k || !confirm(`Xoá dạng "${k.name}"? Đề đã tạo không bị ảnh hưởng.`)) return;
  const next = customKinds.filter(x => x.id !== id);
  try {
    await SettingsService.set("question_kinds", next);
  } catch (err) {
    return alert("Không xoá được dạng: " + err.message);
  }
  customKinds = next;
  renderKindsPage();
}

// =================================================== MON HOC
function renderSubjectSelects() {
  document.getElementById("examSubject").innerHTML = EXAM_SUBJECTS.map(s => `<option value="${s.id}">${escapeHtml(s.label)}</option>`).join("");
  document.getElementById("adminExamSubject").innerHTML = '<option value="">Mọi môn</option>'
    + EXAM_SUBJECTS.map(s => `<option value="${s.id}">${escapeHtml(s.label)}</option>`).join("");
}

function onAdminExamSubject(value) {
  adminExamState = { ...adminExamState, subject: isSubject(value) ? value : "", page: 1 };
  loadExistingExams(1);
}

function onAdminExamVisibility(value) {
  adminExamState = { ...adminExamState, visibility: value === "visible" || value === "hidden" ? value : "", page: 1 };
  loadExistingExams(1);
}

function showToast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1800);
}

// =================================================== QUY TAC + NHAP JSON
// Quy tac la 1 khoi van ban chung (sinh tu cac dang cau), sua & luu duoc (app_settings "format_rules", key "all").
// Day chi la huong dan de sao chep; viec kiem tra JSON khi nhap theo normalizeExam.
function defaultRulesText() {
  return buildRulesText(customKinds);
}

function openRulesModal() {
  document.getElementById("rulesText").value = customRules[RULES_KEY] ?? defaultRulesText();
  renderRulesStatus();
  openModal("rulesModal");
}

function renderRulesStatus() {
  const custom = customRules[RULES_KEY] !== undefined;
  const dirty = document.getElementById("rulesText").value !== (customRules[RULES_KEY] ?? defaultRulesText());
  document.getElementById("rulesStatus").textContent = (custom
    ? "Đang dùng quy tắc đã chỉnh sửa. Nếu thêm / đổi dạng câu hỏi, hãy cập nhật lại quy tắc hoặc bấm Khôi phục mặc định."
    : "Quy tắc mặc định, tự sinh từ các dạng câu hỏi. Có thể sửa trực tiếp rồi bấm Lưu quy tắc.")
    + (dirty ? " (Có thay đổi chưa lưu)" : "");
  document.getElementById("btnSaveRules").disabled = !dirty;
  document.getElementById("btnResetRules").disabled = !custom && !dirty;
}

function onRulesInput() { renderRulesStatus(); }

async function saveRules() {
  const text = document.getElementById("rulesText").value;
  if (!text.trim() || text === defaultRulesText()) delete customRules[RULES_KEY];
  else customRules[RULES_KEY] = text;
  await SettingsService.set("format_rules", customRules);
  if (customRules[RULES_KEY] === undefined) document.getElementById("rulesText").value = defaultRulesText();
  renderRulesStatus();
  showToast("Đã lưu quy tắc định dạng.");
}

async function resetRules() {
  if (!confirm("Khôi phục quy tắc mặc định (tự sinh từ các dạng câu hỏi)? Nội dung đã chỉnh sửa sẽ mất.")) return;
  delete customRules[RULES_KEY];
  await SettingsService.set("format_rules", customRules);
  document.getElementById("rulesText").value = defaultRulesText();
  renderRulesStatus();
}

function openJsonModal() {
  document.getElementById("jsonInputArea").value = "";
  document.getElementById("jsonModalError").style.display = "none";
  document.getElementById("jsonImportModeRow").style.display = parsedQuestions.length ? "flex" : "none";
  openModal("jsonModal");
  document.getElementById("jsonInputArea").focus();
}

function partCountOf(questions) {
  return new Set(questions.map(q => q.part)).size;
}

// Nhan moi cau truc: so phan, dang tung phan, so cau lay tu JSON. Chi chan loi du lieu (theo tung cau / dang khong ton tai).
function submitJsonModal() {
  const raw = document.getElementById("jsonInputArea").value.trim();
  if (!raw) return showErrorList("jsonModalError", "", ["Vui lòng dán nội dung JSON."]);

  let data;
  try {
    data = JSON.parse(fixJsonBackslashes(raw));
  } catch (e) {
    return showErrorList("jsonModalError", "JSON không hợp lệ:", [e.message + " (kiểm tra dấu ngoặc, dấu phẩy, dấu nháy)"]);
  }

  const result = normalizeExam(data, customKinds);
  if (result.errors.length || !result.questions.length) {
    return showErrorList("jsonModalError", "Lỗi định dạng:", result.errors);
  }

  // Noi them: cac phan cua JSON xep sau cac phan dang co
  const appendMode = document.querySelector('input[name="jsonImportMode"]:checked')?.value === "append" && parsedQuestions.length;
  if (result.title) document.getElementById("examTitle").value = result.title;
  if (result.duration_minutes >= 1) document.getElementById("examDuration").value = result.duration_minutes;
  // Mon: "subject" trong JSON, khong co thi doan theo tieu de; khong doan duoc thi giu mon dang chon
  if (result.subject && !appendMode) document.getElementById("examSubject").value = result.subject;
  if (appendMode) {
    const offset = partCountOf(parsedQuestions);
    parsedQuestions = normalizeExam(parsedQuestions.concat(result.questions.map(q => ({ ...q, part: q.part + offset }))), customKinds).questions;
  } else {
    parsedQuestions = result.questions;
  }
  showUploadStatus(`Đã nhập ${result.questions.length} câu hỏi, ${partCountOf(result.questions)} phần. Môn: ${subjectLabel(document.getElementById("examSubject").value)}.`);

  closeModal("jsonModal");
  renderPreview();
}

function showUploadStatus(msg) {
  const el = document.getElementById("uploadStatus");
  el.textContent = msg;
  el.style.display = msg ? "block" : "none";
}

// =================================================== THEM / SUA CAU
// index: cau dang sua (null = them moi). Them moi vao phan co san: lay dang + cai dat + diem cua cau dau phan.
// Them phan moi: kindId = dang cau chon o "+ Them phan".
function openQuestionModal(index, part, kindId) {
  const q = index !== null ? parsedQuestions[index] : null;
  let typeId, preset = null, points;
  if (q) {
    part = q.part;
    typeId = typeIdOf(q);
    points = maxPoints(q);
  } else if (kindId) {
    const kind = findKind(kindId, customKinds);
    if (!kind) return alert("Dạng câu hỏi không tồn tại.");
    part = partCountOf(parsedQuestions);
    typeId = kind.base;
    preset = kind.settings ? { ...kind.settings } : null;
    points = kind.points;
  } else {
    const first = groupByPart(parsedQuestions).find(g => g.part === part)?.items[0]?.q;
    typeId = first ? typeIdOf(first) : "single";
    if (first && typeId === "fill") preset = { max_length: fillMaxLength(first), keypad: fillKeypad(first) };
    points = first ? maxPoints(first) : 1;
  }
  editing = { index, part, typeId };

  const label = q ? questionLabel(parsedQuestions, index).text : `${partLabel(part)} · Câu mới`;
  document.getElementById("questionModalTitle").textContent = `${q ? "Sửa" : "Thêm"} ${label} — ${QUESTION_TYPES[typeId].label}`;
  document.getElementById("modalQText").value = q ? q.question : "";
  document.getElementById("modalQPoints").value = points;
  document.getElementById("modalTypeEditor").innerHTML = QUESTION_TYPES[typeId].renderEditor(q || preset);
  document.getElementById("modalQError").style.display = "none";
  setModalImage(q?.image || "");
  updateModalMathPreview();
  openModal("questionModal");
  document.getElementById("modalQText").focus();
}

// "+ Them phan": chon dang roi soan cau dau tien cua phan
function addPart() {
  openQuestionModal(null, null, document.getElementById("newPartKind").value);
}

// Dat cung 1 diem cho moi cau cua 1 phan
function applyPartPoints(part) {
  const input = document.querySelector(`.part-points[data-part="${part}"]`);
  const p = readPoints(input?.value);
  if (!(p >= 0)) return alert("Điểm mỗi câu phải là số ≥ 0.");
  parsedQuestions.forEach(q => { if (q.part === part) q.points = p; });
  renderPreview();
}

function updateModalMathPreview() {
  const text = document.getElementById("modalQText").value.trim();
  document.getElementById("modalQMathPreview").innerHTML = text ? renderMath(text) : "Xem trước công thức sẽ hiện ở đây...";
}

// O "ma base64" la nguon du lieu cua hinh; chon file / dan anh se dien base64 vao o nay.
function setModalImage(src) {
  document.getElementById("modalQImageB64").value = src || "";
  onImageB64Input();
}

function onImageB64Input() {
  const { src, error } = normalizeImage(document.getElementById("modalQImageB64").value);
  const err = document.getElementById("modalQImageB64Err");
  err.textContent = error || "";
  err.style.display = error ? "block" : "none";
  document.getElementById("modalQImage").src = src || "";
  document.getElementById("modalQImageBox").style.display = src ? "flex" : "none";
}

async function onImagePicked(file) {
  if (!file) return;
  try {
    setModalImage(await compressImage(file));
  } catch (err) {
    alert(err.message);
  }
}

function saveQuestionModal() {
  const { index, part, typeId } = editing;
  const raw = {
    type: typeId,
    part,
    question: document.getElementById("modalQText").value,
    points: document.getElementById("modalQPoints").value,
    image: document.getElementById("modalQImageB64").value,
    ...QUESTION_TYPES[typeId].readEditor(document.getElementById("modalTypeEditor"))
  };
  const { q, errors } = normalizeOne(raw, customKinds);
  if (errors.length) return showErrorList("modalQError", "", errors);
  q.part = part;

  const list = parsedQuestions.slice();
  if (index !== null) list[index] = q;
  else list.push(q);
  parsedQuestions = normalizeExam(list, customKinds).questions; // sap lai theo phan

  closeModal("questionModal");
  renderPreview();
}

function deleteQuestion(index) {
  if (!confirm(`Xoá ${questionLabel(parsedQuestions, index).text}?`)) return;
  parsedQuestions.splice(index, 1);
  if (!parsedQuestions.length && editingExamId === null) return resetImport();
  parsedQuestions = normalizeExam(parsedQuestions, customKinds).questions; // phan rong bi bo, danh so lai
  renderPreview();
}

function cancelImport() {
  if (editingExamId !== null) return cancelEditExam();
  if (confirm(`Huỷ toàn bộ ${parsedQuestions.length} câu hỏi đang nhập?`)) resetImport();
}

function resetImport() {
  parsedQuestions = [];
  editingExamId = null;
  document.getElementById("examTitle").value = "";
  document.getElementById("examDuration").value = "45";
  document.getElementById("examSubject").value = DEFAULT_SUBJECT;
  showUploadStatus("");
  updateEditModeUi();
  renderPreview();
  loadExistingExams();
}

// =================================================== SUA DE DA TAO
// Cau truc lay tu chinh de (part cua tung cau). Cau dang cu (short_number / essay) duoc doc thanh dang dien.
async function editExam(examId) {
  if (editingExamId === examId) return;
  if (parsedQuestions.length && !confirm("Đang có đề chưa lưu trong khung soạn. Bỏ đề đó để sửa đề #" + examId + "?")) return;
  let exam;
  try {
    exam = await ExamService.getExamDetail(examId);
  } catch (err) {
    return alert("Không tải được đề thi: " + err.message);
  }
  if (!exam) return alert("Không tìm thấy đề thi #" + examId);

  const questions = Array.isArray(exam.questions) ? exam.questions : [];
  document.getElementById("examTitle").value = exam.title || "";
  document.getElementById("examDuration").value = exam.duration_minutes || 45;
  document.getElementById("examSubject").value = isSubject(exam.subject) ? exam.subject : DEFAULT_SUBJECT;
  parsedQuestions = normalizeExam(clone(questions), customKinds).questions;
  editingExamId = exam.id;
  showUploadStatus("");
  updateEditModeUi();
  renderPreview();
  loadExistingExams();
  document.getElementById("examEditorCard").scrollIntoView({ behavior: "smooth" });
}

function cancelEditExam() {
  if (confirm(`Huỷ sửa đề #${editingExamId}? Các thay đổi chưa lưu sẽ mất.`)) resetImport();
}

function updateEditModeUi() {
  const on = editingExamId !== null;
  document.getElementById("examEditorHeading").textContent = on ? `Sửa đề thi #${editingExamId}` : "Tạo đề thi mới";
  document.getElementById("btnCancelEdit").style.display = on ? "inline-flex" : "none";
  document.getElementById("btnCancelImport").style.display = on ? "none" : "";
  const note = document.getElementById("editExamNote");
  note.style.display = on ? "block" : "none";
  note.textContent = on ? "Đang sửa đề đã xuất bản. Bấm \"Lưu thay đổi\" để cập nhật cho thí sinh." : "";
  if (!on) return;
  const examId = editingExamId;
  supabasePage(`exam_results?select=id&exam_id=eq.${examId}&limit=1`).then(({ total }) => {
    if (editingExamId === examId && total) {
      note.textContent = `Đề này đã có ${total} bài nộp. Điểm các bài cũ không được chấm lại; thêm / xoá / đổi thứ tự câu có thể làm lệch phần xem lại bài cũ.`;
    }
  }).catch(() => { });
}

// =================================================== XEM TRUOC THEO PHAN
// Ve phan dap an cua 1 cau theo DANG CUA CAU (khong theo dang cua phan). Du lieu cau hong thi bao loi tai cau,
// khong lam hong ca khung.
function previewBody(q, partType) {
  const type = QUESTION_TYPES[typeIdOf(q)] || partType;
  try {
    return type.renderPreview(q);
  } catch (err) {
    return `<div class="field-error">Không hiển thị được đáp án của câu này (dữ liệu câu không hợp lệ).</div>`;
  }
}

// Cac phan lay tu chinh cac cau (khong theo mau co dinh)
function renderPreview() {
  const section = document.getElementById("previewSection");
  const show = parsedQuestions.length > 0 || editingExamId !== null;
  section.style.display = show ? "block" : "none";
  if (!show) return;

  const result = normalizeExam(parsedQuestions, customKinds);
  document.getElementById("previewCount").textContent = parsedQuestions.length;
  document.getElementById("previewPoints").textContent = fmtNum(parsedQuestions.reduce((s, q) => s + maxPoints(q), 0));

  // Loi chung (khong gan voi cau cu the) hien o dau
  showErrorList("previewErrors", "Chưa thể xuất bản:", result.errors.filter(e => !/ · Câu \d+: /.test(e)));

  const groups = groupByPart(parsedQuestions);
  document.getElementById("previewList").innerHTML = groups.map(g => {
    const pi = g.part;
    const t = QUESTION_TYPES[g.type] || QUESTION_TYPES.single;
    const items = g.items;
    const partTotal = items.reduce((s, it) => s + maxPoints(it.q), 0);
    return `
      <div class="part-block">
        <div class="part-head">
          <strong>${partLabel(pi)}.</strong> ${escapeHtml(t.intro(items.length))}
          <span class="chip">${escapeHtml(t.label)} · ${items.length} câu · ${fmtNum(partTotal)}đ</span>
          <span class="part-points-row">
            <label>Điểm mỗi câu <input type="number" class="form-control part-points" data-part="${pi}" min="0" step="0.05" value="${maxPoints(items[0].q)}"></label>
            <button type="button" class="btn btn-outline btn-sm" onclick="applyPartPoints(${pi})">Áp dụng cả phần</button>
          </span>
        </div>
        ${items.map(({ q, index, num }) => {
          const qErr = result.qErrors[index] || [];
          return `
          <div class="pv-card ${qErr.length ? "pv-invalid" : ""}">
            <div class="pv-head">
              <div><strong class="pv-num">Câu ${num}.</strong> <span class="badge badge-muted">${fmtNum(maxPoints(q))}đ</span></div>
              <div class="q-actions">
                <button class="btn btn-outline" onclick="openQuestionModal(${index})">✎ Sửa</button>
                <button class="btn btn-outline btn-danger-outline" onclick="deleteQuestion(${index})">🗑 Xoá</button>
              </div>
            </div>
            <div class="pv-question">${renderMath(q.question)}</div>
            ${q.image ? `<img class="q-image" src="${escapeHtml(q.image)}" alt="Hình vẽ">` : ""}
            ${previewBody(q, t)}
            ${qErr.map(e => `<div class="field-error">${escapeHtml(e)}</div>`).join("")}
          </div>`;
        }).join("")}
        <button type="button" class="btn-icon-add" title="Thêm câu vào ${partLabel(pi)}" onclick="openQuestionModal(null, ${pi})">+</button>
      </div>`;
  }).join("") + `
    <div class="add-part-row">
      <label for="newPartKind">Thêm phần mới (${partLabel(groups.length)}):</label>
      <select id="newPartKind" class="form-control">${kindOptionsHtml("single")}</select>
      <button type="button" class="btn btn-outline" onclick="addPart()">+ Thêm phần</button>
    </div>`;

  const mathErrors = document.querySelectorAll("#previewList .katex-error").length;
  const btn = document.getElementById("btnSaveExam");
  btn.disabled = result.errors.length > 0;
  const action = editingExamId !== null ? `Lưu thay đổi đề #${editingExamId}` : "Xuất bản đề thi lên hệ thống";
  btn.textContent = result.errors.length
    ? `Còn ${result.errors.length} lỗi, chưa thể ${editingExamId !== null ? "lưu" : "xuất bản"}`
    : mathErrors ? `${action} (cảnh báo: ${mathErrors} công thức lỗi hiển thị)` : action;
}

// =================================================== XUAT BAN
async function saveExam() {
  const title = document.getElementById("examTitle").value.trim();
  const duration = parseInt(document.getElementById("examDuration").value, 10);
  const subject = document.getElementById("examSubject").value;

  if (!title) { alert("Vui lòng nhập tiêu đề đề thi!"); return document.getElementById("examTitle").focus(); }
  if (!(duration >= 1)) { alert("Thời gian làm bài phải từ 1 phút trở lên!"); return document.getElementById("examDuration").focus(); }
  if (normalizeExam(parsedQuestions, customKinds).errors.length) return alert("Đề còn lỗi, hãy sửa các lỗi trước khi xuất bản.");

  const btn = document.getElementById("btnSaveExam");
  btn.disabled = true;
  btn.textContent = "Đang lưu đề thi...";
  try {
    if (editingExamId !== null) {
      await ExamService.updateExam(editingExamId, { title, duration_minutes: duration, subject, questions: parsedQuestions });
      alert(`Đã lưu thay đổi đề thi #${editingExamId}.`);
    } else {
      await ExamService.createExam(title, duration, parsedQuestions, subject);
      alert("Đã xuất bản đề thi! Tất cả thí sinh có thể vào làm.");
    }
    resetImport();
  } catch (err) {
    alert("Lỗi khi lưu đề thi: " + err.message);
    renderPreview();
  }
}

function onAdminExamSearch(value) {
  clearTimeout(adminSearchTimer);
  adminSearchTimer = setTimeout(() => { adminExamState = { ...adminExamState, q: value.trim(), page: 1 }; loadExistingExams(1); }, 350);
}

// Danh sach de da tao: phan trang phia server (moi tao truoc), tim theo ten
async function loadExistingExams(page = adminExamState.page) {
  adminExamState.page = page;
  const tbody = document.getElementById("examTableBody");
  const pager = document.getElementById("adminExamPager");
  try {
    const search = adminExamState.q ? `&title=ilike.${pgValue(`*${adminExamState.q.replace(/[*%,()"]/g, " ")}*`)}` : "";
    const subjectFilter = isSubject(adminExamState.subject) ? `&subject=eq.${adminExamState.subject}` : "";
    const hiddenFilter = adminExamState.visibility === "visible" ? "&is_hidden=eq.false"
      : adminExamState.visibility === "hidden" ? "&is_hidden=eq.true" : "";
    const { rows: exams, total } = await supabasePage(
      `exams?select=id,title,duration_minutes,assigned_to,require_seb,require_password,lock_on_leave,allow_retake,is_hidden,subject,created_at&order=created_at.desc${search}${subjectFilter}${hiddenFilter}&limit=${ADMIN_EXAM_PAGE}&offset=${(page - 1) * ADMIN_EXAM_PAGE}`);
    if (!exams.length && total && page > 1) return loadExistingExams(Math.ceil(total / ADMIN_EXAM_PAGE));
    pager.innerHTML = pagerHtml({ page, size: ADMIN_EXAM_PAGE, total }, "loadExistingExams");
    tbody.innerHTML = exams && exams.length
      ? exams.map(ex => `
        <tr class="${ex.id === editingExamId ? "editing-exam" : ""}">
          <td>#${ex.id}</td>
          <td><strong>${escapeHtml(ex.title)}</strong>${ex.id === editingExamId ? ' <span class="badge badge-blue">Đang sửa</span>' : ""}${ex.require_seb ? ' <span class="badge badge-amber">Bắt buộc SEB</span>' : ""}${ex.require_password ? ' <span class="badge badge-blue">Có mật khẩu</span>' : ""}${ex.lock_on_leave ? ' <span class="badge badge-red">Khoá khi rời trang</span>' : ""}${ex.allow_retake ? ' <span class="badge badge-green">Làm lại tối đa 3 lần</span>' : ""}${ex.is_hidden ? ' <span class="badge badge-muted">Đang ẩn</span>' : ""}</td>
          <td class="nowrap">${escapeHtml(subjectLabel(ex.subject))}</td>
          <td>${ex.duration_minutes} phút</td>
          <td>${ex.created_at ? new Date(ex.created_at).toLocaleDateString("vi-VN") : "--"}</td>
          <td class="nowrap">
            <button class="btn btn-outline btn-sm btn-icon btn-kebab" title="Thao tác" aria-label="Thao tác đề #${ex.id}" aria-haspopup="menu" aria-expanded="false" onclick="openExamMenu(event, ${ex.id}, ${!!ex.is_hidden})">⋮</button>
          </td>
        </tr>`).join("")
      : `<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">${adminExamState.q || adminExamState.subject || adminExamState.visibility ? "Không có đề nào khớp." : "Chưa có đề thi nào."}</td></tr>`;
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--danger);">Lỗi tải danh sách đề thi.</td></tr>';
  }
}

// =================================================== MENU THAO TAC CUA DE (nut ⋮)
// 1 menu dung chung, noi tren trang (position: fixed) -> khong bi bang cat mat; bam ra ngoai / Esc / cuon la dong
const KEY_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3 21 2"/><path d="m16 7 3 3"/><path d="m19 4 2 2"/></svg>';
let examMenuButton = null;

function openExamMenu(event, examId, hidden) {
  event.stopPropagation();
  const btn = event.currentTarget;
  const wasOpen = examMenuButton === btn;
  closeExamMenu();
  if (wasOpen) return; // bam lai nut dang mo -> dong
  let menu = document.getElementById("examActionMenu");
  if (!menu) {
    menu = document.createElement("div");
    menu.id = "examActionMenu";
    menu.className = "action-menu";
    menu.setAttribute("role", "menu");
    menu.addEventListener("click", e => e.stopPropagation());
    document.body.appendChild(menu);
  }
  const item = (label, action, cls = "") => `<button type="button" role="menuitem" class="action-menu-item ${cls}" onclick="closeExamMenu(); ${action}">${label}</button>`;
  menu.innerHTML = [
    item(`${KEY_ICON} Mật khẩu &amp; cài đặt`, `showProctorCode(${examId})`),
    item("📋 Xem lượt làm bài", `viewExamAttempts(${examId})`),
    item("SEB · Safe Exam Browser", `showSebSettings(${examId})`),
    item("✎ Sửa", `editExam(${examId})`),
    item(hidden ? "👁 Hiện đề" : "🚫 Ẩn đề", `setExamHidden(${examId}, ${!hidden})`),
    item("Xoá", `deleteExam(${examId})`, "danger")
  ].join("");
  menu.style.display = "block";
  // Dat duoi nut, can phai theo nut; khong du cho phia duoi thi mo len tren
  const r = btn.getBoundingClientRect();
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = `${Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))}px`;
  menu.style.top = `${r.bottom + 4 + h > window.innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`;
  btn.setAttribute("aria-expanded", "true");
  examMenuButton = btn;
  menu.querySelector(".action-menu-item").focus();
}

function closeExamMenu() {
  const menu = document.getElementById("examActionMenu");
  if (menu) menu.style.display = "none";
  if (examMenuButton) examMenuButton.setAttribute("aria-expanded", "false");
  examMenuButton = null;
}

document.addEventListener("click", closeExamMenu);
document.addEventListener("keydown", e => { if (e.key === "Escape") closeExamMenu(); });
window.addEventListener("resize", closeExamMenu);
window.addEventListener("scroll", closeExamMenu, true);

// An / hien de voi hoc sinh. An: hoc sinh khong thay, khong bat dau luot moi; ai dang lam do van lam tiep va nop duoc
async function setExamHidden(examId, hidden) {
  try {
    await ExamService.updateExam(examId, { is_hidden: hidden });
    showToast(hidden
      ? `Đã ẩn đề #${examId}: học sinh không thấy đề, ai đang làm dở vẫn làm tiếp và nộp được.`
      : `Đã hiện đề #${examId} cho học sinh.`);
    loadExistingExams();
  } catch (err) {
    alert("Không lưu được: " + err.message);
  }
}

// =================================================== MAT KHAU DE + CAI DAT LAM BAI
// Moi o nhap mat khau (vao de, cho lam lai, mo khoa bai, thoat khan cap) nhan 1 trong 2:
// ma rieng 6 so cua de (doi duoc o day) hoac mat khau chung PROCTOR_PASSWORD.
let proctorCodeExamId = null;

async function showProctorCode(examId, regenerate = false) {
  proctorCodeExamId = examId;
  if (!regenerate) {
    loadEntryPassword(examId);
    loadExamFlags(examId);
  }
  const box = document.getElementById("proctorCodeValue");
  const common = document.getElementById("commonPasswordValue");
  document.getElementById("proctorCodeTitle").textContent = `Mật khẩu đề · Đề #${examId}`;
  box.textContent = "······";
  common.textContent = "······";
  openModal("proctorCodeModal");
  try {
    const res = await StudentApi.proctorCode(examId, regenerate);
    box.textContent = res.code;
    common.textContent = res.common;
    if (regenerate) showToast("Đã đổi mật khẩu riêng của đề. Mật khẩu riêng cũ hết hiệu lực.");
  } catch (err) {
    box.textContent = "Lỗi";
    common.textContent = "Lỗi";
    alert("Không lấy được mật khẩu đề: " + err.message);
  }
}

function regenerateProctorCode() {
  if (!confirm("Đổi mật khẩu riêng của đề? Mật khẩu riêng cũ hết hiệu lực ngay (mật khẩu chung vẫn dùng được).")) return;
  showProctorCode(proctorCodeExamId, true);
}

// Cong tac bat / tat luu thang vao cot cua de (mac dinh deu tat)
const EXAM_FLAGS = {
  lock_on_leave: {
    box: "lockOnLeaveEnabled",
    on: "Đã bật: rời trang là khoá bài.",
    off: "Đã tắt: rời trang chỉ cảnh báo, không cần mật khẩu."
  },
  allow_retake: {
    box: "allowRetakeEnabled",
    on: "Đã bật: thí sinh làm tối đa 3 lần không cần mật khẩu, từ lần thứ 4 phải nhập mật khẩu đề.",
    off: "Đã tắt: mỗi thí sinh làm 1 lần, làm lại phải nhập mật khẩu đề."
  }
};

async function loadExamFlags(examId) {
  try {
    const rows = await supabaseRequest(`exams?id=eq.${examId}&select=${Object.keys(EXAM_FLAGS).join(",")}`);
    for (const [col, f] of Object.entries(EXAM_FLAGS)) document.getElementById(f.box).checked = !!rows?.[0]?.[col];
  } catch (err) {
    alert("Không đọc được cài đặt của đề: " + err.message);
  }
}

async function toggleExamFlag(col) {
  const f = EXAM_FLAGS[col];
  const box = document.getElementById(f.box);
  const on = box.checked;
  try {
    await ExamService.updateExam(proctorCodeExamId, { [col]: on });
    showToast(on ? f.on : f.off);
    loadExistingExams();
  } catch (err) {
    box.checked = !on;
    alert("Không lưu được: " + err.message);
  }
}

function toggleLockOnLeave() { toggleExamFlag("lock_on_leave"); }
function toggleAllowRetake() { toggleExamFlag("allow_retake"); }

// Mat khau vao de (mac dinh tat): bat -> hoc sinh nhap mat khau de moi bat dau lam duoc
async function loadEntryPassword(examId, changes = {}) {
  try {
    const s = await StudentApi.entryPassword(examId, changes);
    document.getElementById("entryPasswordEnabled").checked = s.enabled;
    if ("enabled" in changes) {
      showToast(s.enabled ? "Đã bật mật khẩu vào đề." : "Đã tắt mật khẩu vào đề.");
      loadExistingExams();
    }
  } catch (err) {
    alert("Không lưu được mật khẩu vào đề: " + err.message);
  }
}

function toggleEntryPassword() {
  loadEntryPassword(proctorCodeExamId, { enabled: document.getElementById("entryPasswordEnabled").checked });
}

// =================================================== SAFE EXAM BROWSER
// Moi de: bat buoc SEB hay khong, file .seb, link mo SEB, mat khau thoat SEB (du phong)
let sebExamId = null;

async function showSebSettings(examId, changes = {}) {
  sebExamId = examId;
  document.getElementById("sebModalTitle").textContent = `Safe Exam Browser · Đề #${examId}`;
  openModal("sebModal");
  try {
    const s = await StudentApi.sebSettings(examId, changes);
    document.getElementById("sebRequire").checked = s.require_seb;
    document.getElementById("sebLink").value = s.seb_link;
    document.getElementById("sebDownload").href = s.config_url;
    document.getElementById("sebQuitPassword").textContent = s.quit_password;
    if ("require_seb" in changes) {
      showToast(s.require_seb ? "Đề đã bắt buộc làm trên Safe Exam Browser." : "Đã tắt bắt buộc SEB.");
      loadExistingExams();
    }
    if (changes.regenerate_password) showToast("Đã đổi mật khẩu thoát SEB. Cần phát lại file .seb mới.");
  } catch (err) {
    alert("Không lấy được cài đặt SEB: " + err.message);
  }
}

function toggleSebRequired() {
  showSebSettings(sebExamId, { require_seb: document.getElementById("sebRequire").checked });
}

function regenerateSebPassword() {
  if (!confirm("Đổi mật khẩu thoát SEB? File .seb đã phát trước đó sẽ dùng mật khẩu cũ, cần phát lại file / link mới.")) return;
  showSebSettings(sebExamId, { regenerate_password: true });
}

async function deleteExam(examId) {
  if (!confirm(`Xoá vĩnh viễn đề thi #${examId}?`)) return;
  try {
    await ExamService.deleteExam(examId);
    if (examId === editingExamId) resetImport();
    loadExistingExams();
    loadResults();
  } catch (err) {
    alert("Lỗi khi xoá đề thi: " + err.message);
  }
}

// =================================================== KET QUA + CHAM TU LUAN
// So lan vi pham + co thoat khan cap trong nhat ky
function logFlags(logs) {
  const list = Array.isArray(logs) ? logs : [];
  const violations = list.filter(l => VIOLATION_TYPES.includes(l.type)).length;
  const exits = list.filter(l => l.type === "THOAT_KHAN_CAP").length;
  return (violations ? ` <span class="badge badge-red">Vi phạm ${violations}</span>` : "") +
    (exits ? ` <span class="badge badge-amber">Thoát khẩn cấp ${exits}</span>` : "");
}

// ---- Nhat ky thao tac trong cua so chi tiet: phan trang (PAGING.actionLogs) + loc theo nhom
const LOG_GROUPS = {
  all: { label: "Tất cả", match: () => true },
  answer: { label: "Trả lời", match: l => l.type === "CHON_DAP_AN" || l.type === "NHAP_DAP_AN" },
  nav: { label: "Chuyển câu / đánh dấu", match: l => ["CHUYEN_CAU", "DANH_DAU", "BO_DANH_DAU"].includes(l.type) },
  violation: { label: "Vi phạm", match: l => isViolationLog(l) }
};
let logView = { logs: [], group: "all", page: 1 };

function isViolationLog(log) {
  return VIOLATION_TYPES.includes(log.type) || log.type === "THOAT_KHAN_CAP";
}

function logRowClass(log) {
  if (isViolationLog(log)) return "log-violation";
  if (log.type === "CHUYEN_CAU") return "log-nav";
  if (log.type === "DANH_DAU" || log.type === "BO_DANH_DAU") return "log-flag";
  return "";
}

// Mo nhat ky moi (bai lam / su co): ve trang 1, nhom "Tat ca"
// Thanh keo giua 2 cot cua modal chi tiet: cot trai 20%–75%, nho o localStorage. Pointer events = chuot + cham.
const DETAIL_SPLIT_KEY = "adminDetailSplit";
const clampSplit = v => Math.min(75, Math.max(20, v));
function setDetailSplit(pct, save = true) {
  const v = clampSplit(Number(pct) || 40);
  document.querySelector("#detailModal .detail-split").style.setProperty("--detail-left", `${v}%`);
  document.getElementById("detailResizer").setAttribute("aria-valuenow", String(Math.round(v)));
  if (save) try { localStorage.setItem(DETAIL_SPLIT_KEY, String(Math.round(v))); } catch (e) { /* bo qua */ }
}
function initDetailResizer() {
  const bar = document.getElementById("detailResizer");
  if (!bar) return;
  const split = bar.parentElement;
  let saved = null;
  try { saved = localStorage.getItem(DETAIL_SPLIT_KEY); } catch (e) { /* bo qua */ }
  if (saved) setDetailSplit(saved, false);
  const current = () => parseFloat(split.style.getPropertyValue("--detail-left")) || 40;
  bar.addEventListener("pointerdown", e => {
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    bar.classList.add("dragging");
  });
  bar.addEventListener("pointermove", e => {
    if (!bar.hasPointerCapture(e.pointerId)) return;
    const r = split.getBoundingClientRect();
    setDetailSplit(((e.clientX - r.left) / r.width) * 100, false);
  });
  const end = e => {
    if (!bar.hasPointerCapture(e.pointerId)) return;
    bar.releasePointerCapture(e.pointerId);
    bar.classList.remove("dragging");
    setDetailSplit(current());
  };
  bar.addEventListener("pointerup", end);
  bar.addEventListener("pointercancel", end);
  bar.addEventListener("keydown", e => {
    const step = e.key === "ArrowLeft" ? -5 : e.key === "ArrowRight" ? 5 : 0;
    if (!step) return;
    e.preventDefault();
    setDetailSplit(current() + step);
  });
}
document.addEventListener("DOMContentLoaded", initDetailResizer);

function toggleLogsExpanded(force) {
  const split = document.querySelector("#detailModal .detail-split");
  const on = split.classList.toggle("logs-expanded", force);
  const btn = document.getElementById("btnExpandLogs");
  btn.textContent = on ? "⤡ Thu nhỏ" : "⤢ Phóng to nhật ký";
  btn.setAttribute("aria-pressed", String(on));
}

function showLogs(logs) {
  toggleLogsExpanded(false); // moi lan mo bai / su co: ve bo cuc 2 cot
  const list = Array.isArray(logs) ? logs : [];
  const t0 = Date.parse(list[0]?.timestamp);
  // Danh so + khoang cach voi dong truoc tinh 1 lan tren toan bo nhat ky (loc / sang trang van dung)
  logView = {
    logs: list.map((l, i) => {
      const t = Date.parse(l.timestamp);
      const prev = i ? Date.parse(list[i - 1].timestamp) : t;
      return { ...l, n: i + 1, sinceStart: Number.isFinite(t - t0) ? t - t0 : null, gap: Number.isFinite(t - prev) ? t - prev : null };
    }),
    group: "all",
    page: 1
  };
  renderLogPage(1);
}

function setLogGroup(group) {
  logView.group = LOG_GROUPS[group] ? group : "all";
  renderLogPage(1);
}

function renderLogPage(page) {
  const box = document.getElementById("modalLogsList");
  const pager = document.getElementById("modalLogsPager");
  const size = PAGING.actionLogs;
  const filtered = logView.logs.filter(LOG_GROUPS[logView.group].match);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  logView.page = Math.min(Math.max(1, page), pages);
  const rows = filtered.slice((logView.page - 1) * size, logView.page * size);

  const counts = Object.fromEntries(Object.entries(LOG_GROUPS).map(([k, g]) => [k, logView.logs.filter(g.match).length]));
  pager.innerHTML = logView.logs.length ? `
    <div class="log-toolbar">
      ${Object.entries(LOG_GROUPS).map(([k, g]) => `<button type="button" class="btn btn-sm ${k === logView.group ? "btn-primary" : "btn-outline"}" onclick="setLogGroup('${k}')">${g.label} (${counts[k]})</button>`).join("")}
    </div>
    ${pagerHtml({ page: logView.page, size, total: filtered.length }, "renderLogPage")}` : "";

  box.innerHTML = rows.length
    ? rows.map(log => `
      <div class="log-row ${logRowClass(log)}">
        <span class="log-meta">#${log.n} · [${escapeHtml(log.time || "--")}] · ${log.sinceStart === null ? "--" : formatClock(log.sinceStart)} · +${log.gap === null ? "--" : formatDuration(log.gap)}</span>
        <strong>${escapeHtml(log.type)}:</strong>
        <span>${escapeHtml(log.detail)}</span>
      </div>`).join("")
    : `<p style="color: var(--text-muted);">${logView.logs.length ? "Không có dòng nào thuộc nhóm này." : "Không có nhật ký thao tác."}</p>`;
}

// 594600 -> "9:55" (phut:giay tinh tu luc bat dau)
function formatClock(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ---- Tong hop thoi gian (log-summary.js): tung phan, tung cau, canh bao
function renderTimeSummary(item) {
  const s = summarizeAttempt(item.action_logs, item.answers);
  if (s.start === null) return '<p style="color: var(--text-muted);">Không có nhật ký để tính thời gian.</p>';
  const note = s.precise
    ? '<p class="field-hint">Tính chính xác từ log chuyển câu: thời gian xem = tổng thời gian câu đó đang mở trên màn hình.</p>'
    : '<p class="field-hint">⚠️ Bài làm trước khi có log chuyển câu: chỉ <strong>ước lượng</strong> từ khoảng cách giữa các lần trả lời (không biết học sinh đang xem câu nào).</p>';

  let awayHtml = "";
  if (s.awayPeriods.length) {
    const pct = s.totalMs > 0 ? Math.round((s.awayTotalMs / s.totalMs) * 100) : 0;
    const pctText = s.totalMs > 0 ? ` (${pct}% giờ làm)` : "";
    const head = s.awayEstimated
      ? `Rời bài ${s.awayPeriods.length} lần, tổng tối đa ${formatDuration(s.awayTotalMs)}${pctText} (bài cũ: chỉ có mốc bắt đầu, tính đến thao tác kế tiếp)`
      : `Rời bài ${s.awayPeriods.length} lần, tổng ${formatDuration(s.awayTotalMs)}${pctText}`;
    const lines = s.awayPeriods.map((p, idx) => {
      const parts = [];
      if (p.question) parts.push(`câu ${p.question}`);
      parts.push(`${formatClock(p.from - s.start)} → ${formatClock(p.to - s.start)}`);
      parts.push(`${p.estimated ? "tối đa " : ""}${formatDuration(p.ms)}`);
      if (p.unreturned) parts.push("chưa quay lại đến lúc kết thúc");
      else if (p.firstAnswerAfterMs !== null) parts.push(`trả lời câu ${p.firstAnswerQuestion} sau khi quay lại ${formatDuration(p.firstAnswerAfterMs)}`);
      return `<div class="away-detail">Lần ${idx + 1}: ${escapeHtml(parts.join(" · "))}</div>`;
    }).join("");
    awayHtml = `<div>⚠️ ${escapeHtml(head)}${lines}</div>`;
  }

  const warnings = [];
  s.fastStreaks.forEach(f => warnings.push(`${f.count} câu liên tiếp (câu ${f.from} → ${f.to}) trả lời dưới 5 giây/câu (trung bình ${formatDuration(f.avgMs)}), không đổi đáp án.`));
  s.idleGaps.forEach(g => warnings.push(`${formatDuration(g.ms)} không có thao tác nào (từ ${formatClock(g.from - s.start)} đến ${formatClock(g.to - s.start)}${g.beforeType === "NOP_BAI" ? ", ngay trước khi nộp – có thể đang làm tự luận trên giấy" : ""}).`));
  const flagged = s.questions.filter(q => q.flagged).map(q => q.num);
  if (flagged.length) warnings.push(`Còn đánh dấu 🚩 lúc nộp: câu ${flagged.join(", ")}.`);
  const warningHtml = [awayHtml, ...warnings.map(w => `<div>⚠️ ${escapeHtml(w)}</div>`)].filter(Boolean).join("");

  const partRows = s.parts.map(p => {
    const first = s.questions.find(q => q.part === p.part);
    const t = first && first.type ? getType({ type: first.type }) : null;
    const kind = t ? t.label : "";
    const manual = !!(t && t.manual);
    const time = manual && !s.precise ? `${formatDuration(s.afterLastAnswerMs)} <small>(sau câu trả lời cuối đến lúc nộp)</small>` : formatDuration(p.ms);
    return `<tr><td>${escapeHtml(partLabel(p.part))}</td><td>${escapeHtml(kind)}</td><td>${p.count}</td><td>${time}</td><td>${manual ? "--" : formatDuration(p.answered ? p.ms / p.answered : null)}</td></tr>`;
  }).join("");

  const qRows = s.questions.map(q => {
    const fast = q.firstAnswerAfterMs !== null && q.firstAnswerAfterMs < 5000 && !q.changes;
    return `<tr class="${fast ? "row-fast" : ""}">
      <td>Câu ${q.num}</td>
      <td>${escapeHtml(partLabel(q.part))} · ${q.partNum}</td>
      <td>${s.precise ? q.visits : "--"}</td>
      <td>${s.precise ? formatDuration(q.viewMs) : "--"}</td>
      <td>${formatDuration(q.firstAnswerAfterMs)}</td>
      <td>${q.answerEvents}${q.changes ? ` <small>(đổi ${q.changes})</small>` : ""}</td>
      <td>${q.flagged ? "🚩" : ""}</td>
    </tr>`;
  }).join("");

  const dev = deviceSummary(item.action_logs);
  const deviceLine = `<div class="device-line">📱 <strong>Thiết bị:</strong> ${dev.device
    ? escapeHtml(dev.device)
    : `${escapeHtml(dev.envLabel)} <small>(bài làm trước khi có log đời máy)</small>`}</div>`;

  return `${deviceLine}${note}
    <div class="time-totals">
      <span>Tổng thời gian: <strong>${formatDuration(s.totalMs)}</strong></span>
      <span>Đến lần trả lời đầu: <strong>${formatDuration(s.firstAnswerAt === null ? null : s.firstAnswerAt - s.start)}</strong></span>
      <span>Trả lời cuối → nộp: <strong>${formatDuration(s.afterLastAnswerMs)}</strong></span>
    </div>
    ${warningHtml ? `<div class="alert-box alert-danger time-warnings">${warningHtml}</div>` : ""}
    <div class="table-responsive"><table class="wrap-table time-table">
      <thead><tr><th>Phần</th><th>Dạng</th><th>Số câu</th><th>Thời gian</th><th>TB / câu</th></tr></thead>
      <tbody>${partRows}</tbody>
    </table></div>
    <details class="time-details">
      <summary>Chi tiết từng câu</summary>
      <div class="table-responsive scroll-box" style="max-height: 280px;"><table class="wrap-table time-table">
        <thead><tr><th>Câu</th><th>Phần · câu</th><th>Lần mở</th><th>Thời gian xem</th><th>Từ lúc mở → chọn</th><th>Lần trả lời</th><th>Cờ</th></tr></thead>
        <tbody>${qRows}</tbody>
      </table></div>
    </details>`;
}

const EVENT_LABELS = {
  THOAT_KHAN_CAP: ["Thoát khẩn cấp", "badge-red"],
  THOAT_UNG_DUNG: ["Thoát ứng dụng", "badge-muted"],
  SAI_MAT_KHAU: ["Sai mật khẩu đề", "badge-amber"],
  CHO_LAM_LAI: ["Cho làm lại", "badge-blue"],
  MO_KHOA: ["Mở khoá bài thi", "badge-amber"]
};

// =================================================== BO LOC KET QUA / SU CO (mac dinh: RESULT_FILTER_DEFAULT_DAYS ngay gan nhat)
function localDateValue(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// fromOffset / toOffset: so ngay so voi hom nay (0 = hom nay, -1 = hom qua); null = bo trong (khong gioi han)
function setFilterRange(fromOffset, toOffset, reload = true) {
  document.getElementById("filterFrom").value = fromOffset === null ? "" : localDateValue(fromOffset);
  document.getElementById("filterTo").value = toOffset === null ? "" : localDateValue(toOffset);
  if (reload) applyResultFilters();
}

// Menu ⋮ cua de -> trang Ket qua chi loc theo ma de nay, moi ngay (luot lam bai cu van hien)
function viewExamAttempts(examId) {
  document.getElementById("filterFrom").dataset.init = "1"; // khong ap bo loc mac dinh 3 ngay
  setFilterRange(null, null, false);
  document.getElementById("filterStudent").value = "";
  document.getElementById("filterExam").value = String(examId);
  showPage("pageResults");
}

function onResultFilterInput() {
  clearTimeout(resultFilterTimer);
  resultFilterTimer = setTimeout(applyResultFilters, 350);
}

function applyResultFilters() {
  loadResults(1);
}

// Dieu kien loc dang PostgREST cho 1 cot thoi gian; ngay theo gio may admin.
// "Tu ngay" tinh tu 00:00, "Den ngay" tinh het ngay do (< 00:00 ngay hom sau). Bo trong = khong gioi han.
function resultFilterQuery(timeColumn) {
  const parts = [];
  const from = document.getElementById("filterFrom").value;
  const to = document.getElementById("filterTo").value;
  if (from) parts.push(`${timeColumn}=gte.${pgValue(new Date(`${from}T00:00:00`).toISOString())}`);
  if (to) {
    const end = new Date(`${to}T00:00:00`);
    end.setDate(end.getDate() + 1);
    parts.push(`${timeColumn}=lt.${pgValue(end.toISOString())}`);
  }
  const student = document.getElementById("filterStudent").value.trim().replace(/[*%,()"]/g, " ");
  if (student) parts.push(`student_name=ilike.${pgValue(`*${student}*`)}`);
  const exam = document.getElementById("filterExam").value.trim();
  if (/^\d+$/.test(exam)) parts.push(`exam_id=eq.${exam}`);
  return parts.length ? "&" + parts.join("&") : "";
}

async function loadEvents(page = eventPage) {
  eventPage = page;
  const tbody = document.getElementById("eventsTableBody");
  const pager = document.getElementById("eventsPager");
  try {
    const { rows, total } = await supabasePage(`exam_events?select=*&order=id.desc${resultFilterQuery("created_at")}&limit=${EVENT_PAGE}&offset=${(page - 1) * EVENT_PAGE}`);
    allEvents = rows;
    pager.innerHTML = pagerHtml({ page, size: EVENT_PAGE, total }, "loadEvents");
    tbody.innerHTML = allEvents.length
      ? allEvents.map((ev, i) => `
        <tr>
          <td>${ev.created_at ? new Date(ev.created_at).toLocaleString("vi-VN") : "--"}</td>
          <td><strong>${escapeHtml(ev.student_name)}</strong></td>
          <td>${escapeHtml(ev.exam_title || (ev.exam_id ? `#${ev.exam_id}` : "--"))}</td>
          <td><span class="badge ${(EVENT_LABELS[ev.type] || EVENT_LABELS.THOAT_UNG_DUNG)[1]}">${(EVENT_LABELS[ev.type] || [ev.type])[0]}</span></td>
          <td style="max-width: 360px;">${escapeHtml(ev.detail)}</td>
          <td>${(ev.action_logs || []).length ? `<button class="btn btn-outline btn-sm" onclick="viewEventLogs(${i})">Xem</button>` : "--"}</td>
        </tr>`).join("")
      : '<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">Không có sự cố nào theo bộ lọc.</td></tr>';
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--danger);">Không tải được sự cố. Hãy chạy npm run db:migrate để tạo bảng exam_events.</td></tr>';
  }
}

function viewEventLogs(i) {
  const ev = allEvents[i];
  if (!ev) return;
  detailIndex = null;
  document.getElementById("modalTitle").textContent = `${ev.student_name} — sự cố lúc ${new Date(ev.created_at).toLocaleString("vi-VN")}`;
  document.getElementById("modalAnswersList").innerHTML = `<p>${escapeHtml(ev.detail)}</p>`;
  document.getElementById("gradeBar").style.display = "none";
  // Su co (thoat khan cap...) khong co bai lam -> khong tinh thoi gian tung cau
  document.getElementById("modalTimeSection").style.display = "none";
  document.getElementById("modalLogsHeading").textContent = "2. Nhật ký thao tác (Action Logs)";
  showLogs(ev.action_logs);
  openModal("detailModal");
}

async function loadResults(page = resultPage) {
  resultPage = page;
  const filterFrom = document.getElementById("filterFrom");
  if (!filterFrom.dataset.init) {
    filterFrom.dataset.init = "1";
    setFilterRange(1 - RESULT_FILTER_DEFAULT_DAYS, 0, false); // mac dinh: N ngay gan nhat (tinh ca hom nay)
  }
  loadEvents(1);
  const tbody = document.getElementById("resultsTableBody");
  const pager = document.getElementById("resultsPager");
  try {
    const { rows, total } = await supabasePage(`exam_results?select=*&order=id.desc${resultFilterQuery("submitted_at")}&limit=${RESULT_PAGE}&offset=${(page - 1) * RESULT_PAGE}`);
    allResultsData = rows;
    pager.innerHTML = pagerHtml({ page, size: RESULT_PAGE, total }, "loadResults");
    // Ten de cho cac bai tren trang nay
    const ids = [...new Set(rows.map(r => r.exam_id).filter(id => id != null))];
    const titles = ids.length ? Object.fromEntries((await supabaseRequest(`exams?select=id,title&id=in.(${ids.join(",")})`) || []).map(e => [e.id, e.title])) : {};
    tbody.innerHTML = allResultsData.length
      ? allResultsData.map((res, i) => {
        const pending = (res.answers || []).filter(e => e.pending).length;
        const dev = deviceSummary(res.action_logs);
        // Dong nho duoi ten: ban app / web + doi may (lay tu log THIET_BI, bo phan "· Ban ..." vi da co nhan)
        const devText = dev.device ? dev.device.split(" · Bản")[0] : "";
        return `
        <tr>
          <td>#${res.id}</td>
          <td><strong>${escapeHtml(res.student_name)}</strong>
            ${dev.env ? `<div class="device-cell"><span class="badge ${dev.env === "app" ? "badge-blue" : "badge-muted"}">${dev.env === "app" ? "App" : dev.env === "seb" ? "SEB" : "Web"}</span>${devText ? ` ${escapeHtml(devText)}` : ""}</div>` : ""}</td>
          <td>${escapeHtml(titles[res.exam_id] || (res.exam_id ? `Đề #${res.exam_id} (đã xoá)` : "--"))}</td>
          <td><span class="badge badge-blue">${fmtNum(Number(res.score))} / 10</span></td>
          <td>${pending ? `<span class="badge badge-amber">Chờ chấm ${pending} câu</span>` : '<span class="badge badge-green">Đã chấm</span>'}${logFlags(res.action_logs)}</td>
          <td>${res.duration_minutes || "--"} phút</td>
          <td>${res.submitted_at ? new Date(res.submitted_at).toLocaleString("vi-VN") : "--"}</td>
          <td><button class="btn btn-outline btn-sm" onclick="viewResultDetail(${i})">${pending ? "Chấm bài" : "Xem"}</button></td>
        </tr>`;
      }).join("")
      : `<tr><td colspan="8" style="text-align: center; color: var(--text-muted);">Không có bài nộp nào theo bộ lọc (mặc định: ${RESULT_FILTER_DEFAULT_DAYS} ngày gần nhất).</td></tr>`;
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--danger);">Lỗi tải kết quả thi.</td></tr>';
  }
}

async function viewResultDetail(index) {
  const item = allResultsData[index];
  if (!item) return;
  detailIndex = index;
  detailExam = null;
  document.getElementById("modalTitle").textContent = `${item.student_name} — ${fmtNum(Number(item.score))}/10`;
  renderResultAnswers();
  openModal("detailModal");

  loadEssayPhotos(item);
  document.getElementById("modalTimeSection").style.display = "";
  document.getElementById("modalTimeSummary").innerHTML = renderTimeSummary(item);
  document.getElementById("modalLogsHeading").textContent = "3. Nhật ký thao tác (Action Logs)";
  showLogs(item.action_logs);

  // Tai de de hien noi dung + loi giai cau tu luan cho giao vien
  if ((item.answers || []).some(e => QUESTION_TYPES[e.type]?.manual) && item.exam_id) {
    try {
      detailExam = await ExamService.getExamDetail(item.exam_id);
      if (detailIndex === index) renderResultAnswers();
    } catch (e) { /* van cham duoc, chi thieu noi dung cau */ }
  }
}

// Anh bai tu luan cua bai dang xem (link xem co han 1 gio, bam de mo anh lon o tab moi)
async function loadEssayPhotos(item) {
  const box = document.getElementById("modalEssayPhotos");
  const hasEssay = (item.answers || []).some(e => e && e.type === "essay_manual");
  box.style.display = hasEssay ? "" : "none";
  if (!hasEssay) return;
  box.innerHTML = '<p class="field-hint">Đang tải ảnh tự luận...</p>';
  let d;
  try {
    d = await StudentApi.adminEssayPhotos(item.id);
  } catch (err) {
    if (allResultsData[detailIndex]?.id !== item.id) return; // da chuyen sang bai khac
    box.innerHTML = `<p class="field-hint">Không tải được ảnh tự luận: ${escapeHtml(err.message)}</p>`;
    return;
  }
  if (allResultsData[detailIndex]?.id !== item.id) return; // da chuyen sang bai khac
  const photos = d.photos || [];
  const state = d.completed_at
    ? `<span class="badge badge-green">Đã hoàn thành tự luận lúc ${new Date(d.completed_at).toLocaleString("vi-VN")}</span>`
    : d.can_upload
      ? `<span class="badge badge-amber">Học sinh đang nộp ảnh · hạn ${new Date(d.deadline).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</span>`
      : `<span class="badge badge-red">Không bấm Hoàn thành tự luận (hết hạn)</span>`;
  const empty = d.completed_at
    ? "Ảnh đã quá hạn lưu (chỉ giữ ảnh 5 ngày gần nhất có ảnh) nên đã tự xoá."
    : "Chưa có ảnh nào.";
  box.innerHTML = `
    <div><strong>📷 Ảnh bài tự luận (${photos.length}/${d.max_photos})</strong> ${state}</div>
    ${photos.length
      ? `<div class="admin-essay-grid">${photos.map((p, i) => p.url
        ? `<a href="${escapeHtml(p.url)}" target="_blank" rel="noopener" title="Mở ảnh ${i + 1} cỡ lớn"><img src="${escapeHtml(p.url)}" alt="Ảnh tự luận ${i + 1}" loading="lazy"></a>`
        : `<span class="field-hint">Ảnh ${i + 1}: không mở được</span>`).join("")}</div>`
      : `<p class="field-hint" style="margin-top: 4px;">${empty}</p>`}`;
}

function renderResultAnswers() {
  const item = allResultsData[detailIndex];
  const entries = Array.isArray(item.answers) ? item.answers : [];
  const qs = detailExam?.questions || entries.map(e => ({ part: e.part ?? 0, type: e.type }));
  let manualCount = 0;

  document.getElementById("modalAnswersList").innerHTML = entries.length ? entries.map((e, i) => {
    const r = formatResultEntry(e);
    const label = questionLabel(qs, i).text;
    if (r.manual) {
      manualCount++;
      const q = detailExam?.questions?.[i];
      return `<div class="result-row result-manual">
        <div style="flex: 1;">
          <strong>${label}</strong> <small>(${escapeHtml(r.label)})</small>
          ${q ? `<div class="pv-question" style="margin-top: 4px;">${renderMath(q.question)}</div>` : ""}
          <div class="pv-row" data-final-answer="${i}"><strong>${r.text}</strong></div>
          ${q?.solution ? `<div class="pv-row pv-correct">Lời giải: ${renderMath(q.solution)}</div>` : ""}
        </div>
        <label class="grade-input">
          <input type="number" class="form-control" data-entry="${i}" min="0" max="${r.max}" step="0.05" value="${r.pending ? "" : r.points ?? ""}" placeholder="?">
          / ${fmtNum(r.max)}đ
        </label>
      </div>`;
    }
    const color = r.points >= r.max ? "var(--success)" : r.points > 0 ? "#b45309" : "var(--danger)";
    return `<div class="result-row">
      <span><strong>${label}</strong> <small>(${escapeHtml(r.label)})</small>: ${r.text}</span>
      <strong style="color: ${color};">${fmtNum(r.points)}/${fmtNum(r.max)}đ</strong>
    </div>`;
  }).join("") : '<p style="color: var(--text-muted);">Không có dữ liệu câu trả lời.</p>';

  document.getElementById("gradeBar").style.display = manualCount ? "flex" : "none";
}

async function saveManualGrades() {
  const item = allResultsData[detailIndex];
  const entries = clone(item.answers);
  for (const input of document.querySelectorAll("#modalAnswersList [data-entry]")) {
    const e = entries[input.dataset.entry];
    if (input.value === "") continue; // chua cham cau nay
    const v = Number(input.value);
    if (!(v >= 0 && v <= e.max)) return alert(`Điểm phải từ 0 đến ${fmtNum(e.max)}.`);
    e.points = v;
    e.pending = false;
  }
  const { score } = summarizeEntries(entries);
  try {
    const updated = await ResultService.updateResult(item.id, { answers: entries, score });
    allResultsData[detailIndex] = { ...item, ...updated };
    document.getElementById("modalTitle").textContent = `${item.student_name} — ${fmtNum(score)}/10`;
    renderResultAnswers();
    showToast("Đã lưu điểm tự luận.");
    loadResults();
  } catch (err) {
    alert("Không lưu được điểm: " + err.message);
  }
}
