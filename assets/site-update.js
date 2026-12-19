// Only public static file hashes are compared. No form data leaves this tab.
(() => {
  if (!/^https?:$/.test(location.protocol)) return;
  const page = location.pathname.split("/").pop() || "index.html";
  const edits = new Set();
  let baseline, checking = false, lastInteraction = 0;

  function rememberEdit({ target }) {
    // Modal editors and synchronizers veto refresh themselves. These inline
    // editors keep a draft until their form resets or the editor is removed.
    if (target.closest("#dailyNoteForm, #plantForm, #entryForm, #taskForm, #noteForm") ||
        (page === "logic.html" && target.matches("textarea, [contenteditable=true]"))) {
      edits.add(target);
    }
  }
  document.addEventListener("input", rememberEdit, true);
  document.addEventListener("change", rememberEdit, true);
  document.addEventListener("reset", event => {
    queueMicrotask(() => {
      if (!event.defaultPrevented) {
        for (const field of edits) if (field.form === event.target || event.target.contains(field)) edits.delete(field);
      }
    });
  }, true);
  for (const name of ["pointerdown", "keydown", "input", "drop"]) {
    document.addEventListener(name, () => { lastInteraction = Date.now(); }, true);
  }

  function safe() {
    if (Date.now() - lastInteraction < 10000 || document.readyState !== "complete" ||
        document.activeElement?.closest("input, textarea, select, [contenteditable=true]") ||
        document.querySelector("dialog[open], .modal-backdrop.open, body.busy, .status.busy, [aria-busy=true]") ||
        window.speechSynthesis?.speaking ||
        [...document.querySelectorAll("audio, video")].some(media => !media.paused)) return false;
    for (const field of edits) {
      if (!field.isConnected) edits.delete(field);
      else return false;
    }
    return window.dispatchEvent(new Event("personal-before-refresh", { cancelable: true }));
  }

  async function check() {
    if (checking) return;
    checking = true;
    try {
      const response = await fetch("/site-revisions.json", {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) return;
      const current = (await response.json())[page];
      if (!current?.[page] || !Object.values(current).every(hash => /^[a-f0-9]{64}$/.test(hash))) return;
      if (!baseline) { baseline = current; return; }
      if (JSON.stringify(current) === JSON.stringify(baseline) || !safe()) return;

      // Refresh changed files even when the HTML still uses the same cache key.
      for (const element of document.querySelectorAll('script[src], link[rel="stylesheet"]')) {
        const url = new URL(element.src || element.href, location.href);
        const path = url.pathname.slice(1);
        if (url.origin !== location.origin || !current[path] || current[path] === baseline[path]) continue;
        const asset = await fetch(url, { cache: "reload", redirect: "error", signal: AbortSignal.timeout(15000) });
        if (!asset.ok) return;
        await asset.arrayBuffer();
      }
      if (safe()) location.reload();
    } catch {
      // Retry on reconnect or next poll. Never reload on an incomplete response.
    } finally {
      checking = false;
    }
  }

  check();
  window.setInterval(check, 60000);
  window.addEventListener("online", check);
  window.addEventListener("pageshow", event => { if (event.persisted) check(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
})();
