// node --test ios/Tests/LifeEventsSyncTests.cjs
// Exercise the app's own replica against isolated, JSON-only copies on two devices.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash, webcrypto } = require('node:crypto')
const { Replica, patch, reflection, hidden, isYearly } = require('../LifeEvents/Web/model.js')
const PeopleMerge = require('../LifeEvents/Web/merge.js')
if (!globalThis.crypto) globalThis.crypto = webcrypto

const copy = (value) => JSON.parse(JSON.stringify(value))
const imported = {
  id: 'sheet-import-1',
  date: '2024-12-31',
  area: 'Social',
  sourceColumn: '聚会',
  notes: '  Together\n一起喝茶  ',
  people: 'Alex, Casey',
  impact: 1,
  importance: 4,
  tags: 'test, imported',
  extra: { history: ['α', '原文'] },
}
const created = {
  id: 'new-walk',
  date: '2026-05-10',
  area: 'Health',
  areas: ['Health', 'Social'],
  title: 'A walk',
  notes: '沿湖散步',
  people: 'Alex',
  sourceColumn: 'Walking',
}
const sample = {
  events: [
    imported,
    { id: 'hidden', date: '2025-01-02', area: 'Social', sourceColumn: 'Quiet' },
    { id: 'old', date: '2025-03-08', area: 'Health', archived: true },
  ],
  reflections: { 2024: 'Original thought' },
  deletedImportIds: ['sheet-import-87'],
  hiddenTopicRows: { Social: ['Quiet'] },
  topicOrderByArea: { Social: ['聚会', 'Quiet'] },
  future: { keep: ['未知', 1, false] },
}

function journal(data = sample) {
  const server = { revision: data ? 1 : 0, data: copy(data), attempts: [], conflicts: 0 }
  const snapshot = (status) => copy({ status, revision: server.revision, data: server.data })
  function device() {
    const state = { disk: null, online: true, paired: true }
    const bridge = async (message) => {
      // An actual WebKit bridge cannot share mutable object references with JS.
      const req = copy(message)
      if (req.op === 'read') return { cache: copy(state.disk), paired: state.paired }
      if (req.op === 'write') {
        if (state.full) return { ok: false }
        state.disk = req.cache
        return { ok: true }
      }
      if (!state.online) return { status: 0 }
      if (!state.paired) return { status: 401 }
      if (req.op === 'pull') { state.pulls = (state.pulls || 0) + 1; return snapshot(200) }
      if (req.op !== 'push') throw Error('Unexpected bridge operation')
      server.attempts.push(req.revision)
      const before = state.beforePush
      state.beforePush = null
      if (before) await before()
      if (req.revision !== server.revision) {
        server.conflicts++
        return snapshot(409)
      }
      if (state.rejectPush) return { status: state.rejectPush }
      server.data = req.data
      server.revision++
      if (state.dropReply) {
        state.dropReply = false
        return { status: 0 }
      }
      return snapshot(200)
    }
    state.launch = async () => {
      const replica = new Replica(bridge)
      await replica.sync()
      return replica
    }
    return state
  }
  return { server, mac: device(), phone: device() }
}

test('offline creates and tag edits adopt the merged name when the phone reconnects', async () => {
  const { server, mac, phone } = journal()
  const desktop = await mac.launch()
  const mobile = await phone.launch()
  phone.online = false
  await mobile.enqueue(patch(null, created))
  await mobile.enqueue(patch(imported, { people: 'Alex, Casey, Morgan' }))
  const plan = PeopleMerge.plan(desktop.cache.data, ['Alex', 'Casey'], 'Casey')
  await desktop.applyReviewed(desktop.cache.revision, plan.data)
  phone.online = true
  await mobile.sync()
  await desktop.sync()
  assert.equal(server.data.events.find((e) => e.id === created.id).people, 'Casey')
  assert.equal(server.data.events[0].people, 'Casey, Morgan')
  assert.equal(mobile.cache.pending.length, 0)
  assert.deepEqual(desktop.view.data, mobile.view.data)
  assert.throws(() => PeopleMerge.undo(server.data), /newer edits/)
})

test('a retry after a lost merge reply acknowledges the saved revision exactly once', async () => {
  const { server, mac } = journal()
  const desktop = await mac.launch()
  const { data, revision } = desktop.cache
  const plan = PeopleMerge.plan(data, ['Alex', 'Casey'], 'Casey')
  mac.dropReply = true
  await assert.rejects(desktop.applyReviewed(revision, plan.data))
  assert.equal(server.revision, revision + 1)
  await desktop.applyReviewed(revision, plan.data)
  assert.equal(server.revision, revision + 1)
  assert.deepEqual(desktop.cache.data, server.data)
  assert.deepEqual(PeopleMerge.undo(server.data).data.events, sample.events)
})

