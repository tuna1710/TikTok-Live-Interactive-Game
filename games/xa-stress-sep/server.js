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
  { level: 1, name: 'Sếp Bụng Bự', title: 'Trưởng Phòng KPI', maxHp: 10000, skin: 'fat_boss' },
  { level: 2, name: 'Sếp Hói Khó Tính', title: 'Giám Đốc Vận Hành', maxHp: 10000, skin: 'bald_boss' },
  { level: 3, name: 'Sếp Mặt Lạnh', title: 'Phó Tổng Giám Đốc', maxHp: 10000, skin: 'cold_boss' },
  { level: 4, name: 'Đại Boss Tập Đoàn', title: 'Tổng Giám Đốc', maxHp: 10000, skin: 'mega_boss' }
];

const COMMENT_KEYWORDS = [
  'giay', 'nem', 'kpi', 'luong', 'tang ca', 'sep', 'ot', 'deadline', 'stress', 'xa stress'
];

const BOSS_TAUNTS = {
  paper: [
    'Ê {name}, vừa ném máy bay giấy hả? Tăng ca đến 10 giờ đêm nhé!',
    '{name} ném giấy kiểu gì mà phi thẳng vào mũi sếp thế này?!',
    'Giấy A4 của {name} sắc hơn dao cạo, rách cả cà vạt anh rồi!',
    'Deadline chưa xong mà {name} dám lấy báo cáo chọi sếp à?!',
    '{name} ơi là {name}, trừ 50% thưởng tháng này vì tội nghịch giấy!',
    'Cả xấp hồ sơ bay vào mặt, {name} định cho sếp ngộp thở luôn hả?!',
    'Giấy tờ KPI còn chất đống kia kìa {name}, làm việc đi!',
    'Á à {name}, phản đối tăng ca bằng cách phi máy bay giấy hả?!',
    'Chết cha {name} ném trúng ly cà phê của anh rồi!!',
    'Sếp bảo chạy KPI chứ không bảo {name} lấy KPI chọi vỡ kính sếp!'
  ],
  poop: [
    'Á á {name} ơi! Cái gì rơi lên đầu sếp thế này?!',
    'Kinh quá {name} ơi! Bảo vệ đâu, đuổi hết lũ chim này đi!',
    'Trời ơi {name}, bộ vest Ý của tôi dính đầy cứt chim rồi!!',
    '{name} thuê chim bồ câu đánh bom hội nghị lên đầu sếp hả?!',
    'Thối ngất cả phòng họp vì quả trứng thối của {name} rồi!!',
    'Ối giời ơi {name}, đầu sếp biến thành bãi đáp chim bồ câu rồi kìa!',
    'Ghi sổ đen: {name} tấn công lãnh đạo bằng vũ khí sinh học!',
    'Hu hu {name} ác vừa thôi, vừa gội đầu sáng nay xong đấy!!',
    'Cảm ơn {name} đã tặng {gift}, nhưng sao lại ném thẳng lên đầu sếp?!'
  ],
  slipper: [
    'Ui da {name}! Ai cho tháo dép trong giờ làm việc phi vào mặt sếp?!',
    '{name} ơi là {name}, dép lào mà bay rát mặt thế?! Ghi sổ ngay!',
    'Trán sếp in nguyên dấu dép tổ ong của {name} rồi kìa trời ơi!',
    '{name} gan to bằng trời rồi! Dám tạt trà sữa thẳng mặt giám đốc!',
    'Trân châu đường đen của {name} chui thẳng vào lỗ mũi sếp rồi huhu!',
    'Cú dép của {name} đau điếng thật đấy, mai ra đứng cổng bảo vệ nhé!',
    'Bộ vest 20 triệu của anh ướt nhẹp mùi trà sữa của {name} rồi!!',
    'Ôi cái mặt tiền của sếp bị dép của {name} đóng dấu đỏ chót rồi!',
    '{name} chơi lớn tặng {gift} ({coins} xu) mà phi rát mặt sếp quá!!'
  ],
  storm: [
    'Ối giời ơi {name}! Mưa bồ câu với nước đá thế này sao làm việc!',
    'Lạnh run hết cả người rồi {name} ơi, tha cho sếp đi mà!',
    'Toàn bộ phòng ban chuẩn bị họp khẩn cấp! {name} làm phản rồi!',
    '{name} hất nguyên xô nước đá vào người sếp, đóng băng luôn rồi!!',
    'Cứu tôi với! Cơn bão chim của {name} đánh sập phòng giám đốc rồi!',
    'Rét cắt da cắt thịt luôn {name} ơi, anh hứa giảm KPI mà!!',
    'Mưa bom bão đạn thế này thì sếp sống sao nổi hả {name}?!',
    '{name} định cho sếp cảm lạnh nghỉ ốm cả tuần luôn hả trời?!',
    'Quá dữ {name} ơi! {gift} ({coins} xu) làm sếp đóng băng luôn rồi!!'
  ],
  ultimate: [
    'Á! Chủ tịch xuống kiểm tra! {name} ơi tôi xin lỗi, tôi giảm KPI ngay!',
    'Bom KPI của {name} nổ tung văn phòng rồi! Cứu tôi với!!',
    'Không xong rồi {name} ơi, sếp đầu hàng vô điều kiện!',
    '{name} kích hoạt đòn hủy diệt! Ghế giám đốc bay màu luôn rồi!!',
    'Trời ơi {name} gọi cả Chủ tịch đến dằn mặt sếp luôn hả?!',
    'Toang thật rồi {name} ơi, bay sạch thưởng quý lẫn ghế ngồi rồi!!',
    'Cấp cứu 115 ơi! {name} cho nổ tung cả phòng họp rồi!!',
    'Xin {name} tha mạng, từ mai anh cho nhân viên về lúc 5 giờ chiều!',
    'Đỉnh nóc {name} ơi! Quà {gift} ({coins} xu) thổi bay ghế giám đốc luôn rồi!!'
  ],
  rage: [
    'Tức rồi đấy! Giao thêm 200% KPI để tôi hồi máu!',
    'Chưa hạ được tôi đâu! Chuẩn bị tăng ca cả tuần nhé!',
    'Máu sếp sắp cạn nhưng ý chí bóc lột vẫn còn! Hồi máu ngay!',
    'Đừng hòng nghỉ sớm! Mở bảng Excel lên tăng ca tiếp cho tôi!'
  ],
  healSuccess: [
    'Haha! Giao KPI xong thấy khỏe hẳn! Hồi 30% máu rồi nhé!',
    'Không kết liễu kịp hả? Làm việc tiếp đi các em!',
    'Sếp hồi sinh rồi đây! Tối nay ở lại làm bù hết nhé!'
  ],
  knockout: [
    'Ối giời ơi, {name} hạ gục sếp rồi! Nhân viên toàn thắng!',
    'Sếp ngất xỉu luôn rồi {name} ơi! Hôm nay cả phòng được nghỉ sớm!',
    'Đầu hàng vô điều kiện! {name} chính thức lên làm sếp thay anh luôn đi!',
    'Huhu {name} đánh đau quá, sếp xin nghỉ phép năm đây!!'
  ],
  timeoutMock: [
    'Hết 7 phút rồi mấy đứa ơi! Đánh kiểu này thì cuối năm khỏi thưởng Tết nhé!',
    'Hahaha! Tưởng thế nào, 7 phút trôi qua mà sếp vẫn ngồi rung đùi uống cà phê đây!',
    'Sức mấy mà hạ được sếp? Quay lại bàn làm nốt 300% KPI tiếp đi các em!',
    'Ôi dào, gãi ngứa cho sếp suốt 7 phút mà cũng đòi xả stress à? Tăng ca đến sáng nhé!',
    'Thua rồi nha mấy cưng! Sếp bất tử, còn các em thì chuẩn bị ký biên bản OT đi!',
    'Haha! 7 phút rồi vẫn chưa đổ nổi cọng tóc của sếp! Làm việc tiếp đi!',
    'Quá yếu! Với năng suất ném thế này, tháng sau anh cắt luôn tiền phụ cấp cơm trưa!',
    'Hết giờ! Nhân viên toàn tập thất bại, sếp chính thức tăng KPI gấp đôi ván mới!',
    'Hahaha, cảm ơn các em đã mát-xa cho sếp suốt 7 phút! Giờ thì cày tiếp đi!',
    'Đòi lật đổ sếp trong 7 phút à? Mơ đi nhé, mở Excel lên mà báo cáo ngay!'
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
    maxHp: 10000,
    skin: 'mega_boss'
  };
}

