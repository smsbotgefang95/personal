// Run with node --test test_ui.cjs and jsdom on the Node module path.
// No native process, network access, local ledgers or persistent storage.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');

const resource = name => readFileSync(join(__dirname, 'Web', name), 'utf8');
const asOf = '2024-03-01T23:30:00-05:00';
const bank = { id:'checking', kind:'cash', institution:'Chase', mask:'1111', name:'Checking',
  calculated:false, business:false, balance:123456, updatedAt:asOf, warning:'' };
const merchant = '<img src=x onerror=alert(1)> Café';
function entry(accountId, date, name, amount, pending = false) {
  return { accountId, date, name, amount, pending, authorizedDate:null, detail:'Transfer' };
}
function snapshot() {
  return { today:'2024-03-01', asOf, issues:[],
    accounts:[
      { ...bank },
      { ...bank, id:'work', mask:'2222', name:'Office', business:true, balance:45678 },
      { ...bank, id:'card', kind:'credit', institution:'Apple Wallet', mask:'', name:'Apple Card',
        calculated:true, balance:-9012, warning:'Wallet update delayed' }
    ],
    transactions:[
      entry('checking', '2024-03-01', merchant, -1799, true),
      entry('work', '2024-02-29', 'Office supplies', -9900, true),
      entry('checking', '2024-02-24', 'Deposit', 54321),
      entry('card', '2024-02-23', 'Apple Card debit', -4500),
      entry('work', '2024-02-01', 'Rebate', 125),
      entry('checking', '2024-01-31', 'Paper', -456)
    ] };
}

function screen(t, data = snapshot()) {
  const { window } = new JSDOM(resource('index.html'), { runScripts:'outside-only' });
  t.after(() => window.close());
  const $ = selector => window.document.querySelector(selector);
  const messages = [];
  window.matchMedia = () => ({ matches:false, addEventListener() {} });
  window.webkit = { messageHandlers:{ compass:{ postMessage:value => messages.push(value) } } };
  const dialog = $('#details');
  dialog.showModal = () => dialog.setAttribute('open', '');
  dialog.close = () => {
    dialog.removeAttribute('open');
    dialog.dispatchEvent(new window.Event('close'));
  };
  window.eval(resource('app.js'));
  assert.deepEqual(messages, ['refresh']);
  if (data) window.receiveCompass(data);
  function set(selector, value) {
    const input = $(selector);
    input.value = value;
    input.dispatchEvent(new window.Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles:true }));
  }
  const names = () => Array.from(window.document.querySelectorAll('#ledger .row .primary'), el => el.textContent);
  return { window, $, messages, set, names };
}

test('provider text stays inert in the list and transaction details', t => {
  const { $ } = screen(t);
  assert.equal($('#ledger .primary').textContent, merchant);
  assert.equal($('#ledger .money').textContent, '−$17.99');
  assert.equal($('#ledger .incoming').textContent, '+$543.21');
  $('#ledger .row').click();
  assert.ok($('#details[open]').textContent.includes(merchant));
  assert.ok($('#details').textContent.includes('−$17.99'));
  assert.equal($('img, [onerror]'), null);
});

test('date ranges use the supplied local day and include leap day and both endpoints', t => {
  const data = snapshot();
  data.transactions.unshift(entry('checking', '2024-03-02', 'Future', 100));
  const { $, set, names } = screen(t, data);
  $('[data-view="all"]').click();
  const firstWeek = [merchant, 'Office supplies', 'Deposit'];
  const firstMonth = [...firstWeek, 'Apple Card debit', 'Rebate'];
  for (const [range, expected] of [
    ['7', firstWeek], ['30', firstMonth], ['month', [merchant]],
    ['previous', firstMonth.slice(1)], ['all', ['Future', ...firstMonth, 'Paper']]
  ]) {
    set('#range', range);
    assert.deepEqual(names(), expected, range);
  }
});

