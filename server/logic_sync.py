"""Private, revision-checked storage for the logic practice page."""

import base64
from datetime import date
import hmac
import json
import re
import uuid


ENDPOINT = "/api/logic/progress"
MAX_BODY = 512 * 1024
LESSONS = {str(n) for n in range(1, 29)}
CHOICES = {f"{n}.{i}": 3 for n in LESSONS for i in range(3)}
CHOICES.update({f"c{i}": 2 for i in range(16)})
DRILL_CHECKS = {f"c{i}" for i in range(16, 42)}
MIXED_CHECKS = {f"c{i}" for i in range(42, 76)}
CHOICES.update(dict.fromkeys(DRILL_CHECKS | MIXED_CHECKS, 2))
SKILL_ITEMS = {f"s{kind}.{i}" for kind in range(3) for i in range(28)}
CHOICES.update(dict.fromkeys(SKILL_ITEMS, 3))
TITLES = set("""
    今日五题 随机练习 推理判断 找漏洞 学追问 改说法 判断推理 错题复习 再试一次
    否定前件 肯定后件 中项不周延 偷换概念 窃取论题 虚假假设 稻草人谬误 误用传统
    以暴易暴 民主谬误 对人不对事 压制理性 滥用专家意见 质的量化 以出身论英雄
    止于分析 简化主义 分类错误 混淆视听 以笑饰非 以泪掩过 无力反驳不算证明
    两难陷阱 以先后论因果 情感误导 功利误导 避免结论 简化推理
""".split())
DRILL_TITLES = {
    "drill-0": "逻辑基本规律",
    "drill-1": "演绎推理规则",
    "drill-2": "论证与证据",
    "drill-identity": "同一律",
    "drill-contradiction": "矛盾律（不矛盾律）",
    "drill-excluded": "排中律",
    "drill-reason": "莱布尼茨与充足理由律",
    "drill-conditional": "充分条件与必要条件",
    "drill-syllogism": "三段论的中项周延",
    "drill-alternatives": "选言推理与选项穷尽",
    "drill-scope": "量词与适用范围",
    "drill-premise": "前提的可靠性",
    "drill-support": "举证责任与独立依据",
    "drill-relevance": "论据的相关性",
    "drill-weight": "证据强度与结论分寸",
    "drill-fairness": "一致的证据标准",
    "drill-whole": "分析与综合",
    "drill-cause": "因果推断",
    "drill-value": "事实与价值判断",
    "drill-criteria": "分类标准与衡量指标",
}
MISTAKE_TITLES = {
    slot.replace("drill-", "mistakes-", 1): title + "错题"
    for slot, title in DRILL_TITLES.items()
}
MISTAKE_TITLES["mistakes-all"] = "错题复习"
FIXED_TITLES = {**DRILL_TITLES, **MISTAKE_TITLES}


def _check(condition):
    if not condition:
        raise ValueError


def _fields(value, names, *, optional=()):
    _check(isinstance(value, dict) and value.keys() - set(optional) == set(names.split()))


def _number(value, low=0, high=2**53 - 1):
    # JSON booleans are not valid counters or choice indices.
    _check(type(value) is int and low <= value <= high)


def _identifier(value):
    _check(isinstance(value, str) and re.fullmatch("[a-f0-9]{32}", value))


def _date(value):
    _check(isinstance(value, str) and date.fromisoformat(value).isoformat() == value)


def _run(slot, run):
    _fields(run, "id title day index items at")
    _identifier(run["id"])
    if slot in ("daily", "practice"):
        _check(isinstance(run["title"], str) and run["title"] in TITLES)
    else:
        _check(slot in FIXED_TITLES and run["title"] == FIXED_TITLES[slot])
    _date(run["day"])
    _number(run["at"])
    items = run["items"]
    _check(isinstance(items, list) and 1 <= len(items) <= len(CHOICES))
    _number(run["index"], 0, len(items))
    seen = set()
    for item in items:
        _fields(item, "key order selected")
        key, order = item["key"], item["order"]
        _check(isinstance(key, str) and key in CHOICES and key not in seen)
        seen.add(key)
        _check(isinstance(order, list) and len(order) == CHOICES[key])
        _check(all(type(i) is int for i in order) and sorted(order) == list(range(CHOICES[key])))
        if item["selected"] is not None:
            _number(item["selected"], 0, CHOICES[key] - 1)


def _validate(data):
    # No arbitrary text, local notes, or additional fields at any depth.
    _fields(data, "progress days runs marks clock recent", optional=("learned",))
    _check(all(isinstance(data[key], dict) for key in ("progress", "days", "runs", "clock")))
    _check(isinstance(data["recent"], list) and len(data["recent"]) <= 128)
    for entry in data["recent"]:
        _check(isinstance(entry, list) and len(entry) == 2)
        _identifier(entry[0])
        _number(entry[1], 0, len(CHOICES) - 1)
    for key, p in data["progress"].items():
        _check(key in CHOICES)
        _fields(p, "total correct level wrong last selected due at")
        _number(p["total"], 1)
        _number(p["correct"], 0, p["total"])
        _number(p["level"], 0, 3)
        _check(type(p["wrong"]) is bool)
        _date(p["last"])
        _number(p["selected"], 0, CHOICES[key] - 1)
        _date(p["due"])
        _number(p["at"])
    for day, count in data["days"].items():
        _date(day)
        _number(count, 1)
    for slot, run in data["runs"].items():
        _run(slot, run)
    for marks in (data["marks"], data.get("learned", {})):
        _check(isinstance(marks, dict))
        for key, mark in marks.items():
            _check(key in LESSONS)
            _fields(mark, "value at")
            _check(type(mark["value"]) is bool)
            _number(mark["at"])
    for device, seq in data["clock"].items():
        _identifier(device)
        _number(seq, 1)


