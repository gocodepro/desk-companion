"""Read Windows media sessions without blocking phone requests."""
import json
import queue
from pathlib import Path
import subprocess
import threading
import time

_snapshot = (0, None)
_commands = queue.Queue(maxsize=1)


def control(action, token):
    items = current()
    if not items or items[0]["token"] != token:
        return False
    result = queue.Queue()
    try:
        _commands.put_nowait((action + "/" + token, result, time.monotonic() + 2))
        return result.get(timeout=5)
    except (queue.Full, queue.Empty):
        return False


def current():
    updated, items = _snapshot
    return items if time.monotonic() - updated < 8 else None


def monitor():
    global _snapshot
    command = ["powershell.exe", "-NoProfile", "-NonInteractive", "-File",
               str(Path(__file__).with_name("media.ps1"))]
    while True:
        try:
            with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                  text=True, encoding="utf-8", creationflags=subprocess.CREATE_NO_WINDOW) as reader:
                pending = None
                while True:
                    reader.stdin.write((pending[0] if pending else "read") + "\n")
                    reader.stdin.flush()
                    response = json.loads(reader.stdout.readline())
                    if pending:
                        pending[1].put(response["ok"])
                        pending = None
                        time.sleep(.25)
                        continue
                    item = response["item"]
                    _snapshot = time.monotonic(), [item] if item else []
                    try:
                        pending = _commands.get(timeout=2)
                        if pending[2] < time.monotonic():
                            pending = None
                    except queue.Empty:
                        pass
        except (OSError, ValueError) as error:
            print("Windows media unavailable:", error, flush=True)
            _snapshot = (0, None)
            time.sleep(10)


def start():
    threading.Thread(target=monitor, daemon=True).start()

