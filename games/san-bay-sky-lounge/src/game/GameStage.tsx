import { AnimatePresence, motion } from 'motion/react';
import type { GameState, Pax, Seat } from './useGame';
import { GAME, imageOf } from './config';
import { L } from './lang';
import { Avatar, chibiOf, PostcardRain, SimPanel, SplitFlap } from './parts';

/**
 * Màn hình live 1080x1920.
 * Vùng an toàn: trên 230px để trống (TikTok che), góc dưới trái là khung chat (chỉ có hàng khách đi bộ).
 */
export function GameStage({ game }: { game: GameState }) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#F7F1E5] font-sans text-[#2b2118]">
      <Boarding game={game} />
      {/* sau giờ lên máy bay: khoang (khách vào ghế) -> đường băng (cất cánh) -> bưu thiếp đè lên khoang mờ */}
      <AnimatePresence>
        {(game.phase === 'SEATING' || game.phase === 'ARRIVAL') && (
          <motion.div key={'cabin' + game.flight + game.phase} className="absolute inset-0 z-[300]" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
            <Cabin game={game} />
          </motion.div>
        )}
        {game.phase === 'TAKEOFF' && (
          <motion.div key={'runway' + game.flight} className="absolute inset-0 z-[300]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
            <Runway game={game} />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{game.phase === 'ARRIVAL' && <Postcard key={game.flight} game={game} />}</AnimatePresence>
      {/* vé vàng cảm ơn quà: đè lên mọi cảnh (sảnh, khoang, đường băng, bưu thiếp) */}
      <AnimatePresence>{game.pass && <BoardingPass key={game.pass.id + game.passUntil} pax={game.pass} game={game} />}</AnimatePresence>
      {game.phase === 'BOARDING' && Date.now() - game.rainAt < 6500 && <PostcardRain key={game.rainId} />}
      {game.debug && (
        <div className="absolute right-6 top-6 z-[500] w-[520px] origin-top-right scale-150 rounded-2xl bg-slate-900/90 p-3">
          <div className="mb-2 text-xs font-bold text-white">Giả lập (phím D để ẩn)</div>
          <SimPanel compact />
        </div>
      )}
    </div>
  );
}

// ====================== CẢNH 1: SẢNH CHECK-IN ======================

function Boarding({ game }: { game: GameState }) {
  return (
    <>
      {/* trần sảnh, vùng TikTok che */}
      <div className="absolute inset-x-0 top-0 h-[240px] bg-gradient-to-b from-[#e9dcc4] to-[#F7F1E5]">
        <div className="absolute inset-x-0 top-[150px] flex justify-around opacity-70">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-3 w-24 rounded-full bg-[#fff6dc] shadow-[0_6px_30px_10px_rgba(255,230,170,0.6)]" />
          ))}
        </div>
      </div>
      <Board game={game} />
      <PillBar game={game} />
      <TarmacWindow game={game} />
      <Lounge game={game} />
    </>
  );
}

function Board({ game }: { game: GameState }) {
  const n = game.boarded.length;
  const left = GAME.seats - n;
  const status =
    game.phase === 'TAKEOFF'
      ? { text: L('ĐANG CẤT CÁNH', 'TAKING OFF'), cls: 'bg-[#38bdf8] text-[#0b1d2a]' }
      : game.phase === 'ARRIVAL'
        ? { text: L('ĐÃ HẠ CÁNH', 'LANDED'), cls: 'bg-[#34d399] text-[#0b2a1d]' }
        : left <= 2 && left > 0
      ? { text: L(`CÒN ${left} GHẾ CUỐI`, `LAST ${left} SEATS`), cls: 'bg-[#ff5a36] text-white animate-[pulse_0.7s_ease-in-out_infinite]' }
      : game.finalCalled
        ? { text: L('GỌI LẦN CUỐI', 'FINAL CALL'), cls: 'bg-[#ff8a1f] text-[#1A1D24] animate-[blink_1s_steps(2)_infinite]' }
        : { text: L('ĐANG MỞ CỔNG', 'NOW BOARDING'), cls: 'bg-[#34d399] text-[#0b2a1d]' };
  const mm = Math.floor(game.timeLeft / 60);
  const ss = String(game.timeLeft % 60).padStart(2, '0');
  return (
    <div className="absolute left-[40px] right-[40px] top-[244px] flex h-[268px] rounded-[36px] border-[6px] border-[#8a919c] bg-[#1A1D24] px-[34px] py-[26px] shadow-[0_18px_40px_rgba(26,29,36,0.35),inset_0_2px_0_rgba(255,255,255,0.12)]">
      <div className="flex-1">
        <div className="text-[26px] font-bold tracking-[0.2em] text-[#F59E0B]">{L('CHUYẾN BAY ĐI', 'DEPARTURES')}</div>
        <div className="mt-[10px]">
          <SplitFlap text={game.dest.city} />
        </div>
        <div className="mt-[16px] flex items-center gap-4">
          <div className="h-[16px] w-[260px] overflow-hidden rounded-full bg-[#2a2e38]">
            <div className="h-full rounded-full bg-[#F59E0B] transition-[width] duration-500" style={{ width: `${(n / GAME.seats) * 100}%` }} />
          </div>
          <div className="whitespace-nowrap text-[26px] font-bold text-[#F7F1E5]">
            {L('ĐÃ LÊN MÁY BAY', 'BOARDED')} <span className="text-[#F59E0B]">{n}</span> / {GAME.seats}
          </div>
        </div>
      </div>
      <div className="flex w-[290px] flex-col items-end justify-between">
        <div className={`whitespace-nowrap rounded-full px-5 py-2 text-[24px] font-extrabold ${status.cls}`}>• {status.text}</div>
        <div className="text-right text-[28px] font-bold leading-[1.5] text-[#cfd3da]">
          <div>
            {L('CHUYẾN', 'FLIGHT')}: <span className="text-white">{game.flightNo}</span>
          </div>
          <div>
            {L('CỔNG', 'GATE')}: <span className="text-white">{game.gate}</span>
          </div>
          <div className="text-[34px] text-[#F59E0B] tabular-nums">
            {mm}:{ss}
          </div>
        </div>
      </div>
    </div>
  );
}

