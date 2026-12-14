// The publisher's private cache and outbox never enter the shared itinerary.
// Each pending note keeps the exact text the user started with, even when
// offline or when a successful upload's response never reached the browser.
function createTravelNotes(publisherKey, renderPairing) {
  const byID = id => document.getElementById(id);
  const storage = stateKey + ".privateNotes";
  const dialog = byID("privateNoteDialog"), input = byID("privateNoteText");
  const status = byID("privateNoteStatus"), message = byID("noteMessage");
  const save = byID("savePrivateNote"), mine = byID("keepLocalNote"), other = byID("keepRemoteNote");
  const dates = new Map(tripDays.map(day => [day.isoDate, day.nav]));
  const bytes = value => new TextEncoder().encode(value).length;
  const validText = text => typeof text === "string" && bytes(text) <= 16384;
  const validMap = (map, valid) => map && typeof map === "object" && !Array.isArray(map) &&
    Object.entries(map).every(([date, value]) => dates.has(date) && valid(value));
  let key, ownerKey, raw, cache, active, error, blocked, version = 0;
  let date, base, shownRemote, original, saving = false;
  const changes = () => Object.keys(cache?.pending || {});
  const cloud = day => cache?.notes[day] ?? "";
  function overlap(day) {
    const change = cache?.pending[day];
    return change && change.base !== cloud(day) && change.text !== cloud(day);
  }

  function paint() {
    const pending = changes(), conflicts = pending.filter(overlap);
    status.hidden = !key;
    status.dataset.state = error || pending.length ? "pending" : "ready";
    status.textContent = error || (conflicts.length ?
      "Review private notes for " + conflicts.map(day => dates.get(day)).join(", ") + "." :
      pending.length ? "Private notes saved in this browser, waiting to sync." :
      ownerKey ? "Private notes synced. Open a day’s Private note to view or edit it." : "Checking private notes…");
    for (const button of dayList.querySelectorAll(".private-note-button")) {
      const day = button.dataset.date;
      button.hidden = !key || !cache;
      button.dataset.state = cache?.pending[day] ? "pending" : cloud(day) ? "saved" : "";
      button.querySelector("span").textContent = overlap(day) ? "Review private note" :
        cache?.pending[day] ? "Private note · pending" : "Private note";
    }
  }

  // Don't replace a newer cache from another tab or report a save that failed.
  function persist(next) {
    const json = JSON.stringify(next);
    if (localStorage.getItem(storage) !== raw) throw new Error("stale");
    if (json !== raw) localStorage.setItem(storage, json);
    raw = json;
    cache = next;
  }

  function connect() {
    const token = publisherKey();
    if (token === key) return;
    ++version;
    key = token;
    ownerKey = active = cache = error = blocked = null;
    if (dialog.open) {
      input.readOnly = save.disabled = mine.disabled = other.disabled = true;
      message.textContent = "Connection changed. Copy any unsaved text before reloading.";
    }
    if (key) {
      try {
        raw = localStorage.getItem(storage);
        if (raw !== null) {
          const data = JSON.parse(raw);
          if (!validMap(data.notes, validText) ||
              !validMap(data.pending, p => p && validText(p.base) && validText(p.text))) throw new Error();
          cache = data;
        }
      } catch {
        blocked = true;
        error = "Can’t open the private notes saved in this browser. Check browser storage before retrying.";
      }
      sync();
    }
    paint();
  }

  async function request(token, update) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/traveling/notes", {
        method: update ? "POST" : "GET", cache: "no-store", redirect: "error",
        headers: {Authorization: "Bearer " + token, "Content-Type": "application/json"},
        body: update && JSON.stringify(update), signal: controller.signal
      });
      if (response.status !== 200 && !(update && response.status === 409)) throw new Error(String(response.status));
      const data = await response.json();
      if (!validMap(data.notes, validText) || (!update && !/^[a-zA-Z0-9_-]{43}$/.test(data.ownerKey))) throw new Error();
      return data;
    } finally { clearTimeout(timeout); }
  }

  function receive(notes) {
    const pending = {...cache?.pending};
    for (const [day, edit] of Object.entries(pending)) {
      if (edit.text === (notes[day] ?? "")) delete pending[day];
    }
    persist({notes, pending});
  }

  async function exchange(token, generation) {
    const current = () => generation === version && publisherKey() === token;
    try {
      const data = await request(token);
      if (!current()) return;
      receive(data.notes);
      ownerKey = data.ownerKey;
      error = null;
      for (const day of changes()) {
        if (!cache.pending[day] || overlap(day)) continue;
        const result = await request(token, {date: day, ...cache.pending[day]});
        if (!current()) return;
        receive(result.notes);
      }
    } catch (err) {
      if (!current()) return;
      if (err.message === "401" || err.message === "403") ownerKey = null;
      error = err.message === "stale" ? "Private notes changed in another tab. Reload before editing." :
        err.message === "400" || err.message === "413" ? "A private note couldn’t sync. Check its size and remove any sync codes." :
        err.name === "QuotaExceededError" ? "Browser storage is full. Private notes couldn’t be saved." :
        "Can’t sync private notes right now. Saved changes will retry when connected.";
    } finally {
      if (current()) {
        active = null;
        paint();
        renderPairing();
      }
    }
  }

  function sync() {
    if (!key || blocked || !window.isSecureContext || key !== publisherKey()) return;
    if (!navigator.onLine) {
      error = "Offline. Saved private notes will sync when you reconnect.";
      paint();
      return;
    }
    return active ||= exchange(key, version);
  }

  function display() {
    const conflict = overlap(date);
    const local = cache.pending[date];
    base = local?.base ?? cloud(date);
    shownRemote = cloud(date);
    input.value = local?.text ?? base;
    original = input.value;
    byID("privateNoteLabel").textContent = conflict ? "Your version" : "Your note";
    byID("privateNoteConflict").hidden = mine.hidden = other.hidden = !conflict;
    byID("remoteNoteText").textContent = conflict ? shownRemote || "(Deleted)" : "";
    save.hidden = !!conflict;
    message.textContent = conflict ? "Both devices changed this note. Choose which version to keep." : error || "";
    input.readOnly = save.disabled = mine.disabled = other.disabled = false;
    input.focus();
  }

  async function submit(useMine) {
    if (saving || !key || !cache || key !== publisherKey()) return;
    const text = input.value;
    if (useMine === undefined && text === original) return dialog.close();
    if (useMine !== false && (!validText(text) || [key, ownerKey].some(k => k && text.includes(k)))) {
      message.textContent = "Shorten the note to 16 KB or less and remove any sync codes.";
      return;
    }
    const generation = version;
    saving = true;
    input.readOnly = save.disabled = mine.disabled = other.disabled = true;
    message.textContent = "Saving…";
    try {
      // Don't race a poll that started while the editor was open. Even if
      // it found a new version, submit against what the user actually saw.
      if (useMine === false) await sync();
      else if (active) await active;
      if (version !== generation) return;
      if (useMine === false && error) {
        message.textContent = "Reconnect before discarding your version. Both copies are still saved.";
        return;
      }
      if (useMine === false && shownRemote !== cloud(date)) {
        display();
        message.textContent = "The other version changed again. Review the latest text before choosing.";
        return;
      }
      const pending = {...cache.pending};
      if (useMine === false) delete pending[date];
      else pending[date] = {base: useMine ? shownRemote : base, text};
      persist({notes:cache.notes, pending});
      paint();
      if (useMine !== false) await sync();
      if (version !== generation) return;
      if (overlap(date)) return display();
      dialog.close();
      showToast(cache.pending[date] ? "Private note saved in this browser. Sync pending." :
        useMine === false ? "Other version kept." : text ? "Private note synced." : "Private note deleted.");
    } catch {
      message.textContent = "Couldn’t save. Copy your text before reloading and check browser storage.";
    } finally {
      saving = false;
      if (version === generation) input.readOnly = save.disabled = mine.disabled = other.disabled = false;
    }
  }

  document.addEventListener("travel:days-rendered", paint);
  dayList.addEventListener("click", async event => {
    const button = event.target.closest(".private-note-button");
    if (!button || !key || !cache || saving || dialog.open) return;
    date = button.dataset.date;
    byID("privateNoteHeading").textContent = "Private note · " + dates.get(date);
    dialog.showModal();
    const selected = date;
    input.readOnly = save.disabled = true;
    message.textContent = "Checking for updates…";
    await sync();
    if (dialog.open && key && cache && selected === date) display();
  });
  save.onclick = () => submit();
  mine.onclick = () => submit(true);
  other.onclick = () => submit(false);
  byID("closePrivateNote").onclick = () => { if (!saving) dialog.close(); };
  dialog.addEventListener("cancel", event => { if (saving) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    date = base = shownRemote = original = undefined;
    input.value = byID("remoteNoteText").textContent = "";
    byID("privateNoteConflict").hidden = mine.hidden = other.hidden = true;
    save.hidden = false;
  });
  return {
    connect, sync, get ownerKey() { return ownerKey; }, get pending() { return changes().length > 0; },
    clear() {
      try { localStorage.removeItem(storage); }
      catch { status.textContent = "Couldn’t clear private notes from this browser. Check browser storage."; return false; }
      version++;
      key = cache = active = ownerKey = null;
      paint();
      return true;
    }
  };
}