test('first load waits for transfer, and a blank client cannot overwrite a journal', async () => {
  const { mac, server } = journal(null)
  const app = await mac.launch()
  assert.equal(app.mode, 'Waiting for the first transfer')
  assert.throws(() => app.enqueue(patch(null, created)))
  assert.deepEqual(server.attempts, [])
  server.data = copy(sample)
  server.revision = 1
  await app.sync()
  assert.deepEqual(app.view.data, sample)
  assert.ok(isYearly(imported))
  assert.ok(hidden(sample.events[1], sample))
  assert.equal(mac.disk.stats.visible, 1)
  const ids = sample.events.map((e) => e.id).sort()
  assert.equal(mac.disk.stats.idsSha256, createHash('sha256').update(JSON.stringify(ids)).digest('hex'))
  assert.equal(mac.disk.stats.events, 3)
})

test('offline multi-area event, bookmark and reflection survive restart and reach the other device', async () => {
  const { mac, phone, server } = journal()
  const desktop = await mac.launch()
  let mobile = await phone.launch()
  phone.online = false
  await Promise.all([
    mobile.enqueue(patch(null, created)),
    mobile.enqueue(patch(imported, { bookmarked: true })),
    mobile.enqueue(reflection('2026-05', null, 'More time outside')),
  ])
  await mobile.sync()
  assert.equal(mobile.mode, 'Offline')
  assert.equal(phone.disk.stats.pending, 3)
  assert.deepEqual(server.data, sample)
  mobile = await phone.launch()
  const expected = copy(sample)
  expected.events.push(created)
  expected.events[0].bookmarked = true
  expected.reflections['2026-05'] = 'More time outside'
  assert.deepEqual(mobile.view.data, expected)
  phone.online = true
  await mobile.sync()
  await desktop.sync()
  assert.deepEqual(desktop.view.data, expected)
  assert.deepEqual(server.data, expected)
  assert.equal(phone.disk.stats.pending, 0)
  assert.deepEqual(server.attempts, [1])
  assert.deepEqual((await phone.launch()).view.data, expected)
})

test('a real revision race rebases disjoint field edits and preserves every original field', async () => {
  const { mac, phone, server } = journal()
  const a = await mac.launch(),
    b = await phone.launch()
  await a.enqueue(patch(imported, { notes: 'Edited on Mac' }))
  await b.enqueue(patch(imported, { action: 'Call Alex' }))
  // Mac posts after the phone reads revision 1 but before its POST reaches the server.
  phone.beforePush = () => a.sync()
  await b.sync()
  await a.sync()
  assert.equal(server.conflicts, 1)
  assert.deepEqual(server.attempts, [1, 1, 2])
  const expected = copy(sample)
  Object.assign(expected.events[0], { notes: 'Edited on Mac', action: 'Call Alex' })
  assert.deepEqual(a.view.data, expected)
  assert.deepEqual(b.view.data, expected)
  assert.deepEqual(server.data, expected)
  assert.equal(b.cache.pending.length, 0)
})

test('an overlapping field pauses sync across restart and resolving it does not discard unrelated edits', async () => {
  const { mac, phone, server } = journal()
  const a = await mac.launch()
  let b = await phone.launch()
  await a.enqueue(patch(imported, { notes: 'Mac', lesson: 'Mac lesson' }))
  await b.enqueue(patch(imported, { notes: 'Phone', action: 'Phone action' }))
  await a.sync()
  await b.sync()
  b = await phone.launch()
  assert.equal(b.mode, 'Review overlapping edits')
  assert.deepEqual(b.view.conflicts, [
    { index: 0, id: imported.id, field: 'notes', other: 'Mac', mine: 'Phone' },
  ])
  assert.deepEqual(server.attempts, [1])
  await b.choose(0, false)
  await b.sync()
  await a.sync()
  assert.deepEqual(a.view.data.events[0], {
    ...imported,
    notes: 'Mac',
    lesson: 'Mac lesson',
    action: 'Phone action',
  })
  assert.equal(b.cache.pending.length, 0)
})

test('choosing local event text and remote reflection retains both decisions', async () => {
  const { mac, phone, server } = journal()
  const a = await mac.launch(),
    b = await phone.launch()
  for (const [app, text] of [
    [a, 'Mac'],
    [b, 'Phone'],
  ]) {
    await app.enqueue(patch(imported, { notes: text }))
    await app.enqueue(reflection('2024', sample.reflections['2024'], text))
  }
  await a.sync()
  await b.sync()
  assert.deepEqual(
    b.view.conflicts.map((x) => x.field),
    ['notes', null],
  )
  await b.choose(0, true)
  await b.choose(0, false)
  await b.sync()
  assert.equal(server.data.events[0].notes, 'Phone')
  assert.equal(server.data.reflections['2024'], 'Mac')
  assert.equal(b.view.conflicts.length, 0)
})

