// Exercise the real picker, draft storage, submission and review routes with
// a disposable device and a controlled HTTP transport. No real user records.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const {webcrypto}=require('node:crypto');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const html=readFileSync(path.join(root,'logic.html'),'utf8');
const scripts=[...html.matchAll(/<script defer src="(assets\/logic-[^?"]+)/g)].map(m=>m[1]);
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const posts=d=>d.requests.filter(r=>r.method==='POST').map(r=>r.payload);
const codes=[0,2,3,4,5];

// The first endpoint can only select coaching prompts. A final report
// contains the two attempts and marks just the revised answers.
function responseFor({stage,id,caseId,answers,first},remote) {
  if(stage==='first')return {first:{id,caseId,answers,codes:[...codes],source:remote.source||'cloud'}};
  if(stage!=='final')throw Error('Unexpected review stage');
  const report={id,caseId,answers,first,at:Date.now(),feedback:answers.map((a,i)=>({
    rating:i===2?0:2,comment:'点评 '+i+' <tag>',reference:'答案 '+i
  }))};
  if(remote.source==='device')report.source='device';
  return {report};
}

function device(journal=new Map(),remote={reports:[]},connected=true){
  const handlers={},els=new Map(),requests=[],fields=[],location={hash:'#home',origin:'http://localhost'};
  const localStorage={getItem:k=>journal.get(k)??null,setItem:(k,v)=>journal.set(k,String(v)),removeItem:k=>journal.delete(k)};
  const listen=(k,v)=>{handlers[k]=v;};
  const document={
    querySelector(selector){
      if(selector==='#sync-info')return null;
      if(!els.has(selector))els.set(selector,{dataset:{},focus(){},scrollIntoView(){},addEventListener:listen,
        showModal(){this.open=true;},close(){this.open=false;},querySelector(){return {setAttribute(){}};}});
      return els.get(selector);
    },
    querySelectorAll(selector){return selector==='[data-open-answer]'?fields:[];},
    addEventListener:listen,getElementById(id){return this.querySelector('#'+id);}
  };
  const window={logicLessons:[],logicOpenEnabled:true,localStorage,crypto:webcrypto,scrollTo(){},addEventListener:listen};
  const fetcher=async(url,opts)=>{
    assert.equal(url,'/api/logic/open');
    assert.equal(opts.headers.Authorization,'Bearer test-token');
    assert.equal(opts.redirect,'error');
    const payload=opts.body && JSON.parse(opts.body);
    requests.push({method:opts.method,payload});
    if(!payload)return {status:200,json:async()=>({available:true,reports:structuredClone(remote.reports)})};
    if(remote.delay)await remote.delay;
    if(remote.error)return {status:502,json:async()=>({error:remote.error})};
    const result=responseFor(structuredClone(payload),remote);
    if(remote.corrupt)remote.corrupt(result);
    else if(result.report)remote.reports.unshift(result.report);
    if(remote.loseReply)throw Error('offline');
    return {status:200,json:async()=>structuredClone(result)};
  };
  const context=vm.createContext({window,document,location,fetch:fetcher,navigator:{},AbortController,
    setInterval(){},setTimeout,clearTimeout});
  for(const script of scripts){
    if(script==='assets/logic-app.js'){
      if(connected)localStorage.setItem(window.logicSync.accessKey,'test-token');
      const create=window.logicSync.create;
      window.logicSync.create=options=>({...create(options),flush:async()=>true});
    }
    vm.runInContext(readFileSync(path.join(root,script),'utf8'),context,{filename:script});
  }
  const el=s=>document.querySelector(s);
  const view=()=>el('#app').innerHTML;
  function visit(hash){location.hash=hash;handlers.hashchange();return view();}
  function click(action){
    const before=location.hash;
    const pane=el('dialog').open?el('dialog').innerHTML:view();
    assert.ok(pane.includes('data-action="'+action+'"'),action+' on '+before);
    handlers.click({target:{closest:()=>({dataset:{action}})}});
    if(location.hash!==before)return visit('#'+location.hash.replace(/^#/,''));
    return view();
  }
  const draft=()=>JSON.parse(journal.get('logic-open-v1'));
  function type(i,value){
    const target=fields[i]={value,dataset:{openAnswer:String(i),run:draft().id}};
    handlers.input({target});
  }
  return {window,journal,requests,view,visit,click,type,draft,el,location};
}

test('all 34 cases, 17 rules and five anchors are available on the web and offline',()=>{
  const d=device(), bank=d.window.logicOpenCases;
  assert.equal(bank.length,34);
  assert.equal(new Set(bank.map(q=>q.text)).size,34);
  for(const {key,name} of d.window.logicRules.rules) {
    for(const n of [1,2]) {
      const q=bank.find(q=>q.id===key+'-'+n);
      assert.equal(q.rule,key);
      assert.equal(q.reference.length,5);
      assert.ok(q.reference.every(s=>s.trim().length));
      assert.ok(q.reference[3].includes(name[0]),key);
    }
  }
  const sw=readFileSync(path.join(root,'logic-sw.js'),'utf8');
  for(const file of scripts)assert.ok(sw.includes('"'+file+'"'),file);
  assert.ok(d.view().includes('href="#open"'));
  assert.ok(d.visit('#progress').includes('href="#open-history"'));
});

function exercise(d) {
  d.visit('#open');
  d.click('mix-count/1');
  d.click('mix-start');
  for(let i=0;i<5;i++)d.type(i,'作答 '+i);
}
function noSolution(d) {
  const page=d.view(),draft=d.draft(),q=d.window.logicOpenCases.find(q=>q.id===draft.ids[draft.index]);
  assert.doesNotMatch(page,/open-reference|open-score|class="rating |\/ 10 分|data-action="open-(demo|skip)|href="#open-self/);
  for(const reference of q.reference)assert.ok(!page.includes(reference));
}
function hintsOnly(d) {
  noSolution(d);
  assert.match(d.view(),/二次作答/);
  assert.equal(d.view().match(/aria-describedby="open-hint-\d"/g)?.length,5);
  for(const [i,code] of codes.entries())assert.ok(d.view().includes(d.window.logicOpenHints[i][code]));
}
function comparison(page) {
  assert.match(page,/8 \/ 10 分/);
  assert.match(page,/首次作答/);
  assert.match(page,/二次作答/);
  assert.equal(page.match(/<h3>首次作答/g)?.length,5);
  assert.equal(page.match(/<h3>二次作答/g)?.length,5);
  assert.equal(page.match(/已修改/g)?.length,1);
  assert.equal(page.match(/沿用原答/g)?.length,4);
  assert.equal(page.match(/class="rating r[012]"/g)?.length,5);
  assert.equal(page.match(/AI 点评/g)?.length,5);
  assert.equal(page.match(/参考答案/g)?.length,5);
  for(let i=0;i<5;i++) {
    assert.ok(page.includes('点评 '+i+' &lt;tag&gt;'));
    assert.ok(page.includes('答案 '+i));
  }
  assert.doesNotMatch(page,/<tag>|<img src=x>|<b>改写/);
  assert.match(page,/&lt;img src=x&gt;我的改写/);
  assert.match(page,/&lt;b&gt;改写/);
}

test('the hint bank supplies six plain coaching prompts for each question without answers or grades',()=>{
  const d=device(),bank=d.window.logicOpenHints;
  assert.equal(bank.length,5);
  for(const row of bank) {
    assert.equal(row.length,6);
    assert.equal(new Set(row).size,6);
    for(const hint of row) {
      assert.ok(hint.trim());
      assert.doesNotMatch(hint,/<[^>]+>|参考答案|\d\s*分/);
      for(const q of d.window.logicOpenCases)assert.ok(!q.reference.some(s=>hint.includes(s)));
    }
  }
});

test('mix across categories, get five hints, edit after reload, then compare both rounds across devices',async()=>{
  const remote={reports:[]},journal=new Map();
  const a=device(journal,remote);
  const picker=a.visit('#open');
  assert.match(picker,/可用 34 题/);
  assert.equal(picker.match(/data-action="mix-group\//g).length,3);
  assert.equal(picker.match(/data-action="mix-rule\//g).length,17);
  assert.doesNotMatch(picker,/data-action="open-demo"/);
  a.click('mix-clear');
  for(const rule of ['identity','scope','cause'])a.click('mix-rule/'+rule);
  assert.match(a.view(),/已选 3 条 · 可用 6 题/);
  a.click('mix-count/3');
  const page=a.click('mix-start');
  const draft=a.draft(),caseId=draft.ids[0];
  assert.deepEqual(new Set(draft.ids.map(id=>id.split('-')[0])),new Set(['identity','scope','cause']));
  assert.equal(page.match(/<textarea/g).length,5);
  noSolution(a);
  for(let i=0;i<4;i++)a.type(i,'我的作答 '+i);
  a.type(4,'  ');
  assert.ok(a.el('#open-submit').disabled);
  a.click('open-submit');
  await settle();
  assert.equal(posts(a).length,0);
  a.visit('#open');
  a.click('mix-start');
  assert.match(a.el('dialog').innerHTML,/未完成练习/);

  const b=device(journal,remote);
  assert.match(b.visit('#open-practice'),/我的作答 3/);
  b.type(4,'<img src=x>我的改写');
  assert.equal(b.el('#open-submit').disabled,false);
  const answers=b.draft().answers;
  let resolve;
  remote.delay=new Promise(r=>{resolve=r;});
  b.click('open-submit');
  b.click('open-submit');
  noSolution(b);
  resolve();
  await settle();
  assert.deepEqual(posts(b),[{stage:'first',id:draft.id,caseId,answers}]);
  const first={id:draft.id,caseId,answers,codes,source:'cloud'};
  assert.deepEqual(b.draft().first,first);
  assert.deepEqual(b.draft().answers,answers);
  assert.notEqual(b.draft().id,draft.id);
  assert.equal(remote.reports.length,0);
  hintsOnly(b);
  assert.doesNotMatch(b.view(),/<img src=x>/);
  for(const route of ['#open-self','#open-sample','#open-report/'+draft.id,'#open-history']) {
    b.visit(route);
    await settle();
    noSolution(b);
    assert.doesNotMatch(b.view(),/open-record/);
  }
  assert.equal(posts(b).length,1);

  const c=device(journal,remote);
  c.visit('#open-practice');
  await settle();
  hintsOnly(c);
  assert.match(c.view(),/<button[^>]*id="open-submit"[^>]*disabled/);
  c.type(4,'  '+answers[4]+' ');
  assert.ok(c.el('#open-submit').disabled);
  c.click('open-submit');
  c.type(4,'');
  c.click('open-submit');
  await settle();
  assert.equal(posts(c).length,0);
  c.type(4,'<b>改写</b>');
  assert.equal(c.el('#open-submit').disabled,false);
  assert.deepEqual(c.draft().first,first);
  const revised=c.draft();
  const resumed=device(journal,remote);
  resumed.visit('#open-practice');
  await settle();
  hintsOnly(resumed);
  assert.match(resumed.view(),/&lt;b&gt;改写/);
  assert.equal(posts(resumed).length,0);
  resumed.click('open-submit');
  resumed.click('open-submit');
  await settle();
  assert.deepEqual(posts(resumed),[{stage:'final',id:revised.id,caseId,answers:revised.answers,first}]);
  comparison(resumed.view());
  assert.equal(remote.reports.length,1);
  assert.match(resumed.click('open-next'),/第 2 \/ 3 题/);
  assert.equal(resumed.draft().answers.join(''),'');
  assert.ok(!resumed.draft().first);
  noSolution(resumed);
  assert.ok(!journal.has(resumed.window.logicSync.storeKey));

  const paired=device(new Map(),remote);
  paired.visit('#open-history');
  await settle();
  assert.equal(paired.view().match(/class="sheet open-record"/g)?.length,1);
  assert.ok(paired.view().includes('#open-report/'+revised.id));
  comparison(paired.visit('#open-report/'+revised.id));
  paired.click('open-retry/'+caseId);
  assert.equal(paired.draft().answers.join(''),'');
  assert.notEqual(paired.draft().id,revised.id);
  noSolution(paired);
  assert.equal(posts(paired).length,0);
});

test('both rounds reject mismatched or incomplete responses, preserve drafts and retry idempotently',async()=>{
  const remote={reports:[],error:'ai_failed'},d=device(new Map(),remote);
  exercise(d);
  const original=d.draft();
  d.click('open-submit');
  await settle();
  assert.match(d.view(),/稍后重试/);
  assert.match(d.view(),/作答 4/);
  remote.error=null;
  for(const corrupt of [
    ({first})=>first.codes.pop(),
    ({first})=>first.codes[0]=6,
    ({first})=>first.codes[2]='外部文本',
    ({first})=>first.reference='不可提前显示',
    reply=>reply.report={score:9},
    ({first})=>first.answers[2]='其他内容',
    ({first})=>first.id='f'.repeat(32),
    ({first})=>first.source='anything'
  ]) {
    remote.corrupt=corrupt;
    d.click('open-submit');
    await settle();
    noSolution(d);
    assert.ok(!d.draft().first);
    assert.equal(d.draft().id,original.id);
    assert.deepEqual(d.draft().answers,original.answers);
  }
  d.type(2,'改过的假设');
  assert.notEqual(d.draft().id,original.id);
  assert.ok(posts(d).every(p=>p.id===original.id));
  remote.corrupt=null;
  d.click('open-submit');
  await settle();
  hintsOnly(d);
  d.type(0,'新的结论');
  const revised=d.draft();
  remote.error='ai_quota';
  d.click('open-submit');
  await settle();
  hintsOnly(d);
  remote.error=null;
  for(const corrupt of [
    ({report})=>report.feedback.pop(),
    ({report})=>delete report.first,
    ({report})=>report.first.answers[0]='另一份首答',
    ({report})=>report.first.codes[0]=2,
    ({report})=>report.answers[0]='另一份修改'
  ]) {
    remote.corrupt=corrupt;
    d.click('open-submit');
    await settle();
    hintsOnly(d);
    assert.equal(d.draft().id,revised.id);
    assert.deepEqual(d.draft().first,revised.first);
    assert.deepEqual(d.draft().answers,revised.answers);
  }
  d.type(1,'新的前提');
  assert.notEqual(d.draft().id,revised.id);
  assert.deepEqual(d.draft().first,revised.first);
  assert.ok(posts(d).filter(p=>p.stage==='final').every(p=>p.id===revised.id));
  remote.corrupt=null;
  d.click('open-submit');
  await settle();
  assert.match(d.view(),/新的前提/);
  assert.match(d.view(),/改过的假设/);
  assert.match(d.view(),/参考答案/);
  assert.equal(remote.reports.length,1);
});

test('an unpaired draft stays local and neither old URLs nor reconnection reveal answers or submit it',async()=>{
  const d=device(new Map(),{reports:[]},false);
  exercise(d);
  d.click('open-submit');
  assert.match(d.el('dialog').innerHTML,/连接同步/);
  for(const route of ['#open-self','#open-sample','#open-practice']) {
    d.visit(route);
    noSolution(d);
  }
  assert.equal(d.requests.length,0);
  const paired=device(d.journal);
  paired.visit('#open-practice');
  await settle();
  noSolution(paired);
  assert.equal(posts(paired).length,0);
  assert.deepEqual(paired.draft().answers,d.draft().answers);
});

test('a lost device review reply is recovered on reload with both rounds and no automatic retry',async()=>{
  const remote={reports:[],source:'device'},d=device(new Map(),remote);
  exercise(d);
  d.click('open-submit');
  await settle();
  hintsOnly(d);
  assert.equal(d.draft().first.source,'device');
  d.type(0,'修改后的结论');
  remote.loseReply=true;
  d.click('open-submit');
  await settle();
  assert.equal(remote.reports.length,1);
  assert.equal(posts(d).length,2);
  const restored=device(d.journal,remote);
  restored.visit('#open-practice');
  await settle();
  assert.match(restored.view(),/Apple 设备端 AI/);
  assert.match(restored.view(),/作答 0/);
  assert.match(restored.view(),/修改后的结论/);
  assert.match(restored.view(),/参考答案/);
  assert.equal(posts(restored).length,0);
});

test('historical single-round reports stay readable without inventing a revision',async()=>{
  const legacy=responseFor({stage:'final',id:'e'.repeat(32),caseId:'identity-1',answers:Array(5).fill('旧版回答')},{}).report;
  delete legacy.first;
  const d=device(new Map(),{reports:[legacy]});
  d.visit('#open-history');
  await settle();
  assert.match(d.view(),/8 \/ 10 分/);
  assert.ok(d.view().includes('#open-report/'+legacy.id));
  const report=d.visit('#open-report/'+legacy.id);
  assert.match(report,/旧版回答/);
  assert.match(report,/参考答案/);
  assert.doesNotMatch(report,/二次作答|修改提示/);
  assert.equal(posts(d).length,0);
});
