'use strict'
// Only book-specific writing and stable source keys are saved. Resolve the
// current sources on every view, respecting journal visibility and merges.
window.LifeBookshelf=function({state,getState,data,stories,mediaGrid,mapResource,scroller,now,esc,btn,link,cover,
  planId,drafts,persistDrafts,change,undo,render,savePlanEdit,notify}){
  const books=data.lifeBooks||{}, reading=data.bookReading||{}, id=state.ref, dk='bk:'+id
  const styles=['Classic Memoir','Family Photo Book','Letters & Wisdom']
  const seasons=['spring','summer','fall','winter']
  const clone=x=>JSON.parse(JSON.stringify(x))
  const blank=()=>({id:planId('chapter'),title:'',intro:'',items:[]})
  const fresh=()=>({id:planId('book'),title:'',subtitle:'',dedication:'',intro:'',season:'fall',
    style:styles[0],status:'In progress',chapters:[blank()]})
  const sample={title:'The Long Way Home',subtitle:'回家的路',season:'summer',style:styles[0],
    dedication:'For the ones who always waited at the gate.',intro:'Sample book · These pages are fictional and stay outside your library.',
    chapters:[{id:'gate',title:'At the garden gate',intro:'We took the long way home on Sundays. Grandpa knew where the figs grew over the wall, and I knew which stones would wobble under our feet.',items:[]},
      {id:'light',title:'一盏灯 · A light in the window',intro:'天黑了，厨房的灯亮了。外婆把两双筷子摆在碗边，笑着说：“回来啦。”\n\nThe kitchen light came on at dusk. Two pairs of chopsticks waited beside the bowls.',items:[]}]}
  const row=h=>'<div class="le-row">'+h+'</div>'
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const prose=t=>t?'<p class="bk-prose">'+esc(t)+'</p>':''
  const control=(a,t,v='',primary=false)=>btn(a,esc(t),primary?'le-go':'le-ghost',v)
  const field=(label,k,v,area=false)=>'<label class="le-field">'+esc(label)+(area?
    '<textarea rows="3" name="'+k+'">'+esc(v)+'</textarea>':'<input name="'+k+'" value="'+esc(v)+'">')+'</label>'
  const select=(label,k,v,options)=>'<label class="le-field">'+esc(label)+'<select name="'+k+'">'+options.map(t=>
    '<option value="'+esc(t)+'" '+(v===t?'selected':'')+'>'+esc(t[0].toUpperCase()+t.slice(1))+'</option>').join('')+'</select></label>'
  const view=h=>'<div class="le-length pg pv-page le-form bk-page">'+h+'</div>'
  const art=s=>'<canvas aria-hidden="true" data-season="'+(seasons.includes(s)?s:'fall')+'"></canvas>'
  const jacket=b=>'<div class="bk-jacket bk-style'+styles.indexOf(b.style)+'">'+art(b.season)+
    '<strong>'+esc(b.title||'Untitled')+'</strong><span>'+esc(b.subtitle)+'</span></div>'
  const byRecent=()=>Object.values(books).sort((a,b)=>(reading[b.id]?.opened||0)-(reading[a.id]?.opened||0)||b.updated-a.updated)
  const resume=b=>control('bkRead',reading[b.id]?'Continue reading':'Read',b.id,true)
  function dashboard(){
    const list=byRecent()
    return '<section class="lc-box pv-summary">'+row(link('bookshelf','My Bookshelf')+control('bkNew','Create book'))+
      (list.length?'<div class="bk-mini">'+list.slice(0,3).map(b=>btn('bkRead',jacket(b),'bk-cover-button',b.id)).join('')+'</div>'+
        row(resume(list[0])+note(list[0].title)) : link('bkSample','Read a sample book'))+'</section>'
  }
  const printBook=()=>window.LifeBookPrint({state,getState,books,sample,sources,mediaGrid,esc,cover,control,select,field,view,row,note,prose,
    savePlanEdit,notify,change,render,stories})
  const nativePDF=!!window.webkit?.messageHandlers?.journal
  const headings=['The year at a glance','Our favorite moments','Family milestones','Places we visited','People who mattered',
    'Challenges we overcame','Things we accomplished','What we learned','What we are grateful for','A letter to our future selves']
  function suggestions(year){
    const events=new Map(stories.map(s=>['entry:'+s.id,s]))
    return [...sources().values()].filter(s=>s.date.slice(0,4)===year).sort((a,b)=>a.date.localeCompare(b.date)).map(s=>{
      const e=events.get(s.key), raw=e?.raw||{}
      const tags=[raw.entryTags,raw.area,raw.areas].join(' ')
      const group=s.favorite?1:s.type==='Letters'?9:s.type==='Lessons'?7:
        /gratitude|thank|感恩|感谢/i.test(tags)?8:s.type==='Challenges'||/challenge|挑战/i.test(tags)?5:
        s.type==='Achievements'||/achievement|成就/i.test(tags)?6:
        s.type==='Turning points'||/milestone|birthday|anniversary|生日|纪念/i.test(tags)?2:
        raw.appleJournalLocations?.length||/travel|旅行/i.test(tags)?3:
        e?.people?.length||s.key.startsWith('relationship:')?4:0
      return {s,group}
    })
  }
  function annual(){
    const year=state.bookYear
    cover('Annual Family Yearbook','Our Family · '+year)
    const matches=suggestions(year)
    const years=[...new Set([now.slice(0,4),...[...sources().values()].map(s=>s.date.slice(0,4)).filter(y=>/^\d{4}$/.test(y))])].sort().reverse()
    return view(row(control('bkBuildYear','Open in Book Builder','',true)+control('back','Back to shelf'))+
      note('Nothing is preselected. Only checked links enter your draft. Add photos and videos separately in the builder. Changing years clears checks.')+
      '<div class="le-row">'+years.map(y=>control('bkChooseYear',y,y,y===year)).join('')+'</div>'+
      note(matches.length+' suggestions by date. Favorites come first, then record types and tags, places and people. Other entries go in the overview. You can rearrange chapters later.')+
      '<div id="bk-annual">'+headings.map((title,i)=>{
        const group=matches.filter(x=>x.group===i)
        return '<article class="lc-box"><h3>'+ (i+1)+' · '+title+'</h3>'+ (group.map(({s})=>
          '<label class="fw-choice"><input type="checkbox" value="'+esc(s.key)+'">'+esc([s.date,s.type,s.title].join(' · '))+'</label>').join('')||
          note(i===9?'Write your own letter in the builder.':'Add your own words in the builder.'))+'</article>'
      }).join('')+'</div>'+control('bkBuildYear','Open in Book Builder','',true))
  }
  function shelf(){
    cover('My Bookshelf','Your private collection')
    const all=byRecent(), filter=state.filter||'All'
    const list=all.filter(b=>filter==='All'||b.status===filter||filter==='Recent'&&reading[b.id])
    return view(row(control('bkNew','Create book','',true)+control('bkSample','Read sample')+(nativePDF?control('bpStart','Print sample')+control('bpArchive','Archive sample'):'')+link('bkYear','Annual Family Yearbook'))+
      Object.keys(drafts).filter(k=>k.startsWith('bk:')).map(k=>link('bkEdit','Continue draft · '+(drafts[k].fields.title||'Untitled'),k.slice(3))).join('')+
      (all.length?row(['All','In progress','Completed','Recent'].map(t=>control('bkFilter',t,t,t===filter)).join('')):'')+
      '<div class="bk-shelf">'+list.map(b=>'<article>'+btn('bkRead',jacket(b),'bk-cover-button',b.id)+
        note(b.status+' · '+b.chapters.length+' chapters')+row(resume(b)+control('bkEdit','Edit',b.id)+(nativePDF?control('bpStart','Privacy & PDF',b.id)+control('bpArchive','Digital archive',b.id):''))+'</article>').join('')+'</div>'+
      (!all.length?'<article class="bk-example">'+jacket(sample)+'<div><h2>Start with a story</h2>'+note('Choose memories, arrange chapters and add your own words. The originals stay in your journal.')+
        link('bkSample','Open this sample')+'</div></article>':!list.length?note('No books in this view yet.'):''))
  }
  let index
  function sources(){
    if(index) return index
    index=new Map()
    function put(key,type,title,date,text,extra={}){
      index.set(key,{key,type,title,date:date||'',text,...extra})
    }
    for(const s of stories){
      const media=(s.raw.appleResources||[])
      put('entry:'+s.id,s.raw.reviewPeriod?'Reflections':s.journal?'Journal':'Memories',s.title,s.date,
        s.note===s.title?'':s.note,{favorite:s.fav,media:Array.isArray(media)?media.filter(p=>p!==mapResource(s.raw) && /^\.\.\/Resources\/[a-f0-9-]{36}\.(jpeg|png|heic|gif|mov|mp4)$/i.test(p)):[]})
      if(s.lesson) put('lesson:'+s.id,'Lessons',s.title,s.date,s.lesson)
    }
    const labels={belief:'Changing beliefs',teaching:'What I can teach',studyReview:'Learning reviews',knowledge:'Ideas in practice',studyTime:'Learning activities',applied:'Applied knowledge',curiosity:'Questions',skill:'Skills',discovery:'Learning journal',joyPlan:'Anticipation',joyThanks:'Gratitude',joyReview:'Joy reviews',joyTime:'Time for joy',joyHobby:'Simple pleasures',joySource:'Sources of joy',joyMoment:'Happy moments',joyDay:'Good days',joyRecipe:'Ingredients of a good day',waiting:'Things to try',opportunities:'Opportunities',chapterReview:'Next chapter reviews',readiness:'Freedom readiness',independence:'Business independence',transition:'Life transitions',ageVision:'Age visions',idealLife:'Ideal lifestyles',chapters:'Life chapters',turns:'Turning points',achievements:'Achievements',challenges:'Challenges',wisdom:'Wisdom',letters:'Letters',
      shared:'Shared experiences',value:'Values',principle:'Principles'}
    const omit=new Set(['id','kind','date','updated','title','person','status','origin','revisit','rank','period','stage'])
    for(const [prefix,records] of [['life',data.lifeStory],['relationship',data.relationships],['value',data.valuesLibrary]]){
      for(const x of Object.values(records||{})){
        if(prefix==='value'&&!['value','principle'].includes(x.kind)) continue
        const text=Object.entries(x).filter(([k,v])=>!omit.has(k)&&typeof v==='string'&&v.trim()).map(([,v])=>v).join('\n\n')
        const type=labels[x.kind]||'Relationships'
        const person=x.person&&PeopleMerge.normalize(data,x.person)
        put(prefix+':'+x.id,type,[person,x.title].filter(Boolean).join(' · ')||type,x.date,text)
      }
    }
    for(const [period,text] of Object.entries(data.reflections||{})) if(typeof text==='string'&&text.trim())
      put('reflection:'+period,'Reflections',period+' reflection',period,text)
    return index
  }
  const book=state.book, chapter=book?.chapters[state.active]
  function results(){
    const q=(state.query||'').trim().toLowerCase(), type=state.type||'All sources'
    const used=new Set(book.chapters.flatMap(c=>c.items.map(i=>i.key)))
    const matches=[...sources().values()].filter(s=>!used.has(s.key)&&
      (type==='All sources'||s.type===type||type==='Favorites'&&s.favorite||type==='Photos & videos'&&s.media?.length)&&
      (!q||[s.title,s.date,s.text].some(t=>t?.toLowerCase().includes(q))))
    const limit=state.limit||15
    return matches.slice(0,limit).map(s=>link('bkAdd',[s.date,s.type,s.title].filter(Boolean).join(' · '),s.key)).join('')+
      (matches.length>limit?control('bkMore','More results'):'')||note('No more matching sources.')
  }
  const moveButtons=(kind,i,n)=> (i?control('bkUp'+kind,'Move up',i):'')+(i+1<n?control('bkDown'+kind,'Move down',i):'')
  function itemCard(item,i){
    const s=sources().get(item.key)
    return '<article class="lc-box"><h3>'+esc(s?.title||'Source unavailable')+'</h3>'+note(s?[s.type,s.date].join(' · '):'This page is omitted while its source is unavailable.')+
      (s?.media||[]).map((path,m)=>{
        const chosen=item.media.find(a=>a.path===path)
        const k=i+'-'+m
        return '<label class="fw-choice"><input type="checkbox" name="include-'+k+'" '+(chosen?'checked':'')+'>Include media '+(m+1)+'</label>'+
          mediaGrid({appleResources:[path]})+field('Caption '+(m+1),'caption-'+k,chosen?.caption)
      }).join('')+row(moveButtons('Item',i,chapter.items.length)+control('bkRemove','Remove from book',i))+'</article>'
  }
  function builder(){
    cover('Book Builder','Private draft · Your sources stay unchanged')
    const types=['All sources','Favorites','Photos & videos',...new Set([...sources().values()].map(s=>s.type))]
    return view('<form class="le-form" id="bk-form">'+row(control('bkSave','Save book','',true)+control('bkPreview','Preview')+control('bkDiscard','Discard draft'))+
      '<p class="le-mini" role="status" id="bk-status"></p>'+
      field('Book title','title',book.title)+field('Subtitle','subtitle',book.subtitle)+
      '<div class="bk-pair">'+select('Cover landscape','season',book.season,seasons)+select('Design','style',book.style,styles)+'</div>'+
      select('Book status','status',book.status,['In progress','Completed'])+
      field('Dedication','dedication',book.dedication,true)+field('Introduction','intro',book.intro,true)+
      '<h2>Chapters</h2>'+note('Drag the handle or use the move buttons. Select a chapter to edit its pages.')+
      '<div id="bk-order">'+book.chapters.map((c,i)=>'<div class="bk-order" data-chapter="'+i+'"><span class="bk-grip" aria-hidden="true">⠿</span>'+
        control('bkChapter',(i+1)+' · '+(c.title||'Untitled'),i,i===state.active)+row(moveButtons('Chapter',i,book.chapters.length))+'</div>').join('')+'</div>'+
      row(control('bkAppend','Add chapter')+control('bkSort','Chronological order')+(book.chapters.length>1?control('bkDrop','Remove chapter'):''))+
      '<h2 id="bk-chapter">Chapter '+(state.active+1)+'</h2>'+field('Chapter title','chapterTitle',chapter.title)+field('Chapter introduction','chapterIntro',chapter.intro,true)+
      chapter.items.map(itemCard).join('')+'<h3 id="bk-picker">Add to this chapter</h3>'+
      note('Choose individual sources. Change which photos or videos appear and add captions above.')+
      select('Source type','sourceType',state.type||'All sources',types)+
      '<label class="le-field">Search titles, dates and text<input name="query" type="search" value="'+esc(state.query)+'"></label>'+
      '<div id="bk-results">'+results()+'</div>'+row(control('bkSave','Save book','',true)+control('bkPreview','Preview'))+'</form>')
  }
  function read(){
    const f=new FormData(document.querySelector('#bk-form'))
    for(const k of ['title','subtitle','season','style','status','dedication','intro']) book[k]=f.get(k)
    chapter.title=f.get('chapterTitle')
    chapter.intro=f.get('chapterIntro')
    chapter.items.forEach((item,i)=>{
      const media=sources().get(item.key)?.media||[]
      item.media=item.media.filter(a=>!media.includes(a.path))
      media.forEach((path,m)=>{
        const key=i+'-'+m
        if(f.has('include-'+key)) item.media.push({path,caption:f.get('caption-'+key)})
      })
    })
  }
  async function remember(){
    drafts[dk]={fields:clone(book),base:state.base,active:state.active,id:'',areas:[],originalAreas:[]}
    const status=document.querySelector('#bk-status')
    const saved=await persistDrafts()
    if(status) status.textContent=saved?'Draft saved on this device':'Draft storage unavailable. Save the book before leaving.'
    if(!saved) notify('Draft storage unavailable. Save the book before leaving.')
  }
  function input(el){
    if(['query','sourceType'].includes(el.name)){
      state[el.name==='query'?'query':'type']=el.value
      state.limit=15
      document.querySelector('#bk-results').innerHTML=results()
      return
    }
    if(state.confirm){
      document.querySelector('[data-do=bkDiscard]').textContent='Discard draft'
      const drop=document.querySelector('[data-do=bkDrop]')
      if(drop) drop.textContent='Remove chapter'
    }
    state.confirm=''
    read()
    return remember()
  }
  function pages(b){
    const list=[{id:'cover',title:b.title||'Untitled',front:true}]
    for(const [i,c] of b.chapters.entries()){
      list.push({id:c.id,title:c.title||'Chapter '+(i+1),intro:c.intro,number:i+1})
      for(const item of c.items){
        const s=sources().get(item.key)
        if(s) list.push({id:item.key,title:s.title,source:s,item})
      }
    }
    return list
  }
  function reader(){
    const b=state.preview||books[id]
    cover('Reading Mode',state.sample?'Sample book':state.preview?'Draft preview':b?.title)
    if(!b) return view(note('Book unavailable.'))
    const list=pages(b), progress=state.progress||reading[id]||{marks:[]}
    const n=Math.max(0,list.findIndex(p=>p.id===progress.page)), p=list[n]
    const marked=progress.marks.includes(p.id)
    let body
    if(p.front) body=jacket(b)+prose(b.dedication)+prose(b.intro)
    else if(p.number) body=art(b.season)+note('Chapter '+p.number)+'<h2>'+esc(p.title)+'</h2>'+prose(p.intro)
    else {
      const s=p.source
      const media=p.item.media.filter(m=>s.media?.includes(m.path)).map(m=>'<figure>'+mediaGrid({appleResources:[m.path]})+'<figcaption>'+esc(m.caption)+'</figcaption></figure>').join('')
      body=note(s.date)+'<h2>'+esc(s.title)+'</h2>'+(b.style===styles[1]?media+prose(s.text):prose(s.text)+media)
    }
    const nav=()=>row((n?control('bkGo','Previous',list[n-1].id):'')+note('Page '+(n+1)+' of '+list.length)+
      (n<list.length-1?control('bkGo','Next page',list[n+1].id,true):control('bkGo','Front cover','cover')))
    const toc=only=>list.map((page,i)=>only&&!progress.marks.includes(page.id)?'':link('bkGo',(i+1)+' · '+page.title,page.id)).join('')
    return view(row(control('bkMode',state.dark?'Light mode':'Dark mode')+control('bkMark',marked?'Remove bookmark':'Bookmark'))+
      '<details class="pg-fold"><summary>Contents & bookmarks</summary><div class="bk-toc">'+(toc(true)?'<h3>Bookmarks</h3>'+toc(true):'')+
      '<h3>Contents</h3>'+toc(false)+'</div></details>'+nav()+
      '<article class="bk-paper bk-style'+styles.indexOf(b.style)+(state.dark?' bk-night':'')+'">'+body+'</article>'+nav())
  }
  function page(){
    if(state.view==='bkReader') return reader()
    if(state.view==='bkBuilder') return builder()
    if(state.view==='bkAnnual') return annual()
    return shelf()
  }
  function reorder(from,to){
    const active=chapter.id
    const [c]=book.chapters.splice(from,1)
    book.chapters.splice(to,0,c)
    state.active=book.chapters.findIndex(c=>c.id===active)
  }
  function mount(root){
    for(const canvas of root.querySelectorAll('canvas[data-season]')) if(canvas.clientWidth) paint(canvas,canvas.dataset.season,true)
    for(const handle of root.querySelectorAll('.bk-grip')){
      handle.onpointerdown=e=>{
        e.preventDefault()
        handle.setPointerCapture(e.pointerId)
        handle.classList.add('bk-moving')
      }
      handle.onpointermove=e=>{
        if(!handle.hasPointerCapture(e.pointerId)) return
        const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-chapter]')
        for(const row of root.querySelectorAll('[data-chapter]')) row.classList.toggle('bk-target',row===target)
        if(e.clientY<scroller.getBoundingClientRect().top+45) scroller.scrollTop-=18
        if(e.clientY>scroller.getBoundingClientRect().bottom-45) scroller.scrollTop+=18
      }
      handle.onlostpointercapture=()=>{
        handle.classList.remove('bk-moving')
        root.querySelector('.bk-target')?.classList.remove('bk-target')
      }
      handle.onpointerup=e=>{
        const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-chapter]')
        if(!target||!root.contains(handle)) return
        read()
        reorder(Number(handle.parentElement.dataset.chapter),Number(target.dataset.chapter))
        remember()
        render(scroller.scrollTop)
      }
    }
  }
  async function act(a,v,prepare){
    if(a==='bkFilter') state.filter=v
    else if(a==='bkYear'){change('bkAnnual','');getState().bookYear=now.slice(0,4)}
    else if(a==='bkChooseYear') state.bookYear=v
    else if(['bkNew','bkEdit','bkBuildYear'].includes(a)){
      const initial=a==='bkEdit'?books[v]:fresh()
      if(a==='bkBuildYear'){
        const picked=new Set([...document.querySelectorAll('#bk-annual input:checked')].map(el=>el.value))
        initial.title='Our Family · '+state.bookYear
        initial.style=styles[1]
        initial.chapters=headings.map(title=>({...blank(),title}))
        for(const {s,group} of suggestions(state.bookYear)) if(picked.has(s.key)) initial.chapters[group].items.push({key:s.key,media:[]})
      }
      const key=a==='bkEdit'?v:initial.id, draft=drafts['bk:'+key]
      change('bkBuilder',key)
      const next=getState()
      next.base=draft?draft.base:books[key]||null
      next.book=clone(draft?.fields||initial)
      next.active=draft?.active||0
      if(a==='bkBuildYear') next.query=state.bookYear
    } else if(['bkPreview','bkRead','bkSample'].includes(a)){
      if(a==='bkPreview') read()
      if(a==='bkRead'&&books[v]){
        const before=reading[v]||null
        const value={id:v,page:'cover',marks:[],...before,opened:Date.now()}
        if(!await savePlanEdit({type:'reading',id:v,before,value})) notify('Reading without saving your recent activity.')
      }
      change('bkReader',v)
      const next=getState()
      next.sample=a==='bkSample'
      next.preview=a==='bkPreview'?clone(book):a==='bkSample'?sample:null
      next.dark=matchMedia('(prefers-color-scheme: dark)').matches
    } else if(a==='bkMode') state.dark=!state.dark
    else if(a==='bkGo'||a==='bkMark'){
      const before=reading[id]||null
      const x=state.progress||before||{id,page:'cover',marks:[]}
      const list=pages(state.preview||books[id])
      const page=a==='bkGo'?v:list.find(p=>p.id===x.page)?.id||'cover'
      const marks=new Set(x.marks)
      if(a==='bkMark') marks.has(page)?marks.delete(page):marks.add(page)
      const value={id,page,marks:[...marks],opened:Date.now()}
      if(state.preview) state.progress=value
      else if(!await savePlanEdit({type:'reading',id,before,value})) return
    } else {
      read()
      const i=Number(v), delta=a.startsWith('bkUp')?-1:1
      if(a==='bkMore'){
        state.limit=(state.limit||15)+15
        document.querySelector('#bk-results').innerHTML=results()
        return
      }
      if(a==='bkSave'||a==='bkDiscard'){
        if(a==='bkSave'){
          if(!book.title.trim()) return notify('Enter a book title.')
          const operation={type:'book',id,before:state.base,value:{...book,updated:Date.now()}}
          if(prepare)return prepare(operation)
          if(!await savePlanEdit(operation))return
        } else if(state.confirm!==a){
          state.confirm=a
          document.querySelector('[data-do=bkDiscard]').textContent='Confirm discard'
          return
        }
        delete drafts[dk]
        if(!await persistDrafts()) notify('Could not clear the local draft.')
        undo()
        render()
        return
      }
      if(a==='bkAdd'){
        const s=sources().get(v)
        if(!s||book.chapters.some(c=>c.items.some(j=>j.key===v))) return
        chapter.items.push({key:v,media:(s.media||[]).map(path=>({path,caption:''}))})
      } else if(a==='bkRemove') chapter.items.splice(i,1)
      else if(a==='bkAppend'){book.chapters.push(blank());state.active=book.chapters.length-1}
      else if(a==='bkChapter') state.active=i
      else if(a==='bkDrop'){
        if(state.confirm!==a){
          state.confirm=a
          document.querySelector('[data-do=bkDrop]').textContent='Confirm removal'
          return
        }
        book.chapters.splice(state.active,1)
        state.active=0
      } else if(a==='bkSort'){
        const date=item=>sources().get(item.key)?.date||'9999'
        for(const c of book.chapters) c.items.sort((a,b)=>date(a).localeCompare(date(b)))
        book.chapters.sort((a,b)=>date(a.items[0]||{}).localeCompare(date(b.items[0]||{})))
        state.active=book.chapters.indexOf(chapter)
      } else if(a.endsWith('Chapter')) reorder(i,i+delta)
      else if(a.endsWith('Item')) chapter.items.splice(i+delta,0,chapter.items.splice(i,1)[0])
      state.confirm=''
      if(a!=='bkChapter') void remember()
      render(scroller.scrollTop)
      if(['bkAppend','bkChapter'].includes(a)) document.querySelector('#bk-chapter').scrollIntoView()
      return
    }
    render()
  }
  return {page,act,mount,input,dashboard,printBook}
}