test('search, pending and account filters combine and clear within the selected account', t => {
  const { $, names, set } = screen(t);
  $('[data-view="all"]').click();
  assert.match($('#accounts').textContent, /Business/);
  set('#query', '  SUPPLIES    business ');
  assert.deepEqual(names(), ['Office supplies']);
  assert.match($('#ledger .source').textContent, /Business/);
  set('#query', '');
  $('#pending').click();
  assert.deepEqual(names(), [merchant, 'Office supplies']);
  $('[data-account="work"]').click();
  assert.deepEqual(names(), ['Office supplies']);
  assert.equal($('#balance').textContent, '$456.78');
  set('#query', 'deposit');
  assert.deepEqual(names(), []);
  $('#ledger .action').click();
  assert.deepEqual(names(), ['Office supplies', 'Rebate']);
  $('[data-account="card"]').click();
  assert.match($('[data-account="card"]').textContent, /Calculated/);
  assert.equal($('#balance').textContent, '−$90.12');
  assert.match($('#notice').textContent, /Wallet update delayed/);
  assert.deepEqual(names(), ['Apple Card debit']);
  $('[data-account=""]').click();
  assert.equal(names().length, 6);
  assert.ok($('#balance').hidden);
});

test('privacy hides balances and signed transactions, including detail and reload', t => {
  const { $, window } = screen(t);
  $('[data-account="checking"]').click();
  $('#privacy').click();
  for (const selector of ['#accounts', '#balance', '#ledger']) {
    assert.match($(selector).textContent, /••••/);
    assert.doesNotMatch($(selector).outerHTML, /\$/);
  }
  $('#ledger .row').click();
  assert.match($('#details[open]').textContent, /••••/);
  assert.doesNotMatch($('#details').outerHTML, /\$/);
  $('#closeDialog').click();
  $('#reload').click();
  window.receiveCompass(snapshot());
  assert.doesNotMatch($('#shell').outerHTML, /\$/);
  $('#privacy').click();
  assert.equal($('#balance').textContent, '$1,234.56');
  assert.equal($('#ledger .money').textContent, '−$17.99');
});

test('failed reads can retry and a failed reload keeps the last good data visible', t => {
  const { window, $, messages, names } = screen(t, null);
  assert.equal($('#ledger').getAttribute('aria-busy'), 'true');
  window.compassFailed();
  assert.equal($('#reload').disabled, false);
  assert.match($('#ledger .action').textContent, /Try again/);
  $('#ledger .action').click();
  assert.deepEqual(messages, ['refresh', 'refresh']);
  window.receiveCompass(snapshot());
  $('[data-view="all"]').click();
  $('[data-account="work"]').click();
  $('#reload').click();
  $('#reload').click();
  assert.deepEqual(messages, ['refresh', 'refresh', 'refresh']);
  window.compassFailed();
  assert.deepEqual(names(), ['Office supplies', 'Rebate']);
  assert.equal($('#notice').hidden, false);
  assert.match($('#notice').textContent, /Reload failed/);
  $('#notice').click();
  assert.match($('#details[open]').textContent, /Wallet update delayed/);
  $('#closeDialog').click();
  $('#reload').click();
  const next = snapshot();
  next.accounts = next.accounts.filter(a => a.id !== 'work');
  next.transactions = next.transactions.filter(row => row.accountId !== 'work');
  window.receiveCompass(next);
  assert.equal($('#notice').hidden, true);
  assert.equal($('#balance').hidden, true);
  assert.deepEqual(names(), [merchant, 'Deposit', 'Apple Card debit', 'Paper']);
  assert.equal($('#ledger').getAttribute('aria-busy'), 'false');
});

test('personal opens first, scopes the account list and searches, and keeps Wallet', t => {
  const data = snapshot();
  data.accounts.push({ ...bank, id:'idle', kind:'investment', balance:0, inactive:true });
  const { $, names, set, window } = screen(t, data);
  assert.equal($('#views [aria-pressed="true"]').dataset.view, 'personal');
  assert.equal($('#scopeName').textContent, 'Personal accounts');
  assert.equal($('.total').textContent, '2 accounts');
  assert.equal($('[data-account="work"], [data-account="idle"]'), null);
  assert.deepEqual(names(), [merchant, 'Deposit', 'Apple Card debit', 'Paper']);
  set('#query', 'supplies');
  assert.deepEqual(names(), []);
  $('[data-view="business"]').click();
  assert.equal($('.total').textContent, '1 account');
  assert.deepEqual(names(), ['Office supplies']);
  set('#query', 'office');
  assert.deepEqual(names(), ['Office supplies', 'Rebate']);
  set('#query','');
  assert.equal($('[data-account="checking"], [data-account="card"]'), null);
  $('[data-account="work"]').click();
  $('#privacy').click();
  window.receiveCompass(data);
  assert.equal($('#views [aria-pressed="true"]').dataset.view, 'business');
  assert.equal($('#balance').textContent, '••••');
  $('[data-view="all"]').click();
  assert.equal($('#balance').hidden, true);
  assert.equal($('.total').textContent, '4 accounts');
  assert.equal(names().length, 6);
  assert.doesNotMatch($('#shell').outerHTML, /\$/);
  assert.match($('#accounts').textContent, /Inactive/);
  $('[data-account="idle"]').click();
  assert.deepEqual(names(), []);
  $('#ledger .action').click();
  assert.equal(names().length, 6);
  $('[data-view="personal"]').click();
  assert.equal($('#balance').hidden, true);
  assert.equal(names().length, 4);
});

