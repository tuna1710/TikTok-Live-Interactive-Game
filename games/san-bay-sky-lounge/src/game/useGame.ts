import { useEffect, useRef, useState } from 'react';
import { useLiveEvents } from '../live/useLiveEvents';
import type { LiveStatus } from '../live/types';
import { voice, speakableName } from '../live/voice';
import { containsBanned } from '../live/bannedWords';
import { NameBatcher } from '../live/scoreboard';
import { GiftThanker, makePicker, OncePerPerson } from '../live/chatter';
import { IS_STAGE } from '../live/page';
import { DESTINATIONS, GAME, type Destination } from './config';
import { loaReady, rec } from './loa';
import { sfx } from './sfx';
import { fetchWeather, type Weather } from './weather';
import { EN, L } from './lang';

const pick = makePicker();
voice.defaultWho = EN ? 'E' : GAME.voice;

export type Phase = 'BOARDING' | 'SEATING' | 'TAKEOFF' | 'ARRIVAL';

export interface Pax {
  id: string;
  name: string;
  avatar: string;
  coins: number; // âm thầm, không bao giờ hiện ra
  likes: number;
  comments: number;
  priority: boolean; // gõ "me"
  at: number; // lúc lên máy bay
}

export interface Seat {
  pax: Pax | null;
  label: string;
  cls: 'biz' | 'plus' | 'eco';
}

export interface Pill {
  id: number;
  kind: 'pa' | 'user';
  text: string;
  name?: string;
  avatar?: string;
}

let uid = 0;

/** Xếp hạng trong chuyến: quà (âm thầm) > tim > bình luận > ai lên trước */
export const rank = (list: Pax[]) =>
  [...list].sort((a, b) => b.coins - a.coins || b.likes - a.likes || b.comments - a.comments || a.at - b.at);

/** 50 ghế: 4 Thương Gia (2-2), 6 Phổ Thông Đặc Biệt (3-3), 40 Phổ Thông (3-3) */
export function seatMap(boarded: Pax[]): Seat[] {
  const r = rank(boarded);
  const seats: Seat[] = [];
  const L = 'ABCDEF';
  for (let i = 0; i < GAME.seats; i++) {
    const cls = i < 4 ? 'biz' : i < 10 ? 'plus' : 'eco';
    const label = i < 4 ? `1${L[i]}` : i < 10 ? `2${L[i - 4]}` : `${3 + Math.floor((i - 10) / 6)}${L[(i - 10) % 6]}`;
    seats.push({ pax: r[i] ?? null, label, cls });
  }
  return seats;
}

function newModel() {
  return {
    phase: 'BOARDING' as Phase,
    phaseStart: Date.now(),
    flight: 0,
    dest: DESTINATIONS[0] as Destination,
    gate: DESTINATIONS[0].gate,
    flightNo: DESTINATIONS[0].flight,
    queue: [] as Pax[],
    boarded: [] as Pax[],
    vipWalk: [] as { pax: Pax; until: number }[],
    seats: [] as Seat[],
    top: [] as Pax[],
    finalCalled: false,
    lastDesk: 0,
    // tim cả phòng
    likeBase: null as number | null,
    likeProgress: 0,
    rainId: 0,
    rainAt: 0, // giờ bắt đầu trận mưa (mưa ~5 giây)
    bannerId: 1,
    // dải thông báo
    pills: [] as Pill[],
    pill: null as Pill | null,
    pillUntil: 0,
    bubble: null as { id: number; text: string } | null,
    bubbleUntil: 0,
    lastStaffLine: 0,
    weather: null as (Weather & { slug: string }) | null, // lấy lúc cất cánh, đọc lúc hạ cánh
    passQueue: [] as Pax[],
    pass: null as Pax | null,
    passUntil: 0,
    // người trong phòng (chỉ giữ trong bộ nhớ lúc live, không lưu)
    people: new Map<string, { name: string; avatar: string; last: number }>(),
    hidden: new Set<string>(),
  };
}
type Model = ReturnType<typeof newModel>;

