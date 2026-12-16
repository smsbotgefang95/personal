/* Browser-independent scoring and scheduling. Only the app shell reads local storage. */
(() => {
  const lessons = window.logicLessons;
  const bank = new Map();
  for (const l of lessons) {
    l.questions.forEach((q, type) => {
      const key = l.id + '.' + type;
      bank.set(key, { ...q, key, lessonId: l.id, type, answer: 0 });
    });
  }
  window.logicChecks.forEach((q,i) => {
    const key = 'c' + i;
    bank.set(key, { ...q, key, type: 3, choices: ['推理成立','推理有漏洞'], answer: q.valid ? 0 : 1 });
  });
  const questions = [...bank.values()];
  const normal = questions.filter(q => q.type < 3);
  function dateKey(date = new Date(), delta = 0) {
    const d = new Date(date);
    d.setDate(d.getDate() + delta);
    return [d.getFullYear(), ...[d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2,'0'))].join('-');
  }
  const empty = () => ({ progress: {}, days: {}, stars: [], learned: [], runs: {} });
  function shuffle(input) {
    const a = input.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i],a[j]] = [a[j],a[i]];
    }
    return a;
  }
  function wrong(state) {
    return questions.filter(q => state.progress[q.key]?.wrong)
      .sort((a,b) => state.progress[a.key].last.localeCompare(state.progress[b.key].last));
  }
  // Daily sets bring back one mistake and one due review when available.
  // Rotate subjects and skills, giving unseen scenarios priority for other slots.
  function daily(state, day) {
    const result = [];
    const skills = new Set();
    const candidates = shuffle(normal);
    function take(pool) {
      const q = pool.find(item => !result.some(prev => prev.lessonId === item.lessonId));
      if (q) { result.push(q); skills.add(q.type); }
    }
    take(wrong(state).filter(q => q.type < 3 && state.progress[q.key].due <= day));
    take(candidates.filter(q => {
      const p = state.progress[q.key];
      return p && !p.wrong && p.due <= day;
    }).sort((a,b) => state.progress[a.key].due.localeCompare(state.progress[b.key].due)));
    while (result.length < 5) {
      const rank = q => (state.progress[q.key]?.due > day ? 100000 : 0)
        + (skills.has(q.type) ? 10000 : 0) + (state.progress[q.key]?.total || 0);
      const before = result.length;
      take(candidates.sort((a,b) => rank(a)-rank(b)));
      if (result.length === before) break;
    }
    return result;
  }
  function practice(state, pool, n) {
    return shuffle(pool).sort((a,b) =>
      (state.progress[a.key]?.total || 0) - (state.progress[b.key]?.total || 0)
    ).slice(0,n);
  }
  // Group by the rule used to justify each answer. It can differ from the
  // diagnosis of the associated fallacy, especially in valid arguments.
  function drillSets(catalog) {
    const sets = new Map();
    for (const {title,index,entries} of catalog) {
      const all = [];
      for (const {rule,number} of entries) {
        const pool = questions.filter(q=>q.rule===rule.key);
        sets.set('drill-'+rule.key, {key:rule.key, name:rule.name, pool, number, section:index});
        all.push(...pool);
      }
      sets.set('drill-'+index, {key:String(index), name:title, pool:all, mixed:true, section:index});
    }
    return sets;
  }
  function drillPool(state, set) {
    // All rule items, or a short category mix with a different rule per draw
    // until every represented rule has had a turn.
    const ranked = practice(state,set.pool,set.pool.length);
    if (!set.mixed) return ranked;
    const result = [], used = new Set();
    while (result.length < 5 && ranked.length) {
      const index = ranked.findIndex(q=>!used.has(q.rule));
      if (index < 0) { used.clear(); continue; }
      const [next] = ranked.splice(index,1);
      used.add(next.rule);
      result.push(next);
    }
    return result;
  }
  function makeRun(title, pool, day = dateKey()) {
    const items = pool.map(q => ({
      key:q.key, order:q.type === 3 ? [0,1] : shuffle([0,1,2]), selected:null, note:''
    }));
    return { title, day, items, index:0 };
  }
  function record(state, item, choice, date = new Date()) {
    const q = bank.get(item.key);
    if (item.selected !== null || !q || !item.order.includes(choice)) return false;
    item.selected = choice;
    const day = dateKey(date);
    const hit = choice === q.answer;
    const p = state.progress[item.key] ||= {total:0, correct:0, level:0};
    p.total++;
    if (hit) p.correct++;
    p.wrong = !hit;
    p.last = day;
    p.selected = choice;
    p.level = hit ? Math.min(3, p.level + 1) : 0;
    p.due = dateKey(date, [1, 2, 5, 12][p.level]);
    state.days[day] = (state.days[day] || 0) + 1;
    return true;
  }
  function streak(state, date = new Date()) {
    let offset = state.days[dateKey(date)] ? 0 : -1;
    let count = 0;
    while (state.days[dateKey(date, offset--)]) count++;
    return count;
  }
  function stats(state, pool = questions) {
    let total = 0, correct = 0, seen = 0, solved = 0;
    for (const q of pool) {
      const p = state.progress[q.key];
      if (!p) continue;
      total += p.total;
      correct += p.correct;
      seen++;
      if (!p.wrong) solved++;
    }
    return {total, correct, seen, solved, rate: total ? Math.round(correct / total * 100) + '%' : '—'};
  }
  // Replays count toward accuracy, but coverage and open errors count each
  // question just once. Use the same pools as the drills, across all modes.
  function ruleProgress(state, catalog, sets=drillSets(catalog)) {
    function measure(key) {
      const {pool}=sets.get('drill-'+key);
      const result=stats(state,pool);
      return {...result,size:pool.length,wrong:result.seen-result.solved};
    }
    return catalog.map(({title,index,entries})=>({
      title,index,...measure(index),
      entries:entries.map(({rule,number})=>({rule,number,...measure(rule.key)}))
    }));
  }
  function accuracyOrder(groups) {
    const score=row=>row.total?row.correct/row.total:2;
    return groups.flatMap(group=>group.entries).sort((a,b)=>
      score(a)-score(b) || b.wrong-a.wrong || b.seen-a.seen || a.number-b.number);
  }
  window.logicCore = {lessons, bank, questions, normal, dateKey, empty, shuffle, wrong, daily, practice, drillSets, drillPool, makeRun, record, streak, stats, ruleProgress, accuracyOrder};
})();