function PillBar({ game }: { game: GameState }) {
  const p = game.pill;
  return (
    <div className="absolute left-[60px] right-[60px] top-[530px] flex h-[78px] justify-center">
      <AnimatePresence mode="popLayout">
        {p && (
          <motion.div
            key={p.id}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -24, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className={`flex max-w-full items-center gap-4 rounded-full px-7 text-[30px] font-bold shadow-lg ${p.kind === 'pa' ? 'bg-[#1A1D24] text-white' : 'bg-white text-[#2b2118]'}`}
          >
            {p.kind === 'pa' ? <span className="text-[34px]">🔊</span> : <Avatar src={p.avatar} name={p.name ?? '?'} size={56} ring="#F59E0B" />}
            {p.name && <span className="max-w-[340px] truncate text-[#b45309]">{p.name}</span>}
            <span className="truncate">{p.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TarmacWindow({ game }: { game: GameState }) {
  const likePct = Math.min(100, (game.likeProgress / GAME.likesPerRain) * 100);
  return (
    <div className="absolute left-[40px] right-[40px] top-[626px] h-[420px] overflow-hidden rounded-[30px] border-[14px] border-[#4A3728] bg-[#f6c98a] shadow-[0_14px_30px_rgba(74,55,40,0.35)]">
      <motion.img
        key={imageOf(game.dest)}
        src={imageOf(game.dest)}
        onError={(e) => ((e.currentTarget as HTMLImageElement).src = '/assets/duong-bang.webp')}
        initial={{ opacity: 0, scale: 1.06 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2 }}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <Plane game={game} />
      <div className="absolute bottom-[14px] animate-[cart_16s_linear_infinite] text-[52px]">🧳</div>
      {/* khung kính 3 ô */}
      <div className="pointer-events-none absolute inset-0 flex justify-evenly">
        <div className="w-[12px] bg-[#4A3728]" />
        <div className="w-[12px] bg-[#4A3728]" />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/25 via-transparent to-transparent" />
      {/* thanh tim cả phòng */}
      <div className="absolute left-[22px] top-[18px] flex items-center gap-3 rounded-full bg-black/45 px-4 py-2 text-[24px] font-bold text-white">
        <span>❤️</span>
        <div className="h-[14px] w-[200px] overflow-hidden rounded-full bg-white/25">
          <div className="h-full rounded-full bg-[#ff4d7d] transition-[width] duration-500" style={{ width: `${likePct}%` }} />
        </div>
        <span>{L('Thả tim · Mưa bưu thiếp', 'Likes · Postcard shower')}</span>
      </div>
      <AnimatePresence>{game.elapsed < 3 && <GateBanner key={game.bannerId} city={game.dest.city} />}</AnimatePresence>
    </div>
  );
}

function GateBanner({ city }: { city: string }) {
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 1.1, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/30"
    >
      <div className="rounded-[24px] bg-[#1A1D24] px-10 py-4 text-[64px] font-black text-[#F59E0B] shadow-2xl">{L(`MỞ CỔNG · ${GAME.seats} GHẾ`, `NOW BOARDING · ${GAME.seats} SEATS`)}</div>
      <div className="mt-3 text-[80px] font-black text-white [text-shadow:0_6px_0_#4A3728]">{city}</div>
    </motion.div>
  );
}

function BoardingPass({ pax, game }: { pax: Pax; game: GameState }) {
  return (
    <motion.div
      initial={{ y: 80, scale: 0.7, opacity: 0, rotate: -6 }}
      animate={{ y: 0, scale: 1, opacity: 1, rotate: -2 }}
      exit={{ y: -60, opacity: 0, scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className="absolute left-[190px] top-[560px] z-[350] flex h-[280px] w-[700px] rounded-[26px] border-[5px] border-[#b8860b] bg-gradient-to-br from-[#fff3c4] via-[#f8d46a] to-[#e0a92e] shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
    >
      <div className="absolute -top-[34px] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[4px] border-[#b8860b] bg-[#d0202a] px-7 py-2 text-[30px] font-black text-white shadow-lg">
        {L('💝 CẢM ƠN QUÀ TẶNG', '💝 THANK YOU FOR THE GIFT')}
      </div>
      <div className="flex w-[200px] flex-col items-center justify-center gap-2 border-r-[4px] border-dashed border-[#b8860b]/60">
        <div className="text-[40px] leading-none">👑</div>
        <Avatar src={pax.avatar} name={pax.name} size={130} ring="#b8860b" />
      </div>
      <div className="relative flex flex-1 flex-col justify-between px-6 pb-4 pt-8">
        <div className="text-[30px] font-black tracking-wide text-[#5b3a00]">{L('HẠNG THƯƠNG GIA', 'BUSINESS CLASS')}</div>
        <div>
          <div className="text-[20px] font-bold text-[#7a5310]">{L('HÀNH KHÁCH', 'PASSENGER')}</div>
          <div className="truncate text-[36px] font-black leading-tight text-[#2b2118]">{pax.name}</div>
        </div>
        <div className="flex gap-10 text-[20px] font-bold text-[#7a5310]">
          <div>
            {L('ĐIỂM ĐẾN', 'TO')}<div className="text-[28px] font-black text-[#2b2118]">{game.dest.city}</div>
          </div>
          <div>
            {L('GHẾ', 'SEAT')}<div className="text-[28px] font-black text-[#2b2118]">2D</div>
          </div>
        </div>
        <div className="h-[30px] w-[230px] bg-[repeating-linear-gradient(90deg,#2b2118_0_3px,transparent_3px_6px,#2b2118_6px_10px,transparent_10px_13px)]" />
        <motion.div
          initial={{ scale: 3, opacity: 0, rotate: 20 }}
          animate={{ scale: 1, opacity: 0.9, rotate: -12 }}
          transition={{ delay: 0.5, type: 'spring', stiffness: 400, damping: 12 }}
          className="absolute bottom-5 right-5 rounded-[12px] border-[5px] border-[#d0202a] px-3 py-1 text-[30px] font-black text-[#d0202a]"
        >
          {L('ĐÃ LÊN TÀU', 'BOARDED')}
        </motion.div>
      </div>
    </motion.div>
  );
}

/** Băng truyền hành lý sau quầy: mỗi khách làm thủ tục xong thì 1 vali chạy vào cửa hầm bên trái */
function Belt({ game }: { game: GameState }) {
  const now = Date.now();
  const bags = game.boarded.filter((p) => now - p.at < 4200).slice(-8);
  return (
    <div className="absolute left-0 right-0 top-[1832px] h-[70px]">
      <div className="absolute bottom-0 left-[60px] right-[200px] h-[30px] rounded-full bg-[#2b2f38] shadow-[0_8px_14px_rgba(0,0,0,0.3)]">
        <div className="absolute inset-[5px] rounded-full bg-[repeating-linear-gradient(90deg,#5b6170_0_18px,#454a56_18px_36px)] bg-[length:36px_100%] animate-[belt_0.6s_linear_infinite]" />
      </div>
      {/* cửa hầm có rèm */}
      <div className="absolute bottom-0 left-[30px] h-[88px] w-[96px] overflow-hidden rounded-t-[20px] border-[6px] border-[#8a919c] bg-[#1A1D24]">
        <div className="absolute inset-x-0 top-0 h-full bg-[repeating-linear-gradient(90deg,#3a3f4a_0_10px,#2b2f38_10px_12px)] opacity-90" />
      </div>
      <AnimatePresence>
        {bags.map((p) => {
          const hue = ([...p.id].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) >>> 0) % 360;
          return (
            <motion.div
              key={p.id}
              initial={{ x: 760, opacity: 0, y: -30 }}
              animate={{ x: [760, 760, 100], opacity: [0, 1, 1], y: [-30, 0, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 4, times: [0, 0.08, 1], ease: 'linear' }}
              className="absolute bottom-[22px] left-0 z-[1]"
            >
              <div className="mx-auto h-[10px] w-[22px] rounded-t-[6px] border-[4px] border-b-0 border-[#3a2a1c]" />
              <div
                className="relative h-[40px] w-[54px] rounded-[8px] shadow-[inset_0_-6px_0_rgba(0,0,0,0.2)]"
                style={{ background: p.coins ? 'linear-gradient(135deg,#fde68a,#d4a017)' : `hsl(${hue} 55% 55%)` }}
              >
                <div className="absolute right-[6px] top-[8px] h-[16px] w-[12px] rounded-[3px] bg-white/85" />
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/** Hộ chiếu ở quầy: mỗi khách làm thủ tục xong thì mở hộ chiếu (ảnh = avatar) và đóng dấu xuất cảnh.
 *  Hộ chiếu mô phỏng của "Sky Lounge", không giống hộ chiếu thật của nước nào. */
function Passport({ game }: { game: GameState }) {
  const p = game.phase === 'BOARDING' ? game.boarded[game.boarded.length - 1] : undefined;
  const fresh = p && Date.now() - p.at < 1500;
  const today = new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  const HIT = 0.42; // giây con dấu chạm giấy (khớp tiếng "cộp" trong sfx.beep)
  return (
    <AnimatePresence>
      {fresh && (
        <motion.div
          key={p.id + p.at}
          initial={{ y: 40, scale: 0.6, opacity: 0, rotate: -8 }}
          animate={{ y: 0, scale: 1, opacity: 1, rotate: -4 }}
          exit={{ x: -260, y: 60, opacity: 0, scale: 0.5, rotate: -20 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          className="absolute left-[420px] top-[1118px] z-[150] h-[160px] w-[250px]"
        >
          {/* cuốn hộ chiếu: rung khi dấu đập xuống */}
          <motion.div
            animate={{ x: [0, 0, -7, 6, -4, 2, 0], y: [0, 0, 5, -2, 2, 0, 0] }}
            transition={{ duration: 0.34, delay: HIT - 0.02, times: [0, 0.05, 0.2, 0.4, 0.6, 0.8, 1] }}
            className="flex h-full w-full overflow-hidden rounded-[10px] shadow-[0_12px_24px_rgba(0,0,0,0.35)]"
          >
            {/* trang ảnh */}
            <div className="flex w-1/2 flex-col items-center gap-1 border-r-2 border-[#c9bfa8] bg-[#f3ecd9] px-2 pt-2">
              <div className="text-[11px] font-black tracking-wider text-[#1e3a5f]">{L('HỘ CHIẾU DU LỊCH', 'TRAVEL PASSPORT')}</div>
              <Avatar src={p.avatar} name={p.name} size={66} ring="#1e3a5f" />
              <div className="w-full truncate text-center text-[13px] font-bold">{p.name}</div>
              <div className="h-[3px] w-full bg-[repeating-linear-gradient(90deg,#9aa3ad_0_4px,transparent_4px_7px)]" />
            </div>
            {/* trang đóng dấu */}
            <div className="relative w-1/2 bg-[#f7f1e3]">
              <div className="absolute left-2 top-2 h-[38px] w-[38px] rotate-12 rounded-full border-2 border-[#16a34a]/40" />
              <div className="absolute bottom-3 right-2 h-[30px] w-[50px] -rotate-6 rounded-[4px] border-2 border-[#7c3aed]/30" />
              {/* vết mực: hiện đúng lúc dấu chạm, hơi nở ra rồi thu lại */}
              <motion.div
                initial={{ scale: 1.25, opacity: 0 }}
                animate={{ scale: 1, opacity: 0.92 }}
                transition={{ delay: HIT, duration: 0.18, ease: 'easeOut' }}
                className="absolute left-[14px] top-[30px] flex h-[96px] w-[96px] -rotate-[14deg] flex-col items-center justify-center rounded-full border-[4px] border-double border-[#d0202a] text-center font-black leading-tight text-[#d0202a]"
              >
                <div className="text-[13px]">{L('XUẤT CẢNH', 'DEPARTED')}</div>
                <div className="text-[20px]">✈ {game.dest.code}</div>
                <div className="text-[11px]">{today}</div>
              </motion.div>
            </div>
          </motion.div>
          {/* vòng bụi mực lúc đập */}
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: [0.4, 1.5], opacity: [0, 0.55, 0] }}
            transition={{ delay: HIT, duration: 0.35, ease: 'easeOut' }}
            className="pointer-events-none absolute left-[135px] top-[25px] h-[110px] w-[110px] rounded-full border-[6px] border-white"
          />
          {/* tay tiếp viên cầm con dấu: vung từ phía cô tiếp viên, đập xuống trang phải rồi nhấc lên */}
          <motion.div
            initial={{ x: -230, y: -150, rotate: -35, opacity: 0 }}
            animate={{
              x: [-230, 130, 130, 130, 60],
              y: [-150, -95, 0, -70, -170],
              rotate: [-35, -8, 0, -6, -25],
              opacity: [0, 1, 1, 1, 0],
            }}
            transition={{ duration: 1.1, times: [0, HIT / 1.1 - 0.12, HIT / 1.1, 0.62, 1], ease: ['easeOut', 'easeIn', 'easeOut', 'easeIn'] }}
            className="pointer-events-none absolute left-0 top-0 flex w-[110px] flex-col items-center"
          >
            {/* tay áo + bàn tay */}
            <div className="relative h-[34px] w-[60px]">
              <div className="absolute -top-[30px] left-[10px] h-[50px] w-[40px] rounded-[12px] bg-[#1e3a5f]" />
              <div className="absolute left-[8px] top-[8px] h-[30px] w-[44px] rounded-[14px] bg-[#f5c9a6] shadow-[inset_0_-4px_0_rgba(0,0,0,0.08)]" />
            </div>
            {/* cán gỗ + đế dấu đỏ */}
            <div className="-mt-[6px] h-[34px] w-[26px] rounded-t-[12px] bg-gradient-to-r from-[#8b5a2b] to-[#b07a43]" />
            <div className="h-[10px] w-[70px] rounded-[4px] bg-[#6b4423]" />
            <div className="h-[12px] w-[96px] rounded-b-[6px] bg-[#d0202a]" />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Máy bay ngoài cửa kính: chuyến mới lăn vào, khách vừa làm thủ tục đi bộ lên thang, tới giờ thì chạy đà và cất cánh */
function Plane({ game }: { game: GameState }) {
  const now = Date.now();
  const walking = game.phase === 'BOARDING' ? game.boarded.filter((p) => now - p.at < 3400).slice(-6) : [];
  const flying = game.phase !== 'BOARDING';
  return (
    <>
      <motion.div
        key={game.flight}
        className="absolute bottom-[6px] left-[150px] w-[600px] origin-bottom-left"
        initial={{ x: -800 }}
        animate={flying ? { x: [0, 120, 520, 1000], y: [0, 0, -40, -320], rotate: [0, 0, -9, -12] } : { x: 0, y: 0, rotate: 0 }}
        transition={flying ? { duration: GAME.takeoffSeconds, times: [0, 0.35, 0.7, 1], ease: 'easeIn' } : { duration: 2.5, ease: 'easeOut' }}
      >
        <img src="/assets/may-bay.webp" className={`w-full drop-shadow-[0_10px_8px_rgba(0,0,0,0.25)] ${game.phase === 'TAKEOFF' ? 'animate-[shake_0.12s_linear_infinite]' : ''}`} />
        <div className="absolute left-[44%] top-[56%] h-3 w-3 rounded-full bg-red-500 animate-[blink_1.2s_steps(2)_infinite]" />
        <div className="absolute left-[14%] top-[44%] h-3 w-3 rounded-full bg-emerald-400 animate-[blink_1.2s_steps(2)_infinite_0.6s]" />
      </motion.div>
      {/* thang lên máy bay (cửa trước) */}
      {!flying && (
        <svg className="absolute bottom-[30px] left-[600px]" width={110} height={110} viewBox="0 0 110 110">
          <path d="M0 110 L80 20 L110 20 L110 110 Z" fill="#e5e7eb" stroke="#64748b" strokeWidth={4} />
          {[30, 50, 70, 90].map((y) => (
            <line key={y} x1={(110 - y) * 0.9} y1={y} x2={110} y2={y} stroke="#94a3b8" strokeWidth={4} />
          ))}
        </svg>
      )}
      <AnimatePresence>
        {walking.map((p) => (
          <motion.div
            key={p.id}
            className="absolute left-0 top-0 flex flex-col items-center"
            initial={{ x: -40, y: 290 }}
            animate={{ x: [-40, 590, 660], y: [290, 290, 215], scale: [1, 1, 0.75] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 3.4, times: [0, 0.72, 1], ease: 'linear' }}
          >
            <Avatar src={p.avatar} name={p.name} size={50} ring="white" />
            <div className="-mt-1 h-[34px] w-[28px] rounded-t-[12px] bg-[#4f6d8a]" />
          </motion.div>
        ))}
      </AnimatePresence>
    </>
  );
}

// hàng chờ Phổ Thông: đi từ góc dưới trái lên quầy (theo đường cong)
const ECO_SLOTS = 7;
function ecoPos(i: number) {
  const t = i / (ECO_SLOTS - 1);
  return { x: 400 - 270 * t + 50 * Math.sin(t * Math.PI), y: 1650 + 250 * t };
}

function Lounge({ game }: { game: GameState }) {
  const shown = game.queue.slice(0, ECO_SLOTS);
  const waiting = game.queue.length;
  return (
    <>
      <img src="/assets/sanh.webp" className="absolute left-0 top-[1046px] h-[874px] w-full object-cover" />
      <div className="absolute inset-x-0 top-[1046px] h-[874px] bg-gradient-to-b from-[#F7F1E5]/40 via-transparent to-transparent" />
      <div className="absolute left-[40px] top-[1072px] rounded-full bg-[#4A3728] px-5 py-2 text-[26px] font-bold text-[#F7F1E5]">{L('☕ CÀ PHÊ', '☕ CAFÉ')}</div>
      <div className="absolute right-[40px] top-[1072px] rounded-full bg-[#2f5d62] px-5 py-2 text-[26px] font-bold text-[#F7F1E5]">{L('🍸 PHÒNG CHỜ VIP', '🍸 VIP LOUNGE')}</div>

      {/* 2 làn đi */}
      <svg className="absolute inset-0" width={1080} height={1920}>
        <path d="M 430 1470 Q 260 1650 120 1920" stroke="#c9c3b6" strokeWidth={150} fill="none" strokeLinecap="round" opacity={0.75} />
        <path d="M 430 1470 Q 260 1650 120 1920" stroke="#fff" strokeWidth={150} fill="none" strokeDasharray="4 70" opacity={0.6} />
        <path d="M 650 1470 Q 820 1650 960 1920" stroke="#b3202a" strokeWidth={130} fill="none" strokeLinecap="round" />
        <path d="M 650 1470 Q 820 1650 960 1920" stroke="#F59E0B" strokeWidth={130} fill="none" strokeDasharray="2 10" opacity={0.25} />
        {[0.15, 0.45, 0.75].map((t) => {
          const x = 650 + (960 - 650) * t + 40 * Math.sin(t * Math.PI);
          const y = 1470 + 450 * t;
          return (
            <g key={t}>
              <rect x={x - 90} y={y - 70} width={10} height={70} rx={5} fill="#d4a017" />
              <rect x={x + 82} y={y - 70} width={10} height={70} rx={5} fill="#d4a017" />
              <circle cx={x - 85} cy={y - 72} r={10} fill="#F59E0B" />
              <circle cx={x + 87} cy={y - 72} r={10} fill="#F59E0B" />
            </g>
          );
        })}
      </svg>

      {/* biển cổng */}
      <div className="absolute right-[56px] top-[1180px] flex flex-col items-center">
        <div className="rounded-[14px] bg-[#1A1D24] px-5 py-3 text-[34px] font-black text-[#F59E0B] shadow-lg">{L('CỔNG', 'GATE')} {game.gate}</div>
        <div className="h-[90px] w-[10px] bg-[#8a919c]" />
      </div>

      <Belt game={game} />

      {/* 2 nhân viên + bóng nói */}
      {/* 5 bộ đồng phục đổi theo chuyến: nv-nu-1..5 / nv-nam-1..5, thiếu file thì dùng bộ gốc */}
      <img key={`nu-${game.flight % 5}`} src={`/assets/nv-nu-${(game.flight % 5) + 1}.webp`} onError={(e) => ((e.currentTarget as HTMLImageElement).src = '/assets/nv-nu.webp')} className="absolute left-[250px] top-[1100px] h-[300px] animate-[nod_3s_ease-in-out_infinite]" />
      <img key={`nam-${game.flight % 5}`} src={`/assets/nv-nam-${(game.flight % 5) + 1}.webp`} onError={(e) => ((e.currentTarget as HTMLImageElement).src = '/assets/nv-nam.webp')} className="absolute left-[650px] top-[1100px] h-[300px] animate-[nod_3.4s_ease-in-out_infinite_0.8s]" />
      <Passport game={game} />
      <AnimatePresence>
        {game.bubble && (
          <motion.div
            key={game.bubble.id}
            initial={{ scale: 0.4, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            className="absolute left-[40px] top-[1010px] max-w-[390px] origin-bottom-right rounded-[24px] bg-white px-6 py-3 text-[27px] font-bold leading-tight shadow-xl after:absolute after:-bottom-3 after:right-10 after:h-6 after:w-6 after:rotate-45 after:bg-white"
          >
            {game.bubble.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* quầy gỗ + 2 biển làn */}
      <div className="absolute left-[250px] top-[1290px] h-[170px] w-[580px] rounded-[26px] bg-[#4A3728] shadow-[0_16px_30px_rgba(0,0,0,0.3),inset_0_8px_0_#6b5038]">
        <div className="absolute left-[18px] top-[24px] flex h-[124px] w-[264px] flex-col overflow-hidden rounded-[16px] bg-[#F7F1E5]">
          <div className="bg-[#4f6d8a] py-1 text-center text-[28px] font-black text-white">{L('PHỔ THÔNG', 'ECONOMY')}</div>
          <div className="flex flex-1 flex-col items-center justify-center text-[21px] font-bold leading-tight">
            <div>💬 {GAME.ecoHint}</div>
            <div className="text-[#4f6d8a]">{GAME.ecoHint2}</div>
          </div>
        </div>
        <div className="absolute right-[18px] top-[24px] flex h-[124px] w-[264px] flex-col overflow-hidden rounded-[16px] bg-[#fff7e0]">
          <div className="bg-gradient-to-r from-[#F59E0B] to-[#ea580c] py-1 text-center text-[28px] font-black text-white">{L('THƯƠNG GIA', 'BUSINESS')}</div>
          <div className="flex flex-1 flex-col items-center justify-center text-[21px] font-bold leading-tight">
            <div>👑 {GAME.bizHint}</div>
            <div className="text-[#c2410c]">❤️ {GAME.bizHint2}</div>
          </div>
        </div>
      </div>

      {/* hàng chờ Phổ Thông */}
      <AnimatePresence>
        {shown.map((p, i) => {
          const { x, y } = ecoPos(i);
          return (
            <motion.div
              key={p.id}
              initial={{ x: 60, y: 1960, opacity: 0 }}
              animate={{ x: x - 60, y: y - 180, opacity: 1 }}
              exit={{ y: 1290, x: x + 40, opacity: 0, scale: 0.7 }}
              transition={{ duration: 1.1, ease: 'easeInOut' }}
              className="absolute left-0 top-0 w-[120px]"
              style={{ zIndex: 100 - i }}
            >
              <Walker pax={p} />
            </motion.div>
          );
        })}
      </AnimatePresence>
      {waiting > ECO_SLOTS && (
        <div className="absolute left-[250px] top-[1760px] rounded-full bg-[#1A1D24]/80 px-4 py-1 text-[24px] font-bold text-white">
          +{waiting - ECO_SLOTS} {L('người đang chờ', 'waiting')}
        </div>
      )}

      {/* làn Thương Gia: đi nhanh trên thảm đỏ */}
      <AnimatePresence>
        {game.vipWalk.map((v, i) => (
          <motion.div
            key={v.pax.id}
            initial={{ x: 900 - 60, y: 1950 - 180 }}
            animate={{ x: 720 - 60 + i * 30, y: 1650 - 180 }}
            exit={{ opacity: 0, scale: 0.7, y: 1290 }}
            transition={{ duration: 2.4, ease: 'easeOut' }}
            className="absolute left-0 top-0 z-[120] w-[120px]"
          >
            <div className="absolute -inset-6 rounded-full bg-[radial-gradient(circle,rgba(255,210,80,0.75),transparent_65%)]" />
            <Walker pax={v.pax} vip />
          </motion.div>
        ))}
      </AnimatePresence>
    </>
  );
}

function Walker({ pax, vip = false }: { pax: Pax; vip?: boolean }) {
  return (
    <div className="relative flex flex-col items-center">
      {vip && <div className="text-[36px] leading-none">👑</div>}
      <div className="max-w-[170px] truncate rounded-full bg-white/90 px-3 text-[20px] font-bold shadow">{pax.name}</div>
      <div className="relative mt-1 animate-[bob_0.5s_ease-in-out_infinite_alternate]">
        <img src={chibiOf(pax.id)} className="h-[150px]" />
        <div className="absolute left-1/2 top-[6px] -translate-x-1/2">
          <Avatar src={pax.avatar} name={pax.name} size={62} ring={vip ? '#F59E0B' : pax.priority ? '#38bdf8' : 'white'} />
        </div>
      </div>
    </div>
  );
}

// ====================== CẢNH 2: KHOANG MÁY BAY, KHÁCH VÀO GHẾ ======================

function Cabin({ game }: { game: GameState }) {
  const seats = game.seats;
  const filled = seats.filter((x) => x.pax).length;
  // khách bay vào ghế lần lượt trong ~75% thời gian cảnh, Thương Gia vào trước
  const step = filled ? (GAME.seatingSeconds * 0.75) / filled : 0;
  const order = new Map(seats.filter((x) => x.pax).map((x, i) => [x.label, i]));
  const rows: Seat[][] = [];
  const eco = seats.filter((x) => x.cls === 'eco');
  for (let i = 0; i < eco.length; i += 6) rows.push(eco.slice(i, i + 6));
  const box = (x: Seat) => <SeatBox key={x.label} seat={x} delay={(order.get(x.label) ?? 0) * step + 0.4} />;
  return (
    <div className={`absolute inset-0 bg-[#2c3e50] ${game.phase === 'ARRIVAL' ? 'blur-[6px]' : ''}`}>
      {/* cánh */}
      <div className="absolute left-[-120px] top-[1000px] h-[260px] w-[420px] bg-[#dfe5ea] [clip-path:polygon(100%_0,100%_60%,0_100%,0_70%)]" />
      <div className="absolute right-[-120px] top-[1000px] h-[260px] w-[420px] bg-[#dfe5ea] [clip-path:polygon(0_0,0_60%,100%_100%,100%_70%)]" />
      {/* thân máy bay nhìn từ trên */}
      <div className="absolute left-[130px] top-[170px] h-[1800px] w-[820px] rounded-t-[410px] bg-[#fbfaf6] shadow-[0_0_60px_rgba(0,0,0,0.45)]">
        <div className="absolute left-1/2 top-[150px] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#1A1D24] px-8 py-3 text-[34px] font-black text-[#F59E0B] shadow-[0_0_30px_rgba(245,158,11,0.6)] animate-[pulse_1.6s_ease-in-out_infinite]">
          {L('🔒 VUI LÒNG THẮT DÂY AN TOÀN', '🔒 PLEASE FASTEN YOUR SEATBELT')}
        </div>
        <div className="absolute left-1/2 top-[215px] -translate-x-1/2 whitespace-nowrap text-[24px] font-bold text-[#475569]">{L('📵 Chuyển điện thoại sang chế độ máy bay', '📵 Switch your phone to airplane mode')}</div>
        <div className="absolute left-[40px] right-[40px] top-[255px]">
          <SectionLabel text={L('THƯƠNG GIA', 'BUSINESS')} color="#1e3a8a" />
          <div className="flex justify-between px-[20px]">
            <div className="flex gap-4">{seats.slice(0, 2).map(box)}</div>
            <div className="flex gap-4">{seats.slice(2, 4).map(box)}</div>
          </div>
          <SectionLabel text={L('PHỔ THÔNG ĐẶC BIỆT', 'PREMIUM ECONOMY')} color="#c2410c" />
          <SeatRow seats={seats.slice(4, 10)} box={box} />
          <SectionLabel text={L('PHỔ THÔNG', 'ECONOMY')} color="#64748b" />
          <div className="flex flex-col gap-[8px]">
            {rows.map((r, i) => (
              <SeatRow key={i} seats={r} box={box} />
            ))}
          </div>
        </div>
      </div>
      <div className="absolute left-1/2 top-[1840px] -translate-x-1/2 rounded-full bg-black/50 px-6 py-2 text-[28px] font-bold text-white">
        {game.flightNo} · {game.dest.city} · {filled} {L('hành khách', 'passengers')}
      </div>
    </div>
  );
}

function SectionLabel({ text, color }: { text: string; color: string }) {
  return (
    <div className="my-[10px] text-center text-[24px] font-black tracking-[0.25em]" style={{ color }}>
      {text}
    </div>
  );
}

function SeatRow({ seats, box }: { seats: Seat[]; box: (x: Seat) => React.ReactNode }) {
  return (
    <div className="flex justify-between">
      <div className="flex gap-[8px]">{seats.slice(0, 3).map(box)}</div>
      <div className="flex gap-[8px]">{seats.slice(3, 6).map(box)}</div>
    </div>
  );
}

function SeatBox({ seat, delay }: { seat: Seat; delay: number }) {
  const p = seat.pax;
  const look = {
    biz: { w: 160, h: 172, av: 92, bg: '#1e3a8a', border: '#F59E0B', fs: 20 },
    plus: { w: 116, h: 128, av: 66, bg: '#f97316', border: '#fed7aa', fs: 17 },
    eco: { w: 116, h: 112, av: 56, bg: '#94a3b8', border: '#e2e8f0', fs: 16 },
  }[seat.cls];
  return (
    <div
      className="relative flex flex-col items-center justify-center gap-1 rounded-[18px] rounded-t-[28px]"
      style={{ width: look.w, height: look.h, background: look.bg, border: `4px solid ${look.border}` }}
    >
      <div className="absolute font-bold text-white/45" style={{ fontSize: look.fs + 2 }}>
        {seat.label}
      </div>
      {p && (
        <motion.div
          className="relative flex w-full flex-col items-center gap-1"
          initial={{ y: 700, opacity: 0, scale: 0.4 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          transition={{ delay, type: 'spring', stiffness: 160, damping: 17 }}
        >
          {seat.cls === 'biz' && <div className="absolute -top-[40px] text-[32px]">👑</div>}
          <Avatar src={p.avatar} name={p.name} size={look.av} ring={look.border} />
          <div className="w-full truncate px-1 text-center font-bold text-white" style={{ fontSize: look.fs }}>
            {p.name}
          </div>
        </motion.div>
      )}
    </div>
  );
}

// ====================== CẢNH 3: CẤT CÁNH TRÊN ĐƯỜNG BĂNG ======================

function Runway({ game }: { game: GameState }) {
  const T = GAME.takeoffSeconds;
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#f6c98a]">
      {/* trời hoàng hôn (ảnh ComfyUI) trôi chậm; phần đất là đường băng nhìn ngang dựng bằng code */}
      <motion.img
        src="/assets/duong-bang.webp"
        className="absolute left-0 top-0 h-[1920px] w-[1300px] max-w-none object-cover object-top"
        initial={{ x: 0 }}
        animate={{ x: -220 }}
        transition={{ duration: T, ease: 'easeIn' }}
      />
      <div className="absolute inset-x-0 top-[1150px] bottom-0 bg-gradient-to-b from-[#7a9a4a] to-[#4f6b2c]" />
      <div className="absolute inset-x-0 top-[1400px] h-[230px] bg-[#4b4f57] shadow-[0_-6px_0_#e9e4d8,0_6px_0_#e9e4d8]">
        <div
          className="absolute inset-x-0 top-1/2 h-[14px] -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#f5f5f0_0_120px,transparent_120px_260px)] bg-[length:260px_100%]"
          style={{ animation: 'belt-fast 0.25s linear infinite' }}
        />
      </div>
      {/* đèn đường băng */}
      <div className="absolute inset-x-0 top-[1384px] flex justify-around">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="h-[12px] w-[12px] rounded-full bg-[#ffd166] shadow-[0_0_16px_6px_rgba(255,209,102,0.7)]" />
        ))}
      </div>
      {/* vệt gió */}
      {Array.from({ length: 10 }, (_, i) => (
        <motion.div
          key={i}
          className="absolute h-[6px] rounded-full bg-white/70"
          style={{ top: 1150 + ((i * 97) % 380), width: 160 + ((i * 53) % 200) }}
          initial={{ x: 1200, opacity: 0 }}
          animate={{ x: -400, opacity: [0, 0.9, 0] }}
          transition={{ duration: 0.7, delay: 1.2 + (i % 5) * 0.35, repeat: 3, repeatDelay: 0.2 }}
        />
      ))}
      {/* máy bay: chạy đà, ngóc đầu, bay lên */}
      <motion.div
        className="absolute left-0 top-[1320px] w-[860px] origin-bottom-left"
        initial={{ x: -900, y: 0, rotate: 0 }}
        animate={{ x: [-900, 60, 260, 700], y: [0, 0, -60, -900], rotate: [0, 0, -10, -14] }}
        transition={{ duration: T, times: [0, 0.45, 0.62, 1], ease: 'easeIn' }}
      >
        <img src="/assets/may-bay.webp" className="w-full animate-[shake_0.1s_linear_infinite] drop-shadow-[0_24px_14px_rgba(0,0,0,0.3)]" />
      </motion.div>
      <div className="absolute left-0 right-0 top-[280px] text-center">
        <div className="inline-block rounded-[24px] bg-[#1A1D24]/85 px-10 py-4 text-[56px] font-black text-[#F59E0B]">{L('✈ CẤT CÁNH', '✈ TAKEOFF')}</div>
        <div className="mt-3 text-[56px] font-black text-white [text-shadow:0_5px_0_#4A3728]">
          {game.flightNo} · {game.dest.city}
        </div>
      </div>
      {/* mây quét ngang cuối cảnh */}
      {Array.from({ length: 7 }, (_, i) => (
        <motion.div
          key={'c' + i}
          initial={{ x: -800 }}
          animate={{ x: 1600 }}
          transition={{ duration: 1.4, delay: T - 1.6 + i * 0.08, ease: 'easeIn' }}
          className="absolute h-[380px] w-[640px] rounded-full bg-white/95 blur-[30px]"
          style={{ top: i * 280 - 80 }}
        />
      ))}
    </div>
  );
}

// ====================== CẢNH 4: HẠ CÁNH, BƯU THIẾP ======================

const MEDAL = [
  { icon: '🥇', bg: '#fde68a' },
  { icon: '🥈', bg: '#e5e7eb' },
  { icon: '🥉', bg: '#fed7aa' },
];

function Postcard({ game }: { game: GameState }) {
  return (
    <motion.div
      className="absolute inset-0 z-[310] flex items-center justify-center bg-[#1A1D24]/40"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        initial={{ x: 1200, rotate: 8 }}
        animate={{ x: 0, rotate: -2 }}
        exit={{ x: -1200, rotate: -10 }}
        transition={{ type: 'spring', stiffness: 120, damping: 18 }}
        className="w-[920px] overflow-hidden rounded-[24px] bg-[#FFFBF2] shadow-[0_30px_80px_rgba(0,0,0,0.5)]"
      >
        <div className="relative h-[440px] bg-cover bg-center" style={{ backgroundImage: `url(${imageOf(game.dest)}), url(/assets/duong-bang.webp)` }}>
          <div className="absolute left-6 top-6 rounded-full bg-[#16a34a] px-5 py-2 text-[28px] font-black text-white">{L('✈ ĐÃ HẠ CÁNH', '✈ LANDED')}</div>
          <div className="absolute right-8 top-6 flex h-[140px] w-[140px] rotate-12 items-center justify-center rounded-full border-[5px] border-dashed border-[#b91c1c] text-center text-[22px] font-black leading-tight text-[#b91c1c]">
            {game.flightNo}
            <br />• {game.dest.code} •
          </div>
          <div style={{ fontSize: Math.min(110, 1400 / [...game.dest.city].length) }} className="absolute bottom-6 left-0 right-0 text-center font-black italic text-white [text-shadow:0_6px_0_#4A3728,0_0_30px_rgba(0,0,0,0.4)]">
            {game.dest.city}
          </div>
        </div>
        <div className="px-10 pb-10 pt-6">
          <div className="text-center text-[26px] font-bold tracking-wide text-[#7a6650]">
            {L('CHUYẾN BAY', 'FLIGHT')} {game.flightNo} · {game.seats.filter((s) => s.pax).length} {L('HÀNH KHÁCH', 'PASSENGERS')} · {game.dest.code}
          </div>
          {game.weather?.slug === game.dest.slug && (
            <div className="mt-1 text-center text-[30px] font-black text-[#2b2118]">
              🌡 {game.weather.temp}°C · {game.weather.sky[0].toUpperCase() + game.weather.sky.slice(1)}
            </div>
          )}
          <div className="my-4 text-center text-[40px] font-black text-[#b45309]">{L('★ HÀNH KHÁCH NỔI BẬT ★', '★ STAR PASSENGERS ★')}</div>
          {game.top.length === 0 && <div className="py-8 text-center text-[32px] font-bold text-[#7a6650]">{L('Chuyến sau lên máy bay cùng nhau nha!', 'Join us on the next flight!')}</div>}
          <div className="flex flex-col gap-4">
            {game.top.map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ x: 80, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.6 + i * 0.25 }}
                className="flex items-center gap-5 rounded-[20px] px-6 py-3"
                style={{ background: MEDAL[i].bg }}
              >
                <div className="text-[56px]">{MEDAL[i].icon}</div>
                <Avatar src={p.avatar} name={p.name} size={90} />
                <div className="flex-1 truncate text-[38px] font-black">{p.name}</div>
                <div className="rounded-full bg-[#1A1D24] px-5 py-2 text-[26px] font-black text-[#F59E0B]">{L('GHẾ', 'SEAT')} 1{'ABC'[i]}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
