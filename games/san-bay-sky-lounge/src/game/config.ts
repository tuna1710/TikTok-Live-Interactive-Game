// =====================================================
//  CẤU HÌNH GAME "SÂN BAY SKY LOUNGE" - sửa nhỏ thì sửa file này
//  Giọng: câu loa / tiếp viên / cơ trưởng = file thu sẵn giọng nữ (public/audio/loa, tools/loa-vieneu.py),
//  câu dưới đây chỉ là dự phòng khi thiếu file. Câu tương tác có tên người xem = `G:` giọng Google. `|` tách đoạn.
//  Luật kênh: quà vẫn nhận nhưng KHÔNG đọc tên quà, KHÔNG hiện chữ quà, KHÔNG kêu gọi tặng quà.
// =====================================================

import DATA from '../data/destinations.json';
import DATA_EN from '../data/destinations-en.json';
import { EN } from './lang';

// chọn ngẫu nhiên 1 câu: đọc mãi 1 câu nghe như máy
const any = (xs: string[]) => xs[Math.floor(Math.random() * xs.length)];

/** 30 thành phố, sửa ở src/data/destinations.json (script vẽ ảnh + tạo giọng loa cũng đọc file này) */
export interface Destination {
  slug: string; // tên file ảnh + file thu âm
  city: string; // chữ trên bảng lật (IN HOA)
  doc: string; // cách đọc
  code: string; // mã sân bay
  flight: string; // số chuyến cố định theo thành phố, để câu loa thu sẵn khớp màn hình
  gate: string;
  lat: number; // toạ độ, để lấy thời tiết thật lúc hạ cánh
  lon: number;
  chuc: string; // câu chúc lúc hạ cánh (file thu sẵn chuc-<slug>), viết theo cách đọc
}

// bản tiếng Anh: 50 thành phố nước ngoài (src/data/destinations-en.json)
export const DESTINATIONS: Destination[] = EN ? DATA_EN : DATA;

export const imageOf = (d: Destination) => `/assets/canh/${d.slug}.webp`;

