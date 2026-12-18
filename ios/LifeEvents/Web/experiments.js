'use strict'
// The three record types sync independently. Tracker rows only enter the rendered view.
window.LifeExperiments=function({state,getState,data,stories,areas,now,planningSources,planId,esc,btn,link,cover,
  drafts,persistDrafts,change,undo,render,savePlanEdit,notify,browser,timeSnapshot,timeStats,timeBusy,timeFailure,duration}){
  const db=data.experiments||{}, id=state.ref
  const titles={xpHome:'My Life Experiments',xpCompare:'Before & After Comparison',xpJournal:'Experiment Journal & Observations'}
  const stages=['Idea','Preparing','Experimenting','Reviewing','Adopted','Adjusted','Released']
  const prompts={why:'Why do I want to try this?',hope:'What do I hope will happen?',change:'What will I do differently?',watch:'What will I observe?',obstacles:'What could get in the way?'}
  const questions={happened:'What happened?',worked:'What worked well?',hard:'What was difficult?',surprise:'What surprised me?',feeling:'How did I feel?',adjust:'What could I adjust?',learned:'What did I learn about myself?'}
  const dimensions=['Energy and health','Happiness and peace of mind','Productivity','Relationships','Financial impact','Freedom and flexibility','Time for meaningful activities']
  const sample={id:'sample',title:'A meeting-free Wednesday',stage:'Experimenting',area:'Career',why:'Make space for focused work.',watch:'Energy and time with family.',refs:[]}
  const sampleNote={date:'2026-01-14',happened:'A quiet morning for reading.',worked:'I left my calendar open.',adjust:'Move calls to Thursday.',refs:[]}
  const trials=Object.values(db).filter(x=>x.kind==='trial').sort((a,b)=>b.updated.localeCompare(a.updated))
  const trial=id==='sample'?sample:db[id]
  const button=(a,t,v='',on=false)=>btn(a,esc(t),on?'le-go':'le-ghost',v)
  const row=s=>'<div class="le-row">'+s+'</div>'
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const box=(t,s)=>'<article class="lc-box"><h3>'+esc(t)+'</h3>'+s+'</article>'
  const wrap=s=>'<div class="le-length pg pv-page wb-page le-form xp-page">'+s+'</div>'
  const field=(k,t,v='',type='long')=>'<label class="le-field">'+esc(t)+(type==='long'?'<textarea rows="2" name="'+k+'">'+esc(v)+'</textarea>':'<input type="'+type+'" name="'+k+'" value="'+esc(v)+'">')+'</label>'
  const pick=(k,t,v,items)=>'<label class="le-field">'+esc(t)+'<select name="'+k+'">'+items.map(s=>'<option '+(s===v?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label>'
  const nav=k=>row(button('xpCompare',titles.xpCompare,k)+button('xpJournal',titles.xpJournal,k))
  const summary=x=>[x.stage,x.area,x.start,x.end&&'through '+x.end].filter(Boolean).join(' · ')
  const demo=()=>note('Fictional example · No saved changes')
  function sources(){
    const m=new Map()
    for(const [group,items] of Object.entries(planningSources()))for(const s of items)m.set(s.key,[s.action,group+' · '+s.title,s.ref])
    for(const x of Object.values(data.dreams||{}))m.set('dream:'+x.id,['drDetail','Dream · '+x.title,x.id])
    for(const s of stories)m.set('story:'+s.id,['read',s.date+' · '+s.title+(s.raw.appleResources?.length?' · Media':''),s.id])
    for(const [key,x] of Object.entries(data.reflections||{}))if(typeof x==='string'&&x.trim())m.set('review:'+key,['xpReview','Reflection · '+key,key])
    return m
  }
  function answers(x,labels,index){
    return Object.entries(labels).map(([k,t])=>x[k]?box(t,'<p>'+esc(x[k])+'</p>'):'').join('')+
      row(x.refs.map(k=>index.has(k)?link(...index.get(k)):note('Linked source unavailable')).join(''))
  }
  function home(){
    cover(titles.xpHome,'Try a change at your own pace')
    return wrap(row(button('xpNew','New experiment','',true)+button('xpDetail','Sample experiment','sample'))+nav('')+
      Object.entries(drafts).filter(([k])=>k.startsWith('xp:')).map(([k,d])=>link('xpEdit','Continue draft · '+(d.fields.title||d.fields.date||'Experiment'),k.slice(3))).join('')+
      (trials.map(x=>box(x.title,note(summary(x))+link('xpDetail','View experiment',x.id))).join('')||
      box('What would you like to try?',note('A walk after dinner, morning reading or a different work schedule. No ratings required.'))))
  }
  function detail(){
    cover(trial?.title||'Experiment unavailable',trial?summary(trial):'')
    return wrap(!trial?'':(id==='sample'?demo():button('xpEdit','Edit experiment',id,true))+nav(id)+answers(trial,prompts,sources()))
  }
  const shift=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)
  function tracker(x){
    if(browser)return note('Read-only Time Tracker comparisons are available in the paired app.')
    const controls=timeBusy?note('Reading totals…'):row(button('ttLoad',timeSnapshot?'Refresh totals':'Read Time Tracker totals','',true)+(timeSnapshot?button('ttDisconnect','Disconnect'):''))
    let h=note('Read-only · Eastern time · Daily category totals stay in memory until disconnect or reload.')+controls+note(timeFailure)
    if(!timeSnapshot)return box('Time Tracker',h)
    const {through,from,asOf}=timeSnapshot
    const yesterday=shift(through,-1)
    const start=x?.start||shift(through,-7),end=x?.end&&x.end<through?x.end:yesterday
    h+=note('Snapshot · '+asOf)+(x?.start?'':note('Preview · Last seven complete days and the preceding week.'))
    if(end<start)return box('Time Tracker',h+note('No completed experiment days in this snapshot.'))
    const n=(Date.parse(end)-Date.parse(start))/86400000+1
    if(start<from||Date.parse(start)-86400000*n<Date.parse(from))return box('Time Tracker',h+note('Not enough coverage for two equal periods. Available from '+from+'.'))
    const prior={start:shift(start,-n),end:shift(start,-1)}
    const a=timeStats(prior), b=timeStats({start,end})
    const pair=(a,b)=>'<div class="xp-pair"><span>'+esc(a)+'</span><span>'+esc(b)+'</span></div>'
    const line=(label,a,b)=>'<div class="xp-line"><strong>'+esc(label)+'</strong>'+pair(duration(a||0),duration(b||0))+'</div>'
    return box('Time Tracker',h+pair('Before · '+prior.start+' – '+prior.end,(x?.start?'During':'Recent')+' · '+start+' – '+end)+
      line('Recorded time',a.total,b.total)+[...new Set([...a.byCategory.keys(),...b.byCategory.keys()])].map(k=>line(k??'Overlap',a.byCategory.get(k),b.byCategory.get(k))).join('')+
      note('Only recorded time is shown. Simultaneous categories count once under Overlap.'))
  }
  function section(){
    const compare=state.view==='xpCompare'
    cover(titles[state.view],trial?.title||titles.xpHome)
    if(!trial)return wrap(row(button(state.view,compare?'Sample comparison':'Sample journal','sample')+button('xpNew','New experiment'))+
      trials.map(x=>link(state.view,x.title,x.id)).join('')+(compare?tracker(null):note('Choose an experiment to record a dated observation or link an existing entry.')))
    const fictional=id==='sample'
    if(compare){
      const x=fictional?{before0:'Tired by lunch',after0:'Steadier energy',before2:'Frequent interruptions',after2:'One quiet morning'}:db['compare-'+id]||{}
      return wrap((fictional?demo():button('xpEdit','Write comparison','compare-'+id,true))+
        dimensions.map((t,i)=>box(t,'<div class="xp-pair"><div>Before'+note(x['before'+i]||'—')+'</div><div>After'+note(x['after'+i]||'—')+'</div></div>')).join('')+
        (fictional?'':tracker(trial)))
    }
    const list=fictional?[sampleNote]:Object.values(db).filter(x=>x.kind==='observation'&&x.parent===id).sort((a,b)=>a.date.localeCompare(b.date)||a.created.localeCompare(b.created))
    const index=sources()
    return wrap((fictional?demo():button('xpNote','Add observation',id,true))+note('Earliest first')+
      list.map(x=>box(x.date,answers(x,questions,index)+(fictional?'':link('xpEdit','Edit observation',x.id)))).join(''))
  }
  function choices(q=''){
    const index=sources(), selected=state.work.refs
    const option=(k,on)=>'<label class="fw-choice"><input type="checkbox" name="xpLink" value="'+esc(k)+'" '+(on?'checked':'')+'>'+esc(index.get(k)?.[1]||'Unavailable link')+'</label>'
    const matches=[...index].filter(([k,v])=>!selected.includes(k)&&v[1].toLowerCase().includes(q.trim().toLowerCase()))
    return selected.map(k=>option(k,true)).join('')+matches.slice(0,state.limit||15).map(([k])=>option(k,false)).join('')+
      (matches.length>(state.limit||15)?button('xpMore','More links'):'')
  }
  function editor(){
    const x=state.work, obs=x.kind==='observation',compare=x.kind==='compare'
    cover(compare?titles.xpCompare:obs?'Observation':state.base?'Edit experiment':'New experiment',db[x.parent]?.title||titles.xpHome)
    const save=button('xpSave','Save','',true)
    return wrap('<div class="le-form" id="xp-fields">'+row(save+button('xpDiscard','Discard draft'))+'<p role="status" id="xp-status"></p>'+
      (compare?dimensions.map((t,i)=>box(t,'<div class="xp-pair">'+field('before'+i,'Before',x['before'+i])+field('after'+i,'After',x['after'+i])+'</div>')).join(''):
      (obs?field('date','Observation date',x.date,'date'):
        field('title','What would I like to try?',x.title,'text')+pick('stage','Stage',x.stage,stages)+pick('area','Life area',x.area,[...new Set(['',...areas,x.area||''])])+
        '<div class="bk-pair">'+field('start','Start date',x.start,'date')+field('end','End date (optional)',x.end,'date')+'</div>')+
      Object.entries(obs?questions:prompts).map(([k,t])=>field(k,t,x[k])).join('')+
      '<h3>Optional links</h3>'+note('Find goals, values, commitments, dreams, reflections or dated entries. Photos stay with the original entry.')+
      field('query','Search links','','search')+'<div id="xp-options">'+choices()+'</div>')+save+'</div>')
  }
  const root=()=>document.getElementById('xp-fields')
  function read(){
    const x=state.work,refs=new Set(x.refs)
    for(const el of root().querySelectorAll('[name]')){
      if(el.name==='xpLink')el.checked?refs.add(el.value):refs.delete(el.value)
      else if(el.name!=='query')x[el.name]=el.value.trim()
    }
    x.refs=[...refs]
  }
  function options(){root().querySelector('#xp-options').innerHTML=choices(root().querySelector('[name=query]').value)}
  function input(el){
    if(el.name==='query'){state.limit=15;return options()}
    read()
    state.confirm=false
    root().querySelector('[data-do=xpDiscard]').textContent='Discard draft'
    drafts['xp:'+id]={id,areas:[],originalAreas:[],fields:state.work,base:state.base}
    const status=root().querySelector('#xp-status')
    persistDrafts().then(ok=>status.textContent=ok?'Draft saved locally.':'Draft unavailable. Save before leaving.')
  }
  async function act(a,v){
    if(a==='xpMore'){state.limit=(state.limit||15)+15;return options()}
    if(['xpNew','xpNote','xpEdit'].includes(a)){
      const key=a==='xpNew'?planId('trial'):a==='xpNote'?planId('observation'):v
      const draft=drafts['xp:'+key],base=draft?draft.base:db[key]||null
      const kind=key.split('-')[0]
      change('xpEditor',key)
      const next=getState()
      next.base=base
      next.work=JSON.parse(JSON.stringify(draft?.fields||base||{id:key,kind,refs:[],created:new Date().toISOString(),
        ...(kind==='trial'?{stage:'Idea',start:now}:kind==='compare'?{parent:key.slice(8)}:{parent:v,date:now})}))
    }else if(a==='xpSave'||a==='xpDiscard'){
      const x=state.work
      if(a==='xpSave'){
        read()
        const fail=t=>{const el=root().querySelector('#xp-status');el.textContent=t;el.scrollIntoView({block:'nearest'})}
        if(x.kind==='trial'&&(!x.title||!Journal.validDate(x.start)||x.end&&(!Journal.validDate(x.end)||x.end<x.start)))return fail('Enter a title and a start date. The end cannot precede the start.')
        if(x.kind==='observation'&&(!Journal.validDate(x.date)||x.date>now||(!x.refs.length&&!Object.keys(questions).some(k=>x[k]))))return fail('Choose a date through today and add an observation or link.')
        if(x.kind==='compare'&&!dimensions.some((_,i)=>x['before'+i]||x['after'+i]))return fail('Add at least one observation.')
        if(!await savePlanEdit({type:'experiment',id,before:state.base,value:{...x,updated:now}}))return
      }else if(drafts['xp:'+id]&&!state.confirm){
        state.confirm=true
        root().querySelector('[data-do=xpDiscard]').textContent='Confirm discard'
        return
      }
      delete drafts['xp:'+id]
      if(!await persistDrafts())notify('Could not clear local draft.')
      undo()
      const view=x.kind==='trial'?'xpDetail':x.kind==='compare'?'xpCompare':'xpJournal', ref=x.parent||id
      if(a==='xpSave'&&(getState().view!==view||getState().ref!==ref))change(view,ref)
    }else change(a,v)
    render()
  }
  function reflection(){cover('Linked reflection',id);return wrap(note(data.reflections?.[id]||'Reflection unavailable'))}
  const page=()=>({xpHome:home,xpCompare:section,xpJournal:section,xpDetail:detail,xpReview:reflection,xpEditor:editor})[state.view]()
  return {page,act,input}
}
