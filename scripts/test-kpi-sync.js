#!/usr/bin/env node
// Run with node scripts/test-kpi-sync.js. Synthetic data only. No network or browser storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '.fixtures', 'kpi-dashboard.html.txt'), 'utf8');
const script = html.slice(html.indexOf('<script>') + '<script>'.length, html.lastIndexOf('</script>'));
new vm.Script(script);
const source = script.slice(0, script.lastIndexOf('\nrenderQuickUrineLog();'));
const response = (body, status = 200) => ({ ok: status === 200, status, json: async () => structuredClone(body) });
const flush = () => new Promise(resolve => setImmediate(resolve));

function element() {
  return {
    style: {}, dataset: {}, children: [], options: [], value: '', textContent: '', hidden: false, disabled: false,
    add(option) { this.options.push(option); },
    addEventListener(name, fn) { if (name === "close") this.onclose = fn; else this[name] = fn; },
    appendChild(child) { this.children.push(child); },
    querySelectorAll() { return this.children; },
    showModal() { this.open = true; }, close() { this.open = false; this.onclose?.(); }, focus() {}
  };
}

function setup(connected = true) {
  const nodes = {};
  const el = key => nodes[key] ||= element();
  const storage = new Map(connected ? [['personal.timeTracking.adminKey.v1', 'test-key']] : []);
  let timer;
  const ctx = vm.createContext({
    Option: class { constructor(text, value) { this.text = text; this.value = value; this.dataset = {}; } },
    URLSearchParams, AbortSignal, ChartDataLabels: {}, Chart: class {
      static defaults = { font: {}, plugins: { legend: {} } };
      constructor(el, options) { el.chart = options.data; }
      destroy() {}
    },
    window: { ...element(), location: { hostname: 'test.invalid' }, confirm: () => false },
    document: { ...element(), getElementById: el, querySelector: el, createElement: element },
    localStorage: { getItem: key => storage.get(key), setItem: (k, v) => storage.set(k, v) },
    getComputedStyle: node => node.style,
    setInterval() {}, setTimeout(fn) { timer = fn; }, clearTimeout() { timer = null; }
  });
  vm.runInContext(source, ctx);
  const renderDashboard = ctx.render;
  const renderDetails = ctx.renderHydrationDetails;
  const renderComparison = ctx.renderFluidComparisonChart;
  ctx.render = ctx.renderFluidComparisonChart = ctx.renderHydrationDetails = () => {};
  const date = ctx.localDateStr();
  el('entryDate').value = date;
  el('waterLogAmount').value = '250';
  const fields = { ...ctx.dayFields({ sleepScore: 82, nightUrination: 0, minutesAwake: 0,
    workout: 'NA', water: 600, stopWaterTime: '2:45 PM' }) };
  const calls = [];
  const server = { fields, drinks: [], visits: [], flags: {} };
  let revisionNumber = 0;
  const nextRevision = () => (++revisionNumber).toString(16).padStart(64, '0');
  ctx.fetch = async (url, options = {}) => {
    const { pathname, searchParams } = new URL(url, 'https://test.invalid');
    const method = options.method || 'GET';
    const body = options.body && JSON.parse(options.body);
    const action = searchParams.get('action');
    const ifMatch = options.headers?.['If-Match'];
    calls.push({ pathname, action, method, body, ifMatch, flags: searchParams.get('sleepTracked') });
    if (pathname.startsWith('/api/')) {
      const key = pathname.includes('urine') ? 'X-Urine-Log-Admin-Key' : 'X-Water-Log-Admin-Key';
      assert.equal(options.headers[key], 'test-key');
      assert.equal(options.cache, 'no-store');
    } else {
      assert.equal(options.headers, undefined, 'key must never be sent to Apps Script');
    }
    if (action === 'getData') return response(server.rows || [{ date, ...fields }]);
    if (action === 'getForDate') return response({ found: true, ...fields });
    if (action === 'update') {
      calls.at(-1).params = Object.fromEntries(searchParams);
      if (searchParams.has('previousWater')) {
        if (server.rejectClear || searchParams.get('previousWater') !== fields.water ||
            searchParams.get('previousStopWaterTime') !== ctx.timeInputValue(fields.stopWaterTime)) {
          return response({ success: false, message: 'Water changed on another device.' });
        }
        if (!server.keepWater) fields.water = '';
        if (!server.keepStop) fields.stopWaterTime = '';
        return response({ success: true });
      }
      for (const key of Object.keys(fields)) {
        const value = searchParams.get(key);
        if (value) fields[key] = value; // Legacy sheet updates ignore blank parameters.
      }
      return response({ success: true });
    }
    if (pathname === '/api/kpi-day') {
      const day = body?.date || searchParams.get('date');
      if (server.reject) return response({ ok: false }, 401);
      if (searchParams.has('sleepTracked')) {
        assert.equal(searchParams.toString(), 'sleepTracked=1');
        assert.equal(method, 'GET');
        assert.equal(options.redirect, 'error');
        return response({ ok: true, sleepTracked: server.flags });
      }
      if (!body && server.days?.[day]) return response({ ok: true, fields: server.days[day], date: day });
      if (body) {
        if (Object.keys(body.changes).some(key => fields[key] !== body.base[key] && fields[key] !== body.changes[key])) {
          return response({ ok: false, error: 'conflict', fields, date: day }, 409);
        }
        Object.assign(fields, body.changes);
      }
      return response({ ok: true, fields, date: day });
    }
    const water = pathname.startsWith('/api/water-entries');
    const entries = water ? server.drinks : server.visits;
    if (pathname === '/api/water-entries/browser-sync') return server.browserSync(body);
    if (water && method === 'GET' && server.retiredBrowserIds) return response({ entries, retiredBrowserIds: server.retiredBrowserIds });
    if (method === 'GET') return response({ entries });
    const index = entries.findIndex(e => e.id === (body?.id || pathname.split('/').pop()));
    if (ifMatch && (index < 0 || ifMatch !== '"' + entries[index].revision + '"')) {
      return response({ ok: false, error: 'stale_entry' }, 412);
    }
    if (method === 'POST' && index < 0) {
      entries.push({ ...body, revision: nextRevision() });
      if (water) fields.water = String(Number(fields.water) + body.amountMl);
      if (server.dropReply) { server.dropReply = false; throw new Error('Reply lost'); }
    }
    if (method === 'PUT') {
      const original = entries[index];
      if (server.rejectMove) return response({ ok: false, error: 'invalid_entry' }, water ? 422 : 400);
      if (body.date && body.date !== original.date && !ifMatch) return response({ ok: false }, 400);
      entries[index] = { ...original, ...body, revision: nextRevision() };
      if (water && server.days) {
        const moved = entries[index];
        const source = server.days[original.date];
        const destination = server.days[moved.date];
        const remaining = Number(source.water) - original.amountMl;
        source.water = remaining ? String(remaining) : '';
        if (!remaining || source.stopWaterTime === original.time) {
          source.stopWaterTime = entries.filter(e => e.id !== moved.id && e.date === original.date)
            .map(e => e.time).sort().pop() || '';
        }
        destination.water = String(Number(destination.water) + moved.amountMl);
        if (moved.time > destination.stopWaterTime) destination.stopWaterTime = moved.time;
        server.rows = Object.entries(server.days).map(([date, fields]) => ({ date, ...fields }));
      } else if (water) {
        fields.water = String(Number(fields.water) - original.amountMl + body.amountMl);
        fields.stopWaterTime = entries.filter(e => e.date === original.date).map(e => e.time).sort().pop();
      }
      if (server.dropMoveReply) {
        server.dropMoveReply = false;
        throw new Error('Move response lost');
      }
      // A water PUT returns the destination total only. The browser must
      // independently refresh the old day, including any untimed remainder.
      return response({ ok: true, entry: entries[index], totalMl: water
        ? Number((server.days?.[entries[index].date] || fields).water) : null });
    }
    if (method === 'DELETE') {
      const [deleted] = entries.splice(index, 1);
      if (water) {
        const total = Number(fields.water) - deleted.amountMl;
        fields.water = total ? String(total) : '';
        if (!total) fields.stopWaterTime = '';
        else if (fields.stopWaterTime === deleted.time) {
          fields.stopWaterTime = entries.filter(e => e.date === deleted.date).map(e => e.time).sort().pop() || '';
        }
      }
    }
    return response({ ok: true, entry: method === 'DELETE' ? undefined : entries[index] || entries.at(-1),
      totalMl: Number(fields.water) });
  };
  return { ctx, el, date, fields, server, calls, renderDashboard, renderDetails, renderComparison,
    focus: () => { ctx.window.focus(); timer(); },
    visibility: () => { ctx.document.visibilitychange(); timer(); } };
}