const GAME_VI = {
  title: 'SÂN BAY SKY LOUNGE',
  defaultChannelName: 'Sky Lounge',
  voice: 'G' as const, // câu tương tác đọc bằng Google

  // ---------- Vòng chơi ----------
  seats: 50,
  boardingSeconds: 75, // hết giờ thì cất cánh dù chưa đủ khách (live vắng không bị kẹt)
  seatingSeconds: 11, // cảnh khách bay vào ghế trong khoang
  takeoffSeconds: 7, // cảnh máy bay chạy đà trên đường băng
  arrivalSeconds: 16, // đủ cho: chào mừng + chúc theo thành phố + thời tiết + cảm ơn Top 3
  boardEveryMs: 1300, // quầy làm thủ tục 1 khách mỗi 1,3 giây
  finalCallAt: 36, // từ 36/50 khách hoặc còn 20 giây thì "GỌI LẦN CUỐI"
  finalCallSecondsLeft: 20,
  // Ai tương tác trong 5 phút gần nhất thì tự được xếp hàng cho chuyến sau
  activeWindowMs: 5 * 60_000,

  // Bình luận bất kỳ = được lên trước (chỉ tính 1 lần, spam cũng không hơn ai)

  // ---------- Tim ----------
  likesPerRain: 500, // cả phòng thả đủ 500 tim thì mưa bưu thiếp
  // Quà to (tính âm thầm, không hiện, không đọc) cũng làm mưa bưu thiếp
  bigGiftCoins: 99,

  // ---------- Chữ trên màn hình ----------
  ecoHint: 'Vào live là có vé',
  ecoHint2: 'Bình luận để lên trước',
  bizHint: 'Hành khách đặc biệt',
  bizHint2: 'Thả tim để nâng hạng',

  staffBubbles: [
    'Xin mời quý khách tiếp theo!',
    'Quý khách cho em xem vé nhé!',
    'Chào mừng quý khách lên máy bay!',
    'Chúc quý khách bay vui vẻ!',
    'Xong rồi, mời quý khách qua cổng!',
    'Chúc quý khách thượng lộ bình an!',
  ],

  // ---------- Giọng đọc ----------
  // f = mã chuyến (SL 427), city = tên đọc, gate = cổng
  lineGateOpen: (f: string, city: string, gate: string) =>
    `F: Xin chú ý. Chuyến bay ${f} đi ${city} đang mở cổng tại cửa ${gate}. | Quý khách vào live là có vé, bình luận để lên máy bay trước nha.`,
  lineFinalCall: (f: string, city: string, gate: string) =>
    `F: Thông báo gọi lần cuối cho chuyến bay ${f} đi ${city}. Quý khách vui lòng di chuyển ngay tới cửa ${gate}.`,
  lineTakeoff:
    'F: Kính thưa quý khách, chuyến bay chuẩn bị cất cánh. Quý khách vui lòng thắt dây an toàn, dựng thẳng lưng ghế và chuyển điện thoại sang chế độ máy bay. Xin cảm ơn.',
  // thời tiết thật lúc hạ cánh (Open-Meteo); lấy không được thì bỏ câu, không đoán
  lineWeather: (city: string, temp: number, sky: string) => {
    const wish =
      sky.includes('mưa') || sky.includes('dông')
        ? 'Quý khách nhớ mang theo ô nha.'
        : temp >= 30
          ? 'Trời khá nóng, quý khách nhớ uống đủ nước nha.'
          : temp <= 12
            ? 'Trời lạnh, quý khách nhớ mặc ấm nha.'
            : 'Chúc quý khách có chuyến đi thật vui.';
    return `G: Nhiệt độ ngoài trời tại ${city} hiện là ${temp} độ C, ${sky}. ${wish}`;
  },
  lineArrival: (city: string) => `F: Kính thưa quý khách, chào mừng quý khách đã đến với ${city}.`,
  // Đọc tên 3 hành khách nổi bật (danh dự, không nói lý do)
  lineTop: (names: string) =>
    any([
      `G: Chuyến này có ${names} đi cùng, cảm ơn cả nhà nha.`,
      `G: Cảm ơn ${names} đã bay chuyến này cùng sân bay nha.`,
      `G: Chuyến này vui nhất là có ${names}. Hẹn cả nhà chuyến sau nha.`,
    ]),

  greetEveryMs: 7000,
  namesPerGreeting: 3,
  greeting: (names: string, city: string, more = 0) => {
    const who = more > 0 ? `${names} và ${more} bạn nữa` : names;
    return any([
      `G: Chào ${who}, vé đi ${city} có rồi nha.`,
      `G: ${who} vào rồi kìa, ra cổng đi ${city} thôi.`,
      `G: Hành khách mới: ${who}. Chuyến này đi ${city} nha.`,
      `G: Ơ, ${who} tới rồi. Vé đi ${city} đây, cầm lấy nha.`,
    ]);
  },
  staffLines: [
    'F: Xin mời quý khách tiếp theo!',
    'F: Chúc quý khách bay vui vẻ!',
    'F: Chúc quý khách thượng lộ bình an!',
    'F: Xong rồi, mời quý khách qua cổng!',
  ],
  staffLineEveryMs: 20_000,
  rainLine: 'F: ^Mưa bưu thiếp! | Cảm ơn cả nhà thả tim nha.',

  // cảm ơn quà: gọi tên người tặng, không đọc tên quà / số xu
  thankGift: (name: string) => {
    const who = name === 'bạn' ? 'bạn' : `bạn ${name}`;
    return any([
      `G: Cảm ơn ${who} đã tặng quà nha! Mời ${who} lên khoang Thương Gia.`,
      `G: Ôi, cảm ơn ${who} nhiều nha! Ghế Thương Gia đã sẵn sàng.`,
      `G: Cảm ơn ${who} đã tặng quà, chúc ${who} chuyến bay thật vui!`,
    ]);
  },
  thankFollow: (name: string, kenh: string) =>
    any([`G: ${kenh} cảm ơn bạn ${name} đã theo dõi kênh nha.`, `G: ${name} vừa theo dõi kênh, cảm ơn bạn nhiều nha.`]),

  shareReminderEveryMs: 5 * 60_000,
  shareLines: [
    'G: Thấy vui thì chia sẻ live cho bạn bè, rủ thêm người đi chung chuyến nha.',
    'G: Máy bay còn ghế trống đó, chia sẻ live rủ bạn bè lên cùng nha.',
    'G: Thêm người là thêm vui, cả nhà chia sẻ live giúp sân bay nhé.',
  ],

  // câu loa hàng không, file thu sẵn thong-bao-1..12 (lời gốc ở tools/loa-vieneu.py); phát lúc rảnh ở sảnh, xoay vòng
  paEveryMs: 40_000,
  paLines: [
    'F: Trước khi lên máy bay, quý khách vui lòng chuẩn bị sẵn thẻ lên máy bay và giấy tờ tùy thân.',
    'F: Quý khách đã làm thủ tục vui lòng di chuyển tới khu vực kiểm tra an ninh.',
    'F: Khi qua cửa an ninh, quý khách vui lòng bỏ điện thoại, máy tính xách tay và đồ kim loại vào khay.',
    'F: Chất lỏng trong hành lý xách tay không quá một trăm mi li lít mỗi chai, và đựng trong túi trong suốt.',
    'F: Pin sạc dự phòng phải để trong hành lý xách tay, không được để trong hành lý ký gửi.',
    'F: Quý khách vui lòng không để hành lý mà không có người trông coi trong nhà ga.',
    'F: Nhà ga không hút thuốc, kể cả thuốc lá điện tử. Xin cảm ơn quý khách đã hợp tác.',
    'F: Quý khách đi cùng trẻ nhỏ, người cao tuổi hoặc cần hỗ trợ, vui lòng báo nhân viên tại quầy để được lên máy bay trước.',
    'F: Hành lý xách tay vui lòng đặt gọn trong khoang hành lý phía trên, hoặc dưới ghế ngồi phía trước.',
    'F: Cửa lên máy bay sẽ đóng trước giờ khởi hành. Quý khách vui lòng có mặt tại cửa đúng giờ.',
    'F: Quý khách vui lòng kiểm tra lại tư trang trước khi rời khu vực chờ.',
    'F: Thẻ lên máy bay của quý khách có ghi số ghế và cửa ra máy bay, vui lòng theo dõi bảng thông tin chuyến bay.',
  ],

  idleAfterMs: 60_000,
  idleLines: [
    'G: Ai mới vào là có vé luôn rồi nha. Bình luận một câu là được lên trước.',
    'G: Cả nhà thả tim cho đầy thanh, đủ năm trăm tim là có mưa bưu thiếp.',
    'G: Ở lại xem chuyến sau đi đâu nha, ba mươi thành phố lận.',
    'G: Ai muốn ngồi khoang trên thì thả tim nhiều vào, tim càng nhiều ghế càng xịn.',
  ],

  // ---------- Âm thanh (0..1) ----------
  volume: { bgm: 0.35, sfx: 0.6 },
};

