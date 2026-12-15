const assert = require("node:assert/strict");
const test = require("node:test");
const createWordSync = require("../citizenship-word-sync.js");
const deck = require("../ios/Citizenship/Resources/citizenship.json");
const ids = deck.words.map(word => word.id);

function setup({ remote = {}, legacy = {}, defaults = deck.defaultWordStatuses } = {}) {
  const data = new Map();
  const state = {
    remote, posts: [], requests: [],
    storage: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) },
    open() {
      return createWordSync({
        ids, defaults, legacy, storage: state.storage, endpoint: "/api/citizenship/word-progress",
        onUpdate: view => { state.view = view; },
        request: async (url, options) => {
          assert.equal(url, "/api/citizenship/word-progress");
          state.requests.push(options.method);
          if (state.offline) throw Error("offline");
          if (state.invalid) return { ok: true, json: async () => ({progress: {country: "wrong"}}) };
          const conflicts = [];
          if (options.method === "POST") {
            const { changes } = JSON.parse(options.body);
            state.posts.push(changes);
            state.onPost?.();
            for (const [id, {base, value}] of Object.entries(changes)) {
              if ((remote[id] ?? null) === base) remote[id] = value;
              else if (remote[id] !== value) conflicts.push(id);
            }
            if (state.lost) throw Error("lost receipt");
          }
          return { ok: true, json: async () => ({ok: true, progress: {...remote}, conflicts}) };
        }
      });
    }
  };
  return state;
}

test("first sync leaves presets alone, merges distinct edits and offers a per-word choice", async () => {
  const state = setup({
    defaults: {law: "mastered", word: "partial", war: "notstarted"},
    legacy: {law: "learned", word: "learning", war: "tolearn", vote: "review", country: "review"},
    remote: {law: "auto", country: "learned", tax: "learning"}
  });
  const client = state.open();
  await client.sync();
  assert.deepEqual(state.requests, ["GET", "POST"]);
  assert.deepEqual(state.posts, [{vote: {base: null, value: "review"}}]);
  assert.equal(state.view.marks.law, undefined);
  assert.deepEqual(state.view.conflicts, [{id: "country", value: "review", remote: "learned"}]);
  await client.edit("country", "review", {useRemote: true, remote: "learned"});
  assert.equal(state.view.marks.country, "learned");
  assert.equal(state.view.pending, 0);
  await state.open().sync();
  assert.equal(state.posts.length, 1);
  assert.equal(state.view.marks.tax, "learning");
  assert.equal(state.view.marks.law, undefined);
});

test("offline edits survive reload and lost acknowledgements", async () => {
  const state = setup();
  state.offline = true;
  await state.open().edit("constitution", "auto");
  assert.equal(state.view.status, "offline");
  assert.equal(state.view.pending, 1);
  state.offline = false;
  state.lost = true;
  await state.open().sync();
  assert.equal(state.remote.constitution, "auto");
  assert.equal(state.view.pending, 1);
  await state.open().sync();
  assert.equal(state.posts.length, 1);
  assert.equal(state.view.pending, 0);
  assert.equal(state.view.marks.constitution, undefined);
});

test("a concurrent edit does not overwrite a remote change without a decision", async () => {
  const state = setup({remote: {country: "review"}});
  const client = state.open();
  await client.sync();
  state.onPost = () => { state.remote.country = "learned"; };
  await client.edit("country", "learning");
  assert.equal(state.view.conflicts.length, 1);
  assert.equal(state.remote.country, "learned");
  await client.edit("country", "learning", {useRemote: false, remote: "learned"});
  assert.equal(state.remote.country, "learning");
  assert.equal(state.view.pending, 0);
});

test("a second edit while awaiting a receipt uploads with the new base", async () => {
  const state = setup();
  const client = state.open();
  state.onPost = () => { state.onPost = null; client.edit("country", "learning"); };
  await client.edit("country", "review");
  assert.equal(state.remote.country, "learning");
  assert.equal(state.posts[1].country.base, "review");
  assert.equal(state.view.pending, 0);
});

test("invalid responses or corrupt local data cannot discard saved marks", async () => {
  const state = setup({remote: {country: "learned"}});
  const client = state.open();
  await client.sync();
  state.invalid = true;
  await client.edit("vote", "review");
  assert.equal(state.view.marks.country, "learned");
  assert.equal(state.view.pending, 1);
  assert.equal(state.posts.length, 0);
  state.storage.setItem(client.key, "{");
  state.invalid = false;
  await client.sync();
  assert.equal(state.view.status, "storage");
  assert.equal(state.storage.getItem(client.key), "{");
});

test("two tabs import one legacy record and see the same 407 statuses", async () => {
  assert.equal(new Set(ids).size, 407);
  const marks = ["auto", "tolearn", "learning", "review", "learned"];
  const remote = Object.fromEntries(ids.map((id, i) => [id, marks[i % 5]]));
  const state = setup({remote});
  const first = state.open(), second = state.open();
  await first.sync();
  second.refresh();
  for (const id of ids) assert.equal(state.view.marks[id] ?? "auto", remote[id]);
  await second.edit("country", "learned");
  first.refresh();
  assert.equal(state.view.marks.country, "learned");
  assert.equal(state.view.pending, 0);
});
