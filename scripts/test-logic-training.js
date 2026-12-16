// Run with node scripts/test-logic-training.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

// Reproduce shuffles without changing the host process's Math.random.
let seed = 28;
const math = Object.create(Math);
math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const context = vm.createContext({ window: { logicLessons: [] }, Math: math });
for (const name of ['lessons-01', 'lessons-10', 'lessons-19', 'checks', 'skill-0', 'skill-1', 'skill-2', 'core', 'rules', 'guide']) {
  const filename = path.join(__dirname, '..', 'assets', 'logic-' + name + '.js');
  vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
}
const { logicCore: core, logicChecks: checks } = context.window;
const { bank, lessons, questions, normal, dateKey } = core;
const {catalog} = context.window.logicGuide({lessons});
const sets = core.drillSets(catalog);
const judgments = questions.filter(q => q.type === 3);
const judgmentSets = core.drillSets(catalog, judgments);
const chapter = [
  '否定前件', '肯定后件', '中项不周延', '偷换概念', '窃取论题', '虚假假设', '稻草人谬误',
  '误用传统', '以暴易暴', '民主谬误', '对人不对事', '压制理性', '滥用专家意见', '质的量化',
  '以出身论英雄', '止于分析', '简化主义', '分类错误', '混淆视听', '以笑饰非', '以泪掩过',
  '无力反驳不算证明', '两难陷阱', '以先后论因果', '情感误导', '功利误导', '避免结论', '简化推理'
];

function requireText(value, label) {
  assert.ok(typeof value === 'string' && value.trim().length, label);
}

test('Part Five readings have parallel study notes and the 2005 edition page references', () => {
  assert.deepEqual(Array.from(lessons, l => l.page), [
    104,105,106,106,109,111,112,112,113,114,115,115,116,117,
    119,120,120,121,121,122,123,124,125,125,127,127,128,128
  ]);
  assert.equal(new Set(lessons.map(l => l.en)).size, 28);
  for (const key of ['gist','lesson','example','fix','ask']) {
    for (const l of lessons) {
      const copy = l.english[key];
      requireText(copy, l.id + '.english.' + key);
      assert.match(copy, /[a-zA-Z]/);
      assert.doesNotMatch(copy, /[<>\u4e00-\u9fff]/u);
      if (key === 'ask') assert.ok(copy.endsWith('?'));
    }
    assert.equal(new Set(lessons.map(l => l.english[key])).size, 28);
  }
  assert.equal(lessons[9].en, 'The Democratic Fallacy');
  assert.equal(lessons[9].alias, 'Appeal to Popularity');
  assert.equal(lessons[21].alias, 'Appeal to Ignorance');
});

