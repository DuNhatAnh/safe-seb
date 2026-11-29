# Cấu trúc đề kiểm tra Giữa kì 1 — Hóa học 11 (Thanh Hóa / Khung CV 7991)

Tài liệu quy định **bộ khung cấu trúc, ma trận nội dung và quy chuẩn JSON** cho đề kiểm tra giữa học kì 1 môn Hóa học lớp 11 (áp dụng theo định hướng **Công văn 7991/BGDĐT-GDTrH** tại khu vực Thọ Xuân và tỉnh Thanh Hóa).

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
> - Giữ 3 câu Tự luận (mỗi câu 1,0 điểm) hoặc chia 2 câu × 1,5 điểm.
> - Hoặc thi 100% trắc nghiệm (50 phút: 18 câu `single` + 4 câu `true_false` + 6 câu `short_number`).

---

## 2. Tỉ lệ mức độ nhận thức

- **Nhận biết:** ~35% – 40% (khái niệm cân bằng, điện li, số oxi hóa, tính chất lý/hóa cơ bản)
- **Thông hiểu:** ~30% (hằng số $K_c$, nguyên lý chuyển dịch cân bằng Le Chatelier, thuyết Brønsted – Lowry, tính pH đơn giản)
- **Vận dụng:** ~30% – 35% (tính $K_c$ tại cân bằng, chuẩn độ acid – base, hiệu suất tổng hợp $\text{NH}_3$, bài toán dung dịch điện li / hợp chất nitrogen)

---

## 3. Ma trận nội dung kiến thức trọng tâm (Hóa học 11 — Giữa kì 1)

| Chủ đề | Nội dung trọng tâm | Phần I (`single`) | Phần II (`true_false`) | Phần III (`short_number`) | Phần IV (`essay_manual`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **1. Cân bằng hóa học & Cân bằng trong dung dịch nước** | Phản ứng thuận nghịch, $K_c$, chuyển dịch cân bằng (Le Chatelier); sự điện li mạnh/yếu; thuyết Brønsted – Lowry; pH & chuẩn độ acid – base | 6 – 7 câu | 1 câu | 2 câu | 1 câu |
| **2. Nitrogen và Sulfur (Phần Nitrogen)** | Đơn chất $\text{N}_2$; $\text{NH}_3$ và muối $\text{NH}_4^+$; oxide của nitrogen, $\text{HNO}_3$, muối nitrate, hiện tượng phú dưỡng, mưa acid *(và mở đầu $\text{S}, \text{SO}_2$ nếu kịp tiến độ)* | 5 – 6 câu | 1 câu | 2 câu | 1 câu |
| **Tổng cộng** | | **12 câu** | **2 câu** | **4 câu** | **2 câu** |

---

## 4. Khung JSON nhập vào `safe-seb`

File template JSON đi kèm: [hoahoc11-gk1-thanh-hoa.json](hoahoc11-gk1-thanh-hoa.json). Quy chuẩn chi tiết mọi dạng câu xem tại [quy-tac-tao-de-json.md](../quy-tac/quy-tac-tao-de-json.md).

```json
{
  "title": "Tên đề thi",
  "subject": "hoa_hoc",
  "duration_minutes": 45,
  "parts": [
    { "type": "single", "questions": [ /* 12 câu, points: 0.25 */ ] },
    { "type": "true_false", "questions": [ /* 2 câu, points: 1 */ ] },
    { "type": "short_number", "questions": [ /* 4 câu, points: 0.5, answer <= 4 ký tự (hoặc "fill_chem" để điền công thức/PTHH) */ ] },
    { "type": "essay_manual", "questions": [ /* 2 câu, points: 1.5 */ ] }
  ]
}
```

> **Lưu ý:** Ghi rõ `"subject": "hoa_hoc"` để đề hiện đúng tab **Hóa học** của học sinh; công thức/phương trình hóa học trong đề nên viết bằng `$\\ce{...}$`, còn đáp án dạng `"fill_chem"` viết thường không cần `\ce` (từ `v1.11`).
