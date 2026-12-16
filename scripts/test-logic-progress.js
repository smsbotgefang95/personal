// node --test scripts/test-logic-progress.js
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = name => readFileSync(path.join(__dirname,'../assets/logic-'+name+'.js'),'utf8');
const window = {logicLessons:[]};
const context = vm.createContext({window});
for(const name of ['lessons-01','lessons-10','lessons-19','checks','skill-0','skill-1','skill-2','core','rules','guide']) {
  vm.runInContext(source(name),context);
}
const app=source('app');
const {logicCore:C,logicRules:{rules,sections}}=window;
const guide=window.logicGuide({lessons:C.lessons});
const progress=state=>C.ruleProgress(state,guide.catalog);
const row=(groups,key)=>groups.flatMap(g=>g.entries).find(e=>e.rule.key===key);
const counts=({total,correct,rate,seen,solved,wrong})=>({total,correct,rate,seen,solved,wrong});

function attempt(state,key,...results) {
  const q=C.bank.get(key);
  for(const hit of results) {
    const [item]=C.makeRun('随机练习',[q]).items;
    assert.ok(C.record(state,item,hit?q.answer:(q.answer+1)%q.choices.length));
  }
}

test('the empty report includes every rule with its question count and no fabricated accuracy',()=>{
  const groups=progress(C.empty());
  assert.deepEqual(Array.from(groups,g=>g.index),[0,1,2]);
  assert.deepEqual(Array.from(groups,g=>g.size),[58,54,132]);
  assert.deepEqual(Array.from(groups,g=>g.entries.length),[4,4,9]);
  const entries=groups.flatMap(g=>g.entries);
  assert.deepEqual(Array.from(entries,e=>e.rule.key),Array.from(rules,r=>r.key));
  for(const group of groups) {
    assert.deepEqual(group.title,sections[group.index]);
    assert.equal(group.size,group.entries.reduce((sum,e)=>sum+e.size,0));
    for(const entry of group.entries) {
      assert.equal(entry.rule.section,group.index);
      assert.equal(entry.number,rules.findIndex(r=>r.key===entry.rule.key)+1);
      assert.equal(entry.size,C.questions.filter(q=>q.rule===entry.rule.key).length);
    }
  }
  for(const item of [...groups,...entries]) {
    assert.deepEqual(counts(item),{total:0,correct:0,rate:'—',seen:0,solved:0,wrong:0});
  }
});

test('rule and category accuracy weight every attempt while seen and current mistakes count distinct questions',()=>{
  const state=C.empty();
  attempt(state,'4.0',false,false,true);
  attempt(state,'4.1',true,false);
  attempt(state,'c16',false);
  attempt(state,'c17',true);
  const groups=progress(state);
  assert.deepEqual(counts(row(groups,'identity')),{total:5,correct:2,rate:'40%',seen:2,solved:1,wrong:1});
  assert.deepEqual(counts(row(groups,'contradiction')),{total:2,correct:1,rate:'50%',seen:2,solved:1,wrong:1});
  // 3 of 7 attempts is 43%. Averaging the rule rates gives 45%, and 2 of 4 latest answers gives 50%.
  assert.deepEqual(counts(groups[0]),{total:7,correct:3,rate:'43%',seen:4,solved:2,wrong:2});
  attempt(state,'4.1',true);
  const updated=progress(state);
  assert.deepEqual(counts(row(updated,'identity')),{total:6,correct:3,rate:'50%',seen:2,solved:2,wrong:0});
  assert.deepEqual(counts(updated[0]),{total:8,correct:4,rate:'50%',seen:4,solved:3,wrong:1});
});

test('comparison readings do not move results into the linked lesson’s rule, and reading the report is pure',()=>{
  const state=C.empty();
  state.learned=[4,10,25];
  state.stars=[10];
  state.runs.practice=C.makeRun('随机练习',C.normal.slice(0,5));
  state.runs.practice.items[0].note='Local draft';
  attempt(state,'c0',false);
  attempt(state,'c16',true);
  const before=JSON.stringify([state,guide.catalog]);
  const groups=progress(state);
  for(const key of ['c0','c16']) {
    const q=C.bank.get(key), lessonRule=guide.primary(q.lessonId).key;
    assert.notEqual(lessonRule,q.rule);
    assert.equal(row(groups,q.rule).total,1);
    assert.equal(row(groups,lessonRule).total,0);
  }
  assert.deepEqual(Array.from(groups,g=>g.rate),['100%','0%','—']);
  assert.deepEqual(progress(state),groups);
  assert.equal(JSON.stringify([state,guide.catalog]),before);
});

