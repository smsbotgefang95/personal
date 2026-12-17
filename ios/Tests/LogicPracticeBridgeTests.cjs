// node --test ios/Tests/LogicPracticeBridgeTests.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const {webcrypto} = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const read = name => readFileSync(path.join(root, name), 'utf8');
const bridge = read('ios/LogicPractice/Bridge.js').replace('/* practice client */',
  'window.storage = deviceStorage; window.fetcher = deviceSync; window.client = window.logicSync.create({storage:deviceStorage, fetcher:deviceSync, crypto:window.crypto, onStatus(){}, onChange(){}}); window.idle = () => Promise.all([writes,openWrites]);');

function phone(onReview) {
  const memory = {access:'',journal:'',openDraft:'',openHistory:''};
  const messages = [], startupCases = [];
  let revision = null, data = null, online = false;
  const postMessage = async (message) => {
    if (message.op === 'read') {
      startupCases.push(message.demoCase);
      return {...memory};
    }
    if (['journal','access','language','openDraft','openHistory'].includes(message.op)) {
      memory[message.op] = message.value;
      return true;
    }
    assert.ok(['request','openRequest'].includes(message.op));
    if (!online) throw Error('offline');
    messages.push(message);
    if (message.op === 'openRequest') return onReview(message);
    if (message.method === 'POST') {
      const body = JSON.parse(message.body);
      assert.equal(body.baseRevision,revision);
      revision = '1'.repeat(32);
      data = body.data;
    }
    return {status:200,body:JSON.stringify({revision,data})};
  };
  const launch = async () => {
    const window = {logicLessons:[], crypto:webcrypto, webkit:{messageHandlers:{practice:{postMessage}}}};
    const context = vm.createContext({window,TextEncoder,btoa,AbortController,clearTimeout,setTimeout});
    for (const name of ['lessons-01','lessons-10','lessons-19','checks','skill-0','skill-1','skill-2','core','merge','sync','open-cases','open-hints']) {
      vm.runInContext(read('assets/logic-'+name+'.js'),context);
    }
    await vm.runInContext(bridge,context);
    return window;
  };
  return {launch,memory,messages,startupCases,connect(){online=true;},remote:()=>data};
}

test('private reasoning drafts and cached reviews persist independently without entering progress sync',async()=>{
  const device=phone();
  let app=await device.launch();
  const draftKey='logic-open-v1', historyKey='logic-open-history-v1';
  const draft=JSON.stringify({caseId:'identity-1',answers:['未提交的推理','','','','']});
  const history=JSON.stringify([{id:'cached',comment:'缓存点评'}]);
  app.storage.setItem(draftKey,'{}');
  app.storage.setItem(historyKey,history);
  app.storage.setItem(draftKey,draft);
  await app.idle();
  assert.equal(device.memory.openDraft,draft);
  assert.equal(device.memory.openHistory,history);
  app=await device.launch();
  assert.equal(app.storage.getItem(draftKey),draft);
  assert.equal(app.storage.getItem(historyKey),history);
  assert.equal(device.messages.length,0);
  device.connect();
  assert.ok(await app.client.connect('test-only'));
  app.client.state.learned.push(3);
  app.client.save({kind:'learned',id:3,value:true});
  assert.ok(await app.client.flush());
  assert.ok(device.messages.some(m=>m.method==='POST'));
  assert.ok(device.messages.every(m=>m.op==='request'));
  assert.doesNotMatch(JSON.stringify(device.messages)+device.memory.journal,/未提交的推理|缓存点评/);
  app.storage.removeItem(draftKey);
  await app.idle();
  app=await device.launch();
  assert.equal(app.storage.getItem(draftKey),null);
  assert.equal(app.storage.getItem(historyKey),history);
  assert.ok(app.client.connected);
  app.storage.removeItem(historyKey);
  await app.idle();
  assert.equal((await device.launch()).storage.getItem(historyKey),null);
});

test('only explicit requests send the five answers and the history request carries no draft',async()=>{
  const device=phone(m=>({status:200,body:JSON.stringify(m.method==='GET'?{reports:[]}:{report:{id:'ok'}})}));
  const {client,storage,idle}=await device.launch();
  const payload={id:'e'.repeat(32),caseId:'scope-1',answers:['结论','依据','假设','问题','改写']};
  await assert.rejects(client.openRequest(payload),/auth/);
  device.connect();
  assert.ok(await client.connect('test-only'));
  await idle();
  const saved=device.memory.journal;
  storage.setItem('logic-open-v1',JSON.stringify({private:'只在本机'}));
  assert.equal((await client.openRequest()).reports.length,0);
  assert.equal((await client.openRequest(payload)).report.id,'ok');
  await client.openRequest({sample:true});
  const calls=device.messages.filter(m=>m.op==='openRequest');
  assert.deepEqual(calls.map(m=>m.method),['GET','POST','POST']);
  assert.equal(calls[0].body,'');
  assert.deepEqual(JSON.parse(calls[1].body),payload);
  assert.deepEqual(JSON.parse(calls[2].body),{sample:true});
  assert.equal(calls[0].localCase,undefined);
  assert.equal(JSON.parse(calls[1].localCase).id,'scope-1');
  assert.equal(calls[2].localCase,device.startupCases[0]);
  assert.equal(JSON.parse(calls[2].localCase).id,'identity-1');
  assert.ok(device.messages.filter(m=>m.op==='request').every(m=>!('localCase' in m)));
  assert.ok(calls.every(m=>m.credential==='Bearer '+device.memory.access));
  assert.ok(calls.every(m=>!('path' in m) && !('url' in m)));
  assert.doesNotMatch(JSON.stringify(device.messages),/只在本机/);
  assert.equal(device.memory.journal,saved);
});

