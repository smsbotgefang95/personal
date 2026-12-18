'use strict'
// Life stories own only the author's writing. Resolve links from the current
// visible journal so hidden memories, renamed people and edits stay in sync.
window.LifeLegacy=function({learningAreas=[],adjacentReview,reviewPeriod,rhythms,rhythmSources,native,duration,state,getState,data,stories,people,mediaGrid,sources,now,esc,btn,link,I,cover,
  planId,drafts,draftsReadable,persistDrafts,change,undo,render,savePlanEdit,notify}) {
  const future={
    ageVision:['My Life at Different Ages','Imagine an ordinary day at a milestone age','sun','Choose another age'],
    idealLife:['My Ideal Lifestyle','Explore different ways to live and work','leaf','Design a lifestyle'],
    readiness:['My Freedom Readiness','Look at five freedoms without scores','sun','Reflect on my freedom'],
    independence:['My Business Independence','Plan for time away from the business','grid','Plan my role'],
    transition:['My Life Transition Plan','Try a change before committing to it','calendar','Plan a transition'],
    letters:['My Future Self','Write a letter and return on a date you choose','calendar','Write to my future self'],
    waiting:['What Am I Waiting For?','Find a smaller way to start today','sun','Explore something I’ve postponed'],
    opportunities:['My Remaining Opportunities','Choose a horizon and imagine what fits','calendar','Explore an opportunity'],
    chapterReview:['My Next Chapter Review','Notice what changed and what to try next','book','Write a review'],
    present:['My Future Is Becoming My Present','Bring my plans into today','leaf']
  }
  const joy={
    joyPlan:['Things I Look Forward To','From tomorrow’s quiet morning to a trip with family','calendar','Add something to look forward to'],
    joyThanks:['My Gratitude & Everyday Abundance','Notice the good in an ordinary day','leaf','Write a gratitude note'],
    joyReview:['My Joy & Happiness Review','Reflect on a month, quarter or year','sun','Start a review'],
    joyLiving:['My Life Is for Living','A little room for joy today','sun'],
    joyTime:['My Happiness & Time','Make room for activities I enjoy','calendar','Add an activity'],
    joyEnergy:['My Energy Givers & Drainers','Notice what restores me and what takes energy','sun','Record an observation'],
    joyHobby:['My Simple Pleasures & Hobbies','Find something I can enjoy right now','leaf','Add a pleasure or hobby'],
    joySource:['My Sources of Joy','What lifts my spirits and how to make time for it','sun','Add a source of joy'],
    joyMoment:['My Happiest Moments','Revisit memories I choose','calendar','Choose a memory'],
    joyDay:['What Makes a Good Day for Me?','A short evening reflection','leaf','Reflect on today']
  }
  const learning={
    belief:['My Changing Beliefs & Understanding','Trace how an experience changed my thinking','sun','Record a change'],
    teaching:['What I Can Teach Others','Collect lessons worth passing on','book','Add a lesson'],
    studyReview:['My Lifelong Learning Review','Reflect on a month, quarter or year','calendar','Start a review'],
    mind:['My Mind Is Still Growing','Revisit what I am learning today','leaf'],
    knowledge:['Books & Knowledge in Practice','Connect an idea to my life and work','book','Capture an idea'],
    studyTime:['My Learning & Time','Compare my chosen activities and targets','calendar','Add an activity'],
    applied:['Knowledge I Have Applied','Follow an idea from action to wisdom','leaf','Record an application'],
    curiosity:['My Curiosity List','Keep questions and revisit your answers','sun','Add a question'],
    skill:['My Learning Goals & Skills','Choose a skill and follow your practice','leaf','Add a skill'],
    discovery:['My Learning Journal','Capture a discovery or a practice session','book','Record a discovery']
  }
  const topics={subject:'Subject',learningArea:'Life Area',interest:'Personal interest'}
  const sections={
    ...learning,
    ...joy,
    joyRecipe:['My ingredients for a good day','Things that make a day feel full','leaf','Choose ingredients'],
    ...future,
    chapters:['My Life Chapters','Places, people and years that shaped me','book','New chapter'],
    turns:['Life Turning Points','Decisions and changes in direction','sun','Add turning point'],
    achievements:['My Life Achievements','Small victories and major milestones','check','Add achievement'],
    challenges:['Challenges, Resilience & Recovery','Difficult seasons and the support I found','leaf','Reflect privately'],
    wisdom:['My Wisdom & Legacy','Life lessons and family traditions','grid','Add wisdom'],
    letters:['Letters to My Future Self & Loved Ones','Private letters to revisit in my own time','calendar','Write a letter']
  }
  const benefits=['Joy','Meaning','Relaxation','Connection','Creativity','Accomplishment']
  const prompts={
    belief:{former:'What did I believe before?',origins:'Why did I believe it?',challengeEvent:'What experience challenged that belief?',presentView:'What do I believe now?',uncertain:'What am I still uncertain about?',behavior:'How has this changed my behavior?',...topics},
    teaching:{teachCategory:'Category',expertise:'What can I teach?',pathToLearning:'How did I learn it?',audience:'Who might benefit?',teachToday:'What would I teach differently today?',example:'A story or exercise I would share',...topics},
    studyReview:{span:'Review period',anchor:'A date within this period',valuable:'What was the most valuable thing I learned?',changedMind:'What changed my thinking?',newSkill:'What new skill did I develop?',used:'What knowledge did I actually apply?',fromOthers:'What did I learn from someone else?',passedOn:'What did I teach someone?',wonder:'What am I still curious about?',nextLearning:'What would I like to learn next?',timeEnough:'Am I making enough time for intellectual growth?'},
    knowledge:{medium:'Source type',originTitle:'Book, source or speaker',bookLink:'Books in Practice book URL (optional)',insight:'What did I learn from this source?',reality:'How does this relate to my reality?',judgment:'Where do I agree or disagree, and why?',personalChange:'What could I change in my personal life?',businessChange:'What could I change in my business?',experience:'What happened when I tried it?',...topics},
    studyTime:{subject:'Subject for this activity',weekly:'Desired hours per week',monthly:'Desired hours per month',yearly:'Desired hours per year'},
    applied:{lessonTaken:'What did I learn?',actionTaken:'How did I apply it?',observation:'What did I observe?',resultSeen:'What was the result?',wisdomGained:'What wisdom will I carry forward?',...topics},
    curiosity:{phase:'Where am I with this question?',...topics,reasonToAsk:'Why am I curious?',understanding:'What have I found out?',application:'How have I used it?',explore:'What would I like to explore next?'},
    skill:{currentLevel:'Current level',desiredLevel:'Desired level',...topics,motivation:'Why do I want to learn this?',proficiency:'What would proficiency look like?',resources:'Resources',practicePlan:'My learning and practice plan',milestones:'Milestones and accomplishments',ability:'What can I do now that I couldn’t do before?'},
    discovery:{learned:'What did I learn or practice today?',sourceName:'Where did I learn it? (book, trip, person or experience)',surprised:'What surprised me?',reconsidered:'What did I previously misunderstand?',relevance:'How does this relate to my life or business?',explore:'What would I like to explore next?',...topics},
    joyPlan:{when:'When (optional)',anticipation:'What am I looking forward to?',outcome:'Where am I with this?',afterward:'What happened and what do I want to remember?'},
    joyThanks:{once:'What do I have today that I once wished for?',ordinary:'What do I take for granted?',priceless:'What do I have that money cannot buy?',season:'What do I appreciate about this stage of life?',surprise:'What went unexpectedly well today?',miss:'Which ordinary experience would I miss?'},
    joyReview:{span:'Review period',anchor:'A date within this period',happy:'What made me happiest?',alive:'When did I feel most alive?',who:'Who brought me joy?',worry:'What did I spend too much time worrying about?',neglected:'Which simple pleasures did I neglect?',enough:'Did I make enough time for enjoyment?',again:'What would I like to do more often?',stop:'What could I stop doing to make room for happiness?'},
    joyTime:{benefits:'What this gives me',weekly:'Desired hours per week',monthly:'Desired hours per month',yearly:'Desired hours per year',note:'How could I make room for it?'},
    joyEnergy:{effect:'How did I feel afterward?',context:'What was I doing and where?',changePlan:'What would I like to do?',step:'One change to try'},
    joyHobby:{minutes:'Minutes needed',effort:'Energy needed',setting:'Where',companyType:'Company',budget:'Cost',familiar:'My relationship to this hobby',step:'How could I start?'},
    joySource:{why:'Why does this make me happy?',company:'Who do I enjoy sharing it with?',time:'How much time do I need?',cost:'What does it cost?',lastEnjoyed:'When did I last enjoy it?',more:'How could I enjoy it more often?'},
    joyMoment:{myAge:'My age then (optional)',place:'Place',activity:'Activity',scale:'Kind of experience',reason:'What made this moment special?'},
    joyRecipe:{ingredients:'What makes a good day for me? Write one ingredient per line.'},
    joyDay:{enjoyed:'What made today enjoyable?',repeat:'What would I like to repeat?'},
    waiting:{area:'What have I put off?',why:'Why does this matter to me?',barrier:'What am I waiting for?',small:'What smaller version could I enjoy now?',first:'What could I do today?',check:'When would I like to revisit this?',progress:'Where am I now?',outcome:'What happened?'},
    opportunities:{experience:'Experience',years:'Planning horizon in years',times:'How many times per year?',meaning:'Why do I want to make room for this?',first:'Which occasion would I like to plan first?'},
    chapterReview:{span:'Review period',anchor:'A date within this period',closer:'Am I getting closer to the life I want?',delay:'What am I still postponing unnecessarily?',gain:'What have I gained more freedom to do?',release:'What responsibilities could I release?',enjoy:'Am I enjoying the life I worked so hard to build?',thanks:'What would my future self thank me for doing this month?'},
    readiness:{money:'Financial freedom · Can I afford the life I want?',time:'Time freedom · How much of my week can I choose?',physical:'Physical freedom · What can I comfortably do?',together:'Relationship freedom · Can I be with the people I love?',location:'Location freedom · Can I live and travel where I want?',step:'One freedom to make room for next'},
    independence:{hours:'Desired business hours per week',depends:'What still depends entirely on me?',delegate:'What could I delegate and to whom?',automate:'What could I automate?',eliminate:'What could I stop doing?',month:'What prevents a month away?',quarter:'How would the business run without me for 90 days?',keep:'What do I enjoy keeping?',step:'My next handoff'},
    transition:{stage:'Stage',target:'Target date',first:'What needs to happen first?',conditions:'What financial conditions would make this comfortable?',transfer:'Which responsibilities will transfer and to whom?',time:'How will I use the time I gain?',trial:'What can I try for 30 days?',check:'When will I review the trial?',result:'What did I learn and what will I change?'},
    ageVision:{age:'Age',home:'Where and how do I live?',work:'How much do I work?',company:'Who do I spend time with?',ability:'What do I want to remain able to do?',learn:'What am I learning and experiencing?',give:'What am I contributing?',day:'An ordinary day in my life'},
    idealLife:{style:'Lifestyle',day:'What does a good day look like?',location:'Where would I spend my time?',work:'How would work fit?',company:'Who would I make time for?',needs:'What would make this possible?',week:'My Ideal Week'},
    chapters:{end:'End date · leave blank for an ongoing chapter',place:'Where did I live?',people:'Who mattered to me?',events:'What happened during these years?',struggles:'Challenges I faced',wins:'What I achieved',lesson:'What I learned',change:'How did this chapter change me?'},
    turns:{event:'What happened?',before:'What was life like before?',decision:'What decision did I make?',after:'What changed afterward?',cost:'What did it cost me?',gain:'What did I gain?',today:'Would I make the same choice today?'},
    achievements:{category:'Area of life',win:'What did I accomplish?',steps:'How did I get there?',meaning:'Why does this matter to me?',people:'Who helped me along the way?'},
    challenges:{event:'What happened?',feelings:'How did I feel?',recovery:'How did I get through it?',people:'Who helped me?',strength:'What strengths did I discover?',advice:'What would I tell my younger self?',ongoing:'What am I still working through?'},
    wisdom:{topic:'Theme',message:'What do I want to pass on?',origin:'Which experience taught me this?',tradition:'What family story or tradition do I want to preserve?',remember:'What do I hope my children remember?'},
    letters:{recipient:'To',body:'My letter',revisit:'Optional date to revisit',seen:'I have revisited this letter'}
  }
  const choices={
    teachCategory:['Business and entrepreneurship','Real estate','Marriage and family','Financial independence','Health and longevity','Mistakes and lessons learned','Personal philosophy','Practical life skills','Other'],
    medium:['Book','Article','Course','Documentary','Podcast','Conversation','Other'],
    phase:['Curious','Exploring','Understood','Applied','Revisited'],
    learningArea:learningAreas,
    outcome:['Looking forward','Completed','Set aside'],
    effect:['Energy giver','Energy drainer','Mixed','Unsure'],
    changePlan:['Increase','Reduce','Delegate','Simplify','Eliminate','Keep observing'],
    effort:['Low','Moderate','High'],
    setting:['At home','Outdoors','Elsewhere','Anywhere'],
    companyType:['Alone','With someone','Either'],
    budget:['Free','Inexpensive','Higher cost'],
    familiar:['A favorite','Always wanted to try','Used to love','Other'],
    scale:['Simple pleasure','Major experience','Other'],
    area:['Travel','Time together','Learning','Hobby','Vacation','Fewer responsibilities','Other'],
    progress:['Considering','Trying a smaller version','Enjoyed','Set aside'],
    experience:['Travel','Family gatherings','Holidays','Adventure','Traditions','Other'],
    span:['Monthly','Quarterly','Yearly'],
    feature:['Keep off dashboard','Show on dashboard'],
    stage:['Exploring','Preparing','Trying for 30 days','Reviewing','Adopted','Paused','Completed'],
    style:['Working by choice','Semi-retirement','Full retirement','Extended international travel','Living between countries','More time with family','A simpler, slower life','Custom'],
    week:rhythms,
    category:['Family','Career','Financial','Health','Character','Relationships','Personal growth','Contribution','Other'],
    topic:['Life','Marriage','Parenting','Money','Business','Mistakes to learn from','Family traditions','Family stories','Other']
  }
  const db=data.lifeStory||{}, id=state.ref, dk='ls:'+id
  const list=()=>Object.values(db).sort((a,b)=>b.date.localeCompare(a.date))
  const includes=(chapter,s)=>s.date>=chapter.date&&s.date<=(chapter.end||now)
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const row=h=>'<div class="le-row">'+h+'</div>'
  const box=(title,h)=>'<article class="lc-box"><h3>'+esc(title)+'</h3>'+h+'</article>'
  const wrap=h=>'<div class="le-length pg pv-page ls-page le-form">'+h+'</div>'
  const button=(a,t,v='')=>btn(a,esc(t),'le-ghost',v)
  const open=(x,prefix='')=>link('lsOpen',prefix+x.title,x.id)
  const ready=x=>x.kind==='letters'&&x.revisit&&x.revisit<=now&&!x.seen
  const dateLine=x=>x.date+(x.kind==='chapters'?' – '+(x.end||'Present'):'')
  function related(key,skipPractice=false){
    const linked=Object.values(db).filter(x=>!(skipPractice&&x.kind==='discovery')&&!['letters','challenges'].includes(x.kind)&&x.refs.includes(key))
    const completed=key.startsWith('goal:')?data.goals?.[key.slice(5)]:key.startsWith('plan:')?data.commitments?.[key.slice(5)]?.plan:null
    const add=completed?.status==='Completed'&&!linked.some(x=>x.kind==='achievements')
    return linked.map(x=>open(x,'Life story · ')).join('')+(add?link('lsAchieve','Record as achievement',key):'')
  }
  function catalog(){
    const map=new Map()
    if((state.initial?.kind||db[id]?.kind)==='joyEnergy'){
      for(const [key,x] of Object.entries(data.wellness||{}))if(x.kind==='daily')
        map.set('energy:'+key,{type:'Energy check-in',title:x.date,action:'wbEnergy',ref:'',checkin:x})
    }
    if(learning[state.initial?.kind||db[id]?.kind]){
      for(const x of Object.values(data.lifeBooks||{}))
        map.set('book:'+x.id,{type:'My Bookshelf',title:x.title,action:'bkRead',ref:x.id})
    }
    if(['belief','teaching','studyReview','knowledge','studyTime','applied','curiosity','skill','discovery','joyPlan','joyThanks','joyReview','joyTime','joyEnergy','joyHobby','joySource','joyMoment','joyDay','transition','readiness','independence','waiting','opportunities','chapterReview'].includes(state.initial?.kind||db[id]?.kind)){
      for(const [type,records] of Object.entries(rhythmSources())){
        if(!['Weekly Focus','Personal Commitments','Life Vision & Goals'].includes(type))continue
        for(const r of records)map.set(r.key,{...r,type})
      }
      for(const x of Object.values(data.relationships||{}))if(x.kind==='shared')
        map.set('shared:'+x.id,{type:'Shared experience',title:x.title||x.date,action:'rcNotice',ref:x.id})
      for(const x of Object.values(data.dreams||{}))
        map.set('dream:'+x.id,{type:'My Lifetime Bucket List',title:x.title,action:'drDetail',ref:x.id})
      for(const x of Object.values(data.experiments||{}))if(x.kind==='trial')
        map.set('trial:'+x.id,{type:'Life Experiments',title:x.title,action:'xpDetail',ref:x.id})
    }
    for(const x of list()) if(x.id!==id&&x.kind!=='letters')
      map.set('story:'+x.id,{type:sections[x.kind][0],title:x.title,action:'lsOpen',ref:x.id})
    for(const p of people) map.set('person:'+p,{type:'Person',title:p,action:'person',ref:p})
    for(const x of Object.values(data.valuesLibrary||{})) if(['value','principle'].includes(x.kind))
      map.set('pv:'+x.id,{type:x.kind,title:x.title,action:'pvDetail',ref:x.id})
    for(const [key,s] of sources()){
      if(key.startsWith('item:')) continue
      if(s.story?.raw.growthMilestone&&learning[state.initial?.kind||db[id]?.kind])
        map.set('milestone:'+s.story.id,{...s,type:'Personal Growth milestone',title:s.date+' · '+s.title})
      if(map.has(key))continue
      const status=key.startsWith('goal:')?data.goals?.[s.ref]?.status:data.commitments?.[s.ref]?.plan?.status
      const label=[s.date,s.title,status].filter(Boolean).join(' · ')
      map.set(key,{...s,title:label,type:s.story?.journal&&s.type==='Memory'?'Journal':s.type})
    }
    return map
  }
  const canonical=k=>k.startsWith('person:')?'person:'+PeopleMerge.normalize(data,k.slice(7)):k
  const refs=x=>[...new Set(x.refs.map(canonical))]
  function sourcePicker(){
    const query=document.querySelector('#ls-search')?.value.trim().toLowerCase()||''
    const type=document.querySelector('#ls-type')?.value??(state.chooseMemory?'entries':'')
    const selected=state.selected
    const names=[...selected].map(k=>button('lsRemove','Remove · '+(state.catalog.get(k)?.title||'Unavailable link'),k))
    const results=[]
    const moment=state.initial.kind==='joyMoment'
    const chosen=moment&&[...selected].some(k=>k.startsWith('entry:'))
    for(const [key,s] of state.catalog){
      if(moment&&((chosen&&key.startsWith('entry:'))||(!chosen&&!type&&!key.startsWith('entry:'))))continue
      if(selected.has(key)||(type==='entries'?!key.startsWith('entry:'):type&&type!==s.type)) continue
      if(query&&![s.title,s.story?.lesson,s.story?.note].some(t=>t?.toLowerCase().includes(query))) continue
      results.push(link('lsAdd',s.type+' · '+s.title,key))
      if(results.length===20) break
    }
    return row(names.join(''))+(results.length?results.join('')+ (results.length===20?note('First 20 matches · narrow the search to see more.'):''):note('No matching sources.'))
  }
  function field(k,label,x){
    const v=x[k]||''
    if(k==='benefits')return box(label,benefits.map(t=>'<label class="fw-choice"><input name="benefit" type="checkbox" value="'+t+'" '+(x.benefits?.includes(t)?'checked':'')+'>'+t+'</label>').join(''))
    if(['weekly','monthly','yearly','minutes'].includes(k))return '<label class="le-field">'+esc(label)+'<input type="number" name="'+k+'" min="0" step="any" value="'+esc(v)+'"></label>'
    if(k==='years'||k==='times')return '<label class="le-field">'+esc(label)+'<input type="number" name="'+k+'" min="1" step="1" value="'+esc(v)+'"></label>'
    if(k==='myAge')return '<label class="le-field">'+esc(label)+'<input type="number" min="0" step="1" name="myAge" value="'+esc(v)+'"></label>'
    if(k==='hours')return '<label class="le-field">'+esc(label)+'<input type="number" name="hours" min="0" max="168" step="any" value="'+esc(v)+'"></label>'
    if(k==='age')return '<label class="le-field">Age<input name="age" type="number" min="1" step="1" value="'+esc(v)+'"></label>'
    if(k==='seen') return '<label class="fw-choice"><input type="checkbox" name="seen" '+(v?'checked':'')+'>'+esc(label)+'</label>'
    const control=choices[k]?'<select name="'+k+'"><option value="">Optional</option>'+choices[k].map(t=>'<option '+(t===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>':
      ['date','when','lastEnjoyed','end','revisit','target','check','anchor','title','recipient'].includes(k)?'<input type="'+(['title','recipient'].includes(k)?'text':'date')+'" name="'+k+'" value="'+esc(v)+'">':
      '<textarea name="'+k+'" rows="'+(k==='body'?12:3)+'">'+esc(v)+'</textarea>'
    return '<label class="le-field">'+esc(label)+control+'</label>'
  }
  const featured=['ageVision','transition','readiness','opportunities','waiting']
  function estimate(x){
    const n=Number(x.years)*Number(x.times)
    if(![x.years,x.times].every(v=>/^[1-9][0-9]*$/.test(v))||!Number.isSafeInteger(n))return ''
    return x.years+' × '+x.times+' = '+n.toLocaleString('en-US')+(n===1?' possible occasion':' possible occasions')
  }
  const periodOf=x=>reviewPeriod(x.span,x.anchor)
  function editor(){
    const x=drafts[dk]?.fields||state.initial
    state.catalog=catalog()
    state.selected=new Set(refs(x))
    cover(sections[x.kind][0],state.base?'Edit entry':sections[x.kind][3])
    const types=[...new Set([...state.catalog.values()].map(s=>s.type))]
    const guidance=x.kind==='belief'?note('Link a value, principle or dated experience under Link sources. Edit this record to keep earlier versions of your thinking.'):
      x.kind==='teaching'?note('Use Link sources for life stories, books and people. You can select this lesson in My Bookshelf. Nothing is shared automatically.'):
      x.kind==='studyReview'?note('Choose any questions that matter to you. Link discoveries, practice notes and applications below.'):
      x.kind==='knowledge'?note('Paste the address of an open book from Books in Practice or link a book from My Bookshelf below. Only your notes and links are saved here.'):
      x.kind==='studyTime'?note('Enter the exact activity name from Time Tracker. Assign one subject to each activity and leave unwanted targets blank.'):
      x.kind==='applied'?note('Use Link sources for ideas, discoveries, experiments, decisions, lessons and personal growth milestones. Edit later to add results.'):
      learning[x.kind]?note('Use Link sources for goals, commitments, Weekly Focus, people, books, trips and memories. Your notes follow journal sync and backup settings.'):
      x.kind==='joyPlan'?note('Link dreams, shared experiences, weekly plans or a memory under Link sources. Once completed, open the saved plan to preview a new memory if needed.'):
      x.kind==='joyTime'?note('Use the exact activity name from Time Tracker. Only your saved names, choices and targets enter journal sync and backups. Leave unwanted targets blank.'):
      x.kind==='joyEnergy'?note('Link a dated energy check-in, business independence plan or experiment under Link sources.'):
      x.kind==='joyMoment'?note('Select one visible journal entry or memory under Link sources. Its date, people and photos stay with the original. Add a personal caption if you like.'):
      x.kind==='joyRecipe'?note('Try sleep, a meaningful conversation, movement, learning, satisfying work, time to play or a quiet hour.'):
      x.kind==='joySource'?note('Link people, dreams and memories with their original photos under Link sources.'):
      x.kind==='letters'?box('Dear future me',note('What have you accomplished or stopped worrying about? What did you make time for? What do you still appreciate? What should you remember about today?')+note('Choose a birthday or another date to revisit in Life Compass. No message is sent.')):''
    const planning=['readiness','independence','transition'].includes(x.kind)
    return wrap((planning?note('Journal sync and backups include these answers. Keep sensitive amounts and medical details in their own sections.'):'')+guidance+'<form id="ls-form" class="le-form">'+
      (x.kind==='joyDay'?ingredientPicker(x):'')+
      Object.entries({...(x.kind==='joyMoment'?{title:'Personal caption (optional)'}:x.kind==='joyRecipe'?{}:{...(x.kind==='joyDay'?{}:{title:({belief:'Belief or topic',teaching:'Lesson title',studyReview:'Title (optional)',knowledge:'Idea',studyTime:'Activity name',applied:'Application title',curiosity:'My question',skill:'Skill or learning goal',discovery:'Title (optional)'})[x.kind]||'Title'}),date:x.kind==='chapters'?'Start date':'Date'}),...prompts[x.kind],...(featured.includes(x.kind)?{feature:'My Future Is Becoming My Present · show the title and selected next step'}:{}),...(x.kind==='letters'&&state.base?{response:'My reply today · '+now}:{})}).map(([k,l])=>field(k,l,x)).join('')+
      (x.kind==='opportunities'?'<output id="ls-estimate" aria-live="polite">'+esc(estimate(x))+'</output>':'')+
      '<details class="pg-fold" '+(x.kind==='joyMoment'||state.chooseMemory?'open':'')+'><summary>Link sources · <span id="ls-count">'+state.selected.size+'</span></summary>'+
      note(x.kind==='chapters'?'Memories in these dates appear automatically. Select favorites to feature their photos and videos.':'Choose existing records to keep their original details and media.')+
      '<label class="le-field">Source type<select id="ls-type"><option value="">All sources</option>'+
      (x.kind==='joyPlan'?'<option value="entries" '+(state.chooseMemory?'selected':'')+'>Memories and journal</option>':'')+types.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select></label>'+
      '<label class="le-field">Find a person, date, title or lesson<input id="ls-search" type="search"></label><div id="ls-results">'+sourcePicker()+'</div></details>'+
      '<p class="le-mini" role="status" id="ls-status"></p>'+row(btn('lsSave','Save','le-go')+button('back','Back')+button('lsDiscard','Discard draft'))+'</form>')
  }
  function read(){
    const f=new FormData(document.querySelector('#ls-form'))
    const x={...state.initial,...Object.fromEntries(f),refs:[...state.selected]}
    if(x.kind==='joyTime')x.benefits=f.getAll('benefit')
    delete x.benefit
    if(x.kind==='joyDay')x.picked=f.getAll('ingredient')
    delete x.ingredient
    if(x.kind==='letters') x.seen=f.has('seen')
    return x
  }
  function refreshPicker(){
    document.querySelector('#ls-count').textContent=state.selected.size
    document.querySelector('#ls-results').innerHTML=sourcePicker()
  }
  async function input(el){
    if(el?.id==='ls-search'||el?.id==='ls-type') return refreshPicker()
    const status=document.querySelector('#ls-status')
    state.confirmDiscard=false
    document.querySelector('[data-do=lsDiscard]').textContent='Discard draft'
    drafts[dk]={fields:read(),base:state.base,id:'',areas:[],originalAreas:[]}
    const output=document.querySelector('#ls-estimate')
    if(output)output.textContent=estimate(drafts[dk].fields)
    status.textContent=await persistDrafts()?'Draft saved':'Draft storage unavailable. Save before leaving.'
  }
  function answers(x){
    const header=x.kind==='joyDay'&&x.picked?.length?box('What was there today',x.picked.map(note).join('')):
      x.kind==='opportunities'?box('My chosen horizon',note(estimate(x))):
      ['chapterReview','joyReview','studyReview'].includes(x.kind)?box(periodOf(x).label,note('Recorded '+x.date)):''
    return header+Object.entries(prompts[x.kind]).filter(([k])=>k!=='end'&&x[k])
      .map(([k,l])=>box(l,'<p class="ls-text">'+esc(k==='seen'?'Yes':k==='benefits'?x[k].join(' · '):x[k])+'</p>')).join('')
  }
  const dailyQuestions=['If I already had the freedom I am working toward, what would I do differently today?','Who would I like to spend an unhurried hour with?','Which small part of my ideal week fits today?','What can I let go of this week?','What could I enjoy before everything is ready?','What would make today feel more like the life I want?','What could I try for just one afternoon?']
  const question=()=>dailyQuestions[Math.floor(Date.parse(now)/86400000)%dailyQuestions.length]
  function presentCard(){
    return '<section class="lc-box pv-summary">'+link('lsFuturePage',future.present[0],'present')+note(question())+'</section>'
  }
  function present(demo=false){
    cover(future.present[0],demo?'Fictional example · No saved changes':'My Future Life')
    const examples=['At 70 · Spend spring near family','Try a three-day workweek','Time · Protect Friday mornings','Two family trips each year','A picnic near home this weekend']
    const labels=['My next milestone','My current transition','Freedom I’m working toward','Experiences to prioritize','Something I can enjoy now']
    const rows=demo?[]:list().filter(x=>x.feature==='Show on dashboard'&&x.date<=now)
    const cards=featured.map((kind,i)=>{
      const matches=rows.filter(x=>x.kind===kind&&!['Paused','Completed'].includes(x.stage)&&!['Enjoyed','Set aside'].includes(x.progress))
      const visible=kind==='opportunities'?matches:matches.slice(0,1)
      const content=visible.map(x=>open(x)+note(({ageVision:x.age?'Age '+x.age:'',transition:x.target,readiness:x.step,opportunities:estimate(x),waiting:x.small||x.first})[kind]||'')).join('')
      return box(labels[i],demo?note(examples[i]):content||button('lsFuturePage',future[kind][0],kind))
    }).join('')
    return wrap(note(question())+(demo?'':row(button('lsSample','Fictional example','present')+button('lsFuturePage','My Next Chapter Review','chapterReview')))+cards+
      (demo?'':note('Choose Show on dashboard in a record to feature it here. The latest active selection appears for each heading, with all selected opportunities.')))
  }
  function sample(k){
    if(k==='mind')return mind(true)
    if(k==='joyLiving')return living(true)
    if(k==='present')return present(true)
    const x={
      belief:{title:'What makes a good teacher?',former:'A good teacher has every answer.',origins:'I admired confident speakers.',challengeEvent:'A mentor asked me to demonstrate my approach before offering advice.',presentView:'Good teachers make room for the learner to think.',uncertain:'When should I step in?',behavior:'I ask a question before giving advice.'},
      teaching:{title:'How to pass on a routine',teachCategory:'Business and entrepreneurship',expertise:'Explain the outcome, then demonstrate one complete example.',pathToLearning:'I trained a colleague to prepare handoffs.',audience:'A first-time team lead',teachToday:'Let the learner explain it back.',example:'Swap roles on the second handoff.'},
      studyReview:{title:'Learning to teach',span:'Quarterly',anchor:'2026-04-01',date:'2026-06-30',valuable:'Practice beats a long explanation.',changedMind:'A colleague taught me to pause.',newSkill:'Asking open questions.',used:'We swapped roles.',fromOthers:'How to listen for confusion.',passedOn:'A handoff routine.',wonder:'How do people remember a new habit?',nextLearning:'Explore spaced practice.',timeEnough:'Protect one quiet hour on Fridays.'},
      knowledge:{title:'Make the next step visible',medium:'Book',originTitle:'The Small Workshop',insight:'Leave a clear starting point for tomorrow.',reality:'I spend the first part of the morning deciding where to start.',judgment:'Useful for routines, less so for an emergency.',personalChange:'Leave my sketchbook open.',businessChange:'End each meeting with an owner and a next step.',experience:'We started the next meeting with a decision.'},
      studyTime:{title:'Reading · 3h recorded this week',subject:'History',weekly:'4',monthly:'16',yearly:'180'},
      applied:{title:'A repeatable handoff',lessonTaken:'A written process makes delegation easier.',actionTaken:'Documented lead follow-up.',observation:'My team asked fewer routine questions.',resultSeen:'I had an uninterrupted hour for planning.',wisdomGained:'A clear handoff gives both people more freedom.'},
      curiosity:{title:'How did Roman aqueducts carry water uphill?',phase:'Exploring',subject:'Ancient Rome',learningArea:'Intellectual',interest:'Travel',reasonToAsk:'I noticed the arches on a walk.',understanding:'Most channels used a gentle downhill slope. In some valleys a closed pipe let water rise again below its starting height.',explore:'Sketch the route across a valley.'},
      skill:{title:'Evening photography',currentLevel:'I rely on automatic settings.',desiredLevel:'Choose exposure by hand',subject:'Photography',learningArea:'Intellectual',interest:'Travel',motivation:'Remember evening walks.',proficiency:'Capture a sharp street scene after sunset.',resources:'Camera manual and a tripod',practicePlan:'Try three shutter speeds each Friday.',milestones:'First clear twilight photo',ability:'I can control motion blur.'},
      discovery:{title:'Light on the river',learned:'A slower shutter made the river look smooth.',sourceName:'An evening walk with a friend',surprised:'The bridge stayed sharp.',reconsidered:'I thought every long exposure would be blurry.',relevance:'I can photograph the places we visit at dusk.',explore:'Try moving lights next time.',subject:'Photography',learningArea:'Intellectual',interest:'Travel'},
      joyPlan:{when:'2026-06-20',anticipation:'Taking the ferry to see my sister.',outcome:'Completed',afterward:'We stayed on deck together until the last light faded.'},
      joyThanks:{once:'A small garden outside my kitchen.',ordinary:'Fresh water from the tap.',priceless:'A neighbor who knows my name.',season:'Time to grow herbs.',surprise:'The basil came back.',miss:'Picking leaves for dinner.'},
      joyReview:{span:'Monthly',anchor:'2026-06-01',date:'2026-06-30',happy:'Sunday breakfasts together.',alive:'Swimming at sunrise.',who:'My cousins.',worry:'Planning every detail.',neglected:'Sketching.',enough:'I enjoyed the slow weekends.',again:'Visit the lake.',stop:'Checking work email on Sundays.'},
      joyTime:{benefits:['Joy','Connection'],weekly:'3',monthly:'12',yearly:'150',note:'A walk with a friend after lunch.'},
      joyEnergy:{effect:'Energy drainer',context:'Three back-to-back status meetings.',changePlan:'Simplify',step:'Try a single written update on Fridays.'},
      joyHobby:{minutes:'5',effort:'Low',setting:'Outdoors',companyType:'Either',budget:'Free',familiar:'Used to love',step:'Sketch one leaf in the garden.'},
      joySource:{why:'Gardening gives me a quiet start and fresh herbs.',company:'My neighbor and I trade seedlings.',time:'Twenty minutes before breakfast.',cost:'A packet of seeds each spring.',lastEnjoyed:'2026-05-10',more:'Leave the watering can by the door.'},
      joyMoment:{myAge:'52',place:'The kitchen at home',activity:'Making dumplings together',scale:'Simple pleasure',reason:'Three generations at the same table, laughing at the shapes.'},
      joyDay:{picked:['An unhurried morning','Time outdoors'],enjoyed:'A walk to the market with a friend.',repeat:'Leave the phone at home on Sunday walks.'},
      waiting:{area:'Time together',why:'I miss our long conversations.',barrier:'Waiting for a shared vacation week.',small:'A picnic near home this weekend.',first:'Choose a park together.',progress:'Trying a smaller version'},
      opportunities:{experience:'Travel',years:'10',times:'2',meaning:'See a new place with family each spring and fall.',first:'A spring train trip.'},
      chapterReview:{span:'Quarterly',anchor:'2026-04-01',date:'2026-06-30',closer:'I kept three Fridays free.',delay:'A family train trip.',gain:'Time for a long walk.',release:'Rotate meeting notes.',enjoy:'We ate outside most evenings.',thanks:'Choose a date for our trip.'},
      readiness:{money:'Try a month on the planned budget.',time:'Protect two afternoons a week.',physical:'Walk the old town without rushing.',together:'Keep Sundays for family.',location:'Test a month abroad.',step:'Practice a work-free Friday.'},
      independence:{hours:'20',depends:'I approve every estimate.',delegate:'Let Mei handle routine estimates.',automate:'Schedule the weekly summary.',eliminate:'Retire duplicate reports.',month:'Train a backup for urgent calls.',quarter:'Rotate approvals with a named deputy.',keep:'Mentoring the team.',step:'Write the approval checklist together.'},
      transition:{stage:'Preparing',target:'2027-06-01',first:'Move to three workdays a week.',conditions:'Test the new household budget.',transfer:'Hand off Thursday meetings to Sam.',time:'Friday hikes with friends.',trial:'Keep Fridays free for 30 days.',check:'2027-05-01'},
      ageVision:{age:'70',home:'Near a park and a train station.',work:'Mentor on Tuesday mornings.',company:'Sunday supper with family.',ability:'Walk to the market and carry groceries home.',learn:'Sketch one new place each month.',give:'Teach a neighborhood class.',day:'Coffee outdoors, a walk with Mei, then time to paint.'},
      idealLife:{style:'Semi-retirement',day:'Three mornings of work and two days outdoors.',location:'Home in spring, a month abroad in autumn.',company:'A standing lunch with friends.',needs:'Prepare for long walks and test a shorter workweek.',week:'Retirement'},
      letters:{recipient:'My future self',body:'Do you still take Friday walks with Dad? I hope you remember how slowly he tells a story and how much we laugh.',revisit:'2030-05-12'}
    }[k]
    cover((learning[k]||joy[k]||future[k])[0],'Fictional example · No saved changes')
    return wrap((learning[k]?box(x.title,''):'')+(k==='joyTime'?box('Walking together',note('This week · 2h 30m recorded · 3h desired')):k==='joyHobby'?box('Sketch a leaf',note('Five minutes in the garden')):'')+answers({...x,kind:k})+(k==='letters'?box('Reply · 2030-05-12',note('We still walk on Fridays. Now I bring a notebook.')):''))
  }
  const businessGroups=['In Business','On Business','Personal','Unclassified','Overlap']
  function business(entries){
    if(window.LifeJournalWeb)return note('Read Time Tracker totals in the Mac or iPhone app.')
    const report=state.businessReport||{}
    const feed=report.feed
    let h=row(report.busy?note('Reading totals…'):button('lsReadBusiness',feed?'Refresh totals':'Read Time Tracker totals')+
      (feed?button('lsDisconnect','Disconnect'):''))
    if(report.error)h+=note('Could not read totals. Check pairing and connectivity.'+(feed?' Previous snapshot shown.':''))
    if(feed){
      const sums=new Map(businessGroups.map(g=>[g,0]))
      for(const [,label,ms] of feed.rows){
        const group=label??'Overlap'
        sums.set(group,sums.get(group)+ms)
      }
      const work=sums.get('In Business')+sums.get('On Business')
      const target=entries.find(x=>x.hours!==''&&x.hours!=null&&x.date<=now)
      h+=note('Connected · '+feed.from+' – '+feed.through+' · Eastern time')+
        (feed.rows.length?businessGroups.map(g=>'<div class="le-row"><strong>'+esc(g)+'</strong><span>'+duration(sums.get(g))+'</span></div>').join('')+
          note('Recorded business time per week · '+duration(work/4)+(target?' · Desired '+target.hours+' h ('+target.date+')':'')):
          note('No time recorded for these dates.'))+note('Snapshot · '+feed.asOf.replace('T',' '))
    }
    return box('Optional financial scenario',note('Save your responsibilities and handoffs here. Open a saved plan to reuse its target hours in Financial Freedom. Income figures stay in financial planning.')+
      button('fiSection','View business scenarios','owner'))+
      box('Time Tracker · Read-only',h+note('Business time adds In Business and On Business over 28 days. Financial Freedom uses all categories mapped to Work, which can include other jobs. Personal includes Survival. Cross-group overlaps count once, separately. No task names or notes. Disconnect or leave to clear the snapshot.'))
  }
  async function readBusiness(){
    if(window.LifeJournalWeb||id!=='independence'||state.businessReport?.busy)return
    const report=state.businessReport={busy:true,feed:state.businessReport?.feed}
    render()
    try{
      const result=await native({op:'businessTotals'}),x=result?.value
      if(result?.status!==200||x?.kind!=='businessTotals'||!Journal.validDate(x.from)||!Journal.validDate(x.through)||
        Date.parse(x.through)-Date.parse(x.from)!==27*86400000||typeof x.asOf!=='string'||!Array.isArray(x.rows)||
        !x.rows.every(([d,g,ms])=>Journal.validDate(d)&&d>=x.from&&d<=x.through&&(g===null||businessGroups.includes(g))&&Number.isSafeInteger(ms)&&ms>0))throw Error()
      report.feed=x
    }catch{report.error=true}
    report.busy=false
    if(getState()===state&&state.businessReport===report)render()
  }
  function readiness(){
    const nativeOnly=window.LifeJournalWeb
    const choices=[
      ['Financial','fiSection','Financial snapshot','snapshot'],
      ['Time','rhIdeal','My Ideal Week'],
      ['Physical','haSection','My Freedom to Enjoy Life','enjoy'],
      ['Relationship','relationships','Relationships & Connections'],
      ['Location','lsFuturePage','My Ideal Lifestyle','idealLife']
    ]
    return note('Use these sources as you reflect. Open the protected sections to reveal private details.')+
      choices.map(([label,a,t,v],i)=>box(label+' freedom',note(Object.values(prompts.readiness)[i].split(' · ')[1])+
        (nativeOnly&&['fiSection','haSection'].includes(a)?note('Available in the app'):button(a,t,v)))).join('')
  }
  const recipe=()=>list().find(x=>x.kind==='joyRecipe')
  function ingredientPicker(x){
    const options=[...new Set([...(recipe()?.ingredients||'').split('\n').map(s=>s.trim()).filter(Boolean),...(x.picked||[])])]
    return options.length?box('What was part of today?',options.map(s=>'<label class="fw-choice"><input type="checkbox" name="ingredient" value="'+esc(s)+'" '+(x.picked?.includes(s)?'checked':'')+'>'+esc(s)+'</label>').join('')):''
  }
  function learningHome(){
    cover('My Learning Journey','Questions, skills and discoveries')
    return wrap('<div class="pg-menu">'+Object.entries(learning).map(([k,[title,description,icon]])=>btn('lsPage',
      '<span class="lc-token">'+I(icon,20)+'</span><span class="lc-copy"><strong>'+esc(title)+'</strong><span>'+esc(description)+'</span></span>'+I('right',17),'lc-tile',k)).join('')+'</div>')
  }
  const booksBase='https://personal.homehomehooray.com/books.html'
  const validBook=value=>value.startsWith(booksBase+'#book/')&&/^[A-Za-z0-9_-]{1,128}$/.test(value.slice(booksBase.length+6))
  function bookButton(url){
    const title=url?'Open linked book':'Open Books in Practice'
    return window.LifeJournalWeb?'<a target="_blank" rel="noopener noreferrer" href="'+esc(url||booksBase+'#library')+'">'+title+'</a>':button('lsBook',title,url||'')
  }
  function applications(){
    return row(button('xpHome','My Life Experiments')+button('decisions','Decision Journal')+button('growth','Personal Growth')+button('lessons','Lessons Library'))
  }
  const mindQuestions=['What do I understand today that I didn’t understand a year ago?','Which idea would I like to try today?','Who helped me see something differently?','What could I explain more simply now?','What am I curious enough to practice today?','What assumption could I revisit?','What could I teach someone this week?']
  const mindPrompt=()=>note(mindQuestions[dayIndex%mindQuestions.length])
  function mindCard(){
    return '<section class="lc-box pv-summary">'+link('lsPage',learning.mind[0],'mind')+mindPrompt()+'</section>'
  }
  function mind(demo=false){
    cover(learning.mind[0],demo?'Fictional example · No saved changes':learning.mind[1])
    const rows=demo?[]:list()
    const practiced=new Set(rows.filter(x=>x.kind==='applied').flatMap(x=>x.refs))
    const lessons=demo?[]:stories.filter(s=>s.lesson?.trim()&&s.date<now)
    const lesson=lessons[dayIndex%lessons.length]
    function tile(label,k,example,filter=()=>true){
      const x=rows.find(y=>y.kind===k&&filter(y))
      return box(label,demo?note(example):(x?open(x):link('lsPage',learning[k][0],k)))
    }
    return wrap((demo?'':row(button('lsSample','Fictional example','mind')+button('lsPage','My Lifelong Learning Review','studyReview')))+mindPrompt()+
      tile('Something I’m curious about','curiosity','How do eyes adapt to darkness?',x=>['Curious','Exploring','Revisited'].includes(x.phase))+
      tile('What I’m learning','knowledge','A guide to night photography')+
      tile('A recent discovery','discovery','Streetlights reflect off wet pavement')+
      tile('A skill I’m developing','skill','Handheld evening photography')+
      tile('An idea to apply','knowledge','Try a slower shutter',x=>!practiced.has('story:'+x.id)&&!x.experience)+
      tile('Something I can teach','teaching','How to steady a camera')+
      box('A lesson to revisit',demo?note('The best light can come after sunset.'):lesson?link('read',lesson.date+' · '+lesson.title,lesson.id)+note(lesson.lesson):link('lessons','Lessons Library'))+
      (demo?box('Time spent learning',note('Photography · 2h this week')):link('lsPage','My Learning & Time','studyTime')+timeForJoy(rows.filter(x=>x.kind==='studyTime'),true)))
  }
  function learningPage(resume){
    if(id==='mind')return mind()
    const [title,description,,add]=learning[id]
    cover(title,description)
    const rows=list().filter(x=>x.kind===id)
    const tools=row(btn('lsNew',esc(add),'le-go',id)+button('lsSample','Fictional example',id))+resume
    if(id==='studyReview'){
      const p=state.chapterPeriod
      const controls=p?box(p.label,button('lsPage','All learning reviews',id)):row(choices.span.map(s=>button('lsStudyPeriod',s,s+':'+now)).join(''))
      return wrap(tools+controls+rows.filter(x=>!p||x.span===p.kind&&periodOf(x).start===p.start).map(x=>box(periodOf(x).label,open(x))).join(''))
    }
    if(id==='studyTime')return wrap(tools+timeForJoy(rows,true))
    const groups=id==='teaching'?{teachCategory:'Category',...topics}:id==='curiosity'?{phase:'Stage',...topics}:topics
    const filters=state.learningFilters||{}
    const active=Object.entries(filters)
    const controls=Object.entries(groups).map(([key,label])=>{
      const values=[...new Set(rows.map(x=>x[key]).filter(Boolean))].sort()
      if(!values.length)return ''
      return box(label,row(values.map(v=>btn('lsFilter',esc(v),filters[key]===v?'le-go':'le-ghost',key+':'+v)).join('')))
    }).join('')
    const shown=rows.filter(x=>active.every(([k,v])=>x[k]===v))
    return wrap(tools+(id==='belief'?row(button('values','Personal Values & Life Principles')):id==='teaching'?row(button('legacy','My Life Story & Legacy')+button('bookshelf','My Bookshelf')):id==='knowledge'?box('My reading',row(bookButton()+button('bookshelf','My Bookshelf'))+note('Books in Practice opens in your browser with its own library and sign-in.')):id==='applied'?applications():'')+
      (controls?'<details class="pg-fold" '+(active.length?'open':'')+'><summary>Filter · '+shown.length+' of '+rows.length+'</summary>'+controls+button('lsClearFilters','Clear filters')+'</details>':'')+
      (shown.map(x=>box([x.date,x.phase,x.subject,x.learningArea,x.interest].filter(Boolean).join(' · '),open(x)+
        (id==='skill'?note([x.currentLevel,x.desiredLevel].filter(Boolean).join(' → ')):''))).join('')||note(rows.length?'Try a different filter.':description)))
  }
  function joyHome(){
    cover('Joy & Happiness','Understanding my happiness')
    return wrap('<div class="pg-menu">'+Object.entries(joy).map(([k,[t,d,i]])=>btn('lsJoyPage',
      '<span class="lc-token">'+I(i,20)+'</span><span class="lc-copy"><strong>'+esc(t)+'</strong><span>'+esc(d)+'</span></span>'+I('right',17),'lc-tile',k)).join('')+'</div>'+
      note('Choose the experiences that matter to you. Reflections follow journal sync and backup settings.'))
  }
  function moments(filter=''){
    const visible=new Map(stories.map(s=>[s.id,s]))
    const chapters=list().filter(x=>x.kind==='chapters')
    const rows=[]
    for(const x of list().filter(x=>x.kind==='joyMoment')){
      const keys=refs(x),s=visible.get(keys.find(k=>k.startsWith('entry:'))?.slice(6))
      if(!s)continue
      const places=(Array.isArray(s.raw.appleJournalLocations)?s.raw.appleJournalLocations:[]).map(p=>p?.placeName||p?.city)
      const fields={Year:[s.date.slice(0,4)],Age:[x.myAge],People:[...s.people,...keys.filter(k=>k.startsWith('person:')).map(k=>k.slice(7))],
        Place:[x.place,...places],Activity:[x.activity],Chapter:chapters.filter(c=>includes(c,s)||keys.includes('story:'+c.id)).map(c=>c.title),Experience:[x.scale]}
      const tags=Object.entries(fields).flatMap(([group,values])=>values.filter(Boolean).map(v=>group+' · '+v))
      rows.push({s,x,tags})
    }
    rows.sort((a,b)=>b.s.date.localeCompare(a.s.date))
    const day=rows.filter(({s})=>s.date<now&&s.date.slice(5)===now.slice(5))
    const card=({s,x})=>box(s.date,link('read',s.title,s.id)+note([x.activity,x.scale].filter(Boolean).join(' · '))+open(x,'Reflection · '))
    const tags=[...new Set(rows.flatMap(r=>r.tags))].sort()
    const shown=rows.filter(r=>!filter||r.tags.includes(filter))
    return box('My Happiest Moments on This Day',day.map(({s})=>link('read',s.date+' · '+s.title,s.id)).join('')||note('No chosen memories from this day in earlier years.'))+
      '<label class="le-field">Explore by year, age, people, place, activity, chapter or experience<select id="joy-filter"><option value="">All chosen moments</option>'+
      tags.map(t=>'<option '+(t===filter?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'+
      '<div id="joy-results">'+(shown.map(card).join('')||note('Choose a memory to begin.'))+'</div>'
  }
  function filter(value){
    const content=document.createElement('div')
    content.innerHTML=moments(value)
    document.querySelector('#joy-results').innerHTML=content.querySelector('#joy-results').innerHTML
    state.joyFilter=value
  }
  function hobbyFinder(entries){
    const picked=state.hobbyFilter||{}
    const times=[['5','5 minutes'],['30','30 minutes'],['240','An afternoon · 4 hours'],['2880','A weekend · 48 hours']]
    const select=(k,label,items)=>'<label class="le-field">'+label+'<select name="'+k+'"><option value="">Any</option>'+
      items.map(item=>{
        const [value,t]=Array.isArray(item)?item:[item,item]
        return '<option value="'+esc(value)+'" '+(picked[k]===value?'selected':'')+'>'+esc(t)+'</option>'
      }).join('')+'</select></label>'
    const matches=entries.filter(x=>Object.entries(picked).every(([k,v])=>{
      if(!v)return true
      if(k==='minutes')return +x.minutes<=+v
      if(k==='budget'||k==='effort')return choices[k].includes(x[k])&&choices[k].indexOf(x[k])<=choices[k].indexOf(v)
      return x[k]===v||k==='setting'&&x[k]==='Anywhere'||k==='companyType'&&x[k]==='Either'
    }))
    return box('What Could I Enjoy Right Now?','<div id="joy-finder">'+
      select('minutes','Time available',times)+select('effort','Energy available',choices.effort)+select('setting','Where am I?',choices.setting.slice(0,-1))+
      select('companyType','Company',choices.companyType.slice(0,-1))+select('budget','Maximum cost',choices.budget)+select('familiar','Something familiar or new?',choices.familiar)+
      row(btn('lsHobbyFind','Find ideas','le-go')+button('lsHobbyClear','Clear filters'))+'</div>')+
      box('Ideas · '+matches.length,matches.map(x=>open(x)+note([x.minutes+' min',x.setting,x.budget,x.step].filter(Boolean).join(' · '))).join('')||
        note(entries.length?'Try a different time or clear a filter.':'Add a hobby to begin.'))
  }
  function joyPeriod(){
    return reviewPeriod(state.joyUnit||'Weekly',state.joyAnchor||state.joyReport.feed.through)
  }
  async function readJoy(){
    if(window.LifeJournalWeb||!['joyTime','joyLiving','studyTime','mind'].includes(id)||state.joyReport?.busy)return
    const report=state.joyReport={busy:true,feed:state.joyReport?.feed}
    render()
    try{
      const r=await native({op:'joyActivities'}),x=r?.value
      if(r?.status!==200||x?.kind!=='joyActivities'||!Journal.validDate(x.from)||!Journal.validDate(x.through)||x.through<x.from||
        typeof x.asOf!=='string'||!Array.isArray(x.rows)||!x.rows.every(([d,name,ms])=>Journal.validDate(d)&&d>=x.from&&d<=x.through&&
        (name===null||typeof name==='string'&&name.trim())&&Number.isSafeInteger(ms)&&ms>0))throw Error()
      report.feed=x
      delete state.joyAnchor
    }catch{report.error=true}
    report.busy=false
    if(getState()===state&&state.joyReport===report)render()
  }
  function timeForJoy(entries,study=false){
    const description=x=>study?(x.subject||'No subject assigned'):x.benefits.join(' · ')
    const report=state.joyReport||{},feed=report.feed
    const stored=entries.map(x=>open(x)+note(description(x))).join('')
    const controls=window.LifeJournalWeb?note('Use the app to read Time Tracker.'):row(report.busy?note('Reading totals…'):
      button('lsJoyRead',feed?'Refresh totals':'Read Time Tracker totals')+(feed?button('lsJoyClear','Disconnect'):''))
    const error=report.error?note('Could not read totals. Check pairing and connectivity.'+(feed?' Showing the previous snapshot.':'')):''
    const help=note('Daily activity names and totals only. Select an activity to set your own targets. Leaving this screen or disconnecting clears the snapshot.')
    if(!feed)return box('Time Tracker · Read-only',controls+error+help)+box('My activities',stored||note(study?'Choose the activities you count as learning. Assign each a subject to see totals.':'Choose what brings you joy, meaning, relaxation, connection, creativity or accomplishment.'))
    const p=joyPeriod(),sums=new Map(),names=new Set()
    for(const [date,name,ms] of feed.rows){
      if(name)names.add(name)
      if(date>=p.start&&date<=p.end)sums.set(name,(sums.get(name)||0)+ms)
    }
    const overlap=sums.get(null)||0
    const partial=p.start<feed.from||p.end>=feed.through
    const period=row(['Weekly','Monthly','Yearly'].map(unit=>btn('lsJoyUnit',unit,p.kind===unit?'le-go':'le-ghost',unit)).join(''))+
      row((p.start>feed.from?button('lsJoyShift','Earlier','-1'):'')+note(p.label)+(p.end<feed.through?button('lsJoyShift','Later','1'):''))
    const available=[...names].sort().filter(n=>!entries.some(x=>x.title===n))
    const bySubject=new Map(),counted=new Set()
    const totals=entries.map(x=>{
      if(study&&!counted.has(x.title)&&sums.has(x.title)){
        counted.add(x.title)
        const key=x.subject||'No subject assigned'
        bySubject.set(key,(bySubject.get(key)||0)+sums.get(x.title))
      }
      const target=x[p.kind.toLowerCase()]
      const actual=sums.has(x.title)?duration(sums.get(x.title)):'No separate time recorded'
      return open(x)+note(description(x))+note('Recorded · '+actual+(target?' · Desired '+target+' h':''))
    }).join('')
    return box('Time Tracker · Read-only',controls+error+note('Connected · '+feed.asOf.replace('T',' ')+' · Eastern time')+period+
      (partial?note('Partial period. Desired hours are for the full period.'):'')+
      note('Overlapping activities · '+duration(overlap))+(overlap?note('Overlaps are excluded from each activity. Recorded time may be incomplete.'):'')+
      (!sums.size?note('No records for these dates.'):'')+help)+
      (study?box('Recorded by subject',[...bySubject].map(([subject,ms])=>note(subject+' · '+duration(ms))).join('')||note('No matching totals for your selected activities.')):'')+
      box('My activities',totals||note('Choose an activity below to compare recorded and desired time.'))+
      '<details class="lc-box"><summary>Choose from Time Tracker · '+available.length+'</summary>'+
      note('Only names you save will sync with your journal.')+available.map(n=>button('lsJoyPick',n,n)).join('')+'</details>'
  }
  const livingQuestions=['What would make today a day I am glad I lived?','What small pleasure could I enjoy today?','Who would I love to spend time with today?','What could I leave open for a surprise?','What would I enjoy doing simply for fun?']
  const dayIndex=Math.floor(Date.parse(now)/86400000)
  const livingPrompt=()=>note(livingQuestions[dayIndex%livingQuestions.length])
  function joyCard(){
    return '<section class="lc-box pv-summary">'+link('lsJoyPage',joy.joyLiving[0],'joyLiving')+livingPrompt()+'</section>'
  }
  const upcoming=xs=>xs.filter(x=>!x.outcome||x.outcome==='Looking forward').sort((a,b)=>(a.when||'9999').localeCompare(b.when||'9999'))
  function living(demo=false){
    cover(joy.joyLiving[0],demo?'Fictional example · No saved changes':joy.joyLiving[1])
    const rows=demo?[]:list(), group=k=>rows.filter(x=>x.kind===k)
    const dates=new Map(stories.map(s=>[s.id,s.date]))
    const date=x=>dates.get(x.refs.find(k=>k.startsWith('entry:'))?.slice(6))
    const moments=group('joyMoment').filter(date).sort((a,b)=>date(b).localeCompare(date(a)))
    const hobbies=group('joyHobby')
    const tile=(title,k,xs,example)=>box(title,demo?note(example):xs.map(x=>open(x,(x.when||date(x)||x.date)+' · ')).join('')+link('lsJoyPage',joy[k][0],k))
    return wrap((demo?'':row(button('lsSample','Fictional example','joyLiving')))+livingPrompt()+
      tile('Recent joyful moments','joyMoment',moments.slice(0,3),'The first tomatoes of summer')+
      tile('On this day','joyMoment',moments.filter(x=>date(x)<now&&date(x).slice(5)===now.slice(5)).slice(0,3),'Two years ago · A picnic by the lake')+
      tile('Something to look forward to','joyPlan',upcoming(group('joyPlan')).slice(0,1),'Dinner with my sister')+
      tile('A simple pleasure today','joyHobby',hobbies.length?[hobbies[dayIndex%hobbies.length]]:[],'Five minutes of sketching')+
      tile('Gratitude','joyThanks',group('joyThanks').slice(0,1),'A garden outside my kitchen')+
      (demo?box('Time for activities I love',note('Walking · 2h this week')):link('lsJoyPage',joy.joyTime[0],'joyTime')+timeForJoy(group('joyTime'))))
  }
  const memoryId=x=>'memory-'+x.id
  function newMemory(x){
    if(x?.kind!=='joyPlan'||x.outcome!=='Completed'||drafts['ls:'+x.id]||x.refs.some(k=>k.startsWith('entry:'))||data.events.some(e=>e.id===memoryId(x)))return
    return {id:memoryId(x),title:x.title,date:x.when||x.date,notes:x.afterward||'',lesson:'',people:'',area:'Quality of Life'}
  }
  function joyMemory(x){
    if(x.kind!=='joyPlan')return ''
    const memory=stories.find(s=>s.id===memoryId(x))
    if(memory)return link('read','Linked memory · '+memory.date,memory.id)
    const m=newMemory(x)
    if(!m)return ''
    if(state.preview)return box('Preview new memory',[m.title,m.date,m.area,m.notes].filter(Boolean).map(note).join('')+
      row(button('lsCreate','Create linked memory',id)+button('lsCancel','Cancel')))
    const related=x.refs.map(k=>k.startsWith('dream:')?data.dreams?.[k.slice(6)]:
      k.startsWith('shared:')?data.relationships?.[k.slice(7)]:null).filter(Boolean)
    const companions=refs(x).filter(k=>k.startsWith('person:')).map(k=>k.slice(7))
    return box('Memories',window.lifeMemoryChoices({stories,source:x,date:m.date,companions,related,action:'lsReuse',link,btn})+
      row(btn('lsChooseMemory','Link existing memory','le-go',id)+button('lsPreview','Preview new memory',id)))
  }
  function joyPage(resume){
    if(id==='joyLiving')return living()
    const [title,desc,,add]=joy[id]
    cover(title,desc)
    const entries=list().filter(x=>x.kind===id)
    const today=entries.find(x=>x.date===now)
    const daily=id==='joyDay',base=recipe()
    const control=daily&&today?button('lsEdit','Update today’s reflection',today.id):btn('lsFutureNew',esc(add),'le-go',id)
    let h=row(control+button('lsSample','Fictional example',id))+resume
    if(id==='joyReview'){
      const p=state.chapterPeriod
      return wrap(h+(p?box(p.label,button('lsJoyPage','All joy reviews',id)):row(choices.span.map(s=>button('lsJoyPeriod',s,s+':'+now)).join('')))+
        entries.filter(x=>!p||x.span===p.kind&&periodOf(x).start===p.start).map(x=>box(periodOf(x).label,open(x))).join(''))
    }
    if(id==='joyThanks')h+=box('I Once Dreamed of the Life I Have Today',entries.filter(x=>x.once?.trim()).map(x=>open(x)+note(x.once)).join('')||note('Write about a wish that has come true.'))
    if(id==='joyPlan')return wrap(h+['Looking forward','Completed','Set aside'].map(t=>box(t,(t==='Looking forward'?upcoming(entries):entries.filter(x=>x.outcome===t)).map(x=>open(x,x.when?x.when+' · ':'')).join('')||note('Nothing here yet.'))).join(''))
    if(id==='joyTime')return wrap(h+timeForJoy(entries))
    if(id==='joyHobby')return wrap(h+hobbyFinder(entries))
    if(id==='joyEnergy')return wrap(h+row(button('wbEnergy','My Energy & Well-being')+button('lsFuturePage','My Business Independence','independence')+button('xpHome','My Life Experiments'))+
      note('Choose your own response to activities, environments and responsibilities.')+
      choices.effect.map(t=>box(t,entries.filter(x=>x.effect===t).map(x=>open(x,x.date+' · ')+note([x.changePlan,x.step].filter(Boolean).join(' · '))).join('')||note('No observations yet.'))).join(''))
    if(id==='joyMoment')return wrap(h+moments(state.joyFilter))
    if(daily)h+=box('My ingredients for a good day',(base?base.ingredients.split('\n').filter(Boolean).map(note).join(''):note('Think about rest, movement, learning, meaningful work or an unhurried conversation.'))+
      row(base?button('lsEdit','Edit ingredients',base.id):button('lsFutureNew','Choose ingredients','joyRecipe')))+
      note('A short evening reflection. Choose what was present and what you would like to repeat.')+button('fwOpen','Daily reflection','fwEvening:'+now)
    else h+=note('What would you love to do more often? Think of family, nature, learning, creativity, helping others or quiet time alone.')
    return wrap(h+entries.map(x=>box(x.date,open(x)+(x.lastEnjoyed?note('Last enjoyed · '+x.lastEnjoyed):''))).join(''))
  }
  function futurePage(){
    cover('My Future Life','Designing my next chapter')
    return wrap('<div class="pg-menu">'+Object.entries(future).map(([k,[t,d,i]])=>btn('lsFuturePage',
      '<span class="lc-token">'+I(i,20)+'</span><span class="lc-copy"><strong>'+esc(t)+'</strong><span>'+esc(d)+'</span></span>'+I('right',17),'lc-tile',k)).join('')+'</div>'+
      note('These reflections use journal sync and backups. Keep private medical and financial details in their protected sections.')+
      list().filter(ready).map(x=>link('lsOpen','A letter is ready to revisit',x.id)).join(''))
  }
  function detail(x){
    if(!x){cover('My Life Story','');return wrap(note('This entry is unavailable.'))}
    cover(x.title,dateLine(x))
    const index=catalog(), selected=refs(x)
    const links=selected.map(k=>{
      const s=index.get(k)
      if(!s) return note('Linked source unavailable')
      if(s.checkin)return box('Energy check-in · '+s.title,note(['Physical energy','Mental energy','Emotional well-being'].map((l,i)=>s.checkin.answers[i]?l+' · '+s.checkin.answers[i]:'').filter(Boolean).join(' / '))+link('wbEnergy','My Energy & Well-being'))
      return '<div>'+link(s.action,s.type+' · '+s.title,s.ref)+(s.story?mediaGrid(s.story.raw):'')+'</div>'
    }).join('')
    const text=joyMemory(x)+answers(x)+(x.replies||[]).map(r=>box('Reply · '+r.date,note(r.body))).join('')+
      (x.versions||[]).slice().reverse().map(v=>'<details class="lc-box"><summary>Earlier version · '+esc(v.date)+' · '+esc(v.title)+'</summary>'+answers(v)+refs(v).map(k=>note(index.get(k)?.title||'Unavailable link')).join('')+'</details>').join('')
    const connections=x.kind==='independence'&&!window.LifeJournalWeb?
      box('Optional financial scenario',note('Link this plan and use its target hours. Keep income figures in Financial Freedom.')+
        button('fiOwnerFrom','Use this plan in Financial Freedom',x.id)):
      x.kind==='idealLife'?box('Plan this lifestyle',
      button('lsWeek',x.week||'My Ideal Week',x.week)+
      (window.LifeJournalWeb?note('Connect scenarios and fitness goals in the app.'):note('Choose this lifestyle when editing a financial scenario or fitness goal. Private details stay in their own sections.')+
      row(button('fiSection','Financial What-If Scenarios','scenario')+button('haSection','Fitness goals','fitness')))):''
    let timeline=''
    if(x.kind==='chapters'){
      const moments=stories.filter(s=>includes(x,s)&&!selected.includes('entry:'+s.id))
      const limit=state.limit||12
      timeline=box('Memories from this chapter',moments.slice(0,limit).map(s=>'<div>'+link('read',s.date+' · '+s.title,s.id)+mediaGrid(s.raw)+'</div>').join('')+
        (moments.length>limit?button('lsMore','Earlier memories'):'')||note('No additional memories in these dates.'))
    }
    const practice=['skill','curiosity'].includes(x.kind)?box(x.kind==='skill'?'Practice history':'Discoveries',
      row(button('lsPractice',x.kind==='skill'?'Log practice':'Add a discovery',x.id))+
      list().filter(y=>y.kind==='discovery'&&y.refs.includes('story:'+x.id)).map(y=>open(y,y.date+' · ')).join('')):''
    const application=['knowledge','discovery'].includes(x.kind)?row(button('lsApply','Record how I applied this',x.id)):''
    const book=x.kind==='knowledge'&&x.bookLink&&validBook(x.bookLink)?row(bookButton(x.bookLink)):''
    return wrap(book+application+practice+row(button('lsEdit',x.kind==='letters'?'Edit or reply':'Edit',x.id)+related('story:'+x.id,!!practice))+connections+text+
      (links?box(x.kind==='chapters'?'Favorites & connections':'Connections',links):'')+timeline)
  }
  function page(){
    if(state.view==='lsLearning')return learningHome()
    if(state.view==='lsJoy')return joyHome()
    if(state.view==='lsFuture')return futurePage()
    if(state.view==='lsExample')return sample(id)
    if(state.view==='lsEditor') return editor()
    if(state.view==='lsDetail'){
      const x=db[id]
      if(x?.kind==='joyMoment'&&!stories.some(s=>x.refs.includes('entry:'+s.id)))return detail(null)
      return detail(x)
    }
    const home=state.view==='legacy'
    const period=state.chapterPeriod
    const inPeriod=x=>!period||(x.span===period.kind&&Journal.validDate(x.anchor)&&periodOf(x).start===period.start)
    const resume=Object.entries(drafts).filter(([k,d])=>k.startsWith('ls:')&&(home||id==='joyDay'&&d.fields.kind==='joyRecipe'||d.fields.kind===id&&inPeriod(d.fields)))
      .map(([k,d])=>link('lsEdit','Continue draft · '+sections[d.fields.kind][0]+' · '+d.fields.date,k.slice(3))).join('')
    if(state.view==='lsSection'&&learning[id])return learningPage(resume)
    if(state.view==='lsSection'&&joy[id])return joyPage(resume)
    if(home){
      cover('My Life Story & Legacy','The experiences I want to remember')
      return wrap('<div class="pg-menu">'+Object.entries(sections).filter(([k])=>!learning[k]&&!k.startsWith('joy')&&(!future[k]||k==='letters')).map(([k,[t,d,i]])=>btn('lsPage',
        '<span class="lc-token">'+I(i,20)+'</span><span class="lc-copy"><strong>'+esc(t)+'</strong><span>'+esc(d)+'</span></span>'+I('right',17),'lc-tile',k)).join('')+'</div>'+resume)
    }
    if(state.future){
      if(id==='present')return present()
      const [title,desc,,add]=future[id]
      cover(title,desc)
      const entries=list().filter(x=>x.kind===id&&inPeriod(x))
      if(id==='ageVision')entries.sort((a,b)=>Number(a.age)-Number(b.age))
      if(id==='letters')entries.sort((a,b)=>Number(!!ready(b))-Number(!!ready(a)))
      const extra=id==='chapterReview'?box(period?.label||'Choose a period',note('Reflect on the life you are building, the freedom you gained and what you might release.')+
        (period?button('lsFuturePage','All chapter reviews','chapterReview'):row(choices.span.map(s=>button('lsPeriod',s,s+':'+now)).join('')))):
        id==='waiting'?box('Try a smaller version',note('Could a shared afternoon come before a long trip? Choose one first step and link a dream or a person.')):
        id==='opportunities'?box('A horizon you choose',note('Ten years with two trips a year gives 20 possible trips. Use your own horizon for holidays, gatherings or traditions. This is a planning estimate.')):
        id==='readiness'?readiness():id==='independence'?business(entries):id==='transition'?
        box('A small trial',note('Link a Life Experiment, goal, commitment or Weekly Focus item under Link sources. Revisit your plan to record the outcome.')+
          row(button('xpHome','My Life Experiments')+button('vision','Life Vision & Goals')+button('commitments','Personal Commitments')+button('fwOpen','Weekly Focus','fwWeek:'+now))):''
      const ages=id==='ageVision'?box('Choose a milestone',row([60,65,70,75,80,85].map(age=>{
        const old=entries.find(x=>+x.age===age)
        return button(old?'lsOpen':'lsAge','Age '+age,old?.id||String(age))
      }).join(''))+note('Choose another age for a custom milestone. Edit a saved vision to keep its earlier versions.')):''
      return wrap(row(btn('lsFutureNew',esc(add),'le-go',id)+button('lsSample','Fictional example',id))+resume+ages+extra+
        note({waiting:'Revisit a small step to record what happened.',opportunities:'Make a separate estimate for each experience.',chapterReview:'Open a saved review to see its earlier versions.',transition:'Which change would you like to try first?',readiness:'Your answers are personal. There is no score.',independence:'What would you still choose to do?',ageVision:'Where will you wake up and who will share your day?',idealLife:'Try working by choice, a slower pace or a season abroad. Link people and goals under Link sources.',letters:'Your existing letters are here too. Choose a birthday or another date for an in-app reminder. Open a letter to reply.'}[id])+
        entries.map(x=>box([x.kind==='chapterReview'?periodOf(x).label:x.kind==='opportunities'?estimate(x):x.progress,x.stage,x.age?'Age '+x.age:x.style,x.date,ready(x)?'Ready to revisit':x.revisit].filter(Boolean).join(' · '),open(x))).join(''))
    }
    const [title,desc,,add]=sections[id]
    cover(title,desc)
    const hints={
      chapters:'Chapters can overlap. Choose dates to bring together memories, photos and videos from those years.',
      turns:'Which decision changed your direction? Link a decision or memory and look back at what changed.',
      achievements:'Celebrate a small victory or a major milestone. Link a completed goal or commitment.',
      challenges:'Write only what feels useful. These reflections stay off your dashboard.',
      wisdom:'What would you like your family to know about life, love, money or a tradition you treasure?',
      letters:'Write to yourself or someone you love. Revisit dates are optional. Letters are never sent.'
    }
    const entries=list().filter(x=>x.kind===id)
    return wrap(row(btn('lsNew',esc(add),'le-go',id))+resume+note(hints[id])+
      (entries.map(x=>box(dateLine(x),open(x)+(ready(x)?note('Ready to revisit'):'')+
        (x.category||x.topic||x.place?note(x.category||x.topic||x.place):''))).join('')||
        box('Where to begin',({
          chapters:['A place I called home','A new beginning','The years I built something'],
          achievements:['A personal first','A goal I completed','A difference I made for someone'],
          letters:['My future self in five years','My children as adults','Someone who changed my life']
        }[id]||Object.values(prompts[id]).slice(0,3)).map(note).join(''))))
  }
  function dashboard(){
    const entries=list(), chapter=entries.find(x=>x.kind==='chapters'&&x.date<=now&&(!x.end||x.end>=now))
    const pick=xs=>xs[Math.floor(Date.parse(now)/86400000)%xs.length]
    const parts=chapter?[open(chapter,'Current chapter · ')]:[]
    for(const [k,label] of [['turns','Turning point'],['achievements','Achievement'],['wisdom','Wisdom']]){
      const x=pick(entries.filter(x=>x.kind===k&&x.date<=now))
      if(x) parts.push(open(x,label+' · '))
    }
    const letter=entries.find(ready)
    if(letter) parts.push(link('lsOpen','A letter is ready to revisit',letter.id))
    const past=pick(entries.filter(x=>x.kind==='chapters'&&x.end&&x.end<now))
    const moment=past&&pick(stories.filter(s=>includes(past,s)))
    if(moment) parts.push(link('read',past.title+' · '+moment.title,moment.id))
    return '<section class="lc-box pv-summary">'+link('legacy','My Life Story & Legacy')+
      (parts.length?row(parts.join('')):note('Collect chapters, lessons and letters in your own time.'))+'</section>'
  }
  async function act(a,v){
    if(a==='lsBook'){
      if(window.LifeJournalWeb||v&&(!validBook(v)||db[id]?.bookLink!==v))return
      try{
        if(!await native({op:'openItinerary',url:v||booksBase+'#library'}))notify('Could not open Books in Practice.')
      }catch{notify('Could not open Books in Practice.')}
      return
    }
    if(a==='lsJoyRead')return readJoy()
    if(a==='lsReadBusiness')return readBusiness()
    if(a==='lsJoyClear')delete state.joyReport
    else if(a==='lsJoyUnit')state.joyUnit=v
    else if(a==='lsJoyShift')state.joyAnchor=adjacentReview(joyPeriod(),Number(v))
    else if(a==='lsHobbyFind'){
      state.hobbyFilter=Object.fromEntries([...document.querySelectorAll('#joy-finder select')].map(el=>[el.name,el.value]))
    }else if(a==='lsHobbyClear')delete state.hobbyFilter
    else if(a==='lsDisconnect')delete state.businessReport
    else if(a==='lsLearning')change('lsLearning')
    else if(a==='lsClearFilters')delete state.learningFilters
    else if(a==='lsFilter'){
      const i=v.indexOf(':'),key=v.slice(0,i),value=v.slice(i+1)
      if(!['phase','teachCategory',...Object.keys(topics)].includes(key))return
      const filters=state.learningFilters||={}
      if(filters[key]===value)delete filters[key]
      else filters[key]=value
    }
    else if(a==='lsJoy')change('lsJoy')
    else if(a==='lsJoyPage')change('lsSection',v)
    else if(a==='lsFuture')change('lsFuture')
    else if(a==='lsReuse'){
      const x=db[id], memory=v.slice(id.length+1)
      if(state.view!=='lsDetail'||!newMemory(x)||!v.startsWith(id+':')||!stories.some(s=>s.id===memory))
        return notify('Reopen the plan to check its links.')
      if(!await savePlanEdit({type:'legacy',id,before:x,value:{...x,refs:[...x.refs,'entry:'+memory]}}))return
      notify('Memory linked')
    }
    else if(['lsPreview','lsCreate','lsCancel'].includes(a)){
      if(state.view!=='lsDetail'||v!==id)return
      const m=newMemory(db[id])
      if(a==='lsCreate'){
        if(!m||state.preview!==JSON.stringify(m))return notify('Preview the current plan again.')
        if(!await savePlanEdit(Journal.patch(null,m)))return
        delete state.preview
        change('read',m.id)
      }else state.preview=a==='lsPreview'&&m?JSON.stringify(m):null
    }
    else if(a==='lsPeriod'||a==='lsJoyPeriod'||a==='lsStudyPeriod'){
      const [kind,date]=v.split(':')
      if(!choices.span.includes(kind)||!Journal.validDate(date))return
      change('lsSection',a==='lsStudyPeriod'?'studyReview':a==='lsJoyPeriod'?'joyReview':'chapterReview')
      getState().future=true
      getState().chapterPeriod=reviewPeriod(kind,date)
    }
    else if(a==='lsFuturePage'){change('lsSection',v);getState().future=true}
    else if(a==='lsSample')change('lsExample',v)
    else if(a==='lsWeek'){change('rhIdeal');getState().rhIndex=Math.max(0,rhythms.indexOf(v))}
    else if(a==='lsPage') change('lsSection',v)
    else if(a==='lsOpen') change('lsDetail',v)
    else if(a==='lsMore') state.limit=(state.limit||12)+12
    else if(a==='lsAdd'||a==='lsRemove'){
      if(a==='lsAdd') state.selected.add(v)
      else state.selected.delete(v)
      refreshPicker()
      return input()
    } else if(a==='lsChooseMemory'||a==='lsApply'||a==='lsPractice'||a==='lsJoyPick'||a==='lsAge'||a==='lsFutureNew'||a==='lsEdit'||a==='lsNew'||a==='lsAchieve'){
      const key=a==='lsEdit'||a==='lsChooseMemory'?v:planId('story'), draft=drafts['ls:'+key]
      change('lsEditor',key)
      const next=getState()
      next.chooseMemory=a==='lsChooseMemory'
      next.base=draft?draft.base:db[key]||null
      next.initial=draft?.fields||next.base||{kind:v,id:key,date:now,refs:[]}
      if(a==='lsNew'&&v==='curiosity')next.initial.phase='Curious'
      if(a==='lsApply'&&['knowledge','discovery'].includes(db[v]?.kind)){
        Object.assign(next.initial,{kind:'applied',refs:['story:'+v],subject:db[v].subject,learningArea:db[v].learningArea,interest:db[v].interest})
      }
      if(a==='lsPractice'){
        const source=db[v]
        Object.assign(next.initial,{kind:'discovery',refs:['story:'+v],subject:source.subject,learningArea:source.learningArea,interest:source.interest})
      }
      if(a==='lsJoyPick')Object.assign(next.initial,{kind:['studyTime','mind'].includes(id)?'studyTime':'joyTime',title:v})
      if((a==='lsFutureNew'||a==='lsNew')&&['chapterReview','joyReview','studyReview'].includes(v))Object.assign(next.initial,{span:state.chapterPeriod?.kind||'Monthly',anchor:state.chapterPeriod?.start||now})
      if(a==='lsAge')Object.assign(next.initial,{kind:'ageVision',age:v,title:'My life at '+v})
      if(a==='lsFutureNew'&&v==='letters')next.initial.recipient='My future self'
      if(a==='lsAchieve'){
        const source=v.startsWith('goal:')?data.goals[v.slice(5)]:data.commitments[v.slice(5)].plan
        next.initial={kind:'achievements',id:key,title:source.title,date:source.changed||now,refs:[v]}
      }
    } else if(a==='lsSave'||a==='lsDiscard'){
      const status=document.querySelector('#ls-status')
      if(a==='lsSave'){
        const x=read()
        x.title=(x.title||'').trim()
        if(learning[x.kind]){
          for(const k of Object.keys(prompts[x.kind]))x[k]=(x[k]||'').trim()
          if(x.kind==='studyReview'){
            if(!choices.span.includes(x.span)||!Journal.validDate(x.anchor))return status.textContent='Choose a period and a date within it.'
            if(!Object.keys(prompts.studyReview).some(k=>!['span','anchor'].includes(k)&&x[k]))return status.textContent='Answer at least one question.'
            x.title||='Learning · '+periodOf(x).label
          }
          if(x.kind==='belief'&&!x.former&&!x.presentView)return status.textContent='Describe your earlier or current belief.'
          if(x.kind==='teaching'&&!x.expertise)return status.textContent='Describe what you can teach.'
          if(x.kind==='knowledge'&&x.bookLink&&!validBook(x.bookLink))return status.textContent='Paste a Books in Practice address ending in #book/ and the book ID, without other parameters.'
          if(x.kind==='applied'&&!x.actionTaken)return status.textContent='Describe the action you took.'
          if(x.kind==='curiosity'&&!x.phase)x.phase='Curious'
          if(x.kind==='discovery'){
            if(!x.learned)return status.textContent='Describe what you learned or practiced.'
            x.title||=x.learned.split('\n')[0].slice(0,80)
          }
          if(state.base){
            const {versions=[],...previous}=state.base
            x.versions=[...versions,previous]
          }
        }
        if(['joyTime','studyTime'].includes(x.kind)){
          if(x.kind==='joyTime'&&!x.benefits.length)return status.textContent='Choose what this activity gives you.'
          if(list().some(y=>y.kind===x.kind&&y.id!==id&&y.title===x.title))return status.textContent='Edit the existing activity to change its targets.'
          for(const [key,max] of [['weekly',168],['monthly',744],['yearly',8784]])if(x[key]&&!(+x[key]>=0&&+x[key]<=max))return status.textContent='Check the '+key+' hours.'
        }
        if(x.kind==='joyEnergy'&&!x.effect)return status.textContent='Choose how this affected you.'
        if(x.kind==='joyHobby'&&(!Number.isSafeInteger(+x.minutes)||+x.minutes<1))return status.textContent='Enter the time needed in whole minutes.'
        if(x.kind==='joyRecipe'){
          if(!x.ingredients.trim())return status.textContent='Add at least one ingredient.'
          x.title='My ingredients for a good day'
          x.date=now
        }
        if(x.kind==='joyDay'){
          if(!x.picked.length&&!x.enjoyed.trim()&&!x.repeat.trim())return status.textContent='Choose an ingredient or add a thought.'
          if(x.date>now||list().some(y=>y.kind===x.kind&&y.date===x.date&&y.id!==id))return status.textContent='Choose a past or current day without an existing reflection.'
          x.title='My day · '+x.date
        }
        if(x.kind==='joySource'&&x.lastEnjoyed&&(!Journal.validDate(x.lastEnjoyed)||x.lastEnjoyed>now))return status.textContent='Choose a past or current date.'
        if(x.kind==='joyMoment'){
          const keys=x.refs.filter(k=>k.startsWith('entry:'))
          const source=state.catalog.get(keys[0])?.story
          if(keys.length!==1||!source)return status.textContent='Choose exactly one memory or journal entry under Link sources.'
          if(list().some(y=>y.kind===x.kind&&y.id!==id&&y.refs.includes(keys[0])))return status.textContent='This memory is already in My Happiest Moments.'
          if(x.myAge&&!/^[0-9]{1,3}$/.test(x.myAge))return status.textContent='Use whole years for your age.'
          x.date=source.date
          x.title||='Happy moment · '+source.date
        }
        if(x.kind==='independence'&&x.hours&&(!Number.isFinite(+x.hours)||+x.hours<0||+x.hours>168))
          return status.textContent='Choose between 0 and 168 hours a week.'
        if(x.kind==='transition'&&[x.target,x.check].some(d=>d&&!Journal.validDate(d)))return status.textContent='Choose valid dates.'
        if(x.kind==='opportunities'&&!estimate(x))return status.textContent='Enter whole positive years and occasions per year.'
        if(x.kind==='waiting'&&!x.small?.trim()&&!x.first?.trim())return status.textContent='Describe a smaller version or first step.'
        if(x.kind==='joyPlan'&&x.when&&(!Journal.validDate(x.when)||x.outcome==='Completed'&&x.when>now))return status.textContent='Check the date. Completed experiences need a current or past date.'
        if(x.kind==='joyThanks'||x.kind==='joyReview'){
          if(!Object.keys(prompts[x.kind]).some(k=>!['span','anchor'].includes(k)&&x[k]?.trim()))return status.textContent='Answer at least one question.'
          if(x.kind==='joyReview'&&(!choices.span.includes(x.span)||!Journal.validDate(x.anchor)))return status.textContent='Choose a period and date.'
          x.title||=x.kind==='joyThanks'?'Gratitude · '+x.date:'Joy · '+periodOf(x).label
        }
        if(x.kind==='chapterReview'){
          if(!choices.span.includes(x.span)||!Journal.validDate(x.anchor))return status.textContent='Choose a period and a date within it.'
          if(!['closer','delay','gain','release','enjoy','thanks'].some(k=>x[k]?.trim()))return status.textContent='Answer at least one reflection question.'
          x.title||='My Next Chapter · '+periodOf(x).label
        }
        if(['waiting','opportunities','chapterReview','readiness','independence','transition'].includes(x.kind)){
          x.title||=sections[x.kind][0]+' · '+x.date
          if(!Object.keys(prompts[x.kind]).some(k=>k!=='stage'&&x[k]?.trim()))return status.textContent='Add at least one answer.'
          if(state.base){
            const {versions=[],...previous}=state.base
            x.versions=[...versions,previous]
          }
        }
        if(x.kind==='ageVision'){
          if(!/^[1-9][0-9]{0,2}$/.test(x.age))return status.textContent='Enter an age in whole years.'
          if(list().some(y=>y.kind===x.kind&&y.age===x.age&&y.id!==id))return status.textContent='Edit the existing vision for this age to keep its history.'
          x.title||='My life at '+x.age
          if(state.base){
            const {versions=[],...previous}=state.base
            x.versions=[...versions,previous]
          }
        }
        if(x.kind==='letters'&&x.response?.trim()){
          x.replies=[...(state.base?.replies||[]),{date:now,body:x.response.trim()}]
          x.seen=true
        }
        delete x.response
        if(!x.title||!Journal.validDate(x.date)) return status.textContent='Enter a title and a valid date.'
        if(x.end&&(!Journal.validDate(x.end)||x.end<x.date)) return status.textContent='Choose an end date on or after the start.'
        if(x.revisit&&!Journal.validDate(x.revisit)) return status.textContent='Choose a valid revisit date.'
        if(x.kind==='letters'&&!x.body.trim()) return status.textContent='Write your letter before saving.'
        if(!await savePlanEdit({type:'legacy',id,before:state.base,value:x})) return
      } else if(!state.confirmDiscard){
        state.confirmDiscard=true
        document.querySelector('[data-do=lsDiscard]').textContent='Confirm discard'
        return
      }
      delete drafts[dk]
      if(draftsReadable&&!await persistDrafts()) notify('Could not clear the stored draft.')
      undo()
    }
    render()
    if(a==='lsChooseMemory')document.querySelector('#ls-search')?.focus()
  }
  return {page,act,input,related,dashboard,presentCard,joyCard,mindCard,filter}
}
