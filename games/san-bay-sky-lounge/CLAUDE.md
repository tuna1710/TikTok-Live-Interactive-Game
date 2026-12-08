# Sân Bay Sky Lounge: ghi chú cho Claude

> Luật chung ở `E:\01_Projects\Game-Project\VibeCode\CLAUDE.md`. Luật TikTok đã tra: `LUAT-TIKTOK.md`.

## Ý tưởng

Sảnh check-in sân bay, màn dọc 1080×1920, 30 thành phố khắp thế giới (`src/data/destinations.json`). Người xem vào live là có vé, đi bộ xếp hàng lên quầy; quầy làm thủ tục, vali chạy trên băng truyền, khách nhỏ xíu đi lên thang máy bay ngoài cửa kính. Đủ 50 ghế hoặc hết 75 giây: cảnh khoang máy bay (avatar bay vào từng ghế, 9 giây) → cảnh đường băng nhìn ngang, máy bay chạy đà cất cánh (7 giây) → bưu thiếp hạ cánh hiện Top 3 (8 giây). Xong lăn sang thành phố kế tiếp.

## Luật chơi

- Vào live (sự kiện người vào phòng) = được xếp hàng Phổ Thông. Thả tim, follow cũng được xếp hàng.
- Bình luận bất kỳ = đứng lên trước (tính 1 lần, spam không hơn ai).
- Mỗi người 1 ghế / chuyến. Ai tương tác trong 5 phút gần nhất tự có vé chuyến sau.
- Tim: cả phòng đủ 500 tim = mưa bưu thiếp. Tim cũng tính để xếp Top 3.
- Quà (từ 7/12): vé vàng "💝 CẢM ƠN QUÀ TẶNG" đè mọi cảnh + giọng cảm ơn gọi tên. Không đọc, không hiện tên quà/số xu. Người tặng đi thảm đỏ Thương Gia, được xếp trên trong Top. Quà ≥ 99 xu cũng làm mưa bưu thiếp.
- Top 3 trên bưu thiếp: quà > tim > bình luận > ai lên trước.

## File của game này

- `src/game/config.ts`: thành phố, số liệu, mọi câu đọc / chữ trên màn hình.
- `src/game/useGame.ts`: luật chơi + nhịp 3 pha BOARDING → TAKEOFF → ARRIVAL.
- `src/game/GameStage.tsx`: màn hình (bảng lật, dải thông báo, cửa kính + máy bay, quầy, băng truyền, 2 làn, bưu thiếp).
- `src/game/parts.tsx`: ảnh đại diện, bảng lật chữ, mưa bưu thiếp, nút giả lập, ô ẩn tên.
- `src/game/sfx.ts`: chuông, bíp, giấy bay, động cơ, nhạc nền lo-fi (Web Audio, tự giảm khi giọng đọc).
- `tools/ve.py`: vẽ ảnh bằng ComfyUI (Flux.2 Klein, dùng `dai-dao-pk/tools/comfy-ve.py`), ra `anh-goc/` (không commit).
- `tools/cat-nen.py`: chọn bản đẹp + tách nền hồng → `public/assets/`. Đổi bản: sửa bảng `CHON`.

## Giọng loa thu sẵn

- Câu loa cố định (mở cổng, gọi lần cuối, cất cánh, hạ cánh, mưa bưu thiếp) phát file `public/audio/loa/<tên>.mp3` nếu có, thiếu thì giọng máy đọc. Danh sách 23 file + lời: `public/audio/loa/KICH-BAN-THU-AM.md`.
- Vì vậy số chuyến và cổng cố định theo thành phố (`DESTINATIONS` trong config.ts). Đổi số chuyến/cổng thì phải thu lại file đó.
- `src/live/voice.ts` có thêm: đoạn bắt đầu bằng `@` = phát file (vd `'@/audio/loa/cat-canh.mp3'`). Chưa chép về `_base`.

## Phím trên trang stage

- `D`: bật/tắt bảng giả lập. `M`: tắt/bật nhạc + tiếng.

## Quyết định của chủ kênh

