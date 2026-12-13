import asyncio
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import edge_tts

DEFAULT_VI_VOICE = os.environ.get("TTS_VI_VOICE", "vi-VN-HoaiMyNeural")
DEFAULT_EN_VOICE = os.environ.get("TTS_EN_VOICE", "en-US-AriaNeural")
PORT = int(os.environ.get("EDGE_TTS_PORT", "8001"))


async def synthesize_mp3(text: str, voice: str) -> bytes:
    communicate = edge_tts.Communicate(text, voice)
    chunks = []
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio":
            chunks.append(chunk["data"])
    return b"".join(chunks)


class EdgeTtsHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            body = json.dumps({"ok": True, "service": "edge-tts-worker"}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if parsed.path != "/tts":
            self.send_response(404)
            self.end_headers()
            return

        qs = parse_qs(parsed.query)
        text = (qs.get("text", [""])[0] or "").strip()
        lang = (qs.get("lang", ["vi"])[0] or "vi").strip().lower()
        voice = (qs.get("voice", [""])[0] or "").strip()
        if not voice:
            voice = DEFAULT_EN_VOICE if lang == "en" else DEFAULT_VI_VOICE

        if not text:
            self.send_response(400)
            self.end_headers()
            self.wfile.write(b"Missing text")
            return

        try:
            audio_bytes = asyncio.run(synthesize_mp3(text, voice))
            if not audio_bytes:
                raise RuntimeError("Empty audio output from edge-tts")
            self.send_response(200)
            self.send_header("Content-Type", "audio/mpeg")
            self.send_header("Content-Length", str(len(audio_bytes)))
            self.end_headers()
            self.wfile.write(audio_bytes)
        except Exception as exc:
            err = str(exc).encode("utf-8", errors="ignore")
            self.send_response(502)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(err)))
            self.end_headers()
            self.wfile.write(err)


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), EdgeTtsHandler)
    print(f"Edge-TTS worker listening on http://127.0.0.1:{PORT}")
    server.serve_forever()
