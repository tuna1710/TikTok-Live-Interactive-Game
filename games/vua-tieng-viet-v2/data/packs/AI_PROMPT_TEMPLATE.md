# Hướng Dẫn Tạo Bộ Câu Hỏi Vua Tiếng Việt V2 (Day 18 – Day 21)

Tài liệu này dùng để giao cho các AI khác (ChatGPT, Claude, Gemini...) tạo từng đợt **100–200 từ** đúng chuẩn cấu trúc của game **Vua Tiếng Việt V2**, sau đó ghép lại thành `day_18.json`, `day_19.json`, `day_20.json`, `day_21.json` (mỗi file ~4.000 từ).

---

## 1. Cấu trúc JSON chuẩn của game

Mỗi file `day_XX.json` là một **mảng JSON (`[...]`)**, mỗi phần tử gồm 5 trường:

```json
[
  {
    "id": 1,
    "word": "LUNG LINH",
    "category": "Từ Láy",
    "hint": "Ánh sáng phản chiếu lấp lánh dịu nhẹ đầy huyền ảo",
    "pack": "day_18"
  }
]
```

### Quy chuẩn bắt buộc:
- `id`: Số nguyên tăng dần (`1, 2, 3...`). Khi ghép bằng script sẽ tự đánh lại liên tục.
- `word`: Từ khóa đáp án tiếng Việt **VIẾT HOA TOÀN BỘ**, có dấu chuẩn, độ dài **2–4 tiếng** (dễ đoán khi ghép chữ trên live), không chứa dấu câu đặc biệt.
- `category`: Chủ đề ngắn gọn (ví dụ: `Đời Sống`, `Ẩm Thực`, `Động Vật`, `Từ Láy`, `Thành Ngữ`, `Thiên Nhiên`, `Nghề Nghiệp`, `Đồ Vật`, `Thể Thao`, `Công Nghệ`, `Quê Hương`...).
- `hint`: Gợi ý tự nhiên, dễ hiểu (khoảng 6–15 chữ), **TUYỆT ĐỐI KHÔNG chứa nguyên cụm từ đáp án** bên trong gợi ý.
- `pack`: Tên gói tương ứng (`"day_18"`, `"day_19"`, `"day_20"`, `"day_21"`).

---

## 2. Prompt mẫu copy-paste gửi cho AI

Bạn copy nguyên đoạn dưới đây, thay `[DAY_ID]` (ví dụ `day_18`) và `[CHỦ_ĐỀ_GỢI_Ý]` (ví dụ `Ẩm Thực & Đời Sống` hoặc `Từ Láy & Thiên Nhiên`) rồi gửi cho AI:

```text
Hãy tạo cho tôi đúng 150 câu đố tiếng Việt dùng cho game Vua Tiếng Việt theo đúng định dạng JSON thuần (chỉ trả về mảng JSON hợp lệ, không thêm lời giải thích, không markdown thừa).

Yêu cầu cấu trúc mỗi phần tử:
{
  "id": 1,
  "word": "TỪ KHÓA IN HOA",
  "category": "Chủ Đề",
  "hint": "Câu gợi ý tự nhiên từ 6 đến 15 chữ",
  "pack": "[DAY_ID]"
}

Quy tắc chất lượng BẮT BUỘC:
1. "word": Tiếng Việt có dấu chuẩn, VIẾT HOA TOÀN BỘ, từ 2 đến 4 tiếng thông dụng, quen thuộc với người Việt (dễ đoán qua gợi ý). Không lặp lại từ đã xuất hiện trong danh sách.
2. "hint": Mô tả rõ ràng, gần gũi để người chơi đoán ra "word", NHƯNG TUYỆT ĐỐI KHÔNG được chứa nguyên từ khóa "word" (hoặc các tiếng lộ liễu của đáp án) trong "hint".
3. "category": Chọn tên chủ đề ngắn gọn, đa dạng theo nhóm: [CHỦ_ĐỀ_GỢI_Ý].
4. "pack": Ghi chính xác là "[DAY_ID]".
5. Đánh "id" từ 1 đến 150. Đảm bảo JSON hợp lệ 100%, không thừa dấu phẩy cuối.
```

---

## 3. Cách ghép nhiều đợt 100–200 từ, kiểm tra lỗi và xóa trùng

Sau khi các AI tạo ra nhiều đoạn JSON nhỏ (ví dụ lưu vào thư mục `data/packs/batches_day_18/` thành các file `batch_1.json`, `batch_2.json`, ...):

Chạy lệnh sau tại thư mục `games/vua-tieng-viet-v2`:

```bash
node data/packs/merge_and_dedupe.js day_18 ./data/packs/batches_day_18
```

Script sẽ tự động:
1. Đọc toàn bộ file `.json` trong thư mục `batches_day_18`.
2. Kiểm tra cấu trúc (`word`, `category`, `hint`), chuẩn hóa `word` thành **IN HOA**, lọc bỏ câu bị lỗi thiếu dữ liệu hoặc gợi ý chứa nguyên đáp án.
3. **Xóa trùng nội bộ** trong gói `day_18` **và xóa trùng với toàn bộ các gói cũ** (`words.json`, `day_1.json` → `day_17.json`, và các ngày khác).
4. Đánh lại `id` liên tục từ `1` và ghi ra file `data/packs/day_18.json` hoàn chỉnh.
5. In ra báo cáo chi tiết: tổng số câu đọc vào, số câu lỗi, số câu trùng đã loại bỏ, và tổng số câu sạch cuối cùng.

Làm tương tự cho `day_19`, `day_20`, `day_21`.
