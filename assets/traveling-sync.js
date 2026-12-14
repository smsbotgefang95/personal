// One publishing browser, read-only phones. Never send a key in a URL or
// persist the site-wide credential. Updates compare the last accepted revision.
(() => {
  const byID = id => document.getElementById(id);
  const button = byID("phoneSyncButton"), dialog = byID("phoneSyncDialog");
  const secret = byID("travelSyncSecret"), code = byID("travelReadKey");
  const submit = byID("publishTravel"), stop = byID("stopTravelSync");
  const storageKey = stateKey + ".publisher";
  let publisher, timer, busy = false, dirty = false, stale = false, conflict;
  try { publisher = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  const validKey = key => typeof key === "string" && /^[a-zA-Z0-9_-]{43}$/.test(key);
  if (!validKey(publisher?.writeKey) || !validKey(publisher?.readKey) || !publisher.revision) publisher = null;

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
    byID("syncPair").hidden = !publisher || stale;
    submit.disabled = busy || stale;
    submit.textContent = busy ? "Publishing…" : conflict ? "Replace published plan" : publisher ? "Publish now" : "Publish";
    code.value = dialog.open && publisher && !stale ? publisher.readKey : "";
  }

  function persist() {
    try {
      if (publisher) localStorage.setItem(storageKey, JSON.stringify(publisher));
      else localStorage.removeItem(storageKey);
      return true;
    } catch {
      status("Browser storage is unavailable. This connection may only last until the page closes.", "pending");
      return false;
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (publisher && dirty && !stale && !conflict && !busy) {
      timer = setTimeout(() => publish(false), 900);
    }
  }

  async function fingerprint(trip) {
    const data = new TextEncoder().encode(JSON.stringify(trip));
    const hash = await crypto.subtle.digest("SHA-256", data);
    return btoa(String.fromCharCode(...new Uint8Array(hash)));
  }

  async function publish(manual) {
    if (busy || stale || (!manual && (!publisher || conflict || !dirty))) return;
    if (conflict && !window.confirm("Replace the whole published itinerary with this browser’s version? Other browsers’ edits will be lost from the feed.")) return;
    const token = publisher?.writeKey || secret.value.trim();
    if (!token) return;
    if (!window.isSecureContext) {
      status("Use the HTTPS site to publish.", "pending");
      return;
    }
    busy = true;
    dirty = false;
    clearTimeout(timer);
    render();
    status("Publishing itinerary…", "pending");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let published = false;
    try {
      const trip = buildTravelSnapshot();
      const checksum = await fingerprint(trip);
      if (stale) return;
      const body = JSON.stringify({trip, baseRevision: conflict ? conflict.revision : (publisher?.revision ?? null)});
      const response = await fetch("/api/traveling", {
        method: "POST", signal: controller.signal, redirect: "error", cache: "no-store",
        headers: {"Content-Type":"application/json", Authorization:"Bearer " + token},
        body, keepalive: document.hidden && new TextEncoder().encode(body).length < 65536
      });
      if (stale) return;
      if (response.status === 401) {
        publisher = conflict = null;
        persist();
        secret.value = "";
        status("Key not accepted. Enter the Personal site sync key to reconnect.", "pending");
        return;
      }
      if (response.status === 409) {
        conflict = await response.json();
        const reason = conflict.revision ? "Another plan was published " + new Date(conflict.updatedAt).toLocaleString()
          : "The published plan is missing";
        status(reason + ". Automatic updates paused. Only replace it if this browser has the complete plan.", "pending");
        return;
      }
      if (response.status === 413 || response.status === 400) {
        status(response.status === 413 ? "Plan too large. Shorten notes before trying again." :
          "Plan could not be validated. The published plan is unchanged.", "pending");
        return;
      }
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!validKey(result.readKey) || !validKey(result.writeKey) || !result.revision || !result.updatedAt) throw new Error();
      if (stale) return;
      publisher = {writeKey: result.writeKey, readKey: result.readKey, revision: result.revision,
        updatedAt: result.updatedAt, checksum, pending: dirty};
      secret.value = "";
      conflict = null;
      published = true;
      status(dirty ? "More edits waiting…" : "Published " + new Date(result.updatedAt).toLocaleString(), dirty ? "pending" : "ready");
      persist();
    } catch {
      status("Couldn’t verify publication. Check your connection and try again.", "pending");
    } finally {
      clearTimeout(timeout);
      busy = false;
      if (!published) dirty = true;
      if (stale) status("This plan changed in another tab. Reload before publishing.", "pending");
      render();
      if (published && dirty) schedule();
    }
  }

  document.addEventListener("travel:edited", () => {
    if (!publisher && !busy) return;
    dirty = true;
    if (publisher && !stale) {
      publisher.pending = true;
      persist();
      if (!conflict) status("Edits waiting to publish…", "pending");
    }
    schedule();
  });
  window.addEventListener("online", schedule);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) publish(false);
  });
  window.addEventListener("storage", event => {
    if (event.key === null || event.key === stateKey || event.key.startsWith(stateKey + ".") ||
        event.key.startsWith(routePrefix + "mode.") || event.key.startsWith(routePrefix + "location.")) {
      stale = true;
      clearTimeout(timer);
      status("This plan changed in another tab. Reload before publishing.", "pending");
      render();
    }
  });
  button.addEventListener("click", () => { dialog.showModal(); render(); });
  byID("closeSync").onclick = () => dialog.close();
  dialog.addEventListener("close", () => {
    secret.value = code.value = "";
    code.type = "password";
    byID("showTravelCode").textContent = "Show";
  });
  byID("travelSyncForm").onsubmit = event => { event.preventDefault(); publish(true); };
  byID("showTravelCode").onclick = event => {
    code.type = code.type === "password" ? "text" : "password";
    event.currentTarget.textContent = code.type === "password" ? "Show" : "Hide";
  };
  byID("copyTravelCode").onclick = async () => {
    try {
      await navigator.clipboard.writeText(code.value);
      if (!conflict && !dirty) byID("travelSyncStatus").textContent = "Code copied. Paste it into Traveling → Sync.";
    } catch { byID("travelSyncStatus").textContent = "Choose Show and copy the code manually."; }
  };
  stop.onclick = () => {
    if (!confirm("Stop publishing from this browser? Existing phones keep access to the last published plan.")) return;
    clearTimeout(timer);
    publisher = conflict = null;
    dirty = false;
    status("Disconnected. Changes stay in this browser.", "");
    persist();
    render();
  };
  button.hidden = false;
  render();
  if (!publisher) status("Off · Changes stay in this browser until you publish.", "");
  else if (publisher.pending) {
    dirty = true;
    status("Edits waiting to publish…", "pending");
    schedule();
  } else {
    status("Published " + new Date(publisher.updatedAt).toLocaleString(), "ready");
    // A new website version may change the base itinerary without a browser edit.
    const previous = publisher;
    (async () => {
      try {
        const checksum = await fingerprint(buildTravelSnapshot());
        if (previous === publisher && !stale && !busy && !dirty && checksum !== previous.checksum) {
          document.dispatchEvent(new Event("travel:edited"));
        }
      } catch {
        status("Couldn’t read this itinerary. Reload the page before publishing.", "pending");
      }
    })();
  }
})();
