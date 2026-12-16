// Open answers use their own journal. Neither drafts nor AI scores belong in
// the multiple-choice queue, and opening this page must never submit a draft.
(() => {
  const draftKey='logic-open-v1', historyKey='logic-open-history-v1';
  const prompts=[
    '结论是什么？','前提是什么？','有哪些隐含假设？',
    '推理有什么漏洞？违反了什么规律或规则？','怎样改写才更严谨？'
  ];
  const short=['结论','前提','隐含假设','推理漏洞','严谨改写'];
  const labels=['待改进','部分到位','到位'];
  const messages={
    auth:'请连接同步后再提交。',ai_unavailable:'服务器暂未开启 AI 点评。',
    ai_busy:'AI 服务暂时限制了请求，请稍后再试。你也可以先对照参考答案。',
    ai_quota:'云端 AI 额度不足。请先对照参考答案，恢复额度后可重新提交。',
    ai_failed:'AI 暂时没能给出完整的五项点评，请稍后重试。',
    storage_unavailable:'服务器暂时无法保存点评，请稍后重试。',
    in_progress:'上一份提交还在处理，请稍后刷新点评记录。',
    rate_limited:'提交较频繁，请稍等再试。',
    id_conflict:'这次提交已有不同的记录，请先查看点评记录。',
    invalid_payload:'请检查五项回答，每项限 600 字。'
  };
  const validId=id=>typeof id==='string' && /^[0-9a-f]{32}$/.test(id);
  const validText=(s,n)=>typeof s==='string' && !!s.trim() && s.length<=n;
  const five=(list,check)=>Array.isArray(list) && list.length===5 && list.every(check);
  const filled=a=>a.filter(s=>s.trim()).length;
  const score=report=>report.feedback.reduce((total,f)=>total+f.rating,0);
  const newId=()=>Array.from(window.crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  function create({client,storage,catalog,go,nav,render,show,escape,btn,link,back,icon,pad}) {
    const bank=new Map(window.logicOpenCases.map(({id,scene,text,rule})=>[id,{key:id,scene,text,rule}]));
    const cases=[...bank.values()];
    const rules=new Map(catalog.flatMap(group=>group.entries.map(({rule,number})=>
      [rule.key,{name:rule.name[0],number,group}])));
    const $=selector=>document.querySelector(selector);
    function validReport(r) {
      return validId(r?.id) && bank.has(r.caseId) && Number.isSafeInteger(r.at) &&
        five(r.answers,s=>validText(s,600)) && five(r.feedback,f=>
          f && [0,1,2].includes(f.rating) && validText(f.comment,300) && validText(f.reference,300));
    }
    function validDraft(d) {
      return validId(d?.id) && Array.isArray(d.ids) && d.ids.length<=cases.length &&
        d.ids.every(key=>bank.has(key)) && Number.isInteger(d.index) && d.index>=0 && d.index<d.ids.length &&
        five(d.answers,s=>typeof s==='string' && s.length<=600);
    }
    function read(key) {
      try { return JSON.parse(storage?.getItem(key) || 'null'); } catch { return null; }
    }
    function write(key,value) {
      try {
        if(!storage) return false;
        storage.setItem(key,JSON.stringify(value));
        return true;
      } catch { return false; }
    }
    const local=read(draftKey), cache=read(historyKey);
    let run=validDraft(local)?local:null;
    let reports=Array.isArray(cache)?cache.filter(validReport).slice(0,60):[];
    let busy='', error='', historyError='', loading=false, sample=null, revision=0, saved=!!storage;
    const active=()=>run && bank.get(run.ids[run.index]);
    const result=()=>run && reports.find(r=>r.id===run.id && r.caseId===active().key);
    const pending=()=>run && (!result() || run.index+1<run.ids.length);
    const isHere=()=>['open','open-history','open-practice','open-report','open-sample','open-self'].includes(nav()[0]);
    const save=()=>{ saved=write(draftKey,run); };
    const state=()=>{
      const progress={};
      for(const r of reports) (progress[r.caseId]??={total:0}).total++;
      return {progress};
    };
    function meta(pool) {
      const seen=pool.filter(q=>reports.some(r=>r.caseId===q.key)).length;
      return seen?`已练 ${seen} / ${pool.length}`:'未练习';
    }
    function resume() {
      if(!pending()) return '';
      const text=result()?'查看点评':busy==='submit'?'正在点评':`已填 ${filled(run.answers)} / 5 项`;
      return `<a class="resume" href="#open-practice">${icon('reset')} 继续开放式训练 · 第 ${run.index+1} / ${run.ids.length} 题 · ${text} ${icon('next')}</a>`;
    }
    function intro() {
      return `<div class="open-links">${link('open-history','点评记录 · '+reports.length)}
        ${btn('open-demo','查看 AI 示范','link')}</div>${resume()}`;
    }
    function begin(ids,index=0) {
      run={id:newId(),ids,index,answers:prompts.map(()=>''),submitted:false};
      error='';
      save();
      go('open-practice');
    }
    function start(pool,replace) {
      if(!pool.length) return;
      if(busy) { go(busy==='demo'?'open-sample':'open-practice'); return; }
      if(pending() && replace!==run.id && (filled(run.answers) || run.ids.length>1)) {
        show('继续上次的开放题？',`<p>开始新一组会替换本机的未完成练习和草稿。已提交的点评仍在记录里。</p>
          <div class="actions"><a class="primary" href="#open-practice">继续原练习</a>
          ${btn('mix-replace/'+run.id,'开始新一组','secondary')}</div>`);
        return;
      }
      begin(pool.map(q=>q.key));
    }
    function input(field) {
      const i=Number(field.dataset.openAnswer);
      if(!run || busy || result() || !prompts[i] || field.dataset.run!==run.id) return;
      if(run.submitted) {
        // Changed answers are a new request. Unchanged retries keep their ID.
        run.id=newId();
        run.submitted=false;
        document.querySelectorAll('[data-open-answer]').forEach(el=>el.dataset.run=run.id);
      }
      run.answers[i]=field.value;
      save();
      const count=filled(run.answers);
      $('#open-progress').textContent=`已填 ${count} / 5 项`;
      $('#open-count-'+i).textContent=field.value.length+' / 600';
      $('#open-submit').disabled=count!==5;
      $('#open-compare').hidden=count!==5;
      $('#open-saved').textContent=saveLabel();
      $('#open-error').textContent=error='';
    }
    const saveLabel=()=>saved?'草稿仅存本机':'本机无法保存草稿，请勿关闭页面';
    function scenario(q) {
      const {group}=rules.get(q.rule);
      return `<section class="open-stem"><div class="eyebrow"><span class="daily-category group-${group.index}">${group.title[0]}</span>${escape(q.scene)}</div>
        <blockquote>${escape(q.text)}</blockquote></section>`;
    }
    function exercise() {
      if(!run) return empty('还没有开始练习');
      if(result()) return review(result(),true);
      const locked=!!busy;
      return `<div class="narrow open-work">${back('open','暂停并返回选题')}
        <div class="title-row"><h1>开放式推理训练</h1><span class="hint">第 ${run.index+1} / ${run.ids.length} 题</span></div>
        ${scenario(active())}
        <section class="sheet open-writing">
          <div class="spread"><strong id="open-progress">已填 ${filled(run.answers)} / 5 项</strong><small id="open-saved">${saveLabel()}</small></div>
          ${prompts.map((title,i)=>`<div class="open-answer">
            <label for="open-field-${i}"><b>${pad(i+1)}</b>${title}</label>
            <textarea id="open-field-${i}" data-open-answer="${i}" data-run="${run.id}" maxlength="600"
              rows="${i===3?4:3}" required ${locked?'readonly':''} placeholder="写下你的${i===4?'改写':'分析'}…">${escape(run.answers[i])}</textarea>
            <small id="open-count-${i}">${run.answers[i].length} / 600</small></div>`).join('')}
          <p class="muted">提交后，题目和回答将发送给 OpenAI 点评。云端暂不可用时，支持的 iPhone 会尝试使用设备端 AI。最近 60 次回答和点评会同步到已连接的设备。请勿填写姓名、联系方式等隐私信息。</p>
          <div id="open-error" role="alert">${escape(error)}</div>
          <div class="open-submit-row">
            ${!client.connected?btn('sync','连接同步','secondary'):''}
            <button id="open-submit" class="primary" data-action="open-submit" ${locked || filled(run.answers)!==5?'disabled':''}>
            ${locked?'AI 正在逐项点评…':'提交给 AI 点评'}</button>
          </div>
          <div id="open-compare" ${locked || filled(run.answers)!==5?'hidden':''}>
            ${link('open-self','只对照参考答案，不提交')}
          </div>
          ${locked?'<p class="muted" role="status">正在核对五项回答。你可以稍后在「点评记录」里查看结果。</p>':''}
        </section></div>`;
    }
    function selfReview() {
      if(!run || busy || filled(run.answers)!==5) return empty('请先完成五项回答。');
      const q=active(), rule=rules.get(q.rule);
      const {reference}=window.logicOpenCases.find(c=>c.id===q.key);
      return `<div class="narrow open-work">${back('open-practice','返回作答')}
        <h1>对照自评</h1>
        <p class="muted">以下是题库参考答案。自评不调用 AI，不计分，也不写入点评记录。</p>
        ${scenario(q)}
        ${link('rules/'+q.rule,pad(rule.number)+'　'+rule.name)}
        ${prompts.map((title,i)=>`<section class="sheet open-review">
          <h2>${pad(i+1)}　${title}</h2>
          <h3>你的回答</h3><p>${escape(run.answers[i])}</p>
          <div class="open-reference"><h3>参考答案</h3><p>${escape(reference[i])}</p></div>
        </section>`).join('')}
        <div class="actions"><a class="primary" href="#open-practice">返回作答</a>
        ${run.index+1<run.ids.length?btn('open-skip','不保存本题，练下一题','secondary'):link('open','返回选题')}</div>
      </div>`;
    }
    function review(report,current=false,demo=false) {
      if(!report) return empty(loading?'正在读取点评…':'未找到这份点评');
      const q=bank.get(report.caseId), rule=rules.get(q.rule);
      const next=current && run.index+1<run.ids.length;
      return `<div class="narrow open-work">
        ${back(demo?'open':'open-history',demo?'返回选题':'点评记录')}
        <div class="title-row"><h1>${demo?'AI 示范点评':'五项点评'}</h1><strong class="open-score">${score(report)} / 10 分</strong></div>
        ${demo?'<p class="muted">以下回答来自示范案例，不计入个人记录。</p>':''}
        ${scenario(q)}
        <div class="open-rule">${link('rules/'+q.rule,pad(rule.number)+'　'+rule.name)}
          <small>${report.source==='device'?'Apple 设备端 AI':'OpenAI'} · 每项 0–2 分，点评仅供参考。</small></div>
        ${report.feedback.map((item,i)=>`<section class="sheet open-review">
          <div class="spread"><h2>${pad(i+1)}　${prompts[i]}</h2><b class="rating r${item.rating}">${labels[item.rating]} · ${item.rating} 分</b></div>
          <h3>${demo?'示范作答':'你的回答'}</h3><p>${escape(report.answers[i])}</p>
          <h3>AI 点评</h3><p>${escape(item.comment)}</p>
          <div class="open-reference"><h3>参考答案</h3><p>${escape(item.reference)}</p></div>
        </section>`).join('')}
        <div class="actions">${next?btn('open-next','下一题 · '+(run.index+2)+' / '+run.ids.length):'<a class="primary" href="#open">返回选题</a>'}
          ${!demo && !pending()?btn('open-retry/'+report.caseId,'重新作答','secondary'):''}
          ${link('open-history','点评记录')}</div></div>`;
    }
    function empty(message) {
      return `<div class="narrow open-work">${back('open','返回选题')}<p role="status">${message}</p></div>`;
    }
    function history() {
      const count=new Set(reports.map(r=>r.caseId)).size;
      return `<div class="narrow open-work">${back('open','返回选题')}
        <div class="title-row"><h1>点评记录</h1>${btn('open-refresh',loading?'读取中…':'刷新','link')}</div>
        <p class="muted">按最近 60 次提交统计。每项满分 2 分，独立于选择题正确率。</p>
        ${resume()}${historyError?`<p class="open-warning" role="status">${escape(historyError)}</p>`:''}
        ${!client.connected?btn('sync','连接同步','secondary'):''}
        ${reports.length?`<section class="sheet open-summary"><h2>已练 ${count} / ${cases.length} 道案例</h2>
          ${short.map((title,i)=>{
            const avg=reports.reduce((sum,r)=>sum+r.feedback[i].rating,0)/reports.length;
            return `<div><span>${title}</span><span class="meter"><i style="width:${avg*50}%"></i></span><b>${avg.toFixed(1)}</b></div>`;
          }).join('')}</section>
          ${reports.map(r=>{
            const q=bank.get(r.caseId);
            return `<a class="sheet open-record" href="#open-report/${r.id}">
              <div class="spread"><strong>${rules.get(q.rule).name}</strong><b>${score(r)} / 10 分</b></div>
              <p>${escape(q.text)}</p><small>${escape(q.scene)} · ${new Date(r.at).toLocaleString('zh-CN')}</small></a>`;
          }).join('')}`:`<p role="status">${loading?'正在读取点评…':'还没有点评。完成一组五问后，在这里回顾回答和建议。'}</p>`}
      </div>`;
    }
    function page(route,id) {
      if(route==='open-history') return history();
      if(route==='open-self') return selfReview();
      if(route==='open-report') return review(reports.find(r=>r.id===id));
      if(route==='open-sample') return sample?review(sample,false,true):
        empty(busy?'正在生成五项示范点评…':error || '请在选题页重新获取示范。');
      return exercise();
    }
    async function refresh() {
      if(!client.connected || !isHere() || loading || busy) return;
      const version=revision, before=result();
      loading=true;
      try {
        const data=await client.openRequest();
        if(version!==revision) return;
        if(!Array.isArray(data.reports) || !data.reports.every(validReport)) throw Error('invalid');
        reports=data.reports.slice(0,60);
        write(historyKey,reports);
        historyError=data.available===false?messages.ai_unavailable:'';
      } catch { historyError='暂时无法同步，当前显示本机保留的点评。'; }
      finally {
        loading=false;
        const [route]=nav();
        if(isHere() && !busy && document.activeElement?.id!=='mix-size' &&
           (route!=='open-practice' || (!before && result()))) render(true);
      }
    }
    async function submit(demo=false) {
      if(busy || (!demo && (!run || result() || filled(run.answers)!==5))) return;
      if(!client.connected) { show('需要连接同步',`<p>草稿只在这台设备上。连接后，请再次点击提交。</p>${btn('sync','连接同步')}`); return; }
      error='';
      const payload=demo?{sample:true}:{id:run.id,caseId:active().key,answers:run.answers.map(s=>s.trim())};
      if(!demo) { run.submitted=true; save(); }
      busy=demo?'demo':'submit';
      revision++;
      if(demo) { sample=null; go('open-sample'); } else render(true);
      try {
        const {report}=await client.openRequest(payload);
        if(!validReport(report) || (!demo && (report.id!==payload.id || report.caseId!==payload.caseId ||
          report.answers.some((s,i)=>s!==payload.answers[i])))) throw Error('ai_failed');
        if(demo) sample=report;
        else {
          reports=[report,...reports.filter(r=>r.id!==report.id)].slice(0,60);
          write(historyKey,reports);
          historyError='';
        }
      } catch(e) {
        error=messages[e.message] || '网络连接中断，请联网后重试。';
      } finally {
        busy='';
        if(isHere()) render(!!error);
      }
    }
    function action(kind,param) {
      if(kind==='open-submit') return submit();
      if(kind==='open-demo') return submit(true);
      if(kind==='open-refresh') return refresh();
      if(busy) return;
      if(kind==='open-next' && result() && pending()) begin(run.ids,run.index+1);
      if(kind==='open-skip' && run && filled(run.answers)===5 && run.index+1<run.ids.length) begin(run.ids,run.index+1);
      if(kind==='open-retry' && bank.has(param) && !pending()) begin([param]);
    }
    return {cases,state,meta,resume,intro,start,input,page,action,refresh,isHere};
  }
  window.logicOpen={create};
})();
