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
const { pick: mcPick } = require('./mcPhrases');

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
const GRACE_SECONDS = 10;
const RESULT_DISPLAY_MS = 5500;

// Kick người không tương tác (không tặng quà) khỏi hàng đợi / ghế chờ
const INACTIVE_KICK_MS = Math.max(30, Number(process.env.QUEUE_INACTIVE_SECONDS) || 180) * 1000;
const INACTIVE_WARN_BEFORE_MS = Math.min(30000, Math.floor(INACTIVE_KICK_MS / 3));
const INACTIVE_SWEEP_MS = 5000;

const gameRules = {
  blockTwoEnds: false,
  turnSeconds: 30,
};

const topChampions = new Map(); // uniqueId -> { uniqueId, nickname, avatar, maxStreak, totalWins }

function recordChampionWin(player) {
  if (!player || !player.uniqueId) return;
  const existing = topChampions.get(player.uniqueId) || {
    uniqueId: player.uniqueId,
    nickname: player.nickname,
    avatar: player.avatar || '',
    maxStreak: 0,
    totalWins: 0,
  };
  existing.nickname = player.nickname || existing.nickname;
  if (player.avatar) existing.avatar = player.avatar;
  existing.totalWins += 1;
  existing.maxStreak = Math.max(existing.maxStreak, Number(player.streak) || 1);
  topChampions.set(player.uniqueId, existing);
}

function getTopChampions() {
  return Array.from(topChampions.values())
    .sort((a, b) => b.maxStreak - a.maxStreak || b.totalWins - a.totalWins)
    .slice(0, 5);
}

const gameState = {
  board: caro.createEmptyBoard(),
  playerX: null, // { uniqueId, nickname, avatar, streak, timeoutCount }
  playerO: null,
  turn: 'X',     // 'X' | 'O'
  queue: [],     // Array of queued users
  matchState: 'WAITING', // 'WAITING' | 'PLAYING' | 'RESULT'
  matchNumber: 0,
  moveCount: 0,
  timeLeft: gameRules.turnSeconds,
  graceActive: false,
  totalLikes: 0,
  lastMove: null, // { row, col, label, symbol }
  winningLine: [],
  matchResult: null, // { type: 'WIN'|'DRAW', winnerName, winnerSymbol, winnerStreak, reason }
  recentEvents: [],
};

const musicConfig = {
  enabled: true,
  trackId: 'synth:zen',
  volume: 0.35,
};
const MUSIC_CONFIG_FILE = path.join(__dirname, 'data', 'music-config.json');
try {
  const saved = JSON.parse(fs.readFileSync(MUSIC_CONFIG_FILE, 'utf8'));
  if (typeof saved.enabled === 'boolean') musicConfig.enabled = saved.enabled;
  if (typeof saved.trackId === 'string' && saved.trackId) musicConfig.trackId = saved.trackId.slice(0, 200);
  if (Number.isFinite(Number(saved.volume))) musicConfig.volume = Math.min(1, Math.max(0, Number(saved.volume)));
} catch (_) {}

function saveMusicConfig() {
  try {
    fs.mkdirSync(path.dirname(MUSIC_CONFIG_FILE), { recursive: true });
    fs.writeFileSync(MUSIC_CONFIG_FILE, JSON.stringify(musicConfig));
  } catch (_) {}
}

let matchResetTimer = null;

// ---- Theo dõi tương tác để kick người "ma" trong hàng đợi ----
const lastActiveAt = new Map(); // uniqueId -> timestamp
const inactiveWarned = new Set();

function touchActive(uniqueId) {
  if (!uniqueId) return;
  lastActiveAt.set(uniqueId, Date.now());
  inactiveWarned.delete(uniqueId);
}

function isInactiveExempt(player) {
  if (!player) return true;
  if (player.uniqueId === 'BotX' || player.uniqueId === 'BotO') return true;
  return Number(player.queueCoins || 0) > 0 || player.hasGifted === true; // đã tặng quà thì không bị kick
}

function pushRecentEvent(type, text) {
  if (!text) return;
  gameState.recentEvents.unshift({ type, text, time: Date.now() });
  if (gameState.recentEvents.length > 15) {
    gameState.recentEvents.length = 15;
  }
}

