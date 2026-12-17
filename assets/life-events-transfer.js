// The browser reads four values and the existing website's built-in data. No sync code runs.
(() => {
  "use strict";
  const keys = {
    events: "personal.lifeEvents.v1",
    deletedImportIds: "personal.lifeEvents.deletedImportIds.v1",
    topicOrderByArea: "personal.lifeEvents.topicOrderByArea.v1",
    hiddenTopicRows: "personal.lifeEvents.hiddenTopicRows.v1"
  };
  const fields = new Set(["id", "date", "endDate", "area", "sourceColumn", "title", "notes",
    "impact", "importance", "energy", "pattern", "people", "tags", "lesson", "action"]);
  const isImport = id => /^sheet-import-\d+$/.test(id);
  const isProtected = event => event.area === "Parent" && event.sourceColumn === "健康";
  const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const text = value => typeof value === "string" && !!value.trim();
  const empty = () => ({ events: [], deletedImportIds: [], topicOrderByArea: {}, hiddenTopicRows: {}, reflections: {} });
  class TransferError extends Error {}
  function ensure(ok, message = "The built-in entries could not be verified. Check the Life Events page version.") {
    if (!ok) throw new TransferError(message);
  }

  // Parse only the known literal tables, never a script or document. Notes in the
  // website's sheet rows use unescaped multiline template literals.
  function table(source, name) {
    const match = new RegExp("^  const " + name + " = ([\\s\\S]*?^  [\\]}]);$", "m").exec(source);
    ensure(match);
    const json = match[1].replace(/"(?:[^"\\]|\\.)*"|\x60([^\x60]*)\x60/g, (value, note) => {
      if (note === undefined) return value;
      ensure(!note.includes("$" + "{") && !note.includes("\\"));
      return JSON.stringify(note);
    });
    try { return JSON.parse(json); } catch { throw new TransferError("The built-in journal tables could not be read."); }
  }

  // The trusted-source parity test verifies every field, ID and date against
  // buildGoogleSheetEvents() in life-events.html, without shipping a second data file.
  function baselineFromHTML(html) {
    const source = html.replace(/\r\n?/g, "\n");
    const rows = table(source, "GOOGLE_SHEET_ROWS");
    const known = table(source, "KNOWN_PEOPLE");
    const aliases = table(source, "PERSON_ALIASES");
    const names = table(source, "PERSON_DISPLAY_NAMES");
    const pinyin = table(source, "CHINESE_NAME_PINYIN");
    ensure(Array.isArray(rows) && rows.length && Array.isArray(known) && known.every(text));
    ensure([aliases, names, pinyin].every(obj => isObject(obj) && Object.values(obj).every(text)));
    known.sort((a, b) => b.length - a.length);
    function person(name) {
      const value = aliases[name] || name;
      if (names[value]) return names[value];
      if (pinyin[value]) return /[\u3400-\u9fff]/.test(pinyin[value]) ? pinyin[value] : pinyin[value] + " " + value;
      const chinese = Object.keys(pinyin).find(k => pinyin[k] === value);
      return chinese ? value + " " + chinese : value;
    }
    function peopleFrom(note) {
      const matches = [];
      for (const name of known) {
        if (!note.includes(name)) continue;
        const display = person(name);
        if (!matches.some(m => m.source.includes(name) || name.includes(m.source) || m.display === display)) {
          matches.push({ source: name, display });
        }
      }
      return matches.map(m => m.display).join(", ");
    }
    function sheetDate(year, note) {
      const m = note.match(/(^|[^\d.])([01]?\d)\/([0-3]?\d)(?![\d.])/);
      if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return year + "-12-31";
      return year + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
    }
    return rows.map((row, index) => {
      ensure(Array.isArray(row) && row.length === 4 && row.every(v => typeof v === "string"));
      const [area, year, category, notes] = row;
      const note = category + "\n" + notes;
      const negative = /不能|没有|停止|复发|问题|流鼻血|太多|暂停|不可能|错过|降至|疲惫|疼|酸|尿频|黑眼圈|老花眼|高压|生气/.test(note);
      const positive = /开始|完成|获得|顺利|帮助|使用|学习|参加|聚餐|旅行|看|买了|添置|自动化|升级|管理|训练/.test(note);
      const watch = negative || /需要|必须|如何|怎么办|看要不要|安排|固定|记录/.test(note);
      return {
        id: "sheet-import-" + (index + 1), date: sheetDate(year, notes), area, sourceColumn: category,
        title: year + " " + area + " - " + category, notes,
        impact: negative ? -1 : positive ? 1 : 0, importance: watch ? 4 : positive ? 3 : 2,
        energy: negative ? "Draining" : positive ? "Energizing" : "Neutral",
        pattern: watch ? "Watch" : positive ? "Repeat more" : "One-time",
        people: peopleFrom(note), tags: "google sheet, " + area.toLowerCase(),
        lesson: 'Imported from Google Sheet tab "' + area + '", column "' + category + '".', action: ""
      };
    });
  }

  function readBrowser(storage) {
    const data = empty();
    for (const [key, storageKey] of Object.entries(keys)) {
      const raw = storage.getItem(storageKey);
      if (raw === null) continue;
      try { data[key] = JSON.parse(raw); }
      catch { throw new TransferError("A saved journal value is unreadable. Leave the original browser data in place for recovery."); }
    }
    return data;
  }
  function validate(data) {
    const error = "Some journal fields are missing or unsupported. Nothing was removed. Check the original data before transferring.";
    ensure(isObject(data) && Object.keys(data).length === 5 && Object.keys(empty()).every(k => Object.hasOwn(data, k)), error);
    ensure(isObject(data.reflections) && Object.keys(data.reflections).length === 0, error);
    ensure(Array.isArray(data.deletedImportIds) && data.deletedImportIds.every(id => text(id) && isImport(id)), error);
    for (const map of [data.topicOrderByArea, data.hiddenTopicRows]) {
      ensure(isObject(map) && Object.entries(map).every(([area, topics]) =>
        text(area) && Array.isArray(topics) && topics.every(text)), error);
    }
    ensure(Array.isArray(data.events), error);
    const seen = new Set();
    for (const entry of data.events) {
      ensure(isObject(entry) && text(entry.id) && text(entry.area) && text(entry.date), error);
      ensure(!seen.has(entry.id), "Multiple entries have the same ID. Resolve these duplicates before transferring.");
      seen.add(entry.id);
      for (const [key, value] of Object.entries(entry)) {
        ensure(fields.has(key) && (key === "impact" || key === "importance" ?
          Number.isSafeInteger(value) : typeof value === "string"), error);
      }
    }
  }

  function merge(baseline, saved) {
    validate(saved);
    const deleted = new Set(saved.deletedImportIds);
    const stored = new Map(saved.events.map(e => [e.id, e]));
    const builtIn = new Map(baseline.map(e => [e.id, e]));
    const events = [];
    let excluded = 0;
    for (const entry of saved.events) {
      ensure(!deleted.has(entry.id) || isProtected(builtIn.get(entry.id) || entry),
        "A deleted import also has a saved entry. Review this conflict before transferring.");
    }
    for (const base of baseline) {
      if (deleted.has(base.id) && !isProtected(base)) { excluded++; continue; }
      const edit = stored.get(base.id);
      const merged = { ...base, ...edit };
      // Restore the protected source note if empty while keeping all other edits.
      if (isProtected(base) && !text(merged.notes)) merged.notes = base.notes;
      events.push(merged);
    }
    // Distinct IDs stay distinct, even with identical dates, topics and note text.
    for (const entry of saved.events) if (!builtIn.has(entry.id)) events.push(entry);
    const data = { ...saved, events };
    validate(data);
    const output = new Map(events.map(e => [e.id, e]));
    for (const entry of saved.events) {
      const result = output.get(entry.id);
      ensure(result && Object.entries(entry).every(([key, value]) =>
        result[key] === value || (key === "notes" && !text(value) && isProtected(builtIn.get(entry.id) || {}))),
      "The saved entries could not be preserved. Nothing was changed.");
    }
    const visible = events.filter(e => {
      const column = e.sourceColumn || "Manual entry";
      if (e.area === "Parent" && ["视频", "妈妈"].includes(column)) return false;
      return !Object.hasOwn(data.hiddenTopicRows, e.area) || !data.hiddenTopicRows[e.area].includes(column);
    });
    const counts = {
      saved: stored.size, manual: saved.events.filter(e => !isImport(e.id) && !/^sample-\d+$/.test(e.id)).length,
      baseline: baseline.length, added: events.length - stored.size, excluded,
      hidden: events.length - visible.length, visibleSocial: visible.filter(e => e.area === "Social").length,
      merged: events.length
    };
    return { data, counts };
  }

  const serialize = data => JSON.stringify(data) + "\n";
  async function sha256(value) {
    const crypto = globalThis.crypto || require("node:crypto").webcrypto;
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
  }
  async function prepare(baseline, saved = empty()) {
    const { data, counts } = merge(baseline, saved);
    const json = serialize(data);
    const baselineSHA256 = await sha256(serialize({ ...empty(), events: baseline }));
    const mergedSHA256 = await sha256(json);
    return { json, report: { ...counts, baselineSHA256, mergedSHA256 } };
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { TransferError, baselineFromHTML, readBrowser, prepare, merge, validate, empty, mount };
    return;
  }
  mount(window);

  async function mount(view) {
    const { document } = view;
    const node = id => document.getElementById(id);
    const button = node("download");
    function fail(error) {
      button.disabled = true;
      node("counts").hidden = true;
      node("status").textContent = "";
      node("error").textContent = error instanceof TransferError ? error.message :
        "Unable to check the journal. Open the page in your usual browser on the original site and allow access to site storage.";
    }
    try {
      ensure(view.top === view.self && view.isSecureContext, "Open this page directly on the secure Personal website or localhost.");
      node("origin").textContent = view.location.origin;
      const saved = readBrowser(view.localStorage);
      const res = await view.fetch("./life-events.html", {
      mode: "same-origin", credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer"
      });
      ensure(res.ok);
      const { json, report } = await prepare(baselineFromHTML(await res.text()), saved);
      for (const [key, count] of Object.entries(report)) node(key).textContent = String(count);
      if (!report.saved) {
        node("warning").textContent = "No saved entries were found in this browser. This file contains only built-in entries. Check your original browser, profile and site before continuing.";
      } else if (!report.manual) {
        node("warning").textContent = "No manual entries were found. If you added events yourself, check that this is the original browser and profile.";
      }
      node("counts").hidden = false;
      node("status").textContent = "";
      button.disabled = false;
      button.addEventListener("click", () => {
        try {
          ensure(serialize(saved) === serialize(readBrowser(view.localStorage)), "The journal changed. Reload this page to check the updated transfer.");
          const link = document.createElement("a");
          const url = view.URL.createObjectURL(new Blob([json], { type: "application/json" }));
          link.href = url;
          link.download = "Life-Events-transfer.json";
          document.body.append(link);
          try { link.click(); } finally {
            link.remove();
            view.setTimeout(() => view.URL.revokeObjectURL(url), 30000);
          }
          node("status").textContent = "Download requested. Check for Life-Events-transfer.json in your downloads.";
        } catch (error) { fail(error); }
      });
    } catch (error) { fail(error); }
  }
})();