const COMMENT_COOLDOWN_MS = 1500;
const commentCooldowns = new Map();

const LIKE_GOAL = 100;
const SHIELD_COOLDOWN_MS = 20000;
const DODGE_COOLDOWN_MS = 25000;

let rageTimer = null;
let knockoutTimer = null;
let voteInterval = null;
let roundInterval = null;
let timeoutResetTimer = null;
const VOTE_DURATION_SEC = 40;
const ROUND_DURATION_SEC = 420; // 7 phút

const bossVoteState = {
  active: false,
  secondsLeft: 0,
  counts: { 1: 0, 2: 0, 3: 0, 4: 0 },
  voters: new Map(), // uniqueId -> choice (1..4)
  recentVotes: [],   // [{ voter, choice }]
  defeatedBoss: null,
  finisher: null,
  defeatTaunt: ''
};

const gameState = {
  boss: {
    ...getBossProfile(1),
    hp: 10000,
    status: 'NORMAL', // 'NORMAL' | 'RAGE_HEAL' | 'KNOCKOUT'
    rageUsed: false,
    rageSecondsLeft: 0,
    playerBoss: null, // { uniqueId, nickname, avatar }
    shieldHp: 0,
    maxShieldHp: 0,
    shieldUntil: 0,
    dodgeUntil: 0,
    lastShieldAt: 0,
    lastDodgeAt: 0
  },
  roundSecondsLeft: ROUND_DURATION_SEC,
  likeMeter: 0,
  likeGoal: LIKE_GOAL,
  totalHits: 0,
  totalCoins: 0,
  totalComments: 0,
  recentComments: [],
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
    .slice(0, 8)
    .map((p, idx) => ({
      rank: idx + 1,
      uniqueId: p.uniqueId,
      nickname: p.nickname,
      avatar: p.avatar,
      damage: p.damage,
      hits: p.hits,
      title: idx === 0 ? 'Chiến Thần Xả Stress' : idx === 1 ? 'Thánh Cà Khịa' : 'Nhân Viên Ưu Tú'
    }));

  const topDonors = [...all]
    .filter((p) => p.coins > 0)
    .sort((a, b) => b.coins - a.coins)
    .slice(0, 8)
    .map((p, idx) => ({
      rank: idx + 1,
      uniqueId: p.uniqueId,
      nickname: p.nickname,
      avatar: p.avatar,
      coins: p.coins,
      hits: p.hits,
      title: idx === 0 ? 'Nhà Tài Trợ Cứt Chim' : 'Mạnh Thường Quân'
    }));

  return { topDamage, topDonors };
}

