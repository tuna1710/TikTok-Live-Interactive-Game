# Giọng loa thu sẵn

Toàn bộ file mp3 ở đây tạo bằng VieNeu-TTS, giọng nữ Mai Anh, có lồng hiệu ứng loa sân bay. Lời từng câu nằm trong `tools/loa-vieneu.py`, danh sách thành phố trong `src/data/destinations.json`.

- `mo-cong-<thành phố>.mp3`: mở cổng (30 file)
- `goi-cuoi-<thành phố>.mp3`: gọi lần cuối (30 file)
- `ha-canh-<thành phố>.mp3`: hạ cánh, đọc giọng nữ luôn (30 file)
- `cat-canh.mp3`, `mua-buu-thiep.mp3`, `tiep-vien-1..4.mp3`

Tạo lại hết: `E:_AI\VieNeu-TTS\.venv\Scripts\python.exe tools/loa-vieneu.py`. Chỉ tạo file còn thiếu: thêm `--thieu`.
Muốn thay bằng giọng người thật thì thu đè đúng tên file.
