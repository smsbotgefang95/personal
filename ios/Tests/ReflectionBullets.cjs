const {test} = require('node:test')
const assert = require('node:assert/strict')
const {bulletNotes, dailyPrompts:{evening}} = require('../LifeEvents/Web/model.js')
test('reflection questions stay plain and each answer gets one marker', () => {
  const text = [evening[0],'First','Second','','',evening[1],'• Third','- Already marked','1. Numbered','中文'].join('\n')
  const result = bulletNotes(text,true)
  assert.equal(result,text.replace('First','• First').replace('Second','• Second').replace('中文','• 中文'))
  assert.equal(bulletNotes(result,true),result)
  assert.equal(bulletNotes('Free text',true),'Free text')
  assert.equal(bulletNotes('First\r\nSecond'),'• First\n• Second')
})
test('questions and answers render separately without interpreting markup', () => {
  const {reflectionHTML} = require('../LifeEvents/Web/model.js')
  const html = reflectionHTML([evening[0],'<test>','Another','',evening[1],'1. Last'].join('\n'),s=>s.replaceAll('<','&lt;'))
  assert.equal(html.match(/class="le-review-question"/g).length,2)
  assert.equal(html.match(/class="le-review-answer"/g).length,3)
  assert.ok(html.includes('&lt;test>') && html.includes('>1.</span>'))
  assert.equal(reflectionHTML('Regular journal',String),'')
})
test('all review questions have a decorative emoji without changing saved prompts', () => {
  const {reviewPrompt, reflectionHTML, dailyPrompts:{steps}} = require('../LifeEvents/Web/model.js')
  for (const q of [...evening,...steps]) {
    const label = reviewPrompt(q,String)
    assert.match(label,/^<span aria-hidden="true">\p{Extended_Pictographic}/u)
    assert.ok(label.endsWith('<em class="le-review-prompt">'+q+'</em>'))
    assert.ok(reflectionHTML(q+'\nAnswer',String).includes(label))
  }
})