test('reload clears an out-of-view selection and never leaks another group into an empty view', t => {
  const { $, window, names } = screen(t);
  $('[data-account="checking"]').click();
  const data = snapshot();
  data.accounts[0].business = true;
  window.receiveCompass(data);
  assert.equal($('#balance').hidden, true);
  assert.deepEqual(names(), ['Apple Card debit']);
  data.accounts = data.accounts.filter(a => a.business);
  window.receiveCompass(data);
  assert.deepEqual(names(), []);
  assert.equal($('#ledger h2').textContent, 'No personal accounts');
  $('#ledger .action').click();
  assert.equal($('#scopeName').textContent, 'All accounts');
  assert.equal(names().length, 5);
});

function editable() {
  const data = snapshot();
  data.reviewsAvailable = true;
  data.catalog = {
    categories:[
      {id:'a',name:'Other',group:'Travel',disabled:false},
      {id:'b',name:'Other',group:'Personal',disabled:false},
      {id:'c',name:'Hidden',group:'Old',disabled:true}
    ],
    tags:[{id:'t',name:'Trip <img>'},{id:'u',name:'Work'}]
  };
  data.transactions.forEach((row,i) => Object.assign(row,{id:String(i),revision:'initial',review:null}));
  return data;
}

test('review uses stable IDs, preserves notes, and filters within the current scope', t => {
  const data = editable(), { $, set, names, window, messages } = screen(t,data);
  $('#pending').click();
  $('#ledger .row').click();
  assert.equal($('#saveReview'),null);
  $('#closeDialog').click();
  $('#needsReview').click();
  assert.deepEqual(names(),['Deposit','Apple Card debit','Paper']);
  $('#ledger .row').click();
  assert.equal($('#category').options.length,3);
  assert.equal($('#category').hidden,false);
  assert.equal($('#category').options[1].textContent,'Other · Travel');
  assert.equal($('#category').options[2].textContent,'Other · Personal');
  set('#category','b');
  set('#tag','t');
  set('#tag','u');
  $('.chip').click();
  set('#tag','t');
  const note = 'Receipt\n  <img onerror=alert()> 🍎';
  set('#reviewNote',note);
  $('#reviewed').click();
  $('#tax').click();
  window.requestCompassRefresh();
  assert.deepEqual(messages,['refresh']);
  $('#saveReview').click();
  $('#saveReview').click();
  assert.equal(messages.length,2);
  assert.ok($('#editor').disabled);
  const saved = JSON.parse(JSON.stringify(messages[1]));
  assert.deepEqual(saved,{action:'saveReview',id:'2',revision:'initial',review:{
    categoryId:'b',tagIds:['u','t'],note,reviewed:true,tax:true,splits:[]
  }});
  data.transactions[2].review = saved.review;
  window.receiveCompass(data);
  assert.deepEqual(names(),['Apple Card debit','Paper']);
  $('#needsReview').click();
  set('#query','receipt trip tax-related other');
  assert.deepEqual(names(),['Deposit']);
  assert.ok($('.checked'));
  $('#ledger .row').click();
  assert.equal($('#reviewNote').value,note);
  assert.equal($('#category').value,'b');
  assert.equal($('img,[onerror]'),null);
  assert.ok($('#reviewed').checked && $('#tax').checked);
});

