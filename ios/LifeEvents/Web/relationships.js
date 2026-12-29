'use strict'
// People and journal entries remain authoritative. Resolve names at read time
// so an alias merge (or its undo) also applies to saved notes and drafts.
// Keep stored group keys compatible with existing profiles, drafts and history.
window.relationshipGroupLabel = value => ({
  __proto__: null,
  Family: 'Family member',
  'Close friends': 'Close friend',
  Friends: 'Friend',
  Mentors: 'Mentor',
  Colleagues: 'Colleague',
  'Business partners': 'Business partner',
  'Colleagues / business partners': 'Coworker / business partner',
})[value] || value

// Keep the primary group and custom override intact on legacy profiles.
function relationshipLabels(data) {
  const names=new Map()
  for(const item of Object.values(data.relationshipOptions||{}))
    if(item && typeof item==='object') names.set(item.key,item.name)
  return key=>names.get(key)||window.relationshipGroupLabel(key)
}

// Keep existing option IDs stable even when display names change.
function relationshipChoices(data) {
  const defaults=['Family','In-law','Relative','Close friends','Friends','Classmate','Student','Teacher',"Dad's friend",'Neighbor','Mentee','Mentors','Colleagues','Business partners','Other']
  const label=relationshipLabels(data)
  const optionId=text=>'label:'+text.normalize('NFC').trim().toLowerCase()
  const settings=data.relationshipOptions||{}
  const standard=new Map(defaults.map(g=>[optionId(g==='Colleagues'?'Coworker':window.relationshipGroupLabel(g)),g]))
  // Bring tag-only choices into People. The combined historical tag cannot
  // tell us which role to assign, so keep it as a standalone journal tag.
  for(const tag of data.tagCatalog||[]){
    if(!tag.parents?.some(p=>p.toLowerCase()==='relationships')) continue
    const id=optionId(tag.name)
    if(id==='label:teacher & student'||id==='label:colleague'||standard.has(id)) continue
    standard.set(id,tag.name)
  }
  const active=new Map(standard), removed=new Map()
  for(const [id,value] of Object.entries(settings)){
    if(value===false || value?.removed){
      active.delete(id)
      removed.set(value?.name?optionId(value.name):id,id)
    } else if(typeof value==='string') active.set(id,standard.get(id)||value)
    else if(value?.key) active.set(id,value.key)
  }
  const byName=new Map([...active].map(([id,g])=>[optionId(label(g)),id]))
  return {label,optionId,settings,standard,active,removed,byName}
}

// Derive membership at read time. Never rewrite direct journal tags or the
// stored catalog, including unrelated parent paths on shared Career tags.
window.relationshipCatalog=function(data){
  // Leave unrelated journals alone until they have a Relationships branch
  // or a People option/profile. Generic names such as Other may be in use.
  if(!data.tagCatalog?.some(t=>t.name.toLowerCase()==='relationships'||t.parents?.some(n=>n.toLowerCase()==='relationships')) &&
    !Object.keys(data.relationshipOptions||{}).length &&
    !Object.values(data.relationships||{}).some(r=>r.kind==='circle')) return data.tagCatalog||[]
  const {active,label}=relationshipChoices(data)
  const catalog=new Map()
  for(const tag of data.tagCatalog||[]){
    const parents=tag.parents?.filter(p=>p.toLowerCase()!=='relationships')
    catalog.set(tag.name.toLowerCase(),parents?.length!==tag.parents?.length?{...tag,parents}:tag)
  }
  const root=catalog.get('relationships')||{name:'Relationships',area:'Social'}
  catalog.set('relationships',{...root,managedRelationship:true})
  for(const group of active.values()){
    const name=label(group), id=name.toLowerCase()
    if(id==='relationships') continue
    const tag=catalog.get(id)||{area:root.area}
    catalog.set(id,{...tag,name,parents:[...(tag.parents||[]),root.name],managedRelationship:true})
  }
  return [...catalog.values()]
}

function profileGroups(profile,display=window.relationshipGroupLabel) {
  const primary = profile.custom?.trim() || (profile.group==='Custom' ? '' : display(profile.group))
  const names = [primary,...(profile.additionalGroups||[]).map(display),
    ...(profile.additionalCustom||'').split(/\r?\n/)]
  const unique = new Map()
  for (const value of names) {
    const title = value?.trim()
    if (!title) continue
    const key = title.normalize('NFC').toLowerCase()
    if (!unique.has(key)) unique.set(key,title)
  }
  return [...unique.values()]
}

