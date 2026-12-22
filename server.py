from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import connection
import secrets
import os
import time
import threading
from http.cookies import SimpleCookie, CookieError
import argparse
import json
import media
import dynamics
import volume
import completion
import spotify_api

WEB = Path(__file__).parent / "web"
FILES = {
    "/hello.gif": ("hello.gif", "image/gif"),
    "/volume.js": ("volume.js", "application/javascript"),
    "/motion.js": ("motion.js", "application/javascript"),
    "/emotions.js": ("emotions.js", "application/javascript"),
    "/selector.js": ("selector.js", "application/javascript"),
    "/selector.css": ("selector.css", "text/css"),
    "/": ("index.html", "text/html"),
    "/style.css": ("style.css", "text/css"),
    "/eyes.js": ("eyes.js", "application/javascript"),
    "/media.js": ("media.js", "application/javascript"),
    "/app.js": ("app.js", "application/javascript"),
}


class Companion(BaseHTTPRequestHandler):
    def pair(self):
        origin = "http://%s:%s" % self.connection.getsockname()[:2]
        if self.headers.get("Origin") != origin:
            self.send_error(403)
            return
        with self.server.pair_lock:
            now = time.monotonic()
            if now < self.server.retry_at:
                self.send_error(429)
                return
            code = self.headers.get("X-Pair", "")
            if not code.isascii() or not secrets.compare_digest(code, self.server.code):
                self.server.retry_at = now + 3
                self.send_error(403)
                return
            self.server.code = new_code()
        self.send_response(204)
        self.send_header("Set-Cookie", "companion=" + self.server.device_key +
                         "; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def private_path(self):
        path = self.path.partition("?")[0]
        prefix = self.server.prefix
        if hasattr(self.server, "device_key"):
            cookie = SimpleCookie()
            try:
                cookie.load(self.headers.get("Cookie", ""))
            except (CookieError, ValueError):
                pass
            key = cookie.get("companion")
            if not path.startswith(prefix + "/") and key and key.value.isascii() and secrets.compare_digest(key.value, self.server.device_key):
                return path
            if path == "/" and self.command == "GET":
                self.respond((WEB / "pair.html").read_bytes(), "text/html")
                return None
        if not path.startswith(prefix + "/"):
            self.send_error(404)
            return None
        return path[len(prefix):]

    def do_POST(self):
        if self.path == "/pair" and hasattr(self.server, "device_key"):
            return self.pair()
        path = self.private_path()
        if path is None:
            return
        action = {"/api/play": "play", "/api/pause": "pause",
                  "/api/previous": "previous", "/api/next": "next"}.get(path)
        origin = "http://%s:%s" % self.connection.getsockname()[:2]
        if self.headers.get("Origin") != origin:
            self.send_error(403)
            return
        if path == "/api/volume":
            raw = self.headers.get("X-Volume", "")
            if not (1 <= len(raw) <= 3 and raw.isascii() and raw.isdecimal() and int(raw) <= 100):
                self.send_error(400)
                return
            result = volume.level(int(raw))
            self.respond(json.dumps(result).encode(), "application/json", 200 if result else 503)
            return
        if path == "/api/spotify/play":
            try:
                spotify_api.player.play(self.headers.get("X-Track"))
            except spotify_api.Problem as error:
                self.respond(json.dumps({"message": str(error)}).encode(), "application/json", 409)
                return
            self.send_response(204)
            self.end_headers()
            return
        if not action:
            self.send_error(404)
            return
        ok = media.control(action, self.headers.get("X-Session"))
        self.send_response(204 if ok else 409)
        self.end_headers()

    def do_GET(self):
        path = self.private_path()
        if path is None:
            return
        if path == "/api/spotify/top":
            body = json.dumps(spotify_api.player.top()).encode()
            mime = "application/json"
        elif path == "/api/status":
            body = json.dumps({"connected": True, "media": dynamics.snapshot(), "volume": volume.level()}).encode()
            mime = "application/json"
        elif path == "/api/completion":
            event = completion.wait(self.headers.get("X-Last-Completion"))
            body = json.dumps(event).encode()
            mime = "application/json"
        elif path in FILES:
            name, mime = FILES[path]
            body = (WEB / name).read_bytes()
        else:
            self.send_error(404)
            return
        self.respond(body, mime)

    def respond(self, body, mime, status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime if mime.startswith("image/") else mime + "; charset=utf-8")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except ConnectionError:
            # The phone may leave the page while a long poll is pending.
            pass

    def log_message(self, *args):
        # Avoid logging the private URL.
        pass


def new_code():
    code = "%06d" % secrets.randbelow(1000000)
    print("Pair a new browser with code:", code, flush=True)
    return code


def configure_pairing(server):
    keyfile = Path(os.environ["LOCALAPPDATA"]) / "Companion" / "phone.key"
    keyfile.parent.mkdir(parents=True, exist_ok=True)
    if not keyfile.exists():
        keyfile.write_text(secrets.token_hex(32), encoding="ascii")
    server.device_key = keyfile.read_text(encoding="ascii").strip()
    if len(server.device_key) != 64 or not server.device_key.isalnum():
        raise ValueError("Invalid phone.key")
    server.pair_lock = threading.Lock()
    server.retry_at = 0
    server.code = new_code()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=("wifi", "hotspot", "usb"), required=True)
    parser.add_argument("--address", help="Require this exact address on the selected adapter")
    args = parser.parse_args()
    try:
        host = args.address or connection.wait(args.mode)
        if host not in connection.addresses(args.mode):
            parser.error("Selected adapter address unavailable. Reconnect and restart.")
        with ThreadingHTTPServer((host, 8765), Companion) as server:
            server.prefix = "/" + secrets.token_hex(8)
            configure_pairing(server)
            media.start()
            dynamics.start()
            completion.start()
            print(f"Open on Android: http://{host}:8765/", flush=True)
            print("Press Ctrl+C to stop.", flush=True)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
