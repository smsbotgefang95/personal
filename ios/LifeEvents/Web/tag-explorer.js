'use strict'

// Only the visible journal projection and view helpers enter this component.
// Its filters live with the navigation state, never in the journal replica.
function createTagExplorer({btn, esc, compact, cover, resultPeople, resultPaths, areaBadge, relationshipsFor = ()=>[]}) {
  const groups = [
    {title:'Tags', empty:'Untagged', prefix:'#'},
    {title:'Life areas', empty:'No life area', prefix:''},
    {title:'People', empty:'No people linked', prefix:''},
    {title:'Relationships', empty:'No relationship assigned', prefix:''}
  ]
  const limit = 20
  const fold = text => text.normalize('NFC').toLowerCase()
  let current, rows, labels
  function index(stories,areas) {
    if (current===stories) return
    labels = groups.map(()=>new Map())
    rows = stories.filter(x=>x.journal).map(x=>{
      const values = [x.filterTags || x.entryTags,x.tags.map(i=>areas[i]),x.people,x.people.flatMap(relationshipsFor)].map((names,i)=>{
        if (!names.length) {
          labels[i].set('',groups[i].empty)
          return new Set([''])
        }
        return new Set(names.map(name=>{
          const id = i===0 || i===3 ? fold(name) : name
          if (!labels[i].has(id)) labels[i].set(id,groups[i].prefix+name)
          return id
        }))
      })
      return {x,values}
    })
    current = stories
  }
  function initial() {
    return {active:0, selected:groups.map(()=>new Map()), any:groups.map(()=>false), query:'', count:limit, oldest:false}
  }
  function matches(view,row,i) {
    const keys = [...view.selected[i].keys()]
    if (!keys.length) return true
    const has = id=>row.values[i].has(id)
    return view.any[i] ? keys.some(has) : keys.every(has)
  }
  const pressed = value=>'aria-pressed="'+value+'"'
  const ordered = (i, rows, name) => i === 1 ? window.orderLifeAreas(rows, name) : rows
  function panel(view,counts) {
    const i = view.active
    const options = ordered(i, [...labels[i]].sort(([a,x],[b,y])=>
      Number(view.selected[i].has(b))-Number(view.selected[i].has(a)) ||
      x.localeCompare(y)), ([id])=>id)
    const term = fold(view.query.trim())
    return `<section class="te-panel" aria-label="${groups[i].title} choices">
      <div class="te-line"><span>Match</span>
        ${btn('teMode','All','le-ghost','all',pressed(!view.any[i]))}
        ${btn('teMode','Any','le-ghost','any',pressed(view.any[i]))}
        ${btn('teClose','Done','le-ghost')}</div>
      ${i===3?'<p class="le-mini">Matches current profile labels across everyone in the entry. All can include roles held by different people.</p>':''}
      <input type="search" id="te-search" autocomplete="off" placeholder="Find ${groups[i].title.toLowerCase()}" aria-label="Find ${groups[i].title.toLowerCase()}" value="${esc(view.query)}">
      <div class="te-list">${options.map(([id,name])=>btn('tePick',
        (i===1 && id ? areaBadge(name) : '<span>'+esc(name)+'</span>')+'<small>'+(counts.get(id)||0)+'</small>','te-option',id,
        pressed(view.selected[i].has(id))+' data-name="'+esc(name)+'"'+(fold(name).includes(term)?'':' hidden'))).join('')}</div>
      <p class="le-mini" id="te-empty" ${options.some(([,name])=>fold(name).includes(term))?'hidden':''}>No matching choices</p>
      <p class="le-mini">Counts reflect the other groups. Tap a selected item to remove it.</p>
    </section>`
  }
  function show(view,stories,areas) {
    index(stories,areas)
    const counts = new Map(), results = []
    for (const row of rows) {
      if (!groups.every((_,i)=>i===view.active || matches(view,row,i))) continue
      if (view.active!==-1) {
        for (const id of row.values[view.active]) counts.set(id,(counts.get(id)||0)+1)
        if (!matches(view,row,view.active)) continue
      }
      results.push(row)
    }
    if (view.oldest) results.reverse()
    function marked(i,id) {
      const name = esc(labels[i].get(id))
      return view.selected[i].has(id) ? '<strong>'+name+'</strong>' : name
    }
    const total = results.length
    cover('Tag Explorer',total+' of '+rows.length+' journal entries · All years')
    const summary = groups.map((g,i)=>{
      const choices = [...view.selected[i]]
      if (!choices.length) return ''
      choices.sort(([,a],[,b])=>a.localeCompare(b))
      return `<div class="te-line"><small>${g.title}${choices.length>1 ? view.any[i]?' · Any':' · All':''}</small>
        ${ordered(i,choices,([id])=>id).map(([id,name])=>btn('teRemove',(i===1 && id ? areaBadge(name) : esc(name))+' ×','le-ghost',JSON.stringify([i,id]),
          'aria-label="Remove '+esc(name)+'"')).join('')}</div>`
    }).join('')
    return `<div class="le-length te">
      <p class="le-mini">Each entry must match every group you use.</p>
      <div class="te-line">${groups.map((g,i)=>btn('teGroup',g.title+(view.selected[i].size?' ('+view.selected[i].size+')':''),
        'le-ghost',i,'aria-expanded="'+(i===view.active)+'"')).join('')}</div>
      ${summary ? '<section class="te-summary">'+summary+btn('teReset','Clear all filters','le-ghost')+'</section>' : ''}
      ${view.active===-1?'':panel(view,counts)}
      <div class="te-line te-head"><strong role="status">${total} ${total===1?'entry':'entries'}</strong>
        ${btn('teOrder',view.oldest?'Oldest first':'Newest first','le-ghost')}</div>
      ${total ? results.slice(0,view.count).map(({x,values})=>
        `<article class="le-block">${compact(x)}
          ${x.note && x.note!==x.title ? '<p>'+esc(Array.from(x.note).slice(0,150).join(''))+(x.note.length>150?'…':'')+'</p>' : ''}
          <div class="te-meta"><small>Tags</small><div class="le-cats le-link-values te-areas">${resultPaths(x,view.selected)}
            ${[0,1].filter(i=>values[i].has('')).map(i=>marked(i,'')).join(' ')}</div></div>
          <div class="te-meta"><small>People</small><div class="le-entry-links">${resultPeople(x,view.selected[2]) || marked(2,'')}</div></div></article>`).join('')
        : '<p>No journal entries match. Remove a filter or choose Any within a group.</p>'}
      ${total>view.count?btn('teMore','Show '+Math.min(limit,total-view.count)+' more','le-go'):''}
    </div>`
  }
  function act(view,action,value) {
    const i = view.active
    switch (action) {
      case 'teMore': view.count+=limit; return
      case 'teGroup': view.active=i===Number(value)?-1:Number(value); view.query=''; return
      case 'teClose': view.active=-1; view.query=''; return
      case 'teReset': Object.assign(view,initial(),{active:-1}); return
      case 'teMode': view.any[i]=value==='any'; break
      case 'teOrder': view.oldest=!view.oldest; break
      case 'teRemove': {
        const [group,id]=JSON.parse(value)
        view.selected[group].delete(id)
        break
      }
      case 'tePick': {
        const selected = view.selected[i]
        if (selected.has(value)) selected.delete(value)
        else if (labels[i].has(value)) {
          // In All mode, missing and present are mutually exclusive.
          if (!view.any[i]) value==='' ? selected.clear() : selected.delete('')
          selected.set(value,labels[i].get(value))
        }
        view.query=''
        break
      }
    }
    view.count=limit
  }
  function search(view,input) {
    view.query=input.value
    const panel=input.closest('.te-panel')
    const term=fold(view.query.trim())
    let found=false
    for (const choice of panel.querySelectorAll('.te-option')) {
      choice.hidden=!fold(choice.dataset.name).includes(term)
      if (!choice.hidden) found=true
    }
    panel.querySelector('#te-empty').hidden=found
  }
  return {initial,show,act,search}
}
