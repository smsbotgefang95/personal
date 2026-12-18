'use strict'
// Native views only. Independent dated records preserve prior assumptions.
// Amounts are integer USD cents. No financial values go into events or books.
window.LifeFreedom=function({state,getState,data,stories,reviewPeriod,now,planId,esc,btn,link,cover,native,drafts,persistDrafts,change,undo,render,savePlanEdit,notify,privacy,timeBusy,timeSnapshot,timeStats,timeFailure,duration}){
  const names={money:'My Relationship With Money',lifeReview:'Financial Freedom & Life Review',live:'My Freedom to Live',owner:'Business Owner Freedom',scenario:'Financial What-If Scenarios',funding:'Funding My Life Dreams',definition:'My Definition of Financial Freedom',lifestyle:'My Ideal Lifestyle & Cost of Living',snapshot:'My Financial Independence Dashboard'}
  const verbs={money:'Reflect on money',lifeReview:'Write a private review',owner:'Model hours and income',scenario:'Create a scenario',funding:'Plan funding',definition:'Write a definition',lifestyle:'Create a lifestyle',snapshot:'Record a snapshot'}
  const prompts={freedom:'What does financial freedom mean to me?',work:'What would I do if I no longer needed to work for money?',enough:'How much is enough for me?',life:'What lifestyle would make me genuinely happy?',protect:'What am I unwilling to sacrifice?',business:'What responsibility would I keep in my business?',family:'What would I like to provide for my family?',regret:'What would I regret postponing?'}
  const categories=['Housing and utilities','Food and household','Transportation','Healthcare and insurance','Family support','Travel and adventures','Education','Entertainment and hobbies','Giving','Taxes','Home maintenance','Unexpected expenses']
  const balances={assets:['Cash and savings','Retirement accounts','Other investments','Real estate at market value','Business ownership','Other assets'],debts:['Mortgages','Other liabilities'],income:['Net rental income','Business distributions independent of my work','Investment income','Social Security and pensions','Other independent income']}
  const headings={assets:'Assets',debts:'Liabilities',income:'Recurring income independent of my work'}
  const db=data.financialPlans||{},id=state.ref
  const list=k=>Object.values(db).filter(x=>x.kind===k).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created))
  const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100)
  const button=(a,t,v='',on=false)=>btn(a,esc(t),on?'le-go':'le-ghost',v)
  const row=s=>'<div class="le-row">'+s+'</div>'
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const box=(t,h)=>'<article class="lc-box"><h3>'+esc(t)+'</h3>'+h+'</article>'
  const wrap=h=>'<div class="le-length pg pv-page wb-page le-form fi-page">'+h+'</div>'
  const pairs=items=>'<dl class="fi-numbers">'+items.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'
  const field=(k,t,val='',type='text')=>'<label class="le-field">'+esc(t)+(type==='long'?'<textarea rows="3" name="'+k+'">'+esc(val)+'</textarea>':'<input autocomplete="off" '+(type==='cash'?'inputmode="decimal" type="text"':'type="'+type+'"')+' name="'+k+'" value="'+esc(val)+'">')+'</label>'
  const pick=(k,t,val,items)=>'<label class="le-field">'+esc(t)+'<select name="'+k+'">'+items.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===val?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>'
  const sum=lines=>lines.reduce((n,x)=>n+x.cents*(x.unit==='Monthly'?12:1),0)
  const annual=x=>sum(x.costs.filter(c=>c.unit!=='One-time'))
  function facts(x){
    const assets=sum(x.assets),debts=sum(x.debts),income=sum(x.income),cost=x.cost
    return {assets,debts,net:assets-debts,income,cost,gap:cost-income,coverage:cost?(income/cost*100).toLocaleString('en-US',{maximumFractionDigits:1})+'%':'Not applicable'}
  }
  const plans={
    owner:{
      help:'Compare weekly hours and annual owner income today with a business that runs without you. Enter net distributions after replacement costs. Exclude sale proceeds.',
      fields:{hours:'Current weekly hours',target:'Desired weekly hours',pay:'Current annual owner income',residual:'Annual income without daily work'},
      notes:{role:'Responsibilities',delegate:'Delegation, automation and changes',keep:'Work to keep',absence:'90-day absence',next:'Next step and owner'}
    },
    scenario:{
      help:'Compare working less, stepping away or selling. Use annual after-tax amounts. Include each income stream once. One-time capital stays separate from recurring income.',
      fields:{living:'Annual recurring cost if entered manually',earned:'Annual pay from active work',business:'Annual business distributions without active work',other:'Other annual independent income',capital:'Accessible capital including any net sale proceeds',once:'One-time transition costs'},
      notes:{trade:'What would change for my family, time and responsibilities?',assume:'Assumptions and trade-offs'}
    },
    funding:{
      help:'Plan one dream at a time. Remaining cost is the estimate less funds set aside, floored at zero. Monthly savings assume no growth. Avoid allocating the same savings twice.',
      fields:{price:'Total estimated cost',saved:'Already set aside',monthly:'Planned savings per month'},
      notes:{timing:'When would I like to do this and with whom?',time:'Time away and other resources needed',next:'What could I do now?'}
    }
  }
  const examples={
    owner:{title:'A business that runs while I travel',hours:4500,target:1500,pay:12000000,residual:7800000,delegate:'Train a manager to handle routine approvals.',absence:'Test handoffs during a week away.'},
    scenario:{title:'Step away from operations',living:7200000,earned:0,business:4800000,other:1200000,capital:25000000,once:1000000,trade:'More family time, less recurring income.'},
    funding:{title:'A family trip to Iceland',price:850000,saved:250000,monthly:50000,time:'Ten days in winter.'}
  }
  const hours=n=>Number((n/100).toFixed(2))+' h'
  function metrics(x){
    if(x.kind==='owner')return [['Weekly hours now',hours(x.hours)],['Desired hours',hours(x.target)],['Weekly hours freed',hours(x.hours-x.target)],['Annual owner income',money(x.pay)],['Without daily work',money(x.residual)],['Annual income change',money(x.residual-x.pay)]]
    if(x.kind==='funding'){
      const left=Math.max(0,x.price-x.saved)
      return [['Estimated cost',money(x.price)],['Set aside',money(x.saved)],['Remaining',money(left)],['Monthly savings',money(x.monthly)],['Months to fund',!left?'Funded':x.monthly?String(Math.ceil(left/x.monthly)):'No monthly contribution']]
    }
    const independent=x.business+x.other,gap=x.living-independent-x.earned
    return [['Annual cost',money(x.living)],['Business distributions',money(x.business)],['Other independent income',money(x.other)],['Independent income',money(independent)],['Active work',money(x.earned)],['Gap without active work',money(x.living-independent)],[gap<0?'Annual surplus':'Annual gap',money(Math.abs(gap))],['Accessible capital',money(x.capital)],['Transition costs',money(x.once)],['Capital after transition',money(x.capital-x.once)]]
  }
  // The operational questionnaire stays in My Future Life. Only its reference,
  // an editable name and the target used in a dated scenario cross into Finance.
  const independence=key=>data.lifeStory?.[key]?.kind==='independence'?data.lifeStory[key]:null
  function applyRole(x,source){
    if(!source)return
    if(!x.title)x.title=source.title
    if(!x.target&&source.hours!=null&&String(source.hours).trim()!==''){
      const n=Number(source.hours)
      if(Number.isFinite(n)&&n>=0&&n<=168)x.target=String(Math.round(n*100)/100)
    }
  }
  function rolePicker(x){
    const options=Object.values(data.lifeStory||{}).filter(s=>s.kind==='independence').sort((a,b)=>b.date.localeCompare(a.date))
    if(!options.length&&!x.independence)return ''
    const choices=[['','Standalone scenario'],...options.map(s=>[s.id,s.title+' · '+s.date])]
    if(x.independence&&!independence(x.independence))choices.push([x.independence,'Plan unavailable'])
    return pick('independence','My Business Independence',x.independence,choices)+
      button('fiUseRole','Fill blank name and target from plan')+
      note('Responsibilities and handoffs stay in My Future Life. Check the hours below. Each scenario keeps its own target, even if the source changes.')
  }
  function planReport(x){
    const dream=x.dream&&data.dreams?.[x.dream]
    return box(x.title,(dream?note('Linked dream · '+dream.title)+button('drDetail','View dream',x.dream):x.dream?note('Linked dream unavailable'):'')+
      (x.kind==='owner'&&x.independence?(independence(x.independence)?
        link('lsOpen','My Business Independence · '+independence(x.independence).title,x.independence):note('Linked business plan unavailable')):'')+
      (x.idealLife?button('lsOpen','My Ideal Lifestyle · '+(data.lifeStory?.[x.idealLife]?.title||'View'),x.idealLife):'')+
      (x.source?note('Lifestyle · '+(db[x.source]?.title||'Saved cost')):'')+pairs(metrics(x))+
      Object.entries(plans[x.kind].notes).map(([k,t])=>x[k]?note(t+' — '+x[k]):'').join(''))
  }
  function planFields(x){
    const p=plans[x.kind]
    let h=(x.kind==='owner'?rolePicker(x):'')+field('title','Plan name',x.title)+note(p.help)
    if(x.kind==='funding')h+=pick('dream','Bucket list',x.dream,[['','Standalone plan'],...Object.values(data.dreams||{}).map(d=>[d.id,d.title])])
    if(x.kind==='scenario')h+=pick('idealLife','My Ideal Lifestyle',x.idealLife,[['','No link'],...Object.values(data.lifeStory||{}).filter(l=>l.kind==='idealLife').map(l=>[l.id,l.title])])
    if(x.kind==='scenario')h+=pick('source','Recurring cost',x.source,[['','Enter manually'],...list('lifestyle').map(l=>[l.id,l.title+' · '+l.date+' · '+money(annual(l))])])+note('A linked lifestyle replaces the manual cost. Include one-time costs only below.')
    const notes=Object.entries(p.notes).map(([k,t])=>field(k,t,x[k],'long')).join('')
    return h+note('Blank amounts count as zero. Money is in USD.')+Object.entries(p.fields).map(([k,t])=>field(k,t,x[k],'cash')).join('')+
      (x.kind==='owner'?'<details'+(Object.keys(p.notes).some(key=>x[key])?' open':'')+'><summary>Private scenario notes (optional)</summary>'+notes+'</details>':notes)
  }
  function tracker(){
    const controls=timeBusy?note('Reading totals…'):row(button('ttLoad',timeSnapshot?'Refresh totals':'Read Time Tracker totals')+(timeSnapshot?button('ttDisconnect','Disconnect'):''))
    let h=controls+note('Read-only · Last 28 calendar days through the latest available date. Includes every category mapped to Work in Where My Time Goes. My Business Independence counts In Business and On Business only. Totals stay in memory.')+(timeFailure?note(timeFailure):'')
    if(timeSnapshot){
      const end=timeSnapshot.through,start=new Date(Date.parse(end)-27*86400000).toISOString().slice(0,10)
      const {byType,byCategory,total}=timeStats({start,end})
      const work=byType.get('Work')||0
      h+=note((start<timeSnapshot.from?timeSnapshot.from+' · Partial':start)+' – '+end)+pairs([['Recorded',duration(total)],['Mapped work',duration(work)],['Personal',duration(byType.get('Personal')||0)],['Unassigned including overlaps',duration(byType.get('')||0)]])
      if(work&&start>=timeSnapshot.from)h+=note('Recorded work per week · '+duration(work/4)+(privacy.open&&list('owner').length?' · Desired '+hours(list('owner')[0].target):''))
      h+=note('Work may include other jobs. Missing records do not establish time off.')+'<details><summary>Recorded categories</summary>'+pairs([...byCategory].map(([k,v])=>[k??'Overlap',duration(v)]))+'</details>'
    }
    return box('Time Tracker',h)
  }

  const samples={
    definition:{kind:'definition',freedom:'Choosing how I spend my mornings and taking long trips with family.',protect:'Time with the people I love.',business:'Keep strategic decisions and delegate daily operations.'},
    lifestyle:{kind:'lifestyle',title:'A year of travel',stage:'Semi-retirement',costs:[{name:'Living costs',unit:'Monthly',cents:500000},{name:'Travel',unit:'Annual',cents:1200000},{name:'Moving',unit:'One-time',cents:250000}]},
    snapshot:{kind:'snapshot',cost:7200000,scenario:'A year of travel',assets:[{name:'Home',cents:60000000},{name:'Savings',cents:10000000}],debts:[{name:'Mortgage',cents:20000000}],income:[{name:'Pension',unit:'Monthly',cents:400000}],milestone:'A first month away from work'}
  }
  const policy='Manual estimates only. Use USD. Never enter account numbers, passwords or bank credentials.'
  const storage='Drafts stay on this device. Saving syncs with your journal, including paired browsers, retained revisions and full backups. Live data is not end-to-end encrypted. The server account and anyone with access to the local files may read it. These records stay outside family books and journal entries.'
  const protection='Optional on this device only. Require Face ID, Touch ID or your device passcode or password to view or enter private figures and answers. This is a screen lock, not file encryption.'
  const questions={
    money:{
      parents:'What did my parents teach me about money?',childhood:'How did childhood shape my financial habits?',
      secure:'What makes me feel financially secure?',enough:'When do I feel I have enough?',fear:'Which financial fears influence my decisions?',
      best:'Which financial decisions served me best?',mistakes:'What did my most expensive mistakes teach me?',
      risks:'Which risks were worth taking?',missed:'Which opportunities did I miss?',
      lasting:'What did I buy that brought lasting happiness?',disappointed:'What did I expect to enjoy but did not?',
      wisdom:'What financial wisdom would I like to pass to my family?'
    },
    lifeReview:{
      progress:'Am I becoming more financially independent?',hours:'Am I less dependent on working long hours?',
      improve:'How did money improve my life?',family:'Did I spend enough time with the people I love?',
      delay:'What am I postponing unnecessarily?',more:'Am I accumulating more than I need?',
      trade:'Would I make the same trade-offs again?',simplify:'What could I simplify?',
      experience:'What would I like to experience in the coming year?',today:'If I already had enough money, what would I change today?',
      milestone:'What is my next freedom milestone?'
    }
  }
  const periods=['Monthly','Quarterly','Yearly']
  const promptsToday=['If I already had enough money, how would I spend my time today?',questions.lifeReview.delay,questions.lifeReview.simplify,questions.lifeReview.trade,questions.lifeReview.experience]
  const daily=()=>promptsToday[Math.floor(Date.parse(now)/86400000)%promptsToday.length]
  const preview={
    money:{kind:'money',parents:'Save for difficult seasons.',enough:'I feel secure when a quiet month is possible.',lasting:'A train trip with my parents.',wisdom:'Leave room for time together.'},
    lifeReview:{kind:'lifeReview',period:'Quarterly',anchor:'2026-10-01',hours:'I handed off Friday appointments.',family:'We have dinner together more often.',today:'Block a morning to walk with my sister.',milestone:'One month away from the business.'}
  }
  const sources=()=>({
    decision:['Decision Journal','read',stories.filter(s=>s.raw.decision)],
    lesson:['Lessons Library','read',stories.filter(s=>s.lesson)],
    legacy:['My Life Story & Legacy','lsOpen',Object.values(data.lifeStory||{})]
  })
  function reflectionFields(x){
    let h=note('All questions are optional. Answers stay in financial planning and are excluded from family books.')
    if(x.kind==='lifeReview'){
      h+=pick('period','Review frequency',x.period,periods.map(s=>[s,s]))+field('anchor','Date within the period',x.anchor,'date')
      const dreams=Object.values(data.dreams||{})
      for(const n of [1,2,3])h+=pick('priority'+n,'Experience to prioritize '+n,x['priority'+n],[['','None'],...dreams.map(d=>[d.id,d.title])])
    }else{
      h+=note('Optional links open existing records. No answers are copied to those records.')
      for(const [key,[name,,rows]] of Object.entries(sources()))
        h+=pick(key,name,x[key],[['','No link'],...rows.map(s=>[s.id,(s.date||'')+' · '+s.title])])
    }
    return h+Object.entries(questions[x.kind]).map(([key,t])=>
      (key==='parents'?'<h3>Money beliefs</h3>':key==='best'?'<h3>Financial lessons</h3>':'')+field(key,t,x[key],'long')).join('')
  }
  const priorities=x=>[x?.priority1,x?.priority2,x?.priority3].filter(k=>k&&data.dreams?.[k])
  function reflectionReport(x){
    let h=''
    if(x.kind==='money'){
      for(const [key,[name,action,rows]] of Object.entries(sources())){
        if(!x[key])continue
        const source=rows.find(s=>s.id===x[key])
        h+=source?link(action,name+' · '+source.title,source.id):note(name+' · Link unavailable')
      }
    }else for(const key of priorities(x))h+=link('drDetail',data.dreams[key].title,key)
    return (x.period?box(x.period+' · '+reviewPeriod(x.period,x.anchor).label,h):h)+
      Object.entries(questions[x.kind]).map(([k,t])=>x[k]?box(t,note(x[k])):'').join('')
  }
  function board(example=false){
    const snap=example?samples.snapshot:list('snapshot')[0]
    const owner=example?examples.owner:list('owner')[0]
    const review=example?{...preview.lifeReview,date:'2026-12-12'}:list('lifeReview')[0]
    const funding=new Map()
    if(!example)for(const x of list('funding'))if(data.dreams?.[x.dream]&&!funding.has(x.dream))funding.set(x.dream,x)
    const ready=[...funding.values()].filter(x=>x.price>0&&x.saved>=x.price)
    const f=snap&&facts(snap)
    return box('Financial and personal freedom',pairs([
      ['Lifestyle coverage',f?.coverage||'No snapshot'],
      [f?.gap<0?'Annual surplus':'Annual income gap',f?money(Math.abs(f.gap)):'No snapshot'],
      ['Weekly owner hours',owner?hours(owner.hours):'No plan'],
      ['Desired involvement',owner?hours(owner.target):'No plan'],
      ['Dreams financially prepared',example?'2':ready.length+' of '+funding.size+' linked'],
      ['Experiences to prioritize',example?'1':String(priorities(review).length)],
      ['Next freedom milestone',review?.milestone||'Not set'],
      ['Last financial review',review?.date||'No review']
    ])+(example?note('Priority · A family trip to Iceland'):note('Latest manual records. Each linked dream uses its latest funding plan. A positive estimate must be fully set aside.')+
      row(button('fiSection','Financial snapshot'+(snap?' · '+snap.date:''),'snapshot')+button('fiSection','Owner plan'+(owner?' · '+owner.date:''),'owner')+button('fiSection','Dream funding','funding')+button('fiSection','Life review','lifeReview'))+
      ready.map(x=>link('drDetail','Prepared · '+data.dreams[x.dream].title,x.dream)).join('')+
      priorities(review).map(k=>link('drDetail','Priority · '+data.dreams[k].title,k)).join('')))
  }
  function dashboardCard(){
    return '<section class="lc-box fi-page"><h3>My Freedom to Live</h3>'+note(daily())+row(button('fiSection','My Freedom to Live','live')+button('fiSection','Financial Freedom & Life Review','lifeReview'))+button('fiBoard','Reveal private figures')+'</section>'
  }

  function home(){
    cover('Financial Freedom & Life Planning','Private planning')
    return wrap(Object.keys(names).map(k=>button('fiSection',names[k],k)).join('')+box('Privacy',note(policy)+note(storage)+note(protection)+
      row(button('fiSecurity','Device lock settings'))))
  }
  function security(){
    cover('Device lock','Financial Freedom')
    return wrap(box(state.locked?'Device lock is on':'Device lock is off',note(protection)+button('fiToggle',state.locked?'Turn off device lock':'Turn on device lock')))
  }
  function costs(x){
    const n=annual(x),once=sum(x.costs.filter(c=>c.unit==='One-time'))
    return box(x.title,note(x.stage||'')+pairs([['Monthly equivalent',money(Math.round(n/12))],['Annual recurring',money(n)],['One-time expenses',money(once)],['First year with one-time costs',money(n+once)]])+
      '<details><summary>Expense details</summary>'+pairs(x.costs.map(c=>[c.name+' · '+c.unit,money(c.cents)]))+'</details>')
  }
  function report(x){
    const f=facts(x)
    return box('Lifestyle coverage · '+f.coverage,note(x.scenario)+pairs([['Assets',money(f.assets)],['Liabilities',money(f.debts)],['Net worth',money(f.net)],['Annual lifestyle cost',money(f.cost)],['Annual independent income',money(f.income)],[f.gap<0?'Annual surplus':'Annual gap',money(Math.abs(f.gap))]])+
      (x.milestone?note('Milestone · '+x.milestone):'')+
      '<details><summary>Snapshot details</summary>'+Object.keys(balances).map(k=>'<h4>'+headings[k]+'</h4>'+pairs(x[k].map(c=>[c.name+(c.unit?' · '+c.unit:''),money(c.cents)]))).join('')+'</details>')
  }
  function show(x){
    if(questions[x.kind])return reflectionReport(x)
    if(plans[x.kind])return planReport(x)
    return x.kind==='snapshot'?report(x):x.kind==='lifestyle'?costs(x):Object.entries(prompts).map(([k,t])=>x[k]?box(t,'<p>'+esc(x[k])+'</p>'):'').join('')
  }
  function trend(rows){
    if(rows.length<2)return ''
    const points=rows.slice().reverse().map(x=>[x.date,facts(x).net])
    const max=Math.max(1,...points.map(([,n])=>Math.abs(n)))
    return box('Net worth over time',points.map(([date,n])=>note(date+' · '+money(n))+'<div class="fi-track"><i style="width:'+Math.abs(n)/max*50+'%;'+(n<0?'right:50%;background:#bc704e':'left:50%')+'"></i></div>').join(''))
  }
  function section(){
    const k=id,rows=list(k),visible=privacy.open
    cover(names[k],'Financial Freedom')
    if(k==='live')return wrap(row(button('fiSample','Fictional example',k)+button('fiReveal',visible?'Hide private figures':'Reveal private figures','',true))+note(daily())+(visible?board():note('Private figures hidden. Review your latest snapshot, owner hours, linked dreams and milestones here.')))
    const formula=k==='money'?'Reflect on money beliefs and financial lessons. Link decisions, lessons and your life story privately.':k==='lifeReview'?(state.financePeriod?.label||'Monthly, quarterly or yearly')+' · Reflect on time, trade-offs and what enough means to you.':plans[k]?.help || (k==='snapshot'?'Net worth = assets − liabilities. Annual gap = recurring cost − independent income. Coverage = independent income ÷ recurring cost × 100. A negative gap is a surplus. No coverage ratio is shown for zero cost.':
      k==='lifestyle'?'Annual recurring cost = monthly expenses × 12 + annual expenses. Divide by 12 for the monthly equivalent. One-time items are separate.':'Revisit your definition over time. Every revision keeps its original date and answers.')
    const draftsHere=Object.entries(drafts).filter(([key,d])=>key.startsWith('finance:')&&d.fields.kind===k)
    const role=k==='owner'?box('My Business Independence',note('Plan responsibilities, handoffs and time away in My Future Life. Reuse the plan here to explore changes in hours and income.')+
      button('lsFuturePage','Open business plans','independence')):''
    return wrap(role+row(button('fiSample','Fictional example',k)+button('fiConsent',verbs[k],k,true))+
      note(formula)+(k==='owner'?tracker():'')+(k==='snapshot'?note('Missing asset, debt and income lines count as zero. This is a snapshot, not a forecast.'):'')+box(visible?'Private records':'Private records hidden',row(button('fiReveal',visible?'Hide private records':'Reveal private records'))+
      (visible?draftsHere.map(([key])=>button('fiResume','Continue local draft',key.slice(8))).join('')+
        (rows.length?note('Most recent first'):'No saved records yet.'):'') )+
      (visible?(k==='scenario'&&rows.length>1?box('Compare annual gaps including active work',note('Negative amounts are surpluses.')+pairs(rows.map(x=>[x.title+' · '+x.date,money(x.living-x.earned-x.business-x.other)]))):'')+(k==='snapshot'?trend(rows):k==='lifestyle'&&rows.length>1?box('Compare recurring annual costs',pairs(rows.map(x=>[x.title+' · '+x.date,money(annual(x))]))):'')+rows.map(x=>'<section class="fi-record"><strong>'+esc(x.date)+'</strong>'+show(x)+
        row(button('fiCopy',questions[k]?'Revisit reflection':plans[k]?'Copy or revise plan':k==='definition'?'Revise definition':k==='snapshot'?'New snapshot from this':'Copy or revise lifestyle',x.id))+'</section>').join(''):''))
  }
  function sample(){
    cover(names[id],'Fictional example · No saved changes')
    return wrap(note('Illustrative figures and answers only.')+(id==='live'?board(true):show(preview[id]||samples[id]||{...examples[id],kind:id})))
  }
  function consent(){
    cover(verbs[id],names[id])
    const source=id==='owner'&&independence(state.independence)
    return wrap(box('Before you begin',(source?note('Link “'+source.title+'” and fill the name and desired hours. You can review them before saving.'):'')+note(policy)+note(storage)+note(protection)+row(button('fiBegin','Continue to private entry',id,true)+button('back','Cancel'))))
  }
  const blank=name=>({name,amount:'',unit:'Annual'})
  function line(k,x,i){
    const pre=k+'_'+i+'_'
    const units=['Monthly','Annual',...(k==='costs'?['One-time']:[])]
    return '<div class="fi-line">'+field(pre+'name','Category',x.name)+field(pre+'amount','USD',x.amount,'cash')+
      (k==='income'||k==='costs'?pick(pre+'unit','Frequency',x.unit,units.map(u=>[u,u])):'')+'</div>'
  }
  const table=(k,x)=>'<div id="fi-'+k+'">'+x[k].map((c,i)=>line(k,c,i)).join('')+'</div>'+button('fiAdd','Add category',k)
  function editor(){
    const x=state.work,k=x.kind
    cover(verbs[k],'Private entry · '+names[k])
    const save=button('fiSave','Save dated record','',true)
    return wrap('<div class="le-form" id="fi-fields">'+row(save+button('fiDiscard','Discard draft'))+'<p role="status" id="fi-status"></p>'+note(policy)+
      field('date','As of',x.date,'date')+(questions[k]?reflectionFields(x):plans[k]?planFields(x):k==='definition'?Object.entries(prompts).map(([key,t])=>field(key,t,x[key],'long')).join(''):
      k==='lifestyle'?note('For example, essential, comfortable, preferred or dream lifestyle.')+field('title','Lifestyle name',x.title)+field('stage','Life stage',x.stage)+note('Rename any category. Leave unused amounts blank.')+table('costs',x):
      pick('source','Lifestyle cost',x.source,[['','Enter annual cost manually'],...list('lifestyle').map(l=>[l.id,l.title+' · '+l.date+' · '+money(annual(l))])])+
      field('manual','Annual cost in USD if entered manually',x.manual,'cash')+note('A linked lifestyle uses its recurring annual cost. Each snapshot keeps the cost used at the time.')+
      note('Enter full property values and outstanding mortgages separately. Do not also add equity. Record income once, excluding transfers and withdrawals of principal. Use net distributions only, without duplicating rental or investment income.')+
      Object.keys(balances).map(key=>'<h3>'+headings[key]+'</h3>'+table(key,x)).join('')+field('milestone','Optional milestone',x.milestone))+
      note('Saving adds a dated record to your synced journal data.')+save+'</div>')
  }
  const root=()=>document.getElementById('fi-fields')
  function read(){
    const x=state.work
    for(const el of root().querySelectorAll('[name]')){
      const [key,i,prop]=el.name.split('_')
      if(prop)x[key][i][prop]=el.value.trim()
      else x[key]=el.value.trim()
    }
  }
  function input(){
    read()
    state.confirm=false
    root().querySelector('[data-do=fiDiscard]').textContent='Discard draft'
    drafts['finance:'+id]={id,areas:[],originalAreas:[],fields:state.work}
    const el=root().querySelector('#fi-status')
    persistDrafts().then(ok=>el.textContent=ok?'Draft saved locally.':'Draft unavailable. Save before leaving.')
  }
  function cents(value){
    if(!/^\d{1,11}(\.\d{1,2})?$/.test(value))throw Error('Use positive USD amounts or hours, or zero, with up to two decimal places and no commas.')
    return Math.round(Number(value)*100)
  }
  function prepare(){
    const x=JSON.parse(JSON.stringify(state.work))
    if(!Journal.validDate(x.date)||x.date>now)throw Error('Use a valid record date through today.')
    if(questions[x.kind]){
      if(!Object.keys(questions[x.kind]).some(k=>x[k])&&!priorities(x).length)throw Error('Answer a question or choose an experience.')
      if(x.kind==='lifeReview'){
        if(!periods.includes(x.period)||!Journal.validDate(x.anchor)||reviewPeriod(x.period,x.anchor).start>now)throw Error('Choose a current or past period.')
        if(new Set(priorities(x)).size!==priorities(x).length)throw Error('Choose distinct experiences.')
        x.anchor=reviewPeriod(x.period,x.anchor).start
      }
      return {...x,id,created:new Date().toISOString()}
    }
    const p=plans[x.kind]
    if(p){
      if(!x.title)throw Error('Name this plan.')
      if(x.dream&&!data.dreams?.[x.dream])throw Error('Choose an available dream.')
      if(x.source&&db[x.source]?.kind!=='lifestyle')throw Error('Choose an available lifestyle.')
      for(const key of Object.keys(p.fields)){
        x[key]=key==='living'&&x.source?annual(db[x.source]):cents(x[key]||'0')
      }
      if(x.kind==='owner'&&x.independence&&!independence(x.independence))throw Error('Select an available business plan or choose a standalone scenario.')
      if(x.kind==='owner'&&(x.hours>16800||x.target>16800))throw Error('Weekly hours cannot exceed 168.')
      return {...x,id,created:new Date().toISOString()}
    }
    if(x.kind==='definition'&&!Object.keys(prompts).some(k=>x[k]))throw Error('Answer at least one question.')
    for(const k of x.kind==='definition'?[]:x.kind==='lifestyle'?['costs']:Object.keys(balances)){
      const seen=new Set()
      x[k]=x[k].filter(c=>c.amount!=='').map(c=>{
        const name=c.name.trim().toLowerCase()
        if(!name||seen.has(name))throw Error('Use a distinct category name for each amount in a section.')
        seen.add(name)
        return {name:c.name,cents:cents(c.amount),unit:k==='income'||k==='costs'?c.unit:''}
      })
      if(!Number.isSafeInteger(sum(x[k]))||sum(x[k])>1000000000000000)throw Error('Total exceeds the supported range.')
    }
    if(x.kind==='lifestyle'&&(!x.title||!x.costs.length))throw Error('Enter a lifestyle name and at least one cost.')
    if(x.kind==='snapshot'){
      if(!x.assets.length&&!x.debts.length&&!x.income.length)throw Error('Enter a balance or independent income, even if zero.')
      const l=db[x.source]
      if(x.source&&!l)throw Error('Choose a current lifestyle or enter the cost manually.')
      x.cost=l?annual(l):cents(x.manual)
      x.scenario=l?l.title+' · '+l.date:'Manual annual cost'
      delete x.manual
    }
    return {...x,id,created:new Date().toISOString()}
  }
  function begin(k,old){
    const key=planId('finance'),x={kind:k,date:now}
    if(questions[k]){
      if(old)for(const n of [...Object.keys(questions[k]),'lesson','decision','legacy','priority1','priority2','priority3'])x[n]=old[n]||''
      if(k==='lifeReview'){
        const period=getState().financePeriod
        x.period=old?.period||period?.kind||'Monthly'
        x.anchor=old?.anchor||period?.start||now
      }
    }
    if(plans[k]){
      for(const n of ['title',...Object.keys(plans[k].notes)])x[n]=old?.[n]||''
      for(const n of Object.keys(plans[k].fields))x[n]=old?String(old[n]/100):''
      if(k==='scenario')Object.assign(x,{source:old?.source||'',idealLife:old?.idealLife||''})
      if(k==='funding')x.dream=old?.dream||''
      if(k==='owner'){
        x.independence=old?.independence||state.independence||''
        if(!old)applyRole(x,independence(x.independence))
      }
    }
    if(k==='definition'&&old)for(const name of Object.keys(prompts))x[name]=old[name]
    if(k==='lifestyle')Object.assign(x,{title:old?.title||'',stage:old?.stage||'',costs:categories.map(name=>({...blank(name),unit:'Monthly'}))})
    if(k==='snapshot'){
      Object.assign(x,{source:old?.source||'',manual:old&&!old.source?String(old.cost/100):''})
      for(const [group,labels] of Object.entries(balances))x[group]=labels.map(blank)
    }
    if(old)for(const group of ['costs',...Object.keys(balances)])if(old[group])x[group]=old[group].map(c=>({...c,amount:String(c.cents/100)}))
    change('fiEditor',key)
    getState().work=x
  }
  async function act(a,v){
    if(a==='fiOwnerFrom'){
      if(!independence(v))return notify('This plan is unavailable.')
      privacy.open=false
      change('fiSection','owner')
      change('fiConsent','owner')
      getState().independence=v
    }else if(a==='fiUseRole'){
      if(!privacy.open||state.view!=='fiEditor'||state.work.kind!=='owner')return
      read()
      const source=independence(state.work.independence)
      if(!source)return notify('Choose a business plan first.')
      applyRole(state.work,source)
      for(const key of ['title','target'])root().querySelector('[name='+key+']').value=state.work[key]
      input()
      return
    }else if(a==='fiPeriod'){
      const [kind,date]=v.split(':')
      privacy.open=false
      change('fiSection','lifeReview')
      getState().financePeriod=reviewPeriod(kind,date)
    }else if(a==='fiSecurity'||a==='fiToggle'){
      const result=await native({op:'financeAccess',mode:a==='fiSecurity'?'status':state.locked?'disable':'enable'})
      if(!result?.ok)return notify('Device authentication was not completed.')
      if(a==='fiSecurity')change(a)
      getState().locked=result.locked
      privacy.open=false
    }else if(a==='fiReveal'&&privacy.open)privacy.open=false
    else if(['fiReveal','fiBegin','fiResume','fiCopy','fiBoard'].includes(a)){
      if(!privacy.open){
        const result=await native({op:'financeAccess',mode:'open'})
        if(!result?.ok||state!==getState())return notify('Private records remain hidden.')
        privacy.open=true
      }
      if(a==='fiBoard')change('fiSection','live')
      if(a==='fiBegin'){undo();privacy.open=true;begin(v)}
      if(a==='fiCopy')begin(db[v].kind,db[v])
      if(a==='fiResume'){
        change('fiEditor',v)
        getState().work=JSON.parse(JSON.stringify(drafts['finance:'+v].fields))
      }
    }else if(a==='fiAdd'){
      const items=state.work[v]
      root().querySelector('#fi-'+v).insertAdjacentHTML('beforeend',line(v,blank(''),items.length))
      items.push(blank(''))
      return
    }else if(a==='fiSave'||a==='fiDiscard'){
      if(!privacy.open)return
      if(a==='fiSave'){
        read()
        let value
        try{value=prepare()}catch(e){const el=root().querySelector('#fi-status');el.textContent=e.message;el.scrollIntoView({block:'nearest'});return}
        if(!await savePlanEdit({type:'financialPlan',id,value}))return
      }else if(drafts['finance:'+id]&&!state.confirm){
        state.confirm=true
        root().querySelector('[data-do=fiDiscard]').textContent='Confirm discard'
        return
      }
      delete drafts['finance:'+id]
      if(!await persistDrafts())notify('Could not clear the local draft.')
      if(state===getState())undo()
      privacy.open=false
    }else{privacy.open=false;change(a,v)}
    render()
  }
  const page=()=>({fiHome:home,fiSection:section,fiEditor:editor,fiSample:sample,fiConsent:consent,fiSecurity:security})[state.view]()
  return {page,act,input,dashboardCard}
}
