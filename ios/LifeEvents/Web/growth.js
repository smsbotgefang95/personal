'use strict'
window.PersonalGrowth = (()=>{
  const stages = ['Recognized','Practicing','Applied','Integrated']
  const prompts = [
    'How have my priorities changed?',
    'What used to worry me that no longer matters?',
    'What have I become better at?',
    'What am I still struggling with?',
    'What would I tell my younger self?',
    'What do I hope my future self will thank me for?',
  ]
  const completion = [
    ['helped','What helped me succeed?'],['overcame','What challenges did I overcome?'],
    ['different','What would I do differently?'],['nextGoal','What comes next?'],
  ]
  const sections = {
    balance:['Life balance trends','Compare activity with targets','compare'],
    goals:['Goal achievement history','Revisit milestones and changes','leaf'],
    plans:['Commitment consistency','See how adjustments worked','check'],
    timeline:['Personal growth timeline','Revisit meaningful moments','clock'],
    lessons:['Lessons & decision patterns','Review lessons and outcomes','book'],
    compare:['Then & now','Compare periods and reflect','sun'],
  }
  const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)
  const dated=(date,r)=>date>=r.start && date<=r.end
  const versions=g=>[...(g.history||[])].reverse().concat(g)
  const currentStage=x=>x.raw.lessonApplication?.status || stages[0]
  const unique=arr=>[...new Set(arr)]
  const statusName=s=>s==='Abandoned'?'Retired':s
  const ratio=rows=>rows.length?100*rows.filter(r=>r.actual>=r.target).length/rows.length:null
  const pct=n=>n==null?'—':Number(n.toFixed(1))+'%'
  const report=rows=>rows.length?`${pct(ratio(rows))} · ${rows.filter(r=>r.actual>=r.target).length} of ${rows.length} met`:'No full periods'
  function periods(range,unit,reviewPeriod) {
    const list=[]
    for(let d=range.start;d<=range.end;) {
      const p=reviewPeriod(unit,d)
      list.push({start:d,end:p.end>range.end?range.end:p.end,label:p.label,partial:d!==p.start||p.end>range.end})
      if(p.end>=range.end) break
      d=shift(p.end,1)
    }
    return list
  }
  // Only count full periods under one set of terms. Walk versions independently
  // so a change of cadence cannot hide shorter periods under the old cadence.
  function finished(record,now,reviewPeriod,logs) {
    const counts=new Map()
    for(const [,x] of logs) counts.set(x.date,(counts.get(x.date)||0)+1)
    const vs=[...(record.plan.history||[]),record.plan]
    const rows=[]
    for(const [i,v] of vs.entries()) {
      if(v.status!=='Active') continue
      const start=[v.start,vs[i-1]?.until||''].sort().at(-1)
      const end=[v.end||now,shift(now,-1),v.until?shift(v.until,-1):now].sort()[0]
      for(let d=start;d<=end;) {
        const span=v.frequency==='Daily'?{start:d,end:d}:reviewPeriod(v.frequency,d)
        if(span.end>end) break
        if(span.start===d) {
          let actual=0
          for(let date=d;date<=span.end;date=shift(date,1)) actual+=counts.get(date)||0
          rows.push({start:d,end:span.end,actual,target:v.target,version:i})
        }
        d=shift(span.end,1)
      }
    }
    return rows
  }

  function render({state,data,now,stories,areas,defaultAreas,meta,plans,goals,goalIds,goalAt,alignmentAt,progress,
    reviewPeriod,esc,btn,link,I,cover,compact}) {
    const action=(name,text,value='')=>btn(name,esc(text),'le-ghost',value)
    const note=text=>`<p class="le-mini">${esc(text)}</p>`
    const card=(title,body)=>`<article class="lc-box"><h3>${esc(title)}</h3>${body}</article>`
    const empty=text=>`<p class="lc-empty">${esc(text)}</p>`
    const fold=(title,body,open=false)=>`<details class="pg-fold"${open?' open':''}><summary>${esc(title)}</summary>${body}</details>`
    const wrap=body=>`<div class="le-length lc-page pg">${body}</div>`
    const menu=(key,choices,selected)=>`<div class="le-filters">${choices.map(([value,label])=>
      btn('growthPick',esc(label),'',key+':'+value,`aria-pressed="${selected===value}"`)).join('')}</div>`
    const select=(key,label,options,value)=>`<label class="le-field">${esc(label)}<select data-growth="${key}">${options.map(([k,s])=>
      `<option value="${esc(k)}"${k===value?' selected':''}>${esc(s)}</option>`).join('')}</select></label>`
    if(state.view==='growth') {
      cover('Personal Growth','Look back over the years')
      return `<div class="pg-menu">${Object.entries(sections).map(([key,[name,desc,icon]])=>btn('growthOpen',
        `<span class="lc-token">${I(icon,20)}</span><span class="lc-copy"><strong>${esc(name)}</strong><span>${esc(desc)}</span></span>${I('right',17)}`,
        'lc-tile',key)).join('')}</div>`
    }
    const byId=new Map(stories.map(x=>[x.id,x]))
    const visible=stories.filter(x=>meta.has(x.id)?x.period.slice(0,4)<=now.slice(0,4):x.date<=now)
    const exact=visible.filter(x=>!meta.has(x.id))
    const lessons=visible.filter(x=>x.lesson.trim())
    const decisions=visible.filter(x=>x.raw.decision)
    const sourceList=rows=>rows.length?rows.map(x=>compact(x)).join(''):empty('No visible memories in this period.')
    const refs=rows=>rows.map(x=>link('read',x.title,x.id)).join('')
    const dateOf=x=>meta.has(x.id)?x.period.slice(0,4):x.date
    const logs=new Map()
    function historyFor(r) {
      if(!logs.has(r)) logs.set(r,finished(r,now,reviewPeriod,progress(r,now,false).logs))
      return logs.get(r)
    }
    const year=Number(now.slice(0,4)),lastYear=String(year-1)
    const rangeInputs=(key,r)=>`<div class="le-pair"><label class="le-field">From<input type="date" max="${now}" name="${key}Start" value="${esc(r.start)}"></label>
      <label class="le-field">Through<input type="date" max="${now}" name="${key}End" value="${esc(r.end)}"></label></div>`
    const apply=()=>`<p class="le-error" role="alert"></p>${btn('growthApply','Apply dates','le-go')}`
    function windowControls(r,units) {
      return `<form id="pg-range" class="le-form">${menu('unit',units.map(s=>[s,s]),state.unit)}
        ${rangeInputs('range',r)}<div class="le-row">${apply()}${action('growthReset','Reset dates')}</div></form>`
    }
    const range=state.range||{start:state.unit==='Yearly'?`${year-4}-01-01`:
      state.unit==='Quarterly'?`${year-1}-01-01`:reviewPeriod('Monthly',shift(now,-330)).start,end:now}
    const focus=Object.entries(data.dashboardSettings||{}).filter(([k])=>k.startsWith('focus:'))
      .flatMap(([k,v])=>[v,...v.history].map(h=>({...h,quarter:k.slice(6)})))
    const snapshots=visible.filter(x=>x.raw.quarterSnapshot?.version===1 && x.raw.quarterSnapshot.plan)
    const targets=[...(data.balanceHistory||[])].reverse().sort((a,b)=>b.date.localeCompare(a.date))
    function focusAt(end) {
      const q=reviewPeriod('Quarterly',end)
      const edit=focus.find(x=>x.quarter===q.start && x.date<=end)
      if(edit) return edit.items.join(' · ')||'Cleared'
      const saved=snapshots.filter(x=>x.raw.quarterSnapshot.next===q.label && x.date<=end && x.raw.quarterSnapshot.recorded<=end)
        .sort((a,b)=>(b.raw.quarterSnapshot.savedAt||b.date).localeCompare(a.raw.quarterSnapshot.savedAt||a.date))[0]
      return saved?.raw.quarterSnapshot.plan.priorities.join(' · ')||'Not recorded'
    }
    function historicalTarget(name,end) {
      if(end===now) return data.balanceTargets?.[name]??null
      const last=targets.find(x=>x.date<=end)
      if(last) return last.targets[name]??null
      const snapshot=snapshots.map(x=>x.raw.quarterSnapshot).filter(q=>q.recorded<=end)
        .sort((a,b)=>b.recorded.localeCompare(a.recorded))[0]
      return snapshot?.balance?.find(x=>x.name===name)?.target??null
    }
    function chartRow(label,rate,description,body,target=null) {
      return `<details class="pg-bar"><summary><span class="le-split"><strong>${esc(label)}</strong><b>${pct(rate)}</b></span>
        <span class="lc-track"><span style="width:${rate??0}%"></span>${target==null?'':`<i style="left:${target}%"></i>`}</span>
        <small>${esc(description)}</small></summary>${body}</details>`
    }
    function priorityHistory() {
      const changes=focus.map(x=>({date:x.date,title:reviewPeriod('Quarterly',x.quarter).label+' · '+(x.items.join(' · ')||'Cleared'),act:'dashOpen',id:'vision'}))
      for(const x of snapshots) {
        const q=x.raw.quarterSnapshot
        changes.push({date:x.date,title:q.next+' · '+(q.plan.priorities.join(' · ')||'No priorities selected'),act:'read',id:x.id})
      }
      for(const t of targets) changes.push({date:t.date,title:'Desired balance · '+(Object.entries(t.targets).map(([k,v])=>k+' '+v+'%').join(', ')||'Cleared'),act:'balance',id:''})
      return changes.sort((a,b)=>b.date.localeCompare(a.date))
    }
    function balance() {
      const names=unique([...defaultAreas,...areas,...Object.keys(data.balanceTargets||{}),...targets.flatMap(t=>Object.keys(t.targets))])
      const list=exact.filter(x=>x.tags.length && dated(x.date,range))
      const share=(xs,name)=>xs.length?100*xs.reduce((n,x)=>n+(x.tags.some(i=>areas[i]===name)?1/x.tags.length:0),0)/xs.length:null
      const sorted=window.orderLifeAreas(names)
      const area=state.area||names.sort((a,b)=>share(list,b)-share(list,a))[0]
      state.area=area
      const rows=periods(range,state.unit,reviewPeriod).map(p=>{
        const all=list.filter(x=>dated(x.date,p))
        const matches=all.filter(x=>x.tags.some(i=>areas[i]===area))
        const desired=historicalTarget(area,p.end)
        return chartRow(p.label+(p.partial?' · partial':''),share(all,area),
          `${matches.length} of ${all.length} tagged entries · Desired ${pct(desired)}`,sourceList(matches),desired)
      })
      const history=priorityHistory().filter(x=>dated(x.date,range))
      return windowControls(range,['Monthly','Quarterly','Yearly'])+
        select('area','Life area',sorted.map(n=>[n,n]),area)+
        note('Each tagged memory counts once, shared across its areas. Shares measure recorded activity, not time or satisfaction. Year-only entries are excluded. Tap a bar for sources.')+
        card(area+' · desired today '+pct(data.balanceTargets?.[area]),note('Orange marks the last known target by period end. A dash means data is missing.')+rows.join(''))+
        fold('All life areas · selected dates',sorted.map(name=>chartRow(name,share(list,name),'Current target '+pct(data.balanceTargets?.[name]),
          sourceList(list.filter(x=>x.tags.some(i=>areas[i]===name))),data.balanceTargets?.[name])).join(''))+
        fold('Priority changes · '+history.length,history.map(x=>link(x.act,x.date+' · '+x.title,x.id)).join('')||empty('No dated changes in this range.'))+
        link('balance','Review desired balance')
    }

    function transitions(g) {
      return versions(g).filter((v,i,all)=>!i||all[i-1].status!==v.status)
    }
    function milestones(g) {
      const seen=new Set()
      return versions(g).flatMap(v=>v.completedSteps||[]).filter(m=>{
        const key=JSON.stringify([m.date,m.text])
        if(seen.has(key)) return false
        seen.add(key)
        return true
      })
    }
    function goalHistory() {
      const filter=state.filter||'All'
      const ids=goalIds.filter(id=>filter==='All'||goals[id].status===filter)
        .sort((a,b)=>goals[b].changed.localeCompare(goals[a].changed))
      const renderGoal=id=>{
        const g=goals[id], all=versions(g), start=all[0].changed
        const end=g.status==='Completed'||g.status==='Abandoned'?transitions(g).at(-1).changed:now
        const days=Math.round((Date.parse(end)-Date.parse(start))/86400000)
        const changes=all.map((v,i)=>{
          const prev=all[i-1]
          const desc=[!i?'Created':'',!i||prev.status!==v.status?statusName(v.status):'',
            !i||prev.title!==v.title?v.title:'',!i||prev.area!==v.area?v.area:'',
            !i||prev.horizon!==v.horizon||prev.deadline!==v.deadline?[v.horizon,v.deadline].filter(Boolean).join(' '):'',
            i && prev.why!==v.why?'Purpose changed':'',i && (prev.strategy||'')!==(v.strategy||'')?'Strategy revised':'',i && prev.steps!==v.steps?'Milestones revised':''].filter(Boolean)
          return `<p>${esc(v.changed)} · ${esc(desc.join(' · ')||'Updated')}</p>`
        }).join('')
        const steps=milestones(g)
        const related=plans.filter(([,r])=>r.plan.alignment?.some(a=>a.ids.includes(id)))
        const support=related.map(([key,r])=>{
          const p=r.plan
          const rows=historyFor(r).filter(x=>alignmentAt(p,x.start).ids.includes(id) &&
            goalAt(g,x.start)?.status==='Active' &&
            !p.alignment.some(a=>a.date>x.start&&a.date<=x.end&&!a.ids.includes(id)) &&
            !all.some(v=>v.changed>x.start&&v.changed<=x.end&&v.status!=='Active'))
          return link('seePlan',p.title+' · '+report(rows),key)
        }).join('')
        const relatedLessons=lessons.filter(x=>all.some(v=>v.linkedIds?.includes(x.id))||
          x.raw.lessonApplication?.evidence?.includes('goal:'+id)||related.some(([,r])=>r.plan.linkedIds.includes(x.id)))
        const answers=completion.filter(([key])=>g[key]?.trim()).map(([key,label])=>`<h4>${esc(label)}</h4><p class="pg-text">${esc(g[key])}</p>`).join('')
        return card(g.title,note(`${statusName(g.status)} · ${start} – ${end} · ${days} elapsed days`)+
          fold('Direction & dates',changes)+
          fold('Milestones reached · '+steps.length,steps.map(m=>`<p>${esc(m.date)} · ${esc(m.text)}</p>`).join('')||empty('No completions recorded.'))+
          fold('Supporting commitments · '+related.length,support||empty('No dated links.'))+
          fold('Linked lessons · '+relatedLessons.length,relatedLessons.map(x=>link('growthLesson',x.lesson,x.id)).join('')||empty('No lessons linked.'))+
          (answers?fold('Completion reflection',answers):'')+
          `<div class="le-row">${action('seeGoal','Open goal',id)}${action('goalEdit',g.status==='Completed'?'Reflect on completion':'Edit goal',id)}</div>`)
      }
      return select('filter','Current status',['All','Active','Completed','Paused','Abandoned'].map(s=>[s,statusName(s)]),filter)+
        note('Elapsed time includes pauses. Consistency uses full tracking periods while both the goal and the link were active.')+
        (ids.map(renderGoal).join('')||empty('No matching goals recorded.'))+
        `<div class="le-row">${action('goalEdit','Add goal')}${action('vision','All planning periods','periods')}</div>`
    }
    function commitments() {
      if(!plans.length) return empty('No commitments yet. As tracking periods finish, your trends will appear here.')+link('commitments','Personal Commitments')
      const [key,r]=plans.find(([id])=>id===state.plan)||plans[0]
      const p=r.plan,rows=historyFor(r)
      const vs=[...(p.history||[]),p]
      const periodsList=periods(range,state.unit,reviewPeriod)
      const detail=list=>list.length?list.map(x=>`<p>${esc(x.start)} – ${esc(x.end)} · ${x.actual} / ${x.target}</p>`).join(''):empty('No eligible periods ended here.')
      let previous=null
      const chart=periodsList.map(span=>{
        const items=rows.filter(x=>dated(x.end,span))
        const rate=ratio(items)
        const change=rate!==null && previous!==null?Math.round((rate-previous)*10)/10:null
        const trend=change==null?'':change===0?' · Steady':` · ${change>0?'Up':'Down'} ${Math.abs(change)} pts`
        previous=rate
        return chartRow(span.label+(span.partial?' · partial':''),rate,report(items)+trend,detail(items))
      }).join('')
      const adjustments=vs.slice(1).map((v,i)=>{
        const prev=vs[i]
        const before=rows.filter(x=>x.version===i)
        const after=rows.filter(x=>x.version===i+1)
        const terms=t=>`${t.target} ${t.frequency} · ${statusName(t.status)} · ${t.start} – ${t.end||'ongoing'}`
        return fold(prev.until+' · '+prev.target+' '+prev.frequency+' → '+v.target+' '+v.frequency,
          note(terms(prev))+'<p>Before · '+report(before)+'</p>'+note(terms(v))+'<p>After · '+report(after)+'</p>')
      })
      return select('plan','Commitment',plans.map(([id,r])=>[id,r.plan.title]),key)+
        card('Rolling consistency',note('Through yesterday. Only whole periods ending in the window count.')+
          [30,90,365].map(n=>{
            const items=rows.filter(x=>x.end>=shift(now,-n))
            return fold(n+' days · '+report(items),detail(items))
          }).join(''))+
        windowControls(range,['Monthly','Quarterly'])+
        card('Targets met',note('Tap a bar for actuals and historical targets. Changes are in percentage points from the preceding period. Pauses, open periods and mid-period changes are excluded.')+chart)+
        card('Before & after adjustments',note('Each comparison covers the two adjacent versions of the commitment.')+
          (adjustments.join('')||empty('No adjustments recorded.')))+link('seePlan','Open commitment history',key)
    }
    function timeline() {
      const rows=[]
      const add=(date,type,title,act,id)=>{if(date && date<=now) rows.push({date,type,title,act,id})}
      for(const id of goalIds) {
        const g=goals[id]
        for(const [i,v] of transitions(g).entries()) add(v.changed,'Goals',(!i&&v.status==='Active'?'Created':statusName(v.status))+' · '+v.title,'seeGoal',id)
        for(const m of milestones(g)) add(m.date,'Milestones',m.text+' · '+g.title,'seeGoal',id)
      }
      for(const v of goals.vision?versions(goals.vision):[]) add(v.changed,'Vision',v.title,'vision','')
      for(const [id,r] of plans) {
        const vs=[...(r.plan.history||[]),r.plan]
        for(const [i,v] of vs.entries()) add(i?vs[i-1].until:v.start,'Commitments',
          `${v.title||r.plan.title} · ${statusName(v.status)} · ${v.target} ${v.frequency}`,'seePlan',id)
      }
      for(const p of priorityHistory()) if(p.act!=='read') add(p.date,'Priorities',p.title,p.act,p.id)
      for(const x of visible) {
        const kinds=[]
        if(x.raw.growthMilestone) kinds.push('Milestones')
        if(x.lesson.trim()) kinds.push('Lessons')
        if(x.raw.decision) kinds.push('Decisions')
        if(x.raw.reviewPeriod?.kind==='Quarterly') {
          kinds.push('Quarterly reviews')
          if(x.raw.quarterSnapshot?.plan?.priorities?.length) kinds.push('Priorities')
        }
        if(kinds.length) add(dateOf(x),kinds.join(' · '),x.title,'read',x.id)
        if(x.lesson.trim() && x.raw.lessonApplication)
          for(const item of versions(x.raw.lessonApplication)) add(item.date,'Lessons',item.status+' · '+x.lesson,'growthLesson',x.id)
      }
      for(const r of Object.values(data.valuesLibrary||{})) {
        if(r.kind==='annotation'&&!visible.some(x=>'entry:'+x.id===r.id)) continue
        for(const v of versions(r)) add(v.date,'Values & principles',(v.moment||v.status||'Reflection')+' · '+v.title,'pvDetail',r.id)
      }
      const sorted=rows.sort((a,b)=>b.date.localeCompare(a.date))
      const years=unique(sorted.map(x=>x.date.slice(0,4)))
      const types=unique(sorted.flatMap(x=>x.type.split(' · ')))
      const filtered=sorted.filter(x=>(!state.yearKey||x.date.startsWith(state.yearKey))&&(!state.category||x.type.split(' · ').includes(state.category)))
      let last=''
      const output=filtered.slice(0,state.limit||50).map(row=>{
        const y=row.date.slice(0,4)
        const heading=last===y?'':`<h3>${esc(y)}</h3>`
        last=y
        return heading+`<article class="pg-event">${note(row.date+' · '+row.type)}${link(row.act,row.title,row.id)}</article>`
      }).join('')
      return `<div class="le-pair">${select('yearKey','Year',[['','All years'],...years.map(y=>[y,y])],state.yearKey||'')}${select('category','Show',[['','All types'],...types.map(t=>[t,t])],state.category||'')}</div>`+
        note('Tap any moment to open its source. Mark an existing memory as a personal growth milestone from its detail page.')+
        (output||empty('No moments match these filters.'))+(filtered.length>(state.limit||50)?action('growthMore','Show more'):'')+
        link('timeline','Find a memory')
    }

    function patterns() {
      const normalize=text=>text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ').replace(/[.!。]+$/,'')
      const groups=new Map()
      for(const x of lessons) {
        const key=normalize(x.raw.lessonApplication?.theme||x.lesson)
        if(!groups.has(key)) groups.set(key,[])
        groups.get(key).push(x)
      }
      const repeated=[...groups.values()].filter(xs=>xs.length>1).sort((a,b)=>b.length-a.length)
      const applied=lessons.filter(x=>['Applied','Integrated'].includes(currentStage(x)))
      const links=xs=>xs.map(x=>link('growthLesson',dateOf(x)+' · '+x.lesson,x.id)).join('')||empty('No matching lessons.')
      const byAnswer=(field,choices)=>choices.map(choice=>{
        const xs=decisions.filter(x=>(x.raw[field]||'Unanswered')===choice)
        return fold(choice+' · '+xs.length,refs(xs)||empty('No matching decisions.'))
      }).join('')
      const filtered=lessons.filter(x=>!state.stage||currentStage(x)===state.stage)
      return card('Recurring lessons & mistakes',note('Matches use the same wording or a shared theme you assign. Add a theme to group differently worded lessons.')+
        (repeated.map(xs=>fold((xs[0].raw.lessonApplication?.theme||xs[0].lesson)+' · '+xs.length,links(xs))).join('')||empty('No repeats recorded.')))+
        card('Lessons in practice',note(`${applied.length} of ${lessons.length} marked Applied or Integrated. New lessons begin as Recognized.`)+
          select('stage','Application status',[['','All lessons'],...stages.map(s=>[s,s])],state.stage||'')+links(filtered.slice(0,state.limit||40))+
          (filtered.length>(state.limit||40)?action('growthMore','Show more'):'')+link('lessons','Lessons Library'))+
        card('Did outcomes meet expectations?',note('Your assessment in Edit decision determines the result. Unanswered decisions are separate.')+
          byAnswer('outcomeMatch',['Met','Partly met','Not met','Unanswered']))+
        card('Would I do it again?',byAnswer('again',['Yes','With changes','No','Unanswered'])+link('decisions','Decision Journal'))
    }
    function application() {
      const x=byId.get(state.ref)
      if(!x?.lesson.trim()) return empty('This lesson is no longer available.')
      const a=state.application
      const choices=[
        ...visible.filter(y=>y.id!==x.id && dateOf(y)>=dateOf(x)).map(y=>['entry:'+y.id,(y.raw.decision?'Decision':'Memory')+' · '+dateOf(y)+' · '+y.title,'read',y.id]),
        ...goalIds.map(id=>['goal:'+id,'Goal · '+goals[id].title,'seeGoal',id]),
        ...plans.map(([id,r])=>['plan:'+id,'Commitment · '+r.plan.title,'seePlan',id]),
      ]
      const list=choices.map(([key,title])=>`<label><input type="checkbox" value="${esc(key)}" name="evidence"${a.evidence.includes(key)?' checked':''}><span>${esc(title)}</span></label>`).join('')
      const saved=x.raw.lessonApplication
      const history=saved?versions(saved).reverse().map(v=>`<article><h4>${esc(v.date)} · ${esc(v.status)}</h4>
        ${v.theme?note(v.theme):''}${v.note?`<p class="pg-text">${esc(v.note)}</p>`:''}
        ${choices.filter(([key])=>v.evidence.includes(key)).map(([,name,act,id])=>link(act,name,id)).join('')}</article>`).join(''):''
      return card(x.title,`<p class="pg-text">${esc(x.lesson)}</p>`+link('read','Open original entry',x.id)+link('pvLesson','Create principle',x.id))+
        `<form id="pg-lesson" class="le-form">
        <label class="le-field">Application status<select name="status">${stages.map(s=>`<option${s===a.status?' selected':''}>${s}</option>`).join('')}</select></label>
        ${note('Recognized · noticed it. Practicing · trying it. Applied · put it into practice. Integrated · now a habit.')}
        <label class="le-field">Theme or recurring mistake<input name="theme" value="${esc(a.theme)}" placeholder="Optional shared label"></label>
        <label class="le-field">How have I applied it?<textarea name="note" rows="3">${esc(a.note)}</textarea></label>
        <fieldset class="pg-evidence"><legend>Link evidence</legend>
          ${note('Choose later memories and decisions, goals or commitments. Links do not change the source records.')}
          <input type="search" id="pg-find" aria-label="Find evidence" placeholder="Find evidence">
          <div>${list||empty('No matching sources yet.')}</div></fieldset>
        <div class="le-row">${btn('growthSave','Save application','le-go')}${action('back','Cancel')}</div></form>`+
        (history?card('Application history',history):'')
    }
    function compare() {
      const ranges=state.compare||[{start:lastYear+'-01-01',end:lastYear+'-12-31'},{start:year+'-01-01',end:now}]
      const sources=[]
      const summaries=ranges.map((r,index)=>{
        const items=exact.filter(x=>dated(x.date,r))
        const known=goalIds.filter(id=>goalAt(goals[id],r.end))
        const active=known.filter(id=>goalAt(goals[id],r.end).status==='Active')
        const achieved=known.filter(id=>transitions(goals[id]).some(v=>v.status==='Completed'&&dated(v.changed,r)))
        const rows=plans.flatMap(([,p])=>historyFor(p).filter(x=>dated(x.end,r)))
        const vision=goals.vision && goalAt(goals.vision,r.end)
        const names=ids=>ids.map(id=>link('seeGoal',goalAt(goals[id],r.end).title,id)).join('')
        const learned=items.filter(x=>x.lesson.trim())
        const decisions=items.filter(x=>x.raw.decision)
        const group=(title,body)=>body?'<h4>'+esc(title)+'</h4>'+body:''
        sources.push(fold((index?'Now':'Then')+' · goals, lessons & decisions',
          group('Active goals',names(active))+group('Goals completed',names(achieved))+
          group('Lessons',learned.map(x=>link('growthLesson',x.lesson,x.id)).join(''))+
          group('Decisions',refs(decisions))||empty('No matching records.')))
        return {
          'Life vision':vision?.title||'Not recorded',
          'Priorities':focusAt(r.end),
          'Active goals':known.length?active.length:'—',
          'Goals completed':known.length?achieved.length:'—',
          'Consistency':rows.length?report(rows):'—',
          'Recorded lessons':items.length?learned.length:'—',
          'Decisions':items.length?decisions.length:'—',
          'Dated memories':items.length||'—',
        }
      })
      const labels=ranges.map(r=>r.start+' – '+r.end)
      state.comparisonTitle='Then & now · '+labels.join(' vs ')
      return `<form class="le-form" id="pg-range"><h3>Then</h3>${rangeInputs('then',ranges[0])}<h3>Now</h3>${rangeInputs('now',ranges[1])}
        <div class="le-row">${apply()}${action('growthReset','Reset dates')}</div></form>`+
        note('Vision, active goals and priorities are shown as of each end date. Counts use dated entries and goal completions in each period. Consistency counts full tracking periods once, by end date. A dash means there is no recorded basis for a comparison. History may be incomplete.')+
        `<div class="pg-comparison"><div class="pg-pair"><strong>Then · ${esc(labels[0])}</strong><strong>Now · ${esc(labels[1])}</strong></div>
        ${Object.keys(summaries[0]).map(k=>`<div><h4>${esc(k)}</h4><div class="pg-pair">${summaries.map(obj=>`<p>${esc(obj[k])}</p>`).join('')}</div></div>`).join('')}</div>`+
        sources.join('')+ranges.map((r,i)=>fold((i?'Now':'Then')+' · recorded memories',sourceList(exact.filter(x=>dated(x.date,r))))).join('')+
        card('Reflect on the change',`<ol>${prompts.map(text=>`<li>${esc(text)}</li>`).join('')}</ol>`+
          btn('growthJournal','Write a reflection','le-go')+note('Start a private journal draft with these questions. It stays a draft until you save it.'))
    }
    if(state.view==='growthLesson') {
      cover('Lesson application','Personal Growth')
      return wrap(application())
    }
    cover(sections[state.ref][0],'Personal Growth')
    return wrap(({balance,goals:goalHistory,plans:commitments,timeline,lessons:patterns,compare})[state.ref]())
  }
  return {render,stages,prompts,completion,sections}
})()