test('Chapter 5 has 28 ordered lessons, three scenarios per lesson and balanced validity checks', () => {
  assert.equal(lessons.length, chapter.length);
  for (const [i, lesson] of lessons.entries()) {
    assert.equal(lesson.id, i + 1);
    assert.equal(lesson.title, chapter[i]);
    for (const field of ['en', 'gist', 'lesson', 'example', 'fix', 'ask']) {
      requireText(lesson[field], lesson.id + '.' + field);
    }
    assert.equal(lesson.questions.length, 3);
    for (const [type, scenario] of lesson.questions.entries()) {
      const q = bank.get(lesson.id + '.' + type);
      assert.equal(q.type, type);
      assert.equal(q.lessonId, lesson.id);
      assert.equal(q.text, scenario.text);
      assert.equal(q.answer, 0);
      assert.equal(q.choices.length, 3);
    }
  }
  assert.equal(normal.length, 168);
  for(const type of [0,1,2]) {
    const pool=normal.filter(q=>q.type===type);
    assert.equal(pool.length,56);
    for(const {key} of context.window.logicRules.rules) {
      assert.ok(pool.filter(q=>q.rule===key).length>=3,type+' '+key);
    }
    for(let i=0;i<28;i++) {
      const q=bank.get('s'+type+'.'+i);
      assert.equal(q.type,type);
      assert.equal(q.choices.length,3);
      assert.equal(q.answer,0);
      if(type===1) for(const question of q.choices) assert.match(question,/？$/);
    }
  }
  assert.equal(checks.length, 76);
  assert.equal(checks.filter(q => q.valid).length, 38);
  for (const [i, check] of checks.entries()) {
    const q = bank.get('c' + i);
    assert.equal(q.type, 3);
    assert.equal(typeof check.valid, 'boolean');
    assert.equal(q.text, check.text);
    assert.equal(q.lessonId, check.lessonId);
    assert.equal(q.choices.length, 2);
    assert.equal(q.choices[q.answer], check.valid ? '推理成立' : '推理有漏洞');
  }
  assert.equal(questions.length, 244);
  assert.equal(bank.size, questions.length);
  const seen = new Set();
  for (const q of questions) {
    assert.equal(bank.get(q.key), q);
    assert.ok(lessons.some(l => l.id === q.lessonId), q.key);
    for (const field of ['scene', 'text', 'why', 'better']) requireText(q[field], q.key + '.' + field);
    assert.ok(!seen.has(q.text.trim()), 'Duplicate scenario ' + q.key);
    seen.add(q.text.trim());
    q.choices.forEach(choice => requireText(choice, q.key));
    assert.equal(new Set(q.choices.map(s => s.trim())).size, q.choices.length, q.key);
  }
});

test('All 17 rules have at least two valid and two flawed judgments, grouped by the rule in the explanation', () => {
  const {rules} = context.window.logicRules;
  assert.equal(rules.length, 17);
  const sizes = groups => [0, 1, 2].map(i => groups.get('drill-' + i).pool.length);
  assert.deepEqual(sizes(sets), [58, 54, 132]);
  assert.deepEqual(sizes(judgmentSets), [22, 18, 36]);
  for (const {key, section} of rules) {
    const {pool} = judgmentSets.get('drill-' + key);
    assert.deepEqual(new Set(pool), new Set(judgments.filter(q => q.rule === key)), key);
    assert.ok(pool.every(q => judgmentSets.get('drill-' + section).pool.includes(q)), key);
    for (const valid of [true, false]) {
      assert.ok(pool.filter(q => q.valid === valid).length >= 2, key + ' valid=' + valid);
    }
  }
});

const date = offset => new Date(2026, 11, 31 + offset, 12);
function answer(state, q, choice, offset) {
  const item = core.makeRun('练习', [q], dateKey(date(offset))).items[0];
  assert.equal(core.record(state, item, choice, date(offset)), true);
  return state.progress[q.key];
}

test('All answer orders survive saving, score once and reject invalid choices', () => {
  const state = core.empty();
  const run = JSON.parse(JSON.stringify(core.makeRun('练习', questions, dateKey(date(0)))));
  assert.equal(run.items.length, questions.length);
  for (const [index, item] of run.items.entries()) {
    const q = questions[index];
    assert.equal(item.key, q.key);
    assert.deepEqual([...item.order].sort(), Array.from(q.choices.keys()));
    assert.equal(core.record(state, item, -1, date(0)), false);
    assert.equal(item.selected, null);
    assert.equal(core.record(state, item, q.answer, date(0)), true);
    assert.equal(core.record(state, item, 1 - q.answer, date(0)), false);
    assert.equal(item.selected, q.answer);
  }
  const n = questions.length;
  assert.deepEqual({ ...core.stats(state) }, { total: n, correct: n, seen: n, solved: n, rate: '100%' });
  assert.equal(state.days['2026-12-31'], n);
  assert.equal(core.wrong(state).length, 0);
});