function getClientGameState() {
  return {
    board: gameState.board,
    players: {
      X: gameState.playerX,
      O: gameState.playerO,
    },
    currentTurn: gameState.turn,
    matchState: gameState.matchState,
    matchNumber: gameState.matchNumber,
    moveCount: gameState.moveCount,
    timeLeft: gameState.timeLeft,
    graceActive: gameState.graceActive,
    totalLikes: gameState.totalLikes,
    lastMove: gameState.lastMove,
    winningLine: gameState.winningLine,
    matchResult: gameState.matchResult,
    queue: gameState.queue,
    queueTotal: gameState.queue.length,
    recentEvents: gameState.recentEvents,
    topChampions: getTopChampions(),
    blockTwoEnds: gameRules.blockTwoEnds,
    turnSeconds: gameRules.turnSeconds,
    ttsConfig: typeof ttsConfig !== 'undefined' ? getPublicTtsStatus() : null,
    music: { ...musicConfig },
    inactiveKickSeconds: Math.round(INACTIVE_KICK_MS / 1000),
    connectedChannel: tiktokState.connectedChannel,
    tiktokConnected: tiktokState.tiktokConnected,
    tiktokConnecting: tiktokState.tiktokConnecting,
    tiktokStatusType: tiktokState.tiktokStatusType,
    tiktokStatusMsg: tiktokState.tiktokStatusMsg,
    roomId: tiktokState.roomId,
  };
}

function emitGameState() {
  io.emit('gameState', getClientGameState());
}

function speakMC(text, priority = false) {
  if (!text) return;
  io.emit('mcSpeak', { text, priority });
}

function startNewMatch() {
  if (!gameState.playerX || !gameState.playerO) return;
  if (matchResetTimer) {
    clearTimeout(matchResetTimer);
    matchResetTimer = null;
  }
  gameState.matchNumber += 1;
  gameState.matchState = 'PLAYING';
  gameState.board = caro.createEmptyBoard();
  gameState.turn = 'O'; // Người thách đấu (O) đi trước
  gameState.moveCount = 0;
  gameState.timeLeft = gameRules.turnSeconds;
  gameState.graceActive = false;
  gameState.lastMove = null;
  gameState.winningLine = [];
  gameState.matchResult = null;
  gameState.playerX.timeoutCount = 0;
  gameState.playerO.timeoutCount = 0;

  touchActive(gameState.playerX.uniqueId);
  touchActive(gameState.playerO.uniqueId);
  const msg = mcPick('matchStart', {
    n: gameState.matchNumber,
    x: gameState.playerX.nickname,
    o: gameState.playerO.nickname,
  });
  console.log(`[CARO] 🎮 ${msg}`);
  pushRecentEvent('system', `Ván #${gameState.matchNumber}: ${gameState.playerX.nickname} (X) vs ${gameState.playerO.nickname} (O)`);
  speakMC(msg, true);
}

function assignPlayersFromQueue() {
  if (gameState.matchState !== 'WAITING') return;

  if (!gameState.playerX && gameState.queue.length > 0) {
    gameState.playerX = gameState.queue.shift();
  }
  if (!gameState.playerO && gameState.queue.length > 0) {
    gameState.playerO = gameState.queue.shift();
  }

  if (gameState.playerX && gameState.playerO) {
    startNewMatch();
  }
  emitGameState();
}

