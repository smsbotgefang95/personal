'use strict'
// One annotation per source. Reverse links and counts are projections, never copies.
window.LifeValues=function({state,getState,data,stories,areas,plans,goals,livePlan,reviewPeriod,now,
  esc,btn,link,cover,planId,drafts,persistDrafts,change,undo,render,savePlanEdit,notify}) {
  const titles={values:'Personal Values & Life Principles',core:'My Core Values',rules:'My Life Principles',
    align:'Values & Goals Alignment',choices:'Values-Based Decision Journal',living:'Living My Values',
    integrity:'Values Review & Personal Integrity'}
  const db=data.valuesLibrary||{}
  const all=Object.values(db)
  const byDate=(a,b)=>(b.date||"").localeCompare(a.date||"")
  const list=kind=>all.filter(x=>x.kind===kind).sort(byDate)
  const values=list('value').sort((a,b)=>Number(b.core)-Number(a.core)||a.rank-b.rank)
  const core=values.filter(x=>x.core)
  const rules=list('principle')
  const reviews=list('review')
  const sources=new Map()
  const add=(key,type,title,date,action,ref,active=false,extra={})=>
    sources.set(key,{key,type,title,date,action,ref,active,...extra})
  for(const [id,g] of Object.entries(goals)) add('goal:'+id,id==='vision'?'Vision':'Goal',g.title,g.changed,'seeGoal',id,g.status==='Active')
  for(const [id,{plan:p}] of plans) add('plan:'+id,'Commitment',p.title,p.start,'seePlan',id,livePlan(p,now),{independent:!!p.alignment?.at(-1)?.independent})
  for(const [slot,f] of Object.entries(data.focus||{})) {
    const [unit,d]=slot.split(':'), week=unit==='week'
    for(const x of f.items) if(!x.to) add('item:'+x.id,week?'Weekly priority':'Daily intention',x.title,d,'fwOpen',
      (week?'fwWeek:':'fwDay:')+d,d===(week?reviewPeriod('Weekly',now).start:now)&&x.status!=='Released')
  }
  for(const x of stories) add('entry:'+x.id,x.raw.decision?'Decision':x.lesson.trim()?'Lesson':'Memory',
    x.title,x.date,'read',x.id,false,{story:x})
  const refs=x=>x?.refs||[]
  const connected=(s,id)=>refs(db[s.key]).includes(id)
  const entries=[...sources.values()].sort(byDate)
  const work=entries.filter(s=>!s.story)
  const supports=id=>work.filter(s=>connected(s,id))
  const gaps=core.filter(x=>!supports(x.id).some(s=>s.active))
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const box=(t,h)=>'<article class="lc-box"><h3>'+esc(t)+'</h3>'+h+'</article>'
  const fold=(t,h)=>'<details class="pg-fold"><summary>'+esc(t)+'</summary>'+h+'</details>'
  const row=h=>'<div class="le-row">'+h+'</div>'
  const button=(a,t,v='',c='le-ghost')=>btn(a,esc(t),c,v)
  const open=id=>db[id]?link('pvDetail',db[id].title,id):''
  const source=s=>s?link(s.action,(s.date||"")+" · "+s.type+' · '+s.title,s.ref):note('Source unavailable')
  const edit=s=>button('pvEdit',s.story?'Reflect on values':'Link values & principles',s.key)
  function related(key) {
    const s=sources.get(key)
    if(!s) return ''
    const r=db[key]
    return row(edit(s)+refs(r).map(open).join('')+rules.filter(p=>p.origin===key).map(p=>open(p.id)).join('')+
      (r?link('pvDetail',r.independent?'Intentionally independent':'View alignment history',key):''))
  }
  const prompts={value:{definition:'My definition',why:'Why it matters',live:'What living it looks like',compromise:'What compromising it looks like'},
    principle:{why:'My reasoning',experience:'Originating experience or lesson',examples:'Examples',exceptions:'Exceptions',bounds:'Boundaries'},
    decision:{alternatives:'Alternatives',conflict:'Where do my values conflict?',sacrifice:'What am I sacrificing?',regret:'What might I regret in five years?',advice:'Advice from my future self',reason:'My reasoning',alignment:'Looking back, how aligned was my choice?'},
    review:{how:'How well did I live this value?',proud:'Moments I’m proud of',compromise:'Where did I compromise?',obstacles:'What got in the way?',next:'What will I change?',matters:'Does this still matter to me?'}}
  const moments=['Lived my value','Challenged my value','Compromised my value','Reaffirmed my value','Changed my perspective']
  const stages=['Practicing','Established','Revised','Retired']
  const ref=state.ref, current=db[ref], target=sources.get(ref)
  const draftKey='values:'+ref
  const draft=drafts[draftKey]
  const kindOf=id=>id.split(':')[0].split('-')[0]
  const formKind=current?.kind||(target?'annotation':kindOf(ref))
  const fieldsFor=(kind,s)=>kind==='annotation'?{...(s?.story?.raw.decision?prompts.decision:{}),reflection:'Personal reflection'}:prompts[kind]
  function editor() {
    const kind=formKind
    if((kind==='annotation'||ref.includes(':'))&&!target) return note('The linked record is unavailable.')
    const x=draft?.fields||current||state.initial||{}
    if(kind==='annotation'&&state.addLink&&!draft&&!refs(x).includes(state.addLink))
      return editorWithLink({...x,refs:[...refs(x),state.addLink]})
    return editorWithLink(x)
  }
  function editorWithLink(x) {
    const kind=formKind
    const field=(name,label,type='textarea',attrs='')=>`<label class="le-field">${esc(label)}${type==='textarea'?
      `<textarea rows="2" name="${name}">${esc(x[name]||'')}</textarea>`:
      `<input type="${type}" name="${name}" value="${esc(x[name]??'')}" ${attrs}>`}</label>`
    const select=(name,label,options)=>`<label class="le-field">${esc(label)}<select name="${name}">${options.map(([id,t])=>
      `<option value="${esc(id)}" ${x[name]===id?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`
    const choices=options=>options.map(t=>[t,t])
    const check=(name,t,id,on)=>`<label class="fw-choice"><input type="checkbox" name="${name}" value="${esc(id)}" ${on?'checked':''}>${name==='areas'?window.lifeAreaLabel(t):esc(t)}</label>`
    const tags=xs=>xs.map(v=>check('refs',v.title,v.id,refs(x).includes(v.id))).join('')
    const decision=target?.story?.raw.decision
    const fields=fieldsFor(kind,target)
    let body=''
    if(kind==='value') body=field('title','Value name','text')+row(check('core','Core value · up to five','yes',x.core))+
      field('rank','Priority · 1 is highest','number','min="1"')+
      fold('Related life areas',window.orderLifeAreas(areas).map(a=>check('areas',a,a,x.areas?.includes(a))).join(''))
    if(kind==='principle') body=field('title',ref==='principle-mission'?'What am I here to do, and for whom?':'My principle')+select('status','Practice',choices(stages))+
      select('origin','Original memory or lesson',[['','No source'],...(x.origin&&!sources.has(x.origin)?[[x.origin,'Earlier source unavailable']]:[]),...entries.filter(s=>s.story).map(s=>[s.key,s.date+' · '+(s.story.lesson||s.title)])])+
      tags(values)
    if(kind==='review') body=select('value','Value',values.map(v=>[v.id,v.title]))+
      select('score','My assessment · optional',[['','No rating'],...choices(Array.from({length:10},(_,i)=>String(i+1)))])
    if(kind==='annotation') {
      body=source(target)+(target.type==='Commitment'?check('independent','Intentionally independent','yes',x.independent):'')+
        (target.story?select('moment','Living my values',[['','No marking'],...choices(moments)]):'')+
        box('Values',values.map(v=>check('refs',v.title,v.id,refs(x).includes(v.id))+
          (decision?select('impact-'+v.id,'Impact · '+v.title,[['','Unrated'],...choices(['Positive','Negative','Uncertain'])]):'')).join('')||note('Define a value in My Core Values.'))+
        box('Principles',tags(rules)||note('No principles yet.'))
      if(decision) body+=box('Decision Journal',note('Expected · '+(decisionText(target,'expected')))+note('Actual · '+decisionText(target,'actual'))+link('edit','Edit expected and actual outcomes',target.ref))
    }
    cover(ref==='principle-mission'?'Mission':target?.title||({value:'Core value',principle:'Life principle',review:'Integrity review'})[kind],'Your words · saved privately')
    return `<form id="pv-form" class="le-form">${body}
      ${field('date',kind==='principle'?'Adopted':kind==='value'?'Effective date':'Reflection date','date')}
      ${Object.entries(fields).map(([k,t])=>field(k,t)).join('')}
      <p class="le-error" role="alert"></p>${row(button('pvSave','Save','', 'le-go')+button('pvDiscard',state.confirmDiscard?'Confirm discard':'Discard draft'))}
      <small id="pv-status">${draft?'Draft restored':''}</small></form>`
  }
  const decisionText=(s,k)=>s.story.raw[k]||'Not recorded'
  function read() {
    const f=new FormData(document.querySelector('#pv-form'))
    return {...Object.fromEntries(f),refs:f.getAll('refs'),areas:f.getAll('areas'),core:f.has('core'),independent:f.has('independent')}
  }
  async function remember() {
    const el=document.querySelector('#pv-status')
    state.confirmDiscard=false
    drafts[draftKey]={fields:read(),id:'',areas:[],originalAreas:[],base:state.base}
    el.textContent=await persistDrafts()?'Draft saved':'Draft unavailable · save before leaving'
  }
  async function save(prepare) {
    const x=read(), kind=formKind
    const fail=t=>{const el=document.querySelector('#pv-form .le-error');el.textContent=t;el.scrollIntoView({block:'nearest'})}
    if(!Journal.equal(state.base,current||null)) return fail('This record changed. Your draft is kept. Compare the saved version before discarding.')
    if(!Journal.validDate(x.date)) return fail('Choose a valid date.')
    if(kind==='value'||kind==='principle') {
      x.title=x.title.trim()
      if(!x.title) return fail('Enter a name or statement.')
      if(all.some(v=>v.kind===kind&&v.id!==ref&&v.title.toLowerCase()===x.title.toLowerCase())) return fail('This already exists. Open it to edit.')
    }
    if(kind==='value') {
      if(!Number.isSafeInteger(+x.rank)||+x.rank<1) return fail('Choose a positive whole priority.')
      if(x.core&&core.filter(v=>v.id!==ref).length>=5) return fail('Five core values selected. Uncheck another first or save this as an additional value.')
    }
    if(kind==='annotation') {
      if(!target) return fail('Source unavailable.')
      if(x.independent&&x.refs.length) return fail('Clear the links to mark this independent.')
      if(x.moment&&!x.refs.some(id=>db[id]?.kind==='value')) return fail('Choose a value for this moment.')
      if(values.some(v=>x['impact-'+v.id]&&!x.refs.includes(v.id))) return fail('Select each value you assessed.')
      x.title=target.title
      if(!target.story?.raw.decision && current) {
        for(const k of Object.keys(current)) if(k.startsWith('impact-')||Object.hasOwn(prompts.decision,k)) x[k]=current[k]
      }
    }

    if(kind==='review') {
      if(!db[x.value]) return fail('Choose a value.')
      x.title=db[x.value].title+' · '+x.date
      x.refs=[x.value]
    }
    const {history=[],...previous}=current||{}
    const value={...x,kind,id:ref,updated:now,history:current?[previous,...history]:[]}
    const op={type:'values',id:ref,before:current||null,value}
    if(prepare)return prepare(op)
    if(!await savePlanEdit(op)) return
    delete drafts[draftKey]
    if(!await persistDrafts()) notify('Saved. Could not clear the local draft.')
    undo()
    render()
  }
  function snapshot(x) {
    const s=sources.get(x.id)
    return note(x.date+' · '+x.title)+
      (x.kind==='value'?'<p class="le-mini">'+(x.core?'Core':'Additional')+' · Priority '+esc(x.rank)+' · '+window.orderLifeAreas(x.areas).map(window.lifeAreaLabel).join(', ')+'</p>':'')+
      (x.status?note(x.status):'')+(x.origin?source(sources.get(x.origin)):'')+
      (x.score?note('My rating · '+x.score+'/10'):'')+
      (x.independent?note('Intentionally independent'):'')+(x.moment?note(x.moment):'')+
      row(refs(x).map(id=>open(id)+(x['impact-'+id]?note(x['impact-'+id]):'')).join(''))+
      Object.entries(fieldsFor(x.kind,s)||{}).map(([k,t])=>x[k]?'<p class="pg-text"><strong>'+esc(t)+'</strong><br>'+esc(x[k])+'</p>':'').join('')
  }
  function detail() {
    if(!current||current.kind==='annotation'&&!target) return note('Record unavailable.')
    cover(current.title,current.kind==='principle'?'Life principle':'Values & Principles')
    const links=entries.filter(s=>connected(s,ref))
    const trace=links.map(s=>({date:s.date,html:source(s)+note([db[s.key].moment,s.story?.lesson].filter(Boolean).join(' · '))+link('pvDetail','Open reflection & links',s.key)}))
    for(const item of list('annotation')) {
      if(!sources.has(item.id)) continue
      for(const v of [item,...item.history]) if(refs(v).includes(ref)&&v.reflection)
        trace.push({date:v.date,html:note(v.date+' · '+v.reflection)+link('pvDetail','Reflection history',v.id)})
    }
    for(const x of [...rules,...reviews]) if(refs(x).includes(ref)) trace.push({date:x.date,html:note(x.date)+open(x.id)})
    return box('Current',snapshot(current)+row(button('pvEdit','Edit',ref)+(target?source(target):'')))+
      (['value','principle'].includes(current.kind)?box('Connections over time',fold('Connect a record',note('Select a source, review its links and save.')+
        '<label class="le-field">Find a goal, commitment, priority, intention or entry<input type="search" id="pv-source"></label><div id="pv-matches">'+matches('')+'</div>')+
        (trace.sort(byDate).map(t=>'<article class="pg-event">'+t.html+'</article>').join('')||note('No linked records yet.'))):'')+
      fold('Earlier versions · '+current.history.length,current.history.map(x=>box('Saved '+x.updated,snapshot(x))).join(''))
  }
  function matches(term) {
    return entries.filter(s=>!connected(s,ref)&&[s.type,s.date,s.title,s.story?.lesson].join(' ').toLowerCase().includes(term))
      .slice(0,15).map(s=>link('pvConnect',[s.type,s.date,s.title].filter(Boolean).join(' · '),s.key)).join('')||note('No matches.')
  }
  const group=(t,xs,fn)=>fold(t+' · '+xs.length,xs.map(fn).join('')||note('None recorded.'))
  const activity=s=>box(s.title,source(s)+related(s.key))
  const active=id=>supports(id).filter(s=>s.active&&['Goal','Commitment'].includes(s.type))
  function alignment() {
    const plans=work.filter(s=>s.type==='Commitment')
    const missing=work.filter(s=>s.type==='Goal'&&!refs(db[s.key]).some(id=>db[id]?.kind==='value'))
    return box('Alignment Review',note('Current activity includes active goals and commitments, this week’s priorities and today’s intentions.')+
      group('Core values with active goals or commitments',core.filter(v=>active(v.id).length),v=>row(open(v.id)+active(v.id).map(source).join('')))+
      group('Values without current activity',values.filter(v=>!supports(v.id).some(s=>s.active)),v=>open(v.id))+
      group('Goals without values',missing,activity)+
      group('Connected priorities and intentions',work.filter(s=>s.key.startsWith('item:')&&refs(db[s.key]).length),activity)+
      group('Intentionally independent',plans.filter(s=>s.independent||db[s.key]?.independent),activity))+
      box('Connect a record',['Vision','Goal','Commitment','Weekly priority','Daily intention'].map(t=>group(t,work.filter(s=>s.type===t),activity)).join('')+
        row(link('vision','Life Vision')+link('commitments','Personal Commitments')+link('fwOpen','Today & This Week','fwHome:'+now)))
  }
  function integrity() {
    return note('Choose a value to reflect on. Only ratings you enter appear in trends.')+
      (values.map(v=>{
        const links=supports(v.id), past=reviews.filter(x=>x.value===v.id)
        const trend=past.filter(x=>x.score).reverse().map(x=>link('pvDetail',x.date+' · '+x.score+'/10',x.id))
        return box(v.title,open(v.id)+note(links.filter(s=>s.type==='Goal').length+' goals · '+
          links.filter(s=>s.type==='Commitment'&&s.active).length+' active commitments · '+
          entries.filter(s=>connected(s,v.id)&&db[s.key].moment).length+' moments')+
          button('pvReview','Review this value',v.id)+
          (trend.length?row(trend.join(' → ')):note('No ratings yet.'))+group('Past reflections',past,x=>open(x.id)))
      }).join('')||box('Begin with one value',note('Look back at proud moments, compromises and obstacles. You can add a 1–10 rating, or keep just your reflection.')+link('pvPage','Define my values','core')))
  }
  function journal(decisions) {
    const xs=entries.filter(s=>s.story&&(!decisions||s.story.raw.decision))
    return row(decisions?button('decide','New decision')+link('decisions','Decision Journal'):button('new','New memory')+button('write','New journal entry'))+
      note('Choose an entry below or save a new one first. Open its values reflection to link it.')+
      (decisions?note('Explore alternatives, conflicts, sacrifices and future regrets. Revisit expected and actual results.'):'')+
      '<label class="le-field">Find an entry<input id="pv-find" type="search"></label><div id="pv-results">'+results(xs,'')+'</div>'
  }
  function results(xs,q) {
    const matches=xs.filter(s=>[s.date,s.title,s.story.lesson,s.story.note].join(' ').toLowerCase().includes(q))
    return matches.slice(0,state.limit||20).map(s=>box(s.title,source(s)+related(s.key)+
      (db[s.key]?.moment?note(db[s.key].moment):''))).join('')+
      (matches.length>(state.limit||20)?button('pvMore','Show more'):'')||note('No matching entries.')
  }
  function search() {
    const picker=document.querySelector('#pv-source')
    if(picker) {
      document.querySelector('#pv-matches').innerHTML=matches(picker.value.toLowerCase())
      return
    }
    const q=document.querySelector('#pv-find').value.toLowerCase()
    document.querySelector('#pv-results').innerHTML=results(entries.filter(s=>s.story&&(ref!=='choices'||s.story.raw.decision)),q)
  }
  function coreTitle(title) {
    const first=Array.from(title)[0]
    if(!first || !/^[A-Za-z]$/.test(first)) return esc(title)
    const narrow=/^i$/i.test(first)?' pv-narrow':''
    return '<svg class="pv-initial'+narrow+'" width="36" height="40" viewBox="0 0 36 40" fill="currentColor">'+
      '<path d="M30 0Q30 7 36 7Q30 8 30 15Q29 8 24 7Q29 7 30 0M5 3Q5 7 9 7Q5 7 5 11Q5 7 1 7Q5 7 5 3"/><circle cx="23" cy="2" r="1"/>'+
      '<text x="18" y="30" text-anchor="middle">'+esc(first)+'</text></svg>'+esc(title.slice(1))
  }
  function library() {
    const additional=values.filter(v=>!v.core)
    const principles=rules.filter(v=>v.id!=='principle-mission')
    const item=v=>{
      const description=v.kind==='value'?v.definition:v.why
      const title=core.includes(v)?'<span class="pv-core-title">'+coreTitle(v.title)+'</span>':v.kind==='principle'?'<span>'+esc(v.title)+'</span>':'<strong>'+esc(v.title)+'</strong>'
      return '<li><div class="pv-item"><div>'+title+
        (description?note(description):'')+'</div>'+
        button('pvEdit',drafts['values:'+v.id]?'Continue draft':'Edit',v.id)+'</div></li>'
    }
    const listOf=items=>'<ol>'+items.map(item).join('')+'</ol>'
    const section=(key,kind,items,empty,extra='')=>{
      if(ref && ref!==key)return ''
      const pending=Object.keys(drafts).filter(k=>k.startsWith('values:'+kind+'-') &&
        k!=='values:principle-mission' && !db[k.slice(7)])
      return '<section class="pv-list"><header>'+
        (ref==='rules'?'':'<h2>'+esc(titles[key])+'</h2>')+
        button('pvNew',kind==='value'?'New value':'New principle',kind,'le-go')+'</header>'+
        (items.length?listOf(items):note(empty))+extra+
        pending.map(k=>row(link('pvEdit','Continue draft · '+(drafts[k].fields.title||drafts[k].fields.date),k.slice(7)))).join('')+'</section>'
    }
    return section('core','value',core,'Choose up to five values that matter most to you.',
      additional.length?fold('Additional values ('+additional.length+')',listOf(additional)):'')+
      section('rules','principle',principles,'What guides your choices?')
  }
  function page() {
    const section=state.view==='values'?'values':ref
    const wrap=h=>'<div class="le-length pg pv-page le-form">'+h+'</div>'
    if(state.view==='pvEditor') return wrap(editor())
    if(state.view==='pvRecord') return wrap(detail())
    cover(titles[section==='values' && ref?ref:section],section==='values'?'What matters to me':'Values & Principles')
    const card=v=>box(v.title,note(v.status||((v.core?'Core':'Additional')+' · Priority '+v.rank))+
      row(link('pvDetail','Connections & history',v.id)+button('pvEdit','Edit',v.id)))
    const views={
      values:library,
      core:()=>row(button('pvNew','New value','value','le-go')+note(core.length+' of 5 core · Keep additional values here too.'))+(values.map(card).join('')||box('What matters most?',note('Name a value in your own words. Describe why it matters, when you live it and what compromise looks like.'))),
      rules:()=>row(button('pvNew','New principle','principle','le-go')+link('lessons','Create from Lessons Library'))+note('Practicing · Established · Revised · Retired')+(rules.map(card).join('')||box('What guides my choices?',note('Write a principle or start with a saved lesson. Keep the original experience, examples and boundaries together.'))),
      align:alignment,choices:()=>journal(true),living:()=>journal(false),integrity
    }
    return wrap(views[section]())
  }
  function dashboard() {
    const live=rules.filter(x=>x.status!=='Retired'&&x.date<=now)
    const selected=live[Math.floor(Date.parse(now)/86400000)%live.length]
    const recent=new Set([...reviews,...list('annotation').filter(x=>sources.has(x.id)&&(x.reflection||x.moment))].sort(byDate).flatMap(refs).filter(id=>db[id]?.kind==='value'))
    return '<section class="lc-box pv-summary">'+row(link('values','Values & Principles')+button('pvPage','Record a moment','living'))+
      (core.length?row(core.map(v=>open(v.id)).join('')):note('Choose up to five core values.'))+
      (selected?link('pvDetail','Today’s principle · '+selected.title,selected.id):'')+
      (recent.size?note('Recently reflected · '+[...recent].slice(0,3).map(id=>db[id].title).join(', ')):'')+
      row(link('pvPage','Core gaps · '+gaps.length,'align')+link('pvPage','Last review · '+(reviews[0]?.date||'None yet'),'integrity'))+'</section>'
  }
  async function act(a,v) {
    if(a==='pvSave') return save()
    if(a==='pvMore') {state.limit=(state.limit||20)+20;return search()}
    if(a==='pvDiscard') {
      if(!state.confirmDiscard) {state.confirmDiscard=true;document.querySelector('[data-do=pvDiscard]').textContent='Confirm discard';return}
      delete drafts[draftKey]
      await persistDrafts()
      undo()
    } else if(a==='pvPage') change('pvSection',v)
    else if(a==='pvDetail') change('pvRecord',v)
    else {
      const id=['pvEdit','pvConnect'].includes(a)?v:planId(a==='pvReview'?'review':a==='pvLesson'?'principle':v)
      const old=drafts['values:'+id]
      change('pvEditor',id)
      const next=getState()
      if(a==='pvConnect') {
        if(old) notify('Existing draft restored. Check the desired links before saving.')
        else next.addLink=ref
      }
      next.base=old?old.base:db[id]||null
      next.initial={date:now,rank:String(values.length+1),value:v}
      if(a==='pvNew' && v==='value' && core.length<5) next.initial.core=true
      if(a==='pvLesson') Object.assign(next.initial,{origin:'entry:'+v,title:sources.get('entry:'+v)?.story.lesson})
    }
    render()
  }
  return {sources,page,save,act,related,dashboard,remember,search}
}
