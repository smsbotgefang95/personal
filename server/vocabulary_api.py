#!/usr/bin/env python3
"""Small same-origin API for shared personal site data."""

import base64
import calendar
import hashlib
import hmac
import http.client
import json
import os
import re
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import unicodedata
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from difflib import SequenceMatcher
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo


DEFAULT_PAYLOAD = {"labels": {}, "meanings": {}, "updatedAt": None}
DEFAULT_TIME_ENTRIES_PAYLOAD = {"entries": [], "activeEntry": None, "taskOverrides": {}, "taskMerges": {}, "deletedEntryKeys": [], "updatedAt": None}
DEFAULT_URINE_LOG_PAYLOAD = {"entries": [], "updatedAt": None}
DEFAULT_WATER_LOG_PAYLOAD = {"entries": [], "updatedAt": None}
DEFAULT_SMART_SHOPPING_PAYLOAD = {"itemEdits": {}, "itemAdds": {}, "customBrandOptions": [], "itemPurchases": {}, "itemRemovals": {}, "itemRestorations": {}, "itemMoves": {}, "priceHistory": {}, "updatedAt": None}
DEFAULT_LEARNING_ENGLISH_CUSTOM_PAYLOAD = {"vocabulary": [], "sentences": [], "chunks": [], "dialogues": [], "dailyNotes": [], "updatedAt": None}
TIME_ENTRIES_MAX_BODY_BYTES = 16 * 1024 * 1024
DEFAULT_QUESTION_PROGRESS = {
    "1": "review",
    "27": "learned",
    "28": "learned",
    "42": "review",
    "50": "learning",
    "68": "tolearn",
    "69": "tolearn",
    "91": "tolearn",
    "92": "tolearn",
    "93": "tolearn",
    "99": "review",
}
DEFAULT_QUESTION_PROGRESS_PAYLOAD = {"progress": DEFAULT_QUESTION_PROGRESS, "updatedAt": None}
QUESTION_STATUSES = {"tolearn", "learning", "review", "learned"}
QUESTION_PROGRESS_LOCK = threading.Lock()
LOGIC_PROGRESS_PATH = "/api/logic/progress"
LOGIC_OPEN_PATH = "/api/logic/open"
LOGIC_PROGRESS_LOCK = threading.Lock()
WORD_PROGRESS_PATH = "/api/citizenship/word-progress"
WORD_PROGRESS_LOCK = threading.Lock()
WORD_PROGRESS_MAX_BYTES = 64 * 1024
WORD_STATUSES = QUESTION_STATUSES | {"auto"}
STUDY_DECK_PATH = Path(__file__).resolve().parents[1] / "ios/Citizenship/Resources/citizenship.json"
timer_delivery = None
TIME_ENTRIES_LOCK = threading.Lock()
TIME_TRACKER_PATH = "/api/time-entries/tracker"
TIME_HISTORY_PATH = TIME_TRACKER_PATH + "/history"
URINE_LOG_LOCK = threading.Lock()
WATER_LOG_LOCK = threading.Lock()
KPI_DAY_PATH = "/api/kpi-day"
KPI_CHOICES = {"workout", "stretch", "footbath", "massage", "sleepOnTime"}
KPI_BINARY = {"badMood", "wakeOnTime", "sleepTracked"}
KPI_MAXIMUMS = {"sleepScore": 100, "minutesAwake": 1440, "nightUrination": 999, "water": 99999}
KPI_REASONS = {"moodReason", "workoutNotes", "lateSleepReason"}
KPI_FIELDS = KPI_CHOICES | KPI_BINARY | KPI_MAXIMUMS.keys() | KPI_REASONS | {"stopWaterTime"}
KPI_SHEET_FIELDS = KPI_FIELDS - {"sleepTracked"}


def env_path(name, default):
    return Path(os.environ.get(name, default)).expanduser()


DATA_PATH = env_path("VOCAB_DATA_PATH", "~/personal-data/vocabulary-overrides.json")
PUBLIC_PATH = os.environ.get("VOCAB_PUBLIC_PATH")
PUBLIC_PATH = Path(PUBLIC_PATH).expanduser() if PUBLIC_PATH else None
REPO_DIR = env_path("VOCAB_REPO_DIR", "~/personal")
REPO_DATA_PATH = REPO_DIR / "data" / "vocabulary-overrides.json"
ADMIN_KEY = os.environ.get("VOCAB_ADMIN_KEY", "")
TRAVEL_ADMIN_KEY = os.environ.get("TRAVEL_ADMIN_KEY", ADMIN_KEY).strip()
TRAVEL_PATH = "/api/traveling"
TRAVEL_NOTES_PATH = TRAVEL_PATH + "/notes"
TRAVEL_PATHS = (TRAVEL_PATH, TRAVEL_NOTES_PATH)
BOOKS_PATHS = ("/api/books", "/api/books/assist", "/api/books/session")
LIFE_JOURNAL_PATH = "/api/life-journal"
TRAVEL_NOTE_DATES = frozenset(f"2027-04-{day}" for day in range(12, 24))
TRAVEL_NOTE_MAX_BYTES = 16 * 1024
TRAVEL_NOTE_POST_MAX_BYTES = 200 * 1024  # Two fully JSON-escaped note values.
TRAVEL_DATA_PATH = env_path("TRAVEL_DATA_PATH", "~/personal-data/traveling-italy-2027.json")
TRAVEL_MAX_BYTES = 512 * 1024
TRAVEL_POST_MAX_BYTES = 1600 * 1024  # Base, previous attempt, latest trip and v2 envelope.
TRAVEL_LOCK = threading.Lock()
GIT_SYNC = os.environ.get("VOCAB_GIT_SYNC", "1") != "0"
TIME_ENTRIES_DATA_PATH = env_path("TIME_ENTRIES_DATA_PATH", "~/personal-data/time-entries.json")
TIME_ENTRIES_ADMIN_KEY = os.environ.get("TIME_ENTRIES_ADMIN_KEY", ADMIN_KEY)
LOGIC_PROGRESS_DATA_PATH = env_path("LOGIC_PROGRESS_DATA_PATH", "~/personal-data/logic-progress.json")
URINE_LOG_DATA_PATH = env_path("URINE_LOG_DATA_PATH", "~/personal-data/urine-log.json")
URINE_LOG_ADMIN_KEY = os.environ.get("URINE_LOG_ADMIN_KEY", TIME_ENTRIES_ADMIN_KEY or ADMIN_KEY)
WATER_LOG_DATA_PATH = env_path("WATER_LOG_DATA_PATH", "~/personal-data/water-log.json")
WATER_LOG_ADMIN_KEY = os.environ.get("WATER_LOG_ADMIN_KEY", TIME_ENTRIES_ADMIN_KEY or ADMIN_KEY)
KPI_API_URL = os.environ.get("KPI_API_URL", "https://script.google.com/macros/s/AKfycbx3Jg4yrFCInTSYfRMfyS1FJO6JDPFcMrlOSDgsCFMpVGjjPY4OWd9zTYj5QqAZimA/exec")
TIME_TASK_CATALOG_PATH = env_path("TIME_TASK_CATALOG_PATH", str(REPO_DIR / "data" / "time-task-catalog.json"))
SMART_SHOPPING_DATA_PATH = env_path("SMART_SHOPPING_DATA_PATH", "~/personal-data/smart-shopping.json")
SMART_SHOPPING_ADMIN_KEY = os.environ.get("SMART_SHOPPING_ADMIN_KEY", ADMIN_KEY)
QUESTION_PROGRESS_DATA_PATH = env_path("QUESTION_PROGRESS_DATA_PATH", "~/personal-data/question-progress.json")
WORD_PROGRESS_DATA_PATH = env_path("WORD_PROGRESS_DATA_PATH", "~/personal-data/word-progress.json")
LEARNING_ENGLISH_CUSTOM_DATA_PATH = env_path("LEARNING_ENGLISH_CUSTOM_DATA_PATH", "~/personal-data/learning-english-custom.json")
LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH = os.environ.get("LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH")
LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH = Path(LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH).expanduser() if LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH else None
LEARNING_ENGLISH_CUSTOM_REPO_DATA_PATH = REPO_DIR / "data" / "learning-english-custom.json"
LEARNING_ENGLISH_CUSTOM_ADMIN_KEY = os.environ.get("LEARNING_ENGLISH_CUSTOM_ADMIN_KEY", ADMIN_KEY)
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")
OPENAI_VOCAB_MODEL = os.environ.get("OPENAI_VOCAB_MODEL", "gpt-4o-mini")
PERSONAL_TIME_ZONE = ZoneInfo("America/New_York")


def clean_map(value):
    if not isinstance(value, dict):
        return {}
    cleaned = {}
    for key, item in value.items():
        if not isinstance(key, str) or not isinstance(item, str):
            continue
        key = key.strip().lower()
        item = item.strip()
        if key and item:
            cleaned[key] = item[:240]
    return cleaned


VOCAB_THEMES = {
    "",
    "color",
    "family",
    "body",
    "food",
    "time",
    "country",
    "place",
    "nature",
    "number",
    "feeling",
    "holiday",
    "clothes",
    "furniture",
    "sports",
    "appliance",
}
VOCAB_PREFIXES = {"none", "re", "un", "in", "im", "il", "ir", "dis", "pre", "pro", "over", "under", "mis", "non", "de", "en", "em", "out", "sub", "super", "trans"}
VOCAB_SUFFIXES = {"none", "s", "ed", "ly", "er", "est", "tion", "ment", "ness", "able", "ful", "less"}
VOCAB_ROOTS = {"form", "ject", "duce", "fact", "act", "sect", "sign", "port"}
VOCAB_SYLLABLES = {"", "open", "closed", "silent_e", "vowel_team", "r_controlled", "consonant_le"}
VOCAB_VOWEL_TEAMS = {"ai", "ay", "ea", "ee", "ei", "ey", "ie", "oa", "oe", "oi", "oy", "oo", "ou", "ow", "ue", "ui"}
VOCAB_IPA_SOUNDS = {"iː", "i", "ɪ", "e", "æ", "ɑː", "ɒ", "ɔː", "ʊ", "uː", "ʌ", "ɜː", "ə", "eɪ", "aɪ", "ɔɪ", "əʊ", "aʊ", "ɪə", "eə", "ʊə", "p", "b", "t", "d", "k", "ɡ", "g", "f", "v", "θ", "ð", "s", "z", "ʃ", "ʒ", "h", "tʃ", "dʒ", "m", "n", "ŋ", "l", "r", "j", "w"}


def clean_vocab_text(value, limit=240):
    if value is None:
        return ""
    if not isinstance(value, str):
        value = str(value)
    return " ".join(value.strip().split())[:limit]


def clean_vocab_word(value):
    word = clean_vocab_text(value, 80)
    return word if 1 <= len(word) <= 80 else ""


def clean_vocab_choice(value, allowed, fallback):
    item = clean_vocab_text(value, 40).lower()
    return item if item in allowed else fallback


def clean_vocab_list(value, allowed):
    if not isinstance(value, list):
        value = []
    cleaned = []
    seen = set()
    for item in value[:12]:
        item = clean_vocab_text(item, 40).lower()
        if item and item in allowed and item not in seen:
            seen.add(item)
            cleaned.append(item)
    return cleaned


def clean_vocab_vowel_team_sounds(value, teams):
    if not isinstance(value, dict):
        return {}
    allowed_teams = set(teams)
    cleaned = {}
    for team, sound in value.items():
        team = clean_vocab_text(team, 12).lower()
        sound = clean_vocab_text(sound, 12).replace("oʊ", "əʊ")
        if team in allowed_teams and sound in VOCAB_IPA_SOUNDS:
            cleaned[team] = "ɡ" if sound == "g" else sound
    return cleaned


def clean_learning_id(value, fallback):
    item = clean_vocab_text(value, 120).lower()
    cleaned = "".join(ch if ch.isalnum() else "-" for ch in item).strip("-")
    while "--" in cleaned:
        cleaned = cleaned.replace("--", "-")
    return cleaned[:120] or fallback


def split_words(value):
    if isinstance(value, list):
        items = value
    else:
        items = str(value or "").replace("-", " ").split()
    cleaned = []
    seen = set()
    for item in items[:12]:
        word = clean_vocab_text(item, 40).lower().strip(".,!?;:\"'()[]{}")
        if word and word not in seen:
            seen.add(word)
            cleaned.append(word)
    return cleaned


def clean_autofill_item(value, requested_word):
    if not isinstance(value, dict):
        value = {}
    word = clean_vocab_word(value.get("word")) or requested_word
    vowel_teams = clean_vocab_list(value.get("vowelTeams"), VOCAB_VOWEL_TEAMS)
    return {
        "word": word,
        "chinese": clean_vocab_text(value.get("chinese"), 160),
        "scenario": "custom",
        "partOfSpeech": clean_vocab_text(value.get("partOfSpeech"), 80) or "custom word",
        "pronunciation": clean_vocab_text(value.get("pronunciation"), 120),
        "example": clean_vocab_text(value.get("example"), 220),
        "theme": clean_vocab_choice(value.get("theme"), VOCAB_THEMES, ""),
        "isCompound": bool(value.get("isCompound")) if isinstance(value.get("isCompound"), bool) else (" " in word),
        "prefix": clean_vocab_choice(value.get("prefix"), VOCAB_PREFIXES, "none"),
        "suffix": clean_vocab_choice(value.get("suffix"), VOCAB_SUFFIXES, "none"),
        "roots": clean_vocab_list(value.get("roots"), VOCAB_ROOTS),
        "syllableType": clean_vocab_choice(value.get("syllableType"), VOCAB_SYLLABLES, ""),
        "vowelTeams": vowel_teams,
        "vowelTeamSounds": clean_vocab_vowel_team_sounds(value.get("vowelTeamSounds"), vowel_teams),
        "ipa": clean_vocab_text(value.get("ipa"), 120),
        "isCustom": True,
        "rank": "Custom",
    }


def clean_custom_sentence(value, idx=0):
    if not isinstance(value, dict):
        value = {}
    english = clean_vocab_text(value.get("english") or value.get("sentence"), 220)
    if not english:
        return None
    return {
        "id": clean_learning_id(value.get("id"), f"custom-sentence-{idx + 1}"),
        "scenario": "learning",
        "english": english,
        "chinese": clean_vocab_text(value.get("chinese"), 220),
        "pronunciation": clean_vocab_text(value.get("pronunciation"), 160),
        "usage": clean_vocab_text(value.get("usage"), 260) or "Use this to practice a custom vocabulary word.",
        "isCustom": True,
    }


def clean_custom_chunk(value, idx=0, word=""):
    if not isinstance(value, dict):
        value = {}
    phrase = clean_vocab_text(value.get("phrase") or value.get("chunk"), 120)
    if not phrase:
        return None
    chunk_type = clean_vocab_text(value.get("type"), 40)
    if chunk_type not in {"collocation", "idiom", "phrasal-verb", "fixed-expression", "cliche", "sentence-frame", "functional-chunk", "noun-phrase", "compound-chunk"}:
        chunk_type = "collocation"
    words = split_words(value.get("words"))
    if not words and word:
        words = split_words(word)
    return {
        "id": clean_learning_id(value.get("id"), f"custom-chunk-{idx + 1}"),
        "phrase": phrase,
        "chinese": clean_vocab_text(value.get("chinese"), 160),
        "pronunciation": clean_vocab_text(value.get("pronunciation"), 120),
        "words": words,
        "type": chunk_type,
        "isCustom": True,
    }


def clean_custom_dialogue(value, idx=0):
    if not isinstance(value, dict):
        value = {}
    title = clean_vocab_text(value.get("title"), 120) or "Custom practice"
    incoming_lines = value.get("lines") if isinstance(value.get("lines"), list) else []
    lines = []
    for line_idx, line in enumerate(incoming_lines[:8]):
        if not isinstance(line, dict):
            continue
        english = clean_vocab_text(line.get("english"), 220)
        if not english:
            continue
        lines.append({
            "speaker": clean_vocab_text(line.get("speaker"), 20) or ("A" if line_idx % 2 == 0 else "B"),
            "english": english,
            "chinese": clean_vocab_text(line.get("chinese"), 220),
            "pronunciation": clean_vocab_text(line.get("pronunciation"), 160),
        })
    if not lines:
        return None
    return {
        "id": clean_learning_id(value.get("id"), f"custom-dialogue-{idx + 1}"),
        "scenario": "learning",
        "title": title,
        "chineseTitle": clean_vocab_text(value.get("chineseTitle"), 120) or "自定义练习",
        "context": clean_vocab_text(value.get("context"), 240) or "Custom vocabulary practice.",
        "lines": lines,
        "isCustom": True,
    }


def clean_daily_note(value, idx=0):
    if not isinstance(value, dict):
        return None
    note_id = clean_learning_id(value.get("id"), f"daily-note-{idx + 1}")
    date_value = clean_vocab_text(value.get("date"), 10)
    try:
        datetime.strptime(date_value, "%Y-%m-%d")
    except ValueError:
        return None
    try:
        week = int(value.get("week"))
    except (TypeError, ValueError):
        return None
    if not 1 <= week <= 999:
        return None
    title = clean_vocab_text(value.get("title"), 160) or "Class notes"
    content = value.get("content", "")
    if not isinstance(content, str):
        content = str(content or "")
    content = content.replace("\r\n", "\n").replace("\r", "\n").strip()[:10000]
    return {
        "id": note_id,
        "date": date_value,
        "week": week,
        "title": title,
        "content": content,
        "updatedAt": clean_vocab_text(value.get("updatedAt"), 40),
    }


def clean_learning_english_custom_payload(value):
    if not isinstance(value, dict):
        value = {}
    vocabulary = []
    seen_words = set()
    incoming_vocabulary = value.get("vocabulary", [])
    if not isinstance(incoming_vocabulary, list):
        incoming_vocabulary = []
    for item in incoming_vocabulary[:1000]:
        requested_word = clean_vocab_word(item.get("word")) if isinstance(item, dict) else ""
        cleaned = clean_autofill_item(item, requested_word)
        key = cleaned["word"].casefold()
        if key and key not in seen_words:
            seen_words.add(key)
            vocabulary.append(cleaned)
    sentences = []
    seen_sentences = set()
    for idx, item in enumerate(value.get("sentences", []) if isinstance(value.get("sentences"), list) else []):
        cleaned = clean_custom_sentence(item, idx)
        key = cleaned["english"].casefold() if cleaned else ""
        if key and key not in seen_sentences:
            seen_sentences.add(key)
            sentences.append(cleaned)
    chunks = []
    seen_chunks = set()
    for idx, item in enumerate(value.get("chunks", []) if isinstance(value.get("chunks"), list) else []):
        cleaned = clean_custom_chunk(item, idx)
        key = cleaned["phrase"].casefold() if cleaned else ""
        if key and key not in seen_chunks:
            seen_chunks.add(key)
            chunks.append(cleaned)
    dialogues = []
    seen_dialogues = set()
    for idx, item in enumerate(value.get("dialogues", []) if isinstance(value.get("dialogues"), list) else []):
        cleaned = clean_custom_dialogue(item, idx)
        key = cleaned["id"] if cleaned else ""
        if key and key not in seen_dialogues:
            seen_dialogues.add(key)
            dialogues.append(cleaned)
    daily_notes = []
    seen_note_ids = set()
    for idx, item in enumerate(value.get("dailyNotes", []) if isinstance(value.get("dailyNotes"), list) else []):
        cleaned = clean_daily_note(item, idx)
        key = cleaned["id"] if cleaned else ""
        if key and key not in seen_note_ids:
            seen_note_ids.add(key)
            daily_notes.append(cleaned)
    return {
        "vocabulary": vocabulary,
        "sentences": sentences,
        "chunks": chunks,
        "dialogues": dialogues,
        # The request body is already bounded in do_POST. Keep every valid
        # note in that bounded payload so new entries do not disappear when
        # the collection grows beyond an arbitrary count.
        "dailyNotes": daily_notes,
        "updatedAt": value.get("updatedAt"),
    }


def clean_autofill_package(value, requested_word):
    if not isinstance(value, dict):
        value = {}
    item_source = value.get("item") if isinstance(value.get("item"), dict) else value
    item = clean_autofill_item(item_source, requested_word)
    sentences = []
    for idx, sentence in enumerate(value.get("sentences", []) if isinstance(value.get("sentences"), list) else []):
        cleaned = clean_custom_sentence(sentence, idx)
        if cleaned:
            cleaned["id"] = clean_learning_id(cleaned["id"], f"custom-{item['word']}-sentence-{idx + 1}")
            sentences.append(cleaned)
    chunks = []
    for idx, chunk in enumerate(value.get("chunks", []) if isinstance(value.get("chunks"), list) else []):
        cleaned = clean_custom_chunk(chunk, idx, item["word"])
        if cleaned:
            cleaned["id"] = clean_learning_id(cleaned["id"], f"custom-{item['word']}-chunk-{idx + 1}")
            chunks.append(cleaned)
    dialogues = []
    for idx, dialogue in enumerate(value.get("dialogues", []) if isinstance(value.get("dialogues"), list) else []):
        cleaned = clean_custom_dialogue(dialogue, idx)
        if cleaned:
            cleaned["id"] = clean_learning_id(cleaned["id"], f"custom-{item['word']}-dialogue-{idx + 1}")
            dialogues.append(cleaned)
    return {"item": item, "sentences": sentences[:3], "chunks": chunks[:4], "dialogues": dialogues[:1]}


