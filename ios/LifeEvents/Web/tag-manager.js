'use strict'

// One reviewed transaction per operation. Keep only the affected IDs and
// original tag strings for undo, never a second copy of journal text.
function createTagManager({ replica, btn, esc, cover, render, notify, main }) {
  const key = s => s.toLowerCase()
  const visible = data => data.events.filter(e =>
    e.entryType === 'journal' && !e.archived && !Journal.hidden(e, data))
  let source = '', target = '', search = '', alpha = false, preview, last, busy = false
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
    preview = null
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
        <p>${rows.length} journal entries will change. Only tags will be updated.</p>
        <p class="le-mini">${undo ? 'Restores the original spelling and order.' : 'Undo is available on this device until the next tag operation or app reload.'}</p>
        ${stale ? '<p role="alert">Journal changed. Sync and preview again.</p>' : ''}
        <div class="le-row">${cancel}${btn('tmApply', busy ? 'Saving…' : undo ? 'Confirm undo' : 'Apply changes',
          'le-go', '', stale || busy ? 'disabled' : '')}</div>
        ${rows.map(r => `<article class="le-block"><small>${esc(r.date)}</small>
          <h3>${esc(r.title)}</h3><div>Before · ${esc(r.before)}</div>
          <strong>After · ${esc(r.after)}</strong></article>`).join('')}`)
    }
    if (source) {
      const entry = list.get(key(source))
      if (!entry) return wrap('<p>Tag no longer available.</p>' + cancel)
      return wrap(`<h2>#${esc(source)}</h2><p>Used in ${entry.count} journal entries.</p>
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
      <p>Select a tag to rename it or merge it with another tag.</p>
      <input type="search" id="tm-search" aria-label="Search tags" placeholder="Search tags" value="${esc(search)}">
      <div class="le-row">${btn('tmSort',alpha?'Sort by usage':'Sort A–Z','le-ghost')}
      ${btn('untagged','Untagged ('+events.filter(e=>!tags(e).length).length+')','le-ghost')}</div>
      <p id="tm-empty" hidden>No matching tags</p>
      ${sorted.map(t=>btn('tmSelect','<span>#'+esc(t.name)+'</span><strong>'+t.count+' ›</strong>',
        'tm-item',t.name,key(t.name).includes(key(search))?'':'hidden')).join('')}`)
  }
  function input(el) {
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
    let label
    const add = (e,after) => rows.push({id:e.id, before:e.entryTags, after,
      date:e.date || '', title:e.title || (e.notes || '').slice(0,60) || 'Journal entry'})
    if (undo) {
      const byId = new Map(events.map(e=>[e.id,e]))
      for (const r of last.rows) {
        const e = byId.get(r.id)
        if (!e || e.entryTags !== r.after) return notify('Affected entries changed. Undo would overwrite edits.')
        add(e,r.before)
      }
      label = 'Undo · ' + last.label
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
    preview = {rows, revision, label, undo}
    render()
  }
  async function act(action,value) {
    if (busy) return
    if (action==='tmCancel') reset()
    if (action==='tmSelect') source = value
    if (action==='tmSort') alpha = !alpha
    if (action==='tmPick') target = value
    if (action==='tmPreview' || action==='tmPick') return plan(false)
    if (action==='tmUndo' && last) return plan(true)
    if (action==='tmApply' && preview) {
      const p = preview, {revision,data,pending} = replica.cache
      if (revision!==p.revision || pending.length) return notify('Sync and preview again.')
      const edits = new Map(p.rows.map(r=>[r.id,r.after]))
      const events = data.events.map(e=>edits.has(e.id) ? {...e,entryTags:edits.get(e.id)} : e)
      busy = true
      render()
      try {
        await replica.applyReviewed(revision,{...data,events})
        last = p.undo ? null : {label:p.label, rows:p.rows.map(({id,before,after})=>({id,before,after}))}
        reset()
        notify(p.undo ? 'Original tags restored.' : 'Tags updated.')
      } catch {
        preview = null
        notify('Could not confirm changes. Sync and check tags before trying again.')
      } finally { busy = false }
    }
    render()
  }
  return {show, act, input, reset}
}
