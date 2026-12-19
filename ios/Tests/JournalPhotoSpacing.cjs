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
      for (const [w,h] of [[600,800],[800,600],[600,600],[1600,300]]) {
        for (const count of [1,2]) {
          const sizes = await page.evaluate(async ({width,w,h,count}) => {
            document.querySelector('.le-item').style.width = width+'px'
            const grid = document.querySelector('.le-media')
            const first = grid.firstElementChild
            grid.replaceChildren(first)
            if (count === 2) grid.append(first.cloneNode(true))
            return Promise.all(Array.from(grid.querySelectorAll('img'), async image => {
              image.src = 'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%"/></svg>`)
              await image.decode()
              const rect = image.getBoundingClientRect()
              const frame = image.parentElement.getBoundingClientRect()
              return [rect.width,rect.height,frame.height,rect.top-document.querySelector('.le-note').getBoundingClientRect().bottom]
            }))
          },{width,w,h,count})
          for (const [x,y,frame,gap] of sizes) {
            assert.ok(x > 0 && Math.abs(y-x*h/w)<0.1)
            assert.equal(frame,y)
            assert.equal(gap,9)
          }
        }
      }
    }
  } finally { await browser.close() }
})()
