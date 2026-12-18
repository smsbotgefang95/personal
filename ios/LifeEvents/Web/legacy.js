'use strict'
// Life stories own only the author's writing. Resolve links from the current
// visible journal so hidden memories, renamed people and edits stay in sync.
window.LifeLegacy=function({rhythms,state,getState,data,stories,people,mediaGrid,sources,now,esc,btn,link,I,cover,
  planId,drafts,draftsReadable,persistDrafts,change,undo,render,savePlanEdit,notify}) {
  const future={
    ageVision:['My Life at Different Ages','Imagine an ordinary day at a milestone age','sun','Choose another age'],
    idealLife:['My Ideal Lifestyle','Explore different ways to live and work','leaf','Design a lifestyle'],
    letters:['My Future Self','Write a letter and return on a date you choose','calendar','Write to my future self']
  }
  const sections={
    ...future,
    chapters:['My Life Chapters','Places, people and years that shaped me','book','New chapter'],
    turns:['Life Turning Points','Decisions and changes in direction','sun','Add turning point'],
    achievements:['My Life Achievements','Small victories and major milestones','check','Add achievement'],
    challenges:['Challenges, Resilience & Recovery','Difficult seasons and the support I found','leaf','Reflect privately'],
    wisdom:['My Wisdom & Legacy','Life lessons and family traditions','grid','Add wisdom'],
    letters:['Letters to My Future Self & Loved Ones','Private letters to revisit in my own time','calendar','Write a letter']
  }
  const prompts={
    ageVision:{age:'Age',home:'Where and how do I live?',work:'How much do I work?',company:'Who do I spend time with?',ability:'What do I want to remain able to do?',learn:'What am I learning and experiencing?',give:'What am I contributing?',day:'An ordinary day in my life'},
    idealLife:{style:'Lifestyle',day:'What does a good day look like?',location:'Where would I spend my time?',work:'How would work fit?',company:'Who would I make time for?',needs:'What would make this possible?',week:'My Ideal Week'},
    chapters:{end:'End date · leave blank for an ongoing chapter',place:'Where did I live?',people:'Who mattered to me?',events:'What happened during these years?',struggles:'Challenges I faced',wins:'What I achieved',lesson:'What I learned',change:'How did this chapter change me?'},
    turns:{event:'What happened?',before:'What was life like before?',decision:'What decision did I make?',after:'What changed afterward?',cost:'What did it cost me?',gain:'What did I gain?',today:'Would I make the same choice today?'},
    achievements:{category:'Area of life',win:'What did I accomplish?',steps:'How did I get there?',meaning:'Why does this matter to me?',people:'Who helped me along the way?'},
    challenges:{event:'What happened?',feelings:'How did I feel?',recovery:'How did I get through it?',people:'Who helped me?',strength:'What strengths did I discover?',advice:'What would I tell my younger self?',ongoing:'What am I still working through?'},
    wisdom:{topic:'Theme',message:'What do I want to pass on?',origin:'Which experience taught me this?',tradition:'What family story or tradition do I want to preserve?',remember:'What do I hope my children remember?'},
    letters:{recipient:'To',body:'My letter',revisit:'Optional date to revisit',seen:'I have revisited this letter'}
  }
  const choices={
    style:['Working by choice','Semi-retirement','Full retirement','Extended international travel','Living between countries','More time with family','A simpler, slower life','Custom'],
    week:rhythms,
    category:['Family','Career','Financial','Health','Character','Relationships','Personal growth','Contribution','Other'],
    topic:['Life','Marriage','Parenting','Money','Business','Mistakes to learn from','Family traditions','Family stories','Other']
  }
  const db=data.lifeStory||{}, id=state.ref, dk='ls:'+id
  const list=()=>Object.values(db).sort((a,b)=>b.date.localeCompare(a.date))
  const includes=(chapter,s)=>s.date>=chapter.date&&s.date<=(chapter.end||now)
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const row=h=>'<div class="le-row">'+h+'</div>'
  const box=(title,h)=>'<article class="lc-box"><h3>'+esc(title)+'</h3>'+h+'</article>'
  const wrap=h=>'<div class="le-length pg pv-page ls-page le-form">'+h+'</div>'
  const button=(a,t,v='')=>btn(a,esc(t),'le-ghost',v)
  const open=(x,prefix='')=>link('lsOpen',prefix+x.title,x.id)
  const ready=x=>x.kind==='letters'&&x.revisit&&x.revisit<=now&&!x.seen
  const dateLine=x=>x.date+(x.kind==='chapters'?' – '+(x.end||'Present'):'')
  function related(key){
    const linked=Object.values(db).filter(x=>!['letters','challenges'].includes(x.kind)&&x.refs.includes(key))
    const completed=key.startsWith('goal:')?data.goals?.[key.slice(5)]:key.startsWith('plan:')?data.commitments?.[key.slice(5)]?.plan:null
    const add=completed?.status==='Completed'&&!linked.some(x=>x.kind==='achievements')
    return linked.map(x=>open(x,'Life story · ')).join('')+(add?link('lsAchieve','Record as achievement',key):'')
  }
  function catalog(){
    const map=new Map()
    for(const x of list()) if(x.id!==id&&x.kind!=='letters')
      map.set('story:'+x.id,{type:sections[x.kind][0],title:x.title,action:'lsOpen',ref:x.id})
    for(const p of people) map.set('person:'+p,{type:'Person',title:p,action:'person',ref:p})
    for(const x of Object.values(data.valuesLibrary||{})) if(['value','principle'].includes(x.kind))
      map.set('pv:'+x.id,{type:x.kind,title:x.title,action:'pvDetail',ref:x.id})
    for(const [key,s] of sources()){
      if(key.startsWith('item:')) continue
      const status=key.startsWith('goal:')?data.goals?.[s.ref]?.status:data.commitments?.[s.ref]?.plan?.status
      const label=[s.date,s.title,status].filter(Boolean).join(' · ')
      map.set(key,{...s,title:label,type:s.story?.journal&&s.type==='Memory'?'Journal':s.type})
    }
    return map
  }
  const canonical=k=>k.startsWith('person:')?'person:'+PeopleMerge.normalize(data,k.slice(7)):k
  const refs=x=>[...new Set(x.refs.map(canonical))]
  function sourcePicker(){
    const query=document.querySelector('#ls-search')?.value.trim().toLowerCase()||''
    const type=document.querySelector('#ls-type')?.value||''
    const selected=state.selected
    const names=[...selected].map(k=>button('lsRemove','Remove · '+(state.catalog.get(k)?.title||'Unavailable link'),k))
    const results=[]
    for(const [key,s] of state.catalog){
      if(selected.has(key)||type&&type!==s.type) continue
      if(query&&![s.title,s.story?.lesson,s.story?.note].some(t=>t?.toLowerCase().includes(query))) continue
      results.push(link('lsAdd',s.type+' · '+s.title,key))
      if(results.length===20) break
    }
    return row(names.join(''))+(results.length?results.join('')+ (results.length===20?note('First 20 matches · narrow the search to see more.'):''):note('No matching sources.'))
  }
  function field(k,label,x){
    const v=x[k]||''
    if(k==='age')return '<label class="le-field">Age<input name="age" type="number" min="1" step="1" value="'+esc(v)+'"></label>'
    if(k==='seen') return '<label class="fw-choice"><input type="checkbox" name="seen" '+(v?'checked':'')+'>'+esc(label)+'</label>'
    const control=choices[k]?'<select name="'+k+'"><option value="">Optional</option>'+choices[k].map(t=>'<option '+(t===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>':
      ['date','end','revisit','title','recipient'].includes(k)?'<input type="'+(['title','recipient'].includes(k)?'text':'date')+'" name="'+k+'" value="'+esc(v)+'">':
      '<textarea name="'+k+'" rows="'+(k==='body'?12:3)+'">'+esc(v)+'</textarea>'
    return '<label class="le-field">'+esc(label)+control+'</label>'
  }
  function editor(){
    const x=drafts[dk]?.fields||state.initial
    state.catalog=catalog()
    state.selected=new Set(refs(x))
    cover(sections[x.kind][0],state.base?'Edit entry':sections[x.kind][3])
    const types=[...new Set([...state.catalog.values()].map(s=>s.type))]
    const guidance=x.kind==='letters'?box('Dear future me',note('What have you accomplished or stopped worrying about? What did you make time for? What do you still appreciate? What should you remember about today?')+note('Choose a birthday or another date to revisit in Life Compass. No message is sent.')):''
    return wrap(guidance+'<form id="ls-form" class="le-form">'+
      Object.entries({title:'Title',date:x.kind==='chapters'?'Start date':'Date',...prompts[x.kind],...(x.kind==='letters'&&state.base?{response:'My reply today · '+now}:{})}).map(([k,l])=>field(k,l,x)).join('')+
      '<details class="pg-fold"><summary>Link sources · <span id="ls-count">'+state.selected.size+'</span></summary>'+
      note(x.kind==='chapters'?'Memories in these dates appear automatically. Select favorites to feature their photos and videos.':'Choose existing records to keep their original details and media.')+
      '<label class="le-field">Source type<select id="ls-type"><option value="">All sources</option>'+types.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select></label>'+
      '<label class="le-field">Find a person, date, title or lesson<input id="ls-search" type="search"></label><div id="ls-results">'+sourcePicker()+'</div></details>'+
      '<p class="le-mini" role="status" id="ls-status"></p>'+row(btn('lsSave','Save','le-go')+button('back','Back')+button('lsDiscard','Discard draft'))+'</form>')
  }
  function read(){
    const f=new FormData(document.querySelector('#ls-form'))
    const x={...state.initial,...Object.fromEntries(f),refs:[...state.selected]}
    if(x.kind==='letters') x.seen=f.has('seen')
    return x
  }
  function refreshPicker(){
    document.querySelector('#ls-count').textContent=state.selected.size
    document.querySelector('#ls-results').innerHTML=sourcePicker()
  }
  async function input(el){
    if(el?.id==='ls-search'||el?.id==='ls-type') return refreshPicker()
    const status=document.querySelector('#ls-status')
    state.confirmDiscard=false
    document.querySelector('[data-do=lsDiscard]').textContent='Discard draft'
    drafts[dk]={fields:read(),base:state.base,id:'',areas:[],originalAreas:[]}
    status.textContent=await persistDrafts()?'Draft saved':'Draft storage unavailable. Save before leaving.'
  }
  function answers(x){
    return Object.entries(prompts[x.kind]).filter(([k])=>k!=='end'&&x[k])
      .map(([k,l])=>box(l,'<p class="ls-text">'+esc(k==='seen'?'Yes':x[k])+'</p>')).join('')
  }
  function sample(k){
    const x={
      ageVision:{age:'70',home:'Near a park and a train station.',work:'Mentor on Tuesday mornings.',company:'Sunday supper with family.',ability:'Walk to the market and carry groceries home.',learn:'Sketch one new place each month.',give:'Teach a neighborhood class.',day:'Coffee outdoors, a walk with Mei, then time to paint.'},
      idealLife:{style:'Semi-retirement',day:'Three mornings of work and two days outdoors.',location:'Home in spring, a month abroad in autumn.',company:'A standing lunch with friends.',needs:'Prepare for long walks and test a shorter workweek.',week:'Retirement'},
      letters:{recipient:'My future self',body:'Do you still take Friday walks with Dad? I hope you remember how slowly he tells a story and how much we laugh.',revisit:'2030-05-12'}
    }[k]
    cover(future[k][0],'Fictional example · No saved changes')
    return wrap(answers({...x,kind:k})+(k==='letters'?box('Reply · 2030-05-12',note('We still walk on Fridays. Now I bring a notebook.')):''))
  }
  function futurePage(){
    cover('My Future Life','Designing my next chapter')
    return wrap('<div class="pg-menu">'+Object.entries(future).map(([k,[t,d,i]])=>btn('lsFuturePage',
      '<span class="lc-token">'+I(i,20)+'</span><span class="lc-copy"><strong>'+esc(t)+'</strong><span>'+esc(d)+'</span></span>'+I('right',17),'lc-tile',k)).join('')+'</div>'+
      note('These reflections use journal sync and backups. Keep private medical and financial details in their protected sections.')+
      list().filter(ready).map(x=>link('lsOpen','A letter is ready to revisit',x.id)).join(''))
  }
  function detail(x){
    if(!x){cover('My Life Story','');return wrap(note('This entry is unavailable.'))}
    cover(x.title,dateLine(x))
    const index=catalog(), selected=refs(x)
    const links=selected.map(k=>{
      const s=index.get(k)
      if(!s) return note('Linked source unavailable')
      return '<div>'+link(s.action,s.type+' · '+s.title,s.ref)+(s.story?mediaGrid(s.story.raw):'')+'</div>'
    }).join('')
    const text=answers(x)+(x.replies||[]).map(r=>box('Reply · '+r.date,note(r.body))).join('')+
      (x.versions||[]).slice().reverse().map(v=>'<details class="lc-box"><summary>Earlier vision · '+esc(v.date)+' · '+esc(v.title)+'</summary>'+answers(v)+refs(v).map(k=>note(index.get(k)?.title||'Unavailable link')).join('')+'</details>').join('')
    const connections=x.kind==='idealLife'?box('Plan this lifestyle',
      button('lsWeek',x.week||'My Ideal Week',x.week)+
      (window.LifeJournalWeb?note('Connect scenarios and fitness goals in the app.'):note('Choose this lifestyle when editing a financial scenario or fitness goal. Private details stay in their own sections.')+
      row(button('fiSection','Financial What-If Scenarios','scenario')+button('haSection','Fitness goals','fitness')))):''
    let timeline=''
    if(x.kind==='chapters'){
      const moments=stories.filter(s=>includes(x,s)&&!selected.includes('entry:'+s.id))
      const limit=state.limit||12
      timeline=box('Memories from this chapter',moments.slice(0,limit).map(s=>'<div>'+link('read',s.date+' · '+s.title,s.id)+mediaGrid(s.raw)+'</div>').join('')+
        (moments.length>limit?button('lsMore','Earlier memories'):'')||note('No additional memories in these dates.'))
    }
    return wrap(row(button('lsEdit',x.kind==='letters'?'Edit or reply':'Edit',x.id)+related('story:'+x.id))+connections+text+
      (links?box(x.kind==='chapters'?'Favorites & connections':'Connections',links):'')+timeline)
  }
  function page(){
    if(state.view==='lsFuture')return futurePage()
    if(state.view==='lsExample')return sample(id)
    if(state.view==='lsEditor') return editor()
    if(state.view==='lsDetail') return detail(db[id])
    const home=state.view==='legacy'
    const resume=Object.entries(drafts).filter(([k,d])=>k.startsWith('ls:')&&(home||d.fields.kind===id))
      .map(([k,d])=>link('lsEdit','Continue draft · '+sections[d.fields.kind][0]+' · '+d.fields.date,k.slice(3))).join('')
    if(home){
      cover('My Life Story & Legacy','The experiences I want to remember')
      return wrap('<div class="pg-menu">'+Object.entries(sections).filter(([k])=>!['ageVision','idealLife'].includes(k)).map(([k,[t,d,i]])=>btn('lsPage',
        '<span class="lc-token">'+I(i,20)+'</span><span class="lc-copy"><strong>'+esc(t)+'</strong><span>'+esc(d)+'</span></span>'+I('right',17),'lc-tile',k)).join('')+'</div>'+resume)
    }
    if(state.future){
      const [title,desc,,add]=future[id]
      cover(title,desc)
      const entries=list().filter(x=>x.kind===id)
      if(id==='ageVision')entries.sort((a,b)=>Number(a.age)-Number(b.age))
      if(id==='letters')entries.sort((a,b)=>Number(!!ready(b))-Number(!!ready(a)))
      const ages=id==='ageVision'?box('Choose a milestone',row([60,65,70,75,80,85].map(age=>{
        const old=entries.find(x=>+x.age===age)
        return button(old?'lsOpen':'lsAge','Age '+age,old?.id||String(age))
      }).join(''))+note('Choose another age for a custom milestone. Edit a saved vision to keep its earlier versions.')):''
      return wrap(row(btn('lsFutureNew',esc(add),'le-go',id)+button('lsSample','Fictional example',id))+resume+ages+
        note({ageVision:'Where will you wake up and who will share your day?',idealLife:'Try working by choice, a slower pace or a season abroad. Link people and goals under Link sources.',letters:'Your existing letters are here too. Choose a birthday or another date for an in-app reminder. Open a letter to reply.'}[id])+
        entries.map(x=>box([x.age?'Age '+x.age:x.style,x.date,ready(x)?'Ready to revisit':x.revisit].filter(Boolean).join(' · '),open(x))).join(''))
    }
    const [title,desc,,add]=sections[id]
    cover(title,desc)
    const hints={
      chapters:'Chapters can overlap. Choose dates to bring together memories, photos and videos from those years.',
      turns:'Which decision changed your direction? Link a decision or memory and look back at what changed.',
      achievements:'Celebrate a small victory or a major milestone. Link a completed goal or commitment.',
      challenges:'Write only what feels useful. These reflections stay off your dashboard.',
      wisdom:'What would you like your family to know about life, love, money or a tradition you treasure?',
      letters:'Write to yourself or someone you love. Revisit dates are optional. Letters are never sent.'
    }
    const entries=list().filter(x=>x.kind===id)
    return wrap(row(btn('lsNew',esc(add),'le-go',id))+resume+note(hints[id])+
      (entries.map(x=>box(dateLine(x),open(x)+(ready(x)?note('Ready to revisit'):'')+
        (x.category||x.topic||x.place?note(x.category||x.topic||x.place):''))).join('')||
        box('Where to begin',({
          chapters:['A place I called home','A new beginning','The years I built something'],
          achievements:['A personal first','A goal I completed','A difference I made for someone'],
          letters:['My future self in five years','My children as adults','Someone who changed my life']
        }[id]||Object.values(prompts[id]).slice(0,3)).map(note).join(''))))
  }
  function dashboard(){
    const entries=list(), chapter=entries.find(x=>x.kind==='chapters'&&x.date<=now&&(!x.end||x.end>=now))
    const pick=xs=>xs[Math.floor(Date.parse(now)/86400000)%xs.length]
    const parts=chapter?[open(chapter,'Current chapter · ')]:[]
    for(const [k,label] of [['turns','Turning point'],['achievements','Achievement'],['wisdom','Wisdom']]){
      const x=pick(entries.filter(x=>x.kind===k&&x.date<=now))
      if(x) parts.push(open(x,label+' · '))
    }
    const letter=entries.find(ready)
    if(letter) parts.push(link('lsOpen','A letter is ready to revisit',letter.id))
    const past=pick(entries.filter(x=>x.kind==='chapters'&&x.end&&x.end<now))
    const moment=past&&pick(stories.filter(s=>includes(past,s)))
    if(moment) parts.push(link('read',past.title+' · '+moment.title,moment.id))
    return '<section class="lc-box pv-summary">'+link('legacy','My Life Story & Legacy')+
      (parts.length?row(parts.join('')):note('Collect chapters, lessons and letters in your own time.'))+'</section>'
  }
  async function act(a,v){
    if(a==='lsFuture')change('lsFuture')
    else if(a==='lsFuturePage'){change('lsSection',v);getState().future=true}
    else if(a==='lsSample')change('lsExample',v)
    else if(a==='lsWeek'){change('rhIdeal');getState().rhIndex=Math.max(0,rhythms.indexOf(v))}
    else if(a==='lsPage') change('lsSection',v)
    else if(a==='lsOpen') change('lsDetail',v)
    else if(a==='lsMore') state.limit=(state.limit||12)+12
    else if(a==='lsAdd'||a==='lsRemove'){
      if(a==='lsAdd') state.selected.add(v)
      else state.selected.delete(v)
      refreshPicker()
      return input()
    } else if(a==='lsAge'||a==='lsFutureNew'||a==='lsEdit'||a==='lsNew'||a==='lsAchieve'){
      const key=a==='lsEdit'?v:planId('story'), draft=drafts['ls:'+key]
      change('lsEditor',key)
      const next=getState()
      next.base=draft?draft.base:db[key]||null
      next.initial=draft?.fields||next.base||{kind:v,id:key,date:now,refs:[]}
      if(a==='lsAge')Object.assign(next.initial,{kind:'ageVision',age:v,title:'My life at '+v})
      if(a==='lsFutureNew'&&v==='letters')next.initial.recipient='My future self'
      if(a==='lsAchieve'){
        const source=v.startsWith('goal:')?data.goals[v.slice(5)]:data.commitments[v.slice(5)].plan
        next.initial={kind:'achievements',id:key,title:source.title,date:source.changed||now,refs:[v]}
      }
    } else if(a==='lsSave'||a==='lsDiscard'){
      const status=document.querySelector('#ls-status')
      if(a==='lsSave'){
        const x=read()
        x.title=x.title.trim()
        if(x.kind==='ageVision'){
          if(!/^[1-9][0-9]{0,2}$/.test(x.age))return status.textContent='Enter an age in whole years.'
          if(list().some(y=>y.kind===x.kind&&y.age===x.age&&y.id!==id))return status.textContent='Edit the existing vision for this age to keep its history.'
          x.title||='My life at '+x.age
          if(state.base){
            const {versions=[],...previous}=state.base
            x.versions=[...versions,previous]
          }
        }
        if(x.kind==='letters'&&x.response?.trim()){
          x.replies=[...(state.base?.replies||[]),{date:now,body:x.response.trim()}]
          x.seen=true
        }
        delete x.response
        if(!x.title||!Journal.validDate(x.date)) return status.textContent='Enter a title and a valid date.'
        if(x.end&&(!Journal.validDate(x.end)||x.end<x.date)) return status.textContent='Choose an end date on or after the start.'
        if(x.revisit&&!Journal.validDate(x.revisit)) return status.textContent='Choose a valid revisit date.'
        if(x.kind==='letters'&&!x.body.trim()) return status.textContent='Write your letter before saving.'
        if(!await savePlanEdit({type:'legacy',id,before:state.base,value:x})) return
      } else if(!state.confirmDiscard){
        state.confirmDiscard=true
        document.querySelector('[data-do=lsDiscard]').textContent='Confirm discard'
        return
      }
      delete drafts[dk]
      if(draftsReadable&&!await persistDrafts()) notify('Could not clear the stored draft.')
      undo()
    }
    render()
  }
  return {page,act,input,related,dashboard}
}
