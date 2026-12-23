const assert = require('node:assert/strict')
const {JSDOM} = require('jsdom')
const fs = require('node:fs')
const dom = new JSDOM('<main></main>', {runScripts:'outside-only', pretendToBeVisual:true})
const w = dom.window
w.Journal = {entryTags: text => text.split(',').filter(Boolean)}
const source = file => fs.readFileSync(__dirname+'/../LifeEvents/Web/'+file,'utf8')
const graph = w.eval(source('tag-manager.js')+'\ntagGraph')
const journal = source('journal.js')
w.eval(journal.slice(journal.indexOf('const defaultAreas ='), journal.indexOf('// Life Area artwork')))
w.eval(source('people.js'))
const catalog = [{name:'Sleep',parents:['Health','Routine']},{name:'Routine',parents:['Daily']},
  {name:'Health'},{name:'Daily'},{name:'Other'},{name:'Alpha'},{name:'Aardvark'},{name:'Zebra',parents:['Other']}]
const main = w.document.querySelector('main')
const picker = w.JournalPeople.mount(main,{tagMode:true,tagAreas:new Map([['daily','Home'],['routine','Home'],['sleep','Health'],['health','Health'],['other','Health'],['alpha','Life Vision'],['zebra','Health']]),tagPaths:graph(catalog).paths,
  names:catalog.map(t=>t.name),value:'Other'})
const input = main.querySelector('input')
input.focus()
const rows = () => [...main.querySelectorAll('[role=option]')]
w.HTMLDialogElement.prototype.showModal = function(){ this.open = true }
w.HTMLDialogElement.prototype.close = function(){ this.open = false; this.onclose() }
main.querySelector('.lp-browse').click()
const dialog = w.document.querySelector('.lp-browser')
const chips = () => [...dialog.querySelectorAll('.lp-branch button')]
assert.deepEqual([...dialog.querySelectorAll('h2')].map(h=>h.textContent),['Health','Life Vision','Home','Unassigned'])
assert.deepEqual(chips().map(b=>b.firstChild.textContent),['Health','Sleep','Other','Zebra','Alpha','Daily','Routine','Sleep','Aardvark'])
assert.equal(chips()[2].getAttribute('aria-pressed'),'true')
chips()[1].click()
assert.equal(chips()[7].getAttribute('aria-pressed'),'true')
const menu = dialog.querySelector('.lp-filter')
dialog.querySelectorAll('nav button')[2].click()
assert.deepEqual(chips().map(b=>b.firstChild.textContent),['Alpha'])
assert.equal(menu.textContent,'Life Vision')
assert.ok(chips()[0].classList.contains('lp-parent'))
const moved = catalog.map(t=>({...t,area:t.name==='Zebra'?'Life Vision':pickerArea(t.name)}))
function pickerArea(name) {
  if (name==='Alpha') return 'Life Vision'
  if (['Health','Sleep','Other','Zebra'].includes(name)) return 'Health'
  return name==='Aardvark' ? '' : 'Home'
}
delete moved.find(t=>t.name==='Zebra').parents
picker.refreshTags(moved,graph(moved).paths)
assert.deepEqual(chips().map(b=>b.title),['Alpha','Zebra'])
assert.ok(chips().every(b=>b.classList.contains('lp-parent')))
assert.equal(picker.value(),'Other, Sleep')
assert.equal(menu.textContent,'Life Vision')
picker.refreshTags(catalog.map(t=>({...t,area:pickerArea(t.name)})),graph(catalog).paths)
menu.click()
assert.equal(menu.getAttribute('aria-expanded'),'true')
dialog.querySelectorAll('nav button')[3].click()
assert.equal(menu.getAttribute('aria-expanded'),'false')
assert.deepEqual(chips().map(b=>b.firstChild.textContent),['Daily','Routine'])
assert.equal(picker.value(),'Other, Sleep')
dialog.querySelector('nav button').click()
assert.equal(chips().length,9)
const search = dialog.querySelector('input')
search.value = 'daily'
search.dispatchEvent(new w.Event('input'))
assert.deepEqual(chips().map(b=>b.firstChild.textContent),['Daily','Routine','Sleep'])
assert.equal(picker.value(),'Other, Sleep')
dialog.querySelector('[aria-label="Remove Sleep"]').click()
assert.equal(picker.value(),'Other')
assert.ok(dialog.open)
dialog.querySelector('.lp-top button').click()
assert.equal(dialog.isConnected,false)
input.value = 'sleep'
input.dispatchEvent(new w.Event('input'))
const matches = rows().filter(r=>!r.classList.contains('lp-create'))
assert.deepEqual(matches.map(r=>r.children[1].textContent),['Health › Sleep','Daily › Routine › Sleep'])
assert.ok(matches.every(r=>r.querySelector('.lp-tag-area').textContent==='Health'))
matches[0].click()
assert.deepEqual(picker.value().split(', ').sort(),['Other','Sleep'])
assert.ok(main.querySelector('#le-tag-options').hidden)
const fixture = w.document.createElement('main')
w.document.body.append(fixture)
const circles = [{name:'Social Circles'}, ...['American Family','BFSU','BJ8MS','HOA','Vietnamese Family']
  .map(name=>({name,parents:['Social Circles']})), {name:'Melody Makers',parents:['HOA']}]
w.JournalPeople.mount(fixture,{tagMode:true,tagAreas:new Map(),tagPaths:graph(circles).paths,names:circles.map(t=>t.name)})
fixture.querySelector('.lp-browse').click()
const browser = w.document.querySelector('.lp-browser')
assert.deepEqual([...browser.querySelectorAll('section > .lp-branch > .lp-chips button')].map(b=>b.textContent),
  ['Social Circles','American Family','BFSU','BJ8MS','Vietnamese Family'])
assert.deepEqual([...browser.querySelectorAll('.lp-branch > .lp-branch button')].map(b=>b.textContent),['HOA','Melody Makers'])
assert.equal(browser.querySelector('.lp-branch small'),null)
const query = browser.querySelector('input')
query.value = 'melody'
query.dispatchEvent(new w.Event('input'))
assert.equal(browser.querySelector('.lp-branch small').textContent,'Social Circles › HOA')
dom.window.close()