test('Retries clear only the corrected mistake and preserve per-lesson history', () => {
  const state = core.empty();
  const pool = normal.filter(q => q.lessonId === 7);
  const check = questions.find(q => q.type === 3 && q.answer === 1);
  assert.equal(core.stats(state, pool).rate, '—');
  answer(state, pool[1], 1, 0);
  answer(state, pool[0], 0, 0);
  answer(state, check, 0, 1);
  assert.deepEqual(Array.from(core.wrong(state), q => q.key), [pool[1].key, check.key]);
  assert.deepEqual({ ...core.stats(state, pool) }, { total: 2, correct: 1, seen: 2, solved: 1, rate: '50%' });
  assert.equal(core.practice(state, pool, 1)[0], pool[2]);
  answer(state, pool[1], 0, 1);
  assert.deepEqual(Array.from(core.wrong(state), q => q.key), [check.key]);
  assert.deepEqual({ ...core.stats(state, pool) }, { total: 3, correct: 2, seen: 2, solved: 2, rate: '67%' });
  answer(state, check, 1, 2);
  assert.equal(core.wrong(state).length, 0);
  assert.equal(core.stats(state).total, 5);
});

test('Streaks count local calendar days across New Year and reset after missing a day', () => {
  const state = core.empty();
  assert.equal(core.streak(state, date(0)), 0);
  for (const offset of [0, 0, 1, 2]) answer(state, normal[0], 1, offset);
  assert.equal(core.streak(state, date(2)), 3);
  assert.equal(core.streak(state, date(3)), 3);
  assert.equal(core.streak(state, date(4)), 0);
  answer(state, normal[0], 0, 4);
  assert.equal(core.streak(state, date(4)), 1);
  assert.equal(dateKey(new Date(2028, 1, 28), 1), '2028-02-29');
});

test('Reviews advance by 2, 5 and 12 days, cap at 12 and reset on a miss', () => {
  const state = core.empty();
  for (const [day, choice, next] of [[0, 0, 2], [2, 0, 7], [7, 0, 19], [19, 0, 31], [31, 2, 32], [32, 0, 34]]) {
    assert.equal(answer(state, normal[0], choice, day).due, dateKey(date(next)));
  }
});

function daily(state,offset) {
  const set=core.daily(state,dateKey(date(offset)),catalog,sets);
  assert.equal(set.length,5);
  assert.equal(new Set(set.map(q=>q.rule)).size,5);
  assert.equal(new Set(set.map(q=>sets.get('drill-'+q.rule).section)).size,3);
  return set;
}

test('Daily practice prioritizes due mistakes including checks, then covers untouched rules', () => {
  const state = core.empty();
  const missed = bank.get('10.1');
  const due = bank.get('28.2');
  answer(state, due, 0, 0);
  answer(state, missed, 1, 1);
  answer(state, bank.get('c0'), 1 - bank.get('c0').answer, 0);
  const initial=JSON.stringify(state);
  const set = daily(state,2);
  assert.ok(set.includes(missed) && set.includes(bank.get('c0')));
  assert.equal(set.filter(q=>![missed.rule,'conditional',due.rule].includes(q.rule)).length,3);
  assert.deepEqual(daily(state,2),set);
  assert.equal(JSON.stringify(state),initial);
});

test('The weakest rule gets a different question today and the missed one when due',()=>{
  const state=core.empty();
  const missed=bank.get('7.0');
  answer(state,missed,1,0);
  answer(state,bank.get('7.1'),0,0);
  answer(state,bank.get('7.2'),0,0);
  for(const q of normal.filter(q=>[1,2,3].includes(q.lessonId))) answer(state,q,0,0);
  const set=daily(state,0);
  assert.equal(set[0].rule,'relevance');
  assert.ok(set.every(q=>!state.progress[q.key]));
  assert.equal(set.filter(q=>!['relevance','conditional','syllogism'].includes(q.rule)).length,4);
  assert.equal(daily(state,1)[0],missed);
});

