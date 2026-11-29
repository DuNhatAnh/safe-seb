# Cấu trúc đề kiểm tra Giữa kì 1 — Toán 11 (Thanh Hóa / Khung CV 7991)

Tài liệu quy định **bộ khung cấu trúc, ma trận nội dung và quy chuẩn JSON** cho đề kiểm tra giữa học kì 1 môn Toán lớp 11 (áp dụng theo định hướng **Công văn 7991/BGDĐT-GDTrH** tại các trường THPT khu vực Thọ Xuân và tỉnh Thanh Hóa), tương thích trực tiếp với mẫu **`Toán THPT 2025`** (`thpt2025`) của hệ thống `safe-seb`.

---

## 1. Thông tin chung & Bảng cấu trúc 4 phần

- **Thời gian làm bài:** `90` phút (`duration_minutes: 90`)
- **Tổng điểm:** `10,0` điểm (70% Trắc nghiệm – 30% Tự luận)
- **Tổng số câu:** `21` câu hỏi, chia thành 4 phần:

| Phần | Loại câu (`type`) | Tên hiển thị | Số câu (`count`) | Điểm/câu (`points`) | Tổng điểm | Ghi chú chấm điểm |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **Phần I** | `single` | Trắc nghiệm nhiều lựa chọn | 12 | 0,25 | **3,0** | 4 phương án A, B, C, D; đúng 1 đáp án |
| **Phần II** | `true_false` | Trắc nghiệm Đúng – Sai | 2 | 1,0 | **2,0** | Mỗi câu 4 ý a), b), c), d); đúng 1/2/3/4 ý = **0,1 / 0,25 / 0,5 / 1,0** |
| **Phần III** | `short_number` | Trắc nghiệm trả lời ngắn | 4 | 0,5 | **2,0** | Đáp án là số, **tối đa 4 ký tự** (kể cả `-`, `,`, `.`, `/`) |
| **Phần IV** | `essay_manual` | Tự luận (giáo viên chấm) | 3 | 1,0 | **3,0** | Thí sinh làm trên giấy; đính kèm `solution` tham khảo |
| **Tổng** | — | — | **21** | — | **10,0** | — |

> **Biến thể phổ biến ở một số trường:**
> - Giữ nguyên tổng điểm Tự luận 3,0 điểm nhưng chia thành 4 câu (vd: 1,0 + 1,0 + 0,5 + 0,5) thay vì 3 câu × 1,0.
> - Hoặc thi 100% trắc nghiệm (12 câu `single` + 4 câu `true_false` + 6 câu `short_number`).

---

## 2. Tỉ lệ mức độ nhận thức

Theo Chương trình GDPT 2018 & Công văn 7991, đề đánh giá theo **3 mức độ**:

- **Nhận biết:** ~35% – 40% (chủ yếu ở các câu đầu Phần I và ý đầu của Phần II, Phần IV)
- **Thông hiểu:** ~30% – 35% (các câu giữa/cuối Phần I, Phần II, Phần III và ý cơ bản Phần IV)
- **Vận dụng:** ~25% – 30% (ý cuối Phần II, các bài toán thực tế/tổng hợp Phần III và ý phân loại Phần IV)

---

## 3. Ma trận nội dung kiến thức trọng tâm (Toán 11 — Giữa kì 1)

| Chủ đề | Nội dung trọng tâm | Phần I (`single`) | Phần II (`true_false`) | Phần III (`short_number`) | Phần IV (`essay_manual`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **1. Hàm số lượng giác & Phương trình lượng giác** | Đổi độ ↔ radian; giá trị lượng giác; công thức cộng, nhân đôi, biến đổi tích ↔ tổng; tập xác định, tập giá trị, tính chẵn/lẻ, chu kì; giải PTLG cơ bản & đếm nghiệm trên đoạn | 4 – 5 câu | 1 câu | 1 – 2 câu | 1 câu |
| **2. Dãy số, Cấp số cộng & Cấp số nhân** | Công thức tổng quát, tính tăng/giảm/bị chặn; số hạng tổng quát & tổng $n$ số hạng đầu của CSC, CSN; bài toán thực tế | 4 câu | 0 – 1 câu | 1 – 2 câu | 1 câu |
| **3. Thống kê ghép nhóm / Mở đầu Hình học không gian** *(tùy tiến độ trường)* | Mẫu số liệu ghép nhóm (số trung bình, mốt, trung vị, tứ phân vị); Điểm – đường thẳng – mặt phẳng, giao tuyến, giao điểm, hai đường thẳng/mặt phẳng song song | 3 – 4 câu | 0 – 1 câu | 1 câu | 1 câu |
| **Tổng cộng** | | **12 câu** | **2 câu** | **4 câu** | **3 câu** |

---

## 4. Khung JSON nhập vào `safe-seb`

File template JSON đi kèm: [toan11-gk1-thanh-hoa.json](toan11-gk1-thanh-hoa.json). Quy chuẩn chi tiết mọi dạng câu xem tại [quy-tac-tao-de-json.md](../quy-tac/quy-tac-tao-de-json.md).

Khi soạn đề để nhập bằng trang Admin (**Nhập JSON**) hoặc CLI (`npm run exam:import -- docs/de-mau/<ten-de>.json`), file đề phải tuân thủ đúng cấu trúc:

```json
{
  "title": "Tên đề thi",
  "subject": "toan",
  "duration_minutes": 90,
  "parts": [
    { "type": "single", "questions": [ /* 12 câu, mỗi câu points: 0.25 */ ] },
    { "type": "true_false", "questions": [ /* 2 câu, mỗi câu points: 1 */ ] },
    { "type": "short_number", "questions": [ /* 4 câu, mỗi câu points: 0.5, answer <= 4 ký tự */ ] },
    { "type": "essay_manual", "questions": [ /* 3 câu, mỗi câu points: 1 */ ] }
  ]
}
```

### Lưu ý kỹ thuật khi soạn đề JSON
1. **Ghi rõ `"subject": "toan"`** để đề hiển thị đúng ở tab **Toán** của học sinh (từ `v1.10`).
2. **Escape LaTeX trong JSON:** mọi dấu `\` trong LaTeX phải viết thành `\\` (ví dụ `\\frac{1}{2}`, `\\tan x`, `\\begin{cases}`).
3. **Phần III (`short_number`):** `answer` tối đa **4 ký tự** (ví dụ `"0,5"`, `"-1,5"`, `"2025"`, `"1/2"`). Không dùng đơn vị hay ký hiệu thừa.
4. **Phần IV (`essay_manual`):** nếu câu có nhiều ý `a)`, `b)` thì viết chung trong `"question"`, dùng `\n` để xuống dòng; kèm `"solution"` để giáo viên đối chiếu khi chấm tay.
5. **Hình vẽ (`image`):** câu nào nhắc tới *"hình vẽ / hình bên / đồ thị"* bắt buộc phải đính kèm ảnh base64 hoặc URL trong `"image"`.
6. **Kiểm tra trước khi dùng:** chạy `npm run exam:import -- docs/de-mau/<ten-de>.json --dry-run`.