def extract_json_object(text):
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:].strip()
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("No JSON object in model response")
    return json.loads(text[start : end + 1])


def openai_vocabulary_autofill(word):
    if not OPENAI_API_KEY:
        return None, "openai_key_missing"
    schema_hint = {
        "word": word,
        "chinese": "简体中文释义",
        "scenario": "custom",
        "partOfSpeech": "noun / verb / adjective / adverb / phrase / etc.",
        "pronunciation": "plain beginner-friendly pronunciation hint",
        "example": "short simple English example sentence",
        "theme": "one of: color, family, body, food, time, country, place, nature, number, feeling, holiday, clothes, furniture, sports, appliance, or empty string",
        "isCompound": False,
        "prefix": "one of known prefixes or none",
        "suffix": "one of known suffixes or none",
        "roots": ["only known roots: form, ject, duce, fact, act, sect, sign, port"],
        "syllableType": "open, closed, silent_e, vowel_team, r_controlled, consonant_le, or empty string",
        "vowelTeams": ["known vowel teams appearing in the word"],
        "vowelTeamSounds": {"ea": "iː"},
        "ipa": "IPA without slash marks",
        "isCustom": True,
        "rank": "Custom",
    }
    package_hint = {
        "item": schema_hint,
        "chunks": [
            {
                "phrase": f"use {word}",
                "chinese": "简体中文释义",
                "pronunciation": "plain beginner-friendly pronunciation hint",
                "words": ["use", word],
                "type": "collocation",
            }
        ],
        "sentences": [
            {
                "english": f"I can use {word} in a sentence.",
                "chinese": "简体中文句子翻译",
                "pronunciation": "plain beginner-friendly pronunciation hint",
                "usage": "short learner-facing usage note",
            }
        ],
        "dialogues": [
            {
                "title": f"Practice {word}",
                "chineseTitle": "练习词汇",
                "context": "short beginner practice conversation",
                "lines": [
                    {"speaker": "A", "english": f"What does {word} mean?", "chinese": "简体中文翻译", "pronunciation": "plain pronunciation hint"},
                    {"speaker": "B", "english": f"It means {word}.", "chinese": "简体中文翻译", "pronunciation": "plain pronunciation hint"},
                ],
            }
        ],
    }
    prompt = (
        "Return only valid JSON for an English learner custom practice package. "
        "Use simple beginner-friendly English. Use Simplified Chinese for chinese and chineseTitle. "
        "Do not wrap the JSON in markdown. Fill every field. "
        "If a field is not applicable, use an empty string, empty array, empty object, false, none, or Custom as appropriate. "
        "The top-level JSON must have item, chunks, sentences, and dialogues. "
        "item is the vocabulary card. chunks must contain 2 to 4 useful chunks using the word. "
        "sentences must contain 2 to 3 short example sentences using the word. "
        "dialogues must contain exactly 1 short beginner dialogue with 2 to 4 lines using the word naturally. "
        "Allowed chunk types: collocation, idiom, phrasal-verb, fixed-expression, cliche, sentence-frame, functional-chunk, noun-phrase, compound-chunk. "
        f"Allowed prefixes: {sorted(VOCAB_PREFIXES)}. "
        f"Allowed suffixes: {sorted(VOCAB_SUFFIXES)}. "
        f"Allowed roots: {sorted(VOCAB_ROOTS)}. "
        f"Allowed themes: {sorted(VOCAB_THEMES)}. "
        f"Allowed vowel teams: {sorted(VOCAB_VOWEL_TEAMS)}. "
        f"Schema example: {json.dumps(package_hint, ensure_ascii=False)}. "
        f"Word or phrase: {word}"
    )
    payload = {
        "model": OPENAI_VOCAB_MODEL,
        "messages": [
            {"role": "system", "content": "You are a careful English vocabulary assistant that returns strict JSON only."},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
    }
    request = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {OPENAI_API_KEY}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            body = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:1000]
        return None, f"openai_http_{exc.code}: {detail}"
    except Exception as exc:
        return None, f"openai_request_failed: {exc}"
    try:
        content = body["choices"][0]["message"]["content"]
        return extract_json_object(content), None
    except Exception as exc:
        return None, f"openai_parse_failed: {exc}"


def load_payload():
    try:
        with DATA_PATH.open("r", encoding="utf-8") as handle:
            payload = json.load(handle)
    except (FileNotFoundError, json.JSONDecodeError):
        payload = DEFAULT_PAYLOAD.copy()
    return {
        "labels": clean_map(payload.get("labels")),
        "meanings": clean_map(payload.get("meanings")),
        "updatedAt": payload.get("updatedAt"),
    }


def clean_time_text(value, limit=240):
    if value is None:
        return ""
    if not isinstance(value, str):
        value = str(value)
    return value.strip()[:limit]


def clean_time_int(value):
    try:
        number = int(value)
    except (TypeError, ValueError):
        return 0
    return max(0, number)


def clean_due_date(value):
    value = clean_time_text(value, 10)
    if not value:
        return ""
    parts = value.split("-")
    if len(parts) != 3:
        return ""
    year, month, day = parts
    if len(year) != 4 or len(month) != 2 or len(day) != 2:
        return ""
    if not (year.isdigit() and month.isdigit() and day.isdigit()):
        return ""
    if not (1 <= int(month) <= 12 and 1 <= int(day) <= 31):
        return ""
    return value


def clean_due_time(value):
    value = clean_time_text(value, 20)
    if not value:
        return ""
    parts = value.split(":")
    if len(parts) != 2:
        return ""
    hour, minute = parts[0], parts[1]
    if not (hour.isdigit() and minute.isdigit()):
        return ""
    hour_number = int(hour)
    minute_number = int(minute)
    if not (0 <= hour_number <= 23 and 0 <= minute_number <= 59):
        return ""
    return f"{hour_number:02d}:{minute_number:02d}"


def clean_recurrence(value):
    value = clean_time_text(value, 20).lower()
    return value if value in {"none", "daily", "weekly", "monthly", "yearly", "custom"} else "none"


def clean_task_overrides(value):
    if not isinstance(value, dict):
        return {}
    overrides = {}
    for key, item in list(value.items())[:5000]:
        key = clean_time_text(key, 260)
        if "|||" not in key or not isinstance(item, dict):
            continue
        recurrence = clean_recurrence(item.get("recurrence"))
        override = {
            "dueDate": clean_due_date(item.get("dueDate")),
            "dueDateManaged": item.get("dueDateManaged") is True,
            "dueTime": clean_due_time(item.get("dueTime")),
            "dueDateEditedAt": clean_time_text(item.get("dueDateEditedAt"), 40),
            "dueDateManualHold": clean_due_date(item.get("dueDateManualHold")),
            "status": "done" if item.get("status") == "done" else "todo",
            "recurrence": recurrence,
            "recurringText": clean_time_text(item.get("recurringText"), 120) if recurrence == "custom" else "",
            "taskOrder": clean_time_text(item.get("taskOrder"), 80),
            "autoDoneDate": clean_due_date(item.get("autoDoneDate")),
            "privateTask": item.get("privateTask") is True,
            "notes": clean_time_text(item.get("notes"), 4000),
            "updatedAt": clean_time_text(item.get("updatedAt"), 40),
        }
        metadata_fields_present = False
        for field, max_length in {
            "listId": 80,
            "taskName": 240,
            "department": 160,
            "priority": 80,
            "section": 160,
            "taskCategory": 120,
            "taskType": 80,
        }.items():
            if field in item:
                metadata_fields_present = True
                override[field] = clean_time_text(item.get(field), max_length)
        if (
            override["dueDate"]
            or override["dueDateManaged"]
            or override["dueTime"]
            or override["dueDateEditedAt"]
            or override["dueDateManualHold"]
            or override["status"] == "done"
            or override["recurrence"] != "none"
            or override["recurringText"]
            or override["taskOrder"]
            or override["autoDoneDate"]
            or override["privateTask"]
            or override["notes"]
            or metadata_fields_present
        ):
            overrides[key] = override
        elif item.get("dueDate") == "" or item.get("dueTime") == "" or item.get("dueDateManualHold") == "" or item.get("taskOrder") == "" or item.get("notes") == "":
            overrides[key] = override
    return overrides


def clean_task_merges(value):
    if not isinstance(value, dict):
        return {}
    merges = {}
    for key, item in list(value.items())[:5000]:
        key = clean_time_text(key, 260)
        if "|||" not in key or not isinstance(item, dict):
            continue
        target_key = clean_time_text(item.get("targetKey"), 260)
        if "|||" not in target_key:
            continue
        target_parts = target_key.split("|||", 1)
        target_list_id = clean_time_text(item.get("targetListId"), 80) or target_parts[0]
        target_task_id = clean_time_text(item.get("targetTaskId"), 160) or target_parts[1]
        task_name = clean_time_text(item.get("taskName"), 240)
        if key == target_key and not task_name:
            continue
        merges[key] = {
            "targetKey": target_key,
            "targetListId": target_list_id,
            "targetTaskId": target_task_id,
            "taskName": task_name,
            "updatedAt": clean_time_text(item.get("updatedAt"), 40),
        }
    return merges


def clean_deleted_time_entry_keys(value):
    if not isinstance(value, list):
        return []
    cleaned = []
    seen = set()
    for item in value[:10000]:
        item = str(item).strip()[:320]
        if not item or item in seen:
            continue
        seen.add(item)
        cleaned.append(item)
    return cleaned


def clean_time_entry(value, require_stop=False):
    if not isinstance(value, dict):
        return None
    entry = {
        "id": clean_time_text(value.get("id"), 120),
        "sourceType": "native",
        "start": clean_time_text(value.get("start"), 40),
        "deskSessionStart": clean_time_text(value.get("deskSessionStart"), 40),
        "stop": clean_time_text(value.get("stop"), 40),
        "durationMs": clean_time_int(value.get("durationMs")),
        "listId": clean_time_text(value.get("listId"), 80),
        "listName": clean_time_text(value.get("listName"), 120),
        "taskId": clean_time_text(value.get("taskId"), 160),
        "taskName": clean_time_text(value.get("taskName"), 240),
        "department": clean_time_text(value.get("department"), 160),
        "priority": clean_time_text(value.get("priority"), 80),
        "section": clean_time_text(value.get("section"), 160),
        "taskCategory": clean_time_text(value.get("taskCategory"), 160),
        "taskType": clean_time_text(value.get("taskType"), 80),
        "dueDate": clean_time_text(value.get("dueDate"), 40),
        "dueDateText": clean_time_text(value.get("dueDateText"), 80),
        "dueTime": clean_due_time(value.get("dueTime")),
        "startDate": clean_time_text(value.get("startDate"), 40),
        "startDateText": clean_time_text(value.get("startDateText"), 80),
        "recurring": bool(value.get("recurring")),
        "recurringText": clean_time_text(value.get("recurringText"), 120),
        "alarmMuted": bool(value.get("alarmMuted")),
        "taskOrder": clean_time_text(value.get("taskOrder"), 80),
        "notes": clean_time_text(value.get("notes"), 4000),
        "createdAt": clean_time_text(value.get("createdAt"), 40),
        "updatedAt": clean_time_text(value.get("updatedAt"), 40),
    }
    if not entry["id"] or not entry["start"] or not entry["taskName"] or not entry["listId"]:
        return None
    if require_stop and (not entry["stop"] or entry["durationMs"] <= 0):
        return None
    if not entry["listName"]:
        entry["listName"] = entry["listId"]
    if not entry["taskId"]:
        entry["taskId"] = entry["id"]
    return entry


def clean_time_entries_payload(value):
    if not isinstance(value, dict):
        value = {}
    incoming_entries = value.get("entries", [])
    if not isinstance(incoming_entries, list):
        incoming_entries = []
    entries = []
    seen = set()
    for item in incoming_entries:
        entry = clean_time_entry(item, require_stop=True)
        if not entry or entry["id"] in seen:
            continue
        seen.add(entry["id"])
        entries.append(entry)
    active_entry = clean_time_entry(value.get("activeEntry"), require_stop=False)
    if active_entry:
        active_entry["stop"] = ""
        active_entry["durationMs"] = 0
    return {
        "entries": entries,
        "activeEntry": active_entry,
        "taskOverrides": clean_task_overrides(value.get("taskOverrides")),
        "taskMerges": clean_task_merges(value.get("taskMerges")),
        "deletedEntryKeys": clean_deleted_time_entry_keys(value.get("deletedEntryKeys")),
        "trackerRevision": clean_time_text(value.get("trackerRevision"), 80) or "initial",
        "updatedAt": value.get("updatedAt"),
    }


def load_time_entries_payload():
    try:
        with TIME_ENTRIES_DATA_PATH.open("r", encoding="utf-8") as handle:
            payload = json.load(handle)
    except (FileNotFoundError, json.JSONDecodeError):
        payload = DEFAULT_TIME_ENTRIES_PAYLOAD.copy()
    return clean_time_entries_payload(payload)


def merge_saved_time_history(current, incoming):
    """Keep history absent from stale clients; only explicit tombstones delete it."""
    deleted_keys = clean_deleted_time_entry_keys([
        *current.get("deletedEntryKeys", []), *incoming.get("deletedEntryKeys", [])
    ])
    deleted = set(deleted_keys)
    by_id = {}

    def version(entry):
        updated_at = iso_timestamp_ms(entry.get("updatedAt"))
        if updated_at:
            # An explicit edit timestamp must beat the interval's stop time.
            # Otherwise shortening an interval whose old stop is still in the
            # future makes the stale entry appear newer than the edit.
            return (1, updated_at)
        return (0, max(iso_timestamp_ms(entry.get(field)) for field in (
            "stop", "start", "createdAt"
        )))

    def manual_interval(entry):
        if not entry["id"].startswith("manual-") or not entry.get("taskId"):
            return None
        return (entry.get("listId"), entry["taskId"],
                iso_timestamp_ms(entry.get("start")), iso_timestamp_ms(entry.get("stop")))

    # A retry after a lost response may carry a fresh client-generated ID.
    # Match new manual intervals against saved history without collapsing old
    # records or interfering with edits to an existing ID.
    saved_intervals = {
        manual_interval(entry): entry["id"] for entry in current.get("entries", [])
        if manual_interval(entry) is not None and f"id:{entry['id']}" not in deleted
    }
    current_ids = {entry["id"] for entry in current.get("entries", [])}
    for entry in [*current.get("entries", []), *incoming.get("entries", [])]:
        if f"id:{entry['id']}" in deleted:
            continue
        interval = manual_interval(entry)
        if interval is not None:
            if entry["id"] not in current_ids and interval in saved_intervals and saved_intervals[interval] != entry["id"]:
                continue
            saved_intervals[interval] = entry["id"]
        previous = by_id.get(entry["id"])
        if previous is None or version(entry) >= version(previous):
            by_id[entry["id"]] = entry
    return {
        **incoming,
        "entries": sorted(by_id.values(), key=version, reverse=True),
        "deletedEntryKeys": deleted_keys,
    }


def normalize_voice_task_name(value):
    text = unicodedata.normalize("NFKD", clean_time_text(value, 240)).casefold()
    text = "".join(char if char.isalnum() else " " for char in text)
    return " ".join(text.split())


def load_time_task_catalog():
    try:
        with TIME_TASK_CATALOG_PATH.open("r", encoding="utf-8") as handle:
            payload = json.load(handle)
    except (FileNotFoundError, json.JSONDecodeError):
        return []
    entries = payload.get("entries", []) if isinstance(payload, dict) else []
    return [entry for entry in entries if isinstance(entry, dict) and entry.get("taskName") and entry.get("listId")]


def voice_task_candidates(payload):
    candidates = []
    seen = set()
    seen_names = set()
    sources = []
    if payload.get("activeEntry"):
        sources.append(payload["activeEntry"])
    sources.extend(load_time_task_catalog())
    sources.extend(payload.get("entries", []))
    overrides = payload.get("taskOverrides", {})
    for source in sources:
        task_id = clean_time_text(source.get("taskId"), 160)
        list_id = clean_time_text(source.get("listId"), 80)
        if not task_id or not list_id:
            continue
        key = f"{list_id}|||{task_id}"
        if key in seen:
            continue
        seen.add(key)
        entry = dict(source)
        override = overrides.get(key, {})
        for field in ("listId", "taskName", "department", "priority", "section", "taskCategory", "taskType"):
            if field in override and override[field]:
                entry[field] = override[field]
        normalized_name = normalize_voice_task_name(entry.get("taskName"))
        name_key = (clean_time_text(entry.get("listId"), 80), normalized_name)
        if not normalized_name or name_key in seen_names:
            continue
        seen_names.add(name_key)
        candidates.append(entry)
    return candidates


def match_voice_task(payload, requested_name):
    query = normalize_voice_task_name(requested_name)
    if not query:
        return None, []
    ranked = []
    query_tokens = set(query.split())
    for index, entry in enumerate(voice_task_candidates(payload)):
        name = normalize_voice_task_name(entry.get("taskName"))
        if not name:
            continue
        name_tokens = set(name.split())
        if name == query:
            score = 3.0
        elif query in name:
            score = 2.0 + min(0.5, len(query) / max(len(name), 1))
        elif query_tokens and query_tokens.issubset(name_tokens):
            score = 1.8 + min(0.4, len(query_tokens) / max(len(name_tokens), 1))
        else:
            score = SequenceMatcher(None, query, name).ratio()
        ranked.append((score, -index, entry))
    ranked.sort(key=lambda item: (item[0], item[1]), reverse=True)
    if not ranked or ranked[0][0] < 0.72:
        return None, [item[2] for item in ranked[:3] if item[0] >= 0.55]
    best_score = ranked[0][0]
    close = [item[2] for item in ranked if item[0] >= best_score - 0.08 and item[0] >= 0.72]
    if best_score < 3.0 and len(close) > 1:
        return None, close[:5]
    return ranked[0][2], []


def utc_iso_now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def iso_timestamp_ms(value):
    try:
        return int(datetime.fromisoformat(str(value).replace("Z", "+00:00")).timestamp() * 1000)
    except (TypeError, ValueError):
        return 0


def completed_time_entry(active, stopped_at):
    completed = dict(active)
    completed["stop"] = stopped_at
    completed["durationMs"] = max(1000, iso_timestamp_ms(stopped_at) - iso_timestamp_ms(active.get("start")))
    completed["updatedAt"] = stopped_at
    return clean_time_entry(completed, require_stop=True)


def conflicting_timer_id(current, proposed):
    """Reject replayed stops and new timer overlaps before writing any part of a save.

    A browser can replay a *completed* row after refreshing its timer revision.
    A later updatedAt alone is not evidence that this is a legitimate correction.
    Keep historical overlaps editable and allow timers to meet at an exact boundary.
    """
    previous = {entry["id"]: entry for entry in current["entries"]}
    active = proposed["activeEntry"]
    old_active = current["activeEntry"]
    live_id = active["id"] if active else None
    deleted = set(proposed["deletedEntryKeys"])
    if active and (live_id in previous or f"id:{live_id}" in deleted):
        return live_id

    def automatic(key):
        return key.startswith(("native-", "phone-", "voice-"))

    # Only new or extended automatic intervals need to be checked against
    # existing history. Do not reject metadata updates or legacy imports
    # because two unchanged old records happen to overlap.
    check = set()
    if active and automatic(live_id) and (not old_active or live_id != old_active["id"]
                                         or active["start"] != old_active["start"]):
        check.add(live_id)
    for row in proposed["entries"]:
        key = row["id"]
        if key == live_id:
            return key
        old = previous.get(key)
        if old and (row["start"], row["stop"]) == (old["start"], old["stop"]):
            continue
        timer = automatic(key) or (old_active and key == old_active["id"])
        if not timer and not (active and automatic(live_id)):
            continue
        start, stop = iso_timestamp_ms(row["start"]), iso_timestamp_ms(row["stop"])
        if old and start >= iso_timestamp_ms(old["start"]) and stop <= iso_timestamp_ms(old["stop"]):
            continue
        if active and automatic(live_id) and stop > iso_timestamp_ms(active["start"]):
            return key
        if timer:
            # Automatic completion stamps the stop as the edit time. A
            # second stop must never stretch an already completed timer.
            if old and stop == iso_timestamp_ms(row.get("updatedAt")):
                return key
            check.add(key)

    if not check:
        return None
    # Sweep once, even for a backlog of multiple offline timer switches.
    # Track the furthest end among all rows and among changed timers.
    intervals = [(iso_timestamp_ms(row["start"]), iso_timestamp_ms(row["stop"]), row["id"])
                 for row in proposed["entries"] if f"id:{row['id']}" not in deleted]
    if active:
        intervals.append((iso_timestamp_ms(active["start"]), float("inf"), live_id))
    end = timer_end = 0
    timer_id = None
    for start, stop, key in sorted(intervals):
        if start < timer_end:
            return timer_id
        if key in check:
            if start < end:
                return key
            timer_end, timer_id = stop, key
        end = max(end, stop)
    return None


def timer_conflict(key):
    return {"ok": False, "error": "tracker_conflict", "rejectedTimerId": key,
            "message": "This timer was already saved or overlaps recorded time. Refresh and check the day's history."}


TIME_ENTRY_TASK_FIELDS = (
    "listId", "listName", "taskId", "taskName", "department", "priority", "section",
    "taskCategory", "taskType", "dueDate", "dueDateText", "dueTime", "startDate",
    "startDateText", "recurring", "recurringText", "taskOrder",
)


