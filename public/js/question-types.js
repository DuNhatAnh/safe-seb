// =====================================================================
// REGISTRY DANG CAU HOI + CAC PHAN CUA DE (PHAN I, II, III...)
// Nguon duy nhat cho moi logic theo dang cau.
// Admin (import, preview, form, quy tac, dang cau, cham tay) va thi sinh
// (hien thi, doc dap an, cham diem) deu goi qua day.
// 4 dang goc (QUESTION_TYPES): single, true_false, fill, essay_manual.
// "Dang cau" (kind) = 1 dang goc + cai dat san + diem mac dinh moi cau (BUILTIN_KINDS + dang admin them).
// De khong theo mau co dinh: JSON co bao nhieu phan, phan nao dang gi, bao nhieu cau thi de nhu vay.
// Phu thuoc app.js: escapeHtml, renderMath, parseNumber, normalizeText, PREFIXES.
// =====================================================================

const TF_LETTERS = "abcd";
const TF_SCALE = [0, 0.1, 0.25, 0.5, 1]; // Thang THPT 2025: dung 0/1/2/3/4 y
const SHORT_MAX_LEN = 4;
const ESSAY_FINAL_MAX_LEN = 200; // o "ket qua cuoi" cua cau tu luan
const ESSAY_MAX_PHOTOS = 3;      // anh bai tu luan nop sau khi thi (trung MAX_ESSAY_PHOTOS o server)
const ESSAY_PHOTO_MINUTES = 10;  // han nop anh = luc nop bai + so phut nay (trung PHOTO_WINDOW_MINUTES o server)
const NUMBER_HINT = "Ví dụ: 0,75 · -12 · 1/2 · 2 1/3";
const FILL_KEYPADS = { number: "Bàn phím số", sci: "Bàn phím số khoa học (×10ⁿ)", chem: "Bàn phím Hóa học", text: "Bàn phím của máy" };
const SCI_HINT = "Ví dụ: 1,6×10^-19 · 3×10^8 · 0,25 (bấm ×10ⁿ rồi nhập số mũ).";

const str = v => String(v ?? "").trim();

// So khop dap an go tay: neu moi dap an chap nhan deu la so -> so theo gia tri, nguoc lai so chuoi
function matchTypedAnswer(user, accepted) {
  if (!accepted.length) return false;
  if (accepted.every(a => parseNumber(a) !== null)) {
    const u = parseNumber(user);
    return u !== null && accepted.some(a => Math.abs(parseNumber(a) - u) < 1e-9);
  }
  const u = normalizeText(user);
  return u !== "" && accepted.some(a => normalizeText(a) === u);
}

// ---- Dang dien: doc cai dat cua cau, ke ca cau cua de cu chua chuan hoa
// (de cu: "short_number" luu "answer" + 4 ky tu + ban phim so; "essay"/"short" luu "answers",
// phia thi sinh server gui co "numeric" thay cho dap an).
function fillAnswers(q) {
  const raw = Array.isArray(q?.answers) ? q.answers : (q?.answer !== undefined ? [q.answer] : []);
  return raw.map(str).filter(Boolean);
}

function fillMaxLength(q) {
  const n = Number(q?.max_length);
  if (Number.isInteger(n) && n > 0) return n;
  return q?.type === "short_number" ? SHORT_MAX_LEN : 0;
}

// ---- Cong thuc / phuong trinh Hoa hoc (dang dien keypad "chem")
const SUB_DIGITS = "₀₁₂₃₄₅₆₇₈₉";
const SUP_DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

// Chuan hoa de so dap an Hoa: GIU hoa/thuong (CO khac Co), bo dau cach, bo \ce{...}, ^, {}, ↑ ↓;
// chi so / so mu Unicode -> chu so thuong; -> / → / = la 1 mui ten; <=> / ⇌ la 1 mui ten 2 chieu.
function normalizeChem(value) {
  let s = String(value ?? "").normalize("NFC");
  s = s.replace(/\\ce\s*\{([\s\S]*)\}/g, "$1");
  s = s.replace(/[₀-₉]/g, c => String(SUB_DIGITS.indexOf(c)))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, c => String(SUP_DIGITS.indexOf(c)))
    .replace(/⁺/g, "+").replace(/⁻/g, "-");
  s = s.replace(/<-->|<=>|<->|⇌|⇄|⟷/g, "⇌").replace(/-->|->|=>|⟶|→|=/g, "→");
  return s.replace(/[↑↓^{}]/g, "").replace(/\s+/g, "");
}

// Hien thi cong thuc go tay: chu so dung sau ky hieu nguyen to / ngoac dong -> chi so duoi (H2SO4 -> H₂SO₄).
// He so dau chat (2HCl) giu nguyen.
function chemHtml(value) {
  return escapeHtml(String(value ?? "")).replace(/([A-Za-z)\]])(\d+)/g, "$1<sub>$2</sub>");
}

// ---- So khoa hoc (dang dien keypad "sci", vd Vat li): a×10^n
const SUP_SIGNS = { "⁻": "-", "⁺": "+" };