function finishMatch({ type, winnerSymbol = null, winningLine = [], reason = '' }) {
  if (matchResetTimer) {
    clearTimeout(matchResetTimer);
    matchResetTimer = null;
  }

  gameState.matchState = 'RESULT';
  gameState.graceActive = false;
  gameState.winningLine = winningLine;

  if (type === 'WIN' && winnerSymbol) {
    const winnerPlayer = winnerSymbol === 'X' ? gameState.playerX : gameState.playerO;
    if (winnerPlayer) {
      winnerPlayer.streak = (winnerPlayer.streak || 0) + 1;
      winnerPlayer.timeoutCount = 0;
      recordChampionWin(winnerPlayer);
      gameState.matchResult = {
        type: 'WIN',
        winnerName: winnerPlayer.nickname,
        winnerSymbol,
        winnerStreak: winnerPlayer.streak,
        reason,
      };
      pushRecentEvent('win', `🏆 ${winnerPlayer.nickname} (${winnerSymbol}) thắng! Chuỗi ${winnerPlayer.streak}`);
    }
    io.emit('matchEffect', { type: 'WIN', winnerSymbol });
  } else {
    gameState.matchResult = {
      type: 'DRAW',
      winnerName: '',
      winnerSymbol: '',
      winnerStreak: 0,
      reason: reason || 'Bàn cờ đã đầy!',
    };
    pushRecentEvent('system', `🤝 Ván #${gameState.matchNumber} hòa cờ!`);
    io.emit('matchEffect', { type: 'DRAW' });
  }

  emitGameState();

  matchResetTimer = setTimeout(() => {
    matchResetTimer = null;
    if (gameState.matchState !== 'RESULT') return;

    // Luật Giữ Đài: Người thắng giữ ghế Chủ Đài (X), người thua rời bàn
    if (type === 'WIN' && winnerSymbol) {
      const winnerObj = winnerSymbol === 'X' ? gameState.playerX : gameState.playerO;
      gameState.playerX = winnerObj || null;
      gameState.playerO = null;
    } else {
      // Hòa cờ: nếu hàng đợi >= 2 người thì nhường bàn, nếu còn 1 người thì X giữ đài, nếu trống thì tái đấu
      if (gameState.queue.length >= 2) {
        gameState.playerX = null;
        gameState.playerO = null;
      } else if (gameState.queue.length === 1) {
        gameState.playerO = null;
      }
    }

    gameState.board = caro.createEmptyBoard();
    gameState.winningLine = [];
    gameState.matchResult = null;
    gameState.lastMove = null;
    gameState.moveCount = 0;
    gameState.timeLeft = gameRules.turnSeconds;
    gameState.graceActive = false;
    gameState.matchState = 'WAITING';

    assignPlayersFromQueue();
    if (gameState.matchState === 'WAITING') {
      emitGameState();
    }
  }, RESULT_DISPLAY_MS);
}

function applyValidMove(row, col, label, symbol, activePlayer, isAuto = false) {
  gameState.board[row][col] = symbol;
  gameState.lastMove = { row, col, label, symbol };
  gameState.moveCount += 1;
  gameState.timeLeft = gameRules.turnSeconds;
  gameState.graceActive = false;

  const prefix = isAuto ? '⏱️ [AUTO]' : '🎯';
  console.log(`[CARO] ${prefix} ${activePlayer.nickname} (${symbol}) đánh ô ${label}`);
  pushRecentEvent('move', `${symbol}: ${activePlayer.nickname} đánh ${label}${isAuto ? ' (tự động)' : ''}`);

  const winResult = caro.checkWin(gameState.board, row, col, symbol, { blockTwoEnds: gameRules.blockTwoEnds });
  if (winResult.win) {
    const nextStreak = (activePlayer.streak || 0) + 1;
    const winMsg = nextStreak > 1
      ? mcPick('winStreak', { name: activePlayer.nickname, streak: nextStreak })
      : mcPick('win', { name: activePlayer.nickname, label });
    console.log(`[CARO] 🏆 ${winMsg}`);
    speakMC(winMsg, true);
    finishMatch({
      type: 'WIN',
      winnerSymbol: symbol,
      winningLine: winResult.line,
      reason: `Nước quyết định tại ô ${label}`,
    });
    return;
  }

  if (caro.isBoardFull(gameState.board)) {
    speakMC(mcPick('draw'), true);
    finishMatch({
      type: 'DRAW',
      reason: 'Bàn cờ 15×15 đã kín chỗ!',
    });
    return;
  }

  const moveContext = caro.analyzeMoveContext(gameState.board, row, col, symbol);
  io.emit('moveEffect', {
    symbol,
    label,
    isThreatFour: moveContext.isThreatFour,
    isThreatThree: moveContext.isThreatThree,
    isClutchBlock: moveContext.isClutchBlock,
    isAuto,
  });

  gameState.turn = symbol === 'X' ? 'O' : 'X';
  const nextPlayer = gameState.turn === 'X' ? gameState.playerX : gameState.playerO;

  const moveVars = { name: activePlayer.nickname, label };
  let commentKey = 'move';
  if (isAuto) {
    commentKey = 'autoMove';
  } else if (moveContext.isThreatFour) {
    commentKey = 'threatFour';
  } else if (moveContext.isClutchBlock) {
    commentKey = 'clutchBlock';
  } else if (moveContext.isThreatThree) {
    commentKey = 'threatThree';
  }
  let commentText = mcPick(commentKey, moveVars);
  commentText += mcPick('turnTail', { next: nextPlayer ? nextPlayer.nickname : gameState.turn });
  speakMC(commentText);
  emitGameState();
}

