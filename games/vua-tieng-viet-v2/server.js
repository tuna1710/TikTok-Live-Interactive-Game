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
const { loadRoseDiceConfig, isRoseGift, rollRoseReward } = require('./roseDice');
let roseDiceConfig = loadRoseDiceConfig();
const {
  loadSpecialGiftsConfig,
  saveSpecialGiftsConfig,
  matchSpecialGift,
  rollPeachStealPoints,
} = require('./specialGiftsConfig');
let specialGiftsConfig = loadSpecialGiftsConfig();

const PORT = Number(process.env.PORT) || 3003;
let TIKTOK_USERNAME = process.env.TIKTOK_USERNAME || '@vuatiengviet171095';
let TIKTOK_SESSION_ID = process.env.TIKTOK_SESSION_ID || '';
let tiktokConn = null;
const ROUND_TIME_DEFAULT = Number(process.env.ROUND_TIME) || 300; // 5 phút (300 giây)

const TTS_CACHE_DIR = path.join(__dirname, 'data', 'tts-cache');
if (!fs.existsSync(TTS_CACHE_DIR)) {
  fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Cấu hình Đa Engine TTS cho Vua Tiếng Việt V2: 'auto' | 'vieneu' | 'google' | 'edge'
const ttsConfig = {
  engine: (process.env.TTS_ENGINE || 'auto').toLowerCase(),
  viVoice: process.env.TTS_VI_VOICE || 'vi-VN-HoaiMyNeural',
  vieneuVoice: process.env.VIENEU_VOICE || 'Hải Đăng',
  edgeUrl: process.env.EDGE_TTS_URL || 'http://127.0.0.1:8001',
  vieneuUrl: process.env.VIENEU_TTS_URL || 'http://127.0.0.1:8000',
  rate: Math.min(2.0, Math.max(0.8, Number(process.env.TTS_RATE) || 1.2)),
};

const TTS_VOICE_OPTIONS = {
  vieneu: [
    'Hải Đăng', 'Mai Anh', 'Thùy Dung', 'Quang Sơn', 'Ngọc Huyền',
    'Trúc Ly', 'Thiện Minh', 'Ngọc Trân', 'Adam bựa', 'Phạm Tuyên',
    'Minh Đức', 'Xuân Vĩnh', 'Thanh Bình', 'Ngọc Linh', 'Thái Sơn',
  ],
};

const ttsHealthCache = {
  checkedAt: 0,
  vieneuOnline: false,
  edgeOnline: false,
};

function httpCheckAlive(urlStr, timeoutMs = 1200) {
  return new Promise((resolve) => {
    try {
      const u = new URL(urlStr);
      const lib = u.protocol === 'https:' ? https : http;
      const req = lib.request(
        {
          hostname: u.hostname,
          port: u.port || (u.protocol === 'https:' ? 443 : 80),
          path: u.pathname + u.search,
          method: 'GET',
          timeout: timeoutMs,
        },
        (r) => {
          r.resume();
          resolve(r.statusCode >= 200 && r.statusCode < 500);
        }
      );
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
      req.on('error', () => resolve(false));
      req.end();
    } catch (_) {
      resolve(false);
    }
  });
}

async function refreshTtsHealth(force = false) {
  const now = Date.now();
  if (!force && now - ttsHealthCache.checkedAt < 8000) {
    return ttsHealthCache;
  }
  const [vieneuOk, edgeOk] = await Promise.all([
    httpCheckAlive(`${ttsConfig.vieneuUrl}/v1/models`, 1000),
    httpCheckAlive(`${ttsConfig.edgeUrl}/health`, 1000),
  ]);
  ttsHealthCache.checkedAt = now;
  ttsHealthCache.vieneuOnline = vieneuOk;
  ttsHealthCache.edgeOnline = edgeOk;
  return ttsHealthCache;
}

function getEffectiveEngine() {
  if (ttsConfig.engine === 'google') return 'google';
  if (ttsConfig.engine === 'vieneu') {
    if (ttsHealthCache.vieneuOnline) return 'vieneu';
    return ttsHealthCache.edgeOnline ? 'edge' : 'google';
  }
  if (ttsConfig.engine === 'edge') {
    return ttsHealthCache.edgeOnline ? 'edge' : 'google';
  }
  // 'auto': Có VieNeu (T4) -> VieNeu, không có -> Google (như cũ)
  if (ttsHealthCache.vieneuOnline) return 'vieneu';
  return 'google';
}

function getPublicTtsStatus() {
  return {
    engine: ttsConfig.engine,
    effectiveEngine: getEffectiveEngine(),
    viVoice: ttsConfig.viVoice,
    vieneuVoice: ttsConfig.vieneuVoice,
    vieneuOnline: ttsHealthCache.vieneuOnline,
    edgeOnline: ttsHealthCache.edgeOnline,
    rate: ttsConfig.rate,
  };
}

function fetchBufferHttp(urlStr, options = {}, bodyStr = null, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(
      {
        hostname: u.hostname,
        port: u.port || (u.protocol === 'https:' ? 443 : 80),
        path: u.pathname + u.search,
        method: options.method || 'GET',
        headers: options.headers || {},
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          if (res.statusCode >= 200 && res.statusCode < 300 && buf.length > 0) {
            resolve({
              buffer: buf,
              contentType: res.headers['content-type'] || 'audio/mpeg',
            });
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${buf.toString('utf8', 0, 120)}`));
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('TTS request timeout'));
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

async function synthesizeViaEngine(engine, cleanText) {
  if (engine === 'vieneu') {
    const payload = JSON.stringify({
      model: 'vieneu-tts',
      input: cleanText,
      voice: ttsConfig.vieneuVoice || 'Hải Đăng',
      response_format: 'wav',
    });
    const out = await fetchBufferHttp(
      `${ttsConfig.vieneuUrl}/v1/audio/speech`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      payload,
      20000
    );
    return { buffer: out.buffer, ext: 'wav', contentType: 'audio/wav' };
  }

  if (engine === 'edge') {
    const url = `${ttsConfig.edgeUrl}/tts?lang=vi&voice=${encodeURIComponent(ttsConfig.viVoice)}&text=${encodeURIComponent(cleanText)}`;
    const out = await fetchBufferHttp(url, { method: 'GET' }, null, 15000);
    return { buffer: out.buffer, ext: 'mp3', contentType: 'audio/mpeg' };
  }

  const googleTtsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encodeURIComponent(cleanText)}`;
  const out = await fetchBufferHttp(
    googleTtsUrl,
    {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    },
    null,
    12000
  );
  return { buffer: out.buffer, ext: 'mp3', contentType: 'audio/mpeg' };
}

app.get('/api/tts/status', async (req, res) => {
  await refreshTtsHealth(true);
  res.json({
    ok: true,
    ttsConfig: getPublicTtsStatus(),
    voiceOptions: TTS_VOICE_OPTIONS,
  });
});

// Endpoint Proxy TTS Đa Engine (VieNeu / Google / Edge tùy chọn) có MD5 disk-cache
app.get('/api/tts', async (req, res) => {
  const text = (req.query.text || '').toString().trim();
  if (!text) {
    return res.status(400).send('Missing text parameter');
  }

  const cleanText = text
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
    .slice(0, 220)
    .trim();

  if (!cleanText) {
    return res.status(400).send('Empty clean text');
  }

  await refreshTtsHealth(false);
  const primaryEngine = getEffectiveEngine();
  const fallbackOrder = [primaryEngine];
  if (primaryEngine !== 'google') fallbackOrder.push('google');

  for (const engine of fallbackOrder) {
    const voiceTag =
      engine === 'vieneu'
        ? ttsConfig.vieneuVoice
        : engine === 'edge'
          ? ttsConfig.viVoice
          : 'google-vi';
    const ext = engine === 'vieneu' ? 'wav' : 'mp3';
    const hash = crypto.createHash('md5').update(`${engine}:${voiceTag}:${cleanText}`).digest('hex');
    const cacheFile = path.join(TTS_CACHE_DIR, `${hash}.${ext}`);

    if (fs.existsSync(cacheFile)) {
      res.setHeader('Content-Type', ext === 'wav' ? 'audio/wav' : 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-TTS-Engine', engine);
      return fs.createReadStream(cacheFile).pipe(res);
    }

    try {
      const result = await synthesizeViaEngine(engine, cleanText);
      fs.writeFile(cacheFile, result.buffer, () => {});
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-TTS-Engine', engine);
      return res.status(200).send(result.buffer);
    } catch (err) {
      console.warn(`[TTS ${engine}] Lỗi ("${cleanText.slice(0, 40)}"): ${err.message}`);
      if (engine === 'vieneu') ttsHealthCache.vieneuOnline = false;
      if (engine === 'edge') ttsHealthCache.edgeOnline = false;
    }
  }

  return res.status(502).send('All TTS engines unavailable');
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Quản lý Gói Câu Hỏi (Packs: Gói Đặc Biệt 2.160 câu, Gói Ngày 1 đến Ngày 7 mỗi gói 300 câu...)
const AVAILABLE_PACKS = [
  { id: 'special', name: '🌟 Gói Đặc Biệt (2.160 câu tổng hợp)', file: './data/words.json', totalWords: 2160 },
  { id: 'day_1', name: '📅 Gói Ngày 1: Đời Sống & Thành Ngữ Mới (300 câu)', file: './data/packs/day_1.json', totalWords: 300 },
  { id: 'day_2', name: '📅 Gói Ngày 2: Ẩm Thực 3 Miền & Quê Hương (300 câu)', file: './data/packs/day_2.json', totalWords: 300 },
  { id: 'day_3', name: '📅 Gói Ngày 3: Tục Ngữ Dân Gian & Tự Nhiên (300 câu)', file: './data/packs/day_3.json', totalWords: 300 },
  { id: 'day_4', name: '📅 Gói Ngày 4: Danh Lam Cổ Tích & Con Người (300 câu)', file: './data/packs/day_4.json', totalWords: 300 },
  { id: 'day_5', name: '📅 Gói Ngày 5: Hot Trend & Đời Sống Xã Hội (300 câu)', file: './data/packs/day_5.json', totalWords: 300 },
  { id: 'day_6', name: '📅 Gói Ngày 6: Ca Dao Tục Ngữ & Trí Tuệ Dân Gian (300 câu)', file: './data/packs/day_6.json', totalWords: 300 },
  { id: 'day_7', name: '📅 Gói Ngày 7: Đố Vui Hài Hước & Trend Mạng Xã Hội (300 câu)', file: './data/packs/day_7.json', totalWords: 300 },
  { id: 'day_8', name: '🟢 Gói Ngày 8: Từ Ngắn Dễ Đoán & Đời Sống Quen Thuộc (4.154 câu)', file: './data/packs/day_8.json', totalWords: 4154 },
  { id: 'day_9', name: '🟢 Gói Ngày 9: Từ Ngắn Dễ Đoán & Thế Giới Xung Quanh (300 câu)', file: './data/packs/day_9.json', totalWords: 300 },
  { id: 'day_10', name: '🟢 Gói Ngày 10: Từ Ngắn Dễ Đoán & Khám Phá Cuộc Sống (300 câu)', file: './data/packs/day_10.json', totalWords: 300 },
  { id: 'day_11', name: '🟢 Gói Ngày 11: Từ Ngắn Dễ Đoán & Nét Đẹp Quê Hương (300 câu)', file: './data/packs/day_11.json', totalWords: 300 },
  { id: 'day_12', name: '🟢 Gói Ngày 12: Từ Ngắn Dễ Đoán & Ký Ức Tuổi Thơ – Văn Hóa – Nghề Nghiệp (300 câu)', file: './data/packs/day_12.json', totalWords: 300 },
  { id: 'day_13', name: '🟢 Gói Ngày 13: Từ Ngắn Dễ Đoán & Thể Thao – Du Lịch – Đời Sống Năng Động (300 câu)', file: './data/packs/day_13.json', totalWords: 300 },
  { id: 'day_14', name: '🟢 Gói Ngày 14: Từ Ngắn Dễ Đoán & Khoa Học – Vũ Trụ – Âm Nhạc – Sáng Tạo (300 câu)', file: './data/packs/day_14.json', totalWords: 300 },
  { id: 'day_15', name: '🟢 Gói Ngày 15: Từ Ngắn Dễ Đoán & Y Tế – Sức Khỏe – Gia Đình – Đời Sống (300 câu)', file: './data/packs/day_15.json', totalWords: 300 },
  { id: 'day_16', name: '🟢 Gói Ngày 16: Từ Ngắn Dễ Đoán & Biển Đảo – Đặc Sản – Phong Tục – Cuộc Sống (300 câu)', file: './data/packs/day_16.json', totalWords: 300 },
  { id: 'day_17', name: '🟢 Gói Ngày 17: Từ Ngắn Dễ Đoán & Từ Láy – Thành Ngữ Ngắn – Đời Sống Quê Hương (300 câu)', file: './data/packs/day_17.json', totalWords: 300 },
  { id: 'day_18', name: '🟢 Gói Ngày 18: Bộ Câu Hỏi Mở Rộng 18 (3 câu)', file: './data/packs/day_18.json', totalWords: 3 },
  { id: 'day_19', name: '🟢 Gói Ngày 19: Bộ Câu Hỏi Mở Rộng 19 (3 câu)', file: './data/packs/day_19.json', totalWords: 3 },
  { id: 'day_20', name: '🟢 Gói Ngày 20: Bộ Câu Hỏi Mở Rộng 20 (3 câu)', file: './data/packs/day_20.json', totalWords: 3 },
  { id: 'day_21', name: '🟢 Gói Ngày 21: Bộ Câu Hỏi Mở Rộng 21 (3 câu)', file: './data/packs/day_21.json', totalWords: 3 },
  { id: 'day_22', name: '🟢 Gói Ngày 22: Bộ Câu Hỏi Mở Rộng 22 (3 câu)', file: './data/packs/day_22.json', totalWords: 3 },
  { id: 'day_23', name: '🟢 Gói Ngày 23: Bộ Câu Hỏi Mở Rộng 23 (3 câu)', file: './data/packs/day_23.json', totalWords: 3 },
  { id: 'day_24', name: '🟢 Gói Ngày 24: Bộ Câu Hỏi Mở Rộng 24 (3 câu)', file: './data/packs/day_24.json', totalWords: 3 },
  { id: 'day_25', name: '🟢 Gói Ngày 25: Bộ Câu Hỏi Mở Rộng 25 (3 câu)', file: './data/packs/day_25.json', totalWords: 3 },
  { id: 'day_26', name: '🟢 Gói Ngày 26: Bộ Câu Hỏi Mở Rộng 26 (3 câu)', file: './data/packs/day_26.json', totalWords: 3 },
  { id: 'day_27', name: '🟢 Gói Ngày 27: Bộ Câu Hỏi Mở Rộng 27 (3 câu)', file: './data/packs/day_27.json', totalWords: 3 },
  { id: 'day_28', name: '🟢 Gói Ngày 28: Bộ Câu Hỏi Mở Rộng 28 (3 câu)', file: './data/packs/day_28.json', totalWords: 3 },
  { id: 'day_29', name: '🟢 Gói Ngày 29: Bộ Câu Hỏi Mở Rộng 29 (3 câu)', file: './data/packs/day_29.json', totalWords: 3 },
  { id: 'day_30', name: '🟢 Gói Ngày 30: Bộ Câu Hỏi Mở Rộng 30 (3 câu)', file: './data/packs/day_30.json', totalWords: 3 },
];
let currentPackId = 'special';
let wordsData = [...require('./data/words.json')];
const PLAYED_WORDS_FILE = path.join(__dirname, 'data', 'played_words.json');
let playedWordIds = new Set();
let wordDeck = [];

// Kho câu hỏi tổng hợp tất cả các gói (Toàn bộ kho câu hỏi)
function loadAllWordsMaster() {
  const list = [];
  for (const p of AVAILABLE_PACKS) {
    try {
      const pFile = path.resolve(__dirname, p.file);
      if (fs.existsSync(pFile)) {
        const raw = JSON.parse(fs.readFileSync(pFile, 'utf-8'));
        if (Array.isArray(raw)) {
          p.totalWords = raw.length;
          const formattedCount = raw.length.toLocaleString('vi-VN');
          p.name = p.name.replace(/\([\d.,]+\s*câu(\s+tổng hợp)?\)/i, (_, suffix) => `(${formattedCount} câu${suffix || ''})`);
          for (const item of raw) {
            if (item && item.word) {
              list.push({
                ...item,
                packId: p.id,
                packName: p.name,
              });
            }
          }
        }
      }
    } catch (e) {
      console.error(`[Master Words] Lỗi đọc gói ${p.id}:`, e.message);
    }
  }
  return list;
}
const allWordsMaster = loadAllWordsMaster();

function findWordById(wordId, packId = null) {
  const idNum = Number(wordId);
  if (packId && packId !== 'all' && packId !== 'current') {
    const match = allWordsMaster.find(w => w.id === idNum && w.packId === packId);
    if (match) return { ...match };
  }
  const currentMatch = wordsData.find(w => w.id === idNum);
  if (currentMatch) {
    return {
      ...currentMatch,
      packId: currentPackId,
      packName: AVAILABLE_PACKS.find(p => p.id === currentPackId)?.name || 'Gói Hiện Tại'
    };
  }
  const anyMatch = allWordsMaster.find(w => w.id === idNum);
  if (anyMatch) return { ...anyMatch };
  return null;
}

// Quản lý Vòng Bình Chọn Chủ Đề Khán Giả (Cứ 15 câu 1 lần -> Câu đặc biệt 500 điểm)
const TOPIC_VOTE_INTERVAL = 15;
let questionsInVoteCycle = 0;
let isSpecial500Round = false;
let pendingSpecial500Activator = null;
let nextSpecialCategory = null;

let topicVoteState = {
  active: false,
  options: [],
  votedUsers: new Set(),
  timeLeft: 12,
  duration: 12,
  timer: null,
};

// Quản lý Phòng Chờ Sẵn Sàng & Đọc Luật Chơi (Sau khi có người Win chạm mốc)
const READY_REQUIRED_DEFAULT = Math.max(1, Number(process.env.READY_REQUIRED_COUNT) || 5);
let readyLobbyState = {
  active: false,
  requiredCount: READY_REQUIRED_DEFAULT,
  readyUsers: [], // { uniqueId, nickname, avatar, readyAt }
  pendingThankUsers: [],
  thankDebounceTimer: null,
  reminderTimer: null,
  startingTimer: null,
  isStarting: false,
  startedAt: null,
};

function clearReadyLobbyTimers() {
  if (readyLobbyState.thankDebounceTimer) {
    clearTimeout(readyLobbyState.thankDebounceTimer);
    readyLobbyState.thankDebounceTimer = null;
  }
  if (readyLobbyState.reminderTimer) {
    clearTimeout(readyLobbyState.reminderTimer);
    readyLobbyState.reminderTimer = null;
  }
  if (readyLobbyState.startingTimer) {
    clearTimeout(readyLobbyState.startingTimer);
    readyLobbyState.startingTimer = null;
  }
}

function getReadyLobbyClientState() {
  const readyCount = readyLobbyState.readyUsers.length;
  const remainingCount = Math.max(0, readyLobbyState.requiredCount - readyCount);
  return {
    active: readyLobbyState.active,
    requiredCount: readyLobbyState.requiredCount,
    readyCount,
    remainingCount,
    readyUsers: readyLobbyState.readyUsers,
    isStarting: readyLobbyState.isStarting,
    winScoreTarget: MILESTONE_SCORE,
    startedAt: readyLobbyState.startedAt,
  };
}

function formatVietnameseNameList(names = []) {
  const clean = names.filter(Boolean);
  if (clean.length === 0) return 'các bạn';
  if (clean.length === 1) return `bạn ${clean[0]}`;
  if (clean.length === 2) return `${clean[0]} và ${clean[1]}`;
  return `${clean[0]}, ${clean[1]} và các bạn khác`;
}

function sanitizeTtsName(name) {
  if (!name) return '';
  return String(name)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
}

const mcLastScriptIndex = {};
function pickVariedScript(key, list) {
  if (!Array.isArray(list) || list.length === 0) return '';
  if (list.length === 1) return list[0];
  const lastIdx = mcLastScriptIndex[key];
  let idx = Math.floor(Math.random() * list.length);
  if (idx === lastIdx) {
    idx = (idx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
  }
  mcLastScriptIndex[key] = idx;
  return list[idx];
}

const THANK_SCRIPTS_FILE = path.join(__dirname, 'data', 'thank_scripts.json');
const THANK_SCRIPTS_DIR = path.join(__dirname, 'data', 'scripts');
let thankScripts = {
  follow_with_letters: [],
  follow_plain: [],
  gift_gratitude: [],
  gift_hint_single: [],
  gift_hint_multi: [],
  quick_thank: [],
  like_hint: [],
  high_level_greet: [],
  ready_complete: [],
  donor_honor: [],
  gift_goal_reached: [],
  idle_reminder: [],
  share_thank: [],
  answer_window: [],
  streak_hack_tease: [],
  round_win: [],
  score_near_finish: [],
  score_neck_and_neck: [],
  score_tie_race: [],
  score_photo_finish: [],
  score_overtake: [],
  score_big_lead: [],
};

function loadThankScripts() {
  const merged = {
    follow_with_letters: [],
    follow_plain: [],
    gift_gratitude: [],
    gift_hint_single: [],
    gift_hint_multi: [],
    quick_thank: [],
    like_hint: [],
    high_level_greet: [],
    ready_complete: [],
    donor_honor: [],
    gift_goal_reached: [],
    idle_reminder: [],
    share_thank: [],
    answer_window: [],
    streak_hack_tease: [],
    round_win: [],
    score_near_finish: [],
    score_neck_and_neck: [],
    score_tie_race: [],
    score_photo_finish: [],
    score_overtake: [],
    score_big_lead: [],
  };

  const mergeFromFile = (filePath) => {
    try {
      if (!fs.existsSync(filePath)) return;
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (!raw || typeof raw !== 'object') return;
      for (const key of Object.keys(merged)) {
        if (Array.isArray(raw[key])) {
          for (const line of raw[key]) {
            if (typeof line === 'string' && line.trim()) {
              merged[key].push(line.trim());
            }
          }
        }
      }
    } catch (err) {
      console.warn(`[ThankScripts] Lỗi đọc file ${filePath}:`, err.message);
    }
  };

  mergeFromFile(THANK_SCRIPTS_FILE);
  if (fs.existsSync(THANK_SCRIPTS_DIR)) {
    try {
      const files = fs.readdirSync(THANK_SCRIPTS_DIR).filter(f => f.endsWith('.json')).sort();
      for (const f of files) {
        mergeFromFile(path.join(THANK_SCRIPTS_DIR, f));
      }
    } catch (err) {
      console.warn('[ThankScripts] Lỗi đọc thư mục scripts:', err.message);
    }
  }

  thankScripts = merged;
  console.log(
    `[ThankScripts] Đã nạp kịch bản: follow(${merged.follow_with_letters.length}+${merged.follow_plain.length}), gift(${merged.gift_gratitude.length}), quick(${merged.quick_thank.length}), like(${merged.like_hint.length}), vip(${merged.high_level_greet.length}), idle(${merged.idle_reminder.length}), share(${merged.share_thank.length}), aw(${merged.answer_window.length}), tease(${merged.streak_hack_tease.length}), win(${merged.round_win.length})`
  );
  return thankScripts;
}

function formatThankScript(template, vars = {}) {
  if (!template) return '';
  return String(template)
    .replace(/\{name\}/g, vars.name ?? '')
    .replace(/\{titleName\}/g, vars.titleName ?? vars.name ?? '')
    .replace(/\{count\}/g, vars.count ?? '')
    .replace(/\{letter\}/g, vars.letter ?? '')
    .replace(/\{letters\}/g, vars.letters ?? '')
    .replace(/\{level\}/g, vars.level ?? '')
    .replace(/\{diamonds\}/g, vars.diamonds ?? '')
    .replace(/\{goal\}/g, vars.goal ?? '')
    .replace(/\{winner\}/g, vars.winner ?? '')
    .replace(/\{remainGoal\}/g, vars.remainGoal ?? '')
    .replace(/\{challenger\}/g, vars.challenger ?? '')
    .replace(/\{streak\}/g, vars.streak ?? '')
    .replace(/\{points\}/g, vars.points ?? '')
    .replace(/\{answer\}/g, vars.answer ?? vars.word ?? '')
    .replace(/\{word\}/g, vars.word ?? vars.answer ?? '')
    .replace(/\{p1\}/g, vars.p1 ?? '')
    .replace(/\{s1\}/g, vars.s1 ?? '')
    .replace(/\{remain1\}/g, vars.remain1 ?? '')
    .replace(/\{p2\}/g, vars.p2 ?? '')
    .replace(/\{s2\}/g, vars.s2 ?? '')
    .replace(/\{remain2\}/g, vars.remain2 ?? '')
    .replace(/\{gap\}/g, vars.gap ?? '')
    .replace(/\{target\}/g, vars.target ?? '');
}

loadThankScripts();

function scheduleReadyLobbyReminder() {
  if (readyLobbyState.reminderTimer) {
    clearTimeout(readyLobbyState.reminderTimer);
    readyLobbyState.reminderTimer = null;
  }
  if (!readyLobbyState.active || readyLobbyState.isStarting || isLiveEnded) return;

  readyLobbyState.reminderTimer = setTimeout(() => {
    if (!readyLobbyState.active || readyLobbyState.isStarting || isLiveEnded) return;
    const readyCount = readyLobbyState.readyUsers.length;
    const remaining = Math.max(0, readyLobbyState.requiredCount - readyCount);
    if (remaining <= 0) return;

    let ttsText = '';
    if (readyCount === 0) {
      ttsText = `Phòng live đang chờ ${readyLobbyState.requiredCount} bạn sẵn sàng để bắt đầu game mới! Cả nhà hãy đọc bảng luật chơi trên màn hình và bình luận Sẵn sàng, SS hoặc số 1 ngay nhé!`;
    } else {
      const namesStr = formatVietnameseNameList(readyLobbyState.readyUsers.map(u => u.nickname));
      const remainPhrase = remaining === 1
        ? 'Hiện chỉ còn 1 bạn nữa chưa sẵn sàng để bắt đầu game!'
        : `Hiện còn ${remaining} bạn nữa chưa sẵn sàng để bắt đầu game!`;
      ttsText = `Cảm ơn ${namesStr} đã sẵn sàng! ${remainPhrase} Các bạn khác hãy bình luận Sẵn sàng hoặc số 1 để vào game nhé!`;
    }

    console.log(`📢 [NHẮC SẴN SÀNG] (${readyCount}/${readyLobbyState.requiredCount}) -> "${ttsText}"`);
    io.emit('readyLobbyReminder', {
      ...getReadyLobbyClientState(),
      ttsText,
    });
    scheduleReadyLobbyReminder();
  }, 18000);
}

function flushReadyLobbyThanks() {
  if (readyLobbyState.thankDebounceTimer) {
    clearTimeout(readyLobbyState.thankDebounceTimer);
    readyLobbyState.thankDebounceTimer = null;
  }
  if (!readyLobbyState.active || readyLobbyState.isStarting) {
    readyLobbyState.pendingThankUsers = [];
    return;
  }

  const newUsers = [...readyLobbyState.pendingThankUsers];
  readyLobbyState.pendingThankUsers = [];
  if (newUsers.length === 0) return;

  const readyCount = readyLobbyState.readyUsers.length;
  const remaining = Math.max(0, readyLobbyState.requiredCount - readyCount);
  if (remaining <= 0) return;

  const allNames = readyLobbyState.readyUsers.map(u => u.nickname);
  const orderedNames = [
    ...newUsers.slice().reverse(),
    ...allNames.filter(n => !newUsers.includes(n)),
  ];
  const thankPart = `Cảm ơn ${formatVietnameseNameList(orderedNames)} đã sẵn sàng!`;

  const remainPart = remaining === 1
    ? 'Chỉ còn 1 bạn nữa chưa sẵn sàng để bắt đầu game! Ai sẽ là người cuối cùng đây?'
    : `Còn ${remaining} bạn nữa chưa sẵn sàng để bắt đầu game! Cả nhà bình luận Sẵn sàng hoặc số 1 nhé!`;

  const ttsText = `${thankPart} ${remainPart}`;
  console.log(`🎙️ [ĐIỂM DANH SẴN SÀNG] (${readyCount}/${readyLobbyState.requiredCount}) -> "${ttsText}"`);

  io.emit('readyLobbyAnnounce', {
    ...getReadyLobbyClientState(),
    thankedNames: newUsers,
    ttsText,
  });
}

function completeReadyLobby(lastJoinedName = '') {
  if (!readyLobbyState.active || readyLobbyState.isStarting) return;
  readyLobbyState.isStarting = true;
  const pending = [...readyLobbyState.pendingThankUsers];
  readyLobbyState.pendingThankUsers = [];
  if (lastJoinedName && !pending.includes(lastJoinedName)) {
    pending.push(lastJoinedName);
  }
  clearReadyLobbyTimers();

  const thankPart = pending.length > 0
    ? `Cảm ơn ${formatVietnameseNameList(pending)} cùng tất cả các bạn! `
    : '';
  const req = readyLobbyState.requiredCount;
  const fallbackReadyScripts = [
    `Đã đủ ${req} người chơi sẵn sàng rồi! Chuẩn bị 3, 2, 1... Ván game mới chính thức bắt đầu! Chúc cả nhà chơi thật vui!`,
    `Tuyệt vời, đội hình ${req} chiến binh đã điểm danh đầy đủ! Không để mọi người chờ lâu nữa, 3, 2, 1... Bắt đầu Vòng 1 ngay thôi!`,
    `Chốt đủ ${req} bạn sẵn sàng rồi nhé! Cả nhà chuẩn bị tinh thần, gõ phím thật nhanh! 3, 2, 1... Trận đấu bắt đầu!`,
    `Quá nhanh quá nguy hiểm! Đã có đủ ${req} người chơi sẵn sàng khai cuộc! Chúc tất cả các bạn bứt phá thật mạnh ở ván mới này!`,
    `Đủ ${req} thành viên rồi cả nhà ơi! Cuộc đua chinh phục ngôi vương Tiếng Việt chính thức khởi tranh! Cố lên nào!`,
  ];
  const readyPool = (thankScripts.ready_complete && thankScripts.ready_complete.length > 0)
    ? thankScripts.ready_complete
    : fallbackReadyScripts;
  const pickedReady = formatThankScript(pickVariedScript('readyComplete', readyPool), { count: req });
  const ttsText = `${thankPart}${pickedReady}`;
  console.log(`🚀 [ĐỦ ${req} NGƯỜI SẴN SÀNG] Chuẩn bị vào Vòng 1! -> "${ttsText}"`);

  io.emit('readyLobbyComplete', {
    ...getReadyLobbyClientState(),
    countdownSeconds: 4,
    ttsText,
  });

  readyLobbyState.startingTimer = setTimeout(() => {
    readyLobbyState.active = false;
    readyLobbyState.isStarting = false;
    clearReadyLobbyTimers();
    io.emit('readyLobbyEnd');
    if (!isLiveEnded) {
      startNewRound();
    }
  }, 4000);
}

function startReadyLobby(options = {}) {
  if (isLiveEnded) return;
  if (timerInterval) clearInterval(timerInterval);
  if (answerWindowTimer) {
    clearInterval(answerWindowTimer);
    answerWindowTimer = null;
  }
  if (nextRoundTimer) {
    clearTimeout(nextRoundTimer);
    nextRoundTimer = null;
  }
  clearReadyLobbyTimers();

  gameState.roundState = 'READY_LOBBY';
  gameState.round = 0;
  readyLobbyState.active = true;
  readyLobbyState.isStarting = false;
  readyLobbyState.readyUsers = [];
  readyLobbyState.pendingThankUsers = [];
  readyLobbyState.startedAt = Date.now();

  const milestoneStr = MILESTONE_SCORE.toLocaleString('vi-VN');
  const req = readyLobbyState.requiredCount;
  const sessionStartScripts = [
    `Chào mừng cả nhà đã đến với phiên live Vua Tiếng Việt! Để đảm bảo công bằng ngay từ câu đầu tiên, chúng ta sẽ chờ đủ ${req} bạn sẵn sàng rồi mới mở Vòng 1 nhé! Mời cả nhà xem bảng luật trên màn hình: Ghép chữ đoán từ đúng được 100 điểm, chuỗi thắng nhân điểm, chạm mốc ${milestoneStr} điểm sẽ thành Đại Kiện Tướng! Hãy bình luận Sẵn sàng, SS hoặc số 1 ngay nào!`,
    `Xin chào quý khán giả đang có mặt trong phòng live! Phiên chơi Vua Tiếng Việt chuẩn bị khởi tranh! Cả nhà đọc nhanh luật chơi trên màn hình: đoán đúng nhận 100 điểm, giữ chuỗi thắng để nhân điểm, cán mốc ${milestoneStr} điểm để giành chiến thắng! Bình luận Sẵn sàng, SS hoặc số 1 — đủ ${req} bạn sẵn sàng game sẽ bắt đầu công bằng cho tất cả mọi người!`,
    `Phòng live Vua Tiếng Việt đã mở cửa! Trước khi bước vào câu hỏi đầu tiên, mời cả nhà cùng điểm danh cho thật công bằng nhé! Ai chạm mốc ${milestoneStr} điểm trước sẽ lên ngôi Đại Kiện Tướng Tiếng Việt! Cả nhà hãy bình luận ngay Sẵn sàng, SS hoặc số 1 — đủ ${req} người chơi là Vòng 1 nổ súng liền tay!`,
  ];
  const introScripts = [
    `Chặng đua vừa rồi đã khép lại, xin chúc mừng người chiến thắng! Bây giờ chúng ta chuẩn bị bắt đầu game mới! Mời cả nhà xem bảng luật trên màn hình: Ghép chữ đoán từ theo gợi ý để nhận 100 điểm, chuỗi thắng liên tiếp được nhân điểm, ai chạm mốc ${milestoneStr} điểm đầu tiên sẽ trở thành Đại Kiện Tướng Tiếng Việt! Cả nhà hãy bình luận Sẵn sàng, SS hoặc số 1 ngay nhé — đủ ${req} bạn sẵn sàng là game sẽ bắt đầu!`,
    `Ván mới sắp lên sóng rồi cả nhà ơi! Luật chơi cực đơn giản đang hiện trên màn hình: Đúng 1 câu cộng 100 điểm, giữ chuỗi thắng sẽ được nhân điểm cực khủng, và người đầu tiên chạm mốc ${milestoneStr} điểm sẽ lên ngôi Đại Kiện Tướng! Để khai cuộc, cả nhà bình luận Sẵn sàng, SS hoặc số 1 nhé — chỉ cần ${req} bạn sẵn sàng là vào game ngay!`,
    `Xin chúc mừng nhà vô địch vừa rồi, giờ thì bảng điểm đã làm mới về không cho tất cả mọi người! Cơ hội lật kèo và lên ngôi Đại Kiện Tướng mốc ${milestoneStr} điểm đang mở rộng! Mời các cao thủ đọc nhanh bảng luật trên màn hình và bình luận Sẵn sàng hoặc số 1 — đủ ${req} người chơi là chúng ta xuất phát!`,
    `Chào mừng các bạn đến với ván đấu mới của Vua Tiếng Việt! Nhắc nhẹ luật chơi: ghép từ đúng được 100 điểm, chuỗi thắng nhân điểm, thả tim mở rương và follow để mở chữ gợi ý! Ai cán mốc ${milestoneStr} điểm trước sẽ chiến thắng! Bình luận Sẵn sàng, SS hoặc số 1 để điểm danh đủ ${req} bạn và bắt đầu nào!`,
    `Trận chiến mới chuẩn bị nổ súng! Ai sẽ là người đầu tiên chinh phục mốc ${milestoneStr} điểm để trở thành Đại Kiện Tướng Tiếng Việt tiếp theo? Cả nhà hãy xem luật chơi trên màn hình và bình luận ngay chữ Sẵn sàng, SS hoặc số 1! Chỉ cần đủ ${req} bạn điểm danh là Vòng 1 bắt đầu liền tay!`,
  ];

  const ttsText = options.skipIntroTts
    ? ''
    : (options.isSessionStart
        ? pickVariedScript('readySessionStart', sessionStartScripts)
        : pickVariedScript('readyIntro', introScripts));

  console.log(`📋 [BẢNG LUẬT & CHỜ SẴN SÀNG] Mở phòng chờ ${readyLobbyState.requiredCount} người sẵn sàng!`);
  io.emit('readyLobbyStart', {
    ...getReadyLobbyClientState(),
    ttsText,
  });
  io.emit('gameState', getClientGameState());
  scheduleReadyLobbyReminder();
}

function handleReadyLobbyComment(user, text) {
  if (!readyLobbyState.active || readyLobbyState.isStarting) return false;
  const norm = stripVietnameseAccents(normalizeAnswer(text));
  const isReadyCmd = (
    ['san sang', 'ss', 'ready', 'ok', 'oke', 'bat dau', 'choi', 'len', '1', 'co', 'tham gia'].includes(norm) ||
    norm.startsWith('san sang ') ||
    norm.startsWith('ss ')
  );
  if (!isReadyCmd) return false;

  const userKey = user.uniqueId || user.nickname || ('viewer_' + Date.now());
  const alreadyReady = readyLobbyState.readyUsers.some(u => (u.uniqueId || u.nickname) === userKey);
  if (alreadyReady) return true;

  const addedUser = {
    uniqueId: user.uniqueId || userKey,
    nickname: user.nickname || user.uniqueId || 'Khán giả',
    avatar: user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(userKey)}`,
    readyAt: Date.now(),
  };
  readyLobbyState.readyUsers.push(addedUser);

  console.log(`✋ [SẴN SÀNG] ${addedUser.nickname} đã sẵn sàng (${readyLobbyState.readyUsers.length}/${readyLobbyState.requiredCount})`);
  io.emit('readyLobbyUpdate', {
    ...getReadyLobbyClientState(),
    newUser: addedUser,
  });

  if (readyLobbyState.readyUsers.length >= readyLobbyState.requiredCount) {
    completeReadyLobby(addedUser.nickname);
  } else {
    readyLobbyState.pendingThankUsers.push(addedUser.nickname);
    if (readyLobbyState.thankDebounceTimer) {
      clearTimeout(readyLobbyState.thankDebounceTimer);
    }
    readyLobbyState.thankDebounceTimer = setTimeout(flushReadyLobbyThanks, 1100);
    scheduleReadyLobbyReminder();
  }
  return true;
}

// Game State
let gameState = {
  round: 0,
  currentWord: null,       // { id, word, category, hint }
  scrambledLetters: [],   // ['H', 'Ồ', 'N', 'G', 'O', 'A']
  revealedMask: [],       // boolean[] for each char in currentWord.word
  timeLeft: ROUND_TIME_DEFAULT,
  roundState: 'WAITING',   // 'PLAYING' | 'WON' | 'TIMEOUT' | 'TOPIC_VOTING' | 'READY_LOBBY'
  lastWinner: null,
  totalLikes: 0,
  connectedChannel: TIKTOK_USERNAME.startsWith('@') ? TIKTOK_USERNAME : '@' + TIKTOK_USERNAME,
  tiktokConnected: false,
  tiktokConnecting: false,
  tiktokStatusType: 'init',
  tiktokStatusMsg: 'Đang khởi động...',
  totalCommentsReceived: 0,
  ttsEnabled: true,
  isBossRound: false,
  roundTimeTotal: ROUND_TIME_DEFAULT,
  isSpecial500: false,
  special500ActivatorId: null,
  special500ActivatorName: null,
  pointsReward: 100,
};

let timerInterval = null;
let reconnectTimer = null;
let nextRoundTimer = null;
const ANSWER_WINDOW_SECONDS = 10;
let answerWindowActive = false;
let answerWindowLeft = 0;
let answerWindowTimer = null;
let roundCorrectWinners = [];
function getHiddenCommentDelaySeconds() {
  const sec = Number(specialGiftsConfig?.hiddenCommentDelaySeconds);
  return Number.isFinite(sec) ? Math.max(1, Math.min(60, sec)) : 2;
}
const SKIP_VOTE_REQUIRED_DEFAULT = 3;
let skipVoteRequired = Number(process.env.SKIP_VOTE_REQUIRED) || SKIP_VOTE_REQUIRED_DEFAULT;
let nearRevealReachedAt = null;
let hiddenCommentWarningActive = false;
let skipVotes = new Set();
const SPECIAL1000_PRIORITY_SECONDS = 10;
let special1000PriorityUntil = 0;
function getSpecial1000PriorityLeft() {
  if (!gameState.isSpecial1000 || !special1000PriorityUntil) return 0;
  return Math.max(0, Math.ceil((special1000PriorityUntil - Date.now()) / 1000));
}
let isLiveEnded = false;
const DEFAULT_END_LIVE_MESSAGE = 'Cảm ơn tất cả mọi người đã đồng hành, thả tim và bình luận thật nhiệt tình trong buổi live hôm nay! Đừng quên bấm Follow kênh để nhận thông báo và hẹn gặp lại cả nhà ở phiên live tiếp theo nhé! Nếu muốn tiếp thêm động lực cho mình lên sóng đều đặn hơn, mọi người ghé qua bio ủng hộ mình nha. Cảm ơn các bạn rất nhiều ạ! Tạm biệt và moa moa!';
let liveEndMessage = DEFAULT_END_LIVE_MESSAGE;
let isCelebratingMilestone = false;
let activeMilestone = null;
let milestoneReactionState = {
  tomatoCount: 0,
  flowerCount: 0,
  userCooldowns: new Map(),
};
let MILESTONE_SCORE = Math.max(200, Number(process.env.MILESTONE_SCORE) || 2000);
const MILESTONE_DURATION = Number(process.env.MILESTONE_DURATION) || 20; // 20 giây vinh danh cho khán giả chụp màn hình
const leaderboard = new Map();      // uniqueId -> { uniqueId, nickname, avatar, score, wins, milestones }
const donorLeaderboard = new Map(); // uniqueId -> { uniqueId, nickname, avatar, diamonds, giftsCount, lastGiftName, lastGiftTime }
let recentGuesses = [];             // last 15 guesses
let recentJoinedViewers = [];       // up to 10 recent joined viewers { uniqueId, nickname, time, gifterLevel }
const recentHighLevelGreets = new Map(); // uniqueId -> timestamp (chống spam chào cấp cao 5 phút)
const HIGH_LEVEL_VIEWER_MIN = 20;
const HIGH_LEVEL_GREET_COOLDOWN_MS = 5 * 60 * 1000;

// Quản lý Follow & Vinh Danh Nhà Hảo Tâm
let isCelebratingDonorHonor = false;
let donorHonorTimer = null;
let activeDonorHonor = null;
const DONOR_HONOR_DURATION = Number(process.env.DONOR_HONOR_DURATION) || 20; // 20 giây vinh danh nhà hảo tâm
const recentFollowers = new Map(); // uniqueId -> timestamp (chống spam)
let lastFollowEvent = null;

// Quản lý Chuỗi Thắng Liên Tiếp (Combo Win Streak & Flame - Mục 2)
let currentStreakWinner = null; // { uniqueId, nickname, avatar, count, multiplier, basePoints, bonusPoints, totalPoints, streakBadge, streakTitle, flameLevel }

// Quản lý Điểm Quà Tặng (Mặc định 1 Xu = 500 Điểm, có thể chỉnh từ Admin)
let POINTS_PER_DIAMOND = Number(process.env.POINTS_PER_DIAMOND) || 500; // 1 xu tặng quà = +500 điểm
let HEART_ME_POINTS = Number(process.env.HEART_ME_POINTS) || 1000; // Thả Tim đội (Heart Me - 1 xu/ngày) = +1000 điểm
let MAX_GIFT_SCORE = Math.max(0, MILESTONE_SCORE - 200); // Trần điểm từ quà, phải trả lời đúng ít nhất 1 câu mới chạm mốc Win

function getDonorTier(diamonds = 0) {
  const total = Number(diamonds) || 0;
  if (total >= 1000) {
    return { tierKey: 'chi-ton', frameKey: 'challenger', frameName: 'Thách Đấu', titlePrefix: 'Chí Tôn', minDiamonds: 1000 };
  }
  if (total >= 500) {
    return { tierKey: 'de-vuong', frameKey: 'master', frameName: 'Cao Thủ', titlePrefix: 'Đế Vương', minDiamonds: 500 };
  }
  if (total >= 200) {
    return { tierKey: 'vuong-gia', frameKey: 'diamond', frameName: 'Kim Cương', titlePrefix: 'Vương Giả', minDiamonds: 200 };
  }
  if (total >= 100) {
    return { tierKey: 'dai-phu-ho', frameKey: 'platinum', frameName: 'Bạch Kim', titlePrefix: 'Đại Phú Hộ', minDiamonds: 100 };
  }
  if (total >= 50) {
    return { tierKey: 'dai-gia', frameKey: 'gold', frameName: 'Vàng', titlePrefix: 'Đại Gia', minDiamonds: 50 };
  }
  if (total >= 20) {
    return { tierKey: 'thieu-gia', frameKey: 'silver', frameName: 'Bạc', titlePrefix: 'Thiếu Gia', minDiamonds: 20 };
  }
  if (total >= 10) {
    return { tierKey: 'tan-quy', frameKey: 'bronze', frameName: 'Đồng', titlePrefix: 'Tân Quý', minDiamonds: 10 };
  }
  return { tierKey: 'none', frameKey: 'none', frameName: '', titlePrefix: 'bạn', minDiamonds: 0 };
}

function isHeartMeGift(giftName = '', giftId = 0) {
  const id = Number(giftId || 0);
  if (id === 7934) return true;
  const norm = stripVietnameseAccents(String(giftName || '')).toLowerCase().trim();
  return (
    norm.includes('heart me') ||
    norm.includes('heartme') ||
    norm.includes('tim doi') ||
    norm.includes('team heart')
  );
}

function setPointsPerDiamond(newPoints) {
  const parsed = Math.round(Number(newPoints));
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100000) {
    return { ok: false, message: 'Điểm mỗi 1 xu quà phải từ 1 đến 100.000!' };
  }
  POINTS_PER_DIAMOND = parsed;
  console.log(`🌹 [CẬP NHẬT ĐIỂM QUÀ] 1 xu = +${POINTS_PER_DIAMOND} điểm`);
  io.emit('pointsPerDiamondUpdated', { pointsPerDiamond: POINTS_PER_DIAMOND });
  io.emit('gameState', getClientGameState());
  return { ok: true, pointsPerDiamond: POINTS_PER_DIAMOND };
}

function setHeartMePoints(newPoints) {
  const parsed = Math.round(Number(newPoints));
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100000) {
    return { ok: false, message: 'Điểm cộng Tim đội phải từ 1 đến 100.000!' };
  }
  HEART_ME_POINTS = parsed;
  console.log(`🧡 [CẬP NHẬT ĐIỂM TIM ĐỘI] Heart Me = +${HEART_ME_POINTS} điểm`);
  io.emit('heartMePointsUpdated', { heartMePoints: HEART_ME_POINTS });
  io.emit('gameState', getClientGameState());
  return { ok: true, heartMePoints: HEART_ME_POINTS };
}

function setWinScoreTarget(newTarget) {
  const parsed = Math.round(Number(newTarget));
  if (!Number.isFinite(parsed) || parsed < 200 || parsed > 1000000) {
    return { ok: false, message: 'Mốc điểm Win phải từ 200 đến 1.000.000 điểm!' };
  }
  MILESTONE_SCORE = parsed;
  MAX_GIFT_SCORE = Math.max(0, MILESTONE_SCORE - 200);
  console.log(`🎯 [CẬP NHẬT MỐC WIN] Điểm Win mới: ${MILESTONE_SCORE}đ (Trần điểm quà: ${MAX_GIFT_SCORE}đ)`);
  io.emit('winScoreUpdated', { winScoreTarget: MILESTONE_SCORE, maxGiftScore: MAX_GIFT_SCORE });
  io.emit('gameState', getClientGameState());
  return { ok: true, winScoreTarget: MILESTONE_SCORE, maxGiftScore: MAX_GIFT_SCORE };
}

// Quản lý Chống Khoảng Lặng (Anti-Dead Air: 10s im lặng phát giọng đọc khuấy động hoặc nhắc câu hỏi)
const IDLE_TIMEOUT_SECONDS = Number(process.env.IDLE_TIMEOUT_SECONDS) || 10;
let idleSecondsCount = 0;
let idleReminderToggle = false;
let unusedIdleLines = [];

const IDLE_ENGAGING_LINES = [
  "Ủa cả phòng mình đi đâu hết rồi? Câu này dễ thế này mà chưa ai đoán ra sao?",
  "Các cao thủ Tiếng Việt phòng live đâu hết rồi ạ? Mau xuất chiêu cho mọi người trầm trồ nào!",
  "Đừng bảo với tôi là câu đố này làm khó được các bậc thầy ngôn ngữ ở đây nhé!",
  "Trầm ngâm lâu quá nha quý vị ơi! Nhanh tay gõ đáp án vào ô bình luận nào!",
  "Hình như câu này hơi hóc búa thì phải, có ai giải cứu phòng live lúc này không?",
  "Im ắng thế này là mọi người đang vắt óc suy nghĩ hay là đang đi uống trà sữa vậy ta?",
  "Ai sẽ là người đầu tiên phá vỡ sự im lặng và rinh ngay một trăm điểm vòng này đây?",
  "Thời gian đang trôi dần rồi cả nhà ơi, nhìn kỹ các chữ cái bị xáo trộn kìa!",
  "Chữ cái đã bày ra trước mắt rồi, ghép lại một chút là ra ngay đáp án thôi!",
  "Gợi ý to đùng ở góc màn hình kìa quý vị, đọc kỹ một chút là thấy ngay đáp án!",
  "Ai chưa rõ câu hỏi thì nhìn lên góc phải nhé, gợi ý rất rõ ràng luôn đó!",
  "Chỉ cần một đáp án chính xác thôi, ai sẽ là vị cứu tinh của vòng này nào?",
  "Nhanh tay lên nào mọi người ơi, đồng hồ đếm ngược không chờ đợi ai đâu nhé!",
  "Nếu bí từ quá thì cùng nhau chạm nhẹ tay vào màn hình thả tim để mở rương lấy thêm chữ cái gợi ý nhé!",
  "Mọi người cùng nhau nhấp đôi vào màn hình thả tim nào, rương kho báu sắp mở bung rồi đó!",
  "Thả tim nhiệt tình lên cả nhà ơi, rương mở ra là có thêm chữ cái gợi ý và cộng thêm thời gian liền!",
  "Tiến độ rương tim đang tăng rất nhanh, cả nhà cùng chung tay thả tim mở khóa đáp án nào!",
  "Câu này khó quá thì gửi nhẹ một bông hoa hồng để hệ thống mở gợi ý thêm một chữ cái nhé!",
  "Bí đáp án thì đừng quên tuyệt chiêu tặng một bông hoa để hé lộ ngay chữ cái bí mật nha!",
  "Gửi một món quà nhỏ là mở ngay một ô chữ gợi ý, ai sẽ là người tiên phong mở đường vòng này đây?",
  "Muốn vượt lên top bảng xếp hạng? Tặng quà vừa mở chữ vừa cộng thẳng năm trăm điểm luôn nhé!",
  "Cố lên nào các bạn ơi, chiến thắng chỉ cách một bình luận chính xác mà thôi!",
  "Đừng ngại thử vận may, cứ gõ suy đoán của mình vào bình luận, biết đâu lại đúng!",
  "Không khí đang nóng dần lên rồi, hãy cho tôi thấy cánh tay của các chiến thần đố chữ nào!",
  "Mọi người tập trung cao độ quá, sắp có đáp án chính xác xuất hiện rồi đúng không?",
  "Đáp án đang ở ngay trên đầu lưỡi rồi kìa, nhanh tay gõ vào phần chat đi nào!",
  "Tiếng Việt mình phong phú lắm nhé, thử ghép lại các âm tiết xem ra từ gì nào cả nhà!",
  "Có ai nhìn phát ra luôn đáp án không ạ? Gõ ngay cho phòng live trầm trồ đi nào!",
  "Đừng để đối thủ vượt mặt nhé, chỉ cần nhanh tay một chút là có điểm ngay!",
  "Cả phòng mình cùng tập trung cao độ nào, ai sẽ là người giải mã thành công câu này đây?",
  "Bật mí quyền lợi VIP: Top 1, Top 2, Top 3 Tấm Lòng Vàng sẽ được nhân 1.5, 1.2 và 1.1 lần điểm mỗi khi đoán đúng nhé cả nhà!",
  "Đua Top Tấm Lòng Vàng ngay hôm nay để nhận đặc quyền nhân điểm cực khủng khi trả lời đúng câu hỏi!"
];

function resetIdleTimer() {
  idleSecondsCount = 0;
}

function getNextIdleLine() {
  if (unusedIdleLines.length === 0) {
    const combinedIdle = [
      ...IDLE_ENGAGING_LINES,
      ...(Array.isArray(thankScripts.idle_reminder) ? thankScripts.idle_reminder : []),
    ];
    unusedIdleLines = combinedIdle.sort(() => Math.random() - 0.5);
  }
  return unusedIdleLines.pop();
}

let lastScoreCommentaryRound = 0;

function buildScoreRaceCommentary({ prevTop1 = null, isIdle = false } = {}) {
  const lb = getLeaderboardList();
  if (!lb || lb.length === 0) return null;

  const target = MILESTONE_SCORE;
  const nearThreshold = Math.min(400, Math.max(200, Math.round(target * 0.2)));
  const closeGapThreshold = Math.min(200, Math.max(100, Math.round(target * 0.1)));

  const top1 = lb[0];
  const top2 = lb[1] || null;

  const s1 = Number(top1.score) || 0;
  if (s1 <= 0) return null;

  const p1 = sanitizeTtsName(top1.nickname) || top1.nickname || 'Top 1';
  const remain1 = Math.max(0, target - s1);

  const s2 = top2 ? (Number(top2.score) || 0) : 0;
  const p2 = top2 ? (sanitizeTtsName(top2.nickname) || top2.nickname || 'Top 2') : '';
  const remain2 = top2 ? Math.max(0, target - s2) : target;
  const gap = top2 ? Math.max(0, s1 - s2) : s1;

  const vars = {
    p1,
    s1,
    remain1,
    p2,
    s2,
    remain2,
    gap,
    target,
  };

  let category = '';
  let scriptKey = '';
  let highDrama = false;

  // 1. Cả 2 người cùng sát nút VÀ cùng sắp về đích (kịch tính nhất)
  if (
    top2 &&
    s2 >= 200 &&
    remain1 > 0 &&
    remain1 <= nearThreshold &&
    remain2 <= nearThreshold + 150 &&
    gap <= closeGapThreshold &&
    thankScripts.score_photo_finish?.length > 0
  ) {
    category = 'score_photo_finish';
    scriptKey = 'scorePhotoFinish';
    highDrama = true;
  }
  // 2. Đổi ngôi Top 1 ngay sau vòng đấu
  else if (
    !isIdle &&
    prevTop1 &&
    prevTop1.uniqueId &&
    prevTop1.uniqueId !== top1.uniqueId &&
    s1 >= 200 &&
    thankScripts.score_overtake?.length > 0
  ) {
    const prevName = sanitizeTtsName(prevTop1.nickname) || prevTop1.nickname || p2;
    vars.p2 = prevName;
    vars.s2 = Number(prevTop1.score) || s2;
    vars.gap = Math.max(1, s1 - vars.s2);
    category = 'score_overtake';
    scriptKey = 'scoreOvertake';
    highDrama = true;
  }
  // 3. Đồng điểm ở ngôi đầu
  else if (
    top2 &&
    s2 >= 200 &&
    gap === 0 &&
    thankScripts.score_tie_race?.length > 0
  ) {
    category = 'score_tie_race';
    scriptKey = 'scoreTieRace';
    highDrama = true;
  }
  // 4. Top 1 sắp về đích
  else if (
    remain1 > 0 &&
    remain1 <= nearThreshold &&
    thankScripts.score_near_finish?.length > 0
  ) {
    category = 'score_near_finish';
    scriptKey = 'scoreNearFinish';
    highDrama = remain1 <= 200;
  }
  // 5. Top 1 và Top 2 bám đuổi sát nút nhau
  else if (
    top2 &&
    s2 >= 200 &&
    gap > 0 &&
    gap <= closeGapThreshold &&
    thankScripts.score_neck_and_neck?.length > 0
  ) {
    category = 'score_neck_and_neck';
    scriptKey = 'scoreNeckAndNeck';
    highDrama = gap <= 100;
  }
  // 6. Top 1 qua nửa chặng đường và dẫn cách biệt
  else if (
    s1 >= Math.round(target * 0.5) &&
    (!top2 || gap >= 300) &&
    thankScripts.score_big_lead?.length > 0
  ) {
    category = 'score_big_lead';
    scriptKey = 'scoreBigLead';
    highDrama = false;
  }

  if (!category) return null;

  const tpl = pickVariedScript(scriptKey, thankScripts[category]);
  const text = formatThankScript(tpl, vars);
  return text ? { text, highDrama, type: category } : null;
}

function triggerIdleReminder(force = false) {
  if (!force && gameState.roundState !== 'PLAYING') return null;
  if (!force && !gameState.currentWord) return null;
  if (!force && (isCelebratingMilestone || isCelebratingDonorHonor)) return null;
  if (!force && gameState.timeLeft <= 8) return null;

  idleReminderToggle = !idleReminderToggle;
  let ttsText = '';

  if (idleReminderToggle && gameState.currentWord) {
    ttsText = `Xin nhắc lại câu hỏi vòng ${gameState.round}. Chủ đề: ${gameState.currentWord.category}. Gợi ý là: ${gameState.currentWord.hint}`;
  } else {
    const scoreCommentary = buildScoreRaceCommentary({ isIdle: true });
    if (scoreCommentary && (scoreCommentary.highDrama || Math.random() < 0.45)) {
      ttsText = scoreCommentary.text;
    } else {
      ttsText = getNextIdleLine();
    }
  }

  console.log(`🎙️ [CHỐNG KHOẢNG LẶNG 10S] Phát giọng đọc: "${ttsText}"`);
  io.emit('idleReminder', { ttsText });
  resetIdleTimer();
  return ttsText;
}

// Quản lý Rương Kho Báu & Mốc Thả Tim (Like Milestone Chest - Mục 6)
const likeChestConfig = {
  milestoneStep: Number(process.env.LIKE_CHEST_STEP) || 200, // Mặc định mỗi 200 tim thì mở 1 rương
  autoReward: true,
};

let likeChestState = {
  currentLikes: 0,
  chestLikes: 0,
  milestoneStep: likeChestConfig.milestoneStep,
  targetLikes: likeChestConfig.milestoneStep,
  chestsOpened: 0,
  lastChestOpened: null,
};

// Quản lý Thanh Mục Tiêu Quà Phiên Live (Gift Goal -> Vòng Siêu Thưởng 1.000đ)
const giftGoalConfig = {
  step: Math.max(1, Number(process.env.GIFT_GOAL_STEP) || 20), // Mặc định 20 xu -> Vòng Siêu Thưởng 1.000đ
};
let giftGoalState = {
  currentDiamonds: 0,
  totalDiamonds: 0,
  cyclesCompleted: 0,
  pendingSuperRound: false,
};

function getGiftGoalClientState() {
  const step = Math.max(1, giftGoalConfig.step);
  const percent = Math.min(100, Math.floor((giftGoalState.currentDiamonds / step) * 100));
  return {
    currentDiamonds: giftGoalState.currentDiamonds,
    step,
    totalDiamonds: giftGoalState.totalDiamonds,
    cyclesCompleted: giftGoalState.cyclesCompleted,
    pendingSuperRound: giftGoalState.pendingSuperRound,
    percent,
  };
}

function addDiamondsToGiftGoal(diamonds = 0, donorName = '') {
  const inc = Math.max(0, Number(diamonds) || 0);
  if (inc <= 0) return;
  giftGoalState.totalDiamonds += inc;
  giftGoalState.currentDiamonds += inc;

  let reached = false;
  while (giftGoalState.currentDiamonds >= giftGoalConfig.step) {
    giftGoalState.currentDiamonds -= giftGoalConfig.step;
    giftGoalState.cyclesCompleted++;
    giftGoalState.pendingSuperRound = true;
    reached = true;
  }

  const statePayload = getGiftGoalClientState();
  io.emit('giftGoalUpdate', statePayload);

  if (reached) {
    console.log(`🎯 [MỤC TIÊU QUÀ] Đạt mốc ${giftGoalConfig.step} xu! Đã mở khóa Vòng Siêu Thưởng 1.000đ!`);
    const goalTpl = pickVariedScript('giftGoalReached', thankScripts.gift_goal_reached)
      || `Tuyệt vời! Cả phòng đã đạt mục tiêu {goal} điểm tương tác! Vòng tiếp theo sẽ là Vòng Siêu Thưởng 1.000 điểm!`;
    io.emit('giftGoalReached', {
      ...statePayload,
      donorName,
      ttsText: formatThankScript(goalTpl, { goal: giftGoalConfig.step }),
    });
  }
}

// Quản lý Câu Đố Trùm (Đã bỏ theo yêu cầu)
let nextRoundIsBoss = false;
let pendingStreamerWord = null;

let isCelebratingChest = false;
let chestCelebrationTimer = null;
let activeChestCelebration = null;
const CHEST_CELEBRATION_DURATION = 8;
const chestLikers = new Map(); // uniqueId -> { uniqueId, nickname, avatar, likes }

function getTopChestLiker() {
  let top = null;
  for (const entry of chestLikers.values()) {
    if (!top || entry.likes > top.likes) {
      top = entry;
    }
  }
  return top ? { ...top } : null;
}

function getLikeChestClientState() {
  const currentInChest = likeChestState.chestLikes % likeChestState.milestoneStep;
  const percent = Math.min(100, Math.floor((currentInChest / likeChestState.milestoneStep) * 100));
  return {
    currentLikes: likeChestState.currentLikes,
    chestLikes: currentInChest,
    milestoneStep: likeChestState.milestoneStep,
    targetLikes: (likeChestState.chestsOpened + 1) * likeChestState.milestoneStep,
    chestsOpened: likeChestState.chestsOpened,
    percent,
  };
}

function triggerLikeChestOpen(luckyUser = null) {
  likeChestState.chestsOpened++;
  likeChestState.targetLikes = (likeChestState.chestsOpened + 1) * likeChestState.milestoneStep;

  // Tìm người thả tim nhiều nhất trong chu kỳ rương này
  const topLiker = getTopChestLiker() || (luckyUser && (luckyUser.nickname || luckyUser.user) ? {
    uniqueId: luckyUser.uniqueId || luckyUser.nickname || luckyUser.user,
    nickname: luckyUser.nickname || luckyUser.user || luckyUser.uniqueId,
    avatar: luckyUser.avatar || '',
    likes: 0,
  } : null);
  chestLikers.clear();

  console.log(`🎁 [RƯƠNG KHO BÁU] ĐẠT MỐC ${likeChestState.milestoneStep} TIM -> MỞ RƯƠNG THỨ #${likeChestState.chestsOpened}!${topLiker ? ` Top thả tim: ${topLiker.nickname} (${topLiker.likes} tim)` : ''}`);

  const openerDisplay = topLiker ? topLiker.nickname : 'Cả Phòng Thả Tim';

  // 1. Phần thưởng 1: Tự động mở chữ cái gợi ý (ghi nhận tên người thả tim nhiều nhất)
  const lettersRevealed = [];
  if (gameState.roundState === 'PLAYING' && gameState.currentWord) {
    const r1 = revealOneHint({ nickname: openerDisplay, avatar: topLiker?.avatar || '', diamonds: 0 }, 'Thả Tim', true, true);
    if (r1 && r1.letter) lettersRevealed.push(r1.letter);

    // Nếu từ còn nhiều chữ ẩn (>= 2 chữ), mở thêm 1 chữ thứ 2 cho hào sảng
    if (getHiddenLettersCount() >= 2) {
      const r2 = revealOneHint({ nickname: openerDisplay, avatar: topLiker?.avatar || '', diamonds: 0 }, 'Thả Tim', true, true);
      if (r2 && r2.letter) lettersRevealed.push(r2.letter);
    }
  }

  // 2. Phần thưởng 2: Cộng thêm 30 giây suy nghĩ
  addTime(30, `🎁 ${topLiker ? topLiker.nickname + ' mở rương tim' : `Rương Kho Báu #${likeChestState.chestsOpened} nổ tung`} (+30s)`);

  // 3. Phần thưởng 3: Trao thẳng +50 điểm cho người thả tim nhiều nhất
  let luckyReward = null;
  if (topLiker && topLiker.uniqueId) {
    const existing = leaderboard.get(topLiker.uniqueId) || {
      uniqueId: topLiker.uniqueId,
      nickname: topLiker.nickname,
      avatar: topLiker.avatar || '',
      score: 0,
      wins: 0,
      streak: 0,
      maxStreak: 0,
      milestones: [],
    };
    existing.score += 50;
    if (topLiker.nickname) existing.nickname = topLiker.nickname;
    if (topLiker.avatar && !existing.avatar) existing.avatar = topLiker.avatar;
    leaderboard.set(topLiker.uniqueId, existing);
    luckyReward = {
      uniqueId: topLiker.uniqueId,
      nickname: existing.nickname,
      avatar: existing.avatar || '',
      likes: topLiker.likes || 0,
      bonus: 50,
    };
    io.emit('leaderboardReset', getLeaderboardList());
  }

  // Chỉ đọc TTS 1 lần sau mỗi 7 rương tim, gợi ý tặng quà để được nhân điểm (tránh cảm ơn thả tim quá nhiều)
  let ttsText = '';
  if (likeChestState.chestsOpened % 7 === 0) {
    const giftSuggestLines = [
      `Rương tim thứ ${likeChestState.chestsOpened} đã mở! Bật mí cho cả nhà: tặng quà vừa cộng ${POINTS_PER_DIAMOND} điểm mỗi xu, vừa đua Top Tấm Lòng Vàng để được nhân lên tới 1.5 lần điểm khi đoán đúng nhé!`,
      `Chúc mừng cả phòng mở rương thứ ${likeChestState.chestsOpened}! Đừng quên gửi tặng quà để mở chữ cái nhanh hơn và vào Top 3 Tấm Lòng Vàng nhận đặc quyền nhân điểm mỗi khi trả lời đúng nha!`,
      `Rương kho báu thứ ${likeChestState.chestsOpened} đã bung! Mẹo nhỏ cho các cao thủ: tặng quà giúp lên Top Tấm Lòng Vàng để được nhân 1.1 đến 1.5 lần điểm mỗi vòng chơi đó cả nhà ơi!`,
    ];
    const lineIdx = Math.floor(likeChestState.chestsOpened / 7 - 1) % giftSuggestLines.length;
    ttsText = giftSuggestLines[lineIdx];
  }

  const payload = {
    chestNumber: likeChestState.chestsOpened,
    milestone: likeChestState.milestoneStep,
    totalLikes: likeChestState.currentLikes,
    lettersRevealed,
    addedSeconds: 30,
    topLiker: luckyReward || topLiker,
    luckyReward,
    ttsText,
    chestState: getLikeChestClientState(),
    openedAt: Date.now(),
  };
  likeChestState.lastChestOpened = payload;
  isCelebratingChest = true;
  activeChestCelebration = {
    ...payload,
    duration: CHEST_CELEBRATION_DURATION,
    startedAt: Date.now(),
  };

  if (chestCelebrationTimer) clearTimeout(chestCelebrationTimer);
  chestCelebrationTimer = setTimeout(() => {
    isCelebratingChest = false;
    activeChestCelebration = null;
    io.emit('likeChestClose');
  }, CHEST_CELEBRATION_DURATION * 1000);

  io.emit('likeChestOpened', payload);
  return payload;
}

let likeEmitTimer = null;
let pendingLikeAdded = 0;
let pendingLikeUser = null;

function flushLikeUpdate() {
  likeEmitTimer = null;
  if (pendingLikeAdded <= 0) return;
  const added = pendingLikeAdded;
  const lastUser = pendingLikeUser;
  pendingLikeAdded = 0;
  pendingLikeUser = null;

  io.emit('likeUpdate', {
    totalLikes: likeChestState.currentLikes,
    addedLikes: added,
    user: lastUser ? { nickname: lastUser.nickname || lastUser.user, avatar: lastUser.avatar } : null,
    chestState: getLikeChestClientState(),
  });
}

function onLikeReceived(count = 1, user = null) {
  resetIdleTimer();
  const inc = Math.max(1, Number(count) || 1);
  likeChestState.currentLikes += inc;
  likeChestState.chestLikes += inc;
  gameState.totalLikes = likeChestState.currentLikes;

  if (user && (user.uniqueId || user.nickname || user.user)) {
    const uId = user.uniqueId || user.nickname || user.user;
    const nick = user.nickname || user.user || uId;
    const avt = user.avatar || '';
    const prev = chestLikers.get(uId) || { uniqueId: uId, nickname: nick, avatar: avt, likes: 0 };
    prev.likes += inc;
    if (nick) prev.nickname = nick;
    if (avt && !prev.avatar) prev.avatar = avt;
    chestLikers.set(uId, prev);
  }

  while (likeChestState.chestLikes >= likeChestState.milestoneStep) {
    likeChestState.chestLikes -= likeChestState.milestoneStep;
    triggerLikeChestOpen(user);
  }

  pendingLikeAdded += inc;
  if (user) pendingLikeUser = user;
  if (!likeEmitTimer) {
    likeEmitTimer = setTimeout(flushLikeUpdate, 250);
  }
}

function onUserFollow(user) {
  resetIdleTimer();
  const uniqueId = user.uniqueId || user.nickname || 'user_' + Date.now();
  const nickname = user.nickname || user.user || uniqueId;
  const avatar = user.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg';

  const now = Date.now();
  const lastFollow = recentFollowers.get(uniqueId) || 0;
  // Giới hạn 20 giây mỗi người để tránh spam
  if (now - lastFollow < 20000) {
    return null;
  }
  recentFollowers.set(uniqueId, now);
  if (recentFollowers.size > 300) {
    const firstKey = recentFollowers.keys().next().value;
    recentFollowers.delete(firstKey);
  }

  // Tự động mở 3 ô chữ cái gợi ý cho phòng live
  const revealedLetters = [];
  if (gameState.roundState === 'PLAYING' && gameState.currentWord) {
    for (let i = 0; i < 3; i++) {
      const res = revealOneHint({ uniqueId, nickname, avatar }, '💖 Follow Kênh', false, true);
      if (res && res.letter && res.index !== undefined) {
        revealedLetters.push(res.letter);
      } else {
        break; // Hết ô hoặc chạm giới hạn giữ chữ bí mật
      }
    }
  }

  const cleanFollowName = sanitizeTtsName(nickname) || nickname;
  let ttsText = '';
  if (revealedLetters.length > 0) {
    const tpl = pickVariedScript('userFollowLetters', thankScripts.follow_with_letters)
      || `Cảm ơn {name} đã follow kênh và mở tặng {count} chữ cái gợi ý: {letters}! Chúc cả nhà đoán đúng!`;
    ttsText = formatThankScript(tpl, {
      name: cleanFollowName,
      count: revealedLetters.length,
      letters: revealedLetters.join(', '),
    });
  } else {
    const tpl = pickVariedScript('userFollowPlain', thankScripts.follow_plain)
      || `Cảm ơn {name} đã follow kênh! Chúc bạn chơi game vui vẻ!`;
    ttsText = formatThankScript(tpl, { name: cleanFollowName });
  }

  const payload = {
    user: { uniqueId, nickname, avatar },
    ttsText,
    revealedLetters,
    timestamp: now
  };

  lastFollowEvent = payload;
  console.log(`💖 [TikTok Follow] Cảm ơn ${nickname} (@${uniqueId}) đã follow kênh! (Mở ${revealedLetters.length} ô chữ: ${revealedLetters.join(', ')})`);
  io.emit('userFollow', payload);
  return payload;
}

function triggerDonorHonorCelebration(donor = null, duration = DONOR_HONOR_DURATION) {
  const donorList = getDonorLeaderboardList();
  const top1 = donorList[0] || donor;
  const targetDonor = donor || top1;
  if (!targetDonor) return null;

  isCelebratingDonorHonor = true;
  const top5Donors = donorList.slice(0, 5);

  let top5Tts = '';
  if (top5Donors.length > 0) {
    const listDesc = top5Donors.map((d, i) => `Top ${i + 1}: ${d.nickname} ${d.diamonds} điểm quà`).join(', ');
    top5Tts = ` Cùng bảng vàng Top 5 khán giả đồng hành: ${listDesc}.`;
  }

  const targetTier = getDonorTier(targetDonor.diamonds || 0);
  const honorSubject = targetTier.minDiamonds >= 20 ? `${targetTier.titlePrefix} ${targetDonor.nickname}` : `khán giả ${targetDonor.nickname}`;
  const donorHonorTpl = pickVariedScript('donorHonor', thankScripts.donor_honor)
    || `Nhiệt liệt cảm ơn {name} đã đồng hành và gửi tặng {diamonds} điểm quà cho trò chơi! Chân thành cảm ơn sự ủng hộ của bạn!`;
  const honorIntro = formatThankScript(donorHonorTpl, {
    name: honorSubject,
    diamonds: targetDonor.diamonds,
  });
  const ttsText = top5Tts ? `${honorIntro}${top5Tts}` : honorIntro;

  activeDonorHonor = {
    donor: {
      uniqueId: targetDonor.uniqueId,
      nickname: targetDonor.nickname,
      avatar: targetDonor.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
      diamonds: targetDonor.diamonds,
      giftsCount: targetDonor.giftsCount || 1,
      lastGiftName: targetDonor.lastGiftName || 'Quà VIP',
      tier: targetTier,
    },
    top5: top5Donors,
    title: targetTier.minDiamonds >= 20 ? `${targetTier.titlePrefix.toUpperCase()} - BẢNG VÀNG TRI ÂN` : 'ĐỆ NHẤT PHÚ HỘ - BẢNG VÀNG TRI ÂN',
    duration: duration,
    startedAt: Date.now(),
    ttsText: ttsText,
  };

  console.log(`🌟 [VINH DANH NHÀ HẢO TÂM] ${targetDonor.nickname} với ${targetDonor.diamonds} xu! (${duration}s)`);
  io.emit('donorHonorCelebration', activeDonorHonor);

  if (donorHonorTimer) clearTimeout(donorHonorTimer);
  donorHonorTimer = setTimeout(() => {
    endDonorHonor();
  }, duration * 1000);

  return activeDonorHonor;
}

function endDonorHonor() {
  if (donorHonorTimer) {
    clearTimeout(donorHonorTimer);
    donorHonorTimer = null;
  }
  isCelebratingDonorHonor = false;
  activeDonorHonor = null;
  io.emit('donorHonorEnd');
}

function endMilestoneAndResetLeaderboard() {
  if (nextRoundTimer) {
    clearTimeout(nextRoundTimer);
    nextRoundTimer = null;
  }
  isCelebratingMilestone = false;
  activeMilestone = null;
  milestoneReactionState.tomatoCount = 0;
  milestoneReactionState.flowerCount = 0;
  milestoneReactionState.userCooldowns.clear();
  currentStreakWinner = null;
  console.log('🔄 [Vinh Danh Hoàn Tất] Reset bảng top điểm (giữ nguyên bảng tấm lòng vàng)! Bắt đầu chặng đua mới.');

  // Reset bảng điểm (không reset bảng tấm lòng vàng / donorLeaderboard)
  leaderboard.clear();
  io.emit('leaderboardReset', []);
  io.emit('milestoneEnd');
  io.emit('streakUpdate', null);
  startReadyLobby();
}

function triggerMilestoneCelebration(user, score = MILESTONE_SCORE, duration = MILESTONE_DURATION) {
  isCelebratingMilestone = true;
  milestoneReactionState.tomatoCount = 0;
  milestoneReactionState.flowerCount = 0;
  milestoneReactionState.userCooldowns.clear();
  const top5List = getLeaderboardList().slice(0, 5);
  const topDonorsList = getDonorLeaderboardList().slice(0, 5);

  let top5Tts = '';
  if (top5List.length > 0) {
    const listDescriptions = top5List.map((p, idx) => `Top ${idx + 1}: ${p.nickname} ${p.score} điểm`).join(', ');
    top5Tts = ` Vinh danh bảng vàng Top 5: ${listDescriptions}.`;
  }

  let topDonorsTts = '';
  if (topDonorsList.length > 0) {
    const top1 = topDonorsList[0];
    topDonorsTts = ` Trân trọng cảm ơn quán quân tương tác ${top1.nickname} cùng tất cả khán giả đã đồng hành hết mình!`;
  }

  const ttsText = `Nhiệt liệt chúc mừng Đại Kiện Tướng ${user.nickname} đã xuất sắc đoán đúng câu quyết định để chạm mốc ${score} điểm!${top5Tts}${topDonorsTts} Chân thành cảm ơn tất cả quý khán giả đã nhiệt tình tham gia! Lưu ý: Game chưa kết thúc đâu nhé, mọi người hãy ở lại phòng live để chờ khởi động phiên mới ngay sau đây! Trong lúc chờ, cả nhà có thể bình luận 1 để ném cà chua hoặc 2 để tặng hoa cho nhà vô địch!`;
  console.log(`🌟 ĐẠI VINH DANH CÁN MỐC: ${user.nickname} đạt ${score} điểm! (${duration}s)`);
  console.log(`📢 BẢNG VÀNG TOP 5 CAO THỦ:\n` + top5List.map((p, i) => `   Top ${i + 1}: ${p.nickname} (${p.score}đ)`).join('\n'));
  console.log(`💎 BẢNG VÀNG TOP NHÀ HẢO TÂM:\n` + topDonorsList.map((d, i) => `   Top ${i + 1}: ${d.nickname} (${d.diamonds} xu)`).join('\n'));

  activeMilestone = {
    user: {
      uniqueId: user.uniqueId,
      nickname: user.nickname,
      avatar: user.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
      score: score,
      wins: user.wins || Math.floor(score / 100),
    },
    top5: top5List,
    topDonors: topDonorsList,
    milestone: score,
    title: 'ĐẠI KIỆN TƯỚNG TIẾNG VIỆT',
    duration: duration,
    startedAt: Date.now(),
    tomatoCount: 0,
    flowerCount: 0,
    ttsText: ttsText,
  };

  io.emit('milestoneCelebration', activeMilestone);

  if (nextRoundTimer) clearTimeout(nextRoundTimer);
  nextRoundTimer = setTimeout(() => {
    endMilestoneAndResetLeaderboard();
  }, duration * 1000);
}

function getLeaderboardList() {
  const sorted = Array.from(leaderboard.values())
    .sort((a, b) => b.score - a.score || b.wins - a.wins);
  if (sorted.length > 500) {
    const keepSet = new Set(sorted.slice(0, 250).map(u => u.uniqueId));
    for (const key of leaderboard.keys()) {
      if (!keepSet.has(key)) leaderboard.delete(key);
    }
  }
  return sorted.slice(0, 10);
}

function getDonorLeaderboardList() {
  return Array.from(donorLeaderboard.values())
    .sort((a, b) => b.diamonds - a.diamonds || b.giftsCount - a.giftsCount)
    .slice(0, 10)
    .map(d => ({
      ...d,
      tier: getDonorTier(d.diamonds || 0),
    }));
}

function recordGiftDonation(user, giftName, diamonds = 1, repeatCount = 1, options = {}) {
  resetIdleTimer();
  const skipLeaderboardScore = Boolean(options?.skipLeaderboardScore);
  const count = Math.max(1, Number(repeatCount) || 1);
  const singleValue = Math.max(1, Number(diamonds) || 1);
  const totalDiamonds = singleValue * count;

  const key = user.uniqueId || user.nickname || 'donor_' + Date.now();
  const oldTopDonor = getDonorLeaderboardList()[0];
  const oldTop1Id = oldTopDonor?.uniqueId;

  const existing = donorLeaderboard.get(key) || {
    uniqueId: user.uniqueId || key,
    nickname: user.nickname || user.user || 'Nhà Hảo Tâm',
    avatar: user.avatar || '',
    diamonds: 0,
    giftsCount: 0,
    lastGiftName: giftName,
    lastGiftTime: Date.now()
  };

  const oldDiamonds = Number(existing.diamonds) || 0;
  existing.diamonds = oldDiamonds + totalDiamonds;
  existing.giftsCount += count;
  existing.lastGiftName = giftName;
  existing.lastGiftTime = Date.now();
  if (user.avatar && !existing.avatar) existing.avatar = user.avatar;
  if (user.nickname && user.nickname !== existing.nickname) existing.nickname = user.nickname;
  donorLeaderboard.set(key, existing);

  let actualAddedPoints = 0;
  let pointsFromGift = 0;
  let totalScoreAfter = 0;
  let currentLeaderboard = getLeaderboardList();
  let roseRoll = null;

  if (!skipLeaderboardScore) {
    // 1. Tim đội (Heart Me) dùng HEART_ME_POINTS, Rose dùng random 0-500đ, quà thường dùng POINTS_PER_DIAMOND
    const isHeartMe = isHeartMeGift(giftName, options?.giftId);
    const isRose = !isHeartMe && roseDiceConfig.enabled && isRoseGift(giftName, options?.giftId, roseDiceConfig);
    if (isRose) {
      roseRoll = rollRoseReward(count, roseDiceConfig);
      pointsFromGift = roseRoll.totalRolledPoints;
    } else {
      pointsFromGift = isHeartMe
        ? count * HEART_ME_POINTS
        : totalDiamonds * POINTS_PER_DIAMOND;
    }
    const donorKey = user.uniqueId || key;
    const playerInLeaderboard = leaderboard.get(donorKey) || {
      uniqueId: donorKey,
      nickname: user.nickname || existing.nickname,
      avatar: user.avatar || existing.avatar || '',
      score: 0,
      wins: 0,
      streak: 0,
      maxStreak: 0,
      milestones: [],
    };
    if (!playerInLeaderboard.milestones) playerInLeaderboard.milestones = [];

    const oldScore = playerInLeaderboard.score;
    const rawNewScore = oldScore + pointsFromGift;
    const cappedScore = (roseRoll && !roseRoll.respectMaxGiftScore)
      ? rawNewScore
      : Math.min(MAX_GIFT_SCORE, rawNewScore);
    const newScore = Math.max(oldScore, cappedScore);
    actualAddedPoints = Math.max(0, newScore - oldScore);
    playerInLeaderboard.score = newScore;
    totalScoreAfter = newScore;

    if (user.avatar && !playerInLeaderboard.avatar) playerInLeaderboard.avatar = user.avatar;
    if (user.nickname && user.nickname !== playerInLeaderboard.nickname) playerInLeaderboard.nickname = user.nickname;
    leaderboard.set(donorKey, playerInLeaderboard);
    currentLeaderboard = getLeaderboardList();
    io.emit('leaderboardUpdate', currentLeaderboard);
    io.emit('leaderboardReset', currentLeaderboard);

    const roseRollPayload = roseRoll
      ? { ...roseRoll, actualAddedPoints, totalScoreAfter }
      : null;

    io.emit('donorScoreAdded', {
      uniqueId: donorKey,
      nickname: playerInLeaderboard.nickname,
      avatar: playerInLeaderboard.avatar,
      giftName,
      diamonds: totalDiamonds,
      giftPoints: actualAddedPoints,
      rawPoints: pointsFromGift,
      totalScore: playerInLeaderboard.score,
      leaderboard: currentLeaderboard,
      maxGiftScore: MAX_GIFT_SCORE,
      reachCap: playerInLeaderboard.score >= MAX_GIFT_SCORE,
      roseRoll: roseRollPayload,
    });

    console.log(`🎁 [Tặng Quà +Điểm] ${playerInLeaderboard.nickname} tặng ${giftName} (${totalDiamonds} xu${roseRoll ? `, Rose Dice [${roseRoll.rolls.join(', ')}]` : ''}): +${actualAddedPoints}đ (Tổng: ${playerInLeaderboard.score}đ / Max quà: ${MAX_GIFT_SCORE}đ)`);
  }

  const donorList = getDonorLeaderboardList();
  const newTopDonor = donorList[0];
  const donorRankIndex = donorList.findIndex(d => d.uniqueId === existing.uniqueId);
  const donorRank = donorRankIndex >= 0 ? donorRankIndex + 1 : donorList.length;
  const previousTier = getDonorTier(oldDiamonds);
  const donorTier = getDonorTier(existing.diamonds || 0);
  const leveledUp = donorTier.minDiamonds > previousTier.minDiamonds;

  const cleanDonorName = sanitizeTtsName(existing.nickname) || existing.nickname;
  const giftGratitudeTpl = pickVariedScript('giftGratitude', thankScripts.gift_gratitude)
    || `Thật sự biết ơn tấm lòng và sự nhiệt tình của {name} dành cho mình.`;
  const giftGratitudeTts = skipLeaderboardScore
    ? ''
    : formatThankScript(giftGratitudeTpl, {
        name: cleanDonorName,
        titleName: `${donorTier.titlePrefix} ${cleanDonorName}`,
      });

  const payload = {
    donor: {
      uniqueId: existing.uniqueId,
      nickname: existing.nickname,
      avatar: existing.avatar || user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(existing.uniqueId)}`,
      tier: donorTier,
    },
    donorTier,
    previousTier,
    leveledUp,
    giftName,
    diamonds: totalDiamonds,
    repeatCount: count,
    totalDiamonds: existing.diamonds,
    donorRank,
    donorLeaderboard: donorList,
    topDonor: newTopDonor || null,
    giftPoints: actualAddedPoints,
    totalScore: totalScoreAfter,
    roseRoll: roseRoll ? { ...roseRoll, actualAddedPoints, totalScoreAfter } : null,
    ttsText: giftGratitudeTts,
    timestamp: Date.now()
  };

  io.emit('donorUpdate', payload);
  if (!skipLeaderboardScore) {
    io.emit('giftHonorNotification', payload);
  }

  addDiamondsToGiftGoal(totalDiamonds, existing.nickname);

  // Kích hoạt Siêu Vinh Danh Nhà Hảo Tâm nếu:
  // 1) Lượt tặng này có giá trị lớn (>= 50 xu)
  // 2) Hoặc vượt lên Top 1 nhà hảo tâm với tổng tích lũy >= 20 xu
  if (!skipLeaderboardScore && !isCelebratingMilestone) {
    if (totalDiamonds >= 50 || (oldTop1Id !== existing.uniqueId && newTopDonor?.uniqueId === existing.uniqueId && existing.diamonds >= 20)) {
      triggerDonorHonorCelebration(existing, DONOR_HONOR_DURATION);
    }
  }

  return payload;
}

function stripVietnameseAccents(str) {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd');
}

// Cấu hình tính năng Phá Hoại: Hạc Giấy (99 xu) -> Reset Bảng Xếp Hạng Điểm (giữ nguyên Bảng Tấm Lòng Vàng)
const sabotageConfig = {
  enabled: true,
  targetDiamonds: 99,
};

function isSabotageCraneGift(giftName = '', singleDiamondValue = 0) {
  const norm = stripVietnameseAccents(String(giftName || '')).toLowerCase().trim();
  const isCraneName =
    norm.includes('hac giay') ||
    norm.includes('paper crane') ||
    norm.includes('crane');
  return isCraneName || Number(singleDiamondValue) === sabotageConfig.targetDiamonds;
}

function triggerSabotageResetLeaderboard(user = {}, giftName = 'Hạc Giấy', totalDiamonds = 99) {
  const affectedPlayers = leaderboard.size;
  leaderboard.clear();
  currentStreakWinner = null;
  io.emit('streakUpdate', null);
  io.emit('leaderboardReset', []);

  const nickname = user.nickname || user.user || 'Kẻ Phá Hoại';
  const uniqueId = user.uniqueId || ('sabotage_' + Date.now());
  const avatar = user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(uniqueId)}`;

  const payload = {
    user: { uniqueId, nickname, avatar },
    giftName: giftName || 'Hạc Giấy',
    diamonds: Number(totalDiamonds) || 99,
    affectedPlayers,
    ttsText: `Bất ngờ! ${nickname} vừa gửi ${giftName || 'Hạc Giấy'} để đảo ngược bảng xếp hạng! Toàn bộ điểm vòng hiện tại đã được làm mới về không! Cuộc đua bắt đầu lại từ đầu!`,
    timestamp: Date.now(),
  };

  console.log(`🦢 [PHÁ HOẠI - RESET BXH ĐIỂM] ${nickname} tặng ${payload.giftName} (${payload.diamonds} xu) -> Đã xóa ${affectedPlayers} người khỏi BXH điểm (Giữ nguyên Bảng Tấm Lòng Vàng)!`);
  io.emit('sabotageResetLeaderboard', payload);
  return payload;
}

function normalizeAnswer(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/[^a-z0-9àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getPlayedKey(wordId, packId = currentPackId) {
  return `${packId}:${wordId}`;
}

function isWordPlayed(wordId, packId = currentPackId) {
  if (playedWordIds.has(getPlayedKey(wordId, packId))) return true;
  // Tương thích ngược với file played_words.json cũ chỉ lưu id số cho gói special
  return packId === 'special' && playedWordIds.has(wordId);
}

function markWordPlayed(wordId, packId = currentPackId) {
  playedWordIds.add(getPlayedKey(wordId, packId));
}

function getCurrentPackPlayedCount() {
  return wordsData.filter(w => isWordPlayed(w.id, currentPackId)).length;
}

function clearPackPlayedWords(packId = currentPackId) {
  const prefix = `${packId}:`;
  for (const key of Array.from(playedWordIds)) {
    if (typeof key === 'string' && key.startsWith(prefix)) {
      playedWordIds.delete(key);
    }
  }
  if (packId === 'special') {
    for (const w of wordsData) {
      playedWordIds.delete(w.id);
    }
  }
}

function loadPlayedWords() {
  try {
    if (fs.existsSync(PLAYED_WORDS_FILE)) {
      const data = JSON.parse(fs.readFileSync(PLAYED_WORDS_FILE, 'utf-8'));
      if (Array.isArray(data)) {
        playedWordIds = new Set(data);
        console.log(`[Deck] Đã nạp ${getCurrentPackPlayedCount()}/${wordsData.length} câu đã chơi của gói "${currentPackId}" từ ${PLAYED_WORDS_FILE}`);
      }
    }
  } catch (err) {
    console.error('[Deck] Lỗi đọc file played_words.json:', err.message);
    playedWordIds = new Set();
  }
}

let savePlayedWordsTimer = null;
function savePlayedWords() {
  if (savePlayedWordsTimer) clearTimeout(savePlayedWordsTimer);
  savePlayedWordsTimer = setTimeout(async () => {
    savePlayedWordsTimer = null;
    try {
      await fs.promises.writeFile(PLAYED_WORDS_FILE, JSON.stringify(Array.from(playedWordIds), null, 2), 'utf-8');
    } catch (err) {
      console.error('[Deck] Lỗi lưu file played_words.json:', err.message);
    }
  }, 500);
}

function buildDeck() {
  let unplayed = wordsData.filter(w => !isWordPlayed(w.id, currentPackId));

  // Nếu đã chơi hết sạch toàn bộ kho câu trong gói hiện tại -> Tự động xáo lại từ đầu
  if (unplayed.length === 0) {
    console.log(`[Deck] 🎉 ĐÃ CHƠI HẾT TOÀN BỘ ${wordsData.length} CÂU HỎI CỦA GÓI "${currentPackId}"! Đang làm mới bộ bài...`);
    clearPackPlayedWords(currentPackId);
    savePlayedWords();
    unplayed = [...wordsData];
  }

  // Fisher-Yates Shuffle
  wordDeck = shuffle(unplayed);
  console.log(`[Deck] Đã xáo bộ bài mới (${currentPackId}): ${wordDeck.length} câu sẵn sàng (Đã chơi: ${getCurrentPackPlayedCount()}/${wordsData.length})`);
}

// Khởi tạo deck ban đầu
loadPlayedWords();
buildDeck();

function pickNextWord() {
  if (wordDeck.length === 0) {
    buildDeck();
  }

  const picked = wordDeck.pop();
  markWordPlayed(picked.id, currentPackId);
  savePlayedWords();

  console.log(`[Deck] Rút câu id=${picked.id}: "${picked.word}" (Còn lại trong bộ bài: ${wordDeck.length}/${wordsData.length} câu)`);
  return picked;
}


function pickBossWord() {
  const bossCandidates = wordsData.filter(w => {
    const wordCount = w.word.trim().split(/\s+/).length;
    const isBossCategory = ['Thành Ngữ', 'Tục Ngữ', 'Ca Dao', 'Văn Học', 'Truyền Thuyết'].includes(w.category);
    return wordCount >= 4 || (isBossCategory && w.word.length >= 10);
  });

  let unplayedBoss = bossCandidates.filter(w => !isWordPlayed(w.id, currentPackId));
  if (unplayedBoss.length === 0) {
    unplayedBoss = bossCandidates;
  }

  const picked = unplayedBoss[Math.floor(Math.random() * unplayedBoss.length)] || pickNextWord();
  markWordPlayed(picked.id, currentPackId);
  savePlayedWords();

  const deckIdx = wordDeck.findIndex(w => w.id === picked.id);
  if (deckIdx !== -1) wordDeck.splice(deckIdx, 1);

  console.log(`[Boss Deck] ⚔️ Rút CÂU ĐỐ TRÙM id=${picked.id}: "${picked.word}" (${picked.category})`);
  return picked;
}

function loadPack(packId) {
  const pack = AVAILABLE_PACKS.find(p => p.id === packId) || AVAILABLE_PACKS[0];
  currentPackId = pack.id;
  try {
    const pFile = path.resolve(__dirname, pack.file);
    const raw = JSON.parse(fs.readFileSync(pFile, 'utf-8'));
    if (Array.isArray(raw)) {
      wordsData = [...raw];
      pack.totalWords = wordsData.length;
      const formattedCount = wordsData.length.toLocaleString('vi-VN');
      pack.name = pack.name.replace(/\([\d.,]+\s*câu(\s+tổng hợp)?\)/i, (_, suffix) => `(${formattedCount} câu${suffix || ''})`);
      console.log(`📦 [GÓI CÂU HỎI] Đã nạp "${pack.name}": ${wordsData.length} câu.`);
      buildDeck();
      io.emit('packChanged', {
        currentPackId,
        packName: pack.name,
        totalWords: wordsData.length,
        remainingInDeck: wordDeck.length,
        playedCount: getCurrentPackPlayedCount(),
      });
      return true;
    }
  } catch (e) {
    console.error('[GÓI CÂU HỎI LỖI]', e.message);
  }
  return false;
}

function startTopicVoting() {
  if (gameState.roundState === 'TOPIC_VOTING') return;
  if (isCelebratingMilestone || isCelebratingDonorHonor) return;

  const allCats = [...new Set(wordsData.map(w => w.category))];
  const shuffledCats = shuffle(allCats).slice(0, 3);
  const options = shuffledCats.map((cat, idx) => ({
    id: idx + 1,
    name: cat,
    votes: 0,
    percent: 0,
  }));

  topicVoteState = {
    active: true,
    options,
    votedUsers: new Set(),
    timeLeft: 12,
    duration: 12,
    timer: null,
  };

  gameState.roundState = 'TOPIC_VOTING';
  const ttsText = `Cả phòng hãy cùng bình chọn chủ đề cho câu hỏi tiếp theo! Bình luận 1 cho ${options[0].name}, 2 cho ${options[1].name}, hoặc 3 cho ${options[2].name}! Câu hỏi đặc biệt này sẽ được thưởng 500 điểm!`;
  console.log(`🗳️ [BÌNH CHỌN CHỦ ĐỀ] Bắt đầu 12s bình chọn giữa 3 chủ đề: 1: ${options[0].name} | 2: ${options[1].name} | 3: ${options[2].name}`);

  io.emit('topicVotingStart', {
    options: topicVoteState.options,
    duration: topicVoteState.duration,
    timeLeft: topicVoteState.timeLeft,
    ttsText,
  });

  if (topicVoteState.timer) clearInterval(topicVoteState.timer);
  topicVoteState.timer = setInterval(() => {
    topicVoteState.timeLeft--;
    io.emit('topicVotingTick', {
      timeLeft: topicVoteState.timeLeft,
      options: topicVoteState.options,
    });

    if (topicVoteState.timeLeft <= 0) {
      endTopicVoting();
    }
  }, 1000);
}

function endTopicVoting() {
  if (topicVoteState.timer) {
    clearInterval(topicVoteState.timer);
    topicVoteState.timer = null;
  }
  topicVoteState.active = false;

  const sorted = [...topicVoteState.options].sort((a, b) => b.votes - a.votes);
  const topVotes = sorted[0].votes;
  const topTied = sorted.filter(o => o.votes === topVotes);
  const winner = topTied[Math.floor(Math.random() * topTied.length)];

  nextSpecialCategory = winner.name;
  isSpecial500Round = true;

  const ttsText = `Chủ đề ${winner.name} đã chiến thắng bình chọn với ${winner.votes} phiếu! Xin mời quý vị cùng đến với câu hỏi đặc biệt 500 điểm!`;
  console.log(`🎉 [KẾT QUẢ BÌNH CHỌN] Chủ đề chiến thắng: "${winner.name}" (${winner.votes} phiếu) -> Kích hoạt câu hỏi đặc biệt 500đ!`);

  io.emit('topicVotingEnd', {
    winner,
    options: topicVoteState.options,
    ttsText,
    isSpecial500: true,
  });

  if (nextRoundTimer) clearTimeout(nextRoundTimer);
  nextRoundTimer = setTimeout(() => {
    startNewRound();
  }, 3500);
}

function scheduleNextRound() {
  questionsInVoteCycle++;
  console.log(`📌 Tiến độ chu kỳ bình chọn chủ đề: ${questionsInVoteCycle}/${TOPIC_VOTE_INTERVAL} câu`);
  if (questionsInVoteCycle >= TOPIC_VOTE_INTERVAL) {
    questionsInVoteCycle = 0;
    startTopicVoting();
  } else {
    startNewRound();
  }
}

function startNewRound() {
  if (readyLobbyState.active || readyLobbyState.isStarting) {
    readyLobbyState.active = false;
    readyLobbyState.isStarting = false;
    clearReadyLobbyTimers();
    io.emit('readyLobbyEnd');
  }
  if (timerInterval) clearInterval(timerInterval);
  if (answerWindowTimer) {
    clearInterval(answerWindowTimer);
    answerWindowTimer = null;
  }
  answerWindowActive = false;
  answerWindowLeft = 0;
  roundCorrectWinners = [];
  nearRevealReachedAt = null;
  hiddenCommentWarningActive = false;
  skipVotes.clear();
  if (nextRoundTimer) {
    clearTimeout(nextRoundTimer);
    nextRoundTimer = null;
  }

  nextRoundIsBoss = false;

  let wordObj;
  if (pendingStreamerWord) {
    wordObj = { ...pendingStreamerWord };
    pendingStreamerWord = null;
    if (wordObj.id) {
      markWordPlayed(wordObj.id, wordObj.packId || currentPackId);
      savePlayedWords();
      const deckIdx = wordDeck.findIndex(w => w.id === wordObj.id);
      if (deckIdx !== -1) wordDeck.splice(deckIdx, 1);
    }
    console.log(`[Streamer Pick] 🎯 Phát câu hỏi do Streamer chỉ định: "${wordObj.word}" (${wordObj.category})`);
  } else if (isSpecial500Round && nextSpecialCategory) {
    const candidates = wordDeck.filter(w => w.category === nextSpecialCategory);
    if (candidates.length > 0) {
      wordObj = candidates[Math.floor(Math.random() * candidates.length)];
      const idx = wordDeck.findIndex(w => w.id === wordObj.id);
      if (idx !== -1) wordDeck.splice(idx, 1);
      markWordPlayed(wordObj.id, currentPackId);
      savePlayedWords();
    } else {
      wordObj = pickNextWord();
    }
    console.log(`🌟 [CÂU HỎI ĐẶC BIỆT 500Đ] Rút câu theo chủ đề bình chọn "${wordObj.category}": "${wordObj.word}"`);
  } else {
    wordObj = pickNextWord();
  }
  const rawChars = wordObj.word.split('');

  // Extract non-space characters for scrambling
  const nonSpaces = rawChars.filter(c => c !== ' ');
  let scrambled = shuffle(nonSpaces);

  // Guarantee not identical to original
  if (scrambled.join('') === nonSpaces.join('') && scrambled.length > 1) {
    scrambled.reverse();
  }

  // Initial mask: spaces are revealed, letters hidden
  const mask = rawChars.map(c => c === ' ');

  gameState.round++;
  gameState.isBossRound = false;
  gameState.currentWord = wordObj;
  gameState.scrambledLetters = scrambled;
  gameState.revealedMask = mask;
  gameState.roundTimeTotal = ROUND_TIME_DEFAULT;
  gameState.timeLeft = gameState.roundTimeTotal;
  gameState.roundState = 'PLAYING';

  if (giftGoalState.pendingSuperRound) {
    giftGoalState.pendingSuperRound = false;
    gameState.isSpecial1000 = true;
    gameState.isSpecial500 = false;
    gameState.special500ActivatorId = null;
    gameState.special500ActivatorName = null;
    gameState.pointsReward = 1000;
    special1000PriorityUntil = Date.now() + SPECIAL1000_PRIORITY_SECONDS * 1000;
    io.emit('giftGoalUpdate', getGiftGoalClientState());
  } else if (isSpecial500Round) {
    gameState.isSpecial1000 = false;
    gameState.isSpecial500 = true;
    gameState.special500ActivatorId = pendingSpecial500Activator?.uniqueId || null;
    gameState.special500ActivatorName = pendingSpecial500Activator?.nickname || null;
    gameState.pointsReward = specialGiftsConfig.fingerHeart?.basePoints || 500;
    special1000PriorityUntil = 0;
  } else {
    gameState.isSpecial1000 = false;
    gameState.isSpecial500 = false;
    gameState.special500ActivatorId = null;
    gameState.special500ActivatorName = null;
    gameState.pointsReward = 100;
    special1000PriorityUntil = 0;
  }
  isSpecial500Round = false;
  pendingSpecial500Activator = null;
  nextSpecialCategory = null;

  console.log(`\n[Vòng ${gameState.round}] ${gameState.isSpecial1000 ? '🔥 VÒNG SIÊU THƯỞNG 1.000Đ 🔥 | ' : (gameState.isSpecial500 ? '🌟 CÂU HỎI ĐẶC BIỆT 500Đ 🌟 | ' : '')}Từ cần đoán: "${wordObj.word}" (Chủ đề: ${wordObj.category})`);

  let ttsText = '';
  if (gameState.isSpecial1000) {
    ttsText = `Vòng ${gameState.round}. Vòng Siêu Thưởng 1.000 điểm! 10 giây đầu tiên ưu tiên riêng cho các Tấm Lòng Vàng trả lời trước! Chủ đề: ${wordObj.category}. Gợi ý là: ${wordObj.hint}`;
  } else if (gameState.isSpecial500) {
    ttsText = `Vòng ${gameState.round}. Câu hỏi đặc biệt 500 điểm! Chủ đề: ${wordObj.category}. Gợi ý là: ${wordObj.hint}`;
  } else if (gameState.round === 1) {
    const round1Scripts = [
      `Phát súng mở màn Vòng 1! Chủ đề: ${wordObj.category}. Gợi ý là: ${wordObj.hint}`,
      `Vòng 1 chính thức khai cuộc! Chủ đề đầu tiên: ${wordObj.category}. Gợi ý: ${wordObj.hint}`,
      `Cùng khởi động Vòng 1 thật bùng nổ nào! Chủ đề: ${wordObj.category}. Gợi ý cho cả nhà: ${wordObj.hint}`,
      `Câu hỏi mở hàng Vòng 1 đã lên sóng! Chủ đề: ${wordObj.category}. Gợi ý: ${wordObj.hint}`,
      `Ai sẽ là người ghi 100 điểm đầu tiên ở Vòng 1 đây? Chủ đề: ${wordObj.category}. Gợi ý là: ${wordObj.hint}`,
    ];
    ttsText = pickVariedScript('round1Open', round1Scripts);
  } else {
    ttsText = `Vòng ${gameState.round}. Chủ đề ${wordObj.category}. Gợi ý: ${wordObj.hint}`;
  }

  const roundPayload = {
    ...getClientGameState(),
    ttsText,
  };

  io.emit('roundStart', roundPayload);
  resetIdleTimer();

  timerInterval = setInterval(() => {
    if (gameState.roundState !== 'PLAYING') return;

    gameState.timeLeft--;
    idleSecondsCount++;

    if (idleSecondsCount >= IDLE_TIMEOUT_SECONDS) {
      triggerIdleReminder();
      idleSecondsCount = 0;
    }

    // Nếu từ đã mở hết hoặc chỉ còn <= 1 chữ cái ẩn mà chưa ai đoán đúng trong thời gian cấu hình (mặc định 2s) -> cảnh báo ẩn comment & cho phép bỏ qua
    if (!hiddenCommentWarningActive && roundCorrectWinners.length === 0) {
      const hiddenCount = getHiddenLettersCount();
      if (hiddenCount <= 1) {
        const delaySec = getHiddenCommentDelaySeconds();
        if (!nearRevealReachedAt) {
          nearRevealReachedAt = Date.now();
        } else if (Date.now() - nearRevealReachedAt >= delaySec * 1000) {
          hiddenCommentWarningActive = true;
          const warnTts = 'Có vẻ câu này đang bị TikTok ẩn bình luận rồi! Cả nhà thử gõ thêm dấu a còng vào đáp án, hoặc gõ bỏ qua để mình chuyển câu mới nhé!';
          console.log(`⚠️ [ẨN COMMENT] Đã qua ${delaySec}s từ khi còn <= 1 chữ cái ẩn mà chưa có đáp án đúng.`);
          io.emit('hiddenCommentWarning', {
            active: true,
            skipVotesCount: skipVotes.size,
            skipVoteRequired,
            ttsText: warnTts,
          });
        }
      } else {
        nearRevealReachedAt = null;
      }
    }

    io.emit('timerTick', {
      timeLeft: gameState.timeLeft,
      special1000PriorityLeft: getSpecial1000PriorityLeft(),
    });

    if (gameState.timeLeft <= 0) {
      handleTimeout();
    }
  }, 1000);
}

function handleTimeout() {
  gameState.roundState = 'TIMEOUT';
  if (timerInterval) clearInterval(timerInterval);

  if (currentStreakWinner) {
    console.log(`❄️ Chuỗi thắng của ${currentStreakWinner.nickname} (${currentStreakWinner.count} câu) đã bị đứt do hết giờ!`);
    currentStreakWinner = null;
    for (const u of leaderboard.values()) {
      u.streak = 0;
    }
    io.emit('streakUpdate', null);
  }

  console.log(`[Hết giờ] Đáp án là: "${gameState.currentWord?.word}"`);
  gameState.revealedMask = gameState.currentWord.word.split('').map(() => true);

  const ttsText = `Hết giờ! Đáp án chính xác là: ${gameState.currentWord?.word}.`;

  io.emit('roundTimeout', {
    word: gameState.currentWord.word,
    hint: gameState.currentWord.hint,
    ttsText,
  });

  if (nextRoundTimer) clearTimeout(nextRoundTimer);
  nextRoundTimer = setTimeout(() => {
    scheduleNextRound();
  }, 5000);
}

function handleViewerSkip() {
  if (gameState.roundState !== 'PLAYING' || !gameState.currentWord) return;
  gameState.roundState = 'TIMEOUT';
  if (timerInterval) clearInterval(timerInterval);

  console.log(`⏭️ [KHÁN GIẢ BỎ QUA] Đủ ${skipVotes.size}/${skipVoteRequired} phiếu! Đáp án là: "${gameState.currentWord?.word}"`);
  gameState.revealedMask = gameState.currentWord.word.split('').map(() => true);

  const ttsText = `Khán giả đã chọn bỏ qua câu này! Đáp án chính xác là: ${gameState.currentWord?.word}.`;

  io.emit('roundSkippedByVote', {
    word: gameState.currentWord.word,
    hint: gameState.currentWord.hint,
    votes: skipVotes.size,
    required: skipVoteRequired,
    ttsText,
  });

  if (nextRoundTimer) clearTimeout(nextRoundTimer);
  nextRoundTimer = setTimeout(() => {
    scheduleNextRound();
  }, 5000);
}

function triggerFingerHeartSpecial500(giftUser = {}, giftName = 'Finger Heart') {
  const fhCfg = specialGiftsConfig.fingerHeart || {};
  const basePoints = fhCfg.basePoints || 500;
  const mult = fhCfg.activatorMultiplier || 2;
  isSpecial500Round = true;
  pendingSpecial500Activator = {
    uniqueId: giftUser.uniqueId || '',
    nickname: giftUser.nickname || 'Khán Giả',
  };
  const cleanName = sanitizeTtsName(pendingSpecial500Activator.nickname) || pendingSpecial500Activator.nickname;
  const ttsText = `Ồ! ${cleanName} vừa tặng ${giftName}, kích hoạt Câu Đặc Biệt ${basePoints} điểm cho vòng kế tiếp! Nếu ${cleanName} tự trả lời đúng sẽ được nhân ${mult} điểm!`;
  console.info(`💖 [FINGER HEART] ${pendingSpecial500Activator.nickname} kích hoạt câu ${basePoints}đ (tự trả lời đúng x${mult})`);
  io.emit('specialGiftEffect', {
    type: 'fingerHeart',
    donor: pendingSpecial500Activator,
    giftName,
    basePoints,
    activatorMultiplier: mult,
    ttsText,
    timestamp: Date.now(),
  });
  return { triggered: true, type: 'fingerHeart', basePoints, activatorMultiplier: mult };
}

function triggerGGNextQuestion(giftUser = {}, giftName = 'GG') {
  if (gameState.roundState !== 'PLAYING' || !gameState.currentWord) {
    return { triggered: false, type: 'ggNextQuestion', reason: 'not_playing' };
  }
  const ggCfg = specialGiftsConfig.ggNextQuestion || {};
  const delayMs = ggCfg.nextRoundDelayMs || 2500;
  gameState.roundState = 'TIMEOUT';
  if (timerInterval) clearInterval(timerInterval);
  if (!ggCfg.preserveStreak && currentStreakWinner) {
    currentStreakWinner = null;
    for (const u of leaderboard.values()) u.streak = 0;
    io.emit('streakUpdate', null);
  }
  gameState.revealedMask = gameState.currentWord.word.split('').map(() => true);
  const cleanName = sanitizeTtsName(giftUser.nickname) || giftUser.nickname || 'Khán Giả';
  const ttsText = `${cleanName} vừa tặng ${giftName} để đổi sang câu tiếp theo! Đáp án câu vừa rồi là: ${gameState.currentWord.word}.`;
  console.info(`⏭️ [QUÀ GG] ${giftUser.nickname || 'Khán Giả'} tặng ${giftName} -> Đổi câu (Đáp án: "${gameState.currentWord.word}")`);
  io.emit('roundSkippedByGift', {
    donor: giftUser,
    giftName,
    word: gameState.currentWord.word,
    hint: gameState.currentWord.hint,
    ttsText,
  });
  if (nextRoundTimer) clearTimeout(nextRoundTimer);
  nextRoundTimer = setTimeout(() => {
    scheduleNextRound();
  }, delayMs);
  return { triggered: true, type: 'ggNextQuestion', word: gameState.currentWord.word };
}

function triggerPeachSteal(giftUser = {}, giftName = 'Peach') {
  const topList = getLeaderboardList();
  const top1 = topList[0];
  if (!top1 || top1.score <= 0) {
    return { triggered: false, type: 'peachSteal', reason: 'no_top1_score' };
  }
  const donorId = giftUser.uniqueId || ('donor_' + (giftUser.nickname || 'guest'));
  if (top1.uniqueId === donorId) {
    console.info(`🍑 [HÁI ĐÀO] ${giftUser.nickname} đang đứng Top 1 nên không tự cướp điểm của mình.`);
    return { triggered: false, type: 'peachSteal', reason: 'self_top1' };
  }
  const stolenPoints = rollPeachStealPoints(top1.score, specialGiftsConfig);
  if (stolenPoints <= 0) {
    return { triggered: false, type: 'peachSteal', reason: 'zero_steal' };
  }

  const top1Entry = leaderboard.get(top1.uniqueId);
  top1Entry.score = Math.max(0, top1Entry.score - stolenPoints);
  leaderboard.set(top1.uniqueId, top1Entry);

  const donorEntry = leaderboard.get(donorId) || {
    uniqueId: donorId,
    nickname: giftUser.nickname || 'Khán Giả',
    avatar: giftUser.avatar || '',
    score: 0, wins: 0, streak: 0, maxStreak: 0, milestones: [],
  };
  const rawNew = donorEntry.score + stolenPoints;
  donorEntry.score = specialGiftsConfig.peachSteal?.respectMaxGiftScore
    ? Math.max(donorEntry.score, Math.min(MAX_GIFT_SCORE, rawNew))
    : rawNew;
  leaderboard.set(donorId, donorEntry);

  const updatedList = getLeaderboardList();
  io.emit('leaderboardUpdate', updatedList);
  io.emit('leaderboardReset', updatedList);

  const cleanDonor = sanitizeTtsName(donorEntry.nickname) || donorEntry.nickname;
  const cleanVictim = sanitizeTtsName(top1Entry.nickname) || top1Entry.nickname;
  const ttsText = `Ối giời ơi! ${cleanDonor} vừa Hái Đào, cướp nóng ${stolenPoints} điểm từ Top 1 ${cleanVictim}!`;
  console.info(`🍑 [HÁI ĐÀO] ${donorEntry.nickname} tặng ${giftName} -> Cướp ${stolenPoints}đ từ ${top1Entry.nickname} (${top1Entry.score}đ)`);
  io.emit('specialGiftEffect', {
    type: 'peachSteal',
    donor: { uniqueId: donorId, nickname: donorEntry.nickname },
    victim: { uniqueId: top1Entry.uniqueId, nickname: top1Entry.nickname },
    giftName,
    stolenPoints,
    donorScoreAfter: donorEntry.score,
    victimScoreAfter: top1Entry.score,
    ttsText,
    timestamp: Date.now(),
  });
  return { triggered: true, type: 'peachSteal', stolenPoints, victim: top1Entry.nickname, victimScoreAfter: top1Entry.score, donorScoreAfter: donorEntry.score };
}

function handleSpecialGiftAction(giftUser = {}, giftName = '', giftId = 0) {
  const matched = matchSpecialGift(giftName, giftId, specialGiftsConfig);
  if (matched === 'fingerHeart') return triggerFingerHeartSpecial500(giftUser, giftName);
  if (matched === 'ggNextQuestion') return triggerGGNextQuestion(giftUser, giftName);
  if (matched === 'peachSteal') return triggerPeachSteal(giftUser, giftName);
  return null;
}

function checkGuess(user, text) {
  if (!text) return;
  gameState.totalCommentsReceived++;
  resetIdleTimer();

  // Xử lý tương tác khán giả ở màn vinh danh người thắng chung cuộc (1: ném cà chua, 2: tặng hoa)
  if (isCelebratingMilestone && activeMilestone) {
    const raw = String(text || '').trim();
    let reactionType = null;
    if (raw === '1' || raw.startsWith('1 ') || raw === '11') {
      reactionType = 'tomato';
    } else if (raw === '2' || raw.startsWith('2 ') || raw === '22') {
      reactionType = 'flower';
    }

    if (reactionType) {
      const userKey = user.uniqueId || user.nickname || 'viewer';
      const now = Date.now();
      const lastAt = milestoneReactionState.userCooldowns.get(userKey) || 0;
      if (now - lastAt >= 1200) {
        milestoneReactionState.userCooldowns.set(userKey, now);
        if (reactionType === 'tomato') {
          milestoneReactionState.tomatoCount++;
        } else {
          milestoneReactionState.flowerCount++;
        }
        activeMilestone.tomatoCount = milestoneReactionState.tomatoCount;
        activeMilestone.flowerCount = milestoneReactionState.flowerCount;

        io.emit('milestoneReaction', {
          type: reactionType,
          user: {
            uniqueId: user.uniqueId || '',
            nickname: user.nickname || user.uniqueId || 'Khán giả',
          },
          targetNickname: activeMilestone.user?.nickname || '',
          tomatoCount: milestoneReactionState.tomatoCount,
          flowerCount: milestoneReactionState.flowerCount,
        });
      }
    }
    return;
  }

  // Xử lý khán giả bình luận Sẵn Sàng để bắt đầu game mới
  if (gameState.roundState === 'READY_LOBBY' && readyLobbyState.active) {
    handleReadyLobbyComment(user, text);
    return;
  }

  // Xử lý bình chọn chủ đề (1, 2, 3)
  if (gameState.roundState === 'TOPIC_VOTING' && topicVoteState.active) {
    const raw = String(text || '').trim();
    let chosenId = null;
    if (raw === '1' || raw.startsWith('1 ') || raw === '11' || raw.toLowerCase().includes('chon 1')) chosenId = 1;
    else if (raw === '2' || raw.startsWith('2 ') || raw === '22' || raw.toLowerCase().includes('chon 2')) chosenId = 2;
    else if (raw === '3' || raw.startsWith('3 ') || raw === '33' || raw.toLowerCase().includes('chon 3')) chosenId = 3;

    if (chosenId) {
      const userKey = user.uniqueId || user.nickname;
      if (!topicVoteState.votedUsers.has(userKey)) {
        topicVoteState.votedUsers.add(userKey);
        const opt = topicVoteState.options.find(o => o.id === chosenId);
        if (opt) {
          opt.votes++;
          const totalVotes = topicVoteState.options.reduce((sum, o) => sum + o.votes, 0);
          topicVoteState.options.forEach(o => {
            o.percent = totalVotes > 0 ? Math.round((o.votes / totalVotes) * 100) : 0;
          });
          io.emit('topicVoteUpdate', { options: topicVoteState.options, totalVotes, user: user.nickname, vote: chosenId });
          console.log(`🗳️ [VOTE] ${user.nickname} bình chọn chủ đề ${chosenId}: ${opt.name} (Tổng phiếu: ${opt.votes})`);
        }
      }
    }
    return;
  }

  if (gameState.roundState !== 'PLAYING' || !gameState.currentWord) return;

  // Vote bỏ qua chỉ có hiệu lực khi nghi ngờ comment bị ẩn (đã qua 20s từ lúc còn <= 1 chữ cái)
  if (hiddenCommentWarningActive) {
    const normSkip = stripVietnameseAccents(normalizeAnswer(text));
    const isSkipCmd = ['bo qua', 'skip', 'dau hang', 'chiu thua', 'qua cau'].includes(normSkip);
    if (isSkipCmd) {
      const voterKey = user.uniqueId || user.nickname;
      if (!skipVotes.has(voterKey)) {
        skipVotes.add(voterKey);
        console.log(`⏭️ [VOTE BỎ QUA] ${user.nickname} (@${user.uniqueId}) vote bỏ qua (${skipVotes.size}/${skipVoteRequired})`);
        io.emit('skipVoteUpdate', {
          count: skipVotes.size,
          required: skipVoteRequired,
          voter: user.nickname || user.uniqueId,
        });
        if (skipVotes.size >= skipVoteRequired) {
          handleViewerSkip();
        }
      }
      return;
    }
  }

  const target = gameState.currentWord.word;
  const normTarget = normalizeAnswer(target);
  const normGuess = normalizeAnswer(text);

  const rawTargetStrip = stripVietnameseAccents(normTarget);
  const rawGuessStrip = stripVietnameseAccents(normGuess);

  // 1. So khớp chính xác tuyệt đối (có dấu hoặc không dấu)
  const isExact = (normGuess === normTarget);
  const isUnaccentedExact = (rawGuessStrip === rawTargetStrip && rawGuessStrip.length >= 2);

  // 2. So khớp linh hoạt (khi khán giả gõ thêm chữ: "đáp án là hoa hồng", "hoa hồng nhé", "em đoán hoa hong")
  const isContainedAccented = normTarget.length >= 3 && normGuess.includes(normTarget);
  const isContainedUnaccented = rawTargetStrip.length >= 3 && rawGuessStrip.includes(rawTargetStrip);

  const isCorrect = isExact || isUnaccentedExact || isContainedAccented || isContainedUnaccented;

  console.log(`[Bình luận] ${user.nickname} (@${user.uniqueId}): "${text}" => ${isCorrect ? '🎯 ĐÚNG!' : 'Chưa đúng'}`);

  // Kiểm tra đặc quyền VIP / Top 1–3 Đại Gia cho bình luận
  const donorEntry = donorLeaderboard.get(user.uniqueId);
  const donorTopListForChat = getDonorLeaderboardList().filter(d => d.diamonds > 0);
  const donorIdxForChat = donorTopListForChat.findIndex(d => d.uniqueId === user.uniqueId);
  const chatDonorRank = donorIdxForChat >= 0 && donorIdxForChat < 3 ? donorIdxForChat + 1 : 0;
  const chatDonorMultiplier = chatDonorRank === 1 ? 1.5 : (chatDonorRank === 2 ? 1.2 : (chatDonorRank === 3 ? 1.1 : 1.0));
  const isTop1Donor = chatDonorRank === 1;
  const isDonorVip = Boolean(donorEntry && donorEntry.diamonds > 0);
  const priorityLeft = getSpecial1000PriorityLeft();
  const blockedByPriority = Boolean(gameState.isSpecial1000 && priorityLeft > 0 && !isDonorVip);

  // Thêm vào danh sách bình luận gần đây (ẩn nội dung đáp án đúng trong lúc đang giữ bí mật 7s hoặc đang trong 10s ưu tiên)
  const guessItem = {
    uniqueId: user.uniqueId,
    nickname: user.nickname || user.uniqueId,
    avatar: user.avatar || '',
    comment: isCorrect
      ? (blockedByPriority ? `⏳ Đang trong ${priorityLeft}s ưu tiên Tấm Lòng Vàng!` : '🎯 ĐÃ ĐOÁN ĐÚNG! (Đang giữ bí mật...)')
      : text,
    isCorrect: blockedByPriority ? false : isCorrect,
    isTop1Donor,
    isDonorVip,
    donorRank: chatDonorRank,
    donorMultiplier: chatDonorMultiplier,
    donorDiamonds: donorEntry ? donorEntry.diamonds : 0,
    time: Date.now(),
  };
  recentGuesses.unshift(guessItem);
  if (recentGuesses.length > 20) recentGuesses.pop();
  io.emit('newGuess', guessItem);

  if (blockedByPriority) {
    if (isCorrect) {
      console.log(`⏳ [ƯU TIÊN 1000Đ] ${user.nickname} chưa tặng quà nên bị giữ lại (${priorityLeft}s ưu tiên Tấm Lòng Vàng)`);
    }
    return;
  }

  if (isCorrect) {
    // Mỗi người chỉ tính 1 lần ở thứ hạng đầu tiên họ đoán đúng trong vòng
    if (roundCorrectWinners.some(w => w.uniqueId === user.uniqueId)) {
      return;
    }

    const rank = roundCorrectWinners.length + 1;
    const fhBase = specialGiftsConfig.fingerHeart?.basePoints || 500;
    let basePoints = 50;
    if (rank === 1) {
      basePoints = gameState.isSpecial1000 ? 1000 : (gameState.isSpecial500 ? fhBase : 200);
    } else if (rank === 2) {
      basePoints = gameState.isSpecial1000 ? 200 : 100;
    } else {
      basePoints = gameState.isSpecial1000 ? 100 : 50;
    }
    // Phương án B/C: Người đã tặng quà đoán đúng trong Vòng Siêu Thưởng 1.000đ được bảo hiểm tối thiểu 500đ
    if (gameState.isSpecial1000 && isDonorVip) {
      basePoints = Math.max(basePoints, 500);
    }
    const isFingerHeartActivator = Boolean(
      gameState.isSpecial500 &&
      gameState.special500ActivatorId &&
      user.uniqueId === gameState.special500ActivatorId
    );
    if (isFingerHeartActivator) {
      const fhMult = specialGiftsConfig.fingerHeart?.activatorMultiplier || 2;
      basePoints = Math.round(basePoints * fhMult);
      console.info(`💖 [FINGER HEART x${fhMult}] ${user.nickname} tự kích hoạt & trả lời đúng -> ${basePoints}đ!`);
    }

    // Chuỗi thắng liên tiếp (giữ nguyên hệ số nhân cho Top 1)
    let streakCount = 1;
    let multiplier = 1.0;
    let streakBadge = '';
    let streakTitle = '';
    let flameLevel = 'none';

    if (rank === 1) {
      if (currentStreakWinner && currentStreakWinner.uniqueId === user.uniqueId) {
        streakCount = currentStreakWinner.count + 1;
      }
      if (streakCount >= 5) {
        multiplier = 2.0;
        streakBadge = '⚡';
        streakTitle = 'BẤT BẠI';
        flameLevel = 'godlike';
      } else if (streakCount >= 3) {
        multiplier = 1.5;
        streakBadge = '🔥🔥';
        streakTitle = 'BỐC CHÁY';
        flameLevel = 'blazing';
      } else if (streakCount === 2) {
        multiplier = 1.2;
        streakBadge = '🔥';
        streakTitle = 'CHUỖI NÓNG';
        flameLevel = 'hot';
      }
    }

    // Hệ số nhân Top Quà (Top 1: x1.5, Top 2: x1.2, Top 3: x1.1)
    const donorTopList = getDonorLeaderboardList().filter(d => d.diamonds > 0);
    const donorIndex = donorTopList.findIndex(d => d.uniqueId === user.uniqueId);
    let donorRank = 0;
    let donorMultiplier = 1.0;
    if (donorIndex === 0) {
      donorRank = 1;
      donorMultiplier = 1.5;
    } else if (donorIndex === 1) {
      donorRank = 2;
      donorMultiplier = 1.2;
    } else if (donorIndex === 2) {
      donorRank = 3;
      donorMultiplier = 1.1;
    }

    const effectiveMultiplier = Number((multiplier * donorMultiplier).toFixed(2));
    const totalPoints = Math.round(basePoints * effectiveMultiplier);
    const bonusPoints = totalPoints - basePoints;

    const winnerEntry = {
      uniqueId: user.uniqueId,
      nickname: user.nickname || user.uniqueId,
      avatar: user.avatar || '',
      rank,
      basePoints,
      multiplier: effectiveMultiplier,
      donorRank,
      donorMultiplier,
      bonusPoints,
      points: totalPoints,
      totalPoints,
      streakCount,
      streakBadge,
      streakTitle,
      flameLevel,
      time: Date.now(),
    };
    roundCorrectWinners.push(winnerEntry);

    console.log(`🎯 [TOP ${rank}] ${winnerEntry.nickname} đoán đúng (+${totalPoints}đ${donorRank ? `, Top ${donorRank} Quà x${donorMultiplier}` : ''}, chờ chốt sau ${answerWindowActive ? answerWindowLeft : ANSWER_WINDOW_SECONDS}s)`);

    if (rank === 1) {
      answerWindowActive = true;
      answerWindowLeft = ANSWER_WINDOW_SECONDS;

      // Gia hạn giờ nếu thời gian còn lại < 10s
      if (gameState.timeLeft < ANSWER_WINDOW_SECONDS) {
        gameState.timeLeft = ANSWER_WINDOW_SECONDS;
        io.emit('timerTick', { timeLeft: gameState.timeLeft });
      }

      const remainGoalPoints = Math.max(1, giftGoalConfig.step - giftGoalState.currentDiamonds);

      const recentWrongGuess = recentGuesses.find(
        g => !g.isCorrect && g.uniqueId !== winnerEntry.uniqueId
      );
      const playerA = sanitizeTtsName(recentWrongGuess?.nickname);

      const lbList = getLeaderboardList();
      const nonTopLbPlayer = lbList.find(
        (p, idx) => idx >= 3 && p.uniqueId !== winnerEntry.uniqueId
      );
      const fallbackParticipant = !nonTopLbPlayer
        ? recentGuesses.find(
            g => g.uniqueId !== winnerEntry.uniqueId && g.uniqueId !== recentWrongGuess?.uniqueId
          )
        : null;
      const playerB = sanitizeTtsName(nonTopLbPlayer?.nickname || fallbackParticipant?.nickname);

      const joinedCandidates = [];
      for (const v of recentJoinedViewers) {
        if (!v || v.uniqueId === winnerEntry.uniqueId) continue;
        const cleanName = sanitizeTtsName(v.nickname);
        if (!cleanName) continue;
        if (!joinedCandidates.some(c => c.uniqueId === v.uniqueId)) {
          joinedCandidates.push({ uniqueId: v.uniqueId, name: cleanName });
        }
        if (joinedCandidates.length >= 2) break;
      }
      const playerC1 = joinedCandidates[0]?.name || '';
      const playerC2 = joinedCandidates[1]?.name || '';

      const cleanWinnerName = sanitizeTtsName(winnerEntry.nickname) || winnerEntry.nickname;
      const challengerRaw = playerA || playerB || playerC1 || 'Cả nhà';
      const cleanChallenger = sanitizeTtsName(challengerRaw) || challengerRaw;

      const fallbackAnswerWindowScripts = [
        'Chính xác rồi! Đã có cao thủ mở bát vòng này, cả nhà mau chốt đáp án cùng nhé!',
        'Tuyệt vời! Có người tìm ra từ khóa rồi kìa, ai sẽ là những người tiếp theo ghi điểm đây?',
        'Xuất sắc! Đáp án đầu tiên đã lộ diện, nhanh tay bình luận để cùng rinh điểm nào mọi người ơi!',
        'Hay quá! Đã có người giải được rồi, các bạn khác mau gõ câu trả lời để không bỏ lỡ điểm nhé!',
        `Chỉ còn ${remainGoalPoints} điểm nữa thôi là rương tương tác 1.000 điểm dành cho người trả lời nhanh nhất sẽ chính thức mở khóa, cả nhà tăng tốc nhé!`,
      ];

      const awTemplates = (thankScripts.answer_window && thankScripts.answer_window.length > 0)
        ? thankScripts.answer_window
        : fallbackAnswerWindowScripts;

      const answerWindowScripts = awTemplates.map(tpl => formatThankScript(tpl, {
        winner: cleanWinnerName,
        remainGoal: remainGoalPoints,
      }));

      // Kịch bản 2: Bạn A trả lời gần đúng
      if (playerA) {
        answerWindowScripts.push(
          `Ôi suýt chút nữa thôi, bạn ${playerA} trả lời gần đúng rồi đó! Chỉnh lại một chút xíu nữa là ăn điểm ngay!`,
          `Bạn ${playerA} đã đoán rất sát đáp án rồi! Thử suy nghĩ kỹ thêm một nhịp nữa để chốt chuẩn từ khóa nhé!`
        );
      }

      // Kịch bản 3: Bạn B trả lời đúng nhưng chưa lọt Top
      if (playerB) {
        answerWindowScripts.push(
          `Bạn ${playerB} trả lời rất chính xác rồi, nhưng tiếc quá vẫn chưa lọt Top! Cố lên nhé, câu sau nhanh tay hơn chút nữa là lên bảng ngay!`,
          `Quá chuẩn luôn bạn ${playerB} ơi! Tuy chưa kịp chen chân vào Top nhưng bạn đã bắt nhịp rất tốt rồi, giữ phong độ cho vòng tiếp theo nha!`
        );
      }

      // Kịch bản 4: Chào 2 bạn mới tham gia kênh cùng lúc (nếu mới có 1 bạn thì chào 1 bạn)
      if (playerC1 && playerC2) {
        answerWindowScripts.push(
          `Chào mừng bạn ${playerC1} và bạn ${playerC2} vừa ghé thăm phòng live! Nhanh tay xem gợi ý và bình luận đáp án để cùng đua top với cả nhà nhé!`,
          `Xin chào hai bạn ${playerC1} và ${playerC2} mới tham gia kênh nha! Đừng ngại ngần, hãy bình luận đáp án ngay để rinh điểm Vua Tiếng Việt cùng mọi người nào!`
        );
      } else if (playerC1) {
        answerWindowScripts.push(
          `Chào mừng bạn ${playerC1} vừa ghé thăm phòng live! Nhanh tay xem gợi ý và bình luận đáp án để cùng đua top với cả nhà nhé!`,
          `Xin chào bạn ${playerC1} mới tham gia kênh nha! Đừng ngại ngần, hãy bình luận đáp án ngay để rinh điểm Vua Tiếng Việt cùng mọi người nào!`
        );
      }

      let randomTts = '';
      gameState._usedHackTeaseThisRound = false;
      if (winnerEntry.streakCount >= 3 && thankScripts.streak_hack_tease && thankScripts.streak_hack_tease.length > 0 && Math.random() < 0.55) {
        const teaseTpl = pickVariedScript('streakHackTease', thankScripts.streak_hack_tease);
        randomTts = formatThankScript(teaseTpl, {
          winner: cleanWinnerName,
          challenger: cleanChallenger,
          streak: winnerEntry.streakCount,
        });
        gameState._usedHackTeaseThisRound = true;
      } else {
        randomTts = pickVariedScript('answerWindowStart', answerWindowScripts);
      }

      io.emit('answerWindowStart', {
        secondsLeft: answerWindowLeft,
        firstWinner: {
          nickname: winnerEntry.nickname,
          avatar: winnerEntry.avatar,
          points: winnerEntry.totalPoints,
        },
        winnersCount: roundCorrectWinners.length,
        ttsText: randomTts,
      });

      if (answerWindowTimer) clearInterval(answerWindowTimer);
      answerWindowTimer = setInterval(() => {
        if (gameState.roundState !== 'PLAYING') {
          clearInterval(answerWindowTimer);
          answerWindowTimer = null;
          return;
        }
        answerWindowLeft--;
        if (answerWindowLeft <= 0) {
          clearInterval(answerWindowTimer);
          answerWindowTimer = null;
          finalizeRoundWinners();
        } else {
          io.emit('answerWindowTick', {
            secondsLeft: answerWindowLeft,
            winnersCount: roundCorrectWinners.length,
          });
        }
      }, 1000);
    } else {
      io.emit('answerWindowUpdate', {
        secondsLeft: answerWindowLeft,
        winnersCount: roundCorrectWinners.length,
        latestWinner: {
          rank: winnerEntry.rank,
          nickname: winnerEntry.nickname,
          points: winnerEntry.totalPoints,
        },
      });
    }
  }
}

function finalizeRoundWinners() {
  if (gameState.roundState !== 'PLAYING' || !gameState.currentWord || roundCorrectWinners.length === 0) return;

  answerWindowActive = false;
  answerWindowLeft = 0;
  gameState.roundState = 'WON';
  if (timerInterval) clearInterval(timerInterval);

  const target = gameState.currentWord.word;
  gameState.revealedMask = target.split('').map(() => true);

  const top1 = roundCorrectWinners[0];

  // Reset streak của những người chơi khác ngoài Top 1
  for (const [k, u] of leaderboard.entries()) {
    if (k !== top1.uniqueId) {
      u.streak = 0;
    }
  }

  const prevTop1Raw = getLeaderboardList()[0] || null;
  const prevTop1Snapshot = prevTop1Raw
    ? { uniqueId: prevTop1Raw.uniqueId, nickname: prevTop1Raw.nickname, score: prevTop1Raw.score }
    : null;

  let milestoneCandidate = null;

  for (const w of roundCorrectWinners) {
    const existing = leaderboard.get(w.uniqueId) || {
      uniqueId: w.uniqueId,
      nickname: w.nickname || w.uniqueId,
      avatar: w.avatar || '',
      score: 0,
      wins: 0,
      streak: 0,
      maxStreak: 0,
      milestones: [],
    };
    if (!existing.milestones) existing.milestones = [];
    existing.score += w.totalPoints;
    existing.wins += 1;
    if (w.rank === 1) {
      existing.streak = w.streakCount;
      existing.maxStreak = Math.max(existing.maxStreak || 0, w.streakCount);
    }
    if (w.nickname && w.nickname !== existing.nickname) existing.nickname = w.nickname;
    if (w.avatar && !existing.avatar) existing.avatar = w.avatar;
    leaderboard.set(w.uniqueId, existing);

    w.nickname = existing.nickname;
    w.avatar = existing.avatar;
    w.totalScore = existing.score;

    if (!milestoneCandidate && existing.score >= MILESTONE_SCORE && !existing.milestones.includes(MILESTONE_SCORE)) {
      milestoneCandidate = existing;
    }
  }

  currentStreakWinner = {
    uniqueId: top1.uniqueId,
    nickname: top1.nickname,
    avatar: top1.avatar,
    count: top1.streakCount,
    multiplier: top1.multiplier,
    basePoints: top1.basePoints,
    bonusPoints: top1.bonusPoints,
    totalPoints: top1.totalPoints,
    streakBadge: top1.streakBadge,
    streakTitle: top1.streakTitle,
    flameLevel: top1.flameLevel,
  };

  gameState.lastWinner = {
    uniqueId: top1.uniqueId,
    nickname: top1.nickname,
    avatar: top1.avatar,
    points: top1.totalPoints,
    basePoints: top1.basePoints,
    bonusPoints: top1.bonusPoints,
    multiplier: top1.multiplier,
    donorRank: top1.donorRank || 0,
    donorMultiplier: top1.donorMultiplier || 1.0,
    streakCount: top1.streakCount,
    streakBadge: top1.streakBadge,
    streakTitle: top1.streakTitle,
    flameLevel: top1.flameLevel,
    isBossRound: false,
    word: target,
    winners: roundCorrectWinners,
  };

  console.log(`🏆 CHỐT VÒNG (${roundCorrectWinners.length} người đúng) | Top 1: ${top1.nickname} (+${top1.totalPoints}đ) | Đáp án: "${target}"`);

  const winnerName = top1.nickname;
  let ttsText = '';
  if (top1.basePoints >= 500) {
    ttsText = `Tuyệt đỉnh! ${winnerName} về nhất câu hỏi đặc biệt và nhận ${top1.totalPoints} điểm! Đáp án là: ${target}!`;
  } else if (top1.streakCount >= 3 && !gameState._usedHackTeaseThisRound && thankScripts.streak_hack_tease && thankScripts.streak_hack_tease.length > 0) {
    const cleanWinner = sanitizeTtsName(winnerName) || winnerName;
    const otherWinner = roundCorrectWinners.find(w => w.uniqueId !== top1.uniqueId)?.nickname || 'Cả nhà';
    const cleanChallenger = sanitizeTtsName(otherWinner) || otherWinner;
    const teaseLine = formatThankScript(pickVariedScript('streakHackTease', thankScripts.streak_hack_tease), {
      winner: cleanWinner,
      challenger: cleanChallenger,
      streak: top1.streakCount,
    });
    ttsText = `${teaseLine} ${winnerName} về nhất chuỗi ${top1.streakCount} câu liên tiếp, nhận ${top1.totalPoints} điểm! Đáp án là: ${target}!`;
  } else if (top1.streakCount >= 5) {
    ttsText = `Thần tốc bất bại! ${winnerName} về nhất với chuỗi ${top1.streakCount} câu thắng liên tiếp, nhận ${top1.totalPoints} điểm! Đáp án là: ${target}!`;
  } else if (top1.streakCount >= 3) {
    ttsText = `Quá bốc lửa! ${winnerName} về nhất chuỗi ${top1.streakCount} câu liên tiếp, nhận ${top1.totalPoints} điểm! Đáp án là: ${target}!`;
  } else if (top1.streakCount === 2) {
    ttsText = `Tuyệt vời! ${winnerName} về nhất mở chuỗi 2 câu thắng liên tiếp, nhận ${top1.totalPoints} điểm! Đáp án là: ${target}!`;
  } else {
    const cleanWinner = sanitizeTtsName(winnerName) || winnerName;
    const winTpl = (thankScripts.round_win && thankScripts.round_win.length > 0)
      ? pickVariedScript('roundWin', thankScripts.round_win)
      : `Chúc mừng {winner} về nhất nhận {points} điểm! Đáp án chính xác là: {answer}!`;
    ttsText = formatThankScript(winTpl, {
      winner: cleanWinner,
      name: cleanWinner,
      points: top1.totalPoints,
      answer: target,
      word: target,
    });
  }
  gameState._usedHackTeaseThisRound = false;
  if (roundCorrectWinners.length > 1) {
    ttsText += ` Có tất cả ${roundCorrectWinners.length} bạn trả lời đúng vòng này!`;
  }

  if (!milestoneCandidate) {
    const scoreCommentary = buildScoreRaceCommentary({ prevTop1: prevTop1Snapshot, isIdle: false });
    if (scoreCommentary && (scoreCommentary.highDrama || (gameState.round - lastScoreCommentaryRound >= 2))) {
      ttsText += ` ${scoreCommentary.text}`;
      lastScoreCommentaryRound = gameState.round;
    }
  }

  io.emit('roundWon', {
    winner: gameState.lastWinner,
    winners: roundCorrectWinners,
    word: target,
    leaderboard: getLeaderboardList(),
    ttsText,
    streak: currentStreakWinner,
    isBossRound: false,
  });
  io.emit('streakUpdate', currentStreakWinner);

  if (milestoneCandidate) {
    milestoneCandidate.milestones.push(MILESTONE_SCORE);
    console.log(`🎉 [MỐC ĐẶC BIỆT] ${milestoneCandidate.nickname} ĐẠT ${milestoneCandidate.score} ĐIỂM -> BẮT ĐẦU VINH DANH ${MILESTONE_DURATION} GIÂY!`);
    if (nextRoundTimer) clearTimeout(nextRoundTimer);
    nextRoundTimer = setTimeout(() => {
      triggerMilestoneCelebration(milestoneCandidate, MILESTONE_SCORE, MILESTONE_DURATION);
    }, 3500);
  } else {
    if (nextRoundTimer) clearTimeout(nextRoundTimer);
    nextRoundTimer = setTimeout(() => {
      scheduleNextRound();
    }, 5000);
  }
}

// Cấu hình tính năng Tặng quà mở chữ cái gợi ý (Interactive Gift Hint)
const giftHintConfig = {
  enabled: true,             // Bật/tắt mở chữ bằng quà
  minDiamonds: 1,            // Tối thiểu 1 xu (ví dụ: Hoa Hồng 🌹)
  keepLastLettersSecret: 1,  // Luôn giữ bí mật ít nhất 1 chữ cái cuối cùng
};
let lastGiftHintEvent = null;

function getHiddenLettersCount() {
  if (!gameState.currentWord || !gameState.revealedMask) return 0;
  const rawChars = gameState.currentWord.word.split('');
  let count = 0;
  rawChars.forEach((ch, idx) => {
    if (ch !== ' ' && !gameState.revealedMask[idx]) {
      count++;
    }
  });
  return count;
}

function revealOneHint(donor = null, giftName = '', force = false, skipTts = false) {
  if (gameState.roundState !== 'PLAYING' || !gameState.currentWord) return null;

  const rawChars = gameState.currentWord.word.split('');
  const unrevealedIndices = [];

  rawChars.forEach((ch, idx) => {
    if (ch !== ' ' && !gameState.revealedMask[idx]) {
      unrevealedIndices.push(idx);
    }
  });

  if (unrevealedIndices.length === 0) return null;

  // Nếu không phải do Streamer/MC ép mở (force === true)
  // và số chữ ẩn còn lại <= số chữ phải giữ bí mật:
  if (!force && unrevealedIndices.length <= giftHintConfig.keepLastLettersSecret) {
    const notifyPayload = {
      message: `Đã mở tối đa gợi ý! Chỉ còn ${unrevealedIndices.length} chữ cái bí mật, hãy nhanh tay đoán từ khóa!`,
      donor: donor ? (donor.nickname || donor.user || donor.uniqueId) : null,
      giftName: giftName || 'Quà Tặng',
      remainingHidden: unrevealedIndices.length,
      limitReached: true,
      ttsText: skipTts ? '' : 'Đã mở tối đa gợi ý! Chỉ còn đúng một chữ cái bí mật cuối cùng, ai sẽ là Vua Tiếng Việt?'
    };
    console.log(`⚠️ [GIFT HINT] Đã chạm giới hạn giữ chữ bí mật (${unrevealedIndices.length} chữ còn lại)`);
    io.emit('giftHintLimitReached', notifyPayload);
    return notifyPayload;
  }

  // Chọn ngẫu nhiên một vị trí chưa mở
  const pickIdx = unrevealedIndices[Math.floor(Math.random() * unrevealedIndices.length)];
  gameState.revealedMask[pickIdx] = true;

  const remainingHidden = unrevealedIndices.length - 1;
  const canRevealMore = remainingHidden > giftHintConfig.keepLastLettersSecret;

  const donorInfo = donor ? {
    uniqueId: donor.uniqueId || 'donor_' + Date.now(),
    nickname: donor.nickname || donor.user || 'Khán Giả',
    avatar: donor.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
    giftName: giftName || 'Hoa Hồng',
    diamonds: donor.diamonds || 1,
  } : null;

  let ttsText = '';
  if (!skipTts && donorInfo && donorInfo.nickname !== 'Streamer') {
    if (donorInfo.nickname.includes('Rương') || giftName.includes('Rương') || giftName.includes('Thả Tim')) {
      const likeTpl = pickVariedScript('likeHint', thankScripts.like_hint)
        || `Cảm ơn mọi người đã cùng nhau thả tim để mở chữ cái {letter}!`;
      ttsText = formatThankScript(likeTpl, { letter: rawChars[pickIdx] });
    } else {
      const cleanName = sanitizeTtsName(donorInfo.nickname) || donorInfo.nickname;
      const tpl = pickVariedScript('giftHintSingle', thankScripts.gift_hint_single)
        || `Thật sự biết ơn tấm lòng và sự nhiệt tình của {name} dành cho mình! Chữ cái {letter} đã sáng lên rồi cả nhà ơi!`;
      ttsText = formatThankScript(tpl, { name: cleanName, letter: rawChars[pickIdx] });
    }
  }

  const payload = {
    index: pickIdx,
    letter: rawChars[pickIdx],
    revealedMask: gameState.revealedMask,
    donor: donorInfo,
    isGiftTriggered: !!donorInfo && donorInfo.nickname !== 'Streamer' && !giftName?.includes('Follow') && !giftName?.includes('Rương'),
    giftName: giftName || (donorInfo ? donorInfo.giftName : ''),
    remainingHidden,
    canRevealMore,
    ttsText,
    timestamp: Date.now(),
  };

  if (payload.isGiftTriggered) {
    lastGiftHintEvent = payload;
  }

  console.log(`💡 [MỞ CHỮ GỢI Ý] Vị trí ${pickIdx}: "${rawChars[pickIdx]}" bởi ${donorInfo?.nickname || 'MC'} (Còn ${remainingHidden} chữ ẩn)`);
  io.emit('hintRevealed', payload);
  return payload;
}

function revealGiftHints(donor = null, giftName = '', diamonds = 1, force = false) {
  if (gameState.roundState !== 'PLAYING' || !gameState.currentWord) return null;

  const totalCoins = Math.max(1, Number(diamonds) || 1);
  const rawChars = gameState.currentWord.word.split('');
  const donorInfo = donor ? {
    uniqueId: donor.uniqueId || 'donor_' + Date.now(),
    nickname: donor.nickname || donor.user || 'Khán Giả',
    avatar: donor.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
    giftName: giftName || 'Hoa Hồng',
    diamonds: totalCoins,
  } : null;

  const revealedItems = [];
  let reachedLimit = false;

  for (let step = 0; step < totalCoins; step++) {
    const unrevealedIndices = [];
    rawChars.forEach((ch, idx) => {
      if (ch !== ' ' && !gameState.revealedMask[idx]) {
        unrevealedIndices.push(idx);
      }
    });

    if (unrevealedIndices.length === 0) {
      break;
    }

    if (!force && unrevealedIndices.length <= giftHintConfig.keepLastLettersSecret) {
      reachedLimit = true;
      break;
    }

    const pickIdx = unrevealedIndices[Math.floor(Math.random() * unrevealedIndices.length)];
    gameState.revealedMask[pickIdx] = true;
    revealedItems.push({
      index: pickIdx,
      letter: rawChars[pickIdx],
    });
  }

  const remainingHidden = getHiddenLettersCount();
  const canRevealMore = remainingHidden > giftHintConfig.keepLastLettersSecret;

  if (revealedItems.length === 0) {
    if (reachedLimit) {
      const notifyPayload = {
        message: `Đã mở tối đa gợi ý! Chỉ còn ${remainingHidden} chữ cái bí mật, hãy nhanh tay đoán từ khóa!`,
        donor: donorInfo ? donorInfo.nickname : null,
        giftName: giftName || 'Quà Tặng',
        remainingHidden,
        limitReached: true,
        ttsText: donorInfo ? `Cảm ơn ${donorInfo.nickname} đã tặng ${donorInfo.giftName}! Hiện đã mở tối đa gợi ý, còn đúng ${remainingHidden} chữ cái bí mật cuối cùng!` : 'Đã mở tối đa gợi ý!'
      };
      console.log(`⚠️ [GIFT HINT] Đã chạm giới hạn giữ chữ bí mật (${remainingHidden} chữ còn lại)`);
      io.emit('giftHintLimitReached', notifyPayload);
      return notifyPayload;
    }
    return null;
  }

  let ttsText = '';
  const lettersJoined = revealedItems.map(item => item.letter).join(', ');
  if (donorInfo && donorInfo.nickname !== 'Streamer') {
    const cleanName = sanitizeTtsName(donorInfo.nickname) || donorInfo.nickname;
    if (revealedItems.length === 1) {
      const tpl = pickVariedScript('giftHintSingle', thankScripts.gift_hint_single)
        || `Thật sự biết ơn tấm lòng và sự nhiệt tình của {name} dành cho mình! Chữ cái {letter} đã sáng lên rồi cả nhà ơi!`;
      ttsText = formatThankScript(tpl, { name: cleanName, letter: lettersJoined });
    } else {
      const tpl = pickVariedScript('giftHintMulti', thankScripts.gift_hint_multi)
        || `Thật sự biết ơn tấm lòng và sự nhiệt tình của {name} dành cho mình! Nhờ {name} mà {count} chữ cái {letters} đã được mở ra!`;
      ttsText = formatThankScript(tpl, {
        name: cleanName,
        count: revealedItems.length,
        letters: lettersJoined,
      });
    }
    if (reachedLimit) {
      ttsText += ` Đã mở tối đa gợi ý, chỉ còn chữ cái bí mật cuối cùng!`;
    }
  }

  revealedItems.forEach((item, idx) => {
    const isLast = (idx === revealedItems.length - 1);
    io.emit('hintRevealed', {
      index: item.index,
      letter: item.letter,
      revealedMask: gameState.revealedMask,
      donor: donorInfo,
      isGiftTriggered: true,
      skipPopup: !isLast,
      giftName: giftName || (donorInfo ? donorInfo.giftName : ''),
      revealedCount: revealedItems.length,
      lettersList: revealedItems.map(r => r.letter),
      lettersText: lettersJoined,
      remainingHidden,
      canRevealMore,
      ttsText: isLast ? ttsText : '',
      timestamp: Date.now(),
    });
  });

  const summaryPayload = {
    indices: revealedItems.map(r => r.index),
    letter: lettersJoined,
    lettersList: revealedItems.map(r => r.letter),
    revealedCount: revealedItems.length,
    revealedMask: gameState.revealedMask,
    donor: donorInfo,
    isGiftTriggered: true,
    giftName: giftName || (donorInfo ? donorInfo.giftName : ''),
    remainingHidden,
    canRevealMore,
    limitReached: reachedLimit,
    ttsText,
    timestamp: Date.now(),
  };

  lastGiftHintEvent = summaryPayload;
  console.log(`💡 [GIFT HINT] ${donorInfo?.nickname} tặng ${giftName} (${totalCoins} xu) mở ${revealedItems.length} chữ: [${lettersJoined}] (Còn ${remainingHidden} chữ ẩn)`);

  return summaryPayload;
}

function addTime(seconds, reason = '') {
  if (gameState.roundState !== 'PLAYING') return;
  gameState.timeLeft += seconds;
  io.emit('timeAdded', { seconds, timeLeft: gameState.timeLeft, reason });
}

function getClientGameState() {
  const hiddenCount = getHiddenLettersCount();
  return {
    round: gameState.round,
    category: gameState.currentWord?.category || '',
    hint: gameState.currentWord?.hint || '',
    wordLength: gameState.currentWord?.word.length || 0,
    targetPattern: gameState.currentWord?.word.split('').map((c, i) => {
      if (c === ' ') return ' ';
      return gameState.revealedMask[i] ? c : '_';
    }) || [],
    scrambledLetters: gameState.scrambledLetters,
    timeLeft: gameState.timeLeft,
    roundState: gameState.roundState,
    lastWinner: gameState.lastWinner,
    totalLikes: gameState.totalLikes,
    leaderboard: getLeaderboardList(),
    donorLeaderboard: getDonorLeaderboardList(),
    topDonor: getDonorLeaderboardList()[0] || null,
    recentGuesses: recentGuesses.slice(0, 8),
    tiktokConnected: gameState.tiktokConnected,
    tiktokConnecting: gameState.tiktokConnecting,
    tiktokStatusType: gameState.tiktokStatusType || 'init',
    tiktokStatusMsg: gameState.tiktokStatusMsg,
    connectedChannel: gameState.connectedChannel,
    totalCommentsReceived: gameState.totalCommentsReceived,
    ttsEnabled: gameState.ttsEnabled,
    ttsConfig: getPublicTtsStatus(),
    playedWordsCount: getCurrentPackPlayedCount(),
    totalWordsCount: wordsData.length,
    masterTotalWords: allWordsMaster.length,
    remainingInDeck: wordDeck.length,
    isCelebratingMilestone,
    activeMilestone: activeMilestone ? {
      ...activeMilestone,
      duration: Math.max(1, Math.round(activeMilestone.duration - (Date.now() - activeMilestone.startedAt) / 1000)),
    } : null,
    isCelebratingDonorHonor,
    activeDonorHonor: activeDonorHonor ? {
      ...activeDonorHonor,
      duration: Math.max(1, Math.round(activeDonorHonor.duration - (Date.now() - activeDonorHonor.startedAt) / 1000)),
    } : null,
    lastFollow: (lastFollowEvent && (Date.now() - lastFollowEvent.timestamp < 7000)) ? lastFollowEvent : null,
    lastGiftHint: (lastGiftHintEvent && (Date.now() - lastGiftHintEvent.timestamp < 6000)) ? lastGiftHintEvent : null,
    giftHintConfig: { ...giftHintConfig },
    sabotageConfig: { ...sabotageConfig },
    roseDiceConfig: { ...roseDiceConfig },
    specialGiftsConfig: JSON.parse(JSON.stringify(specialGiftsConfig)),
    remainingHiddenLetters: hiddenCount,
    canRevealMore: hiddenCount > giftHintConfig.keepLastLettersSecret,
    hiddenCommentWarning: hiddenCommentWarningActive,
    skipVotesCount: skipVotes.size,
    skipVoteRequired,
    currentStreak: currentStreakWinner,
    likeChest: getLikeChestClientState(),
    isCelebratingChest,
    activeChestCelebration: activeChestCelebration ? {
      ...activeChestCelebration,
      duration: Math.max(1, Math.round(activeChestCelebration.duration - (Date.now() - activeChestCelebration.startedAt) / 1000)),
    } : null,
    isBossRound: false,
    bossMultiplier: 1,
    roundTimeTotal: gameState.roundTimeTotal || ROUND_TIME_DEFAULT,
    isSpecial500: !!gameState.isSpecial500,
    special500ActivatorId: gameState.special500ActivatorId || null,
    special500ActivatorName: gameState.special500ActivatorName || null,
    isSpecial1000: !!gameState.isSpecial1000,
    special1000PriorityLeft: getSpecial1000PriorityLeft(),
    giftGoal: getGiftGoalClientState(),
    pointsReward: gameState.pointsReward || 100,
    answerWindow: {
      active: answerWindowActive,
      secondsLeft: answerWindowLeft,
      winnersCount: roundCorrectWinners.length,
    },
    isLiveEnded,
    liveEndMessage,
    winScoreTarget: MILESTONE_SCORE,
    maxGiftScore: MAX_GIFT_SCORE,
    pointsPerDiamond: POINTS_PER_DIAMOND,
    questionsInVoteCycle: questionsInVoteCycle,
    topicVoteInterval: TOPIC_VOTE_INTERVAL,
    topicVoteState: topicVoteState.active ? {
      options: topicVoteState.options,
      timeLeft: topicVoteState.timeLeft,
      duration: topicVoteState.duration,
    } : null,
    readyLobby: getReadyLobbyClientState(),
    currentPackId,
    currentPackName: AVAILABLE_PACKS.find(p => p.id === currentPackId)?.name || 'Gói Hiện Tại',
    availablePacks: AVAILABLE_PACKS.map(p => ({ id: p.id, name: p.name, totalWords: p.totalWords })),
    nextRoundIsBoss: false,
    pendingStreamerWord: pendingStreamerWord ? {
      id: pendingStreamerWord.id,
      word: pendingStreamerWord.word,
      category: pendingStreamerWord.category,
      hint: pendingStreamerWord.hint,
    } : null,
  };
}

// -------------------------------------------------------------
// TikTok Live Connector Chuẩn (Theo Kiến Trúc Chùa Linh Ứng 8K)
// -------------------------------------------------------------
function resolveTikTokUsername(input) {
  if (!input) return '';
  const clean = String(input).trim();
  if (clean.startsWith('@')) return clean.slice(1);
  return clean;
}

function extractGifterLevel(data, u) {
  const direct = Number(data?.gifterLevel || u?.gifterLevel || u?.payGrade?.level || u?.userHonor?.level || 0);
  if (direct > 0) return direct;

  const userBadges = Array.isArray(data?.userBadges) ? data.userBadges : (Array.isArray(u?.userBadges) ? u.userBadges : []);
  for (const b of userBadges) {
    if (Number(b?.badgeSceneType) === 8 && Number(b?.level) > 0) {
      return Number(b.level);
    }
  }

  const badgeList = Array.isArray(u?.badgeList) ? u.badgeList : (Array.isArray(data?.badgeList) ? data.badgeList : []);
  for (const group of badgeList) {
    const sceneType = Number(group?.badgeSceneType || group?.sceneType || 0);
    if (sceneType === 8) {
      const privLevel = Number(group?.privilegeLogExtra?.level || 0);
      if (privLevel > 0) return privLevel;
      if (Array.isArray(group?.badges)) {
        for (const b of group.badges) {
          const lv = Number(b?.level || 0);
          if (lv > 0) return lv;
        }
      }
    }
  }
  return 0;
}

function extractUserFromEvent(data) {
  const u = data?.user || data || {};
  const uniqueId = u.uniqueId || u.displayId || data?.uniqueId || '';
  const user = u.nickname || uniqueId || data?.nickname || 'Khán Giả';
  const avatar =
    u.profilePictureUrl ||
    u.avatarLarge?.urlList?.[0] ||
    u.avatarMedium?.urlList?.[0] ||
    u.avatarThumb?.urlList?.[0] ||
    u.avatarLarge?.urls?.[0] ||
    u.avatarMedium?.urls?.[0] ||
    u.avatarThumb?.urls?.[0] ||
    data?.userDetails?.profilePictureUrls?.[0] ||
    data?.profilePictureUrl ||
    (uniqueId ? `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(uniqueId)}` : '');
  const gifterLevel = extractGifterLevel(data, u);
  return { user, uniqueId, avatar, gifterLevel };
}

function scheduleReconnect(delay = 5000) {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    connectTikTokLive(gameState.connectedChannel);
  }, delay);
}

async function connectTikTokLive(usernameOrUrl) {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  const cleanUser = resolveTikTokUsername(usernameOrUrl || TIKTOK_USERNAME);
  if (!cleanUser) {
    gameState.tiktokStatusType = 'unconfigured';
    gameState.tiktokStatusMsg = 'Chưa thiết lập kênh TikTok';
    io.emit('tiktokStatus', { connected: false, connecting: false, statusType: 'unconfigured', channel: '', msg: gameState.tiktokStatusMsg });
    return;
  }

  gameState.connectedChannel = '@' + cleanUser;
  gameState.tiktokConnecting = true;
  gameState.tiktokStatusType = 'connecting';
  gameState.tiktokStatusMsg = `Đang kết nối tới @${cleanUser}...`;

  if (tiktokConn) {
    try {
      await tiktokConn.disconnect();
    } catch (_) {}
    tiktokConn = null;
  }

  io.emit('tiktokStatus', {
    connected: false,
    connecting: true,
    statusType: 'connecting',
    channel: gameState.connectedChannel,
    msg: gameState.tiktokStatusMsg,
  });

  console.log(`[TikTok Live] Đang kết nối tới phòng @${cleanUser}...`);

  const connectionOptions = {
    processInitialData: true,
    fetchRoomInfoOnConnect: false,
    enableExtendedGiftInfo: false,
  };

  if (TIKTOK_SESSION_ID) {
    connectionOptions.sessionId = TIKTOK_SESSION_ID;
  }

  tiktokConn = new TikTokLiveConnection(cleanUser, connectionOptions);

  tiktokConn.on(ControlEvent.CONNECTED, (roomState) => {
    gameState.tiktokConnected = true;
    gameState.tiktokConnecting = false;
    gameState.tiktokStatusType = 'connected';
    const roomId = roomState?.roomId || tiktokConn?.roomId || '';
    gameState.tiktokStatusMsg = `Đã kết nối Live @${cleanUser} (Room ID: ${roomId})`;
    console.log(`[TikTok Live] ✅ KẾT NỐI THÀNH CÔNG phòng @${cleanUser} (Room ID: ${roomId})! Đang lắng nghe bình luận.`);
    io.emit('tiktokStatus', {
      connected: true,
      connecting: false,
      statusType: 'connected',
      channel: gameState.connectedChannel,
      roomId,
      msg: gameState.tiktokStatusMsg,
    });
  });

  tiktokConn.on(ControlEvent.DISCONNECTED, () => {
    gameState.tiktokConnected = false;
    gameState.tiktokConnecting = false;
    gameState.tiktokStatusType = 'offline';
    gameState.tiktokStatusMsg = `Đã ngắt kết nối @${cleanUser}. Đang kết nối lại sau 5s...`;
    console.log(`[TikTok Live] Đã ngắt kết nối @${cleanUser}`);
    io.emit('tiktokStatus', {
      connected: false,
      connecting: false,
      statusType: 'offline',
      channel: gameState.connectedChannel,
      msg: gameState.tiktokStatusMsg,
    });
    scheduleReconnect(5000);
  });

  tiktokConn.on(ControlEvent.ERROR, (err) => {
    const errMsg = err?.message || String(err);
    console.warn(`[TikTok Live Warning]`, errMsg);
    if (!gameState.tiktokConnected) {
      gameState.tiktokStatusMsg = `Lỗi kết nối: ${errMsg}`;
    }
  });

  tiktokConn.on(WebcastEvent.CHAT, (data) => {
    const { user, uniqueId, avatar } = extractUserFromEvent(data);
    const commentText = data?.content || data?.comment || '';
    if (commentText) {
      checkGuess({ uniqueId, nickname: user, avatar }, commentText);
    }
  });

  tiktokConn.on(WebcastEvent.GIFT, (data) => {
    const { user, uniqueId, avatar } = extractUserFromEvent(data);
    const giftObj = data?.gift || data?.giftDetails || {};
    const giftId = Number(data?.giftId || giftObj?.id || 0);
    const giftName = giftObj?.name || data?.giftName || (giftId === 7934 ? 'Heart Me' : 'Hoa Hồng');
    const diamondCount = Math.max(1, Number(giftObj?.diamondCount || data?.diamondCount || 1));
    const repeatCount = Math.max(1, Number(data?.repeatCount || data?.comboCount || giftObj?.repeat_count || 1));

    // Nhận diện quà tặng dạng combo/streakable (chỉ theo giftType === 1 hoặc cờ combo; không ép mọi quà 1 xu như Heart Me thành combo)
    const giftType = Number(data?.giftDetails?.giftType ?? giftObj?.type ?? giftObj?.gift_type ?? data?.giftType ?? 0);
    const isHeartMe = isHeartMeGift(giftName, giftId);
    const isStreakable = !isHeartMe && (giftType === 1 || giftObj?.combo === true);
    const rawRepeatEnd = data?.repeatEnd ?? data?.repeat_end ?? giftObj?.repeat_end;
    const isRepeatEnd = rawRepeatEnd === true || rawRepeatEnd === 1 || rawRepeatEnd === '1';

    // Theo chuẩn tiktok-live-connector:
    // Nếu là quà combo đang trong tiến trình bấm (chưa kết thúc), bỏ qua để chờ event chốt repeatEnd.
    if (isStreakable && !isRepeatEnd) {
      return;
    }

    const totalDiamonds = diamondCount * repeatCount;
    const displayGiftName = repeatCount > 1 ? `${repeatCount}x ${giftName}` : giftName;

    console.log(`[Quà tặng] ${user} gửi ${displayGiftName} (${totalDiamonds} xu, giftId=${giftId}, giftType=${giftType}, repeatEnd=${isRepeatEnd})`);

    if (sabotageConfig.enabled && isSabotageCraneGift(giftName, diamondCount)) {
      const giftUser = { uniqueId, nickname: user, avatar };
      recordGiftDonation(giftUser, giftName, diamondCount, repeatCount, { skipLeaderboardScore: true, giftId });
      triggerSabotageResetLeaderboard(giftUser, giftName, totalDiamonds);
      return;
    }

    const giftUser = { uniqueId, nickname: user, avatar };
    const matchedSpecial = matchSpecialGift(giftName, giftId, specialGiftsConfig);
    recordGiftDonation(giftUser, giftName, diamondCount, repeatCount, {
      giftId,
      skipLeaderboardScore: matchedSpecial === 'peachSteal',
    });

    handleSpecialGiftAction(giftUser, giftName, giftId);

    if (giftHintConfig.enabled && totalDiamonds >= giftHintConfig.minDiamonds) {
      revealGiftHints({ uniqueId, nickname: user, avatar, diamonds: totalDiamonds }, giftName, totalDiamonds, false);
    }

    if (totalDiamonds >= 10) {
      addTime(30, `${user} tặng ${giftName} (+30s)`);
    }
  });

  tiktokConn.on(WebcastEvent.LIKE, (data) => {
    const count = Number(data?.count || data?.likeCount || 1);
    const user = extractUserFromEvent(data);
    onLikeReceived(count, user);
  });

  const handleFollowEvent = (data) => {
    const { user, uniqueId, avatar } = extractUserFromEvent(data);
    onUserFollow({ user, uniqueId, avatar });
  };

  const recentShareThanks = new Map();
  const handleShareEvent = (data) => {
    const { user, uniqueId } = extractUserFromEvent(data);
    const uid = uniqueId || user;
    if (!uid) return;
    const now = Date.now();
    const last = recentShareThanks.get(uid) || 0;
    if (now - last < 60000) return;
    recentShareThanks.set(uid, now);
    if (recentShareThanks.size > 500) {
      recentShareThanks.delete(recentShareThanks.keys().next().value);
    }
    const cleanName = sanitizeTtsName(user || uid) || user || uid;
    const shareTpl = pickVariedScript('shareThank', thankScripts.share_thank)
      || `Cảm ơn bạn {name} đã chia sẻ phiên live giúp phòng mình thêm đông vui nhé!`;
    const ttsText = formatThankScript(shareTpl, { name: cleanName });
    console.log(`🔗 [CHIA SẺ LIVE] ${user || uid} -> "${ttsText}"`);
    io.emit('ttsCustom', { ttsText });
  };

  if (WebcastEvent.SHARE) {
    tiktokConn.on(WebcastEvent.SHARE, handleShareEvent);
  }

  tiktokConn.on(WebcastEvent.FOLLOW, handleFollowEvent);
  tiktokConn.on(WebcastEvent.SOCIAL, (data) => {
    const action = String(data?.action || '');
    const disp = String(data?.common?.displayText?.displayType || data?.displayType || '').toLowerCase();
    if (action === '1' || disp.includes('follow')) {
      handleFollowEvent(data);
    } else if (action === '3' || disp.includes('share')) {
      handleShareEvent(data);
    }
  });

  tiktokConn.on(WebcastEvent.MEMBER, (data) => {
    const { user, uniqueId, gifterLevel } = extractUserFromEvent(data);
    if (user || uniqueId) {
      const uid = uniqueId || user;
      const displayName = user || uniqueId;
      const now = Date.now();
      recentJoinedViewers = recentJoinedViewers.filter(v => v.uniqueId !== uid);
      recentJoinedViewers.unshift({
        uniqueId: uid,
        nickname: displayName,
        gifterLevel: gifterLevel || 0,
        time: now,
      });
      if (recentJoinedViewers.length > 10) recentJoinedViewers.pop();

      if (gifterLevel >= HIGH_LEVEL_VIEWER_MIN) {
        const lastGreet = recentHighLevelGreets.get(uid) || 0;
        if (now - lastGreet >= HIGH_LEVEL_GREET_COOLDOWN_MS) {
          recentHighLevelGreets.set(uid, now);
          if (recentHighLevelGreets.size > 500) {
            const firstKey = recentHighLevelGreets.keys().next().value;
            recentHighLevelGreets.delete(firstKey);
          }
          const ttsName = sanitizeTtsName(displayName) || displayName;
          const fallbackHighLevelScripts = [
            `Ôi tôi vừa thấy cao thủ cấp {level} bạn {name} quay lại thì phải! Chào mừng đại cao thủ ghé chơi Vua Tiếng Việt nhé!`,
            `Á à, phát hiện người chơi hệ kim cương cấp {level} bạn {name} vừa bước vào phòng live! Cả nhà cẩn thận kẻo mất top nha!`,
            `Nhiệt liệt chào đón VIP cấp {level} bạn {name} đã trở lại phòng live! Nhanh tay gõ đáp án để thể hiện đẳng cấp đi nào!`,
            `Phòng live hôm nay vinh dự quá, vừa thấy cao thủ cấp {level} bạn {name} ghé thăm! Thử sức ngay một câu với cả nhà nhé!`,
          ];
          const hlPool = (thankScripts.high_level_greet && thankScripts.high_level_greet.length > 0)
            ? thankScripts.high_level_greet
            : fallbackHighLevelScripts;
          const ttsText = formatThankScript(pickVariedScript('highLevelViewerGreet', hlPool), {
            name: ttsName,
            level: gifterLevel,
          });
          console.log(`💎 [CHÀO CẤP CAO] ${displayName} (Cấp ${gifterLevel}) vừa vào live -> MC chào ngay!`);
          io.emit('highLevelViewerGreet', {
            uniqueId: uid,
            nickname: displayName,
            gifterLevel,
            ttsText,
          });
        }
      }
    }
  });

  try {
    const roomState = await tiktokConn.connect();
    gameState.tiktokConnected = true;
    gameState.tiktokConnecting = false;
    gameState.tiktokStatusType = 'connected';
    const roomId = roomState?.roomId || tiktokConn?.roomId || '';
    gameState.tiktokStatusMsg = `Đã kết nối Live @${cleanUser} (Room ID: ${roomId})`;
    io.emit('tiktokStatus', {
      connected: true,
      connecting: false,
      statusType: 'connected',
      channel: gameState.connectedChannel,
      roomId,
      msg: gameState.tiktokStatusMsg,
    });
  } catch (err) {
    gameState.tiktokConnected = false;
    gameState.tiktokConnecting = false;
    const errMsg = err?.message || String(err);

    let statusType = 'offline';
    if (/sign|403|SignatureError/i.test(errMsg)) {
      statusType = 'auth_error';
      gameState.tiktokStatusMsg = `Kênh @${cleanUser} đang phát Live nhưng gặp lỗi bảo mật (403). Đang thử lại sau 5s...`;
    } else if (/timeout|ECONNRESET|ETIMEDOUT|socket/i.test(errMsg)) {
      statusType = 'network_error';
      gameState.tiktokStatusMsg = `Lỗi mạng kết nối @${cleanUser}. Đang thử lại sau 5s...`;
    } else {
      gameState.tiktokStatusMsg = `Kênh @${cleanUser} chưa lên sóng Live (${errMsg}). Tự động dò tìm sau 5s...`;
    }

    gameState.tiktokStatusType = statusType;
    console.warn(`[TikTok Live] ⚠️ @${cleanUser}: ${errMsg}. Tự động thử lại sau 5s...`);
    io.emit('tiktokStatus', {
      connected: false,
      connecting: false,
      statusType,
      channel: gameState.connectedChannel,
      error: errMsg,
      msg: gameState.tiktokStatusMsg,
    });
    scheduleReconnect(5000);
  }
}

// -------------------------------------------------------------
// Admin & Control Endpoints
// -------------------------------------------------------------
app.get('/api/state', (req, res) => {
  res.json({
    ok: true,
    state: getClientGameState(),
    actualWord: gameState.currentWord?.word,
  });
});

app.get('/api/words/categories', (req, res) => {
  const scope = (req.query.scope || req.query.packId || 'all').trim();
  let source = allWordsMaster;
  if (scope === 'current') {
    source = wordsData;
  } else if (scope !== 'all') {
    source = allWordsMaster.filter(w => w.packId === scope);
  }
  const cats = Array.from(new Set(source.map(w => w.category).filter(Boolean))).sort();
  res.json({ ok: true, categories: cats, totalCategories: cats.length, totalWords: source.length });
});

app.get('/api/words/search', (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  const category = (req.query.category || '').trim();
  const packId = (req.query.packId || req.query.scope || 'all').trim();
  const limit = Math.min(Number(req.query.limit) || 40, 100);

  let source = allWordsMaster;
  if (packId === 'current') {
    source = wordsData.map(w => ({
      ...w,
      packId: currentPackId,
      packName: AVAILABLE_PACKS.find(p => p.id === currentPackId)?.name || 'Gói Hiện Tại'
    }));
  } else if (packId !== 'all') {
    source = allWordsMaster.filter(w => w.packId === packId);
  }

  let filtered = source;
  if (category && category !== 'all') {
    filtered = filtered.filter(w => (w.category || '').toLowerCase() === category.toLowerCase());
  }
  if (q) {
    filtered = filtered.filter(w =>
      String(w.id) === q ||
      (w.word || '').toLowerCase().includes(q) ||
      (w.hint || '').toLowerCase().includes(q)
    );
  }
  res.json({
    ok: true,
    total: filtered.length,
    masterTotal: allWordsMaster.length,
    currentPackId,
    words: filtered.slice(0, limit).map(w => ({
      id: w.id,
      word: w.word,
      category: w.category,
      hint: w.hint,
      packId: w.packId || currentPackId,
      packName: w.packName || AVAILABLE_PACKS.find(p => p.id === (w.packId || currentPackId))?.name || 'Gói Hiện Tại'
    }))
  });
});

app.post('/admin/api', (req, res) => {
  const { action, text, user, seconds, channel } = req.body || {};

  if (action === 'setNextWord' || action === 'playWordNow') {
    let targetWord = null;
    if (req.body.wordId !== undefined && req.body.wordId !== null && req.body.wordId !== '') {
      targetWord = findWordById(req.body.wordId, req.body.packId);
    } else if (req.body.word) {
      const cleanWord = String(req.body.word).trim().toUpperCase();
      if (!cleanWord) {
        return res.status(400).json({ ok: false, message: 'Từ khóa không được để trống!' });
      }
      targetWord = {
        id: req.body.id || ('C' + Date.now().toString().slice(-6)),
        word: cleanWord,
        category: String(req.body.category || 'Tự Chọn').trim(),
        hint: String(req.body.hint || 'Câu đố do Streamer tạo').trim(),
        packId: 'custom',
        packName: '✍️ Tự Streamer Nhập',
      };
    }

    if (!targetWord || !targetWord.word) {
      return res.status(400).json({ ok: false, message: 'Không tìm thấy câu hỏi hợp lệ!' });
    }

    if (req.body.isBoss !== undefined) {
      targetWord.isBoss = Boolean(req.body.isBoss);
    }

    pendingStreamerWord = targetWord;
    if (targetWord.isBoss) {
      nextRoundIsBoss = true;
    }

    if (action === 'playWordNow') {
      if (timerInterval) clearInterval(timerInterval);
      if (nextRoundTimer) {
        clearTimeout(nextRoundTimer);
        nextRoundTimer = null;
      }
      isCelebratingMilestone = false;
      activeMilestone = null;
      isCelebratingDonorHonor = false;
      activeDonorHonor = null;
      io.emit('milestoneEnd');
      io.emit('donorHonorEnd');
      io.emit('topicVotingEnd');
      startNewRound();
      io.emit('gameState', getClientGameState());
      return res.json({
        ok: true,
        word: targetWord,
        message: `Đã phát câu hỏi ngay lập tức: "${targetWord.word}" (${targetWord.category})!`
      });
    } else {
      io.emit('gameState', getClientGameState());
      return res.json({
        ok: true,
        word: targetWord,
        message: `Đã xếp câu hỏi "${targetWord.word}" (${targetWord.category}) vào vòng kế tiếp!`
      });
    }
  }

  if (action === 'playPendingWordNow') {
    if (!pendingStreamerWord) {
      return res.status(400).json({ ok: false, message: 'Hiện chưa có câu hỏi nào được đặt trước!' });
    }
    if (timerInterval) clearInterval(timerInterval);
    if (nextRoundTimer) {
      clearTimeout(nextRoundTimer);
      nextRoundTimer = null;
    }
    isCelebratingMilestone = false;
    activeMilestone = null;
    isCelebratingDonorHonor = false;
    activeDonorHonor = null;
    io.emit('milestoneEnd');
    io.emit('donorHonorEnd');
    io.emit('topicVotingEnd');
    const playedWord = { ...pendingStreamerWord };
    startNewRound();
    io.emit('gameState', getClientGameState());
    return res.json({ ok: true, word: playedWord, message: `Đã phát câu hỏi đặt trước ngay lập tức: "${playedWord.word}"!` });
  }

  if (action === 'clearPendingWord') {
    pendingStreamerWord = null;
    io.emit('gameState', getClientGameState());
    return res.json({ ok: true, message: 'Đã hủy câu hỏi chờ phát của Streamer.' });
  }

  if (action === 'triggerBossRound' || action === 'setNextBossRound' || action === 'startBossRoundNow') {
    return res.json({ ok: false, message: 'Tính năng Câu Đố Trùm đã được tắt theo yêu cầu.' });
  }

  if (action === 'skip' || action === 'skipMilestone') {
    if (isCelebratingMilestone) {
      endMilestoneAndResetLeaderboard();
      return res.json({ ok: true, message: 'Đã hoàn tất vinh danh, reset bảng top điểm và chuyển sang câu tiếp theo' });
    }
    if (nextRoundTimer) {
      clearTimeout(nextRoundTimer);
      nextRoundTimer = null;
    }
    io.emit('milestoneEnd');
    startNewRound();
    return res.json({ ok: true, message: 'Đã chuyển sang câu tiếp theo' });
  }

  if (action === 'skipReadyLobby') {
    readyLobbyState.active = false;
    readyLobbyState.isStarting = false;
    clearReadyLobbyTimers();
    io.emit('readyLobbyEnd');
    startNewRound();
    return res.json({ ok: true, message: 'Đã bỏ qua phòng chờ sẵn sàng và bắt đầu ngay Vòng 1!' });
  }

  if (action === 'simulateReadyLobby') {
    if (isCelebratingMilestone) {
      endMilestoneAndResetLeaderboard();
    } else {
      startReadyLobby();
    }
    return res.json({ ok: true, message: `Đã mở Bảng Luật & Phòng Chờ (${readyLobbyState.requiredCount} người sẵn sàng)!` });
  }

  if (action === 'simulateReadyUser') {
    if (!readyLobbyState.active) {
      startReadyLobby({ skipIntroTts: true });
    }
    const demoNames = ['Minh Anh', 'Tuấn Kiệt', 'Bé Na', 'Hoàng Nam', 'Thảo Vy', 'Anh Ba', 'Hải Đăng', 'Ngọc Hân'];
    const customName = String(req.body.nickname || '').trim();
    const idx = readyLobbyState.readyUsers.length % demoNames.length;
    const nickname = customName || demoNames[idx];
    const uniqueId = `demo_ready_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    handleReadyLobbyComment({ uniqueId, nickname, avatar: '' }, 'Sẵn sàng');
    return res.json({
      ok: true,
      message: `${nickname} đã sẵn sàng (${readyLobbyState.readyUsers.length}/${readyLobbyState.requiredCount})`,
      readyLobby: getReadyLobbyClientState(),
    });
  }

  if (action === 'updateReadyConfig') {
    const newReq = Math.max(1, Math.min(20, Number(req.body.requiredCount) || 5));
    readyLobbyState.requiredCount = newReq;
    io.emit('readyLobbyUpdate', getReadyLobbyClientState());
    if (readyLobbyState.active && !readyLobbyState.isStarting && readyLobbyState.readyUsers.length >= readyLobbyState.requiredCount) {
      completeReadyLobby();
    }
    return res.json({
      ok: true,
      message: `Đã cập nhật số người cần sẵn sàng: ${readyLobbyState.requiredCount} người`,
      readyLobby: getReadyLobbyClientState(),
    });
  }

  if (action === 'simulateMilestone') {
    const demoUser = {
      uniqueId: req.body.uniqueId || 'top1_champion',
      nickname: req.body.nickname || 'Đại Kiện Tướng Tuấn',
      avatar: req.body.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
      score: Number(req.body.score) || MILESTONE_SCORE,
      wins: Number(req.body.wins) || 20,
    };
    // Nếu bảng điểm chưa có đủ dữ liệu, tự động tạo Top 5 mẫu sinh động để kiểm thử
    if (leaderboard.size < 2) {
      leaderboard.set(demoUser.uniqueId, { ...demoUser, score: demoUser.score });
      leaderboard.set('top2_demo', { uniqueId: 'top2_demo', nickname: 'Anh Ba Miền Tây', avatar: '', score: 1800, wins: 18 });
      leaderboard.set('top3_demo', { uniqueId: 'top3_demo', nickname: 'Bé Na Chăm Học', avatar: '', score: 1500, wins: 15 });
      leaderboard.set('top4_demo', { uniqueId: 'top4_demo', nickname: 'Chiến Thần Đố Chữ', avatar: '', score: 1200, wins: 12 });
      leaderboard.set('top5_demo', { uniqueId: 'top5_demo', nickname: 'Minh Tuấn Vlog', avatar: '', score: 900, wins: 9 });
      io.emit('leaderboardReset', getLeaderboardList());
    }
    if (donorLeaderboard.size < 2) {
      donorLeaderboard.set('donor_demo1', { uniqueId: 'donor_demo1', nickname: 'Đại Gia Trâm Anh 💎', avatar: '', diamonds: 888, giftsCount: 5, lastGiftName: 'Sư Tử VIP' });
      donorLeaderboard.set('donor_demo2', { uniqueId: 'donor_demo2', nickname: 'Anh Hai Sài Gòn 🚀', avatar: '', diamonds: 350, giftsCount: 3, lastGiftName: 'Tên Lửa' });
      donorLeaderboard.set('donor_demo3', { uniqueId: 'donor_demo3', nickname: 'Bé Bống Dễ Thương 💖', avatar: '', diamonds: 150, giftsCount: 8, lastGiftName: 'Nước Hoa' });
      donorLeaderboard.set('donor_demo4', { uniqueId: 'donor_demo4', nickname: 'Hoàng Tử Gió 🌹', avatar: '', diamonds: 80, giftsCount: 12, lastGiftName: 'Hoa Hồng' });
      donorLeaderboard.set('donor_demo5', { uniqueId: 'donor_demo5', nickname: 'Mạnh Thường Quân 🎁', avatar: '', diamonds: 50, giftsCount: 4, lastGiftName: 'Bánh Quy' });
      io.emit('donorUpdate', { donorLeaderboard: getDonorLeaderboardList(), topDonor: getDonorLeaderboardList()[0] });
    }
    const dur = Number(req.body.duration) || MILESTONE_DURATION;
    triggerMilestoneCelebration(demoUser, demoUser.score, dur);
    return res.json({ ok: true, message: `Đã kích hoạt thử nghiệm Vinh Danh ${demoUser.score}đ cho ${demoUser.nickname} (${dur}s)` });
  }

  if (action === 'setUserScore') {
    const targetId = req.body.uniqueId || 'viewer_test';
    const targetNick = req.body.nickname || targetId;
    const targetScore = Number(req.body.score) || 1900;
    const existing = leaderboard.get(targetId) || {
      uniqueId: targetId,
      nickname: targetNick,
      avatar: req.body.avatar || '',
      score: 0,
      wins: 0,
      milestones: [],
    };
    existing.score = targetScore;
    existing.nickname = targetNick;
    existing.wins = Number(req.body.wins) || Math.floor(targetScore / 100);
    existing.milestones = [];
    leaderboard.set(targetId, existing);
    io.emit('leaderboardReset', getLeaderboardList());
    return res.json({ ok: true, message: `Đã đặt điểm cho ${targetNick} thành ${targetScore}đ (${existing.wins} trận thắng)` });
  }

  if (action === 'reveal') {
    const revealed = revealOneHint({ nickname: 'Streamer' }, 'Gợi ý MC', true);
    return res.json({ ok: true, revealed });
  }

  if (action === 'addTime') {
    const s = Number(seconds) || 30;
    addTime(s, 'MC cộng thêm thời gian');
    return res.json({ ok: true, timeLeft: gameState.timeLeft });
  }

  if (action === 'simulateChat') {
    const testUser = {
      uniqueId: user || 'viewer_test',
      nickname: user || 'Khán Giả Test',
      avatar: 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
    };
    checkGuess(testUser, text || '');
    return res.json({ ok: true, message: `Đã gửi comment: "${text}"` });
  }

  if (action === 'simulateGift') {
    const diamonds = Number(req.body.diamonds) || 1;
    const repeatCount = Number(req.body.repeatCount) || 1;
    const giftName = req.body.giftName || (diamonds >= 100 ? 'Tên Lửa' : (diamonds === 99 ? 'Hạc Giấy' : (diamonds >= 10 ? 'Nước Hoa' : 'Hoa Hồng')));
    const totalDiamonds = diamonds * repeatCount;
    const donorNick = user || req.body.nickname || 'Đại Gia Hảo Tâm';
    const donorUid = req.body.uniqueId || ('donor_' + donorNick.toLowerCase().replace(/[\s\W]+/g, '_'));
    const giftUser = {
      uniqueId: donorUid,
      nickname: donorNick,
      avatar: req.body.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(donorUid)}`,
      diamonds: totalDiamonds,
    };

    if (sabotageConfig.enabled && isSabotageCraneGift(giftName, diamonds)) {
      recordGiftDonation(giftUser, giftName, diamonds, repeatCount, { skipLeaderboardScore: true });
      const sabotageResult = triggerSabotageResetLeaderboard(giftUser, giftName, totalDiamonds);
      return res.json({
        ok: true,
        sabotageResult,
        message: `🦢 PHÁ HOẠI! ${giftUser.nickname} thả ${giftName} (${totalDiamonds} xu) -> Đã reset Bảng Xếp Hạng điểm (giữ nguyên Bảng Tấm Lòng Vàng)!`
      });
    }

    const giftIdNum = Number(req.body.giftId) || 0;
    const matchedSpecial = matchSpecialGift(giftName, giftIdNum, specialGiftsConfig);
    recordGiftDonation(giftUser, giftName, diamonds, repeatCount, {
      giftId: giftIdNum,
      skipLeaderboardScore: matchedSpecial === 'peachSteal',
    });
    const specialResult = handleSpecialGiftAction(giftUser, giftName, giftIdNum);
    let hintResult = null;
    if (giftHintConfig.enabled && totalDiamonds >= giftHintConfig.minDiamonds) {
      hintResult = revealGiftHints(giftUser, giftName, totalDiamonds, false);
    }
    if (totalDiamonds >= 10) {
      addTime(30, `${giftUser.nickname} tặng ${giftName} (+30s)`);
    }
    return res.json({
      ok: true,
      specialResult,
      hintResult,
      message: `Đã kích hoạt quà tặng: ${giftUser.nickname} gửi ${giftName} (${totalDiamonds} xu${specialResult?.type ? ` - ${specialResult.type}` : ''}${hintResult?.revealedCount ? ` - Mở ${hintResult.revealedCount} chữ` : ''})`
    });
  }

  if (action === 'simulateSabotage') {
    const diamonds = Number(req.body.diamonds) || 99;
    const giftName = req.body.giftName || 'Hạc Giấy';
    const saboteurNick = req.body.nickname || user || 'Kẻ Phá Hoại 🦢';
    const saboteurUid = req.body.uniqueId || ('sabotage_' + saboteurNick.toLowerCase().replace(/[\s\W]+/g, '_'));
    const saboteurUser = {
      uniqueId: saboteurUid,
      nickname: saboteurNick,
      avatar: req.body.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(saboteurUid)}`,
      diamonds,
    };

    recordGiftDonation(saboteurUser, giftName, diamonds, 1, { skipLeaderboardScore: true });
    const sabotageResult = triggerSabotageResetLeaderboard(saboteurUser, giftName, diamonds);
    return res.json({
      ok: true,
      sabotageResult,
      message: `🦢 Đã test Phá Hoại: ${saboteurUser.nickname} tặng ${giftName} (${diamonds} xu) -> Đã reset BXH điểm (${sabotageResult.affectedPlayers} người về 0), giữ nguyên Bảng Tấm Lòng Vàng!`
    });
  }

  if (action === 'updateSabotageConfig') {
    if (typeof req.body.enabled === 'boolean') sabotageConfig.enabled = req.body.enabled;
    io.emit('sabotageConfigUpdate', { ...sabotageConfig });
    return res.json({
      ok: true,
      sabotageConfig: { ...sabotageConfig },
      message: `Đã ${sabotageConfig.enabled ? 'BẬT' : 'TẮT'} tính năng Phá Hoại (Hạc Giấy 99 xu = Reset BXH điểm)`
    });
  }

  if (action === 'updateRoseDiceConfig') {
    if (typeof req.body.enabled === 'boolean') roseDiceConfig.enabled = req.body.enabled;
    console.info(`[RoseDice] Admin ${roseDiceConfig.enabled ? 'BẬT' : 'TẮT'} Xúc Xắc Hoa Hồng (${roseDiceConfig.minPoints}-${roseDiceConfig.maxPoints}đ)`);
    io.emit('roseDiceConfigUpdate', { ...roseDiceConfig });
    return res.json({
      ok: true,
      roseDiceConfig: { ...roseDiceConfig },
      message: `Đã ${roseDiceConfig.enabled ? 'BẬT' : 'TẮT'} Xúc Xắc Hoa Hồng (Random ${roseDiceConfig.minPoints}-${roseDiceConfig.maxPoints}đ)`
    });
  }

  if (action === 'simulateGiftHint') {
    const diamonds = Number(req.body.diamonds) || 1;
    const giftName = req.body.giftName || (diamonds >= 10 ? 'Nước Hoa' : 'Hoa Hồng');
    const donorNick = req.body.nickname || user || 'Bé Mai 🌸';
    const giftUser = {
      uniqueId: req.body.uniqueId || ('donor_' + donorNick.toLowerCase().replace(/[\s\W]+/g, '_')),
      nickname: donorNick,
      avatar: req.body.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
      diamonds,
    };

    recordGiftDonation(giftUser, giftName, diamonds, 1);
    const result = revealGiftHints(giftUser, giftName, diamonds, false);
    return res.json({
      ok: true,
      result,
      message: result?.limitReached && (!result.revealedCount || result.revealedCount === 0)
        ? `Đã tặng ${giftName}! ${result.message}`
        : `Đã kích hoạt quà tặng ${giftName} (${diamonds} xu) từ ${giftUser.nickname} mở ${result?.revealedCount || 0} chữ: "${result?.letter || ''}"`
    });
  }

  if (action === 'updateGiftHintConfig') {
    if (typeof req.body.enabled === 'boolean') giftHintConfig.enabled = req.body.enabled;
    if (Number(req.body.minDiamonds) >= 1) giftHintConfig.minDiamonds = Number(req.body.minDiamonds);
    if (Number(req.body.keepLastLettersSecret) >= 0) giftHintConfig.keepLastLettersSecret = Number(req.body.keepLastLettersSecret);

    io.emit('giftHintConfigUpdate', {
      giftHintConfig,
      remainingHiddenLetters: getHiddenLettersCount(),
      canRevealMore: getHiddenLettersCount() > giftHintConfig.keepLastLettersSecret,
    });
    return res.json({ ok: true, giftHintConfig, message: 'Đã cập nhật cấu hình Tặng quà mở chữ cái' });
  }

  if (action === 'simulateFollow') {
    const followUser = {
      uniqueId: req.body.uniqueId || user || 'follower_' + Math.floor(100 + Math.random() * 900),
      nickname: req.body.nickname || user || 'Khán Giả Mới',
      avatar: req.body.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
    };
    const resPayload = onUserFollow(followUser);
    return res.json({ ok: true, message: `Đã kích hoạt giả lập cảm ơn Follow cho ${followUser.nickname}`, payload: resPayload });
  }

  if (action === 'simulateDonorHonor' || action === 'triggerDonorHonor') {
    const donorNick = req.body.nickname || user || 'Mạnh Thường Quân Tuấn';
    const donorDiamonds = Number(req.body.diamonds) || 500;
    const dur = Number(req.body.duration) || DONOR_HONOR_DURATION;

    let target = donorLeaderboard.get(donorNick) || Array.from(donorLeaderboard.values())[0];
    if (!target) {
      target = {
        uniqueId: 'donor_vip_demo',
        nickname: donorNick,
        avatar: req.body.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
        diamonds: donorDiamonds,
        giftsCount: 5,
        lastGiftName: 'Tên Lửa VIP',
        lastGiftTime: Date.now()
      };
      donorLeaderboard.set(target.uniqueId, target);
      if (donorLeaderboard.size < 3) {
        donorLeaderboard.set('donor_top2', { uniqueId: 'donor_top2', nickname: 'Anh Ba Kim Cương', avatar: '', diamonds: 350, giftsCount: 3, lastGiftName: 'Du Thuyền' });
        donorLeaderboard.set('donor_top3', { uniqueId: 'donor_top3', nickname: 'Chị Tư Sài Gòn', avatar: '', diamonds: 200, giftsCount: 2, lastGiftName: 'Xe Thể Thao' });
      }
      io.emit('donorUpdate', {
        donorLeaderboard: getDonorLeaderboardList(),
        topDonor: target
      });
    }
    triggerDonorHonorCelebration(target, dur);
    return res.json({ ok: true, message: `Đã kích hoạt Siêu Vinh Danh Nhà Hảo Tâm cho ${target.nickname} (${dur}s)` });
  }

  if (action === 'skipDonorHonor') {
    endDonorHonor();
    return res.json({ ok: true, message: 'Đã hoàn tất / bỏ qua vinh danh nhà hảo tâm' });
  }

  if (action === 'simulateStreak') {
    const targetNick = req.body.nickname || user || 'Cao Thủ Bất Bại';
    const targetId = req.body.uniqueId || targetNick.toLowerCase().replace(/[\s\W]+/g, '_');
    const streakCount = Math.max(1, Number(req.body.count || req.body.streakCount) || 2);

    let basePoints = 100;
    let multiplier = 1.0;
    let streakBadge = '';
    let streakTitle = '';
    let flameLevel = 'none';

    if (streakCount >= 5) {
      multiplier = 2.0;
      streakBadge = '⚡';
      streakTitle = 'BẤT BẠI';
      flameLevel = 'godlike';
    } else if (streakCount >= 3) {
      multiplier = 1.5;
      streakBadge = '🔥🔥';
      streakTitle = 'BỐC CHÁY';
      flameLevel = 'blazing';
    } else if (streakCount === 2) {
      multiplier = 1.2;
      streakBadge = '🔥';
      streakTitle = 'CHUỖI NÓNG';
      flameLevel = 'hot';
    }

    const totalPoints = Math.round(basePoints * multiplier);
    const bonusPoints = totalPoints - basePoints;

    for (const [k, u] of leaderboard.entries()) {
      if (k !== targetId) u.streak = 0;
    }

    const existing = leaderboard.get(targetId) || {
      uniqueId: targetId,
      nickname: targetNick,
      avatar: req.body.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
      score: 0,
      wins: 0,
      streak: 0,
      maxStreak: 0,
      milestones: [],
    };
    existing.streak = streakCount;
    existing.maxStreak = Math.max(existing.maxStreak || 0, streakCount);
    leaderboard.set(targetId, existing);

    currentStreakWinner = {
      uniqueId: targetId,
      nickname: targetNick,
      avatar: existing.avatar,
      count: streakCount,
      multiplier,
      basePoints,
      bonusPoints,
      totalPoints,
      streakBadge,
      streakTitle,
      flameLevel,
    };

    io.emit('streakUpdate', currentStreakWinner);
    io.emit('leaderboardReset', getLeaderboardList());
    return res.json({ ok: true, streak: currentStreakWinner, message: `Đã thiết lập chuỗi thắng cho ${targetNick}: x${streakCount} (${streakTitle})` });
  }

  if (action === 'resetStreak') {
    currentStreakWinner = null;
    for (const u of leaderboard.values()) {
      u.streak = 0;
    }
    io.emit('streakUpdate', null);
    io.emit('leaderboardReset', getLeaderboardList());
    return res.json({ ok: true, message: 'Đã ngắt / reset chuỗi thắng liên tiếp về 0' });
  }

  if (action === 'simulateLike') {
    const count = Number(req.body.count || req.body.likes) || 10;
    const likeUser = {
      uniqueId: req.body.uniqueId || user || 'liker_' + Math.floor(100 + Math.random() * 900),
      nickname: req.body.nickname || user || 'Khán Giả Thả Tim',
      avatar: req.body.avatar || 'https://p16-sign-va.tiktokcdn.com/tos-maliva-avt-0068/default-avatar.jpeg',
    };
    onLikeReceived(count, likeUser);
    return res.json({
      ok: true,
      message: `Đã thả thêm +${count} tim từ ${likeUser.nickname}! (Tổng: ${likeChestState.currentLikes} tim)`,
      chestState: getLikeChestClientState(),
    });
  }

  if (action === 'triggerLikeChest') {
    const payload = triggerLikeChestOpen();
    return res.json({ ok: true, message: `Đã ép mở Rương Kho Báu #${payload.chestNumber}!`, payload });
  }

  if (action === 'updateChestConfig') {
    const newStep = Number(req.body.milestoneStep);
    if (newStep >= 10) {
      likeChestState.milestoneStep = newStep;
      likeChestConfig.milestoneStep = newStep;
      likeChestState.targetLikes = (likeChestState.chestsOpened + 1) * newStep;
    }
    io.emit('likeUpdate', {
      totalLikes: likeChestState.currentLikes,
      chestState: getLikeChestClientState(),
    });
    return res.json({ ok: true, message: `Đã cập nhật mốc mở rương: mỗi ${likeChestState.milestoneStep} tim`, chestState: getLikeChestClientState() });
  }

  if (action === 'resetLikeChest') {
    likeChestState.currentLikes = 0;
    likeChestState.chestLikes = 0;
    likeChestState.chestsOpened = 0;
    likeChestState.lastChestOpened = null;
    chestLikers.clear();
    gameState.totalLikes = 0;
    io.emit('likeUpdate', {
      totalLikes: 0,
      chestState: getLikeChestClientState(),
    });
    return res.json({ ok: true, message: 'Đã reset toàn bộ tiến độ Rương Kho Báu về 0 tim' });
  }

  if (action === 'resetLeaderboard') {
    leaderboard.clear();
    currentStreakWinner = null;
    io.emit('streakUpdate', null);
    io.emit('leaderboardReset', []);
    return res.json({ ok: true, message: 'Đã làm mới bảng xếp hạng điểm' });
  }

  if (action === 'resetDonorLeaderboard') {
    donorLeaderboard.clear();
    io.emit('donorReset', []);
    return res.json({ ok: true, message: 'Đã làm mới bảng vinh danh người tặng quà' });
  }

  if (action === 'endLive') {
    isLiveEnded = true;
    gameState.roundState = 'ENDED';
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (answerWindowTimer) {
      clearInterval(answerWindowTimer);
      answerWindowTimer = null;
    }
    if (nextRoundTimer) {
      clearTimeout(nextRoundTimer);
      nextRoundTimer = null;
    }
    answerWindowActive = false;
    answerWindowLeft = 0;
    idleSecondsCount = 0;

    const customMsg = (req.body.message || '').trim();
    liveEndMessage = customMsg || DEFAULT_END_LIVE_MESSAGE;

    console.log(`👋 [KẾT THÚC PHIÊN LIVE] Đã bật màn hình chào tạm biệt: "${liveEndMessage}"`);
    io.emit('liveEnded', {
      message: liveEndMessage,
      ttsText: liveEndMessage,
      leaderboard: getLeaderboardList(),
    });
    io.emit('gameState', getClientGameState());
    return res.json({ ok: true, isLiveEnded: true, message: 'Đã kích hoạt màn hình Chào tạm biệt & Kết thúc phiên Live!' });
  }

  if (action === 'resumeLive') {
    isLiveEnded = false;
    console.log(`▶️ [MỞ LẠI PHIÊN LIVE] Tiếp tục trò chơi!`);
    io.emit('liveResumed');
    startReadyLobby({ isSessionStart: true });
    io.emit('gameState', getClientGameState());
    return res.json({ ok: true, isLiveEnded: false, message: 'Đã tiếp tục phiên Live và bắt đầu vòng mới!' });
  }

  if (action === 'setWinScore') {
    const target = req.body.winScore ?? req.body.score ?? req.body.target;
    const result = setWinScoreTarget(target);
    if (!result.ok) {
      return res.status(400).json(result);
    }
    return res.json({
      ...result,
      message: `Đã cập nhật điểm Win thành ${result.winScoreTarget.toLocaleString('vi-VN')}đ (Trần quà: ${result.maxGiftScore.toLocaleString('vi-VN')}đ)!`
    });
  }

  if (action === 'setPointsPerDiamond') {
    const pts = req.body.pointsPerDiamond ?? req.body.points ?? req.body.value;
    const result = setPointsPerDiamond(pts);
    if (!result.ok) {
      return res.status(400).json(result);
    }
    return res.json({
      ...result,
      message: `Đã cập nhật: 1 xu quà = +${result.pointsPerDiamond.toLocaleString('vi-VN')} điểm!`
    });
  }

  if (action === 'setHeartMePoints') {
    const pts = req.body.heartMePoints ?? req.body.points ?? req.body.value;
    const result = setHeartMePoints(pts);
    if (!result.ok) {
      return res.status(400).json(result);
    }
    return res.json({
      ...result,
      message: `Đã cập nhật: Thả Tim đội (Heart Me) = +${result.heartMePoints.toLocaleString('vi-VN')} điểm!`
    });
  }

  if (action === 'setGiftGoal') {
    const newStep = Math.round(Number(req.body.step || req.body.goal));
    if (!Number.isFinite(newStep) || newStep < 1 || newStep > 100000) {
      return res.status(400).json({ ok: false, message: 'Mục tiêu xu phải từ 1 đến 100.000!' });
    }
    giftGoalConfig.step = newStep;
    const statePayload = getGiftGoalClientState();
    io.emit('giftGoalUpdate', statePayload);
    return res.json({ ok: true, giftGoal: statePayload, message: `Đã đặt mục tiêu Quà Phiên Live là ${newStep} xu!` });
  }

  if (action === 'resetGiftGoal') {
    giftGoalState.currentDiamonds = 0;
    giftGoalState.totalDiamonds = 0;
    giftGoalState.cyclesCompleted = 0;
    giftGoalState.pendingSuperRound = false;
    const statePayload = getGiftGoalClientState();
    io.emit('giftGoalUpdate', statePayload);
    return res.json({ ok: true, giftGoal: statePayload, message: 'Đã reset thanh Mục Tiêu Quà về 0 xu!' });
  }

  if (action === 'resetPlayedWords') {
    if (req.body.allPacks) {
      playedWordIds.clear();
    } else {
      clearPackPlayedWords(currentPackId);
    }
    savePlayedWords();
    buildDeck();
    return res.json({
      ok: true,
      message: `Đã làm mới kho câu hỏi gói hiện tại (${wordsData.length.toLocaleString('vi-VN')} câu sẵn sàng)`
    });
  }

  if (action === 'setChannel') {
    if (channel) {
      TIKTOK_USERNAME = channel.trim();
      if (req.body.sessionId !== undefined) {
        TIKTOK_SESSION_ID = String(req.body.sessionId).trim();
      }
      connectTikTokLive(TIKTOK_USERNAME);
      return res.json({ ok: true, channel: gameState.connectedChannel, message: `Đang kết nối sang kênh ${gameState.connectedChannel}` });
    }
  }

  if (action === 'speak' || action === 'tts') {
    const ttsText = String(text || '').trim();
    if (ttsText) {
      io.emit('ttsCustom', { ttsText });
      return res.json({ ok: true, message: `Đang phát giọng đọc: "${ttsText}"` });
    }
    return res.status(400).json({ ok: false, error: 'Văn bản đọc trống' });
  }

  if (action === 'simulateIdleReminder' || action === 'triggerIdleReminder') {
    const reminderText = triggerIdleReminder(true);
    return res.json({ ok: true, message: `Đã kích hoạt giọng đọc chống im lặng: "${reminderText}"`, text: reminderText });
  }

  if (action === 'toggleTts') {
    gameState.ttsEnabled = (req.body.ttsEnabled !== undefined) ? !!req.body.ttsEnabled : !gameState.ttsEnabled;
    io.emit('ttsConfig', { ttsEnabled: gameState.ttsEnabled, ttsConfig: getPublicTtsStatus() });
    return res.json({ ok: true, ttsEnabled: gameState.ttsEnabled, ttsConfig: getPublicTtsStatus(), message: `Giọng đọc đã ${gameState.ttsEnabled ? 'BẬT' : 'TẮT'}` });
  }

  if (action === 'setTtsConfig') {
    const allowedEngines = ['auto', 'vieneu', 'google', 'edge'];
    if (req.body.engine && allowedEngines.includes(String(req.body.engine).toLowerCase())) {
      ttsConfig.engine = String(req.body.engine).toLowerCase();
    }
    if (req.body.viVoice) ttsConfig.viVoice = String(req.body.viVoice).trim();
    if (req.body.vieneuVoice) ttsConfig.vieneuVoice = String(req.body.vieneuVoice).trim();
    if (req.body.rate !== undefined) {
      const r = Number(req.body.rate);
      if (Number.isFinite(r)) ttsConfig.rate = Math.round(Math.min(2.0, Math.max(0.8, r)) * 100) / 100;
    }
    refreshTtsHealth(true).then(() => {
      const status = getPublicTtsStatus();
      io.emit('ttsConfig', { ttsEnabled: gameState.ttsEnabled, ttsConfig: status });
      return res.json({
        ok: true,
        ttsConfig: status,
        message: `Đã cập nhật TTS: ${status.engine} (đang dùng: ${status.effectiveEngine})`,
      });
    });
    return;
  }

  if (action === 'selectPack') {
    const packId = req.body.packId;
    const ok = loadPack(packId);
    if (ok) {
      return res.json({
        ok: true,
        currentPackId,
        packName: AVAILABLE_PACKS.find(p => p.id === currentPackId)?.name,
        totalWords: wordsData.length,
        remainingInDeck: wordDeck.length,
        message: `Đã chuyển sang gói: ${AVAILABLE_PACKS.find(p => p.id === currentPackId)?.name}`,
      });
    }
    return res.status(400).json({ ok: false, message: 'Không thể nạp gói câu hỏi yêu cầu' });
  }

  if (action === 'getPacks') {
    return res.json({
      ok: true,
      currentPackId,
      availablePacks: AVAILABLE_PACKS.map(p => ({ id: p.id, name: p.name, totalWords: p.totalWords })),
      masterTotalWords: allWordsMaster.length,
      playedCount: getCurrentPackPlayedCount(),
      remainingInDeck: wordDeck.length,
    });
  }

  if (action === 'triggerTopicVote') {
    if (timerInterval) clearInterval(timerInterval);
    if (nextRoundTimer) {
      clearTimeout(nextRoundTimer);
      nextRoundTimer = null;
    }
    startTopicVoting();
    return res.json({ ok: true, message: 'Đã kích hoạt bình chọn chủ đề 12s cho khán giả (vòng đặc biệt 500 điểm)!' });
  }

  if (action === 'reloadThankScripts') {
    const scripts = loadThankScripts();
    return res.json({
      ok: true,
      scripts,
      message: `Đã nạp lại bộ kịch bản cảm ơn (${scripts.quick_thank.length} câu cảm ơn nhanh, ${scripts.gift_gratitude.length} câu tặng quà, ${scripts.follow_with_letters.length + scripts.follow_plain.length} câu follow)!`,
    });
  }

  if (action === 'thankTopDonor') {
    const customNameRaw = String(req.body.customName || req.body.viewerName || '').trim();
    const donorList = getDonorLeaderboardList();
    const top1 = donorList[0];

    let cleanName = '';
    let targetLabel = '';
    let tier = null;

    if (customNameRaw) {
      cleanName = sanitizeTtsName(customNameRaw) || customNameRaw;
      targetLabel = cleanName;
    } else {
      if (!top1) {
        return res.status(400).json({ ok: false, error: 'Chưa có người tặng quà trong Bảng Tấm Lòng Vàng! Bạn có thể gõ tên khán giả vào ô bên trên để cảm ơn ngay.' });
      }
      tier = top1.tier || getDonorTier(top1.diamonds || 0);
      cleanName = sanitizeTtsName(top1.nickname || top1.uniqueId) || (top1.nickname || top1.uniqueId || 'Nhà Hảo Tâm');
      targetLabel = `${tier.titlePrefix} ${cleanName}`;
    }

    const rawTemplates = thankScripts.quick_thank.length > 0
      ? thankScripts.quick_thank
      : [
          `Cảm ơn {name} vì đã luôn ở bên, lắng nghe và san sẻ cùng mình những lúc mệt mỏi nhất.`,
          `Thật sự biết ơn tấm lòng và sự nhiệt tình của {name} dành cho mình.`,
        ];
    const templates = rawTemplates.map(tpl => formatThankScript(tpl, {
      name: cleanName,
      titleName: targetLabel,
    }));

    const idxRaw = req.body.templateIndex;
    let ttsText = '';
    if (idxRaw !== undefined && idxRaw !== null && idxRaw !== 'random' && !Number.isNaN(Number(idxRaw))) {
      const idx = Math.max(0, Math.min(templates.length - 1, Number(idxRaw)));
      ttsText = templates[idx];
    } else {
      ttsText = pickVariedScript('thankTopDonor', templates);
    }

    io.emit('ttsCustom', { ttsText });
    console.log(`💖 [ADMIN CẢM ƠN NHANH] (${targetLabel}) ${ttsText}`);
    return res.json({
      ok: true,
      message: `Đã phát lời cảm ơn ${targetLabel}: "${ttsText}"`,
      text: ttsText,
      targetName: targetLabel,
      top1: top1 ? { nickname: top1.nickname, diamonds: top1.diamonds, tier } : null,
    });
  }

  return res.status(400).json({ ok: false, error: 'Unknown action' });
});

app.get('/api/admin/special-gifts-config', (req, res) => {
  res.json({ ok: true, config: specialGiftsConfig });
});

app.post('/api/admin/special-gifts-config', (req, res) => {
  specialGiftsConfig = saveSpecialGiftsConfig(req.body || {}, specialGiftsConfig);
  io.emit('specialGiftsConfigUpdate', specialGiftsConfig);
  console.info('⚙️ [Admin] Đã cập nhật cấu hình Quà Đặc Biệt & Nâng Cấp');
  res.json({
    ok: true,
    config: specialGiftsConfig,
    message: 'Đã lưu cấu hình Quà Đặc Biệt & Nâng Cấp!',
  });
});

app.get('/api/thank-scripts', (req, res) => {
  res.json({ ok: true, scripts: thankScripts });
});

// Socket.io Connection
io.on('connection', socket => {
  socket.emit('gameState', getClientGameState());

  socket.on('requestState', () => {
    socket.emit('gameState', getClientGameState());
  });
});

// Process Clean Up
function cleanupProcess() {
  if (tiktokConn) {
    try {
      tiktokConn.disconnect();
    } catch (e) {}
  }
  process.exit(0);
}
process.on('SIGINT', cleanupProcess);
process.on('SIGTERM', cleanupProcess);

// Start Server & Initial Round
server.listen(PORT, '0.0.0.0', () => {
  console.log(`====================================================`);
  console.log(`🎮 Game "Vua Tiếng Việt V2.0" - TikTok Live Interactive`);
  console.log(`📍 Web Display: http://localhost:${PORT}`);
  console.log(`⚙️ Streamer Admin: http://localhost:${PORT}/admin.html`);
  console.log(`📡 Kênh TikTok mục tiêu: ${gameState.connectedChannel}`);
  console.log(`====================================================`);

  startReadyLobby({ isSessionStart: true });
  connectTikTokLive(TIKTOK_USERNAME);
});