function getPublicState() {
  return {
    boss: { ...gameState.boss },
    roundSecondsLeft: gameState.roundSecondsLeft,
    roundDurationSec: ROUND_DURATION_SEC,
    likeMeter: gameState.likeMeter,
    likeGoal: gameState.likeGoal,
    totalHits: gameState.totalHits,
    totalCoins: gameState.totalCoins,
    totalComments: gameState.totalComments,
    recentComments: gameState.recentComments,
    leaderboards: getLeaderboards(),
    tiktok: { ...tiktokStatus },
    heartMeTier: HEART_ME_TIER,
    bossVoting: getBossVotingPublicState()
  };
}

function getBossVotingPublicState() {
  return {
    active: bossVoteState.active,
    secondsLeft: bossVoteState.secondsLeft,
    counts: { ...bossVoteState.counts },
    recentVotes: bossVoteState.recentVotes.slice(0, 5),
    defeatedBoss: bossVoteState.defeatedBoss,
    finisher: bossVoteState.finisher,
    defeatTaunt: bossVoteState.defeatTaunt,
    profiles: BOSS_PROFILES
  };
}

function broadcastState() {
  io.emit('game:state', getPublicState());
}

function emitCommentEvent(payload) {
  gameState.totalComments += 1;
  gameState.recentComments.unshift(payload);
  if (gameState.recentComments.length > 10) {
    gameState.recentComments.length = 10;
  }
  io.emit('game:comment', payload);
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
  if (voteInterval) {
    clearInterval(voteInterval);
    voteInterval = null;
  }
  if (roundInterval) {
    clearInterval(roundInterval);
    roundInterval = null;
  }
  if (timeoutResetTimer) {
    clearTimeout(timeoutResetTimer);
    timeoutResetTimer = null;
  }
}