test('a lost acknowledgement followed by restart neither duplicates a new event nor retries a committed write', async () => {
  const { phone, server } = journal()
  const a = await phone.launch()
  await a.enqueue(patch(null, created))
  phone.dropReply = true
  await a.sync()
  assert.equal(phone.disk.pending.length, 1)
  const b = await phone.launch()
  assert.equal(b.cache.pending.length, 0)
  assert.deepEqual(server.attempts, [1])
  assert.deepEqual(
    b.view.data.events.filter((e) => e.id === created.id),
    [created],
  )
})

test('an offline create and subsequent edits sent together are recognized after losing the acknowledgement', async () => {
  const { phone, server } = journal()
  const a = await phone.launch()
  phone.online = false
  await a.enqueue(patch(null, created))
  await a.enqueue(patch(a.view.data.events.at(-1), { bookmarked: true, notes: 'Revised while offline' }))
  const expected = copy(a.view.data)
  phone.online = true
  phone.dropReply = true
  await a.sync()
  assert.equal(phone.disk.pending.length, 2)
  assert.deepEqual(server.data, expected)
  const b = await phone.launch()
  assert.deepEqual(b.view.conflicts, [])
  assert.deepEqual(b.view.data, expected)
  assert.equal(phone.disk.pending.length, 0)
  assert.deepEqual(server.attempts, [1])
})

test('an edit saved while sending remains queued until its own acknowledgement', async () => {
  const { phone, server } = journal()
  const a = await phone.launch()
  await a.enqueue(patch(imported, { notes: 'First' }))
  phone.beforePush = () => a.enqueue(patch(a.view.data.events[0], { notes: 'Second' }))
  await a.sync()
  assert.deepEqual(server.attempts, [1, 2])
  assert.equal(server.data.events[0].notes, 'Second')
  assert.equal(phone.disk.stats.pending, 0)
})

test('a failed disk write and a newer incomplete server snapshot cannot replace the last good cache', async () => {
  const { phone, server } = journal()
  const a = await phone.launch()
  phone.full = true
  await assert.rejects(a.enqueue(patch(imported, { notes: 'Unsaved' })))
  assert.deepEqual(a.view.data, sample)
  phone.full = false
  await a.enqueue(patch(imported, { notes: 'Saved' }))
  const disk = copy(phone.disk)
  server.data.events.pop()
  server.revision++
  await a.sync()
  assert.equal(a.mode, 'Sync interrupted')
  assert.deepEqual(phone.disk, disk)
  assert.equal(a.view.data.events[0].notes, 'Saved')
  assert.deepEqual(server.attempts, [])
})

test('expired device access and refused saves leave the queued reflection recoverable', async () => {
  const { phone, server } = journal()
  const a = await phone.launch()
  await a.enqueue(reflection('2024', sample.reflections['2024'], 'Keep these notes'))
  const pending = copy(phone.disk.pending)
  phone.paired = false
  await a.sync()
  assert.equal(a.paired, false)
  assert.deepEqual(phone.disk.pending, pending)
  phone.paired = true
  phone.rejectPush = 422
  const b = await phone.launch()
  assert.equal(b.mode, 'Sync paused to protect existing records')
  assert.deepEqual(server.data, sample)
  assert.deepEqual(phone.disk.pending, pending)
  phone.rejectPush = null
  await b.sync()
  assert.equal(server.data.reflections['2024'], 'Keep these notes')
  assert.equal(phone.disk.pending.length, 0)
})

test('a revision rollback, mismatched same revision or duplicate event IDs cannot replace a good snapshot', async () => {
  const { mac, server } = journal()
  const app = await mac.launch()
  server.revision = 2
  await app.sync()
  const good = copy(mac.disk)
  server.revision = 1
  await app.sync()
  assert.deepEqual(mac.disk, good)
  server.revision = 2
  server.data.events[0].notes = 'Impossible new text'
  await app.sync()
  assert.deepEqual(mac.disk, good)
  server.revision = 3
  server.data.events.push(copy(imported))
  await app.sync()
  assert.deepEqual(mac.disk, good)
  assert.deepEqual(app.view.data, sample)
  assert.deepEqual(server.attempts, [])
})

test('a colliding ID with different content is not a successful acknowledgement', async () => {
  const { mac, phone, server } = journal()
  const a = await mac.launch(),
    b = await phone.launch()
  await a.enqueue(patch(null, created))
  await b.enqueue(patch(null, { ...created, title: 'Separate memory' }))
  await a.sync()
  await b.sync()
  assert.equal(b.cache.pending.length, 1)
  assert.equal(b.view.conflicts[0].field, 'id')
  assert.equal(b.view.conflicts[0].mine.title, 'Separate memory')
  assert.equal(server.data.events.at(-1).title, created.title)
  assert.deepEqual(server.attempts, [1])
  await b.sync()
  assert.equal(b.cache.pending.length, 1)
  assert.equal(b.view.conflicts[0].field, 'id')
})

