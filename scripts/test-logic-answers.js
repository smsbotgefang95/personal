// node --test scripts/test-logic-answers.js
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const script = name => fs.readFileSync(path.join(__dirname,'../assets/logic-'+name+'.js'),'utf8');
const window = {logicLessons:[]};
const context = vm.createContext({window});
for(const name of ['lessons-01','lessons-10','lessons-19','checks','skill-0','skill-1','skill-2','core','rules','guide']) {
  vm.runInContext(script(name),context);
}
const core=window.logicCore;
const {rules}=window.logicRules;
const byKey=new Map(rules.map(rule=>[rule.key,rule]));
const guideFor=lang=>window.logicGuide({
  lessons:core.lessons,language:()=>lang,languageBar:()=>'',icon:()=>'',link:()=>'',back:()=>'',pad:String
});

test('every practice item has a distinct bilingual application of a real rule',()=>{
  assert.equal(core.questions.length,244);
  assert.equal(core.questions.filter(q=>q.valid).length,38);
  for(const q of core.questions) {
    assert.ok(byKey.has(q.rule),q.key);
    assert.equal(q.reasoning.length,2);
    assert.match(q.reasoning[0],/[\u4e00-\u9fff]/u);
    assert.match(q.reasoning[1],/[A-Za-z]/);
    assert.doesNotMatch(q.reasoning.join(''),/[<>]/);
    assert.notEqual(q.reasoning[0],q.why);
    assert.notEqual(q.reasoning[0],window.logicRules.diagnoses[q.lessonId].note[0]);
  }
  for(const i of [0,1]) assert.equal(new Set(core.questions.map(q=>q.reasoning[i])).size,core.questions.length);
  assert.equal(core.bank.get('c0').rule,'conditional');
  assert.equal(core.bank.get('c4').rule,'conditional');
  assert.match(core.bank.get('c4').reasoning[0],/否定后件/);
  assert.equal(core.bank.get('c11').rule,'alternatives');
  assert.equal(core.bank.get('c13').valid,false);
});

test('feedback and the inline rule reference respect the reading mode and argument validity',()=>{
  for(const mode of ['zh','both','en']) {
    const guide=guideFor(mode);
    for(const q of core.questions) {
      const html=guide.answer(q), ref=guide.reference(q);
      const r=byKey.get(q.rule);
      assert.ok(html.includes('data-action="answer-rule/'+q.key+'"'));
      assert.equal(/符合的规则|Rule applied/.test(html),!!q.valid,q.key);
      assert.equal(/违反的推理规则|涉及的逻辑规律|未满足的论证要求|Rule violated|Principle at issue|Unmet standard/.test(html),!q.valid,q.key);
      for(const i of [0,1]) {
        const shown=i===0?mode!=='en':mode!=='zh';
        assert.equal(html.includes(r.name[i]),shown);
        assert.equal(html.includes(q.reasoning[i]),shown);
        assert.equal(ref.body.includes(q.reasoning[i]),shown);
        assert.equal(ref.body.includes(r.body[i]),shown);
      }
    }
    for(const r of rules) assert.ok(guide.page(r.key).includes('class="tested-rule"'));
  }
});

// Drive the actual app render paths with a disposable practice state and no network.
test('no answers leak before choosing, and immediate feedback, recap, mistakes and saved notes agree',()=>{
  const state=core.empty();
  const run=core.makeRun('Test',core.questions);
  state.runs.practice=run;
  const location={hash:'#practice',origin:'http://localhost'};
  const elements=new Map(), events={};
  const document={
    querySelector(selector) {
      if(selector==='#sync-info') return null;
      if(!elements.has(selector)) elements.set(selector,{dataset:{},addEventListener(){},focus(){}});
      return elements.get(selector);
    },
    querySelectorAll(){return [];}, addEventListener(){}
  };
  const host={...window,scrollTo(){},addEventListener(name,cb){events[name]=cb;},
    logicSync:{create:()=>({initialized:true,state})}};
  vm.runInNewContext(script('app'),{window:host,document,location,navigator:{},setInterval(){}});
  function render(hash) {
    location.hash=hash;
    events.hashchange();
    return elements.get('#app').innerHTML;
  }
  for(const [index,item] of run.items.entries()) {
    run.index=index;
    const q=core.bank.get(item.key);
    assert.doesNotMatch(render('#practice'),/data-action="answer-rule\//);
    item.selected=q.answer;
    assert.ok(render('#practice').includes(q.reasoning[0]));
    item.selected=null;
    item.note='Test';
    core.record(state,item,(q.answer+1)%q.choices.length);
    state.progress[item.key].note=item.note;
    assert.ok(render('#practice').includes(q.reasoning[0]));
    assert.doesNotMatch(JSON.stringify(item),/reasoning|answer-rule/);
  }
  run.index=run.items.length;
  for(const route of ['#practice','#review','#progress']) {
    const html=render(route);
    assert.equal((html.match(/data-action="answer-rule\//g)||[]).length,core.questions.length);
    for(const q of core.questions) assert.ok(html.includes(q.reasoning[0]),route+' '+q.key);
  }
});
