'use strict'

// Direct links live only in the directory. Never materialize inherited tags on entries.
function tagGraph(catalog = []) {
  const key = name => name.toLowerCase()
  const parents = new Map(catalog.map(t=>[key(t.name),t.parents || []]))
  function expand(names) {
    const seen = new Map(names.map(n=>[key(n),n]))
    for (const id of seen.keys())
      for (const parent of parents.get(id) || [])
        if (!seen.has(key(parent))) seen.set(key(parent),parent)
    return [...seen.values()]
  }
  function specific(names) {
    if (names.length < 2) return names
    const ancestors = new Set(expand(names.flatMap(n=>parents.get(key(n)) || [])).map(key))
    const leaves = names.filter(n=>!ancestors.has(key(n)))
    return leaves.length ? leaves : names
  }
  function paths(name, seen = new Set()) {
    const id = key(name)
    const next = (parents.get(id) || []).filter(p => !seen.has(key(p)) && key(p) !== id)
    if (!next.length) return [[name]]
    const branch = new Set(seen).add(id)
    return next.flatMap(p => paths(p, branch).map(path => [...path, name]))
  }
  return {expand,specific,paths,cyclic:()=>[...parents].some(([id,names])=>
    expand(names).some(n=>key(n)===id))}
}

// A tag has one area. Keep its own assignment when no parent has an
// area or multiple parents disagree. Resolve ancestors before descendants.
function resolveTagAreas(catalog = []) {
  const index = new Map(catalog.map(t=>[t.name.toLowerCase(),t]))
  const inherited = new Map()
  const memo = new Map()
  function resolve(tag) {
    const id = tag.name.toLowerCase()
    if (memo.has(id)) return memo.get(id)
    memo.set(id,tag) // Guard imported cycles. The editor rejects new cycles.
    const areas = new Set((tag.parents || []).map(n=>index.get(n.toLowerCase()))
      .filter(Boolean).map(parent=>resolve(parent).area).filter(Boolean))
    if (areas.size === 1) {
      const [area] = areas
      inherited.set(id,area)
      if (tag.area !== area) memo.set(id,{...tag,area})
    }
    return memo.get(id)
  }
  return {catalog:catalog.map(resolve),inherited}
}

