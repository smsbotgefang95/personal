// node --test ios/Tests/GoalHierarchyTests.cjs
const {test} = require('node:test')
const assert = require('node:assert/strict')
const J = require('../LifeEvents/Web/model.js')

const goal = (horizon,parentGoal) => ({
  title:horizon, horizon, history:[], linkedIds:[], status:'Active',
  ...(parentGoal===undefined?{}:{parentGoal})
})
const edit = (id,before,value) => ({type:'goal',id,before,value})
const cache = (goals,...pending) => ({
  revision:1, pending,
  data:{...J.initial().data,events:[{id:'e',date:'2026-12-19'}],goals}
})
function rebase(local,goals) {
  return J.rebase(local,{revision:2,data:{...local.data,goals}})
}
function expectBlocked(local) {
  const view=J.project(local)
  assert.deepEqual(view.data,local.data)
  assert.equal(view.conflicts.length,1)
  assert.equal(view.conflicts[0].field,'id')
  assert.ok(view.conflicts[0].goalLinkError)
  assert.throws(()=>J.resolve(local,0,true))
  assert.deepEqual(J.resolve(local,0,false).pending,[])
}

test('Vision to daily goals, optional tiers and unlinked legacy goals',()=>{
  assert.deepEqual(J.goalHorizons,['Ten years','Five years','Three years','Annual','Quarterly','Monthly','Weekly','Daily'])
  const path=['vision',...J.goalHorizons.map((_,i)=>'goal-'+i)]
  const ops=J.goalHorizons.map((h,i)=>edit(path[i+1],null,goal(h,path[i])))
  const goals={vision:{title:'Explore',history:[],linkedIds:[]},'goal-a':goal('Annual')}
  const local=cache(goals,...ops)
  const {data,conflicts}=J.project(local)
  assert.deepEqual(conflicts,[])
  assert.deepEqual(J.goalPath(data.goals,path.at(-1)),[...path].reverse())
  assert.deepEqual(J.goalPath(data.goals,'goal-a'),['goal-a'])
  assert.deepEqual(goals,local.data.goals)
  assert.deepEqual(Object.keys(goals),['vision','goal-a'])
  assert.deepEqual(rebase(local,data.goals).pending,[]) // Lost acknowledgement
  const daily=data.goals[path.at(-1)]
  for (const parent of ['goal-0','goal-2','vision','']) {
    const view=J.project(cache(data.goals,edit(path.at(-1),daily,{...daily,parentGoal:parent})))
    assert.deepEqual(view.conflicts,[])
    assert.deepEqual(J.goalPath(view.data.goals,path.at(-1)),[path.at(-1),...J.goalPath(data.goals,parent)])
  }
})

test('Links reject missing goals, cycles and equal or reversed horizons even across custom dates',()=>{
  const goals={'goal-a':goal('Annual'),'goal-b':goal('Custom','goal-a'),'goal-c':goal('Monthly','goal-b')}
  for(const parent of ['goal-d','goal-0','constructor',{},'goal-a','goal-b','goal-c'])
    expectBlocked(cache(goals,edit('goal-d',null,goal('Annual',parent))))
  assert.equal(J.canParentGoal(goals,'goal-d','Weekly','goal-b'),true)
  assert.equal(J.canParentGoal(goals,'vision',undefined,'goal-a'),false)
  assert.equal(J.canSetGoalHierarchy(goals,'goal-a','Monthly',''),false)
  assert.equal(J.canSetGoalHierarchy(goals,'goal-b','Three years','goal-a'),false)
  assert.equal(J.canSetGoalHierarchy(goals,'goal-b','Quarterly','goal-a'),true)
  const broken={'goal-a':goal('Custom','goal-b'),'goal-b':goal('Custom','goal-a'),'goal-c':goal('Annual','goal-f')}
  assert.deepEqual(J.goalPath(broken,'goal-a'),['goal-a','goal-b'])
  assert.deepEqual(J.goalPath(broken,'goal-c'),['goal-c'])
  assert.deepEqual(J.goalPath(broken,'goal-f'),[])
  for(const parent of ['goal-a','goal-c'])
    assert.equal(J.canParentGoal(broken,'goal-d','Daily',parent),false)
  const repaired=J.project(cache(broken,edit('goal-a',broken['goal-a'],goal('Custom',''))))
  assert.deepEqual(repaired.conflicts,[])
  assert.deepEqual(J.goalPath(repaired.data.goals,'goal-b'),['goal-b','goal-a'])
  assert.deepEqual(repaired.data.goals['goal-c'],broken['goal-c'])
})

test('Offline moves recheck both parent and descendant links against the new graph',()=>{
  const a=goal('Annual'),b=goal('Custom'),c=goal('Custom','goal-b'),d=goal('Monthly')
  const source={'goal-a':a,'goal-b':b,'goal-c':c,'goal-d':d}
  const local=cache(source,edit('goal-b',b,goal('Custom','goal-a')))
  assert.deepEqual(J.project(local).conflicts,[])
  expectBlocked(rebase(local,{'goal-b':b,'goal-c':c,'goal-d':d}))
  expectBlocked(rebase(local,{...source,'goal-a':goal('Annual','goal-c')}))
  expectBlocked(rebase(local,{...source,'goal-d':goal('Three years','goal-c')}))
  const resized=cache(source,edit('goal-a',a,goal('Weekly')))
  expectBlocked(rebase(resized,{...source,'goal-d':goal('Monthly','goal-a')}))
})

test('A confirmed deletion cannot strand a new child, but an explicit unlink allows deletion',()=>{
  const a=goal('Annual'),b=goal('Weekly','goal-a')
  const remove={type:'deleteGoal',id:'goal-a',before:a}
  const goals={'goal-a':a,'goal-b':b}
  expectBlocked(rebase(cache({'goal-a':a},remove),goals))
  const result=J.project(cache(goals,edit('goal-b',b,goal('Weekly','')),remove))
  assert.deepEqual(result.conflicts,[])
  assert.deepEqual(result.data.goals,{'goal-b':goal('Weekly','')})
  assert.deepEqual(result.data.deletedGoalIds,{'goal-a':true})
})

test('A stale link blocks the entire scheduled plan rather than saving its other changes',()=>{
  const id='plan-'+'0'.repeat(32)
  const plan={type:'compassPlan',id,before:null,
    value:{id,area:'career',annual:'Train',changed:'2026-12-19',history:[]},
    links:[
      {type:'dashboardSetting',id:'focus:2026-10-01',before:null,value:{date:'2026-10-01',history:[],items:['Learn']}},
      edit('goal-1',null,goal('Annual','goal-a'))
    ]}
  const local=cache({'goal-a':goal('Three years')},plan)
  assert.deepEqual(J.project(local).conflicts,[])
  const stale=rebase(local,{'goal-a':goal('Monthly')})
  const view=J.project(stale)
  assert.equal(view.conflicts.length,1)
  assert.deepEqual(view.data,stale.data)
})
