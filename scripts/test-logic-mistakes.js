// node --test scripts/test-logic-mistakes.js
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = name => readFileSync(path.join(__dirname,'../assets/logic-'+name+'.js'),'utf8');
const window = {logicLessons:[]};
const context = vm.createContext({window});
for(const name of ['lessons-01','lessons-10','lessons-19','checks','skill-0','skill-1','skill-2','core','merge','sync','rules','guide']) {
  vm.runInContext(source(name),context);
}
const app = source('app');
const {logicCore:C,logicRules:{rules,sections},logicSync:{storeKey}} = window;
const keys = items => Array.from(items,q=>q.key).sort();
const choice = (q,correct) => correct ? q.answer : (q.answer+1)%q.choices.length;
const ruleOf = q => rules.find(rule=>rule.key===q.rule);
const ids = html => Array.from(html.matchAll(/data-action="answer-rule\/([^"]+)"/g),m=>m[1]);

// Persist actual attempts locally. The same journal can be opened in a fresh VM.
function journal(missed=[],corrected=[]) {
  const state=C.empty();
  function record(key,hit) {
    const q=C.bank.get(key);
    const [item]=C.makeRun('随机练习',[q]).items;
    assert.ok(C.record(state,item,choice(q,hit)));
  }
  for(const key of missed) record(key,false);
  for(const key of corrected) record(key,true);
  return new Map([[storeKey,JSON.stringify(state)]]);
}

