# 🎮 Kế Hoạch Phát Triển Game: Xả Stress Công Sở (Ném Giấy, Ném Cứt Chim Vào Sếp)

> **Chuẩn hiển thị:** Dọc 9:16 (`1080×1920`) cho TikTok LIVE Studio & OBS Studio  
> **Thư mục dự án:** `games/xa-stress-sep/`

---

## 1. Nghiên Cứu & Định Hướng An Toàn Chính Sách TikTok Live
* **Tâm lý người xem & Động lực tặng quà:**
  * Khác với game đố chữ (tặng quà mở chữ dễ bị người khác nhanh tay cướp đáp án), game ném đồ vào Sếp mang lại **phản hồi cảm xúc tức thì và độc quyền**: *Ai tặng quà → Avatar người đó bay cùng vật phẩm → Bép thẳng vào mặt Sếp → Sếp la oai oái + hiện tên vinh danh ngay lập tức*.
* **Tuân thủ Chính sách Cộng đồng TikTok Live:**
  * Tránh tuyệt đối hình ảnh bạo lực thật, máu me hoặc công kích cá nhân.
  * Định hướng theo phong cách **Hài hước công sở / Hoạt hình (Slapstick Comedy)**: ném máy bay giấy, dép lào, dính cứt chim bồ câu, tạt trà sữa, dội nước đá, kẹp hồ sơ KPI; nhân vật Sếp là **nhân vật hoạt hình hư cấu** (*"Sếp Bụng Bự"*, *"Sếp Hói KPI"*).

---

## 2. Thiết Kế Gameplay & Bảng Quy Đổi Tương Tác (Core Loop)

### A. Tương tác miễn phí (Giữ comment & thả tim để đẩy đề xuất)
1. **Bình luận từ khóa (`giấy`, `nem`, `kpi`, `luong`, `tang ca`...):**
   * Phóng **Máy bay giấy / Cục giấy vo** từ phía dưới màn hình bay vào bàn làm việc của Sếp (có avatar người comment bay theo, cooldown 5–8 giây/người để tránh che màn hình).
   * Sếp tự động bật thoại trêu lại bằng TTS: *"Ai vừa ném giấy đấy? Tăng ca đến 10 giờ đêm nhé!"*
2. **Thả tim (Likes):**
   * Tích thanh **"Triệu Hồi Đàn Chim"** (ví dụ: 100 tim). Khi đầy, một đàn chim bồ câu bay ngang màn hình thả nhẹ vài "bãi" làm Sếp giật mình, trừ một ít HP (giữ tương tác cho người xem miễn phí nhưng sát thương nhỏ để không thay thế quà tặng).
3. **Follow kênh:**
   * Thông báo *"Nhân viên mới nhận việc!"* + tặng miễn phí 1 cú ném **Dép Lào** vào Sếp.

### B. Quà tặng (Chia tầng rõ ràng — "1 xu cũng cực sướng mắt")
| Tầng quà | Mức xu gợi ý | Hành động trong game | Hiệu ứng & Sát thương |
| :--- | :--- | :--- | :--- |
| **Tầng 1 (Mồi 1 xu)** | 1 xu (Hoa hồng, Tim, Kem...) | **Ném Cứt Chim / Trứng Thối** | Bay theo đường cong gắn Avatar người tặng → *Bép!* dính thẳng lên đầu/mặt Sếp (vết bẩn lưu lại 10–15s), Sếp nhăn mặt la oai oái. |
| **Tầng 2 (Combo vừa)** | 5 – 10 xu | **Phi Dép Lào / Tạt Trà Sữa** | Sếp ngã ngửa trên ghế xoay, sao quay vòng vòng trên đầu, trừ mạnh thanh "Chỉ số Bình Tĩnh (HP)". |
| **Tầng 3 (Khuấy động)** | 20 – 99 xu | **Rải Thảm Bồ Câu / Dội Xô Nước Đá** | Mưa cứt chim hoặc xô nước đổ ụp từ trên xuống, Sếp ướt sũng run lập cập, rung màn hình nhẹ. |
| **Tầng 4 (Kết liễu)** | 100+ xu | **Chủ Tịch Xuống Kiểm Tra / Siêu Bom KPI** | Hiệu ứng toàn màn hình 9:16, Sếp bị thổi bay khỏi ghế, trừ lượng lớn HP hoặc **Knock-out ngay lập tức**. |