// Doc so co the viet dang khoa hoc: "1,6×10^-19", "1.6e-19", "1,6.10^-19", "1,6*10^-19", "1,6·10^-19", "3×10⁸", "10^-3".
// Khong phai dang khoa hoc -> parseNumber (so thuong, phan so, hon so). Khong doc duoc -> null.
function parseSciNumber(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  // Bo dau cach CHI de khop dang khoa hoc ("1,6 × 10^-19"); so thuong / hon so ("2 1/3") doc bang chuoi goc
  let s = raw.replace(/\s+/g, "");
  // So mu viet bang ky tu nho (10⁻¹⁹) -> 10^-19
  s = s.replace(/10([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (m, e) => "10^" + [...e].map(c => SUP_SIGNS[c] ?? String(SUP_DIGITS.indexOf(c))).join(""));
  const m = /^(?:(-?[\d.,]+)(?:[×xX*·.]))?10\^\{?([-+]?\d+)\}?$/.exec(s) || /^(-?[\d.,]+)[eE]([-+]?\d+)$/.exec(s);
  if (!m) return parseNumber(raw);
  const mantissa = m[1] === undefined ? 1 : parseNumber(m[1]);
  const exponent = Number(m[2]);
  if (mantissa === null || !Number.isInteger(exponent) || Math.abs(exponent) > 300) return null;
  const v = mantissa * Math.pow(10, exponent);
  return Number.isFinite(v) ? v : null;
}

// So 2 so khoa hoc theo sai lech TUONG DOI (so rat nho / rat lon: 1,6e-19 khac 1,7e-19)
function sameSciValue(a, b) {
  if (a === null || b === null) return false;
  if (a === b) return true;
  return Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
}

// Hien thi so khoa hoc go tay: 1,6×10^-19 / 1,6e-19 -> 1,6×10<sup>-19</sup>
function sciHtml(value) {
  return escapeHtml(String(value ?? ""))
    .replace(/(?:[×xX*·.])?10\^\{?([-+]?\d+)\}?/g, (m, e) => (/^[×xX*·.]/.test(m) ? "×" : "") + "10<sup>" + e + "</sup>")
    .replace(/(\d)[eE]([-+]?\d+)/g, "$1×10<sup>$2</sup>");
}

function fillKeypad(q) {
  if (FILL_KEYPADS[q?.keypad]) return q.keypad;
  if (q?.type === "short_number") return "number";
  const answers = fillAnswers(q);
  if (answers.length) {
    if (answers.every(a => parseNumber(a) !== null)) return "number";
    if (answers.every(a => parseSciNumber(a) !== null)) return "sci";
    return "text";
  }
  return q?.numeric ? "number" : "text";
}

// Ban phim so rieng cho o dap an so: du chu so va dau (- , . / dau cach), khong phu thuoc ban phim cua may
// (ban phim so cua nhieu dien thoai thieu dau "-" hoac "/"). exam.js xu ly bam phim (data-key).
const KEYPAD_ROWS = [
  [["7", "7"], ["8", "8"], ["9", "9"], ["back", "Xoá"]],
  [["4", "4"], ["5", "5"], ["6", "6"], ["-", "-"]],
  [["1", "1"], ["2", "2"], ["3", "3"], ["/", "/"]],
  [["0", "0"], [",", ","], [".", "."], ["space", "Dấu cách"]]
];

// Ban phim so khoa hoc: thay "Dau cach" bang ×10ⁿ (chen "×10^", sau do nhap so mu)
const SCI_KEYPAD_ROWS = [
  [["7", "7"], ["8", "8"], ["9", "9"], ["back", "Xoá"]],
  [["4", "4"], ["5", "5"], ["6", "6"], ["-", "-"]],
  [["1", "1"], ["2", "2"], ["3", "3"], ["×10^", "×10ⁿ"]],
  [["0", "0"], [",", ","], [".", "."], ["/", "/"]]
];

function numberKeypadHtml(rows = KEYPAD_ROWS, label = "Bàn phím nhập số") {
  const aria = (k, text) => (k === "back" ? "Xoá 1 ký tự" : k === "space" ? "Dấu cách" : k === "×10^" ? "nhân 10 mũ" : text);
  const key = ([k, text]) => `<button type="button" class="keypad-key${/^\d$/.test(k) ? "" : " keypad-key-sym"}" data-key="${escapeHtml(k)}" aria-label="${aria(k, text)}">${escapeHtml(text)}</button>`;
  return `
    <div class="num-keypad" role="group" aria-label="${label}">
      ${rows.map(row => row.map(key).join("")).join("")}
      <button type="button" class="keypad-key keypad-key-sym keypad-wide" data-key="clear">Xoá hết</button>
    </div>`;
}

// Ban phim Hoa hoc: 2 trang (nguyen to / so & ky hieu), doi trang bang phim "page:..." (exam.js xu ly).
const CHEM_ELEMENTS = ["H", "C", "N", "O", "S", "P", "Cl", "Br", "I", "F", "Si", "Na", "K", "Li", "Mg", "Ca", "Ba", "Al", "Fe", "Cu", "Zn", "Ag", "Pb", "Mn"];
const CHEM_SYMBOLS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "(", ")", "+", "-", "→", "⇌", "↑", "↓", "⁺", "⁻", "²", "³", ",", "."];
const CHEM_KEY_LABELS = { "-": "−" };

function chemKeypadHtml() {
  const key = (k, cls) => `<button type="button" class="keypad-key ${cls}" data-key="${escapeHtml(k)}" aria-label="${escapeHtml(k)}">${escapeHtml(CHEM_KEY_LABELS[k] || k)}</button>`;
  return `
    <div class="chem-keypad" data-page="elements" role="group" aria-label="Bàn phím Hóa học">
      <button type="button" class="keypad-key keypad-key-sym kp-tab active" data-key="page:elements">Nguyên tố</button>
      <button type="button" class="keypad-key keypad-key-sym kp-tab" data-key="page:symbols">Số &amp; ký hiệu</button>
      ${CHEM_ELEMENTS.map(k => key(k, "kp-el")).join("")}
      ${CHEM_SYMBOLS.map(k => key(k, "kp-sym keypad-key-sym")).join("")}
      <button type="button" class="keypad-key keypad-key-sym kp-wide2" data-key="space" aria-label="Dấu cách">Dấu cách</button>
      <button type="button" class="keypad-key keypad-key-sym kp-wide2" data-key="back" aria-label="Xoá 1 ký tự">Xoá</button>
      <button type="button" class="keypad-key keypad-key-sym kp-wide2" data-key="clear">Xoá hết</button>
    </div>`;
}

// O nhap dap an cua dang dien
// O so: inputmode="none" -> dien thoai khong bat ban phim cua may, dung ban phim rieng ben duoi
// (may tinh van go phim binh thuong).
// keypad: "number" | "sci" | "chem" -> inputmode="none" + ban phim rieng; "text" -> ban phim cua may.
// Ban phim Hoa / so khoa hoc: them dong xem truoc (chi so duoi / so mu), exam.js cap nhat khi go (data-live-preview).
function typedInputHtml(raw, { keypad = "text", numeric = false, maxLength = 0, placeholder = "", hint = "", boxes = false }) {
  const pad = numeric ? "number" : keypad;
  const ownKeypad = pad === "number" || pad === "sci" || pad === "chem";
  return `
    ${boxes ? '<div class="answer-boxes-label">Đáp án:</div>' : ""}
    <input type="text" class="form-control answer-input ${boxes ? "answer-boxes" : ""}" data-ans="input"
      ${ownKeypad ? 'inputmode="none"' : ""} ${maxLength ? `maxlength="${maxLength}"` : ""}
      placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(raw ?? "")}" autocomplete="off" autocapitalize="off" spellcheck="false">
    ${pad === "chem" ? `<div class="chem-preview" data-live-preview>${chemHtml(raw ?? "")}</div>` : ""}
    ${pad === "sci" ? `<div class="chem-preview sci-preview" data-live-preview>${sciHtml(raw ?? "")}</div>` : ""}
    <div class="field-error" style="display:none;"></div>
    ${pad === "number" ? numberKeypadHtml() : pad === "sci" ? numberKeypadHtml(SCI_KEYPAD_ROWS, "Bàn phím số khoa học") : pad === "chem" ? chemKeypadHtml() : ""}
    <div class="field-hint">${escapeHtml(hint)}</div>`;
}

const QUESTION_TYPES = {
  // -------------------------------------------------------------- Trac nghiem
  single: {
    label: "Trắc nghiệm",
    description: "Chọn 1 đáp án đúng trong 2–6 phương án.",
    intro: n => `Thí sinh trả lời từ câu 1 đến câu ${n}. Mỗi câu hỏi thí sinh chỉ chọn một phương án.`,
    rule: [
      `"options": 2–${PREFIXES.length} phương án, mỗi phương án {"text", "is_correct"}.`,
      `Đúng 1 phương án có "is_correct": true.`
    ],
    example: {
      type: "single",
      question: "Kết quả của $\\frac{1}{2} + \\frac{1}{4}$ là?",
      options: [
        { text: "$\\frac{3}{4}$", is_correct: true },
        { text: "$\\frac{2}{6}$", is_correct: false },
        { text: "$1$", is_correct: false },
        { text: "$\\frac{1}{8}$", is_correct: false }
      ]
    },

    normalize(q) {
      const errors = [];
      const options = (Array.isArray(q.options) ? q.options : []).map(o => typeof o === "string"
        ? { text: o.trim(), is_correct: false }
        : { text: str(o?.text), is_correct: o?.is_correct === true || o?.correct === true });
      if (options.length < 2 || options.length > PREFIXES.length) errors.push(`cần 2–${PREFIXES.length} phương án`);
      if (options.some(o => !o.text)) errors.push("có phương án bị bỏ trống");
      const correct = options.filter(o => o.is_correct).length;
      if (correct !== 1) errors.push(`cần đúng 1 đáp án đúng (hiện có ${correct})`);
      return { q: { options }, errors };
    },

    renderPreview(q) {
      return q.options.map((o, i) => `
        <div class="pv-row ${o.is_correct ? "pv-correct" : ""}">
          <strong>${PREFIXES[i]}.</strong> ${renderMath(o.text)}
          ${o.is_correct ? '<span class="badge badge-green">Đúng</span>' : ""}
        </div>`).join("");
    },

    renderEditor(q) {
      const opts = q?.options?.length ? q.options : [0, 1, 2, 3].map(i => ({ text: "", is_correct: i === 0 }));
      return `
        <label class="form-label">Phương án (chọn ô tròn ở đáp án đúng)</label>
        <div class="ed-list">${opts.map(o => QUESTION_TYPES.single.editorRow(o)).join("")}</div>
        <button type="button" class="btn btn-outline btn-sm" onclick="qtAddRow(this, 'single')">+ Thêm phương án</button>`;
    },

    editorRow(o = { text: "", is_correct: false }) {
      return `
        <div class="ed-row">
          <input type="radio" name="edCorrect" ${o.is_correct ? "checked" : ""}>
          <input type="text" class="form-control ed-text" value="${escapeHtml(o.text)}" placeholder="Nội dung phương án (có thể dùng $...$)">
          <button type="button" class="btn btn-outline btn-sm btn-danger-outline" onclick="this.parentElement.remove()">✕</button>
        </div>`;
    },

    readEditor(root) {
      return {
        options: [...root.querySelectorAll(".ed-row")].map(r => ({
          text: r.querySelector(".ed-text").value.trim(),
          is_correct: r.querySelector('input[type="radio"]').checked
        }))
      };
    },

    renderExam(q, answer) {
      return q.options.map((o, i) => `
        <div class="option-item ${answer === i ? "selected" : ""}" data-ans="${i}">
          <span class="option-prefix">${PREFIXES[i] || i + 1}</span>
          <span>${renderMath(o.text)}</span>
        </div>`).join("");
    },

    update(q, prev, el) {
      const value = Number(el.dataset.ans);
      // Log ghi ro doi dap an: "chon D (doi tu B)" / "chon B (bam lai)"
      const change = !Number.isInteger(prev) ? "" : prev === value ? " (bấm lại)" : ` (đổi từ ${PREFIXES[prev]})`;
      return { value, log: `chọn ${PREFIXES[value]}${change}` };
    },

    isAnswered: a => Number.isInteger(a),
    grade: (q, a) => (Number.isInteger(a) && q.options[a]?.is_correct ? 1 : 0),
    formatAnswer: a => (Number.isInteger(a) ? `Chọn [${PREFIXES[a]}]` : "Chưa chọn")
  },

  // ------------------------------------------------------ Trac nghiem dung sai
  true_false: {
    label: "Trắc nghiệm đúng sai",
    description: "4 ý a, b, c, d — mỗi ý chọn Đúng hoặc Sai. Chấm theo thang THPT (0,1 / 0,25 / 0,5 / 1).",
    intro: n => `Thí sinh trả lời từ câu 1 đến câu ${n}. Mỗi ý a), b), c), d) ở mỗi câu hỏi, thí sinh chọn đúng hoặc sai.`,
    rule: [
      `"statements": đúng 4 ý, mỗi ý {"text", "is_true"} (is_true là true hoặc false).`,
      `Chấm theo thang THPT: đúng 1 ý = 0,1; 2 ý = 0,25; 3 ý = 0,5; 4 ý = 1 điểm câu.`
    ],
    example: {
      type: "true_false",
      question: "Cho hàm số $f(x) = x^{2} - 4$. Xét tính đúng sai của các mệnh đề:",
      statements: [
        { text: "$f(2) = 0$", is_true: true },
        { text: "$f(x)$ đồng biến trên $\\mathbb{R}$", is_true: false },
        { text: "$f(-x) = f(x)$ với mọi $x$", is_true: true },
        { text: "Giá trị nhỏ nhất của $f(x)$ là $-2$", is_true: false }
      ]
    },

    normalize(q) {
      const errors = [];
      const statements = (Array.isArray(q.statements) ? q.statements : []).map(s => ({ text: str(s?.text), is_true: s?.is_true }));
      if (statements.length !== 4) errors.push(`cần đúng 4 ý (hiện có ${statements.length})`);
      if (statements.some(s => !s.text)) errors.push("có ý bị bỏ trống");
      if (statements.some(s => typeof s.is_true !== "boolean")) errors.push(`mỗi ý cần "is_true": true hoặc false`);
      return { q: { statements }, errors };
    },

    renderPreview: q => q.statements.map((s, i) => `
      <div class="pv-row">
        <strong>${TF_LETTERS[i]})</strong> ${renderMath(s.text)}
        <span class="badge ${s.is_true ? "badge-green" : "badge-red"}">${s.is_true ? "Đúng" : "Sai"}</span>
      </div>`).join(""),

    renderEditor(q) {
      const st = q?.statements?.length === 4 ? q.statements : [0, 1, 2, 3].map(() => ({ text: "", is_true: true }));
      return `
        <label class="form-label">4 ý và đáp án Đúng/Sai</label>
        ${st.map((s, i) => `
          <div class="ed-row">
            <strong>${TF_LETTERS[i]})</strong>
            <input type="text" class="form-control ed-text" value="${escapeHtml(s.text)}" placeholder="Nội dung ý ${TF_LETTERS[i]}">
            <select class="form-control ed-tf" style="width:auto;">
              <option value="1" ${s.is_true ? "selected" : ""}>Đúng</option>
              <option value="0" ${s.is_true ? "" : "selected"}>Sai</option>
            </select>
          </div>`).join("")}`;
    },

    readEditor: root => ({
      statements: [...root.querySelectorAll(".ed-row")].map(r => ({
        text: r.querySelector(".ed-text").value.trim(),
        is_true: r.querySelector(".ed-tf").value === "1"
      }))
    }),

    renderExam(q, answer) {
      const a = Array.isArray(answer) ? answer : [];
      return `<table class="tf-table"><thead><tr><th></th><th>Mệnh đề</th><th>Đúng</th><th>Sai</th></tr></thead><tbody>
        ${q.statements.map((s, i) => `
          <tr>
            <td><strong>${TF_LETTERS[i]})</strong></td>
            <td>${renderMath(s.text)}</td>
            <td><button type="button" class="tf-btn ${a[i] === true ? "selected" : ""}" data-ans="${i}:1">Đ</button></td>
            <td><button type="button" class="tf-btn ${a[i] === false ? "selected" : ""}" data-ans="${i}:0">S</button></td>
          </tr>`).join("")}
      </tbody></table>`;
    },

    update(q, prev, el) {
      const [i, v] = el.dataset.ans.split(":");
      const value = Array.isArray(prev) ? [...prev] : [null, null, null, null];
      const old = value[i];
      value[i] = v === "1";
      const change = typeof old !== "boolean" ? "" : old === value[i] ? " (bấm lại)" : ` (đổi từ ${old ? "Đúng" : "Sai"})`;
      return { value, log: `ý ${TF_LETTERS[i]} chọn ${v === "1" ? "Đúng" : "Sai"}${change}` };
    },

    isAnswered: a => Array.isArray(a) && a.length === 4 && a.every(v => typeof v === "boolean"),
    grade: (q, a) => TF_SCALE[q.statements.filter((s, i) => Array.isArray(a) && a[i] === s.is_true).length],
    formatAnswer: a => (Array.isArray(a)
      ? [...TF_LETTERS].map((l, i) => `${l}: ${a[i] === true ? "Đ" : a[i] === false ? "S" : "–"}`).join(" · ")
      : "Chưa chọn")
  },

  // ------------------------------------------------------------- Dang dien
  // Gop "tra loi ngan" (short_number) va "tu luan ngan" (essay) cu. Cai dat theo tung cau:
  //   max_length: so ky tu toi da (0 = khong gioi han; 4 = kieu phieu THPT, hien o dap an dang phieu)
  //   keypad: "number" (ban phim so rieng) | "text" (ban phim cua may)
  fill: {
    label: "Dạng điền",
    description: "Thí sinh điền đáp án (số hoặc chữ). Cài đặt: số ký tự tối đa (4 = kiểu phiếu THPT), bàn phím số hoặc bàn phím của máy.",
    intro: n => `Thí sinh điền đáp án từ câu 1 đến câu ${n}.`,
    rule: [
      `"answers": mảng các đáp án chấp nhận, ít nhất 1 (vd ["0,5"] hoặc ["Hà Nội", "Ha Noi"]).`,
      `Mọi đáp án đều là số: chấm theo giá trị (3/4 = 0,75 = 0.75). Ngược lại: so chữ, không phân biệt hoa/thường, bỏ khoảng trắng thừa (có dấu và không dấu là khác nhau).`,
      `"max_length" (tuỳ chọn): số ký tự tối đa, tính cả dấu "-" và dấu phẩy. Câu trả lời ngắn kiểu phiếu THPT: 4.`,
      `"keypad" (tuỳ chọn): "number" = bàn phím số (chỉ khi mọi đáp án là số), "sci" = bàn phím số khoa học ×10ⁿ, "chem" = bàn phím Hóa học, "text" = bàn phím của máy. Bỏ trống: đáp án là số thì bàn phím số, dạng a×10^n thì bàn phím số khoa học.`,
      `"keypad": "sci" (số rất lớn / rất nhỏ, vd Vật lí): đáp án viết "1,6×10^-19" (hoặc "1.6e-19"). Chấm theo giá trị: 1,6×10^-19 = 1.6e-19 = 16×10^-20.`,
      `"keypad": "chem" (công thức / phương trình Hóa): đáp án viết thường như "H2SO4", "Fe + 2HCl → FeCl2 + H2" (hoặc \\ce{...}). Chấm phân biệt chữ hoa/thường (CO khác Co), bỏ dấu cách, -> / → / = là một, <=> / ⇌ là một, bỏ qua ↑ ↓.`
    ],
    example: {
      type: "fill",
      question: "Thủ đô của Việt Nam là thành phố nào?",
      answers: ["Hà Nội", "Ha Noi"]
    },

    normalize(q) {
      const errors = [];
      const answers = fillAnswers(q);
      if (!answers.length) errors.push("cần ít nhất 1 đáp án chấp nhận");
      const out = { answers };

      const rawLen = q.max_length;
      const maxLength = rawLen === undefined || rawLen === null || rawLen === "" ? fillMaxLength(q) : Number(rawLen);
      if (!Number.isInteger(maxLength) || maxLength < 0) errors.push('"max_length" phải là số nguyên ≥ 0');
      else if (maxLength > 0) {
        out.max_length = maxLength;
        answers.filter(a => a.length > maxLength).forEach(a => errors.push(`đáp án "${a}" dài quá ${maxLength} ký tự`));
      }

      const keypad = str(q.keypad) || fillKeypad({ ...q, keypad: undefined });
      if (!FILL_KEYPADS[keypad]) errors.push(`"keypad" phải là ${Object.keys(FILL_KEYPADS).map(k => `"${k}"`).join(", ")}`);
      else {
        out.keypad = keypad;
        const notNumber = keypad === "number" ? answers.find(a => parseNumber(a) === null) : undefined;
        if (notNumber !== undefined) errors.push(`đáp án "${notNumber}" không phải số hợp lệ (bàn phím số chỉ dùng cho đáp án số)`);
        const notSci = keypad === "sci" ? answers.find(a => parseSciNumber(a) === null) : undefined;
        if (notSci !== undefined) errors.push(`đáp án "${notSci}" không phải số hợp lệ (bàn phím số khoa học: vd "1,6×10^-19")`);
      }
      return { q: out, errors };
    },

    renderPreview: q => {
      const extra = [FILL_KEYPADS[fillKeypad(q)], fillMaxLength(q) ? `tối đa ${fillMaxLength(q)} ký tự` : ""].filter(Boolean).join(" · ");
      const show = fillKeypad(q) === "chem" ? chemHtml : fillKeypad(q) === "sci" ? sciHtml : renderMath;
      return `<div class="pv-row pv-correct">Đáp án chấp nhận: <strong>${fillAnswers(q).map(show).join(" | ")}</strong></div>
        <div class="pv-row field-hint">${escapeHtml(extra)}</div>`;
    },

    renderEditor: q => {
      const keypad = q?.keypad && FILL_KEYPADS[q.keypad] ? q.keypad : "";
      const maxLength = q ? fillMaxLength(q) : 0;
      return `
      <label class="form-label">Đáp án chấp nhận (mỗi dòng 1 đáp án)</label>
      <textarea class="form-control ed-answers" rows="3" placeholder="0,5&#10;1/2">${escapeHtml(fillAnswers(q).join("\n"))}</textarea>
      <div class="grid-2" style="margin-top: 10px;">
        <div>
          <label class="form-label">Số ký tự tối đa <small>(0 = không giới hạn, 4 = kiểu phiếu THPT)</small></label>
          <input type="number" class="form-control ed-maxlen" min="0" step="1" value="${maxLength}">
        </div>
        <div>
          <label class="form-label">Bàn phím của thí sinh</label>
          <select class="form-control ed-keypad">
            <option value="" ${keypad ? "" : "selected"}>Tự chọn (đáp án là số thì dùng bàn phím số)</option>
            ${Object.entries(FILL_KEYPADS).map(([k, label]) => `<option value="${k}" ${k === keypad ? "selected" : ""}>${label}</option>`).join("")}
          </select>
        </div>
      </div>`;
    },

    readEditor: root => ({
      answers: root.querySelector(".ed-answers").value.split(/\r?\n/),
      max_length: Number(root.querySelector(".ed-maxlen").value) || 0,
      keypad: root.querySelector(".ed-keypad").value
    }),

    renderExam(q, answer, raw) {
      const keypad = fillKeypad(q);
      const numeric = keypad === "number";
      const maxLength = fillMaxLength(q);
      const boxes = numeric && maxLength > 0;
      const hint = numeric ? NUMBER_HINT
        : keypad === "sci" ? SCI_HINT
        : keypad === "chem" ? "Bấm nguyên tố và số trên bàn phím Hóa học; chữ số sau nguyên tố tự thành chỉ số (H2SO4 → H₂SO₄). Phân biệt chữ hoa / thường."
          : "Nhập câu trả lời ngắn gọn, chính xác.";
      return typedInputHtml(raw ?? answer, {
        keypad,
        maxLength,
        boxes,
        placeholder: boxes ? "" : numeric || keypad === "sci" ? "Nhập đáp án số..." : keypad === "chem" ? "Nhập công thức..." : "Nhập câu trả lời...",
        hint: [maxLength ? `Tối đa ${maxLength} ký tự.` : "", hint].filter(Boolean).join(" ")
      });
    },

    // Dong xem truoc khi dang go (ban phim Hoa: chi so duoi; so khoa hoc: so mu)
    livePreview: (q, value) => (fillKeypad(q) === "chem" ? chemHtml(value) : fillKeypad(q) === "sci" ? sciHtml(value) : ""),

    update(q, prev, el) {
      const v = el.value.trim();
      if (!v) return { value: undefined };
      const maxLength = fillMaxLength(q);
      if (maxLength && v.length > maxLength) return { invalid: `Quá ${maxLength} ký tự.` };
      if (fillKeypad(q) === "number" && parseNumber(v) === null) return { invalid: "Sai định dạng số, xem ví dụ bên dưới." };
      if (fillKeypad(q) === "sci" && parseSciNumber(v) === null) return { invalid: "Sai định dạng số, xem ví dụ bên dưới." };
      return { value: v, log: `nhập "${v}"` };
    },

    isAnswered: a => typeof a === "string" && a !== "",
    grade: (q, a) => {
      if (fillKeypad(q) === "sci") {
        const u = parseSciNumber(a);
        return fillAnswers(q).some(x => sameSciValue(parseSciNumber(x), u)) ? 1 : 0;
      }
      if (fillKeypad(q) !== "chem") return matchTypedAnswer(a, fillAnswers(q)) ? 1 : 0;
      const u = normalizeChem(a);
      return u !== "" && fillAnswers(q).some(x => normalizeChem(x) === u) ? 1 : 0;
    },
    formatAnswer: a => (a ? `Điền [${renderMath(String(a))}]` : "Bỏ trống")
  },

  // ------------------------------------------------ Tu luan giao vien cham
  essay_manual: {
    label: "Tự luận (giáo viên chấm)",
    description: "Thí sinh làm bài trên giấy, điền kết quả cuối vào máy, nộp bài xong chụp ảnh bài làm (tối đa 3 ảnh). Giáo viên chấm ở trang Kết quả.",
    manual: true,
    // Ket qua cuoi: thi sinh bat buoc dien (nut Nop chi bat khi da dien), khong tu cham
    finalAnswer: true,
    intro: () => "Thí sinh làm bài trên giấy, điền kết quả cuối vào ô bên dưới. Nộp bài xong phải chụp ảnh bài làm.",
    rule: [
      `Không cần đáp án. "solution" (tuỳ chọn): lời giải / đáp án tham khảo cho giáo viên.`,
      `Câu có nhiều ý a), b) thì viết chung trong "question", mỗi ý một dòng (dùng \\n để xuống dòng).`,
      `Thí sinh làm trên giấy, điền "kết quả cuối" vào máy (bắt buộc), nộp bài xong chụp tối đa 3 ảnh bài làm (trong ${ESSAY_PHOTO_MINUTES} phút sau khi nộp bài).`
    ],
    example: {
      type: "essay_manual",
      question: "Giải phương trình lượng giác: $2\\sin^{2}x - 1 + \\cos\\left(3x + \\frac{\\pi}{3}\\right) = 0$.",
      points: 1,
      solution: "$x = -\\frac{\\pi}{3} + k2\\pi$, $x = -\\frac{\\pi}{15} + \\frac{k2\\pi}{5}$"
    },

    normalize: q => ({ q: { solution: str(q.solution) }, errors: [] }),

    renderPreview: q => (q.solution
      ? `<div class="pv-row pv-correct">Lời giải tham khảo: ${renderMath(q.solution)}</div>`
      : '<div class="pv-row field-hint">Giáo viên chấm tay, không có lời giải tham khảo.</div>'),

    renderEditor: q => `
      <label class="form-label">Lời giải / đáp án tham khảo cho giáo viên (tuỳ chọn)</label>
      <textarea class="form-control ed-solution" rows="3">${escapeHtml(q?.solution || "")}</textarea>`,

    readEditor: root => ({ solution: root.querySelector(".ed-solution").value }),

    renderExam: (q, answer, raw) => `
      <div class="alert-box alert-danger essay-note">📝 Làm bài trên giấy. Điền <strong>kết quả cuối</strong> vào ô dưới.
        Nộp bài xong <strong>phải chụp ảnh bài làm</strong> (tối đa ${ESSAY_MAX_PHOTOS} ảnh) — nhớ chừa thời gian để chụp.</div>
      ${typedInputHtml(raw ?? answer, {
        keypad: "text",
        maxLength: ESSAY_FINAL_MAX_LEN,
        placeholder: "Nhập kết quả cuối...",
        hint: "Ghi ngắn gọn kết quả cuối cùng (vd: x = π/3 + k2π). Lời giải đầy đủ làm trên giấy."
      })}`,
    update(q, prev, el) {
      const v = el.value.trim();
      if (!v) return { value: undefined };
      if (v.length > ESSAY_FINAL_MAX_LEN) return { invalid: `Quá ${ESSAY_FINAL_MAX_LEN} ký tự.` };
      return { value: v, log: `nhập kết quả cuối "${v}"` };
    },
    isAnswered: a => typeof a === "string" && a !== "",
    grade: () => null,
    formatAnswer: a => (a ? `Kết quả cuối: [${renderMath(String(a))}]` : "Làm trên giấy")
  }
};


