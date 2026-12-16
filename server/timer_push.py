"""Single API process. Coalesce saves and always deliver the latest committed timer."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import threading
import time

TOPIC = "com.homehomehooray.personal.TimeTracker.push-type.liveactivity"


def encoded(value):
    return base64.urlsafe_b64encode(value).rstrip(b"=")


def compact(obj):
    return json.dumps(obj, separators=(",", ":")).encode()


class Provider:
    def __init__(self, path, team, kid):
        from cryptography.hazmat.primitives.serialization import load_pem_private_key
        if not all(re.fullmatch("[A-Z0-9]{10}", v) for v in (team, kid)):
            raise ValueError("Invalid APNs identifiers")
        self.key = load_pem_private_key(Path(path).read_bytes(), password=None)
        if self.key.curve.name != "secp256r1":
            raise ValueError("Expected P-256")
        self.team, self.kid, self.issued = team, kid, 0

    def jwt(self, now):
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import ec, utils
        if now - self.issued >= 3000:
            data = encoded(compact({"alg": "ES256", "kid": self.kid})) + b"." + encoded(
                compact({"iss": self.team, "iat": now}))
            r, s = utils.decode_dss_signature(self.key.sign(data, ec.ECDSA(hashes.SHA256())))
            self.token = (data + b"." + encoded(r.to_bytes(32, "big") + s.to_bytes(32, "big"))).decode()
            self.issued = now
        return self.token

    def __call__(self, environment, token, aps):
        host = "api.sandbox.push.apple.com" if environment == "sandbox" else "api.push.apple.com"
        # Tokens and private task labels must never appear in argv or logs.
        body = compact({"aps": aps})
        if len(body) > 4096:
            raise ValueError("Oversized Live Activity")
        headers = ["authorization: bearer " + self.jwt(int(time.time())), "apns-topic: " + TOPIC,
                   "apns-push-type: liveactivity", "apns-priority: 10", "apns-expiration: 0",
                   "content-type: application/json"]
        config = ['url = "https://' + host + '/3/device/' + token + '"',
                  'data-binary = ' + json.dumps(body.decode())]
        config.extend('header = "' + h + '"' for h in headers)
        response = subprocess.run(["curl", "-q", "--http2", "-s", "-m", "10", "-w", "%{http_code}",
                                   "--config", "-"], input="\n".join(config).encode(), capture_output=True,
                                  timeout=12, check=True).stdout
        status = int(response[-3:])
        if status == 200:
            return "ok"
        reason = json.loads(response[:-3] or b"{}").get("reason")
        print("Timer APNs status", status, flush=True)
        return "invalid" if status == 410 or reason in ("BadDeviceToken", "DeviceTokenNotForTopic") else "retry"


def content(snapshot):
    entry = snapshot["activeEntry"]
    if not entry:
        return None
    from datetime import datetime
    identity = entry["listId"] + "|||" + entry["taskId"]
    task = {"id": base64.b64encode(hashlib.sha256(identity.encode()).digest()).decode(),
            "isFavorite": False}
    for field in ("taskName", "listName"):
        task[field] = entry[field].encode()[:128].decode(errors="ignore")
    # Swift JSONDecoder's default Date epoch is 2001-01-01 UTC.
    start = datetime.fromisoformat(entry["start"].replace("Z", "+00:00")).timestamp() - 978307200
    return {"task": task, "start": start, "revision": snapshot["revision"], "isDemo": False}


class Delivery:
    def __init__(self, path, save, snapshot, send, key):
        self.path, self.save, self.snapshot, self.send = path, save, snapshot, send
        self.lock, self.wake = threading.Lock(), threading.Event()
        self.devices = {}
        if path.exists():
            self.devices = json.loads(path.read_text())
        self.scope = hashlib.sha256(key.encode()).hexdigest()

    def register(self, data):
        device = data.get("device", "")
        if not re.fullmatch("[0-9a-f-]{36}", device):
            raise ValueError
        remove = data["action"] == "unregisterPush"
        if remove:
            if set(data) != {"device", "action"}:
                raise ValueError
        else:
            if data.get("environment") not in ("sandbox", "production") or set(data) - {
                    "device", "environment", "action", "startToken", "activityToken"}:
                raise ValueError
            tokens = [data[k] for k in ("startToken", "activityToken") if k in data]
            if not tokens or not all(re.fullmatch("(?:[0-9a-f]{2}){16,512}", t) for t in tokens):
                raise ValueError
        with self.lock:
            devices = self.devices.copy()
            old = devices.pop(device, {})
            if not remove:
                row = {**data, "scope": self.scope}
                if old.get("scope") == self.scope and old.get("environment") == data["environment"]:
                    for field in ("last", "timestamp", "started"):
                        if field in old:
                            row[field] = old[field]
                devices[device] = row
            self.save(self.path, devices)
            self.devices = devices
        self.wake.set()

    def deliver(self, device, row, current, now):
        if row["scope"] != self.scope:
            return
        previous = row.get("last")
        token = row.get("activityToken")
        if token:
            if previous == current and previous is not None:
                return
            event = "update" if current else "end"
        elif current and row.get("startToken") and row.get("started") != current["start"]:
            event, token = "start", row["startToken"]
        else:
            return
        if now <= row.get("timestamp", 0):
            self.wake.set()
            return
        state = current or previous or {"task": {"id": "", "taskName": "Stopped", "listName": "",
                                                "isFavorite": False}, "revision": "ended", "isDemo": False,
                                       "start": now - 978307200}
        aps = {"timestamp": now, "event": event, "content-state": state}
        if event == "start":
            aps.update({"attributes-type": "TimerAttributes", "attributes": {},
                        "alert": {"title": "Time Tracker", "body": "Timer started"}})
        if event == "end":
            aps["dismissal-date"] = now - 1
        else:
            aps["stale-date"] = now + 900
        result = self.send(row["environment"], token, aps)
        if result == "retry":
            return
        with self.lock:
            if self.devices.get(device) is not row:
                self.wake.set()
                return
            updated = dict(row, timestamp=now)
            if result == "invalid":
                updated.pop("startToken" if event == "start" else "activityToken", None)
                self.wake.set()
            elif event == "end":
                for field in ("activityToken", "last", "started"):
                    updated.pop(field, None)
            else:
                updated["started"] = current["start"]
                if event == "update":
                    updated["last"] = current
            devices = {**self.devices, device: updated}
            self.save(self.path, devices)
            self.devices = devices

    def run(self):
        while True:
            self.wake.clear()
            try:
                with self.lock:
                    rows = list(self.devices.items())
                for device, row in rows:
                    try:
                        self.deliver(device, row, content(self.snapshot()), int(time.time()))
                    except Exception as exc:
                        print("Timer push failed:", type(exc).__name__, flush=True)
            finally:
                self.wake.wait(30)
                time.sleep(1)


def setup(path, save, snapshot, key):
    if not key or not os.getenv("APNS_KEY_PATH"):
        return None
    provider = Provider(os.environ["APNS_KEY_PATH"], os.environ["APNS_TEAM_ID"], os.environ["APNS_KEY_ID"])
    worker = Delivery(path.with_name("timer-push.json"), save, snapshot, provider, key)
    threading.Thread(target=worker.run, daemon=True).start()
    return worker
