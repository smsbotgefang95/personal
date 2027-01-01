// Use the same orthographic stage, materials, lights and actors as Compass.
if (cover) {
  const widths = {assessment:750, timeline:530, people:500, review:856, areas:654, tags:650, sync:694}
  const w = widths[cover], mid = w / 2, left = 800 - mid
  const canvas = document.createElement('canvas')
  canvas.width = w * 3
  canvas.height = 900
  document.body.replaceChildren(canvas)
  const ctx = canvas.getContext('2d')
  ctx.scale(3,3)
  const teal='#069d99', coral='#eb3547', cream='#fff9e9'
  function rect(x,y,width,height,color,radius=0) {
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.roundRect(x,y,width,height,radius)
    ctx.fill()
  }
  function oval(x,y,rx,ry,color) {
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2)
    ctx.fill()
  }
  function path(d,color) {
    ctx.fillStyle=color
    ctx.fill(new Path2D(d))
  }
  function words(s,x,y,size,color) {
    ctx.fillStyle=color
    ctx.font='bold '+size+'px Arial'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(s,x,y)
  }
  function gradient(y,h,...colors) {
    const g=ctx.createLinearGradient(0,y,0,y+h)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    return g
  }
  function actor(x,y,size,k,lean,turn,pose={}) {
    return guy(left+x,y,size,k,lean,turn,{standing:true,tailored:cover==='people',...pose})
  }
  function render() {
    r.render(scene,cam)
    ctx.drawImage(r.domElement,left*2,0,w*2,600,0,0,w,300)
  }
  const buttonShirt=color=>({color,buttons:true})
  const reach={hands:[[-111,175,15],[111,175,15]],elbows:[[-89,136,0],[89,136,0]]}
  const floor=(x,y,width)=>oval(x,y,width,8,'#57221329')
  if (cover==='assessment') {
    const scale=group(scene,left,0,0)
    const brass=new T.MeshStandardMaterial({color:0xffb439,metalness:.32,roughness:.31})
    const enamel=0x14687b
    floor(370,287,338)
    function drum(x,y,z,top,bottom,height,material) {
      return mesh(scale,new T.CylinderGeometry(top,bottom,height,96),material,x,y,z)
    }
    drum(mid,23,0,72,82,18,enamel)
    drum(mid,34,0,62,70,8,brass)
    drum(mid,56,0,14,43,42,enamel)
    tube(scale,enamel,12,[145,32,0],[mid,70,0],[605,108,0])
    tube(scale,brass,4,[145,36,11],[mid,74,11],[605,112,11])
    ball(scale,brass,mid,70,49,29,29,12)
    ball(scale,steel,mid,70,60,17,17,7)
    for(const [x,y] of [[145,62],[605,138]]){
      drum(x,y-20,0,58,16,24,brass)
      drum(x,y-9,0,129,60,17,brass)
      ring(scale,brass,x,y,0,128,5).rotation.x=Math.PI/2
      drum(x,y,0,125,124,4,enamel)
    }
    const fruit=group(scale,145,92,0)
    fruit.scale.setScalar(1.53)
    banana(fruit,0,0,0,.17)
    const stunned={stunned:true,tailored:true,gaze:[-12,-9]}
    actor(560,144,.55,4,.22,-.25,{...stunned,color:0x256cb1,hands:[[-139,202,36],[77,78,40]]})
    actor(651,144,.55,2,.13,-.3,{...stunned,color:0x29865c,hands:[[-71,85,47],[122,232,34]]})
    render()
    ctx.strokeStyle='#eb650c'
    ctx.lineWidth=7
    ctx.lineCap='round'
    for(const [x,y,u,v] of [[70,162,49,147],[100,148,92,122],[137,149,146,131],[456,166,428,159],[462,147,442,129],[704,108,727,91],[710,128,738,126]]){
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.lineTo(u,v)
      ctx.stroke()
    }
  }
  if (cover==='timeline' || cover==='people') {
    const selfie=cover==='timeline'
    ctx.translate(mid,150)
    ctx.rotate(selfie?-.117:-.055)
    const half=selfie?217:212
    rect(-half,-116,half*2,240,'#ba986e',7)
    rect(-half,-120,half*2,240,cream,6)
    ctx.save()
    rect(12-half,-108,2*half-24,197,gradient(-108,200,'#66d8ce','#9de6da'))
    ctx.clip()
    ctx.translate(-mid,-150)
    for(let i=0;i<12;i++){
      ctx.save()
      ctx.translate(mid,230)
      ctx.rotate(i*Math.PI/6)
      path('M0 0 L-56 -340 L56 -340Z','#fff6b355')
      ctx.restore()
    }
    if(selfie) {
      actor(154,-9,.95,1,-.13,.12,buttonShirt(0xb51f62))
      const friend=actor(374,-9,.94,2,.16,-.1,{...reach,color:0xef7296})
      for(const d of [-1,1])ball(friend,cloth(0xe72045),d*14-21,244,49,17,14,8).rotation.z=d*.38
      ball(friend,red,-21,244,59,9)
      const glove=group(scene,800,87,172)
      ball(glove,black,0,0,0,22,19,15)
      for(const d of [-1,1])ball(glove,black,d*14,22,0,8,24,9).rotation.z=-d*.49
      ball(glove,black,12,-3,12,14,8,8)
    } else {
      actor(88,14,.81,2,-.12,.12,{...reach,color:0x864227})
      actor(399,14,.81,4,.077,-.06,{...reach,wrapStraps:true,color:0xd9904f,starColor:'#fff9e9'})
      actor(mid,6,.81,1,0,0,buttonShirt(0x573025)).position.z=137
    }
    render()
    ctx.restore()
    words('♥',selfie?0:183,selfie?105:-91,selfie?27:63,coral)
    for(const d of [-1,1])words('✦',d*(half+17),-25,30,'#ff9d23')
    if(!selfie)for(const d of [-1,1]){
      oval(d*205,38,16,15,'#27242a')
      for(let i=-1;i<=1;i++)oval(d*201,37+i*9,14,5,'#39333c')
    }
  }
  if (cover==='sync') {
    for(const d of [-1,1]){
      ctx.save()
      ctx.translate(mid,150)
      ctx.scale(d,d)
      path('M-128 -8 A130 130 0 0 1 105 -77 L127 -96 L120 -29 L54 -43 L78 -59 A97 97 0 0 0 -96 -8 Z',gradient(-130,125,'#22bcb1','#007973'))
      ctx.restore()
      banana(scene,800,150+d*39,15,-.08*d)
      floor(mid+d*226,278,91)
    }
    actor(145,25,.94,1,.04,.14,{...buttonShirt(0x19744b),...reach})
    actor(556,25,.94,2,-.04,-.14,{...reach,color:0x79ac37})
    render()
  }
  if (cover==='areas') {
    const colors=['#087897','#b73754','#624d9c','#278348','#db8634','#155981','#d53948','#138e89','#794988','#eb6a26','#137296','#149f80']
    oval(mid,150,140,140,'#825636')
    oval(mid,148,138,138,'#ffe7a9')
    for(let i=0;i<12;i++){
      ctx.save()
      ctx.translate(mid,148)
      ctx.rotate(i*Math.PI/6)
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.arc(0,0,131,-Math.PI*7/12,-Math.PI*5/12)
      ctx.fillStyle=colors[i]
      ctx.fill()
      ctx.restore()
      const a=i*Math.PI/6
      words('★♥✿♬✎●◆⚑☀✚♠♪'[i],mid+99*Math.sin(a),148-99*Math.cos(a),27,cream)
    }
    oval(mid,148,32,32,'#ffcb69')
    oval(mid,148,22,22,'#135255')
    oval(mid,148,10,10,'#ffd18b')
    floor(109,282,86)
    actor(103,22,.93,1,-.04,.18,{...buttonShirt(0x543aa8),hands:[[-80,76,37],[118,203,12]],elbows:[[-78,92,13],[97,156,9]]})
    actor(594,64,.86,2,.56,-.13,{...reach,color:0x8862db,hands:[[-112,155,15],[88,91,12]]})
    render()
  }
  if(cover==='tags'){
    const sea=gradient(96,185,'#12c5c6','#00617e')
    path('M14 275 Q109 264 184 174 Q272 63 379 116 Q310 107 302 156 Q291 258 630 276 Q356 301 14 275Z',sea)
    path('M67 270 Q177 250 227 174 Q183 268 405 281Z','#0da2af')
    for(let i=0;i<5;i++)oval(123+i*17,130-38*Math.sin(i*.65),4+i,3+i,teal)
    ctx.save()
    ctx.translate(362,217)
    ctx.rotate(-.16)
    path('M-203 0 L-148 -48 H186 V48 H-148 Z','#971831')
    path('M-203 -5 L-148 -53 H186 V43 H-148 Z',gradient(-53,96,'#ff4d5d','#d11237'))
    oval(-143,-5,19,17,'#ffbd53')
    oval(-143,-5,12,10,'#00667b')
    words('#SURF',24,0,78,'white')
    ctx.restore()
    path('M221 233 C182 198 130 181 72 243 C144 194 168 211 221 240Z','#7c4529')
    actor(376,123,.61,1,.16,.16,{...buttonShirt(0x008ada),hands:[[-151,167,8],[153,119,5]],elbows:[[-105,132,0],[108,103,0]]})
    render()
  }
  if(cover==='review'){
    floor(mid,276,412)
    rect(205,14,446,250,'#603529',12)
    rect(211,20,434,236,'#db9863',8)
    rect(218,27,420,218,gradient(27,218,'#80bcb7','#ffe2a8'),4)
    rect(249,221,356,6,'#fff5dc',3)
    rect(249,221,217,6,coral,3)
    oval(466,224,8,8,cream)
    words('↻',595,67,55,cream)
    actor(475,218,.51,1,2.13,0,{...reach,color:0x687482})
    banana(scene,906,117,50,.12)
    for(const x of [123,733]){
      rect(x-96,72,192,198,gradient(72,198,'#e7404b','#731427'),37)
      rect(x-79,85,158,141,'#a91532',32)
      rect(x-90,210,180,46,gradient(210,46,'#f44e47','#791423'),20)
      for(const d of [-1,1])rect(x+d*87-20,161,40,102,gradient(161,102,'#fa5146','#8f1229'),19)
    }
    const seated={standing:false,hands:[[-77,75,52],[73,81,64]]}
    actor(117,54,.81,1,-.07,.27,{...seated,...buttonShirt(0x292936)})
    actor(745,54,.81,2,.11,-.34,{...seated,sitting:true,color:0x83909e})
    render()
    ctx.save()
    ctx.translate(644,256)
    path('M-28 0H28L38 -75H-38Z',cream)
    for(let i=-2;i<=2;i++)path('M'+(i*11-3)+' 0h7L'+(i*15+5)+' -75h-10Z',coral)
    for(let j=0;j<3;j++)for(let i=j;i<9-j;i++)oval((i-4)*8,-76-j*7+3*Math.sin(i*7+j),6,6,(i+j)%2?'#ffdc85':'#fff6d4')
    ctx.restore()
  }
}
