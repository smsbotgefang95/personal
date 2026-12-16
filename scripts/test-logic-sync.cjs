// node scripts/test-logic-sync.cjs — isolated, loopback-only integration test.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { webcrypto } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { test } = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const secret = 'dummy-secret';
const note = 'LOCAL_ONLY_84';

function device(base, migrate = false, clockOffset = 0) {
  class DeviceClock extends Date {
    static now() { return super.now() + clockOffset; }
  }
  const context = vm.createContext({
    window: { logicLessons: [] }, Date: DeviceClock, TextEncoder, atob, btoa, setTimeout, clearTimeout, AbortController, console
  });
  for (const part of ['lessons-01', 'lessons-10', 'lessons-19', 'checks', 'skill-0', 'skill-1', 'skill-2', 'core', 'merge', 'sync', 'rules', 'guide']) {
    const filename = path.join(root, 'assets', 'logic-' + part + '.js');
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  }
  const { logicCore: C, logicSync } = context.window;
  const saved = new Map();
  const storage = {
    getItem: k => saved.get(k) ?? null,
    setItem: (k, v) => saved.set(k, String(v)),
    removeItem: k => saved.delete(k)
  };
  if (migrate) {
    const state = C.empty();
    state.runs.practice = C.makeRun('推理判断', [C.bank.get('c0')]);
    const item = state.runs.practice.items[0];
    C.record(state, item, C.bank.get('c0').answer);
    item.note = state.progress.c0.note = note;
    storage.setItem('personal.logic.v1', JSON.stringify(state));
  }
  const network = { loseReply: false, offline: false, leaked: false, checkVersions: new Set(), skillVersions: new Set() };
  async function fetcher(url, opts = {}) {
    if (network.offline) throw new TypeError('offline');
    const headers = new Headers(opts.headers);
    network.checkVersions.add(opts.method + ' ' + headers.get('X-Logic-Checks'));
    network.skillVersions.add(opts.method + ' ' + headers.get('X-Logic-Skills'));
    const request = JSON.stringify([url, opts.body, [...headers]]);
    network.leaked ||= request.includes(note) || request.includes(secret);
    const response = await fetch(base + url, { ...opts, redirect: 'error' });
    if (network.loseReply && opts.method === 'POST' && response.ok) {
      await response.text(); // The write committed. Simulate losing only its acknowledgement.
      network.offline = true;
      network.loseReply = false;
      throw new TypeError('lost response');
    }
    return response;
  }
  const open = () => logicSync.create({ storage, fetcher, crypto: webcrypto, onChange() {}, onStatus() {} });
  const guide = context.window.logicGuide({ lessons: C.lessons });
  return { C, catalog:context.window.logicRules, guide, network, saved, open };
}

