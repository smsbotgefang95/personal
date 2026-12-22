const assert = require('node:assert/strict')
const src = require('node:fs').readFileSync(__dirname + '/../LifeEvents/Web/journal.js','utf8')
const nodes = {}
const $ = id => nodes[id] ||= {}
const areas = ['Health']
const btn = (_,name) => '[' + name + ']'
const esc = String
const flagged = false
const ordered = () => [['Health Issues','Symptoms'],['Summer'],['Sleep']].map(filterTags => ({filterTags,tags:[0]}))
let search = ''
eval(src.slice(src.indexOf('  const scopes = ['),src.indexOf('  function clearMemoryFilters')) + `
scope = 'Life Areas'
setFilter('Health',true)
scope = 'Tag'
excluding = true
addExclusion('Health')
for (search of ['Sum','Sym']) {
  assert.deepEqual(memoryResults().map(x=>x.filterTags[0]),search === 'Sum' ? ['Sleep'] : ['Summer','Sleep'])
  assert.match(nodes['#le-suggestions'].innerHTML,/Symptoms/)
}
exclusions.length = 0
search = 'Sum'
assert.equal(memoryResults().length,1)
addExclusion('Symptoms',true)
assert.equal(memoryResults().length,2)
assert.doesNotMatch(nodes['#le-suggestions'].innerHTML,/Symptoms/)
`)
