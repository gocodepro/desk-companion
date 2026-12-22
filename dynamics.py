"""Estimate sustained musical energy from Windows app peak levels only."""
from collections import deque
from pathlib import Path
import sys
import threading
import time
import media

_result = (None, None, 0)


class Dynamics:
    def __init__(self):
        self.samples = deque(maxlen=100)
        self.peaks = deque(maxlen=14)
        self.mode = "carefree"
        self.pending = None
        self.since = 0
        self.last = 0

    def update(self, level, now):
        self.samples.append(level)
        mean = sum(self.samples) / len(self.samples)
        if level > max(.015, mean * 1.18, self.last * 1.25):
            if not self.peaks or now-self.peaks[-1] > .26:
                self.peaks.append(now)
        self.last = level
        while self.peaks and now-self.peaks[0] > 5:
            self.peaks.popleft()
        if len(self.samples) < 60 or max(self.samples) < .002:
            return None
        count = len(self.peaks)
        candidate = "energetic" if count >= 8 and mean > .035 else (
            "calm" if count <= 3 or mean < .025 else "carefree")
        if candidate != self.pending:
            self.pending, self.since = candidate, now
        elif now-self.since >= 2:
            self.mode = candidate
        return self.mode


def monitor():
    global _result
    sys.path.insert(0, str(Path(__file__).parent / ".audio-lib"))
    try:
        import comtypes
        from pycaw.pycaw import AudioUtilities, IAudioMeterInformation
    except (ImportError, OSError):
        return
    comtypes.CoInitialize()
    token = None
    meters = []
    refresh = 0
    while True:
        items = media.current()
        item = items[0] if items else {}
        if item.get("state") != "Playing":
            token = None
            meters = []
            _result = (None, None, 0)
            time.sleep(.5)
            continue
        now = time.monotonic()
        if token != item["token"]:
            token, dynamics, refresh = item["token"], Dynamics(), 0
        if now >= refresh:
            refresh = now + 5
            meters = []
            try:
                sessions = AudioUtilities.GetAllSessions()
            except Exception:
                sessions = []
            for session in sessions:
                try:
                    process = session.Process
                    if process and process.name().lower() == item.get("player", "spotify.exe"):
                        meters.append(session._ctl.QueryInterface(IAudioMeterInformation))
                except Exception:
                    continue
        try:
            peak = max(m.GetPeakValue() for m in meters) if meters else 0
            _result = (token, dynamics.update(peak, now), now)
        except (OSError, comtypes.COMError):
            meters = []
        time.sleep(.05 if meters else .5)


def snapshot():
    items = media.current()
    if not items:
        return items
    item = items[0].copy()
    item.pop("player", None)
    token, mood, stamp = _result
    if token == item["token"] and mood and time.monotonic()-stamp < 2:
        item["mood"] = mood
    return [item]


def start():
    threading.Thread(target=monitor, daemon=True).start()
