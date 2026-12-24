const assert = require('node:assert/strict')
const {JSDOM} = require('jsdom')
const w = new JSDOM('<main></main>',{runScripts:'outside-only'}).window
const main = w.document.querySelector('main')
const create = w.eval(require('node:fs').readFileSync(__dirname+'/../LifeEvents/Web/tag-manager.js','utf8')+'\ncreateTagManager')
w.orderLifeAreas = items => items.sort()
const data = {events:[],tagCatalog:[
  {name:'Fitness',area:'Health'}, {name:'Routine',area:'Health'},
  {name:'Cardio',parents:['Fitness','Routine']}, {name:'Humor',area:'Character'}, {name:'Other'}
]}
const replica = {view:{data},cache:{revision:1,pending:[]}}
const btn = (action,label,cls,value,attrs='') => `<button data-do="${action}" class="${cls}" ${attrs}>${label}</button>`
const render = () => { main.innerHTML = manager.show(); manager.filterBrowser() }
const manager = create({areas:['Health','Character'],replica,btn,esc:String,cover(){},render,main})
async function test() {
  render()
  assert.equal(main.querySelectorAll('section').length,3)
  await manager.act('tmArea','Health')
  assert.equal(main.querySelectorAll('section:not([hidden])').length,1)
  manager.input({id:'tm-query',value:'cardio'})
  assert.equal(main.querySelectorAll('[data-path]:not([hidden])').length,2)
  await manager.act('tmSelect','Cardio')
  assert.ok(main.querySelector('#tm-name') && main.textContent.includes('Cardio'))
  await manager.act('tmCancel')
  assert.equal(main.querySelector('#tm-query').value,'cardio')
  await manager.act('tmLayout')
  assert.equal(main.querySelectorAll('.tm-item').length,5)
  await manager.act('tmStart')
  assert.equal(main.querySelectorAll('[data-tag-choice]').length,5)
}
test().catch(error=>{console.error(error);process.exitCode=1})
