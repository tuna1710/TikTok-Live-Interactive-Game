import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { emitTest, sendControl } from '../live/page';
import { DESTINATIONS, imageOf } from './config';
import { L } from './lang';

/** Ảnh đại diện tròn; không có ảnh thì hiện chữ cái đầu */
export function Avatar({ src, name, size, ring = 'white' }: { src?: string; name: string; size: number; ring?: string }) {
  const [bad, setBad] = useState(false);
  const style = { width: size, height: size, boxShadow: `0 0 0 ${Math.max(2, size / 18)}px ${ring}` };
  if (!src || bad) {
    const hue = [...name].reduce((h, c) => h + c.charCodeAt(0), 0) % 360;
    return (
      <div
        className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
        style={{ ...style, background: `hsl(${hue} 45% 55%)`, fontSize: size * 0.45 }}
      >
        {[...name][0]?.toUpperCase() ?? '?'}
      </div>
    );
  }
  return <img src={src} onError={() => setBad(true)} referrerPolicy="no-referrer" className="shrink-0 rounded-full object-cover" style={style} />;
}

const FLAP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZĐÀẴÚỐ';

/** Bảng lật cơ học: mỗi ô quay chữ ngẫu nhiên rồi dừng lần lượt từ trái sang phải */
export function SplitFlap({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => {
      const dt = Date.now() - t0;
      const s = [...text]
        .map((ch, i) => (ch === ' ' || dt > 500 + i * 120 ? ch : FLAP[Math.floor(Math.random() * FLAP.length)]))
        .join('');
      setShown(s);
      if (dt > 500 + text.length * 120) clearInterval(id);
    }, 60);
    return () => clearInterval(id);
  }, [text]);
  // tên dài (SAN FRANCISCO) thì thu nhỏ ô cho vừa 620px
  const n = [...text].length;
  const w = Math.min(72, Math.floor((620 - (n - 1) * 6) / n));
  return (
    <div className="flex gap-[6px]">
      {[...shown].map((ch, i) =>
        ch === ' ' ? (
          <div key={i} style={{ width: w * 0.4 }} />
        ) : (
          <div
            key={i}
            style={{ width: w, fontSize: w * 0.94 }}
            className="relative flex h-[104px] items-center justify-center overflow-hidden rounded-[10px] bg-[#2a2e38] font-extrabold leading-none text-[#F7F1E5] shadow-[inset_0_-4px_0_rgba(0,0,0,0.35)]"
          >
            {ch}
            <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-[#14161c]" />
          </div>
        ),
      )}
    </div>
  );
}

/** Chibi khách nhìn từ sau lưng; chọn ảnh theo id cho mỗi người 1 dáng cố định */
const KHACH = 18;
export const chibiOf = (id: string) => `/assets/khach/${String(([...id].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) >>> 0) % KHACH + 1).padStart(2, '0')}.webp`;

/** Một trận mưa bưu thiếp: 24 tấm rơi xoay, tự biến mất sau ~5 giây */
export function PostcardRain() {
  const [cards] = useState(() =>
    Array.from({ length: 24 }, (_, i) => ({
      i,
      x: Math.random() * 980,
      delay: Math.random() * 1.6,
      dur: 2.6 + Math.random() * 1.8,
      rot: (Math.random() - 0.5) * 60,
      spin: (Math.random() - 0.5) * 720,
      sway: (Math.random() - 0.5) * 240,
      img: imageOf(DESTINATIONS[i % DESTINATIONS.length]),
    })),
  );
  return (
    <div className="pointer-events-none absolute inset-0 z-[400] overflow-hidden">
      <motion.div
        initial={{ scale: 0.3, rotate: -8, opacity: 0 }}
        animate={{ scale: [0.3, 1.15, 1], rotate: -4, opacity: [0, 1, 1, 0] }}
        transition={{ duration: 3.2, times: [0, 0.15, 0.8, 1] }}
        className="absolute left-0 right-0 top-[700px] text-center text-[120px] font-black italic text-[#FFD43B]"
        style={{ WebkitTextStroke: '10px #4A3728', paintOrder: 'stroke fill', textShadow: '0 12px 0 #4A3728' }}
      >
        {L('MƯA BƯU THIẾP!', 'POSTCARD SHOWER!')}
      </motion.div>
      {cards.map((c) => (
        <motion.div
          key={c.i}
          initial={{ y: -260, x: c.x, rotate: c.rot }}
          animate={{ y: 2100, x: c.x + c.sway, rotate: c.rot + c.spin }}
          transition={{ duration: c.dur, delay: c.delay, ease: [0.4, 0, 0.9, 0.6] }}
          className="absolute left-0 top-0 h-[120px] w-[170px] rounded-[8px] border-[6px] border-[#FFFBF2] bg-cover bg-center shadow-xl"
          style={{ backgroundImage: `url(${c.img}), url(/assets/duong-bang.webp)` }}
        />
      ))}
    </div>
  );
}

