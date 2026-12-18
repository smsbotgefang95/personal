'use strict'
// Device-only data never becomes part of the journal replica or its draft map.
window.LifeHealth=function({state,current,session,native,now,esc,btn,cover,change,undo,render,notify,stories,data,wellLabels}){
  const names={vision:'My Vision of Healthy Aging',metrics:'My Health & Longevity Dashboard',history:'My Health Timeline & Medical History'}
  const verbs={vision:'Write a vision',metrics:'Record a measurement',history:'Add a health event'}
  const intro={
    vision:'Imagine your everyday life at an age you choose. Save dated revisions and connect them to Life Vision & Goals.',
    metrics:'Compare your own measurements over months and years. Units stay separate. No medical interpretation or automatic targets.',
    history:'Keep dated events, questions and links to memories. Attach a photo or PDF after saving an event.'
  }
  const prompts={ability:'What would I like to be physically capable of?',enjoy:'Which activities do I want to keep enjoying?',travel:'How long would I like to travel independently?',independence:'What physical and mental independence matters to me?',regret:'Which regrets would I like to avoid?',today:'What would I change today for my future self?'}
  const categories=['Examination','Laboratory result','Diagnosis','Treatment','Surgery','Injury or recovery','Medication','Supplement','Allergy or reaction','Vaccination','Family history','Physical or mental health change','Question for my doctor','Other']
  const measures=['Weight','Waist circumference','Body fat','Blood pressure · systolic','Blood pressure · diastolic','Resting heart rate','Blood glucose','HbA1c','Total cholesterol','HDL','LDL','Triglycerides','Steps','Walking distance','Exercise duration','Strength','Balance','Mobility','Sleep duration','Sleep quality','Stress','Emotional well-being','Other']
  const sample={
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
  const show=(items,demo=false)=>({vision:visions,metrics,history:timeline})[k](items,demo)
  function section(){
    cover(names[k],'Healthy aging')
    const draft=db?.['draft:'+k]
    const rows=db?Object.values(db).filter(x=>x.kind===k&&x.id).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created)):[]
    return wrap(row(b('haExample','Fictional example',k)+b('haReveal',db?'Hide health records':'Reveal health records','',true))+
      note(intro[k])+(db?row(b('haNew',draft?'Resume encrypted draft':verbs[k],'',true))+(rows.length?'':note('No saved records on this device.'))+
      (k==='history'?note('Attachments up to 12 MB. The original file stays where you selected it.'):'')+show(rows):box('Private records hidden',note(privacy))))
  }
  function example(){
    cover(names[k],'Fictional example · No saved changes')
    return wrap(note('Illustrative only. No personal data used.')+show(sample[k],true))
  }
  function editor(){
    const x=session.work
    cover(verbs[k],'On this device')
    const field=(key,title,type='text')=>'<label class="le-field">'+esc(title)+(type==='long'?'<textarea name="'+key+'" rows="3">'+esc(x[key]||'')+'</textarea>':'<input name="'+key+'" type="'+type+'" value="'+esc(x[key]||'')+'">')+'</label>'
    const pick=(key,title,choices)=>'<label class="le-field">'+esc(title)+'<select name="'+key+'">'+choices.map(c=>{
      const [v,t]=Array.isArray(c)?c:[c,c]
      return '<option value="'+esc(v)+'" '+(x[key]===v?'selected':'')+'>'+esc(t)+'</option>'
    }).join('')+'</select></label>'
    const save=b('haSave','Save on this device','',true)
    let fields=field('date',k==='history'?'Event or appointment date':'Record date','date')
    if(k==='vision')fields+=field('age','Age to imagine · e.g. 60, 70, 80 or 90')+pick('goal','Life Vision & Goals',[['','No link'],...Object.entries(data.goals||{}).filter(([id])=>id.startsWith('goal-')).map(([id,g])=>[id,g.title])])+Object.entries(prompts).map(([key,t])=>field(key,t,'long')).join('')
    if(k==='metrics')fields+=pick('measure','Measurement',measures)+field('custom','Name if Other')+field('amount','Numeric value')+field('unit','Unit · e.g. kg, lb, mmHg, hours or steps')+field('note','Notes and context','long')
    if(k==='history')fields+=pick('category','Event type',categories)+field('title','Title')+field('note','Observations, results or details','long')+field('question','Questions or next steps','long')+pick('memory','Existing memory',[['','No link'],...stories.map(s=>[s.id,s.date+' · '+s.title])])
    return wrap('<div class="le-form" id="ha-fields" autocomplete="off" spellcheck="false">'+row(save+b('haDiscard','Discard draft'))+'<p role="status" id="ha-status"></p>'+fields+note(privacy)+save+'</div>')
  }
  function collect(){
    const x={kind:k}
    for(const el of document.querySelectorAll('#ha-fields [name]'))x[el.name]=el.value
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
      if(a==='haSecurity'||a==='haToggle'){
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
        session.work=draft||{...(a==='haRevise'?db[v]:{}),date:now,kind:k}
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
  return {act,input,page:()=>({haHome:home,haSecurity:security,haSection:section,haExample:example,haEditor:editor})[state.view]()}
}
