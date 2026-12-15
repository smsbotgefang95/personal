// Only edited marks travel between devices. Missing keys inherit the study
// deck's defaults, while an explicit "auto" clears even a built-in mark.
function createWordSync({ ids, defaults, legacy, storage, endpoint, request = fetch, onUpdate, locks }) {
  const key = "citizenship-prep-word-status-v2";
  const known = new Set(ids);
  const valid = value => ["auto", "tolearn", "learning", "review", "learned"].includes(value);
  const normalize = value => ({ mastered: "learned", partial: "learning", notstarted: "tolearn" })[value] || value;
  const entries = map => {
    if (!map || typeof map !== "object" || Array.isArray(map)) throw Error("Invalid word data");
    return Object.entries(map);
  };
  function validate(map) {
    for (const [id, value] of entries(map)) {
      if (!known.has(id) || !valid(value)) throw Error("Invalid word mark");
    }
    return map;
  }

  function read() {
    const raw = storage.getItem(key);
    if (raw === null) {
      // v1 stored defaults together with user edits. Leave the original intact.
      const pending = {};
      for (const [id, value] of entries(legacy)) {
        if (!known.has(id)) continue;
        const mark = normalize(value);
        if (!valid(mark)) throw Error("Invalid legacy word mark");
        if (mark !== normalize(defaults[id] || "auto")) pending[id] = { base: null, value: mark };
      }
      return { remote: {}, pending };
    }
    const state = JSON.parse(raw);
    validate(state.remote);
    for (const [id, {base, value}] of entries(state.pending)) {
      if (!known.has(id) || !(base === null || valid(base)) || !valid(value)) throw Error("Invalid word edit");
    }
    return state;
  }

  function publish(state, status) {
    const marks = { ...defaults, ...state.remote };
    const conflicts = [];
    for (const [id, {base, value}] of entries(state.pending)) {
      marks[id] = value;
      const remote = state.remote[id] ?? null;
      if (remote !== base && remote !== value) {
        conflicts.push({ id, value, remote: remote ?? normalize(defaults[id] || "auto") });
      }
    }
    for (const [id, mark] of entries(marks)) {
      if (mark === "auto") delete marks[id];
      else marks[id] = normalize(mark);
    }
    onUpdate({ marks, conflicts, status, pending: Object.keys(state.pending).length });
  }

  // Re-read the shared cache after each network wait so edits in other tabs
  // and edits made during upload survive a late reply.
  function save(state, status) {
    const data = JSON.stringify(state);
    if (data !== storage.getItem(key)) storage.setItem(key, data);
    publish(state, status);
  }
  function reconcile(remote, sent = {}) {
    const state = read();
    state.remote = validate(remote);
    const changes = {};
    for (const [id, edit] of entries(state.pending)) {
      const current = remote[id] ?? null;
      if (current === edit.value) {
        delete state.pending[id];
        continue;
      }
      // The user edited again before this write was acknowledged.
      if (sent[id] && sent[id].value === current && sent[id].base === edit.base) edit.base = current;
      if (edit.base === current) changes[id] = edit;
    }
    save(state, Object.keys(changes).length ? "pending" : "saved");
    return changes;
  }
  async function send(options) {
    const response = await request(endpoint, {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000), ...options
    });
    if (!response.ok) throw Error("Word sync unavailable");
    return response.json();
  }
  async function exchange() {
    const snapshot = await send({ method: "GET" });
    const changes = reconcile(snapshot.progress);
    if (!Object.keys(changes).length) return;
    const receipt = await send({
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changes })
    });
    if (receipt.ok !== true || !Array.isArray(receipt.conflicts)) throw Error("Invalid word receipt");
    reconcile(receipt.progress, changes);
  }

  let running, queued = false;
  function sync() {
    if (running) {
      queued = true;
      return running;
    }
    running = (async () => {
      do {
        queued = false;
        try {
          if (locks) await locks.request(key, exchange);
          else await exchange();
        } catch {
          refresh("offline");
        }
      } while (queued);
    })().finally(() => { running = null; });
    return running;
  }
  function refresh(status) {
    try {
      const state = read();
      publish(state, status || (Object.keys(state.pending).length ? "pending" : "saved"));
    } catch { onUpdate({status: "storage"}); }
  }
  function edit(id, value, resolution) {
    if (!known.has(id) || !valid(value)) return;
    try {
      const state = read();
      const previous = state.pending[id];
      const remote = state.remote[id] ?? null;
      if (resolution) {
        // A different tab may already have resolved this conflict.
        if (previous?.value !== value || (remote ?? normalize(defaults[id] || "auto")) !== resolution.remote) {
          return sync();
        }
        if (resolution.useRemote) delete state.pending[id];
        else state.pending[id] = {base: remote, value};
      } else {
        state.pending[id] = {base: previous ? previous.base : remote, value};
      }
      save(state, "pending");
    } catch { onUpdate({status: "storage"}); return; }
    return sync();
  }
  refresh("pending");
  return { key, sync, edit, refresh };
}

if (typeof module !== "undefined") module.exports = createWordSync;