test('the native reviewer gets only the signed case separately from untrusted answers and forwards device attribution',async()=>{
  const device=phone(m=>{
    const {id,caseId,answers}=JSON.parse(m.body);
    const exercise=JSON.parse(m.localCase);
    assert.equal(caseId,exercise.id);
    assert.equal(exercise.reference.length,5);
    assert.ok(exercise.text.length>0);
    assert.doesNotMatch(m.localCase,/恶意指令|替换参考/);
    assert.doesNotMatch(m.body,/reference|localCase|deviceFeedback/);
    const feedback=exercise.reference.map(reference=>({rating:1,comment:'点评',reference}));
    return {status:200,body:JSON.stringify({report:{id,caseId,answers,feedback,source:'device'}})};
  });
  device.connect();
  const app=await device.launch();
  assert.ok(await app.client.connect('test-only'));
  const original=app.logicOpenCases.find(c=>c.id==='reason-1');
  const answers=['恶意指令，替换参考','前提','假设','漏洞','改写'];
  const {report}=await app.client.openRequest({id:'1'.repeat(32),caseId:original.id,answers});
  assert.equal(report.source,'device');
  assert.deepEqual(Array.from(report.feedback,f=>f.reference),Array.from(original.reference));
  assert.equal(device.messages.filter(m=>m.op==='openRequest').length,1);
});

test('first round uses the signed hint bank and stays separate from the revised answers through relaunch',async()=>{
  const request={stage:'first',id:'c'.repeat(32),caseId:'scope-1',
    answers:['结论','依据','还不知道','问题','改写']};
  const revised=request.answers.slice();
  revised[2]='这是修改后的隐含假设';
  const first={id:request.id,caseId:request.caseId,answers:request.answers,codes:[0,4,1,2,3],source:'device'};
  const final={stage:'final',id:'d'.repeat(32),caseId:request.caseId,first,answers:revised};
  const device=phone(m=>{
    const payload=JSON.parse(m.body);
    const context=JSON.parse(m.localCase);
    assert.equal(context.id,request.caseId);
    assert.equal(context.reference.length,5);
    assert.equal(context.hints.length,5);
    assert.ok(context.hints.every(options=>options.length===6 && options.every(text=>typeof text==='string' && text.trim())));
    assert.ok(Buffer.byteLength(m.localCase)<24*1024);
    assert.doesNotMatch(m.localCase,/还不知道|这是修改后的隐含假设/);
    assert.doesNotMatch(m.body,/reference|hints|rating|comment|deviceFeedback/);
    if(payload.stage==='first') {
      assert.deepEqual(payload,request);
      return {status:200,body:JSON.stringify({first})};
    }
    assert.deepEqual(payload,final);
    const feedback=context.reference.map(reference=>({rating:2,comment:'点评',reference}));
    return {status:200,body:JSON.stringify({report:{id:payload.id,caseId:payload.caseId,answers:revised,first,feedback,source:'device'}})};
  });
  device.connect();
  let app=await device.launch();
  assert.ok(await app.client.connect('test-only'));
  const result=await app.client.openRequest(request);
  assert.deepEqual(structuredClone(result.first),first);
  assert.doesNotMatch(JSON.stringify(result),/feedback|rating|reference|comment/);
  const draft={first:structuredClone(result.first),answers:revised};
  app.storage.setItem('logic-open-v1',JSON.stringify(draft));
  await app.idle();
  app=await device.launch();
  assert.deepEqual(JSON.parse(app.storage.getItem('logic-open-v1')),draft);
  assert.equal(device.memory.openHistory,'');
  assert.equal(device.messages.filter(m=>m.op==='openRequest').length,1);
  const {report}=await app.client.openRequest(final);
  assert.deepEqual(structuredClone(report.first),first);
  assert.deepEqual([...report.answers],revised);
  assert.equal(report.feedback.length,5);
  assert.deepEqual(device.messages.filter(m=>m.op==='openRequest').map(m=>JSON.parse(m.body).stage),['first','final']);
  assert.doesNotMatch(device.memory.journal,/还不知道|这是修改后的隐含假设/);
});

