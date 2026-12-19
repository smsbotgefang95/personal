'use strict'
// The plan links existing journal records. Never mirror an intention's completion
// in the plan: the date and status in Daily Focus remain authoritative.
window.CompassFlow = (() => {
  const keys = ['id','area','dimension','annual','quarter','month','due','week','task','date','goal','commitment','assessment']
  const areaFor = id => LifeAssessment.areas.find(a => a.id === id)
  const active = data => Object.values(data.compassPlans || {}).filter(x => !x.archived)
  const copy = value => JSON.parse(JSON.stringify(value))
  function requirePlan(ok,message) {
    if (!ok) throw new Error(message)
  }
  function latestAction(data,plan) {
    if (!plan.dayItem) return null
    let date = plan.date
    const seen = new Set()
    while (!seen.has(date)) {
      seen.add(date)
      const item = data.focus?.['day:'+date]?.items.find(x => x.id === plan.dayItem)
      if (!item) return null
      if (!item.to) return {item,date}
      date = item.to
    }
    return null
  }
  function status(data,p,now) {
    const action = latestAction(data,p)
    if (action?.item.status === 'Completed') return 'Completed'
    if (p.due < now || (action?.date || p.date) < now || action?.item.status === 'Released' ||
      (p.dayItem && (!action || action.item.title!==p.task)))
      return 'Needs review'
    return action ? 'Scheduled' : 'Planned'
  }
  function datedGoal(p,old,now) {
    const lines = (old?.steps || '').split('\n').map(s=>s.trim())
    const dates = old?.milestoneDates || []
    const found = dates.find(x=>x.text === p.month)
    requirePlan(!found || !found.date || found.date===p.due,
      'This milestone already has another due date. Adjust it in Life Vision & Goals first.')
    if (found?.date && lines.includes(p.month)) return old
    const {history=[],...snapshot} = old || {}
    const steps = lines.includes(p.month) ? old.steps : [old?.steps,p.month].filter(Boolean).join('\n')
    return {
      ...(old || {title:p.annual,area:areaFor(p.area).journal,horizon:'Annual',deadline:'',
        status:'Active',why:p.dimension,linkedIds:[],completedSteps:[]}),
      changed:now,steps,history:old?[snapshot,...history]:[],
      milestoneDates:[...dates.filter(x=>x.text!==p.month),{text:p.month,date:p.due}]
    }
  }
  function appendItem(record,item,now,limitMessage) {
    const items = record?.items || []
    const found = items.find(x=>x.title===item.title)
    if (found) {
      requirePlan(found.compass===item.compass && !found.to && found.status!=='Released' &&
        ['priority','goal','quarter','plan'].every(k=>(found[k]||'')===(item[k]||'')),
        'A different entry already has this title. Choose a distinct action or check the existing plan.')
      return {record,item:found}
    }
    requirePlan(items.length<3,limitMessage)
    const {history=[],...snapshot} = record || {}
    return {item,record:{...snapshot,items:[...items,item],answers:record?.answers||[],
      updated:now,history:record?[snapshot,...history]:[]}}
  }
  // Compose all affected records first. Failed preflights never add a partial goal,
  // quarter, weekly priority or daily task, including when a focus slot is full.
  function schedule(p, {data,now,reviewPeriod,stories,planId,drafts}) {
    const {date} = p
    requirePlan(Journal.validDate(date) && date>=now && date<='9999-12-24' &&
      Journal.validDate(p.due) && p.due>=date, 'Choose a date from today through the milestone date.')
    requirePlan([p.annual,p.quarter,p.month,p.week,p.task].every(s=>s && !/[\r\n]/.test(s)),
      'Use one line for each goal, milestone and action.')
    const week = reviewPeriod('Weekly',date), quarter = reviewPeriod('Quarterly',date)
    const wk = 'week:'+week.start, day = 'day:'+date, qk = 'focus:'+quarter.start
    requirePlan(!drafts['focus:fwWeek:'+week.start] && !drafts['focus:fwDay:'+date],
      'Finish your Weekly Focus or daily intention draft before scheduling this action.')
    const links = []
    const goal = data.goals?.[p.goal] || null
    requirePlan(!p.goal || (goal && goal.status==='Active'), 'Choose an active goal or create a new one.')
    requirePlan(!p.commitment || data.commitments?.[p.commitment]?.plan?.status==='Active',
      'Choose an active commitment or remove the commitment link.')
    if (!p.goal) p.goal=planId('goal')
    const next = datedGoal(p,goal,now)
    if (next!==goal) links.push({type:'goal',id:p.goal,before:goal,value:next})
    const before = data.dashboardSettings?.[qk] || null
    const source = stories.find(x=>x.raw.quarterSnapshot?.version===1 && x.raw.quarterSnapshot.next===quarter.label)
    const priorities = before?.items ?? source?.raw.quarterSnapshot.plan?.priorities ?? []
    if (!priorities.includes(p.quarter)) {
      requirePlan(priorities.length<3,'That quarter already has three priorities. Use an existing priority or review them in Full Dashboard.')
      const history = before ? [{date:before.date,items:before.items},...before.history] : []
      links.push({type:'dashboardSetting',id:qk,before,value:{date:now,items:[...priorities,p.quarter],history}})
    }
    const weekBefore = data.focus?.[wk] || null, dayBefore = data.focus?.[day] || null
    const base = {compass:p.id,plan:p.commitment,status:'Unfinished'}
    const weekly = appendItem(weekBefore,{...base,id:planId('item'),title:p.week,
      area:areaFor(p.area).journal,goal:p.goal,quarter:p.quarter,lesson:''},now,
      'Weekly Focus already has three priorities. Choose another week or use the same weekly priority.')
    const daily = appendItem(dayBefore,{...base,id:planId('item'),priority:weekly.item.id,
      title:p.task},now,'That day already has three intentions. Choose another day.')
    p.weekItem=weekly.item.id
    p.dayItem=daily.item.id
    if (weekBefore!==weekly.record || dayBefore!==daily.record)
      links.push({type:'focus',id:day,before:{[wk]:weekBefore,[day]:dayBefore},
        value:{[wk]:weekly.record,[day]:daily.record}})
    return links
  }
  function operation(input,mode,ctx) {
    const {data,now,planId} = ctx
    const old = data.compassPlans?.[input.id] || null
    const p = Object.fromEntries(keys.map(k=>[k,String(input[k]??'').trim()]))
    requirePlan(areaFor(p.area) && p.annual && /^plan-[a-f0-9]{32}$/.test(p.id),'Check your life area and annual goal.')
    const others = active(data).filter(x=>x.id!==p.id)
    requirePlan(!old?.archived && others.length<3 && !others.some(x=>x.area===p.area),
      'Review your active priorities before saving another plan for this area.')
    const same = old && keys.every(k=>old[k]===p[k])
    if (mode==='save' && same) return null
    if (mode==='archive') {
      requirePlan(old,'This priority is no longer available.')
      Object.assign(p,old,{archived:true})
    }
    if (mode==='activate' && same && old.dayItem) {
      const existing = latestAction(data,old)
      requirePlan(existing && existing.date===old.date && existing.item.title===p.task &&
        existing.item.status!=='Released','Check the original action in Follow-through before scheduling a different action.')
      return null
    }
    const links = mode==='activate' ? schedule(p,ctx) : []
    const {history=[],...prior} = old || {}
    p.history = old ? [prior,...history] : []
    p.changed = now
    p.version = planId('revision')
    return {type:'compassPlan',id:p.id,before:old,value:p,links}
  }

  function trace(data,item,esc,link) {
    const plan = data.compassPlans?.[item.compass]
    if (!plan) return ''
    const p = [plan,...plan.history].find(v=>v.dayItem===item.id || v.weekItem===item.id)
    if (!p) return ''
    const lines = [['This week',p.week],['This month',p.month+' · '+p.due],['This quarter',p.quarter],['This year',p.annual]]
    return '<details class="lc-plan-trace"><summary>Why this matters · '+esc(p.dimension)+'</summary><dl>'+
      lines.map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>'+
      (data.goals?.[p.goal]?link('seeGoal','View goal',p.goal):'')+
      (data.lifeAssessments?.[p.assessment]?link('lifeAssessment','View assessment',p.assessment):'')+
      (!plan.archived?link('lifePlan','Review plan',p.id):'')+'</details>'
  }
  function mount(el,{view,ref,assessment,replica,now,ctxToday,stories,planId,reviewPeriod,drafts,persistDrafts,
    draftsReadable,savePlanEdit,notify,open,close,reload}) {
    const reviewing = view==='lifeAssessment'
    const key = reviewing?'lifeAssessment':'lifePlan'
    const data = replica.view.data
    const records = Object.values(data.lifeAssessments||{}).filter(LifeAssessment.valid)
      .sort((a,b)=>b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    let originalDraft = drafts[key]
    const draft = originalDraft?.fields
    const baseVersion = id => originalDraft?.id===id ? originalDraft.base : data.compassPlans?.[id]?.version || ''
    const onDraft = value => {
      if (value) drafts[key]={id:value.id,areas:[],originalAreas:[],fields:copy(value),base:reviewing?'':baseVersion(value.id)}
      else {
        originalDraft=null
        delete drafts[key]
      }
      return persistDrafts().then(ok=>{
        if (!ok) notify(value?'Draft unavailable. Save before leaving.':'Could not clear the saved draft.')
        return ok
      })
    }
    const onClose = () => close()
    if (reviewing) {
      return LifeAssessment.mount(el,{today:now,records,draft:copy(draft||null),openId:ref,onClose,onDraft,
        onPlan:record=>open('lifePlan','',record.id),
        async onSave(record) {
          if (!LifeAssessment.valid(record)) return false
          const existing = replica.view.data.lifeAssessments?.[record.id]
          if (existing && !Journal.equal(existing,record)) throw new Error('This review is already saved. Open its history before continuing.')
          if (!existing && !await savePlanEdit({type:'lifeAssessment',id:record.id,value:copy(record)})) return false
          if (drafts[key]?.id===record.id) await onDraft(null)
          return true
        }})
    }
    const commit = async (plan,mode)=>{
      const current = replica.view.data
      const prior = current.compassPlans?.[plan.id]
      requirePlan((prior?.version||'')===baseVersion(plan.id),
        'This priority changed on another device. Review the latest plan before editing it again.')
      if (mode==='activate') {
        requirePlan(draftsReadable,'Local drafts are unavailable. Check them before scheduling.')
        requirePlan(now===ctxToday(),'The day has changed. Reopen the plan to schedule it.')
      }
      const op = operation(plan,mode,{data:current,now,planId,stories,reviewPeriod,drafts})
      if (op && !await savePlanEdit(op)) return false
      if (op && replica.view.data.compassPlans?.[plan.id]?.version!==op.value.version)
        throw new Error('Review the sync conflict before continuing. Your draft is still here.')
      if (drafts[key]?.id===plan.id) await onDraft(null)
      reload()
      notify(mode==='activate'?'Plan linked to Weekly Focus and daily intentions.':mode==='archive'?'Priority archived.':'Plan saved.')
      return true
    }
    const plans=active(data).map(p=>({...Object.fromEntries(keys.map(k=>[k,p[k]])),
      status:status(data,p,now),scheduledDate:latestAction(data,p)?.date || ''}))
    const goals=Object.entries(data.goals||{}).filter(([id,g])=>id!=='vision' && g.status==='Active')
      .map(([id,g])=>({id,title:g.title}))
    const commitments=Object.entries(data.commitments||{}).filter(([,r])=>r.plan?.status==='Active')
      .map(([id,r])=>({id,title:r.plan.title}))
    const record = records.find(r=>r.id===(draft?.assessment||assessment||data.compassPlans?.[ref]?.assessment)) ||
      records.find(r=>r.priorities.length) || records[0] || null
    CompassPlan.mount(el,{today:now,areas:LifeAssessment.areas,record,plans,draft:copy(draft||null),
      goals,commitments,openId:ref,onClose,onDraft,
      onSave:p=>commit(p,'save'),onActivate:p=>commit(p,'activate'),
      onArchive:p=>confirmArchive(el,()=>commit(p,'archive'))})
  }
  function confirmArchive(el,accept) {
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog')
      dialog.className='le-delete-dialog'
      dialog.innerHTML='<strong>Archive this priority?</strong><p>Goals, milestones, weekly priorities and daily intentions will stay in place.</p>'+
        '<button type="button" class="le-ghost">Cancel</button><button type="button" class="le-go">Archive</button>'
      el.append(dialog)
      dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='archive'?accept():false)}
      dialog.querySelector('button').onclick=()=>dialog.close()
      dialog.lastElementChild.onclick=()=>dialog.close('archive')
      dialog.showModal()
    })
  }
  return {mount,trace,operation,status,active}
})()
