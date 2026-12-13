# 🇬🇧 HƯỚNG DẪN TẠO BỘ CÂU HỎI CHO AI — VUA TIẾNG ANH

Tài liệu này dùng để copy gửi cho các AI khác (ChatGPT, Claude, Gemini...) tạo thêm câu hỏi tiếng Anh **đúng chuẩn cấu trúc JSON** của game `vua-tieng-anh`.

> **Mẹo tạo chất lượng cao:** Mỗi lượt chỉ nên yêu cầu AI tạo **100 – 200 câu**, lưu thành các file tạm (ví dụ `batch_words_1.json`, `batch_unscramble_1.json`, `batch_fill_1.json`, `batch_idioms_1.json`), sau đó chạy lệnh:
> ```bash
> node data/merge_and_dedupe.js
> ```
> Script sẽ tự động **kiểm tra lỗi, chuẩn hóa format, xóa trùng lặp** và gộp vào 4 file chính (`words.json`, `unscramble.json`, `fill_blank.json`, `idioms.json`). Không chạy ngầm khi game đang live nên **không làm nặng game**.

---

## 📌 4 ĐỊNH DẠNG FILE CÂU HỎI TRONG GAME

### 1. `words.json` — Trắc nghiệm A/B/C/D & Câu Nghe (Listening)
- **Trắc nghiệm tốc độ (A/B/C/D):**
```json
[
  {
    "word": "B",
    "category": "Trắc Nghiệm Tốc Độ (A/B/C/D)",
    "hint": "What is the synonym of 'Happy'?",
    "options": ["A. Sad", "B. Joyful", "C. Angry", "D. Tired"],
    "answerKey": "B",
    "phonetic": "/ˈdʒɔɪ.fəl/",
    "meaning": "Vui vẻ, hân hoan",
    "example": "She gave a joyful smile."
  }
]
```
- **Câu Nghe Tiếng Anh (Listening — người chơi nghe máy đọc từ tiếng Anh rồi gõ lại từ đó):**
```json
[
  {
    "questionType": "listening",
    "word": "ENVIRONMENT",
    "category": "Nghe & Viết Từ Tiếng Anh (Listening)",
    "hint": "Nghe máy đọc và gõ lại từ tiếng Anh vừa nghe!",
    "phonetic": "/ɪnˈvaɪ.rən.mənt/",
    "meaning": "Môi trường",
    "example": "We must protect our environment."
  }
]
```

### 2. `unscramble.json` — Ghép Chữ Cái Tiếng Anh (Unscramble)
```json
[
  {
    "answer": "CHALLENGE",
    "scrambled": "C - H - A - L - L - E - N - G - E",
    "hint": "Thử thách - Điều khó khăn cần vượt qua",
    "level": "medium",
    "phonetic": "/ˈtʃæl.ɪndʒ/",
    "meaning": "Thử thách",
    "example": "Learning a new language is a fun challenge."
  }
]
```

### 3. `fill_blank.json` — Điền Từ Vào Chỗ Trống (Fill in the Blank)
```json
[
  {
    "question": "She _____ to the gym every morning.",
    "options": ["go", "goes", "going", "gone"],
    "answer": "goes",
    "hint": "Thì hiện tại đơn, chủ ngữ ngôi thứ 3 số ít",
    "level": "easy",
    "phonetic": "/ɡoʊz/",
    "meaning": "Đi (ngôi thứ 3 số ít)",
    "example": "He goes to school by bus."
  }
]
```

### 4. `idioms.json` — Thành Ngữ & Cụm Từ Tiếng Anh (Idioms)
```json
[
  {
    "phrase": "Break a leg",
    "meaning": "Chúc may mắn (thường dùng trước khi lên sân khấu/thi đấu)",
    "example": "Break a leg in your presentation!",
    "level": "medium",
    "phonetic": "/breɪk ə leɡ/"
  }
]
```

---

## 📋 PROMPT MẪU COPY GỬI CHO AI

```text
Hãy đóng vai chuyên gia giảng dạy tiếng Anh giao tiếp & luyện thi.
Hãy tạo cho tôi ĐÚNG 150 câu hỏi tiếng Anh dạng JSON array hợp lệ (chỉ trả về JSON thuần, không bọc markdown nếu có thể, không giải thích thừa) theo đúng cấu trúc sau:

[CHỌN 1 TRONG CÁC LOẠI SAU MỖI LƯỢT]
- Loại A (words.json - Trắc nghiệm A/B/C/D):
  Mỗi phần tử gồm: "word" ("A"|"B"|"C"|"D"), "category", "hint" (câu hỏi tiếng Anh), "options" (mảng 4 chuỗi "A. ...", "B. ...", "C. ...", "D. ..."), "answerKey" ("A"|"B"|"C"|"D"), "phonetic" (IPA chuẩn), "meaning" (nghĩa tiếng Việt ngắn gọn), "example" (1 câu ví dụ tiếng Anh).
- Loại B (words.json - Listening Nghe & Viết Từ):
  Mỗi phần tử gồm: "questionType": "listening", "word" (1 từ tiếng Anh IN HOA không dấu cách, 4-12 chữ cái, thông dụng), "category": "Nghe & Viết Từ Tiếng Anh (Listening)", "hint": "Nghe máy đọc và gõ lại từ tiếng Anh vừa nghe!", "phonetic" (IPA), "meaning" (nghĩa tiếng Việt), "example" (1 câu ví dụ).
- Loại C (unscramble.json - Ghép chữ cái):
  Mỗi phần tử gồm: "answer" (từ tiếng Anh IN HOA 4-10 chữ cái), "hint" (gợi ý tiếng Việt dễ hiểu, KHÔNG chứa từ đáp án), "level" ("easy"|"medium"|"hard"), "phonetic" (IPA), "meaning" (nghĩa tiếng Việt), "example" (câu ví dụ).
- Loại D (fill_blank.json - Điền vào chỗ trống):
  Mỗi phần tử gồm: "question" (câu tiếng Anh có đúng 1 chỗ trống "_____"), "options" (mảng 4 từ lựa chọn), "answer" (chuỗi khớp 100% với 1 phần tử trong options), "hint" (gợi ý ngữ pháp/từ vựng bằng tiếng Việt), "level" ("easy"|"medium"|"hard"), "phonetic" (IPA của đáp án), "meaning" (nghĩa tiếng Việt), "example" (câu ví dụ).
- Loại E (idioms.json - Thành ngữ tiếng Anh):
  Mỗi phần tử gồm: "phrase" (thành ngữ tiếng Anh 2-5 từ), "meaning" (nghĩa tiếng Việt), "example" (câu ví dụ tiếng Anh), "level" ("easy"|"medium"|"hard"), "phonetic" (IPA).

Yêu cầu chất lượng:
1. Không trùng lặp từ/câu hỏi trong cùng một lượt.
2. Từ vựng thực tế, hay gặp trong đời sống, du lịch, công việc, IELTS/TOEIC cơ bản đến trung cấp.
3. Không dùng ký tự đặc biệt lạ, kiểm tra kỹ chính tả tiếng Anh và phiên âm IPA.
```
