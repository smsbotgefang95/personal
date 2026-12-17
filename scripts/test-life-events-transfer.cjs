// Run with node scripts/test-life-events-transfer.cjs. No browser, API, or private saved journal needed.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { trustedLegacyHTML, trustedBaseline, table, writePrivate } = require("./life-events-export.cjs");
const transfer = require("../assets/life-events-transfer.js");
const hash = str => createHash("sha256").update(str).digest("hex");
const root = path.resolve(__dirname, "..");
const source = trustedLegacyHTML();
const page = fs.readFileSync(path.join(root, "life-events-transfer.html"), "utf8");
const built = trustedBaseline();
const manual = { id: "event-1", area: "Social", date: "2026-01-01", endDate: "2026-01-02", sourceColumn: "Visits",
  title: "Title", notes: "保留原文\nPrivate test note", action: "Follow up", lesson: "Listen", people: "Test", tags: "keep" };
const sheet = { ...manual, id: "sheet-import-1" };

test("pinned legacy page, literal table helper and baseline match the historical transfer", async () => {
  assert.equal(hash(source), "19db643dcda20658aeca220dccf1b8f1359774615b11a1e98168115beaeb106d");
  assert.equal(table(source.replace(/\n/g, "\r\n"), "GOOGLE_SHEET_ROWS").length, 140);
  for (const name of ["KNOWN_PEOPLE", "PERSON_ALIASES", "PERSON_DISPLAY_NAMES", "CHINESE_NAME_PINYIN", "PERSON_DISPLAY_ORDER", "AREAS"]) {
    assert.ok(Object.keys(table(source, name)).length);
  }
  const { report, json } = await transfer.prepare(built);
  assert.equal(report.baseline, 140);
  assert.equal(report.hidden, 2);
  assert.equal(report.visibleSocial, 21);
  assert.equal(report.mergedSHA256, hash(json));
  assert.equal(report.baselineSHA256, report.mergedSHA256);
  assert.equal(report.baselineSHA256, "d651969037103b96a616387dda5d002e586de514a8b1b7a83f3c36062d5d1355");
  const saved = await transfer.prepare(built, { ...transfer.empty(), events: built });
  assert.equal(saved.report.added, 0);
  assert.equal(saved.report.mergedSHA256, report.baselineSHA256);
  const dynamic = source.replace(/(const GOOGLE_SHEET_ROWS = [\s\S]*?\x60)/, "$1" + "$" + "{bad()}");
  assert.throws(() => table(dynamic, "GOOGLE_SHEET_ROWS"), transfer.TransferError);
  assert.throws(() => table("", "GOOGLE_SHEET_ROWS"), transfer.TransferError);
  assert.throws(() => table(source, ".*"), transfer.TransferError);
});

test("preserves same-content distinct IDs, local edits, Jan 1, ranges, hidden rows, deleted IDs and topic order", () => {
  const stored = {
    ...transfer.empty(),
    events: [{ ...sheet, notes: "Edited", date: "2023-01-01" }, manual, { ...manual, id: "event-2" },
      { ...manual, id: "sheet-import-9999" }],
    topicOrderByArea: { Social: ["Meetings", "Visits"] },
    hiddenTopicRows: { Social: ["Visits"] },
    deletedImportIds: ["sheet-import-2"]
  };
  const before = JSON.stringify(stored);
  const result = transfer.merge([sheet, { ...sheet, id: "sheet-import-2" }, { ...sheet, id: "sheet-import-3", sourceColumn: "Meetings" }], stored);
  assert.equal(result.counts.saved, 4);
  assert.equal(result.counts.manual, 2);
  assert.equal(result.counts.added, 1);
  assert.equal(result.counts.merged, 5);
  assert.equal(result.counts.excluded, 1);
  assert.equal(result.counts.visibleSocial, 1);
  assert.equal(result.counts.hidden, 4);
  assert.equal(JSON.stringify(stored), before);
  for (const entry of stored.events) assert.deepEqual(result.data.events.find(e => e.id === entry.id), entry);
  for (const key of ["deletedImportIds", "topicOrderByArea", "hiddenTopicRows", "reflections"]) {
    assert.deepEqual(result.data[key], stored[key]);
  }
});

test("protected Parent health source survives a tombstone without replacing edits", () => {
  const entry = { ...sheet, area: "Parent", sourceColumn: "健康" };
  const saved = { ...transfer.empty(), deletedImportIds: [entry.id], events: [{ ...entry, notes: "", lesson: "Keep" }] };
  const { data } = transfer.merge([entry], saved);
  assert.deepEqual(data.events, [{ ...entry, lesson: "Keep" }]);
  assert.deepEqual(data.deletedImportIds, saved.deletedImportIds);
  saved.events[0].notes = "Edited";
  assert.equal(transfer.merge([entry], saved).data.events[0].notes, "Edited");
});

test("invalid, conflicting, duplicate or unexpected fields stop the transfer instead of filtering the originals", () => {
  for (const invalid of [
    { events: null }, { events: [manual, manual] }, { events: [{ ...manual, id: "" }] },
    { events: [{ ...manual, token: "credential" }] }, { events: [sheet], deletedImportIds: [sheet.id] },
    { topicOrderByArea: [] }, { hiddenTopicRows: { Social: 42 } }, { deletedImportIds: ["bad"] }, { adminKey: "secret" }
  ]) {
    assert.throws(() => transfer.merge([sheet], { ...transfer.empty(), ...invalid }), transfer.TransferError);
  }
});