// ---------- Bản tiếng Anh: chỉ ghi câu chữ khác, số liệu dùng chung ở trên ----------
// E: = giọng Google tiếng Anh. Câu loa có file en-<tên>.mp3 (Kokoro) thì phát file, câu E: ở đây là dự phòng.
const GAME_EN: Partial<typeof GAME_VI> = {
  ecoHint: 'Join = get a ticket',
  ecoHint2: 'Comment = board first',
  bizHint: 'Special passengers',
  bizHint2: 'Likes = upgrade',
  staffBubbles: [
    'Next passenger, please!',
    'Boarding pass, please!',
    'Welcome aboard!',
    'Have a lovely flight!',
    'All set, this way please!',
    'Safe travels!',
  ],
  lineGateOpen: (f, city, gate) =>
    `E: Attention please. Flight ${f} to ${city} is now boarding at gate ${gate}. | Join the live to get your ticket, and drop a comment to board first.`,
  lineFinalCall: (f, city, gate) =>
    `E: Final call for flight ${f} to ${city}. Passengers, please proceed to gate ${gate} immediately.`,
  lineTakeoff:
    'E: Ladies and gentlemen, we are preparing for takeoff. Please fasten your seatbelt, return your seat to the upright position, and switch your phone to airplane mode. Thank you.',
  lineWeather: (city, temp, sky) => {
    const wish = /rain|drizzle|thunder/.test(sky)
      ? "Don't forget your umbrella."
      : temp >= 30
        ? "It's hot out there, so stay hydrated."
        : temp <= 12
          ? "It's chilly, so bundle up."
          : 'Enjoy your trip!';
    return `E: The current temperature in ${city} is ${temp} degrees Celsius, with ${sky}. ${wish}`;
  },
  lineArrival: (city) => `E: Ladies and gentlemen, welcome to ${city}.`,
  lineTop: (names) =>
    any([
      `E: Big thanks to ${names} for flying with us today.`,
      `E: ${names}, thanks for joining this flight!`,
      `E: This flight was extra fun with ${names}. See you all on the next one!`,
    ]),
  greeting: (names, city, more = 0) => {
    const who = more > 0 ? `${names} and ${more} others` : names;
    return any([
      `E: Hi ${who}, your ticket to ${city} is ready!`,
      `E: Welcome ${who}! Let's head to the gate for ${city}.`,
      `E: New passengers: ${who}. This flight goes to ${city}.`,
      `E: Look who made it, ${who}! Here's your ticket to ${city}.`,
    ]);
  },
  staffLines: ['E: Next passenger, please!', 'E: Have a lovely flight!', 'E: Safe travels!', 'E: All set, this way please!'],
  rainLine: 'E: ^Postcard shower! | Thanks for all the likes, everyone.',
  thankGift: (name) => {
    const who = name === 'bạn' ? 'friend' : name;
    return any([
      `E: Thank you so much for the gift, ${who}! Your business class seat is ready.`,
      `E: Wow, thank you ${who}! Please step into business class.`,
      `E: Thanks for the gift, ${who}. Have an amazing flight!`,
    ]);
  },
  thankFollow: (name, kenh) => any([`E: Thanks for following ${kenh}, ${name}!`, `E: ${name} just followed. Thank you so much!`]),
  shareLines: [
    'E: Having fun? Share the live and bring your friends along for the ride.',
    'E: There are still empty seats. Share the live and invite a friend!',
    'E: The more the merrier. Share the live and help us fill the plane!',
  ],
  paLines: [
    'E: Before boarding, please have your boarding pass and ID ready.',
    'E: Passengers who have checked in, please proceed to the security checkpoint.',
    'E: At security, please place your phone, laptop and any metal items in the tray.',
    'E: Liquids in your carry-on must be no more than one hundred milliliters per bottle, packed in a clear bag.',
    'E: Power banks must stay in your carry-on, not in checked luggage.',
    'E: Please do not leave your bags unattended anywhere in the terminal.',
    'E: This is a no-smoking terminal, including e-cigarettes. Thank you for your cooperation.',
    'E: Passengers traveling with small children, elderly passengers, or anyone needing assistance, please let our staff know so you can board first.',
    'E: Please store your carry-on in the overhead bin or under the seat in front of you.',
    'E: Boarding gates close before departure. Please be at your gate on time.',
    'E: Please make sure you have all your belongings before leaving the waiting area.',
    'E: Your boarding pass shows your seat and gate number. Please keep an eye on the flight information screens.',
  ],
  idleLines: [
    "E: Just joined? You've already got a ticket. Drop one comment to board first.",
    'E: Keep the likes coming. Five hundred likes means a postcard shower!',
    'E: Stick around and see where the next flight goes. Fifty cities to visit!',
    'E: Want a better seat? Send more likes, the more likes, the better the seat.',
  ],
};

export const GAME = EN ? { ...GAME_VI, ...GAME_EN } : GAME_VI;
