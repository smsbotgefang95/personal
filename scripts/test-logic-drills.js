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
for (const name of ['lessons-01','lessons-10','lessons-19','checks','skill-0','skill-1','skill-2','core','merge','sync','rules','guide']) {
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
      if(!elements.has(selector)) elements.set(selector,{dataset:{},focus(){},scrollIntoView(){},
        addEventListener(name,fn){events[name]=fn;},querySelector(){return {setAttribute(){}};},
        showModal(){this.open=true;},close(){this.open=false;}});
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
    changeCount(value) {
      events.input({target:{id:'mix-size',value,setAttribute(){}}});
      return elements.get('#mix-start');
    },
    dialog:()=>elements.get('dialog').innerHTML,
    saved:()=>JSON.parse(journal.get(logicSync.storeKey)),
    click(value) {
      const before=location.hash;
      const page=elements.get('dialog').open?elements.get('dialog').innerHTML:html();
      assert.ok(page.includes('data-action="'+value+'"'),before+' has '+value);
      events.click({target:{closest:()=>({dataset:{action:value}})}});
      if(location.hash!==before) return visit('#'+location.hash.replace(/^#/,''));
      return html();
    }
  };
}

test('an incomplete bank retries once and never opens the saved journal or sends a sync request',()=>{
  const session=new Map(),main={};
  let reloads=0;
  const options={
    document:{querySelector:()=>main},location:{reload(){reloads++;}},
    window:{
      logicSync:{create(){assert.fail('partial bank must not access the journal');}},
      logicCore:{...C,normal:C.normal.slice(0,-28)},
      sessionStorage:{getItem:key=>session.get(key),setItem:(key,value)=>session.set(key,value)}
    }
  };
  vm.runInNewContext(app,options);
  assert.equal(reloads,1);
  vm.runInNewContext(app,options);
  assert.equal(reloads,1);
  assert.match(main.textContent,/题库未加载完整/);
});

test('mixed practice selects individual rules and whole groups with a bounded custom question count',()=>{
  const journal=new Map(),view=openApp(journal);
  assert.ok(view.html().includes('href="#mix"'));
  view.visit('#home');
  const picker=view.click('mix');
  assert.equal(view.location.hash,'#mix');
  assert.equal((picker.match(/data-action="mix-rule\//g)||[]).length,17);
  assert.equal((picker.match(/data-action="mix-group\//g)||[]).length,3);
  assert.ok(picker.includes('开始练习 · 10 题'));
  assert.match(view.click('mix-clear'),/请至少选择一条规则/);
  view.click('mix-start');
  assert.equal(journal.size,0);
  assert.match(view.click('mix-group/0'),/已选 4 条 · 可用 58 题/);
  assert.match(view.click('mix-rule/identity'),/已选 3 条 · 可用 45 题/);
  assert.match(view.click('mix-count/0'),/开始练习 · 45 题/);
  assert.match(view.click('mix-all'),/开始练习 · 244 题/);
  view.click('mix-clear');
  const chosen=['contradiction','conditional','value'];
  for(const key of chosen) view.click('mix-rule/'+key);
  assert.match(view.html(),/已选 3 条 · 可用 43 题/);
  assert.match(view.click('mix-count/5'),/开始练习 · 5 题/);
  for(const n of ['','0','-1','2.5','44']) {
    assert.equal(view.changeCount(n).disabled,true);
    view.click('mix-start');
    assert.equal(journal.size,0);
  }
  assert.equal(view.changeCount('7').textContent,'开始练习 · 7 题');
  const quiz=view.click('mix-start');
  assert.equal(view.location.hash,'#practice');
  assert.match(quiz,/第 1 \/ 7 题/);
  const run=view.saved().runs.practice;
  const pool=run.items.map(i=>C.bank.get(i.key));
  assert.equal(run.title,'随机练习');
  assert.deepEqual(new Set(pool.map(q=>q.rule)),new Set(chosen));
  assert.equal(pool.length,7);
  for(const q of pool) {
    assert.ok(view.html().includes(q.text));
    assert.ok(view.click('answer/'+q.answer).includes(q.reasoning[0]));
    view.click('next');
  }
  assert.match(view.html(),/答对 7 \/ 7 题/);
  for(const key of chosen) assert.ok(view.html().includes('href="#progress/'+key+'"'));
  assert.match(view.click('mix'),/开始练习 · 7 题/);
  assert.equal(C.stats(view.saved()).total,7);
});

test('judgment picker keeps its own selection, validates the available checks and recaps only selected rules',()=>{
  const journal=new Map(),view=openApp(journal);
  assert.ok(view.html().includes('href="#check"'));
  view.visit('#home');
  const picker=view.click('check');
  assert.equal(view.location.hash,'#check');
  assert.equal((picker.match(/data-action="mix-rule\//g)||[]).length,17);
  assert.equal((picker.match(/data-action="mix-group\//g)||[]).length,3);
  assert.match(picker,/已选 17 条 · 可用 76 题/);
  assert.match(picker,/开始练习 · 8 题/);
  assert.match(view.click('mix-count/0'),/开始练习 · 76 题/);
  view.click('mix-clear');
  view.click('mix-start');
  assert.equal(journal.size,0);
  for(const [index,count] of [22,18,36].entries()) {
    assert.ok(view.click('mix-group/'+index).includes('开始练习 · '+count+' 题'));
    view.click('mix-group/'+index);
  }
  const chosen=['identity','conditional','value'];
  for(const rule of chosen) view.click('mix-rule/'+rule);
  assert.match(view.html(),/已选 3 条 · 可用 14 题/);
  assert.match(view.click('mix-count/4'),/开始练习 · 4 题/);
  for(const n of ['','-1','0','1.5','15']) {
    assert.equal(view.changeCount(n).disabled,true);
    view.click('mix-start');
    assert.equal(journal.size,0);
  }
  assert.equal(view.changeCount('7').textContent,'开始练习 · 7 题');
  assert.match(view.visit('#mix'),/已选 17 条 · 可用 244 题/);
  assert.match(view.html(),/开始练习 · 10 题/);
  view.click('mix-clear');
  assert.match(view.visit('#check'),/已选 3 条 · 可用 14 题/);
  const quiz=view.click('mix-start');
  assert.match(quiz,/第 1 \/ 7 题/);
  const run=view.saved().runs.practice;
  assert.equal(run.title,'推理判断');
  const pool=run.items.map(i=>C.bank.get(i.key));
  assert.equal(new Set(keys(pool)).size,7);
  assert.deepEqual(new Set(pool.map(q=>q.rule)),new Set(chosen));
  for(const q of pool) {
    assert.equal(q.type,3);
    assert.match(view.html(),/daily-category/);
    assert.equal((view.html().match(/data-action="answer\//g)||[]).length,2);
    assert.ok(!view.html().includes(q.reasoning[0]));
    assert.ok(view.click('answer/'+q.answer).includes(q.reasoning[0]));
    view.click('next');
  }
  assert.match(view.html(),/答对 7 \/ 7 题/);
  for(const key of chosen) assert.ok(view.html().includes('href="#progress/'+key+'"'));
  assert.match(view.click('check'),/开始练习 · 7 题/);
  assert.equal((view.html().match(/正确率 100%/g)||[]).length,3);
});

test('judgment accuracy excludes scenarios, and an unfinished judgment set resumes and retries correctly',()=>{
  const journal=new Map(),view=openApp(journal);
  view.click('drill/value');
  const state=view.saved();
  const scenario=state.runs['drill-value'].items.find(i=>C.bank.get(i.key).type!==3);
  // Save one correct scenario as prior history for this same rule.
  assert.ok(C.record(state,scenario,C.bank.get(scenario.key).answer));
  journal.set(logicSync.storeKey,JSON.stringify(state));
  const first=openApp(journal);
  first.visit('#check');
  first.click('mix-clear');
  assert.match(first.click('mix-rule/value'),/已选 1 条 · 可用 4 题/);
  assert.ok(!first.html().includes('正确率 100%'));
  first.changeCount('1');
  first.click('mix-start');
  const q=C.bank.get(first.saved().runs.practice.items[0].key);
  first.click('answer/'+(1-q.answer));
  const before=first.saved(),second=openApp(journal);
  assert.match(second.visit('#check'),/继续推理判断/);
  assert.match(second.html(),/正确率 0%/);
  second.click('mix-start');
  assert.match(second.dialog(),/继续原练习/);
  assert.deepEqual(second.saved(),before);
  const resumed=openApp(journal);
  assert.ok(resumed.visit('#practice').includes(q.reasoning[0]));
  assert.match(resumed.click('next'),/重做这 1 题/);
  assert.equal(C.wrong(resumed.saved())[0].key,q.key);
  assert.ok(resumed.click('retry').includes(q.text));
  resumed.click('answer/'+q.answer);
  assert.match(resumed.click('next'),/本轮规则表现/);
  assert.match(resumed.click('check'),/正确率 50%/);
  assert.equal(C.wrong(resumed.saved()).length,0);
  assert.equal(C.stats(resumed.saved()).total,3);
});

for (const [type,title] of ['找漏洞','学追问','改说法'].entries()) {
  test(title+' has independent rule and size controls, filtered scoring, comparison reading and a same-mode recap',()=>{
    const journal=new Map(),view=openApp(journal);
    view.visit('#home');
    view.click('skills');
    assert.match(view.dialog(),/跨类多选规则/);
    const route='skill/'+type;
    const picker=view.click(route);
    assert.equal(view.location.hash,'#'+route);
    assert.ok(picker.includes('aria-pressed="true">'+title+'</button>'));
    assert.equal((picker.match(/data-action="mix-rule\//g)||[]).length,17);
    assert.equal((picker.match(/data-action="mix-group\//g)||[]).length,3);
    assert.match(picker,/已选 17 条 · 可用 56 题/);
    assert.match(picker,/开始练习 · 5 题/);
    assert.match(view.click('mix-count/0'),/开始练习 · 56 题/);
    view.click('mix-clear');
    for(const [group,size] of [12,12,32].entries()){
      assert.ok(view.click('mix-group/'+group).includes('开始练习 · '+size+' 题'));
      view.click('mix-group/'+group);
    }
    const rules=['contradiction','syllogism','value'];
    for(const rule of rules) view.click('mix-rule/'+rule);
    assert.match(view.html(),/已选 3 条 · 可用 9 题/);
    for(const size of ['', '0','2.1','10']) {
      assert.equal(view.changeCount(size).disabled,true);
      view.click('mix-start');
      assert.equal(journal.size,0);
    }
    assert.equal(view.changeCount('7').textContent,'开始练习 · 7 题');
    const other='skill/'+((type+1)%3);
    assert.match(view.click(other),/已选 17 条 · 可用 56 题/);
    view.click('mix-clear');
    assert.match(view.click(route),/开始练习 · 7 题/);
    assert.match(view.click('mix-start'),/第 1 \/ 7 题/);
    const run=view.saved().runs.practice;
    const pool=run.items.map(i=>C.bank.get(i.key));
    assert.equal(run.title,title);
    assert.equal(new Set(keys(pool)).size,7);
    assert.deepEqual(new Set(pool.slice(0,3).map(q=>q.rule)),new Set(rules));
    for(const q of pool) {
      assert.equal(q.type,type);
      assert.ok(rules.includes(q.rule));
      assert.match(view.html(),/daily-category/);
      assert.equal((view.html().match(/data-action="answer\//g)||[]).length,3);
      assert.ok(!view.html().includes(q.reasoning[0]));
      const feedback=view.click('answer/'+q.answer);
      assert.ok(feedback.includes(q.reasoning[0]));
      if(q.rule==='contradiction') assert.match(feedback,/对照阅读 · /);
      view.click('next');
    }
    assert.match(view.html(),/答对 7 \/ 7 题/);
    for(const key of rules) assert.ok(view.html().includes('href="#progress/'+key+'"'));
    assert.match(view.click(route),/开始练习 · 7 题/);
    assert.equal((view.html().match(/正确率 100%/g)||[]).length,3);
    assert.doesNotMatch(view.click(other),/正确率 100%/);
    assert.match(view.html(),/已选 0 条/);
    view.visit('#progress');
    assert.match(view.click(route),/已选 3 条 · 可用 9 题/);
  });
}

test('a pending skill answer survives switching modes and reopening, then retries in the original mode',()=>{
  const journal=new Map(),view=openApp(journal);
  view.visit('#skill/1');
  view.click('mix-clear');
  view.click('mix-rule/excluded');
  view.changeCount('1');
  view.click('mix-start');
  view.click('answer/2');
  const original=view.saved();
  const q=C.bank.get(original.runs.practice.items[0].key);
  assert.match(q.key,/^s1\./);
  assert.match(view.visit('#skill/2'),/继续学追问/);
  view.click('mix-start');
  assert.match(view.dialog(),/继续原练习/);
  assert.deepEqual(view.saved(),original);
  const resumed=openApp(journal);
  assert.ok(resumed.visit('#practice').includes(q.reasoning[0]));
  assert.match(resumed.click('next'),/重做这 1 题/);
  assert.equal(C.wrong(resumed.saved())[0].key,q.key);
  assert.ok(resumed.click('retry').includes(q.text));
  resumed.click('answer/0');
  assert.match(resumed.click('next'),/本轮规则表现/);
  assert.match(resumed.click('skill/1'),/正确率 50%/);
  assert.equal(C.wrong(resumed.saved()).length,0);
  assert.match(resumed.visit('#lesson/'+q.lessonId),/答对 0 \/ 3/);
  resumed.visit('#progress');
  assert.match(resumed.click('skill/3'),/已选 17 条 · 可用 76 题/);
});

test('configuring a mix keeps an unfinished practice until the learner explicitly starts over',()=>{
  const journal=new Map(),view=openApp(journal);
  view.visit('#mix');
  view.click('mix-start');
  const q=C.bank.get(view.saved().runs.practice.items[0].key);
  view.click('answer/'+(1-q.answer));
  const before=view.saved();
  const reopened=openApp(journal);
  assert.match(reopened.visit('#mix'),/继续随机练习/);
  reopened.click('mix-count/5');
  reopened.click('mix-start');
  assert.match(reopened.dialog(),/继续原练习/);
  assert.deepEqual(reopened.saved(),before);
  reopened.click('mix-replace/'+before.runs.practice.id);
  const after=reopened.saved();
  assert.equal(after.runs.practice.items.length,5);
  assert.deepEqual(after.progress,before.progress);
  assert.equal(C.wrong(after)[0].key,q.key);
});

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
  assert.equal(C.questions.length,244);
  assert.equal(C.bank.size,244);
  assert.equal(rules.length,17);
  assert.equal(sets.size,20);
  const categories=Array.from(sections,(_,i)=>sets.get('drill-'+i));
  assert.deepEqual(categories.map(s=>s.pool.length),[58,54,132]);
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
    view.click('mix-start');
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
        assert.match(feedback,q.supplemental?/(答对了|再想一步) · 矛盾律/:/推理有漏洞/);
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
