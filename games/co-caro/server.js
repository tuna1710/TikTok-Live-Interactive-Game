require('dotenv').config();
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');
const caro = require('./caroEngine');

const PORT = Number(process.env.PORT || 3000);
const TIKTOK_USERNAME = process.env.TIKTOK_USERNAME || '';
const TIKTOK_SESSION_ID = process.env.TIKTOK_SESSION_ID || '';

const TTS_CACHE_DIR = path.join(__dirname, 'data', 'tts-cache');
if (!fs.existsSync(TTS_CACHE_DIR)) {
  fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ============================================================================
// TRẠNG THÁI TRÒ CHƠI CỜ CARO & KẾT NỐI TIKTOK
// ============================================================================
const gameState = {
  board: caro.createEmptyBoard(),
  playerX: null, // { uniqueId, nickname, avatar, streak, timeoutCount }
  playerO: null,
  turn: 'X',     // 'X' | 'O'
  queue: [],     // Array of queued users
  matchState: 'WAITING', // 'WAITING' | 'PLAYING' | 'ENDED'
  timeLeft: 30,
  totalLikes: 0,
  lastMove: null, // { row, col, label, symbol }
  winner: null,   // 'X' | 'O' | 'DRAW' | null
};

let timerInterval = null;

function emitGameState() {
  io.emit('gameState', gameState);
}

function speakMC(text, priority = false) {
  if (!text) return;
  io.emit('mcSpeak', { text, priority });
}

function assignPlayersFromQueue() {
  if (gameState.matchState !== 'WAITING') return;

  if (!gameState.playerX && gameState.queue.length > 0) {
    gameState.playerX = gameState.queue.shift();
  }
  if (!gameState.playerO && gameState.queue.length > 0) {
    gameState.playerO = gameState.queue.shift();
  }

  if (gameState.playerX && gameState.playerO && gameState.matchState === 'WAITING') {
    gameState.matchState = 'PLAYING';
    gameState.board = caro.createEmptyBoard();
    gameState.turn = 'X';
    gameState.timeLeft = 30;
    gameState.winner = null;
    gameState.lastMove = null;

    const msg = `Trận đấu bắt đầu! ${gameState.playerX.nickname} cầm quân X đi trước, đấu với ${gameState.playerO.nickname} quân O.`;
    console.log(`[CARO] 🎮 ${msg}`);
    speakMC(msg, true);
  }
  emitGameState();
}

// Timer countdown loop
setInterval(() => {
  if (gameState.matchState === 'PLAYING') {
    gameState.timeLeft--;
    io.emit('timerTick', { timeLeft: gameState.timeLeft, graceActive: false });

    if (gameState.timeLeft === 5) {
      const activePlayer = gameState.turn === 'X' ? gameState.playerX : gameState.playerO;
      if (activePlayer) {
        speakMC(`Chỉ còn 5 giây cho ${activePlayer.nickname}! Nhanh tay lên nào!`);
      }
    }

    if (gameState.timeLeft <= 0) {
      // Timeout: switch turn or penalize
      const activePlayer = gameState.turn === 'X' ? gameState.playerX : gameState.playerO;
      if (activePlayer) {
        activePlayer.timeoutCount = (activePlayer.timeoutCount || 0) + 1;
        speakMC(`${activePlayer.nickname} đã quá giờ! Chuyển lượt.`);
        if (activePlayer.timeoutCount >= 2) {
          // Kick player
          speakMC(`${activePlayer.nickname} bị loại do quá giờ nhiều lần.`);
          if (gameState.turn === 'X') {
            gameState.playerX = null;
          } else {
            gameState.playerO = null;
          }
          gameState.matchState = 'WAITING';
        }
      }
      gameState.turn = gameState.turn === 'X' ? 'O' : 'X';
      gameState.timeLeft = 30;
      emitGameState();
      assignPlayersFromQueue();
    }
  }
}, 1000);

// Periodic auto-reminder for viewers
setInterval(() => {
  if (gameState.matchState === 'WAITING' || gameState.queue.length > 0) {
    const queueLen = gameState.queue.length;
    if (queueLen > 0) {
      speakMC(`Đang có ${queueLen} kỳ thủ trong hàng đợi cờ Caro. Cả nhà bình luận chữ chơi hoặc số 1 để xếp hàng nhé!`);
    } else {
      speakMC(`Mời cả nhà bình luận chữ chơi hoặc số 1 để tham gia đấu trường Cờ Caro 15 nhân 15 ngay nào!`);
    }
  }
}, 75000);

let tiktokConn = null;
let reconnectTimer = null;
let manualDisconnect = false;

const tiktokState = {
  connectedChannel: TIKTOK_USERNAME ? `@${resolveTikTokUsername(TIKTOK_USERNAME)}` : '',
  tiktokConnected: false,
  tiktokConnecting: false,
  tiktokStatusType: 'unconfigured',
  tiktokStatusMsg: 'Chưa thiết lập kênh TikTok',
  roomId: '',
};

function resolveTikTokUsername(raw) {
  let str = String(raw || '').trim();
  if (!str) return '';
  const match = str.match(/tiktok\.com\/@([A-Za-z0-9_.-]+)/i);
  if (match && match[1]) {
    str = match[1];
  }
  return str.replace(/^@+/, '').split(/[/?#\s]/)[0].trim();
}

function extractGifterLevel(data, u) {
  const direct = Number(data?.gifterLevel || u?.gifterLevel || u?.payGrade?.level || u?.userHonor?.level || 0);
  if (direct > 0) return direct;

  const userBadges = Array.isArray(data?.userBadges)
    ? data.userBadges
    : Array.isArray(u?.userBadges)
      ? u.userBadges
      : [];
  for (const b of userBadges) {
    if (Number(b?.badgeSceneType) === 8 && Number(b?.level) > 0) {
      return Number(b.level);
    }
  }

  const badgeList = Array.isArray(u?.badgeList)
    ? u.badgeList
    : Array.isArray(data?.badgeList)
      ? data.badgeList
      : [];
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
  const nickname = u.nickname || uniqueId || data?.nickname || 'Khán Giả';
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
  return {
    uniqueId: uniqueId || nickname,
    nickname,
    avatar,
    gifterLevel,
  };
}

function emitTikTokStatus() {
  io.emit('tiktokStatus', {
    connected: tiktokState.tiktokConnected,
    connecting: tiktokState.tiktokConnecting,
    statusType: tiktokState.tiktokStatusType,
    channel: tiktokState.connectedChannel,
    roomId: tiktokState.roomId,
    msg: tiktokState.tiktokStatusMsg,
  });
}

function scheduleReconnect(delay = 5000) {
  if (manualDisconnect) return;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    if (!manualDisconnect && tiktokState.connectedChannel) {
      connectTikTokLive(tiktokState.connectedChannel);
    }
  }, delay);
}

// ============================================================================
// XỬ LÝ SỰ KIỆN TIKTOK CHAT & GAME LOGIC
// ============================================================================
function onChatReceived(userInfo, commentText) {
  console.log(`💬 [CHAT] ${userInfo.nickname} (@${userInfo.uniqueId}): ${commentText}`);
  io.emit('tiktokEventLog', { type: 'chat', user: userInfo, text: commentText, time: Date.now() });

  // 1. Kiểm tra lệnh vào hàng đợi
  if (caro.isJoinQueueCommand(commentText)) {
    const uid = userInfo.uniqueId;
    const isPlaying = (gameState.playerX && gameState.playerX.uniqueId === uid) ||
                      (gameState.playerO && gameState.playerO.uniqueId === uid);
    const inQueue = gameState.queue.some(p => p.uniqueId === uid);

    if (!isPlaying && !inQueue) {
      gameState.queue.push({
        ...userInfo,
        streak: 0,
        timeoutCount: 0,
      });
      console.log(`[CARO] 👤 ${userInfo.nickname} đã vào hàng đợi.`);
      speakMC(`${userInfo.nickname} đã vào hàng đợi cờ Caro!`);
      assignPlayersFromQueue();
      emitGameState();
    }
    return;
  }

  // 2. Kiểm tra tọa độ nước đi (nếu đang PLAYING)
  if (gameState.matchState === 'PLAYING') {
    const activePlayer = gameState.turn === 'X' ? gameState.playerX : gameState.playerO;
    if (activePlayer && activePlayer.uniqueId === userInfo.uniqueId) {
      const coord = caro.parseCoordinate(commentText);
      if (coord) {
        const { row, col, label } = coord;
        if (gameState.board[row][col] === null) {
          // Thực hiện nước đi hợp lệ
          gameState.board[row][col] = gameState.turn;
          gameState.lastMove = { row, col, label, symbol: gameState.turn };
          gameState.timeLeft = 30;

          console.log(`[CARO] 🎯 ${activePlayer.nickname} (${gameState.turn}) đánh ô ${label}`);

          // Kiểm tra thắng thua & phân tích nước đi
          const winResult = caro.checkWin(gameState.board, row, col, gameState.turn);
          const moveContext = caro.analyzeMoveContext(gameState.board, row, col, gameState.turn);

          if (winResult.win) {
            gameState.matchState = 'ENDED';
            gameState.winner = gameState.turn;
            activePlayer.streak = (activePlayer.streak || 0) + 1;

            let winMsg = `Chúc mừng ${activePlayer.nickname} đã chiến thắng ván cờ với nước đi ${label}!`;
            if (activePlayer.streak > 1) {
              winMsg = `Chúc mừng ${activePlayer.nickname} đã giành chiến thắng và duy trì chuỗi ${activePlayer.streak} trận thắng liên tiếp!`;
            }
            console.log(`[CARO] 🏆 ${winMsg}`);
            speakMC(winMsg, true);

            emitGameState();

            // Tự động reset ván mới sau 6 giây
            setTimeout(() => {
              gameState.playerX = null;
              gameState.playerO = null;
              gameState.winner = null;
              gameState.matchState = 'WAITING';
              assignPlayersFromQueue();
              emitGameState();
            }, 6000);
          } else if (caro.isBoardFull(gameState.board)) {
            gameState.matchState = 'ENDED';
            gameState.winner = 'DRAW';
            speakMC(`Ván cờ hòa! Bàn cờ đã đầy.`, true);
            emitGameState();

            setTimeout(() => {
              gameState.playerX = null;
              gameState.playerO = null;
              gameState.winner = null;
              gameState.matchState = 'WAITING';
              assignPlayersFromQueue();
              emitGameState();
            }, 6000);
          } else {
            // Chuyển lượt & Bình luận diễn biến thông minh
            gameState.turn = gameState.turn === 'X' ? 'O' : 'X';
            const nextPlayer = gameState.turn === 'X' ? gameState.playerX : gameState.playerO;

            let commentText = `${activePlayer.nickname} đánh ô ${label}.`;
            if (moveContext.isThreatFour) {
              commentText = `${activePlayer.nickname} vừa tạo thế uy hiếp bốn nước tại ${label}!`;
            } else if (moveContext.isClutchBlock) {
              commentText = `${activePlayer.nickname} có nước chặn đứng đối thủ cực hay tại ${label}!`;
            } else if (moveContext.isThreatThree) {
              commentText = `${activePlayer.nickname} mở thế ba nước tấn công tại ${label}!`;
            }
            commentText += ` Lượt của ${nextPlayer ? nextPlayer.nickname : gameState.turn}.`;
            speakMC(commentText);
            emitGameState();
          }
        }
      }
    }
  }
}

function onGiftReceived(userInfo, giftInfo) {
  console.log(
    `🎁 [GIFT] ${userInfo.nickname} (@${userInfo.uniqueId}) gửi ${giftInfo.displayGiftName} (${giftInfo.totalDiamonds} xu)`
  );
  speakMC(`Cảm ơn ${userInfo.nickname} đã tặng ${giftInfo.displayGiftName}! Tuyệt vời quá.`);

  const existing = gameState.queue.find(p => p.uniqueId === userInfo.uniqueId);
  if (existing) {
    existing.queueCoins = (existing.queueCoins || 0) + giftInfo.totalDiamonds;
    gameState.queue.sort((a, b) => (b.queueCoins || 0) - (a.queueCoins || 0));
    speakMC(`${userInfo.nickname} được ưu tiên đẩy lên đầu hàng nhờ tặng quà!`);
    emitGameState();
  }

  io.emit('tiktokEventLog', { type: 'gift', user: userInfo, gift: giftInfo, time: Date.now() });
}

function onLikeReceived(userInfo, count) {
  gameState.totalLikes += count;
  io.emit('likeUpdate', { totalLikes: gameState.totalLikes });
  io.emit('tiktokEventLog', { type: 'like', user: userInfo, count, time: Date.now() });
}

function onMemberJoined(userInfo) {
  console.log(`👋 [MEMBER] ${userInfo.nickname} (@${userInfo.uniqueId}, cấp ${userInfo.gifterLevel}) vào phòng live`);
  io.emit('tiktokEventLog', { type: 'member', user: userInfo, time: Date.now() });
}

// ============================================================================
// KẾT NỐI TIKTOK LIVE (tiktok-live-connector)
// ============================================================================
async function disconnectTikTokLive() {
  manualDisconnect = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (tiktokConn) {
    try {
      await tiktokConn.disconnect();
    } catch (_) {}
    tiktokConn = null;
  }
  tiktokState.tiktokConnected = false;
  tiktokState.tiktokConnecting = false;
  tiktokState.tiktokStatusType = 'disconnected';
  tiktokState.tiktokStatusMsg = 'Đã ngắt kết nối thủ công';
  tiktokState.roomId = '';
  emitTikTokStatus();
}

async function connectTikTokLive(usernameOrUrl) {
  manualDisconnect = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  const cleanUser = resolveTikTokUsername(usernameOrUrl || TIKTOK_USERNAME);
  if (!cleanUser) {
    tiktokState.connectedChannel = '';
    tiktokState.tiktokConnected = false;
    tiktokState.tiktokConnecting = false;
    tiktokState.tiktokStatusType = 'unconfigured';
    tiktokState.tiktokStatusMsg = 'Chưa thiết lập kênh TikTok';
    emitTikTokStatus();
    return;
  }

  tiktokState.connectedChannel = `@${cleanUser}`;
  tiktokState.tiktokConnected = false;
  tiktokState.tiktokConnecting = true;
  tiktokState.tiktokStatusType = 'connecting';
  tiktokState.tiktokStatusMsg = `Đang kết nối tới @${cleanUser}...`;
  tiktokState.roomId = '';

  if (tiktokConn) {
    try {
      await tiktokConn.disconnect();
    } catch (_) {}
    tiktokConn = null;
  }

  emitTikTokStatus();
  console.log(`[TikTok Live] Đang kết nối tới phòng @${cleanUser}...`);

  const connectionOptions = {
    processInitialData: true,
    fetchRoomInfoOnConnect: false,
    enableExtendedGiftInfo: false,
  };
  if (TIKTOK_SESSION_ID) {
    connectionOptions.sessionId = TIKTOK_SESSION_ID;
  }

  const conn = new TikTokLiveConnection(cleanUser, connectionOptions);
  tiktokConn = conn;

  conn.on(ControlEvent.CONNECTED, (roomState) => {
    if (tiktokConn !== conn) return;
    tiktokState.tiktokConnected = true;
    tiktokState.tiktokConnecting = false;
    tiktokState.tiktokStatusType = 'connected';
    tiktokState.roomId = String(roomState?.roomId || conn?.roomId || '');
    tiktokState.tiktokStatusMsg = `Đã kết nối Live @${cleanUser} (Room ID: ${tiktokState.roomId})`;
    console.log(`[TikTok Live] ✅ KẾT NỐI THÀNH CÔNG @${cleanUser} (Room ID: ${tiktokState.roomId})`);
    emitTikTokStatus();
  });

  conn.on(ControlEvent.DISCONNECTED, () => {
    if (tiktokConn !== conn) return;
    tiktokState.tiktokConnected = false;
    tiktokState.tiktokConnecting = false;
    tiktokState.tiktokStatusType = 'offline';
    tiktokState.tiktokStatusMsg = manualDisconnect
      ? 'Đã ngắt kết nối'
      : `Đã ngắt kết nối @${cleanUser}. Đang kết nối lại sau 5s...`;
    console.log(`[TikTok Live] ⚠️ Ngắt kết nối @${cleanUser}`);
    emitTikTokStatus();
    if (!manualDisconnect) {
      scheduleReconnect(5000);
    }
  });

  conn.on(ControlEvent.ERROR, (err) => {
    if (tiktokConn !== conn) return;
    const errMsg = err?.message || String(err);
    console.warn(`[TikTok Live Warning]`, errMsg);
    if (!tiktokState.tiktokConnected) {
      tiktokState.tiktokStatusMsg = `Lỗi kết nối: ${errMsg}`;
      emitTikTokStatus();
    }
  });

  conn.on(WebcastEvent.CHAT, (data) => {
    const userInfo = extractUserFromEvent(data);
    const commentText = String(data?.content || data?.comment || '').trim();
    if (commentText) {
      onChatReceived(userInfo, commentText);
    }
  });

  conn.on(WebcastEvent.GIFT, (data) => {
    const userInfo = extractUserFromEvent(data);
    const giftObj = data?.gift || data?.giftDetails || {};
    const giftId = Number(data?.giftId || giftObj?.id || 0);
    const giftName = giftObj?.name || data?.giftName || (giftId === 7934 ? 'Heart Me' : 'Hoa Hồng');
    const diamondCount = Math.max(1, Number(giftObj?.diamondCount || data?.diamondCount || 1));
    const repeatCount = Math.max(1, Number(data?.repeatCount || data?.comboCount || giftObj?.repeat_count || 1));

    const giftType = Number(data?.giftDetails?.giftType ?? giftObj?.type ?? giftObj?.gift_type ?? data?.giftType ?? 0);
    const isHeartMe = giftId === 7934 || /heart\s*me/i.test(giftName);
    const isStreakable = !isHeartMe && (giftType === 1 || giftObj?.combo === true);
    const rawRepeatEnd = data?.repeatEnd ?? data?.repeat_end ?? giftObj?.repeat_end;
    const isRepeatEnd = rawRepeatEnd === true || rawRepeatEnd === 1 || rawRepeatEnd === '1';

    if (isStreakable && !isRepeatEnd) {
      return;
    }

    const totalDiamonds = diamondCount * repeatCount;
    const displayGiftName = repeatCount > 1 ? `${repeatCount}x ${giftName}` : giftName;
    onGiftReceived(userInfo, {
      giftId,
      giftName,
      displayGiftName,
      diamondCount,
      repeatCount,
      totalDiamonds,
    });
  });

  conn.on(WebcastEvent.LIKE, (data) => {
    const userInfo = extractUserFromEvent(data);
    const count = Math.max(1, Number(data?.count || data?.likeCount || 1));
    onLikeReceived(userInfo, count);
  });

  conn.on(WebcastEvent.MEMBER, (data) => {
    const userInfo = extractUserFromEvent(data);
    onMemberJoined(userInfo);
  });

  try {
    const roomState = await conn.connect();
    if (tiktokConn !== conn) return;
    tiktokState.tiktokConnected = true;
    tiktokState.tiktokConnecting = false;
    tiktokState.tiktokStatusType = 'connected';
    tiktokState.roomId = String(roomState?.roomId || conn?.roomId || '');
    tiktokState.tiktokStatusMsg = `Đã kết nối Live @${cleanUser} (Room ID: ${tiktokState.roomId})`;
    emitTikTokStatus();
  } catch (err) {
    if (tiktokConn !== conn) return;
    tiktokState.tiktokConnected = false;
    tiktokState.tiktokConnecting = false;
    const errMsg = err?.message || String(err);

    let statusType = 'offline';
    if (/sign|403|SignatureError/i.test(errMsg)) {
      statusType = 'auth_error';
      tiktokState.tiktokStatusMsg = `Kênh @${cleanUser} gặp lỗi bảo mật (403). Đang thử lại sau 5s...`;
    } else if (/timeout|ECONNRESET|ETIMEDOUT|socket/i.test(errMsg)) {
      statusType = 'network_error';
      tiktokState.tiktokStatusMsg = `Lỗi mạng kết nối @${cleanUser}. Đang thử lại sau 5s...`;
    } else {
      tiktokState.tiktokStatusMsg = `Kênh @${cleanUser} chưa lên sóng Live (${errMsg}). Tự động dò tìm sau 5s...`;
    }
    tiktokState.tiktokStatusType = statusType;
    console.warn(`[TikTok Live] ❌ Kết nối thất bại @${cleanUser}: ${errMsg}`);
    emitTikTokStatus();
    scheduleReconnect(5000);
  }
}

// ============================================================================
// HỆ THỐNG GOOGLE TRANSLATE TTS + CACHE MP3
// ============================================================================
const ttsConfig = {
  engine: (process.env.TTS_ENGINE || 'auto').toLowerCase(),
  viVoice: process.env.TTS_VI_VOICE || 'vi-VN-HoaiMyNeural',
  vieneuVoice: process.env.VIENEU_VOICE || 'Hải Đăng',
  edgeUrl: process.env.EDGE_TTS_URL || 'http://127.0.0.1:8001',
  vieneuUrl: process.env.VIENEU_TTS_URL || 'http://127.0.0.1:8000',
  rate: Math.min(2.0, Math.max(0.8, Number(process.env.TTS_RATE) || 1.2)),
  enabled: true,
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
  if (ttsHealthCache.vieneuOnline) return 'vieneu';
  return 'google';
}

function getPublicTtsStatus() {
  return {
    enabled: ttsConfig.enabled,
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
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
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

// ============================================================================
// REST API & SOCKET.IO
// ============================================================================
app.get('/api/health', (req, res) => {
  res.json({ ok: true, game: 'co-caro', tiktok: tiktokState, gameState });
});

app.get('/api/tiktok/status', (req, res) => {
  res.json({
    connected: tiktokState.tiktokConnected,
    connecting: tiktokState.tiktokConnecting,
    statusType: tiktokState.tiktokStatusType,
    channel: tiktokState.connectedChannel,
    roomId: tiktokState.roomId,
    msg: tiktokState.tiktokStatusMsg,
  });
});

app.post('/api/tiktok/connect', (req, res) => {
  const channel = req.body?.channel || req.body?.username || '';
  const cleanUser = resolveTikTokUsername(channel);
  if (!cleanUser) {
    return res.status(400).json({ ok: false, message: 'Vui lòng nhập TikTok ID hoặc link hợp lệ' });
  }
  connectTikTokLive(cleanUser);
  return res.json({ ok: true, channel: `@${cleanUser}` });
});

app.post('/api/tiktok/disconnect', async (req, res) => {
  await disconnectTikTokLive();
  return res.json({ ok: true });
});

io.on('connection', (socket) => {
  socket.emit('tiktokStatus', {
    connected: tiktokState.tiktokConnected,
    connecting: tiktokState.tiktokConnecting,
    statusType: tiktokState.tiktokStatusType,
    channel: tiktokState.connectedChannel,
    roomId: tiktokState.roomId,
    msg: tiktokState.tiktokStatusMsg,
  });

  socket.emit('gameState', gameState);

  socket.on('connectTikTok', (channel) => {
    const cleanUser = resolveTikTokUsername(channel);
    if (cleanUser) connectTikTokLive(cleanUser);
  });

  socket.on('disconnectTikTok', () => {
    disconnectTikTokLive();
  });

  socket.on('adminAction', (data) => {
    const action = data?.action;
    console.log(`[ADMIN ACTION]`, action, data);

    if (action === 'resetGame') {
      gameState.board = caro.createEmptyBoard();
      gameState.playerX = null;
      gameState.playerO = null;
      gameState.winner = null;
      gameState.lastMove = null;
      gameState.matchState = 'WAITING';
      speakMC('Bàn cờ đã được đặt lại!');
      assignPlayersFromQueue();
      emitGameState();
    } else if (action === 'switchTurn') {
      gameState.turn = gameState.turn === 'X' ? 'O' : 'X';
      emitGameState();
    } else if (action === 'testTts') {
      const text = data?.text || 'Xin chào!';
      speakMC(text, true);
    } else if (action === 'addBotPlayers') {
      if (!gameState.playerX) {
        gameState.playerX = { uniqueId: 'BotX', nickname: 'Bot X', avatar: '', streak: 0, timeoutCount: 0 };
      }
      if (!gameState.playerO) {
        gameState.playerO = { uniqueId: 'BotO', nickname: 'Bot O', avatar: '', streak: 0, timeoutCount: 0 };
      }
      gameState.matchState = 'PLAYING';
      gameState.board = caro.createEmptyBoard();
      gameState.turn = 'X';
      gameState.timeLeft = 30;
      speakMC('Đã thêm người chơi Bot X và Bot O, trận đấu bắt đầu!', true);
      emitGameState();
    }
  });
});

server.listen(PORT, () => {
  console.log(`🚀 Server Cờ Caro TikTok Live đang chạy tại http://localhost:${PORT}`);
  if (TIKTOK_USERNAME) {
    connectTikTokLive(TIKTOK_USERNAME);
  }
});
