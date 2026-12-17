// Run with node --test ios/Tests/YouTubePlayerTests.cjs. No network or user data.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const html = readFileSync(join(__dirname, "../Citizenship/Resources/YouTubePlayer.html"), "utf8");
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const states = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 };

function mock() {
  const messages = [], scripts = [], loads = [], listeners = {};
  const timers = new Map();
  let next = 0, state = -1, time = 0, events, stops = 0;
  const schedule = callback => { timers.set(++next, callback); return next; };
  const cancel = id => timers.delete(id);
  const listen = (name, f) => { listeners[name] = f; };
  const document = {
    baseURI: "https://com.example.study/", hidden: false, addEventListener: listen,
    body: { replaceChildren() {} }, createElement: name => ({ name }), head: { appendChild: script => scripts.push(script) }
  };
  const player = {
    loadVideoById: args => loads.push({...args}),
    getPlayerState: () => state, getCurrentTime: () => time,
    stopVideo() { stops++; state = -1; },
    pauseVideo() { stops++; state = states.PAUSED; },
    destroy() { state = -1; }
  };
  const window = {
    document, URL, addEventListener: listen,
    webkit: { messageHandlers: { recording: { postMessage: args => messages.push({...args}) } } },
    setTimeout: schedule, setInterval: schedule, clearTimeout: cancel, clearInterval: cancel
  };
  window.window = window;
  runInNewContext(source, window);
  return {
    window, messages, loads, scripts, timers, document, player,
    get stops() { return stops; }, get events() { return events; },
    api() {
      window.YT = { PlayerState: states, Player: function (id, options) {
        assert.equal(id, "player");
        assert.equal(options.playerVars.playsinline, 1);
        assert.equal(options.playerVars.controls, 1);
        assert.equal(options.playerVars.origin, "https://com.example.study");
        events = options.events;
        return player;
      }};
      window.onYouTubeIframeAPIReady();
    },
    state(value, seconds) {
      state = value;
      time = seconds;
      events.onStateChange({target: player, data: state});
    },
    tick(seconds) {
      time = seconds;
      for (const f of [...timers.values()]) f();
    },
    hide() { document.hidden = true; listeners.visibilitychange(); }
  };
}

function started() {
  const m = mock();
  m.window.playClip(26, 42.65, 1);
  m.api();
  m.events.onReady({target: m.player});
  m.state(states.PLAYING, 26);
  return m;
}

test("uses the most recent request while the iframe is loading", () => {
  const m = mock();
  assert.equal(m.scripts.length, 0);
  m.window.playClip(26, 42.65, 1);
  m.window.playClip(60, 80, 2);
  assert.equal(m.scripts.length, 1);
  assert.equal(m.scripts[0].src, "https://www.youtube.com/iframe_api");
  m.api();
  m.window.playClip(4150, 4175.65, 3);
  assert.deepEqual(m.loads, []);
  m.events.onReady({target: m.player});
  assert.deepEqual(m.loads, [{videoId: "NOgIOIFBPB0", startSeconds: 4150, endSeconds: 4175.65}]);
  m.window.playClip(26, 42.65, 1);
  assert.equal(m.loads.length, 1);
});

test("pause and resume use playhead time, and reaching the boundary advances once", () => {
  const m = started();
  m.state(states.PAUSED, 30);
  for (let i = 0; i < 120; i++) m.tick(30);
  m.state(states.PLAYING, 30);
  m.tick(42.64);
  assert.equal(m.stops, 0);
  m.tick(42.66);
  m.state(states.ENDED, 42.66);
  assert.deepEqual(m.messages, ["playing", "paused", "playing", "ended"].map(event => ({token: 1, event})));
  assert.equal(m.timers.size, 0);
});

test("old ends, callbacks and timers cannot skip the new clip or a replay", () => {
  const m = started();
  const oldTick = [...m.timers.values()][0];
  m.window.playClip(60, 80, 2);
  m.state(states.ENDED, 42.65);
  m.state(states.PLAYING, 41);
  m.state(states.PLAYING, 60);
  oldTick();
  m.state(states.ENDED, 42.65);
  m.state(states.PLAYING, 79.9);
  m.state(states.ENDED, 0);
  m.window.playClip(60, 80, 3);
  m.state(states.ENDED, 80);
  m.state(states.PLAYING, 60);
  m.state(states.ENDED, 80);
  assert.deepEqual(m.messages, [
    {token: 1, event: "playing"}, {token: 2, event: "playing"}, {token: 2, event: "ended"},
    {token: 3, event: "playing"}, {token: 3, event: "ended"}
  ]);
});

test("autoplay blocked keeps the visible YouTube play control usable", () => {
  const m = mock();
  m.window.playClip(26, 42.65, 1);
  m.api();
  m.events.onReady({target: m.player});
  m.events.onAutoplayBlocked({target: m.player});
  m.tick(26);
  m.state(states.PLAYING, 25.5);
  m.tick(53);
  assert.deepEqual(m.messages.map(m => m.event), ["blocked", "playing", "ended"]);
});

test("halting before ready or losing visibility stops playback without advancing", () => {
  const m = mock();
  m.window.playClip(26, 42.65, 1);
  m.api();
  m.window.haltClip();
  m.events.onReady({target: m.player});
  assert.deepEqual(m.loads, []);
  assert.equal(m.timers.size, 0);
  m.window.playClip(26, 42.65, 2);
  m.state(states.PLAYING, 26);
  m.hide();
  m.state(states.ENDED, 42.65);
  assert.equal(m.stops, 1);
  assert.equal(m.timers.size, 0);
  assert.deepEqual(m.messages, [{token: 2, event: "playing"}, {token: 2, event: "paused"}]);
});

test("invalid timing, network failures, iframe errors and buffering timeout report errors", () => {
  const m = mock();
  m.window.playClip(30, 10, 1);
  m.window.playClip(26, 42.65, 2);
  m.scripts[0].onerror();
  m.window.playClip(26, 42.65, 3);
  m.tick(0);
  m.window.playClip(26, 42.65, 4);
  assert.equal(m.scripts.length, 3);
  m.api();
  m.events.onReady({target: m.player});
  m.events.onError({target: m.player});
  m.window.playClip(26, 42.65, 5);
  m.events.onReady({target: m.player});
  m.state(states.PLAYING, 26);
  m.state(states.BUFFERING, 29);
  m.tick(29);
  assert.equal(m.timers.size, 0);
  assert.deepEqual(m.messages.filter(m => m.event === "error").map(m => m.token), [1, 2, 3, 4, 5]);
});

test("one player processes all 100 website clips, including fractional stops", () => {
  const { questions } = require("../Citizenship/Resources/citizenship.json");
  assert.equal(questions.length, 100);
  const m = mock();
  for (const [index, q] of questions.entries()) {
    const token = index + 1;
    m.window.playClip(q.clipStart, q.clipEnd, token);
    if (index === 0) {
      m.api();
      m.events.onReady({target: m.player});
    }
    assert.deepEqual(m.loads[index], {
      videoId: new URL(q.clipURL).searchParams.get("v"), startSeconds: q.clipStart, endSeconds: q.clipEnd
    });
    m.state(states.PLAYING, q.clipStart);
    m.tick(q.clipEnd - 0.15);
    m.state(states.ENDED, q.clipEnd);
    assert.deepEqual(m.messages.at(-1), {token, event: "ended"});
  }
  assert.equal(m.messages.length, 200);
  assert.equal(m.timers.size, 0);
  assert.equal(m.scripts.length, 1);
});