test('resume adopts locked sync even offline without replaying a confirmed patch',async()=>{
  const local={revision:5,data:{events:[imported],reflections:{},deletedImportIds:[],hiddenTopicRows:{},topicOrderByArea:{}},pending:[]}
  const newer=copy(local)
  newer.revision++
  newer.data.events[0].title='Updated remotely'
  const replica=new Replica(async msg=>{
    if(msg.op==='read')return {paired:true,cache:local,drafts:'unchanged'}
    if(msg.op==='resume')return {cache:newer,background:{revision:6}}
    assert.equal(msg.op,'pull')
    return {status:0}
  })
  await replica.load()
  await replica.resume()
  assert.equal(replica.cache.revision,6)
  assert.equal(replica.cache.data.events[0].title,'Updated remotely')
  assert.equal(replica.mode,'Offline')
  assert.equal(replica.drafts,'unchanged')
})

test('Life Balance resolves conflicting allocations atomically while retaining unrelated edits',async()=>{
  const { priorities } = require('../LifeEvents/Web/model.js')
  const {mac,phone,server}=journal()
  const a=await mac.launch(), b=await phone.launch()
  assert.throws(()=>priorities({}, {Health:105,Social:-5}))
  assert.throws(()=>priorities({}, {Health:50}))
  await a.enqueue(priorities({}, {Health:60,Social:40}))
  await b.enqueue(priorities({}, {Health:80,Love:20}))
  await b.enqueue(patch(imported,{notes:'Changed on phone'}))
  await a.sync()
  await b.sync()
  assert.equal(b.view.conflicts.length,1)
  await b.choose(0,false)
  await b.sync()
  assert.deepEqual(server.data.balanceTargets,{Health:60,Social:40})
  assert.equal(server.data.events[0].notes,'Changed on phone')
  await a.enqueue(priorities({Health:60,Social:40},{}))
  await b.enqueue(priorities({Health:60,Social:40},{Social:100}))
  await a.sync()
  await b.sync()
  await b.choose(0,true)
  await b.sync()
  assert.deepEqual(server.data.balanceTargets,{Social:100})
})

test('Independent completion logs survive two offline writers, replay and conflicting plan edits',async()=>{
  const {commitment} = require('../LifeEvents/Web/model.js')
  const {mac,phone,server}=journal()
  const a=await mac.launch(), b=await phone.launch()
  const id='plan-01'
  const plan={title:'Walk',purpose:'Fresh air',target:3,frequency:'Weekly',start:'2026-01-01',
    end:'',linkedIds:[imported.id],status:'Active'}
  const completion={date:'2026-02-10',note:'Park'}
  assert.throws(()=>commitment(id,null,{...plan,target:0}))
  await a.enqueue(commitment(id,null,plan))
  await a.sync()
  await b.sync()
  await a.enqueue(commitment(id,null,completion,'log-01'))
  await b.enqueue(commitment(id,null,completion,'log-02'))
  await a.enqueue(commitment(id,plan,{...plan,status:'Paused'}))
  await b.enqueue(commitment(id,plan,{...plan,target:5}))
  await a.sync()
  await b.sync()
  assert.equal(b.view.conflicts.length,1)
  await b.choose(0,true)
  await b.sync()
  await a.sync()
  await a.enqueue(commitment(id,null,completion,'log-01'))
  await a.sync()
  assert.equal(server.data.commitments[id].plan.target,5)
  assert.equal(Object.keys(server.data.commitments[id].log).length,2)
  assert.equal(a.cache.pending.length,0)
})

const goal = {title:'Walk farther',changed:'2026-03-01',status:'Active',linkedIds:[imported.id],
  steps:'First mile',history:[{title:'Start walking',changed:'2026-01-01',linkedIds:[]}]}
const removeGoal = {type:'deleteGoal',id:'goal-a',before:goal}
const reviseGoal = {type:'goal',id:'goal-a',before:goal,value:{...goal,title:'Walk twice a week'}}

