// Keep the web client's scoring, merge and replay rules intact. The iPhone host
// owns the durable journal, Keychain access and the two HTTPS routes.
(async () => {
  const post = data => window.webkit.messageHandlers.practice.postMessage(data);
  const { storeKey, accessKey } = window.logicSync;
  // Only the signed case bank supplies context for Apple's on-device model.
  // The host keeps these fields separate from the HTTPS request body.
  function localCase(id) {
    const item = window.logicOpenCases?.find(c=>c.id===id);
    return item ? JSON.stringify({id:item.id,text:item.text,reference:item.reference,
      hints:window.logicOpenHints}) : '';
  }
  const snapshot = await post({ op: 'read', demoCase:localCase('identity-1') });
  const languageKey = 'logic-reading-language';
  const openFiles = new Map([
    ['logic-open-v1','openDraft'],
    ['logic-open-history-v1','openHistory']
  ]);
  const values = new Map([[storeKey,snapshot.journal],[accessKey,snapshot.access]]);
  if (snapshot.language) values.set(languageKey,snapshot.language);
  for (const [key,file] of openFiles) if (snapshot[file]) values.set(key,snapshot[file]);
  const warn = () => { document.querySelector('#warning').hidden = false; };
  let writes = Promise.resolve();
  let openWrites = Promise.resolve();
  const deviceStorage = {
    getItem(key) { return values.get(key) || null; },
    setItem(key, value) {
      if (openFiles.has(key)) {
        // Drafts and cached feedback never enter the progress journal or replay queue.
        values.set(key,value);
        openWrites = openWrites.then(() => post({op:openFiles.get(key),value})).catch(warn);
        return;
      }
      if (key === languageKey) {
        values.set(key,value);
        // Preferences are independent of the practice journal and its upload queue.
        post({op:'language',value}).catch(() => values.delete(key));
        return;
      }
      const op = key === storeKey ? 'journal' : key === accessKey ? 'access' : null;
      if (!op) throw new Error('Unexpected storage key');
      if (value === values.get(key)) return;
      values.set(key,value);
      writes = writes.then(() => post({op,value})).catch(error => {
        warn();
        values.delete(key);
        throw error;
      });
      writes.catch(() => {});
    },
    removeItem(key) { this.setItem(key, ''); }
  };
  const deviceSync = async (path, options) => {
    const review = path === '/api/logic/open';
    if ((!review && path !== '/api/logic/progress') || !['GET','POST'].includes(options.method) ||
        (options.method === 'GET' && options.body)) throw Error('endpoint');
    await writes;
    if (review) await openWrites;
    const signal = options.signal;
    if (signal?.aborted) throw Error('offline');
    const message = {op:review?'openRequest':'request',method:options.method,
      credential:options.headers.Authorization, body:options.body || ''};
    if (review && options.method==='POST') {
      const payload=JSON.parse(message.body);
      message.localCase=localCase(payload.sample===true?'identity-1':payload.caseId);
    }
    const request = post(message);
    // A bridge reply may arrive after the web client's deadline. Ignore it.
    let abort;
    try {
      const result = signal ? await Promise.race([request, new Promise((_,reject) => {
        abort = () => reject(Error('offline'));
        signal.addEventListener('abort',abort,{once:true});
      })]) : await request;
      return {status:result.status, json:async () => JSON.parse(result.body)};
    } finally {
      if (signal) signal.removeEventListener('abort',abort);
    }
  };
  /* practice client */
})().catch(() => {
  document.querySelector('#app').textContent = '暂时无法读取练习，请解锁 iPhone 后重新打开。你的记录仍保存在本机。';
});