def running_time_entry(source, started_at, *, from_phone=False):
    entry = {field: source.get(field, "") for field in TIME_ENTRY_TASK_FIELDS}
    entry.update({
        "id": ("phone-" if from_phone else "voice-") + uuid.uuid4().hex,
        "notes": source.get("notes", ""),
        "sourceType": "native",
        "start": started_at,
        "deskSessionStart": started_at,
        "stop": "",
        "durationMs": 0,
        "alarmMuted": not from_phone,
        "createdAt": started_at,
        "updatedAt": started_at,
    })
    if from_phone:
        entry["notes"] = ""
        if entry["taskType"] == "Other":
            entry["taskType"] = ""
    return clean_time_entry(entry, require_stop=False)


def rotate_tracker_revision(payload, *, from_phone=False):
    # Once the phone has changed the timer, even older browser tabs without
    # a revision must refresh before their next full save. Persist this across
    # restarts and idle -> running -> idle transitions.
    shared = from_phone or payload["trackerRevision"].startswith("shared-")
    payload["trackerRevision"] = ("shared-" if shared else "web-") + uuid.uuid4().hex


def apply_time_voice_command(incoming, now=None):
    if not isinstance(incoming, dict):
        return 400, {"ok": False, "error": "invalid_command", "message": "Tell me which task to track."}
    action = clean_time_text(incoming.get("action"), 20).lower() or "switch"
    now = now or utc_iso_now()
    with TIME_ENTRIES_LOCK:
        payload = load_time_entries_payload()
        previous = payload.copy()
        active = payload.get("activeEntry")
        if action == "stop":
            if not active:
                return 200, {"ok": True, "message": "No timer is running.", "activeTask": None}
            completed = completed_time_entry(active, now)
            if completed:
                payload["entries"] = [completed, *payload.get("entries", [])]
            payload["activeEntry"] = None
            if rejected := conflicting_timer_id(previous, payload):
                return 409, timer_conflict(rejected)
            payload["updatedAt"] = now
            rotate_tracker_revision(payload)
            write_time_entries(clean_time_entries_payload(payload))
            return 200, {"ok": True, "message": f"Stopped {active['taskName']}.", "activeTask": None}
        if action != "switch":
            return 400, {"ok": False, "error": "invalid_action", "message": "Use switch or stop."}
        match, alternatives = match_voice_task(payload, incoming.get("task") or incoming.get("taskName"))
        if not match:
            names = [clean_time_text(item.get("taskName"), 240) for item in alternatives]
            if len(names) == 1:
                return 404, {"ok": False, "error": "task_not_found", "message": f"I could not confidently match that task. Try saying {names[0]}.", "candidates": names}
            if names:
                return 409, {"ok": False, "error": "ambiguous_task", "message": f"I found more than one possible task: {', '.join(names)}.", "candidates": names}
            return 404, {"ok": False, "error": "task_not_found", "message": "I could not find that task. Try saying more of its name."}
        if active and active.get("listId") == match.get("listId") and active.get("taskId") == match.get("taskId"):
            return 200, {"ok": True, "message": f"Already tracking {active['taskName']}.", "activeTask": active["taskName"]}
        if active:
            completed = completed_time_entry(active, now)
            if completed:
                payload["entries"] = [completed, *payload.get("entries", [])]
        new_active = running_time_entry(match, now)
        payload["activeEntry"] = new_active
        if rejected := conflicting_timer_id(previous, payload):
            return 409, timer_conflict(rejected)
        payload["updatedAt"] = now
        rotate_tracker_revision(payload)
        saved = clean_time_entries_payload(payload)
        write_time_entries(saved)
        return 200, {"ok": True, "message": f"Now tracking {new_active['taskName']}.", "activeTask": new_active["taskName"]}


def read_tracker_store():
    # Never replace a damaged history with an empty one on a phone command.
    # Preserve the original metadata and all unrelated records when writing.
    try:
        raw = parse_unique_json(TIME_ENTRIES_DATA_PATH.read_bytes())
    except FileNotFoundError:
        raw = DEFAULT_TIME_ENTRIES_PAYLOAD.copy()
    if not isinstance(raw, dict) or not isinstance(raw.get("entries"), list):
        raise ValueError("Invalid time store")
    payload = clean_time_entries_payload(raw)
    active = payload["activeEntry"]
    if raw.get("activeEntry") is not None and (not active or not iso_timestamp_ms(active["start"])):
        raise ValueError("Invalid running timer")
    return raw, payload


def is_sleep_task(name):
    # Mirror isSleepTimerEntry without treating similar names as sleep.
    return re.sub(r"^[^A-Za-z0-9]+", "", name).strip().lower() == "sleep"


def complete_daily_routines(today):
    """Apply the web daily Done patch for the day that just ended."""
    yesterday = (today - timedelta(days=1)).isoformat()
    with TIME_ENTRIES_LOCK:
        raw, payload = read_tracker_store()
        catalog = {f"{row['listId']}|||{row.get('taskId')}": row for row in load_time_task_catalog()}
        now = utc_iso_now()
        changed = False
        # A stale native alias must never supersede a newer manual edit.
        latest = {}
        for key, row in payload["taskOverrides"].items():
            identity = key.replace("|||native-task:", "|||native-", 1)
            rank = (iso_timestamp_ms(row["updatedAt"]), iso_timestamp_ms(row["dueDateEditedAt"]),
                    "|||native-task:" in key)
            if identity not in latest or rank > latest[identity][0]:
                latest[identity] = (rank, key, row)
        for _, key, row in latest.values():
            if key in payload["taskMerges"] or row["recurrence"] != "daily" or row["status"] != "todo":
                continue
            if is_sleep_task(row.get("taskName") or catalog.get(key, {}).get("taskName", "")):
                continue
            due = row["dueDate"]
            if not due or due > yesterday or row["dueDateManualHold"] > yesterday:
                continue
            try:
                datetime.strptime(due, "%Y-%m-%d")
            except ValueError:
                continue
            # Mirror correctedTaskPriority and trackGroupName in time-analysis.html.
            task_id = key.split("|||", 1)[1]
            priority = " ".join(str(row.get("priority", catalog.get(key, {}).get("priority", ""))).lower().split())
            if task_id == "86a64xmy4":
                continue
            if task_id not in {"86a9tae9b", "86a654xch"} and (
                "routine" not in priority or re.search(r"job must|life must|must_(work|business|life|personal)|should", priority)
            ):
                continue
            raw["taskOverrides"][key].update(
                autoDoneDate=yesterday, dueDate=today.isoformat(), dueDateManaged=True,
                dueDateManualHold="", status="todo", updatedAt=now)
            changed = True
        if changed:
            rotate_tracker_revision(payload, from_phone=True)
            raw.update(updatedAt=now, trackerRevision=payload["trackerRevision"])
            write_time_entries(raw)


def routine_midnight_worker():
    last_day = None
    while True:
        today = datetime.now(PERSONAL_TIME_ZONE).date()
        if today != last_day:
            try:
                complete_daily_routines(today)
                last_day = today
            except Exception as exc:
                print("Daily routine completion failed:", type(exc).__name__, flush=True)
        threading.Event().wait(30)


def tracker_task(source, payload, list_names):
    """Resolve the website's legacy IDs, task merges and private overrides."""
    list_id = clean_time_text(source.get("listId"), 80)
    task_id = clean_time_text(source.get("taskId"), 160)
    if not list_id or not task_id:
        return None
    task = dict(source)
    alias = f"{list_id}|||{task_id}"
    if task_id.startswith("native-") and not task_id.startswith("native-task:"):
        task_id = "native-task:" + task_id[7:]
    key = f"{list_id}|||{task_id}"
    seen = set()
    overrides = payload["taskOverrides"]
    # A moved task can still be stored under its original list. Follow explicit
    # merges first, then check the destination for a later merge of that ID.
    while True:
        if key not in seen and len(seen) < 20 and key in payload["taskMerges"]:
            seen.add(key)
            merge = payload["taskMerges"][key]
            key = alias = merge["targetKey"]
            task_id, list_id = merge["targetTaskId"], merge["targetListId"]
            if merge["taskName"]:
                task["taskName"] = merge["taskName"]
            continue
        override = max((overrides[k] for k in (key, alias) if k in overrides), default={},
                       key=lambda row: (iso_timestamp_ms(row["updatedAt"]), iso_timestamp_ms(row["dueDateEditedAt"])))
        list_id = override.get("listId") or list_id
        destination = f"{list_id}|||{task_id}"
        if destination == key or destination in seen or len(seen) >= 20 or destination not in payload["taskMerges"]:
            break
        key = destination
    fallback = task.get("listName") if list_id == task.get("listId") else None
    task.update(listId=list_id, taskId=task_id, listName=list_names.get(list_id) or fallback or list_id,
                taskName=override.get("taskName") or task.get("taskName"))
    for field in ("department", "priority", "section", "taskCategory", "taskType", "dueDate", "dueTime", "taskOrder"):
        if field in override:
            task[field] = override[field]
    if override:
        task["_schedule"] = override
        task["dueDateText"] = override["dueDate"]
        task["recurring"] = override["recurrence"] != "none"
        task["recurringText"] = override["recurringText"] or (override["recurrence"].title() if task["recurring"] else "")
    return task if task.get("taskName") and task_id and list_id else None


def tracker_next_due(base, recurrence, text):
    """Advance one occurrence using the Time Analysis Sunday-based calendar."""
    if recurrence == "weekly":
        return base + timedelta(days=7)
    every = 12 if recurrence == "yearly" else 1
    if recurrence == "custom":
        match = re.search(r"every\s+(\d+)\s+(day|week|month)", text, re.I)
        unit = match[2].lower() if match else "week"
        every = max(1, min(99, int(match[1]))) if match else 1
        if unit == "day":
            return base + timedelta(days=every)
        if unit == "week":
            days = re.search(r"\bon\s+([A-Z][a-z](?:,\s*[A-Z][a-z])*)", text)
            names = days[1].replace(" ", "").split(",") if days else []
            indexes = [i for i, name in enumerate("Su Mo Tu We Th Fr Sa".split()) if name in names] or [1]
            current = (base.weekday() + 1) % 7
            return base + timedelta(days=min(i - current if i > current else every * 7 + i - current for i in indexes))
    for offset in (0, every):
        year, month = divmod(base.year * 12 + base.month - 1 + offset, 12)
        month += 1
        last = calendar.monthrange(year, month)[1]
        candidates = []
        if recurrence == "custom":
            numbers = {"first": 1, "second": 2, "seventh": 7, "eleventh": 11,
                       "twenty-first": 21, "twenty first": 21, "last": last}
            for value in re.findall(r"\bon (first|second|7th|7|seventh|11th|11|eleventh|21st|21|twenty-first|twenty first|last) day\b", text.lower()):
                candidates.append(numbers[value] if value in numbers else int(re.match(r"\d+", value)[0]))
            for ordinal, name in re.findall(r"\bon (first|second|third|fourth|fifth|[1-5](?:st|nd|rd|th)) (mon|tue|wed|thu|fri|sat|sun)", text.lower()):
                n = int(ordinal[0]) if ordinal[0].isdigit() else "first second third fourth fifth".split().index(ordinal) + 1
                weekday = "mon tue wed thu fri sat sun".split().index(name)
                candidates.append(1 + (weekday - calendar.weekday(year, month, 1)) % 7 + 7 * (n - 1))
        for day in sorted(candidates):
            if day <= last and (offset or day > base.day):
                return base.replace(year=year, month=month, day=day)
    return base.replace(year=year, month=month, day=min(last, base.day))


def tracker_schedule(task, today, managed):
    row = task.get("_schedule") or {}
    due = clean_due_date(task.get("dueDate") or task.get("dueDateText")) if managed or row else ""
    done = row.get("status", task.get("status")) == "done"
    recurrence = row.get("recurrence", "none")
    daily = recurrence == "daily" or normalize_voice_task_name(task["taskName"]) in {
        "sleep", "eat", "massage", "take a break", "brush teeth"}
    if done and daily and "" < (due or clean_due_date(row.get("updatedAt"))) < today.isoformat():
        done = False
        if due:
            due = today.isoformat()
    if due and not done and not row.get("dueDateManualHold") and recurrence != "none":
        try:
            current = datetime.fromisoformat(due).date()
            if recurrence == "daily":
                current = max(current, today)
            for _ in range(5000):
                if current >= today:
                    break
                current = tracker_next_due(current, recurrence, row["recurringText"])
            if current >= today:
                due = current.isoformat()
        except (ValueError, OverflowError):
            due = ""
    return {"dueDate": due, "done": done}


def tracker_view(payload):
    catalog = load_time_task_catalog()
    list_names = {item["listId"]: item.get("listName") for item in catalog}
    tasks = {}
    resolved = {}

    def register(source):
        identity = (source.get("listId"), source.get("taskId"))
        if identity not in resolved:
            task = tracker_task(source, payload, list_names)
            if not task:
                return None
            key = (task["listId"], task["taskId"])
            tasks.setdefault(key, task)
            resolved[identity] = key
        return resolved[identity]

    for task in catalog:
        register(task)
    for key, override in payload["taskOverrides"].items():
        if override["privateTask"] and override.get("taskName"):
            list_id, task_id = key.split("|||", 1)
            register({**override, "listId": list_id, "taskId": task_id})
    active = payload["activeEntry"]
    running = register(active) if active else None
    recent = {}
    managed = set()
    for entry in sorted(payload["entries"], key=lambda row: iso_timestamp_ms(row["start"]), reverse=True):
        key = register(entry)
        managed.add(key)
        if key and key != running and len(recent) < 12:
            recent[key] = None
    today = datetime.now(PERSONAL_TIME_ZONE).date()
    public = {key: {field: task[field] for field in ("listId", "taskId", "listName", "taskName")}
              for key, task in tasks.items()}
    snapshot = {
        "ok": True,
        "revision": payload["trackerRevision"],
        "activeEntry": {**public[running], "id": active["id"], "start": active["start"]} if running else None,
        "tasks": [{**item, **tracker_schedule(tasks[key], today, key in managed)} for key, item in public.items()],
        "recentTasks": [public[key] for key in recent],
    }
    return snapshot, tasks


def introduces_duplicate_activity(current, proposed):
    # Compare resolved IDs, including private tasks and historical aliases.
    # Existing collisions must not block unrelated edits or partial cleanups.
    def groups(payload):
        result = {}
        # Legacy imports use the interval ID as a placeholder task ID.
        # They are not activity creations and must remain recoverable.
        activities = dict(payload)
        activities["entries"] = [row for row in payload["entries"] if row["taskId"] != row["id"]]
        active = payload["activeEntry"]
        if active and active["taskId"] == active["id"]:
            activities["activeEntry"] = None
        for task in tracker_view(activities)[0]["tasks"]:
            name = re.sub(r"^[\W_]+", "", task["taskName"])
            name = " ".join(name.casefold().split()) or task["taskName"].strip()
            result.setdefault((task["listId"], name), set()).add(task["taskId"])
        return result

    collisions = {key: ids for key, ids in groups(proposed).items() if len(ids) > 1}
    if not collisions:
        return False
    previous = groups(current)
    return any(not ids.issubset(previous.get(key, set())) for key, ids in collisions.items())


def tracker_file_version(path):
    try:
        info = path.stat()
        return path, info.st_ino, info.st_mtime_ns, info.st_size
    except FileNotFoundError:
        return path, None


@lru_cache(maxsize=1)
def cached_tracker_snapshot(store_version, catalog_version, eastern_day):
    # All server writes use atomic file replacement. Avoid reparsing years
    # of history on every foreground poll when neither file has changed.
    _, payload = read_tracker_store()
    return tracker_view(payload)[0]


