// node --test ios/Tests/LifeAssessmentTests.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const target = {window:{}}
runInNewContext(readFileSync(join(__dirname,'../LifeEvents/Web/people.js'),'utf8'),target)
runInNewContext(readFileSync(join(__dirname,'../LifeEvents/Web/assessment.js'),'utf8'),target)
const {areas, create, recommended, average, valid} = target.window.LifeAssessment

test('Life Compass uses the same twelve areas and 71 active dimensions in every detailed review', () => {
  assert.equal(areas.length,12)
  assert.equal(areas.find(a=>a.id==='caregiving').name,'Parent')
  assert.equal(new Set(areas.map(a=>a.id)).size,12)
  assert.equal(new Set(areas.flatMap(a=>a.dims.filter(Boolean).map(d=>d.question))).size,71)
  for (const a of areas) {
    assert.ok(a.name && a.question && a.journal)
    assert.equal(a.dims.length,6)
    if(a.id==='health') assert.equal(a.dims[1],null)
    const active=a.dims.filter(Boolean)
    assert.equal(new Set(active.map(d=>d.name)).size,a.id==='health'?5:6)
    assert.ok(active.every(d=>d.zh && d.question.endsWith('?')))
  }
  for(const [id, labels] of [
    ['character','Discipline,Order,Generosity,Humor,Moderation,Resolution'],
    ['spiritual','Existence,Consciousness,Mortality,Meaning,Acceptance,Wisdom'],
    ['caregiving','Companionship,Communication,Support,Patience,Experiences,Appreciation'],
    ['career','Profitability,Independence,Efficiency,Enjoyment,Flexibility,Workload'],
    ['quality','Environment,Travel,Leisure,Experiences,Simplicity,Creativity']
  ]) assert.equal(areas.find(a=>a.id===id).dims.map(d=>d.name).join(','),labels)
})

test('One suggested level per month with deep replacing the last full review', () => {
  const months=Array.from({length:12},(_,i)=>'2027-'+String(i+1).padStart(2,'0')+'-01')
  assert.deepEqual(months.map(recommended),[
    'Quick','Quick','Full','Quick','Quick','Full','Quick','Quick','Full','Quick','Quick','Deep'
  ])
  assert.equal(create('2027-12-30','Quick').level,'Quick')
})

test('Missing scores block completion while numeric zero and intentional N/A survive serialization', () => {
  const r = create('2027-01-31','Quick')
  r.overall=0
  for(const a of areas) r.scores[a.id]=null
  assert.equal(valid(r),false)
  r.scores.career=8
  r.scores.health=0
  assert.equal(average(Object.values(r.scores)),4)
  assert.equal(average([null,null]),null)
  assert.equal(valid(JSON.parse(JSON.stringify(r))),true)
  assert.equal(r.overall,0)
  for (const v of [undefined,'',-1,11,0.5,false]) {
    assert.equal(valid({...r,scores:{...r.scores,career:v}}),false)
  }
  assert.equal(valid({...r,date:'2027-02-31'}),false)
  assert.equal(valid({...r,goals:{}}),false)
})

test('Detailed scores and planning choices are validated separately from satisfaction', () => {
  const r = create('2027-12-30')
  r.overall=9
  for (const {id} of areas) {
    r.scores[id]=8
    r.dimensions[id]=[null,5,6,7,0,2]
    r.alignment[id]=10
    r.progress[id]='Improving'
    r.priority[id]='Medium'
  }
  assert.equal(valid(r),true)
  assert.equal(average(r.dimensions.career),4)
  assert.equal(r.scores.career,8)
  assert.equal(r.overall,9)
  for(const invalid of [['bad'],['love','love'],['love','career','health','vision']])
    assert.equal(valid({...r,priorities:invalid}),false)
  const copy=JSON.parse(JSON.stringify(r))
  copy.dimensions.career[2]=''
  assert.equal(valid(copy),false)
  copy.dimensions.career[2]=null
  assert.equal(valid(copy),true)
  copy.progress.career=''
  assert.equal(valid(copy),false)
})