// Use the same current profile and custom group precedence as the circle directory.
window.circleLabels = data => {
  const labels = new Map(), display=relationshipLabels(data)
  const profiles = Object.values(data.relationships || {}).filter(row=>row.kind==='circle')
    .sort((a,b)=>b.date.localeCompare(a.date))
  for (const profile of profiles) {
    const person = PeopleMerge.normalize(data,profile.person)
    if (!person || labels.has(person)) continue
    labels.set(person,profileGroups(profile,display))
  }
  return labels
}

// Match only records already visible to the journal. Related plans can point to the
// same event under different titles. Suggestions never change a plan or the event.
window.lifeMemoryChoices=function({stories,source,date,companions=[],related=[],action,link,btn}){
  const ids=new Set()
  for(const x of related){
    ids.add('memory-'+x.id)
    if(x.memory)ids.add(x.memory)
    for(const k of x.refs||[])if(k.startsWith('m:')||k.startsWith('entry:'))ids.add(k.slice(k.indexOf(':')+1))
  }
  const title=(source.title||'').trim().toLowerCase()
  const hits=[]
  for(const s of stories){
    const shared=ids.has(s.id)
    const sameDate=s.date===date&&!Journal.isYearly(s.raw)
    const sameTitle=title&&(s.title||'').trim().toLowerCase()===title
    if(!shared&&!sameDate&&!sameTitle)continue
    const together=companions.some(p=>s.people.includes(p))
    hits.push({s,rank:(shared?8:0)+(sameDate?4:0)+(sameTitle?2:0)+(together?1:0)})
  }
  if(!hits.length)return ''
  return '<p class="le-mini">Already recorded? Open a memory to check it, or link it here.</p>'+
    hits.sort((a,b)=>b.rank-a.rank).slice(0,3).map(({s})=>
      '<div class="le-row">'+link('read',s.date+' · '+s.title,s.id)+
        btn(action,'Link this memory','le-ghost',source.id+':'+s.id)+'</div>').join('')
}