test('offline goal deletion survives restart and a lost reply, preserving linked records and other goals', async()=>{
  const initial = {...sample,deletedGoalIds:{'goal-f':true},
    goals:{vision:{title:'Enjoy the outdoors',linkedIds:[],history:[]},'goal-a':goal,'goal-b':{...goal,steps:''}},
    commitments:{'plan-a':{plan:{title:'Walk',alignment:[{date:'2026-03-02',ids:['goal-a','goal-b']}]},
      log:{'log-a':{date:'2026-03-03',note:'Park'}}}},
    focus:{'week:2026-03-02':{items:[{title:'Visit a park',goal:'goal-a'}]}}}
  const {server,mac,phone}=journal(initial)
  const desktop=await mac.launch(), mobile=await phone.launch()
  phone.online=false
  await mobile.enqueue(removeGoal)
  const restarted=await phone.launch()
  assert.equal(restarted.view.data.goals['goal-a'],undefined)
  assert.deepEqual(restarted.cache.data,initial)
  await desktop.enqueue(patch(imported,{notes:'Edited while the phone was offline'}))
  await desktop.sync()
  const expected=copy(server.data)
  delete expected.goals['goal-a']
  expected.deletedGoalIds['goal-a']=true
  phone.online=true
  phone.dropReply=true
  await restarted.sync()
  assert.equal(phone.disk.pending.length,1)
  assert.deepEqual(server.data,expected)
  await desktop.sync()
  assert.deepEqual(desktop.view.data,expected)
  const recovered=await phone.launch()
  assert.deepEqual(recovered.view.data,expected)
  assert.deepEqual(recovered.cache.pending,[])
  assert.deepEqual(server.attempts,[1,2])
})

test('a goal changed after confirmation survives a competing delete until reviewed again', async()=>{
  const {server,mac,phone}=journal({...sample,goals:{'goal-a':goal}})
  const desktop=await mac.launch(), mobile=await phone.launch()
  await desktop.enqueue(removeGoal)
  await mobile.enqueue(reviseGoal)
  mac.beforePush=()=>mobile.sync()
  await desktop.sync()
  assert.equal(server.conflicts,1)
  assert.equal(desktop.view.conflicts[0].field,'id')
  assert.deepEqual(desktop.view.data.goals['goal-a'],reviseGoal.value)
  await assert.rejects(desktop.choose(0,true))
  await desktop.choose(0,false)
  await desktop.sync()
  assert.deepEqual(server.data,{...sample,goals:{'goal-a':reviseGoal.value}})
  assert.deepEqual(desktop.cache.pending,[])
})

test('neither an offline goal edit nor a replayed creation can resurrect a deleted goal', async()=>{
  for (const create of [false,true]) {
    const {server,mac,phone}=journal({...sample,goals:create?{}:{'goal-a':goal}})
    const mobile=await phone.launch()
    if (create) {
      await mobile.enqueue({type:'goal',id:'goal-a',before:null,value:goal})
      phone.dropReply=true
      await mobile.sync()
    } else await mobile.enqueue(reviseGoal)
    const desktop=await mac.launch()
    await desktop.enqueue(removeGoal)
    await desktop.sync()
    await mobile.sync()
    assert.equal(mobile.view.conflicts[0].field,'id')
    assert.deepEqual(mobile.view.data.goals,{})
    await assert.rejects(mobile.choose(0,true))
    await mobile.choose(0,false)
    await mobile.sync()
    assert.deepEqual(server.data,{...sample,goals:{},deletedGoalIds:{'goal-a':true}})
    assert.deepEqual(mobile.cache.pending,[])
  }
})

test('goal deletion rejects invalid requests and two devices deleting the same goal commit once', async()=>{
  const {server,mac,phone}=journal({...sample,goals:{vision:goal,'goal-a':goal}})
  const desktop=await mac.launch(), mobile=await phone.launch()
  for (const invalid of [{id:'vision'},{id:'goal-'},{id:'plan-a'},{before:null}]) {
    await assert.rejects(desktop.enqueue({...removeGoal,...invalid}))
  }
  assert.deepEqual(desktop.cache.pending,[])
  await desktop.enqueue(removeGoal)
  await mobile.enqueue(removeGoal)
  await desktop.sync()
  await mobile.sync()
  assert.deepEqual(server.attempts,[1])
  assert.deepEqual(mobile.cache.pending,[])
  assert.deepEqual(mobile.view.conflicts,[])
  assert.deepEqual(server.data,{...sample,goals:{vision:goal},deletedGoalIds:{'goal-a':true}})
})

test('Dashboard settings rebase independently across offline devices and preserve a same-quarter conflict',async()=>{
  const {server,mac,phone}=journal()
  const a=await mac.launch(),b=await phone.launch()
  const focus=items=>({type:'dashboardSetting',id:'focus:2026-10-01',before:null,value:{date:'2026-10-07',items,history:[]}})
  phone.online=false
  await b.enqueue({type:'dashboardSetting',id:'defer:entry:first',before:null,value:{until:'2026-10-14'}})
  await a.enqueue(focus(['Health']))
  await a.sync()
  phone.online=true
  const mobile=await phone.launch()
  await mobile.sync()
  assert.equal(server.data.dashboardSettings['defer:entry:first'].until,'2026-10-14')
  assert.deepEqual(server.data.dashboardSettings['focus:2026-10-01'].items,['Health'])
  await mobile.enqueue(focus(['Learning']))
  assert.equal(mobile.view.conflicts.length,1)
  await mobile.choose(0,false)
  await mobile.sync()
  assert.deepEqual(server.data.events,sample.events)
  assert.deepEqual(server.data.dashboardSettings['focus:2026-10-01'].items,['Health'])
})

