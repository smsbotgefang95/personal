'use strict'
// Keep plans outside the journal until a reflection has content.
window.LifeFocus = function lifeFocus({
  areaAccent,goalAccent,reviewGoals,cycles,activeCycle,cycleWeek,compassLinks,disclosureRow,
  fromToday,showIdeal,defaultAreas,timeSnapshot,timeStats,timeBusy,timeFailure,duration,connections,state,now,data,stories,areas,plans,goals,goalIds,meta,reviewPeriod,adjacentReview,
  quarterPlan,quarterRate,progress,planId,esc,btn,link,I,cover,longdate,compact,
  drafts,draftsReadable,persistDrafts,run,scheduleIntentions,failedIntentions,change,undo,render,savePlanEdit,notify,
}) {
  const statuses=['Unfinished','Partially completed','Completed','Rescheduled','Released']
  const {morning,evening,steps,ahead}=Journal.dailyPrompts
  const adjustmentPrompt=steps[steps.length-1]
  const labels={fwPage:'My Day in One Page',fwOrdinary:'Ordinary Days Worth Remembering',fwPatterns:'Daily Patterns & Discoveries',fwAlign:'Am I Living the Life I Want?',fwHome:'Day & week',fwWeek:'My weekly focus',fwDay:'Good Morning — My Daily Direction',fwEvening:'Good Evening — My Daily Reflection',fwTrack:'Follow-through'}
  const weekly=d=>reviewPeriod('Weekly',d)
  const store=data.focus||{}
  const dayKey=d=>'day:'+d
  const weekKey=d=>'week:'+weekly(d).start
  const tomorrow=adjacentReview({end:now},1)
  const inline=state.view==='today'
  const view=inline?'fwDay':state.view
  const date=inline?(state.intentionsDate||state.asOf||now):labels[view] && Journal.validDate(state.ref)?state.ref:now
  const week=weekly(date)
  const key=view==='fwWeek'?weekKey(date):dayKey(date)
  const day=store[dayKey(date)]
  const priorities=store[weekKey(date)]?.items||[]
  const intentions=day?.items||[]
  const cycle=activeCycle(cycles(),date)
  const number=cycle&&cycleWeek(cycle,date)
  const options=cycle?.goals.flatMap(g=>g.tactics.filter(t=>t.weeks.includes(number)).map(t=>({
    key:[cycle.id,cycle.start,number,t.id].join('/'),label:t.title,t,goal:g
  })))||[]
  function dailyScore(){
    const done=intentions.filter(x=>x.status==='Completed').length
    return note(intentions.length?done+' of '+intentions.length+' intentions completed · '+Math.round(100*done/intentions.length)+'%':'No intentions saved')
  }
  const draftKey='focus:'+view+':'+(view==='fwWeek'?week.start:date)
  const draft=drafts[draftKey]
  const saved=stories.find(x=>x.raw.focusDate===date)
  const note=s=>`<p class="le-mini">${esc(s)}</p>`
  const button=(name,text,value='',style='le-ghost')=>btn(name,esc(text),style,value)
  const open=(name,text,d=date,style)=>button('fwOpen',text,name+':'+d,style)
  const box=(title,html)=>`<article class="lc-box"><h3>${esc(title)}</h3>${html}</article>`
  const row=html=>`<div class="le-row">${html}</div>`
  const fold=(label,body,expanded=false,area)=>`<details class="pg-fold"${expanded?' open':''}><summary${areaAccent(area)}>${esc(label)}</summary>${body}</details>`
  const items=(xs,fn,empty)=>xs.length?xs.map(fn).join(''):note(empty)
  const pick=(name,title,list,value='',placeholder='Independent',hideTitle=false)=>{
    const choices=placeholder?[[ '',placeholder ],...list]:[...list]
    if(value && !choices.some(([k])=>k===value)) choices.push([value,'Earlier link · keep'])
    return `<label class="le-field">${hideTitle?'':esc(title)}<select name="${name}"${hideTitle?' aria-label="'+esc(title)+'"':''}>${choices.map(([k,v])=>
      `<option value="${esc(k)}" ${value===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`
  }
  const titleIcon = view==='fwWeek'?'🎯':view==='fwDay'?'☀️':undefined
  const text=(name,title,value='',multi=false)=>{
    const prompt=Journal.reviewPrompt(title,esc,name.startsWith('title')?titleIcon:undefined)
    const caption=view==='fwEvening'?`<span>${prompt}</span>`:prompt
    return `<label class="le-field">${caption}${multi?
      `<textarea name="${name}" rows="2">${esc(value)}</textarea>`:`<input name="${name}" value="${esc(value)}">`}</label>`
  }
  const planChoices=plans.map(([id,r])=>[id,r.plan.title])
  const priorityChoices=priorities.map(x=>[x.id,x.title])
  let priorityIndex
  function trace(x) {
    if (x.priority) priorityIndex??=CompassFlow.priorityIndex(data)
    return CompassFlow.trace(data,x,esc,link,priorityIndex)
  }
  const periodData=(id,d)=>{
    const r=data.commitments?.[id]
    if(!r) return
    const versions=[...(r.plan.history||[]),r.plan]
    const terms=versions.find(v=>!v.until||d<v.until)
    const since=versions[versions.indexOf(terms)-1]?.until||terms.start
    if(terms.status!=='Active'||terms.start>d||(terms.end&&terms.end<d)) return
    const span=terms.frequency==='Daily'?{start:d,end:d}:reviewPeriod(terms.frequency,d)
    const logs=progress(r,now,false).logs
    const count=logs.filter(([,v])=>v.date>=span.start&&v.date>=terms.start&&v.date>=since&&v.date<=span.end&&v.date<=now).length
    return {logs,label:`${terms.title||r.plan.title} · ${count} / ${terms.target} ${terms.frequency.toLowerCase()}`}
  }
  function describe(x) {
    const p=periodData(x.plan,date)
    const weeklyTitle=priorityChoices.find(([k])=>k===x.priority)?.[1]
    return `<div class="fw-line"><span>${esc(x.title)}</span><small>${esc(x.status)}</small></div>`+
      (weeklyTitle?note(weeklyTitle):'')+(p?note(p.label):'')+trace(x)
  }
  function navigation() {
    const span=view==='fwWeek'?week:{start:date,end:date}
    const arrow=(dir,icon)=>btn('fwDate',I(icon,17),'le-ghost',adjacentReview(span,dir)||'',`aria-label="${dir<0?'Previous':'Next'} ${view==='fwWeek'?'week':'day'}"`)
    return `<div class="le-period-nav">${arrow(-1,'left')}<input id="fw-date" type="date" aria-label="Choose date" value="${date}">${arrow(1,'right')}
      ${button('fwDate','Today',now)}</div>`
  }
  // Today shows current results. The reflection's original snapshot stays in the journal.
  const featuredPrompt=0
  const retiredPrompts=[2,3,4,6,7,8,9,10] // Preserve saved answer numbers and existing drafts.
  const canMoveTomorrow=x=>inline&&date===now&&tomorrow&&x.id&&!x.to&&['Unfinished','Partially completed'].includes(x.status)
  const nextStatus={Unfinished:'Partially completed','Partially completed':'Completed',Completed:'Unfinished'}
  const statusName={Unfinished:'Not Started','Partially completed':'In Progress',Completed:'Completed'}
  const statusAttrs=x=>{
    const checked=x.status==='Partially completed'?'mixed':String(x.status==='Completed')
    const label=statusName[x.status]+'. Mark as '+statusName[nextStatus[x.status]]
    return 'role="checkbox" aria-checked="'+checked+'" aria-label="'+esc(x.title)+': '+label+'" title="'+label+'"'
  }
  const canToggle=x=>!x.to&&Object.hasOwn(nextStatus,x.status)
  function today() {
    state.asOf=now
    state.focusBase=day||null
    const morningDraft=drafts['focus:fwDay:'+now]
    const eveningDraft=drafts['focus:fwEvening:'+now]
    const checklist=intentions.map((x,i)=>{
      if(!canToggle(x))return describe(x)
      const done=x.status==='Completed'
      return btn('fwToggle',`<span class="fw-today-mark">${done?I('check',12):''}</span><span>${esc(x.title)}</span>`,
        'fw-today-check',i,statusAttrs(x))+trace(x)
    }).join('')
    // Intentions already include the links of their weekly priority.
    const represented=new Set(intentions.map(x=>x.priority))
    const linkedWeek=priorities.filter(x=>!represented.has(x.id)).map(x=>{
      const why=trace(x)
      return why?link('fwOpen',x.title,'fwWeek:'+week.start)+why:''
    }).join('')
    const editLabel=morningDraft?'Continue morning draft':day?'Edit intentions':'Set an intention'
    const plan=box('What matters today?',checklist+
      (!intentions.length&&day?.answers?.some(Boolean)?note(day.answers.find(Boolean)):'')+
      row(open('fwDay',editLabel,now,day?'le-ghost':'le-go')+
        (intentions.length?open('fwTrack','Follow-through'):''))+
      (intentions.some(x=>x.plan)?note('Log linked commitments separately in Follow-through.'):'')+
      (linkedWeek?fold('Linked priorities this week',linkedWeek):''))
    const memories=stories.filter(x=>x.date===now&&!meta.has(x.id)&&!x.raw.focusDate)
    const show=x=>link('read',x.title,x.id)
    const moments=box('Today’s moments',memories.slice(0,3).map(show).join('')+
      (memories.length>3?fold('More moments',memories.slice(3).map(show).join('')):'')+
      button('write',drafts.new?'Continue journal':'Add a moment'))
    const reflection=box('Looking back',saved?link('read','Read today’s reflection',saved.id):
      '<p class="le-mini">'+Journal.reviewPrompt(evening[featuredPrompt],esc)+'</p>'+open('fwEvening',eveningDraft?'Continue evening draft':'Reflect'))
    const more=fold('Time & planning',
      link('fwOpen','Where my time went','fwAlign:'+now)+
      (tomorrow?link('fwOpen','Plan tomorrow','fwDay:'+tomorrow):'')+
      link('fwOpen','Weekly focus','fwWeek:'+now)+link('fwOpen','My day in detail','fwPage:'+now))
    return `<section class="fw-today">${plan}${compassLinks()}<div class="fw-columns">${moments}${reflection}</div>${more}</section>`
  }
  function dashboard() {
    const plans=[intentions,priorities].map((list,i)=>list.length?
      '<div><h4>'+(i?'This week':'Today')+'</h4>'+list.map(describe).join('')+'</div>':'').join('')
    const planLabel=drafts['focus:fwDay:'+now]?'Continue draft':day?'Edit my day':'Plan my day'
    return `<section class="fw-banner">
      ${btn('fwOpen',`<span class="lc-token">${I('sun',21)}</span><strong>Day &amp; week</strong>${I('right',17)}`,'fw-heading','fwHome:'+now)}
      ${plans?'<div class="fw-columns">'+plans+'</div>':''}
      ${row(open('fwDay',planLabel,now,'le-go')+open('fwWeek','Weekly focus'))}</section>`
  }
  const sections={
    week:['Weekly Focus',()=>items(priorities,x=>link('fwOpen',x.title,'fwWeek:'+date),'')+open('fwWeek','Weekly focus')],
    plans:['Today’s plans',()=>items(intentions,x=>link('fwOpen',x.title,'fwTrack:'+date),'')+link('rhIdeal','My Ideal Week')],
    goals:['Goals',()=>goalIds.filter(k=>goals[k].status==='Active').map(k=>link('seeGoal',goals[k].title,k)).join('')+link('vision','All planning periods','periods')],
    commitments:['Commitments',()=>planChoices.filter(([k])=>data.commitments[k].plan.status==='Active').map(([k,t])=>link('seePlan',t,k)).join('')+link('commitments','Personal Commitments')],
    ...(!window.LifeJournalWeb?{health:['Health',()=>link('haHome','Health, Longevity & Healthy Aging')]}:{}),
    learning:['Learning',()=>link('lsLearning','My Learning Journey')],
    people:['People',()=>link('relationships','Relationships & Connections')],
    joy:['Enjoyment',()=>link('lsJoy','Joy & Happiness')],
    memories:['Memories',()=>stories.filter(x=>x.date===date&&!meta.has(x.id)).map(x=>link('read',x.title,x.id)).join('')+link('write','Write journal')]
  }
  const layout=[...(window.dailyLayout||[])]
  for(const k of Object.keys(sections)) if(!layout.includes(k)&&!layout.includes('-'+k))layout.push(k)
  const homeNames={overview:'Priorities & progress',daily:'Day & week',mind:'Learning',joy:'Joy & Happiness',future:'My Future Life',
    freedom:'Financial freedom',health:'Health',rhythm:'Life rhythm',values:'Values',people:'Relationships',
    story:'Life story',books:'Bookshelf',dreams:'Dreams',experiments:'Experiments'}
  const homeOrder=[...(window.homeLayout||[])]
  for(const k of Object.keys(homeNames))if(!homeOrder.includes(k)&&!homeOrder.includes('-'+k))homeOrder.push(k)
  function compassHome(cards){
    const controls=homeOrder.map((v,i)=>{
      const k=v.replace(/^-/,'')
      if(!Object.hasOwn(homeNames,k))return ''
      return row('<strong>'+esc(homeNames[k])+'</strong>'+
        (i?button('fwHomeLayout','↑',i+':up'):'')+
        (i+1<homeOrder.length?button('fwHomeLayout','↓',i+':down'):'')+
        button('fwHomeLayout',v===k?'Hide':'Show',i+':toggle'))
    }).join('')
    // Keep the user's first visible card on top, including older saved layouts.
    const [first='',...rest]=homeOrder.filter(k=>Object.hasOwn(cards,k)).map(k=>cards[k]?.()).filter(Boolean)
    const customize=window.LifeJournalWeb?'':disclosureRow('customize','Customize dashboard',
      note('The first visible card stays on top on this device.')+controls+button('fwHomeLayout','Restore default layout','reset'))
    return first+(rest.length?disclosureRow('cards','More cards',customize+rest.join('')):customize)
  }
  function todayBoard(linksOnly=false){
    const controls=layout.map((v,i)=>{
      const hidden=v.startsWith('-'), k=v.replace(/^-/,'')
      if(!Object.hasOwn(sections,k))return ''
      return row('<strong>'+esc(sections[k][0])+'</strong>'+
        (i?button('fwLayout','↑',i+':up'):'')+(i+1<layout.length?button('fwLayout','↓',i+':down'):'')+
        button('fwLayout',hidden?'Show':'Hide',i+':toggle'))
    }).join('')
    const cards=layout.filter(k=>Object.hasOwn(sections,k)).map(k=>box(sections[k][0],row(sections[k][1]()))).join('')
    if(linksOnly)return '<div class="fw-columns">'+cards+'</div>'
    return disclosureRow('dayCards','Daily overview',
      (window.LifeJournalWeb?'':fold('Customize on this device',controls,state.dailyCustomize))+
      '<div class="fw-columns">'+cards+'</div>')
  }
  function home() {
    const daily=(name,title)=>link('fwOpen',title,name+':'+date)
    const main=daily('fwDay',day?'Edit my day':'Plan my day')+daily('fwTrack','Update progress')+
      daily('fwEvening',saved?'View reflection':'Reflect on today')+
      daily('fwWeek','Weekly focus')+link('dashReview','Weekly review','Weekly:'+date)
    const memories=daily('fwPage','My day in detail')+daily('fwAlign','Plans and actual time')+
      daily('fwOrdinary','Bookmarked days')+daily('fwPatterns','Daily patterns')
    const unfinished=Object.keys(drafts).filter(k=>k.startsWith('focus:')).map(k=>{
        const [,name,d]=k.split(':')
        return link('fwOpen','Continue draft · '+labels[name]+' · '+d,name+':'+d)
      }).join('')
    return '<div class="lc-links">'+unfinished+main+'</div>'+
      disclosureRow('dayHistory','Look back','<div class="lc-links">'+memories+'</div>')+todayBoard()
  }
  function form(body,label) {
    if(view==='fwEvening')return `<form id="fw-form" class="le-form">${body}
      <p class="le-mini" id="fw-draft" role="status">${draft?'Draft restored. ':''}</p>
      <p class="le-error" role="alert"></p>${row(
        '<span id="fw-retry" hidden>'+button('fwSave','Retry')+'</span>'+
        (draft?button('fwDiscard',state.discarding===draftKey?'Confirm discard':'Discard draft'):''))}</form>`

    return `<form id="fw-form" class="le-form">${body}${inline?'<div class="td-footer">':''}
      <p class="le-mini" id="fw-draft" role="status">${inline?(draft?'Saving…':'✓ All changes saved'):!draftsReadable?'Local drafts are unavailable. Save before leaving.':draft?'Draft restored.':'Valid entries save automatically.'}</p>
      <p class="le-error" role="alert"></p>${row((inline?
        (date!==now?button('fwBrowse','Today',now):'')+
        (date<=now?open('fwEvening','Daily Review',date,'le-go'):'')+
        '<span id="fw-retry" hidden>'+button('fwSave','Retry')+'</span>':button('fwSave',label,'','le-go'))+
        (draft?button('fwDiscard',state.discarding===draftKey?'Confirm discard':'Discard draft') :''))}${inline?'</div>':''}</form>`
  }
  const answers=(questions,values=[])=>questions.map((q,i)=>text('answer'+i,q,values[i],true)).join('')
  function earlier() {
    const last=adjacentReview(week,-1)
    return (last?store[weekKey(last)]?.items||[]:[]).filter(x=>['Unfinished','Partially completed'].includes(x.status))
  }
  function planAnswers(record,questions) {
    return questions.map((q,i)=>record?.answers?.[i]
      ? Journal.reflectionHTML(q+'\n'+record.answers[i],esc,questions) : '').join('')
  }
  function history(record) {
    if(!record?.history?.length) return ''
    return fold('Change history · '+record.history.length,record.history.map(v=>`<article>${note(v.updated)}
      ${v.items.map(x=>`<p>${esc(x.title)} · ${esc(x.status)}${x.to?' → '+esc(x.to):''}</p>`).join('')}
      ${planAnswers(v,view==='fwWeek'?ahead:morning)}</article>`).join(''))
  }
  // Use the visible journal text so editing or removing the answer leaves no hidden copy.
  const previous=adjacentReview({start:date},-1)
  const priorNotes=stories.find(x=>x.raw.focusDate===previous)?.raw.notes||''
  const adjustment=priorNotes.includes(adjustmentPrompt+'\n')?priorNotes.split(adjustmentPrompt+'\n').at(-1).replace(/\s+/g,' ').trim():''
  function todayIntentions(){
    state.focusBase=draft?draft.base:store[key]||null
    const planned=(state.focusBase?.items||[])
    const done=planned.filter(x=>x.status==='Completed').length
    const started=planned.filter(x=>x.status==='Partially completed').length
    const progress=date<=now&&planned.length?`<span class="td-count">${started?started+' in progress · ':''}${done} of ${planned.length} complete${planned.map((_,i)=>'<i class="'+(i<done?'filled':i<done+started?'started':'')+'"></i>').join('')}</span>`:''
    const title=date===tomorrow?'Tomorrow’s Intentions':date===now?'Today’s Intentions':esc(longdate(date))+' · Intentions'
    const arrow=(dir,icon)=>{
      const target=adjacentReview({start:date,end:date},dir)
      return btn('fwBrowse',I(icon,18),'le-icon',target||'',
        `aria-label="${dir<0?'Previous':'Next'} day’s intentions" ${!target||target>tomorrow?'disabled':''}`)
    }
    const heading=`<div class="td-heading"><div class="td-days">${arrow(-1,'left')}
      <h2 aria-live="polite">${title}</h2>
      ${arrow(1,'right')}</div>${progress}</div>`
    return '<section class="fw-page pg td-intentions">'+heading+planner(state.focusBase)+'</section>'
  }
  // Index the original records so progress and links follow each draft move.
  const order=/^(012|021|102|120|201|210)$/.test(draft?.fields?.slotOrder)
    ?draft.fields.slotOrder:'012'
  function moveButtons(i){
    const arrow=(step,label)=>btn('fwMove',I('down',18),'le-icon fw-'+label,i+':'+(i+step),
      'aria-label="Move intention '+(i+1)+' '+label+'" title="Move '+label+'"')
    const arrows=(i?arrow(-1,'up'):'')+(i<2?arrow(1,'down'):'')
    if(!inline)return '<div class="fw-moves">'+arrows+'</div>'
    return `<details class="td-grip"><summary aria-label="Reorder intention ${i+1}" title="Drag or tap to reorder"></summary><div class="fw-moves">${arrows}</div></details>`
  }
  function bindGrips(form){
    const slots=[...form.querySelectorAll('.td-slots .fw-slot')]
    slots.forEach((slot,index)=>{
      const grip=slot.querySelector('summary')
      grip.onpointerdown=e=>{
        if(e.button!==0||!e.isPrimary)return
        grip.setPointerCapture(e.pointerId)
        let target=index
        const clear=()=>slots.forEach(row=>row.classList.remove('td-target'))
        grip.onpointermove=event=>{
          if(event.pointerId!==e.pointerId)return
          clear()
          target=slots.findIndex(row=>{
            const rect=row.getBoundingClientRect()
            return event.clientY>=rect.top&&event.clientY<rect.bottom&&event.clientX>=rect.left&&event.clientX<=rect.right
          })
          if(target>=0&&target!==index)slots[target].classList.add('td-target')
        }
        grip.onlostpointercapture=()=>{
          clear()
          grip.onpointermove=grip.onpointerup=null
        }
        grip.onpointerup=event=>{
          if(event.pointerId===e.pointerId&&target>=0&&target!==index)run('fwMove',index+':'+target)
        }
      }
    })
  }
  function planner(base) {
    const isWeek=view==='fwWeek'
    const list=base?.items||[]
    const source=goalIds.includes(state.fromGoal)?goals[state.fromGoal]:null
    const slot=source&&!draft&&list.length<3?list.length:-1
    const seedTitle=source?.horizon===(isWeek?'Weekly':'Daily')&&!list.some(x=>x.title===source.title)?source.title:''
    const hint=source&&draft?'Finish your existing draft before adding another item from this goal.':
      source&&slot<0?'All three spaces are filled. Choose another date.':''
    const carry=isWeek?earlier().filter(x=>!list.some(y=>y.fromPriority===x.id)):[]
    const fields=[0,1,2].map(i=>{
      const x=list[order[i]]||(i===slot?{goal:state.fromGoal,title:seedTitle}:{})
      const name=isWeek?'Priority '+(i+1):inline?String(i+1):i?'Intention '+(i+1):
        date===now?'What matters most today?':'What matters most on '+longdate(date)+'?'
      const moves=isWeek?'':moveButtons(i)
      if(inline&&x.status==='Rescheduled')return '<div class="fw-slot">'+moves+
        btn('fwOpen','<span>'+esc(x.title)+'</span><small>Rescheduled to '+esc(x.to)+' →</small>',
          'td-rescheduled','fwTrack:'+x.to)+'</div>'
      if(!isWeek&&x.status==='Rescheduled')return '<div class="fw-slot">'+moves+Journal.reviewPrompt(name,esc,titleIcon)+
        box(x.title,note('Rescheduled to '+x.to)+open('fwTrack','View new date',x.to))+'</div>'
      if(x.status==='Rescheduled') return box(x.title,note('Rescheduled to '+x.to)+open('fwTrack','View new date',x.to))
      // Round-trip saved links, draft values and the originating goal without selectors.
      const linkKeys=isWeek?['goal','quarter','lesson','plan']:['goal','priority','plan']
      const hiddenLinks=linkKeys.map(k=>`<input type="hidden" name="${k+i}" value="${esc(x[k]||'')}">`).join('')
      const linkedGoal = options.find(o=>o.key===x.tacticLink)?.goal
      const area = x.area || goals[x.goal]?.area || priorities.find(p=>p.id && p.id===x.priority)?.area || data.commitments?.[x.plan]?.plan?.area
      const accent = linkedGoal ? goalAccent(linkedGoal) : areaAccent(area)
      return `<div class="fw-slot"${accent}>${moves}${text('title'+i,name,x.title||(isWeek&&i===list.length?state.rhPriority:''))}
        ${isWeek?`<div class="le-pair">${pick('area'+i,'Life area',window.orderLifeAreas(areas).map(a=>[a,a]),x.area,'Optional')}${pick('status'+i,'Progress',statuses.filter(s=>s!=='Rescheduled').map(s=>[s,s]),x.status||'Unfinished','')}</div>`:''}
        ${isWeek?'':pick('tacticLink'+i,'Source',options.map(o=>[o.key,o.label]),x.tacticLink,'Independent',inline)}
        ${inline&&date<=now&&x.id&&canToggle(x)&&!draft?btn('fwToggle',
          '<span class="fw-today-mark" aria-hidden="true">'+(x.status==='Completed'?I('check',12):'')+'</span>',
          'fw-complete',order[i],statusAttrs(x)):''}
        ${canMoveTomorrow(x)&&!draft?'<div class="td-tomorrow">'+btn('fwTomorrow','Move to Tomorrow','td-next',x.id,
          'aria-label="Move to Tomorrow: '+esc(x.title)+'"')+
          (x.status==='Unfinished'?`<details class="td-correct"><summary>${I('calendar',15)}Change date</summary>
            <div><span>Remove from today’s count and plan for</span>
              <input type="date" id="td-date-${order[i]}" aria-label="New date for ${esc(x.title)}" min="${tomorrow}" max="9999-12-24">
              ${btn('fwCorrect','Save date','le-link',x.id)}
            </div></details>`:'')+'</div>':''}
        ${hiddenLinks}
        ${x.id?trace(x):''}
        ${x.from?(inline?`<small class="td-origin">Moved from <time datetime="${esc(x.from)}">${esc(x.from)}</time></small>`:note('Moved from '+x.from)):''}${x.fromPriority?note('Carried forward from last week'):''}</div>`
    })
    const slots=fields.join('')+(isWeek?'':'<input type="hidden" name="slotOrder" value="'+order+'">')
    // Keep legacy answers in the form so draft restoration and saves retain them.
    const prompts=isWeek?fold('Looking ahead',answers(ahead,base?.answers),true):
      morning.map((_,i)=>`<input type="hidden" name="answer${i}" value="${esc(base?.answers?.[i]||'')}">`).join('')
    const linked=list.map(x=>{
      const lesson=stories.find(s=>s.id===x.lesson && s.lesson.trim())
      return note(x.title)+connections('item:'+x.id)+(goals[x.goal]?link('seeGoal',goals[x.goal].title,x.goal):'')+
        (data.commitments?.[x.plan]?link('seePlan',data.commitments[x.plan].plan.title,x.plan):'')+
        (lesson?link('read',lesson.lesson,lesson.id):'')+
        (x.priority?open('fwWeek','Review weekly focus'):'')
    }).join('')
    const carryUI=carry.length?fold('Carry forward from last week',note('Choose unfinished priorities to copy into the available spaces. Nothing moves automatically.')+
      carry.map(x=>`<label class="fw-choice"><input type="checkbox" name="carry" value="${esc(x.id)}">${esc(x.title)}</label>`).join(''),true):''
    const intro=isWeek?'Choose up to three priorities.':''
    const latest=store[key]||null
    const stale=draft&&!Journal.equal(base,latest)?box('This plan changed on another device',
      note('Your draft is below. Compare it with the saved plan before discarding the draft.')+
      items(latest?.items||[],describe,'No items saved.')+planAnswers(latest,isWeek?ahead:morning)):''
    const yesterday=!isWeek&&adjustment?box(date===now?'Yesterday’s adjustment':'Adjustment from '+longdate(previous),
      note(adjustment)+button('fwCarryStep','Add to an empty intention')):''
    const savedAnswers=isWeek&&!stale?planAnswers(latest,ahead):''
    if(inline)return stale+form('<div class="td-slots">'+slots+'</div>'+prompts+yesterday)
    return stale+(hint?note(hint):'')+(isWeek?note(intro):'')+
      (savedAnswers?fold('Saved answers',savedAnswers):'')+
      form(yesterday+carryUI+slots+prompts,isWeek?'Save weekly focus':'Save intentions')+
      (isWeek?button('dashReview','Review this week','Weekly:'+date):row(open('fwTrack','Follow-through')+open('fwEvening','Daily reflection')))+(linked?fold('Open linked records',linked):'')+history(base)
  }
  function actualTime(){
    const controls=timeBusy?note('Reading totals…'):row(button('ttLoad',timeSnapshot?'Refresh totals':'Read Time Tracker totals')+
      (timeSnapshot?button('ttMap','Map categories')+button('ttDisconnect','Disconnect'):''))
    const source=note('Read-only · Eastern time. Totals stay out of journal entries and backups.')+controls+
      (timeFailure?note(timeFailure):'')
    if(!timeSnapshot)return source
    const stamp=note('Snapshot · '+timeSnapshot.asOf.replace('T',' '))
    if(date<timeSnapshot.from||date>timeSnapshot.through)return source+stamp+note('This date is outside the available report.')
    const {total,byArea,byCategory}=timeStats({start:date,end:date})
    if(!total)return source+stamp+note('No time recorded for this date.')
    const line=(name,ms,isArea=false)=>'<div class="fw-line"><span>'+(isArea?window.lifeAreaLabel(name):esc(name))+'</span><strong>'+duration(ms)+'</strong></div>'+
      '<meter class="fw-time"'+(isArea?areaAccent(name):'')+' aria-label="'+esc(name)+'" max="'+total+'" value="'+ms+'"></meter>'
    const categories=[...byCategory].sort((a,b)=>b[1]-a[1]).map(([k,n])=>line(k||'Uncategorized',n)).join('')
    const names=[...new Set([...defaultAreas,...byArea.keys()])].filter(Boolean)
    const missing=names.filter(k=>!byArea.has(k))
    return source+stamp+'<h4>Tracked · '+duration(total)+'</h4>'+categories+
      '<h4>Time by life area</h4>'+names.filter(k=>byArea.has(k)).map(k=>line(k,byArea.get(k),true)).join('')+
      (byArea.has('')?line('Unmapped',byArea.get('')):'')+
      (missing.length?fold('No mapped time · '+missing.length,'<p>'+missing.map(window.lifeAreaLabel).join(' · ')+'</p>'+note('These activities may simply be untracked.')):'')
  }
  const dated=['fwPage','fwPatterns','fwOrdinary'].includes(view)?stories.filter(x=>!meta.has(x.id)&&x.date<=date):[]
  const onDay=dated.filter(x=>x.date===date)
  function moment(x){
    const text=x.raw.focusDate?Journal.dailyText(x.raw,store[dayKey(x.raw.focusDate)]).body||x.lesson:x.note
    return '<article class="fw-slot">'+link('read',x.title,x.id)+
      (text&&text!==x.title?note(Array.from(text).slice(0,160).join('')+(text.length>160?'…':'')):'')+
      row(button('bookmark',x.fav?'Remove bookmark':'Bookmark this moment',x.id))+'</article>'
  }
  function savedPlan(raw){
    const {plan,unavailable}=Journal.dailyText(raw,store[dayKey(raw.focusDate)])
    if(unavailable)return note('The plan from the time of this reflection is unavailable.')
    return plan?fold('Plan when this reflection was saved','<p class="bk-prose" style="white-space:pre-wrap">'+(Journal.reflectionHTML(plan,esc,morning)||esc(plan))+'</p>'):''
  }
  const answerNote = text => '<p class="bk-prose" style="white-space:pre-wrap">'+esc(Journal.bulletNotes(text))+'</p>'
  const reviewTags = value => Journal.entryTags('Daily Review, '+(value || '')).join(', ')
  function eveningSummary(){
    if(!saved){
      const fields=drafts['focus:fwEvening:'+date]?.fields||{}
      return [...evening,...steps].map((q,i)=>fields['answer'+i]?'<h4>'+Journal.reviewPrompt(q,esc)+'</h4>'+answerNote(fields['answer'+i]):'').join('')
    }
    const {body}=Journal.dailyText(saved.raw,day)
    return (body?'<p class="bk-prose" style="white-space:pre-wrap">'+(Journal.reflectionHTML(body,esc)||esc(body))+'</p>':'')+
      (saved.lesson?'<h4>What I learned</h4>'+answerNote(saved.lesson):'')+
      link('read','Open saved reflection',saved.id)
  }
  function onePage(){
    const memories=onDay.filter(x=>!x.raw.focusDate)
    const people=[...new Set(memories.flatMap(x=>x.people))]
    const eveningText=eveningSummary()
    return '<div class="fw-columns"><div>'+
      box('My direction',items(intentions,describe,'No intentions saved.')+
        planAnswers(day,morning)+
        row(open('fwDay',drafts['focus:fwDay:'+date]?'Continue morning draft':'Daily direction')+open('fwTrack','Update results')))+
      box('Where my time went',actualTime())+'</div><div>'+
      box('Moments & people',(people.length?note(people.join(' · ')):'')+
        items(memories,moment,'No memories recorded for this date.')+
        (date===now?link('write','Write journal'):'')+open('fwOrdinary','Ordinary days'))+
      box('Evening reflection',(eveningText||note('What made this day worth remembering?'))+
        row(open('fwEvening',saved?'Review':'Reflect')+open('fwAlign','Evening alignment')+open('fwPatterns','Daily patterns')))+
      '</div></div>'
  }
  function ordinary(){
    const marked=dated.filter(x=>x.fav).sort((a,b)=>b.date.localeCompare(a.date))
    const days=[...new Set(marked.map(x=>x.date))]
    const limit=state.ordinaryLimit||10
    return box('A moment worth keeping',note('Choose a date and bookmark a memory. This uses your journal bookmarks.')+
      items(onDay.filter(x=>!x.fav),moment,'No other memories on this date.')+(date===now?link('write','Write journal'):''))+
      box('Bookmarked days through '+longdate(date),items(days.slice(0,limit),d=>
        fold(longdate(d),marked.filter(x=>x.date===d).map(moment).join('')+open('fwPage','See the whole day',d),d===date),
        'Your bookmarked days will appear here.')+(days.length>limit?button('fwMore','Show more days'):''))
  }
  function patterns(){
    const span=state.patternSpan||30
    const start=new Date(Date.parse(date)-(span-1)*86400000).toISOString().slice(0,10)
    const records=dated.filter(x=>x.date>=start)
    const days=new Set(records.map(x=>x.date))
    function series(title,keys,isArea=false){
      const groups=new Map()
      for(const x of records)for(const k of keys(x).filter(Boolean)){
        if(!groups.has(k))groups.set(k,new Set())
        groups.get(k).add(x.date)
      }
      const repeated=[...groups].filter(([,ds])=>ds.size>1).sort((a,b)=>b[1].size-a[1].size)
      return box(title,items(repeated,([k,ds])=>fold(k+' · '+ds.size+' days',
        row([...ds].sort().reverse().map(d=>open('fwPage',longdate(d),d)).join('')),false,isArea?k:null),'No repeats across recorded days yet.'))
    }
    return row([7,30,90].map(n=>button('fwSpan',n+' days',n,n===span?'le-go':'le-ghost')).join(''))+
      note(longdate(start)+' – '+longdate(date)+' · '+days.size+' days with entries. Each day counts once per group. Select a pattern to revisit its days.')+
      '<div class="fw-columns">'+series('People in my memories',x=>x.people)+series('Recurring journal tags',x=>x.entryTags)+
      series('Life areas in my memories',x=>x.tags.map(i=>areas[i]),true)+
      series('Moments I bookmarked',x=>x.fav?x.tags.map(i=>areas[i]):[],true)+'</div>'
  }
  function alignment(){
    const ideal=data.lifeRhythm?.['use:'+week.start]
    const weekday=(new Date(date).getUTCDay()+6)%7+1
    const next=adjacentReview({end:date},1)
    const reflectLabel=date===now?'Reflect on today':'Reflect on '+longdate(date)
    const reflection=eveningSummary()
    return dailyScore()+box('My intended day',items(intentions,describe,'No intentions saved.')+
      planAnswers(day,morning)+
      row(open('fwDay','Daily direction')+open('fwTrack','Update results'))) +
      box('My ideal week', (ideal?note(ideal.title)+note(ideal.answers[0])+note(ideal.answers[weekday]||'Open day')+
        note(ideal.answers[8]):note('No template applied to this week.'))+button('fwIdeal','View this week'))+
      box('My actual day',actualTime()+stories.filter(x=>x.date===date&&!meta.has(x.id)&&!x.raw.focusDate)
        .map(x=>link('read',x.title,x.id)).join(''))+
      box('My evening alignment summary',(reflection||note('What mattered most? What would you change?'))+
        row(open('fwEvening',saved?'Review saved entry':reflectLabel,date,'le-go')+
          (next?open('fwDay',date===now?'Plan tomorrow':'Plan for '+longdate(next),next):'')))
  }
  function reflect() {
    if(saved) return box('Saved to your journal',eveningSummary()+link('edit','Edit journal entry',saved.id))
    if(date>now) return note('Come back on this date to reflect.')
    if(data.events.some(e=>e.id==='daily-'+date)) return note('An entry already exists for this date. Check archived or hidden entries.')
    // Keep each prompt at its original index so drafts, lessons and next steps still round-trip.
    const questions=[...evening,...steps]
    const question=i=>text('answer'+i,questions[i],'',true)
    const answered=i=>!!draft?.fields?.['answer'+i]
    const nextSteps=steps.map((_,i)=>evening.length+i)
    return form(question(featuredPrompt)+question(1)+question(5)+
      retiredPrompts.concat(nextSteps).filter(answered).map(i=>text('answer'+i,'Previous draft answer','',true)).join(''))
  }
  function track() {
    const cards=dailyScore()+items(intentions,(x,i)=>{
      const p=periodData(x.plan,date)
      const logged=p?.logs.some(([,v])=>v.date===date||v.intentionId===x.id)
      const offer=x.status==='Completed' && p && date<=now
      const prior=x.from?open('fwTrack','From '+x.from,x.from):''
      const changeStatus=x.to?open('fwTrack','Rescheduled to '+x.to,x.to):
        `<div class="le-form" id="fw-item-${i}">
        ${pick('status','Result',statuses.map(s=>[s,s]),x.status,'')}
        <label class="le-field" hidden>Move to<input name="move" type="date" min="${adjacentReview({end:date},1)}"></label>
        ${row(button('fwStatus','Save result',i))}</div>`
      return box(x.title,describe(x)+changeStatus+prior+
        (offer?(logged?note('A completion is already recorded for this intention or date.'):button('fwLog','Confirm commitment completion',i,'le-go')):'')+
        (x.plan&&data.commitments?.[x.plan]?link('seePlan','View commitment',x.plan):''))
    },'No intentions planned for this date.')
    return note('Updating a result never changes a commitment. Confirm a linked completion separately.')+cards+
      row(open('fwDay','Plan this day')+open('fwEvening','Daily reflection'))+history(day)+
      box('Commitment progress',link('dashOpen','Log a commitment completion','commitments'))
  }
  function review(period,list) {
    const focus=store[weekKey(period.start)]
    const days=Object.entries(store).filter(([k])=>k.startsWith('day:') && k.slice(4)>=period.start && k.slice(4)<=period.end)
      .sort(([a],[b])=>a.localeCompare(b))
    const all=days.flatMap(([,v])=>v.items)
    const tally=xs=>xs.length?xs.filter(x=>x.status==='Completed').length+' of '+xs.length+' completed':'None planned'
    const cutoff=period.end<now?period.end:now
    const records=plans.map(([id,r])=>quarterPlan(id,r,period,cutoff,now)).filter(Boolean)
    const memories=list.filter(x=>x.date<=now)
    const next=adjacentReview(period,1)
    const selected=memories.filter(x=>x.fav||x.raw.growthMilestone)
    const show=(title,xs)=>xs.length?fold(title+' · '+xs.length,xs.map(x=>compact(x)).join('')):''
    const areaCounts=window.orderLifeAreas(areas.entries(),([,a])=>a).map(([i,a])=>{
      const count=memories.filter(x=>x.tags.includes(i)).length
      return count?note(a+' · '+count):''
    }).join('')
    // The planning form already includes the looking-ahead prompts.
    return `<section class="fw-review">
      ${focus?fold('Weekly focus · '+tally(focus.items),focus.items.map(x=>`<p>${esc(x.title)} · ${esc(x.status)}</p>`+trace(x)).join('')+planAnswers(focus,ahead)+open('fwWeek','Review priorities',period.start)):''}
      ${days.length?fold('Intentions · '+tally(all),days.map(([k,v])=>link('fwOpen',k.slice(4)+' · '+tally(v.items),'fwTrack:'+k.slice(4))).join('')):''}
      ${records.length?fold('Commitment consistency',note('Only finished tracking periods within this week count. Changes and pauses exclude split periods.')+
        records.map(r=>link('seePlan',r.title+' · '+quarterRate(r.periods),r.key)).join('')):''}
      ${show('Meaningful memories',selected)}
      ${show('Daily reflections',memories.filter(x=>x.raw.focusDate))}
      ${show('Lessons & decisions',memories.filter(x=>x.lesson.trim()||x.raw.decision))}
      ${areaCounts?fold('Life areas',areaCounts):''}
      ${row((focus?'':open('fwWeek','Set weekly focus',period.start))+(next?open('fwWeek','Plan next week',next):''))}</section>`
  }
  const formEl=()=>document.getElementById('fw-form')
  function page() {
    state.asOf=now
    const heading=view==='fwDay'&&date!==now?'Daily intentions':labels[view]
    cover(heading,view==='fwWeek'?week.label:longdate(date))
    state.focusBase=draft?draft.base:store[key]||null
    const content=view==='fwHome'?home():navigation()+
      (view==='fwEvening'?reviewGoals(cycle,number,number):'')+
      (view==='fwPage'?onePage():view==='fwPatterns'?patterns():view==='fwOrdinary'?ordinary():view==='fwAlign'?alignment():view==='fwTrack'?track():view==='fwEvening'?reflect():planner(state.focusBase))
    return `<div class="le-length lc-page pg fw-page">${content}</div>`
  }
  function restore() {
    const form=formEl()
    if(!form)return
    for(const el of form.querySelectorAll('select[name^=tacticLink]')){
      const title=form.elements.namedItem('title'+el.name.slice(-1))
      const sync=()=>{
        const option=options.find(o=>o.key===el.value)
        if(inline){
          const label=el.closest('label')
          label.classList.add('td-link')
          label.classList.toggle('linked',!!el.value)
          el.title=el.value?'Linked goal · '+el.selectedOptions[0].textContent:'Link a goal'
          el.setAttribute('aria-description',el.title)
          title.placeholder=''
        }
        if(option&&!title.value.trim())title.value=option.t.title
      }
      el.oninput=el.onchange=sync
    }
    if(draft)for(const el of form.elements) {
      if(!el.name) continue
      if(el.type==='checkbox') el.checked=draft.carry.includes(el.value)
      else if(Object.hasOwn(draft.fields,el.name)) {
        const value=draft.fields[el.name]
        // An empty inline edit cannot delete an existing intention. Keep its saved title.
        if(inline&&/^title[0-2]$/.test(el.name)&&!String(value).trim()&&el.defaultValue)continue
        if(el.tagName==='SELECT'&&value&&![...el.options].some(o=>o.value===value))
          el.add(new Option('Earlier link · keep',value))
        el.value=value
      }
    }
    for(const el of form.querySelectorAll('select[name^=tacticLink]'))el.onchange()
    if(inline)bindGrips(form)
    if(inline&&draft){
      // Wait for the saved day to sync before retrying a restored draft.
      if(!Journal.equal(draft.base,day||null))document.getElementById('fw-draft').textContent='Draft differs from the saved plan.'
      else if(failedIntentions.has(draft))saveFailed()
      else scheduleIntentions(draftKey,draft)
    }
  }
  function saveFailed(){
    document.getElementById('fw-draft').textContent='Save failed'
    document.getElementById('fw-retry').hidden=false
  }
  function formValues(form) {
    const values=new FormData(form)
    // Preserve custom metadata from drafts created before the controls were removed.
    if(view==='fwEvening') {
      values.set('entryTags',draft?.fields?.entryTags||'')
      values.set('area',draft?.fields?.area||'Life Vision')
      const previous=draft?.fields?.memory
      if(previous&&stories.some(x=>x.id===previous&&!meta.has(x.id)&&x.date<=date))
        values.set('memory',previous)
    }
    return values
  }
  function remember(move) {
    const form=formEl()
    delete state.discarding
    const discard=form.querySelector('[data-do=fwDiscard]')
    if(discard) discard.textContent='Discard draft'
    const values=formValues(form)
    if(move){
      const [a,b]=move
      const indices=[0,1,2]
      indices.splice(b,0,...indices.splice(a,1))
      values.set('slotOrder',indices.map(i=>order[i]).join(''))
      for(const key of ['title','goal','priority','plan','tacticLink']){
        const reordered=indices.map(i=>values.get(key+i))
        reordered.forEach((value,i)=>{
          if(value===null)values.delete(key+i)
          else values.set(key+i,value)
        })
      }
    }
    if(!inline && !move && form.savedOrder)values.set('slotOrder',form.savedOrder)
    drafts[draftKey]={id:'',areas:[],originalAreas:[],base:state.focusBase,fields:Object.fromEntries(values),carry:values.getAll('carry'),
      ...((move||draft?.reordered)?{reordered:true}:{})}
    const status=document.getElementById('fw-draft')
    if(view==='fwEvening'){
      const pending=drafts[draftKey]
      pending.reflectionBase=form.reflectionBase||null
      status.textContent='Saving…'
      form.querySelector('.le-error').textContent=''
      document.getElementById('fw-retry').hidden=true
      clearTimeout(form.saveTimer)
      form.saveTimer=setTimeout(()=>{
        if(form===formEl()&&drafts[draftKey]===pending)run('fwSave')
      },800)
      persistDrafts().then(ok=>{
        if(!ok&&drafts[draftKey]===pending)status.textContent='Local draft unavailable. Stay here until saved.'
      })
      return
    }
    if(inline){
      status.textContent='Saving…'
      document.getElementById('fw-retry').hidden=true
      form.querySelector('.le-error').textContent=''
      const pending=drafts[draftKey]
      scheduleIntentions(draftKey,pending)
      persistDrafts().then(ok=>{
        if(!ok&&drafts[draftKey]===pending)form.querySelector('.le-error').textContent='Local draft unavailable. Stay here until saved.'
      })
      return
    }
    persistDrafts().then(ok=>status.textContent=ok?'Draft saved locally.':'Draft unavailable. Save before leaving.')
  }
  async function clear() {
    if(!drafts[draftKey]) return
    delete drafts[draftKey]
    if(!await persistDrafts()) notify('Could not clear the draft on this device.')
  }
  const version=(before,items,answers)=>{
    const {history=[],...old}=before||{}
    return {items,answers,updated:now,history:before?[old,...history]:[]}
  }
  const operation=value=>({type:'focus',id:key,value,before:Object.fromEntries(Object.keys(value).map(k=>[k,store[k]||null]))})
  function warn(message) {
    const alert=formEl()?.querySelector('.le-error')
    if(!alert) return notify(message)
    alert.textContent=message
    alert.scrollIntoView({block:'center'})
  }
  async function save(prepare) {
    if(!formEl()) return
    const values=formValues(formEl())
    const field=k=>String(values.get(k)||'').trim()
    const read=qs=>qs.map((_,i)=>field('answer'+i))
    if(view==='fwEvening') {
      const responses=read([...evening,...steps])
      const form=formEl()
      const before=form.reflectionBase||draft?.reflectionBase
      if(!responses.some(Boolean)){
        if(before)return warn('Add an answer or delete the saved entry from your journal.')
        await clear()
        form.querySelector('#fw-draft').textContent='Nothing to save.'
        return
      }
      if(date>now||!Journal.equal(before||null,data.events.find(e=>e.id==='daily-'+date)||null)) return warn('Check the saved entry for this date.')
      const entryTags=reviewTags(field('entryTags'))
      const area=field('area')
      // Use the existing lesson field. Older clients require nonempty
      // journal notes, so retain their sole Q&A format for lesson-only days.
      const notes=[...evening,...steps].flatMap((q,i)=>i!==4&&responses[i]?[q+'\n'+responses[i]]:[])
        .join('\n\n')||Journal.lessonText(responses[4])
      const time=new Date()
      const memory=field('memory')
      if(memory&&!stories.some(x=>x.id===memory&&!meta.has(x.id)))return warn('Choose a visible memory or remove the link.')
      const entry={...(memory?{linkedIds:[memory]}:{}),id:'daily-'+date,date,focusDate:date,focusPlanRef:Journal.focusPlanRef(day),title:'每日回顾 · '+longdate(date),notes,entryType:'journal',
        entryTags,area,areas:[area],lesson:responses[4],entryTime:time.toTimeString().slice(0,5),createdAt:time.toISOString()}
      if(!area||Journal.hidden(entry,data)) return warn('Choose a visible life area.')
      const fields={notes,lesson:responses[4]}
      const operation=before?Journal.patch(before,fields):Journal.patch(null,entry)
      if(Object.keys(operation.fields).length&&!await savePlanEdit(operation,true))return
      form.reflectionBase=before?{...before,...fields}:entry
      if(drafts[draftKey]!==draft){
        if(drafts[draftKey])drafts[draftKey].reflectionBase=form.reflectionBase
        return persistDrafts()
      }
      await clear()
      form.querySelector('[data-do=fwDiscard]')?.remove()
      if(!drafts[draftKey])form.querySelector('#fw-draft').textContent='✓ Saved to journal'
      return
    }
    const before=store[key]||null
    if(!Journal.equal(state.focusBase,before)) return warn('This plan has changed. Your draft is preserved. Check the latest plan before re-entering your changes.')
    const isWeek=view==='fwWeek'
    const results=read(isWeek?ahead:morning)
    const list=[], slots=[]
    const form=formEl()
    const indices=form.savedOrder||order
    for(let i=0;i<3;i++) {
      const x=before?.items[indices[i]]
      if(x||field('title'+i))slots.push(i)
      if(x?.to) {list.push(x);continue}
      const title=field('title'+i)||(inline&&x?.title)||''
      const links=isWeek?['goal','quarter','lesson','plan','area']:['goal','priority','plan']
      const info=Object.fromEntries(links.map(k=>[k,field(k+i)]))
      if(!isWeek){
        const ref=field('tacticLink'+i)
        if(ref&&ref!==x?.tacticLink&&x?.status==='Completed')return warn('Reopen the completed intention before linking a different tactic.')
        if(ref&&ref!==x?.tacticLink&&!options.some(o=>o.key===ref))return warn('Choose a current tactic.')
        if(ref||x?.tacticLink)info.tacticLink=ref
      }
      if(info.goal&&info.goal!==x?.goal&&!goalIds.includes(info.goal)) return warn('Choose an available goal or remove its link.')
      if(!isWeek&&!info.goal&&!Object.hasOwn(x||{},'goal')) delete info.goal
      if(!title) {
        if(x) return warn(isWeek
          ? 'An existing priority needs a title. To drop it, restore the title and set Progress to “Released”.'
          : 'An existing intention needs a title. To drop it, restore the title first, then set Result to “Released” in Follow-through.')
        if(Object.values(info).some(Boolean)) return warn('Name each linked item.')
        continue
      }
      const status=isWeek?field('status'+i):x?.status||'Unfinished'
      if(!statuses.includes(status)||status==='Rescheduled') return warn('Choose a valid result.')
      list.push({...x,id:x?.id||planId('item'),title,...info,status})
    }
    if(isWeek) for(const id of values.getAll('carry')) {
      const x=earlier().find(v=>v.id===id)
      if(!x||list.some(v=>v.fromPriority===id)) return warn('Check the previous week before carrying forward.')
      list.push({...x,id:planId('item'),fromPriority:id,status:'Unfinished'})
    }
    if(list.length>3) return warn('Choose at most three priorities including carried items.')
    if(!list.length&&!results.some(Boolean)) return warn('Add an item or answer a question before saving.')
    if(!Journal.equal(list,before?.items)||!Journal.equal(results,before?.answers)) {
      const op=operation({[key]:version(before,list,results)})
      if(prepare){
        // The saved list is compact, while a user may start in the second or third box.
        const nextOrder=[0,1,2].map(i=>[...slots,...[0,1,2].filter(n=>!slots.includes(n))].indexOf(i)).join('')
        await prepare(op)
        if(state.focusBase===op.value[key]){
          form.savedOrder=nextOrder
          if(drafts[draftKey])drafts[draftKey].fields.slotOrder=nextOrder
        }
        return
      }
      if(!await savePlanEdit(op)) return
    }
    if(prepare)return prepare(null)
    await clear()
    if(inline){
      // Autosave rebuilds the rows. Keep any open date pickers attached to their task IDs.
      const dates=new Map([...form.querySelectorAll('.td-correct[open]')].map(panel=>[
        panel.querySelector('[data-do=fwCorrect]').dataset.value,panel.querySelector('input').value
      ]))
      render()
      for(const button of formEl()?.querySelectorAll('[data-do=fwCorrect]')||[]){
        if(!dates.has(button.dataset.value))continue
        const panel=button.closest('.td-correct')
        panel.open=true
        panel.querySelector('input').value=dates.get(button.dataset.value)
      }
      return
    }
    if(isWeek||fromToday) undo()
    else change('fwTrack',date)
    render()
    notify(isWeek?'Weekly focus saved':'Intentions saved')
  }
  async function act(action,value,prepare) {
    if(action==='fwMove'&&view==='fwDay'){
      const valid=['0:1','1:0','1:2','2:1'].includes(value)||(inline&&['0:2','2:0'].includes(value))
      if(!valid||!formEl())return
      const move=value.split(':').map(Number)
      remember(move)
      render()
      formEl()?.querySelector('[name=title'+move[1]+']')?.closest('.fw-slot')?.scrollIntoView({block:'nearest'})
      return
    }
    if(action==='fwIdeal'){
      return showIdeal(date)
    } else if(action==='fwCarryStep'&&view==='fwDay'&&adjustment){
      const inputs=Array.from(formEl().querySelectorAll('input[name^=title]'))
      if(inputs.some(el=>el.value.trim()===adjustment))return notify('Already included.')
      const slot=inputs.find(el=>!el.value.trim())
      if(!slot)return notify('All three intentions are filled.')
      const group=slot.closest('details')
      if(group)group.open=true
      slot.value=adjustment
      remember()
      slot.focus()
      return
    } else if(action==='fwSpan')state.patternSpan=Number(value)
    else if(action==='fwMore')state.ordinaryLimit=(state.ordinaryLimit||10)+10
    else if(action==='fwLayout'||action==='fwHomeLayout'){
      const home=action==='fwHomeLayout'
      const opName=home?'homeLayout':'dailyLayout'
      const order=home?homeOrder:layout
      const [index,op]=value.split(':'), i=Number(index)
      if(value==='reset')order.length=0
      else if(op==='toggle')order[i]=order[i].startsWith('-')?order[i].slice(1):'-'+order[i]
      else {
        const j=i+(op==='up'?-1:1)
        if(!order[j])return
        ;[order[i],order[j]]=[order[j],order[i]]
      }
      try {
        await window.webkit.messageHandlers.journal.postMessage({op:opName,layout:order})
        window[opName]=order
        if(home)state.groups={...state.groups,cards:true,customize:true}
        else state.dailyCustomize=true
      } catch {return notify('Could not save dashboard layout.')}
    } else if(action==='fwBrowse'&&inline) {
      if(!Journal.validDate(value)||value<'0001-01-08'||value>tomorrow)return
      state.intentionsDate=value===now?'':value
    } else if(action==='fwOpen') {
      state.dailyCustomize=false
      const [name,d]=value.split(':')
      if(!Object.hasOwn(labels,name)||!Journal.validDate(d)) return
      change(name,d)
    } else if(action==='fwDate') {
      delete state.rhPriority
      delete state.discarding
      if(!Journal.validDate(value)||value<'0001-01-08'||value>'9999-12-24') return
      state.ref=value
    } else if(action==='fwSave'){
      if(view==='fwEvening'){
        const form=formEl()
        if(!form||!draft)return
        clearTimeout(form.saveTimer)
        form.querySelector('#fw-retry').hidden=true
        try{await save()}finally{
          if(form===formEl()&&drafts[draftKey]===draft)saveFailed()
        }
        return
      }
      if(!inline)return save(prepare)
      const pending=drafts[draftKey]
      document.getElementById('fw-draft').textContent='Saving…'
      document.getElementById('fw-retry').hidden=true
      try {await save()} finally {
        if(pending&&drafts[draftKey]===pending){
          failedIntentions.add(pending)
          if(formEl())saveFailed()
        }
      }
      return
    }
    else if(action==='fwDiscard') {
      if(state.discarding!==draftKey) {state.discarding=draftKey;return render()}
      await clear()
      delete state.rhPriority
      delete state.fromGoal
      delete state.discarding
    } else {
      const correct=action==='fwCorrect'
      const quick=correct||action==='fwTomorrow'
      const i=quick?intentions.findIndex(item=>item.id===value):Number(value)
      const x=intentions[i]
      if(!x||x.to||!Journal.equal(state.focusBase,day)) return notify('This intention changed. Reopen it to continue.')
      if(quick||action==='fwStatus'||action==='fwToggle') {
        if(quick&&!canMoveTomorrow(x))return
        const toggle=action==='fwToggle'
        if(toggle&&(!inline||state.asOf!==now||!canToggle(x)))return
        const group=quick||toggle?null:document.getElementById('fw-item-'+i)
        const status=quick?'Rescheduled':toggle?nextStatus[x.status]:group.querySelector('[name=status]').value
        if(!statuses.includes(status)||status===x.status) return
        if(date>now && ['Completed','Partially completed'].includes(status)) return notify('Record progress on or after the planned date.')
        const update={...x,status}
        const changes={}
        if(status==='Rescheduled') {
          const to=correct?document.getElementById('td-date-'+i)?.value:quick?tomorrow:group.querySelector('[name=move]').value
          if(!Journal.validDate(to)||to<=date||to>'9999-12-24') return notify('Choose a later date.')
          const target=store[dayKey(to)]
          if(target?.items.length>=3) return notify('That day already has three intentions.')
          if(drafts['focus:fwDay:'+to]) return notify('Finish the draft for the new day first.')
          const moved=correct?{...x}:{...x,from:date,original:x.original||date,status:'Unfinished'}
          if(correct){
            if(x.status!=='Unfinished'||target?.items.some(item=>item.id===x.id))return notify('Check the intention and destination first.')
            // A correction bypasses today in the existing chain of moves.
            if(x.from){
              const prior=store[dayKey(x.from)]
              const source=prior?.items.find(item=>item.id===x.id&&item.to===date)
              if(!source||drafts['focus:fwDay:'+x.from])return notify('Check the original day before changing the date.')
              changes[dayKey(x.from)]=version(prior,prior.items.map(item=>item===source?{...item,to}:item),prior.answers)
            }
          }
          if(moved.tacticLink&&(!cycle||cycleWeek(cycle,to)!==number))delete moved.tacticLink
          changes[dayKey(to)]=version(target,[...(target?.items||[]),moved],target?.answers||['',''])
          update.to=to
        }
        if(drafts['focus:fwDay:'+date]) return notify('Save or discard your morning draft before changing results.')
        changes[key]=version(day,correct?intentions.filter((_,j)=>j!==i):intentions.map((v,j)=>i===j?update:v),day.answers)
        if(!await savePlanEdit(operation(changes))) return
        if(correct)notify('Planned for '+longdate(update.to))
      } else if(action==='fwLog') {
        const p=periodData(x.plan,date)
        if(!p||x.status!=='Completed'||date>now||p.logs.some(([,v])=>v.date===date||v.intentionId===x.id)) return
        // One stable occurrence per commitment and date, shared by all devices.
        const id='log-d'+date.replaceAll('-','')
        const prior=data.commitments[x.plan].log?.[id]||null
        if(!await savePlanEdit(Journal.commitment(x.plan,prior,{date,note:x.title,intentionId:x.id},id))) return
      }
    }
    render()
  }
  return {todayIntentions,compassHome,page,dashboard,today,review,act,remember,restore,savedPlan}
}
