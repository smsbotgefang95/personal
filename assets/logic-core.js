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
  // Supplemental scenarios have independent, append-only IDs. Their linked
  // lesson is for reading and does not change that lesson's three exercises.
  window.logicSkills?.forEach((pool,type) => pool.forEach((q,i) => {
    const key = 's' + type + '.' + i;
    bank.set(key, { ...q, key, type, answer: 0, supplemental: true });
  }));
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
  // The preview and the saved set need the same tie breaks, even after a reload.
  // Choice order is still randomized once, when makeRun saves the session.
  function daily(state, day, catalog, sets) {
    if (!catalog) {
      // Older offline pages can still practice if the guide is unavailable.
      const rules = window.logicRules?.rules ||
        Array.from(new Set(questions.map(q => q.rule)), key => ({key,section:0}));
      catalog = [{index:0, entries:rules.map(rule => ({rule}))}];
      sets = undefined;
    }
    sets ??= drillSets(catalog);
    const rows = ruleProgress(state,catalog,sets).flatMap(g => g.entries);
    let seed = Number(day.replaceAll('-',''));
    const tie = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0);
    const choices = rows.flatMap(row => {
      const {rule,seen,size,correct,total} = row;
      const ruleTie = tie();
      return sets.get('drill-'+rule.key).pool.map(q => {
        const p = state.progress[q.key];
        return {q, section:rule.section, coverage:seen/size, rate:total ? correct/total : 1,
          fresh:!total, future:p?.due > day, missed:!!p?.wrong, p, ruleTie, tie:tie()};
      });
    });
    const selected = [], used = new Set(), lessonIds = new Set(), skills = new Set(), covered = new Set();
    // Alternate weaker rules and new material. Once every rule has been
    // sampled, leave a place for a spaced review alongside the new questions.
    for (const goal of ['weak','new','weak','new','review']) {
      let pool = choices.filter(c => !used.has(c.q.rule));
      if (!pool.length) {
        // A reduced offline bank may contain fewer than five distinct rules.
        pool = choices.filter(c => !lessonIds.has(c.q.lessonId));
      }
      if (!pool.length) break;
      // Reserve one of the remaining places for each category still missing.
      const missing = new Set(pool.map(c => c.section).filter(s => !covered.has(s)));
      if (missing.size >= 5-selected.length) pool = pool.filter(c => missing.has(c.section));
      const ready = pool.filter(c => !c.future);
      if (ready.length) pool = ready;

      // An unseen rule has no accuracy yet. Never rank it as a 0% rule.
      const priority = c => {
        if (goal==='weak' && c.missed) return 0;
        if (goal==='weak' && c.rate<1) return 1;
        if (c.fresh) return 2;
        if (goal==='new' && !c.p) return 3;
        if (c.missed) return 4;
        if (goal==='review' && c.p) return 5;
        return c.p ? 7 : 6;
      };
      const rank = c => [
        c.future ? c.p.due : '', priority(c), goal==='weak' ? c.rate : 0,
        Number(lessonIds.has(c.q.lessonId)),
        c.p?.due || '', c.coverage, c.rate, c.p?.total || 0,
        Number(skills.has(c.q.type)), c.ruleTie, c.tie
      ];
      const candidates = pool.map(c => ({...c, rank:rank(c)}));
      candidates.sort((a,b) => {
        for (let i=0;i<a.rank.length;i++) {
          if (a.rank[i]!==b.rank[i]) return a.rank[i]<b.rank[i] ? -1 : 1;
        }
        return 0;
      });
      const {q,section} = candidates[0];
      selected.push(q);
      used.add(q.rule);
      covered.add(section);
      lessonIds.add(q.lessonId);
      skills.add(q.type);
    }
    return selected;
  }
  function practice(state, pool, n) {
    return shuffle(pool).sort((a,b) =>
      (state.progress[a.key]?.total || 0) - (state.progress[b.key]?.total || 0)
    ).slice(0,n);
  }
  // Group by the rule used to justify each answer. It can differ from the
  // diagnosis of the associated fallacy, especially in valid arguments.
  function drillSets(catalog, source=questions) {
    const sets = new Map();
    for (const {title,index,entries} of catalog) {
      const all = [];
      for (const {rule,number} of entries) {
        const pool = source.filter(q=>q.rule===rule.key);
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
  // Give each rule one turn per round, regardless of its pool size. Start
  // with a random rule from each category so even short sets are mixed.
  function mixedPool(state, ruleKeys, count, sets) {
    if (!Number.isInteger(count) || count<1) return [];
    const selected = Array.from(new Set(ruleKeys), key=>sets.get('drill-'+key));
    if (selected.some(set=>!set || set.mixed) ||
        count > selected.reduce((sum,set)=>sum+set.pool.length,0)) return [];
    const queues = selected.map(({section,pool})=>({
      section, items:practice(state,pool,pool.length)
    }));
    const result = [];
    while (result.length < count) {
      const first = new Map(), rest = [];
      for (const queue of shuffle(queues)) {
        if (!queue.items.length) continue;
        if (first.has(queue.section)) rest.push(queue);
        else first.set(queue.section,queue);
      }
      for (const queue of [...shuffle([...first.values()]), ...rest]) {
        result.push(queue.items.shift());
        if (result.length===count) break;
      }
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
  window.logicCore = {lessons, bank, questions, normal, dateKey, empty, shuffle, wrong, daily, practice, drillSets, drillPool, mixedPool, makeRun, record, streak, stats, ruleProgress, accuracyOrder};
})();
