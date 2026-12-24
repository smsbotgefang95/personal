const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const web = path.join(__dirname,'../LifeEvents/Web')
const Journal = require(path.join(web,'model.js'))
const source = require('node:fs').readFileSync(path.join(web,'journal.js'),'utf8')
const section = (start,end) => {
  const begin = source.indexOf(start)
  const stop = source.indexOf(end,begin)
  assert.ok(begin >= 0 && stop > begin, 'Missing journal fixture boundary: '+start+' through '+end)
  return source.slice(begin,stop)
}
;(async () => {
  const browser = await chromium.launch({channel:'chrome'})
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto((process.env.PREVIEW_URL || 'http://localhost:8016')+'/')
    await page.setContent('<div id="le-journal" data-page-editor><form><div class="page-previews"></div></form></div>')
    await page.addStyleTag({path:path.join(web,'journal.css')})
    const file = c => c.repeat(36)+'.jpeg'
    const imported = '../Resources/'+file('a')
    const map = '../Resources/'+'c'.repeat(36)+'.heic'
    const raw = {id:'sample',appleResources:[imported,map],appleExportFile:'test',appleJournalLocations:[{source:'multiPinMap'}],journalFiles:[file('b')]}
    await page.addScriptTag({content:`
      window.webkit={messageHandlers:{journal:{}}}
      const form=document.querySelector('form'), previews=form.firstChild, extras=document.createElement('div')
      const raw=${JSON.stringify(raw)}, editor={raw,imported:raw.appleResources.slice()}, files=raw.journalFiles.slice()
      const editTimer = null, photoButton = document.createElement('button')
      function button(){return photoButton}
      function photoTime(){}
      function loadMedia(){}
      function memoryPins(){return []}
      ${section('function mapResource(', 'function memoryPins(')}
      ${section('function mediaGrid(', 'async function loadThumbnail(')}
      ${section('function attachmentChanged()', "    button('photo').onclick =" )}
      window.state=()=>({appleResources:editor.imported,journalFiles:files})
    `})
    assert.deepEqual(errors,[])
    const buttons = page.locator('.le-unlink')
    assert.equal(await buttons.count(),2)
    await buttons.last().click()
    const cache = Journal.initial()
    cache.data.events.push(raw)
    const read = async () => {
      cache.pending = [Journal.patch(raw,await page.evaluate(()=>window.state()))]
      return Journal.project(JSON.parse(JSON.stringify(cache))).data.events[0]
    }
    assert.deepEqual(await read(),{...raw,journalFiles:[]})
    await buttons.first().click()
    assert.deepEqual(await read(),{...raw,appleResources:[map],journalFiles:[]})
    assert.equal(await buttons.count(),0)
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
})()