export function useGame() {
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [channelName, setChannelName] = useState(GAME.defaultChannelName);
  const [debug, setDebug] = useState(false);
  const [, setVersion] = useState(0);
  const m = useRef<Model>(null as unknown as Model);
  if (!m.current) m.current = newModel();
  const kenh = useRef(channelName);
  kenh.current = channelName;
  const render = () => setVersion((v) => v + 1);

  const [talk] = useState(() => ({
    greeter: new NameBatcher(
      GAME.greetEveryMs,
      GAME.namesPerGreeting,
      (names, more) => voice.say(GAME.greeting(joinNames(names, more > 0), m.current.dest.doc, more)),
      // nhường loa: loa đang chờ đọc, hoặc đang ở cảnh khoang/đường băng/bưu thiếp thì để lượt sau (tên vẫn giữ)
      () => voice.waiting >= 1 || voice.waitingPriority > 0 || m.current.phase !== 'BOARDING',
    ),
    follows: new OncePerPerson(),
    gifts: new GiftThanker(30_000, GAME.bigGiftCoins), // 1 người tặng liên tục: 30 giây cảm ơn 1 lần, quà to lần nào cũng cảm ơn
  }));

  // ---------- luật chơi ----------
  // câu loa (ưu tiên) chen lên đầu và bỏ câu chào/tán gẫu đang chờ, live đông cũng không bị trễ loa
  const say = (text: string, priority = false) => {
    if (priority) voice.dropNormal();
    voice.say(text, priority);
  };

  const pushPill = (p: Omit<Pill, 'id'>) => {
    const s = m.current;
    s.pills.push({ ...p, id: ++uid });
    if (s.pills.length > 8) s.pills.shift(); // đông thì bỏ tin cũ
  };

  /** Ghi nhận người trong phòng; trả về id, hoặc null nếu tên đã bị ẩn */
  const person = (e: { username: string; nickname: string; avatar: string }) => {
    const s = m.current;
    if (s.hidden.has(e.username)) return null;
    const name = containsBanned(e.nickname) ? e.username : e.nickname;
    s.people.set(e.username, { name, avatar: e.avatar, last: Date.now() });
    return e.username;
  };

  const find = (id: string) => m.current.boarded.find((p) => p.id === id) ?? m.current.queue.find((p) => p.id === id);

  const makePax = (id: string, priority = false): Pax => {
    const p = m.current.people.get(id)!;
    return { id, name: p.name, avatar: p.avatar, coins: 0, likes: 0, comments: 0, priority, at: 0 };
  };

  /** Ưu tiên lên trước: xếp sau những người ưu tiên khác (người có quà luôn đứng đầu) */
  const insertQueue = (pax: Pax) => {
    const q = m.current.queue;
    if (!pax.priority && !pax.coins) {
      q.push(pax);
    } else {
      const firstNormal = q.findIndex((x) => !x.priority && !x.coins);
      q.splice(firstNormal < 0 ? q.length : firstNormal, 0, pax);
    }
    if (q.length > 400) q.pop();
  };

  const enqueue = (id: string, priority = false) => {
    const s = m.current;
    const found = find(id);
    if (found) {
      // đã lên máy bay chuyến này thì thôi (mỗi người 1 ghế / chuyến); đang chờ mà gõ "me" thì cho lên trước
      if (priority && !found.priority && s.queue.includes(found)) {
        s.queue.splice(s.queue.indexOf(found), 1);
        found.priority = true;
        insertQueue(found);
      }
      return found;
    }
    if (s.vipWalk.some((v) => v.pax.id === id)) return s.vipWalk.find((v) => v.pax.id === id)!.pax;
    const pax = makePax(id, priority);
    insertQueue(pax);
    return pax;
  };

  const boardPax = (pax: Pax) => {
    const s = m.current;
    pax.at = Date.now();
    s.boarded.push(pax);
    pushPill({ kind: 'user', text: L('Chào mừng lên máy bay! ❤️', 'Welcome aboard! ❤️'), name: pax.name, avatar: pax.avatar });
  };

  const lastRainLine = useRef(0);
  const rainPending = useRef(false);
  const startRain = () => {
    // đang ở khoang / đường băng / bưu thiếp thì giữ lại, về sảnh mới mưa (gộp thành 1 trận)
    if (m.current.phase !== 'BOARDING') {
      rainPending.current = true;
      return;
    }
    m.current.rainId++;
    m.current.rainAt = Date.now();
    sfx.whoosh();
    // mưa thì cứ mưa, nhưng câu loa 45 giây mới đọc 1 lần (live đông tim về liên tục, đọc mãi thành lặp)
    if (Date.now() - lastRainLine.current > 45_000) {
      lastRainLine.current = Date.now();
      say(rec('mua-buu-thiep', GAME.rainLine));
    }
  };

  const newFlight = (first = false) => {
    const s = m.current;
    if (!first) s.flight++;
    s.dest = DESTINATIONS[s.flight % DESTINATIONS.length];
    s.gate = s.dest.gate;
    s.flightNo = s.dest.flight;
    s.phase = 'BOARDING';
    s.phaseStart = Date.now();
    s.boarded = [];
    s.vipWalk = [];
    s.finalCalled = false;
    s.bannerId++;
    // người tương tác gần đây tự có vé chuyến mới (xếp sau người đang chờ)
    const now = Date.now();
    for (const [id, p] of s.people) {
      if (now - p.last < GAME.activeWindowMs && !s.hidden.has(id) && !s.queue.some((q) => q.id === id)) s.queue.push(makePax(id));
    }
    sfx.chime();
    say(rec(`mo-cong-${s.dest.slug}`, GAME.lineGateOpen(s.flightNo, s.dest.doc, s.gate)), true);
    if (rainPending.current) {
      rainPending.current = false;
      setTimeout(startRain, 4000); // để chữ mở cổng hiện xong rồi mới mưa
    }
  };

  const takeoff = () => {
    const s = m.current;
    if (s.phase !== 'BOARDING') return;
    const dest = s.dest;
    s.weather = null;
    void fetchWeather(dest).then((w) => {
      if (w && m.current.dest === dest) m.current.weather = { ...w, slug: dest.slug };
    });
    for (const v of s.vipWalk) boardPax(v.pax);
    s.vipWalk = [];
    s.seats = seatMap(s.boarded);
    s.top = rank(s.boarded).slice(0, 3);
    s.phase = 'SEATING'; // cảnh khoang máy bay: khách bay vào ghế
    s.phaseStart = Date.now();
    sfx.chime();
    say(rec('cat-canh', GAME.lineTakeoff), true);
  };

  const runway = () => {
    const s = m.current;
    s.phase = 'TAKEOFF'; // cảnh đường băng: chạy đà rồi cất cánh
    s.phaseStart = Date.now();
    sfx.engine(GAME.takeoffSeconds);
  };

  const arrive = () => {
    const s = m.current;
    s.phase = 'ARRIVAL';
    s.phaseStart = Date.now();
    sfx.chime();
    // thứ tự: chào mừng -> chúc theo thành phố (cùng giọng loa) -> thời tiết thật -> cảm ơn Top 3; đều ưu tiên để mở cổng chuyến sau không cắt ngang
    say(rec(`ha-canh-${s.dest.slug}`, GAME.lineArrival(s.dest.doc)), true);
    say(rec(`chuc-${s.dest.slug}`, `${L('F', 'E')}: ${s.dest.chuc}`), true);
    const w = s.weather?.slug === s.dest.slug ? s.weather : null;
    if (w) say(GAME.lineWeather(s.dest.doc, w.temp, w.sky), true);
    const names = s.top.map((p) => speakableName(p.name, EN)).filter((n) => n !== 'bạn');
    if (names.length) say(GAME.lineTop(joinNames(names)), true);
  };

  /** Quà: người tặng đi làn Thương Gia / được nâng hạng. Cảm ơn (vé vàng + giọng gọi tên) làm ở onGift; không đọc tên quà, số xu. */
  const giftSilently = (id: string, coins: number) => {
    const s = m.current;
    if (coins >= GAME.bigGiftCoins) startRain();
    const walking = s.vipWalk.find((v) => v.pax.id === id);
    if (walking) return void (walking.pax.coins += coins);
    const inBoarded = s.boarded.find((p) => p.id === id);
    if (inBoarded) {
      inBoarded.coins += coins;
      return;
    }
    const inQueue = s.queue.find((p) => p.id === id);
    const pax = inQueue ?? makePax(id);
    pax.coins += coins;
    if (inQueue) s.queue.splice(s.queue.indexOf(inQueue), 1);
    if (s.phase !== 'BOARDING') return insertQueue(pax); // đang bay: đứng đầu hàng chuyến sau
    // máy bay đủ chỗ: người lên sau cùng (chưa có quà) nhường ghế, đứng đầu hàng chuyến sau
    if (s.boarded.length + s.vipWalk.length >= GAME.seats) {
      const idx = s.boarded.map((p) => !p.coins).lastIndexOf(true);
      if (idx < 0) return insertQueue(pax);
      const [bumped] = s.boarded.splice(idx, 1);
      bumped.priority = true;
      insertQueue(bumped);
    }
    s.vipWalk.push({ pax, until: Date.now() + 2600 });
    if (s.vipWalk.length > 4) boardPax(s.vipWalk.shift()!.pax);
  };

  const showPass = (pax: Pax) => {
    const q = m.current.passQueue;
    if (q.length < 4) q.push(pax); // đông thì bỏ bớt, không làm nghẽn màn hình
  };

  useLiveEvents({
    onStatus: setStatus,

    onChat: (e) => {
      const id = person(e);
      if (!id) return;
      enqueue(id, true).comments++; // bình luận = được lên trước
      render();
    },

    onGift: (e) => {
      const id = person(e);
      if (!id) return;
      const coins = e.diamondCount * e.repeatCount;
      giftSilently(id, coins);
      // cảm ơn: vé vàng hiện đè mọi cảnh + giọng gọi tên (không đọc tên quà, số xu)
      const s = m.current;
      const pax = [...s.vipWalk.map((v) => v.pax), ...s.boarded, ...s.queue].find((p) => p.id === id);
      if (pax && talk.gifts.shouldThank(id, coins, voice.waitingPriority)) {
        showPass(pax);
        say(GAME.thankGift(speakableName(pax.name, EN)), true);
      }
      render();
    },

    onMember: (e) => {
      const id = person(e);
      if (!id) return;
      enqueue(id);
      const spoken = speakableName(m.current.people.get(id)!.name, EN);
      if (spoken !== 'bạn') talk.greeter.add(id, spoken);
      render();
    },

    onFollow: (e) => {
      const id = person(e);
      if (!id) return;
      enqueue(id);
      const name = m.current.people.get(id)!.name;
      if (talk.follows.first(id)) {
        pushPill({ kind: 'user', text: L('💗 Cảm ơn đã theo dõi!', '💗 Thanks for following!'), name, avatar: e.avatar });
        if (voice.waiting < 2) say(GAME.thankFollow(speakableName(name, EN), kenh.current)); // đông thì chỉ hiện chữ
      }
      render();
    },

    onShare: (e) => {
      const id = person(e);
      if (id) enqueue(id);
    },

    onLike: (e) => {
      const s = m.current;
      const id = e.username ? person({ ...e, avatar: s.people.get(e.username)?.avatar ?? '' }) : null;
      if (id) enqueue(id).likes += e.likeCount;
      if (s.likeBase === null) s.likeBase = e.totalLikes - e.likeCount;
      if (e.totalLikes - s.likeBase >= GAME.likesPerRain) {
        s.likeBase += GAME.likesPerRain;
        startRain();
      }
      s.likeProgress = Math.max(0, e.totalLikes - s.likeBase);
      render();
    },

    onControl: (c) => {
      if (c.action === 'setName' && c.text) setChannelName(c.text);
      if (c.action === 'custom' && c.text === 'takeoff') takeoff();
      if (c.action === 'custom' && c.text?.startsWith('hide:')) hide(c.text.slice(5).trim());
      if (c.action === 'custom' && c.text === 'mute') sfx.toggleMute();
      if (!IS_STAGE) return render();
      if (c.action === 'speak' && c.text) voice.say(c.text, true);
      if (c.action === 'setRate' && c.text) voice.rate = Number(c.text) || 1;
      if (c.action === 'reset') {
        voice.stop();
        talk.greeter.reset();
        talk.follows.reset();
        m.current = newModel();
        newFlight(true);
      }
      render();
    },
  });

  /** Ẩn tên theo yêu cầu người xem: gõ username hoặc tên hiển thị */
  const hide = (key: string) => {
    const s = m.current;
    const k = key.replace(/^@/, '').toLowerCase();
    for (const [id, p] of s.people) if (id.toLowerCase() === k || p.name.toLowerCase() === k) s.hidden.add(id);
    const keep = (p: Pax) => !s.hidden.has(p.id);
    s.queue = s.queue.filter(keep);
    s.boarded = s.boarded.filter(keep);
    s.vipWalk = s.vipWalk.filter((v) => keep(v.pax));
    s.passQueue = s.passQueue.filter(keep);
    if (s.pass && !keep(s.pass)) s.pass = null;
    s.seats = s.seats.map((x) => (x.pax && !keep(x.pax) ? { ...x, pax: null } : x));
    s.top = s.top.filter(keep);
    const gone = new Set([...s.hidden].map((id) => s.people.get(id)?.name).filter(Boolean));
    s.pills = s.pills.filter((p) => !gone.has(p.name));
    if (s.pill && gone.has(s.pill.name)) s.pill = null;
    for (const id of s.hidden) s.people.delete(id);
    render();
  };

  // ---------- nhịp game ----------
  useEffect(() => {
    void loaReady.then(() => newFlight(true));
    const t = setInterval(() => {
      const s = m.current;
      const now = Date.now();
      const elapsed = (now - s.phaseStart) / 1000;

      if (s.phase === 'BOARDING') {
        // khách VIP đi hết thảm đỏ thì lên máy bay + hiện vé vàng
        for (const v of s.vipWalk.filter((v) => now >= v.until)) {
          boardPax(v.pax);
          sfx.beep();
        }
        s.vipWalk = s.vipWalk.filter((v) => now < v.until);
        // quầy làm thủ tục cho người đầu hàng
        if (s.queue.length && now - s.lastDesk >= GAME.boardEveryMs && s.boarded.length + s.vipWalk.length < GAME.seats) {
          s.lastDesk = now;
          boardPax(s.queue.shift()!);
          sfx.beep();
          if (now > s.bubbleUntil + 1500) {
            s.bubble = { id: ++uid, text: pick(GAME.staffBubbles)! };
            s.bubbleUntil = now + 1800;
          }
          if (now - s.lastStaffLine > GAME.staffLineEveryMs && !voice.busy) {
            s.lastStaffLine = now;
            const k = Math.floor(Math.random() * GAME.staffLines.length);
            say(rec(`tiep-vien-${k + 1}`, GAME.staffLines[k]));
          }
        }
        if (now > s.bubbleUntil) s.bubble = null;
        const left = GAME.boardingSeconds - elapsed;
        if (!s.finalCalled && (s.boarded.length >= GAME.finalCallAt || left <= GAME.finalCallSecondsLeft)) {
          s.finalCalled = true;
          sfx.chime();
          say(rec(`goi-cuoi-${s.dest.slug}`, GAME.lineFinalCall(s.flightNo, s.dest.doc, s.gate)), true);
          pushPill({ kind: 'pa', text: finalCallText(s) });
        }
        if (s.boarded.length >= GAME.seats || left <= 0) takeoff();
      } else if (s.phase === 'SEATING' && elapsed >= GAME.seatingSeconds) {
        runway();
      } else if (s.phase === 'TAKEOFF' && elapsed >= GAME.takeoffSeconds) {
        arrive();
      } else if (s.phase === 'ARRIVAL' && elapsed >= GAME.arrivalSeconds) {
        newFlight();
      }

      // vé vàng: 3,5 giây mỗi vé
      if (s.pass && now > s.passUntil) s.pass = null;
      if (!s.pass && s.passQueue.length) {
        s.pass = s.passQueue.shift()!;
        s.passUntil = now + 3500;
        sfx.sparkle();
      }
      // dải thông báo: 2,5 giây mỗi tin; hết tin thì hiện thông báo của loa
      if (now > s.pillUntil) {
        s.pill = s.pills.shift() ?? {
          id: ++uid,
          kind: 'pa',
          text: s.phase === 'TAKEOFF'
            ? L('🔒 VUI LÒNG THẮT DÂY AN TOÀN', '🔒 PLEASE FASTEN YOUR SEATBELT')
            : s.phase === 'ARRIVAL'
              ? L(`Chuyến bay ${s.flightNo} đã hạ cánh tại ${s.dest.city}`, `Flight ${s.flightNo} has landed in ${s.dest.city}`)
              : s.finalCalled
            ? finalCallText(s)
            : L(`Chuyến bay ${s.flightNo} đi ${s.dest.city} đang mở cổng ${s.gate}`, `Flight ${s.flightNo} to ${s.dest.city} now boarding at gate ${s.gate}`),
        };
        s.pillUntil = now + 2500;
      }
      render();
    }, 250);
    return () => clearInterval(t);
  }, []);

  // nhắc chia sẻ + đọc khi im lâu (chỉ trang stage có tiếng)
  useEffect(() => {
    if (!IS_STAGE) return;
    const a = setInterval(() => say(pick(GAME.shareLines) ?? ''), GAME.shareReminderEveryMs);
    const b = setInterval(() => {
      if (voice.quietForMs() >= GAME.idleAfterMs) say(pick(GAME.idleLines) ?? '');
    }, 15_000);
    // loa hàng không: ở sảnh, giọng đang rảnh thì cứ ~40 giây đọc 1 câu, đọc hết 12 câu mới lặp
    let lastPa = Date.now();
    let k = 0;
    const c = setInterval(() => {
      if (m.current.phase !== 'BOARDING' || voice.quietForMs() < 3000 || Date.now() - lastPa < GAME.paEveryMs) return;
      lastPa = Date.now();
      say(rec(`thong-bao-${(k % GAME.paLines.length) + 1}`, GAME.paLines[k % GAME.paLines.length]));
      k++;
    }, 2000);
    return () => (clearInterval(a), clearInterval(b), clearInterval(c));
  }, []);

  // D: bật/tắt bảng giả lập trên stage, M: tắt/bật nhạc
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'd' || e.key === 'D') setDebug((d) => !d);
      if (e.key === 'm' || e.key === 'M') sfx.toggleMute();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const s = m.current;
  const elapsed = (Date.now() - s.phaseStart) / 1000;
  return {
    status,
    channelName,
    debug,
    ...s,
    elapsed,
    timeLeft: s.phase === 'BOARDING' ? Math.max(0, Math.ceil(GAME.boardingSeconds - elapsed)) : 0,
  };
}

export type GameState = ReturnType<typeof useGame>;

const finalCallText = (s: { flightNo: string; dest: Destination; gate: string }) =>
  L(`GỌI LẦN CUỐI - Chuyến bay ${s.flightNo} đi ${s.dest.city} - Cổng ${s.gate}`, `FINAL CALL - Flight ${s.flightNo} to ${s.dest.city} - Gate ${s.gate}`);

// ['An', 'Bình'] -> 'bạn An và bạn Bình' (tiếng Anh: 'An and Binh')
function joinNames(names: string[], commasOnly = false) {
  if (EN) return commasOnly || names.length < 2 ? names.join(', ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const spoken = names.map((n) => (n === 'bạn' ? n : `bạn ${n}`));
  if (commasOnly) return spoken.join(', ');
  return spoken.length > 1 ? `${spoken.slice(0, -1).join(', ')} và ${spoken[spoken.length - 1]}` : spoken[0] ?? '';
}