test('Accuracy includes corrected attempts, and coverage breaks ties independently of rule size',()=>{
  const state=core.empty();
  for (const q of [bank.get('4.0'),bank.get('1.0'),bank.get('7.0')]) {
    answer(state,q,1,0);
    answer(state,q,0,0);
  }
  // Each last answer is correct. Conditional is 1/3, the other two are 1/2.
  answer(state,bank.get('1.0'),1,0);
  answer(state,bank.get('1.0'),1,0);
  answer(state,bank.get('1.0'),1,0);
  answer(state,bank.get('1.0'),0,0);
  const set=daily(state,0);
  assert.equal(set[0].rule,'conditional');
  assert.equal(set[2].rule,'relevance'); // One question seen in each rule. Relevance has the larger pool.
  assert.ok(set.every(q=>!state.progress[q.key]));
});

test('Due reviews rotate into a familiar bank, even when every rule has fresh material',()=>{
  const state=core.empty();
  for(const {key} of context.window.logicRules.rules) {
    const q=sets.get('drill-'+key).pool[0];
    answer(state,q,q.answer,0);
  }
  const set=daily(state,2);
  assert.equal(set.filter(q=>state.progress[q.key]).length,1);
  for(const q of questions) answer(state,q,q.answer,3);
  assert.equal(daily(state,3).length,5); // All questions still in cooldown.
});

test('Skill rotation never forces an early review when other skills have unseen questions', () => {
  const state = core.empty();
  for (const q of normal.filter(q => q.type === 0)) {
    answer(state, q, q.lessonId === 1 ? 1 : 0, 0);
  }
  const set = daily(state,0);
  assert.equal(set.length, 5);
  assert.ok(set.every(q => !state.progress[q.key]), 'Neither a same-day mistake nor a future review is due');
});

test('Repeated misses keep review time without crowding out new rules',()=>{
  const state=core.empty(), practiced=new Set();
  for(let i=0;i<10;i++) {
    const set=daily(state,i);
    if(i) assert.ok(set.some(q=>state.progress[q.key]?.wrong));
    if(practiced.size<17) assert.ok(set.some(q=>!practiced.has(q.rule)));
    for(const q of set) {
      practiced.add(q.rule);
      answer(state,q,1-q.answer,i);
    }
  }
  assert.equal(practiced.size,17);
});

test('A partial question bank cannot hang the scheduler', () => {
  const partial = vm.createContext({ window: { logicLessons: lessons.slice(0, 2), logicChecks: [] } });
  const source = fs.readFileSync(path.join(__dirname, '..', 'assets', 'logic-core.js'), 'utf8');
  vm.runInContext(source, partial);
  const set = vm.runInContext(
    "window.logicCore.daily(window.logicCore.empty(), '2027-01-01')", partial, { timeout: 1000 }
  );
  assert.equal(set.length, 2);
  assert.equal(new Set(set.map(q => q.lessonId)).size, 2);
});

test('daily practice rotates all 17 rules and the expanded bank without premature reviews', () => {
  const state = core.empty();
  const practiced = new Set();
  // The first three sessions are all new. The fifth slot then goes to
  // spaced review, leaving four new questions a day until the bank runs out.
  const days=3+Math.ceil((questions.length-15)/4);
  for (let i = 0; i < days; i++) {
    const day = dateKey(date(i));
    const set = daily(state,i);
    assert.equal(new Set(set.map(q => q.lessonId)).size, 5, day);
    for (const q of set) {
      assert.ok(questions.includes(q), q.key);
      practiced.add(q.rule);
      const previous = state.progress[q.key];
      assert.ok(!previous || previous.due <= day, day + ': ' + q.key + ' due ' + previous?.due);
      answer(state, q, q.answer, i);
    }
    if(i===3) assert.equal(practiced.size,17);
    if(i===59) assert.ok(core.stats(state).seen>=243);
  }
  assert.equal(core.stats(state).total, days*5);
  assert.equal(core.stats(state).seen, questions.length);
  assert.equal(core.streak(state, date(days-1)), days);
});