def parse_json(raw):
    """Decode UTF-8 without silently accepting duplicate JSON fields."""
    def unique(pairs):
        obj = dict(pairs)
        _check(len(obj) == len(pairs))
        return obj

    return json.loads(raw.decode("utf-8"), object_pairs_hook=unique)


def _load(path):
    try:
        with path.open("rb") as stream:
            # atomic_write uses indented JSON, so allow extra whitespace on disk.
            raw = stream.read(4 * MAX_BODY + 1)
    except FileNotFoundError:
        return {"revision": None, "data": None}
    _check(len(raw) <= 4 * MAX_BODY)
    stored = parse_json(raw)
    _fields(stored, "revision data")
    _identifier(stored["revision"])
    _validate(stored["data"])
    return stored


def authorized(headers, secret):
    """The paired logic clients send a derived bearer token, never the root key."""
    if not secret or not secret.strip():
        return False
    signature = hmac.digest(secret.encode("utf-8"), b"personal/logic/v1/sync", "sha256")
    expected = b"Bearer " + base64.urlsafe_b64encode(signature).rstrip(b"=")
    auth = headers.get_all("Authorization", [])
    return len(auth) == 1 and hmac.compare_digest(auth[0].encode("utf-8"), expected)


def handle(handler, path, secret, lock, atomic_write):
    # Handler.send_json always sets Cache-Control: no-store.
    def error(status, reason):
        handler.close_connection = True
        return handler.send_json(status, {"error": reason}, cors=False)

    if handler.path != ENDPOINT:
        return error(400, "invalid_path")
    if handler.command not in ("GET", "POST"):
        return error(405, "method_not_allowed")
    if not secret or not secret.strip():
        return error(503, "sync_unavailable")
    headers = handler.headers
    if not authorized(headers, secret):
        return error(401, "authorization_required")
    supports_drills = headers.get_all("X-Logic-Drills", []) == ["1"]
    supports_mistakes = supports_drills and headers.get_all("X-Logic-Mistakes", []) == ["1"]
    supports_checks = supports_mistakes and headers.get_all("X-Logic-Checks", []) == ["2"]
    supports_skills = supports_checks and headers.get_all("X-Logic-Skills", []) == ["1"]
    hidden = set() if supports_skills else SKILL_ITEMS
    if not supports_checks:
        hidden = hidden | MIXED_CHECKS

    def uses_hidden_items(run):
        return any(item["key"] in hidden for item in run["items"])

    def supports_run(slot, run):
        # A resumed run looks up every question. Never return a partial or
        # renumbered run, even for a slot the client already knows.
        if uses_hidden_items(run):
            return False
        if slot in MISTAKE_TITLES:
            return supports_mistakes
        if supports_drills:
            return True
        return slot not in DRILL_TITLES and all(item["key"] not in DRILL_CHECKS for item in run["items"])

    incoming = None
    if handler.command == "POST":
        if len(headers.get_all("Content-Type", [])) != 1 or headers.get_content_type() != "application/json":
            return error(415, "json_required")
        try:
            length, = headers.get_all("Content-Length", [])
            _check(re.fullmatch("[0-9]+", length) and "Transfer-Encoding" not in headers)
            size = int(length)
            if size > MAX_BODY:
                return error(413, "payload_too_large")
            raw = handler.rfile.read(size)
            _check(len(raw) == size)
            incoming = parse_json(raw)
            _fields(incoming, "baseRevision data")
            if incoming["baseRevision"] is not None:
                _identifier(incoming["baseRevision"])
            _validate(incoming["data"])
            if hidden:
                _check(hidden.isdisjoint(incoming["data"]["progress"]))
                _check(not any(uses_hidden_items(run) for run in incoming["data"]["runs"].values()))
        except (ValueError, RecursionError, OSError):
            return error(400, "invalid_payload")

    status = 200
    try:
        with lock:
            current = _load(path)
            # Restore fields omitted by older clients before comparing a retry
            # with the committed document. Only an explicit false clears a mark.
            if incoming and current["data"]:
                data = incoming["data"]
                if "learned" in current["data"]:
                    data["learned"] = {**current["data"]["learned"], **data.get("learned", {})}
                if hidden:
                    for key, row in current["data"]["progress"].items():
                        if key in hidden:
                            data["progress"][key] = row
                    for slot, run in current["data"]["runs"].items():
                        if not supports_run(slot, run):
                            data["runs"].setdefault(slot, run)
            if incoming and incoming["data"] != current["data"]:
                if incoming["baseRevision"] != current["revision"]:
                    status = 409
                else:
                    current = {"revision": uuid.uuid4().hex, "data": incoming["data"]}
                    atomic_write(path, current)
    except (OSError, ValueError, RecursionError):
        return error(503, "sync_unavailable")
    # GET, successful POST, and revision conflicts use the same projection.
    if hidden and current["data"]:
        data = current["data"]
        visible = {k: v for k, v in data["runs"].items() if supports_run(k, v)}
        progress = {k: v for k, v in data["progress"].items() if k not in hidden}
        current = {**current, "data": {**data, "runs": visible, "progress": progress}}
    return handler.send_json(status, current, cors=False)
