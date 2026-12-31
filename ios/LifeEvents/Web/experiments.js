'use strict'
// The three record types sync independently. Tracker rows only enter the rendered view.
window.LifeExperiments=function({reviewPeriod,adjacentReview,state,getState,data,stories,areas,now,planningSources,planId,esc,btn,link,cover,
  drafts,persistDrafts,change,undo,render,savePlanEdit,notify,browser,timeSnapshot,timeStats,timeBusy,timeFailure,duration}){
  const db=data.experiments||{}, id=state.ref
  const titles={xpHome:'My Life Experiments',xpCompare:'Before & After Comparison',xpJournal:'Experiment Journal & Observations'}
  const stages=['Idea','Preparing','Experimenting','Reviewing','Adopted','Adjusted','Released']
  const prompts={why:'Why do I want to try this?',hope:'What do I hope will happen?',change:'What will I do differently?',watch:'What will I observe?',obstacles:'What could get in the way?'}
  const questions={happened:'What happened?',worked:'What worked well?',hard:'What was difficult?',surprise:'What surprised me?',feeling:'How did I feel?',adjust:'What could I adjust?',learned:'What did I learn about myself?'}
  const dimensions=['Health','Happiness and peace of mind','Productivity','Relationships','Financial impact','Freedom and flexibility','Time for meaningful activities']
  const sample={id:'sample',title:'A meeting-free Wednesday',stage:'Experimenting',area:'Career',why:'Make space for focused work.',watch:'Health and time with family.',refs:[]}
  const sampleNote={date:'2026-01-14',happened:'A quiet morning for reading.',worked:'I left my calendar open.',adjust:'Move calls to Thursday.',refs:[]}
  const trials=Object.values(db).filter(x=>x.kind==='trial').sort((a,b)=>b.updated.localeCompare(a.updated))
  const trial=id==='sample'?sample:db[id]
  const button=(a,t,v='',on=false)=>btn(a,esc(t),on?'le-go':'le-ghost',v)
  const row=s=>'<div class="le-row">'+s+'</div>'
  const note=t=>'<p class="le-mini">'+esc(t)+'</p>'
  const box=(t,s)=>'<article class="lc-box"><h3>'+esc(t)+'</h3>'+s+'</article>'
  const wrap=s=>'<div class="le-length pg pv-page wb-page le-form xp-page">'+s+'</div>'
  const field=(k,t,v='',type='long')=>'<label class="le-field">'+esc(t)+(type==='long'?'<textarea rows="2" name="'+k+'">'+esc(v)+'</textarea>':'<input type="'+type+'" name="'+k+'" value="'+esc(v)+'">')+'</label>'
  const pick=(k,t,v,items)=>'<label class="le-field">'+esc(t)+'<select name="'+k+'">'+items.map(s=>'<option '+(s===v?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label>'
  const nav=k=>row(button('xpCompare',titles.xpCompare,k)+button('xpJournal',titles.xpJournal,k))
  const summary=x=>[x.stage,x.area,x.start,x.end&&'through '+x.end].filter(Boolean).join(' · ')
  const demo=()=>note('Fictional example · No saved changes')
  const books={
    discovery:['What Works for Me','discovery','What have I learned?'],
    practice:['Habits & Routines Worth Keeping','practice','What would I like to keep doing?'],
    milestone:['My Transformation Timeline','milestone','What changed in my life?']
  }
  const groups=['What works for me','What does not work for me','Continue','Stop','Try again','Conditions that help']
  const decisions=['Keep','Adjust','Pause','Release']
  const fields={
    discovery:{context:'When does this work best?',meaning:'What led me to this discovery?'},
    practice:{routine:'When and how will I practice?',reason:'Why is this worth keeping?',context:'What makes it easier?'},
    milestone:{previous:'How things used to be',different:'What is different now?',meaning:'Why does it matter?'},
    checkin:{meaning:'Does this still serve me?',next:'What will I change or keep?'}
  }
  const records=Object.values(db)
  const ordered=(a,b)=>a.date.localeCompare(b.date)||a.created.localeCompare(b.created)
  const historyFor=k=>records.filter(x=>x.kind==='checkin'&&x.parent===k).sort(ordered)
  const decision=x=>historyFor(x.id).at(-1)?.decision||'Keeping'
  const examples={
    discovery:{title:'Quiet mornings help me think',group:groups[0],context:'Before opening email, in a quiet room.',meaning:'I noticed this during my meeting-free mornings.'},
    practice:{title:'Morning reading',routine:'Read for 30 minutes after breakfast.',reason:'I carry the ideas into my day.',context:'Leave a book by the breakfast table.'},
    milestone:{title:'A different working week',previous:'Meetings filled every weekday.',different:'Wednesdays are open for learning and family.',meaning:'I can choose how to spend a full day.'}
  }
  const openRecord=x=>link('xpRecord',x.title,x.id)
  const related=k=>row(records.filter(x=>books[x.kind]&&x.refs.includes('experiment:'+k)).map(openRecord).join(''))
  function manual(){
    const kind=state.view==='xpWorks'?'discovery':state.view==='xpHabits'?'practice':'milestone'
    const [title,label]=books[kind],example=id==='example'
    cover(title,example?'Fictional example':kind==='milestone'?'Changes over time':'My personal operating manual')
    const items=records.filter(x=>x.kind===kind).sort(ordered).reverse()
    const head=example?demo():row(button('xpAdd','Add '+label,kind,true)+button(state.view,'Sample '+(kind==='milestone'?'transformation':label),'example'))
    if(kind==='milestone'){
      const events=example?[
        ['2024-01-10','Experiment','A meeting-free Wednesday'],
        ['2024-02-07','Discovery',examples.discovery.title],
        ['2024-03-06','Practice',examples.practice.title],
        ['2025-01-15','Milestone',examples.milestone.title]
      ]:records.filter(x=>books[x.kind]||x.kind==='checkin'||x.kind==='trial'&&x.start<=now)
        .map(x=>[x.start||x.date,x.kind==='trial'?'Experiment started':x.kind==='checkin'?'Practice review · '+x.decision:books[x.kind][1],
          x.kind==='checkin'?db[x.parent]?.title:x.title,x]).sort((a,b)=>a[0].localeCompare(b[0])||a[3].created.localeCompare(b[3].created))
      return wrap(head+note('Earliest first · Select an entry to revisit its sources.')+
        (events.length?'<div class="dr-path">'+events.map(([date,type,t,x])=>'<article><strong>'+esc(date)+' · '+esc(type)+'</strong>'+
          (x?link(x.kind==='trial'?'xpDetail':'xpRecord',t,x.parent||x.id):note(t))+
          (x?.kind==='milestone'?note(x.different||''):'')+'</article>').join('')+'</div>':note('Add a turning point or save an experiment, discovery or practice.'))+
        (example?answers({...examples.milestone,refs:[]},fields.milestone,new Map()):''))
    }
    if(example){
      const x=examples[kind]
      return wrap(head+box(x.title,note(x.group||'From a meeting-free morning'))+answers({...x,refs:[]},fields[kind],new Map())+
        (kind==='practice'?box('Practice review · Adjust',note('Read earlier on busy days.')):''))
    }
    if(kind==='discovery')return wrap(head+groups.map(g=>{
      const list=items.filter(x=>x.group===g)
      return list.length?box(g,list.map(openRecord).join('')):''
    }).join('')+(!items.length?box('Discover your patterns',note(groups.join(' · '))):''))
    return wrap(head+(items.map(x=>box(x.title,note(decision(x)+' · '+x.date)+note(x.routine||'')+
      row(link('xpRecord','View practice',x.id)+link('xpCheck','Review practice',x.id)))).join('')||
      note('Start with a practice you value or choose one from an experiment. Review it whenever your circumstances change.')))
  }
  function record(){
    const x=db[id]
    cover(x?.title||'Record unavailable',x?.date||'')
    if(!x||!books[x.kind])return wrap(note('Return to My Life Experiments.'))
    const reviews=historyFor(id),index=sources()
    return wrap(row(button('xpEdit','Edit '+books[x.kind][1],id)+
      (x.kind==='discovery'?button('xpKeep','Make a practice',id):x.kind==='practice'?button('xpCheck','Review practice',id):'')+
      (x.kind==='milestone'?'':button('xpMark','Add milestone',id)))+
      '<p class="le-mini">'+[esc(x.group||''),window.lifeAreaLabel(x.area||''),x.kind==='practice'?esc(decision(x)):''].filter(Boolean).join(' · ')+'</p>'+
      answers(x,fields[x.kind],index)+related(id)+reviews.map(r=>box(r.date+' · '+r.decision,answers(r,fields.checkin,index))).join(''))
  }
  const reviewTitle='Personal Transformation Review', boardTitle='Learning About Myself'
  const periods=['Monthly','Quarterly','Yearly']
  const promptsForReview={
    changed:'What have I changed about the way I live?',
    happier:'Which changes have made me happier?',
    learned:'What have I learned about myself?',
    assumptions:'Which assumptions turned out to be wrong?',
    habit:'What am I still doing out of habit?',
    released:'What have I gained by letting something go?',
    next:'What would I like to experiment with next?',
    becoming:'Am I becoming the person I want to be?'
  }
  const reviewId=p=>'transformation-'+p.kind+'-'+p.start
  function periodFor(key){
    const kind=key?.split('-')[1]
    return periods.includes(kind)?reviewPeriod(kind,key.slice(-10)):reviewPeriod('Monthly',now)
  }
  function transform(){
    const p=periodFor(id),key=reviewId(p),saved=db[key]
    cover(reviewTitle,p.label)
    const prev=adjacentReview(p,-1),next=adjacentReview(p,1)
    const controls=row(periods.map(kind=>button('xpPeriod',kind,reviewId(reviewPeriod(kind,p.start<=now&&now<=p.end?now:p.start)),kind===p.kind)).join(''))+
      row((prev?button('xpPeriod','Earlier',reviewId(reviewPeriod(p.kind,prev))):'')+
        '<strong>'+esc(p.label)+'</strong>'+(next&&next<=now?button('xpPeriod','Later',reviewId(reviewPeriod(p.kind,next))):''))
    const evidence=records.filter(x=>{
      if(x.kind==='trial')return x.start<=p.end&&(!x.end||x.end>=p.start)
      return x.date>=p.start&&x.date<=p.end
    }).sort((a,b)=>(a.start||a.date).localeCompare(b.start||b.date))
    const items=evidence.map(x=>{
      if(x.kind==='trial')return link('xpDetail','Experiment · '+x.title,x.id)
      if(x.kind==='observation')return link('xpObservation',x.date+' · '+(x.happened||x.learned||'Observation'),x.id)
      if(x.kind==='checkin')return link('xpRecord',x.date+' · '+x.decision+' · '+db[x.parent]?.title,x.parent)
      return books[x.kind]?openRecord(x):''
    }).join('')
    const history=records.filter(x=>x.kind==='transformation'&&x.id!==key).sort((a,b)=>b.id.slice(-10).localeCompare(a.id.slice(-10)))
    return wrap(controls+row(button('xpEdit',drafts['xp:'+key]?'Continue review':saved?'Edit review':'Write review',key,true)+button('xpBoard',boardTitle))+
      note('Choose any prompts. Your answers stay separate from your guided reflection.')+
      (items?'<details class="lc-box"><summary>Revisit this period</summary>'+items+'</details>':'')+
      Object.entries(promptsForReview).map(([k,q])=>box(q,saved?.[k]?'<p>'+esc(saved[k])+'</p>':'')).join('')+
      (history.length?box('Other saved reviews',history.map(x=>link('xpTransform',periodFor(x.id).label,x.id)).join('')):''))
  }
  function dashboard(full=false){
    const discoveries=records.filter(x=>x.kind==='discovery')
    const featured=discoveries.filter(x=>x.featured==='Yes').sort((a,b)=>a.id.localeCompare(b.id))
    const pick=featured.length?featured[Math.floor(Date.parse(now)/86400000)%featured.length]:null
    const practices=records.filter(x=>x.kind==='practice')
    const stats=[
      ['Active experiments',trials.filter(x=>x.stage==='Experimenting'&&(!x.end||x.end>=now)&&x.start<=now)],
      ['Ready to review',trials.filter(x=>x.stage==='Reviewing'||x.stage==='Experimenting'&&x.end&&x.end<now)],
      ['Personal discoveries',discoveries],
      ['Practices worth keeping',practices.filter(x=>!['Pause','Release'].includes(decision(x)))],
      ['Things I have released',[...trials.filter(x=>x.stage==='Released'),...practices.filter(x=>decision(x)==='Release')]]
    ]
    const idea=trials.find(x=>x.stage==='Idea')
    const last=records.filter(x=>x.kind==='transformation'&&x.next).sort((a,b)=>b.updated.localeCompare(a.updated))[0]
    const card=box('Something I have learned about myself',pick?openRecord(pick)+note(pick.context||''):
      note('Select “Feature on dashboard” when editing a discovery to include it in the daily rotation.'))
    const counts='<div class="dr-stats">'+stats.map(([name,list],i)=>btn('xpStats','<strong>'+list.length+'</strong>'+esc(name),'le-ghost xp-stat',String(i))).join('')+'</div>'
    const actions=row(button('xpTransform',reviewTitle)+button('xpHome',titles.xpHome))
    const next=box('Something to try next',last?link('xpTransform',last.next,last.id):idea?link('xpDetail',idea.title,idea.id):note('Save an experiment as an idea or name your next step in a review.'))
    if(!full)return '<section class="lc-box pv-summary">'+link('xpBoard',boardTitle)+counts+card+next+actions+'</section>'
    const group=stats[state.ref]
    cover(group?group[0]:boardTitle,group?boardTitle:'Experiments, discoveries and practices')
    if(group)return wrap(row(button('xpBoard',boardTitle))+(group[1].map(x=>x.kind==='trial'?link('xpDetail',x.title,x.id):openRecord(x)).join('')||note('No matching records yet.')))
    return wrap(actions+counts+card+next+row(button('xpWorks',books.discovery[0])+button('xpHabits',books.practice[0])+button('xpPath',books.milestone[0])))
  }
  function manualFields(x){
    const review=x.kind==='checkin'
    return (review?pick('decision','My decision',x.decision,decisions):field('title',books[x.kind][2],x.title,'text'))+
      field('date',review?'Review date':'Date',x.date,'date')+
      (review?'':pick('area','Life area',x.area,['',...window.orderLifeAreas(new Set([...areas,x.area].filter(Boolean)))]))+
      (x.kind==='discovery'?pick('group','Collection',x.group,groups)+pick('featured','Feature on dashboard',x.featured,['No','Yes']):'')+
      Object.entries(fields[x.kind]).map(([k,t])=>field(k,t,x[k])).join('')+
      '<h3>Optional connections</h3>'+note('Select sources to revisit. Linking does not edit a plan, commitment or memory.')+
      field('query','Find experiments, observations, decisions, lessons or plans','','search')+'<div id="xp-options">'+choices()+'</div>'
  }
  function sources(){
    const m=new Map()
    if(fields[state.work?.kind]||state.view==='xpRecord'){
      for(const x of records){
        if(x.id===id)continue
        const key='experiment:'+x.id
        if(x.kind==='trial')m.set(key,['xpDetail','Experiment · '+x.title,x.id])
        if(x.kind==='observation')m.set(key,['xpObservation','Observation · '+x.date+' · '+(x.happened||x.learned||db[x.parent]?.title||'').slice(0,80),x.id])
        if(x.kind==='compare')m.set(key,['xpCompare','Comparison · '+db[x.parent]?.title,x.parent])
        if(books[x.kind])m.set(key,['xpRecord',books[x.kind][1]+' · '+x.title,x.id])
      }
      m.set('ideal',['rhIdeal','My Ideal Week',''])
      m.set('meaning',['wbMeaning','Meaningful Time',''])
      m.set('weekly',['fwOpen','Weekly Focus','fwWeek:'+now])
      m.set('plans',['commitments','Personal Commitments',''])
      m.set('vision',['vision','Life Vision',''])
    }
    for(const [group,items] of Object.entries(planningSources()))for(const s of items)m.set(s.key,[s.action,group+' · '+s.title,s.ref])
    for(const x of Object.values(data.dreams||{}))m.set('dream:'+x.id,['drDetail','Dream · '+x.title,x.id])
    for(const s of stories)m.set('story:'+s.id,['read',s.date+' · '+(s.raw.decision?'Decision · ':'')+(s.lesson?'Lesson · ':'')+s.title+(s.raw.appleResources?.length?' · Media':''),s.id])
    for(const [key,x] of Object.entries(data.reflections||{}))if(typeof x==='string'&&x.trim())m.set('review:'+key,['xpReview','Reflection · '+key,key])
    return m
  }
  function answers(x,labels,index){
    return Object.entries(labels).map(([k,t])=>x[k]?box(t,'<p>'+esc(x[k])+'</p>'):'').join('')+
      row(x.refs.map(k=>index.has(k)?link(...index.get(k)):note('Linked source unavailable')).join(''))
  }
  function home(){
    cover(titles.xpHome,'Try a change at your own pace')
    return wrap(row(button('xpTransform',reviewTitle)+button('xpBoard',boardTitle))+row(button('xpNew','New experiment','',true)+button('xpDetail','Sample experiment','sample'))+nav('')+
      row(button('xpWorks',books.discovery[0])+button('xpHabits',books.practice[0])+button('xpPath',books.milestone[0]))+
      Object.entries(drafts).filter(([k])=>k.startsWith('xp:')).map(([k,d])=>link('xpEdit','Continue draft · '+(d.fields.title||d.fields.date||'Experiment'),k.slice(3))).join('')+
      (trials.map(x=>box(x.title,'<p class="le-mini">'+[esc(x.stage),window.lifeAreaLabel(x.area||''),esc(x.start),x.end?'through '+esc(x.end):''].filter(Boolean).join(' · ')+'</p>'+link('xpDetail','View experiment',x.id))).join('')||
      box('What would you like to try?',note('A walk after dinner, morning reading or a different work schedule. No ratings required.'))))
  }
  function detail(){
    cover(trial?.title||'Experiment unavailable',trial?summary(trial):'')
    return wrap(!trial?'':(id==='sample'?demo():button('xpEdit','Edit experiment',id,true))+nav(id)+(id==='sample'?'':row(button('xpLearn','Record discovery',id)+button('xpKeep','Make a practice',id)+button('xpMark','Add milestone',id))+related(id))+answers(trial,prompts,sources()))
  }
  const shift=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)
  function tracker(x){
    if(browser)return note('Read-only Time Tracker comparisons are available in the paired app.')
    const controls=timeBusy?note('Reading totals…'):row(button('ttLoad',timeSnapshot?'Refresh totals':'Read Time Tracker totals','',true)+(timeSnapshot?button('ttDisconnect','Disconnect'):''))
    let h=note('Read-only · Eastern time · Daily category totals stay in memory until disconnect or reload.')+controls+note(timeFailure)
    if(!timeSnapshot)return box('Time Tracker',h)
    const {through,from,asOf}=timeSnapshot
    const yesterday=shift(through,-1)
    const start=x?.start||shift(through,-7),end=x?.end&&x.end<through?x.end:yesterday
    h+=note('Snapshot · '+asOf)+(x?.start?'':note('Preview · Last seven complete days and the preceding week.'))
    if(end<start)return box('Time Tracker',h+note('No completed experiment days in this snapshot.'))
    const n=(Date.parse(end)-Date.parse(start))/86400000+1
    if(start<from||Date.parse(start)-86400000*n<Date.parse(from))return box('Time Tracker',h+note('Not enough coverage for two equal periods. Available from '+from+'.'))
    const prior={start:shift(start,-n),end:shift(start,-1)}
    const a=timeStats(prior), b=timeStats({start,end})
    const pair=(a,b)=>'<div class="xp-pair"><span>'+esc(a)+'</span><span>'+esc(b)+'</span></div>'
    const line=(label,a,b)=>'<div class="xp-line"><strong>'+esc(label)+'</strong>'+pair(duration(a||0),duration(b||0))+'</div>'
    return box('Time Tracker',h+pair('Before · '+prior.start+' – '+prior.end,(x?.start?'During':'Recent')+' · '+start+' – '+end)+
      line('Recorded time',a.total,b.total)+[...new Set([...a.byCategory.keys(),...b.byCategory.keys()])].map(k=>line(k??'Overlap',a.byCategory.get(k),b.byCategory.get(k))).join('')+
      note('Only recorded time is shown. Simultaneous categories count once under Overlap.'))
  }
  function section(){
    const compare=state.view==='xpCompare'
    cover(titles[state.view],trial?.title||titles.xpHome)
    if(!trial)return wrap(row(button(state.view,compare?'Sample comparison':'Sample journal','sample')+button('xpNew','New experiment'))+
      trials.map(x=>link(state.view,x.title,x.id)).join('')+(compare?tracker(null):note('Choose an experiment to record a dated observation or link an existing entry.')))
    const fictional=id==='sample'
    if(compare){
      const x=fictional?{before0:'Tired by lunch',after0:'More rested',before2:'Frequent interruptions',after2:'One quiet morning'}:db['compare-'+id]||{}
      return wrap((fictional?demo():button('xpEdit','Write comparison','compare-'+id,true))+
        dimensions.map((t,i)=>box(t,'<div class="xp-pair"><div>Before'+note(x['before'+i]||'—')+'</div><div>After'+note(x['after'+i]||'—')+'</div></div>')).join('')+
        (fictional?'':tracker(trial)))
    }
    const list=fictional?[sampleNote]:Object.values(db).filter(x=>x.kind==='observation'&&x.parent===id).sort((a,b)=>a.date.localeCompare(b.date)||a.created.localeCompare(b.created))
    const index=sources()
    return wrap((fictional?demo():button('xpNote','Add observation',id,true))+note('Earliest first')+
      list.map(x=>box(x.date,answers(x,questions,index)+(fictional?'':row(link('xpEdit','Edit observation',x.id)+link('xpLearn','Record discovery',x.id))+related(x.id)))).join(''))
  }
  function choices(q=''){
    const index=sources(), selected=state.work.refs
    const option=(k,on)=>'<label class="fw-choice"><input type="checkbox" name="xpLink" value="'+esc(k)+'" '+(on?'checked':'')+'>'+esc(index.get(k)?.[1]||'Unavailable link')+'</label>'
    const matches=[...index].filter(([k,v])=>!selected.includes(k)&&v[1].toLowerCase().includes(q.trim().toLowerCase()))
    return selected.map(k=>option(k,true)).join('')+matches.slice(0,state.limit||15).map(([k])=>option(k,false)).join('')+
      (matches.length>(state.limit||15)?button('xpMore','More links'):'')
  }
  function editor(){
    const x=state.work, obs=x.kind==='observation',compare=x.kind==='compare'
    cover(x.kind==='transformation'?reviewTitle:fields[x.kind]?(books[x.kind]?.[0]||'Review practice'):compare?titles.xpCompare:obs?'Observation':state.base?'Edit experiment':'New experiment',x.kind==='transformation'?periodFor(x.id).label:db[x.parent]?.title||titles.xpHome)
    const save=button('xpSave','Save','',true)
    return wrap('<div class="le-form" id="xp-fields">'+row(save+button('xpDiscard','Discard draft'))+'<p role="status" id="xp-status"></p>'+
      (x.kind==='transformation'?note('All prompts are optional. Save at least one answer.')+Object.entries(promptsForReview).map(([k,t])=>field(k,t,x[k])).join(''):fields[x.kind]?manualFields(x):compare?dimensions.map((t,i)=>box(t,'<div class="xp-pair">'+field('before'+i,'Before',x['before'+i])+field('after'+i,'After',x['after'+i])+'</div>')).join(''):
      (obs?field('date','Observation date',x.date,'date'):
        field('title','What would I like to try?',x.title,'text')+pick('stage','Stage',x.stage,stages)+pick('area','Life area',x.area,['',...window.orderLifeAreas(new Set([...areas,x.area].filter(Boolean)))])+
        '<div class="bk-pair">'+field('start','Start date',x.start,'date')+field('end','End date (optional)',x.end,'date')+'</div>')+
      Object.entries(obs?questions:prompts).map(([k,t])=>field(k,t,x[k])).join('')+
      '<h3>Optional links</h3>'+note('Find goals, values, commitments, dreams, reflections or dated entries. Photos stay with the original entry.')+
      field('query','Search links','','search')+'<div id="xp-options">'+choices()+'</div>')+save+'</div>')
  }
  const root=()=>document.getElementById('xp-fields')
  function read(){
    const x=state.work,refs=new Set(x.refs)
    for(const el of root().querySelectorAll('[name]')){
      if(el.name==='xpLink')el.checked?refs.add(el.value):refs.delete(el.value)
      else if(el.name!=='query')x[el.name]=el.value.trim()
    }
    x.refs=[...refs]
  }
  function options(){root().querySelector('#xp-options').innerHTML=choices(root().querySelector('[name=query]').value)}
  function input(el){
    if(el.name==='query'){state.limit=15;return options()}
    read()
    state.confirm=false
    root().querySelector('[data-do=xpDiscard]').textContent='Discard draft'
    drafts['xp:'+id]={id,areas:[],originalAreas:[],fields:state.work,base:state.base}
    const status=root().querySelector('#xp-status')
    persistDrafts().then(ok=>status.textContent=ok?'Draft saved locally.':'Draft unavailable. Save before leaving.')
  }
  async function act(a,v,prepare){
    if(a==='xpPeriod'){state.ref=v;return render()}
    if(a==='xpMore'){state.limit=(state.limit||15)+15;return options()}
    const adding={xpLearn:'discovery',xpKeep:'practice',xpMark:'milestone',xpCheck:'checkin',xpAdd:v}[a]
    if(adding||['xpNew','xpNote','xpEdit'].includes(a)){
      const key=adding?planId(adding):a==='xpNew'?planId('trial'):a==='xpNote'?planId('observation'):v
      const draft=drafts['xp:'+key],base=draft?draft.base:db[key]||null
      const kind=key.split('-')[0]
      change('xpEditor',key)
      const next=getState()
      next.base=base
      next.work=JSON.parse(JSON.stringify(draft?.fields||base||{id:key,kind,refs:[],created:new Date().toISOString(),
        ...(kind==='transformation'?{title:periodFor(key).label}:fields[kind]?{date:now,...(kind==='checkin'?{parent:v}:adding&&a!=='xpAdd'?{refs:['experiment:'+v],area:db[v]?.area||''}:{})}:kind==='trial'?{stage:'Idea',start:now}:kind==='compare'?{parent:key.slice(8)}:{parent:v,date:now})}))
    }else if(a==='xpSave'||a==='xpDiscard'){
      const x=state.work
      if(a==='xpSave'){
        read()
        const fail=t=>{const el=root().querySelector('#xp-status');el.textContent=t;el.scrollIntoView({block:'nearest'})}
        if(x.kind==='transformation'&&!Object.keys(promptsForReview).some(k=>x[k]))return fail('Write at least one answer before saving.')
        if(fields[x.kind]&&(!Journal.validDate(x.date)||x.date>now||(x.kind!=='checkin'&&!x.title)))return fail('Use a date through today and give your entry a title.')
        if(x.kind==='checkin'&&!x.meaning&&!x.next)return fail('Add a review note or next step.')
        if(x.kind==='trial'&&(!x.title||!Journal.validDate(x.start)||x.end&&(!Journal.validDate(x.end)||x.end<x.start)))return fail('Enter a title and a start date. The end cannot precede the start.')
        if(x.kind==='observation'&&(!Journal.validDate(x.date)||x.date>now||(!x.refs.length&&!Object.keys(questions).some(k=>x[k]))))return fail('Choose a date through today and add an observation or link.')
        if(x.kind==='compare'&&!dimensions.some((_,i)=>x['before'+i]||x['after'+i]))return fail('Add at least one observation.')
        const operation={type:'experiment',id,before:state.base,value:{...x,updated:now}}
        if(prepare)return prepare(operation)
        if(!await savePlanEdit(operation))return
      }else if(drafts['xp:'+id]&&!state.confirm){
        state.confirm=true
        root().querySelector('[data-do=xpDiscard]').textContent='Confirm discard'
        return
      }
      delete drafts['xp:'+id]
      if(!await persistDrafts())notify('Could not clear local draft.')
      undo()
      const view=x.kind==='transformation'?'xpTransform':fields[x.kind]?'xpRecord':x.kind==='trial'?'xpDetail':x.kind==='compare'?'xpCompare':'xpJournal', ref=x.parent||id
      if(a==='xpSave'&&view==='xpTransform'&&getState().view===view)getState().ref=id
      else if(a==='xpSave'&&(getState().view!==view||getState().ref!==ref))change(view,ref)
    }else change(a,v)
    render()
  }
  function reflection(){cover('Linked reflection',id);return wrap(note(data.reflections?.[id]||'Reflection unavailable'))}
  function observation(){
    const x=db[id]
    cover('Observation',x?.date||'')
    return wrap(x?answers(x,questions,sources())+link('xpJournal','Original experiment journal',x.parent):note('Observation unavailable'))
  }
  const page=()=>({xpTransform:transform,xpBoard:()=>dashboard(true),xpStats:()=>dashboard(true),xpWorks:manual,xpHabits:manual,xpPath:manual,xpRecord:record,xpObservation:observation,xpHome:home,xpCompare:section,xpJournal:section,xpDetail:detail,xpReview:reflection,xpEditor:editor})[state.view]()
  return {page,act,input,dashboard}
}