// Timer countdown loop
setInterval(() => {
  if (gameState.matchState !== 'PLAYING') return;

  gameState.timeLeft--;
  io.emit('timerTick', { timeLeft: gameState.timeLeft, graceActive: gameState.graceActive });

  if (gameState.timeLeft === 5 && !gameState.graceActive) {
    const activePlayer = gameState.turn === 'X' ? gameState.playerX : gameState.playerO;
    if (activePlayer) {
      speakMC(mcPick('fiveSeconds', { name: activePlayer.nickname }));
    }
  }

  if (gameState.timeLeft <= 0) {
    const activeSymbol = gameState.turn;
    const activePlayer = activeSymbol === 'X' ? gameState.playerX : gameState.playerO;

    if (!activePlayer) {
      gameState.matchState = 'WAITING';
      emitGameState();
      assignPlayersFromQueue();
      return;
    }

    // Lần 1 hết giờ -> Gia hạn +10s
    if (!gameState.graceActive) {
      gameState.graceActive = true;
      gameState.timeLeft = GRACE_SECONDS;
      io.emit('timerTick', { timeLeft: gameState.timeLeft, graceActive: true });
      speakMC(mcPick('grace', { name: activePlayer.nickname, seconds: gameRules.turnSeconds, grace: GRACE_SECONDS }));
      emitGameState();
      return;
    }

    // Hết cả 10s gia hạn
    activePlayer.timeoutCount = (activePlayer.timeoutCount || 0) + 1;

    if (activePlayer.timeoutCount >= 2) {
      const oppSymbol = activeSymbol === 'X' ? 'O' : 'X';
      const oppPlayer = oppSymbol === 'X' ? gameState.playerX : gameState.playerO;
      speakMC(mcPick('timeoutLose', { name: activePlayer.nickname, opp: oppPlayer ? oppPlayer.nickname : 'Đối thủ' }), true);
      finishMatch({
        type: 'WIN',
        winnerSymbol: oppSymbol,
        winningLine: [],
        reason: `${activePlayer.nickname} quá giờ 2 lần`,
      });
    } else {
      const autoMove = caro.pickAutoMove(gameState.board);
      if (autoMove) {
        applyValidMove(autoMove.row, autoMove.col, autoMove.label, activeSymbol, activePlayer, true);
      } else {
        gameState.turn = activeSymbol === 'X' ? 'O' : 'X';
        gameState.timeLeft = gameRules.turnSeconds;
        gameState.graceActive = false;
        emitGameState();
      }
    }
  }
}, 1000);

// Periodic auto-reminder for viewers
let reminderCount = 0;
setInterval(() => {
  if (gameState.matchState === 'WAITING' || gameState.queue.length > 0) {
    const queueLen = gameState.queue.length;
    reminderCount += 1;
    if (reminderCount % 3 === 0) {
      speakMC(mcPick('tips'));
    } else if (queueLen > 0) {
      speakMC(mcPick('remindQueue', { count: queueLen }));
    } else {
      speakMC(mcPick('remindEmpty'));
    }
  }
}, 75000);

// ============================================================================
// DỌN NGƯỜI KHÔNG TƯƠNG TÁC (không tặng quà, lâu không bình luận/thả tim/chia sẻ)
// ============================================================================
function joinNames(list) {
  const names = list.map((p) => p.nickname);
  if (names.length <= 2) return names.join(' và ');
  return `${names.slice(0, 2).join(', ')} và ${names.length - 2} bạn khác`;
}