// =====================================================================
// DANG CAU (kind): ten goi dung o "type" cua JSON.
// kind = { id, name, base (dang goc), points (diem mac dinh moi cau), settings? (cai dat san, chi dang dien) }
// Cau hoi luu phang: { type (dang goc), part, points, question, image?, ...truong theo dang }
// =====================================================================

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

const BUILTIN_KINDS = [
  { id: "single", name: "Trắc nghiệm", base: "single", points: 0.25 },
  { id: "true_false", name: "Trắc nghiệm đúng sai", base: "true_false", points: 1 },
  { id: "fill", name: "Dạng điền", base: "fill", points: 0.5 },
  { id: "short_number", name: "Trả lời ngắn (phiếu 4 ô)", base: "fill", points: 0.5, settings: { max_length: SHORT_MAX_LEN, keypad: "number" } },
  { id: "fill_chem", name: "Điền công thức / phương trình Hóa", base: "fill", points: 0.5, settings: { keypad: "chem" } },
  { id: "fill_sci", name: "Điền số khoa học (×10ⁿ)", base: "fill", points: 0.5, settings: { keypad: "sci" } },
  { id: "essay_manual", name: "Tự luận (giáo viên chấm)", base: "essay_manual", points: 1 }
];
// Ten cu van nhan khi nhap JSON: "essay" (tu luan ngan), "short" -> dang dien
const KIND_ALIASES = { essay: "fill", short: "fill" };
const KIND_ID_PATTERN = /^[a-z0-9_-]{2,40}$/;

