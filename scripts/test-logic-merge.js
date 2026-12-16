// Run from the site root with node --test scripts/test-logic-merge.js.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({
  window: { logicLessons: [], logicChecks: [] }, AbortController, clearTimeout, setTimeout
});
function load(filename) {
  vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
}
for (const name of ['lessons-01', 'lessons-10', 'lessons-19', 'core']) {
  load(path.resolve('assets', 'logic-' + name + '.js'));
}
load(path.resolve(__dirname, '../assets/logic-merge.js'));
load(path.resolve(__dirname, '../assets/logic-sync.js'));
const { logicCore: core, logicMerge: sync } = context.window;
const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const day = '2026-12-31';
const now = new Date(day + 'T10:00:00').getTime();
const copy = obj => JSON.parse(JSON.stringify(obj));
const run = (digit = '1', when = day, at = now) => ({
  ...core.makeRun('练习', core.normal.slice(0, 3), when), id: digit.repeat(32), at
});
const op = (device, seq, kind, data, at = now + seq) => ({ device, seq, kind, at, ...data });
const answer = (device, seq, source, choice, at = now + seq, slot = 'daily') => {
  const saved = sync.snapshot(source);
  saved.at = at;
  saved.items[saved.index].selected = choice;
  return op(device, seq, 'answer', { run: saved, day: source.day, slot }, at);
};

test('Legacy migration is note-free. Projection restores local notes only for matching questions and runs.', () => {
  const local = core.empty();
  const first = local.runs.daily = run();
  local.runs.practice = run('2');
  local.stars = [3, 7];
  core.record(local, first.items[0], 2, new Date(now));
  local.progress['1.0'].note = 'private answer';
  first.items[1].note = 'private draft';
  first.items[2].note = 'private last';
  first.index = 1;
  first.privateField = 'private metadata';
  const original = copy(local);
  const seed = sync.seed(local, now);
  assert.deepEqual(copy(local), original);
  assert.deepEqual(copy(seed.clock), {});
  assert.doesNotMatch(JSON.stringify(seed), /note|private/);
  assert.deepEqual(copy(seed.marks[3]), { value: true, at: 0 });
  assert.deepEqual(copy(seed.progress['1.0']), {
    total: 1, correct: 0, wrong: true, selected: 2, level: 0, last: day,
    due: '2027-01-01', at: new Date(day + 'T00:00:00').getTime()
  });
  assert.deepEqual(Object.keys(seed.runs.daily).sort(), ['at', 'day', 'id', 'index', 'items', 'title']);
  assert.deepEqual(Object.keys(seed.runs.daily.items[0]).sort(), ['key', 'order', 'selected']);
  assert.equal(seed.runs.daily.items[0].selected, 2);
  assert.equal(seed.runs.daily.items[1].selected, null);

  const imported = sync.apply(sync.empty(), [op(A, 1, 'seed', { data: seed })]);
  local.runs.daily.items.reverse();
  const restored = sync.project(imported, local);
  assert.deepEqual([...restored.stars], [3, 7]);
  assert.equal(restored.runs.daily.index, 1);
  assert.equal(restored.runs.daily.id, first.id);
  assert.equal(restored.runs.daily.at, now);
  assert.equal(restored.runs.daily.items[1].note, 'private draft');
  assert.equal(restored.runs.daily.items[2].note, 'private last');
  assert.equal(restored.progress['1.0'].note, 'private answer');
  assert.doesNotMatch(JSON.stringify(sync.project(imported, core.empty())), /private/);
  const replacement = sync.apply(imported, [op(B, 1, 'run', { slot: 'daily', run: run('3', '2027-01-01', now + 86400000) })]);
  assert.equal(sync.project(replacement, local).runs.daily.items[1].note, '');
  assert.doesNotMatch(JSON.stringify(sync.seed(restored, now)), /private|note/);
  restored.runs.daily.items[0].order.pop();
  restored.progress['1.0'].total++;
  restored.days[day]++;
  assert.equal(imported.runs.daily.items[0].order.length, 3);
  assert.equal(imported.progress['1.0'].total, 1);
  assert.equal(imported.days[day], 1);
});

