"""Watch only the event header of new local Codex session records."""
from pathlib import Path
import re
import threading
import time

ROOT = Path.home() / ".codex" / "sessions"
HEADER = re.compile(rb'^\{"timestamp":"[^"]+",(?:"ordinal":\d+,)?"type":"event_msg","payload":\{"type":"(task_started|task_complete|task_failed|turn_aborted)"[,}]')
changed = threading.Condition()
latest = 0
revision = 0
running = set()
failed = False


def scan(root, offsets, initial=False):
    events = []
    for path in root.rglob("rollout-*.jsonl"):
        try:
            size = path.stat().st_size
            if initial:
                offsets[path] = size
                continue
            offset = offsets.get(path, 0)
            if offset == size:
                continue
            with path.open("rb") as stream:
                stream.seek(offset if offset < size else 0)
                while stream.tell() < size:
                    header = stream.readline(160)
                    chunk = header
                    while chunk and not chunk.endswith(b"\n"):
                        chunk = stream.readline(65536)
                    if not chunk:
                        break
                    match = HEADER.match(header)
                    if match:
                        events.append((path, match[1]))
                    offsets[path] = stream.tell()
        except OSError:
            continue
    return events


def publish(events):
    global latest, revision, failed
    with changed:
        for path, event in events:
            revision += 1
            failed = event in (b"task_failed", b"turn_aborted")
            if event == b"task_started":
                running.add(path)
            else:
                running.discard(path)
                if event == b"task_complete":
                    latest = int(time.time()*1000)
        changed.notify_all()


def watch():
    offsets = {}
    scan(ROOT, offsets, initial=True)
    while True:
        time.sleep(.7)
        events = scan(ROOT, offsets)
        if events:
            publish(events)


def start():
    threading.Thread(target=watch, daemon=True).start()


def wait(previous):
    with changed:
        if previous == str(revision):
            changed.wait(timeout=20)
        return dict(completed=latest, recent=time.time()*1000-latest < 60000,
                    revision=revision, working=bool(running), failed=failed)
