#!/usr/bin/env node
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "../time-analysis.html"), "utf8");
const functions = [
  "cleanLabel", "cleanClientPayload", "cleanDeletedEntryKeys", "mergeTimePayloads",
  "mergeDeletedEntryKeys", "timestampMs", "choosePayloadRecord", "mergePayloadRecordMaps",
  "timePayloadEntryTimestamp", "mergeTimePayloadEntries", "mergedPayloadUpdatedAt", "activeEntryDateValues",
  "mergedActiveEntry", "timePayloadHasPrivateData", "latestTimePayloadDate", "shouldUploadLocalTimePayload",
  "timeApi", "postTimePayload", "enqueueTimePayloadSync", "resolveTimerConflict", "shouldFallbackToLocalTimeSave",
  "saveTimePayload", "syncOptimisticTimePayload", "loadPrivateTimeData", "schedulePrivateTimeRefresh"
].map((name) => {
  const start = html.search(new RegExp("^  (?:async )?function " + name + "\\(", "m"));
  assert.ok(start >= 0, name);
  return html.slice(start, html.indexOf("\n  }", start) + 4);
}).join("\n");

const start = "2026-12-15T09:00:00.000Z";
const stop = "2026-12-15T10:00:00.000Z";
const later = "2026-12-15T10:05:00.000Z";
const active = {id: "before", start, taskName: "Before"};
const completed = {...active, stop, updatedAt: stop};
const phone = {trackerRevision: "shared-phone", entries: [completed], activeEntry: {id: "phone", start: stop}, updatedAt: stop};
const before = {trackerRevision: "web-1", entries: [], activeEntry: active, updatedAt: start};
const reply = (data, status = 200) => ({ok: status === 200, status, json: async () => data});

function setup() {
  const events = [];
  let deferred;
  const ctx = {
    AbortController, TIME_ENTRIES_API: "/api/time-entries",
    timePayloadSyncQueue: Promise.resolve(), queuedTimeWrites: new Set(), privateTimeLoadId: 0,
    privateTimeRefreshTimer: null, privateTimeRefreshInFlight: false, lastPrivateTimeRefreshAt: 0,
    timePayload: structuredClone(before), privateTimeSyncState: {mode: "synced"},
    cleanTaskOverrides: value => value || {}, cleanTaskMerges: value => value || {},
    repairMalformedSleepSplit: entry => ({entry}), isoNow: () => later,
    ensureTimeAdminKey: async () => "test", resolveTimeAdminKey: async () => "test",
    showPrivateTimeLoadButton() {}, setTrackerStatus() {}, renderPrivateTimeSyncState() {},
    timeEditorBusy: () => false, scheduleAutoDoneTaskSync: () => events.push("auto"),
    stopAiAgentBreakAlarm: () => events.push("silence"), renderTimerState: () => events.push("timer"),
    renderTimePayloadState: () => events.push("render"),
    readLocalTimePayload: () => ctx.timePayload,
    readPrivateTimeSyncState: () => ctx.privateTimeSyncState,
    writeLocalTimePayload: payload => { ctx.stored = structuredClone(payload); },
    setPrivateTimeSyncState: (mode, options) => { ctx.privateTimeSyncState = {mode, ...options}; },
    window: {
      setTimeout(fn, delay) { if (!delay) deferred = fn; return 1; },
      clearTimeout() {}
    },
    poll: () => { ctx.schedulePrivateTimeRefresh({force: true, checkRevision: true}); return deferred(); },
    events
  };
  vm.createContext(ctx);
  vm.runInContext(functions, ctx);
  return ctx;
}

