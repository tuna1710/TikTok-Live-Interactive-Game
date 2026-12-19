# ⚔️ Cờ Caro Giữ Đài (Gomoku 15x15) - TikTok Live Interactive Game

Game Cờ Caro 15x15 tương tác trực tiếp trên **TikTok Live**, cho phép khán giả chat để tham gia hàng đợi, đấu cờ thời gian thực, kết hợp hệ thống **MC AI (Google TTS)** bình luận diễn biến trận đấu vô cùng sinh động.

---

## 🌟 Tính Năng Nổi Bật

1. **Bàn Cờ Tiêu Chuẩn 15x15**:
   - Tọa độ chuẩn từ `A-O` (cột) và `1-15` (hàng).
   - Tự động nhận diện nước đi thông minh qua comment của người xem (`A1`, `1A`, `@A1`, `đánh A1`, `chọn B5`,...).
2. **Hàng Đợi Ưu Tiên (Priority Queue)**:
   - Khán giả gõ `chơi`, `ss`, `1` để xếp hàng lên bàn đấu.
   - Tặng quà (Gifts) giúp người chơi được **ưu tiên đẩy lên đầu hàng**.
3. **MC AI Bình Luận Viên (Google TTS)**:
   - Bình luận thông minh các nước đi nguy hiểm (`Threat Four`, `Clutch Block`, `Threat Three`).
   - Cảm ơn quà tặng, thông báo chuỗi thắng liên tiếp (Winning Streak), đếm ngược 5 giây cuối trận.
   - Hỗ trợ đa engine (Google Translate TTS, Edge TTS, VienEU TTS) kèm bộ nhớ đệm (MD5 Cache) tối ưu hóa băng thông.
4. **Người Thách Đấu Đi Trước**: ghế O (thách đấu) luôn đánh nước đầu tiên, Chủ Đài giữ quân X.
5. **Đầu Hàng**: người đang đấu gõ `đầu hàng` / `dau hang` để chịu thua, đối thủ thắng ngay.
6. **Tự Dọn Hàng Đợi**: người không tặng quà mà không bình luận/thả tim/chia sẻ quá **3 phút** sẽ bị mời khỏi hàng đợi (MC cảnh báo trước 30 giây). Người đã tặng quà không bị kick. Đổi thời gian bằng biến môi trường `QUEUE_INACTIVE_SECONDS` (tối thiểu 30).
7. **MC Nhiều Câu Bình Luận**: mỗi tình huống có nhiều câu biến thể (file `mcPhrases.js`), không lặp lại câu vừa nói. Muốn thêm câu mới chỉ cần thêm vào mảng tương ứng.
8. **Nhạc Nền**: 4 bài tạo bằng code (đàn tranh, lo-fi, piano, sáo trúc) và hỗ trợ file mp3/ogg/wav trong `public/music/`. Chọn bài, bật/tắt, chỉnh âm lượng ở trang `admin.html` (hoặc rê chuột vào góc phải trên của trang game). Nhạc tự nhỏ lại khi MC nói.
9. **Admin Kick Hàng Đợi**: nút `🚫 Kick` cạnh từng người trong danh sách hàng đợi ở `admin.html` (người bị kick vẫn có thể gõ `chơi` để xếp hàng lại).
10. **Bảng Hướng Dẫn Cách Chơi** cạnh bảng hàng đợi trên màn hình livestream.
11. **Giao Diện 9:16 Tối Ưu Cho Livestream**:
   - Tối ưu hoàn toàn cho **TikTok LIVE Studio** và **OBS Studio**.
   - Thiết kế trực quan, hiển thị rõ ràng hàng đợi và trạng thái 2 kỳ thủ (Chủ Đài X & Thách Đấu O).

---

## 💬 Cú Pháp Dành Cho Khán Giả (Chat Live)

| Hành Động | Cú Pháp Hợp Lệ |
| :--- | :--- |
| **Tham gia hàng đợi** | `1`, `ss`, `sẵn sàng`, `chơi`, `vào`, `tham gia`, `caro` |
| **Đánh cờ (Tọa độ)** | `A1`, `1A`, `@A1`, `1@A`, `đánh A1`, `chọn B5`, `đi H8` |
| **Ưu tiên hàng đợi** | Tặng bất kỳ quà nào trên Live (Hoa hồng, Tim,...) |
| **Chịu thua** (chỉ 2 người đang đấu) | `đầu hàng`, `dau hang` |

---

## 🚀 Hướng Dẫn Cài Đặt & Chạy Cục Bộ (Local)

1. **Cài đặt thư viện Node.js**:
   ```bash
   cd games/co-caro
   npm install
   ```
2. **Cấu hình môi trường (`.env`)**:
   Tạo file `.env` với nội dung:
   ```env
   PORT=3000
   TIKTOK_USERNAME=tên_kênh_tiktok_của_bạn
   ```
3. **Khởi động server**:
   ```bash
   npm start
   ```
4. **Phát sóng**:
   - Mở trình duyệt: `http://localhost:3000`
   - Hoặc trang quản trị: `http://localhost:3000/admin.html`
   - Đưa link (hoặc Cloudflare Tunnel) vào nguồn trình duyệt (Browser Source) trong OBS / TikTok LIVE Studio.

---

## ☁️ Chạy Nhanh Trên Google Colab

Mở notebook chính của dự án trên Google Colab để khởi chạy chỉ với 1 click:
[<img src="https://colab.research.google.com/assets/colab-badge.svg" alt="Open In Colab"/>](https://colab.research.google.com/github/tuna1710/TikTok-Live-Interactive-Game/blob/main/Chua_Online_TikTok_Live.ipynb)

---

## 📂 Cấu Trúc Thư Mục

```text
co-caro/
├── server.js          # Máy chủ Express & Socket.io + TikTok Live connector
├── caroEngine.js      # Logic bàn cờ 15x15, parse tọa độ & kiểm tra thắng thua
├── mcPhrases.js       # Kho câu bình luận của MC (chọn ngẫu nhiên, không lặp)
├── package.json       # Cấu hình dependencies
├── data/              # Cache âm thanh TTS & cấu hình nhạc nền
└── public/
    ├── index.html     # Giao diện chính phát sóng (9:16)
    ├── admin.html     # Trang quản trị / điều khiển trận đấu, nhạc nền & test MC
    ├── music-engine.js# Bộ phát nhạc nền (synth + mp3)
    └── music/         # Bỏ file nhạc mp3/ogg/wav của bạn vào đây
```
