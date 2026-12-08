# Sân Bay Sky Lounge

![Giao diện game: bản tiếng Việt (trái) và tiếng Anh (phải)](docs/giao-dien.jpg)

Game tương tác cho TikTok LIVE. Người xem vào live là có vé máy bay: avatar xếp hàng ra quầy, tiếp viên đóng dấu hộ chiếu, vali chạy trên băng chuyền, khách nhỏ xíu leo thang lên máy bay ngoài cửa kính. Đủ 50 ghế hoặc hết giờ thì vào khoang xếp chỗ, máy bay chạy đà cất cánh trên đường băng, hạ cánh bằng một tấm bưu thiếp. Xong lại mở cổng đi thành phố khác.

Có 2 thứ tiếng, chọn ở trang điều khiển trước khi live:

- **Tiếng Việt:** 30 thành phố khắp thế giới, giọng loa tiếng Việt.
- **Tiếng Anh:** 50 thành phố lớn nước ngoài, chữ trên màn hình và giọng loa tiếng Anh.

Tiếp viên có 5 bộ đồng phục, mỗi chuyến thay 1 bộ, dùng cho cả 2 bản.

Màn hình dọc 1080×1920, chạy trên web, đưa lên live bằng nguồn Link của TikTok LIVE Studio. Game miễn phí, không thu tiền.

## Cách chơi

- **Vào live là có vé:** Ai vào phòng live là được xếp hàng làn Phổ Thông. Thả tim, theo dõi kênh cũng được xếp hàng.
- **Bình luận để lên trước:** Bình luận bất kỳ là đứng lên đầu hàng. Chỉ tính một lần, bình luận nhiều không hơn ai.
- **Qua quầy:** Mỗi khách hiện hộ chiếu (ảnh là avatar, có tên), tiếp viên cầm dấu đập xuống "XUẤT CẢNH". Vali chạy trên băng chuyền phía dưới.
- **Mỗi người một ghế mỗi chuyến.** Ai tương tác trong 5 phút gần nhất tự có vé chuyến sau.
- **Cất cánh:** Đủ 50 ghế hoặc hết 75 giây. Avatar bay vào từng ghế trong khoang (Thương Gia, Phổ Thông Đặc Biệt, Phổ Thông), loa nhắc thắt dây an toàn và chuyển điện thoại sang chế độ máy bay, rồi máy bay cất cánh.
- **Hạ cánh:** Bưu thiếp thành phố hiện 3 hành khách nổi bật của chuyến, kèm nhiệt độ và thời tiết thật lúc đó (lấy từ Open-Meteo). Mạng lỗi thì bỏ qua phần thời tiết.
- **Loa sân bay:** Lúc rảnh ở sảnh, loa đọc 12 câu thông báo hàng không thu sẵn (chuẩn bị giấy tờ, kiểm tra an ninh, chất lỏng, pin sạc dự phòng…), xoay vòng.
- **Thả tim:** Cả phòng đủ 500 tim là có mưa bưu thiếp. Đang bay thì để dành, về sảnh mới mưa.

## Giọng đọc

- **Câu loa sân bay** (mở cổng, gọi lần cuối, cất cánh, hạ cánh, tiếp viên): File thu sẵn giọng nữ trong `public/audio/loa/`, tạo bằng VieNeu-TTS rồi lồng hiệu ứng loa bằng ffmpeg (`tools/loa-vieneu.py`).
- **Bản tiếng Anh:** Câu loa thu sẵn tên `en-*.mp3`, tạo bằng Kokoro (giọng nữ af_heart) cùng hiệu ứng loa (`tools/loa-kokoro.py`).
- **Câu có tên người xem:** Giọng Google đọc lúc chạy. Đông thì gộp thành một câu ("chào bạn A, bạn B, bạn C và 37 bạn nữa"). Loa luôn được đọc trước, câu chào chờ lâu thì bỏ.
- Không bao giờ đọc nguyên văn comment. Tên lạ, tên bậy được đổi thành "bạn".

## Chạy

1. Cài [Node.js](https://nodejs.org) bản LTS (một lần).
2. Bấm đúp `BAT-LIVE.bat`. Lần đầu tự cài thư viện 1–2 phút, xong tự mở trang điều khiển `http://localhost:3520`.
3. Ở trang điều khiển, mục **Thứ tiếng**, bấm Tiếng Việt hoặc English. Game nhớ lựa chọn cho lần sau. Đổi giữa chừng thì trang stage tải lại, chuyến đang bay bị xoá.
4. TikTok LIVE Studio: Thêm nguồn **Link** `http://lvh.me:3520/?view=stage`, kích thước 1080 × 1920. Cả 2 thứ tiếng dùng chung link này.
5. Bấm phát trực tiếp, nhập username vào trang điều khiển, bấm Kết nối.

Chưa live mà muốn thử: Dùng các nút **Giả lập** và **Live tự động** ở trang điều khiển. Trên trang stage, phím `D` bật bảng giả lập, phím `M` tắt bật âm thanh.

Giữ cửa sổ BAT mở suốt buổi live. Chỉ trang stage phát tiếng. Đừng mở link `?view=stage` ở chỗ khác khi đang live, sẽ bị 2 giọng.

## Lưu ý trước khi dùng

- Game đọc comment qua thư viện `tiktok-live-connector`, **không phải công cụ chính thức của TikTok**. Dùng nó có thể trái điều khoản TikTok và có rủi ro bị khoá tài khoản. Bạn tự chịu rủi ro này, nên thử bằng tài khoản phụ trước.
- Ai tặng quà thì hiện vé vàng "Cảm ơn quà tặng" và được gọi tên cảm ơn. Game không đọc và không hiện tên quà hay số xu, nhưng người tặng được đi làn Thương Gia và xếp cao hơn trong 3 hành khách nổi bật. TikTok có thể coi việc quà mang lại lợi thế trong game là trái luật LIVE. Ghi chú luật đã tra nằm trong `LUAT-TIKTOK.md`.
- Game chỉ hiện tên và avatar công khai trong lúc live, không lưu lại dữ liệu người xem.
- Thông tin trên chỉ để tham khảo, không phải tư vấn pháp lý.

## Giấy phép

Mã nguồn: MIT. Hình và giọng loa tự tạo: CC BY 4.0. Nguồn ghi trong `CREDITS.md`.