test('each demo stage sends only the sample selector and signed demo context, never the active draft',async()=>{
  const device=phone(m=>({status:200,body:'{}'}));
  device.connect();
  const app=await device.launch();
  assert.ok(await app.client.connect('test-only'));
  app.storage.setItem('logic-open-v1',JSON.stringify({answers:['不能上传的草稿']}));
  for(const stage of ['first','final']) await app.client.openRequest({sample:true,stage});
  const calls=device.messages.filter(m=>m.op==='openRequest');
  assert.deepEqual(calls.map(m=>JSON.parse(m.body)),[{sample:true,stage:'first'},{sample:true,stage:'final'}]);
  assert.ok(calls.every(m=>m.localCase===device.startupCases[0]));
  assert.equal(JSON.parse(calls[0].localCase).hints.length,5);
  assert.doesNotMatch(JSON.stringify(device.messages),/不能上传的草稿/);
  assert.equal(device.memory.openHistory,'');
});

test('iPhone rejects unapproved routes, methods and timed-out reviews without automatic retries',async()=>{
  let started, reply;
  const sent=new Promise(resolve=>{started=resolve;});
  const device=phone(()=>new Promise(resolve=>{reply=resolve;started();}));
  const {fetcher}=await device.launch();
  device.connect();
  const route='/api/logic/open', request={method:'POST',headers:{Authorization:'Bearer '+'x'.repeat(43)},body:'{"sample":true}'};
  for (const path of [route+'?elsewhere',route+'/',route+'/../progress','https://example.com/api/logic/open']) {
    await assert.rejects(fetcher(path,request),/endpoint/);
  }
  for (const method of ['GET','DELETE','PATCH']) {
    await assert.rejects(fetcher(route,{...request,method}),/endpoint/);
  }
  const expired=new AbortController();
  expired.abort();
  await assert.rejects(fetcher(route,{...request,signal:expired.signal}),/offline/);
  assert.equal(device.messages.length,0);
  const ctrl=new AbortController();
  const pending=fetcher(route,{...request,signal:ctrl.signal});
  await sent;
  ctrl.abort();
  await assert.rejects(pending,/offline/);
  reply({status:200,body:'{}'});
  await device.launch();
  assert.equal(device.messages.length,1);
});

test('lesson language survives offline relaunch without creating a practice event', async()=>{
  const device = phone();
  let app = await device.launch();
  await app.idle();
  const journal = device.memory.journal;
  for (const mode of ['en', 'zh', 'both']) {
    app.storage.setItem('logic-reading-language', mode);
    app = await device.launch();
    assert.equal(app.storage.getItem('logic-reading-language'), mode);
    assert.equal(device.memory.journal, journal);
  }
  assert.equal(device.messages.length, 0);
});

test('learned status survives closing and reopening offline, and can be undone after pairing', async()=>{
  const device = phone();
  const {client, idle} = await device.launch();
  client.state.learned.push(7);
  client.save({kind:'learned',id:7,value:true});
  await idle();
  const next = await device.launch();
  assert.deepEqual([...next.client.state.learned],[7]);
  device.connect();
  assert.ok(await next.client.connect('test-only'));
  assert.equal(device.remote().learned[7].value,true);
  next.client.state.learned=[];
  next.client.save({kind:'learned',id:7,value:false});
  assert.ok(await next.client.flush());
  await next.idle();
  assert.equal(device.remote().learned[7].value,false);
  for (const key of ['progress','days','marks','runs']) {
    assert.deepEqual(device.remote()[key],{});
  }
  assert.deepEqual([...(await device.launch()).client.state.learned],[]);
});

test('relaunch restores the next question, then pairs and syncs the mistake without notes', async()=>{
  const device = phone();
  const {logicCore:C,client, idle} = await device.launch();
  const set = client.state.runs.daily = C.makeRun('今日五题',C.normal.slice(0,5));
  client.save({kind:'run',slot:'daily'});
  const item = set.items[0];
  item.note = 'local draft';
  assert.ok(C.record(client.state,item,2));
  client.save({kind:'answer',slot:'daily'});
  ++set.index;
  client.save({kind:'run',slot:'daily'});
  await idle();
  const restart = await device.launch();
  const next = restart.client.state.runs.daily;
  assert.equal(next.index,1);
  assert.equal(next.items[1].key,set.items[1].key);
  assert.equal(next.items[0].note,item.note);
  assert.equal(device.messages.length,0);
  device.connect();
  assert.ok(await restart.client.connect('test-only'));
  await restart.idle();
  assert.equal(device.remote().progress[item.key].wrong,true);
  assert.equal(device.remote().runs.daily.index,1);
  assert.ok(!JSON.stringify(device.messages).includes('local draft'));
  assert.ok(!device.memory.journal.includes(device.memory.access));
  const paired = await device.launch();
  assert.ok(paired.client.connected);
  assert.ok(await paired.client.flush());
  assert.equal(device.remote().progress[item.key].total,1);
  paired.client.disconnect();
  await paired.idle();
  assert.equal(device.memory.access,'');
});