test('split editor validates cents, sums and categories and leaves one source posting', t => {
  const data = editable();
  const { $, set, window, messages, names } = screen(t,data);
  set('#query','paper');
  $('.row').click();
  set('#category','a');
  $('#split').click();
  assert.equal($('#category').hidden,true);
  assert.equal($('.part select').value,'a');
  set('.part .splitAmount','1.01');
  set('.part textarea','Special receipt');
  set('.part:last-child .splitAmount','3.55');
  $('#saveReview').click();
  assert.equal($('#reviewError').hidden,false);
  set('.part:last-child select','b');
  for (const wrong of ['3.54','-3.55','3.550','3e2','0','']) {
    set('.part:last-child .splitAmount',wrong);
    $('#saveReview').click();
    assert.equal(messages.length,1);
  }
  $('.allocations .link').click();
  assert.equal($('.part:last-child .splitAmount').value,'3.55');
  $('.part:nth-child(2) .removePart').click();
  set('.part:last-child select','b');
  $('#saveReview').click();
  const saved = JSON.parse(JSON.stringify(messages[1].review));
  assert.equal(saved.categoryId,'');
  assert.deepEqual(saved.splits,[{categoryId:'a',amount:-101,note:'Special receipt'},{categoryId:'b',amount:-355}]);
  data.transactions[5].review = saved;
  window.receiveCompass(data);
  set('#query','travel special');
  assert.deepEqual(names(),['Paper']);
  $('.row').click();
  assert.equal($('.part:last-child select').value,'b');
  assert.equal($('.part textarea').value,'Special receipt');
  assert.equal($('.remaining').textContent,'Total matches');
  $('#closeDialog').click();
  $('#privacy').click();
  $('.row').click();
  assert.equal($('.splitAmount'),null);
  assert.doesNotMatch($('#details').textContent,/\$|3\.55/);
});

test('corrected posting needs review and cannot resave the previous split amounts', t => {
  const data = editable();
  Object.assign(data.transactions[2], {reviewChanged:true,
    previousSplits:[{categoryId:'a',amount:100},{categoryId:'b',amount:200}],
    review:{categoryId:'',tagIds:[],splits:[],note:'Check',reviewed:false,tax:false}});
  const { $,messages } = screen(t,data);
  $('#needsReview').click();
  $('.row').click();
  assert.match($('#details').textContent,/posted amount changed/);
  assert.equal($('#reviewed').checked,false);
  assert.equal($('.part .splitAmount').value,'1.00');
  $('#saveReview').click();
  assert.equal(messages.length,1);
});

test('an unsuccessful save leaves the draft intact and closing requires explicit discard', t => {
  const { $, set, window, messages } = screen(t,editable());
  $('#needsReview').click();
  $('.row').click();
  set('#reviewNote','keep this');
  $('#saveReview').click();
  $('#closeDialog').click();
  assert.ok($('#details').open);
  window.reviewFailed('stale');
  assert.match($('#reviewError').textContent,/changed/);
  assert.equal($('#reviewNote').value,'keep this');
  assert.equal($('#editor').disabled,false);
  $('#closeDialog').click();
  assert.equal($('#discard').hidden,false);
  $('#discard .link').click();
  assert.equal($('#reviewNote').value,'keep this');
  $('#closeDialog').click();
  $('#discard .drop').click();
  assert.equal($('#details').open,false);
  window.requestCompassRefresh();
  $('.row').click();
  assert.equal($('#details').open,false);
  assert.equal(messages.length,3);
});

test('Amazon product search, text safety and original order action', t => {
  const data = snapshot();
  const amazon = {id:'111-2222222-3333333',items:['Coffee <img src=x>', 'Tea']};
  data.transactions.push({...entry('checking','2024-02-23','AMZN',-1500),amazon});
  const { $, set, messages } = screen(t,data);
  set('#query','coffee');
  assert.match($('#ledger .primary').textContent,/Coffee/);
  $('#ledger .row').click();
  assert.equal($('.amazonOrder img'),null);
  $('.orderLink').click();
  assert.equal(messages.at(-1).amazonOrder,amazon.id);
});

test('Amazon US detail page reader', t => {
  const {window} = new JSDOM('<body>Order placed <span>March 5, 2026</span> 111-2222222-3333333 <div>Grand Total:</div><div>$1,234.56</div> Visa ending in 1234 <div class="shipment"><a href="/dp/123">Coffee</a></div><nav><a href="/dp/456">Other</a></nav>',{runScripts:'outside-only'});
  t.after(()=>window.close());
  const parse = window.eval(readFileSync(join(__dirname,'AmazonSync/orders.js'),'utf8')+'\nparseOrder');
  const order = parse(window.document,'111-2222222-3333333');
  assert.equal(order.cents,123456);
  assert.equal(order.date,'2026-03-05');
  assert.equal(order.items.join(''),'Coffee');
  window.document.body.append(' Visa ending in 5432');
  assert.equal(parse(window.document,order.id),undefined);
});

