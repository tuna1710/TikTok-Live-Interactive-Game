import json
import os
import re
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytchat

WORKER_PORT = int(os.environ.get("YT_WORKER_PORT", "8002"))
GAME_SERVER_URL = os.environ.get("GAME_SERVER_URL", "http://127.0.0.1:3015")

state_lock = threading.Lock()
worker_state = {
    "video_id": "",
    "connected": False,
    "status_msg": "Waiting for YouTube Live URL / Video ID",
    "stop_event": None,
    "thread": None,
}


def extract_video_id(raw: str) -> str:
    s = (raw or "").strip()
    if not s:
        return ""
    patterns = [
        r"(?:v=|\/live\/|youtu\.be\/|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})",
        r"^([A-Za-z0-9_-]{11})$",
    ]
    for pat in patterns:
        m = re.search(pat, s)
        if m:
            return m.group(1)
    return ""


def post_event_to_game(payload: dict):
    try:
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            f"{GAME_SERVER_URL}/api/youtube/event",
            data=data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            resp.read()
    except Exception:
        pass


def run_chat_loop(video_id: str, stop_event: threading.Event):
    post_event_to_game({
        "type": "status",
        "connected": False,
        "connecting": True,
        "videoId": video_id,
        "message": f"Connecting to YouTube Live: {video_id}...",
    })
    chat = None
    try:
        chat = pytchat.create(video_id=video_id)
        with state_lock:
            worker_state["connected"] = True
            worker_state["status_msg"] = f"Connected to YouTube Live ({video_id})"
        post_event_to_game({
            "type": "status",
            "connected": True,
            "connecting": False,
            "videoId": video_id,
            "message": f"Connected to YouTube Live ({video_id})",
        })
        while not stop_event.is_set() and chat.is_alive():
            for c in chat.get().sync_items():
                if stop_event.is_set():
                    break
                author = getattr(c, "author", None)
                channel_id = getattr(author, "channelId", None) or getattr(author, "name", "yt_viewer")
                author_name = getattr(author, "name", None) or "YouTube Viewer"
                avatar = getattr(author, "imageUrl", "") or ""
                msg = getattr(c, "message", "") or ""
                ctype = getattr(c, "type", "textMessage")

                if ctype in ("superChat", "superSticker"):
                    amount_val = float(getattr(c, "amountValue", 1.0) or 1.0)
                    currency = getattr(c, "currency", "USD") or "USD"
                    amount_str = getattr(c, "amountString", "") or f"{amount_val} {currency}"
                    post_event_to_game({
                        "type": "superchat",
                        "uniqueId": channel_id,
                        "nickname": author_name,
                        "avatar": avatar,
                        "comment": msg,
                        "amountValue": amount_val,
                        "currency": currency,
                        "amountString": amount_str,
                    })
                elif msg.strip():
                    post_event_to_game({
                        "type": "chat",
                        "uniqueId": channel_id,
                        "nickname": author_name,
                        "avatar": avatar,
                        "comment": msg.strip(),
                    })
            time.sleep(0.35)
    except Exception as exc:
        err_msg = str(exc)
        with state_lock:
            worker_state["connected"] = False
            worker_state["status_msg"] = f"YouTube error: {err_msg}"
        post_event_to_game({
            "type": "status",
            "connected": False,
            "connecting": False,
            "videoId": video_id,
            "message": f"YouTube error: {err_msg}",
        })
    finally:
        if chat is not None:
            try:
                chat.terminate()
            except Exception:
                pass
        with state_lock:
            if worker_state["stop_event"] is stop_event:
                worker_state["connected"] = False
                if not worker_state["status_msg"].startswith("YouTube error"):
                    worker_state["status_msg"] = "YouTube Live stream ended or disconnected"
        post_event_to_game({
            "type": "status",
            "connected": False,
            "connecting": False,
            "videoId": video_id,
            "message": "YouTube Live disconnected",
        })


def start_stream(video_input: str):
    vid = extract_video_id(video_input)
    if not vid:
        return False, "Invalid YouTube Live URL or Video ID (expected 11-char ID)"
    with state_lock:
        if worker_state["stop_event"] is not None:
            worker_state["stop_event"].set()
        stop_event = threading.Event()
        worker_state["video_id"] = vid
        worker_state["connected"] = False
        worker_state["status_msg"] = f"Connecting to {vid}..."
        worker_state["stop_event"] = stop_event
        t = threading.Thread(target=run_chat_loop, args=(vid, stop_event), daemon=True)
        worker_state["thread"] = t
        t.start()
    return True, f"Connecting to YouTube Live: {vid}"


def stop_stream():
    with state_lock:
        if worker_state["stop_event"] is not None:
            worker_state["stop_event"].set()
            worker_state["stop_event"] = None
        worker_state["connected"] = False
        worker_state["status_msg"] = "Disconnected"


class YtWorkerHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def _send_json(self, code: int, obj: dict):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/status" or self.path == "/health":
            with state_lock:
                self._send_json(200, {
                    "ok": True,
                    "videoId": worker_state["video_id"],
                    "connected": worker_state["connected"],
                    "statusMsg": worker_state["status_msg"],
                })
            return
        self._send_json(404, {"ok": False})

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            body = {}

        if self.path == "/connect":
            video_input = str(body.get("videoInput") or body.get("channel") or "").strip()
            ok, msg = start_stream(video_input)
            self._send_json(200 if ok else 400, {"ok": ok, "message": msg, "videoId": worker_state["video_id"]})
            return

        if self.path == "/disconnect":
            stop_stream()
            self._send_json(200, {"ok": True, "message": "Disconnected YouTube Live chat"})
            return

        self._send_json(404, {"ok": False})


if __name__ == "__main__":
    initial_vid = os.environ.get("YOUTUBE_VIDEO_ID", "").strip()
    if initial_vid:
        start_stream(initial_vid)
    srv = ThreadingHTTPServer(("127.0.0.1", WORKER_PORT), YtWorkerHandler)
    print(f"YouTube Live Chat worker listening on http://127.0.0.1:{WORKER_PORT}")
    srv.serve_forever()
