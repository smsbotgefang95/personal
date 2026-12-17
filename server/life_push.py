"""Private, best-effort wakeups. Never accept a payload, topic or endpoint from a client."""
from collections import deque
import json
import os
import re
import subprocess
import threading
import time

if __package__:
    from .timer_push import Provider
else:
    from timer_push import Provider

TOPIC = "com.homehomehooray.personal.LifeEvents"
HOSTS = {"development": "api.sandbox.push.apple.com", "production": "api.push.apple.com"}
TOKEN = re.compile(r"[0-9a-f]{32,512}")
PAYLOAD = '{"aps":{"content-available":1}}'


def valid(environment, token):
    return (isinstance(environment, str) and environment in HOSTS
            and isinstance(token, str) and len(token) % 2 == 0 and bool(TOKEN.fullmatch(token)))


def send(provider, environment, token):
    if not valid(environment, token):
        raise ValueError("Invalid destination")
    # Use stdin for both credentials. Suppress curl config files, redirects and verbose output.
    now = int(time.time())
    headers = ["authorization: bearer " + provider.jwt(now), "apns-topic: " + TOPIC,
               "apns-push-type: background", "apns-priority: 5",
               "apns-expiration: " + str(now + 3600), "apns-collapse-id: refresh",
               "content-type: application/json"]
    config = ['url = "https://' + HOSTS[environment] + '/3/device/' + token + '"',
              "data-binary = " + json.dumps(PAYLOAD)]
    config.extend("header = " + json.dumps(h) for h in headers)
    response = subprocess.run(["curl", "-q", "--http2", "-s", "-m", "10", "-w", "%{http_code}",
                               "--config", "-"], input="\n".join(config).encode(), capture_output=True,
                              timeout=12, check=True).stdout
    code = int(response[-3:])
    reason = json.loads(response[:-3] or b"{}").get("reason")
    if code == 410 or reason in ("BadDeviceToken", "DeviceTokenNotForTopic"):
        return "invalid"
    if code == 200:
        return "accepted"
    if code == 429 or code >= 500:
        return "retry"
    if reason in ("TopicDisallowed", "BadTopic", "Forbidden", "InvalidProviderToken",
                  "BadEnvironmentKeyInToken", "BadCertificateEnvironment"):
        return reason
    return "rejected"


class Delivery:
    """One process. Merge bursts, cap attempts per device and recheck pairing before delivery."""
    def __init__(self):
        self.condition = threading.Condition()
        self.queue = {}
        self.attempts = {}
        self.provider = None
        self.running = False

    def enqueue(self, label, revision, lookup, finish, retry=False):
        with self.condition:
            current = self.queue.get(label)
            if not current or revision > current[1]:
                self.queue[label] = (time.monotonic() + (60 if retry else 2),
                                     revision, lookup, finish, retry)
            if not self.running:
                threading.Thread(target=self.run, daemon=True, name="LifeEventsPush").start()
                self.running = True
            self.condition.notify()

    def take(self):
        with self.condition:
            while True:
                if not self.queue:
                    self.condition.wait()
                    continue
                label = min(self.queue, key=lambda item: self.queue[item][0])
                due, revision, lookup, finish, retry = self.queue[label]
                now = time.monotonic()
                if due > now:
                    self.condition.wait(due - now)
                    continue
                history = self.attempts.setdefault(label, deque(maxlen=3))
                if len(history) == 3 and now < history[0] + 3600:
                    self.queue[label] = (history[0] + 3600, revision, lookup, finish, retry)
                    continue
                del self.queue[label]
                history.append(now)
                return label, revision, lookup, finish, retry

    def run(self):
        while True:
            label, revision, lookup, finish, retry = self.take()
            try:
                target = lookup(label)
                if not target:
                    continue
                try:
                    if self.provider is None:
                        self.provider = Provider(os.environ["APNS_KEY_PATH"], os.environ["APNS_TEAM_ID"],
                                                 os.environ["APNS_KEY_ID"])
                    result = send(self.provider, target["environment"], target["token"])
                except Exception:
                    result = "retry"
                finish(label, target, revision, result)
                if result == "retry" and not retry:
                    self.enqueue(label, revision, lookup, finish, True)
            except Exception:
                # Never log a provider response, token, key, device name or journal data.
                continue


delivery = Delivery()