test('history sync deduplicates orders and sends only order fields to the local host', async t => {
  const id = '111-2222222-3333333';
  const link = '<a href="/gp/your-account/order-details?orderID='+id+'">Details</a>';
  const {window} = new JSDOM(link+link,{url:'https://www.amazon.com/your-orders/orders',runScripts:'outside-only'});
  t.after(()=>window.close());
  let calls=0, saved;
  window.fetch = async url => {
    calls++;
    return {url,ok:true,text:async()=>'<html><body>Order placed March 5, 2026 '+id+' Grand Total: $10.00 Visa ending in 1234 <div class="shipment"><a href="/dp/123">Coffee</a></div><script>ending in 5678</script></body></html>'};
  };
  const sync = window.eval(readFileSync(join(__dirname,'AmazonSync/orders.js'),'utf8')+'\nsyncOrders');
  window.chrome = {runtime:{sendMessage:rows=>{saved=JSON.parse(JSON.stringify(rows))}}};
  await sync();
  assert.equal(calls,1);
  assert.deepEqual(saved,[{id,date:'2026-03-05',items:['Coffee'],mask:'1234',cents:1000}]);
});

test('masked Prime Visa on Amazon order details excludes unrelated products and ambiguous cards', t => {
  const {window} = new JSDOM('<body>Order placed April 15, 2026 111-2222222-3333333 Payment method Prime Visa <span>••••</span> 9876 Grand Total: $23.78 <a href="/dp/123?ref_=ppx_yo_dt_b_asin_title_o00_s00">Puzzle</a><a href="/dp/234">Suggestion</a>',{runScripts:'outside-only'});
  t.after(()=>window.close());
  const parse = window.eval(readFileSync(join(__dirname,'AmazonSync/orders.js'),'utf8')+'\nparseOrder');
  const order = parse(window.document,'111-2222222-3333333');
  assert.equal(order.mask,'9876');
  assert.equal(order.items.join(''),'Puzzle');
  window.document.body.append(' Mastercard **** 5432');
  assert.equal(parse(window.document,order.id),undefined);
});

test('Amazon worker sends an array over the native port and reports receiver errors', async () => {
  for (const failure of ['', 'Specified native messaging host not found.', 'Order batch rejected']) {
    let handler, receive, disconnect, badge;
    const rows = [{id:'111-2222222-3333333'}];
    const chrome = {
      action:{onClicked:{addListener(){}},setBadgeText:({text})=>{badge=text},setTitle(){}},
      runtime:{onMessage:{addListener:fn=>{handler=fn}},lastError:{message:failure},
        connectNative:name=>{
          assert.equal(name,'com.homehomehooray.amazon');
          return {onMessage:{addListener:fn=>{receive=fn}},onDisconnect:{addListener:fn=>{disconnect=fn}},
            disconnect(){},postMessage(data){
              assert.equal(data,rows);
              if (failure.includes('not found')) disconnect();
              else receive(failure ? {error:true} : {saved:1});
            }};
        }}
    };
    require('node:vm').runInNewContext(readFileSync(join(__dirname,'AmazonSync/worker.js'),'utf8'),{chrome});
    await new Promise(resolve=>handler(rows,{origin:'https://www.amazon.com',tab:{id:1},frameId:0},resolve));
    assert.equal(badge,!failure?'1':failure.includes('not found')?'HOST':'DATA');
  }
});

test('Amazon history extracts year choices, unique orders and the next offset without loading page scripts',t=>{
  const {window:w}=new JSDOM('',{runScripts:'outside-only'});
  t.after(()=>w.close());
  w.chrome={runtime:{onMessage:{addListener(){}}}};
  const parse=w.eval(readFileSync(join(__dirname,'AmazonSync/parser.js'),'utf8')+'\nextract');
  const link='<a href="/gp/your-account/order-details?orderID=111-2222222-3333333">Details</a>';
  const result=parse({html:'<option value="year-2024">2024</option><span class="num-orders">131 orders</span>'+link+link+
    '<div class="a-last"><a href="?startIndex=10">Next</a></div>'});
  assert.equal(result.next,10);
  assert.equal(result.ids.length,1);
  assert.equal(result.count,131);
  assert.equal(parse({html:'<span>131 orders</span> placed in 2026'+link}).count,131);
  assert.equal(result.years[0],2024);
  assert.equal(parse({html:'Check the box to continue'}).error,'AUTH');
});

