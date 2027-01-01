// Run from the project root with a local static server URL as the argument.
const {chromium}=require('playwright')
const fs=require('node:fs')
;(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  try {
    for(const key of ['timeline','review','areas','people','tags','sync','assessment']){
      if(process.argv[3] && process.argv[3]!==key)continue
      const page=await browser.newPage()
      try {
        const errors=[]
        page.on('pageerror',e=>errors.push(e.message))
        await page.goto(new URL('scripts/dashboard/?cover='+key,process.argv[2]).href)
        if(errors.length)throw new Error(errors.join('\n'))
        const url=await page.evaluate(()=>{
          const canvas=document.querySelector('canvas')
          if(canvas.height!==900)throw Error('Missing cover')
          return canvas.toDataURL('image/webp',.96)
        })
        const data=Buffer.from(url.split(',')[1],'base64')
        if(data.length<20000)throw Error('Incomplete '+key)
        for(const root of ['assets','ios/LifeEvents/Web'])fs.writeFileSync(root+'/life-banners/'+key+'.webp',data)
        console.log(key,data.length)
      } finally {await page.close()}
    }
  } finally {await browser.close()}
})()