async function connectDaily() {
  const { ctx, el, calls } = setup(false);
  await ctx.connectUrineSync();
  assert.equal(el('dailySyncDialog').open, true);
  const original = ctx.fetch;
  ctx.fetch = async () => response({ error: 'admin_key_required' }, 401);
  await ctx.connectUrineSync('bad-key');
  assert.equal(ctx.urineAdminKey(), '');
  assert.match(el('dailyConnectStatus').textContent, /Check the private key/);
  ctx.fetch = async url => url.includes('kpi-day')
    ? response({ ok: true, fields: {} }) : response({ entries: [] });
  await ctx.connectUrineSync('test-key');
  assert.equal(ctx.urineAdminKey(), '', 'reject a malformed daily endpoint before saving a key');
  assert.match(el('dailyConnectStatus').textContent, /Incomplete reply/);
  ctx.fetch = original;
  await ctx.connectUrineSync('test-key');
  await flush();
  assert.equal(el('dailySyncDialog').open, false, el('dailyConnectStatus').textContent);
  assert.equal(ctx.urineAdminKey(), 'test-key');
  assert.equal(el('dailySyncBtn').textContent, 'Sync Daily');
  assert.ok(calls.every(c => c.method === 'GET'));
}

async function sleepTracking() {
  const { ctx, el, server, calls, renderDashboard } = setup();
  const legacy = 'Sat Dec 30 1899 16:32:00 GMT-0500 (Eastern Standard Time)';
  assert.equal(ctx.dayFields({ stopWaterTime: legacy }).stopWaterTime, '16:32');
  assert.equal(ctx.parseStopHour(legacy), 16 + 32 / 60);
  assert.equal(ctx.timeInputValue('12:45 PM'), '12:45');
  assert.equal(ctx.timeInputValue('12:45 AM'), '00:45');
  assert.equal(ctx.timeInputValue('4:32:00 PM'), '16:32');
  assert.equal(ctx.parseStopHour('27:99'), null);
  const first = '2020-06-01', second = '2020-06-02';
  const habits = { workout: 'Yes', stretch: 'Yes', footbath: 'NA', massage: 'NA', badMood: 'No',
    wakeOnTime: 'Yes', water: 400, stopWaterTime: legacy, nightUrination: 0 };
  server.rows = [
    { ...habits, date: second, sleepScore: 92, sleepOnTime: 'Yes', minutesAwake: 20 },
    { ...habits, date: first, sleepScore: 60, sleepOnTime: 'No', minutesAwake: 80 },
    { ...habits, date: '2020-06-03' }
  ];
  server.flags = { [first]: 'No', [second]: 'Yes', '2020-06-03': 'No' };
  let rendered;
  ctx.render = rows => { rendered = rows; renderDashboard(rows); };
  await ctx.loadData();
  assert.equal(calls.filter(c => c.flags === '1').length, 1);
  assert.equal(rendered[0].sleepTracked, 'No');
  assert.equal(rendered[1].sleepTracked, 'Yes');
  assert.equal(el('missingSummary').textContent, '0 incomplete days');
  assert.equal(el('avgSleep').textContent, '92.00');
  assert.equal(el('avgWakeTime').textContent, 20);
  assert.match(el('lateReasonTitle').textContent, /0 late nights/);
  assert.equal(el('sleepSyncStatus').hidden, true);
  assert.equal(el('loadingOverlay').style.display, 'none', el('loadingOverlay').textContent);

  // Missing, invalid and delayed flag responses cannot block the core dashboard.
  const original = ctx.fetch;
  ctx.fetch = async (url, options) => {
    if (url.includes('sleepTracked=')) throw new Error('Offline');
    return original(url, options);
  };
  await ctx.loadData();
  assert.equal(rendered.length, 3);
  assert.equal(el('sleepSyncStatus').hidden, false);
  assert.match(el('sleepSyncStatus').textContent, /untracked nights/);
  assert.equal(el('missingSummary').textContent, '2 incomplete days');
  ctx.fetch = original;
  server.flags = { [first]: 'invalid' };
  await ctx.loadData();
  assert.equal(el('sleepSyncStatus').hidden, false);
  let finishOld;
  ctx.fetch = (url, options) => url.includes('sleepTracked=')
    ? new Promise(resolve => { finishOld = resolve; }) : original(url, options);
  const earlier = ctx.loadData();
  ctx.fetch = original;
  server.flags = { [first]: 'No', [second]: 'Yes' };
  await ctx.loadData();
  finishOld(response({ ok: false }, 503));
  await earlier;
  assert.equal(el('sleepSyncStatus').hidden, true);
  assert.equal(rendered[0].sleepTracked, 'No');
  assert.equal(el('lateReasonList').innerHTML, '');
  const disconnected = setup(false);
  await disconnected.ctx.loadData();
  assert.ok(disconnected.calls.every(call => !call.flags));
  assert.equal(disconnected.el('sleepSyncStatus').hidden, true);
}

async function dailyEdits() {
  const { ctx, el, fields, calls, focus, date, server } = setup();
  await ctx.onDateChange();
  assert.equal(el('nightUrination').value, '0');
  assert.equal(el('minutesAwake').value, '0');
  assert.equal(el('stopWaterTime').value, '14:45');
  el('sleepScore').value = '0';
  fields.water = '850';
  focus();
  await flush();
  assert.equal(el('sleepScore').value, '0', 'focus should keep the draft');
  assert.equal(el('water').value, '850', 'focus should still refresh untouched values');
  await Promise.all([ctx.submitEntry(), ctx.submitEntry()]);
  const posts = calls.filter(c => c.method === 'POST');
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0].body, { date, base: { sleepScore: '82' }, changes: { sleepScore: '0' } });
  assert.equal(fields.water, '850');
  assert.equal(fields.workout, 'NA');

  el('sleepScore').value = '75';
  el('nightUrination').value = '';
  fields.sleepScore = '89';
  await ctx.onDateChange(); // Must not refresh away the original base of a conflicting edit.
  await ctx.submitEntry();
  assert.equal(el('dayConflict').hidden, false);
  assert.equal(el('sleepScore').value, '75');
  assert.equal(fields.sleepScore, '89');
  assert.equal(fields.nightUrination, '0');
  ctx.reviewDayConflict(false);
  assert.equal(el('sleepScore').value, '89');
  assert.equal(el('nightUrination').value, '');
  await ctx.submitEntry();
  assert.equal(fields.nightUrination, '');
  el('minutesAwake').value = '25';
  fields.minutesAwake = '12';
  await ctx.submitEntry();
  ctx.reviewDayConflict(true);
  assert.equal(fields.minutesAwake, '12', 'review must not post automatically');
  await ctx.submitEntry();
  assert.equal(fields.minutesAwake, '25');
  server.reject = true;
  el('minutesAwake').value = '35';
  await ctx.submitEntry();
  assert.equal(fields.minutesAwake, '25');
  assert.equal(el('minutesAwake').value, '35');
  assert.ok(calls.every(c => c.action !== 'update'), 'authenticated writes never fall back to whole rows');
}

async function overlappingReads() {
  const { ctx, el, date, fields } = setup();
  const originalFetch = ctx.fetch;
  let resolveOld;
  ctx.fetch = () => new Promise(resolve => { resolveOld = resolve; });
  const old = ctx.onDateChange();
  el('entryDate').value = ctx.yesterdayDateStr();
  ctx.fetch = originalFetch;
  await ctx.onDateChange();
  resolveOld(response({ ok: true, fields: { ...fields, sleepScore: '60' }, date }));
  await old;
  assert.equal(el('sleepScore').value, '82');
  el('sleepScore').value = '90';
  el('entryDate').value = date;
  await ctx.onDateChange();
  assert.equal(el('entryDate').value, ctx.yesterdayDateStr());
  assert.equal(el('sleepScore').value, '90');
}

async function periodAndWaterGuard() {
  const { ctx, el, fields, calls } = setup();
  Object.assign(fields, { workout: 'Yes', sleepOnTime: 'No', sleepTracked: 'No', wakeOnTime: 'No', badMood: 'Yes' });
  await ctx.onDateChange();
  ctx.togglePeriod();
  await ctx.submitEntry();
  assert.deepEqual(calls.find(c => c.method === 'POST').body.changes,
    { workout: 'NA', stretch: 'NA', footbath: 'NA', massage: 'NA' });
  el('water').value = '125';
  ctx.fetch = async () => response({ ok: false, error: 'water_below_entries' }, 422);
  await ctx.submitEntry();
  assert.match(el('saveMsg').textContent, /logged drinks/);
  assert.equal(el('water').value, '125');
  assert.equal(fields.water, '600');
}

