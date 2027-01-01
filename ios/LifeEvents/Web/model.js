'use strict'
// Preserve the source document, including fields from legacy and newer clients.
// A pending patch includes the values seen by its editor. It stays on disk
// until the server confirms it, even after a timeout or process restart.
const Journal = (() => {
  const people = typeof module !== 'undefined' ? require('./merge.js') : window.PeopleMerge
  const equal = (a, b) => {
    if (a === b) return true
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
      return false
    return (
      Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
    )
  }
  function check(test) {
    if (!test) throw new Error('Invalid Life Compass snapshot')
  }
  const blank = () => ({
    events: [],
    reflections: {},
    deletedImportIds: [],
    hiddenTopicRows: {},
    topicOrderByArea: {},
  })
  const initial = () => ({ revision: 0, data: blank(), pending: [] })
  const validDate = (d) =>
    typeof d === 'string' &&
    /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(d) &&
    !isNaN(Date.parse(d)) &&
    new Date(d).toISOString().startsWith(d)
  const isYearly = (e) => /^sheet-import-\d+$/.test(e.id) && /-12-31$|-01-01$/.test(e.date) && !e.exactDate
  function validate(s) {
    check(Number.isSafeInteger(s.revision) && s.revision >= 0)
    const d = s.data
    check(
      d &&
        Array.isArray(d.events) &&
        Array.isArray(d.deletedImportIds) &&
        d.reflections &&
        d.topicOrderByArea &&
        d.hiddenTopicRows,
    )
    check(s.revision === 0 || d.events.length)
    const ids = new Set()
    for (const x of d.events) {
      check(x && typeof x.id === 'string' && x.id.length && typeof x.date === 'string' && !ids.has(x.id))
      ids.add(x.id)
    }
    return s
  }
  function hidden(e, data) {
    const column = e.sourceColumn || 'Manual entry'
    return (
      (e.area === 'Parent' && ['视频', '妈妈'].includes(column)) ||
      data.hiddenTopicRows[e.area]?.includes?.(column) ||
      (data.deletedImportIds.includes(e.id) && !(e.area === 'Parent' && column === '健康'))
    )
  }
  function entryTags(value) {
    const seen = new Set()
    return String(value ?? '').split(/[,，]/).map(s => s.trim().replace(/^[#＃]+/, '').trim())
      .filter(name => {
        const key = name.toLowerCase()
        if (!key || seen.has(key)) return false
        seen.add(key)
        return true
      })
  }
  const morning=['How do I want to show up today?','What would make today meaningful?','Who would I like to connect with?','What will I make time to enjoy?','What small step would help my future self?','What can I let go of?']
  const evening=['What went well today?','What challenged me?','Did I follow through on my intentions?',
    'What am I grateful for?','What did I learn?','What will I do differently tomorrow?','What was the best moment?','What did I accomplish?','What made me happy?','Did my time go where I wanted it to?','What do I want to remember?']
  const steps=['What mattered today that I hadn’t planned?','What got in the way of my intentions?',
    'What brought me closer to my ideal life?','What took me further away?','What small adjustment could I try tomorrow?']
  const ahead=['What should I continue?','What should I change?','What should I stop doing?','What deserves more attention?']
  const dailyPrompts={morning,evening,steps,ahead}
  // Keep the original question recognizable in saved daily entries.
  const dailyQuestions=[...evening,...steps,'What would I do differently tomorrow?']
  const reviewEmoji = [
    '🌟','⛰️','🎯','🙏','💡','🌱','✨','🏆','😊','⏳','📌',
    '🎁','🚧','🧭','↩️','🔧','🌱'
  ]
  const morningEmoji = ['🌅','💛','🤝','😊','🌱','🍃']
  const promptIcons = new Map()
  for (const [questions, icons] of [[morning,morningEmoji],[dailyQuestions,reviewEmoji],[ahead,['🔄','🌱','🛑','🔍']]]) {
    questions.forEach((question,i)=>promptIcons.set(question,icons[i]))
  }
  function reviewPrompt(question, escape, icon = promptIcons.get(question)) {
    if (!icon) return escape(question)
    return '<span aria-hidden="true">'+icon+'</span> <em class="le-review-prompt">'+escape(question)+'</em>'
  }
  const styledReview = kind => ['Weekly','Monthly','Quarterly','Yearly'].includes(kind)
  const periodIcons = {
    Highlight:'🌟',Challenge:'🧗',Lesson:'💡',Focus:'🎯',
    'Life areas':'🧭',
    Pride:'🏆',Joy:'😊','Self-knowledge':'🪞',Habits:'🔄',Direction:'🧭',
    Milestones:'🏆',Relationships:'🤝',Growth:'🌱'
  }
  function periodPrompt(kind, label, question, escape) {
    if (!styledReview(kind)) return escape(question)
    return reviewPrompt(question, escape, periodIcons[label])
  }
  const hasMarker = line => /^\s*(?:•|[-*]\s|\d+[.)]\s)/.test(line)
  // Daily entries can include an unformatted introduction. Period reviews
  // keep their prompts outside the notes, so every paragraph is an answer.
  function reviewRows({focusDate, reviewPeriod}) {
    const period = styledReview(reviewPeriod?.kind)
    if (!period && !focusDate) return
    let answering = period
    return line => {
      const text = line.trim()
      if (!period && dailyQuestions.includes(text)) {
        answering = true
        return {icon:promptIcons.get(text)}
      }
      if (answering && text) return {answer:hasMarker(text) ? 'marked' : 'bullet'}
    }
  }
  function bulletNotes(text, reflection = false, questions = dailyQuestions) {
    let answering = !reflection
    return text
      .split(/\r\n?|\n/)
      .map((line) => {
        if (reflection && questions.includes(line.trim())) {
          answering = true
          return line
        }
        if (!answering || !line.trim() || hasMarker(line)) return line
        return line.replace(/^(\s*)/, '$1• ')
      })
      .join('\n')
  }
  function answerLine(value, escape) {
    const [, marker, answer] = value.match(/^(•|[-*]|\d+[.)])\s*([\s\S]*)$/)
    return '<span class="le-review-answer"><span>'+escape(marker)+'</span><span>'+escape(answer)+'</span></span>'
  }
  function answerHTML(text, escape) {
    return bulletNotes(text).split('\n').filter(line=>line.trim())
      .map(line=>answerLine(line.trim(),escape)).join('')
  }
  // Inline elements keep the entire journal preview a single tap target.
  function reflectionHTML(text, escape, questions = dailyQuestions) {
    const lines = bulletNotes(text, true, questions).split('\n')
    const first = lines.findIndex(line => questions.includes(line.trim()))
    if (first < 0) return ''
    const intro = escape(lines.slice(0, first).join('\n').trimEnd())
    return intro + lines.slice(first).filter(line => line.trim()).map(line => {
      const value = line.trim()
      if (questions.includes(value)) return '<span class="le-review-question">'+reviewPrompt(value, escape)+'</span>'
      return answerLine(value, escape)
    }).join('')
  }
  const lessonText=lesson=>evening[4]+'\n'+lesson
  // Older daily entries included the lesson in both editable fields. Only
  // collapse the exact generated block. Preserve differing or extended prose.
  function withoutDailyLesson(raw) {
    const notes=raw.notes||''
    if(!raw.focusDate||!raw.lesson)return notes
    const block=lessonText(raw.lesson)
    const marker='\n\n'+block
    const hit=('\n\n'+notes).indexOf(marker)
    if(hit===-1)return notes
    const start=hit
    const rest=notes.slice(start+block.length)
    if(rest&&!dailyQuestions.some(q=>rest.startsWith('\n\n'+q+'\n')))return notes
    return [notes.slice(0,Math.max(0,start-2)),rest.slice(2)].filter(Boolean).join('\n\n')
  }
  function planText(day){
    if(!day)return ''
    return [...(day.items||[]).map(x=>x.title+' · '+x.status+(x.to?' → '+x.to:'')),
      ...morning.flatMap((q,i)=>day.answers?.[i]?[q+'\n'+day.answers[i]]:[])].join('\n\n')
  }
  // A history index counted from the oldest version stays stable when new
  // versions are prepended. Check its contents in case a sync conflict
  // replaced that branch. Never substitute today's plan for a lost version.
  function planCheck(text){
    let result=0
    for(let i=0;i<text.length;i++)result=(Math.imul(result,31)+text.charCodeAt(i))|0
    return result
  }
  function focusPlanRef(day){
    return day?{version:day.history?.length||0,check:planCheck(planText(day))}:null
  }
  function dailyText(raw,day){
    const body=withoutDailyLesson(raw)
    if(!raw.focusDate)return {body}
    if(Object.hasOwn(raw,'focusPlanRef')){
      const ref=raw.focusPlanRef
      if(!ref)return {body}
      const offset=(day?.history?.length||0)-ref.version
      const plan=planText(offset===0?day:day?.history?.[offset-1])
      return plan&&planCheck(plan)===ref.check?{body,plan}:{body,unavailable:true}
    }
    // Old builds wrote the plan at the start of the entry. Display it only
    // in the dated journal detail, even if the current status has changed.
    for(const version of day?[day,...(day.history||[])]:[]){
      const plan=planText(version)
      if(plan&&(body===plan||body.startsWith(plan+'\n\n')))return {plan,body:body.slice(plan.length+2)}
    }
    // If plan history isn't on this device, separate only an unmistakable
    // generated prefix. Always retain the original text in the saved entry.
    const paragraphs=body.split('\n\n')
    const first=paragraphs.findIndex(p=>dailyQuestions.some(q=>p.startsWith(q+'\n')))
    const before=first===-1?paragraphs:paragraphs.slice(0,first)
    if(before.length&&before.every(p=>morning.some(q=>p.startsWith(q+'\n'))||
      /^.+ · (Unfinished|Completed|Partially completed|Released|Rescheduled(?: → \d{4}-\d\d-\d\d)?)$/.test(p))){
      return {plan:before.join('\n\n'),body:paragraphs.slice(before.length).join('\n\n')}
    }
    return {body}
  }
  const knownFields = [
    'growthMilestone','lessonApplication','outcomeMatch',
    'date',
    'endDate',
    'entryTime',
    'area',
    'areas', 'areasFromTags', 'noteFormat',
    'linkedIds', 'appleResources', 'journalFiles', 'journalPlace', 'journalPin',
    'sourceColumn', 'entryTags',
    'title',
    'notes',
    'people',
    'lesson',
    'action',
    'bookmarked', 'showOnLifeChart',
    'decision', 'reason', 'expected', 'reviewDate', 'actual', 'again', 'actionStatus', 'reviewStatus',
    'archived',
    'deletedAt',
    'exactDate',
  ]
  function patch(event, fields) {
    if (!event) return { type: 'create', id: fields.id, fields }
    check(Object.keys(fields).every((k) => knownFields.includes(k)))
    const delta = Object.entries(fields).filter(([key, value]) => !equal(value, event[key]))
    return {
      type: 'event',
      id: event.id,
      fields: Object.fromEntries(delta),
      before: Object.fromEntries(delta.map(([key]) => [key, event[key] ?? null])),
    }
  }
  function reflection(period, old, text) {
    check(/^\d{4}(-\d\d)?$/.test(period))
    return { type: 'reflection', id: period, before: old ?? null, text }
  }
  function validTargets(targets) {
    if (!targets || typeof targets !== 'object' || Array.isArray(targets)) return false
    const values = Object.values(targets)
    return !values.length || (values.every(v => Number.isInteger(v) && v>=0 && v<=100) &&
      values.reduce((a,b)=>a+b,0) === 100)
  }
  // Resolve the allocation as one edit. Combining percentages field by field
  // could silently make two individually valid plans add up to more than 100.
  function priorities(before, targets, date) {
    check(validTargets(before) && validTargets(targets))
    return { type:'priorities', id:'Life Balance priorities', before, targets, ...(date?{date}:{}) }
  }
  const goalHorizons = Object.freeze(['Ten years','Five years','Three years','Annual','Quarterly','Monthly','Weekly','Daily'])

  // Only follow explicit links. Older goals remain independent and the reader
  // can still display the intact part of a path after a missing or cyclic link.
  function goalPath(goals, id) {
    const path = [], seen = new Set()
    while (goals && typeof id === 'string' && id && Object.hasOwn(goals,id) && goals[id] && !seen.has(id)) {
      path.push(id)
      if (id === 'vision') break
      seen.add(id)
      id = goals[id].parentGoal
    }
    return path
  }
  function canParentGoal(goals, childId, childHorizon, parentId) {
    if (parentId === undefined || parentId === '') return true
    if (childId === 'vision') return false
    const path = goalPath(goals,parentId)
    if (!path.length || path.includes(childId) || goals[path.at(-1)].parentGoal) return false
    // Custom dates have no fixed rank. Compare across them so a monthly goal
    // cannot become an annual goal's ancestor by inserting a custom goal.
    let rank = goalHorizons.indexOf(childHorizon)
    for (const key of path) {
      if (key === 'vision') break
      const parentRank = goalHorizons.indexOf(goals[key].horizon)
      if (parentRank < 0) continue
      if (rank >= 0 && parentRank >= rank) return false
      rank = parentRank
    }
    return true
  }
  function canSetGoalHierarchy(goals, id, horizon, parentGoal) {
    if (!canParentGoal(goals,id,horizon,parentGoal)) return false
    const next = {...goals,[id]:{horizon,parentGoal}}
    // Moving a goal must preserve its children's links as well, including
    // children added by another device while this editor was open.
    return Object.entries(goals || {}).every(([key,g]) =>
      key === id || !g?.parentGoal || !goalPath(next,g.parentGoal).includes(id) ||
      canParentGoal(next,key,g.horizon,g.parentGoal))
  }
  const frequencies = ['Daily','Weekly','Monthly','Yearly']
  const commitmentStates = ['Active','Paused','Completed','Abandoned']
  function validPlan(p) {
    return p && typeof p.title === 'string' && p.title.trim().length > 0 &&
      typeof p.purpose === 'string' && frequencies.includes(p.frequency) &&
      Number.isSafeInteger(p.target) && p.target > 0 && p.target <= 9999 &&
      validDate(p.start) && (p.end === '' || (validDate(p.end) && p.end >= p.start)) &&
      commitmentStates.includes(p.status) && Array.isArray(p.linkedIds) &&
      p.linkedIds.every(id => typeof id === 'string')
  }
  // Keep a plan and each occurrence independent. Two offline logs, even on
  // the same date, must survive a rebase without duplicating a retried save.
  function commitment(id, before, value, occurrence = '') {
    check(/^plan-[a-f0-9]+$/.test(id))
    if (occurrence) {
      check(/^log-[a-f0-9]+$/.test(occurrence))
      check(validDate(value.date) && typeof value.note === 'string')
    } else check(validPlan(value))
    return {type:'commitment', id, before, value, occurrence}
  }
  function projectCommitment(data, p, conflict) {
    commitment(p.id, p.before, p.value, p.occurrence)
    const record = data.commitments?.[p.id] ?? {}
    const log = record.log ?? {}
    const other = (p.occurrence ? log[p.occurrence] : record.plan) ?? null
    if (!equal(other,p.before) && !equal(other,p.value)) conflict(other)
    const update = p.occurrence ? {log:{...log,[p.occurrence]:p.value}} : {plan:p.value}
    data.commitments = {...data.commitments,[p.id]:{...record,...update}}
  }
  // Compare calendar dates in UTC so daylight saving never changes a cycle's length.
  function cycleOverlap(plans,cycle) {
    return Object.values(plans).some(p=>p.id!==cycle.id && Math.abs(Date.parse(p.start)-Date.parse(cycle.start))<84*86400000)
  }
  // Stable IDs let two offline devices check different lines of a legacy tactic.
  function splitTactics(plan) {
    if(!plan)return plan
    const ids=new Set(plan.goals.flatMap(g=>[g.id,...g.tactics.map(t=>t.id)]))
    return {...plan,goals:plan.goals.map(g=>({...g,tactics:g.tactics.flatMap(t=>{
      const lines=t.title.split(/[\r\n]+/).map(x=>x.trim()).filter(Boolean)
      if(lines.length<2)return [t]
      return lines.map((title,i)=>{
        let id=t.id
        if(i){
          id+='-line-'+(i+1)
          while(ids.has(id))id+='-'
          ids.add(id)
        }
        return {...t,id,title}
      })
    })}))}
  }
  function project(cache) {
    const data = {
      ...cache.data,
      reflections: { ...cache.data.reflections },
      events: cache.data.events.slice(),
    }
    const lookup = new Map(data.events.map((x, i) => [x.id, i]))
    const conflicts = []
    const clash = (index, p, field, other, mine, extra) => conflicts.push({ index, id: p.id, field, other, mine, ...extra })
    for (const [index, p] of cache.pending.entries()) {
      // Reviews are independent, immutable snapshots. Draft answers never enter sync.
      if (p.type === 'lifeAssessment') {
        const v = p.value, other = data.lifeAssessments?.[p.id]
        const rating = n => n === null || (Number.isInteger(n) && n >= 0 && n <= 10)
        check(/^assess-[a-zA-Z0-9-]+$/.test(p.id) && v.id === p.id && validDate(v.date) &&
          ['Quick','Full','Deep'].includes(v.level) && rating(v.overall) && v.overall !== null &&
          Object.keys(v.scores).length === 12 && Object.values(v.scores).every(rating) &&
          Array.isArray(v.priorities) && v.priorities.length <= 3)
        if (other && !equal(other,v)) clash(index,p,'id',other,v)
        else data.lifeAssessments = {...data.lifeAssessments,[p.id]:v}
        continue
      }
      // Scheduling is a single offline operation. Reuse the normal per-record
      // validators and only commit if every linked record can be applied.
      if (p.type === 'compassPlan') {
        const v = p.value, other = data.compassPlans?.[p.id] ?? null
        check(/^plan-[a-f0-9]{32}$/.test(p.id) && v.id === p.id &&
          typeof v.area === 'string' && typeof v.annual === 'string' &&
          Array.isArray(v.history) && validDate(v.changed) && Array.isArray(p.links) &&
          p.links.length <= 3 && p.links.every(x=>['goal','focus','dashboardSetting'].includes(x.type)))
        if (equal(other,v)) continue
        const active = Object.values(data.compassPlans || {}).filter(x=>!x.archived && x.id!==p.id)
        if (!equal(other,p.before) || (!v.archived && (active.length >= 3 || active.some(x=>x.area===v.area)))) {
          clash(index,p,'id',other || 'Priority list changed on another device',v)
          continue
        }
        const linked = project({data,pending:p.links})
        if (linked.conflicts.length) {
          clash(index,p,'id',linked.conflicts[0].other,v)
          continue
        }
        for (const key of ['goals','dashboardSettings','focus']) {
          if (linked.data[key]) data[key]=linked.data[key]
        }
        data.compassPlans={...data.compassPlans,[p.id]:v}
        continue
      }
      // Priorities belong to a quarter and deferrals to one source. Independent
      // changes from two devices must not replace the entire dashboard.
      // Move both dates in one operation, including retries and conflicts.
      if(p.type==='financialPlan'){
        const v=p.value,other=data.financialPlans?.[p.id]??null
        check(/^finance-[a-f0-9]{32}$/.test(p.id)&&v.id===p.id&&validDate(v.date)&&typeof v.created==='string'&&
          ['definition','lifestyle','snapshot','owner','scenario','funding','money','lifeReview'].includes(v.kind))
        if(v.kind==='lifeReview')check(['Monthly','Quarterly','Yearly'].includes(v.period)&&validDate(v.anchor))
        if(v.kind==='money'||v.kind==='lifeReview')check(Object.values(v).every(value=>typeof value==='string'))
        const fields={owner:['hours','target','pay','residual'],scenario:['living','earned','business','other','capital','once'],funding:['price','saved','monthly']}[v.kind]
        if(fields)check(typeof v.title==='string'&&v.title.trim()&&fields.every(k=>Number.isSafeInteger(v[k])&&v[k]>=0&&v[k]<=1e15))
        if(v.kind==='owner')check(v.hours<=16800&&v.target<=16800)
        for(const k of v.kind==='lifestyle'?['costs']:v.kind==='snapshot'?['assets','debts','income']:[]){
          check(Array.isArray(v[k])&&v[k].every(c=>typeof c.name==='string'&&c.name.trim()&&Number.isSafeInteger(c.cents)&&c.cents>=0&&
            (k==='costs'?['Monthly','Annual','One-time']:k==='income'?['Monthly','Annual']:['']).includes(c.unit)))
        }
        if(v.kind==='snapshot')check(Number.isSafeInteger(v.cost)&&v.cost>=0)
        if(!equal(other,p.before??null)&&!equal(other,v))clash(index,p,null,other,v)
        data.financialPlans={...data.financialPlans,[p.id]:v}
        continue
      }
      if(p.type==='experiment'){
        const v=p.value, other=data.experiments?.[p.id]??null
        check(v.id===p.id&&validDate(v.updated)&&typeof v.created==='string'&&Array.isArray(v.refs)&&v.refs.every(k=>typeof k==='string'))
        if(v.kind==='transformation'){
          const match=/^transformation-(Monthly|Quarterly|Yearly)-(\d{4}-\d{2}-01)$/.exec(v.id)
          check(match&&validDate(match[2])&&(match[1]==='Monthly'||(match[1]==='Quarterly'?[1,4,7,10]:[1]).includes(Number(match[2].slice(5,7)))))
        }else if(v.kind==='trial'){
          check(/^trial-[a-f0-9]{32}$/.test(v.id)&&typeof v.title==='string'&&v.title.trim()&&validDate(v.start)&&
            (!v.end||validDate(v.end)&&v.end>=v.start)&&['Idea','Preparing','Experimenting','Reviewing','Adopted','Adjusted','Released'].includes(v.stage))
        }else if(['discovery','practice','milestone','checkin'].includes(v.kind)){
          check(v.id.startsWith(v.kind+'-')&&/^[a-f0-9]{32}$/.test(v.id.slice(v.kind.length+1))&&validDate(v.date)&&v.date<=v.updated)
          if(v.kind==='checkin')check(data.experiments?.[v.parent]?.kind==='practice'&&['Keep','Adjust','Pause','Release'].includes(v.decision))
          else check(typeof v.title==='string'&&v.title.trim())
        }else{
          check(data.experiments?.[v.parent]?.kind==='trial')
          check(v.kind==='compare'?v.id==='compare-'+v.parent:
            v.kind==='observation'&&/^observation-[a-f0-9]{32}$/.test(v.id)&&validDate(v.date))
        }
        if(!equal(other,p.before)&&!equal(other,v))clash(index,p,null,other,v)
        data.experiments={...data.experiments,[p.id]:v}
        continue
      }
      if(p.type==='dream'){
        const v=p.value, other=data.dreams?.[p.id]??null
        const stages=['Dreaming','Exploring','Planning','Scheduled','Experienced','Reflected upon','No longer interested']
        check(/^dream-[a-f0-9]{32}$/.test(p.id)&&v.id===p.id&&typeof v.title==='string'&&v.title.trim()&&
          validDate(v.first)&&validDate(v.updated)&&v.first<=v.updated&&stages.includes(v.stage)&&
          Array.isArray(v.refs)&&v.refs.every(r=>typeof r==='string')&&Array.isArray(v.history)&&
          v.history.every((h,i)=>validDate(h.date)&&h.date>=(v.history[i-1]?.date||v.first)&&h.date<=v.updated&&
            stages.includes(h.stage)&&typeof h.note==='string')&&v.stage===(v.history.at(-1)?.stage||'Dreaming'))
        if(!equal(other,p.before)&&!equal(other,v))clash(index,p,null,other,v)
        data.dreams={...data.dreams,[p.id]:v}
        continue
      }
      if(p.type==='rhythm'){
        const [kind,slot]=p.id.split(':'), v=p.value, other=data.lifeRhythm?.[p.id]??null
        check(p.id===kind+':'+slot&&(kind==='template'?/^[0-4]$/.test(slot):
          ['use','Weekly','Monthly','Quarterly','Yearly'].includes(kind)&&validDate(slot))&&
          typeof v.title==='string'&&v.title.trim()&&Array.isArray(v.refs)&&v.refs.every(k=>typeof k==='string')&&
          Array.isArray(v.answers)&&v.answers.length===(['template','use'].includes(kind)?9:10)&&v.answers.every(a=>typeof a==='string'))
        if(!equal(other,p.before)&&!equal(other,v))clash(index,p,null,other,v)
        data.lifeRhythm={...data.lifeRhythm,[p.id]:v}
        continue
      }
      if (p.type==='timePreference') {
        const other=data.timePreferences?.[p.id]??null
        check(Array.isArray(p.value)&&(p.id==='mapping'?
          p.value.every(m=>[m.name,m.area,m.type,m.focus].every(v=>typeof v==='string')):
          /^(Weekly|Monthly|Yearly)/.test(p.id)&&validDate(p.id.slice(-10))&&
          p.value.every(m=>typeof m.area==='string'&&Number.isFinite(m.hours)&&m.hours>=0&&m.hours<=8785)))
        if(!equal(other,p.before)&&!equal(other,p.value))clash(index,p,null,other,p.value)
        data.timePreferences={...data.timePreferences,[p.id]:p.value}
        continue
      }
      if (p.type==='wellness') {
        const v=p.value, other=data.wellness?.[p.id]??null
        check(validDate(v.date)&&['area','daily','moment'].includes(v.kind)&&
          p.id===(v.kind==='moment'?'moment:'+v.source:v.kind+':'+v.date+(v.kind==='area'?':'+v.area:''))&&
          Array.isArray(v.answers)&&v.answers.length===(v.kind==='area'?1:6)&&
          v.answers.every(a=>typeof a==='string')&&Array.isArray(v.lists)&&v.lists.every(a=>typeof a==='string')&&
          typeof v.note==='string'&&typeof v.area==='string'&&typeof v.source==='string')
        if(!equal(other,p.before)&&!equal(other,v)) clash(index,p,null,other,v)
        data.wellness={...data.wellness,[p.id]:v}
        continue
      }
      if (p.type==='book'||p.type==='reading') {
        const group=p.type==='book'?'lifeBooks':'bookReading'
        const v=p.value, other=data[group]?.[p.id]??null
        check(v.id===p.id && /^book-[a-f0-9]{32}$/.test(p.id))
        if(p.type==='book') {
          check(typeof v.title==='string'&&v.title.trim()&&Array.isArray(v.chapters)&&
            v.chapters.every(c=>typeof c.title==='string'&&Array.isArray(c.items)&&
              c.items.every(i=>typeof i.key==='string'&&Array.isArray(i.media))))
        } else check(typeof v.page==='string'&&Array.isArray(v.marks))
        if(!equal(other,p.before)&&!equal(other,v)) clash(index,p,null,other,v)
        data[group]={...data[group],[p.id]:v}
        continue
      }
      if (p.type === 'legacy') {
        const v=p.value, other=data.lifeStory?.[p.id]??null
        check(v.id===p.id && validDate(v.date) && typeof v.title==='string' && v.title.trim() &&
          ['chapters','turns','achievements','challenges','wisdom','letters','ageVision','idealLife','readiness','independence','transition','waiting','opportunities','chapterReview','joySource','joyMoment','joyDay','joyRecipe','joyTime','joyEnergy','joyHobby','joyPlan','joyThanks','joyReview','curiosity','skill','discovery','knowledge','studyTime','applied','belief','teaching','studyReview'].includes(v.kind) &&
          Array.isArray(v.refs) && v.refs.every(r=>typeof r==='string') &&
          (!v.end || (validDate(v.end)&&v.end>=v.date)) && (!v.revisit || validDate(v.revisit)))
        if(!equal(other,p.before)&&!equal(other,v)) clash(index,p,null,other,v)
        data.lifeStory={...data.lifeStory,[p.id]:v}
        continue
      }
      if (p.type === 'personCard') {
        check(typeof p.id === 'string' && p.id.startsWith('person:') &&
          (p.field === 'favorite' ? typeof p.value === 'boolean' :
            p.field === 'photo' && (p.value === null || (typeof p.value === 'string' &&
              p.value.length <= 24000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p.value)))))
        const card = data.peopleCards?.[p.id] || {}
        const other = card[p.field] ?? null
        if (other !== p.before && other !== p.value) clash(index,p,null,other,p.value)
        data.peopleCards = {...data.peopleCards,[p.id]:{...card,[p.field]:p.value}}
        continue
      }
      if (p.type === 'relationshipOption') {
        const other=data.relationshipOptions?.[p.id]??null
        check(typeof p.id==='string' && p.id.startsWith('label:') &&
          (p.value===false || (typeof p.value==='string' && p.value.trim() && p.value.length<=60) ||
          (typeof p.value?.key==='string' && p.value.key && typeof p.value.name==='string' &&
           p.value.name.trim() && p.value.name.length<=60 && typeof p.value.removed==='boolean')))
        if(!equal(other,p.before)&&!equal(other,p.value)) clash(index,p,null,other,p.value)
        data.relationshipOptions={...data.relationshipOptions,[p.id]:p.value}
        continue
      }
      if (p.type === 'relationship') {
        const v=p.value, other=data.relationships?.[p.id]??null
        check(v.id===p.id && validDate(v.date) && Array.isArray(v.history) &&
          ['circle','timeline','stay','thanks','shared','review'].includes(v.kind))
        if(!equal(other,p.before)&&!equal(other,v)) clash(index,p,null,other,v)
        data.relationships={...data.relationships,[p.id]:v}
        continue
      }
      if (p.type === 'values') {
        const v=p.value
        check(v.id===p.id && validDate(v.date) && validDate(v.updated) &&
          ['value','annotation','review','principle'].includes(v.kind) &&
          typeof v.title==='string' && Array.isArray(v.history) && Array.isArray(v.refs))
        const library=data.valuesLibrary||{}
        const other=library[p.id]??null
        // A sixth concurrent selection requires a fresh choice after sync.
        if(v.core && Object.values(library).filter(x=>x.id!==p.id && x.core).length>=5) {
          clash(index,p,'id','Five core values already selected',v)
          continue
        }
        if(!equal(other,p.before)&&!equal(other,v)) clash(index,p,null,other,v)
        data.valuesLibrary={...library,[p.id]:v}
        continue
      }
      if (p.type === 'focus') {
        const keys=Object.keys(p.value)
        check(keys.length>=1 && (keys.length<=2 || (keys.length===3 && keys.every(k=>k.startsWith('day:')))) && keys.includes(p.id))
        for(const k of keys) {
          const v=p.value[k]
          check(/^(day|week):/.test(k) && validDate(k.split(':')[1]) && validDate(v.updated) &&
            Array.isArray(v.history) && Array.isArray(v.answers) && v.answers.every(a=>typeof a==='string') &&
            Array.isArray(v.items) && v.items.length<=3 && v.items.every(x=>typeof x.id==='string' &&
              typeof x.title==='string' && x.title.trim() && ['Unfinished','Partially completed','Completed','Released','Rescheduled'].includes(x.status)))
        }
        const other=Object.fromEntries(keys.map(k=>[k,data.focus?.[k]||null]))
        if(!equal(other,p.before)&&!equal(other,p.value)) clash(index,p,null,other,p.value)
        if(p.checkTactic){
          check(p.checkTactic.type==='tacticCheck')
          const result=project({data,pending:[p.checkTactic]})
          if(result.conflicts.length){
            clash(index,p,'id','Schedule changed',p.checkTactic.title,{goalLinkError:'Review the changed tactic before saving.'})
            continue
          }
          data.twelveWeekPlans=result.data.twelveWeekPlans
        }
        data.focus={...data.focus,...p.value}
        continue
      }
      if (p.type === 'yearActivity') {
        const v=p.value, activities={...data.yearActivities}, other=activities[p.id]??null
        check(/^activity-[a-f0-9]{32}$/.test(p.id) && (v===null || (v.id===p.id &&
          typeof v.title==='string' && v.title.trim() && v.title.length<=120 &&
          typeof v.area==='string' && v.area.trim() && validDate(v.start) && validDate(v.end) && v.start<=v.end)))
        if (!equal(other,p.before) && !equal(other,v)) clash(index,p,null,other,v)
        if (v===null) delete activities[p.id]
        else activities[p.id]=v
        data.yearActivities=activities
        continue
      }
      if (p.type === 'dashboardSetting') {
        const v = p.value
        if (p.id.startsWith('focus:')) {
          check(validDate(p.id.slice(6)) && validDate(v.date) && Array.isArray(v.history) &&
            Array.isArray(v.items) && v.items.length<=3 && v.items.every(x=>typeof x==='string'))
        } else if(p.id==='lifeWeeks'){
          if ('dated' in v) check(Array.isArray(v.dated) && v.dated.every(e =>
            validDate(e.date) && typeof e.title==='string' && e.title.trim() && e.title.length<=200 &&
            typeof e.id==='string' && typeof e.area==='string'))
          check((v.birth===''||validDate(v.birth)) && Array.isArray(v.colors) && v.colors.length<=4680 &&
            v.colors.every(c=>typeof c==='string' && (c===''||/^#[0-9a-f]{6}$/i.test(c))) &&
            v.events && !Array.isArray(v.events) && typeof v.events==='object' &&
            Object.entries(v.events).every(([k,t])=>/^(0|[1-9]\d*)$/.test(k) && +k<4680 && typeof t==='string' && t.length<=2000))
        } else check(p.id.startsWith('defer:') && (v.until==='' || validDate(v.until)))
        const other = data.dashboardSettings?.[p.id] ?? null
        if (!equal(other,p.before) && !equal(other,v)) clash(index,p,null,other,v)
        data.dashboardSettings = {...data.dashboardSettings,[p.id]:v}
        continue
      }
      if (p.type === 'deleteGoal') {
        check(/^goal-[a-f0-9]+$/.test(p.id) && typeof p.before?.title === 'string')
        const other = data.goals?.[p.id]
        if (!other) continue // A repeated deletion is already complete.
        if (!equal(other,p.before)) {
          // Only the version shown in the confirmation can be deleted.
          clash(index,p,'id',other,p.before)
          continue
        }
        if (Object.values(data.goals).some(g=>g?.parentGoal===p.id)) {
          clash(index,p,'id',other,p.before,{goalLinkError:'Another goal still links to this one. Move or unlink its children before deleting it.'})
          continue
        }
        data.goals = {...data.goals}
        delete data.goals[p.id]
        // Keep only the ID so a delayed offline create cannot bring it back.
        data.deletedGoalIds = {...data.deletedGoalIds,[p.id]:true}
        continue
      }
      if (p.type === 'finalReview') {
        const v=p.value, other=data.finalReviews?.[p.id]??null
        check(/^cycle-[a-f0-9]{32}$/.test(p.id) &&
          ['accomplished','learned','next'].every(k=>typeof v[k]==='string') &&
          v.outcomes && typeof v.outcomes==='object' && !Array.isArray(v.outcomes) &&
          Object.values(v.outcomes).every(x=>['yes','partial','no'].includes(x)))
        if (!equal(other,p.before) && !equal(other,v)) clash(index,p,null,other,v)
        data.finalReviews={...data.finalReviews,[p.id]:v}
        continue
      }
      if (p.type === 'cycleReview') {
        const v=p.value, other=data.cycleReviews?.[p.id]??null
        check(/^cycle-[a-f0-9]{32}:([1-9]|1[0-2])$/.test(p.id) &&
          ['wins','obstacles','adjustment'].every(k=>typeof v[k]==='string'))
        if (!equal(other,p.before) && !equal(other,v)) clash(index,p,null,other,v)
        data.cycleReviews={...data.cycleReviews,[p.id]:v}
        continue
      }
      if (p.type === 'tacticCheck') {
        // Apply just one check to the latest plan, including after an offline restart.
        const plans=data.twelveWeekPlans||{}, plan=splitTactics(plans[p.id])
        check(/^cycle-[a-f0-9]{32}$/.test(p.id) && Number.isInteger(p.week) && p.week>=1 && p.week<=12 &&
          typeof p.tactic==='string' && typeof p.done==='boolean')
        const goal=plan?.goals.find(g=>g.tactics.some(t=>t.id===p.tactic))
        const tactic=goal?.tactics.find(t=>t.id===p.tactic)
        if(!tactic?.weeks.includes(p.week) || plan.start!==p.start){
          clash(index,p,'id','Schedule changed',p.title,{goalLinkError:'This tactic was removed or rescheduled. Review the synced plan.'})
          continue
        }
        const weeks=new Set(tactic.completedWeeks||[])
        if(p.done)weeks.add(p.week)
        else weeks.delete(p.week)
        const updated={...tactic,completedWeeks:[...weeks].sort((a,b)=>a-b)}
        const changed={...goal,tactics:goal.tactics.map(t=>t===tactic?updated:t)}
        data.twelveWeekPlans={...plans,[p.id]:{...plan,goals:plan.goals.map(g=>g===goal?changed:g)}}
        continue
      }
      if (p.type === 'twelveWeekPlan') {
        const v=p.value, plans=data.twelveWeekPlans||{}, other=plans[p.id]??null
        const text=x=>typeof x==='string' && x.trim()
        const ids=new Set()
        const unique=x=>text(x.id) && !ids.has(x.id) && ids.add(x.id)
        check(/^cycle-[a-f0-9]{32}$/.test(p.id) && v.id===p.id && validDate(v.start) &&
          Array.isArray(v.goals) && v.goals.every(g=>unique(g) && text(g.title) &&
            Array.isArray(g.tactics) && g.tactics.every(t=>unique(t) && text(t.title) &&
              ['once','weekly','multiple','daily'].includes(t.frequency) &&
              (t.frequency!=='multiple' || Number.isInteger(t.count) && t.count>=2) &&
              Array.isArray(t.weeks) && t.weeks.length && new Set(t.weeks).size===t.weeks.length &&
              t.weeks.every(w=>Number.isInteger(w) && w>=1 && w<=12) &&
              (t.completedWeeks===undefined || (Array.isArray(t.completedWeeks) &&
                t.completedWeeks.every(w=>t.weeks.includes(w)) && new Set(t.completedWeeks).size===t.completedWeeks.length)) &&
              (t.frequency!=='once' || t.weeks.length===1))))
        if (cycleOverlap(plans,v)) {
          clash(index,p,'id',other,v,{goalLinkError:'Another plan overlaps these dates. Review the synced plans and choose a different start date.'})
          continue
        }
        if (!equal(splitTactics(other),p.before) && !equal(other,p.before) && !equal(other,v)) clash(index,p,null,other,v)
        data.twelveWeekPlans={...plans,[p.id]:v}
        continue
      }
      if (p.type === 'vision36') {
        const v = p.value, other = data.vision36 ?? null
        check(p.id === 'vision36' && typeof v.title === 'string' && v.title.trim() &&
          validDate(v.targetMonth+'-01') && validDate(v.changed) && Array.isArray(v.history))
        if (!equal(other,p.before) && !equal(other,v)) clash(index,p,null,other,v)
        data.vision36 = v
        continue
      }
      if (p.type === 'goal') {
        check(/^(vision|goal-[a-f0-9]+)$/.test(p.id) && typeof p.value.title === 'string' &&
          Array.isArray(p.value.history) && Array.isArray(p.value.linkedIds))
        const other = data.goals?.[p.id] ?? null
        if (data.deletedGoalIds?.[p.id]) {
          // A lost response may also replay earlier edits in the same deletion batch.
          if (!cache.pending.slice(index+1).some(op=>op.type==='deleteGoal' && op.id===p.id))
            clash(index,p,'id',null,p.value)
          continue
        }
        // Revalidate against the projected graph on every rebase. Reject just
        // the unsafe edit, never invalidate a whole journal from an older client.
        if ((other?.parentGoal !== p.value.parentGoal || other?.horizon !== p.value.horizon) &&
            !canSetGoalHierarchy(data.goals,p.id,p.value.horizon,p.value.parentGoal)) {
          clash(index,p,'id',other,p.value,{goalLinkError:'This goal link is unavailable or conflicts with another goal’s time frame. Review the hierarchy before editing again.'})
          continue
        }
        if (!equal(other,p.before) && !equal(other,p.value)) clash(index,p,null,other,p.value)
        data.goals = {...data.goals,[p.id]:p.value}
        continue
      }
      if (p.type === 'commitment') {
        projectCommitment(data, p, other => clash(index,p,null,other,p.value))
        continue
      }
      if (p.type === 'priorities') {
        check(validTargets(p.targets))
        const other = data.balanceTargets ?? {}
        if (!equal(other,p.before) && !equal(other,p.targets)) clash(index,p,null,other,p.targets)
        if (validDate(p.date) && !equal(other,p.targets))
          data.balanceHistory = [...(data.balanceHistory||[]),{date:p.date,targets:p.targets}]
        data.balanceTargets = p.targets
        continue
      }
      if (p.type === 'reflection') {
        const other = data.reflections[p.id] ?? null
        if (other !== p.before && other !== p.text) clash(index, p, null, other, p.text)
        data.reflections[p.id] = p.text
        continue
      }
      // A draft from before a merge may arrive from an offline device.
      // Compare both sides using the chosen names, without touching unedited fields.
      const normalize = (value) =>
        data.peopleAliases?.length && value != null ? people.normalize(data, value) : value
      const fields = Object.hasOwn(p.fields, 'people')
        ? { ...p.fields, people: normalize(p.fields.people) }
        : p.fields
      const pos = lookup.get(p.id)
      if (p.type === 'create') {
        if (pos === undefined) {
          lookup.set(p.id, data.events.length)
          data.events.push(fields)
        } else if (!equal(fields, data.events[pos])) clash(index, p, 'id', data.events[pos], fields)
      } else {
        check(p.type === 'event' && pos !== undefined)
        const row = data.events[pos]
        for (const [field, value] of Object.entries(fields)) {
          check(knownFields.includes(field))
          const other = row[field] ?? null
          const before = field === 'people' ? normalize(p.before[field]) : p.before[field]
          if (!equal(other, before) && !equal(other, value)) clash(index, p, field, other, value)
        }
        data.events[pos] = { ...row, ...fields }
      }
    }
    return { data, conflicts }
  }
  function resolve(cache, index, useLocal) {
    const conflict = project(cache).conflicts[index]
    check(conflict)
    const queue = cache.pending.map((p) => ({ ...p }))
    const p = queue[conflict.index],
      key = conflict.field
    if (key === null) {
      if (useLocal) p.before = conflict.other
      else queue.splice(conflict.index, 1)
    } else if (key === 'id') {
      check(!useLocal)
      queue.splice(conflict.index, 1)
    } else if (useLocal) {
      p.before = { ...p.before, [key]: conflict.other }
    } else {
      p.fields = { ...p.fields }
      delete p.fields[key]
      if (!Object.keys(p.fields).length) queue.splice(conflict.index, 1)
    }
    return { ...cache, pending: queue }
  }
  function rebase(cache, remote, ack = 0) {
    validate(remote)
    check(remote.revision >= cache.revision)
    if (remote.revision === cache.revision) check(equal(remote.data, cache.data))
    const newIDs = new Set(remote.data.events.map((e) => e.id))
    check(cache.data.events.every((e) => newIDs.has(e.id)))
    const next = { revision: remote.revision, data: remote.data, pending: cache.pending.slice(ack) }
    if (!next.pending.length) return next
    if (!ack) {
      const prior = project(cache)
      if (!prior.conflicts.length && equal(prior.data, remote.data)) return { ...next, pending: [] }
    }
    const view = project(next)
    // An acknowledged write may have reached the server even when the device
    // lost its connection before seeing the response.
    if (!view.conflicts.length && equal(view.data, next.data)) next.pending = []
    return next
  }
  // Publish a reviewed bulk edit as one compare-and-swap. Never reapply it
  // to a journal the user hasn't reviewed, or queue an unconfirmed bulk edit.
  async function publishReviewed(cache, revision, data, push, accept) {
    if (cache.pending.length) throw new Error('Sync pending edits before merging people.')
    const stale = 'Your journal changed. Review the latest memories before confirming again.'
    if (cache.revision !== revision) throw new Error(stale)
    const answer = await push({ revision, data })
    if (answer.status === 409) {
      await accept(answer)
      if (equal(data, answer.data)) return // server saved it but the first reply was lost
      throw new Error(stale)
    }
    if (answer.status !== 200 || answer.revision !== revision + 1 || !equal(data, answer.data))
      throw new Error('Couldn’t confirm the update. Sync and check People before trying again.')
    await accept(answer)
  }
  async function stats(cache, nativeReceipt = false) {
    const view = project(cache).data
    const receipt = {
      revision: cache.revision,
      events: view.events.length,
      pending: cache.pending.length,
      visible: view.events.filter((e) => !hidden(e, view) && !e.archived).length,
    }
    // The native writer computes this digest from the actual persisted IDs.
    if (!nativeReceipt && globalThis.crypto?.subtle) {
      const ids = view.events.map((e) => e.id).sort()
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(ids)))
      receipt.idsSha256 = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
    }
    return receipt
  }
  class Replica {
    constructor(bridge, onChange = () => {}) {
      this.call = bridge
      this.changed = onChange
      this.tail = Promise.resolve()
      this.cache = initial()
      this.ready = false
      this.paired = false
      this.retryDelay = 2
      this.retryTimer = null
      this.mode = 'Opening journal'
      this.busy = null
    }
    get view() {
      return project(this.cache)
    }
    async load() {
      const { cache, paired, drafts, background } = await this.call({ op: 'read' })
      this.background = background
      this.drafts = drafts
      if (!this.ready && cache) {
        validate(cache)
        check(Array.isArray(cache.pending))
        project(cache)
        this.cache = cache
      }
      this.paired = paired === true
      this.ready = true
      this.mode = this.paired ? 'Checking for changes' : 'Connect this device'
    }
    // Serialize local commits. No disk save waits for a network round trip.
    commit(update, deferRender = false) {
      const work = this.tail.then(async () => {
        const next = update(this.cache)
        if (!next || equal(next, this.cache)) return
        const receipt = await stats(next, deferRender && globalThis.lifeFastCache === true)
        const saved = await this.call({ op: 'write', cache: { ...next, stats: receipt } })
        check(saved?.ok)
        this.cache = next
        // Allow a discrete media edit to start its upload before laying out
        // the month. The pending operation is already durable here.
        if (deferRender) setTimeout(() => { if (this.cache === next) this.changed() },0)
        else this.changed()
      })
      this.tail = work.catch(() => {})
      return work
    }
    resume() {
      // Serialize adoption with local commits. Keep the current editor and drafts.
      const task = this.tail.then(async () => {
        const result = await this.call({ op: 'resume' })
        this.background = result?.background
        const next = result?.cache
        if (!next || next.revision <= this.cache.revision) return
        validate(next)
        project(next)
        this.cache = next
        this.mode = 'Checking for changes'
        this.changed()
      })
      this.tail = task.catch(() => {})
      return this.tail.then(() => this.sync())
    }
    enqueue(p, deferRender = false) {
      check(this.ready && this.cache.revision > 0)
      return this.commit((c) => ({ ...c, pending: [...c.pending, p] }), deferRender)
    }
    choose(index, local) {
      return this.commit((c) => resolve(c, index, local))
    }
    async applyReviewed(revision, data) {
      if (this.busy) await this.busy
      await this.tail
      if (this.busy || !this.paired) throw new Error('Finish syncing this device and try again.')
      const operation = publishReviewed(
        this.cache,
        revision,
        data,
        async (payload) => {
          const answer = await this.call({ op: 'push', ...payload })
          if (![200, 409].includes(answer.status)) this.failed(answer)
          return answer
        },
        async (answer) => {
          await this.commit((c) => rebase(c, answer))
          this.serverRevision = this.cache.revision
          this.mode = 'Up to date'
          this.lastSync = Date.now()
          await this.onVerified?.()
        },
      )
      this.busy = operation.catch(() => {})
      try {
        await operation
      } finally {
        this.busy = null
        if (this.again) {
          this.again = false
          this.sync()
        }
      }
    }
    sync(pushFirst = false, received = null) {
      if (!this.busy) {
        clearTimeout(this.retryTimer)
        this.retryTimer = null
        this.busy = this.exchange(pushFirst, received)
          .then(() => {
            if (this.retryTimer === null) this.retryDelay = 2
          })
          .catch(() => {
            this.mode = 'Sync interrupted'
          })
          .finally(() => {
            this.busy = null
            this.changed()
            if (this.again) {
              this.again = false
              this.sync()
            }
          })
      } else this.again = true
      return this.busy
    }
    failed(r) {
      // Retry a complete exchange, never replay a possibly accepted upload.
      const transient = [408, 500, 502, 503, 504].includes(r.status) ||
        (r.status === 0 && r.error === 'offline')
      if (transient && this.paired) {
        const seconds = this.retryDelay
        this.mode = 'Sync delayed · retrying in ' + seconds + 's'
        this.retryDelay = Math.min(seconds * 2, 30)
        clearTimeout(this.retryTimer)
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null
          if (this.paired && !this.busy && !globalThis.document?.hidden) this.sync()
        }, seconds * 1000)
        return
      }
      if (r.status === 401 || r.status === 403) {
        this.paired = false
        this.mode = 'Reconnect this device'
      } else if (r.status === 413) this.mode = 'Journal exceeds sync limit'
      else if (r.status === 422) this.mode = 'Sync paused to protect existing records'
      else this.mode = r.status === 0 ? 'Offline' : 'Sync unavailable'
    }
    async exchange(pushFirst, received) {
      if (!this.ready || !this.paired) await this.load()
      if (!this.paired) return
      this.mode = 'Syncing…'
      // Fresh local edits can use the server's atomic revision check.
      // A stale write returns the current snapshot for the same rebase below.
      // Recovery and retry always pull first, including after a lost response.
      if (!(pushFirst && this.cache.pending.length && this.cache.revision === this.serverRevision &&
            this.lastSync && !this.view.conflicts.length)) {
        const remote = received || await this.call({ op: 'pull' })
        if (remote.status !== 200) return this.failed(remote)
        if (remote.data === null) {
          this.mode = 'Waiting for the first transfer'
          return
        }
        this.serverRevision = remote.revision
        await this.commit((c) => rebase(c, remote))
      }
      for (let i = 0; i < 5; i++) {
        await this.tail
        const cache = this.cache
        const { data, conflicts } = project(cache)
        if (conflicts.length) {
          this.mode = 'Review overlapping edits'
          return
        }
        if (!cache.pending.length) {
          this.serverRevision = this.cache.revision
          this.mode = 'Up to date'
          this.lastSync = Date.now()
          await this.onVerified?.()
          return
        }
        const answer = await this.call({ op: 'push', revision: cache.revision, data })
        if (answer.status === 409) {
          this.serverRevision = answer.revision
          await this.commit((c) => rebase(c, answer))
          continue
        }
        if (answer.status !== 200) return this.failed(answer)
        check(answer.revision === cache.revision + 1 && equal(data, answer.data))
        await this.commit((c) => rebase(c, answer, cache.pending.length))
      }
      this.mode = 'Retrying changes'
    }
  }
  return {
    Replica,splitTactics,
    entryTags, publishReviewed, dailyPrompts, bulletNotes, reviewPrompt, styledReview, reviewRows, periodPrompt, answerHTML, reflectionHTML, lessonText, withoutDailyLesson, dailyText, focusPlanRef,
    patch,
    reflection,
    priorities,
    cycleOverlap, goalHorizons, goalPath, canParentGoal, canSetGoalHierarchy,
    commitment, validPlan, frequencies, commitmentStates,
    validTargets,
    project,
    rebase,
    resolve,
    validate,
    initial,
    equal,
    validDate,
    isYearly,
    hidden,
  }
})()
if (typeof module !== 'undefined') module.exports = Journal
