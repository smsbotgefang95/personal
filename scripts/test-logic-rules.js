// node --test scripts/test-logic-rules.js
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const read = file => readFileSync(path.resolve(__dirname,'..',file),'utf8');
const context = vm.createContext({window:{logicLessons:[]}});
for(const part of ['lessons-01','lessons-10','lessons-19','rules','guide']) {
  vm.runInContext(read('assets/logic-'+part+'.js'),context);
}
const {logicLessons:lessons,logicRules:{sections,checklist,rules,diagnoses},logicGuide}=context.window;
const mode = lang => {
  const anchor = (route,label) => `<a href="#${route}">${label}</a>`;
  return logicGuide({lessons,language:()=>lang,languageBar:()=>'',icon:()=>'',link:anchor,back:anchor,pad:String});
};
function bilingual(pair) {
  assert.equal(pair.length,2);
  assert.match(pair[0],/[\u4e00-\u9fff]/u);
  assert.match(pair[1],/[a-zA-Z]/);
  assert.doesNotMatch(pair[1],/[\u4e00-\u9fff]/u);
  assert.doesNotMatch(pair.join(''),/[<>]/);
}

test('the guide covers first principles, deduction and evidence with bilingual self-checks',()=>{
  assert.equal(checklist.length,6);
  checklist.forEach(bilingual);
  assert.equal(new Set(rules.map(r=>r.key)).size,rules.length);
  assert.deepEqual(Array.from(rules.filter(r=>r.section===0),r=>r.key),
    ['identity','contradiction','excluded','reason']);
  const guide=mode('both');
  for(const r of rules) {
    assert.ok(sections[r.section]);
    for(const pair of [r.name,r.body,r.question,r.answer]) bilingual(pair);
    assert.ok(guide.page().includes(`href="#rules/${r.key}"`));
    const page=guide.page(r.key);
    for(const line of [...r.name,...r.body,...r.question,...r.answer]) assert.ok(page.includes(line),line);
    assert.ok(page.includes('href="#lesson/'),r.key);
    assert.doesNotMatch(page,/undefined|NaN|data-action="answer/);
  }
  assert.equal(guide.page('unknown'),guide.page());
});

test('every fallacy explains its own example and links to a rule with a return path',()=>{
  assert.equal(lessons.length,28);
  assert.equal(Object.keys(diagnoses).length,28);
  for(const lang of ['zh','en','both']) {
    const guide=mode(lang);
    const seen = new Set();
    for(const {id} of lessons) {
      const {keys,note}=diagnoses[id];
      assert.ok(keys.length);
      bilingual(note);
      const html=guide.diagnosis(id);
      assert.equal(html.includes(note[0]),lang!=='en');
      assert.equal(html.includes(note[1]),lang!=='zh');
      assert.ok(!seen.has(note[0]));
      seen.add(note[0]);
      for(const key of keys) {
        const rule=rules.find(r=>r.key===key);
        assert.ok(rule,key);
        assert.ok(guide.keywords(id).includes(rule.name[0]));
        assert.ok(html.includes(`href="#rules/${key}/${id}"`));
        const page=guide.page(key,String(id));
        assert.ok(page.includes(`href="#lesson/${id}"`));
        assert.ok(page.includes('href="#rules"'));
        assert.equal(page.includes(rule.answer[0]),lang!=='en');
        assert.equal(page.includes(rule.answer[1]),lang!=='zh');
      }
    }
  }
});

test('invalid converses, false dilemmas and insufficient evidence are distinguished',()=>{
  const forms=rules.find(r=>r.key==='conditional').forms;
  assert.deepEqual(Array.from(forms,([form,valid])=>[form,valid]),
    [['P ∴ Q',true],['¬Q ∴ ¬P',true],['¬P ∴ ¬Q',false],['Q ∴ P',false]]);
  for(const [id,primary] of [[1,'conditional'],[2,'conditional'],[3,'syllogism'],[4,'identity'],
    [5,'support'],[22,'support'],[23,'alternatives'],[24,'cause'],[25,'fairness'],[28,'scope']]) {
    assert.equal(diagnoses[id].keys[0],primary);
  }
  assert.ok(diagnoses[23].keys.includes('excluded'));
  assert.ok(diagnoses[25].keys.includes('contradiction'));
  assert.ok(diagnoses[24].keys.includes('reason'));
  assert.ok(Object.values(diagnoses).every(d=>d.keys[0]!=='reason'));
});

test('cached and bundled pages load the guide in order before the app',()=>{
  const html=read('logic.html'), sw=read('logic-sw.js');
  let last=-1;
  for(const file of ['logic-rules.js','logic-guide.js','logic-app.js']) {
    const pos=html.indexOf('assets/'+file);
    assert.ok(pos>last);
    last=pos;
    assert.ok(sw.includes('assets/'+file));
  }
});