test('Amazon history checkpoints, switches years, skips duplicates, and checks future purchases',async()=>{
  const saved=[],pages=[],writes=[];
  const ctx={chrome:{alarms:{get:async()=>true,onAlarm:{addListener(){}}},runtime:{onInstalled:{addListener(){}},onStartup:{addListener(){}}},
    storage:{local:{set:async v=>writes.push(structuredClone(v))}}},
    setTimeout:fn=>fn(),TextEncoder,crypto:require('node:crypto').webcrypto,
    sendOrders:async rows=>{saved.push(rows[0].id);return {saved:1}}};
  const scan=require('node:vm').runInNewContext(readFileSync(join(__dirname,'AmazonSync/schedule.js'),'utf8')+'\nscan',ctx);
  ctx.status=async()=>{};
  ctx.readPage=async(path,id)=>id ? {order:{id}} : pages.shift();
  const state={saved:{},skipped:{},due:Date.now()+100000,history:{year:2026,offset:0}};
  pages.push({ids:['a'],years:[2026,2025],count:11,next:null},{ids:['a','b'],next:null},{ids:['c'],next:null});
  await scan(state);
  assert.equal(state.history.offset,10);
  await scan(state);
  assert.equal(state.history.year,2025);
  await scan(state);
  assert.equal(state.done,true);
  state.due=0;
  pages.push({ids:['d','a'],next:null});
  await scan(state);
  assert.deepEqual(saved,['a','b','c','d']);
  assert.ok(state.due>Date.now());
  assert.ok(writes.length>=8);
  state.due=0;
  pages.push({ids:['d'],next:0});
  await assert.rejects(scan(state),/PAGE/);
});

test('order archive distinguishes zero totals, missing cards and missing titles',t=>{
  const {window:w}=new JSDOM('<body>Order placed March 2, 2026 111-2222222-3333333 Gift Card Amount Grand Total: $0.00',{runScripts:'outside-only'});
  t.after(()=>w.close());
  const parse=w.eval(readFileSync(join(__dirname,'AmazonSync/orders.js'),'utf8')+'\nparseOrder');
  const row=parse(w.document,'111-2222222-3333333',true);
  assert.deepEqual([...row.flags],['gift','zero','noCard','title']);
  assert.equal(row.mask,null);
  assert.equal(row.cents,0);
  assert.equal(parse(w.document,'111-2222222-3333334',true),undefined);
});

test('retry only the skipped order and retain original cursor',async()=>{
  const writes=[],sent=[];
  const ctx={chrome:{alarms:{get:async()=>true,onAlarm:{addListener(){}}},runtime:{onInstalled:{addListener(){}},onStartup:{addListener(){}}},
    storage:{local:{set:async v=>writes.push(structuredClone(v))}}},
    setTimeout:fn=>fn(),TextEncoder,crypto:require('node:crypto').webcrypto,
    sendOrders:async rows=>{sent.push(rows[0].id);return {saved:1}}};
  const {scan,fingerprint}=require('node:vm').runInNewContext(readFileSync(join(__dirname,'AmazonSync/schedule.js'),'utf8')+'\n({scan,fingerprint})',ctx);
  ctx.status=async()=>{};
  ctx.readPage=async(path,id)=>id ? {order:{id}} : {ids:['a','b'],next:null};
  const key=await fingerprint('a');
  const state={saved:{},skipped:{[key]:1},history:{year:2026,offset:50},recovery:[{year:2025,offset:0}]};
  await scan(state);
  assert.deepEqual(sent,['a']);
  assert.equal(state.history.offset,50);
  assert.equal(state.saved[key],true);
  assert.equal(Object.keys(state.skipped).length,0);
});

test('Monarch child tags are searchable and visible with original parent category',t=>{
  const data=snapshot();
  data.transactions.push({...entry('checking','2024-02-23','Amazon',-500),initialReview:{},
    sourceCategory:'Original',sourceParts:[{category:'Home',tags:['ExampleChildTag'],note:'child note',reviewed:true,amount:-200}]});
  const {$,set}=screen(t,data);
  set('#query','ExampleChildTag');
  $('#ledger .row').click();
  assert.match($('#detailBody').textContent,/Original categoryOriginal/);
  assert.match($('#detailBody').textContent,/ExampleChildTag/);
  assert.match($('#detailBody').textContent,/child note/);
});
