// One local transaction keeps the displayed state and its unsent changes together.
// The server sees the projection from logic-merge.js, never the local storage record.
(() => {
  const storeKey = 'personal.logic.v1';
  const accessKey = 'personal.logic.access.v1';
  const endpoint = '/api/logic/progress';
  const merge = window.logicMerge;

  async function derive(input, crypto) {
    if (/^logic1_[A-Za-z0-9_-]{43}$/.test(input)) return input.slice(7);
    const bytes = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', bytes.encode(input),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const signature = await crypto.subtle.sign('HMAC', key, bytes.encode('personal/logic/v1/sync'));
    return btoa(String.fromCharCode(...new Uint8Array(signature)))
      .replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '');
  }

  function create({ storage, fetcher, crypto, onChange, onStatus, onStorageError = () => {} }) {
    const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
      n => n.toString(16).padStart(2, '0')).join('');
    let state = window.logicCore.empty();
    let meta = { device:randomId(), seq:0, pending:[], initialized:false, last:0, ack:0 };
    let token = '', busy = null, timer, epoch = 0;
    let phase = 'local', previous = '';
    function status(next) {
      phase=next;
      onStatus({phase, connected:!!token, last:meta.last, pending:meta.pending.length});
    }
    function read() {
      try {
        const raw=storage.getItem(storeKey);
        if(raw && raw!==previous) {
          // Older tabs rewrite the visible fields but retain the sync metadata.
          const {progress,days,stars,runs,sync,learned=merge.activeIds(sync?.learned)}=JSON.parse(raw);
          if(!progress || !days || !Array.isArray(stars) || !Array.isArray(learned) || !runs) throw Error('Invalid local data');
          state={progress,days,stars,learned,runs};
          if(sync) meta=sync;
          previous=raw;
        }
        const credential=storage.getItem(accessKey) || '';
        if(credential!==token) { token=credential; epoch++; }
      } catch { onStorageError(); }
    }
    function persist() {
      try {
        const raw=JSON.stringify({...state,sync:meta});
        storage.setItem(storeKey,raw);
        previous=raw;
        return true;
      } catch { onStorageError(); return false; }
    }
    read();
    function enqueue(op) {
      meta.pending.push({...op,device:meta.device,seq:++meta.seq});
    }
    function save(change) {
      if(change) {
        const {kind,slot,id,value}=change;
        const prior=kind==='learned' ? meta.learned?.[id]?.at : 0;
        const at=Math.max(Date.now(),(meta.at||0)+1,(prior||0)+1);
        meta.at=at;
        if(kind==='star' || kind==='learned') {
          if(kind==='learned') (meta.learned ??= {})[id]={value,at};
          if(meta.initialized) enqueue({kind,at,id,value});
        } else {
          const run=state.runs[slot];
          run.id ||= randomId();
          run.at=at;
          const op={kind,at,slot,run:merge.snapshot(run)};
          if(kind==='answer') {
            const row=state.progress[run.items[run.index].key];
            row.at=at;
            op.day=row.last;
          }
          if(meta.initialized) enqueue(op);
        }
      }
      persist();
      if(change && token) {
        status('pending');
        clearTimeout(timer);
        timer=setTimeout(flush,200);
      }
    }
    function initialize() {
      if(meta.initialized) return;
      const now=Date.now();
      for(const run of Object.values(state.runs)) {
        run.id ||= randomId();
        run.at ??= new Date(run.day+'T00:00:00').getTime();
      }
      // Each pre-sync browser has independent history. Import it exactly once,
      // even if the first successful POST never gets its acknowledgement.
      if(Object.keys(state.days).length || Object.keys(state.progress).length ||
         Object.keys(state.runs).length || state.stars.length || state.learned.length || meta.learned) {
        enqueue({kind:'seed', at:now, data:merge.seed(state,now,meta.learned)});
      }
      meta.initialized=true;
    }
    async function request(credential, payload) {
      const ctrl=new AbortController();
      const timeout=setTimeout(()=>ctrl.abort(),9000);
      try {
        const options={method:payload?'POST':'GET',cache:'no-store',mode:'same-origin',
          credentials:'omit',redirect:'error',signal:ctrl.signal,
          headers:{Authorization:'Bearer '+credential,'X-Logic-Drills':'1','X-Logic-Mistakes':'1',
            'X-Logic-Checks':'2','X-Logic-Skills':'1'}};
        if(payload) {
          options.headers['Content-Type']='application/json';
          options.body=JSON.stringify(payload);
        }
        const response=await fetcher(endpoint,options);
        if(response.status===401) throw Error('auth');
        if(response.status!==200 && response.status!==409) throw Error('offline');
        const {revision,data}=await response.json();
        if(!(revision===null && data===null) &&
            !(typeof revision==='string' && /^[a-f0-9]{32}$/.test(revision) &&
              data?.clock && data.progress && data.days && data.marks && data.runs)) throw Error('invalid');
        return {revision,data,conflict:response.status===409};
      } finally { clearTimeout(timeout); }
    }
    async function exchange(credential, generation) {
      status('syncing');
      let remote=await request(credential);
      if(epoch!==generation) return false;
      if(!token) {
        storage.setItem(accessKey,credential);
        token=credential;
      }
      initialize();
      // Persist operation identities before transmitting any attempts.
      if(!persist()) throw Error('storage');
      for(let i=0;i<6;i++) {
        if(epoch!==generation) return false;
        const doc=remote.data || merge.empty();
        const ack=doc.clock[meta.device] || 0;
        // A stale restore or a different empty server must never erase history.
        if(ack<meta.ack || (meta.hasRemote && !remote.data)) throw Error('conflict');
        const ops=meta.pending.filter(op => op.seq>ack);
        if(ops.length) {
          const updated=merge.apply(doc,ops);
          remote=await request(credential,{baseRevision:remote.revision,data:updated});
          // A 409 includes the latest server snapshot. Rebase pending operations,
          // including anything the learner did while this request was in flight.
          continue;
        }
        const next=merge.project(doc,state);
        const changed=JSON.stringify(next)!==JSON.stringify(state);
        // A new action must follow the records the learner has already seen,
        // even if the other device's clock is ahead. Pending offline actions
        // retain their original timestamps so late retries cannot undo a review.
        for(const table of [doc.runs,doc.progress,doc.marks,doc.learned]) {
          for(const row of Object.values(table ?? {})) meta.at=Math.max(meta.at || 0,row.at || 0);
        }
        meta.pending=[];
        meta.learned=doc.learned ?? {};
        meta.ack=ack;
        meta.last=Date.now();
        meta.hasRemote=!!remote.data;
        if(changed) state=next;
        if(!persist()) throw Error('storage');
        if(changed) onChange(state);
        status('synced');
        return true;
      }
      throw Error('conflict');
    }
    function run(credential) {
      if(busy) return busy;
      const generation=epoch;
      const attempt=exchange(credential,generation).catch(error=>{
        if(epoch===generation) {
          if(error.message==='auth' && token) {
            token='';
            try { storage.removeItem(accessKey); } catch { onStorageError(); }
          }
          status(['auth','conflict','storage'].includes(error.message)?error.message:'offline');
        }
        return false;
      }).finally(()=>{ if(busy===attempt) busy=null; });
      busy=attempt;
      return attempt;
    }
    function flush() {
      clearTimeout(timer);
      if(!token) return Promise.resolve(false);
      return run(token);
    }
    async function connect(secret) {
      if(token) return flush();
      if(!secret.trim()) { status('auth'); return false; }
      try { return run(await derive(secret.trim(),crypto)); }
      catch { status('auth'); return false; }
    }
    // Only explicit learner submissions can call this endpoint with answers.
    // Keep them out of the automatic progress journal and offline retry queue.
    async function openRequest(payload) {
      if(!token) throw Error('auth');
      const ctrl=new AbortController(), credential=token;
      const timer=setTimeout(()=>ctrl.abort(),payload?110000:12000);
      try {
        const options={method:payload?'POST':'GET',cache:'no-store',mode:'same-origin',
          credentials:'omit',redirect:'error',signal:ctrl.signal,
          headers:{Authorization:'Bearer '+credential}};
        if(payload) {
          options.headers['Content-Type']='application/json';
          options.body=JSON.stringify(payload);
        }
        const response=await fetcher('/api/logic/open',options);
        if(credential!==token || response.status===401) throw Error('auth');
        const body=await response.json().catch(()=>null);
        if(response.status!==200 || !body) throw Error(body?.error || 'ai_failed');
        return body;
      } finally { clearTimeout(timer); }
    }
    function disconnect() {
      clearTimeout(timer);
      epoch++;
      busy=null;
      token='';
      try { storage.removeItem(accessKey); } catch { onStorageError(); }
      status('local');
    }
    function reload() {
      // Other same-origin tabs share a single durable queue. Invalidate in-flight
      // results if the other tab has already advanced or changed credentials.
      const before=previous, old=token;
      read();
      if(before===previous && old===token) return;
      epoch++;
      busy=null;
      if(before!==previous) onChange(state);
      status(!token?'local':meta.pending.length?'pending':'synced');
      if(token && meta.pending.length) {
        clearTimeout(timer);
        timer=setTimeout(flush,500);
      }
    }
    return {get state(){return state;}, get connected(){return !!token;},
      get initialized(){return meta.initialized;}, get phase(){return phase;},
      pairingCode:()=>token?'logic1_'+token:'', save, connect, disconnect, flush, reload, openRequest};
  }
  window.logicSync={create,storeKey,accessKey};
})();