async function drinks() {
  const { ctx, el, calls, date, server, fields } = setup();
  ctx.writeWaterLog([{ id: 'browser', date, time: '08:00', amountMl: 300 }]);
  server.drinks.push({ id: 'phone', date, time: '11:00', amountMl: 200, source: 'iphone' });
  await ctx.syncWaterLogFromServer();
  await ctx.onDateChange();
  el('sleepScore').value = '93';
  await Promise.all([ctx.logWaterIntake(), ctx.logWaterIntake()]);
  await flush();
  assert.equal(fields.water, '850', 'unitemized amount must survive');
  assert.equal(el('sleepScore').value, '93');
  assert.equal(fields.sleepScore, '82', 'water must never submit the check-in form');
  assert.equal(el('water').value, '850');
  assert.equal(ctx.waterTotalForDate(date), 750);
  assert.equal(calls.filter(c => c.method === 'POST').length, 1);
  assert.ok(!calls.some(c => c.action === 'update'));
  el('waterHistoryAmount').value = '100';
  el('waterHistoryTime').value = '12:30';
  el('waterHistoryDate').value = date;
  await ctx.addWaterHistoryEntry({ preventDefault() {} });
  assert.equal(fields.water, '950');
  const drink = server.drinks.at(-1);
  assert.equal(drink.time, '12:30');
  assert.equal(drink.source, 'site');
  await ctx.deleteWaterEntry(drink.id);
  assert.equal(fields.water, '850', 'a delete adjusts the total only once');
  server.dropReply = true;
  await ctx.logWaterIntake();
  await ctx.logWaterIntake();
  assert.equal(fields.water, '1100', 'retry must reuse stable ID');
  const posts = calls.filter(c => c.method === 'POST');
  assert.equal(posts.at(-2).body.id, posts.at(-1).body.id);
  assert.equal(posts.at(-1).pathname, '/api/water-entries');
  server.dropReply = true;
  await ctx.logWaterIntake();
  await ctx.syncWaterLogFromServer();
  assert.match(el('waterLogStatus').textContent, /Confirmed/);
  await ctx.logWaterIntake();
  assert.equal(fields.water, '1600', 'a new drink after confirming a lost reply needs its own id');
  server.drinks = [];
  await ctx.syncWaterLogFromServer();
  assert.equal(ctx.readWaterLog().length, 1);
  assert.equal(ctx.readWaterLog()[0].id, 'browser');
}

function browserDrink(date, time, amountMl) {
  const created = new Date(date + 'T' + time + ':00');
  return { id: 'water-' + created.getTime() + '-b1a2f3', date, time, amountMl, createdAt: created.toISOString() };
}

function browserWaterSetup(connected = true) {
  const test = setup(connected);
  const { ctx, calls, server } = test;
  const token = date => date.replaceAll('-', '').padStart(64, 'f');
  server.review = new Set();
  server.retiredBrowserIds = [];
  server.browserSync = ({ entries, mode }) => {
    const days = [...new Set(entries.map(e => e.date))].map(date => {
      const records = entries.filter(e => e.date === date);
      const day = { date, count: records.length };
      if (server.review.has(date)) return { ...day, status: 'review', reason: 'amount_mismatch' };
      if (records.every(e => server.retiredBrowserIds.includes(e.id) || server.drinks.some(d => e.id === d.id))) {
        return { ...day, status: 'known' };
      }
      if (mode === 'preview') return { ...day, status: 'ready', token: token(date) };
      for (const record of records) {
        server.drinks.push({ ...record, source: 'site', revision: 'a'.repeat(64) });
      }
      return { ...day, status: 'imported' };
    });
    if (mode === 'import' && server.loseImportReply) throw new Error('Import response lost');
    return response({ ok: true, days });
  };
  const click = async () => { await ctx.syncBrowserWater(); await flush(); };
  const requests = () => {
    const writes = calls.filter(c => c.method !== 'GET' || c.action === 'update');
    for (const write of writes) {
      assert.equal(write.method, 'POST');
      assert.equal(write.pathname, '/api/water-entries/browser-sync', 'never post a legacy drink as new or change the saved day');
    }
    return writes.map(({ body }) => ({ ...body, entries: body.entries.slice().sort((a, b) => a.id.localeCompare(b.id)) }));
  };
  return { ...test, token, click, requests };
}

async function browserWaterImport() {
  const offline = browserWaterSetup(false);
  const local = browserDrink(offline.date, '10:20', 150);
  offline.ctx.writeWaterLog([local]);
  offline.ctx.renderWaterHistory();
  assert.equal(offline.el('syncBrowserWaterBtn').hidden, true);
  assert.match(offline.el('browserWaterStatus').textContent, /Connect Daily/);
  await offline.click();
  assert.equal(offline.calls.length, 0, 'private credentials required before preview');
  assert.equal(offline.ctx.readWaterLog()[0].id, local.id);

  const { ctx, el, date, fields, server, calls, token, click, requests } = browserWaterSetup();
  const first = browserDrink(date, '09:00', 250);
  const last = browserDrink(date, '14:45', 150);
  const review = browserDrink(ctx.yesterdayDateStr(), '09:35', 300);
  const retired = browserDrink(ctx.dateMinusDays(date, 2), '08:00', 125);
  const phone = { id: 'phone', date, time: '12:00', amountMl: 200, source: 'iphone', revision: 'c'.repeat(64) };
  server.drinks.push(phone);
  server.review.add(review.date);
  server.retiredBrowserIds.push(retired.id);
  ctx.writeWaterLog([{ ...first, privateNote: 'stay local' }, last, review, retired]);
  await ctx.connectUrineSync();
  await ctx.refreshSyncedHydrationLogs();
  await ctx.onDateChange();
  el('sleepScore').value = '93';
  ctx.renderWaterHistory(date);
  assert.deepEqual(requests(), [], 'connecting, rendering and polling do not upload browser history');
  assert.equal(ctx.readWaterLog().some(e => e.id === retired.id), false, 'a deleted import must not reappear from an old cache');
  assert.equal(el('browserWaterPanel').hidden, false);
  const find = drink => ctx.readWaterLog().find(e => e.id === drink.id);
  const checkDateEdit = (drink, locked) => {
    ctx.openHydrationEdit({ target: { closest: () => ({ dataset: { kind: 'water', entryId: drink.id } }) } });
    assert.equal(el('hydrationEditDate').disabled, locked);
    el('hydrationEditDialog').close();
  };
  const beforePreview = calls.length;
  await click();
  const preview = { mode: 'preview', entries: [review, first, last] };
  assert.deepEqual(requests(), [preview], 'first click previews only browser records and strips unrelated fields');
  assert.ok(calls.slice(beforePreview, calls.findIndex(c => c.body?.mode === 'preview'))
    .some(c => c.method === 'GET' && c.pathname === '/api/water-entries'), 'exclude remote and retired records before preview');
  assert.deepEqual(server.drinks, [phone]);
  assert.ok(!find(first).synced);
  checkDateEdit(first, true);
  assert.match(el('browserWaterStatus').textContent, /review/i);
  assert.ok(el('browserWaterReview').innerHTML.includes('data-review-day="' + review.date + '"'));

  const beforeImport = calls.length;
  await Promise.all([click(), click()]);
  assert.deepEqual(requests(), [preview, { mode: 'import', entries: [first, last], expected: { [date]: token(date) } }],
    'double clicking applies one import using only the reviewed ready day');
  const importCall = calls.findLastIndex(c => c.body?.mode === 'import');
  assert.ok(importCall >= beforeImport && calls.slice(importCall + 1).some(c => c.method === 'GET' && c.pathname === '/api/water-entries'),
    'read back the authoritative records after import');
  assert.equal(server.drinks.length, 3);
  assert.equal(ctx.readWaterLog().length, 4);
  assert.deepEqual({ ...find(phone) }, { ...phone, synced: true });
  for (const entry of [first, last]) {
    assert.equal(find(entry).synced, true);
    assert.equal(find(entry).revision, server.drinks.find(e => e.id === entry.id).revision);
    checkDateEdit(entry, false);
  }
  assert.ok(!find(review).synced);
  checkDateEdit(review, true);
  assert.equal(ctx.waterTotalForDate(date), 600);
  assert.equal(ctx.waterSavedTotalForDate(date), 600);
  assert.equal(fields.water, '600');
  assert.equal(el('waterLogTotal').textContent, 'Today saved: 600 mL');
  assert.deepEqual({ ...ctx.entryEdits() }, { sleepScore: '93' });

  await ctx.refreshSyncedHydrationLogs();
  await click();
  assert.deepEqual(requests().slice(2), [{ mode: 'preview', entries: [review] }], 'only the unresolved date is eligible on retry');
  assert.equal(ctx.readWaterLog().length, 4);
}

