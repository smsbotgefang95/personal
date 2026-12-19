// node --test ios/Tests/LifeAssessmentTests.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const target = {window:{}}
runInNewContext(readFileSync(join(__dirname,'../LifeEvents/Web/assessment.js'),'utf8'),target)
const {areas, create, recommended, average, valid} = target.window.LifeAssessment

test('Life Compass uses the same twelve areas and six dimensions in every detailed review', () => {
  assert.equal(areas.length,12)
  assert.equal(new Set(areas.map(a=>a.id)).size,12)
  assert.equal(new Set(areas.flatMap(a=>a.dims.map(d=>d.question))).size,72)
  for (const a of areas) {
    assert.ok(a.name && a.question && a.journal)
    assert.equal(new Set(a.dims.map(d=>d.name)).size,6)
    assert.ok(a.dims.every(d=>d.zh && d.question.endsWith('?')))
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
