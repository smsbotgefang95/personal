/* Generated from ios/LifeEvents/Web by scripts/build-life-timeline.cjs. */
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
    'What am I grateful for?','What did I learn?','What would I do differently tomorrow?','What was the best moment?','What did I accomplish?','What made me happy?','Did my time go where I wanted it to?','What do I want to remember?']
  const steps=['What mattered today that I hadn’t planned?','What got in the way of my intentions?',
    'What brought me closer to my ideal life?','What took me further away?','What small adjustment could I try tomorrow?']
  const ahead=['What should I continue?','What should I change?','What should I stop doing?','What deserves more attention?']
  const dailyPrompts={morning,evening,steps,ahead}
  const dailyQuestions=[...evening,...steps]
  const reviewEmoji = [
    '🌟','🧗','🎯','🙏','💡','🌱','✨','🏆','😊','⏳','📌',
    '🎁','🚧','🧭','↩️','🔧'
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
    Mood:'😊',Energy:'⚡','Life areas':'🧭',
    Pride:'🏆',Joy:'😊','Self-knowledge':'🪞',Habits:'🔄',Direction:'🧭',
    Milestones:'🏆',Relationships:'🤝',Growth:'🌱'
  }
  function periodPrompt(kind, label, question, escape) {
    if (!styledReview(kind)) return escape(question)
    return reviewPrompt(question, escape, periodIcons[label])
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
        if (!answering || !line.trim() || /^\s*(?:•|[-*]\s|\d+[.)]\s)/.test(line)) return line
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
    'linkedIds', 'appleResources', 'journalFiles', 'journalPlace',
    'sourceColumn', 'entryTags',
    'title',
    'notes',
    'people',
    'lesson',
    'action',
    'bookmarked',
    'mood', 'energy', 'decision', 'reason', 'expected', 'reviewDate', 'actual', 'again', 'actionStatus', 'reviewStatus',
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
  const goalHorizons = Object.freeze(['Five years','Three years','Annual','Quarterly','Monthly','Weekly','Daily'])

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
        check(keys.length>=1 && keys.length<=2 && keys.includes(p.id))
        for(const k of keys) {
          const v=p.value[k]
          check(/^(day|week):/.test(k) && validDate(k.split(':')[1]) && validDate(v.updated) &&
            Array.isArray(v.history) && Array.isArray(v.answers) && v.answers.every(a=>typeof a==='string') &&
            Array.isArray(v.items) && v.items.length<=3 && v.items.every(x=>typeof x.id==='string' &&
              typeof x.title==='string' && x.title.trim() && ['Unfinished','Partially completed','Completed','Released','Rescheduled'].includes(x.status)))
        }
        const other=Object.fromEntries(keys.map(k=>[k,data.focus?.[k]||null]))
        if(!equal(other,p.before)&&!equal(other,p.value)) clash(index,p,null,other,p.value)
        data.focus={...data.focus,...p.value}
        continue
      }
      if (p.type === 'dashboardSetting') {
        const v = p.value
        if (p.id.startsWith('focus:')) {
          check(validDate(p.id.slice(6)) && validDate(v.date) && Array.isArray(v.history) &&
            Array.isArray(v.items) && v.items.length<=3 && v.items.every(x=>typeof x==='string'))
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
  async function stats(cache) {
    const view = project(cache).data
    const ids = view.events.map((e) => e.id).sort()
    const receipt = {
      revision: cache.revision,
      events: ids.length,
      pending: cache.pending.length,
      visible: view.events.filter((e) => !hidden(e, view) && !e.archived).length,
    }
    if (globalThis.crypto?.subtle) {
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
    commit(update) {
      const work = this.tail.then(async () => {
        const next = update(this.cache)
        if (!next || equal(next, this.cache)) return
        const receipt = await stats(next)
        const saved = await this.call({ op: 'write', cache: { ...next, stats: receipt } })
        check(saved?.ok)
        this.cache = next
        this.changed()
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
    enqueue(p) {
      check(this.ready && this.cache.revision > 0)
      return this.commit((c) => ({ ...c, pending: [...c.pending, p] }))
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
    sync() {
      if (!this.busy) {
        clearTimeout(this.retryTimer)
        this.retryTimer = null
        this.busy = this.exchange()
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
    async exchange() {
      if (!this.ready || !this.paired) await this.load()
      if (!this.paired) return
      this.mode = 'Syncing…'
      const remote = await this.call({ op: 'pull' })
      if (remote.status !== 200) return this.failed(remote)
      if (remote.data === null) {
        this.mode = 'Waiting for the first transfer'
        return
      }
      this.serverRevision = remote.revision
      await this.commit((c) => rebase(c, remote))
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
    Replica,
    entryTags, publishReviewed, dailyPrompts, bulletNotes, reviewPrompt, styledReview, periodPrompt, answerHTML, reflectionHTML, lessonText, withoutDailyLesson, dailyText, focusPlanRef,
    patch,
    reflection,
    priorities,
    goalHorizons, goalPath, canParentGoal, canSetGoalHierarchy,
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

;
'use strict'
function paint(canvas, season = 'fall', small = false) {
  const app = document.getElementById('le-journal')
  const ctx = canvas.getContext('2d')
  const night =
    getComputedStyle(app).getPropertyValue('color-scheme').trim() === 'dark' ||
    (getComputedStyle(app).getPropertyValue('color-scheme').includes('light') &&
      getComputedStyle(app).getPropertyValue('color-scheme').includes('dark') &&
      matchMedia('(prefers-color-scheme: dark)').matches)
  const spring = season === 'spring',
    winter = season === 'winter',
    summer = season === 'summer',
    warm = !spring && !winter && !summer
  const ratio = Math.min(6.65, Math.max(1.85, canvas.clientWidth / Math.max(canvas.clientHeight, 1)))
  const W = small ? 480 : Math.round(ratio * 160),
    H = small ? 248 : 160
  canvas.width = W * 2
  canvas.height = H * 2
  const mobile = ratio < 4.15
  const scale = small ? 1.46 : mobile ? Math.min(1.05, ratio * 0.28) : Math.min(1, ratio / 6.15)
  ctx.setTransform(
    2 * scale,
    0,
    0,
    2 * scale,
    2 * (W - (small ? 866 : mobile ? 953 : 1024) * scale),
    2 * (H - 160 * scale),
  )
  let seed = warm ? 74 : spring ? 868 : winter ? 341 : 460
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
  function fill(col) {
    ctx.fillStyle = col
    ctx.fill()
  }
  function dot(x, y, a, b, col, angle = 0) {
    ctx.beginPath()
    ctx.ellipse(x, y, a, b, angle, 0, 6.284)
    fill(col)
  }
  function rect(x, y, w, h, c) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  function path(pts, c) {
    ctx.beginPath()
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
    fill(c)
  }
  function grad(y, y2, colors) {
    const g = ctx.createLinearGradient(0, y, 0, y2)
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
    return g
  }
  const sky = night
    ? ['#182b44', '#495e74', '#c17c70', '#ffb06d']
    : winter
      ? ['#a6cbc9', '#c3d9d7', '#f7e4d0', '#fae7c8']
      : warm
        ? ['#f3cdb0', '#ffdfb3', '#ffe5bb', '#ffdfac']
        : ['#a4ccce', '#c6dbcd', '#ffe3b6', '#ffdaab']
  rect(-500, -180, 1800, 430, grad(-12, 91, sky))
  const sx = small || !mobile ? 705 : 779,
    sy = small || !mobile ? 49 : 22
  const light = ctx.createRadialGradient(sx, sy, 7, sx, sy, 158)
  light.addColorStop(0, night ? '#fdc1978a' : '#fff5beee')
  light.addColorStop(1, '#fff3b400')
  rect(sx - 160, sy - 160, 320, 320, light)
  if (night)
    for (let j = 0; j < 90; j++) dot(320 + rand() * 710, rand() * 54 - 15, rand() * 0.8, 0.55, '#fffae4b0')
  for (let j = 0; j < 27; j++) {
    let x = 220 + rand() * 860,
      y = rand() * 68 - 13
    for (let i = 0; i < 16; i++)
      dot(
        x + rand() * 72,
        y + rand() * 5,
        rand() * 44,
        rand() * 1.35 + 0.15,
        night ? '#eedfc512' : '#fff8d934',
      )
  }
  dot(sx, sy, 20, 20, night ? '#ffe4b3' : '#fffddf')
  const layers = night
    ? ['#98696a', '#805a60', '#524855', '#344553', '#20333c', '#182c36']
    : winter
      ? ['#d3bba8', '#c5aea1', '#97a6a3', '#728f8d', '#3d6568', '#294e52']
      : warm
        ? ['#edb086', '#dd956d', '#bd755a', '#808063', '#486b5e', '#28524e']
        : ['#daa78b', '#c09e7c', '#939974', '#68836b', '#427164', '#2d574b']
  function ridge(points, color, rough = 1.4, flat = 132) {
    const list = []
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, y0] = points[i],
        [x1, y1] = points[i + 1]
      for (let x = x0; x < x1; x += 1.35) {
        const f = (x - x0) / (x1 - x0)
        list.push([
          x,
          y0 +
            (y1 - y0) * f +
            rough *
              (rand() -
                0.5 +
                Math.sin(x * 0.17) / 3 +
                Math.sin(x * 0.052) * 0.66 +
                Math.cos(x * 0.412) * 0.15),
        ])
      }
    }
    path([...list, [1120, flat], [-100, flat]], color)
    return list
  }
  ridge(
    [
      [-100, 18],
      [359, 48],
      [478, 31],
      [505, 41],
      [537, 37],
      [616, 59],
      [637, 52],
      [660, 57],
      [696, 69],
      [763, 45],
      [783, 50],
      [840, 23],
      [895, 47],
      [1010, 20],
      [1120, 28],
    ],
    layers[0],
    1.9,
  )
  ridge(
    [
      [-100, 20],
      [390, 21],
      [472, 43],
      [502, 40],
      [577, 59],
      [605, 56],
      [667, 75],
      [750, 62],
      [805, 53],
      [846, 62],
      [871, 49],
      [911, 43],
      [958, 22],
      [1120, 10],
    ],
    layers[1],
    2,
  )
  ridge(
    [
      [-100, 19],
      [360, 41],
      [451, 59],
      [534, 53],
      [579, 63],
      [598, 71],
      [692, 85],
      [752, 65],
      [804, 74],
      [853, 55],
      [892, 52],
      [969, 27],
      [1120, 0],
    ],
    layers[2],
    1.6,
  )
  function pine(x, y, h, c) {
    const w = h * (0.126 + 0.085 * rand())
    rect(x - h * 0.015, y - h * 0.94, h * 0.03, h * 0.96, c)
    let left = [],
      right = []
    for (let i = 0; i < 17; i++) {
      let m = i / 17,
        t = y - h + h * m * 0.9,
        br = w * (0.19 + m * 0.84)
      for (const [line, sign] of [
        [left, -1],
        [right, 1],
      ]) {
        line.push(
          [x + br * sign * rand() * 0.54, t],
          [x + br * sign * (0.65 + rand() * 0.6), t + h * 0.08 * rand()],
          [x + br * sign * 0.69, t + h * 0.03],
        )
      }
    }
    path([[x, y - h], ...left, ...right.reverse()], c)
  }
  const l3 = ridge(
    [
      [-100, 21],
      [380, 25],
      [475, 63],
      [520, 62],
      [557, 75],
      [584, 76],
      [629, 84],
      [668, 89],
      [748, 83],
      [785, 82],
      [828, 72],
      [864, 71],
      [909, 50],
      [944, 54],
      [1003, 26],
      [1120, 21],
    ],
    layers[3],
    2.2,
  )
  for (const [x, y] of l3) if (rand() < 0.85) pine(x, y + 2, rand() * 6 + 1, layers[3])
  const l4 = ridge(
    [
      [-100, 17],
      [356, 44],
      [460, 63],
      [535, 76],
      [604, 94],
      [686, 99],
      [756, 91],
      [818, 87],
      [882, 67],
      [946, 50],
      [1052, 36],
      [1120, 31],
    ],
    layers[4],
    1.4,
  )
  for (const [x, y] of l4) if (rand() < 0.64) pine(x, y + 1, rand() * 10 + 1, layers[4])
  rect(
    -50,
    95,
    1200,
    120,
    grad(
      94,
      172,
      night ? ['#c6997d', '#796364', '#394759', '#233d4c'] : ['#fee0ae', '#ecc490', '#97ada1', '#33716e'],
    ),
  )
  for (let i = 0; i < 770; i++) {
    let x = 240 + rand() * 830,
      y = 96 + rand() * 65
    rect(x, y, 1 + rand() * (y - 88) * 0.51, rand() * 0.85, rand() < 0.51 ? '#fffbc452' : '#164d5329')
  }
  for (let j = 0; j < 100; j++) {
    let y = rand() * 62
    rect(
      sx + (rand() - 0.5) * (y + 26) - 5,
      95 + y,
      1 + rand() * 20,
      rand() * 0.95,
      night ? '#fbd4a39c' : '#fffbcbce',
    )
  }
  function bank(points, c, bottom) {
    path([...points, [points.at(-1)[0], bottom], [points[0][0], bottom]], c)
    for (let i = 0; i < points.length - 1; i++) {
      const [x, y] = points[i],
        [X, Y] = points[i + 1]
      for (let j = x; j < X; j += 1 + rand() * 3)
        pine(j, y + ((Y - y) * (j - x)) / (X - x) + 2, 2 + rand() * (bottom - y) * 0.9, c)
    }
  }
  bank(
    [
      [120, 44],
      [415, 59],
      [493, 85],
      [574, 101],
      [627, 105],
      [637, 107],
    ],
    layers[4],
    107,
  )
  bank(
    [
      [760, 104],
      [813, 97],
      [875, 86],
      [975, 69],
      [1110, 45],
    ],
    layers[4],
    104,
  )
  for (let i = 0; i < 150; i++) {
    const x = rand() < 0.5 ? 370 + rand() * 250 : 779 + rand() * 259
    rect(x, 106 + rand() * 14, rand() * 24, rand() * 0.88, night ? '#1e374368' : '#366c5d57')
  }
  const deep = night ? '#102630' : '#1e4946'
  bank(
    [
      [135, 40],
      [339, 68],
      [395, 89],
      [450, 105],
      [520, 117],
      [568, 121],
      [578, 125],
    ],
    layers[5],
    126,
  )
  bank(
    [
      [796, 124],
      [846, 115],
      [915, 95],
      [985, 64],
      [1120, 54],
    ],
    layers[5],
    125,
  )
  function maple(x, y, r, color, shine) {
    path(
      [
        [x - 1, y],
        [x + r * 0.08, y - r * 2.2],
        [x + 1.9, y],
      ],
      deep,
    )
    for (let j = 0; j < 27; j++) {
      const a = rand() * 6.284,
        d = Math.sqrt(rand()) * 0.74 * r,
        xx = x + d * Math.cos(a),
        yy = y - r * 1.51 + d * 1.1 * Math.sin(a)
      dot(xx, yy, r * 0.41, r * 0.4, color)
      for (let k = 0; k < 7; k++)
        dot(
          xx + (rand() - 0.5) * r * 0.9,
          yy + (rand() - 0.5) * r * 0.9,
          r * 0.15,
          r * 0.17,
          k < 4 && yy < y - r * 1.53 ? shine : color,
        )
    }
  }
  const leaves = night
    ? ['#774238', '#a35340', '#b36642', '#e29355']
    : warm
      ? ['#a4472c', '#ce632f', '#e68b34', '#f5b44b']
      : winter
        ? ['#628586', '#8dacaa', '#acc3bd', '#f2ece2']
        : spring
          ? ['#5c813f', '#91a05a', '#d08c79', '#fbd2b6']
          : ['#386448', '#5a863f', '#80a658', '#a1b85a']
  for (let i = 0; i < 17; i++)
    maple(858 + rand() * 163, 120 + rand() * 8, rand() * 16 + 5, ...leaves.slice(rand() > 0.5 ? 0 : 2))
  // A cottage on the shore
  rect(846, 106, 26, 12, night ? '#724032' : '#bc6037')
  path(
    [
      [872, 106],
      [880, 96],
      [889, 106],
      [889, 118],
      [872, 118],
    ],
    night ? '#b35f34' : '#ffce83',
  )
  path(
    [
      [841, 107],
      [850, 94],
      [881, 94],
      [872, 107],
    ],
    deep,
  )
  path(
    [
      [870, 107],
      [881, 93],
      [892, 107],
      [889, 107],
      [881, 97],
      [873, 107],
    ],
    deep,
  )
  rect(858, 90, 3, 9, deep)
  for (let j = 0; j < 3; j++) rect(849 + 7 * j, 110, 3, 4, '#ffe19a')
  rect(878, 106, 5, 6, '#fff5b2')
  rect(863, 113, 5, 5, '#3b3430')
  for (let i = 0; i < 45; i++)
    dot(860 + Math.sin(i / 10) * 4 + rand() * 4, 89 - i * 0.53, 1 + rand() * 3, rand() * 2, '#fff2cd1a')
  path(
    [
      [714, 161],
      [829, 128],
      [892, 117],
      [951, 93],
      [1036, 86],
      [1066, 183],
    ],
    deep,
  )
  path(
    [
      [106, 175],
      [119, 78],
      [421, 108],
      [541, 144],
      [654, 162],
    ],
    deep,
  )
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 16; i++) {
      const x = k ? 915 + rand() * 144 : 296 + rand() * 184
      pine(x, 151 + rand() * 30, 60 + rand() * 99, k ? deep : layers[5])
    }
  }
  for (let i = 0; i < 13; i++) {
    const x = 812 + rand() * 203
    const t = rand() < 0.65 ? 0 : 2
    maple(x, 184, 7 + rand() * 22, leaves[t], leaves[t + 1])
  }
  for (let j = 0; j < 8; j++)
    maple(376 + rand() * 133, 182, rand() * 21 + 10, ...leaves.slice(rand() > 0.4 ? 0 : 2))
  pine(914, 177, 99, deep)
  pine(894, 172, 85, deep)
  pine(953, 163, 133, deep)
  pine(465, 171, 92, deep)
  pine(496, 166, 66, deep)
  pine(537, 178, 47, deep)
  for (const [x, y, s] of mobile
    ? [
        [851, -9, 1.11],
        [822, 2, 0.76],
        [867, -22, 0.8],
        [882, -10, 0.74],
      ]
    : [
        [620, 27, 1.05],
        [599, 34, 0.72],
        [638, 18, 0.75],
        [657, 29, 0.54],
      ]) {
    ctx.strokeStyle = night ? '#322e35' : '#594233'
    ctx.lineWidth = 1.18 * s
    ctx.beginPath()
    ctx.moveTo(x - 7 * s, y - 2 * s)
    ctx.quadraticCurveTo(x - 2 * s, y - 2 * s, x, y + s * 2)
    ctx.quadraticCurveTo(x + s * 1.8, y - 3 * s, x + s * 6, y - 4 * s)
    ctx.stroke()
  }
  const grain = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < grain.data.length; i += 4) {
    const value = (rand() + rand() - 1) * 14
    grain.data[i] += value
    grain.data[i + 1] += value
    grain.data[i + 2] += value
  }
  ctx.putImageData(grain, 0, 0)
}

;
'use strict'
window.JournalEditor = function ({ esc, cover, areas, decorateArea, selected, tagAreas, story, period, text, today, mode, journal, draft, btn, draftLocation, seed, candidates, reflectionQuestions, reviewKinds, reviewEntries, quarterSnapshot }) {
  const raw = mode === 'new' ? null : draft?.base ?? story?.raw
  // Display the single editable lesson separately from any journal prose.
  // Untouched legacy entries retain their exact original representation.
  const dailyNotes = raw?.focusDate ? Journal.withoutDailyLesson(raw) : null
  const decision = raw?.decision || seed?.decision
  const review = draft?.reviewPeriod ?? raw?.reviewPeriod ?? seed?.reviewPeriod
  const linked = new Set(draft?.linkedIds ?? raw?.linkedIds ?? seed?.linkedIds ?? [])
  const guided = journal && reviewKinds.includes(review?.kind)
  const reviewTag = guided && mode==='new' && !raw ? review.kind+' Review' : ''
  const tagsForSave = input => Journal.entryTags(reviewTag ? reviewTag+', '+input : input).join(', ')
  const quarterly = review?.kind==='Quarterly' && journal
  const quarter = quarterly && !raw ? draft?.quarter ?? quarterSnapshot(review) : null
  function planningFields() {
    if (!quarter) return quarterly?'<p class="le-mini">The original quarterly reflection and plan stay in the saved review. Write another review to create a new plan.</p>':''
    const values = draft?.planning ?? {}
    const text = (key,label)=>`<label class="le-field">${esc(label)}<textarea name="${key}" rows="2">${esc(values[key]||'')}</textarea></label>`
    const checks = (name,items,label)=>items.length?`<fieldset><legend>${label}</legend>${items.map((x,i)=>
      `<label><input type="checkbox" name="${name}" value="${i}" ${values[name]?.includes(String(i))?'checked':''}><span>${esc(x.text||x.title)}</span></label>`).join('')}</fieldset>`:''
    return `<section class="le-form le-quarter-form"><h3>Plan for ${esc(quarter.next)}</h3>
      <p class="le-mini">Optional · Based on the review opened ${esc(quarter.recorded)}. Saving records a plan. It won’t change your goals, commitments or follow-up statuses.</p>
      ${[1,2,3].map(n=>text('priority'+n,'Priority '+n)).join('')}
      ${checks('focus',quarter.objectives,'Goals to focus on')}
      ${text('newGoals','Other goals')}
      ${checks('retain',quarter.records,'Commitments to focus on')}
      ${text('adjust','Commitments to establish or adjust')}
      ${text('milestones','Important milestones')}
      ${text('oneChange','One thing I’ll do differently')}
      ${checks('carry',quarter.pending,'Carry forward only the items I select')}
    </section>`
  }
  function readPlanning(controls) {
    const data = new FormData(controls.namedItem('notes').form)
    const values = {}
    for (const key of ['priority1','priority2','priority3','newGoals','adjust','milestones','oneChange'])
      values[key] = data.get(key)||''
    for (const key of ['focus','retain','carry']) values[key] = data.getAll(key)
    return values
  }
  function freezeQuarter(controls) {
    const values = readPlanning(controls)
    const chosen = (items,ids)=>items.filter((_,i)=>ids.includes(String(i)))
    const {pending,...saved} = quarter
    const plan = {
      priorities:[values.priority1,values.priority2,values.priority3].map(x=>x.trim()).filter(Boolean),
      goals:[...chosen(quarter.objectives,values.focus).map(g=>g.title),values.newGoals.trim()].filter(Boolean),
      commitments:[...chosen(quarter.records,values.retain).map(r=>r.title),values.adjust.trim()].filter(Boolean),
      milestones:values.milestones,change:values.oneChange,carry:chosen(pending,values.carry),
    }
    return {...saved,plan,reflection:controls.namedItem('notes').value,savedAt:new Date().toISOString()}
  }

  let promptIndex = seed?.promptIndex ?? draft?.promptIndex ?? 0
  function guidance() {
    if (!guided) return ''
    const list = reviewEntries(review)
    const questions = reflectionQuestions(review, list)
    return `<section class="le-look le-writing"><h3>${esc(review.kind)} review · ${esc(review.label)}</h3>
      <div class="le-row">${questions.map(([label],i) => `<button type="button" class="le-ghost" data-question="${i}" aria-pressed="${i===promptIndex}">${label}</button>`).join('')}</div>
      ${questions.map(([label,q],i) => `<p data-prompt="${i}" ${i===promptIndex?'':'hidden'}>${Journal.periodPrompt(review.kind,label,q,esc)}</p>`).join('')}
      <p class="le-mini">${quarterly?'Switch questions as you write. Save keeps a dated copy of your review and plan.':'Switch questions as you write. Only your words are saved.'}</p>
      <details><summary>Revisit memories (${list.length})</summary><div class="le-sources">
      ${list.map(x => `<details><summary>${esc(x.date)} · ${esc(x.title)}</summary><p class="le-note">${esc([x.raw.mood && 'Mood · '+x.raw.mood, x.raw.energy && 'Energy · '+x.raw.energy, x.note, x.lesson, x.next].filter(Boolean).join('\n'))}</p></details>`).join('')}
      </div></details></section>`
  }
  function linkPicker() {
    if (!['edit','new'].includes(mode)) return ''
    return `<details class="le-links" ${linked.size ? 'open' : ''}><summary>Linked memories</summary>
      <div id="le-picked"></div><label class="le-field">Find a memory<input id="le-link-query" type="search" placeholder="Date, title, person or text"></label>
      <div class="le-sources" id="le-options"></div></details>`
  }
  function mountLinks() {
    const query = document.getElementById('le-link-query')
    const picked = document.getElementById('le-picked')
    const options = document.getElementById('le-options')
    function rows() {
      const term = query.value.trim().toLowerCase()
      const row = x => `<button type="button" data-link="${esc(x.id)}" aria-pressed="${linked.has(x.id)}">
        <span>${esc(x.date)} · ${esc(x.title)}</span><strong>${linked.has(x.id) ? 'Remove' : 'Link'}</strong></button>`
      picked.innerHTML = candidates.filter(x => linked.has(x.id)).map(row).join('')
      const matches = candidates.filter(x => !linked.has(x.id) &&
        [x.date,x.title,x.note,x.lesson,x.raw.decision?x.raw.reason:"",...x.people].join(' ').toLowerCase().includes(term))
      options.innerHTML = matches.slice(0,15).map(row).join('') ||
        '<p class="le-mini">No matching memories</p>'
    }
    query.addEventListener('input', rows)
    query.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault() })
    query.closest('details').addEventListener('click', e => {
      const button = e.target.closest('button[data-link]')
      if (!button) return
      const id = button.dataset.link
      if (!linked.delete(id)) linked.add(id)
      rows()
      query.form.dispatchEvent(new Event('input', { bubbles:true }))
    })
    rows()
  }
  const yearly = raw && Journal.isYearly(raw)
  const initialAreas = draft ? draft.originalAreas.map((name) => areas.indexOf(name)) : [...(selected || [])]
  if (draft) selected.splice(0, selected.length, ...draft.areas.map((name) => areas.indexOf(name)))
  if (reviewTag && !selected.length && areas.includes('Life Vision')) selected.push(areas.indexOf('Life Vision'))
  const initial = {}
  function rating(key, label, options) {
    // An older energy effect must survive edits that leave the level untouched.
    initial[key] = options.includes(raw?.[key]) ? raw[key] : ''
    return `<div class="le-rating" role="group" aria-label="${label}">
      <strong>${label}</strong> · Optional
      <div>${[...options, ''].map((value,i)=>`<label>
        <input type="radio" name="${key}" value="${value}" ${initial[key]===value?'checked':''}>
        <span>${key==='mood' && value ? ['😄','🙂','😐','😔','😣'][i]+' ' : ''}${value || 'Clear'}</span>
      </label>`).join('')}</div></div>`
  }
  // A retry after an interrupted acknowledgement must refer to the same memory.
  const createdAt = draft?.createdAt ?? new Date().toISOString()
  let draftId = draft?.id
  function ensureId() {
    draftId ??= 'life-' + Array.from(crypto.getRandomValues(new Uint8Array(16)),
      (n) => n.toString(16).padStart(2, '0')).join('')
    return draftId
  }
  function field(name, label, placeholder = '', rows = 0) {
    let value = name === 'notes' && dailyNotes !== null ? dailyNotes : raw?.[name] ?? ''
    if (name === 'title' && !raw && review) {
      const titles = { Monthly: '每月回顾', Quarterly: '每季度回顾', Yearly: '每年回顾' }
      value = (titles[review.kind] ?? review.kind + ' review') + ' · ' + review.label
    }
    if (!raw && !draft && ['title','action','notes'].includes(name) && seed?.[name]) value=seed[name]
    if (name === 'date' && !raw) value = today
    if (name === 'entryTime' && !raw) value = new Date(createdAt).toTimeString().slice(0, 5)
    if (name === 'reflection') value = text ?? ''
    if (name === 'lesson' && /^Imported from Google Sheet tab "/.test(value)) value = ''
    if (name === 'action' && value === 'Review and decide the next concrete action.') value = ''
    const date = name === 'date' || name === 'endDate' || name === 'reviewDate'
    const type = name === 'entryTime' ? 'time' : date && (!value || Journal.validDate(value)) ? 'date' : 'text'
    // Native text controls normalize newlines. Keep untouched source values verbatim.
    initial[name] = String(value).replace(/\r\n?|\n/g, rows ? '\n' : '')
    const attrs = `name="${name}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}${journal && name === 'title' ? ' required' : ''}`
    const input = rows
      ? `<textarea ${attrs} rows="${rows}">\n${esc(initial[name])}</textarea>`
      : `<input ${attrs} type="${type}" value="${esc(initial[name])}">`
    if (!decision && name === 'notes') return `<div class="le-field"><span id="le-body-label">${label}</span>${input}</div>`
    return `<label class="le-field">${label}${input}</label>`
  }
  function lessonFields() {
    return (
      field('lesson', 'What did I learn?', '', mode === 'lesson' ? 6 : 3) +
      field('action', 'What will I do next?', 'One small step…', 2)
    )
  }
  function checkIn() {
    return rating('mood','Mood',['Great','Good','Neutral','Low','Difficult']) +
      rating('energy','Energy',['Very high','High','Normal','Low','Very low'])
  }
  function content() {
    if (mode === 'lesson' || mode === 'reflect') {
      cover('Reflection')
      const prompt =
        period?.length === 4
          ? 'Which choice would you make again, and why?'
          : 'What would you make time for again?'
      return (
        `<h3>${esc(mode === 'lesson' ? story.title : period.replace(/-00$/, ' · Yearly notes'))}</h3>` +
        (mode === 'lesson' ? lessonFields() : field('reflection', prompt, '', 8))
      )
    }
    if (journal) {
      cover(guided ? review.label : raw ? 'Edit journal entry' : 'Write in Journal')
      return `${field('title', 'Title (required)', 'Title')}
        ${guidance()}
        ${field('notes', quarterly?'Reflection (required)':'Journal', quarterly ? 'What’s on your mind?' : '', 10)}
        ${guided ? '' : '<div class="page-extras" hidden></div><section class="page-options le-form" hidden>'}
        ${guided ? '' : field('journalPlace','Location','Place or address')}
        ${field('entryTags', 'Tags (required)')}
        <div id="le-people"></div>
        <div class="le-split"><span class="le-mini" id="le-draft-status" role="status">${draft ? 'Draft restored' : 'Drafts stay ' + draftLocation}</span>
        <details class="le-discard"><summary>Discard draft</summary>${btn('discard', 'Confirm discard', 'le-ghost')}</details></div>
        <div id="le-choices"></div>
        ${guided ? '' : checkIn()}
        ${planningFields()}
        ${guided ? `<section class="le-form le-next-step">${lessonFields()}
          <p class="le-mini">Your next step will appear in the Follow-up Center after saving.</p></section>
          <details ${raw?.mood || raw?.energy || draft?.fields.mood || draft?.fields.energy ? 'open' : ''}><summary>Mood and energy today</summary>${checkIn()}</details>` : ''}
        <details ${raw?.sourceColumn || draft?.fields.sourceColumn ? 'open' : ''}><summary>Topic</summary>
        <div class="le-form le-cue">
        ${field('sourceColumn', 'Topic')}</div></details>
        ${guided ? '' : `<details ${raw?.focusDate&&(draft?.fields?.lesson??raw.lesson)?'open':''}><summary>Lessons and next steps</summary><div class="le-form le-cue">${lessonFields()}</div></details>`}
        <div class="le-pair">${field('date', 'Date')}${field('entryTime', 'Time')}</div>`
    }
    cover(decision ? 'Decision Journal' : raw ? 'Edit event' : 'New event')
    if (decision) initial.outcomeMatch = raw?.outcomeMatch || ''
    if (decision) initial.again = raw?.again || ''
    const dates = `<div class="le-pair">${field('date', 'Date', 'YYYY-MM-DD')}${field('endDate', 'End date (optional)', 'YYYY-MM-DD')}</div>
   ${yearly ? '<p class="le-mini">Only the year is known. Change the date or confirm it below to record the exact day.</p><label class="le-inline"><input name="exactDate" type="checkbox">This is the exact date</label>' : ''}`
    const notes = field('notes', decision ? 'Notes' : 'Event', decision ? 'What stood out?' : '', decision ? 5 : 10)
    const people = '<div id="le-people"></div>'
    return `${field('title', decision ? 'Decision' : 'Title', decision ? 'What did you decide?' : 'Title')}
   ${decision ? dates + people : notes + '<div class="page-extras" hidden></div><section class="page-options le-form" hidden>' + field('journalPlace','Location','Place or address')}
   ${field('entryTags', 'Tags')}
   ${decision ? '' : people}
   <div id="le-choices"></div>
   ${decision ? '' : checkIn()}
   ${decision ? `${field('reason','Why I chose this','',3)}${field('expected','Expected outcome','',2)}
   ${field('reviewDate','Review date')}
   <h3>Review</h3>${field('actual','Actual outcome','',3)}
   <label class="le-field">Did the outcome meet expectations?<select name="outcomeMatch">${['','Met','Partly met','Not met'].map(v => `<option value="${v}" ${initial.outcomeMatch===v?'selected':''}>${v || 'Unanswered'}</option>`).join('')}</select></label>
   <label class="le-field">Would I do it again?<select name="again">${['','Yes','With changes','No'].map(v => `<option value="${v}" ${initial.again===v?'selected':''}>${v || 'Undecided'}</option>`).join('')}</select></label>
   ${lessonFields()}` : ''}
   ${decision ? notes : ''}
   <details ${seed?.action ? "open" : ""}><summary>Topic and reflection</summary><div class="le-form le-cue">
    ${field('sourceColumn', 'Topic', 'Family, travel, milestones…')}${decision ? '' : lessonFields()}
   </div></details>
   ${linkPicker()}${decision ? '' : '<div class="event-dates le-form">' + dates + field('entryTime','Time (optional)') + '</div></section>'}`
  }
  const html = `<div class="le-length"><form id="le-editor" class="le-form">
  <p class="le-error" role="alert"></p>${content()}${journal ? linkPicker() : ''}${journal && !guided ? '</section>' : ''}</form></div>`
  let picker, areaPicker
  const linkedAreas = tags => journal
    ? [...new Set(Journal.entryTags(tags).map(name => tagAreas.get(name.toLowerCase())).filter(Boolean))]
    : []
  function syncAreas(tags) {
    const linked = linkedAreas(tags)
    for (const name of linked) if (!areas.includes(name)) areas.push(name)
    areaPicker?.setLinkedAreas(linked)
    const warning = document.querySelector('#le-editor .le-error')
    if (linked.length && warning?.textContent === 'Choose at least one life area.') warning.textContent = ''
  }
  const personWarning = 'Choose a person, add the name, or clear the search.'
  function needsFirstBullet(text) {
    return /\S/.test(text) && !/^\s*(?:•|[-*](?:\s|$)|\d+[.)]\s)/.test(text)
  }
  const normalizeMarkers = (text) => text.replace(/^[ \t]*(•|[-*](?=[ \t]))[ \t]*/gm, '$1 ')
  function pastedNotes(text, prefix, suffix, collapsed) {
    const lines = normalizeMarkers(text.replace(/\r\n?|[\u2028\u2029]/g, '\n')).split('\n')
    const emptyMarker = /^\s*(?:[•*-]|\d+[.)])\s*$/.test(prefix)
    // Only a caret at the end of a filled bullet starts another item.
    // Keep replacements and mid-sentence pastes inline.
    const appendItem = collapsed && text.trim() && !suffix.trim() && /^\s*(?:•\s*|[-*]\s+)\S/.test(prefix)
    if (lines.length === 1 && !appendItem && (suffix.trim() || (prefix.trim() && !emptyMarker) || !text.trim())) return text
    return lines.map((line, index) => {
      if (!line.trim()) return ''
      const item = line.trimStart()
      if (!index && emptyMarker) {
        return (/\s$/.test(prefix) ? '' : ' ') + item.replace(/^[•*-]\s+/, '')
      }
      const separator = !index && prefix.trim() ? '\n' : ''
      return separator + (needsFirstBullet(item) ? '• ' : '') + item
    }).join('\n')
  }
  // A textarea can indent newly typed lines differently from loaded lines in
  // WebKit. Give each paragraph its own first line and keep form data plain.
  function mountNoteLines(notes) {
    if (!document.queryCommandSupported?.('insertText')) return false
    const box = document.createElement('div')
    box.className = 'le-note-editor'
    box.contentEditable = 'true'
    box.setAttribute('role', 'textbox')
    box.setAttribute('aria-label', decision ? 'Notes' : 'Event')
    if (!decision) box.classList.add('le-event-editor')
    box.setAttribute('aria-multiline', 'true')
    if (notes.placeholder) box.setAttribute('data-placeholder', notes.placeholder)
    const mark = (row) => {
      row.classList.toggle('le-bulleted', /^[•*-] /.test(row.textContent))
    }
    for (const line of notes.value.split('\n')) {
      const row = document.createElement('div')
      row.textContent = normalizeMarkers(line)
      if (!line) row.append(document.createElement('br'))
      box.append(row)
    }
    notes.hidden = true
    notes.after(box)
    function sync() {
      for (const row of box.children) mark(row)
      // A final <br> in an empty paragraph is a caret placeholder.
      const rows = Array.from(box.childNodes)
      const plain = rows.every((row) => row.nodeName === 'DIV' &&
        (!row.querySelector('*') || row.innerHTML === '<br>'))
        ? rows.map((row) => row.textContent).join('\n')
        : box.innerText
      box.classList.toggle('le-empty', !plain)
      return plain
    }
    const original = sync()
    // Wait for the IME to commit before changing its text node. Inserting
    // into the existing node keeps the caret after the first typed character.
    function updateNotes(event) {
      if (event.isComposing || box.classList.contains('le-rich')) return
      if (!notes.value.trim() && (event.type === 'compositionend' || event.inputType?.startsWith('insert'))) {
        const first = box.firstChild
        if (first && needsFirstBullet(first.textContent)) {
          const text = document.createTreeWalker(box, NodeFilter.SHOW_TEXT).nextNode()
          text?.insertData(0, '• ')
        }
      }
      const plain = sync()
      notes.value = plain === original ? initial.notes : plain
    }
    box.addEventListener('input', updateNotes)
    box.addEventListener('compositionend', updateNotes)
    // Prevent pasted markup, links and images from entering the journal.
    box.addEventListener('paste', (event) => {
      if (box.classList.contains('le-rich')) return
      event.preventDefault()
      const text = event.clipboardData?.getData('text/plain')
      const selection = window.getSelection()
      if (!text || !selection.rangeCount) return
      const before = selection.getRangeAt(0).cloneRange()
      const after = before.cloneRange()
      after.collapse(false)
      const last = paragraph(after.startContainer)
      if (last) after.setEnd(last, last.childNodes.length)
      before.collapse(true)
      const row = paragraph(before.startContainer)
      if (row) before.setStart(row, 0)
      inserting = true
      try {
        document.execCommand('insertText', false, pastedNotes(text, before.toString(), after.toString(), selection.isCollapsed))
      } finally {
        inserting = false
      }
    })
    box.addEventListener('drop', (event) => event.preventDefault())
    function paragraph(node) {
      return (node.nodeType === 1 ? node : node.parentElement)?.closest('.le-note-editor > div')
    }
    let inserting = false
    box.addEventListener('beforeinput', (event) => {
      if (inserting || box.classList.contains('le-rich')) return
      if (event.inputType.startsWith('format')) event.preventDefault()
      if (event.isComposing || !event.cancelable ||
          !['insertLineBreak', 'insertParagraph'].includes(event.inputType)) return
      const selection = window.getSelection()
      if (!selection.rangeCount) return
      const range = selection.getRangeAt(0)
      const row = paragraph(range.startContainer)
      event.preventDefault()
      if (row && range.collapsed && row.textContent.trim() === '•') {
        range.selectNodeContents(row)
        selection.removeAllRanges()
        selection.addRange(range)
        document.execCommand('delete')
        return
      }
      const tail = range.cloneRange()
      tail.collapse(false)
      const end = paragraph(tail.startContainer)
      if (end) tail.setEndAfter(end)
      const marked = /^\s*(?:•|[-*]\s|\d+[.)]\s)/.test(tail.toString())
      inserting = true
      try {
        document.execCommand('insertText', false, marked ? '\n' : '\n• ')
      } finally {
        inserting = false
      }
    })
    if (!decision) mountJournalTools(notes, esc, '', value => { noteFormat = value }, box)
    return true
  }
  let noteFormat = draft?.noteFormat ?? (draft?.formatted ? 'markdown' : raw?.noteFormat || '')
  function mount(names, aliases, displayPerson) {
    const container = document.getElementById('le-people')
    if (!container) return
    mountLinks()
    const notes = document.querySelector('#le-editor textarea[name="notes"]')
    if (draft) {
      for (const name of Object.keys(initial)) {
        // A pre-upgrade draft can still contain the original generated lesson.
        if(name==='notes'&&dailyNotes!==null&&draft.fields.notes===raw.notes)continue
        notes.form.elements.namedItem(name).value = draft.fields[name] ?? initial[name]
      }
    }
    // Prefill after restoring older drafts, before the tag picker mounts.
    if (reviewTag) {
      const tags = notes.form.elements.namedItem('entryTags')
      tags.value = tagsForSave(tags.value)
    }
    if (guided) {
      const panel = notes.form.querySelector('.le-writing')
      panel.addEventListener('click', event => {
        const button = event.target.closest('[data-question]')
        if (!button) return
        promptIndex = Number(button.dataset.question)
        for (const tab of panel.querySelectorAll('[data-question]'))
          tab.setAttribute('aria-pressed', String(tab === button))
        for (const text of panel.querySelectorAll('[data-prompt]'))
          text.hidden = Number(text.dataset.prompt) !== promptIndex
      })
    }
    // Use the native input event so Return also works on the iPhone keyboard.
    if (journal || (!decision && (noteFormat || (document.execCommand && !document.queryCommandSupported?.('insertText'))))) {
      mountJournalTools(notes, esc, noteFormat, value => { noteFormat = value })
    } else if (!mountNoteLines(notes)) {
      let empty = !notes.value.trim()
      notes.addEventListener('paste', (event) => {
        const text = event.clipboardData?.getData('text/plain')
        if (!text) return
        event.preventDefault()
        const prefix = notes.value.slice(0, notes.selectionStart).split('\n').pop()
        const suffix = notes.value.slice(notes.selectionEnd).split('\n', 1)[0]
        const { selectionStart, selectionEnd } = notes
        notes.setRangeText(pastedNotes(text, prefix, suffix, selectionStart === selectionEnd), selectionStart, selectionEnd, 'end')
        notes.dispatchEvent(new Event('input', { bubbles: true }))
      })
      function startNote(event) {
        if (event.isComposing) return
        if (empty && (event.type === 'compositionend' || event.inputType?.startsWith('insert')) &&
            needsFirstBullet(notes.value.split('\n', 1)[0])) notes.setRangeText('• ', 0, 0, 'preserve')
        empty = !notes.value.trim()
      }
      notes.addEventListener('compositionend', startNote)
      notes.addEventListener('input', startNote)
      notes.addEventListener('input', (event) => {
        if (event.isComposing || !['insertLineBreak', 'insertParagraph'].includes(event.inputType)) return
        const pos = notes.selectionStart
        const value = notes.value
        if (!pos || value[pos - 1] !== '\n') return
        const start = value.slice(0, pos - 1).lastIndexOf('\n') + 1
        const previous = value.slice(start, pos - 1)
        const rest = value.slice(pos).split('\n', 1)[0]
        if (previous.trim() === '•' && !rest.trim()) {
          notes.setRangeText('', start, pos, 'end')
        } else if (!/^\s*(?:•|[-*]\s|\d+[.)]\s)/.test(rest)) {
          notes.setRangeText('• ', pos, pos, 'end')
        }
      })
    }
    const areaContainer = document.getElementById('le-choices')
    areaPicker = window.JournalPeople.mount(areaContainer, {
      decorateArea,
      label: 'Life areas',
      names: areas,
      value: selected.map(i => areas[i]),
      onAreasChange(names) {
        selected.splice(0, selected.length, ...names.map(name => areas.indexOf(name)))
        const warning = areaContainer.closest('form').querySelector('.le-error')
        if (selected.length && warning.textContent === 'Choose at least one life area.') warning.textContent = ''
      },
    })
    picker = window.JournalPeople.mount(container, { value: draft?.people ?? raw?.people ?? '', names, aliases, displayPerson })
    container.addEventListener('input', () => {
      const warning = container.closest('form').querySelector('.le-error')
      if (warning.textContent === personWarning) warning.textContent = ''
    })
  }
  const imported = [...(draft?.appleResources ?? raw?.appleResources ?? [])]
  const files = [...(draft?.journalFiles ?? raw?.journalFiles ?? [])]
  function snapshot() {
    const controls = document.getElementById('le-editor').elements
    return {
      ...(!decision ? {noteFormat} : {}),
      ...(raw?.appleResources?.length ? {appleResources:imported.slice()} : {}),
      ...(files.length || raw?.journalFiles?.length ? {journalFiles:files.slice()} : {}),
      id: raw?.id ?? ensureId(), createdAt, base: raw,
      ...(quarter?{quarter,planning:readPlanning(controls)}:{}),
      linkedIds: [...linked], reviewPeriod: review, promptIndex: guided ? promptIndex : undefined,
      fields: Object.fromEntries(Object.keys(initial).map((key) => [key, controls.namedItem(key).value])),
      people: picker.value(), areas: selected.map((i) => areas[i]),
      originalAreas: initialAreas.map((i) => areas[i]),
    }
  }
  function save() {
    const controls = document.getElementById('le-editor').elements
    const fields = {}
    if (!Journal.equal(imported,raw?.appleResources ?? [])) fields.appleResources = imported.slice()
    if (!Journal.equal(files,raw?.journalFiles ?? [])) fields.journalFiles = files.slice()
    for (const [key, original] of Object.entries(initial)) {
      const input = controls.namedItem(key).value
      const value = key === 'entryTags' ? tagsForSave(input) : input
      if (key === 'entryTags' && value === original) continue
      if (value !== original || (mode === "new" && !["mood","energy","outcomeMatch"].includes(key))) fields[key] = value
    }
    if (mode === 'reflect') {
      if (!('reflection' in fields)) return null
      if (!fields.reflection.trim()) throw new Error('Write a reflection before saving.')
      return Journal.reflection(period, text || null, fields.reflection)
    }
    if(dailyNotes!==null&&('lesson' in fields||'notes' in fields)){
      const notes=fields.notes??dailyNotes
      const lesson=fields.lesson??raw.lesson
      if(!notes.trim()){
        if(!lesson?.trim())throw new Error('Keep a journal note or a lesson in this reflection.')
        fields.notes=Journal.lessonText(lesson)
      }else if(raw.notes!==dailyNotes&&!('notes' in fields)){
        fields.notes=dailyNotes
      }
    }
    if (mode !== 'lesson') {
      if (!Journal.equal([...linked], raw?.linkedIds ?? [])) fields.linkedIds = [...linked]
      if (!raw && review) fields.reviewPeriod = review
      if (quarter) fields.quarterSnapshot = freezeQuarter(controls)
      if (!picker.validate()) {
        throw new Error(personWarning)
      }
      const value = picker.value()
      if (!raw || value !== (raw.people ?? '')) fields.people = value
      const values = { ...initial, ...fields }
      if (decision) {
        if (!values.title.trim()) throw new Error('Enter your decision.')
        if (!Journal.validDate(values.reviewDate)) throw new Error('Choose a review date.')
        if (!raw) fields.decision = true
        if (values.actual.trim() && values.again && ('actual' in fields || 'again' in fields)) fields.reviewStatus = 'Completed'
        else if ('reviewDate' in fields || 'actual' in fields || 'again' in fields) fields.reviewStatus = 'Open'
      }
      if (journal && !values.title.trim()) throw new Error('Enter a journal title before saving.')
      if (journal && !values.notes.trim() && !(raw?.focusDate&&values.lesson?.trim())) throw new Error('Write something in your journal before saving.')
      if (journal && !/^([01]\d|2[0-3]):[0-5]\d$/.test(values.entryTime)) throw new Error('Enter a valid time.')
      if ((!raw || 'title' in fields || 'notes' in fields) && !values.title.trim() && !values.notes.trim())
        throw new Error('Give this event a title or add a note.')
      if ('date' in fields || 'endDate' in fields || (yearly && controls.namedItem('exactDate').checked)) {
        if (!Journal.validDate(values.date)) throw new Error('Enter a valid date.')
        if (values.endDate && !Journal.validDate(values.endDate))
          throw new Error('Enter a valid end date or leave it empty.')
        if (values.endDate && values.endDate < values.date)
          throw new Error('The end date must be on or after the start date.')
        if (yearly && ('date' in fields || controls.namedItem('exactDate').checked)) fields.exactDate = true
      }
      if (
        !raw ||
        (journal && raw.areasFromTags === true) ||
        initialAreas.length !== selected.length ||
        initialAreas.some((i) => !selected.includes(i))
      ) {
        // Existing manual areas stay independent. The timeline adds tag links dynamically.
        const names = selected.length ? selected.map(i => areas[i]) : linkedAreas(values.entryTags)
        if (!names.length) throw new Error('Choose at least one life area.')
        if (journal && (!selected.length || raw?.areasFromTags === true))
          fields.areasFromTags = !selected.length
        fields.area = names.includes(raw?.area) ? raw.area : names[0]
        fields.areas = [fields.area, ...names.filter((name) => name !== fields.area)]
      }
      if (journal && !Journal.entryTags(values.entryTags).length) {
        document.getElementById('le-tag-query').focus()
        throw new Error('Add at least one tag before saving.')
      }
      if (!raw) {
        fields.id = ensureId()
        if (journal) Object.assign(fields, { entryType: 'journal', createdAt })
      }
    }
    if (raw?.actionStatus && 'action' in fields) fields.actionStatus = 'Open'
    if (!decision && noteFormat !== (raw?.noteFormat || '')) fields.noteFormat = noteFormat
    const op = Journal.patch(raw, fields)
    return Object.keys(op.fields).length ? op : null
  }
  return { html, mount, save, snapshot, guided, raw, files, imported, syncAreas }
}

// Only interpret markup for entries that opted in through the toolbar.
window.journalProse = (text, esc) => text.split(/\r?\n/).map(line => {
  const heading = line.startsWith('## ')
  const body = esc(heading ? line.slice(3) : line)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\p{L}\p{N}_])_([^_]+)_(?![\p{L}\p{N}_])/gu, '$1<em>$2</em>')
  return heading ? '<span class="le-section-title" role="heading" aria-level="3">'+body+'</span>' : body
}).join('\n')

// Keep prose available to search, export and older clients. Formatting stores
// only block types and UTF-16 run lengths. Never restore user-supplied HTML.
function renderJournalText(text, format, esc, editing) {
  if (!editing && format === 'markdown') return window.journalProse(text, esc)
  let styles
  if (typeof format === 'string' && format.startsWith('rich1:')) {
    try { styles = JSON.parse(format.slice(6)) } catch { styles = null }
  }
  const lines = text.split('\n')
  let list = '', number = 0, html = ''
  // A third style field marks a continuation within the same paragraph.
  // Keep ordinary newlines in the searchable text and group only for display.
  let paragraph = '', paragraphStart = 0
  for (const [i,line] of lines.entries()) {
    let body = esc(line), kind = ''
    if (format === 'markdown') {
      const prefix = line.match(/^(##|•|\d+\.) /)?.[0] || ''
      kind = prefix === '## ' ? 'h' : prefix === '• ' ? 'ul' : prefix ? 'ol' : ''
      body = window.journalProse(line.slice(prefix.length), esc)
    } else if (Array.isArray(styles?.[i])) {
      const [block, runs] = styles[i]
      let offset = 0, result = ''
      if (Array.isArray(runs)) {
        for (const run of runs) {
          if (!Array.isArray(run) || !Number.isSafeInteger(run[0]) || run[0] <= 0) break
          const [length, flags] = run
          let part = esc(line.slice(offset,offset+length))
          if (flags & 1) part = '<strong>'+part+'</strong>'
          if (flags & 2) part = '<em>'+part+'</em>'
          result += part
          offset += length
        }
        if (offset === line.length) { body = result; kind = block }
      }
    }
    paragraph += body
    if (styles?.[i+1]?.[2] === true) {
      paragraph += '<br>'
      continue
    }
    body = paragraph
    paragraph = ''
    if (editing && body.endsWith('<br>')) body += '<br>'
    const next = kind === 'ul' || kind === 'ol' ? kind : ''
    if (list !== next) {
      if (editing && list) html += '</'+list+'>'
      list = next
      number = 0
      if (editing && list) html += '<'+list+'>'
    }
    if (editing) {
      const tag = list ? 'li' : kind === 'h' ? 'h2' : 'div'
      html += '<'+tag+'>'+(body || '<br>')+'</'+tag+'>'
    } else {
      if (paragraphStart) html += '\n'
      if (list) html += '<span data-list-label>'+(list === 'ol' ? ++number+'. ' : '• ')+'</span>'
      html += kind === 'h' ? '<span class="le-section-title" role="heading" aria-level="3">'+body+'</span>' : body
    }
    paragraphStart = i + 1
  }
  if (editing && list) html += '</'+list+'>'
  return html
}

function readJournalText(box) {
  const lines = [], styles = []
  let row, styled = false
  function begin(kind, soft = false) {
    row = []
    styles.push(soft ? [kind,row,true] : [kind,row])
    lines.push('')
    if (kind || soft) styled = true
  }
  function visit(node, flags = 0, kind = '') {
    if (node.nodeType === 3) {
      node.data.split('\n').forEach((text,i) => {
        if (i || !row) begin(kind, i > 0)
        if (!text) return
        lines[lines.length-1] += text
        if (flags) styled = true
        if (row.at(-1)?.[1] === flags) row.at(-1)[0] += text.length
        else row.push([text.length, flags])
      })
      return
    }
    if (node.nodeType !== 1) return
    const tag = node.localName
    if (tag === 'br') {
      if (!row || node.nextSibling) begin(kind, Boolean(row))
      return
    }
    const block = ['h2','div','p','li'].includes(tag)
    if (tag === 'li') kind = node.parentElement.localName === 'ol' ? 'ol' : 'ul'
    if (tag === 'h2') kind = 'h'
    if (block && !node.firstChild?.matches?.('div,p,h2,ul,ol')) begin(kind)
    if (tag === 'b' || tag === 'strong' || /bold|[6-9]00/.test(node.style.fontWeight)) flags |= 1
    if (tag === 'i' || tag === 'em' || node.style.fontStyle === 'italic') flags |= 2
    for (const child of node.childNodes) visit(child, flags, kind)
    if (block) row = null
  }
  for (const child of box.childNodes) visit(child)
  return [lines.join('\n'), styled ? 'rich1:'+JSON.stringify(styles) : '']
}

function mountJournalTools(notes, esc, format, update, eventBox) {
  const bar = document.createElement('div')
  bar.className = 'le-format'
  bar.setAttribute('role','group')
  bar.setAttribute('aria-label',document.getElementById('le-body-label').textContent + ' formatting')
  // Keep event auto-bullets until the first formatting command. Reuse the
  // same editable DOM so WebKit retains the selection and undo history.
  const box = eventBox || document.createElement('div')
  function enableFormatting() {
    box.classList.add('le-rich')
    box.classList.remove('le-empty')
  }
  if (eventBox) box.before(bar)
  else {
    box.className = 'le-note-editor le-rich'
    box.contentEditable = 'true'
    box.setAttribute('role','textbox')
    box.setAttribute('aria-multiline','true')
    box.setAttribute('aria-labelledby','le-body-label')
    box.innerHTML = renderJournalText(notes.value, format, esc, true)
    notes.hidden = true
    notes.after(bar,box)
  }
  // Keep real blank rows for selection, undo and plain-text round trips.
  function spaceParagraphs() {
    for (const row of box.children) {
      const gap = row.matches('div,p') && row.previousSibling && row.nextSibling &&
        !row.textContent.trim() && !row.querySelector('div,p,ul,ol,h2')
      row.classList.toggle('le-blank-row', Boolean(gap))
    }
  }
  spaceParagraphs()
  function sync() {
    spaceParagraphs()
    const [value,style] = readJournalText(box)
    notes.value = value
    update(style)
    notes.dispatchEvent(new Event('input',{bubbles:true}))
  }
  box.addEventListener('input', event => {
    if (!box.classList.contains('le-rich')) return
    event.stopPropagation()
    sync()
  })
  box.addEventListener('paste', event => {
    if (!box.classList.contains('le-rich')) return
    event.preventDefault()
    const text = event.clipboardData?.getData('text/plain')
    if (text) document.execCommand('insertText',false,text)
  })
  box.addEventListener('drop', event => event.preventDefault())
  const commands = [
    ['Bold','B','bold'], ['Italic','I','italic'], ['Heading','Heading','formatBlock'],
    ['Bullets','• List','insertUnorderedList'], ['Numbers','1. List','insertOrderedList']
  ]
  const buttons = [...commands, ['Line break','↵ Break','insertLineBreak']]
  let saved
  const active = command => command === 'formatBlock'
    ? document.queryCommandValue?.(command)?.toLowerCase() === 'h2'
    : document.queryCommandState?.(command) || false
  function refresh() {
    const selection = window.getSelection()
    if (!selection.rangeCount || !box.contains(selection.anchorNode) || !box.contains(selection.focusNode)) return
    saved = selection.getRangeAt(0).cloneRange()
    commands.forEach(([, ,command],i) => bar.children[i].setAttribute('aria-pressed',String(active(command))))
  }
  for (const [name,label,command] of buttons) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    button.title = name
    button.setAttribute('aria-label',name)
    // iOS can move the caret to the first paragraph before click fires.
    // Capture the intended range before focus changes, even if a subsequent
    // selectionchange reports a different position inside the same editor.
    let pressed
    button.addEventListener("pointerdown", event => {
      if (event.button !== 0) return
      event.preventDefault()
      refresh()
      pressed = saved
    })
    button.onpointercancel = () => { pressed = null }
    button.onmousedown = event => event.preventDefault()
    button.onclick = () => {
      if (!pressed && document.activeElement === box) refresh()
      const range = pressed || saved
      pressed = null
      if (document.activeElement !== box) box.focus({preventScroll:true})
      const selection = window.getSelection()
      const current = selection.rangeCount && selection.getRangeAt(0)
      // Reapplying an unchanged caret clears WebKit's pending typing styles.
      if (range && box.contains(range.commonAncestorContainer) &&
          (!current || current.startContainer !== range.startContainer ||
           current.startOffset !== range.startOffset || current.endContainer !== range.endContainer ||
           current.endOffset !== range.endOffset)) {
        selection.removeAllRanges()
        selection.addRange(range)
      }
      const value = command === 'formatBlock' ? (active(command) ? 'div' : 'h2') : null
      enableFormatting()
      document.execCommand(command,false,value)
      refresh()
    }
    bar.append(button)
  }
  box.addEventListener('keydown',event => {
    if (event.key === 'Enter' && event.shiftKey && !event.isComposing &&
        !event.metaKey && !event.ctrlKey && !event.altKey) {
      enableFormatting()
      if (document.execCommand?.('insertLineBreak')) event.preventDefault()
      return
    }
    const command = {b:'bold',i:'italic'}[event.key.toLowerCase()]
    if (!command || !(event.metaKey || event.ctrlKey) || event.altKey || event.isComposing) return
    event.preventDefault()
    enableFormatting()
    document.execCommand(command)
    refresh()
  })
  function selectionChanged() {
    if (!box.isConnected) document.removeEventListener('selectionchange',selectionChanged)
    else refresh()
  }
  document.addEventListener('selectionchange',selectionChanged)
}

;
'use strict'
// Suggestions are evidence for review. No spelling is changed or linked here.
const PeopleSuggestions = (() => {
  const suffix = /^(?:jr|sr|jnr|snr|junior|senior|ii|iii|iv|v|2nd|3rd|4th|5th)$/
  const role = /^(?:mom|mum|mama|dad|papa|mother|father|grandma|grandpa|sister|brother|aunt|auntie|uncle|cousin|son|daughter|wife|husband|family|mr|mrs|miss|doctor|professor)$/
  const familiar = new Map([
    ['bob', 'robert'], ['bobby', 'robert'], ['bill', 'william'], ['billy', 'william'],
    ['jim', 'james'], ['jimmy', 'james'], ['liz', 'elizabeth'], ['beth', 'elizabeth'],
    ['mike', 'michael'], ['dave', 'david'], ['tony', 'anthony'], ['andy', 'andrew'],
    ['steve', 'stephen'], ['kate', 'katherine'], ['tom', 'thomas'], ['nick', 'nicholas'],
  ])
  const fold = (name) => name.normalize('NFKD').toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').replace(/['’]/g, '')
  const compact = (text) => text.replace(/[\p{P}\p{Z}\s]/gu, '')
  function describe(name, stories) {
    const folded = fold(name)
    const key = compact(folded)
    const han = (key.match(/\p{Script=Han}/gu) || []).join('')
    const parts = folded.replace(/\p{Script=Han}+/gu, ' ').split(/[\p{P}\p{Z}\s]+/u).filter(Boolean)
    const ending = suffix.test(parts.at(-1)) ? parts.pop() : ''
    const latin = parts.length > 0 && parts.every((word) => /^\p{Script=Latin}+$/u.test(word))
    const first = parts[0], last = parts.at(-1)
    const order = [...parts].sort().join(' ')
    const natural = !/\p{L}/u.test(name) || !/\p{Cased}/u.test(name) ||
      (/^\p{Lu}/u.test(name.trim().replace(/^\p{Script=Han}+\s*/u, '')) && /\p{Ll}/u.test(name))
    return { name, stories, key, han, parts, first, last, order, ending, latin, natural }
  }
  function preferred(a, b) {
    if (a.natural !== b.natural) return a.natural ? a : b
    return a.stories.length >= b.stories.length ? a : b
  }
  function shortFor(short, full) {
    return familiar.get(short) === full ||
      (short === 'steve' && full === 'steven') ||
      (short.length >= 3 && full.length >= short.length + 2 && full.startsWith(short))
  }
  // A single bounded operation, never a distance matrix. Endpoints anchor
  // substitutions so that close relatives such as Julie and Julia stay apart.
  function typo(x, y, standalone) {
    if (x.length > y.length) return typo(y, x, standalone)
    if (x.length < (standalone ? 5 : 4) || y.length > 32 || y.length - x.length > 1 || x[0] !== y[0]) return
    let i = 0
    while (i < x.length && x[i] === y[i]) i++
    if (x.length === y.length && i + 1 < x.length && x[i] === y[i + 1] &&
        x[i + 1] === y[i] && x.slice(i + 2) === y.slice(i + 2))
      return 'Two neighboring letters are swapped.'
    if (x.length < 5 || x.at(-1) !== y.at(-1)) return
    if (x.length < y.length && x.slice(i) === y.slice(i + 1) && (!standalone || y[i] === y[i - 1]))
      return 'One spelling has an extra letter.'
    if (!standalone && i >= 2 && x.slice(i + 1) === y.slice(i + 1))
      return 'One letter differs in an otherwise matching name.'
  }
  const attendees = (story) => Array.isArray(story.people) ? story.people : []
  function together(a, b) {
    const ids = new Set(a.stories.map((s) => s.id).filter(Boolean))
    return b.stories.some((s) => ids.has(s.id) || attendees(s).includes(a.name))
  }
  function sharedContact(a, b) {
    const contacts = new Set(a.stories.flatMap(attendees))
    contacts.delete(a.name)
    contacts.delete(b.name)
    return b.stories.some((s) => attendees(s).some((name) => contacts.has(name)))
  }
  function find(people, byPerson) {
    const profiles = people.map((name) => describe(name, byPerson(name)))
    const ranked = []
    const candidates = new Map()
    function add(a, b, rank, reason, best = preferred(a, b)) {
      const other = best === a ? b : a
      ranked.push({ rank, names: [best.name, other.name], reason })
    }
    // Only suggest an expansion when there is a single plausible identity.
    function expansion(short, full, rank, reason) {
      if (!candidates.has(short)) candidates.set(short, [])
      candidates.get(short).push({ full, rank, reason })
    }
    function compare(a, b) {
      if (a.key === b.key && Array.from(a.key).length >= 2) {
        const reason = a.name.toLowerCase() === b.name.toLowerCase()
          ? 'Only capitalization differs.'
          : compact(a.name.toLowerCase()) === compact(b.name.toLowerCase())
            ? 'Same spelling with different spacing or punctuation.'
            : 'Same spelling after normalizing accents and characters.'
        return add(a, b, 100, reason)
      }
      if (a.han || b.han) {
        if (a.han && b.han && a.han !== b.han) return
        const [mixed, other] = a.han && a.latin ? [a, b] : [b, a]
        if (!mixed.han || !mixed.latin || Array.from(mixed.han).length < 2) return
        if (other.key === mixed.han)
          return expansion(other, mixed, 98, 'Exact Chinese name in a bilingual entry.')
        if (mixed.ending !== other.ending || !other.latin || mixed.order !== other.order) return
        if (other.han) return add(a, b, 98, 'Same Chinese and Latin names in a different order.')
        if (mixed.parts.length >= 2)
          return expansion(other, mixed, 97, 'Exact full Latin name in a bilingual entry.')
        return
      }
      if (!a.latin || !b.latin || a.ending !== b.ending || role.test(a.first) || role.test(b.first)) return
      if (a.order === b.order && a.parts.every((part) => part.length > 1))
        return add(a, b, 95, 'Same name parts in a different order.')
      if (a.parts.length > b.parts.length) return compare(b, a)
      if (a.parts.length < b.parts.length) {
        if (a.first !== b.first || a.first.length < 3 || b.last.length < 2) return
        if (a.parts.length === 1 && !b.ending)
          return expansion(a, b, 65, 'This first name matches one full name.')
        if (a.parts.length === 2 && a.last === b.last)
          return expansion(a, b, 89, 'Same first and last names, one omits the middle name.')
        return
      }
      const single = a.parts.length === 1
      if (!single && a.first !== b.first && a.last !== b.last) return
      const different = []
      for (let i = 0; i < a.parts.length; i++) if (a.parts[i] !== b.parts[i]) different.push(i)
      if (!different.length) return
      const i = different[0]
      const [short, full] = a.parts[i].length <= b.parts[i].length ? [a, b] : [b, a]
      const initials = (j) => short.parts[j].length === 1 && full.parts[j].length > 1 &&
        full.parts[j].startsWith(short.parts[j])
      if (!single && different.every(initials) && a.parts.some((part, j) => part === b.parts[j] && part.length >= 2))
        return expansion(short, full, 80, 'The initials match and the other name parts agree.')
      if (different.length !== 1) return
      const x = short.parts[i], y = full.parts[i]
      if (!single && i === 0 && a.last.length >= 2 && shortFor(x, y))
        return expansion(short, full, 82, 'Same surname and a possible short form of the first name.')
      const reason = typo(x, y, single)
      if (reason && !together(a, b)) add(a, b, 75, reason)
    }
    for (let i = 0; i < profiles.length; i++)
      for (let j = i + 1; j < profiles.length; j++) compare(profiles[i], profiles[j])
    for (const [short, possible] of candidates) {
      // An unsuffixed name is still ambiguous when a relative uses Jr., III, etc.
      const family = !short.han && short.parts.length === 1 &&
        profiles.some((p) => p.first === short.first && p.ending !== short.ending)
      const ambiguous = possible.length > 1 || family
      const specific = ambiguous ? possible.filter(({ full }) => sharedContact(short, full)) : possible
      if (specific.length !== 1) continue
      const { full, rank, reason } = specific[0]
      if (rank < 90 && together(short, full)) continue
      add(short, full, rank, ambiguous ? 'Matching name and a shared contact distinguish this entry.' : reason, full)
    }
    return ranked.sort((a, b) => b.rank - a.rank).map(({ names, reason }) => ({ names, reason }))
  }
  return { find }
})()
if (typeof window !== 'undefined') window.PeopleSuggestions = PeopleSuggestions
if (typeof module !== 'undefined') module.exports = PeopleSuggestions

// The visible story array is replaced on each journal rebuild. Keep the index
// in memory only and never send journal text to a service.
const JournalTagSuggestions = (() => {
  const indexes = new WeakMap()
  const clean = text => text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')
  // These are clues, never new tags. Match only keys already in the picker.
  const clues = {
    travel:'traveling|travelling|vacation|flight|airport|itinerary|旅行|旅游|机场|航班|行程',
    cooking:'recipe|cooked|baking|baked|烹饪|做饭|做菜|食谱|烘焙',
    reading:'read a book|finished reading|novel|audiobook|读书|阅读|看书|读完',
    exercise:'workout|gym|jogging|treadmill|yoga|锻炼|跑步|健身|瑜伽|运动',
    humor:'funny|hilarious|joke|笑话|搞笑|笑死|幽默|哈哈哈',
    sleep:'insomnia|slept|bedtime|失眠|睡眠|睡觉',
    dream:'dreamt|dreamed|做梦|梦见',
    english:'英语|英文', chinese:'中文|汉语|普通话',
    movie:'film|cinema|电影', music:'concert|音乐|演唱会',
    family:'家人|家庭', 家庭:'family', 旅行:'travel|vacation|flight',
    gratitude:'grateful|thankful|感恩', writing:'wrote|写作', shopping:'购物|买东西',
  }
  const stop = new Set('the and that this with from have for was had are you she they not but today yesterday about what when our his her some then were just would into there very also 我们 他们 今天 这个 一个 自己 没有 觉得 时候 还是 因为 所以 就是 但是'.split(' '))
  function terms(text) {
    const words = new Set()
    for (const part of text.match(/\p{Script=Han}+|[\p{Script=Latin}\d]+/gu) || []) {
      if (/\p{Script=Han}/u.test(part)) {
        const chars = Array.from(part)
        for (let i=1;i<chars.length;i++) words.add(chars[i-1]+chars[i])
      } else if (part.length>=3 && /[a-z]/.test(part)) words.add(part)
    }
    for (const word of stop) words.delete(word)
    return words
  }
  function build(stories) {
    const postings = new Map(), sizes = new Map()
    for (const x of stories) {
      if (!x.journal || !x.entryTags.length) continue
      const words = terms(clean([x.raw.title,x.note].join(' ').slice(0,4000)))
      sizes.set(x,words.size)
      for (const word of words) {
        if (!postings.has(word)) postings.set(word,[])
        postings.get(word).push(x)
      }
    }
    indexes.set(stories,{postings,sizes})
    return indexes.get(stories)
  }
  function matches(text, phrase) {
    if (phrase.length<2) return false
    if (/\p{Script=Han}/u.test(phrase)) return text.includes(phrase)
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
    return new RegExp('(?:^|[^a-z0-9])'+escaped+'(?:$|[^a-z0-9])').test(text)
  }
  function find(stories, names, id, content) {
    const text = clean(content.slice(0,8000))
    if (!text) return []
    const scores = new Map()
    for (const name of names) {
      const key = clean(name)
      const spaced = clean(name.replace(/([a-z])([A-Z])/g,'$1 $2'))
      if (matches(text,key) || (spaced!==key && matches(text,spaced)))
        scores.set(key,100)
      else if (Object.hasOwn(clues,key) && clues[key].split('|').some(term=>matches(text,term)))
        scores.set(key,70)
    }
    // Ignore common vocabulary. Require multiple shared words and prefer
    // independent support from several journals over a single long entry.
    const {postings,sizes} = indexes.get(stories) || build(stories)
    const overlap = new Map(), support = new Map(), signals = new Map()
    const query = terms(text)
    for (const word of query) {
      const entries = postings.get(word)
      if (!entries || entries.length>Math.max(4,stories.length*0.06)) continue
      const frequency = new Map()
      let total = 0
      for (const x of entries) if (x.id!==id) {
        overlap.set(x,(overlap.get(x)||0)+1)
        total++
        for (const tag of x.entryTags) {
          const key = clean(tag)
          frequency.set(key,(frequency.get(key)||0)+1)
        }
      }
      // A recurring phrase can identify a topic even across unrelated stories.
      for (const [key,n] of frequency) if (n>=3 && n/total>=0.7)
        signals.set(key,(signals.get(key)||0)+Math.min(8,n))
    }
    for (const [x,count] of overlap) if (count>=3 && count/Math.sqrt(sizes.get(x)*query.size)>=0.08) for (const tag of x.entryTags) {
      const key = clean(tag)
      support.set(key,(support.get(key)||0)+Math.min(5,count))
    }
    for (const [key,n] of signals) if (n>=5)
      scores.set(key,(scores.get(key)||0)+Math.min(60,30+n))
    for (const [key,weight] of support) if (weight>=4)
      scores.set(key,(scores.get(key)||0)+Math.min(30,weight))
    return names.filter(n=>scores.has(clean(n))).sort((a,b)=>scores.get(clean(b))-scores.get(clean(a)))
  }
  return {find}
})()

;
'use strict'
// Choosing names is local. Only the review screen can change memory tags.
window.JournalMergeView = function ({
  root,
  state,
  data,
  revision,
  people,
  byPerson,
  displayDate,
  matches,
  markPair,
  get,
  esc,
  icon,
  confirm,
  scrollTop,
}) {
  const $ = (selector) => root.querySelector(selector)
  const action = (id, title, kind = 'le-go') =>
    `<button type="button" class="${kind}" id="lm-${id}">${title}</button>`
  const count = (n) => n + (n === 1 ? ' memory' : ' memories')
  const names = (state.names ??= new Set(state.ref && people.includes(state.ref) ? [state.ref] : []))
  for (const name of names) if (!people.includes(name)) names.delete(name)
  const error = (message) => {
    $('#lm-error').textContent = message
    $('#lm-error').scrollIntoView({ block: 'nearest' })
  }
  const alert = '<p id="lm-error" role="alert"></p>'
  function showSuggestions(selectPair) {
    const related = (pair) => !state.ref || pair.names.includes(state.ref)
    const active = matches.active.filter(related)
    const dismissed = matches.dismissed.filter(related)
    const container = $('#lm-suggestions')
    const limit = matchMedia('(max-width:759px)').matches ? 1 : 2
    const more = active.length - limit
    function person(name) {
      const memories = byPerson(name)
      const latest = memories[0]
      return `<div class="lm-sample">
        <strong>${esc(name)}</strong><span>${count(memories.length)}</span>
        <small>${esc(displayDate(latest))} · ${esc(latest.title)}</small>
      </div>`
    }
    function card({ names: pair, reason }, index) {
      const together = byPerson(pair[0]).some((story) => story.people.includes(pair[1]))
      return `<article class="lm-match" aria-label="${esc(pair.join(' · '))}">
        <p class="lm-reason">${icon('search', 15)}${esc(reason)}</p>
        ${pair.map(person).join('')}
        ${together ? '<p class="le-mini">Both names appear together in a memory.</p>' : ''}
        <div class="lm-pair-actions">
          <button type="button" data-dismiss="${index}">Different people</button>
          <button type="button" data-pair="${index}" class="le-ghost">Select pair ${icon('arrow', 15)}</button>
        </div>
      </article>`
    }
    const list = state.allMatches ? active : active.slice(0, limit)
    container.innerHTML = `
      ${
        active.length
          ? `<details id="lm-found" ${state.showMatches === false ? '' : 'open'}>
        <summary>Suggested matches <span>${active.length}</span></summary>
        <p class="le-mini">Select a pair to review. Nothing merges until you confirm.</p>
        <div class="lm-cards">${list.map(card).join('')}</div>
        ${more > 0 ? action('more', state.allMatches ? 'Show fewer' : 'Show all ' + active.length + ' matches', 'le-link') : ''}
      </details>`
          : `<p class="le-mini">${dismissed.length ? 'No more suggested matches.' : 'No suggested matches. You can still choose names below.'}</p>`
      }
      ${
        dismissed.length
          ? `<details id="lm-dismissed" ${state.showDismissed ? 'open' : ''}>
        <summary>Different people (${dismissed.length})</summary>
        ${dismissed
          .map(
            ({ names }, index) => `<div class="lm-ignored">
          <span>${names.map(esc).join(' · ')}</span><button type="button" class="le-link" data-restore="${index}">Restore</button>
        </div>`,
          )
          .join('')}
      </details>`
          : ''
      }
      <p class="lm-feedback" role="alert">${esc(state.matchError)}</p>`
    state.matchError = ''
    container.onclick = (event) => {
      const button = event.target.closest('button')
      if (!button) return
      const { pair, dismiss, restore } = button.dataset
      if (pair != null) {
        state.showMatches = false
        state.showDismissed = false
        selectPair(active[pair].names)
      } else if (button.id === 'lm-more') {
        state.allMatches = !state.allMatches
        state.showMatches = true
        showSuggestions(selectPair)
        if (!state.allMatches) $('#lm-found').scrollIntoView({ block: 'start' })
      } else if (dismiss != null || restore != null) {
        state.showDismissed = Boolean($('#lm-dismissed')?.open)
        button.textContent = 'Saving…'
        markPair(
          revision,
          restore != null ? dismissed[restore].names : active[dismiss].names,
          restore != null,
        )
      }
    }
    for (const [id, field] of [
      ['#lm-found', 'showMatches'],
      ['#lm-dismissed', 'showDismissed'],
    ]) {
      const group = $(id)
      if (group)
        group.ontoggle = () => {
          if (group.isConnected) state[field] = group.open
        }
    }
  }
  function choose() {
    if (state.rename) {
      root.innerHTML = `<section class="lm-review le-length">
        <div class="lm-selection">
          <label class="le-field">Display name<input id="lm-custom" autocomplete="off" value="${esc(state.custom ?? state.ref)}"></label>
          <p>Rename this person in People and any linked memories. Titles and notes stay unchanged.</p>
          ${action('review', 'Review changes ' + icon('arrow', 16))}
        </div>${alert}</section>`
      const input = $('#lm-custom')
      input.oninput = () => {
        state.custom = input.value
        $('#lm-error').textContent = ''
      }
      $('#lm-review').onclick = () => review(false)
      if (state.mergeMessage) error(state.mergeMessage)
      state.mergeMessage = ''
      return
    }
    const last = data.lastPeopleMerge
    root.innerHTML = `<section id="lm-suggestions" aria-label="Possible duplicates"></section><div class="lm-choose">
      <section>
        <h2>Which names belong to one person?</h2>
        <label class="lm-search">${icon('search', 18)}<input type="search" id="lm-search" aria-label="Search people" placeholder="Search by name" autocomplete="off" spellcheck="false" value="${esc(state.filter)}"></label>
        <div id="lm-names" role="group" aria-label="Names to merge"></div>
      </section>
      <section class="lm-summary">
        <div class="lm-selection">
          <h3 id="lm-total" tabindex="-1" aria-live="polite"></h3>
          <div id="lm-chips"></div>
          <label class="le-field">Name to keep<select id="lm-keep"></select></label>
          <label class="le-field" id="lm-new" hidden>New display name<input id="lm-custom" autocomplete="off" placeholder="Full name" value="${esc(state.custom)}"></label>
          ${action('review', 'Review changes ' + icon('arrow', 16))}
        </div>
        ${last ? `<div class="lm-last"><span class="le-mini">${last.names?.length === 1 ? 'Last rename' : 'Last merge'}</span><strong>${esc(last.keep)}</strong>${action('undo', last.names?.length === 1 ? 'Undo last rename' : 'Undo last merge', 'le-link')}</div>` : ''}
        ${alert}
      </section>
    </div>`
    const search = $('#lm-search'),
      choices = $('#lm-names'),
      keep = $('#lm-keep')
    function filter() {
      const q = search.value.trim().toLowerCase()
      const matches = people.filter((name) => name.toLowerCase().includes(q))
      if (!q) matches.sort((a, b) => Number(names.has(b)) - Number(names.has(a)))
      choices.innerHTML =
        matches
          .map((name) => {
            const stories = byPerson(name)
            return `<label class="lm-name">
          <input type="checkbox" value="${esc(name)}" aria-label="${esc(name)}" ${names.has(name) ? 'checked' : ''}>
          <span><strong>${esc(name)}</strong><small>${esc(stories[0]?.title)}</small></span>
          <span class="le-mini">${count(stories.length)}</span>
        </label>`
          })
          .join('') || '<p class="le-mini">No matches. Try another spelling.</p>'
      choices.scrollTop = 0
    }
    function syncKeep() {
      state.keep = keep.value
      $('#lm-new').hidden = keep.value !== ''
      $('#lm-review').disabled = names.size < 2 || (!keep.value && !$('#lm-custom').value.trim())
    }
    function selection() {
      $('#lm-error').textContent = ''
      $('#lm-total').textContent = names.size ? names.size + ' selected' : 'Select at least two names'
      $('#lm-chips').innerHTML = Array.from(
        names,
        (name) =>
          `<button type="button" value="${esc(name)}" aria-label="Remove ${esc(name)}">${esc(name)} ${icon('close', 14)}</button>`,
      ).join('')
      const current = state.keep
      keep.innerHTML =
        Array.from(names, (name) => `<option value="${esc(name)}">${esc(name)}</option>`).join('') +
        (names.size
          ? '<option value="">Use a different name…</option>'
          : '<option value="">Choose names first</option>')
      keep.disabled = !names.size
      if ((current === '' && state.useCustom) || names.has(current)) keep.value = current
      if (!names.size) state.useCustom = false
      syncKeep()
      $('#lm-new').hidden = !names.size || keep.value !== ''
    }
    search.oninput = () => {
      state.filter = search.value
      filter()
    }
    choices.onchange = (e) => {
      const box = e.target
      if (box.checked) names.add(box.value)
      else names.delete(box.value)
      selection()
    }
    $('#lm-chips').onclick = (e) => {
      const chip = e.target.closest('button')
      if (!chip) return
      names.delete(chip.value)
      for (const box of choices.querySelectorAll('input')) if (box.value === chip.value) box.checked = false
      selection()
    }
    keep.onchange = () => {
      state.useCustom = !keep.value
      syncKeep()
      if (state.useCustom) $('#lm-custom').focus()
    }
    $('#lm-custom').oninput = (e) => {
      state.custom = e.target.value
      syncKeep()
    }
    $('#lm-review').onclick = () => review(false)
    if (last) $('#lm-undo').onclick = () => review(true)
    showSuggestions((pair) => {
      names.clear()
      for (const name of pair) names.add(name)
      state.keep = pair[0]
      state.custom = state.filter = ''
      state.useCustom = false
      choose()
      scrollTop()
      $('#lm-total').focus({ preventScroll: true })
      $('.lm-selection').scrollIntoView({ block: 'nearest' })
    })
    filter()
    selection()
    if (state.mergeMessage) {
      error(state.mergeMessage)
      state.mergeMessage = ''
    }
  }
  function review(undo) {
    let plan
    try {
      plan = undo
        ? PeopleMerge.undo(data)
        : state.rename
          ? PeopleMerge.rename(data, state.ref, state.custom ?? state.ref)
          : PeopleMerge.plan(data, [...names], state.keep || state.custom)
    } catch (e) {
      error(e.message)
      return
    }
    const visible = plan.changes.filter((c) => get(c.id))
    const privateCount = plan.changes.length - visible.length
    const title = undo
      ? 'Restore the original names?'
      : state.rename
        ? 'Rename to ' + plan.keep + '?'
        : 'Keep ' + plan.keep + '?'
    const caption = undo ? 'Original names' : state.rename ? 'Current name' : 'Selected names'
    const affected = count(plan.changes.length)
    const undoNotice =
      !undo && data.lastPeopleMerge
        ? '<p class="le-mini">This replaces the previous undo. Only the latest rename or merge can be undone.</p>'
        : ''
    root.innerHTML = `<section class="lm-review le-length">
      <div class="lm-selection">
        <h2>${esc(title)}</h2>
        <div><span class="le-mini">${caption}</span><div class="lm-list">${plan.names.map((name) => `<span>${esc(name)}</span>`).join('')}</div></div>
        <p>${plan.changes.length ? (undo ? 'Restore the previous People tags in ' : 'Update People tags in ') + affected + ' across your journal.' : 'Only the names in People change. No memories need updating.'} Notes and titles stay unchanged.</p>
        ${undo ? '' : '<p class="le-mini">Searching an old name will find the person you keep. Each memory will list them once.</p>'}
        ${privateCount ? `<p class="le-mini">Includes ${count(privateCount)} outside the timeline. Hidden and archived memories will stay that way.</p>` : ''}
        ${undoNotice}
      </div>
      <div class="lm-actions">${action('edit', 'Go back', 'le-ghost')}${action('confirm', undo ? 'Restore names' : state.rename ? 'Save name' : 'Merge people')}</div>
      ${alert}
      ${visible.length ? '<h3>Memories that will change</h3>' : ''}
      ${visible
        .map((c) => {
          const story = get(c.id)
          const date = story.period.endsWith('-00') ? story.date.slice(0, 4) : story.date
          return `<article class="lm-change"><div class="le-mini">${esc(date)}</div><strong>${esc(story.title)}</strong>
          <div class="lm-before">${esc(c.before)}</div>
          <div class="lm-after">${icon('arrow', 16)}<span>${esc(c.after)}</span></div></article>`
        })
        .join('')}
    </section>`
    $('#lm-edit').onclick = () => {
      choose()
      scrollTop()
    }
    $('#lm-confirm').onclick = () => confirm(revision, plan, undo)
    scrollTop()
  }
  choose()
}

;
'use strict'
// Only user-editable entry fields participate in restoration. The client keeps
// current identifiers, bookmarks, import evidence, archive state and metadata.
window.JournalRecovery = function ({ app, replica, native, browser, esc, notify, render }) {
  const fields = {
    date: 'Date', entryTime: 'Time', endDate: 'End date', exactDate: 'Exact date',
    mood: 'Mood', energy: 'Energy', title: 'Title', notes: 'Notes', noteFormat: 'Journal formatting', area: 'Primary area', areas: 'Life areas', areasFromTags: 'Life areas assigned by tags',
    people: 'People', sourceColumn: 'Topic', lesson: 'Lesson', action: 'Next step',
  }
  const show = (key, value) => esc(Array.isArray(value) ? (key === 'areas' ? window.orderLifeAreas(value) : value).join(', ') : value === true ? 'Yes' : value === false ? 'No' : value || '—')
  const format = (date) => new Date(date).toLocaleString()
  async function service(kind, fields = {}) {
    if (browser) return window.LifePrivacy.action(kind, fields)
    const reply = await native({ op: 'service', kind, ...fields })
    if (reply.status !== 200) throw new Error('Unavailable')
    return reply.value
  }
  let activeCode, expiry
  const controls = () => `<section class="le-block le-safety">
    <h2>Privacy and recovery</h2>
    ${browser ? `<div class="le-split"><label for="le-delay">Lock after inactivity</label>
    <select id="le-delay" class="le-select" disabled>${[1, 5, 15, 30].map(n =>
      `<option value="${n}">${n} minute${n === 1 ? '' : 's'}</option>`).join('')}</select></div>
    <div class="le-row"><button type="button" id="le-lock" class="le-ghost">Lock now</button>
    </div>` : '<div class="le-row"><button type="button" id="le-code" class="le-ghost">Get browser code</button></div>'}
    <output id="le-code-result"></output>
    <details id="le-backups"><summary>Encrypted backups</summary>
    <p class="le-mini" role="status"></p></details></section>`
  function setupBrowserLock() {
    const delay = app.querySelector('#le-delay')
    const minutes = () => Promise.resolve({ minutes: window.LifePrivacy.minutes })
    minutes().then(result => {
      delay.value = String(result.minutes || 5)
      delay.disabled = false
    }).catch(() => notify('Couldn’t read lock settings.'))
    delay.onchange = async () => {
      const value = Number(delay.value)
      delay.disabled = true
      try {
        const result = await window.LifePrivacy.action('delay', { minutes: value })
        delay.value = String(result.minutes)
        notify('Lock time saved')
      } catch {
        delay.value = String((await minutes()).minutes)
        notify('Couldn’t change the lock time.')
      } finally { delay.disabled = false }
    }
    app.querySelector('#le-lock').onclick = () => window.LifePrivacy.lock()
  }
  function setup() {
    if (!app.querySelector('#le-backups')) {
      activeCode = null
      clearTimeout(expiry)
      return
    }
    if (browser) setupBrowserLock()
    const code = app.querySelector('#le-code')
    const output = app.querySelector('#le-code-result')
    if (activeCode) output.textContent = activeCode
    if (code) code.onclick = async () => {
      code.disabled = true
      output.textContent = 'Requesting a code…'
      try {
        const reply = await service('code')
        if (!/^\d{8}$/.test(reply.code)) throw new Error()
        if (!app.querySelector('#le-code-result')) return
        activeCode = reply.code + ' · Valid once for two minutes'
        app.querySelector('#le-code-result').textContent = activeCode
        clearTimeout(expiry)
        expiry = setTimeout(() => {
          activeCode = null
          const current = app.querySelector('#le-code-result')
          if (current) current.textContent = 'Code expired'
        }, reply.seconds * 1000)
      } catch { output.textContent = 'Connect to your journal and try again.' }
      finally { code.disabled = false }
    }
    const backups = app.querySelector('#le-backups')
    backups.ontoggle = async () => {
      if (!backups.open) return
      const message = backups.querySelector('p')
      message.textContent = 'Checking…'
      try {
        const { receipt } = await service('backup')
        const age = Date.now() - Date.parse(receipt.verifiedAt)
        message.textContent = !receipt.verifiedAt ? 'No verified backup reported yet.' :
          `${age > 36 * 3600000 ? 'Backup overdue. ' : ''}Last encrypted backup and restore check · ${format(receipt.verifiedAt)} · ${receipt.entries} entries · Revision ${receipt.revision}` +
          (receipt.revision < replica.cache.revision ? '. Newer changes are waiting for backup.' : '')
      } catch { message.textContent = 'Backup status unavailable. Try again when online.' }
    }
  }
  function history() {
    const box = app.querySelector('#le-history')
    if (!box) return
    const id = box.dataset.id
    const list = box.querySelector('section')
    const visible = () => box.isConnected && (!box.matches('details') || box.open)
    const load = async () => {
      if (!visible()) return
      list.textContent = 'Checking earlier revisions…'
      try {
        const { revision, versions, truncated } = await service('history', { id })
        if (!visible()) return
        const cache = replica.cache
        const current = cache.data.events.find(e => e.id === id)
        if (!current || current.archived || cache.revision !== revision || cache.pending.length) {
          list.textContent = 'Sync your changes, then reopen entry history.'
          return
        }
        list.replaceChildren()
        for (const { revision: number, event } of versions) {
          if (event.id !== id || event.entryType !== current.entryType || !event.area) continue
          const changed = {}
          for (const key of Object.keys(fields)) {
            const value = event[key] ?? (key === 'areas' ? [event.area] : ['exactDate','areasFromTags'].includes(key) ? false : '')
            const next = key === 'people' ? PeopleMerge.normalize(cache.data, value) : value
            if ((key in event || key in current) && !Journal.equal(current[key], next)) changed[key] = next
          }
          if (!Object.keys(changed).length) continue
          const restored = { ...current, ...changed }
          if (Journal.hidden(restored, cache.data)) continue
          const section = document.createElement('details')
          section.className = 'le-version'
          section.innerHTML = `<summary>Revision ${number} · ${esc(event.date)}</summary>
            ${Object.entries(changed).map(([key, value]) => `<h3>${fields[key]}</h3>
            <p>Current</p><blockquote>${show(key, current[key])}</blockquote>
            <p>Earlier</p><blockquote>${show(key, value)}</blockquote>`).join('')}
            <button type="button" class="le-ghost">Restore these changes</button>`
          const button = section.querySelector('button')
          button.onclick = async () => {
            if (button.textContent === 'Restore these changes') {
              button.textContent = 'Confirm restore of revision ' + number
              return
            }
            button.disabled = true
            try {
              if (replica.cache !== cache || cache.pending.length) throw new Error()
              const data = { ...cache.data, events: cache.data.events.map(e => e.id === id ? restored : e) }
              await replica.applyReviewed(revision, data)
              if (box.isConnected) render()
              notify('Earlier version restored')
            } catch {
              list.textContent = 'Restore unconfirmed. Sync and review the entry again.'
            }
          }
          list.append(section)
        }
        if (!list.children.length) list.textContent = 'No earlier editable version was found.'
        if (truncated) list.append(' Some large revisions were omitted.')
      } catch { list.textContent = 'History unavailable. Reopen when connected.' }
    }
    if (box.matches('details')) box.ontoggle = load
    else load()
  }
  return { controls, mount() { setup(); history() } }
}

;
'use strict'
window.LifeCompassDashboard = function lifeDashboard({
  healthCard,freedomCard,experiments,dreams,rhythmDashboard,bookshelf,legacy,relationships,lifeValues,lifeFocus,state,now,stories,goals,records,settings,reflections,esc,btn,link,I,cover,num,longdate,meta,reviewPeriod,
  adjacentReview,reviewKinds,reviewKey,drafts,balanceData,percentage,progress,livePlan,consistency,
  supportInfo,milestoneLines,goalIds,quarterRate,quarterPlanView,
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
    vision:['Vision & priorities','sun'],
    goals:['Goal health','leaf'],
    commitments:['Commitment progress','check'],
    balance:['Life balance','compare'],
    attention:['Needs my attention','clock'],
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
    cover(window.LifeJournalWeb?'Life Compass Home':'Full Dashboard',q.label+' · '+num(days,'day')+' left')
    const focusText = priorities.length?priorities.join(' · '):goals.vision?.title||'Set your priorities for '+q.label
    const notice = active.filter(x=>['At risk','Needs attention','No supporting commitments'].includes(x.health)).length
    const counts = plans.filter(x=>x.met).length
    const next = calendar.find(x=>x.draft)||calendar.filter(x=>!x.saved && !x.legacy).sort((a,b)=>a.period.end.localeCompare(b.period.end))[0]
    const top = window.orderLifeAreas(ranked.filter(r=>r.share>0).slice(0,2),r=>r.name)
    const summary = {
      vision:focusText,
      goals:active.length?`${active.length} active · ${notice} ${notice===1?'needs':'need'} attention`:'Start with a goal',
      commitments:plans.length?`${counts} of ${plans.length} targets met · ${plans.filter(r=>r.soon).length} due soon`:'Create a commitment',
      balance:top.length?top.slice(0,2).map(r=>r.name+' '+Number(r.share.toFixed(1))+'%').join(' · '):'No tagged memories in 30 days',
      attention:visible.length?num(visible.length,'item')+' · '+visible[0].name:'No open reminders',
      growth:num(learned.length,'lesson')+' · '+num(bookmarked.length,'bookmark'),
      calendar:next?`${next.kind} · ${next.label}`:'All current reviews saved',
    }
    const extras = {
      vision:goals.vision && priorities.length?short(goals.vision.title,70):source?'From '+source.raw.reviewPeriod.label:'Life Vision & Goals',
      goals:num(active.filter(x=>x.health==='On track').length,'goal')+' on track · '+due.length+' milestones due',
      commitments:plans[0]?short(plans[0].p.title,35)+' · '+plans[0].count+' / '+plans[0].p.target:'Track daily through yearly targets',
      balance:'Recorded activity · past 30 days',
      attention:waiting.length?waiting.length+' deferred':'Review goals, decisions and next steps',
      growth:learned[0]?short(learned[0].lesson,70):num(decided.length,'decision'),
      calendar:'Weekly · Monthly · Quarterly · Yearly',
    }
    const tile = key=>btn('dashOpen',`<span class="lc-token">${I(sections[key][1],20)}</span>
      <span class="lc-copy"><strong>${esc(title(key))}</strong><span>${esc(summary[key])}</span>
        <small>${esc(extras[key])}</small>
        ${key==='balance' && top.length?bar(top[0].share,top[0].target):''}
        ${key==='commitments' && plans.length?bar(plans[0].count*100/plans[0].p.target):''}</span>${I('right',17)}`,'lc-tile lc-'+key,key)
    return lifeFocus().compassHome({
      daily:()=>lifeFocus().dashboard(), mind:()=>legacy?.().mindCard?.(), joy:()=>legacy?.().joyCard?.(),
      future:()=>legacy?.().presentCard?.(), freedom:freedomCard, health:healthCard, rhythm:rhythmDashboard,
      values:()=>lifeValues().dashboard(), people:()=>relationships?.().dashboard(),
      story:()=>legacy?.().dashboard(), books:()=>bookshelf?.().dashboard(),
      dreams:()=>dreams?.().dashboard(), experiments:()=>experiments?.().dashboard(),
      overview:()=>`<div class="lc-board">${Object.keys(sections).map(tile).join('')}
      <div class="lc-actions">${action('write',drafts.new?'Continue journal':'Write journal')}${action('new','Record event')}
      ${action('dashOpen','Log completion','commitments')}${action('goalEdit','Add goal')}${action('decide','Record decision')}
      ${action('dashOpen','Start reflection','calendar')}${action('people','People')}</div></div>`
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

;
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
            i && prev.why!==v.why?'Purpose changed':'',i && prev.steps!==v.steps?'Milestones revised':''].filter(Boolean)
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
        `<div class="le-row">${action('goalEdit','Add goal')}${action('vision','Life Vision & Goals')}</div>`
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

;
'use strict'
// Keep plans outside the journal until a reflection is explicitly saved.
window.LifeFocus = function lifeFocus({
  compassLinks,
  fromToday,showIdeal,defaultAreas,timeSnapshot,timeStats,timeBusy,timeFailure,duration,connections,state,now,data,stories,areas,plans,goals,goalIds,meta,reviewPeriod,adjacentReview,
  quarterPlan,quarterRate,progress,planId,esc,btn,link,I,cover,longdate,compact,
  drafts,draftsReadable,persistDrafts,change,undo,render,savePlanEdit,notify,
}) {
  const statuses=['Unfinished','Partially completed','Completed','Rescheduled','Released']
  const {morning,evening,steps,ahead}=Journal.dailyPrompts
  const adjustmentPrompt=steps[steps.length-1]
  const labels={fwPage:'My Day in One Page',fwOrdinary:'Ordinary Days Worth Remembering',fwPatterns:'Daily Patterns & Discoveries',fwAlign:'Am I Living the Life I Want?',fwHome:'My Daily Life Compass',fwWeek:'My weekly focus',fwDay:'Good Morning — My Daily Direction',fwEvening:'Good Evening — My Daily Reflection',fwTrack:'Follow-through'}
  const weekly=d=>reviewPeriod('Weekly',d)
  const store=data.focus||{}
  const dayKey=d=>'day:'+d
  const weekKey=d=>'week:'+weekly(d).start
  const view=state.view
  const date=labels[view] && Journal.validDate(state.ref)?state.ref:now
  const week=weekly(date)
  const key=view==='fwWeek'?weekKey(date):dayKey(date)
  const day=store[dayKey(date)]
  const priorities=store[weekKey(date)]?.items||[]
  const intentions=day?.items||[]
  const draftKey='focus:'+view+':'+(view==='fwWeek'?week.start:date)
  const draft=drafts[draftKey]
  const saved=stories.find(x=>x.raw.focusDate===date)
  const note=s=>`<p class="le-mini">${esc(s)}</p>`
  const button=(name,text,value='',style='le-ghost')=>btn(name,esc(text),style,value)
  const open=(name,text,d=date,style)=>button('fwOpen',text,name+':'+d,style)
  const box=(title,html)=>`<article class="lc-box"><h3>${esc(title)}</h3>${html}</article>`
  const row=html=>`<div class="le-row">${html}</div>`
  const fold=(label,body,expanded=false)=>`<details class="pg-fold"${expanded?' open':''}><summary>${esc(label)}</summary>${body}</details>`
  const items=(xs,fn,empty)=>xs.length?xs.map(fn).join(''):note(empty)
  const pick=(name,title,list,value='',placeholder='Independent')=>{
    const choices=placeholder?[[ '',placeholder ],...list]:[...list]
    if(value && !choices.some(([k])=>k===value)) choices.push([value,'Earlier link · keep'])
    return `<label class="le-field">${esc(title)}<select name="${name}">${choices.map(([k,v])=>
      `<option value="${esc(k)}" ${value===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`
  }
  const titleIcon = view==='fwWeek'?'🎯':view==='fwDay'?'☀️':undefined
  const text=(name,title,value='',multi=false)=>`<label class="le-field">${Journal.reviewPrompt(title,esc,name.startsWith('title')?titleIcon:undefined)}${multi?
    `<textarea name="${name}" rows="2">${esc(value)}</textarea>`:`<input name="${name}" value="${esc(value)}">`}</label>`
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
  const featuredPrompt=10
  const canToggle=x=>!x.to&&['Unfinished','Completed'].includes(x.status)
  function today() {
    state.asOf=now
    state.focusBase=day||null
    const tomorrow=adjacentReview({end:now},1)
    const morningDraft=drafts['focus:fwDay:'+now]
    const eveningDraft=drafts['focus:fwEvening:'+now]
    const checklist=intentions.map((x,i)=>{
      if(!canToggle(x))return describe(x)
      const done=x.status==='Completed'
      return btn('fwToggle',`<span class="fw-today-mark">${done?I('check',15):''}</span><span>${esc(x.title)}</span>`,
        'fw-today-check',i,`aria-pressed="${done}" aria-label="${esc(x.title)}"`)+trace(x)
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
    const content=items(intentions,describe,'Choose up to three intentions for today.')
    const focus=items(priorities,describe,'Choose what matters this week.')
    return `<section class="fw-banner">
      ${btn('fwOpen',`<span class="lc-token">${I('sun',21)}</span><span><strong>My Daily Life Compass</strong><br><small class="le-mini">Today &amp; This Week</small></span>${I('right',17)}`,'fw-heading','fwHome:'+now)}
      ${intentions.length||priorities.length?`<div class="fw-columns"><div><h4>Today</h4>${content}</div><div><h4>This week</h4>${focus}</div></div>`:note(longdate(now)+' · Start with one intention or a weekly priority.')}
      ${row(open('fwDay','Plan my day',now,'le-go')+open('fwAlign','Evening alignment')+open('fwWeek','Weekly focus')+open('fwTrack','Log completion')+
        open('fwEvening',saved?'View reflection':'Write a reflection')+button('dashReview','Review my week','Weekly:'+now))}</section>`
  }
  const sections={
    week:['Weekly Focus',()=>items(priorities,x=>link('fwOpen',x.title,'fwWeek:'+date),'')+open('fwWeek','Weekly focus')],
    plans:['Today’s plans',()=>items(intentions,x=>link('fwOpen',x.title,'fwTrack:'+date),'')+link('rhIdeal','My Ideal Week')],
    goals:['Goals',()=>goalIds.filter(k=>goals[k].status==='Active').map(k=>link('seeGoal',goals[k].title,k)).join('')+link('vision','Life Vision & Goals')],
    commitments:['Commitments',()=>planChoices.filter(([k])=>data.commitments[k].plan.status==='Active').map(([k,t])=>link('seePlan',t,k)).join('')+link('commitments','Personal Commitments')],
    health:['Health',()=>link('haHome','Health, Longevity & Healthy Aging')],
    learning:['Learning',()=>link('lsLearning','My Learning Journey')],
    people:['People',()=>link('relationships','Relationships & Connections')],
    joy:['Enjoyment',()=>link('lsJoy','Joy & Happiness')],
    memories:['Memories',()=>stories.filter(x=>x.date===date&&!meta.has(x.id)).map(x=>link('read',x.title,x.id)).join('')+link('write','Write journal')]
  }
  const layout=[...(window.dailyLayout||[])]
  for(const k of Object.keys(sections)) if(!layout.includes(k)&&!layout.includes('-'+k))layout.push(k)
  const homeNames={daily:'My Daily Life Compass',mind:'Learning',joy:'Joy & Happiness',future:'My Future Life',
    freedom:'Financial freedom',health:'Health',rhythm:'Life rhythm',values:'Values',people:'Relationships',
    story:'Life story',books:'Bookshelf',dreams:'Dreams',experiments:'Experiments',overview:'Goals, reviews & quick actions'}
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
    return row(open('fwPage',labels.fwPage,now,'le-go')+open('fwOrdinary',labels.fwOrdinary)+open('fwPatterns',labels.fwPatterns))+
      fold('Customize this dashboard on this device',controls+button('fwHomeLayout','Restore default layout','reset'),state.homeCustomize)+
      homeOrder.filter(k=>Object.hasOwn(cards,k)).map(k=>cards[k]?.()||'').join('')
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
    return '<h3>My Today Dashboard</h3>'+fold('Customize on this device',controls,state.dailyCustomize)+
      '<div class="fw-columns">'+cards+'</div>'
  }
  function home() {
    const tile=(name,icon,sub)=>btn('fwOpen',`<span class="lc-token">${I(icon,21)}</span><span class="lc-copy"><strong>${esc(labels[name])}</strong><span>${esc(sub)}</span></span>${I('right',17)}`,'lc-tile',name+':'+date)
    const drafting=name=>drafts['focus:'+name+':'+(name==='fwWeek'?week.start:date)]?'Continue draft · ':''
    return `<div class="pg-menu fw-menu">
      ${tile('fwPage','calendar','Plans, people, memories and reflection')}
      ${tile('fwOrdinary','bookmark','Revisit small moments you saved')}
      ${tile('fwPatterns','leaf','Explore the days behind a pattern')}
      ${tile('fwWeek','calendar',drafting('fwWeek')+(priorities.length?priorities.length+' planned':week.label))}
      ${tile('fwDay','sun',drafting('fwDay')+(intentions.length?intentions.length+' planned':'Plan my day'))}
      ${tile('fwEvening','book',drafting('fwEvening')+(saved?'View saved reflection':'Look back on today'))}
      ${tile('fwAlign','leaf','My intended day, actual time and tomorrow’s adjustment')}
      ${tile('fwTrack','check','Update intentions or log a completion')}
      ${btn('dashReview',`<span class="lc-token">${I('leaf',21)}</span><span class="lc-copy"><strong>Weekly review &amp; planning</strong><span>Look back and choose next week’s focus</span></span>${I('right',17)}`,'lc-tile','Weekly:'+date)}
      </div>`+todayBoard()+Object.keys(drafts).filter(k=>k.startsWith('focus:')).map(k=>{
        const [,name,d]=k.split(':')
        return link('fwOpen','Continue draft · '+labels[name]+' · '+d,name+':'+d)
      }).join('')
  }
  function form(body,label) {
    return `<form id="fw-form" class="le-form">${body}
      <p class="le-mini" id="fw-draft" role="status">${!draftsReadable?'Local drafts are unavailable. Save before leaving.':draft?'Draft restored.':'Changes stay in a local draft until you save.'}</p>
      <p class="le-error" role="alert"></p>${row(button('fwSave',label,'','le-go')+button('back','Back')+
        (draft?button('fwDiscard',state.discarding===draftKey?'Confirm discard':'Discard draft') :''))}</form>`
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
  function planner(base) {
    const isWeek=view==='fwWeek'
    const quarter=reviewPeriod('Quarterly',date)
    const snapshot=stories.find(x=>x.raw.quarterSnapshot?.next===quarter.label)
    const goalsList=goalIds.map(k=>[k,[goals[k].horizon,goals[k].title].filter(Boolean).join(' · ')])
    const quarterItems=data.dashboardSettings?.['focus:'+quarter.start]?.items??snapshot?.raw.quarterSnapshot.plan?.priorities??[]
    const lessons=stories.filter(x=>x.lesson.trim()).map(x=>[x.id,x.lesson])
    const list=base?.items||[]
    const source=goalIds.includes(state.fromGoal)?goals[state.fromGoal]:null
    const slot=source&&!draft&&list.length<3?list.length:-1
    const seedTitle=source?.horizon===(isWeek?'Weekly':'Daily')&&!list.some(x=>x.title===source.title)?source.title:''
    const hint=source&&draft?'Finish your existing draft before adding another item from this goal.':
      source&&slot<0?'All three spaces are filled. Choose another date or link an existing item.':''
    const carry=isWeek?earlier().filter(x=>!list.some(y=>y.fromPriority===x.id)):[]
    const fields=[0,1,2].map(i=>{
      const x=list[i]||(i===slot?{goal:state.fromGoal,title:seedTitle}:{})
      const name=isWeek?'Priority '+(i+1):i?'Intention '+(i+1):
        date===now?'What matters most today?':'What matters most on '+longdate(date)+'?'
      if(x.status==='Rescheduled') return box(x.title,note('Rescheduled to '+x.to)+open('fwTrack','View new date',x.to))
      const connections=pick('goal'+i,'Supporting goal',goalsList,x.goal,isWeek?'Independent':'No direct goal')+
        (isWeek?
        pick('quarter'+i,quarter.label+' priority',quarterItems.map(s=>[s,s]),x.quarter)+
        pick('lesson'+i,'Lesson',lessons,x.lesson):
        pick('priority'+i,'Weekly priority',priorityChoices,x.priority))+
        pick('plan'+i,'Commitment',planChoices,x.plan)
      const links=[x.goal&&goals[x.goal]?.title,x.quarter,x.lesson&&stories.find(s=>s.id===x.lesson)?.lesson,
        priorityChoices.find(([k])=>k===x.priority)?.[1],data.commitments?.[x.plan]?.plan.title].filter(Boolean)
      return `<div class="fw-slot">${text('title'+i,name,x.title||(isWeek&&i===list.length?state.rhPriority:''))}
        ${isWeek?`<div class="le-pair">${pick('area'+i,'Life area',window.orderLifeAreas(areas).map(a=>[a,a]),x.area,'Optional')}${pick('status'+i,'Progress',statuses.filter(s=>s!=='Rescheduled').map(s=>[s,s]),x.status||'Unfinished','')}</div>`:''}
        ${fold(links.length?links.join(' · '):'Add optional links',connections,
          i===slot||!!(draft?.fields?.['goal'+i]||draft?.fields?.['priority'+i]||draft?.fields?.['plan'+i]))}
        ${x.id?trace(x):''}
        ${x.from?note('Moved from '+x.from):''}${x.fromPriority?note('Carried forward from last week'):''}</div>`
    })
    const extraIntentions=slot>0||list.length>1||!!list[0]?.to||[1,2].some(i=>
      ['title','goal','priority','plan'].some(name=>draft?.fields?.[name+i]))
    const slots=isWeek?fields.join(''):fields[0]+fold('More intentions',fields.slice(1).join(''),extraIntentions)
    const prompts=isWeek?fold('Looking ahead',answers(ahead,base?.answers),true):
      fold('More morning questions',answers(morning,base?.answers),
        morning.some((_,i)=>draft?.fields?.['answer'+i]||base?.answers?.[i]))
    const linked=list.map(x=>{
      const lesson=stories.find(s=>s.id===x.lesson && s.lesson.trim())
      return note(x.title)+connections('item:'+x.id)+(goals[x.goal]?link('seeGoal',goals[x.goal].title,x.goal):'')+
        (data.commitments?.[x.plan]?link('seePlan',data.commitments[x.plan].plan.title,x.plan):'')+
        (lesson?link('read',lesson.lesson,lesson.id):'')+
        (x.priority?open('fwWeek','Review weekly focus'):'')
    }).join('')
    const carryUI=carry.length?fold('Carry forward from last week',note('Choose unfinished priorities to copy into the available spaces. Nothing moves automatically.')+
      carry.map(x=>`<label class="fw-choice"><input type="checkbox" name="carry" value="${esc(x.id)}">${esc(x.title)}</label>`).join(''),true):''
    const intro=isWeek?'Choose up to three priorities. They can stand alone or connect to your longer-term plans.':''
    const latest=store[key]||null
    const stale=draft&&!Journal.equal(base,latest)?box('This plan changed on another device',
      note('Your draft is below. Compare it with the saved plan before discarding the draft.')+
      items(latest?.items||[],describe,'No items saved.')+planAnswers(latest,isWeek?ahead:morning)):''
    const yesterday=!isWeek&&adjustment?box(date===now?'Yesterday’s adjustment':'Adjustment from '+longdate(previous),
      note(adjustment)+button('fwCarryStep','Add to an empty intention')):''
    const savedAnswers=isWeek&&!stale?planAnswers(latest,ahead):''
    return stale+(hint?note(hint):'')+(isWeek?note(intro):'')+
      (savedAnswers?fold('Saved answers',savedAnswers):'')+
      form(yesterday+carryUI+slots+prompts,isWeek?'Save weekly focus':'Save intentions')+
      (isWeek?'':fold('Look at my plans and people',todayBoard(true)))+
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
    const line=(name,ms)=>'<div class="fw-line"><span>'+esc(name)+'</span><strong>'+duration(ms)+'</strong></div>'+
      '<meter style="width:100%" aria-label="'+esc(name)+'" max="'+total+'" value="'+ms+'"></meter>'
    const categories=[...byCategory].sort((a,b)=>b[1]-a[1]).map(([k,n])=>line(k||'Uncategorized',n)).join('')
    const names=[...new Set([...defaultAreas,...byArea.keys()])].filter(Boolean)
    const missing=names.filter(k=>!byArea.has(k))
    return source+stamp+'<h4>Tracked · '+duration(total)+'</h4>'+categories+
      '<h4>My Daily Life Balance</h4>'+names.filter(k=>byArea.has(k)).map(k=>line(k,byArea.get(k))).join('')+
      (byArea.has('')?line('Unmapped',byArea.get('')):'')+
      (missing.length?fold('No mapped time · '+missing.length,note(missing.join(' · '))+note('These activities may simply be untracked.')):'')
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
    function series(title,keys){
      const groups=new Map()
      for(const x of records)for(const k of keys(x).filter(Boolean)){
        if(!groups.has(k))groups.set(k,new Set())
        groups.get(k).add(x.date)
      }
      const repeated=[...groups].filter(([,ds])=>ds.size>1).sort((a,b)=>b[1].size-a[1].size)
      return box(title,items(repeated,([k,ds])=>fold(k+' · '+ds.size+' days',
        row([...ds].sort().reverse().map(d=>open('fwPage',longdate(d),d)).join(''))),'No repeats across recorded days yet.'))
    }
    return row([7,30,90].map(n=>button('fwSpan',n+' days',n,n===span?'le-go':'le-ghost')).join(''))+
      note(longdate(start)+' – '+longdate(date)+' · '+days.size+' days with entries. Each day counts once per group. Select a pattern to revisit its days.')+
      '<div class="fw-columns">'+series('People in my memories',x=>x.people)+series('Recurring journal tags',x=>x.entryTags)+
      series('Life areas in my memories',x=>x.tags.map(i=>areas[i]))+
      series('Moments I bookmarked',x=>x.fav?x.tags.map(i=>areas[i]):[])+'</div>'
  }
  function alignment(){
    const ideal=data.lifeRhythm?.['use:'+week.start]
    const weekday=(new Date(date).getUTCDay()+6)%7+1
    const next=adjacentReview({end:date},1)
    const reflectLabel=date===now?'Reflect on today':'Reflect on '+longdate(date)
    const reflection=eveningSummary()
    return box('My intended day',items(intentions,describe,'No intentions saved.')+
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
    if(saved) return open('fwAlign','Evening alignment summary')+box('Saved to your journal',eveningSummary()+link('edit','Edit journal entry',saved.id))
    if(date>now) return note('Come back on this date to reflect.')
    if(data.events.some(e=>e.id==='daily-'+date)) return note('An entry already exists for this date. Check archived or hidden entries.')
    const summary=items(intentions,describe,'You can reflect without planning your morning.')+
      planAnswers(day,morning)
    // Keep each prompt at its original index so drafts, lessons and next steps still round-trip.
    const questions=[...evening,...steps]
    const question=i=>text('answer'+i,questions[i],'',true)
    const answered=i=>!!draft?.fields?.['answer'+i]
    const others=evening.map((_,i)=>i).filter(i=>i!==featuredPrompt)
    const nextSteps=steps.map((_,i)=>evening.length+i)
    const memory=pick('memory','Link a memory without copying it',stories.filter(x=>!meta.has(x.id)&&x.date<=date)
      .map(x=>[x.id,x.date+' · '+x.title]),'','No link')
    return form(question(featuredPrompt)+
      fold('More reflection questions',others.map(question).join(''),others.some(answered))+
      fold('Small steps toward my ideal life',nextSteps.map(question).join('')+
        note('After saving, open the next day’s Daily Direction to bring your adjustment into an empty intention.'),nextSteps.some(answered))+
      '<label class="le-field">Tags (required)<input name="entryTags" value="Daily Review" placeholder="Gratitude, family time"></label>'+
      pick('area','Journal life area',window.orderLifeAreas(areas).map(a=>[a,a]),'Life Vision','')+
      fold('Link a memory',memory,!!draft?.fields?.memory)+
      (day?note('Your reflection will link to the plan as it stands now. Later changes stay in your daily plan.'):''),
      'Save to journal')+
      fold('My morning & evening summary',summary+row(open('fwTrack','Update follow-through')+
        open('fwAlign','Compare plans, time & reflection')))
  }
  function track() {
    const cards=items(intentions,(x,i)=>{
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
    const show=xs=>items(xs,x=>compact(x),'None recorded.')
    return `<section class="le-look fw-review"><h3>Looking back</h3>
      ${fold('Weekly focus · '+tally(focus?.items||[]),items(focus?.items||[],x=>`<p>${esc(x.title)} · ${esc(x.status)}</p>`+trace(x),'No priorities set.')+planAnswers(focus,ahead)+open('fwWeek','Review priorities',period.start))}
      ${fold('Intentions · '+tally(all),items(days,([k,v])=>link('fwOpen',k.slice(4)+' · '+tally(v.items),'fwTrack:'+k.slice(4)),'No intentions recorded.'))}
      ${fold('Commitment consistency',note('Only finished tracking periods within this week count. Changes and pauses exclude split periods.')+
        items(records,r=>link('seePlan',r.title+' · '+quarterRate(r.periods),r.key),'No commitments this week.'))}
      ${fold('Meaningful memories · '+selected.length,show(selected))}
      ${fold('Daily reflections',show(memories.filter(x=>x.raw.focusDate)))}
      ${fold('Lessons & decisions',show(memories.filter(x=>x.lesson.trim()||x.raw.decision)))}
      ${fold('Life areas',items(window.orderLifeAreas(areas.entries(), ([,a])=>a).flatMap(([i,a])=>{
        const n=memories.filter(x=>x.tags.includes(i)).length
        return n?[a+' · '+n]:[]
      }),note,'No tagged memories.'))}
      <h3>Looking ahead</h3>
      ${ahead.map(q=>'<p>'+Journal.reviewPrompt(q,esc)+'</p>').join('')}
      ${next?open('fwWeek','Plan next week',next,'le-go'):''}
      ${note('Carry forward only the unfinished priorities you choose.')}</section>`
  }
  const formEl=()=>document.getElementById('fw-form')
  function page() {
    state.asOf=now
    const heading=view==='fwDay'&&date!==now?'Daily intentions':labels[view]
    cover(heading,view==='fwWeek'?week.label:longdate(date))
    state.focusBase=draft?draft.base:store[key]||null
    const content=view==='fwHome'?home():navigation()+
      (view==='fwPage'?onePage():view==='fwPatterns'?patterns():view==='fwOrdinary'?ordinary():view==='fwAlign'?alignment():view==='fwTrack'?track():view==='fwEvening'?reflect():planner(state.focusBase))
    return `<div class="${view==='fwHome'?'':'le-length '}lc-page pg fw-page">${content}</div>`
  }
  function restore() {
    const form=formEl()
    if(!form||!draft) return
    for(const el of form.elements) {
      if(!el.name) continue
      if(el.type==='checkbox') el.checked=draft.carry.includes(el.value)
      else if(Object.hasOwn(draft.fields,el.name)) {
        const value=el.name==='entryTags'?reviewTags(draft.fields[el.name]):draft.fields[el.name]
        if(el.tagName==='SELECT'&&value&&![...el.options].some(o=>o.value===value))
          el.add(new Option('Earlier link · keep',value))
        el.value=value
      }
    }
  }
  function formValues(form) {
    const values=new FormData(form)
    // The tag picker turns the restored text input into a hidden field. Use its current value.
    const tags=form.elements.namedItem('entryTags')
    if(tags)values.set('entryTags',tags.value)
    return values
  }
  function remember() {
    const form=formEl()
    delete state.discarding
    const discard=form.querySelector('[data-do=fwDiscard]')
    if(discard) discard.textContent='Discard draft'
    const values=formValues(form)
    drafts[draftKey]={id:'',areas:[],originalAreas:[],base:state.focusBase,fields:Object.fromEntries(values),carry:values.getAll('carry')}
    const status=document.getElementById('fw-draft')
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
  async function save() {
    if(!formEl()) return
    const values=formValues(formEl())
    const field=k=>String(values.get(k)||'').trim()
    const read=qs=>qs.map((_,i)=>field('answer'+i))
    if(view==='fwEvening') {
      const responses=read([...evening,...steps])
      if(!responses.some(Boolean)) return warn('Answer at least one reflection question.')
      if(date>now||saved||data.events.some(e=>e.id==='daily-'+date)) return warn('Check the saved entry for this date.')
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
      if(!await savePlanEdit(Journal.patch(null,entry))) return
      await clear()
      if(fromToday)undo()
      else change('read',entry.id)
      return render()
    }
    const before=store[key]||null
    if(!Journal.equal(state.focusBase,before)) return warn('This plan has changed. Your draft is preserved. Check the latest plan before re-entering your changes.')
    const isWeek=view==='fwWeek'
    const results=read(isWeek?ahead:morning)
    const list=[]
    for(let i=0;i<3;i++) {
      const x=before?.items[i]
      if(x?.to) {list.push(x);continue}
      const title=field('title'+i)
      const links=isWeek?['goal','quarter','lesson','plan','area']:['goal','priority','plan']
      const info=Object.fromEntries(links.map(k=>[k,field(k+i)]))
      if(info.goal&&info.goal!==x?.goal&&!goalIds.includes(info.goal)) return warn('Choose an available goal or remove its link.')
      if(!isWeek&&!info.goal&&!Object.hasOwn(x||{},'goal')) delete info.goal
      if(!title) {
        if(x) return warn('Keep a title for existing items. Release items you no longer wish to pursue.')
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
      if(!await savePlanEdit(operation({[key]:version(before,list,results)}))) return
    }
    await clear()
    if(isWeek||fromToday) undo()
    else change('fwTrack',date)
    render()
    notify(isWeek?'Weekly focus saved':'Intentions saved')
  }
  async function act(action,value) {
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
        state[home?'homeCustomize':'dailyCustomize']=true
      } catch {return notify('Could not save dashboard layout.')}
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
    } else if(action==='fwSave') return save()
    else if(action==='fwDiscard') {
      if(state.discarding!==draftKey) {state.discarding=draftKey;return render()}
      await clear()
      delete state.rhPriority
      delete state.fromGoal
      delete state.discarding
    } else {
      const i=Number(value)
      const x=intentions[i]
      if(!x||x.to||!Journal.equal(state.focusBase,day)) return notify('This intention changed. Reopen it to continue.')
      if(action==='fwStatus'||action==='fwToggle') {
        const toggle=action==='fwToggle'
        if(toggle&&(view!=='today'||state.asOf!==now||!canToggle(x)))return
        const group=toggle?null:document.getElementById('fw-item-'+i)
        const status=toggle?(x.status==='Completed'?'Unfinished':'Completed'):group.querySelector('[name=status]').value
        if(!statuses.includes(status)||status===x.status) return
        if(date>now && ['Completed','Partially completed'].includes(status)) return notify('Record progress on or after the planned date.')
        const update={...x,status}
        const changes={}
        if(status==='Rescheduled') {
          const to=group.querySelector('[name=move]').value
          if(!Journal.validDate(to)||to<=date||to>'9999-12-24') return notify('Choose a later date.')
          const target=store[dayKey(to)]
          if(target?.items.length>=3) return notify('That day already has three intentions.')
          if(drafts['focus:fwDay:'+to]) return notify('Finish the draft for the new day first.')
          const moved={...x,from:date,original:x.original||date,status:'Unfinished'}
          changes[dayKey(to)]=version(target,[...(target?.items||[]),moved],target?.answers||['',''])
          update.to=to
        }
        if(drafts['focus:fwDay:'+date]) return notify('Save or discard your morning draft before changing results.')
        changes[key]=version(day,intentions.map((v,j)=>i===j?update:v),day.answers)
        if(!await savePlanEdit(operation(changes))) return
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
  return {compassHome,page,dashboard,today,review,act,remember,restore,savedPlan}
}

;
'use strict'
// One annotation per source. Reverse links and counts are projections, never copies.
window.LifeValues=function({state,getState,data,stories,areas,plans,goals,livePlan,reviewPeriod,now,
  esc,btn,link,I,cover,planId,drafts,persistDrafts,change,undo,render,savePlanEdit,notify}) {
  const titles={values:'Personal Values & Life Principles',core:'My Core Values',rules:'My Life Principles',
    align:'Values & Goals Alignment',choices:'Values-Based Decision Journal',living:'Living My Values',
    integrity:'Values Review & Personal Integrity'}
  const sections=[['core','leaf','Define and prioritize up to five core values'],['rules','book','Turn experience into guiding principles'],
    ['align','check','Review goals, commitments and daily plans'],['choices','grid','Consider trade-offs and revisit outcomes'],
    ['living','sun','Reflect on a moment in your journal'],['integrity','calendar','Review each value over time']]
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
    const check=(name,t,id,on)=>`<label class="fw-choice"><input type="checkbox" name="${name}" value="${esc(id)}" ${on?'checked':''}>${esc(t)}</label>`
    const tags=xs=>xs.map(v=>check('refs',v.title,v.id,refs(x).includes(v.id))).join('')
    const decision=target?.story?.raw.decision
    const fields=fieldsFor(kind,target)
    let body=''
    if(kind==='value') body=field('title','Value name','text')+row(check('core','Core value · up to five','yes',x.core))+
      field('rank','Priority · 1 is highest','number','min="1"')+
      fold('Related life areas',window.orderLifeAreas(areas).map(a=>check('areas',a,a,x.areas?.includes(a))).join(''))
    if(kind==='principle') body=field('title','My principle')+select('status','Practice',choices(stages))+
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
    cover(target?.title||({value:'Core value',principle:'Life principle',review:'Integrity review'})[kind],'Your words · saved privately')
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
  async function save() {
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
    if(!await savePlanEdit({type:'values',id:ref,before:current||null,value})) return
    delete drafts[draftKey]
    if(!await persistDrafts()) notify('Saved. Could not clear the local draft.')
    undo()
    render()
  }
  function snapshot(x) {
    const s=sources.get(x.id)
    return note(x.date+' · '+x.title)+
      (x.kind==='value'?note((x.core?'Core':'Additional')+' · Priority '+x.rank+' · '+window.orderLifeAreas(x.areas).join(', ')):'')+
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
        row(link('vision','Life Vision & Goals')+link('commitments','Personal Commitments')+link('fwOpen','Today & This Week','fwHome:'+now)))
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
  function page() {
    const section=state.view==='values'?'values':ref
    const wrap=h=>'<div class="le-length pg pv-page le-form">'+h+'</div>'
    if(state.view==='pvEditor') return wrap(editor())
    if(state.view==='pvRecord') return wrap(detail())
    cover(titles[section],section==='values'?'What matters to me':'Values & Principles')
    const card=v=>box(v.title,note(v.status||((v.core?'Core':'Additional')+' · Priority '+v.rank))+
      row(link('pvDetail','Connections & history',v.id)+button('pvEdit','Edit',v.id)))
    const views={
      values:()=>'<div class="pg-menu">'+sections.map(([k,icon,desc])=>btn('pvPage',
        `<span class="lc-token">${I(icon,20)}</span><span class="lc-copy"><strong>${esc(titles[k])}</strong><span>${esc(desc)}</span></span>${I('right',17)}`,'lc-tile',k)).join('')+'</div>'+
        Object.keys(drafts).filter(k=>k.startsWith('values:')).map(k=>link('pvEdit','Continue draft · '+(drafts[k].fields.title||drafts[k].fields.date),k.slice(7))).join(''),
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
      if(a==='pvLesson') Object.assign(next.initial,{origin:'entry:'+v,title:sources.get('entry:'+v)?.story.lesson})
    }
    render()
  }
  return {sources,page,act,related,dashboard,remember,search}
}

;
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
  Colleagues: 'Coworker',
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
    circle:['My Relationship Circle','People, groups and how we met','leaf'],
    timeline:['Relationship Timeline','Memories, lessons and milestones','calendar'],
    stay:['Staying Connected','Conversations and promises','sun'],
    thanks:['Gratitude & Appreciation','What made a difference','book'],
    shared:['Shared Goals & Meaningful Experiences','From a wish to a memory','check'],
    review:['Relationship Review','Time, care and personal values','grid']
  }
  const stages=['Idea','Planned','Completed','Remembered','Reflected upon']
  const fields={
    circle:{group:'Primary group',custom:'Custom group',met:'How and when we met',meaning:'What they mean to me',appreciate:'What I appreciate',lesson:'Lessons from them',experience:'Shared experiences',intent:'How I want to nurture our relationship',birthday:'Birthday',anniversary:'Anniversary',occasion:'Other important date',important:'Occasion',mind:'On my mind'},
    timeline:{title:'Milestone',story:'What changed',lesson:'What I learned'},
    stay:{together:'Last meaningful time together',talk:'Last meaningful conversation',reconnect:'I want to reconnect',promise:'Promise or follow-up',time:'Time I want to spend together',rhythm:'How often would I like to connect?',reminder:'Remind me on my dashboard',done:'Follow-up complete'},
    thanks:{did:'What they did',why:'Why it mattered',appreciate:'What I appreciate',thank:'What to thank them for',lesson:'What I learned',expressed:'I expressed my gratitude'},
    shared:{title:'Goal or experience',stage:'Stage',plan:'What we want to do',when:'Planned or actual date',reflection:'Looking back together'},
    review:{period:'Review period',joy:'Who brought me joy?',support:'Whom did I support?',closer:'Which relationships grew stronger?',care:'Which relationships did I neglect?',repair:'Whom could I thank, forgive or apologize to?',time:'How did I make time for loved ones?',become:'What kind of family member, friend or partner do I want to become?',practice:'How can I live my values and principles?'}
  }
  const choices={group:['','Family','In-law','Relative','Close friends','Friends','Classmate','Student','Teacher',"Dad's friend",'Neighbor','Mentee','Mentors','Colleagues','Business partners','Other','Custom'],stage:stages,rhythm:['','Weekly','Monthly','Occasionally']}
  const defaults=choices.group.filter(g=>g && g!=='Custom')
  const label=relationshipLabels(data)
  const groupsFor=profile=>profileGroups(profile,label)
  const optionId=text=>'label:'+text.normalize('NFC').trim().toLowerCase()
  const settings=data.relationshipOptions||{}
  const standard=new Map(defaults.map(g=>[optionId(window.relationshipGroupLabel(g)),g]))
  const active=new Map(standard), removed=new Map()
  for(const [id,value] of Object.entries(settings)){
    if(value===false || value?.removed){
      active.delete(id)
      removed.set(value?.name?optionId(value.name):id,id)
    } else if(typeof value==='string') active.set(id,standard.get(id)||value)
    else if(value?.key) active.set(id,value.key)
  }
  const byName=new Map([...active].map(([id,g])=>[optionId(label(g)),id]))
  choices.group=['',...active.values(),'Custom']
  const dates=['date','birthday','anniversary','occasion','together','talk','reminder','when']
  const checks=['mind','reconnect','done','expressed']
  const db=data.relationships||{}, name=p=>PeopleMerge.normalize(data,p||'')
  const rows=Object.values(db).sort((a,b)=>b.date.localeCompare(a.date))
  const names=[...new Set([...people,...rows.map(x=>name(x.person)).filter(Boolean)])]
  const key=state.ref, person=name(state.person), draftKey='rc:'+key
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const row=h=>'<div class="le-row">'+h+'</div>'
  const box=(title,h)=>'<article class="lc-box"><h3>'+esc(title)+'</h3>'+h+'</article>'
  const fold=(t,h)=>'<details class="pg-fold"><summary>'+esc(t)+'</summary>'+h+'</details>'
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
    const options=[...references()].filter(([id,s])=>k==='review'?id.startsWith('pv:'):
      k==='shared'&&!s.story&&!id.startsWith('pv:')&&!s.ref.startsWith('fwDay:'))
    return '<form id="rc-form" class="le-form">'+picker('name="person"',p,k==='review'?'Everyone':'Choose a person')+
      (k==='circle'?'<label class="le-field">Or add a name<input name="newName" value="'+esc(x.newName||'')+'"></label>':'')+
      Object.entries({date:'Entry date',...fields[k]}).map(([f,l])=>control(f,l,x)+(k==='circle' && f==='custom'?additional(x):'')).join('')+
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
  function page(){
    const wrap=h=>'<div class="le-length pg pv-page rc-page le-form">'+h+'</div>'
    if(state.view==='rcSection' && key==='options'){
      cover('Relationship options','People')
      const items=groupChoices('').filter(g=>g && g!=='Custom').map(g=>{
        const text=label(g)
        return '<div class="le-split rc-option"><strong>'+esc(text)+'</strong>'+
          '<div class="rc-actions">'+btn('rcRenameOption','Rename','le-ghost',text,'aria-label="Rename '+esc(text)+'"')+
          btn('rcRemoveOption','Remove','le-ghost',text,'aria-label="Remove '+esc(text)+'"')+'</div></div>'
      })
      const editing=state.renameOption
      return wrap(note('Renaming updates the label wherever this option is used. Removing it keeps existing labels on people.')+
        '<div class="rc-add"><label class="le-field">'+(editing?'Rename '+esc(editing):'New relationship')+
        '<input name="relationshipOption" maxlength="60" value="'+esc(editing||'')+'" placeholder="e.g. Teammate"></label>'+
        (editing?btn('rcSaveOption','Save','le-go')+btn('rcCancelOption','Cancel','le-ghost'):btn('rcAddOption','Add','le-go'))+'</div>'+
        '<div class="le-mini" role="status">'+esc(state.optionMessage||'')+'</div>'+
        (items.join('')||note('No saved options yet.')))
    }
    if(state.view==='rcEditor') return wrap(editor())
    if(state.view==='relationships'){
      cover('Relationships & Connections','People in my life')
      return wrap('<div class="pg-menu">'+Object.entries(menu).map(([k,[t,d,i]])=>btn('rcPage',
        '<span class="lc-token">'+I(i,20)+'</span><span class="lc-copy"><strong>'+esc(t)+'</strong><span>'+esc(d)+'</span></span>'+I('right',17),'lc-tile',k)).join('')+'</div>'+
        Object.keys(drafts).filter(k=>k.startsWith('rc:')).map(k=>link('rcEdit','Continue draft · '+menu[drafts[k].fields.kind][0],k.slice(3))).join(''))
    }
    cover(menu[key][0],state.periodLabel||menu[key][1])
    const matches=rows.filter(x=>!person||name(x.person)===person)
    const entries=matches.filter(x=>x.kind===key)
    // Open a linked promise or experience first, even for people with many entries.
    if(state.focusId)entries.sort((a,b)=>Number(b.id===state.focusId)-Number(a.id===state.focusId))
    let body=entries.map(card).join('')
    if(key==='circle'){
      const groups=new Map()
      for(const n of names){
        const profile=rows.find(x=>x.kind==='circle'&&name(x.person)===n)
        const memberships=profile?groupsFor(profile):[]
        for (const group of memberships.length?memberships:['Other']) {
          if(!groups.has(group)) groups.set(group,[])
          groups.get(group).push(n)
        }
      }
      const directory=[...groups].sort(([a],[b])=>alphabetical(a,b)).map(([group,members])=>fold(group+' · '+members.length,
        row(members.map(n=>button('rcPerson',n,n)).join('')))).join('')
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
    return '<section class="lc-box pv-summary">'+link('relationships','Relationships & Connections')+
      (events.length?row(note('Recent moments')+events.slice(0,2).map(memory).join('')):'')+
      row(notices.slice(0,4).join(''))+
      (notices.length>4?fold('More connections',row(notices.slice(4).join(''))):'')+'</section>'
  }
  async function act(a,v){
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
      change('rcSection',db[v].kind)
      getState().person=name(db[v].person)
      getState().focusId=v
    }
    else if(a==='rcPage'||a==='rcReview'){
      change('rcSection',a==='rcReview'?'review':v)
      getState().person=person
      if(a==='rcReview') getState().periodLabel=v
    } else if(a==='rcNew'||a==='rcEdit'||a==='rcChoose'){
      const id=a==='rcNew'?planId('relationship'):v, old=drafts['rc:'+id]
      change('rcEditor',id)
      const next=getState()
      next.base=old?old.base:db[id]||null
      next.initial=old?.fields||next.base||{id,kind:v,person,date:now,period:state.periodLabel||'',refs:[],history:[]}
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
        if(!await savePlanEdit({type:'relationship',id:key,before:state.base,value:x})) return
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
  return {page,act,remember,dashboard}
}

;
'use strict'
// Life stories own only the author's writing. Resolve links from the current
// visible journal so hidden memories, renamed people and edits stay in sync.
window.LifeLegacy=function({learningAreas=[],adjacentReview,reviewPeriod,rhythms,rhythmSources,native,duration,state,getState,data,stories,people,mediaGrid,sources,now,esc,btn,link,I,cover,
  planId,drafts,draftsReadable,persistDrafts,change,undo,render,savePlanEdit,notify}) {
  const future={
    ageVision:['My Life at Different Ages','Imagine an ordinary day at a milestone age','sun','Choose another age'],
    idealLife:['My Ideal Lifestyle','Explore different ways to live and work','leaf','Design a lifestyle'],
    readiness:['My Freedom Readiness','Look at five freedoms without scores','sun','Reflect on my freedom'],
    independence:['My Business Independence','Plan for time away from the business','grid','Plan my role'],
    transition:['My Life Transition Plan','Try a change before committing to it','calendar','Plan a transition'],
    letters:['My Future Self','Write a letter and return on a date you choose','calendar','Write to my future self'],
    waiting:['What Am I Waiting For?','Find a smaller way to start today','sun','Explore something I’ve postponed'],
    opportunities:['My Remaining Opportunities','Choose a horizon and imagine what fits','calendar','Explore an opportunity'],
    chapterReview:['My Next Chapter Review','Notice what changed and what to try next','book','Write a review'],
    present:['My Future Is Becoming My Present','Bring my plans into today','leaf']
  }
  const joy={
    joyPlan:['Things I Look Forward To','From tomorrow’s quiet morning to a trip with family','calendar','Add something to look forward to'],
    joyThanks:['My Gratitude & Everyday Abundance','Notice the good in an ordinary day','leaf','Write a gratitude note'],
    joyReview:['My Joy & Happiness Review','Reflect on a month, quarter or year','sun','Start a review'],
    joyLiving:['My Life Is for Living','A little room for joy today','sun'],
    joyTime:['My Happiness & Time','Make room for activities I enjoy','calendar','Add an activity'],
    joyEnergy:['My Energy Givers & Drainers','Notice what restores me and what takes energy','sun','Record an observation'],
    joyHobby:['My Simple Pleasures & Hobbies','Find something I can enjoy right now','leaf','Add a pleasure or hobby'],
    joySource:['My Sources of Joy','What lifts my spirits and how to make time for it','sun','Add a source of joy'],
    joyMoment:['My Happiest Moments','Revisit memories I choose','calendar','Choose a memory'],
    joyDay:['What Makes a Good Day for Me?','A short evening reflection','leaf','Reflect on today']
  }
  const learning={
    belief:['My Changing Beliefs & Understanding','Trace how an experience changed my thinking','sun','Record a change'],
    teaching:['What I Can Teach Others','Collect lessons worth passing on','book','Add a lesson'],
    studyReview:['My Lifelong Learning Review','Reflect on a month, quarter or year','calendar','Start a review'],
    mind:['My Mind Is Still Growing','Revisit what I am learning today','leaf'],
    knowledge:['Books & Knowledge in Practice','Connect an idea to my life and work','book','Capture an idea'],
    studyTime:['My Learning & Time','Compare my chosen activities and targets','calendar','Add an activity'],
    applied:['Knowledge I Have Applied','Follow an idea from action to wisdom','leaf','Record an application'],
    curiosity:['My Curiosity List','Keep questions and revisit your answers','sun','Add a question'],
    skill:['My Learning Goals & Skills','Choose a skill and follow your practice','leaf','Add a skill'],
    discovery:['My Learning Journal','Capture a discovery or a practice session','book','Record a discovery']
  }
  const topics={subject:'Subject',learningArea:'Life Area',interest:'Personal interest'}
  const sections={
    ...learning,
    ...joy,
    joyRecipe:['My ingredients for a good day','Things that make a day feel full','leaf','Choose ingredients'],
    ...future,
    chapters:['My Life Chapters','Places, people and years that shaped me','book','New chapter'],
    turns:['Life Turning Points','Decisions and changes in direction','sun','Add turning point'],
    achievements:['My Life Achievements','Small victories and major milestones','check','Add achievement'],
    challenges:['Challenges, Resilience & Recovery','Difficult seasons and the support I found','leaf','Reflect privately'],
    wisdom:['My Wisdom & Legacy','Life lessons and family traditions','grid','Add wisdom'],
    letters:['Letters to My Future Self & Loved Ones','Private letters to revisit in my own time','calendar','Write a letter']
  }
  const benefits=['Joy','Meaning','Relaxation','Connection','Creativity','Accomplishment']
  const prompts={
    belief:{former:'What did I believe before?',origins:'Why did I believe it?',challengeEvent:'What experience challenged that belief?',presentView:'What do I believe now?',uncertain:'What am I still uncertain about?',behavior:'How has this changed my behavior?',...topics},
    teaching:{teachCategory:'Category',expertise:'What can I teach?',pathToLearning:'How did I learn it?',audience:'Who might benefit?',teachToday:'What would I teach differently today?',example:'A story or exercise I would share',...topics},
    studyReview:{span:'Review period',anchor:'A date within this period',valuable:'What was the most valuable thing I learned?',changedMind:'What changed my thinking?',newSkill:'What new skill did I develop?',used:'What knowledge did I actually apply?',fromOthers:'What did I learn from someone else?',passedOn:'What did I teach someone?',wonder:'What am I still curious about?',nextLearning:'What would I like to learn next?',timeEnough:'Am I making enough time for intellectual growth?'},
    knowledge:{medium:'Source type',originTitle:'Book, source or speaker',bookLink:'Books in Practice book URL (optional)',insight:'What did I learn from this source?',reality:'How does this relate to my reality?',judgment:'Where do I agree or disagree, and why?',personalChange:'What could I change in my personal life?',businessChange:'What could I change in my business?',experience:'What happened when I tried it?',...topics},
    studyTime:{subject:'Subject for this activity',weekly:'Desired hours per week',monthly:'Desired hours per month',yearly:'Desired hours per year'},
    applied:{lessonTaken:'What did I learn?',actionTaken:'How did I apply it?',observation:'What did I observe?',resultSeen:'What was the result?',wisdomGained:'What wisdom will I carry forward?',...topics},
    curiosity:{phase:'Where am I with this question?',...topics,reasonToAsk:'Why am I curious?',understanding:'What have I found out?',application:'How have I used it?',explore:'What would I like to explore next?'},
    skill:{currentLevel:'Current level',desiredLevel:'Desired level',...topics,motivation:'Why do I want to learn this?',proficiency:'What would proficiency look like?',resources:'Resources',practicePlan:'My learning and practice plan',milestones:'Milestones and accomplishments',ability:'What can I do now that I couldn’t do before?'},
    discovery:{learned:'What did I learn or practice today?',sourceName:'Where did I learn it? (book, trip, person or experience)',surprised:'What surprised me?',reconsidered:'What did I previously misunderstand?',relevance:'How does this relate to my life or business?',explore:'What would I like to explore next?',...topics},
    joyPlan:{when:'When (optional)',anticipation:'What am I looking forward to?',outcome:'Where am I with this?',afterward:'What happened and what do I want to remember?'},
    joyThanks:{once:'What do I have today that I once wished for?',ordinary:'What do I take for granted?',priceless:'What do I have that money cannot buy?',season:'What do I appreciate about this stage of life?',surprise:'What went unexpectedly well today?',miss:'Which ordinary experience would I miss?'},
    joyReview:{span:'Review period',anchor:'A date within this period',happy:'What made me happiest?',alive:'When did I feel most alive?',who:'Who brought me joy?',worry:'What did I spend too much time worrying about?',neglected:'Which simple pleasures did I neglect?',enough:'Did I make enough time for enjoyment?',again:'What would I like to do more often?',stop:'What could I stop doing to make room for happiness?'},
    joyTime:{benefits:'What this gives me',weekly:'Desired hours per week',monthly:'Desired hours per month',yearly:'Desired hours per year',note:'How could I make room for it?'},
    joyEnergy:{effect:'How did I feel afterward?',context:'What was I doing and where?',changePlan:'What would I like to do?',step:'One change to try'},
    joyHobby:{minutes:'Minutes needed',effort:'Energy needed',setting:'Where',companyType:'Company',budget:'Cost',familiar:'My relationship to this hobby',step:'How could I start?'},
    joySource:{why:'Why does this make me happy?',company:'Who do I enjoy sharing it with?',time:'How much time do I need?',cost:'What does it cost?',lastEnjoyed:'When did I last enjoy it?',more:'How could I enjoy it more often?'},
    joyMoment:{myAge:'My age then (optional)',place:'Place',activity:'Activity',scale:'Kind of experience',reason:'What made this moment special?'},
    joyRecipe:{ingredients:'What makes a good day for me? Write one ingredient per line.'},
    joyDay:{enjoyed:'What made today enjoyable?',repeat:'What would I like to repeat?'},
    waiting:{area:'What have I put off?',why:'Why does this matter to me?',barrier:'What am I waiting for?',small:'What smaller version could I enjoy now?',first:'What could I do today?',check:'When would I like to revisit this?',progress:'Where am I now?',outcome:'What happened?'},
    opportunities:{experience:'Experience',years:'Planning horizon in years',times:'How many times per year?',meaning:'Why do I want to make room for this?',first:'Which occasion would I like to plan first?'},
    chapterReview:{span:'Review period',anchor:'A date within this period',closer:'Am I getting closer to the life I want?',delay:'What am I still postponing unnecessarily?',gain:'What have I gained more freedom to do?',release:'What responsibilities could I release?',enjoy:'Am I enjoying the life I worked so hard to build?',thanks:'What would my future self thank me for doing this month?'},
    readiness:{money:'Financial freedom · Can I afford the life I want?',time:'Time freedom · How much of my week can I choose?',physical:'Physical freedom · What can I comfortably do?',together:'Relationship freedom · Can I be with the people I love?',location:'Location freedom · Can I live and travel where I want?',step:'One freedom to make room for next'},
    independence:{hours:'Desired business hours per week',depends:'What still depends entirely on me?',delegate:'What could I delegate and to whom?',automate:'What could I automate?',eliminate:'What could I stop doing?',month:'What prevents a month away?',quarter:'How would the business run without me for 90 days?',keep:'What do I enjoy keeping?',step:'My next handoff'},
    transition:{stage:'Stage',target:'Target date',first:'What needs to happen first?',conditions:'What financial conditions would make this comfortable?',transfer:'Which responsibilities will transfer and to whom?',time:'How will I use the time I gain?',trial:'What can I try for 30 days?',check:'When will I review the trial?',result:'What did I learn and what will I change?'},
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
    teachCategory:['Business and entrepreneurship','Real estate','Marriage and family','Financial independence','Health and longevity','Mistakes and lessons learned','Personal philosophy','Practical life skills','Other'],
    medium:['Book','Article','Course','Documentary','Podcast','Conversation','Other'],
    phase:['Curious','Exploring','Understood','Applied','Revisited'],
    learningArea:learningAreas,
    outcome:['Looking forward','Completed','Set aside'],
    effect:['Energy giver','Energy drainer','Mixed','Unsure'],
    changePlan:['Increase','Reduce','Delegate','Simplify','Eliminate','Keep observing'],
    effort:['Low','Moderate','High'],
    setting:['At home','Outdoors','Elsewhere','Anywhere'],
    companyType:['Alone','With someone','Either'],
    budget:['Free','Inexpensive','Higher cost'],
    familiar:['A favorite','Always wanted to try','Used to love','Other'],
    scale:['Simple pleasure','Major experience','Other'],
    area:['Travel','Time together','Learning','Hobby','Vacation','Fewer responsibilities','Other'],
    progress:['Considering','Trying a smaller version','Enjoyed','Set aside'],
    experience:['Travel','Family gatherings','Holidays','Adventure','Traditions','Other'],
    span:['Monthly','Quarterly','Yearly'],
    feature:['Keep off dashboard','Show on dashboard'],
    stage:['Exploring','Preparing','Trying for 30 days','Reviewing','Adopted','Paused','Completed'],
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
  function related(key,skipPractice=false){
    const linked=Object.values(db).filter(x=>!(skipPractice&&x.kind==='discovery')&&!['letters','challenges'].includes(x.kind)&&x.refs.includes(key))
    const completed=key.startsWith('goal:')?data.goals?.[key.slice(5)]:key.startsWith('plan:')?data.commitments?.[key.slice(5)]?.plan:null
    const add=completed?.status==='Completed'&&!linked.some(x=>x.kind==='achievements')
    return linked.map(x=>open(x,'Life story · ')).join('')+(add?link('lsAchieve','Record as achievement',key):'')
  }
  function catalog(){
    const map=new Map()
    if((state.initial?.kind||db[id]?.kind)==='joyEnergy'){
      for(const [key,x] of Object.entries(data.wellness||{}))if(x.kind==='daily')
        map.set('energy:'+key,{type:'Energy check-in',title:x.date,action:'wbEnergy',ref:'',checkin:x})
    }
    if(learning[state.initial?.kind||db[id]?.kind]){
      for(const x of Object.values(data.lifeBooks||{}))
        map.set('book:'+x.id,{type:'My Bookshelf',title:x.title,action:'bkRead',ref:x.id})
    }
    if(['belief','teaching','studyReview','knowledge','studyTime','applied','curiosity','skill','discovery','joyPlan','joyThanks','joyReview','joyTime','joyEnergy','joyHobby','joySource','joyMoment','joyDay','transition','readiness','independence','waiting','opportunities','chapterReview'].includes(state.initial?.kind||db[id]?.kind)){
      for(const [type,records] of Object.entries(rhythmSources())){
        if(!['Weekly Focus','Personal Commitments','Life Vision & Goals'].includes(type))continue
        for(const r of records)map.set(r.key,{...r,type})
      }
      for(const x of Object.values(data.relationships||{}))if(x.kind==='shared')
        map.set('shared:'+x.id,{type:'Shared experience',title:x.title||x.date,action:'rcNotice',ref:x.id})
      for(const x of Object.values(data.dreams||{}))
        map.set('dream:'+x.id,{type:'My Lifetime Bucket List',title:x.title,action:'drDetail',ref:x.id})
      for(const x of Object.values(data.experiments||{}))if(x.kind==='trial')
        map.set('trial:'+x.id,{type:'Life Experiments',title:x.title,action:'xpDetail',ref:x.id})
    }
    for(const x of list()) if(x.id!==id&&x.kind!=='letters')
      map.set('story:'+x.id,{type:sections[x.kind][0],title:x.title,action:'lsOpen',ref:x.id})
    for(const p of people) map.set('person:'+p,{type:'Person',title:p,action:'person',ref:p})
    for(const x of Object.values(data.valuesLibrary||{})) if(['value','principle'].includes(x.kind))
      map.set('pv:'+x.id,{type:x.kind,title:x.title,action:'pvDetail',ref:x.id})
    for(const [key,s] of sources()){
      if(key.startsWith('item:')) continue
      if(s.story?.raw.growthMilestone&&learning[state.initial?.kind||db[id]?.kind])
        map.set('milestone:'+s.story.id,{...s,type:'Personal Growth milestone',title:s.date+' · '+s.title})
      if(map.has(key))continue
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
    const type=document.querySelector('#ls-type')?.value??(state.chooseMemory?'entries':'')
    const selected=state.selected
    const names=[...selected].map(k=>button('lsRemove','Remove · '+(state.catalog.get(k)?.title||'Unavailable link'),k))
    const results=[]
    const moment=state.initial.kind==='joyMoment'
    const chosen=moment&&[...selected].some(k=>k.startsWith('entry:'))
    for(const [key,s] of state.catalog){
      if(moment&&((chosen&&key.startsWith('entry:'))||(!chosen&&!type&&!key.startsWith('entry:'))))continue
      if(selected.has(key)||(type==='entries'?!key.startsWith('entry:'):type&&type!==s.type)) continue
      if(query&&![s.title,s.story?.lesson,s.story?.note].some(t=>t?.toLowerCase().includes(query))) continue
      results.push(link('lsAdd',s.type+' · '+s.title,key))
      if(results.length===20) break
    }
    return row(names.join(''))+(results.length?results.join('')+ (results.length===20?note('First 20 matches · narrow the search to see more.'):''):note('No matching sources.'))
  }
  function field(k,label,x){
    const v=x[k]||''
    if(k==='benefits')return box(label,benefits.map(t=>'<label class="fw-choice"><input name="benefit" type="checkbox" value="'+t+'" '+(x.benefits?.includes(t)?'checked':'')+'>'+t+'</label>').join(''))
    if(['weekly','monthly','yearly','minutes'].includes(k))return '<label class="le-field">'+esc(label)+'<input type="number" name="'+k+'" min="0" step="any" value="'+esc(v)+'"></label>'
    if(k==='years'||k==='times')return '<label class="le-field">'+esc(label)+'<input type="number" name="'+k+'" min="1" step="1" value="'+esc(v)+'"></label>'
    if(k==='myAge')return '<label class="le-field">'+esc(label)+'<input type="number" min="0" step="1" name="myAge" value="'+esc(v)+'"></label>'
    if(k==='hours')return '<label class="le-field">'+esc(label)+'<input type="number" name="hours" min="0" max="168" step="any" value="'+esc(v)+'"></label>'
    if(k==='age')return '<label class="le-field">Age<input name="age" type="number" min="1" step="1" value="'+esc(v)+'"></label>'
    if(k==='seen') return '<label class="fw-choice"><input type="checkbox" name="seen" '+(v?'checked':'')+'>'+esc(label)+'</label>'
    const control=choices[k]?'<select name="'+k+'"><option value="">Optional</option>'+choices[k].map(t=>'<option '+(t===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>':
      ['date','when','lastEnjoyed','end','revisit','target','check','anchor','title','recipient'].includes(k)?'<input type="'+(['title','recipient'].includes(k)?'text':'date')+'" name="'+k+'" value="'+esc(v)+'">':
      '<textarea name="'+k+'" rows="'+(k==='body'?12:3)+'">'+esc(v)+'</textarea>'
    return '<label class="le-field">'+esc(label)+control+'</label>'
  }
  const featured=['ageVision','transition','readiness','opportunities','waiting']
  function estimate(x){
    const n=Number(x.years)*Number(x.times)
    if(![x.years,x.times].every(v=>/^[1-9][0-9]*$/.test(v))||!Number.isSafeInteger(n))return ''
    return x.years+' × '+x.times+' = '+n.toLocaleString('en-US')+(n===1?' possible occasion':' possible occasions')
  }
  const periodOf=x=>reviewPeriod(x.span,x.anchor)
  function editor(){
    const x=drafts[dk]?.fields||state.initial
    state.catalog=catalog()
    state.selected=new Set(refs(x))
    cover(sections[x.kind][0],state.base?'Edit entry':sections[x.kind][3])
    const types=[...new Set([...state.catalog.values()].map(s=>s.type))]
    const guidance=x.kind==='belief'?note('Link a value, principle or dated experience under Link sources. Edit this record to keep earlier versions of your thinking.'):
      x.kind==='teaching'?note('Use Link sources for life stories, books and people. You can select this lesson in My Bookshelf. Nothing is shared automatically.'):
      x.kind==='studyReview'?note('Choose any questions that matter to you. Link discoveries, practice notes and applications below.'):
      x.kind==='knowledge'?note('Paste the address of an open book from Books in Practice or link a book from My Bookshelf below. Only your notes and links are saved here.'):
      x.kind==='studyTime'?note('Enter the exact activity name from Time Tracker. Assign one subject to each activity and leave unwanted targets blank.'):
      x.kind==='applied'?note('Use Link sources for ideas, discoveries, experiments, decisions, lessons and personal growth milestones. Edit later to add results.'):
      learning[x.kind]?note('Use Link sources for goals, commitments, Weekly Focus, people, books, trips and memories. Your notes follow journal sync and backup settings.'):
      x.kind==='joyPlan'?note('Link dreams, shared experiences, weekly plans or a memory under Link sources. Once completed, open the saved plan to preview a new memory if needed.'):
      x.kind==='joyTime'?note('Use the exact activity name from Time Tracker. Only your saved names, choices and targets enter journal sync and backups. Leave unwanted targets blank.'):
      x.kind==='joyEnergy'?note('Link a dated energy check-in, business independence plan or experiment under Link sources.'):
      x.kind==='joyMoment'?note('Select one visible journal entry or memory under Link sources. Its date, people and photos stay with the original. Add a personal caption if you like.'):
      x.kind==='joyRecipe'?note('Try sleep, a meaningful conversation, movement, learning, satisfying work, time to play or a quiet hour.'):
      x.kind==='joySource'?note('Link people, dreams and memories with their original photos under Link sources.'):
      x.kind==='letters'?box('Dear future me',note('What have you accomplished or stopped worrying about? What did you make time for? What do you still appreciate? What should you remember about today?')+note('Choose a birthday or another date to revisit in Life Compass. No message is sent.')):''
    const planning=['readiness','independence','transition'].includes(x.kind)
    return wrap((planning?note('Journal sync and backups include these answers. Keep sensitive amounts and medical details in their own sections.'):'')+guidance+'<form id="ls-form" class="le-form">'+
      (x.kind==='joyDay'?ingredientPicker(x):'')+
      Object.entries({...(x.kind==='joyMoment'?{title:'Personal caption (optional)'}:x.kind==='joyRecipe'?{}:{...(x.kind==='joyDay'?{}:{title:({belief:'Belief or topic',teaching:'Lesson title',studyReview:'Title (optional)',knowledge:'Idea',studyTime:'Activity name',applied:'Application title',curiosity:'My question',skill:'Skill or learning goal',discovery:'Title (optional)'})[x.kind]||'Title'}),date:x.kind==='chapters'?'Start date':'Date'}),...prompts[x.kind],...(featured.includes(x.kind)?{feature:'My Future Is Becoming My Present · show the title and selected next step'}:{}),...(x.kind==='letters'&&state.base?{response:'My reply today · '+now}:{})}).map(([k,l])=>field(k,l,x)).join('')+
      (x.kind==='opportunities'?'<output id="ls-estimate" aria-live="polite">'+esc(estimate(x))+'</output>':'')+
      '<details class="pg-fold" '+(x.kind==='joyMoment'||state.chooseMemory?'open':'')+'><summary>Link sources · <span id="ls-count">'+state.selected.size+'</span></summary>'+
      note(x.kind==='chapters'?'Memories in these dates appear automatically. Select favorites to feature their photos and videos.':'Choose existing records to keep their original details and media.')+
      '<label class="le-field">Source type<select id="ls-type"><option value="">All sources</option>'+
      (x.kind==='joyPlan'?'<option value="entries" '+(state.chooseMemory?'selected':'')+'>Memories and journal</option>':'')+types.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select></label>'+
      '<label class="le-field">Find a person, date, title or lesson<input id="ls-search" type="search"></label><div id="ls-results">'+sourcePicker()+'</div></details>'+
      '<p class="le-mini" role="status" id="ls-status"></p>'+row(btn('lsSave','Save','le-go')+button('back','Back')+button('lsDiscard','Discard draft'))+'</form>')
  }
  function read(){
    const f=new FormData(document.querySelector('#ls-form'))
    const x={...state.initial,...Object.fromEntries(f),refs:[...state.selected]}
    if(x.kind==='joyTime')x.benefits=f.getAll('benefit')
    delete x.benefit
    if(x.kind==='joyDay')x.picked=f.getAll('ingredient')
    delete x.ingredient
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
    const output=document.querySelector('#ls-estimate')
    if(output)output.textContent=estimate(drafts[dk].fields)
    status.textContent=await persistDrafts()?'Draft saved':'Draft storage unavailable. Save before leaving.'
  }
  function answers(x){
    const header=x.kind==='joyDay'&&x.picked?.length?box('What was there today',x.picked.map(note).join('')):
      x.kind==='opportunities'?box('My chosen horizon',note(estimate(x))):
      ['chapterReview','joyReview','studyReview'].includes(x.kind)?box(periodOf(x).label,note('Recorded '+x.date)):''
    return header+Object.entries(prompts[x.kind]).filter(([k])=>k!=='end'&&x[k])
      .map(([k,l])=>box(l,'<p class="ls-text">'+esc(k==='seen'?'Yes':k==='benefits'?x[k].join(' · '):x[k])+'</p>')).join('')
  }
  const dailyQuestions=['If I already had the freedom I am working toward, what would I do differently today?','Who would I like to spend an unhurried hour with?','Which small part of my ideal week fits today?','What can I let go of this week?','What could I enjoy before everything is ready?','What would make today feel more like the life I want?','What could I try for just one afternoon?']
  const question=()=>dailyQuestions[Math.floor(Date.parse(now)/86400000)%dailyQuestions.length]
  function presentCard(){
    return '<section class="lc-box pv-summary">'+link('lsFuturePage',future.present[0],'present')+note(question())+'</section>'
  }
  function present(demo=false){
    cover(future.present[0],demo?'Fictional example · No saved changes':'My Future Life')
    const examples=['At 70 · Spend spring near family','Try a three-day workweek','Time · Protect Friday mornings','Two family trips each year','A picnic near home this weekend']
    const labels=['My next milestone','My current transition','Freedom I’m working toward','Experiences to prioritize','Something I can enjoy now']
    const rows=demo?[]:list().filter(x=>x.feature==='Show on dashboard'&&x.date<=now)
    const cards=featured.map((kind,i)=>{
      const matches=rows.filter(x=>x.kind===kind&&!['Paused','Completed'].includes(x.stage)&&!['Enjoyed','Set aside'].includes(x.progress))
      const visible=kind==='opportunities'?matches:matches.slice(0,1)
      const content=visible.map(x=>open(x)+note(({ageVision:x.age?'Age '+x.age:'',transition:x.target,readiness:x.step,opportunities:estimate(x),waiting:x.small||x.first})[kind]||'')).join('')
      return box(labels[i],demo?note(examples[i]):content||button('lsFuturePage',future[kind][0],kind))
    }).join('')
    return wrap(note(question())+(demo?'':row(button('lsSample','Fictional example','present')+button('lsFuturePage','My Next Chapter Review','chapterReview')))+cards+
      (demo?'':note('Choose Show on dashboard in a record to feature it here. The latest active selection appears for each heading, with all selected opportunities.')))
  }
  function sample(k){
    if(k==='mind')return mind(true)
    if(k==='joyLiving')return living(true)
    if(k==='present')return present(true)
    const x={
      belief:{title:'What makes a good teacher?',former:'A good teacher has every answer.',origins:'I admired confident speakers.',challengeEvent:'A mentor asked me to demonstrate my approach before offering advice.',presentView:'Good teachers make room for the learner to think.',uncertain:'When should I step in?',behavior:'I ask a question before giving advice.'},
      teaching:{title:'How to pass on a routine',teachCategory:'Business and entrepreneurship',expertise:'Explain the outcome, then demonstrate one complete example.',pathToLearning:'I trained a colleague to prepare handoffs.',audience:'A first-time team lead',teachToday:'Let the learner explain it back.',example:'Swap roles on the second handoff.'},
      studyReview:{title:'Learning to teach',span:'Quarterly',anchor:'2026-04-01',date:'2026-06-30',valuable:'Practice beats a long explanation.',changedMind:'A colleague taught me to pause.',newSkill:'Asking open questions.',used:'We swapped roles.',fromOthers:'How to listen for confusion.',passedOn:'A handoff routine.',wonder:'How do people remember a new habit?',nextLearning:'Explore spaced practice.',timeEnough:'Protect one quiet hour on Fridays.'},
      knowledge:{title:'Make the next step visible',medium:'Book',originTitle:'The Small Workshop',insight:'Leave a clear starting point for tomorrow.',reality:'I spend the first part of the morning deciding where to start.',judgment:'Useful for routines, less so for an emergency.',personalChange:'Leave my sketchbook open.',businessChange:'End each meeting with an owner and a next step.',experience:'We started the next meeting with a decision.'},
      studyTime:{title:'Reading · 3h recorded this week',subject:'History',weekly:'4',monthly:'16',yearly:'180'},
      applied:{title:'A repeatable handoff',lessonTaken:'A written process makes delegation easier.',actionTaken:'Documented lead follow-up.',observation:'My team asked fewer routine questions.',resultSeen:'I had an uninterrupted hour for planning.',wisdomGained:'A clear handoff gives both people more freedom.'},
      curiosity:{title:'How did Roman aqueducts carry water uphill?',phase:'Exploring',subject:'Ancient Rome',learningArea:'Intellectual',interest:'Travel',reasonToAsk:'I noticed the arches on a walk.',understanding:'Most channels used a gentle downhill slope. In some valleys a closed pipe let water rise again below its starting height.',explore:'Sketch the route across a valley.'},
      skill:{title:'Evening photography',currentLevel:'I rely on automatic settings.',desiredLevel:'Choose exposure by hand',subject:'Photography',learningArea:'Intellectual',interest:'Travel',motivation:'Remember evening walks.',proficiency:'Capture a sharp street scene after sunset.',resources:'Camera manual and a tripod',practicePlan:'Try three shutter speeds each Friday.',milestones:'First clear twilight photo',ability:'I can control motion blur.'},
      discovery:{title:'Light on the river',learned:'A slower shutter made the river look smooth.',sourceName:'An evening walk with a friend',surprised:'The bridge stayed sharp.',reconsidered:'I thought every long exposure would be blurry.',relevance:'I can photograph the places we visit at dusk.',explore:'Try moving lights next time.',subject:'Photography',learningArea:'Intellectual',interest:'Travel'},
      joyPlan:{when:'2026-06-20',anticipation:'Taking the ferry to see my sister.',outcome:'Completed',afterward:'We stayed on deck together until the last light faded.'},
      joyThanks:{once:'A small garden outside my kitchen.',ordinary:'Fresh water from the tap.',priceless:'A neighbor who knows my name.',season:'Time to grow herbs.',surprise:'The basil came back.',miss:'Picking leaves for dinner.'},
      joyReview:{span:'Monthly',anchor:'2026-06-01',date:'2026-06-30',happy:'Sunday breakfasts together.',alive:'Swimming at sunrise.',who:'My cousins.',worry:'Planning every detail.',neglected:'Sketching.',enough:'I enjoyed the slow weekends.',again:'Visit the lake.',stop:'Checking work email on Sundays.'},
      joyTime:{benefits:['Joy','Connection'],weekly:'3',monthly:'12',yearly:'150',note:'A walk with a friend after lunch.'},
      joyEnergy:{effect:'Energy drainer',context:'Three back-to-back status meetings.',changePlan:'Simplify',step:'Try a single written update on Fridays.'},
      joyHobby:{minutes:'5',effort:'Low',setting:'Outdoors',companyType:'Either',budget:'Free',familiar:'Used to love',step:'Sketch one leaf in the garden.'},
      joySource:{why:'Gardening gives me a quiet start and fresh herbs.',company:'My neighbor and I trade seedlings.',time:'Twenty minutes before breakfast.',cost:'A packet of seeds each spring.',lastEnjoyed:'2026-05-10',more:'Leave the watering can by the door.'},
      joyMoment:{myAge:'52',place:'The kitchen at home',activity:'Making dumplings together',scale:'Simple pleasure',reason:'Three generations at the same table, laughing at the shapes.'},
      joyDay:{picked:['An unhurried morning','Time outdoors'],enjoyed:'A walk to the market with a friend.',repeat:'Leave the phone at home on Sunday walks.'},
      waiting:{area:'Time together',why:'I miss our long conversations.',barrier:'Waiting for a shared vacation week.',small:'A picnic near home this weekend.',first:'Choose a park together.',progress:'Trying a smaller version'},
      opportunities:{experience:'Travel',years:'10',times:'2',meaning:'See a new place with family each spring and fall.',first:'A spring train trip.'},
      chapterReview:{span:'Quarterly',anchor:'2026-04-01',date:'2026-06-30',closer:'I kept three Fridays free.',delay:'A family train trip.',gain:'Time for a long walk.',release:'Rotate meeting notes.',enjoy:'We ate outside most evenings.',thanks:'Choose a date for our trip.'},
      readiness:{money:'Try a month on the planned budget.',time:'Protect two afternoons a week.',physical:'Walk the old town without rushing.',together:'Keep Sundays for family.',location:'Test a month abroad.',step:'Practice a work-free Friday.'},
      independence:{hours:'20',depends:'I approve every estimate.',delegate:'Let Mei handle routine estimates.',automate:'Schedule the weekly summary.',eliminate:'Retire duplicate reports.',month:'Train a backup for urgent calls.',quarter:'Rotate approvals with a named deputy.',keep:'Mentoring the team.',step:'Write the approval checklist together.'},
      transition:{stage:'Preparing',target:'2027-06-01',first:'Move to three workdays a week.',conditions:'Test the new household budget.',transfer:'Hand off Thursday meetings to Sam.',time:'Friday hikes with friends.',trial:'Keep Fridays free for 30 days.',check:'2027-05-01'},
      ageVision:{age:'70',home:'Near a park and a train station.',work:'Mentor on Tuesday mornings.',company:'Sunday supper with family.',ability:'Walk to the market and carry groceries home.',learn:'Sketch one new place each month.',give:'Teach a neighborhood class.',day:'Coffee outdoors, a walk with Mei, then time to paint.'},
      idealLife:{style:'Semi-retirement',day:'Three mornings of work and two days outdoors.',location:'Home in spring, a month abroad in autumn.',company:'A standing lunch with friends.',needs:'Prepare for long walks and test a shorter workweek.',week:'Retirement'},
      letters:{recipient:'My future self',body:'Do you still take Friday walks with Dad? I hope you remember how slowly he tells a story and how much we laugh.',revisit:'2030-05-12'}
    }[k]
    cover((learning[k]||joy[k]||future[k])[0],'Fictional example · No saved changes')
    return wrap((learning[k]?box(x.title,''):'')+(k==='joyTime'?box('Walking together',note('This week · 2h 30m recorded · 3h desired')):k==='joyHobby'?box('Sketch a leaf',note('Five minutes in the garden')):'')+answers({...x,kind:k})+(k==='letters'?box('Reply · 2030-05-12',note('We still walk on Fridays. Now I bring a notebook.')):''))
  }
  const businessGroups=['In Business','On Business','Personal','Unclassified','Overlap']
  function business(entries){
    if(window.LifeJournalWeb)return note('Read Time Tracker totals in the Mac or iPhone app.')
    const report=state.businessReport||{}
    const feed=report.feed
    let h=row(report.busy?note('Reading totals…'):button('lsReadBusiness',feed?'Refresh totals':'Read Time Tracker totals')+
      (feed?button('lsDisconnect','Disconnect'):''))
    if(report.error)h+=note('Could not read totals. Check pairing and connectivity.'+(feed?' Previous snapshot shown.':''))
    if(feed){
      const sums=new Map(businessGroups.map(g=>[g,0]))
      for(const [,label,ms] of feed.rows){
        const group=label??'Overlap'
        sums.set(group,sums.get(group)+ms)
      }
      const work=sums.get('In Business')+sums.get('On Business')
      const target=entries.find(x=>x.hours!==''&&x.hours!=null&&x.date<=now)
      h+=note('Connected · '+feed.from+' – '+feed.through+' · Eastern time')+
        (feed.rows.length?businessGroups.map(g=>'<div class="le-row"><strong>'+esc(g)+'</strong><span>'+duration(sums.get(g))+'</span></div>').join('')+
          note('Recorded business time per week · '+duration(work/4)+(target?' · Desired '+target.hours+' h ('+target.date+')':'')):
          note('No time recorded for these dates.'))+note('Snapshot · '+feed.asOf.replace('T',' '))
    }
    return box('Optional financial scenario',note('Save your responsibilities and handoffs here. Open a saved plan to reuse its target hours in Financial Freedom. Income figures stay in financial planning.')+
      button('fiSection','View business scenarios','owner'))+
      box('Time Tracker · Read-only',h+note('Business time adds In Business and On Business over 28 days. Financial Freedom uses all categories mapped to Work, which can include other jobs. Personal includes Survival. Cross-group overlaps count once, separately. No task names or notes. Disconnect or leave to clear the snapshot.'))
  }
  async function readBusiness(){
    if(window.LifeJournalWeb||id!=='independence'||state.businessReport?.busy)return
    const report=state.businessReport={busy:true,feed:state.businessReport?.feed}
    render()
    try{
      const result=await native({op:'businessTotals'}),x=result?.value
      if(result?.status!==200||x?.kind!=='businessTotals'||!Journal.validDate(x.from)||!Journal.validDate(x.through)||
        Date.parse(x.through)-Date.parse(x.from)!==27*86400000||typeof x.asOf!=='string'||!Array.isArray(x.rows)||
        !x.rows.every(([d,g,ms])=>Journal.validDate(d)&&d>=x.from&&d<=x.through&&(g===null||businessGroups.includes(g))&&Number.isSafeInteger(ms)&&ms>0))throw Error()
      report.feed=x
    }catch{report.error=true}
    report.busy=false
    if(getState()===state&&state.businessReport===report)render()
  }
  function readiness(){
    const nativeOnly=window.LifeJournalWeb
    const choices=[
      ['Financial','fiSection','Financial snapshot','snapshot'],
      ['Time','rhIdeal','My Ideal Week'],
      ['Physical','haSection','My Freedom to Enjoy Life','enjoy'],
      ['Relationship','relationships','Relationships & Connections'],
      ['Location','lsFuturePage','My Ideal Lifestyle','idealLife']
    ]
    return note('Use these sources as you reflect. Open the protected sections to reveal private details.')+
      choices.map(([label,a,t,v],i)=>box(label+' freedom',note(Object.values(prompts.readiness)[i].split(' · ')[1])+
        (nativeOnly&&['fiSection','haSection'].includes(a)?note('Available in the app'):button(a,t,v)))).join('')
  }
  const recipe=()=>list().find(x=>x.kind==='joyRecipe')
  function ingredientPicker(x){
    const options=[...new Set([...(recipe()?.ingredients||'').split('\n').map(s=>s.trim()).filter(Boolean),...(x.picked||[])])]
    return options.length?box('What was part of today?',options.map(s=>'<label class="fw-choice"><input type="checkbox" name="ingredient" value="'+esc(s)+'" '+(x.picked?.includes(s)?'checked':'')+'>'+esc(s)+'</label>').join('')):''
  }
  function learningHome(){
    cover('My Learning Journey','Questions, skills and discoveries')
    return wrap('<div class="pg-menu">'+Object.entries(learning).map(([k,[title,description,icon]])=>btn('lsPage',
      '<span class="lc-token">'+I(icon,20)+'</span><span class="lc-copy"><strong>'+esc(title)+'</strong><span>'+esc(description)+'</span></span>'+I('right',17),'lc-tile',k)).join('')+'</div>')
  }
  const booksBase='https://personal.homehomehooray.com/books.html'
  const validBook=value=>value.startsWith(booksBase+'#book/')&&/^[A-Za-z0-9_-]{1,128}$/.test(value.slice(booksBase.length+6))
  function bookButton(url){
    const title=url?'Open linked book':'Open Books in Practice'
    return window.LifeJournalWeb?'<a target="_blank" rel="noopener noreferrer" href="'+esc(url||booksBase+'#library')+'">'+title+'</a>':button('lsBook',title,url||'')
  }
  function applications(){
    return row(button('xpHome','My Life Experiments')+button('decisions','Decision Journal')+button('growth','Personal Growth')+button('lessons','Lessons Library'))
  }
  const mindQuestions=['What do I understand today that I didn’t understand a year ago?','Which idea would I like to try today?','Who helped me see something differently?','What could I explain more simply now?','What am I curious enough to practice today?','What assumption could I revisit?','What could I teach someone this week?']
  const mindPrompt=()=>note(mindQuestions[dayIndex%mindQuestions.length])
  function mindCard(){
    return '<section class="lc-box pv-summary">'+link('lsPage',learning.mind[0],'mind')+mindPrompt()+'</section>'
  }
  function mind(demo=false){
    cover(learning.mind[0],demo?'Fictional example · No saved changes':learning.mind[1])
    const rows=demo?[]:list()
    const practiced=new Set(rows.filter(x=>x.kind==='applied').flatMap(x=>x.refs))
    const lessons=demo?[]:stories.filter(s=>s.lesson?.trim()&&s.date<now)
    const lesson=lessons[dayIndex%lessons.length]
    function tile(label,k,example,filter=()=>true){
      const x=rows.find(y=>y.kind===k&&filter(y))
      return box(label,demo?note(example):(x?open(x):link('lsPage',learning[k][0],k)))
    }
    return wrap((demo?'':row(button('lsSample','Fictional example','mind')+button('lsPage','My Lifelong Learning Review','studyReview')))+mindPrompt()+
      tile('Something I’m curious about','curiosity','How do eyes adapt to darkness?',x=>['Curious','Exploring','Revisited'].includes(x.phase))+
      tile('What I’m learning','knowledge','A guide to night photography')+
      tile('A recent discovery','discovery','Streetlights reflect off wet pavement')+
      tile('A skill I’m developing','skill','Handheld evening photography')+
      tile('An idea to apply','knowledge','Try a slower shutter',x=>!practiced.has('story:'+x.id)&&!x.experience)+
      tile('Something I can teach','teaching','How to steady a camera')+
      box('A lesson to revisit',demo?note('The best light can come after sunset.'):lesson?link('read',lesson.date+' · '+lesson.title,lesson.id)+note(lesson.lesson):link('lessons','Lessons Library'))+
      (demo?box('Time spent learning',note('Photography · 2h this week')):link('lsPage','My Learning & Time','studyTime')+timeForJoy(rows.filter(x=>x.kind==='studyTime'),true)))
  }
  function learningPage(resume){
    if(id==='mind')return mind()
    const [title,description,,add]=learning[id]
    cover(title,description)
    const rows=list().filter(x=>x.kind===id)
    const tools=row(btn('lsNew',esc(add),'le-go',id)+button('lsSample','Fictional example',id))+resume
    if(id==='studyReview'){
      const p=state.chapterPeriod
      const controls=p?box(p.label,button('lsPage','All learning reviews',id)):row(choices.span.map(s=>button('lsStudyPeriod',s,s+':'+now)).join(''))
      return wrap(tools+controls+rows.filter(x=>!p||x.span===p.kind&&periodOf(x).start===p.start).map(x=>box(periodOf(x).label,open(x))).join(''))
    }
    if(id==='studyTime')return wrap(tools+timeForJoy(rows,true))
    const groups=id==='teaching'?{teachCategory:'Category',...topics}:id==='curiosity'?{phase:'Stage',...topics}:topics
    const filters=state.learningFilters||{}
    const active=Object.entries(filters)
    const controls=Object.entries(groups).map(([key,label])=>{
      const values=[...new Set(rows.map(x=>x[key]).filter(Boolean))].sort()
      if(!values.length)return ''
      return box(label,row(values.map(v=>btn('lsFilter',esc(v),filters[key]===v?'le-go':'le-ghost',key+':'+v)).join('')))
    }).join('')
    const shown=rows.filter(x=>active.every(([k,v])=>x[k]===v))
    return wrap(tools+(id==='belief'?row(button('values','Personal Values & Life Principles')):id==='teaching'?row(button('legacy','My Life Story & Legacy')+button('bookshelf','My Bookshelf')):id==='knowledge'?box('My reading',row(bookButton()+button('bookshelf','My Bookshelf'))+note('Books in Practice opens in your browser with its own library and sign-in.')):id==='applied'?applications():'')+
      (controls?'<details class="pg-fold" '+(active.length?'open':'')+'><summary>Filter · '+shown.length+' of '+rows.length+'</summary>'+controls+button('lsClearFilters','Clear filters')+'</details>':'')+
      (shown.map(x=>box([x.date,x.phase,x.subject,x.learningArea,x.interest].filter(Boolean).join(' · '),open(x)+
        (id==='skill'?note([x.currentLevel,x.desiredLevel].filter(Boolean).join(' → ')):''))).join('')||note(rows.length?'Try a different filter.':description)))
  }
  function joyHome(){
    cover('Joy & Happiness','Understanding my happiness')
    return wrap('<div class="pg-menu">'+Object.entries(joy).map(([k,[t,d,i]])=>btn('lsJoyPage',
      '<span class="lc-token">'+I(i,20)+'</span><span class="lc-copy"><strong>'+esc(t)+'</strong><span>'+esc(d)+'</span></span>'+I('right',17),'lc-tile',k)).join('')+'</div>'+
      note('Choose the experiences that matter to you. Reflections follow journal sync and backup settings.'))
  }
  function moments(filter=''){
    const visible=new Map(stories.map(s=>[s.id,s]))
    const chapters=list().filter(x=>x.kind==='chapters')
    const rows=[]
    for(const x of list().filter(x=>x.kind==='joyMoment')){
      const keys=refs(x),s=visible.get(keys.find(k=>k.startsWith('entry:'))?.slice(6))
      if(!s)continue
      const places=(Array.isArray(s.raw.appleJournalLocations)?s.raw.appleJournalLocations:[]).map(p=>p?.placeName||p?.city)
      const fields={Year:[s.date.slice(0,4)],Age:[x.myAge],People:[...s.people,...keys.filter(k=>k.startsWith('person:')).map(k=>k.slice(7))],
        Place:[x.place,...places],Activity:[x.activity],Chapter:chapters.filter(c=>includes(c,s)||keys.includes('story:'+c.id)).map(c=>c.title),Experience:[x.scale]}
      const tags=Object.entries(fields).flatMap(([group,values])=>values.filter(Boolean).map(v=>group+' · '+v))
      rows.push({s,x,tags})
    }
    rows.sort((a,b)=>b.s.date.localeCompare(a.s.date))
    const day=rows.filter(({s})=>s.date<now&&s.date.slice(5)===now.slice(5))
    const card=({s,x})=>box(s.date,link('read',s.title,s.id)+note([x.activity,x.scale].filter(Boolean).join(' · '))+open(x,'Reflection · '))
    const tags=[...new Set(rows.flatMap(r=>r.tags))].sort()
    const shown=rows.filter(r=>!filter||r.tags.includes(filter))
    return box('My Happiest Moments on This Day',day.map(({s})=>link('read',s.date+' · '+s.title,s.id)).join('')||note('No chosen memories from this day in earlier years.'))+
      '<label class="le-field">Explore by year, age, people, place, activity, chapter or experience<select id="joy-filter"><option value="">All chosen moments</option>'+
      tags.map(t=>'<option '+(t===filter?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'+
      '<div id="joy-results">'+(shown.map(card).join('')||note('Choose a memory to begin.'))+'</div>'
  }
  function filter(value){
    const content=document.createElement('div')
    content.innerHTML=moments(value)
    document.querySelector('#joy-results').innerHTML=content.querySelector('#joy-results').innerHTML
    state.joyFilter=value
  }
  function hobbyFinder(entries){
    const picked=state.hobbyFilter||{}
    const times=[['5','5 minutes'],['30','30 minutes'],['240','An afternoon · 4 hours'],['2880','A weekend · 48 hours']]
    const select=(k,label,items)=>'<label class="le-field">'+label+'<select name="'+k+'"><option value="">Any</option>'+
      items.map(item=>{
        const [value,t]=Array.isArray(item)?item:[item,item]
        return '<option value="'+esc(value)+'" '+(picked[k]===value?'selected':'')+'>'+esc(t)+'</option>'
      }).join('')+'</select></label>'
    const matches=entries.filter(x=>Object.entries(picked).every(([k,v])=>{
      if(!v)return true
      if(k==='minutes')return +x.minutes<=+v
      if(k==='budget'||k==='effort')return choices[k].includes(x[k])&&choices[k].indexOf(x[k])<=choices[k].indexOf(v)
      return x[k]===v||k==='setting'&&x[k]==='Anywhere'||k==='companyType'&&x[k]==='Either'
    }))
    return box('What Could I Enjoy Right Now?','<div id="joy-finder">'+
      select('minutes','Time available',times)+select('effort','Energy available',choices.effort)+select('setting','Where am I?',choices.setting.slice(0,-1))+
      select('companyType','Company',choices.companyType.slice(0,-1))+select('budget','Maximum cost',choices.budget)+select('familiar','Something familiar or new?',choices.familiar)+
      row(btn('lsHobbyFind','Find ideas','le-go')+button('lsHobbyClear','Clear filters'))+'</div>')+
      box('Ideas · '+matches.length,matches.map(x=>open(x)+note([x.minutes+' min',x.setting,x.budget,x.step].filter(Boolean).join(' · '))).join('')||
        note(entries.length?'Try a different time or clear a filter.':'Add a hobby to begin.'))
  }
  function joyPeriod(){
    return reviewPeriod(state.joyUnit||'Weekly',state.joyAnchor||state.joyReport.feed.through)
  }
  async function readJoy(){
    if(window.LifeJournalWeb||!['joyTime','joyLiving','studyTime','mind'].includes(id)||state.joyReport?.busy)return
    const report=state.joyReport={busy:true,feed:state.joyReport?.feed}
    render()
    try{
      const r=await native({op:'joyActivities'}),x=r?.value
      if(r?.status!==200||x?.kind!=='joyActivities'||!Journal.validDate(x.from)||!Journal.validDate(x.through)||x.through<x.from||
        typeof x.asOf!=='string'||!Array.isArray(x.rows)||!x.rows.every(([d,name,ms])=>Journal.validDate(d)&&d>=x.from&&d<=x.through&&
        (name===null||typeof name==='string'&&name.trim())&&Number.isSafeInteger(ms)&&ms>0))throw Error()
      report.feed=x
      delete state.joyAnchor
    }catch{report.error=true}
    report.busy=false
    if(getState()===state&&state.joyReport===report)render()
  }
  function timeForJoy(entries,study=false){
    const description=x=>study?(x.subject||'No subject assigned'):x.benefits.join(' · ')
    const report=state.joyReport||{},feed=report.feed
    const stored=entries.map(x=>open(x)+note(description(x))).join('')
    const controls=window.LifeJournalWeb?note('Use the app to read Time Tracker.'):row(report.busy?note('Reading totals…'):
      button('lsJoyRead',feed?'Refresh totals':'Read Time Tracker totals')+(feed?button('lsJoyClear','Disconnect'):''))
    const error=report.error?note('Could not read totals. Check pairing and connectivity.'+(feed?' Showing the previous snapshot.':'')):''
    const help=note('Daily activity names and totals only. Select an activity to set your own targets. Leaving this screen or disconnecting clears the snapshot.')
    if(!feed)return box('Time Tracker · Read-only',controls+error+help)+box('My activities',stored||note(study?'Choose the activities you count as learning. Assign each a subject to see totals.':'Choose what brings you joy, meaning, relaxation, connection, creativity or accomplishment.'))
    const p=joyPeriod(),sums=new Map(),names=new Set()
    for(const [date,name,ms] of feed.rows){
      if(name)names.add(name)
      if(date>=p.start&&date<=p.end)sums.set(name,(sums.get(name)||0)+ms)
    }
    const overlap=sums.get(null)||0
    const partial=p.start<feed.from||p.end>=feed.through
    const period=row(['Weekly','Monthly','Yearly'].map(unit=>btn('lsJoyUnit',unit,p.kind===unit?'le-go':'le-ghost',unit)).join(''))+
      row((p.start>feed.from?button('lsJoyShift','Earlier','-1'):'')+note(p.label)+(p.end<feed.through?button('lsJoyShift','Later','1'):''))
    const available=[...names].sort().filter(n=>!entries.some(x=>x.title===n))
    const bySubject=new Map(),counted=new Set()
    const totals=entries.map(x=>{
      if(study&&!counted.has(x.title)&&sums.has(x.title)){
        counted.add(x.title)
        const key=x.subject||'No subject assigned'
        bySubject.set(key,(bySubject.get(key)||0)+sums.get(x.title))
      }
      const target=x[p.kind.toLowerCase()]
      const actual=sums.has(x.title)?duration(sums.get(x.title)):'No separate time recorded'
      return open(x)+note(description(x))+note('Recorded · '+actual+(target?' · Desired '+target+' h':''))
    }).join('')
    return box('Time Tracker · Read-only',controls+error+note('Connected · '+feed.asOf.replace('T',' ')+' · Eastern time')+period+
      (partial?note('Partial period. Desired hours are for the full period.'):'')+
      note('Overlapping activities · '+duration(overlap))+(overlap?note('Overlaps are excluded from each activity. Recorded time may be incomplete.'):'')+
      (!sums.size?note('No records for these dates.'):'')+help)+
      (study?box('Recorded by subject',[...bySubject].map(([subject,ms])=>note(subject+' · '+duration(ms))).join('')||note('No matching totals for your selected activities.')):'')+
      box('My activities',totals||note('Choose an activity below to compare recorded and desired time.'))+
      '<details class="lc-box"><summary>Choose from Time Tracker · '+available.length+'</summary>'+
      note('Only names you save will sync with your journal.')+available.map(n=>button('lsJoyPick',n,n)).join('')+'</details>'
  }
  const livingQuestions=['What would make today a day I am glad I lived?','What small pleasure could I enjoy today?','Who would I love to spend time with today?','What could I leave open for a surprise?','What would I enjoy doing simply for fun?']
  const dayIndex=Math.floor(Date.parse(now)/86400000)
  const livingPrompt=()=>note(livingQuestions[dayIndex%livingQuestions.length])
  function joyCard(){
    return '<section class="lc-box pv-summary">'+link('lsJoyPage',joy.joyLiving[0],'joyLiving')+livingPrompt()+'</section>'
  }
  const upcoming=xs=>xs.filter(x=>!x.outcome||x.outcome==='Looking forward').sort((a,b)=>(a.when||'9999').localeCompare(b.when||'9999'))
  function living(demo=false){
    cover(joy.joyLiving[0],demo?'Fictional example · No saved changes':joy.joyLiving[1])
    const rows=demo?[]:list(), group=k=>rows.filter(x=>x.kind===k)
    const dates=new Map(stories.map(s=>[s.id,s.date]))
    const date=x=>dates.get(x.refs.find(k=>k.startsWith('entry:'))?.slice(6))
    const moments=group('joyMoment').filter(date).sort((a,b)=>date(b).localeCompare(date(a)))
    const hobbies=group('joyHobby')
    const tile=(title,k,xs,example)=>box(title,demo?note(example):xs.map(x=>open(x,(x.when||date(x)||x.date)+' · ')).join('')+link('lsJoyPage',joy[k][0],k))
    return wrap((demo?'':row(button('lsSample','Fictional example','joyLiving')))+livingPrompt()+
      tile('Recent joyful moments','joyMoment',moments.slice(0,3),'The first tomatoes of summer')+
      tile('On this day','joyMoment',moments.filter(x=>date(x)<now&&date(x).slice(5)===now.slice(5)).slice(0,3),'Two years ago · A picnic by the lake')+
      tile('Something to look forward to','joyPlan',upcoming(group('joyPlan')).slice(0,1),'Dinner with my sister')+
      tile('A simple pleasure today','joyHobby',hobbies.length?[hobbies[dayIndex%hobbies.length]]:[],'Five minutes of sketching')+
      tile('Gratitude','joyThanks',group('joyThanks').slice(0,1),'A garden outside my kitchen')+
      (demo?box('Time for activities I love',note('Walking · 2h this week')):link('lsJoyPage',joy.joyTime[0],'joyTime')+timeForJoy(group('joyTime'))))
  }
  const memoryId=x=>'memory-'+x.id
  function newMemory(x){
    if(x?.kind!=='joyPlan'||x.outcome!=='Completed'||drafts['ls:'+x.id]||x.refs.some(k=>k.startsWith('entry:'))||data.events.some(e=>e.id===memoryId(x)))return
    return {id:memoryId(x),title:x.title,date:x.when||x.date,notes:x.afterward||'',lesson:'',people:'',area:'Quality of Life'}
  }
  function joyMemory(x){
    if(x.kind!=='joyPlan')return ''
    const memory=stories.find(s=>s.id===memoryId(x))
    if(memory)return link('read','Linked memory · '+memory.date,memory.id)
    const m=newMemory(x)
    if(!m)return ''
    if(state.preview)return box('Preview new memory',[m.title,m.date,m.area,m.notes].filter(Boolean).map(note).join('')+
      row(button('lsCreate','Create linked memory',id)+button('lsCancel','Cancel')))
    const related=x.refs.map(k=>k.startsWith('dream:')?data.dreams?.[k.slice(6)]:
      k.startsWith('shared:')?data.relationships?.[k.slice(7)]:null).filter(Boolean)
    const companions=refs(x).filter(k=>k.startsWith('person:')).map(k=>k.slice(7))
    return box('Memories',window.lifeMemoryChoices({stories,source:x,date:m.date,companions,related,action:'lsReuse',link,btn})+
      row(btn('lsChooseMemory','Link existing memory','le-go',id)+button('lsPreview','Preview new memory',id)))
  }
  function joyPage(resume){
    if(id==='joyLiving')return living()
    const [title,desc,,add]=joy[id]
    cover(title,desc)
    const entries=list().filter(x=>x.kind===id)
    const today=entries.find(x=>x.date===now)
    const daily=id==='joyDay',base=recipe()
    const control=daily&&today?button('lsEdit','Update today’s reflection',today.id):btn('lsFutureNew',esc(add),'le-go',id)
    let h=row(control+button('lsSample','Fictional example',id))+resume
    if(id==='joyReview'){
      const p=state.chapterPeriod
      return wrap(h+(p?box(p.label,button('lsJoyPage','All joy reviews',id)):row(choices.span.map(s=>button('lsJoyPeriod',s,s+':'+now)).join('')))+
        entries.filter(x=>!p||x.span===p.kind&&periodOf(x).start===p.start).map(x=>box(periodOf(x).label,open(x))).join(''))
    }
    if(id==='joyThanks')h+=box('I Once Dreamed of the Life I Have Today',entries.filter(x=>x.once?.trim()).map(x=>open(x)+note(x.once)).join('')||note('Write about a wish that has come true.'))
    if(id==='joyPlan')return wrap(h+['Looking forward','Completed','Set aside'].map(t=>box(t,(t==='Looking forward'?upcoming(entries):entries.filter(x=>x.outcome===t)).map(x=>open(x,x.when?x.when+' · ':'')).join('')||note('Nothing here yet.'))).join(''))
    if(id==='joyTime')return wrap(h+timeForJoy(entries))
    if(id==='joyHobby')return wrap(h+hobbyFinder(entries))
    if(id==='joyEnergy')return wrap(h+row(button('wbEnergy','My Energy & Well-being')+button('lsFuturePage','My Business Independence','independence')+button('xpHome','My Life Experiments'))+
      note('Choose your own response to activities, environments and responsibilities.')+
      choices.effect.map(t=>box(t,entries.filter(x=>x.effect===t).map(x=>open(x,x.date+' · ')+note([x.changePlan,x.step].filter(Boolean).join(' · '))).join('')||note('No observations yet.'))).join(''))
    if(id==='joyMoment')return wrap(h+moments(state.joyFilter))
    if(daily)h+=box('My ingredients for a good day',(base?base.ingredients.split('\n').filter(Boolean).map(note).join(''):note('Think about rest, movement, learning, meaningful work or an unhurried conversation.'))+
      row(base?button('lsEdit','Edit ingredients',base.id):button('lsFutureNew','Choose ingredients','joyRecipe')))+
      note('A short evening reflection. Choose what was present and what you would like to repeat.')+button('fwOpen','Daily reflection','fwEvening:'+now)
    else h+=note('What would you love to do more often? Think of family, nature, learning, creativity, helping others or quiet time alone.')
    return wrap(h+entries.map(x=>box(x.date,open(x)+(x.lastEnjoyed?note('Last enjoyed · '+x.lastEnjoyed):''))).join(''))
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
      if(s.checkin)return box('Energy check-in · '+s.title,note(['Physical energy','Mental energy','Emotional well-being'].map((l,i)=>s.checkin.answers[i]?l+' · '+s.checkin.answers[i]:'').filter(Boolean).join(' / '))+link('wbEnergy','My Energy & Well-being'))
      return '<div>'+link(s.action,s.type+' · '+s.title,s.ref)+(s.story?mediaGrid(s.story.raw):'')+'</div>'
    }).join('')
    const text=joyMemory(x)+answers(x)+(x.replies||[]).map(r=>box('Reply · '+r.date,note(r.body))).join('')+
      (x.versions||[]).slice().reverse().map(v=>'<details class="lc-box"><summary>Earlier version · '+esc(v.date)+' · '+esc(v.title)+'</summary>'+answers(v)+refs(v).map(k=>note(index.get(k)?.title||'Unavailable link')).join('')+'</details>').join('')
    const connections=x.kind==='independence'&&!window.LifeJournalWeb?
      box('Optional financial scenario',note('Link this plan and use its target hours. Keep income figures in Financial Freedom.')+
        button('fiOwnerFrom','Use this plan in Financial Freedom',x.id)):
      x.kind==='idealLife'?box('Plan this lifestyle',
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
    const practice=['skill','curiosity'].includes(x.kind)?box(x.kind==='skill'?'Practice history':'Discoveries',
      row(button('lsPractice',x.kind==='skill'?'Log practice':'Add a discovery',x.id))+
      list().filter(y=>y.kind==='discovery'&&y.refs.includes('story:'+x.id)).map(y=>open(y,y.date+' · ')).join('')):''
    const application=['knowledge','discovery'].includes(x.kind)?row(button('lsApply','Record how I applied this',x.id)):''
    const book=x.kind==='knowledge'&&x.bookLink&&validBook(x.bookLink)?row(bookButton(x.bookLink)):''
    return wrap(book+application+practice+row(button('lsEdit',x.kind==='letters'?'Edit or reply':'Edit',x.id)+related('story:'+x.id,!!practice))+connections+text+
      (links?box(x.kind==='chapters'?'Favorites & connections':'Connections',links):'')+timeline)
  }
  function page(){
    if(state.view==='lsLearning')return learningHome()
    if(state.view==='lsJoy')return joyHome()
    if(state.view==='lsFuture')return futurePage()
    if(state.view==='lsExample')return sample(id)
    if(state.view==='lsEditor') return editor()
    if(state.view==='lsDetail'){
      const x=db[id]
      if(x?.kind==='joyMoment'&&!stories.some(s=>x.refs.includes('entry:'+s.id)))return detail(null)
      return detail(x)
    }
    const home=state.view==='legacy'
    const period=state.chapterPeriod
    const inPeriod=x=>!period||(x.span===period.kind&&Journal.validDate(x.anchor)&&periodOf(x).start===period.start)
    const resume=Object.entries(drafts).filter(([k,d])=>k.startsWith('ls:')&&(home||id==='joyDay'&&d.fields.kind==='joyRecipe'||d.fields.kind===id&&inPeriod(d.fields)))
      .map(([k,d])=>link('lsEdit','Continue draft · '+sections[d.fields.kind][0]+' · '+d.fields.date,k.slice(3))).join('')
    if(state.view==='lsSection'&&learning[id])return learningPage(resume)
    if(state.view==='lsSection'&&joy[id])return joyPage(resume)
    if(home){
      cover('My Life Story & Legacy','The experiences I want to remember')
      return wrap('<div class="pg-menu">'+Object.entries(sections).filter(([k])=>!learning[k]&&!k.startsWith('joy')&&(!future[k]||k==='letters')).map(([k,[t,d,i]])=>btn('lsPage',
        '<span class="lc-token">'+I(i,20)+'</span><span class="lc-copy"><strong>'+esc(t)+'</strong><span>'+esc(d)+'</span></span>'+I('right',17),'lc-tile',k)).join('')+'</div>'+resume)
    }
    if(state.future){
      if(id==='present')return present()
      const [title,desc,,add]=future[id]
      cover(title,desc)
      const entries=list().filter(x=>x.kind===id&&inPeriod(x))
      if(id==='ageVision')entries.sort((a,b)=>Number(a.age)-Number(b.age))
      if(id==='letters')entries.sort((a,b)=>Number(!!ready(b))-Number(!!ready(a)))
      const extra=id==='chapterReview'?box(period?.label||'Choose a period',note('Reflect on the life you are building, the freedom you gained and what you might release.')+
        (period?button('lsFuturePage','All chapter reviews','chapterReview'):row(choices.span.map(s=>button('lsPeriod',s,s+':'+now)).join('')))):
        id==='waiting'?box('Try a smaller version',note('Could a shared afternoon come before a long trip? Choose one first step and link a dream or a person.')):
        id==='opportunities'?box('A horizon you choose',note('Ten years with two trips a year gives 20 possible trips. Use your own horizon for holidays, gatherings or traditions. This is a planning estimate.')):
        id==='readiness'?readiness():id==='independence'?business(entries):id==='transition'?
        box('A small trial',note('Link a Life Experiment, goal, commitment or Weekly Focus item under Link sources. Revisit your plan to record the outcome.')+
          row(button('xpHome','My Life Experiments')+button('vision','Life Vision & Goals')+button('commitments','Personal Commitments')+button('fwOpen','Weekly Focus','fwWeek:'+now))):''
      const ages=id==='ageVision'?box('Choose a milestone',row([60,65,70,75,80,85].map(age=>{
        const old=entries.find(x=>+x.age===age)
        return button(old?'lsOpen':'lsAge','Age '+age,old?.id||String(age))
      }).join(''))+note('Choose another age for a custom milestone. Edit a saved vision to keep its earlier versions.')):''
      return wrap(row(btn('lsFutureNew',esc(add),'le-go',id)+button('lsSample','Fictional example',id))+resume+ages+extra+
        note({waiting:'Revisit a small step to record what happened.',opportunities:'Make a separate estimate for each experience.',chapterReview:'Open a saved review to see its earlier versions.',transition:'Which change would you like to try first?',readiness:'Your answers are personal. There is no score.',independence:'What would you still choose to do?',ageVision:'Where will you wake up and who will share your day?',idealLife:'Try working by choice, a slower pace or a season abroad. Link people and goals under Link sources.',letters:'Your existing letters are here too. Choose a birthday or another date for an in-app reminder. Open a letter to reply.'}[id])+
        entries.map(x=>box([x.kind==='chapterReview'?periodOf(x).label:x.kind==='opportunities'?estimate(x):x.progress,x.stage,x.age?'Age '+x.age:x.style,x.date,ready(x)?'Ready to revisit':x.revisit].filter(Boolean).join(' · '),open(x))).join(''))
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
    if(a==='lsBook'){
      if(window.LifeJournalWeb||v&&(!validBook(v)||db[id]?.bookLink!==v))return
      try{
        if(!await native({op:'openItinerary',url:v||booksBase+'#library'}))notify('Could not open Books in Practice.')
      }catch{notify('Could not open Books in Practice.')}
      return
    }
    if(a==='lsJoyRead')return readJoy()
    if(a==='lsReadBusiness')return readBusiness()
    if(a==='lsJoyClear')delete state.joyReport
    else if(a==='lsJoyUnit')state.joyUnit=v
    else if(a==='lsJoyShift')state.joyAnchor=adjacentReview(joyPeriod(),Number(v))
    else if(a==='lsHobbyFind'){
      state.hobbyFilter=Object.fromEntries([...document.querySelectorAll('#joy-finder select')].map(el=>[el.name,el.value]))
    }else if(a==='lsHobbyClear')delete state.hobbyFilter
    else if(a==='lsDisconnect')delete state.businessReport
    else if(a==='lsLearning')change('lsLearning')
    else if(a==='lsClearFilters')delete state.learningFilters
    else if(a==='lsFilter'){
      const i=v.indexOf(':'),key=v.slice(0,i),value=v.slice(i+1)
      if(!['phase','teachCategory',...Object.keys(topics)].includes(key))return
      const filters=state.learningFilters||={}
      if(filters[key]===value)delete filters[key]
      else filters[key]=value
    }
    else if(a==='lsJoy')change('lsJoy')
    else if(a==='lsJoyPage')change('lsSection',v)
    else if(a==='lsFuture')change('lsFuture')
    else if(a==='lsReuse'){
      const x=db[id], memory=v.slice(id.length+1)
      if(state.view!=='lsDetail'||!newMemory(x)||!v.startsWith(id+':')||!stories.some(s=>s.id===memory))
        return notify('Reopen the plan to check its links.')
      if(!await savePlanEdit({type:'legacy',id,before:x,value:{...x,refs:[...x.refs,'entry:'+memory]}}))return
      notify('Memory linked')
    }
    else if(['lsPreview','lsCreate','lsCancel'].includes(a)){
      if(state.view!=='lsDetail'||v!==id)return
      const m=newMemory(db[id])
      if(a==='lsCreate'){
        if(!m||state.preview!==JSON.stringify(m))return notify('Preview the current plan again.')
        if(!await savePlanEdit(Journal.patch(null,m)))return
        delete state.preview
        change('read',m.id)
      }else state.preview=a==='lsPreview'&&m?JSON.stringify(m):null
    }
    else if(a==='lsPeriod'||a==='lsJoyPeriod'||a==='lsStudyPeriod'){
      const [kind,date]=v.split(':')
      if(!choices.span.includes(kind)||!Journal.validDate(date))return
      change('lsSection',a==='lsStudyPeriod'?'studyReview':a==='lsJoyPeriod'?'joyReview':'chapterReview')
      getState().future=true
      getState().chapterPeriod=reviewPeriod(kind,date)
    }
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
    } else if(a==='lsChooseMemory'||a==='lsApply'||a==='lsPractice'||a==='lsJoyPick'||a==='lsAge'||a==='lsFutureNew'||a==='lsEdit'||a==='lsNew'||a==='lsAchieve'){
      const key=a==='lsEdit'||a==='lsChooseMemory'?v:planId('story'), draft=drafts['ls:'+key]
      change('lsEditor',key)
      const next=getState()
      next.chooseMemory=a==='lsChooseMemory'
      next.base=draft?draft.base:db[key]||null
      next.initial=draft?.fields||next.base||{kind:v,id:key,date:now,refs:[]}
      if(a==='lsNew'&&v==='curiosity')next.initial.phase='Curious'
      if(a==='lsApply'&&['knowledge','discovery'].includes(db[v]?.kind)){
        Object.assign(next.initial,{kind:'applied',refs:['story:'+v],subject:db[v].subject,learningArea:db[v].learningArea,interest:db[v].interest})
      }
      if(a==='lsPractice'){
        const source=db[v]
        Object.assign(next.initial,{kind:'discovery',refs:['story:'+v],subject:source.subject,learningArea:source.learningArea,interest:source.interest})
      }
      if(a==='lsJoyPick')Object.assign(next.initial,{kind:['studyTime','mind'].includes(id)?'studyTime':'joyTime',title:v})
      if((a==='lsFutureNew'||a==='lsNew')&&['chapterReview','joyReview','studyReview'].includes(v))Object.assign(next.initial,{span:state.chapterPeriod?.kind||'Monthly',anchor:state.chapterPeriod?.start||now})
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
        x.title=(x.title||'').trim()
        if(learning[x.kind]){
          for(const k of Object.keys(prompts[x.kind]))x[k]=(x[k]||'').trim()
          if(x.kind==='studyReview'){
            if(!choices.span.includes(x.span)||!Journal.validDate(x.anchor))return status.textContent='Choose a period and a date within it.'
            if(!Object.keys(prompts.studyReview).some(k=>!['span','anchor'].includes(k)&&x[k]))return status.textContent='Answer at least one question.'
            x.title||='Learning · '+periodOf(x).label
          }
          if(x.kind==='belief'&&!x.former&&!x.presentView)return status.textContent='Describe your earlier or current belief.'
          if(x.kind==='teaching'&&!x.expertise)return status.textContent='Describe what you can teach.'
          if(x.kind==='knowledge'&&x.bookLink&&!validBook(x.bookLink))return status.textContent='Paste a Books in Practice address ending in #book/ and the book ID, without other parameters.'
          if(x.kind==='applied'&&!x.actionTaken)return status.textContent='Describe the action you took.'
          if(x.kind==='curiosity'&&!x.phase)x.phase='Curious'
          if(x.kind==='discovery'){
            if(!x.learned)return status.textContent='Describe what you learned or practiced.'
            x.title||=x.learned.split('\n')[0].slice(0,80)
          }
          if(state.base){
            const {versions=[],...previous}=state.base
            x.versions=[...versions,previous]
          }
        }
        if(['joyTime','studyTime'].includes(x.kind)){
          if(x.kind==='joyTime'&&!x.benefits.length)return status.textContent='Choose what this activity gives you.'
          if(list().some(y=>y.kind===x.kind&&y.id!==id&&y.title===x.title))return status.textContent='Edit the existing activity to change its targets.'
          for(const [key,max] of [['weekly',168],['monthly',744],['yearly',8784]])if(x[key]&&!(+x[key]>=0&&+x[key]<=max))return status.textContent='Check the '+key+' hours.'
        }
        if(x.kind==='joyEnergy'&&!x.effect)return status.textContent='Choose how this affected you.'
        if(x.kind==='joyHobby'&&(!Number.isSafeInteger(+x.minutes)||+x.minutes<1))return status.textContent='Enter the time needed in whole minutes.'
        if(x.kind==='joyRecipe'){
          if(!x.ingredients.trim())return status.textContent='Add at least one ingredient.'
          x.title='My ingredients for a good day'
          x.date=now
        }
        if(x.kind==='joyDay'){
          if(!x.picked.length&&!x.enjoyed.trim()&&!x.repeat.trim())return status.textContent='Choose an ingredient or add a thought.'
          if(x.date>now||list().some(y=>y.kind===x.kind&&y.date===x.date&&y.id!==id))return status.textContent='Choose a past or current day without an existing reflection.'
          x.title='My day · '+x.date
        }
        if(x.kind==='joySource'&&x.lastEnjoyed&&(!Journal.validDate(x.lastEnjoyed)||x.lastEnjoyed>now))return status.textContent='Choose a past or current date.'
        if(x.kind==='joyMoment'){
          const keys=x.refs.filter(k=>k.startsWith('entry:'))
          const source=state.catalog.get(keys[0])?.story
          if(keys.length!==1||!source)return status.textContent='Choose exactly one memory or journal entry under Link sources.'
          if(list().some(y=>y.kind===x.kind&&y.id!==id&&y.refs.includes(keys[0])))return status.textContent='This memory is already in My Happiest Moments.'
          if(x.myAge&&!/^[0-9]{1,3}$/.test(x.myAge))return status.textContent='Use whole years for your age.'
          x.date=source.date
          x.title||='Happy moment · '+source.date
        }
        if(x.kind==='independence'&&x.hours&&(!Number.isFinite(+x.hours)||+x.hours<0||+x.hours>168))
          return status.textContent='Choose between 0 and 168 hours a week.'
        if(x.kind==='transition'&&[x.target,x.check].some(d=>d&&!Journal.validDate(d)))return status.textContent='Choose valid dates.'
        if(x.kind==='opportunities'&&!estimate(x))return status.textContent='Enter whole positive years and occasions per year.'
        if(x.kind==='waiting'&&!x.small?.trim()&&!x.first?.trim())return status.textContent='Describe a smaller version or first step.'
        if(x.kind==='joyPlan'&&x.when&&(!Journal.validDate(x.when)||x.outcome==='Completed'&&x.when>now))return status.textContent='Check the date. Completed experiences need a current or past date.'
        if(x.kind==='joyThanks'||x.kind==='joyReview'){
          if(!Object.keys(prompts[x.kind]).some(k=>!['span','anchor'].includes(k)&&x[k]?.trim()))return status.textContent='Answer at least one question.'
          if(x.kind==='joyReview'&&(!choices.span.includes(x.span)||!Journal.validDate(x.anchor)))return status.textContent='Choose a period and date.'
          x.title||=x.kind==='joyThanks'?'Gratitude · '+x.date:'Joy · '+periodOf(x).label
        }
        if(x.kind==='chapterReview'){
          if(!choices.span.includes(x.span)||!Journal.validDate(x.anchor))return status.textContent='Choose a period and a date within it.'
          if(!['closer','delay','gain','release','enjoy','thanks'].some(k=>x[k]?.trim()))return status.textContent='Answer at least one reflection question.'
          x.title||='My Next Chapter · '+periodOf(x).label
        }
        if(['waiting','opportunities','chapterReview','readiness','independence','transition'].includes(x.kind)){
          x.title||=sections[x.kind][0]+' · '+x.date
          if(!Object.keys(prompts[x.kind]).some(k=>k!=='stage'&&x[k]?.trim()))return status.textContent='Add at least one answer.'
          if(state.base){
            const {versions=[],...previous}=state.base
            x.versions=[...versions,previous]
          }
        }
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
    if(a==='lsChooseMemory')document.querySelector('#ls-search')?.focus()
  }
  return {page,act,input,related,dashboard,presentCard,joyCard,mindCard,filter}
}

;
'use strict'
// Permissions belong to the book. Checkboxes, recipient and confirmation are
// temporary and are never restored from another export or device.
window.LifeBookPrint=function({state,getState,books,sample,sources,mediaGrid,esc,cover,control,select,field,view,row,note,prose,
  savePlanEdit,notify,change,render,stories}){
  const labels=['Private','Family','Selected people','Excluded']
  const formats={'Memoir':'6 × 9 in · Memoir','A4':'A4 · 210 × 297 mm','US Letter':'US Letter · 8.5 × 11 in','Square':'8 × 8 in · Photo book'}
  const audience=['Private','Family','Selected people']
  const $=s=>document.querySelector(s)
  const getBook=()=>state.ref?books[state.ref]:sample
  function flags(x){
    const text=[x.title,x.body,x.type,x.tags].join(' ')
    return [
      [x.type==='Journal'||x.journal,'Private journal'],
      [/health|medica|diagnos|doctor|therapy|hospital|健康|病|医生|药/i.test(text),'Health'],
      [/financ|money|salary|debt|loan|mortgage|bank|\$|财务|收入|钱|贷款/i.test(text),'Financial details'],
      [/relationship|conflict|divorce|argument|abuse|challenge|争吵|离婚|矛盾/i.test(text),'Relationships or difficult experiences'],
      [/letter|dear |亲爱的|书信/i.test(text),'Personal letter'],
      [x.location||/address|location|street|avenue|road|地址|地点|街道/i.test(text),'Location'],
      [x.people||/relationship|@|\d{3}[- .]\d{3}[- .]\d{4}/i.test(text),'Other people or contact details'],
      [x.photo,'Check faces, places and background details']
    ].filter(([yes])=>yes).map(([,label])=>label)
  }
  function rows(b,archive=state.archive){
    const out=[], map=sources(), events=new Map(stories.map(s=>[s.id,s]))
    function add(key,type,title,body,extra={}){
      const item={key,type,title,body:body||'',...extra}
      item.flags=flags(item)
      out.push(item)
    }
    add('cover','Front cover',b.title,b.subtitle)
    if(b.dedication) add('dedication','Opening','Dedication',b.dedication)
    if(b.intro) add('intro','Opening','Introduction',b.intro)
    for(const [n,c] of b.chapters.entries()){
      add('chapter:'+c.id,'Chapter',c.title||'Chapter '+(n+1),c.intro)
      for(const i of c.items){
        const s=map.get(i.key)
        if(!s){add(i.key,'Unavailable','Source unavailable','',{blocked:true});continue}
        const event=events.get(i.key.slice(i.key.indexOf(':')+1))
        const hints={people:event?.people.length||i.key.startsWith('relationship:'),journal:event?.journal,
          location:event?.raw.appleJournalLocations?.length,tags:[event?.raw.area,...(event?.raw.areas||[]),event?.raw.entryTags].join(' ')}
        add(i.key,s.type,s.title,[s.date,s.text].filter(Boolean).join('\n\n'),hints)
        for(const m of i.media){
          const path=m.path, video=/\.(mov|mp4)$/i.test(path)
          add(i.key+'|'+path,video?'Video · digital only':'Photo',video?'Video':'Photo',m.caption,
            {photo:path,blocked:(video&&!archive)||!s.media?.includes(path)})
        }
      }
    }
    return out
  }
  const policy=(x)=>state.rules[x.key]||{level:'Private',names:''}
  function eligible(x){
    const rule=policy(x)
    if(x.blocked||!labels.includes(rule.level)||rule.level==='Excluded') return false
    if(state.audience==='Private') return true
    if(state.audience==='Family') return rule.level==='Family'
    const who=state.who.trim().toLowerCase()
    return !!who&&rule.level==='Selected people'&&rule.names.split(/[,，\n]/).some(n=>n.trim().toLowerCase()===who)
  }
  function card(x,i){
    if(x.blocked) return '<article class="lc-box">'+note(x.type+' · Unavailable for this copy')+'</article>'
    const rule=policy(x)
    return '<article class="lc-box">'+note(x.type)+'<h3>'+esc(x.title)+'</h3>'+
      (x.photo?mediaGrid({appleResources:[x.photo]}):'')+prose(x.body)+
      (x.flags.length?'<p class="bp-flag">Review · '+esc(x.flags.join(' · '))+'</p>':'')+
      select('Permission','rule-'+i,rule.level,labels)+
      (rule.level==='Selected people'?field('Allowed names · separate with commas','names-'+i,rule.names):'')+
      '<label class="fw-choice"><input type="checkbox" name="pick-'+i+'" '+(state.chosen.has(i)?'checked ':'')+(eligible(x)?'':'disabled')+'>Include in this '+(state.archive?'archive':'PDF')+'</label></article>'
  }
  const chosen=()=>state.parts.filter((x,i)=>state.chosen.has(i)&&eligible(x))
  function status(){
    const count=chosen().length
    $('#bp-count').textContent=count+' selected'
    for(const [i,x] of state.parts.entries()){
      const el=$('[name="pick-'+i+'"]')
      if(!el) continue
      el.disabled=!eligible(x)
      if(el.disabled){el.checked=false;state.chosen.delete(i)}
    }
  }
  function reset(){
    state.chosen.clear()
    for(const el of document.querySelectorAll('#bp-form input[type=checkbox]')) el.checked=false
    status()
  }
  function input(el){
    const [key,n]=el.name.split('-'), i=Number(n), x=state.parts[i]
    if(key==='pick'){
      if(el.checked&&eligible(x)) state.chosen.add(i)
      else state.chosen.delete(i)
      return status()
    }
    if(key==='who'){state.who=el.value;return reset()}
    if(key==='names'){state.rules[x.key].names=el.value;state.dirty=true;return reset()}
    if(key==='audience'){state.audience=el.value;state.who=''}
    if(key==='rule'){state.rules[x.key]={level:el.value,names:''};state.dirty=true}
    state.chosen.clear()
    render(document.querySelector('#le-scroll').scrollTop)
  }
  function review(){
    cover(state.archive?'Digital Archive':'Privacy Review',state.ref?'Private by default':'Fictional sample · No saved changes')
    if(state.stale||!current()) return view(note('This book or a source changed. Return to My Bookshelf and review it again.'))
    return view('<div id="bp-form" class="le-form">'+
      note('Nothing is included automatically. Check every line and photo. Local keyword and record checks can miss sensitive details.')+
      select('Intended audience','audience',state.audience,audience)+
      (state.audience==='Selected people'?field('One intended reader','who',state.who):'')+
      (state.archive?note('Limit each archive to under 100 MB. Original files may contain GPS, faces, voices and hidden metadata. Anyone with this unencrypted ZIP can copy it. Review every file.'):'')+
      note('Private copies may include any permitted item. Family and named copies require matching permissions. Excluded items stay out. A saved copy can be forwarded by anyone who has it.')+
      row((state.ref?control('bpStore','Save permissions'):control('bpSample','Select sample pages'))+control('bpFormat',state.archive?'Review archive':'Print layouts','',true)+'<span id="bp-count">'+chosen().length+' selected</span>')+
      (state.dirty&&state.ref?note('Save permission changes before continuing. This clears your selection.'):'')+
      state.parts.map(card).join('')+row((state.ref?control('bpStore','Save permissions'):'')+control('bpFormat',state.archive?'Review archive':'Print layouts','',true))+'</div>')
  }
  function layout(){
    cover('Print Layouts','Choose the finished page size')
    return view('<div class="bk-pair">'+Object.entries(formats).map(([key,label])=>
      control('bpSize',label,key,state.format===key)).join('')+
      note('Portrait pages include front and back covers, contents, page numbers and space for binding. Photos keep their proportions. Videos stay in Life Compass.')+
      row(control('bpConfirm','Review PDF','',true)+control('back','Change selection')))
  }
  function summary(){
    cover(state.archive?'Archive Review':'PDF Review',state.archive?'Offline reading and preservation':formats[state.format])
    return view(note('For '+(state.audience==='Selected people'?state.who:state.audience)+' · '+state.selected.length+' selected items')+
      (state.archive?note('Includes searchable HTML, plain text, JSON, original selected files and SHA-256 checksums. No access controls after saving.'):note('Only the items below will be printed. A neutral cover is used when the book title is not selected.'))+
      state.selected.map(x=>'<article class="lc-box"><h3>'+esc(x.title)+'</h3>'+prose(x.body)+
        (x.photo?mediaGrid({appleResources:[x.photo]}):'')+note(x.flags.join(' · '))+'</article>').join('')+
      '<label class="fw-choice"><input id="bp-agree" type="checkbox">I reviewed this selection and approve this copy.</label>'+
      row(control('bpGenerate',state.archive?'Prepare archive':'Generate PDF','',true)+control('back',state.archive?'Change selection':'Back to layouts'))+
      note('Prepared locally. Saving requires a separate action. No message is sent.'))
  }
  function page(){
    if(state.view==='bkPrivacy') return review()
    if(!current()) {cover('Review required','');return view(note('The book changed. Return to My Bookshelf and start a new review.'))}
    return state.view==='bkLayout'?layout():summary()
  }
  function snapshot(b,parts){return JSON.stringify([b,parts])}
  function current(){
    const b=getBook()
    return !!b&&state.snapshot===snapshot(b,rows(b))
  }
  async function act(a,v){
    if(a==='bpStart'||a==='bpArchive'){
      const b=v?books[v]:sample
      if(!b) return
      const archive=a==='bpArchive', parts=rows(b,archive)
      change('bkPrivacy',v)
      Object.assign(getState(),{archive,parts,snapshot:snapshot(b,parts),rules:JSON.parse(JSON.stringify(b.permissions||{})),
        chosen:new Set(),who:'',audience:'Private'})
    } else if(!current()){
      state.stale=true
      render()
      return
    } else if(a==='bpSample'&&!state.ref){
      state.parts.forEach((x,i)=>{if(eligible(x))state.chosen.add(i)})
    } else if(a==='bpStore'){
      const b=books[state.ref]
      if(!b||!state.dirty) return notify('No permission changes to save.')
      const value={...b,permissions:state.rules}
      if(!await savePlanEdit({type:'book',id:b.id,before:b,value})) return
      state.rules=JSON.parse(JSON.stringify(value.permissions))
      state.snapshot=snapshot(value,state.parts)
      state.dirty=false
      state.chosen.clear()
      notify('Permissions saved. Select items for this copy.')
    } else if(a==='bpFormat'){
      if(state.dirty&&state.ref) return notify('Save your permission changes first.')
      const selected=chosen()
      if(!selected.some(x=>x.key!=='cover')) return notify('Select at least one page beyond the cover.')
      change(state.archive?'bkConfirm':'bkLayout',state.ref)
      Object.assign(getState(),{archive:state.archive,selected,snapshot:state.snapshot,format:'Memoir',who:state.who,audience:state.audience})
    } else if(a==='bpSize') state.format=v
    else if(a==='bpConfirm'){
      change('bkConfirm',state.ref)
      Object.assign(getState(),{selected:state.selected,snapshot:state.snapshot,format:state.format,who:state.who,audience:state.audience})
    } else if(a==='bpGenerate'){
      if(!$('#bp-agree')?.checked) return notify('Confirm the reviewed selection first.')
      const face=state.selected.find(x=>x.key==='cover')
      const payload={confirmed:true,format:state.format,title:face?.title||'Life Compass',subtitle:face?.body||'',
        parts:state.selected.filter(x=>x!==face).map(x=>({title:x.title,body:x.body,...(x.photo?{photo:x.photo.split('/').pop()}:{})}))}
      $('#bp-agree').checked=false
      const action=$('[data-do=bpGenerate]')
      action.disabled=true
      action.textContent='Preparing…'
      try{
        const result=await window.webkit.messageHandlers.journal.postMessage({op:state.archive?'bookArchive':'bookPDF',payload})
        if(result?.problem) notify(result.problem)
      } catch {notify('Could not prepare your copy. Check the selected files and try again.')}
      finally {action.disabled=false;action.textContent=state.archive?'Prepare archive':'Generate PDF'}
      return
    }
    render()
  }
  return {page,act,input}
}

;
'use strict'
// Only book-specific writing and stable source keys are saved. Resolve the
// current sources on every view, respecting journal visibility and merges.
window.LifeBookshelf=function({state,getState,data,stories,mediaGrid,mapResource,scroller,now,esc,btn,link,cover,
  planId,drafts,persistDrafts,change,undo,render,savePlanEdit,notify}){
  const books=data.lifeBooks||{}, reading=data.bookReading||{}, id=state.ref, dk='bk:'+id
  const styles=['Classic Memoir','Family Photo Book','Letters & Wisdom']
  const seasons=['spring','summer','fall','winter']
  const clone=x=>JSON.parse(JSON.stringify(x))
  const blank=()=>({id:planId('chapter'),title:'',intro:'',items:[]})
  const fresh=()=>({id:planId('book'),title:'',subtitle:'',dedication:'',intro:'',season:'fall',
    style:styles[0],status:'In progress',chapters:[blank()]})
  const sample={title:'The Long Way Home',subtitle:'回家的路',season:'summer',style:styles[0],
    dedication:'For the ones who always waited at the gate.',intro:'Sample book · These pages are fictional and stay outside your library.',
    chapters:[{id:'gate',title:'At the garden gate',intro:'We took the long way home on Sundays. Grandpa knew where the figs grew over the wall, and I knew which stones would wobble under our feet.',items:[]},
      {id:'light',title:'一盏灯 · A light in the window',intro:'天黑了，厨房的灯亮了。外婆把两双筷子摆在碗边，笑着说：“回来啦。”\n\nThe kitchen light came on at dusk. Two pairs of chopsticks waited beside the bowls.',items:[]}]}
  const row=h=>'<div class="le-row">'+h+'</div>'
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const prose=t=>t?'<p class="bk-prose">'+esc(t)+'</p>':''
  const control=(a,t,v='',primary=false)=>btn(a,esc(t),primary?'le-go':'le-ghost',v)
  const field=(label,k,v,area=false)=>'<label class="le-field">'+esc(label)+(area?
    '<textarea rows="3" name="'+k+'">'+esc(v)+'</textarea>':'<input name="'+k+'" value="'+esc(v)+'">')+'</label>'
  const select=(label,k,v,options)=>'<label class="le-field">'+esc(label)+'<select name="'+k+'">'+options.map(t=>
    '<option value="'+esc(t)+'" '+(v===t?'selected':'')+'>'+esc(t[0].toUpperCase()+t.slice(1))+'</option>').join('')+'</select></label>'
  const view=h=>'<div class="le-length pg pv-page le-form bk-page">'+h+'</div>'
  const art=s=>'<canvas aria-hidden="true" data-season="'+(seasons.includes(s)?s:'fall')+'"></canvas>'
  const jacket=b=>'<div class="bk-jacket bk-style'+styles.indexOf(b.style)+'">'+art(b.season)+
    '<strong>'+esc(b.title||'Untitled')+'</strong><span>'+esc(b.subtitle)+'</span></div>'
  const byRecent=()=>Object.values(books).sort((a,b)=>(reading[b.id]?.opened||0)-(reading[a.id]?.opened||0)||b.updated-a.updated)
  const resume=b=>control('bkRead',reading[b.id]?'Continue reading':'Read',b.id,true)
  function dashboard(){
    const list=byRecent()
    return '<section class="lc-box pv-summary">'+row(link('bookshelf','My Bookshelf')+control('bkNew','Create book'))+
      (list.length?'<div class="bk-mini">'+list.slice(0,3).map(b=>btn('bkRead',jacket(b),'bk-cover-button',b.id)).join('')+'</div>'+
        row(resume(list[0])+note(list[0].title)) : link('bkSample','Read a sample book'))+'</section>'
  }
  const printBook=()=>window.LifeBookPrint({state,getState,books,sample,sources,mediaGrid,esc,cover,control,select,field,view,row,note,prose,
    savePlanEdit,notify,change,render,stories})
  const nativePDF=!!window.webkit?.messageHandlers?.journal
  const headings=['The year at a glance','Our favorite moments','Family milestones','Places we visited','People who mattered',
    'Challenges we overcame','Things we accomplished','What we learned','What we are grateful for','A letter to our future selves']
  function suggestions(year){
    const events=new Map(stories.map(s=>['entry:'+s.id,s]))
    return [...sources().values()].filter(s=>s.date.slice(0,4)===year).sort((a,b)=>a.date.localeCompare(b.date)).map(s=>{
      const e=events.get(s.key), raw=e?.raw||{}
      const tags=[raw.entryTags,raw.area,raw.areas].join(' ')
      const group=s.favorite?1:s.type==='Letters'?9:s.type==='Lessons'?7:
        /gratitude|thank|感恩|感谢/i.test(tags)?8:s.type==='Challenges'||/challenge|挑战/i.test(tags)?5:
        s.type==='Achievements'||/achievement|成就/i.test(tags)?6:
        s.type==='Turning points'||/milestone|birthday|anniversary|生日|纪念/i.test(tags)?2:
        raw.appleJournalLocations?.length||/travel|旅行/i.test(tags)?3:
        e?.people?.length||s.key.startsWith('relationship:')?4:0
      return {s,group}
    })
  }
  function annual(){
    const year=state.bookYear
    cover('Annual Family Yearbook','Our Family · '+year)
    const matches=suggestions(year)
    const years=[...new Set([now.slice(0,4),...[...sources().values()].map(s=>s.date.slice(0,4)).filter(y=>/^\d{4}$/.test(y))])].sort().reverse()
    return view(row(control('bkBuildYear','Open in Book Builder','',true)+control('back','Back to shelf'))+
      note('Nothing is preselected. Only checked links enter your draft. Add photos and videos separately in the builder. Changing years clears checks.')+
      '<div class="le-row">'+years.map(y=>control('bkChooseYear',y,y,y===year)).join('')+'</div>'+
      note(matches.length+' suggestions by date. Favorites come first, then record types and tags, places and people. Other entries go in the overview. You can rearrange chapters later.')+
      '<div id="bk-annual">'+headings.map((title,i)=>{
        const group=matches.filter(x=>x.group===i)
        return '<article class="lc-box"><h3>'+ (i+1)+' · '+title+'</h3>'+ (group.map(({s})=>
          '<label class="fw-choice"><input type="checkbox" value="'+esc(s.key)+'">'+esc([s.date,s.type,s.title].join(' · '))+'</label>').join('')||
          note(i===9?'Write your own letter in the builder.':'Add your own words in the builder.'))+'</article>'
      }).join('')+'</div>'+control('bkBuildYear','Open in Book Builder','',true))
  }
  function shelf(){
    cover('My Bookshelf','Your private collection')
    const all=byRecent(), filter=state.filter||'All'
    const list=all.filter(b=>filter==='All'||b.status===filter||filter==='Recent'&&reading[b.id])
    return view(row(control('bkNew','Create book','',true)+control('bkSample','Read sample')+(nativePDF?control('bpStart','Print sample')+control('bpArchive','Archive sample'):'')+link('bkYear','Annual Family Yearbook'))+
      Object.keys(drafts).filter(k=>k.startsWith('bk:')).map(k=>link('bkEdit','Continue draft · '+(drafts[k].fields.title||'Untitled'),k.slice(3))).join('')+
      (all.length?row(['All','In progress','Completed','Recent'].map(t=>control('bkFilter',t,t,t===filter)).join('')):'')+
      '<div class="bk-shelf">'+list.map(b=>'<article>'+btn('bkRead',jacket(b),'bk-cover-button',b.id)+
        note(b.status+' · '+b.chapters.length+' chapters')+row(resume(b)+control('bkEdit','Edit',b.id)+(nativePDF?control('bpStart','Privacy & PDF',b.id)+control('bpArchive','Digital archive',b.id):''))+'</article>').join('')+'</div>'+
      (!all.length?'<article class="bk-example">'+jacket(sample)+'<div><h2>Start with a story</h2>'+note('Choose memories, arrange chapters and add your own words. The originals stay in your journal.')+
        link('bkSample','Open this sample')+'</div></article>':!list.length?note('No books in this view yet.'):''))
  }
  let index
  function sources(){
    if(index) return index
    index=new Map()
    function put(key,type,title,date,text,extra={}){
      index.set(key,{key,type,title,date:date||'',text,...extra})
    }
    for(const s of stories){
      const media=(s.raw.appleResources||[])
      put('entry:'+s.id,s.raw.reviewPeriod?'Reflections':s.journal?'Journal':'Memories',s.title,s.date,
        s.note===s.title?'':s.note,{favorite:s.fav,media:Array.isArray(media)?media.filter(p=>p!==mapResource(s.raw) && /^\.\.\/Resources\/[a-f0-9-]{36}\.(jpeg|png|heic|gif|mov|mp4)$/i.test(p)):[]})
      if(s.lesson) put('lesson:'+s.id,'Lessons',s.title,s.date,s.lesson)
    }
    const labels={belief:'Changing beliefs',teaching:'What I can teach',studyReview:'Learning reviews',knowledge:'Ideas in practice',studyTime:'Learning activities',applied:'Applied knowledge',curiosity:'Questions',skill:'Skills',discovery:'Learning journal',joyPlan:'Anticipation',joyThanks:'Gratitude',joyReview:'Joy reviews',joyTime:'Time for joy',joyEnergy:'Energy reflections',joyHobby:'Simple pleasures',joySource:'Sources of joy',joyMoment:'Happy moments',joyDay:'Good days',joyRecipe:'Ingredients of a good day',waiting:'Things to try',opportunities:'Opportunities',chapterReview:'Next chapter reviews',readiness:'Freedom readiness',independence:'Business independence',transition:'Life transitions',ageVision:'Age visions',idealLife:'Ideal lifestyles',chapters:'Life chapters',turns:'Turning points',achievements:'Achievements',challenges:'Challenges',wisdom:'Wisdom',letters:'Letters',
      shared:'Shared experiences',value:'Values',principle:'Principles'}
    const omit=new Set(['id','kind','date','updated','title','person','status','origin','revisit','rank','period','stage'])
    for(const [prefix,records] of [['life',data.lifeStory],['relationship',data.relationships],['value',data.valuesLibrary]]){
      for(const x of Object.values(records||{})){
        if(prefix==='value'&&!['value','principle'].includes(x.kind)) continue
        const text=Object.entries(x).filter(([k,v])=>!omit.has(k)&&typeof v==='string'&&v.trim()).map(([,v])=>v).join('\n\n')
        const type=labels[x.kind]||'Relationships'
        const person=x.person&&PeopleMerge.normalize(data,x.person)
        put(prefix+':'+x.id,type,[person,x.title].filter(Boolean).join(' · ')||type,x.date,text)
      }
    }
    for(const [period,text] of Object.entries(data.reflections||{})) if(typeof text==='string'&&text.trim())
      put('reflection:'+period,'Reflections',period+' reflection',period,text)
    return index
  }
  const book=state.book, chapter=book?.chapters[state.active]
  function results(){
    const q=(state.query||'').trim().toLowerCase(), type=state.type||'All sources'
    const used=new Set(book.chapters.flatMap(c=>c.items.map(i=>i.key)))
    const matches=[...sources().values()].filter(s=>!used.has(s.key)&&
      (type==='All sources'||s.type===type||type==='Favorites'&&s.favorite||type==='Photos & videos'&&s.media?.length)&&
      (!q||[s.title,s.date,s.text].some(t=>t?.toLowerCase().includes(q))))
    const limit=state.limit||15
    return matches.slice(0,limit).map(s=>link('bkAdd',[s.date,s.type,s.title].filter(Boolean).join(' · '),s.key)).join('')+
      (matches.length>limit?control('bkMore','More results'):'')||note('No more matching sources.')
  }
  const moveButtons=(kind,i,n)=> (i?control('bkUp'+kind,'Move up',i):'')+(i+1<n?control('bkDown'+kind,'Move down',i):'')
  function itemCard(item,i){
    const s=sources().get(item.key)
    return '<article class="lc-box"><h3>'+esc(s?.title||'Source unavailable')+'</h3>'+note(s?[s.type,s.date].join(' · '):'This page is omitted while its source is unavailable.')+
      (s?.media||[]).map((path,m)=>{
        const chosen=item.media.find(a=>a.path===path)
        const k=i+'-'+m
        return '<label class="fw-choice"><input type="checkbox" name="include-'+k+'" '+(chosen?'checked':'')+'>Include media '+(m+1)+'</label>'+
          mediaGrid({appleResources:[path]})+field('Caption '+(m+1),'caption-'+k,chosen?.caption)
      }).join('')+row(moveButtons('Item',i,chapter.items.length)+control('bkRemove','Remove from book',i))+'</article>'
  }
  function builder(){
    cover('Book Builder','Private draft · Your sources stay unchanged')
    const types=['All sources','Favorites','Photos & videos',...new Set([...sources().values()].map(s=>s.type))]
    return view('<form class="le-form" id="bk-form">'+row(control('bkSave','Save book','',true)+control('bkPreview','Preview')+control('bkDiscard','Discard draft'))+
      '<p class="le-mini" role="status" id="bk-status"></p>'+
      field('Book title','title',book.title)+field('Subtitle','subtitle',book.subtitle)+
      '<div class="bk-pair">'+select('Cover landscape','season',book.season,seasons)+select('Design','style',book.style,styles)+'</div>'+
      select('Book status','status',book.status,['In progress','Completed'])+
      field('Dedication','dedication',book.dedication,true)+field('Introduction','intro',book.intro,true)+
      '<h2>Chapters</h2>'+note('Drag the handle or use the move buttons. Select a chapter to edit its pages.')+
      '<div id="bk-order">'+book.chapters.map((c,i)=>'<div class="bk-order" data-chapter="'+i+'"><span class="bk-grip" aria-hidden="true">⠿</span>'+
        control('bkChapter',(i+1)+' · '+(c.title||'Untitled'),i,i===state.active)+row(moveButtons('Chapter',i,book.chapters.length))+'</div>').join('')+'</div>'+
      row(control('bkAppend','Add chapter')+control('bkSort','Chronological order')+(book.chapters.length>1?control('bkDrop','Remove chapter'):''))+
      '<h2 id="bk-chapter">Chapter '+(state.active+1)+'</h2>'+field('Chapter title','chapterTitle',chapter.title)+field('Chapter introduction','chapterIntro',chapter.intro,true)+
      chapter.items.map(itemCard).join('')+'<h3 id="bk-picker">Add to this chapter</h3>'+
      note('Choose individual sources. Change which photos or videos appear and add captions above.')+
      select('Source type','sourceType',state.type||'All sources',types)+
      '<label class="le-field">Search titles, dates and text<input name="query" type="search" value="'+esc(state.query)+'"></label>'+
      '<div id="bk-results">'+results()+'</div>'+row(control('bkSave','Save book','',true)+control('bkPreview','Preview'))+'</form>')
  }
  function read(){
    const f=new FormData(document.querySelector('#bk-form'))
    for(const k of ['title','subtitle','season','style','status','dedication','intro']) book[k]=f.get(k)
    chapter.title=f.get('chapterTitle')
    chapter.intro=f.get('chapterIntro')
    chapter.items.forEach((item,i)=>{
      const media=sources().get(item.key)?.media||[]
      item.media=item.media.filter(a=>!media.includes(a.path))
      media.forEach((path,m)=>{
        const key=i+'-'+m
        if(f.has('include-'+key)) item.media.push({path,caption:f.get('caption-'+key)})
      })
    })
  }
  async function remember(){
    drafts[dk]={fields:clone(book),base:state.base,active:state.active,id:'',areas:[],originalAreas:[]}
    const status=document.querySelector('#bk-status')
    const saved=await persistDrafts()
    if(status) status.textContent=saved?'Draft saved on this device':'Draft storage unavailable. Save the book before leaving.'
    if(!saved) notify('Draft storage unavailable. Save the book before leaving.')
  }
  function input(el){
    if(['query','sourceType'].includes(el.name)){
      state[el.name==='query'?'query':'type']=el.value
      state.limit=15
      document.querySelector('#bk-results').innerHTML=results()
      return
    }
    if(state.confirm){
      document.querySelector('[data-do=bkDiscard]').textContent='Discard draft'
      const drop=document.querySelector('[data-do=bkDrop]')
      if(drop) drop.textContent='Remove chapter'
    }
    state.confirm=''
    read()
    return remember()
  }
  function pages(b){
    const list=[{id:'cover',title:b.title||'Untitled',front:true}]
    for(const [i,c] of b.chapters.entries()){
      list.push({id:c.id,title:c.title||'Chapter '+(i+1),intro:c.intro,number:i+1})
      for(const item of c.items){
        const s=sources().get(item.key)
        if(s) list.push({id:item.key,title:s.title,source:s,item})
      }
    }
    return list
  }
  function reader(){
    const b=state.preview||books[id]
    cover('Reading Mode',state.sample?'Sample book':state.preview?'Draft preview':b?.title)
    if(!b) return view(note('Book unavailable.'))
    const list=pages(b), progress=state.progress||reading[id]||{marks:[]}
    const n=Math.max(0,list.findIndex(p=>p.id===progress.page)), p=list[n]
    const marked=progress.marks.includes(p.id)
    let body
    if(p.front) body=jacket(b)+prose(b.dedication)+prose(b.intro)
    else if(p.number) body=art(b.season)+note('Chapter '+p.number)+'<h2>'+esc(p.title)+'</h2>'+prose(p.intro)
    else {
      const s=p.source
      const media=p.item.media.filter(m=>s.media?.includes(m.path)).map(m=>'<figure>'+mediaGrid({appleResources:[m.path]})+'<figcaption>'+esc(m.caption)+'</figcaption></figure>').join('')
      body=note(s.date)+'<h2>'+esc(s.title)+'</h2>'+(b.style===styles[1]?media+prose(s.text):prose(s.text)+media)
    }
    const nav=()=>row((n?control('bkGo','Previous',list[n-1].id):'')+note('Page '+(n+1)+' of '+list.length)+
      (n<list.length-1?control('bkGo','Next page',list[n+1].id,true):control('bkGo','Front cover','cover')))
    const toc=only=>list.map((page,i)=>only&&!progress.marks.includes(page.id)?'':link('bkGo',(i+1)+' · '+page.title,page.id)).join('')
    return view(row(control('bkMode',state.dark?'Light mode':'Dark mode')+control('bkMark',marked?'Remove bookmark':'Bookmark'))+
      '<details class="pg-fold"><summary>Contents & bookmarks</summary><div class="bk-toc">'+(toc(true)?'<h3>Bookmarks</h3>'+toc(true):'')+
      '<h3>Contents</h3>'+toc(false)+'</div></details>'+nav()+
      '<article class="bk-paper bk-style'+styles.indexOf(b.style)+(state.dark?' bk-night':'')+'">'+body+'</article>'+nav())
  }
  function page(){
    if(state.view==='bkReader') return reader()
    if(state.view==='bkBuilder') return builder()
    if(state.view==='bkAnnual') return annual()
    return shelf()
  }
  function reorder(from,to){
    const active=chapter.id
    const [c]=book.chapters.splice(from,1)
    book.chapters.splice(to,0,c)
    state.active=book.chapters.findIndex(c=>c.id===active)
  }
  function mount(root){
    for(const canvas of root.querySelectorAll('canvas[data-season]')) if(canvas.clientWidth) paint(canvas,canvas.dataset.season,true)
    for(const handle of root.querySelectorAll('.bk-grip')){
      handle.onpointerdown=e=>{
        e.preventDefault()
        handle.setPointerCapture(e.pointerId)
        handle.classList.add('bk-moving')
      }
      handle.onpointermove=e=>{
        if(!handle.hasPointerCapture(e.pointerId)) return
        const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-chapter]')
        for(const row of root.querySelectorAll('[data-chapter]')) row.classList.toggle('bk-target',row===target)
        if(e.clientY<scroller.getBoundingClientRect().top+45) scroller.scrollTop-=18
        if(e.clientY>scroller.getBoundingClientRect().bottom-45) scroller.scrollTop+=18
      }
      handle.onlostpointercapture=()=>{
        handle.classList.remove('bk-moving')
        root.querySelector('.bk-target')?.classList.remove('bk-target')
      }
      handle.onpointerup=e=>{
        const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-chapter]')
        if(!target||!root.contains(handle)) return
        read()
        reorder(Number(handle.parentElement.dataset.chapter),Number(target.dataset.chapter))
        remember()
        render(scroller.scrollTop)
      }
    }
  }
  async function act(a,v){
    if(a==='bkFilter') state.filter=v
    else if(a==='bkYear'){change('bkAnnual','');getState().bookYear=now.slice(0,4)}
    else if(a==='bkChooseYear') state.bookYear=v
    else if(['bkNew','bkEdit','bkBuildYear'].includes(a)){
      const initial=a==='bkEdit'?books[v]:fresh()
      if(a==='bkBuildYear'){
        const picked=new Set([...document.querySelectorAll('#bk-annual input:checked')].map(el=>el.value))
        initial.title='Our Family · '+state.bookYear
        initial.style=styles[1]
        initial.chapters=headings.map(title=>({...blank(),title}))
        for(const {s,group} of suggestions(state.bookYear)) if(picked.has(s.key)) initial.chapters[group].items.push({key:s.key,media:[]})
      }
      const key=a==='bkEdit'?v:initial.id, draft=drafts['bk:'+key]
      change('bkBuilder',key)
      const next=getState()
      next.base=draft?draft.base:books[key]||null
      next.book=clone(draft?.fields||initial)
      next.active=draft?.active||0
      if(a==='bkBuildYear') next.query=state.bookYear
    } else if(['bkPreview','bkRead','bkSample'].includes(a)){
      if(a==='bkPreview') read()
      if(a==='bkRead'&&books[v]){
        const before=reading[v]||null
        const value={id:v,page:'cover',marks:[],...before,opened:Date.now()}
        if(!await savePlanEdit({type:'reading',id:v,before,value})) notify('Reading without saving your recent activity.')
      }
      change('bkReader',v)
      const next=getState()
      next.sample=a==='bkSample'
      next.preview=a==='bkPreview'?clone(book):a==='bkSample'?sample:null
      next.dark=matchMedia('(prefers-color-scheme: dark)').matches
    } else if(a==='bkMode') state.dark=!state.dark
    else if(a==='bkGo'||a==='bkMark'){
      const before=reading[id]||null
      const x=state.progress||before||{id,page:'cover',marks:[]}
      const list=pages(state.preview||books[id])
      const page=a==='bkGo'?v:list.find(p=>p.id===x.page)?.id||'cover'
      const marks=new Set(x.marks)
      if(a==='bkMark') marks.has(page)?marks.delete(page):marks.add(page)
      const value={id,page,marks:[...marks],opened:Date.now()}
      if(state.preview) state.progress=value
      else if(!await savePlanEdit({type:'reading',id,before,value})) return
    } else {
      read()
      const i=Number(v), delta=a.startsWith('bkUp')?-1:1
      if(a==='bkMore'){
        state.limit=(state.limit||15)+15
        document.querySelector('#bk-results').innerHTML=results()
        return
      }
      if(a==='bkSave'||a==='bkDiscard'){
        if(a==='bkSave'){
          if(!book.title.trim()) return notify('Enter a book title.')
          if(!await savePlanEdit({type:'book',id,before:state.base,value:{...book,updated:Date.now()}})) return
        } else if(state.confirm!==a){
          state.confirm=a
          document.querySelector('[data-do=bkDiscard]').textContent='Confirm discard'
          return
        }
        delete drafts[dk]
        if(!await persistDrafts()) notify('Could not clear the local draft.')
        undo()
        render()
        return
      }
      if(a==='bkAdd'){
        const s=sources().get(v)
        if(!s||book.chapters.some(c=>c.items.some(j=>j.key===v))) return
        chapter.items.push({key:v,media:(s.media||[]).map(path=>({path,caption:''}))})
      } else if(a==='bkRemove') chapter.items.splice(i,1)
      else if(a==='bkAppend'){book.chapters.push(blank());state.active=book.chapters.length-1}
      else if(a==='bkChapter') state.active=i
      else if(a==='bkDrop'){
        if(state.confirm!==a){
          state.confirm=a
          document.querySelector('[data-do=bkDrop]').textContent='Confirm removal'
          return
        }
        book.chapters.splice(state.active,1)
        state.active=0
      } else if(a==='bkSort'){
        const date=item=>sources().get(item.key)?.date||'9999'
        for(const c of book.chapters) c.items.sort((a,b)=>date(a).localeCompare(date(b)))
        book.chapters.sort((a,b)=>date(a.items[0]||{}).localeCompare(date(b.items[0]||{})))
        state.active=book.chapters.indexOf(chapter)
      } else if(a.endsWith('Chapter')) reorder(i,i+delta)
      else if(a.endsWith('Item')) chapter.items.splice(i+delta,0,chapter.items.splice(i,1)[0])
      state.confirm=''
      if(a!=='bkChapter') void remember()
      render(scroller.scrollTop)
      if(['bkAppend','bkChapter'].includes(a)) document.querySelector('#bk-chapter').scrollIntoView()
      return
    }
    render()
  }
  return {page,act,mount,input,dashboard,printBook}
}

;
'use strict'

// Direct links live only in the directory. Never materialize inherited tags on entries.
function tagGraph(catalog = []) {
  const key = name => name.toLowerCase()
  const parents = new Map(catalog.map(t=>[key(t.name),t.parents || []]))
  function expand(names) {
    const seen = new Map(names.map(n=>[key(n),n]))
    for (const id of seen.keys())
      for (const parent of parents.get(id) || [])
        if (!seen.has(key(parent))) seen.set(key(parent),parent)
    return [...seen.values()]
  }
  function specific(names) {
    if (names.length < 2) return names
    const ancestors = new Set(expand(names.flatMap(n=>parents.get(key(n)) || [])).map(key))
    const leaves = names.filter(n=>!ancestors.has(key(n)))
    return leaves.length ? leaves : names
  }
  function paths(name, seen = new Set()) {
    const id = key(name)
    const next = (parents.get(id) || []).filter(p => !seen.has(key(p)) && key(p) !== id)
    if (!next.length) return [[name]]
    const branch = new Set(seen).add(id)
    return next.flatMap(p => paths(p, branch).map(path => [...path, name]))
  }
  return {expand,specific,paths,cyclic:()=>[...parents].some(([id,names])=>
    expand(names).some(n=>key(n)===id))}
}

// A tag has one area. Keep its own assignment when no parent has an
// area or multiple parents disagree. Resolve ancestors before descendants.
function resolveTagAreas(catalog = []) {
  const index = new Map(catalog.map(t=>[t.name.toLowerCase(),t]))
  const inherited = new Map()
  const memo = new Map()
  function resolve(tag) {
    const id = tag.name.toLowerCase()
    if (memo.has(id)) return memo.get(id)
    memo.set(id,tag) // Guard imported cycles. The editor rejects new cycles.
    const areas = new Set((tag.parents || []).map(n=>index.get(n.toLowerCase()))
      .filter(Boolean).map(parent=>resolve(parent).area).filter(Boolean))
    if (areas.size === 1) {
      const [area] = areas
      inherited.set(id,area)
      if (tag.area !== area) memo.set(id,{...tag,area})
    }
    return memo.get(id)
  }
  return {catalog:catalog.map(resolve),inherited}
}

// One reviewed transaction per operation. Keep only the affected IDs and
// original field values for undo, never a second copy of journal text.
function createTagManager({ areas, replica, btn, esc, cover, render, notify, main }) {
  const key = s => s.toLowerCase()
  const visible = data => data.events.filter(e =>
    e.entryType === 'journal' && !e.archived && !Journal.hidden(e, data))
  let sourceRevision, source = '', target = '', search = '', alpha = false, preview, last, busy = false
  let converting = false, person = '', replacement = '', allowEmpty = false
  const tags = e => Journal.entryTags(e.entryTags)
  let adding = false, area = ''
  const usageOptions = [
    ['all','All usage',()=>true],['unused','Unused',n=>n===0],['used','Used',n=>n>0],
    ['once','Used once',n=>n===1],['few','2–5 entries',n=>n>=2 && n<=5],
    ['many','6–10 entries',n=>n>=6 && n<=10],['frequent','11+ entries',n=>n>10],
  ]
  let usage = usageOptions[0]
  let filterArea = '*', filterParent = '', group = null
  const matches = (name,assigned,parents=[],count) => usage[2](count) &&
    (!filterParent || (filterParent==='none' ? !parents.length : parents.some(n=>'p:'+key(n)===filterParent))) &&
    (filterArea==='*' || filterArea===(assigned || '')) &&
    key(name).includes(key(search.trim()))
  const parentOptions = (names,current) => names.map(n=>{
    const value = 'p:'+key(n)
    return '<option value="'+esc(value)+'" '+(value===current?'selected':'')+'>#'+esc(n)+'</option>'
  }).join('')
  function parentFilterOptions(list) {
    const used = new Set([...list.values()].flatMap(t=>t.parents || []).map(key))
    const eligible = [...list.values()].filter(t=>used.has(key(t.name)) &&
      (filterArea==='*' || filterArea===(t.area || ''))).map(t=>t.name).sort((a,b)=>a.localeCompare(b))
    if (filterParent.startsWith('p:') && !eligible.some(n=>'p:'+key(n)===filterParent)) filterParent = ''
    return `
        <option value="">All tags</option><option value="none" ${filterParent==='none'?'selected':''}>No parent</option>
        ${parentOptions(eligible,filterParent)}`
  }
  function index(events) {
    const map = new Map()
    for (const e of events) for (const name of tags(e)) {
      const k = key(name)
      if (!map.has(k)) map.set(k, {name, count: 0})
      map.get(k).count++
    }
    for (const t of resolveTagAreas(replica.view.data.tagCatalog).catalog)
      map.set(key(t.name),{...t,count:map.get(key(t.name))?.count || 0})
    return map
  }
  let cleanup = false, finding = null, selected = new Set(), findings = []
  function cleanupList(events) {
    const groups = journalTagFindings(events)
    findings = []
    const sections = [['spelling','Spelling issues'],['duplicates','Possible duplicates'],['vague','Vague tags']]
    const tag = t => '#' + esc(t.name) + ' (' + t.count + ')'
    return `<div class="le-row">${btn('tmList','All tags','le-ghost')}</div>
      <h2>Tag Cleanup</h2>
      <p>Review one suggestion at a time. Counts show visible journal entries. Nothing changes until you confirm a preview.</p>
      ${sections.map(([kind,title])=>`<section class="tc-group">
        <h3>${title} · ${groups[kind].length}</h3>
        ${groups[kind].map(item=>{
          const id = findings.push({...item,kind})-1
          return `<article class="le-block"><strong>${tag(item.from)}${item.other ? ' + '+tag(item.other) : item.to ? ' → #'+esc(item.to) : ''}</strong>
            <p class="le-mini">${item.reason}</p>
            ${btn('tmReview','Review','le-ghost',String(id),'aria-label="Review #'+esc(item.from.name)+'"')}</article>`
        }).join('') || '<p class="le-mini">No matches found.</p>'}</section>`).join('')}`
  }
  function cleanupReview(events,cancel) {
    const rows = events.filter(e=>tags(e).includes(source))
    const count = rows.filter(e=>selected.has(e.id)).length
    return `<h2>Review #${esc(source)}</h2><p>${finding.reason}</p>
      ${finding.other ? btn('tmSwap','Reverse direction','le-ghost') : ''}
      <label>Replace #${esc(source)} with<input id="tm-name" maxlength="100" value="${esc(target)}"
        placeholder="Enter one specific tag" autocapitalize="off" autocomplete="off"></label>
      <p>Only checked entries will change. An existing destination tag will be kept once.</p>
      <div class="le-row">${btn('tmAll',count===rows.length?'Clear selection':'Select all','le-ghost')}
        <strong id="tc-count">${count} of ${rows.length} selected</strong></div>
      <div class="le-row">${cancel}${btn('tmPreview','Preview changes','le-go')}</div>
      ${rows.map(e=>`<label class="tc-entry"><input type="checkbox" data-entry="${esc(e.id)}" ${selected.has(e.id)?'checked':''}>
        <span><small>${esc(e.date || '')}</small><br><strong>${esc(e.title || 'Journal entry')}</strong>
        <br>${esc((e.notes||'').slice(0,120))}<br><small>${esc(e.entryTags)}</small></span></label>`).join('')}`
  }
  // Review choices stay in memory. Only the shared reviewed transaction can
  // publish a batch, and only entries with an explicit choice are included.
  const choices = new Map()
  let page = 0, size = 10, batchRows = [], clearing = false
  function review(stories,compact) {
    const missing = stories.filter(x=>x.journal && !x.entryTags.length)
    const ids = new Set(missing.map(x=>x.id))
    for (const id of choices.keys()) if (!ids.has(id)) choices.delete(id)
    if (preview?.batch) return show()
    const pages = Math.max(1,Math.ceil(missing.length/size))
    page = Math.min(page,pages-1)
    const start = page*size
    batchRows = missing.slice(start,start+size)
    cover('Untagged Review',missing.length+' remaining · All years')
    const undo = last?.batch ? `<div class="le-block">Tagged ${last.rows.length} entries
      ${btn('tmUndo','Preview undo','le-ghost')}</div>` : ''
    if (!missing.length) return '<div class="le-length tm">'+undo+'<p>All visible journal entries have tags.</p></div>'
    const directory = new Map()
    for (const x of stories) for (const name of x.entryTags)
      if (!directory.has(key(name))) directory.set(key(name),name)
    const names = [...directory.values()].sort((a,b)=>a.localeCompare(b))
    const controls = `<div class="le-row ur-controls">
      ${btn('urPrev','Previous','le-ghost','',page===0?'disabled':'')}
      <span>Batch ${page+1} of ${pages}</span>
      ${btn('urNext','Next','le-ghost','',page+1===pages?'disabled':'')}</div>
      <div class="le-row">${btn('urPreview','Preview choices ('+choices.size+')','le-go','',choices.size?'':'disabled')}
      ${btn('urClear',clearing?'Confirm clear all':'Clear choices','le-ghost','',choices.size?'':'disabled')}</div>`
    return `<div class="le-length tm ur">${undo}
      <div class="le-row">Entries per batch
        ${[5,10,20].map(n=>btn('urSize',String(n),size===n?'le-go':'le-ghost',n,'aria-pressed="'+(size===n)+'"')).join('')}</div>
      <p>Tap suggestions or enter tags separated by commas. Leave entries blank to skip. Preview includes your choices across batches on this device until reload.</p>
      ${controls}
      <datalist id="ur-names">${names.map(n=>'<option value="'+esc(n)+'"></option>').join('')}</datalist>
      ${batchRows.map((x,i)=>{
        const value = choices.get(x.id)||''
        const active = Journal.entryTags(value).map(key)
        const ideas = JournalTagSuggestions.find(stories,names,x.id,[x.raw.title,x.note].join(' ')).slice(0,4)
        return `<article class="le-block" data-ur-row="${i}">
          <small>${start+i+1} of ${missing.length}</small>${compact(x)}
          ${x.note ? '<p class="ur-note">'+esc(x.note.slice(0,220))+(x.note.length>220?'…':'')+'</p>' : ''}
          ${ideas.length ? '<div class="le-mini">Suggested Tags</div><div class="tm-options">'+ideas.map(n=>
            btn('urPick','#'+esc(n),'le-ghost',n,'data-row="'+i+'" aria-pressed="'+active.includes(key(n))+'"')).join('')+'</div>'
            : '<p class="le-mini">No matching suggestions</p>'}
          <label>Tags for this entry<input data-ur-input="${i}" list="ur-names" autocomplete="off" autocapitalize="off"
            placeholder="Choose or type tags" value="${esc(value)}"></label>
          ${btn('edit','Open full editor','le-missing-tag',x.id)}
        </article>`
      }).join('')}
      ${batchRows.length>1 ? controls : ''}</div>`
  }
  function stage(el) {
    clearing = false
    const x = batchRows[Number(el.dataset.urInput)]
    const active = Journal.entryTags(el.value).map(key)
    if (active.length) choices.set(x.id,el.value)
    else choices.delete(x.id)
    for (const b of el.closest('article').querySelectorAll('[data-do="urPick"]'))
      b.setAttribute('aria-pressed',String(active.includes(key(b.dataset.value))))
    for (const b of main.querySelectorAll('[data-do="urPreview"],[data-do="urClear"]')) {
      b.disabled = !choices.size
      if (b.dataset.do==='urClear') b.textContent = 'Clear choices'
      if (b.dataset.do==='urPreview') b.textContent = 'Preview choices ('+choices.size+')'
    }
  }
  function reviewAction(action,value,button) {
    if (busy) return
    if (action==='urPick') {
      const el = main.querySelector('[data-ur-input="'+Number(button.dataset.row)+'"]')
      const current = Journal.entryTags(el.value)
      const rest = current.filter(n=>key(n)!==key(value))
      if (rest.length===current.length) rest.push(value)
      el.value = rest.join(', ')
      return stage(el)
    }
    if (action==='urClear' && !clearing) {
      clearing = true
      for (const b of main.querySelectorAll('[data-do="urClear"]')) b.textContent = 'Confirm clear all'
      return
    }
    clearing = false
    if (action==='urPreview') return plan(false,true)
    if (action==='urClear') choices.clear()
    if (action==='urNext') page++
    if (action==='urPrev') page = Math.max(0,page-1)
    if (action==='urSize') {
      page = Math.floor(page*size/Number(value))
      size = Number(value)
    }
    render()
  }
  let links
  const children = (list,name) => [...list.values()].filter(t=>t.parents?.some(n=>key(n)===key(name))).map(t=>t.name)
  function linkForm(list,cancel) {
    const names = [...list.values()].map(t=>t.name).filter(n=>key(n)!==key(source))
    names.sort((a,b)=>Number(links.original.has(key(b)))-Number(links.original.has(key(a))) || a.localeCompare(b))
    return `<h2>${links.children?'Children':'Parents'} of #${esc(source)}</h2>
      <p>Choose any number of tags. Parent searches include all descendants. Entries keep their original tags.</p>
      <div class="le-row">${cancel}${btn('tmLinksPreview','Preview links','le-go')}</div>
      <input id="tm-filter" type="search" placeholder="Search tags" aria-label="Search related tags">
      <div class="tm-options">${names.map(n=>`<label class="tc-entry" data-related="${esc(n)}"><input type="checkbox" ${links.selected.has(key(n))?'checked':''}>#${esc(n)}</label>`).join('')}</div>`
  }
  function reset() {
    group = null
    filterArea = '*'
    usage = usageOptions[0]
    filterParent = ''
    links = null
    adding = false
    area = ''
    clearing = false
    cleanup = false
    finding = null
    selected.clear()
    findings = []
    source = target = search = ''
    converting = allowEmpty = false
    person = replacement = ''
    preview = null
  }
  function directory(events,data) {
    const names = new Set()
    for (const e of events) {
      if (e.archived || Journal.hidden(e,data)) continue
      for (const name of PeopleMerge.split(PeopleMerge.normalize(data,e.people))) names.add(name)
    }
    return [...names].sort((a,b)=>a.localeCompare(b))
  }
  function conversionForm(data,events,count,cancel) {
    const single = events.filter(e=>tags(e).length===1 && key(tags(e)[0])===key(source)).length
    const names = directory(data.events,data)
    return `<h2>Convert #${esc(source)} to People</h2>
      <p>Remove this tag from ${count} visible journal entries and link one person. Existing people stay linked.</p>
      <label>Person’s name<input id="tm-person" value="${esc(person)}" autocomplete="off" autocapitalize="off"></label>
      <details><summary>Choose an existing person (${names.length})</summary>
        <input type="search" id="tm-find" placeholder="Find a person" aria-label="Find a person">
        <div class="tm-options">${names.map(n=>btn('tmPerson',esc(n),'le-ghost',n)).join('')}</div>
      </details>
      ${single ? `<h3>Only tag on ${single} entries</h3>
        <label>Replacement topic for these entries<input id="tm-topic" maxlength="100" value="${esc(replacement)}" placeholder="Enter one topic"></label>
        ${btn('tmEmpty',allowEmpty?'✓ Leave these entries untagged':'Or leave these entries untagged','le-ghost','', 'aria-pressed="'+allowEmpty+'"')}
        <p class="le-mini">Untagged entries will need a tag the next time you edit them.</p>` : ''}
      <div class="le-row">${cancel}${btn('tmConvertPreview','Preview conversion','le-go')}</div>`
  }
  function peopleText(value) {
    return esc(PeopleMerge.split(value).join(', ') || 'None')
  }
  function show() {
    const {data} = replica.view
    const events = visible(data), list = index(events)
    cover(preview?.batch ? 'Untagged Review' : 'Tag Manager', list.size + ' tags · ' + events.length + ' visible journals · All years')
    const cancel = btn('tmCancel', preview?.batch && !preview.undo ? 'Edit choices' : 'Cancel', 'le-ghost')
    const wrap = html => '<div class="le-length tm">' + html + '</div>'
    if (preview) {
      const {rows, label, undo, revision} = preview
      const stale = replica.cache.revision !== revision || replica.cache.pending.length
      return wrap(`<h2>${esc(label)}</h2>
        ${preview.deletion ? `<div class="le-block"><strong>${preview.deletion.names.map(n=>'#'+esc(n)).join(', ')}</strong>
          <p>No journal entries will be deleted. Hidden and archived entries stay unchanged.</p>
          ${preview.deletion.untagged ? '<p>'+preview.deletion.untagged+(preview.deletion.untagged===1?' entry':' entries')+(undo?' will regain tags.':' will become untagged. Add a tag the next time you edit them.')+'</p>' : ''}
          ${preview.deletion.links.length ? '<p>Parent links to '+(undo?'restore':'remove')+' · '+preview.deletion.links.map(esc).join(', ')+'</p>' : ''}</div>` : ''}
        ${preview.mergeInfo ? `<div class="le-block"><strong>${undo?'Merged tag being undone':'Merged tag'}</strong>
          <p>Life Area · ${esc(preview.mergeInfo.area)}</p><p>Parents · ${esc(preview.mergeInfo.parents)}</p>
          <p>Children · ${esc(preview.mergeInfo.children)}</p>
          ${preview.mergeInfo.internal?'<p>Links between merged tags collapse into the same tag.</p>':''}
          <p>Each journal entry stays separate. Hidden and archived entries stay unchanged.</p></div>` : ''}
        <p>${preview.catalog && !rows.length ? 'Only the tag directory changes. Manual Life Areas stay in place.' : rows.length+(rows.length===1?' journal entry':' journal entries')+' will change.'} ${preview.conversion ? 'Check the name and tags on each entry.' : preview.catalog ? '' : 'Only tags will be updated.'}</p>
        <p class="le-mini">${undo ? 'Restores the original spelling and order.' : 'Undo is available on this device until the next tag operation or app reload.'}</p>
        ${stale ? '<p role="alert">Journal changed. Sync and preview again.</p>' : ''}
        <div class="le-row">${cancel}${(preview.conversion || finding) && !undo ? btn('tmRevise','Edit choices','le-ghost') : ''}${btn('tmApply', busy ? 'Saving…' : undo ? 'Confirm undo' : preview.deletion ? 'Confirm deletion' : 'Apply changes',
          'le-go', '', stale || busy ? 'disabled' : '')}</div>
        ${(preview.assignmentChanges || []).map(c=>'<p>#'+esc(c.name)+' · '+esc(c.from || 'Unassigned')+' → '+esc(c.to || 'Unassigned')+'</p>').join('')}
        ${rows.map(r => `<article class="le-block"><small>${esc(r.date)}</small>
          <h3>${esc(r.title)}</h3><div>Before · ${esc(r.before || "Untagged")}</div>
          <strong>After · ${esc(r.after || "Untagged")}</strong>
          ${preview.conversion ? `<div>People before · ${peopleText(r.peopleBefore)}</div>
          <strong>People after · ${peopleText(r.peopleAfter)}</strong>` : ''}</article>`).join('')}`)
    }
    if (links) return wrap(linkForm(list,cancel))
    if (cleanup) return wrap(finding ? cleanupReview(events,cancel) : cleanupList(events))
    const areaPicker = () => `<label>Life Area<select id="tm-area" style="display:block;width:100%;font-size:16px;padding:10px">
      <option value="">Unassigned</option>${window.orderLifeAreas(areas).map(a=>'<option '+(area===a?'selected':'')+'>'+esc(a)+'</option>').join('')}</select></label>
      <p class="le-mini">Applies to current and future journals with this tag. Manually selected areas stay in place.</p>`
    if (adding) return wrap(`<h2>Add tag</h2><label>Tag name<input id="tm-name" maxlength="100" value="${esc(target)}"></label>
      ${areaPicker()}<div class="le-row">${cancel}${btn('tmSave','Preview new tag','le-go')}</div>`)
    if (source) {
      const entry = list.get(key(source))
      if (!entry) return wrap('<p>Tag no longer available.</p>' + cancel)
      if (converting) return wrap(conversionForm(data,events,entry.count,cancel))
      return wrap(`<h2>#${esc(source)}</h2><p>Used in ${entry.count} journal entries.</p>
        ${btn('tmDelete','Delete Tag','le-ghost')}
        <section class="le-block"><h3>Tag hierarchy</h3>
          <p>Parents · ${(entry.parents||[]).map(n=>'#'+esc(n)).join(', ') || 'None'}</p>
          <p>Children · ${children(list,source).map(n=>'#'+esc(n)).join(', ') || 'None'}</p>
          <div class="le-row">${btn('tmParents','Edit parents','le-ghost')}${btn('tmChildren','Edit children','le-ghost')}</div></section>
        <div class="le-block">${resolveTagAreas(replica.view.data.tagCatalog).inherited.has(key(source))
          ? '<p>Life Area · '+esc(entry.area)+' · Inherited from parent tags. Edit the parent area or change the links.</p>'
          : areaPicker()+btn('tmSave','Preview area change','le-go')}</div>
        ${entry.count ? btn('tmConvert','Convert to People','le-ghost') : ''}
        <label>Rename or merge into<input id="tm-name" maxlength="100" value="${esc(target)}"
          placeholder="Enter a tag" autocapitalize="off" autocomplete="off"></label>
        <p class="le-mini">Choosing an existing tag merges the two. Duplicate tags appear only once.</p>
        <div class="le-row">${cancel}${btn('tmPreview','Preview changes','le-go')}</div>
        <h3>Merge into an existing tag</h3>
        <div class="tm-options">${[...list.values()].filter(t=>key(t.name)!==key(source))
          .sort((a,b)=>a.name.localeCompare(b.name)).map(t=>btn('tmPick',esc(t.name),'le-ghost',t.name)).join('')}</div>`)
    }
    const sorted = [...list.values()].sort((a,b)=>
      (!alpha && b.count-a.count) || a.name.localeCompare(b.name))
    const options = value => window.orderLifeAreas([...new Set([...areas,...sorted.map(t=>t.area).filter(Boolean)])])
      .map(a=>'<option '+(a===value?'selected':'')+'>'+esc(a)+'</option>').join('')
    const names = sorted.map(t=>t.name).sort((a,b)=>a.localeCompare(b))
    const used = new Set(sorted.flatMap(t=>t.parents || []).map(key))
    const filterOptions = parentFilterOptions(list)
    const shown = sorted.filter(t=>matches(t.name,t.area,t.parents,t.count))
    const controls = group ? `<div class="le-block">
      <div class="le-row"><strong id="tm-count">${group.ids.size} selected</strong>
      ${btn('tmShown','Select all shown','le-ghost')}${btn('tmClear','Clear selection','le-ghost')}</div>
      <div class="le-row">${Object.entries(modes).map(([action,title])=>
        btn(action,title,group.mode===action?'le-go':'le-ghost','','aria-pressed="'+(group.mode===action)+'"')).join('')}</div>
      ${editingLink() ? `<label>Current parent<select id="tm-parent-source">
        <option value="*" disabled ${group.from==='*'?'selected':''}>Choose current parent</option>
        ${parentOptions(names.filter(n=>used.has(key(n))),group.from)}</select></label>
        <p class="le-mini">Only tags directly linked to this parent will change. Other parents stay linked.</p>` : ''}
      ${group.mode==='tmDeleteMode' ? `<p>Remove selected tags from the directory and visible journal entries. All journal entries and other tags stay in place.</p>`
        : group.mode==='tmMergeMode' ? `<label>Merge into<input id="tm-merge-name" list="tm-merge-options"
        maxlength="100" autocapitalize="off" autocomplete="off" placeholder="Choose or type a tag" value="${esc(group.destination)}"></label>
        <datalist id="tm-merge-options">${names.map(n=>'<option value="'+esc(n)+'"></option>').join('')}</datalist>
        <label>Life Area for merged tag<select id="tm-merge-area">
          <option value="">Keep destination or shared area</option>${options(group.mergeArea)}</select></label>
        <p class="le-mini">Select at least two tags. The destination can be selected, another existing tag or a new name. Only visible journal entries are retagged.</p>`
        : group.mode==='tmRemoveParent' ? '' : group.mode!=='tmAreaMode' ? `<label>${editingLink()?'New parent':'Parent tag'}<select id="tm-parent-destination">
        <option value="*" disabled ${group.to==='*'?'selected':''}>Choose parent tag</option>
        ${parentOptions(names,group.to)}</select></label>
        ${editingLink()?'':'<p class="le-mini">Keeps existing parents and skips tags already linked to this parent.</p>'}`
        : `<label>Assign selected tags to<select id="tm-destination">
        <option value="*" disabled ${group.to==='*'?'selected':''}>Choose Life Area</option>
        <option value="" ${group.to===''?'selected':''}>Unassigned</option>${options(group.to)}</select></label>`}
      <div class="le-row">${btn('tmEnd','Cancel','le-ghost')}${btn('tmAssign',group.mode==='tmDeleteMode'?'Preview deletion':'Preview changes','le-go','',canPreview()?'':'disabled')}</div></div>`
      : btn('tmStart','Select multiple tags','le-go')
    return wrap(`${!group && last ? '<div class="le-block">'+esc(last.label)+' '+btn('tmUndo','Preview undo','le-ghost')+'</div>' : ''}
      ${group ? '' : `<div class="le-row">${typeof createTagExplorer==='function' ? btn('tagExplorer','Tag Explorer','le-go') : ''}
      ${btn('tmAdd','+ Add tag','le-go')}${btn('tmCleanup','Tag Cleanup','le-ghost')}
      ${btn('untagged','Untagged Review ('+events.filter(e=>!tags(e).length).length+')','le-ghost')}</div>`}
      <label>Filter by Life Area<select id="tm-area-filter">
        <option value="*">All Life Areas</option><option value="" ${filterArea===''?'selected':''}>Unassigned</option>${options(filterArea)}</select></label>
      <label>Filter by parent tag<select id="tm-parent-filter">
        ${filterOptions}</select></label>
      <label>Filter by usage<select id="tm-usage">
        ${usageOptions.map(([value,title])=>'<option value="'+value+'" '+(usage[0]===value?'selected':'')+'>'+title+'</option>').join('')}</select></label>
      <p class="le-mini">Counts direct tags on visible journal entries across all years. An unused tag can still have children.</p>
      <input type="search" id="tm-search" aria-label="Search tags" placeholder="Search tags" value="${esc(search)}">
      <div class="le-row"><span id="tm-shown">${shown.length} shown</span>${btn('tmSort',alpha?'Sort by usage':'Sort A–Z','le-ghost')}</div>
      ${controls}
      <p id="tm-empty" ${shown.length?'hidden':''}>No matching tags</p>
      <div class="tm-list">
      <div class="tm-heading"><span>Tag</span><span>Life Area</span><span>Uses</span></div>
      ${sorted.map(t=>{
        const attrs = 'data-count="'+t.count+'" data-parents="'+esc(JSON.stringify(t.parents || []))+'" data-area="'+esc(t.area || '')+'" '+(matches(t.name,t.area,t.parents,t.count)?'':'hidden')
        const parents = t.parents?.length ? `<small>
          <svg aria-hidden="true" width="17" height="16" viewBox="0 0 20 18" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M2 5V4Q2 2 4 2H8L10 4H16Q18 4 18 6V14Q18 16 16 16H4Q2 16 2 14Z M2 7H18"/>
          </svg><span><span class="tm-sr">Parent tags: </span>${t.parents.map(esc).join(', ')}</span></small>` : ''
        const caption = `<span class="tm-caption"><b><span>#</span>${esc(t.name)}</b>${parents}</span>
          <span class="tm-area">${esc(t.area || 'Unassigned')}</span>`
        if (!group) return btn('tmSelect',caption+'<strong>'+t.count+' ›</strong>','tm-item',t.name,attrs)
        return `<label class="tm-item" data-value="${esc(t.name)}" ${attrs}><input type="checkbox" data-tag-choice ${group.ids.has(key(t.name))?'checked':''}>${caption}<strong>${t.count}</strong></label>`
      }).join('')}</div>`)
  }
  const modes = {tmAreaMode:'Assign Life Area',tmParentMode:'Add parent tag',
    tmRemoveParent:'Remove parent',tmReplaceParent:'Replace parent',tmMergeMode:'Merge tags',tmDeleteMode:'Delete tags'}
  const editingLink = () => group.mode==='tmRemoveParent' || group.mode==='tmReplaceParent'
  const canPreview = () => group.mode==='tmDeleteMode' ? group.ids.size>0 : group.mode==='tmMergeMode' ? group.ids.size>=2 && !!group.destination.trim() :
    group.ids.size && (!editingLink() || group.from!=='*') &&
    (group.mode==='tmRemoveParent' || group.to!=='*') &&
    (group.mode!=='tmReplaceParent' || group.from!==group.to)
  function updateSelection() {
    main.querySelector('#tm-count').textContent = group.ids.size+' selected'
    main.querySelector('[data-do="tmAssign"]').disabled = !canPreview()
  }
  function input(el) {
    if (el.id==='tm-filter') {
      for (const row of main.querySelectorAll('[data-related]'))
        row.hidden = !key(row.dataset.related).includes(key(el.value.trim()))
      return
    }
    if (links && el.type==='checkbox') {
      const id = key(el.parentElement.dataset.related)
      if (el.checked) links.selected.add(id)
      else links.selected.delete(id)
      return
    }
    if (el.hasAttribute('data-entry') && finding) {
      if (el.checked) selected.add(el.dataset.entry)
      else selected.delete(el.dataset.entry)
      const entries = main.querySelectorAll('[data-entry]')
      const count = [...entries].filter(e=>e.checked).length
      main.querySelector('#tc-count').textContent = count+' of '+entries.length+' selected'
      main.querySelector('[data-do="tmAll"]').textContent = count===entries.length ? 'Clear selection' : 'Select all'
    }
    if (el.id === 'tm-person') person = el.value
    if (el.id === 'tm-topic') {
      replacement = el.value
      allowEmpty = false
      const button = main.querySelector('[data-do="tmEmpty"]')
      button.setAttribute('aria-pressed','false')
      button.textContent = 'Or leave these entries untagged'
    }
    if (el.id === 'tm-find') {
      for (const row of main.querySelectorAll('[data-do="tmPerson"]'))
        row.hidden = !key(row.dataset.value).includes(key(el.value.trim()))
    }
    if (el.id === 'tm-area') area = el.value
    if (el.id === 'tm-name') target = el.value
    if (group && el.hasAttribute('data-tag-choice')) {
      const id = key(el.parentElement.dataset.value)
      if (el.checked) group.ids.add(id)
      else group.ids.delete(id)
      return updateSelection()
    }
    if (el.id==='tm-merge-name') {
      group.destination = el.value
      return updateSelection()
    }
    if (el.id==='tm-merge-area') group.mergeArea = el.value
    if (el.id==='tm-parent-source') {
      group.from = el.value
      return updateSelection()
    }
    if (el.id==='tm-destination' || el.id==='tm-parent-destination') {
      group.to = el.value
      return updateSelection()
    }
    if (el.id==='tm-area-filter') {
      filterArea = el.value
      main.querySelector('#tm-parent-filter').innerHTML = parentFilterOptions(index(visible(replica.view.data)))
    } else if (el.id==='tm-parent-filter') filterParent = el.value
    else if (el.id==='tm-usage') usage = usageOptions.find(([value])=>value===el.value) || usageOptions[0]
    else if (el.id==='tm-search') search = el.value
    else return
    let count = 0
    for (const row of main.querySelectorAll('.tm-item')) {
      row.hidden = !matches(row.dataset.value,row.dataset.area,JSON.parse(row.dataset.parents),Number(row.dataset.count))
      if (!row.hidden) count++
    }
    main.querySelector('#tm-shown').textContent = count+' shown'
    main.querySelector('#tm-empty').hidden = count > 0
  }
  function plan(undo,batch = false,operation = '') {
    const {revision, pending, data} = replica.cache
    if (pending.length) return notify('Sync pending edits before previewing.')
    const events = visible(data), list = index(events)
    const rows = []
    if (undo) batch = last.batch
    const conversion = undo ? last.conversion : !batch && converting
    let label, catalog, assignmentChanges, mergeInfo, deletion
    const before = data.tagCatalog || []
    const without = name => before.filter(t=>key(t.name)!==key(name))
    const add = (e,after,peopleAfter) => rows.push({id:e.id, before:e.entryTags, after,
      ...(conversion ? {peopleBefore:e.people, peopleAfter} : {}),
      date:e.date || '', title:e.title || (e.notes || '').slice(0,60) || 'Journal entry'})
    if (undo) {
      if (last.catalog) {
        if (!Journal.equal(before,last.catalog)) return notify('Tag settings changed. Cannot undo safely.')
        catalog = last.before
      }
      const byId = new Map(events.map(e=>[e.id,e]))
      for (const r of last.rows) {
        const e = byId.get(r.id)
        if (!e || e.entryTags !== r.after || (conversion && !Journal.equal(e.people,r.peopleAfter))) return notify('Affected entries changed. Undo would overwrite edits.')
        add(e,r.before,r.peopleBefore)
      }
      deletion = last.deletion
      mergeInfo = last.mergeInfo
      label = 'Undo · ' + last.label
      assignmentChanges = last.assignmentChanges?.map(c=>({name:c.name,from:c.to,to:c.from}))
    } else if (operation==='tmDelete') {
      const ids = group ? group.ids : new Set([key(source)])
      if (!ids.size || (group ? group.revision : sourceRevision)!==revision || [...ids].some(id=>!list.has(id)))
        return notify('Tags changed. Cancel and select again.')
      const keep = name => !ids.has(key(name))
      const links = []
      const remaining = []
      for (const t of before) {
        const parents = t.parents || []
        for (const parent of parents) if (!keep(t.name) || !keep(parent)) links.push('#'+t.name+' → #'+parent)
        if (!keep(t.name)) continue
        const next = parents.filter(keep)
        if (parents.length===next.length) remaining.push(t)
        else {
          const updated = {...t,parents:next}
          if (!next.length) delete updated.parents
          remaining.push(updated)
        }
      }
      if (!Journal.equal(remaining,before)) catalog = remaining
      for (const e of events) {
        const original = tags(e)
        const next = original.filter(keep)
        if (next.length!==original.length) add(e,next.join(', '))
      }
      deletion = {names:[...ids].map(id=>list.get(id).name),links,untagged:rows.filter(r=>!r.after).length}
      label = 'Delete '+ids.size+' tag'+(ids.size===1?'':'s')
    } else if (operation==='tmMerge') {
      if (group.revision!==revision || [...group.ids].some(id=>!list.has(id)))
        return notify('Tags changed. Cancel and select again.')
      const name = group.destination.trim().replace(/^[#＃]+/,'').trim()
      if (!canPreview() || !name || /[,，#＃]/.test(name)) return notify('Select two or more tags and enter one destination.')
      const destId = key(name)
      const dest = list.get(destId)?.name || name
      const ids = new Set([destId,...group.ids])
      const members = [...ids].map(id=>list.get(id)).filter(Boolean)
      const areasUsed = [...new Set(members.map(t=>t.area).filter(Boolean))]
      const mapped = group.mergeArea || list.get(destId)?.area || (areasUsed.length===1 ? areasUsed[0] : '')
      if (!mapped && areasUsed.length>1) return notify('These tags have different Life Areas. Choose one for the merged tag.')
      const unique = names => [...new Map(names.map(n=>[key(n),n])).values()]
      const parents = unique(members.flatMap(t=>t.parents || []).filter(n=>!ids.has(key(n))))
      const redirect = n => ids.has(key(n)) ? dest : n
      const children = []
      catalog = before.filter(t=>!ids.has(key(t.name))).map(t=>{
        if (!t.parents?.some(n=>ids.has(key(n)))) return t
        children.push(t.name)
        return {...t,parents:unique(t.parents.map(redirect))}
      })
      const merged = {...before.find(t=>key(t.name)===destId),name:dest,area:mapped}
      if (parents.length) merged.parents = parents
      else delete merged.parents
      catalog.push(merged)
      for (const e of events) {
        const old = tags(e)
        if (!old.some(n=>ids.has(key(n)) && n!==dest)) continue
        add(e,unique(old.map(redirect)).join(', '))
      }
      const describe = names => names.map(n=>'#'+n).join(', ') || 'None'
      label = 'Merge '+describe(members.filter(t=>key(t.name)!==destId).map(t=>t.name))+' → #'+dest
      mergeInfo = {parents:describe(parents),children:describe(children),area:mapped || 'Unassigned',
        internal:members.some(t=>t.parents?.some(n=>ids.has(key(n))))}
    } else if (operation==='tmAssign') {
      if (group.revision!==revision) return notify('Tags changed. Cancel and select again.')
      if (!canPreview()) return notify('Select tags and complete the assignment.')
      const old = editingLink() && list.get(group.from.slice(2))
      const needsParent = group.mode==='tmParentMode' || group.mode==='tmReplaceParent'
      const parent = needsParent && list.get(group.to.slice(2))
      if ((editingLink() && !old) || (needsParent && !parent)) return notify('Parent unavailable. Select again.')
      const directory = new Map(before.map(t=>[key(t.name),t]))
      assignmentChanges = []
      const inherited = resolveTagAreas(before).inherited
      for (const id of group.ids) {
        const tag = list.get(id)
        if (!tag) return notify('Tags changed. Cancel and select again.')
        if (old || parent) {
          const parents = tag.parents || []
          const position = old ? parents.findIndex(n=>key(n)===key(old.name)) : -1
          if (old && position<0) continue
          if (parent && id===key(parent.name)) return notify('Deselect #'+parent.name+' first. A tag cannot be its own parent.')
          const linked = parent && parents.some(n=>key(n)===key(parent.name))
          if (!old && linked) continue
          const next = parents.slice()
          if (old) next.splice(position,1)
          if (parent && !linked) next.splice(old ? position : next.length,0,parent.name)
          const describe = values => values.map(n=>'#'+n).join(', ') || 'No parent'
          assignmentChanges.push({name:tag.name,from:describe(parents),to:describe(next)})
          const updated = {...(directory.get(id) || {name:tag.name,area:''}),parents:next}
          if (!next.length) delete updated.parents
          directory.set(id,updated)
          continue
        }
        if (inherited.has(id) || (tag.area || '')===group.to) continue
        assignmentChanges.push({name:tag.name,from:tag.area || '',to:group.to})
        directory.set(id,{...(directory.get(id) || {name:tag.name}),area:group.to})
      }
      if (!assignmentChanges.length) return notify(old?'None of the selected tags has this parent.':'Selected tags already have this assignment or inherit their area.')
      if (parent && !directory.has(key(parent.name))) directory.set(key(parent.name),{name:parent.name,area:''})
      catalog = [...directory.values()]
      const summary = old ? (parent ? 'Replace #'+old.name+' with #'+parent.name : 'Remove parent #'+old.name)
        : parent ? 'Add parent #'+parent.name : group.to || 'Unassigned'
      const skipped = group.ids.size-assignmentChanges.length
      label = summary+' · '+assignmentChanges.length+' tag'+(assignmentChanges.length===1?'':'s')+(skipped?' · '+skipped+' skipped':'')
    } else if (operation==='tmLinksPreview') {
      if (links.revision!==revision || !list.has(key(source))) return notify('Tags changed. Reopen the tag.')
      const changes = []
      for (const [id,t] of list) {
        if (links.original.has(id)===links.selected.has(id)) continue
        const [child,parent] = links.children ? [t.name,source] : [source,t.name]
        const add = links.selected.has(id)
        changes.push((add?'Add ':'Remove ')+'#'+child+' → #'+parent)
        const item = list.get(key(child))
        item.parents = (item.parents||[]).filter(n=>key(n)!==key(parent))
        if (add) item.parents.push(parent)
        if (!item.parents.length) delete item.parents
      }
      if (!changes.length) return notify('Choose a different set of links.')
      const directory = new Map(before.map(t=>[key(t.name),t]))
      for (const [id,t] of list) {
        if (!t.parents && !directory.get(id)?.parents) continue
        const updated = {...(directory.get(id) || {name:t.name,area:''})}
        if (t.parents) updated.parents = t.parents
        else delete updated.parents
        directory.set(id,updated)
        for (const name of t.parents || [])
          if (!directory.has(key(name))) directory.set(key(name),{name,area:''})
      }
      catalog = [...directory.values()]
      label = changes.join(' · ')
    } else if (operation) {
      const name = adding ? target.trim().replace(/^[#＃]+/,'').trim() : source
      if (!name || /[,，#＃]/.test(name)) return notify('Enter one tag without commas or #.')
      const existing = list.get(key(name))
      if (adding && existing) return notify('That tag already exists.')
      if (!adding && !existing) return notify('Tag no longer available.')
      if (!adding && (existing.area || '')===area) return notify('Choose a different Life Area.')
      catalog = [...without(name),{...before.find(t=>key(t.name)===key(name)),name,area}]
      label = (adding?'Add #':'#') + name + ' · ' + (existing?.area ? existing.area+' → ' : '') + (area || 'Unassigned')
        + ' · ' + (existing?.count || 0) + ' current journals'
    } else if (batch) {
      label = 'Add tags to selected journals'
      const byId = new Map(events.map(e=>[e.id,e]))
      for (const [id,text] of choices) {
        const e = byId.get(id)
        if (!e || tags(e).length) return notify('Journal changed. Review the remaining entries.')
        const after = Journal.entryTags(text).join(', ')
        if (after) add(e,after)
      }
    } else if (conversion) {
      if (list.get(key(source))?.parents?.length || children(list,source).length) return notify('Unlink this tag before converting it.')
      if (without(source).length!==before.length) catalog = without(source)
      const typed = person.trim()
      if (!typed || /[,，\r\n]/.test(typed)) return notify('Enter one person’s name.')
      const dest = PeopleMerge.resolve(data,typed)
      const names = directory(data.events,data)
      if (!names.includes(dest) && names.some(n=>key(n)===key(dest)))
        return notify('Use the existing spelling from Choose an existing person.')
      const topic = replacement.trim().replace(/^[#＃]+/,'').trim()
      if (/[,，#＃]/.test(topic) || key(topic)===key(source)) return notify('Choose a different single topic.')
      label = 'Convert #' + source + ' → ' + dest + (names.includes(dest) ? ' (existing person)' : ' (new person)')
      for (const e of events) {
        const old = tags(e)
        const next = old.filter(t=>key(t)!==key(source))
        if (old.length===next.length) continue
        if (!next.length && !topic && !allowEmpty) return notify('Enter a replacement topic or choose to leave entries untagged.')
        const linked = PeopleMerge.split(PeopleMerge.normalize(data,e.people)).includes(dest)
        const people = linked ? e.people : Array.isArray(e.people) ? [...e.people,dest]
          : e.people?.trim() ? e.people + ', ' + dest : dest
        add(e,next.join(', ') || topic,people)
      }
    } else {
      const name = target.trim().replace(/^[#＃]+/,'').trim()
      if (!name || /[,，#＃]/.test(name)) return notify('Enter one tag without commas or #.')
      if (finding && !selected.size) return notify('Select at least one journal entry.')
      const merge = key(name)!==key(source) && list.has(key(name))
      const dest = merge && (!finding || name!==finding.other?.name && name!==finding.from.name) ? list.get(key(name)).name : name
      if (!finding && source!==dest && without(source).length!==before.length) {
        const mapped = list.get(key(dest))?.area || list.get(key(source))?.area || ''
        catalog = without(source).filter(t=>key(t.name)!==key(dest))
        const update = names => [...new Map(names.map(n=>key(n)===key(source)?dest:n).map(n=>[key(n),n])).values()]
        catalog = catalog.map(t=>t.parents ? {...t,parents:update(t.parents)} : t)
        const parents = update([...(list.get(key(source))?.parents||[]),...(list.get(key(dest))?.parents||[])])
          .filter(n=>key(n)!==key(dest))
        catalog.push({name:dest,area:mapped,...(parents.length?{parents}:{})})
      }
      label = (merge ? 'Merge' : 'Rename') + ' #' + source + ' → #' + dest + (catalog ? ' · '+(catalog.at(-1).area || 'Unassigned') : '')
      for (const e of events) {
        const old = tags(e)
        if (finding && (!selected.has(e.id) || !old.includes(source))) continue
        if (!old.some(t=>key(t)===key(source) && t!==dest)) continue
        const next = old.map(t=>key(t)===key(source) ? dest : t)
        add(e,Journal.entryTags(next.join(',')).join(', '))
      }
    }
    if (catalog && !undo && tagGraph(catalog).cyclic()) return notify('A tag cannot be its own ancestor. Remove the circular link.')
    if (catalog && !undo) {
      const resolved = resolveTagAreas(catalog).catalog
      resolved.forEach((tag,i)=>{
        if (tag.area === catalog[i].area) return
        assignmentChanges ??= []
        assignmentChanges.push({name:tag.name,from:catalog[i].area,to:tag.area})
      })
      catalog = resolved
    }
    if (!rows.length && !catalog) return notify('No changes to preview.')
    preview = {deletion,mergeInfo,assignmentChanges,catalog,before,rows, revision, label, undo, conversion, batch}
    render()
  }
  async function act(action,value) {
    if (busy) return
    if (action==='tmStart') group = {ids:new Set(),mode:'tmAreaMode',destination:'',mergeArea:'',from:'*',to:'*',revision:replica.cache.revision}
    if (Object.hasOwn(modes,action) && group.mode!==action) {
      if (!editingLink()) group.from = filterParent.startsWith('p:') ? filterParent : '*'
      group.mode = action
      group.to = '*'
    }
    if (action==='tmEnd') group = null
    if (action==='tmShown') {
      for (const row of main.querySelectorAll('.tm-item:not([hidden])')) group.ids.add(key(row.dataset.value))
    }
    if (action==='tmClear') group.ids.clear()
    if (action==='tmAssign') return plan(false,false,group.mode==='tmDeleteMode'?'tmDelete':group.mode==='tmMergeMode'?'tmMerge':action)
    if (action==='tmCancel' && (group || (source && preview?.deletion && !preview.undo))) { preview = null; return render() }
    if (action==='tmParents' || action==='tmChildren') {
      const list = index(visible(replica.view.data))
      const childMode = action==='tmChildren'
      const original = new Set((childMode ? children(list,source) : list.get(key(source))?.parents || []).map(key))
      links = {original,selected:new Set(original),children:childMode,revision:replica.cache.revision}
    }
    if (action==='tmLinksPreview') return plan(false,false,action)
    if (action==='tmCleanup') cleanup = true
    if (action==='tmList') reset()
    if (action==='tmCancel') {
      const backToCleanup = !!finding
      reset()
      cleanup = backToCleanup
    }
    if (action==='tmReview' || action==='tmSwap' || action==='tmAll') {
      if (action==='tmReview') {
        finding = findings[Number(value)]
        source = finding.from.name
        target = finding.to
      }
      if (action==='tmSwap') {
        source = source===finding.from.name ? finding.other.name : finding.from.name
        target = source===finding.from.name ? finding.other.name : finding.from.name
      }
      const ids = visible(replica.view.data).filter(e=>tags(e).includes(source)).map(e=>e.id)
      const clear = action==='tmAll' ? ids.every(id=>selected.has(id)) : finding.kind==='vague'
      selected = new Set(clear ? [] : ids)
    }
    if (action==='tmRevise') preview = null
    if (action==='tmAdd') adding = true
    if (action==='tmSave' || action==='tmDelete') return plan(false,false,action)
    if (action==='tmSelect') {
      source = value
      sourceRevision = replica.cache.revision
      area = index(visible(replica.view.data)).get(key(value))?.area || ''
    }
    if (action==='tmConvert') {
      converting = true
      person = source
    }
    if (action==='tmPerson') person = value
    if (action==='tmEmpty') {
      allowEmpty = !allowEmpty
      replacement = ''
    }
    if (action==='tmConvertPreview') return plan(false)
    if (action==='tmSort') alpha = !alpha
    if (action==='tmPick') target = value
    if (action==='tmPreview' || action==='tmPick') return plan(false)
    if (action==='tmUndo' && last) return plan(true)
    if (action==='tmApply' && preview) {
      const p = preview, {revision,data,pending} = replica.cache
      if (revision!==p.revision || pending.length) return notify('Sync and preview again.')
      const edits = new Map(p.rows.map(r=>[r.id,r]))
      const events = data.events.map(e=>{
        const row = edits.get(e.id)
        if (!row) return e
        const updated = {...e,entryTags:row.after}
        if (row.after === undefined) delete updated.entryTags
        if (p.conversion) {
          if (row.peopleAfter === undefined) delete updated.people
          else updated.people = row.peopleAfter
        }
        return updated
      })
      busy = true
      render()
      try {
        await replica.applyReviewed(revision,{...data,events,...(p.catalog ? {tagCatalog:p.catalog} : {})})
        if (p.batch && !p.undo) choices.clear()
        last = p.undo ? null : {deletion:p.deletion,mergeInfo:p.mergeInfo,assignmentChanges:p.assignmentChanges,catalog:p.catalog,before:p.before,batch:p.batch,label:p.label, conversion:p.conversion, rows:p.rows.map(({title,date,...fields})=>fields)}
        const keep = {filterArea,filterParent,search,usage}
        if (p.deletion?.names.some(n=>'p:'+key(n)===filterParent)) keep.filterParent = ''
        reset()
        if (p.assignmentChanges || p.deletion) ({filterArea,filterParent,search,usage} = keep)
        notify(p.undo ? 'Original fields restored.' : p.conversion ? 'Tags and people updated.' : 'Tags updated.')
      } catch {
        preview = null
        notify('Could not confirm changes. Sync and check tags before trying again.')
      } finally { busy = false }
    }
    render()
  }
  return {show, act, input, reset, review, reviewAction, stage, reviewing:()=>!!preview?.batch}
}

// Findings are hints for review, never edits. Preserve the original spellings
// so even variants grouped by the case-insensitive picker can be inspected.
function journalTagFindings(events) {
  const compact = s => s.normalize('NFKC').toLowerCase().replace(/[\s_-]+/gu,'')
  const broad = new Set('stuff things misc miscellaneous other others general thoughts people work life notes random personal uncategorized various 其他 其它 杂项 随想 杂事 随笔'.split(' '))
  const corrections = new Map(Object.entries({
    aquisition:'acquisition', aquisitionmanager:'AcquisitionManager',
    excercise:'exercise', exersize:'exercise', exercize:'exercise', travle:'travel',
    travell:'travel', famliy:'family', freind:'friend', freinds:'friends',
    healh:'health', helath:'health', healtth:'health', cookng:'cooking',
    buisness:'business', bussiness:'business', gratitute:'gratitude', sucess:'success',
    writting:'writing', readng:'reading'
  }))
  // Only suggest an absent word when a single common topic is a close match.
  // Avoid guessing corrections for short labels, mixed scripts or proper names.
  const vocabulary = ('acquisition anniversary business cooking creativity education '+
    'exercise family finance friendship gratitude health history homework journal '+
    'language learning marketing meditation meeting nutrition parenting personal '+
    'photography reading relationship shopping success technology training travel '+
    'vacation wellness writing').split(' ')
  const related = [
    ['sickness','healthissue'],['physicalcheckup','annualcheckup'],['home','house'],
    ['film','movie'],['fitness','exercise'],['workout','exercise'],['books','reading'],
    ['mom','mother'],['dad','father'],['travel','旅行'],['cooking','做饭'],
    ['reading','阅读'],['family','家庭'],['exercise','运动'],['humor','幽默']
  ]
  const variants = new Map()
  for (const e of events) for (const name of Journal.entryTags(e.entryTags))
    variants.set(name,(variants.get(name)||0)+1)
  const groups = {spelling:[], duplicates:[], vague:[]}
  const names = [...variants].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]))
    .map(([name,count])=>({name,count,id:compact(name)}))
  function oneEdit(a,b) {
    if (Math.abs(a.length-b.length)>1 || a===b) return false
    let i = 0
    while (a[i]===b[i]) i++
    if (a.length!==b.length) return a.length>b.length ? a.slice(i+1)===b.slice(i) : a.slice(i)===b.slice(i+1)
    return a.slice(i+1)===b.slice(i+1) ||
      (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2))
  }
  const seen = new Set()
  for (const [i,a] of names.entries()) {
    let fix = corrections.get(a.id)
    if (!fix && /^[A-Za-z]{6,}$/.test(a.name) && !vocabulary.includes(a.id)) {
      const candidates = vocabulary.filter(word=>a.id!==word+'s' && oneEdit(a.id,word))
      if (candidates.length===1) fix = candidates[0]
    }
    if (fix && !names.some(b=>b.id===compact(fix))) {
      const to = /^[A-Z]/.test(a.name) ? fix[0].toUpperCase()+fix.slice(1) : fix
      groups.spelling.push({from:a,to,reason:'Possible misspelling. Check the suggested spelling.'})
    }
    if (broad.has(a.id)) groups.vague.push({from:a,to:'',reason:'This broad label may cover different subjects. Pick entries that share a more specific topic.'})
    for (let j=0;j<i;j++) {
      const b = names[j]
      let reason
      if (!a.id || !b.id) continue
      if (a.id===b.id) reason = 'Only capitalization, spacing or formatting differs.'
      else if (related.some(pair=>pair.includes(a.id) && pair.includes(b.id)))
        reason = 'Related topics. Keep both if the distinction matters.'
      else if (Math.min(a.id.length,b.id.length)>=5 && /^[a-z]+$/.test(a.id+b.id) && oneEdit(a.id,b.id))
        reason = 'One letter differs or two adjacent letters are reversed.'
      else continue
      const pair = JSON.stringify([a.name.toLowerCase(),b.name.toLowerCase()].sort())
      if (seen.has(pair)) continue
      seen.add(pair)
      const reverse = compact(corrections.get(b.id)||'')===a.id
      const [from,other] = reverse ? [b,a] : [a,b]
      groups.duplicates.push({from,other,to:other.name,reason})
    }
  }
  return groups
}

;
'use strict'

// Only the visible journal projection and view helpers enter this component.
// Its filters live with the navigation state, never in the journal replica.
function createTagExplorer({btn, esc, compact, cover, areaBadge, relationshipsFor = ()=>[]}) {
  const groups = [
    {title:'Tags', empty:'Untagged', prefix:'#'},
    {title:'Life areas', empty:'No life area', prefix:''},
    {title:'People', empty:'No people linked', prefix:''},
    {title:'Relationships', empty:'No relationship assigned', prefix:''}
  ]
  const limit = 20
  const fold = text => text.normalize('NFC').toLowerCase()
  let current, rows, labels
  function index(stories,areas) {
    if (current===stories) return
    labels = groups.map(()=>new Map())
    rows = stories.filter(x=>x.journal).map(x=>{
      const values = [x.filterTags || x.entryTags,x.tags.map(i=>areas[i]),x.people,x.people.flatMap(relationshipsFor)].map((names,i)=>{
        if (!names.length) {
          labels[i].set('',groups[i].empty)
          return new Set([''])
        }
        return new Set(names.map(name=>{
          const id = i===0 || i===3 ? fold(name) : name
          if (!labels[i].has(id)) labels[i].set(id,groups[i].prefix+name)
          return id
        }))
      })
      return {x,values}
    })
    current = stories
  }
  function initial() {
    return {active:0, selected:groups.map(()=>new Map()), any:groups.map(()=>false), query:'', count:limit, oldest:false}
  }
  function matches(view,row,i) {
    const keys = [...view.selected[i].keys()]
    if (!keys.length) return true
    const has = id=>row.values[i].has(id)
    return view.any[i] ? keys.some(has) : keys.every(has)
  }
  const pressed = value=>'aria-pressed="'+value+'"'
  const ordered = (i, rows, name) => i === 1 ? window.orderLifeAreas(rows, name) : rows
  function panel(view,counts) {
    const i = view.active
    const options = ordered(i, [...labels[i]].sort(([a,x],[b,y])=>
      Number(view.selected[i].has(b))-Number(view.selected[i].has(a)) ||
      x.localeCompare(y)), ([id])=>id)
    const term = fold(view.query.trim())
    return `<section class="te-panel" aria-label="${groups[i].title} choices">
      <div class="te-line"><span>Match</span>
        ${btn('teMode','All','le-ghost','all',pressed(!view.any[i]))}
        ${btn('teMode','Any','le-ghost','any',pressed(view.any[i]))}
        ${btn('teClose','Done','le-ghost')}</div>
      ${i===3?'<p class="le-mini">Matches current profile labels across everyone in the entry. All can include roles held by different people.</p>':''}
      <input type="search" id="te-search" autocomplete="off" placeholder="Find ${groups[i].title.toLowerCase()}" aria-label="Find ${groups[i].title.toLowerCase()}" value="${esc(view.query)}">
      <div class="te-list">${options.map(([id,name])=>btn('tePick',
        (i===1 && id ? areaBadge(name) : '<span>'+esc(name)+'</span>')+'<small>'+(counts.get(id)||0)+'</small>','te-option',id,
        pressed(view.selected[i].has(id))+' data-name="'+esc(name)+'"'+(fold(name).includes(term)?'':' hidden'))).join('')}</div>
      <p class="le-mini" id="te-empty" ${options.some(([,name])=>fold(name).includes(term))?'hidden':''}>No matching choices</p>
      <p class="le-mini">Counts reflect the other groups. Tap a selected item to remove it.</p>
    </section>`
  }
  function show(view,stories,areas) {
    index(stories,areas)
    const counts = new Map(), results = []
    for (const row of rows) {
      if (!groups.every((_,i)=>i===view.active || matches(view,row,i))) continue
      if (view.active!==-1) {
        for (const id of row.values[view.active]) counts.set(id,(counts.get(id)||0)+1)
        if (!matches(view,row,view.active)) continue
      }
      results.push(row)
    }
    if (view.oldest) results.reverse()
    const total = results.length
    cover('Tag Explorer',total+' of '+rows.length+' journal entries · All years')
    const summary = groups.map((g,i)=>{
      const choices = [...view.selected[i]]
      if (!choices.length) return ''
      choices.sort(([,a],[,b])=>a.localeCompare(b))
      return `<div class="te-line"><small>${g.title}${choices.length>1 ? view.any[i]?' · Any':' · All':''}</small>
        ${ordered(i,choices,([id])=>id).map(([id,name])=>btn('teRemove',(i===1 && id ? areaBadge(name) : esc(name))+' ×','le-ghost',JSON.stringify([i,id]),
          'aria-label="Remove '+esc(name)+'"')).join('')}</div>`
    }).join('')
    return `<div class="le-length te">
      <p class="le-mini">Each entry must match every group you use.</p>
      <div class="te-line">${groups.map((g,i)=>btn('teGroup',g.title+(view.selected[i].size?' ('+view.selected[i].size+')':''),
        'le-ghost',i,'aria-expanded="'+(i===view.active)+'"')).join('')}</div>
      ${summary ? '<section class="te-summary">'+summary+btn('teReset','Clear all filters','le-ghost')+'</section>' : ''}
      ${view.active===-1?'':panel(view,counts)}
      <div class="te-line te-head"><strong role="status">${total} ${total===1?'entry':'entries'}</strong>
        ${btn('teOrder',view.oldest?'Oldest first':'Newest first','le-ghost')}</div>
      ${total ? results.slice(0,view.count).map(({x,values})=>
        `<article class="le-block">${compact(x)}
          ${x.note && x.note!==x.title ? '<p>'+esc(Array.from(x.note).slice(0,150).join(''))+(x.note.length>150?'…':'')+'</p>' : ''}
          ${values.slice(0,3).map((ids,i)=>`<div class="te-meta"><small>${groups[i].title}</small><span${i===1?' class="te-areas"':''}>${ordered(i,[...ids].sort((a,b)=>labels[i].get(a).localeCompare(labels[i].get(b)))).map(id=>{
            const name=i===1 && id ? areaBadge(id) : esc(labels[i].get(id))
            return view.selected[i].has(id)?'<strong>'+name+'</strong>':name
          }).join(i===1?'':' · ')}</span></div>`).join('')}</article>`).join('')
        : '<p>No journal entries match. Remove a filter or choose Any within a group.</p>'}
      ${total>view.count?btn('teMore','Show '+Math.min(limit,total-view.count)+' more','le-go'):''}
    </div>`
  }
  function act(view,action,value) {
    const i = view.active
    switch (action) {
      case 'teMore': view.count+=limit; return
      case 'teGroup': view.active=i===Number(value)?-1:Number(value); view.query=''; return
      case 'teClose': view.active=-1; view.query=''; return
      case 'teReset': Object.assign(view,initial(),{active:-1}); return
      case 'teMode': view.any[i]=value==='any'; break
      case 'teOrder': view.oldest=!view.oldest; break
      case 'teRemove': {
        const [group,id]=JSON.parse(value)
        view.selected[group].delete(id)
        break
      }
      case 'tePick': {
        const selected = view.selected[i]
        if (selected.has(value)) selected.delete(value)
        else if (labels[i].has(value)) {
          // In All mode, missing and present are mutually exclusive.
          if (!view.any[i]) value==='' ? selected.clear() : selected.delete('')
          selected.set(value,labels[i].get(value))
        }
        view.query=''
        break
      }
    }
    view.count=limit
  }
  function search(view,input) {
    view.query=input.value
    const panel=input.closest('.te-panel')
    const term=fold(view.query.trim())
    let found=false
    for (const choice of panel.querySelectorAll('.te-option')) {
      choice.hidden=!fold(choice.dataset.name).includes(term)
      if (!choice.hidden) found=true
    }
    panel.querySelector('#te-empty').hidden=found
  }
  return {initial,show,act,search}
}

;
'use strict'
// Device-only data never becomes part of the journal replica or its draft map.
window.LifeHealth=function({rhythmSources,reviewPeriod,duration,state,current,session,native,now,esc,btn,cover,change,undo,render,notify,stories,data,wellLabels}){
  const names={care:'Preventive Care & Health Maintenance',experience:'Healthy Aging & Life Experiences',longevity:'Health & Longevity Review',enjoy:'My Freedom to Enjoy Life',fitness:'Physical Fitness & Functional Independence',nutrition:'Nutrition & Healthy Living',habits:'Health Habits & Time Investment',vision:'My Vision of Healthy Aging',metrics:'My Health & Longevity Dashboard',history:'My Health Timeline & Medical History'}
  const verbs={care:'Plan or record care',experience:'Plan an experience',longevity:'Write a health review',fitness:'Set a capability goal',nutrition:'Write a nutrition reflection',habits:'Plan hours and map activities',vision:'Write a vision',metrics:'Record a measurement',history:'Add a health event'}
  const intro={
    care:'Choose your own dates for visits, screenings, vaccinations, medication reviews and follow-ups. Reminders appear here and on your private dashboard.',
    experience:'Decide when to pursue a dream and what you need to enjoy it.',
    longevity:'Reflect on your health, time and priorities. Choose any monthly, quarterly or yearly period.',
    enjoy:'Your private health dashboard.',
    fitness:'Track abilities you want to keep. Link a commitment, weekly priority or dream.',
    nutrition:'Keep personal principles, favorite meals and experiment results. Link a food and a Life Experiment.',
    habits:'Compare this week and last week with your own intentions. Only mappings you choose count toward health time.',
    vision:'Imagine your everyday life at an age you choose. Save dated revisions and connect them to Life Vision & Goals.',
    metrics:'Compare your own measurements over months and years. Units stay separate. No medical interpretation or automatic targets.',
    history:'Keep dated events, questions and links to memories. Attach a photo or PDF after saving an event.'
  }
  const prompts={ability:'What would I like to be physically capable of?',enjoy:'Which activities do I want to keep enjoying?',travel:'How long would I like to travel independently?',independence:'What physical and mental independence matters to me?',regret:'Which regrets would I like to avoid?',today:'What would I change today for my future self?'}
  const categories=['Examination','Laboratory result','Diagnosis','Treatment','Surgery','Injury or recovery','Medication','Supplement','Allergy or reaction','Vaccination','Family history','Physical or mental health change','Question for my doctor','Other']
  const measures=['Weight','Waist circumference','Body fat','Blood pressure · systolic','Blood pressure · diastolic','Resting heart rate','Blood glucose','HbA1c','Total cholesterol','HDL','LDL','Triglycerides','Steps','Walking distance','Exercise duration','Strength','Balance','Mobility','Sleep duration','Sleep quality','Stress','Emotional well-being','Other']
  const sample={
    care:[{date:'2026-03-10',type:'Dental',title:'Spring visit',visit:'2026-04-15',status:'Scheduled',remind:'2026-04-10',questions:'What should I bring from my previous dentist?'},{date:'2026-02-18',title:'Annual visit',status:'Completed',type:'Annual examination',follow:'Request a copy of the results.'}],
    experience:[{date:'2026-03-12',title:'Explore Rome together',priority:'Preparing',needs:'Walking on uneven streets and climbing stairs.',timing:'Next spring',prepare:'Try a day trip with breaks.',trade:'Set aside time away from the business.'}],
    longevity:[{date:'2026-03-31',period:'Quarterly',anchor:'2026-01-01',strength:'I have more energy on days I get outdoors.',habits:'Walking with a friend made it easier to keep going.',next:'Enjoy a full day of sightseeing.'}],
    enjoy:[],
    fitness:[{date:'2026-03-10',capability:'Walking and hiking',title:'Explore Rome on foot',baseline:'A comfortable hour in the park.',practice:'Walk to the market with a friend.',progress:'Enjoyed a longer walk on Saturday.',next:'Try a route with a hill.'}],
    nutrition:[{date:'2026-03-10',principles:'Meals I enjoy making and sharing.',more:'Seasonal vegetables',meals:'Lentil soup with herbs',result:'Preparing ingredients on Sunday made lunch easier.',keep:'Keep a batch of soup in the freezer.'}],
    habits:[],
    vision:[{age:'80',date:'2026-01-02',ability:'Walk through a city and carry my own luggage.',enjoy:'Garden with my family.',today:'Reserve a morning for a walk with a friend.'}],
    metrics:['2025-01-15','2025-06-15','2026-01-15','2026-02-15'].map((date,i)=>({date,measure:'Walking distance',unit:'km',amount:String([2,3.2,2.8,4][i])})).reverse(),
    history:[{date:'2026-03-04',category:'Examination',title:'Annual visit',note:'Discussed plans for a walking holiday.',question:'What should I bring to the next visit?'},{date:'2025-09-11',category:'Injury or recovery',title:'First walk back in the garden',note:'A quiet afternoon outdoors.'}]
  }
  const k=state.ref, db=session.records
  const b=(a,t,v='',on=false)=>btn(a,esc(t),on?'le-go':'le-ghost',v)
  const row=h=>'<div class="le-row">'+h+'</div>'
  const wrap=h=>'<div class="le-length pg pv-page le-form wb-page fi-page">'+h+'</div>'
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const box=(t,h)=>'<article class="lc-box"><h3>'+esc(t)+'</h3>'+h+'</article>'
  const pairs=(x,labels)=>Object.entries(labels).map(([key,t])=>x[key]?'<p><strong>'+esc(t)+'</strong><br>'+esc(x[key])+'</p>':'').join('')
  const privacy='Encrypted on this device only. No journal sync, exports, family books or journal backups. Removing the app or losing the device or key can permanently lose these records. Existing linked journal items keep their original privacy settings.'
  const api=(mode,extra={})=>native({op:'localHealth',mode,...extra})
  function home(){
    cover('Health, Longevity & Healthy Aging','Private health records')
    return wrap(Object.entries(names).map(([id,title])=>b('haSection',title,id)).join('')+box('On this device',note(privacy)+b('haSecurity','Health lock settings')))
  }
  function security(){
    cover('Health lock','Private health records')
    return wrap(box(state.locked?'Device authentication is on':'Device authentication is off',note('Use Face ID, Touch ID or your device passcode or password to open records and drafts. Encryption is always on.')+b('haToggle',state.locked?'Turn off health lock':'Turn on health lock')))
  }
  const remove=x=>!x.id?'':state.removing===x.id?
    row(b('haRemove','Permanently remove entry and attachments',x.id)+b('haCancel','Keep entry')):b('haAsk','Remove entry',x.id)
  function timeline(rows,demo){
    return rows.map(x=>{
      const memory=!demo&&stories.find(s=>s.id===x.memory)
      return box(x.date+' · '+x.title,note(x.category)+pairs(x,{note:'Observations',question:'Questions or next steps'})+
        (memory?b('read','Memory · '+memory.title,memory.id):x.memory?note('Linked memory unavailable'):'')+
        (demo?'':row((x.files||[]).map((id,i)=>b('haPreview','View attachment '+(i+1),id)).join('')+b('haAttach','Attach photo or PDF',x.id))+remove(x)))
    }).join('')
  }
  function visions(rows,demo){
    return rows.map(x=>box('Age '+x.age+' · '+x.date,pairs(x,prompts)+
      (!demo&&x.goal?(data.goals?.[x.goal]?b('seeGoal','Goal · '+data.goals[x.goal].title,x.goal):note('Linked goal unavailable')):'')+
      (demo?'':b('haRevise','Revise vision',x.id)+remove(x)))).join('')
  }
  function metrics(rows,demo){
    const groups=new Map()
    for(const x of rows){
      const key=JSON.stringify([x.measure,x.unit])
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(x)
    }
    let h=[...groups.values()].map(items=>{
      const first=items[0], max=Math.max(...items.map(x=>Number(x.amount)),1)
      const chart=items.map(x=>note(x.date+' · '+x.amount+' '+x.unit)+
        '<div class="fi-track"><i style="left:0;width:'+Number(x.amount)*100/max+'%"></i></div>'+(x.note?note(x.note):'')+remove(x)).join('')
      const average=len=>{
        const periods=new Map()
        for(const x of items){
          const label=x.date.slice(0,len)
          const p=periods.get(label)||{n:0,total:0}
          p.n++;p.total+=Number(x.amount);periods.set(label,p)
        }
        return [...periods].map(([label,p])=>note(label+' · '+Number((p.total/p.n).toFixed(3))+' '+first.unit+' ('+p.n+' readings)')).join('')
      }
      return box(first.measure+' · '+first.unit,chart+'<details><summary>Monthly and yearly averages</summary>'+average(7)+average(4)+'</details>')
    }).join('')
    if(!demo){
      const daily=Object.values(data.wellness||{}).filter(x=>x.kind==='daily').sort((a,b)=>b.date.localeCompare(a.date))[0]
      h+=box('Energy & Well-being',note('Existing synced check-ins are shown here without copying them.')+(daily?note(daily.date)+wellLabels.map((t,i)=>daily.answers[i]?note(t+' · '+daily.answers[i]):'').join(''):'')+b('wbEnergy','Open Energy & Well-being'))
      const care=Object.values(db).filter(x=>x.kind==='history'&&x.category==='Examination'&&x.id).sort((a,b)=>b.date.localeCompare(a.date))
      h+=box('Preventive care',note('Latest examination · '+(care.find(x=>x.date<=now)?.date||'None recorded'))+note('Next planned visit · '+(care.filter(x=>x.date>now).pop()?.date||'None recorded'))+b('haSection','Open medical history','history'))
    }
    return h
  }
  const capabilities=['Walking and hiking','Strength and muscle maintenance','Balance and coordination','Flexibility and mobility','Cardiovascular endurance','Everyday independence','Other']
  const fitness={title:'What do I want to be able to do?',baseline:'What can I do today?',practice:'How will I practice?',progress:'What has changed?',next:'Next step'}
  const foodQuestions={principles:'My nutrition principles',more:'Foods to enjoy more often',limit:'Foods to limit',meals:'Favorite healthy meals',patterns:'Eating patterns and observations',hydration:'Hydration, alcohol and lifestyle',result:'Experiment and results',keep:'Sustainable changes to keep'}
  const buckets=['Walking','Strength training','Other exercise','Meal preparation','Rest and relaxation','Other health time']
  const activityNames=feed=>[...new Set((feed?.rows||[]).map(r=>r[1]).filter(Boolean))].sort((a,b)=>a.localeCompare(b))
  const links=()=>{
    const groups=rhythmSources()
    return {
      idealLife:Object.values(data.lifeStory||{}).filter(x=>x.kind==='idealLife').map(x=>({key:x.id,title:x.title,action:'lsOpen',ref:x.id})),
      commitment:groups['Personal Commitments'],week:groups['Weekly Focus'],
      dream:Object.values(data.dreams||{}).map(x=>({key:x.id,title:x.title,action:'drDetail',ref:x.id})),
      experiment:Object.values(data.experiments||{}).filter(x=>x.kind==='trial').map(x=>({key:x.id,title:x.title,action:'xpDetail',ref:x.id}))
    }
  }
  const linkLabels={idealLife:'My Ideal Lifestyle',commitment:'Personal Commitments',week:'Weekly Focus',dream:'My Lifetime Bucket List',experiment:'Life Experiments'}
  function foods(){
    const items=new Map(window.LifeFoods.map(x=>[x.id,x]))
    for(const [id,patch] of Object.entries(session.feed?.items||{})){
      if(patch.removed){items.delete(id);continue}
      const original=items.get(id)
      if(!original&&!patch.name)continue
      const x={category:'Other',nutrition:[],...original,...patch,id}
      if(original&&x.name!==original.name)x.nutrition=[]
      items.set(id,x)
    }
    return [...items.values()]
  }
  function foodInfo(x){
    return '<details><summary>'+esc(x.name)+'</summary>'+note(x.category+(x.weeklyStaple?' · Weekly staple':''))+
      (x.nutrition.length?x.nutrition.map(n=>note(n.label+' · '+n.value)).join(''):note('Nutrition unavailable for this item.'))+'</details>'
  }
  function foodList(){
    const list=foods()
    return box('Smart Shopping catalog',note(list.length+' items · '+list.filter(x=>x.nutrition.length).length+' with nutrition · '+list.filter(x=>x.weeklyStaple).length+' weekly staples')+
      note('Nutrition comes from the bundled catalog. Check the listed basis before comparing foods.')+
      '<label class="le-field">Find a food<input type="search" id="ha-food-search" autocomplete="off"></label>'+
      '<label class="le-field">Category<select id="ha-category"><option value="">All categories</option>'+[...new Set(list.map(x=>x.category))].sort().map(c=>'<option>'+esc(c)+'</option>').join('')+'</select></label>'+
      '<label><input type="checkbox" id="ha-weekly"> Weekly staples only</label><div id="ha-foods">'+list.map(foodInfo).join('')+'</div>')
  }
  function filter(){
    const q=document.getElementById('ha-food-search').value.trim().toLowerCase()
    const cat=document.getElementById('ha-category').value
    const weekly=document.getElementById('ha-weekly').checked
    const matches=foods().filter(x=>(!cat||x.category===cat)&&(!weekly||x.weeklyStaple)&&x.name.toLowerCase().includes(q))
    document.getElementById('ha-foods').innerHTML=matches.map(foodInfo).join('')||note('No matching foods.')
  }
  function comparison(feed,plan){
    const start=reviewPeriod('Weekly',feed.through).start
    const map=new Map(JSON.parse(plan?.mapping||'[]'))
    const totals=Array.from({length:buckets.length+2},()=>[0,0])
    for(const [day,name,ms] of feed.rows){
      const target=name===null?buckets.length+1:buckets.indexOf(map.get(name))
      totals[target<0?buckets.length:target][day<start?1:0]+=ms
    }
    const lines=[...buckets,'Unassigned','Overlap'].map((title,i)=>{
      const goal=plan?.['hours'+i]
      return '<tr><th scope="row">'+esc(title)+'</th><td>'+duration(totals[i][0])+'</td><td>'+duration(totals[i][1])+'</td><td>'+(goal?esc(goal)+' h':'—')+'</td></tr>'
    }).join('')
    return box('Weekly comparison',note('This week · '+start+' – '+feed.through+' · Eastern time')+note('Previous week starts '+feed.from+'. Both weeks use the latest selected mappings. Intended hours cover a full week.')+
      '<table class="ha-times"><thead><tr><th>Activity</th><th>This week</th><th>Last week</th><th>Intended</th></tr></thead><tbody>'+lines+'</tbody></table>'+
      note('Only recorded time is included. Identical activity names are grouped. Simultaneous activities count once under Overlap.'))
  }
  function connection(rows){
    if(!['nutrition','habits','enjoy'].includes(k))return ''
    const food=k==='nutrition',feed=session.feed
    const read=food?'Read Smart Shopping preferences':'Read Time Tracker activities'
    return box(food?'Smart Shopping':'Time Tracker',row(b('haLoad',feed?'Refresh read-only data':read)+
      (feed?b('haDisconnect','Disconnect'):'')+(food?b('haCatalog',session.catalog?'Close catalog':'Browse food catalog'):''))+
      note(feed?(food?'Connected · Weekly preferences applied to the catalog.':'Connected · '+activityNames(feed).length+' activities · '+feed.from+' – '+feed.through):
        (food?'Offline catalog available. Read weekly preferences on demand.':'Read two weeks of daily activity totals. Reveal records to map activities and compare your weeks.'))+
      note('Read-only. No changes are sent to '+(food?'Smart Shopping.':'Time Tracker.')))+
      (food&&session.catalog?foodList():'')+(!food&&feed&&db?comparison(feed,rows[0]):'')
  }
  function livingFields(x,field,pick){
    if(k==='habits'){
      const mapped=new Map(JSON.parse(x.mapping||'[]'))
      const choices=[...new Set([...activityNames(session.feed),...mapped.keys()])]
      session.names=choices
      return note('Set personal weekly intentions in decimal hours. Leave unused hours blank.')+buckets.map((t,i)=>field('hours'+i,t+' · hours')).join('')+
        field('note','My habits and reflections','long')+'<h3>Time Tracker activities</h3>'+
        note('Choose one category per activity. Mappings stay encrypted on this device. Read totals before opening this form to see recent activities.')+
        choices.map((name,i)=>pick('map'+i,name,[[ '', 'Unassigned' ],...buckets],mapped.get(name))).join('')
    }
    const sources=links()
    const linked=keys=>keys.map(key=>pick(key,linkLabels[key],[['','No link'],...sources[key].map(s=>[s.key,s.title])])).join('')
    const questions=k==='fitness'?fitness:foodQuestions
    return (k==='fitness'?pick('capability','Capability',capabilities):pick('food','Smart Shopping food',[['','No link'],...foods().map(f=>[f.id,f.name])]))+
      Object.entries(questions).map(([key,t])=>field(key,t,'long')).join('')+
      linked(k==='fitness'?['idealLife','commitment','week','dream']:['experiment'])
  }
  function living(rows,demo){
    if(k==='habits'&&demo)return comparison({from:'2026-03-02',through:'2026-03-13',rows:[['2026-03-05','Walk',10800000],['2026-03-11','Walk',14400000],['2026-03-12','Lift',5400000],['2026-03-04','Lift',3600000],['2026-03-10','Cook',7200000]]},
      {mapping:JSON.stringify([['Walk',buckets[0]],['Lift',buckets[1]],['Cook',buckets[3]]]),hours0:'5',hours1:'2',hours3:'3'})
    const sources=links()
    return rows.map(x=>{
      let h=''
      if(k==='habits'){
        const mapped=JSON.parse(x.mapping)
        h=buckets.map((t,i)=>x['hours'+i]?note(t+' · '+x['hours'+i]+' h'):'').join('')+note(x.note||'')+
          '<details><summary>Selected activities · '+mapped.length+'</summary>'+mapped.map(([name,t])=>note(name+' · '+t)).join('')+'</details>'
      }else{
        h=pairs(x,k==='fitness'?fitness:foodQuestions)
        if(x.food){
          const item=foods().find(f=>f.id===x.food)
          h+=item?foodInfo(item):note('Linked food unavailable. Refresh shopping preferences.')
        }
        for(const key of Object.keys(sources))if(x[key]){
          const ref=sources[key].find(s=>s.key===x[key])
          h+=ref?b(ref.action,linkLabels[key]+' · '+ref.title,ref.ref):note(linkLabels[key]+' · Link unavailable')
        }
      }
      return box(x.date+' · '+(x.capability||(k==='nutrition'?'Nutrition reflection':'Weekly intentions')),h+(demo?'':row(b('haRevise','Update as new entry',x.id)+remove(x))))
    }).join('')
  }

  const careTypes=['Annual examination','Dental','Vision','Screening','Vaccination','Lab follow-up','Medication review','Other']
  const stages=['Planning','Scheduled','Completed','Cancelled']
  const reviews=['Monthly','Quarterly','Yearly']
  const reflection={
    changes:'How has my health changed?',strength:'Do I feel stronger and more energetic?',sleep:'How am I sleeping and recovering?',
    habits:'Which habits genuinely improved my life?',learned:'What have I learned about my body?',work:'How has work affected my health?',
    concerns:'What health concerns have I postponed?',time:'How much time have I invested in caring for myself?',
    future:'What would my 80-year-old self thank me for doing today?',next:'My next meaningful health improvement'
  }
  const experiences={needs:'What physical abilities does this experience need?',timing:'When would I like to do it?',change:'What might become harder with age?',delay:'What am I postponing that I could enjoy now?',ability:'Which abilities do I want to maintain?',prepare:'How can I prepare today?',trade:'How do work and money affect my choices?'}
  const careNotes={questions:'Questions for the visit',advice:'Recommendations I received',follow:'Follow-up I want to arrange'}
  const dailyPrompt=()=>['What can I do today to enjoy life ten years from now?',reflection.future,experiences.delay,experiences.ability,reflection.habits][Math.floor(Date.parse(now)/86400000)%5]
  const records=kind=>Object.values(db||{}).filter(x=>x.kind===kind&&x.id).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created))
  function latest(rows){
    const seen=new Set()
    return [...rows].sort((a,b)=>b.created.localeCompare(a.created)).filter(x=>{
      const key=x.series||x.id
      if(seen.has(key))return false
      seen.add(key)
      return true
    })
  }
  function choices(){
    return {...links(),goal:Object.entries(data.goals||{}).filter(([id])=>id.startsWith('goal-')).map(([id,g])=>({key:id,title:g.title,action:'seeGoal',ref:id})),
      capability:records('fitness').map(x=>({key:x.id,title:x.title+' · '+x.date,action:'haSection',ref:'fitness'}))}
  }
  const labels={...linkLabels,goal:'Life Vision & Goals',capability:'Capability goal'}
  function planningFields(x,field,pick){
    const sources=choices()
    const choose=key=>pick(key,labels[key],[['','No link'],...sources[key].map(y=>[y.key,y.title])])
    const writing=prompts=>Object.entries(prompts).map(([key,t])=>field(key,t,'long')).join('')
    if(k==='care')return pick('type','Care type',careTypes)+field('title','Visit or task')+pick('status','Status',stages)+field('visit','Appointment or completion date','date')+field('remind','Optional reminder date','date')+note('Reminders appear when you reveal your care list or health dashboard. No notifications or suggested screening intervals.')+writing(careNotes)
    if(k==='experience')return field('title','Experience')+pick('priority','My priority',['Considering','Prioritize','Preparing','Experienced','Paused'])+choose('dream')+choose('capability')+choose('goal')+writing(experiences)
    return pick('period','Review frequency',reviews)+field('anchor','Date within this period','date')+choose('experiment')+writing(reflection)
  }
  function planning(rows,demo){
    const sources=choices()
    const renderEntry=x=>{
      const title=k==='care'?x.status+' · '+x.title:k==='experience'?x.title:x.period+' · '+reviewPeriod(x.period,x.anchor).label
      let h=note('Recorded '+x.date)
      if(k==='care')h+=note(x.type+(x.visit?' · '+x.visit:''))+(!['Completed','Cancelled'].includes(x.status)&&x.remind?note('Reminder · '+x.remind):'')+pairs(x,careNotes)
      if(k==='experience')h+=note(x.priority)+pairs(x,experiences)
      if(k==='longevity')h+=pairs(x,reflection)
      if(!demo){
        for(const key of (k==='experience'?['dream','capability','goal']:k==='longevity'?['experiment']:[])){
          if(!x[key])continue
          const ref=sources[key].find(y=>y.key===x[key])
          h+=ref?b(ref.action,labels[key]+' · '+ref.title,ref.ref):note(labels[key]+' · Link unavailable')
        }
        h+=row(b('haRevise',k==='longevity'?'Revisit review':'Update status or details',x.id)+remove(x))
      }
      return box(title,h)
    }
    if(k==='longevity'||demo)return rows.map(renderEntry).join('')
    const active=latest(rows),prior=rows.filter(x=>!active.includes(x))
    return (k==='care'?reminders(active):'')+active.map(renderEntry).join('')+
      (prior.length?'<details><summary>Earlier versions · '+prior.length+'</summary>'+prior.map(renderEntry).join('')+'</details>':'')
  }
  function reminders(rows){
    const due=rows.filter(x=>x.remind&&x.remind<=now&&!['Completed','Cancelled'].includes(x.status))
    return due.length?box('Personal reminders',due.map(x=>note(x.remind+' · '+x.title)).join('')):''
  }
  function enjoy(demo){
    if(demo)return box('A week outdoors',pairs({energy:'Rested after a quieter weekend',goal:'Explore Rome on foot',time:'4 h walking · 1 h strength training',care:'Dental visit · 2026-04-15',commit:'Walk with a friend',dream:'A family walking holiday',next:'Enjoy a full day of sightseeing',review:'March 2026'},
      {energy:'Energy',goal:'Capability',time:'This week',care:'Next appointment',commit:'Commitment',dream:'Preparing for',next:'Next milestone',review:'Last review'}))
    const care=latest(records('care')),fitness=records('fitness'),plans=latest(records('experience')).filter(x=>['Preparing','Prioritize'].includes(x.priority))
    const upcoming=[...care.filter(x=>x.status==='Scheduled'&&x.visit>=now).map(x=>[x.visit,x.title]),...records('history').filter(x=>x.date>=now&&x.category==='Examination').map(x=>[x.date,x.title])].sort(([a],[b])=>a.localeCompare(b))
    const checkins=Object.values(data.wellness||{}).filter(x=>x.kind==='daily').sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3)
    const recent=records('metrics'),last=recent[0]
    const trend=last?recent.filter(x=>x.measure===last.measure&&x.unit===last.unit).slice(0,3).map(x=>note(x.date+' · '+x.measure+' · '+x.amount+' '+x.unit)).join(''):''
    const activeGoals=[...new Map(fitness.map(x=>[x.title,x.title])).values()].slice(0,3)
    const linked=links().commitment.filter(c=>fitness.some(x=>x.commitment===c.key))
    const review=records('longevity')[0]
    const list=items=>items.length?items.map(note).join(''):note('None recorded')
    return reminders(care)+box('Recent readings and energy',trend+list(checkins.map(x=>x.date+' · '+(x.answers[0]||'No physical energy entry')))+b('haSection','Measurements','metrics'))+
      box('Capabilities and commitments',list(activeGoals)+linked.map(c=>b(c.action,c.title,c.ref)).join('')+b('haSection','Fitness goals','fitness'))+
      box('Upcoming appointments',list(upcoming.slice(0,3).map(x=>x.join(' · ')))+b('haSection','Preventive care','care'))+
      box('Experiences to prepare for',list(plans.map(x=>x.title+(x.timing?' · '+x.timing:'')))+b('haSection','Life experiences','experience'))+
      box('Next milestone',note(review?.next||fitness[0]?.next||'Not set')+note('Last health review · '+(review?.date||'None recorded'))+b('haSection','Health review','longevity'))+
      connection(records('habits'))+b('haSection','Plan health time','habits')
  }
  function dashboardCard(){
    return '<section class="lc-box fi-page"><h3>My Freedom to Enjoy Life</h3>'+note(dailyPrompt())+row(b('haSection','My Freedom to Enjoy Life','enjoy')+b('haSection','Health & Longevity Review','longevity'))+'</section>'
  }

  const show=(items,demo=false)=>({care:planning,experience:planning,longevity:planning,enjoy:(_,demo)=>enjoy(demo),fitness:living,nutrition:living,habits:living,vision:visions,metrics,history:timeline})[k](items,demo)
  function section(){
    cover(names[k],'Healthy aging')
    const draft=db?.['draft:'+k]
    const rows=db?Object.values(db).filter(x=>x.kind===k&&x.id).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created)):[]
    return wrap(row(b('haExample','Fictional example',k)+b('haReveal',db?'Hide health records':'Reveal health records','',true))+
      (k==='enjoy'?note(dailyPrompt())+(db?enjoy(false):box('Private records hidden',note(privacy))):
      (state.healthPeriod?note(state.healthPeriod.label):'')+note(intro[k])+connection(rows)+(db?row(b('haNew',draft?'Resume encrypted draft':verbs[k],'',true))+(rows.length?'':note('No saved records on this device.'))+
      (k==='history'?note('Attachments up to 12 MB. The original file stays where you selected it.'):'')+show(rows):box('Private records hidden',note(privacy)))))
  }
  function example(){
    cover(names[k],'Fictional example · No saved changes')
    return wrap(note('Illustrative only. No personal data used.')+show(sample[k],true))
  }
  function editor(){
    const x=session.work
    cover(verbs[k],'On this device')
    const field=(key,title,type='text')=>'<label class="le-field">'+esc(title)+(type==='long'?'<textarea name="'+key+'" rows="3">'+esc(x[key]||'')+'</textarea>':'<input name="'+key+'" type="'+type+'" value="'+esc(x[key]||'')+'">')+'</label>'
    const pick=(key,title,choices,selected=x[key])=>'<label class="le-field">'+esc(title)+'<select name="'+key+'">'+choices.map(c=>{
      const [v,t]=Array.isArray(c)?c:[c,c]
      return '<option value="'+esc(v)+'" '+(selected===v?'selected':'')+'>'+esc(t)+'</option>'
    }).join('')+'</select></label>'
    const save=b('haSave','Save on this device','',true)
    let fields=field('date',k==='history'?'Event or appointment date':'Record date','date')
    if(['care','experience','longevity'].includes(k))fields+=planningFields(x,field,pick)
    if(['fitness','nutrition','habits'].includes(k))fields+=livingFields(x,field,pick)
    if(k==='vision')fields+=field('age','Age to imagine · e.g. 60, 70, 80 or 90')+pick('goal','Life Vision & Goals',[['','No link'],...Object.entries(data.goals||{}).filter(([id])=>id.startsWith('goal-')).map(([id,g])=>[id,g.title])])+Object.entries(prompts).map(([key,t])=>field(key,t,'long')).join('')
    if(k==='metrics')fields+=pick('measure','Measurement',measures)+field('custom','Name if Other')+field('amount','Numeric value')+field('unit','Unit · e.g. kg, lb, mmHg, hours or steps')+field('note','Notes and context','long')
    if(k==='history')fields+=pick('category','Event type',categories)+field('title','Title')+field('note','Observations, results or details','long')+field('question','Questions or next steps','long')+pick('memory','Existing memory',[['','No link'],...stories.map(s=>[s.id,s.date+' · '+s.title])])
    return wrap('<div class="le-form" id="ha-fields" autocomplete="off" spellcheck="false">'+row(save+b('haDiscard','Discard draft'))+'<p role="status" id="ha-status"></p>'+fields+note(privacy)+save+'</div>')
  }
  function collect(){
    const x={kind:k}
    for(const el of document.querySelectorAll('#ha-fields [name]'))x[el.name]=el.value
    if(k==='habits'){
      const mapping=[]
      session.names.forEach((name,i)=>{
        if(x['map'+i])mapping.push([name,x['map'+i]])
        delete x['map'+i]
      })
      x.mapping=JSON.stringify(mapping)
    }
    if(session.work?.series)x.series=session.work.series
    session.work=x
    return x
  }
  function input(){
    const el=document.getElementById('ha-status')
    state.confirm=false
    document.querySelector('#ha-fields [data-do=haDiscard]').textContent='Discard draft'
    const value=collect()
    api('draft',{id:k,value}).then(()=>{el.textContent='Encrypted draft saved locally.'},()=>{el.textContent='Draft unavailable. Save before leaving.'})
  }
  function valid(x){
    if(!Journal.validDate(x.date)||(k!=='history'&&x.date>now))return 'Check your record date.'
    if(['care','experience'].includes(k)&&!x.title)return 'Enter a title.'
    if(k==='care'){
      if((x.status==='Scheduled'||x.status==='Completed')&&!Journal.validDate(x.visit))return 'Enter a visit date.'
      if(x.status==='Completed'&&x.visit>now)return 'Completion cannot be in the future.'
      if(x.remind&&!Journal.validDate(x.remind))return 'Check the reminder date.'
    }
    if(k==='longevity'){
      if(!reviews.includes(x.period)||!Journal.validDate(x.anchor)||reviewPeriod(x.period,x.anchor).start>now)return 'Choose a current or past period.'
      if(!Object.keys(reflection).some(n=>x[n]))return 'Answer at least one question.'
      x.anchor=reviewPeriod(x.period,x.anchor).start
    }
    if(k==='fitness'&&!x.title)return 'Describe your capability goal.'
    if(k==='nutrition'&&!x.food&&!Object.keys(foodQuestions).some(n=>x[n]))return 'Choose a food or write a reflection.'
    if(k==='habits'){
      const hours=buckets.map((t,i)=>x['hours'+i]).filter(Boolean)
      if(hours.some(n=>!/^\d{1,3}(\.\d{1,2})?$/.test(n))||hours.reduce((n,v)=>n+Number(v),0)>168)return 'Use nonnegative decimal hours totaling at most 168.'
      if(!hours.length&&!x.note&&!JSON.parse(x.mapping).length)return 'Add an intention, activity or note.'
    }
    if(k==='vision'&&(!/^[1-9][0-9]{0,2}$/.test(x.age)||!Object.keys(prompts).some(n=>x[n])))return 'Enter an age and answer at least one question.'
    if(k==='metrics'){
      if(x.measure==='Other')x.measure=x.custom
      if(!x.measure||!x.unit||!/^\d{1,10}(\.\d{1,6})?$/.test(x.amount))return 'Enter a measurement, a nonnegative number and its unit.'
    }
    if(k==='history'&&!x.title)return 'Enter an event title.'
  }
  async function act(a,v){
    if(session.busy)return
    session.busy=true
    try{
      if(a==='haPeriod'){
        const [kind,date]=v.split(':')
        change('haSection','longevity')
        current().healthPeriod=reviewPeriod(kind,date)
      }else if(a==='haCatalog')session.catalog=!session.catalog
      else if(a==='haDisconnect'){session.feed=null;session.catalog=false}
      else if(a==='haLoad'){
        const op=k==='nutrition'?'shoppingPreferences':'healthActivities'
        const generation=session.generation
        session.feed=null
        notify('Reading…')
        try{
          const r=await native({op})
          if(state!==current()||generation!==session.generation)return
          const x=r?.value
          if(r.status!==200||x?.kind!==op||(k==='nutrition'?!x.items:!Journal.validDate(x.from)||!Journal.validDate(x.through)||!Array.isArray(x.rows)||!x.rows.every(([d,t,n])=>Journal.validDate(d)&&(t===null||typeof t==='string')&&Number.isSafeInteger(n)&&n>0)))throw Error()
          session.feed=x
          notify('')
        }catch{notify('Read unavailable. Check pairing and connectivity.')}
      }else if(a==='haSecurity'||a==='haToggle'){
        const r=await api(a==='haSecurity'?'status':'toggle')
        if(state!==current())return
        if(a==='haSecurity')change('haSecurity')
        current().locked=r.locked
      }else if(a==='haReveal'){
        if(db){state.removing=null;session.clear()}
        else {
          const r=await api('open')
          if(state!==current())return session.clear()
          session.records=r.records
        }
      }else if(a==='haNew'||a==='haRevise'){
        const draft=db?.['draft:'+k]
        if(!db)return
        if(draft&&a==='haRevise')return notify('Resume or discard the existing draft first.')
        const prior=a==='haRevise'?db[v]:k==='habits'?Object.values(db).filter(x=>x.id&&x.kind===k).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created))[0]:null
        const period=state.healthPeriod
        if(draft&&period&&(draft.period!==period.kind||!Journal.validDate(draft.anchor)||reviewPeriod(draft.period,draft.anchor).start!==period.start))return notify('Finish the existing draft from the health menu first.')
        session.work=draft||{period:period?.kind||'Monthly',anchor:period?.start||now,...prior,date:now,kind:k}
        if(prior&&['care','experience'].includes(k)&&!draft)session.work.series=prior.series||prior.id
        change('haEditor',k)
      }else if(a==='haSave'||a==='haDiscard'){
        const x=collect()
        if(a==='haDiscard'&&!state.confirm){
          state.confirm=true
          document.querySelector('#ha-fields [data-do=haDiscard]').textContent='Confirm discard'
          return
        }
        for(const n of Object.keys(x))x[n]=x[n].trim()
        const error=a==='haSave'&&valid(x)
        if(error)return notify(error)
        await api(a==='haSave'?'save':'discard',{id:k,value:x})
        if(state!==current())return
        undo()
        notify(a==='haSave'?'Saved on this device':'Draft discarded')
      }else if(a==='haAsk'||a==='haCancel'){
        state.removing=a==='haAsk'?v:null
        return render(document.getElementById('le-scroll')?.scrollTop||0)
      }else if(a==='haRemove'&&db?.[v]&&state.removing===v){
        await api('remove',{id:v})
        state.removing=null
        session.clear()
        if(state!==current())return
        notify('Removed from this device')
      }else if(a==='haAttach'||a==='haPreview'){
        await api(a==='haAttach'?'attach':'preview',{id:v})
        return
      }else change(a,v)
      render()
    }catch{notify('Health records unavailable. Check device access and storage.')}
    finally{session.busy=false}
  }
  return {act,input,filter,dashboardCard,page:()=>({haHome:home,haSecurity:security,haSection:section,haExample:example,haEditor:editor})[state.view]()}
}

;
'use strict'
// Native views only. Independent dated records preserve prior assumptions.
// Amounts are integer USD cents. No financial values go into events or books.
window.LifeFreedom=function({state,getState,data,stories,reviewPeriod,now,planId,esc,btn,link,cover,native,drafts,persistDrafts,change,undo,render,savePlanEdit,notify,privacy,timeBusy,timeSnapshot,timeStats,timeFailure,duration}){
  const names={money:'My Relationship With Money',lifeReview:'Financial Freedom & Life Review',live:'My Freedom to Live',owner:'Business Owner Freedom',scenario:'Financial What-If Scenarios',funding:'Funding My Life Dreams',definition:'My Definition of Financial Freedom',lifestyle:'My Ideal Lifestyle & Cost of Living',snapshot:'My Financial Independence Dashboard'}
  const verbs={money:'Reflect on money',lifeReview:'Write a private review',owner:'Model hours and income',scenario:'Create a scenario',funding:'Plan funding',definition:'Write a definition',lifestyle:'Create a lifestyle',snapshot:'Record a snapshot'}
  const prompts={freedom:'What does financial freedom mean to me?',work:'What would I do if I no longer needed to work for money?',enough:'How much is enough for me?',life:'What lifestyle would make me genuinely happy?',protect:'What am I unwilling to sacrifice?',business:'What responsibility would I keep in my business?',family:'What would I like to provide for my family?',regret:'What would I regret postponing?'}
  const categories=['Housing and utilities','Food and household','Transportation','Healthcare and insurance','Family support','Travel and adventures','Education','Entertainment and hobbies','Giving','Taxes','Home maintenance','Unexpected expenses']
  const balances={assets:['Cash and savings','Retirement accounts','Other investments','Real estate at market value','Business ownership','Other assets'],debts:['Mortgages','Other liabilities'],income:['Net rental income','Business distributions independent of my work','Investment income','Social Security and pensions','Other independent income']}
  const headings={assets:'Assets',debts:'Liabilities',income:'Recurring income independent of my work'}
  const db=data.financialPlans||{},id=state.ref
  const list=k=>Object.values(db).filter(x=>x.kind===k).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created))
  const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100)
  const button=(a,t,v='',on=false)=>btn(a,esc(t),on?'le-go':'le-ghost',v)
  const row=s=>'<div class="le-row">'+s+'</div>'
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const box=(t,h)=>'<article class="lc-box"><h3>'+esc(t)+'</h3>'+h+'</article>'
  const wrap=h=>'<div class="le-length pg pv-page wb-page le-form fi-page">'+h+'</div>'
  const pairs=items=>'<dl class="fi-numbers">'+items.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'
  const field=(k,t,val='',type='text')=>'<label class="le-field">'+esc(t)+(type==='long'?'<textarea rows="3" name="'+k+'">'+esc(val)+'</textarea>':'<input autocomplete="off" '+(type==='cash'?'inputmode="decimal" type="text"':'type="'+type+'"')+' name="'+k+'" value="'+esc(val)+'">')+'</label>'
  const pick=(k,t,val,items)=>'<label class="le-field">'+esc(t)+'<select name="'+k+'">'+items.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===val?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>'
  const sum=lines=>lines.reduce((n,x)=>n+x.cents*(x.unit==='Monthly'?12:1),0)
  const annual=x=>sum(x.costs.filter(c=>c.unit!=='One-time'))
  function facts(x){
    const assets=sum(x.assets),debts=sum(x.debts),income=sum(x.income),cost=x.cost
    return {assets,debts,net:assets-debts,income,cost,gap:cost-income,coverage:cost?(income/cost*100).toLocaleString('en-US',{maximumFractionDigits:1})+'%':'Not applicable'}
  }
  const plans={
    owner:{
      help:'Compare weekly hours and annual owner income today with a business that runs without you. Enter net distributions after replacement costs. Exclude sale proceeds.',
      fields:{hours:'Current weekly hours',target:'Desired weekly hours',pay:'Current annual owner income',residual:'Annual income without daily work'},
      notes:{role:'Responsibilities',delegate:'Delegation, automation and changes',keep:'Work to keep',absence:'90-day absence',next:'Next step and owner'}
    },
    scenario:{
      help:'Compare working less, stepping away or selling. Use annual after-tax amounts. Include each income stream once. One-time capital stays separate from recurring income.',
      fields:{living:'Annual recurring cost if entered manually',earned:'Annual pay from active work',business:'Annual business distributions without active work',other:'Other annual independent income',capital:'Accessible capital including any net sale proceeds',once:'One-time transition costs'},
      notes:{trade:'What would change for my family, time and responsibilities?',assume:'Assumptions and trade-offs'}
    },
    funding:{
      help:'Plan one dream at a time. Remaining cost is the estimate less funds set aside, floored at zero. Monthly savings assume no growth. Avoid allocating the same savings twice.',
      fields:{price:'Total estimated cost',saved:'Already set aside',monthly:'Planned savings per month'},
      notes:{timing:'When would I like to do this and with whom?',time:'Time away and other resources needed',next:'What could I do now?'}
    }
  }
  const examples={
    owner:{title:'A business that runs while I travel',hours:4500,target:1500,pay:12000000,residual:7800000,delegate:'Train a manager to handle routine approvals.',absence:'Test handoffs during a week away.'},
    scenario:{title:'Step away from operations',living:7200000,earned:0,business:4800000,other:1200000,capital:25000000,once:1000000,trade:'More family time, less recurring income.'},
    funding:{title:'A family trip to Iceland',price:850000,saved:250000,monthly:50000,time:'Ten days in winter.'}
  }
  const hours=n=>Number((n/100).toFixed(2))+' h'
  function metrics(x){
    if(x.kind==='owner')return [['Weekly hours now',hours(x.hours)],['Desired hours',hours(x.target)],['Weekly hours freed',hours(x.hours-x.target)],['Annual owner income',money(x.pay)],['Without daily work',money(x.residual)],['Annual income change',money(x.residual-x.pay)]]
    if(x.kind==='funding'){
      const left=Math.max(0,x.price-x.saved)
      return [['Estimated cost',money(x.price)],['Set aside',money(x.saved)],['Remaining',money(left)],['Monthly savings',money(x.monthly)],['Months to fund',!left?'Funded':x.monthly?String(Math.ceil(left/x.monthly)):'No monthly contribution']]
    }
    const independent=x.business+x.other,gap=x.living-independent-x.earned
    return [['Annual cost',money(x.living)],['Business distributions',money(x.business)],['Other independent income',money(x.other)],['Independent income',money(independent)],['Active work',money(x.earned)],['Gap without active work',money(x.living-independent)],[gap<0?'Annual surplus':'Annual gap',money(Math.abs(gap))],['Accessible capital',money(x.capital)],['Transition costs',money(x.once)],['Capital after transition',money(x.capital-x.once)]]
  }
  // The operational questionnaire stays in My Future Life. Only its reference,
  // an editable name and the target used in a dated scenario cross into Finance.
  const independence=key=>data.lifeStory?.[key]?.kind==='independence'?data.lifeStory[key]:null
  function applyRole(x,source){
    if(!source)return
    if(!x.title)x.title=source.title
    if(!x.target&&source.hours!=null&&String(source.hours).trim()!==''){
      const n=Number(source.hours)
      if(Number.isFinite(n)&&n>=0&&n<=168)x.target=String(Math.round(n*100)/100)
    }
  }
  function rolePicker(x){
    const options=Object.values(data.lifeStory||{}).filter(s=>s.kind==='independence').sort((a,b)=>b.date.localeCompare(a.date))
    if(!options.length&&!x.independence)return ''
    const choices=[['','Standalone scenario'],...options.map(s=>[s.id,s.title+' · '+s.date])]
    if(x.independence&&!independence(x.independence))choices.push([x.independence,'Plan unavailable'])
    return pick('independence','My Business Independence',x.independence,choices)+
      button('fiUseRole','Fill blank name and target from plan')+
      note('Responsibilities and handoffs stay in My Future Life. Check the hours below. Each scenario keeps its own target, even if the source changes.')
  }
  function planReport(x){
    const dream=x.dream&&data.dreams?.[x.dream]
    return box(x.title,(dream?note('Linked dream · '+dream.title)+button('drDetail','View dream',x.dream):x.dream?note('Linked dream unavailable'):'')+
      (x.kind==='owner'&&x.independence?(independence(x.independence)?
        link('lsOpen','My Business Independence · '+independence(x.independence).title,x.independence):note('Linked business plan unavailable')):'')+
      (x.idealLife?button('lsOpen','My Ideal Lifestyle · '+(data.lifeStory?.[x.idealLife]?.title||'View'),x.idealLife):'')+
      (x.source?note('Lifestyle · '+(db[x.source]?.title||'Saved cost')):'')+pairs(metrics(x))+
      Object.entries(plans[x.kind].notes).map(([k,t])=>x[k]?note(t+' — '+x[k]):'').join(''))
  }
  function planFields(x){
    const p=plans[x.kind]
    let h=(x.kind==='owner'?rolePicker(x):'')+field('title','Plan name',x.title)+note(p.help)
    if(x.kind==='funding')h+=pick('dream','Bucket list',x.dream,[['','Standalone plan'],...Object.values(data.dreams||{}).map(d=>[d.id,d.title])])
    if(x.kind==='scenario')h+=pick('idealLife','My Ideal Lifestyle',x.idealLife,[['','No link'],...Object.values(data.lifeStory||{}).filter(l=>l.kind==='idealLife').map(l=>[l.id,l.title])])
    if(x.kind==='scenario')h+=pick('source','Recurring cost',x.source,[['','Enter manually'],...list('lifestyle').map(l=>[l.id,l.title+' · '+l.date+' · '+money(annual(l))])])+note('A linked lifestyle replaces the manual cost. Include one-time costs only below.')
    const notes=Object.entries(p.notes).map(([k,t])=>field(k,t,x[k],'long')).join('')
    return h+note('Blank amounts count as zero. Money is in USD.')+Object.entries(p.fields).map(([k,t])=>field(k,t,x[k],'cash')).join('')+
      (x.kind==='owner'?'<details'+(Object.keys(p.notes).some(key=>x[key])?' open':'')+'><summary>Private scenario notes (optional)</summary>'+notes+'</details>':notes)
  }
  function tracker(){
    const controls=timeBusy?note('Reading totals…'):row(button('ttLoad',timeSnapshot?'Refresh totals':'Read Time Tracker totals')+(timeSnapshot?button('ttDisconnect','Disconnect'):''))
    let h=controls+note('Read-only · Last 28 calendar days through the latest available date. Includes every category mapped to Work in Where My Time Goes. My Business Independence counts In Business and On Business only. Totals stay in memory.')+(timeFailure?note(timeFailure):'')
    if(timeSnapshot){
      const end=timeSnapshot.through,start=new Date(Date.parse(end)-27*86400000).toISOString().slice(0,10)
      const {byType,byCategory,total}=timeStats({start,end})
      const work=byType.get('Work')||0
      h+=note((start<timeSnapshot.from?timeSnapshot.from+' · Partial':start)+' – '+end)+pairs([['Recorded',duration(total)],['Mapped work',duration(work)],['Personal',duration(byType.get('Personal')||0)],['Unassigned including overlaps',duration(byType.get('')||0)]])
      if(work&&start>=timeSnapshot.from)h+=note('Recorded work per week · '+duration(work/4)+(privacy.open&&list('owner').length?' · Desired '+hours(list('owner')[0].target):''))
      h+=note('Work may include other jobs. Missing records do not establish time off.')+'<details><summary>Recorded categories</summary>'+pairs([...byCategory].map(([k,v])=>[k??'Overlap',duration(v)]))+'</details>'
    }
    return box('Time Tracker',h)
  }

  const samples={
    definition:{kind:'definition',freedom:'Choosing how I spend my mornings and taking long trips with family.',protect:'Time with the people I love.',business:'Keep strategic decisions and delegate daily operations.'},
    lifestyle:{kind:'lifestyle',title:'A year of travel',stage:'Semi-retirement',costs:[{name:'Living costs',unit:'Monthly',cents:500000},{name:'Travel',unit:'Annual',cents:1200000},{name:'Moving',unit:'One-time',cents:250000}]},
    snapshot:{kind:'snapshot',cost:7200000,scenario:'A year of travel',assets:[{name:'Home',cents:60000000},{name:'Savings',cents:10000000}],debts:[{name:'Mortgage',cents:20000000}],income:[{name:'Pension',unit:'Monthly',cents:400000}],milestone:'A first month away from work'}
  }
  const policy='Manual estimates only. Use USD. Never enter account numbers, passwords or bank credentials.'
  const storage='Drafts stay on this device. Saving syncs with your journal, including paired browsers, retained revisions and full backups. Live data is not end-to-end encrypted. The server account and anyone with access to the local files may read it. These records stay outside family books and journal entries.'
  const protection='Optional on this device only. Require Face ID, Touch ID or your device passcode or password to view or enter private figures and answers. This is a screen lock, not file encryption.'
  const questions={
    money:{
      parents:'What did my parents teach me about money?',childhood:'How did childhood shape my financial habits?',
      secure:'What makes me feel financially secure?',enough:'When do I feel I have enough?',fear:'Which financial fears influence my decisions?',
      best:'Which financial decisions served me best?',mistakes:'What did my most expensive mistakes teach me?',
      risks:'Which risks were worth taking?',missed:'Which opportunities did I miss?',
      lasting:'What did I buy that brought lasting happiness?',disappointed:'What did I expect to enjoy but did not?',
      wisdom:'What financial wisdom would I like to pass to my family?'
    },
    lifeReview:{
      progress:'Am I becoming more financially independent?',hours:'Am I less dependent on working long hours?',
      improve:'How did money improve my life?',family:'Did I spend enough time with the people I love?',
      delay:'What am I postponing unnecessarily?',more:'Am I accumulating more than I need?',
      trade:'Would I make the same trade-offs again?',simplify:'What could I simplify?',
      experience:'What would I like to experience in the coming year?',today:'If I already had enough money, what would I change today?',
      milestone:'What is my next freedom milestone?'
    }
  }
  const periods=['Monthly','Quarterly','Yearly']
  const promptsToday=['If I already had enough money, how would I spend my time today?',questions.lifeReview.delay,questions.lifeReview.simplify,questions.lifeReview.trade,questions.lifeReview.experience]
  const daily=()=>promptsToday[Math.floor(Date.parse(now)/86400000)%promptsToday.length]
  const preview={
    money:{kind:'money',parents:'Save for difficult seasons.',enough:'I feel secure when a quiet month is possible.',lasting:'A train trip with my parents.',wisdom:'Leave room for time together.'},
    lifeReview:{kind:'lifeReview',period:'Quarterly',anchor:'2026-10-01',hours:'I handed off Friday appointments.',family:'We have dinner together more often.',today:'Block a morning to walk with my sister.',milestone:'One month away from the business.'}
  }
  const sources=()=>({
    decision:['Decision Journal','read',stories.filter(s=>s.raw.decision)],
    lesson:['Lessons Library','read',stories.filter(s=>s.lesson)],
    legacy:['My Life Story & Legacy','lsOpen',Object.values(data.lifeStory||{})]
  })
  function reflectionFields(x){
    let h=note('All questions are optional. Answers stay in financial planning and are excluded from family books.')
    if(x.kind==='lifeReview'){
      h+=pick('period','Review frequency',x.period,periods.map(s=>[s,s]))+field('anchor','Date within the period',x.anchor,'date')
      const dreams=Object.values(data.dreams||{})
      for(const n of [1,2,3])h+=pick('priority'+n,'Experience to prioritize '+n,x['priority'+n],[['','None'],...dreams.map(d=>[d.id,d.title])])
    }else{
      h+=note('Optional links open existing records. No answers are copied to those records.')
      for(const [key,[name,,rows]] of Object.entries(sources()))
        h+=pick(key,name,x[key],[['','No link'],...rows.map(s=>[s.id,(s.date||'')+' · '+s.title])])
    }
    return h+Object.entries(questions[x.kind]).map(([key,t])=>
      (key==='parents'?'<h3>Money beliefs</h3>':key==='best'?'<h3>Financial lessons</h3>':'')+field(key,t,x[key],'long')).join('')
  }
  const priorities=x=>[x?.priority1,x?.priority2,x?.priority3].filter(k=>k&&data.dreams?.[k])
  function reflectionReport(x){
    let h=''
    if(x.kind==='money'){
      for(const [key,[name,action,rows]] of Object.entries(sources())){
        if(!x[key])continue
        const source=rows.find(s=>s.id===x[key])
        h+=source?link(action,name+' · '+source.title,source.id):note(name+' · Link unavailable')
      }
    }else for(const key of priorities(x))h+=link('drDetail',data.dreams[key].title,key)
    return (x.period?box(x.period+' · '+reviewPeriod(x.period,x.anchor).label,h):h)+
      Object.entries(questions[x.kind]).map(([k,t])=>x[k]?box(t,note(x[k])):'').join('')
  }
  function board(example=false){
    const snap=example?samples.snapshot:list('snapshot')[0]
    const owner=example?examples.owner:list('owner')[0]
    const review=example?{...preview.lifeReview,date:'2026-12-12'}:list('lifeReview')[0]
    const funding=new Map()
    if(!example)for(const x of list('funding'))if(data.dreams?.[x.dream]&&!funding.has(x.dream))funding.set(x.dream,x)
    const ready=[...funding.values()].filter(x=>x.price>0&&x.saved>=x.price)
    const f=snap&&facts(snap)
    return box('Financial and personal freedom',pairs([
      ['Lifestyle coverage',f?.coverage||'No snapshot'],
      [f?.gap<0?'Annual surplus':'Annual income gap',f?money(Math.abs(f.gap)):'No snapshot'],
      ['Weekly owner hours',owner?hours(owner.hours):'No plan'],
      ['Desired involvement',owner?hours(owner.target):'No plan'],
      ['Dreams financially prepared',example?'2':ready.length+' of '+funding.size+' linked'],
      ['Experiences to prioritize',example?'1':String(priorities(review).length)],
      ['Next freedom milestone',review?.milestone||'Not set'],
      ['Last financial review',review?.date||'No review']
    ])+(example?note('Priority · A family trip to Iceland'):note('Latest manual records. Each linked dream uses its latest funding plan. A positive estimate must be fully set aside.')+
      row(button('fiSection','Financial snapshot'+(snap?' · '+snap.date:''),'snapshot')+button('fiSection','Owner plan'+(owner?' · '+owner.date:''),'owner')+button('fiSection','Dream funding','funding')+button('fiSection','Life review','lifeReview'))+
      ready.map(x=>link('drDetail','Prepared · '+data.dreams[x.dream].title,x.dream)).join('')+
      priorities(review).map(k=>link('drDetail','Priority · '+data.dreams[k].title,k)).join('')))
  }
  function dashboardCard(){
    return '<section class="lc-box fi-page"><h3>My Freedom to Live</h3>'+note(daily())+row(button('fiSection','My Freedom to Live','live')+button('fiSection','Financial Freedom & Life Review','lifeReview'))+button('fiBoard','Reveal private figures')+'</section>'
  }

  function home(){
    cover('Financial Freedom & Life Planning','Private planning')
    return wrap(Object.keys(names).map(k=>button('fiSection',names[k],k)).join('')+box('Privacy',note(policy)+note(storage)+note(protection)+
      row(button('fiSecurity','Device lock settings'))))
  }
  function security(){
    cover('Device lock','Financial Freedom')
    return wrap(box(state.locked?'Device lock is on':'Device lock is off',note(protection)+button('fiToggle',state.locked?'Turn off device lock':'Turn on device lock')))
  }
  function costs(x){
    const n=annual(x),once=sum(x.costs.filter(c=>c.unit==='One-time'))
    return box(x.title,note(x.stage||'')+pairs([['Monthly equivalent',money(Math.round(n/12))],['Annual recurring',money(n)],['One-time expenses',money(once)],['First year with one-time costs',money(n+once)]])+
      '<details><summary>Expense details</summary>'+pairs(x.costs.map(c=>[c.name+' · '+c.unit,money(c.cents)]))+'</details>')
  }
  function report(x){
    const f=facts(x)
    return box('Lifestyle coverage · '+f.coverage,note(x.scenario)+pairs([['Assets',money(f.assets)],['Liabilities',money(f.debts)],['Net worth',money(f.net)],['Annual lifestyle cost',money(f.cost)],['Annual independent income',money(f.income)],[f.gap<0?'Annual surplus':'Annual gap',money(Math.abs(f.gap))]])+
      (x.milestone?note('Milestone · '+x.milestone):'')+
      '<details><summary>Snapshot details</summary>'+Object.keys(balances).map(k=>'<h4>'+headings[k]+'</h4>'+pairs(x[k].map(c=>[c.name+(c.unit?' · '+c.unit:''),money(c.cents)]))).join('')+'</details>')
  }
  function show(x){
    if(questions[x.kind])return reflectionReport(x)
    if(plans[x.kind])return planReport(x)
    return x.kind==='snapshot'?report(x):x.kind==='lifestyle'?costs(x):Object.entries(prompts).map(([k,t])=>x[k]?box(t,'<p>'+esc(x[k])+'</p>'):'').join('')
  }
  function trend(rows){
    if(rows.length<2)return ''
    const points=rows.slice().reverse().map(x=>[x.date,facts(x).net])
    const max=Math.max(1,...points.map(([,n])=>Math.abs(n)))
    return box('Net worth over time',points.map(([date,n])=>note(date+' · '+money(n))+'<div class="fi-track"><i style="width:'+Math.abs(n)/max*50+'%;'+(n<0?'right:50%;background:#bc704e':'left:50%')+'"></i></div>').join(''))
  }
  function section(){
    const k=id,rows=list(k),visible=privacy.open
    cover(names[k],'Financial Freedom')
    if(k==='live')return wrap(row(button('fiSample','Fictional example',k)+button('fiReveal',visible?'Hide private figures':'Reveal private figures','',true))+note(daily())+(visible?board():note('Private figures hidden. Review your latest snapshot, owner hours, linked dreams and milestones here.')))
    const formula=k==='money'?'Reflect on money beliefs and financial lessons. Link decisions, lessons and your life story privately.':k==='lifeReview'?(state.financePeriod?.label||'Monthly, quarterly or yearly')+' · Reflect on time, trade-offs and what enough means to you.':plans[k]?.help || (k==='snapshot'?'Net worth = assets − liabilities. Annual gap = recurring cost − independent income. Coverage = independent income ÷ recurring cost × 100. A negative gap is a surplus. No coverage ratio is shown for zero cost.':
      k==='lifestyle'?'Annual recurring cost = monthly expenses × 12 + annual expenses. Divide by 12 for the monthly equivalent. One-time items are separate.':'Revisit your definition over time. Every revision keeps its original date and answers.')
    const draftsHere=Object.entries(drafts).filter(([key,d])=>key.startsWith('finance:')&&d.fields.kind===k)
    const role=k==='owner'?box('My Business Independence',note('Plan responsibilities, handoffs and time away in My Future Life. Reuse the plan here to explore changes in hours and income.')+
      button('lsFuturePage','Open business plans','independence')):''
    return wrap(role+row(button('fiSample','Fictional example',k)+button('fiConsent',verbs[k],k,true))+
      note(formula)+(k==='owner'?tracker():'')+(k==='snapshot'?note('Missing asset, debt and income lines count as zero. This is a snapshot, not a forecast.'):'')+box(visible?'Private records':'Private records hidden',row(button('fiReveal',visible?'Hide private records':'Reveal private records'))+
      (visible?draftsHere.map(([key])=>button('fiResume','Continue local draft',key.slice(8))).join('')+
        (rows.length?note('Most recent first'):'No saved records yet.'):'') )+
      (visible?(k==='scenario'&&rows.length>1?box('Compare annual gaps including active work',note('Negative amounts are surpluses.')+pairs(rows.map(x=>[x.title+' · '+x.date,money(x.living-x.earned-x.business-x.other)]))):'')+(k==='snapshot'?trend(rows):k==='lifestyle'&&rows.length>1?box('Compare recurring annual costs',pairs(rows.map(x=>[x.title+' · '+x.date,money(annual(x))]))):'')+rows.map(x=>'<section class="fi-record"><strong>'+esc(x.date)+'</strong>'+show(x)+
        row(button('fiCopy',questions[k]?'Revisit reflection':plans[k]?'Copy or revise plan':k==='definition'?'Revise definition':k==='snapshot'?'New snapshot from this':'Copy or revise lifestyle',x.id))+'</section>').join(''):''))
  }
  function sample(){
    cover(names[id],'Fictional example · No saved changes')
    return wrap(note('Illustrative figures and answers only.')+(id==='live'?board(true):show(preview[id]||samples[id]||{...examples[id],kind:id})))
  }
  function consent(){
    cover(verbs[id],names[id])
    const source=id==='owner'&&independence(state.independence)
    return wrap(box('Before you begin',(source?note('Link “'+source.title+'” and fill the name and desired hours. You can review them before saving.'):'')+note(policy)+note(storage)+note(protection)+row(button('fiBegin','Continue to private entry',id,true)+button('back','Cancel'))))
  }
  const blank=name=>({name,amount:'',unit:'Annual'})
  function line(k,x,i){
    const pre=k+'_'+i+'_'
    const units=['Monthly','Annual',...(k==='costs'?['One-time']:[])]
    return '<div class="fi-line">'+field(pre+'name','Category',x.name)+field(pre+'amount','USD',x.amount,'cash')+
      (k==='income'||k==='costs'?pick(pre+'unit','Frequency',x.unit,units.map(u=>[u,u])):'')+'</div>'
  }
  const table=(k,x)=>'<div id="fi-'+k+'">'+x[k].map((c,i)=>line(k,c,i)).join('')+'</div>'+button('fiAdd','Add category',k)
  function editor(){
    const x=state.work,k=x.kind
    cover(verbs[k],'Private entry · '+names[k])
    const save=button('fiSave','Save dated record','',true)
    return wrap('<div class="le-form" id="fi-fields">'+row(save+button('fiDiscard','Discard draft'))+'<p role="status" id="fi-status"></p>'+note(policy)+
      field('date','As of',x.date,'date')+(questions[k]?reflectionFields(x):plans[k]?planFields(x):k==='definition'?Object.entries(prompts).map(([key,t])=>field(key,t,x[key],'long')).join(''):
      k==='lifestyle'?note('For example, essential, comfortable, preferred or dream lifestyle.')+field('title','Lifestyle name',x.title)+field('stage','Life stage',x.stage)+note('Rename any category. Leave unused amounts blank.')+table('costs',x):
      pick('source','Lifestyle cost',x.source,[['','Enter annual cost manually'],...list('lifestyle').map(l=>[l.id,l.title+' · '+l.date+' · '+money(annual(l))])])+
      field('manual','Annual cost in USD if entered manually',x.manual,'cash')+note('A linked lifestyle uses its recurring annual cost. Each snapshot keeps the cost used at the time.')+
      note('Enter full property values and outstanding mortgages separately. Do not also add equity. Record income once, excluding transfers and withdrawals of principal. Use net distributions only, without duplicating rental or investment income.')+
      Object.keys(balances).map(key=>'<h3>'+headings[key]+'</h3>'+table(key,x)).join('')+field('milestone','Optional milestone',x.milestone))+
      note('Saving adds a dated record to your synced journal data.')+save+'</div>')
  }
  const root=()=>document.getElementById('fi-fields')
  function read(){
    const x=state.work
    for(const el of root().querySelectorAll('[name]')){
      const [key,i,prop]=el.name.split('_')
      if(prop)x[key][i][prop]=el.value.trim()
      else x[key]=el.value.trim()
    }
  }
  function input(){
    read()
    state.confirm=false
    root().querySelector('[data-do=fiDiscard]').textContent='Discard draft'
    drafts['finance:'+id]={id,areas:[],originalAreas:[],fields:state.work}
    const el=root().querySelector('#fi-status')
    persistDrafts().then(ok=>el.textContent=ok?'Draft saved locally.':'Draft unavailable. Save before leaving.')
  }
  function cents(value){
    if(!/^\d{1,11}(\.\d{1,2})?$/.test(value))throw Error('Use positive USD amounts or hours, or zero, with up to two decimal places and no commas.')
    return Math.round(Number(value)*100)
  }
  function prepare(){
    const x=JSON.parse(JSON.stringify(state.work))
    if(!Journal.validDate(x.date)||x.date>now)throw Error('Use a valid record date through today.')
    if(questions[x.kind]){
      if(!Object.keys(questions[x.kind]).some(k=>x[k])&&!priorities(x).length)throw Error('Answer a question or choose an experience.')
      if(x.kind==='lifeReview'){
        if(!periods.includes(x.period)||!Journal.validDate(x.anchor)||reviewPeriod(x.period,x.anchor).start>now)throw Error('Choose a current or past period.')
        if(new Set(priorities(x)).size!==priorities(x).length)throw Error('Choose distinct experiences.')
        x.anchor=reviewPeriod(x.period,x.anchor).start
      }
      return {...x,id,created:new Date().toISOString()}
    }
    const p=plans[x.kind]
    if(p){
      if(!x.title)throw Error('Name this plan.')
      if(x.dream&&!data.dreams?.[x.dream])throw Error('Choose an available dream.')
      if(x.source&&db[x.source]?.kind!=='lifestyle')throw Error('Choose an available lifestyle.')
      for(const key of Object.keys(p.fields)){
        x[key]=key==='living'&&x.source?annual(db[x.source]):cents(x[key]||'0')
      }
      if(x.kind==='owner'&&x.independence&&!independence(x.independence))throw Error('Select an available business plan or choose a standalone scenario.')
      if(x.kind==='owner'&&(x.hours>16800||x.target>16800))throw Error('Weekly hours cannot exceed 168.')
      return {...x,id,created:new Date().toISOString()}
    }
    if(x.kind==='definition'&&!Object.keys(prompts).some(k=>x[k]))throw Error('Answer at least one question.')
    for(const k of x.kind==='definition'?[]:x.kind==='lifestyle'?['costs']:Object.keys(balances)){
      const seen=new Set()
      x[k]=x[k].filter(c=>c.amount!=='').map(c=>{
        const name=c.name.trim().toLowerCase()
        if(!name||seen.has(name))throw Error('Use a distinct category name for each amount in a section.')
        seen.add(name)
        return {name:c.name,cents:cents(c.amount),unit:k==='income'||k==='costs'?c.unit:''}
      })
      if(!Number.isSafeInteger(sum(x[k]))||sum(x[k])>1000000000000000)throw Error('Total exceeds the supported range.')
    }
    if(x.kind==='lifestyle'&&(!x.title||!x.costs.length))throw Error('Enter a lifestyle name and at least one cost.')
    if(x.kind==='snapshot'){
      if(!x.assets.length&&!x.debts.length&&!x.income.length)throw Error('Enter a balance or independent income, even if zero.')
      const l=db[x.source]
      if(x.source&&!l)throw Error('Choose a current lifestyle or enter the cost manually.')
      x.cost=l?annual(l):cents(x.manual)
      x.scenario=l?l.title+' · '+l.date:'Manual annual cost'
      delete x.manual
    }
    return {...x,id,created:new Date().toISOString()}
  }
  function begin(k,old){
    const key=planId('finance'),x={kind:k,date:now}
    if(questions[k]){
      if(old)for(const n of [...Object.keys(questions[k]),'lesson','decision','legacy','priority1','priority2','priority3'])x[n]=old[n]||''
      if(k==='lifeReview'){
        const period=getState().financePeriod
        x.period=old?.period||period?.kind||'Monthly'
        x.anchor=old?.anchor||period?.start||now
      }
    }
    if(plans[k]){
      for(const n of ['title',...Object.keys(plans[k].notes)])x[n]=old?.[n]||''
      for(const n of Object.keys(plans[k].fields))x[n]=old?String(old[n]/100):''
      if(k==='scenario')Object.assign(x,{source:old?.source||'',idealLife:old?.idealLife||''})
      if(k==='funding')x.dream=old?.dream||''
      if(k==='owner'){
        x.independence=old?.independence||state.independence||''
        if(!old)applyRole(x,independence(x.independence))
      }
    }
    if(k==='definition'&&old)for(const name of Object.keys(prompts))x[name]=old[name]
    if(k==='lifestyle')Object.assign(x,{title:old?.title||'',stage:old?.stage||'',costs:categories.map(name=>({...blank(name),unit:'Monthly'}))})
    if(k==='snapshot'){
      Object.assign(x,{source:old?.source||'',manual:old&&!old.source?String(old.cost/100):''})
      for(const [group,labels] of Object.entries(balances))x[group]=labels.map(blank)
    }
    if(old)for(const group of ['costs',...Object.keys(balances)])if(old[group])x[group]=old[group].map(c=>({...c,amount:String(c.cents/100)}))
    change('fiEditor',key)
    getState().work=x
  }
  async function act(a,v){
    if(a==='fiOwnerFrom'){
      if(!independence(v))return notify('This plan is unavailable.')
      privacy.open=false
      change('fiSection','owner')
      change('fiConsent','owner')
      getState().independence=v
    }else if(a==='fiUseRole'){
      if(!privacy.open||state.view!=='fiEditor'||state.work.kind!=='owner')return
      read()
      const source=independence(state.work.independence)
      if(!source)return notify('Choose a business plan first.')
      applyRole(state.work,source)
      for(const key of ['title','target'])root().querySelector('[name='+key+']').value=state.work[key]
      input()
      return
    }else if(a==='fiPeriod'){
      const [kind,date]=v.split(':')
      privacy.open=false
      change('fiSection','lifeReview')
      getState().financePeriod=reviewPeriod(kind,date)
    }else if(a==='fiSecurity'||a==='fiToggle'){
      const result=await native({op:'financeAccess',mode:a==='fiSecurity'?'status':state.locked?'disable':'enable'})
      if(!result?.ok)return notify('Device authentication was not completed.')
      if(a==='fiSecurity')change(a)
      getState().locked=result.locked
      privacy.open=false
    }else if(a==='fiReveal'&&privacy.open)privacy.open=false
    else if(['fiReveal','fiBegin','fiResume','fiCopy','fiBoard'].includes(a)){
      if(!privacy.open){
        const result=await native({op:'financeAccess',mode:'open'})
        if(!result?.ok||state!==getState())return notify('Private records remain hidden.')
        privacy.open=true
      }
      if(a==='fiBoard')change('fiSection','live')
      if(a==='fiBegin'){undo();privacy.open=true;begin(v)}
      if(a==='fiCopy')begin(db[v].kind,db[v])
      if(a==='fiResume'){
        change('fiEditor',v)
        getState().work=JSON.parse(JSON.stringify(drafts['finance:'+v].fields))
      }
    }else if(a==='fiAdd'){
      const items=state.work[v]
      root().querySelector('#fi-'+v).insertAdjacentHTML('beforeend',line(v,blank(''),items.length))
      items.push(blank(''))
      return
    }else if(a==='fiSave'||a==='fiDiscard'){
      if(!privacy.open)return
      if(a==='fiSave'){
        read()
        let value
        try{value=prepare()}catch(e){const el=root().querySelector('#fi-status');el.textContent=e.message;el.scrollIntoView({block:'nearest'});return}
        if(!await savePlanEdit({type:'financialPlan',id,value}))return
      }else if(drafts['finance:'+id]&&!state.confirm){
        state.confirm=true
        root().querySelector('[data-do=fiDiscard]').textContent='Confirm discard'
        return
      }
      delete drafts['finance:'+id]
      if(!await persistDrafts())notify('Could not clear the local draft.')
      if(state===getState())undo()
      privacy.open=false
    }else{privacy.open=false;change(a,v)}
    render()
  }
  const page=()=>({fiHome:home,fiSection:section,fiEditor:editor,fiSample:sample,fiConsent:consent,fiSecurity:security})[state.view]()
  return {page,act,input,dashboardCard}
}

;
'use strict'
// The three record types sync independently. Tracker rows only enter the rendered view.
window.LifeExperiments=function({reviewPeriod,adjacentReview,state,getState,data,stories,areas,now,planningSources,planId,esc,btn,link,cover,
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
  const books={
    discovery:['What Works for Me','discovery','What have I learned?'],
    practice:['Habits & Routines Worth Keeping','practice','What would I like to keep doing?'],
    milestone:['My Transformation Timeline','milestone','What changed in my life?']
  }
  const groups=['What works for me','What does not work for me','Continue','Stop','Try again','Conditions that help']
  const decisions=['Keep','Adjust','Pause','Release']
  const fields={
    discovery:{context:'When does this work best?',energy:'What gives me energy or drains it?',meaning:'What led me to this discovery?'},
    practice:{routine:'When and how will I practice?',reason:'Why is this worth keeping?',context:'What makes it easier?'},
    milestone:{previous:'How things used to be',different:'What is different now?',meaning:'Why does it matter?'},
    checkin:{meaning:'Does this still serve me?',next:'What will I change or keep?'}
  }
  const records=Object.values(db)
  const ordered=(a,b)=>a.date.localeCompare(b.date)||a.created.localeCompare(b.created)
  const historyFor=k=>records.filter(x=>x.kind==='checkin'&&x.parent===k).sort(ordered)
  const decision=x=>historyFor(x.id).at(-1)?.decision||'Keeping'
  const examples={
    discovery:{title:'Quiet mornings help me think',group:groups[0],context:'Before opening email, in a quiet room.',energy:'Reading gives me energy.',meaning:'I noticed this during my meeting-free mornings.'},
    practice:{title:'Morning reading',routine:'Read for 30 minutes after breakfast.',reason:'I carry the ideas into my day.',context:'Leave a book by the breakfast table.'},
    milestone:{title:'A different working week',previous:'Meetings filled every weekday.',different:'Wednesdays are open for learning and family.',meaning:'I can choose how to spend a full day.'}
  }
  const openRecord=x=>link('xpRecord',x.title,x.id)
  const related=k=>row(records.filter(x=>books[x.kind]&&x.refs.includes('experiment:'+k)).map(openRecord).join(''))
  function manual(){
    const kind=state.view==='xpWorks'?'discovery':state.view==='xpHabits'?'practice':'milestone'
    const [title,label]=books[kind],example=id==='example'
    cover(title,example?'Fictional example':kind==='milestone'?'Changes over time':'My personal operating manual')
    const items=records.filter(x=>x.kind===kind).sort(ordered).reverse()
    const head=example?demo():row(button('xpAdd','Add '+label,kind,true)+button(state.view,'Sample '+(kind==='milestone'?'transformation':label),'example'))
    if(kind==='milestone'){
      const events=example?[
        ['2024-01-10','Experiment','A meeting-free Wednesday'],
        ['2024-02-07','Discovery',examples.discovery.title],
        ['2024-03-06','Practice',examples.practice.title],
        ['2025-01-15','Milestone',examples.milestone.title]
      ]:records.filter(x=>books[x.kind]||x.kind==='checkin'||x.kind==='trial'&&x.start<=now)
        .map(x=>[x.start||x.date,x.kind==='trial'?'Experiment started':x.kind==='checkin'?'Practice review · '+x.decision:books[x.kind][1],
          x.kind==='checkin'?db[x.parent]?.title:x.title,x]).sort((a,b)=>a[0].localeCompare(b[0])||a[3].created.localeCompare(b[3].created))
      return wrap(head+note('Earliest first · Select an entry to revisit its sources.')+
        (events.length?'<div class="dr-path">'+events.map(([date,type,t,x])=>'<article><strong>'+esc(date)+' · '+esc(type)+'</strong>'+
          (x?link(x.kind==='trial'?'xpDetail':'xpRecord',t,x.parent||x.id):note(t))+
          (x?.kind==='milestone'?note(x.different||''):'')+'</article>').join('')+'</div>':note('Add a turning point or save an experiment, discovery or practice.'))+
        (example?answers({...examples.milestone,refs:[]},fields.milestone,new Map()):''))
    }
    if(example){
      const x=examples[kind]
      return wrap(head+box(x.title,note(x.group||'From a meeting-free morning'))+answers({...x,refs:[]},fields[kind],new Map())+
        (kind==='practice'?box('Practice review · Adjust',note('Read earlier on busy days.')):''))
    }
    if(kind==='discovery')return wrap(head+groups.map(g=>{
      const list=items.filter(x=>x.group===g)
      return list.length?box(g,list.map(openRecord).join('')):''
    }).join('')+(!items.length?box('Discover your patterns',note(groups.join(' · '))):''))
    return wrap(head+(items.map(x=>box(x.title,note(decision(x)+' · '+x.date)+note(x.routine||'')+
      row(link('xpRecord','View practice',x.id)+link('xpCheck','Review practice',x.id)))).join('')||
      note('Start with a practice you value or choose one from an experiment. Review it whenever your circumstances change.')))
  }
  function record(){
    const x=db[id]
    cover(x?.title||'Record unavailable',x?.date||'')
    if(!x||!books[x.kind])return wrap(note('Return to My Life Experiments.'))
    const reviews=historyFor(id),index=sources()
    return wrap(row(button('xpEdit','Edit '+books[x.kind][1],id)+
      (x.kind==='discovery'?button('xpKeep','Make a practice',id):x.kind==='practice'?button('xpCheck','Review practice',id):'')+
      (x.kind==='milestone'?'':button('xpMark','Add milestone',id)))+
      note([x.group,x.area,x.kind==='practice'?decision(x):''].filter(Boolean).join(' · '))+
      answers(x,fields[x.kind],index)+related(id)+reviews.map(r=>box(r.date+' · '+r.decision,answers(r,fields.checkin,index))).join(''))
  }
  const reviewTitle='Personal Transformation Review', boardTitle='Learning About Myself'
  const periods=['Monthly','Quarterly','Yearly']
  const promptsForReview={
    changed:'What have I changed about the way I live?',
    happier:'Which changes have made me happier?',
    learned:'What have I learned about myself?',
    assumptions:'Which assumptions turned out to be wrong?',
    habit:'What am I still doing out of habit?',
    released:'What have I gained by letting something go?',
    next:'What would I like to experiment with next?',
    becoming:'Am I becoming the person I want to be?'
  }
  const reviewId=p=>'transformation-'+p.kind+'-'+p.start
  function periodFor(key){
    const kind=key?.split('-')[1]
    return periods.includes(kind)?reviewPeriod(kind,key.slice(-10)):reviewPeriod('Monthly',now)
  }
  function transform(){
    const p=periodFor(id),key=reviewId(p),saved=db[key]
    cover(reviewTitle,p.label)
    const prev=adjacentReview(p,-1),next=adjacentReview(p,1)
    const controls=row(periods.map(kind=>button('xpPeriod',kind,reviewId(reviewPeriod(kind,p.start<=now&&now<=p.end?now:p.start)),kind===p.kind)).join(''))+
      row((prev?button('xpPeriod','Earlier',reviewId(reviewPeriod(p.kind,prev))):'')+
        '<strong>'+esc(p.label)+'</strong>'+(next&&next<=now?button('xpPeriod','Later',reviewId(reviewPeriod(p.kind,next))):''))
    const evidence=records.filter(x=>{
      if(x.kind==='trial')return x.start<=p.end&&(!x.end||x.end>=p.start)
      return x.date>=p.start&&x.date<=p.end
    }).sort((a,b)=>(a.start||a.date).localeCompare(b.start||b.date))
    const items=evidence.map(x=>{
      if(x.kind==='trial')return link('xpDetail','Experiment · '+x.title,x.id)
      if(x.kind==='observation')return link('xpObservation',x.date+' · '+(x.happened||x.learned||'Observation'),x.id)
      if(x.kind==='checkin')return link('xpRecord',x.date+' · '+x.decision+' · '+db[x.parent]?.title,x.parent)
      return books[x.kind]?openRecord(x):''
    }).join('')
    const history=records.filter(x=>x.kind==='transformation'&&x.id!==key).sort((a,b)=>b.id.slice(-10).localeCompare(a.id.slice(-10)))
    return wrap(controls+row(button('xpEdit',drafts['xp:'+key]?'Continue review':saved?'Edit review':'Write review',key,true)+button('xpBoard',boardTitle))+
      note('Choose any prompts. Your answers stay separate from your guided reflection.')+
      (items?'<details class="lc-box"><summary>Revisit this period</summary>'+items+'</details>':'')+
      Object.entries(promptsForReview).map(([k,q])=>box(q,saved?.[k]?'<p>'+esc(saved[k])+'</p>':'')).join('')+
      (history.length?box('Other saved reviews',history.map(x=>link('xpTransform',periodFor(x.id).label,x.id)).join('')):''))
  }
  function dashboard(full=false){
    const discoveries=records.filter(x=>x.kind==='discovery')
    const featured=discoveries.filter(x=>x.featured==='Yes').sort((a,b)=>a.id.localeCompare(b.id))
    const pick=featured.length?featured[Math.floor(Date.parse(now)/86400000)%featured.length]:null
    const practices=records.filter(x=>x.kind==='practice')
    const stats=[
      ['Active experiments',trials.filter(x=>x.stage==='Experimenting'&&(!x.end||x.end>=now)&&x.start<=now)],
      ['Ready to review',trials.filter(x=>x.stage==='Reviewing'||x.stage==='Experimenting'&&x.end&&x.end<now)],
      ['Personal discoveries',discoveries],
      ['Practices worth keeping',practices.filter(x=>!['Pause','Release'].includes(decision(x)))],
      ['Things I have released',[...trials.filter(x=>x.stage==='Released'),...practices.filter(x=>decision(x)==='Release')]]
    ]
    const idea=trials.find(x=>x.stage==='Idea')
    const last=records.filter(x=>x.kind==='transformation'&&x.next).sort((a,b)=>b.updated.localeCompare(a.updated))[0]
    const card=box('Something I have learned about myself',pick?openRecord(pick)+note(pick.context||''):
      note('Select “Feature on dashboard” when editing a discovery to include it in the daily rotation.'))
    const counts='<div class="dr-stats">'+stats.map(([name,list],i)=>btn('xpStats','<strong>'+list.length+'</strong>'+esc(name),'le-ghost xp-stat',String(i))).join('')+'</div>'
    const actions=row(button('xpTransform',reviewTitle)+button('xpHome',titles.xpHome))
    const next=box('Something to try next',last?link('xpTransform',last.next,last.id):idea?link('xpDetail',idea.title,idea.id):note('Save an experiment as an idea or name your next step in a review.'))
    if(!full)return '<section class="lc-box pv-summary">'+link('xpBoard',boardTitle)+counts+card+next+actions+'</section>'
    const group=stats[state.ref]
    cover(group?group[0]:boardTitle,group?boardTitle:'Experiments, discoveries and practices')
    if(group)return wrap(row(button('xpBoard',boardTitle))+(group[1].map(x=>x.kind==='trial'?link('xpDetail',x.title,x.id):openRecord(x)).join('')||note('No matching records yet.')))
    return wrap(actions+counts+card+next+row(button('xpWorks',books.discovery[0])+button('xpHabits',books.practice[0])+button('xpPath',books.milestone[0])))
  }
  function manualFields(x){
    const review=x.kind==='checkin'
    return (review?pick('decision','My decision',x.decision,decisions):field('title',books[x.kind][2],x.title,'text'))+
      field('date',review?'Review date':'Date',x.date,'date')+
      (review?'':pick('area','Life area',x.area,['',...window.orderLifeAreas(new Set([...areas,x.area].filter(Boolean)))]))+
      (x.kind==='discovery'?pick('group','Collection',x.group,groups)+pick('featured','Feature on dashboard',x.featured,['No','Yes']):'')+
      Object.entries(fields[x.kind]).map(([k,t])=>field(k,t,x[k])).join('')+
      '<h3>Optional connections</h3>'+note('Select sources to revisit. Linking does not edit a plan, commitment or memory.')+
      field('query','Find experiments, observations, decisions, lessons or plans','','search')+'<div id="xp-options">'+choices()+'</div>'
  }
  function sources(){
    const m=new Map()
    if(fields[state.work?.kind]||state.view==='xpRecord'){
      for(const x of records){
        if(x.id===id)continue
        const key='experiment:'+x.id
        if(x.kind==='trial')m.set(key,['xpDetail','Experiment · '+x.title,x.id])
        if(x.kind==='observation')m.set(key,['xpObservation','Observation · '+x.date+' · '+(x.happened||x.learned||db[x.parent]?.title||'').slice(0,80),x.id])
        if(x.kind==='compare')m.set(key,['xpCompare','Comparison · '+db[x.parent]?.title,x.parent])
        if(books[x.kind])m.set(key,['xpRecord',books[x.kind][1]+' · '+x.title,x.id])
      }
      m.set('ideal',['rhIdeal','My Ideal Week',''])
      m.set('meaning',['wbMeaning','Meaningful Time',''])
      m.set('weekly',['fwOpen','Weekly Focus','fwWeek:'+now])
      m.set('plans',['commitments','Personal Commitments',''])
      m.set('vision',['vision','Life Vision & Goals',''])
    }
    for(const [group,items] of Object.entries(planningSources()))for(const s of items)m.set(s.key,[s.action,group+' · '+s.title,s.ref])
    for(const x of Object.values(data.dreams||{}))m.set('dream:'+x.id,['drDetail','Dream · '+x.title,x.id])
    for(const s of stories)m.set('story:'+s.id,['read',s.date+' · '+(s.raw.decision?'Decision · ':'')+(s.lesson?'Lesson · ':'')+s.title+(s.raw.appleResources?.length?' · Media':''),s.id])
    for(const [key,x] of Object.entries(data.reflections||{}))if(typeof x==='string'&&x.trim())m.set('review:'+key,['xpReview','Reflection · '+key,key])
    return m
  }
  function answers(x,labels,index){
    return Object.entries(labels).map(([k,t])=>x[k]?box(t,'<p>'+esc(x[k])+'</p>'):'').join('')+
      row(x.refs.map(k=>index.has(k)?link(...index.get(k)):note('Linked source unavailable')).join(''))
  }
  function home(){
    cover(titles.xpHome,'Try a change at your own pace')
    return wrap(row(button('xpTransform',reviewTitle)+button('xpBoard',boardTitle))+row(button('xpNew','New experiment','',true)+button('xpDetail','Sample experiment','sample'))+nav('')+
      row(button('xpWorks',books.discovery[0])+button('xpHabits',books.practice[0])+button('xpPath',books.milestone[0]))+
      Object.entries(drafts).filter(([k])=>k.startsWith('xp:')).map(([k,d])=>link('xpEdit','Continue draft · '+(d.fields.title||d.fields.date||'Experiment'),k.slice(3))).join('')+
      (trials.map(x=>box(x.title,note(summary(x))+link('xpDetail','View experiment',x.id))).join('')||
      box('What would you like to try?',note('A walk after dinner, morning reading or a different work schedule. No ratings required.'))))
  }
  function detail(){
    cover(trial?.title||'Experiment unavailable',trial?summary(trial):'')
    return wrap(!trial?'':(id==='sample'?demo():button('xpEdit','Edit experiment',id,true))+nav(id)+(id==='sample'?'':row(button('xpLearn','Record discovery',id)+button('xpKeep','Make a practice',id)+button('xpMark','Add milestone',id))+related(id))+answers(trial,prompts,sources()))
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
      list.map(x=>box(x.date,answers(x,questions,index)+(fictional?'':row(link('xpEdit','Edit observation',x.id)+link('xpLearn','Record discovery',x.id))+related(x.id)))).join(''))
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
    cover(x.kind==='transformation'?reviewTitle:fields[x.kind]?(books[x.kind]?.[0]||'Review practice'):compare?titles.xpCompare:obs?'Observation':state.base?'Edit experiment':'New experiment',x.kind==='transformation'?periodFor(x.id).label:db[x.parent]?.title||titles.xpHome)
    const save=button('xpSave','Save','',true)
    return wrap('<div class="le-form" id="xp-fields">'+row(save+button('xpDiscard','Discard draft'))+'<p role="status" id="xp-status"></p>'+
      (x.kind==='transformation'?note('All prompts are optional. Save at least one answer.')+Object.entries(promptsForReview).map(([k,t])=>field(k,t,x[k])).join(''):fields[x.kind]?manualFields(x):compare?dimensions.map((t,i)=>box(t,'<div class="xp-pair">'+field('before'+i,'Before',x['before'+i])+field('after'+i,'After',x['after'+i])+'</div>')).join(''):
      (obs?field('date','Observation date',x.date,'date'):
        field('title','What would I like to try?',x.title,'text')+pick('stage','Stage',x.stage,stages)+pick('area','Life area',x.area,['',...window.orderLifeAreas(new Set([...areas,x.area].filter(Boolean)))])+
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
    if(a==='xpPeriod'){state.ref=v;return render()}
    if(a==='xpMore'){state.limit=(state.limit||15)+15;return options()}
    const adding={xpLearn:'discovery',xpKeep:'practice',xpMark:'milestone',xpCheck:'checkin',xpAdd:v}[a]
    if(adding||['xpNew','xpNote','xpEdit'].includes(a)){
      const key=adding?planId(adding):a==='xpNew'?planId('trial'):a==='xpNote'?planId('observation'):v
      const draft=drafts['xp:'+key],base=draft?draft.base:db[key]||null
      const kind=key.split('-')[0]
      change('xpEditor',key)
      const next=getState()
      next.base=base
      next.work=JSON.parse(JSON.stringify(draft?.fields||base||{id:key,kind,refs:[],created:new Date().toISOString(),
        ...(kind==='transformation'?{title:periodFor(key).label}:fields[kind]?{date:now,...(kind==='checkin'?{parent:v}:adding&&a!=='xpAdd'?{refs:['experiment:'+v],area:db[v]?.area||''}:{})}:kind==='trial'?{stage:'Idea',start:now}:kind==='compare'?{parent:key.slice(8)}:{parent:v,date:now})}))
    }else if(a==='xpSave'||a==='xpDiscard'){
      const x=state.work
      if(a==='xpSave'){
        read()
        const fail=t=>{const el=root().querySelector('#xp-status');el.textContent=t;el.scrollIntoView({block:'nearest'})}
        if(x.kind==='transformation'&&!Object.keys(promptsForReview).some(k=>x[k]))return fail('Write at least one answer before saving.')
        if(fields[x.kind]&&(!Journal.validDate(x.date)||x.date>now||(x.kind!=='checkin'&&!x.title)))return fail('Use a date through today and give your entry a title.')
        if(x.kind==='checkin'&&!x.meaning&&!x.next)return fail('Add a review note or next step.')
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
      const view=x.kind==='transformation'?'xpTransform':fields[x.kind]?'xpRecord':x.kind==='trial'?'xpDetail':x.kind==='compare'?'xpCompare':'xpJournal', ref=x.parent||id
      if(a==='xpSave'&&view==='xpTransform'&&getState().view===view)getState().ref=id
      else if(a==='xpSave'&&(getState().view!==view||getState().ref!==ref))change(view,ref)
    }else change(a,v)
    render()
  }
  function reflection(){cover('Linked reflection',id);return wrap(note(data.reflections?.[id]||'Reflection unavailable'))}
  function observation(){
    const x=db[id]
    cover('Observation',x?.date||'')
    return wrap(x?answers(x,questions,sources())+link('xpJournal','Original experiment journal',x.parent):note('Observation unavailable'))
  }
  const page=()=>({xpTransform:transform,xpBoard:()=>dashboard(true),xpStats:()=>dashboard(true),xpWorks:manual,xpHabits:manual,xpPath:manual,xpRecord:record,xpObservation:observation,xpHome:home,xpCompare:section,xpJournal:section,xpDetail:detail,xpReview:reflection,xpEditor:editor})[state.view]()
  return {page,act,input,dashboard}
}

;
'use strict'
// Each dream owns its writing and dated history. Resolve links against visible records.
window.LifeDreams=function({planningSources,browser,state,getState,data,stories,people,areas,now,planId,esc,btn,link,cover,mediaGrid,mapResource,
  drafts,persistDrafts,change,undo,render,savePlanEdit,notify}){
  const db=data.dreams||{}, id=state.ref, draftKey='dream:'+id
  const stages=['Dreaming','Exploring','Planning','Scheduled','Experienced','Reflected upon','No longer interested']
  const categories=['Travel','Family','Adventure','Learning','Health','Personal growth','Contribution','Relationships','Creativity','Simple pleasures','Other']
  const periods=['Someday','This year','Next three years','Before retirement','During retirement','Custom milestone']
  const prompts={enjoy:'Experiences everyone would enjoy',favorite:'Favorite experiences',reflection:'Personal reflections',why:'Why does this matter to me?',companions:'Who would I like to share it with?',timing:'Preferred season or time period',
    cost:'Estimated cost and currency',time:'Time needed',inspiration:'Inspiration and links',steps:'Preparation and notes',
    ability:'Does it depend on my physical abilities?',opportunity:'Is there a special opportunity?',regret:'What would I regret missing?'}
  const sample={id:'sample',title:'See the Northern Lights',category:'Adventure',stage:'Planning',first:'2024-02-18',period:'Before retirement',
    why:'Share a winter night under the stars with family.',timing:'A clear winter evening',time:'One week',refs:[],
    history:[{date:'2025-01-11',stage:'Exploring',note:'Compare Iceland and Norway.'},{date:'2026-03-02',stage:'Planning',note:'Choose a quiet place away from city lights.'}]}
  const get=k=>k==='demo'?demo:k==='sample'?sample:db[k]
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
  const labels=['Visited','Want to visit','Planning','Revisit']
  const collections=['Spouse','Children','Parents','Future grandchildren','Friends','Family traditions','Repeat together','Other']
  const family=x=>x.family==='Yes'
  const companions=x=>normalize(x.refs).filter(r=>r.startsWith('p:')).map(r=>r.slice(2))
  const demo={...sample,title:'A family journey through Italy',collection:'Children',family:'Yes',companions:'Alex and Mei',timing:'Spring',enjoy:'Sketch fountains and try a cooking class.',steps:'Choose a route together.',why:'Make time for family.',cost:'€3,000',planner:'Italy 2027',places:[
    {place:'Rome',country:'Italy',city:'Rome',region:'Lazio',lat:'41.9',lon:'12.5',status:'Planning'}]}
  const placeName=p=>[...new Set([p.place,p.city,p.region,p.country].filter(Boolean))].join(' · ')
  const coords=p=>String(p.lat??'').trim()!==''&&String(p.lon??'').trim()!==''&&Math.abs(+p.lat)<=90&&Math.abs(+p.lon)<=180
  function places(){
    const result=new Map()
    function add(p,x,s){
      if(!placeName(p)&&!coords(p))return
      const key=JSON.stringify([p.status,coords(p)?[+p.lat,+p.lon]:placeName(p)])
      if(!result.has(key))result.set(key,{...p,dreams:new Set(),stories:new Set()})
      const item=result.get(key)
      for(const k of ['country','region','city','place'])if(!item[k])item[k]=p[k]
      if(x)item.dreams.add(x)
      if(s)item.stories.add(s)
    }
    for(const x of all)for(const p of x.places||[])add(p,x)
    for(const s of stories)for(const p of Array.isArray(s.raw.appleJournalLocations)?s.raw.appleJournalLocations:[]){
      if(!p)continue
      add({place:p.placeName,city:p.city,region:p.state||p.administrativeArea,country:p.country,lat:p.latitude,lon:p.longitude,status:'Visited'},null,s)
    }
    return [...result.values()].map((p,i)=>({...p,key:String(i),title:placeName(p)||[p.lat,p.lon].join(', ')}))
  }
  function mapPage(){
    const points=places(), level=state.level||'Destination', part={Country:'country',State:'region',City:'city'}[level]
    cover('My Travel & Adventure Map','Places in your journal and dreams')
    const filtered=points.filter(p=>!state.kind||p.status===state.kind)
    const marked=filtered.filter(coords)
    // Natural Earth 1:110m land, public domain. Equirectangular projection, stored locally.
    const land='M120.4,170 120.1,170.5 119.8,171 117.7,170.9 115.5,170.9 114.3,170.6 114.3,170.5 113.7,170.3 116,170.3 118.1,170.4 118.9,170 119.4,169.6ZM20.8,169.5 18.9,169.6 17.6,169.3 17,168.9 16.9,168.9 16.3,168.6 16.9,168.2 18.8,168.4 19.8,168.7 20.5,169ZM134.8,168 136.1,168.5 136.5,169.1 136.6,169.5 136.7,170 135.1,170.3 133.5,170.6 131.6,170.8 129.5,171 127.1,171 125.8,170.6 126,170.2 128.1,169.9 129,169.6 129.6,169.2 130.1,168.8 130.7,168.5 131.3,168 131.8,168 133.3,167.8ZM58.8,163.5 60.1,163.7 61.3,163.5 60.7,163.8 59.8,164.1 58.4,164 57.4,163.7 57.6,163.3ZM54.4,163.5 56,163.9 55.4,163.8 54.1,163.7 52.7,163.5 53.4,163.2ZM81,161.9 82.1,162.1 83.2,162 83.8,162.5 83,162.4 81.8,162.5 80.6,162.4 79.2,162.5 78.2,162.3 77.7,161.9 78.3,161.7 79.6,161.9ZM111.5,161 111.7,161.4 111.5,161.8 111.2,162.2 110,162.3 108.9,162.5 107.6,162.5 108.1,162.1 106.9,162.2 105.8,162.4 105,162.1 105,161.7 106.1,161.3 106.8,161.2 107.9,161.2 108.2,160.7 108.3,160.3 108.3,159.5 108.8,159 109.7,158.9 110.3,159.3 110.5,159.6 110.9,160.1 111.3,160.5ZM121.4,154.2 121,154.4 120.2,154.2 119.4,154.3 118.7,154.5 118,154.8 117.5,155.1 117.4,155.5 117.4,155.9 117.9,156.2 117.2,156.4 116.3,156.5 115.7,156.8 115.1,157.2 114.5,157.6 114.3,158 114.7,158.4 115.2,158.7 116,158.9 116.8,159.2 117.2,159.6 117.4,160 117.7,160.4 118.2,160.7 118.5,161.1 118.6,162 118.9,162.4 119,162.8 119.3,163.2 119.2,163.7 118.6,164.1 118,164.4 116.7,164.6 116.3,164.9 115.6,165.3 114.1,165.6 112.8,165.8 111.6,166 110.2,166.2 109.4,166.6 107.8,166.7 106,166.6 104.4,166.7 102.8,166.7 103.1,167.1 104.6,167.3 105.7,167.6 106.3,167.9 105.2,168.2 103.5,168.1 102.1,168.4 102,168.8 102,169.2 103.2,169.5 103.4,169.9 104.6,170.3 106.8,170.4 108.6,170.7 110,171 111.8,171.3 114.3,171.5 116.7,171.7 118.4,172 120.3,172.4 121.3,172.8 121.8,173.2 123,172.9 124.6,172.6 126.4,172.3 128.5,172 130.2,171.7 132.7,171.7 135.2,171.8 137.2,172.1 137.8,171.7 139.2,171.4 141.8,171.3 143.7,171.1 145.6,170.9 147.7,170.8 149.9,170.6 151.5,170.3 150.7,170 150.3,169.6 150.3,169.3 148.4,169.3 146.3,169.5 144.4,169.5 144.1,169.1 144.2,168.3 144.7,168.1 146.1,167.9 147.8,167.7 149,167.4 150.2,167.1 151.1,166.7 152.5,166.5 153.8,166.4 154.5,166.3 156.1,166.2 157.5,166.1 158.8,165.9 160,165.7 161.1,165.4 162.5,165.1 163.4,164.8 164.3,164.5 164.6,164.1 163.5,163.9 163.9,163.5 164.6,163.1 165.6,163 166.7,162.7 167.7,162.4 168.5,162 169,161.5 169.7,161.3 170.9,161.3 171.4,161.7 172.6,161.7 172.6,161.3 173.1,160.9 174.2,161 174.5,161.4 175.7,161.5 177,161.3 178.2,161.2 179.3,161.2 179.8,161.6 180.9,161.3 181.9,161.1 183,161 184.1,160.9 185.2,160.6 186.3,160.5 187.1,160.2 187.7,159.9 188.5,160.1 189.5,160 190.2,160.5 190.8,160.8 192,160.6 192.4,160.2 193.4,160 194.7,160 195.1,160.4 195.9,160 197,159.9 198.2,159.9 199.3,159.9 200.4,160 201.5,160.1 201.9,160.4 202.6,160.7 203.7,160.5 204.8,160.5 206,160.5 207.1,160.5 208.1,160.3 209.2,160.2 210,159.9 211,159.8 212,159.7 212.8,159.4 213.3,158.8 213.9,158.5 214.9,158.7 215.3,159 216.2,159.2 217.2,159.2 217.9,159.5 218.6,159.8 219.7,159.5 220,159.1 220.9,158.9 222,158.6 222.9,158.5 224.1,158.3 224.9,158.1 225.7,157.8 226.5,157.6 227.4,157.7 228.3,157.4 229,157.1 229.9,157.1 230.8,156.9 230.9,156.5 231.8,156.2 232.6,156.1 233.6,155.9 234.5,155.8 235.4,155.9 236.4,156 237.2,156.2 237.3,156.7 238.1,157 238.7,157.3 239.9,157.4 240.6,157.7 241.4,158 242.4,158 243.2,157.8 244.1,157.4 245,157.6 246,157.7 246.9,157.9 247.9,157.9 248.9,157.9 249.7,159 249.7,159.2 249.6,159.7 248.6,159.9 247.8,160.3 247.9,160.7 249.1,160.7 248.9,161.1 248.4,161.4 247.9,161.9 248.7,162.2 249.9,162.3 251,162.1 251.6,161.7 251.9,161.3 252.5,161 253.1,160.7 253.3,160.4 253.9,159.9 254.5,159.8 255.6,159.7 256.6,159.6 257.6,159.5 258.1,159.1 258.4,158.7 259.1,158.3 260.1,158.1 260.9,157.9 261.5,157.5 262.1,157.4 262.8,157.2 263.8,157.3 264.7,157.2 265.7,157.1 266.8,157.2 267.5,156.9 268,156.2 268.4,156.5 268.8,157 269.7,157.2 270.6,157.2 271.6,157.1 272.6,157.2 273.5,157.2 274.2,157.1 275,157.2 275.8,157.4 276.7,157.2 277.8,157.2 278.7,157.1 279.7,157.2 280.4,156.9 280.9,156.6 281.6,156.3 282.8,155.6 283.5,155.7 284.2,156 284.9,156.3 286.2,156.9 287.2,157 288.1,157 289.2,156.8 290.2,156.7 291.1,156.4 291.7,156.1 292.9,156.1 293.6,155.9 294.4,156.1 294.9,156.4 295.6,156.7 296.7,156.7 297.4,156.9 298.6,157.2 299.8,157.3 300.9,157.2 301.7,156.9 302.3,156.6 303.2,156.5 304.1,156.6 305.2,156.7 306.1,156.6 307,156.6 307.9,156.7 308.8,156.8 309.7,156.6 310.8,156.4 311.8,156.4 312.9,156.4 313.9,156.3 314.8,156.2 315,155.7 315.1,155.3 315.7,155.6 315.9,156 316.2,156.4 316.6,156.8 317.5,157 318.6,156.9 319.9,156.9 320.8,156.8 322.1,156.8 323.1,156.8 324.4,156.8 325.5,156.9 326.2,157.2 326,157.6 326.6,157.9 327.7,158.1 328.8,158.4 330.1,158.6 331.5,158.7 332.5,158.9 333.6,158.9 334.3,158.6 335.2,158.8 335.9,159.1 336.8,159.4 338,159.5 339.2,159.6 339.7,160 340.8,160.2 341.6,160.6 342.7,160.7 343.8,160.7 344.9,160.8 346.1,160.8 347.3,160.8 348.4,161 349.5,161.2 350.5,161.4 351.2,161.7 351.1,162.1 350.6,162.4 350.1,162.9 349.8,163.2 349.3,163.7 348,163.8 347.4,164.2 346.1,164.4 345.6,164.8 345,165.1 344.2,165.5 343.8,165.9 343.6,166.2 343.5,166.7 343.5,167.1 344.1,167.5 344.3,167.8 344.7,168.2 346.6,168.3 347,168.8 345.2,168.9 343.7,169.1 341.8,169.2 340.9,169.7 340.7,170.2 340.3,170.6 339.8,170.9 341.1,171.3 341.6,171.7 342.5,172.1 343.7,172.4 345.1,172.7 346.6,173 348.9,173.3 349.4,173.8 352.3,174 352.5,174.1 353.2,174.4 356,174.2 358.3,174.5 360,174.7 360,180 0,180 0,174.7 0.1,174.7 0.9,174.1 2.7,174.5 2.9,174.4 3.1,174.3 3.5,174.2 3.8,174.1 3.9,174.1 4.1,174.1 4.2,174.1 5.6,174.5 6.9,174.1 7.1,174.1 10,173.9 11,174.1 11.5,174.2 13,174.6 15.8,174.8 18.1,175.1 21.9,175.4 24.8,175.1 29.1,175.3 31.5,175.6 34.1,175.3 36.9,175 37.1,174.6 33.2,174.5 29.9,174.3 29.1,173.9 26.4,173.7 26.6,173.2 27,172.8 27.3,172.5 27.1,172 25.5,171.8 24.7,171.4 23.2,171.1 25.6,171.2 27.9,171 29.4,171.3 31.1,171 32.8,170.7 33.6,170.3 33.2,169.9 31.9,169.7 30.5,169.4 28.4,169.3 26.6,169.2 24.7,169.1 24,168.7 22.7,168.4 21.9,168 21.6,166.9 22.1,167 23,167.3 24.7,167.2 26.3,167.1 27.1,167.5 28.7,167.4 30,167.2 31.3,166.9 32.4,166.6 33.9,166.5 33.9,166.1 33.5,165.7 33.8,165.4 35.1,165.2 35.7,165.5 37.2,165.3 38.4,165.1 39.8,165.1 41.1,165 42.5,164.7 43.6,164.5 44.8,164.3 45.6,164.4 46.3,164.4 47.7,164.3 49.1,164.5 50.4,164.5 51.8,164.3 53.1,164.4 54.6,164.5 56,164.5 57.4,164.5 58.9,164.5 60.3,164.5 61.3,164.2 62.5,164 63.8,164.2 65,164.1 66.1,163.7 66.7,164 67.1,164.4 67.7,164.7 68.7,164.4 69.9,164.8 71.3,164.9 72.4,165.2 73.9,165.1 75.1,164.9 76.6,165 78,165.1 79.4,165.3 79.9,164.9 79.2,164.5 78.7,164.2 77.5,164.1 76.9,163.7 76.7,163.4 76.3,162.6 77.1,162.8 78.4,162.8 79.7,162.8 80.9,162.9 81.9,163.2 82.3,163.6 83.7,163.6 85,163.5 86.3,163.3 87.6,163.2 88.6,163.4 89.9,163.3 90.8,162.6 91.6,163 92.7,163.2 94,163.1 94.8,163.5 96.1,163.5 97.3,163.6 98.5,163.9 99.3,163.5 99.7,163.1 100.7,163.5 102.1,163.4 103.1,163.6 103.8,164 105.1,163.9 106.1,163.7 107.2,163.4 108.4,163.3 109.8,163.1 111.1,163 112,162.8 112.6,162.5 112.9,162 112.7,161.6 112.4,161.2 112.1,160.9 111.8,160.5 111.5,160.1 111.5,159.7 111.6,159.3 112,159 112.4,158.5 112.6,158.1 112.4,157.7 112.3,157.3 112.7,156.9 113.3,156.6 113.9,156.2 114.6,155.9 115.4,155.6 115.8,155.2 116.4,154.9 117,154.6 118,154.6 118.6,154.3 119.3,154.1 120.1,154 120.8,153.7 121.4,153.4 122.2,153.3 122.8,153.5 122.4,153.9ZM112.2,143.8 113.5,144.4 115,144.7 114.5,145.2 113.5,145.2 113,144.9 112.7,145.3 111.9,145.6 110.8,145.5 110,145.2 109,145.1 107.7,144.5 106.7,144 105.3,142.8 106.2,143 107.6,143.7 108.9,144.1 109.4,143.6 109.7,142.9 110.7,142.5 111.4,142.6 111.8,143.1ZM121.5,141.1 122.2,141.6 122,141.9 120.6,142.2 120.2,141.8 119.3,142.3 118.8,141.8 120,141.2 120.8,141.5ZM250.3,139.7 248.7,139.8 248.7,139.2 248.9,138.8 248.9,138.6 249.6,138.9 250.5,139.1 250.6,139.3ZM325.4,130.8 326.4,131.1 326.9,131 327.7,130.8 328.3,130.9 328.4,132.1 328,132.4 327.9,133.2 327.6,132.9 326.9,133.6 326.7,133.6 326,133.5 325.4,132.7 325.3,132 324.7,131.2 324.7,130.7ZM353,130.9 353.2,131.3 354,130.9 354.2,131.3 354.2,131.8 353.9,132.2 353.2,133 352.7,133.4 353.1,133.9 352.3,133.9 351.5,134.2 351.2,134.9 350.6,135.9 349.8,136.4 349.3,136.6 348.4,136.6 347.8,136.3 346.7,136.2 346.5,135.9 347,135.1 348.3,134.1 348.9,133.9 349.7,133.6 350.5,133 351.1,132.5 351.6,131.8 351.9,131.5 352.1,131 352.8,130.5ZM354.6,126.2 355.3,127.2 355.4,126.5 355.8,126.8 356,127.6 356.8,127.9 357.4,128 358,127.6 358.5,127.7 358.3,128.6 358,129.2 357.2,129.1 356.9,129.4 357,129.9 356.9,130.1 356.5,130.6 356,131.3 355.2,131.7 355.1,131.4 354.7,131.3 355.2,130.5 354.9,129.9 353.8,129.5 353.9,129.1 354.6,128.8 354.7,128 354.7,127.4 354.3,126.7 354.3,126.5 353.8,126.1 353.1,125.2 352.6,124.5 353,124.5 353.6,125 354.3,125.3ZM347.1,112.2 346.7,112.4 346.2,112.1 345.5,111.7 344.8,111.1 344.2,110.4 344,110.1 344.5,110.1 345,110.5 345.5,110.8 345.8,111.1 346.6,111.7ZM358.4,107.3 358.7,107.6 358.6,108.2 357.9,108.3 357.4,108.2 357.3,107.7 357.7,107.4 358.1,107.5ZM359.4,106.8 358.7,107 358.6,106.6 359.1,106.4 359.4,106.4 360,106.1 360,106.6ZM0.1,106.5 0,106.6 0,106.1 0.2,106ZM347.8,106.5 347.5,106.6 347.2,106.2 347.2,105.9ZM347.1,104.9 347.3,105.7 347,105.6 346.8,105.7 346.6,105.4 346.6,104.6ZM230.1,103.6 230.2,104.8 230.5,105.2 230.4,105.7 230.2,106 229.9,105.4 229.7,105.7 229.9,106.5 229.8,106.9 229.5,107.1 229.4,108 229,109.1 228.5,110.5 227.9,112.4 227.5,113.8 227.1,114.9 226.3,115.2 225.4,115.6 224.8,115.3 224,115 223.8,114.5 223.7,113.6 223.3,112.8 223.3,112.1 223.4,111.3 223.9,111.2 223.9,110.8 224.4,110.1 224.5,109.4 224.2,109 224,108.3 224,107.4 224.3,106.9 224.4,106.2 224.9,106.2 225.5,106 225.9,105.8 226.3,105.8 226.9,105.2 227.7,104.6 228,104.1 227.9,103.7 228.3,103.8 228.8,103.1 228.9,102.5 229.2,102 229.5,102.5 229.8,102.9ZM323.6,103.8 323.9,104.5 324.6,104.2 324.9,104.6 325.4,105 325.3,105.4 325.5,106.3 325.6,106.8 325.9,106.9 326.2,107.8 326.1,108.3 326.4,109 327.5,109.5 328.2,110 328.8,110.4 328.7,110.6 329.3,111.3 329.7,112.3 330.1,112.1 330.5,112.6 330.7,112.4 330.9,113.5 331.6,114.1 332.1,114.5 332.9,115.3 333.1,116.1 333.2,116.6 333.1,117.3 333.6,118.1 333.5,119 333.3,119.5 333.1,120.4 333.1,120.9 332.9,121.6 332.5,122.6 331.7,123 331.3,123.8 331,124.3 330.7,125.2 330.3,125.7 330.1,126.4 329.9,127.1 330,127.4 329.4,127.8 328.3,127.8 327.4,128.2 326.9,128.6 326.3,129 325.5,128.6 324.9,128.4 325,127.9 324.5,128.1 323.6,128.8 322.7,128.5 322.2,128.4 321.6,128.3 320.6,128 320,127.4 319.8,126.6 319.6,126.1 319.1,125.7 318.1,125.6 318.4,125.1 318.2,124.4 317.7,125.1 316.8,125.3 317.4,124.7 317.5,124.1 317.9,123.6 317.8,122.9 317,123.8 316.4,124.1 316,124.9 315.2,124.5 315.2,123.9 314.6,123.2 314.1,122.8 314.3,122.6 313,122 312.3,122 311.3,121.5 309.5,121.6 308.2,121.9 307.1,122.3 306.1,122.2 305.1,122.7 304.2,123 304,123.5 303.7,123.9 302.8,123.9 302.2,124 301.3,123.8 300.6,123.9 299.9,124 299.3,124.5 299,124.5 298.5,124.7 298,125.1 297.3,125 296.6,125 295.6,124.4 295,124.2 295,123.6 295.5,123.5 295.7,123.3 295.7,122.9 295.8,122.2 295.7,121.6 295.2,120.6 295,120 295,119.5 294.6,118.8 294.6,118.5 294.2,118.1 294,117.3 293.5,116.5 293.3,116.1 293.8,116.5 293.4,115.6 293.9,115.9 294.2,116.3 294.2,115.8 293.7,115 293.6,114.7 293.4,114.4 293.5,113.8 293.7,113.6 293.8,113.1 293.7,112.5 294.1,111.8 294.2,112.5 294.6,111.8 295.5,111.5 295.9,111.1 296.7,110.7 297.2,110.6 297.4,110.7 298.2,110.4 298.8,110.3 299,110 299.3,110 299.8,110 300.9,109.7 301.4,109.2 301.7,108.7 302.2,108.2 302.3,107.8 302.3,107.3 303,106.4 303.4,107.3 303.9,107.1 303.5,106.6 303.8,106.1 304.3,106.3 304.4,105.6 304.9,105.1 305.2,104.7 305.7,104.5 305.7,104.2 306.1,104.3 306.1,104.1 306.6,104 307.1,103.8 307.8,104.3 308.4,104.9 309,104.9 309.6,105 309.4,104.4 309.9,103.6 310.3,103.4 310.2,103.1 310.6,102.5 311.2,102.2 311.7,102.3 312.6,102.1 312.6,101.6 311.8,101.3 312.4,101.1 313,101.4 313.6,101.8 314.4,102 314.7,101.9 315.3,102.2 315.9,102 316.3,102 316.5,101.9 317,102.4 316.7,102.9 316.3,103.3 316,103.3 316.1,103.7 315.8,104.2 315.4,104.7 315.5,105 316.3,105.6 317.1,105.9 317.6,106.2 318.3,106.8 318.6,106.8 319.1,107.1 319.3,107.4 320.2,107.7 320.9,107.4 321.1,106.8 321.3,106.4 321.4,105.8 321.7,105 321.6,104.6 321.6,104.3 321.5,103.7 321.7,102.9 321.8,102.7 321.7,102.4 321.9,101.9 322.1,101.3 322.1,101 322.5,100.7 322.8,101.2 322.9,101.8 323.1,101.9 323.2,102.3 323.5,102.8 323.6,103.4ZM342.1,100.5 342.4,100.8 341.7,100.8 341.3,100.2 341.9,100.4ZM300.7,100.2 300.3,100.3 299,99.6 299.9,99.4 300.4,99.7 300.8,100ZM340.9,99.9 340.5,99.9 339.8,99.8 339.6,99.6 339.7,99.2 340.4,99.4 340.7,99.6ZM341.7,99.6 341.5,99.8 340.8,98.9 340.6,98.3 340.9,98.3 341.3,99.1ZM304.4,100.1 303.6,100.4 303.5,100.2 303.6,99.9 304,99.3 305,98.9 305.1,98.7 305.9,98.4 306.6,98.4 307,98.3 307.3,98.4 307,98.7 305.9,99.1 305.1,99.4ZM297.9,98.1 298.3,98.4 298.9,98.3 299.1,98.7 298,98.9 297.3,99 296.7,99 297.1,98.5 297.6,98.4ZM302.9,98.1 302.8,98.6 301.3,98.9 299.9,98.8 299.9,98.4 300.7,98.2 301.3,98.5 302,98.5ZM339.9,98.3 339.9,98.5 339.1,98.1 338.6,97.8 338.2,97.4 338.4,97.3 338.8,97.6 339.6,98ZM337.5,97.3 337.3,97.4 336.9,97.2 336.5,96.8 336.5,96.6 337.1,97ZM288.6,96.8 290.5,96.9 290.8,96.5 292.6,96.9 293,97.6 294.5,97.8 295.7,98.4 294.6,98.8 293.5,98.3 292.6,98.4 291.5,98.3 290.6,98.1 289.4,97.7 288.7,97.6 288.3,97.8 286.5,97.4 286.3,96.9 285.4,96.9 286.1,95.9 287.3,96 288.1,96.3 288.5,96.4ZM314.7,96.2 314.2,96.9 314.1,96.1 314.3,95.8 314.5,95.4 314.7,95.7ZM335.9,96.8 335.6,96.9 335.2,96.5 334.7,95.9 334.5,95.1 334.7,95 334.8,95.3 335.1,95.6 335.5,96.2 336,96.5ZM332,95.5 331.5,95.6 331.3,95.8 330.8,96.1 330.2,96.3 329.7,96.3 328.9,96 328.3,95.7 328.4,95.4 329.3,95.6 329.8,95.5 330,95 330.1,95 330.2,95.5 330.8,95.5 331.1,95.1 331.6,94.8 331.5,94.2 332.1,94.1 332.3,94.3 332.3,94.9ZM307.2,93.5 306.9,93.8 306.2,93.6 306,93.2 307,93.1ZM310.5,93.1 310.8,93.9 310,93.4 309.2,93.4 308.6,93.4 307.9,93.4 308.1,92.8 309.4,92.8ZM333.1,94.5 332.8,94.8 332.6,94.2 332.4,93.8 332,93.5 331.4,93 330.7,92.7 330.9,92.5 331.5,92.8 331.8,93 332.2,93.2 332.6,93.7 333,94ZM314.1,91.2 314.4,92.8 315.5,93.4 316.3,92.3 317.4,91.7 318.3,91.7 319.2,92.1 319.9,92.4 321,92.6 322.7,93.3 324.6,93.9 325.3,94.4 325.8,94.9 326,95.5 327.6,96.1 327.9,96.6 327,96.7 327.2,97.4 328.1,98 328.7,99.1 329.3,99.1 329.3,99.5 330,99.7 329.7,99.9 330.8,100.3 330.7,100.6 330,100.7 329.8,100.4 328.9,100.3 327.9,100.1 327.1,99.5 326.6,98.9 326,98.1 324.7,97.6 323.9,97.9 323.3,98.2 323.4,99 322.6,99.3 322.1,99.2 321,99.1 320.1,98.3 319.1,98.1 318.9,98.4 317.6,98.4 318,97.6 318.7,97.3 318.4,96.2 317.9,95.4 316,94.5 315.2,94.5 313.7,93.5 313.4,94 313,94.1 312.8,93.7 312.8,93.3 312,92.8 313.1,92.5 313.8,92.5 313.7,92.2 312.2,92.2 311.8,91.6 310.9,91.4 310.5,90.9 311.9,90.7 312.4,90.4 314,90.8ZM305.2,88.6 304.4,89.6 303.7,89.8 302.7,89.6 301.1,89.6 300.2,89.8 300,90.5 300.9,91.4 301.5,91 303.3,90.6 303.3,91.1 302.8,90.9 302.4,91.5 301.5,91.9 302.5,93.2 302.3,93.5 303.2,94.7 303.2,95.3 302.6,95.6 302.2,95.3 302.7,94.5 301.7,94.9 301.5,94.6 301.6,94.2 300.9,93.6 301,92.6 300.3,92.9 300.4,94.1 300.4,95.5 299.8,95.7 299.4,95.4 299.7,94.5 299.5,93.5 299.1,93.5 298.8,92.8 299.2,92.1 299.3,91.4 299.8,89.8 300,89.4 300.9,88.7 301.7,89 302.9,89.1 304.1,89.1 305.1,88.4ZM308.7,88.9 308.6,89.7 308.1,89.6 308,90.3 308.4,90.8 308.1,90.9 307.7,90.3 307.4,89 307.6,88.2 307.9,87.8 308,88.4 308.6,88.5ZM285.8,95.9 284.7,95.9 283.9,95 282.6,94.2 282.2,93.6 281.4,92.8 280.9,92.1 280.1,90.7 279.3,89.8 279,89 278.6,88.2 277.7,87.5 277.2,86.7 276.4,86.1 275.4,85 275.3,84.5 275.9,84.6 277.5,84.8 278.4,85.7 279.1,86.4 279.7,86.8 280.6,87.9 281.7,87.9 282.5,88.6 283.1,89.4 283.8,89.9 283.4,90.7 284,91.1 284.4,91.1 284.5,91.8 284.9,92.3 285.6,92.4 286.1,93.1 285.9,94.3ZM297.9,88.2 299,89.1 297.8,89.2 297.5,89.9 297.5,90.8 296.6,91.5 296.5,92.5 296.1,94 296,93.7 294.9,94.1 294.5,93.5 293.8,93.4 293.3,93.1 292.1,93.5 291.7,93 291,93 290.2,92.9 290.1,91.6 289.6,91.3 289.1,90.5 289,89.6 289.1,88.7 289.7,88 290.4,88.3 291.2,88.1 291.4,87.3 291.8,87.1 293,86.9 293.7,86.1 294.2,85.5 294.6,85.1 295.5,84.6 296.2,83.9 296.7,83.1 297.1,83.1 297.6,83.6 297.7,84 298.3,84.3 299.2,84.6 299.1,85 298.4,85 298.6,85.5 297.9,85.9 297.3,86.8 298,87.7ZM306.4,81.6 306.5,82.2 306.5,82.8 306.2,83.7 305.8,82.7 305.4,83.2 305.7,84 305.4,84.4 304.2,83.8 303.9,83.1 304.2,82.6 303.6,82.2 303.3,82.6 302.8,82.5 302.1,83.1 301.9,82.8 302.3,82 302.9,81.7 303.5,81.3 303.8,81.8 304.6,81.5 304.8,81 305.5,81 305.4,80.2 306.2,80.7 306.3,81.2ZM261.2,83.8 260.3,84 259.9,83.2 259.7,81.8 260.1,80.2 260.8,80.7 261.3,81.4 261.8,82.5 261.6,83.5ZM119.1,79.9 118.2,80 118,79.9 118.3,79.6 118.3,79.2 118.9,79.1 119.1,79.1ZM304,79.7 303.6,80 303.3,80.7 303,81 302.4,80.3 302.6,80 302.8,79.7 302.9,79.1 303.5,79.1 303.3,79.7 304.1,78.8ZM298.5,80.7 297.2,81.6 297.7,80.9 298.4,80.3 299,79.6 299.5,78.6 299.7,79.4 299,80ZM301.9,78.1 302.5,78.4 303.1,78.4 303.1,78.8 302.6,79.3 302,79.6 302,79.1 302,78.6ZM305.5,77.8 305.8,79 305,78.7 305,79 305.3,79.6 304.8,79.9 304.8,79.2 304.5,79.1 304.3,78.5 304.9,78.6 304.9,78.2 304.3,77.4 305.2,77.5ZM301.5,76.9 301.3,77.8 300.8,77.3 300.3,76.5 301.2,76.6ZM301.3,71.5 301.9,71.8 302.2,71.5 302.3,71.8 302.2,72.2 302.5,72.9 302.3,73.7 301.7,74.1 301.5,74.9 301.7,75.7 302.3,75.8 302.7,75.7 304,76.2 303.9,76.8 304.2,77 304.1,77.5 303.3,77 302.9,76.4 302.7,76.8 302,76.2 301.1,76.4 300.6,76.1 300.7,75.7 301,75.5 300.7,75.2 300.6,75.6 300.1,75 299.9,74.6 299.9,73.6 300.3,74 300.4,72.4 300.7,71.5ZM114.4,71.8 114.2,72 113.4,72 112.8,72.1 112.8,71.6 112.9,71.5 113.7,71.5 114.2,71.6ZM103.1,72.1 102.8,72.3 102.2,72.1 101.7,71.8 101.8,71.5 102.2,71.5 102.4,71.5 103.1,71.6 103.6,71.8 103.8,72.1ZM107.4,70.1 108.3,70.3 108.4,70.1 109.2,70.1 109.8,70.4 110,70.4 110.2,70.7 110.8,70.7 110.7,71 111.2,71 111.7,71.4 111.3,71.8 110.8,71.6 110.4,71.6 110,71.6 109.9,71.8 109.5,71.8 109.3,71.6 109,71.7 108.6,72.4 108.3,72.2 108.3,72 107.6,71.8 107.2,71.9 106.5,71.8 106.1,72 105.5,71.7 105.6,71.3 106.6,71.5 107.3,71.6 107.7,71.3 107.2,70.9 107.2,70.5 106.6,70.4 106.8,70.1ZM290.3,71.3 289.5,71.8 288.7,71.5 288.6,70.6 289.1,70.2 290.2,69.9 290.8,69.9 291,70.3 290.6,70.7ZM24.5,70.9 24.3,71.1 24.1,70.9 24.1,70.7 23.9,70.3 24,70.2 24.1,70 24.1,69.8 24.1,69.7 24.2,69.8 24.6,69.9 24.8,70 24.9,70.1 25.2,70.5 24.8,70.8ZM23.9,69.4 23.6,69.4 23.4,69.2 23.3,69.1 23.4,69 23.7,69.1 24,69.2ZM23.2,68.8 23.2,68.9 22.7,68.9 22.7,68.8ZM22.3,68.7 22.2,68.7 21.9,68.7 21.7,68.5 21.7,68.4 22,68.3 22.1,68.3ZM20.7,68 20.5,68.1 20.2,67.9 20.3,67.9 20.4,67.8 20.6,67.8ZM100.3,67.2 100.7,67.6 101.7,67.5 102,67.7 102.9,68.3 103.5,68.8 103.8,68.8 104.4,69 104.3,69.3 105.1,69.3 105.8,69.7 105.7,69.9 105,70.1 104.4,70.1 103.7,70 102.2,70.1 102.9,69.6 102.5,69.3 101.9,69.3 101.5,69 101.3,68.4 100.7,68.4 99.8,68.2 99.5,68 98.2,67.8 97.8,67.6 98.2,67.4 97.2,67.3 96.5,67.8 96.1,67.8 95.9,68.1 95.5,68.2 95,68.1 95.6,67.8 95.8,67.4 96.2,67.2 96.7,67 97.5,66.9 97.7,66.8 98.6,66.9 99.4,66.9ZM102.5,66.2 102.2,66.3 102,65.7 101.6,65.4 101.8,64.8 102.1,64.8 102.5,65.7ZM301.2,67.2 300.7,68 300.2,67.2 300.1,66.4 300.7,65.5 301.5,64.7 302,65 301.8,65.6ZM102.2,63.4 101.1,63.6 101,63.2 101.5,63.1 102.2,63.2ZM103,63.4 102.8,64.1 102.6,64 102.7,63.5 102.2,63.1 102.2,63ZM314.6,55.9 314.8,56.2 314.2,56.8 313.8,56.5 313.3,56.7 313,57.3 312.4,57 312.4,56.5 312.9,55.9 313.5,56.1 313.9,55.6ZM214.6,54.3 213.9,54.8 214,54.9 214,55 213,55.4 212.5,55.3 212.3,54.9 212.7,54.9 212.8,54.9 212.9,54.6 213.7,54.6ZM203.7,54.3 204.2,54.6 205,54.6 205.8,54.6 205.7,54.8 206.3,54.7 206.2,55 204.7,55.1 204.7,54.9 203.5,54.7ZM195.5,51.8 195.2,52.6 195.3,52.9 195.1,53.4 194.3,53 193.8,52.9 192.4,52.4 192.6,51.9 193.7,52 194.8,51.9ZM189.2,48.8 189.8,49.5 189.7,50.8 189.2,50.8 188.8,51.1 188.4,50.8 188.4,49.6 188.2,49 188.7,49.1ZM321,52.9 320.6,53.7 320.8,54.2 320.3,54.9 319,55.3 317.2,55.4 315.8,56.5 315.1,56.2 315.1,55.4 313.3,55.6 312.2,56.1 311,56.1 312,56.9 311.3,58.5 310.7,59 310.2,58.6 310.4,57.7 309.8,57.4 309.4,56.7 310.4,56.4 310.9,55.8 311.9,55.3 312.6,54.6 314.6,54.3 315.7,54.5 316.7,52.7 317.4,53.2 318.9,52.2 319.4,51.8 320.1,50.6 319.9,49.4 320.3,48.8 321.4,48.6 321.9,50 321.9,50.8 321,51.8ZM189.6,47.8 189.2,48.6 188.8,48.4 188.5,47.7 188.7,47.4 189.4,47ZM323.9,45.8 324.6,46 325.3,45.6 325.5,46.7 324.1,47 323.2,48 321.6,47.3 321.1,48.4 320,48.4 319.8,47.4 320.3,46.7 321.4,46.6 321.7,45.2 322,44.4 323.1,45.5ZM116.3,43.4 117.1,43.6 118,43.6 117.5,44 117.1,44 115.9,43.6 115.6,43.3 116,43ZM118.2,40.9 117.7,40.9 116.4,40.6 115.5,40.1 115.8,40 117.1,40.3 118.2,40.7ZM56.5,41.5 56,41.6 54.3,41.2 54,40.8 53.1,40.5 53,40.2 51.9,40 51.6,39.5 51.6,39.2 52.7,39.4 53.3,39.6 54.2,39.7 54.6,40 55.1,40.5 56.1,40.9ZM123.9,39.3 123.2,40.2 123.9,39.8 124.5,40.1 124.2,40.4 125.1,40.7 125.5,40.4 126.5,40.8 126.2,41.5 126.9,41.3 127,41.8 127.4,42.5 126.9,43.3 126.5,43.4 125.8,43.2 126,42.4 125.8,42.2 124.6,43.1 124,43.1 124.7,42.6 123.7,42.4 122.7,42.4 120.7,42.4 120.6,42.1 121.2,41.7 120.8,41.5 121.6,40.9 122.6,39.3 123.3,38.7 124.1,38.4 124.6,38.4 124.4,38.7ZM47.3,36 48.3,35.9 48,37 48.8,37.8 48.4,37.8 47.8,37.4 47.5,36.9 46.9,36.6 46.8,36.1 46.8,35.8ZM323.6,39.3 324.7,41 323.2,40.7 322.6,42.1 323.5,43.2 323.5,43.9 322.7,43.3 322.1,44 321.9,43.2 322,42.2 321.9,41.1 322.1,40.4 322.2,39 321.6,38.1 321.7,36.7 322.6,36.2 322.2,35.8 322.7,35.6 322.9,36.3 323.3,37.3 323.2,38.2ZM173.2,37.7 171.4,38.3 170,38.2 170.8,37.1 170.3,36.1 171.7,35.3 172.4,34.9 173.3,34.8 174.3,35.4 173.8,36.1 174,36.8ZM192.7,34.4 192.1,35.2 191,34.6 190.9,34.2 192.4,33.9ZM27,32.9 26,33.3 25.5,33 25.3,32.5 26.2,32.2 26.8,32 27.4,32.1 27.9,32.4ZM177,31.4 175.9,32.4 176.9,32.3 178,32.3 177.8,33.1 176.9,34 177.9,34.1 178.9,35.4 179.6,35.5 180.2,36.7 180.5,37.1 181.7,37.3 181.6,37.9 181.1,38.2 181.4,38.7 180.6,39.2 179.2,39.2 177.5,39.5 177,39.3 176.4,39.8 175.5,39.7 174.8,40 174.2,39.8 175.7,38.8 176.6,38.6 175,38.4 174.7,38 175.8,37.7 175.2,37.2 175.4,36.5 176.9,36.6 177.1,36 176.4,35.4 175.2,35.2 174.9,34.9 175.3,34.5 175,34.2 174.4,34.7 174.4,33.7 173.9,33.2 174.2,32.2 175,31.4 175.8,31.4ZM14.4,30.1 13.8,30.2 13.2,30.1 12.5,29.8 13.5,29.6 14.3,29.7ZM100.7,27.8 100.3,28.4 99.9,28.3 99.6,28 99.7,27.9 100.1,27.6 100.5,27.6ZM98.1,27.3 96.9,27.8 96.2,27.8 96,27.5 96.7,27.1 98.1,27.1ZM8.3,26.2 8.9,26.4 9.5,26.3 10.3,26.6 11.3,26.7 11.2,26.8 10.5,27 9.7,26.8 9.3,26.6 8.4,26.7 8.2,26.6ZM94.8,24.3 95,24.8 95.5,24.6 96.1,24.9 97.2,25.2 98.4,25.5 98.4,26 99.2,25.9 99.9,26.3 99,26.6 97.5,26.3 96.9,25.9 95.9,26.4 94.5,26.9 94.1,26.4 92.8,26.5 93.6,26 93.8,25.2 94.1,24.3ZM165.5,23.5 165.3,24.2 166.4,24.9 165.1,25.6 162.2,26.3 161.3,26.5 160,26.4 157.2,26 158.2,25.6 156,25.1 157.8,24.9 157.8,24.6 155.7,24.4 156.3,23.7 157.9,23.6 159.4,24.3 160.9,23.7 162.2,24 163.8,23.5ZM104.1,22.9 103,22.9 102.8,22.4 103.2,21.9 104.1,21.7 104.9,22 104.9,22.4 104.8,22.6ZM5,23.4 5.7,23.7 5.4,22.9 8.1,23.1 10.1,24 9.1,24.5 7.5,24.6 7.4,25.5 7,25.7 6.1,25.7 5.3,25.4 4,25.1 3.8,24.6 2.8,24.5 1.6,24.6 1.1,24.3 1.3,23.9 0.1,24.1 0.6,24.6 0,25 0,21 2.4,21.8 5.1,22.8ZM84.4,20.9 83.7,21.2 82.4,20.9 81.6,21 80.2,20.6 81.1,20.3 81.8,19.9 82.8,20.1 83.4,20.3 83.7,20.5ZM360,19.2 358.9,19.2 358.7,18.9 360,18.5ZM1.3,19.1 0,19.2 0,18.5 0.1,18.4 1,18.4 2.4,18.7 2.3,18.9ZM89.5,20.5 89.4,21.5 90.8,20.7 92,21.4 91.7,22.1 92.6,22.8 93.7,22.1 94.4,21.2 94.5,20.1 95.9,20.2 97.4,20.3 98.7,20.8 98.8,21.3 98,21.9 98.7,22.4 98.6,22.9 96.7,23.6 95.3,23.7 94.2,23.4 93.9,23.9 93,24.8 92.7,25.2 91.5,25.9 90.1,26 89.3,26.4 89.2,27 88.1,27.2 86.8,28 85.8,29.1 85.4,29.9 85.3,31.1 86.8,31.2 87.2,32.2 87.7,32.9 89.1,32.7 91,33.1 92,33.5 92.7,34 93.9,34.3 95,34.7 96.6,34.8 97.7,34.9 97.6,35.7 97.9,36.7 98.6,37.8 100.1,38.8 100.9,38.5 101.4,37.4 100.9,35.9 100.2,35.3 101.8,34.9 102.9,34.2 103.5,33.5 103.4,32.8 102.7,31.9 101.5,31.2 102.7,30.1 102.2,29.2 101.9,27.7 102.6,27.4 104.3,27.7 105.3,27.8 106.2,27.6 107.1,27.9 108.3,28.5 108.6,28.9 110.4,28.9 110.4,29.8 110.7,31 111.6,31.2 112.4,31.8 113.8,31.2 114.8,30.1 115.4,29.7 116.2,30.6 117.5,31.8 118.6,33 118.2,33.7 119.5,34.2 120.4,34.8 122,35.1 122.7,35.4 123.1,36.2 123.8,36.4 124.2,36.7 124.3,37.9 123.6,38.2 122.9,38.6 121.2,38.9 120,39.8 118.3,39.9 116.1,39.7 114.6,39.7 113.6,39.8 112.8,40.5 111.5,40.9 110,42.3 108.9,43.2 109.7,43 111.3,41.7 113.4,40.9 114.9,40.8 115.8,41.3 114.9,41.9 115.2,43 115.5,43.8 116.8,44.3 118.5,44.1 119.5,43 119.6,43.7 120.2,44.1 119,44.7 116.7,45.3 115.8,45.7 114.6,46.5 113.9,46.4 113.8,45.5 115.6,44.7 114,44.7 112.9,44.9 113,45.2 112,45.7 110.9,46 109.9,46.3 109.3,47 109.2,47.1 109.2,47.7 109.5,48.2 109.9,48.2 109.8,47.9 110.1,48.1 110,48.4 109.4,48.5 108.9,48.5 108.1,48.7 107.7,48.7 107.1,48.8 106.3,49.1 107.8,48.9 108.1,49.1 106.7,49.4 106,49.4 106,49.2 105.7,49.5 106,49.6 105.8,50.3 105.1,51.1 105,50.8 104.8,50.8 104.5,50.5 104.7,51 104.9,51.2 104.9,51.6 104.6,52 104.1,52.8 104,52.7 104.3,52.1 103.8,51.7 103.7,50.8 103.5,51.3 103.7,51.9 103,51.8 103.7,52.1 103.7,53 104,53.1 104.1,53.4 104.3,54.4 103.6,55.2 102.6,55.5 101.9,56.1 101.4,56.1 100.9,56.5 100.8,56.8 99.7,57.5 99.1,58 98.7,58.6 98.5,59.3 98.7,60 99,60.8 99.5,61.5 99.5,62 99.9,63.1 99.9,63.8 99.9,64.2 99.6,64.8 99.3,64.9 98.8,64.8 98.7,64.4 98.3,64.1 97.8,63.3 97.3,62.5 97.1,62.1 97.3,61.4 97.1,60.9 96.3,60.1 95.9,59.9 94.9,60.4 94.7,60.3 94.2,59.8 93.6,59.6 92.5,59.7 91.6,59.6 90.8,59.7 90.4,59.8 90.6,60.1 90.6,60.5 90.8,60.7 90.6,60.8 90.2,60.7 89.8,60.9 89.1,60.9 88.4,60.3 87.5,60.4 86.8,60.2 86.2,60.3 85.3,60.5 84.4,61.3 83.4,61.7 82.9,62.2 82.6,62.6 82.6,63.3 82.7,63.8 82.9,64.1 82.5,65 82.3,65.7 82.2,67.1 82.1,67.6 82.3,68.1 82.6,68.6 82.8,69.4 83.5,70.1 83.7,70.7 84.1,71.2 85.2,71.4 85.6,71.9 86.5,71.6 87.2,71.5 88,71.3 88.6,71.1 89.2,70.7 89.5,70.1 89.5,69.3 89.7,69 90.4,68.7 91.5,68.5 92.3,68.5 92.9,68.5 93.2,68.7 93.2,69.2 92.6,69.7 92.4,70.4 92.6,70.5 92.4,71 92.2,71.7 91.9,71.5 91.7,71.5 91.7,71.6 91.9,71.7 91.9,71.9 91.7,72.4 91.8,72.5 91.7,72.9 91.8,73 91.6,73.5 91.4,73.7 91.3,73.8 91.1,74.1 91.4,74.3 91.5,74.1 91.8,74.3 91.9,74.3 92.1,74.1 92.4,74.1 92.5,74.2 92.6,74.2 93.1,74.2 93.6,74.2 93.9,74.1 94,74 94.3,74 94.6,74.1 94.8,74.1 95,74 95.5,74.1 95.6,74.2 95.9,74.4 96.2,74.6 96.6,74.7 96.9,75 96.8,75.1 96.7,75.3 96.8,75.7 96.6,76 96.5,76.4 96.4,76.9 96.5,77.1 96.5,77.6 96.4,77.7 96.3,78.1 96.3,78.4 96.1,78.6 96.2,78.9 96.3,79.1 96.6,79.6 97,80 97.5,80.4 97.8,80.8 97.8,81 98.2,81 98.3,81 98.6,81.2 99.1,81.1 99.5,80.9 100.1,80.7 100.4,80.4 101,80.4 100.9,80.5 101.5,80.6 101.9,80.8 102.3,81.1 102.6,81.3 103.2,81.4 103.9,80.7 104.3,80.6 104.3,80.2 104.5,79.4 105.1,78.9 105.7,78.9 105.8,78.7 106.6,78.8 107.4,78.3 107.8,78 108.2,77.6 108.6,77.6 108.9,77.9 108.7,78.2 108.6,78.5 108.1,78.6 108.4,79 108.4,79.6 107.9,80.1 108.3,80.9 108.7,80.9 109,80.1 108.6,79.8 108.6,79 109.8,78.6 109.7,78.2 110.1,77.8 110.4,78.5 111.1,78.6 111.8,79.1 111.8,79.4 112.7,79.5 113.8,79.4 114.3,79.8 115.1,79.9 115.7,79.6 115.7,79.4 116.9,79.3 118.1,79.3 117.3,79.6 117.6,80.1 118.4,80.1 119.2,80.6 119.3,81.4 119.8,81.4 120.2,81.6 120.9,82 121.5,82.7 121.5,83.2 121.9,83.2 122.5,83.7 122.9,84 124.1,84.2 124.2,84 125,84 126,84.2 126.4,84.4 127.1,84.6 128.2,85.4 128.3,85.8 128.7,85.8 128.9,86.3 129.5,88.1 130,88.3 130.1,89 129.3,89.8 129.6,90.1 131.4,90.2 131.4,91.2 132.2,90.6 133.4,90.9 135.1,91.6 135.6,92.1 135.4,92.7 136.6,92.4 138.5,92.9 140,92.9 141.5,93.7 142.8,94.8 143.5,95.1 144.4,95.1 144.8,95.5 145.1,96.7 145.3,97.3 144.9,99 144.4,99.6 143,101 142.3,102.2 141.6,103 141.3,103.1 141,103.8 141.1,105.7 140.8,107.2 140.7,107.9 140.4,108.3 140.2,109.6 139.2,110.9 139.1,111.9 138.2,112.4 138,113 136.9,113 135.4,113.4 134.6,113.8 133.5,114.1 132.4,114.9 131.5,115.9 131.4,116.6 131.5,117.2 131.3,118.2 131.1,118.7 130.4,119.2 129.3,121 128.4,121.8 127.7,122.2 127.3,123.2 126.6,123.8 126.2,124.4 125.1,125 124.3,124.8 123.8,124.9 122.9,124.4 122.2,124.5 121.6,123.9 121.5,124.4 122.8,125.3 122.6,126 123.3,126.4 123.2,126.9 122.3,128.2 120.8,128.7 118.8,128.9 117.7,128.8 117.9,129.4 117.7,130.2 117.9,130.7 117.3,131 116.2,131.2 115.3,130.8 114.9,131.1 115,132.1 115.7,132.4 116.2,132 116.5,132.6 115.6,132.9 114.8,133.5 114.7,134.5 114.4,135 113.5,135 112.7,135.6 112.4,136.3 113.4,137 114.4,137.2 114,138.1 112.8,138.7 112.2,139.9 111.3,140.3 110.9,140.7 111.2,141.8 111.8,142.3 111.4,142.3 110.5,142.3 110.1,142.5 109.2,142.9 109,143.8 108.6,143.9 107.4,143.5 106.3,142.8 105.1,142.3 104.7,141.6 105,141 104.5,140.4 104.4,138.7 104.8,137.7 105.9,136.9 104.4,136.6 105.3,135.8 105.6,134.1 106.8,134.5 107.3,132.4 106.6,132.1 106.3,133.4 105.7,133.2 106,131.8 106.3,129.9 106.8,129.3 106.5,128.3 106.4,127.2 106.8,127.1 107.4,125.5 108.1,123.9 108.6,122.4 108.3,120.9 108.6,120.1 108.5,118.9 109.1,117.6 109.3,115.7 109.6,113.6 109.9,111.4 109.8,109.8 109.6,108.3 108.6,107.8 108.5,107.4 106.6,106.4 104.8,105.3 104,104.6 103.6,103.8 103.7,103.5 102.9,102.2 101.9,100.4 101,98.4 100.6,97.9 100.2,97.2 99.5,96.5 98.8,96.1 99.1,95.7 98.6,94.7 98.9,94 99.7,93.4 100.2,92.7 100,92.2 99.6,92.7 99,92.2 99.2,92 99.1,91.1 99.4,90.9 99.6,90.3 100,89.6 99.9,89.2 100.5,89 101.1,88.6 101,88.3 101.4,88.2 101.3,87.7 101.6,87.4 102.1,87.3 102.5,86.7 102.9,86.2 102.5,85.9 102.7,85.3 102.5,84.4 102.7,84.2 102.5,83.3 102.1,82.8 101.8,82.5 101.6,81.9 101.8,81.7 101.6,81.6 101.4,81.3 100.9,81 100.4,81.1 100.2,81.4 99.8,81.7 99.6,81.7 99.5,81.9 100,82.5 99.7,82.6 99.6,82.7 99.1,82.8 98.9,82.2 98.8,82.4 98.5,82.3 98.3,81.9 97.9,81.8 97.6,81.7 97.2,81.7 97.1,81.9 97,81.8 96.5,81.6 96.3,81.3 96.4,81.2 96.4,80.9 96.1,80.7 95.7,80.5 95.4,80.4 95.3,80.1 95,79.9 95.1,80.2 94.9,80.4 94.7,80.2 94.3,80.1 94.2,79.9 94.2,79.6 94.3,79.2 94.1,79.1 94.3,78.9 93.9,78.6 93.5,78.2 93.3,77.9 92.8,77.5 92.3,77.1 92.4,76.9 92.6,77.1 92.7,77 92.5,76.7 92.2,76.6 92.1,76.9 91.5,76.8 91.2,76.7 90.7,76.5 90.2,76.5 89.9,76.3 89.4,76.1 88.8,76.1 88.3,75.9 87.8,75.5 86.6,74.4 86.1,74.1 85.3,73.8 84.7,73.9 83.9,74.2 83.4,74.3 82.7,74.1 82,73.9 81.1,73.4 80.3,73.3 79.2,72.8 78.3,72.4 78.1,72.1 77.5,72 76.5,71.7 76.1,71.3 75,70.7 74.5,70.1 74.3,69.6 74.6,69.5 74.5,69.2 74.7,68.9 74.7,68.6 74.4,68.1 74.3,67.7 74,67.2 73.1,66.2 72.1,65.5 71.6,64.8 70.7,64.4 70.6,64.2 70.7,63.6 70.2,63.3 69.6,62.8 69.4,62.1 68.8,62.1 68.2,61.5 67.8,61 67.7,60.7 67.2,60 66.8,59.2 66.9,58.8 66.1,58.4 65.8,58.5 65.2,58.2 65.1,58.6 65.2,59.1 65.3,59.8 65.7,60.2 66.4,60.9 66.6,61.2 66.7,61.2 66.9,61.6 67,61.6 67.2,62.2 67.5,62.5 67.8,62.8 68.4,63.3 68.7,64.3 69,64.7 69.3,65.2 69.3,65.7 69.8,65.7 70.2,66.2 70.6,66.6 70.6,66.8 70.1,67.2 70,67.2 69.7,66.6 69.1,66 68.3,65.5 67.8,65.3 67.9,64.5 67.7,64 67.2,63.7 66.5,63.2 66.4,63.4 66.2,63.1 65.5,62.9 64.9,62.3 65,62.2 65.4,62.3 65.8,61.9 65.8,61.4 65.1,60.7 64.5,60.4 64.1,59.8 63.7,59.2 63.3,58.4 62.9,57.5 62.7,57 62.1,56.4 61.6,56.3 61.5,56 60.9,55.9 60.6,55.7 59.6,55.6 59.4,55.4 59.3,54.8 58.3,53.8 57.5,52.4 57.5,52.2 57,51.9 56.3,51 56.1,50.2 55.6,49.7 55.8,48.9 55.8,48 55.5,47.2 55.9,46.3 56.1,44.5 55.9,43.1 55.6,42.3 55.3,41.8 55.4,41.6 56.9,42 57.4,42.9 57.7,42.6 57.5,41.8 57.2,41 57,41 55.1,40 54.4,39.6 52.6,39.2 52,38.3 52.1,37.7 50.9,37.2 50.7,36.4 49.5,35.7 49.5,35.2 48.9,34.8 48,34.5 47.8,33.6 46.5,32.8 45.9,31.9 45,31.8 43.4,31.8 42.2,31.5 40.1,30.5 39.2,30.3 37.4,29.9 36,30 34.1,29.5 32.9,29.1 31.8,29.3 32,30 31.4,30.1 30.3,30.3 29.4,30.6 28.3,30.8 28.1,30.3 28.6,29.3 29.7,29 29.4,28.7 28.1,29.3 27.4,29.9 26,30.6 26.7,31.1 25.8,31.9 24.7,32.3 23.7,32.6 23.4,33 21.9,33.5 21.6,34 20.4,34.4 19.7,34.4 18.8,34.6 17.8,35 16.9,35.3 15.2,35.6 15.1,35.4 16.2,35 17.1,34.7 18.2,34.1 19.4,34 19.9,33.6 21.3,33 21.5,32.8 22.3,32.4 22.4,31.7 23,31.1 21.8,31.4 21.5,31.2 20.9,31.6 20.3,31.1 20,31.4 19.6,30.9 18.6,31.3 18,31.3 17.9,30.7 18.1,30.4 17.5,30 16.2,30.2 15.3,29.7 14.7,29.5 14.6,28.9 13.9,28.5 14.3,27.9 15.1,27.4 15.4,26.9 16.2,26.8 16.9,26.9 17.7,26.5 18.5,26.5 19.2,26.2 19,25.8 18.5,25.6 19.2,25.2 18.6,25.2 17.5,25.4 17.2,25.7 16.5,25.4 15,25.6 13.6,25.3 13.2,24.9 11.9,24.3 13.3,23.9 15.5,23.4 16.3,23.4 16.2,23.9 18.3,23.9 17.5,23.3 16.3,22.9 15.6,22.4 14.6,22 13.2,21.6 13.8,21.1 15.6,21.1 16.8,20.6 17.1,20.1 18.1,19.7 19.1,19.6 21,19.1 21.9,19.2 23.4,18.6 24.9,18.9 25.7,19.3 26.1,19.1 27.8,19.2 27.7,19.4 29.3,19.6 30.3,19.5 32.4,19.8 34.3,19.9 35.1,20 36.4,19.8 37.9,20.1 39,20.3 40.9,20.5 42.5,21 43.5,21.1 44.4,20.7 45.6,20.4 47.1,20.5 48.6,20.1 50.2,19.8 50.9,20.2 51.6,20 51.9,19.5 52.6,19.6 54.2,20.5 55.6,19.8 55.7,20.6 56.9,20.4 57.3,20.1 58.5,20.2 60.1,20.6 62.4,21 63.8,21.2 64.8,21.1 66.1,21.6 64.7,22.1 66.5,22.3 69.2,22.2 70.1,22 71.1,22.6 72.2,22.1 71.2,21.7 71.8,21.3 73,21.3 73.8,21.2 74.7,21.4 75.7,22 76.8,21.9 78.5,22.4 80.1,22.2 81.6,22.2 81.4,21.6 82.3,21.4 83.9,21.8 83.9,22.7 84.5,21.9 85.3,21.9 85.8,20.9 84.7,20.3 83.5,19.9 83.6,18.8 84.8,18.1 86.1,18.2 87.1,18.7 88.5,19.8 87.6,20.3ZM65.8,16.9 65.3,17.3 67.6,17 68.9,17.5 70.1,17 71,17.4 71.8,18.3 72.3,17.9 71.6,16.9 72.5,16.8 73.5,16.9 74.6,17.3 75.2,18.3 75.5,19 77.2,19.5 79,20 78.9,20.4 77.3,20.5 77.9,20.9 77.6,21.2 75.8,21.1 74,20.8 72.9,20.9 71,21.2 68,21.4 66.7,21.5 66.1,21 64.8,20.7 63.9,20.8 62.7,20 63.3,19.9 64.9,19.8 66.3,19.8 67.6,19.6 65.7,19.4 63.5,19.5 62.1,19.5 61.6,19.1 63.9,18.7 62.3,18.7 60.6,18.4 61.4,17.7 62.1,17.3 64.8,16.7ZM75.5,16.6 74.6,17.2 73.1,16.5 73.4,16.4 74.7,16.4ZM103.7,16.9 103.7,17.2 102.7,17.1 101.6,17.1 100.5,17.3 100.2,17.2 99.1,16.7 99.2,16.3 99.6,16.2 101.9,16.3ZM93.4,16.8 94.2,17.5 95.1,16.7 97.7,16.2 99.4,17.3 99.3,17.9 101.2,17.6 102.2,17.3 104.4,17.8 105.8,18.2 105.9,18.7 107.8,18.4 108.8,19.1 111.2,19.5 112.1,19.9 113,20.8 111.2,21.3 113.6,21.9 115.1,22.2 116.6,23.1 118.1,23.1 117.8,23.8 116.1,25 114.9,24.6 113.3,23.6 112,23.7 111.9,24.3 112.9,24.9 114.3,25.4 114.7,25.6 115.3,26.6 115,27.3 113.7,27.1 111.2,26.3 112.6,27.1 113.7,27.7 113.8,28.1 111.1,27.7 109,27.1 107.8,26.6 108.1,26.3 106.6,25.8 105.2,25.3 105.2,25.6 102.3,25.8 101.4,25.4 102.1,24.7 104,24.7 106,24.5 105.7,24.2 106.1,23.7 107.3,22.7 107.1,22.3 106.7,21.9 105.2,21.4 103.1,21.1 103.8,20.9 102.7,20.2 101.8,20.2 101,19.8 100.5,20.1 98.7,20.3 95.1,20 92.9,19.7 91.3,19.6 90.5,19.2 91.5,18.8 90.1,18.8 89.8,17.8 90.6,16.9 91.6,16.5 94.2,16.2ZM79.6,16.2 80.8,16.4 82.6,16.2 82.9,16.5 81.9,17 83.5,17.4 83.3,18.3 81.6,18.7 80.7,18.6 80,18.3 77.5,17.5 77.5,17.2 79.6,17.3 78.5,16.6ZM323.6,16.8 322.1,16.8 320,16.7 319.9,16.6 320.8,16.2 322.1,16.1 323.5,16.5ZM86.8,17.2 85.7,18 84.6,17.9 84,17.1 84,16.6 84.5,16.1 85.5,15.9 87.6,15.9 89.5,16.1 88,17ZM59.5,18.6 56.9,19.1 56.4,18.7 54.1,18.1 54.4,17.8 55.2,17 56.1,16.3 55.1,15.7 58.5,15.6 59.9,15.8 62.4,15.8 63.4,16.1 64.5,16.5 63.2,16.8 60.8,17.5 59.5,18.2ZM330.7,14.9 329.6,15.3 328,15.2 326.1,14.8 326.4,14.5 328.2,14.7ZM86.4,15 85.8,15.4 84.4,15.3 83.2,15.1 83.7,14.6 85.1,14.4 86,14.7ZM325.1,14.4 324.3,15.2 320.6,15.2 319,15.4 317,14.7 317.5,14.1 318.8,13.9 321.5,13.9ZM81.5,13.3 82.3,13.7 82.3,14.3 81.8,15 80.2,15.1 79.1,14.9 79.1,14.4 77.5,14.4 77.4,13.7 78.5,13.7 80,13.4 81.4,13.4ZM71.8,13.8 72.2,14.2 73.1,14 74.1,14 74.3,14.5 73.7,15 70.3,15.2 67.8,15.6 66.3,15.6 66.1,15.3 68.2,14.8 63.7,15 62.3,14.8 63.7,13.8 64.6,13.5 67.4,13.9 69.2,14.5 70.9,14.5 69.5,13.6 70.4,13.2 71.5,13.3ZM237.5,19.3 236.9,19.4 233.7,19.2 233.4,18.8 231.6,18.5 231.5,18 232.5,17.8 232.4,17.2 234.4,16.4 233.5,16.3 235.9,15.4 235.6,14.9 237.9,14.4 241.2,13.7 244.5,13.6 246.2,13.2 248.2,13.1 248.9,13.5 248.2,13.8 244.6,14.3 241.6,14.7 238.5,15.7 237,16.7 235.4,17.6 235.6,18.5ZM85.3,12.9 86.4,13.2 88.4,13.2 89.3,13.6 89,13.9 90.2,14.2 90.8,14.4 92.2,14.4 93.6,14.5 95.2,14.3 97.2,14.2 98.9,14.3 99.9,14.7 100.2,15.1 99.5,15.3 98.1,15.6 96.8,15.4 93.9,15.6 91.8,15.6 90.2,15.5 87.6,15.2 87.2,14.6 87.1,14.1 86.1,13.7 84,13.6 82.9,13.2 83.3,12.8ZM63.8,12.4 63.7,13.1 62.9,13.5 62,13.5 60.1,13.9 58.5,14.1 57.1,13.9 58.8,13.1 60.9,12.5 62.4,12.5ZM287,13 287.2,13.5 288.2,13.3 291.1,13.3 293.3,13.8 294.1,14.2 293.9,14.7 292.8,15 290.2,15.5 289.4,15.8 290.6,16 292.1,16.2 293,16 293.5,16.7 294,16.4 295.6,16.2 298.8,16.4 299,16.9 303.2,17 303.3,16.3 305.4,16.4 307,16.4 308.6,17 309.1,17.6 308.5,18 309.7,18.8 311.3,19.2 312.3,18.2 313.9,18.6 315.6,18.3 317.5,18.7 318.2,18.4 319.9,18.5 319.1,17.6 320.5,17.2 329.5,17.8 330.4,18.4 333,19.2 337,19 339,19.1 339.8,19.5 339.7,20.3 340.9,20.6 342.3,20.4 344.1,20.3 345.9,20.5 347.8,20.4 349.6,21.3 350.8,21 350,20.3 350.5,19.9 353.6,20.2 355.7,20.1 358.6,20.6 360,21 360,25 358.7,25.5 357.4,25.4 358.3,25.9 358.9,26.7 359.4,27 359.5,27.4 359.2,27.7 357.4,27.5 354.6,28.2 353.7,28.3 352.2,29 350.7,29.7 350.3,30.1 348.9,29.4 346.3,30.2 345.8,29.8 344.9,30.3 343.5,30.1 343.2,30.8 342,31.8 342.1,32.2 343.2,32.4 343.1,33.8 342.1,33.9 341.7,34.7 342.1,35.1 340.4,35.7 340,36.8 338.5,37 338.2,38.1 336.8,39 336.4,38.3 336,36.8 335.4,34.6 335.9,33.2 336.8,32.6 336.8,32.2 338.4,31.9 340.2,30.7 341.9,29.7 343.7,28.9 344.5,27.4 343.3,27.5 342.7,28.4 340.1,29.5 339.3,28.2 336.7,28.6 334.2,30.2 335,30.9 332.8,31.1 331.3,31.2 331.3,30.5 329.8,30.3 328.5,30.8 325.5,30.7 322.2,31 319,32.9 315.1,35.3 316.7,35.4 317.2,36 318.2,36.2 318.8,35.7 319.9,35.8 321.3,36.9 321.4,37.8 320.6,38.8 320.5,40 320.1,41.6 318.6,43 318.2,43.7 316.9,44.9 315.5,46 314.9,46.6 313.5,47.2 312.9,47.2 312.3,46.7 310.9,47.4 310.8,47.8 310.4,47.7 310,48.1 309.7,48.4 309.7,49.1 309.2,49.3 309,49.5 308.6,49.8 308,50 307.5,50.2 307.5,50.7 307.4,50.8 307.8,50.9 308.3,51.4 309.2,52.6 309.5,53.2 309.5,54.4 309.1,54.9 308.2,55.1 307.4,55.5 306.5,55.6 306.4,55.1 306.6,54.3 306.1,53.3 306.9,53.1 306.2,52.3 305.7,52.1 305.6,52.2 305.3,52.3 305.2,52.1 305,52.1 304.7,51.9 305,51.5 305.2,51.3 305.1,51.2 305.4,50.6 305.3,50.4 304.7,50.3 304.3,50.1 302.9,50.4 302.1,50.8 301.1,51.1 301.6,50.6 301.4,50.2 302.2,49.6 301.6,49.1 300.8,49.4 299.6,50.1 299,50.7 298,50.8 297.5,51.3 298.1,51.9 298.9,52.1 298.9,52.6 299.7,52.8 300.8,52.1 301.7,52.5 302.4,52.5 302.5,53.1 301.1,53.3 300.6,53.9 299.7,54.4 299.2,55.1 300.2,55.6 300.6,56.6 301.2,57.5 301.9,58.3 301.9,59.1 301.3,59.3 301.5,59.9 302.1,60.2 301.9,61 301.7,61.8 301.1,61.9 300.4,62.9 299.6,64.3 298.7,65.5 297.3,66.4 295.9,67.2 294.8,67.3 294.2,67.8 293.8,67.5 293.2,67.9 291.8,68.4 290.8,68.6 290.4,69.7 289.9,69.7 289.6,69 289.9,68.6 288.5,68.3 288.1,68.4 286.7,69.3 285.9,70.2 285.7,70.9 286.4,72 287.4,73.3 288.3,73.9 288.9,74.7 289.3,76.6 289.2,78.3 288.4,79 287.2,79.6 286.4,80.5 285.2,81.4 284.8,80.8 285.1,80.1 284.3,79.5 283.5,79.4 283.1,78.8 282.6,77.8 281.7,77.4 280.8,77.4 281,76.6 280.1,76.6 280,77.7 279.5,79.2 279.2,80 279.2,80.8 279.9,80.8 280.3,81.7 280.5,82.6 281,83.1 281.6,83.3 282.1,83.8 282.4,83.9 283,84.5 283.4,85.1 283.4,85.8 283.3,86.3 283.4,86.6 283.5,87.2 283.9,87.5 284.2,88.4 284.2,88.7 283.5,88.8 282.6,88 281.4,87.2 281.3,86.7 280.7,86.1 280.6,85.2 280.2,84.7 280.3,84 280.1,83.5 279.7,83.2 279.5,82.7 279,82.1 278.5,81.6 278.3,82.2 278.2,81.6 278.3,81 278.6,80.1 278.5,79.3 278.8,78.6 278.4,78 278.5,76.9 278.1,76.4 277.8,75.2 277.6,73.9 277.2,73.1 276.5,73.6 275.4,74.3 274.8,74.2 274.2,74 274.5,72.7 274.3,71.8 273.5,70.6 273.7,70.3 273.1,70.1 272.4,69.3 272.1,68.8 272,68.3 271.8,67.8 271.4,67.2 270.5,67.2 270.6,67.6 270.3,68.2 269.8,68 269.7,68.1 269.4,68 269,67.9 268.9,68.3 268.2,68.3 267,68.5 267,69.3 266.5,69.8 265.1,70.5 263.9,71.7 263.2,72.3 262.2,73 262.2,73.4 261.7,73.7 260.8,74 260.3,74.1 260,74.9 260.2,76.2 260.3,77 259.9,77.9 259.9,79.6 259.3,79.7 258.9,80.5 259.2,80.8 258.3,81.1 257.9,81.7 257.5,82 256.6,81.1 256.1,79.7 255.7,78.7 255.4,78.2 254.9,77.3 254.6,76 254.4,75.4 253.5,74 253.1,72.1 252.8,70.8 252.8,69.6 252.6,68.6 251.2,69.2 250.5,69.1 249.2,67.9 249.6,67.5 249.3,67.2 248.2,66.3 247.4,66.1 247.1,65.3 246.4,64.6 244.5,64.8 242.9,64.8 241.5,64.9 239.6,64.6 238.5,64.4 237.4,64.3 237,63 236.5,62.9 235.7,63 234.7,63.5 233.5,63.2 232.5,62.4 231.5,62.1 230.9,61.2 230.1,59.9 229.6,60 228.9,59.7 228.6,60.1 228,60 228.2,60.5 228.1,60.7 228.4,61.4 228.8,62.3 229.3,62.5 229.5,62.9 230.2,63.3 230.2,63.7 230.1,64.1 230.2,64.4 230.5,64.7 230.7,65 230.8,65.2 230.7,64.5 231,64 231.3,63.9 231.6,64.2 231.6,64.8 231.4,65.4 231.6,65.8 231.8,65.7 231.8,66 232.6,65.8 233.4,65.8 234,65.9 234.7,65.2 235.4,64.6 236.1,63.9 236.4,63.6 236.5,63.7 236.4,64.1 236.3,64.3 236.4,65.1 236.8,65.8 237.4,66.1 238.1,66.3 238.7,66.4 239.2,67 239.5,67.3 239.8,67.5 239.8,67.7 239.4,68.3 239.3,68.6 238.9,68.9 238.5,69.6 238,69.5 237.8,69.8 237.7,70.3 237.8,70.9 237.7,71.1 237.2,71.1 236.6,71.4 236.5,71.9 236.3,72.1 235.7,72.1 235.3,72.4 235.3,72.8 234.8,73 234.2,73 233.6,73.3 233.1,73.3 232.4,73.6 232.2,74.1 232.2,74.4 231.2,74.8 229.6,75.3 228.7,76 228.2,76.1 227.9,76 227.4,76.4 226.7,76.6 225.9,76.7 225.6,76.7 225.4,77 225.1,77 225,77.3 224.5,77.3 224.2,77.4 223.5,77.4 223.2,76.8 223.3,76.2 223.1,75.9 222.9,75.2 222.6,74.8 222.8,74.7 222.7,74.3 222.8,74.1 222.8,73.7 222.6,73.2 222.3,72.9 222.3,72.5 221.8,72.2 221.2,71.3 220.9,70.5 220.2,69.8 219.8,69.7 219.1,68.7 219,68 219.1,67.4 218.5,66.3 218,65.9 217.5,65.7 217.2,65.1 217.2,64.9 216.9,64.4 216.6,64.2 216.2,63.4 215.6,62.6 215.1,61.9 214.6,61.9 214.8,61.4 214.8,61 215,60.6 214.9,60.5 214.6,60.9 214.4,61.7 214.2,62.2 213.9,62.4 213.6,62 213.1,61.6 212.4,60.1 212.3,60.2 212.7,61.3 213.3,62.3 214.1,63.9 214.5,64.4 214.8,65 215.7,66.1 215.5,66.2 215.5,66.9 216.7,67.8 216.9,68 217.2,69 217,69.2 217.1,70.2 217.5,71.4 217.9,71.6 218.4,72 219,73.2 219.3,74.1 219.8,74.6 221.2,75.5 221.7,76.1 222.3,76.7 222.6,77 223.1,77.3 223.3,77.6 223.3,78 222.7,78.3 223.1,78.5 223.5,78.7 223.7,79.1 224.1,79.6 224.6,79.6 225.6,79.3 226.6,79.2 227.5,78.9 228,78.8 228.4,78.6 228.9,78.6 229.3,78.6 229.7,78.4 230.3,78.3 230.7,78 231.1,78 231.1,78.3 231,78.8 231,79.4 230.8,79.7 230.6,80.8 230.1,81.9 229.5,83.2 228.6,84.7 227.7,85.8 226.6,87.1 225.6,88 224.1,88.9 223.1,89.7 222,90.9 221.8,91.4 221.6,91.7 220.9,92.1 220.6,92.5 220.3,92.6 220.1,93.3 219.8,93.7 219.6,94.3 219.2,94.7 218.7,95.9 218.8,96.5 219.4,96.8 219.5,97.1 219.2,97.7 219.3,98 219.2,98.5 219.5,99.1 219.9,100.1 220.3,100.3 220.5,100.8 220.4,101.8 220.6,102.6 220.6,104.2 220.8,104.7 220.5,105.4 220.1,106.1 219.5,106.7 218.5,107.1 217.4,107.6 216.3,108.7 215.9,108.8 215.2,109.6 214.8,109.8 214.7,110.5 215.2,111.3 215.4,111.8 215.4,112.1 215.6,112.1 215.5,113.1 215.4,113.5 215.6,113.7 215.5,114.1 215,114.5 214.2,114.8 213,115.4 212.6,115.7 212.7,116.1 212.9,116.2 212.8,116.7 212.6,117.5 212.5,118.3 212.2,118.8 211.5,119.3 211.3,119.4 210.9,119.9 210.6,120.4 210.1,121.1 208.9,122.2 208.2,122.8 207.5,123.2 206.4,123.6 205.9,123.7 205.8,123.9 205.2,123.8 204.7,124 203.6,123.8 203,123.9 202.6,123.9 201.5,124.3 200.7,124.4 200.1,124.8 199.6,124.8 199.2,124.5 198.9,124.4 198.4,124 198.4,124.1 198.2,123.9 198.3,123.3 197.9,122.6 198.2,122.4 198.2,121.7 197.6,120.7 197.1,119.9 196.3,118.6 195.6,117.8 195.2,117.1 195,116.1 194.7,115.4 194.4,113.9 194.4,112.7 194.3,112.1 193.9,111.7 193.4,110.9 192.8,109.7 192.6,109 191.8,108.1 191.7,107.3 191.6,106.7 191.8,105.8 192.1,104.9 192.2,104.4 192.5,103.5 192.7,103.1 193.3,102.5 193.6,102 193.7,101.3 193.7,100.7 193.4,100.4 193.1,99.8 192.9,99.2 192.9,99 193.2,98.6 192.9,97.6 192.7,96.9 192.2,96.3 192.3,96.1 192.2,95.8 191.9,95 191.1,94 190.1,93 189.4,92.1 188.8,91.1 188.8,90.8 189,90.5 189.3,89.7 189.5,89 189.3,88.8 189.6,87.7 189.8,86.9 189.4,86.3 188.9,86.1 188.7,85.6 188.5,85.5 188.5,85.2 187.5,85.6 187.1,85.5 186.7,85.8 185.9,85.7 185.4,85.1 185,84.4 184.3,83.7 183.6,83.7 182.7,83.7 181.9,83.9 181.1,84.1 179.5,84.7 178.9,85 178,85.3 177.1,85 176.7,85 176,84.8 175.4,84.8 174.2,85 173.5,85.3 172.5,85.7 172.3,85.6 172,85.6 171,85.2 170.1,84.4 169.2,83.9 168.6,83.2 168.3,83.1 167.6,82.7 167.1,82.2 166.9,81.8 166.8,81.1 166.3,80.5 165.9,80.1 165.7,80 165.4,79.8 165.3,79.3 165.2,79.1 164.9,79 164.3,78.5 163.9,78.5 163.7,78.2 163.7,78 163.4,77.8 163.3,77.6 163.2,76.8 163.3,76.4 162.9,75.6 162.4,75.3 162.8,75.1 163.3,74.4 163.5,73.9 163.5,73.3 163.7,72.8 163.9,71.9 163.7,70.9 163.6,70.4 163.7,69.9 163.5,69.4 162.9,69 163,68.6 163,68.1 163.4,67.8 163.7,67.3 163.7,67 164,66.3 164.6,65.6 164.9,65.5 165.2,64.9 165.2,64.4 165.6,63.7 166.2,63.4 166.9,62.4 167.4,62 168.3,61.9 169.1,61.2 169.6,60.9 170.4,60.1 170.2,58.8 170.6,58 170.7,57.4 171.3,56.8 172.3,56.3 173.1,55.9 173.8,54.9 174.1,54.2 174.8,54.2 175.4,54.7 176.4,54.6 177.4,54.8 177.8,54.8 178.8,54.3 179.9,54.1 180.5,53.7 181.5,53.4 183.2,53.2 184.8,53.1 185.3,53.3 186.3,52.9 187.3,52.9 187.7,53.1 188.4,53.1 189.5,52.6 190.2,52.8 190.2,53.3 191,52.9 191.1,53.1 190.6,53.6 190.6,54.1 190.9,54.3 190.8,55.2 190.1,55.7 190.3,56.2 190.9,56.2 191.1,56.7 191.5,56.9 192.7,57.2 193.1,57.1 193.9,57.3 195.2,57.7 195.7,58.6 196.6,58.8 198,59.2 199.1,59.7 199.6,59.5 200.1,59 199.8,58.2 200.1,57.8 200.9,57.3 201.5,57.2 202.9,57.4 203.2,57.8 203.6,57.8 203.9,58 204.9,58.1 205.2,58.4 206.5,58.4 207.5,58.7 208.5,59 208.9,59.1 209.7,58.8 210.1,58.5 211,58.4 211.7,58.6 212,59.1 212.2,58.7 213,59 213.8,59 214.3,58.8 214.6,58.5 214.5,58.4 214.8,57.9 215,57.2 215.1,56.9 215.5,56.1 216,55.4 215.9,54.6 216.1,54.2 215.8,53.7 216.2,53.3 215.6,53.4 214.7,53.2 214,53.8 212.5,53.9 211.7,53.4 210.6,53.3 210.4,53.7 209.7,53.9 208.7,53.3 207.6,53.3 207,52.3 206.3,51.8 206.8,51 206.2,50.5 207.3,49.6 208.8,49.5 209.2,48.8 211.1,48.9 212.3,48.3 213.5,48 215.2,48 216.9,48.7 218.3,49.1 219.5,48.9 220.4,49 221.6,48.5 221.7,48 221.5,47.4 220.9,47 220.3,46.9 220,46.6 218.7,45.7 217.5,45.3 216.7,44.8 217.4,44.6 218.2,43.8 217.7,43.4 219.1,43 219.1,42.7 218.2,42.9 217.4,43 216.8,43.3 215.8,43.4 215,43.7 215,44.3 215.5,44.6 216.5,44.5 216.3,44.9 215.2,45.1 213.9,45.6 213.3,45.4 213.5,45 212.5,44.7 212.6,44.5 213.6,44.1 213.3,43.9 211.7,43.7 211.7,43.3 210.7,43.4 210.4,44 209.6,44.7 209.6,45 209.1,45.2 208.8,45.1 208.6,46.3 208,46.7 207.7,47.4 208,48 208.1,48.4 209,48.7 208.8,48.9 207.6,49 207.2,49.3 206.4,49.8 206,49.4 206.1,49.2 205.4,49.1 204.9,49.1 203.7,49.3 204.4,49.9 203.9,50 203.3,50 202.8,49.5 202.6,49.7 202.8,50.3 203.4,50.8 203,51 203.5,51.5 204,51.8 204,52.3 203.1,52.1 203.4,52.6 202.8,52.7 203.2,53.6 202.5,53.6 201.7,53.2 201.3,52.4 201.1,51.7 200.7,51.2 200.2,50.7 200.2,50.4 200,50.3 200,50.1 199.4,49.7 199.3,49.3 199.4,48.6 199.5,48.3 199.4,48.1 199.2,48 198.9,47.7 198.5,47.5 197.5,47.1 196.9,46.8 196,46.5 195.2,45.8 195.4,45.7 194.9,45.3 194.9,44.9 194.3,44.8 194,45.2 193.7,44.9 193.7,44.5 193.9,44.4 193.1,44.3 192.3,44.6 192.4,45.1 192.3,45.4 192.6,45.9 193.5,46.4 194,47.2 195.1,48 195.9,48 196.2,48.3 195.9,48.5 196.8,48.8 197.5,49.1 198.4,49.6 198.5,49.8 198.3,50.2 197.7,49.7 196.9,49.6 196.4,50.2 197.2,50.6 197.1,51.1 196.6,51.2 196.1,52 195.7,52.1 195.7,51.8 195.9,51.2 196.1,51 195.7,50.5 195.4,50 195,49.8 194.7,49.4 194.1,49.2 193.6,48.8 192.9,48.7 192.1,48.3 191.2,47.6 190.5,47.1 190.2,46.1 189.7,46 188.9,45.6 188.4,45.8 187.9,46.2 187.4,46.3 186.5,46.9 184.6,46.6 183.1,46.9 183,47.5 183,48.1 182.1,48.8 180.8,49 180.7,49.3 180.1,49.9 179.7,50.7 180.1,51.3 179.5,51.7 179.3,52.4 178.6,52.6 177.9,53.3 176.6,53.3 175.6,53.3 175,53.7 174.6,54.1 174.1,54 173.8,53.6 173.5,53.1 172.5,52.9 172.1,53.2 171.6,53 171.1,53.1 171.3,52.3 171.2,51.7 170.7,51.6 170.5,51.3 170.6,50.6 171,50.2 171,49.8 171.2,49.2 171.2,48.8 171,48.5 171,48.1 171,47.4 170.6,47 172,46.3 173.2,46.4 174.6,46.4 175.7,46.6 176.5,46.5 178.1,46.6 178.6,46 178.8,44 177.8,42.9 177,42.4 175.5,42 175.4,41.3 176.7,41.1 178.4,41.4 178.1,40.2 179,40.7 181.3,39.9 181.6,39.1 182.5,38.9 183.3,38.7 183.8,38.4 184.7,36.9 186.1,36.5 186.9,36.5 187.1,36.3 187.9,36.3 188.1,36.5 188.8,36 188.6,35.6 188.5,35 188.1,34.5 188.1,33.5 188.3,33.2 188.5,32.9 189.4,32.8 189.8,32.6 190.6,32.3 190.5,32.8 190.3,33.1 190.4,33.4 190.9,33.5 190.7,33.9 190.4,33.8 189.7,34.5 189.9,35 189.9,35.4 191,35.6 190.9,36 192,35.8 192.5,35.5 193.6,35.9 194.1,36.2 194.8,35.9 196.4,35.5 197.6,35.1 198.6,35.3 198.7,35.6 199.7,35.6 199.9,35.1 201.3,34.8 201.1,34 201.1,33.2 201.6,32.6 202.5,32.2 203.3,33 204.1,33 204.3,32.2 204.4,31.6 204.1,31.7 203.4,31.4 203.3,30.8 204.6,30.5 205.9,30.4 206.9,30.6 208,30.5 209.1,30 208.1,29.5 206.3,29.6 204.5,29.9 202.9,30.2 202.3,29.6 201.3,29.3 201.5,28.3 201.1,27.4 201.5,26.8 202.4,26.2 204.7,25.1 205.4,24.9 205.3,24.5 203.9,24 202.2,24.3 201.2,25 201.4,25.6 199.8,26.4 197.8,27.3 197.1,28.7 197.8,29.4 198.8,29.9 197.9,31 196.8,31.3 196.4,33 195.9,33.9 194.7,33.8 194.1,34.6 192.9,34.6 192.6,33.7 191.8,32.6 191,31.1 190.4,30.5 188.4,31.7 187,31.9 185.7,31.4 185.3,30.3 185,28 185.9,27.4 188.6,26.5 190.5,25.5 192.4,24.1 194.8,22.2 196.4,21.4 199.2,20.2 201.4,19.7 203,19.8 204.5,19 206.4,19 208.2,18.8 211.3,19.5 210,19.8 211.1,20.4 212.1,20.1 213.8,20.7 216.5,20.9 220.3,22.1 221.1,22.5 221.1,23.2 220,23.7 218.4,24 213.9,23.2 213.2,23.4 214.8,24.1 214.9,25.6 216.2,25.9 217,26.2 217.1,25.7 216.5,25.2 217.2,24.9 219.6,25.5 220.4,25.2 219.8,24.5 222.1,23.5 223,23.6 223.9,23.9 224.5,23.2 223.7,22.6 224.2,22 223.5,21.4 226.3,21.7 226.8,22.3 225.6,22.4 225.6,23 226.3,23.3 227.9,23.1 228.1,22.5 230.2,22 233.7,21.1 234.5,21.2 233.5,21.8 234.7,21.9 235.4,21.6 237.3,21.5 238.8,21.1 239.9,21.7 241.1,21.1 240,20.5 240.6,20.1 243.5,20.5 244.9,20.8 248.5,21.9 249.2,21.4 248.2,20.9 248.1,20.6 246.9,20.5 247.3,20.1 246.7,19.3 246.7,19 248.5,18.1 249.2,17.2 249.9,17 252.6,17.2 252.8,17.8 251.8,18.6 252.5,18.9 252.8,19.6 252.6,21 253.7,21.6 253.2,22.3 251.3,23.7 252.4,23.8 252.8,23.5 253.9,23.2 254.2,22.7 255.1,22.2 254.5,21.7 254.9,21 253.8,20.9 253.6,20.4 254.4,19.4 253.1,18.6 254.9,17.9 254.7,17.2 255.2,17.1 255.7,17.7 255.3,18.7 256.4,18.8 255.9,18.1 257.6,17.7 259.7,17.7 261.5,18.2 260.6,17.4 260.5,16.4 262.3,16.1 264.7,16.2 266.8,16.1 266,15.5 267.2,14.9 268.3,14.9 270.3,14.4 272.9,14.2 273.2,14 275.9,13.9 276.7,14.1 278.9,13.6 280.8,13.6 281,13.1 282,12.7 284.4,12.3 286.1,12.6 284.7,12.9ZM229.1,48.7 229.6,49.4 230.1,49.5 230.4,49.7 229.6,49.8 229.4,50.6 229.2,51 228.9,51.2 228.9,51.7 229.2,52.4 230.1,52.6 230.8,53.1 232.3,53.3 233.8,53 233.9,52.8 233.7,52.1 233.9,51 233.1,50.7 233.4,50 232.7,50 232.9,49.1 233.9,49.4 234.7,49 234,48.4 233.7,47.9 232.9,48.1 232.8,48.9 232.5,48.2 232.4,48 232.7,47.6 232.5,47.2 231.3,46.9 230.9,46 230.3,45.7 230.3,45.4 231.3,45.5 231.3,44.8 232.2,44.6 233,44.7 233.2,43.8 233,43.1 232,43.2 231.2,43 230,43.4 229.1,43.6 228.6,44.2 227.7,44.4 226.7,45.4 227.6,46.3 227.5,47 228.6,48.2ZM86.2,12.5 85.7,12.5 83.8,12.4 83.6,12.2 85.6,12.2 86.3,12.4ZM69.8,12.3 67.9,12.6 66.5,12.3 67.3,11.9 68.7,11.8 70.1,12ZM204.7,12.1 202.5,12.6 200.7,12.3 201.4,12.1 200.8,11.7 202.9,11.5 203.3,11.9ZM70.3,11.4 69.1,11.6 67.5,11.6 67.5,11.4 68.5,11.2 69,11.2ZM84.2,11.9 82.7,12.1 81.9,11.9 81.4,11.5 81.4,11.1 82.7,11.2 83.2,11.2 84.4,11.6ZM79.9,11.7 80.3,12.1 78.7,12 77.1,11.7 74.8,11.6 75.8,11.3 74.6,11.1 74.5,10.7 76.5,10.8 79.2,11.2ZM285.1,11.7 279.4,12.1 281.3,10.8 282.1,10.7 282.8,10.7 285.4,11.3ZM198.3,10.3 201.5,11 199,11.4 198.5,12.2 197.6,12.4 197.1,13.2 195.9,13.2 193.8,12.6 194.7,12.3 193.2,12 191.2,11.1 190.4,10.3 193.2,10 193.7,10.3 195.1,10.3 195.5,10 197,9.9ZM205.4,9.6 207.4,9.9 205.9,10.5 203,10.6 200.1,10.4 199.9,10.2 198.5,10.1 197.4,9.7 200.5,9.4 201.9,9.6 202.9,9.3ZM231.1,9.5 229.8,9.6 228.9,9.7 228.8,9.8 227.6,10 226.5,9.8 227.1,9.4 224.8,9.4 226.8,9.2 228.3,9.2 228.5,9.5 229.1,9.2 230,9.1 231.5,9.3ZM279.9,11.1 277.8,11.2 275,11 273.3,10.6 272.5,9.9 271.2,9.7 273.8,9 275.9,8.7 277.9,9.3 280.2,10.2ZM93,10.3 94.2,10.7 92.8,11 91,11.7 89.2,11.8 87.1,11.7 86,11.2 86.1,10.9 86.9,10.6 85,10.6 83.9,10.3 83.3,9.8 84,9.4 84.7,9.1 85.7,9 85.3,8.8 87.6,8.7 88.9,9.3 90.5,9.5 92.2,9.7ZM111.5,6.9 114.2,7 116.3,7.1 118.2,7.4 118.1,7.6 115.7,8.1 113.2,8.3 112.3,8.5 114.5,8.5 112.2,9.1 110.5,9.4 108.8,10.2 106.8,10.4 106.1,10.6 103.1,10.7 104.5,10.8 103.8,11 104.6,11.5 103.7,11.8 102.1,12.1 101.6,12.5 100.2,12.8 100.4,13 102.1,13 102.1,13.2 99.4,13.8 96.8,13.5 93.9,13.7 92.4,13.6 90.5,13.5 90.4,13 92.2,12.8 91.7,12.1 92.3,12 95,12.5 93.7,11.8 92,11.6 92.8,11.2 94.6,11 94.9,10.7 93.5,10.3 93.1,9.7 95.8,9.8 96.6,9.9 98.2,9.5 95.9,9.4 92.4,9.5 90.6,9.1 89.8,8.7 88.6,8.4 88.4,8.1 89.9,7.9 91.1,7.9 93,7.7 94.5,7.3 95.7,7.4 96.8,7.7 97.6,7.1 98.9,7 100.7,6.9 103.8,6.8 104.3,6.9 107.2,6.8 109.3,6.8ZM152.9,6.5 159.2,7.3 157.3,7.7 153.5,7.7 148.1,7.8 148.6,8 152.1,7.9 155.2,8.2 157.1,7.9 157.9,8.3 156.8,8.8 159.4,8.5 164.2,8.1 167.2,8.3 167.8,8.7 163.7,9.4 163.2,9.7 160,9.8 162.3,9.9 161.1,10.6 160.3,11.2 160.3,12.4 161.5,13 160,13.1 158.3,13.4 160.2,13.9 160.4,14.8 159.3,14.8 160.6,15.7 158.4,15.8 159.6,16.2 159.2,16.5 157.8,16.7 156.4,16.7 157.7,17.4 157.7,17.8 155.7,17.4 155.2,17.7 156.6,17.9 157.9,18.5 158.2,19.3 156.5,19.5 155.7,19.1 154.5,18.6 154.8,19.2 153.6,19.8 156.3,19.8 157.7,19.9 155,20.7 152.3,21.5 149.3,21.9 148.2,21.9 147.2,22.3 145.8,23.3 143.6,24 143,24.1 141.6,24.3 140.2,24.5 139.3,25.2 139.3,25.9 138.8,26.5 137.2,27.3 137.6,28.1 137.1,28.9 136.6,29.9 135.2,30 133.7,29.1 131.7,29.1 130.8,28.6 130.1,27.6 128.4,26.4 127.9,25.7 127.7,24.8 126.3,23.9 126.7,23.2 126,22.8 127,21.6 128.5,21.3 128.9,20.9 129.1,20.1 128,20.4 127.4,20.6 126.5,20.7 125.3,20.4 125.2,19.7 125.6,19.2 126.6,19.2 128.6,19.4 126.9,18.8 126,18.5 125,18.6 124.2,18.3 125.3,17.4 124.7,17 123.9,16.4 122.7,15.3 121.4,14.9 121.4,14.5 118.7,13.9 116.6,13.8 113.9,13.9 111.5,13.9 110.3,13.6 108.6,13 111.2,12.7 113.2,12.6 109,12.4 106.7,12 106.8,11.6 110.6,11.1 114.3,10.6 114.7,10.2 112,9.9 112.8,9.5 116.3,8.8 117.8,8.7 117.3,8.2 119.7,8 122.8,7.8 125.9,7.8 127,8.1 129.6,7.6 132,7.9 133.4,8 135.5,8.3 133.1,7.8 133.2,7.4 136.6,6.8 140.1,6.8 141.4,6.5 144.9,6.4Z'
    const world='<div class="dr-world"><svg aria-hidden="true" viewBox="0 0 360 180"><path fill-rule="evenodd" d="'+land+'"/></svg>'+
      marked.map(p=>btn('drPlace',['🟠','🔵','🟢','⭐'][labels.indexOf(p.status)],'dr-pin dr-s'+labels.indexOf(p.status),p.key,
        'aria-label="'+esc(p.title+' · '+p.status)+'" style="left:'+((+p.lon+180)/3.6)+'%;top:'+((90-p.lat)/1.8)+'%"')).join('')+'</div>'
    const groups=new Map()
    for(const p of filtered){
      const title=part?p[part]||'Unspecified':''
      if(!groups.has(title))groups.set(title,[])
      groups.get(title).push(p)
    }
    const list=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([title,items])=>{
      const links=items.map(p=>link('drPlace',p.title+' · '+p.status,p.key)).join('')
      return part?'<details class="lc-box"><summary>'+esc(title)+' · '+items.length+'</summary>'+links+'</details>':links
    }).join('')
    return wrap(row(['All',...labels].map((s,i)=>button('drKind',(['','🟠 ','🔵 ','🟢 ','⭐ '][i])+s,s,(state.kind||'All')===s)).join(''))+
      world+row(['Country','State','City','Destination'].map(s=>button('drLevel',s,s,s===level)).join(''))+
      note('Tap a marker or choose a place below. Places without coordinates appear only in the list.')+
      row(button('drNew','Add a dream')+button('drPlace','Sample destination','demo'))+(list||note('No places in this view.')))
  }
  function destination(){
    const p=id==='demo'?{...demo.places[0],title:'Rome · Italy',dreams:[demo],stories:[]}:state.point
    cover(p?.title||'Place unavailable',p?.status||'')
    if(!p)return wrap(note('Choose a place on the map.'))
    const peopleHere=new Set(), memories=new Set(p.stories)
    for(const x of p.dreams){
      companions(x).forEach(n=>peopleHere.add(n))
      for(const s of stories)if(x.refs.includes('m:'+s.id))memories.add(s)
    }
    for(const s of memories)for(const n of s.people||[])peopleHere.add(n)
    const pin={latitude:+p.lat,longitude:+p.lon,name:p.title}
    return wrap((id==='demo'?note('Fictional example · No saved changes'):'')+
      (coords(p)&&window.webkit?.messageHandlers?.journal?'<div class="le-live-map" data-pins="'+esc(JSON.stringify([pin]))+'"></div><button class="le-ghost le-open-map">Open in Apple Maps ↗</button>':'')+
      row([...peopleHere].map(n=>link('person',n,n)).join(''))+
      [...p.dreams].map(x=>box(x.title,note([x.enjoy,x.favorite,x.reflection].filter(Boolean).join(' · '))+link('drDetail','View dream',x===demo?'demo':x.id))).join('')+
      [...memories].map(s=>box(s.date,link('read',s.title,s.id)+mediaGrid(s.raw))).join(''))
  }
  function shared(){
    const fam=state.view==='drFamily'
    cover(fam?'Family Adventures':'Shared Dreams',fam?'Ideas, traditions and trips':'Dreams with people you care about')
    const items=all.filter(x=>family(x)||(!fam&&(x.collection||x.companions||companions(x).length)))
    const groups=[...new Set(items.map(x=>x.collection||'Other'))]
    return wrap(row(button('drNew',fam?'Add family adventure':'Add shared dream','',true)+
      button(fam?'drShared':'drFamily',fam?'Shared Dreams':'Family Adventures')+button('drDetail','Sample adventure','demo'))+
      note(fam?'Choose a collection and link the people, places and memories that belong together.':'Link people to show one dream in each relationship profile. Nothing is sent.')+
      (groups.map(g=>box(g,items.filter(x=>(x.collection||'Other')===g).map(x=>link('drDetail',x.title,x.id)+
        note([...companions(x),x.companions,x.timing,x.stage].filter(Boolean).join(' · '))).join(''))).join('')||
        box('Ideas to explore',note(collections.slice(0,-1).join(' · ')))))
  }
  function placeFields(p,i){
    const f=(k,t)=>field('place'+i+'_'+k,t,p[k])
    return '<fieldset class="dr-fields"><legend>Destination '+(i+1)+'</legend>'+f('place','Place')+select('place'+i+'_status','Map marker',p.status||'Want to visit',labels)+
      '<div class="bk-pair">'+f('country','Country')+f('region','State or region')+f('city','City')+'</div><div class="bk-pair">'+f('lat','Latitude')+f('lon','Longitude')+'</div></fieldset>'
  }
  const complete=x=>['Experienced','Reflected upon'].includes(x.stage)
  const active=x=>!complete(x)&&x.stage!=='No longer interested'
  const tasks=['Research','Financial','Physical','Scheduling','Family','Logistics','Learning','Other']
  const beforeTrip=['What am I looking forward to?','Why have I always wanted to do this?','What do I hope to discover?']
  const afterTrip=['How did it compare with my expectations?','What was the most unforgettable moment?','Who made it special?','What surprised me?','What did I learn about myself?','Was it worth the time, money and energy?','Would I do it again?','What new dreams did it inspire?']
  const prepTitle='Dream Planning & Preparation', reviewTitle='Dreams Fulfilled & Experience Reflection'
  const demoPlan={...demo,checklist:[{kind:'Research',text:'Choose a season for Rome',done:true},{kind:'Family',text:'Compare everyone’s dates'},{kind:'Learning',text:'Practice basic Italian'}]}
  const demoReview={...sample,stage:'Reflected upon',experienced:'2026-03-14',before0:'Seeing the sky change color.',after1:'The first green ribbon over the water.',after4:'I enjoy the quiet wait as much as the view.'}
  const dreamLinks=()=>row(button('drPrepare',prepTitle)+button('drFulfilled',reviewTitle))
  function dashboard(full=false){
    const selected=all.filter(x=>active(x)&&x.featured==='Yes')
    const pick=selected.length&&selected[Math.floor(Date.parse(now)/86400000)%selected.length]
    const next=all.filter(x=>active(x)&&x.scheduled>=now).sort((a,b)=>a.scheduled.localeCompare(b.scheduled))[0]
    const revisit=all.filter(x=>active(x)&&['Dreaming','Exploring'].includes(x.stage)).at(-1)
    const count=fn=>all.filter(fn).length
    const stats=[['Dreams I cherish',count(x=>x.cherish==='Yes')],['Currently planning',count(x=>['Planning','Scheduled'].includes(x.stage))],
      ['Experiences fulfilled',count(complete)],['Shared family dreams',count(family)],['Places to revisit',new Set(all.flatMap(x=>(x.places||[]).filter(p=>p.status==='Revisit').map(p=>placeName(p)||[p.lat,p.lon].join(',')))).size]]
    const contents=(pick?box('Something to look forward to',link('drDetail',pick.title,pick.id)+note(pick.why||pick.timing||'')):
      note('Choose “Something to look forward to” on a dream to feature it here.'))+
      '<div class="dr-stats">'+stats.map(([label,n])=>'<span><strong>'+n+'</strong> '+label+'</span>').join('')+'</div>'+
      (next?link('drDetail','Next adventure · '+next.scheduled+' · '+next.title,next.id):note('Next adventure · Dates open'))+
      (revisit?link('drDetail','A dream worth revisiting · '+revisit.title,revisit.id):'')+
      row(link('drHome','My Lifetime Bucket List')+link('drAges','Experiences Before Certain Ages')+link('drTimeline','My Dream Timeline'))+dreamLinks()
    if(!full)return '<section class="lc-box pv-summary">'+link('drBoard','Dreams & Adventures')+contents+'</section>'
    cover('Dreams & Adventures','Your dreams at a glance')
    return wrap(contents+row(button('drMap','My Travel & Adventure Map')+button('drShared','Shared Dreams')+button('drFamily','Family Adventures')))
  }
  function journey(){
    const review=state.view==='drFulfilled', example=id==='example'
    const x=example?(review?demoReview:demoPlan):db[id]
    const title=review?reviewTitle:prepTitle
    cover(title,x?x.title:'My Lifetime Bucket List')
    if(!x){
      const list=all.filter(review?complete:active)
      return wrap(row(button(state.view,review?'Sample reflection':'Sample checklist','example')+button('drHome','Bucket list')+button('drNew','Add a dream'))+
        note(review?'Choose an experienced dream to reflect or make a linked memory. Mark a dream Experienced in its editor when you are ready.':'Choose a dream to plan at your own pace. Every step is optional.')+
        list.map(d=>box(d.title,note(summary(d))+row(link(state.view,review?'View reflection':'View preparation',d.id)+link('drDetail','View dream',d.id)))).join(''))
    }
    const controls=example?note('Fictional example · No saved changes'):row(button(review?'drWrite':'drPlan',review?'Write reflection':'Edit checklist',id,true)+link('drDetail','View dream',id))
    const answers=(items,key)=>items.map((t,i)=>box(t,note(x[key+i]||'Open'))).join('')
    if(review)return wrap(controls+memoryLinks(x,example)+
      (x.experienced?note('Experienced · '+x.experienced):'')+'<h3>Before the experience</h3>'+answers(beforeTrip,'before')+
      '<h3>After the experience</h3>'+answers(afterTrip,'after')+(x.reflection?box('Personal reflections',note(x.reflection)):''))
    const refs=taskSources()
    return wrap(controls+(x.scheduled?note('Planned for '+x.scheduled):'')+
      ((x.checklist||[]).map(t=>box(t.kind,note((t.done?'✓ Done · ':'Open · ')+t.text)+
        (t.ref?refs.has(t.ref)?link(...refs.get(t.ref)):note('Linked item unavailable'):'') )).join('')||note('No preparation steps yet.'))+
      (x.steps?box('Preparation and notes',note(x.steps)):'')+'<h3>Before the experience</h3>'+answers(beforeTrip,'before'))
  }
  function taskSources(){
    const m=new Map()
    for(const [group,items] of Object.entries(planningSources()))for(const item of items)
      m.set(item.key,[item.action,group+' · '+item.title,item.ref])
    m.set('ideal',['rhIdeal','My Ideal Week',''])
    if(!browser)m.set('time',['ttHome','Time Tracker · Read-only totals',''])
    m.set('week',['fwOpen','Weekly Focus','fwWeek:'+now])
    m.set('circle',['relationships','Relationships & Connections',''])
    return m
  }
  function stepFields(t,i,refs){
    const key='task'+i+'_'
    return '<fieldset class="dr-fields"><legend>Step '+(i+1)+'</legend>'+select(key+'kind','Preparation',t.kind,tasks)+field(key+'text','What needs to happen?',t.text)+
      '<label class="le-field">Connect this step<select name="'+key+'ref"><option value="">Optional</option>'+
      (t.ref&&!refs.has(t.ref)?'<option selected value="'+esc(t.ref)+'">Linked item unavailable</option>':'')+
      [...refs].map(([k,[,title]])=>'<option value="'+esc(k)+'" '+(k===t.ref?'selected':'')+'>'+esc(title)+'</option>').join('')+
      '</select></label><label class="fw-choice"><input type="checkbox" name="'+key+'done" '+(t.done?'checked':'')+'>Done</label></fieldset>'
  }
  function journeyFields(x){
    const refs=taskSources()
    const questions=(items,key)=>items.map((t,i)=>field(key+i,t,x[key+i],'long')).join('')
    return select('cherish','A dream I cherish',x.cherish,['No','Yes'])+select('featured','Something to look forward to',x.featured,['No','Yes'])+
      '<details class="lc-box" '+(state.section==='plan'?'open':'')+'><summary>Dream Planning &amp; Preparation</summary>'+
      field('scheduled','Planned date (optional)',x.scheduled,'date')+note('Leave the step text empty to remove it. Links open existing tools without changing them.')+
      '<div id="dr-tasks">'+x.checklist.map((t,i)=>stepFields(t,i,refs)).join('')+'</div>'+button('drStep','Add preparation step')+
      '<h3>Before the experience</h3>'+questions(beforeTrip,'before')+'</details>'+
      '<details class="lc-box" '+(state.section==='review'?'open':'')+'><summary>Dreams Fulfilled &amp; Experience Reflection</summary>'+
      field('experienced','Experience date',x.experienced,'date')+questions(afterTrip,'after')+
      note('Use Optional links below to connect memories or journal entries. Saving answers never creates a memory.')+'</details>'
  }
  const memoryId=x=>'memory-'+x.id
  const sharedFor=x=>Object.values(data.relationships||{}).filter(r=>r.kind==='shared'&&
    (r.refs?.includes('dream:'+x.id)||x.refs.includes('shared:'+r.id)))
  const mayCreate=x=>x&&complete(x)&&!drafts['dream:'+x.id]&&
    !x.refs.some(k=>k.startsWith('m:'))&&!data.events.some(e=>e.id===memoryId(x))
  function memoryLinks(x,example,index){
    if(example||!complete(x))return ''
    const keys=new Set(x.refs.filter(r=>r.startsWith('m:')).map(r=>r.slice(2)))
    const linked=stories.filter(s=>keys.has(s.id)||memoryId(x)===s.id)
    const create=mayCreate(x)
    const choices=create?window.lifeMemoryChoices({stories,source:x,date:memoryFields(x).date,
      companions:companions(x),related:sharedFor(x),action:'drReuse',link,btn}):''
    const unavailable=[...keys].some(k=>!linked.some(s=>s.id===k))||
      (data.events.some(e=>e.id===memoryId(x))&&!linked.some(s=>s.id===memoryId(x)))
    return box(linked.length?'Linked memories':'Memories',linked.map(s=>{
      const paths=keys.has(s.id)&&index?.get('m:'+s.id)?.paths
      return link('read',s.date+' · '+s.title,s.id)+(paths?mediaGrid({appleResources:paths}):'')
    }).join('')+(unavailable?note('Linked memory unavailable'):'')+
      choices+row(button('drChoose',drafts['dream:'+x.id]?'Continue draft':'Link existing memory',x.id,true)+
        (create?button('drPreview','Preview new memory',x.id):'')))
  }
  function memoryFields(x){
    return {id:memoryId(x),title:x.title,date:x.experienced||x.history.find(h=>h.stage==='Experienced')?.date||x.history.at(-1)?.date||now,
      notes:[x.after1,x.after0,x.reflection].filter(Boolean).join('\n\n'),lesson:x.after4||'',people:companions(x).join(', '),area:x.refs.find(k=>k.startsWith('a:'))?.slice(2)||'Quality of Life'}
  }
  function preview(){
    cover('Preview new memory','Nothing saved yet')
    const x=db[id]
    if(!mayCreate(x))return wrap(note('Return to your dream to review its links.'))
    const m=memoryFields(x)
    return wrap(box(m.title,[m.date,m.area,m.people,m.notes,m.lesson].filter(Boolean).map(note).join(''))+
      note('This creates one life event. Future edits to your dream will not change this memory.')+row(button('drCreate','Create linked memory',id,true)+button('back','Cancel')))
  }
  function shelf(){
    cover('My Lifetime Bucket List','Dreams & Adventures')
    const filtered=all.filter(x=>(!state.stage||x.stage===state.stage)&&(!state.category||x.category===state.category))
    return wrap(nav()+row(button('drBoard','Dreams & Adventures'))+dreamLinks()+row(button('drMap','My Travel & Adventure Map')+button('drShared','Shared Dreams')+button('drFamily','Family Adventures'))+Object.keys(drafts).filter(k=>k.startsWith('dream:')).map(k=>link('drEdit','Continue draft · '+(drafts[k].fields.title||'Untitled'),k.slice(6))).join('')+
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
    return wrap((['sample','demo'].includes(id)?note('Fictional example · No saved changes'):'')+
      (one?row(link('drDetail','View dream',id)+(['sample','demo'].includes(id)?'':button('drEdit','Add milestone',id))):row(button('drNew','Add a dream')+button('drHome','Bucket list')))+
      (events.length?'<div class="dr-path">'+events.map(e=>'<article><strong>'+esc(e.date)+' · '+esc(e.stage)+'</strong>'+
        (!one?link('drDetail',e.x.title,e.x.id):'')+'<p>'+esc(e.note)+'</p></article>').join('')+'</div>':note('Your timeline starts with the date you first dreamed. Add milestones as your plans evolve.')+example()))
  }
  function sources(){
    const map=new Map()
    for(const name of people)map.set('p:'+name,{group:'People',name,action:'person',ref:name})
    for(const a of window.orderLifeAreas(areas))map.set('a:'+a,{group:'Life areas',name:a,action:'balanceArea',ref:a})
    for(const [key,x] of Object.entries(data.goals||{}))map.set('g:'+key,{group:'Goals and vision',name:x.title,action:'seeGoal',ref:key})
    for(const [key,r] of Object.entries(data.commitments||{}))if(r.plan)
      map.set('plan:'+key,{group:'Commitments',name:r.plan.title,action:'seePlan',ref:key})
    for(const x of Object.values(data.relationships||{}))if(x.kind==='shared')
      map.set('shared:'+x.id,{group:'Shared experiences',name:[x.title,PeopleMerge.normalize(data,x.person)].filter(Boolean).join(' · '),action:'rcNotice',ref:x.id})
    for(const x of Object.values(data.valuesLibrary||{}))if(['value','principle'].includes(x.kind))
      map.set('v:'+x.id,{group:'Values and principles',name:x.title,action:'pvDetail',ref:x.id})
    for(const s of stories){
      const media=s.raw.appleResources
      map.set('m:'+s.id,{group:'Memories and journal',name:s.date+' · '+s.title,action:'read',ref:s.id})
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
    return wrap((['sample','demo'].includes(id)?note('Fictional example · No saved changes'):'')+row((['sample','demo'].includes(id)?'':button('drEdit','Edit or add milestone',id,true))+
      (id==='demo'?'':link('drTimeline','My Dream Timeline',id))+link('drAges','Life stages'))+note('First dreamed · '+x.first)+
      (!db[id]?'':row(button('drPrepare',prepTitle,id)+(complete(x)?button('drFulfilled',reviewTitle,id):''))+memoryLinks(x,false,index)) +
      (x.collection||family(x)?note([x.collection,family(x)?'Family Adventures':'Shared Dreams'].filter(Boolean).join(' · ')):'')+
      (x.places||[]).map(p=>note(placeName(p)+' · '+p.status)).join('')+
      (x.planner==='Italy 2027'?button('drItaly','Open Italy 2027 itinerary ↗'):'')+
      (x.itinerary?box('Itinerary',/^https:\/\/[^\s]+$/i.test(x.itinerary)?button('drTrip',x.itinerary):note(x.itinerary)):'')+
      Object.entries(prompts).map(([k,t])=>x[k]?box(t,'<p>'+esc(x[k])+'</p>'):'').join('')+
      (db[id]?sharedFor(x).filter(r=>!x.refs.includes('shared:'+r.id)).map(r=>
        box('Shared experience',link('rcNotice',r.title+' · '+PeopleMerge.normalize(data,r.person),r.id))).join(''):'')+
      normalize(x.refs).filter(k=>!complete(x)||!k.startsWith('m:')).map(k=>{
        const s=index.get(k)
        return s?box(s.group,link(s.action,s.name,s.ref)+(s.paths?mediaGrid({appleResources:s.paths}):'')):note('Linked source unavailable')
      }).join(''))
  }
  function choices(q=''){
    const index=sources(), refs=state.work.refs, selected=new Set(refs)
    const matches=[...index].filter(([k,s])=>!selected.has(k)&&(s.group===state.group||(state.group==='Memories and journal'&&k.startsWith('m:')))&&s.name.toLowerCase().includes(q.trim().toLowerCase()))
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
      field('first','First dreamed',x.first,'date')+field('why',prompts.why,x.why,'long')+journeyFields(x)+
      '<h3>Shared Dreams &amp; Family Adventures</h3>'+select('collection','Collection',x.collection,['',...collections])+
      select('family','Include in Family Adventures',x.family,['No','Yes'])+select('planner','Travel planner',x.planner,['','Italy 2027'])+
      field('itinerary','Other itinerary link (https)',x.itinerary)+
      '<h3>My Travel &amp; Adventure Map</h3>'+note('Coordinates are optional. Clear a destination’s fields to remove it.')+
      '<div id="dr-places">'+x.places.map(placeFields).join('')+'</div>'+button('drAddPlace','Another destination')+
      '<h3>My Dream Timeline</h3>'+note('Changing progress adds a dated milestone. You can also record a note at the same stage.')+
      field('date','Milestone date',x.date,'date')+field('entry','Milestone note',x.entry,'long')+
      '<h3>Experiences Before Certain Ages</h3>'+select('period','Life stage',x.period,periods)+field('milestone','Custom milestone name',x.milestone)+
      '<div class="bk-pair">'+field('minAge','From age',x.minAge,'number')+field('maxAge','Upper age',x.maxAge,'number')+'</div>'+
      Object.entries(prompts).filter(([k])=>k!=='why').map(([k,t])=>field(k,t,x[k],['cost','time','timing','companions'].includes(k)?'text':'long')).join('')+
      '<h3>Optional links</h3>'+note('Link existing records. Photos stay with their memories.')+
      select('group','Find links',state.group,['People','Life areas','Goals and vision','Commitments','Shared experiences','Values and principles','Memories with photos','Memories and journal'])+
      field('query','Search links','','search')+'<div id="dr-options">'+choices()+'</div>'+button('drSave','Save dream','',true)+'</div>')
  }
  const root=()=>document.getElementById('dream-fields')
  function read(){
    const x=state.work
    for(const el of root().querySelectorAll('[name]')){
      const k=el.name
      const part=/^place([0-9]+)_(.+)$/.exec(k)
      const task=/^task([0-9]+)_(.+)$/.exec(k)
      if(task)x.checklist[+task[1]][task[2]]=el.type==='checkbox'?el.checked:el.value.trim()
      else if(part)x.places[+part[1]][part[2]]=el.value.trim()
      else if(k==='drLink'){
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
    if(a==='drStep'){
      read()
      const steps=state.work.checklist
      root().querySelector('#dr-tasks').insertAdjacentHTML('beforeend',stepFields({},steps.length,taskSources()))
      steps.push({})
      return
    }else if(a==='drReuse'){
      const x=db[id], memory=v.slice(id.length+1)
      if(!mayCreate(x)||!v.startsWith(id+':')||!stories.some(s=>s.id===memory))
        return notify('Reopen the dream to check its links.')
      if(!await savePlanEdit({type:'dream',id,before:x,value:{...x,updated:now,refs:[...x.refs,'m:'+memory]}}))return
      notify('Memory linked')
    }else if(a==='drCreate'){
      const x=db[id]
      if(state.view!=='drPreview'||id!==v||!mayCreate(x))return
      const fields=memoryFields(x)
      if(JSON.stringify(fields)!==state.preview)return notify('The dream changed. Please preview it again.')
      if(!await savePlanEdit(Journal.patch(null,fields)))return
      undo()
      change('read',fields.id)
    }else if(a==='drPreview'&&db[v]){
      change(a,v)
      getState().preview=JSON.stringify(memoryFields(db[v]))
    }else if(['drBoard','drPrepare','drFulfilled'].includes(a))change(a,v)
    else if(a==='drPlace'){
      const point=places().find(p=>p.key===v)
      change('drPlace',v)
      getState().point=point
    }else if(a==='drKind')state.kind=v==='All'?'':v
    else if(a==='drLevel')state.level=v
    else if(a==='drAddPlace'){
      read()
      root().querySelector('#dr-places').insertAdjacentHTML('beforeend',placeFields({},state.work.places.length))
      state.work.places.push({})
      return
    }else if(a==='drItaly'||a==='drTrip'){
      const url=a==='drItaly'?'https://personal.homehomehooray.com/traveling.html':get(id)?.itinerary
      if(!/^https:\/\/[^\s]+$/i.test(url||''))return
      if(window.webkit?.messageHandlers?.journal)await window.webkit.messageHandlers.journal.postMessage({op:'openItinerary',url}).catch(()=>notify('Could not open itinerary.'))
      else window.open(url,'_blank','noopener,noreferrer')
      return
    }else if(['drMap','drShared','drFamily'].includes(a)||a==='drHome'||a==='drAges'||a==='drTimeline'||a==='drDetail')change(a,v)
    else if(a==='drGroup')state.sortAge=v==='age'
    else if(a==='drMore'){state.limit=(state.limit||15)+15;return options()}
    else if(['drNew','drEdit','drPlan','drWrite','drChoose'].includes(a)){
      const key=a==='drNew'?planId('dream'):v, draft=drafts['dream:'+key]
      if(['sample','demo'].includes(key))return
      change('drEditor',key)
      const next=getState()
      next.base=draft?draft.base:db[key]||null
      next.section=a==='drPlan'?'plan':a==='drWrite'?'review':''
      next.group=a==='drChoose'?'Memories and journal':'People'
      next.work=JSON.parse(JSON.stringify(draft?.fields||{date:now,entry:'',first:now,category:'Travel',stage:'Dreaming',period:'Someday',refs:[],...next.base}))
      if(!next.work.checklist?.length)next.work.checklist=[{}]
      if(!next.work.places?.length)next.work.places=[{}]
      if(a==='drNew'&&state.view==='drFamily')Object.assign(next.work,{family:'Yes',category:'Family',collection:'Family traditions'})
      if(a==='drNew'&&state.view==='drShared')next.work.collection='Other'
      next.work.refs=normalize(next.work.refs)
    }else if(a==='drSave'||a==='drDiscard'){
      if(a==='drSave'){
        read()
        const {date,entry,...x}=state.work
        const fail=t=>{const status=root().querySelector('#dr-status');status.textContent=t;status.scrollIntoView({block:'nearest'})}
        x.checklist=x.checklist.filter(t=>t.text)
        if(x.scheduled&&!Journal.validDate(x.scheduled))return fail('Enter a valid planned date.')
        if(x.experienced&&(!Journal.validDate(x.experienced)||x.experienced>now||x.experienced<x.first))return fail('Use an experience date from the first dream through today.')
        x.places=x.places.filter(p=>placeName(p)||p.lat||p.lon)
        if(x.places.some(p=>(p.lat||p.lon)&&!coords(p)))return fail('Use both coordinates within ±90 latitude and ±180 longitude.')
        if(x.itinerary&&!/^https:\/\/[^\s]+$/i.test(x.itinerary))return fail('Use an https link for the itinerary.')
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
    if(a==='drChoose')root()?.querySelector('[name=group]')?.scrollIntoView({block:'center'})
  }
  function filter(el){
    state[el.name]=el.selectedIndex?el.value:''
    render()
  }
  const page=()=>({drBoard:()=>dashboard(true),drPrepare:journey,drFulfilled:journey,drPreview:preview,drMap:mapPage,drPlace:destination,drShared:shared,drFamily:shared,drHome:shelf,drAges:agePage,drTimeline:timeline,drDetail:detail,drEditor:editor})[state.view]()
  return {page,act,input,filter,dashboard}
}

;
'use strict'
// Assessment v1. Keep stable IDs and the dimension order for historical responses.
// A missing key means unanswered, null means deliberately not applicable, and zero is a real score.
window.LifeAssessment = (() => {
  const area = (id, name, subject, items, journal = name) => ({
    id, name, journal,
    question: 'How satisfied am I with ' + subject + '?',
    dims:items.map(([name, zh, subject]) => ({ name, zh, question:'How satisfied am I with ' + subject + '?' }))
  })
  const areas = [
    area('health', 'Health & Fitness', 'my health and fitness at this stage of my life', [
      ['Physical health','身体健康','my overall physical health'],
      ['Energy','活力','my daily energy and vitality'],
      ['Fitness','体能','my strength, endurance, flexibility and mobility'],
      ['Nutrition','营养','my eating habits'],
      ['Sleep','睡眠','the quality of my sleep and rest'],
      ['Body confidence','身体自信','how I look and feel in my body']
    ], 'Health'),
    area('intellectual', 'Intellectual', 'my intellectual life at this stage of my life', [
      ['Confidence','自信','my confidence in my intellectual abilities'],
      ['Curiosity','好奇心','my exploration of new ideas and interests'],
      ['Learning','学习','how intentionally and consistently I acquire new knowledge and skills'],
      ['Challenge','挑战','how much I stretch my intellectual abilities'],
      ['Critical thinking','批判性思维','my ability to evaluate information and form independent judgments'],
      ['Application','实践','how I apply what I learn to improve my life']
    ]),
    area('emotional', 'Emotional', 'my emotional life at this stage of my life', [
      ['Awareness','觉察','my ability to recognize and understand my emotions'],
      ['Acceptance','接纳','my ability to accept my feelings without judging myself'],
      ['Regulation','调节','the way I manage my emotions and choose my responses'],
      ['Happiness','快乐','the amount of joy, happiness and enjoyment I experience in daily life'],
      ['Inner peace','内心平静','the sense of calm and peace I experience in my everyday life'],
      ['Resilience','韧性','my ability to recover emotionally from difficulties and setbacks']
    ]),
    area('character', 'Character', 'the person I am and the character I demonstrate in my daily life', [
      ['Discipline','自律','my ability to maintain good habits and exercise self-control'],
      ['Order','条理','how I organize my time, environment, information and responsibilities'],
      ['Generosity','慷慨','my willingness to share my time, knowledge and resources with others'],
      ['Humor','幽默','my ability to appreciate humor, laugh at myself and bring lightheartedness into daily life'],
      ['Moderation','节制','my ability to avoid excess and recognize when enough is enough'],
      ['Resolution','决心','my ability to make firm decisions and carry them through despite obstacles']
    ]),
    area('spiritual', 'Spiritual', 'my understanding of existence and the personal philosophy that guides how I live', [
      ['Existence','存在','my exploration of the origins and nature of life, reality and the universe'],
      ['Consciousness','意识','my exploration of consciousness, the mind and the nature of the self'],
      ['Mortality','生死','my understanding and acceptance of death, impermanence and the finite nature of life'],
      ['Meaning','意义','the meaning and purpose I find or create in my life'],
      ['Acceptance','接纳','my ability to embrace uncertainty, change and things beyond my control'],
      ['Wisdom','智慧','how my understanding of life guides my decisions, priorities and way of living']
    ]),
    area('love', 'Love', 'my romantic relationship at this stage of my life', [
      ['Communication','沟通','how openly and honestly we communicate, listen and resolve disagreements'],
      ['Support','支持','how we support each other’s needs, challenges, aspirations and personal growth'],
      ['Connection','情感联结','how emotionally close, loved, appreciated and understood I feel'],
      ['Trust','信任','the honesty, reliability and sense of security in our relationship'],
      ['Independence','独立','the freedom we each have to pursue our interests, make personal choices and maintain our individuality'],
      ['Acceptance','接纳','how we accept each other’s personalities, differences and imperfections']
    ]),
    area('caregiving', 'Caregiving', 'my relationship with my parent and the care and companionship I provide', [
      ['Companionship','陪伴','the quality and amount of time I spend with my parent'],
      ['Communication','沟通','how we communicate, listen to and understand each other'],
      ['Support','关怀','how I support my parent’s physical, emotional and practical needs'],
      ['Patience','耐心','my ability to respond patiently and compassionately to my parent’s needs, behaviors and changing circumstances'],
      ['Experiences','共同经历','the enjoyable experiences and meaningful memories we create together'],
      ['Appreciation','感恩','how I express love, gratitude and appreciation toward my parent']
    ], 'Parent'),
    area('social', 'Social', 'my friendships and social life at this stage of my life', [
      ['Depth','深度','the closeness and meaningfulness of my personal friendships'],
      ['Breadth','广度','the variety of friends and social circles with whom I can share different interests and activities'],
      ['Support','支持','the emotional and practical support available to me through my friends'],
      ['Reciprocity','互惠','the mutual care, effort and appreciation in my friendships'],
      ['Enjoyment','乐趣','the fun, laughter and enjoyable experiences I share with my friends'],
      ['Balance','平衡','the balance between social interaction and time to myself']
    ]),
    area('financial', 'Financial', 'my financial life and my ability to provide for my present and future needs', [
      ['Security','安全感','my ability to live comfortably without financial worry'],
      ['Retirement','养老','my financial preparation for retirement and old age'],
      ['Growth','增值','the progress I am making in accumulating wealth and increasing my net worth'],
      ['Management','理财','how I manage my income, expenses, savings and investments'],
      ['Organization','条理','how well I organize, track and understand my financial affairs'],
      ['Preparedness','保障','my financial preparation for emergencies, unexpected events and future family responsibilities']
    ]),
    area('career', 'Career', 'my business and the lifestyle it enables me to live', [
      ['Profitability','盈利能力','my business’s profitability and its ability to consistently achieve my financial goals'],
      ['Independence','独立运营','my business’s ability to operate successfully without my daily involvement'],
      ['Efficiency','效率','how effectively my business uses systems, technology and automation to accomplish its work'],
      ['Enjoyment','乐趣','how much I enjoy my day-to-day work'],
      ['Flexibility','灵活性','my freedom to choose when, where and how I work'],
      ['Workload','工作负担','my progress toward working fewer hours while maintaining or increasing my personal income']
    ]),
    area('quality', 'Quality of Life', 'the lifestyle I am living and the quality of my everyday life', [
      ['Environment','居住环境','the beauty, comfort and organization of my home and surroundings'],
      ['Travel','旅行','how frequently I travel and the places, cultures and destinations I explore'],
      ['Leisure','闲暇','the time and opportunities I have to enjoy my hobbies, personal interests and recreational activities'],
      ['Experiences','体验','the variety of new, exciting and memorable experiences in my life'],
      ['Simplicity','简约','how simple, uncluttered and uncomplicated my daily life is'],
      ['Creativity','创造力','the opportunities I have to express my creativity and bring my ideas to life']
    ]),
    area('vision', 'Life Vision', 'the direction my life is taking and the future I am creating for myself', [
      ['Clarity','清晰度','how clearly I can describe the life I want to live in the coming years'],
      ['Alignment','一致性','how closely my current lifestyle, decisions and actions reflect my values and desired future'],
      ['Priorities','优先次序','my ability to identify and focus on what matters most at this stage of my life'],
      ['Integration','协调性','how well my goals across different life areas complement and support one another'],
      ['Planning','规划','the practical plans and milestones I have established to achieve my vision'],
      ['Execution','执行力','how consistently I translate my plans into meaningful actions and progress']
    ])
  ]
  const levels = {Quick:'Monthly', Full:'Quarterly', Deep:'Yearly'}
  const progress = ['Improving','Stable','Declining']
  const priorities = ['High','Medium','Low']
  const prompts = {
    direction:['Life direction','If my life continued exactly as it is today for the next five years, how would I feel about it?'],
    giving:['Giving','To what extent am I able to use my financial resources to help others and contribute to causes I care about?'],
    values:['Core values','Which values do I want to live by this coming year?'],
    vision:['Life vision','What do I want an ordinary day in my future life to look like?'],
    goals:['Annual goals','What would I like to accomplish over the next year?'],
    preserve:['Preserve','What is going well in my life that I want to continue?'],
    improve:['Improve','What would I most like to improve over the next three months?'],
    release:['Release','What should I stop doing, simplify or let go of to make room for what matters?']
  }
  const recommended = date => {
    const month = Number(date.slice(5,7))
    return month === 12 ? 'Deep' : month%3 === 0 ? 'Full' : 'Quick'
  }
  const scored = n => Number.isInteger(n) && n>=0 && n<=10
  const answered = n => n === null || scored(n)
  const average = xs => {
    const ns = xs.filter(scored)
    return ns.length ? ns.reduce((a,b)=>a+b,0)/ns.length : null
  }
  const create = (date, level = recommended(date)) => ({
    id:'assess-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),
    date, level, step:0, scores:{}, dimensions:{}, alignment:{}, progress:{}, priority:{}, priorities:[]
  })
  const full = r => r.level !== 'Quick'
  const applicable = r => areas.filter(a=>scored(r.scores[a.id]))
  const areaReady = (r, a) => {
    const id = a.id
    return Array.isArray(r.dimensions[id]) && r.dimensions[id].length===a.dims.length &&
      a.dims.every((_,i)=>answered(r.dimensions[id][i])) &&
      answered(r.alignment[id]) && progress.includes(r.progress[id]) && priorities.includes(r.priority[id])
  }
  const hasShape = r => r && /^assess-[a-zA-Z0-9-]+$/.test(r.id) &&
    /^\d{4}-\d\d-\d\d$/.test(r.date) && Number.isFinite(Date.parse(r.date)) &&
    new Date(r.date).toISOString().slice(0,10)===r.date && Object.hasOwn(levels,r.level) &&
    ['scores','dimensions','alignment','priority','progress'].every(k=>r[k] && typeof r[k]==='object' && !Array.isArray(r[k])) &&
    Array.isArray(r.priorities) && Object.keys(prompts).every(k=>
      r[k]===undefined || (typeof r[k]==='string' && r[k].length<=1000))
  const valid = r => {
    if (!hasShape(r) || !scored(r.overall) || Object.keys(r.scores).length!==areas.length ||
      !areas.every(a=>answered(r.scores[a.id])) || !applicable(r).length ||
      r.priorities.length>3 ||
      new Set(r.priorities).size!==r.priorities.length ||
      !r.priorities.every(id=>areas.some(a=>a.id===id && scored(r.scores[id])))) return false
    return full(r) ? applicable(r).every(a=>areaReady(r,a)) : !r.priorities.length
  }

  const copy = v => JSON.parse(JSON.stringify(v))
  // Preserve hidden answers in an unfinished draft in case N/A was selected by
  // mistake. Never include those answers in the review, averages or saved copy.
  function snapshot(r) {
    const saved=copy(r)
    delete saved.step
    delete saved.hasResultsStep
    delete saved.revising
    for(const {id} of areas) if(saved.scores[id]===null) {
      for(const key of ['dimensions','progress','alignment','priority']) delete saved[key][id]
      if(id==='financial') delete saved.giving
    }
    return saved
  }
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const tag = s => '<p class="la-tag">'+esc(s)+'</p>'
  const note = s => '<p class="la-note">'+esc(s)+'</p>'
  const human = date => new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
  const score = v => scored(v) ? String(v) : 'N/A'
  const avg = values => average(values)?.toFixed(1) ?? 'N/A'
  const marks = Array.from({length:11},(_,i)=>i)
  const anchor = ['Completely dissatisfied','Extremely dissatisfied','Very dissatisfied','Dissatisfied','Somewhat dissatisfied','Mixed','Somewhat satisfied','Satisfied','Very satisfied','Extremely satisfied','Completely satisfied']
  const title = (main, sub='') => '<h2>'+esc(main)+'</h2>' + (sub ? note(sub) : '')
  const nav = (...items) => '<div class="la-nav">'+items.join('')+'</div>'
  const btn = (action,label,primary=false) =>
    `<button type="button" data-la="${esc(action)}" class="${primary?'le-go':'le-ghost'}">${esc(label)}</button>`
  const label = (name,zh='') => '<strong>'+esc(name)+'</strong>'+(zh?' <span lang="zh-Hans">'+esc(zh)+'</span>':'')
  const comment = (r,key) => `<label class="le-field la-field">
    <span>${label(prompts[key][0])} <small>Optional</small></span>
    <span>${esc(prompts[key][1])}</span>
    <textarea rows="2" maxlength="1000" name="${key}">${esc(r[key])}</textarea></label>`
  const select = (key, value, values, text, detail='') => {
    const option = (key,v) => `<option value="${key===null?'na':esc(key)}"${value===key?' selected':''}>${esc(v)}</option>`
    return `<label class="le-field la-select"><span>${text}${detail?'<span class="la-detail">'+esc(detail)+'</span>':''}</span>
      <select name="${esc(key)}">${option('','Choose')}${values.map(v=>option(v,v)).join('')}${values===marks?option(null,'N/A'):''}</select></label>`
  }
  const scaleGuide = () =>
      `<div class="la-scale la-area-guide" role="group" aria-label="Rating guide">${marks.map(n=>
        `<div class="la-score"><strong>${n}</strong> <span>${anchor[n]}</span></div>`).join('')}</div>`
  function overall(r) {
    return title('Life satisfaction','Considering all aspects of my life, how satisfied am I with my life at this stage?')+
      `<div class="la-scale" role="group" aria-label="Overall life satisfaction">${marks.map(n=>
        `<div class="la-score"><button type="button" data-la="rate:${n}" aria-label="${n} · ${anchor[n]}" aria-pressed="${r.overall===n}">${n}</button>
          <span aria-hidden="true">${anchor[n]}</span></div>`).join('')}</div>
        <div class="la-answer" aria-live="polite">${anchor[r.overall]||'Choose a rating from 0 to 10'}</div>`+
      comment(r,'direction')
  }
  function rateAreas(r) {
    return title('My 12 life areas','Give each area its own score. A 10 means you’re fully satisfied at this stage of life, even if you have more goals.')+
      scaleGuide()+
      note('Choose N/A if an area doesn’t apply.')+
      areas.map(a=>select('scores:'+a.id, r.scores[a.id], marks, label(a.name),a.question)).join('')
  }
  function dimensions(r, a) {
    const k = a.id
    return title(a.name,'These ratings help explain your score. Your own rating stays independent.')+
      scaleGuide()+note('Choose N/A if a rating doesn’t apply.')+
      a.dims.map((d,i)=>select('dimensions:'+k+':'+i,r.dimensions[k]?.[i],marks,label(d.name,d.zh),d.question)).join('')+
      select('alignment:'+k,r.alignment[k],marks,label('Alignment'),'How satisfied am I with how closely this area reflects my vision for my life?')+
      select('progress:'+k,r.progress[k],progress,label('Progress'),'How has this area changed in the past three months?')+
      select('priority:'+k,r.priority[k],priorities,label('Priority'),'How much attention does this area need next quarter?')+
      (k==='financial'?comment(r,'giving'):'')
  }
  function prioritiesPage(r,reference) {
    return title('Looking ahead','Choose up to three areas for the next 90 days. You decide which goals become actions.')+
      reference()+
      ['preserve','improve','release'].map(k=>comment(r,k)).join('')+
      `<h3>Quarterly priorities</h3><div class="la-picks">${applicable(r).map(a=>
        `<label><input type="checkbox" name="priorities" value="${a.id}" ${r.priorities.includes(a.id)?'checked':''}>
          <span>${a.name}<small>${esc(r.priority[a.id])} priority</small></span></label>`).join('')}</div>`
  }

  // One sector per area. Unrated areas never get a zero-radius score.
  const scoreColor = v => !scored(v) ? 'var(--body)' :
    v <= 3 ? 'var(--la-low)' : v <= 6 ? 'var(--la-mid)' : 'var(--pine)'
  function wheel(r) {
    const point = (n,radius) => {
      const angle = n*Math.PI/6
      return [(109+radius*Math.sin(angle)).toFixed(2),(109-radius*Math.cos(angle)).toFixed(2)].join(' ')
    }
    const sectors = areas.map(({id},i)=>{
      const v = r.scores[id]
      const arc = radius => `M 109 109 L ${point(i-.475,radius)} A ${radius} ${radius} 0 0 1 ${point(i+.475,radius)} Z`
      const [x,y] = point(i,99).split(' ')
      return `<path d="${arc(86)}" fill="var(--soft)"/>
        ${scored(v)&&v>0?`<path d="${arc(v*8.6)}" fill="${scoreColor(v)}"/>`:''}
        <text x="${x}" y="${y}" text-anchor="middle" dy=".34em" font-size="11" fill="var(--body)">${i+1}</text>`
    }).join('')
    return `<svg viewBox="0 0 218 218" aria-hidden="true">${sectors}
      <circle cx="109" cy="109" r="43" fill="none" stroke="var(--edge)"/></svg>`
  }
  function comparison(v,previous) {
    if (!scored(v)||!scored(previous)) return ''
    const delta = v-previous
    return `<small>${delta===0?'Same':(delta>0?'+':'')+delta}</small>`
  }
  const metric = (name,value) => `<div><small>${esc(name)}</small><b>${esc(value)}</b></div>`
  function summary(r,previous,ratingsOnly=false) {
    const values=applicable(r).flatMap(a=>r.dimensions[a.id]||[])
    const results = areas.map(({id,name},i)=>`<div class="la-result">
      <small>${i+1}</small><span>${name}</span><b style="color:${scoreColor(r.scores[id])}">${score(r.scores[id])}</b>
      ${previous?comparison(r.scores[id],previous.scores[id]):''}</div>`).join('')
    const insights = []
    const ranked = applicable(r).sort((a,b)=>r.scores[b.id]-r.scores[a.id])
    const strongest = ranked[0]
    if (strongest && r.scores[strongest.id]!==r.scores[ranked.at(-1).id]) {
      const highest = ranked.filter(a=>r.scores[a.id]===r.scores[strongest.id])
      insights.push('Highest satisfaction in '+highest.map(a=>a.name).join(', ')+'.')
      if(ratingsOnly) {
        const lowest = ranked.filter(a=>r.scores[a.id]===r.scores[ranked.at(-1).id])
        insights.push('Lowest satisfaction in '+lowest.map(a=>a.name).join(', ')+'.')
      }
    }
    if(previous) {
      const down = ranked.filter(a=>scored(previous.scores[a.id]) && r.scores[a.id]<previous.scores[a.id])
      if(down.length) insights.push('Lower than last time in '+down.map(a=>a.name).join(', ')+'.')
    }
    const focus = ranked.filter(a=>r.priority[a.id]==='High' && (ratingsOnly || !r.priorities.includes(a.id)))
    if(focus.length) insights.push((ratingsOnly?'High priority — ':'High priority outside your current focus — ')+focus.map(a=>a.name).join(', ')+'.')
    return `<div class="la-metrics">${metric('Overall',r.overall+' / 10')}${metric('Area average',avg(Object.values(r.scores)))}
       ${full(r)?metric('Dimension avg.',avg(values)):''}</div>`+
      note('Your own satisfaction ratings stand alone. Averages exclude N/A.')+
      '<h3>Life wheel</h3>'+(previous?note('Change in points since '+human(previous.date)+'.'):'')+
      '<div class="la-wheel">'+wheel(r)+'<div>'+results+'</div></div>'+
      (insights.length?'<div class="la-insights">'+insights.map(note).join('')+'</div>':'')+
      (full(r)?'<h3>Dimension details</h3>'+applicable(r).map(a=>{
        const k=a.id
        return `<details class="la-key"><summary>${a.name} · ${score(r.scores[k])}/10</summary>
          ${note('Average '+avg(r.dimensions[k])+' · Alignment '+score(r.alignment[k])+' · '+r.progress[k]+' · '+r.priority[k]+' priority')}
          ${a.dims.map((d,i)=>`<div class="la-line"><span>${d.name} <span lang="zh-Hans">${d.zh}</span></span><b>${score(r.dimensions[k][i])}</b></div>`).join('')}</details>`
      }).join(''):'')+
      (!ratingsOnly && r.priorities.length?'<h3>Quarterly priorities</h3>'+note(r.priorities.map(k=>areas.find(a=>a.id===k).name).join(', ')):'')+
      (ratingsOnly?['direction','giving']:Object.keys(prompts)).filter(k=>r[k]?.trim()).map(k=>`<div class="la-answer-text"><strong>${prompts[k][0]}</strong><p>${esc(r[k])}</p></div>`).join('')
  }
  function history(records,trend='overall') {
    if(!records.length) return note('Your saved assessments and trends will appear here.')
    const trendValue = r => trend==='overall'?r.overall:r.scores[trend]
    const key = areas.find(a=>a.id===trend)?.name || 'Life satisfaction'
    return '<h3>History & trends</h3>'+
      `<label class="le-field">Compare scores over time<select name="trend">
       ${[{id:'overall',name:'Life satisfaction'},...areas].map(a=>`<option value="${a.id}" ${a.id===trend?'selected':''}>${a.name}</option>`).join('')}</select></label>
       <div class="la-trend" aria-label="${key} over time">${records.map(r=>{
         const v=trendValue(r)
         return `<button type="button" data-la="open:${esc(r.id)}"><span>${esc(human(r.date))}<small>${r.level}</small></span>
           <span class="la-track" aria-hidden="true"><span style="width:${scored(v)?v*10:0}%"></span></span><b>${score(v)}</b>›</button>`
       }).join('')}</div>`
  }
  function home(today,draft,records) {
    const suggested = recommended(today)
    const captions = {
      Quick:'Life satisfaction and 12 area ratings · 3–5 min',
      Full:'Add dimensions, reflections and priorities · 20–30 min',
      Deep:'Include values, vision and annual goals · 1–2 hours'
    }
    const picker = draft ? `<div class="la-insights">${tag('In progress')}${title(draft.level+' assessment',human(draft.date))}
       ${nav(btn('resume','Continue assessment',true),btn('discard','Discard draft'))}
       <div class="la-confirm" hidden>${note('Delete the unfinished assessment? Saved assessments won’t change.')}${nav(btn('keep','Keep draft'),btn('remove','Delete draft'))}</div></div>` :
      '<div class="la-levels">'+Object.keys(levels).map(level=>
        `<button type="button" data-la="start:${level}" class="${suggested===level?'la-suggested':''}">
        <span>${tag(levels[level]+(suggested===level?' · Suggested':''))}<strong>${level}</strong>${note(captions[level])}</span>
        <span aria-hidden="true">›</span></button>`).join('')+'</div>'
    return title(draft?'Continue your review':'Choose a review',draft?'': 'A longer assessment includes the shorter one.')+
      picker+`<section class="la-history">${history(records)}</section>`+nav(btn('close','Done'))
  }

  // Screens are derived from the saved answers. N/A removes that area's follow-up page.
  function pages(r,previous,showRatings=false) {
    const result=[
      {name:'Life satisfaction', draw:()=>overall(r), ready:()=>scored(r.overall)},
      {name:'Life areas', draw:()=>rateAreas(r), ready:()=>areas.every(a=>answered(r.scores[a.id])) && applicable(r).length>0}
    ]
    if(full(r)) {
      for(const a of applicable(r)) result.push({name:a.name,draw:()=>dimensions(r,a),ready:()=>areaReady(r,a)})
      const ratings = () => summary(snapshot(r),previous,true)
      const reference = () => `<details class="la-reference">
        <summary>View assessment results <span>${r.overall} / 10 overall</span></summary>
        <div class="la-reference-body" role="region" aria-label="Assessment results" tabindex="0">${ratings()}</div>
      </details>`
      result.push({name:'Assessment results',draw:()=>title('Assessment results',
        'Review your ratings before you reflect. Open any area under Dimension details to see its scores.')+btn('edit-ratings','Edit ratings')+
        (showRatings?`<div class="la-bar" style="flex-wrap:wrap">${result.slice(0,2+applicable(r).length).map((section,i)=>btn('rating:'+i,section.name)).join('')}</div>`:'')+ratings(),
        next:r.level==='Deep'?'Continue to reflection':'Continue to priorities'})
      if(r.level==='Deep') result.push({name:'Annual review',draw:()=>title('A year ahead')+reference()+['values','vision','goals'].map(k=>comment(r,k)).join('')})
      result.push({name:'Quarterly priorities',draw:()=>prioritiesPage(r,reference)})
    }
    result.push({name:'Review',draw:()=>title('Review before saving',human(r.date))+summary(snapshot(r))})
    return result
  }
  function mount(root,opts) {
    const records=(opts.records||[]).filter(valid).slice().sort((a,b)=>
      b.date.localeCompare(a.date)||b.id.localeCompare(a.id))
    if(opts.draft && !hasShape(opts.draft)) {
      root.innerHTML='<section class="la-review">'+title('Draft unavailable','This draft could not be read. It was left unchanged.')+btn('close','Back')+'</section>'
      root.querySelector('button').onclick=opts.onClose
      return
    }
    let r=opts.draft ? copy(opts.draft) : null
    if(r && records.some(x=>x.id===r.id)) r=null
    // The first reflection in an older draft now opens on results. Later
    // drafts keep their place, including those already on the final review.
    if(r && full(r) && !r.hasResultsStep && Number.isInteger(r.step) && r.step>2+applicable(r).length) r.step++
    let current=records.find(x=>x.id===opts.openId)
    let editing=opts.openId==='draft' && !!r, saving=false
    const find = selector => root.querySelector(selector)
    function error(message) {
      const target=find('.la-error')
      if(!target) return
      target.textContent=message
      if(message) target.scrollIntoView?.({block:'nearest'})
    }
    let showRatings=false
    function form() {
      const steps=pages(r,records.find(x=>x.date<=r.date),showRatings)
      if(full(r)) r.hasResultsStep=true
      const limit=steps.findIndex(s=>s.ready&&!s.ready())
      const max=limit<0?steps.length-1:limit
      r.step=Math.min(Number.isInteger(r.step)&&r.step>=0?r.step:0,max)
      const step=steps[r.step]
      const resultsIndex=steps.findIndex(s=>s.name==='Assessment results')
      if(r.step>=resultsIndex && r.revising==='ratings') delete r.revising
      const last=r.step===steps.length-1
      const jump=last?`<label class="le-field">Edit a section
        <select name="jump">${steps.map((s,i)=>`<option value="${i}" ${i===r.step?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label>`:''
      const status=full(r)&&r.step<2?step.name:'Step '+(r.step+1)+' of '+steps.length
      return `<div class="la-bar">${tag(r.level+' · '+status)}${btn('pause','Save for later')}</div>
        <progress aria-label="Assessment progress" max="${full(r)&&r.step<2?steps.length+areas.length-applicable(r).length:steps.length}" value="${r.step+1}"></progress>
        ${jump}${step.draw()}
        ${nav(r.step?btn('back','Back'):'',r.revising==='ratings'?btn('results','Return to results'):r.revising&&!last?btn('review','Return to review'):'',last?btn('save','Save assessment',true):btn('next',step.next||'Next',true))}`
    }
    function result() {
      const previous=records[records.indexOf(current)+1]
      return tag('Saved · '+current.level)+title(human(current.date))+
        nav(btn('home','All assessments'),opts.onPlan?btn('plan','Plan next steps',true):'')+
        summary(current,previous)+nav(btn('close','Done'))
    }
    function render(scroll=true) {
      const html=editing?form():current?result():home(opts.today,r,records)
      root.innerHTML=`<section class="la-review" aria-label="Life assessment">${html}<p role="alert" class="la-error"></p></section>`
      if(scroll) {
        const heading=find('h2')
        heading?.setAttribute('tabindex','-1')
        heading?.focus({preventScroll:true})
        find('.la-review')?.scrollIntoView?.({block:'start'})
      }
    }
    // Update the journal draft immediately. The journal serializes native writes.
    let writing=Promise.resolve(true)
    async function write() {
      try { if(await opts.onDraft(copy(r))!==false) return true } catch {}
      error('Could not save this draft. Keep this page open and try again.')
      return false
    }
    function remember() {return writing=write()}
    function move(to) {
      showRatings=false
      r.step=to
      render()
      remember()
    }
    function onChange(e) {
      const el=e.target
      if(!el.name || saving || (e.type==='input' && el.tagName!=='TEXTAREA')) return
      if(!editing) {
        if(el.name==='trend' && !current) {
          find('.la-history').innerHTML=history(records,el.value)
          find('select[name=trend]').focus({preventScroll:true})
        }
        return
      }
      const [field,k,i]=el.name.split(':')
      const value=el.value
      error('')
      if(field==='jump') {
        r.revising=true
        return move(Number(value))
      }
      if(field==='priorities'){
        if(el.checked && r.priorities.length>=3) {
          el.checked=false
          return error('Choose up to three areas. Uncheck one to make room.')
        }
        r.priorities=Array.from(root.querySelectorAll('input[name=priorities]:checked'),x=>x.value)
      } else if(['scores','dimensions','alignment'].includes(field)) {
        const n=value==='na'?null:value===''?'':Number(value)
        // Dense arrays keep blank and N/A distinct through JSON serialization.
        if(field==='dimensions') (r.dimensions[k]??=Array(6).fill(''))[i]=n
        else if(n==='') delete r[field][k]
        else r[field][k]=n
      } else if(field==='progress'||field==='priority') r[field][k]=value
      else if(Object.hasOwn(prompts,field)) r[field]=value.slice(0,1000)
      else return
      remember()
    }
    async function click(e) {
      const item=e.target.closest('button[data-la]')
      if(!item || item.disabled || saving) return
      const [action,arg]=item.dataset.la.split(':')
      if(action==='close') return opts.onClose()
      if(action==='plan') return opts.onPlan(copy(current))
      if(action==='home') {current=null; return render()}
      if(action==='open') {current=records.find(x=>x.id===arg);return render()}
      if(action==='keep'||action==='discard') {find('.la-confirm').hidden=action==='keep';return}
      if(action==='resume'||action==='start') {
        if(!r && action==='start') r=create(opts.today,arg)
        if(!r) return
        editing=true
        return move(r.step)
      }
      if(action==='pause'||action==='remove'||action==='save') {
        if(action==='save'&&!valid(r)) return error('Check any missing ratings before saving.')
        saving=true
        const controls=Array.from(root.querySelectorAll('button,select,textarea,input'))
        controls.forEach(el=>el.disabled=true)
        try {
          if(action==='save') {
            await writing
            const saved=snapshot(r)
            if(await opts.onSave(copy(saved))===false) return error('Could not save. Your draft is still available.')
            current=saved
            records.unshift(saved)
            records.sort((a,b)=>b.date.localeCompare(a.date))
            r=null
          } else if(action==='remove') {
            await writing
            if(await opts.onDraft(null)===false) return error('Could not discard the draft. Try again.')
            r=null
          } else if(!await remember()) return
          editing=false
          render()
        } catch {
          error('Could not finish saving. Please try again.')
        } finally {
          saving=false
          controls.forEach(el=>el.disabled=false)
        }
        return
      }
      if(!editing) return
      if(action==='rate') {
        r.overall=Number(arg)
        root.querySelectorAll('.la-scale button').forEach(b=>b.setAttribute('aria-pressed',String(b===item)))
        find('.la-answer').textContent=anchor[r.overall]
        error('')
        return remember()
      }
      if(action==='edit-ratings') {
        showRatings=!showRatings
        render(false)
        find(showRatings?'[data-la="rating:0"]':'[data-la="edit-ratings"]')?.focus()
        return
      }
      if(action==='rating') {
        r.revising='ratings'
        return move(Number(arg))
      }
      if(action==='back') return move(r.step-1)
      if(action!=='results' && action!=='next' && action!=='review') return
      const step=pages(r)[r.step]
      if(step.ready&&!step.ready()) {
        const first=Array.from(root.querySelectorAll('select')).find(el=>el.value==='')
        if(r.step===0) return error('Choose an overall rating from 0 to 10.')
        if(!first) return error('Choose a rating for at least one area.')
        error('Choose a response for each item. Use N/A if a rating does not apply.')
        first.focus()
        return
      }
      if(r.step===1) r.priorities=r.priorities.filter(id=>scored(r.scores[id]))
      if(action==='results') return move(pages(r).findIndex(s=>s.name==='Assessment results'))
      move(action==='review'?pages(r).length-1:r.step+1)
    }
    root.onclick=click
    root.oninput=onChange
    root.onchange=onChange
    render(false)
  }
  return {areas, recommended, create, valid, average, mount}
})()

;
'use strict'
// Work back from an outcome. Only the host can save plans and schedule actions.
window.CompassPlan = (() => {
  const horizons = [
    ['annual', 'Year', 'What will be different a year from now?'],
    ['quarter', 'Quarter', 'What would be a meaningful result in 90 days?'],
    ['month', 'Month', 'Which milestone will I reach this month?'],
    ['week', 'Week', 'What will I finish in Weekly Focus?'],
    ['task', 'Day', 'What is my next concrete action?']
  ]
  const examples = {
    'career/Independence': [
      'Take a two-week vacation without managing daily operations.',
      'Let the team handle routine decisions on its own for five workdays.',
      'Hand off routine lead follow-up and test the process for one full day.',
      'Agree with the team on which decisions need my input.',
      'List the three lead follow-up decisions my team most often asks me to make.'
    ],
    'caregiving/Companionship': [
      'Make regular time together beyond errands and appointments.',
      'Find a twice-monthly routine we both look forward to.',
      'Try two outings and find out which one we want to repeat.',
      'Spend an unhurried afternoon together.',
      'Call my parent and ask what would be fun to do together this weekend.'
    ],
    'quality/Creativity': [
      'Create and print a book of twelve travel stories to share with family.',
      'Finish the first three stories for a travel photo book.',
      'Complete a four-page travel story.',
      'Finish the first page with photos and captions.',
      'Choose five favorite travel photos for the first page of my photo book.'
    ]
  }
  // A small practice and a first step for each dimension, in assessment order.
  const practices = {
    health: [
      ['make time for physical well-being', 'List two activities that leave me feeling well.'],
      ['protect a break when my energy dips', 'Block ten minutes for a break during my usual afternoon slump.'],
      ['make movement enjoyable', 'Pick an activity I enjoy and block time for it.'],
      ['plan a meal I look forward to', 'Choose a recipe and list the ingredients I need.'],
      ['make space for rest before bed', 'Choose one evening task to move earlier.'],
      ['appreciate what my body can do', 'Write down one thing my body made possible today.']
    ],
    intellectual: [
      ['explain an idea in my own words', 'Record a one-minute explanation of something I recently learned.'],
      ['explore an unfamiliar question', 'Write down a question I keep coming back to.'],
      ['learn a new skill', 'Choose one skill and bookmark a first lesson.'],
      ['work through a challenging problem', 'Pick a problem and write down what makes it difficult.'],
      ['question one assumption', 'Write down evidence that would change my mind about a decision.'],
      ['put a new idea into practice', 'Choose one idea from my reading and name a way to test it.']
    ],
    emotional: [
      ['name what I am feeling', 'Write down a feeling and what happened just before it.'],
      ['acknowledge a difficult feeling without judgment', 'Describe a recent feeling without labeling it good or bad.'],
      ['pause before a difficult response', 'Choose one conversation where taking a pause could help.'],
      ['make time for a small pleasure', 'Set aside ten minutes for something I enjoy.'],
      ['protect a quiet moment', 'Choose a quiet place for a short break today.'],
      ['reflect on how I recovered from a setback', 'Note one thing that helped me through a previous setback.']
    ],
    character: [
      ['keep one small daily promise', 'Choose a five-minute habit and a cue to start it.'],
      ['put things back in their places', 'Choose a permanent home for three frequently misplaced things.'],
      ['offer practical help', 'Ask a friend what would make their week easier.'],
      ['share a lighthearted moment', 'Send a funny memory to someone who was there.'],
      ['recognize when I have done enough', 'Set a stopping point for one open-ended task.'],
      ['follow through on a difficult decision', 'Choose one unresolved decision and take the first step.']
    ],
    spiritual: [
      ['explore a question about existence', 'Write down one question about the universe I want to understand.'],
      ['reflect on the nature of awareness', 'Observe my thoughts for five minutes and record what surprised me.'],
      ['reflect on how I use my limited time', 'Write down one experience I would regret postponing.'],
      ['notice what gives my days meaning', 'Describe a moment that felt meaningful this week.'],
      ['practice living with uncertainty', 'Name one unanswered question I can set aside today.'],
      ['apply my philosophy to a decision', 'Write down a principle to guide one choice I face today.']
    ],
    love: [
      ['listen to each other without distractions', 'Ask my partner when we could have an uninterrupted conversation.'],
      ['offer the kind of help my partner wants', 'Ask what would make this week easier.'],
      ['make time for closeness', 'Choose one evening activity we both enjoy.'],
      ['keep an agreement we make together', 'Check in about an outstanding promise.'],
      ['protect time for our individual interests', 'Discuss one personal activity each of us wants to make time for.'],
      ['make room for our differences', 'Notice one preference I can respect without needing to share it.']
    ],
    caregiving: [
      ['spend unhurried time together', 'Ask my parent what would be fun to do together.'],
      ['listen to a family story', 'Ask my parent about a favorite childhood memory.'],
      ['help with a practical need', 'Ask which errand or household task would be most helpful.'],
      ['pause before responding', 'Choose a calm response to a recurring frustration.'],
      ['try a new outing together', 'Find two accessible places to visit together.'],
      ['express gratitude to my parent', 'Share a specific memory of something I appreciate.']
    ],
    social: [
      ['make time for a close friend', 'Invite a close friend to have a long conversation.'],
      ['join a shared-interest activity', 'Find a local activity I would like to try.'],
      ['ask for support when I need it', 'Identify a friend I could ask for help and reach out.'],
      ['make space for mutual care', 'Ask a friend about something important in their life and share my own update.'],
      ['plan something playful with friends', 'Invite a friend to try a fun activity together.'],
      ['balance company and solitude', 'Mark one social block and one quiet block on my calendar.']
    ],
    financial: [
      ['check in on everyday expenses', 'List recurring expenses I want to understand better.'],
      ['review my retirement plans', 'Write down a question for my next retirement review.'],
      ['review progress toward a savings goal', 'Find the latest figure I use to track that goal.'],
      ['review where my money goes', 'Set aside fifteen minutes to review recent spending.'],
      ['keep financial records organized', 'Make a list of financial documents I still need to organize.'],
      ['check my emergency preparations', 'List essential documents and where to find them.']
    ],
    career: [
      ['review profitability by project', 'Choose one completed project and list its direct costs.'],
      ['delegate a recurring decision', 'Name a routine decision I can hand off.'],
      ['simplify a repetitive process', 'List three manual steps in a routine workflow.'],
      ['make time for work I enjoy', 'Identify a task I enjoyed last week and reserve time for another.'],
      ['protect a flexible block in my schedule', 'Choose a meeting that could become an asynchronous update.'],
      ['track work hours alongside results', 'Estimate the hours spent on my three largest tasks last week.']
    ],
    quality: [
      ['improve one area of my home', 'Choose one corner to refresh and take a before photo.'],
      ['explore a new destination', 'Shortlist two places I would enjoy visiting.'],
      ['protect time for a hobby', 'Reserve half an hour for a favorite hobby.'],
      ['try something new', 'Choose a local experience I have never tried.'],
      ['remove a source of daily clutter', 'Clear one small surface I use every day.'],
      ['finish a small creative project', 'Gather materials for a first draft.']
    ],
    vision: [
      ['describe my ideal future', 'Write three details of a typical day in my ideal life.'],
      ['align my schedule with my values', 'Choose a value and identify a calendar entry that supports it.'],
      ['focus on what matters most', 'Pick one activity to stop or postpone this week.'],
      ['connect two life goals', 'Identify a shared activity that supports two different goals.'],
      ['break a goal into dated steps', 'Write the next milestone for one active goal.'],
      ['complete one meaningful next step', 'Choose a priority and spend ten minutes on its first task.']
    ]
  }
  function suggest(area, dimension) {
    const i = area.dims.findIndex(d => d.name === dimension)
    const preset = examples[area.id + '/' + dimension]
    const [habit, first] = practices[area.id]?.[i] || ['review my priorities', 'Choose my next action.']
    const phrases = preset || [
      `Build a lasting routine to ${habit}.`,
      `During 8 of the next 12 weeks, ${habit}.`,
      `Find two opportunities to ${habit} and note what worked.`,
      `${habit[0].toUpperCase() + habit.slice(1)} and record how it went.`,
      first
    ]
    return Object.fromEntries(horizons.map(([key], index) => [key, phrases[index]]))
  }
  function monthEnd(date) {
    const [year, month] = date.split('-').map(Number)
    return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
  }
  const isoDate = d => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d
  const showDate = d => isoDate(d) ? new Date(d).toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'}) : ''
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]))
  const button = (key, label, value = '', style = 'le-ghost') =>
    `<button type="button" class="${style}" data-cp="${key}" value="${esc(value)}">${esc(label)}</button>`
  const select = (key, title, list, value, empty) => {
    const options = list.map(x => [x.id, x.title])
    if (empty) options.unshift(['', empty])
    if (value && !options.some(([id]) => id === value)) options.push([value, 'Previous selection unavailable'])
    return `<label class="le-field">${title}<select name="${key}">${options.map(([id, text]) =>
      `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`
  }
  const currentDate = p => isoDate(p.scheduledDate) ? p.scheduledDate : p.date
  function reviewFlag(p, today) {
    if (p.due < today) return 'Milestone date passed. Review the outcome.'
    if (p.status === 'Completed') return 'Action complete. Choose a next step.'
    if (currentDate(p) < today) return 'Action date passed. Check progress or reschedule.'
    if (currentDate(p) > p.due) return 'Action moved past the milestone. Review the dates.'
    if (p.status === 'Needs review') return 'Review this action in Follow-through.'
    if (p.status !== 'Scheduled') return 'Action not yet scheduled.'
    return ''
  }

  function mount(el, options) {
    const { today, areas, record, plans = [], goals = [], commitments = [] } = options
    const lookup = id => areas.find(a => a.id === id)
    const active = id => plans.find(p => p.area === id)
    const approved = (record?.priorities || []).filter(lookup)
    const room = plans.length < 3
    const node = document.createElement('section')
    node.className = 'cp-view le-length'
    el.replaceChildren(node)
    const find = selector => node.querySelector(selector)
    const field = name => find(`[name="${name}"]`)
    const original = id => plans.find(p => p.id === id)
    const opened = original(options.openId)
    let plan = options.draft ? {...options.draft} : opened ? {...opened} : null
    let dirty = !!options.draft
    let busy = false
    const generated = new Set()
    function priorityText(id) {
      const score = record?.scores?.[id]
      return esc(lookup(id)?.name || id) + (typeof score === 'number' ? ` · ${score}/10` : '')
    }
    function direction(id) {
      const goal = goals.find(g=>g.id===id)
      if (!goal) return ''
      const chain = [...(goal.parents||[])]
      if (goal.horizon && goal.horizon!=='Annual') chain.push({label:goal.horizon,title:goal.title})
      return chain.length?'<dl>'+chain.map(g=>'<div><dt>'+esc(g.label)+'</dt><dd>'+esc(g.title)+'</dd></div>').join('')+'</dl>':''
    }
    function summary(p) {
      const warning = reviewFlag(p, today)
      const moved = currentDate(p) !== p.date
      return `<article class="cp-summary">
        <div class="cp-line"><h3>${priorityText(p.area)}</h3><span class="cp-chip">${esc(p.status || 'Planned')}</span></div>
        <p class="cp-muted">${esc(p.dimension)} · ${moved ? 'Moved to ' : ''}${showDate(currentDate(p))}</p>
        <p class="cp-task">${esc(p.task)}</p>
        ${warning ? `<p class="cp-note">${warning}</p>` : ''}
        <details><summary>Why this matters</summary>${direction(p.goal)}<dl>${horizons.slice(0,4).reverse().map(([k,label]) =>
          `<div><dt>${label}</dt><dd>${esc(p[k])}${k === 'month' ? ' · ' + showDate(p.due) : ''}</dd></div>`).join('')}</dl></details>
        <div class="cp-buttons">
          ${button('edit', 'Review plan', p.id, 'le-go')}
          ${button('next', 'Plan next action', p.id)}
          ${options.onArchive ? button('archive', 'Archive', p.id, 'cp-link') : ''}
        </div>
      </article>`
    }
    function overview() {
      const pending = approved.filter(id => !active(id))
      const remaining = areas.filter(a => !active(a.id)).map(a => ({id:a.id, title:a.name}))
      const first = pending[0] || remaining[0]?.id
      return `<div class="cp-line"><h2>My priorities</h2><span class="cp-chip">${plans.length} of 3</span></div>
        ${options.onDirection ? `<div class="cp-review">
          <div class="cp-buttons">${button('direction','Life Vision & Goals','','le-link')}</div>
          <p class="cp-muted">Review your values, vision and 5-year and 3-year goals. Then connect a yearly goal to this plan.</p></div>` : ''}
        ${record ? `<div class="cp-review">
          <strong>${esc(record.level)} assessment · ${showDate(record.date)}</strong>
          ${record.improve ? `<p>${esc(record.improve)}</p>` : ''}
          ${pending.length ? `<p class="cp-muted">Still to plan</p>
          <div class="cp-buttons">${pending.map(id => room ? button('start', 'Plan ' + lookup(id).name, id, 'le-go') :
            `<span>${priorityText(id)}</span>`).join('')}</div>` : ''}
        </div>` : ''}
        ${plans.map(summary).join('')}
        ${room ? `<div class="cp-add">${select('area', 'Life area', remaining, first)}
          ${button('add', 'New plan', '', pending.length ? 'le-ghost' : 'le-go')}</div>` :
          `<p class="cp-muted">Archive a priority to make room for another. Existing goals and scheduled actions stay in place.</p>`}
        ${!plans.length ? '<p class="cp-muted">Work back from your yearly goal to one small action. Scheduling is optional.</p>' : ''}
        <div class="cp-buttons">${button('close','Back')}</div>`
    }
    function scheduleNote() {
      return (plan.goal ? 'Scheduling adds the milestone to the selected goal.' : 'Scheduling creates a yearly goal with this milestone.') +
        ' It adds the 90-day outcome to the quarterly dashboard and links Weekly Focus and a daily intention for the selected date. Earlier actions stay in place.'
    }
    function editor() {
      const area = lookup(plan.area)
      const source = plan.assessment && plan.assessment === record?.id ? record : null
      const dims = area.dims.map(({name, zh}, i) => {
        const score = source?.dimensions?.[area.id]?.[i]
        return {id:name, title:name + ' ' + zh + (typeof score === 'number' ? ` · ${score}/10` : score === null ? ' · N/A' : '')}
      })
      const prompts = suggest(area,plan.dimension)
      const choices = goals.map(g=>({id:g.id,title:[g.horizon,g.title].filter(Boolean).join(' · ')}))
      const linked = select('goal', 'Life Vision &amp; Goals', choices, plan.goal, 'Create a goal when scheduled')+
        '<div data-direction>'+direction(plan.goal)+'</div>'
      const habit = select('commitment', 'Linked commitment or habit', commitments, plan.commitment, 'None')
      const dateField = (key,title) => `<label class="le-field">${title}<input type="date" name="${key}" value="${esc(plan[key])}"></label>`
      const steps = horizons.map(([key,title,prompt]) =>
        `<div class="cp-step"><div class="cp-step-name">${title}</div><div class="cp-controls">
          ${key==='annual' ? linked : ''}
          <label class="le-field"><span>${prompt}</span>
            <textarea rows="2" name="${key}" maxlength="200" placeholder="${esc(prompts[key])}">${esc(plan[key])}</textarea>
          </label>
          ${key==='month' ? dateField('due','Milestone due') : key==='task' ? dateField('date','Action date') + habit : ''}
        </div></div>`).join('')
      const saved = original(plan.id)
      return `<div class="cp-line"><h2>${esc(area.name)}</h2>${button('back', 'All priorities')}</div>
        ${source ? `<details class="cp-review"><summary>${esc(source.level)} assessment · ${showDate(source.date)}</summary>
          <p>${priorityText(plan.area)}</p>
          ${['goals','preserve','improve','release'].filter(k=>source[k]).map(k =>
            `<p><strong>${k === 'goals' ? 'Annual goals' : k[0].toUpperCase()+k.slice(1)}</strong> ${esc(source[k])}</p>`).join('')}</details>` : ''}
        ${saved && currentDate(saved) !== saved.date ? `<p class="cp-note">Your scheduled action moved to ${showDate(currentDate(saved))}. This plan keeps its original date. Use Follow-through to change the existing action.</p>` : ''}
        <div class="cp-add">${select('dimension', 'Focus dimension', dims, plan.dimension)}
          ${button('suggest','Fill empty steps')}</div>
        <p class="cp-muted" data-hint aria-live="polite">What would make this area one point better? Use your own words or try editable suggestions.</p>
        <div class="cp-steps">${steps}</div>
        <div class="cp-review">
          <strong>Save plan only</strong><p>Keep these steps together without adding anything to your schedule.</p>
          <strong>Save and schedule</strong><p data-scheduling>${scheduleNote()}</p>
          <div class="cp-buttons">${button('save','Save plan only') + button('activate','Save and schedule','','le-go')}</div>
        </div>
        <div class="cp-buttons">${button('back','All priorities')}
          ${saved && options.onArchive ? button('archive','Archive plan',saved.id,'cp-link') : ''}</div>`
    }
    function draw(move = true) {
      node.innerHTML = (plan ? editor() : overview()) + '<p class="le-error" role="alert"></p>'
      if (move) {
        const heading = find('h2')
        heading.tabIndex = -1
        heading.focus({preventScroll:true})
        heading.scrollIntoView?.({block:'nearest'})
      }
    }
    function notice(message) {
      const alert = find('[role="alert"]')
      alert.textContent = message
      if (message) alert.scrollIntoView?.({block:'nearest'})
    }
    function remember() {
      dirty = true
      return options.onDraft?.({...plan})
    }
    function start(id) {
      const area = lookup(id)
      if (!area || active(id) || !room) return
      const idPart = Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('')
      plan = {
        id:'plan-' + idPart, area:id, dimension:area.dims[0].name,
        annual:'', quarter:'', month:'', due:monthEnd(today), week:'', task:'', date:today,
        goal:'', commitment:'', assessment:record?.id || ''
      }
      draw()
    }
    function update(event) {
      const {name, value} = event.target
      if (!plan || busy || !name || value === plan[name]) return
      notice('')
      plan[name] = value
      generated.delete(name)
      if (name === 'dimension') {
        const prompts = suggest(lookup(plan.area), value)
        for (const [k] of horizons) {
          field(k).placeholder = prompts[k]
          if (generated.has(k)) field(k).value = plan[k] = prompts[k]
        }
        find('[data-hint]').textContent = generated.size ? 'Updated suggested steps. Your own wording stays the same.' : 'Use your own words or fill empty steps with editable suggestions.'
      }
      if (name === 'goal') {
        const goal = goals.find(g => g.id === value)
        find('[data-direction]').innerHTML=direction(value)
        if (goal && (!goal.horizon || goal.horizon==='Annual') && (!plan.annual.trim() || generated.has('annual'))) {
          field('annual').value = plan.annual = goal.title.slice(0,200)
          generated.delete('annual')
        }
        find('[data-scheduling]').textContent = scheduleNote()
      }
      remember()
    }
    function applySuggestions() {
      const prompts = suggest(lookup(plan.area), plan.dimension)
      let count = 0
      for (const [k] of horizons) if (!plan[k].trim()) {
        field(k).value = plan[k] = prompts[k]
        generated.add(k)
        count++
      }
      find('[data-hint]').textContent = count ? 'Review and edit these suggestions before saving.' : 'All steps have text. Clear a step to try a suggestion.'
      if (count) remember()
    }
    function validate(schedule) {
      if (!original(plan.id) && (!room || active(plan.area))) return 'This area or all three priority slots are already in use.'
      if (!lookup(plan.area)?.dims.some(d => d.name === plan.dimension)) return 'Choose a focus dimension.'
      for (const [key,label] of horizons) {
        if (!plan[key].trim() || plan[key].trim().length>200) {
          field(key).focus()
          return `Enter the ${label.toLowerCase()} step in 200 characters or fewer.`
        }
      }
      if (!isoDate(plan.due) || !isoDate(plan.date)) return 'Choose both the milestone date and the action date.'
      if (plan.date > plan.due) return 'Choose an action date on or before the milestone date.'
      if (schedule && plan.date < today) return 'Choose today or a later date to schedule this action.'
      if (schedule && plan.goal && !goals.some(g=>g.id===plan.goal)) return 'Choose an available goal or create a new one.'
      if (schedule && plan.commitment && !commitments.some(c=>c.id===plan.commitment)) return 'Review the unavailable commitment before scheduling.'
      return ''
    }
    async function submit(action, data) {
      busy = true
      node.setAttribute('aria-busy','true')
      node.inert = true
      try {
        await action(data)
      } catch (error) {
        notice(error?.message || 'Could not save this change. Review your plan and try again.')
      } finally {
        node.inert = false
        node.removeAttribute('aria-busy')
        busy = false
      }
    }
    node.oninput = node.onchange = update
    node.onclick = async event => {
      const b = event.target.closest('[data-cp]')
      if (!b || busy) return
      const op = b.dataset.cp
      const saved = original(b.value)
      if (op === 'close') return options.onClose()
      if (op === 'direction') return options.onDirection?.()
      if (op === 'add' || op === 'start') return start(op === 'add' ? field('area').value : b.value)
      if (op === 'archive' && saved) return submit(options.onArchive, saved)
      if (op === 'edit' || op === 'next') {
        if (!saved) return
        plan = {...saved}
        if (op === 'next') {
          plan.task = ''
          plan.date = today
          if (plan.due < today) {
            plan.due = monthEnd(today)
            plan.month = ''
            plan.week = ''
          }
          remember()
        }
        draw()
        if (op === 'next') field(plan.month ? 'task' : 'month').focus()
      } else if (op === 'suggest') applySuggestions()
      else if (op === 'back' || op === 'discard') {
        if (op === 'back' && dirty) {
          find('[role="alert"]').innerHTML = `<div class="cp-review">Return to all priorities and discard these unsaved edits?
            <div class="cp-buttons">${button('keep','Keep editing') + button('discard','Discard edits')}</div></div>`
          find('[data-cp="keep"]').focus()
          return
        }
        if (dirty) await options.onDraft?.(null)
        dirty = false
        generated.clear()
        plan = null
        draw()
      } else if (op === 'keep') notice('')
      else if (op === 'save' || op === 'activate') {
        const error = validate(op === 'activate')
        if (error) return notice(error)
        const data = {...plan}
        for (const [key] of horizons) data[key] = data[key].trim().replace(/[\r\n]+/g,' ')
        return submit(op === 'activate' ? options.onActivate : options.onSave, data)
      }
    }
    draw(false)
  }
  return {mount, suggest}
})()

;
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

  // A moved intention keeps its original priority ID, even across weeks.
  function priorityIndex(data) {
    const priorities = new Map()
    for (const [key,record] of Object.entries(data.focus||{})) {
      if (!key.startsWith('week:')) continue
      for (const priority of record.items) priorities.set(priority.id,{priority,date:key.slice(5)})
    }
    return priorities
  }
  function priorityForItem(data,item,index) {
    if (item.priority) return (index||priorityIndex(data)).get(item.priority)
  }
  function linkedGoals(data,item,priority) {
    return [...new Set([item.goal,priority?.goal])].filter(id=>id && Object.hasOwn(data.goals||{},id) && data.goals[id])
  }
  function goalIdsForItem(data,item,index) {
    return linkedGoals(data,item,priorityForItem(data,item,index)?.priority)
  }
  function goalForItem(data,item,index) {
    return goalIdsForItem(data,item,index)[0]||''
  }
  function trace(data,item,esc,link,index) {
    const plan = data.compassPlans?.[item.compass]
    const p = plan && [plan,...(plan.history||[])].find(v=>v.dayItem===item.id || v.weekItem===item.id)
    const {priority,date} = priorityForItem(data,item,index)||{}
    const db = data.valuesLibrary||{}
    const goals = new Set(), refs = new Set()
    const collect = key => {
      for (const id of db[key]?.refs||[]) {
        refs.add(id)
        if (db[id]?.kind==='principle')
          for (const value of db[id].refs||[]) if (db[value]?.kind==='value') refs.add(value)
      }
    }
    const follow = id => {
      if (id) for (const key of Journal.goalPath(data.goals,id)) goals.add(key)
    }
    const items = priority ? [item,priority] : [item]
    for (const id of linkedGoals(data,item,priority)) follow(id)
    follow(p?.goal)
    for (const x of items) {
      collect('item:'+x.id)
      if (!x.plan) continue
      collect('plan:'+x.plan)
      const alignment = data.commitments?.[x.plan]?.plan?.alignment?.at(-1)
      if (!alignment?.independent) for (const id of alignment?.ids||[]) follow(id)
    }
    for (const id of goals) collect('goal:'+id)

    const lines = []
    if (priority && (!p || priority.title===p.week))
      lines.push(['This week',link('fwOpen',priority.title,'fwWeek:'+date)])
    else if (p) lines.push(['This week',esc(p.week)])
    if (p) lines.push(['This month',esc(p.month+' · '+p.due)])
    const quarter = p?.quarter || item.quarter || priority?.quarter
    if (quarter) lines.push(['This quarter',esc(quarter)])
    // Keep the original Compass plan text when the linked goal has since changed.
    if (p && data.goals?.[p.goal]?.title!==p.annual) lines.push(['This year',esc(p.annual)])
    for (const id of goals) {
      const g = data.goals[id]
      const title = id==='vision'?'Vision':g.horizon||'Goal'
      const reason = g.why && g.why!==p?.dimension ? '<div class="le-mini">'+esc(g.why)+'</div>' : ''
      lines.push([title,link('seeGoal',g.title||title,id)+reason])
    }
    for (const [kind,label] of [['principle','Principles'],['value','Values']]) {
      const ids = [...refs].filter(id=>db[id]?.kind===kind)
      if (ids.length) lines.push([label,ids.map(id=>link('pvDetail',db[id].title,id)).join('')])
    }
    if (!lines.length) return ''
    return '<details class="lc-plan-trace"><summary>Why this matters'+(p?.dimension?' · '+esc(p.dimension):'')+'</summary><dl>'+
      lines.map(([k,html])=>'<dt>'+esc(k)+'</dt><dd>'+html+'</dd>').join('')+'</dl>'+
      (p && data.lifeAssessments?.[p.assessment]?link('lifeAssessment','View assessment',p.assessment):'')+
      (p && !plan.archived?link('lifePlan','Review plan',p.id):'')+'</details>'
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
    // The guided plan always includes an annual outcome. Keep shorter goals
    // in their own period or in the weekly and daily focus editors.
    const goals=Object.entries(data.goals||{}).filter(([id,g])=>id!=='vision' && g.status==='Active' &&
      Journal.goalHorizons.indexOf(g.horizon)<=Journal.goalHorizons.indexOf('Annual'))
      .map(([id,g])=>({id,title:g.title,horizon:g.horizon||'Annual',
        parents:Journal.goalPath(data.goals,id).slice(1).reverse().map(key=>{
          const parent=data.goals[key]
          return {label:key==='vision'?'Vision':parent.horizon||'Goal',title:parent.title}
        })}))
    const commitments=Object.entries(data.commitments||{}).filter(([,r])=>r.plan?.status==='Active')
      .map(([id,r])=>({id,title:r.plan.title}))
    const record = records.find(r=>r.id===(draft?.assessment||assessment||data.compassPlans?.[ref]?.assessment)) ||
      records.find(r=>r.priorities.length) || records[0] || null
    CompassPlan.mount(el,{today:now,areas:LifeAssessment.areas,record,plans,draft:copy(draft||null),
      goals,commitments,openId:ref,onClose,onDraft,onDirection:()=>open('vision',''),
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
  return {mount,trace,priorityIndex,goalIdsForItem,goalForItem,operation,status,active}
})()

;
;(() => {
  'use strict'
  const app = document.getElementById('le-journal'),
    $ = (s) => app.querySelector(s)
  const heading = $('#le-heading'),
    main = $('#le-content'),
    info = $('#le-status')
  const scroller = $('#le-scroll')
  let toast
  function notify(text) {
    clearTimeout(toast)
    info.textContent = text
    if (text)
      toast = setTimeout(() => {
        info.textContent = ''
      }, 2100)
  }
  const icons = {
    sync: 'M3 10a9 9 0 0 1 16-4l2 3m0-6v6h-6M21 14a9 9 0 0 1-16 4l-2-3m0 6v-6h6',
    grid: 'M4 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM15 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM4 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM15 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z',
    journal:
      'M5.5 3H19q1 0 1 1v16q0 1-1 1H5.5Q3 21 3 18.5v-13Q3 3 5.5 3ZM8 3v18M3 7H1.8M3 12H1.8M3 17H1.8M12 7.5h4',
    calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 2v5m10-5v5M3 10h18m-13 5 2.8 2.6L16 13',
    plus: 'M12 5v14M5 12h14',
    left: 'm15 6-6 6 6 6',
    right: 'm9 6 6 6-6 6',
    down: 'm6 9 6 6 6-6',
    arrow: 'M4 12h16m-6-6 6 6-6 6',
    back: 'M20 12H4m6-6-6 6 6 6',
    close: 'm6 6 12 12M6 18 18 6',
    search: 'M17 10.5a6.75 6.75 0 1 1-13.5 0 6.75 6.75 0 1 1 13.5 0Zm-2 4.75 5.5 5.5',
    bookmark: 'M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.5L5 21V5Z',
    people:
      'M15 20v-1a4.5 4.5 0 0 0-4.5-4.5H6A4 4 0 0 0 2 18.6V20M12 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.6 3.6 0 0 1 0 7m2 3a5 5 0 0 1 4 5v1',
    clock: 'M3 11a9 9 0 1 1 2.4 7M3 5v6h6m3-4v5l3 2',
    pen: 'm4 16 12-12q1.5-1.5 3 0l1 1q1.5 1.5 0 3L8 20l-5 1 1-5Zm10-10 4 4M13 21h8',
    sun: 'M12 2v3M2 12h3m14 0h3m-10 7v3M5 5l2 2M5 19l2-2M17 7l2-2m-2 12 2 2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z',
    heart: 'M12 21 3.7 12.6C-1.8 6 7 0 12 6.5 17 0 25.8 6 20.3 12.6L12 21Z',
    health: 'M2 12h5l3-9 4 18 3-9h5',
    shieldCheck: 'M12 2L3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
    visionTarget: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 12h.01',
    book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
    work: 'M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM8 7V5q0-2 2-2h4q2 0 2 2v2M2 12q9 4 20 0m-10 0v3',
    money: 'M19 8V4L5 5a2 2 0 0 0 0 4h16v11H5q-2 0-2-2V7m18 6h-4v3h4',
    home: 'M2 11 12 3l10 8M5 10v10h5v-6h4v6h5V10',
    leaf: 'M3 21 14 10m-8 9C1 4 15 7 21 3c0 9-1 18-15 16Z',
    star: 'M12 2Q12 12 2 13q10 0 10 9 0-9 10-9Q12 12 12 2Zm7 0v6m-3-3h6',
    check: 'M4 12l5 5L20 6',
    compare: 'M3 4h18v16H3ZM12 4v16',
    merge: 'M5 20v-3q0-3 3-5l4-3V3m7 17v-3q0-3-3-5l-4-3M7 8l5-5 5 5',
  }
  const I = (key, size = 17) =>
    `<svg class="le-i" style="--isz:${size}px" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`
  const esc = (x) =>
    String(x ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;')
  const btn = (act, html, cls = '', val = '', attr = '') =>
    `<button type="button" class="${cls} cursor-interaction" data-do="${act}" data-value="${esc(val)}" ${attr}>${html}</button>`
  const iconBtn = (act, ico, label, val = '', size = 18, cls = 'le-icon', attr = '') =>
    btn(act, I(ico, size), cls, val, `aria-label="${esc(label)}" ${attr}`)
  // Reorder display copies only, including older snapshots and filtered lists.
  const defaultAreas = [
    'Health',
    'Character',
    'Intellectual',
    'Career',
    'Financial',
    'Love',
    'Parent',
    'Social',
    'Emotional',
    'Spiritual',
    'Quality of Life',
    'Life Vision',
  ]
  const areaRank = new Map(defaultAreas.map((name, i) => [name, i]))
  const orderAreas = window.orderLifeAreas = (items, name = x => x) => {
    const rank = value => areaRank.get(value) ?? defaultAreas.length
    return [...items].sort((a, b) => {
      const left = name(a), right = name(b)
      return rank(left) - rank(right) || String(left).localeCompare(String(right), 'en')
    })
  }
  // Life Area artwork. Each symbol uses a single compound path on a 24-unit grid.
  const areaArt = new Map([
    ['Health', ['#00ad88','#006953','#64dfbf','M12 6C12 3 14 1 18 1Q17 6 12 6ZM12 7.7C3 3-1 13 5 21Q8 24 12 21Q16 24 19 21C25 13 21 3 12 7.7ZM8 14a1.2 2.6 0 1 0 2.4 0a1.2 2.6 0 1 0-2.4 0M13.6 14a1.2 2.6 0 1 0 2.4 0a1.2 2.6 0 1 0-2.4 0']],
    ['Character', ['#4061d9','#31489f','#aabcff','M5 2H19V4H23C23 11 21 13 17 14L13.5 16V19H17L18 22H6L7 19H10.5V16L7 14C3 13 1 11 1 4H5ZM5 6H3Q3 10 6 11ZM19 6L18 11Q21 10 21 6Z']],
    ['Intellectual', ['#f48c48','#934311','#ffbf92','M8 23V19H5Q4 19 4 17V15L1.5 14L4 9A9 9 0 1 1 20 15L19 17V23ZM12 4C9 3 7 5 8 7C5 8 7 12 10 11L12 13V9L10 8V6.5L12 7.5ZM13.5 4V10L16 8V9.7L13.5 12Q16 16 17 12C21 12 21 8 19 7Q19 3 13.5 4Z']],
    ['Career', ['#18aed1','#006885','#75dcfa','M3 3H21Q23 3 23 5V17Q23 19 21 19H15V21H18V22H6V21H9V19H3Q1 19 1 17V5Q1 3 3 3ZM3 5V15H21V5Z']],
    ['Financial', ['#ecae00','#785300','#ffdb6d','M12 1L23 7V8H1V7ZM3 9H6V18H3ZM8 9H11V18H8ZM13 9H16V18H13ZM18 9H21V18H18ZM2 19H22V20H2ZM1 21H23V23H1Z']],
    ['Love', ['#ee454c','#ab252f','#ff9ca7','M12 22C9 20 1 14 1 8C1 1 9 0 12 5C15 0 23 1 23 8C23 14 15 20 12 22Z']],
    ['Parent', ['#ed3976','#ac2054','#ff9abb','M3 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0M17 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0M10.5 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M0 13L3 7H7L10.8 13H13.2L17 7H21L24 13L22.4 14L20 10V14L22 22H20L19 16L17 22H15L18 14V10L14 15L14.8 22H13L12 18L11 22H9.2L10 15L6 10V14L9 22H7L5 16L4 22H2L4 14V10L1.6 14Z']],
    ['Social', ['#ef8081','#973c43','#ffb1b3','M2 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M1 21V15Q1 10 5 10C9 10 8 16 12 16C16 16 15 10 19 10Q23 10 23 15V21H16V17Q12 20 8 17V21Z']],
    ['Emotional', ['#af527e','#82355b','#f1a4c6','M0 5L12 2L14 10Q15 16 9 19Q3 19 2 13ZM3 9L6 8L5 7L3 7.5ZM8 7.5L11 7L10 5.7L8 6ZM5 12Q9 18 12 10ZM14 5L24 8L22 16Q20 23 14 22L11 20Q17 16 15.5 10ZM16.5 10L19 11L19 9.5L17 9ZM20 11L22 12V10L20.5 10ZM14.5 18Q18 16 20 20Q19 13 14.5 18Z']],
    ['Spiritual', ['#8171de','#5640a3','#c1b5ff','M9.5 4a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M1 9L5 12L9 8H15L19 12L23 9L24 11L19 15L15 12V17H21Q22 19 19 20L12 22L5 20Q2 19 3 17H9V12L5 15L0 11Z']],
    ['Quality of Life', ['#da8568','#904531','#ffb799','M1.65 12a10.35 10.35 0 1 0 20.7 0a10.35 10.35 0 1 0-20.7 0ZM7 12a5 10.35 0 1 0 10 0a5 10.35 0 1 0-10 0ZM12 1.65v20.7M1.65 12h20.7M3 7h18M3 17h18',1.25]],
    ['Life Vision', ['#89898e','#515158','#c7c7ca','M11 1H13V3H20L23 6L20 9H13V11H20V17H13V21H17V23H7V21H11V17H4L1 14L4 11H11V9H4V3H11Z']]
  ])
  const areaSymbol = ([color,,,path,strokeWidth], size) =>
    `<svg class="le-i le-area-symbol" style="--isz:${size}px" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" aria-hidden="true"><path ${strokeWidth ? `fill="none" stroke="${color}" stroke-width="${strokeWidth}"` : 'fill-rule="evenodd"'} d="${path}"/></svg>`
  // End Life Area artwork
  const paintKey = [...areaArt.values()]
  function areaPaint(i) {
    const known = areaArt.get(areas[i])
    if (known) return known
    // Imported names can appear at different positions on different devices.
    const name = areas[i]
    if (!name) return paintKey[Math.max(0, i) % paintKey.length]
    let hash = 0
    for (const ch of name.normalize('NFC')) hash = (hash * 31 + ch.codePointAt(0)) >>> 0
    return paintKey[hash % paintKey.length]
  }
  const ac = (a) =>
    `--dot:${areaPaint(a)[0]};--tint:light-dark(${areaPaint(a)[1]},${areaPaint(a)[2]})`
  const primaryTabs = {today:'Today',timeline:'Timeline',areas:'Life Areas',year:'Review'}
  const navs = window.LifeJournalWeb ? { dashboard:'Dashboard', timeline: 'Timeline', people: 'People', areas: 'Life areas', year: 'Year in review' } : {...primaryTabs,people:'People'}
  const uniq = (arr) => [...new Set(arr)]
  const num = (n, noun, pl = noun + 's') => n + ' ' + (n === 1 ? noun : pl)
  const memories = (n) => num(n, 'memory', 'memories')
  const ordered = () => stories
  const years = () => uniq(months().map((m) => m.slice(0, 4)))
  const months = () => monthIndex
  const byPeriod = (p) => ordered().filter((x) => x.period.startsWith(p))
  const byPerson = (p) => personMap.get(p) || []
  const byTopic = (t) => ordered().filter((x) => x.topic === t)
  const people = () => personIndex
  const names = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ]
  const mo = (p) => names[Number(p.slice(5, 7)) - 1] || 'Yearly notes'
  const monthLabel = (p) => mo(p) + ' ' + p.slice(0, 4)
  const longdate = (d) => mo(d) + ' ' + Number(d.slice(8)) + ', ' + d.slice(0, 4)
  const day = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })
  const totals = (items) =>
    memories(items.length) + ' across ' + num(uniq(items.flatMap((e) => e.tags)).length, 'life area')
  const get = (id) => stories.find((x) => x.id === id)
  const label = (s, small = false) => `<span class="${small ? 'le-mini' : 'le-kicker'}">${esc(s)}</span>`
  const badgePaint = id => `${ac(id)};--area-ink:var(--tint);--area-bg:color-mix(in srgb, var(--dot) 13%, light-dark(white, var(--paper)))`
  const areaIcon = (a, size = 17) => areaSymbol(areaPaint(a), size)
  const tag = (a) =>
    btn('area', areaIcon(a) + esc(areas[a]), 'le-tag', a, `style="${badgePaint(a)}"`)
  const star = (x) =>
    iconBtn(
      'bookmark',
      'bookmark',
      x.fav ? 'Remove bookmark' : 'Bookmark this memory',
      x.id,
      18,
      'le-icon le-star',
      `aria-pressed="${x.fav}"`,
    )
  const journalLabel = (x) => {
    if (!x.journal) return ''
    const t = x.raw.entryTime
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return 'Journal'
    const hour = Number(t.slice(0, 2))
    return 'Journal · ' + (hour % 12 || 12) + t.slice(2) + (hour < 12 ? ' AM' : ' PM')
  }
  const untagged = () => ordered().filter(x => x.journal && !x.entryTags.length)
  function mountTagSuggestions() {
    const input = main.querySelector('input[name="entryTags"]')
    if (!input) return
    const counts = new Map()
    for (const {name} of replica.view.data.tagCatalog || []) {
      const key = name.toLowerCase()
      counts.set(key,{name,key,count:0})
    }
    for (const x of stories) for (const name of x.entryTags) {
      const key = name.toLowerCase()
      if (!counts.has(key)) counts.set(key, {name, key, count: 0})
      counts.get(key).count++
    }
    const options = [...counts.values()].sort((a,b) => b.count-a.count || a.key.localeCompare(b.key))
    const required = isJournalEditor() || state.view === 'fwEvening'
    const container = document.createElement('div')
    input.closest('label').replaceWith(container)
    input.type = 'hidden'
    const picker = window.JournalPeople.mount(container, {
      tagMode: true, label: required ? 'Tags (required)' : 'Tags',
      value: input.value, names: options.map(option => option.name),
    })
    container.append(input)
    const query = container.querySelector('input[role=combobox]')
    query.setAttribute('aria-required', String(required))
    // Preserve a final typed tag when Done is tapped without pressing Return.
    container.addEventListener('input', event => {
      if (event.target !== input)
        input.value = Journal.entryTags([picker.value(), query.value].join(',')).join(', ')
    })
    if (isJournalEditor() && editor?.syncAreas) {
      const sync = () => editor.syncAreas(input.value)
      container.addEventListener('input', sync)
      sync()
    }
    if (!required || browser) return
    const form = input.form
    const fields = [...form.querySelectorAll(state.view === 'fwEvening'
      ? 'textarea[name^="answer"]' : '[name="title"],textarea[name="notes"]')]
    const panel = document.createElement('section')
    panel.className = 'le-tag-ideas'
    panel.setAttribute('aria-label','Suggested Tags')
    panel.innerHTML = '<strong>Suggested Tags</strong><span class="le-mini">Tap to add</span><div></div>'
    container.append(panel)
    const buttons = panel.querySelector('div')
    const names = options.map(t=>t.name)
    const editing = state.view === 'edit' ? state.ref : null
    const source = stories
    let matches = [], timer
    function display() {
      const selected = new Set(Journal.entryTags(input.value).map(n=>n.toLowerCase()))
      buttons.replaceChildren()
      for (const name of matches.filter(n=>!selected.has(n.toLowerCase())).slice(0,4)) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = '#' + name
        button.setAttribute('aria-label','Add suggested tag ' + name)
        button.onclick = () => picker.suggestTag(name)
        buttons.append(button)
      }
      panel.hidden = !buttons.childElementCount
    }
    function refresh() {
      if (!panel.isConnected) return
      matches = JournalTagSuggestions.find(source,names,editing,fields.map(f=>f.value).join('\n'))
      display()
    }
    function schedule(event) {
      clearTimeout(timer)
      matches = []
      panel.hidden = true
      if (!event.isComposing) timer = setTimeout(refresh,250)
    }
    for (const field of fields) {
      field.addEventListener('input',schedule)
      field.addEventListener('compositionend',schedule)
    }
    container.addEventListener('input',display)
    refresh()
  }
  const labelOrder = new Intl.Collator(undefined, { sensitivity: 'accent' })
  const sortedLabels = values => [...values].sort(labelOrder.compare)
  const sortedAreaIds = ids => orderAreas(ids, i => areas[i])
  function cardPaths(x, areaIds) {
    const groups = new Map(areaIds.map(id => [id, []]))
    const loose = []
    const chip = name => btn('entryTag', '#' + esc(name), 'le-tag le-entry-tag', name)
    for (const name of sortedLabels(hierarchy.specific(x.entryTags))) {
      const id = areas.indexOf(tagAreas.get(name.toLowerCase()))
      const group = groups.get(id) || loose
      for (const path of hierarchy.paths(name)) group.push(path.map(chip))
    }
    const trail = (parts, id) => `<span class="le-trail"${id == null ? '' : ` style="${badgePaint(id)}"`}>` + parts.map((part,i) =>
      i ? '<span class="le-step"><span aria-hidden="true">›</span>' + part + '</span>' : part
    ).join('') + '</span>'
    return [...groups].map(([id, paths]) => paths.length
      ? paths.map(path => trail([tag(id), ...path], id)).join('')
      : tag(id)).join('') + loose.map(path => trail(path)).join('')
  }
  function entryActions(x) {
    return `<details class="le-entry-actions">
      <summary aria-label="Entry actions">⋯</summary>
      <div>${btn('entryHistory','Entry history','le-entry-option',x.id)}
        ${btn('archive','Archive','le-entry-option',x.id)}
        ${btn('askDelete','Delete','le-entry-option le-delete',x.id)}</div>
    </details>`
  }
  function tags(x, actions = false) {
    // Keep the primary area first in the model for the entry accent.
    const areaIds = sortedAreaIds(x.tags)
    return `<div class="le-meta"><div class="le-cats">${x.journal ? label(journalLabel(x), true) : ''}${cardPaths(x, areaIds)}${x.journal && !x.entryTags.length ? btn('edit', '+ Add tag', 'le-missing-tag', x.id) : ''}${x.topic ? btn('topic', esc(x.topic), 'le-topic', x.topic) : ''}</div>${actions ? '<div class="le-entry-tools">'+star(x)+entryActions(x)+'</div>' : star(x)}</div>`
  }
  // Labels are display text only. Navigation, aliases and saved fields use raw names.
  let circleLabels = new Map(), explorerLabels = new Map()
  const relationshipsFor = name => circleLabels.get(name) || []
  const personWithLabels = (name, labels) => {
    const label = labels.join(' · ')
    return label ? name + ' (' + label + ')' : name
  }
  const journalPerson = name => personWithLabels(name, relationshipsFor(name))
  const peerRow = (x) =>
    x.people.length
      ? `<div class="le-peers">${I('people', 16)}<span class="le-names">${sortedLabels(x.people).map((p) => btn('person', esc(p), 'le-person', p)).join('')}</span></div>`
      : ''
  const bulletNotes = Journal.bulletNotes
  const noteHTML = (text) =>
    esc(bulletNotes(text)).replace(/^[ \t]*(•[ \t]*|[-*][ \t]+)/gm, '<span class="le-marker">$1</span>')
  const prose = (x, text) => {
    if (!x.journal && !x.raw.noteFormat) return noteHTML(text)
    if (Journal.styledReview(x.raw.reviewPeriod?.kind) && !x.raw.noteFormat) return Journal.answerHTML(text,esc)
    if (x.raw.focusDate && !x.raw.noteFormat) {
      const reflection = Journal.reflectionHTML(text, esc)
      if (reflection) return reflection
    }
    const html = x.raw.noteFormat ? renderJournalText(text, x.raw.noteFormat, esc, false) : esc(text)
    // A single Return and older blank-line separators each get one gap.
    return html.replace(/\r?\n(?:[ \t]*\r?\n)*/g, '<span class="le-paragraph-gap"></span>')
  }
  // Keep the original note for searching, editing and existing book sources.
  const displayNote = x => x.raw.focusDate
    ? Journal.dailyText(x.raw,replica.view.data.focus?.['day:'+x.raw.focusDate]).body : x.note
  const excerpt = x => displayNote(x) || (x.raw.focusDate ? x.lesson : '')
  const entry = (x) => {
    const text = excerpt(x)
    return `<article class="le-story${x.journal || x.raw.noteFormat ? ' le-prose' : ''}" style="${ac(x.tags[0] ?? 0)}"><time class="le-date" datetime="${x.date}">${Number(x.date.slice(8))}<small>${day(x.date)}</small></time><div class="le-item">${tags(x)}<h3>${btn('read', esc(x.title), 'le-open', x.id)}</h3>${text && x.title !== text.trim() ? btn('read', prose(x, text.startsWith(x.title + '\n') ? text.slice(x.title.length + 1) : text), 'le-note le-texttap', x.id) : ''}${mediaGrid(x.raw)}${peerRow(x)}${x.lesson && !x.people.length ? btn('read', I('leaf', 15) + 'Read reflection', 'le-insight', x.id) : ''}</div></article>`
  }
  function compact(x, show = false, lesson = false) {
    return btn(
      'read',
      `<span><span class="le-mini">${esc(displayDate(x))}${x.journal ? ' · ' + journalLabel(x) : ''}</span><span class="le-name">${esc(x.title)}</span>${show ? `<span class="le-quote">${lesson ? esc(x.lesson || x.next) : prose(x, excerpt(x))}</span>` : ''}</span>${I('right', 16)}`,
      'le-compact',
      x.id,
    )
  }
  const pick = (id, values, value, aria, fn = (v) => v, custom = false) =>
    `<select id="le-${id}" class="${custom ? '' : 'le-select'}" aria-label="${aria}">${values.map((v) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(fn(v))}</option>`).join('')}</select>`
  const periodChooser = (type, values, active, fn, what) =>
    `<div class="le-datebar"><h1><label class="le-picker"><span aria-hidden="true">${esc(fn(active))}</span>${I('down', 19)}${pick(type, values, active, 'Choose ' + what, fn, true)}</label></h1><div class="le-when">${iconBtn('earlier', 'left', 'Previous recorded ' + what, type, 17, 'le-circle', values.indexOf(active) === values.length - 1 ? 'disabled' : '')}${iconBtn('later', 'right', 'Next recorded ' + what, type, 17, 'le-circle', !values.indexOf(active) ? 'disabled' : '')}</div></div>`
  const cover = (title, sub, custom = false) => {
    heading.innerHTML =
      (custom ? title : `<h1>${esc(title)}</h1>`) + (sub ? `<p class="le-deck">${esc(sub)}</p>` : '')
  }
  const yearSelect = () => pick('year', years(), state.year, 'Year')
  const allByYear = () => byPeriod(state.year)
  const link = (a, t, v = '') => btn(a, esc(t) + I('arrow', 15), 'le-link', v)
  function reflect(period) {
    const note = reflections[period]
    const month = period.length === 7
    const prompt = month
      ? 'What would you make time for again?'
      : 'Which choice would you make again, and why?'
    return `<div class="le-reflect"><div class="le-rhead le-row">${I('pen', 16)}${month ? mo(period) : period} reflection</div><p>${esc(note || prompt)}</p>${link('reflect', note ? 'Edit reflection' : 'Write a reflection', period)}</div>`
  }
  function personRow(person, index) {
    const entries = byPerson(person)
    const profile = !entries.length && Object.values(replica.view.data.relationships || {}).find(
      x => x.kind === 'circle' && PeopleMerge.normalize(replica.view.data, x.person) === person,
    )
    const open = btn(
      profile ? 'rcEdit' : 'person',
      `<span class="le-bubble" style="${ac([0, 2, 6, 9, 1, 5][index % 6])}">${esc(Array.from(person)[0])}</span><span class="le-copy"><span class="le-name">${esc(person)}</span><span class="le-mini">${esc(entries[0]?.title || explorerLabels.get(person)?.join(' · ') || window.relationshipGroupLabel(profile?.group) || 'Relationship profile')}</span></span><span class="le-mini">${memories(entries.length)}</span>${I('right', 15)}`,
      'le-entry',
      profile ? profile.id : person,
    )
    const edit = btn('rename', 'Edit', 'le-link le-person-edit', person, 'aria-label="Edit ' + esc(person) + '"')
    return `<div class="le-person-row">${open}${edit}</div>`
  }
  const personNameOrder = new Intl.Collator(undefined, { sensitivity: 'base' })
  const personRows = names => [...names].sort(personNameOrder.compare).map(personRow).join('')
  function directory() {
    cover('People', num(people().length, 'person', 'people') + ' in your journal')
    const count = matches().active.length
    const suggestion = count
      ? btn(
          'merge',
          `<span>${I('people', 19)}${num(count, 'possible duplicate')}</span><span>Review ${I('right', 16)}</span>`,
          'lm-notice',
        )
      : ''
    return `<div class="le-split le-headrow"><h2>Shared memories</h2>${link('relationships','Relationships & Connections')}<div class="lm-tools">${btn('rcNew', I('plus', 15) + 'Add Person', 'le-go', 'circle')}${btn('search', I('search', 15) + 'Find a person', 'le-ghost', 'person')}${btn('merge', I('merge', 15) + 'Merge people', 'le-ghost')}${btn('rcOptions','Relationship options','le-ghost')}</div></div>${suggestion}<div class="le-entries">${personRows(people())}</div>`
  }
  // Only names indexed from the visible timeline participate. A decision is
  // about an unordered pair and follows either person's subsequent rename.
  let suggestions
  const pairKey = (pair) => JSON.stringify([...pair].sort())
  function matches() {
    if (suggestions) return suggestions
    const data = replica.cache.data
    const ignored = new Map()
    for (const pair of data.ignoredPeoplePairs || []) {
      const names = pair.map((name) => PeopleMerge.resolve(data, name))
      if (names[0] !== names[1] && names.every((name) => personMap.has(name)))
        ignored.set(pairKey(names), { names })
    }
    const active = PeopleSuggestions.find(people(), byPerson).filter(
      (match) => !ignored.has(pairKey(match.names)),
    )
    suggestions = { active, dismissed: [...ignored.values()] }
    return suggestions
  }
  async function markPair(revision, pair, restore) {
    if (saving) return
    saving = true
    app.inert = true
    const offset = scroller.scrollTop
    try {
      const data = replica.cache.data
      const previous = data.ignoredPeoplePairs || []
      const ignoredPeoplePairs = restore
        ? previous.filter(
            (saved) => pairKey(saved.map((name) => PeopleMerge.resolve(data, name))) !== pairKey(pair),
          )
        : [...previous, pair]
      await replica.applyReviewed(revision, { ...data, ignoredPeoplePairs })
      if (!restore && pair.every((name) => state.names.has(name))) {
        state.names.delete(pair.find((name) => name !== state.ref))
        state.keep = ''
        state.useCustom = false
        state.custom = ''
      }
      state.showMatches = true
      notify(restore ? 'Removed from Different people' : 'Marked as different people')
    } catch (error) {
      state.matchError = /^Your journal changed/.test(error.message)
        ? 'Your journal changed. Check the latest names and try again.'
        : 'Couldn’t confirm your choice. Check sync before trying again.'
    } finally {
      saving = false
      app.inert = false
    }
    render(offset)
    const feedback = $('.lm-feedback:not(:empty)')
    if (feedback) feedback.scrollIntoView({ block: 'nearest' })
  }
  function formerNames(name) {
    return (replica.cache.data.peopleAliases || [])
      .filter(([, target]) => target === name)
      .map(([old]) => old)
  }
  function mergePeople() {
    if (state.rename) cover('Edit Person', state.ref)
    else cover('Merge people', 'Bring memories together under one name')
    return '<div id="le-merge"></div>'
  }
  async function confirmMerge(revision, plan, reverting) {
    if (saving) return
    saving = true
    app.inert = true
    $('#lm-confirm').textContent = 'Updating…'
    let success = false
    try {
      await replica.applyReviewed(revision, plan.data)
      success = true
    } catch (error) {
      state.mergeMessage = /^Sync pending|^Your journal changed|^Finish syncing/.test(error.message)
        ? error.message
        : 'Update unconfirmed. Connect and check People before trying again.'
    } finally {
      saving = false
      app.inert = false
    }
    if (success) home('people')
    render()
    if (success && !plan.changes.length) notify(reverting ? 'Names restored' : 'People updated')
    else if (success) notify((reverting ? 'Restored names in ' : 'Updated ') + memories(plan.changes.length))
  }
  function areaRow(a, tiny = false) {
    const items = allByYear().filter((x) => x.tags.includes(a))
    return btn(
      'area',
      `<span class="le-bubble le-area-icon" style="${badgePaint(a)}">${areaIcon(a, tiny ? 19 : 23)}</span><span class="le-copy"><span class="le-name">${esc(areas[a])}</span>${tiny ? '' : `<span class="le-mini">${items.length ? esc(items[0].title) : 'No entries this year'}</span>`}</span><span class="le-unit">${items.length}</span>${I('right', 15)}`,
      'le-entry',
      a,
      `aria-label="${esc(areas[a])}, ${memories(items.length)}"`,
    )
  }
  function areaView() {
    // Keep original indices for the counts, icons and drill-down links.
    const rows = orderAreas(areas.entries(), ([,name])=>name).filter(([, name]) => name !== 'Apple Journal')
    const month = state.areaMonth || (state.year === today().slice(0, 4) ? today().slice(5, 7) :
      stories.find(x => !meta.has(x.id) && x.period.startsWith(state.year))?.period.slice(5) || '01')
    const period = state.year + '-' + month
    const choices = Array.from({length: 12}, (_, i) => String(i + 1).padStart(2, '0'))
    cover(browser?'Life areas':'Life Areas', totals(allByYear()) + ' in ' + state.year)
    return `<div class="le-split le-headrow"><div><h2>What you recorded</h2>${!browser ? '<div class="le-row">'+toolsLink()+btn('tagManager','Manage tags','le-ghost')+'</div>' : ''}<p class="le-mini">Each memory counts in every area you tagged.</p></div></div>
      <div class="le-stats"><strong>Life area</strong>
        <label>Month<span class="le-picker"><span>${names[Number(month) - 1]}</span>${I('down', 14)}${pick('areaMonth', choices, month, 'Month', m => names[Number(m) - 1], true)}</span></label>
        <label>Year<span class="le-picker"><span>${esc(state.year)}</span>${I('down', 14)}${pick('year', years(), state.year, 'Year', undefined, true)}</span></label>
      ${rows.map(([i, name]) => {
        const list = allByYear().filter(x => x.tags.includes(i))
        const count = list.filter(x => x.period === period).length
        return btn('area', `<span class="le-bubble le-area-icon" style="${badgePaint(i)}">${areaIcon(i, 20)}</span>${esc(name)}`, 'le-area-name', i) +
          btn('monthArea', count, '', i, `aria-label="${esc(name)}, ${count} in ${period}"`) +
          btn('area', list.length, '', i, `aria-label="${esc(name)}, ${list.length} in ${state.year}"`)
      }).join('')}</div><div class="le-more">${link('compare', 'Compare years')}</div>`
  }
  function filtered() {
    const { view, ref } = state
    const mode = view === 'person',
      topic = view === 'topic'
    const list = mode
      ? byPerson(ref)
      : topic
        ? byTopic(ref)
        : byPeriod(state.areaMonth ? state.year + '-' + state.areaMonth : state.year).filter((x) => x.tags.includes(+ref))
    const head = mode || topic ? ref : areas[+ref]
    const sub =
      mode && list.length
        ? 'Last recorded together · ' + displayDate(list[0])
        : memories(list.length) +
          (topic
            ? ' across ' + num(uniq(list.map((x) => x.date.slice(0, 4))).length, 'year')
            : ' in ' + (state.areaMonth ? monthLabel(state.year + '-' + state.areaMonth) : state.year))
    cover(head, sub)
    return `<div class="le-length"><div class="le-split le-headrow"><h2>${mode ? 'Together over time' : topic ? 'Over the years' : 'Recorded memories'}${state.areaMonth ? ' · ' + monthLabel(state.year + '-' + state.areaMonth) : ''}</h2>${mode ? `<div class="lm-tools">${btn('rename', I('pen', 15) + 'Edit Person', 'le-ghost', ref)}${btn('merge', I('merge', 15) + 'Merge people', 'le-ghost', ref)}</div>` : topic ? btn('compare', I('compare', 15) + 'Compare years', 'le-ghost', ref) : yearSelect()}</div>${mode?'<div class="le-row lc-area-links">'+workLinks('person:'+ref)+'</div>':!browser && view==='area'?areaTools(head):''}${list.length ? list.map((x) => compact(x, true)).join('') : `<div class="le-empty"><div class="le-mini">No memories recorded for ${esc(head)} in ${state.areaMonth ? monthLabel(state.year + '-' + state.areaMonth) : state.year}.</div>${link('new', 'Add a memory', view === 'area' ? ref : '')}</div>`}</div>`
  }
  const reviewKinds = ['Weekly', 'Monthly', 'Quarterly', 'Yearly']
  // UTC here represents calendar dates only. Daylight saving must not shorten a week.
  function reviewPeriod(kind, date) {
    if (kind==='Quarterly') return quarterPeriod(date)
    const d = new Date(date + 'T00:00:00Z')
    const iso = () => d.toISOString().slice(0, 10)
    if (kind === 'Weekly') {
      d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7)
      const start = iso()
      d.setUTCDate(d.getUTCDate() + 6)
      const short = value => mo(value).slice(0, 3) + ' ' + Number(value.slice(8))
      const end = iso()
      const first = short(start) + (start.slice(0, 4) === end.slice(0, 4) ? '' : ', ' + start.slice(0, 4))
      return { kind, start, end, label: first + ' – ' + short(end) + ', ' + end.slice(0, 4) }
    }
    const year = date.slice(0, 4)
    if (kind === 'Yearly') return { kind, start: year + '-01-01', end: year + '-12-31', label: year }
    d.setUTCMonth(d.getUTCMonth() + 1, 0)
    return { kind, start: date.slice(0, 7) + '-01', end: iso(), label: monthLabel(date.slice(0, 7)) }
  }
  function reviewEntries(period) {
    const end = period.kind==='Quarterly' && period.end>today()?today():period.end
    return stories.filter(x => !x.raw.reviewPeriod && (meta.has(x.id)
      ? period.kind === 'Yearly' && x.period.startsWith(period.start.slice(0, 4))
      : x.date >= period.start && x.date <= end))
  }
  const ratingScales = {
    mood: ['Difficult', 'Low', 'Neutral', 'Good', 'Great'],
    energy: ['Very low', 'Low', 'Normal', 'High', 'Very high'],
  }
  function adjacentReview(period, direction) {
    const date = new Date((direction < 0 ? period.start : period.end) + 'T00:00:00Z')
    date.setUTCDate(date.getUTCDate() + direction)
    const anchor = date.toISOString().slice(0, 10)
    return Journal.validDate(anchor) ? anchor : null
  }

  // Count an area or person once per visible memory. Ties keep the most recent first.
  function mentions(list, names) {
    const counts = new Map()
    for (const entry of list)
      for (const name of new Set(names(entry))) counts.set(name, (counts.get(name) || 0) + 1)
    return [...counts].sort((a,b) => b[1] - a[1])
  }
  function reflectionQuestions(period, list) {
    const highlight = list.find(x => x.fav) || list.find(x => ['Great','Good'].includes(x.raw.mood)) || list[0]
    const hard = list.find(x => ['Low','Difficult'].includes(x.raw.mood))
    const lesson = list.find(x => x.lesson.trim())
    const person = mentions(list, x => x.people)[0]?.[0]
    const area = mentions(list, x => x.tags.map(i => areas[i]))[0]?.[0]
    const moment = x => '“' + Array.from(x.title).slice(0, 60).join('') + (Array.from(x.title).length > 60 ? '…' : '') + '”'
    const questions = {
      Quarterly: quarterQuestions,
      Weekly: [
        ['Highlight', highlight ? `What stands out when you revisit ${moment(highlight)}?` : 'Which moment would you like to remember?'],
        ['Challenge', hard ? `What helped or would have helped during ${moment(hard)}?` : 'What felt hard this week, and what helped?'],
        ['Lesson', lesson ? `How could you apply the lesson from ${moment(lesson)} next week?` : 'What did you learn that you could try next week?'],
        ['Continue','What should I continue?'],['Change','What should I change?'],['Stop','What should I stop doing?'],
        ['Attention','What deserves more attention?'],['Focus','What are my three priorities for next week?'],
      ],
      Monthly: [
        ['Mood', hard ? `What was happening around ${moment(hard)} that you want to understand better?` : 'When did you feel most at ease this month?'],
        ['Energy', list.some(x => x.raw.energy && x.raw.mood) ? 'Looking at entries with both ratings, when did your mood and energy differ?' : 'What gave you energy, and what drained it?'],
        ['Life areas', area ? `What did you make time for in ${area}? What would you change next month?` : 'Which part of life deserves more time next month?'],
      ],
      Yearly: [
        ['Milestones', highlight ? `Which milestones shaped your year? Where does ${moment(highlight)} fit?` : 'Which milestones shaped your year?'],
        ['Relationships', person ? `What do you remember about time with ${person}? How has that relationship changed?` : 'Which relationships mattered to you this year?'],
        ['Growth', lesson ? `What changed in you after ${moment(lesson)}?` : 'What can you do now that felt difficult a year ago?'],
      ],
    }
    return questions[period.kind]
  }
  function ratingAverage(list, key) {
    const scores = list.map(x => ratingScales[key].indexOf(x.raw[key]) + 1).filter(Boolean)
    return scores.length ? (scores.reduce((a,b) => a+b, 0) / scores.length).toFixed(1) + '/5 · ' + num(scores.length,'rating') : 'Unrated'
  }
  function monthlyPatterns(period, list) {
    if (period.kind !== 'Monthly' || !list.length) return ''
    const weeks = new Map()
    for (const x of list) {
      const start = reviewPeriod('Weekly',x.date).start
      if (!weeks.has(start)) weeks.set(start,[])
      weeks.get(start).push(x)
    }
    const table = (label,rows) => `<table><thead><tr><th scope="col">${label}</th><th scope="col">Mood</th><th scope="col">Energy</th></tr></thead>
      <tbody>${rows.map(([key,items]) => `<tr><th scope="row">${esc(key)}</th>
        <td>${ratingAverage(items,'mood')}</td><td>${ratingAverage(items,'energy')}</td></tr>`).join('')}</tbody></table>`
    const byArea = orderAreas(mentions(list,x=>x.tags), ([i])=>areas[i]).map(([i])=>[areas[i],list.filter(x=>x.tags.includes(i))])
    return `<details class="le-revisit le-history"><summary>Ratings by week and life area</summary>
      <p class="le-mini">Weeks start Monday. Only dates in this month count. An entry can have several areas.</p>
      ${table('Week of',[...weeks].reverse().map(([start,entries])=>[mo(start).slice(0,3)+' '+Number(start.slice(8)),entries]))}
      ${byArea.length ? table('Area',byArea) : ''}
    </details>`
  }
  function reviewSummary(period) {
    const list = reviewEntries(period)
    const saved = stories.filter(x => x.raw.reviewPeriod?.kind === period.kind &&
      x.raw.reviewPeriod.start === period.start)
    const legacyKey = ['Weekly','Quarterly'].includes(period.kind) ? '' : period.start.slice(0, period.kind === 'Yearly' ? 4 : 7)
    const legacy = legacyKey && reflections[legacyKey]
    const ranked = (names, isArea=false) => {
      const top = mentions(list, names).slice(0, 3)
      return (isArea ? orderAreas(top, ([name])=>name) : top).map(([name,n]) => name + ' (' + n + ')').join(' · ') || '—'
    }
    const stats = {
      Memories: String(list.length),
      Mood: ratingAverage(list,'mood'),
      Energy: ratingAverage(list,'energy'),
      'Top areas': ranked(x => x.tags.map(i => areas[i]), true),
      People: ranked(x => x.people),
    }
    return { period, list, saved, legacy, stats }
  }
  function reviewNotes({ saved, legacy }) {
    return saved.map(x => `<article class="le-recap">${compact(x)}
      <p>${Journal.styledReview(x.raw.reviewPeriod?.kind)?prose(x,x.note):esc(x.note)}</p>
      ${x.lesson ? '<p><strong>Lesson</strong> · ' + esc(x.lesson) + '</p>' : ''}
      ${x.next ? '<p><strong>Next step · ' + esc(x.raw.actionStatus || 'Open') + '</strong> · ' + esc(x.next) + '</p>' : ''}
      </article>`).join('') + (legacy ? `<article class="le-recap"><strong>Earlier reflection</strong><p>${esc(legacy)}</p></article>` : '')
  }
  function comparison(current) {
    const { period } = current
    const anchor = state.otherDate || adjacentReview(period, -1)
    if (!anchor) return ''
    const other = reviewSummary(reviewPeriod(period.kind, anchor))
    const pairs = [other,current]
    const same = other.period.start === period.start
    return `<section class="le-history">
      <label class="le-field">Compare with the ${period.kind === 'Weekly' ? 'week' : period.kind === 'Monthly' ? 'month' : 'year'} containing
        <input type="date" id="le-other-date" value="${anchor}"></label>
      ${same ? '<p>Choose a different period.</p>' : `
        <table><thead><tr><th scope="col">Recorded</th>${pairs.map(s => `<th scope="col">${esc(s.period.label)}</th>`).join('')}</tr></thead>
        <tbody>${Object.keys(current.stats).map(key => `<tr><th scope="row">${key}</th>${pairs.map(s => `<td>${esc(s.stats[key])}</td>`).join('')}</tr>`).join('')}</tbody></table>
        <p class="le-mini">Averages use recorded ratings only. Counts show entries per tag. Periods may be incomplete.</p>
        <h3>Reflections over time</h3>
        <div class="le-review-pair">${pairs.map(s => `<section><strong>${esc(s.period.label)}</strong>
          ${reviewNotes(s) || '<p>No saved reflection.</p>'}
          ${reviewSources(s.list)}</section>`).join('')}</div>
        <p>What changed between these periods? Which next step still matters?</p>
      `}
    </section>`
  }
  function reviewSources(list) {
    if (!list.length) return ''
    return `<details class="le-revisit"><summary>Revisit ${memories(list.length)}</summary>
      ${list.map(x => ratings(x) + compact(x, !!displayNote(x)) + (x.lesson ? '<p>Lesson · ' + esc(x.lesson) + '</p>' : '')).join('')}
      </details>`
  }
  function reviewKey(period) {
    // Older builds kept a single new-entry draft, including reviews.
    const old = drafts.new?.reviewPeriod
    if (old?.kind === period.kind && old.start === period.start) return 'new'
    return 'review:' + period.kind + ':' + period.start
  }
  function quarterPeriod(date) {
    const year = date.slice(0,4)
    const index = Math.floor((Number(date.slice(5,7))-1)/3)
    return {
      kind:'Quarterly', label:`Q${index+1} ${year}`,
      start:year+['-01-01','-04-01','-07-01','-10-01'][index],
      end:year+['-03-31','-06-30','-09-30','-12-31'][index],
    }
  }
  const quarterQuestions = [
    ['Pride','What am I most proud of this quarter?'],
    ['Joy','What brought me the most happiness?'],
    ['Challenge','What was my biggest challenge?'],
    ['Self-knowledge','What did I learn about myself?'],
    ['Habits','What should I stop, start, or continue doing?'],
    ['Direction','Am I becoming the person I want to be?'],
  ]
  const milestoneLines = g => (g.steps || '').split('\n').map(x=>x.trim()).filter(Boolean)
  const goalAt = (g,date) => [g,...(g.history||[])].find(v=>v.changed<=date)
  // Commitments keep their original alignment history, including after a goal is deleted.
  function availableAlignment(entry) {
    if (!entry?.ids.length) return entry || {ids:[]}
    const available = goals()
    return {...entry,ids:entry.ids.filter(id=>available[id])}
  }
  const alignmentAt = (p,date) => availableAlignment([...(p.alignment||[])].reverse().find(a=>a.date<=date))

  // A period must fit wholly inside the review, one set of terms and an active link.
  // Keep a shared completion on the plan. Goals only refer to those results.
  function quarterPlan(key,record,period,cutoff,now) {
    const p = record.plan
    const versions = [...(p.history||[]),p]
    const terms = versions.find(v=>!v.until || v.until>cutoff)
    const logs = progress(record,now).logs.filter(([,x])=>x.date>=period.start && x.date<=cutoff)
    const periods = []
    const spans = []
    for (const [i,v] of versions.entries()) {
      const start = [period.start,v.start,versions[i-1]?.until||''].sort().at(-1)
      const end = [cutoff,v.end||cutoff,v.until?adjacentReview({start:v.until},-1):cutoff].sort()[0]
      if (start>end) continue
      spans.push({start,end,status:v.status,frequency:v.frequency,target:v.target})
      if (v.status!=='Active') continue
      for (let day=start;day && day<=end;) {
        const span = v.frequency==='Daily'?{start:day,end:day}:reviewPeriod(v.frequency,day)
        if (span.start>=start && span.end<=end && span.end<now) {
          const count = logs.filter(([,x])=>x.date>=span.start && x.date<=span.end).length
          const ids = alignmentAt(p,span.start).ids.filter(id=>{
            const g = goals()[id]
            return g && goalAt(g,span.start)?.status==='Active' &&
              ![g,...g.history].some(h=>h.changed>span.start && h.changed<=span.end && h.status!=='Active') &&
              !(p.alignment||[]).some(a=>a.date>span.start && a.date<=span.end && !a.ids.includes(id))
          })
          periods.push({start:span.start,end:span.end,count,target:v.target,ids})
        }
        day = adjacentReview(span,1)
      }
    }
    if (!spans.length && !logs.length) return null
    const alignment = alignmentAt(p,cutoff)
    const title = (p.previousTitles||[]).find(v=>v.until>cutoff)?.title || terms.title || p.title
    return {key,title,frequency:terms.frequency,target:terms.target,
      status:terms.status==='Active' && terms.end && terms.end<cutoff?'Ended':terms.status,
      ids:alignment.ids,independent:!!alignment.independent,spans,periods,actual:logs.length}
  }
  function quarterRate(periods) {
    const met = periods.filter(x=>x.count>=x.target).length
    return periods.length?`${met} of ${periods.length} met · ${Math.round(100*met/periods.length)}%`:'No full periods'
  }
  function quarterBalance(list,previous) {
    const targets = replica.view.data.balanceTargets || {}
    const shares = entries=>{
      const weights = new Map()
      let total = 0
      for (const x of entries) {
        const names = uniq(x.tags.map(i=>areas[i]))
        if (!names.length) continue
        total++
        for (const name of names) weights.set(name,(weights.get(name)||0)+1/names.length)
      }
      return name=>total?Math.round(1000*(weights.get(name)||0)/total)/10:null
    }
    const share = shares(list), prior = shares(previous)
    return uniq([...defaultAreas,...[...list,...previous].flatMap(x=>x.tags.map(i=>areas[i])),...Object.keys(targets)])
      .map(name=>({name,share:share(name),prior:prior(name),target:targets[name]??null}))
  }
  function quarterSnapshot(period) {
    const now = today()
    const cutoff = now<period.end?now:period.end
    const priorDay = adjacentReview(period,-1)
    const nextDay = adjacentReview(period,1)
    const previous = priorDay && quarterPeriod(priorDay)
    const list = reviewEntries(period)
    const before = previous?reviewEntries(previous):[]
    const records = plans().map(([key,r])=>quarterPlan(key,r,period,cutoff,now)).filter(Boolean)
    const objectives = []
    for (const id of goalIds()) {
      const original = goals()[id]
      const g = goalAt(original,cutoff)
      if (!g || (['Completed','Abandoned'].includes(g.status) && g.changed<period.start)) continue
      // A later edit of an already completed goal must not count as a new completion.
      const prior = priorDay && goalAt(original,priorDay)
      const achieved = g.status==='Completed' && (prior?.status!=='Completed' ||
        original.history.some(v=>v.changed>=period.start && v.changed<=cutoff && v.status!=='Completed'))
      const linked = records.filter(r=>r.ids.includes(id) || r.periods.some(x=>x.ids.includes(id)))
      const results = linked.flatMap(r=>r.periods.filter(x=>x.ids.includes(id)))
      const rate = results.filter(x=>x.count>=x.target).length/results.length
      const health = g.status!=='Active'?g.status:!linked.length?'No supporting commitments':
        results.length<2?'Building history':rate>=.8?'On track':rate>=.5?'Needs attention':'At risk'
      objectives.push({id,achieved,title:g.title,area:g.area,horizon:g.horizon,deadline:g.deadline,status:g.status,
        milestones:milestoneLines(g).map(text=>({text,date:g.completedSteps?.find(x=>x.text===text)?.date||''})),
        health,consistency:quarterRate(results),support:linked.map(r=>r.key)})
    }
    const pending = []
    for (const x of stories) {
      if (meta.has(x.id) || x.date>cutoff) continue
      if (x.next.trim() && ['Open','Deferred'].includes(x.raw.actionStatus||'Open'))
        pending.push({id:x.id,text:x.next})
      if (x.raw.decision && ['Open','Deferred'].includes(x.raw.reviewStatus||'Open'))
        pending.push({id:x.id,text:'Review decision · '+x.title})
    }
    return {version:1,period,cutoff,recorded:now,previous:previous?.label||'',next:nextDay?quarterPeriod(nextDay).label:'',
      balance:quarterBalance(list,before),objectives,records,pending,
      sources:list.map(x=>x.id),highlights:list.filter(x=>x.fav).map(x=>x.id),
      lessons:list.filter(x=>x.lesson.trim()).map(x=>x.id),decisions:list.filter(x=>x.raw.decision).map(x=>x.id)}
  }
  function quarterPanel(label,body,open=false) {
    return `<details class="le-quarter-block"${open?' open':''}><summary>${esc(label)}</summary>${body}</details>`
  }
  function quarterBalanceView(q,live) {
    const pct = v=>v==null?'—':esc(v)+'%'
    return `<div class="le-history"><p class="le-mini">Each tagged memory counts once, split evenly between its areas. Shares measure recorded activity, not time or satisfaction. A dash means no data or no target.</p>
      <table><thead><tr><th>Life area</th><th>${esc(q.previous)}</th><th>${esc(q.period.label)}</th><th>Desired</th></tr></thead>
      <tbody>${orderAreas(q.balance,r=>r.name).map(row=>`<tr><th scope="row">${esc(row.name)}</th><td>${pct(row.prior)}</td><td>${pct(row.share)}</td><td>${pct(row.target)}</td></tr>`).join('')}</tbody></table></div>
      <p class="le-mini">Desired shares as of ${esc(q.recorded)}.</p>
      ${live?link('balance','Review balance targets'):''}
      <p>Am I giving what matters enough time? Which area have I neglected? Where have I made progress? Do my priorities still fit?</p>`
  }
  function quarterGoals(q,live) {
    return `<p class="le-mini">Quarterly consistency uses complete tracking periods within the quarter while the goal and link were active. We skip partial periods, pauses and mid-period target changes. At least 80% met is On track, 50–79% Needs attention and under 50% At risk. Fewer than two periods means Building history. You decide when a goal is achieved.</p>`+
      q.objectives.map(g=>`<article><h4>${esc(g.title)}</h4>
        <p class="le-mini">${esc([g.area,g.horizon,g.deadline,g.status].filter(Boolean).join(' · '))}</p>
        <strong>${esc(g.health)}</strong> · ${esc(g.consistency)}
        ${g.milestones.map(m=>`<p>${m.date?'✓ '+esc(m.date):'○'} · ${esc(m.text)}</p>`).join('')}
        ${g.support.map(key=>{
          const r = q.records.find(item=>item.key===key)
          if (!r) return ''
          const title = r.title+' · '+quarterRate(r.periods.filter(x=>x.ids.includes(g.id)))
          return live?link('seePlan',title,key):`<p>${esc(title)}</p>`
        }).join('')}
        ${live?`<div class="le-row">${btn('seeGoal','Supporting commitments','le-ghost',g.id)}
          ${btn('goalEdit','Review goal &amp; milestones','le-ghost',g.id)}</div>
          <p class="le-mini">Edit the current goal to continue, pause, complete or retire it. Changes require Save.</p>`:''}</article>`).join('')+
      (live?link('vision','Open Life Vision & Goals'):'')
  }
  function quarterPlans(q,live) {
    return q.records.map(r=>quarterPanel(r.title+' · '+r.actual+' logged',`
      <p>${esc(r.status)} · ${esc(quarterRate(r.periods))}${r.independent?' · Independent':''}</p>
      ${r.spans.map(v=>`<p class="le-mini">${esc(v.start)} – ${esc(v.end)} · ${esc(v.status)} · ${esc(v.target)} ${esc(v.frequency)}</p>`).join('')}
      ${r.periods.length?`<details><summary>Completed tracking periods</summary>${r.periods.map(v=>`<p>${esc(v.start)} · ${esc(v.count)} / ${esc(v.target)}</p>`).join('')}</details>`:''}
      ${live?link('seePlan','Review or adjust commitment',r.key):''}`)).join('')+
      (live?link('commitments','Open Personal Commitments'):'')
  }
  function quarterOverview(q,live) {
    const sourceGroup = (name,ids,showLesson=false)=>{
      const rows = ids.map(get).filter(Boolean)
      return quarterPanel(name+' · '+rows.length,rows.map(x=>compact(x,true,showLesson)).join('')||'<p>No matching entries.</p>')
    }
    const completed = q.objectives.filter(g=>g.achieved).length
    const done = q.objectives.flatMap(g=>g.milestones).filter(m=>m.date>=q.period.start && m.date<=q.cutoff).length
    return `<div class="le-quarter">
      ${quarterPanel('Memories & decisions · '+q.sources.length,
        sourceGroup('Bookmarked highlights',q.highlights)+sourceGroup('Lessons',q.lessons,true)+
        sourceGroup('Decisions',q.decisions)+sourceGroup('All memories and journal entries',q.sources))}
      ${quarterPanel('Life balance · '+q.previous+' vs '+q.period.label,quarterBalanceView(q,live))}
      ${quarterPanel('Goal progress · '+q.objectives.length,
        `<p>${num(completed,'goal')} completed · ${num(done,'milestone')} reached this quarter</p>`+quarterGoals(q,live))}
      ${quarterPanel('Commitment consistency · '+q.records.length,quarterPlans(q,live))}
      ${live?quarterPanel('Unfinished follow-ups · '+q.pending.length,
        '<p class="le-mini">Still open or deferred today, including earlier items.</p>'+
        q.pending.map(x=>link('read',x.text,x.id)).join('')+link('follow','Open Follow-up Center')):''}
    </div>`
  }
  function quarterPlanView(plan) {
    const line = (label,items)=>items.length?`<h4>${esc(label)}</h4>${items.map(x=>`<p class="le-note">${esc(x)}</p>`).join('')}`:''
    return line('My priorities',plan.priorities)+line('Focus goals',plan.goals)+line('Commitments',plan.commitments)+
      line('Milestones',[plan.milestones].filter(Boolean))+line('One change',[plan.change].filter(Boolean))+
      line('Carried forward',plan.carry.map(x=>x.text))+
      plan.carry.filter(x=>get(x.id)).map(x=>link('read','Source · '+get(x.id).title,x.id)).join('') ||
      '<p>No next-quarter items selected.</p>'
  }
  function savedQuarter(x) {
    const q = x.raw.quarterSnapshot
    if (q?.version!==1) return ''
    return `<section class="le-quarter le-cue"><h3>Plan for ${esc(q.next)}</h3>${quarterPlanView(q.plan)}
      <h3>${esc(q.period.label)} · Saved review</h3>
      <p class="le-mini">Snapshot from ${esc(q.recorded)} with activity through ${esc(q.cutoff)}. Original entries open their latest version.</p>
      ${quarterPanel('Original reflection',`<p class="le-note">${Journal.answerHTML(q.reflection||'',esc)}</p>`)}
      ${quarterOverview(q,false)}</section>`
  }
  function quarterlyGuide(period,resume,saved) {
    const history = stories.filter(x=>x.raw.reviewPeriod?.kind==='Quarterly' && x.raw.quarterSnapshot?.version===1)
      .sort((a,b)=>b.raw.reviewPeriod.start.localeCompare(a.raw.reviewPeriod.start) || (b.raw.createdAt||'').localeCompare(a.raw.createdAt||''))
    const previous = history.find(x=>x.raw.quarterSnapshot.next===period.label)
    const historyPanel = quarterPanel('Quarterly review history · '+history.length,history.map(x=>
      link('read',x.raw.reviewPeriod.label+' · '+x.date+' · '+x.title,x.id)).join('')||'<p>Each saved review will appear here.</p>')
    if (period.start>today()) return `<p>This quarter hasn’t started yet. Plan for it in the preceding quarter.</p>
      ${previous?quarterPanel('My plan for '+period.label,quarterPlanView(previous.raw.quarterSnapshot.plan)+link('read','Open previous review',previous.id),true):''}${historyPanel}`
    const q = quarterSnapshot(period)
    return `<div class="le-quarter">
      <section class="le-look"><h3>${esc(period.label)} · ${period.end>=today()?'In progress':'Completed quarter'}</h3>
        <p class="le-mini">${period.start} – ${q.cutoff} · ${memories(q.sources.length)}</p>
        <div class="le-row">${btn('begin',resume?'Continue draft':saved.length?'Write another review':'Reflect &amp; plan','le-go')}</div>
        <p class="le-mini">Review six questions and choose up to three priorities for ${esc(q.next)}. Only items you select carry forward.</p>
      </section>
      ${previous?quarterPanel('My plan for '+period.label,quarterPlanView(previous.raw.quarterSnapshot.plan)+link('read','Open previous review',previous.id)):''}
      ${quarterOverview(q,true)}
      ${quarterPanel('Personal reflection · 6 questions',quarterQuestions.map(([label,prompt],i)=>btn('begin','<span>'+Journal.periodPrompt(period.kind,label,prompt,esc)+'</span>'+I('pen'),'le-question',String(i))).join(''))}
      ${quarterPanel('Plan for '+q.next,'<p>Choose goals, commitments, milestones and one change for next quarter.</p>'+btn('begin',resume?'Continue draft':'Reflect &amp; plan','le-go'))}
      ${historyPanel}</div>`
  }

  function guide() {
    const period = reviewPeriod(state.ref, state.anchor)
    const summary = reviewSummary(period)
    const { list, saved, stats } = summary
    const resume = drafts[reviewKey(period)]
    const title = resume ? 'Continue draft' : saved.length ? 'Write another review' : 'Write ' + period.kind.toLowerCase() + ' review'
    const shift = (dir, icon, name) => btn('shiftReview', I(icon), 'le-ghost', dir, `aria-label="${name} period"`)
    const quarterly = period.kind==='Quarterly'
    if (quarterly) state.asOf = today()
    cover(quarterly?'Quarterly Life Review & Planning':period.kind==='Weekly'?'Weekly review & planning':'Guided reflection', period.label)
    return `<div class="le-length le-guide">
      <div class="le-filters">${reviewKinds.map(k =>
        btn('guide', k, '', k, `aria-pressed="${k === state.ref}"`)).join('')}</div>
      <div class="le-period-nav">${shift(-1,'left','Previous')}
        <input aria-label="Choose a date in the period" type="date" id="le-anchor" value="${state.anchor}">
        ${shift(1,'right','Next')}</div>
      ${period.kind!=='Weekly'?link('lsStudyPeriod','My Lifelong Learning Review',rhythmKey(period))+link('lsJoyPeriod','My Joy & Happiness Review',rhythmKey(period))+link('lsPeriod','My Next Chapter Review',rhythmKey(period)):''}
      ${!browser&&period.kind!=='Weekly'?link('haPeriod','Health & Longevity Review',rhythmKey(period)):''}
      ${!browser&&period.kind!=='Weekly'?link('fiPeriod','Financial Freedom & Life Review',rhythmKey(period)):''}
      ${link('rhReview','Life Alignment Review',rhythmKey(period))}
      ${period.kind!=='Weekly'?link('xpTransform','Personal Transformation Review','transformation-'+period.kind+'-'+period.start)+link('pvPage','Values Review & Personal Integrity','integrity')+link('rcReview','Relationship Review',period.kind+' · '+period.start):''}
      ${quarterly?quarterlyGuide(period,resume,saved):`
      <section class="le-look"><h3>${esc(period.label)}</h3><p class="le-mini">${memories(list.length)} · ${list.filter(x => x.fav).length} bookmarked</p>
        <div class="le-row">${btn('begin', title, 'le-go')}
        ${btn('compareReviews', state.comparing ? 'Close comparison' : 'Compare periods', 'le-ghost', '', `aria-expanded="${!!state.comparing}"`)}</div>
      </section>
      ${period.kind==='Weekly'&&!state.comparing?lifeFocus().review(period,list):''}
      ${state.comparing ? comparison(summary) : `
        <section class="le-questions"><h3>Questions to explore</h3>
          ${reflectionQuestions(period,list).map(([label,q],i) => btn('begin', `<span><strong>${label}</strong>${Journal.periodPrompt(period.kind,label,q,esc)}</span>${I('pen')}`, 'le-question', String(i))).join('')}
        </section>
        ${list.length ? `<section class="le-recap"><h3>Recorded this period</h3>
          ${Object.entries(stats).slice(1).map(([key,v]) => `<p><strong>${key}</strong> · ${esc(v)}</p>`).join('')}
          <p class="le-mini">Only recorded ratings count. Area and people counts use tagged entries.</p>
          ${monthlyPatterns(period,list)}${reviewSources(list)}</section>` : '<p>No memories recorded yet. You can still write a reflection.</p>'}
        ${saved.length || summary.legacy ? '<h3>Saved reflections</h3>' + reviewNotes(summary) : ''}
      `}
      ${link('follow', 'Open Follow-up Center')}`}
    </div>`
  }
  function connections(x) {
    const related = stories.filter(y => y !== x && (x.raw.linkedIds?.includes(y.id) || y.raw.linkedIds?.includes(x.id)))
    return `<section class="le-cue"><div class="le-split"><h3>Linked memories</h3>${link('respond', 'Write a reflection', x.id)}</div>
      ${related.map(y => compact(y)).join('')}
      <p class="le-mini">Use Edit to link a memory. To remove a link, edit the entry that added it.</p></section>`
  }
  // The earlier event form recorded effect, not the writer's energy level.
  const energyEffects = ['Energizing','Neutral','Draining']
  function effectSummary(items) {
    const parts = energyEffects.flatMap(label => {
      const n = items.filter(x=>x.raw.energy === label).length
      return n ? [n + ' ' + label.toLowerCase()] : []
    })
    return parts.length ? '<span class="le-effects">Energy effect · ' + parts.join(' · ') + '</span>' : ''
  }
  function ratings(x) {
    const values = ['mood','energy'].filter(k=>x.raw[k]).map(k=>{
      const label = k==='mood' ? 'Mood' : energyEffects.includes(x.raw.energy) ? 'Energy effect' : 'Energy level'
      return label+' · '+esc(x.raw[k])
    })
    return values.length ? '<p class="le-mini">'+values.join('　')+'</p>' : ''
  }
  function insightsView() {
    cover('Insights','Across all years')
    const section=(title,body)=>`<section class="le-block"><h3>${title}</h3>${body || 'No matching entries yet.'}</section>`
    const group=(list,keys)=>{
      const groups=new Map()
      for(const x of list) for(const k of new Set(keys(x).filter(Boolean))){
        if(!groups.has(k)) groups.set(k,[])
        groups.get(k).push(x)
      }
      return [...groups]
    }
    const detail=(name,list)=>`<details><summary>${name} · ${list.length}</summary>${list.map(x=>ratings(x)+compact(x)).join('')}</details>`
    const rank=(list,keys,min=1)=>{
      const rows=group(list,keys).filter(([,a])=>a.length>=min)
      .sort((a,b)=>b[1].length-a[1].length)
      return (keys===areaNames ? orderAreas(rows,([name])=>name) : rows).map(([k,a])=>detail(esc(k),a)).join('')
    }
    const trend=(key,scale)=>group(stories.filter(x=>scale.includes(x.raw[key])&&!meta.has(x.id)),x=>[x.period])
      .map(([month,list])=>{
        const avg=list.reduce((s,x)=>s+1+scale.indexOf(x.raw[key]),0)/list.length
        return detail(`${month}<meter min="1" max="5" value="${avg}"></meter>${avg.toFixed(1)}/5`,list)
      }).join('')
    const positive=stories.filter(x=>['Great','Good'].includes(x.raw.mood))
    const difficult=stories.filter(x=>['Low','Difficult'].includes(x.raw.mood))
    const areaNames=x=>x.tags.map(i=>areas[i])
    const normalize=s=>s.trim().toLowerCase().replace(/\s+/g,' ').replace(/[.!。]+$/,'')
    const decisions=stories.filter(x=>x.raw.decision)
    const answered=decisions.filter(x=>['Yes','With changes','No'].includes(x.raw.again))
    const yes=answered.filter(x=>x.raw.again==='Yes')
    const years=group(stories,x=>[x.period.slice(0,4)]).filter(([y])=>y!=='0000')
    const year=state.heatYear || years.find(([y])=>y===state.year)?.[0] || years[0]?.[0]
    const months=Array.from({length:12},(_,i)=>{
      const m=year+'-'+String(i+1).padStart(2,'0')
      return [m,stories.filter(x=>x.period===m)]
    })
    const heat=rows=>{
      const peak=Math.max(1,...rows.map(([,a])=>a.length))
      return '<div class="le-heat">'+rows.map(([k,a])=>{
        const label=k.length===4?k:monthLabel(k).split(' ')[0].slice(0,3)
        return a.length?btn('heat',label+'<br>'+a.length,'',k,`style="--density:${.12+.57*a.length/peak}"`):`<span>${label}<br>0</span>`
      }).join('')+'</div>'
    }
    const selected=[...years,...months].find(([k])=>k===state.heat)
    return `<div class="le-length le-dashboard">
      <p>Calculated on this device from visible memories. Expand any result to read its entries.</p>
      ${section('Activity',years.length?heat(years)+'<h4>'+year+' · By month</h4>'+heat(months)+
        '<p>Tap a year or month. Darker cells have more entries within each grid. Year-only memories count only toward years.</p>'+
        (selected?detail(selected[0],selected[1]).replace("<details>","<details open>"):''):'')}
      <p>Monthly averages use recorded ratings only. Counts follow each score. Missing months are skipped.</p>
      ${section('Mood · Difficult (1) to Great (5)',trend('mood',ratingScales.mood))}
      ${section('Energy · Very low (1) to Very high (5)',trend('energy',ratingScales.energy))}
      <p>Positive means Great or Good. Difficult includes Low. Areas and people are tags on those entries, without inferring causes.</p>
      ${section('Life areas · Positive',rank(positive,areaNames))}
      ${section('Life areas · Difficult',rank(difficult,areaNames))}
      ${section('People in positive memories',rank(positive,x=>x.people))}
      ${section('Most frequent lessons',rank(stories,x=>[normalize(x.lesson)]))}
      ${section('Recurring challenges · Topics on at least two Low or Difficult entries',rank(difficult,x=>[normalize(x.topic)],2))}
      ${section('Decision outcomes',rank(decisions,x=>[x.raw.actual?.trim() || 'No recorded outcome']))}
      ${section('Would I do it again?',(answered.length?detail('Satisfaction · '+Math.round(100*yes.length/answered.length)+'% Yes ('+yes.length+'/'+answered.length+' answered)',answered):'')+
        rank(decisions,x=>[x.raw.again || 'Unanswered']))}
    </div>`
  }
  // The two windows contain the same number of local calendar days, even across DST.
  // A tagged entry contributes one unit in total, divided across its distinct areas.
  function balanceData(days,anchor=today()) {
    const calendar = reviewKinds.includes(days)
    const end = calendar && reviewPeriod(days,anchor).end<today()?reviewPeriod(days,anchor).end:today()
    const ago = n => {
      const d = new Date(end + 'T00:00:00Z')
      d.setUTCDate(d.getUTCDate() - n)
      return d.toISOString().slice(0, 10)
    }
    const stored = replica.view.data.balanceTargets
    const targets = Journal.validTargets(stored) ? stored : {}
    const names = uniq([...defaultAreas, ...stories.flatMap(x => x.tags.map(i => areas[i])), ...Object.keys(targets)])
    const rows = names.map((name,index) => ({
      name, index, target: Object.hasOwn(targets,name) ? targets[name] : null,
      now: [], prior: [], weights: {now:0, prior:0},
    }))
    const byName = new Map(rows.map(row => [row.name,row]))
    const counts = {now:0, prior:0}
    // Calendar windows run through today and compare to the last full period.
    const start = calendar ? reviewPeriod(days,end).start : ago(days - 1)
    const priorEnd = calendar ? adjacentReview({start},-1) : ago(days)
    const previous = calendar ? reviewPeriod(days,priorEnd).start : ago(days * 2 - 1)
    for (const x of stories) {
      if (meta.has(x.id) || !x.tags.length || x.date < previous || x.date > end) continue
      const key = x.date >= start ? 'now' : 'prior'
      counts[key]++
      for (const i of x.tags) {
        const row = byName.get(areas[i])
        row[key].push(x)
        row.weights[key] += 1 / x.tags.length
      }
    }
    for (const row of rows) {
      row.share = counts.now ? 100 * row.weights.now / counts.now : null
      row.before = counts.prior ? 100 * row.weights.prior / counts.prior : null
    }
    const range = (a,b) => {
      const short = d => mo(d).slice(0,3) + ' ' + Number(d.slice(8))
      return short(a) + (a.slice(0,4) === b.slice(0,4) ? '' : ', '+a.slice(0,4)) + ' – ' + short(b) + ', ' + b.slice(0,4)
    }
    return {rows,counts,days,end,range:range(start,end),previous:range(previous,priorEnd),targets}
  }

  function percentage(n) {
    if (n === null) return '—'
    if (n > 0 && n < 0.1) return '&lt;0.1%'
    return Number(n.toFixed(1)) + '%'
  }
  function balanceChart(active, count) {
    // Annular paths leave the center and every other segment independently tappable.
    const point = (angle,r) => [100 + Math.sin(angle)*r,100 - Math.cos(angle)*r].join(' ')
    let start = 0
    const slices = active.map(row => {
      const end = start + Math.PI * row.share / 50
      const large = row.share > 50 ? 1 : 0
      const shape = active.length === 1
        ? 'M100 5a95 95 0 1 1 0 190a95 95 0 1 1 0 -190 M100 34a66 66 0 1 1 0 132a66 66 0 1 1 0 -132'
        : `M${point(start,95)} A95 95 0 ${large} 1 ${point(end,95)} L${point(end,66)} A66 66 0 ${large} 0 ${point(start,66)}Z`
      start = end
      return `<path data-do="balanceArea" data-value="${esc(row.name)}" style="${ac(row.index)}"
        fill-rule="evenodd" d="${shape}"><title>${esc(row.name)} · ${percentage(row.share)}</title></path>`
    }).join('')
    return `<div class="le-ring"><svg viewBox="0 0 200 200" aria-hidden="true">
      ${slices || '<circle cx="100" cy="100" r="80" fill="none" stroke="var(--edge)" stroke-width="28"/>'}
      </svg><div><strong>${count}</strong>${count===1?'memory':'memories'}</div></div>`
  }
  // Keep daily observations and personal interpretations separate from source records.
  const wellLabels = ['Physical energy','Mental energy','Emotional well-being','Stress','Rest and recovery','Sense of purpose']
  const timeQuestions = ['Was it meaningful?','Did I enjoy it?','Was I fully present?','Did it bring me closer to someone?','Would I do it again?','Was it worth my time and energy?']
  const timeLists = ['Moments to repeat','Things that brought me peace','Experiences that made me feel alive','Time well spent','Things to do less often']
  const wellness = () => replica.view.data.wellness || {}
  const wellBtn = (a,t,v='',on=false) => btn(a,esc(t),on?'le-go':'le-ghost',v)
  const wellRow = html => '<div class="le-row">'+html+'</div>'
  const wellBox = html => '<div class="le-length pg pv-page le-form wb-page">'+html+'</div>'
  const wellDate = () => '<label class="le-field">Choose date<input type="date" id="wb-date" max="'+today()+'" value="'+today()+'"></label>'
  const wellFields = kind => kind==='daily'?wellLabels:kind==='moment'?timeQuestions:['How satisfied am I with this area?']
  function wellSummary(x){
    return wellFields(x.kind).map((label,i)=>x.answers[i]?esc(label)+' · '+esc(x.answers[i]):'').filter(Boolean)
      .concat((x.lists||[]).map(esc),x.note?[esc(x.note)]:[]).join('<br>')
  }
  function satisfaction(name){
    const history=Object.entries(wellness()).filter(([,x])=>x.kind==='area'&&x.area===name).sort((a,b)=>b[1].date.localeCompare(a[1].date))
    return '<section class="lc-box"><h3>Personal satisfaction</h3>'+wellDate()+wellBtn('wbArea','Reflect on this area',name)+
      history.map(([id,x])=>'<p>'+wellSummary(x)+'</p>'+wellBtn('wbEdit',x.date,id)).join('')+'</section>'
  }
  function energyView(){
    cover('My Energy & Well-being','Optional daily observations')
    const end=today(), start=new Date(end+'T00:00:00Z')
    start.setUTCDate(start.getUTCDate()-29)
    const since=start.toISOString().slice(0,10)
    const records=Object.entries(wellness()).filter(([,x])=>x.kind==='daily').sort((a,b)=>b[1].date.localeCompare(a[1].date))
    const recent=records.map(([,x])=>x).filter(x=>x.date>=since&&x.date<=end)
    const rated=stories.filter(x=>!meta.has(x.id)&&x.date>=since&&x.date<=end&&(x.raw.mood||x.raw.energy))
    const byArea=orderAreas(uniq(rated.flatMap(x=>x.tags)),i=>areas[i]).map(i=>{
      const entries=rated.filter(x=>x.tags.includes(i))
      return '<details><summary>'+esc(areas[i])+' · '+entries.length+'</summary><p>Mood · '+ratingAverage(entries,'mood')+'<br>Energy level · '+ratingAverage(entries,'energy')+'</p>'+effectSummary(entries)+entries.map(compactEntry=>compact(compactEntry)).join('')+'</details>'
    }).join('')
    return wellBox(wellDate()+wellRow(wellBtn('wbDaily','Daily check-in','',true)+wellBtn('wbMeaning','Meaningful Time'))+
      '<article class="lc-box"><h3>Last 30 days</h3><p>Each observation stands alone. Blank days are skipped.</p>'+
      wellLabels.map((label,i)=>{
        const values=recent.map(x=>x.answers[i]).filter(Boolean)
        return '<p>'+label+' · '+(values.length?uniq(values).map(v=>esc(v)+' × '+values.filter(a=>a===v).length).join(' · '):'No observations')+'</p>'
      }).join('')+'</article><article class="lc-box"><h3>Recorded mood and energy</h3><p>Mood · '+ratingAverage(rated,'mood')+'<br>Energy level · '+ratingAverage(rated,'energy')+'</p>'+
      effectSummary(rated)+byArea+'<details><summary>Explore activities and ratings ('+rated.length+')</summary>'+rated.map(x=>ratings(x)+compact(x)).join('')+'</details></article>'+
      '<h3>My check-ins</h3>'+records.map(([id,x])=>'<article class="lc-box">'+wellBtn('wbEdit',x.date,id)+'<p>'+wellSummary(x)+'</p></article>').join(''))
  }
  function momentRows(query=''){
    const chosen=state.collection||'All memories'
    const list=stories.filter(x=>{
      const record=wellness()['moment:'+x.id]
      return (chosen==='All memories'||(chosen==='Reflected' ? !!record : record?.lists.includes(chosen))) &&
        [x.title,x.date,record?.note].join(' ').toLowerCase().includes(query.trim().toLowerCase())
    })
    return list.slice(0,state.limit||20).map(x=>{
      const id='moment:'+x.id, record=wellness()[id]
      return '<article class="lc-box">'+compact(x)+(record?'<p>'+wellSummary(record)+'</p>':'')+
        wellBtn('wbMoment',record?'Review reflection':'Reflect on this memory',x.id)+'</article>'
    }).join('')+(list.length>(state.limit||20)?wellBtn('wbMore','More memories'):'')||'<p>No matching memories yet.</p>'
  }
  function meaningfulView(){
    cover('Meaningful Time','Quality of life · Your own reflections')
    return wellBox('<p>Choose a memory to reflect on it. Only the collections you select are used.</p>'+
      wellRow(['All memories','Reflected',...timeLists].map(t=>wellBtn('wbCollection',t,t,t===(state.collection||'All memories'))).join(''))+
      '<label class="le-field">Search memories and reflections<input id="wb-query" type="search" value="'+esc(state.find||'')+'"></label><div id="wb-list">'+momentRows(state.find)+'</div>')
  }
  function wellEditor(){
    const x=state.fields, moment=x.kind==='moment'
    const item=moment&&stories.find(s=>s.id===x.source)
    if(moment&&!item){cover('Memory unavailable','');return wellBox('Return to Meaningful Time.')}
    cover(moment?'Meaningful Time':x.kind==='area'?'Personal satisfaction':'Daily check-in',item?item.title:x.area||x.date)
    const options=moment?['Yes','Somewhat','No','Unsure']:x.kind==='area'?['Very dissatisfied','Dissatisfied','Mixed','Satisfied','Very satisfied']:ratingScales.energy
    return wellBox('<div id="wb-fields" class="le-form"><p>'+esc(x.date)+' · Every question is optional.</p>'+
      wellFields(x.kind).map((label,i)=>'<label class="le-field">'+label+'<select name="answer'+i+'"><option value="">Unanswered</option>'+
        options.map(v=>'<option '+(x.answers[i]===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>').join('')+
      (moment?'<h3>My collections</h3>'+timeLists.map(t=>'<label class="fw-choice"><input type="checkbox" name="lists" value="'+t+'" '+(x.lists.includes(t)?'checked':'')+'>'+t+'</label>').join(''):'')+
      '<label class="le-field">'+(x.kind==='daily'?'What energized me, felt demanding or helped me recover?':'What would I like to remember?')+'<textarea rows="4" name="note">'+esc(x.note)+'</textarea></label>'+
      wellRow(wellBtn('wbSave','Save reflection','',true)+wellBtn('wbDiscard','Discard draft'))+'</div>')
  }
  function wellDraft(){
    const x=state.fields, root=$('#wb-fields')
    x.answers=wellFields(x.kind).map((_,i)=>root.querySelector('[name=answer'+i+']').value)
    x.lists=Array.from(root.querySelectorAll('input:checked'),el=>el.value)
    x.note=root.querySelector('textarea').value
    drafts['wb:'+state.ref]={id:state.ref,areas:[],originalAreas:[],fields:x,base:state.base}
    return persistDrafts()
  }
  async function wellAction(action,value){
    if(action==='wbEnergy'||action==='wbMeaning') change(action)
    else if(action==='wbCollection'){state.collection=value;state.limit=20}
    else if(action==='wbMore'){state.limit=(state.limit||20)+20;return render(scroller.scrollTop)}
    else if(action==='wbSave'||action==='wbDiscard'){
      const key='wb:'+state.ref
      if(action==='wbSave'){
        void wellDraft()
        const x=state.fields
        if(!x.answers.some(Boolean)&&!x.lists.length&&!x.note.trim()) return notify('Choose an observation or write a note first.')
        if(x.kind==='moment'&&!stories.some(s=>s.id===x.source)) return notify('Memory unavailable.')
        if(!await savePlanEdit({type:'wellness',id:state.ref,before:state.base,value:JSON.parse(JSON.stringify(x))}))return
      }
      delete drafts[key]
      if(!await persistDrafts())notify('Could not clear the local draft.')
      undo()
    } else {
      const kind=action==='wbDaily'?'daily':action==='wbArea'?'area':'moment'
      const date=$('#wb-date')?.value??today()
      if(!Journal.validDate(date)||date>today())return notify('Choose today or an earlier date.')
      const id=action==='wbEdit'?value:kind==='moment'?'moment:'+value:kind+':'+date+(kind==='area'?':'+value:'')
      const draft=drafts['wb:'+id], prior=wellness()[id]||null
      if(action==='wbEdit'&&!draft&&!prior)return
      change('wbEditor',id)
      state.base=draft?draft.base:prior
      state.fields=JSON.parse(JSON.stringify(draft?.fields||prior||{kind,date,answers:[],lists:[],note:'',
        area:kind==='area'?value:'',source:kind==='moment'?value:''}))
    }
    render()
  }
  // One foreground, explicitly requested snapshot. Never put totals in the
  // journal, navigation history, drafts, backups or the offline retry queue.
  let timeSnapshot=null, timeRequest=0, timeBusy=false, timeFailure=''
  const timeUnits=['Weekly','Monthly','Yearly']
  const timeTypes=['Work','Personal']
  const timeFocus=['Family','Friends','Health','Learning','Other']
  const timePrefs=()=>replica.view.data.timePreferences||{}
  const timeAreas=()=>orderAreas(uniq([...defaultAreas,...areas,...(timePrefs().mapping||[]).map(m=>m.area)]).filter(Boolean))
  function duration(ms){
    if(ms>0&&ms<60000)return 'Under 1 min'
    const minutes=Math.round(ms/60000)
    return Math.floor(minutes/60)+'h '+String(minutes%60).padStart(2,'0')+'m'
  }
  function timePeriod(){
    return reviewPeriod(state.timeUnit||'Weekly',state.timeAnchor||timeSnapshot.through)
  }
  function timeStats(period){
    const byCategory=new Map(), byArea=new Map(), byType=new Map(), byFocus=new Map()
    const mappings=new Map((timePrefs().mapping||[]).map(m=>[m.name,m]))
    const add=(map,key,n)=>map.set(key,(map.get(key)||0)+n)
    let total=0
    for(const [date,name,ms] of timeSnapshot.rows){
      if(date<period.start||date>period.end)continue
      total+=ms
      const rule=mappings.get(name)
      add(byCategory,name,ms)
      add(byArea,rule?.area||'',ms)
      add(byType,rule?.type||'',ms)
      add(byFocus,rule?.focus||'',ms)
    }
    return {total,byCategory,byArea,byType,byFocus}
  }
  function timeReport(){
    cover('Where My Time Goes','Time Tracker · Read-only')
    const error=timeFailure?'<p role="alert">'+esc(timeFailure)+'</p>':''
    if(!timeSnapshot)return wellBox('<article class="lc-box"><h3>Connect Time Tracker</h3>'+
      '<p>Use your Life Compass pairing to read daily category totals for this year and the two prior calendar years. No task titles, notes or timer controls are shared.</p>'+
      '<p>Totals stay in memory until you disconnect or reload. Refresh only when you choose. You can save mappings and time plans separately in Life Compass.</p>'+
      (timeBusy?'Reading totals…':wellBtn('ttLoad','Read Time Tracker totals','',true))+error+'</article>')
    const p=timePeriod(), result=timeStats(p), {total,byCategory,byArea,byType,byFocus}=result
    const prior=reviewPeriod(p.kind,adjacentReview(p,-1))
    const plan=new Map((timePrefs()[p.kind+p.start]||[]).map(x=>[x.area,x.hours]))
    function line(label,ms,base=total){
      return '<div class="tt-line"><div class="le-balance-line"><span>'+esc(label)+'</span><strong>'+duration(ms)+'</strong></div>'+
        '<div class="le-track"><span style="width:'+(base?100*ms/base:0)+'%"></span></div></div>'
    }
    function group(title,keys,values){
      return '<article class="lc-box"><h3>'+title+'</h3>'+keys.map(k=>line(k,values.get(k)||0)).join('')+
        (values.has('')?line('Unassigned',values.get('')):'')+'</article>'
    }
    const trends=[]
    for(let cursor=p;cursor.end>=timeSnapshot.from&&trends.length<6;cursor=reviewPeriod(p.kind,adjacentReview(cursor,-1)))
      trends.push([cursor.label+(cursor.start<timeSnapshot.from||cursor.end>timeSnapshot.through?' · Partial':''),timeStats(cursor).total])
    const max=Math.max(...trends.map(t=>t[1]))
    return wellBox(wellRow(timeUnits.map(u=>wellBtn('ttUnit',u,u,p.kind===u)).join(''))+
      wellRow((prior.end>=timeSnapshot.from?wellBtn('ttShift','Earlier','-1'):'')+'<strong>'+esc(p.label)+'</strong>'+
        (p.end<timeSnapshot.through?wellBtn('ttShift','Later','1'):''))+
      '<article class="lc-box"><h3>Tracked · '+duration(total)+'</h3><p>Eastern time · Snapshot '+esc(timeSnapshot.asOf.replace('T',' '))+'</p>'+
      (p.start<timeSnapshot.from||p.end>=timeSnapshot.through?'<p>Partial period · Includes running time up to refresh.</p>':'')+
      wellRow(timeBusy?'Refreshing…':wellBtn('ttLoad','Refresh totals')+wellBtn('ttDisconnect','Disconnect'))+error+'</article>'+
      wellRow(wellBtn('ttMap','Map categories','',true)+wellBtn('ttPlan','Plan hours'))+
      '<article class="lc-box"><h3>Time by category</h3><p>Tracker category, falling back to list name. Simultaneous categories count once under Overlap.</p>'+
      ([...byCategory].sort((a,b)=>b[1]-a[1]).map(([name,n])=>line(name??'Overlap',n)).join('')||'No time recorded for this period.')+'</article>'+
      '<article class="lc-box"><h3>Life areas · Planned and actual</h3><p>Plans cover the entire selected period. Only your mappings assign time.</p>'+
      orderAreas(uniq([...plan.keys(),...byArea.keys()])).map(k=>line((k||'Unassigned')+(plan.has(k)?' · Planned '+duration(plan.get(k)*3600000):''),byArea.get(k)||0)).join('')+'</article>'+
      group('Work and personal time',timeTypes,byType)+group('Time together, health and learning',timeFocus,byFocus)+
      '<article class="lc-box"><h3>'+p.kind+' trend</h3>'+trends.map(([label,n])=>line(label,n,max)).join('')+'</article>')
  }
  function timeEditor(){
    if(!timeSnapshot){cover('Disconnected','');return wellBox('Return to Where My Time Goes.')}
    const mapping=state.view==='ttMap', prior=state.before||[]
    cover(mapping?'Map categories':'Plan hours',mapping?'Apply across all periods':state.label)
    const pick=(key,values,current)=>'<label class="le-field">'+key+'<select><option value="">Unassigned</option>'+
      values.map(v=>'<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'
    return wellBox('<p>'+(mapping?'Assign categories to life areas, work or personal time, and a focus. Leave any selection blank to skip it.':'Enter decimal hours for the whole period. Leave blank to omit a plan.')+
      ' Only saved preferences sync with Life Compass. Time Tracker stays unchanged.</p>'+
      '<div id="tt-editor">'+state.names.map((name,i)=>{
        const old=prior.find(m=>(mapping?m.name:m.area)===name)
        return '<article class="lc-box"><h3>'+esc(name)+'</h3>'+(mapping?
          pick('Life area',state.options,old?.area)+pick('Time type',timeTypes,old?.type)+pick('Focus',timeFocus,old?.focus):
          '<label class="le-field">Planned hours<input inputmode="decimal" type="number" min="0" step="any" value="'+esc(old?.hours??'')+'"></label>')+'</article>'
      }).join('')+'</div>'+wellRow(wellBtn('ttSave',mapping?'Save mappings':'Save plan','',true)+wellBtn('back','Cancel')))
  }
  async function timeAction(action,value){
    if(action==='ttHome')change('ttHome')
    else if(action==='ttLoad'){
      if(timeBusy||browser)return
      const token=++timeRequest
      timeBusy=true
      timeFailure=''
      render()
      try{
        const result=await native({op:'timeTotals'})
        if(token!==timeRequest)return
        const x=result?.value
        if(result.status!==200||x?.kind!=='timeTotals'||!Journal.validDate(x.from)||!Journal.validDate(x.through)||
          !Array.isArray(x.rows)||!x.rows.every(([d,k,n])=>Journal.validDate(d)&&(k===null||typeof k==='string')&&Number.isSafeInteger(n)&&n>0))throw Error()
        timeSnapshot=x
      }catch{
        timeFailure='Unable to read totals. Check pairing and connectivity.'+(timeSnapshot?' Showing the previous snapshot.':'')
      }finally{if(token===timeRequest)timeBusy=false}
      if(!['ttHome','xpCompare','fiSection','fwAlign','fwPage'].includes(state.view)||token!==timeRequest)return
    }else if(action==='ttDisconnect'){
      timeRequest++
      timeSnapshot=null
      timeFailure=''
      state.timeAnchor=null
    }else if(!timeSnapshot)return
    else if(action==='ttUnit'){state.timeUnit=value;state.timeAnchor=timeSnapshot.through}
    else if(action==='ttShift')state.timeAnchor=adjacentReview(timePeriod(),Number(value))
    else if(action==='ttMap'||action==='ttPlan'){
      const p=timePeriod(), mapping=action==='ttMap'
      const key=mapping?'mapping':p.kind+p.start
      change(action,key)
      state.label=p.label
      state.before=timePrefs()[key]||null
      state.options=timeAreas()
      state.names=mapping?uniq([...timeSnapshot.rows.map(r=>r[1]),...(state.before||[]).map(m=>m.name)]).filter(Boolean).sort((a,b)=>a.localeCompare(b)):
        orderAreas(uniq([...state.options,...(state.before||[]).map(m=>m.area)]))
    }else if(action==='ttSave'){
      const values=[]
      for(const [i,card] of Array.from($('#tt-editor').children).entries()){
        const name=state.names[i]
        if(state.view==='ttMap'){
          const [area,type,focus]=Array.from(card.querySelectorAll('select'),el=>el.value)
          if(area||type||focus)values.push({name,area,type,focus})
        }else{
          const input=card.querySelector('input')
          if(!input.validity.valid||Number(input.value)>8785)return notify('Enter valid hours for '+name)
          if(input.value!=='')values.push({area:name,hours:Number(input.value)})
        }
      }
      if(!await savePlanEdit({type:'timePreference',id:state.ref,before:state.before,value:values}))return
      undo()
    }
    render()
  }
  const rhythms=['Ordinary week','Vacation','Busy season','Retirement','Custom']
  const rhythmFields=['My intention','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','Flexible time and rest']
  const alignmentFields=['What brought me the most joy?','What took the most energy?','Did I spend enough time with the people I love?',
    'Which areas received too little attention?','How did my actions reflect my values?','What deserves more of my time?',
    'What can I simplify?','What could I stop doing?','What would make next week more fulfilling?',
    'What might I regret neglecting if I lived this way for five more years?']
  const rhythmData=()=>replica.view.data.lifeRhythm||{}
  const rhythmKey=p=>p.kind+':'+p.start
  const rhythmWeek=()=>reviewPeriod('Weekly',today())
  const rhythmNote=t=>'<p class="le-mini">'+esc(t)+'</p>'
  function rhythmSources(){
    const db=replica.view.data
    const groups={'Life Vision & Goals':[],'Personal Commitments':[],'Weekly Focus':[],'Relationships & Connections':[],'Personal Values & Life Principles':[]}
    const add=(i,key,title,action,ref)=>groups[Object.keys(groups)[i]].push({key,title,action,ref})
    for(const [id,g] of Object.entries(goals()))add(0,'goal:'+id,g.title,'seeGoal',id)
    for(const [id,r] of plans())add(1,'plan:'+id,r.plan.title,'seePlan',id)
    for(const [slot,v] of Object.entries(db.focus||{}))if(slot.startsWith('week:'))
      for(const item of v.items)add(2,'week:'+item.id,slot.slice(5)+' · '+item.title,'fwOpen','fwWeek:'+slot.slice(5))
    for(const x of Object.values(db.relationships||{}))if(x.kind==='circle'&&x.person)
      add(3,'person:'+x.id,PeopleMerge.normalize(db,x.person),'rcNotice',x.id)
    for(const x of Object.values(db.valuesLibrary||{}))if(['value','principle'].includes(x.kind))
      add(4,'value:'+x.id,x.title,'pvDetail',x.id)
    return groups
  }
  function rhythmEvidence(p){
    const periodEnd=p.end<today()?p.end:today()
    const entries=stories.filter(x=>!meta.has(x.id)&&x.date>=p.start&&x.date<=periodEnd)
    const meaningful=entries.filter(x=>wellness()['moment:'+x.id]?.answers[0]==='Yes')
    const energizing=entries.filter(x=>x.raw.energy==='Energizing')
    const time=timeSnapshot&&timeSnapshot.through>=p.start&&timeSnapshot.from<=p.end?timeStats(p):null
    const top=time&&[...time.byCategory].filter(([name])=>name!==null).sort((a,b)=>b[1]-a[1])[0]
    const intentions=replica.view.data.focus?.['week:'+p.start]?.items.filter(x=>x.status!=='Released')||[]
    const assigned=rhythmData()['use:'+p.start]
    const facts=[['Tracked time',time?duration(time.total):'No snapshot'],['Most tracked',top?top[0]:'No category'],
      ['Family time',time?.byFocus.has('Family')?duration(time.byFocus.get('Family')):'No mapped time'],
      ['Marked meaningful',meaningful.length?String(meaningful.length):'None marked'],
      ['Marked energizing',energizing[0]?.title||'None marked']]
    if(p.kind==='Weekly')facts.push(['Intention',assigned?.answers[0]||intentions[0]?.title||'Not set'])
    return {facts,meaningful,energizing,intentions,assigned,time}
  }
  function rhythmFacts(x){
    return '<div class="rh-facts">'+x.facts.map(([label,value])=>'<div><span class="le-mini">'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>').join('')+'</div>'+
      (x.time?rhythmNote('Time Tracker · '+timeSnapshot.asOf.replace('T',' ')+' · Eastern time'):'')
  }
  function rhythmDashboard(){
    const p=rhythmWeek(), x=rhythmEvidence(p)
    return '<section class="lc-box pv-summary rh-summary">'+wellRow(link('rhWeek','My Life This Week')+rhythmNote(p.label))+
      rhythmFacts(x)+wellRow(link('rhIdeal','My Ideal Week')+link('rhReview','Life Alignment Review',rhythmKey(p)))+
      rhythmNote('Week ends '+p.end+' · '+(rhythmData()[rhythmKey(p)]?'Review saved':'Optional reflection'))+'</section>'
  }
  function rhythmWeekPage(){
    const p=rhythmWeek(), x=rhythmEvidence(p)
    state.asOf=today()
    cover('My Life This Week',p.label)
    const collection=(name,items)=>'<details class="lc-box"><summary>'+name+' ('+items.length+')</summary>'+items.map(i=>compact(i)).join('')+'</details>'
    return wellBox(rhythmFacts(x)+wellRow(wellBtn('rhIdeal','My Ideal Week')+wellBtn('rhReview','Life Alignment Review',rhythmKey(p),true))+
      (x.assigned?rhythmCard(x.assigned,rhythmFields):rhythmNote('No rhythm selected for this week.'))+
      '<h3>Weekly focus</h3>'+x.intentions.map(i=>rhythmNote(i.title)).join('')+link('fwOpen','Review weekly priorities','fwWeek:'+p.start)+
      collection('Marked meaningful',x.meaningful)+collection('Marked energizing',x.energizing)+
      wellRow(link('balance','Life Balance')+link('wbEnergy','My Energy & Well-being')+link('wbMeaning','Meaningful Time')+(browser?'':link('ttHome','Where My Time Goes')))+
      rhythmNote('Moments use your own answers and energy labels. The most recent energizing activity appears above.'))
  }
  function rhythmCard(record,labels){
    const sources=Object.values(rhythmSources()).flat()
    return '<article class="lc-box"><h3>'+esc(record.title)+'</h3>'+record.answers.map((text,i)=>text?
      '<h4>'+esc(labels[i])+'</h4><p class="bk-prose">'+esc(text)+'</p>':'').join('')+
      wellRow(record.refs.map(key=>{
        const s=sources.find(r=>r.key===key)
        return s?link(s.action,s.title,s.ref):rhythmNote('Link unavailable')
      }).join(''))+'</article>'
  }
  function rhythmIdeal(){
    const p=reviewPeriod('Weekly',state.rhDate||today()), db=rhythmData(), applied=db['use:'+p.start]
    const id='template:'+(state.rhIndex||0), record=db[id]
    cover('My Ideal Week','Life rhythm · '+p.label)
    return wellBox(wellRow(rhythms.map((name,i)=>wellBtn('rhSelect',name,i,id==='template:'+i)).join(''))+
      rhythmNote('Design a reusable week. Applying a template copies it only to the week you choose. No targets or reminders are created.')+
      wellRow(wellBtn('rhEdit',drafts['rh:'+id]?'Continue template':record?'Edit template':'Design this week',id,true)+
        (record?wellBtn('rhUse','Use for this week',id):''))+
      wellRow(wellBtn('rhMove','Previous week','-1')+rhythmNote(p.label)+wellBtn('rhMove','Next week','1'))+
      (applied?'<details class="lc-box"><summary>Selected · '+esc(applied.title)+'</summary>'+rhythmCard(applied,rhythmFields)+'</details>':rhythmNote('No rhythm selected.'))+
      (record?rhythmCard(record,rhythmFields):'<article class="lc-box"><h3>'+rhythms[state.rhIndex||0]+'</h3>'+rhythmNote('Start with one intention, such as a family dinner, an afternoon walk or a quiet Sunday. Leave any day open.')+'</article>')+
      wellRow(link('fwOpen','Weekly Focus','fwWeek:'+p.start)+link('rhReview','Life Alignment Review',rhythmKey(p))))
  }
  function rhythmReview(){
    const p=reviewPeriod(state.rhKind,state.rhDate), key=rhythmKey(p), db=rhythmData(), record=db[key]
    cover('Life Alignment Review',p.label)
    return wellBox(wellRow(reviewKinds.map(k=>wellBtn('rhUnit',k,k,k===p.kind)).join(''))+
      wellRow(wellBtn('rhMove','Earlier','-1')+rhythmNote(p.label)+wellBtn('rhMove','Later','1'))+
      wellRow(wellBtn('rhEdit',drafts['rh:'+key]?'Continue review':record?'Edit answers':'Reflect now',key,true)+link('rhIdeal','My Ideal Week'))+
      (record?rhythmCard(record,alignmentFields)+'<label class="le-field">Choose an answer<select id="rh-choice">'+
        record.answers.map((text,i)=>text?'<option value="'+i+'">'+esc(alignmentFields[i])+'</option>':'').join('')+'</select></label>'+
        wellRow(wellBtn('rhPlan','Draft commitment')+wellBtn('rhFocus','Draft weekly priority'))+rhythmNote('Review and save separately. Weekly priorities open in the current week.'):'')+
      '<h3>From this period</h3>'+rhythmFacts(rhythmEvidence(p))+
      '<h3>Saved reviews</h3>'+ (Object.keys(db).filter(k=>reviewKinds.includes(k.split(':')[0])).sort((a,b)=>b.slice(-10).localeCompare(a.slice(-10))).map(k=>link('rhReview',db[k].title,k)).join('')||rhythmNote('No reviews saved yet.')))
  }
  function rhythmEditor(){
    const x=state.rhFields, template=state.ref.startsWith('template:'), labels=template?rhythmFields:alignmentFields
    cover(template?'Design my week':'Life Alignment Review',x.title)
    const links=Object.entries(rhythmSources()).map(([label,items])=>'<details class="lc-box"><summary>'+esc(label)+'</summary>'+
      (items.map(s=>'<label class="fw-choice"><input type="checkbox" value="'+esc(s.key)+'" '+(x.refs.includes(s.key)?'checked':'')+'>'+esc(s.title)+'</label>').join('')||rhythmNote('Nothing to link yet.'))+'</details>').join('')
    return wellBox('<div id="rh-fields" class="le-form">'+rhythmNote('Every prompt is optional. Changes stay in a local draft until saved.')+
      (template?'<label class="le-field">Rhythm name<input name="rhTitle" value="'+esc(x.title)+'"></label>':'')+
      labels.map((label,i)=>(!template&&(i===0||i===5)?'<h3>'+(i?'Looking forward':'Looking back')+'</h3>':'')+
        '<label class="le-field">'+esc(label)+'<textarea rows="2" name="rh'+i+'">'+esc(x.answers[i])+'</textarea></label>').join('')+
      '<h3>Optional links</h3>'+links+wellRow(wellBtn('rhSave',template?'Save template':'Save alignment review','',true)+wellBtn('rhDiscard','Discard draft'))+'</div>')
  }
  function rhythmRead(){
    const x=state.rhFields, root=$('#rh-fields')
    x.title=root.querySelector('input[name=rhTitle]')?.value??x.title
    x.answers=Array.from(root.querySelectorAll('textarea'),el=>el.value.trim())
    const refs=new Set(x.refs)
    for(const el of root.querySelectorAll('input[type=checkbox]'))el.checked?refs.add(el.value):refs.delete(el.value)
    x.refs=[...refs]
  }
  function rhythmDraft(){
    state.rhDiscarding=false
    $('[data-do=rhDiscard]').textContent='Discard draft'
    rhythmRead()
    drafts['rh:'+state.ref]={id:state.ref,areas:[],originalAreas:[],fields:state.rhFields,base:state.rhBase}
    persistDrafts().then(ok=>{if(!ok)notify('Could not store the draft on this device.')})
  }
  async function rhythmAction(action,value){
    const db=rhythmData()
    if(action==='rhWeek'||action==='rhIdeal')change(action)
    else if(action==='rhReview'){
      const [kind,date]=(value||rhythmKey(rhythmWeek())).split(':')
      change(action)
      state.rhKind=kind
      state.rhDate=date
    }else if(action==='rhSelect')state.rhIndex=Number(value)
    else if(action==='rhUnit')state.rhKind=value
    else if(action==='rhMove')state.rhDate=adjacentReview(reviewPeriod(state.rhKind||'Weekly',state.rhDate||today()),Number(value))||today()
    else if(action==='rhEdit'){
      const draft=drafts['rh:'+value], [kind,d]=value.split(':')
      change('rhEditor',value)
      state.rhBase=draft?draft.base:db[value]||null
      state.rhFields=JSON.parse(JSON.stringify(draft?.fields||state.rhBase||{title:kind==='template'?rhythms[Number(d)]:kind+' · '+reviewPeriod(kind,d).label,answers:[],refs:[]}))
    }else if(action==='rhUse'){
      const id='use:'+reviewPeriod('Weekly',state.rhDate||today()).start
      if(!db[value])return
      if(db[id]&&!Journal.equal(db[id],db[value])&&state.rhConfirm!==id+value){
        state.rhConfirm=id+value
        return notify('Tap again to replace this week’s selection.')
      }
      if(!await savePlanEdit({type:'rhythm',id,before:db[id]||null,value:db[value]}))return
      state.rhConfirm=''
    }else if(action==='rhSave'||action==='rhDiscard'){
      if(action==='rhDiscard'&&drafts['rh:'+state.ref]&&!state.rhDiscarding){
        state.rhDiscarding=true
        $('[data-do=rhDiscard]').textContent='Confirm discard'
        return
      }
      if(action==='rhSave'){
        rhythmRead()
        const x=state.rhFields
        if(!x.title.trim()||(!x.answers.some(Boolean)&&(!state.ref.startsWith('template:')||!x.refs.length)))return notify(state.ref.startsWith('template:')?'Keep a name and add an intention or link.':'Write at least one answer to save this review.')
        if(!await savePlanEdit({type:'rhythm',id:state.ref,before:state.rhBase,value:JSON.parse(JSON.stringify(x))}))return
      }
      delete drafts['rh:'+state.ref]
      if(!await persistDrafts())notify('Could not clear the local draft.')
      undo()
    }else if(action==='rhPlan'||action==='rhFocus'){
      const record=db[rhythmKey(reviewPeriod(state.rhKind,state.rhDate))]
      const title=record?.answers[Number($('#rh-choice')?.value)]
      if(!title)return
      if(action==='rhPlan')openPlan(null,{title,purpose:'Life Alignment Review · '+record.title})
      else{
        const start=rhythmWeek().start, items=replica.view.data.focus?.['week:'+start]?.items||[]
        if(drafts['focus:fwWeek:'+start])return notify('Finish your weekly focus draft first.')
        if(items.length>=3)return notify('This week already has three priorities.')
        if(items.some(x=>x.title===title))return notify('Already in weekly focus.')
        change('fwWeek',start)
        state.rhPriority=title
      }
    }
    render()
  }
  function balanceView() {
    const report = balanceData(state.days || 30,state.anchor)
    const {rows,counts,days,range,previous,targets} = report
    state.asOf = today()
    const ranked = [...rows].sort((a,b) => b.share - a.share || b.before - a.before)
    const active = ranked.filter(r => r.now.length)
    const gaps = ranked.filter(r => r.now.length <= 1)
    cover('My Life Balance',range)
    const legend = orderAreas(active.slice(0,3),r=>r.name).map(r => btn('balanceArea',
      `${areaIcon(r.index)}<span>${esc(r.name)}</span><strong>${percentage(r.share)}</strong>`,
      'le-key',r.name,`style="${ac(r.index)}"`)).join('')
    const card = r => {
      const target = r.target === null ? '' : `<span>Target ${r.target}%</span>`
      return btn('balanceArea',`<span class="le-balance-line">${areaIcon(r.index, 19)}<strong>${esc(r.name)}</strong>
        <b>${percentage(r.share)}</b>${I('right',15)}</span>
        <span class="le-track"><span style="width:${r.share || 0}%"></span>
        ${r.target === null ? '' : `<i style="left:${r.target}%"></i>`}</span>
        <span class="le-balance-line">${memories(r.now.length)} · Previous ${percentage(r.before)} ${target}</span>
        <span class="le-emotions"><span>Mood · ${ratingAverage(r.now,'mood')}</span>
        <span>Energy level · ${ratingAverage(r.now,'energy')}</span>${effectSummary(r.now)}</span>`,
        'le-balance-card',r.name,`style="${ac(r.index)}"`)
    }
    return `<div class="le-length le-balance">
      ${wellRow((browser?'':wellBtn('ttHome','Where My Time Goes'))+wellBtn('wbEnergy','My Energy & Well-being')+wellBtn('wbMeaning','Meaningful Time'))}
      ${wellRow(reviewKinds.map(k=>wellBtn('balanceUnit',k,k,k===days)).join(''))}
      ${reviewKinds.includes(days)?wellRow(wellBtn('balanceShift','Earlier','-1')+(report.end<today()?wellBtn('balanceShift','Later','1'):'')+'<span>'+range+'</span>'):''}
      <div class="le-filters" role="group" aria-label="Period ending today">
        ${[30,90,365].map(n=>btn('balanceDays',n+' days','',n,`aria-pressed="${n===days}"`)).join('')}</div>
      <section class="le-overview">${balanceChart(orderAreas(active,r=>r.name),counts.now)}
        <div>${legend ? '<h3>Top areas</h3>'+legend : '<h3>No tagged memories</h3><p>Try a longer period.</p>'}</div>
      </section>
      <div class="le-baseline">Previous · ${previous} · ${memories(counts.prior)}</div>
      <p>Shares describe recorded activity. They do not measure time or satisfaction. Each memory is split equally among its areas.</p>
      <div class="le-balance-actions">${btn('priorities',Object.keys(targets).length?'Edit priorities':'Set priorities','le-ghost')}
        ${btn('balanceGaps',`Few or none (${gaps.length})`,'le-ghost','',`aria-pressed="${!!state.gaps}"`)}</div>
      <details class="le-revisit"><summary>Priority history</summary>${(replica.view.data.balanceHistory||[]).slice().reverse().map(h=>'<p>'+esc(h.date)+' · '+(orderAreas(Object.entries(h.targets), ([name])=>name).map(([name,n])=>esc(name)+' '+n+'%').join(' · ')||'Cleared')+'</p>').join('')||'<p>No changes recorded.</p>'}</details>
      <h3>${state.gaps?'One or no memories':'All life areas'}</h3>
      <p>Choose a slice or area to see the entries. Averages use recorded ratings only.</p>
      <div class="le-balance-cards">${orderAreas(state.gaps ? gaps : ranked,r=>r.name).map(card).join('') || 'Every area has at least two memories.'}</div>
      <details class="le-revisit"><summary>How Life Balance works</summary>
      <p>${reviewKinds.includes(days)?'Current periods run through today and compare with the preceding full period.':'The last '+days+' days include today.'} Only visible memories with an exact start date and a life area count. A memory tagged twice contributes half to each share and appears in both lists.</p>
      <p>Each recorded rating counts once in each tagged area. Mood runs from Difficult (1) to Great (5). Energy levels run from Very low (1) to Very high (5). Older event effects are counted separately. A dash means no tagged memories in the period. Share totals may differ slightly from 100% after rounding.</p></details>
    </div>`
  }
  function balanceAreaView() {
    const report = balanceData(state.days,state.anchor)
    state.asOf = today()
    cover(state.ref,report.range)
    const row = report.rows.find(r => r.name === state.ref)
    if (!row) return '<p>This area is no longer visible.</p>'
    const period = (label,range,items,share) => `<section class="le-block">
      <h3>${label} · ${percentage(share)}</h3>
      <p>${range} · ${memories(items.length)}</p>
      <p>Mood · ${ratingAverage(items,'mood')}<br>Energy level · ${ratingAverage(items,'energy')}</p>
      ${effectSummary(items)}
      ${items.map(x=>ratings(x)+compact(x)).join('')}</section>`
    return `<div class="le-length le-balance">
      ${row.target===null ? '' : '<p>Personal target · '+esc(row.target)+'%</p>'}
      ${satisfaction(row.name)}
      ${period('Current',report.range,row.now,row.share)}
      ${period('Previous',report.previous,row.prior,row.before)}</div>`
  }
  function priorityStatus() {
    const values = Object.values(state.inputs).filter(v=>v!=='')
    const sum = values.reduce((s,v)=>s+Number(v),0)
    const valid = values.every(v=>/^\d{1,3}$/.test(v) && Number(v)<=100)
    if (!valid) return {message:'Use whole percentages from 0 to 100.'}
    if (!values.length) return {message:'No targets set', targets:{}}
    const message = sum + '% of 100%' + (sum<100?' · '+(100-sum)+'% left':sum>100?' · '+(sum-100)+'% over':'')
    if (sum!==100) return {message}
    return {message,targets:Object.fromEntries(Object.entries(state.inputs).filter(([,v])=>v!=='').map(([k,v])=>[k,Number(v)]))}
  }
  function priorityEditor() {
    cover('Personal priorities','Life Balance')
    return `<div class="le-length le-balance"><p>Choose the share you want for each area. Use whole percentages totaling 100. Leave areas blank to skip them. Saved targets sync with your journal.</p>
      <div class="le-target-total" role="status">${priorityStatus().message}</div>
      <div class="le-balance-cards">${orderAreas(Object.entries(state.inputs), ([name])=>name).map(([name,v])=>
        `<label class="le-target-row"><span>${esc(name)}</span><input inputmode="numeric" type="text" maxlength="3" placeholder="—" data-goal="${esc(name)}" value="${esc(v)}">%</label>`).join('')}</div>
      <div class="le-balance-actions">${btn('saveTargets','Save priorities','le-go')}${btn('clearTargets','Clear all','le-ghost')}</div>
      <p>Clear all and save to remove your targets. Back cancels unsaved changes.</p></div>`
  }
  let dismissedPatterns = new Set(), patternRows = []
  const patternStore = 'life-patterns-v1'
  async function loadPatterns(){
    try {
      const keys = browser ? JSON.parse(sessionStorage.getItem(patternStore)||'[]') :
        (await native({op:'patterns'})).keys
      if(Array.isArray(keys)) dismissedPatterns = new Set(keys)
    } catch { /* Reading the journal remains available without preferences. */ }
  }
  function discoverPatterns(){
    const groups = new Map()
    function add(kind,label,x,evidence,match=true){
      label = label.normalize('NFKC').trim().replace(/\s+/g,' ').replace(/[.!。]+$/,'')
      if(!label) return
      const key = JSON.stringify([kind,label.toLowerCase()])
      if(!groups.has(key)) groups.set(key,{key,kind,label,hits:new Map(),total:new Set()})
      const g = groups.get(key)
      g.total.add(x.id)
      if(match) g.hits.set(x.id,{x,evidence})
    }
    for(const x of stories){
      const r=x.raw, topic=x.topic.trim() || r.title?.trim() || ''
      const good=['Good','Great'].includes(r.mood)
      if(ratingScales.mood.includes(r.mood)){
        add('Recurring challenge',topic,x,r.mood,['Difficult','Low'].includes(r.mood))
        add('Positive activity',topic,x,r.mood,good)
        for(const person of x.people) add('Relationship',person,x,r.mood,good)
      }
      if(energyEffects.includes(r.energy) && r.energy!=='Neutral')
        add('Energy effect · '+r.energy,topic,x,r.energy)
      if(['High','Very high','Low','Very low'].includes(r.energy))
        add('Energy level · '+(r.energy.includes('high')||r.energy==='High'?'High':'Low'),topic,x,r.energy)
      add('Repeated lesson',x.lesson,x,x.lesson)
      if(r.decision && ['Yes','No','With changes'].includes(r.again))
        add('Decision',x.topic.trim() || r.area || topic,x,'Would choose again · Yes',r.again==='Yes')
      if(!r.actionStatus || r.actionStatus==='Open') add('Unfinished intention',x.next,x,x.next)
    }
    return [...groups.values()].filter(g=>{
      if(g.hits.size<2 || (g.kind==='Decision' && g.hits.size!==g.total.size)) return false
      if(g.kind==='Recurring challenge')
        return new Set([...g.hits.values()].map(({x})=>x.period).filter(p=>!p.endsWith('-00'))).size>=2
      return true
    }).sort((a,b)=>b.hits.size-a.hits.size)
  }
  function patternsView(){
    cover('Patterns','Across all years')
    patternRows=discoverPatterns()
    const hidden=patternRows.filter(g=>dismissedPatterns.has(g.key)).length
    const cards=patternRows.map((g,i)=>{
      if(dismissedPatterns.has(g.key)!==!!state.showHidden) return ''
      return `<article class="le-block" style="overflow-wrap:anywhere">
        <p class="le-mini">${g.kind} · ${g.hits.size} matches${g.total.size>g.hits.size?' of '+g.total.size+' rated entries':''}</p>
        <h3>${esc(g.label)}</h3>
        <details><summary>Dates &amp; evidence</summary>${[...g.hits.values()].map(({x,evidence})=>
          `<p>${esc(displayDate(x))} · ${link('read',x.title,x.id)}<br>${esc(evidence)}</p>`).join('')}</details>
        <div class="le-row le-plan-actions">${state.showHidden?'':btn('patternStep','Create follow-up','le-go',i)+btn('patternPlan','Make commitment','le-ghost',i)}
        ${btn('patternHide',state.showHidden?'Restore':'Dismiss','le-ghost',i)}</div></article>`
    }).join('')
    return `<div class="le-length"><p>Two or more entries with the same topic or, if missing, title. Challenges require low moods across different months. Positive activities and people use Good or Great moods. Decisions require unanimous Yes by topic or area. Lessons and open steps match wording.</p>
      <p class="le-mini">Energy effects and levels are separate. Matches show associations only. Dismissals stay ${browser?"in this tab until sign-out or close":"on this device"}.</p>
      ${hidden||state.showHidden?btn('patternToggle',state.showHidden?'Back to patterns':'Dismissed · '+hidden,'le-ghost'):''}
      ${cards||'<p>No matching patterns yet.</p>'}</div>`
  }
  // A commitment is separate from its supporting memories. Only an explicit
  // completion counts toward the target. Never derive activity from a link.
  function planId(prefix) {
    return prefix + '-' + Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2,'0')).join('')
  }
  const planRecords = () => replica.view.data.commitments ?? {}
  // Reserve a disjoint length from random 32-digit manual log IDs.
  function evidenceKey(id) {
    return 'log-f' + Array.from(id,
      char=>char.codePointAt(0).toString(16).padStart(6,'0')).join('')
  }
  function progress(record,now,findMatches=true) {
    const p = record.plan
    const entries = Object.entries(record.log ?? {}).filter(([,x])=>Journal.validDate(x.date))
    const logs = entries.filter(([,x])=>!x.removed && !x.sourceId)
    const manual = new Set(logs.map(([,x])=>x.date))
    const review = []
    if(!findMatches&&!entries.some(([,x])=>x.sourceId&&!x.removed)){
      logs.sort((a,b)=>b[1].date.localeCompare(a[1].date))
      return {logs,review}
    }
    const groups = [
      ['meet','met','meeting'],['friend','friends','朋友','好友'],
      ['exercise','exercised','exercising','workout','锻炼','运动','健身'],
      ['walk','walked','walking','散步'],['run','ran','running','跑步'],
      ['read','reading','读书','阅读']
    ]
    const words = text=>text.normalize('NFKC').toLowerCase().match(/[a-zà-ž]+|[\p{Script=Han}]+/gu) || []
    const contains = (list,w)=>list.includes(w) || (/\p{Script=Han}/u.test(w) && list.some(t=>t.includes(w)))
    const title = words(p.title)
    const terms = groups.filter(g=>g.some(w=>contains(title,w)))
    for (const w of title) {
      if (w.length>=4 && !terms.some(g=>g.includes(w)) &&
          !'every with from have more this once twice times week weekly month monthly daily year each about after before spend time make take'.split(' ').includes(w)) terms.push([w])
    }
    for (const x of stories) {
      if (meta.has(x.id) || !x.id) continue
      const key = evidenceKey(x.id)
      const old = record.log?.[key] ?? null
      if (old && !old.removed) {
        if (!manual.has(old.date)) logs.push([key,old])
        else review.push({key,x,old,covered:true})
        continue
      }
      if (!findMatches || p.status!=='Active' || x.date<p.start || x.date>now || (p.end && x.date>p.end) ||
          manual.has(x.date) || !Journal.validDate(x.date)) continue
      const body = words(x.title+' '+x.note)
      const hits = terms.map(g=>g.find(w=>contains(body,w))).filter(Boolean)
      if (hits.length>=Math.max(1,Math.min(2,terms.length))) review.push({key,x,old,hits})
    }
    logs.sort((a,b)=>b[1].date.localeCompare(a[1].date))
    return {logs,review}
  }
  function evidenceView(id,review) {
    const row = ({key,x,old,hits,covered})=>`<div class="le-log">
      ${esc(displayDate(x))} · ${link('read',x.title,x.id)}
      <p class="le-mini">${covered?'Manual log takes precedence on '+longdate(old.date)+'. This confirmation is not counted.':'Journal mentions “'+esc(hits.join('”, “'))+'”.'}</p>
      <div class="le-row">${covered ? '' : btn('confirmMatch','Confirm completion','le-go',id+':'+key)}
      ${old?.removed?'':btn('ignoreMatch',covered?'Remove confirmation':'Ignore','le-ghost',id+':'+key)}</div></div>`
    const pending = review.filter(r=>!r.old)
    const ignored = review.filter(r=>r.old?.removed)
    return review.filter(r=>r.covered).map(row).join('') +
      (pending.length?`<details open><summary>Possible matches · ${pending.length}</summary>${pending.map(row).join('')}</details>`:'') +
      (ignored.length?`<details><summary>Ignored · ${ignored.length}</summary>${ignored.map(row).join('')}</details>`:'')
  }
  const prompts = ['What went well?', 'What got in the way?', 'Is this still important to you?', 'What would you do differently?']
  const choices = {Continue:'Active', Increase:'Active', Reduce:'Active', Pause:'Paused', Complete:'Completed', Retire:'Abandoned'}
  function termsOf(p) {
    const {start,end,status,target,frequency} = p
    return {start,end,status,target,frequency}
  }
  function preserveTerms(before,after) {
    if (before && before.title!==after.title)
      after.previousTitles = [...(before.previousTitles||[]),{until:today(),title:before.title}]
    if (before && !Journal.equal(termsOf(before),termsOf(after))) {
      after.history = [...(before.history || []),{until:today(),title:before.title,...termsOf(before)}]
    }
    return after
  }
  function resultFor(p,logs,period) {
    let target = 0
    const entries = logs.filter(([,x])=>x.date>=period.start && x.date<=period.end)
    const versions = [...(p.history || []),p]
    for (let day=period.start; day && day<=period.end; day=adjacentReview({end:day},1)) {
      const v = versions.find(x=>!x.until || day<x.until)
      if (day<v.start || (v.end && day>v.end) || v.status!=='Active') continue
      const span = v.frequency==='Daily'?null:reviewPeriod(v.frequency,day)
      target += v.target / (span ? 1+(Date.parse(span.end)-Date.parse(span.start))/86400000 : 1)
    }
    const actual = entries.length
    const goal = target ? Number(target.toFixed(3)) : 0
    const summary = 'Target '+goal+' · Actual '+actual+(goal?' · '+Math.round(100*actual/target)+'%':'')
    return {summary,entries,goal,actual}
  }
  function trends(id,p,logs,now) {
    const first = [p.start,...(p.history||[]).map(v=>v.start),...logs.map(([,x])=>x.date)].sort()[0]
    return ['Weekly','Monthly','Yearly'].map(kind=>{
      let period = reviewPeriod(kind,now)
      const rows = []
      for (let i=0;i<12 && period && period.end>=first;i++) {
        const {summary,entries,goal} = resultFor(p,logs,period)
        const key = kind+':'+period.start
        const saved = p.reviews?.[key]
        const evidence = entries.map(([,x])=>'<p>'+longdate(x.date)+' · '+(x.sourceId && get(x.sourceId)?link('read',get(x.sourceId).title,x.sourceId):esc(x.note||'Manual completion'))+'</p>').join('')
        rows.push(`<div class="le-log"><details><summary>${period.label}${i?'':' · In progress'}<br>${summary}</summary>
          ${evidence || '<p>No recorded completions.</p>'}</details>
          ${saved?`<details><summary>Reviewed · ${esc(saved.choice)}</summary><p class="le-note">${esc(saved.notes)}</p>
          <p>Preview a personal reflection. Only Save in the journal editor adds it to Life Compass.</p>
          ${btn('publishPlan','Preview journal reflection','le-ghost',id+':'+key)}</details>`:
          i && kind!=='Yearly' && (goal || entries.length)?btn('adjust','Review & adjust','le-ghost',id+':'+key):''}</div>`)
        const previous = adjacentReview(period,-1)
        period = previous && reviewPeriod(kind,previous)
      }
      return `<details><summary>${kind} progress</summary>${rows.join('')||'Tracking begins on '+longdate(p.start)+'.'}</details>`
    }).join('')
  }
  function adjustment() {
    const p = state.original
    cover('Review & Adjustment',p.title)
    return `<form id="le-plan-form" class="le-length le-form le-plans">
      <h3>${esc(p.title)} · ${state.periodInfo.label}</h3><p>${state.result.summary}</p>
      <p>Optional reflection</p>
      ${prompts.map((q,i)=>`<label class="le-field">${q}<textarea rows="2" name="q${i}">${esc(state.values['q'+i]||'')}</textarea></label>`).join('')}
      <label class="le-field">From today · currently ${p.target} / ${p.frequency.toLowerCase()} (${p.status})<select name="decision">${Object.keys(choices).map(x=>`<option ${x===state.values.decision?'selected':''}>${x}</option>`).join('')}</select></label>
      <label class="le-field">New target for Increase or Reduce<input type="number" name="target" value="${esc(state.values.target)}"></label>
      <p>Reviews stay with this commitment. You can choose to share one with your journal later.</p>
      <p class="le-error" role="alert"></p>${btn('planSave','Save review','le-go')}${btn('back','Cancel','le-ghost')}</form>`
  }
  function planCard(id,record,now) {
    const p = record.plan
    const {logs,review} = progress(record,now)
    const anchor = now < p.start ? p.start : p.end && now > p.end ? p.end : now
    const period = p.frequency === 'Daily' ? {start:anchor,end:anchor,label:longdate(anchor)}
      : reviewPeriod(p.frequency,anchor)
    const count = logs.filter(([,x]) => x.date >= period.start && x.date <= period.end &&
      x.date >= p.start && (!p.end || x.date <= p.end)).length
    const linked = p.linkedIds.map(get).filter(Boolean)
    const active = p.status === 'Active'
    const phase = !active ? p.status : now < p.start ? 'Upcoming' : now > anchor ? 'Ended' : 'Active'
    const span = longdate(p.start) + (p.end ? ' – '+longdate(p.end) : ' onward')
    return `<article class="le-plan">
      <div class="le-split le-mini"><strong>${phase}</strong><span>${p.frequency} · ${period.label}</span></div>
      <h3>${esc(p.title)}</h3>
      ${p.purpose ? `<p>${esc(p.purpose)}</p>` : ''}
      ${supportingGoals(id,p)}
      <div class="le-plan-count"><strong>${count} / ${p.target}</strong> done</div>
      <div class="le-track"><span style="width:${Math.min(100,100*count/p.target)}%"></span></div>
      <p class="le-mini">${span}</p>
      <div class="le-row">
        ${active && now >= p.start ? btn('planLog',phase === 'Ended' ? 'Log past completion' : 'Log completion','le-go',id) : ''}
        ${valueLinks('plan:'+id)}
        ${btn('planEdit','Edit commitment','le-ghost',id)}
      </div>
      ${p.reviews ? `<details><summary>Saved reviews · ${Object.keys(p.reviews).length}</summary>
        ${Object.entries(p.reviews).reverse().map(([key,r])=>`<section><p class="le-note">${esc(r.notes)}</p>
        ${btn('publishPlan','Preview journal reflection','le-ghost',id+':'+key)}</section>`).join('')}</details>` : ''}
      <h3>Progress trends</h3>
      <p class="le-mini">Last 12 periods including this one. Targets reflect active days, prorated across calendar periods. Open a date for evidence. Review a finished week or month below.</p>
      ${trends(id,p,logs,now)}
      ${evidenceView(id,review)}
      <details><summary>Completion history · ${logs.length}</summary>
        ${logs.map(([key,x])=>`<div class="le-log"><b>${longdate(x.date)}</b>
          ${x.sourceId ? link('read',get(x.sourceId).title,x.sourceId) : ''}
          ${x.note ? `<p>${esc(x.note)}</p>` : ''}
          <details><summary>Correct entry</summary>
            ${btn('planRemove','Remove this completion','le-ghost',id+':'+key)}</details></div>`).join('') ||
          '<p>Each saved completion will appear here.</p>'}
      </details>
      ${linked.length ? `<details><summary>Supporting memories · ${linked.length}</summary>
        ${linked.map(x=>`<p>${esc(displayDate(x))} · ${link('read',x.title,x.id)}</p>`).join('')}</details>` : ''}
    </article>`
  }
  function commitmentsView() {
    state.asOf = today()
    const records = Object.entries(planRecords()).filter(([,r])=>Journal.validPlan(r?.plan))
    records.sort(([,a],[,b])=>Journal.commitmentStates.indexOf(a.plan.status) -
      Journal.commitmentStates.indexOf(b.plan.status) || b.plan.start.localeCompare(a.plan.start))
    cover('Personal Commitments','Across all years')
    return `<div class="le-length le-plans">
      <h2>Progress Tracking</h2>
      <p><strong>Commitment Review &amp; Adjustment</strong></p>
      <p class="le-mini">Each finished week and month is ready to review automatically. Explore weekly, monthly and yearly trends, reflect or adjust your plan.</p>
      <p class="le-mini">Review journal matches by keyword. Confirm only completed activities. A manual log covers that date and takes priority over matches.</p>
      <div class="le-balance-actions">${btn('planNew','New commitment','le-go')}
        ${btn('patterns','Explore patterns','le-ghost') }${btn('lessons','Review lessons','le-ghost')}</div>
      ${records.length ? records.filter(([id])=>!state.focusId||state.focusId===id).map(([id,r])=>planCard(id,r,state.asOf)).join('') :
        `<section class="le-look"><h3>What would you like to keep doing?</h3>
        <p>Start with a small, specific action. For example, meet a friend twice a month.</p>
        <p>Choose a target and link the memories that inspired it. Log each time you follow through.</p></section>`}
      <p class="le-mini">Only completions you log or confirm count toward your target. Weeks start on Monday. You can pause a commitment and keep its history.</p>
    </div>`
  }
  function openPlan(id,seed={}) {
    const original = id ? planRecords()[id].plan : null
    change('planEditor',id || planId('plan'))
    state.original = original
    state.values = {...(original || {title:'',purpose:'',start:today(),end:'',frequency:'Monthly',
      target:1,status:'Active',linkedIds:[],...seed})}
    state.links = new Set(state.values.linkedIds)
  }
  function planSources() {
    const query = (state.planQuery || '').trim().toLowerCase()
    const selected = stories.filter(x=>state.links.has(x.id))
    const matches = stories.filter(x=>!state.links.has(x.id) &&
      [x.title,x.date,x.topic,x.lesson,x.raw.decision,x.note,...x.people].join(' ').toLowerCase().includes(query)).slice(0,12)
    const row = x => `<label><input type="checkbox" data-source="${esc(x.id)}" ${state.links.has(x.id)?'checked':''}>
      <span>${esc(x.title)}<small>${esc(displayDate(x))}${x.lesson?' · Lesson':''}${x.raw.decision?' · Decision':''}</small></span></label>`
    return `<strong>Linked · ${selected.length}</strong>${selected.map(row).join('')}
      <strong>${query?'Search results':'Recent memories'}</strong>${matches.map(row).join('') || '<p>No other matches.</p>'}`
  }
  function planEditor() {
    const p = state.values
    const options = (list,key) => list.map(x=>`<option ${x===p[key]?'selected':''}>${x}</option>`).join('')
    const logging = state.view === 'planLog'
    cover(logging ? 'Log completion' : state.original ? 'Edit commitment' : 'New commitment','Personal Commitments')
    return `<form id="le-plan-form" class="le-length le-form le-plans" novalidate>
    ${logging ? `<h3>${esc(state.original.title)}</h3>
      <label class="le-field">Date completed<input type="date" name="date" min="${state.original.start}" max="${state.latest}" value="${esc(p.date)}"></label>
      <label class="le-field">Note (optional)<textarea name="note" rows="3">${esc(p.note)}</textarea></label>` :
      `<label class="le-field">Commitment<input name="title" placeholder="Meet a friend" value="${esc(p.title)}"></label>
      <label class="le-field">Purpose<textarea name="purpose" rows="2" placeholder="Why does this matter to you?">${esc(p.purpose)}</textarea></label>
      <div class="le-pair"><label class="le-field">Target per period<input name="target" type="number" inputmode="numeric" min="1" max="9999" value="${esc(p.target)}"></label>
      <label class="le-field">Frequency<select name="frequency">${options(Journal.frequencies,'frequency')}</select></label></div>
      <div class="le-pair"><label class="le-field">Start date<input type="date" name="start" value="${esc(p.start)}"></label>
      <label class="le-field">End date (optional)<input type="date" name="end" value="${esc(p.end)}"></label></div>
      <label class="le-field">Status<select name="status">${options(Journal.commitmentStates,'status')}</select></label>
      <details id="le-plan-links" ${state.sourcesOpen?'open':''}><summary>Supporting memories · <span id="le-linked-count">${stories.filter(x=>state.links.has(x.id)).length}</span></summary>
      <label class="le-field">Find a memory<input name="lookup" type="search" placeholder="Title, person, lesson or date" value="${esc(state.planQuery||'')}"></label>
      <div id="le-sources">${planSources()}</div></details>`}
      <p class="le-error" role="alert"></p>
      <div class="le-row">${btn('planSave',logging?'Save completion':'Save commitment','le-go') }${btn('back','Cancel','le-ghost')}</div>
    </form>`
  }
  function rememberPlanInput(el) {
    if (el.name==='status' && el.value==='Completed' && $('#pg-completion')) $('#pg-completion').open=true
    if (state.view==='goalEditor' && el.name==='horizon') {
      state.values.horizon = el.value
      const parent = el.form.elements.parentGoal
      parent.innerHTML = parentGoalOptions(state.ref,el.value,parent.value)
    } else if (el.name==='milestoneDue') {
      state.values.milestoneDates = readMilestoneDates(el.form)
    } else if (state.view==='goalEditor' && ['steps','doneStep'].includes(el.name)) {
      state.values.completedSteps = new FormData(el.form).getAll('doneStep').map(text=>({text}))
      if (el.name==='steps') {
        state.values.steps = el.value
        $('#le-milestones').innerHTML = milestoneControls(state.values)
      }
    } else if (el.dataset.source !== undefined) {
      if (el.checked) state.links.add(el.dataset.source)
      else state.links.delete(el.dataset.source)
      $('#le-linked-count').textContent = stories.filter(x=>state.links.has(x.id)).length
    } else if (el.name === 'lookup') {
      state.planQuery = el.value
      $('#le-sources').innerHTML = planSources()
    } else if (el.name) state.values[el.name] = el.value
    state.sourcesOpen = $('#le-plan-links')?.open
  }
  async function savePlanEdit(operation) {
    saving = true
    main.inert = true
    try {
      await replica.enqueue(operation)
      if (!browser) replica.sync()
      return true
    } catch {
      if (browser) browser.showFailure()
      else notify('Could not save. Please try again.')
      return false
    } finally {
      saving = false
      main.inert = false
    }
  }
  async function savePlan() {
    const fail = message => {
      const error = $('#le-plan-form .le-error')
      error.textContent = message
      error.scrollIntoView({block:'nearest'})
    }
    const values = Object.fromEntries(new FormData($('#le-plan-form')))
    const id = state.ref
    let operation
    if (state.view === 'adjustment') {
      const p = state.original
      const record = planRecords()[id]
      if (!Journal.equal(p,record.plan) || !Journal.equal(state.result,resultFor(p,progress(record,today()).logs,state.periodInfo)))
        return fail('Progress changed. Reopen the review to see the latest results.')
      const choice = values.decision
      const target = ['Increase','Reduce'].includes(choice)?Number(values.target):p.target
      if (!Number.isInteger(target) || target<1 || target>9999 || (choice==='Increase' && target<=p.target) || (choice==='Reduce' && target>=p.target))
        return fail('Choose a whole target from 1 to 9,999 in the direction selected.')
      if (choices[choice]==='Active' && p.end && p.end<today()) return fail('Extend the end date in Edit commitment before continuing.')
      const notes = [state.periodInfo.label,state.result.summary,...prompts.map((q,i)=>values['q'+i].trim()?q+'\n'+values['q'+i].trim():''),
        choice+' · '+p.frequency+' · '+p.target+' → '+target+' · '+today()].filter(Boolean).join('\n\n')
      const review = {choice,notes,title:p.title,linkedIds:[...new Set([...p.linkedIds,...state.result.entries.map(([,x])=>x.sourceId).filter(Boolean)])]}
      const next = {...p,target,status:choices[choice],reviews:{...p.reviews,[state.key]:review}}
      operation = Journal.commitment(id,p,preserveTerms(p,next))
    } else if (state.view === 'planLog') {
      const p = planRecords()[id].plan
      if (!Journal.equal(p,state.original)) return fail('This commitment changed. Reopen it before logging.')
      if (!Journal.validDate(values.date) || values.date < p.start || values.date > today() ||
          (p.end && values.date > p.end)) return fail('Choose a date within the commitment, no later than today.')
      operation = Journal.commitment(id,null,{date:values.date,note:values.note.trim()},state.logId)
    } else {
      const {title,purpose,start,end,frequency,status} = values
      const target = Number(values.target)
      if (!title.trim()) return fail('Name the action you want to take.')
      if (!Number.isInteger(target) || target < 1 || target > 9999) return fail('Use a whole target from 1 to 9,999.')
      if (!Journal.validDate(start) || (end && (!Journal.validDate(end) || end < start)))
        return fail('Choose a start date and an optional end date on or after it.')
      if (state.fromGoal && !goals()[state.fromGoal])
        return fail('This goal was deleted. Start a new commitment from Personal Commitments.')
      const plan = {...state.original,...(state.fromGoal?{area:goals()[state.fromGoal].area,alignment:[{date:today(),ids:[state.fromGoal]}]}:{}),title:title.trim(),purpose:purpose.trim(),target,frequency,start,end,status,
        linkedIds:[...state.links]}
      if (!Journal.equal(state.original,plan)) operation = Journal.commitment(id,state.original,preserveTerms(state.original,plan))
    }
    if (operation && !await savePlanEdit(operation)) return
    undo()
    if (!['commitments','dashSection'].includes(state.view)) change('commitments')
    render()
  }

  // Resolve links against one projection per revision or local edit, even in long reviews.
  let goalCache, goalRecords
  function goals() {
    if (goalCache !== replica.cache) {
      goalRecords = replica.view.data.goals ?? {}
      goalCache = replica.cache
    }
    return goalRecords
  }
  const horizons = [...Journal.goalHorizons,'Custom']
  const goalIds = () => Object.keys(goals()).filter(id=>id.startsWith('goal-'))
  const plans = () => Object.entries(planRecords()).filter(([,r])=>Journal.validPlan(r?.plan))
  const aligned = p => availableAlignment(p.alignment?.at(-1))
  const supports = (p,id) => aligned(p).ids.includes(id)
  const livePlan = (p,d) => p.status==='Active' && p.start<=d && (!p.end || p.end>=d)
  function consistency(record,id,now,logs=progress(record,now,false).logs) {
    const p = record.plan
    const since = id ? [...p.alignment].reverse().find((a,i,list)=>a.ids.includes(id) && !list[i+1]?.ids.includes(id)).date :
      [p.start,...(p.history||[]).map(v=>v.start)].sort()[0]
    const versions = [...(p.history||[]),p]
    const results = []
    let day = adjacentReview({start:now},-1)
    while(day && day>=since && results.length<4) {
      const index = versions.findIndex(v=>!v.until || day<v.until)
      const v = versions[index]
      const span = v.frequency==='Daily'?{start:day,end:day}:reviewPeriod(v.frequency,day)
      if (v.status==='Active' && span.end<=day && span.start>=since && span.start>=v.start &&
          (!v.end || span.end<=v.end) && (!index || span.start>=versions[index-1].until) &&
          (!id || [goals()[id],...goals()[id].history].filter((g,i,all)=>g.changed<=span.end &&
            (!i || all[i-1].changed>span.start)).every(g=>g.status==='Active'))) {
        const count = logs.filter(([,x])=>x.date>=span.start && x.date<=span.end).length
        results.push({...span,count,target:v.target})
      }
      // If the cadence changed inside the period, resume at the previous
      // version boundary so older, shorter periods remain eligible.
      const start = index && versions[index-1].until>span.start?versions[index-1].until:span.start
      day = adjacentReview({start},-1)
    }
    return results
  }
  function supportInfo(id,rowsFor,records=plans()) {
    const now = today()
    const rows = records.filter(([,r])=>supports(r.plan,id)).map(([key,r])=>{
      const p = r.plan
      const span = p.frequency==='Daily'?{start:now,end:now,label:now}:reviewPeriod(p.frequency,now)
      const active = livePlan(p,now)
      if (rowsFor) return {active,past:active?consistency(r,id,now,rowsFor(r)):[]}
      const count = progress(r,now).logs.filter(([,x])=>x.date>=span.start && x.date<=now && x.date>=p.start && (!p.end || x.date<=p.end)).length
      const past = consistency(r,id,now)
      return {active,past,html:'<article>'+btn('seePlan',esc(p.title),'le-ghost',key)+
        '<p>'+esc(p.area||'')+' · '+(active?'Active':p.status==='Active'?(now<p.start?'Upcoming':'Ended'):p.status)+' · '+p.frequency+' · '+span.label+' · '+count+' / '+p.target+'</p>'+
        past.map(x=>'<p class="le-mini">'+x.start+' – '+x.end+' · '+x.count+' / '+x.target+(x.count>=x.target?' · Met':' · Below target')+'</p>').join('')+
        btn('detach','Unlink','le-ghost',key+':'+id)+'</article>'}
    })
    const periods = rows.filter(r=>r.active).flatMap(r=>r.past)
    const met = periods.filter(x=>x.count>=x.target).length
    const rate = met/periods.length
    const status = goals()[id].status
    const health = status!=='Active'?status:!rows.length?'No supporting commitments':
      !rows.some(r=>r.active)?'Needs attention':periods.length<2?'Building history':
      rate>=.8?'On track':rate>=.5?'Needs attention':'At risk'
    return {health,rows,met,total:periods.length}
  }
  function alignmentHistory(p,id) {
    return (p.alignment||[]).map((a,i,list)=>{
      const prior = list[i-1]?.ids||[]
      const changes = [...new Set([...prior,...a.ids])].filter(k=>(!id||id===k)&&prior.includes(k)!==a.ids.includes(k))
        .map(k=>(a.ids.includes(k)?'Linked · ':'Unlinked · ')+esc(id?p.title:goals()[k]?.title||'Deleted goal'))
      if (!id && !!a.independent!==!!list[i-1]?.independent) changes.push(a.independent?'Independent':'Independent designation removed')
      return changes.length?'<p class="le-mini">'+a.date+' · '+changes.join(' · ')+'</p>':''
    }).join('')
  }
  function supportingGoals(key,p) {
    const a = aligned(p)
    return '<h4>Supporting Goals</h4>'+esc(p.area||'')+
      a.ids.map(id=>btn('seeGoal',esc(goals()[id]?.title||id),'le-ghost',id)+btn('detach','Unlink','le-ghost',key+':'+id)).join('')+
      (!a.ids.length?btn('independent',a.independent?'Independent · undo':'Mark independent','le-ghost',key):'')+
      '<details><summary>Link a goal</summary>'+(goalIds().filter(id=>!supports(p,id)).map(id=>btn('attach',esc(goals()[id].title),'le-ghost',key+':'+id)).join('')||'No other goals')+'</details>'+
      btn('vision','Life Vision &amp; Goals','le-ghost')+'<details><summary>Alignment history</summary>'+alignmentHistory(p)+'</details>'
  }
  function supportingPlans(id,info) {
    return '<h4>Goal Health · '+info.health+'</h4><h4>Supporting Commitments</h4>'+info.rows.map(r=>r.html).join('')+
      btn('fromGoal','New commitment','le-ghost',id)+'<details><summary>Link existing commitment</summary>'+
      (plans().filter(([,r])=>!supports(r.plan,id)).map(([k,r])=>btn('attach',esc(r.plan.title)+(aligned(r.plan).independent?' · replaces independent status':''),'le-ghost',k+':'+id)).join('')||'No other commitments')+
      '</details><details><summary>Alignment history</summary>'+plans().map(([,r])=>alignmentHistory(r.plan,id)).join('')+'</details>'
  }
  function goalSummary(p) {
    return `<p class="le-mini">${esc([p.area,p.horizon,p.deadline,p.status].filter(Boolean).join(' · '))}</p>
      <h3 style="white-space:pre-wrap">${esc(p.title)}</h3>
      ${p.why ? '<p><strong>Why it matters</strong><br>'+esc(p.why)+'</p>' : ''}
      ${p.steps ? '<ol>'+p.steps.split('\n').filter(Boolean).map(s=>'<li>'+(p.completedSteps?.some(x=>x.text===s.trim())?'✓ ':'')+esc(s)+
        (p.milestoneDates?.find(x=>x.text===s.trim())?' · '+esc(p.milestoneDates.find(x=>x.text===s.trim()).date):'')+'</li>').join('')+'</ol>' : ''}
      <div class="le-row">${p.linkedIds.map(get).filter(Boolean).map(x=>btn('read',esc(x.title),'le-ghost',x.id)).join('')}</div>`
  }
  const goalLabels = {
    'Five years':'5-year goals', 'Three years':'3-year goals', Annual:'Annual goals',
    Quarterly:'Quarterly goals', Monthly:'Monthly milestones', Weekly:'Weekly priorities',
    Daily:'Daily actions', Custom:'Custom goals'
  }
  const goalHorizon = id => goals()[id]?.horizon || 'Annual'
  function parentGoalOptions(id, horizon, parent) {
    const db = goals()
    const names = [...(db.vision?['vision']:[]), ...goalIds()]
      .filter(key=>Journal.canParentGoal(db,id,horizon,key))
    const option = key => {
      const label = key==='vision'?'My life vision':goalHorizon(key)+' · '+db[key].title
      return '<option value="'+esc(key)+'"'+(key===parent?' selected':'')+'>'+esc(label)+'</option>'
    }
    const invalid = parent && !names.includes(parent)
    return '<option value="">Standalone goal</option>'+
      (invalid?'<option selected value="'+esc(parent)+'">Choose a different parent</option>':'')+
      names.map(option).join('')
  }
  // Read progress from the records that own it. Moving an intention or changing
  // a goal's parent must never increment a second counter or finish a parent.
  function goalProgress(data) {
    const db = data.goals || {}
    const paths = new Map(Object.keys(db).map(id=>[id,Journal.goalPath(db,id)]))
    const children = new Map(), activity = new Map()
    const priorities = CompassFlow.priorityIndex(data)
    const active = CompassFlow.active(data)
    const add = (group,id,row) => {
      if (!group.has(id)) group.set(id,[])
      group.get(id).push(row)
    }
    for (const [id,path] of paths) if (path.length>1) add(children,path[1],id)
    for (const [slot,record] of Object.entries(data.focus||{})) {
      const [period,date] = slot.split(':')
      if (!['day','week'].includes(period)) continue
      for (const item of record.items) {
        if (item.to || item.status==='Rescheduled') continue
        const targets = CompassFlow.goalIdsForItem(data,item,priorities)
        const ancestors = new Set(targets.flatMap(id=>paths.get(id)||[]))
        for (const id of ancestors) add(activity,id,{item,date,period})
      }
    }
    const tally = rows => rows.filter(x=>x.status==='Completed').length+' / '+rows.length
    const goalLink = id => link('seeGoal',id==='vision'?'My life vision':
      goalHorizon(id)+' · '+db[id].title+' · '+(db[id].status==='Abandoned'?'Retired':db[id].status||'Active'),id)
    function detail(id) {
      const ancestors = (paths.get(id)||[]).slice(1).reverse()
      const childIds = children.get(id)||[]
      const rows = (activity.get(id)||[]).sort((a,b)=>b.date.localeCompare(a.date))
      const plans = active.filter(p=>p.goal===id)
      const show = (period,title) => {
        const list = rows.filter(row=>row.period===period)
        return !list.length?'':'<details><summary>'+title+' · '+tally(list.map(x=>x.item))+' completed</summary>'+
          list.map(({item,date})=>link('fwOpen',date+' · '+item.title+' · '+item.status,
            (period==='day'?'fwTrack:':'fwWeek:')+date)).join('')+'</details>'
      }
      const next = id==='vision'?0:Journal.goalHorizons.indexOf(goalHorizon(id))+1
      const canAdd = id==='vision'||db[id].status==='Active'
      return '<div class="lc-goal-links">'+
        (ancestors.length?'<h4>Supports</h4>'+ancestors.map(goalLink).join(''):'')+
        (childIds.length?'<h4>Supporting goals · '+tally(childIds.map(k=>db[k]))+' completed</h4>'+
          childIds.map(goalLink).join(''):'')+
        plans.map(p=>link('lifePlan','My priorities · '+p.quarter+' · '+p.month,p.id)).join('')+
        show('week','Weekly priorities')+show('day','Daily actions')+
        (canAdd?'<div class="le-row">'+(next<Journal.goalHorizons.length?
          btn('goalChild','Add supporting goal','le-ghost',id):'')+
          (id==='vision'?'':(goalHorizon(id)==='Daily'?'':btn('goalWeek','Plan this week','le-link',id))+
            btn('goalDay','Plan today','le-link',id))+'</div>':'')+'</div>'
    }
    return {detail,tally,priorities,active}
  }
  function vision() {
    const data = replica.view.data
    const period = Object.hasOwn(goalLabels,state.ref)?state.ref:''
    const progress = goalProgress(data)
    const ids = goalIds()
    const group = h => ids.filter(id=>goalHorizon(id)===h)
    const parts = {Annual:'annual',Quarterly:'quarter',Monthly:'month',Weekly:'week',Daily:'task'}
    const scheduled = h => progress.active.filter(p=>p[parts[h]])
    function currentItems(h) {
      const slot = h==='Weekly'?'week:'+reviewPeriod('Weekly',today()).start:h==='Daily'?'day:'+today():''
      return (data.focus?.[slot]?.items||[]).filter(x=>!x.to)
    }
    cover(period?goalLabels[period]:'Life Vision & Goals','Direction & Goals')
    const records = plans()
    const info = Object.fromEntries(ids.map(id=>[id,supportInfo(id,null,records)]))
    const card = id => {
      const p = goals()[id]
      return `<section class="le-look" style="overflow-wrap:anywhere">
        ${p ? goalSummary(p) : '<p>What do you want your life to look like?</p>'}
        ${p?valueLinks('goal:'+id)+progress.detail(id):''}
        ${id==='vision' ? btn('goalEdit',p?'Edit vision':'Write my vision','le-ghost',id) :
          '<div class="le-row">'+btn('goalEdit','Edit goal','le-ghost',id)+
          btn('askDeleteGoal','Delete goal','le-ghost le-delete',id,'aria-haspopup="dialog"')+'</div>'}
        ${id==='vision'?'':supportingPlans(id,info[id])}
        ${p?.history.length ? '<details><summary>History · '+p.history.length+'</summary>'+p.history.map(old=>'<article><small>'+esc(old.changed)+'</small>'+goalSummary(old)+'</article>').join('')+'</details>' : ''}
      </section>`
    }
    const page = content => '<div class="le-length le-plans">'+content+'</div>'
    if(state.focusId && goals()[state.focusId]) return page(card(state.focusId)+link('vision','All planning periods'))
    if (period) {
      const selected = group(period)
      const quick = {
        Weekly:link('fwOpen','Open Weekly Focus','fwWeek:'+today()),
        Daily:link('fwOpen','Plan my day','fwDay:'+today()),
        Annual:link('lifePlan','My priorities'),
        Quarterly:link('lifePlan','My priorities'),
        Monthly:link('lifePlan','My priorities')
      }
      const part = parts[period]
      const planned = scheduled(period)
      const week = period==='Weekly'
      const current = currentItems(period)
      return page('<div class="le-row">'+
        btn('goalEdit','New goal','le-go')+(quick[period]||'')+'</div>'+
        (current.length?'<section class="le-look"><h3>'+(week?'This week':'Today')+'</h3>'+
          current.map(x=>link('fwOpen',x.title+' · '+x.status,(week?'fwWeek:':'fwTrack:')+today())+
            CompassFlow.trace(data,x,esc,link,progress.priorities)).join('')+'</section>':'')+
        (planned.length?'<section class="le-look"><h3>My priorities</h3>'+
          planned.map(p=>link('lifePlan',p[part]+(part==='month'?' · '+p.due:''),p.id)).join('')+'</section>':'')+
        (selected.length?selected.map(card).join(''):'<p class="le-mini">No goals for this period yet. Add one here or skip this period.</p>')+
        link('vision','All planning periods'))
    }
    const periods = Journal.goalHorizons.concat(group('Custom').length?['Custom']:[])
    const overview = periods.map(h=>{
      const list = group(h).map(k=>goals()[k])
      const current = currentItems(h)
      const count = scheduled(h).length
      const detail = list.length?progress.tally(list)+' completed':
        current.length?progress.tally(current)+(h==='Weekly'?' this week':' today'):
        count?count+(count===1?' plan':' plans'):''
      return btn('vision','<span>'+goalLabels[h]+'</span><small>'+detail+'</small>'+I('right',16),'lc-horizon',h)
    }).join('')
    return page('<div class="le-row">'+link('values','Personal Values & Life Principles')+'</div>'+
      '<h2>My life vision</h2>'+card('vision')+
      '<div class="le-row"><h2>Planning periods</h2>'+btn('goalEdit','New goal','le-go')+'</div>'+
      '<p class="le-mini">Choose any period. Link a goal to a longer-term goal or directly to your vision.</p>'+
      '<div class="lc-horizons">'+overview+'</div>'+
      (ids.length?'<h2>All goals</h2>'+[...ids].sort((a,b)=>horizons.indexOf(goalHorizon(a))-horizons.indexOf(goalHorizon(b))).map(card).join(''):''))
  }
  function readMilestoneDates(form) {
    return [...form.querySelectorAll('[name="milestoneDue"]')].filter(el=>Journal.validDate(el.value))
      .map(el=>({text:el.dataset.step,date:el.value}))
  }
  function milestoneControls(p) {
    const lines = uniq(milestoneLines(p))
    return lines.length?`<fieldset class="le-milestones"><legend>Milestones · check when complete</legend>
      ${lines.map(text=>`<label><input type="checkbox" name="doneStep" value="${esc(text)}"
        ${p.completedSteps?.some(x=>x.text===text)?'checked':''}><span>${esc(text)}</span></label>
        <label class="lc-due">Due date (optional)<input type="date" name="milestoneDue" data-step="${esc(text)}"
          value="${esc(p.milestoneDates?.find(x=>x.text===text)?.date||'')}"></label>`).join('')}</fieldset>`:''
  }
  function goalEditor() {
    const personal = state.ref==='vision'
    const p = state.values
    cover(personal?'My life vision':state.original?'Edit goal':'New goal','Life Vision & Goals')
    const field = (label,key) => `<label class="le-field">${label}<textarea rows="3" name="${key}">${esc(p[key]||'')}</textarea></label>`
    const select = (label,key,list) => `<label class="le-field">${label}<select name="${key}">${list.map(v=>'<option value="'+esc(v)+'" '+(v===p[key]?'selected':'')+'>'+esc(v==='Abandoned'?'Retired':v)+'</option>').join('')}</select></label>`
    return `<form id="le-plan-form" class="le-length le-form le-plans">
      ${field(personal?'The life I want to build':'Goal','title')}
      ${personal?'':select('Life area','area',orderAreas(areas))+select('Horizon','horizon',horizons)+
        '<label class="le-field">Parent goal (optional)<select name="parentGoal">'+
          parentGoalOptions(state.ref,p.horizon||'Annual',p.parentGoal)+'</select></label>'+
        '<label class="le-field">Target date (required for Custom)<input type="date" name="deadline" value="'+esc(p.deadline||'')+'"></label>'+select('Status','status',Journal.commitmentStates)}
      ${field('Why it matters','why')}${personal?'':field('Milestones · one per line','steps')+'<div id="le-milestones">'+milestoneControls(p)+'</div>'}
      ${personal?'':`<details id="pg-completion" ${p.status==='Completed'?'open':''}><summary>Goal completion reflection · optional</summary>${PersonalGrowth.completion.map(([key,label])=>field(label,key)).join('')}</details>`}
      <details id="le-plan-links" ${state.sourcesOpen?'open':''}><summary>Memories, lessons &amp; decisions · <span id="le-linked-count">${stories.filter(x=>state.links.has(x.id)).length}</span></summary>
      <label class="le-field">Search<input type="search" name="lookup" value="${esc(state.planQuery||'')}"></label>
      <div id="le-sources">${planSources()}</div></details>
      <p class="le-error" role="alert"></p><div class="le-row">${btn('goalSave',personal?'Save vision':'Save goal','le-go')}${btn('back','Cancel','le-ghost')}</div></form>`
  }
  async function saveGoal() {
    const id = state.ref
    const before = state.original
    const form = new FormData($('#le-plan-form'))
    const fields = Object.fromEntries(form)
    for(const [key] of PersonalGrowth.completion) if(!fields[key] && !before?.[key]) delete fields[key]
    delete fields.doneStep
    delete fields.milestoneDue
    if (id!=='vision') fields.milestoneDates = readMilestoneDates($('#le-plan-form')).filter(x=>milestoneLines(fields).includes(x.text))
    if (id!=='vision') fields.completedSteps = uniq(form.getAll('doneStep')).filter(text=>milestoneLines(fields).includes(text))
      .map(text=>before?.completedSteps?.find(x=>x.text===text)||{text,date:today()})
    delete fields.lookup
    fields.title = fields.title.trim()
    const fail = message => $('#le-plan-form .le-error').textContent = message
    if (before && !goals()[id]) return fail('This goal was deleted on another device. Copy any edits you want to keep before leaving.')
    if (!fields.title) return fail('Describe what you want to achieve.')
    if (fields.horizon==='Custom' && !fields.deadline) return fail('Choose a custom target date.')
    if (id!=='vision' && !Journal.canSetGoalHierarchy(goals(),id,fields.horizon,fields.parentGoal))
      return fail('Choose a longer-term parent or a standalone goal. Supporting goals need a shorter time frame.')
    const {history=[],changed,...old} = before || {}
    const next = {...old,...fields,linkedIds:[...state.links]}
    if (!fields.parentGoal) delete next.parentGoal
    if (!Journal.equal(old,next)) {
      const value = {...next,changed:today(),history:before?[{...old,changed},...history]:[]}
      if (!await savePlanEdit({type:'goal',id,before,value})) return
    }
    undo()
    if (state.view==='vision' && state.ref && fields.horizon) {
      state.ref=fields.horizon
      state.offset=0
    }
    render()
  }
  const centers = {lsLearning:'My Learning Journey',lsJoy:'Joy & Happiness',lsFuture:'My Future Life',...(!window.LifeJournalWeb?{haHome:'Health, Longevity & Healthy Aging',fiHome:'Financial Freedom & Life Planning'}:{}),xpHome:'My Life Experiments',drHome:'My Lifetime Bucket List',drAges:'Experiences Before Certain Ages',drTimeline:'My Dream Timeline',rhIdeal:'My Ideal Week',rhReview:'Life Alignment Review',rhWeek:'My Life This Week',bookshelf:'My Bookshelf',legacy:'My Life Story & Legacy',relationships:'Relationships & Connections',values:'Personal Values & Life Principles',growth:'Personal Growth', vision:'Life Vision & Goals', commitments:'Personal Commitments', patterns:'Patterns', balance:"Life Balance",...(!window.LifeJournalWeb?{ttHome:'Where My Time Goes'}:{}), wbEnergy:'My Energy & Well-being',wbMeaning:'Meaningful Time', insights:"Insights", lessons:'Lessons Library', decisions:'Decision Journal', follow:'Follow-up Center'}
  const statuses = ['Open','Deferred','Completed','Abandoned']
  function decisionInfo(x) {
    const r=x.raw
    if (!r.decision) return ''
    return `<section class="le-reflect"><h3>Decision · ${esc(r.reviewStatus || 'Open')}</h3>
      ${[['Reason',r.reason],['Expected',r.expected],['Review date',r.reviewDate],['Actual',r.actual],['Met expectations',r.outcomeMatch],['Would I do it again?',r.again]].filter(([,v])=>v).map(([k,v])=>`<p><strong>${k}</strong> · ${esc(v)}</p>`).join('')}
      ${link('edit','Review decision',x.id)}${link('pvEdit','Values & trade-offs','entry:'+x.id)}</section>`
  }
  // Each original owns its state. Group tasks by source, never by a fuzzy title
  // match. Changing one journal status cannot affect the other status or a plan.
  function followUps() {
    const now=state.asOf=today(), data=replica.view.data
    const choices=['Journal','Relationships','Goals','Commitments','Dreams']
    const matches=status=>!state.statusFilter||state.statusFilter===status
    const include=source=>!state.sourceFilter||source===state.sourceFilter
    const cards=[]
    const add=(source,title,body,when='')=>{
      if(!body)return
      cards.push({when:when||'9999-12-31',html:`<article class="le-block lc-follow">
        <p class="le-mini">${source}</p><h3>${title}</h3>${body}</article>`})
    }
    const select=(label,values,current,attrs)=>`<select class="le-select" aria-label="${esc(label)}" ${attrs}>${values.map(v=>
      `<option value="${esc(v)}" ${v===current?'selected':''}>${esc(v||label)}</option>`).join('')}</select>`
    const filters=select('All sources',['',...choices],state.sourceFilter,'data-filter="sourceFilter"')+
      select('All statuses',['',...statuses],state.statusFilter,'data-filter="statusFilter"')
    const line=(body,control)=>'<div class="lc-follow-line"><span>'+body+'</span>'+control+'</div>'
    const labelDate=(date,kind='Due')=>date?'<small>'+kind+' · '+esc(date)+'</small>':''
    if(include('Journal'))for(const x of stories){
      const r=x.raw
      const field=(key,title)=>select(title+' · '+x.title,statuses,r[key]||'Open',
        `data-status="${key}" data-id="${esc(x.id)}"`)
      const review=r.decision&&matches(r.reviewStatus||'Open')
      const step=x.next.trim()&&matches(r.actionStatus||'Open')
      if(!review&&!step)continue
      const due=review&&r.reviewDate
      const late=due&&due<now&&(r.reviewStatus||'Open')==='Open'
      const body=(review?line(link('edit','Review decision',x.id)+labelDate(due,late?'Overdue':'Review date'),
        field('reviewStatus','Decision review')):'')+
        (step?line(esc(x.next),field('actionStatus','Next step')):'')
      add('Journal · '+esc(displayDate(x)),link('read',x.title,x.id),body,due)
    }
    if(include('Relationships'))for(const r of Object.values(data.relationships||{})){
      if(r.kind!=='stay'||!(r.promise?.trim()||r.reconnect||r.reminder)||!matches(r.done?'Completed':'Open'))continue
      const name=PeopleMerge.normalize(data,r.person)||'Relationship'
      add('Relationships',link('rcNotice',name,r.id),line(esc(r.promise?.trim()||'Reconnect')+
        labelDate(r.reminder,'Reminder'),link('rcEdit',r.done?'Completed · Edit':'Update promise',r.id)),r.reminder)
    }
    if(include('Goals'))for(const id of goalIds()){
      const g=goals()[id]
      if(!['Active','Completed'].includes(g.status))continue
      const steps=uniq(milestoneLines(g)).map(text=>({text,
        date:g.milestoneDates?.find(m=>m.text===text)?.date,
        done:g.completedSteps?.find(m=>m.text===text)?.date}))
        .filter(t=>(t.done||g.status==='Active')&&matches(t.done?'Completed':'Open'))
      if(!steps.length&&(!g.deadline||!matches(g.status==='Active'?'Open':'Completed')))continue
      const body=steps.map(t=>line(esc(t.text),labelDate(t.done||t.date,t.done?'Completed':'Due'))).join('')+
        line(labelDate(g.deadline,'Goal date'),link('goalEdit','Update milestones',id))
      add('Goals',link('seeGoal',g.title,id),body,[...steps.map(t=>t.date),g.deadline].filter(Boolean).sort()[0])
    }
    if(include('Commitments'))for(const [id,r] of plans()){
      const p=r.plan
      if(!livePlan(p,now))continue
      const period=p.frequency==='Daily'?{start:now,end:now}:reviewPeriod(p.frequency,now)
      const count=progress(r,now,false).logs.filter(([,v])=>v.date>=period.start&&v.date>=p.start&&v.date<=now).length
      const met=count>=p.target
      if(!matches(met?'Completed':'Open'))continue
      const end=p.end&&p.end<period.end?p.end:period.end
      add('Commitments',link('seePlan',p.title,id),line(esc(p.frequency)+' · '+count+' / '+p.target+
        labelDate(end,'Through'),met?'Target met':link('planLog','Log completion',id)),end)
    }
    if(include('Dreams'))for(const d of Object.values(data.dreams||{})){
      if(['No longer interested','Experienced','Reflected upon'].includes(d.stage))continue
      const steps=(d.checklist||[]).filter(t=>t.text&&matches(t.done?'Completed':'Open'))
      if(steps.length)add('Dreams',link('drPrepare',d.title,d.id),
        steps.map(t=>line(esc(t.text),t.done?'Done':'')).join('')+
        line(labelDate(d.scheduled,'Planned'),link('drPlan','Update checklist',d.id)),d.scheduled)
    }
    cards.sort((a,b)=>a.when.localeCompare(b.when))
    cover(centers.follow,num(cards.length,'record'))
    return `<div class="le-length le-form le-center"><div class="le-pair">${filters}</div>
      <p class="le-mini">Updates stay with the original record. Commitments show progress for the current period.</p>
      <div id="le-center-results">${cards.map(c=>c.html).join('')||'<p>No matching follow-ups.</p>'}</div></div>`
  }
  function center(){
    const lessons=state.view==='lessons'
    cover(centers[state.view], 'Across all years')
    const rows=[]
    const counts=new Map()
    for(const x of stories){
      const key=x.lesson.trim().toLowerCase().replace(/\s+/g,' ').replace(/[.!。]+$/,'')
      if(lessons){
        if(x.lesson.trim()){
          counts.set(key,(counts.get(key)||0)+1)
          rows.push({x,key,text:x.lesson})
        }
      }else{
        if(x.raw.decision) rows.push({x,text:'Review decision',field:'reviewStatus'})
      }
    }
    const options=(items,current)=>items.map(v=>`<option ${v===current?'selected':''} value="${esc(v)}">${esc(v)}</option>`).join('')
    const pickFilter=(key,title,values)=>`<select class="le-select" aria-label="${title}" data-filter="${key}"><option value="">${title}</option>${options(uniq(values),state[key])}</select>`
    if (!lessons) rows.sort((a,b)=> {
      const date = row => row.field==='reviewStatus' ? row.x.raw.reviewDate || '9999' : '9999'
      return date(a).localeCompare(date(b))
    })
    const items=rows.map(r=>r.x)
    const controls=lessons?`<label class="le-field">Search lessons<input type="search" id="le-lesson-query" value="${esc(state.query||'')}"></label>
      <div class="le-pair">${pickFilter('areaFilter','All life areas',orderAreas(uniq(items.flatMap(x=>x.tags.map(i=>areas[i])))))}
      ${pickFilter('personFilter','All people',items.flatMap(x=>x.people).sort())}</div>
      <div class="le-pair">${pickFilter('yearFilter','All years',items.map(x=>x.period.slice(0,4)))}
      ${pickFilter('kindFilter','All lessons',['Bookmarked','Recurring'])}</div>`:
      `${btn('decide','New decision','le-go')}${pickFilter('statusFilter','All statuses',statuses)}`
    const cards=rows.filter(({x,key,field})=> lessons?
      (!state.areaFilter||x.tags.some(i=>areas[i]===state.areaFilter)) &&
      (!state.personFilter||x.people.includes(state.personFilter)) &&
      (!state.yearFilter||x.period.startsWith(state.yearFilter)) &&
      (!state.kindFilter||(state.kindFilter==='Recurring'?counts.get(key)>1:x.fav)) &&
      [x.lesson,x.title].join(' ').toLowerCase().includes((state.query||'').trim().toLowerCase()):
      !state.statusFilter || (x.raw[field]||'Open')===state.statusFilter
    ).map(({x,key,text,field})=>{
      return `<article class="le-block">${tags(x)}<p class="le-mini">${esc(displayDate(x))} · ${link('read',x.title,x.id)}</p>
      ${lessons?`<h3>${esc(text)}</h3>`:decisionInfo(x)}
      ${lessons?`<div class="le-row">${btn('bookmark',x.fav?'Bookmarked':'Bookmark','le-ghost',x.id)}
      ${btn('pvLesson','Create principle','le-ghost',x.id)}
      ${valueLinks('entry:'+x.id)}
      ${btn('lessonPlan',plans().some(([,r])=>r.plan.linkedIds.includes(x.id))?'Add another commitment':'Make commitment','le-ghost',x.id)}
      ${btn('growthLesson','Application · '+esc(x.raw.lessonApplication?.status||'Recognized'),'le-ghost',x.id)}
      ${counts.get(key)>1?esc(counts.get(key))+' occurrences':''}</div>`:
      `<div class="le-row"><label>Status <select class="le-select" data-status="${field}" data-id="${esc(x.id)}">${options(statuses,x.raw[field]||'Open')}</select></label></div>`}
      </article>`
    })
    return `<div class="le-length le-form le-center">${controls}<div id="le-center-results">${cards.join('')||'<p>No matching entries.</p>'}</div></div>`
  }
  // The directory and area shortcuts open the original tools. They do not load
  // any private modules or copy personal records into the navigation.
  const toolGroups = [
    ['Direction & Goals','visionTarget','Values, planning and follow-up',
      ['values','vision',...Journal.goalHorizons,'rhReview','commitments','fwWeek','fwHome','rhIdeal','rhWeek','follow']],
    ['People & Relationships','people','People, connections and shared memories',['people','relationships']],
    ['Dreams & Experiences','sun','Future plans, bucket list and adventures',['lsFuture','drHome','drAges','drTimeline']],
    ['Health & Well-being','heart','Health, energy, happiness and time',['haHome','wbEnergy','lsJoy','wbMeaning','ttHome','balance']],
    ['Learning & Growth','leaf','Lessons, experiments, decisions and patterns',
      ['lsLearning','lessons','decisions','xpHome','growth','patterns','fwPatterns','insights']],
    ['Financial Freedom','money','Finances, scenarios and business planning',['fiHome']],
    ['My Life Story','book','Chapters, bookmarked days and books',['legacy','fwOrdinary','bookshelf']],
  ]
  const areaLinks = {
    Health:['haHome','wbEnergy'],Character:['values','growth'],Intellectual:['lsLearning','lessons'],
    Career:['vision','fiHome'],Financial:['fiHome'],Love:['relationships'],Parent:['relationships'],
    Social:['people','relationships'],Emotional:['lsJoy','wbEnergy'],Spiritual:['values','wbMeaning'],
    'Quality of Life':['drHome','lsJoy'],'Life Vision':['vision','lsFuture','commitments']
  }
  const dayTools = {fwHome:'My Daily Life Compass',fwWeek:'Weekly Focus',fwPatterns:'Daily Patterns & Discoveries',
    fwOrdinary:'Ordinary Days Worth Remembering'}
  const toolsLink = () => link('allTools','All Tools')
  function toolLink(key) {
    if (Journal.goalHorizons.includes(key)) return link('vision',goalLabels[key],key)
    if(Object.hasOwn(dayTools,key))return link('fwOpen',dayTools[key],key+':'+today())
    return link(key,centers[key]||navs[key])
  }
  function areaTools(area) {
    const keys=Object.hasOwn(areaLinks,area)?areaLinks[area]:[]
    return '<div class="le-row lc-area-links">'+keys.map(toolLink).join('')+toolsLink()+'</div>'
  }
  function todayView() {
    state.asOf=today()
    cover('Today',longdate(state.asOf))
    const shortcuts='<div class="lc-today-tools" role="group" aria-label="Today shortcuts">'+
      btn('follow','Follow-ups','le-link')+btn('allTools','All Tools','le-link')+
      btn('dashboard','Full Dashboard','le-link')+'</div>'
    return '<div class="le-length lc-page pg fw-page">'+shortcuts+lifeFocus().today()+'</div>'
  }
  function compassLinks() {
    const data=replica.view.data
    const overdue=CompassFlow.active(data).some(p=>CompassFlow.status(data,p,today())==='Needs review')
    return '<div class="le-row lc-tools-row lc-plan-links">'+
      link('lifeAssessment',drafts.lifeAssessment?'Continue assessment':'Life Assessment',drafts.lifeAssessment?'draft':'')+
      link('lifePlan',drafts.lifePlan?'Continue plan':overdue?'Review priorities':'My priorities')+'</div>'
  }
  function compassPage() {
    cover(state.view==='lifePlan'?'My priorities':'Life Assessment','Direction & Goals')
    return '<div id="lc-compass" class="le-length"></div>'
  }
  function mountCompass() {
    const page=state
    CompassFlow.mount($('#lc-compass'),{view:page.view,ref:page.ref,assessment:page.assessment,
      replica,now:today(),ctxToday:today,stories,planId,reviewPeriod,drafts,persistDrafts,
      draftsReadable,savePlanEdit,notify,
      open(view,ref,assessment){
        if (assessment) page.ref=assessment
        change(view,ref)
        state.assessment=assessment
        render()
      },
      close(){undo();render(state.offset)},
      reload(){if (state===page) {state.ref='';render()}}
    })
  }
  // Remember open groups only in the current navigation stack, including on Back.
  function toolGroup(key,title,icon,hint,body) {
    return `<details class="lc-directory-group" data-group="${key}" ${state.groups?.[key]?'open':''}>
      <summary><span class="lc-token">${I(icon,20)}</span>
        <span class="lc-copy"><strong>${esc(title)}</strong><small>${esc(hint)}</small></span>${I('down',16)}</summary>
      <div class="lc-directory-items">${body}</div></details>`
  }
  function allTools() {
    state.asOf=today()
    cover('All Tools','Life Compass')
    return '<div class="le-length lc-directory">'+toolGroups.map(([title,icon,hint,keys],i)=>
      toolGroup(i,title,icon,hint,keys.map(toolLink).join(''))).join('')+
      compassLinks()+'<div class="le-row lc-tools-row">'+link('dashboard','Full Dashboard')+link('year','Review')+'</div></div>'
  }
  // Use the same commitment history as Goal Health. A shared commitment
  // needs one log lookup even when it supports several goals.
  function alignmentReview(now) {
    const records = plans(), logs = new Map(), items = []
    const rowsFor = record => {
      if (!logs.has(record)) logs.set(record,progress(record,now,false).logs)
      return logs.get(record)
    }
    const item = (action,id,title,reason) => btn(action,
      '<span class="lc-copy"><span>'+esc(title)+'</span><small>'+esc(reason)+'</small></span>'+I('arrow',15),
      'le-link',id)
    for (const id of goalIds()) {
      const goal = goals()[id]
      if (goal.status!=='Active') continue
      const {health,met,total} = supportInfo(id,rowsFor,records)
      if (!['No supporting commitments','Needs attention','At risk'].includes(health)) continue
      const reason = health==='No supporting commitments'?'No supporting commitments':
        !total?'No active commitments':'Met '+met+' of '+total+' recent targets'
      items.push(item('seeGoal',id,goal.title,'Goal · '+reason))
    }
    for (const [id,{plan}] of records) {
      if (!livePlan(plan,now)) continue
      const {ids,independent} = aligned(plan)
      if (!ids.length && !independent)
        items.push(item('seePlan',id,plan.title,'Commitment · Link to a goal or mark independent'))
    }
    if (!items.length) return ''
    const hint = items.length===1?'1 item needs attention':items.length+' items need attention'
    return toolGroup('alignment','Alignment Review','visionTarget',hint,items.join(''))
  }
  function reviewMenu() {
    const group=(key,title,icon,hint,keys)=>toolGroup(key,title,icon,hint,keys.map(toolLink).join(''))
    return '<div class="le-length lc-directory">'+compassLinks()+alignmentReview(state.asOf)+
      toolGroup('periods','My Reviews','calendar','Weekly, monthly, quarterly and yearly',
        reviewKinds.map(k=>link('guide',k,k)).join('')+link('rhReview','Reflect on how I spent my time'))+
      group('balance','Life Balance','compare','Life areas, priorities and tracked time',['balance','ttHome','wbMeaning','wbEnergy'])+
      group('discover','Discoveries','star','Patterns, insights and personal growth',['fwPatterns','patterns','insights','growth','lessons','decisions'])+
      group('story','My Life Story','book','Chapters, bookmarked days and books',['legacy','fwOrdinary','bookshelf'])+
      '<div class="le-row lc-tools-row">'+toolsLink()+'</div></div>'
  }
  function review() {
    state.asOf=today()
    const list = allByYear(),
      favs = list.filter((x) => x.fav),
      insights = list.filter((x) => x.lesson || x.next)
    const featured = favs.length ? favs : list.slice(0, 3)
    const topAreas = areas
      .map((a, i) => [i, list.filter((x) => x.tags.includes(i)).length])
      .filter((a) => a[1])
      .sort((a, b) => b[1] - a[1])
    const monthly = Object.keys(reflections)
      .sort()
      .reverse()
      .filter((d) => d.length === 7 && d.startsWith(state.year) && reflections[d])
    cover(
      periodChooser('year', years(), state.year, (x) => x + ' in review', 'year'),
      totals(list),
      true,
    )
    const menu = browser ? `<section class="le-row le-centers">${btn('fwOpen','Today &amp; This Week','le-ghost','fwHome:'+today())}${Object.entries(centers).map(([k,v])=>btn(k,v,"le-ghost")).join("")}</section><section class="le-look"><h3>Guided reflection</h3><div class="le-row">${reviewKinds.map(k => btn('guide', k, 'le-ghost', k)).join('')}</div></section>` : reviewMenu()
    return `${menu}
    <div class="le-split le-headrow"><h2>${favs.length ? 'Bookmarked moments' : 'Moments to revisit'}</h2>${btn('compare', I('compare', 16) + 'Compare years', 'le-ghost')}</div><div class="le-grid le-review"><div><section class="le-block">${featured.map((x) => compact(x)).join('')}</section>
 <section class="le-block"><h3>Decisions and lessons</h3>${insights.length ? insights.map((x) => compact(x, true, true)).join('') : `<p class="le-mini">No reflections added to these memories yet.</p>`}
 ${monthly.map((m) => btn('reflect', esc(mo(m)) + ' · ' + esc(reflections[m]), 'le-compact', m)).join('')}</section></div>
 <aside class="le-rail"><div><div class="le-rhead le-split">Life areas ${link('areas', 'See all')}</div>${orderAreas(topAreas.slice(0, 4),([i])=>areas[i])
   .map(([i]) => areaRow(i, true))
   .join('')}</div>${reflect(state.year)}</aside></div>`
  }
  function compare() {
    const axis = state.axis ?? 'all'
    const set =
      axis === 'all'
        ? ordered()
        : axis.startsWith('t:')
          ? byTopic(axis.slice(2))
          : ordered().filter((x) => x.tags.includes(Number(axis.slice(2))))
    const options = [
      'all',
      ...uniq(
        ordered()
          .map((x) => x.topic)
          .filter(Boolean),
      ).map((t) => 't:' + t),
      ...orderAreas(areas.keys(), i=>areas[i]).map(i => 'a:' + i),
    ]
    const labelKey = (k) =>
      k === 'all'
        ? 'All memories'
        : k.startsWith('t:')
          ? 'Topic · ' + k.slice(2)
          : 'Area · ' + areas[+k.slice(2)]
    const ys = uniq(set.map((x) => x.date.slice(0, 4)))
    const first = state.first ?? (ys.includes(state.year) ? state.year : ys[0] || state.year)
    const second = state.second ?? ys.find((y) => y !== first) ?? years().find((y) => y !== first) ?? first
    const pair = [first, second]
      .map((y, i) => {
        const entries = set.filter((x) => x.period.startsWith(y))
        const story = (x) =>
          compact(x, !!displayNote(x)) +
          (x.lesson || x.next
            ? `<div class="le-reflect">${x.lesson ? label('What I learned') + '<p>' + esc(x.lesson) + '</p>' : ''}${x.next ? label('Next step') + '<p>' + esc(x.next) + '</p>' : ''}</div>`
            : '')
        return `<section class="le-block"><div class="le-split">${pick(i ? 'second' : 'first', years(), y, i ? 'Second year' : 'First year')}${label(memories(entries.length), true)}</div>${entries.length ? entries.map(story).join('') : `<p class="le-mini le-cue">No matching memories in ${esc(y)}.</p>`}</section>`
      })
      .join('')
    cover('Compare years', 'Follow a topic or life area over time')
    return `<div class="le-compare"><div class="le-split le-headrow"><h2>Then and now</h2>${pick('axis', options, axis, 'Topic or area', labelKey)}</div><div class="le-pair">${pair}</div></div>`
  }
  // Apple Journal exports the pin snapshot as a trailing HEIC without a photo pin.
  function mapResource(raw) {
    const pins = raw.appleJournalLocations
    const path = raw.appleResources?.at?.(-1)
    if (!raw.appleExportFile || !Array.isArray(pins) || !pins.some(p => p?.source === 'multiPinMap') ||
        !/^\.\.\/Resources\/[a-f0-9-]{36}\.heic$/i.test(path)) return null
    return pins.some(p => p?.source === 'photo' && String(p.file || '').split('/').pop().toLowerCase() === path.split('/').pop().toLowerCase()) ? null : path
  }

  function memoryPins(raw) {
    if (!Array.isArray(raw.appleJournalLocations)) return []
    const pins = new Map()
    for (const p of raw.appleJournalLocations) {
      const {latitude, longitude} = p || {}
      if (!Number.isFinite(latitude) || Math.abs(latitude)>90 ||
          !Number.isFinite(longitude) || Math.abs(longitude)>180) continue
      const key = latitude + ',' + longitude
      if (!pins.has(key) || p.source === 'multiPinMap')
        pins.set(key, {latitude, longitude, name:String(p.placeName || p.city || 'Location')})
    }
    return [...pins.values()]
  }

  function inlineMap(x) {
    const pins = memoryPins(x.raw)
    if (!pins.length || !window.webkit?.messageHandlers?.journal) return ''
    return (x.detail ? '' : '<p class="le-note">Location</p>') +
      `<div class="le-live-map" data-pins="${esc(JSON.stringify(pins))}"></div>
       <button type="button" class="le-ghost le-open-map">Open in Apple Maps ↗</button>`
  }

  let detachMap
  function mountMap(main) {
    const slot = main.querySelector('.le-live-map')
    detachMap?.(!slot)
    detachMap = null
    if (!slot) return
    const pins = JSON.parse(slot.dataset.pins)
    const send = args => native({op:'memoryMap', ...args}).catch(() => {})
    slot.nextElementSibling.onclick = () => send({open:true})
    let pending
    function layout() {
      pending = null
      const r = slot.getBoundingClientRect(), s = scroller.getBoundingClientRect()
      send({pins, frame:[r.left,r.top,r.width,r.height,s.top,s.bottom]})
    }
    function queue() {
      if (!pending) pending = requestAnimationFrame(layout)
    }
    const observer = window.ResizeObserver && new ResizeObserver(queue)
    for (const el of [scroller,main,slot]) observer?.observe(el)
    scroller.addEventListener('scroll',queue)
    window.addEventListener('resize',queue)
    layout()
    detachMap = clear => {
      observer?.disconnect?.()
      scroller.removeEventListener('scroll',queue)
      window.removeEventListener('resize',queue)
      if (pending) cancelAnimationFrame(pending)
      if (clear) send({clear:true})
    }
  }

  function mediaGrid(raw, editing = false) {
    const place = raw.journalPlace ? '<p class="le-mini">⌖ '+esc(raw.journalPlace)+'</p>' : ''
    if (!window.webkit?.messageHandlers?.journal) return place
    const resources = [...(Array.isArray(raw.appleResources) ? raw.appleResources : []), ...(Array.isArray(raw.journalFiles) ? raw.journalFiles : []).map(name=>'../Resources/'+name)]
    if (!resources.length) return place
    const map = mapResource(raw)
    let position = 0
    const items = resources.map((path,index) => {
      if (path === map) return ''
      const match = /^\.\.\/Resources\/([a-f0-9-]{36}\.(jpeg|png|heic|gif|mov|mp4|m4a|mp3|wav))$/i.exec(path)
      if (!match) return ''
      const video = /^(mov|mp4)$/i.test(match[2])
      const label = (/^(m4a|mp3|wav)$/i.test(match[2]) ? '♫ Audio ' : video ? '▶ Video ' : 'Photo ') + (++position)
      const preview = `<button type="button" data-media="${match[1]}"><img hidden alt=""><span>${label}</span></button>`
      const offset = raw.appleResources?.length ?? 0
      if (!editing || (index < offset && (video || /^(m4a|mp3|wav)$/i.test(match[2])))) return preview
      return `<div class="le-preview">${preview}<button type="button" class="le-unlink" data-index="${index}" aria-label="Remove ${label} from entry">×</button></div>`
    }).join('')
    const location = map && !memoryPins(raw).length ? `<div class="le-media le-map"><button type="button" data-media="${map.split('/').pop()}"><img hidden alt=""><span>Location map</span></button></div>` : ''
    return place + location + (items ? `<div class="le-media">${items}</div>` : '')
  }

  let mediaObserver
  function loadMedia(main) {
    mediaObserver?.disconnect()
    const buttons = main.querySelectorAll('.le-media button[data-media]')
    for (const button of buttons) {
      button.onclick = async () => {
        try { await native({op:'mediaOpen', name:button.dataset.media}) }
        catch { button.querySelector('span').textContent = 'Not downloaded yet. Sync and try again.' }
      }
    }
    async function preview(button) {
      if (!button.isConnected || /\.(m4a|mp3|wav)$/i.test(button.dataset.media)) return
      try {
        const image = button.querySelector('img')
        image.src = 'data:image/jpeg;base64,' + await native({op:'mediaPreview', name:button.dataset.media})
        image.hidden = false
      } catch { /* The original can still open if thumbnail generation fails. */ }
    }
    if (!buttons.length) return
    if (!window.IntersectionObserver) {
      buttons.forEach(preview)
      return
    }
    let queue = Promise.resolve()
    mediaObserver = new IntersectionObserver((entries, observer) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        queue = queue.then(() => preview(target))
      }
    }, { rootMargin: '400px 0px' })
    buttons.forEach(button => mediaObserver.observe(button))
  }

  function detail() {
    const x = get(state.ref)
    const note = displayNote(x)
    cover(
      displayDate(x),
      meta.has(x.id) ? 'From the archive' : day(x.date) + ' · ' + orderAreas(x.tags.map((a) => areas[a])).join(' · '),
    )
    const editable = x.journal || !x.raw.decision
    const direct = field => editable ? ' data-direct="'+field+'" style="cursor:text"' : ''
    const more = byTopic(x.topic).filter((s) => s.id !== x.id)
    return `<div class="le-length le-detail${x.journal || x.raw.noteFormat ? ' le-prose' : ''}">${editable ? '<div class="le-entry-text" tabindex="0" role="group" aria-label="Edit entry text">' : ''}<div class="le-split le-detail-header">${tags(x, editable)}${editable ? '' : btn('edit', I('pen', 16) + 'Edit', 'le-ghost', x.id)}</div>${x.journal && !x.raw.title ? '' : `<h2${direct("title")}>${esc(x.title)}</h2>`}${ratings(x)}${note || editable ? `<p class="le-note"${direct("notes")}>${note ? prose(x, note) : ''}</p>` : ''}${editable ? '</div>' : ''}${x.detail ? `<p class="le-note">${esc(x.detail)}</p>` : ''}${inlineMap(x)}${mediaGrid(x.raw)}${peerRow(x)}${decisionInfo(x)}${savedQuarter(x)}
      ${valueLinks('entry:'+x.id)}
      ${x.raw.focusDate?lifeFocus().savedPlan(x.raw):''}
      ${x.raw.focusDate?link('fwOpen','Evening alignment','fwAlign:'+x.raw.focusDate)+link('fwOpen','Revisit intentions · '+x.raw.focusDate,'fwTrack:'+x.raw.focusDate):''}
      <div class="le-row">${btn('growthMark',x.raw.growthMilestone?'Remove personal growth milestone':'Mark as personal growth milestone','le-ghost',x.id)}
      ${x.lesson.trim()?btn('growthLesson','Lesson application · '+esc(x.raw.lessonApplication?.status||'Recognized'),'le-ghost',x.id):''}</div>
 <div class="le-reflect"><div class="le-row le-rhead">${I('leaf')}What I learned</div><p>${esc(x.raw.focusDate && x.lesson ? bulletNotes(x.lesson) : x.lesson || 'What do you want to remember about this moment?')}</p>${x.next ? `<div class="le-row le-rhead">Next step</div><p>${esc(x.next)}</p>` : ''}${link('lesson', x.next || x.lesson ? 'Edit reflection' : 'Add reflection', x.id)}</div>
 ${
   x.topic && more.length
     ? `<div class="le-cue"><div class="le-split"><h3>More on ${esc(x.topic)}</h3>${link('topic', 'See all', x.topic)}</div>${more
         .slice(0, 2)
         .map((v) => compact(v))
         .join('')}</div>`
     : ''
 }
 ${x.next ? link('follow','Follow-up Center · ' + (x.raw.actionStatus || 'Open'),x.raw.actionStatus || 'Open') : ''}
 ${connections(x)}
 ${editable ? '' : `<details id="le-history" class="le-cue" data-id="${esc(x.id)}"><summary>Entry history</summary>
 <p class="le-mini">Compare the original and up to 24 recent journal revisions. Restoring creates a new revision.</p><section></section></details>
 <details class="le-cue"><summary>Delete this entry</summary><p class="le-mini">Move to Recently deleted for 30 days, then keep in the archive. Restore from Journal sync.</p>${btn('trash', 'Move to Recently deleted', 'le-ghost', x.id)}</details>
 <details class="le-cue"><summary>Archive this memory</summary><p class="le-mini">This hides it across your journal. Restore it from Journal sync.</p>${btn('archive', 'Move to archive', 'le-ghost', x.id)}</details>`}</div>`
  }
  const scopes = ['All', 'Memory', 'Tag', 'Parent Tag', 'Life Areas', 'Topic', 'Person', 'Year']
  let scope = 'All'
  const memoryFilters = new Map()
  function searchValues(x, field) {
    const tag = memoryFilters.get('Tag')
    const parentFilter = memoryFilters.get('Parent Tag')
    if (field === 'Life Areas' && parentFilter) {
      // A memory may span several areas. Resolve the selected parent's own assignment.
      return searchValues(x, 'Parent Tag')
        .filter(name => matchesValue(name, parentFilter))
        .map(name => tagAreas.get(name.toLowerCase()))
        .filter(Boolean)
    }
    if (tag && (field === 'Parent Tag' || field === 'Life Areas')) {
      // Resolve these facets from matching tags, never from unrelated tags on the memory.
      const keys = searchValues(x, 'Tag').filter(name => matchesValue(name, tag))
        .map(name => name.toLowerCase())
      if (field === 'Life Areas') return keys.map(key => tagAreas.get(key)).filter(Boolean)
      const area = memoryFilters.get('Life Areas')
      return keys.flatMap(key => tagAncestors.get(key) || [])
        .filter(name => !area || matchesValue(tagAreas.get(name.toLowerCase()), area))
    }
    switch (field) {
      case 'Memory': return [x.title, x.note, x.detail, x.lesson, x.next]
      case 'Tag':
      case 'Parent Tag': {
        const area = memoryFilters.get('Life Areas')
        const parent = memoryFilters.get('Parent Tag')
        if (field === 'Tag' && !area && !parent) return x.filterTags
        return x.filterTags.filter(name => {
          const key = name.toLowerCase()
          if (field === 'Parent Tag' && !parentTags.has(key)) return false
          // A memory can span several areas and unrelated tag branches.
          if (area && !matchesValue(tagAreas.get(key), area)) return false
          if (field === 'Parent Tag' || !parent) return true
          return tagAncestors.get(key)?.some(ancestor => matchesValue(ancestor, parent) &&
            (!area || matchesValue(tagAreas.get(ancestor.toLowerCase()), area)))
        })
      }
      case 'Life Areas': return x.tags.map(i => areas[i])
      case 'Topic': return [x.topic]
      case 'Person': return x.people
      case 'Year': return [x.date.slice(0, 4)]
      default: return [[x.title, x.note, x.detail, x.date, x.topic,
        ...x.filterTags.map(name => '#' + name), ...x.people, ...x.people.flatMap(formerNames),
        x.lesson, x.next, ...x.tags.map(a => areas[a])].join(' ')]
    }
  }
  function find() {
    const only = state.ref === 'person'
    cover(only ? 'Find a person' : 'Search memories', '')
    const categories = scopes.map(name => btn('searchScope', name,
      scope === name ? 'le-go' : 'le-ghost', name, `aria-pressed="${scope === name}"`)).join('')
    return `<div class="le-length"><div class="le-form">
      ${only ? '' : `<div class="le-search-row" role="group" aria-label="Search by">${categories}</div>
        <div class="le-search-row" id="le-filters"></div>`}
      <label class="le-field">${only ? 'Name' : scope === 'All' ? 'Memory, tag, parent tag, life area, topic, person or year' : scope}
        <input type="search" id="le-query" autocomplete="off" placeholder="${only ? 'Name' : scope === 'Year' ? 'YYYY' : 'Search in English or Chinese'}" value="${esc(search)}"></label>
      ${only ? '' : `<div class="le-search-row" id="le-suggestions"></div>
        <label class="le-inline"><input type="checkbox" id="le-only" ${flagged ? 'checked' : ''}>Bookmarked only</label>`}
      <div id="le-found" aria-live="polite"></div></div></div>`
  }
  function memoryResults() {
    const entries = ordered()
    const active = [...memoryFilters]
    $('#le-filters').innerHTML = active.map(([name, filter]) =>
      btn('removeFilter', esc(name + ': ' + filter.text) + ' ×', 'le-ghost', name,
        `aria-label="Remove ${name} filter"`)).join('') +
      (active.length > 1 ? btn('clearFilters', 'Clear filters', 'le-ghost') : '')
    const choices = new Set()
    const suggest = ['Tag', 'Parent Tag', 'Life Areas', 'Topic', 'Person', 'Year'].includes(scope) && !memoryFilters.get(scope)?.exact
    const matches = entries.filter(x => {
      if (flagged && !x.fav) return false
      for (const [name, filter] of active) {
        if (name === scope) continue
        if (!matchesFilter(x, name, filter)) return false
      }
      if (suggest) {
        const term = memoryFilters.get(scope)?.term || ''
        for (const value of searchValues(x, scope)) {
          if (value && value.toLowerCase().includes(term)) choices.add(value)
        }
      }
      return !memoryFilters.has(scope) || matchesFilter(x, scope, memoryFilters.get(scope))
    })
    const scopedTags = scope === 'Tag' && (memoryFilters.has('Life Areas') || memoryFilters.has('Parent Tag'))
    const optionsForSearch = scope === 'Life Areas' ? orderAreas(choices) : [...choices].sort().slice(0, scopedTags || (scope === 'Parent Tag' && memoryFilters.has('Tag')) ? choices.size : 8)
    $('#le-suggestions').innerHTML = optionsForSearch
      .map(value => {
        if (scope !== 'Life Areas') return btn('searchExact', esc(value), 'le-ghost', value)
        const id = areas.indexOf(value)
        return btn('searchExact', areaIcon(id) + esc(value), 'le-tag', value, `style="${badgePaint(id)}"`)
      }).join('')
    return matches
  }
  function matchesValue(value, {term, exact}) {
    const text = (value || '').toLowerCase()
    return exact ? text === term : text.includes(term)
  }
  function matchesFilter(x, name, filter) {
    return searchValues(x, name).some(value => matchesValue(value, filter))
  }
  function setFilter(value, exact = false) {
    const text = ['Tag', 'Parent Tag'].includes(scope) ? value.trim().replace(/^[#＃]+/, '').trim() : value.trim()
    if (text) memoryFilters.set(scope, {text, term: text.toLowerCase(), exact})
    else memoryFilters.delete(scope)
  }
  function results() {
    const q = search.trim().toLowerCase()
    const person = state.ref === 'person'
    const list = person
      ? people().filter((p) => [p, ...formerNames(p)].some((name) => name.toLowerCase().includes(q)))
      : memoryResults()
    $('#le-found').innerHTML =
      label(person ? num(list.length, 'person', 'people') : memories(list.length), true) +
      (person
        ? `<div class="le-entries">${personRows(list)}</div>`
        : list
            .slice(0, state.limit || 5)
            .map((x) => compact(x))
            .join('') +
          (list.length > (state.limit || 5) ? `<div class="le-more">${link('more', 'Show more')}</div>` : ''))
  }
  const healthSession={generation:0,records:null,work:null,busy:false,clear(){
    const wasOpen=this.records!==null
    this.generation++
    this.names=null
    this.catalog=false
    this.feed=null
    this.records=null
    this.work=null
    if(wasOpen)native({op:'localHealth',mode:'close'}).catch(()=>{})
  }}
  function health(){
    return window.LifeHealth({rhythmSources,reviewPeriod,duration,state,current:()=>state,session:healthSession,native,now:today(),esc,btn,cover,change,undo,render,notify,stories,data:replica.view.data,wellLabels})
  }
  function lockHealth(){
    if(state.view==='haEditor')undo()
    healthSession.clear()
    if(state.view==='haSection')render()
  }
  const healthPage=()=>health().page()
  const financePrivacy={open:false}
  function freedom(){
    return window.LifeFreedom({stories,reviewPeriod,state,getState:()=>state,data:replica.view.data,now:today(),planId,esc,btn,link,cover,native,
      drafts,persistDrafts,change,undo,render,savePlanEdit,notify,timeBusy,timeSnapshot,timeStats,timeFailure,duration,privacy:financePrivacy})
  }
  function lockFinance(){
    if(!financePrivacy.open)return
    financePrivacy.open=false
    if(state.view==='fiEditor')undo()
    if(state.view.startsWith('fi'))render()
  }
  const financePage=()=>freedom().page()
  function experiments(){
    return window.LifeExperiments({reviewPeriod,adjacentReview,state,getState:()=>state,data:replica.view.data,stories,areas,now:today(),
      planningSources:rhythmSources,planId,esc,btn,link,cover,drafts,persistDrafts,change,undo,render,savePlanEdit,notify,
      browser,timeSnapshot,timeStats,timeBusy,timeFailure,duration})
  }
  const experimentPage=()=>experiments().page()
  function dreams(){
    return window.LifeDreams({planningSources:rhythmSources,browser,state,getState:()=>state,data:replica.view.data,stories,people:people(),areas,
      now:today(),planId,esc,btn,link,cover,mediaGrid,mapResource,drafts,persistDrafts,change,undo,render,savePlanEdit,notify})
  }
  const dreamPage=()=>dreams().page()
  function bookshelf() {
    return window.LifeBookshelf({state,getState:()=>state,data:replica.view.data,stories,mediaGrid,mapResource,scroller,
      now:today(),esc,btn,link,cover,planId,drafts,persistDrafts,change,undo,render,savePlanEdit,notify})
  }
  const bookPage=()=>bookshelf().page()
  function legacy() {
    return window.LifeLegacy({learningAreas:orderAreas([...new Set([...defaultAreas,...areas])].filter(a=>a&&a!=='Apple Journal')),state,getState:()=>state,data:replica.view.data,stories,people:people(),mediaGrid,
      reviewPeriod,adjacentReview,rhythms,rhythmSources,native,duration,sources:()=>lifeValues().sources,now:today(),esc,btn,link,I,cover,planId,drafts,draftsReadable,persistDrafts,
      change,undo,render,savePlanEdit,notify})
  }
  const legacyPage=()=>legacy().page()
  function relationships() {
    return window.LifeRelationships({journalPerson,state,getState:()=>state,data:replica.view.data,stories,people:people(),byPerson,
      sources:()=>lifeValues().sources,now:today(),esc,btn,link,I,cover,planId,drafts,persistDrafts,
      change,undo,render,savePlanEdit,notify})
  }
  const relationshipPage=()=>relationships().page()
  function lifeValues() {
    return window.LifeValues({state,getState:()=>state,data:replica.view.data,stories,areas,plans:plans(),goals:goals(),
      livePlan,reviewPeriod,now:today(),esc,btn,link,I,cover,planId,drafts,draftsReadable,persistDrafts,
      change,undo,render,savePlanEdit,notify})
  }
  // Resolve reverse links from their owners. A checklist step and a direct
  // reference to the same dream produce a single link, with no mirror writes.
  function workIndex() {
    const data=replica.view.data, index=new Map()
    function add(key,action,title,id){
      if(!index.has(key))index.set(key,new Map())
      index.get(key).set(action+':'+id,link(action,title,id))
    }
    for(const [id,g] of Object.entries(goals()))
      for(const memory of g.linkedIds||[])add('entry:'+memory,'seeGoal',(id==='vision'?'Vision':'Goal')+' · '+g.title,id)
    for(const [id,{plan}] of plans())
      for(const memory of plan.linkedIds)add('entry:'+memory,'seePlan','Commitment · '+plan.title,id)
    for(const d of Object.values(data.dreams||{})){
      const dream=key=>add(key,'drDetail','Dream · '+d.title,d.id)
      dream('entry:memory-'+d.id)
      for(const ref of d.refs){
        if(ref.startsWith('g:'))dream('goal:'+ref.slice(2))
        else if(ref.startsWith('m:'))dream('entry:'+ref.slice(2))
        else if(ref.startsWith('p:'))dream('person:'+PeopleMerge.normalize(data,ref.slice(2)))
        else if(ref.startsWith('plan:'))dream(ref)
      }
      for(const t of d.checklist||[])if(t.ref?.startsWith('goal:')||t.ref?.startsWith('plan:'))dream(t.ref)
    }
    for(const r of Object.values(data.relationships||{}))if(r.kind==='shared'){
      const name=PeopleMerge.normalize(data,r.person)
      const shared=key=>add(key,'rcNotice','Shared · '+[name,r.title||r.date].filter(Boolean).join(' · '),r.id)
      shared('entry:'+(r.memory||'memory-'+r.id))
      shared('person:'+name)
      for(const ref of r.refs||[])if(ref.startsWith('goal:')||ref.startsWith('plan:')||ref.startsWith('item:'))shared(ref)
    }
    // Explicit Joy links are already provided by LifeLegacy.related().
    for(const r of Object.values(data.lifeStory||{}))if(r.kind==='joyPlan'&&!r.refs.includes('entry:memory-'+r.id))
      add('entry:memory-'+r.id,'lsOpen','Life story · '+r.title,r.id)
    return index
  }
  let relatedValues,relatedWork
  const workLinks=key=>[...((relatedWork??=workIndex()).get(key)?.values()||[])].join('')
  const valueLinks=key=>(relatedValues??=lifeValues()).related(key)+legacy().related(key)+workLinks(key)
  const valuesPage=()=>lifeValues().page()
  function lifeFocus() {
    return window.LifeFocus({compassLinks,fromToday:history.at(-1)?.view==='today',showIdeal:d=>{change('rhIdeal');state.rhDate=d;render()},defaultAreas,timeSnapshot,timeStats,timeBusy,timeFailure,duration,connections:valueLinks,state,now:today(),data:replica.view.data,stories,areas,plans:plans(),goals:goals(),goalIds:goalIds(),
      meta,reviewPeriod,adjacentReview,quarterPlan,quarterRate,progress,planId,esc,btn,link,I,cover,longdate,compact,
      drafts,draftsReadable,persistDrafts,change,undo,render,savePlanEdit,notify})
  }
  const focusPage=()=>lifeFocus().page()
  function lifeDashboard() {
    state.asOf = today()
    return window.LifeCompassDashboard({healthCard:browser?null:health().dashboardCard,freedomCard:browser?null:freedom().dashboardCard,experiments,dreams,rhythmDashboard,bookshelf,legacy,relationships,lifeValues,lifeFocus,
      state,now:state.asOf,stories,reflections,goals:goals(),records:plans(),settings:replica.view.data.dashboardSettings||{},
      esc,btn,link,I,cover,num,longdate,meta,reviewPeriod,adjacentReview,reviewKinds,reviewKey,drafts,
      balanceData,percentage,progress,livePlan,consistency,supportInfo,milestoneLines,goalIds,quarterRate,quarterPlanView,
    })
  }
  function growthView() {
    state.asOf=today()
    return PersonalGrowth.render({state,data:replica.view.data,now:state.asOf,stories,areas,defaultAreas,meta,
      plans:plans(),goals:goals(),goalIds:goalIds(),goalAt,alignmentAt,progress,reviewPeriod,esc,btn,link,I,cover,compact})
  }
  function readApplication() {
    const form=$('#pg-lesson')
    const values=new FormData(form)
    const shown=new Set([...form.querySelectorAll('[name=evidence]')].map(el=>el.value))
    const retained=state.application.evidence.filter(key=>!shown.has(key))
    return {status:values.get('status'),theme:values.get('theme'),note:values.get('note'),evidence:[...values.getAll('evidence'),...retained]}
  }
  const explorer = typeof createTagExplorer === 'function' && createTagExplorer({
    btn, esc, compact, cover,
    relationshipsFor: name => explorerLabels.get(name) || [],
    areaBadge(name) {
      const id = areas.indexOf(name)
      return `<span class="le-tag" style="${badgePaint(id)}">${areaIcon(id)}${esc(name)}</span>`
    }
  })
  let tagManager
  const manager = () => tagManager ??= createTagManager({areas,replica,btn,esc,cover,render,notify,main})
  const renderers = {
    lifeAssessment:compassPage,lifePlan:compassPage,
    tagExplorer: () => explorer.show(state.explore,stories,areas),
    tagManager: () => manager().show(),
    bkPrivacy:()=>bookshelf().printBook().page(),bkLayout:()=>bookshelf().printBook().page(),bkConfirm:()=>bookshelf().printBook().page(),
    bkAnnual:bookPage,bookshelf:bookPage,bkBuilder:bookPage,bkReader:bookPage,
    lsLearning:legacyPage,lsJoy:legacyPage,lsFuture:legacyPage,lsExample:legacyPage,legacy:legacyPage,lsSection:legacyPage,lsDetail:legacyPage,lsEditor:legacyPage,
    relationships:relationshipPage,rcSection:relationshipPage,rcEditor:relationshipPage,
    values:valuesPage,pvRecord:valuesPage,pvSection:valuesPage,pvEditor:valuesPage,
    fwPage:focusPage,fwOrdinary:focusPage,fwPatterns:focusPage,fwAlign:focusPage,fwHome:focusPage,fwDay:focusPage,fwWeek:focusPage,fwTrack:focusPage,fwEvening:focusPage,
    growth:growthView, growthSection:growthView, growthLesson:growthView,
    haHome:healthPage,haSecurity:healthPage,haSection:healthPage,haExample:healthPage,haEditor:healthPage,
    fiHome:financePage,fiSection:financePage,fiEditor:financePage,fiSample:financePage,fiConsent:financePage,fiSecurity:financePage,
    xpTransform:experimentPage,xpBoard:experimentPage,xpStats:experimentPage,xpWorks:experimentPage,xpHabits:experimentPage,xpPath:experimentPage,xpRecord:experimentPage,xpObservation:experimentPage,
    xpHome:experimentPage,xpCompare:experimentPage,xpJournal:experimentPage,xpDetail:experimentPage,xpEditor:experimentPage,xpReview:experimentPage,
    drPrepare:dreamPage,drFulfilled:dreamPage,drBoard:dreamPage,drPreview:dreamPage,drMap:dreamPage,drShared:dreamPage,drFamily:dreamPage,drPlace:dreamPage,drHome:dreamPage,drAges:dreamPage,drTimeline:dreamPage,drDetail:dreamPage,drEditor:dreamPage,
    rhIdeal:rhythmIdeal,rhWeek:rhythmWeekPage,rhReview:rhythmReview,rhEditor:rhythmEditor,
    today: todayView, allTools, dashboard: lifeDashboard, dashSection: lifeDashboard,
    sync: syncView,
    edit: create,
    timeline,
    areas: areaView,
    people: directory,
    merge: mergePeople,
    vision, goalEditor, commitments: commitmentsView, adjustment, planEditor, planLog: planEditor,
    patterns: patternsView, ttHome:timeReport,ttMap:timeEditor,ttPlan:timeEditor,wbEnergy:energyView,wbMeaning:meaningfulView,wbEditor:wellEditor,balance: balanceView, balanceArea: balanceAreaView, priorities: priorityEditor,
    insights:insightsView, lessons:center, decisions:center, follow:followUps,
    year: review,
    guide,
    compare,
    person: filtered,
    untagged() {
      if (!browser) return manager().review(stories,compact)
      const list = untagged()
      cover('Untagged journal entries', list.length + ' across all years')
      return '<div class="le-length">' + (list.length ? list.map(x =>
        '<article class="le-block">' + compact(x) + btn('edit','Add tags','le-missing-tag',x.id) + '</article>'
      ).join('') : '<p>All visible journal entries have tags.</p>') + '</div>'
    },
    entryTag() {
      const list = ordered().filter(x => x.filterTags.some(name => name.toLowerCase() === state.ref.toLowerCase()))
      cover('#' + state.ref, memories(list.length))
      return '<div class="le-length">' + list.map(x => compact(x, true)).join('') + '</div>'
    },
    topic: filtered,
    area: filtered,
    read: detail,
    entryHistory: () => {
      const item = get(state.ref)
      cover(item.title, displayDate(item))
      return `<div class="le-length" id="le-history" data-id="${esc(item.id)}"><p class="le-mini">Compare the original and up to 24 recent journal revisions. Restoring creates a new revision.</p><section></section></div>`
    },
    lesson: refForm,
    reflect: refForm,
    new: create,
    compose: () => {
      cover('New entry')
      return `<div class="le-length le-form le-compose">
        ${btn('write', I('pen', 22) + (drafts.new ? 'Continue journal draft' : 'Write in Journal'), 'le-ghost')}
        ${Object.entries(drafts).filter(([k,d]) => k.startsWith('review:') && d.reviewPeriod)
          .map(([k,d]) => btn('resumeReview', 'Continue ' + esc(d.reviewPeriod.kind.toLowerCase()) + ' review · ' + esc(d.reviewPeriod.label), 'le-ghost', k)).join('')}
        ${btn('new', I('calendar', 22) + 'Add Life Event', 'le-ghost')}</div>`
    },
    search: find,
  }
  let lastPaint = '',
    theme = matchMedia('(prefers-color-scheme: dark)')
  function landscape() {
    const banner = $('#le-cover canvas')
    const m = Number(state.period.slice(5, 7)),
      season =
        state.tab === 'timeline'
          ? m === 12 || m <= 2
            ? 'winter'
            : m <= 5
              ? 'spring'
              : m <= 8
                ? 'summer'
                : 'fall'
          : 'fall'
    const key = [
      banner.clientWidth,
      banner.clientHeight,
      season,
      theme.matches,
      getComputedStyle(app).colorScheme,
    ].join('-')
    if (key !== lastPaint && banner.clientWidth) {
      paint(banner, season)
      lastPaint = key
    }
    const thumb = $('canvas[data-art]')
    if (thumb && thumb.clientWidth) paint(thumb, thumb.dataset.art, true)
  }
  function phoneChrome(v) {
    const editor = ['new', 'lesson', 'reflect', 'edit'].includes(v)
    const child = !Object.hasOwn(navs, v) || (v==='people' && history.at(-1)?.view==='allTools')
    app.dataset.view = v
    app.toggleAttribute('data-child', child)
    app.toggleAttribute('data-edit', editor)
    const iconsFor = { today:'sun', dashboard:'home', timeline: 'journal', areas: 'grid', year: 'calendar' }
    const labels = browser ? { dashboard:'Dashboard', timeline: 'Timeline', areas: 'Life areas', year: 'Review' } : primaryTabs
    const buttons = Object.keys(labels).map((k) =>
      btn(k, I(iconsFor[k], 23) + esc(labels[k]), '', '', state.tab === k ? 'aria-current="page"' : ''),
    )
    buttons.splice(2, 0, iconBtn('compose', 'plus', 'New entry', '', 28, 'le-add'))
    $('nav').innerHTML = buttons.join('')
    const title = {
      lifeAssessment:'Life Assessment',lifePlan:'My priorities',
      edit: get(state.ref)?.journal ? 'Edit journal entry' : 'Edit event',
      compose: 'New entry',
      merge: state.rename ? 'Edit Person' : 'Merge people',
      bkPrivacy:'Book privacy',bkLayout:'Print layouts',bkConfirm:state.archive?'Archive review':'PDF review',
      bkAnnual:'Annual yearbook',bkBuilder:'Book Builder',bkReader:'Reading Mode',
      lsExample:'Fictional example',lsSection:'My Life Story',lsDetail:'My Life Story',lsEditor:'My Life Story',
      rcSection:'Relationships',rcEditor:'Relationships',pvRecord:'Values & Principles',pvSection:'Values & Principles',pvEditor:'Values & Principles',
      fwPage:'My Day in One Page',fwOrdinary:'Ordinary Days Worth Remembering',fwPatterns:'Daily Patterns & Discoveries',fwAlign:'Evening alignment',fwHome:'Today & This Week',fwWeek:'Weekly focus',fwDay:'Daily intentions',fwEvening:'Daily reflection',fwTrack:'Follow-through',
      allTools:'All Tools', people:'People', dashboard:'Full Dashboard', sync: 'Journal sync', dashSection:'Dashboard', growthSection:'Personal Growth', growthLesson:'Personal Growth',
      new: state.seed?.reviewPeriod ? state.seed.reviewPeriod.kind + ' review' : state.ref === 'journal' ? 'Write in Journal' : 'New event',
      lesson: 'Reflection',
      reflect: 'Reflection',
      person: 'People',
      read: 'Memory', entryHistory: 'Entry history',
      tagExplorer: 'Tag Explorer', tagManager: 'Tag Manager', untagged: 'Untagged Review', entryTag: 'Tag',
      topic: 'Topic',
      area: 'Life areas',
      compare: 'Year in review',
      goalEditor:'Life Vision & Goals', adjustment:'Commitment review', planEditor: state.original ? 'Edit commitment' : 'New commitment', planLog:'Log completion',
      ...centers, haHome:'Healthy aging',haEditor:'Private entry',haSection:'Healthy aging',haExample:'Example',haSecurity:'Health lock', fiHome:'Financial Freedom', fiSection:'Financial Freedom',fiSample:'Example',fiConsent:'Privacy',fiEditor:'Private entry',fiSecurity:'Device lock', xpTransform:'Transformation review',xpBoard:'Learning About Myself',xpStats:'Learning About Myself', xpWorks:'Discoveries',xpHabits:'Practices',xpPath:'Transformation',xpRecord:'My experience',xpObservation:'Observation',xpCompare:'Comparison',xpJournal:'Observations',xpDetail:'Experiment',xpReview:'Reflection',xpEditor:'Experiment', drPrepare:'Prepare',drFulfilled:'Reflect',drBoard:'Dreams & Adventures',drPreview:'Memory preview', drMap:'Adventure map',drPlace:'Destination',drShared:'Shared Dreams',drFamily:'Family Adventures', drDetail:'Dream', drEditor:'My dream', rhEditor:'Life rhythm', ttMap:'Map categories',ttPlan:'Plan hours', wbEditor:'Reflection', balanceArea: 'Life Balance', priorities: 'Priorities', guide: 'Guided reflection',
      search: state.ref === 'person' ? 'Find a person' : flagged ? 'Bookmarks' : 'Search',
    }
    $('.le-navtitle').textContent = v==='vision' && Object.hasOwn(goalLabels,state.ref) ? goalLabels[state.ref] : title[v] || ''
    $('.le-leading').innerHTML = child
      ? btn('back', isJournalEditor() || state.direct ? 'Back' : editor ? 'Cancel' : I('left', 22) + 'Back', 'le-header-link')
      : ''
    $('.le-tools').innerHTML = editor
      ? (v === 'edit' && isJournalEditor() ? btn('askDelete', 'Delete', 'le-header-link le-delete') : '') +
        btn('save', isJournalEditor() ? 'Done' : v === 'new' ? 'Add' : 'Save', 'le-header-link le-header-save')
      : v === 'search' || v === 'sync' || v === 'merge'
        ? ''
        : child
          ? iconBtn('search', 'search', v==='people'?'Find a person':'Search journal', v==='people'?'person':'', 21)
          : (narrow.matches || !browser ? iconBtn('people','people','People','',20) : '') +
            iconBtn('sync', 'sync', 'Journal sync', '', 20) +
            iconBtn('marks', 'bookmark', 'Bookmarks', '', 20) +
            iconBtn(
              'search',
              'search',
              v === 'people' ? 'Find a person' : 'Search journal',
              v === 'people' ? 'person' : '',
              22,
            )
  }
  function change(view, ref = '', tab = state.tab) {
    delete state.joyReport
    delete state.businessReport
    if(state.view==='haEditor')undo()
    if(view!=='haEditor'&&(healthSession.records||healthSession.feed||healthSession.catalog))healthSession.clear()
    if(!view.startsWith('fi'))financePrivacy.open=false
    if(state.view==='fiEditor')undo()
    if (history.length > 16) history.shift()
    history.push({ ...state, offset: scroller.scrollTop })
    state = { view, ref, tab, period: state.period, year: state.year, flash: state.flash }
  }
  function undo() {
    if(healthSession.records||healthSession.feed||healthSession.catalog)healthSession.clear()
    if(state.view.startsWith('fi'))financePrivacy.open=false
    state = history.pop() || {
      view: state.tab,
      tab: state.tab,
      period: state.period,
      year: state.year,
      flash: state.flash,
      ref: '',
    }
  }
  function home(tab) {
    if(healthSession.records||healthSession.feed||healthSession.catalog)healthSession.clear()
    financePrivacy.open=false
    if (state.view === 'timeline' && tab !== 'timeline') state.year = state.period.slice(0, 4)
    if (tab === 'timeline' && state.period.slice(0, 4) !== state.year)
      state.period = months().find((m) => m.startsWith(state.year)) || months()[0]
    history = []
    state = { view: tab, ref: '', tab, period: state.period, year: state.year, flash: state.flash }
  }
  function jump(type, p) {
    state[type] = p
    if (type === 'period') state.year = p.slice(0, 4)
  }

  const narrow = matchMedia('(max-width:759px)')
  const today = () => {
    const now = new Date()
    return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  }
  let state = { view: 'timeline', tab: 'timeline', period: '', year: '', ref: '', flash: 0 }
  let history = [],
    selected = [],
    search = '',
    flagged = false,
    stories = [],
    areas = defaultAreas.slice(),
    meta = new Set()
  let monthIndex = [],
    personIndex = [],
    personMap = new Map(),
    reflections = {},
    archive = [],
    editor = null,
    saving = false
  let renderedCache,
    firstLoad = true,
    conflictSnapshot = []
  const native = (input) => window.webkit.messageHandlers.journal.postMessage(input)
  const browser = window.LifeJournalWeb
  const replica = browser ? browser.create(updated) : new Journal.Replica(native, updated)
  const recovery = window.JournalRecovery({ app, replica, native, browser, esc, notify, render })
  function displayDate(x) {
    if (!x) return ''
    if (meta.has(x.id)) return x.period.slice(0, 4) + ' · Yearly note'
    const end = x.raw.endDate
    return longdate(x.date) + (end !== x.date && Journal.validDate(end) ? ' – ' + longdate(end) : '')
  }
  function locationDetail(raw) {
    if (!Array.isArray(raw.appleJournalLocations)) return ''
    const lines = [], seen = new Set()
    for (const pin of raw.appleJournalLocations) {
      const place = typeof pin?.placeName === 'string' ? pin.placeName.trim() : ''
      if (!place || seen.has(place)) continue
      seen.add(place)
      const city = typeof pin.city === 'string' ? pin.city.trim() : ''
      const label = pin.source === 'multiPinMap' ? 'Location' : 'Media location'
      lines.push(label + ' · ' + place + (city && !place.includes(city) ? ', ' + city : ''))
    }
    return lines.join('\n')
  }

  let hierarchy, parentTags, tagAncestors
  let tagAreas = new Map()
  function story(raw) {
    const { id, date, area } = raw
    const topic = raw.sourceColumn || ''
    const note = raw.notes || ''
    const yearly = Journal.isYearly(raw) || !Journal.validDate(date)
    if (yearly) meta.add(id)
    const year = /^\d{4}/.test(date) ? date.slice(0, 4) : '0000'
    const period = yearly ? year + '-00' : date.slice(0, 7)
    // For tag-only entries the stored areas are a compatibility snapshot.
    // Rebuild from current links so edits and catalog changes cannot pin old areas.
    const tags = raw.entryType === 'journal' && raw.areasFromTags === true ? [] : uniq([area, ...(Array.isArray(raw.areas) ? raw.areas : [])].filter(Boolean)).map((name) => {
      if (!areas.includes(name)) areas.push(name)
      return areas.indexOf(name)
    })
    const manualTags = tags.slice()
    const entryTags = Journal.entryTags(raw.entryTags)
    if (raw.entryType === 'journal') for (const name of entryTags) {
      const mapped = tagAreas.get(name.toLowerCase())
      if (!mapped) continue
      if (!areas.includes(mapped)) areas.push(mapped)
      if (!tags.includes(areas.indexOf(mapped))) tags.push(areas.indexOf(mapped))
    }
    const people = uniq(PeopleMerge.split(PeopleMerge.normalize(replica.cache.data, raw.people)))
    const generated = [year, date].some((prefix) => raw.title === prefix + ' ' + area + ' - ' + topic)
    const line = note
      .trim()
      .split('\n')[0]
      .replace(/^[\s•*-]+/, '')
    const short = Array.from(line).slice(0, 56).join('')
    const title = (raw.entryType === 'journal' && !raw.title && line !== short && 'Journal entry') ||
      (!generated && raw.title) || short + (line !== short ? '…' : '') || topic || area
    return {
      raw,
      detail: locationDetail(raw),
      journal: raw.entryType === 'journal',
      id,
      date,
      period,
      tags,
      topic,
      entryTags, filterTags: hierarchy.expand(entryTags), manualTags,
      title,
      note,
      people,
      fav: !!raw.bookmarked,
      lesson: /^Imported from Google Sheet tab /.test(raw.lesson) ? '' : raw.lesson || '',
      next: raw.action === 'Review and decide the next concrete action.' ? '' : raw.action || '',
    }
  }
  function rebuild() {
    const { data } = replica.view
    suggestions = undefined
    reflections = data.reflections
    meta.clear()
    hierarchy = tagGraph(data.tagCatalog)
    // expand includes the tag itself first. A parent does not belong to itself.
    tagAncestors = new Map((data.tagCatalog || []).map(t =>
      [t.name.toLowerCase(), hierarchy.expand([t.name]).slice(1)]))
    parentTags = new Set((data.tagCatalog || []).flatMap(t => t.parents || []).map(name => name.toLowerCase()))
    tagAreas = new Map(resolveTagAreas(data.tagCatalog).catalog.map(t=>[t.name.toLowerCase(),t.area]))
    stories = data.events
      .filter((e) => !e.archived && !Journal.hidden(e, data))
      .map(story)
      .sort((a, b) => b.period.localeCompare(a.period) || b.date.localeCompare(a.date) ||
        (b.raw.entryTime || '').localeCompare(a.raw.entryTime || '') ||
        (b.journal && a.journal ? (b.raw.createdAt || '').localeCompare(a.raw.createdAt || '') : 0))
    explorerLabels = window.circleLabels(data)
    if (!browser) circleLabels = explorerLabels
    personMap.clear()
    for (const x of stories)
      for (const name of x.people) {
        if (!personMap.has(name)) personMap.set(name, [])
        personMap.get(name).push(x)
      }
    for (const profile of Object.values(data.relationships || {})) {
      if (profile.kind !== 'circle') continue
      const name = PeopleMerge.normalize(data, profile.person)
      if (name && !personMap.has(name)) personMap.set(name, [])
    }
    personIndex = [...personMap.keys()].sort(
      (a, b) => byPerson(b).length - byPerson(a).length || a.localeCompare(b),
    )
    monthIndex = uniq([
      ...stories.map((x) => x.period),
      ...Object.keys(reflections).filter((k) => /^\d{4}-(0\d|1[012])$/.test(k)),
    ])
      .sort()
      .reverse()
    if (!monthIndex.length) monthIndex = [today().slice(0, 7)]
    if (!months().includes(state.period))
      state.period = months().find((p) => p <= today() && !p.endsWith('-00')) || months()[0]
    if (!years().includes(state.year)) state.year = state.period.slice(0, 4)
    renderedCache = replica.cache
  }
  function flashcard(list) {
    const previous = stories.filter((x) => x.period.slice(0, 4) < state.year)
    if (!previous.length) return ''
    const peers = new Set(list.flatMap((x) => x.people)),
      topics = new Set(list.map((x) => x.topic).filter(Boolean))
    const score = (x) =>
      (x.period.slice(5) === state.period.slice(5) ? 3 : 0) +
      (x.people.some((p) => peers.has(p)) ? 2 : 0) +
      (topics.has(x.topic) ? 1 : 0)
    archive = previous.sort((a, b) => score(b) - score(a))
    const x = archive[state.flash % archive.length]
    const dinner = /聚餐|晚饭|晚餐|dinner|supper/i.test(x.title + ' ' + x.note)
    const illustration = dinner
      ? $('#le-supper').innerHTML
      : `<canvas data-art="${['fall', 'spring', 'summer', 'winter'][state.flash % 4]}" aria-hidden="true"></canvas>`
    const art = btn('read', illustration, 'le-art', x.id, `aria-label="Read ${esc(x.title)}"`)
    const title = `<h3>${btn('read', esc(x.title), 'le-open', x.id)}</h3>`
    const next = archive.length > 1
    if (narrow.matches)
      return `<section class="le-flash" aria-label="Looking back">${art}<div class="le-caption"><div class="le-kicker">${I('clock', 15)}Looking back · ${x.period.slice(0, 4)}</div>${title}</div>${next ? iconBtn('nextflash', 'right', 'Next memory', '', 18, 'le-next') : ''}</section>`
    const controls = next
      ? iconBtn('prevflash', 'left', 'Previous memory', '', 15) +
        iconBtn('nextflash', 'right', 'Next memory', '', 15)
      : ''
    const more = x.people.length
      ? link('person', 'See memories with ' + x.people[0], x.people[0])
      : link('read', 'Revisit memory', x.id)
    return `<section class="le-flash"><div class="le-split"><div class="le-row le-rhead">${I('clock', 17)}Looking back</div><div class="le-when">${controls}</div></div>${art}<div class="le-caption"><div class="le-kicker">${esc(displayDate(x))}</div>${title}${more}</div></section>`
  }
  let filter = 'all'
  const filters = { all: 'All', event: 'Life Events', journal: 'Journal', favorites: 'Favorites' }
  let timelineDay
  function timeline() {
    timelineDay = today()
    const p = state.period,
      list = byPeriod(p).filter((x) => filter === 'all' ||
        (filter === 'favorites' ? x.fav : x.journal === (filter === 'journal')))
    const tabs = `<div class="le-filters" role="group" aria-label="Timeline entries">${Object.entries(filters)
      .map(([key, title]) => btn('filter', title, '', key, `aria-pressed="${key === filter}"`)).join('')}</div>`
    const browseTags = explorer && ['all','journal'].includes(filter)
      ? btn('tagExplorer','Tag Explorer' + I('right',14),'le-tag-review') : ''
    const missing = untagged().length
    const reviewTags = missing && ['all','journal'].includes(filter)
      ? btn('untagged', `Untagged (${missing}) · All years` + I('right', 14), 'le-tag-review', '',
          `aria-label="Untagged (${missing}) · All years — Review journal entries"`) : ''
    const resume = Object.entries(drafts).map(([key, draft]) => {
      if (key==='lifeAssessment') return link(key,'Continue life assessment','draft')
      if (key==='lifePlan') return link(key,'Continue priority plan')
      if (key.startsWith('dream:')) return link('drEdit','Continue dream · '+(draft.fields.title||'Untitled'),key.slice(6))
      if (key.startsWith('rh:')) return link('rhEdit','Continue draft · '+draft.fields.title,key.slice(3))
      if (key.startsWith('wb:')) return draft.fields.kind==='moment'&&!stories.some(s=>s.id===draft.fields.source)?'':link('wbEdit','Continue reflection · '+draft.fields.date,key.slice(3))
      if (key.startsWith('bk:')) return link('bkEdit','Continue book draft · '+(draft.fields.title||'Untitled'),key.slice(3))
      if (key.startsWith('ls:')) return link('lsEdit','Continue life story draft · '+draft.fields.date,key.slice(3))
      if (key.startsWith('rc:')) return link('rcEdit','Continue relationship draft · '+draft.fields.date,key.slice(3))
      if (key.startsWith('values:')) return link('pvEdit','Continue values draft · '+(draft.fields.title||draft.fields.date),key.slice(7))
      if (key.startsWith('focus:')) {
        const [,name,d]=key.split(':')
        return link('fwOpen','Continue '+({fwDay:'intentions',fwWeek:'weekly focus',fwEvening:'daily reflection'})[name]+' · '+d,name+':'+d)
      }
      if (key.startsWith('review:') && draft.reviewPeriod)
        return link('resumeReview', 'Continue ' + draft.reviewPeriod.kind.toLowerCase() + ' review · ' + draft.reviewPeriod.label, key)
      if (key === 'new') return link('write', 'Continue journal draft')
      if (get(draft.id)?.journal) return link('edit', 'Continue edit · ' + draft.fields.date + ' ' + draft.fields.entryTime, draft.id)
      return ''
    }).filter(Boolean)
    cover(periodChooser('period', months(), p, monthLabel, 'month'), totals(list), true)
    const show = list.map((x) => (meta.has(x.id) ? compact(x, true) : entry(x)))
    if (!show.length) show.push(`<div class="le-empty">No matching entries this month. ${link('compose', 'New entry')}</div>`)
    const tags=(['all','journal'].includes(filter)?btn('tagManager','Tag Manager'+I('right',14),'le-tag-review'):'')+browseTags+reviewTags
    const tray=(key,title,body)=>body?`<details data-group="${key}" ${state.groups?.[key]?'open':''}>
      <summary>${esc(title)}${I('down',14)}</summary>${body}</details>`:''
    const utilities=browser?tags+resume.join(''):`<div class="lc-timeline-tools">
      ${tray('tags','Tags',tags)}${tray('drafts','Continue Drafts ('+resume.length+')',resume.join(''))}</div>`
    const stream = (arr, first = true) => `<section aria-label="Memories" class="le-stream">${first ? tabs + utilities : ''}${arr.join('')}</section>`
    if (!browser && narrow.matches) return stream(show) + reflect(p)
    const flash = filter === 'all' ? flashcard(list) : ''
    if (narrow.matches) return stream(show.slice(0, 1)) + flash + stream(show.slice(1), false) + reflect(p)
    return `<div class="le-grid">${stream(show)}<aside class="le-rail">${flash}${reflect(p)}</aside></div>`
  }
  // Only the completed entry enters the replica. Each edit retains the original
  // values so resuming after sync uses the usual field-by-field conflict checks.
  let drafts = {}, draftKey, draftsReadable = true, pendingDraft = Promise.resolve(true)
  const draftLocation = browser ? 'in this tab' : 'on this device'
  const isJournalEditor = () => state.view === 'new' ? state.ref === 'journal'
    : state.view === 'edit' && get(state.ref)?.journal
  function loadDrafts() {
    try {
      const value = browser ? sessionStorage.getItem('life-journal-drafts') ?? '{}' : replica.drafts
      const parsed = JSON.parse(value === undefined ? '{}' : value)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
      for (const d of Object.values(parsed)) {
        if (!d?.fields || typeof d.id !== 'string' || !Array.isArray(d.areas) ||
            !Array.isArray(d.originalAreas)) throw new Error()
      }
      drafts = parsed
    } catch {
      draftsReadable = false
    }
  }
  function persistDrafts() {
    const value = JSON.stringify(drafts)
    const store = async () => {
      try {
        if (!draftsReadable) return false
        if (browser) {
          if (value === '{}') sessionStorage.removeItem('life-journal-drafts')
          else sessionStorage.setItem('life-journal-drafts', value)
          return true
        }
        return !!(await native({ op: 'drafts', value }))?.ok
      } catch {
        return false
      }
    }
    // Web storage is synchronous even during page exit. Serialize native writes.
    pendingDraft = browser ? store() : pendingDraft.then(store)
    return pendingDraft
  }
  function autosave() {
    if (!draftKey || saving) return
    drafts[draftKey] = editor.snapshot()
    const status = $('#le-draft-status')
    status.textContent = 'Saving draft…'
    const write = persistDrafts()
    write.then((ok) => {
      if (pendingDraft === write)
        status.textContent = ok ? 'Draft saved ' + draftLocation : 'Draft unavailable. Save before leaving.'
    })
  }
  async function clearDraft() {
    if (!draftKey || !drafts[draftKey]) return true
    const previous = drafts[draftKey]
    delete drafts[draftKey]
    if (!draftsReadable || await persistDrafts()) return true
    drafts[draftKey] = previous
    return false
  }
  async function leaveDraft(discard) {
    saving = true
    const form = $('#le-editor')
    form.inert = true
    try {
      const ok = discard ? await clearDraft() : await pendingDraft
      if (!ok) notify(discard ? 'Couldn’t clear the draft.' : 'Draft unavailable. Save or discard before leaving.')
      return ok
    } finally {
      saving = false
      form.inert = false
    }
  }
  function mountWritingPage() {
    const form = $('#le-editor'), options = $('.page-options')
    const box = form.querySelector('.le-note-editor, textarea[name=notes]:not([hidden])'), extras = $('.page-extras')
    const {date, entryTime, journalPlace} = form.elements
    const files = editor.files
    const back = $('.le-leading [data-do=back]'), done = $('.le-header-save')
    back.setAttribute('aria-label',back.textContent.trim())
    back.innerHTML = I('left',21)
    done.setAttribute('aria-label','Done')
    done.innerHTML = I('check',19) || '✓'
    const strip = $('.le-navtitle')
    const paths = {
      photo:'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M16 8a1 1 0 1 0 0 .1',
      camera:'M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
      audio:'M3 10v4m4-8v12m5-16v20m5-16v12m4-8v4',
      place:'M3 11 21 3l-8 18-2-8z',
      tags:'M3 3h9l10 10-9 9L3 12z M8 8h.1'
    }
    function tool(name,label,text) {
      return `<button type="button" data-page="${name}" aria-label="${label}" title="${label}">${text || `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`}</button>`
    }
    strip.innerHTML = (browser ? '' : tool('photo','Add photo') + tool('camera','Take photo') + tool('audio','Voice memo')) +
      tool('place','Location') + tool('tags','Tags and details')
    $('.le-leading').insertAdjacentHTML('beforeend',tool('date','Edit date and time','Date'))
    done.insertAdjacentHTML('beforebegin',tool('format','Formatting','Aa'))
    const button = name => $('[data-page="'+name+'"]')
    const pair = date.closest('.event-dates') || date.closest('.le-pair'), place = journalPlace.closest('label')
    const panel = document.createElement('div')
    panel.className = 'page-panel'
    form.prepend(panel)
    panel.append(pair,place)
    const bar = form.querySelector('.le-format')
    function refresh() {
      const day = new Date(date.value+'T12:00')
      button('date').textContent = isNaN(day) ? 'Set date' :
        day.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',...(day.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})})+(entryTime.value ? ' · '+entryTime.value : '')
      box.toggleAttribute('data-empty', !box.textContent.trim())
      button('place').classList.toggle('filled',!!journalPlace.value.trim())
      button('tags').classList.toggle('filled',!!form.elements.entryTags.value.trim())
    }
    form.addEventListener('input',refresh)
    refresh()
    const panels = {date:pair,place,tags:options}
    if (bar) panels.format = bar
    else button('format').hidden = true
    function show(name) {
      for (const [key,element] of Object.entries(panels)) {
        element.hidden = key !== name
        button(key).setAttribute('aria-expanded',String(!element.hidden))
      }
      if (name === 'tags') options.scrollIntoView({block:'start'})
      else scroller.scrollTop = 0
      if (name === 'place') journalPlace.focus()
    }
    show(!browser && bar ? 'format' : null)
    for (const [key,element] of Object.entries(panels)) {
      button(key).onmousedown = e => e.preventDefault()
      button(key).onclick = () => show(element.hidden ? key : null)
    }
    const reveal = message => {
      const warning = form.querySelector('.le-error')
      form.prepend(warning)
      if (/date|time/i.test(message)) return show('date')
      if (/life area|tag|person|people/i.test(message)) {
        show('tags')
        options.prepend(warning)
        return
      }
      if (!form.elements.title.value.trim()) return form.elements.title.focus()
      if (!date.value || (draftKey && !entryTime.value)) return show('date')
      if (!form.elements.entryTags.value.trim() || $('#le-person-query[aria-invalid=true]')) show('tags')
    }
    form.revealInvalid = reveal
    if (browser) return
    if (window.lifeMacPicker) box.closest('.le-field').before(extras)
    const previews = document.createElement('div')
    previews.className = 'page-previews'
    box.closest('.le-field').after(previews)
    function renderFiles() {
      const imported = editor.imported
      previews.innerHTML = mediaGrid({...editor.raw, journalPlace:'', appleResources:imported, journalFiles:files}, true)
      loadMedia(previews)
      for (const remove of previews.querySelectorAll('.le-unlink')) {
        remove.onclick = () => {
          const index = Number(remove.dataset.index)
          if (index < imported.length) imported.splice(index,1)
          else files.splice(index - imported.length,1)
          renderFiles()
          form.dispatchEvent(new Event('input',{bubbles:true}))
        }
      }
      extras.hidden = !files.length
      extras.textContent = files.length ? 'Attachments sync after saving.' : ''
    }
    renderFiles()
    const dialog = document.createElement('dialog')
    dialog.className = 'page-capture'
    dialog.innerHTML = '<strong></strong><p>Attachments sync after saving. Up to 12 MB each.</p><video muted playsinline autoplay hidden></video><p role="status"></p><button type="button" class="record" hidden></button><button type="button" class="choose">Choose file</button><button type="button" class="cancel">Cancel</button>'
    form.append(dialog)
    const video = dialog.querySelector('video'), status = dialog.querySelector('[role=status]')
    const record = dialog.querySelector('.record'), choose = dialog.querySelector('.choose')
    // Keep the input mounted while iOS Photos or Files covers the web view.
    const attachmentInput = document.createElement('input')
    attachmentInput.type = 'file'
    attachmentInput.hidden = true
    attachmentInput.oninput = event => event.stopPropagation()
    dialog.append(attachmentInput)
    let stream, recorder, generation = 0
    function stop() {
      generation++
      attachmentInput.onchange = null
      attachmentInput.value = ''
      if (recorder?.state === 'recording') recorder.stop()
      stream?.getTracks().forEach(track => track.stop())
      video.srcObject = stream = recorder = null
    }
    dialog.onclose = stop

    dialog.querySelector('.cancel').onclick = () => dialog.close()
    function finishAttachment(name,token) {
      if (!name || !dialog.open || token !== generation || !form.isConnected) return
      files.push(name)
      renderFiles()
      form.dispatchEvent(new Event('input',{bubbles:true}))
      dialog.close()
    }
    async function chooseMacFile(audio,token) {
      choose.disabled = record.disabled = true
      status.textContent = ''
      try {
        const result = await native({op:'pickAttachment',audio})
        if (!dialog.open || token !== generation || result.cancelled) return
        if (result.error === 'size') status.textContent = 'Choose a nonempty file up to 12 MB.'
        else if (result.error === 'format') status.textContent = audio ? 'Choose M4A, WAV or MP3.' : 'Choose JPEG, PNG, HEIC or GIF.'
        else if (result.name) finishAttachment(result.name,token)
        else throw new Error('Missing attachment')
      } catch { status.textContent = 'Could not add this file. Try another.' }
      finally { choose.disabled = record.disabled = false }
    }
    async function attach(blob,ext,token) {
      if (!dialog.open || token !== generation) return
      if (!blob?.size || blob.size > 12*1024*1024) { status.textContent = 'Choose a nonempty file up to 12 MB.'; return }
      try {
        choose.disabled = record.disabled = true
        status.textContent = 'Adding…'
        const data = await new Promise((resolve,reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.onerror = reject
          reader.readAsDataURL(blob)
        })
        if (!dialog.open || token !== generation) return
        const name = await native({op:'journalAttachment',data,ext})
        finishAttachment(name,token)
      } catch { status.textContent = 'Could not add this file. Try another.' }
      finally { choose.disabled = record.disabled = false }
    }
    for (const mode of ['photo','camera','audio']) button(mode).onclick = () => {
      const audio = mode === 'audio'
      const token = ++generation
      dialog.querySelector('strong').textContent = button(mode).title
      status.textContent = ''
      video.hidden = true
      record.hidden = mode === 'photo' || !navigator.mediaDevices?.getUserMedia
      record.textContent = audio ? 'Start recording' : 'Open camera'
      choose.hidden = false
      const input = attachmentInput
      input.accept = audio ? '.m4a,.wav,.mp3' : 'image/*'
      if (mode === 'camera') input.setAttribute('capture','environment')
      else input.removeAttribute('capture')
      choose.textContent = audio ? 'Choose audio' : 'Choose picture'
      choose.onclick = () => {
        if (window.lifeMacPicker) return chooseMacFile(audio,token)
        input.value = ''
        input.onchange = event => {
          event.stopPropagation()
          const file = input.files[0]
          if (!file) return
          const ext = file.name.split('.').pop().toLowerCase().replace(/^jpg$/,'jpeg')
          if (!(audio ? ['m4a','wav','mp3'] : ['jpeg','png','gif','heic']).includes(ext)) {
            status.textContent = audio ? 'Choose M4A, WAV or MP3.' : 'Choose JPEG, PNG, HEIC or GIF.'
            return
          }
          attach(file,ext,token)
        }
        input.click()
      }
      record.onclick = async () => {
        if (recorder) { recorder.stop(); record.hidden = true; return }
        if (stream) {
          if (!video.videoWidth) return
          const canvas = document.createElement('canvas')
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
          canvas.getContext('2d').drawImage(video,0,0)
          canvas.toBlob(blob=>attach(blob,'jpeg',token),'image/jpeg',0.9)
          return
        }
        try {
          record.disabled = true
          const source = await navigator.mediaDevices.getUserMedia(audio ? {audio:true} : {video:{facingMode:'environment'}})
          if (!dialog.open || token !== generation) return source.getTracks().forEach(track=>track.stop())
          stream = source
          if (audio) {
            const chunks = []
            recorder = new MediaRecorder(stream,{mimeType:'audio/mp4'})
            recorder.ondataavailable = e => chunks.push(e.data)
            recorder.onstop = () => {
              source.getTracks().forEach(track=>track.stop())
              attach(new Blob(chunks,{type:'audio/mp4'}),'m4a',token)
            }
            recorder.start()
            const current = recorder
            setTimeout(() => { if (current.state === 'recording') current.stop() }, 300000)
            record.textContent = 'Stop and attach'
            status.textContent = 'Recording… Up to 5 minutes.'
          } else {
            video.hidden = false
            video.srcObject = source
            record.textContent = 'Take photo'
          }
          choose.hidden = true
        } catch {
          stream?.getTracks().forEach(track=>track.stop())
          stream = recorder = null
          status.textContent = 'Capture unavailable. Check permissions or choose a file.'
        } finally { record.disabled = false }
      }
      dialog.showModal()
    }
  }

  function create() {
    const mode = state.view
    const item = ['edit', 'lesson'].includes(mode) ? get(state.ref) : undefined
    const journal = isJournalEditor()
    if (journal) draftKey = item ? 'edit:' + item.id : state.seed?.reviewPeriod ? reviewKey(state.seed.reviewPeriod) : 'new'
    const draft = draftKey && drafts[draftKey]
    if (draft) {
      for (const name of [...draft.originalAreas, ...draft.areas])
        if (!areas.includes(name)) areas.push(name)
    }
    selected = item ? [...item.manualTags] : !journal && state.view === 'new' && state.ref !== '' ? [Number(state.ref)] : []
    const period = mode === 'reflect' ? state.ref : state.period
    editor = window.JournalEditor({
      decorateArea(element, caption, name) {
        const id = areas.indexOf(name)
        element.setAttribute('style', badgePaint(id))
        caption.insertAdjacentHTML('afterbegin', areaIcon(id))
      },
      esc,
      btn,
      cover,
      areas,
      selected,
      tagAreas,
      story: item,
      period,
      text: reflections[period],
      today: today(),
      journal, draft, draftLocation, seed: state.seed,
      candidates: stories.filter(x => x !== item),
      reflectionQuestions, reviewKinds, reviewEntries, quarterSnapshot,
      mode,
    })
    return editor.html
  }
  function refForm() {
    return create()
  }
  let snapshot
  if (!browser) replica.onVerified = async () => {
    snapshot = null
    try {
      const result = await native({ op: 'dashboard' })
      if (result?.status === 200 && result.value?.rows)
        snapshot = { ...result.value, fetched: Date.now() }
    } catch { /* Metadata outages must never interrupt journal sync. */ }
  }
  function dashboard(verified) {
    const d = snapshot
    const age = d ? (Date.now() - d.fetched) / 1000 : Infinity
    let matched = d?.server === replica.cache.revision
    let waiting = replica.cache.pending.length > 0 || replica.cache.revision < d?.server
    let fresh = !!verified && age >= 0 && age < 120 && navigator.onLine !== false
    const time = t => t ? esc(new Date(t * 1000).toLocaleString()) : 'Unknown'
    const devices = ['mac', 'iphone'].map(key => {
      const row = d?.rows[key]
      const behind = row && row.revision < d.server
      const confirmed = row?.clean === true && row.success > 0 &&
        row.success === row.checked && row.revision === d.server
      const recent = confirmed && row.checked <= d.now && d.now - row.checked + age < 120
      if (behind || row?.clean === false) waiting = true
      if (!confirmed) matched = false
      if (!recent) fresh = false
      const state = !row ? 'Unknown' : behind ? 'Behind' : !row.clean ? 'Pending changes' :
        !confirmed ? 'Unverified' : recent ? 'Confirmed' : 'Last confirmed'
      return `<h3>${key === 'mac' ? 'Mac' : 'iPhone'} · ${esc(row?.revision ?? '—')} · ${state}</h3>
        <p>Last successful sync · ${time(row?.success)}<br>Silent push received · ${time(row?.received)}</p>`
    }).join('')
    const status = waiting ? '<strong style="color:#956000">● Awaiting synchronization</strong>' :
      !matched ? '<strong>Confirmation unavailable</strong>' :
      fresh ? '<strong style="color:#197447">✓ Fully synchronized</strong>' :
      '<strong style="color:#656565">○ Last confirmed synchronized</strong>'
    const detail = waiting ? 'A revision is behind or changes are waiting to upload.' :
      !matched ? 'Sync now to check both devices.' :
      'Both devices confirmed this revision by ' + time(Math.max(d.rows.mac.success, d.rows.iphone.success)) +
        (fresh ? '.' : '. Newer offline edits may still be waiting.')
    return `<section class="le-block"><h2>Sync Dashboard</h2>
      ${status}<p>${detail}</p>
      <p>Server revision ${esc(d?.server ?? '—')} · Checked ${time(d?.now)}</p>${devices}</section>`
  }
  function syncView() {
    const { data, conflicts } = replica.view,
      cache = replica.cache
    conflictSnapshot = conflicts
    const verified = replica.mode === 'Up to date' && !cache.pending.length &&
      replica.serverRevision === cache.revision && replica.lastSync
    cover('Journal sync', verified ? 'Local copy up to date' :
      cache.pending.length && replica.mode === 'Up to date' ? 'Changes pending' : replica.mode)
    const receipt = replica.background
    const status = browser ? '' : `<p>Local revision ${cache.revision} · Last server revision ${replica.serverRevision ?? 'Unknown'}</p>
      <p>Pending uploads ${cache.pending.length} · Pending downloads ${verified ? '0 at last check' : 'Checking on next sync'}</p>
      <p>Background sync · ${replica.paired ? 'Automatic when available' : 'Connect device first'}</p>
      ${receipt?.time ? `<p>Last background check · ${esc(new Date(receipt.time).toLocaleString())} · Revision ${esc(receipt.revision)}</p>` : ''}`
    const summary = cache.revision
      ? `<section class="le-block"><h2>${memories(stories.length)}</h2><p>${data.events.filter((x) => Journal.hidden(x, data) && !x.archived).length} hidden · ${data.events.filter((x) => x.archived).length} archived · Revision ${cache.revision}</p><p>${num(cache.pending.length, 'change')} waiting to sync</p></section>`
      : ''
    const when = replica.lastSync ? 'Last synced ' + new Date(replica.lastSync).toLocaleString() : ''
    const recoverable = data.events.filter((e) => e.archived && !e.duplicateOf && !Journal.hidden(e, data))
    const days = (e) => Math.ceil(30 - (Date.now() - Date.parse(e.deletedAt)) / 86400000)
    const recent = recoverable.filter((e) => days(e) > 0)
    const archived = recoverable.filter((e) => !(days(e) > 0))
    const trash = recent.length ? `<details class="le-cue"><summary>Recently deleted (${recent.length})</summary>
      <p class="le-mini">After 30 days, these entries move to Archived memories.</p>
      ${recent.map(e => `<div class="le-recent"><div>${esc(e.date)} · ${esc(e.title || e.notes?.slice(0, 80) || e.area)}
      <p class="le-mini">${num(days(e), 'day')} until archived</p></div>${btn('restore', 'Restore', 'le-ghost', e.id)}</div>`).join('')}</details>` : ''
    const restore = archived.length
      ? `<details class="le-cue"><summary>Archived memories (${archived.length})</summary>${archived.map((e) => `<div class="le-split le-cue"><span>${esc(e.date.slice(0, 4))} · ${esc(e.title || e.notes?.slice(0, 60) || e.area)}</span>${btn('restore', 'Restore', 'le-ghost', e.id)}</div>`).join('')}</details>`
      : ''
    const value = (x) =>
      esc(x == null || x === '' ? 'Empty' : typeof x === 'object' ? JSON.stringify(x) : String(x))
    const pendingSummary = record => {
      const rows = record.level
        ? [['Review', record.level+' · '+record.date],['Life satisfaction',record.overall+'/10'],
          ...LifeAssessment.areas.map(a=>[a.name,record.scores[a.id]===null?'N/A':record.scores[a.id]+'/10'])]
        : [['Dimension',record.dimension],['Year',record.annual],['Quarter',record.quarter],
          ['Month',record.month],['Due',record.due],['Week',record.week],['Action',record.task],['Date',record.date]]
      return rows.filter(([,v])=>v).map(([k,v])=>'<p><strong>'+esc(k)+'</strong> · '+esc(v)+'</p>').join('')
    }
    const review = conflicts
      .map(
        (c, i) => c.goalLinkError?
          '<section class="le-saved"><h3>'+esc(c.mine?.title || 'Goal link')+'</h3><p>'+esc(c.goalLinkError)+'</p>'+
          '<details><summary>Review my pending edit</summary><blockquote>'+value(c.mine)+'</blockquote></details>'+
          btn('theirs','Discard pending edit','le-ghost',i)+'</section>':
          replica.cache.pending[c.index]?.type==='deleteGoal'?
          '<section class="le-saved"><h3>'+esc(c.other.title)+'</h3><p>This goal changed on another device. It was kept. Review the updated goal before deleting it again.</p>'+
          btn('theirs','Keep updated goal','le-ghost',i)+'</section>':
          replica.cache.pending[c.index]?.type==='goal' && c.field==='id'?
          '<section class="le-saved"><h3>'+esc(c.mine.title)+'</h3><p>This goal was deleted on another device. Copy any edits you want to keep before discarding them.</p>'+
          '<details><summary>Review my pending edit</summary><blockquote>'+value(c.mine)+'</blockquote></details>'+
          btn('theirs','Discard pending edit','le-ghost',i)+'</section>':
          ['compassPlan','lifeAssessment'].includes(replica.cache.pending[c.index]?.type)?
          '<section class="le-saved"><h3>'+(replica.cache.pending[c.index].type==='compassPlan'?'My priorities':'Life Assessment')+'</h3>'+
          '<p>Another device saved a change first. Using the synced version discards this pending edit.</p>'+
          '<details><summary>Review my pending edit</summary>'+pendingSummary(c.mine)+'</details>'+
          btn('theirs','Use synced version','le-ghost',i)+'</section>':
          replica.cache.pending[c.index]?.type==='financialPlan'?
          '<section class="le-saved"><h3>Private financial record</h3><p>Conflicting versions · Contents hidden</p>'+btn('mine','Use mine','le-go',i)+btn('theirs','Use synced version','le-ghost',i)+'</section>':
          `<section class="le-saved"><h3>${esc(c.mine?.title || get(c.id)?.title || c.id)} · ${['book','reading'].includes(replica.cache.pending[c.index]?.type) ? 'My Bookshelf' : replica.cache.pending[c.index]?.type === 'legacy' ? 'Life Story' : replica.cache.pending[c.index]?.type === 'relationship' ? 'Relationships' : replica.cache.pending[c.index]?.type === 'values' ? 'Values & Principles' : replica.cache.pending[c.index]?.type === 'focus' ? 'Daily or weekly plan' : replica.cache.pending[c.index]?.type === 'dashboardSetting' ? 'Dashboard' : replica.cache.pending[c.index]?.type === 'priorities' ? 'Targets' : replica.cache.pending[c.index]?.type === 'commitment' ? 'Commitment' : replica.cache.pending[c.index]?.type === 'goal' ? 'Life Vision &amp; Goals' : esc(c.field || 'Reflection')}</h3><p>This device</p><blockquote>${value(c.mine)}</blockquote><p>Synced version</p><blockquote>${value(c.other)}</blockquote><div class="le-row">${c.field === 'id' ? '' : btn('mine', 'Use mine', 'le-go', i)}${btn('theirs', 'Use synced version', 'le-ghost', i)}</div></section>`,
      )
      .join('')
    return `<div class="le-length le-sync">${browser ? '' : dashboard(verified)}${summary}${status}<p>${esc(when)}</p>
 <div class="le-row">${!replica.paired && replica.ready ? btn('pair', 'Connect device', 'le-go') : ''}${btn('retry', I('sync') + 'Sync now', 'le-ghost')}</div>
 ${review}${recovery.controls()}${trash}${restore}<p class="le-mini">Your iPhone, Mac and paired Personal website use the same private journal. ${browser ? 'This browser needs a connection to save changes.' : 'Changes save on this device first.'}</p>
 ${browser ? '<button type="button" class="le-ghost" id="web-signout">Disconnect browser</button>' : ''}</div>`
  }
  function banner() {
    const el = $('#le-banner')
    if (!replica.cache.revision || state.view === 'sync') {
      el.innerHTML = ''
      return
    }
    const pending = replica.cache.pending.length
    const trouble = !['Up to date', 'Syncing…', 'Checking for changes'].includes(replica.mode)
    const message = replica.view.conflicts.length
      ? 'Review overlapping edits'
      : trouble
        ? replica.mode
        : pending
          ? 'Saved on this device'
          : ''
    el.innerHTML = message ? btn('sync', esc(message) + I('right', 14), 'le-link') : ''
  }
  function updated() {
    if (!replica.ready) {
      main.innerHTML = `<div class="le-length"><h2>Couldn’t open your journal</h2><p>Unlock this device and try again. Your saved entries have not been changed.</p>${btn('retry', 'Try again', 'le-go')}</div>`
      return
    }
    // Refresh only the captions during sync so the live draft and caret survive.
    if (editor && renderedCache !== replica.cache) {
      const data = replica.view.data
      explorerLabels = window.circleLabels(data)
      if (!browser) circleLabels = explorerLabels
      for (const el of main.querySelectorAll('[data-profile-name]')) {
        const name = el.dataset.profileName
        el.textContent = PeopleMerge.resolve(data,name)
      }
    }
    if (saving || editor || ['lifeAssessment','lifePlan','lsEditor','bkBuilder','haEditor','fiEditor','xpEditor','drEditor','rhEditor','wbEditor','ttPlan','ttMap'].includes(state.view)) return
    if (state.view === 'merge' && renderedCache !== replica.cache && $('#lm-confirm'))
      state.mergeMessage = 'Your journal changed. Review the latest memories before confirming again.'
    if (renderedCache !== replica.cache || state.view === 'sync' || !replica.cache.revision) {
      const before = scroller.scrollTop
      const focused = $('#le-query') === document.activeElement
      const caret = focused ? $('#le-query').selectionStart : null
      rebuild()
      if (firstLoad && replica.cache.revision) {
        firstLoad = false
        if (browser && location.hash === '#merge-people') {
          home('people')
          change('merge')
          window.history.replaceState(null, '', location.pathname + location.search)
        } else home('timeline')
      }
      render(before)
      if (focused && $('#le-query')) {
        $('#le-query').focus({ preventScroll: true })
        $('#le-query').setSelectionRange(caret, caret)
      }
    } else banner()
  }
  function render(offset = 0) {
    if (renderedCache !== replica.cache) rebuild()
    if (!months().includes(state.period))
      state.period = months().find((p) => p.startsWith(state.year)) || months()[0]
    if (!years().includes(state.year)) state.year = state.period.slice(0, 4)
    const hasData = !!replica.cache.revision
    const v = hasData ? state.view : 'sync'
    if (v === 'person' && !byPerson(state.ref).length) {
      state.ref = PeopleMerge.resolve(replica.cache.data, state.ref)
      if (!byPerson(state.ref).length) {
        home('people')
        return render()
      }
    }
    if ((v === 'read' || v === 'entryHistory') && !get(state.ref)) {
      home('timeline')
      return render()
    }
    editor = null
    draftKey = null
    app.removeAttribute("data-page-editor")
    phoneChrome(v)
    app.toggleAttribute('data-start', !hasData)
    const nav = $('nav')
    if (narrow.matches) app.insertBefore(nav, $('.le-safe'))
    else {
      $('.le-top').insertBefore(nav, $('.le-tools'))
      const tabs = Object.entries(browser ? navs : primaryTabs)
        .map(([id, name]) => btn(id, name, '', '', state.tab === id ? 'aria-current="page"' : ''))
      if (!browser) tabs.splice(2, 0, iconBtn('compose','plus','New entry','',20,'le-add'))
      nav.innerHTML = tabs.join('')
      if (browser && !app.hasAttribute('data-child'))
        $('.le-tools').insertAdjacentHTML('beforeend', btn('compose', I('plus', 18) + 'New entry', 'le-go'))
    }
    relatedValues=null
    relatedWork=null
    main.innerHTML = renderers[v]()
    if (v==='lifeAssessment'||v==='lifePlan') mountCompass()
    mountMap(main)
    void loadMedia(main)
    if(v.startsWith("bk")||v==="bookshelf"||v==="dashboard") bookshelf().mount(main)
    if(v.startsWith('fw')) lifeFocus().restore()
    recovery.mount()
    editor?.mount(personIndex, replica.cache.data.peopleAliases, name => PeopleMerge.resolve(replica.cache.data, name))
    mountTagSuggestions()
    if (editor && $('.page-options')) {
      if (!state.direct) $('#le-editor [name=title]').focus({preventScroll:true})
      app.setAttribute('data-page-editor','')
      mountWritingPage()
    }
    if (v === 'planEditor' || v === 'goalEditor') {
      const links = $('#le-plan-links')
      links.ontoggle = () => { if (links.isConnected) state.sourcesOpen = links.open }
    }
    if (state.direct && editor) {
      const direct = state.direct
      $('#le-editor').addEventListener('input', () => { direct.changed = true })
    }
    if (draftKey) {
      $('#le-editor').addEventListener('input', autosave)
      if (!draftsReadable) $('#le-draft-status').textContent = 'Draft unavailable. Save before leaving.'


    }
    if (v === 'merge')
      window.JournalMergeView({
        root: $('#le-merge'),
        state,
        data: replica.view.data,
        revision: replica.cache.revision,
        people: personIndex,
        matches: state.rename ? null : matches(),
        markPair,
        displayDate,
        byPerson,
        get,
        esc,
        icon: I,
        confirm: confirmMerge,
        scrollTop: () => {
          scroller.scrollTop = 0
        },
      })
    banner()
    if (v === 'search') results()
    scroller.scrollTop = offset
    if (editor && state.direct) focusDirect(state.direct)
    requestAnimationFrame(landscape)
  }

  async function save() {
    if (!editor || saving) return
    let op
    try {
      op = editor.save()
    } catch (error) {
      const warning = $('.le-error')
      warning.textContent = error.message
      $('#le-editor').revealInvalid?.(error.message)
      const invalid = $('#le-person-query[aria-invalid="true"]')
      ;(invalid || warning).scrollIntoView({ block: 'center' })
      return
    }
    if (!op) {
      if (draftKey && !await leaveDraft(true)) return
      undo()
      render(state.offset)
      return
    }
    if (op.type !== 'reflection' && Journal.hidden({ ...get(op.id)?.raw, ...op.fields }, replica.view.data)) {
      notify('This topic is hidden. Choose another topic to keep the memory visible.')
      return
    }
    return commitEditor(op)
  }

  function confirmDeletion(title, message, label, accept) {
    const dialog = document.createElement('dialog')
    dialog.className = 'le-delete-dialog'
    dialog.setAttribute('aria-labelledby', 'le-delete-title')
    dialog.setAttribute('aria-describedby', 'le-delete-message')
    dialog.innerHTML = '<strong id="le-delete-title">Delete “' + esc(title) + '”?</strong>' +
      '<p id="le-delete-message">' + esc(message) + '</p>' +
      '<button type="button" class="le-header-link" autofocus>Cancel</button>' +
      '<button type="button" class="le-header-link le-delete">' + esc(label) + '</button>'
    dialog.onclose = () => dialog.remove()
    dialog.querySelector('button').onclick = () => dialog.close()
    dialog.lastElementChild.onclick = () => {
      dialog.close()
      return accept()
    }
    app.append(dialog)
    dialog.showModal()
  }

  function askDeleteGoal(id) {
    const before = goals()[id]
    if (state.view !== 'vision' || !before || !/^goal-[a-f0-9]+$/.test(id)) return
    const hasChildren = () => goalIds().some(key=>goals()[key].parentGoal===id)
    const blocked = 'Move or unlink the supporting goals before deleting this goal.'
    if (hasChildren()) return notify(blocked)
    const current = state
    confirmDeletion(before.title,
      'This deletes the goal, its milestones and its history on all synced devices. Linked commitments and memories stay. You can’t undo this.',
      'Delete goal', async () => {
        if (saving || current !== state) return
        if (hasChildren()) return notify(blocked)
        if (!Journal.equal(goals()[id],before)) return notify('This goal changed. Review it before deleting.')
        if (replica.view.conflicts.some(c=>c.id===id)) return notify('Resolve this goal’s sync conflict first.')
        const offset = state.focusId ? 0 : scroller.scrollTop
        const saved = await savePlanEdit({type:'deleteGoal',id,before})
        // During the save, updated() deferred any concurrent rename received by the browser.
        if (browser && goals()[id] && renderedCache !== replica.cache) render(offset)
        if (!saved) return
        if (goals()[id]) return notify('This goal changed. Review it in Journal sync.')
        delete state.focusId
        render(offset)
        notify('Goal deleted')
      })
  }

  function askDelete() {
    const item = get(state.ref)
    const reading = state.view === 'read'
    if (!item || (reading ? item.raw.decision : state.view !== 'edit' || !item.journal || !editor)) return
    const message = (reading ? '' : 'Unsaved edits will be discarded. ') + 'You can restore this entry from Recently deleted in Journal sync for 30 days.'
    confirmDeletion(item.raw.title || item.title, message, 'Delete entry', () => {
      const current = get(item.id)
      if (saving || state.ref !== item.id || !current) return
      if (reading) {
        if (state.view === 'read') run('trash', item.id)
        return
      }
      if (!editor || !current.journal) return
      return commitEditor(Journal.patch(current.raw, { archived: true, deletedAt: new Date().toISOString() }), true)
    })
  }

  async function commitEditor(op, deleting = false) {
    saving = true
    let cleared
    const form = $('#le-editor')
    form.inert = true
    try {
      await replica.enqueue(op)
      cleared = await clearDraft()
    } catch {
      if (browser) browser.showFailure()
      else notify('Couldn’t save on this device. Your draft is still open.')
      return
    } finally {
      saving = false
      form.inert = false
    }
    rebuild()
    if (deleting) home('timeline')
    else if (op.type === 'create' && get(op.id)) {
      home('timeline')
      if (filter === 'favorites' || (filter !== 'all' && get(op.id).journal !== (filter === 'journal'))) filter = 'all'
      jump('period', get(op.id).period)
      change('read', op.id)
    } else undo()
    render(state.offset)
    notify(deleting ? (cleared ? 'Moved to Recently deleted' : 'Entry deleted, but couldn’t clear the local draft.') : !cleared ? 'Saved, but couldn’t clear the local draft.' : browser ? 'Journal updated' : 'Saved on this device')
    if (!browser) replica.sync()
  }
  async function act(action, value = '') {
    if (saving) return
    if (action === 'retry') {
      notify('Checking for changes…')
      await replica.sync()
      return
    }
    if (action === 'pair') {
      const reply = await native({ op: 'pair' })
      if (reply.paired) await replica.sync()
      return
    }
    if (!replica.cache.revision) return
    let offset = 0
    if (action === 'askDelete') return askDelete()
    if (editor && !['back', 'save', 'discard'].includes(action)) return
    if (action === 'tagExplorer' && explorer) {
      change(action)
      state.explore = explorer.initial()
      return render()
    }
    if (state.view==='tagExplorer' && action.startsWith('te')) {
      explorer.act(state.explore,action,value)
      return render(action==='teMore'?scroller.scrollTop:0)
    }
    if (action === 'tagManager') {
      manager().reset()
      change(action)
      return render()
    }
    if (action==='back' && state.view==='untagged' && tagManager?.reviewing())
      return manager().act('tmCancel')
    if (action==='untagged' && !browser) manager().reset()
    if (action.startsWith('tm') && ['tagManager','untagged'].includes(state.view)) return manager().act(action,value)
    if(!browser&&/^ha[A-Z]/.test(action))return health().act(action,value)
    if(!browser&&/^fi[A-Z]/.test(action))return freedom().act(action,value)
    if(/^xp[A-Z]/.test(action))return experiments().act(action,value)
    if(/^dr[A-Z]/.test(action))return dreams().act(action,value)
    if(action.startsWith('rh'))return rhythmAction(action,value)
    if(action.startsWith('tt'))return timeAction(action,value)
    if(action.startsWith('wb')) return wellAction(action,value)
    if(action.startsWith('bp')) return bookshelf().printBook().act(action,value)
    if(action.startsWith('bk')) return bookshelf().act(action,value)
    if(action.startsWith('ls')) return legacy().act(action,value)
    if(action.startsWith('rc')) return relationships().act(action,value)
    if(action.startsWith('pv')) return lifeValues().act(action,value)
    if(action.startsWith('fw')) return lifeFocus().act(action,value)
    if (action==='people' && state.view==='allTools') change('people')
    else if (Object.hasOwn(navs, action)) home(action)
    else
      switch (action) {
        case 'lifeAssessment':
        case 'lifePlan':
          change(action,value)
          break
        case 'filter':
          filter = value
          break
        case 'compose':
          change('compose')
          break
        case 'growthOpen':
          if (!Object.hasOwn(PersonalGrowth.sections,value)) return
          change('growthSection',value)
          state.unit=value==='balance'?'Yearly':'Quarterly'
          break
        case 'growthPick':
          state.unit=value.split(':')[1]
          break
        case 'growthReset':
          delete state.compare
          delete state.range
          break
        case 'growthMore':
          state.limit=(state.limit||(state.ref==='timeline'?50:40))+50
          offset=scroller.scrollTop
          break
        case 'growthApply': {
          const form=new FormData($('#pg-range'))
          const compare=state.ref==='compare'
          const ranges=(compare?['then','now']:['range']).map(k=>({start:form.get(k+'Start'),end:form.get(k+'End')}))
          const fail=text=>$('#pg-range .le-error').textContent=text
          if(ranges.some(r=>!Journal.validDate(r.start)||!Journal.validDate(r.end)||r.start>r.end||r.end>today()))
            return fail('Choose valid dates in order through today.')
          if(compare) {
            if(Journal.equal(...ranges)) return fail('Choose two different periods.')
            state.compare=ranges
          } else state.range=ranges[0]
          break
        }
        case 'growthJournal': {
          if(drafts.new||!draftsReadable) return notify('Check your existing journal draft first.')
          const title=state.comparisonTitle
          change('new','journal')
          state.seed={title,notes:PersonalGrowth.prompts.join('\n\n')}
          render()
          autosave()
          return
        }
        case 'growthMark': {
          const x=get(value)
          if(!x||!await savePlanEdit(Journal.patch(x.raw,{growthMilestone:!x.raw.growthMilestone}))) return
          offset=scroller.scrollTop
          break
        }
        case 'growthLesson': {
          const x=get(value)
          if(!x?.lesson.trim()) return
          change('growthLesson',value)
          state.original=x.raw
          const a=x.raw.lessonApplication
          state.application={status:a?.status||'Recognized',theme:a?.theme||'',note:a?.note||'',evidence:[...(a?.evidence||[])]}
          break
        }
        case 'growthSave': {
          const raw=get(state.ref)?.raw
          const before=state.original.lessonApplication
          if(!raw||raw.lesson!==state.original.lesson||!Journal.equal(raw.lessonApplication,before))
            return notify('This lesson changed. Reopen it before editing.')
          const fields=readApplication()
          if(!PersonalGrowth.stages.includes(fields.status)) return
          const {history=[],date,...old}=before||{}
          if(!Journal.equal(old,fields)) {
            const next={...fields,date:today(),history:before?[{...old,date},...history]:[]}
            if(!await savePlanEdit(Journal.patch(state.original,{lessonApplication:next}))) return
          }
          undo()
          break
        }
        case 'dashOpen':
          change('dashSection',value)
          break
        case 'dashRange':
          state.window = ['30','90'].includes(value)?Number(value):value
          break
        case 'dashReview': {
          const [kind,anchor] = value.split(':')
          if (!reviewKinds.includes(kind) || !Journal.validDate(anchor)) return
          change('guide',kind)
          state.anchor = anchor
          break
        }
        case 'focusEdit':
          state.editFocus = {...state.currentFocus,items:[...state.currentFocus.items]}
          break
        case 'focusCancel':
          delete state.editFocus
          break
        case 'focusSave': {
          const {key,before} = state.editFocus
          if (key!=='focus:'+quarterPeriod(today()).start) return notify('The quarter has changed. Reopen priorities.')
          const items = new FormData($('#lc-focus')).getAll('priority').map(x=>x.trim()).filter(Boolean)
          const history = before?[{date:before.date,items:before.items},...before.history]:[]
          const value = {date:today(),items,history}
          if (!await savePlanEdit({type:'dashboardSetting',id:key,before,value})) return
          delete state.editFocus
          break
        }
        case 'dashRestore':
        case 'dashDefer': {
          const id = 'defer:'+value
          const before = replica.view.data.dashboardSettings?.[id] ?? null
          const until = action==='dashRestore'?'':new Date(Date.parse(today())+7*86400000).toISOString().slice(0,10)
          if (!await savePlanEdit({type:'dashboardSetting',id,before,value:{until}})) return
          offset = scroller.scrollTop
          break
        }
        case 'guide': {
          const now = today()
          const anchor = state.anchor || (state.year === now.slice(0, 4) ? now :
            (stories.find(x => !meta.has(x.id) && x.period.startsWith(state.year))?.date || state.year + '-01-01'))
          if (state.view !== 'guide') change('guide', value)
          delete state.otherDate
          state.ref = value
          state.anchor = anchor
          break
        }
        case 'shiftReview': {
          const date = adjacentReview(reviewPeriod(state.ref, state.anchor), Number(value))
          if (date) state.anchor = date
          delete state.otherDate
          break
        }
        case 'compareReviews':
          state.comparing = !state.comparing
          break
        case 'resumeReview':
        case 'begin': {
          const period = action === 'begin' ? reviewPeriod(state.ref, state.anchor) : drafts[value]?.reviewPeriod
          if (!period || !reviewKinds.includes(period.kind)) return
          change('new', 'journal')
          state.seed = { reviewPeriod: period, promptIndex: value === '' || action === 'resumeReview' ? undefined : Number(value) }
          break
        }
        case 'respond': {
          if (drafts.new) return notify('Finish or discard your current journal draft first.')
          const seed = { linkedIds: [value] }
          change('new', 'journal')
          state.seed = seed
          render()
          autosave()
          return
        }
        case 'write':
          if (state.view === 'compose') undo()
          change('new', 'journal')
          break
        case 'discard':
          if (!await leaveDraft(true)) return
          undo()
          break
        case 'back':
          if (state.direct?.changed) return save()
          if (draftKey && drafts[draftKey] && !await leaveDraft(false)) return
          undo()
          offset = state.offset || 0
          break
        case 'save':
          return save()
        case 'earlier':
        case 'later': {
          const items = value === 'period' ? months() : years()
          const next = items[items.indexOf(state[value]) + (action === 'earlier' ? 1 : -1)]
          if (next) jump(value, next)
          state.flash = 0
          break
        }
        case 'prevflash':
        case 'nextflash':
          state.flash = (state.flash + (action === 'prevflash' ? -1 : 1) + archive.length) % archive.length
          offset = scroller.scrollTop
          break
        case 'searchScope':
        case 'removeFilter':
        case 'clearFilters':
        case 'searchExact':
          if (action === 'searchScope') scope = value
          if (action === 'removeFilter') memoryFilters.delete(value)
          if (action === 'clearFilters') memoryFilters.clear()
          if (action === 'searchExact') setFilter(value, true)
          search = memoryFilters.get(scope)?.text || ''
          state.limit = 5
          render()
          if (action === 'searchScope') $('#le-query').select()
          return
        case 'search':
        case 'marks':
          scope = 'All'
          memoryFilters.clear()
          search = ''
          flagged = action === 'marks'
          change('search', value)
          render()
          if (!flagged) $('#le-query').focus()
          return
        case 'more':
          state.limit = (state.limit || 5) + 25
          results()
          return
        case 'trash':
        case 'archive':
        case 'restore': {
          const raw = replica.view.data.events.find((e) => e.id === value)
          if (!raw || raw.duplicateOf) return
          const archived = action !== 'restore'
          const changes = { archived }
          if (action === 'trash') changes.deletedAt = new Date().toISOString()
          else if (raw.deletedAt) changes.deletedAt = null
          await replica.enqueue(Journal.patch(raw, changes))
          notify(action === 'trash' ? 'Moved to Recently deleted' :
            archived ? 'Archived · Restore in Journal sync' : 'Memory restored')
          if (!browser) replica.sync()
          return
        }
        case 'decide':
          change('new')
          state.seed={decision:true}
          break
        case "heat":
          state.heat=value
          state.heatYear=value.slice(0,4)
          break
        case 'balanceUnit':
          state.days=value
          state.anchor=today()
          break
        case 'balanceShift': {
          const anchor=adjacentReview(reviewPeriod(state.days,state.anchor),Number(value))
          if(anchor&&anchor<=today()) state.anchor=anchor
          break
        }
        case 'balanceDays':
          state.anchor=today()
          if (![30,90,365].includes(Number(value))) return
          state.days = Number(value)
          break
        case 'balanceGaps':
          state.gaps = !state.gaps
          offset = scroller.scrollTop
          break
        case 'balanceArea': {
          const days = state.days || 30
          const anchor=state.anchor
          change('balanceArea',value)
          state.anchor=anchor
          state.days = days
          break
        }
        case 'priorities': {
          const report = balanceData(state.days || 30,state.anchor)
          change('priorities')
          state.original = report.targets
          state.inputs = Object.fromEntries(report.rows.map(r=>[r.name,String(r.target ?? '')]))
          break
        }
        case 'clearTargets':
          for (const name of Object.keys(state.inputs)) state.inputs[name] = ''
          offset = scroller.scrollTop
          break
        case 'saveTargets': {
          const {targets,message} = priorityStatus()
          if (!targets) return notify(message)
          if (!Journal.equal(state.original,targets)) {
            saving = true
            main.inert = true
            try {
              await replica.enqueue(Journal.priorities(state.original,targets,today()))
            } catch {
              if (browser) browser.showFailure()
              else notify('Could not save priorities. Try again.')
              return
            } finally {
              main.inert = false
              saving = false
            }
            if (!browser) replica.sync()
          }
          undo()
          break
        }
        case 'patternToggle':
          state.showHidden=!state.showHidden
          break
        case 'patternHide': {
          const keys=new Set(dismissedPatterns), key=patternRows[value].key
          if(state.showHidden) keys.delete(key)
          else keys.add(key)
          try {
            if(browser) sessionStorage.setItem(patternStore,JSON.stringify([...keys]))
            else if(!(await native({op:'patterns',keys:[...keys]})).ok) throw Error()
            dismissedPatterns=keys
          } catch { notify('Could not save pattern preferences.') }
          break
        }
        case 'patternStep': {
          const g=patternRows[value]
          change('new')
          state.seed={title:'Follow-up · '+g.label,action:g.kind==='Unfinished intention'?g.label:'Review '+g.label,
            linkedIds:[...g.hits.keys()]}
          break
        }
        case 'askDeleteGoal': return askDeleteGoal(value)
        case 'seeGoal':
        case 'seePlan':
          if (action==='seeGoal' && !goals()[value]) return notify('This goal is no longer available.')
          change(action==='seeGoal'?'vision':'commitments')
          state.focusId=value
          break
        case 'fromGoal':
          if (!goals()[value]) return notify('This goal is no longer available.')
          openPlan(null,{linkedIds:goals()[value].linkedIds})
          state.fromGoal=value
          break
        case 'attach':
        case 'detach':
        case 'independent': {
          const [key,id]=value.split(':')
          if (action==='attach' && !goals()[id]) return notify('This goal is no longer available.')
          const p=planRecords()[key].plan
          const a=aligned(p)
          const ids=new Set(a.ids)
          if(action==='attach') ids.add(id)
          if(action==='detach') ids.delete(id)
          const entry={date:today(),ids:[...ids],independent:action==='independent'&&!a.independent&&!ids.size}
          const next={...p,alignment:[...(p.alignment||[]),entry]}
          if(await savePlanEdit(Journal.commitment(key,p,next))) render(scroller.scrollTop)
          return
        }
        case 'planNew':
          openPlan()
          break
        case 'planEdit':
          openPlan(value)
          break
        case 'patternPlan': {
          const group = patternRows[value]
          openPlan(null,{purpose:group.kind+' · '+group.label, linkedIds:[...group.hits.keys()]})
          break
        }
        case 'lessonPlan': {
          const x = get(value)
          openPlan(null,{purpose:x.lesson,linkedIds:[x.id]})
          break
        }
        case 'planLog': {
          const p = planRecords()[value].plan
          if (p.status!=='Active' || p.start>today()) return
          change('planLog',value)
          state.original = p
          state.logId = planId('log')
          state.latest = p.end && p.end<today() ? p.end : today()
          state.values = {date:state.latest,note:''}
          break
        }
        case 'publishPlan':
        case 'adjust': {
          const [id,kind,start] = value.split(':')
          const record = planRecords()[id]
          const key = kind+':'+start
          const saved = record.plan.reviews?.[key]
          if (action==='publishPlan') {
            if (drafts.new || !draftsReadable) return notify('Check your existing journal draft first.')
            change('new','journal')
            state.seed = {title:'Personal reflection · '+saved.title,notes:saved.notes,linkedIds:saved.linkedIds.filter(get)}
          } else if (!saved) {
            change('adjustment',id)
            state.original = record.plan
            state.key = key
            state.periodInfo = reviewPeriod(kind,start)
            state.result = resultFor(record.plan,progress(record,today()).logs,state.periodInfo)
            state.values = {target:record.plan.target}
          }
          break
        }
        case 'planSave':
          return savePlan()
        case 'confirmMatch':
        case 'ignoreMatch': {
          const [id,key] = value.split(':')
          const record = planRecords()[id]
          const match = record && progress(record,today()).review.find(r=>r.key===key)
          if (!match || (match.covered && action==='confirmMatch')) return
          const {old,x} = match
          const entry = {sourceId:x.id,date:x.date,note:'',removed:action==='ignoreMatch'}
          if (!await savePlanEdit(Journal.commitment(id,old,entry,key))) return
          offset = scroller.scrollTop
          break
        }
        case 'planRemove': {
          const [id,key] = value.split(':')
          const entry = planRecords()[id].log[key]
          if (!entry.removed && !await savePlanEdit(Journal.commitment(id,entry,{...entry,removed:true},key))) return
          offset = scroller.scrollTop
          break
        }
        case 'goalWeek':
        case 'goalDay':
          if (goals()[value]?.status!=='Active') return notify('Choose an active goal.')
          change(action==='goalWeek'?'fwWeek':'fwDay',today())
          state.fromGoal=value
          break
        case 'goalChild':
        case 'goalEdit': {
          const child = action==='goalChild'
          if (value && (child || value!=='vision') && !goals()[value]) return notify('This goal is no longer available.')
          const period = state.view==='vision' && horizons.includes(state.ref)?state.ref:'Annual'
          const next = value==='vision'?0:Journal.goalHorizons.indexOf(goalHorizon(value))+1
          if (child && next>=Journal.goalHorizons.length) return
          change('goalEditor',child || !value?planId('goal'):value)
          state.original = goals()[state.ref] ?? null
          state.values = state.original?{...state.original}:child?
            {area:goals()[value].area,parentGoal:value,horizon:Journal.goalHorizons[next]}:{horizon:period}
          state.links = new Set(state.values.linkedIds || [])
          break
        }
        case 'goalSave': return saveGoal()
        case 'allTools':
        case 'dashboard':
        case 'bookshelf':
        case 'legacy':
        case 'relationships':
        case 'values':
        case 'growth':
        case 'vision':
        case 'commitments':
        case 'patterns':
        case 'balance':
        case "insights":
        case 'lessons':
        case 'decisions':
        case 'follow':
          change(action,action==='vision' && Object.hasOwn(goalLabels,value)?value:'')
          if(action==='follow') state.statusFilter=statuses.includes(value)?value:'Open'
          break
        case 'actionStatus':
        case 'reviewStatus': {
          const [id,status]=value
          const item=get(id)
          if(!item || !statuses.includes(status)) return
          await replica.enqueue(Journal.patch(item.raw,{[action]:status}))
          rebuild()
          render(scroller.scrollTop)
          if(!browser) replica.sync()
          return
        }
        case 'bookmark': {
          const x = get(value)
          if (!x) return
          await replica.enqueue(Journal.patch(x.raw, { bookmarked: !x.fav }))
          if(['lessons','fwPage','fwOrdinary'].includes(state.view)) render(scroller.scrollTop)
          notify(x.fav ? 'Bookmark removed' : 'Bookmarked')
          if (!browser) replica.sync()
          return
        }
        case 'compare':
          change('compare')
          state.axis = value ? 't:' + value : 'all'
          break
        case 'mine':
        case 'theirs':
          if (!Journal.equal(conflictSnapshot, replica.view.conflicts)) {
            render()
            notify('The synced version changed. Please review it again.')
            return
          }
          await replica.choose(Number(value), action === 'mine')
          replica.sync()
          return
        case 'new':
          if (state.view === 'compose') undo()
          change('new', state.view === 'area' ? state.ref : value)
          break
        case 'monthArea': {
          const month = $('#le-areaMonth').value
          change('area', value, 'areas')
          state.areaMonth = month
          break
        }
        case 'area': {
          const source = state.view === 'read' ? get(state.ref) : null
          change(action, value, 'areas')
          if (source) state.year = source.period.slice(0, 4)
          break
        }
        case 'person':
          change(action, value, 'people')
          break
        case 'rename':
        case 'merge':
          change('merge', value, 'people')
          state.rename = action === 'rename'
          break
        case 'sync':
        case 'entryHistory':
        case 'read':
        case 'untagged':
        case 'entryTag':
        case 'topic':
        case 'edit':
        case 'lesson':
        case 'reflect':
          change(action, value)
          break
        default:
          return
      }
    render(offset)
  }
  const run = (action, value) =>
    act(action, value).catch(() => {
      if (browser) browser.showFailure()
      else notify('Couldn’t finish. Try again on this device.')
    })
  main.addEventListener('toggle', event => {
    const el=event.target
    if(el.matches('details[data-group]') && main.contains(el)){
      state.groups={...state.groups,[el.dataset.group]:el.open}
    }
  },true)
  // List labels and paragraph gaps in the reader aren't editable characters.
  function directOffset(element, event) {
    const point = document.caretPositionFromPoint?.(event.clientX, event.clientY)
    const range = point ? document.createRange() : document.caretRangeFromPoint?.(event.clientX, event.clientY)
    if (point) range.setStart(point.offsetNode, point.offset)
    if (!range || !element.contains(range.startContainer)) return element.textContent.length
    range.collapse(true)
    range.setStart(element, 0)
    const prefix = range.cloneContents()
    prefix.querySelectorAll('[data-list-label]').forEach(label => label.remove())
    if (element.dataset.direct === 'notes' && !element.closest('.le-detail.le-prose')) {
      // Plain event rows may gain a display-only bullet. Count from the
      // right so both generated and saved markers land on the same word.
      const rows = prefix.textContent.split('\n')
      const line = rows.length - 1
      return {line, remaining:element.textContent.split('\n')[line].length - rows[line].length}
    }
    return prefix.textContent.length
  }
  function focusDirect({field, offset}) {
    const title = field === 'title'
    const target = title ? $('#le-editor [name="title"]') :
      $('#le-editor .le-note-editor') || $('#le-editor [name="notes"]')
    target.focus({preventScroll:true})
    if (offset === undefined) {
      if (target.tagName === 'TEXTAREA') target.setSelectionRange(target.value.length, target.value.length)
      else {
        const selection = window.getSelection()
        selection.selectAllChildren(target)
        selection.collapseToEnd()
      }
      return target.scrollIntoView({block:'nearest'})
    }
    if (typeof offset === 'object') {
      const {line, remaining} = offset
      const row = target.children[line]
      if (row) {
        window.getSelection().collapse(row.firstChild || row, Math.max(0,row.textContent.length - remaining))
        row.scrollIntoView({block:'nearest'})
        return
      }
      const rows = (target.value || '').split('\n')
      offset = rows.slice(0,line).reduce((n,row) => n + row.length + 1,0)
        + Math.max(0,(rows[line] || '').length - remaining)
    }
    if (title || target.tagName === 'TEXTAREA') target.setSelectionRange(offset, offset)
    else {
      const walker = document.createTreeWalker(target, 4)
      let node = walker.nextNode()
      while (node && offset > node.length) {
        offset -= node.length
        node = walker.nextNode()
      }
      window.getSelection().collapse(node || target, node ? offset : target.childNodes.length)
    }
    target.scrollIntoView({block:'nearest'})
  }
  document.addEventListener('click', event => {
    const menu = app.querySelector('.le-entry-actions[open]')
    if (menu && (!menu.contains(event.target) || event.target.closest('button'))) menu.open = false
  }, true)
  app.addEventListener('keydown', event => {
    const menu = app.querySelector('.le-entry-actions[open]')
    if (menu && event.key === 'Escape') {
      event.preventDefault()
      menu.open = false
      menu.querySelector('summary').focus()
    }
  })
  function openEntryText(element, event) {
    if (state.view !== 'read' || saving) return
    const field = element?.dataset.direct || 'notes'
    const offset = element?.textContent ? directOffset(element, event) : undefined
    change('edit', state.ref)
    state.direct = {field, offset}
    render()
  }
  app.addEventListener('keydown', event => {
    if (event.target.matches('.le-entry-text') && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      openEntryText()
    }
  })
  app.addEventListener('click', (event) => {
    if (event.target.closest('.le-entry-text') && !event.target.closest('.le-entry-actions,a,button,input,select,textarea,[role="button"],[data-do]')) {
      if (!window.getSelection().isCollapsed) return
      return openEntryText(event.target.closest('[data-direct]'), event)
    }
    const button = event.target.closest('button[data-do], .le-ring path[data-do]')
    if (button && !button.disabled && state.view==='untagged' && button.dataset.do.startsWith('ur'))
      return manager().reviewAction(button.dataset.do,button.dataset.value,button)
    if (button && !button.disabled) run(button.dataset.do, button.dataset.value)
  })
  app.addEventListener('submit', (event) => {
    event.preventDefault()
    if (event.target.id==='bk-form') return run('bkSave')
    if (event.target.id==='ls-form') return run('lsSave')
    if (event.target.id==='rc-form') return run('rcSave')
    if (event.target.id==='pv-form') return run('pvSave')
    if (event.target.id==='fw-form') return run('fwSave')
    if (event.target.id==='pg-range') return run('growthApply')
    if (event.target.id==='pg-lesson') return run('growthSave')
    if (event.target.id==='lc-focus') return run('focusSave')
    if (event.target.id !== 'le-plan-form') run('save')
  })
  app.addEventListener('input', (event) => {
    if (state.view==='tagExplorer' && event.target.id==='te-search') return explorer.search(state.explore,event.target)
    if (state.view==='untagged' && event.target.hasAttribute('data-ur-input')) return manager().stage(event.target)
    if(['ha-food-search','ha-weekly','ha-category'].includes(event.target.id))return health().filter()
    if(event.target.closest('#ha-fields'))return health().input()
    if(event.target.closest('#fi-fields'))return freedom().input()
    if(event.target.closest('#xp-fields'))return experiments().input(event.target)
    if(event.target.closest('#dream-fields'))return dreams().input(event.target)
    if(state.view==='drHome'&&['stage','category'].includes(event.target.name))return dreams().filter(event.target)
    if(event.target.closest('#rh-fields'))return rhythmDraft()
    if(event.target.closest('#wb-fields')) return void wellDraft().then(ok=>{if(!ok) notify('Draft could not be stored on this device.')})
    if(event.target.id==='wb-query'){
      state.find=event.target.value
      state.limit=20
      $('#wb-list').innerHTML=momentRows(state.find)
      return
    }
    if (state.view === 'tagManager') return manager().input(event.target)
    if (event.target.closest('#bp-form')) return bookshelf().printBook().input(event.target)
    if (event.target.closest('#bk-form')) return bookshelf().input(event.target)
    if(event.target.id==='joy-filter')return legacy().filter(event.target.value)
    if (event.target.closest('#ls-form')) return legacy().input(event.target)
    if (event.target.closest('#rc-form')) return relationships().remember()
    if (event.target.id==='rc-person') return run('rcPerson',event.target.value)
    if (event.target.id==='pv-find'||event.target.id==='pv-source') return lifeValues().search()
    if (event.target.closest('#pv-form')) return lifeValues().remember()
    if (event.target.closest('#fw-form')) return lifeFocus().remember()
    if (event.target.closest('#pg-lesson')) {
      if(event.target.id==='pg-find') {
        const q=event.target.value.trim().toLowerCase()
        for(const label of app.querySelectorAll('.pg-evidence label')) label.hidden=!label.textContent.toLowerCase().includes(q)
      } else state.application=readApplication()
      return
    }
    if (event.target.closest('#lc-focus')) {
      state.editFocus.items = new FormData(event.target.form).getAll('priority')
      return
    }
    if (event.target.closest('#le-plan-form')) return rememberPlanInput(event.target)
    if (state.view === 'priorities' && event.target.hasAttribute('data-goal')) {
      state.inputs[event.target.dataset.goal] = event.target.value
      $('.le-target-total').textContent = priorityStatus().message
      return
    }
    if(event.target.id==='le-lesson-query'){
      state.query=event.target.value
      const temp=document.createElement('div')
      temp.innerHTML=center()
      $('#le-center-results').replaceWith(temp.querySelector('#le-center-results'))
      return
    }
    if (event.target.id === 'le-query') {
      search = event.target.value
      if (state.ref !== 'person') setFilter(search)
      state.limit = 5
      results()
    }
  })
  app.addEventListener('change', (event) => {
    const { id, value, checked } = event.target
    if(id==='fw-date') return run('fwDate',value)
    if(event.target.closest('#fw-form')) return lifeFocus().remember()
    if(event.target.closest('[id^=fw-item-]') && event.target.name==='status') {
      event.target.closest('[id^=fw-item-]').querySelector('[name=move]').parentElement.hidden=value!=='Rescheduled'
      return
    }
    if (event.target.closest('#le-plan-form')) return rememberPlanInput(event.target)
    const data=event.target.dataset
    if(['area','plan','filter','yearKey','category','stage'].includes(data.growth)) {
      state[data.growth]=value
      delete state.limit
      render()
      return
    }
    if(data.filter){
      state[data.filter]=value
      render()
      return
    }
    if(data.status) return run(data.status,[data.id,value])
    if (id === 'le-other-date' || id === 'le-anchor') {
      if (Journal.validDate(value)) {
        if (id === 'le-other-date') state.otherDate = value
        else {
          state.anchor = value
          delete state.otherDate
        }
      }
      render()
      return
    }
    if (id === 'le-only') {
      flagged = checked
      results()
      return
    }
    const type = id.slice(3)
    if (!['areaMonth', 'year', 'period', 'axis', 'first', 'second'].includes(type)) return
    jump(type, value)
    if (type === 'axis') {
      delete state.first
      delete state.second
    }
    if (type === 'first' || type === 'second') {
      const other = type === 'first' ? 'second' : 'first'
      const current = $('#le-' + other).value
      state[other] = current === value ? event.target.querySelector('option[selected]')?.value : current
    }
    state.flash = 0
    render(type === 'first' || type === 'second' ? scroller.scrollTop : 0)
  })
  function refreshDay() {
    if ((['balance','balanceArea','commitments','follow','today','allTools','year','dashboard','rhWeek','dashSection','growthSection','fwHome','fwAlign'].includes(state.view) || (state.view==='guide' && state.ref==='Quarterly')) && !document.hidden && state.asOf !== today())
      render(scroller.scrollTop)
    if (timelineDay && state.view === 'timeline' && !document.hidden && timelineDay !== today())
      render(scroller.scrollTop)
  }
  document.addEventListener('visibilitychange', refreshDay)
  window.addEventListener('journal-command', (e) => {
    if (e.detail === 'healthLock')return lockHealth()
    if (e.detail === 'financeLock')return lockFinance()
    if (e.detail === 'active') refreshDay()
    if (!browser && e.detail === 'active') replica.resume()
    else if (e.detail === 'active' || e.detail === 'sync') replica.sync()
    else if (e.detail === 'new') run('compose')
    else if (e.detail === 'search') run('search')
  })
  narrow.addEventListener('change', () => {
    if (!editor && replica.ready) render(scroller.scrollTop)
  })
  theme.addEventListener('change', landscape)
  new ResizeObserver(landscape).observe($('#le-cover'))
  window.addEventListener('offline', () => { if (state.view === 'sync') updated() })
  setInterval(() => {
    if (snapshot && state.view === 'sync' && !document.hidden &&
        Object.values(snapshot.rows).some(r => snapshot.now - r.checked + (Date.now()-snapshot.fetched)/1000 >= 120)
        && document.querySelector('.le-sync strong')?.textContent.includes('Fully synchronized')) updated()
  }, 1000)
  window.addEventListener('online', () => replica.sync())
  setInterval(
    () => {
      refreshDay()
      if (!document.hidden && replica.paired && !replica.busy) replica.sync()
    },
    browser ? 30000 : 60000,
  )
  async function start() {
    try {
      if (browser) loadDrafts()
      await replica.load()
      await loadPatterns()
      if (!browser) loadDrafts()
    } catch {
      updated()
      return
    }
    updated()
    if (replica.paired && !browser) replica.sync()
  }
  start()
})()
