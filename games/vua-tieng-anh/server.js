require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { TikTokLiveConnection } = require('tiktok-live-connector');

const PORT = Number(process.env.PORT) || 3004;
let TIKTOK_USERNAME = process.env.TIKTOK_USERNAME || '@vuatienganh';

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

// Load questions from modular JSON files
let questions = [];
try {
  const unscramble = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'unscramble.json'), 'utf8')).map(q => ({ ...q, type: 'unscramble', prompt: q.scrambled }));
  const fillBlank = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'fill_blank.json'), 'utf8')).map(q => ({ ...q, type: 'fill_blank', prompt: q.question }));
  const idioms = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'idioms.json'), 'utf8')).map(q => ({ ...q, type: 'idiom', prompt: q.phrase, answer: q.phrase }));
  
  questions = [...unscramble, ...fillBlank, ...idioms];
  console.log(`Loaded ${questions.length} questions successfully.`);
} catch (err) {
  console.error('Error loading question files:', err);
}

// Game State
let gameState = {
  status: 'IDLE', // IDLE, PLAYING, ROUND_OVER
  currentQuestionIndex: 0,
  currentQuestion: null,
  timeLeft: 30,
  scores: {}, // { username: points }
  winnerThisRound: null,
  history: []
};

let questionTimer = null;

// TTS Cache
const TTS_CACHE_DIR = path.join(__dirname, 'data', 'tts-cache');
if (!fs.existsSync(TTS_CACHE_DIR)) {
  fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
}

app.get('/api/tts', (req, res) => {
  const text = (req.query.text || '').toString().trim();
  if (!text) return res.status(400).send('Missing text');
  
  const hash = crypto.createHash('md5').update(text).digest('hex');
  const cacheFile = path.join(TTS_CACHE_DIR, `${hash}.mp3`);
  
  if (fs.existsSync(cacheFile)) {
    res.setHeader('Content-Type', 'audio/mpeg');
    return res.sendFile(cacheFile);
  }
  
  // Fallback to online tts or redirect if needed, here we can mock or use gTTS proxy
  // For simplicity, redirect to Google Translate TTS or return success
  const encoded = encodeURIComponent(text);
  const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encoded}&tl=en&client=tw-ob`;
  res.redirect(ttsUrl);
});

// Control API endpoints
app.post('/api/game/start', (req, res) => {
  if (questions.length === 0) {
    return res.status(400).json({ error: 'No questions available' });
  }
  startGameLoop();
  res.json({ success: true, message: 'Game started' });
});

app.post('/api/game/next', (req, res) => {
  nextQuestion();
  res.json({ success: true, currentQuestion: gameState.currentQuestion });
});

app.post('/api/game/stop', (req, res) => {
  stopGame();
  res.json({ success: true, message: 'Game stopped' });
});

function startGameLoop() {
  gameState.status = 'PLAYING';
  gameState.currentQuestionIndex = -1;
  nextQuestion();
}

function stopGame() {
  gameState.status = 'IDLE';
  if (questionTimer) clearInterval(questionTimer);
  io.emit('gameState', gameState);
}

function nextQuestion() {
  if (questionTimer) clearInterval(questionTimer);
  
  gameState.currentQuestionIndex = (gameState.currentQuestionIndex + 1) % questions.length;
  gameState.currentQuestion = questions[gameState.currentQuestionIndex];
  gameState.timeLeft = 30;
  gameState.winnerThisRound = null;
  gameState.status = 'PLAYING';

  io.emit('gameState', gameState);

  questionTimer = setInterval(() => {
    gameState.timeLeft--;
    if (gameState.timeLeft <= 0) {
      clearInterval(questionTimer);
      gameState.status = 'ROUND_OVER';
      io.emit('gameState', gameState);
    } else {
      io.emit('timer', gameState.timeLeft);
    }
  }, 1000);
}

// TikTok Live connection
let tiktokConn = null;
app.post('/api/tiktok/connect', (req, res) => {
  const { username } = req.body;
  if (username) TIKTOK_USERNAME = username;

  if (tiktokConn) {
    try { tiktokConn.disconnect(); } catch(e) {}
  }

  tiktokConn = new TikTokLiveConnection(TIKTOK_USERNAME);

  tiktokConn.connect().then(state => {
    console.log(`Connected to TikTok Live @${TIKTOK_USERNAME}`);
    io.emit('tiktokStatus', { connected: true, username: TIKTOK_USERNAME });
  }).catch(err => {
    console.error('TikTok connection error:', err);
    io.emit('tiktokStatus', { connected: false, error: err.message });
  });

  tiktokConn.on('chat', data => {
    const username = data.uniqueId;
    const comment = data.comment.trim();

    io.emit('chatMessage', { username, comment, timestamp: Date.now() });

    if (gameState.status === 'PLAYING' && gameState.currentQuestion) {
      const correctAnswer = (gameState.currentQuestion.answer || '').toString().trim().toLowerCase();
      const userGuess = comment.toLowerCase();

      if (userGuess === correctAnswer && !gameState.winnerThisRound) {
        gameState.winnerThisRound = username;
        gameState.scores[username] = (gameState.scores[username] || 0) + 10;
        gameState.status = 'ROUND_OVER';
        if (questionTimer) clearInterval(questionTimer);

        io.emit('correctAnswer', { username, answer: correctAnswer });
        io.emit('gameState', gameState);
      }
    }
  });

  res.json({ success: true, username: TIKTOK_USERNAME });
});

io.on('connection', socket => {
  console.log('Client connected to overlay');
  socket.emit('gameState', gameState);
});

server.listen(PORT, () => {
  console.log(`Vua Tieng Anh Server running on port ${PORT}`);
});
