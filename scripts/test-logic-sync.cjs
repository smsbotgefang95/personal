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

function device(base, migrate = false) {
  const context = vm.createContext({
    window: { logicLessons: [] }, TextEncoder, atob, btoa, setTimeout, clearTimeout, AbortController, console
  });
  for (const part of ['lessons-01', 'lessons-10', 'lessons-19', 'checks', 'core', 'merge', 'sync']) {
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
  const network = { loseReply: false, offline: false, leaked: false };
  async function fetcher(url, opts = {}) {
    if (network.offline) throw new TypeError('offline');
    const request = JSON.stringify([url, opts.body, [...new Headers(opts.headers)]]);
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
  return { C, network, saved, open };
}

test('two devices migrate, resume, retry and recover a lost reply without sharing notes', async t => {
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
