// Run with Playwright and the local static server.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
async function test(browser) {
  const page = await browser.newPage()
  await page.goto('http://localhost:8016/robots.txt')
  await page.setContent('<body></body>')
  for (const file of ['merge','model','people','tag-manager','editor'])
    await page.addScriptTag({path: __dirname+'/../LifeEvents/Web/'+file+'.js'})
  for (const manual of [false,true]) {
    const result = await page.evaluate(manual => {
      window.orderLifeAreas = items => items
      const {catalog} = resolveTagAreas([{name:'Social',area:'Community'},
        {name:'HOA',parents:['Social']},{name:'Holiday Events',parents:['Social']}])
      const editor = JournalEditor({mode:'new',journal:false,esc:String,cover(){},btn(){},
        areas:['Home','Community'], selected:manual?[0]:[],today:'2026-12-12',
        tagAreas:new Map(catalog.map(t=>[t.name.toLowerCase(),t.area])),
        candidates:[],seed:{title:'Sample'}})
      document.body.innerHTML = editor.html
      editor.mount([],[])
      const input = document.querySelector('[name=entryTags]')
      const update = tags => {
        input.value = tags
        editor.syncAreas(tags)
        return document.querySelectorAll('#le-choices [title="Assigned by tag"]').length
      }
      const counts = [update('HOA'),update(''),update('HOA, Holiday Events')]
      return {counts,fields:editor.save().fields}
    },manual)
    assert.deepEqual(result.counts,[1,0,1])
    assert.deepEqual(result.fields.areas,manual?['Home','Community']:['Community'])
  }
}
chromium.launch().then(async browser => {
  try { await test(browser) } finally { await browser.close() }
})
