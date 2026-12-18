'use strict'
// Each dream owns its writing and dated history. Resolve links against visible records.
window.LifeDreams=function({state,getState,data,stories,people,areas,now,planId,esc,btn,link,cover,mediaGrid,mapResource,
  drafts,persistDrafts,change,undo,render,savePlanEdit,notify}){
  const db=data.dreams||{}, id=state.ref, draftKey='dream:'+id
  const stages=['Dreaming','Exploring','Planning','Scheduled','Experienced','Reflected upon','No longer interested']
  const categories=['Travel','Family','Adventure','Learning','Health','Personal growth','Contribution','Relationships','Creativity','Simple pleasures','Other']
  const periods=['Someday','This year','Next three years','Before retirement','During retirement','Custom milestone']
  const prompts={why:'Why does this matter to me?',companions:'Who would I like to share it with?',timing:'Preferred season or time period',
    cost:'Estimated cost and currency',time:'Time needed',inspiration:'Inspiration and links',steps:'Preparation and notes',
    ability:'Does it depend on my physical abilities?',opportunity:'Is there a special opportunity?',regret:'What would I regret missing?'}
  const sample={id:'sample',title:'See the Northern Lights',category:'Adventure',stage:'Planning',first:'2024-02-18',period:'Before retirement',
    why:'Share a winter night under the stars with family.',timing:'A clear winter evening',time:'One week',refs:[],
    history:[{date:'2025-01-11',stage:'Exploring',note:'Compare Iceland and Norway.'},{date:'2026-03-02',stage:'Planning',note:'Choose a quiet place away from city lights.'}]}
  const get=k=>k==='sample'?sample:db[k]
  const all=Object.values(db).sort((a,b)=>b.updated.localeCompare(a.updated)||a.title.localeCompare(b.title))
  const button=(a,t,v='',primary=false)=>btn(a,esc(t),primary?'le-go':'le-ghost',v)
  const row=h=>'<div class="le-row">'+h+'</div>'
  const note=s=>'<p class="le-mini">'+esc(s)+'</p>'
  const box=(t,h)=>'<article class="lc-box"><h3>'+esc(t)+'</h3>'+h+'</article>'
  const wrap=h=>'<div class="le-length pg pv-page wb-page le-form dr-page">'+h+'</div>'
  const field=(k,label,v='',type='text')=>'<label class="le-field">'+esc(label)+(type==='long'?
    '<textarea rows="3" name="'+k+'">'+esc(v)+'</textarea>':'<input type="'+type+'" name="'+k+'" value="'+esc(v)+'">')+'</label>'
  const select=(k,label,v,items)=>'<label class="le-field">'+esc(label)+'<select name="'+k+'">'+items.map(t=>
    '<option '+(t===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'
  const period=x=>x.period==='Custom milestone'?x.milestone:x.period
  const ages=x=>x.minAge&&x.maxAge?'Ages '+x.minAge+'–'+x.maxAge:x.minAge?'From age '+x.minAge:x.maxAge?'Before age '+x.maxAge:''
  const summary=x=>[x.category,x.stage,period(x),ages(x)].filter(Boolean).join(' · ')
  const card=x=>box(x.title,note(summary(x))+row(link('drDetail','View dream',x.id)+link('drTimeline','Timeline',x.id)))
  const example=()=>box('Explore a fictional example',note('See the Northern Lights · No saved changes')+
    row(link('drDetail','Sample dream','sample')+link('drTimeline','Sample timeline','sample')))
  const nav=()=>row(button('drNew','Add a dream','',true)+button('drAges','Experiences Before Certain Ages')+button('drTimeline','My Dream Timeline'))
  function shelf(){
    cover('My Lifetime Bucket List','Dreams & Adventures')
    const filtered=all.filter(x=>(!state.stage||x.stage===state.stage)&&(!state.category||x.category===state.category))
    return wrap(nav()+Object.keys(drafts).filter(k=>k.startsWith('dream:')).map(k=>link('drEdit','Continue draft · '+(drafts[k].fields.title||'Untitled'),k.slice(6))).join('')+
      (all.length?'<div class="bk-pair">'+select('stage','Progress',state.stage||'All stages',['All stages',...stages])+
        select('category','Category',state.category||'All categories',['All categories',...categories])+'</div>'+
        (filtered.map(card).join('')||note('No dreams match these filters.')):
        note('Start with a small pleasure or a lifelong wish. You can leave dates and plans open.')+example()))
  }
  function agePage(){
    cover('Experiences Before Certain Ages','Choose your own milestones')
    const age=state.sortAge
    const groups=new Map()
    for(const x of all){
      const label=age?ages(x)||'Age open':period(x)
      if(!groups.has(label))groups.set(label,[])
      groups.get(label).push(x)
    }
    const rank=x=>age?Number(x.minAge||x.maxAge||Infinity):x.period==='Someday'?99:periods.indexOf(x.period)
    return wrap(row(button('drGroup','Life stages','life',!age)+button('drGroup','Age ranges','age',age)+button('drNew','Add a dream'))+
      note('Ages and seasons are optional. Choose a range, a milestone or leave the timing open.')+
      ([...groups].sort((a,b)=>rank(a[1][0])-rank(b[1][0])).map(([label,items])=>box(label,items.map(x=>
        link('drDetail',x.title+' · '+x.stage+' · '+(age?period(x):ages(x)||'Age open'),x.id)).join(''))).join('')||
        box('When would this feel right?',note(age?'Before age 60 · Ages 60–65 · From age 70':'This year · Next three years · Before retirement · During retirement · Custom milestone · Someday')+
          note('Consider who could join you, your physical abilities and what you would regret missing.'))))
  }
  function timeline(){
    const one=id&&get(id)
    cover('My Dream Timeline',one?one.title:'All dreams · Earliest first')
    const events=(one?[one]:all).flatMap(x=>[{date:x.first,stage:'Dreaming',note:'First dreamed'},...x.history].map(h=>({...h,x})))
    events.sort((a,b)=>a.date.localeCompare(b.date))
    return wrap((id==='sample'?note('Fictional example · No saved changes'):'')+
      (one?row(link('drDetail','View dream',id)+(id==='sample'?'':button('drEdit','Add milestone',id))):row(button('drNew','Add a dream')+button('drHome','Bucket list')))+
      (events.length?'<div class="dr-path">'+events.map(e=>'<article><strong>'+esc(e.date)+' · '+esc(e.stage)+'</strong>'+
        (!one?link('drDetail',e.x.title,e.x.id):'')+'<p>'+esc(e.note)+'</p></article>').join('')+'</div>':note('Your timeline starts with the date you first dreamed. Add milestones as your plans evolve.')+example()))
  }
  function sources(){
    const map=new Map()
    for(const name of people)map.set('p:'+name,{group:'People',name,action:'person',ref:name})
    for(const a of areas)map.set('a:'+a,{group:'Life areas',name:a,action:'balanceArea',ref:a})
    for(const [key,x] of Object.entries(data.goals||{}))map.set('g:'+key,{group:'Goals and vision',name:x.title,action:'seeGoal',ref:key})
    for(const x of Object.values(data.valuesLibrary||{}))if(['value','principle'].includes(x.kind))
      map.set('v:'+x.id,{group:'Values and principles',name:x.title,action:'pvDetail',ref:x.id})
    for(const s of stories){
      const media=s.raw.appleResources
      if(!Array.isArray(media))continue
      const paths=media.filter(path=>path!==mapResource(s.raw)&&/^\.\.\/Resources\/[a-f0-9-]{36}\.(jpeg|png|heic|gif)$/i.test(path))
      if(paths.length)map.set('m:'+s.id,{group:'Memories with photos',name:s.date+' · '+s.title,action:'read',ref:s.id,paths})
    }
    return map
  }
  const normalize=refs=>[...new Set(refs.map(k=>k.startsWith('p:')?'p:'+PeopleMerge.resolve(data,k.slice(2)):k))]
  function detail(){
    const x=get(id)
    cover(x?.title||'Dream unavailable',x?summary(x):'')
    if(!x)return wrap(note('Return to the bucket list.'))
    const index=sources()
    return wrap((id==='sample'?note('Fictional example · No saved changes'):'')+row((id==='sample'?'':button('drEdit','Edit or add milestone',id,true))+
      link('drTimeline','My Dream Timeline',id)+link('drAges','Life stages'))+note('First dreamed · '+x.first)+
      Object.entries(prompts).map(([k,t])=>x[k]?box(t,'<p>'+esc(x[k])+'</p>'):'').join('')+
      normalize(x.refs).map(k=>{
        const s=index.get(k)
        return s?box(s.group,link(s.action,s.name,s.ref)+(s.paths?mediaGrid({appleResources:s.paths}):'')):note('Linked source unavailable')
      }).join(''))
  }
  function choices(q=''){
    const index=sources(), refs=state.work.refs, selected=new Set(refs)
    const matches=[...index].filter(([k,s])=>!selected.has(k)&&s.group===state.group&&s.name.toLowerCase().includes(q.trim().toLowerCase()))
    const option=(k,name,on)=>'<label class="fw-choice"><input type="checkbox" name="drLink" value="'+esc(k)+'" '+(on?'checked':'')+'>'+esc(name)+'</label>'
    return refs.map(k=>option(k,index.get(k)?.name||'Unavailable link',true)).join('')+
      matches.slice(0,state.limit||15).map(([k,s])=>option(k,s.name,false)).join('')+
      (matches.length>(state.limit||15)?button('drMore','More results'):'')+(!matches.length?note('No more matching links.'):'')
  }
  function editor(){
    const x=state.work
    cover(state.base?'Edit dream':'Add a dream','My Lifetime Bucket List')
    return wrap('<div class="le-form" id="dream-fields">'+row(button('drSave','Save dream','',true)+button('drDiscard','Discard draft'))+
      '<p id="dr-status" role="status"></p>'+field('title','What would I love to do?',x.title)+
      '<div class="bk-pair">'+select('category','Category',x.category,categories)+select('stage','Progress',x.stage,stages)+'</div>'+
      field('first','First dreamed',x.first,'date')+field('why',prompts.why,x.why,'long')+
      '<h3>My Dream Timeline</h3>'+note('Changing progress adds a dated milestone. You can also record a note at the same stage.')+
      field('date','Milestone date',x.date,'date')+field('entry','Milestone note',x.entry,'long')+
      '<h3>Experiences Before Certain Ages</h3>'+select('period','Life stage',x.period,periods)+field('milestone','Custom milestone name',x.milestone)+
      '<div class="bk-pair">'+field('minAge','From age',x.minAge,'number')+field('maxAge','Upper age',x.maxAge,'number')+'</div>'+
      Object.entries(prompts).filter(([k])=>k!=='why').map(([k,t])=>field(k,t,x[k],['cost','time','timing','companions'].includes(k)?'text':'long')).join('')+
      '<h3>Optional links</h3>'+note('Link existing records. Photos stay with their memories.')+
      select('group','Find links',state.group,['People','Life areas','Goals and vision','Values and principles','Memories with photos'])+
      field('query','Search links','','search')+'<div id="dr-options">'+choices()+'</div>'+button('drSave','Save dream','',true)+'</div>')
  }
  const root=()=>document.getElementById('dream-fields')
  function read(){
    const x=state.work
    for(const el of root().querySelectorAll('[name]')){
      const k=el.name
      if(k==='drLink'){
        if(el.checked&&!x.refs.includes(el.value))x.refs.push(el.value)
        if(!el.checked)x.refs=x.refs.filter(key=>key!==el.value)
      }else if(!['group','query'].includes(k))x[k]=el.value.trim()
    }
  }
  function options(){
    const el=root()
    el.querySelector('#dr-options').innerHTML=choices(el.querySelector('[name=query]').value)
  }
  function input(el){
    if(el.name==='group'||el.name==='query'){
      state.group=root().querySelector('[name=group]').value
      if(el.name==='group')root().querySelector('[name=query]').value=''
      state.limit=15
      return options()
    }
    read()
    state.discard=false
    root().querySelector('[data-do=drDiscard]').textContent='Discard draft'
    drafts[draftKey]={id,areas:[],originalAreas:[],base:state.base,fields:state.work}
    const status=root().querySelector('#dr-status')
    persistDrafts().then(ok=>status.textContent=ok?'Draft saved locally.':'Draft unavailable. Save before leaving.')
  }
  async function act(a,v){
    if(a==='drHome'||a==='drAges'||a==='drTimeline'||a==='drDetail')change(a,v)
    else if(a==='drGroup')state.sortAge=v==='age'
    else if(a==='drMore'){state.limit=(state.limit||15)+15;return options()}
    else if(a==='drNew'||a==='drEdit'){
      const key=a==='drNew'?planId('dream'):v, draft=drafts['dream:'+key]
      if(key==='sample')return
      change('drEditor',key)
      const next=getState()
      next.base=draft?draft.base:db[key]||null
      next.group='People'
      next.work=JSON.parse(JSON.stringify(draft?.fields||{date:now,entry:'',first:now,category:'Travel',stage:'Dreaming',period:'Someday',refs:[],...next.base}))
      next.work.refs=normalize(next.work.refs)
    }else if(a==='drSave'||a==='drDiscard'){
      if(a==='drSave'){
        read()
        const {date,entry,...x}=state.work
        const fail=t=>{const status=root().querySelector('#dr-status');status.textContent=t;status.scrollIntoView({block:'nearest'})}
        if(!x.title||!Journal.validDate(x.first)||x.first>now)return fail('Enter a title and a first dream date through today.')
        if(x.period==='Custom milestone'&&!x.milestone)return fail('Name the custom milestone.')
        if([x.minAge,x.maxAge].some(n=>n&&!/^\d{1,3}$/.test(n))||(x.minAge&&x.maxAge&&+x.maxAge<+x.minAge))return fail('Use whole ages in ascending order.')
        const history=[...(state.base?.history||[])]
        if(history.some(h=>h.date<x.first))return fail('The first dream date must be on or before all milestones.')
        if(entry||x.stage!==(state.base?.stage||'Dreaming')){
          if(!Journal.validDate(date)||date<x.first||date>now||date<(history.at(-1)?.date||x.first))return fail('Choose a milestone date from the latest milestone through today.')
          history.push({date,stage:x.stage,note:entry})
        }
        if(!await savePlanEdit({type:'dream',id,before:state.base,value:{...x,id,updated:now,history}}))return
      }else if(drafts[draftKey]&&!state.discard){
        state.discard=true
        root().querySelector('[data-do=drDiscard]').textContent='Confirm discard'
        return
      }
      delete drafts[draftKey]
      if(!await persistDrafts())notify('Could not clear local draft.')
      undo()
      if(a==='drSave'&&(getState().view!=='drDetail'||getState().ref!==id))change('drDetail',id)
    }
    render()
  }
  function filter(el){
    state[el.name]=el.selectedIndex?el.value:''
    render()
  }
  const page=()=>({drHome:shelf,drAges:agePage,drTimeline:timeline,drDetail:detail,drEditor:editor})[state.view]()
  return {page,act,input,filter}
}