def tracker_completed_entries(active, now):
    if is_sleep_task(active["taskName"]):
        start = datetime.fromisoformat(active["start"].replace("Z", "+00:00")).astimezone(PERSONAL_TIME_ZONE)
        midnight = (start + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
        boundary = midnight.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        if iso_timestamp_ms(boundary) < iso_timestamp_ms(now):
            morning = {**active, "start": boundary, "id": "phone-" + uuid.uuid4().hex}
            return [completed_time_entry(morning, now), completed_time_entry(active, boundary)]
    return [completed_time_entry(active, now)]


def tracker_request(incoming=None):
    with TIME_ENTRIES_LOCK:
        if incoming is None:
            return 200, cached_tracker_snapshot(tracker_file_version(TIME_ENTRIES_DATA_PATH),
                                                tracker_file_version(TIME_TASK_CATALOG_PATH),
                                                datetime.now(PERSONAL_TIME_ZONE).date())
        raw, payload = read_tracker_store()
        snapshot, tasks = tracker_view(payload)
        if incoming["revision"] != snapshot["revision"]:
            return 409, {**snapshot, "ok": False, "error": "tracker_conflict",
                         "message": "The timer changed on another device. Check the current timer and try again."}
        previous = payload.copy()
        active = payload["activeEntry"]
        now = utc_iso_now()
        next_timer = None
        if incoming["action"] == "switch":
            key = incoming["listId"], incoming["taskId"]
            if key not in tasks:
                return 409, {**snapshot, "ok": False, "error": "tracker_conflict",
                             "message": "That task is no longer available. Choose another activity."}
            current = snapshot["activeEntry"]
            if current and key == (current["listId"], current["taskId"]):
                return 200, snapshot
            next_timer = running_time_entry(tasks[key], now, from_phone=True)
            if active and not active["alarmMuted"]:
                desk = active["deskSessionStart"] or active["start"]
                if (0 <= iso_timestamp_ms(now) - iso_timestamp_ms(desk) < 30 * 60 * 1000
                        and all(normalize_voice_task_name(item["taskName"]) not in ("break", "take a break")
                                for item in (active, next_timer))):
                    next_timer["deskSessionStart"] = desk
        elif not active:
            return 200, snapshot
        if active:
            if iso_timestamp_ms(active["start"]) > iso_timestamp_ms(now):
                return 409, {**snapshot, "ok": False, "error": "tracker_conflict",
                             "message": "This timer starts in the future. Correct it in Time Analysis."}
            completed = tracker_completed_entries(active, now)
            raw["entries"] = completed + raw["entries"]
            payload["entries"] = completed + payload["entries"]
        payload["activeEntry"] = next_timer
        if rejected := conflicting_timer_id(previous, payload):
            return 409, {**snapshot, **timer_conflict(rejected)}
        rotate_tracker_revision(payload, from_phone=True)
        raw.update(activeEntry=next_timer, updatedAt=now, trackerRevision=payload["trackerRevision"])
        result = tracker_view(payload)[0]
        write_time_entries(raw)
        return 200, result


def history_instant(value):
    # Compare actual instants, including across the two different 1 AMs in November.
    parts = re.fullmatch(r"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,6}))?(Z|[+-]\d\d:[0-5]\d)",
                         value if isinstance(value, str) else "", re.ASCII)
    if not parts:
        raise ValueError("Expected a timestamp with a time zone")
    base, fraction, offset = parts.groups()
    # Python 3.9's ISO parser requires exactly three or six fractional digits.
    ms = ((fraction or "") + "000")[:3]
    return datetime.fromisoformat(base + "." + ms + offset.replace("Z", "+00:00")).astimezone(timezone.utc)


def history_iso(stamp):
    return stamp.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def history_intervals(raw, deleted):
    # Iterate the original rows, not the sanitized/deduplicated browser payload.
    # A legacy row can lack a task ID or a cached duration.
    for entry in raw["entries"]:
        if not isinstance(entry, dict) or f"id:{entry.get('id')}" in deleted:
            continue
        try:
            start, stop = history_instant(entry.get("start")), history_instant(entry.get("stop"))
        except (ValueError, OverflowError):
            continue
        if stop > start:
            yield entry, start, stop


def history_row(entry, payload, list_names):
    normalized = {**entry, **(clean_time_entry(entry) or {})}
    task = tracker_task(normalized, payload, list_names) or normalized
    fields = {name: clean_time_text(task.get(name)) for name in ("taskId", "taskName", "listId", "listName")}
    fields["listName"] = fields["listName"] or fields["listId"]
    # Include fields the phone doesn't see, plus the resolved activity after
    # web overrides and merges. An unrelated timer switch doesn't invalidate an edit.
    version = hashlib.sha256(json.dumps([normalized, fields], sort_keys=True).encode()).hexdigest()
    return {"id": entry["id"], "version": version, **fields}


def history_error(status, code, message):
    return status, {"ok": False, "error": code, "message": message}


def save_history_interval(raw, payload, deleted, list_names, incoming):
    now = utc_iso_now()
    try:
        start, stop = history_instant(incoming["start"]), history_instant(incoming["stop"])
    except (ValueError, OverflowError):
        return history_error(422, "invalid_interval", "Enter valid start and end times.")
    if stop <= start or stop > history_instant(now):
        return history_error(422, "invalid_interval", "End after the start time and no later than now.")

    adding = incoming["action"] == "add"
    entry_id = incoming["id"]
    conflict = history_error(409, "history_conflict", "This entry changed or was removed. Refresh history and check it.")
    matches = [row for row in raw["entries"] if isinstance(row, dict) and row.get("id") == entry_id]
    active = payload["activeEntry"]
    if len(matches) > 1 or f"id:{entry_id}" in deleted or (active and active["id"] == entry_id):
        return conflict
    original = matches[0] if matches else None
    original_task = None
    if not adding:
        if not original:
            return conflict
        displayed = history_row(original, payload, list_names)
        if incoming["version"] != displayed["version"]:
            return conflict
        original_task = (displayed["listId"], displayed["taskId"])

    task = None
    requested_task = (incoming.get("listId"), incoming.get("taskId"))
    if "taskId" in incoming and requested_task != original_task:
        task = tracker_view(payload)[1].get(requested_task)
        if not task:
            return history_error(409, "unknown_task", "That activity changed. Refresh and choose another activity.")
    start_text, stop_text = history_iso(start), history_iso(stop)
    if adding:
        manual = running_time_entry(task, start_text, from_phone=True)
        manual["id"] = entry_id
        # Mirror manual Sleep on the website. Stable IDs let us recognize a
        # retry of both halves after a lost response without writing either again.
        additions = tracker_completed_entries(manual, stop_text)
        if len(additions) == 2:
            additions[0]["id"] = entry_id + "-morning"
            additions[0]["deskSessionStart"] = additions[0]["start"]
        for row in additions:
            row["updatedAt"] = now
            duration = history_instant(row["stop"]) - history_instant(row["start"])
            row["durationMs"] = duration // timedelta(milliseconds=1)
        ids = (entry_id, entry_id + "-morning")
        saved = [row for row in raw["entries"] if isinstance(row, dict) and row.get("id") in ids]
        if any(f"id:{key}" in deleted for key in ids) or (active and active["id"] in ids):
            return conflict
        if saved:
            def identity(row):
                return tuple(row.get(key) for key in ("id", "listId", "taskId", "start", "stop"))
            if len(saved) == len(additions) and all(identity(row) in map(identity, saved) for row in additions):
                return None
            return conflict

    old_start = history_instant(original["start"]) if original else None
    old_stop = history_instant(original["stop"]) if original else None

    def new_overlap(other_start, other_stop):
        overlap = min(stop, other_stop) - max(start, other_start)
        if overlap <= timedelta(0):
            return False
        return not original or overlap > min(old_stop, other_stop) - max(old_start, other_start)

    if active and new_overlap(history_instant(active["start"]), max(stop, old_stop or stop)):
        return history_error(422, "overlap", "This time overlaps the running timer. Adjust the end time.")
    for row, left, right in history_intervals(raw, deleted):
        if row is not original and new_overlap(left, right):
            return history_error(422, "overlap", "This time overlaps a saved entry. Check the start and end times.")

    if adding:
        raw["entries"] = additions + raw["entries"]
    else:
        # Only the selected row changes. In particular keep notes, the
        # original ID and any extra metadata not understood by this client.
        if task:
            selected = running_time_entry(task, start_text, from_phone=True)
            for field in TIME_ENTRY_TASK_FIELDS:
                original[field] = selected[field]
        # Web append retries merge by updatedAt, even when a timer changed.
        # Ensure an edit made in the same millisecond wins that comparison.
        previous = iso_timestamp_ms(original.get("updatedAt"))
        if previous >= iso_timestamp_ms(now):
            now = history_iso(datetime.fromtimestamp((previous + 1) / 1000, timezone.utc))
        original.update(start=start_text, stop=stop_text, durationMs=(stop - start) // timedelta(milliseconds=1),
                        updatedAt=now)
    # Prompt web revision polling to reload and reject any stale full save.
    rotate_tracker_revision(payload, from_phone=True)
    raw.update(updatedAt=now, trackerRevision=payload["trackerRevision"])
    write_time_entries(raw)
    return None


def compass_shopping_preferences():
    """Only catalog changes and weekly flags. No purchase state, prices or notes."""
    data = json.loads(SMART_SHOPPING_DATA_PATH.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("Invalid shopping data")
    patches = {}
    def describe(key, value):
        if not isinstance(value, dict):
            return
        for field in ("name", "category"):
            text = clean_time_text(value.get(field), 300)
            if text:
                patches.setdefault(key, {})[field] = text
    for group, items in (data.get("itemAdds") or {}).items():
        if isinstance(items, list):
            for item in items:
                if isinstance(item, dict) and isinstance(item.get("key"), str):
                    describe(group + "::" + item["key"], item)
    for key, item in (data.get("itemEdits") or {}).items():
        describe(key, item)
    for key, item in (data.get("itemPurchases") or {}).items():
        if isinstance(item, dict) and isinstance(item.get("weeklyStaple"), bool):
            patches.setdefault(key, {})["weeklyStaple"] = item["weeklyStaple"]
    for key, removed in (data.get("itemRemovals") or {}).items():
        if removed:
            patches[key] = {"removed": True}
    return {"kind":"shoppingPreferences", "items":patches}


def compass_business_group(task):
    # Use resolved tracker list ownership, never a task category or task name.
    groups = {"901301162602": "In Business", "900601952633": "On Business",
              "901301650324": "Personal", "901306296518": "Personal"}
    group = groups.get(task.get("listId"))
    if group:
        return group
    name = clean_time_text(task.get("listName"), 120).lower()
    return {"in business": "In Business", "on business": "On Business",
            "personal": "Personal", "survival": "Personal", "survival mode": "Personal"}.get(
                name.lstrip("👩🏻‍💻🚀🌈🌼 "), "Unclassified")


def compass_time_totals(activities=False, *, business=False, joy=False):
    """Aggregate daily time. Joy uses the category history window with activity names."""
    with TIME_ENTRIES_LOCK:
        if not TIME_ENTRIES_DATA_PATH.is_file():
            raise ValueError("Time store unavailable")
        raw, payload = read_tracker_store()
        now = history_instant(utc_iso_now())
    local = now.astimezone(PERSONAL_TIME_ZONE)
    lower = datetime(local.year - 2, 1, 1, tzinfo=PERSONAL_TIME_ZONE)
    if business:
        lower = local.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=27)
    if activities:
        lower = local.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=local.weekday()+7)
    names = {item["listId"]: item.get("listName") for item in load_time_task_catalog()}
    points, seen = [], set()

    def add(row, start, stop):
        start, stop = max(start, lower.astimezone(timezone.utc)), min(stop, now)
        if stop <= start:
            return
        task = tracker_task(row, payload, names) or row
        label = clean_time_text(task.get("taskCategory"), 160) or clean_time_text(task.get("listName"), 120) or "Uncategorized"
        if activities or joy:
            label = clean_time_text(task.get("taskName"), 240) or "Unnamed activity"
        if business:
            label = compass_business_group(task)
        points.extend([(start, 1, label), (stop, -1, label)])

    for row, start, stop in history_intervals(raw, set(payload["deletedEntryKeys"])):
        key = row.get("id")
        if isinstance(key, str) and key and key not in seen:
            seen.add(key)
            add(row, start, stop)
    active = payload.get("activeEntry")
    if active:
        add(active, history_instant(active["start"]), now)

    # A single active category owns each span. Cross-category overlaps are
    # reported separately. Split at Eastern midnights, including 23/25-hour days.
    counts, totals = {}, {}
    previous = lower.astimezone(timezone.utc)
    for instant, delta, label in sorted(points):
        if counts:
            category = next(iter(counts)) if len(counts) == 1 else None
            while previous < instant:
                day = previous.astimezone(PERSONAL_TIME_ZONE)
                midnight = day.replace(hour=0, minute=0, second=0, microsecond=0)
                end = min(instant, (midnight + timedelta(days=1)).astimezone(timezone.utc))
                key = (day.date().isoformat(), category)
                totals[key] = totals.get(key, 0) + (end - previous) // timedelta(milliseconds=1)
                previous = end
        counts[label] = counts.get(label, 0) + delta
        if not counts[label]:
            del counts[label]
        previous = instant
    kind = "joyActivities" if joy else "businessTotals" if business else "healthActivities" if activities else "timeTotals"
    return {"kind": kind, "from": lower.date().isoformat(), "through": local.date().isoformat(),
            "asOf": local.isoformat(timespec="seconds"),
            "rows": [[day, category, ms] for (day, category), ms in totals.items()]}


def history_request(day, incoming=None):
    try:
        midnight = datetime.strptime(day, "%Y-%m-%d").replace(tzinfo=PERSONAL_TIME_ZONE)
        if midnight.date().isoformat() != day:
            raise ValueError
        lower = midnight.astimezone(timezone.utc)
        upper = (midnight + timedelta(days=1)).astimezone(timezone.utc)
    except (ValueError, OverflowError):
        return history_error(400, "invalid_day", "Select a valid date.")
    with TIME_ENTRIES_LOCK:
        raw, payload = read_tracker_store()
        deleted = set(payload["deletedEntryKeys"])
        list_names = {item["listId"]: item.get("listName") for item in load_time_task_catalog()}
        if incoming is not None:
            error = save_history_interval(raw, payload, deleted, list_names, incoming)
            if error:
                return error
        entries = {}
        for row, start, stop in history_intervals(raw, deleted):
            key = row.get("id")
            if not isinstance(key, str) or not key or key in entries or start >= upper or stop <= lower:
                continue
            entries[key] = {**history_row(row, payload, list_names), "start": history_iso(start), "stop": history_iso(stop)}
        active = payload["activeEntry"]
        return 200, {
            "ok": True, "day": day,
            "activeStart": history_iso(history_instant(active["start"])) if active else None,
            "entries": sorted(entries.values(), key=lambda e: (e["start"], e["id"]), reverse=True),
        }


def clean_question_index(value):
    try:
        idx = int(value)
    except (TypeError, ValueError):
        return None
    if 0 <= idx <= 999:
        return str(idx)
    return None


def clean_question_progress_payload(value):
    if not isinstance(value, dict):
        value = {}
    incoming = value.get("progress", value)
    if not isinstance(incoming, dict):
        incoming = {}
    progress = {}
    for key, status in incoming.items():
        idx = clean_question_index(key)
        if idx is None or status not in QUESTION_STATUSES:
            continue
        progress[idx] = status
    return {
        "progress": progress,
        "updatedAt": value.get("updatedAt"),
    }


def load_question_progress_payload():
    try:
        with QUESTION_PROGRESS_DATA_PATH.open("r", encoding="utf-8") as handle:
            payload = json.load(handle)
    except (FileNotFoundError, json.JSONDecodeError):
        payload = DEFAULT_QUESTION_PROGRESS_PAYLOAD.copy()
    return clean_question_progress_payload(payload)


def load_learning_english_custom_payload():
    try:
        with LEARNING_ENGLISH_CUSTOM_DATA_PATH.open("r", encoding="utf-8") as handle:
            payload = json.load(handle)
    except (FileNotFoundError, json.JSONDecodeError):
        try:
            with LEARNING_ENGLISH_CUSTOM_REPO_DATA_PATH.open("r", encoding="utf-8") as handle:
                payload = json.load(handle)
        except (FileNotFoundError, json.JSONDecodeError):
            payload = DEFAULT_LEARNING_ENGLISH_CUSTOM_PAYLOAD.copy()
    return clean_learning_english_custom_payload(payload)


def atomic_write(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=2, sort_keys=True)
        handle.write("\n")
        temp_name = handle.name
    os.replace(temp_name, path)


def run_git(args):
    return subprocess.run(
        ["git", *args],
        cwd=REPO_DIR,
        text=True,
        capture_output=True,
        timeout=30,
    )


def sync_to_git(payload):
    if not GIT_SYNC or not (REPO_DIR / ".git").exists():
        return {"status": "skipped"}
    try:
        atomic_write(REPO_DATA_PATH, payload)
        add = run_git(["add", "data/vocabulary-overrides.json"])
        if add.returncode != 0:
            return {"status": "failed", "error": add.stderr.strip() or add.stdout.strip()}
        diff = run_git(["diff", "--cached", "--quiet"])
        if diff.returncode == 0:
            return {"status": "unchanged"}
        commit = run_git([
            "-c", "user.name=Personal Vocabulary Bot",
            "-c", "user.email=vocabulary-bot@personal.homehomehooray.com",
            "commit", "-m", "Update citizenship vocabulary overrides",
        ])
        if commit.returncode != 0:
            return {"status": "failed", "error": commit.stderr.strip() or commit.stdout.strip()}
        push = run_git(["push", "origin", "HEAD:main"])
        if push.returncode != 0:
            return {"status": "failed", "error": push.stderr.strip() or push.stdout.strip()}
        return {"status": "pushed"}
    except Exception as exc:
        return {"status": "failed", "error": str(exc)}


def sync_learning_english_custom_to_git(payload):
    if not GIT_SYNC or not (REPO_DIR / ".git").exists():
        return {"status": "skipped"}
    try:
        atomic_write(LEARNING_ENGLISH_CUSTOM_REPO_DATA_PATH, payload)
        add = run_git(["add", "data/learning-english-custom.json"])
        if add.returncode != 0:
            return {"status": "failed", "error": add.stderr.strip() or add.stdout.strip()}
        diff = run_git(["diff", "--cached", "--quiet"])
        if diff.returncode == 0:
            return {"status": "unchanged"}
        commit = run_git([
            "-c", "user.name=Personal Learning English Bot",
            "-c", "user.email=learning-english-bot@personal.homehomehooray.com",
            "commit", "-m", "Update custom learning English content",
        ])
        if commit.returncode != 0:
            return {"status": "failed", "error": commit.stderr.strip() or commit.stdout.strip()}
        push = run_git(["push", "origin", "HEAD:main"])
        if push.returncode != 0:
            return {"status": "failed", "error": push.stderr.strip() or push.stdout.strip()}
        return {"status": "pushed"}
    except Exception as exc:
        return {"status": "failed", "error": str(exc)}


def write_all(payload):
    atomic_write(DATA_PATH, payload)
    if PUBLIC_PATH:
        atomic_write(PUBLIC_PATH, payload)
    git_result = sync_to_git(payload)
    if PUBLIC_PATH:
        atomic_write(PUBLIC_PATH, payload)
    return git_result


def write_time_entries(payload):
    atomic_write(TIME_ENTRIES_DATA_PATH, payload)
    if timer_delivery:
        timer_delivery.wake.set()
    return {"status": "stored"}


def clean_urine_label(value, labels, aliases, suffixes):
    """Correct known dictation errors and unique one-edit label typos."""
    original = clean_time_text(value, 40)
    word = original.lower().strip(" .,!?:;")
    for suffix in suffixes:
        if word.endswith(suffix):
            word = word[:-len(suffix)].strip()
            break
    word = "".join(word.split())
    if word in labels or word in aliases:
        return labels.get(word) or aliases[word]

    def one_edit(left, right):
        if len(left) == len(right):
            differences = [i for i in range(len(left)) if left[i] != right[i]]
            return len(differences) == 1 or (
                len(differences) == 2 and differences[1] == differences[0] + 1
                and left[differences[0]] == right[differences[1]]
                and left[differences[1]] == right[differences[0]]
            )
        if len(left) > len(right):
            left, right = right, left
        return len(right) == len(left) + 1 and any(
            right[:i] + right[i + 1:] == left for i in range(len(right))
        )

    matches = [label for name, label in labels.items() if one_edit(word, name)]
    return matches[0] if len(matches) == 1 else original


def clean_urine_urgency(value):
    return clean_urine_label(
        value,
        {"mild": "Mild", "moderate": "Moderate", "strong": "Strong"},
        {"monterey": "Moderate", "motor": "Moderate", "straw": "Strong"},
        (" urgency",),
    )


def clean_urine_color(value):
    return clean_urine_label(
        value,
        {"colorless": "Colorless", "paleyellow": "Pale yellow",
         "yellow": "Yellow", "darkyellow": "Dark yellow"},
        {"playyellow": "Pale yellow", "pailyellow": "Pale yellow",
         "callearliest": "Colorless", "colourless": "Colorless"},
        (" color", " colour"),
    )


def clean_urine_entry(value, now=None):
    if not isinstance(value, dict):
        return None
    try:
        volume_ml = int(round(float(value.get("volumeMl", value.get("volume", 0)))))
    except (TypeError, ValueError, OverflowError):
        return None
    if not 5 <= volume_ml <= 5000:
        return None
    now = (now or datetime.now(timezone.utc)).astimezone(PERSONAL_TIME_ZONE)
    date = clean_time_text(value.get("date"), 10) or now.strftime("%Y-%m-%d")
    entry_time = clean_time_text(value.get("time"), 5) or now.strftime("%H:%M")
    try:
        date = datetime.strptime(date, "%Y-%m-%d").date().isoformat()
        entry_time = datetime.strptime(entry_time, "%H:%M").strftime("%H:%M")
    except ValueError:
        return None
    return {
        "id": clean_time_text(value.get("id"), 160) or f"urine-{uuid.uuid4().hex}",
        "date": date,
        "time": entry_time,
        "volumeMl": volume_ml,
        "color": clean_urine_color(value.get("color")),
        "urgency": clean_urine_urgency(value.get("urgency")),
        "source": clean_time_text(value.get("source"), 40) or "site",
        "createdAt": clean_time_text(value.get("createdAt"), 40) or now.isoformat(timespec="milliseconds"),
    }


def clean_urine_log_payload(value):
    incoming = value.get("entries", []) if isinstance(value, dict) else []
    entries = []
    seen = set()
    for item in incoming if isinstance(incoming, list) else []:
        entry = clean_urine_entry(item)
        if not entry or entry["id"] in seen:
            continue
        # Older logs can lack creation metadata. A new timestamp on every
        # read would make the same record appear to have been edited.
        if not clean_time_text(item.get("createdAt"), 40):
            entry["createdAt"] = ""
        seen.add(entry["id"])
        entries.append(entry)
    entries.sort(key=lambda item: (item["date"], item["time"], item["createdAt"]))
    return {"entries": entries, "updatedAt": value.get("updatedAt") if isinstance(value, dict) else None}


def load_urine_log_payload():
    try:
        with URINE_LOG_DATA_PATH.open("r", encoding="utf-8") as handle:
            payload = json.load(handle)
    except FileNotFoundError:
        payload = DEFAULT_URINE_LOG_PAYLOAD.copy()
    if not isinstance(payload, dict) or not isinstance(payload.get("entries"), list):
        raise RuntimeError("Invalid urine history")
    return clean_urine_log_payload(payload)


def write_urine_log(payload):
    atomic_write(URINE_LOG_DATA_PATH, payload)
    return {"status": "stored"}


def add_urine_entry(incoming, now=None):
    entry = clean_urine_entry(incoming, now=now)
    if not entry:
        return 400, {"ok": False, "error": "invalid_entry", "message": "Enter a urine volume between 5 and 5000 milliliters."}
    with URINE_LOG_LOCK:
        payload = load_urine_log_payload()
        existing = next((item for item in payload["entries"] if item["id"] == entry["id"]), None)
        if existing:
            entry = existing
        else:
            payload["entries"].append(entry)
            payload["entries"].sort(key=lambda item: (item["date"], item["time"], item["createdAt"]))
            payload["updatedAt"] = utc_iso_now()
            write_urine_log(payload)
    return 200, {"ok": True, "entry": entry, "message": f"Logged {entry['volumeMl']} milliliters of urine at {entry['time']}."}


def clean_water_entry(value, now=None):
    if not isinstance(value, dict):
        return None
    try:
        amount_ml = int(round(float(value.get("amountMl", value.get("amount", 0)))))
    except (TypeError, ValueError, OverflowError):
        return None
    if not 1 <= amount_ml <= 5000:
        return None
    now = (now or datetime.now(timezone.utc)).astimezone(PERSONAL_TIME_ZONE)
    date = clean_time_text(value.get("date"), 10) or now.strftime("%Y-%m-%d")
    entry_time = clean_time_text(value.get("time"), 5) or now.strftime("%H:%M")
    try:
        date = datetime.strptime(date, "%Y-%m-%d").date().isoformat()
        entry_time = datetime.strptime(entry_time, "%H:%M").strftime("%H:%M")
    except ValueError:
        return None
    return {
        "id": clean_time_text(value.get("id"), 160) or f"water-{uuid.uuid4().hex}",
        "date": date,
        "time": entry_time,
        "amountMl": amount_ml,
        "source": clean_time_text(value.get("source"), 40) or "siri",
        "createdAt": clean_time_text(value.get("createdAt"), 40) or now.isoformat(timespec="milliseconds"),
    }


def load_water_log_payload(*, strict=False):
    try:
        with WATER_LOG_DATA_PATH.open("r", encoding="utf-8") as handle:
            payload = json.load(handle)
    except FileNotFoundError:
        payload = DEFAULT_WATER_LOG_PAYLOAD.copy()
    if not isinstance(payload, dict) or not isinstance(payload.get("entries"), list):
        raise RuntimeError("Invalid water history")
    incoming = payload["entries"]
    entries = []
    seen = set()
    for item in incoming:
        entry = clean_water_entry(item)
        if entry and entry["id"] not in seen:
            if not clean_time_text(item.get("createdAt"), 40):
                entry["createdAt"] = ""
            seen.add(entry["id"])
            entries.append(entry)
    entries.sort(key=lambda item: (item["date"], item["time"], item["createdAt"]))
    if strict and entries != incoming:
        raise RuntimeError("Check existing water entries before importing")
    return {**payload, "entries": entries, "updatedAt": payload.get("updatedAt")}


def write_water_log(payload):
    atomic_write(WATER_LOG_DATA_PATH, payload)


def kpi_api_request(params):
    # Use the website's existing Apps Script parameter format. Never send the
    # Personal key upstream or expose upstream URLs/errors to clients or logs.
    url = KPI_API_URL + "?" + urllib.parse.urlencode(params)
    try:
        with urllib.request.urlopen(url, timeout=20) as response:
            result = json.loads(response.read(128 * 1024).decode("utf-8"), parse_float=Decimal)
    except (OSError, ValueError, RecursionError, http.client.HTTPException):
        raise RuntimeError("KPI service unavailable") from None
    if not isinstance(result, dict):
        raise RuntimeError("Invalid KPI response")
    return result


