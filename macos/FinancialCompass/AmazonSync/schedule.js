'use strict';
const base = 'https://www.amazon.com';
const interval = 6 * 3600000;
let active = false;

async function readPage(path,id) {
  const res = await fetch(base + path, {credentials:'include',cache:'no-store',signal:AbortSignal.timeout(24000)});
  const url = new URL(res.url);
  if (url.origin !== base || /checkpoint|signin|captcha|challenge/i.test(url.pathname)) throw Error('AUTH');
  if (!res.ok) throw Error('WAIT');
  const html = await res.text();
  if (!await chrome.offscreen.hasDocument()) {
    await chrome.offscreen.createDocument({url:'parser.html',reasons:['DOM_PARSER'],justification:'Read Amazon order fields from inert HTML locally.'});
  }
  const data = await chrome.runtime.sendMessage({target:'parser',html,id});
  if (!data || data.error) throw Error(data?.error || 'PAGE');
  return data;
}

async function fingerprint(id) {
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

async function status(text,title) {
  await chrome.action.setBadgeText({text});
  await chrome.action.setTitle({title});
}

async function scan(state) {
  const now = Date.now();
  const retry = state.recovery?.[0];
  const recent = !retry && (state.recent || now >= state.due);
  if (!retry && !recent && state.done) return;
  const cursor = retry || (recent ? (state.recent || {offset:0}) : state.history);
  const year = cursor.year || new Date().getFullYear();
  const url = '/your-orders/orders?timeFilter=' + (recent ? 'months-3' : 'year-'+year) + '&startIndex='+cursor.offset;
  const page = await readPage(url);
  if (!retry && !recent && !state.years) {
    if (!page.years.length) throw Error('YEAR');
    state.years = page.years.filter(y=>y<year);
  }
  // Some Your Orders layouts omit the Next link in the server HTML.
  if (page.count != null) {
    page.next = cursor.offset + 10 < page.count ? cursor.offset + 10 : null;
  } else if (page.next == null && page.ids.length >= 9) {
    page.next = cursor.offset + 10;
  }
  const signature = await fingerprint(page.ids.join(','));
  if (cursor.previous === signature) throw Error('PAGE');
  let known = 0;
  for (const id of page.ids) {
    const key = await fingerprint(id);
    if (state.saved[key]) { known++; continue; }
    if (retry && !state.skipped[key]) continue;
    if (!retry && state.skipped[key] && (!recent || now-state.skipped[key]<7*86400000)) continue;
    await new Promise(resolve=>setTimeout(resolve,3500));
    const {order} = await readPage('/gp/your-account/order-details?orderID='+id,id);
    if (order) {
      if (!(await sendOrders([order])).saved) throw Error('SAVE');
      state.saved[key] = true;
      delete state.skipped[key];
    } else state.skipped[key] = now;
    await chrome.storage.local.set({state});
  }
  if (page.next !== null && (!Number.isSafeInteger(page.next) || page.next <= cursor.offset)) throw Error('PAGE');
  if (page.next === null && page.count > cursor.offset + 10) throw Error('PAGE');
  if (retry) {
    state.recovery.shift();
    if (!Object.keys(state.skipped).length) state.recovery = [];
  } else if (recent) {
    state.recent = page.next && known < page.ids.length ? {offset:page.next,previous:signature} : null;
    state.due = now + interval;
  } else if (page.next) {
    state.history = {year,offset:page.next,previous:signature};
  } else if (state.years.length) {
    state.history = {year:state.years.shift(),offset:0};
  } else state.done = true;
  state.paused = false;
  state.last = Date.now();
  await chrome.storage.local.set({state});
  const count = Object.keys(state.saved).length;
  await status(state.done ? 'OK' : String(count), count+' saved · '+Object.keys(state.skipped).length+
    ' unsupported · '+(state.done ? 'History checked' : 'Scanning '+state.history.year)+' · '+new Date().toLocaleString());
}

async function launch(manual=false) {
  if (active) return;
  active=true;
  try {
    const {state={saved:{},skipped:{},history:{year:new Date().getFullYear(),offset:0},due:Date.now()+interval}} =
      await chrome.storage.local.get('state');
    if (!state.paginationV2) {
      Object.assign(state,{paginationV2:true,history:{year:new Date().getFullYear(),offset:0},
        done:false,years:null,recent:null,paused:false});
      await chrome.storage.local.set({state});
    }
    // Older versions stored only fingerprints, so revisit history listings
    // and request details exclusively for unresolved identifiers.
    if (!state.recovery) {
      state.recovery = [];
      if (Object.keys(state.skipped).length) {
        for (let year=new Date().getFullYear(); year>=state.history.year; year--) {
          const end = year===state.history.year ? state.history.offset : 0;
          for (let offset=0; offset<=end; offset+=10) state.recovery.push({year,offset});
        }
        // Earlier clients also sampled the previous year's first page.
        state.recovery.push({year:state.history.year-1,offset:0});
      }
      await chrome.storage.local.set({state});
    }
    if (state.paused && !manual) return;
    if (manual) {
      if (state.done) state.due=0;
      state.paused=false;
    }
    if (!state.recovery.length && state.done && !state.recent && Date.now()<state.due) return;
    try {
      await status('…','Checking Amazon orders');
      if (state.recovery.length) {
        while (state.recovery.length) {
          await scan(state);
          if (state.recovery.length) await new Promise(resolve=>setTimeout(resolve,3500));
        }
      } else await scan(state);
    } catch (error) {
      const code = ['AUTH','YEAR','PAGE','SAVE','WAIT'].includes(error.message) ? error.message : 'WAIT';
      state.paused = code !== 'WAIT';
      await chrome.storage.local.set({state});
      await status(code, code==='AUTH' ? 'Open Your Orders, complete Amazon verification, then revisit Your Orders.' :
        'Amazon Sync: '+code+'. Progress saved. Visit Your Orders to retry.');
    }
  } finally {
    active=false;
    if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument();
  }
}

async function ensureSchedule() {
  if (!await chrome.alarms.get('amazon')) await chrome.alarms.create('amazon',{periodInMinutes:5});
}
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='amazon') launch();});
chrome.runtime.onInstalled.addListener(()=>launch());
chrome.runtime.onStartup.addListener(()=>launch());
ensureSchedule();