test('Offline rescheduling, retries and competing edits keep both dates together', async()=>{
  const {server,mac,phone}=journal()
  const a=await mac.launch(), b=await phone.launch()
  const old='day:2026-12-31', next='day:2027-01-01'
  const item={id:'item-1',title:'Walk',status:'Unfinished'}
  const record={items:[item],answers:[],history:[],updated:'2026-12-31'}
  const create=(id,v)=>({type:'focus',id,before:{[id]:null},value:{[id]:v}})
  await a.enqueue(create(old,record))
  await a.sync()
  await b.sync()
  const move={type:'focus',id:old,before:{[old]:record,[next]:null},value:{
    [old]:{...record,items:[{...item,status:'Rescheduled',to:next.slice(4)}]},
    [next]:{...record,items:[{...item,from:old.slice(4)}]}}}
  await a.enqueue(move)
  await b.enqueue(create(next,{...record,answers:['Independent change']}))
  await b.sync()
  await a.sync()
  assert.equal(a.view.conflicts.length,1)
  await a.choose(0,false)
  assert.deepEqual(a.view.data.focus[old],record)
  assert.equal(a.view.data.focus[next].answers[0],'Independent change')
  move.before[next]=copy(a.view.data.focus[next])
  move.value[next].answers=['Independent change']
  await a.enqueue(move)
  mac.dropReply=true
  await a.sync()
  await a.sync()
  await b.sync()
  assert.equal(a.cache.pending.length,0)
  assert.equal(server.data.focus[next].items.length,1)
  assert.deepEqual(b.cache.data.focus,move.value)
  assert.deepEqual(server.data.events,sample.events)
})

test('Values retries, independent edits and a concurrent sixth core selection',async()=>{
  const {mac,phone,server}=journal()
  const a=await mac.launch(),b=await phone.launch()
  const add=id=>({type:'values',id,before:null,value:{id,title:id,kind:'value',core:true,refs:[],history:[],date:'2026-12-17',updated:'2026-12-17'}})
  for(const id of ['a','b','c','d']) await a.enqueue(add(id))
  mac.dropReply=true
  await a.sync()
  await a.sync()
  await b.sync()
  await a.enqueue(add('e'))
  await b.enqueue(add('f'))
  await b.sync()
  await a.sync()
  assert.equal(a.view.conflicts.length,1)
  assert.equal(Object.keys(a.view.data.valuesLibrary).length,5)
  await a.choose(0,false)
  const extra=add('e')
  extra.value.core=false
  await a.enqueue(extra)
  await a.sync()
  await b.sync()
  assert.deepEqual(a.cache.data.valuesLibrary,b.cache.data.valuesLibrary)
  assert.equal(Object.keys(server.data.valuesLibrary).length,6)
  assert.deepEqual(server.data.events,sample.events)
})

test('Life story retries and concurrent edits preserve both originals',async()=>{
  const {mac,phone,server}=journal()
  const a=await mac.launch(),b=await phone.launch()
  const add=id=>({type:'legacy',id,before:null,value:{id,title:'原文',kind:'chapters',date:'2020-01-01',refs:['entry:sheet-import-1']}})
  mac.online=false
  await a.enqueue(add('a'))
  await a.sync()
  assert.equal(a.cache.pending.length,1)
  await b.enqueue(add('b'))
  await b.sync()
  mac.online=true
  mac.dropReply=true
  await a.sync()
  await a.sync()
  await b.sync()
  assert.equal(Object.keys(server.data.lifeStory).length,2)
  const edit=title=>({...add('a'),before:add('a').value,value:{...add('a').value,title}})
  await a.enqueue(edit('First'))
  await b.enqueue(edit('Second'))
  await b.sync()
  await a.sync()
  assert.equal(a.view.conflicts.length,1)
  await a.choose(0,false)
  await a.sync()
  assert.equal(a.cache.data.lifeStory.a.title,'Second')
  assert.deepEqual(server.data.events,sample.events)
})