async function browserWaterBatches() {
  const { ctx, el, date, server, click, requests, token } = browserWaterSetup();
  const days = Array.from({ length: 8 }, (_, i) => ctx.dateMinusDays(date, i + 1));
  const drinks = days.flatMap(day => Array.from({ length: 20 }, (_, hour) =>
    browserDrink(day, String(hour).padStart(2, '0') + ':05', 100)));
  const invalid = { ...browserDrink(date, '08:00', 250), createdAt: 'unknown' };
  ctx.writeWaterLog([...drinks, invalid, browserDrink(date, '09:00', 350)]);
  await click();
  assert.ok(requests().length > 1);
  assert.equal(server.drinks.length, 0);
  assert.ok(el('browserWaterReview').innerHTML.includes(date));
  await click();
  for (const mode of ['preview', 'import']) {
    const sentDays = [];
    for (const body of requests().filter(r => r.mode === mode)) {
      assert.ok(Buffer.byteLength(JSON.stringify(body)) <= 16384);
      const dates = [...new Set(body.entries.map(e => e.date))];
      sentDays.push(...dates);
      if (mode === 'import') assert.deepEqual(body.expected, Object.fromEntries(dates.map(day => [day, token(day)])));
    }
    assert.deepEqual(sentDays.sort(), days.slice().sort(), 'keep each calendar day in exactly one batch');
  }
  assert.equal(server.drinks.length, drinks.length);
  assert.deepEqual(Array.from(ctx.readWaterLog().filter(e => !e.synced), e => e.date), [date, date],
    'one invalid record keeps the entire day local');
}

async function browserWaterRecovery() {
  for (const outcome of ['lost', 'known', 'review', 'offlineAfterImport']) {
    const { ctx, el, date, server, calls, click, requests } = browserWaterSetup();
    const entry = browserDrink(date, '14:45', 600);
    ctx.writeWaterLog([entry]);
    await ctx.loadData();
    await click();
    assert.deepEqual(requests(), [{ mode: 'preview', entries: [entry] }]);
    if (outcome === 'lost') server.loseImportReply = true;
    if (outcome === 'known') server.drinks.push({ ...entry, source: 'site', revision: 'b'.repeat(64) });
    if (outcome === 'review') server.review.add(date);
    const fetch = ctx.fetch;
    if (outcome === 'offlineAfterImport') {
      ctx.fetch = (url, options) => server.drinks.length && url.endsWith('/water-entries')
        ? response({ ok: false }, 503) : fetch(url, options);
    }
    await click();
    if (outcome === 'review') {
      assert.equal(requests().at(-1).mode, 'import');
      assert.equal(server.drinks.length, 0);
      assert.ok(!ctx.readWaterLog()[0].synced, 'a changed day refused at import stays local');
      assert.match(el('browserWaterStatus').textContent, /review/i);
      continue;
    }
    if (outcome === 'lost') {
      const index = calls.findLastIndex(c => c.body?.mode === 'import');
      assert.ok(index >= 0 && calls.slice(index + 1).some(c => c.method === 'GET' && c.pathname === '/api/water-entries'),
        'a lost reply triggers a history read, never a second import');
    }
    if (outcome === 'offlineAfterImport') {
      assert.equal(server.drinks.length, 1);
      assert.ok(!ctx.readWaterLog()[0].synced, 'never assume success without history readback');
      ctx.fetch = fetch;
      await ctx.refreshSyncedHydrationLogs();
    }
    assert.equal(ctx.readWaterLog()[0].revision, server.drinks[0].revision);
    assert.equal(ctx.readWaterLog()[0].synced, true);
    await ctx.refreshSyncedHydrationLogs();
    await click();
    assert.equal(ctx.readWaterLog().length, 1);
    assert.equal(server.drinks.length, 1);
    assert.equal(ctx.waterTotalForDate(date), 600);
    assert.ok(requests().length <= 2, 'confirmed entries cannot be submitted again');
  }
}

async function browserWaterOpenInTwoTabs() {
  for (const deleted of [false, true]) {
    const { ctx, date, server, requests } = browserWaterSetup();
    const local = browserDrink(date, '14:45', 600);
    ctx.writeWaterLog([local]);
    if (deleted) server.retiredBrowserIds.push(local.id);
    else server.drinks.push({ ...local, source: 'site', revision: 'c'.repeat(64) });
    await assert.rejects(ctx.changeWaterEntry(local, null), /history changed/);
    assert.deepEqual(requests(), [], 'an outdated tab cannot subtract a shared drink from the day');
    if (deleted) assert.equal(ctx.readWaterLog().length, 0);
    else assert.equal(ctx.readWaterLog()[0].synced, true);
  }
}

async function browserWaterPairChoice() {
  const { ctx, el, date, server, click, requests, token } = browserWaterSetup();
  const first = browserDrink(date, '09:00', 250);
  const second = { ...first, id: first.id + 'eb' };
  const last = browserDrink(date, '11:00', 250);
  const items = [first, second, last];
  ctx.writeWaterLog(items);
  server.browserSync = ({ mode }) => {
    const day = { date, count: 3, savedMl: 500, itemizedMl: 750, reason: 'repeated_pair', repeatTime: '09:00',
      repeatMl: 250, status: 'review', token: token(date), copyId: second.id, keepId: first.id };
    if (mode === 'combine') {
      for (const record of [first, last]) server.drinks.push({ ...record, source: 'site', revision: 'a'.repeat(64) });
      server.retiredBrowserIds.push(second.id);
      throw Error('Reply lost');
    }
    return response({ ok: true, days: [day] });
  };
  await click();
  assert.match(el('syncBrowserWaterBtn').textContent, /Count each pair once and sync 2 drinks/);
  assert.match(el('browserWaterReview').innerHTML, /Two 250 mL drinks at 09:00/);
  assert.equal(server.drinks.length, 0);
  await click();
  assert.deepEqual(requests().map(r => r.mode), ['preview', 'combine']);
  assert.equal(ctx.waterTotalForDate(date), 500);
  assert.match(el('browserWaterStatus').textContent, /2 drinks synced.*recovery.*1/);
  ctx.writeWaterLog(items);
  await ctx.syncWaterLogFromServer();
  assert.equal(ctx.waterTotalForDate(date), 500);
  assert.equal(ctx.readWaterLog().length, 2);
}

async function lastWaterDeletion() {
  for (const connected of [true, false]) {
    const { ctx, el, date, fields, server, calls } = setup(connected);
    const earlier = { id: 'earlier', date, time: '10:10', amountMl: 200 };
    const later = { id: 'later', date, time: '14:45', amountMl: 400 };
    if (connected) {
      server.drinks.push(earlier, later);
      await ctx.syncWaterLogFromServer();
    } else {
      ctx.writeWaterLog([earlier, later]);
    }
    await Promise.all([ctx.loadData(), ctx.onDateChange()]);
    el('sleepScore').value = '91';
    await ctx.deleteWaterEntry(later.id);
    await flush();
    assert.equal(el('water').value, '200');
    assert.equal(el('stopWaterTime').value, '10:10');
    assert.equal(el('sleepScore').value, '91');
    assert.equal(ctx.waterSavedTotalForDate(date), 200);
    if (!connected) fields.stopWaterTime = '5:30 PM'; // Stale legacy value without an event.
    await ctx.deleteWaterEntry(earlier.id);
    await flush();
    assert.equal(fields.water, '');
    assert.equal(fields.stopWaterTime, '');
    assert.equal(fields.sleepScore, '82');
    assert.equal(el('water').value, '');
    assert.equal(el('stopWaterTime').value, '');
    assert.deepEqual({ ...ctx.entryEdits() }, { sleepScore: '91' });
    assert.equal(ctx.waterSavedTotalForDate(date), null);
    assert.equal(ctx.readWaterLog().length, 0);
    assert.equal(ctx.localStorage.getItem('kpiWaterIntakeLog.v1'), '[]');
    assert.match(el('waterLogTotal').textContent, /0 mL$/);
    assert.match(el('waterHistorySummary').textContent, /0 drinks · 0 mL/);
    assert.equal(calls.filter(c => c.method === 'DELETE').length, connected ? 2 : 0);
    const updates = calls.filter(c => c.action === 'update');
    assert.equal(updates.length, connected ? 0 : 2);
    if (!connected) {
      assert.equal(updates[0].params.water, '200');
      assert.ok(!('previousWater' in updates[0].params), 'partial deletion remains a normal update');
      const clear = updates[1].params;
      assert.equal(clear.water, '0');
      assert.equal(clear.stopWaterTime, '');
      assert.equal(clear.previousWater, '200');
      assert.equal(clear.previousStopWaterTime, '17:30');
      assert.equal(calls[calls.indexOf(updates[1]) + 1].action, 'getForDate', 'verify both blank fields after update');
      assert.ok(calls.every(call => !call.pathname.startsWith('/api/')));
    }
    await ctx.submitEntry();
    assert.equal(fields.sleepScore, '91');
    assert.equal(fields.water, '');
    assert.equal(fields.stopWaterTime, '');
  }
}

