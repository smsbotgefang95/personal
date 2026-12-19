// Keep the exact last shared plan alongside this browser's credentials. A
// pending edit is always relative to that base, even after an offline reload.
(() => {
  const byID = id => document.getElementById(id);
  const button = byID("phoneSyncButton"), dialog = byID("phoneSyncDialog");
  const secret = byID("travelSyncSecret"), code = byID("travelReadKey");
  const submit = byID("publishTravel"), stop = byID("stopTravelSync");
  const takeRemote = byID("takeTravelRemote"), access = byID("travelAccess");
  const copy = byID("copyTravelCode"), copyResult = byID("travelCopyResult");
  const storageKey = stateKey + ".publisher";
  const validKey = key => typeof key === "string" && /^[a-zA-Z0-9_-]{43}$/.test(key);
  let publisher, timer, busy = false, dirty = false, stale = false, conflict;
  try { publisher = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  if (!validKey(publisher?.writeKey) || !validKey(publisher?.readKey) || !publisher.revision) publisher = null;
  const privateNotes = createTravelNotes(() => !stale && publisher?.writeKey, render);

  function status(message, state) {
    byID("travelSyncStatus").textContent = message;
    button.dataset.state = state;
    button.textContent = state === "pending" ? "Sync pending" : "iPhone sync";
    button.title = message;
  }

  function render() {
    secret.required = !publisher;
    byID("syncLogin").hidden = !!publisher;
    stop.hidden = !publisher;
    stop.disabled = busy || stale;
    const showPair = !!publisher && validKey(publisher.editKey) && !stale;
    byID("syncPair").hidden = !showPair;
    submit.disabled = takeRemote.disabled = busy || stale;
    takeRemote.hidden = !conflict?.trip;
    const merge = !!(publisher?.baseTrip && conflict?.trip);
    takeRemote.textContent = merge ? "Keep published edits" : "Use published plan";
    submit.textContent = busy ? "Syncing…" : conflict ? (merge ? "Keep browser edits" :
      conflict.trip ? "Replace published plan" : "Restore published plan") : publisher ? "Sync now" : "Publish";
    const ownerKey = showPair && privateNotes.ownerKey;
    access.querySelector('[value="owner"]').disabled = !ownerKey;
    const edit = access.value === "edit", owner = access.value === "owner";
    code.value = dialog.open && showPair ? (owner ? ownerKey || "" : edit ? publisher.editKey : publisher.readKey) : "";
    copy.disabled = byID("showTravelCode").disabled = !code.value;
    byID("travelCodeLabel").textContent = owner ? "iPhone owner code" : edit ? "iPhone editing code" : "View-only code";
    copy.textContent = owner ? "Copy owner code" : edit ? "Copy editing code" : "Copy view-only code";
    byID("travelCodeHelp").textContent = owner ?
      "For your own phone only. Anyone with this code can read and change your private notes and the shared trip. Paste it in Traveling → Sync to include existing phone notes." : edit ?
      "Paste in Traveling → Sync to enable editing. Anyone with this code can change the trip." :
      "Anyone with this code can read the shared trip and its notes. Changing this menu does not revoke existing codes.";
  }

  function persist() {
    try {
      if (publisher) localStorage.setItem(storageKey, JSON.stringify(publisher));
      else localStorage.removeItem(storageKey);
    } catch {
      status("Browser storage is full or unavailable. Keep this page open and try again.", "pending");
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (publisher && !stale && !conflict && !busy) timer = setTimeout(() => sync(), 900);
  }

  function review(result) {
    conflict = result;
    if (!result.trip) {
      status("The shared plan is missing. Restore it only if this browser has the complete itinerary.", "pending");
    } else if (!publisher?.baseTrip) {
      status("A different plan is already published. Choose which entire plan to keep.", "pending");
    } else {
      const details = (result.conflicts || []).join(" • ");
      status("Review overlapping edits. " + details +
        ". Choose which edits to keep for those items. Other changes will be combined.", "pending");
    }
  }

  // Never send a browser change back as a phone edit. Pull-only checks use
  // GET. Opening the old one-way browser connection upgrades it via a
  // revision-checked, idempotent POST to receive the separate editing code.
  async function sync(choice) {
    if (busy || stale || (conflict && !choice) || (!publisher && !choice)) return;
    const token = publisher?.writeKey || secret.value.trim();
    if (!token) { secret.focus(); return; }
    if (!window.isSecureContext) return status("Use the HTTPS site to sync.", "pending");
    const resolving = !!conflict;
    if (resolving && !window.confirm((choice === "remote" ? takeRemote : submit).textContent +
        (publisher?.baseTrip && conflict.trip ? " for the conflicting items?" : " for the whole trip?"))) return;
    busy = true;
    dirty = false;
    clearTimeout(timer);
    render();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const local = buildTravelSnapshot();
      const base = publisher?.baseTrip;
      const different = !base || canonicalTravelSnapshot(local) !== canonicalTravelSnapshot(base);
      const posting = resolving || different || !!publisher?.attempted || !validKey(publisher?.editKey);
      const previous = publisher?.attempted;
      const request = {
        signal: controller.signal, redirect: "error", cache: "no-store",
        headers: {Authorization: "Bearer " + token}
      };
      if (posting) {
        const update = {trip: local, baseTrip: base || null, baseRevision: publisher?.revision || null};
        if (resolving) {
          update.baseRevision = conflict.revision;
          if (base && conflict.trip) update.preferLocal = choice !== "remote";
          else {
            update.baseTrip = null;
            if (choice === "remote") update.trip = conflict.trip;
          }
        }
        if (base && update.baseTrip) {
          if (previous && canonicalTravelSnapshot(previous) !== canonicalTravelSnapshot(local)) {
            update.previousTrip = previous;
          }
          // If the reply is lost and the user changes the draft again, the
          // server needs to recognize our earlier attempt, including undos.
          if (!previous && navigator.onLine) {
            publisher.attempted = local;
            publisher.pending = true;
            persist();
          }
        }
        request.method = "POST";
        request.headers["Content-Type"] = "application/json";
        request.body = JSON.stringify(update);
        request.keepalive = document.hidden && new TextEncoder().encode(request.body).length < 65536;
        status("Syncing itinerary…", "pending");
      }
      const response = await fetch("/api/traveling", request);
      if (stale) return;
      if (publisher && !previous && publisher.attempted && response.status >= 400 && response.status < 500) {
        delete publisher.attempted;
        persist();
      }
      if (response.status === 401 || response.status === 403) {
        publisher = conflict = null;
        persist();
        secret.value = "";
        status("Key not accepted. Enter the website publishing key to reconnect.", "pending");
        return;
      }
      if (response.status === 404 && !posting) return review({revision: null, trip: null});
      if (response.status === 413 || response.status === 400) {
        status(response.status === 413 ? "Plan too large. Shorten notes before trying again." :
          "Plan could not be validated. Your edits remain here.", "pending");
        return;
      }
      if (!response.ok && response.status !== 409) throw new Error();
      const result = await response.json();
      if (stale) return;
      if (response.status === 409) return review(result);
      if (result.trip?.id !== "italy-2027" || !result.revision || !result.updatedAt) throw new Error();
      if (posting && ![result.writeKey, result.editKey, result.readKey].every(validKey)) throw new Error();

      if (!posting && publisher.revision === result.revision && !publisher.pending && !dirty) {
        // A check without a change must not invalidate another open tab.
        status("Synced · Published " + new Date(result.updatedAt).toLocaleString(), "ready");
        return;
      }
      const incoming = canonicalTravelSnapshot(result.trip) !== canonicalTravelSnapshot(local);
      if (incoming) {
        // A second edit during the request still belongs to the old revision.
        // Retain that base and retry the merge instead of erasing the new edit.
        if (dirty || travelHasDrafts()) {
          status("An update is waiting. Finish editing to sync.", "pending");
          return;
        }
        try { importTravelSnapshot(result.trip); }
        catch {
          status("Couldn’t apply the shared plan safely. Your local version is unchanged. Reload and try again.", "pending");
          return;
        }
      }
      const keys = posting ? result : publisher;
      publisher = {writeKey: keys.writeKey, readKey: keys.readKey, editKey: keys.editKey,
        revision: result.revision, updatedAt: result.updatedAt, baseTrip: result.trip, pending: dirty};
      secret.value = "";
      conflict = null;
      status(dirty ? "More changes waiting…" : "Synced · Published " +
        new Date(result.updatedAt).toLocaleString(), dirty ? "pending" : "ready");
      persist();
    } catch {
      status("Couldn’t sync. Reconnect and keep this page open to retry.", "pending");
    } finally {
      clearTimeout(timeout);
      busy = false;
      if (stale) status("This plan changed in another tab. Reload before syncing.", "pending");
      privateNotes.connect();
      render();
      if (dirty) schedule();
    }
  }

  document.addEventListener("travel:edited", () => {
    if (!publisher && !busy) return;
    dirty = true;
    if (publisher && !stale) {
      publisher.pending = true;
      persist();
      if (!conflict) status("Changes waiting to sync…", "pending");
    }
    schedule();
  });
  window.addEventListener("personal-before-refresh", event => {
    if (dirty || busy || conflict || privateNotes.pending || travelHasDrafts()) event.preventDefault();
  });
  window.addEventListener("online", () => { schedule(); privateNotes.sync(); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && dirty) sync();
    else if (!document.hidden) { schedule(); privateNotes.sync(); }
  });
  // A website left open receives phone edits, including after reconnecting.
  setInterval(() => {
    if (!document.hidden && navigator.onLine) {
      if (!dirty) sync();
      privateNotes.sync();
    }
  }, 20000);
  window.addEventListener("storage", event => {
    if (event.key === null || event.key === stateKey || event.key.startsWith(stateKey + ".") ||
        event.key.startsWith(routePrefix + "mode.") || event.key.startsWith(routePrefix + "location.")) {
      stale = true;
      clearTimeout(timer);
      privateNotes.connect();
      status("This plan changed in another tab. Reload before syncing.", "pending");
      render();
    }
  });
  button.addEventListener("click", () => { dialog.showModal(); render(); });
  byID("closeSync").onclick = () => dialog.close();
  function mask() {
    code.type = "password";
    copyResult.textContent = "";
    byID("showTravelCode").textContent = "Show";
  }
  access.onchange = () => { mask(); render(); };
  dialog.addEventListener("close", () => {
    secret.value = code.value = "";
    access.value = "edit";
    mask();
  });
  byID("travelSyncForm").onsubmit = event => { event.preventDefault(); sync("local"); privateNotes.sync(); };
  takeRemote.onclick = () => sync("remote");
  byID("showTravelCode").onclick = event => {
    code.type = code.type === "password" ? "text" : "password";
    event.currentTarget.textContent = code.type === "password" ? "Show" : "Hide";
  };
  copy.onclick = async () => {
    if (!validKey(code.value)) return;
    try {
      await navigator.clipboard.writeText(code.value);
      copyResult.textContent = "Code copied. Paste it into Traveling → Sync.";
    } catch { copyResult.textContent = "Choose Show and copy the code manually."; }
  };
  stop.onclick = () => {
    if (!confirm("Stop syncing from this browser? " + (privateNotes.pending ?
      "This will discard unsynced private notes and remove the browser’s private copy." :
      "This removes the browser’s private notes. The website and connected phones keep their copies."))) return;
    if (!privateNotes.clear()) return;
    clearTimeout(timer);
    publisher = conflict = null;
    dirty = false;
    mask();
    status("Disconnected. Changes stay in this browser.", "");
    persist();
    render();
  };
  button.hidden = false;
  privateNotes.connect();
  render();
  if (!publisher) status("Off · Changes stay in this browser until you publish.", "");
  else {
    status("Checking for changes…", "pending");
    sync();
  }
})();
