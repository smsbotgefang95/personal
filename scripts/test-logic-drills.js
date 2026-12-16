// node --test scripts/test-logic-drills.js
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = name => readFileSync(path.join(__dirname,'../assets/logic-'+name+'.js'),'utf8');
const window = {logicLessons:[]};
const context = vm.createContext({window});
for (const name of ['lessons-01','lessons-10','lessons-19','checks','core','merge','sync','rules','guide']) {
  vm.runInContext(source(name),context);
}
const app = source('app');
const {logicCore:C,logicRules:{rules,sections},logicSync} = window;
const catalog = window.logicGuide({lessons:C.lessons}).catalog;
const sets = C.drillSets(catalog);
const keys = items => Array.from(items,q=>q.key).sort();
const action = key => 'data-action="drill/'+key+'"';

// Use the app's actual offline persistence and hash routing. A new view can
// reopen the same in-memory journal without sharing any live objects.
function openApp(journal=new Map()) {
  const localStorage = {getItem:k=>journal.get(k)??null, setItem:(k,v)=>journal.set(k,String(v))};
  const events = {}, elements = new Map();
  const location = {hash:'#drills',origin:'http://localhost'};
  const document = {
    querySelector(selector) {
      if(selector==='#sync-info') return null;
      if(!elements.has(selector)) elements.set(selector,{dataset:{},addEventListener(){},focus(){},scrollIntoView(){}});
      return elements.get(selector);
    },
    querySelectorAll(){return [];},
    getElementById(id){return this.querySelector('#'+id);},
    addEventListener(name,fn){events[name]=fn;}
  };
  const host = {...window,crypto:webcrypto,localStorage,scrollTo(){},addEventListener(name,fn){events[name]=fn;}};
  vm.runInNewContext(app,{window:host,document,location,navigator:{},setInterval(){}});
  const html = () => elements.get('#app').innerHTML;
  function visit(hash) {
    location.hash=hash;
    events.hashchange();
    return html();
  }
  return {
    html,visit,location,
    saved:()=>JSON.parse(journal.get(logicSync.storeKey)),
    click(value) {
      const before=location.hash;
      assert.ok(html().includes('data-action="'+value+'"'),before+' has '+value);
      events.click({target:{closest:()=>({dataset:{action:value}})}});
      if(location.hash!==before) return visit('#'+location.hash.replace(/^#/,''));
      return html();
    }
  };
}

test('the daily preview matches the saved session, resumes without reselecting and recaps all five rules',()=>{
  const journal=new Map();
  const first=openApp(journal);
  const before=first.visit('#home');
  const planned=C.daily(C.empty(),C.dateKey(),catalog);
  for (const [i,title] of sections.entries()) {
    const n=planned.filter(q=>sets.get('drill-'+q.rule).section===i).length;
    assert.ok(before.includes(title[0]));
    assert.ok(before.includes('<span>'+n+' 题</span>'));
  }
  assert.equal(journal.size,0);
  const quiz=first.click('daily');
  const initial=first.saved().runs.daily;
  assert.deepEqual(initial.items.map(i=>i.key),Array.from(planned,q=>q.key));
  assert.ok(quiz.includes(planned[0].text));
  assert.match(quiz,/daily-category/);
  assert.ok(!quiz.includes(planned[0].reasoning[0]));
  first.click('answer/'+(1-planned[0].answer));
  first.click('next');
  const saved=first.saved().runs.daily;
  const next=openApp(journal);
  next.visit('#home');
  assert.ok(next.click('daily').includes(planned[1].text));
  assert.deepEqual(next.saved().runs.daily,saved);
  for(const q of planned.slice(1)) {
    next.click('answer/'+q.answer);
    next.click('next');
  }
  assert.match(next.html(),/答对 4 \/ 5 题/);
  for(const q of planned) assert.ok(next.html().includes('href="#progress/'+q.rule+'"'));
  const completed=next.saved();
  next.visit('#home');
  assert.match(next.click('daily'),/本轮规则表现/);
  assert.deepEqual(next.saved(),completed);
});

test('a saved legacy daily set is refreshed on Start only if untouched, and stale links show today’s plan',()=>{
  for (const mode of ['untouched','draft','answered','yesterday']) {
    const state=C.empty();
    const run=state.runs.daily=C.makeRun('今日五题',C.normal.slice(0,5));
    if(mode==='draft') run.items[0].note='Keep this draft';
    if(mode==='answered') C.record(state,run.items[0],0);
    if(mode==='yesterday') run.day=C.dateKey(new Date(),-1);
    const raw=JSON.stringify(state);
    const journal=new Map([[logicSync.storeKey,raw]]);
    const view=openApp(journal);
    const resume=mode==='draft'||mode==='answered';
    assert.equal(view.visit('#daily').includes('class="quiz sheet"'),resume);
    assert.equal(view.visit('#home').includes('继续练习'),resume);
    assert.equal(journal.get(logicSync.storeKey),raw);
    view.click('daily');
    const actual=view.saved().runs.daily;
    if(resume) assert.equal(JSON.stringify(actual),JSON.stringify(run));
    else {
      assert.equal(actual.day,C.dateKey());
      assert.equal(new Set(actual.items.map(i=>C.bank.get(i.key).rule)).size,5);
    }
  }
});

test('the answer rule assigns every question exactly once across three categories and 17 drills',()=>{
  assert.equal(C.questions.length,126);
  assert.equal(C.bank.size,126);
  assert.equal(rules.length,17);
  assert.equal(sets.size,20);
  const categories=Array.from(sections,(_,i)=>sets.get('drill-'+i));
  assert.deepEqual(categories.map(s=>s.pool.length),[23,25,78]);
  assert.deepEqual(keys(categories.flatMap(s=>s.pool)),keys(C.questions));
  const assigned=[];
  for(const rule of rules) {
    const set=sets.get('drill-'+rule.key);
    assert.equal(set.section,rule.section);
    assert.ok(set.pool.length>=5,rule.key);
    assert.deepEqual(keys(set.pool),keys(C.questions.filter(q=>q.rule===rule.key)));
    assert.ok(set.pool.every(q=>categories[rule.section].pool.includes(q)));
    assigned.push(...set.pool);
  }
  assert.deepEqual(keys(assigned),keys(C.questions));
});

test('each rule is reachable from the library and the rule guide and starts its full set',()=>{
  const view=openApp();
  const directory=view.html(), library=view.visit('#library');
  for(const hash of ['#home','#rules','#progress']) assert.ok(view.visit(hash).includes('href="#drills"'),hash);
  for(const {key,name} of rules) {
    assert.ok(directory.includes(action(key)),key);
    assert.ok(library.includes(action(key)),key);
    const page='#rules/'+key+'/drills';
    assert.ok(directory.includes('href="'+page+'"'));
    assert.ok(view.visit(page).includes('href="#drills/'+key+'"'));
    assert.ok(view.html().includes(action(key)));
    view.click('drill/'+key);
    const slot='drill-'+key;
    assert.equal(view.location.hash,'#'+slot);
    const run=view.saved().runs[slot];
    assert.equal(run.title,name[0]);
    assert.deepEqual(keys(run.items),keys(sets.get(slot).pool));
    assert.ok(view.html().includes('href="#drills/'+key+'"'));
  }
  assert.equal(Object.keys(view.saved().runs).length,17);
});

test('category sets draw five distinct questions, spanning different rules before repeats',()=>{
  const view=openApp();
  for(const [index,title] of sections.entries()) {
    view.visit('#drills');
    view.click('drill/'+index);
    const slot='drill-'+index;
    assert.equal(view.location.hash,'#'+slot);
    const {items,title:runTitle}=view.saved().runs[slot];
    assert.equal(runTitle,title[0]);
    assert.equal(items.length,5);
    assert.equal(new Set(keys(items)).size,5);
    const allowed=new Set(rules.filter(r=>r.section===index).map(r=>r.key));
    const drawn=items.map(i=>C.bank.get(i.key).rule);
    assert.ok(drawn.every(key=>allowed.has(key)));
    const first=Math.min(5,allowed.size);
    assert.equal(new Set(drawn.slice(0,first)).size,first);
  }
});

test('reopening the app resumes each drill independently, including an answer awaiting review',()=>{
  const journal=new Map();
  const first=openApp(journal);
  for(const key of ['identity','reason','0']) {
    first.visit('#drills');
    first.click('drill/'+key);
    const item=first.saved().runs['drill-'+key].items[0];
    first.click('answer/'+C.bank.get(item.key).answer);
    if(key!=='reason') first.click('next');
  }
  const before=first.saved();
  const reopened=openApp(journal);
  for(const key of ['reason','0','identity']) {
    const run=before.runs['drill-'+key], q=C.bank.get(run.items[run.index].key);
    reopened.visit('#drills/'+key);
    const html=reopened.click('drill/'+key);
    assert.ok(html.includes(q.text));
    assert.equal(html.includes(q.reasoning[0]),key==='reason');
  }
  assert.deepEqual(reopened.saved(),before);
});

for(const key of ['contradiction','1']) {
  test('drill-'+key+' keeps its own title, recap and retry while correcting the shared mistake',()=>{
    const view=openApp();
    view.visit('#home');
    view.click('daily');
    view.visit('#home');
    view.click('mix');
    const before=view.saved().runs;
    view.visit('#drills');
    view.click('drill/'+key);
    const slot='drill-'+key;
    const {title,items}=view.saved().runs[slot];
    const questions=items.map(i=>C.bank.get(i.key));
    const missed=questions.find(q=>!q.valid) || questions[0];
    for(const q of questions) {
      const choice=q===missed?(q.answer+1)%q.choices.length:q.answer;
      const feedback=view.click('answer/'+choice);
      assert.ok(feedback.includes(q.reasoning[0]));
      if(key==='contradiction' && !q.valid) {
        assert.match(feedback,/推理有漏洞/);
        assert.doesNotMatch(feedback,/(答对了|再想一步)\s*·\s*情感误导/);
        assert.match(feedback,/对照阅读\s*·\s*情感误导/);
      }
      view.click('next');
    }
    const recap=view.html();
    assert.ok(recap.includes(title));
    for(const q of questions) assert.ok(recap.includes(q.reasoning[0]));
    assert.deepEqual(keys(C.wrong(view.saved())),[missed.key]);
    assert.ok(view.visit('#review').includes(missed.text));
    view.visit('#'+slot);
    view.click('retry');
    assert.equal(view.location.hash,'#'+slot);
    const retry=view.saved().runs[slot];
    assert.equal(retry.title,title);
    assert.deepEqual(keys(retry.items),[missed.key]);
    view.click('answer/'+missed.answer);
    assert.ok(view.click('next').includes(action(key)));
    const after=view.saved();
    assert.equal(C.wrong(after).length,0);
    assert.equal(after.progress[missed.key].total,2);
    assert.equal(after.progress[missed.key].correct,1);
    for(const name of ['daily','practice']) assert.deepEqual(after.runs[name],before[name]);
    assert.ok(!view.visit('#review').includes(missed.text));
  });
}