window.LifeRelationships=function({journalPerson = p=>p,state,getState,data,stories,people,byPerson,sources,now,esc,btn,link,I,cover,
  planId,drafts,persistDrafts,change,undo,render,savePlanEdit,notify}) {
  const menu={
    circle:['Person profile','People, groups and how we met','leaf'],
    timeline:['Relationship Timeline','Memories, lessons and milestones','calendar'],
    stay:['Staying Connected','Conversations and promises','sun'],
    thanks:['Gratitude & Appreciation','What made a difference','book'],
    shared:['Shared Goals & Meaningful Experiences','From a wish to a memory','check'],
    review:['Relationship Review','Time, care and personal values','grid']
  }
  const stages=['Idea','Planned','Completed','Remembered','Reflected upon']
  const fields={
    circle:{group:'Primary group',custom:'Custom group',met:'How and when we met',meaning:'Personal notes',appreciate:'What I appreciate',lesson:'Lessons from them',experience:'Shared experiences',intent:'How I want to nurture our relationship',birthday:'Birthday',anniversary:'Anniversary',occasion:'Other important date',important:'Occasion',mind:'On my mind'},
    timeline:{title:'Milestone',story:'What changed',lesson:'What I learned'},
    stay:{together:'Last meaningful time together',talk:'Last meaningful conversation',reconnect:'I want to reconnect',promise:'Promise or follow-up',time:'Time I want to spend together',rhythm:'How often would I like to connect?',reminder:'Remind me on my dashboard',done:'Follow-up complete'},
    thanks:{did:'What they did',why:'Why it mattered',appreciate:'What I appreciate',thank:'What to thank them for',lesson:'What I learned',expressed:'I expressed my gratitude'},
    shared:{title:'Goal or experience',stage:'Stage',plan:'What we want to do',when:'Planned or actual date',reflection:'Looking back together'},
    review:{period:'Review period',joy:'Who brought me joy?',support:'Whom did I support?',closer:'Which relationships grew stronger?',care:'Which relationships did I neglect?',repair:'Whom could I thank, forgive or apologize to?',time:'How did I make time for loved ones?',become:'What kind of family member, friend or partner do I want to become?',practice:'How can I live my values and principles?'}
  }
  const {label,optionId,settings,standard,active,removed,byName}=relationshipChoices(data)
  const groupsFor=profile=>profileGroups(profile,label)
  const choices={group:['',...active.values(),'Custom'],stage:stages,rhythm:['','Weekly','Monthly','Occasionally']}
  const dates=['date','birthday','anniversary','occasion','together','talk','reminder','when']
  const checks=['mind','reconnect','done','expressed']
  const db=data.relationships||{}, name=p=>PeopleMerge.normalize(data,p||'')
  const rows=Object.values(db).sort((a,b)=>b.date.localeCompare(a.date))
  const names=[...new Set([...people,...rows.map(x=>name(x.person)).filter(Boolean)])]
  const key=state.ref, person=name(state.person), draftKey='rc:'+key
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const row=h=>'<div class="le-row">'+h+'</div>'
  const box=(title,h)=>'<article class="lc-box"><h3>'+esc(title)+'</h3>'+h+'</article>'
  const fold=(t,h,option='')=>'<details class="pg-fold"><summary'+
    (option?' data-rename-option="'+esc(option)+'" title="Double-click to rename"':'')+'>'+esc(t)+'</summary>'+h+'</details>'
  const button=(a,t,v='')=>btn(a,esc(t),'le-ghost',v)
  const option=(v,t,current)=>'<option value="'+esc(v)+'" '+(current===v?'selected':'')+'>'+esc(t)+'</option>'
  const picker=(id,current,empty)=>'<select class="le-select" '+id+' aria-label="Person">'+option('',empty,current)+
    [...new Set([...names,current].filter(Boolean))].map(n=>option(n,n,current)).join('')+'</select>'
  const memory=x=>link('read',x.date+' · '+x.title,x.id)
  const linked=x=>stories.find(s=>s.id===(x.memory||'memory-'+x.id))
  let index
  function references(){
    if(index) return index
    index=new Map(sources())
    for(const d of Object.values(data.dreams||{}))
      index.set('dream:'+d.id,{type:'Dream',title:d.title,action:'drDetail',ref:d.id})
    for(const v of Object.values(data.valuesLibrary||{})) if(['value','principle'].includes(v.kind))
      index.set('pv:'+v.id,{type:v.kind,title:v.title,action:'pvDetail',ref:v.id})
    return index
  }
  const alphabetical = (a,b) => a.localeCompare(b,'en',{sensitivity:'base'})
  function groupChoices(current){
    const groups=choices.group.filter(Boolean)
    if(current==='Colleagues / business partners') groups.push(current)
    return ['', ...groups.sort((a,b)=>alphabetical(label(a),label(b)))]
  }
  function control(k,caption,x){
    const v=x[k]||''
    if(checks.includes(k)) return '<label class="fw-choice"><input type="checkbox" name="'+k+'" '+(v?'checked':'')+'>'+caption+'</label>'
    const input=choices[k]?'<select name="'+k+'">'+(k==='group' ? groupChoices(v) : choices[k]).map(t=>option(t,(k==='group'?label(t):t)||'Optional',v)).join('')+'</select>':
      dates.includes(k)?'<input type="date" name="'+k+'" value="'+esc(v)+'">':'<textarea rows="2" name="'+k+'">'+esc(v)+'</textarea>'
    return '<label class="le-field">'+caption+input+'</label>'
  }
  function additional(x) {
    const choices = groupChoices('').filter(g=>g && g!=='Custom')
    const boxes = choices.map(g=>'<label class="fw-choice"><input type="checkbox" name="additionalGroups" value="'+esc(g)+'" '+
      ((x.additionalGroups||[]).includes(g)?'checked':'')+'>'+esc(label(g))+'</label>').join('')
    return note('A custom group replaces the primary label. Use additional relationships to keep both.')+
      fold('Additional relationships', '<div class="rc-groups">'+boxes+'</div>'+
        control('additionalCustom','Additional custom labels (one per line)',x))+
      '<p id="rc-labels" class="le-mini" aria-live="polite">'+esc(labelPreview(x))+'</p>'
  }
  function labelPreview(x) {
    return 'Journal labels · '+(groupsFor(x).join(' · ')||'None')
  }
  function editor(){
    const x={...(drafts[draftKey]?.fields||state.initial)}, k=x.kind, p=name(x.person)
    // Keep retired labels editable without changing saved profiles on open.
    if(k==='circle'){
      const retired=g=>g && g!=='Colleagues / business partners' && !choices.group.includes(g)
      if(retired(x.group)){
        if(!x.custom?.trim()) x.custom=label(x.group)
        x.group='Custom'
      }
      const extra=(x.additionalGroups||[]).filter(retired).map(label)
      if(extra.length) x.additionalCustom=[...extra,x.additionalCustom].filter(Boolean).join('\n')
    }
    cover(menu[k][0],state.base?'Update · previous versions are kept':'New entry')
    const main=k==='circle'?['group','custom','met','meaning','birthday']:k==='stay'?['reminder','promise','done']:[]
    const field=([f,l])=>control(f,l,x)+(k==='circle' && f==='custom'?additional(x):'')
    const inputs=Object.entries({date:'Entry date',...fields[k]})
    const options=[...references()].filter(([id,s])=>k==='review'?id.startsWith('pv:'):
      k==='shared'&&!s.story&&!id.startsWith('pv:')&&!s.ref.startsWith('fwDay:'))
    return '<form id="rc-form" class="le-form">'+picker('name="person"',p,k==='review'?'Everyone':'Choose a person')+
      (k==='circle'?'<label class="le-field">Or add a name<input name="newName" value="'+esc(x.newName||'')+'"></label>':'')+
      (main.length?main.map(f=>field([f,fields[k][f]])).join('')+
        fold(k==='circle'?'Other dates and details':'More details',inputs.filter(([f])=>!main.includes(f)).map(field).join('')):inputs.map(field).join(''))+
      (k==='shared'&&(!linked(x)||x.memory)?'<label class="le-field">Link an existing memory<select name="memory">'+option('','No link',x.memory)+
        (x.memory&&!linked(x)?option(x.memory,'Earlier link unavailable',x.memory):'')+
        stories.filter(s=>s.people.length&&(!p||s.people.includes(p)||s.id===x.memory)).map(s=>option(s.id,s.date+' · '+s.title,x.memory)).join('')+'</select></label>':'')+
      (options.length?fold(k==='review'?'Values & principles':'Dreams, vision, goals, commitments & weekly focus',options.map(([id,s])=>
        '<label class="fw-choice"><input type="checkbox" name="refs" value="'+esc(id)+'" '+(x.refs.includes(id)?'checked':'')+'>'+esc(s.type+' · '+s.title)+'</label>').join('')):'')+
      row(btn('rcSave','Save','le-go')+button('back','Back')+button('rcDiscard','Discard draft'))+'</form>'
  }
  function read(){
    const f=new FormData(document.querySelector('#rc-form')), x={...state.initial,...Object.fromEntries(f)}
    if (x.kind==='circle') x.additionalGroups=f.getAll('additionalGroups')
    x.refs=[...f.getAll('refs'),...state.initial.refs.filter(id=>!references().has(id))]
    for(const k of checks) if(k in fields[x.kind]) x[k]=f.has(k)
    return x
  }
  function remember(){
    const values=read()
    const preview=document.getElementById('rc-labels')
    if (preview) preview.textContent=labelPreview(values)
    drafts[draftKey]={fields:values,id:'',areas:[],originalAreas:[],base:state.base}
    return persistDrafts()
  }
  function details(x){
    const labels=x.kind==='circle'?groupsFor(x):[]
    return (labels.length?note('Relationships · '+labels.join(' · ')):'')+
      Object.entries(fields[x.kind]).filter(([k])=>x[k] && !(x.kind==='circle' && ['group','custom'].includes(k))).map(([k,l])=>note(l+(x[k]===true?'':' · '+(k==='group'?label(x[k]):x[k])))).join('')
  }
  function memoryActions(x,related){
    if(x.kind!=='shared'||stages.indexOf(x.stage)<2)return ''
    if(data.events.some(e=>e.id==='memory-'+x.id))return note('Linked memory unavailable')
    if(drafts['rc:'+x.id])return note('Finish your draft before linking a memory.')
    const choices=window.lifeMemoryChoices({stories:byPerson(name(x.person)),source:x,date:x.when||x.date,
      related,action:'rcReuse',link,btn})
    const create=button('rcMemory','Create linked memory',x.id)
    return choices+row(button('rcChoose','Link existing memory',x.id)+(choices?fold('Create a separate memory',create):create))
  }
  function card(x){
    const s=linked(x)
    const dreams=x.kind==='shared'?Object.values(data.dreams||{}).filter(d=>
      d.refs.includes('shared:'+x.id)||x.refs.includes('dream:'+d.id)):[]
    const reverse=dreams.filter(d=>!x.refs.includes('dream:'+d.id)).map(d=>link('drDetail','Dream · '+d.title,d.id)).join('')
    return box([name(x.person),x.title||menu[x.kind][0],x.date].filter(Boolean).join(' · '),details(x)+
      row(x.refs.map(id=>{const r=references().get(id);return r?link(r.action,r.title,r.ref):note('Linked source unavailable')}).join('')+
      reverse+(s?memory(s):x.memory?note('Linked memory unavailable'):'')+button('rcEdit','Edit',x.id))+
      (!s&&!x.memory?memoryActions(x,dreams):'')+
      (x.history.length?fold('Dated history',x.history.map(h=>box(h.updated,details(h))).join('')):''))
  }
  function draftLinks(){
    return Object.entries(drafts).filter(([id])=>id.startsWith('rc:')).map(([id,d])=>
      link('rcEdit','Continue draft · '+(d.fields.person||d.fields.newName||menu[d.fields.kind][0]),id.slice(3))).join('')
  }
  function profile(personName){
    const records=rows.filter(x=>name(x.person)===personName)
    const current=records.find(x=>x.kind==='circle')
    const follow=records.find(x=>x.kind==='stay'&&!x.done)
    const edit=current?button('rcEdit','Edit profile',current.id):button('rcNew','Add profile','circle')
    const reminder=follow?button('rcEdit','Follow-up'+(follow.reminder?' · '+follow.reminder:''),follow.id):button('rcNew','Add follow-up','stay')
    const other=records.filter(x=>x!==current&&x!==follow)
    return '<section class="pg rc-page lc-box">'+
      (current?details(current):'')+row(edit+reminder)+
      (current?.history.length?fold('Profile history',current.history.map(h=>box(h.updated,details(h))).join('')):'')+
      (other.length?fold('Saved records',other.map(card).join('')):'')+'</section>'
  }
  function socialCircles(){
    const circles=(data.tagCatalog||[]).filter(tag=>
      tag.parents?.some(parent=>parent.toLowerCase()==='social circles'))
      .sort((a,b)=>alphabetical(a.name,b.name))
    if(!circles.length) return ''
    const entries=new Map(circles.map(tag=>[tag.name.toLowerCase(),[]]))
    for(const story of stories){
      for(const tag of story.filterTags) entries.get(tag.toLowerCase())?.push(story)
    }
    return '<section class="rc-circles"><h2>Social Circles</h2>'+circles.map(tag=>{
      const items=entries.get(tag.name.toLowerCase())
      const mentioned=[...new Set(items.flatMap(item=>item.people))].sort(alphabetical)
      const links=mentioned.map(n=>link('person',n,n)).join('')
      return fold(tag.name+' · '+items.length+(items.length===1?' memory':' memories'),
        (links?note('People mentioned')+row(links):'')+
        (items.length?items.map(item=>row(memory(item))).join(''):note('No tagged memories yet.')))
    }).join('')+'</section>'
  }
  function careerCircles(){
    const catalog=resolveTagAreas(data.tagCatalog).catalog
    const children=new Map()
    for(const tag of catalog) for(const parent of tag.parents||[]){
      const id=parent.toLowerCase()
      if(!children.has(id)) children.set(id,[])
      children.get(id).push(tag.name)
    }
    const groups=catalog.filter(t=>t.area==='Career' && !t.parents?.length && (t.isParent||children.has(t.name.toLowerCase())))
      .sort((a,b)=>alphabetical(a.name,b.name))
    if(!groups.length) return ''
    const entries=new Map(groups.map(g=>[g.name.toLowerCase(),[]]))
    for(const story of stories) for(const tag of story.filterTags)
      entries.get(tag.toLowerCase())?.push(story)
    return '<section class="rc-career"><h2>Career Circles</h2>'+
      '<input type="search" id="rc-career-search" aria-label="Search Career Circles" placeholder="Search career circles, tags or people">'+
      groups.map(({name:group},i)=>{
        const id=group.toLowerCase(), items=entries.get(id)
        const tags=(children.get(id)||[]).sort(alphabetical)
        const people=new Map()
        for(const item of items) for(const n of item.people){
          if(!people.has(n)) people.set(n,new Set())
          for(const tag of item.filterTags) people.get(n).add(tag.toLowerCase())
        }
        const filters=['',...tags].map((tag,j)=>btn('rcCareerFilter',esc(tag||'All'),j?'le-ghost':'le-go',
          i+':'+j,'aria-pressed="'+(!j)+'" data-tag="'+esc(tag.toLowerCase())+'"')).join('')
        const members=[...people.keys()].sort(alphabetical).map(n=>{
          const labels=tags.filter(t=>people.get(n).has(t.toLowerCase()))
          return '<div class="rc-career-person" data-tags="'+esc(JSON.stringify(labels.map(t=>t.toLowerCase())))+'">'+
            link('person',n,n)+(labels.length?note(labels.join(' · ')):'')+'</div>'
        }).join('')
        const memories=items.map(item=>'<div data-tags="'+esc(JSON.stringify(item.filterTags.map(t=>t.toLowerCase())))+'">'+row(memory(item))+'</div>').join('')
        return '<details class="pg-fold" id="rc-career-'+i+'"><summary>'+esc(group)+' · '+people.size+
          (people.size===1?' person':' people')+'</summary>'+(tags.length?row(filters):'')+
          '<p class="le-mini rc-caption">'+(people.size?'People mentioned':'No people mentioned')+' · '+items.length+
          (items.length===1?' memory':' memories')+'</p>'+members+'<div class="rc-memories">'+memories+'</div></details>'
      }).join('')+'<p class="le-mini rc-none" hidden>No matching career circles.</p></section>'
  }
  function groupDirectory(){
      const groups=new Map([...active.values()].map(g=>[label(g),[]]))
      for(const n of names){
        const profile=rows.find(x=>x.kind==='circle'&&name(x.person)===n)
        const memberships=profile?groupsFor(profile):[]
        for (const group of memberships.length?memberships:[label('Other')]) {
          if(!groups.has(group)) groups.set(group,[])
          groups.get(group).push(n)
        }
      }
      const circles=socialCircles()+careerCircles()
      return (circles?circles+'<h2>Relationship types</h2>':'')+[...groups].sort(([a],[b])=>alphabetical(a,b)).map(([group,members])=>{
        const editable=byName.has(optionId(group))
        if(editable && state.renameOption===group){
          return '<div class="rc-add" data-editing-option="'+esc(group)+'">'+
            '<label class="le-field"><input aria-label="Relationship name" name="relationshipOption" maxlength="60" value="'+esc(group)+'"></label>'+
            btn('rcSaveOption','Save','le-go')+btn('rcCancelOption','Cancel','le-ghost')+'</div>'
        }
        const actions=editable?'<div class="rc-actions">'+
          btn('rcRenameOption','Rename','le-ghost',group,'aria-label="Rename '+esc(group)+'"')+
          btn('rcRemoveOption','Remove','le-ghost',group,'aria-label="Remove '+esc(group)+'"')+'</div>':''
        const people=members.sort(alphabetical).map(n=>{
          const profile=rows.find(x=>x.kind==='circle'&&name(x.person)===n)
          return '<div class="le-split rc-member">'+link('person',n,n)+
            (profile?button('rcEdit','Edit profile',profile.id):button('person','View person',n))+'</div>'
        }).join('')
        return fold(group+' · '+members.length,actions+people,editable?group:'')
      }).join('')
  }
  function page(){
    const wrap=h=>'<div class="le-length pg pv-page rc-page le-form">'+h+'</div>'
    if(state.view==='rcSection' && key==='options'){
      cover('Relationship options','People')
      const add=state.renameOption?'':'<div class="rc-add"><label class="le-field">New relationship'+
        '<input name="relationshipOption" maxlength="60" placeholder="e.g. Teammate"></label>'+
        btn('rcAddOption','Add','le-go')+'</div>'
      return wrap(groupDirectory()+add+'<div class="le-mini" role="status">'+esc(state.optionMessage||'')+'</div>')
    }
    if(state.view==='rcEditor') return wrap(editor())
    cover(menu[key][0],state.periodLabel||menu[key][1])
    const matches=rows.filter(x=>!person||name(x.person)===person)
    const entries=matches.filter(x=>x.kind===key)
    // Open a linked promise or experience first, even for people with many entries.
    if(state.focusId)entries.sort((a,b)=>Number(b.id===state.focusId)-Number(a.id===state.focusId))
    let body=entries.map(card).join('')
    if(key==='circle'){
      const directory=groupDirectory()
      if(!person) body=directory+body
      else body=Object.values(data.dreams||{}).filter(d=>d.refs.some(k=>k.startsWith('p:')&&name(k.slice(2))===person))
        .map(d=>box('Shared Dreams',link('drDetail',d.title,d.id))).join('')+box(person,row(link('rcPage','Shared memories','timeline')+link('rcPage','Gratitude','thanks')+link('rcPage','Shared goals','shared')))+body
    }
    if(key==='timeline'){
      const events=person?byPerson(person):stories.filter(s=>s.people.length)
      const items=events.map(s=>({date:s.date,html:box((s.journal?'Journal':'Memory')+(s.raw.growthMilestone?' · Milestone':''),memory(s)+note((s.journal?s.people.map(journalPerson):s.people).join(', '))+(s.lesson?note(s.lesson):'')+(s.raw.appleResources?.length?note('Photos & videos') :''))}))
      for(const x of matches) if(x.kind==='timeline'||(x.kind==='shared'&&!linked(x)&&stages.indexOf(x.stage)>=2)) items.push({date:x.when||x.date,html:card(x)})
      const limit=state.limit||30
      body=items.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,limit).map(i=>i.html).join('')+
        (items.length>limit?button('rcMore','Earlier moments'):'')
    }
    const add=['Add profile','Add milestone','Record a connection','Add gratitude','Add shared goal','Start review'][Object.keys(menu).indexOf(key)]
    return wrap(row(picker('id="rc-person"',person,'All people')+btn('rcNew',add,'le-go',key))+
      (key==='circle'?row(link('rcPage','Relationship Timeline','timeline')+link('rcPage','Staying Connected','stay')):'')+
      (key==='shared'?note(stages.join(' → ')):'')+
      (key==='review'?row(link('values','Personal Values & Life Principles'))+note(Object.values(fields.review).slice(1).join(' ')):'')+
      (key==='stay'?note('Choose your own rhythm and reminders. Only you see these notes.'):'')+
      (body||note('No entries yet.')) )
  }
  function dashboard(){
    const events=stories.filter(s=>s.people.length&&s.date<=now)
    const notices=[]
    for(const x of rows){
      const p=name(x.person), show=t=>notices.push(link('rcNotice',p+' · '+t,x.id))
      if(x.mind) show('On my mind')
      if(!x.done&&(x.reconnect||x.promise||(x.reminder&&x.reminder<=now))) show([x.reminder,x.promise||'Reconnect'].filter(Boolean).join(' · '))
      if(x.kind==='thanks'&&!x.expressed) show('Gratitude to express')
      if(x.kind==='shared'&&stages.indexOf(x.stage)<2) show(x.stage+' · '+x.title)
      for(const k of ['birthday','anniversary','occasion']) if(x[k]){
        const md=x[k].slice(4), year=Number(now.slice(0,4))+Number(md<now.slice(4))
        if(Date.parse(year+md)-Date.parse(now)<=31*86400000) show((k==='occasion'?x.important:fields.circle[k])+' · '+md.slice(1))
      }
    }
    return '<section class="lc-box pv-summary">'+link('relationships','People')+
      (events.length?row(note('Recent moments')+events.slice(0,2).map(memory).join('')):'')+
      row(notices.slice(0,4).join(''))+
      (notices.length>4?fold('More connections',row(notices.slice(4).join(''))):'')+'</section>'
  }
  async function act(a,v,prepare){
    if(a==='rcCareerFilter'){
      const group=document.getElementById('rc-career-'+v.split(':')[0])
      const buttons=group.querySelectorAll('[data-tag]')
      const tag=[...buttons].find(b=>b.dataset.value===v).dataset.tag
      for(const b of buttons){
        const on=b.dataset.tag===tag
        b.setAttribute('aria-pressed',String(on))
        b.classList.toggle('le-go',on)
        b.classList.toggle('le-ghost',!on)
      }
      for(const el of group.querySelectorAll('[data-tags]'))
        el.hidden=!!tag&&!JSON.parse(el.dataset.tags).includes(tag)
      const count=group.querySelectorAll('.rc-memories > div:not([hidden])').length
      const n=group.querySelectorAll('.rc-career-person:not([hidden])').length
      group.querySelector('.rc-caption').textContent=(n?n+(n===1?' person mentioned':' people mentioned'):'No people mentioned')+
        ' · '+count+(count===1?' memory':' memories')
      return
    }
    if(a==='rcOptions') change('rcSection','options')
    else if(a==='rcRenameOption'||a==='rcCancelOption'){
      state.renameOption=a==='rcRenameOption'?v:''
      state.optionMessage=''
      render()
      const input=document.querySelector('[name=relationshipOption]')
      if(state.renameOption && input){input.focus();input.select()}
      return
    }
    else if(['rcAddOption','rcRemoveOption','rcSaveOption'].includes(a)){
      const adding=a==='rcAddOption', removing=a==='rcRemoveOption'
      const text=removing?v:document.querySelector('[name=relationshipOption]').value.trim().replace(/\s+/g,' ')
      if(!text) return notify('Enter a relationship name.')
      const target=optionId(text)
      let id=adding?removed.get(target):byName.get(optionId(removing?v:state.renameOption))
      if(!adding&&!id) return notify('This option changed. Please reopen Relationship options.')
      if(!removing){
        if(target==='label:relationships'||target==='label:teacher & student') return notify('That name is reserved for existing tags.')
        if(/[#＃,，]/.test(text))
          return notify('Choose one relationship name without a tag prefix or comma.')
        if(!byName.has(target) && data.tagCatalog?.some(t=>optionId(t.name)===target) && !removed.has(target))
          return notify('That name already belongs to a journal tag.')
        if(['label:custom','label:optional'].includes(target)||(byName.has(target)&&byName.get(target)!==id))
          return notify('That option already exists.')
        if(!adding && removed.has(target)) return notify('That name belongs to a removed option. Add it again to restore it.')
      }
      if(!id) id=active.has(target)||settings[target]!==undefined?'label:'+planId('option'):target
      const before=settings[id]??null
      const key=active.get(id)||before?.key||standard.get(id)
      const value=key?{key,name:text,removed:removing}:
        [...active.values(),...Object.values(settings).map(x=>x?.key)].includes(text)||window.relationshipGroupLabel(text)!==text
          ?{key:planId('option'),name:text,removed:false}:text
      if(!await savePlanEdit({type:'relationshipOption',id,before,value})) return
      state.optionMessage=adding?text+' added.':removing?text+' removed. Existing labels are unchanged.':state.renameOption+' renamed to '+text+'.'
      state.renameOption=''
    }
    else if(a==='rcPerson') {state.person=v;state.limit=30;delete state.focusId}
    else if(a==='rcMore') state.limit=(state.limit||30)+30
    else if(a==='rcNotice'){
      if(db[v].kind==='circle'){change('person',name(db[v].person),'people');return render()}
      change('rcSection',db[v].kind)
      getState().person=name(db[v].person)
      getState().focusId=v
    }
    else if(a==='rcPage'||a==='rcReview'){
      change('rcSection',a==='rcReview'?'review':v)
      getState().person=person
      if(a==='rcReview') getState().periodLabel=v
    } else if(a==='rcNew'||a==='rcEdit'||a==='rcChoose'){
      const targetPerson=state.view==='person'?key:person
      const id=a==='rcNew'?planId('relationship'):v, old=drafts['rc:'+id]
      change('rcEditor',id)
      const next=getState()
      next.base=old?old.base:db[id]||null
      next.initial=old?.fields||next.base||{id,kind:v,person:targetPerson,date:now,period:state.periodLabel||'',refs:[],history:[]}
    } else if(a==='rcDiscard'||a==='rcSave'){
      if(a==='rcSave'){
        const x=read()
        if(!Journal.validDate(x.date)) return notify('Choose an entry date.')
        if(x.newName?.trim()&&x.person) return notify('Choose a person or enter one new name.')
        x.person=name(x.newName?.trim()||x.person)
        delete x.newName
        if((!x.person&&x.kind!=='review')||/[,，\r\n]/.test(x.person)) return notify('Choose one person in My Relationship Circle.')
        if (x.kind==='circle') {
          x.additionalGroups=x.additionalGroups.filter(g=>g!==x.group || x.custom?.trim())
          const standard=groupsFor({...x,additionalCustom:''})
          x.additionalCustom=groupsFor(x).slice(standard.length).join('\n')
        }
        if(x.kind==='circle'&&!state.base&&rows.some(r=>r.kind==='circle'&&name(r.person)===x.person))
          return notify('This person already has a profile. Edit it to keep their history.')
        if(['timeline','shared'].includes(x.kind)&&!x.title?.trim()) return notify('Enter a title.')
        if(x.memory&&(x.memory!==state.base?.memory||x.person!==name(state.base?.person))&&!byPerson(x.person).some(s=>s.id===x.memory)) return notify('Choose a memory with this person.')
        if(state.base){const {history,...previous}=state.base;x.history=[previous,...history]}
        x.updated=now
        const op={type:'relationship',id:key,before:state.base,value:x}
        if(prepare)return prepare(op)
        if(!await savePlanEdit(op)) return
      } else if(!state.confirmDiscard){
        state.confirmDiscard=true
        document.querySelector('[data-do=rcDiscard]').textContent='Confirm discard'
        return
      }
      delete drafts[draftKey]
      await persistDrafts()
      undo()
    } else if(a==='rcMemory'||a==='rcReuse'){
      const key=a==='rcReuse'?v.slice(0,v.indexOf(':')):v
      const x=db[key], id='memory-'+key
      if(x?.kind!=='shared'||stages.indexOf(x.stage)<2||drafts['rc:'+key]||x.memory||data.events.some(e=>e.id===id))
        return notify('Check your shared experience and its existing links.')
      if(a==='rcReuse'){
        const memory=v.slice(key.length+1)
        if(!byPerson(name(x.person)).some(s=>s.id===memory))return notify('Choose a visible memory with this person.')
        const {history,...prior}=x
        if(!await savePlanEdit({type:'relationship',id:key,before:x,value:{...x,memory,updated:now,history:[prior,...history]}}))return
        notify('Memory linked')
      }else if(!await savePlanEdit(Journal.patch(null,{id,date:x.when||x.date,title:x.title,notes:x.plan||'',lesson:x.reflection||'',people:name(x.person),area:'Relationships'}))) return
    }
    render()
    if(a==='rcChoose')document.querySelector('#rc-form [name=memory]')?.focus()
  }
  return {page,act,remember,dashboard,profile,draftLinks}
}