async function browserOnlyWaterClear() {
  for (const [water, stopWaterTime] of [['', ''], ['250', ''], ['', '12:00']]) {
    const { ctx, fields, date, calls, el } = setup(false);
    Object.assign(fields, { water, stopWaterTime });
    ctx.writeWaterLog([{ id: 'local', date, time: '12:00', amountMl: 250 }]);
    await ctx.deleteWaterEntry('local');
    assert.equal(ctx.readWaterLog().length, 0);
    assert.equal(el('waterHistoryStatus').className, 'ok');
    assert.equal(fields.water, '');
    assert.equal(fields.stopWaterTime, '');
    const updates = calls.filter(call => call.action === 'update');
    assert.equal(updates.length, water || stopWaterTime ? 1 : 0);
    if (updates.length) {
      assert.equal(updates[0].params.previousWater, water);
      assert.equal(updates[0].params.previousStopWaterTime, stopWaterTime);
    }
  }
  for (const failure of ['rejectClear', 'keepWater', 'keepStop']) {
    const { ctx, date, server, el } = setup(false);
    server[failure] = true;
    ctx.writeWaterLog([{ id: 'local', date, time: '14:45', amountMl: 600 }]);
    await ctx.deleteWaterEntry('local');
    assert.equal(el('waterHistoryStatus').className, 'err', failure);
    assert.equal(ctx.readWaterLog()[0].id, 'local', failure);
  }
  for (const changes of [{ water: '' }, { water: '', stopWaterTime: '', sleepScore: '94' }]) {
    const { ctx, date, fields, calls } = setup(false);
    await ctx.saveDay(date, fields, changes);
    const update = calls.find(call => call.action === 'update');
    assert.ok(!('previousWater' in update.params), 'no guarded clear for unrelated edits or a retained stop time');
  }
  const { ctx, fields, date, el } = setup();
  ctx.writeWaterLog([{ id: 'local', date, time: '14:45', amountMl: 600 }]);
  const original = ctx.fetch;
  ctx.fetch = (url, options) => options?.method === 'POST'
    ? response({ ok: true, date, fields }) : original(url, options);
  await ctx.deleteWaterEntry('local');
  assert.equal(el('waterHistoryStatus').className, 'err');
  assert.equal(ctx.readWaterLog()[0].id, 'local', 'retain local entry on an unconfirmed clear');
}

async function waterDeletionRefresh() {
  const { ctx, el, date, fields, server } = setup();
  const drink = { id: 'one', date, time: '14:45', amountMl: 600, source: 'iphone' };
  server.drinks.push(drink);
  await Promise.all([ctx.syncWaterLogFromServer(), ctx.loadData(), ctx.onDateChange()]);
  el('minutesAwake').value = '15';
  const oldCache = ctx.localStorage.getItem('kpiWaterIntakeLog.v1');
  const original = ctx.fetch;
  ctx.fetch = async (url, options) => {
    if (options?.method === 'DELETE') return original(url, options);
    throw new Error('Readback interrupted');
  };
  await ctx.deleteWaterEntry(drink.id);
  assert.equal(ctx.waterSavedTotalForDate(date), null, 'clear the cached total on a confirmed delete');
  assert.equal(el('water').value, '');
  assert.equal(el('stopWaterTime').value, '');
  assert.deepEqual({ ...ctx.entryEdits() }, { minutesAwake: '15' });

  // A stale event cache can remain on a second device after deletion.
  const reload = setup();
  Object.assign(reload.fields, fields);
  reload.ctx.localStorage.setItem('kpiWaterIntakeLog.v1', oldCache);
  await reload.ctx.onDateChange();
  assert.equal(reload.el('water').value, '');
  assert.equal(reload.el('stopWaterTime').value, '');
  await reload.ctx.syncWaterLogFromServer();
  assert.equal(reload.ctx.readWaterLog().length, 0);

  // A phone delete must refresh the already-open browser editor on sync.
  ctx.fetch = original;
  Object.assign(fields, { water: '600', stopWaterTime: '14:45' });
  server.drinks.push(drink);
  await Promise.all([ctx.syncWaterLogFromServer(), ctx.loadData(), ctx.onDateChange()]);
  assert.equal(el('water').value, '600');
  server.drinks.length = 0;
  Object.assign(fields, { water: '', stopWaterTime: '' });
  await ctx.syncWaterLogFromServer();
  assert.equal(el('water').value, '');
  assert.equal(el('stopWaterTime').value, '');
  assert.equal(ctx.waterSavedTotalForDate(date), null);
  assert.deepEqual({ ...ctx.entryEdits() }, { minutesAwake: '15' });
}

async function visits() {
  const { ctx, calls, date, server } = setup();
  ctx.writeUrineLog([{ id: 'browser', date, time: '04:30', volumeMl: 200, source: 'site' }]);
  server.visits.push({ id: 'phone', date, time: '07:00', volumeMl: 225, source: 'iphone' });
  await ctx.syncUrineLogFromServer();
  assert.equal(ctx.readUrineLog().length, 2);
  assert.equal(ctx.urineTotalForTrackingDate(ctx.yesterdayDateStr()), 200);
  assert.equal(ctx.urineTotalForTrackingDate(date), 225);
  server.visits = [];
  await ctx.syncUrineLogFromServer();
  assert.equal(ctx.readUrineLog().length, 1);
  assert.ok(!calls.some(c => c.method === 'POST'), 'no automatic history upload or deletion resurrection');
  const entry = ctx.readUrineLog()[0];
  await Promise.all([ctx.saveUrineEntryRemote(entry), ctx.saveUrineEntryRemote(entry)]);
  assert.equal(calls.filter(c => c.method === 'POST').length, 1);
}

async function hydrationChanges() {
  const { ctx, el, date, fields, server, visibility, renderDetails, calls } = setup();
  const visitDay = ctx.currentTrackingDateStr();
  el('waterHistoryDialog').open = true;
  ctx.renderFluidComparisonChart = () => renderDetails();
  server.drinks.push({ id: 'drink', date, time: '14:45', amountMl: 600, revision: 'a'.repeat(64) });
  server.visits.push({ id: 'visit', date: visitDay, time: '07:00', volumeMl: 250, revision: 'a'.repeat(64) });
  await ctx.onDateChange();
  await ctx.refreshSyncedHydrationLogs();
  el('sleepScore').value = '90';
  for (const [index, refresh] of [ctx.refreshSyncedHydrationLogs, ctx.connectUrineSync, visibility].entries()) {
    const amount = 400 - index * 100;
    const time = '1' + index + ':30';
    const revision = 'bcd'[index].repeat(64);
    Object.assign(server.drinks[0], { amountMl: amount, time, revision });
    Object.assign(fields, { water: String(amount), stopWaterTime: time });
    Object.assign(server.visits[0], { time, volumeMl: amount + 5, color: 'Yellow', urgency: 'Mild', revision });
    await refresh();
    await flush();
    assert.equal(el('water').value, String(amount));
    assert.equal(el('stopWaterTime').value, time);
    assert.equal(ctx.waterSavedTotalForDate(date), amount);
    assert.equal(el('waterLogTotal').textContent, 'Today saved: ' + amount + ' mL');
    assert.ok(el('waterHistorySummary').textContent.includes('1 drink · ' + amount + ' mL'));
    assert.equal(el('urineLogTotal').textContent, 'Urine saved: ' + (amount + 5) + ' mL');
    assert.ok(el('urineLogList').innerHTML.includes(time + ' · ' + (amount + 5) + ' mL'));
    assert.ok(el('hydrationDetailTable').innerHTML.includes('Yellow · Mild urgency'));
    assert.deepEqual({ ...ctx.entryEdits() }, { sleepScore: '90' });
  }
  server.visits = [];
  await ctx.refreshSyncedHydrationLogs();
  assert.match(el('urineHistoryTitle').textContent, /0 visits · 0 mL/);
  assert.match(el('urineLogTotal').title, /^0 visits/);
  assert.ok(!el('hydrationDetailTable').innerHTML.includes('Yellow'));
  assert.ok(calls.every(call => call.method === 'GET'));
}