async function run() {
  const local = {
    trackerRevision: "web-1", updatedAt: later, activeEntry: {id: "web", start: later},
    taskOverrides: {edited: {updatedAt: later, status: "done"}},
    entries: [{...completed, stop: later, updatedAt: later, pendingTimerId: active.id},
      {...completed, id: "split", pendingTimerId: active.id},
      {...completed, id: "manual", updatedAt: later}]
  };
  // The phone wins the timer conflict even if a local task edit is dated later.
  let ctx = setup();
  const merged = ctx.mergeTimePayloads({...phone, activeEntry: null}, local);
  assert.equal(merged.activeEntry, null);
  assert.equal(merged.trackerRevision, phone.trackerRevision);
  assert.equal(merged.taskOverrides.edited.status, "done");
  assert.deepEqual(Array.from(merged.entries, entry => entry.id), ["manual", "before"]);
  assert.equal(merged.entries.at(-1).stop, stop);
  assert.equal(ctx.mergeTimePayloads(before, local).activeEntry.id, "web", "uncontested offline changes remain eligible");

  // A stale timer alone must not cause a write on refresh. A genuine cached
  // task edit still needs to sync even when the phone changed the timer later.
  ctx.timePayload = {...before, updatedAt: later};
  const uploads = [];
  ctx.fetch = async (url, options) => {
    if (!options.body) return reply(phone);
    const payload = JSON.parse(options.body);
    uploads.push(payload);
    return reply({payload});
  };
  await ctx.loadPrivateTimeData();
  assert.equal(uploads.length, 0);
  assert.equal(ctx.stored.activeEntry.id, "phone");
  ctx.timePayload = {...before, taskOverrides: {example: {updatedAt: start, status: "done"}}};
  await ctx.loadPrivateTimeData();
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].taskOverrides.example.status, "done");
  assert.equal(uploads[0].activeEntry.id, "phone");
  assert.equal(uploads[0].trackerRevision, phone.trackerRevision);

  // Several quick website taps arrive before the first response.
  ctx = setup();
  const sent = [];
  ctx.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    sent.push(body.trackerRevision);
    return reply({payload: {...body, trackerRevision: "web-" + (sent.length + 1)}});
  };
  await Promise.all(["b", "c", "d"].map(id => ctx.postTimePayload({...before, activeEntry: {id, start}})));
  assert.deepEqual(sent, ["web-1", "web-2", "web-3"]);
  assert.equal(ctx.queuedTimeWrites.size, 0);

  // A stale compact edit may report a phone revision, but it must never give
  // a queued full save permission to revive a stale timer.
  ctx = setup();
  ctx.timePayload = local;
  const requests = [];
  ctx.fetch = async (url, options) => {
    const body = options.body && JSON.parse(options.body);
    requests.push([options.method, body?.trackerRevision]);
    if (!body) return reply(phone);
    if (body.appendEntriesOnly) return reply({payload: phone, partialEntries: false});
    return reply({error: "tracker_conflict"}, 409);
  };
  const results = await Promise.allSettled([
    ctx.postTimePayload({appendEntriesOnly: true, trackerRevision: "web-1", entries: []}),
    ctx.postTimePayload(local),
    ctx.postTimePayload({...local, activeEntry: {id: "queued"}, entries: [...local.entries,
      {...completed, id: "web", pendingTimerId: "web"}]})
  ]);
  assert.deepEqual(requests, [["POST", "web-1"], ["POST", "web-1"], ["GET", undefined]]);
  for (const result of results.slice(1)) {
    assert.equal(result.reason.status, 409);
    assert.equal(ctx.shouldFallbackToLocalTimeSave(result.reason), false);
  }
  assert.equal(ctx.stored.activeEntry.id, "phone");
  assert.equal(ctx.stored.trackerRevision, phone.trackerRevision);
  assert.equal(ctx.stored.taskOverrides.edited.status, "done");
  assert.deepEqual(ctx.stored.entries.map(entry => entry.id), ["manual", "before"]);
  assert.equal(ctx.stored.entries.at(-1).stop, stop);

  // A revision check costs no history transfer until a change is observed.
  ctx = setup();
  const urls = [];
  let revision = before.trackerRevision;
  ctx.fetch = async (url, options) => {
    urls.push(url);
    assert.equal(options.headers["X-Time-Tracking-Admin-Key"], "test");
    return reply(url.endsWith("revisionOnly=1") ? {revision} : {...phone, activeEntry: null});
  };
  await ctx.poll();
  assert.deepEqual(urls, ["/api/time-entries/tracker?revisionOnly=1"]);
  revision = phone.trackerRevision;
  await ctx.poll();
  assert.equal(urls.length, 3);
  assert.equal(ctx.stored.activeEntry, null);
  assert.equal(ctx.stored.entries[0].id, "before");
  assert.ok(["silence", "timer", "auto"].every(name => ctx.events.includes(name)));
  ctx.timeEditorBusy = () => true;
  await ctx.poll();
  assert.equal(urls.length, 3, "a poll must not clear the open editor");

  // A GET that returns after a newly acknowledged write cannot roll it back.
  ctx = setup();
  let finish;
  ctx.fetch = async (url, options) => {
    if (options.method === "GET") return new Promise(resolve => { finish = () => resolve(reply(before)); });
    return reply({payload: {...local, trackerRevision: "web-new"}});
  };
  const loading = ctx.loadPrivateTimeData();
  await new Promise(resolve => setImmediate(resolve));
  ctx.timePayload = local;
  await ctx.syncOptimisticTimePayload(local, "Saved");
  finish();
  assert.equal(await loading, false);
  assert.equal(ctx.stored.trackerRevision, "web-new");
  assert.equal(ctx.stored.activeEntry.id, "web");
  console.log("Website timer revisions, queued switches, conflict recovery, polling, and late responses passed.");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
