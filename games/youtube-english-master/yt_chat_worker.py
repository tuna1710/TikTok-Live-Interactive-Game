import json
import os
import re
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytchat

PORT = int(os.environ.get("YT_WORKER_PORT", "8002"))
GAME_PORT = int(os.environ.get("PORT", "3015"))
GAME_EVENT_URL = f"http://127.0.0.1:{GAME_PORT}/api/yt-event"

state_lock = threading.Lock()
worker_state = {
    "video_id": "",
    "connected": False,
    "status": "Waiting for YouTube Live URL / Video ID",
    "generation": 0,
}


def extract_video_id(raw: str) -> str:
    s = (raw or "").strip()
    if not s:
        return ""
    patterns = [
        r"(?:v=|\/live\/|\/shorts\/|youtu\.be\/)([A-Za-z0-9_-]{11})",
        r"^([A-Za-z0-9_-]{11})$",
    ]
    for pat in patterns:
        m = re.search(pat, s)
        if m:
            return m.group(1)
    return s


def post_to_game(payload: dict):
    try:
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            GAME_EVENT_URL,
            data=data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=3) as resp:
            resp.read()
    except Exception:
        pass


def chat_loop(video_id: str, gen_id: int):
    while True:
        with state_lock:
            if worker_state["generation"] != gen_id:
                return
        chat = None
        try:
            with state_lock:
                worker_state["status"] = f"Connecting to YouTube Live ({video_id})..."
                worker_state["connected"] = False
            post_to_game({"type": "status", "connected": False, "videoId": video_id, "message": worker_state["status"]})

            chat = pytchat.create(video_id=video_id)
            with state_lock:
                if worker_state["generation"] != gen_id:
                    chat.terminate()
                    return
                worker_state["connected"] = True
                worker_state["status"] = f"Connected to YouTube Live ({video_id})"
            post_to_game({"type": "status", "connected": True, "videoId": video_id, "message": worker_state["status"]})

            while chat.is_alive():
                with state_lock:
                    if worker_state["generation"] != gen_id:
                        chat.terminate()
                        return
                for c in chat.get().sync_items():
                    author = c.author
                    unique_id = getattr(author, "channelId", None) or getattr(author, "name", "viewer")
                    nickname = getattr(author, "name", "Viewer")
                    avatar = getattr(author, "imageUrl", "")
                    msg = (getattr(c, "message", "") or "").strip()

                    if msg:
                        post_to_game({
                            "type": "chat",
                            "uniqueId": unique_id,
                            "nickname": nickname,
                            "avatar": avatar,
                            "comment": msg,
                        })

                    amount_val = getattr(c, "amountValue", 0) or 0
                    if amount_val > 0 or getattr(c, "type", "") in ("superChat", "superSticker"):
                        currency = getattr(c, "currency", "USD") or "USD"
                        amount_str = getattr(c, "amountString", f"{amount_val} {currency}")
                        diamonds = max(10, int(round(float(amount_val) * 10))) if amount_val else 20
                        post_to_game({
                            "type": "gift",
                            "uniqueId": unique_id,
                            "nickname": nickname,
                            "avatar": avatar,
                            "giftName": f"Super Chat ({amount_str})",
                            "diamondCount": diamonds,
                            "repeatCount": 1,
                        })
                time.sleep(0.3)

            with state_lock:
                worker_state["connected"] = False
                worker_state["status"] = f"YouTube Live chat ended or unavailable ({video_id})"
            post_to_game({"type": "status", "connected": False, "videoId": video_id, "message": worker_state["status"]})
            time.sleep(5)
        except Exception as exc:
            with state_lock:
                worker_state["connected"] = False
                worker_state["status"] = f"YouTube chat error: {str(exc)[:120]}"
            post_to_game({"type": "status", "connected": False, "videoId": video_id, "message": worker_state["status"]})
            time.sleep(5)
        finally:
            if chat is not None:
                try:
                    chat.terminate()
                except Exception:
                    pass


def start_video(raw_input: str):
    vid = extract_video_id(raw_input)
    with state_lock:
        worker_state["generation"] += 1
        gen_id = worker_state["generation"]
        worker_state["video_id"] = vid
        worker_state["connected"] = False
        worker_state["status"] = f"Starting YouTube chat reader for {vid}" if vid else "Waiting for YouTube Live URL / Video ID"
    if vid:
        t = threading.Thread(target=chat_loop, args=(vid, gen_id), daemon=True)
        t.start()
    return vid


class WorkerHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def do_GET(self):
        if self.path == "/health":
            with state_lock:
                body = json.dumps({"ok": True, **worker_state}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        if self.path == "/set-video":
            length = int(self.headers.get("Content-Length", "0") or 0)
            raw = self.rfile.read(length) if length > 0 else b"{}"
            try:
                data = json.loads(raw.decode("utf-8"))
            except Exception:
                data = {}
            vid = start_video(data.get("videoUrl") or data.get("videoId") or "")
            body = json.dumps({"ok": True, "videoId": vid}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(404)
        self.end_headers()


if __name__ == "__main__":
    initial_vid = os.environ.get("YOUTUBE_VIDEO_ID", "").strip()
    if initial_vid:
        start_video(initial_vid)
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), WorkerHandler)
    print(f"YouTube Chat Worker listening on http://127.0.0.1:{PORT}")
    srv.serve_forever()