test('Mixed practice rejects empty, invalid and oversized requests and counts each rule once',()=>{
  const draw=(keys,n)=>core.mixedPool(core.empty(),keys,n,sets);
  for(const keys of [[],['unknown'],['0']]) assert.equal(draw(keys,1).length,0);
  const keys=['identity','identity'];
  const identity=questions.filter(q=>q.rule==='identity');
  for(const n of [0,-1,1.5,NaN,Infinity,identity.length+1]) assert.equal(draw(keys,n).length,0);
  assert.equal(draw(keys,1).length,1);
  assert.deepEqual(new Set(draw(keys,identity.length)),new Set(identity));
});

test('Short mixed sets span the selected categories whenever the count permits',()=>{
  const keys=['contradiction','reason','conditional','relevance','value'];
  for(const n of [2,3,4,5,7]) {
    const pool=core.mixedPool(core.empty(),keys,n,sets);
    assert.equal(pool.length,n);
    assert.ok(pool.every(q=>keys.includes(q.rule)));
    assert.equal(new Set(pool.map(q=>q.rule)).size,Math.min(n,keys.length));
    if(n>=3) assert.equal(new Set(pool.map(q=>sets.get('drill-'+q.rule).section)).size,3);
  }
});

test('Custom judgments draw only from the selected rules, with no scenarios or repeated items',()=>{
  const keys=['identity','alternatives','support','value'];
  const available=judgments.filter(q=>keys.includes(q.rule));
  const draw=n=>core.mixedPool(core.empty(),keys,n,judgmentSets);
  for(let n=1;n<=available.length;n++) {
    const pool=draw(n);
    assert.equal(pool.length,n);
    assert.equal(new Set(pool).size,n);
    assert.ok(pool.every(q=>available.includes(q)));
    assert.equal(new Set(pool.map(q=>q.rule)).size,Math.min(n,keys.length));
    assert.equal(new Set(pool.map(q=>judgmentSets.get('drill-'+q.rule).section)).size,Math.min(n,3));
  }
  for(const n of [0,-1,1.5,NaN,Infinity,available.length+1]) assert.equal(draw(n).length,0);
});

const scenarioModes=['找漏洞','学追问','改说法'].map((title,type)=>{
  const source=normal.filter(q=>q.type===type);
  return [title,source,core.drillSets(catalog,source)];
});
for(const [mode,source,groups] of [['随机练习',questions,sets],['推理判断',judgments,judgmentSets],...scenarioModes]) {
  test(mode+' rotates every available rule per round until all questions are used',()=>{
    const keys=new Set(context.window.logicRules.rules.map(r=>r.key));
    const pool=core.mixedPool(core.empty(),keys,source.length,groups);
    assert.equal(pool.length,source.length);
    assert.deepEqual(new Set(pool),new Set(source));
    let offset=0;
    for(let round=0;offset<pool.length;round++){
      const active=Array.from(keys).filter(key=>groups.get('drill-'+key).pool.length>round);
      assert.ok(active.length);
      assert.deepEqual(new Set(pool.slice(offset,offset+active.length).map(q=>q.rule)),new Set(active));
      offset+=active.length;
    }
  });
}

test('Mixed practice favors less-practiced questions within each rule without changing history',()=>{
  const state=core.empty(), keys=['contradiction','conditional','value'];
  const unseen=['c16','c0','9.0'];
  for(const q of questions.filter(q=>keys.includes(q.rule) && !unseen.includes(q.key))) {
    answer(state,q,q.answer,0);
  }
  const before=JSON.stringify(state);
  const pool=core.mixedPool(state,keys,3,sets);
  assert.deepEqual(Array.from(pool,q=>q.key).sort(),unseen.sort());
  assert.equal(JSON.stringify(state),before);
});