// =====================================================================
// MON HOC CUA DE (exams.subject): hoc sinh xem de theo tab. Nguon duy nhat cho trinh duyet + server
// (server nap file nay qua GradingService). Them mon moi: them o day + sua rang buoc trong migration.
// =====================================================================
const EXAM_SUBJECTS = [
  { id: "toan", label: "Toán" },
  { id: "vat_li", label: "Vật lí" },
  { id: "hoa_hoc", label: "Hóa học" }
];
const DEFAULT_SUBJECT = "toan";

function isSubject(id) {
  return EXAM_SUBJECTS.some(s => s.id === id);
}

function subjectLabel(id) {
  return (EXAM_SUBJECTS.find(s => s.id === id) || EXAM_SUBJECTS[0]).label;
}

// Doan mon tu tieu de de (khi JSON khong ghi "subject"). Khong doan duoc -> null
function detectSubject(title) {
  const t = String(title ?? "").toLowerCase().normalize("NFC");
  if (/vật l[ýí]|\bl[ýí] ?1[012]\b/.test(t)) return "vat_li";
  if (/h(?:óa|oá|oa) h[ọo]c|\bh(?:óa|oá|oa) ?1[012]\b/.test(t)) return "hoa_hoc";
  if (/\btoán\b/.test(t)) return "toan";
  return null;
}

