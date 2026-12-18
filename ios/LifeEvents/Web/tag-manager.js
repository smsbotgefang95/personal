'use strict'

// One reviewed transaction per operation. Keep only the affected IDs and
// original field values for undo, never a second copy of journal text.
function createTagManager({ replica, btn, esc, cover, render, notify, main }) {
  const key = s => s.toLowerCase()
  const visible = data => data.events.filter(e =>
    e.entryType === 'journal' && !e.archived && !Journal.hidden(e, data))
  let source = '', target = '', search = '', alpha = false, preview, last, busy = false
  let converting = false, person = '', replacement = '', allowEmpty = false
  const tags = e => Journal.entryTags(e.entryTags)
  function index(events) {
    const map = new Map()
    for (const e of events) for (const name of tags(e)) {
      const k = key(name)
      if (!map.has(k)) map.set(k, {name, count: 0})
      map.get(k).count++
    }
    return map
  }
  function reset() {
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
  function show() {
    const {data} = replica.view
    const events = visible(data), list = index(events)
    cover('Tag Manager', list.size + ' tags · ' + events.length + ' visible journals · All years')
    const cancel = btn('tmCancel', 'Cancel', 'le-ghost')
    const wrap = html => '<div class="le-length tm">' + html + '</div>'
    if (preview) {
      const {rows, label, undo, revision} = preview
      const stale = replica.cache.revision !== revision || replica.cache.pending.length
      return wrap(`<h2>${esc(label)}</h2>
        <p>${rows.length} journal entries will change. ${preview.conversion ? 'Check the name and tags on each entry.' : 'Only tags will be updated.'}</p>
        <p class="le-mini">${undo ? 'Restores the original spelling and order.' : 'Undo is available on this device until the next tag operation or app reload.'}</p>
        ${stale ? '<p role="alert">Journal changed. Sync and preview again.</p>' : ''}
        <div class="le-row">${cancel}${preview.conversion && !undo ? btn('tmRevise','Edit choices','le-ghost') : ''}${btn('tmApply', busy ? 'Saving…' : undo ? 'Confirm undo' : 'Apply changes',
          'le-go', '', stale || busy ? 'disabled' : '')}</div>
        ${rows.map(r => `<article class="le-block"><small>${esc(r.date)}</small>
          <h3>${esc(r.title)}</h3><div>Before · ${esc(r.before || "Untagged")}</div>
          <strong>After · ${esc(r.after || "Untagged")}</strong>
          ${preview.conversion ? `<div>People before · ${peopleText(r.peopleBefore)}</div>
          <strong>People after · ${peopleText(r.peopleAfter)}</strong>` : ''}</article>`).join('')}`)
    }
    if (source) {
      const entry = list.get(key(source))
      if (!entry) return wrap('<p>Tag no longer available.</p>' + cancel)
      if (converting) return wrap(conversionForm(data,events,entry.count,cancel))
      return wrap(`<h2>#${esc(source)}</h2><p>Used in ${entry.count} journal entries.</p>
        <div class="le-block">${btn('tmConvert','Convert to People','le-ghost')}</div>
        <label>Rename or merge into<input id="tm-name" maxlength="100" value="${esc(target)}"
          placeholder="Enter a tag" autocapitalize="off" autocomplete="off"></label>
        <p class="le-mini">Choosing an existing tag merges the two. Duplicate tags appear only once.</p>
        <div class="le-row">${cancel}${btn('tmPreview','Preview changes','le-go')}</div>
        <h3>Merge into an existing tag</h3>
        <div class="tm-options">${[...list.values()].filter(t=>key(t.name)!==key(source))
          .sort((a,b)=>a.name.localeCompare(b.name)).map(t=>btn('tmPick',esc(t.name),'le-ghost',t.name)).join('')}</div>`)
    }
    const sorted = [...list.values()].sort((a,b)=>
      (!alpha && b.count-a.count) || a.name.localeCompare(b.name))
    return wrap(`${last ? '<div class="le-block">'+esc(last.label)+' · '+last.rows.length+' entries '+btn('tmUndo','Preview undo','le-ghost')+'</div>' : ''}
      <p>Select a tag to rename it, merge it or convert it to a person.</p>
      <input type="search" id="tm-search" aria-label="Search tags" placeholder="Search tags" value="${esc(search)}">
      <div class="le-row">${btn('tmSort',alpha?'Sort by usage':'Sort A–Z','le-ghost')}
      ${btn('untagged','Untagged ('+events.filter(e=>!tags(e).length).length+')','le-ghost')}</div>
      <p id="tm-empty" hidden>No matching tags</p>
      ${sorted.map(t=>btn('tmSelect','<span>#'+esc(t.name)+'</span><strong>'+t.count+' ›</strong>',
        'tm-item',t.name,key(t.name).includes(key(search))?'':'hidden')).join('')}`)
  }
  function input(el) {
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
    if (el.id === 'tm-name') target = el.value
    if (el.id !== 'tm-search') return
    search = el.value
    let count = 0
    for (const row of main.querySelectorAll('.tm-item')) {
      row.hidden = !key(row.dataset.value).includes(key(search.trim()))
      if (!row.hidden) count++
    }
    main.querySelector('#tm-empty').hidden = count > 0
  }
  function plan(undo) {
    const {revision, pending, data} = replica.cache
    if (pending.length) return notify('Sync pending edits before previewing.')
    const events = visible(data), list = index(events)
    const rows = []
    const conversion = undo ? last.conversion : converting
    let label
    const add = (e,after,peopleAfter) => rows.push({id:e.id, before:e.entryTags, after,
      ...(conversion ? {peopleBefore:e.people, peopleAfter} : {}),
      date:e.date || '', title:e.title || (e.notes || '').slice(0,60) || 'Journal entry'})
    if (undo) {
      const byId = new Map(events.map(e=>[e.id,e]))
      for (const r of last.rows) {
        const e = byId.get(r.id)
        if (!e || e.entryTags !== r.after || (conversion && !Journal.equal(e.people,r.peopleAfter))) return notify('Affected entries changed. Undo would overwrite edits.')
        add(e,r.before,r.peopleBefore)
      }
      label = 'Undo · ' + last.label
    } else if (conversion) {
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
      const merge = key(name)!==key(source) && list.has(key(name))
      const dest = merge ? list.get(key(name)).name : name
      label = (merge ? 'Merge' : 'Rename') + ' #' + source + ' → #' + dest
      for (const e of events) {
        const old = tags(e)
        if (!old.some(t=>key(t)===key(source) && t!==dest)) continue
        const next = old.map(t=>key(t)===key(source) ? dest : t)
        add(e,Journal.entryTags(next.join(',')).join(', '))
      }
    }
    if (!rows.length) return notify('No changes to preview.')
    preview = {rows, revision, label, undo, conversion}
    render()
  }
  async function act(action,value) {
    if (busy) return
    if (action==='tmCancel') reset()
    if (action==='tmRevise') preview = null
    if (action==='tmSelect') source = value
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
    if (action==='tmSort') alpha = !alpha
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
        if (p.conversion) {
          if (row.peopleAfter === undefined) delete updated.people
          else updated.people = row.peopleAfter
        }
        return updated
      })
      busy = true
      render()
      try {
        await replica.applyReviewed(revision,{...data,events})
        last = p.undo ? null : {label:p.label, conversion:p.conversion, rows:p.rows.map(({title,date,...fields})=>fields)}
        reset()
        notify(p.undo ? 'Original fields restored.' : p.conversion ? 'Tags and people updated.' : 'Tags updated.')
      } catch {
        preview = null
        notify('Could not confirm changes. Sync and check tags before trying again.')
      } finally { busy = false }
    }
    render()
  }
  return {show, act, input, reset}
}