async function eventGuards(kind) {
  const { ctx, el, date, fields, server, calls } = setup();
  const water = kind === 'water';
  const events = water ? server.drinks : server.visits;
  const amountKey = water ? 'amountMl' : 'volumeMl';
  const read = water ? ctx.readWaterLog : ctx.readUrineLog;
  const remove = water ? ctx.deleteWaterEntry : ctx.deleteUrineEntry;
  const first = 'a'.repeat(64), changed = 'b'.repeat(64), latest = 'c'.repeat(64);
  const mutations = () => calls.filter(call => ['PUT', 'DELETE'].includes(call.method));
  const dialog = el('hydrationEditDialog');
  const open = () => el('hydrationDetailTable').click({
    target: { closest: () => ({ dataset: { kind, entryId: 'one' } }) }
  });
  const save = () => el('hydrationEditForm').submit({ preventDefault() {} });
  const update = (revision, amount) => {
    Object.assign(events[0], { revision, [amountKey]: amount });
    if (water) fields.water = String(amount);
  };
  events.push({ id: 'one', date, time: '14:45', [amountKey]: 600, revision: first });
  await ctx.refreshSyncedHydrationLogs();

  // A changed event discovered while the editor is open keeps the draft but disables stale saves.
  open();
  el('hydrationEditVolume').value = '330';
  update(changed, 250);
  await ctx.refreshSyncedHydrationLogs();
  assert.equal(el('hydrationEditSave').disabled, true);
  assert.match(el('hydrationEditStatus').textContent, /another device/);
  assert.equal(el('hydrationEditVolume').value, '330');
  await save();
  assert.equal(mutations().length, 0);
  dialog.close();

  // If the phone races a save before the next poll, the server rejects the old revision.
  open();
  el('hydrationEditVolume').value = '325';
  update(latest, 225);
  await save();
  assert.equal(mutations().length, 1);
  assert.equal(mutations()[0].ifMatch, '"' + changed + '"');
  assert.equal(dialog.open, true);
  assert.match(el('hydrationEditStatus').textContent, /another device/);
  assert.equal(el('hydrationEditSave').disabled, true);
  assert.equal(el('hydrationEditVolume').value, '325');
  assert.equal(read()[0][amountKey], 225);
  assert.equal(events[0][amountKey], 225);
  dialog.close();

  // Reopening fetches the current value. Successful PUT must cache the returned revision.
  open();
  assert.equal(Number(el('hydrationEditVolume').value), 225);
  el('hydrationEditVolume').value = '320';
  el('hydrationEditTime').value = '15:30';
  await save();
  assert.equal(dialog.open, false, el('hydrationEditStatus').textContent);
  const put = mutations().at(-1);
  assert.equal(put.ifMatch, '"' + latest + '"');
  assert.deepEqual(put.body, water ? { time: '15:30', amountMl: 320 }
    : { time: '15:30', volumeMl: 320, color: '', urgency: '' });
  const edited = read()[0].revision;
  assert.equal(edited, events[0].revision);
  assert.notEqual(edited, latest);

  // Failed DELETE refreshes the entry and never silently retries.
  update(first, 345);
  await remove('one');
  assert.equal(mutations().length, 3);
  assert.equal(mutations().at(-1).ifMatch, '"' + edited + '"');
  assert.equal(mutations().at(-1).body, undefined);
  assert.equal(read()[0][amountKey], 345);
  assert.match(el(water ? 'waterHistoryStatus' : 'urineLogStatus').textContent, /another device/);
  await remove('one');
  assert.equal(mutations().at(-1).ifMatch, '"' + first + '"');
  assert.equal(read().length, 0);
  assert.equal(events.length, 0);

  // Old clients cached no revision. They remain editable before the first modern sync.
  events.push({ id: 'one', date, time: '08:30', [amountKey]: 225 });
  if (water) Object.assign(fields, { water: '225', stopWaterTime: '08:30' });
  await ctx.refreshSyncedHydrationLogs();
  open();
  el('hydrationEditVolume').value = '235';
  await save();
  assert.equal(mutations().at(-1).ifMatch, undefined);
  assert.equal(events[0][amountKey], 235);
  assert.equal(read()[0][amountKey], 235);
  open();
  events.length = 0;
  await ctx.refreshSyncedHydrationLogs();
  assert.equal(el('hydrationEditSave').disabled, true);
  assert.match(el('hydrationEditStatus').textContent, /deleted/);
}

async function movedHydrationDates(openDestination) {
  const { ctx, el, date: to, server, calls, visibility, renderDashboard, renderDetails, renderComparison } = setup();
  ctx.render = renderDashboard;
  ctx.renderHydrationDetails = renderDetails;
  ctx.renderFluidComparisonChart = renderComparison;
  const from = ctx.yesterdayDateStr();
  const before = ctx.dateMinusDays(from, 1);
  const selected = openDestination ? to : from;
  const setDays = (original, destination) => {
    server.days = { [from]: ctx.dayFields(original), [to]: ctx.dayFields(destination) };
    server.rows = Object.entries(server.days).map(([date, fields]) => ({ date, ...fields }));
  };
  const ids = data => Array.from(data, event => event.id);
  const chart = () => el('fluidComparisonChart').chart;
  const checkEditor = (sourceWater, sourceStop, destWater, destStop) => {
    assert.equal(el('entryDate').value, selected);
    assert.equal(el('water').value, openDestination ? destWater : sourceWater);
    assert.equal(el('stopWaterTime').value, openDestination ? destStop : sourceStop);
    assert.deepEqual({ ...ctx.entryEdits() }, { sleepScore: '93' });
  };
  el('entryDate').value = selected;
  el('waterHistoryDialog').open = true;
  el('waterHistoryDate').value = selected;
  ctx.renderUrineLog(from);
  ctx.writeWaterLog([{ id: 'browser', date: from, time: '12:00', amountMl: 100 }]);
  const drink = { id: 'drink', date: from, time: '15:30', amountMl: 200, revision: 'a'.repeat(64) };
  const visit = { id: 'visit', date: from, time: '06:00', volumeMl: 170, revision: 'a'.repeat(64) };
  server.drinks.push(drink);
  server.visits.push(visit);
  setDays({ water: '650', stopWaterTime: '15:30' }, {});
  await ctx.onDateChange();
  await ctx.refreshSyncedHydrationLogs();
  ctx.setHydrationDateRange(7);
  assert.equal(el('hydrationEndDate').value, from);
  el('sleepScore').value = '93';
  const kind = openDestination ? 'urine' : 'water';
  el('hydrationDetailTable').click({ target: { closest: () => ({
    dataset: { kind, entryId: kind === 'water' ? drink.id : visit.id }
  }) } });

  // Date-only changes keep both IDs. The old day retains its untimed 350 mL
  // and browser-only drink. Exercise both source and destination day editors.
  for (const event of [drink, visit]) Object.assign(event, { date: to, revision: 'b'.repeat(64) });
  setDays({ water: '450', stopWaterTime: '12:00' }, { water: '200', stopWaterTime: '15:30' });
  await ctx.refreshSyncedHydrationLogs();
  checkEditor('450', '12:00', '200', '15:30');
  assert.equal(el('hydrationEditSave').disabled, true);
  assert.ok(el('hydrationEditStatus').textContent.includes('moved to ' + to));
  assert.deepEqual(ids(ctx.waterEntriesForDate(from)), ['browser']);
  assert.deepEqual(ids(ctx.waterEntriesForDate(to)), ['drink']);
  assert.deepEqual(ids(ctx.urineEntriesForTrackingDate(from)), []);
  assert.deepEqual(ids(ctx.urineEntriesForTrackingDate(to)), ['visit']);
  assert.equal(el('hydrationEndDate').value, to);
  assert.equal(el('hydrationStartDate').value, ctx.dateMinusDays(to, 6));
  assert.equal(el('waterLogTotal').textContent, 'Today saved: 200 mL');
  assert.ok(el('waterHistorySummary').textContent.includes(openDestination ? '1 drink · 200 mL' : '1 drink · 450 mL'));
  assert.ok(el('waterHistoryDays').innerHTML.includes(openDestination ? '450 mL' : '200 mL'));
  assert.match(el('urineHistoryTitle').textContent, /0 visits/);
  assert.ok(el('urineHistoryDays').innerHTML.includes(to));
  assert.deepEqual(Array.from(chart().datasets[0].data), [450, 200]);
  assert.deepEqual(Array.from(chart().datasets[1].data), [null, 170]);

  // 05:59 belongs to the prior tracking day, while Daily and Water History
  // continue using the calendar date. No duplicate or residual event.
  for (const event of [drink, visit]) Object.assign(event, { time: '05:59', revision: 'c'.repeat(64) });
  setDays({ water: '450', stopWaterTime: '12:00' }, { water: '200', stopWaterTime: '05:59' });
  await ctx.connectUrineSync();
  checkEditor('450', '12:00', '200', '05:59');
  assert.equal(ctx.waterSavedTotalForDate(to), 200);
  assert.equal(ctx.urineTotalForTrackingDate(from), 170);
  assert.equal(ctx.urineTotalForTrackingDate(to), 0);
  assert.equal(ctx.hydrationDailyData().find(day => day.date === from).waterTotal, 650);
  assert.equal(chart().datasets[0].data[0], 650);
  assert.equal(chart().datasets[1].data[0], 170);
  assert.match(el('urineLogList').innerHTML, /05:59 next day/);
  assert.equal((el('hydrationDetailTable').innerHTML.match(/05:59 next day/g) || []).length, 2);

  // Move back, clearing the only entries on the destination calendar day.
  // The manually selected history range must not jump to the new date.
  el('hydrationStartDate').value = to;
  el('hydrationEndDate').value = to;
  for (const event of [drink, visit]) Object.assign(event, { date: from, revision: 'd'.repeat(64) });
  setDays({ water: '650', stopWaterTime: '12:00' }, {});
  visibility();
  await flush();
  checkEditor('650', '12:00', '', '');
  assert.equal(ctx.waterSavedTotalForDate(to), null);
  assert.equal(el('waterLogTotal').textContent, 'Today saved: 0 mL');
  assert.equal(el('hydrationStartDate').value, to);
  assert.equal(el('hydrationEndDate').value, to);
  assert.deepEqual(ids(ctx.urineEntriesForTrackingDate(before)), ['visit']);
  assert.ok(el('urineHistoryDays').innerHTML.includes(before));
  assert.ok(el('urineHistoryDays').innerHTML.includes('05:59 next day'));
  assert.deepEqual(Array.from(chart().datasets[0].data), [200, 450]);
  assert.deepEqual(Array.from(chart().datasets[1].data), [170, null]);
  ctx.setHydrationDateRange(0);
  assert.equal(el('hydrationStartDate').value, before);
  assert.equal(el('hydrationEndDate').value, from);
  assert.equal(ctx.readWaterLog().length, 2);
  assert.equal(ctx.readUrineLog().length, 1);
  assert.ok(calls.every(call => call.method === 'GET'));
}