/** Nút giả lập: dùng ở trang điều khiển và bảng phím D trên stage */
const NAMES = ['Lan Anh', 'Minh Tuấn', 'Bé Na 🌸', 'Hoàng Long', 'Thu Trang', 'Quốc Bảo', 'duyanh99', 'Khánh Vy', 'Gia Huy', 'Ngọc Mai'];
const fake = () => {
  const nickname = NAMES[Math.floor(Math.random() * NAMES.length)] + (Math.random() < 0.5 ? ` ${Math.floor(Math.random() * 90 + 10)}` : '');
  return { nickname, username: nickname.normalize('NFKD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() + Math.floor(Math.random() * 1000), avatar: '' };
};

export function SimPanel({ compact = false }: { compact?: boolean }) {
  const [bot, setBot] = useState(false);
  useEffect(() => {
    if (!bot) return;
    const t = setInterval(() => {
      const r = Math.random();
      if (r < 0.45) void emitTest('member', fake());
      else if (r < 0.75) void emitTest('chat', { ...fake(), comment: Math.random() < 0.5 ? 'đi chơi thôi' : 'đi đâu đây' });
      else if (r < 0.95) void emitTest('like', { ...fake(), likeCount: 15 });
      else void emitTest('gift', { ...fake(), giftName: 'x', giftId: 1, diamondCount: 1, repeatCount: 1 });
    }, 450);
    return () => clearInterval(t);
  }, [bot]);

  const b = 'rounded-lg px-3 py-2 text-sm font-semibold ' + (compact ? 'bg-white/90 text-slate-900' : 'bg-slate-700 text-white hover:bg-slate-600');
  return (
    <div className="flex flex-wrap gap-2">
      <button className={b} onClick={() => emitTest('member', fake())}>+1 Người vào live</button>
      <button className={b} onClick={() => emitTest('chat', { ...fake(), comment: 'Live vui ghê' })}>+1 Comment (lên trước)</button>
      <button className={b} onClick={() => emitTest('follow', fake())}>+1 Follow</button>
      <button className={b} onClick={() => emitTest('like', { ...fake(), likeCount: 100 })}>+100 tim</button>
      <button className={b} onClick={() => emitTest('gift', { ...fake(), giftName: 'Hoa hồng', giftId: 5655, diamondCount: 1, repeatCount: 1 })}>+Gift Nhỏ (1 xu)</button>
      <button className={b} onClick={() => emitTest('gift', { ...fake(), giftName: 'Bánh vòng', giftId: 5879, diamondCount: 30, repeatCount: 1 })}>+Gift Vừa (30 xu)</button>
      <button className={b} onClick={() => emitTest('gift', { ...fake(), giftName: 'Quà lớn', giftId: 6089, diamondCount: 199, repeatCount: 1 })}>+Gift Lớn (mưa bưu thiếp)</button>
      <button className={b + (bot ? ' !bg-emerald-500 !text-white' : '')} onClick={() => setBot((x) => !x)}>
        Auto-Bot {bot ? 'ĐANG CHẠY' : 'tắt'}
      </button>
      <button className={b + ' !bg-amber-500 !text-slate-900'} onClick={() => sendControl('custom', 'takeoff')}>Cất Cánh Ngay</button>
    </div>
  );
}

/** Ô ẩn tên (người xem nhờ gỡ tên khỏi màn hình) */
export function HidePanel() {
  const [v, setV] = useState('');
  return (
    <div className="flex gap-2">
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder="username hoặc tên hiển thị"
        className="flex-1 rounded-lg bg-slate-800 px-3 py-2 text-sm text-white"
      />
      <button
        className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white"
        onClick={() => v.trim() && (sendControl('custom', 'hide:' + v.trim()), setV(''))}
      >
        Ẩn tên
      </button>
    </div>
  );
}