test('Bookshelf offline retry, reading progress and conflicting book edits',async()=>{
  const {mac,phone,server}=journal()
  const a=await mac.launch(), b=await phone.launch()
  const id='book-'+'a'.repeat(32)
  const book={id,title:'Family',chapters:[{title:'One',items:[]}]}
  const add={id,type:'book',before:null,value:book}
  mac.online=false
  await a.enqueue(add)
  await a.sync()
  assert.equal(a.cache.pending.length,1)
  mac.online=true
  mac.dropReply=true
  await a.sync()
  await a.sync()
  await b.sync()
  const edit=title=>({...add,before:book,value:{...book,title}})
  await a.enqueue(edit('Mac'))
  await b.enqueue(edit('Phone'))
  await b.enqueue({type:'reading',id,before:null,value:{id,page:'cover',marks:['cover']}})
  await b.sync()
  await a.sync()
  assert.equal(a.view.conflicts.length,1)
  await a.choose(0,false)
  await a.sync()
  assert.equal(a.cache.data.lifeBooks[id].title,'Phone')
  assert.deepEqual(a.cache.data.bookReading[id].marks,['cover'])
  assert.deepEqual(server.data.events,sample.events)
})

test('deployment retries back off, pull before uploading and reset after recovery', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { phone, server } = journal()
  const r = await phone.launch()
  await r.enqueue(patch(null, created))
  phone.rejectPush = 503
  await r.sync()
  assert.equal(phone.disk.pending.length, 1)
  const bridge = r.call
  let failure = {status:502}
  r.call = req => req.op === 'pull' && failure ? failure : bridge(req)
  for (const seconds of [2,4,8,16,30,30]) {
    assert.match(r.mode, new RegExp('retrying in ' + seconds + 's$'))
    t.mock.timers.tick(seconds * 1000)
    assert.ok(r.busy)
    await r.busy
  }
  failure = null
  phone.rejectPush = null
  server.revision++
  server.data.events[0].title = 'Remote edit'
  t.mock.timers.tick(30000)
  await r.busy
  assert.equal(r.mode, 'Up to date')
  assert.deepEqual(server.attempts, [1,2])
  assert.equal(server.data.events[0].title, 'Remote edit')
  assert.equal(phone.disk.pending.length, 0)
  failure = {status:0,error:'offline'}
  await r.sync()
  assert.match(r.mode,/retrying in 2s/)
  failure = {status:401}
  await r.sync()
  assert.equal(r.retryTimer,null)
  assert.equal(r.mode,'Reconnect this device')
})

test('fast Timeline sync skips a redundant pull and rebases a stale revision', async () => {
  const { mac, phone, server } = journal()
  const a = await mac.launch(), b = await phone.launch()
  await a.enqueue(patch(imported, { notes: 'Edited on Mac' }))
  await a.sync(true)
  await b.enqueue(patch(imported, { action: 'Call Alex' }))
  await b.sync(true)
  assert.equal(mac.pulls, 1)
  assert.equal(phone.pulls, 1)
  assert.equal(server.conflicts, 1)
  assert.equal(server.data.events[0].notes, 'Edited on Mac')
  assert.equal(server.data.events[0].action, 'Call Alex')
  assert.equal(b.cache.pending.length, 0)
})

test('Offline 36-month vision merges separately from a long-term edit and detects competing edits',async()=>{
  const vision={title:'Learn',linkedIds:['old'],history:[]}
  const {server,mac,phone}=journal({...sample,goals:{vision}})
  const desktop=await mac.launch(),mobile=await phone.launch()
  const near={title:'Teach',targetMonth:'2029-12',changed:'2026-12-28',history:[]}
  const op={type:'vision36',id:'vision36',before:null,value:near}
  for (const bad of [{targetMonth:'2029-13'},{title:'  '},{changed:'bad'},{history:null}])
    await assert.rejects(mobile.enqueue({...op,value:{...near,...bad}}))
  phone.online=false
  await mobile.enqueue(op)
  const updated={...vision,title:'Learn and create'}
  await desktop.enqueue({type:'goal',id:'vision',before:vision,value:updated})
  await desktop.sync()
  phone.online=true
  const reopened=await phone.launch()
  assert.deepEqual(server.data,{...sample,goals:{vision:updated},vision36:near})
  assert.deepEqual(reopened.view.conflicts,[])
  await desktop.enqueue({...op,value:{...near,title:'Travel'}})
  await desktop.sync()
  assert.equal(desktop.view.conflicts.length,1)
  assert.deepEqual(desktop.view.conflicts[0].other,near)
  await desktop.choose(0,false)
  assert.deepEqual(desktop.view.data,server.data)
})

