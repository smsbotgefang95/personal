const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try {
  const page=await browser.newPage({viewport:{width:1268,height:454}});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e));
  await page.route('http://localhost:8016/replay/**',route=>{
   const script=route.request().url().endsWith('.js');
   return route.fulfill({path:path.join(__dirname,script?'node_modules/three/build/three.min.js':'review-replay.html'),contentType:script?'application/javascript':'text/html'});
  });
  await page.goto('http://localhost:8016/replay/');
  if(errors.length)throw errors[0];
  await page.waitForSelector('canvas');
  await page.addStyleTag({content:'body{background:transparent!important}'});
  const png=await page.screenshot({omitBackground:true});
  for(const dir of ['assets','ios/LifeEvents/Web'])fs.writeFileSync(path.resolve(__dirname,'../..',dir,'life-banners/review-replay.png'),png);
  await page.close();
  console.log('Remaining tabs',browser.contexts().flatMap(c=>c.pages()).length);
 } finally {await browser.close()}
})();