function triggerBossTimeout() {
  clearTimers();
  resetBossVoting();
  const baseTaunt = pickRandom(BOSS_TAUNTS.timeoutMock);
  const taunt = gameState.boss.playerBoss
    ? `👑 Sếp ${gameState.boss.playerBoss.nickname} toàn thắng! ${baseTaunt}`
    : baseTaunt;
  gameState.roundSecondsLeft = 0;

  io.emit('game:timeout_lose', {
    boss: { ...gameState.boss },
    taunt,
    resetInSec: 5
  });
  broadcastState();

  timeoutResetTimer = setTimeout(() => {
    gameState.players.clear();
    gameState.likeMeter = 0;
    gameState.totalHits = 0;
    gameState.totalCoins = 0;
    startNextBoss(1);
  }, 5000);
}

function startRoundTimer() {
  if (roundInterval) {
    clearInterval(roundInterval);
    roundInterval = null;
  }
  gameState.roundSecondsLeft = ROUND_DURATION_SEC;
  io.emit('game:round_tick', { roundSecondsLeft: gameState.roundSecondsLeft });

  roundInterval = setInterval(() => {
    if (bossVoteState.active || gameState.boss.status === 'KNOCKOUT') return;

    const now = Date.now();
    let shieldExpired = false;
    if (gameState.boss.shieldHp > 0 && gameState.boss.shieldUntil > 0 && now >= gameState.boss.shieldUntil) {
      gameState.boss.shieldHp = 0;
      gameState.boss.maxShieldHp = 0;
      gameState.boss.shieldUntil = 0;
      shieldExpired = true;
    }
    if (gameState.boss.dodgeUntil > 0 && now >= gameState.boss.dodgeUntil) {
      gameState.boss.dodgeUntil = 0;
      shieldExpired = true;
    }
    if (shieldExpired) {
      broadcastState();
    }

    gameState.roundSecondsLeft = Math.max(0, gameState.roundSecondsLeft - 1);
    io.emit('game:round_tick', { roundSecondsLeft: gameState.roundSecondsLeft });
    if (gameState.roundSecondsLeft <= 0) {
      triggerBossTimeout();
    }
  }, 1000);
}

function resetBossVoting() {
  bossVoteState.active = false;
  bossVoteState.secondsLeft = 0;
  bossVoteState.counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  bossVoteState.voters.clear();
  bossVoteState.recentVotes = [];
  bossVoteState.defeatedBoss = null;
  bossVoteState.finisher = null;
  bossVoteState.defeatTaunt = '';
}

function buildFreshBoss(profile, level) {
  return {
    ...profile,
    level,
    hp: profile.maxHp,
    status: 'NORMAL',
    rageUsed: false,
    rageSecondsLeft: 0,
    playerBoss: null,
    shieldHp: 0,
    maxShieldHp: 0,
    shieldUntil: 0,
    dodgeUntil: 0,
    lastShieldAt: 0,
    lastDodgeAt: 0
  };
}

function spawnBossByChoice(choice, targetLevel = null) {
  clearTimers();
  resetBossVoting();
  const idx = Math.min(BOSS_PROFILES.length, Math.max(1, Math.round(Number(choice) || 1)));
  const baseProfile = BOSS_PROFILES[idx - 1];
  const level = targetLevel !== null ? targetLevel : gameState.boss.level + 1;
  gameState.boss = buildFreshBoss(baseProfile, level);
  startRoundTimer();
  broadcastState();
  io.emit('game:boss_spawn', {
    boss: gameState.boss,
    taunt: `${baseProfile.name} (${baseProfile.title}) đã vào phòng! Ai tặng 1 xu đầu tiên sẽ lên làm Sếp!`
  });
}

function startNextBoss(level) {
  clearTimers();
  resetBossVoting();
  const profile = getBossProfile(level);
  gameState.boss = buildFreshBoss(profile, level);
  startRoundTimer();
  broadcastState();
  io.emit('game:boss_spawn', {
    boss: gameState.boss,
    taunt: `${profile.name} (${profile.title}) đã vào phòng! Ai tặng 1 xu đầu tiên sẽ lên làm Sếp!`
  });
}

