# Bộ Kịch Bản Cảm Ơn Mở Rộng (`data/scripts/`)

Bạn có thể tạo thêm bất kỳ file `.json` nào trong thư mục này (hoặc thêm trực tiếp vào `../thank_scripts.json`) để AI sinh thêm kịch bản cảm ơn cho game. Server sẽ tự động gộp tất cả các file `.json` tại đây!

Các key hỗ trợ:
- `follow_with_letters`: Kịch bản cảm ơn khi khán giả Follow và mở chữ cái (`{name}`, `{count}`, `{letters}`)
- `follow_plain`: Kịch bản cảm ơn khi khán giả Follow (`{name}`)
- `gift_gratitude`: Kịch bản biết ơn khi khán giả tặng quà (`{name}`, `{titleName}`)
- `gift_hint_single`: Kịch bản biết ơn khi tặng quà mở 1 chữ cái (`{name}`, `{letter}`)
- `gift_hint_multi`: Kịch bản biết ơn khi tặng quà mở nhiều chữ cái (`{name}`, `{count}`, `{letters}`)
- `quick_thank`: Kịch bản đọc nhanh ở mục **Cảm Ơn Nhanh Top 1 Tặng Quà (hoặc gõ tên khán giả)** (`{name}`, `{titleName}`)
