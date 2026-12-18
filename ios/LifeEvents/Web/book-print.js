'use strict'
// Permissions belong to the book. Checkboxes, recipient and confirmation are
// temporary and are never restored from another export or device.
window.LifeBookPrint=function({state,getState,books,sample,sources,mediaGrid,esc,cover,control,select,field,view,row,note,prose,
  savePlanEdit,notify,change,render,stories}){
  const labels=['Private','Family','Selected people','Excluded']
  const formats={'Memoir':'6 × 9 in · Memoir','A4':'A4 · 210 × 297 mm','US Letter':'US Letter · 8.5 × 11 in','Square':'8 × 8 in · Photo book'}
  const audience=['Private','Family','Selected people']
  const $=s=>document.querySelector(s)
  const getBook=()=>state.ref?books[state.ref]:sample
  function flags(x){
    const text=[x.title,x.body,x.type,x.tags].join(' ')
    return [
      [x.type==='Journal'||x.journal,'Private journal'],
      [/health|medica|diagnos|doctor|therapy|hospital|健康|病|医生|药/i.test(text),'Health'],
      [/financ|money|salary|debt|loan|mortgage|bank|\$|财务|收入|钱|贷款/i.test(text),'Financial details'],
      [/relationship|conflict|divorce|argument|abuse|challenge|争吵|离婚|矛盾/i.test(text),'Relationships or difficult experiences'],
      [/letter|dear |亲爱的|书信/i.test(text),'Personal letter'],
      [x.location||/address|location|street|avenue|road|地址|地点|街道/i.test(text),'Location'],
      [x.people||/relationship|@|\d{3}[- .]\d{3}[- .]\d{4}/i.test(text),'Other people or contact details'],
      [x.photo,'Check faces, places and background details']
    ].filter(([yes])=>yes).map(([,label])=>label)
  }
  function rows(b,archive=state.archive){
    const out=[], map=sources(), events=new Map(stories.map(s=>[s.id,s]))
    function add(key,type,title,body,extra={}){
      const item={key,type,title,body:body||'',...extra}
      item.flags=flags(item)
      out.push(item)
    }
    add('cover','Front cover',b.title,b.subtitle)
    if(b.dedication) add('dedication','Opening','Dedication',b.dedication)
    if(b.intro) add('intro','Opening','Introduction',b.intro)
    for(const [n,c] of b.chapters.entries()){
      add('chapter:'+c.id,'Chapter',c.title||'Chapter '+(n+1),c.intro)
      for(const i of c.items){
        const s=map.get(i.key)
        if(!s){add(i.key,'Unavailable','Source unavailable','',{blocked:true});continue}
        const event=events.get(i.key.slice(i.key.indexOf(':')+1))
        const hints={people:event?.people.length||i.key.startsWith('relationship:'),journal:event?.journal,
          location:event?.raw.appleJournalLocations?.length,tags:[event?.raw.area,...(event?.raw.areas||[]),event?.raw.entryTags].join(' ')}
        add(i.key,s.type,s.title,[s.date,s.text].filter(Boolean).join('\n\n'),hints)
        for(const m of i.media){
          const path=m.path, video=/\.(mov|mp4)$/i.test(path)
          add(i.key+'|'+path,video?'Video · digital only':'Photo',video?'Video':'Photo',m.caption,
            {photo:path,blocked:(video&&!archive)||!s.media?.includes(path)})
        }
      }
    }
    return out
  }
  const policy=(x)=>state.rules[x.key]||{level:'Private',names:''}
  function eligible(x){
    const rule=policy(x)
    if(x.blocked||!labels.includes(rule.level)||rule.level==='Excluded') return false
    if(state.audience==='Private') return true
    if(state.audience==='Family') return rule.level==='Family'
    const who=state.who.trim().toLowerCase()
    return !!who&&rule.level==='Selected people'&&rule.names.split(/[,，\n]/).some(n=>n.trim().toLowerCase()===who)
  }
  function card(x,i){
    if(x.blocked) return '<article class="lc-box">'+note(x.type+' · Unavailable for this copy')+'</article>'
    const rule=policy(x)
    return '<article class="lc-box">'+note(x.type)+'<h3>'+esc(x.title)+'</h3>'+
      (x.photo?mediaGrid({appleResources:[x.photo]}):'')+prose(x.body)+
      (x.flags.length?'<p class="bp-flag">Review · '+esc(x.flags.join(' · '))+'</p>':'')+
      select('Permission','rule-'+i,rule.level,labels)+
      (rule.level==='Selected people'?field('Allowed names · separate with commas','names-'+i,rule.names):'')+
      '<label class="fw-choice"><input type="checkbox" name="pick-'+i+'" '+(state.chosen.has(i)?'checked ':'')+(eligible(x)?'':'disabled')+'>Include in this '+(state.archive?'archive':'PDF')+'</label></article>'
  }
  const chosen=()=>state.parts.filter((x,i)=>state.chosen.has(i)&&eligible(x))
  function status(){
    const count=chosen().length
    $('#bp-count').textContent=count+' selected'
    for(const [i,x] of state.parts.entries()){
      const el=$('[name="pick-'+i+'"]')
      if(!el) continue
      el.disabled=!eligible(x)
      if(el.disabled){el.checked=false;state.chosen.delete(i)}
    }
  }
  function reset(){
    state.chosen.clear()
    for(const el of document.querySelectorAll('#bp-form input[type=checkbox]')) el.checked=false
    status()
  }
  function input(el){
    const [key,n]=el.name.split('-'), i=Number(n), x=state.parts[i]
    if(key==='pick'){
      if(el.checked&&eligible(x)) state.chosen.add(i)
      else state.chosen.delete(i)
      return status()
    }
    if(key==='who'){state.who=el.value;return reset()}
    if(key==='names'){state.rules[x.key].names=el.value;state.dirty=true;return reset()}
    if(key==='audience'){state.audience=el.value;state.who=''}
    if(key==='rule'){state.rules[x.key]={level:el.value,names:''};state.dirty=true}
    state.chosen.clear()
    render(document.querySelector('#le-scroll').scrollTop)
  }
  function review(){
    cover(state.archive?'Digital Archive':'Privacy Review',state.ref?'Private by default':'Fictional sample · No saved changes')
    if(state.stale||!current()) return view(note('This book or a source changed. Return to My Bookshelf and review it again.'))
    return view('<div id="bp-form" class="le-form">'+
      note('Nothing is included automatically. Check every line and photo. Local keyword and record checks can miss sensitive details.')+
      select('Intended audience','audience',state.audience,audience)+
      (state.audience==='Selected people'?field('One intended reader','who',state.who):'')+
      (state.archive?note('Limit each archive to under 100 MB. Original files may contain GPS, faces, voices and hidden metadata. Anyone with this unencrypted ZIP can copy it. Review every file.'):'')+
      note('Private copies may include any permitted item. Family and named copies require matching permissions. Excluded items stay out. A saved copy can be forwarded by anyone who has it.')+
      row((state.ref?control('bpStore','Save permissions'):control('bpSample','Select sample pages'))+control('bpFormat',state.archive?'Review archive':'Print layouts','',true)+'<span id="bp-count">'+chosen().length+' selected</span>')+
      (state.dirty&&state.ref?note('Save permission changes before continuing. This clears your selection.'):'')+
      state.parts.map(card).join('')+row((state.ref?control('bpStore','Save permissions'):'')+control('bpFormat',state.archive?'Review archive':'Print layouts','',true))+'</div>')
  }
  function layout(){
    cover('Print Layouts','Choose the finished page size')
    return view('<div class="bk-pair">'+Object.entries(formats).map(([key,label])=>
      control('bpSize',label,key,state.format===key)).join('')+
      note('Portrait pages include front and back covers, contents, page numbers and space for binding. Photos keep their proportions. Videos stay in Life Compass.')+
      row(control('bpConfirm','Review PDF','',true)+control('back','Change selection')))
  }
  function summary(){
    cover(state.archive?'Archive Review':'PDF Review',state.archive?'Offline reading and preservation':formats[state.format])
    return view(note('For '+(state.audience==='Selected people'?state.who:state.audience)+' · '+state.selected.length+' selected items')+
      (state.archive?note('Includes searchable HTML, plain text, JSON, original selected files and SHA-256 checksums. No access controls after saving.'):note('Only the items below will be printed. A neutral cover is used when the book title is not selected.'))+
      state.selected.map(x=>'<article class="lc-box"><h3>'+esc(x.title)+'</h3>'+prose(x.body)+
        (x.photo?mediaGrid({appleResources:[x.photo]}):'')+note(x.flags.join(' · '))+'</article>').join('')+
      '<label class="fw-choice"><input id="bp-agree" type="checkbox">I reviewed this selection and approve this copy.</label>'+
      row(control('bpGenerate',state.archive?'Prepare archive':'Generate PDF','',true)+control('back',state.archive?'Change selection':'Back to layouts'))+
      note('Prepared locally. Saving requires a separate action. No message is sent.'))
  }
  function page(){
    if(state.view==='bkPrivacy') return review()
    if(!current()) {cover('Review required','');return view(note('The book changed. Return to My Bookshelf and start a new review.'))}
    return state.view==='bkLayout'?layout():summary()
  }
  function snapshot(b,parts){return JSON.stringify([b,parts])}
  function current(){
    const b=getBook()
    return !!b&&state.snapshot===snapshot(b,rows(b))
  }
  async function act(a,v){
    if(a==='bpStart'||a==='bpArchive'){
      const b=v?books[v]:sample
      if(!b) return
      const archive=a==='bpArchive', parts=rows(b,archive)
      change('bkPrivacy',v)
      Object.assign(getState(),{archive,parts,snapshot:snapshot(b,parts),rules:JSON.parse(JSON.stringify(b.permissions||{})),
        chosen:new Set(),who:'',audience:'Private'})
    } else if(!current()){
      state.stale=true
      render()
      return
    } else if(a==='bpSample'&&!state.ref){
      state.parts.forEach((x,i)=>{if(eligible(x))state.chosen.add(i)})
    } else if(a==='bpStore'){
      const b=books[state.ref]
      if(!b||!state.dirty) return notify('No permission changes to save.')
      const value={...b,permissions:state.rules}
      if(!await savePlanEdit({type:'book',id:b.id,before:b,value})) return
      state.rules=JSON.parse(JSON.stringify(value.permissions))
      state.snapshot=snapshot(value,state.parts)
      state.dirty=false
      state.chosen.clear()
      notify('Permissions saved. Select items for this copy.')
    } else if(a==='bpFormat'){
      if(state.dirty&&state.ref) return notify('Save your permission changes first.')
      const selected=chosen()
      if(!selected.some(x=>x.key!=='cover')) return notify('Select at least one page beyond the cover.')
      change(state.archive?'bkConfirm':'bkLayout',state.ref)
      Object.assign(getState(),{archive:state.archive,selected,snapshot:state.snapshot,format:'Memoir',who:state.who,audience:state.audience})
    } else if(a==='bpSize') state.format=v
    else if(a==='bpConfirm'){
      change('bkConfirm',state.ref)
      Object.assign(getState(),{selected:state.selected,snapshot:state.snapshot,format:state.format,who:state.who,audience:state.audience})
    } else if(a==='bpGenerate'){
      if(!$('#bp-agree')?.checked) return notify('Confirm the reviewed selection first.')
      const face=state.selected.find(x=>x.key==='cover')
      const payload={confirmed:true,format:state.format,title:face?.title||'Life Compass',subtitle:face?.body||'',
        parts:state.selected.filter(x=>x!==face).map(x=>({title:x.title,body:x.body,...(x.photo?{photo:x.photo.split('/').pop()}:{})}))}
      $('#bp-agree').checked=false
      const action=$('[data-do=bpGenerate]')
      action.disabled=true
      action.textContent='Preparing…'
      try{
        const result=await window.webkit.messageHandlers.journal.postMessage({op:state.archive?'bookArchive':'bookPDF',payload})
        if(result?.problem) notify(result.problem)
      } catch {notify('Could not prepare your copy. Check the selected files and try again.')}
      finally {action.disabled=false;action.textContent=state.archive?'Prepare archive':'Generate PDF'}
      return
    }
    render()
  }
  return {page,act,input}
}