def kpi_clock(value):
    """Normalize web clock strings and older spreadsheet date/time cells."""
    if not value:
        return ""
    # Apps Script may serialize a spreadsheet clock as a JavaScript Date.
    # The web form uses the displayed clock, independent of the GMT offset.
    clock = re.fullmatch(r"[A-Za-z]{3} [A-Za-z]{3} \d{1,2} \d{4} (\d\d:\d\d):\d\d GMT[+-]\d{4}(?: \([^)]*\))?",
                         value.strip())
    if clock:
        value = clock[1]
    if re.fullmatch(r"0{1,2}:[0-5]\d\s*am", value.strip(), re.I):
        value = "00:" + value.split(":")[1][:2]
    for pattern in ("%H:%M", "%I:%M %p", "%I:%M%p", "%H:%M:%S", "%I:%M:%S %p"):
        try:
            return datetime.strptime(value.strip(), pattern).strftime("%H:%M")
        except ValueError:
            pass
    if "T" in value:
        instant = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if instant.tzinfo:
            instant = instant.astimezone(PERSONAL_TIME_ZONE)
        return instant.strftime("%H:%M")
    raise ValueError("Invalid stop time")


def sleep_tracking():
    # The sheet has no sleepTracked column. This companion file is private
    # to the API, and all access is serialized with the daily/water lock.
    try:
        values = parse_unique_json(WATER_LOG_DATA_PATH.with_name("kpi-sleep-tracked.json").read_bytes())
    except FileNotFoundError:
        return {}
    if not isinstance(values, dict) or any(
        value not in ("Yes", "No") or datetime.strptime(day, "%Y-%m-%d").date().isoformat() != day
        for day, value in values.items()
    ):
        raise RuntimeError("Invalid sleep tracking history")
    return values


class LegacyWaterError(ValueError):
    response = {"ok": False, "error": "legacy_water",
                "message": "This date has a decimal water value with unknown units. Check the original record before changing water."}


def water_milliliters(value):
    if not value or re.fullmatch(r"0+\.0+", value):
        return 0
    if not re.fullmatch(r"[0-9]+", value):
        raise LegacyWaterError
    return int(value)


def kpi_fields(day):
    raw = kpi_api_request({"action": "getForDate", "date": day})
    if not isinstance(raw.get("found"), bool) or raw.get("error") or raw.get("success") is False:
        raise RuntimeError("Could not read KPI date")
    if raw.get("date") and str(raw["date"]).split("T")[0] != day:
        raise RuntimeError("Unexpected KPI date")
    fields = {}
    for key in KPI_SHEET_FIELDS:
        value = raw.get(key) if raw["found"] else None
        if value is None:
            value = ""
        elif isinstance(value, Decimal):
            value = str(value) if key == "water" or value % 1 else int(value)
        if type(value) not in (str, int, float):
            raise RuntimeError("Invalid KPI field")
        fields[key] = str(value)
    try:
        fields["stopWaterTime"] = kpi_clock(fields["stopWaterTime"])
    except (ValueError, OverflowError):
        raise RuntimeError("Invalid KPI stop time") from None
    return fields


def kpi_save(day, fields):
    update = {"action": "update", "date": day, **{k: fields[k] for k in KPI_SHEET_FIELDS}}
    if fields["stopWaterTime"]:
        hour, minute = map(int, fields["stopWaterTime"].split(":"))
        update["stopWaterTime"] = f"{(hour - 1) % 12 + 1}:{minute:02d} {'PM' if hour >= 12 else 'AM'}"
    result = kpi_api_request(update)
    if result.get("success") is not True:
        raise RuntimeError("KPI update failed")
    saved = kpi_fields(day)
    if saved != fields:
        raise RuntimeError("KPI update could not be verified")
    return saved


def save_water_reduction(day, before, remaining):
    # Apps Script skips empty fields on general check-ins. A reduction with no
    # remaining drink time updates only P:Q and compares the previous pair
    # under its writer lock. A final deletion stores two truly empty cells.
    response = kpi_api_request({
        "action": "update", "date": day, "previousWater": before["water"],
        "previousStopWaterTime": before["stopWaterTime"],
        "water": remaining or "0", "stopWaterTime": "",
    })
    if response.get("success") is not True or response.get("waterUpdated") is not True:
        raise RuntimeError("Water changed or the worksheet could not confirm the update")
    saved = kpi_fields(day)
    if saved["water"] != remaining or saved["stopWaterTime"] != "":
        raise RuntimeError("Could not verify the remaining water and empty stop time")
    return saved


def validate_kpi_changes(base, changes):
    if not isinstance(base, dict) or not isinstance(changes, dict) or not changes.keys() <= base.keys() <= KPI_FIELDS:
        raise ValueError
    if not all(isinstance(v, str) for v in (*base.values(), *changes.values())):
        raise ValueError
    for key, value in changes.items():
        if not value:
            continue
        if key in KPI_CHOICES and value not in ("Yes", "No", "NA"):
            raise ValueError
        if key in KPI_BINARY and value not in ("Yes", "No"):
            raise ValueError
        if key in KPI_MAXIMUMS and (not re.fullmatch("[0-9]{1,5}", value) or int(value) > KPI_MAXIMUMS[key]):
            raise ValueError
        if key in KPI_REASONS and (len(value) > 500 or value.lstrip().startswith("=")
                                   or any(ord(c) < 32 or 0xD800 <= ord(c) <= 0xDFFF for c in value)):
            raise ValueError
        if key == "stopWaterTime" and not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value):
            raise ValueError


def kpi_day(day, changes=None, base=None):
    # The legacy service writes an entire day. Share the water lock and merge
    # only touched fields into a fresh read so unrelated edits survive.
    with WATER_LOG_LOCK:
        tracked = sleep_tracking()
        history = water_history(day)
        current = kpi_fields(day)
        current["sleepTracked"] = tracked.get(day, "")
        if changes:
            if any(current[k] not in (base[k], v) for k, v in changes.items()):
                return 409, {"ok": False, "error": "conflict", "date": day, "fields": current}
            if changes.keys() & {"water", "stopWaterTime"}:
                if "water" in changes:
                    water_milliliters(current["water"])
                settle_water(history, day, current)
                if "water" in changes:
                    itemized = sum(item["amountMl"] for item in history["entries"] if item["date"] == day)
                    if int(changes["water"] or 0) < itemized:
                        return 422, {"ok": False, "error": "water_below_entries",
                                     "message": "The total is lower than your logged drinks. Correct individual drinks in Water history."}
            updated = {**current, **changes}
            if (changes.keys() <= {"water", "stopWaterTime"} and changes.get("water") == ""
                    and not updated["stopWaterTime"] and (current["water"] or current["stopWaterTime"])):
                current.update(save_water_reduction(day, current, ""))
            elif any(updated[k] != current[k] for k in KPI_SHEET_FIELDS):
                saved = kpi_save(day, {k: updated[k] for k in KPI_SHEET_FIELDS})
                current.update(saved)
            if updated["sleepTracked"] != current["sleepTracked"]:
                if updated["sleepTracked"]:
                    tracked[day] = updated["sleepTracked"]
                else:
                    tracked.pop(day, None)
                atomic_write(WATER_LOG_DATA_PATH.with_name("kpi-sleep-tracked.json"), tracked)
                checked = sleep_tracking()
                if checked != tracked:
                    raise RuntimeError("Sleep tracking update could not be verified")
                current["sleepTracked"] = checked.get(day, "")
    return 200, {"ok": True, "date": day, "fields": current}


def settle_water(payload, day, current):
    # A crash or lost reply can happen after Sheets commits but before the
    # local event file is written. Recover the saved event before adding more.
    pending = payload.get("pending", {}).get(day)
    if not pending:
        return
    observed = [current["water"], current["stopWaterTime"]]
    # Older final deletions wrote numeric 0 and left the previous time behind.
    # Recover only an exact interrupted deletion of the sole item, never a
    # manually entered zero, a changed timestamp or a remaining legacy balance.
    if pending["entry"] is None and pending["after"] == ["0", ""] and observed != pending["before"]:
        items = [e for e in payload["entries"] if e["date"] == day]
        if (len(items) != 1 or items[0]["id"] != pending["id"]
                or pending["before"][0] != str(items[0]["amountMl"])
                or observed[0] not in ("0", "") or observed[1] not in ("", pending["before"][1])):
            raise RuntimeError("Check water history before retrying")
        if observed != ["", ""]:
            current.update(save_water_reduction(day, current, ""))
        observed = pending["after"] = ["", ""]
    if observed == pending["after"]:
        entries = [item for item in payload["entries"] if item["id"] != pending["id"]]
        if pending["entry"]:
            entries.append(pending["entry"])
        payload["entries"] = sorted(entries, key=lambda item: (item["date"], item["time"], item["createdAt"]))
        payload["updatedAt"] = utc_iso_now()
    elif observed != pending["before"]:
        raise RuntimeError("Check water history before retrying")
    del payload["pending"][day]
    write_water_log(payload)


class HydrationConflict(Exception):
    pass


def water_history(day=None):
    # Called under WATER_LOG_LOCK. A reader must never see an old event ID on
    # one day together with the new totals for the other. Unrelated check-ins
    # can still proceed while a move awaits a worksheet retry.
    payload = load_water_log_payload()
    move = payload.get("pendingMove")
    if move and (day is None or day in move["rows"]):
        finish_water_move(payload)
    return payload


def water_balance(payload, day, current, original, replacement, legacy_stops):
    """Compute one day's balance, retaining any older non-itemized amount."""
    events = [item for item in payload["entries"] if item["date"] == day]
    itemized = sum(item["amountMl"] for item in events)
    extra = max(0, water_milliliters(current["water"]) - itemized)
    stop = current["stopWaterTime"]
    if not extra or not stop:
        legacy_stops.pop(day, None)
    elif not any(item["time"] == stop for item in events):
        legacy_stops[day] = stop
    if original:
        events = [item for item in events if item["id"] != original["id"]]
    if replacement:
        events.append(replacement)
    total = extra + sum(item["amountMl"] for item in events)
    stop = max([legacy_stops.get(day, "")] + [item["time"] for item in events])
    return {"water": str(total) if total else "", "stopWaterTime": stop if total else ""}


def write_water_balance(day, current, after):
    if not after["stopWaterTime"]:
        return save_water_reduction(day, current, after["water"])
    return kpi_save(day, {**current, **after})


def water_pair(fields):
    return {key: fields[key] for key in ("water", "stopWaterTime")}


def finish_water_move(payload, initial=None):
    # Sheets writes one row at a time. Only replay absolute balances, never
    # increments. Keep the ID on its original date until both writes verify.
    move = payload["pendingMove"]
    origin, destination = move["original"]["date"], move["entry"]["date"]
    rows = move["rows"]
    if move["original"] not in payload["entries"]:
        raise RuntimeError("Water entry changed during move")
    observed = initial or {day: kpi_fields(day) for day in (origin, destination)}
    if initial is None and all(water_pair(observed[d]) == rows[d]["before"] for d in rows):
        # A failure before any write leaves nothing to apply on a refresh.
        del payload["pendingMove"]
        write_water_log(payload)
        return
    for day in rows:
        if water_pair(observed[day]) not in (rows[day]["before"], rows[day]["after"]):
            raise RuntimeError("Water balance changed during move")
    if (water_pair(observed[origin]) == rows[origin]["after"] and
            water_pair(observed[destination]) != rows[destination]["after"]):
        # Our writer always saves the destination first. An out-of-order
        # change can only be a different writer, never a retry to apply.
        raise RuntimeError("Destination changed during move")
    # Verify that the destination is writable before reducing the original.
    for day in (destination, origin):
        after = rows[day]["after"]
        if water_pair(observed[day]) == after:
            continue
        current = kpi_fields(day) if day == origin else observed[day]
        if water_pair(current) != rows[day]["before"]:
            raise RuntimeError("Water balance changed during move")
        saved = write_water_balance(day, current, after)
        if water_pair(saved) != after:
            raise RuntimeError("Could not verify water move")
    # A legacy spreadsheet editor doesn't take the local API lock.
    if water_pair(kpi_fields(destination)) != rows[destination]["after"]:
        raise RuntimeError("Destination changed during move")
    payload["entries"].remove(move["original"])
    payload["entries"].append(move["entry"])
    payload["entries"].sort(key=lambda item: (item["date"], item["time"], item["createdAt"]))
    payload["updatedAt"] = utc_iso_now()
    payload["legacyStops"] = move["legacyStops"]
    del payload["pendingMove"]
    write_water_log(payload)


def move_water(payload, original, entry):
    origin, destination = original["date"], entry["date"]
    observed = {day: kpi_fields(day) for day in (origin, destination)}
    for day, fields in observed.items():
        settle_water(payload, day, fields)
    if original not in payload["entries"]:
        raise HydrationConflict
    stops = dict(payload.get("legacyStops", {}))
    rows = {}
    for day, current in observed.items():
        after = water_balance(payload, day, current, original if day == origin else None,
                              entry if day == destination else None, stops)
        rows[day] = {"before": water_pair(current), "after": after}
    payload["pendingMove"] = {"original": original, "entry": entry, "rows": rows, "legacyStops": stops}
    write_water_log(payload)
    finish_water_move(payload, observed)
    return int(rows[destination]["after"]["water"]), entry


def change_water(payload, entry, *, original=None, delete=False, conditional=False):
    day = entry["date"]
    current = kpi_fields(day)
    settle_water(payload, day, current)
    total = water_milliliters(current["water"])
    matched = next((item for item in payload["entries"] if item["id"] == entry["id"]), None)
    # A lost spreadsheet reply may have advanced or removed the matched row.
    # Recheck it before even treating an apparent replay as a successful edit.
    if conditional and matched != original:
        raise HydrationConflict
    same_entry = matched and all(matched[k] == entry[k] for k in ("date", "time", "amountMl"))
    if (matched is None and delete) or (same_entry and not delete):
        return total, matched
    if matched != original:
        raise RuntimeError("Water entry changed")

    updated = water_balance(payload, day, current, original, None if delete else entry,
                            payload.setdefault("legacyStops", {}))
    # One private intent per day. Only confirmed entries appear in GET.
    payload.setdefault("pending", {})[day] = {
        "id": entry["id"], "entry": None if delete else entry,
        "before": [current["water"], current["stopWaterTime"]],
        "after": [updated["water"], updated["stopWaterTime"]],
    }
    write_water_log(payload)
    saved = write_water_balance(day, current, updated) if updated != water_pair(current) else current
    settle_water(payload, day, saved)
    return int(updated["water"] or 0), entry


def add_water_entry(incoming, now=None):
    entry = clean_water_entry(incoming, now=now)
    if not entry:
        return 400, {"ok": False, "error": "invalid_entry", "message": "Enter a water amount between 1 and 5000 milliliters."}
    with WATER_LOG_LOCK:
        payload = water_history()
        # Imported IDs never came through the add route. Even a pending
        # deletion that settles during a retry cannot make them new again.
        if entry["id"] in payload.get("browserIds", []) or entry["id"] in payload.get("browserCopies", {}):
            return 409, {"ok": False, "error": "browser_entry_already_processed"}
        day_total, entry = change_water(payload, entry)
    return 200, {"ok": True, "entry": entry, "totalMl": day_total, "message": f"Logged {entry['amountMl']} milliliters of water. Today's total is {day_total} milliliters."}


