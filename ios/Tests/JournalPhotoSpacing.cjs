// Run with Playwright and a local Personal preview at PREVIEW_URL.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
;(async () => {
  const browser = await chromium.launch({channel:'chrome'})
  try {
    const page = await browser.newPage()
    await page.goto((process.env.PREVIEW_URL || 'http://localhost:8016') + '/ios/LifeEvents/Web/journal.css')
    await page.setContent(`<div id="le-journal" data-view="timeline"><section class="le-stream">
      <article class="le-story le-prose"><time></time><div class="le-item">
      <div class="le-tags">Journal · Parent</div><h3>Title</h3>
      <button class="le-note le-texttap">First<span class="le-paragraph-gap"></span>Second</button>
      <div class="le-media"><button data-media="photo.jpeg"><img><span>Photo 1</span></button></div>
      </div></article></section></div>`)
    await page.addStyleTag({path:path.join(__dirname,'../LifeEvents/Web/journal.css')})
    for (const width of [635,340,800]) {
      await page.setViewportSize({width:width+120,height:900})
      const result = await page.evaluate(async width => {
        document.querySelector('.le-item').style.width = width+'px'
        const image = document.querySelector('img')
        image.src = 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600"/></svg>')
        await image.decode()
        const rect = selector => document.querySelector(selector).getBoundingClientRect()
        return [rect('img').top-rect('.le-note').bottom,parseFloat(getComputedStyle(document.querySelector(".le-paragraph-gap")).height)]
      },width)
      console.log(width,result)
      assert.equal(result[0],result[1])
    }
  } finally { await browser.close() }
})()
