// NODE_PATH=<test-prefix>/node_modules node --test ios/Tests/CompassPlanTests.cjs
// jsdom only. No network, real journal, account or device.
const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {JSDOM} = require('jsdom')

function fixture(t) {
  const {window:w} = new JSDOM('<main></main>', {runScripts:'outside-only'})
  t.after(()=>w.close())
  for (const file of ['people.js','assessment.js','compass-plan.js','compass.js'])
    w.eval(fs.readFileSync(path.join(__dirname,'../LifeEvents/Web',file),'utf8'))
  const areas = w.LifeAssessment.areas, root = w.document.querySelector('main')
  const find = s => root.querySelector(s)
  const click = key => find('[data-cp="'+key+'"]').click()
  const value = name => find('[name="'+name+'"]').value
  const set = (name,v) => {
    const field = find('[name="'+name+'"]')
    field.value=v
    field.dispatchEvent(new w.Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}))
  }
  const calls = {scheduled:[]}
  const options = {
    today:'2028-02-15', areas, goals:[{id:'goal-12',title:'Goal <test> & now'}],
    commitments:[{id:'habit-1',title:'Act & see'}],
    record:{id:'assess-98',level:'Deep',date:'2027-12-31',scores:{career:0},
      priorities:['career','caregiving','quality'], dimensions:{career:[0,null,1,6,2,8]}, improve:'<img src="invalid">'},
    plans:[], onSave:p=>{calls.saved=p}, onActivate:p=>{calls.scheduled.push(p)},
    onDraft:p=>{calls.draft=p}, onClose:()=>{}
  }
  const mount = overrides => w.CompassPlan.mount(root,{...options,...overrides})
  const plan = {id:'plan-'+'a'.repeat(32),area:'career',dimension:'Independence',
    annual:'Year',quarter:'Quarter',month:'Month',week:'Week',task:'Day',
    date:'2028-02-02',due:'2028-02-29',goal:'',commitment:'',assessment:''}
  return {w,areas,root,find,click,set,value,calls,mount,plan}
}
const tick = () => new Promise(resolve=>setImmediate(resolve))

test('all 71 active suggestions span five horizons, are editable and require opt-in', async t=>{
  const {w,areas,mount,find,click,value,set,calls}=fixture(t)
  const firstActions=new Set()
  for (const a of areas) for (const d of a.dims.filter(Boolean)) {
    const p=w.CompassPlan.suggest(a,d.name)
    for (const k of ['annual','quarter','month','week','task'])
      assert(p[k].trim().length>0 && p[k].length<=200 && !p[k].includes('undefined'))
    firstActions.add(p.task)
  }
  assert.equal(firstActions.size,71)
  mount()
  assert(!find('img'))
  click('start')
  assert.equal(value('due'),'2028-02-29')
  assert.match(find('[name=dimension]').textContent,/0\/10/)
  assert.match(find('[name=dimension]').textContent,/N\/A/)
  set('dimension','Independence')
  set('month','My own milestone')
  click('suggest')
  assert.match(value('task'),/lead follow-up/)
  assert.equal(calls.draft.assessment,'assess-98')
  set('dimension','Workload')
  assert.doesNotMatch(value('task'),/lead follow-up/)
  assert.equal(value('month'),'My own milestone')
  set('goal','goal-12')
  assert.equal(value('annual'),'Goal <test> & now')
  set('commitment','habit-1')
  assert(!calls.saved)
  assert.equal(calls.scheduled.length,0)
  click('save')
  await tick()
  assert.equal(calls.saved.commitment,'habit-1')
  assert.equal(calls.scheduled.length,0)
  set('date','2028-03-01')
  click('activate')
  assert.match(find('[role=alert]').textContent,/date/)
  set('date','2028-02-14')
  click('activate')
  assert.equal(calls.scheduled.length,0)
  set('date','2028-02-15')
  click('activate')
  click('activate')
  await tick()
  assert.equal(calls.scheduled.length,1)
  assert.equal(calls.scheduled[0].task,calls.saved.task)
})

test('a moved action uses its current date, draft edits preserve milestones and errors stay visible', async t=>{
  const {mount,find,click,set,calls,plan}=fixture(t)
  mount({plans:[{...plan,scheduledDate:'2028-02-18',status:'Scheduled'}],
    onActivate:async()=>{throw Error('Day is <full>')}})
  assert.match(find('.cp-summary').textContent,/Moved to Feb 18, 2028/)
  assert(!find('.cp-summary .cp-note'))
  click('next')
  assert.equal(calls.draft.task,'')
  assert.equal(calls.draft.week,plan.week)
  set('task','Some change')
  click('activate')
  await tick()
  assert.equal(find('[role=alert]').textContent,'Day is <full>')
  click('back')
  click('discard')
  await tick()
  assert.equal(calls.draft,null)
  mount({plans:[plan,{...plan,id:'plan2',area:'love'},{...plan,id:'plan3',area:'emotional'}]})
  assert(!find('[data-cp=add]'))
  assert(!find('[data-cp=start]'))
})

test('archive confirmation is outside the disabled editor and cancel leaves the plan alone', async t=>{
  const {w,root,find,click,plan}=fixture(t)
  const data={compassPlans:{[plan.id]:plan}}
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  w.HTMLDialogElement.prototype.close=function(){
    this.open=false
    this.dispatchEvent(new w.Event('close'))
  }
  w.CompassFlow.mount(root,{view:'lifePlan',replica:{view:{data}},now:'2028-02-15',drafts:{}})
  click('archive')
  assert.equal(find('.cp-view').inert,true)
  assert.equal(find('dialog').open,true)
  assert.equal(find('dialog').closest('.cp-view'),null)
  find('dialog button').click()
  await tick()
  assert.equal(find('.cp-view').inert,false)
  assert.equal(find('dialog'),null)
  assert.equal(data.compassPlans[plan.id].archived,undefined)
})

test('schedule replay is idempotent and a competing daily edit leaves every linked record untouched', t=>{
  const Journal = require('../LifeEvents/Web/model.js')
  const {w,plan}=fixture(t)
  w.Journal=Journal
  const {data}=Journal.initial(), day='day:'+plan.date
  let seq=0
  const op=JSON.parse(JSON.stringify(w.CompassFlow.operation(plan,'activate',{
    data,now:plan.date,stories:[],drafts:{},planId:prefix=>prefix+'-'+String(++seq).padStart(32,'0'),
    reviewPeriod:kind=>({start:kind==='Weekly'?'2028-01-31':'2028-01-01'})
  })))
  const apply=data=>Journal.project({data,pending:[op]})
  const saved=apply(data)
  assert.equal(saved.conflicts.length,0)
  assert.equal(saved.data.focus[day].items[0].title,plan.task)
  assert.equal(saved.data.goals[op.value.goal].steps,plan.month)
  assert.deepEqual(saved.data.dashboardSettings['focus:2028-01-01'].items,[plan.quarter])
  assert.deepEqual(apply(saved.data),saved)
  const edited={...data,focus:{[day]:{updated:plan.date,answers:[],history:[],
    items:[{id:'unrelated',title:'An existing intention',status:'Unfinished'}]}}}
  const expected=structuredClone(edited)
  const conflict=apply(edited)
  assert.equal(conflict.conflicts.length,1)
  assert.equal(conflict.conflicts[0].id,plan.id)
  assert.deepEqual(conflict.data,expected)
})
