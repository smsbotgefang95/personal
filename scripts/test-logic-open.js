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
    const data=payload.sample?{id:'a'.repeat(32),caseId:'identity-1',answers:Array(5).fill('示范')}:payload;
    const report={...data,at:Date.now(),feedback:data.answers.map((a,i)=>({
      rating:i===2?0:2,comment:'点评 '+i+' <tag>',reference:'答案 '+i
    }))};
    if(remote.partial)report.feedback.pop();
    else if(!payload.sample)remote.reports.unshift(report);
    return {status:200,json:async()=>({report})};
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

test('open practice isolates unsent drafts, resumes, waits for all five and reveals feedback only after submission',async()=>{
  const remote={reports:[]},journal=new Map();
  const a=device(journal,remote);
  const picker=a.visit('#open');
  assert.match(picker,/可用 34 题/);
  assert.equal(picker.match(/data-action="mix-group\//g).length,3);
  assert.equal(picker.match(/data-action="mix-rule\//g).length,17);
  a.click('mix-clear');
  for(const rule of ['identity','scope','cause'])a.click('mix-rule/'+rule);
  assert.match(a.view(),/已选 3 条 · 可用 6 题/);
  a.click('mix-count/3');
  const page=a.click('mix-start');
  const draft=a.draft();
  assert.deepEqual(new Set(draft.ids.map(id=>id.split('-')[0])),new Set(['identity','scope','cause']));
  assert.equal(page.match(/<textarea/g).length,5);
  assert.match(page,/id="open-compare" hidden/);
  assert.doesNotMatch(page,/data-action="answer\/|open-reference/);
  for(let i=0;i<4;i++)a.type(i,'我的作答 '+i);
  a.type(4,'  ');
  assert.ok(a.el('#open-submit').disabled);
  a.click('open-submit');
  await settle();
  assert.ok(!a.requests.some(req=>req.method==='POST'));
  a.visit('#open');
  a.click('mix-start');
  assert.match(a.el('dialog').innerHTML,/未完成练习/);
  const b=device(journal,remote);
  assert.match(b.visit('#open-practice'),/我的作答 3/);
  b.type(4,'<img src=x>我的改写');
  assert.equal(b.el('#open-submit').disabled,false);
  let resolve;
  remote.delay=new Promise(r=>{resolve=r;});
  b.click('open-submit');
  b.click('open-submit');
  assert.match(b.view(),/正在逐项点评/);
  resolve();
  await settle();
  const sent=b.requests.filter(req=>req.method==='POST');
  assert.equal(sent.length,1);
  assert.deepEqual(sent[0].payload,{id:draft.id,caseId:draft.ids[0],answers:b.draft().answers});
  assert.match(b.view(),/8 \/ 10 分/);
  assert.equal(b.view().match(/<h3>AI 点评/g).length,5);
  assert.equal(b.view().match(/<h3>参考答案/g).length,5);
  assert.doesNotMatch(b.view(),/<tag>|<img src=x>/);
  assert.match(b.view(),/&lt;img src=x&gt;/);
  assert.match(b.click('open-next'),/第 2 \/ 3 题/);
  assert.equal(b.draft().answers.join(''),'');
  assert.ok(!journal.has(b.window.logicSync.storeKey));
  const c=device(new Map(),remote);
  c.visit('#open-history');
  await settle();
  assert.ok(c.view().includes('#open-report/'+draft.id));
  assert.match(c.visit('#open-report/'+draft.id),/我的作答 3/);
  assert.match(c.click('open-retry/'+draft.ids[0]),/已填 0 \/ 5/);
  assert.notEqual(c.draft().id,draft.id);
});

test('failed and partial reviews preserve answers, retry unchanged IDs and never submit edits automatically',async()=>{
  const remote={reports:[],error:'ai_failed'},d=device(new Map(),remote);
  d.visit('#open');
  d.click('mix-count/1');
  d.click('mix-start');
  for(let i=0;i<5;i++)d.type(i,'练习 '+i);
  const id=d.draft().id;
  d.click('open-submit');
  await settle();
  assert.match(d.view(),/稍后重试/);
  assert.match(d.view(),/练习 4/);
  remote.error=null;
  remote.partial=true;
  d.click('open-submit');
  await settle();
  assert.doesNotMatch(d.view(),/open-reference/);
  assert.equal(d.draft().id,id);
  d.type(2,'改过的假设');
  assert.notEqual(d.draft().id,id);
  assert.equal(d.requests.filter(req=>req.payload).length,2);
  remote.partial=false;
  d.click('open-submit');
  await settle();
  assert.match(d.view(),/改过的假设/);
  assert.match(d.view(),/参考答案/);
});

test('offline self-review unlocks after all five answers, and never sends or scores the draft',()=>{
  const d=device(new Map(),{reports:[]},false);
  d.visit('#open');
  d.click('mix-start');
  for(let i=0;i<4;i++)d.type(i,'测试 '+i);
  assert.doesNotMatch(d.visit('#open-self'),/open-reference/);
  d.visit('#open-practice');
  d.type(4,'我会这样改写');
  const page=d.visit('#open-self');
  assert.equal(page.match(/<h3>参考答案/g).length,5);
  assert.ok(page.includes('我会这样改写'));
  assert.doesNotMatch(page,/class="open-score"/);
  assert.equal(d.requests.length,0);
  assert.match(d.click('open-skip'),/第 2 \/ 3 题/);
  assert.equal(d.journal.has('logic-open-history-v1'),false);
});

test('a disconnected device keeps the draft and the demo never sends it or saves scores',async()=>{
  const d=device(new Map(),{reports:[]},false);
  d.visit('#open');
  d.click('mix-start');
  for(let i=0;i<5;i++)d.type(i,'不要上传');
  d.click('open-submit');
  assert.match(d.el('dialog').innerHTML,/连接同步/);
  assert.equal(d.requests.length,0);
  const demo=device(d.journal);
  demo.visit('#open');demo.click('open-demo');
  await settle();
  assert.match(demo.view(),/示范点评/);
  assert.deepEqual(demo.requests.filter(r=>r.payload).map(r=>r.payload),[{sample:true}]);
  assert.equal(demo.draft().answers[0],'不要上传');
  assert.doesNotMatch(demo.visit('#open-history'),/open-record/);
});