// One reviewed transaction per operation. Keep only the affected IDs and
// original field values for undo, never a second copy of journal text.
function createTagManager({ areaIcon = () => "", badgePaint = () => "", reviewEntry, timelineTags, areas, replica, btn, esc, cover, render, notify, main }) {
  const key = s => s.toLowerCase()
  const visible = (data,includeOlder=false) => data.events.filter(e =>
    (includeOlder || e.entryType === 'journal') && !e.archived && !Journal.hidden(e, data))
  let sourceRevision, source = '', target = '', search = '', preview, last, busy = false
  let converting = false, person = '', replacement = '', allowEmpty = false
  const tags = e => Journal.entryTags(e.entryTags)
  let adding = false, area = '', newParent = ''
  const usageOptions = [
    ['all','All usage',()=>true],['unused','Unused',n=>n===0],['used','Used',n=>n>0],
    ['once','Used once',n=>n===1],['few','2–5 entries',n=>n>=2 && n<=5],
    ['many','6–10 entries',n=>n>=6 && n<=10],['frequent','11+ entries',n=>n>10],
  ]
  const columns = {name:'Tag', parents:'Parent Tag', area:'Life Area', count:'Uses'}
  let sortBy = 'count', descending = true
  function compareTags(a,b) {
    const byName = a.name.localeCompare(b.name)
    let result = byName
    if (sortBy==='count') result = a.count-b.count
    if (sortBy==='area') result = (a.area || 'Unassigned').localeCompare(b.area || 'Unassigned')
    if (sortBy==='parents') {
      const left = a.parents?.join(', ') || '', right = b.parents?.join(', ') || ''
      if (Boolean(left) !== Boolean(right)) return left ? -1 : 1
      result = left.localeCompare(right)
    }
    return (descending ? -result : result) || byName
  }
  function sortHeader([field,label]) {
    const active = sortBy===field
    const direction = active ? (descending ? 'descending' : 'ascending') : ''
    const text = label + (active ? (descending ? ' ↓' : ' ↑') : '')
    return `<span class="${field==='parents'?'tm-parent-heading':''}"><span>${label}</span>${btn('tmSort',text,'tm-sort-button',field,
      'aria-label="Sort by '+label+(active?', currently '+direction:'')+'"')}</span>`
  }
  function sortMenu() {
    const options = Object.entries(columns).flatMap(([field,label])=>
      (field==='count' ? [true,false] : [false,true]).map(desc=>
        `<option value="${field}-${desc?'desc':'asc'}" ${sortBy===field && descending===desc?'selected':''}>${label} ${desc?'↓':'↑'}</option>`))
    return '<select id="tm-sort" aria-label="Sort tags">'+options.join('')+'</select>'
  }
  let usage = usageOptions[0]
  let filterArea = '*', filterParent = '', filtered = false, group = null
  const matches = (name,assigned,parents=[],count,isParent) => usage[2](count) &&
    (!filterParent || (filterParent==='none' ? !parents.length && !isParent : parents.some(n=>'p:'+key(n)===filterParent))) &&
    (filterArea==='*' || filterArea===(assigned || '')) &&
    key(name).includes(key(search.trim()))
  const parentOptions = (names,current) => names.map(n=>{
    const value = 'p:'+key(n)
    return '<option value="'+esc(value)+'" '+(value===current?'selected':'')+'>#'+esc(n)+'</option>'
  }).join('')
  function eligibleNewParents(list) {
    const tags = [...list.values()]
    const parents = parentKeys(tags)
    return tags.filter(t=>!t.managedRelationship && parents.has(key(t.name)) && (!area || t.area === area))
  }
  function newParentOptions(list) {
    const names = eligibleNewParents(list).map(t=>t.name).sort((a,b)=>a.localeCompare(b))
    return '<option value="">No parent</option>' + parentOptions(names,newParent)
  }
  // A designated parent stays available even when its last child is unlinked.
  const parentKeys = tags => new Set(tags.flatMap(t=>t.isParent ? [t.name,...(t.parents || [])] : t.parents || []).map(key))
  function parentFilterOptions(list) {
    const used = parentKeys([...list.values()])
    const eligible = [...list.values()].filter(t=>used.has(key(t.name)) &&
      (filterArea==='*' || filterArea===(t.area || ''))).map(t=>t.name).sort((a,b)=>a.localeCompare(b))
    if (filterParent.startsWith('p:') && !eligible.some(n=>'p:'+key(n)===filterParent)) filterParent = ''
    return `
        <option value="">All tags</option><option value="none" ${filterParent==='none'?'selected':''}>No parent</option>
        ${parentOptions(eligible,filterParent)}`
  }
  function index(events, catalog = window.relationshipCatalog(replica.view.data)) {
    const map = new Map()
    for (const e of events) for (const name of tags(e)) {
      const k = key(name)
      if (!map.has(k)) map.set(k, {name, count: 0})
      map.get(k).count++
    }
    for (const t of resolveTagAreas(catalog).catalog)
      map.set(key(t.name),{...t,count:map.get(key(t.name))?.count || 0})
    return map
  }
  let cleanup = false, finding = null, selected = new Set(), findings = []
  const sections = [
    ['spelling','Spelling issues','Check suggested corrections for misspelled tags.','M2 16 8 3l6 13M5 11h6M12 19l3 3 7-8'],
    ['duplicates','Possible duplicates','Compare similar tags and decide which name to keep.','M8 8h13v13H8z M5 16H2V2h14v3'],
    ['vague','Vague tags','Find broad tags that could be more specific.','M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17v.2'],
    ['unused','Unused tags','Review tags with no direct uses in visible entries. Some may still have child tags.','M3 3h9l10 10-9 9L3 12Z M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0'],
    ['roots','Tags without parents','Choose a parent tag or keep the tag at the top level.','M2 15h7v6H2z M15 15h7v6h-7z M5.5 15v-5h13v5M12 10V7M9 1h6v6H9z']
  ]
  function cleanupList(events,list) {
    const card = ([id,title,description,path]) => btn('tmSection',
      `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>
      <span><strong>${title}</strong><small>${description}</small></span>`,'tc-card',id)
    const section = sections.find(([id])=>id===cleanup)
    if (!section) return `
      <div class="tc-menu"><h3>Review suggestions</h3>${sections.slice(0,3).map(card).join('')}
      <h3>Review tag organization</h3>${sections.slice(3).map(card).join('')}
      <p class="le-mini">You can preview changes before confirming them.</p></div>`
    const [kind,title,description] = section
    let rows
    if (kind==='unused' || kind==='roots') {
      const parents = new Set([...list.values()].flatMap(t=>t.parents || []).map(key))
      rows = [...list.values()].filter(t=>!t.managedRelationship && (kind==='unused' ? !t.count : !t.parents?.length))
        .sort((a,b)=>a.name.localeCompare(b.name)).map(t=>btn('tmSelect',
          '<strong>#'+esc(t.name)+'</strong> · '+t.count+' direct uses'+(parents.has(key(t.name))?' · Has children':''),
          'le-ghost tc-tag',t.name))
    } else {
      findings = journalTagFindings(events)[kind].map(item=>({...item,kind}))
      const tag = t => '#' + esc(t.name) + ' (' + t.count + ')'
      rows = findings.map((item,id)=>`<article class="le-block"><strong>${tag(item.from)}${item.other ? ' + '+tag(item.other) : item.to ? ' → #'+esc(item.to) : ''}</strong>
        <p class="le-mini">${item.reason}</p>
        ${btn('tmReview','Review','le-ghost',String(id),'aria-label="Review #'+esc(item.from.name)+'"')}</article>`)
    }
    return `<section class="tc-group">
      <h3>${title} · ${rows.length}</h3><p>${description}</p>
      ${rows.join('') || '<p>No matches found.</p>'}</section>`
  }
  function cleanupReview(events,cancel) {
    const rows = events.filter(e=>tags(e).includes(source))
    const count = rows.filter(e=>selected.has(e.id)).length
    return `<h2>Review #${esc(source)}</h2><p>${finding.reason}</p>
      ${finding.other ? btn('tmSwap','Reverse direction','le-ghost') : ''}
      <label>Replace #${esc(source)} with<input id="tm-name" maxlength="100" value="${esc(target)}"
        placeholder="Enter one specific tag" autocapitalize="off" autocomplete="off"></label>
      <p>Only checked entries will change. An existing destination tag will be kept once.</p>
      <div class="le-row">${btn('tmAll',count===rows.length?'Clear selection':'Select all','le-ghost')}
        <strong id="tc-count">${count} of ${rows.length} selected</strong></div>
      <div class="le-row">${cancel}${btn('tmPreview','Preview changes','le-go')}</div>
      ${rows.map(e=>`<label class="tc-entry"><input type="checkbox" data-entry="${esc(e.id)}" ${selected.has(e.id)?'checked':''}>
        <span><small>${esc(e.date || '')}</small><br><strong>${esc(e.title || 'Journal entry')}</strong>
        <br>${esc((e.notes||'').slice(0,120))}<br><small>${esc(e.entryTags)}</small></span></label>`).join('')}`
  }
  let page = 0, size = 10, batchRows = []
  function review(stories,all,missing,filter) {
    if (preview?.batch) return show()
    const pages = Math.max(1,Math.ceil(missing.length/size))
    page = Math.min(page,pages-1)
    const start = page*size
    batchRows = missing.slice(start,start+size)
    cover('Untagged Review',missing.length+' remaining · All years')
    const undo = last?.batch ? `<div class="le-block">Tagged 1 entry
      ${btn('tmUndo','Preview undo','le-ghost')}</div>` : ''
    if (!all.length) return '<div class="le-length tm">'+undo+'<p>All visible memories have tags.</p></div>'
    const directory = new Map()
    for (const x of stories) for (const name of x.entryTags)
      if (!directory.has(key(name))) directory.set(key(name),name)
    const names = [...directory.values()].sort((a,b)=>a.localeCompare(b))
    const controls = `<div class="le-row ur-controls">
      ${btn('urPrev','Previous','le-ghost','',page===0?'disabled':'')}
      <span>Batch ${page+1} of ${pages}</span>
      ${btn('urNext','Next','le-ghost','',page+1===pages?'disabled':'')}</div>`
    return `<div class="le-length tm ur">${undo}${filter}
      ${missing.length ? '' : '<p>No untagged memories in this area.</p>'}
      <div class="le-row">Entries per batch
        ${[5,10,20].map(n=>btn('urSize',String(n),size===n?'le-go':'le-ghost',n,'aria-pressed="'+(size===n)+'"')).join('')}</div>
      <p>Tap the tag icon or a suggestion. Tap Done to save that entry and remove it from this list.</p>
      ${controls}
      <div class="le-stream">
      ${batchRows.map((x,i)=>{
        const ideas = JournalTagSuggestions.find(stories,names,x.id,[x.raw.title,x.note].join(' ')).slice(0,4)
        const suggestions = ideas.length ? '<div class="le-mini">Suggested Tags</div><div class="tm-options">'+ideas.map(n=>
            btn('urPick','#'+esc(n),'le-ghost',n)).join('')+'</div>'
            : ''
        return reviewEntry(x,i,suggestions)
      }).join('')}</div>
      ${batchRows.length>1 ? controls : ''}</div>`
  }
  function reviewAction(action,value,button) {
    if (busy) return
    if (action==='urTags' || action==='urPick') {
      const item = batchRows[Number(button.closest('article').dataset.urRow)]
      if (!item) return
      return timelineTags(item, {
        suggestion: action==='urPick' ? value : '',
        onSave(after) {
          last = {batch:true, label:'Tag entry', rows:[{id:item.id,before:item.raw.entryTags,after}]}
        }
      })
    }
    if (action==='urArea') page = 0
    if (action==='urNext') page++
    if (action==='urPrev') page = Math.max(0,page-1)
    if (action==='urSize') {
      page = Math.floor(page*size/Number(value))
      size = Number(value)
    }
    render()
  }
  let links
  const children = (list,name) => [...list.values()].filter(t=>t.parents?.some(n=>key(n)===key(name))).map(t=>t.name)
  function linkForm(list,cancel) {
    const names = [...list.values()].filter(t=>!t.managedRelationship).map(t=>t.name).filter(n=>key(n)!==key(source))
    names.sort((a,b)=>Number(links.original.has(key(b)))-Number(links.original.has(key(a))) || a.localeCompare(b))
    return `<h2>${links.children?'Children':'Parents'} of #${esc(source)}</h2>
      <p>Choose any number of tags. Parent searches include all descendants. Entries keep their original tags.</p>
      <div class="le-row">${cancel}${btn('tmLinksPreview','Preview links','le-go')}</div>
      <input id="tm-filter" type="search" placeholder="Search tags" aria-label="Search related tags">
      <div class="tm-options">${names.map(n=>`<label class="tc-entry" data-related="${esc(n)}"><input type="checkbox" ${links.selected.has(key(n))?'checked':''}>#${esc(n)}</label>`).join('')}</div>`
  }
  function reset() {
    filtered = false
    group = null
    filterArea = '*'
    usage = usageOptions[0]
    filterParent = ''
    links = null
    adding = false
    newParent = ''
    area = ''
    cleanup = false
    finding = null
    selected.clear()
    findings = []
    source = target = search = ''
    converting = allowEmpty = false
    person = replacement = ''
    preview = null
  }
  function directory(events,data) {
    const names = new Set()
    for (const e of events) {
      if (e.archived || Journal.hidden(e,data)) continue
      for (const name of PeopleMerge.split(PeopleMerge.normalize(data,e.people))) names.add(name)
    }
    return [...names].sort((a,b)=>a.localeCompare(b))
  }
  function conversionForm(data,events,count,cancel) {
    const single = events.filter(e=>tags(e).length===1 && key(tags(e)[0])===key(source)).length
    const names = directory(data.events,data)
    return `<h2>Convert #${esc(source)} to People</h2>
      <p>Remove this tag from ${count} visible journal entries and link one person. Existing people stay linked.</p>
      <label>Person’s name<input id="tm-person" value="${esc(person)}" autocomplete="off" autocapitalize="off"></label>
      <details><summary>Choose an existing person (${names.length})</summary>
        <input type="search" id="tm-find" placeholder="Find a person" aria-label="Find a person">
        <div class="tm-options">${names.map(n=>btn('tmPerson',esc(n),'le-ghost',n)).join('')}</div>
      </details>
      ${single ? `<h3>Only tag on ${single} entries</h3>
        <label>Replacement topic for these entries<input id="tm-topic" maxlength="100" value="${esc(replacement)}" placeholder="Enter one topic"></label>
        ${btn('tmEmpty',allowEmpty?'✓ Leave these entries untagged':'Or leave these entries untagged','le-ghost','', 'aria-pressed="'+allowEmpty+'"')}
        <p class="le-mini">Untagged entries will need a tag the next time you edit them.</p>` : ''}
      <div class="le-row">${cancel}${btn('tmConvertPreview','Preview conversion','le-go')}</div>`
  }
  function peopleText(value) {
    return esc(PeopleMerge.split(value).join(', ') || 'None')
  }
  let browseArea = '*', query = '', popularOpen = true
  function browse(list,toolbar) {
    const tags = [...list.values()].sort((a,b)=>a.name.localeCompare(b.name))
    const graph = tagGraph(tags)
    const sections = new Map(), tagAreas = new Map()
    for (const tag of tags) {
      for (const path of graph.paths(tag.name)) {
        const area = key(path[0])==='relationships' ? list.get('relationships').area : tag.area || ''
        tagAreas.set(tag,area)
        if (!sections.has(area)) sections.set(area,new Map())
        let level = sections.get(area)
        for (const name of path) {
          const id = key(name)
          if (!level.has(id)) level.set(id,{name,children:new Map()})
          const node = level.get(id)
          if (id === key(tag.name)) node.tag = tag
          level = node.children
        }
      }
    }
    const order = window.orderLifeAreas([...sections.keys()].filter(Boolean))
    if (sections.has('')) order.push('')
    if (!sections.has(browseArea)) browseArea = '*'
    const plainTitle = a => esc(a==='*' ? 'All areas' : a || 'Unassigned')
    const art = a => a && a!=='*' ? 'data-tm-art="'+esc(a)+'"' : ''
    function branch(nodes,path=[]) {
      const standalone = []
      const groups = [...nodes.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(({name,tag,children})=>{
        const route = [...path,name]
        const label = route.join(' › ')
        const usage = tag && `${tag.count} journal ${tag.count === 1 ? 'entry' : 'entries'}`
        const chip = tag ? btn('tmSelect',esc(tag.name),children.size ? 'lp-parent' : '',tag.name,
          `data-path="${esc(key(label))}" data-usage="${usage}" aria-description="Tagged directly in ${usage}"`) : '<small>'+esc(name)+'</small>'
        if (!children.size && !path.length) {
          standalone.push(chip)
          return ''
        }
        if (!children.size) return chip
        return '<div class="lp-branch">'+chip+'<div class="tm-children">'+branch(children,route)+'</div></div>'
      }).join('')
      if (!standalone.length) return groups
      return groups + `<div class="lp-branch tm-standalone"><span>Standalone</span><div class="tm-children">${standalone.join('')}</div></div>`
    }
    const choices = ['*',...order]
    const popular = tags.filter(t => t.count && (browseArea === '*' || tagAreas.get(t) === browseArea))
      .sort((a,b) => b.count - a.count).slice(0,10)
    const mostUsed = popular.length ? `<details class="tm-popular" ${popularOpen ? 'open' : ''}>
      <summary>Most Used</summary>
      <div>${popular.map(({name,count},index) => btn('tmSelect',
        `<span>${esc(name)}</span><b>${count}</b>`, '', name,
        `data-tm-tint="${esc(tagAreas.get(popular[index]))}" aria-label="${esc(name)}, ${count} direct ${count === 1 ? 'use' : 'uses'}"`)).join('')}</div>
    </details>` : ''
    return `<div class="tm-browse">
      <div class="lp-browser">
        <div class="tm-toolbar">
            <div class="le-row">${toolbar}${btn('tmStart','Filter tags','le-ghost')}</div>
          <div class="lp-tools"><select id="tm-jump" aria-label="Life Area">${choices.map(a=>'<option value="'+esc(a)+'" '+(browseArea===a?'selected':'')+'>'+plainTitle(a)+'</option>').join('')}</select>
        <input id="tm-query" type="search" aria-label="Search tags" placeholder="Search tags" value="${esc(query)}"></div>
        </div>
        ${mostUsed}
        <div class="lp-body"><div class="tm-areas" role="navigation" aria-label="Life Areas">${choices.map(a=>btn('tmArea',plainTitle(a),'',a,art(a)+' aria-pressed="'+(a===browseArea)+'"')).join('')}</div>
        <div class="lp-groups">${order.map(a=>`<section data-section="${esc(a)}"><h2 ${art(a)}>${plainTitle(a)}</h2>${branch(sections.get(a))}</section>`).join('')}
        <p id="tm-none" hidden>No matching tags</p></div></div>
      </div></div>`
  }
  function highlightTag(button, pattern) {
    const name = button.textContent
    if (!pattern || !name.toLowerCase().includes(pattern.term)) {
      if (button.firstElementChild) button.textContent = name
      return
    }
    const parts = name.split(pattern.regex)
    button.replaceChildren(...parts.map((part,i) => {
      if (i % 2 === 0) return part
      const mark = document.createElement('mark')
      mark.textContent = part
      return mark
    }))
  }
  function filterBrowser() {
    const pane = main.querySelector('.tm-browse .lp-groups')
    if (!pane) return
    const term = key(query.trim().replace(/^[#＃]+/,''))
    const popular = main.querySelector('.tm-popular')
    if (popular) popular.hidden = !!term
    const pattern = term && {
      term, regex: new RegExp('(' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'iu')
    }
    for (const button of pane.querySelectorAll('[data-path]')) {
      button.hidden = !button.dataset.path.includes(term)
      highlightTag(button, pattern)
    }
    // A matching child can appear under more than one parent.
    if (term) for (const parent of pane.querySelectorAll('.lp-parent[hidden]')) {
      if (parent.nextElementSibling.querySelector('[data-path]:not([hidden])')) parent.hidden = false
    }
    for (const section of pane.querySelectorAll('section'))
      section.hidden = (browseArea!=='*' && section.dataset.section!==browseArea) || !section.querySelector('[data-path]:not([hidden])')
    pane.querySelector('#tm-none').hidden = !!pane.querySelector('section:not([hidden])')
    pane.scrollTop = 0
  }
  function show() {
    const {data} = replica.view
    popularOpen = main.querySelector('.tm-popular')?.open ?? popularOpen
    const events = visible(data), list = index(events)
    cover(preview?.batch ? 'Untagged Review' : cleanup ? 'Tag Cleanup' : 'Tag Manager', preview?.batch ? 'All selected areas · All years' : list.size + ' tags · ' + events.length + ' visible journals · All years')
    const cancel = btn('tmCancel', preview?.batch && !preview.undo ? 'Edit choices' : 'Cancel', 'le-ghost')
    const wrap = html => '<div class="le-length tm">' + html + '</div>'
    if (preview) {
      const {rows, label, undo, revision} = preview
      const stale = replica.cache.revision !== revision || replica.cache.pending.length
      return wrap(`<h2>${esc(label)}</h2>
        ${preview.deletion ? `<div class="le-block"><strong>${preview.deletion.names.map(n=>'#'+esc(n)).join(', ')}</strong>
          <p>No journal entries will be deleted. Hidden and archived entries stay unchanged.</p>
          ${preview.deletion.untagged ? '<p>'+preview.deletion.untagged+(preview.deletion.untagged===1?' entry':' entries')+(undo?' will regain tags.':' will become untagged. Add a tag the next time you edit them.')+'</p>' : ''}
          ${preview.deletion.links.length ? '<p>Parent links to '+(undo?'restore':'remove')+' · '+preview.deletion.links.map(esc).join(', ')+'</p>' : ''}</div>` : ''}
        ${preview.mergeInfo ? `<div class="le-block"><strong>${undo?'Merged tag being undone':'Merged tag'}</strong>
          <p>Life Area · ${window.lifeAreaLabel(preview.mergeInfo.area)}</p><p>Parents · ${esc(preview.mergeInfo.parents)}</p>
          <p>Children · ${esc(preview.mergeInfo.children)}</p>
          ${preview.mergeInfo.internal?'<p>Links between merged tags collapse into the same tag.</p>':''}
          <p>Each journal entry stays separate. Hidden and archived entries stay unchanged.</p></div>` : ''}
        <p>${preview.catalog && !rows.length ? 'Only the tag directory changes. Manual Life Areas stay in place.' : rows.length+(rows.length===1?' journal entry':' journal entries')+' will change.'} ${preview.conversion ? 'Check the name and tags on each entry.' : preview.catalog ? '' : 'Only tags will be updated.'}</p>
        <p class="le-mini">${undo ? 'Restores the original spelling and order.' : 'Undo is available on this device until the next tag operation or app reload.'}</p>
        ${stale ? '<p role="alert">Journal changed. Sync and preview again.</p>' : ''}
        <div class="le-row">${cancel}${(adding || preview.conversion || finding) && !undo ? btn('tmRevise','Edit choices','le-ghost') : ''}${btn('tmApply', busy ? 'Saving…' : undo ? 'Confirm undo' : preview.deletion ? 'Confirm deletion' : 'Apply changes',
          'le-go', '', stale || busy ? 'disabled' : '')}</div>
        ${(preview.assignmentChanges || []).map(c=>'<p>#'+esc(c.name)+' · '+esc(c.from || 'Unassigned')+' → '+esc(c.to || 'Unassigned')+'</p>').join('')}
        ${rows.map(r => `<article class="le-block"><small>${esc(r.date)}</small>
          <h3>${esc(r.title)}</h3><div>Before · ${esc(r.before || "Untagged")}</div>
          <strong>After · ${esc(r.after || "Untagged")}</strong>
          ${preview.conversion ? `<div>People before · ${peopleText(r.peopleBefore)}</div>
          <strong>People after · ${peopleText(r.peopleAfter)}</strong>` : ''}</article>`).join('')}`)
    }
    if (links) return wrap(linkForm(list,cancel))
    if (cleanup && (!source || finding)) return wrap(finding ? cleanupReview(events,cancel) : cleanupList(events,list))
    const areaPicker = () => `<div>Life Area</div>
      <div id="tm-area" class="le-search-row" role="group" aria-label="Life Area">
        ${window.orderLifeAreas(areas).map(name=>{
          const id = areas.indexOf(name)
          return btn('tmChooseArea',areaIcon(id)+esc(name),'le-tag',name,
            `style="${badgePaint(id)}" aria-pressed="${area===name}"`)
        }).join('')}
      </div>
      <p class="le-mini">Select again to clear. Journal entries use the Life Areas of their tags.</p>`
    if (adding) return wrap(`<h2>Add tag</h2><label>Tag name<input id="tm-name" maxlength="100" value="${esc(target)}"></label>
      ${areaPicker()}
      <label>Parent tag (optional)<select id="tm-new-parent" style="display:block;width:100%;font-size:16px;padding:10px">
        ${newParentOptions(list)}</select></label>
      <p class="le-mini">If the parent has a Life Area, the new tag inherits it.</p>
      <div class="le-row">${cancel}${btn('tmSave','Preview new tag','le-go')}</div>`)
    if (source) {
      const entry = list.get(key(source))
      if (!entry) return wrap('<p>Tag no longer available.</p>' + cancel)
      if (entry.managedRelationship) return wrap('<h2>#'+esc(entry.name)+'</h2><p>Used in '+entry.count+' journal entries.</p>'+
        btn('rcOptions','Manage relationships in People','le-go')+cancel)
      if (converting) return wrap(conversionForm(data,events,entry.count,cancel))
      return wrap(`<h2>#${esc(source)}</h2><p>Used in ${entry.count} journal entries.</p>
        ${btn('tmDelete','Delete Tag','le-ghost')}
        <section class="le-block"><h3>Tag hierarchy</h3>
          <p class="le-mini">Tags with children are parents automatically. Mark this tag to keep it as a parent even without children.</p>
          ${btn('tmDesignation',entry.isParent?'Remove parent designation':'Mark as parent tag','le-ghost')}
          <p>Parents · ${(entry.parents||[]).map(n=>'#'+esc(n)).join(', ') || 'None'}</p>
          <p>Children · ${children(list,source).map(n=>'#'+esc(n)).join(', ') || 'None'}</p>
          <div class="le-row">${btn('tmParents','Edit parents','le-ghost')}${btn('tmChildren','Edit children','le-ghost')}</div></section>
        <div class="le-block">${resolveTagAreas(window.relationshipCatalog(replica.view.data)).inherited.has(key(source))
          ? '<p>Life Area · '+window.lifeAreaLabel(entry.area)+' · Inherited from parent tags. Edit the parent area or change the links.</p>'
          : areaPicker()+btn('tmSave','Preview area change','le-go')}</div>
        ${entry.count ? btn('tmConvert','Convert to People','le-ghost') : ''}
        <label>Rename or merge into<input id="tm-name" maxlength="100" value="${esc(target)}"
          placeholder="Enter a tag" autocapitalize="off" autocomplete="off"></label>
        <p class="le-mini">Choosing an existing tag merges the two. Duplicate tags appear only once.</p>
        <div class="le-row">${cancel}${btn('tmPreview','Preview changes','le-go')}</div>
        <h3>Merge into an existing tag</h3>
        <div class="tm-options">${[...list.values()].filter(t=>!t.managedRelationship && key(t.name)!==key(source))
          .sort((a,b)=>a.name.localeCompare(b.name)).map(t=>btn('tmPick',esc(t.name),'le-ghost',t.name)).join('')}</div>`)
    }
    const sorted = [...list.values()].sort(compareTags)
    const options = value => window.orderLifeAreas([...new Set([...areas,...sorted.map(t=>t.area).filter(Boolean)])])
      .map(a=>'<option '+(a===value?'selected':'')+'>'+esc(a)+'</option>').join('')
    const names = sorted.map(t=>t.name).sort((a,b)=>a.localeCompare(b))
    const undo = last ? '<div class="le-block">'+esc(last.label)+' '+btn('tmUndo','Preview undo','le-ghost')+'</div>' : ''
    const toolbar = `${undo}
      <div class="le-row">
      ${btn('tmAdd','+ Add tag','le-go')}${btn('tmCleanup','Tag Cleanup','le-ghost')}
      ${btn('untagged','Untagged Review ('+visible(data,true).filter(e=>!tags(e).length).length+')','le-ghost')}</div>`
    if (!filtered) return browse(list,toolbar)
    const used = parentKeys(sorted)
    const filterOptions = parentFilterOptions(list)
    const shown = sorted.filter(t=>matches(t.name,t.area,t.parents,t.count,used.has(key(t.name))))
    const controls = !group ? '' : `<div class="le-block">
      <div class="le-row"><strong id="tm-count" aria-live="polite">${group.ids.size} selected</strong>
      ${btn('tmShown','Select all shown','le-ghost')}
      ${btn('tmClear','Clear selection','le-ghost','',group.ids.size?'':'hidden')}</div>
      <select id="tm-action" aria-label="Bulk action" ${group.ids.size?'':'hidden'}>
        <option value="" disabled ${group.mode?'':'selected'}>Choose action…</option>
        ${Object.entries(modes).map(([action,title])=>
          '<option value="'+action+'" '+(group.mode===action?'selected':'')+'>'+title+'</option>').join('')}
      </select>
      ${!group.mode ? '' : `
      ${editingLink() ? `<label>Current parent<select id="tm-parent-source">
        <option value="*" disabled ${group.from==='*'?'selected':''}>Choose current parent</option>
        ${parentOptions(names.filter(n=>used.has(key(n))),group.from)}</select></label>
        <p class="le-mini">Only tags directly linked to this parent will change. Other parents stay linked.</p>` : ''}
      ${group.mode==='tmDeleteMode' ? `<p>Remove selected tags from the directory and visible journal entries. All journal entries and other tags stay in place.</p>`
        : group.mode==='tmMergeMode' ? `<label>Merge into<input id="tm-merge-name" list="tm-merge-options"
        maxlength="100" autocapitalize="off" autocomplete="off" placeholder="Choose or type a tag" value="${esc(group.destination)}"></label>
        <datalist id="tm-merge-options">${names.map(n=>'<option value="'+esc(n)+'"></option>').join('')}</datalist>
        <label>Life Area for merged tag<select id="tm-merge-area">
          <option value="">Keep destination or shared area</option>${options(group.mergeArea)}</select></label>
        <p class="le-mini">Select at least two tags. The destination can be selected, another existing tag or a new name. Only visible journal entries are retagged.</p>`
        : group.mode==='tmRemoveParent' ? '' : group.mode!=='tmAreaMode' ? `<label>${editingLink()?'New parent':'Parent tag'}<select id="tm-parent-destination">
        <option value="*" disabled ${group.to==='*'?'selected':''}>Choose parent tag</option>
        ${parentOptions(names,group.to)}</select></label>
        ${editingLink()?'':'<p class="le-mini">Keeps existing parents and skips tags already linked to this parent.</p>'}`
        : `<label>Assign selected tags to<select id="tm-destination">
        <option value="*" disabled ${group.to==='*'?'selected':''}>Choose Life Area</option>
        <option value="" ${group.to===''?'selected':''}>Unassigned</option>${options(group.to)}</select></label>`}
      <div class="le-row">${btn('tmAssign',group.mode==='tmDeleteMode'?'Preview deletion':'Preview changes','le-go','',canPreview()?'':'disabled')}</div>`}</div>`
    return wrap(`
      ${group ? '' : undo}
      <label>Filter by Life Area<span class="tm-area-control"><select id="tm-area-filter">
        <option value="*">All Life Areas</option><option value="" ${filterArea===''?'selected':''}>Unassigned</option>${options(filterArea)}</select></span></label>
      <label>Filter by parent tag<select id="tm-parent-filter">
        ${filterOptions}</select></label>
      <label>Filter by usage<select id="tm-usage">
        ${usageOptions.map(([value,title])=>'<option value="'+value+'" '+(usage[0]===value?'selected':'')+'>'+title+'</option>').join('')}</select></label>
      <p class="le-mini">Counts direct tags on visible journal entries across all years. An unused tag can still have children.</p>
      <input type="search" id="tm-search" aria-label="Search tags" placeholder="Search tags" value="${esc(search)}">
      <div class="le-row"><span id="tm-shown">${shown.length} shown</span>${sortMenu()}
        ${group ? btn('tmEnd','Done','le-go') : btn('tmBulk','Bulk Edit','le-go')}</div>
      ${controls}
      <p id="tm-empty" ${shown.length?'hidden':''}>No matching tags</p>
      <div class="tm-list">
      <div class="tm-heading">${Object.entries(columns).map(sortHeader).join('')}</div>
      ${sorted.map(t=>{
        const attrs = 'data-is-parent="'+used.has(key(t.name))+'" data-count="'+t.count+'" data-parents="'+esc(JSON.stringify(t.parents || []))+'" data-area="'+esc(t.area || '')+'" '+(matches(t.name,t.area,t.parents,t.count,used.has(key(t.name)))?'':'hidden')
        const parents = t.parents?.length ? `<small>
          <svg aria-hidden="true" width="17" height="16" viewBox="0 0 20 18" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M2 5V4Q2 2 4 2H8L10 4H16Q18 4 18 6V14Q18 16 16 16H4Q2 16 2 14Z M2 7H18"/>
          </svg><span><span class="tm-sr">Parent tags: </span>${t.parents.map(esc).join(', ')}</span></small>` : ''
        const caption = `<span class="tm-caption"><span class="tm-name"><b><span>#</span>${esc(t.name)}</b>${t.isParent?'<small>Parent tag</small>':''}</span>${parents}</span>
          <span class="tm-area"${window.lifeAreaAccent?.(t.area)||''}>${window.lifeAreaIcon?.(t.area) || ''}${esc(t.area || 'Unassigned')}</span>`
        if (!group || t.managedRelationship) return btn('tmSelect',caption+'<strong>'+t.count+' ›</strong>','tm-item',t.name,attrs)
        return `<label class="tm-item" data-value="${esc(t.name)}" ${attrs}><input type="checkbox" data-tag-choice ${group.ids.has(key(t.name))?'checked':''}>${caption}<strong>${t.count}</strong></label>`
      }).join('')}</div>`)
  }
  const modes = {tmAreaMode:'Assign Life Area',tmParentMode:'Add parent tag',
    tmRemoveParent:'Remove parent',tmReplaceParent:'Replace parent',tmMergeMode:'Merge tags',tmDeleteMode:'Delete tags'}
  const editingLink = () => group.mode==='tmRemoveParent' || group.mode==='tmReplaceParent'
  const canPreview = () => group.mode==='tmDeleteMode' ? group.ids.size>0 : group.mode==='tmMergeMode' ? group.ids.size>=2 && !!group.destination.trim() :
    group.ids.size && (!editingLink() || group.from!=='*') &&
    (group.mode==='tmRemoveParent' || group.to!=='*') &&
    (group.mode!=='tmReplaceParent' || group.from!==group.to)
  function updateSelection() {
    main.querySelector('#tm-count').textContent = group.ids.size+' selected'
    main.querySelector('#tm-action').hidden = !group.ids.size
    main.querySelector('[data-do="tmClear"]').hidden = !group.ids.size
    const submit = main.querySelector('[data-do="tmAssign"]')
    if (submit) submit.disabled = !canPreview()
  }
  function input(el) {
    if (el.id==='tm-sort') {
      const [field,order] = el.value.split('-')
      sortBy = field
      descending = order==='desc'
      render()
      return main.querySelector('#tm-sort')?.focus({preventScroll:true})
    }
    if (el.id==='tm-action') return act(el.value)
    if (el.id==='tm-query') { query = el.value; return filterBrowser() }
    if (el.id==='tm-jump') return act('tmArea',el.value)
    if (el.id==='tm-filter') {
      for (const row of main.querySelectorAll('[data-related]'))
        row.hidden = !key(row.dataset.related).includes(key(el.value.trim()))
      return
    }
    if (links && el.type==='checkbox') {
      const id = key(el.parentElement.dataset.related)
      if (el.checked) links.selected.add(id)
      else links.selected.delete(id)
      return
    }
    if (el.hasAttribute('data-entry') && finding) {
      if (el.checked) selected.add(el.dataset.entry)
      else selected.delete(el.dataset.entry)
      const entries = main.querySelectorAll('[data-entry]')
      const count = [...entries].filter(e=>e.checked).length
      main.querySelector('#tc-count').textContent = count+' of '+entries.length+' selected'
      main.querySelector('[data-do="tmAll"]').textContent = count===entries.length ? 'Clear selection' : 'Select all'
    }
    if (el.id === 'tm-person') person = el.value
    if (el.id === 'tm-topic') {
      replacement = el.value
      allowEmpty = false
      const button = main.querySelector('[data-do="tmEmpty"]')
      button.setAttribute('aria-pressed','false')
      button.textContent = 'Or leave these entries untagged'
    }
    if (el.id === 'tm-find') {
      for (const row of main.querySelectorAll('[data-do="tmPerson"]'))
        row.hidden = !key(row.dataset.value).includes(key(el.value.trim()))
    }
    if (el.id === 'tm-new-parent') newParent = el.value
    if (el.id === 'tm-name') target = el.value
    if (group && el.hasAttribute('data-tag-choice')) {
      const id = key(el.parentElement.dataset.value)
      if (el.checked) group.ids.add(id)
      else group.ids.delete(id)
      if (!group.ids.size && group.mode) return act('tmClear')
      return updateSelection()
    }
    if (el.id==='tm-merge-name') {
      group.destination = el.value
      return updateSelection()
    }
    if (el.id==='tm-merge-area') group.mergeArea = el.value
    if (el.id==='tm-parent-source') {
      group.from = el.value
      return updateSelection()
    }
    if (el.id==='tm-destination' || el.id==='tm-parent-destination') {
      group.to = el.value
      return updateSelection()
    }
    if (el.id==='tm-area-filter') {
      filterArea = el.value
      main.querySelector('#tm-parent-filter').innerHTML = parentFilterOptions(index(visible(replica.view.data)))
    } else if (el.id==='tm-parent-filter') filterParent = el.value
    else if (el.id==='tm-usage') usage = usageOptions.find(([value])=>value===el.value) || usageOptions[0]
    else if (el.id==='tm-search') search = el.value
    else return
    let count = 0
    for (const row of main.querySelectorAll('.tm-item')) {
      row.hidden = !matches(row.dataset.value,row.dataset.area,JSON.parse(row.dataset.parents),Number(row.dataset.count),row.dataset.isParent==='true')
      if (!row.hidden) count++
    }
    main.querySelector('#tm-shown').textContent = count+' shown'
    main.querySelector('#tm-empty').hidden = count > 0
  }
  function plan(undo,operation = '') {
    const {revision, pending, data} = replica.cache
    if (pending.length) return notify('Sync pending edits before previewing.')
    const batch = undo && last.batch
    // Plan writes against stored links only. People supplies the display hierarchy.
    const events = visible(data,batch), list = index(events,data.tagCatalog||[])
    const managed = new Set(window.relationshipCatalog(data).filter(t=>t.managedRelationship).map(t=>key(t.name)))
    const rows = []
    const conversion = undo ? last.conversion : !batch && converting
    let label, catalog, assignmentChanges, mergeInfo, deletion
    const before = data.tagCatalog || []
    const without = name => before.filter(t=>key(t.name)!==key(name))
    const add = (e,after,peopleAfter) => rows.push({id:e.id, before:e.entryTags, after,
      ...(conversion ? {peopleBefore:e.people, peopleAfter} : {}),
      date:e.date || '', title:e.title || (e.notes || '').slice(0,60) || 'Journal entry'})
    if (undo) {
      if (last.catalog) {
        if (!Journal.equal(before,last.catalog)) return notify('Tag settings changed. Cannot undo safely.')
        catalog = last.before
      }
      const byId = new Map(events.map(e=>[e.id,e]))
      for (const r of last.rows) {
        const e = byId.get(r.id)
        if (!e || e.entryTags !== r.after || (conversion && !Journal.equal(e.people,r.peopleAfter))) return notify('Affected entries changed. Undo would overwrite edits.')
        add(e,r.before,r.peopleBefore)
      }
      deletion = last.deletion
      mergeInfo = last.mergeInfo
      label = 'Undo · ' + last.label
      assignmentChanges = last.assignmentChanges?.map(c=>({name:c.name,from:c.to,to:c.from}))
    } else if (operation==='tmDesignation') {
      if (sourceRevision!==revision || !list.has(key(source))) return notify('Tags changed. Select the tag again.')
      const index = before.findIndex(t=>key(t.name)===key(source))
      const tag = index<0 ? {name:source,area:''} : {...before[index]}
      label = tag.isParent ? 'Remove parent designation from #'+source : 'Mark #'+source+' as a parent tag'
      if (tag.isParent) delete tag.isParent
      else tag.isParent = true
      catalog = before.slice()
      catalog[index<0 ? catalog.length : index] = tag
    } else if (operation==='tmDelete') {
      const ids = group ? group.ids : new Set([key(source)])
      if (!ids.size || (group ? group.revision : sourceRevision)!==revision || [...ids].some(id=>!list.has(id)))
        return notify('Tags changed. Cancel and select again.')
      const keep = name => !ids.has(key(name))
      const links = []
      const remaining = []
      for (const t of before) {
        const parents = t.parents || []
        for (const parent of parents) if (!keep(t.name) || !keep(parent)) links.push('#'+t.name+' → #'+parent)
        if (!keep(t.name)) continue
        const next = parents.filter(keep)
        if (parents.length===next.length) remaining.push(t)
        else {
          const updated = {...t,parents:next}
          if (!next.length) delete updated.parents
          remaining.push(updated)
        }
      }
      if (!Journal.equal(remaining,before)) catalog = remaining
      for (const e of events) {
        const original = tags(e)
        const next = original.filter(keep)
        if (next.length!==original.length) add(e,next.join(', '))
      }
      deletion = {names:[...ids].map(id=>list.get(id).name),links,untagged:rows.filter(r=>!r.after).length}
      label = 'Delete '+ids.size+' tag'+(ids.size===1?'':'s')
    } else if (operation==='tmMerge') {
      if (group.revision!==revision || [...group.ids].some(id=>!list.has(id)))
        return notify('Tags changed. Cancel and select again.')
      const name = group.destination.trim().replace(/^[#＃]+/,'').trim()
      if (!canPreview() || !name || /[,，#＃]/.test(name)) return notify('Select two or more tags and enter one destination.')
      const destId = key(name)
      const dest = list.get(destId)?.name || name
      const ids = new Set([destId,...group.ids])
      const members = [...ids].map(id=>list.get(id)).filter(Boolean)
      const areasUsed = [...new Set(members.map(t=>t.area).filter(Boolean))]
      const mapped = group.mergeArea || list.get(destId)?.area || (areasUsed.length===1 ? areasUsed[0] : '')
      if (!mapped && areasUsed.length>1) return notify('These tags have different Life Areas. Choose one for the merged tag.')
      const unique = names => [...new Map(names.map(n=>[key(n),n])).values()]
      const parents = unique(members.flatMap(t=>t.parents || []).filter(n=>!ids.has(key(n))))
      const redirect = n => ids.has(key(n)) ? dest : n
      const children = []
      catalog = before.filter(t=>!ids.has(key(t.name))).map(t=>{
        if (!t.parents?.some(n=>ids.has(key(n)))) return t
        children.push(t.name)
        return {...t,parents:unique(t.parents.map(redirect))}
      })
      const merged = {...before.find(t=>key(t.name)===destId),name:dest,area:mapped}
      if (members.some(t=>t.isParent)) merged.isParent = true
      if (parents.length) merged.parents = parents
      else delete merged.parents
      catalog.push(merged)
      for (const e of events) {
        const old = tags(e)
        if (!old.some(n=>ids.has(key(n)) && n!==dest)) continue
        add(e,unique(old.map(redirect)).join(', '))
      }
      const describe = names => names.map(n=>'#'+n).join(', ') || 'None'
      label = 'Merge '+describe(members.filter(t=>key(t.name)!==destId).map(t=>t.name))+' → #'+dest
      mergeInfo = {parents:describe(parents),children:describe(children),area:mapped || 'Unassigned',
        internal:members.some(t=>t.parents?.some(n=>ids.has(key(n))))}
    } else if (operation==='tmAssign') {
      if (group.revision!==revision) return notify('Tags changed. Cancel and select again.')
      if (!canPreview()) return notify('Select tags and complete the assignment.')
      const old = editingLink() && list.get(group.from.slice(2))
      const needsParent = group.mode==='tmParentMode' || group.mode==='tmReplaceParent'
      const parent = needsParent && list.get(group.to.slice(2))
      if ((editingLink() && !old) || (needsParent && !parent)) return notify('Parent unavailable. Select again.')
      const directory = new Map(before.map(t=>[key(t.name),t]))
      assignmentChanges = []
      const inherited = resolveTagAreas(before).inherited
      for (const id of group.ids) {
        const tag = list.get(id)
        if (!tag) return notify('Tags changed. Cancel and select again.')
        if (old || parent) {
          const parents = tag.parents || []
          const position = old ? parents.findIndex(n=>key(n)===key(old.name)) : -1
          if (old && position<0) continue
          if (parent && id===key(parent.name)) return notify('Deselect #'+parent.name+' first. A tag cannot be its own parent.')
          const linked = parent && parents.some(n=>key(n)===key(parent.name))
          if (!old && linked) continue
          const next = parents.slice()
          if (old) next.splice(position,1)
          if (parent && !linked) next.splice(old ? position : next.length,0,parent.name)
          const describe = values => values.map(n=>'#'+n).join(', ') || 'No parent'
          assignmentChanges.push({name:tag.name,from:describe(parents),to:describe(next)})
          const updated = {...(directory.get(id) || {name:tag.name,area:''}),parents:next}
          if (!next.length) delete updated.parents
          directory.set(id,updated)
          continue
        }
        if (inherited.has(id) || (tag.area || '')===group.to) continue
        assignmentChanges.push({name:tag.name,from:tag.area || '',to:group.to})
        directory.set(id,{...(directory.get(id) || {name:tag.name}),area:group.to})
      }
      if (!assignmentChanges.length) return notify(old?'None of the selected tags has this parent.':'Selected tags already have this assignment or inherit their area.')
      if (parent && !directory.has(key(parent.name))) directory.set(key(parent.name),{name:parent.name,area:''})
      catalog = [...directory.values()]
      const summary = old ? (parent ? 'Replace #'+old.name+' with #'+parent.name : 'Remove parent #'+old.name)
        : parent ? 'Add parent #'+parent.name : group.to || 'Unassigned'
      const skipped = group.ids.size-assignmentChanges.length
      label = summary+' · '+assignmentChanges.length+' tag'+(assignmentChanges.length===1?'':'s')+(skipped?' · '+skipped+' skipped':'')
    } else if (operation==='tmLinksPreview') {
      if (links.revision!==revision || !list.has(key(source))) return notify('Tags changed. Reopen the tag.')
      const changes = []
      for (const [id,t] of list) {
        if (links.original.has(id)===links.selected.has(id)) continue
        const [child,parent] = links.children ? [t.name,source] : [source,t.name]
        const add = links.selected.has(id)
        changes.push((add?'Add ':'Remove ')+'#'+child+' → #'+parent)
        const item = list.get(key(child))
        item.parents = (item.parents||[]).filter(n=>key(n)!==key(parent))
        if (add) item.parents.push(parent)
        if (!item.parents.length) delete item.parents
      }
      if (!changes.length) return notify('Choose a different set of links.')
      const directory = new Map(before.map(t=>[key(t.name),t]))
      for (const [id,t] of list) {
        if (!t.parents && !directory.get(id)?.parents) continue
        const updated = {...(directory.get(id) || {name:t.name,area:''})}
        if (t.parents) updated.parents = t.parents
        else delete updated.parents
        directory.set(id,updated)
        for (const name of t.parents || [])
          if (!directory.has(key(name))) directory.set(key(name),{name,area:''})
      }
      catalog = [...directory.values()]
      label = changes.join(' · ')
    } else if (operation) {
      const name = adding ? target.trim().replace(/^[#＃]+/,'').trim() : source
      if (!name || /[,，#＃]/.test(name)) return notify('Enter one tag without commas or #.')
      const existing = list.get(key(name))
      if (adding && existing) return notify('That tag already exists.')
      if (!adding && !existing) return notify('Tag no longer available.')
      if (!adding && (existing.area || '')===area) return notify('Choose a different Life Area.')
      const parent = adding && newParent && list.get(newParent.slice(2))
      if (adding && newParent && !eligibleNewParents(list).includes(parent)) return notify('Parent unavailable. Select again.')
      const tag = {...before.find(t=>key(t.name)===key(name)),name,area}
      if (parent) {
        tag.parents = [parent.name]
        tag.area = parent.area || area
      }
      catalog = [...without(name),tag]
      label = (adding?'Add #':'#') + name + ' · ' + (existing?.area ? existing.area+' → ' : '') + (tag.area || 'Unassigned')
        + (parent ? ' · Parent #' + parent.name : '')
        + ' · ' + (existing?.count || 0) + ' current journals'
    } else if (conversion) {
      if (list.get(key(source))?.parents?.length || children(list,source).length) return notify('Unlink this tag before converting it.')
      if (without(source).length!==before.length) catalog = without(source)
      const typed = person.trim()
      if (!typed || /[,，\r\n]/.test(typed)) return notify('Enter one person’s name.')
      const dest = PeopleMerge.resolve(data,typed)
      const names = directory(data.events,data)
      if (!names.includes(dest) && names.some(n=>key(n)===key(dest)))
        return notify('Use the existing spelling from Choose an existing person.')
      const topic = replacement.trim().replace(/^[#＃]+/,'').trim()
      if (/[,，#＃]/.test(topic) || key(topic)===key(source)) return notify('Choose a different single topic.')
      label = 'Convert #' + source + ' → ' + dest + (names.includes(dest) ? ' (existing person)' : ' (new person)')
      for (const e of events) {
        const old = tags(e)
        const next = old.filter(t=>key(t)!==key(source))
        if (old.length===next.length) continue
        if (!next.length && !topic && !allowEmpty) return notify('Enter a replacement topic or choose to leave entries untagged.')
        const linked = PeopleMerge.split(PeopleMerge.normalize(data,e.people)).includes(dest)
        const people = linked ? e.people : Array.isArray(e.people) ? [...e.people,dest]
          : e.people?.trim() ? e.people + ', ' + dest : dest
        add(e,next.join(', ') || topic,people)
      }
    } else {
      const name = target.trim().replace(/^[#＃]+/,'').trim()
      if (!name || /[,，#＃]/.test(name)) return notify('Enter one tag without commas or #.')
      if (finding && !selected.size) return notify('Select at least one journal entry.')
      const merge = key(name)!==key(source) && list.has(key(name))
      const dest = merge && (!finding || name!==finding.other?.name && name!==finding.from.name) ? list.get(key(name)).name : name
      if (!finding && source!==dest && without(source).length!==before.length) {
        const mapped = list.get(key(dest))?.area || list.get(key(source))?.area || ''
        catalog = without(source).filter(t=>key(t.name)!==key(dest))
        const update = names => [...new Map(names.map(n=>key(n)===key(source)?dest:n).map(n=>[key(n),n])).values()]
        catalog = catalog.map(t=>t.parents ? {...t,parents:update(t.parents)} : t)
        const parents = update([...(list.get(key(source))?.parents||[]),...(list.get(key(dest))?.parents||[])])
          .filter(n=>key(n)!==key(dest))
        catalog.push({name:dest,area:mapped,...(list.get(key(source))?.isParent || list.get(key(dest))?.isParent ? {isParent:true} : {}),...(parents.length?{parents}:{})})
      }
      label = (merge ? 'Merge' : 'Rename') + ' #' + source + ' → #' + dest + (catalog ? ' · '+(catalog.at(-1).area || 'Unassigned') : '')
      for (const e of events) {
        const old = tags(e)
        if (finding && (!selected.has(e.id) || !old.includes(source))) continue
        if (!old.some(t=>key(t)===key(source) && t!==dest)) continue
        const next = old.map(t=>key(t)===key(source) ? dest : t)
        add(e,Journal.entryTags(next.join(',')).join(', '))
      }
    }
    if (catalog && !undo) {
      const protectedLinks = tags => tags.filter(t=>managed.has(key(t.name)) ||
        t.parents?.some(n=>key(n)==='relationships')).sort((a,b)=>key(a.name).localeCompare(key(b.name)))
      if (!Journal.equal(protectedLinks(before),protectedLinks(catalog)))
        return notify('Manage relationship names and membership in People.')
    }
    if (catalog && !undo && tagGraph(catalog).cyclic()) return notify('A tag cannot be its own ancestor. Remove the circular link.')
    if (catalog && !undo && operation!=='tmDesignation') {
      const resolved = resolveTagAreas(catalog).catalog
      resolved.forEach((tag,i)=>{
        if (tag.area === catalog[i].area) return
        assignmentChanges ??= []
        assignmentChanges.push({name:tag.name,from:catalog[i].area,to:tag.area})
      })
      catalog = resolved
    }
    if (!rows.length && !catalog) return notify('No changes to preview.')
    preview = {deletion,mergeInfo,assignmentChanges,catalog,before,rows, revision, label, undo, conversion, batch}
    render()
  }
  async function act(action,value) {
    if (busy) return
    if (action==='tmSection') cleanup = value
    if (action==='tmArea') browseArea = value
    if (action==='tmStart') filtered = true
    if (action==='tmBulk' || action==='tmClear') group = {ids:new Set(),mode:'',destination:'',mergeArea:'',from:'*',to:'*',revision:replica.cache.revision}
    if (Object.hasOwn(modes,action) && group.mode!==action) {
      if (!editingLink()) group.from = filterParent.startsWith('p:') ? filterParent : '*'
      group.mode = action
      group.to = '*'
    }
    if (action==='tmEnd') group = null
    if (action==='tmShown') {
      for (const row of main.querySelectorAll('label.tm-item:not([hidden])')) group.ids.add(key(row.dataset.value))
    }
    if (action==='tmAssign') return plan(false,group.mode==='tmDeleteMode'?'tmDelete':group.mode==='tmMergeMode'?'tmMerge':action)
    if (action==='tmCancel' && (group || (source && preview?.deletion && !preview.undo))) { preview = null; return render() }
    if (action==='tmParents' || action==='tmChildren') {
      const list = index(visible(replica.view.data))
      const childMode = action==='tmChildren'
      const original = new Set((childMode ? children(list,source) : list.get(key(source))?.parents || []).map(key))
      links = {original,selected:new Set(original),children:childMode,revision:replica.cache.revision}
    }
    if (action==='tmLinksPreview' || action==='tmDesignation') return plan(false,action)
    if (action==='tmCleanup') cleanup = true
    if (action==='tmList') reset()
    if (action==='tmCancel') {
      const backToCleanup = cleanup
      const keep = filtered && {filterArea,filterParent,search,usage}
      reset()
      if (keep) {
        filtered = true
        ;({filterArea,filterParent,search,usage} = keep)
      }
      cleanup = backToCleanup
    }
    if (action==='tmReview' || action==='tmSwap' || action==='tmAll') {
      if (action==='tmReview') {
        finding = findings[Number(value)]
        source = finding.from.name
        target = finding.to
      }
      if (action==='tmSwap') {
        source = source===finding.from.name ? finding.other.name : finding.from.name
        target = source===finding.from.name ? finding.other.name : finding.from.name
      }
      const ids = visible(replica.view.data).filter(e=>tags(e).includes(source)).map(e=>e.id)
      const clear = action==='tmAll' ? ids.every(id=>selected.has(id)) : finding.kind==='vague'
      selected = new Set(clear ? [] : ids)
    }
    if (action==='tmRevise') preview = null
    if (action==='tmChooseArea') {
      area = area===value ? '' : value
      for (const chip of main.querySelectorAll('#tm-area button'))
        chip.setAttribute('aria-pressed',String(chip.dataset.value===area))
      if (adding) {
        const picker = main.querySelector('#tm-new-parent')
        picker.innerHTML = newParentOptions(index(visible(replica.view.data)))
        newParent = picker.value
      }
      return
    }
    if (action==='tmAdd') adding = true
    if (action==='tmSave' || action==='tmDelete') return plan(false,action)
    if (action==='tmSelect') {
      source = value
      sourceRevision = replica.cache.revision
      area = index(visible(replica.view.data)).get(key(value))?.area || ''
    }
    if (action==='tmConvert') {
      converting = true
      person = source
    }
    if (action==='tmPerson') person = value
    if (action==='tmEmpty') {
      allowEmpty = !allowEmpty
      replacement = ''
    }
    if (action==='tmConvertPreview') return plan(false)
    if (action==='tmSort') {
      descending = sortBy===value ? !descending : value==='count'
      sortBy = value
      render()
      return main.querySelector('.tm-sort-button[data-value="'+sortBy+'"]')?.focus({preventScroll:true})
    }
    if (action==='tmPick') target = value
    if (action==='tmPreview' || action==='tmPick') return plan(false)
    if (action==='tmUndo' && last) return plan(true)
    if (action==='tmApply' && preview) {
      const p = preview, {revision,data,pending} = replica.cache
      if (revision!==p.revision || pending.length) return notify('Sync and preview again.')
      const edits = new Map(p.rows.map(r=>[r.id,r]))
      const events = data.events.map(e=>{
        const row = edits.get(e.id)
        if (!row) return e
        const updated = {...e,entryTags:row.after}
        if (row.after === undefined) delete updated.entryTags
        if (p.conversion) {
          if (row.peopleAfter === undefined) delete updated.people
          else updated.people = row.peopleAfter
        }
        return updated
      })
      busy = true
      render()
      try {
        await replica.applyReviewed(revision,{...data,events,...(p.catalog ? {tagCatalog:p.catalog} : {})})
        last = p.undo ? null : {deletion:p.deletion,mergeInfo:p.mergeInfo,assignmentChanges:p.assignmentChanges,catalog:p.catalog,before:p.before,batch:p.batch,label:p.label, conversion:p.conversion, rows:p.rows.map(({title,date,...fields})=>fields)}
        const keep = {filterArea,filterParent,search,usage}
        if (p.deletion?.names.some(n=>'p:'+key(n)===filterParent)) keep.filterParent = ''
        reset()
        if (p.assignmentChanges || p.deletion) ({filterArea,filterParent,search,usage} = keep)
        notify(p.undo ? 'Original fields restored.' : p.conversion ? 'Tags and people updated.' : 'Tags updated.')
      } catch {
        preview = null
        notify('Could not confirm changes. Sync and check tags before trying again.')
      } finally { busy = false }
    }
    render()
  }
  function cleanupBack() {
    if (source || preview) return 'tmCancel'
    return cleanup===true ? 'tmList' : 'tmCleanup'
  }
  const browsing = () => !filtered && !preview && !links && !cleanup && !adding && !source
  return {show, browsing, cleaning:()=>!!cleanup, cleanupBack, filterBrowser, act, input, reset, review, reviewAction, reviewing:()=>!!preview?.batch}
}

// Findings are hints for review, never edits. Preserve the original spellings
// so even variants grouped by the case-insensitive picker can be inspected.
function journalTagFindings(events) {
  const compact = s => s.normalize('NFKC').toLowerCase().replace(/[\s_-]+/gu,'')
  const broad = new Set('stuff things misc miscellaneous other others general thoughts people work life notes random personal uncategorized various 其他 其它 杂项 随想 杂事 随笔'.split(' '))
  const corrections = new Map(Object.entries({
    aquisition:'acquisition', aquisitionmanager:'AcquisitionManager',
    excercise:'exercise', exersize:'exercise', exercize:'exercise', travle:'travel',
    travell:'travel', famliy:'family', freind:'friend', freinds:'friends',
    healh:'health', helath:'health', healtth:'health', cookng:'cooking',
    buisness:'business', bussiness:'business', gratitute:'gratitude', sucess:'success',
    writting:'writing', readng:'reading'
  }))
  // Only suggest an absent word when a single common topic is a close match.
  // Avoid guessing corrections for short labels, mixed scripts or proper names.
  const vocabulary = ('acquisition anniversary business cooking creativity education '+
    'exercise family finance friendship gratitude health history homework journal '+
    'language learning marketing meditation meeting nutrition parenting personal '+
    'photography reading relationship shopping success technology training travel '+
    'vacation wellness writing').split(' ')
  const related = [
    ['sickness','healthissue'],['physicalcheckup','annualcheckup'],['home','house'],
    ['film','movie'],['fitness','exercise'],['workout','exercise'],['books','reading'],
    ['mom','mother'],['dad','father'],['travel','旅行'],['cooking','做饭'],
    ['reading','阅读'],['family','家庭'],['exercise','运动'],['humor','幽默']
  ]
  const variants = new Map()
  for (const e of events) for (const name of Journal.entryTags(e.entryTags))
    variants.set(name,(variants.get(name)||0)+1)
  const groups = {spelling:[], duplicates:[], vague:[]}
  const names = [...variants].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]))
    .map(([name,count])=>({name,count,id:compact(name)}))
  function oneEdit(a,b) {
    if (Math.abs(a.length-b.length)>1 || a===b) return false
    let i = 0
    while (a[i]===b[i]) i++
    if (a.length!==b.length) return a.length>b.length ? a.slice(i+1)===b.slice(i) : a.slice(i)===b.slice(i+1)
    return a.slice(i+1)===b.slice(i+1) ||
      (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2))
  }
  const seen = new Set()
  for (const [i,a] of names.entries()) {
    let fix = corrections.get(a.id)
    if (!fix && /^[A-Za-z]{6,}$/.test(a.name) && !vocabulary.includes(a.id)) {
      const candidates = vocabulary.filter(word=>a.id!==word+'s' && oneEdit(a.id,word))
      if (candidates.length===1) fix = candidates[0]
    }
    if (fix && !names.some(b=>b.id===compact(fix))) {
      const to = /^[A-Z]/.test(a.name) ? fix[0].toUpperCase()+fix.slice(1) : fix
      groups.spelling.push({from:a,to,reason:'Possible misspelling. Check the suggested spelling.'})
    }
    if (broad.has(a.id)) groups.vague.push({from:a,to:'',reason:'This broad label may cover different subjects. Pick entries that share a more specific topic.'})
    for (let j=0;j<i;j++) {
      const b = names[j]
      let reason
      if (!a.id || !b.id) continue
      if (a.id===b.id) reason = 'Only capitalization, spacing or formatting differs.'
      else if (related.some(pair=>pair.includes(a.id) && pair.includes(b.id)))
        reason = 'Related topics. Keep both if the distinction matters.'
      else if (Math.min(a.id.length,b.id.length)>=5 && /^[a-z]+$/.test(a.id+b.id) && oneEdit(a.id,b.id))
        reason = 'One letter differs or two adjacent letters are reversed.'
      else continue
      const pair = JSON.stringify([a.name.toLowerCase(),b.name.toLowerCase()].sort())
      if (seen.has(pair)) continue
      seen.add(pair)
      const reverse = compact(corrections.get(b.id)||'')===a.id
      const [from,other] = reverse ? [b,a] : [a,b]
      groups.duplicates.push({from,other,to:other.name,reason})
    }
  }
  return groups
}
