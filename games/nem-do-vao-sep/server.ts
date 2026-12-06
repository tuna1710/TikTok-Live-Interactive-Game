import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { TikTokLiveModule } from './server/tiktokModule.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

type ClientCommand =
  | { type: 'connect'; uniqueId: string }
  | { type: 'disconnect' };

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Vietnamese TTS proxy endpoint for fast, snappy Boss voice lines
  app.get('/api/tts', async (req, res) => {
    const rawText = typeof req.query.text === 'string' ? req.query.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Missing text query parameter' });
      return;
    }

    const cleanText = rawText.slice(0, 190);
    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(cleanText)}&tl=vi&client=tw-ob`;

    try {
      const response = await fetch(ttsUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://translate.google.com/',
        },
        signal: AbortSignal.timeout(6000),
      });

      if (!response.ok) {
        res.status(502).json({ error: 'TTS provider error' });
        return;
      }

      const arrayBuffer = await response.arrayBuffer();
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(Buffer.from(arrayBuffer));
    } catch {
      res.status(502).json({ error: 'TTS request failed' });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/tiktok' });

  wss.on('connection', (ws: WebSocket) => {
    const tiktok = new TikTokLiveModule();

    tiktok.on('status', (payload) => {
      sendJson(ws, { type: 'status', ...payload });
    });

    tiktok.on('chat', (payload) => {
      sendJson(ws, { type: 'tiktok:chat', ...payload });
    });

    tiktok.on('gift', (payload) => {
      sendJson(ws, { type: 'tiktok:gift', ...payload });
    });

    tiktok.on('like', (payload) => {
      sendJson(ws, { type: 'tiktok:like', ...payload });
    });

    tiktok.on('follow', (payload) => {
      sendJson(ws, { type: 'tiktok:follow', ...payload });
    });

    tiktok.on('viewers', (payload) => {
      sendJson(ws, { type: 'tiktok:viewers', ...payload });
    });

    tiktok.on('stats', (payload) => {
      sendJson(ws, { type: 'tiktok:stats', stats: payload });
    });

    ws.on('message', async (rawData: Buffer | string) => {
      let msg: ClientCommand;
      try {
        msg = JSON.parse(rawData.toString()) as ClientCommand;
      } catch {
        return;
      }

      if (msg.type === 'disconnect') {
        await tiktok.disconnect();
        return;
      }

      if (msg.type === 'connect') {
        await tiktok.connect(msg.uniqueId || '');
      }
    });

    ws.on('close', () => {
      void tiktok.disconnect(true);
    });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
