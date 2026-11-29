# Cấu trúc đề kiểm tra Giữa kì 1 — Vật lí 11 (Thanh Hóa / Khung CV 7991)

Tài liệu quy định **bộ khung cấu trúc, ma trận nội dung và quy chuẩn JSON** cho đề kiểm tra giữa học kì 1 môn Vật lí lớp 11 (áp dụng theo định hướng **Công văn 7991/BGDĐT-GDTrH** tại khu vực Thọ Xuân và tỉnh Thanh Hóa).

---

## 1. Thông tin chung & Bảng cấu trúc 4 phần

- **Thời gian làm bài:** `45` phút (`duration_minutes: 45`)
- **Tổng điểm:** `10,0` điểm (70% Trắc nghiệm – 30% Tự luận)
- **Tổng số câu:** `20` câu hỏi, chia thành 4 phần:

| Phần | Loại câu (`type`) | Tên hiển thị | Số câu (`count`) | Điểm/câu (`points`) | Tổng điểm | Ghi chú chấm điểm |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **Phần I** | `single` | Trắc nghiệm nhiều lựa chọn | 12 | 0,25 | **3,0** | 4 phương án A, B, C, D; đúng 1 đáp án |
| **Phần II** | `true_false` | Trắc nghiệm Đúng – Sai | 2 | 1,0 | **2,0** | Mỗi câu 4 ý a), b), c), d); đúng 1/2/3/4 ý = **0,1 / 0,25 / 0,5 / 1,0** |
| **Phần III** | `short_number` | Trắc nghiệm trả lời ngắn | 4 | 0,5 | **2,0** | Đáp án là số, **tối đa 4 ký tự** (kể cả `-`, `,`, `.`, `/`) |
| **Phần IV** | `essay_manual` | Tự luận (giáo viên chấm) | 2 | 1,5 | **3,0** | Thí sinh làm trên giấy; đính kèm `solution` tham khảo |
| **Tổng** | — | — | **20** | — | **10,0** | — |

> **Biến thể phổ biến ở một số trường:**
> - Phần I có thể mở rộng thành 12–16 câu hoặc Phần IV chia thành 3 câu (tổng vẫn giữ 3,0 điểm).
> - Hoặc thi 100% trắc nghiệm (50 phút: 18 câu `single` + 4 câu `true_false` + 6 câu `short_number`).

---

## 2. Tỉ lệ mức độ nhận thức

- **Nhận biết:** ~40% (tập trung ở Phần I và ý đầu Phần II)
- **Thông hiểu:** ~30% (các câu cuối Phần I, Phần II, Phần III và ý a Phần IV)
- **Vận dụng:** ~30% (ý cuối Phần II, Phần III và bài toán tổng hợp Phần IV)

---

## 3. Ma trận nội dung kiến thức trọng tâm (Vật lí 11 — Giữa kì 1)

| Chủ đề | Nội dung trọng tâm | Phần I (`single`) | Phần II (`true_false`) | Phần III (`short_number`) | Phần IV (`essay_manual`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **1. Dao động điều hòa (Đại cương)** | Khái niệm dao động cơ, dao động tuần hoàn; phương trình $x = A\cos(\omega t + \varphi)$; biên độ, chu kì, tần số, tần số góc, pha ban đầu, độ lệch pha | 4 câu | 1 câu | 1 câu | 1 câu |
| **2. Vận tốc, gia tốc & Năng lượng** | Vận tốc, gia tốc, mối liên hệ pha giữa $x, v, a$; hệ thức độc lập thời gian; động năng, thế năng, cơ năng và bảo toàn cơ năng | 4 – 5 câu | 1 câu | 2 câu | 1 câu |
| **3. Dao động tắt dần, cưỡng bức, cộng hưởng & Mở đầu Sóng** *(tùy tiến độ trường)* | Đặc điểm và ứng dụng/tác hại của dao động tắt dần, cưỡng bức, cộng hưởng; sóng ngang, sóng dọc, bước sóng $\lambda = vT = \frac{v}{f}$ | 3 – 4 câu | 0 câu | 1 câu | 0 câu |
| **Tổng cộng** | | **12 câu** | **2 câu** | **4 câu** | **2 câu** |

---

## 4. Khung JSON nhập vào `safe-seb`

File template JSON đi kèm: [vatli11-gk1-thanh-hoa.json](vatli11-gk1-thanh-hoa.json). Quy chuẩn chi tiết mọi dạng câu xem tại [quy-tac-tao-de-json.md](../quy-tac/quy-tac-tao-de-json.md).

```json
{
  "title": "Tên đề thi",
  "subject": "vat_li",
  "duration_minutes": 45,
  "parts": [
    { "type": "single", "questions": [ /* 12 câu, points: 0.25 */ ] },
    { "type": "true_false", "questions": [ /* 2 câu, points: 1 */ ] },
    { "type": "short_number", "questions": [ /* 4 câu, points: 0.5, answer <= 4 ký tự (hoặc "fill_sci" cho số khoa học ×10^n) */ ] },
    { "type": "essay_manual", "questions": [ /* 2 câu, points: 1.5 */ ] }
  ]
}
```

> **Lưu ý:** Ghi rõ `"subject": "vat_li"` để đề hiện đúng tab **Vật lí** của học sinh; câu có đáp án dạng `a×10^n` có thể dùng dạng `"fill_sci"` (từ `v1.12`); câu có nhắc đồ thị / hình vẽ phải kiểm tra trường `"image"`.