test('12-week plans survive offline restart and reject overlapping cycles across devices',async()=>{
  const {server,mac,phone}=journal()
  const a=await mac.launch(),b=await phone.launch()
  const cycle=(key,start)=>{
    const id='cycle-'+key.repeat(32)
    return {id,type:'twelveWeekPlan',before:null,value:{id,start,goals:[]}}
  }
  const first=cycle('a','2026-12-28'),other=cycle('b','2027-03-21')
  phone.online=false
  await b.enqueue(other)
  await a.enqueue(first)
  await a.sync()
  phone.online=true
  const reopened=await phone.launch()
  assert.equal(reopened.view.conflicts.length,1)
  assert.match(reopened.view.conflicts[0].goalLinkError,/overlap/)
  assert.equal(reopened.view.data.twelveWeekPlans[other.id],undefined)
  await reopened.choose(0,false)
  const next=cycle('c','2027-03-29')
  await reopened.enqueue(next)
  await reopened.sync()
  const goal={id:'abc',title:'Read',tactics:[{id:'xyz',title:'Visit library',frequency:'once',weeks:[1]}]}
  const edit={...first,before:first.value,value:{...first.value,goals:[goal]}}
  await a.enqueue(edit)
  await a.sync()
  assert.deepEqual(server.data,{...sample,twelveWeekPlans:{[first.id]:edit.value,[next.id]:next.value}})
  await reopened.enqueue({...edit,value:{...edit.value,goals:[{...goal,title:'Study'}]}})
  await reopened.sync()
  assert.equal(reopened.view.conflicts.length,1)
  await reopened.choose(0,false)
  assert.deepEqual(reopened.view.data,server.data)
})

test('Weekly scorecard merges separate offline checks and detects rescheduling',async()=>{
  const id='cycle-'+'a'.repeat(32), start='2026-12-28'
  const tasks=['a','b'].map(id=>({id,title:id,frequency:'weekly',weeks:[1,2]}))
  const plan={id,start,goals:[{id:'g',title:'Read',tactics:tasks}]}
  const {server,mac,phone}=journal({...sample,twelveWeekPlans:{[id]:plan}})
  const mark=(tactic,week,done=true)=>({type:'tacticCheck',id,start,tactic,title:tactic,week,done})
  const a=await mac.launch(), b=await phone.launch()
  phone.online=false
  await b.enqueue(mark('a',1))
  await b.enqueue(mark('a',2))
  await b.enqueue(mark('a',1,false))
  await a.enqueue(mark('b',1))
  await a.sync()
  phone.online=true
  const c=await phone.launch()
  assert.equal(c.view.conflicts.length,0)
  const saved=()=>server.data.twelveWeekPlans[id]
  assert.deepEqual(saved().goals[0].tactics.map(t=>t.completedWeeks),[[2],[1]])
  await a.sync()
  const updated=copy(saved())
  updated.goals[0].tactics[0].weeks=[2]
  await a.enqueue({type:'twelveWeekPlan',before:copy(saved()),value:updated,id})
  await a.sync()
  await c.enqueue(mark('a',1))
  await c.sync()
  assert.equal(c.view.conflicts.length,1)
  await c.choose(0,false)
  assert.deepEqual(saved(),updated)
  assert.deepEqual(server.data.events,sample.events)
})

test('Weekly Review preserves offline notes and flags concurrent changes to the same week',async()=>{
  const id='cycle-'+'a'.repeat(32)
  const {server,mac,phone}=journal({...sample,twelveWeekPlans:{[id]:{id,start:'2026-12-28',goals:[]}}})
  const review=(week,wins,before=null)=>({type:'cycleReview',id:id+':'+week,before,value:{wins,obstacles:'',adjustment:''}})
  const a=await mac.launch(),b=await phone.launch()
  phone.online=false
  await b.enqueue(review(1,'Walk'))
  await a.enqueue(review(2,'Read'))
  await a.sync()
  phone.online=true
  const c=await phone.launch()
  await a.sync()
  const saved=()=>server.data.cycleReviews
  assert.equal(saved()[id+':2'].wins,'Read')
  const first=copy(saved()[id+':1'])
  assert.equal(first.wins,'Walk')
  await a.enqueue(review(1,'Trail',first))
  await a.sync()
  await c.enqueue(review(1,'Park',first))
  await c.sync()
  assert.equal(c.view.conflicts.length,1)
  await c.choose(0,false)
  assert.equal(saved()[id+':1'].wins,'Trail')
})

test('12-Week Review survives an offline restart and protects concurrent reviews',async()=>{
  const id='cycle-'+'a'.repeat(32)
  const plan={id,start:'2026-12-28',goals:[]}
  const {server,mac,phone}=journal({...sample,twelveWeekPlans:{[id]:plan}})
  const review=(learned,before=null)=>({type:'finalReview',id,before,value:{accomplished:'',learned,next:'',outcomes:{}}})
  const a=await mac.launch(),b=await phone.launch()
  phone.online=false
  await b.enqueue(review('Walk'))
  phone.online=true
  const c=await phone.launch()
  await a.sync()
  const first=copy(server.data.finalReviews[id])
  assert.equal(first.learned,'Walk')
  await a.enqueue(review('Trail',first))
  await a.sync()
  await c.enqueue(review('Park',first))
  await c.sync()
  assert.equal(c.view.conflicts.length,1)
  await c.choose(0,false)
  assert.equal(server.data.finalReviews[id].learned,'Trail')
  assert.deepEqual(server.data.twelveWeekPlans[id],plan)
})