function completedRatings(level='Deep') {
  const r=create('2026-12-19',level)
  r.overall=7
  for(const {id} of areas) {
    r.scores[id]=id==='career'?1:8
    r.dimensions[id]=[1,5,6,7,null,2]
    r.alignment[id]=6
    r.progress[id]='Stable'
    r.priority[id]=id==='career'?'High':'Medium'
  }
  return r
}

function openDraft(draft,records=[]) {
  const root={querySelector:()=>null}
  target.window.LifeAssessment.mount(root,{today:draft.date,draft,records,openId:'draft'})
  return root.innerHTML
}

test('Review and saved assessment keep the wheel without automatic insights',()=>{
  const record=completedRatings()
  delete record.step
  const root={querySelector:()=>null}
  target.window.LifeAssessment.mount(root,{today:record.date,records:[record],openId:record.id})
  assert.match(root.innerHTML,/Saved · Deep/)
  const review=openDraft({...record,step:17,hasResultsStep:true})
  assert.match(review,/Review before saving/)
  for(const html of [review,root.innerHTML]) {
    assert.match(html,/Life wheel/)
    assert.doesNotMatch(html,/la-insights/)
  }
})

test('in-progress Deep step 15 shows ratings first and preserves previously typed answers',()=>{
  const draft={...completedRatings(),step:14,values:'Learn every day',goals:'Write a book'}
  const prior={...completedRatings(),id:'assess-prior',date:'2026-09-30'}
  prior.scores.career=4
  const before=JSON.stringify(draft)
  const results=openDraft(draft,[prior])
  assert.match(results,/Step 15 of 18/)
  assert.match(results,/name="overall".*Area average.*Dimension average.*aria-label="Rating guide"/s)
  assert.match(results,/<h2>Assessment results<\/h2>/)
  assert.match(results,/Lowest satisfaction in Career/)
  assert.match(results,/High priority — Career/)
  assert.match(results,/Career, 1, change -3/)
  assert.doesNotMatch(results,/Learn every day|Write a book|<textarea|data-la="save"/)
  assert.equal(JSON.stringify(draft),before)
  assert.match(openDraft({...draft,step:15}),/<h2>Looking ahead<\/h2>/)
  assert.match(openDraft({...draft,step:16}),/<h2>Review before saving<\/h2>/)
})

test('Core values stay hidden in annual review, preview and saved assessments',()=>{
  const draft={...completedRatings(),values:'Learn every day',goals:'Write a book'}
  const root={querySelector:()=>null}
  const before=JSON.stringify(draft)
  target.window.LifeAssessment.mount(root,{today:draft.date,records:[draft],openId:draft.id})
  assert.doesNotMatch(root.innerHTML,/Write a book/)
  assert.doesNotMatch(root.innerHTML,/Core values|Learn every day/)
  assert.equal(JSON.stringify(draft),before)
  const continued=openDraft({...draft,hasResultsStep:true,step:15})
  assert.match(continued,/<h2>A year ahead<\/h2>/)
  assert.doesNotMatch(continued,/Core values|Learn every day/)
  assert.doesNotMatch(openDraft({...draft,step:16}),/Core values|Learn every day/)
  assert.match(continued,/Write a book/)

})

