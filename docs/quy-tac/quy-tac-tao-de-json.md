# Quy tắc tạo đề thi JSON (`safe-seb`)

Tài liệu chuẩn hóa quy tắc soạn đề thi dạng JSON để nhập vào hệ thống `safe-seb` (đồng bộ theo logic `public/js/question-types.js` từ phiên bản `v1.12`).

---

## 1. Khung JSON tổng quát

```json
{
  "title": "Kiểm tra giữa kì I - Toán 11 - Theo khung Thanh Hóa (2025-2026) - Mã đề 101",
  "subject": "toan",
  "duration_minutes": 90,
  "parts": [
    {
      "type": "single",
      "points": 0.25,
      "questions": []
    }
  ]
}
```

- **`title`** *(bắt buộc)*: Tiêu đề đề thi.
- **`subject`** *(khuyên ghi rõ)*: Môn học hiển thị theo tab phía học sinh:
  - `"toan"` — Toán *(mặc định nếu không ghi và không đoán được từ tiêu đề)*
  - `"vat_li"` — Vật lí
  - `"hoa_hoc"` — Hóa học
- **`duration_minutes`**: Thời lượng làm bài (phút). Ví dụ Toán `90`, Vật lí / Hóa học `45`.
- **`parts`**: Danh sách các phần theo đúng thứ tự đề gốc (Phần I, II, III...).
  - Hệ thống hỗ trợ **cấu trúc tự do**: đề có bao nhiêu phần, mỗi phần dùng `"type"` nào, bao nhiêu câu thì nhập đúng như vậy; tổng điểm toàn bài tự quy về thang `10`.
  - Điểm mỗi câu lấy theo `"points"` của từng câu → nếu không có thì lấy `"points"` của phần → nếu không có thì lấy điểm mặc định của dạng.

---

## 2. Các dạng câu dùng được ở `"type"`

| Mã `"type"` | Tên hiển thị | Dạng gốc | Điểm mặc định | Quy tắc & Ghi chú |
| :--- | :--- | :--- | :---: | :--- |
| `"single"` | Trắc nghiệm | `single` | `0,25` | `"options"`: 2–6 phương án `{"text", "is_correct"}`, đúng **1** đáp án `"is_correct": true`. |
| `"true_false"` | Trắc nghiệm đúng sai | `true_false` | `1` | `"statements"`: đúng **4** ý `{"text", "is_true"}` (`true`/`false`). Chấm thang THPT: 1/2/3/4 ý = `0,1 / 0,25 / 0,5 / 1`. |
| `"short_number"` | Trả lời ngắn (phiếu 4 ô) | `fill` | `0,5` | `"answer"` (hoặc `"answers": [...]`): là số, **tối đa 4 ký tự** (tính cả `-`, `,`, `.`, `/`). Bàn phím số. Chấm theo giá trị (`1/2` = `0,5` = `0.5`). |
| `"fill"` | Dạng điền | `fill` | `0,5` | `"answers": [...]` (ít nhất 1 đáp án). Chấm theo số nếu mọi đáp án là số, ngược lại so chữ không phân biệt hoa/thường. Nhận tên cũ `"essay"`, `"short"`. |
| `"fill_chem"` | Điền công thức / PTHH | `fill` | `0,5` | Bàn phím Hóa học. Đáp án viết thường không cần `\ce` (vd `"H2SO4"`, `"Fe + 2HCl -> FeCl2 + H2"`), giữ phân biệt hoa/thường (`CO` khác `Co`). |
| `"fill_sci"` | Điền số khoa học ($\times 10^n$) | `fill` | `0,5` | Bàn phím số khoa học (Vật lí). Đáp án dạng `a×10^n` (vd `"1,6×10^-19"`, `"3×10^8"`). |
| `"essay_manual"` | Tự luận (giáo viên chấm) | `essay_manual` | `1` | Thí sinh làm trên giấy. `"solution"` (tùy chọn): lời giải tham khảo cho giáo viên. Câu nhiều ý `a)`, `b)` gộp chung `"question"`, xuống dòng bằng `\n`. |

---

## 3. Quy tắc hình vẽ (`"image"`)

- Mỗi câu tối đa **1 hình**, đặt trong trường `"image"` của chính câu đó.
- Giá trị hợp lệ:
  - Mã base64 thuần (`"iVBORw0KGgo..."` cho PNG, `"/9j/..."` cho JPEG),
  - Data URL đầy đủ (`"data:image/png;base64,..."`),
  - Link `https://...` / `http://...`.
- Viết trên **1 dòng**, dung lượng tối đa **~2 MB/ảnh**.
- Câu không có hình: bỏ trường `"image"` hoặc để `""`.
- **Kiểm tra bắt buộc trước khi nhập:** rà mọi câu có chứa cụm từ như *"hình vẽ"*, *"hình bên"*, *"hình sau"*, *"như hình"*, *"đồ thị bên/dưới"* — nếu chưa trích được ảnh thì phải để `"image": ""` và bổ sung ảnh trong trang quản trị trước khi mở đề cho học sinh.

---

## 4. Công thức Toán, Vật lí & Hóa học

- Công thức đặt trong `$...$` (cùng dòng) hoặc `$$...$$` (dòng riêng).
- **Escape JSON bắt buộc:** mọi dấu `\` trong LaTeX phải viết thành `\\` (ví dụ `\\frac{1}{2}`, `\\tan x`, `\\ce{H2SO4}`). Nếu thiếu `\` kép sẽ bị hỏng thành ký tự điều khiển (`\f`, `\b`).
- **Công thức Hóa học trong đề và phương án:** viết bằng `$\ce{...}$` (KaTeX `mhchem`):
  - Chất & ion: `$\ce{H2SO4}$`, `$\ce{Fe2(SO4)3}$`, `$\ce{SO4^2-}$`, `$\ce{NH4+}$`
  - Phản ứng: `$\ce{Fe + 2HCl -> FeCl2 + H2 ^}$`, `$\ce{N2 + 3H2 <=> 2NH3}$`
  - Kết tủa / khí bay lên: `$\ce{v}$` ($\downarrow$), `$\ce{^}$` ($\uparrow$)
- Xuống dòng trong nội dung dùng `\n`; dòng bắt đầu bằng `"- "` hiển thị thành gạch đầu dòng.

---

## 5. Khung cấu trúc theo môn & Kiểm tra trước khi xuất bản

- Bộ khung Thanh Hóa (CV 7991) lưu tại [docs/cau-truc-de/](../cau-truc-de/):
  - Toán 11 GK1 (90 phút, 12–2–4–3): [toan11-gk1-thanh-hoa.md](../cau-truc-de/toan11-gk1-thanh-hoa.md)
  - Vật lí 11 GK1 (45 phút, 12–2–4–2): [vatli11-gk1-thanh-hoa.md](../cau-truc-de/vatli11-gk1-thanh-hoa.md)
  - Hóa học 11 GK1 (45 phút, 12–2–4–2): [hoahoc11-gk1-thanh-hoa.md](../cau-truc-de/hoahoc11-gk1-thanh-hoa.md)
- Trước khi nhập thật, kiểm tra hợp lệ bằng:
  ```bash
  npm run exam:import -- docs/de-mau/<ten-de>.json --dry-run
  ```
- Sau khi nhập, kiểm tra lại trường `subject` (đúng tab Toán / Vật lí / Hóa học), trạng thái `is_hidden` và các câu có hình minh họa.
