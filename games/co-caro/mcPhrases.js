'use strict';

/**
 * Kho câu bình luận của MC AI.
 * Mỗi tình huống có nhiều câu biến thể. pick() dùng "túi xáo trộn" (shuffle bag):
 * đi hết một lượt tất cả câu rồi mới xáo lại, và câu đầu của lượt mới không bao giờ
 * trùng với câu cuối của lượt trước -> không bị lặp lại câu vừa nói.
 *
 * Biến dùng trong câu: {name} {label} {next} {opp} {streak} {seconds} {count} {gift} {names} {n}
 */

const PHRASES = {
  // ---- Nước đi thường ----
  move: [
    '{name} đánh ô {label}.',
    '{name} đặt quân xuống ô {label}.',
    'Nước cờ của {name} dừng tại {label}.',
    '{name} chọn ô {label}, một nước đi khá điềm đạm.',
    'Quân cờ của {name} đáp xuống {label}.',
    '{name} ra quân tại {label}.',
    'Tại {label}, {name} vừa hạ một quân.',
    '{name} thong thả đi vào ô {label}.',
    '{name} đánh {label}. Thế cờ tiếp tục căng dần!',
    'Ô {label} đã có chủ, {name} vừa đi xong.',
  ],
  threatFour: [
    '{name} vừa tạo thế uy hiếp bốn nước tại {label}!',
    'Nguy rồi! {name} đã xếp được bốn quân tại {label}, đối thủ phải chặn ngay!',
    'Bốn quân thẳng hàng! {name} đánh {label} khiến đối thủ toát mồ hôi!',
    'Báo động đỏ! {name} chỉ còn một nước nữa là thắng, ô {label}!',
    '{name} tung đòn sát thủ tại {label}, đối phương mau chặn lại!',
    'Căng thẳng tột độ! {name} dồn ép bốn nước tại {label}!',
  ],
  threatThree: [
    '{name} mở thế ba nước tấn công tại {label}!',
    'Ba quân liền mạch! {name} đang lấn lướt ở ô {label}.',
    '{name} vừa dựng thế ba rất đẹp tại {label}.',
    'Thế trận bắt đầu nóng lên, {name} có ba quân thẳng hàng tại {label}!',
    '{name} tạo áp lực lớn với nước đi {label}.',
    'Cẩn thận nhé! {name} đang bày thế ba ở {label}.',
  ],
  clutchBlock: [
    '{name} có nước chặn đứng đối thủ cực hay tại {label}!',
    'Phòng thủ xuất sắc! {name} chặn đúng chỗ hiểm {label}!',
    'Chặn kịp thời! {name} dập tắt đòn tấn công bằng nước {label}.',
    '{name} hóa giải nguy hiểm tại {label}, quá bình tĩnh!',
    'Một nước chặn đáng giá ngàn vàng của {name} tại {label}!',
    'Hay lắm! {name} bịt đường tấn công của đối thủ tại {label}.',
  ],
  autoMove: [
    'Hết giờ! Hệ thống đánh hộ {name} tại ô {label}.',
    '{name} chậm quá nên hệ thống đánh giúp tại {label}.',
    'Không kịp nghĩ, hệ thống đánh thay {name} vào ô {label}.',
    'Quá thời gian, nước cờ {label} được đánh hộ {name}.',
    '{name} ơi, hệ thống phải đánh hộ tại {label} rồi nhé!',
  ],
  turnTail: [
    ' Lượt của {next}.',
    ' Đến lượt {next} nào.',
    ' Mời {next} ra chiêu.',
    ' {next}, tới lượt bạn!',
    ' Bây giờ là lượt {next}.',
    ' {next} suy nghĩ nhanh nhé.',
    ' Chờ nước đi của {next}.',
  ],

  // ---- Thời gian ----
  fiveSeconds: [
    'Chỉ còn 5 giây cho {name}! Nhanh tay lên nào!',
    '{name} ơi, 5 giây cuối cùng thôi!',
    'Đồng hồ sắp hết rồi, {name} đánh ngay đi!',
    'Còn 5 giây! {name} đừng để bị hết giờ nhé!',
    'Thời gian cạn dần, {name} chốt nước cờ đi nào!',
  ],
  grace: [
    'Hết {seconds} giây! {name} được gia hạn thêm {grace} giây cuối!',
    '{name} đã hết giờ, cho thêm {grace} giây cuối cùng nhé!',
    'Gia hạn {grace} giây cho {name}, đây là cơ hội cuối!',
    'Hết giờ lần một! {name} còn {grace} giây để đánh nước cờ!',
  ],
  timeoutLose: [
    '{name} bị xử thua do quá giờ 2 lần! {opp} giành chiến thắng!',
    'Quá giờ hai lần, {name} bị loại! {opp} thắng cuộc!',
    '{name} không kịp đánh, {opp} nhận chiến thắng do đối thủ hết giờ!',
    'Luật là luật, {name} quá giờ 2 lần nên {opp} thắng!',
  ],

  // ---- Bắt đầu / kết thúc ván ----
  matchStart: [
    'Ván {n} bắt đầu! Chủ đài {x} cầm quân X, thách đấu {o} cầm quân O và được đi trước!',
    'Ván {n} khai cuộc! {o} là người thách đấu nên được đi nước đầu tiên, chủ đài {x} sẵn sàng đón đỡ!',
    'Mời hai kỳ thủ vào ván {n}! {o} thách đấu đi trước, {x} giữ đài quân X.',
    'Ván {n} chính thức bắt đầu! {o} ra quân trước, {x} chủ đài chờ phản công!',
    'Trận {n}: {x} giữ đài với quân X, {o} thách đấu quân O. Người thách đấu đi trước, mời {o}!',
  ],
  win: [
    'Chúc mừng {name} đã chiến thắng ván cờ với nước đi {label}!',
    '{name} xuất sắc giành chiến thắng bằng nước đi {label}!',
    'Nước {label} là nước quyết định! {name} thắng rồi!',
    'Quá đỉnh! {name} hạ gục đối thủ ngay tại {label}!',
    'Ván cờ khép lại với chiến thắng thuộc về {name}!',
    'Năm quân thẳng hàng! {name} chiến thắng thuyết phục!',
  ],
  winStreak: [
    'Tuyệt đỉnh! {name} giữ vững ngôi Chủ Đài với chuỗi {streak} trận thắng liên tiếp!',
    '{name} thắng tiếp! Chuỗi {streak} trận bất bại, ai sẽ hạ được chủ đài đây?',
    'Quá mạnh! {name} nâng chuỗi thắng lên {streak} và vẫn giữ đài!',
    '{streak} trận liên tiếp, {name} đang thống trị đấu trường!',
    'Không ai cản nổi {name}! Chuỗi thắng hiện là {streak}!',
  ],
  draw: [
    'Ván cờ hòa! Bàn cờ đã kín chỗ.',
    'Hai bên bất phân thắng bại, bàn cờ đã đầy!',
    'Hòa cờ! Không ai nhường ai suốt cả ván.',
    'Kín bàn rồi, ván này hòa nhé cả nhà!',
  ],
  surrender: [
    '{name} giơ cờ trắng đầu hàng! {opp} giành chiến thắng!',
    '{name} xin thua! {opp} thắng ván này mà không cần đánh thêm!',
    'Đối thủ đã đầu hàng, {opp} nhận chiến thắng từ {name}!',
    '{name} quyết định buông cờ, {opp} thắng cuộc!',
    'Cờ trắng đã giương lên! {name} đầu hàng, {opp} chiến thắng!',
  ],
  leaveSeat: [
    '{name} đã rời bàn đấu! {opp} giành chiến thắng!',
    '{name} rời bàn giữa chừng, {opp} thắng!',
    '{name} bị mời khỏi bàn, chiến thắng thuộc về {opp}!',
  ],

  // ---- Hàng đợi / quà tặng ----
  joinQueue: [
    '{name} đã vào hàng đợi cờ Caro!',
    'Chào mừng kỳ thủ {name} xếp hàng chờ lên bàn!',
    '{name} đã ghi danh, đang chờ tới lượt!',
    'Thêm một cao thủ mới, {name} vào hàng đợi!',
    '{name} sẵn sàng thách đấu, đã vào hàng chờ!',
    'Hàng đợi có thêm {name}, mời bạn chờ một chút nhé!',
  ],
  giftPlayer: [
    'Cảm ơn {name} đã tặng {gift}! Tuyệt vời quá.',
    '{name} vừa gửi {gift}, cảm ơn bạn rất nhiều!',
    'Wow, {gift} từ {name}! Cảm ơn tấm lòng của bạn!',
    'Cảm ơn {name} đã ủng hộ bằng {gift}!',
    '{name} tặng {gift}, cả phòng cùng cảm ơn bạn!',
  ],
  giftQueue: [
    'Cảm ơn {name} đã tặng {gift}, được ưu tiên lên hàng đầu hàng đợi!',
    '{name} tặng {gift} nên được nhảy lên đầu hàng chờ, cảm ơn bạn!',
    'Cảm ơn {gift} của {name}! Bạn được ưu tiên lên bàn sớm nhé!',
    '{gift} từ {name} quá tuyệt, mời bạn lên đầu hàng đợi!',
    '{name} tặng {gift} và nhận ngay suất ưu tiên, cảm ơn bạn!',
  ],

  // ---- Kick vì không tương tác ----
  inactiveWarn: [
    '{names} ơi, bình luận hoặc thả tim ngay, nếu không sẽ bị mời khỏi hàng đợi đấy!',
    'Nhắc nhẹ {names}: hãy tương tác để giữ chỗ trong hàng đợi nhé!',
    '{names} còn đó không? Bình luận một câu để giữ vị trí nào!',
    'Sắp hết thời gian chờ của {names}, tương tác ngay để không bị loại!',
  ],
  inactiveKick: [
    '{names} đã lâu không tương tác nên bị mời ra khỏi hàng đợi.',
    'Không thấy {names} đâu, xin phép mời ra khỏi hàng chờ nhé!',
    '{names} im lặng quá lâu, nhường chỗ cho người khác nhé!',
    'Hàng đợi vừa dọn bớt {names} do không còn tương tác.',
  ],
  inactiveSeat: [
    '{names} không còn tương tác nên rời khỏi ghế, mời người tiếp theo lên bàn!',
    'Ghế của {names} đã được thu hồi vì vắng tương tác!',
  ],

  adminKickQueue: [
    '{name} đã được mời ra khỏi hàng đợi.',
    'Ban tổ chức vừa mời {name} rời hàng đợi.',
    '{name} không còn trong hàng đợi nữa nhé!',
  ],

  // ---- Nhắc khán giả định kỳ ----
  remindQueue: [
    'Đang có {count} kỳ thủ trong hàng đợi cờ Caro. Cả nhà bình luận chữ chơi hoặc số 1 để xếp hàng nhé!',
    'Hàng đợi hiện có {count} người, bạn nào muốn thách đấu hãy gõ chơi hoặc số 1!',
    '{count} cao thủ đang chờ lên bàn, bạn cũng gõ chơi để tham gia nhé!',
    'Chủ đài đang chờ người thách đấu, hàng đợi có {count} người, gõ số 1 để vào hàng!',
    'Muốn lên bàn đấu cờ? Hãy bình luận chơi, hiện có {count} người đang xếp hàng.',
  ],
  remindEmpty: [
    'Mời cả nhà bình luận chữ chơi hoặc số 1 để tham gia đấu trường Cờ Caro 15 nhân 15 ngay nào!',
    'Bàn cờ đang chờ kỳ thủ, bạn nào dám thách đấu chủ đài hãy gõ chơi!',
    'Chưa có ai xếp hàng, gõ chơi hoặc số 1 để lên bàn ngay nhé!',
    'Đấu trường đang trống, ai muốn thử sức thì bình luận chơi nào!',
  ],
  tips: [
    'Mẹo nhỏ: khi đến lượt, gõ tọa độ như H8 để đánh. Muốn thua thì gõ đầu hàng.',
    'Ai tặng quà sẽ được ưu tiên lên đầu hàng đợi, đừng quên nhé cả nhà!',
    'Người thắng sẽ ở lại giữ đài, người thách đấu được đi trước, cực công bằng!',
    'Xếp hàng xong nhớ bình luận hoặc thả tim, lâu không tương tác sẽ bị mời ra khỏi hàng đợi đó nha.',
    'Mỗi lượt chỉ có ít giây thôi, nghĩ nhanh để khỏi bị đánh hộ nhé!',
    'Gõ tọa độ kiểu H8 hoặc 8H đều được, MC hiểu hết!',
  ],
};

const bags = new Map(); // key -> { order: number[], lastIdx: number }

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function nextTemplate(key) {
  const list = PHRASES[key];
  if (!list || list.length === 0) return '';
  if (list.length === 1) return list[0];

  let bag = bags.get(key);
  if (!bag) {
    bag = { order: [], lastIdx: -1 };
    bags.set(key, bag);
  }

  if (bag.order.length === 0) {
    const order = shuffle(Array.from({ length: list.length }, (_, i) => i));
    // Tránh câu đầu lượt mới trùng với câu cuối lượt trước.
    if (order[0] === bag.lastIdx) {
      const swapWith = 1 + Math.floor(Math.random() * (order.length - 1));
      [order[0], order[swapWith]] = [order[swapWith], order[0]];
    }
    bag.order = order;
  }

  const idx = bag.order.shift();
  bag.lastIdx = idx;
  return list[idx];
}

function fill(template, vars = {}) {
  return template.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''));
}

function pick(key, vars = {}) {
  return fill(nextTemplate(key), vars);
}

module.exports = { PHRASES, pick };
