'use strict'
// Native views only. Independent dated records preserve prior assumptions.
// Amounts are integer USD cents. No financial values go into events or books.
window.LifeFreedom=function({state,getState,data,now,planId,esc,btn,link,cover,native,drafts,persistDrafts,change,undo,render,savePlanEdit,notify,privacy,timeBusy,timeSnapshot,timeStats,timeFailure,duration}){
  const names={owner:'Business Owner Freedom',scenario:'Financial What-If Scenarios',funding:'Funding My Life Dreams',definition:'My Definition of Financial Freedom',lifestyle:'My Ideal Lifestyle & Cost of Living',snapshot:'My Financial Independence Dashboard'}
  const verbs={owner:'Plan my role',scenario:'Create a scenario',funding:'Plan funding',definition:'Write a definition',lifestyle:'Create a lifestyle',snapshot:'Record a snapshot'}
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
      notes:{role:'What still depends on me?',delegate:'What could I delegate, automate or stop?',keep:'What would I keep doing?',absence:'What would break if I left for 90 days?',next:'Next step and who can take it'}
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
  function planReport(x){
    const dream=x.dream&&data.dreams?.[x.dream]
    return box(x.title,(dream?note('Linked dream · '+dream.title)+button('drDetail','View dream',x.dream):x.dream?note('Linked dream unavailable'):'')+
      (x.source?note('Lifestyle · '+(db[x.source]?.title||'Saved cost')):'')+pairs(metrics(x))+
      Object.entries(plans[x.kind].notes).map(([k,t])=>x[k]?note(t+' — '+x[k]):'').join(''))
  }
  function planFields(x){
    const p=plans[x.kind]
    let h=field('title','Plan name',x.title)+note(p.help)
    if(x.kind==='funding')h+=pick('dream','Bucket list',x.dream,[['','Standalone plan'],...Object.values(data.dreams||{}).map(d=>[d.id,d.title])])
    if(x.kind==='scenario')h+=pick('source','Recurring cost',x.source,[['','Enter manually'],...list('lifestyle').map(l=>[l.id,l.title+' · '+l.date+' · '+money(annual(l))])])+note('A linked lifestyle replaces the manual cost. Include one-time costs only below.')
    return h+note('Blank amounts count as zero. Money is in USD.')+Object.entries(p.fields).map(([k,t])=>field(k,t,x[k],'cash')).join('')+
      Object.entries(p.notes).map(([k,t])=>field(k,t,x[k],'long')).join('')
  }
  function tracker(){
    const controls=timeBusy?note('Reading totals…'):row(button('ttLoad',timeSnapshot?'Refresh totals':'Read Time Tracker totals')+(timeSnapshot?button('ttDisconnect','Disconnect'):''))
    let h=controls+note('Read-only · Last 28 calendar days through the latest available date. Uses Where My Time Goes mappings. Totals stay in memory.')+(timeFailure?note(timeFailure):'')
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
    const formula=plans[k]?.help || (k==='snapshot'?'Net worth = assets − liabilities. Annual gap = recurring cost − independent income. Coverage = independent income ÷ recurring cost × 100. A negative gap is a surplus. No coverage ratio is shown for zero cost.':
      k==='lifestyle'?'Annual recurring cost = monthly expenses × 12 + annual expenses. Divide by 12 for the monthly equivalent. One-time items are separate.':'Revisit your definition over time. Every revision keeps its original date and answers.')
    const draftsHere=Object.entries(drafts).filter(([key,d])=>key.startsWith('finance:')&&d.fields.kind===k)
    return wrap(row(button('fiSample','Fictional example',k)+button('fiConsent',verbs[k],k,true))+
      note(formula)+(k==='owner'?tracker():'')+(k==='snapshot'?note('Missing asset, debt and income lines count as zero. This is a snapshot, not a forecast.'):'')+box(visible?'Private records':'Private records hidden',row(button('fiReveal',visible?'Hide private records':'Reveal private records'))+
      (visible?draftsHere.map(([key])=>button('fiResume','Continue local draft',key.slice(8))).join('')+
        (rows.length?note('Most recent first'):'No saved records yet.'):'') )+
      (visible?(k==='scenario'&&rows.length>1?box('Compare annual gaps including active work',note('Negative amounts are surpluses.')+pairs(rows.map(x=>[x.title+' · '+x.date,money(x.living-x.earned-x.business-x.other)]))):'')+(k==='snapshot'?trend(rows):k==='lifestyle'&&rows.length>1?box('Compare recurring annual costs',pairs(rows.map(x=>[x.title+' · '+x.date,money(annual(x))]))):'')+rows.map(x=>'<section class="fi-record"><strong>'+esc(x.date)+'</strong>'+show(x)+
        row(button('fiCopy',plans[k]?'Copy or revise plan':k==='definition'?'Revise definition':k==='snapshot'?'New snapshot from this':'Copy or revise lifestyle',x.id))+'</section>').join(''):''))
  }
  function sample(){
    cover(names[id],'Fictional example · No saved changes')
    return wrap(note('Illustrative figures and answers only.')+show(samples[id]||{...examples[id],kind:id}))
  }
  function consent(){
    cover(verbs[id],names[id])
    return wrap(box('Before you begin',note(policy)+note(storage)+note(protection)+row(button('fiBegin','Continue to private entry',id,true)+button('back','Cancel'))))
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
      field('date','As of',x.date,'date')+(plans[k]?planFields(x):k==='definition'?Object.entries(prompts).map(([key,t])=>field(key,t,x[key],'long')).join(''):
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
    const p=plans[x.kind]
    if(p){
      if(!x.title)throw Error('Name this plan.')
      if(x.dream&&!data.dreams?.[x.dream])throw Error('Choose an available dream.')
      if(x.source&&db[x.source]?.kind!=='lifestyle')throw Error('Choose an available lifestyle.')
      for(const key of Object.keys(p.fields)){
        x[key]=key==='living'&&x.source?annual(db[x.source]):cents(x[key]||'0')
      }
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
    if(plans[k]){
      for(const n of ['title',...Object.keys(plans[k].notes)])x[n]=old?.[n]||''
      for(const n of Object.keys(plans[k].fields))x[n]=old?String(old[n]/100):''
      if(k==='scenario')x.source=old?.source||''
      if(k==='funding')x.dream=old?.dream||''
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
    if(a==='fiSecurity'||a==='fiToggle'){
      const result=await native({op:'financeAccess',mode:a==='fiSecurity'?'status':state.locked?'disable':'enable'})
      if(!result?.ok)return notify('Device authentication was not completed.')
      if(a==='fiSecurity')change(a)
      getState().locked=result.locked
      privacy.open=false
    }else if(a==='fiReveal'&&privacy.open)privacy.open=false
    else if(['fiReveal','fiBegin','fiResume','fiCopy'].includes(a)){
      if(!privacy.open){
        const result=await native({op:'financeAccess',mode:'open'})
        if(!result?.ok||state!==getState())return notify('Private records remain hidden.')
        privacy.open=true
      }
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
  return {page,act,input}
}