function sweepInactiveUsers() {
  const now = Date.now();
  const idleOf = (p) => {
    if (!lastActiveAt.has(p.uniqueId)) lastActiveAt.set(p.uniqueId, now);
    return now - lastActiveAt.get(p.uniqueId);
  };

  const toWarn = [];
  const kickedQueue = [];
  const keptQueue = [];
  for (const p of gameState.queue) {
    if (isInactiveExempt(p)) {
      keptQueue.push(p);
      continue;
    }
    const idle = idleOf(p);
    if (idle >= INACTIVE_KICK_MS) {
      kickedQueue.push(p);
    } else {
      keptQueue.push(p);
      if (idle >= INACTIVE_KICK_MS - INACTIVE_WARN_BEFORE_MS && !inactiveWarned.has(p.uniqueId)) {
        inactiveWarned.add(p.uniqueId);
        toWarn.push(p);
      }
    }
  }

  // Người đang ngồi ghế chờ đối thủ (chỉ xét khi chưa vào ván)
  const kickedSeats = [];
  if (gameState.matchState === 'WAITING') {
    for (const sym of ['X', 'O']) {
      const seated = sym === 'X' ? gameState.playerX : gameState.playerO;
      if (!seated || isInactiveExempt(seated)) continue;
      const idle = idleOf(seated);
      if (idle >= INACTIVE_KICK_MS) {
        kickedSeats.push({ sym, player: seated });
      } else if (idle >= INACTIVE_KICK_MS - INACTIVE_WARN_BEFORE_MS && !inactiveWarned.has(seated.uniqueId)) {
        inactiveWarned.add(seated.uniqueId);
        toWarn.push(seated);
      }
    }
  }

  if (toWarn.length > 0) {
    speakMC(mcPick('inactiveWarn', { names: joinNames(toWarn) }));
  }

  let changed = false;

  if (kickedQueue.length > 0) {
    gameState.queue = keptQueue;
    for (const p of kickedQueue) {
      lastActiveAt.delete(p.uniqueId);
      inactiveWarned.delete(p.uniqueId);
      pushRecentEvent('warn', `⌛ ${p.nickname} bị mời khỏi hàng đợi (không tương tác)`);
      console.log(`[CARO] ⌛ Kick khỏi hàng đợi: ${p.nickname} (@${p.uniqueId})`);
    }
    speakMC(mcPick('inactiveKick', { names: joinNames(kickedQueue) }));
    changed = true;
  }

  if (kickedSeats.length > 0) {
    for (const { sym, player } of kickedSeats) {
      if (sym === 'X') gameState.playerX = null;
      else gameState.playerO = null;
      lastActiveAt.delete(player.uniqueId);
      inactiveWarned.delete(player.uniqueId);
      pushRecentEvent('warn', `⌛ ${player.nickname} rời ghế ${sym} (không tương tác)`);
      console.log(`[CARO] ⌛ Kick khỏi ghế ${sym}: ${player.nickname} (@${player.uniqueId})`);
    }
    speakMC(mcPick('inactiveSeat', { names: joinNames(kickedSeats.map((k) => k.player)) }));
    changed = true;
  }

  if (changed) {
    assignPlayersFromQueue();
    emitGameState();
  }
}

setInterval(sweepInactiveUsers, INACTIVE_SWEEP_MS);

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
  emitGameState();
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
function handleSurrender(symbol) {
  if (gameState.matchState !== 'PLAYING') return;
  const loser = symbol === 'X' ? gameState.playerX : gameState.playerO;
  const winSymbol = symbol === 'X' ? 'O' : 'X';
  const winner = winSymbol === 'X' ? gameState.playerX : gameState.playerO;
  if (!loser || !winner) return;

  console.log(`[CARO] 🏳️ ${loser.nickname} (${symbol}) đầu hàng`);
  pushRecentEvent('warn', `🏳️ ${loser.nickname} (${symbol}) đã đầu hàng`);
  speakMC(mcPick('surrender', { name: loser.nickname, opp: winner.nickname }), true);
  finishMatch({
    type: 'WIN',
    winnerSymbol: winSymbol,
    winningLine: [],
    reason: `${loser.nickname} đã đầu hàng`,
  });
}

function onChatReceived(userInfo, commentText) {
  console.log(`💬 [CHAT] ${userInfo.nickname} (@${userInfo.uniqueId}): ${commentText}`);
  io.emit('tiktokEventLog', { type: 'chat', user: userInfo, text: commentText, time: Date.now() });
  touchActive(userInfo.uniqueId);

  // 0. Lệnh đầu hàng (chỉ có hiệu lực với 2 người đang đấu)
  if (gameState.matchState === 'PLAYING' && caro.isSurrenderCommand(commentText)) {
    const uidSur = userInfo.uniqueId;
    let surSymbol = null;
    if (gameState.playerX && gameState.playerX.uniqueId === uidSur) surSymbol = 'X';
    else if (gameState.playerO && gameState.playerO.uniqueId === uidSur) surSymbol = 'O';
    if (surSymbol) {
      handleSurrender(surSymbol);
      return;
    }
  }

  // 1. Kiểm tra lệnh vào hàng đợi
  if (caro.isJoinQueueCommand(commentText)) {
    const uid = userInfo.uniqueId;
    const isPlaying = (gameState.playerX && gameState.playerX.uniqueId === uid) ||
                      (gameState.playerO && gameState.playerO.uniqueId === uid);
    const inQueue = gameState.queue.some(p => p.uniqueId === uid);

    if (!isPlaying && !inQueue) {
      gameState.queue.push({
        ...userInfo,
        queueCoins: 0,
        streak: 0,
        timeoutCount: 0,
      });
      console.log(`[CARO] 👤 ${userInfo.nickname} đã vào hàng đợi.`);
      pushRecentEvent('queue', `${userInfo.nickname} đã xếp hàng`);
      speakMC(mcPick('joinQueue', { name: userInfo.nickname }));
      assignPlayersFromQueue();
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
          applyValidMove(row, col, label, gameState.turn, activePlayer, false);
        }
      }
    }
  }
}

