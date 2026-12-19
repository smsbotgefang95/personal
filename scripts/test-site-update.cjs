const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");
const { execFileSync } = require("node:child_process");
const root = require("node:path").resolve(__dirname, "..");
process.chdir(root);
execFileSync("python3", ["scripts/site-revisions.py", "."]);
const pages = JSON.parse(fs.readFileSync("site-revisions.json"));
const code = fs.readFileSync("assets/site-update.js", "utf8");

test("all non-tracker pages, public local dependencies only", () => {
  const names = fs.readdirSync(".").filter(n => n.endsWith(".html") && n !== "time-analysis.html");
  assert.deepEqual(Object.keys(pages), names.sort());
  for (const page of names) {
    assert.ok(pages[page][page]);
    assert.ok(pages[page]["assets/site-update.js"]);
    assert.ok(Object.keys(pages[page]).every(n => !n.includes(":") && /\.(html|js|css)$/.test(n)));
  }
  assert.ok(pages["life-events.html"]["assets/life-browser.js"]);
});

test("only changed pages refresh, after drafts and saves clear", async () => {
  const window = new EventTarget();
  let poll, reloads = 0, blocked = false, offline = false, downloads = 0;
  const current = structuredClone(pages);
  const events = {};
  const document = {
    readyState: "complete", hidden: true, querySelector: () => null,
    querySelectorAll: selector => selector.startsWith("script") ? [{src:"/assets/site-nav.js?v=1"}] : [],
    addEventListener(type, fn) { (events[type] ||= []).push(fn); }
  };
  window.setInterval = (fn, ms) => { assert.equal(ms, 60000); poll = fn; };
  window.addEventListener("personal-before-refresh", event => { if (blocked) event.preventDefault(); });
  const location = new URL("https://example.test/");
  location.reload = () => reloads++;
  let now = 100000;
  const fetch = async (url, options) => {
    if (offline) throw Error("offline");
    if (options.cache === "reload") {
      downloads++;
      return {ok:true, arrayBuffer: async () => { blocked = true; }};
    }
    return {ok:true, json: async () => structuredClone(current)};
  };
  vm.runInNewContext(code, {window, document, fetch, location, Event, URL, AbortSignal, queueMicrotask, Date:{now:()=>now}});
  await new Promise(resolve => setImmediate(resolve));
  current["books.html"]["books.html"] = "b".repeat(64);
  await poll();
  assert.equal(reloads, 0);
  current["index.html"]["index.html"] = "a".repeat(64);
  offline = true;
  await poll();
  offline = false;
  const form = {};
  for (const fn of events.input) fn({target:{closest:()=>form, form, isConnected:true}});
  now += 20000;
  await poll();
  assert.equal(reloads, 0);
  events.reset[0]({target:form});
  await Promise.resolve();
  blocked = true;
  await poll();
  assert.equal(reloads, 0);
  blocked = false;
  await poll();
  assert.equal(reloads, 1);
  current["index.html"]["assets/site-nav.js"] = "c".repeat(64);
  await poll();
  assert.equal(downloads, 1);
  assert.equal(reloads, 1);
});