function castBossVote(user, choice) {
  if (!bossVoteState.active) return;
  const c = Math.round(Number(choice));
  if (c < 1 || c > 4) return;
  const uid = user?.uniqueId || user?.nickname || 'guest';
  const prev = bossVoteState.voters.get(uid);
  if (prev && prev >= 1 && prev <= 4) {
    bossVoteState.counts[prev] = Math.max(0, bossVoteState.counts[prev] - 1);
  }
  bossVoteState.voters.set(uid, c);
  bossVoteState.counts[c] = (bossVoteState.counts[c] || 0) + 1;
  bossVoteState.recentVotes.unshift({
    voter: (user?.nickname || uid).slice(0, 18),
    choice: c
  });
  if (bossVoteState.recentVotes.length > 5) bossVoteState.recentVotes.length = 5;

  io.emit('game:vote_update', getBossVotingPublicState());
}

function getWinningBossChoice() {
  const counts = bossVoteState.counts;
  const maxVotes = Math.max(counts[1], counts[2], counts[3], counts[4]);
  if (maxVotes > 0) {
    for (let c = 1; c <= 4; c++) {
      if (counts[c] === maxVotes) return c;
    }
  }
  const currentIdx = BOSS_PROFILES.findIndex((b) => b.skin === gameState.boss.skin);
  return ((currentIdx >= 0 ? currentIdx + 1 : 0) % 4) + 1;
}