function onGiftReceived(userInfo, giftInfo) {
  console.log(
    `🎁 [GIFT] ${userInfo.nickname} (@${userInfo.uniqueId}) gửi ${giftInfo.displayGiftName} (${giftInfo.totalDiamonds} xu)`
  );
  pushRecentEvent('gift', `🎁 ${userInfo.nickname} tặng ${giftInfo.displayGiftName} (${giftInfo.totalDiamonds} xu)`);

  const uid = userInfo.uniqueId;
  touchActive(uid);
  const isPlaying = (gameState.playerX && gameState.playerX.uniqueId === uid) ||
                    (gameState.playerO && gameState.playerO.uniqueId === uid);

  if (isPlaying) {
    const seated = gameState.playerX && gameState.playerX.uniqueId === uid ? gameState.playerX : gameState.playerO;
    if (seated) seated.hasGifted = true;
    speakMC(mcPick('giftPlayer', { name: userInfo.nickname, gift: giftInfo.displayGiftName }));
  } else {
    let existing = gameState.queue.find(p => p.uniqueId === uid);
    if (!existing) {
      existing = {
        ...userInfo,
        queueCoins: 0,
        streak: 0,
        timeoutCount: 0,
      };
      gameState.queue.push(existing);
    }
    existing.queueCoins = (existing.queueCoins || 0) + giftInfo.totalDiamonds;
    gameState.queue.sort((a, b) => (b.queueCoins || 0) - (a.queueCoins || 0));

    speakMC(mcPick('giftQueue', { name: userInfo.nickname, gift: giftInfo.displayGiftName }));
    assignPlayersFromQueue();
    if (gameState.matchState !== 'PLAYING' || (gameState.playerX?.uniqueId !== uid && gameState.playerO?.uniqueId !== uid)) {
      emitGameState();
    }
  }

  io.emit('tiktokEventLog', { type: 'gift', user: userInfo, gift: giftInfo, time: Date.now() });
}