const fmtNum = n => String(Math.round(n * 100) / 100).replace(".", ",");

// Dang goc cua 1 cau luu trong de (de cu: khong co type -> single; "short" / "essay" / "short_number" -> fill)
function typeIdOf(q) {
  const t = q?.type || "single";
  return t === "short" || t === "essay" || t === "short_number" ? "fill" : t;
}

function getType(q) {
  return QUESTION_TYPES[typeIdOf(q)] || QUESTION_TYPES.single;
}

// Tim dang cau theo ten trong JSON: dang co san, dang admin them, ten cu
function findKind(name, kinds = []) {
  const id = str(name) || "single";
  const all = BUILTIN_KINDS.concat(kinds || []);
  return all.find(k => k.id === id) || all.find(k => k.id === KIND_ALIASES[id]) || null;
}

// Kiem tra 1 dang cau admin them. Tra ve { kind, errors }
function normalizeKind(raw, existing = []) {
  const errors = [];
  const id = str(raw?.id).toLowerCase();
  const name = str(raw?.name);
  const base = str(raw?.base);
  const points = Number(String(raw?.points ?? "").replace(",", "."));
  if (!name) errors.push("thiếu tên dạng");
  if (!KIND_ID_PATTERN.test(id)) errors.push('mã dạng chỉ gồm chữ thường không dấu, số, "-", "_" (2–40 ký tự)');
  else if (BUILTIN_KINDS.some(k => k.id === id) || KIND_ALIASES[id]) errors.push(`mã "${id}" trùng dạng có sẵn`);
  else if (existing.some(k => k.id === id)) errors.push(`đã có dạng mã "${id}"`);
  if (!QUESTION_TYPES[base]) errors.push("chọn dạng gốc");
  if (!(points >= 0) || String(raw?.points ?? "") === "") errors.push("điểm mặc định mỗi câu phải là số ≥ 0");
  const kind = { id, name, base, points };
  if (base === "fill") {
    const maxLength = Number(raw?.settings?.max_length ?? 0);
    const keypad = str(raw?.settings?.keypad);
    if (!Number.isInteger(maxLength) || maxLength < 0) errors.push("số ký tự tối đa phải là số nguyên ≥ 0");
    if (keypad && !FILL_KEYPADS[keypad]) errors.push(`bàn phím phải là ${Object.keys(FILL_KEYPADS).map(k => `"${k}"`).join(", ")}`);
    const settings = {};
    if (maxLength > 0) settings.max_length = maxLength;
    if (keypad) settings.keypad = keypad;
    if (Object.keys(settings).length) kind.settings = settings;
  }
  return { kind, errors };
}