test('accuracy order compares unrounded fractions, leaves unattempted rules last and keeps the catalog intact',()=>{
  const state=C.empty();
  attempt(state,'4.0',true,false,false);  // 1/3, displayed as 33%
  for(let n=1;n<=100;n++) attempt(state,'c16',n>67);  // 33/100, also displayed as 33%
  attempt(state,'c0',false);
  attempt(state,'3.0',true);
  const groups=progress(state);
  const before=JSON.stringify(groups);
  const order=Array.from(C.accuracyOrder(groups),entry=>entry.rule.key);
  assert.deepEqual(order.slice(0,4),['conditional','contradiction','identity','syllogism']);
  assert.deepEqual(order.slice().sort(),Array.from(rules,r=>r.key).sort());
  assert.equal(JSON.stringify(groups),before);
});

// Render the actual route with a disposable journal and no network.
function openProgress(state) {
  const location={hash:'#progress',origin:'http://localhost'};
  const elements=new Map(), events={};
  const document={
    querySelector(selector) {
      if(selector==='#sync-info') return null;
      if(!elements.has(selector)) elements.set(selector,{dataset:{},addEventListener(){},focus(){},scrollIntoView(){}});
      return elements.get(selector);
    },
    querySelectorAll(){return [];},
    getElementById(id){return this.querySelector('#'+id);},
    addEventListener(name,fn){events[name]=fn;}
  };
  const host={...window,scrollTo(){},addEventListener(name,fn){events[name]=fn;},
    logicSync:{create:()=>({initialized:true,state,save(){}})}};
  vm.runInNewContext(app,{window:host,document,location,navigator:{},setInterval(){}});
  const html=()=>elements.get('#app').innerHTML;
  function visit(hash) {
    location.hash=hash;
    events.hashchange();
    return html();
  }
  return {html,visit,click(action) {
    const before=location.hash;
    assert.ok(html().includes('data-action="'+action+'"'));
    events.click({target:{closest:()=>({dataset:{action}})}});
    return before===location.hash ? html() : visit('#'+location.hash.replace(/^#/,''));
  }};
}

function blocks(html,attribute) {
  const starts=Array.from(html.matchAll(new RegExp(attribute+'="([^"]+)"','g')));
  return starts.map((m,i)=>({key:m[1],html:html.slice(m.index,starts[i+1]?.index)}));
}

test('the progress screen links all 17 rules to their explanations and drills, with review links only for outstanding mistakes',()=>{
  const state=C.empty();
  attempt(state,'4.0',false,false,true);
  attempt(state,'4.1',true,false);
  attempt(state,'c16',false);
  const before=JSON.stringify(state);
  const view=openProgress(state);
  const groups=blocks(view.html(),'data-progress-section');
  assert.deepEqual(groups.map(g=>g.key),['0','1','2']);
  assert.ok(groups[0].html.includes('33%')); // Two successes across six attempts.
  for(const group of groups) {
    const entries=blocks(group.html,'data-progress-rule');
    const expected=Array.from(rules).filter(r=>r.section===Number(group.key));
    assert.deepEqual(entries.map(e=>e.key),expected.map(r=>r.key));
    for(const {key,html} of entries) {
      assert.ok(html.includes('href="#rules/'+key+'/progress"'),key);
      assert.ok(html.includes('data-action="drill/'+key+'"'),key);
      assert.equal(html.includes('href="#review/'+key+'"'),['identity','contradiction'].includes(key),key);
      if(key==='identity') assert.ok(html.includes('40%'));
    }
  }
  const ranked=blocks(view.click('progress-order/rate'),'data-progress-rule');
  assert.equal(ranked.length,17);
  assert.deepEqual(ranked.slice(0,2).map(r=>r.key),['contradiction','identity']);
  assert.deepEqual(blocks(view.click('progress-section/1'),'data-progress-section').map(g=>g.key),['0','1','2']);
  assert.equal(JSON.stringify(state),before);
  assert.ok(view.visit('#rules/identity/progress').includes('href="#progress/identity"'));
  assert.ok(view.visit('#review/identity').includes(C.bank.get('4.1').text));
  attempt(state,'4.1',true);
  const refreshed=view.visit('#progress');
  assert.ok(!refreshed.includes('href="#review/identity"'));
  assert.ok(refreshed.includes('href="#review/contradiction"'));
  const quiz=view.click('drill/identity');
  const {items}=state.runs['drill-identity'];
  assert.equal(items.length,13);
  assert.ok(items.every(i=>C.bank.get(i.key).rule==='identity'));
  assert.ok(quiz.includes(C.bank.get(items[0].key).text));
});
