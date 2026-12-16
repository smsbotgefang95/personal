// The sync format deliberately excludes free-text answers, even during migration.
(() => {
  const core = window.logicCore;
  // A review can use the same questions as a drill without replacing its
  // saved position. Only the per-question answer history is shared.
  const slots = new Set(['daily','practice','mistakes-all']);
  for (const key of new Set(['0','1','2', ...core.questions.map(q=>q.rule)])) {
    slots.add('drill-'+key);
    slots.add('mistakes-'+key);
  }
  const empty = () => ({ progress: {}, days: {}, runs: {}, marks: {}, learned: {}, clock: {}, recent: [] });
  const activeIds = marks => Object.keys(marks ?? {}).filter(id => marks[id].value).map(Number);

  function snapshot({ id, title, day, index, items, at }) {
    return {
      id, title, day, index, at,
      items: items.map(({ key, order, selected }) => ({ key, order: [...order], selected }))
    };
  }

  function progress({ total, correct, level, wrong, last, selected, due, at }) {
    return { total, correct, level, wrong, last, selected, due, at };
  }

  function seed(local, now, learned = {}) {
    const doc = empty();
    doc.days = { ...local.days };
    for (const [key, p] of Object.entries(local.progress)) {
      const row = progress(p);
      // Old versions know the local calendar day, but not the answer time.
      row.at ??= new Date(p.last + 'T00:00:00').getTime();
      doc.progress[key] = row;
    }
    for (const id of local.stars) doc.marks[id] = { value: true, at: 0 };
    // Preserve the time of an explicit mark or undo made before first pairing.
    for (const [id, mark] of Object.entries(learned)) mergeMark(doc.learned, id, mark);
    for (const id of local.learned ?? []) doc.learned[id] ??= { value: true, at: 0 };
    for (const slot of slots) {
      const run = local.runs[slot];
      if (run) doc.runs[slot] = snapshot({ ...run, at: run.at ?? now });
    }
    return doc;
  }

  function project(doc, local = core.empty()) {
    const state = core.empty();
    state.days = { ...doc.days };
    for (const [key, p] of Object.entries(doc.progress)) {
      const row = progress(p);
      const note = local.progress[key]?.note;
      if (typeof note === 'string') row.note = note;
      state.progress[key] = row;
    }
    state.stars = activeIds(doc.marks);
    state.learned = activeIds(doc.learned);
    for (const slot of slots) {
      if (!doc.runs[slot]) continue;
      const run = snapshot(doc.runs[slot]);
      const prior = Object.values(local.runs).find(r => r?.id === run.id);
      const notes = new Map(prior?.items.map(i => [i.key, i.note]));
      for (const item of run.items) item.note = notes.get(item.key) ?? '';
      state.runs[slot] = run;
    }
    return state;
  }

  function newer(a, b, field) {
    return a[field] > b[field] || (a[field] === b[field] && a.at > b.at);
  }

  function mergeRun(doc, slot, run) {
    const current = doc.runs[slot];
    if (!current || current.id !== run.id) {
      let replace = !current || newer(run, current, 'day');
      // Opening a second browser while the initial read is in flight must not
      // replace a partly finished daily set with a freshly randomized one.
      if (slot === 'daily' && current && current.day === run.day) {
        const count = r => r.items.filter(i => i.selected != null).length;
        if (count(run) !== count(current)) replace = count(run) > count(current);
      }
      if (replace) doc.runs[slot] = snapshot(run);
      return;
    }
    // A resumed device may be behind or have missed an answer from another device.
    current.index = Math.max(current.index, run.index);
    current.at = Math.max(current.at, run.at);
    current.items.forEach((item, i) => {
      if (item.key === run.items[i]?.key) item.selected ??= run.items[i].selected;
    });
  }

  function mergeMark(marks, id, { value, at }) {
    const current = marks[id];
    if (!current || current.at < at) marks[id] = { value, at };
  }

  function mergeSeed(doc, data) {
    for (const [key, p] of Object.entries(data.progress)) {
      const current = doc.progress[key];
      const latest = !current || newer(p, current, 'last') ? p : current;
      doc.progress[key] = {
        ...progress(latest),
        total: p.total + (current?.total ?? 0),
        correct: p.correct + (current?.correct ?? 0)
      };
    }
    for (const [day, count] of Object.entries(data.days)) {
      doc.days[day] = (doc.days[day] || 0) + count;
    }
    for (const [id, mark] of Object.entries(data.marks)) mergeMark(doc.marks, id, mark);
    for (const [id, mark] of Object.entries(data.learned ?? {})) mergeMark(doc.learned, id, mark);
    for (const slot of slots) if (data.runs[slot]) mergeRun(doc, slot, data.runs[slot]);
  }

  function answer(doc, { slot, run, day, at }) {
    const current = doc.runs[slot];
    const item = run.items[run.index];
    if (current?.id === run.id && current.items[run.index]?.selected != null) return;
    // A different session may have since replaced this run. Keep a bounded
    // high-water mark per run for two devices replaying the same offline item.
    const previous = doc.recent.find(entry => entry[0] === run.id);
    if (previous && previous[1] >= run.index) return;
    doc.recent = doc.recent.filter(entry => entry[0] !== run.id).slice(-127);
    doc.recent.push([run.id, run.index]);
    const prior = doc.progress[item.key] && progress(doc.progress[item.key]);
    // Score against the originating calendar day, even when devices span time zones.
    const ok = core.record(doc, { ...item, selected: null }, item.selected, new Date(day + 'T12:00:00'));
    if (!ok) throw new Error('Invalid answer');
    const row = doc.progress[item.key];
    row.at = at;
    // A delayed offline answer adds to the totals but cannot reset a newer review.
    if (prior && newer(prior, row, 'last')) {
      doc.progress[item.key] = { ...prior, total: row.total, correct: row.correct };
    }
    mergeRun(doc, slot, run);
  }

  function apply(doc, ops) {
    const result = empty();
    mergeSeed(result, doc);
    result.clock = { ...doc.clock };
    result.recent = (doc.recent || []).map(entry => [...entry]);
    for (const op of ops) {
      if (op.seq <= (result.clock[op.device] || 0)) continue;
      switch (op.kind) {
        case 'seed': mergeSeed(result, op.data); break;
        case 'star': mergeMark(result.marks, op.id, op); break;
        case 'learned': mergeMark(result.learned, op.id, op); break;
        case 'run': mergeRun(result, op.slot, op.run); break;
        case 'answer': answer(result, op); break;
        default: throw new Error('Unknown logic sync operation');
      }
      result.clock[op.device] = op.seq;
    }
    return result;
  }

  window.logicMerge = { empty, apply, project, seed, snapshot, activeIds };
})();
