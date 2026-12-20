// =====================================================================
// Tu luan: canh bao chua thoi gian chup anh (luc thi) + nop anh bai lam (sau khi nop, ngoai bai thi).
//   - Han nop anh = luc bam nop bai + 10 phut (server ghi, xem EssayPhotoService)
//   - Toi da 3 anh / bai, nen anh tren may truoc khi gui; bam "Hoan thanh tu luan" la khoa
//   - Chi dung modal trong trang (luat R2: khong alert / confirm)
// Phu thuoc exam.js: currentStudent, currentExam, deadline, remainingSeconds, essayIndexes, showExamNotice...
// =====================================================================

const ESSAY_REMIND_SECONDS = 10 * 60;   // con 10 phut: nhac lai
const ESSAY_IMAGE_MAX_SIDE = 1600;      // nen anh: canh dai toi da (px)
const ESSAY_IMAGE_QUALITY = 0.8;

let essayReminderShown = false;
let lastEssayResultId = null;           // bai vua nop (nut "Nop anh tu luan" o trang tong ket)
let essayResultTimer = null;
const ESSAY_TAP_GRACE_MS = 600;         // vua hien: bo qua cham (bam dup nut truoc do) de khong tat mat thong bao
let essayNoticeShownAt = 0;
const essayModalState = { resultId: null, title: "", detail: null, timer: null, busy: false };