function onLikeReceived(userInfo, count) {
  touchActive(userInfo.uniqueId);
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

let runtimeSessionId = TIKTOK_SESSION_ID;

async function connectTikTokLive(usernameOrUrl, customSessionId = '') {
  manualDisconnect = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (typeof customSessionId === 'string' && customSessionId.trim()) {
    runtimeSessionId = customSessionId.trim();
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
  if (runtimeSessionId) {
    connectionOptions.sessionId = runtimeSessionId;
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

  if (WebcastEvent.SHARE) {
    conn.on(WebcastEvent.SHARE, (data) => {
      const userInfo = extractUserFromEvent(data);
      touchActive(userInfo.uniqueId);
    });
  }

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
  res.json({ ok: true, game: 'co-caro', tiktok: tiktokState, gameState: getClientGameState() });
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
  const sessionId = req.body?.sessionId || '';
  const cleanUser = resolveTikTokUsername(channel);
  if (!cleanUser) {
    return res.status(400).json({ ok: false, message: 'Vui lòng nhập TikTok ID hoặc link hợp lệ' });
  }
  connectTikTokLive(cleanUser, sessionId);
  return res.json({ ok: true, channel: `@${cleanUser}` });
});

app.post('/api/tiktok/disconnect', async (req, res) => {
  await disconnectTikTokLive();
  return res.json({ ok: true });
});

const MUSIC_DIR = path.join(__dirname, 'public', 'music');
const MUSIC_EXTS = new Set(['.mp3', '.ogg', '.wav', '.m4a', '.aac', '.webm']);

app.get('/api/music/list', (req, res) => {
  let files = [];
  try {
    files = fs.readdirSync(MUSIC_DIR)
      .filter((f) => MUSIC_EXTS.has(path.extname(f).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, 'vi'))
      .map((f) => ({
        id: `file:${f}`,
        name: path.basename(f, path.extname(f)),
        url: `/music/${encodeURIComponent(f)}`,
      }));
  } catch (_) {}
  res.json({ ok: true, files });
});

function kickSeatBySymbol(symbol) {
  if (symbol !== 'X' && symbol !== 'O') return { ok: false, message: 'Ghế không hợp lệ' };
  const kicked = symbol === 'X' ? gameState.playerX : gameState.playerO;
  if (!kicked) return { ok: false, message: `Ghế ${symbol} đang trống` };

  if (gameState.matchState === 'PLAYING') {
    const oppSymbol = symbol === 'X' ? 'O' : 'X';
    const oppPlayer = oppSymbol === 'X' ? gameState.playerX : gameState.playerO;
    speakMC(mcPick('leaveSeat', { name: kicked.nickname, opp: oppPlayer ? oppPlayer.nickname : 'Đối thủ' }), true);
    finishMatch({
      type: 'WIN',
      winnerSymbol: oppSymbol,
      winningLine: [],
      reason: `${kicked.nickname} bị mời rời bàn`,
    });
  } else {
    if (symbol === 'X') gameState.playerX = null;
    else gameState.playerO = null;
    gameState.matchState = 'WAITING';
    speakMC(`${kicked.nickname} đã rời ghế ${symbol}.`);
    assignPlayersFromQueue();
    emitGameState();
  }
  return { ok: true, kicked: kicked.nickname };
}

function handleAdminAction(action, payload = {}) {
  console.log(`[ADMIN ACTION]`, action, payload);

  if (action === 'resetBoard' || action === 'resetGame') {
    if (matchResetTimer) {
      clearTimeout(matchResetTimer);
      matchResetTimer = null;
    }
    gameState.board = caro.createEmptyBoard();
    gameState.winningLine = [];
    gameState.matchResult = null;
    gameState.lastMove = null;
    gameState.moveCount = 0;
    gameState.timeLeft = gameRules.turnSeconds;
    gameState.graceActive = false;

    if (action === 'resetGame') {
      gameState.playerX = null;
      gameState.playerO = null;
    }

    if (gameState.playerX && gameState.playerO) {
      startNewMatch();
      emitGameState();
    } else {
      gameState.matchState = 'WAITING';
      speakMC('Bàn cờ đã được đặt lại!');
      assignPlayersFromQueue();
    }
    return { ok: true };
  }

  if (action === 'kickCurrent') {
    return kickSeatBySymbol(gameState.turn);
  }

  if (action === 'kickSeat') {
    return kickSeatBySymbol(payload?.symbol);
  }

  if (action === 'kickQueue') {
    const uid = String(payload?.uniqueId || '');
    const idx = gameState.queue.findIndex((p) => p.uniqueId === uid);
    if (idx === -1) return { ok: false, message: 'Người này không còn trong hàng đợi' };
    const [removed] = gameState.queue.splice(idx, 1);
    lastActiveAt.delete(uid);
    inactiveWarned.delete(uid);
    pushRecentEvent('warn', `🚫 Admin mời ${removed.nickname} khỏi hàng đợi`);
    speakMC(mcPick('adminKickQueue', { name: removed.nickname }));
    emitGameState();
    return { ok: true, kicked: removed.nickname };
  }

  if (action === 'clearQueue') {
    gameState.queue = [];
    pushRecentEvent('system', '🗑️ Admin đã xóa hàng đợi');
    speakMC('Hàng đợi đã được làm mới!');
    emitGameState();
    return { ok: true };
  }

  if (action === 'clearChampions') {
    topChampions.clear();
    emitGameState();
    return { ok: true };
  }

  if (action === 'toggleBlockTwoEnds') {
    gameRules.blockTwoEnds = payload?.enabled !== undefined ? Boolean(payload.enabled) : !gameRules.blockTwoEnds;
    const ruleLabel = gameRules.blockTwoEnds ? 'Chặn 2 đầu (Caro VN)' : 'Tự do 5 quân (Gomoku)';
    pushRecentEvent('system', `⚙️ Đổi luật thắng: ${ruleLabel}`);
    speakMC(`Đã chuyển sang luật ${ruleLabel}.`);
    emitGameState();
    return { ok: true, blockTwoEnds: gameRules.blockTwoEnds };
  }

  if (action === 'setTurnSeconds') {
    const sec = Math.min(90, Math.max(10, Math.round(Number(payload?.seconds) || 30)));
    gameRules.turnSeconds = sec;
    if (gameState.matchState !== 'PLAYING') {
      gameState.timeLeft = sec;
    }
    emitGameState();
    return { ok: true, turnSeconds: gameRules.turnSeconds };
  }

  if (action === 'setTtsConfig') {
    if (payload?.engine) {
      ttsConfig.engine = String(payload.engine).toLowerCase();
    }
    if (payload?.rate !== undefined) {
      const r = Number(payload.rate);
      if (Number.isFinite(r)) ttsConfig.rate = Math.round(Math.min(2.0, Math.max(0.8, r)) * 100) / 100;
    }
    if (payload?.vieneuVoice) {
      ttsConfig.vieneuVoice = String(payload.vieneuVoice).trim();
    }
    if (payload?.enabled !== undefined) {
      ttsConfig.enabled = Boolean(payload.enabled);
    }
    const pub = getPublicTtsStatus();
    io.emit('ttsConfig', pub);
    emitGameState();
    return { ok: true, ttsConfig: pub };
  }

  if (action === 'setMusic') {
    if (payload?.enabled !== undefined) musicConfig.enabled = Boolean(payload.enabled);
    if (typeof payload?.trackId === 'string' && payload.trackId.trim()) {
      musicConfig.trackId = payload.trackId.trim().slice(0, 200);
    }
    if (payload?.volume !== undefined && Number.isFinite(Number(payload.volume))) {
      musicConfig.volume = Math.round(Math.min(1, Math.max(0, Number(payload.volume))) * 100) / 100;
    }
    saveMusicConfig();
    io.emit('musicConfig', { ...musicConfig });
    emitGameState();
    return { ok: true, music: { ...musicConfig } };
  }

  if (action === 'switchTurn') {
    gameState.turn = gameState.turn === 'X' ? 'O' : 'X';
    gameState.timeLeft = gameRules.turnSeconds;
    gameState.graceActive = false;
    emitGameState();
    return { ok: true };
  }

  if (action === 'testTts') {
    const text = String(payload?.text || 'Xin chào!').trim();
    speakMC(text, true);
    return { ok: true };
  }

  if (action === 'simChat') {
    const nickname = String(payload?.nickname || 'Khách Test').trim();
    const uniqueId = String(payload?.uniqueId || nickname).trim();
    const comment = String(payload?.comment || '').trim();
    if (!comment) return { ok: false, message: 'Thiếu nội dung comment' };
    onChatReceived(
      {
        uniqueId,
        nickname,
        avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(uniqueId)}`,
        gifterLevel: 0,
      },
      comment
    );
    return { ok: true };
  }

  if (action === 'simGift') {
    const nickname = String(payload?.nickname || 'Đại Gia Test').trim();
    const uniqueId = String(payload?.uniqueId || nickname).trim();
    const giftName = String(payload?.giftName || 'Hoa Hồng').trim();
    const diamonds = Math.max(1, Number(payload?.diamonds || 1));
    const count = Math.max(1, Number(payload?.count || 1));
    onGiftReceived(
      {
        uniqueId,
        nickname,
        avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(uniqueId)}`,
        gifterLevel: 5,
      },
      {
        giftId: 0,
        giftName,
        displayGiftName: count > 1 ? `${count}x ${giftName}` : giftName,
        diamondCount: diamonds,
        repeatCount: count,
        totalDiamonds: diamonds * count,
      }
    );
    return { ok: true };
  }

  if (action === 'addBotPlayers') {
    if (!gameState.playerX) {
      gameState.playerX = { uniqueId: 'BotX', nickname: 'Bot X', avatar: '', streak: 0, timeoutCount: 0 };
    }
    if (!gameState.playerO) {
      gameState.playerO = { uniqueId: 'BotO', nickname: 'Bot O', avatar: '', streak: 0, timeoutCount: 0 };
    }
    startNewMatch();
    emitGameState();
    return { ok: true };
  }

  return { ok: false, message: `Action không hỗ trợ: ${action}` };
}

app.post('/api/admin/action', (req, res) => {
  const { action, payload } = req.body || {};
  const result = handleAdminAction(action, payload || req.body || {});
  res.status(result.ok ? 200 : 400).json(result);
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

  socket.emit('gameState', getClientGameState());

  socket.on('connectTikTok', (channel) => {
    const cleanUser = resolveTikTokUsername(channel);
    if (cleanUser) connectTikTokLive(cleanUser);
  });

  socket.on('disconnectTikTok', () => {
    disconnectTikTokLive();
  });

  socket.on('adminAction', (data) => {
    handleAdminAction(data?.action, data?.payload || data || {});
  });
});

server.listen(PORT, () => {
  console.log(`🚀 Server Cờ Caro TikTok Live đang chạy tại http://localhost:${PORT}`);
  if (TIKTOK_USERNAME) {
    connectTikTokLive(TIKTOK_USERNAME);
  }
});
