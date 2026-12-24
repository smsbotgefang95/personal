'use strict'
window.LifeCompassDashboard = function lifeDashboard({
  healthCard,freedomCard,experiments,dreams,rhythmDashboard,bookshelf,legacy,relationships,lifeValues,lifeFocus,state,now,stories,goals,records,settings,reflections,esc,btn,link,I,cover,num,longdate,meta,reviewPeriod,
  adjacentReview,reviewKinds,reviewKey,drafts,balanceData,percentage,progress,livePlan,consistency,
  supportInfo,milestoneLines,goalIds,quarterRate,quarterPlanView,disclosureRow,
}) {
  const q = reviewPeriod('Quarterly',now)
  const inDays = (date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
  const days = Math.round((Date.parse(q.end)-Date.parse(now))/86400000)
  const short = (str,n=55)=>Array.from(str).length>n?Array.from(str).slice(0,n).join('')+'…':str
  const note = text=>`<p class="le-mini">${esc(text)}</p>`
  const box = body=>`<article class="lc-box">${body}</article>`
  const empty = text=>`<p class="lc-empty">${esc(text)}</p>`
  const action = (name,title,value='')=>btn(name,esc(title),'le-ghost',value)
  const disclosure = (title,body,count,extra='')=>`<details class="lc-group"><summary>${esc(title)}${count==null?'':` <b>${count}</b>`}${extra}</summary>${body||empty('No matching items.')}</details>`
  const entries = stories.filter(x=>!meta.has(x.id) && x.date<=now)
  const reviews = entries.filter(x=>x.raw.reviewPeriod).sort((a,b)=>
    (b.raw.quarterSnapshot?.savedAt||b.raw.createdAt||b.date).localeCompare(a.raw.quarterSnapshot?.savedAt||a.raw.createdAt||a.date))
  const savedFor = period=>reviews.find(x=>x.raw.reviewPeriod.kind===period.kind && x.raw.reviewPeriod.start===period.start)
  const source = reviews.find(x=>x.raw.quarterSnapshot?.version===1 && x.raw.quarterSnapshot.next===q.label)
  const plan = source?.raw.quarterSnapshot.plan
  const focusKey = 'focus:'+q.start
  const focus = settings[focusKey]
  const priorities = focus?.items ?? plan?.priorities ?? []
  state.currentFocus = {key:focusKey,before:focus??null,items:priorities}
  const latest = period=>btn('dashReview',esc('Plan from '+period.label),'le-ghost',period.kind+':'+period.start)
  const prev = reviewPeriod('Quarterly',adjacentReview(q,-1))
  const sections = {
    vision:['Quarterly priorities','sun'],
    goals:['Goal health','leaf'],
    commitments:['Commitment progress','check'],
    balance:['Life balance','compare'],
    attention:['Reminders','clock'],
    growth:['Reflections & growth','book'],
    calendar:['Reviews & quick actions','calendar'],
  }
  const title = key=>sections[key][0]
  const logs = new Map()
  const rowsFor = r=>{
    if (!logs.has(r)) logs.set(r,progress(r,now,false).logs)
    return logs.get(r)
  }
  const active = goalIds().filter(id=>goals[id].status==='Active').map(id=>({id,g:goals[id],health:supportInfo(id,rowsFor).health}))
  const milestones = goalIds().flatMap(id=>{
    const g = goals[id]
    return [...new Set(milestoneLines(g))].map(text=>({
      id,text,goal:g.title,date:g.milestoneDates?.find(v=>v.text===text)?.date,
      done:g.completedSteps?.find(v=>v.text===text)?.date,active:g.status==='Active',
    }))
  })
  const due = milestones.filter(m=>m.active && !m.done && m.date && m.date<=inDays(now,30))
    .sort((a,b)=>a.date.localeCompare(b.date))
  const plans = records.filter(([,r])=>livePlan(r.plan,now)).map(([id,r])=>{
    const p = r.plan
    const period = p.frequency==='Daily'?{start:now,end:now}:reviewPeriod(p.frequency,now)
    const count = rowsFor(r).filter(([,x])=>x.date>=period.start && x.date>=p.start && x.date<=now).length
    const past = consistency(r,null,now,rowsFor(r))
    const deadline = p.end && p.end<period.end?p.end:period.end
    return {id,p,count,past,deadline,met:count>=p.target,soon:deadline<=inDays(now,3) && count<p.target}
  }).sort((a,b)=>Number(b.soon)-Number(a.soon)||a.deadline.localeCompare(b.deadline))
  const calendar = reviewKinds.map(kind=>{
    const period = reviewPeriod(kind,now)
    const saved = savedFor(period)
    const draft = drafts[reviewKey(period)]
    const legacy = (kind==='Yearly' || kind==='Monthly') && !!reflections[period.start.slice(0,kind==='Yearly'?4:7)]
    const label = draft?'Continue draft':saved||legacy?'Saved':period.end===now?'Due today':'Due '+longdate(period.end)
    return {kind,period,saved,draft,label,legacy}
  })

  // Collect one reminder per source. Deferring only changes dashboard visibility.
  const reminders = new Map()
  function remind(group,key,name,reason,open,ref) {
    if (!reminders.has(key)) reminders.set(key,{group,key,name,reasons:[],open,ref,until:settings['defer:'+key]?.until})
    reminders.get(key).reasons.push(reason)
  }
  for (const {id,g,health} of active) {
    const add = reason=>remind('Goals & milestones','goal:'+id,g.title,reason,'seeGoal',id)
    if (['Needs attention','At risk','No supporting commitments'].includes(health)) add(health)
    if (g.deadline && g.deadline<=inDays(now,30)) add((g.deadline<now?'Goal overdue · ':'Goal due · ')+g.deadline)
    for (const m of due.filter(x=>x.id===id)) add(m.text+' · '+(m.date<now?'overdue ':'due ')+m.date)
  }
  for (const {id,p,past} of plans) {
    if (past.length>=2 && past.slice(0,2).every(x=>x.count<x.target))
      remind('Commitments','plan:'+id,p.title,'Below target in both of the last two completed periods','seePlan',id)
  }
  for (const x of entries) {
    const r = x.raw
    if (r.decision && r.reviewDate && r.reviewDate<now && (r.reviewStatus||'Open')==='Open')
      remind('Overdue decisions','entry:'+x.id,x.title,'Review overdue · '+r.reviewDate,'read',x.id)
    if (x.next.trim() && (r.actionStatus||'Open')==='Open')
      remind('Follow-ups','entry:'+x.id,x.title,x.next,'read',x.id)
  }
  const hasPlan = plan && (plan.priorities.length || plan.goals.length || plan.commitments.length ||
    plan.milestones.trim() || plan.change.trim() || plan.carry.length)
  if (!savedFor(prev) || (!hasPlan && !priorities.length))
    remind('Quarterly planning','quarter:'+prev.start,prev.label,
      !savedFor(prev)?'Review the last quarter and plan for '+q.label:'Set a plan for '+q.label,'dashReview','Quarterly:'+prev.start)
  const all = [...reminders.values()]
  const waiting = all.filter(r=>r.until>now)
  const visible = all.filter(r=>!(r.until>now))
  const fresh = list=>list.slice(0,5)
  const learned = entries.filter(x=>x.lesson.trim())
  const decided = entries.filter(x=>x.raw.decision)
  const completed = milestones.filter(m=>m.done && m.done<=now).sort((a,b)=>b.done.localeCompare(a.done))
  const bookmarked = entries.filter(x=>x.fav)
  const quarters = reviews.filter(x=>x.raw.reviewPeriod.kind==='Quarterly')
  const balance = balanceData(state.window||30)
  const ranked = [...balance.rows].sort((a,b)=>b.share-a.share || b.before-a.before)
  const bar = (value,target=null)=>`<span class="lc-track"><span style="width:${Math.min(100,value||0)}%"></span>${
    target==null?'':`<i style="left:${target}%"></i>`}</span>`
  const links = arr=>arr.map(x=>link('read',x.title,x.id)).join('')
  function overview() {
    cover('Dashboard',q.label+' · '+num(days,'day')+' left')
    const notice = active.filter(x=>['At risk','Needs attention','No supporting commitments'].includes(x.health)).length
    const counts = plans.filter(x=>x.met).length
    const next = calendar.find(x=>x.draft)||calendar.filter(x=>!x.saved && !x.legacy).sort((a,b)=>a.period.end.localeCompare(b.period.end))[0]
    const top = window.orderLifeAreas(ranked.filter(r=>r.share>0).slice(0,2),r=>r.name)
    // The full goal hierarchy stays a single tap away even on a customized dashboard.
    const direction=(window.homeLayout||[]).includes('-overview')?'':[
      goals.vision?.title && short(goals.vision.title,120),
      active.length && num(active.length,'active goal'),
    ].filter(Boolean).join(' · ')
    const goalsLink=btn('vision',`${I('visionTarget',22)}<span class="lc-copy"><strong>Vision &amp; goals</strong>
      ${direction?'<span>'+esc(direction)+'</span>':''}</span>${I('right',17)}`,'lc-direction')
    const reminders=visible.slice(0,2).map(r=>{
      if(r.open==='dashReview')return r.reasons[0]
      return (r.group==='Follow-ups'?'Follow up on ':r.group==='Overdue decisions'?'Review ':'')+r.name
    })
    if(visible.length>2)reminders.push('+'+(visible.length-2)+' more')
    const summary = {
      vision:priorities.length?priorities:['Set priorities'],
      goals:active.length?`${active.length} active · ${notice} ${notice===1?'needs':'need'} attention`:'Start with a goal',
      commitments:plans.length?`${counts} of ${plans.length} targets met · ${plans.filter(r=>r.soon).length} due soon`:'Create a commitment',
      balance:top.length?top.slice(0,2).map(r=>r.name+' '+Number(r.share.toFixed(1))+'%').join(' · '):'No tagged memories in 30 days',
      attention:reminders.length?reminders:[waiting.length?waiting.length+' deferred':'No open reminders'],
      growth:num(learned.length,'lesson')+' · '+num(bookmarked.length,'bookmark'),
      calendar:next?`${next.kind} · ${next.label}`:'All current reviews saved',
    }
    const extras = {
      goals:active.length?num(active.filter(x=>x.health==='On track').length,'goal')+' on track · '+due.length+' milestones due':'',
      commitments:plans[0]?short(plans[0].p.title,35)+' · '+plans[0].count+' / '+plans[0].p.target:'',
      balance:'Recorded activity · past 30 days',
      growth:learned[0]?short(learned[0].lesson,70):num(decided.length,'decision'),
    }
    const tile = key=>btn('dashOpen',`<span class="lc-token">${I(sections[key][1],20)}</span>
      <span class="lc-copy"><strong>${esc(title(key))}</strong>
        ${[].concat(summary[key]).map(line=>'<span>'+esc(line)+'</span>').join('')}
        ${extras[key]?'<small>'+esc(extras[key])+'</small>':''}
        ${key==='balance' && top.length?bar(top[0].share,top[0].target):''}
        ${key==='commitments' && plans.length?bar(plans[0].count*100/plans[0].p.target):''}</span>${I('right',17)}`,'lc-tile lc-'+key,key)
    return goalsLink+lifeFocus().compassHome({
      daily:()=>lifeFocus().dashboard(), mind:()=>legacy?.().mindCard?.(), joy:()=>legacy?.().joyCard?.(),
      future:()=>legacy?.().presentCard?.(), freedom:freedomCard, health:healthCard, rhythm:rhythmDashboard,
      values:()=>lifeValues().dashboard(), people:()=>relationships?.().dashboard(),
      story:()=>legacy?.().dashboard(), books:()=>bookshelf?.().dashboard(),
      dreams:()=>dreams?.().dashboard(), experiments:()=>experiments?.().dashboard(),
      overview:()=>`<div class="lc-board">${tile('vision')}${tile('attention')}
        ${disclosureRow('progress','Progress','<div class="lc-progress">'+
          ['goals','commitments','balance','growth','calendar'].map(tile).join('')+'</div>')}</div>`
    })
  }
  function vision() {
    const story = goals.vision
    const prior = focus?.history||[]
    const earlier = Object.entries(settings).filter(([key])=>key.startsWith('focus:') && key<focusKey)
      .sort(([a],[b])=>b.localeCompare(a))
    if (state.editFocus) {
      return `<form id="lc-focus" class="le-form"><h3>${esc(q.label)} priorities</h3>
        ${[0,1,2].map(i=>`<label class="le-field">Priority ${i+1}<textarea name="priority" rows="2">${esc(state.editFocus.items[i]||'')}</textarea></label>`).join('')}
        ${note('Changes apply to this quarter on the dashboard. Your saved quarterly review stays unchanged.')}
        <div class="le-row">${btn('focusSave','Save priorities','le-go')}${action('focusCancel','Cancel')}</div></form>`
    }
    return box(`<h3>My life vision</h3>${story?`<p class="lc-prose">${esc(story.title)}</p>`:empty('What do you want your life to look like?')}
      ${link('vision','Life Vision & Goals')}`)+
      box(`<h3>${esc(q.label)} · ${num(days,'day')} left</h3>
        ${priorities.length?`<ol>${priorities.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`:empty('Choose up to three priorities for this quarter.')}
        ${action('focusEdit','Edit priorities')}
        ${prior.length?disclosure('Previous priorities',prior.map(v=>`<p>${esc(v.date)} · ${esc(v.items.join(' · ')||'None')}</p>`).join('')):''}`)+
      box(`<h3>Original quarterly plan</h3>${source?quarterPlanView(plan)+link('read','Open '+prev.label+' review',source.id):empty('No plan saved for '+q.label)+latest(prev)}`)+
      (earlier.length?disclosure('Earlier quarters',earlier.map(([key,v])=>
        box('<h3>'+reviewPeriod('Quarterly',key.slice(6)).label+'</h3>'+
        [v,...v.history].map(item=>`<p>${esc(item.date)} · ${esc(item.items.join(' · ')||'None')}</p>`).join(''))).join('')):'')
  }
  function health() {
    const group = (name,list)=>disclosure(name,list.map(x=>link('seeGoal',x.g.title+' · '+x.health,x.id)).join(''),list.length)
    const milestoneGroup = (name,list)=>disclosure(name,list.map(m=>link('seeGoal',m.date+' · '+m.text+' · '+m.goal,m.id)).join(''),list.length)
    return box(group('Active goals',active)+['On track','Needs attention','At risk','Building history','No supporting commitments']
      .map(name=>group(name,active.filter(x=>x.health===name))).join('')+note('Consistency reflects finished tracking periods. Goal completion stays manual.'))+
      box(`<h3>Milestones</h3>${milestoneGroup('Overdue',due.filter(m=>m.date<now))}${milestoneGroup('Next 30 days',due.filter(m=>m.date>=now))}
        ${note('Add optional dates in Edit goal. Completed milestones are excluded.')}`)+
      `<div class="le-row">${action('goalEdit','Add goal')}${action('vision','Life Vision & Goals')}</div>`
  }
  function commitments() {
    return note('Due soon means within three days. Only finished periods affect consistency.')+
      (plans.map(({id,p,count,deadline,past,soon,met})=>box(`<h3>${esc(p.title)}</h3>
        <p>${esc(p.frequency)} · ${count} / ${p.target} · ${met?'Met':soon?'Due soon':'In progress'} · ${deadline}</p>
        ${bar(100*count/p.target)}${note('Last four full periods · '+quarterRate(past))}
        <div class="le-row">${btn('planLog','Log completion','le-go',id)}${action('seePlan','History & adjustments',id)}</div>`)).join('')||
        empty('No active commitments today.'))+`<div class="le-row">${action('planNew','New commitment')}${action('commitments','All commitments')}</div>`
  }
  function balanceView() {
    const ranges = [[30,'30 days'],[90,'90 days'],['Quarterly','Quarter'],['Yearly','Year']]
    return `<div class="le-filters">${ranges.map(([key,name])=>btn('dashRange',name,'',key,`aria-pressed="${key===balance.days}"`)).join('')}</div>
      ${note(balance.range+' · Compared with '+balance.previous)}
      ${note('Each tagged memory is split evenly across its areas. These shares measure recorded activity, not time or satisfaction. The orange marker shows your desired share.')}
      ${box(window.orderLifeAreas(ranked,r=>r.name).map(r=>disclosure(r.name+' · '+(r.share==null?'—':+r.share.toFixed(1)+'%'),
        `<h4>Current period</h4>${r.now.map(x=>link('read',x.title,x.id)).join('')||empty('No memories.')}
         <h4>Previous period</h4>${r.prior.map(x=>link('read',x.title,x.id)).join('')||empty('No memories.')}`,null,
        `${bar(r.share,r.target)}<small>Desired ${percentage(r.target)} · Previous ${percentage(r.before)}</small>`)).join(''))}
      ${link('priorities','Edit desired balance')}`
  }
  function attention() {
    const row = r=>`<article><h4>${esc(r.name)}</h4>${r.reasons.map(note).join('')}
      <div class="le-row">${action(r.open,'Open',r.ref)}${r.until>now?note('Until '+r.until)+action('dashRestore','Show now',r.key):
        action('dashDefer','Defer 7 days',r.key)}</div></article>`
    return note('One reminder per record. Deferring hides it here for seven days and leaves the original unchanged.')+
      [...new Set(visible.map(r=>r.group))].map(name=>box(`<h3>${esc(name)}</h3>`+visible.filter(r=>r.group===name).map(row).join(''))).join('')+
      (!visible.length?empty('No open reminders.'):'')+disclosure('Deferred here',waiting.map(row).join(''),waiting.length)+
      `<div class="le-row">${action('follow','Follow-up Center')}${action('decisions','Decision Journal')}</div>`
  }
  function growth() {
    return link('growth','Personal Growth')+box(disclosure('Recent lessons',fresh(learned).map(x=>link('read',x.lesson,x.id)).join('')+link('lessons','All lessons'))+
      disclosure('Recent decisions',links(fresh(decided))+link('decisions','Decision Journal'))+
      disclosure('Completed milestones',fresh(completed).map(m=>link('seeGoal',m.done+' · '+m.text+' · '+m.goal,m.id)).join(''))+
      disclosure('Bookmarked memories',links(fresh(bookmarked))+link('marks','All bookmarks'))+
      disclosure('Quarterly reflections',links(fresh(quarters))+link('dashReview','Quarterly review history','Quarterly:'+q.start)))
      +link('people','People')
  }
  function reviewCalendar() {
    return box(calendar.map(({kind,label,period,saved,draft,legacy})=>`<article><h3>${kind}</h3>
      <p>${esc(period.label)} · ${esc(label)}</p><div class="le-row">
      ${action('dashReview',draft?'Continue reflection':saved||legacy?'Review period':'Start reflection',kind+':'+period.start)}
      ${saved?action('read','Read saved review',saved.id):''}</div></article>`).join(''))+
      box(`<h3>Quick actions</h3><div class="le-row">${action('write',drafts.new?'Continue journal':'Write journal')}
      ${action('new','Record event')}${action('dashOpen','Log completion','commitments')}${action('goalEdit','Add goal')}
      ${action('decide','Record decision')}${action('dashReview','Start reflection','Weekly:'+now)}</div>`)
  }
  if (state.view==='dashboard') return overview()
  cover(title(state.ref),q.label+' · '+longdate(now))
  const views = {vision,goals:health,commitments,balance:balanceView,attention,growth,calendar:reviewCalendar}
  return `<div class="le-length lc-page">${views[state.ref]()}</div>`
}
