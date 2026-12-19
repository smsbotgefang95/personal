(() => {

  const C = window.logicCore;
  // A single failed script request can leave a partial bank. Never open or
  // sync a journal with missing question IDs. Allow one reload per tab.
  const retryKey='logic-bank-retry';
  if (C?.lessons.length!==28 || C.normal.length!==168 || C.questions.length!==244 || !window.logicSync ||
      (window.logicOpenEnabled && (!window.logicOpen || window.logicOpenCases?.length!==34 ||
        window.logicOpenHints?.length!==5 || !window.logicRules || !window.logicGuide))) {
    try {
      const session=window.sessionStorage;
      if(session && !session.getItem(retryKey)) {
        session.setItem(retryKey,'1');
        location.reload();
        return;
      }
    } catch { /* A browser can disallow session storage. */ }
    document.querySelector('#app').textContent='题库未加载完整。请检查网络后刷新，已保存的练习不会丢失。';
    return;
  }
  try { window.sessionStorage?.removeItem(retryKey); } catch { /* Storage disabled. */ }
  const {lessons, questions, normal, bank, dateKey, stats, wrong} = C;
  const checks=questions.filter(q=>q.type===3);
  const $ = selector => document.querySelector(selector);
  const main = $('#app'), modal = $('dialog');

  const syncText={local:'连接同步',syncing:'同步中',synced:'已同步',pending:'待同步',offline:'同步暂停',auth:'请重新连接',storage:'存储异常',conflict:'需重试'};
  const cloud=`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 18H6a5 5 0 0 1-.2-10A7 7 0 0 1 19 10a4 4 0 0 1-.1 8H17M12 21V11m-4 4 4-4 4 4"/></svg>`;
  window.addEventListener("personal-before-refresh", event => {
    if (syncInfo.pending || syncInfo.phase === "syncing") event.preventDefault();
  });
  let syncInfo={phase:'local',last:0,pending:0};
  function status(info) {
    syncInfo=info;
    const btn=$('#cloud');
    btn.dataset.phase=info.phase;
    btn.innerHTML=cloud+syncText[info.phase];
    const output=$('#sync-info');
    if(!output) return;
    const last=info.last?new Date(info.last).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
    const labels={
      synced:'同步完成 · '+last,
      syncing:'正在核对两台设备的记录…',
      offline:'暂时无法连接服务器。可继续练习，联网后会重试。',
      pending:'本机有新进度，正在等待同步。',
      storage:'无法写入本机存储。请检查可用空间，保留页面后重试。',
      auth:'密钥或连接码无效，请检查后再试。',
      conflict:'两边的进度暂时无法合并。本机记录已保留，请稍后重试。',
      local:'目前仅保存在本机。'
    };
    output.textContent=labels[info.phase];
    output.dataset.phase=info.phase;
    const submit=$('#sync-connect button');
    if(submit) submit.disabled=info.phase==='syncing';
  }
  let state;
  let storage;
  try { storage=window.localStorage; } catch { $('#warning').hidden=false; }
  const client=window.logicSync.create({
    storage, crypto:window.crypto, fetcher:(url,opts)=>fetch(url,opts),
    onStorageError:()=>{ $('#warning').hidden=false; }, onStatus:status,
    onChange(latest) {
      const [route]=nav();
      const prior=state.runs[route], current=latest.runs[route];
      const reviewChanged=reviews.has(route) && current?.items.some(({key})=>
        state.progress[key]?.wrong!==latest.progress[key]?.wrong);
      state=latest;
      renderHeader(route);
      if(route==='rules' || route==='open-practice' || document.activeElement?.id==='mix-size') return;
      // Do not interrupt a local draft, close its explanation or disturb IME input
      // on an acknowledgement or an unrelated change from the other device.
      if(!reviewChanged && prior && current && prior.id===current.id && prior.index===current.index &&
          prior.items[prior.index]?.selected===current.items[current.index]?.selected) return;
      if(document.activeElement?.matches('input[type=search]')) {
        $('#cards').innerHTML=cards();
        $('#read-count').textContent=readCount();
        labelStars();
        return;
      }
      render(!current || !prior);
    }
  });
  state=client.state;
  const save=client.save;
  const isLive=location.origin==='https://personal.homehomehooray.com';
  function savedKey() {
    if(!isLive) return '';
    try { return storage.getItem('personal.timeTracking.adminKey.v1') || ''; }
    catch { return ''; }
  }
  function showSync() {
    const connected=client.connected;
    show('跨设备同步',`<div class="sync-panel">
      <p role="status" id="sync-info"></p>
      <p>同步已学标记、收藏、练习进度、答题统计和错题，以及最近 60 次已提交的开放题回答和点评。开放题草稿和选择题笔记只留在本机。</p>
      ${connected?`
        <div class="actions">${btn('refresh-sync','立即同步')}${btn('disconnect','断开此设备','secondary')}</div>
        <h3 class="line">连接另一台设备</h3>
        <p>复制连接码，在另一台设备打开逻辑练习室，点「连接同步」粘贴。持有此码的人能查看开放题回答和点评、修改进度和调用 AI，请勿公开分享。</p>
        ${btn('copy-pair','复制连接码','secondary')}
        <div id="copy-message" role="status"></div>
      `:`
        <p>首次连接会合并已有记录。请在自己的设备上使用，连接后会自动同步。</p>
        <form id="sync-connect" autocomplete="off">
        <label for="logic-access">Personal 密钥或逻辑练习室连接码</label>
        <input id="logic-access" type="password" placeholder="输入密钥或粘贴连接码" required maxlength="256" autocapitalize="off" spellcheck="false" autocomplete="off">
        <button type="submit" class="primary">连接并同步</button>
        </form>
        <p class="muted">可使用 Time Analysis 的 Personal 密钥，或从已连接的设备复制连接码。这里只保存逻辑练习室专用的凭证。</p>`}
    </div>`);
    status(syncInfo);
    const form=$('#sync-connect');
    if(form) form.addEventListener('submit',async e=>{
      e.preventDefault();
      const field=$('#logic-access');
      const secret=field.value.trim();
      field.value='';
      if(!secret) return;
      await client.connect(secret);
      if(client.connected && openPractice?.isHere()) {render(true);openPractice.refresh();}
      if(client.connected && modal.open && $('#sync-connect')===form) {modal.close();showSync();}
    });
  }
  async function copyPair() {
    const el=$('#copy-message');
    const code=client.pairingCode();
    if(!code || !el) return;
    try {
      await navigator.clipboard.writeText(code);
      el.textContent='已复制。请只粘贴到自己的另一台设备。';
    } catch {
      el.innerHTML='<input aria-label="连接码" readonly>';
      el.firstChild.value=code;
      el.firstChild.select();
    }
  }
  function refreshSync() {
    if(!document.hidden && client.connected && !modal.open) {
      client.flush();
      openPractice?.refresh();
    }
  }
  function beginSync() {
    status(syncInfo);
    if(client.connected) client.flush();
    else if(!client.initialized && savedKey()) client.connect(savedKey());
    window.addEventListener('online',refreshSync);
    window.addEventListener('focus',refreshSync);
    window.addEventListener('pageshow',e=>{ if(e.persisted) { client.reload();refreshSync(); } });
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden) {
        if(client.connected && syncInfo.pending) client.flush();
      } else {
        client.reload();
        if(nav()[0]==='home' || (nav()[0]==='daily' && !dayRun())) render(true);
        refreshSync();
      }
    });
    setInterval(refreshSync,30000);
    window.addEventListener('storage',e=>{
      if(e.key===window.logicSync.storeKey || e.key===window.logicSync.accessKey) client.reload();
    });
  }

  const escape = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const pad = n => String(n).padStart(2,'0');
  const paths = {
    target:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    home:'M3 10 12 3l9 7v10H15v-7H9v7H3z',
    book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    review:'M5 3h14v18H5zM3 7h4m-4 5h4m-4 5h4m3-9h5m-5 4h4',
    progress:'M4 20V10m7 10V4m7 16v-7M2 20h20',
    arrow:'M4 12h16m-6-6 6 6-6 6', back:'M20 12H4m6-6-6 6 6 6',
    next:'m9 5 7 7-7 7', close:'m6 6 12 12M18 6 6 18',
    clock:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18M12 7v5l4 2',
    help:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18M9 9a3 3 0 1 1 4 3q-1 .4-1 2m0 3v.1',
    save:'M6 3h12v18l-6-4-6 4Z', search:'M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14m5 12 6 6',
    calendar:'M4 5h16v16H4ZM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2',
    tick:'m4 12 5 5L20 6', edit:'m4 16 12-12 4 4L8 20l-5 1ZM13 7l4 4',
    fire:'M12 22c-9 0-10-10-5-15q0 4 2 4 5-4 3-10c4 1 12 11 7 18q-2 3-7 3z',
    light:'M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4M12 17v-6',
    reset:'M3 4v6h6m-6 0a9 9 0 1 1 1 7'
  };
  const icon = (name, size=19) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><path d="${paths[name]}"/></svg>`;
  const art = [
    `<g transform="rotate(-12 32 32)"><rect x="8" y="14" width="33" height="40" rx="6" fill="#54857a"/><rect x="15" y="9" width="33" height="40" rx="6" fill="#fff9e6"/><rect x="20" y="14" width="23" height="30" rx="3" fill="#a6d8bd"/><path d="m31 20 7 9-7 9-7-9z" fill="#216755"/></g><path d="M44 9h13m-5-5 5 5-5 5M48 50h11m-4-5 5 5-5 5"/>`,
    `<g transform="rotate(10 32 32)"><path d="M27 46 40 9m-14 1 18 6M12 15l40 11M13 16 4 32h17Zm38 10-9 15h18Z" fill="#fff7df"/><path d="M2 32q9 19 21 0ZM41 41q10 18 21 0Z" fill="#e59253"/><path d="M24 45h9l6 9H15Z" fill="#fff9ed"/></g><circle cx="34" cy="21" r="4" fill="#efb352"/>`,
    `<g transform="rotate(-10 32 32)"><rect x="10" y="10" width="38" height="46" rx="5" fill="#f7f3ff"/><path d="M16 10v46M8 20h5m-5 9h5m-5 9h5m-5 9h5M23 21h17m-17 7h13"/><path d="m27 44 23-29 7 6-23 28-9 3z" fill="#a59aca"/><path d="m27 44 7 5-9 3Z" fill="#fff"/></g>`
  ];
  const illustration = i => `<span class="art art${i}"><svg viewBox="0 0 66 62" stroke="#214a43" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true">${art[i]}</svg></span>`;
  const tabs = [['home','首页','home'],['library','谬误图鉴','book'],['drills','规则专项','target'],['review','错题本','review'],['progress','我的进度','progress']];
  const skills = ['找漏洞','学追问','改说法','判断推理'];
  const prompts = ['这段推理的主要问题是什么？','怎么追问最能检验这个说法？','哪种改写更严谨？','根据给出的信息，这个推理站得住脚吗？'];
  let group = '全部', search = '';
  const readingKey = 'logic-reading-language';
  const readingModes = new Map([['zh','中文'],['both','中英对照'],['en','English']]);
  let reading = 'both';
  try {
    const saved = storage?.getItem(readingKey);
    if (readingModes.has(saved)) reading = saved;
  } catch { /* Reading also works without persistent preferences. */ }
  const edition = 'https://books.google.com/books/about/Being_Logical.html?id=Cj6FDwAAQBAJ';
  const topic = id => lessons[id-1];
  const poolOf = id => topic(id).questions.map((_,type)=>bank.get(id+'.'+type));
  const completed = run => run?.index >= run?.items.length;
  const hit = item => item.selected === bank.get(item.key).answer;
  const answered = run => run.items.filter(t=>t.selected!==null).length;
  const nav = () => (location.hash.slice(1) || 'home').split('/');
  function go(route) {
    if(location.hash==='#'+route) render();
    else location.hash=route;
  }
  const heading = (title, extra='') => `<div class="section"><h2>${title}</h2>${extra}</div>`;
  const link = (url, label) => `<a class="link" href="#${url}">${label}${icon('next',16)}</a>`;
  const back = (url, label) => `<a class="back" href="#${url}">${icon('back',17)}${label}</a>`;
  const languageBar = () => `<div class="reading-modes" role="group" aria-label="讲解语言">
    ${[...readingModes].map(([mode,name])=>`<button data-action="reading/${mode}" aria-pressed="${mode===reading}" lang="${mode==='en'?'en':'zh-Hans'}">${name}</button>`).join('')}
  </div>`;
  // An older offline cache may be missing the guide during the first update.
  const guide = window.logicRules && window.logicGuide
    ? window.logicGuide({lessons,language:()=>reading,languageBar,icon,back,link,pad,drillButton})
    : null;
  const catalog=guide?.catalog;
  const drills=C.drillSets(catalog || []);
  // Reuse the exercise pools, not the (sometimes different) lesson diagnosis.
  const reviews=new Map([...drills.values()].map(({key,name,pool,mixed})=>
    ['mistakes-'+key,{key,title:name[0]+'错题',pool:new Set(pool),review:true,category:mixed}]));
  reviews.set('mistakes-all',{key:'all',title:'错题复习',pool:new Set(questions),review:true});
  let allReviewRules=false;
  let progressByRate=false;
  const btn = (act, label, cls='primary') => `<button class="${cls}" data-action="${act}">${label}</button>`;
  const meter = (n,max) => `<div class="meter"><i style="width:${100*n/max}%"></i></div>`;
  const dots = id => `<span class="dots" aria-label="三项训练">${poolOf(id).map(q=>{
    const p=state.progress[q.key];
    return `<i class="${p ? p.wrong?'miss':'pass' : ''}" title="${skills[q.type]}"></i>`;
  }).join('')}</span>`;
  const star = id => btn('star/'+id,icon('save',20),`star ${state.stars.includes(id)?'saved':''}`);
  const learned = id => state.learned.includes(id);
  const learnedBadge = id => learned(id)?`<span class="learn-badge">${icon('tick',15)}已学</span>`:'';
  const readCount = () => `已学 ${state.learned.length} / ${lessons.length}`;
  function learnButton(id) {
    const done = learned(id);
    return `<button class="learn-toggle" data-action="learned/${id}" aria-pressed="${done}"
      aria-label="${done?'已学，点击取消标记':'标记为已学'}">
      <span class="learn-check">${icon('tick',15)}</span>
      ${done?'已学 <small>撤销</small>':'标记为已学'}</button>`;
  }
  function card(l) {
    const g = guide?.primary?.(l.id).section ?? 0;
    return `<article class="card g${g}"><a href="#lesson/${l.id}">
      <div class="chapter"><b>${pad(l.id)}</b>${catalog?.[g].title[0] || '谬误图鉴'}${learnedBadge(l.id)}</div>
      <h3>${l.title}</h3>
      ${reading!=='zh' ? `<span class="card-heading" lang="en">${l.en}</span>` : ''}
      ${reading==='en' ? `<p lang="en">${l.english.gist}</p>` : `<p>${l.gist}</p>`}
      <div class="spread">${dots(l.id)}${icon('arrow')}</div></a>${star(l.id)}</article>`;
  }
  const ruleSet = q => drills.get('drill-'+q.rule);
  function dayRun() {
    const run=state.runs.daily;
    if(run?.day!==dateKey()) return null;
    // A legacy set may have been opened but never attempted. Only replace
    // that set on Start, and never discard an answer or a local draft.
    if(!catalog || run.index || run.items.some(i=>i.selected!==null || i.note)) return run;
    const sets=run.items.map(i=>ruleSet(bank.get(i.key)));
    return new Set(sets).size===5 && new Set(sets.map(s=>s.section)).size===catalog.length ? run : null;
  }
  const dailyPool = () => C.daily(state,dateKey(),catalog,drills);
  const dailyHelp = '每天从 17 条规律和规则中选 5 条，覆盖三大类。优先复习到期错题，巩固正确率较低的规则，同时练习还没接触或练得较少的内容。';
  function dailyIntro(run,pool) {
    if(completed(run)) return `本轮答对 ${run.items.filter(hit).length} / ${run.items.length} 题。`;
    if(run) return `已答 ${answered(run)} / ${run.items.length} 题。`;
    if(!catalog) return '根据练习记录，复习错题、尝试新题。';
    const history=pool.map(q=>stats(state,ruleSet(q).pool));
    const fresh=history.filter(r=>!r.total).length;
    const weak=history.filter(r=>r.correct<r.total).length;
    if(fresh===pool.length) return '<span>覆盖三大类，</span><span>初练 5 条规则。</span>';
    if(fresh) return `<span>巩固 ${pool.length-fresh} 条规则，</span><span>初练 ${fresh} 条新规则。</span>`;
    return weak ? `重点巩固 ${weak} 条曾答错的规则。` : '按练习进度，穿插新题和复习题。';
  }
  function dailyMix(pool) {
    if(!catalog) return '';
    return `<div class="daily-mix" aria-label="今日题目分布">
      ${catalog.map(({index,title})=>`<div class="group-${index}"><strong>${title[0]}</strong>
        <span>${pool.filter(q=>ruleSet(q).section===index).length} 题</span></div>`).join('')}
    </div>`;
  }
  function ruleRecap(items) {
    if(!catalog) return '';
    return heading('本轮规则表现',link('progress','我的进度'))+`<section class="sheet daily-recap">
      ${catalog.map(({index,title,entries})=>{
        const attempts=items.filter(i=>ruleSet(bank.get(i.key)).section===index);
        if(!attempts.length) return '';
        return `<div class="group-${index}"><h3 class="spread">${title[0]}<small>答对 ${attempts.filter(hit).length} / ${attempts.length} 题</small></h3>
          ${entries.map(({rule,number})=>{
            const part=attempts.filter(i=>bank.get(i.key).rule===rule.key);
            if(!part.length) return '';
            const correct=part.filter(hit).length;
            return `<a href="#progress/${rule.key}"><span>${pad(number)}　${rule.name[0]}</span>
              <strong class="${correct===part.length?'':'missed'}">${part.length>1?correct+' / '+part.length:correct?'答对':'答错'}</strong>${icon('next',15)}</a>`;
          }).join('')}</div>`;
      }).join('')}</section>`;
  }
  function home() {
    const run=dayRun(), done=completed(run);
    const pool=run?run.items.map(i=>bank.get(i.key)):dailyPool();
    const d=new Date();
    const modes=[
      ['mix','随机练习',catalog?'多选规则，自定题量':'10 道情境题，混合训练'],
      ['check','推理判断',catalog?'自选规则，判断推理是否成立':'分清有理有据和推理漏洞'],
      ['skills','题型训练','找漏洞、学追问、改说法']
    ];
    const other=state.runs.practice;
    const latest=[...drills.keys()].map(slot=>[slot,state.runs[slot]])
      .filter(([,r])=>r && !completed(r)).sort((a,b)=>b[1].at-a[1].at)[0];
    const recent = wrong(state).map(q=>q.lessonId);
    const suggestions = [...new Set([...recent,24,7,23,2,10,...lessons.map(l=>l.id)])]
      .sort((a,b)=>Number(stats(state,poolOf(a)).solved===3)-Number(stats(state,poolOf(b)).solved===3)).slice(0,3);
    return `<div class="today"><section class="hero">
      <div class="date">${icon('calendar',17)}${d.getMonth()+1} 月 ${d.getDate()} 日 <span>·</span> 星期${'日一二三四五六'[d.getDay()]}</div>
      <h1>${done?'今日练习完成':'今日五题'}</h1>
      <p>${dailyIntro(run,pool)}</p>
      <div class="actions">${btn('daily',(done?'查看回顾':run?'继续练习':'开始练习')+icon('arrow',20))}
        ${catalog?btn('daily-help','选题依据'+icon('help',16),'link'):''}</div>
      <img class="owl" src="assets/logic-owl.svg" alt="">
    </section>${dailyMix(pool)}</div>
    ${other && !completed(other)?`<a class="resume" href="#practice">${icon('reset')} 继续${escape(other.title)} · 已答 ${answered(other)} / ${other.items.length} 题 ${icon('next')}</a>`:''}
    ${latest?`<a class="resume" href="#${latest[0]}">${icon('target')} 继续专项 · ${escape(latest[1].title)} · 已答 ${answered(latest[1])} / ${latest[1].items.length} 题 ${icon('next')}</a>`:''}
    ${catalog?`<div class="study-pair">${guide.intro()}
      <a class="guide-entry practice-entry" href="#drills"><span class="guide-icon">${icon('target',24)}</span>
        <span><strong>规则专项</strong><small>分 3 类，按 17 条规律和规则练习</small></span>${icon('next',18)}</a></div>`:guide?.intro() || ''}
    ${heading('更多练习')}
    ${openPractice?`<a class="mode open-entry" href="#open">
      <span class="open-icon">${icon('book',25)}</span><span><strong>开放式推理训练</strong>
      <small>先独立回答五问，再根据 AI 提示修改，对照两次作答</small></span>${icon('next',18)}</a>`:''}
    ${openPractice?.resume() || ''}
    <div class="grid modes">${modes.map(([action,title,sub],i)=>btn(action,`${illustration(i)}<span><strong>${title}</strong><small>${sub}</small></span>${icon('next',17)}`,'mode')).join('')}</div>
    ${heading('谬误图鉴',link('library','查看全部 28 种'))}
    <div class="grid">${suggestions.map(id=>card(topic(id))).join('')}</div>`;
  }
  // Configuring a mix never writes a session. Persist the actual questions
  // and answer order through the normal practice channel only on Start.
  const mixKeys=(catalog || []).flatMap(g=>g.entries.map(e=>e.rule.key));
  // Each mode keeps its own selections. A target of zero means all available.
  const pickers=new Map();
  function addPicker(route,title,pool,sizes,description) {
    const sets=pool===questions?drills:C.drillSets(catalog || [],pool);
    pickers.set(route,{route,title,sets,sizes,description,chosen:new Set(mixKeys),target:sizes[1],input:null});
  }
  addPicker('mix','随机练习',questions,[5,10,20,0],'可跨类多选。按规则轮流抽题，优先练新题。');
  addPicker('check','推理判断',checks,[4,8,16,0],'可跨类多选。每题判断「推理成立」或「推理有漏洞」。下方正确率只统计判断题。');
  const openPractice=window.logicOpen && catalog ? window.logicOpen.create({
    client,storage,catalog,go,nav,render,show,escape,btn,link,back,icon,pad
  }) : null;
  if(openPractice) addPicker('open','开放式推理训练',openPractice.cases,[1,3,5,0],
    '先独立回答五问，AI 只给修改提示。修改后再提交，逐项查看两次作答、评分与参考答案。可跨类多选，优先练新案例。');
  const scenarioSkills=skills.slice(0,3);
  scenarioSkills.forEach((title,type)=>addPicker('skill/'+type,title,normal.filter(q=>q.type===type),
    [3,5,10,0],`${prompts[type]}可跨类多选，下方正确率只统计「${title}」。`));
  const activePicker=()=>pickers.get(location.hash.slice(1));
  const pickerFor=run=>[...pickers.values()].find(p=>p.title===run.title);
  function mixOptions({chosen,sets,input,target}) {
    const max=[...chosen].reduce((total,key)=>total+sets.get('drill-'+key).pool.length,0);
    const count=input===null ? Math.min(target || max,max) : Number(input);
    const valid=Number.isInteger(count) && count>0 && count<=max;
    const hint=!max ? '请至少选择一条规则。'
      : !valid ? `请输入 1 到 ${max} 之间的整数。`
      : count<chosen.size ? `随机抽取 ${count} 条规则，每条 1 题。`
      : '每条规则都会练到，题目不重复。';
    return {max,count,valid,hint};
  }
  function mixSection({index,title,entries},{chosen,sets,route}) {
    const n=entries.filter(e=>chosen.has(e.rule.key)).length;
    const all=n===entries.length;
    return `<section class="mix-section group-${index}">
      <h2><button class="mix-group" data-action="mix-group/${index}" role="checkbox"
        aria-checked="${all?true:n?'mixed':false}">
        ${mixMark(all || !n)}<strong>${title[0]}</strong><small>${n} / ${entries.length}</small>
        <span>${all?'清空本类':'全选本类'}</span></button></h2>
      ${entries.map(({rule,number})=>{
        const {pool}=sets.get('drill-'+rule.key);
        const {total,rate}=stats(state,pool);
        return `<button class="mix-row" role="checkbox" aria-checked="${chosen.has(rule.key)}" data-action="mix-rule/${rule.key}">
          ${mixMark()}<b>${pad(number)}</b>
          <span class="mix-name">${catalogName(rule.name)}</span>
          <span class="mix-meta">${pool.length} 题<small>${route==='open'?openPractice.meta(pool):total?'正确率 '+rate:'未练习'}</small></span>
        </button>`;
      }).join('')}
    </section>`;
  }
  const mixMark=(tick=true)=>`<span class="mix-mark" aria-hidden="true">${tick?icon('tick',15):'−'}</span>`;
  const mixStartLabel=({valid,count})=>valid ? `开始练习 · ${count} 题` : '开始练习';
  function mixPage() {
    if(!catalog) return '<p>规则目录还未下载，请联网后刷新。</p>';
    const saved=state.runs.practice;
    const picker=activePicker(), {title,description,chosen,input,target,sizes}=picker;
    const bySkill=scenarioSkills.includes(title);
    const options=mixOptions(picker), {max,count,valid,hint}=options;
    return `<div class="catalog mixer">
      ${back('home','返回首页')}
      <div class="title-row"><h1>${bySkill?'题型训练':title}</h1>
        <div class="mix-tools">${btn('mix-all','全选','link')}${btn('mix-clear','清空','link')}</div>
      </div>
      ${bySkill?`<div class="reading-modes" role="group" aria-label="切换题型">
        ${scenarioSkills.map((name,i)=>`<button data-action="skill/${i}" aria-pressed="${title===name}">${name}</button>`).join('')}
      </div>`:''}
      <p class="muted">${description}</p>
      ${picker.route==='open'?openPractice.intro():saved && !completed(saved)?`<a class="resume" href="#practice">${icon('reset')} 继续${escape(saved.title)} · 已答 ${answered(saved)} / ${saved.items.length} 题 ${icon('next')}</a>`:''}
      <div class="mix-sections">${catalog.map(group=>mixSection(group,picker)).join('')}</div>
      <div class="mix-bar">
        <div class="mix-summary" aria-live="polite">
          <strong>已选 ${chosen.size} 条 · 可用 ${max} 题</strong>
          <small id="mix-hint" class="${!valid?'attention':''}">${hint}</small>
        </div>
        <div class="mix-count">
          <label for="mix-size">题量</label>
          <input id="mix-size" type="number" inputmode="numeric" step="1" min="1" max="${max || 1}"
            aria-describedby="mix-hint" aria-invalid="${!!max && !valid}" value="${escape(input ?? (count || ''))}" ${!max?'disabled':''}>
          ${sizes.map(n=>`<button data-action="mix-count/${n}" aria-pressed="${valid && target===n && (!n || count===n)}"
            ${n>max || !max?'disabled':''}>${n?n+' 题':'全部'}</button>`).join('')}
        </div>
        <button class="primary" data-action="mix-start" id="mix-start" ${valid?'':'disabled'}>${mixStartLabel(options)}</button>
      </div>
    </div>`;
  }
  function editMixSize(input) {
    // Leave the field in place while typing, including a temporary blank.
    const picker=activePicker();
    picker.input=input.value;
    const options=mixOptions(picker);
    if(options.valid) picker.target=options.count;
    input.setAttribute('aria-invalid',String(!options.valid));
    $('#mix-hint').textContent=options.hint;
    $('#mix-hint').className=options.valid?'':'attention';
    $('#mix-start').disabled=!options.valid;
    $('#mix-start').textContent=mixStartLabel(options);
    document.querySelectorAll('.mix-count button').forEach(b=>
      b.setAttribute('aria-pressed',String(options.valid && b.dataset.action==='mix-count/'+picker.target)));
  }
  function changeMix(kind,param) {
    const picker=activePicker(), {chosen}=picker;
    if(kind==='mix-count') picker.target=Number(param);
    else {
      const keys=kind==='mix-rule' ? [param] : kind==='mix-group'
        ? catalog[Number(param)].entries.map(e=>e.rule.key) : mixKeys;
      const include=kind==='mix-all' || (kind!=='mix-clear' && !keys.every(key=>chosen.has(key)));
      for(const key of keys) include ? chosen.add(key) : chosen.delete(key);
    }
    picker.input=null;
    render(true);
    const action=kind+(param?'/'+param:'');
    $('[data-action="'+action+'"]').focus({preventScroll:true});
  }
  function startMix(replace) {
    const picker=activePicker();
    const {valid,count}=mixOptions(picker);
    if(!valid) return;
    if(picker.route==='open') {
      openPractice.start(C.mixedPool(openPractice.state(),picker.chosen,count,picker.sets),replace);
      return;
    }
    const saved=state.runs.practice;
    if(saved && !completed(saved) && (!replace || String(saved.id)!==replace) && saved.items.some(i=>i.selected!==null || i.note)) {
      show('还有练习没完成',`<p>「${escape(saved.title)}」已答 ${answered(saved)} / ${saved.items.length} 题。开始新一组会替换这组练习，已记录的成绩和错题会保留。</p>
        <div class="actions">${btn('mix-replace/'+escape(String(saved.id)),'开始新一组')}<a class="secondary" href="#practice">继续原练习</a></div>`);
      return;
    }
    start(picker.title,C.mixedPool(state,picker.chosen,count,picker.sets));
  }
  function drillButton(key,place='list') {
    const slot='drill-'+key, set=drills.get(slot);
    if (!set?.pool.length) return '';
    const run=state.runs[slot], paused=run && !completed(run);
    const label=paused ? (answered(run)===run.items.length?'查看解析':'继续 '+answered(run)+'/'+run.items.length)
      : set.mixed ? '混合练 5 题'
      : place==='guide' ? '本条专项练习 · '+set.pool.length+' 题'
      : (run?'再练 ':'练 ')+set.pool.length+' 题';
    return `<button class="drill-btn drill-${place}${paused?' paused':''}" data-action="drill/${key}"
      aria-label="${set.name[0]} · ${label}">${label}${place==='guide'?icon('arrow'):''}</button>`;
  }
  function drillDirectory() {
    if(!catalog) return '<p>规则专项还未下载，请联网后刷新。</p>';
    const total=stats(state);
    return `<div class="catalog drills" id="catalog-top" tabindex="-1">
      <div class="title-row"><h1>规则专项 <small>已练 ${total.seen} / ${questions.length} 题</small></h1>
        ${link('rules',icon('book',17)+'规则总览')}</div>
      <p class="muted">点规则名称看讲解，点右侧按钮练习。每条规则单独保存进度。${link('mix','多选规则混合练习')} · ${link('check','自选推理判断')} · ${link('skill/0','题型训练')}</p>
      <div class="catalog-jumps">${catalog.map(({index,title,entries})=>{
        const {pool}=drills.get('drill-'+index);
        return `<button class="catalog-jump group-${index}" data-action="jump/drill-${index}">
          <strong>${title[0]}</strong><small>${entries.length} 条 · ${pool.length} 题</small>
          ${meter(stats(state,pool).solved,pool.length)}</button>`;
      }).join('')}</div>
      ${catalog.map(({index,title,entries})=>`<section class="group-${index} drill-section" id="catalog-drill-${index}" tabindex="-1">
        <div class="catalog-head"><h2>${catalogName(title)}</h2>${drillButton(index,'mix')}</div>
        <div class="drill-rows">${entries.map(({rule,number})=>{
          const {pool}=drills.get('drill-'+rule.key), {seen,solved}=stats(state,pool);
          return `<div class="drill-row" id="catalog-drill-${rule.key}" tabindex="-1">
            <div class="drill-info"><b>${pad(number)}</b>
              <div><h3><a href="#rules/${rule.key}/drills">${catalogName(rule.name)}</a></h3>
                <div class="drill-count">答对 ${solved} / ${pool.length}${seen>solved?`<a href="#review/${rule.key}" aria-label="查看${rule.name[0]}的 ${seen-solved} 道错题">错题 ${seen-solved} ${icon('next',12)}</a>`:''}</div>
                ${meter(solved,pool.length)}
              </div>
            </div>
            ${drillButton(rule.key)}
          </div>`;
        }).join('')}</div>
        <div class="drill-foot"><button data-action="jump/top">回到顶部 ↑</button></div>
      </section>`).join('')}
      <p class="muted">每题按答案解析中的规则归类。答对数以最近一次作答为准，错题重做正确后自动移出错题本。</p>
    </div>`;
  }
  function matchesLesson(l) {
    return (group!=='收藏' || state.stars.includes(l.id))
      && (group!=='已学' || learned(l.id)) && (group!=='未学' || !learned(l.id))
      && [l.title,l.en,l.alias,l.gist,l.lesson,...Object.values(l.english),guide?.keywords(l.id),pad(l.id)]
        .join(' ').toLowerCase().includes(search.trim().toLowerCase());
  }
  const catalogName = ([zh,en]) => (reading==='en'?'':`<span>${zh}</span>`)
    + (reading==='zh'?'':`<span lang="en">${en}</span>`);
  function catalogLesson(l) {
    return `<article class="catalog-lesson" data-lesson="${l.id}" id="catalog-lesson-${l.id}" tabindex="-1">
      <a href="#lesson/${l.id}/library">
        <div class="catalog-topic"><h4>${catalogName([l.title,l.en])}</h4>
          ${learnedBadge(l.id)}</div>
        <p${reading==='en'?' lang="en"':''}>${reading==='en'?l.english.gist:l.gist}</p>
        <div class="catalog-meta">第 ${pad(l.id)} 讲 ${dots(l.id)}</div>
      </a>${star(l.id)}</article>`;
  }
  function catalogRule({rule,number,main,related}) {
    return `<div class="catalog-rule" data-rule="${rule.key}" id="catalog-rule-${rule.key}" tabindex="-1">
      <div class="rule-aside"><div class="rule-tools">
        <h3><a href="#rules/${rule.key}/library"><b>${pad(number)}</b>
        <span>${catalogName(rule.name)}</span>${icon('next',16)}</a></h3>
        ${drillButton(rule.key,'catalog')}
      </div></div>
      <div class="catalog-items">${main.map(catalogLesson).join('')}
        ${related.length?`<div class="catalog-references"><span>关联阅读</span>
          ${related.map(l=>`<a class="catalog-related" href="#lesson/${l.id}/library">${reading==='en'?l.en:l.title}${icon('next',13)}</a>`).join('')}</div>`:''}
      </div>
    </div>`;
  }
  function catalogResults(list) {
    const filtered=group!=='全部'||!!search.trim();
    const visible=new Set(list);
    const groups=catalog.map(section=>({...section,
      entries:section.entries.map(entry=>({...entry,
        main:entry.main.filter(l=>visible.has(l)),related:entry.related.filter(l=>visible.has(l))
      })).filter(entry=>entry.main.length||entry.related.length)
    })).filter(section=>section.entries.length);
    const next=list.find(l=>!learned(l.id));
    const jumps=groups.map(({index,title,entries,items})=>{
      const count=entries.reduce((sum,e)=>sum+e.main.length,0);
      const done=items.filter(l=>learned(l.id)).length;
      return `<button class="catalog-jump group-${index}" data-action="jump/section-${index}">
        <strong>${title[0]}</strong><small>${entries.length} 条 · ${count?count+' 种':'关联阅读'}</small>
        ${filtered?'':meter(done,items.length)}
      </button>`;
    }).join('');
    const options=groups.map(s=>`<optgroup label="${s.title[0]}">
      ${s.entries.map(({rule,number})=>`<option value="rule-${rule.key}">${pad(number)}　${rule.name[reading==='en'?1:0]}</option>`).join('')}
    </optgroup>`).join('');
    return `<div class="catalog-jumps">${jumps}</div>
      <div class="catalog-tools">
        <select aria-label="跳到规律或规则" id="catalog-select"><option value="">定位规则</option>${options}</select>
        ${filtered?`<span role="status">找到 ${list.length} 种</span>`:''}
        ${next?link('lesson/'+next.id+'/library',(state.learned.length?'继续学习':'开始学习')+' · '+next.title):''}
      </div>
      <p class="catalog-hint">每种谬误按主要规则归类，关联阅读不重复计数。</p>
      ${groups.map(({title,index,entries,items})=>`<section class="catalog-section group-${index}" data-section="${index}" id="catalog-section-${index}" tabindex="-1">
        <div class="catalog-head">
          <h2>${catalogName(title)}</h2>
          ${filtered?'':`<span>已学 ${items.filter(l=>learned(l.id)).length} / ${items.length}</span>`}
          <button data-action="jump/top" aria-label="回到图鉴顶部">目录 ↑</button>
        </div>
        <div class="catalog-rules">${entries.map(catalogRule).join('')}</div>
      </section>`).join('')}`;
  }
  function cards() {
    const list=(guide?.studyOrder || lessons).filter(matchesLesson);
    const empty = group==='已学' && !state.learned.length ? '读完一讲后，点「标记为已学」，就能在这里找到它。'
      : group==='未学' && state.learned.length===lessons.length ? '28 讲都已学完，随时可以回来复习。'
      : group==='收藏' && !state.stars.length ? '点图鉴卡片上的书签，收藏想复习的内容。'
      : '没有匹配的条目，换个关键词试试。';
    if (!list.length) return `<div class="empty">${empty}${btn('clear','查看全部','secondary')}</div>`;
    return catalog?catalogResults(list):`<div class="grid">${list.map(card).join('')}</div>`;
  }
  function library() {
    return `<div class="catalog" id="catalog-top" tabindex="-1">
      <div class="title-row"><h1>谬误图鉴 <small id="read-count">${readCount()}</small></h1>
        ${guide?link('rules',icon('book',17)+'规则总览'):''}</div>
      <div class="catalog-filters">
        <div class="filters">${['全部','未学','已学','收藏'].map(g=>`<button data-action="filter/${g}" class="${g===group?'active':''}" aria-pressed="${g===group}">${g==='收藏'?icon('save',16):''}${g}</button>`).join('')}</div>
        <label class="search">${icon('search')}<input type="search" aria-label="搜索图鉴" value="${escape(search)}" placeholder="搜索谬误、规律或英文"></label>
      </div>
      <div id="cards">${cards()}</div>
    </div>`;
  }
  function lessonBody(l,inLibrary) {
    const pair = (zh,en) =>
      (reading==='en'?'':`<p>${zh}</p>`) + (reading==='zh'?'':`<p lang="en">${en}</p>`);
    const text = key => pair(l[key],l.english[key]);
    const label = (zh,en) => `<b>${reading==='en'?'':zh}${reading==='both'?' · ':''}${reading==='zh'?'':`<span lang="en">${en}</span>`}</b>`;
    return `<div class="reading-copy">${text('lesson')}</div>
      <div class="example">${label('容易说成','The mistake')}${text('example')}</div>
      ${guide?.diagnosis(l.id,inLibrary) || ''}
      <div class="example corrected">${label('换个说法','A better way to put it')}${text('fix')}</div>
      <div class="ask">${icon('light',21)}<div>${text('ask')}</div></div>`;
  }
  function lesson(l,inLibrary) {
    const order=inLibrary?guide.studyOrder:lessons;
    const index=order.indexOf(l);
    const eligible=item=>!inLibrary||matchesLesson(item);
    const previous=order.slice(0,index).reverse().find(eligible);
    const next=order.slice(index+1).find(eligible);
    const url=item=>'lesson/'+item.id+(inLibrary?'/library':'');
    const parent=inLibrary?'library/'+l.id:'library';
    return `<div class="narrow">${back(parent,'谬误图鉴')}
    <article class="sheet lesson">
      <div class="spread"><span class="eyebrow">第 ${pad(l.id)} 讲 / 28</span>${star(l.id)}</div>
      ${inLibrary?`<div class="catalog-path">${catalog[guide.primary(l.id).section].title[0]} · ${guide.primary(l.id).name[0]}</div>`:''}
      <h1>${l.title}</h1><div class="english" lang="en">${l.en}</div>
      <div class="reading-credit">
        <button data-action="edition/${l.id}" lang="en">${icon('book',16)}Being Logical · V.${l.id} · p. ${l.page}</button>
        <span>${reading==='en'?'Original study notes':'学习笔记 · 非原文'}</span>
      </div>
      ${languageBar()}
      <div class="reading">${lessonBody(l,inLibrary)}</div>
      <div class="line lesson-actions">${learnButton(l.id)}
        <span class="hint">${dots(l.id)}答对 ${stats(state,poolOf(l.id)).solved} / 3</span>
        ${btn('lesson/'+l.id,'练习这三题 '+icon('arrow'))}
      </div>
    </article><div class="spread adjacent">${previous?back(url(previous),previous.title):'<span></span>'}
    ${next?link(url(next),next.title):link(parent,'回到图鉴')}</div></div>`;
  }

  function explain(item) {
    const q=bank.get(item.key);
    return `<details class="expand"><summary>${hit(item)?'✓':'✕'}　${q.text}</summary>
      <div class="explain">${item.note?`<p>我的想法　${escape(item.note)}</p>`:''}
      ${hit(item)?'':`<p>我的选择　${q.choices[item.selected]}</p>`}<p><b>参考答案　${q.choices[q.answer]}</b></p>
      <p>${q.why}</p>${guide?.answer?.(q) || ''}<p>${q.better}</p>
      ${link('lesson/'+q.lessonId,(compareOnly(q)?'对照阅读 · ':'')+topic(q.lessonId).title)}</div></details>`;
  }
  const missed = item => !!state.progress[item.key]?.wrong;
  const outstanding = (set,list=wrong(state)) => list.filter(q=>set.pool.has(q));
  const hasPending = run => run?.items.some((item,i)=>i>=run.index && item.selected===null && missed(item));
  function reviewButton(key,count) {
    if (!count) return '<span class="no-misses">暂无错题</span>';
    const slot='mistakes-'+key, set=reviews.get(slot), saved=state.runs[slot];
    const label=hasPending(saved)?'继续复习':key==='all'?'复习全部':set.category?'复习本类':'复习 '+count+' 题';
    return `<button data-action="mistakes/${key}" class="${key==='all'?'primary':'drill-btn'}"
      aria-label="${set.title} · ${label}">${label}${key==='all'?icon('arrow',17):''}</button>`;
  }
  function reviewQuestions(list) {
    return `<div class="review-list">${list.map(q=>explain({key:q.key,
      selected:state.progress[q.key].selected,note:state.progress[q.key].note})).join('')}</div>`;
  }
  function review() {
    const list=wrong(state);
    const scope=key=>outstanding(reviews.get('mistakes-'+key),list);
    const sections=catalog?.map(section=>({...section, misses:scope(section.index)}));
    return `<div class="catalog drills notebook${allReviewRules?'':' missed-only'}" id="catalog-top" tabindex="-1">
      <div class="title-row"><h1>错题本 <small>${list.length} 道错题</small></h1>
        ${list.length?reviewButton('all',list.length):link('drills','规则专项')}</div>
      ${list.length?'<p class="muted">展开题目查看解析，或选一条规则复习。答对后自动移出错题本。</p>':
        `<div class="sheet empty">${illustration(0)}<h2>暂时没有错题</h2><p>答错的题会收在这里，重新答对就会移出。</p>
          <a class="primary" href="#drills">按规则练习 ${icon('arrow')}</a></div>`}
      ${!sections?reviewQuestions(list):`
      <div class="catalog-jumps">${sections.map(({index,title,entries,misses})=>
        `<button class="catalog-jump group-${index}" data-action="review-jump/${index}">
          <strong>${title[0]}</strong><small>${entries.length} 条 · ${misses.length} 道错题</small>
        </button>`).join('')}</div>
      <div class="filters" role="group" aria-label="错题显示范围">
        <button data-action="review-filter/missed" class="${allReviewRules?'':'active'}" aria-pressed="${!allReviewRules}">只看有错题的规则</button>
        <button data-action="review-filter/all" class="${allReviewRules?'active':''}" aria-pressed="${allReviewRules}">全部 17 条</button>
      </div>
      ${sections.map(({index,title,entries,misses})=>`<section class="drill-section group-${index}${misses.length?'':' no-errors'}" id="catalog-mistakes-${index}" tabindex="-1">
        <div class="catalog-head"><h2>${catalogName(title)}</h2>${reviewButton(index,misses.length)}</div>
        <div class="drill-rows">${entries.map(({rule,number})=>{
          const items=scope(rule.key);
          return `<div class="mistake-rule${items.length?'':' no-errors'}" id="catalog-mistakes-${rule.key}" tabindex="-1">
            <div class="mistake-head">
              <a href="#rules/${rule.key}/review"><b>${pad(number)}</b><h3>${catalogName(rule.name)}</h3></a>
              ${reviewButton(rule.key,items.length)}
            </div>
            ${items.length?reviewQuestions(items):''}
          </div>`;
        }).join('')}</div>
        <div class="drill-foot"><button data-action="jump/top">回到顶部 ↑</button></div>
      </section>`).join('')}`}
    </div>`;
  }
  // Skip problems fixed in another session without reordering the saved items.
  // The original run index identifies a scored answer across synced devices.
  function reviewView(run) {
    const keep=(item,i)=>item.selected!==null || (i>=run.index && missed(item));
    while (!completed(run) && !keep(run.items[run.index],run.index)) run.index++;
    const index=run.items.slice(0,run.index).filter(keep).length;
    return {...run,items:run.items.filter(keep),index};
  }
  function coverageBar(row) {
    return `<span class="coverage" role="img" aria-label="按最近一次作答，答对 ${row.solved} 题，错题 ${row.wrong} 道，未练 ${row.size-row.seen} 题">
      <i style="width:${row.solved/row.size*100}%"></i><i style="width:${row.wrong/row.size*100}%"></i></span>`;
  }
  function progressFocus(ranked) {
    // Avoid inferring weakness from very few questions. Outstanding mistakes
    // are always actionable, regardless of the number attempted.
    const open=ranked.find(row=>row.wrong);
    const consolidate=ranked.find(row=>row.seen>=3 && row.correct<row.total);
    const row=open || consolidate;
    if(!row) return '';
    const key=row.rule.key;
    const info=`已练 ${row.seen} / ${row.size} 题，累计正确率 ${row.rate}`;
    return `<div class="progress-focus">
      <span class="focus-icon">${icon('target',24)}</span>
      <div><strong>${open?'优先复习':'建议巩固'} · ${row.rule.name[0]}</strong>
        <p>${info}${row.seen<3?'，题量还少':''}</p></div>
      ${open?link('review/'+key,'查看 '+row.wrong+' 道错题'):drillButton(key)}
    </div>`;
  }
  function progressRow(row) {
    const {rule,number,seen,size,wrong,total,correct,rate}=row;
    const key=rule.key;
    return `<article class="outcome group-${rule.section}" id="catalog-progress-${key}" data-progress-rule="${key}" tabindex="-1">
      <a href="#rules/${key}/progress" class="outcome-name"><b>${pad(number)}</b>
        <div><h3>${catalogName(rule.name)}</h3>
        ${progressByRate?`<small>${catalog[rule.section].title[0]}</small>`:''}</div></a>
      <div class="outcome-coverage">
        <div class="spread"><span>已练 ${seen} / ${size} 题</span>
          ${wrong?`<a class="wrong-link" href="#review/${key}" aria-label="查看${rule.name[0]}的 ${wrong} 道错题">错题 ${wrong}${icon('next',13)}</a>`:''}</div>
        ${coverageBar(row)}
      </div>
      <div class="outcome-rate">
        ${total?`<span>正确率 <b>${rate}</b></span>
          <small>答对 ${correct} / ${total} 次${seen<3?'<em>题量少</em>':''}</small>`:
          '<span>未练习</span><small>正确率 —</small>'}
      </div>
      ${drillButton(key)}
    </article>`;
  }
  function progressBreakdown() {
    const groups=C.ruleProgress(state,catalog,drills);
    const ranked=C.accuracyOrder(groups);
    const list=entries=>`<div class="drill-rows">${entries.map(progressRow).join('')}</div>`;
    return `${progressFocus(ranked)}
      <div class="catalog-jumps progress-jumps">${groups.map(row=>
        `<button class="catalog-jump group-${row.index}" data-action="progress-section/${row.index}">
          <strong>${row.title[0]}</strong><span>已练 ${row.seen} / ${row.size} 题</span>
          ${coverageBar(row)}<small>正确率 <b>${row.rate}</b></small>
          <small>错题 ${row.wrong}</small>
        </button>`).join('')}</div>
      <div class="progress-toolbar" id="catalog-progress-list" tabindex="-1">
        <h2>17 条规律和规则</h2>
        <div class="filters" role="group" aria-label="统计顺序">
          <button class="${progressByRate?'':'active'}" data-action="progress-order/group" aria-pressed="${!progressByRate}">按分类</button>
          <button class="${progressByRate?'active':''}" data-action="progress-order/rate" aria-pressed="${progressByRate}">正确率从低到高</button>
        </div>
      </div>
      <div class="coverage-key"><span>最近答对</span><span>当前错题</span><span>未练习</span></div>
      <p class="progress-help">同一道题只算一道已练题。正确率按所有作答计算，含重做。练过的题少于 3 道时，正确率仅供参考。</p>
      ${progressByRate?`<section class="score-section">
        ${ranked.some(r=>r.total)?list(ranked.filter(r=>r.total)):''}
        ${ranked.some(r=>!r.total)?heading('未练习')+list(ranked.filter(r=>!r.total)):''}
      </section>`:groups.map(group=>`<section class="score-section group-${group.index}" tabindex="-1"
        id="catalog-progress-section-${group.index}" data-progress-section="${group.index}">
        <div class="catalog-head"><h2>${catalogName(group.title)}</h2>
          <span>${group.total?`答对 ${group.correct} / ${group.total} 次 · ${group.rate}`:'暂无作答'}</span>
          <button data-action="jump/top">回到顶部 ↑</button></div>
        ${list(group.entries)}
      </section>`).join('')}`;
  }
  function progress() {
    const s=stats(state);
    const count=lessons.filter(l=>stats(state,poolOf(l.id)).solved===3).length;
    const notes = Object.entries(state.progress).filter(([,p])=>p.note);
    return `<div class="catalog scorecard" id="catalog-top" tabindex="-1">
    <div class="title-row"><h1>我的进度</h1><div class="score-links">${link('drills','规则专项')}
      <button class="link" data-action="jump/progress-activity">学习记录${icon('next',16)}</button></div></div>
    <section class="sheet totals">
      <div><b>${s.seen} / ${questions.length}</b><span>已练题数</span></div>
      <div><b>${s.total}</b><span>累计答题次数</span></div>
      <div><b>${s.rate}</b><span>累计正确率</span></div>
    </section>
    ${catalog?progressBreakdown():''}
    <div class="section" id="catalog-progress-activity" tabindex="-1"><h2>学习记录</h2>
      <button class="link" data-action="jump/top">回到顶部 ↑</button></div>
    <section class="sheet activity">
    <div class="spread"><strong>三题全对</strong><span>${count} / 28 讲</span></div>
    <div class="line reading-progress"><div class="spread"><strong>谬误图鉴</strong>
      <a href="#library" class="link">${readCount()} 讲 ${icon('next',16)}</a></div>
      ${meter(state.learned.length,lessons.length)}</div>
    ${heading('最近七天','<span class="hint">每日答题数</span>')}
    <div class="week">${Array.from({length:7},(_,i)=>{
      const date=dateKey(new Date(),i-6), n=state.days[date]||0;
      return `<div class="${n?'trained':''}"><small>${i===6?'今天':date.slice(5).replace('-','/')}</small><b>${n}</b></div>`;
    }).join('')}</div>
    ${catalog?`<div class="line reading-progress"><div class="spread"><strong>规则专项</strong>
      ${link('drills','答对 '+s.solved+' / '+questions.length+' 题')}</div>${meter(s.solved,questions.length)}</div>`:''}
    ${heading('各项训练',`<span class="hint">已练 ${s.seen} / ${questions.length} 题</span>`)}
    ${skills.map((skill,i)=>{
      const pool=questions.filter(q=>q.type===i), t=stats(state,pool);
      return `<button class="skill" data-action="skill/${i}"><span class="spread"><strong>${skill}</strong><span>答对 ${t.solved} / ${pool.length}　${icon('next',14)}</span></span>${meter(t.solved,pool.length)}</button>`;
    }).join('')}
    <p class="muted">选择题正确率统计所有作答。每道题是否答对，以最近一次为准。选择题笔记只留在本机。</p>
    ${openPractice?`<div class="open-links">${link('open-history','开放题点评记录')}${link('open','开始开放式训练')}</div>`:''}
    </section>${notes.length?heading('我的思考')+`<div class="sheet review-list">${notes.map(([key,p])=>explain({key,...p})).join('')}</div>`:''}</div>`;
  }
  function start(title, pool, slot='practice') {
    if (!pool.length) return;
    state.runs[slot]=C.makeRun(title,pool);
    save({kind:'run',slot});
    go(slot);
  }
  // A principle can have comparison reading without directly exemplifying
  // the fallacy in that lesson. Never present that title as the answer.
  function compareOnly(q) {
    return q.supplemental || q.valid || guide?.primary?.(q.lessonId)?.key!==q.rule;
  }
  function quiz(run,set) {
    const {items,index}=run;
    const picker=pickerFor(run);
    const grouped=run===state.runs.daily || !!picker;
    const reviewing=set?.review;
    const parent=reviewing?(set.key==='all'?'review':'review/'+set.key):set?'drills/'+set.key:'home';
    if (completed(run)) {
      if(!items.length) return review();
      const errors=items.filter(i=>!hit(i) && (!reviewing || missed(i)));
      const remaining=reviewing?outstanding(set).length:0;
      const nextAction=errors.length?btn('retry','重做这 '+errors.length+' 题'):
        reviewing?(remaining?btn('mistakes/'+set.key,'复习剩余 '+remaining+' 题'):''):
        set?btn('drill/'+set.key,set.mixed?'再练一组':'再练本条'):btn(picker?.route || 'mix','再练一组');
      return `<div class="narrow"><section class="sheet recap">${illustration(1)}
        <p class="eyebrow">${escape(run.title)} · 本轮完成</p><h1>答对 ${items.filter(hit).length} / ${items.length} 题</h1>
        <p>${reviewing?(remaining?`本次复习范围内还有 ${remaining} 道错题。`:'这个范围内的错题已全部订正。'):
          errors.length?'答错的题已记入错题本。先回想哪里推得太快，再看解析。':'选一句今天听到的话，试着说出它的前提和结论。'}</p>
        <div class="actions">${nextAction}
          <a class="${nextAction?'secondary':'primary'}" href="#${parent}">${reviewing?'返回错题本':set?'返回规则专项':'回到首页'}</a></div>
      </section>${grouped?ruleRecap(items):''}${heading('逐题回顾')}<div class="sheet review-list">${items.map(explain).join('')}</div></div>`;
    }
    const item=items[index], q=bank.get(item.key), l=topic(q.lessonId);
    const category=grouped && catalog ? catalog[ruleSet(q).section] : null;
    const diagnosis=q.supplemental && catalog ? ruleSet(q).name[0]
      : q.valid?'推理成立':compareOnly(q)?'推理有漏洞':l.title;
    const answered=item.selected!==null, correct=hit(item);
    return `<div class="narrow">${back(parent,reviewing?'暂停并返回错题本':set?'暂停并返回规则专项':'暂停并返回')}
    <section class="quiz sheet"><div class="spread"><b>${escape(run.title)}</b><span class="hint">第 ${index+1} / ${items.length} 题</span></div>${meter(index+Number(answered),items.length)}
    <div class="eyebrow">${category?`<span class="daily-category group-${category.index}">${category.title[0]}</span>`:''}${skills[q.type]}　·　${q.scene}</div>
    <blockquote>${q.text}</blockquote>
    <details class="note" ${item.note?'open':''}><summary>先写下你的判断和理由（选填）</summary><textarea maxlength="500" rows="3" aria-label="我的判断和理由" placeholder="结论是什么？依据够吗？有没有其他解释？">${escape(item.note)}</textarea></details>
    <h2>${prompts[q.type]}</h2><div class="choices">${item.order.map((choice,i)=>{
      const picked=item.selected===choice, good=choice===q.answer;
      const mark=answered && (good||picked);
      return `<button class="choice ${mark?good?'correct':'incorrect':''}" data-action="answer/${choice}" ${answered?'disabled':''}><b>${'ABC'[i]}</b><span>${q.choices[choice]}</span>${mark?icon(good?'tick':'close'):''}</button>`;
    }).join('')}</div>
    ${answered?`<div class="feedback ${correct?'good':'bad'}" tabindex="-1" role="status">
    <h3>${correct?'答对了':'再想一步'} · ${diagnosis}</h3><p>${q.why}</p>
    ${guide?.answer?.(q) || ''}
    <p><b>${q.valid?'下次也可以这样想':'试试这样说'}　</b>${q.better}</p>
    <details class="expand"><summary>${compareOnly(q)?'对照阅读':'相关讲解'} · ${l.title}</summary>
    ${reading==='en'?'':`<p>${l.lesson}</p><p>${l.ask}</p>`}
    ${reading==='zh'?'':`<div lang="en"><p><b>${l.en}</b></p><p>${l.english.lesson}</p><p>${l.english.ask}</p></div>`}
    ${guide?link('lesson/'+l.id,reading==='en'?'See the lesson and rule':'查看例子与对应规则'):''}</details></div>
    <div class="actions">${btn('next',(index===items.length-1?'查看结果':'下一题')+icon('arrow'))}</div>`:''}
    </section></div>`;
  }
  function labelStars(){
    document.querySelectorAll('.star').forEach(b=>{
      const saved=b.classList.contains('saved');
      b.setAttribute('aria-pressed',String(saved));
      b.setAttribute('aria-label',(saved?'取消收藏':'收藏')+topic(Number(b.dataset.action.split('/')[1])).title);
    });
  }
  function renderHeader(route) {
    const tab=reviews.has(route)?'review':drills.has(route)?'drills':['lesson','rules'].includes(route)?'library':['daily','practice','mix','check','skill'].includes(route) || route.startsWith('open')?'home':route;
    $('nav').innerHTML=tabs.map(([url,title,symbol])=>`<a href="#${url}" ${tab===url?'aria-current="page"':''}>${icon(symbol)}${title}${url==='review'&&wrong(state).length?`<em>${wrong(state).length}</em>`:''}</a>`).join('');
    $('#streak').innerHTML=icon('fire',19)+`连续 ${C.streak(state)} 天`;
    $('#about').innerHTML=icon('help',22);
  }
  function jumpToCatalog(target,block='start') {
    const element=document.getElementById('catalog-'+target);
    if(!element) return false;
    element.focus({preventScroll:true});
    element.scrollIntoView({block});
    return true;
  }
  function render(keep=false) {
    const [route,id,from,context]=nav();
    renderHeader(route);
    let html;
    if (route==='library') html=library();
    else if(activePicker()) html=mixPage();
    else if(openPractice?.isHere()) html=openPractice.page(route,id);
    else if(route==='drills') html=drillDirectory();
    else if(drills.has(route)) html=state.runs[route]?quiz(state.runs[route],drills.get(route)):drillDirectory();
    else if(route==='rules') html=guide?guide.page(id,from,context==='library'):'<p>逻辑基础还未下载，请联网后刷新。其他练习仍可使用。</p>';
    else if(route==='lesson'&&topic(+id)) html=lesson(topic(+id),!!catalog && from==='library');
    else if(route==='review') html=review();
    else if(reviews.has(route)) html=state.runs[route]?quiz(reviewView(state.runs[route]),reviews.get(route)):review();
    else if(route==='progress') html=progress();
    else if(route==='daily' && dayRun()) html=quiz(state.runs.daily);
    else if(route==='practice' && state.runs.practice) html=quiz(state.runs.practice);
    else html=home();
    main.innerHTML=html;
    labelStars();
    if (!keep) {
      if(openPractice?.isHere()) openPractice.refresh();
      main.focus({preventScroll:true});
      if(route==='drills' && id && jumpToCatalog('drill-'+id,'center')) return;
      if(route==='progress' && id && jumpToCatalog('progress-'+id,id==='activity'?'start':'center')) return;
      if(route==='review' && id) {
        const set=reviews.get('mistakes-'+id);
        if(set && (allReviewRules || outstanding(set).length) && jumpToCatalog('mistakes-'+id)) return;
      }
      if(route==='library' && id && catalog) {
        // A long rule can span several screens. Keep the lesson in view on return.
        if(topic(+id) && jumpToCatalog('lesson-'+id,'center')) return;
        const rule=topic(+id) ? guide.primary(+id).key : id;
        if(jumpToCatalog('rule-'+rule)) return;
      }
      window.scrollTo(0,0);
    }
  }
  function show(title, body) {
    modal.innerHTML=`<div class="spread"><h2 id="dialog-title">${title}</h2>${btn('close',icon('close'),'dismiss')}</div>${body}`;
    modal.querySelector('.dismiss').setAttribute('aria-label','关闭');
    modal.showModal();
  }
  function handle(action) {
    const [kind,param]=action.split('/'), id=Number(param);
    const slot=nav()[0], run=state.runs[slot], item=run?.items?.[run.index];
    if(slot==='daily' && (kind==='answer' || kind==='next') && !dayRun()) { go('home'); return; }
    if(kind==='copy-pair') return copyPair();
    if(kind==='refresh-sync') {
      client.flush().then(()=>{
        if(!client.connected && modal.open && $('#sync-info')) {modal.close();showSync();}
      });
      return;
    }
    if (modal.open) modal.close();
    if(kind.startsWith('open-')) return openPractice?.action(kind,param);
    switch(kind) {
      case 'sync': showSync();break;
      case 'answer-rule': {
        const ref=guide?.reference?.(bank.get(param));
        if(ref) show(ref.title,ref.body);
        break;
      }
      case 'disconnect': client.disconnect();if(openPractice?.isHere()) render(true);break;
      case 'reading':
        if (!['lesson','rules'].includes(slot) || !readingModes.has(param) || reading===param) return;
        reading=param;
        try { storage?.setItem(readingKey,reading); } catch { /* Keep the selection for this session. */ }
        render(true);
        $('.reading-modes [aria-pressed="true"]').focus({preventScroll:true});
        break;
      case 'edition': {
        const l=topic(id);
        if (!l) return;
        show('英文版出处',`<p lang="en"><strong>${l.en}</strong><br>
          D.Q. McInerny, <cite>Being Logical</cite> (2005)<br>Part Five · §${l.id} · p. ${l.page}</p>
          ${l.alias?`<p>相关术语　<span lang="en">${l.alias}</span></p>`:''}
          <p>英文标题和起始页码对应英文版目录。中英文讲解、例子和练习均由本应用独立编写。</p>
          <p lang="en">The heading and page number refer to the 2005 edition. The study notes and examples are written for this app.</p>
          <a href="${edition}" target="_blank" rel="noopener noreferrer">在 Google 图书查看英文版 ↗</a>`);
        break;
      }
      case 'about':
        show('关于逻辑练习室',`<p>先用自己的话说出结论和依据，再选答案。答完对照解析，试着把原话改得更准确。</p>
          <p>答题后，点解析里的规则名称查看详解。规则说明针对题干中的推理，无论你选哪个答案，都可以对照学习。</p>
          <p>「今日五题」${dailyHelp}题库包括 ${normal.length} 道情境题和 ${questions.length-normal.length} 道推理判断题。</p>
          <p>「随机练习」「推理判断」和「题型训练」都可以跨类别多选规则。点「清空」后勾选想练的规则，也可以整类选取。输入题量，或点「全部」练完所选范围内的题目。题量足够时，每条规则至少出一题。</p>
          <p>「题型训练」可切换「找漏洞」「学追问」「改说法」。每种题型分别选题，正确率也按当前题型统计。</p>
          <p>「开放式推理训练」有 34 道独立案例。首次作答只给五项提示。修改至少一项后再提交，AI 按二次作答逐项评分，每项 0–2 分。可对照原稿、修改稿和参考答案。</p>
          <p>练习中的草稿与提示保存在本机。提交需要联网并连接同步。先尝试 OpenAI，云端不可用时支持的 iPhone 会尝试设备端 AI。完成后两次作答和点评一同同步，保留最近 60 次，独立于选择题成绩。</p>
          <p>「推理判断」只出判断题，选题页的正确率也只统计判断题。答题记录会计入「我的进度」，答错的题会进入错题本。</p>
          <p>「规则专项」把 ${questions.length} 道练习题按解析中的主要规则归类。可以逐条练习，也可以选一大类混合练 5 题。各条规则、各类混合练习都能分别暂停和继续，答错的题会进入错题本。</p>
          <p>「错题本」沿用同样的分类。可以复习单条规则、整类或全部错题。复习进度单独保存，一道题在任意练习中答对后，就会从各处的错题列表移出。</p>
          <p>「我的进度」按同样的三大类、17 条规律和规则统计。重做同一道题不增加已练题数，但每次作答都计入正确率。按正确率从低到高排序后，可以直接复习错题或开始专项练习。</p>
          <p>在首页或图鉴打开「逻辑基本规律与推理规则」。每讲的「错在哪里？」会分析例子中的具体问题。点击规则名称即可查看详解。基础自测不计入练习成绩。</p>
          <p>讲解可选中文、中英对照或 English。这台设备会记住你的选择。点击书名可查看英文版出处和页码。</p>
          <p>谬误图鉴按三大类、17 条规律与规则编排。点分类或「定位规则」直接跳转。讲次沿用书中顺序，从图鉴进入后，前后翻页按当前筛选结果和分类顺序排列。</p>
          <p>读完一讲，点「标记为已学」。可在图鉴中筛选「已学」或「未学」，也可以回到讲解页撤销标记。标记不影响答题成绩。</p>
          <p>点击顶部云朵可以连接另一台设备，同步已学标记、练习进度、错题和收藏。填写的想法只在当前浏览器保存。今日五题和规则专项单独保留，其他练习新开一组会替换上一组。</p>
          <p>在 iPhone 的 Safari 分享菜单中选择“添加到主屏幕”，即可从主屏幕打开。</p>
          <p class="line">分类参考 D.Q. 麦克伦尼<a href="https://www.dedao.cn/ebook/detail?id=ORa2P4NNLqmQPG2178z5gvkDndlOxWyYNblWajK6BEVXYRrJpA9M4oybeZpqAKQg">《简单的逻辑学》第五章</a>。练习方式参考<a href="https://www.righthere.co/tools/siwei-liqi">《思维的利器》</a>。讲解、情境和练习均为独立编写。</p>`); break;
      case 'daily-help':
        show('今日五题怎么选？',`<p>${dailyHelp}</p>
          <p>进度按练过的不同题目计算，正确率包括每次作答。还没练过的规则单独安排，不算作答错。</p>
          <p>答错的原题从次日起优先复习。连续答对后，复习间隔依次为 2、5、12 天。今天也可以换一道题练同一条规则。</p>
          <p>开始后，今天的题目就固定了。作答前只显示大类，答题后可以查看具体规则和解析。</p>
          ${link('progress','查看我的进度')}`);
        break;
      case 'daily':
        if(dayRun()) go('daily');
        else start('今日五题',dailyPool(),'daily');
        break;
      case 'mix':
        if(catalog) go('mix');
        else start('随机练习',C.practice(state,normal,10));
        break;
      case 'mix-all': case 'mix-clear': case 'mix-group': case 'mix-rule': case 'mix-count':
        changeMix(kind,param);break;
      case 'mix-start': startMix();break;
      case 'mix-replace': startMix(param);break;
      case 'check':
        if(catalog) go('check');
        else start('推理判断',C.practice(state,checks,8));
        break;
      case 'drill': {
        const target='drill-'+param, set=drills.get(target), saved=state.runs[target];
        if(!set) break;
        if(saved && !completed(saved)) go(target);
        else start(set.name[0],C.drillPool(state,set),target);
        break;
      }
      case 'skills':
        show('选择题型训练',`<p>选择题型后，可跨类多选规则并自定题量。</p>`+scenarioSkills.map((skill,i)=>btn('skill/'+i,`<span><strong>${skill}</strong><small>${prompts[i]}</small></span>${icon('next')}`,'mode')).join('')); break;
      case 'skill':
        if(catalog) go(id===3?'check':'skill/'+id);
        else start(skills[id],C.practice(state,questions.filter(q=>q.type===id),5));
        break;
      case 'lesson': start(topic(id).title,poolOf(id)); break;
      case 'progress-order':
        progressByRate=param==='rate';
        render(true);
        $('.progress-toolbar').scrollIntoView({block:'start'});
        $('.progress-toolbar [aria-pressed="true"]').focus({preventScroll:true});
        break;
      case 'progress-section':
        if(progressByRate) { progressByRate=false;render(true); }
        jumpToCatalog('progress-section-'+param);
        break;
      case 'review-filter':
        allReviewRules=param==='all';
        render(true);
        $('.notebook .filters [aria-pressed="true"]').focus({preventScroll:true});
        break;
      case 'review-jump': {
        const set=reviews.get('mistakes-'+param);
        if(!set) break;
        if(!allReviewRules && !outstanding(set).length) {
          allReviewRules=true;
          render(true);
        }
        jumpToCatalog('mistakes-'+param);
        break;
      }
      case 'mistakes': {
        const target='mistakes-'+param, set=reviews.get(target), saved=state.runs[target];
        if(!set) break;
        if(hasPending(saved)) {
          const current=saved.items[saved.index];
          if(current.selected!==null && !missed(current)) {
            saved.index++;
            reviewView(saved);
            save({kind:'run',slot:target});
          }
          go(target);
        }
        else start(set.title,outstanding(set),target);
        break;
      }
      case 'retry': {
        if(reviews.has(slot)) {
          const errors=run.items.filter(i=>i.selected!==null && !hit(i) && missed(i));
          if(errors.length) start(run.title,errors.map(i=>bank.get(i.key)),slot);
          else go('review');
          break;
        }
        const set=drills.get(slot);
        const title=set?set.name[0]:pickerFor(run)?.title || '再试一次';
        start(title,run.items.filter(i=>!hit(i)).map(i=>bank.get(i.key)),set?slot:'practice');
        break;
      }
      case 'clear': group='全部';search='';render(true);jumpToCatalog('top');break;
      case 'filter': group=param;render(true);break;
      case 'jump': jumpToCatalog(param);break;
      case 'learned': {
        if(slot!=='lesson' || !topic(id)) return;
        const value=!learned(id);
        state.learned=value?[...state.learned,id]:state.learned.filter(n=>n!==id);
        save({kind:'learned',id,value});
        $('.learn-toggle').outerHTML=learnButton(id);
        $('.learn-toggle').focus({preventScroll:true});
        break;
      }
      case 'star':
        state.stars=state.stars.includes(id)?state.stars.filter(n=>n!==id):[...state.stars,id];
        save({kind:'star',id,value:state.stars.includes(id)});render(true);break;
      case 'answer':
        if(!item||!C.record(state,item,id)) return;
        if(item.note.trim()) state.progress[item.key].note=item.note.trim();
        save({kind:'answer',slot});render(true);
        $('.feedback').focus({preventScroll:true});
        $('.feedback').scrollIntoView({block:'start'});
        break;
      case 'next':
        if(!item || item.selected===null) return;
        run.index++;
        if(reviews.has(slot)) reviewView(run);
        save({kind:'run',slot});render();break;
    }
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-action]');
    if(el && !el.disabled) handle(el.dataset.action);
  });
  main.addEventListener('change',e=>{
    if(e.target.id==='catalog-select' && e.target.value) {
      jumpToCatalog(e.target.value);
      e.target.value='';
    }
  });
  main.addEventListener('input',e=>{
    if(e.target.id==='mix-size') editMixSize(e.target);
    else if(e.target.dataset?.openAnswer!==undefined) openPractice?.input(e.target);
    else if(e.target.type==='search') {
      search=e.target.value;
      $('#cards').innerHTML=cards();
      labelStars();
    } else if(e.target.matches('textarea')) {
      const r=state.runs[nav()[0]], item=r.items[r.index];
      item.note=e.target.value;
      if(item.selected!==null) state.progress[item.key].note=item.note.trim();
      save();
    }
  });
  window.addEventListener('hashchange',()=>{if(modal.open)modal.close();render();});
  render();
  beginSync();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./logic-sw.js',{scope:'./logic.html'}).catch(()=> {
      const warning=$('#warning');
      warning.insertAdjacentHTML('afterend','<div class="offline" role="status">离线缓存未启用，请联网使用。</div>');
    });
  }

})();
