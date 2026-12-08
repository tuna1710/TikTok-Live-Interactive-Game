# Nguồn tài sản

- Hình (sảnh, máy bay, nhân viên, khách, cảnh thành phố, 5 bộ đồng phục tiếp viên, bầu trời đường băng): Tạo bằng ComfyUI với mô hình Flux.2 Klein, script `tools/ve.py`, tách nền bằng `tools/cat-nen.py`.
- Đường băng nhìn ngang, khoang máy bay, hộ chiếu, con dấu, băng chuyền, bưu thiếp: Dựng bằng code trong `src/game/`.
- Giọng loa (`public/audio/loa/`): Tạo bằng VieNeu-TTS (giọng Mai Anh), lồng hiệu ứng loa bằng ffmpeg, script `tools/loa-vieneu.py`. Bản tiếng Anh (`en-*.mp3`): Tạo bằng Kokoro-82M (Apache 2.0, giọng af_heart), script `tools/loa-kokoro.py`.
- Nhạc nền lo-fi và tiếng động (chuông, bíp quét vé, tiếng dấu, giấy bay, động cơ): Tạo bằng Web Audio trong `src/game/sfx.ts`, không dùng file âm thanh.
- Giọng đọc tên người xem: Google Translate TTS, gọi lúc chạy, không kèm file nào trong repo.
