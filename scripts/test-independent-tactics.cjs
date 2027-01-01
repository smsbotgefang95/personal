const assert = require('node:assert/strict')
const vm = require('node:vm')
const source = require('node:fs').readFileSync('ios/LifeEvents/Web/journal.js','utf8')
const tactic = {id:'a',title:'Plan',weeks:[1,2]}
const plan = {id:'p',start:'2027-01-01',goals:[{tactics:[tactic]}]}
const item = {title:'Plan',tacticLink:'p/2027-01-01/1/a',status:'Completed'}
const context = {
  replica:{view:{data:{focus:{'day:2027-01-01':{items:[item]}}}}},
  cycleDate:()=>plan.start,weekNumbers:[1,2],saving:false,scroller:{scrollTop:0},
  state:{score:{plan,week:1,tasks:[tactic]}},
  savePlanEdit:async patch=>{
    assert.equal(patch.type,'tacticCheck')
    tactic.completedWeeks=patch.done?[patch.week]:[]
    return true
  },render(){},main:{querySelectorAll:()=>[]}
}
const {cycleScores,scoreCheck} = vm.runInNewContext(
  source.match(/  (?:function focusCompletion|const tacticDone)[\s\S]*?(?=  function weeklyScore)/)[0]+
  source.match(/  async function scoreCheck[\s\S]*?\n  }/)[0]+'\n;({cycleScores,scoreCheck})',context)
async function test(){
  const counts=()=>Array.from(cycleScores(plan,2).weeks,w=>w.count)
  assert.deepEqual(counts(),[0,0])
  await scoreCheck('a')
  assert.deepEqual(counts(),[1,0])
  assert.equal(item.status,'Completed')
  item.status='Open'
  assert.deepEqual(counts(),[1,0])
  item.status='Completed'
  await scoreCheck('a')
  assert.deepEqual(counts(),[0,0])
  assert.equal(item.status,'Completed')
}
test().catch(error=>{console.error(error);process.exitCode=1})