// A synthetic browser surface with no access to user storage, network, or downloads.
function fakeView(events) {
  const nodes = Object.fromEntries([...page.matchAll(/ id="([^"]+)"/g)].map(m => [m[1], { textContent: "" }]));
  nodes.download.disabled = true;
  nodes.download.addEventListener = (action, fn) => { nodes.download[action] = fn; };
  const reads = [], requests = [], downloads = [];
  const values = {
    "personal.lifeEvents.v1": events,
    "personal-life-events-admin-key-v1": "never-export-this"
  };
  let blob;
  const view = {
    isSecureContext: true, location: { origin: "https://example.invalid" },
    localStorage: { getItem(k) { reads.push(k); return values[k] ?? null; } },
    document: {
      getElementById: id => nodes[id],
      body: { append() {} },
      createElement() { return { click() { downloads.push({ name: this.download, blob }); }, remove() {} }; }
    },
    URL: { createObjectURL(value) { blob = value; return "blob:private"; }, revokeObjectURL() {} },
    setTimeout(fn) { fn(); },
    async fetch(url, opts) {
      requests.push({ url, opts });
      return { ok: true, status: 200, json: async () => ({
        baseline: built.map(e => Object.fromEntries(Object.entries(e).reverse()))
      }) };
    }
  };
  view.top = view.self = view;
  return { view, reads, requests, downloads, nodes, values };
}
test("only four legacy keys, one protected baseline GET, explicit click and no credentials in the file", async () => {
  const mock = fakeView(JSON.stringify([manual]));
  await transfer.mount(mock.view);
  const { reads, requests, downloads, nodes } = mock;
  assert.deepEqual(reads, ["personal.lifeEvents.v1", "personal.lifeEvents.deletedImportIds.v1",
    "personal.lifeEvents.topicOrderByArea.v1", "personal.lifeEvents.hiddenTopicRows.v1"]);
  assert.equal(nodes.download.disabled, false);
  assert.equal(nodes.manual.textContent, "1");
  assert.equal(nodes.visibleSocial.textContent, "22");
  assert.equal(nodes.baselineSHA256.textContent, transfer.baselineDigest);
  assert.equal(downloads.length, 0);
  assert.ok(!JSON.stringify(nodes).includes("Private test note"));
  nodes.download.click();
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].name, "Life-Events-transfer.json");
  const content = await downloads[0].blob.text();
  assert.equal(hash(content), nodes.mergedSHA256.textContent);
  assert.ok(!content.includes("never-export-this"));
  assert.equal(hash(JSON.stringify(JSON.parse(content).events.at(-1))), hash(JSON.stringify(manual)));
  assert.deepEqual(reads.slice(0, 4), reads.slice(4));
  assert.deepEqual(requests, [{ url: "/api/life-journal", opts: {
    method: "GET", mode: "same-origin", credentials: "same-origin", cache: "no-store",
    redirect: "error", referrerPolicy: "no-referrer",
    headers: { "X-Life-Journal": "web", "X-Life-Transfer": "baseline" }
  } }]);
  mock.values["personal.lifeEvents.v1"] = "[]";
  nodes.download.click();
  assert.equal(downloads.length, 1);
  assert.equal(nodes.download.disabled, true);
});
test("unpaired profile gets pairing guidance before any local journal read", async () => {
  const mock = fakeView("[]");
  mock.view.fetch = async () => ({ ok: false, status: 401 });
  await transfer.mount(mock.view);
  assert.equal(mock.nodes.download.disabled, true);
  assert.match(mock.nodes.error.textContent, /Pair this browser/);
  assert.equal(mock.nodes.pairing.hidden, false);
  assert.equal(mock.reads.length, 0);
  assert.equal(mock.downloads.length, 0);
});
test("rejects a current journal, extra fields, changed history or incomplete baseline", async () => {
  for (const payload of [
    { revision: 2, data: { events: built } },
    { baseline: built, data: {} },
    { baseline: built.slice(1) },
    { baseline: built.map((e, i) => i ? e : { ...e, notes: "Altered" }) },
    { baseline: built.map((e, i) => i ? e : { ...e, credential: "secret" }) }
  ]) {
    const mock = fakeView("[]");
    mock.view.fetch = async () => ({ ok: true, status: 200, json: async () => payload });
    await transfer.mount(mock.view);
    assert.equal(mock.nodes.download.disabled, true);
    assert.ok(mock.nodes.error.textContent);
    assert.equal(mock.downloads.length, 0);
  }
});
test("empty profile gets a clear warning, unreadable data and missing source block download", async () => {
  const mock = fakeView(null);
  await transfer.mount(mock.view);
  assert.match(mock.nodes.warning.textContent, /No saved entries/);
  for (const bad of ["invalid JSON", "[null]"]) {
    const data = fakeView(bad);
    await transfer.mount(data.view);
    assert.equal(data.nodes.download.disabled, true);
    assert.ok(data.nodes.error.textContent);
  }
  const failed = fakeView("[]");
  failed.view.fetch = async () => ({ ok: false });
  await transfer.mount(failed.view);
  assert.equal(failed.nodes.download.disabled, true);
});
test("CLI refuses public paths", () => {
  assert.throws(() => writePrivate(path.join(root, "life-events.html"), "synthetic"), transfer.TransferError);
});