function openApp(storage) {
  const events={}, elements=new Map();
  const location={hash:'#review',origin:'http://localhost'};
  const document={
    querySelector(s) {
      if(s==='#sync-info') return null;
      if(!elements.has(s)) elements.set(s,{dataset:{},addEventListener(){},focus(){},scrollIntoView(){}});
      return elements.get(s);
    },
    getElementById(id){return this.querySelector('#'+id);},
    querySelectorAll(){return [];},
    addEventListener(name,fn){events[name]=fn;}
  };
  const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))};
  const host={...window,crypto:webcrypto,localStorage,scrollTo(){},addEventListener(name,fn){events[name]=fn;}};
  vm.runInNewContext(app,{window:host,document,location,navigator:{},setInterval(){}});
  const html=()=>elements.get('#app').innerHTML;
  const saved=()=>JSON.parse(storage.get(storeKey));
  const run=()=>saved().runs[location.hash.slice(1)];
  function visit(hash) {
    location.hash=hash;
    events.hashchange();
    return html();
  }
  function click(value) {
    const before=location.hash;
    assert.ok(html().includes('data-action="'+value+'"'),before+' offers '+value);
    events.click({target:{closest:()=>({dataset:{action:value}})}});
    return before===location.hash ? html() : visit('#'+location.hash.replace(/^#/,''));
  }
  function review(key) {
    visit('#review');
    click('mistakes/'+key);
    assert.equal(location.hash,'#mistakes-'+key);
    return run();
  }
  function answer(q,hit) {
    assert.ok(html().includes(q.text),'current question '+q.key);
    assert.ok(click('answer/'+choice(q,hit)).includes(q.reasoning[0]),'feedback for '+q.key);
  }
  return {html,saved,run,visit,click,review,answer};
}

test('all 244 mistakes appear once in rule order, using the question diagnosis even for comparison lessons',()=>{
  const view=openApp(journal(keys(C.questions)));
  const displayed=ids(view.html());
  assert.deepEqual(displayed.slice().sort(),keys(C.questions));
  const expected=Array.from(rules).flatMap(rule=>C.questions.filter(q=>q.rule===rule.key).map(q=>q.rule));
  assert.deepEqual(displayed.map(key=>C.bank.get(key).rule),expected);
});

test('a sparse notebook can show all rules while only offering reviews for outstanding mistakes',()=>{
  const view=openApp(journal(['c16','c0'],['c0']));
  const html=view.click('review-filter/all');
  for(const [title] of sections) assert.ok(html.includes(title),title);
  for(const {name:[title],key} of rules) {
    assert.ok(html.includes(title),title);
    assert.ok(html.includes('href="#rules/'+key+'/review"'),key);
  }
  const active=Array.from(html.matchAll(/<button\b[^>]*data-action="mistakes\/([^"]+)"[^>]*>/g))
    .filter(([tag])=>!tag.includes('disabled')).map(([,key])=>key);
  assert.deepEqual(active.sort(),['0','all','contradiction']);
  assert.deepEqual(ids(html),['c16']);
  assert.deepEqual(ids(view.click('review-filter/missed')),['c16']);
  assert.ok(view.visit('#rules/contradiction/review').includes('href="#review/contradiction"'));
  assert.deepEqual(keys(view.review('contradiction').items),['c16']);
});

test('all 21 review choices select only outstanding errors in the requested scope',()=>{
  const missed=Array.from(rules).flatMap(rule=>C.questions.filter(q=>q.rule===rule.key).slice(0,3));
  const solved=missed.filter((_,i)=>i%3===0);
  const outstanding=missed.filter(q=>!solved.includes(q));
  const view=openApp(journal(keys(missed),keys(solved)));
  for(const {key,name} of rules) {
    const run=view.review(key);
    assert.equal(run.title,name[0]+'错题');
    assert.deepEqual(keys(run.items),keys(outstanding.filter(q=>q.rule===key)));
  }
  for(const [index,title] of sections.entries()) {
    const run=view.review(index);
    assert.equal(run.title,title[0]+'错题');
    assert.deepEqual(keys(run.items),keys(outstanding.filter(q=>ruleOf(q).section===index)));
  }
  const all=view.review('all');
  assert.equal(all.title,'错题复习');
  assert.deepEqual(keys(all.items),keys(outstanding));
  assert.equal(Object.keys(view.saved().runs).length,21);
});

test('each review resumes at its own question without replacing practice, daily or drill sessions',()=>{
  const storage=journal(['4.0','4.1','c16','c22','3.0','25.1']);
  const a=openApp(storage);
  for(const command of ['daily','mix','drill/identity','drill/0']) {
    a.visit(command.startsWith('drill/')?'#drills':'#home');
    a.click(command);
    if(command==='mix') a.click('mix-start');
  }
  const before=a.saved().runs;
  for(const key of ['identity','0','all']) {
    const run=a.review(key);
    a.answer(C.bank.get(run.items[0].key),false);
    if(key!=='0') a.click('next');
  }
  const paused=a.saved().runs;
  const b=openApp(storage);
  for(const key of ['0','all','identity']) {
    const expected=paused['mistakes-'+key];
    const q=C.bank.get(expected.items[expected.index].key);
    assert.deepEqual(b.review(key),expected);
    assert.ok(b.html().includes(q.text));
    assert.equal(b.html().includes(q.reasoning[0]),key==='0');
  }
  for(const [slot,run] of Object.entries(before)) assert.deepEqual(b.saved().runs[slot],run);
});

test('recap retries only this review’s errors, then removes corrected questions and shows an empty notebook',()=>{
  const view=openApp(journal(['4.0','4.1']));
  const run=view.review('identity');
  const [missed,solved]=run.items.map(item=>C.bank.get(item.key));
  view.answer(missed,false);
  view.click('next');
  view.answer(solved,true);
  const recap=view.click('next');
  assert.deepEqual(ids(recap).sort(),keys(run.items));
  assert.deepEqual(ids(view.visit('#review')),[missed.key]);
  view.visit('#mistakes-identity');
  view.click('retry');
  assert.equal(view.run().title,run.title);
  assert.deepEqual(keys(view.run().items),[missed.key]);
  view.answer(missed,true);
  view.click('next');
  const state=view.saved();
  assert.deepEqual(Object.keys(state.runs),['mistakes-identity']);
  assert.equal(C.wrong(state).length,0);
  assert.equal(state.progress[missed.key].total,3);
  const empty=view.visit('#review');
  assert.match(empty,/没有错题|暂无错题|错题已清空/);
  assert.deepEqual(ids(empty),[]);
  assert.doesNotMatch(empty,/data-action="mistakes\//);
});

test('a paused review skips a future question corrected in another scope',()=>{
  const storage=journal(['4.0','3.0','25.0']);
  const a=openApp(storage);
  const run=a.review('all');
  const [first,second,last]=run.items.map(i=>C.bank.get(i.key));
  a.answer(first,true);
  a.click('next');
  a.review(last.rule);
  a.answer(last,true);
  a.click('next');
  const b=openApp(storage);
  b.review('all');
  b.answer(second,true);
  const recap=b.click('next');
  assert.doesNotMatch(recap,/data-action="answer\//);
  assert.ok(!recap.includes(last.text));
  assert.equal(b.saved().progress[last.key].total,2);
  assert.equal(C.wrong(b.saved()).length,0);
});

test('skipping a corrected current question preserves the saved item order and the next answer’s identity',()=>{
  const storage=journal(['4.0','3.0','25.0']);
  const a=openApp(storage);
  const run=a.review('all');
  const [first,second,last]=run.items.map(i=>C.bank.get(i.key));
  a.answer(first,false);
  a.click('next');
  a.review(second.rule);
  a.answer(second,true);
  a.click('next');
  const b=openApp(storage);
  b.review('all');
  b.answer(last,true);
  const saved=b.run();
  assert.equal(saved.id,run.id);
  assert.deepEqual(saved.items.map(i=>i.key),run.items.map(i=>i.key));
  assert.equal(saved.items[1].selected,null);
  assert.equal(saved.items[2].selected,last.answer);
  b.click('next');
  b.click('retry');
  assert.deepEqual(keys(b.run().items),[first.key]);
});

test('a later mistake cannot insert a skipped, unanswered question into a finished recap',()=>{
  const storage=journal(['4.0','3.0','25.0']);
  const view=openApp(storage);
  const [first,skip,last]=view.review('all').items.map(i=>C.bank.get(i.key));
  view.answer(first,true);
  view.click('next');
  view.review(skip.rule);
  view.answer(skip,true);
  view.click('next');
  view.review('all');
  view.answer(last,true);
  view.click('next');
  const saved=view.saved();
  C.record(saved,C.makeRun('随机练习',[skip]).items[0],choice(skip,false));
  storage.set(storeKey,JSON.stringify(saved));
  const later=openApp(storage);
  assert.deepEqual(ids(later.visit('#mistakes-all')),[first.key,last.key]);
  assert.deepEqual(keys(later.review('all').items),[skip.key]);
});