async function startApi(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logic-sync-test-'));
  const file = path.join(tmp, 'progress.json');
  const api = spawn('/usr/bin/python3', ['-B', '-u', '-c', `
from server import vocabulary_api as api
with api.ThreadingHTTPServer(("127.0.0.1", 0), api.Handler) as server:
    print(server.server_port)
    server.serve_forever()
`], {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'],
    env: { HOME: tmp, PYTHONPATH: path.join(root, 'server'), VOCAB_GIT_SYNC: '0',
      LOGIC_PROGRESS_DATA_PATH: file, TIME_ENTRIES_ADMIN_KEY: secret, VOCAB_ADMIN_KEY: secret }
  });
  const closed = once(api, 'close');
  const clients = [];
  t.after(async () => {
    try { for (const client of clients) client.disconnect(); }
    finally {
      api.kill();
      await closed;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
  const lines = createInterface({ input: api.stdout });
  const { value: port } = await lines[Symbol.asyncIterator]().next();
  assert.match(port, /^\d+$/, 'API did not report its loopback port');
  const base = 'http://127.0.0.1:' + port;
  return {base, file, clients};
}

test('two devices migrate, resume, retry and recover a lost reply without sharing notes', async t => {
  const {base, file, clients} = await startApi(t);
  const first = device(base, true), second = device(base);
  const a = first.open(), b = second.open();
  clients.push(a, b);
  const { C } = first;
  assert.ok(await a.connect(secret));
  assert.ok(await a.flush());
  assert.equal(a.state.progress.c0.note, note);
  assert.equal(a.state.runs.practice.items[0].note, note);

  a.state.runs.daily = C.makeRun('今日五题', C.normal.slice(0, 5));
  a.save({ kind: 'run', slot: 'daily' });
  const item = a.state.runs.daily.items[0];
  item.note = note;
  a.save();
  assert.ok(C.record(a.state, item, 1));
  a.state.progress[item.key].note = note;
  a.save({ kind: 'answer', slot: 'daily' });
  a.state.runs.daily.index++;
  a.save({ kind: 'run', slot: 'daily' });
  first.network.loseReply = true;
  assert.equal(await a.flush(), false);
  assert.ok(first.network.offline, 'missing simulated lost acknowledgement');
  a.state.stars.push(1);
  a.save({ kind: 'star', id: 1, value: true });
  a.state.learned.push(28);
  a.save({ kind: 'learned', id: 28, value: true });

  const pairingCode = a.pairingCode();
  assert.match(pairingCode, /^logic1_[A-Za-z0-9_-]{43}$/);
  assert.equal(await b.connect('wrong-key'), false);
  assert.equal(b.connected, false);
  assert.ok(await b.connect(pairingCode));
  assert.ok(await b.flush());
  assert.equal(b.state.progress.c0.correct, 1);
  assert.equal(b.state.runs.daily.index, 1);
  assert.equal(b.state.runs.daily.items[0].selected, 1);
  assert.deepEqual([...b.state.runs.daily.items[0].order], [...item.order]);
  assert.equal(C.wrong(b.state).length, 1);
  assert.deepEqual([...b.state.learned], []);
  assert.ok(!JSON.stringify(b.state).includes(note));

  const retry = second.open(); // Reload using B's storage without re-entering the key.
  clients.push(retry);
  assert.ok(await retry.flush());
  retry.state.runs.practice = second.C.makeRun('错题复习', second.C.wrong(retry.state));
  retry.save({ kind: 'run', slot: 'practice' });
  assert.ok(second.C.record(retry.state, retry.state.runs.practice.items[0], 0));
  retry.save({ kind: 'answer', slot: 'practice' });
  assert.ok(await retry.flush());
  first.network.offline = false;
  assert.ok(await a.flush());
  assert.ok(await retry.flush());
  for (const client of [a, retry]) {
    assert.equal(C.wrong(client.state).length, 0);
    assert.equal(C.stats(client.state).total, 3, 'answer or seed counted twice');
    assert.equal(C.stats(client.state).correct, 2);
    assert.ok(client.state.stars.includes(1));
    assert.deepEqual([...client.state.learned], [28]);
  }
  retry.state.learned = [];
  retry.save({kind:'learned', id:28, value:false});
  assert.ok(await retry.flush());
  assert.ok(await a.flush());
  assert.deepEqual([...a.state.learned], []);
  assert.ok(a.state.stars.includes(1));
  assert.equal(C.stats(a.state).total, 3);
  assert.equal(a.state.runs.daily.index, 1);
  assert.equal(a.state.progress[item.key].note, note);
  assert.equal(a.state.runs.daily.items[0].note, note);
  for (const d of [first, second]) {
    assert.equal(d.network.leaked, false);
    assert.ok(![...d.saved.values()].join('').includes(secret));
  }
  const written = fs.readFileSync(file, 'utf8');
  assert.ok(!written.includes(note) && !written.includes(secret) && !written.includes(pairingCode.slice(7)));
  assert.equal(JSON.parse(written).data.progress[item.key].total, 2);
});

test('adaptive daily questions retain order, answers and position across devices after another practice session', async t => {
  const {base, clients} = await startApi(t);
  const first = device(base), second = device(base);
  const a = first.open(), b = second.open();
  clients.push(a, b);
  const {C, guide:{catalog}} = first;
  const today = new Date(), day = C.dateKey(today);
  const sections = new Map(first.catalog.rules.map(r => [r.key, r.section]));
  function checkMix(pool) {
    assert.equal(pool.length, 5);
    assert.equal(new Set(pool.map(q => q.rule)).size, 5);
    assert.deepEqual(new Set(pool.map(q => sections.get(q.rule))), new Set([0, 1, 2]));
  }
  checkMix(C.daily(a.state, day, catalog));

  // A binary check missed yesterday is the only history on the first device.
  const missed = C.bank.get('c16');
  const yesterday = C.dateKey(today, -1);
  const prior = a.state.runs.practice = C.makeRun('推理判断', [missed], yesterday);
  assert.ok(C.record(a.state, prior.items[0], 1 - missed.answer, new Date(yesterday + 'T12:00:00')));
  a.save({kind:'answer', slot:'practice'});
  assert.ok(await a.connect(secret));
  const pool = C.daily(a.state, day, catalog);
  checkMix(pool);
  assert.ok(pool.includes(missed));
  const daily = a.state.runs.daily = C.makeRun('今日五题', pool, day);
  a.save({kind:'run', slot:'daily'});
  assert.ok(C.record(a.state, daily.items[0], pool[0].answer, today));
  a.save({kind:'answer', slot:'daily'});
  daily.index++;
  a.save({kind:'run', slot:'daily'});
  const expected = structuredClone(daily);
  assert.ok(await a.flush());
  assert.ok(await b.connect(a.pairingCode()));
  assert.deepEqual(structuredClone(b.state.runs.daily), expected);
  assert.deepEqual([...b.state.runs.daily.items.find(i => i.key === missed.key).order], [0, 1]);

  // Another practice answer changes the ranking. A stale same-day start
  // arriving with it must not displace the in-progress set.
  const other = second.C.normal.find(q => !pool.some(item => item.key === q.key));
  const practice = b.state.runs.practice = second.C.makeRun('随机练习', [other], day);
  b.save({kind:'run', slot:'practice'});
  assert.ok(second.C.record(b.state, practice.items[0], 1, today));
  b.save({kind:'answer', slot:'practice'});
  b.state.runs.daily = second.C.makeRun('今日五题', second.C.daily(b.state, day, second.guide.catalog), day);
  b.save({kind:'run', slot:'daily'});
  assert.ok(await b.flush());
  assert.ok(await a.flush());
  for (const client of [a, b]) {
    assert.deepEqual(structuredClone(client.state.runs.daily), expected);
    assert.equal(client.state.progress[other.key].wrong, true);
    assert.equal(C.stats(client.state).total, 3);
  }
});

test('custom mixed practice resumes across devices and supports a full-bank session', async t => {
  const {base, clients} = await startApi(t);
  // A starts the next session after B's rapid burst of timestamped answers.
  const first = device(base, false, 30_000), second = device(base);
  const a = first.open(), b = second.open();
  clients.push(a,b);
  const {C, guide:{catalog}} = first;
  const sets = C.drillSets(catalog);
  const slot = 'practice';
  assert.ok(await a.connect(secret));

  // Mix one rule from each category, including a binary-only rule.
  const rules = new Set(['contradiction','conditional','value']);
  const pool = C.mixedPool(a.state,rules,7,sets);
  assert.equal(pool.length,7);
  assert.equal(new Set(pool.map(q=>q.key)).size,7);
  assert.deepEqual(new Set(pool.map(q=>q.rule)),rules);
  const run = a.state.runs[slot] = C.makeRun('随机练习',pool);
  a.save({kind:'run',slot});
  assert.ok(C.record(a.state,run.items[0],1-pool[0].answer));
  a.save({kind:'answer',slot});
  run.index++;
  a.save({kind:'run',slot});
  const expected = structuredClone(run);
  assert.ok(await a.flush());
  assert.ok(await b.connect(a.pairingCode()));
  const resumed = b.state.runs[slot];
  assert.deepEqual(structuredClone(resumed),expected);

  for (; resumed.index<resumed.items.length; resumed.index++) {
    const item = resumed.items[resumed.index];
    assert.ok(second.C.record(b.state,item,second.C.bank.get(item.key).answer));
    b.save({kind:'answer',slot});
  }
  b.save({kind:'run',slot});
  assert.ok(await b.flush());
  assert.ok(await a.flush());
  assert.deepEqual(structuredClone(a.state.runs[slot]),structuredClone(resumed));
  assert.equal(C.stats(a.state).total,7);
  assert.equal(C.stats(a.state).correct,6);
  assert.deepEqual(Array.from(C.wrong(a.state),q=>q.key),[pool[0].key]);

  const all = C.mixedPool(a.state,first.catalog.rules.map(r=>r.key),C.questions.length,sets);
  assert.equal(all.length,C.questions.length);
  assert.deepEqual(new Set(all.map(q=>q.key)),new Set(C.bank.keys()));
  const full = a.state.runs[slot] = C.makeRun('随机练习',all);
  a.save({kind:'run',slot});
  assert.ok(await a.flush());
  assert.ok(await b.flush());
  assert.deepEqual(structuredClone(b.state.runs[slot]),structuredClone(full));
  assert.equal(second.C.stats(b.state).total,7);
});

test('custom 推理判断 resumes across devices and syncs new judgments and mistakes both ways', async t => {
  const {base, clients} = await startApi(t);
  const first = device(base), second = device(base);
  const a = first.open(), b = second.open();
  clients.push(a,b);
  const {C, guide:{catalog}} = first;
  const sets = C.drillSets(catalog, C.questions.filter(q => q.type === 3));
  const rules = new Set(['identity','alternatives','value']);
  const slot = 'practice';
  assert.ok(await a.connect(secret));
  const pool = C.mixedPool(a.state,rules,11,sets);
  assert.equal(pool.length,11);
  assert.equal(new Set(pool.map(q => q.key)).size,11);
  assert.deepEqual(new Set(pool.map(q => q.rule)),rules);
  const run = a.state.runs[slot] = C.makeRun('推理判断',pool);
  a.save({kind:'run',slot});
  for (const item of run.items) assert.deepEqual([...item.order],[0,1]);

  // Value judgments are all new. Miss one in the first round, then resume on B.
  const missed = pool.find(q => q.rule === 'value');
  assert.ok(Number(missed.key.slice(1)) >= 42);
  for (; run.index < rules.size; run.index++) {
    const q = pool[run.index];
    assert.ok(C.record(a.state,run.items[run.index],q === missed ? 1-q.answer : q.answer));
    a.save({kind:'answer',slot});
  }
  a.save({kind:'run',slot});
  const expected = structuredClone(run);
  assert.ok(await a.flush());
  assert.ok(await b.connect(a.pairingCode()));
  const resumed = b.state.runs[slot];
  assert.deepEqual(structuredClone(resumed),expected);
  assert.deepEqual(Array.from(second.C.wrong(b.state),q => q.key),[missed.key]);

  const secondMiss = pool.slice(resumed.index).find(q => q.rule === 'value');
  assert.ok(secondMiss);
  for (; resumed.index < resumed.items.length; resumed.index++) {
    const item = resumed.items[resumed.index];
    const q = second.C.bank.get(item.key);
    assert.ok(second.C.record(b.state,item,q.key === secondMiss.key ? 1-q.answer : q.answer));
    b.save({kind:'answer',slot});
  }
  b.save({kind:'run',slot});
  const completed = structuredClone(resumed);
  assert.ok(await b.flush());
  assert.ok(await a.flush());
  for (const client of [a,b]) {
    assert.deepEqual(structuredClone(client.state.runs[slot]),completed);
    assert.equal(C.stats(client.state).total,11);
    assert.equal(C.stats(client.state).correct,9);
    assert.deepEqual(new Set(C.wrong(client.state).map(q => q.key)),new Set([missed.key,secondMiss.key]));
  }
  for (const d of [first,second]) assert.deepEqual(d.network.checkVersions,new Set(['GET 2','POST 2']));
});

test('all three custom scenario modes resume with the same choice order and sync corrections both ways', async t => {
  const {base, clients} = await startApi(t);
  const first = device(base), second = device(base);
  const a = first.open(), b = second.open();
  clients.push(a,b);
  const {C, guide:{catalog}} = first;
  assert.ok(await a.connect(secret));
  assert.ok(await b.connect(a.pairingCode()));
  const slot='practice', keys=['excluded','scope','cause'];
  for(const [type,title] of ['找漏洞','学追问','改说法'].entries()) {
    const sets=C.drillSets(catalog,C.normal.filter(q=>q.type===type));
    const pool=C.mixedPool(a.state,keys,7,sets);
    const run=a.state.runs.practice=C.makeRun(title,pool);
    a.save({kind:'run',slot});
    const missed=pool.find(q=>q.rule==='excluded');
    assert.ok(missed.key.startsWith('s'+type+'.'));
    for(;run.index<3;run.index++) {
      assert.ok(C.record(a.state,run.items[run.index],pool[run.index]===missed?2:0));
      a.save({kind:'answer',slot});
    }
    a.save({kind:'run',slot});
    assert.ok(await a.flush());
    assert.ok(await b.flush());
    const resumed=b.state.runs.practice;
    assert.deepEqual(structuredClone(resumed),structuredClone(run));
    assert.equal(second.C.wrong(b.state)[0].key,missed.key);
    for(;resumed.index<7;resumed.index++) {
      const item=resumed.items[resumed.index];
      assert.equal(second.C.bank.get(item.key).type,type);
      assert.ok(second.C.record(b.state,item,0));
      b.save({kind:'answer',slot});
    }
    b.save({kind:'run',slot});
    const review='mistakes-excluded';
    const fix=b.state.runs[review]=second.C.makeRun('排中律错题',second.C.wrong(b.state));
    b.save({kind:'run',slot:review});
    assert.ok(second.C.record(b.state,fix.items[0],0));
    b.save({kind:'answer',slot:review});
    assert.ok(await b.flush());
    assert.ok(await a.flush());
    assert.equal(a.state.runs.practice.index,7);
    assert.equal(a.state.progress[missed.key].total,2);
    assert.equal(C.wrong(a.state).length,0);
    assert.equal(C.stats(a.state).total,8*(type+1));
  }
  for(const d of [first,second]) assert.deepEqual(d.network.skillVersions,new Set(['GET 1','POST 1']));
});

test('17 rule and three category sessions sync independently, including new mistakes and offline retries', async t => {
  const {base, file, clients} = await startApi(t);
  // A correction made after seeing an error is newer even when the first
  // device's clock is ahead of the reviewing device.
  const first = device(base, true, 30_000), second = device(base);
  const a = first.open(), b = second.open();
  clients.push(a,b);
  const {C, catalog:{rules, sections}} = first;
  const drills = [
    ...rules.map(r=>['drill-'+r.key, r.name[0], C.questions.filter(q=>q.rule===r.key)]),
    ...sections.map(([title],i)=>{
      const keys = new Set(rules.filter(r=>r.section===i).map(r=>r.key));
      return ['drill-'+i, title, C.questions.filter(q=>keys.has(q.rule))];
    })
  ];
  assert.equal(drills.length,20);
  assert.ok(await a.connect(secret));
  a.state.runs.daily=C.makeRun('今日五题', C.normal.slice(0,5));
  a.save({kind:'run',slot:'daily'});
  for (const [slot,title,pool] of drills) {
    assert.ok(pool.length,slot);
    a.state.runs[slot]=C.makeRun(title,pool);
    a.save({kind:'run',slot});
  }
  assert.ok(await a.flush());
  assert.equal(Object.keys(a.state.runs).length,22);
  assert.ok(await b.connect(a.pairingCode()));
  for (const [slot,title,pool] of drills) {
    const run=b.state.runs[slot];
    assert.equal(run.title,title);
    assert.deepEqual(Array.from(run.items,i=>i.key), Array.from(pool,q=>q.key));
  }

  const slot='drill-contradiction';
  const question=C.bank.get('c16');
  const run=a.state.runs[slot];
  assert.equal(run.items[0].key,question.key);
  run.items[0].note=note;
  assert.ok(C.record(a.state,run.items[0],1-question.answer));
  a.save({kind:'answer',slot});
  run.index++;
  a.save({kind:'run',slot});
  first.network.loseReply=true;
  assert.equal(await a.flush(),false);
  assert.ok(first.network.offline);
  assert.ok(await b.flush());
  assert.equal(b.state.runs[slot].index,1);
  assert.equal(b.state.runs[slot].items[0].note,'');
  assert.deepEqual(Array.from(second.C.wrong(b.state),q=>q.key),['c16']);
  const mistakeAt=b.state.progress.c16.at;

  const next=b.state.runs[slot].items[1];
  assert.ok(second.C.record(b.state,next,second.C.bank.get(next.key).answer));
  b.save({kind:'answer',slot});
  b.state.runs.practice=second.C.makeRun('错题复习',second.C.wrong(b.state));
  b.save({kind:'run',slot:'practice'});
  assert.ok(second.C.record(b.state,b.state.runs.practice.items[0],question.answer));
  b.save({kind:'answer',slot:'practice'});
  assert.ok(await b.flush());
  first.network.offline=false;
  assert.ok(await a.flush());
  for(const client of [a,b]) {
    assert.equal(client.state.runs[slot].items[1].selected,second.C.bank.get(next.key).answer);
    assert.equal(client.state.runs['drill-0'].index,0);
    assert.equal(client.state.runs.daily.index,0);
    assert.equal(client.state.runs.practice.items[0].key,'c16');
    assert.equal(client.state.progress.c16.total,2);
    assert.equal(client.state.progress.c16.correct,1);
    assert.equal(client.state.progress.c16.wrong,false);
    assert.ok(client.state.progress.c16.at>mistakeAt);
  }
  assert.equal(a.state.runs[slot].items[0].note,note);
  assert.ok(!fs.readFileSync(file,'utf8').includes(note));
});

test('mistake sessions resume independently across devices and share corrections without advancing drills', async t => {
  const {base, file, clients} = await startApi(t);
  const first = device(base), second = device(base);
  const a = first.open(), b = second.open();
  clients.push(a,b);
  const {C, catalog:{rules, sections}} = first;
  function start(slot, title, pool) {
    a.state.runs[slot] = C.makeRun(title,pool);
    a.save({kind:'run',slot});
  }

  // Before pairing, miss one question per rule and two for contradiction.
  const examples = rules.map(rule=>C.questions.find(q=>q.rule===rule.key));
  examples.push(C.bank.get('c17'));
  start('practice','随机练习',examples);
  const practice = a.state.runs.practice;
  for (const q of examples) {
    const item = practice.items[practice.index];
    assert.ok(C.record(a.state,item,q.answer===0 ? 1 : 0));
    a.save({kind:'answer',slot:'practice'});
    practice.index++;
  }
  a.save({kind:'run',slot:'practice'});
  start('daily','今日五题',C.normal.slice(0,5));
  start('drill-contradiction','矛盾律（不矛盾律）',C.questions.filter(q=>q.rule==='contradiction'));
  const wrong = C.wrong(a.state);
  assert.equal(wrong.length,18);
  start('mistakes-all','错题复习',wrong);
  for (const rule of rules) {
    start('mistakes-'+rule.key,rule.name[0]+'错题',wrong.filter(q=>q.rule===rule.key));
  }
  for (const [i,[name]] of sections.entries()) {
    const keys = new Set(rules.filter(r=>r.section===i).map(r=>r.key));
    start('mistakes-'+i,name+'错题',wrong.filter(q=>keys.has(q.rule)));
  }
  assert.ok(await a.connect(secret));
  assert.ok(await b.connect(a.pairingCode()));
  const slot = 'mistakes-contradiction';
  const untouched = Object.keys(a.state.runs).filter(key=>key!==slot);
  assert.equal(untouched.length,23);
  const before = Object.fromEntries(untouched.map(key=>[key,JSON.stringify(a.state.runs[key])]));
  const review = b.state.runs[slot];
  assert.deepEqual(Array.from(review.items,item=>item.key),['c16','c17']);
  review.items[0].note = note;
  assert.ok(second.C.record(b.state,review.items[0],C.bank.get('c16').answer));
  b.save({kind:'answer',slot});
  review.index++;
  b.save({kind:'run',slot});
  second.network.loseReply = true;
  assert.equal(await b.flush(),false);
  assert.ok(second.network.offline);

  assert.ok(await a.flush());
  const resumed = a.state.runs[slot];
  assert.equal(resumed.id,review.id);
  assert.equal(resumed.index,1);
  assert.equal(resumed.items[0].note,'');
  assert.equal(a.state.progress.c16.wrong,false);
  assert.ok(C.record(a.state,resumed.items[1],C.bank.get('c17').answer));
  a.save({kind:'answer',slot});
  resumed.index++;
  a.save({kind:'run',slot});
  assert.ok(await a.flush());
  second.network.offline = false;
  assert.ok(await b.flush());
  for (const client of [a,b]) {
    assert.equal(client.state.runs[slot].index,2);
    assert.equal(C.wrong(client.state).length,16);
    for (const key of ['c16','c17']) {
      assert.equal(client.state.progress[key].wrong,false);
      assert.equal(client.state.progress[key].total,2);
    }
    for (const key of untouched) assert.equal(JSON.stringify(client.state.runs[key]),before[key],key);
  }
  assert.equal(b.state.runs[slot].items[0].note,note);
  assert.ok(!fs.readFileSync(file,'utf8').includes(note));
});