// Mo ta ngan cai dat cua dang (hien trong bang dang cau / quy tac)
function kindSettingsText(kind) {
  const s = kind.settings || {};
  return [s.keypad ? FILL_KEYPADS[s.keypad] : "", s.max_length ? `tối đa ${s.max_length} ký tự` : ""].filter(Boolean).join(", ");
}

function partLabel(i) {
  return `PHẦN ${ROMAN[i] || i + 1}`;
}

// Diem toi da cua 1 cau (de cu khong co points -> 1)
function maxPoints(q) {
  return typeof q.points === "number" && q.points >= 0 ? q.points : 1;
}

// Nhom cau theo phan: [{ part, type, items: [{ q, index, num }] }] (num = so thu tu trong phan)
function groupByPart(questions) {
  const groups = [];
  questions.forEach((q, index) => {
    const part = Number.isInteger(q.part) ? q.part : 0;
    let g = groups.find(x => x.part === part);
    if (!g) groups.push(g = { part, type: typeIdOf(q), items: [] });
    g.items.push({ q, index, num: g.items.length + 1 });
  });
  return groups.sort((a, b) => a.part - b.part);
}

// Nhan "Phan I · Cau 3" cho cau thu index
function questionLabel(questions, index) {
  for (const g of groupByPart(questions)) {
    const it = g.items.find(x => x.index === index);
    if (it) return { part: g.part, num: it.num, text: `${partLabel(g.part)} · Câu ${it.num}` };
  }
  return { part: 0, num: index + 1, text: `Câu ${index + 1}` };
}

// Hinh ve cua cau: link http(s), data URL, hoac ma base64 tran (tu nhan dang PNG/JPEG/GIF/WEBP/SVG).
// Tra ve { src } (src rong = khong co hinh) hoac { error }.
const IMAGE_MAX_CHARS = 3 * 1024 * 1024; // ~2,2 MB anh goc
const BASE64_MIME = [["iVBORw0KGgo", "png"], ["/9j/", "jpeg"], ["R0lGOD", "gif"], ["UklGR", "webp"], ["PHN2Zy", "svg+xml"], ["PD94bWw", "svg+xml"]];

function normalizeImage(value) {
  let s = str(value);
  if (!s) return { src: "" };
  if (/^https?:\/\//i.test(s)) return { src: s };
  if (/^data:image\//i.test(s)) {
    const [head, body = ""] = s.split(",", 2);
    s = `${head},${body.replace(/\s+/g, "")}`;
  } else {
    const b64 = s.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length < 16) {
      return { error: '"image" phải là mã base64 của ảnh, data:image/...;base64,... hoặc link http(s)' };
    }
    const mime = (BASE64_MIME.find(([sig]) => b64.startsWith(sig)) || [, "png"])[1];
    s = `data:image/${mime};base64,${b64}`;
  }
  if (s.length > IMAGE_MAX_CHARS) return { error: `ảnh quá lớn (${Math.round(s.length / 1024)} KB base64, tối đa ${IMAGE_MAX_CHARS / 1024} KB)` };
  return { src: s };
}

// Diem doc tu JSON ("0,5" / 0.5). Khong co -> undefined, sai -> NaN
function readPoints(v) {
  if (v === undefined || v === null || v === "") return undefined;
  return Number(String(v).replace(",", "."));
}