test('Independent imports add counts once, keeping the latest status and explicit unstars', () => {
  const old = core.empty();
  old.stars.push(8);
  old.runs.daily = run();
  core.record(old, old.runs.daily.items[0], 1, new Date(now));
  const first = sync.seed(old, now);
  const recent = core.empty();
  recent.runs.daily = run('2', day, now + 2);
  core.record(recent, recent.runs.daily.items[0], 0, new Date(now));
  recent.progress['1.0'].at = now + 2;
  const second = sync.seed(recent, now + 2);
  const a = op(A, 1, 'seed', { data: first }, now + 8);
  const b = op(B, 1, 'seed', { data: second });
  const unstar = op(B, 2, 'star', { id: 8, value: false });
  const doc = sync.apply(sync.empty(), [b, unstar, a, b, a]);
  assert.deepEqual(copy(doc), copy(sync.apply(sync.empty(), [a, b, unstar])));
  assert.equal(doc.progress['1.0'].wrong, false);
  assert.equal(doc.progress['1.0'].correct, 1);
  assert.equal(doc.progress['1.0'].total, 2);
  assert.equal(doc.days[day], 2);
  assert.equal(doc.runs.daily.id, recent.runs.daily.id);
  assert.deepEqual(copy(doc.marks[8]), { value: false, at: now + 2 });
  assert.deepEqual([...sync.project(doc, old).stars], []);
  const stale = op(A, 2, 'star', { id: 8, value: true }, now);
  const updated = sync.apply(doc, [stale, a]);
  assert.equal(updated.marks[8].value, false);
  assert.equal(updated.clock[A], 2);
  assert.equal(doc.clock[A], 1);
  assert.equal(sync.apply(updated, [op(A, 3, 'star', { id: 8, value: true })]).marks[8].value, true);
});

test('Two devices answering the same resumed item score once and cannot undo navigation', () => {
  const draft = run();
  const start = op(A, 1, 'run', { slot: 'daily', run: sync.snapshot(draft) });
  const hit = answer(A, 2, draft, 0);
  const conflict = answer(B, 1, draft, 2, now + 10);
  const next = op(A, 3, 'run', { slot: 'daily', run: { ...hit.run, index: 1, at: now + 3 } });
  const ops = [start, hit, next, conflict, op(B, 2, 'run', { slot: 'daily', run: sync.snapshot(draft) })];
  const original = copy(ops);
  const doc = sync.apply(sync.empty(), ops);
  assert.deepEqual(copy(ops), original);
  assert.deepEqual(copy(doc.clock), { [A]: 3, [B]: 2 });
  assert.equal(doc.days[day], 1);
  assert.equal(doc.progress['1.0'].correct, 1);
  assert.equal(doc.runs.daily.items[0].selected, 0);
  assert.equal(doc.runs.daily.index, 1);
  assert.deepEqual(copy(sync.apply(doc, ops)), copy(doc));
  const resumed = sync.project(doc, core.empty()).runs.daily;
  const miss = answer(B, 3, resumed, 1);
  const scored = sync.apply(doc, [miss]);
  assert.equal(scored.runs.daily.items[1].selected, 1);
  assert.equal(doc.runs.daily.items[1].selected, null);
  assert.equal(scored.days[day], 2);
  assert.deepEqual(Array.from(core.wrong(sync.project(scored)), q => q.key), ['1.1']);
});

test('A delayed offline answer counts without replacing the current run or undoing a newer retry', () => {
  const current = run('2', '2027-01-01', now + 86400000);
  const recent = answer(B, 1, current, 0, current.at);
  const offline = answer(A, 1, run(), 1, now);
  const doc = sync.apply(sync.empty(), [recent, offline, offline]);
  assert.deepEqual(copy(doc.days), { '2026-12-31': 1, '2027-01-01': 1 });
  assert.deepEqual(copy(doc.progress['1.0']), {
    total: 2, correct: 1, selected: 0, level: 1, wrong: false,
    last: '2027-01-01', at: current.at, due: '2027-01-03'
  });
  assert.equal(doc.runs.daily.id, current.id);
  assert.equal(doc.clock[A], 1);
  const practice = answer(A, 2, run('3', current.day), 0, current.at + 1, 'practice');
  const next = sync.apply(doc, [practice]);
  assert.equal(next.progress['1.0'].level, 2);
  assert.equal(next.progress['1.0'].due, '2027-01-06');
  assert.equal(next.runs.daily.id, current.id);
  assert.equal(next.runs.practice.id, practice.run.id);
  assert.equal(core.streak(sync.project(next), new Date(current.at)), 2);
});

test('A new daily set cannot displace existing progress, and offline duplicate answers stay deduplicated after replacement', () => {
  const before = run();
  const one = sync.apply(sync.empty(), [answer(A, 1, before, 0)]);
  const incoming = run('2', day, now + 1000);
  const two = sync.apply(one, [op(B, 1, 'run', {slot:'daily',run:sync.snapshot(incoming)})]);
  assert.equal(two.runs.daily.id, before.id);
  const tomorrow = run('3', '2027-01-01', now + 86400000);
  const three = sync.apply(two, [
    op(A, 2, 'run', {slot:'daily',run:sync.snapshot(tomorrow)}), answer(B, 2, before, 1)
  ]);
  assert.equal(three.runs.daily.id, tomorrow.id);
  assert.equal(three.progress['1.0'].total, 1);
  assert.equal(three.progress['1.0'].wrong, false);
});

