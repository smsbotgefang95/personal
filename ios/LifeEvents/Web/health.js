'use strict'
// Device-only data never becomes part of the journal replica or its draft map.
window.LifeHealth=function({rhythmSources,reviewPeriod,duration,state,current,session,native,now,esc,btn,cover,change,undo,render,notify,stories,data,wellLabels}){
  const names={care:'Preventive Care & Health Maintenance',experience:'Healthy Aging & Life Experiences',longevity:'Health & Longevity Review',enjoy:'My Freedom to Enjoy Life',fitness:'Physical Fitness & Functional Independence',nutrition:'Nutrition & Healthy Living',habits:'Health Habits & Time Investment',vision:'My Vision of Healthy Aging',metrics:'My Health & Longevity Dashboard',history:'My Health Timeline & Medical History'}
  const verbs={care:'Plan or record care',experience:'Plan an experience',longevity:'Write a health review',fitness:'Set a capability goal',nutrition:'Write a nutrition reflection',habits:'Plan hours and map activities',vision:'Write a vision',metrics:'Record a measurement',history:'Add a health event'}
  const intro={
    care:'Choose your own dates for visits, screenings, vaccinations, medication reviews and follow-ups. Reminders appear here and on your private dashboard.',
    experience:'Decide when to pursue a dream and what you need to enjoy it.',
    longevity:'Reflect on your health, time and priorities. Choose any monthly, quarterly or yearly period.',
    enjoy:'Your private health dashboard.',
    fitness:'Track abilities you want to keep. Link a commitment, weekly priority or dream.',
    nutrition:'Keep personal principles, favorite meals and experiment results. Link a food and a Life Experiment.',
    habits:'Compare this week and last week with your own intentions. Only mappings you choose count toward health time.',
    vision:'Imagine your everyday life at an age you choose. Save dated revisions and connect them to Life Vision & Goals.',
    metrics:'Compare your own measurements over months and years. Units stay separate. No medical interpretation or automatic targets.',
    history:'Keep dated events, questions and links to memories. Attach a photo or PDF after saving an event.'
  }
  const prompts={ability:'What would I like to be physically capable of?',enjoy:'Which activities do I want to keep enjoying?',travel:'How long would I like to travel independently?',independence:'What physical and mental independence matters to me?',regret:'Which regrets would I like to avoid?',today:'What would I change today for my future self?'}
  const categories=['Examination','Laboratory result','Diagnosis','Treatment','Surgery','Injury or recovery','Medication','Supplement','Allergy or reaction','Vaccination','Family history','Physical or mental health change','Question for my doctor','Other']
  const measures=['Weight','Waist circumference','Body fat','Blood pressure · systolic','Blood pressure · diastolic','Resting heart rate','Blood glucose','HbA1c','Total cholesterol','HDL','LDL','Triglycerides','Steps','Walking distance','Exercise duration','Strength','Balance','Mobility','Sleep duration','Sleep quality','Stress','Emotional well-being','Other']
  const sample={
    care:[{date:'2026-03-10',type:'Dental',title:'Spring visit',visit:'2026-04-15',status:'Scheduled',remind:'2026-04-10',questions:'What should I bring from my previous dentist?'},{date:'2026-02-18',title:'Annual visit',status:'Completed',type:'Annual examination',follow:'Request a copy of the results.'}],
    experience:[{date:'2026-03-12',title:'Explore Rome together',priority:'Preparing',needs:'Walking on uneven streets and climbing stairs.',timing:'Next spring',prepare:'Try a day trip with breaks.',trade:'Set aside time away from the business.'}],
    longevity:[{date:'2026-03-31',period:'Quarterly',anchor:'2026-01-01',strength:'I have more energy on days I get outdoors.',habits:'Walking with a friend made it easier to keep going.',next:'Enjoy a full day of sightseeing.'}],
    enjoy:[],
    fitness:[{date:'2026-03-10',capability:'Walking and hiking',title:'Explore Rome on foot',baseline:'A comfortable hour in the park.',practice:'Walk to the market with a friend.',progress:'Enjoyed a longer walk on Saturday.',next:'Try a route with a hill.'}],
    nutrition:[{date:'2026-03-10',principles:'Meals I enjoy making and sharing.',more:'Seasonal vegetables',meals:'Lentil soup with herbs',result:'Preparing ingredients on Sunday made lunch easier.',keep:'Keep a batch of soup in the freezer.'}],
    habits:[],
    vision:[{age:'80',date:'2026-01-02',ability:'Walk through a city and carry my own luggage.',enjoy:'Garden with my family.',today:'Reserve a morning for a walk with a friend.'}],
    metrics:['2025-01-15','2025-06-15','2026-01-15','2026-02-15'].map((date,i)=>({date,measure:'Walking distance',unit:'km',amount:String([2,3.2,2.8,4][i])})).reverse(),
    history:[{date:'2026-03-04',category:'Examination',title:'Annual visit',note:'Discussed plans for a walking holiday.',question:'What should I bring to the next visit?'},{date:'2025-09-11',category:'Injury or recovery',title:'First walk back in the garden',note:'A quiet afternoon outdoors.'}]
  }
  const k=state.ref, db=session.records
  const b=(a,t,v='',on=false)=>btn(a,esc(t),on?'le-go':'le-ghost',v)
  const row=h=>'<div class="le-row">'+h+'</div>'
  const wrap=h=>'<div class="le-length pg pv-page le-form wb-page fi-page">'+h+'</div>'
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const box=(t,h)=>'<article class="lc-box"><h3>'+esc(t)+'</h3>'+h+'</article>'
  const pairs=(x,labels)=>Object.entries(labels).map(([key,t])=>x[key]?'<p><strong>'+esc(t)+'</strong><br>'+esc(x[key])+'</p>':'').join('')
  const privacy='Encrypted on this device only. No journal sync, exports, family books or journal backups. Removing the app or losing the device or key can permanently lose these records. Existing linked journal items keep their original privacy settings.'
  const api=(mode,extra={})=>native({op:'localHealth',mode,...extra})
  function home(){
    cover('Health, Longevity & Healthy Aging','Private health records')
    return wrap(Object.entries(names).map(([id,title])=>b('haSection',title,id)).join('')+box('On this device',note(privacy)+b('haSecurity','Health lock settings')))
  }
  function security(){
    cover('Health lock','Private health records')
    return wrap(box(state.locked?'Device authentication is on':'Device authentication is off',note('Use Face ID, Touch ID or your device passcode or password to open records and drafts. Encryption is always on.')+b('haToggle',state.locked?'Turn off health lock':'Turn on health lock')))
  }
  const remove=x=>!x.id?'':state.removing===x.id?
    row(b('haRemove','Permanently remove entry and attachments',x.id)+b('haCancel','Keep entry')):b('haAsk','Remove entry',x.id)
  function timeline(rows,demo){
    return rows.map(x=>{
      const memory=!demo&&stories.find(s=>s.id===x.memory)
      return box(x.date+' · '+x.title,note(x.category)+pairs(x,{note:'Observations',question:'Questions or next steps'})+
        (memory?b('read','Memory · '+memory.title,memory.id):x.memory?note('Linked memory unavailable'):'')+
        (demo?'':row((x.files||[]).map((id,i)=>b('haPreview','View attachment '+(i+1),id)).join('')+b('haAttach','Attach photo or PDF',x.id))+remove(x)))
    }).join('')
  }
  function visions(rows,demo){
    return rows.map(x=>box('Age '+x.age+' · '+x.date,pairs(x,prompts)+
      (!demo&&x.goal?(data.goals?.[x.goal]?b('seeGoal','Goal · '+data.goals[x.goal].title,x.goal):note('Linked goal unavailable')):'')+
      (demo?'':b('haRevise','Revise vision',x.id)+remove(x)))).join('')
  }
  function metrics(rows,demo){
    const groups=new Map()
    for(const x of rows){
      const key=JSON.stringify([x.measure,x.unit])
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(x)
    }
    let h=[...groups.values()].map(items=>{
      const first=items[0], max=Math.max(...items.map(x=>Number(x.amount)),1)
      const chart=items.map(x=>note(x.date+' · '+x.amount+' '+x.unit)+
        '<div class="fi-track"><i style="left:0;width:'+Number(x.amount)*100/max+'%"></i></div>'+(x.note?note(x.note):'')+remove(x)).join('')
      const average=len=>{
        const periods=new Map()
        for(const x of items){
          const label=x.date.slice(0,len)
          const p=periods.get(label)||{n:0,total:0}
          p.n++;p.total+=Number(x.amount);periods.set(label,p)
        }
        return [...periods].map(([label,p])=>note(label+' · '+Number((p.total/p.n).toFixed(3))+' '+first.unit+' ('+p.n+' readings)')).join('')
      }
      return box(first.measure+' · '+first.unit,chart+'<details><summary>Monthly and yearly averages</summary>'+average(7)+average(4)+'</details>')
    }).join('')
    if(!demo){
      const daily=Object.values(data.wellness||{}).filter(x=>x.kind==='daily').sort((a,b)=>b.date.localeCompare(a.date))[0]
      h+=box('Energy & Well-being',note('Existing synced check-ins are shown here without copying them.')+(daily?note(daily.date)+wellLabels.map((t,i)=>daily.answers[i]?note(t+' · '+daily.answers[i]):'').join(''):'')+b('wbEnergy','Open Energy & Well-being'))
      const care=Object.values(db).filter(x=>x.kind==='history'&&x.category==='Examination'&&x.id).sort((a,b)=>b.date.localeCompare(a.date))
      h+=box('Preventive care',note('Latest examination · '+(care.find(x=>x.date<=now)?.date||'None recorded'))+note('Next planned visit · '+(care.filter(x=>x.date>now).pop()?.date||'None recorded'))+b('haSection','Open medical history','history'))
    }
    return h
  }
  const capabilities=['Walking and hiking','Strength and muscle maintenance','Balance and coordination','Flexibility and mobility','Cardiovascular endurance','Everyday independence','Other']
  const fitness={title:'What do I want to be able to do?',baseline:'What can I do today?',practice:'How will I practice?',progress:'What has changed?',next:'Next step'}
  const foodQuestions={principles:'My nutrition principles',more:'Foods to enjoy more often',limit:'Foods to limit',meals:'Favorite healthy meals',patterns:'Eating patterns and observations',hydration:'Hydration, alcohol and lifestyle',result:'Experiment and results',keep:'Sustainable changes to keep'}
  const buckets=['Walking','Strength training','Other exercise','Meal preparation','Rest and relaxation','Other health time']
  const activityNames=feed=>[...new Set((feed?.rows||[]).map(r=>r[1]).filter(Boolean))].sort((a,b)=>a.localeCompare(b))
  const links=()=>{
    const groups=rhythmSources()
    return {
      idealLife:Object.values(data.lifeStory||{}).filter(x=>x.kind==='idealLife').map(x=>({key:x.id,title:x.title,action:'lsOpen',ref:x.id})),
      commitment:groups['Personal Commitments'],week:groups['Weekly Focus'],
      dream:Object.values(data.dreams||{}).map(x=>({key:x.id,title:x.title,action:'drDetail',ref:x.id})),
      experiment:Object.values(data.experiments||{}).filter(x=>x.kind==='trial').map(x=>({key:x.id,title:x.title,action:'xpDetail',ref:x.id}))
    }
  }
  const linkLabels={idealLife:'My Ideal Lifestyle',commitment:'Personal Commitments',week:'Weekly Focus',dream:'My Lifetime Bucket List',experiment:'Life Experiments'}
  function foods(){
    const items=new Map(window.LifeFoods.map(x=>[x.id,x]))
    for(const [id,patch] of Object.entries(session.feed?.items||{})){
      if(patch.removed){items.delete(id);continue}
      const original=items.get(id)
      if(!original&&!patch.name)continue
      const x={category:'Other',nutrition:[],...original,...patch,id}
      if(original&&x.name!==original.name)x.nutrition=[]
      items.set(id,x)
    }
    return [...items.values()]
  }
  function foodInfo(x){
    return '<details><summary>'+esc(x.name)+'</summary>'+note(x.category+(x.weeklyStaple?' · Weekly staple':''))+
      (x.nutrition.length?x.nutrition.map(n=>note(n.label+' · '+n.value)).join(''):note('Nutrition unavailable for this item.'))+'</details>'
  }
  function foodList(){
    const list=foods()
    return box('Smart Shopping catalog',note(list.length+' items · '+list.filter(x=>x.nutrition.length).length+' with nutrition · '+list.filter(x=>x.weeklyStaple).length+' weekly staples')+
      note('Nutrition comes from the bundled catalog. Check the listed basis before comparing foods.')+
      '<label class="le-field">Find a food<input type="search" id="ha-food-search" autocomplete="off"></label>'+
      '<label class="le-field">Category<select id="ha-category"><option value="">All categories</option>'+[...new Set(list.map(x=>x.category))].sort().map(c=>'<option>'+esc(c)+'</option>').join('')+'</select></label>'+
      '<label><input type="checkbox" id="ha-weekly"> Weekly staples only</label><div id="ha-foods">'+list.map(foodInfo).join('')+'</div>')
  }
  function filter(){
    const q=document.getElementById('ha-food-search').value.trim().toLowerCase()
    const cat=document.getElementById('ha-category').value
    const weekly=document.getElementById('ha-weekly').checked
    const matches=foods().filter(x=>(!cat||x.category===cat)&&(!weekly||x.weeklyStaple)&&x.name.toLowerCase().includes(q))
    document.getElementById('ha-foods').innerHTML=matches.map(foodInfo).join('')||note('No matching foods.')
  }
  function comparison(feed,plan){
    const start=reviewPeriod('Weekly',feed.through).start
    const map=new Map(JSON.parse(plan?.mapping||'[]'))
    const totals=Array.from({length:buckets.length+2},()=>[0,0])
    for(const [day,name,ms] of feed.rows){
      const target=name===null?buckets.length+1:buckets.indexOf(map.get(name))
      totals[target<0?buckets.length:target][day<start?1:0]+=ms
    }
    const lines=[...buckets,'Unassigned','Overlap'].map((title,i)=>{
      const goal=plan?.['hours'+i]
      return '<tr><th scope="row">'+esc(title)+'</th><td>'+duration(totals[i][0])+'</td><td>'+duration(totals[i][1])+'</td><td>'+(goal?esc(goal)+' h':'—')+'</td></tr>'
    }).join('')
    return box('Weekly comparison',note('This week · '+start+' – '+feed.through+' · Eastern time')+note('Previous week starts '+feed.from+'. Both weeks use the latest selected mappings. Intended hours cover a full week.')+
      '<table class="ha-times"><thead><tr><th>Activity</th><th>This week</th><th>Last week</th><th>Intended</th></tr></thead><tbody>'+lines+'</tbody></table>'+
      note('Only recorded time is included. Identical activity names are grouped. Simultaneous activities count once under Overlap.'))
  }
  function connection(rows){
    if(!['nutrition','habits','enjoy'].includes(k))return ''
    const food=k==='nutrition',feed=session.feed
    const read=food?'Read Smart Shopping preferences':'Read Time Tracker activities'
    return box(food?'Smart Shopping':'Time Tracker',row(b('haLoad',feed?'Refresh read-only data':read)+
      (feed?b('haDisconnect','Disconnect'):'')+(food?b('haCatalog',session.catalog?'Close catalog':'Browse food catalog'):''))+
      note(feed?(food?'Connected · Weekly preferences applied to the catalog.':'Connected · '+activityNames(feed).length+' activities · '+feed.from+' – '+feed.through):
        (food?'Offline catalog available. Read weekly preferences on demand.':'Read two weeks of daily activity totals. Reveal records to map activities and compare your weeks.'))+
      note('Read-only. No changes are sent to '+(food?'Smart Shopping.':'Time Tracker.')))+
      (food&&session.catalog?foodList():'')+(!food&&feed&&db?comparison(feed,rows[0]):'')
  }
  function livingFields(x,field,pick){
    if(k==='habits'){
      const mapped=new Map(JSON.parse(x.mapping||'[]'))
      const choices=[...new Set([...activityNames(session.feed),...mapped.keys()])]
      session.names=choices
      return note('Set personal weekly intentions in decimal hours. Leave unused hours blank.')+buckets.map((t,i)=>field('hours'+i,t+' · hours')).join('')+
        field('note','My habits and reflections','long')+'<h3>Time Tracker activities</h3>'+
        note('Choose one category per activity. Mappings stay encrypted on this device. Read totals before opening this form to see recent activities.')+
        choices.map((name,i)=>pick('map'+i,name,[[ '', 'Unassigned' ],...buckets],mapped.get(name))).join('')
    }
    const sources=links()
    const linked=keys=>keys.map(key=>pick(key,linkLabels[key],[['','No link'],...sources[key].map(s=>[s.key,s.title])])).join('')
    const questions=k==='fitness'?fitness:foodQuestions
    return (k==='fitness'?pick('capability','Capability',capabilities):pick('food','Smart Shopping food',[['','No link'],...foods().map(f=>[f.id,f.name])]))+
      Object.entries(questions).map(([key,t])=>field(key,t,'long')).join('')+
      linked(k==='fitness'?['idealLife','commitment','week','dream']:['experiment'])
  }
  function living(rows,demo){
    if(k==='habits'&&demo)return comparison({from:'2026-03-02',through:'2026-03-13',rows:[['2026-03-05','Walk',10800000],['2026-03-11','Walk',14400000],['2026-03-12','Lift',5400000],['2026-03-04','Lift',3600000],['2026-03-10','Cook',7200000]]},
      {mapping:JSON.stringify([['Walk',buckets[0]],['Lift',buckets[1]],['Cook',buckets[3]]]),hours0:'5',hours1:'2',hours3:'3'})
    const sources=links()
    return rows.map(x=>{
      let h=''
      if(k==='habits'){
        const mapped=JSON.parse(x.mapping)
        h=buckets.map((t,i)=>x['hours'+i]?note(t+' · '+x['hours'+i]+' h'):'').join('')+note(x.note||'')+
          '<details><summary>Selected activities · '+mapped.length+'</summary>'+mapped.map(([name,t])=>note(name+' · '+t)).join('')+'</details>'
      }else{
        h=pairs(x,k==='fitness'?fitness:foodQuestions)
        if(x.food){
          const item=foods().find(f=>f.id===x.food)
          h+=item?foodInfo(item):note('Linked food unavailable. Refresh shopping preferences.')
        }
        for(const key of Object.keys(sources))if(x[key]){
          const ref=sources[key].find(s=>s.key===x[key])
          h+=ref?b(ref.action,linkLabels[key]+' · '+ref.title,ref.ref):note(linkLabels[key]+' · Link unavailable')
        }
      }
      return box(x.date+' · '+(x.capability||(k==='nutrition'?'Nutrition reflection':'Weekly intentions')),h+(demo?'':row(b('haRevise','Update as new entry',x.id)+remove(x))))
    }).join('')
  }

  const careTypes=['Annual examination','Dental','Vision','Screening','Vaccination','Lab follow-up','Medication review','Other']
  const stages=['Planning','Scheduled','Completed','Cancelled']
  const reviews=['Monthly','Quarterly','Yearly']
  const reflection={
    changes:'How has my health changed?',strength:'Do I feel stronger and more energetic?',sleep:'How am I sleeping and recovering?',
    habits:'Which habits genuinely improved my life?',learned:'What have I learned about my body?',work:'How has work affected my health?',
    concerns:'What health concerns have I postponed?',time:'How much time have I invested in caring for myself?',
    future:'What would my 80-year-old self thank me for doing today?',next:'My next meaningful health improvement'
  }
  const experiences={needs:'What physical abilities does this experience need?',timing:'When would I like to do it?',change:'What might become harder with age?',delay:'What am I postponing that I could enjoy now?',ability:'Which abilities do I want to maintain?',prepare:'How can I prepare today?',trade:'How do work and money affect my choices?'}
  const careNotes={questions:'Questions for the visit',advice:'Recommendations I received',follow:'Follow-up I want to arrange'}
  const dailyPrompt=()=>['What can I do today to enjoy life ten years from now?',reflection.future,experiences.delay,experiences.ability,reflection.habits][Math.floor(Date.parse(now)/86400000)%5]
  const records=kind=>Object.values(db||{}).filter(x=>x.kind===kind&&x.id).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created))
  function latest(rows){
    const seen=new Set()
    return [...rows].sort((a,b)=>b.created.localeCompare(a.created)).filter(x=>{
      const key=x.series||x.id
      if(seen.has(key))return false
      seen.add(key)
      return true
    })
  }
  function choices(){
    return {...links(),goal:Object.entries(data.goals||{}).filter(([id])=>id.startsWith('goal-')).map(([id,g])=>({key:id,title:g.title,action:'seeGoal',ref:id})),
      capability:records('fitness').map(x=>({key:x.id,title:x.title+' · '+x.date,action:'haSection',ref:'fitness'}))}
  }
  const labels={...linkLabels,goal:'Life Vision & Goals',capability:'Capability goal'}
  function planningFields(x,field,pick){
    const sources=choices()
    const choose=key=>pick(key,labels[key],[['','No link'],...sources[key].map(y=>[y.key,y.title])])
    const writing=prompts=>Object.entries(prompts).map(([key,t])=>field(key,t,'long')).join('')
    if(k==='care')return pick('type','Care type',careTypes)+field('title','Visit or task')+pick('status','Status',stages)+field('visit','Appointment or completion date','date')+field('remind','Optional reminder date','date')+note('Reminders appear when you reveal your care list or health dashboard. No notifications or suggested screening intervals.')+writing(careNotes)
    if(k==='experience')return field('title','Experience')+pick('priority','My priority',['Considering','Prioritize','Preparing','Experienced','Paused'])+choose('dream')+choose('capability')+choose('goal')+writing(experiences)
    return pick('period','Review frequency',reviews)+field('anchor','Date within this period','date')+choose('experiment')+writing(reflection)
  }
  function planning(rows,demo){
    const sources=choices()
    const renderEntry=x=>{
      const title=k==='care'?x.status+' · '+x.title:k==='experience'?x.title:x.period+' · '+reviewPeriod(x.period,x.anchor).label
      let h=note('Recorded '+x.date)
      if(k==='care')h+=note(x.type+(x.visit?' · '+x.visit:''))+(!['Completed','Cancelled'].includes(x.status)&&x.remind?note('Reminder · '+x.remind):'')+pairs(x,careNotes)
      if(k==='experience')h+=note(x.priority)+pairs(x,experiences)
      if(k==='longevity')h+=pairs(x,reflection)
      if(!demo){
        for(const key of (k==='experience'?['dream','capability','goal']:k==='longevity'?['experiment']:[])){
          if(!x[key])continue
          const ref=sources[key].find(y=>y.key===x[key])
          h+=ref?b(ref.action,labels[key]+' · '+ref.title,ref.ref):note(labels[key]+' · Link unavailable')
        }
        h+=row(b('haRevise',k==='longevity'?'Revisit review':'Update status or details',x.id)+remove(x))
      }
      return box(title,h)
    }
    if(k==='longevity'||demo)return rows.map(renderEntry).join('')
    const active=latest(rows),prior=rows.filter(x=>!active.includes(x))
    return (k==='care'?reminders(active):'')+active.map(renderEntry).join('')+
      (prior.length?'<details><summary>Earlier versions · '+prior.length+'</summary>'+prior.map(renderEntry).join('')+'</details>':'')
  }
  function reminders(rows){
    const due=rows.filter(x=>x.remind&&x.remind<=now&&!['Completed','Cancelled'].includes(x.status))
    return due.length?box('Personal reminders',due.map(x=>note(x.remind+' · '+x.title)).join('')):''
  }
  function enjoy(demo){
    if(demo)return box('A week outdoors',pairs({energy:'Rested after a quieter weekend',goal:'Explore Rome on foot',time:'4 h walking · 1 h strength training',care:'Dental visit · 2026-04-15',commit:'Walk with a friend',dream:'A family walking holiday',next:'Enjoy a full day of sightseeing',review:'March 2026'},
      {energy:'Energy',goal:'Capability',time:'This week',care:'Next appointment',commit:'Commitment',dream:'Preparing for',next:'Next milestone',review:'Last review'}))
    const care=latest(records('care')),fitness=records('fitness'),plans=latest(records('experience')).filter(x=>['Preparing','Prioritize'].includes(x.priority))
    const upcoming=[...care.filter(x=>x.status==='Scheduled'&&x.visit>=now).map(x=>[x.visit,x.title]),...records('history').filter(x=>x.date>=now&&x.category==='Examination').map(x=>[x.date,x.title])].sort(([a],[b])=>a.localeCompare(b))
    const checkins=Object.values(data.wellness||{}).filter(x=>x.kind==='daily').sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3)
    const recent=records('metrics'),last=recent[0]
    const trend=last?recent.filter(x=>x.measure===last.measure&&x.unit===last.unit).slice(0,3).map(x=>note(x.date+' · '+x.measure+' · '+x.amount+' '+x.unit)).join(''):''
    const activeGoals=[...new Map(fitness.map(x=>[x.title,x.title])).values()].slice(0,3)
    const linked=links().commitment.filter(c=>fitness.some(x=>x.commitment===c.key))
    const review=records('longevity')[0]
    const list=items=>items.length?items.map(note).join(''):note('None recorded')
    return reminders(care)+box('Recent readings and energy',trend+list(checkins.map(x=>x.date+' · '+(x.answers[0]||'No physical energy entry')))+b('haSection','Measurements','metrics'))+
      box('Capabilities and commitments',list(activeGoals)+linked.map(c=>b(c.action,c.title,c.ref)).join('')+b('haSection','Fitness goals','fitness'))+
      box('Upcoming appointments',list(upcoming.slice(0,3).map(x=>x.join(' · ')))+b('haSection','Preventive care','care'))+
      box('Experiences to prepare for',list(plans.map(x=>x.title+(x.timing?' · '+x.timing:'')))+b('haSection','Life experiences','experience'))+
      box('Next milestone',note(review?.next||fitness[0]?.next||'Not set')+note('Last health review · '+(review?.date||'None recorded'))+b('haSection','Health review','longevity'))+
      connection(records('habits'))+b('haSection','Plan health time','habits')
  }
  function dashboardCard(){
    return '<section class="lc-box fi-page"><h3>My Freedom to Enjoy Life</h3>'+note(dailyPrompt())+row(b('haSection','My Freedom to Enjoy Life','enjoy')+b('haSection','Health & Longevity Review','longevity'))+'</section>'
  }

  const show=(items,demo=false)=>({care:planning,experience:planning,longevity:planning,enjoy:(_,demo)=>enjoy(demo),fitness:living,nutrition:living,habits:living,vision:visions,metrics,history:timeline})[k](items,demo)
  function section(){
    cover(names[k],'Healthy aging')
    const draft=db?.['draft:'+k]
    const rows=db?Object.values(db).filter(x=>x.kind===k&&x.id).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created)):[]
    return wrap(row(b('haExample','Fictional example',k)+b('haReveal',db?'Hide health records':'Reveal health records','',true))+
      (k==='enjoy'?note(dailyPrompt())+(db?enjoy(false):box('Private records hidden',note(privacy))):
      (state.healthPeriod?note(state.healthPeriod.label):'')+note(intro[k])+connection(rows)+(db?row(b('haNew',draft?'Resume encrypted draft':verbs[k],'',true))+(rows.length?'':note('No saved records on this device.'))+
      (k==='history'?note('Attachments up to 12 MB. The original file stays where you selected it.'):'')+show(rows):box('Private records hidden',note(privacy)))))
  }
  function example(){
    cover(names[k],'Fictional example · No saved changes')
    return wrap(note('Illustrative only. No personal data used.')+show(sample[k],true))
  }
  function editor(){
    const x=session.work
    cover(verbs[k],'On this device')
    const field=(key,title,type='text')=>'<label class="le-field">'+esc(title)+(type==='long'?'<textarea name="'+key+'" rows="3">'+esc(x[key]||'')+'</textarea>':'<input name="'+key+'" type="'+type+'" value="'+esc(x[key]||'')+'">')+'</label>'
    const pick=(key,title,choices,selected=x[key])=>'<label class="le-field">'+esc(title)+'<select name="'+key+'">'+choices.map(c=>{
      const [v,t]=Array.isArray(c)?c:[c,c]
      return '<option value="'+esc(v)+'" '+(selected===v?'selected':'')+'>'+esc(t)+'</option>'
    }).join('')+'</select></label>'
    const save=b('haSave','Save on this device','',true)
    let fields=field('date',k==='history'?'Event or appointment date':'Record date','date')
    if(['care','experience','longevity'].includes(k))fields+=planningFields(x,field,pick)
    if(['fitness','nutrition','habits'].includes(k))fields+=livingFields(x,field,pick)
    if(k==='vision')fields+=field('age','Age to imagine · e.g. 60, 70, 80 or 90')+pick('goal','Life Vision & Goals',[['','No link'],...Object.entries(data.goals||{}).filter(([id])=>id.startsWith('goal-')).map(([id,g])=>[id,g.title])])+Object.entries(prompts).map(([key,t])=>field(key,t,'long')).join('')
    if(k==='metrics')fields+=pick('measure','Measurement',measures)+field('custom','Name if Other')+field('amount','Numeric value')+field('unit','Unit · e.g. kg, lb, mmHg, hours or steps')+field('note','Notes and context','long')
    if(k==='history')fields+=pick('category','Event type',categories)+field('title','Title')+field('note','Observations, results or details','long')+field('question','Questions or next steps','long')+pick('memory','Existing memory',[['','No link'],...stories.map(s=>[s.id,s.date+' · '+s.title])])
    return wrap('<div class="le-form" id="ha-fields" autocomplete="off" spellcheck="false">'+row(save+b('haDiscard','Discard draft'))+'<p role="status" id="ha-status"></p>'+fields+note(privacy)+save+'</div>')
  }
  function collect(){
    const x={kind:k}
    for(const el of document.querySelectorAll('#ha-fields [name]'))x[el.name]=el.value
    if(k==='habits'){
      const mapping=[]
      session.names.forEach((name,i)=>{
        if(x['map'+i])mapping.push([name,x['map'+i]])
        delete x['map'+i]
      })
      x.mapping=JSON.stringify(mapping)
    }
    if(session.work?.series)x.series=session.work.series
    session.work=x
    return x
  }
  function input(){
    const el=document.getElementById('ha-status')
    state.confirm=false
    document.querySelector('#ha-fields [data-do=haDiscard]').textContent='Discard draft'
    const value=collect()
    api('draft',{id:k,value}).then(()=>{el.textContent='Encrypted draft saved locally.'},()=>{el.textContent='Draft unavailable. Save before leaving.'})
  }
  function valid(x){
    if(!Journal.validDate(x.date)||(k!=='history'&&x.date>now))return 'Check your record date.'
    if(['care','experience'].includes(k)&&!x.title)return 'Enter a title.'
    if(k==='care'){
      if((x.status==='Scheduled'||x.status==='Completed')&&!Journal.validDate(x.visit))return 'Enter a visit date.'
      if(x.status==='Completed'&&x.visit>now)return 'Completion cannot be in the future.'
      if(x.remind&&!Journal.validDate(x.remind))return 'Check the reminder date.'
    }
    if(k==='longevity'){
      if(!reviews.includes(x.period)||!Journal.validDate(x.anchor)||reviewPeriod(x.period,x.anchor).start>now)return 'Choose a current or past period.'
      if(!Object.keys(reflection).some(n=>x[n]))return 'Answer at least one question.'
      x.anchor=reviewPeriod(x.period,x.anchor).start
    }
    if(k==='fitness'&&!x.title)return 'Describe your capability goal.'
    if(k==='nutrition'&&!x.food&&!Object.keys(foodQuestions).some(n=>x[n]))return 'Choose a food or write a reflection.'
    if(k==='habits'){
      const hours=buckets.map((t,i)=>x['hours'+i]).filter(Boolean)
      if(hours.some(n=>!/^\d{1,3}(\.\d{1,2})?$/.test(n))||hours.reduce((n,v)=>n+Number(v),0)>168)return 'Use nonnegative decimal hours totaling at most 168.'
      if(!hours.length&&!x.note&&!JSON.parse(x.mapping).length)return 'Add an intention, activity or note.'
    }
    if(k==='vision'&&(!/^[1-9][0-9]{0,2}$/.test(x.age)||!Object.keys(prompts).some(n=>x[n])))return 'Enter an age and answer at least one question.'
    if(k==='metrics'){
      if(x.measure==='Other')x.measure=x.custom
      if(!x.measure||!x.unit||!/^\d{1,10}(\.\d{1,6})?$/.test(x.amount))return 'Enter a measurement, a nonnegative number and its unit.'
    }
    if(k==='history'&&!x.title)return 'Enter an event title.'
  }
  async function act(a,v){
    if(session.busy)return
    session.busy=true
    try{
      if(a==='haPeriod'){
        const [kind,date]=v.split(':')
        change('haSection','longevity')
        current().healthPeriod=reviewPeriod(kind,date)
      }else if(a==='haCatalog')session.catalog=!session.catalog
      else if(a==='haDisconnect'){session.feed=null;session.catalog=false}
      else if(a==='haLoad'){
        const op=k==='nutrition'?'shoppingPreferences':'healthActivities'
        const generation=session.generation
        session.feed=null
        notify('Reading…')
        try{
          const r=await native({op})
          if(state!==current()||generation!==session.generation)return
          const x=r?.value
          if(r.status!==200||x?.kind!==op||(k==='nutrition'?!x.items:!Journal.validDate(x.from)||!Journal.validDate(x.through)||!Array.isArray(x.rows)||!x.rows.every(([d,t,n])=>Journal.validDate(d)&&(t===null||typeof t==='string')&&Number.isSafeInteger(n)&&n>0)))throw Error()
          session.feed=x
          notify('')
        }catch{notify('Read unavailable. Check pairing and connectivity.')}
      }else if(a==='haSecurity'||a==='haToggle'){
        const r=await api(a==='haSecurity'?'status':'toggle')
        if(state!==current())return
        if(a==='haSecurity')change('haSecurity')
        current().locked=r.locked
      }else if(a==='haReveal'){
        if(db){state.removing=null;session.clear()}
        else {
          const r=await api('open')
          if(state!==current())return session.clear()
          session.records=r.records
        }
      }else if(a==='haNew'||a==='haRevise'){
        const draft=db?.['draft:'+k]
        if(!db)return
        if(draft&&a==='haRevise')return notify('Resume or discard the existing draft first.')
        const prior=a==='haRevise'?db[v]:k==='habits'?Object.values(db).filter(x=>x.id&&x.kind===k).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created))[0]:null
        const period=state.healthPeriod
        if(draft&&period&&(draft.period!==period.kind||!Journal.validDate(draft.anchor)||reviewPeriod(draft.period,draft.anchor).start!==period.start))return notify('Finish the existing draft from the health menu first.')
        session.work=draft||{period:period?.kind||'Monthly',anchor:period?.start||now,...prior,date:now,kind:k}
        if(prior&&['care','experience'].includes(k)&&!draft)session.work.series=prior.series||prior.id
        change('haEditor',k)
      }else if(a==='haSave'||a==='haDiscard'){
        const x=collect()
        if(a==='haDiscard'&&!state.confirm){
          state.confirm=true
          document.querySelector('#ha-fields [data-do=haDiscard]').textContent='Confirm discard'
          return
        }
        for(const n of Object.keys(x))x[n]=x[n].trim()
        const error=a==='haSave'&&valid(x)
        if(error)return notify(error)
        await api(a==='haSave'?'save':'discard',{id:k,value:x})
        if(state!==current())return
        undo()
        notify(a==='haSave'?'Saved on this device':'Draft discarded')
      }else if(a==='haAsk'||a==='haCancel'){
        state.removing=a==='haAsk'?v:null
        return render(document.getElementById('le-scroll')?.scrollTop||0)
      }else if(a==='haRemove'&&db?.[v]&&state.removing===v){
        await api('remove',{id:v})
        state.removing=null
        session.clear()
        if(state!==current())return
        notify('Removed from this device')
      }else if(a==='haAttach'||a==='haPreview'){
        await api(a==='haAttach'?'attach':'preview',{id:v})
        return
      }else change(a,v)
      render()
    }catch{notify('Health records unavailable. Check device access and storage.')}
    finally{session.busy=false}
  }
  return {act,input,filter,dashboardCard,page:()=>({haHome:home,haSecurity:security,haSection:section,haExample:example,haEditor:editor})[state.view]()}
}