// Chuan hoa 1 cau (khong xet phan). "type" la ten dang cau (co san / admin them / ten cu);
// cai dat san cua dang duoc chep vao cau (cau tu ghi thi uu tien cau).
// Cau luu lai mang "type" = dang goc. Tra ve { q, errors: [chuoi], kind }
function normalizeOne(raw, kinds = []) {
  const errors = [];
  const typeName = str(raw?.type) || "single";
  const kind = findKind(typeName, kinds);
  const question = str(raw?.question);
  if (!kind || !QUESTION_TYPES[kind.base]) return { q: { type: typeName, question }, errors: [`dạng "${typeName}" không tồn tại`], kind: null };
  const type = QUESTION_TYPES[kind.base];
  if (!question) errors.push('thiếu nội dung "question"');
  if (/[\x08\x0c]/.test(JSON.stringify(raw))) errors.push("công thức bị hỏng do thiếu dấu \\ (hãy viết \\\\frac)");

  const q = { type: kind.base, question };
  const img = normalizeImage(raw.image ?? raw.image_base64);
  if (img.error) errors.push(img.error);
  else if (img.src) q.image = img.src;
  const p = readPoints(raw.points);
  if (p !== undefined) {
    if (!(p >= 0)) errors.push('"points" phải là số ≥ 0');
    else q.points = p;
  }
  // Ten cu "short_number" (de cu luu "answer") van doc duoc: dang dien doc type goc de biet 4 ky tu
  const withSettings = { ...(kind.settings || {}), ...raw, type: typeName };
  const r = type.normalize(withSettings);
  return { q: { ...q, ...r.q }, errors: errors.concat(r.errors), kind };
}

// Chuan hoa ca de. Khong theo mau co dinh: so phan, dang tung phan, so cau lay tu JSON.
// Nhan: { title, duration_minutes, parts: [{ type, points?, questions: [...] }] }
//   hoac { questions: [...] } / mang cau hoi phang:
//     - cau co "part" (so nguyen, vd de da luu) giu dung phan do;
//     - cau khong co "part": cac cau lien nhau cung dang gom thanh 1 phan.
// Diem moi cau: "points" cua cau > "points" cua phan > diem mac dinh cua dang
//   (cau co "part" ma khong co "points" = de cu, giu nguyen: tinh 1 diem).
// Phan duoc danh so lai lien tuc tu 0 (phan rong bi bo).
// Mon ("subject"): ghi trong JSON thi phai la ma mon hop le; khong ghi thi doan theo tieu de (khong doan duoc -> null).
// Tra ve { title, duration_minutes, subject, questions (phang, da gan part + points), errors, qErrors }
function normalizeExam(data, kinds = []) {
  let title = "", duration_minutes = null, subject = null;
  const errors = [], qErrors = {};
  const raws = []; // [{ raw, part, partPoints, keepPoints }]

  if (data && typeof data === "object" && !Array.isArray(data)) {
    title = str(data.title);
    if (data.duration_minutes !== undefined) duration_minutes = parseInt(data.duration_minutes, 10);
    const rawSubject = str(data.subject);
    if (rawSubject && !isSubject(rawSubject)) {
      errors.push(`"subject" phải là ${EXAM_SUBJECTS.map(s => `"${s.id}" (${s.label})`).join(", ")}.`);
    }
    subject = isSubject(rawSubject) ? rawSubject : detectSubject(title);
  }

  if (Array.isArray(data?.parts)) {
    data.parts.forEach((p, i) => {
      const typeName = str(p?.type) || str(p?.questions?.[0]?.type) || "single";
      if (!findKind(typeName, kinds)) return errors.push(`${partLabel(i)}: dạng "${typeName}" không tồn tại (xem trang Dạng câu hỏi).`);
      const partPoints = readPoints(p?.points);
      if (partPoints !== undefined && !(partPoints >= 0)) errors.push(`${partLabel(i)}: "points" của phần phải là số ≥ 0.`);
      (Array.isArray(p?.questions) ? p.questions : []).forEach(q => raws.push({ raw: { ...q, type: typeName }, part: i, partPoints }));
    });
  } else {
    const list = Array.isArray(data) ? data : data?.questions;
    if (!Array.isArray(list)) {
      return { title, duration_minutes, subject, questions: [], errors: ['Cần trường "parts" (hoặc mảng câu hỏi).'], qErrors };
    }
    let maxPart = -1, lastAutoType = null;
    list.forEach(q => { if (Number.isInteger(q?.part)) maxPart = Math.max(maxPart, q.part); });
    list.forEach(q => {
      if (Number.isInteger(q?.part)) return raws.push({ raw: q, part: q.part, keepPoints: true });
      const typeName = str(q?.type) || "single";
      if (typeName !== lastAutoType) { maxPart += 1; lastAutoType = typeName; }
      raws.push({ raw: q, part: maxPart });
    });
  }

  const questions = [];
  raws.forEach(({ raw, part, partPoints, keepPoints }) => {
    const { q, errors: errs, kind } = normalizeOne(raw, kinds);
    q.part = part;
    if (q.points === undefined && !keepPoints) {
      q.points = partPoints >= 0 ? partPoints : (kind ? kind.points : 1);
    }
    questions.push({ q, errs });
  });

  // Sap xep theo phan (giu thu tu trong phan), danh so lai phan lien tuc, roi gan loi theo vi tri moi
  questions.sort((a, b) => a.q.part - b.q.part);
  const partIds = [...new Set(questions.map(x => x.q.part))];
  questions.forEach(x => { x.q.part = partIds.indexOf(x.q.part); });
  const flat = questions.map(x => x.q);
  questions.forEach((x, i) => {
    if (!x.errs.length) return;
    qErrors[i] = x.errs;
    const { text } = questionLabel(flat, i);
    x.errs.forEach(e => errors.push(`${text}: ${e}.`));
  });
  if (!flat.length) errors.push("Đề thi cần ít nhất 1 câu hỏi.");

  return { title, duration_minutes, subject, questions: flat, errors, qErrors };
}

// Cham ca de. Cau giao vien cham -> points null, pending.
// score: thang 10 = diem dat / tong diem toi da * 10 (phan cho cham tinh 0)
function gradeAll(questions, answers) {
  const entries = questions.map((q, i) => {
    const t = getType(q);
    const max = maxPoints(q);
    const answer = answers[i];
    const ratio = t.grade(q, answer);
    return {
      question_index: i + 1,
      part: q.part ?? 0,
      type: typeIdOf(q),
      answer: answer ?? null,
      max,
      points: ratio === null ? null : Math.round(ratio * max * 1000) / 1000,
      pending: ratio === null
    };
  });
  return { entries, ...summarizeEntries(entries) };
}

// Tong hop diem tu cac dong ket qua (dung ca khi giao vien cham tay xong)
function summarizeEntries(entries) {
  const total = entries.reduce((s, e) => s + (e.max ?? 1), 0);
  const earned = entries.reduce((s, e) => s + (e.points ?? (e.is_correct ? 1 : 0)), 0);
  const autoMax = entries.filter(e => !e.pending).reduce((s, e) => s + (e.max ?? 1), 0);
  const pending = entries.filter(e => e.pending).length;
  const score = total ? Math.round((earned / total) * 1000) / 100 : 0;
  return { earned: Math.round(earned * 100) / 100, total, autoMax, pending, score };
}

// Hien thi 1 dong ket qua da luu (ho tro ket qua cu: selected_index / text_answer / is_correct, type short / essay / short_number)
function formatResultEntry(e) {
  const answer = e.answer !== undefined ? e.answer : (e.text_answer ?? e.selected_index ?? null);
  const points = e.points !== undefined ? e.points : (e.is_correct ? 1 : 0);
  const type = getType(e);
  return { label: type.label, text: type.formatAnswer(answer), points, max: e.max ?? 1, pending: !!e.pending, manual: !!type.manual };
}