test('Learned marks migrate separately from bookmarks, attempts, mistakes and notes', () => {
  const local = core.empty();
  delete local.learned; // A local journal and server document from before this feature.
  local.stars = [28];
  local.runs.daily = run();
  core.record(local, local.runs.daily.items[0], 2, new Date(now));
  local.progress['1.0'].note = 'private answer';
  const legacy = sync.seed(local, now);
  delete legacy.learned;
  const initial = sync.project(legacy, local);
  assert.deepEqual([...initial.learned], []);
  const marked = sync.apply(legacy, [op(A, 1, 'learned', { id: 1, value: true })]);
  const updated = sync.project(marked, local);
  assert.deepEqual([...updated.learned], [1]);
  assert.deepEqual([...updated.stars], [28]);
  assert.deepEqual(copy(updated.runs), copy(initial.runs));
  assert.deepEqual(copy(updated.progress), copy(initial.progress));
  assert.deepEqual(copy(updated.days), copy(initial.days));
  assert.equal(core.wrong(updated).length, 1);
  assert.equal(updated.progress['1.0'].note, 'private answer');
  assert.doesNotMatch(JSON.stringify(marked), /private|note/);
  assert.deepEqual(copy(sync.seed(updated, now).learned), { 1: { value: true, at: 0 } });
  assert.deepEqual(copy(sync.apply(marked, [op(B, 1, 'seed', { data: legacy })]).learned), copy(marked.learned));
});

test('A newer undo prevents a delayed offline mark or migration from restoring learned status', () => {
  const check = op(A, 1, 'learned', { id: 28, value: true });
  const undo = op(B, 1, 'learned', { id: 28, value: false }, now + 5);
  const other = op(A, 2, 'learned', { id: 8, value: true });
  const first = sync.apply(sync.empty(), [check, undo, other]);
  const late = sync.apply(sync.empty(), [undo, check, other, check]);
  assert.deepEqual(copy(first), copy(late));
  assert.deepEqual([...sync.project(late).learned], [8]);
  assert.deepEqual(copy(late.learned[28]), {value:false, at:now+5});
  const seed = sync.seed({...core.empty(), learned:[28]}, now + 10);
  const migrated = sync.apply(late, [op(A, 3, 'seed', {data:seed})]);
  assert.deepEqual([...sync.project(migrated).learned], [8]);
  const redone = sync.apply(migrated, [op(B, 2, 'learned', {id:28,value:true}, now + 8)]);
  assert.deepEqual([...sync.project(redone).learned], [8, 28]);
});

test('Learned-only journals pair, survive older tabs, and replay an offline undo on restart', async () => {
  const { logicSync } = context.window;
  let remote = {revision:null, data:null}, version = 0;
  const fetcher = async (_url, options) => {
    if (options.body) {
      const payload = JSON.parse(options.body);
      assert.equal(payload.baseRevision, remote.revision);
      remote = {revision:String(++version).padStart(32,'0'),data:payload.data};
    }
    return {status:200,json:async () => copy(remote)};
  };
  const device = () => {
    const saved = new Map();
    const open = () => logicSync.create({
      storage: {getItem: k=>saved.get(k), setItem: (k,v)=>saved.set(k,v), removeItem:k=>saved.delete(k)},
      fetcher, crypto:require('node:crypto').webcrypto, onStatus(){}, onChange(){}
    });
    return {saved,open};
  };
  const a = device(), b = device();
  const unpaired = a.open();
  unpaired.state.learned.push(7);
  unpaired.save({kind:'learned',id:7,value:true});
  const olderTab = JSON.parse(a.saved.get(logicSync.storeKey));
  delete olderTab.learned;
  a.saved.set(logicSync.storeKey, JSON.stringify(olderTab));
  const first = a.open();
  assert.deepEqual([...first.state.learned], [7]);
  assert.ok(await first.connect('logic1_' + 'a'.repeat(43)));
  assert.equal(remote.data.learned[7].at, olderTab.sync.at);
  assert.deepEqual(remote.data.days, {});
  assert.deepEqual(remote.data.progress, {});
  const second = b.open();
  assert.ok(await second.connect(first.pairingCode()));
  assert.deepEqual([...second.state.learned], [7]);
  second.disconnect();
  second.state.learned = [];
  second.save({kind:'learned',id:7,value:false});
  const restarted = b.open();
  assert.deepEqual([...restarted.state.learned], []);
  assert.ok(await restarted.connect(first.pairingCode()));
  assert.equal(remote.data.learned[7].value, false);
  assert.ok(await first.flush());
  assert.deepEqual([...first.state.learned], []);
  assert.equal(version, 2);
});
