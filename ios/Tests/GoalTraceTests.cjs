// Simulated focus drafts and offline records. No journal or account access.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {JSDOM}=require('jsdom')
const Journal=require('../LifeEvents/Web/model.js')
const date='2028-02-14'
const day='day:'+date, week='week:'+date

function fixture(t) {
  const {window:w}=new JSDOM('<main></main>',{runScripts:'outside-only'})
  t.after(()=>w.close())
  w.Journal=Journal
  w.orderLifeAreas=xs=>xs
  for (const file of ['compass.js','focus.js'])
    w.eval(fs.readFileSync(path.join(__dirname,'../LifeEvents/Web',file),'utf8'))
  const root=w.document.querySelector('main')
  const find=s=>root.querySelector(s)
  const ids=action=>Array.from(root.querySelectorAll('.lc-plan-trace [data-do="'+action+'"]'),b=>b.dataset.value)
  const goals={vision:{title:'Own my time'}}
  const goalIds=Journal.goalHorizons.map((h,i)=>'goal-'+i)
  Journal.goalHorizons.forEach((h,i)=>{
    goals[goalIds[i]]={title:h+' <project>',horizon:h,parentGoal:goalIds[i-1]||'vision',status:'Active'}
  })
  const data={goals,focus:{},valuesLibrary:{
    'goal:vision':{refs:['care']}, 'goal:goal-1':{refs:['care','rule','missing']},
    care:{kind:'value',title:'Care'}, growth:{kind:'value',title:'Growth'},
    rule:{kind:'principle',title:'Keep learning',refs:['growth']}
  }}
  const esc=s=>String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
  const btn=(a,h,c,v)=>'<button type="button" data-do="'+a+'" data-value="'+esc(v)+'">'+h+'</button>'
  const link=(a,title,v)=>btn(a,esc(title),'',v)
  const empty=()=>''
  const drafts={}, writes=[]
  function render(view,fromGoal) {
    const focus=w.LifeFocus({
      state:{view,ref:date,fromGoal},now:date,goals,goalIds,data,areas:[],plans:[],stories:[],meta:new Set(),
      drafts,draftsReadable:true,esc,btn,link,reviewPeriod:()=>({start:date,end:date,label:'This period'}),
      adjacentReview:empty,I:empty,cover:empty,longdate:empty,connections:empty,compassLinks:empty,
      undo:empty,change:empty,render:empty,notify:empty,planId:()=> 'item-new',persistDrafts:async()=>true,
      savePlanEdit:async op=>{writes.push(op);Object.assign(data.focus,op.value);return true}
    })
    root.innerHTML=view==='today'?focus.today():focus.page()
    focus.restore()
    return focus
  }
  const trace=x=>{root.innerHTML=w.CompassFlow.trace(data,x,esc,link)}
  return {root,find,ids,render,trace,data,goalIds,drafts,writes,flow:w.CompassFlow}
}

test('Today follows a standalone daily intention through every linked goal, vision and distinct principles and values', async t=>{
  const {find,ids,render,data,writes,goalIds}=fixture(t)
  const focus=render('fwDay','goal-7')
  find('[name=title0]').value='Read chapter one'
  assert.equal(find('.fw-slot select'),null)
  await focus.act('fwSave')
  assert.equal(writes.length,1)
  assert.deepEqual(Object.keys(data.focus),[day])
  assert.equal(data.focus[day].items[0].goal,'goal-7')
  assert.equal(data.focus[day].items[0].priority,'')
  render('today')
  assert.match(find('.lc-plan-trace summary').textContent,/Why this matters/)
  assert.deepEqual(ids('seeGoal'),[...goalIds].reverse().concat('vision'))
  assert.deepEqual(ids('pvDetail'),['rule','care','growth'])
  assert.equal(find('project'),null)
  await render('fwDay').act('fwSave')
  assert.equal(writes.length,1)
})

test('Rescheduled days resolve the original week by ID and can also link a direct goal', t=>{
  const {data,ids,trace,flow}=fixture(t)
  const x={id:'moved',priority:'w',plan:'p'}
  const priority={id:'w',title:'Review notes',goal:'goal-6'}
  data.focus['week:2028-01-31']={items:[priority]}
  data.commitments={p:{plan:{alignment:[{ids:['goal-3']},{independent:true,ids:[]}]}}}
  const priorities=flow.priorityIndex(data)
  assert.equal(flow.goalForItem(data,x),'goal-6')
  x.goal='goal-6'
  assert.deepEqual([...flow.goalIdsForItem(data,x,priorities)],['goal-6'])
  x.goal='goal-7'
  assert.equal(flow.goalForItem(data,x),'goal-7')
  assert.deepEqual([...flow.goalIdsForItem(data,x,priorities)],['goal-7','goal-6'])
  trace(x)
  assert.deepEqual(ids('fwOpen'),['fwWeek:2028-01-31'])
  assert.equal(ids('seeGoal').length,9)
  delete x.goal
  priority.goal='missing'
  assert.equal(flow.goalForItem(data,x),'')
  trace(x)
  assert.deepEqual(ids('seeGoal'),[])
  data.commitments.p.plan.alignment.push({ids:['goal-3']})
  trace(x)
  assert.equal(ids('seeGoal')[0],'goal-3')
})

