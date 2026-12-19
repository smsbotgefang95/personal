const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync(process.argv[2] || require.resolve("../time-analysis.html"), "utf8");
const code = html.slice(html.indexOf("  const trackerPageModified"), html.lastIndexOf("  installContainedTableWheelScroll();"));
const events = {};
const listen = (name, fn) => { events[name] = fn; };
let reloads = 0;
let modified = "Sat, 19 Dec 2026 15:51:10 GMT";
const state = {
  AbortSignal,
  document: {
    lastModified: new Date(modified).toString(), visibilityState: "visible",
    addEventListener: listen, getElementById: () => ({ addEventListener: listen }),
    querySelector: () => null
  },
  window: {
    setInterval(fn, ms) { assert.equal(ms, 60000); events.poll = fn; },
    addEventListener: listen
  },
  location: { href: "https://example.test/time-analysis.html", reload() { reloads++; } },
  timeEditorBusy: () => false, editingDraftEntryId: "", timeAdminKeyDialogPromise: null,
  queuedTimeWrites: new Set(), privateTimeRefreshInFlight: false, privateTimeSyncState: {mode: "synced"},
  fetch: async () => ({ ok: true, headers: new Map([["Last-Modified", modified], ["Content-Type", "text/html"]]) })
};
vm.runInNewContext(code, state);
(async () => {
  await events.pageshow();
  assert.equal(reloads, 0);
  modified = "Sat, 19 Dec 2026 15:52:10 GMT";
  const pending = events.poll();
  state.queuedTimeWrites.add("switch");
  await pending;
  assert.equal(reloads, 0);
  state.queuedTimeWrites.clear();
  state.document.visibilityState = "hidden";
  await events.poll();
  assert.equal(reloads, 1);
  events.input();
  await events.online();
  assert.equal(reloads, 1);
  console.log("Tracker update checks passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