- 6/12/2026: giữ nhận quà nhưng không đọc, không hiện chữ quà trên màn hình. (Đã báo rủi ro: quà có tác dụng trong game, dù giấu, vẫn có thể bị TikTok coi là đổi quà lấy lợi ích. Xem `LUAT-TIKTOK.md` mục 2.)
- 6/12/2026: vào live là lên máy bay, gõ `me` được ưu tiên.
- 6/12/2026: 1 màn dọc theo mẫu Kent gửi; cảnh lên máy bay và cất cánh nằm ngay trong cửa kính (bỏ màn khoang máy bay riêng). Có băng truyền hành lý sau quầy.
- 6/12/2026: giọng loa dùng hướng B: thu sẵn mp3 cho câu cố định, câu có tên người xem vẫn giọng máy.
- 6/12/2026: câu loa cố định tạo bằng VieNeu-TTS (Mai Anh = loa nữ, Minh Đức = cơ trưởng) + hiệu ứng loa ffmpeg, script `tools/loa-vieneu.py`. Chữ "live" viết "lai" để máy đọc đúng.
- 6/12/2026 (sau): bỏ gõ `me` vì bị spam, đổi thành bình luận bất kỳ là được lên trước.
- 6/12/2026 (sau): giọng loa 100% nữ (cả cơ trưởng), câu tiếp viên cũng dùng giọng loa thu sẵn. Câu tương tác có tên người xem đọc bằng Google TTS (`G:` trong config, server `/api/tts?v=g`). Nút chọn giọng nam/nữ ở trang điều khiển không còn tác dụng với game này.
- 6/12/2026 (sau): thêm lên 30 thành phố; thêm lại cảnh khoang xếp ghế + cảnh cất cánh trên đường băng (đường băng nhìn ngang dựng bằng code, trời lấy từ ảnh ComfyUI duong-bang).
- 6/12/2026 (sau): cảnh khoang có câu loa thắt dây an toàn + chuyển điện thoại sang chế độ máy bay. Mỗi khách qua quầy hiện hộ chiếu mô phỏng (avatar + tên) và đóng dấu đỏ "XUẤT CẢNH". Tiếp viên luôn xưng "quý khách" ("Chúc quý khách thượng lộ bình an!"). Câu tương tác có nhiều biến thể, chọn ngẫu nhiên cho đỡ lặp.
- 6/12/2026 (sau): live đông 200–300 người: chào gộp ("A, B, C và N bạn nữa"), loa luôn được ưu tiên. Câu loa xoá câu chào đang chờ; đang có loa chờ đọc hoặc đang ở cảnh khoang/đường băng/bưu thiếp thì hoãn chào. Cảm ơn theo dõi chỉ đọc khi giọng rảnh. Tốc độ giọng chỉnh bằng thanh kéo ở trang điều khiển (áp cho giọng Google; file loa thu sẵn giữ nguyên).
- 6/12/2026 (sau): đóng dấu hộ chiếu có tay tiếp viên cầm con dấu gỗ đập xuống, hộ chiếu rung + vòng bụi mực, tiếng "cộp" khớp lúc chạm (0,42 giây). Băng chuyền hành lý dời xuống sát đáy màn hình (góc chat TikTok, Kent đồng ý) cho khỏi đè cô tiếp viên.
- 6/12/2026 (sau): game ghim cổng 3520 (`set PORT=3520` trong BAT-LIVE.bat). Link LIVE Studio: `http://lvh.me:3520/?view=stage`, trang điều khiển `http://localhost:3520/`.
- 7/12/2026: bỏ "quà âm thầm". Ai tặng quà: vé vàng "💝 CẢM ƠN QUÀ TẶNG" hiện đè mọi cảnh (cả khoang, đường băng, bưu thiếp) + giọng Google cảm ơn gọi tên (không đọc tên quà, số xu). Mỗi người 30 giây cảm ơn 1 lần, quà ≥ 99 xu lần nào cũng cảm ơn.
- 7/12/2026: thêm 12 câu loa hàng không thu sẵn (`thong-bao-1..12`, lời ở `tools/loa-vieneu.py` + `GAME.paLines`), phát ở sảnh khi giọng rảnh, ~40 giây 1 câu, xoay vòng.
- 7/12/2026: hạ cánh đọc nhiệt độ + thời tiết thật (Open-Meteo, `src/game/weather.ts`, toạ độ trong destinations.json) kèm lời chúc theo trời nóng/lạnh/mưa, bưu thiếp hiện "🌡 25°C · Trời nhiều mây". Lấy không được thì bỏ câu, không đoán.
- 7/12/2026: hạ cánh thêm câu chúc riêng từng thành phố (món ăn / chỗ nổi tiếng, field `chuc` trong destinations.json, file `chuc-<slug>` giọng loa). Thứ tự: chào mừng → chúc → thời tiết → cảm ơn Top 3, đều ưu tiên. Bưu thiếp kéo lên 16 giây cho đủ lời.
- 7/12/2026: bản tiếng Anh ở nhánh `tieng-anh` (thư mục `san-bay-sky-lounge-en`). Cùng ngày (sau) Kent cho gộp vào nhánh chính và đẩy GitHub: 1 repo 2 bản, `BAT-LIVE.bat` = Việt, `BAT-LIVE-EN.bat` = Anh, 5 bộ đồng phục dùng chung. Mỗi buổi 1 thứ tiếng: bấm `BAT-LIVE-EN.bat` (cổng 3530, `VITE_LANG=en`) là ra tiếng Anh. 50 thành phố nước ngoài ở `src/data/destinations-en.json`, chữ ở `GAME_EN` trong config.ts + `L()` trong `src/game/lang.ts`. Giọng tương tác `E:` = Google tiếng Anh (server `v=ge`); câu loa sẽ là file `en-<tên>.mp3` giọng Kokoro nữ, thiếu file thì Google đọc. Thành phố chưa có ảnh thì tạm lấy trời đường băng.
- 7/12/2026: tiếp viên 5 bộ đồng phục, mỗi chuyến 1 bộ (`nv-nu-1..5`, `nv-nam-1..5`), thiếu ảnh thì dùng bộ gốc.
- 7/12/2026 (sau): đã vẽ 29 cảnh thành phố mới + 4 bộ đồng phục (đỏ đô, xanh lá, xanh da trời có mũ, nữ áo dài đỏ / nam vest trắng), vẽ bằng ảnh gốc làm tham chiếu nên giữ đúng mặt. Đã thu 218 câu loa tiếng Anh `en-*.mp3` (Kokoro af_heart, `tools/loa-kokoro.py`), Whisper nghe lại ổn; tên bản xứ (Gyeongbokgung, Souq Waqif…) đọc giọng Mỹ.
- 7/12/2026 (sau nữa): 2 thứ tiếng chung 1 link (cổng 3520). Chọn ở trang điều khiển (nút Thứ tiếng), server lưu `lang` trong settings.json và ghi `window.__LANG` vào trang; đổi tiếng thì mọi trang tải lại. Bỏ `BAT-LIVE-EN.bat`. Ảnh README: `docs/giao-dien.jpg`.