// Khoi quy tac dinh dang duy nhat (sao chep 1 lan), sinh tu cac dang cau (co san + admin them)
function buildRulesText(kinds = []) {
  const allKinds = BUILTIN_KINDS.concat(kinds || []);
  const sample = {
    title: "Kiểm tra giữa học kì I - Toán 11",
    subject: "toan",
    duration_minutes: 90,
    parts: [
      { type: "single", points: 0.25, questions: [{ ...QUESTION_TYPES.single.example, type: undefined, image: "iVBORw0KGgoAAAANSUhEUgAA...(mã base64 của hình)" }] },
      { type: "true_false", points: 1, questions: [{ ...QUESTION_TYPES.true_false.example, type: undefined }] },
      { type: "short_number", points: 0.5, questions: [{ question: "Tính $\\sqrt{16} \\div 8$.", answers: ["0,5"] }] },
      { type: "essay_manual", points: 1, questions: [{ ...QUESTION_TYPES.essay_manual.example, type: undefined, points: undefined }] }
    ]
  };
  return [
    "QUY TẮC ĐỊNH DẠNG ĐỀ THI (JSON)",
    "",
    "1. CẤU TRÚC ĐỀ — giữ đúng như đề gốc",
    "   Đề gồm các phần (PHẦN I, II, III...) theo đúng thứ tự của đề gốc. Số phần, số câu mỗi phần tuỳ đề.",
    '   Mỗi phần chỉ có MỘT dạng câu, ghi ở "type" của phần. Mỗi phần đánh số lại từ Câu 1.',
    '   Điểm mỗi câu: "points" của câu, nếu không có thì "points" của phần, nếu không có thì điểm mặc định của dạng.',
    "   Điểm bài được quy về thang 10.",
    "",
    '2. CÁC DẠNG CÂU DÙNG ĐƯỢC Ở "type"',
    ...allKinds.map(k => `   "${k.id}" — ${k.name} (dạng gốc: ${QUESTION_TYPES[k.base].label}; mặc định ${fmtNum(k.points)} điểm/câu${kindSettingsText(k) ? `; ${kindSettingsText(k)}` : ""})`),
    '   Câu trả lời ngắn kiểu phiếu THPT (đáp án là số, tối đa 4 ký tự): dùng "short_number".',
    "",
    "3. KHUNG JSON",
    '   { "title": "...", "subject": "toan", "duration_minutes": 90, "parts": [ { "type": "...", "points": 0.25, "questions": [ ... ] }, ... ] }',
    `   "subject" (môn, học sinh xem đề theo tab): ${EXAM_SUBJECTS.map(s => `"${s.id}" = ${s.label}`).join(", ")}. Không ghi thì đoán theo tiêu đề.`,
    '   Mỗi câu bắt buộc có "question". "points" của phần là tuỳ chọn.',
    '   Tuỳ chọn cho mọi câu: "points" (điểm riêng của câu), "image" (hình vẽ của câu).',
    '   Xuống dòng trong nội dung: \\n. Dòng bắt đầu bằng "- " là gạch đầu dòng.',
    "",
    '   CỘT "image" — HÌNH VẼ CỦA CÂU (mã base64):',
    '     - Mỗi câu có tối đa 1 hình, đặt trong trường "image" của chính câu đó.',
    '     - Giá trị là mã base64 của ảnh: "iVBORw0KGgo..." (PNG), "/9j/..." (JPEG),',
    '       hoặc đầy đủ "data:image/png;base64,iVBORw0KGgo...", hoặc link "https://...".',
    "     - Viết trên 1 dòng, không xuống dòng giữa mã. Dung lượng tối đa ~2 MB/ảnh.",
    "     - Khi hiển thị: nội dung câu hỏi → hình vẽ → các phương án / ô trả lời.",
    '     - Câu không có hình: bỏ trường "image" hoặc để "".',
    "",
    "4. QUY TẮC TỪNG DẠNG GỐC",
    ...Object.entries(QUESTION_TYPES).flatMap(([id, t]) => [`   [${t.label}] (dạng gốc "${id}")`, ...t.rule.map(r => `     - ${r}`)]),
    "",
    "5. CÔNG THỨC TOÁN — viết trong $...$ (cùng dòng) hoặc $$...$$ (dòng riêng)",
    "   Phân số       $\\\\frac{a}{b}$        Hỗn số     $2\\\\frac{1}{3}$",
    "   Căn bậc 2     $\\\\sqrt{x}$           Căn bậc 3  $\\\\sqrt[3]{x}$",
    "   Lũy thừa      $x^{2}$              Chỉ số     $a_{n}$",
    "   Nhân / chia   $a \\\\times b \\\\div c$  So sánh    $\\\\le$  $\\\\ge$  $\\\\neq$",
    "   Pi, độ        $\\\\pi$  $90^\\\\circ$     Tập số     $\\\\mathbb{R}$  $\\\\mathbb{Z}$",
    "   Lượng giác    $\\\\sin x$  $\\\\cos x$     Song song  $\\\\parallel$   Thuộc $\\\\in$",
    "",
    "   CÔNG THỨC HÓA HỌC (trong đề, phương án) — viết $\\\\ce{...}$:",
    "   Chất          $\\\\ce{H2SO4}$  $\\\\ce{Fe2(SO4)3}$      Ion        $\\\\ce{SO4^2-}$  $\\\\ce{NH4+}$",
    "   Phản ứng      $\\\\ce{Fe + 2HCl -> FeCl2 + H2 ^}$   Thuận nghịch $\\\\ce{N2 + 3H2 <=> 2NH3}$",
    "   Kết tủa / khí $\\\\ce{v}$ (↓)  $\\\\ce{^}$ (↑)",
    "",
    "6. CHUYỂN TỪ ĐỀ PDF",
    "   Giữ nguyên nội dung, giữ đúng số phần và thứ tự các phần như đề gốc. Lấy đáp án từ phần đáp án/lời giải của đề.",
    "   Chọn dạng theo cách thí sinh làm: chọn 1 phương án → single; 4 ý đúng/sai → true_false;",
    "   điền số kiểu phiếu THPT → short_number; điền công thức / phương trình Hóa → fill_chem;",
    "   điền số rất lớn / rất nhỏ dạng a×10^n (vd Vật lí) → fill_sci, đáp án viết \"1,6×10^-19\";",
    "   điền đáp án khác → fill; làm ra giấy → essay_manual.",
    '   Đáp án của fill_chem viết chữ thường, không cần \\\\ce: "H2SO4", "Fe + 2HCl → FeCl2 + H2".',
    '   Câu có hình vẽ: đưa mã base64 của hình vào "image" của câu đó; nếu không trích được',
    '   hình thì để "image": "" và giáo viên thêm hình sau trong trang quản trị.',
    "",
    "7. JSON MẪU (mỗi phần 1 câu ví dụ)",
    JSON.stringify(sample, null, 2)
  ].join("\n");
}

// Global cho nut "+ Them phuong an" trong form sua cau
function qtAddRow(btn, typeId) {
  const list = btn.parentElement.querySelector(".ed-list");
  if (list.children.length >= PREFIXES.length) return alert(`Tối đa ${PREFIXES.length} phương án.`);
  list.insertAdjacentHTML("beforeend", QUESTION_TYPES[typeId].editorRow());
}