async function historyDateEditor(kind) {
  const water = kind === 'water';
  const { ctx, el, date, server, calls } = setup();
  const trackingDate = ctx.yesterdayDateStr();
  const list = el(water ? 'waterHistoryList' : 'urineLogList');
  const records = water ? server.drinks : server.visits;
  const read = water ? ctx.readWaterLog : ctx.readUrineLog;
  const write = water ? ctx.writeWaterLog : ctx.writeUrineLog;
  const entry = { id: 'history', date, time: '05:59', [water ? 'amountMl' : 'volumeMl']: 250 };
  const open = async () => {
    if (water) ctx.renderWaterHistory(date);
    else ctx.renderUrineLog(trackingDate);
    assert.match(list.innerHTML, new RegExp('<button(?=[^>]*data-kind="' + kind + '")(?=[^>]*data-entry-id="history")[^>]*>Edit</button>'),
      'the event history includes an Edit button for the correct entry type');
    const button = { dataset: { kind, entryId: entry.id } };
    await list.click({ target: { closest: selector => selector.includes('data-entry-id') ? button : null } });
    assert.equal(el('hydrationEditDialog').open, true);
    assert.equal(el('hydrationEditDate').value, date, 'date comes from the event, not the history heading');
  };
  for (const state of ['local', 'localWithRevision', 'unversioned', 'confirmed']) {
    if (state === 'local') write([entry]);
    else if (state === 'localWithRevision') write([{ ...entry, revision: 'b'.repeat(64) }]);
    else {
      records[0] = state === 'confirmed' ? { ...entry, revision: 'a'.repeat(64) } : entry;
      await ctx.refreshSyncedHydrationLogs();
    }
    await open();
    const input = el('hydrationEditDate');
    if (state === 'confirmed') {
      assert.ok(!input.disabled && !input.readOnly);
    } else {
      assert.ok(input.disabled || input.readOnly, 'only verified entries can change dates');
      assert.ok(el('hydrationEditHint').textContent.trim(), 'explain why the date is unavailable');
      input.value = trackingDate;
      await el('hydrationEditForm').submit({ preventDefault() {} });
      assert.equal(read()[0].date, date);
      assert.ok(calls.every(c => c.method === 'GET' && c.action !== 'update'), 'do not move unsynced or stale cache entries');
    }
    el('hydrationEditDialog').close();
  }
}

async function websiteDateEdit(kind, editDestination = false) {
  const { ctx, el, date: to, server, calls, renderDashboard, renderDetails, renderComparison } = setup();
  const water = kind === 'water';
  const from = ctx.yesterdayDateStr(), before = ctx.dateMinusDays(from, 1);
  const selected = editDestination ? to : from;
  const revision = 'a'.repeat(64);
  const records = water ? server.drinks : server.visits;
  const read = water ? ctx.readWaterLog : ctx.readUrineLog;
  const writes = () => calls.filter(c => c.method !== 'GET' || c.action === 'update');
  const open = () => el('hydrationDetailTable').click({
    target: { closest: () => ({ dataset: { kind, entryId: 'move' } }) }
  });
  const save = async () => {
    await el('hydrationEditForm').submit({ preventDefault() {} });
    await flush();
  };
  ctx.render = renderDashboard;
  ctx.renderFluidComparisonChart = renderComparison;
  ctx.renderHydrationDetails = renderDetails;
  el('entryDate').value = selected;
  el('waterHistoryDialog').open = true;
  el('waterHistoryDate').value = selected;
  server.days = {
    [from]: ctx.dayFields({ water: editDestination ? 200 : 350, stopWaterTime: '14:45' }),
    [to]: ctx.dayFields({ water: 150, stopWaterTime: '08:15' })
  };
  server.rows = Object.entries(server.days).map(([date, fields]) => ({ date, ...fields }));
  records.push({ id: 'move', date: from, revision, ...(water
    ? { time: '14:45', amountMl: 200 }
    : { time: '05:59', volumeMl: 200, color: 'Yellow', urgency: 'Mild' }) });
  if (water && !editDestination) server.drinks.push({ id: 'earlier', date: from, time: '10:10', amountMl: 100 });
  server.drinks.push({ id: 'other', date: to, time: '08:15', amountMl: 150 });
  await ctx.onDateChange();
  await ctx.refreshSyncedHydrationLogs();
  el('sleepScore').value = '93';
  if (!water) assert.equal(ctx.urineTotalForTrackingDate(before), 200);
  open();
  const dateInput = el('hydrationEditDate');
  assert.equal(dateInput.value, from, 'prefill the actual event date, including visits before 6 AM');
  assert.equal(dateInput.disabled, false);
  for (const invalid of ['', '2025-02-29', '0000-01-01']) {
    dateInput.value = invalid;
    await save();
    assert.equal(writes().length, 0, 'reject invalid dates before submitting');
    assert.equal(el('hydrationEditDialog').open, true);
    assert.equal(read().find(e => e.id === 'move').date, from);
  }

  dateInput.value = to;
  // One water edit changes just the date. The other also changes time and volume.
  if (water && !editDestination) {
    el('hydrationEditTime').value = '15:30';
    el('hydrationEditVolume').value = '250';
  }
  const editable = water
    ? (editDestination ? { time: '14:45', amountMl: 200 } : { time: '15:30', amountMl: 250 })
    : { time: '05:59', volumeMl: 200, color: 'Yellow', urgency: 'Mild' };
  el('hydrationEditForm').input();
  for (const day of [from, to]) assert.ok(el('hydrationEditHint').textContent.includes(day));
  await save();
  assert.equal(el('hydrationEditDialog').open, false, el('hydrationEditStatus').textContent);
  assert.ok(el('hydrationMoveNotice').textContent.includes(to));
  assert.equal(writes().length, 1, 'one conditional event update, no separate day writes');
  const [put] = writes();
  assert.equal(put.method, 'PUT');
  assert.equal(put.pathname, '/api/' + kind + '-entries/move');
  assert.equal(put.ifMatch, '"' + revision + '"');
  assert.deepEqual(put.body, { date: to, ...editable });
  const moved = read().filter(e => e.id === 'move');
  assert.equal(moved.length, 1);
  assert.equal(moved[0].date, to);
  assert.equal(moved[0].revision, records[0].revision);
  assert.notEqual(moved[0].revision, revision);
  assert.equal(moved[0].synced, true);
  assert.deepEqual({ ...ctx.entryEdits() }, { sleepScore: '93' });
  if (water) {
    const total = 150 + editable.amountMl;
    assert.equal(ctx.waterSavedTotalForDate(from), editDestination ? null : 150);
    assert.equal(ctx.waterSavedTotalForDate(to), total);
    const rows = vm.runInContext('lastLoadedRows', ctx);
    assert.equal(rows.find(row => row.date === from).stopWaterTime, editDestination ? '' : '10:10');
    assert.equal(rows.find(row => row.date === to).stopWaterTime, editable.time);
    assert.equal(el('water').value, editDestination ? String(total) : '150');
    assert.equal(el('stopWaterTime').value, editDestination ? editable.time : '10:10');
    assert.equal(el('waterLogTotal').textContent, 'Today saved: ' + total + ' mL');
    const inDestination = el('waterHistoryDate').value === to;
    assert.ok(el('waterHistorySummary').textContent.includes(inDestination ? '2 drinks · ' + total + ' mL' : '1 drink · 150 mL'));
    assert.deepEqual(Array.from(ctx.waterEntriesForDate(to), e => e.id), ['move', 'other']);
    assert.ok(!ctx.waterEntriesForDate(from).some(e => e.id === 'move'));
  } else {
    assert.ok(el('hydrationMoveNotice').textContent.includes(from), 'show the 6 AM tracking date as well');
    assert.equal(ctx.urineTotalForTrackingDate(before), 0);
    assert.equal(ctx.urineTotalForTrackingDate(from), 200, '05:59 on the new date belongs to the prior day');
    assert.equal(ctx.urineTotalForTrackingDate(to), 0);
    assert.match(el('hydrationDetailTable').innerHTML, /05:59 next day/);
  }

  // A later same-day edit uses the fresh revision, without an extra date field.
  open();
  assert.equal(dateInput.value, to);
  el('hydrationEditTime').value = '06:00';
  await save();
  assert.equal(writes().length, 2);
  assert.equal(writes()[1].ifMatch, '"' + moved[0].revision + '"');
  assert.deepEqual(writes()[1].body, { ...editable, time: '06:00' });
  if (!water) {
    assert.equal(ctx.urineTotalForTrackingDate(from), 0);
    assert.equal(ctx.urineTotalForTrackingDate(to), 200, '06:00 starts a new tracking day');
  }
}

