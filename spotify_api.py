"""Spotify Web API for the companion. Only the PC handles authorization."""
import base64
import hashlib
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import threading
import time
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen
import webbrowser
import media

STORE = Path(os.environ["LOCALAPPDATA"]) / "Companion" / "spotify.dpapi"
REDIRECT = "http://127.0.0.1:8766/callback"
ACCOUNT = "https://accounts.spotify.com"
API = "https://api.spotify.com/v1/me"
CONNECT = "Run connect-spotify.cmd on the PC."
LOCK = threading.Lock()
PLAY_LOCK = threading.Lock()


class Problem(Exception):
    pass


def request(req):
    try:
        with urlopen(req, timeout=7) as response:
            return json.loads(response.read() or b"{}")
    except HTTPError as error:
        messages = {400: "Spotify rejected the request. Check your app settings.",
                    401: CONNECT, 403: "Check Spotify Premium and app access.",
                    404: "No active Spotify device.",
                    429: "Spotify is busy. Try again later."}
        raise Problem(messages.get(error.code, "Spotify is unavailable.")) from error
    except (OSError, ValueError) as error:
        raise Problem("Cannot reach Spotify. Check your internet connection.") from error


def exchange(**fields):
    return request(Request(ACCOUNT + "/api/token", data=urlencode(fields).encode()))


def store(client, refresh):
    import win32crypt
    payload = json.dumps([client, refresh]).encode()
    STORE.parent.mkdir(parents=True, exist_ok=True)
    temp = STORE.with_suffix(".tmp")
    temp.write_bytes(win32crypt.CryptProtectData(payload, "Companion", None, None, None, 1))
    temp.replace(STORE)


def connect(client):
    import win32crypt
    if not re.fullmatch(r"[a-zA-Z0-9]{32}", client):
        raise Problem("Enter the 32-character public Client ID from your Spotify app.")
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    state = secrets.token_urlsafe(32)
    params = dict(response_type="code", redirect_uri=REDIRECT, client_id=client, state=state,
                  code_challenge=challenge, code_challenge_method="S256",
                  scope="user-top-read user-modify-playback-state")
    result = {}

    class Callback(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            url = urlsplit(self.path)
            query = parse_qs(url.query)
            if url.path != "/callback" or query.get("state") != [state]:
                self.send_error(400)
                return
            result["code"] = query.get("code", [None])[0]
            self.send_response(200)
            self.send_header("Content-Type", "text/plain")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(b"Return to the companion setup window. You may close this tab.")

    with HTTPServer(("127.0.0.1", 8766), Callback) as listener:
        listener.timeout = 1
        deadline = time.monotonic() + 240
        webbrowser.open(ACCOUNT + "/authorize?" + urlencode(params))
        while not result and time.monotonic() < deadline:
            listener.handle_request()
    if not result.get("code"):
        raise Problem("Authorization cancelled or timed out.")
    tokens = exchange(client_id=client, code=result["code"], redirect_uri=REDIRECT,
                      grant_type="authorization_code", code_verifier=verifier)
    store(client, tokens["refresh_token"])


def desktop_closed():
    try:
        import psutil
        return not any((p.info["name"] or "").lower() == "spotify.exe"
                       for p in psutil.process_iter(["name"], ad_value=""))
    except (ImportError, OSError):
        return False


def launch_track(track):
    # Only accept a Spotify ID from the server's top-track list.
    if not re.fullmatch(r"[A-Za-z0-9]{22}", track["id"]):
        raise Problem("Invalid Spotify track.")
    try:
        os.startfile("spotify:track:" + track["id"] + ":play")
    except OSError as error:
        raise Problem("Install Spotify on the laptop and sign in.") from error

    # Windows publishes the session asynchronously. Do not issue a second
    # playback command if confirmation is delayed or another device is active.
    for _ in range(30):
        for item in media.current() or []:
            if (item.get("source") == "Spotify" and item.get("state") == "Playing"
                    and item.get("title", "").casefold() == track["title"].casefold()):
                return
        time.sleep(.5)
    raise Problem("Playback unconfirmed. Check Spotify on the laptop and sign in if prompted.")


class Spotify:
    def __init__(self):
        self.reset()

    def reset(self):
        self.version = None
        self.token = None
        self.expires = self.retry = self.updated = 0
        self.tracks = []
        self.error = ""

    def authorize(self):
        try:
            version = STORE.stat().st_mtime_ns
        except OSError:
            self.reset()
            raise Problem(CONNECT)
        if version != self.version:
            self.reset()
            self.version = version
        if self.token and time.monotonic() < self.expires:
            return
        try:
            import win32crypt
            client, refresh = json.loads(win32crypt.CryptUnprotectData(STORE.read_bytes(), None, None, None, 1)[1])
        except Exception as error:
            raise Problem(CONNECT) from error
        try:
            tokens = exchange(client_id=client, refresh_token=refresh, grant_type="refresh_token")
        except Problem as error:
            if getattr(error.__cause__, "code", None) in (400, 401):
                self.reset()
                raise Problem(CONNECT) from error
            raise
        if tokens.get("refresh_token"):
            store(client, tokens["refresh_token"])
            self.version = STORE.stat().st_mtime_ns
        self.token = tokens["access_token"]
        self.expires = time.monotonic() + tokens["expires_in"] - 60

    def api(self, path, data=None):
        headers = {"Authorization": "Bearer " + self.token}
        if data is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(data).encode()
        try:
            return request(Request(API + path, data=data, headers=headers, method="PUT" if data else "GET"))
        except Problem as error:
            if getattr(error.__cause__, "code", None) == 401:
                self.reset()
            raise

    def top(self):
        with LOCK:
            now = time.monotonic()
            try:
                self.authorize()
                if now >= self.retry:
                    items = self.api("/top/tracks?limit=20&time_range=medium_term")["items"]
                    tracks = []
                    for item in items[:20]:
                        if not item.get("id") or item.get("is_playable") is False:
                            continue
                        images = item.get("album", {}).get("images", [])
                        tracks.append(dict(id=item["id"], title=item["name"],
                                           artist=", ".join(a["name"] for a in item["artists"]),
                                           image=images[-1]["url"] if images else ""))
                    self.tracks = tracks
                    self.updated = now
                    self.retry = now + 1800
                    self.error = "" if tracks else "No top tracks yet. Listen on Spotify first."
            except Problem as error:
                self.error = str(error)
                self.retry = now + 60
                if now - self.updated > 86400:
                    self.tracks = []
            return {"tracks": self.tracks, "message": self.error}

    def play(self, track_id):
        if not PLAY_LOCK.acquire(blocking=False):
            raise Problem("Spotify is starting. Try again shortly.")
        try:
            with LOCK:
                self.authorize()
                track = next((t for t in self.tracks if t["id"] == track_id), None)
                if track is None:
                    raise Problem("Track list changed. Refresh the companion.")
                if not desktop_closed():
                    try:
                        self.api("/player/play", {"uris": ["spotify:track:" + track_id]})
                        return
                    except Problem as error:
                        if getattr(error.__cause__, "code", None) != 404:
                            raise
            launch_track(track)
        finally:
            PLAY_LOCK.release()


player = Spotify()

if __name__ == "__main__":
    print("Register this redirect URI in your Spotify Web API app:", REDIRECT)
    print("https://developer.spotify.com/dashboard")
    client = input("Paste your public Client ID (never the secret): ").strip()
    try:
        connect(client)
        print("Spotify connected. Refresh the companion on your phone.")
    except ImportError:
        print("Install Windows support with python -m pip install pywin32")
    except (Problem, OSError) as error:
        print("Setup failed:", error)
