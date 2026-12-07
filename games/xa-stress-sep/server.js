require('dotenv').config();
const https = require('https');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');

const PORT = Number(process.env.PORT) || 3008;
const ADMIN_PIN = (process.env.ADMIN_PIN || '1234').toString();
let TIKTOK_USERNAME = (process.env.TIKTOK_USERNAME || '').toString().trim();

const TTS_CACHE_DIR = path.join(__dirname, 'data', 'tts-cache');
if (!fs.existsSync(TTS_CACHE_DIR)) {
  fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ==========================================
// 1. TTS PROXY (Google Translate TTS + MD5 Cache)
// ==========================================
app.get('/api/tts', (req, res) => {
  const text = (req.query.text || '').toString().trim();
  if (!text) return res.status(400).send('Missing text parameter');

  const cleanText = text
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
    .slice(0, 180)
    .trim();

  if (!cleanText) return res.status(400).send('Empty clean text');

  const hash = crypto.createHash('md5').update(cleanText).digest('hex');
  const cacheFile = path.join(TTS_CACHE_DIR, `${hash}.mp3`);

  if (fs.existsSync(cacheFile)) {
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    return fs.createReadStream(cacheFile).pipe(res);
  }

  const googleTtsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encodeURIComponent(cleanText)}`;
  const reqOptions = {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
  };

  https.get(googleTtsUrl, reqOptions, (gRes) => {
    if (gRes.statusCode !== 200) {
      return res.status(gRes.statusCode || 502).send('TTS service unavailable');
    }
    res.writeHead(200, {
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'public, max-age=604800'
    });
    const fileStream = fs.createWriteStream(cacheFile);
    gRes.pipe(fileStream);
    gRes.pipe(res);
  }).on('error', (err) => {
    console.error('[TTS Proxy Error]', err.message);
    if (!res.headersSent) res.status(500).send('TTS error');
  });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// ==========================================
// 2. GAME ENGINE STATE & BOSS CONFIG
// ==========================================
const BOSS_PROFILES = [
  { level: 1, name: 'Sếp Bụng Bự', title: 'Trưởng Phòng KPI', maxHp: 1000, skin: 'fat_boss' },
  { level: 2, name: 'Sếp Hói Khó Tính', title: 'Giám Đốc Vận Hành', maxHp: 2500, skin: 'bald_boss' },
  { level: 3, name: 'Sếp Mặt Lạnh', title: 'Phó Tổng Giám Đốc', maxHp: 5000, skin: 'cold_boss' },
  { level: 4, name: 'Đại Boss Tập Đoàn', title: 'Tổng Giám Đốc', maxHp: 10000, skin: 'mega_boss' }
];

const COMMENT_KEYWORDS = [
  'giay', 'nem', 'kpi', 'luong', 'tang ca', 'sep', 'ot', 'deadline', 'stress', 'xa stress'
];

const BOSS_TAUNTS = {
  paper: [
    'Ai vừa ném giấy đấy? Tăng ca đến 10 giờ đêm nhé!',
    'Ném máy bay giấy hả? Trừ 50% thưởng tháng này!',
    'Giấy tờ KPI còn chất đống kia kìa, làm việc đi!'
  ],
  poop: [
    'Á á! Cái gì rơi lên đầu tôi thế này?!',
    'Kinh quá! Bảo vệ đâu, đuổi hết lũ chim này đi!',
    'Trời ơi, vest hiệu của tôi dính bẩn rồi!'
  ],
  slipper: [
    'Ui da! Ai dám phi dép lào vào mặt sếp thế?!',
    'Chống đối cấp trên hả? Viết bản kiểm điểm ngay!',
    'Cú dép này đau điếng thật đấy!'
  ],
  storm: [
    'Ối giời ơi! Mưa bồ câu với nước đá thế này sao làm việc!',
    'Lạnh run hết cả người rồi, tha cho sếp đi mà!',
    'Toàn bộ phòng ban chuẩn bị họp khẩn cấp ngay!'
  ],
  ultimate: [
    'Á! Chủ tịch xuống kiểm tra! Tôi xin lỗi, tôi giảm KPI ngay!',
    'Bom KPI nổ tung văn phòng rồi! Cứu tôi với!',
    'Không xong rồi, sếp đầu hàng vô điều kiện!'
  ],
  rage: [
    'Tức rồi đấy! Giao thêm 200% KPI để tôi hồi máu!',
    'Chưa hạ được tôi đâu! Chuẩn bị tăng ca cả tuần nhé!'
  ],
  healSuccess: [
    'Haha! Giao KPI xong thấy khỏe hẳn! Hồi 30% máu rồi nhé!',
    'Không kết liễu kịp hả? Làm việc tiếp đi các em!'
  ],
  knockout: [
    'Ối giời ơi, sếp ngất rồi! Chúc mừng nhân viên chiến thắng!'
  ]
};

function getBossProfile(level) {
  if (level <= BOSS_PROFILES.length) {
    return { ...BOSS_PROFILES[level - 1] };
  }
  return {
    level,
    name: `Siêu Boss Tập Đoàn Lv.${level}`,
    title: 'Chủ Tịch Hội Đồng KPI',
    maxHp: 10000 + (level - 4) * 5000,
    skin: 'mega_boss'
  };
}

const COMMENT_COOLDOWN_MS = 6000;
const commentCooldowns = new Map();

const LIKE_GOAL = 100;

let rageTimer = null;
let knockoutTimer = null;

const gameState = {
  boss: {
    ...getBossProfile(1),
    hp: 1000,
    status: 'NORMAL', // 'NORMAL' | 'RAGE_HEAL' | 'KNOCKOUT'
    rageUsed: false,
    rageSecondsLeft: 0
  },
  likeMeter: 0,
  likeGoal: LIKE_GOAL,
  totalHits: 0,
  totalCoins: 0,
  players: new Map() // uniqueId -> { uniqueId, nickname, avatar, damage, coins, hits }
};

const tiktokStatus = {
  connected: false,
  connecting: false,
  username: TIKTOK_USERNAME,
  roomId: null,
  error: null
};

let tiktokConn = null;

function normalizeText(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getLeaderboards() {
  const all = Array.from(gameState.players.values());
  const topDamage = [...all]
    .sort((a, b) => b.damage - a.damage)
    .slice(0, 5)
    .map((p, idx) => ({
      rank: idx + 1,
      uniqueId: p.uniqueId,
      nickname: p.nickname,
      avatar: p.avatar,
      damage: p.damage,
      title: idx === 0 ? 'Chiến Thần Xả Stress' : idx === 1 ? 'Thánh Cà Khịa' : 'Nhân Viên Ưu Tú'
    }));

  const topDonors = [...all]
    .filter((p) => p.coins > 0)
    .sort((a, b) => b.coins - a.coins)
    .slice(0, 5)
    .map((p, idx) => ({
      rank: idx + 1,
      uniqueId: p.uniqueId,
      nickname: p.nickname,
      avatar: p.avatar,
      coins: p.coins,
      title: idx === 0 ? 'Nhà Tài Trợ Cứt Chim' : 'Mạnh Thường Quân'
    }));

  return { topDamage, topDonors };
}

function getPublicState() {
  return {
    boss: { ...gameState.boss },
    likeMeter: gameState.likeMeter,
    likeGoal: gameState.likeGoal,
    totalHits: gameState.totalHits,
    totalCoins: gameState.totalCoins,
    leaderboards: getLeaderboards(),
    tiktok: { ...tiktokStatus },
    heartMeTier: HEART_ME_TIER
  };
}

function broadcastState() {
  io.emit('game:state', getPublicState());
}

function clearTimers() {
  if (rageTimer) {
    clearInterval(rageTimer);
    rageTimer = null;
  }
  if (knockoutTimer) {
    clearTimeout(knockoutTimer);
    knockoutTimer = null;
  }
}

function startNextBoss(level) {
  clearTimers();
  const profile = getBossProfile(level);
  gameState.boss = {
    ...profile,
    hp: profile.maxHp,
    status: 'NORMAL',
    rageUsed: false,
    rageSecondsLeft: 0
  };
  broadcastState();
  io.emit('game:boss_spawn', {
    boss: gameState.boss,
    taunt: `${profile.name} (${profile.title}) đã vào phòng làm việc! Hãy xả stress đi!`
  });
}

function triggerRageHeal() {
  if (gameState.boss.rageUsed || gameState.boss.status !== 'NORMAL') return;
  gameState.boss.rageUsed = true;
  gameState.boss.status = 'RAGE_HEAL';
  gameState.boss.rageSecondsLeft = 15;

  const taunt = pickRandom(BOSS_TAUNTS.rage);
  io.emit('game:rage_heal', {
    secondsLeft: 15,
    taunt
  });
  broadcastState();

  rageTimer = setInterval(() => {
    if (gameState.boss.status !== 'RAGE_HEAL') {
      clearInterval(rageTimer);
      rageTimer = null;
      return;
    }
    gameState.boss.rageSecondsLeft -= 1;
    if (gameState.boss.rageSecondsLeft <= 0) {
      clearInterval(rageTimer);
      rageTimer = null;
      const healAmount = Math.round(gameState.boss.maxHp * 0.3);
      gameState.boss.hp = Math.min(gameState.boss.maxHp, gameState.boss.hp + healAmount);
      gameState.boss.status = 'NORMAL';
      gameState.boss.rageSecondsLeft = 0;
      io.emit('game:boss_healed', {
        healAmount,
        taunt: pickRandom(BOSS_TAUNTS.healSuccess)
      });
      broadcastState();
    } else {
      io.emit('game:rage_tick', { secondsLeft: gameState.boss.rageSecondsLeft });
    }
  }, 1000);
}

function triggerKnockout(finisher) {
  clearTimers();
  gameState.boss.hp = 0;
  gameState.boss.status = 'KNOCKOUT';
  gameState.boss.rageSecondsLeft = 0;

  const nextLevel = gameState.boss.level + 1;
  io.emit('game:knockout', {
    defeatedBoss: { ...gameState.boss },
    finisher,
    taunt: pickRandom(BOSS_TAUNTS.knockout),
    nextLevel
  });
  broadcastState();

  knockoutTimer = setTimeout(() => {
    startNextBoss(nextLevel);
  }, 4000);
}

function recordPlayer(user, damage, coins) {
  const uniqueId = user.uniqueId || user.nickname || 'anonymous';
  const existing = gameState.players.get(uniqueId) || {
    uniqueId,
    nickname: user.nickname || uniqueId,
    avatar: user.avatar || '',
    damage: 0,
    coins: 0,
    hits: 0
  };
  existing.nickname = user.nickname || existing.nickname;
  if (user.avatar) existing.avatar = user.avatar;
  existing.damage += damage;
  existing.coins += coins;
  existing.hits += 1;
  gameState.players.set(uniqueId, existing);
}

function applyAttack({ user, weapon, tier, damage, coins = 0, count = 1, label, tauntCategory }) {
  if (gameState.boss.status === 'KNOCKOUT') return;

  recordPlayer(user, damage, coins);
  gameState.totalHits += count;
  gameState.totalCoins += coins;

  gameState.boss.hp = Math.max(0, gameState.boss.hp - damage);

  const taunt = tauntCategory && BOSS_TAUNTS[tauntCategory]
    ? pickRandom(BOSS_TAUNTS[tauntCategory])
    : '';

  io.emit('game:attack', {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    user: {
      uniqueId: user.uniqueId || 'guest',
      nickname: user.nickname || 'Nhân viên ẩn danh',
      avatar: user.avatar || ''
    },
    weapon,
    tier,
    damage,
    coins,
    count,
    label,
    taunt,
    bossHp: gameState.boss.hp,
    bossMaxHp: gameState.boss.maxHp
  });

  if (gameState.boss.hp <= 0) {
    triggerKnockout(user);
    return;
  }

  const hpRatio = gameState.boss.hp / gameState.boss.maxHp;
  if (hpRatio <= 0.2 && !gameState.boss.rageUsed && gameState.boss.status === 'NORMAL') {
    triggerRageHeal();
  } else {
    broadcastState();
  }
}

function handleLikeEvent(user, likeCount) {
  if (gameState.boss.status === 'KNOCKOUT') return;
  gameState.likeMeter += likeCount;
  if (gameState.likeMeter >= gameState.likeGoal) {
    const flocks = Math.floor(gameState.likeMeter / gameState.likeGoal);
    gameState.likeMeter = gameState.likeMeter % gameState.likeGoal;
    applyAttack({
      user,
      weapon: 'pigeon_flock',
      tier: 1,
      damage: 80 * flocks,
      coins: 0,
      count: flocks,
      label: 'Triệu Hồi Đàn Chim Bồ Câu!',
      tauntCategory: 'poop'
    });
  } else {
    io.emit('game:like_progress', {
      likeMeter: gameState.likeMeter,
      likeGoal: gameState.likeGoal
    });
  }
}

let HEART_ME_TIER = Math.min(4, Math.max(1, Math.round(Number(process.env.HEART_ME_TIER) || 2)));

function isHeartMeGift(giftName = '') {
  const norm = String(giftName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
  return norm.includes('heart me') || norm.includes('tim doi') || norm.includes('team heart');
}

function classifyGiftByTier(tier, giftName) {
  if (tier >= 4) {
    return {
      tier: 4,
      weapon: Math.random() < 0.5 ? 'chairman_visit' : 'kpi_bomb',
      damagePerUnit: 2500,
      label: giftName || 'Siêu Bom KPI / Chủ Tịch Kiểm Tra',
      tauntCategory: 'ultimate'
    };
  }
  if (tier === 3) {
    return {
      tier: 3,
      weapon: Math.random() < 0.5 ? 'pigeon_storm' : 'ice_bucket',
      damagePerUnit: 650,
      label: giftName || 'Mưa Cứt Chim / Xô Nước Đá',
      tauntCategory: 'storm'
    };
  }
  if (tier === 2) {
    return {
      tier: 2,
      weapon: Math.random() < 0.5 ? 'slipper' : 'milk_tea',
      damagePerUnit: 180,
      label: giftName || 'Phi Dép Lào / Tạt Trà Sữa',
      tauntCategory: 'slipper'
    };
  }
  return {
    tier: 1,
    weapon: Math.random() < 0.5 ? 'bird_poop' : 'rotten_egg',
    damagePerUnit: 50,
    label: giftName || 'Ném Cứt Chim / Trứng Thối',
    tauntCategory: 'poop'
  };
}

function classifyGift(diamondCount, giftName) {
  if (isHeartMeGift(giftName)) {
    return classifyGiftByTier(HEART_ME_TIER, '🧡 Tim đội (Heart Me)');
  }
  if (diamondCount >= 100) return classifyGiftByTier(4, giftName);
  if (diamondCount >= 20) return classifyGiftByTier(3, giftName);
  if (diamondCount >= 5) return classifyGiftByTier(2, giftName);
  return classifyGiftByTier(1, giftName);
}

// ==========================================
// 3. TIKTOK LIVE CONNECTOR
// ==========================================
function extractUser(data) {
  const u = data?.user || data || {};
  return {
    uniqueId: u.uniqueId || data?.uniqueId || 'viewer',
    nickname: u.nickname || data?.nickname || u.uniqueId || 'Khán giả',
    avatar: u.profilePictureUrl || data?.profilePictureUrl || (u.avatarThumb?.urlList?.[0]) || ''
  };
}

async function connectTikTok(username) {
  const cleanUser = (username || '').replace(/^@/, '').trim();
  if (!cleanUser) throw new Error('Username TikTok không được để trống');

  await disconnectTikTok();

  tiktokStatus.connecting = true;
  tiktokStatus.connected = false;
  tiktokStatus.username = cleanUser;
  tiktokStatus.error = null;
  io.emit('tiktok:status', tiktokStatus);

  const conn = new TikTokLiveConnection(cleanUser, {
    processInitialData: true,
    fetchRoomInfoOnConnect: false,
    enableExtendedGiftInfo: false
  });
  tiktokConn = conn;

  conn.on(WebcastEvent.CHAT, (data) => {
    const comment = normalizeText(data.comment);
    const hasKeyword = COMMENT_KEYWORDS.some((kw) => comment.includes(kw));
    if (!hasKeyword) return;

    const user = extractUser(data);
    const now = Date.now();
    const last = commentCooldowns.get(user.uniqueId) || 0;
    if (now - last < COMMENT_COOLDOWN_MS) return;
    commentCooldowns.set(user.uniqueId, now);

    const weapon = Math.random() < 0.6 ? 'paper_plane' : 'crumpled_paper';
    applyAttack({
      user,
      weapon,
      tier: 0,
      damage: 15,
      coins: 0,
      count: 1,
      label: 'Ném Máy Bay Giấy',
      tauntCategory: 'paper'
    });
  });

  conn.on(WebcastEvent.LIKE, (data) => {
    const user = extractUser(data);
    const count = Number(data.likeCount) || 1;
    handleLikeEvent(user, count);
  });

  conn.on(WebcastEvent.FOLLOW, (data) => {
    const user = extractUser(data);
    applyAttack({
      user,
      weapon: 'slipper',
      tier: 2,
      damage: 35,
      coins: 0,
      count: 1,
      label: 'Nhân Viên Mới Ném Dép Lào!',
      tauntCategory: 'slipper'
    });
  });

  conn.on(WebcastEvent.GIFT, (data) => {
    if (data.giftType === 1 && !data.repeatEnd) return;
    const user = extractUser(data);
    const count = Math.max(1, Number(data.repeatCount) || 1);
    const diamondPerUnit = Math.max(1, Number(data.diamondCount ?? data.giftDetails?.diamondCount) || 1);
    const giftName = data.giftName || data.giftDetails?.giftName;
    const totalCoins = diamondPerUnit * count;
    const cfg = classifyGift(diamondPerUnit, giftName);

    applyAttack({
      user,
      weapon: cfg.weapon,
      tier: cfg.tier,
      damage: cfg.damagePerUnit * count,
      coins: totalCoins,
      count,
      label: `${cfg.label}${count > 1 ? ` x${count}` : ''}`,
      tauntCategory: cfg.tauntCategory
    });
  });

  conn.on(ControlEvent.DISCONNECTED, () => {
    tiktokStatus.connected = false;
    tiktokStatus.connecting = false;
    io.emit('tiktok:status', tiktokStatus);
  });

  conn.on(ControlEvent.ERROR, (err) => {
    tiktokStatus.error = err?.message || String(err);
    console.warn('[TikTok Live Warning]', tiktokStatus.error);
    io.emit('tiktok:status', tiktokStatus);
  });

  try {
    const state = await conn.connect();
    tiktokStatus.connected = true;
    tiktokStatus.connecting = false;
    tiktokStatus.roomId = state?.roomId || null;
    tiktokStatus.error = null;
    io.emit('tiktok:status', tiktokStatus);
    return tiktokStatus;
  } catch (err) {
    tiktokStatus.connected = false;
    tiktokStatus.connecting = false;
    tiktokStatus.error = err.message || 'Không thể kết nối TikTok Live';
    io.emit('tiktok:status', tiktokStatus);
    throw err;
  }
}

async function disconnectTikTok() {
  if (tiktokConn) {
    try {
      await tiktokConn.disconnect();
    } catch (_) {
      // ignore
    }
    tiktokConn = null;
  }
  tiktokStatus.connected = false;
  tiktokStatus.connecting = false;
  tiktokStatus.roomId = null;
  io.emit('tiktok:status', tiktokStatus);
}

// ==========================================
// 4. ADMIN API (PIN PROTECTED)
// ==========================================
function requireAdmin(req, res, next) {
  const pin = (req.headers['x-admin-pin'] || req.body?.pin || req.query?.pin || '').toString();
  if (pin !== ADMIN_PIN) {
    return res.status(401).json({ ok: false, error: 'Sai mã PIN Admin' });
  }
  next();
}

app.post('/admin/api/auth', (req, res) => {
  const pin = (req.body?.pin || '').toString();
  if (pin !== ADMIN_PIN) {
    return res.status(401).json({ ok: false, error: 'Sai mã PIN' });
  }
  res.json({ ok: true });
});

app.get('/admin/api/state', requireAdmin, (req, res) => {
  res.json({ ok: true, state: getPublicState() });
});

app.post('/admin/api/tiktok/connect', requireAdmin, async (req, res) => {
  try {
    const status = await connectTikTok(req.body?.username);
    res.json({ ok: true, status });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/admin/api/tiktok/disconnect', requireAdmin, async (req, res) => {
  await disconnectTikTok();
  res.json({ ok: true, status: tiktokStatus });
});

app.post('/admin/api/test-action', requireAdmin, (req, res) => {
  const { type, nickname } = req.body || {};
  const testUser = {
    uniqueId: `tester_${(nickname || 'dev').toLowerCase().replace(/\s+/g, '_')}`,
    nickname: nickname || 'Nhân Viên Test',
    avatar: ''
  };

  switch (type) {
    case 'comment':
      applyAttack({
        user: testUser,
        weapon: Math.random() < 0.5 ? 'paper_plane' : 'crumpled_paper',
        tier: 0,
        damage: 15,
        coins: 0,
        count: 1,
        label: 'Ném Máy Bay Giấy (Test)',
        tauntCategory: 'paper'
      });
      break;
    case 'like100':
      handleLikeEvent(testUser, 100);
      break;
    case 'follow':
      applyAttack({
        user: testUser,
        weapon: 'slipper',
        tier: 2,
        damage: 35,
        coins: 0,
        count: 1,
        label: 'Follow Mới Ném Dép Lào! (Test)',
        tauntCategory: 'slipper'
      });
      break;
    case 'gift_t1': {
      const cfg = classifyGift(1);
      applyAttack({
        user: testUser,
        weapon: cfg.weapon,
        tier: 1,
        damage: cfg.damagePerUnit,
        coins: 1,
        count: 1,
        label: `${cfg.label} (Test 1 xu)`,
        tauntCategory: cfg.tauntCategory
      });
      break;
    }
    case 'gift_t2': {
      const cfg = classifyGift(5);
      applyAttack({
        user: testUser,
        weapon: cfg.weapon,
        tier: 2,
        damage: cfg.damagePerUnit,
        coins: 5,
        count: 1,
        label: `${cfg.label} (Test 5 xu)`,
        tauntCategory: cfg.tauntCategory
      });
      break;
    }
    case 'gift_t3': {
      const cfg = classifyGift(20);
      applyAttack({
        user: testUser,
        weapon: cfg.weapon,
        tier: 3,
        damage: cfg.damagePerUnit,
        coins: 20,
        count: 1,
        label: `${cfg.label} (Test 20 xu)`,
        tauntCategory: cfg.tauntCategory
      });
      break;
    }
    case 'gift_t4': {
      const cfg = classifyGift(100);
      applyAttack({
        user: testUser,
        weapon: cfg.weapon,
        tier: 4,
        damage: cfg.damagePerUnit,
        coins: 100,
        count: 1,
        label: `${cfg.label} (Test 100 xu)`,
        tauntCategory: cfg.tauntCategory
      });
      break;
    }
    case 'gift_heart_me': {
      const cfg = classifyGift(1, 'Heart Me');
      applyAttack({
        user: testUser,
        weapon: cfg.weapon,
        tier: cfg.tier,
        damage: cfg.damagePerUnit,
        coins: 1,
        count: 1,
        label: `${cfg.label} (Test 1 xu)`,
        tauntCategory: cfg.tauntCategory
      });
      break;
    }
    default:
      return res.status(400).json({ ok: false, error: 'Loại test không hợp lệ' });
  }

  res.json({ ok: true, state: getPublicState() });
});

app.post('/admin/api/heart-me-tier', requireAdmin, (req, res) => {
  const tier = Math.round(Number(req.body?.tier));
  if (!Number.isFinite(tier) || tier < 1 || tier > 4) {
    return res.status(400).json({ ok: false, error: 'Tier Tim đội phải từ 1 đến 4' });
  }
  HEART_ME_TIER = tier;
  console.log(`🧡 [Tim đội] Đã cập nhật HEART_ME_TIER = Tier ${HEART_ME_TIER}`);
  broadcastState();
  res.json({ ok: true, heartMeTier: HEART_ME_TIER, state: getPublicState() });
});

app.post('/admin/api/boss/adjust', requireAdmin, (req, res) => {
  const { action, value } = req.body || {};
  switch (action) {
    case 'setHp': {
      const hp = Math.max(0, Math.min(gameState.boss.maxHp, Number(value) || 0));
      gameState.boss.hp = hp;
      if (hp === 0) {
        triggerKnockout({ uniqueId: 'admin', nickname: 'Admin', avatar: '' });
      } else {
        broadcastState();
      }
      break;
    }
    case 'heal': {
      clearTimers();
      gameState.boss.hp = gameState.boss.maxHp;
      gameState.boss.status = 'NORMAL';
      gameState.boss.rageUsed = false;
      gameState.boss.rageSecondsLeft = 0;
      broadcastState();
      break;
    }
    case 'nextLevel':
      startNextBoss(gameState.boss.level + 1);
      break;
    case 'resetGame':
      gameState.players.clear();
      gameState.likeMeter = 0;
      gameState.totalHits = 0;
      gameState.totalCoins = 0;
      startNextBoss(1);
      break;
    case 'resetLeaderboard':
      gameState.players.clear();
      broadcastState();
      break;
    default:
      return res.status(400).json({ ok: false, error: 'Action không hợp lệ' });
  }
  res.json({ ok: true, state: getPublicState() });
});

// ==========================================
// 5. SOCKET.IO & STARTUP
// ==========================================
io.on('connection', (socket) => {
  socket.emit('game:state', getPublicState());
});

server.listen(PORT, () => {
  console.log(`🎮 [Xả Stress Sếp] Server đang chạy tại http://localhost:${PORT}`);
  console.log(`🛠️  [Admin Panel] http://localhost:${PORT}/admin.html (PIN: ${ADMIN_PIN})`);
  if (TIKTOK_USERNAME) {
    connectTikTok(TIKTOK_USERNAME).catch((err) => {
      console.warn(`[TikTok AutoConnect] Lỗi kết nối @${TIKTOK_USERNAME}: ${err.message}`);
    });
  }
});