def hydration_revision(entry):
    canonical = json.dumps(entry, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def hydration_item(entry):
    # Revisions describe a response. Never add them to the entries on disk.
    return {**entry, "revision": hydration_revision(entry)}


def retired_browser_ids(payload):
    # A tab with an old local copy must not recreate a drink after a phone
    # deletion or separate a pair the user chose to count once.
    deleted = set(payload.get("browserIds", [])) - {e["id"] for e in payload["entries"]}
    return sorted(deleted.union(payload.get("browserCopies", {})))


def browser_water_candidates(body):
    if not isinstance(body, dict) or body.get("mode") not in ("preview", "import", "combine"):
        raise ValueError
    applying = body["mode"] != "preview"
    if set(body) != ({"mode", "entries", "expected"} if applying else {"mode", "entries"}):
        raise ValueError
    if not isinstance(body["entries"], list) or not body["entries"]:
        raise ValueError
    grouped, seen = {}, set()
    for e in body["entries"]:
        if not isinstance(e, dict) or set(e) != {"id", "date", "time", "amountMl", "createdAt"}:
            raise ValueError
        if (not all(isinstance(e[k], str) for k in ("id", "date", "time", "createdAt"))
                or not re.fullmatch(r"water-[0-9]{13}-[0-9a-f]{1,32}", e["id"]) or e["id"] in seen
                or type(e["amountMl"]) is not int or not 1 <= e["amountMl"] <= 5000
                or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z", e["createdAt"])):
            raise ValueError
        datetime.fromisoformat(e["createdAt"].replace("Z", "+00:00"))
        # The browser creation timestamp is independent of the day picked in
        # Water History. Never infer the calendar day or local clock from UTC.
        entry = {**e, "source": "site"}
        if clean_water_entry(entry) != entry:
            raise ValueError
        seen.add(e["id"])
        grouped.setdefault(e["date"], []).append(entry)
    expected = body.get("expected")
    if applying and (not isinstance(expected, dict) or set(expected) != set(grouped) or
                     any(not isinstance(t, str) or not re.fullmatch("[0-9a-f]{64}", t) for t in expected.values())):
        raise ValueError
    return grouped, expected, body["mode"] == "combine"


def browser_water_rows(days):
    # One bounded, read-only worksheet snapshot per batch. Never send
    # browser records, keys or ID lists to the spreadsheet service.
    limit = 4 * 1024 * 1024
    try:
        with urllib.request.urlopen(KPI_API_URL + "?action=getData", timeout=20) as response:
            data = response.read(limit + 1)
        if len(data) > limit:
            raise RuntimeError("KPI history too large")
        rows = json.loads(data.decode("utf-8"), parse_float=Decimal)
    except (OSError, ValueError, RecursionError, http.client.HTTPException):
        raise RuntimeError("Could not read KPI history") from None
    if not isinstance(rows, list) or not all(isinstance(r, dict) and isinstance(r.get("date"), str) for r in rows):
        raise RuntimeError("Invalid KPI history")
    result = {}
    for row in rows:
        day = row["date"]
        if day in days:
            result[day] = row if day not in result else None
    return result


def browser_water_pair(entries, excess):
    # Only offer a choice if exactly one pair has identical local times
    # and amounts and that one extra copy accounts for the entire gap.
    matches = {}
    for entry in entries:
        key = (entry["time"], entry["amountMl"])
        matches.setdefault(key, []).append(entry)
    repeats = [group for group in matches.values() if len(group) > 1]
    if len(repeats) == 1 and len(repeats[0]) == 2 and repeats[0][0]["amountMl"] == excess:
        return sorted(repeats[0], key=lambda e: (e["createdAt"], e["id"]))


def sync_browser_water(grouped, expected, combine=False):
    # Unlike logging a new drink this operation never modifies a sheet row.
    # The saved calendar total must already include all candidate drinks.
    # Do not recover pending writes as a side effect here.
    with WATER_LOG_LOCK:
        payload = load_water_log_payload(strict=True)
        known = set(payload.get("browserIds", [])).union(payload.get("browserCopies", {}))
        saved = {}
        for e in payload["entries"]:
            saved.setdefault(e["date"], []).append(e)
            known.add(e["id"])
        pending = payload.get("pending", {})
        pending_ids = {p.get("id") for p in pending.values()}
        moving = payload.get("pendingMove", {}).get("rows", {})
        rows = browser_water_rows(grouped)
        results, added = [], []
        for day, entries in sorted(grouped.items()):
            result = {"date": day, "count": len(entries), "status": "review"}
            results.append(result)
            ids = {e["id"] for e in entries}
            if day in pending or day in moving or ids & pending_ids:
                result["reason"] = "pending"
                continue
            if ids <= known:
                result["status"] = "known"
                continue
            if ids & known:
                result["reason"] = "changed"
                continue
            current = saved.get(day, [])
            row = rows.get(day)
            if not row:
                result["reason"] = "missing_day"
                continue
            try:
                total = water_milliliters(str(row.get("water") or ""))
                stop = kpi_clock(str(row.get("stopWaterTime") or ""))
            except (ValueError, OverflowError):
                result["reason"] = "invalid_balance"
                continue
            # An older day may combine a manually entered balance with
            # timestamped drinks. Only allocate existing, unitemized mL.
            drinks = current + entries
            itemized = sum(e["amountMl"] for e in drinks)
            result.update(savedMl=total, itemizedMl=itemized, savedStop=stop,
                          lastDrink=max(e["time"] for e in drinks))
            shared = {(e["time"], e["amountMl"]) for e in current}
            if any((e["time"], e["amountMl"]) in shared for e in entries):
                result["reason"] = "possible_duplicate"
                continue
            # A manual stop can differ from the latest timed drink. Keep
            # both as recorded, and invalidate previews when either changes.
            token = hydration_revision([total, stop, current, sorted(entries, key=lambda e: e["id"])])
            if itemized > total:
                pair = browser_water_pair(entries, itemized - total)
                if not pair:
                    result["reason"] = "amount_mismatch"
                    continue
                keep, copy = pair
                if not combine:
                    result.update(reason="repeated_pair", token=token, keepId=keep["id"], copyId=copy["id"],
                                  repeatTime=copy["time"], repeatMl=copy["amountMl"])
                    continue
            elif combine:
                result["reason"] = "changed"
                continue
            if expected is None:
                result.update(status="ready", token=token)
            elif expected[day] != token:
                result["reason"] = "changed"
            else:
                if combine:
                    # Retain the complete second record for recovery, outside
                    # the active history. Save both sides in one atomic file.
                    payload.setdefault("browserCopies", {})[copy["id"]] = {"entry": copy, "keptId": keep["id"]}
                    entries = [e for e in entries if e["id"] != copy["id"]]
                    itemized = total
                added.extend(entries)
                stops = payload.setdefault("legacyStops", {})
                if total == itemized or not stop:
                    stops.pop(day, None)
                elif all(e["time"] != stop for e in drinks):
                    stops[day] = stop
                elif any(e["time"] == stops.get(day) for e in entries):
                    stops.pop(day, None)
                result["status"] = "imported"
        if added:
            payload["entries"].extend(added)
            payload["entries"].sort(key=lambda e: (e["date"], e["time"], e["createdAt"]))
            payload["browserIds"] = sorted(set(payload.get("browserIds", [])) | {e["id"] for e in added})
            payload["updatedAt"] = utc_iso_now()
            write_water_log(payload)
        return {"ok": True, "days": results}


def hydration_edit(kind, original, incoming, *, legacy, conditional):
    volume = "amountMl" if kind == "water" else "volumeMl"
    editable = {"time", volume}
    if kind == "urine":
        editable.update(("color", "urgency"))
    if not isinstance(incoming, dict):
        raise ValueError
    day = incoming.get("date", original["date"])
    if not isinstance(day, str) or datetime.strptime(day, "%Y-%m-%d").date().isoformat() != day:
        raise ValueError
    # A day change affects two histories. Even the legacy site needs the
    # current revision and a complete edit to move an entry.
    if day != original["date"] and (not conditional or not editable.issubset(incoming)):
        raise ValueError
    if legacy:
        # Older dashboards submit the whole cached object and may edit a
        # subset. Never copy its immutable fields or cache flags into storage.
        fixed = {"id", "source", "createdAt"}
        if (not editable.intersection(incoming) or set(incoming) - editable - fixed - {"date", "synced", "revision"}
                or any(incoming[k] != original[k] for k in fixed.intersection(incoming))):
            raise ValueError
    elif set(incoming) - {"date"} != editable:
        raise ValueError
    updated = {**original, "date": day, **{k: incoming[k] for k in editable if k in incoming}}
    if not isinstance(updated["time"], str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", updated["time"], re.ASCII):
        raise ValueError
    if type(updated[volume]) is not int or not (1 if kind == "water" else 5) <= updated[volume] <= 5000:
        raise ValueError
    if kind == "urine":
        # Keep older dictation labels when changing just time or volume.
        if updated["color"] not in ("", "Colorless", "Pale yellow", "Yellow", "Dark yellow", original["color"]):
            raise ValueError
        if updated["urgency"] not in ("", "Mild", "Moderate", "Strong", original["urgency"]):
            raise ValueError
    return updated


def mutate_hydration(kind, entry_id, edits, revision, *, legacy):
    water = kind == "water"
    with WATER_LOG_LOCK if water else URINE_LOG_LOCK:
        payload = water_history() if water else load_urine_log_payload()
        original = next((e for e in payload["entries"] if e["id"] == entry_id), None)
        if revision and (original is None or not hmac.compare_digest(revision, hydration_revision(original))):
            raise HydrationConflict
        delete = edits is None
        if original is None:
            if delete:
                return 200, {"ok": True, "deleted": False, "totalMl": None}
            return 404, {"ok": False, "error": "entry_not_found"}
        entry = original if delete else hydration_edit(kind, original, edits, legacy=legacy,
                                                        conditional=revision is not None)
        total = None
        if water and entry["date"] != original["date"]:
            total, entry = move_water(payload, original, entry)
        elif water:
            total, entry = change_water(payload, entry, original=original, delete=delete,
                                        conditional=revision is not None)
        elif delete or original != entry:
            payload["entries"] = [e for e in payload["entries"] if e["id"] != entry_id]
            if not delete:
                payload["entries"].append(entry)
                payload["entries"].sort(key=lambda item: (item["date"], item["time"], item["createdAt"]))
            payload["updatedAt"] = utc_iso_now()
            write_urine_log(payload)
        if delete:
            return 200, {"ok": True, "deleted": True, "totalMl": total}
        return 200, {"ok": True, "entry": hydration_item(entry), "totalMl": total}


def load_smart_shopping_payload():
    try:
        with SMART_SHOPPING_DATA_PATH.open("r", encoding="utf-8") as handle:
            payload = json.load(handle)
        return {**DEFAULT_SMART_SHOPPING_PAYLOAD, **payload}
    except (FileNotFoundError, json.JSONDecodeError):
        return DEFAULT_SMART_SHOPPING_PAYLOAD.copy()

def clean_smart_shopping_payload(payload):
    payload = payload if isinstance(payload, dict) else {}
    cleaned = DEFAULT_SMART_SHOPPING_PAYLOAD.copy()
    for key in ("itemEdits", "itemAdds", "itemPurchases", "itemRemovals", "itemRestorations", "itemMoves", "priceHistory"):
        value = payload.get(key, {})
        cleaned[key] = value if isinstance(value, dict) else {}
    value = payload.get("customBrandOptions", [])
    cleaned["customBrandOptions"] = value if isinstance(value, list) else []
    cleaned["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    return cleaned

def merge_smart_shopping_history(existing, incoming):
    # Retain history when an older or offline client uploads a stale snapshot.
    merged = {}
    for history in (existing, incoming):
        if not isinstance(history, dict):
            continue
        for key, entries in history.items():
            if not isinstance(entries, list):
                continue
            by_id = {entry["id"]: entry for entry in merged.get(key, [])}
            for entry in entries:
                if isinstance(entry, dict) and isinstance(entry.get("id"), str):
                    # Deletions win over stale snapshots from other devices.
                    previous = by_id.get(entry["id"])
                    if previous is None or (not previous.get("deletedAt") and (
                        entry.get("deletedAt") or
                        (entry.get("dateUpdatedAt") or "") > (previous.get("dateUpdatedAt") or "")
                    )):
                        by_id[entry["id"]] = entry
            merged[key] = list(by_id.values())
    return merged


def write_smart_shopping(payload):
    atomic_write(SMART_SHOPPING_DATA_PATH, payload)
    return {"status": "stored"}


def write_question_progress(payload):
    atomic_write(QUESTION_PROGRESS_DATA_PATH, payload)
    return {"status": "stored"}


def write_learning_english_custom(payload):
    atomic_write(LEARNING_ENGLISH_CUSTOM_DATA_PATH, payload)
    if LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH:
        atomic_write(LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH, payload)
    git_result = sync_learning_english_custom_to_git(payload)
    if LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH:
        atomic_write(LEARNING_ENGLISH_CUSTOM_PUBLIC_PATH, payload)
    return git_result


def travel_key(role):
    label = f"personal/traveling/italy-2027/v1/{role}".encode()
    digest = hmac.digest(TRAVEL_ADMIN_KEY.encode(), label, "sha256")
    return base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")


def travel_keys():
    # Keep existing callers and old pairing codes unchanged. The owner code
    # is returned only by a separate, authenticated publisher request.
    return travel_key("read"), travel_key("write"), travel_key("edit")


def contains_travel_key(text):
    return any(key in text for key in (TRAVEL_ADMIN_KEY, *travel_keys(), travel_key("owner")))


def parse_unique_json(raw):
    def unique_fields(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError("duplicate field")
        return result

    return json.loads(raw.decode("utf-8"), object_pairs_hook=unique_fields)


@lru_cache(maxsize=1)
def study_word_ids(path):
    # Read the trusted checkout on first use. A missing or broken deck must
    # disable only word sync, never broaden the set of writable IDs.
    with path.open("rb") as handle:
        raw = handle.read(1024 * 1024 + 1)
    if len(raw) > 1024 * 1024:
        raise ValueError("oversized study deck")
    deck = parse_unique_json(raw)
    words = deck.get("words") if isinstance(deck, dict) else None
    if not isinstance(words, list) or len(words) != 407:
        raise ValueError("invalid study deck")
    ids = set()
    for word in words:
        key = word.get("id") if isinstance(word, dict) else None
        if (not isinstance(key, str) or key in ids or len(key) > 64 or not key.isascii()
                or not key.islower() or not key.replace("'", "").isalpha()):
            raise ValueError("invalid study word")
        ids.add(key)
    return frozenset(ids)


def valid_word_status(value):
    return isinstance(value, str) and value in WORD_STATUSES


def validate_word_changes(incoming, ids):
    if not isinstance(incoming, dict) or incoming.keys() != {"changes"}:
        raise ValueError("expected changes")
    changes = incoming["changes"]
    if not isinstance(changes, dict) or not changes or not changes.keys() <= ids:
        raise ValueError("invalid words")
    for edit in changes.values():
        if (not isinstance(edit, dict) or not edit.keys() <= {"base", "value"}
                or not valid_word_status(edit.get("value"))
                or (edit.get("base") is not None and not valid_word_status(edit["base"]))):
            raise ValueError("invalid word edit")
    return changes


def load_word_progress(ids):
    # Never turn an unreadable or unrecognized store into an empty snapshot.
    path = WORD_PROGRESS_DATA_PATH
    if path.is_symlink() or path in (QUESTION_PROGRESS_DATA_PATH, DATA_PATH):
        raise ValueError("unexpected word progress path")
    try:
        with path.open("rb") as handle:
            raw = handle.read(WORD_PROGRESS_MAX_BYTES + 1)
    except FileNotFoundError:
        return {"progress": {}, "updatedAt": None}
    if len(raw) > WORD_PROGRESS_MAX_BYTES:
        raise ValueError("oversized word progress")
    payload = parse_unique_json(raw)
    if not isinstance(payload, dict) or payload.keys() != {"progress", "updatedAt"}:
        raise ValueError("invalid word progress")
    progress = payload["progress"]
    if (not isinstance(progress, dict) or not progress.keys() <= ids
            or not all(valid_word_status(value) for value in progress.values())):
        raise ValueError("invalid word marks")
    timestamp = payload["updatedAt"]
    if timestamp is not None:
        if not isinstance(timestamp, str) or not timestamp.endswith("Z"):
            raise ValueError("invalid word progress timestamp")
        datetime.fromisoformat(timestamp[:-1] + "+00:00")
    return payload


def word_progress_snapshot(ids, changes=None):
    with WORD_PROGRESS_LOCK:
        payload = load_word_progress(ids)
        if changes is None:
            return payload
        progress = payload["progress"]
        conflicts = []
        changed = False
        for key, edit in changes.items():
            current = progress.get(key)
            if current == edit["value"]:
                continue  # A retry after a lost reply is already satisfied.
            if current != edit.get("base"):
                conflicts.append(key)
                continue
            # Explicit "auto" clears a default. Missing means never edited.
            progress[key] = edit["value"]
            changed = True
        if changed:
            payload["updatedAt"] = utc_iso_now()
            atomic_write(WORD_PROGRESS_DATA_PATH, payload)
        return dict(payload, ok=True, conflicts=sorted(conflicts))


def validate_travel_trip(trip):
    """Check the version 1 Swift decoding contract before replacing a good plan."""
    def require(condition):
        if not condition:
            raise ValueError("invalid trip")

    def fields(item, required, optional="", other=""):
        require(isinstance(item, dict))
        require(item.keys() <= set((required + " " + optional + " " + other).split()))
        for key in required.split():
            require(isinstance(item.get(key), str) and item[key].strip())
        for key in optional.split():
            require(item.get(key) is None or isinstance(item[key], str))

    def calendar_date(value):
        require(isinstance(value, str) and len(value) == 10)
        require(datetime.strptime(value, "%Y-%m-%d").date().isoformat() == value)

    def coordinate(point):
        require(isinstance(point, dict) and point.keys() == {"latitude", "longitude"})
        for name, bound in (("latitude", 90), ("longitude", 180)):
            require(type(point[name]) in (int, float) and -bound <= point[name] <= bound)

    fields(trip, "id title", "lodgingNote", "schemaVersion days stays")
    require(type(trip.get("schemaVersion")) is int and trip["schemaVersion"] == 1)
    require(trip["id"] == "italy-2027")
    require(isinstance(trip.get("stays"), list))
    require(isinstance(trip.get("days"), list) and trip["days"])
    stay_ids, visit_ids = set(), set()
    for stay in trip["stays"]:
        fields(stay, "id name heading address checkIn checkOut", other="coordinate notes checkoutNotes")
        require(stay["id"] not in stay_ids)
        stay_ids.add(stay["id"])
        calendar_date(stay["checkIn"])
        calendar_date(stay["checkOut"])
        require(stay["checkIn"] < stay["checkOut"])
        coordinate(stay.get("coordinate"))
        for key in ("notes", "checkoutNotes"):
            if stay.get(key) is not None:
                require(isinstance(stay[key], dict))
                for date, text in stay[key].items():
                    calendar_date(date)
                    require(isinstance(text, str))

    previous = ""
    for day in trip["days"]:
        fields(day, "date city area tip", "flight lodgingNote note subheading", "visits")
        calendar_date(day["date"])
        require(day["date"] > previous)
        previous = day["date"]
        require(isinstance(day.get("visits"), list) and day["visits"])
        for visit in day["visits"]:
            fields(visit, "id en zh kind",
                   "labelEn labelZh entry visitNote placeNote stayID arrive depart "
                   "inboundMode duration ticketURL ticketLabel",
                   "transfer indoor coordinate before after")
            require(visit["id"] not in visit_ids)
            visit_ids.add(visit["id"])
            require(isinstance(visit.get("transfer"), bool) and isinstance(visit.get("indoor"), bool))
            require(visit.get("stayID") is None or visit["stayID"] in stay_ids)
            if visit.get("coordinate") is not None:
                coordinate(visit["coordinate"])
            for key in ("before", "after"):
                require(isinstance(visit.get(key), list))
                for waypoint in visit[key]:
                    fields(waypoint, "en zh", other="coordinate")
                    if waypoint.get("coordinate") is not None:
                        coordinate(waypoint["coordinate"])
            if visit.get("ticketURL") is not None:
                url = visit["ticketURL"]
                require(not any(c.isspace() or ord(c) < 32 or c in "\\\x7f" for c in url))
                parts = urllib.parse.urlsplit(url)
                require(url.startswith("https://") and parts.hostname and parts.username is None)
                require(parts.port is None or parts.port > 0)
                host = parts.hostname.encode("idna").decode("ascii")
                require(len(host) <= 253 and all(
                    label and not label.startswith("-") and not label.endswith("-")
                    and label.replace("-", "").isalnum() for label in host.split(".")))

    # Also reject invalid Unicode and accidental credentials pasted into notes.
    text = json.dumps(trip, ensure_ascii=False, allow_nan=False)
    text.encode("utf-8")
    require(not contains_travel_key(text))


def travel_normalized(value):
    # Swift's Codable omits optional nils. Browser JSON may use explicit null.
    if isinstance(value, dict):
        return {k: travel_normalized(v) for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return [travel_normalized(v) for v in value]
    return value


def merge_travel_plans(base, local, remote, prefer_local=True):
    """Merge validated plans. Conflicts default to the preferred side only on explicit resolution."""
    conflicts = []
    if not prefer_local:
        local, remote = remote, local

    def conflict(label):
        if label not in conflicts and len(conflicts) < 20:
            conflicts.append(label)

    def choose(old, left, right, label):
        if left == old:
            return right
        if right != old and left != right:
            conflict(label)
        return left

    names = {"lodgingNote": "Lodging note", "note": "Day note", "placeNote": "Place note",
             "subheading": "Day heading", "visitNote": "Visit note"}

    def fields(rows, label, excluded=()):
        result = {}
        for key in sorted(set().union(*rows).difference(excluded)):
            value = choose(*(row.get(key) for row in rows), label + " · " + names.get(key, key))
            if value is not None:
                result[key] = value
        return result

    def collection(lists, key, label, merge_row, *, visits=False):
        indexes = [{row[key]: row for row in rows} for rows in lists]
        orders = [list(index) for index in indexes]
        old, left, right = indexes
        warning = ""
        if visits and left.keys() != right.keys():
            warning = ". Stops missing from the selected list will be discarded"
        order = choose(*orders, label + " · Order or membership" + warning)
        # One side can remove a row that the other edited. On resolution, the
        # preferred side owns the conflicting membership, never a partial row.
        for ident in old.keys() - (left.keys() & right.keys()):
            survivor = left.get(ident) or right.get(ident)
            if survivor and survivor != old[ident]:
                conflict(label + " · Removed item was edited" + warning)
                order = orders[1]

        if visits:
            # A leg belongs to the pair (A,B), with some data stored on each
            # visit. Never move A's waypoints to a new destination after sorting.
            legs = []
            clocks = []
            for index, ids in zip(indexes, orders):
                legs.append({(a, b): (index[a]["after"] if a else [],
                                     index[b]["before"] if b else [],
                                     index[b].get("inboundMode") if b else None,
                                     index[b].get("duration") if b else None)
                             for a, b in zip([None] + ids, ids + [None])})
                clocks.append({ident: (row.get("arrive"), row.get("depart"))
                               for ident, row in index.items()})
            for edge in legs[0].keys() - (legs[1].keys() & legs[2].keys()):
                survivor = legs[1].get(edge) or legs[2].get(edge)
                if survivor and survivor != legs[0][edge]:
                    conflict(label + " · Route and order" + warning)
                    order = orders[1]

        result = []
        for number, ident in enumerate(order, 1):
            rows = [index.get(ident) for index in indexes]
            if None in rows:
                # Entirely new item, or a delete/edit conflict resolved above.
                row = choose(*rows, label + " · Added or removed item") or rows[1] or rows[2]
            else:
                row = merge_row(rows, number)
            result.append(dict(row))
        if visits:
            for i, (ident, row) in enumerate(zip(order, result)):
                prefix = f"{label} · Stop {i + 1}"
                pair = choose(*(clock.get(ident) for clock in clocks), prefix + " · Arrival/departure")
                row["arrive"], row["depart"] = pair or clocks[1].get(ident) or clocks[2][ident]
            for i, (a, b) in enumerate(zip([None] + order, order + [None])):
                edge = (a, b)
                values = [mapping.get(edge) for mapping in legs]
                # Only inspect plans that actually contain this ordered pair.
                if values[1] is not None and values[2] is not None:
                    leg = choose(*values, f"{label} · Route {i}")
                else:
                    leg = values[1] or values[2]
                after, before, mode, duration = leg
                if a:
                    result[i - 1]["after"] = after
                if b:
                    result[i].update(before=before, inboundMode=mode, duration=duration)
        return result

    def merge_stay(rows, number):
        label = f"Stay {number}"
        stay = fields(rows, label, {"checkIn", "checkOut", "notes", "checkoutNotes"})
        dates = [(row["checkIn"], row["checkOut"]) for row in rows]
        stay["checkIn"], stay["checkOut"] = choose(*dates, label + " · Dates")
        for key in ("notes", "checkoutNotes"):
            notes = fields([row.get(key, {}) for row in rows], label + " · " + key)
            if notes:
                stay[key] = notes
        return stay

    def merge_day(rows, number):
        label = rows[0]["date"]
        day = fields(rows, label, {"visits"})

        def merge_visit(items, stop):
            return fields(items, f"{label} · Stop {stop}",
                          {"arrive", "depart", "inboundMode", "duration", "before", "after"})

        day["visits"] = collection([row["visits"] for row in rows], "id", label, merge_visit, visits=True)
        return day

    plans = [travel_normalized(plan) for plan in (base, local, remote)]
    trip = fields(plans, "Trip", {"stays", "days"})
    trip["stays"] = collection([plan["stays"] for plan in plans], "id", "Stays", merge_stay)
    trip["days"] = collection([plan["days"] for plan in plans], "date", "Days", merge_day)
    return travel_normalized(trip), conflicts


def load_travel_snapshot():
    try:
        current = parse_unique_json(TRAVEL_DATA_PATH.read_bytes())
    except FileNotFoundError:
        return None
    if not isinstance(current, dict) or current.keys() != {"revision", "updatedAt", "trip"}:
        raise ValueError("invalid stored snapshot")
    revision = current["revision"]
    if not isinstance(revision, str) or uuid.UUID(hex=revision).hex != revision:
        raise ValueError("invalid stored revision")
    datetime.strptime(current["updatedAt"], "%Y-%m-%dT%H:%M:%SZ")
    validate_travel_trip(current["trip"])
    return current


def travel_private_notes(incoming=None, *, publisher=False):
    # Never put private text or pairing details in the shared snapshot. Serialize
    # writes with plan updates, but compare only the edited day's previous text.
    path = TRAVEL_DATA_PATH.with_name(TRAVEL_DATA_PATH.stem + "-notes.json")
    with TRAVEL_LOCK:
        current = load_travel_snapshot()
        if current is None:
            return 404, {"error": "no_snapshot"}
        dates = TRAVEL_NOTE_DATES.intersection(day["date"] for day in current["trip"]["days"])
        try:
            notes = parse_unique_json(path.read_bytes())
        except FileNotFoundError:
            notes = {}
        if not isinstance(notes, dict) or not notes.keys() <= TRAVEL_NOTE_DATES:
            raise ValueError("invalid stored notes")
        for text in notes.values():
            if not isinstance(text, str) or len(text.encode()) > TRAVEL_NOTE_MAX_BYTES or contains_travel_key(text):
                raise ValueError("invalid stored note")
        status = 200
        if incoming is not None:
            date, base, text = incoming["date"], incoming["base"], incoming["text"]
            if date not in dates:
                return 400, {"error": "invalid_date"}
            existing = notes.get(date, "")
            if text != existing:
                if base != existing:
                    status = 409
                else:
                    if text:
                        notes[date] = text
                    else:
                        notes.pop(date)
                    atomic_write(path, notes)
        result = {"notes": {date: text for date, text in notes.items() if text and date in dates}}
        if incoming is None and publisher:
            result["ownerKey"] = travel_key("owner")
        return status, result


def travel_snapshot(incoming=None, *, editor=False):
    # The service runs one ThreadingHTTPServer with concurrent request handlers.
    # Keep the read, revision check and atomic replacement in one critical section.
    with TRAVEL_LOCK:
        current = load_travel_snapshot()
        if incoming is None:
            if current is None:
                return 404, {"error": "no_snapshot"}
            return 200, current

        revision = current["revision"] if current else None
        stale = incoming["baseRevision"] != revision
        v2 = "baseTrip" in incoming
        resolving = "preferLocal" in incoming
        trip = incoming["trip"]

        def conflict(*reasons):
            result = {"revision": revision, "updatedAt": current["updatedAt"] if current else None}
            if v2:
                result.update(trip=current["trip"] if current else None, conflicts=list(reasons))
            return 409, result

        if editor and not current:
            return conflict("No published trip")
        if v2 and (stale or resolving):
            if current is None or incoming["baseTrip"] is None:
                if not current or travel_normalized(current["trip"]) != travel_normalized(trip):
                    return conflict("Trip changed")
            else:
                server_trip = current["trip"]
                undo_conflicts = []
                if "previousTrip" in incoming and travel_normalized(trip) != travel_normalized(server_trip):
                    # A timed-out upload may already have landed. Undo that
                    # attempt in memory before applying the latest draft. Keep
                    # intervening changes unless the user explicitly reviewed
                    # this revision and selected their own conflicting values.
                    server_trip, undo_conflicts = merge_travel_plans(
                        incoming["previousTrip"], incoming["baseTrip"], server_trip,
                        prefer_local=not stale and incoming.get("preferLocal", False))
                trip, conflicts = merge_travel_plans(incoming["baseTrip"], trip, server_trip,
                                                      incoming.get("preferLocal", True))
                conflicts = list(dict.fromkeys(undo_conflicts + conflicts))
                if resolving and stale:
                    # A later edit can introduce a new conflict. Show the new
                    # list and require a fresh decision for that exact revision.
                    return conflict("Trip changed during review", *conflicts)
                if conflicts and not resolving:
                    return conflict(*conflicts)
                try:
                    validate_travel_trip(trip)
                except ValueError:
                    return conflict("Combined plan needs review")

        changed = not current or (travel_normalized(current["trip"]) != travel_normalized(trip)
                                  if v2 else current["trip"] != trip)
        if changed:
            if not v2 and stale:
                return conflict()
            if v2 and len(json.dumps(trip, ensure_ascii=False, separators=(",", ":")).encode()) > TRAVEL_MAX_BYTES:
                return 413, {"error": "payload_too_large"}
            current = {
                "trip": trip,
                "revision": uuid.uuid4().hex,
                "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            }
            atomic_write(TRAVEL_DATA_PATH, current)
        if editor:
            return 200, current
        read, write, edit = travel_keys()
        if v2:
            return 200, dict(current, writeKey=write, readKey=read, editKey=edit)
        return 200, {"revision": current["revision"], "updatedAt": current["updatedAt"],
                     "writeKey": write, "readKey": read}


class Handler(BaseHTTPRequestHandler):
    server_version = "VocabularyAPI/1.0"

    def parse_request(self):
        if not super().parse_request():
            return False
        path = self.path.split("?", 1)[0]
        if any(path == route or path.startswith(route + "/")
               for route in (KPI_DAY_PATH, "/api/water-entries", "/api/urine-entries")):
            self.close_connection = True
            self.send_json(410, {"ok": False, "error": "health_tracker_retired"}, cors=False)
            return False
        return True

    def send_json(self, status, payload, *, cors=True, travel_access=None, conditional=False, set_cookie=None):
        body = json.dumps(payload, ensure_ascii=False, separators=None if cors else (",", ":")).encode("utf-8")
        if conditional:
            etag = '"' + hashlib.sha256(body).hexdigest() + '"'
            if self.headers.get("If-None-Match") == etag:
                self.send_response(304)
                self.send_header("ETag", etag)
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                return
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if conditional:
            self.send_header("ETag", etag)
        if travel_access:
            self.send_header("X-Travel-Access", travel_access)
        if set_cookie:
            self.send_header("Set-Cookie", set_cookie)
        if cors:
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Vocab-Admin-Key, X-Time-Tracking-Admin-Key, X-Urine-Log-Admin-Key, X-Water-Log-Admin-Key, X-Learning-English-Admin-Key, X-Smart-Shopping-Admin-Key")
        self.end_headers()
        self.wfile.write(body)

    def logic_progress_request(self):
        if __package__:
            from . import logic_sync
        else:
            import logic_sync
        return logic_sync.handle(self, LOGIC_PROGRESS_DATA_PATH, TIME_ENTRIES_ADMIN_KEY,
                                 LOGIC_PROGRESS_LOCK, atomic_write)

    def logic_open_request(self):
        if __package__:
            from . import logic_open
        else:
            import logic_open
        path = LOGIC_PROGRESS_DATA_PATH.with_name(LOGIC_PROGRESS_DATA_PATH.stem + "-open.json")
        return logic_open.handle(self, path, TIME_ENTRIES_ADMIN_KEY, atomic_write)

    def daily_authorized(self, kind, key, *, item=False):
        if not key.strip():
            self.send_json(503, {"ok": False, "error": "sync_unavailable"}, cors=False)
            return False
        supplied = self.headers.get_all(f"X-{kind.title()}-Log-Admin-Key", [])
        if len(supplied) == 1:
            if hmac.compare_digest(supplied[0].encode(), key.encode()):
                return "admin"
            if (item or self.command in ("GET", "POST")) and WATER_LOG_ADMIN_KEY == URINE_LOG_ADMIN_KEY:
                digest = hmac.digest(WATER_LOG_ADMIN_KEY.encode(), b"personal/my-health/daily/v1", "sha256")
                if hmac.compare_digest(supplied[0].encode(), base64.urlsafe_b64encode(digest).rstrip(b"=")):
                    return "daily"
        self.send_json(401, {"ok": False, "error": "admin_key_required",
                             "message": "The Personal site private key is required."}, cors=False)
        return False

    def hydration_item_request(self):
        def error(status, reason):
            return self.send_json(status, {"ok": False, "error": reason}, cors=False)

        # Only these two item routes can use the paired key for edits.
        route = re.fullmatch(r"/api/(water|urine)-entries/([A-Za-z0-9_-][A-Za-z0-9_.~-]{0,159})", self.path)
        if not route or self.command not in ("PUT", "DELETE"):
            return error(400, "invalid_entry_id")
        kind, entry_id = route.groups()
        key = WATER_LOG_ADMIN_KEY if kind == "water" else URINE_LOG_ADMIN_KEY
        role = self.daily_authorized(kind, key, item=True)
        if not role:
            return
        tags = self.headers.get_all("If-Match", [])
        if not tags and role == "daily":
            return error(428, "revision_required")
        if tags and (len(tags) != 1 or not re.fullmatch(r'"[0-9a-f]{64}"', tags[0])):
            return error(400, "invalid_revision")
        revision = tags[0][1:-1] if tags else None
        try:
            edits = None
            lengths = self.headers.get_all("Content-Length", [])
            if "Transfer-Encoding" in self.headers or len(lengths) > 1:
                raise ValueError
            if self.command == "PUT":
                if len(self.headers.get_all("Content-Type", [])) != 1 or self.headers.get_content_type() != "application/json":
                    return error(415, "json_required")
                if not lengths or not lengths[0].isdecimal():
                    raise ValueError
                length = int(lengths[0])
                if length > 16 * 1024:
                    return error(413, "payload_too_large")
                raw = self.rfile.read(length)
                if len(raw) != length:
                    raise ValueError
                edits = parse_unique_json(raw)
                if not isinstance(edits, dict):
                    raise ValueError
            elif lengths and lengths != ["0"]:
                raise ValueError
            status, result = mutate_hydration(kind, entry_id, edits, revision, legacy=role == "admin")
        except HydrationConflict:
            return error(412, "entry_changed")
        except LegacyWaterError:
            return self.send_json(422, LegacyWaterError.response, cors=False)
        except (RecursionError, ValueError):
            return error(400, "invalid_entry")
        except (OSError, RuntimeError):
            return error(502, "kpi_update_failed") if kind == "water" else error(503, "history_unavailable")
        self.send_json(status, result, cors=False)

    def browser_water_request(self):
        def error(status, reason):
            return self.send_json(status, {"ok": False, "error": reason}, cors=False)

        role = self.daily_authorized("water", WATER_LOG_ADMIN_KEY)
        if not role:
            return
        if role != "admin":
            return error(403, "site_key_required")
        if len(self.headers.get_all("Content-Type", [])) != 1 or self.headers.get_content_type() != "application/json":
            return error(415, "json_required")
        try:
            length, = self.headers.get_all("Content-Length", [])
            if "Transfer-Encoding" in self.headers or not length.isdecimal():
                raise ValueError
            size = int(length)
            if size > 16 * 1024:
                return error(413, "payload_too_large")
            raw = self.rfile.read(size)
            if len(raw) != size:
                raise ValueError
            grouped, expected, combine = browser_water_candidates(parse_unique_json(raw))
        except (ValueError, OverflowError, RecursionError):
            return error(400, "invalid_browser_water")
        try:
            result = sync_browser_water(grouped, expected, combine)
        except (OSError, ValueError, RuntimeError):
            return error(502, "history_unavailable")
        self.send_json(200, result, cors=False)

    def kpi_day_request(self):
        def error(status, reason):
            return self.send_json(status, {"ok": False, "error": reason}, cors=False)

        if not self.daily_authorized("water", WATER_LOG_ADMIN_KEY):
            return
        if self.command == "GET" and self.path == KPI_DAY_PATH + "?sleepTracked=1":
            try:
                with WATER_LOG_LOCK:
                    values = sleep_tracking()
            except (OSError, ValueError, RuntimeError):
                return error(503, "history_unavailable")
            return self.send_json(200, {"ok": True, "sleepTracked": values}, cors=False)
        try:
            changes = base = None
            if self.command == "GET":
                prefix = KPI_DAY_PATH + "?date="
                if not self.path.startswith(prefix):
                    raise ValueError
                day = self.path[len(prefix):]
            else:
                if self.path != KPI_DAY_PATH or "Transfer-Encoding" in self.headers:
                    raise ValueError
                if len(self.headers.get_all("Content-Type", [])) != 1 or self.headers.get_content_type() != "application/json":
                    return error(415, "json_required")
                length, = self.headers.get_all("Content-Length", [])
                if not length.isdecimal():
                    raise ValueError
                length = int(length)
                if length > 16 * 1024:
                    return error(413, "payload_too_large")
                raw = self.rfile.read(length)
                if len(raw) != length:
                    raise ValueError
                incoming = parse_unique_json(raw)
                if not isinstance(incoming, dict) or set(incoming) != {"date", "base", "changes"}:
                    raise ValueError
                day, base, changes = incoming["date"], incoming["base"], incoming["changes"]
                validate_kpi_changes(base, changes)
                changes = {k: str(int(v)) if k in KPI_MAXIMUMS and v else v for k, v in changes.items()}
            if not isinstance(day, str) or datetime.strptime(day, "%Y-%m-%d").date().isoformat() != day:
                raise ValueError
        except (ValueError, RecursionError):
            return error(400, "invalid_request")
        try:
            status, result = kpi_day(day, changes, base)
        except LegacyWaterError:
            return self.send_json(422, LegacyWaterError.response, cors=False)
        except (OSError, ValueError, RuntimeError, OverflowError):
            return error(502, "kpi_unavailable")
        self.send_json(status, result, cors=False)

    def time_tracker_request(self):
        revision_only = self.command == "GET" and self.path == TIME_TRACKER_PATH + "?revisionOnly=1"
        history = self.path.split("?", 1)[0] == TIME_HISTORY_PATH

        def error(status, reason):
            body = {"ok": False, "error": reason}
            if history:
                body["message"] = {
                    401: "Check your Time Analysis key and reconnect.",
                    503: "History is unavailable. Refresh and try again."
                }.get(status, "Check the history request and try again.")
            self.send_json(status, body, cors=revision_only)

        if not TIME_ENTRIES_ADMIN_KEY:
            return error(503, "sync_unavailable")
        keys = self.headers.get_all("X-Time-Tracking-Admin-Key", [])
        if len(keys) != 1:
            return error(401, "admin_key_required")
        push_device = None
        if not hmac.compare_digest(keys[0].encode(), TIME_ENTRIES_ADMIN_KEY.encode()):
            match = re.fullmatch(r"push\.([a-f0-9-]{36})\.([a-f0-9]{64})", keys[0])
            if self.command != "POST" or self.path != TIME_TRACKER_PATH or not match:
                return error(401, "admin_key_required")
            push_device = match[1]
            expected = hmac.new(TIME_ENTRIES_ADMIN_KEY.encode(), ("push." + push_device).encode(), "sha256")
            if not hmac.compare_digest(match[2], expected.hexdigest()):
                return error(401, "admin_key_required")
        if history and self.command == "GET":
            prefix = TIME_HISTORY_PATH + "?day="
            if not self.path.startswith(prefix):
                return error(400, "invalid_query")
            day = self.path[len(prefix):]
        elif not revision_only and self.path not in (TIME_TRACKER_PATH, TIME_HISTORY_PATH):
            return error(400, "invalid_query")
        incoming = None
        if self.command == "POST":
            if len(self.headers.get_all("Content-Type", [])) != 1 or self.headers.get_content_type() != "application/json":
                return error(415, "json_required")
            try:
                length, = self.headers.get_all("Content-Length", [])
                if not length.isdecimal() or "Transfer-Encoding" in self.headers:
                    raise ValueError
                length = int(length)
                if length > 4096:
                    return error(413, "payload_too_large")
                raw = self.rfile.read(length)
                if len(raw) != length:
                    raise ValueError
                incoming = parse_unique_json(raw)
                if not isinstance(incoming, dict) or not all(isinstance(v, str) and v.strip() for v in incoming.values()):
                    raise ValueError
                action = incoming.get("action")
                if push_device and (action not in ("registerPush", "unregisterPush")
                                    or incoming.get("device") != push_device):
                    return error(401, "admin_key_required")
                if not history and action in ("registerPush", "unregisterPush"):
                    if not timer_delivery:
                        return error(503, "push_unavailable")
                    try:
                        timer_delivery.register(incoming)
                    except OSError:
                        return error(503, "push_unavailable")
                    return self.send_json(200, {"ok": True}, cors=False)
                if history:
                    if action not in ("add", "edit"):
                        raise ValueError
                    day = incoming.get("day", "")
                    fields = {"action", "id", "day", "start", "stop"}
                    if action == "edit":
                        fields.add("version")
                    elif not re.fullmatch(r"manual-[0-9a-f]{32}", incoming.get("id", "")):
                        raise ValueError
                    if action == "add" or "listId" in incoming or "taskId" in incoming:
                        fields.update(("listId", "taskId"))
                else:
                    if action not in ("stop", "switch"):
                        raise ValueError
                    fields = {"action", "revision"}
                    if action == "switch":
                        fields.update(("listId", "taskId"))
                if set(incoming) != fields:
                    raise ValueError
            except (ValueError, RecursionError):
                return error(400, "invalid_command")
        try:
            status, result = history_request(day, incoming) if history else tracker_request(incoming)
        except (OSError, ValueError, OverflowError, RecursionError):
            return error(503, "sync_unavailable")
        if revision_only:
            return self.send_json(200, {"ok": True, "revision": result["revision"]})
        self.send_json(status, result, cors=False, conditional=self.command == "GET" and status == 200)

    def travel_request(self):
        def reply(status, payload):
            self.send_json(status, payload, cors=False)

        if self.path not in TRAVEL_PATHS:
            return reply(400, {"error": "no_query_parameters"})
        if not TRAVEL_ADMIN_KEY:
            return reply(503, {"error": "sync_unavailable"})
        notes = self.path == TRAVEL_NOTES_PATH
        read, write, edit = travel_keys()
        allowed = [(write, "publish"), (travel_key("owner"), "owner")]
        if not notes:
            allowed.append((edit, "edit"))
            allowed.append((read, "read") if self.command == "GET" else (TRAVEL_ADMIN_KEY, "publish"))
        headers = self.headers.get_all("Authorization", [])
        access = next((role for k, role in allowed if len(headers) == 1
                       and hmac.compare_digest(headers[0].encode(), ("Bearer " + k).encode())), None)
        if not access:
            return reply(401, {"error": "authorization_required"})
        incoming = None
        if self.command == "POST":
            if self.headers.get_content_type() != "application/json":
                return reply(415, {"error": "json_required"})
            try:
                length, = self.headers.get_all("Content-Length", [])
                if not length.isdigit() or self.headers.get("Transfer-Encoding") is not None:
                    raise ValueError
                length = int(length)
                if length > (TRAVEL_NOTE_POST_MAX_BYTES if notes else TRAVEL_POST_MAX_BYTES):
                    return reply(413, {"error": "payload_too_large"})
                body = self.rfile.read(length)
                if len(body) != length:
                    raise ValueError
                incoming = parse_unique_json(body)
                if not isinstance(incoming, dict):
                    raise ValueError
            except (ValueError, RecursionError):
                return reply(400, {"error": "invalid_note" if notes else "invalid_snapshot"})
        if notes:
            if incoming is not None:
                try:
                    if incoming.keys() != {"date", "base", "text"} or not all(
                            isinstance(value, str) for value in incoming.values()):
                        raise ValueError
                    for value in (incoming["base"], incoming["text"]):
                        if len(value.encode()) > TRAVEL_NOTE_MAX_BYTES:
                            return reply(413, {"error": "note_too_large"})
                        if contains_travel_key(value):
                            raise ValueError
                except ValueError:
                    return reply(400, {"error": "invalid_note"})
            try:
                status, result = travel_private_notes(incoming, publisher=access == "publish")
            except (OSError, ValueError, TypeError, RecursionError):
                return reply(503, {"error": "sync_unavailable"})
            return reply(status, result)

        phone = access in ("edit", "owner")
        if incoming is not None:
            try:
                v2 = "baseTrip" in incoming
                if not v2 and length > TRAVEL_MAX_BYTES:
                    return reply(413, {"error": "payload_too_large"})
                expected = {"trip", "baseRevision"}
                if v2:
                    expected.add("baseTrip")
                    if "previousTrip" in incoming:
                        expected.add("previousTrip")
                        if incoming["baseTrip"] is None or incoming["previousTrip"] is None:
                            raise ValueError
                    if "preferLocal" in incoming:
                        expected.add("preferLocal")
                        if type(incoming["preferLocal"]) is not bool or incoming["baseTrip"] is None:
                            raise ValueError
                if incoming.keys() != expected:
                    raise ValueError
                base = incoming["baseRevision"]
                if base is not None and (not isinstance(base, str) or not 0 < len(base) <= 128):
                    raise ValueError
                if phone and (not v2 or base is None):
                    return reply(403, {"error": "published_base_required"})
                if v2 and incoming["baseTrip"] is not None and base is None:
                    raise ValueError
                for name in ("trip", "baseTrip", "previousTrip"):
                    if name != "trip" and incoming.get(name) is None:
                        continue
                    item = incoming[name]
                    validate_travel_trip(item)
                    if v2 and len(json.dumps(item, ensure_ascii=False, separators=(",", ":")).encode()) > TRAVEL_MAX_BYTES:
                        return reply(413, {"error": "payload_too_large"})
            except (ValueError, RecursionError):
                return reply(400, {"error": "invalid_snapshot"})
        try:
            status, result = travel_snapshot(incoming, editor=phone)
        except (OSError, ValueError, TypeError, RecursionError):
            return reply(503, {"error": "sync_unavailable"})
        self.send_json(status, result, cors=False,
                       travel_access=access if status == 200 and (self.command == "GET" or access == "owner") else None)

    def word_progress_request(self):
        def error(status, reason):
            self.send_json(status, {"ok": False, "error": reason}, cors=False)

        try:
            ids = study_word_ids(STUDY_DECK_PATH)
        except (OSError, ValueError, RecursionError):
            return error(503, "sync_unavailable")
        changes = None
        if self.command == "POST":
            # Native requests have no Origin. Browsers must use same-origin
            # JSON requests, with no permissive CORS preflight or form posts.
            origin = self.headers.get("X-Forwarded-Proto", "http") + "://" + self.headers.get("Host", "")
            if (self.headers.get_all("Origin", []) not in ([], [origin])
                    or self.headers.get_all("Sec-Fetch-Site", []) not in ([], ["same-origin"])):
                return error(403, "same_origin_required")
            if len(self.headers.get_all("Content-Type", [])) != 1 or self.headers.get_content_type() != "application/json":
                return error(415, "json_required")
            try:
                length, = self.headers.get_all("Content-Length", [])
                if not length.isdecimal() or "Transfer-Encoding" in self.headers:
                    raise ValueError
                length = int(length)
                if length > WORD_PROGRESS_MAX_BYTES:
                    return error(413, "payload_too_large")
                raw = self.rfile.read(length)
                if len(raw) != length:
                    raise ValueError
                changes = validate_word_changes(parse_unique_json(raw), ids)
            except (ValueError, RecursionError):
                return error(400, "invalid_changes")
        try:
            result = word_progress_snapshot(ids, changes)
        except (OSError, ValueError, RecursionError):
            return error(503, "sync_unavailable")
        self.send_json(200, result, cors=False)

    def life_journal_request(self):
        if __package__:
            from . import life_journal
        else:
            import life_journal
        return life_journal.handle(self, compass_time_totals, lambda: compass_time_totals(True), compass_shopping_preferences,
                                   lambda: compass_time_totals(business=True), lambda: compass_time_totals(joy=True))

    def books_request(self, path):
        if __package__:
            from . import books_api, books_assistant
        else:
            import books_api, books_assistant
        if path == "/api/books/assist":
            return books_api.handle_assist(self, books_assistant.assist)
        if path == "/api/books/session":
            return books_api.handle_session(self)
        return books_api.handle(self)

    def do_OPTIONS(self):
        if self.path.split("?", 1)[0] == LIFE_JOURNAL_PATH:
            return self.life_journal_request()
        if self.path.split("?", 1)[0] == LOGIC_PROGRESS_PATH:
            return self.logic_progress_request()
        if self.path.split("?", 1)[0] in (*TRAVEL_PATHS, *BOOKS_PATHS, WORD_PROGRESS_PATH, LOGIC_OPEN_PATH, KPI_DAY_PATH):
            return self.send_json(405, {"error": "method_not_allowed"}, cors=False)
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Vocab-Admin-Key, X-Time-Tracking-Admin-Key, X-Urine-Log-Admin-Key, X-Water-Log-Admin-Key, X-Learning-English-Admin-Key, X-Smart-Shopping-Admin-Key")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def do_PATCH(self):
        if self.path.split("?", 1)[0] == LIFE_JOURNAL_PATH:
            return self.life_journal_request()
        if self.path.split("?", 1)[0] != "/api/smart-shopping/item":
            self.send_error(404)
            return
        if SMART_SHOPPING_ADMIN_KEY and self.headers.get("X-Smart-Shopping-Admin-Key") != SMART_SHOPPING_ADMIN_KEY:
            self.send_json(401, {"ok": False, "error": "admin_key_required"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            incoming = json.loads(self.rfile.read(length).decode("utf-8"))
            storage_key = str(incoming.get("storageKey", ""))
            facts = incoming.get("facts")
            if not storage_key or not isinstance(facts, dict):
                raise ValueError
        except (ValueError, json.JSONDecodeError):
            self.send_json(400, {"ok": False, "error": "invalid_item_update"})
            return
        payload = load_smart_shopping_payload()
        existing = payload["itemEdits"].get(storage_key, {})
        existing["facts"] = {**existing.get("facts", {}), **facts}
        payload["itemEdits"][storage_key] = existing
        payload = clean_smart_shopping_payload(payload)
        write_smart_shopping(payload)
        self.send_json(200, {"ok": True, "facts": payload["itemEdits"][storage_key]["facts"]})

    def do_GET(self):
        if self.path.split("?", 1)[0] == LIFE_JOURNAL_PATH:
            return self.life_journal_request()
        if self.path.split("?", 1)[0] == LOGIC_PROGRESS_PATH:
            return self.logic_progress_request()
        path = self.path.split("?", 1)[0]
        if path == LOGIC_OPEN_PATH:
            return self.logic_open_request()
        if path in BOOKS_PATHS:
            return self.books_request(path)
        if path in (TIME_TRACKER_PATH, TIME_HISTORY_PATH):
            return self.time_tracker_request()
        if path == WORD_PROGRESS_PATH:
            return self.word_progress_request()
        if path in TRAVEL_PATHS:
            return self.travel_request()
        if path == KPI_DAY_PATH:
            return self.kpi_day_request()
        if path == "/api/water-entries":
            if not self.daily_authorized("water", WATER_LOG_ADMIN_KEY):
                return
            try:
                with WATER_LOG_LOCK:
                    payload = water_history()
            except (OSError, ValueError, RuntimeError):
                return self.send_json(503, {"ok": False, "error": "history_unavailable"})
            self.send_json(200, {"entries": [hydration_item(e) for e in payload["entries"]], "updatedAt": payload["updatedAt"],
                                 "retiredBrowserIds": retired_browser_ids(payload)})
            return
        if path == "/api/urine-entries":
            if not self.daily_authorized("urine", URINE_LOG_ADMIN_KEY):
                return
            try:
                payload = load_urine_log_payload()
            except (OSError, ValueError, RuntimeError):
                return self.send_json(503, {"ok": False, "error": "history_unavailable"})
            self.send_json(200, {"entries": [hydration_item(e) for e in payload["entries"]], "updatedAt": payload["updatedAt"]})
            return
        if path == "/api/time-entries":
            if TIME_ENTRIES_ADMIN_KEY and self.headers.get("X-Time-Tracking-Admin-Key") != TIME_ENTRIES_ADMIN_KEY:
                self.send_json(401, {"ok": False, "error": "admin_key_required"})
                return
            self.send_json(200, load_time_entries_payload())
            return
        if path == "/api/smart-shopping":
            if SMART_SHOPPING_ADMIN_KEY and self.headers.get("X-Smart-Shopping-Admin-Key") != SMART_SHOPPING_ADMIN_KEY:
                self.send_json(401, {"ok": False, "error": "admin_key_required"})
                return
            self.send_json(200, load_smart_shopping_payload())
            return
        if path == "/api/life-events":
            return self.send_json(410, {"error": "retired"}, cors=False)
        if path == "/api/citizenship/question-progress":
            self.send_json(200, load_question_progress_payload())
            return
        if path == "/api/learning-english/custom":
            self.send_json(200, load_learning_english_custom_payload())
            return
        if path != "/api/vocabulary-overrides":
            self.send_error(404)
            return
        self.send_json(200, load_payload())

    def do_PUT(self):
        path = self.path.split("?", 1)[0]
        if path == LIFE_JOURNAL_PATH:
            return self.life_journal_request()
        if path in BOOKS_PATHS:
            return self.books_request(path)
        if path.startswith(("/api/water-entries/", "/api/urine-entries/")):
            return self.hydration_item_request()
        prefix = "/api/citizenship/question-progress/"
        if not path.startswith(prefix):
            self.send_error(404)
            return
        idx = clean_question_index(path.removeprefix(prefix))
        if idx is None:
            self.send_json(400, {"ok": False, "error": "invalid_question_index"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(min(length, 1024 * 16))
            incoming = json.loads(raw.decode("utf-8")) if raw else {}
        except (ValueError, json.JSONDecodeError):
            self.send_json(400, {"ok": False, "error": "invalid_json"})
            return
        status = incoming.get("status")
        if status not in QUESTION_STATUSES:
            self.send_json(400, {"ok": False, "error": "invalid_status"})
            return
        with QUESTION_PROGRESS_LOCK:
            payload = load_question_progress_payload()
            payload["progress"][idx] = status
            payload["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            write_result = write_question_progress(payload)
        self.send_json(200, {"ok": True, "payload": payload, "result": write_result})

    def do_DELETE(self):
        path = self.path.split("?", 1)[0]
        if path == LIFE_JOURNAL_PATH:
            return self.life_journal_request()
        if path in BOOKS_PATHS:
            return self.books_request(path)
        if path.startswith(("/api/water-entries/", "/api/urine-entries/")):
            return self.hydration_item_request()
        prefix = "/api/citizenship/question-progress/"
        if not path.startswith(prefix):
            self.send_error(404)
            return
        idx = clean_question_index(path.removeprefix(prefix))
        if idx is None:
            self.send_json(400, {"ok": False, "error": "invalid_question_index"})
            return
        with QUESTION_PROGRESS_LOCK:
            payload = load_question_progress_payload()
            payload["progress"].pop(idx, None)
            payload["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            write_result = write_question_progress(payload)
        self.send_json(200, {"ok": True, "payload": payload, "result": write_result})

    def do_POST(self):
        if self.path == "/api/water-entries/browser-sync":
            return self.browser_water_request()
        if self.path.split("?", 1)[0] == LIFE_JOURNAL_PATH:
            return self.life_journal_request()
        if self.path.split("?", 1)[0] == LOGIC_OPEN_PATH:
            return self.logic_open_request()
        if self.path.split("?", 1)[0] == LOGIC_PROGRESS_PATH:
            return self.logic_progress_request()
        path = self.path.split("?", 1)[0]
        if path in BOOKS_PATHS:
            return self.books_request(path)
        if path in (TIME_TRACKER_PATH, TIME_HISTORY_PATH):
            return self.time_tracker_request()
        if path == WORD_PROGRESS_PATH:
            return self.word_progress_request()
        if path in TRAVEL_PATHS:
            return self.travel_request()
        if path == KPI_DAY_PATH:
            return self.kpi_day_request()
        if path == "/api/water-entries":
            if not self.daily_authorized("water", WATER_LOG_ADMIN_KEY):
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length > 16 * 1024:
                    self.send_json(413, {"ok": False, "error": "payload_too_large"})
                    return
                incoming = json.loads(self.rfile.read(length).decode("utf-8"))
            except (ValueError, json.JSONDecodeError):
                self.send_json(400, {"ok": False, "error": "invalid_json", "message": "I could not understand that water entry."})
                return
            try:
                status, response = add_water_entry(incoming)
            except LegacyWaterError:
                return self.send_json(422, LegacyWaterError.response, cors=False)
            except (OSError, ValueError, RuntimeError):
                self.send_json(502, {"ok": False, "error": "kpi_update_failed"})
                return
            if status == 200:
                response["entry"] = hydration_item(response["entry"])
            self.send_json(status, response)
            return
        if path == "/api/urine-entries":
            if not self.daily_authorized("urine", URINE_LOG_ADMIN_KEY):
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length > 16 * 1024:
                    self.send_json(413, {"ok": False, "error": "payload_too_large"})
                    return
                incoming = json.loads(self.rfile.read(length).decode("utf-8"))
            except (ValueError, json.JSONDecodeError):
                self.send_json(400, {"ok": False, "error": "invalid_json", "message": "I could not understand that urine entry."})
                return
            try:
                status, response = add_urine_entry(incoming)
            except (OSError, ValueError, RuntimeError):
                return self.send_json(503, {"ok": False, "error": "history_unavailable"})
            if status == 200:
                response["entry"] = hydration_item(response["entry"])
            self.send_json(status, response)
            return
        if path == "/api/time-command":
            if TIME_ENTRIES_ADMIN_KEY and self.headers.get("X-Time-Tracking-Admin-Key") != TIME_ENTRIES_ADMIN_KEY:
                self.send_json(401, {"ok": False, "error": "admin_key_required", "message": "The Time Analysis private key is required."})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length > 16 * 1024:
                    self.send_json(413, {"ok": False, "error": "payload_too_large"})
                    return
                raw = self.rfile.read(length)
                incoming = json.loads(raw.decode("utf-8"))
            except (ValueError, json.JSONDecodeError):
                self.send_json(400, {"ok": False, "error": "invalid_json", "message": "I could not understand that command."})
                return
            status, response = apply_time_voice_command(incoming)
            # Siri Shortcuts can read the response message reliably when a
            # valid but unmatched/ambiguous spoken command still returns 200.
            self.send_json(200 if status in {404, 409} else status, response)
            return
        if path == "/api/time-entries":
            if TIME_ENTRIES_ADMIN_KEY and self.headers.get("X-Time-Tracking-Admin-Key") != TIME_ENTRIES_ADMIN_KEY:
                self.send_json(401, {"ok": False, "error": "admin_key_required"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length > TIME_ENTRIES_MAX_BODY_BYTES:
                    self.send_json(413, {"ok": False, "error": "payload_too_large", "maxBytes": TIME_ENTRIES_MAX_BODY_BYTES})
                    return
                raw = self.rfile.read(length)
                incoming = json.loads(raw.decode("utf-8"))
            except (ValueError, json.JSONDecodeError):
                self.send_json(400, {"ok": False, "error": "invalid_json"})
                return
            if not isinstance(incoming, dict):
                self.send_json(400, {"ok": False, "error": "invalid_payload"})
                return
            append_only = incoming.get("appendEntriesOnly") is True
            payload = clean_time_entries_payload(incoming)
            submitted_entries = payload["entries"]
            payload["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            with TIME_ENTRIES_LOCK:
                current = load_time_entries_payload()
                revision = current["trackerRevision"]
                payload["trackerRevision"] = revision
                stale = "trackerRevision" in incoming and incoming["trackerRevision"] != revision
                if append_only:
                    # A small interval save must preserve the current timer and
                    # all metadata not explicitly updated by this operation.
                    overrides = dict(current["taskOverrides"])
                    for key, update in payload["taskOverrides"].items():
                        existing = overrides.get(key)
                        if existing is None or iso_timestamp_ms(update.get("updatedAt")) >= iso_timestamp_ms(existing.get("updatedAt")):
                            overrides[key] = update
                    payload = {
                        **current,
                        "entries": submitted_entries,
                        "taskOverrides": overrides,
                        "updatedAt": payload["updatedAt"],
                    }
                elif incoming.get("restoreMissingHistory") is True:
                    # Recovery must not change the live timer, metadata, or existing edits.
                    existing_ids = {entry["id"] for entry in current["entries"]}
                    payload = {
                        **current,
                        "entries": [entry for entry in payload["entries"] if entry["id"] not in existing_ids],
                        "updatedAt": payload["updatedAt"],
                    }
                elif stale or (revision.startswith("shared-") and "trackerRevision" not in incoming):
                    return self.send_json(409, {
                        "ok": False, "error": "tracker_conflict",
                        "message": "The timer changed on another device. Refresh Time Analysis before trying again.",
                    })
                elif payload["activeEntry"] != current["activeEntry"]:
                    rotate_tracker_revision(payload)
                payload = merge_saved_time_history(current, payload)
                if rejected := conflicting_timer_id(current, payload):
                    return self.send_json(409, timer_conflict(rejected))
                if payload["deletedEntryKeys"] != current["deletedEntryKeys"]:
                    # Polling clients must drop deleted rows even if the
                    # running timer did not change during the deletion.
                    rotate_tracker_revision(payload)
                if (append_only or incoming.get("restoreMissingHistory") is not True) and introduces_duplicate_activity(current, payload):
                    return self.send_json(422, {"ok": False, "error": "duplicate_activity",
                                                "message": "That activity already exists in this list. Use the existing activity or choose a different name."})
                write_result = write_time_entries(payload)
            # A partial reply cannot supply missing completions from the phone.
            partial = append_only and not stale
            if partial:
                submitted_ids = {entry["id"] for entry in submitted_entries}
                def interval(entry):
                    return (entry.get("listId"), entry.get("taskId"),
                            iso_timestamp_ms(entry.get("start")), iso_timestamp_ms(entry.get("stop")))
                submitted_intervals = {interval(entry) for entry in submitted_entries if entry["id"].startswith("manual-")}
                # Return canonical IDs after retry deduplication, plus metadata;
                # history stays on the server instead of crossing the network.
                payload = {**payload, "entries": [entry for entry in payload["entries"]
                    if entry["id"] in submitted_ids or (
                        entry["id"].startswith("manual-") and interval(entry) in submitted_intervals)]}
            self.send_json(200, {"ok": True, "payload": payload, "git": write_result, "partialEntries": partial})
            return
        if path == "/api/smart-shopping":
            if SMART_SHOPPING_ADMIN_KEY and self.headers.get("X-Smart-Shopping-Admin-Key") != SMART_SHOPPING_ADMIN_KEY:
                self.send_json(401, {"ok": False, "error": "admin_key_required"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(length)
                incoming = json.loads(raw.decode("utf-8"))
            except (ValueError, json.JSONDecodeError):
                self.send_json(400, {"ok": False, "error": "invalid_json"})
                return
            payload = clean_smart_shopping_payload(incoming)
            payload["priceHistory"] = merge_smart_shopping_history(
                load_smart_shopping_payload().get("priceHistory", {}), payload["priceHistory"])
            write_smart_shopping(payload)
            self.send_json(200, {"ok": True, "payload": payload})
            return
        if path == "/api/life-events":
            return self.send_json(410, {"error": "retired"}, cors=False)
        if path == "/api/learning-english/vocabulary-autofill":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(min(length, 1024 * 16))
                incoming = json.loads(raw.decode("utf-8")) if raw else {}
            except (ValueError, json.JSONDecodeError):
                self.send_json(400, {"ok": False, "error": "invalid_json"})
                return
            word = clean_vocab_word(incoming.get("word"))
            if not word:
                self.send_json(400, {"ok": False, "error": "invalid_word"})
                return
            generated, error = openai_vocabulary_autofill(word)
            if error:
                status = 503 if error == "openai_key_missing" else 502
                self.send_json(status, {"ok": False, "error": error})
                return
            package = clean_autofill_package(generated, word)
            self.send_json(200, {"ok": True, "item": package["item"], "package": package})
            return
        if path == "/api/learning-english/custom":
            if LEARNING_ENGLISH_CUSTOM_ADMIN_KEY and self.headers.get("X-Learning-English-Admin-Key") != LEARNING_ENGLISH_CUSTOM_ADMIN_KEY:
                self.send_json(401, {"ok": False, "error": "admin_key_required"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(min(length, 1024 * 1024 * 8))
                incoming = json.loads(raw.decode("utf-8")) if raw else {}
            except (ValueError, json.JSONDecodeError):
                self.send_json(400, {"ok": False, "error": "invalid_json"})
                return
            payload = clean_learning_english_custom_payload(incoming)
            payload["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            git_result = write_learning_english_custom(payload)
            self.send_json(200, {"ok": True, "payload": payload, "git": git_result})
            return
        if path != "/api/vocabulary-overrides":
            self.send_error(404)
            return
        if ADMIN_KEY and self.headers.get("X-Vocab-Admin-Key") != ADMIN_KEY:
            self.send_json(401, {"ok": False, "error": "admin_key_required"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(min(length, 1024 * 128))
            incoming = json.loads(raw.decode("utf-8"))
        except (ValueError, json.JSONDecodeError):
            self.send_json(400, {"ok": False, "error": "invalid_json"})
            return
        payload = {
            "labels": clean_map(incoming.get("labels")),
            "meanings": clean_map(incoming.get("meanings")),
            "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        git_result = write_all(payload)
        self.send_json(200, {"ok": True, "payload": payload, "git": git_result})

    def log_message(self, fmt, *args):
        path = getattr(self, "path", "").split("?", 1)[0]
        if path in (LIFE_JOURNAL_PATH, KPI_DAY_PATH) or path.startswith(("/api/water-entries", "/api/urine-entries")):
            return
        if getattr(self, "path", "").split("?", 1)[0] in (LOGIC_PROGRESS_PATH, LOGIC_OPEN_PATH):
            return
        if getattr(self, "path", "").split("?", 1)[0] in (*TRAVEL_PATHS, *BOOKS_PATHS):
            return
        print("%s - %s" % (self.address_string(), fmt % args), flush=True)


def main():
    host = os.environ.get("VOCAB_API_HOST", "127.0.0.1")
    port = int(os.environ.get("VOCAB_API_PORT", "8016"))
    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not DATA_PATH.exists():
        write_all(DEFAULT_PAYLOAD.copy())
    TIME_ENTRIES_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not TIME_ENTRIES_DATA_PATH.exists():
        write_time_entries(DEFAULT_TIME_ENTRIES_PAYLOAD.copy())
    WATER_LOG_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not WATER_LOG_DATA_PATH.exists():
        write_water_log(DEFAULT_WATER_LOG_PAYLOAD.copy())
    URINE_LOG_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not URINE_LOG_DATA_PATH.exists():
        write_urine_log(DEFAULT_URINE_LOG_PAYLOAD.copy())
    SMART_SHOPPING_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not SMART_SHOPPING_DATA_PATH.exists():
        write_smart_shopping(DEFAULT_SMART_SHOPPING_PAYLOAD.copy())
    QUESTION_PROGRESS_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not QUESTION_PROGRESS_DATA_PATH.exists():
        write_question_progress(DEFAULT_QUESTION_PROGRESS_PAYLOAD.copy())
    LEARNING_ENGLISH_CUSTOM_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not LEARNING_ENGLISH_CUSTOM_DATA_PATH.exists():
        write_learning_english_custom(DEFAULT_LEARNING_ENGLISH_CUSTOM_PAYLOAD.copy())
    server = ThreadingHTTPServer((host, port), Handler)
    global timer_delivery
    try:
        if __package__:
            from . import timer_push
        else:
            import timer_push
        timer_delivery = timer_push.setup(TIME_ENTRIES_DATA_PATH, atomic_write,
                                          lambda: tracker_request()[1], TIME_ENTRIES_ADMIN_KEY)
    except Exception as exc:
        print("Timer push unavailable:", type(exc).__name__, flush=True)
    print(f"Vocabulary API listening on http://{host}:{port}", flush=True)
    threading.Thread(target=routine_midnight_worker, daemon=True).start()
    server.serve_forever()


if __name__ == "__main__":
    main()