async function websiteDateEditFailure(kind) {
  const { ctx, el, server, date: to, calls } = setup();
  const from = ctx.yesterdayDateStr();
  const water = kind === 'water';
  const events = water ? server.drinks : server.visits;
  const read = water ? ctx.readWaterLog : ctx.readUrineLog;
  const open = () => el('hydrationDetailTable').click({
    target: { closest: () => ({ dataset: { kind, entryId: 'one' } }) }
  });
  const save = () => el('hydrationEditForm').submit({ preventDefault() {} });
  events.push({ id: 'one', revision: 'a'.repeat(64), date: from, time: '09:30', [water ? 'amountMl' : 'volumeMl']: 250 });
  server.days = { [from]: ctx.dayFields({ water: 250, stopWaterTime: '09:30' }), [to]: ctx.dayFields({}) };
  server.rows = Object.entries(server.days).map(([date, fields]) => ({ date, ...fields }));
  await ctx.refreshSyncedHydrationLogs();
  open();
  el('hydrationEditDate').value = to;
  server.rejectMove = true;
  await save();
  assert.equal(el('hydrationEditDialog').open, true);
  assert.ok(el('hydrationEditStatus').textContent.trim(), 'explain the rejected move');
  if (water) assert.match(el('hydrationEditStatus').textContent, /amount|unit/i);
  assert.equal(read()[0].date, from);
  assert.equal(el('hydrationEditDate').value, to, 'retain the draft after a rejected move');
  server.rejectMove = false;
  server.dropMoveReply = true;
  const beforeRetry = calls.length;
  await save();
  assert.ok(calls.slice(beforeRetry).some(c => c.method === 'GET' && c.pathname === '/api/' + kind + '-entries'),
    'check the shared event after a lost move reply');
  assert.equal(el('hydrationEditDialog').open, false, el('hydrationEditStatus').textContent);
  assert.equal(read().length, 1);
  assert.equal(read()[0].date, to);
  assert.equal(read()[0].revision, events[0].revision);
  if (water) {
    assert.equal(ctx.waterSavedTotalForDate(from), null);
    assert.equal(ctx.waterSavedTotalForDate(to), 250);
  }
  await ctx.refreshSyncedHydrationLogs();
  assert.deepEqual(Array.from(read(), e => e.date), [to], 'sync keeps exactly one moved entry');

  // A phone move in the meantime invalidates a date draft even when the time and amount match.
  open();
  el('hydrationEditDate').value = ctx.dateMinusDays(from, 1);
  Object.assign(events[0], { date: from, revision: 'd'.repeat(64) });
  if (water) {
    [server.days[from], server.days[to]] = [server.days[to], server.days[from]];
    server.rows = Object.entries(server.days).map(([date, fields]) => ({ date, ...fields }));
  }
  await save();
  assert.equal(el('hydrationEditSave').disabled, true);
  assert.equal(read()[0].date, from);
  assert.equal(read()[0].revision, events[0].revision);
  if (water) {
    assert.equal(ctx.waterSavedTotalForDate(from), 250);
    assert.equal(ctx.waterSavedTotalForDate(to), null);
  }
  assert.equal(calls.filter(c => c.method === 'PUT').length, 3, 'do not replay a rejected, lost or stale move');
}

async function waterMoveRefreshFailure() {
  const { ctx, el, date: to, server, calls } = setup();
  const from = ctx.yesterdayDateStr();
  server.drinks.push({ id: 'one', revision: 'a'.repeat(64), date: from, time: '09:30', amountMl: 250 });
  server.days = { [from]: ctx.dayFields({ water: 250, stopWaterTime: '09:30' }), [to]: ctx.dayFields({}) };
  server.rows = Object.entries(server.days).map(([date, fields]) => ({ date, ...fields }));
  await ctx.refreshSyncedHydrationLogs();
  el('hydrationDetailTable').click({ target: { closest: () => ({ dataset: { kind: 'water', entryId: 'one' } }) } });
  el('hydrationEditDate').value = to;
  const fetch = ctx.fetch;
  ctx.fetch = async (url, options) => {
    if (url.includes('action=getData') || url.includes('/api/kpi-day?date=')) throw new Error('Offline');
    return fetch(url, options);
  };
  await el('hydrationEditForm').submit({ preventDefault() {} });
  assert.equal(el('hydrationEditDialog').open, false);
  assert.match(el('hydrationMoveNotice').textContent, /moved.*Sync Daily/);
  assert.deepEqual(Array.from(ctx.readWaterLog(), e => e.date), [to]);
  ctx.fetch = fetch;
  await ctx.loadData();
  assert.equal(ctx.waterSavedTotalForDate(from), null);
  assert.equal(ctx.waterSavedTotalForDate(to), 250);
  assert.equal(calls.filter(c => c.method === 'PUT').length, 1);
}

async function disconnected() {
  const { ctx, el, fields, calls } = setup(false);
  await ctx.onDateChange();
  fields.water = '950';
  el('sleepScore').value = '94';
  await ctx.submitEntry();
  assert.equal(fields.water, '950');
  assert.equal(fields.sleepScore, '94');
  assert.equal(fields.nightUrination, '0');
  await ctx.logWaterIntake();
  assert.equal(fields.water, '1200');
  assert.ok(!calls.some(c => c.pathname.startsWith('/api/')));
}

(async () => {
  await connectDaily();
  await sleepTracking();
  await dailyEdits();
  await overlappingReads();
  await periodAndWaterGuard();
  await drinks();
  for (const id of ['browserWaterPanel', 'browserWaterStatus', 'syncBrowserWaterBtn']) assert.ok(html.includes('id="' + id + '"'));
  await browserWaterImport();
  await browserWaterBatches();
  await browserWaterRecovery();
  await browserWaterOpenInTwoTabs();
  await browserWaterPairChoice();
  await lastWaterDeletion();
  await browserOnlyWaterClear();
  await waterDeletionRefresh();
  await visits();
  await hydrationChanges();
  await eventGuards('water');
  await eventGuards('urine');
  await movedHydrationDates(false);
  await movedHydrationDates(true);
  assert.match(html, /<input(?=[^>]*id="hydrationEditDate")(?=[^>]*type="date")(?=[^>]*required)[^>]*>/);
  await historyDateEditor('water');
  await historyDateEditor('urine');
  await websiteDateEdit('water');
  await websiteDateEdit('water', true);
  await websiteDateEdit('urine');
  await websiteDateEditFailure('water');
  await websiteDateEditFailure('urine');
  await waterMoveRefreshFailure();
  await disconnected();
  console.log('KPI browser sync tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