test('Today shows a linked weekly priority once, including before the first daily intention', t=>{
  const {data,ids,render,root}=fixture(t)
  data.focus[week]={items:[{id:'w',title:'Make space',goal:'goal-6'}]}
  render('today')
  assert.equal(ids('seeGoal')[0],'goal-6')
  assert.match(root.textContent,/Linked priorities this week/)
  data.focus[day]={items:[{id:'d',title:'Work on slides',priority:'w',status:'Unfinished'}]}
  render('today')
  assert.equal(ids('seeGoal').filter(id=>id==='goal-6').length,1)
  assert.doesNotMatch(root.textContent,/Linked priorities this week/)
})

test('Compass plan links and reasons follow the original action snapshot', t=>{
  const {data,ids,trace,root}=fixture(t)
  data.compassPlans={p:{id:'p',dayItem:'later',week:'New work',history:[{
    id:'p',dayItem:'original',week:'Review',quarter:'Prototype',month:'Outline',due:date,
    annual:'Original title',goal:'goal-2',dimension:'Independence',assessment:'a'
  }]}}
  data.lifeAssessments={a:{}}
  trace({id:'original',compass:'p'})
  assert.match(root.textContent,/Independence.*Review.*Outline.*Prototype.*Original title/)
  assert.doesNotMatch(root.textContent,/New work/)
  assert.deepEqual(ids('lifeAssessment'),['a'])
  assert.deepEqual(ids('lifePlan'),['p'])
  assert.equal(ids('seeGoal')[0],'goal-2')
  data.compassPlans.p.archived=true
  trace({id:'original',compass:'p'})
  assert.deepEqual(ids('lifePlan'),[])
  trace({id:'unrelated',compass:'p'})
  assert.equal(root.innerHTML,'')
})

for(const [view,key,id] of [['fwWeek',week,'goal-6'],['fwDay',day,'goal-7']])
  test(view+' uses the first empty slot, preserves drafts and never silently creates an item', async t=>{
    const {data,drafts,render,writes,find,ids}=fixture(t)
    const first={id:'first',title:'Existing',status:'Unfinished',plan:'',priority:''}
    data.focus[key]={items:[first],answers:[]}
    render(view,'goal-1')
    assert.equal(find('[name=title1]').value,'')
    assert.equal(find('[name=goal1]').value,'goal-1')
    const draftKey='focus:'+view+':'+date
    drafts[draftKey]={base:data.focus[key],carry:[],fields:{title1:'My draft',goal1:'goal-3'}}
    render(view,id)
    assert.equal(find('[name=title1]').value,'My draft')
    assert.equal(find('[name=goal1]').value,'goal-3')
    delete drafts[draftKey]
    const focus=render(view,id)
    assert.equal(find('[name=title0]').value,first.title)
    assert.equal(find('[name=title1]').value,data.goals[id].title)
    assert.equal(find('[name=goal1]').value,id)
    assert.equal(find('[name=goal1]').type,'hidden')
    assert.equal(writes.length,0)
    await focus.act('fwSave')
    assert.equal(writes.length,1)
    assert.equal(data.focus[key].items[1].goal,id)
    render(view)
    assert.equal(ids('seeGoal')[0],id)
    data.focus[key].items.push({...first,id:'third',title:'Third'})
    render(view,'goal-2')
    assert.equal(find('[name=goal2]').value,'')
    assert.equal(find('[name=title2]').value,'Third')
  })

test('Editing daily text retains all existing links without showing link controls', async t=>{
  const {data,render,root,find}=fixture(t)
  const item={id:'old',title:'Original',status:'Unfinished',goal:'goal-7',priority:'past-week',plan:'old-plan'}
  data.focus[day]={items:[item],answers:[],history:[]}
  const focus=render('fwDay')
  assert.doesNotMatch(root.textContent,/Add optional links|Supporting goal|Weekly priority/)
  assert.equal(find('.fw-slot select'),null)
  find('[name=title0]').value='Edited'
  await focus.act('fwSave')
  assert.deepEqual({...data.focus[day].items[0]},{...item,title:'Edited'})
})

test('Weekly edits keep all saved links and expose only life area and progress selectors', async t=>{
  const {data,render,root,find}=fixture(t)
  const item={id:'first',title:'Original',status:'Unfinished',area:'',goal:'retired',quarter:'A & B',lesson:'old-lesson',plan:'old-plan'}
  data.focus[week]={items:[item],answers:[],history:[]}
  const focus=render('fwWeek')
  assert.doesNotMatch(root.textContent,/Add optional links|Supporting goal/)
  assert.deepEqual([...find('.fw-slot').querySelectorAll('select')].map(el=>el.name),['area0','status0'])
  find('[name=title0]').value='Edited'
  await focus.act('fwSave')
  assert.deepEqual({...data.focus[week].items[0]},{...item,title:'Edited'})
})