### C. Cơ chế tạo kịch tính ép ra quà ("Sếp Hồi Máu & Leo Cấp")
* **Thanh "Chỉ số Bình Tĩnh (HP)" của Sếp:** Khi HP tụt xuống **dưới 20%**, Sếp bật chế độ **"Giao thêm KPI để hồi máu"** (đếm ngược 15 giây; nếu không ai tặng quà kết liễu kịp, Sếp hồi lại 30% HP và cười khẩy!).
* **Vòng lặp Leo Cấp Sếp:** Hạ gục Sếp Lv.1 (*Trưởng phòng*) → qua Sếp Lv.2 (*Giám đốc*), Lv.3 (*Phó Tổng*)... HP cao hơn, trang phục & lời thoại gắt hơn.
* **Bảng Vinh Danh:**
  * **Chiến Thần Xả Stress (Top Sát Thương):** Vinh danh 3 người gây sát thương nhiều nhất mỗi màn (danh hiệu *Nhân Viên Ưu Tú*, *Thánh Cà Khịa*...).
  * **Nhà Tài Trợ Cứt Chim (Top Donate):** Gắn khung vàng nổi bật trên màn hình + TTS đọc tên cảm ơn mỗi khi ra đòn.

---

## 3. Kiến Trúc Kỹ Thuật & Cấu Trúc Thư Mục

* **Thư mục dự án:** `games/xa-stress-sep/`
* **Stack:** Node.js, Express, Socket.IO, `tiktok-live-connector` (^2.1.0), `cors`, `dotenv`, HTML5 Canvas + Web Audio API.
* **Cấu trúc tệp:**
  * `package.json`: Khai báo dependencies chuẩn với các game khác trong repo.
  * `server.js`:
    * Quản lý vòng đời Boss (HP, Level, trạng thái `NORMAL` / `RAGE_HEAL` / `KNOCKOUT`), bảng xếp hạng, cooldown comment theo `uniqueId`.
    * Kết nối TikTok Live + proxy `/api/tts` (có MD5 disk-cache) cho giọng Sếp phản hồi & cảm ơn quà.
    * API `/admin/api` (có bảo vệ mật khẩu/PIN qua `.env`) để streamer chỉnh HP Sếp, đổi Boss, hoặc test ném đồ giả lập.
  * `public/index.html` (chuẩn dọc **1080×1920**):
    * Nền văn phòng hoạt hình (bàn làm việc, máy tính, bảng KPI phía sau).
    * **HTML5 Canvas + Vật lý 2D nhẹ:** Vật phẩm (máy bay giấy, cục cứt chim, dép lào, ly trà sữa) bay theo quỹ đạo Parabol kèm Avatar người ném, va chạm trúng Sếp tạo hiệu ứng văng tung tóe, rung màn hình và vết bẩn bám lên người Sếp.
    * **Nhân vật Sếp đa biểu cảm (SVG/Canvas phân lớp):** Đổi biểu cảm theo từng cú đánh (tự tin → nhăn nhó → mặt dính bẩn → choáng váng → ngã ghế).
    * **Âm thanh (SFX + TTS):** Tiếng *bép!* dính cứt chim, tiếng *vút* ném giấy, tiếng *bộp* dép lào, tiếng Sếp kêu la.
  * `public/admin.html`: Bảng điều khiển cho streamer (kết nối kênh TikTok, nút test ném giấy/cứt chim/dép, chỉnh HP, reset bảng xếp hạng).

---

## 4. Lộ Trình Triển Khai

1. **Bước 1 (Backend & Engine):** Tạo `games/xa-stress-sep/server.js`, xử lý trạng thái Sếp (HP, Level, hồi máu ở mốc 20%, bảng xếp hạng), tích hợp `tiktok-live-connector` và `/api/tts`.
2. **Bước 2 (Frontend 9:16 & Vật lý ném đồ):** Xây dựng `public/index.html` với nhân vật Sếp hoạt hình đa trạng thái, hệ thống phóng vật phẩm parabol gắn Avatar, vết bẩn bám trên mặt Sếp và hiệu ứng âm thanh.
3. **Bước 3 (Admin & Nút Test):** Xây dựng `public/admin.html` để test mọi loại quà (1 xu, 5 xu, 100 xu) và comment ngay trên trình duyệt trước khi phát lên TikTok LIVE Studio.
4. **Bước 4 (Kiểm thử thực tế):** Chạy local ở khung `1080×1920` kiểm tra hiệu năng, âm thanh và độ mượt khi nhiều comment/quà cùng lúc.