// "09:25"
function fmtClock(date) {
  return new Date(date).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

// Con bao lau: "12:05" / "1:02:05"
function fmtCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${String(m).padStart(2, "0")}:${sec}`;
}

// Han nop anh tinh tren may (mat mang khong lay duoc tu server): bay gio + ESSAY_PHOTO_MINUTES
function examPhotoDeadline() {
  return new Date(Date.now() + ESSAY_PHOTO_MINUTES * 60000);
}

// ------------------------------------------------------------ Cham cho bat ky de an (dien thoai: nut dong co the nam ngoai man hinh)
function markEssayNoticeShown() {
  essayNoticeShownAt = performance.now();
}

// Cham vao nut / o nhap thi de nut do tu xu ly
function isDismissTap(event) {
  return performance.now() - essayNoticeShownAt >= ESSAY_TAP_GRACE_MS && !event.target.closest("button, a, input, label");
}

function dismissEssayWarning(event) {
  if (isDismissTap(event)) closeModal("essayStartModal");
}

// Trang tong ket: ve trang chu, the de van co nut "Nop anh" khi con han.
// Trong SEB thi giu: nut "Thoat Safe Exam Browser" chi co o trang nay, cham nham la mat
function dismissResultPage(event) {
  if (isDismissTap(event) && !lastSebQuitUrl) backToList();
}

// Khung chup anh: chi vung toi ben ngoai (cham truot trong khung khong mat khung); dang gui anh thi giu
function dismissEssayModal(event) {
  if (event.target !== event.currentTarget || essayModalState.busy || !isDismissTap(event)) return;
  closeEssayModal();
  if (document.getElementById("viewLockScreen").style.display !== "none" && !lastSebQuitUrl) backToList();
}

function showEssayWarning(title, text) {
  markEssayNoticeShown();
  document.getElementById("essayStartTitle").textContent = title;
  document.getElementById("essayStartText").textContent = text;
  document.getElementById("essayStartModal").style.display = "flex";
}

// ------------------------------------------------------------ Trong luc thi
// Vao de co tu luan: dai do nhac suot bai + modal canh bao (lan dau vao, khong hien lai khi khoi phuc ban nhap)
function setupEssayWarnings(resume) {
  const banner = document.getElementById("essayBanner");
  const count = essayIndexes().length;
  banner.classList.remove("urgent");
  essayReminderShown = remainingSeconds <= ESSAY_REMIND_SECONDS;
  if (!count) {
    banner.style.display = "none";
    return;
  }
  banner.textContent = `⚠ Đề có ${count} câu tự luận: làm trên giấy, điền kết quả cuối, nộp bài xong chỉ có ${ESSAY_PHOTO_MINUTES} phút để chụp và nộp ảnh.`;
  banner.style.display = "";
  if (!resume) {
    showEssayWarning("⚠ Đề có tự luận — nhớ chừa thời gian chụp ảnh",
      `Đề này có ${count} câu tự luận. Làm bài trên giấy và điền kết quả cuối vào máy. ` +
      `Sau khi nộp bài, bạn PHẢI chụp ảnh bài làm (tối đa ${ESSAY_MAX_PHOTOS} ảnh) rồi bấm "Hoàn thành tự luận". ` +
      `Bấm nộp bài xong bạn chỉ có ${ESSAY_PHOTO_MINUTES} phút để chụp và nộp ảnh — chuẩn bị sẵn bài làm trên giấy.`);
  }
}

// Goi moi giay (tick): con 10 phut -> nhac 1 lan, dai do nhay
function remindEssayPhotos() {
  if (essayReminderShown || remainingSeconds <= 0 || remainingSeconds > ESSAY_REMIND_SECONDS || !essayIndexes().length) return;
  essayReminderShown = true;
  document.getElementById("essayBanner").classList.add("urgent");
  showEssayWarning("⏰ Còn 10 phút!",
    `Hãy hoàn thành bài trên giấy. Nộp bài xong bạn chỉ có ${ESSAY_PHOTO_MINUTES} phút để chụp và nộp ảnh bài tự luận.`);
}

// ------------------------------------------------------------ Trang tong ket sau khi nop
function stopEssayResultCountdown() {
  if (essayResultTimer) clearInterval(essayResultTimer);
  essayResultTimer = null;
}

// Hop do "CHUA XONG! Chup anh" + dem nguoc han nop anh (lay han tu server, mat mang thi tinh tren may)
async function showEssayResultBox(result) {
  markEssayNoticeShown();
  stopEssayResultCountdown();
  closeModal("essayStartModal"); // het gio tu nop luc modal nhac 10 phut dang mo: khong che trang tong ket
  const box = document.getElementById("essayResultBox");
  const saved = document.getElementById("resultSavedNote");
  lastEssayResultId = result && result.id ? result.id : null;
  const count = essayIndexes().length;
  if (!count || !lastEssayResultId) {
    box.style.display = "none";
    saved.style.display = "";
    return;
  }
  saved.style.display = "none";
  box.style.display = "";
  let status = { deadline: examPhotoDeadline().toISOString(), completed_at: null, photo_count: 0 };
  try {
    status = await StudentApi.essayPhotos(lastEssayResultId, currentStudent);
  } catch (err) {
    console.warn("Khong lay duoc trang thai anh tu luan:", err.message);
  }
  renderEssayResultBox(status);
}

function renderEssayResultBox(status) {
  stopEssayResultCountdown();
  const box = document.getElementById("essayResultBox");
  const title = box.querySelector(".essay-alert-title");
  const text = document.getElementById("essayResultText");
  const countdown = document.getElementById("essayResultCountdown");
  const button = document.getElementById("btnEssayAfterSubmit");
  if (status.completed_at) {
    box.classList.add("done");
    title.textContent = "✅ Đã hoàn thành tự luận";
    text.textContent = `Đã nộp ${status.photo_count} ảnh bài làm. Giáo viên sẽ chấm phần tự luận.`;
    countdown.textContent = "";
    button.style.display = "none";
    return;
  }
  box.classList.remove("done");
  title.textContent = "⚠ CHƯA XONG! Chụp ảnh bài tự luận";
  text.textContent = `Bấm nút bên dưới, chụp bài làm trên giấy (tối đa ${ESSAY_MAX_PHOTOS} ảnh) rồi bấm "Hoàn thành tự luận". Đã chụp: ${status.photo_count || 0} ảnh.`;
  button.style.display = "";
  const end = new Date(status.deadline).getTime();
  const update = () => {
    const left = end - Date.now();
    countdown.classList.toggle("expired", left <= 0);
    countdown.textContent = left > 0 ? `Còn ${fmtCountdown(left)} để nộp ảnh (hạn ${fmtClock(end)})` : "Đã hết hạn nộp ảnh.";
    button.disabled = left <= 0;
    if (left <= 0) stopEssayResultCountdown();
  };
  update();
  essayResultTimer = setInterval(update, 1000);
}

// ------------------------------------------------------------ Modal nop anh
async function openEssayModal(resultId, title = "") {
  if (!resultId) return;
  Object.assign(essayModalState, { resultId, title: title || (currentExam && currentExam.title) || "", detail: null, busy: false });
  document.getElementById("essayModalExam").textContent = essayModalState.title;
  document.getElementById("essayPhotoGrid").innerHTML = '<p class="field-hint">Đang tải...</p>';
  document.getElementById("essayModalState").style.display = "none";
  document.getElementById("essayModalCountdown").textContent = "";
  // Chua tai xong trang thai: khoa chon anh / hoan thanh (chon som se bi bo qua)
  document.getElementById("btnEssayPick").classList.add("disabled");
  document.getElementById("essayFileInput").disabled = true;
  document.getElementById("btnEssayComplete").disabled = true;
  setEssayError("");
  markEssayNoticeShown();
  document.getElementById("essayModal").style.display = "flex";
  try {
    essayModalState.detail = await StudentApi.essayPhotos(resultId, currentStudent);
  } catch (err) {
    document.getElementById("essayPhotoGrid").innerHTML = "";
    setEssayError("Không tải được: " + err.message);
    return;
  }
  renderEssayModal();
}

function closeEssayModal() {
  if (essayModalState.timer) clearInterval(essayModalState.timer);
  essayModalState.timer = null;
  document.getElementById("essayModal").style.display = "none";
  // Cap nhat noi mo modal: trang tong ket / the de / lich su
  const detail = essayModalState.detail;
  if (detail && document.getElementById("viewLockScreen").style.display !== "none" && Number(lastEssayResultId) === Number(essayModalState.resultId)) {
    renderEssayResultBox(detail);
  }
  if (document.getElementById("viewExamList").style.display !== "none") {
    if (typeof loadExamPage === "function") loadExamPage(examQuery.page);
    if (historyExam && document.getElementById("historyModal").style.display !== "none") loadHistoryPage(historyPage);
  }
}

function setEssayError(message) {
  const box = document.getElementById("essayModalError");
  box.textContent = message;
  box.style.display = message ? "" : "none";
}

function renderEssayModal() {
  const d = essayModalState.detail;
  if (!d) return;
  const open = !d.completed_at && new Date(d.deadline).getTime() > Date.now();
  const photos = d.photos || [];
  const grid = document.getElementById("essayPhotoGrid");
  const slots = [];
  photos.forEach((p, i) => slots.push(`
    <div class="essay-photo">
      ${p.url ? `<img src="${escapeHtml(p.url)}" alt="Ảnh ${i + 1}">` : `<div class="essay-photo-empty">Ảnh ${i + 1}</div>`}
      ${open ? `<button type="button" class="essay-photo-del" onclick="deleteEssayPhoto(${Number(p.id)})" aria-label="Xoá ảnh ${i + 1}">Xoá</button>` : ""}
    </div>`));
  for (let i = photos.length; i < (d.max_photos || ESSAY_MAX_PHOTOS); i++) slots.push(`<div class="essay-photo essay-photo-empty">Ảnh ${i + 1}<br>(chưa có)</div>`);
  grid.innerHTML = slots.join("");

  const state = document.getElementById("essayModalState");
  const actions = document.getElementById("essayModalActions");
  document.getElementById("essayPhotoCount").textContent = photos.length;
  if (d.completed_at) {
    state.className = "alert-box alert-success";
    state.textContent = `✅ Đã hoàn thành tự luận lúc ${new Date(d.completed_at).toLocaleString("vi-VN")}.`;
    state.style.display = "";
    actions.style.display = "none";
  } else if (!open) {
    state.className = "alert-box alert-danger";
    state.textContent = `Đã hết hạn nộp ảnh (${ESSAY_PHOTO_MINUTES} phút sau khi nộp bài).`;
    state.style.display = "";
    actions.style.display = "none";
  } else {
    state.style.display = "none";
    actions.style.display = "";
  }
  const full = photos.length >= (d.max_photos || ESSAY_MAX_PHOTOS);
  document.getElementById("btnEssayPick").classList.toggle("disabled", full || essayModalState.busy);
  document.getElementById("essayFileInput").disabled = full || essayModalState.busy;
  document.getElementById("btnEssayComplete").disabled = !photos.length || essayModalState.busy;

  // Dem nguoc han nop
  if (essayModalState.timer) clearInterval(essayModalState.timer);
  const countdown = document.getElementById("essayModalCountdown");
  const end = new Date(d.deadline).getTime();
  const update = () => {
    const left = end - Date.now();
    countdown.classList.toggle("expired", left <= 0);
    countdown.textContent = d.completed_at ? "" : left > 0 ? `Còn ${fmtCountdown(left)} để nộp ảnh (hạn ${fmtClock(end)})` : "Đã hết hạn nộp ảnh.";
    if (left <= 0 && !d.completed_at && open) renderEssayModal(); // vua het han: khoa nut
  };
  update();
  essayModalState.timer = d.completed_at || !open ? null : setInterval(update, 1000);
}

function setEssayBusy(busy, label = "") {
  essayModalState.busy = busy;
  document.getElementById("essayPickText").textContent = busy ? label : "📷 Chụp / chọn ảnh";
  renderEssayModal();
}

// Nen anh tren may: canh dai toi da 1600px, JPEG 80% (anh dien thoai 4-8 MB -> ~300-600 KB)
function compressEssayImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, ESSAY_IMAGE_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", ESSAY_IMAGE_QUALITY));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Không đọc được ảnh này. Hãy chụp lại hoặc chọn ảnh JPG/PNG."));
    };
    img.src = url;
  });
}

async function onEssayFilesPicked(input) {
  const d = essayModalState.detail;
  const files = [...(input.files || [])];
  input.value = ""; // chon lai cung file van nhan
  if (!d || !files.length || essayModalState.busy) return;
  setEssayError("");
  const room = (d.max_photos || ESSAY_MAX_PHOTOS) - (d.photos || []).length;
  if (files.length > room) setEssayError(`Chỉ nộp thêm được ${room} ảnh. Đã lấy ${room} ảnh đầu.`);
  const list = files.slice(0, Math.max(0, room));
  for (let i = 0; i < list.length; i++) {
    setEssayBusy(true, `Đang gửi ảnh ${i + 1}/${list.length}...`);
    try {
      const image = await compressEssayImage(list[i]);
      essayModalState.detail = await StudentApi.uploadEssayPhoto(essayModalState.resultId, currentStudent, image);
    } catch (err) {
      setEssayError(err.status ? err.message : "Không gửi được ảnh (mất mạng?). Hãy thử lại.");
      break;
    }
  }
  setEssayBusy(false);
}

async function deleteEssayPhoto(photoId) {
  if (essayModalState.busy) return;
  setEssayError("");
  setEssayBusy(true, "Đang xoá ảnh...");
  try {
    essayModalState.detail = await StudentApi.deleteEssayPhoto(essayModalState.resultId, currentStudent, photoId);
  } catch (err) {
    setEssayError(err.message);
  }
  setEssayBusy(false);
}

async function completeEssay() {
  if (essayModalState.busy) return;
  setEssayError("");
  setEssayBusy(true, "Đang lưu...");
  try {
    essayModalState.detail = await StudentApi.completeEssay(essayModalState.resultId, currentStudent);
  } catch (err) {
    setEssayError(err.message);
  }
  setEssayBusy(false);
}

// ------------------------------------------------------------ The de + lich su: trang thai anh tu luan
// ids: ma cac bai co tu luan cho cham. Tra { [id]: status } (loi -> {} va khong hien gi)
async function fetchEssayStatuses(ids) {
  if (!ids.length) return {};
  try {
    return await StudentApi.essayStatus(currentStudent, ids);
  } catch (err) {
    console.warn("Khong lay duoc trang thai anh tu luan:", err.message);
    return {};
  }
}

// Nhan + nut cho 1 bai: chua nop (do) / da hoan thanh (xanh) / het han (xam)
function essayBadgeHtml(st) {
  if (!st) return "";
  if (st.completed_at) return `<span class="badge badge-green">Đã nộp ảnh tự luận</span>`;
  if (!st.can_upload) return `<span class="badge badge-muted">Hết hạn nộp ảnh tự luận</span>`;
  return `<span class="badge badge-red">Chưa nộp ảnh tự luận · hạn ${fmtClock(st.deadline)}</span>`;
}

function essayButtonHtml(st, resultId, title) {
  if (!st || st.completed_at || !st.can_upload) return "";
  return `<button class="btn btn-danger" data-essay-open="${Number(resultId)}" onclick="openEssayModal(${Number(resultId)}, ${escapeHtml(JSON.stringify(title || ""))})">📷 Nộp ảnh</button>`;
}

// Sau khi ve danh sach de: dien nhan / nut nop anh vao the de co bai tu luan
async function decorateEssayCards(exams) {
  const withEssay = exams.filter(e => e.my_result && e.my_result.has_essay);
  const statuses = await fetchEssayStatuses(withEssay.map(e => e.my_result.id));
  for (const e of withEssay) {
    const st = statuses[e.my_result.id];
    const badge = document.querySelector(`[data-essay-badge="${Number(e.my_result.id)}"]`);
    const action = document.querySelector(`[data-essay-action="${Number(e.my_result.id)}"]`);
    if (badge) badge.innerHTML = essayBadgeHtml(st);
    if (action) action.innerHTML = essayButtonHtml(st, e.my_result.id, e.title);
  }
}

// Lich su lam bai: cot "Ảnh tự luận"
async function decorateEssayHistory(items) {
  const ids = items.filter(r => r.has_essay).map(r => r.id);
  const statuses = await fetchEssayStatuses(ids);
  for (const id of ids) {
    const cell = document.querySelector(`[data-essay-history="${Number(id)}"]`);
    const st = statuses[id];
    if (cell) cell.innerHTML = st ? `${essayBadgeHtml(st)} ${essayButtonHtml(st, id, historyExam ? historyExam.title : "")}` : "--";
  }
}
