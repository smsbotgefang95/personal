const assert = require('node:assert/strict')
const {JSDOM} = require('jsdom')
const fs = require('node:fs')
const dom = new JSDOM('<main></main>', {runScripts:'outside-only', pretendToBeVisual:true})
const w = dom.window
w.Journal = {entryTags: text => text.split(',').filter(Boolean)}
const source = file => fs.readFileSync(__dirname+'/../LifeEvents/Web/'+file,'utf8')
const graph = w.eval(source('tag-manager.js')+'\ntagGraph')
w.eval(source('people.js'))
const catalog = [{name:'Sleep',parents:['Health','Routine']},{name:'Routine',parents:['Daily']},
  {name:'Health'},{name:'Daily'},{name:'Other'}]
const main = w.document.querySelector('main')
const picker = w.JournalPeople.mount(main,{tagMode:true,tagAreas:new Map([['daily','Home'],['routine','Home'],['sleep','Health'],['health','Health'],['other','Work']]),tagPaths:graph(catalog).paths,
  names:catalog.map(t=>t.name),value:'Other'})
const input = main.querySelector('input')
input.focus()
const rows = () => [...main.querySelectorAll('[role=option]')]
assert.deepEqual(rows().map(r=>r.children[1].textContent),['📁 Daily','📁 Routine','Sleep','📁 Health','Sleep','Other'])
assert.equal(rows()[2].style.paddingInlineStart,'45px')
assert.deepEqual(rows().map(r=>r.querySelector('.lp-tag-area')?.textContent),['Home',undefined,'Health','Health',undefined,'Work'])
input.value = 'sleep'
input.dispatchEvent(new w.Event('input'))
const matches = rows().filter(r=>!r.classList.contains('lp-create'))
assert.deepEqual(matches.map(r=>r.children[1].textContent),['Health › Sleep','Daily › Routine › Sleep'])
assert.ok(matches.every(r=>r.querySelector('.lp-tag-area').textContent==='Health'))
matches[0].click()
assert.deepEqual(picker.value().split(', ').sort(),['Other','Sleep'])
assert.equal(rows().filter(r=>r.getAttribute('aria-checked')==='true').length,3)
dom.window.close()