test('Full results follow applicable areas, drop hidden scores and never bypass an unfinished rating',()=>{
  const draft={...completedRatings('Full'),step:13,giving:'Hidden note'}
  draft.scores.financial=null
  const results=openDraft(draft)
  assert.match(results,/Step 14 of 16/)
  assert.match(results,/<h2>Assessment results<\/h2>/)
  assert.equal((results.match(/class="la-row"/g)||[]).length,12)
  const groups = [...results.matchAll(/<div role="radiogroup"[^>]*>([\s\S]*?)<\/div>/g)]
  assert.equal(groups.length,12)
  for (const [,row] of groups) {
    assert.deepEqual([...row.matchAll(/value="([^"]+)"/g)].map(m=>m[1]),Array.from({length:10},(_,i)=>String(i+1)))
  }
  assert.doesNotMatch(results,/name="scores:[^"]+" value="na"|N\/A · Not applicable/)
  assert.doesNotMatch(results,/name="scores:financial" value="[^"]+" checked/)
  assert.equal(draft.scores.financial,null)
  assert.doesNotMatch(results,/Hidden note|Financial ·/)
  assert.match(openDraft({...draft,step:14}),/<h2>Review before saving<\/h2>/)
  assert.match(openDraft({...draft,step:14,hasResultsStep:true}),/<h2>Looking ahead<\/h2>/)
  draft.dimensions.career[0]=''
  const incomplete=openDraft(draft)
  assert.match(incomplete,/<h2><span class="area-name">Career<\/span><\/h2>/)
  assert.doesNotMatch(incomplete,/Assessment results|data-la="save"/)
})

test('Life wheel selects a Life Area accent by score band for every wedge',t=>{
  target.window.lifeAreaAccent = name => ' data-accent="'+name+'"'
  const palette = {Love:'#da413c',Financial:'#e5b400',Health:'#4da888'}
  target.window.lifeAreaColor = name => palette[name]
  t.after(()=>{delete target.window.lifeAreaAccent; delete target.window.lifeAreaColor})
  for (let value=1; value<=10; value++) {
    const accent = value<=3 ? 'Love' : value<=7 ? 'Financial' : 'Health'
    const color = palette[accent]
    const draft={...completedRatings(),step:14}
    for (const id of Object.keys(draft.scores)) draft.scores[id]=value
    const html=openDraft(draft)
    assert.equal(html.split(`value="${value}" checked`).length-1,12)
    assert.ok(html.includes(`Area average</small><span>${value}.0</span>`))
    assert.ok(html.includes(`aria-label="Career, ${value}"`))
    assert.equal(html.split(`fill="${color}">${value} / 10</text>`).length-1,12)
    assert.equal(html.split(`data-accent="${accent}" fill="var(--area-accent, var(--body))"`).length-1,12)
  }
})

test('Edit ratings returns to updated results and preserves reflections',async()=>{
  const draft={...completedRatings(),step:14,values:'Keep this'}
  const root={querySelector:()=>null}
  let saved
  target.window.LifeAssessment.mount(root,{today:draft.date,draft,records:[],openId:'draft',onDraft:r=>{saved=r}})
  const click=async la=>{
    assert.ok(root.innerHTML.includes(`data-la="${la}"`),la)
    await root.onclick({target:{closest:selector=>selector===".la-slice"?null:({dataset:{la}})}})
  }
  assert.doesNotMatch(root.innerHTML,/data-la="edit-ratings"/)
  for(const {id,name} of areas) {
    assert.ok(root.innerHTML.includes(`name="scores:${id}"`))
    assert.ok(root.innerHTML.includes(`aria-label="Details for ${name.replace('&','&amp;')}"`))
  }
  const change=(name,value)=>root.onchange({target:{name,value}})
  change('scores:career','na')
  assert.equal(saved.step,13)
  change('scores:career','9')
  change('overall','8')
  change('alignment:health','8')
  assert.equal(saved.overall,8)
  assert.equal(saved.alignment.health,8)
  assert.equal(saved.step,14)
  assert.match(openDraft(saved),/Highest satisfaction in Career/)
  await click('next')
  assert.match(root.innerHTML,/A year ahead/)
  assert.equal(saved.values,'Keep this')
  assert.equal(saved.revising,undefined)
})

test('Health & Fitness editor shows the area, alignment and five active scores',()=>{
  const draft={...completedRatings(),step:14}
  draft.scores.health=7
  draft.alignment.health=7
  draft.dimensions.health=[7,null,7,7,6,7]
  const details=openDraft(draft)
  assert.equal(details.split('name="dimensions:health:').length-1,5)
  assert.match(details,/name="alignment:health"[^]*?value="7" selected/)
  assert.match(details,/name="dimensions:health:4"[^]*?value="6" selected/)
  assert.match(details,/name="scores:health" value="7" checked/)
})

test('Every rating control offers 1 through 10 and optional ratings retain N/A',()=>{
  const expected=Array.from({length:10},(_,i)=>String(i+1))
  for(const level of ['Quick','Full','Deep']) {
    const draft=completedRatings(level)
    const overall=openDraft(draft)
    assert.deepEqual([...overall.matchAll(/data-la="rate:(\d+)"/g)].map(m=>m[1]),expected)
    assert.match(overall,/1 · Completely dissatisfied/)
    assert.match(overall,/10 · Completely satisfied/)
    let count=0
    for(let step=1;step<=(level==='Quick'?1:13);step++) {
      const html=openDraft({...draft,step})
      assert.doesNotMatch(html,/<select name="(?:scores|dimensions|alignment|progress|priority):/)
      if(step>1) {
        for(const field of ['progress','priority']) {
          const options=[...html.matchAll(new RegExp(`type="radio" name="${field}:([^"]+)" value="([^"]+)"( checked)?`, 'g'))]
          assert.deepEqual(options.map(m=>m[2]),field==='progress'?['Declining','Stable','Improving']:['High','Medium','Low'])
          assert.deepEqual(options.filter(m=>m[3]).map(m=>m[2]),[draft[field][options[0][1]]])
        }
      }
      for(const [,options] of html.matchAll(/<div class="la-number-line">(.*?)<\/div>/g)) {
        assert.deepEqual([...options.matchAll(/type="radio" name="(?:scores|dimensions|alignment):[^"]+" value="([^"]*)"/g)].map(m=>m[1]),[...expected,'na'])
        assert.equal(options.match(/ checked/g)?.length,1)
        count++
      }
    }
    assert.equal(count,level==='Quick'?12:12+71+12)
  }
})

test('Saved assessment hides quarterly reflections without deleting them',()=>{
  const record={...completedRatings(),preserve:'Keep reading',improve:'Sleep more',release:'Less clutter'}
  delete record.step
  const before=JSON.stringify(record)
  const root={querySelector:()=>null}
  target.window.LifeAssessment.mount(root,{today:record.date,records:[record],openId:record.id})
  assert.match(root.innerHTML,/Saved · Deep/)
  assert.doesNotMatch(root.innerHTML,/Keep reading|Sleep more|Less clutter|<strong>(Preserve|Improve|Release)<\/strong>/)
  assert.equal(JSON.stringify(record),before)
})

test('Saved zeros still render and count while unfinished zeros require a new choice',()=>{
  const record=completedRatings()
  delete record.step
  record.overall=0
  record.scores.health=0
  record.dimensions.health=[0,null,4,4,4,8]
  record.alignment.health=0
  const before=JSON.stringify(record)
  const root={querySelector:()=>null}
  target.window.LifeAssessment.mount(root,{today:record.date,records:[record],openId:record.id})
  assert.match(root.innerHTML,/Saved · Deep/)
  assert.match(root.innerHTML,/la-low\)">0 \/ 10/)
  assert.match(root.innerHTML,/<dt>Average<\/dt><dd[^>]+>4.0<\/dd>[^]*?<dt>Alignment<\/dt><dd[^>]+>0<\/dd>/)
  const draft={...JSON.parse(before),step:14}
  assert.match(openDraft(draft),/Previous rating was 0/)
  draft.overall=1
  assert.match(openDraft(draft),/Choose \(previously 0\)/)
  draft.scores.health=1
  assert.equal(openDraft(draft).split('Choose (previously 0)').length-1,2)
  assert.equal(JSON.stringify(record),before)
})

test('Review opens an area directly and returns with the draft intact',async()=>{
  const draft={...completedRatings(),step:17,hasResultsStep:true,goals:'Keep this',direction:'Private direction',vision:'Private vision',giving:'Giving response'}
  const root={querySelector:()=>null}
  let saved
  target.window.LifeAssessment.mount(root,{today:draft.date,draft,records:[],openId:'draft',onDraft:r=>{saved=r}})
  assert.doesNotMatch(root.innerHTML,/name="jump"/)
  const action=root.innerHTML.match(/data-la="(edit:\d+)" aria-label="Edit Career dimensions"/)[1]
  const click=la=>root.onclick({target:{closest:s=>s===".la-slice"?null:({dataset:{la}})}})
  await click(action)
  assert.equal(areas[saved.step-2].id,'career')
  assert.match(root.innerHTML,/Return to review/)
  await click('review')
  assert.match(root.innerHTML,/Review before saving/)
  assert.doesNotMatch(root.innerHTML,/Private direction|Private vision|Keep this/)
  assert.match(root.innerHTML,/Giving response/)
  assert.equal(saved.direction,draft.direction)
  assert.equal(saved.vision,draft.vision)
  assert.equal(saved.goals,'Keep this')
})
