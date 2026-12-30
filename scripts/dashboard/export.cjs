const {chromium}=require('playwright'),fs=require('fs')
;(async()=>{
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{const p=await b.newPage()
const key='dashboard'
await p.goto(new URL('scripts/dashboard/',process.argv[2] || 'http://localhost:8027/').href)
let [url,w]=await p.evaluate(()=>{
let c=document.querySelector('canvas'),ctx=c.getContext('2d'),a=ctx.getImageData(0,0,c.width,c.height).data,l=c.width,r=0
for(let j=3;j<a.length;j+=4)if(a[j]>1){let x=((j-3)/4)%c.width;l=Math.min(l,x);r=Math.max(r,x)}
if(r-l<900)throw Error('empty render')
let out=document.createElement('canvas');out.width=r-l+17;out.height=600;out.getContext('2d').drawImage(c,8-l,0)
return [out.toDataURL('image/webp',.96),out.width]})
console.log(key,w);fs.writeFileSync('assets/life-banners/'+key+'.webp',Buffer.from(url.split(',')[1],'base64'))
fs.copyFileSync('assets/life-banners/dashboard.webp','ios/LifeEvents/Web/life-banners/dashboard.webp')
await p.close()}finally{await b.close()}
})()