function startBossVotingPhase(defeatedBoss, finisher, defeatTaunt) {
  clearTimers();
  bossVoteState.active = true;
  bossVoteState.secondsLeft = VOTE_DURATION_SEC;
  bossVoteState.counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  bossVoteState.voters.clear();
  bossVoteState.recentVotes = [];
  bossVoteState.defeatedBoss = defeatedBoss;
  bossVoteState.finisher = finisher;
  bossVoteState.defeatTaunt = defeatTaunt;

  io.emit('game:vote_start', getBossVotingPublicState());
  broadcastState();

  voteInterval = setInterval(() => {
    if (!bossVoteState.active) {
      clearInterval(voteInterval);
      voteInterval = null;
      return;
    }
    bossVoteState.secondsLeft -= 1;
    if (bossVoteState.secondsLeft <= 0) {
      clearInterval(voteInterval);
      voteInterval = null;
      const winnerChoice = getWinningBossChoice();
      spawnBossByChoice(winnerChoice);
    } else {
      io.emit('game:vote_tick', { secondsLeft: bossVoteState.secondsLeft });
    }
  }, 1000);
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

function formatTaunt(template, nickname, { gift = '', coins = 0 } = {}) {
  if (!template) return '';
  const cleanName = String(nickname || 'Nhân viên').trim().slice(0, 18) || 'Nhân viên';
  const cleanGift = String(gift || 'quà').trim().slice(0, 28) || 'quà';
  return template
    .replace(/\{name\}/g, cleanName)
    .replace(/\{gift\}/g, cleanGift)
    .replace(/\{coins\}/g, Number(coins || 0).toLocaleString());
}

function triggerKnockout(finisher) {
  clearTimers();
  gameState.boss.hp = 0;
  gameState.boss.status = 'KNOCKOUT';
  gameState.boss.rageSecondsLeft = 0;

  const nextLevel = gameState.boss.level + 1;
  const defeatTaunt = formatTaunt(pickRandom(BOSS_TAUNTS.knockout), finisher?.nickname);
  const defeatedSnap = { ...gameState.boss };

  io.emit('game:knockout', {
    defeatedBoss: defeatedSnap,
    finisher,
    taunt: defeatTaunt,
    nextLevel
  });
  broadcastState();

  knockoutTimer = setTimeout(() => {
    startBossVotingPhase(defeatedSnap, finisher, defeatTaunt);
  }, 1800);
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

function isPlayerBoss(user) {
  if (!gameState.boss.playerBoss || !user) return false;
  const uid = user.uniqueId || user.nickname;
  return Boolean(uid && gameState.boss.playerBoss.uniqueId === uid);
}

function tryCrownPlayerBoss(user, coins = 0) {
  if (gameState.boss.status === 'KNOCKOUT' || gameState.boss.playerBoss || coins < 1) {
    return false;
  }
  const uid = user.uniqueId || user.nickname || 'vip_boss';
  gameState.boss.playerBoss = {
    uniqueId: uid,
    nickname: user.nickname || uid,
    avatar: user.avatar || ''
  };
  const taunt = `👑 ${gameState.boss.playerBoss.nickname} vừa tặng ${coins} xu đầu tiên và chính thức lên làm SẾP! Gõ "khien" hoặc "ne" để phòng thủ!`;
  io.emit('game:boss_crowned', {
    playerBoss: gameState.boss.playerBoss,
    coins,
    taunt
  });
  broadcastState();
  return true;
}

function activateBossShield(amount, durationMs, sourceLabel = 'Lá Chắn Văn Phòng') {
  if (gameState.boss.status === 'KNOCKOUT') return;
  const now = Date.now();
  const nextShield = Math.min(2500, (gameState.boss.shieldHp || 0) + amount);
  gameState.boss.shieldHp = nextShield;
  gameState.boss.maxShieldHp = Math.max(gameState.boss.maxShieldHp || 0, nextShield);
  gameState.boss.shieldUntil = Math.max(gameState.boss.shieldUntil || 0, now + durationMs);

  const bossName = gameState.boss.playerBoss?.nickname || gameState.boss.name;
  const taunt = `🛡️ Sếp ${bossName} bật ${sourceLabel} (+${amount} Khiên)! Đừng hòng đụng vào sếp!`;
  io.emit('game:boss_shield', {
    type: 'shield',
    shieldHp: gameState.boss.shieldHp,
    maxShieldHp: gameState.boss.maxShieldHp,
    shieldUntil: gameState.boss.shieldUntil,
    taunt
  });
  broadcastState();
}

function activateBossDodge(durationMs = 6000) {
  if (gameState.boss.status === 'KNOCKOUT') return;
  gameState.boss.dodgeUntil = Date.now() + durationMs;
  const bossName = gameState.boss.playerBoss?.nickname || gameState.boss.name;
  const taunt = `☂️ Sếp ${bossName} bật Ô Che Né Đòn! Giảm 50% sát thương trong 6 giây!`;
  io.emit('game:boss_shield', {
    type: 'dodge',
    dodgeUntil: gameState.boss.dodgeUntil,
    taunt
  });
  broadcastState();
}

function handlePlayerBossChatSkill(user, rawComment) {
  if (!isPlayerBoss(user) || gameState.boss.status === 'KNOCKOUT') return null;
  const norm = normalizeText(rawComment);
  const now = Date.now();

  if (norm.includes('khien') || norm.includes('chan') || norm.includes('shield') || norm.includes('bao ve')) {
    if (now - (gameState.boss.lastShieldAt || 0) >= SHIELD_COOLDOWN_MS) {
      gameState.boss.lastShieldAt = now;
      activateBossShield(600, 10000, 'Lá Chắn Văn Phòng');
      return 'shield';
    }
    return 'cooldown';
  }

  if (norm === 'ne' || norm.startsWith('ne ') || norm.includes(' ne') || norm.includes('dodge')) {
    if (now - (gameState.boss.lastDodgeAt || 0) >= DODGE_COOLDOWN_MS) {
      gameState.boss.lastDodgeAt = now;
      activateBossDodge(6000);
      return 'dodge';
    }
    return 'cooldown';
  }

  return 'boss_chat';
}

function applyAttack({ user, weapon, tier, damage, coins = 0, count = 1, label, tauntCategory, giftName = '' }) {
  if (gameState.boss.status === 'KNOCKOUT') return;

  recordPlayer(user, damage, coins);
  gameState.totalHits += count;
  gameState.totalCoins += coins;

  const now = Date.now();
  const isDodging = gameState.boss.dodgeUntil > now;
  const effectiveDamage = isDodging ? Math.max(1, Math.round(damage * 0.5)) : damage;

  let absorbed = 0;
  let hpDamage = effectiveDamage;
  let shieldBroken = false;

  if (gameState.boss.shieldHp > 0 && gameState.boss.shieldUntil > now) {
    if (gameState.boss.shieldHp >= effectiveDamage) {
      absorbed = effectiveDamage;
      gameState.boss.shieldHp -= effectiveDamage;
      hpDamage = 0;
    } else {
      absorbed = gameState.boss.shieldHp;
      hpDamage = effectiveDamage - gameState.boss.shieldHp;
      gameState.boss.shieldHp = 0;
      gameState.boss.maxShieldHp = 0;
      gameState.boss.shieldUntil = 0;
      shieldBroken = true;
    }
  } else if (gameState.boss.shieldHp > 0) {
    gameState.boss.shieldHp = 0;
    gameState.boss.maxShieldHp = 0;
    gameState.boss.shieldUntil = 0;
  }

  gameState.boss.hp = Math.max(0, gameState.boss.hp - hpDamage);

  const rawTaunt = tauntCategory && BOSS_TAUNTS[tauntCategory]
    ? pickRandom(BOSS_TAUNTS[tauntCategory])
    : '';
  const taunt = formatTaunt(rawTaunt, user?.nickname, { gift: giftName || label, coins });
  const priority = coins > 0 ? Math.max(2, Number(tier || 1) + 1) : (Number(tier || 0) >= 2 ? 1 : 0);

  io.emit('game:attack', {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    user: {
      uniqueId: user.uniqueId || 'guest',
      nickname: user.nickname || 'Nhân viên ẩn danh',
      avatar: user.avatar || ''
    },
    weapon,
    tier,
    damage: effectiveDamage,
    absorbed,
    hpDamage,
    shieldBroken,
    isDodging,
    coins,
    count,
    label,
    taunt,
    priority,
    bossHp: gameState.boss.hp,
    bossMaxHp: gameState.boss.maxHp,
    shieldHp: gameState.boss.shieldHp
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

function processGiftAction(user, totalCoins, count, cfg, giftName = '', labelSuffix = '') {
  if (gameState.boss.status === 'KNOCKOUT') return;

  if (tryCrownPlayerBoss(user, totalCoins)) {
    recordPlayer(user, 0, totalCoins);
    gameState.totalCoins += totalCoins;
    activateBossShield(500, 10000, 'Khiên Tân Thủ');
    return;
  }

  if (isPlayerBoss(user)) {
    recordPlayer(user, 0, totalCoins);
    gameState.totalCoins += totalCoins;
    const bonusShield = Math.min(2500, Math.max(150, totalCoins * 150));
    activateBossShield(bonusShield, 15000, giftName || 'Siêu Khiên');
    return;
  }

  applyAttack({
    user,
    weapon: cfg.weapon,
    tier: cfg.tier,
    damage: cfg.damagePerUnit * count,
    coins: totalCoins,
    count,
    label: `${cfg.label}${count > 1 ? ` x${count}` : ''}${labelSuffix}`,
    tauntCategory: cfg.tauntCategory,
    giftName: giftName || cfg.label
  });
}

// ==========================================
// 3. TIKTOK LIVE CONNECTOR
// ==========================================
function extractUser(data) {
  const u = data?.user || data || {};
  const uniqueId = u.uniqueId || u.displayId || data?.uniqueId || 'viewer';
  return {
    uniqueId,
    nickname: u.nickname || data?.nickname || uniqueId || 'Khán giả',
    avatar: u.profilePictureUrl || data?.profilePictureUrl || (u.avatarThumb?.urlList?.[0]) || (u.avatarThumb?.urls?.[0]) || ''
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
    const rawComment = String(data?.content || data?.comment || data?.text || '').trim();
    if (!rawComment) return;

    const user = extractUser(data);
    const trimmed = rawComment.trim();

    if (bossVoteState.active && /^[1-4]$/.test(trimmed)) {
      const choice = Number(trimmed);
      castBossVote(user, choice);
      emitCommentEvent({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user,
        comment: rawComment,
        isAttack: false,
        isVote: true,
        voteChoice: choice,
        timestamp: Date.now()
      });
      return;
    }

    if (isPlayerBoss(user)) {
      const skillRes = handlePlayerBossChatSkill(user, rawComment);
      emitCommentEvent({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user,
        comment: rawComment,
        isAttack: false,
        isVote: false,
        isBossSkill: skillRes === 'shield' || skillRes === 'dodge',
        bossSkillType: skillRes,
        timestamp: Date.now()
      });
      return;
    }

    const now = Date.now();
    const last = commentCooldowns.get(user.uniqueId) || 0;
    const canAttack = (now - last >= COMMENT_COOLDOWN_MS) && gameState.boss.status !== 'KNOCKOUT';

    emitCommentEvent({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      user,
      comment: rawComment,
      isAttack: canAttack,
      isVote: false,
      timestamp: now
    });

    if (!canAttack) return;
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
    if (isPlayerBoss(user)) return;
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

    processGiftAction(user, totalCoins, count, cfg, giftName);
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
    case 'comment': {
      const sampleComments = [
        'Sếp ơi tăng lương đi!',
        'Nay lại tăng ca nữa hả sếp?',
        'Ném sếp xả stress cuối ngày!',
        'KPI cao quá sếp ơi!!'
      ];
      const testComment = String(req.body?.comment || sampleComments[Math.floor(Math.random() * sampleComments.length)]).trim();
      if (isPlayerBoss(testUser)) {
        const skillRes = handlePlayerBossChatSkill(testUser, testComment);
        emitCommentEvent({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          user: testUser,
          comment: testComment,
          isAttack: false,
          isVote: false,
          isBossSkill: skillRes === 'shield' || skillRes === 'dodge',
          bossSkillType: skillRes,
          timestamp: Date.now()
        });
        break;
      }
      emitCommentEvent({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user: testUser,
        comment: testComment,
        isAttack: gameState.boss.status !== 'KNOCKOUT',
        isVote: false,
        timestamp: Date.now()
      });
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
    }
    case 'like100':
      handleLikeEvent(testUser, 100);
      break;
    case 'follow':
      if (!isPlayerBoss(testUser)) {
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
      }
      break;
    case 'gift_t1': {
      const cfg = classifyGift(1);
      processGiftAction(testUser, 1, 1, cfg, '', ' (Test 1 xu)');
      break;
    }
    case 'gift_t2': {
      const cfg = classifyGift(5);
      processGiftAction(testUser, 5, 1, cfg, '', ' (Test 5 xu)');
      break;
    }
    case 'gift_t3': {
      const cfg = classifyGift(20);
      processGiftAction(testUser, 20, 1, cfg, '', ' (Test 20 xu)');
      break;
    }
    case 'gift_t4': {
      const cfg = classifyGift(100);
      processGiftAction(testUser, 100, 1, cfg, '', ' (Test 100 xu)');
      break;
    }
    case 'gift_heart_me': {
      const cfg = classifyGift(1, 'Heart Me');
      processGiftAction(testUser, 1, 1, cfg, 'Heart Me', ' (Test 1 xu)');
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

app.post('/admin/api/boss/select', requireAdmin, (req, res) => {
  const choice = Math.round(Number(req.body?.choice));
  if (!Number.isFinite(choice) || choice < 1 || choice > 4) {
    return res.status(400).json({ ok: false, error: 'Chọn Sếp phải từ 1 đến 4' });
  }
  spawnBossByChoice(choice);
  res.json({ ok: true, state: getPublicState() });
});

app.post('/admin/api/boss/vote', requireAdmin, (req, res) => {
  const choice = Math.round(Number(req.body?.choice));
  const nickname = String(req.body?.nickname || 'Admin').trim();
  if (!bossVoteState.active) {
    return res.status(400).json({ ok: false, error: 'Chưa ở màn hình bình chọn Sếp' });
  }
  castBossVote({ uniqueId: `admin_${nickname}`, nickname }, choice);
  res.json({ ok: true, state: getPublicState() });
});

// ==========================================
// 5. SOCKET.IO & STARTUP
// ==========================================
io.on('connection', (socket) => {
  socket.emit('game:state', getPublicState());
  socket.on('host:select_boss', ({ choice } = {}) => {
    const c = Math.round(Number(choice));
    if (c >= 1 && c <= 4) {
      spawnBossByChoice(c);
    }
  });
});

server.listen(PORT, () => {
  console.log(`🎮 [Xả Stress Sếp] Server đang chạy tại http://localhost:${PORT}`);
  console.log(`🛠️  [Admin Panel] http://localhost:${PORT}/admin.html (PIN: ${ADMIN_PIN})`);
  startRoundTimer();
  if (TIKTOK_USERNAME) {
    connectTikTok(TIKTOK_USERNAME).catch((err) => {
      console.warn(`[TikTok AutoConnect] Lỗi kết nối @${TIKTOK_USERNAME}: ${err.message}`);
    });
  }
});
