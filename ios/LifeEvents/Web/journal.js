;(() => {
  'use strict'
  const app = document.getElementById('le-journal'),
    $ = (s) => app.querySelector(s)
  const heading = $('#le-heading'),
    main = $('#le-content'),
    info = $('#le-status')
  const scroller = $('#le-scroll')
  let toast
  function notify(text) {
    clearTimeout(toast)
    info.textContent = text
    if (text)
      toast = setTimeout(() => {
        info.textContent = ''
      }, 2100)
  }
  const icons = {
    sync: 'M3 10a9 9 0 0 1 16-4l2 3m0-6v6h-6M21 14a9 9 0 0 1-16 4l-2-3m0 6v-6h6',
    finishFlag: 'M5 22V3m0 1c5-5 9 4 16 0v10c-7 4-11-5-16 0',
    trend: 'M3 4v16h18M6 15l5-6 4 3 6-8m-6 0h6v6',
    weekDots: 'M3 5h.1M9 5h.1M15 5h.1M21 5h.1M3 12h.1M9 12h.1M15 12h.1M21 12h.1M3 19h.1M9 19h.1',
    grid: 'M4 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM15 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM4 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM15 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z',
    journal:
      'M5.5 3H19q1 0 1 1v16q0 1-1 1H5.5Q3 21 3 18.5v-13Q3 3 5.5 3ZM8 3v18M3 7H1.8M3 12H1.8M3 17H1.8M12 7.5h4',
    mountain:'M12 2l10 19H2z M8 10l4 3 4-3',
    checklist:'M5 3h14v18H5zM8 9l1.5 1.5L12 7M14 9h2M8 15l1.5 1.5L12 13M14 15h2',
    calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 2v5m10-5v5M3 10h18m-13 5 2.8 2.6L16 13',
    plus: 'M12 5v14M5 12h14',
    left: 'm15 6-6 6 6 6',
    right: 'm9 6 6 6-6 6',
    down: 'm6 9 6 6 6-6',
    arrow: 'M4 12h16m-6-6 6 6-6 6',
    back: 'M20 12H4m6-6-6 6 6 6',
    close: 'm6 6 12 12M6 18 18 6',
    search: 'M17 10.5a6.75 6.75 0 1 1-13.5 0 6.75 6.75 0 1 1 13.5 0Zm-2 4.75 5.5 5.5',
    bookmark: 'M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.5L5 21V5Z',
    people:
      'M15 20v-1a4.5 4.5 0 0 0-4.5-4.5H6A4 4 0 0 0 2 18.6V20M12 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.6 3.6 0 0 1 0 7m2 3a5 5 0 0 1 4 5v1',
    clock: 'M3 11a9 9 0 1 1 2.4 7M3 5v6h6m3-4v5l3 2',
    pen: 'm4 16 12-12q1.5-1.5 3 0l1 1q1.5 1.5 0 3L8 20l-5 1 1-5Zm10-10 4 4M13 21h8',
    sun: 'M12 2v3M2 12h3m14 0h3m-10 7v3M5 5l2 2M5 19l2-2M17 7l2-2m-2 12 2 2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z',
    heart: 'M12 21 3.7 12.6C-1.8 6 7 0 12 6.5 17 0 25.8 6 20.3 12.6L12 21Z',
    health: 'M2 12h5l3-9 4 18 3-9h5',
    shieldCheck: 'M12 2L3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
    visionTarget: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 12h.01',
    book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
    work: 'M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM8 7V5q0-2 2-2h4q2 0 2 2v2M2 12q9 4 20 0m-10 0v3',
    money: 'M19 8V4L5 5a2 2 0 0 0 0 4h16v11H5q-2 0-2-2V7m18 6h-4v3h4',
    compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16.5 7.5l-3 6-6 3 3-6z',
    home: 'M2 11 12 3l10 8M5 10v10h5v-6h4v6h5V10',
    leaf: 'M3 21 14 10m-8 9C1 4 15 7 21 3c0 9-1 18-15 16Z',
    star: 'M12 2Q12 12 2 13q10 0 10 9 0-9 10-9Q12 12 12 2Zm7 0v6m-3-3h6',
    reviewList: 'M3 6l2 2 4-4M12 6h9M3 16l2 2 4-4M12 16h9',
    check: 'M4 12l5 5L20 6',
    compare: 'M3 4h18v16H3ZM12 4v16',
    merge: 'M5 20v-3q0-3 3-5l4-3V3m7 17v-3q0-3-3-5l-4-3M7 8l5-5 5 5',
  }
  const I = (key, size = 17) =>
    `<svg class="le-i" style="--isz:${size}px" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${key === 'weekDots' ? 4 : 1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`
  const esc = (x) =>
    String(x ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;')
  const btn = (act, html, cls = '', val = '', attr = '') =>
    `<button type="button" class="${cls} cursor-interaction" data-do="${act}" data-value="${esc(val)}" ${attr}>${html}</button>`
  const iconBtn = (act, ico, label, val = '', size = 18, cls = 'le-icon', attr = '') =>
    btn(act, I(ico, size), cls, val, `aria-label="${esc(label)}" ${attr}`)
  // Reorder display copies only, including older snapshots and filtered lists.
  const defaultAreas = window.lifeAreaOrder
  const orderAreas = window.orderLifeAreas
  // Life Area artwork. Each symbol uses a single compound path on a 24-unit grid.
  const areaArt = new Map([
    ['Health', ['#4da888','#2c6552','#9edbc6','M12 6C12 3 14 1 18 1Q17 6 12 6ZM12 7.7C3 3-1 13 5 21Q8 24 12 21Q16 24 19 21C25 13 21 3 12 7.7ZM8 14a1.2 2.6 0 1 0 2.4 0a1.2 2.6 0 1 0-2.4 0M13.6 14a1.2 2.6 0 1 0 2.4 0a1.2 2.6 0 1 0-2.4 0']],
    ['Character', ['#80539b','#633979','#cca6e4','M5 2H19V4H23C23 11 21 13 17 14L13.5 16V19H17L18 22H6L7 19H10.5V16L7 14C3 13 1 11 1 4H5ZM5 6H3Q3 10 6 11ZM19 6L18 11Q21 10 21 6Z']],
    ['Intellectual', ['#429ed4','#25618a','#95d5fa','M8 23V19H5Q4 19 4 17V15L1.5 14L4 9A9 9 0 1 1 20 15L19 17V23ZM12 4C9 3 7 5 8 7C5 8 7 12 10 11L12 13V9L10 8V6.5L12 7.5ZM13.5 4V10L16 8V9.7L13.5 12Q16 16 17 12C21 12 21 8 19 7Q19 3 13.5 4Z']],
    ['Career', ['#4d6eb1','#34538b','#a5c1fa','M3 3H21Q23 3 23 5V17Q23 19 21 19H15V21H18V22H6V21H9V19H3Q1 19 1 17V5Q1 3 3 3ZM3 5V15H21V5Z']],
    ['Financial', ['#e5b400','#755b00','#ffdf74','M12 1L23 7V8H1V7ZM3 9H6V18H3ZM8 9H11V18H8ZM13 9H16V18H13ZM18 9H21V18H18ZM2 19H22V20H2ZM1 21H23V23H1Z']],
    ['Love', ['#da413c','#a52c28','#ffaaa6','M12 22C9 20 1 14 1 8C1 1 9 0 12 5C15 0 23 1 23 8C23 14 15 20 12 22Z']],
    ['Parent', ['#da367b','#a41d57','#ff9fc6','M3 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0M17 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0M10.5 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M0 13L3 7H7L10.8 13H13.2L17 7H21L24 13L22.4 14L20 10V14L22 22H20L19 16L17 22H15L18 14V10L14 15L14.8 22H13L12 18L11 22H9.2L10 15L6 10V14L9 22H7L5 16L4 22H2L4 14V10L1.6 14Z']],
    ['Social', ['#e25f73','#a03549','#ffacba','M2 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M1 21V15Q1 10 5 10C9 10 8 16 12 16C16 16 15 10 19 10Q23 10 23 15V21H16V17Q12 20 8 17V21Z']],
    ['Emotional', ['#83be63','#416b2d','#bce79e','M0 5L12 2L14 10Q15 16 9 19Q3 19 2 13ZM3 9L6 8L5 7L3 7.5ZM8 7.5L11 7L10 5.7L8 6ZM5 12Q9 18 12 10ZM14 5L24 8L22 16Q20 23 14 22L11 20Q17 16 15.5 10ZM16.5 10L19 11L19 9.5L17 9ZM20 11L22 12V10L20.5 10ZM14.5 18Q18 16 20 20Q19 13 14.5 18Z']],
    ['Spiritual', ['#59529d','#453d81','#bcb5ff','M9.5 4a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M1 9L5 12L9 8H15L19 12L23 9L24 11L19 15L15 12V17H21Q22 19 19 20L12 22L5 20Q2 19 3 17H9V12L5 15L0 11Z']],
    ['Quality of Life', ['#ed8934','#934708','#ffc38e','M1.65 12a10.35 10.35 0 1 0 20.7 0a10.35 10.35 0 1 0-20.7 0ZM7 12a5 10.35 0 1 0 10 0a5 10.35 0 1 0-10 0ZM12 1.65v20.7M1.65 12h20.7M3 7h18M3 17h18',1.25]],
    ['Life Vision', ['#80899b','#4e586b','#c5ccdb','M11 1H13V3H20L23 6L20 9H13V11H20V17H13V21H17V23H7V21H11V17H4L1 14L4 11H11V9H4V3H11Z']]
  ])
  const areaSymbol = ([color,,,path,strokeWidth], size) =>
    `<svg class="le-i le-area-symbol" style="--isz:${size}px" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" aria-hidden="true"><path ${strokeWidth ? `fill="none" stroke="${color}" stroke-width="${strokeWidth}"` : 'fill-rule="evenodd"'} d="${path}"/></svg>`
  // End Life Area artwork
  function areaAccent(name) {
    const paint = areaArt.get(name)
    return paint ? ' data-area-accent style="--area-accent:'+paint[0]+';--area-ink:light-dark('+paint[1]+','+paint[2]+');--area-text:light-dark('+paint[0]+','+paint[2]+')"' : ''
  }
  window.lifeAreaAccent = areaAccent
  window.lifeAreaColor = name => areaArt.get(name)?.[0]
  window.lifeAreaIcon = name => areaArt.has(name) ? areaSymbol(areaArt.get(name), 17) : ''
  const areaLabel = name => areaArt.has(name)
    ? `<span class="area-name"${areaAccent(name)}>${esc(name)}</span>` : esc(name)
  window.lifeAreaLabel = areaLabel
  const paintKey = [...areaArt.values()]
  function areaPaint(i) {
    const known = areaArt.get(areas[i])
    if (known) return known
    // Imported names can appear at different positions on different devices.
    const name = areas[i]
    if (!name) return paintKey[Math.max(0, i) % paintKey.length]
    let hash = 0
    for (const ch of name.normalize('NFC')) hash = (hash * 31 + ch.codePointAt(0)) >>> 0
    return paintKey[hash % paintKey.length]
  }
  const ac = (a) =>
    `--dot:${areaPaint(a)[0]};--tint:light-dark(${areaPaint(a)[1]},${areaPaint(a)[2]})`
  const primaryTabs = {today:'Today',foundation:'Foundation',assessment:'Assessment',dashboard:'Planning',reviews:'Review',timeline:'Journal'}
  const navs = {...primaryTabs,areas:'Life Areas',people:'People',sync:'Journal sync'}
  const uniq = (arr) => [...new Set(arr)]
  const num = (n, noun, pl = noun + 's') => n + ' ' + (n === 1 ? noun : pl)
  const memories = (n) => num(n, 'memory', 'memories')
  const ordered = () => stories
  const years = () => uniq(months().map((m) => m.slice(0, 4)))
  const months = () => monthIndex
  const byPeriod = (p) => ordered().filter((x) => x.period.startsWith(p))
  const byPerson = (p) => personMap.get(p) || []
  const byTopic = (t) => ordered().filter((x) => x.topic === t)
  const people = () => personIndex
  const names = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ]
  const mo = (p) => names[Number(p.slice(5, 7)) - 1] || 'Yearly notes'
  const monthLabel = (p) => mo(p) + ' ' + p.slice(0, 4)
  const longdate = (d) => mo(d) + ' ' + Number(d.slice(8)) + ', ' + d.slice(0, 4)
  function reviewTitle(raw) {
    const d = raw.focusDate
    if (d && raw.title === '每日回顾 · ' + longdate(d))
      return '每日回顾 · ' + d.slice(5, 7) + '/' + d.slice(8) + '/' + d.slice(0, 4)
    return raw.title
  }
  const day = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })
  const totals = (items) =>
    memories(items.length) + ' across ' + num(uniq(items.flatMap((e) => e.tags)).length, 'life area')
  const get = (id) => stories.find((x) => x.id === id)
  const label = (s, small = false) => `<span class="${small ? 'le-mini' : 'le-kicker'}">${esc(s)}</span>`
  const badgePaint = id => `${ac(id)};--area-ink:var(--tint);--area-bg:color-mix(in srgb, var(--dot) 13%, light-dark(white, var(--paper)))`
  const areaIcon = (a, size = 17) => areaSymbol(areaPaint(a), size)
  const tag = (a) =>
    btn('area', areaIcon(a) + esc(areas[a]), 'le-tag', a, `style="${badgePaint(a)}"`)
  const star = (x) =>
    iconBtn(
      'bookmark',
      'bookmark',
      x.fav ? 'Remove bookmark' : 'Bookmark this memory',
      x.id,
      18,
      'le-icon le-star',
      `aria-pressed="${x.fav}"`,
    )
  const journalTime = (x) => {
    if (!x.journal && browser) return ''
    const t = x.raw.entryTime
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return ''
    const hour = Number(t.slice(0, 2))
    return (hour % 12 || 12) + t.slice(2) + (hour < 12 ? ' AM' : ' PM')
  }
  const journalLabel = (x) => {
    const time = journalTime(x)
    return time ? 'Journal · ' + time : 'Journal'
  }
  const untagged = () => ordered().filter(x => !x.entryTags.length)
  function tagNames() {
    const counts = new Map()
    for (const {name} of window.relationshipCatalog(replica.view.data) || []) {
      const key = name.toLowerCase()
      counts.set(key,{name,key,count:0})
    }
    for (const x of stories) for (const name of x.entryTags) {
      const key = name.toLowerCase()
      if (!counts.has(key)) counts.set(key, {name, key, count: 0})
      counts.get(key).count++
    }
    const options = [...counts.values()].sort((a,b) => b.count-a.count || a.key.localeCompare(b.key))
    return options.map(option => option.name)
  }
  function tagAreaPaint(name) {
    const id = areas.indexOf(name)
    return areaArt.get(name) || areaPaint(id)
  }
  function paintTagArea(el,name) {
    const paint = tagAreaPaint(name)
    el.style.setProperty('--area', paint[0])
    el.insertAdjacentHTML('afterbegin',areaSymbol(paint,19))
  }
  function mountTags(container, value, required, names = tagNames()) {
    return window.JournalPeople.mount(container, {
      recentEntries: () => stories, tagMode: true, tagPaths: hierarchy.paths, tagAreas,
      paintFilter: paintTagArea,
      label: required ? 'Tags (required)' : 'Tags',
      value, names,
    })
  }
  function timelineTags(item, {suggestion = '', onSave} = {}) {
    const raw = item.raw
    const host = document.createElement('div')
    host.hidden = true
    main.append(host)
    const picker = mountTags(host, suggestion || raw.entryTags || '', true)
    const dialog = picker.browseTags()
    const done = dialog.querySelector('.lp-top button')
    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.textContent = 'Cancel'
    cancel.onclick = () => dialog.close()
    dialog.querySelector('.lp-top').prepend(cancel)
    dialog.addEventListener('close', () => host.remove(), {once:true})
    const warning = document.createElement('span')
    warning.setAttribute('role','alert')
    const tools = dialog.querySelector('.lp-tools')
    const searchRow = document.createElement('div')
    tools.replaceWith(searchRow)
    searchRow.append(tools, warning)
    host.addEventListener('input', () => { warning.hidden = true })
    warning.hidden = true
    function warn(message) {
      warning.textContent = message
      warning.hidden = false
    }
    done.onclick = async () => {
      const entryTags = picker.value()
      if (entryTags === (raw.entryTags || '')) return dialog.close()
      const tags = Journal.entryTags(entryTags)
      if (!tags.length) return warn('Add at least one tag before saving.')
      if (drafts['edit:'+item.id]?.fields?.entryTags != null)
        return warn('Finish the existing tag draft in Edit entry before changing tags here.')
      if (onSave) {
        // Review includes imported memories. Keep their original life areas intact.
        const current = replica.view.data.events.find(e => e.id === raw.id)
        if (!current || current.archived || current.entryTags !== raw.entryTags || Journal.hidden(current, replica.view.data))
          return warn('Memory changed. Cancel and reopen the entry.')
        if (Journal.hidden({...current,entryTags}, replica.view.data)) return warn('Choose a visible tag.')
        return saveTimelineSelection(dialog, raw, {entryTags}, warn, onSave)
      }
      const linked = [...new Set(tags.map(t => tagAreas.get(t.toLowerCase())).filter(Boolean))]
      if (!linked.length) return warn('Choose a tag linked to a life area.')
      const area = linked.includes(raw.area) ? raw.area : linked[0]
      const fields = {entryTags, area, areas:[area,...linked.filter(a => a !== area)], areasFromTags:true}
      if (Journal.hidden({...raw,...fields}, replica.view.data)) return warn('Choose a visible tag.')
      return saveTimelineSelection(dialog, raw, fields, warn)
    }
  }
  async function saveTimelineSelection(dialog, raw, fields, warn, onSave) {
    if (dialog.inert) return
    dialog.inert = true
    try {
      await replica.enqueue(Journal.patch(raw, fields), !browser && !!fields.journalFiles)
    } catch {
      dialog.inert = false
      return warn('Couldn’t save changes. Please try again.')
    }
    onSave?.(fields.entryTags)
    replica.sync(!browser)
    dialog.close()
    if (browser || !fields.journalFiles) render(scroller.scrollTop)
  }
  function timelinePeople(item) {
    const raw = item.raw
    const dialog = document.createElement('dialog')
    dialog.className = 'lp-browser lp-people-only'
    dialog.setAttribute('aria-label','Select people')
    dialog.innerHTML = `<div class="lp-top">
      <button type="button">Cancel</button><strong>Select people</strong>
      <button type="button" autofocus>Done</button>
    </div><div id="le-people"></div>`
    const [cancel, done] = dialog.querySelectorAll('button')
    const picker = window.JournalPeople.mount(dialog.querySelector('#le-people'), {
      value: raw.people ?? '', names: personIndex, aliases: replica.cache.data.peopleAliases,
      displayPerson: name => PeopleMerge.resolve(replica.cache.data, name),
    })
    const query = dialog.querySelector('#le-person-query')
    query.placeholder = 'Search or add a person'
    const warn = message => { dialog.querySelector('#le-person-hint').textContent = message }
    cancel.onclick = () => dialog.close()
    dialog.onclose = () => dialog.remove()
    done.onclick = () => {
      if (!picker.validate()) return
      const people = picker.value()
      if (people === (raw.people ?? '')) return dialog.close()
      const draft = drafts['edit:'+item.id]
      if (draft?.people != null && draft.people !== (draft.base?.people ?? ''))
        return warn('Finish the existing people draft in Edit entry before changing people here.')
      return saveTimelineSelection(dialog, raw, {people}, warn)
    }
    main.append(dialog)
    dialog.showModal()
    query.dispatchEvent(new Event('browsePeople'))
  }
  function mountTagSuggestions() {
    const input = main.querySelector('input[name="entryTags"]')
    if (!input) return
    const required = isJournalEditor() || state.view === 'fwEvening'
    const container = document.createElement('div')
    input.closest('label').replaceWith(container)
    input.type = 'hidden'
    const names = tagNames()
    const picker = mountTags(container, input.value, required, names)
    let catalogKey = JSON.stringify(window.relationshipCatalog(replica.view.data))
    container.addEventListener('journal-catalog', () => {
      const catalog = window.relationshipCatalog(replica.view.data)
      const next = JSON.stringify(catalog)
      if (next === catalogKey) return
      picker.refreshTags(resolveTagAreas(catalog).catalog, tagGraph(catalog).paths)
      catalogKey = next
    })
    container.classList.add('le-tag-picker')
    container.append(input)
    const query = container.querySelector('input[role=combobox]')
    query.setAttribute('aria-required', String(required))
    // Preserve a final typed tag when Done is tapped without pressing Return.
    container.addEventListener('input', event => {
      if (event.target !== input)
        input.value = Journal.entryTags([picker.value(), query.value].join(',')).join(', ')
    })
    if (editor?.syncAreas) {
      const sync = () => editor.syncAreas(input.value)
      container.addEventListener('input', sync)
      sync()
    }
    if (!required || browser) return
    const form = input.form
    const fields = [...form.querySelectorAll(state.view === 'fwEvening'
      ? 'textarea[name^="answer"]' : '[name="title"],textarea[name="notes"]')]
    const panel = document.createElement('section')
    panel.className = 'le-tag-ideas'
    panel.setAttribute('aria-label','Suggested Tags')
    panel.innerHTML = '<strong>Suggested Tags</strong><span class="le-mini">Tap to add</span><div></div>'
    container.append(panel)
    const buttons = panel.querySelector('div')
    const editing = state.view === 'edit' ? state.ref : null
    const source = stories
    let matches = [], timer
    function display() {
      const selected = new Set(Journal.entryTags(input.value).map(n=>n.toLowerCase()))
      buttons.replaceChildren()
      for (const name of matches.filter(n=>!selected.has(n.toLowerCase())).slice(0,4)) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = '#' + name
        button.setAttribute('aria-label','Add suggested tag ' + name)
        button.onclick = () => picker.suggestTag(name)
        buttons.append(button)
      }
      panel.hidden = !buttons.childElementCount
    }
    function refresh() {
      if (!panel.isConnected) return
      matches = JournalTagSuggestions.find(source,names,editing,fields.map(f=>f.value).join('\n'))
      display()
    }
    function schedule(event) {
      clearTimeout(timer)
      matches = []
      panel.hidden = true
      if (!event.isComposing) timer = setTimeout(refresh,250)
    }
    for (const field of fields) {
      field.addEventListener('input',schedule)
      field.addEventListener('compositionend',schedule)
    }
    container.addEventListener('input',display)
    refresh()
  }
  const labelOrder = new Intl.Collator(undefined, { sensitivity: 'accent' })
  const sortedLabels = values => [...values].sort(labelOrder.compare)
  const sortedAreaIds = ids => orderAreas(ids, i => areas[i])
  function cardPaths(x, areaIds, selected) {
    const highlight = (html, active) => active ? '<strong>' + html + '</strong>' : html
    const groups = new Map(areaIds.map(id => [id, []]))
    const loose = []
    const chip = name => highlight(btn('entryTag', '#' + esc(name), 'le-tag le-entry-tag', name),
      selected?.[0].has(name.normalize('NFC').toLowerCase()))
    const area = id => highlight(tag(id), selected?.[1].has(areas[id]))
    for (const name of sortedLabels(hierarchy.specific(x.entryTags))) {
      const id = areas.indexOf(tagAreas.get(name.toLowerCase()))
      const group = groups.get(id) || loose
      for (const path of hierarchy.paths(name)) group.push(path.map(chip))
    }
    const trail = (parts, id) => `<span class="le-trail"${id == null ? '' : ` style="${badgePaint(id)}"`}>` + parts.map((part,i) =>
      i ? '<span class="le-step"><span aria-hidden="true">›</span>' + part + '</span>' : part
    ).join('') + '</span>'
    return [...groups].map(([id, paths]) => paths.length
      ? paths.map(path => trail([area(id), ...path], id)).join('')
      : area(id)).join('') + loose.map(path => trail(path)).join('')
  }
  const pagePaths = {
    photo:'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M16 8a1 1 0 1 0 0 .1',
    place:'M3 11 21 3l-8 18-2-8z',
    people:'M15 21v-2a6 5 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 4a3 3 0 0 1 0 6 M17 14q5 1 5 6',
    areas:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M16 8l-2.5 5.5L8 16l2.5-5.5z',
    trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    details:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    more:'M5 12h.5 M12 12h.5 M19 12h.5',
    tags:'M3 3h9l10 10-9 9L3 12z M8 8h.1'
  }
  function pageIcon(name, size) {
    return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${pagePaths[name]}"/></svg>`
  }
  function timelineShortcut(x, name, label, icon = pageIcon(name, 19), action = 'quick-'+name) {
    return btn(action, icon, 'le-icon', x.id, 'aria-label="'+label+'" title="'+label+'"')
  }
  function timelineTools(x) {
    const quick = (...args) => timelineShortcut(x, ...args)
    const direct = !browser
    const formats = direct ? '<div class="le-format" role="group" aria-label="Formatting">' +
      timelineFormatButtons().map(([name,label,command]) =>
        btn('quick-style-'+command,'<span>'+label+'</span>','',x.id,'aria-label="'+name+'" title="'+name+'"')
      ).join('') + '</div>' : quick('format','Formatting','Aa')
    return '<div class="le-entry-tools le-timeline-tools'+(direct ? ' le-direct-tools' : '')+'">' + formats + '</div>'
  }
  function timelineMenu(x) {
    const option = (action, label) => btn(action, label, 'le-entry-option', x.id)
    const back = state.returnEntry === x.id ? option('back','Back to previous screen') : ''
    return entryActions(x, back + option('quick-photo','Add photo') + option('quick-place','Location') +
      option('quick-date','Date and time') +
      option('bookmark', x.fav ? 'Remove bookmark' : 'Bookmark') + option('quick-more','Additional details'))
  }
  function entryActions(x, extra = '') {
    return `<details class="le-entry-actions">
      <summary aria-label="Entry actions">⋯</summary>
      <div>${extra}${btn('entryHistory','Entry history','le-entry-option',x.id)}
        ${btn('archive','Archive','le-entry-option',x.id)}
        ${btn('askDelete','Delete','le-entry-option le-delete',x.id)}</div>
    </details>`
  }
  function entryLinks(x, people) {
    // Keep the primary area first in the model for the entry accent.
    const areaIds = sortedAreaIds(x.tags)
    return `${cardPaths(x, areaIds)}${x.journal && !x.entryTags.length ? btn('edit', '+ Add tag', 'le-missing-tag', x.id) : ''}${x.topic ? btn('topic', esc(x.topic), 'le-topic', x.topic) : ''}${people}`
  }
  const isReviewEntry = raw => Boolean(raw?.focusDate || raw?.reviewPeriod)
  function entryFooter(x, shortcuts = false) {
    const review = isReviewEntry(x.raw)
    if (shortcuts) {
      return `<div class="le-cats le-entry-links">
        <div class="le-link-row">${timelineShortcut(x,'tags','Tags')}<div class="le-link-values">${entryLinks(x,'')}</div></div>
        ${review ? peerRow(x,false) : `<div class="le-link-row">${timelineShortcut(x,'people','People')}${peerRow(x,false)}</div>`}
      </div>`
    }
    return `<div class="le-cats le-entry-links">${entryLinks(x, peerRow(x,!review))}</div>`
  }
  function tags(x, actions = false, separateLinks = false) {
    const time = journalTime(x)
    return `<div class="le-meta"><div class="le-cats">${time ? label(time, true) : ''}${separateLinks ? '' : entryLinks(x, '')}</div>${actions ? '<div class="le-entry-tools">'+(x.journal || inlineMemory() ? '' : btn('edit', I('pen', 16) + 'Edit', 'le-ghost', x.id))+star(x)+entryActions(x)+'</div>' : star(x)}</div>`
  }
  // Labels are display text only. Navigation, aliases and saved fields use raw names.
  let circleLabels = new Map(), explorerLabels = new Map()
  const relationshipsFor = name => circleLabels.get(name) || []
  const personWithLabels = (name, labels) => {
    const label = labels.join(' · ')
    return label ? name + ' (' + label + ')' : name
  }
  const journalPerson = name => personWithLabels(name, relationshipsFor(name))
  const peerRow = (x, showIcon = true, selected) =>
    x.people.length
      ? `<div class="le-peers">${showIcon ? I('people', 16) : ''}<span class="le-names"${x.tags?.length === 1 ? ` style="${ac(x.tags[0])};--person-color:var(--tint)"` : ''}>${sortedLabels(x.people).map((p) => btn('person', selected?.has(p) ? '<strong>'+esc(p)+'</strong>' : esc(p), 'le-person', p)).join('')}</span></div>`
      : ''
  const bulletNotes = Journal.bulletNotes
  const noteHTML = (text) =>
    esc(bulletNotes(text)).replace(/^[ \t]*(•[ \t]*|[-*][ \t]+)/gm, '<span class="le-marker">$1</span>')
  const prose = (x, text) => {
    if (!x.journal && !x.raw.noteFormat) return noteHTML(text)
    if (Journal.styledReview(x.raw.reviewPeriod?.kind) && !x.raw.noteFormat) return Journal.answerHTML(text,esc)
    if (x.raw.focusDate && !x.raw.noteFormat) {
      const reflection = Journal.reflectionHTML(text, esc)
      if (reflection) return reflection
    }
    const html = x.raw.noteFormat ? renderJournalText(text, x.raw.noteFormat, esc, false, x.raw) : esc(text)
    // A single Return and older blank-line separators each get one gap.
    return html.replace(/\r?\n(?:[ \t]*\r?\n)*/g, '<span class="le-paragraph-gap"></span>')
  }
  // Keep the original note for searching, editing and existing book sources.
  const displayNote = x => x.raw.focusDate
    ? Journal.dailyText(x.raw,replica.view.data.focus?.['day:'+x.raw.focusDate]).body : x.note
  const excerpt = x => displayNote(x) || (x.raw.focusDate ? x.lesson : '')
  // Use the same editable nodes before and after focus. WebKit owns hit
  // testing, text selection, IME composition and the undo stack.
  function timelineBody(x) {
    const draft = drafts['edit:'+x.id]
    const notes = draft?.fields.notes ?? (x.raw.focusDate ? Journal.withoutDailyLesson(x.raw) : x.raw.notes) ?? ''
    const format = draft?.noteFormat ?? (draft?.formatted ? 'markdown' : x.raw.noteFormat)
    return `<div class="le-note le-texttap le-rich" data-timeline-body="${esc(x.id)}"
      role="textbox" aria-label="${esc(x.title)}" aria-multiline="true" contenteditable="true">${renderJournalText(notes.replace(/\r\n?/g,'\n'),format,esc,true,x.raw)}</div>`
  }
  const titleSegments = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  const titleEmoji = /[\p{Emoji_Presentation}\uFE0F\u20E3]/u
  const storyTitle = title => {
    if (!titleEmoji.test(title)) return esc(title)
    return Array.from(titleSegments.segment(title), ({ segment }) =>
      titleEmoji.test(segment) ? `<span class="le-title-emoji">${esc(segment)}</span>` : esc(segment)
    ).join('')
  }
  function inlineStory(x, writing, links) {
    return `<article class="le-inline-story le-detail">
      <div class="le-item">
        <div class="le-split le-detail-header">${tags(x,true,true)}</div>
        ${writing}<div class="le-memory-map"></div>
        <details class="le-saved-links"><summary>Saved memory links</summary>${entryFooter(x)}${links}</details>
      </div></article>`
  }
  const timelineStamp = (date, time) => date
    ? `${Number(date.slice(8))}<small>${day(date)}</small>${time ? `<span class="le-story-time">${time}</span>` : ''}`
    : ''
  function reviewEntry(x, i, suggestions) {
    const footer = `<div class="le-cats le-entry-links"><div class="le-link-row">
      ${timelineShortcut(x,'tags','Tags',undefined,'urTags')}

    </div></div>${suggestions}${btn('edit','Open full editor','le-missing-tag',x.id)}`
    return entry(x, {i, footer})
  }
  const entry = (x, review) => {
    if (state.timelineEdit && state.ref === x.id) {
      return inlineStory(x, create(), btn('memoryDetail','View memory','le-ghost',x.id) + memoryLinks(x, true))
    }
    const quick = timelineNote(x) && !browser && state.view === 'timeline'
    const webText = browser && x.journal && state.view === 'timeline' &&
      !reviewKinds.includes(x.raw.reviewPeriod?.kind)
    const actions = webText ? entryActions(x,
      btn('edit','Edit entry','le-entry-option',x.id) +
      btn('bookmark',x.fav ? 'Remove bookmark' : 'Bookmark','le-entry-option',x.id)) : star(x)
    const text = review ? x.note : excerpt(x)
    const time = journalTime(x)
    const label = time && state.view==='timeline'
      ? '<small hidden>'+esc(x.date)+'</small><span class="le-story-time">'+esc(time)+'</span>'
      : timelineStamp(x.date, time)
    const stamp = meta.has(x.id)
      ? `<time class="le-date" datetime="${esc(x.period.slice(0,4))}"><small>${esc(x.period.slice(0,4))}</small></time>`
      : `<time class="le-date" datetime="${x.date}">${quick && x.journal
          ? btn('quick-date', label, 'le-edit-stamp', x.id,
              `title="Edit date and time" aria-label="Edit date and time, ${esc(x.date)} ${esc(time || '')}"`)
          : label}</time>`
    return `<article ${review ? `data-ur-row="${review.i}" ` : ''}class="le-story${quick || x.journal || x.raw.noteFormat ? ' le-prose' : ''}" style="${ac(x.tags[0] ?? 0)}">${stamp}<div class="le-item"><div class="le-story-heading"><h3>${btn('read', storyTitle(quick && !x.journal && x.raw.title ? x.raw.title : x.title), 'le-open', x.id)}</h3>${quick ? timelineMenu(x) + timelineTools(x) : review ? '' : actions}</div>${webText || quick && (!state.timelineEdit || textSurface) ? timelineBody(x) : text && x.title !== text.trim() ? btn('read', prose(x, text.startsWith(x.title + '\n') ? text.slice(x.title.length + 1) : text), 'le-note le-texttap', x.id) : ''}${mediaGrid(x.raw, false, quick)}${review?.footer ?? entryFooter(x, quick)}</div></article>`
  }
  function compact(x, show = false, lesson = false, action = 'read') {
    return btn(
      action,
      `<span><span class="le-mini">${esc(displayDate(x))}${x.journal ? ' · ' + journalLabel(x) : ''}</span><span class="le-name">${esc(x.title)}</span>${show ? `<span class="le-quote">${lesson ? esc(x.lesson || x.next) : prose(x, excerpt(x))}</span>` : ''}</span>${I('right', 16)}`,
      'le-compact',
      x.id,
    )
  }
  const pick = (id, values, value, aria, fn = (v) => v, custom = false) =>
    `<select id="le-${id}" class="${custom ? '' : 'le-select'}" aria-label="${aria}">${values.map((v) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(fn(v))}</option>`).join('')}</select>`
  const periodChooser = (type, values, active, fn, what) =>
    `<div class="le-datebar"><h1><label class="le-picker"><span aria-hidden="true">${esc(fn(active))}</span>${I('down', 19)}${pick(type, values, active, 'Choose ' + what, fn, true)}</label></h1><div class="le-when">${iconBtn('earlier', 'left', 'Previous recorded ' + what, type, 17, 'le-circle', values.indexOf(active) === values.length - 1 ? 'disabled' : '')}${iconBtn('later', 'right', 'Next recorded ' + what, type, 17, 'le-circle', !values.indexOf(active) ? 'disabled' : '')}</div></div>`
  const cover = (title, sub, custom = false) => {
    heading.innerHTML =
      (custom ? title : `<h1>${esc(title)}</h1>`) + (sub ? `<p class="le-deck">${esc(sub)}</p>` : '')
  }
  const yearSelect = () => pick('year', years(), state.year, 'Year')
  const allByYear = () => byPeriod(state.year)
  const link = (a, t, v = '') => btn(a, esc(t) + I('arrow', 15), 'le-link', v)
  function reflect(period) {
    const note = reflections[period]
    const month = period.length === 7
    const prompt = month
      ? 'What would you make time for again?'
      : 'Which choice would you make again, and why?'
    return `<div class="le-reflect"><div class="le-rhead le-row">${I('pen', 16)}${month ? mo(period) : period} reflection</div><p>${esc(note || prompt)}</p>${link('reflect', note ? 'Edit reflection' : 'Write a reflection', period)}</div>`
  }
  const personNameOrder = new Intl.Collator(undefined, { sensitivity: 'base' })
  function memoryPreview(entries) {
    const latest = entries[0]
    return latest ? memories(entries.length)+' · Latest memory · '+displayDate(latest)+
      (latest.title ? ' · '+latest.title : '') : 'No memories yet'
  }
  // Names joined by a reviewed merge retain their own preferences for Undo.
  function personCard(name) {
    const cards = replica.view.data.peopleCards
    if (!cards) return {}
    const current = cards['person:'+name] || {}
    const prior = formerNames(name).map(old=>cards['person:'+old]).filter(Boolean)
    return {
      favorite: current.favorite ?? prior.some(card=>card.favorite),
      photo: Object.hasOwn(current,'photo') ? current.photo : prior.find(card=>card.photo)?.photo
    }
  }
  async function savePersonCard(name,field,value) {
    if (state.view !== 'people' || !personMap.has(name) || saving) return
    const id = 'person:'+name
    const before = replica.view.data.peopleCards?.[id]?.[field] ?? null
    const offset = scroller.scrollTop
    const popular = $('#le-directory details')
    if (popular) state.peopleCollapsed = !popular.open
    if (await savePlanEdit({type:'personCard',id,field,before,value})) render(offset)
  }
  async function choosePersonPhoto(input) {
    const file = input.files[0]
    if (!file) return
    input.value = ''
    const name = input.dataset.person
    if (file.size > 25000000 || !/^image\/(jpeg|png|webp)$/i.test(file.type))
      return notify('Choose a JPEG, PNG or WebP photo under 25 MB.')
    try {
      const image = new Image()
      image.src = await new Promise((resolve,reject)=>{
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 160
      const ctx = canvas.getContext('2d')
      const w = image.naturalWidth, h = image.naturalHeight, side = Math.min(w,h)
      ctx.fillStyle = '#fff'
      ctx.fillRect(0,0,160,160)
      ctx.drawImage(image,(w-side)/2,(h-side)/2,side,side,0,0,160,160)
      let photo = canvas.toDataURL('image/jpeg',0.78)
      if (photo.length > 24000) photo = canvas.toDataURL('image/jpeg',0.48)
      if (!input.isConnected || state.peoplePreview !== name) return notify('Reopen the person and choose the photo again.')
      if (photo.length > 24000) return notify('Try a smaller photo.')
      await savePersonCard(name,'photo',photo)
    } catch { notify('Could not load this photo. Try a JPEG or PNG.') }
  }
  function relationshipDot(label) {
    let hash = 0
    for (const char of label) hash = (hash*31 + char.codePointAt(0)) % 360
    return '<i aria-hidden="true" class="people-dot" style="--hue:'+hash+'"></i>'
  }
  function personPreview(name,entries,card) {
    const recent = entries.slice(0,3).map(entry=>btn('read',
      '<span>'+esc(displayDate(entry))+'</span>'+esc(entry.title || 'Untitled memory'),'people-memory',entry.id)).join('')
    return `<div class="people-preview">
      <div class="people-actions"><strong>${esc(name)}</strong>
        ${btn('peopleFavorite',I('heart',15)+(card.favorite?'Favorited':'Favorite'),'le-ghost',name,'aria-pressed="'+!!card.favorite+'"')}
        <label class="people-photo">${card.photo?'Change photo':'Add photo'}<input type="file" data-person="${esc(name)}" accept="image/jpeg,image/png,image/webp"></label>
        ${card.photo ? btn('peopleRemovePhoto','Remove photo','le-link',name) : ''}
      </div>
      <div class="people-recent" aria-label="Latest memories">${recent || '<p class="le-mini">No memories yet</p>'}</div>
    </div>`
  }
  function directoryResults() {
    const query = (state.peopleFilter || '').trim()
    const pattern = query && new RegExp('(' + query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'iu')
    const highlight = text => pattern ? text.split(pattern).map((part,i) =>
      i % 2 ? '<mark>'+esc(part)+'</mark>' : esc(part)).join('') : esc(text)
    const names = people()
    const list = names.filter(name => {
      const labels = explorerLabels.get(name) || []
      return (!state.favoritesOnly || personCard(name).favorite) &&
        (state.peopleUnassigned ? !labels.length : !state.peopleGroup || labels.includes(state.peopleGroup))
    })
    // The index is already ranked by visible memory count. Sort only the directory.
    const favorites = query || state.favoritesOnly ? [] : list.filter(name=>personCard(name).favorite).sort(personNameOrder.compare)
    const pinned = favorites.length ? `<div class="people-pinned" role="group" aria-label="Favorites">
      ${I('heart',16)}${favorites.map(name=>btn('person',esc(name),'',name,'title="'+esc(memoryPreview(byPerson(name)))+'"')).join('')}
    </div>` : ''
    const frequent = query || state.favoritesOnly ? [] : list.filter(name => byPerson(name).length).slice(0,10)
    const popular = frequent.length ? `<details class="tm-popular" ${state.peopleCollapsed ? '' : 'open'}>
      <summary>Most Mentioned</summary><div>${frequent.map(name => {
        const entries = byPerson(name)
        return btn('person','<span>'+esc(name)+'</span><b>'+entries.length+'</b>','',name,
          'title="'+esc(memoryPreview(entries))+'" aria-label="'+esc(name+', '+memories(entries.length))+'"')
      }).join('')}</div></details>` : ''
    const rows = []
    const recent = name => byPerson(name)[0]?.date || ''
    list.sort((a,b) => {
      const rank = state.peopleSort === 'recent' ? recent(b).localeCompare(recent(a)) :
        state.peopleSort === 'count' ? byPerson(b).length - byPerson(a).length : 0
      return rank || personNameOrder.compare(a,b)
    })
    for (const name of list) {
      const card = personCard(name)
      const expanded = name === state.peoplePreview
      const labels = explorerLabels.get(name) || []
      const alias = pattern && !pattern.test(name) && formerNames(name).find(old => pattern.test(old))
      if (pattern && !alias && !pattern.test(name) && !labels.some(label => pattern.test(label))) continue
      const entries = byPerson(name)
      const detail = labels.length ? labels.map(label=>relationshipDot(label)+highlight(label)).join(' · ') : 'No relationship selected'
      const latest = entries[0]
      const date = latest && (meta.has(latest.id) ? latest.period.slice(0,4) :
        mo(latest.date).slice(0,3)+' '+Number(latest.date.slice(8))+', '+latest.date.slice(0,4))
      const preview = memoryPreview(entries)
      const avatar = typeof card.photo === 'string' && card.photo.startsWith('data:image/jpeg;base64,') ?
        '<img alt="" src="'+esc(card.photo)+'">' : esc(Array.from(name)[0])
      const open = btn('person',
        `<span class="le-bubble" aria-hidden="true">${avatar}</span>
        <span class="le-copy"><span class="le-name">${highlight(name)}${card.favorite ? I('heart',14) : ''}</span>
        <span class="le-mini">${alias ? 'Formerly '+highlight(alias)+' · ' : ''}${detail}</span></span>`,
        'le-entry',name,'title="'+esc(preview)+'" aria-description="'+esc(preview)+'"')
      const history = btn('peoplePreview',`<span class="people-count">${I('book',15)}${entries.length}${I('down',13)}</span>
        ${date ? '<span>'+esc(date)+'</span>' : ''}`,'people-history',name,
        'aria-expanded="'+expanded+'" aria-label="'+esc('Preview '+name+', '+preview)+'" title="Preview memories, favorite or change photo"')
      const edit = iconBtn('rename','pen','Edit '+name,name,16,'le-link le-person-edit','title="Edit '+esc(name)+'"')
      rows.push(`<div class="le-person-row">${open}${history}${edit}</div>${expanded ? personPreview(name,entries,card) : ''}`)
    }
    const count = query || state.peopleGroup || state.peopleUnassigned || state.favoritesOnly ? rows.length + ' of ' + names.length + ' people' : num(names.length, 'person', 'people')
    return `${pinned}${popular}<div class="le-mini" role="status">${!rows.length ? (state.favoritesOnly && !query ? 'No favorites here. Open a memory count to favorite someone.' : 'No matching names') : count}</div>
      <div class="le-entries">${rows.join('')}</div>`
  }
  function choosePeopleGroup(value) {
    state.peopleUnassigned = value === state.unassignedKey
    state.peopleGroup = state.peopleUnassigned ? '' : value
    $('#le-people-group').value = value
    for (const button of main.querySelectorAll('.people-groups button'))
      button.setAttribute('aria-pressed', String(button.dataset.value === value))
    updateDirectory()
  }
  function updateDirectory() {
    state.peoplePreview = ''
    const directory = $('#le-directory')
    const popular = directory.querySelector('details')
    if (popular) state.peopleCollapsed = !popular.open
    directory.innerHTML = directoryResults()
    const filters = $('#le-people-filter').parentElement
    const offset = directory.getBoundingClientRect().top - filters.getBoundingClientRect().bottom
    if (offset < 0) scroller.scrollTop += offset
  }
  function directory() {
    cover('People', num(people().length, 'person', 'people') + ' in your journal')
    const sizes = new Map()
    for (const name of people()) for (const label of new Set(explorerLabels.get(name) || []))
      sizes.set(label,(sizes.get(label) || 0)+1)
    const groups = [...sizes.keys()].sort(personNameOrder.compare)
    if (!groups.includes(state.peopleGroup)) state.peopleGroup = ''
    state.unassignedKey = '__unassigned__'
    while (sizes.has(state.unassignedKey)) state.unassignedKey += '_'
    sizes.set(state.unassignedKey,people().filter(name=>!explorerLabels.get(name)?.length).length)
    groups.push(state.unassignedKey)
    const selected = state.peopleUnassigned ? state.unassignedKey : state.peopleGroup
    const groupName = g => g === state.unassignedKey ? 'No relationship' : g || 'All relationships'
    const sortLabels = {name:'Name A–Z',count:'Most memories',recent:'Latest memory'}
    const count = matches().active.length
    const suggestion = count
      ? btn(
          'merge',
          `<span>${I('people', 19)}${num(count, 'possible duplicate')}</span><span>Review ${I('right', 16)}</span>`,
          'lm-notice',
        )
      : ''
    return `${suggestion}
      <div class="people-toolbar">
      <div class="le-field people-filters"><input type="search" id="le-people-filter" autocomplete="off" aria-label="Search names or relationships"
        placeholder="Search" aria-controls="le-directory" value="${esc(state.peopleFilter || '')}">
        ${pick('people-group', ['', ...groups], selected, 'Filter by relationship', groupName)}
        ${pick('people-sort', Object.keys(sortLabels), state.peopleSort || 'name', 'Sort people', key=>sortLabels[key])}
        ${btn('peopleFavorites',I('heart',16)+'Favorites','people-favorites','','aria-pressed="'+!!state.favoritesOnly+'"')}</div>
      ${relationships().draftLinks()}
      <div class="lm-tools">${btn('rcNew', I('plus', 15) + 'Add Person', 'le-go', 'circle')}${btn('merge', I('merge', 15) + 'Merge people', 'le-ghost')}${btn('rcOptions','Relationship options','le-ghost')}</div>
      </div>
      <div class="people-layout">
        <div role="navigation" class="people-groups" aria-label="Relationships">
          ${['',...groups].map(group => btn('peopleGroup',
            '<span>'+(group && group!==state.unassignedKey ? relationshipDot(group) : '')+esc(groupName(group))+'</span><span>'+(group ? sizes.get(group) : people().length)+'</span>',
            '',group,'aria-controls="le-directory" aria-pressed="'+(group===selected)+'"')).join('')}
        </div>
        <div id="le-directory">${directoryResults()}</div>
      </div>`
  }
  // Only names indexed from the visible timeline participate. A decision is
  // about an unordered pair and follows either person's subsequent rename.
  let suggestions
  const pairKey = (pair) => JSON.stringify([...pair].sort())
  function matches() {
    if (suggestions) return suggestions
    const data = replica.cache.data
    const ignored = new Map()
    for (const pair of data.ignoredPeoplePairs || []) {
      const names = pair.map((name) => PeopleMerge.resolve(data, name))
      if (names[0] !== names[1] && names.every((name) => personMap.has(name)))
        ignored.set(pairKey(names), { names })
    }
    const active = PeopleSuggestions.find(people(), byPerson).filter(
      (match) => !ignored.has(pairKey(match.names)),
    )
    suggestions = { active, dismissed: [...ignored.values()] }
    return suggestions
  }
  async function markPair(revision, pair, restore) {
    if (saving) return
    saving = true
    app.inert = true
    const offset = scroller.scrollTop
    try {
      const data = replica.cache.data
      const previous = data.ignoredPeoplePairs || []
      const ignoredPeoplePairs = restore
        ? previous.filter(
            (saved) => pairKey(saved.map((name) => PeopleMerge.resolve(data, name))) !== pairKey(pair),
          )
        : [...previous, pair]
      await replica.applyReviewed(revision, { ...data, ignoredPeoplePairs })
      if (!restore && pair.every((name) => state.names.has(name))) {
        state.names.delete(pair.find((name) => name !== state.ref))
        state.keep = ''
        state.useCustom = false
        state.custom = ''
      }
      state.showMatches = true
      notify(restore ? 'Removed from Different people' : 'Marked as different people')
    } catch (error) {
      state.matchError = /^Your journal changed/.test(error.message)
        ? 'Your journal changed. Check the latest names and try again.'
        : 'Couldn’t confirm your choice. Check sync before trying again.'
    } finally {
      saving = false
      app.inert = false
    }
    render(offset)
    const feedback = $('.lm-feedback:not(:empty)')
    if (feedback) feedback.scrollIntoView({ block: 'nearest' })
  }
  function formerNames(name) {
    return (replica.cache.data.peopleAliases || [])
      .filter(([, target]) => target === name)
      .map(([old]) => old)
  }
  function mergePeople() {
    if (state.rename) cover('Edit Person', state.ref)
    else cover('Merge people', 'Bring memories together under one name')
    return '<div id="le-merge"></div>'
  }
  async function confirmMerge(revision, plan, reverting) {
    if (saving) return
    saving = true
    app.inert = true
    $('#lm-confirm').textContent = 'Updating…'
    let success = false
    try {
      await replica.applyReviewed(revision, plan.data)
      success = true
    } catch (error) {
      state.mergeMessage = /^Sync pending|^Your journal changed|^Finish syncing/.test(error.message)
        ? error.message
        : 'Update unconfirmed. Connect and check People before trying again.'
    } finally {
      saving = false
      app.inert = false
    }
    if (success) home('people')
    render()
    if (success && !plan.changes.length) notify(reverting ? 'Names restored' : 'People updated')
    else if (success) notify((reverting ? 'Restored names in ' : 'Updated ') + memories(plan.changes.length))
  }
  function areaRow(a, tiny = false) {
    const items = allByYear().filter((x) => x.tags.includes(a))
    return btn(
      'area',
      `<span class="le-bubble le-area-icon" style="${badgePaint(a)}">${areaIcon(a, tiny ? 19 : 23)}</span><span class="le-copy"><span class="le-name">${esc(areas[a])}</span>${tiny ? '' : `<span class="le-mini">${items.length ? esc(items[0].title) : 'No entries this year'}</span>`}</span><span class="le-unit">${items.length}</span>${I('right', 15)}`,
      'le-entry',
      a,
      `aria-label="${esc(areas[a])}, ${memories(items.length)}"`,
    )
  }
  function areaView() {
    // Keep original indices for the counts, icons and drill-down links.
    const rows = orderAreas(areas.entries(), ([,name])=>name).filter(([, name]) => name !== 'Apple Journal')
    const month = state.areaMonth || (state.year === today().slice(0, 4) ? today().slice(5, 7) :
      stories.find(x => !meta.has(x.id) && x.period.startsWith(state.year))?.period.slice(5) || '01')
    const period = state.year + '-' + month
    const choices = Array.from({length: 12}, (_, i) => String(i + 1).padStart(2, '0'))
    cover(browser?'Life areas':'Life Areas', totals(allByYear()) + ' in ' + state.year)
    return `<div class="le-headrow" style="display:flex;justify-content:flex-end">${link('compare', 'Compare years')}</div>
      <div class="le-stats"><strong>Life area</strong>
        ${choices.map(m => `<strong class="le-calendar-cell">${names[Number(m)-1].slice(0,3)}</strong>`).join('')}
        <label class="le-single-month">Month<span class="le-picker"><span>${names[Number(month) - 1]}</span>${I('down', 14)}${pick('areaMonth', choices, month, 'Month', m => names[Number(m) - 1], true)}</span></label>
        <label><span class="le-year-label">Year</span><span class="le-picker"><span>${esc(state.year)}</span>${I('down', 14)}${pick('year', years(), state.year, 'Year', undefined, true)}</span></label>
      ${rows.map(([i, name]) => {
        const list = allByYear().filter(x => x.tags.includes(i))
        const counts = new Map()
        for (const x of list) counts.set(x.period, (counts.get(x.period) || 0) + 1)
        const count = counts.get(period) || 0
        return btn('area', `<span class="le-bubble le-area-icon" style="${badgePaint(i)}">${areaIcon(i, 20)}</span>${esc(name)}`, 'le-area-name', i) +
          choices.map(m => {
            const n = counts.get(state.year + '-' + m) || 0
            return btn('monthArea', n || '•', 'le-calendar-cell' + (n ? '' : ' le-zero'), i + ':' + m,
              `aria-label="${esc(name)}, ${n} in ${names[Number(m)-1]} ${state.year}"`)
          }).join('') +
          btn('monthArea', count, 'le-single-month', i, `aria-label="${esc(name)}, ${count} in ${period}"`) +
          btn('area', list.length, '', i, `aria-label="${esc(name)}, ${list.length} in ${state.year}"`)
      }).join('')}</div>
      <p class="le-mini le-area-note">Each memory counts in every area you tagged.</p>`
  }
  function filtered() {
    const { view, ref } = state
    const mode = view === 'person',
      topic = view === 'topic'
    const list = mode
      ? byPerson(ref)
      : topic
        ? byTopic(ref)
        : byPeriod(state.areaMonth ? state.year + '-' + state.areaMonth : state.year).filter((x) => x.tags.includes(+ref))
    const head = mode || topic ? ref : areas[+ref]
    const sub =
      mode && list.length
        ? 'Last recorded together · ' + displayDate(list[0])
        : memories(list.length) +
          (topic
            ? ' across ' + num(uniq(list.map((x) => x.date.slice(0, 4))).length, 'year')
            : ' in ' + (state.areaMonth ? monthLabel(state.year + '-' + state.areaMonth) : state.year))
    cover(view==='area'?'<h1>'+areaLabel(head)+'</h1>':head, sub, view==='area')
    return `<div class="le-length">${mode ? relationships().profile(ref) : ''}<div class="le-split le-headrow"><h2>${mode ? 'Shared memories' : topic ? 'Over the years' : 'Recorded memories'}${state.areaMonth ? ' · ' + monthLabel(state.year + '-' + state.areaMonth) : ''}</h2>${mode ? `<div class="lm-tools">${btn('rename', I('pen', 15) + 'Edit name', 'le-ghost', ref)}${btn('merge', I('merge', 15) + 'Merge people', 'le-ghost', ref)}</div>` : topic ? btn('compare', I('compare', 15) + 'Compare years', 'le-ghost', ref) : yearSelect()}</div>${mode?'<div class="le-row lc-area-links">'+workLinks('person:'+ref)+'</div>':!browser && view==='area'?areaTools(head):''}${list.length ? list.map((x) => compact(x, true)).join('') : `<div class="le-empty"><div class="le-mini">No memories recorded for ${esc(head)} in ${state.areaMonth ? monthLabel(state.year + '-' + state.areaMonth) : state.year}.</div>${link('new', 'Add a memory', view === 'area' ? ref : '')}</div>`}</div>`
  }
  const reviewKinds = ['Weekly', 'Monthly', 'Quarterly', 'Yearly']
  // UTC here represents calendar dates only. Daylight saving must not shorten a week.
  function reviewPeriod(kind, date) {
    if (kind==='Quarterly') return quarterPeriod(date)
    const d = new Date(date + 'T00:00:00Z')
    const iso = () => d.toISOString().slice(0, 10)
    if (kind === 'Weekly') {
      d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7)
      const start = iso()
      d.setUTCDate(d.getUTCDate() + 6)
      const short = value => mo(value).slice(0, 3) + ' ' + Number(value.slice(8))
      const end = iso()
      const first = short(start) + (start.slice(0, 4) === end.slice(0, 4) ? '' : ', ' + start.slice(0, 4))
      return { kind, start, end, label: first + ' – ' + short(end) + ', ' + end.slice(0, 4) }
    }
    const year = date.slice(0, 4)
    if (kind === 'Yearly') return { kind, start: year + '-01-01', end: year + '-12-31', label: year }
    d.setUTCMonth(d.getUTCMonth() + 1, 0)
    return { kind, start: date.slice(0, 7) + '-01', end: iso(), label: monthLabel(date.slice(0, 7)) }
  }
  function reviewEntries(period) {
    const end = period.kind==='Quarterly' && period.end>today()?today():period.end
    return stories.filter(x => !x.raw.reviewPeriod && (meta.has(x.id)
      ? period.kind === 'Yearly' && x.period.startsWith(period.start.slice(0, 4))
      : x.date >= period.start && x.date <= end))
  }
  function adjacentReview(period, direction) {
    const date = new Date((direction < 0 ? period.start : period.end) + 'T00:00:00Z')
    date.setUTCDate(date.getUTCDate() + direction)
    const anchor = date.toISOString().slice(0, 10)
    return Journal.validDate(anchor) ? anchor : null
  }

  // Count an area or person once per visible memory. Ties keep the most recent first.
  function mentions(list, names) {
    const counts = new Map()
    for (const entry of list)
      for (const name of new Set(names(entry))) counts.set(name, (counts.get(name) || 0) + 1)
    return [...counts].sort((a,b) => b[1] - a[1])
  }
  function reflectionQuestions(period, list) {
    const highlight = list.find(x => x.fav) || list[0]
    const lesson = list.find(x => x.lesson.trim())
    const person = mentions(list, x => x.people)[0]?.[0]
    const area = mentions(list, x => x.tags.map(i => areas[i]))[0]?.[0]
    const moment = x => '“' + Array.from(x.title).slice(0, 60).join('') + (Array.from(x.title).length > 60 ? '…' : '') + '”'
    const questions = {
      Quarterly: quarterQuestions,
      Weekly: [
        ['Highlight', highlight ? `What stands out when you revisit ${moment(highlight)}?` : 'Which moment would you like to remember?'],
        ['Challenge', 'What felt hard this week, and what helped?'],
        ['Lesson', lesson ? `How could you apply the lesson from ${moment(lesson)} next week?` : 'What did you learn that you could try next week?'],
        ['Continue','What should I continue?'],['Change','What should I change?'],['Stop','What should I stop doing?'],
        ['Attention','What deserves more attention?'],['Focus','What are my three priorities for next week?'],
      ],
      Monthly: [
        ['Life areas', area ? `What did you make time for in ${area}? What would you change next month?` : 'Which part of life deserves more time next month?'],
      ],
      Yearly: [
        ['Milestones', highlight ? `Which milestones shaped your year? Where does ${moment(highlight)} fit?` : 'Which milestones shaped your year?'],
        ['Relationships', person ? `What do you remember about time with ${person}? How has that relationship changed?` : 'Which relationships mattered to you this year?'],
        ['Growth', lesson ? `What changed in you after ${moment(lesson)}?` : 'What can you do now that felt difficult a year ago?'],
      ],
    }
    return questions[period.kind]
  }
  function monthlyPatterns(period, list) {
    if (period.kind !== 'Monthly' || !list.length) return ''
    const weeks = new Map()
    for (const x of list) {
      const start = reviewPeriod('Weekly',x.date).start
      if (!weeks.has(start)) weeks.set(start,[])
      weeks.get(start).push(x)
    }
    const table = (label,rows) => `<table><thead><tr><th scope="col">${label}</th><th scope="col">Memories</th></tr></thead>
      <tbody>${rows.map(([key,items]) => `<tr><th scope="row">${label==='Area'?areaLabel(key):esc(key)}</th>
        <td>${items.length}</td></tr>`).join('')}</tbody></table>`
    const byArea = orderAreas(mentions(list,x=>x.tags), ([i])=>areas[i]).map(([i])=>[areas[i],list.filter(x=>x.tags.includes(i))])
    return `<details class="le-revisit le-history"><summary>Memories by week and life area</summary>
      <p class="le-mini">Weeks start Monday. Only dates in this month count. An entry can have several areas.</p>
      ${table('Week of',[...weeks].reverse().map(([start,entries])=>[mo(start).slice(0,3)+' '+Number(start.slice(8)),entries]))}
      ${byArea.length ? table('Area',byArea) : ''}
    </details>`
  }
  function reviewSummary(period) {
    const list = reviewEntries(period)
    const saved = stories.filter(x => x.raw.reviewPeriod?.kind === period.kind &&
      x.raw.reviewPeriod.start === period.start)
    const legacyKey = ['Weekly','Quarterly'].includes(period.kind) ? '' : period.start.slice(0, period.kind === 'Yearly' ? 4 : 7)
    const legacy = legacyKey && reflections[legacyKey]
    const ranked = (names, isArea=false) => {
      const top = mentions(list, names).slice(0, 3)
      return (isArea ? orderAreas(top, ([name])=>name) : top).map(([name,n]) => (isArea?areaLabel(name):esc(name)) + ' (' + n + ')').join(' · ') || '—'
    }
    // Review statistics contain escaped label markup.
    const stats = {
      Memories: String(list.length),
      'Top areas': ranked(x => x.tags.map(i => areas[i]), true),
      People: ranked(x => x.people),
    }
    return { period, list, saved, legacy, stats }
  }
  function reviewNotes({ saved, legacy }) {
    return saved.map(x => `<article class="le-recap">${compact(x)}
      <p>${Journal.styledReview(x.raw.reviewPeriod?.kind)?prose(x,x.note):esc(x.note)}</p>
      ${x.lesson ? '<p><strong>Lesson</strong> · ' + esc(x.lesson) + '</p>' : ''}
      ${x.next ? '<p><strong>Next step · ' + esc(x.raw.actionStatus || 'Open') + '</strong> · ' + esc(x.next) + '</p>' : ''}
      </article>`).join('') + (legacy ? `<article class="le-recap"><strong>Earlier reflection</strong><p>${esc(legacy)}</p></article>` : '')
  }
  function comparison(current) {
    const { period } = current
    const anchor = state.otherDate || adjacentReview(period, -1)
    if (!anchor) return ''
    const other = reviewSummary(reviewPeriod(period.kind, anchor))
    const pairs = [other,current]
    const same = other.period.start === period.start
    return `<section class="le-history">
      <label class="le-field">Compare with the ${period.kind === 'Weekly' ? 'week' : period.kind === 'Monthly' ? 'month' : 'year'} containing
        <input type="date" id="le-other-date" value="${anchor}"></label>
      ${same ? '<p>Choose a different period.</p>' : `
        <table><thead><tr><th scope="col">Recorded</th>${pairs.map(s => `<th scope="col">${esc(s.period.label)}</th>`).join('')}</tr></thead>
        <tbody>${Object.keys(current.stats).map(key => `<tr><th scope="row">${key}</th>${pairs.map(s => `<td>${s.stats[key]}</td>`).join('')}</tr>`).join('')}</tbody></table>
        <p class="le-mini">Counts show entries per tag. Periods may be incomplete.</p>
        <h3>Reflections over time</h3>
        <div class="le-review-pair">${pairs.map(s => `<section><strong>${esc(s.period.label)}</strong>
          ${reviewNotes(s) || '<p>No saved reflection.</p>'}
          ${reviewSources(s.list)}</section>`).join('')}</div>
        <p>What changed between these periods? Which next step still matters?</p>
      `}
    </section>`
  }
  function reviewSources(list) {
    if (!list.length) return ''
    return `<details class="le-revisit"><summary>Revisit ${memories(list.length)}</summary>
      ${list.map(x => compact(x, !!displayNote(x)) + (x.lesson ? '<p>Lesson · ' + esc(x.lesson) + '</p>' : '')).join('')}
      </details>`
  }
  function reviewKey(period) {
    // Older builds kept a single new-entry draft, including reviews.
    const old = drafts.new?.reviewPeriod
    if (old?.kind === period.kind && old.start === period.start) return 'new'
    return 'review:' + period.kind + ':' + period.start
  }
  function quarterPeriod(date) {
    const year = date.slice(0,4)
    const index = Math.floor((Number(date.slice(5,7))-1)/3)
    return {
      kind:'Quarterly', label:`Q${index+1} ${year}`,
      start:year+['-01-01','-04-01','-07-01','-10-01'][index],
      end:year+['-03-31','-06-30','-09-30','-12-31'][index],
    }
  }
  const quarterQuestions = [
    ['Pride','What am I most proud of this quarter?'],
    ['Joy','What brought me the most happiness?'],
    ['Challenge','What was my biggest challenge?'],
    ['Self-knowledge','What did I learn about myself?'],
    ['Habits','What should I stop, start, or continue doing?'],
    ['Direction','Am I becoming the person I want to be?'],
  ]
  const milestoneLines = g => (g.steps || '').split('\n').map(x=>x.trim()).filter(Boolean)
  const goalAt = (g,date) => [g,...(g.history||[])].find(v=>v.changed<=date)
  // Commitments keep their original alignment history, including after a goal is deleted.
  function availableAlignment(entry) {
    if (!entry?.ids.length) return entry || {ids:[]}
    const available = goals()
    return {...entry,ids:entry.ids.filter(id=>available[id])}
  }
  const alignmentAt = (p,date) => availableAlignment([...(p.alignment||[])].reverse().find(a=>a.date<=date))

  // A period must fit wholly inside the review, one set of terms and an active link.
  // Keep a shared completion on the plan. Goals only refer to those results.
  function quarterPlan(key,record,period,cutoff,now) {
    const p = record.plan
    const versions = [...(p.history||[]),p]
    const terms = versions.find(v=>!v.until || v.until>cutoff)
    const logs = progress(record,now).logs.filter(([,x])=>x.date>=period.start && x.date<=cutoff)
    const periods = []
    const spans = []
    for (const [i,v] of versions.entries()) {
      const start = [period.start,v.start,versions[i-1]?.until||''].sort().at(-1)
      const end = [cutoff,v.end||cutoff,v.until?adjacentReview({start:v.until},-1):cutoff].sort()[0]
      if (start>end) continue
      spans.push({start,end,status:v.status,frequency:v.frequency,target:v.target})
      if (v.status!=='Active') continue
      for (let day=start;day && day<=end;) {
        const span = v.frequency==='Daily'?{start:day,end:day}:reviewPeriod(v.frequency,day)
        if (span.start>=start && span.end<=end && span.end<now) {
          const count = logs.filter(([,x])=>x.date>=span.start && x.date<=span.end).length
          const ids = alignmentAt(p,span.start).ids.filter(id=>{
            const g = goals()[id]
            return g && goalAt(g,span.start)?.status==='Active' &&
              ![g,...g.history].some(h=>h.changed>span.start && h.changed<=span.end && h.status!=='Active') &&
              !(p.alignment||[]).some(a=>a.date>span.start && a.date<=span.end && !a.ids.includes(id))
          })
          periods.push({start:span.start,end:span.end,count,target:v.target,ids})
        }
        day = adjacentReview(span,1)
      }
    }
    if (!spans.length && !logs.length) return null
    const alignment = alignmentAt(p,cutoff)
    const title = (p.previousTitles||[]).find(v=>v.until>cutoff)?.title || terms.title || p.title
    return {key,title,frequency:terms.frequency,target:terms.target,
      status:terms.status==='Active' && terms.end && terms.end<cutoff?'Ended':terms.status,
      ids:alignment.ids,independent:!!alignment.independent,spans,periods,actual:logs.length}
  }
  function quarterRate(periods) {
    const met = periods.filter(x=>x.count>=x.target).length
    return periods.length?`${met} of ${periods.length} met · ${Math.round(100*met/periods.length)}%`:'No full periods'
  }
  function quarterBalance(list,previous) {
    const targets = replica.view.data.balanceTargets || {}
    const shares = entries=>{
      const weights = new Map()
      let total = 0
      for (const x of entries) {
        const names = uniq(x.tags.map(i=>areas[i]))
        if (!names.length) continue
        total++
        for (const name of names) weights.set(name,(weights.get(name)||0)+1/names.length)
      }
      return name=>total?Math.round(1000*(weights.get(name)||0)/total)/10:null
    }
    const share = shares(list), prior = shares(previous)
    return uniq([...defaultAreas,...[...list,...previous].flatMap(x=>x.tags.map(i=>areas[i])),...Object.keys(targets)])
      .map(name=>({name,share:share(name),prior:prior(name),target:targets[name]??null}))
  }
  function quarterSnapshot(period) {
    const now = today()
    const cutoff = now<period.end?now:period.end
    const priorDay = adjacentReview(period,-1)
    const nextDay = adjacentReview(period,1)
    const previous = priorDay && quarterPeriod(priorDay)
    const list = reviewEntries(period)
    const before = previous?reviewEntries(previous):[]
    const records = plans().map(([key,r])=>quarterPlan(key,r,period,cutoff,now)).filter(Boolean)
    const objectives = []
    for (const id of goalIds()) {
      const original = goals()[id]
      const g = goalAt(original,cutoff)
      if (!g || (['Completed','Abandoned'].includes(g.status) && g.changed<period.start)) continue
      // A later edit of an already completed goal must not count as a new completion.
      const prior = priorDay && goalAt(original,priorDay)
      const achieved = g.status==='Completed' && (prior?.status!=='Completed' ||
        original.history.some(v=>v.changed>=period.start && v.changed<=cutoff && v.status!=='Completed'))
      const linked = records.filter(r=>r.ids.includes(id) || r.periods.some(x=>x.ids.includes(id)))
      const results = linked.flatMap(r=>r.periods.filter(x=>x.ids.includes(id)))
      const rate = results.filter(x=>x.count>=x.target).length/results.length
      const health = g.status!=='Active'?g.status:!linked.length?'No supporting commitments':
        results.length<2?'Building history':rate>=.8?'On track':rate>=.5?'Needs attention':'At risk'
      objectives.push({id,achieved,title:g.title,area:g.area,horizon:g.horizon,deadline:g.deadline,status:g.status,
        milestones:milestoneLines(g).map(text=>({text,date:g.completedSteps?.find(x=>x.text===text)?.date||''})),
        health,consistency:quarterRate(results),support:linked.map(r=>r.key)})
    }
    return {version:1,period,cutoff,recorded:now,previous:previous?.label||'',next:nextDay?quarterPeriod(nextDay).label:'',
      balance:quarterBalance(list,before),objectives,records,pending:[],
      sources:list.map(x=>x.id),highlights:list.filter(x=>x.fav).map(x=>x.id),
      lessons:list.filter(x=>x.lesson.trim()).map(x=>x.id),decisions:list.filter(x=>x.raw.decision).map(x=>x.id)}
  }
  function quarterPanel(label,body,open=false) {
    return `<details class="le-quarter-block"${open?' open':''}><summary>${esc(label)}</summary>${body}</details>`
  }
  function quarterGoals(q,live) {
    return `<p class="le-mini">Quarterly consistency uses complete tracking periods within the quarter while the goal and link were active. We skip partial periods, pauses and mid-period target changes. At least 80% met is On track, 50–79% Needs attention and under 50% At risk. Fewer than two periods means Building history. You decide when a goal is achieved.</p>`+
      q.objectives.map(g=>`<article><h4 class="area-heading"${areaAccent(g.area)}>${esc(g.title)}</h4>
        <p class="le-mini">${[areaLabel(g.area),...[g.horizon,g.deadline,g.status].map(esc)].filter(Boolean).join(' · ')}</p>
        <strong>${esc(g.health)}</strong> · ${esc(g.consistency)}
        ${g.milestones.map(m=>`<p>${m.date?'✓ '+esc(m.date):'○'} · ${esc(m.text)}</p>`).join('')}
        ${g.support.map(key=>{
          const r = q.records.find(item=>item.key===key)
          if (!r) return ''
          const title = r.title+' · '+quarterRate(r.periods.filter(x=>x.ids.includes(g.id)))
          return live?link('seePlan',title,key):`<p>${esc(title)}</p>`
        }).join('')}
        ${live?`<div class="le-row">${btn('seeGoal','Supporting commitments','le-ghost',g.id)}
          ${btn('goalEdit','Review goal &amp; milestones','le-ghost',g.id)}</div>
          <p class="le-mini">Edit the current goal to continue, pause, complete or retire it. Changes require Save.</p>`:''}</article>`).join('')+
      (live?link('vision','Open all planning periods','periods'):'')
  }
  function quarterPlans(q,live) {
    return q.records.map(r=>quarterPanel(r.title+' · '+r.actual+' logged',`
      <p>${esc(r.status)} · ${esc(quarterRate(r.periods))}${r.independent?' · Independent':''}</p>
      ${r.spans.map(v=>`<p class="le-mini">${esc(v.start)} – ${esc(v.end)} · ${esc(v.status)} · ${esc(v.target)} ${esc(v.frequency)}</p>`).join('')}
      ${r.periods.length?`<details><summary>Completed tracking periods</summary>${r.periods.map(v=>`<p>${esc(v.start)} · ${esc(v.count)} / ${esc(v.target)}</p>`).join('')}</details>`:''}
      ${live?link('seePlan','Review or adjust commitment',r.key):''}`)).join('')+
      (live?link('commitments','Open Personal Commitments'):'')
  }
  function quarterOverview(q,live) {
    const sourceGroup = (name,ids,showLesson=false)=>{
      const rows = ids.map(get).filter(Boolean)
      return quarterPanel(name+' · '+rows.length,rows.map(x=>compact(x,true,showLesson)).join('')||'<p>No matching entries.</p>')
    }
    const completed = q.objectives.filter(g=>g.achieved).length
    const done = q.objectives.flatMap(g=>g.milestones).filter(m=>m.date>=q.period.start && m.date<=q.cutoff).length
    return `<div class="le-quarter">
      ${quarterPanel('Memories & decisions · '+q.sources.length,
        sourceGroup('Bookmarked highlights',q.highlights)+sourceGroup('Lessons',q.lessons,true)+
        sourceGroup('Decisions',q.decisions)+sourceGroup('All memories and journal entries',q.sources))}
      ${quarterPanel('Goal progress · '+q.objectives.length,
        `<p>${num(completed,'goal')} completed · ${num(done,'milestone')} reached this quarter</p>`+quarterGoals(q,live))}
      ${quarterPanel('Commitment consistency · '+q.records.length,quarterPlans(q,live))}
    </div>`
  }
  function quarterPlanView(plan) {
    const line = (label,items)=>items.length?`<h4>${esc(label)}</h4>${items.map(x=>`<p class="le-note">${esc(x)}</p>`).join('')}`:''
    return line('My priorities',plan.priorities)+line('Focus goals',plan.goals)+line('Commitments',plan.commitments)+
      line('Milestones',[plan.milestones].filter(Boolean))+line('One change',[plan.change].filter(Boolean))+
      line('Carried forward',plan.carry.map(x=>x.text))+
      plan.carry.filter(x=>get(x.id)).map(x=>link('read','Source · '+get(x.id).title,x.id)).join('') ||
      '<p>No next-quarter items selected.</p>'
  }
  function savedQuarter(x) {
    const q = x.raw.quarterSnapshot
    if (q?.version!==1) return ''
    return `<section class="le-quarter le-cue"><h3>Plan for ${esc(q.next)}</h3>${quarterPlanView(q.plan)}
      <h3>${esc(q.period.label)} · Saved review</h3>
      <p class="le-mini">Snapshot from ${esc(q.recorded)} with activity through ${esc(q.cutoff)}. Original entries open their latest version.</p>
      ${quarterPanel('Original reflection',`<p class="le-note">${Journal.answerHTML(q.reflection||'',esc)}</p>`)}
      ${quarterOverview(q,false)}</section>`
  }
  function quarterlyGuide(period,resume,saved) {
    const history = stories.filter(x=>x.raw.reviewPeriod?.kind==='Quarterly' && x.raw.quarterSnapshot?.version===1)
      .sort((a,b)=>b.raw.reviewPeriod.start.localeCompare(a.raw.reviewPeriod.start) || (b.raw.createdAt||'').localeCompare(a.raw.createdAt||''))
    const previous = history.find(x=>x.raw.quarterSnapshot.next===period.label)
    const historyPanel = quarterPanel('Quarterly review history · '+history.length,history.map(x=>
      link('read',x.raw.reviewPeriod.label+' · '+x.date+' · '+x.title,x.id)).join('')||'<p>Each saved review will appear here.</p>')
    if (period.start>today()) return `<p>This quarter hasn’t started yet. Plan for it in the preceding quarter.</p>
      ${previous?quarterPanel('My plan for '+period.label,quarterPlanView(previous.raw.quarterSnapshot.plan)+link('read','Open previous review',previous.id),true):''}${historyPanel}`
    const q = quarterSnapshot(period)
    return `<div class="le-quarter">
      <section class="le-look"><h3>${esc(period.label)} · ${period.end>=today()?'In progress':'Completed quarter'}</h3>
        <p class="le-mini">${period.start} – ${q.cutoff} · ${memories(q.sources.length)}</p>
        <div class="le-row">${btn('begin',resume?'Continue draft':saved.length?'Write another review':'Reflect &amp; plan','le-go')}</div>
        <p class="le-mini">Review six questions and choose up to three priorities for ${esc(q.next)}. Only items you select carry forward.</p>
      </section>
      ${previous?quarterPanel('My plan for '+period.label,quarterPlanView(previous.raw.quarterSnapshot.plan)+link('read','Open previous review',previous.id)):''}
      ${quarterOverview(q,true)}
      ${quarterPanel('Personal reflection · 6 questions',quarterQuestions.map(([label,prompt],i)=>btn('begin','<span>'+Journal.periodPrompt(period.kind,label,prompt,esc)+'</span>'+I('pen'),'le-question',String(i))).join(''))}
      ${quarterPanel('Plan for '+q.next,'<p>Choose goals, commitments, milestones and one change for next quarter.</p>'+btn('begin',resume?'Continue draft':'Reflect &amp; plan','le-go'))}
      ${historyPanel}</div>`
  }

  function topicReviews(period) {
    const key=rhythmKey(period)
    const time=link('rhReview','How I spent my time',key)
    if(period.kind==='Weekly')return time
    return disclosureRow('topics','Review by topic','<div class="lc-links">'+time+
      link('lsStudyPeriod','Learning',key)+link('lsJoyPeriod','Joy',key)+link('lsPeriod','Future plans',key)+
      (browser?'':link('haPeriod','Health',key)+link('fiPeriod','Finances',key))+
      link('xpTransform','Personal growth','transformation-'+period.kind+'-'+period.start)+
      link('pvPage','Values','integrity')+link('rcReview','Relationships',period.kind+' · '+period.start)+'</div>')
  }
  function annualCard(year, notes) {
    const names = orderAreas(uniq(notes.flatMap(x => x.tags.map(i => areas[i]))))
    return btn('annual', `<span><span class="le-name">${esc(year)} Annual Review</span>
      <span class="le-mini">${notes.length} yearly note${notes.length===1?'':'s'} · ${names.map(areaLabel).join(' · ')}</span>
      </span>${I('right',16)}`, 'le-compact', year)
  }

  // Only summarize explicit measures in the selected notes. Keep the source text intact.
  function annualStats(notes) {
    const measures = [
      ['Average sleep score', /睡眠平均分[：:]\s*(\d+(?:\.\d+)?)/],
      ['Asleep before 9 pm', /9点之前睡觉[：:]\s*(\d+(?:\.\d+)?%)/],
      ['Exercise tracking', /锻炼追踪[：:\s•-]*(\d+(?:\.\d+)?%)/],
    ]
    const stats = measures.map(([label, pattern]) => {
      const values = notes.map(x => x.note.match(pattern)?.[1]).filter(Boolean)
      return values.length===1 ? `<div><strong>${values[0]}</strong>${label}</div>` : ''
    }).join('')
    return stats ? '<div class="annual-stats">'+stats+'</div>' : ''
  }

  function annualReview(year) {
    const notes = byPeriod(year+'-00')
    const grouped = new Map(defaultAreas.map(name => [name, []]))
    for (const x of notes) {
      const names = x.tags.map(i => areas[i]).filter(name => grouped.has(name))
      for (const name of names.length ? names : ['Unassigned']) {
        if (!grouped.has(name)) grouped.set(name, [])
        grouped.get(name).push(x)
      }
    }
    const selected = grouped.has(state.annualArea) ? state.annualArea :
      [...grouped].find(([,items]) => items.length)?.[0] || defaultAreas[0]
    const list = grouped.get(selected)
    const menu = [...grouped.keys()].map(name => btn('annualArea',
      esc(name),'',name,
      'aria-pressed="'+(selected===name)+'"'+areaAccent(name))).join('')
    const rows = list.map((x,i) => {
      const key = 'annual-'+x.id
      const open = state.groups?.[key] ?? (i===0)
      return `<details data-group="${esc(key)}" ${open?'open':''}>
        <summary><strong>${esc(x.topic || x.title)}</strong> <span class="le-mini">${x.entryTags.map(esc).join(' · ')}</span></summary>
        <div class="annual-text">${prose(x,x.note)}</div>${link('read','Open note',x.id)}
      </details>`
    }).join('')
    return `<section class="annual-review"><div class="annual-areas" role="group" aria-label="Life areas">${menu}</div>
      <div><h2>${esc(year)} Annual Review</h2>${annualStats(list)}
      <div class="le-split"><h3>${areaLabel(selected)} · ${list.length}</h3>
      ${list.length>1?btn('annualToggle','Expand all','le-ghost'):''}</div>
      ${rows || '<p class="le-mini">No yearly notes in this area.</p>'}</div></section>`
  }

  function guide() {
    const period = reviewPeriod(state.ref, state.anchor)
    const summary = reviewSummary(period)
    const { list, saved, stats } = summary
    const resume = drafts[reviewKey(period)]
    const title = resume ? 'Continue draft' : saved.length ? 'Write another review' : 'Write ' + period.kind.toLowerCase() + ' review'
    const shift = (dir, icon, name) => btn('shiftReview', I(icon), 'le-ghost', dir, `aria-label="${name} period"`)
    const quarterly = period.kind==='Quarterly'
    if (quarterly) state.asOf = today()
    cover(quarterly?'Quarterly Life Review & Planning':period.kind==='Weekly'?'Weekly review & planning':'Guided reflection', period.label)
    return `<div class="le-length le-guide">
      ${period.kind==='Yearly'?'':'<div class="le-filters">'+reviewKinds.map(k =>
        btn('guide', k, '', k, `aria-pressed="${k === state.ref}"`)).join('')+'</div>'}
      <div class="le-period-nav">${shift(-1,'left','Previous')}
        <input aria-label="Choose a date in the period" type="date" id="le-anchor" value="${state.anchor}">
        ${shift(1,'right','Next')}</div>
      ${periodGoals(period)}
      ${period.kind==='Yearly' && !state.comparing ? annualReview(period.label) : ''}
      ${quarterly?quarterlyGuide(period,resume,saved):`
      <section class="le-look"><h3>${esc(period.label)}</h3><p class="le-mini">${list.length?memories(list.length)+' · '+list.filter(x=>x.fav).length+' bookmarked':'No memories recorded for this period.'}</p>
        <div class="le-row">${btn('begin', title, 'le-go')}
        ${btn('compareReviews', state.comparing ? 'Close comparison' : 'Compare periods', 'le-ghost', '', `aria-expanded="${!!state.comparing}"`)}</div>
      </section>
      ${period.kind==='Weekly'&&!state.comparing?lifeFocus().review(period,list):''}
      ${state.comparing ? comparison(summary) : `
        ${disclosureRow('questions','Questions to explore','<div class="le-questions">'+
          reflectionQuestions(period,list).map(([label,q],i) => btn('begin', `<span><strong>${label}</strong>${Journal.periodPrompt(period.kind,label,q,esc)}</span>${I('pen')}`, 'le-question', String(i))).join('')+'</div>')}
        ${list.length ? disclosureRow('recorded','Recorded this period',`<section class="le-recap">
          ${Object.entries(stats).slice(1).map(([key,v]) => `<p><strong>${key}</strong> · ${v}</p>`).join('')}
          <p class="le-mini">Area and people counts use tagged entries.</p>
          ${monthlyPatterns(period,list)}${reviewSources(list)}</section>`) : ''}
        ${saved.length || summary.legacy ? '<h3>Saved reflections</h3>' + reviewNotes(summary) : ''}
      `}
`}
      ${topicReviews(period)}
    </div>`
  }
  function connections(x) {
    const related = stories.filter(y => y !== x && (x.raw.linkedIds?.includes(y.id) || y.raw.linkedIds?.includes(x.id)))
    return `<section class="le-cue"><div class="le-split"><h3>Linked memories</h3>${link('respond', 'Write a reflection', x.id)}</div>
      ${related.map(y => compact(y)).join('')}
      <p class="le-mini">Use Edit to link a memory. To remove a link, edit the entry that added it.</p></section>`
  }
  function insightsView() {
    cover('Insights','Across all years')
    const section=(title,body)=>`<section class="le-block"><h3>${title}</h3>${body || 'No matching entries yet.'}</section>`
    const group=(list,keys)=>{
      const groups=new Map()
      for(const x of list) for(const k of new Set(keys(x).filter(Boolean))){
        if(!groups.has(k)) groups.set(k,[])
        groups.get(k).push(x)
      }
      return [...groups]
    }
    const detail=(name,list)=>`<details><summary>${name} · ${list.length}</summary>${list.map(x=>compact(x)).join('')}</details>`
    const rank=(list,keys,min=1)=>{
      const rows=group(list,keys).filter(([,a])=>a.length>=min)
      .sort((a,b)=>b[1].length-a[1].length)
      return (keys===areaNames ? orderAreas(rows,([name])=>name) : rows).map(([k,a])=>detail(keys===areaNames?areaLabel(k):esc(k),a)).join('')
    }
    const areaNames=x=>x.tags.map(i=>areas[i])
    const normalize=s=>s.trim().toLowerCase().replace(/\s+/g,' ').replace(/[.!。]+$/,'')
    const decisions=stories.filter(x=>x.raw.decision)
    const answered=decisions.filter(x=>['Yes','With changes','No'].includes(x.raw.again))
    const yes=answered.filter(x=>x.raw.again==='Yes')
    const years=group(stories,x=>[x.period.slice(0,4)]).filter(([y])=>y!=='0000')
    const year=state.heatYear || years.find(([y])=>y===state.year)?.[0] || years[0]?.[0]
    const months=Array.from({length:12},(_,i)=>{
      const m=year+'-'+String(i+1).padStart(2,'0')
      return [m,stories.filter(x=>x.period===m)]
    })
    const heat=rows=>{
      const peak=Math.max(1,...rows.map(([,a])=>a.length))
      return '<div class="le-heat">'+rows.map(([k,a])=>{
        const label=k.length===4?k:monthLabel(k).split(' ')[0].slice(0,3)
        return a.length?btn('heat',label+'<br>'+a.length,'',k,`style="--density:${.12+.57*a.length/peak}"`):`<span>${label}<br>0</span>`
      }).join('')+'</div>'
    }
    const selected=[...years,...months].find(([k])=>k===state.heat)
    return `<div class="le-length le-dashboard">
      <p>Calculated on this device from visible memories. Expand any result to read its entries.</p>
      ${section('Activity',years.length?heat(years)+'<h4>'+year+' · By month</h4>'+heat(months)+
        '<p>Tap a year or month. Darker cells have more entries within each grid. Year-only memories count only toward years.</p>'+
        (selected?detail(selected[0],selected[1]).replace("<details>","<details open>"):''):'')}
      ${section('Most frequent lessons',rank(stories,x=>[normalize(x.lesson)]))}
      ${section('Decision outcomes',rank(decisions,x=>[x.raw.actual?.trim() || 'No recorded outcome']))}
      ${section('Would I do it again?',(answered.length?detail('Satisfaction · '+Math.round(100*yes.length/answered.length)+'% Yes ('+yes.length+'/'+answered.length+' answered)',answered):'')+
        rank(decisions,x=>[x.raw.again || 'Unanswered']))}
    </div>`
  }
  // The two windows contain the same number of local calendar days, even across DST.
  // A tagged entry contributes one unit in total, divided across its distinct areas.
  function balanceData(days,anchor=today()) {
    const calendar = reviewKinds.includes(days)
    const end = calendar && reviewPeriod(days,anchor).end<today()?reviewPeriod(days,anchor).end:today()
    const ago = n => {
      const d = new Date(end + 'T00:00:00Z')
      d.setUTCDate(d.getUTCDate() - n)
      return d.toISOString().slice(0, 10)
    }
    const stored = replica.view.data.balanceTargets
    const targets = Journal.validTargets(stored) ? stored : {}
    const names = uniq([...defaultAreas, ...stories.flatMap(x => x.tags.map(i => areas[i])), ...Object.keys(targets)])
    const rows = names.map((name,index) => ({
      name, index, target: Object.hasOwn(targets,name) ? targets[name] : null,
      now: [], prior: [], weights: {now:0, prior:0},
    }))
    const byName = new Map(rows.map(row => [row.name,row]))
    const counts = {now:0, prior:0}
    // Calendar windows run through today and compare to the last full period.
    const start = calendar ? reviewPeriod(days,end).start : ago(days - 1)
    const priorEnd = calendar ? adjacentReview({start},-1) : ago(days)
    const previous = calendar ? reviewPeriod(days,priorEnd).start : ago(days * 2 - 1)
    for (const x of stories) {
      if (meta.has(x.id) || !x.tags.length || x.date < previous || x.date > end) continue
      const key = x.date >= start ? 'now' : 'prior'
      counts[key]++
      for (const i of x.tags) {
        const row = byName.get(areas[i])
        row[key].push(x)
        row.weights[key] += 1 / x.tags.length
      }
    }
    for (const row of rows) {
      row.share = counts.now ? 100 * row.weights.now / counts.now : null
      row.before = counts.prior ? 100 * row.weights.prior / counts.prior : null
    }
    const range = (a,b) => {
      const short = d => mo(d).slice(0,3) + ' ' + Number(d.slice(8))
      return short(a) + (a.slice(0,4) === b.slice(0,4) ? '' : ', '+a.slice(0,4)) + ' – ' + short(b) + ', ' + b.slice(0,4)
    }
    return {rows,counts,days,end,range:range(start,end),previous:range(previous,priorEnd),targets}
  }

  function percentage(n) {
    if (n === null) return '—'
    if (n > 0 && n < 0.1) return '&lt;0.1%'
    return Number(n.toFixed(1)) + '%'
  }
  // Keep daily observations and personal interpretations separate from source records.
  const wellLabels = [null,null,'Emotional well-being','Stress','Rest and recovery','Sense of purpose']
  const timeQuestions = ['Was it meaningful?','Did I enjoy it?','Was I fully present?','Did it bring me closer to someone?','Would I do it again?','Was it worth my time?']
  const timeLists = ['Moments to repeat','Things that brought me peace','Experiences that made me feel alive','Time well spent','Things to do less often']
  const wellness = () => replica.view.data.wellness || {}
  const wellBtn = (a,t,v='',on=false) => btn(a,esc(t),on?'le-go':'le-ghost',v)
  const wellRow = html => '<div class="le-row">'+html+'</div>'
  const wellBox = html => '<div class="le-length pg pv-page le-form wb-page">'+html+'</div>'
  const wellDate = () => '<label class="le-field">Choose date<input type="date" id="wb-date" max="'+today()+'" value="'+today()+'"></label>'
  const wellFields = kind => kind==='daily'?wellLabels:kind==='moment'?timeQuestions:['How satisfied am I with this area?']
  function wellSummary(x){
    return wellFields(x.kind).map((label,i)=>label&&x.answers[i]?esc(label)+' · '+esc(x.answers[i]):'').filter(Boolean)
      .concat((x.lists||[]).map(esc),x.note?[esc(x.note)]:[]).join('<br>')
  }
  function satisfaction(name){
    const history=Object.entries(wellness()).filter(([,x])=>x.kind==='area'&&x.area===name).sort((a,b)=>b[1].date.localeCompare(a[1].date))
    return '<section class="lc-box"><h3>Personal satisfaction</h3>'+wellDate()+wellBtn('wbArea','Reflect on this area',name)+
      history.map(([id,x])=>'<p>'+wellSummary(x)+'</p>'+wellBtn('wbEdit',x.date,id)).join('')+'</section>'
  }
  function wellbeingView(){
    cover('My Well-being','Optional daily observations')
    const end=today(), start=new Date(end+'T00:00:00Z')
    start.setUTCDate(start.getUTCDate()-29)
    const since=start.toISOString().slice(0,10)
    const records=Object.entries(wellness()).filter(([,x])=>x.kind==='daily').sort((a,b)=>b[1].date.localeCompare(a[1].date))
    const recent=records.map(([,x])=>x).filter(x=>x.date>=since&&x.date<=end)
    return wellBox(wellDate()+wellRow(wellBtn('wbDaily','Daily check-in','',true)+wellBtn('wbMeaning','Meaningful Time'))+
      '<article class="lc-box"><h3>Last 30 days</h3><p>Each observation stands alone. Blank days are skipped.</p>'+
      wellLabels.map((label,i)=>{
        if(!label)return ''
        const values=recent.map(x=>x.answers[i]).filter(Boolean)
        return '<p>'+label+' · '+(values.length?uniq(values).map(v=>esc(v)+' × '+values.filter(a=>a===v).length).join(' · '):'No observations')+'</p>'
      }).join('')+'</article>'+
      '<h3>My check-ins</h3>'+records.map(([id,x])=>'<article class="lc-box">'+wellBtn('wbEdit',x.date,id)+'<p>'+wellSummary(x)+'</p></article>').join(''))
  }
  function momentRows(query=''){
    const chosen=state.collection||'All memories'
    const list=stories.filter(x=>{
      const record=wellness()['moment:'+x.id]
      return (chosen==='All memories'||(chosen==='Reflected' ? !!record : record?.lists.includes(chosen))) &&
        [x.title,x.date,record?.note].join(' ').toLowerCase().includes(query.trim().toLowerCase())
    })
    return list.slice(0,state.limit||20).map(x=>{
      const id='moment:'+x.id, record=wellness()[id]
      return '<article class="lc-box">'+compact(x)+(record?'<p>'+wellSummary(record)+'</p>':'')+
        wellBtn('wbMoment',record?'Review reflection':'Reflect on this memory',x.id)+'</article>'
    }).join('')+(list.length>(state.limit||20)?wellBtn('wbMore','More memories'):'')||'<p>No matching memories yet.</p>'
  }
  function meaningfulView(){
    cover('Meaningful Time','Quality of life · Your own reflections')
    return wellBox('<p>Choose a memory to reflect on it. Only the collections you select are used.</p>'+
      wellRow(['All memories','Reflected',...timeLists].map(t=>wellBtn('wbCollection',t,t,t===(state.collection||'All memories'))).join(''))+
      '<label class="le-field">Search memories and reflections<input id="wb-query" type="search" value="'+esc(state.find||'')+'"></label><div id="wb-list">'+momentRows(state.find)+'</div>')
  }
  function wellEditor(){
    const x=state.fields, moment=x.kind==='moment'
    const item=moment&&stories.find(s=>s.id===x.source)
    if(moment&&!item){cover('Memory unavailable','');return wellBox('Return to Meaningful Time.')}
    cover(moment?'Meaningful Time':x.kind==='area'?'Personal satisfaction':'Daily check-in',item?item.title:x.area||x.date)
    const options=moment?['Yes','Somewhat','No','Unsure']:x.kind==='area'?['Very dissatisfied','Dissatisfied','Mixed','Satisfied','Very satisfied']:['Very low','Low','Normal','High','Very high']
    return wellBox('<div id="wb-fields" class="le-form"><p>'+esc(x.date)+' · Every question is optional.</p>'+
      wellFields(x.kind).map((label,i)=>!label?'':'<label class="le-field">'+label+'<select name="answer'+i+'"><option value="">Unanswered</option>'+
        options.map(v=>'<option '+(x.answers[i]===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>').join('')+
      (moment?'<h3>My collections</h3>'+timeLists.map(t=>'<label class="fw-choice"><input type="checkbox" name="lists" value="'+t+'" '+(x.lists.includes(t)?'checked':'')+'>'+t+'</label>').join(''):'')+
      '<label class="le-field">'+(x.kind==='daily'?'What helped me recover?':'What would I like to remember?')+'<textarea rows="4" name="note">'+esc(x.note)+'</textarea></label>'+
      wellRow(wellBtn('wbSave','Save reflection','',true)+wellBtn('wbDiscard','Discard draft'))+'</div>')
  }
  function wellDraft(){
    const x=state.fields, root=$('#wb-fields')
    x.answers=wellFields(x.kind).map((label,i)=>label?root.querySelector('[name=answer'+i+']').value:(x.answers[i]||''))
    x.lists=Array.from(root.querySelectorAll('input:checked'),el=>el.value)
    x.note=root.querySelector('textarea').value
    drafts['wb:'+state.ref]={id:state.ref,areas:[],originalAreas:[],fields:x,base:state.base}
    return persistDrafts()
  }
  async function wellAction(action,value,prepare){
    if(action==='wbWellbeing'||action==='wbMeaning') change(action)
    else if(action==='wbCollection'){state.collection=value;state.limit=20}
    else if(action==='wbMore'){state.limit=(state.limit||20)+20;return render(scroller.scrollTop)}
    else if(action==='wbSave'||action==='wbDiscard'){
      const key='wb:'+state.ref
      if(action==='wbSave'){
        if(!prepare)void wellDraft()
        const x=state.fields
        if(!x.answers.some(Boolean)&&!x.lists.length&&!x.note.trim()) return notify('Choose an observation or write a note first.')
        if(x.kind==='moment'&&!stories.some(s=>s.id===x.source)) return notify('Memory unavailable.')
        const op={type:'wellness',id:state.ref,before:state.base,value:JSON.parse(JSON.stringify(x))}
        if(prepare)return prepare(op)
        if(!await savePlanEdit(op))return
      }
      delete drafts[key]
      if(!await persistDrafts())notify('Could not clear the local draft.')
      undo()
    } else {
      const kind=action==='wbDaily'?'daily':action==='wbArea'?'area':'moment'
      const date=$('#wb-date')?.value??today()
      if(!Journal.validDate(date)||date>today())return notify('Choose today or an earlier date.')
      const id=action==='wbEdit'?value:kind==='moment'?'moment:'+value:kind+':'+date+(kind==='area'?':'+value:'')
      const draft=drafts['wb:'+id], prior=wellness()[id]||null
      if(action==='wbEdit'&&!draft&&!prior)return
      change('wbEditor',id)
      state.base=draft?draft.base:prior
      state.fields=JSON.parse(JSON.stringify(draft?.fields||prior||{kind,date,answers:[],lists:[],note:'',
        area:kind==='area'?value:'',source:kind==='moment'?value:''}))
    }
    render()
  }
  // One foreground, explicitly requested snapshot. Never put totals in the
  // journal, navigation history, drafts, backups or the offline retry queue.
  let timeSnapshot=null, timeRequest=0, timeBusy=false, timeFailure=''
  const timeUnits=['Weekly','Monthly','Yearly']
  const timeTypes=['Work','Personal']
  const timeFocus=['Family','Friends','Health','Learning','Other']
  const timePrefs=()=>replica.view.data.timePreferences||{}
  const timeAreas=()=>orderAreas(uniq([...defaultAreas,...areas,...(timePrefs().mapping||[]).map(m=>m.area)]).filter(Boolean))
  function duration(ms){
    if(ms>0&&ms<60000)return 'Under 1 min'
    const minutes=Math.round(ms/60000)
    return Math.floor(minutes/60)+'h '+String(minutes%60).padStart(2,'0')+'m'
  }
  function timePeriod(){
    return reviewPeriod(state.timeUnit||'Weekly',state.timeAnchor||timeSnapshot.through)
  }
  function timeStats(period){
    const byCategory=new Map(), byArea=new Map(), byType=new Map(), byFocus=new Map()
    const mappings=new Map((timePrefs().mapping||[]).map(m=>[m.name,m]))
    const add=(map,key,n)=>map.set(key,(map.get(key)||0)+n)
    let total=0
    for(const [date,name,ms] of timeSnapshot.rows){
      if(date<period.start||date>period.end)continue
      total+=ms
      const rule=mappings.get(name)
      add(byCategory,name,ms)
      add(byArea,rule?.area||'',ms)
      add(byType,rule?.type||'',ms)
      add(byFocus,rule?.focus||'',ms)
    }
    return {total,byCategory,byArea,byType,byFocus}
  }
  function timeReport(){
    cover('Where My Time Goes','Time Tracker · Read-only')
    const error=timeFailure?'<p role="alert">'+esc(timeFailure)+'</p>':''
    if(!timeSnapshot)return wellBox('<article class="lc-box"><h3>Connect Time Tracker</h3>'+
      '<p>Use your Life Compass pairing to read daily category totals for this year and the two prior calendar years. No task titles, notes or timer controls are shared.</p>'+
      '<p>Totals stay in memory until you disconnect or reload. Refresh only when you choose. You can save mappings and time plans separately in Life Compass.</p>'+
      (timeBusy?'Reading totals…':wellBtn('ttLoad','Read Time Tracker totals','',true))+error+'</article>')
    const p=timePeriod(), result=timeStats(p), {total,byCategory,byArea,byType,byFocus}=result
    const prior=reviewPeriod(p.kind,adjacentReview(p,-1))
    const plan=new Map((timePrefs()[p.kind+p.start]||[]).map(x=>[x.area,x.hours]))
    function line(label,ms,base=total,area){
      return '<div class="tt-line"'+areaAccent(area)+'><div class="le-balance-line"><span>'+esc(label)+'</span><strong>'+duration(ms)+'</strong></div>'+
        '<div class="le-track"><span style="width:'+(base?100*ms/base:0)+'%"></span></div></div>'
    }
    function group(title,keys,values){
      return '<article class="lc-box"><h3>'+title+'</h3>'+keys.map(k=>line(k,values.get(k)||0)).join('')+
        (values.has('')?line('Unassigned',values.get('')):'')+'</article>'
    }
    const trends=[]
    for(let cursor=p;cursor.end>=timeSnapshot.from&&trends.length<6;cursor=reviewPeriod(p.kind,adjacentReview(cursor,-1)))
      trends.push([cursor.label+(cursor.start<timeSnapshot.from||cursor.end>timeSnapshot.through?' · Partial':''),timeStats(cursor).total])
    const max=Math.max(...trends.map(t=>t[1]))
    return wellBox(wellRow(timeUnits.map(u=>wellBtn('ttUnit',u,u,p.kind===u)).join(''))+
      wellRow((prior.end>=timeSnapshot.from?wellBtn('ttShift','Earlier','-1'):'')+'<strong>'+esc(p.label)+'</strong>'+
        (p.end<timeSnapshot.through?wellBtn('ttShift','Later','1'):''))+
      '<article class="lc-box"><h3>Tracked · '+duration(total)+'</h3><p>Eastern time · Snapshot '+esc(timeSnapshot.asOf.replace('T',' '))+'</p>'+
      (p.start<timeSnapshot.from||p.end>=timeSnapshot.through?'<p>Partial period · Includes running time up to refresh.</p>':'')+
      wellRow(timeBusy?'Refreshing…':wellBtn('ttLoad','Refresh totals')+wellBtn('ttDisconnect','Disconnect'))+error+'</article>'+
      wellRow(wellBtn('ttMap','Map categories','',true)+wellBtn('ttPlan','Plan hours'))+
      '<article class="lc-box"><h3>Time by category</h3><p>Tracker category, falling back to list name. Simultaneous categories count once under Overlap.</p>'+
      ([...byCategory].sort((a,b)=>b[1]-a[1]).map(([name,n])=>line(name??'Overlap',n)).join('')||'No time recorded for this period.')+'</article>'+
      '<article class="lc-box"><h3>Life areas · Planned and actual</h3><p>Plans cover the entire selected period. Only your mappings assign time.</p>'+
      orderAreas(uniq([...plan.keys(),...byArea.keys()])).map(k=>line((k||'Unassigned')+(plan.has(k)?' · Planned '+duration(plan.get(k)*3600000):''),byArea.get(k)||0,total,k)).join('')+'</article>'+
      group('Work and personal time',timeTypes,byType)+group('Time together, health and learning',timeFocus,byFocus)+
      '<article class="lc-box"><h3>'+p.kind+' trend</h3>'+trends.map(([label,n])=>line(label,n,max)).join('')+'</article>')
  }
  function timeEditor(){
    if(!timeSnapshot){cover('Disconnected','');return wellBox('Return to Where My Time Goes.')}
    const mapping=state.view==='ttMap', prior=state.before||[]
    cover(mapping?'Map categories':'Plan hours',mapping?'Apply across all periods':state.label)
    const pick=(key,values,current)=>'<label class="le-field">'+key+'<select><option value="">Unassigned</option>'+
      values.map(v=>'<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'
    return wellBox('<p>'+(mapping?'Assign categories to life areas, work or personal time, and a focus. Leave any selection blank to skip it.':'Enter decimal hours for the whole period. Leave blank to omit a plan.')+
      ' Only saved preferences sync with Life Compass. Time Tracker stays unchanged.</p>'+
      '<form id="tt-editor">'+state.names.map((name,i)=>{
        const old=prior.find(m=>(mapping?m.name:m.area)===name)
        return '<article class="lc-box"><h3>'+(mapping?esc(name):areaLabel(name))+'</h3>'+(mapping?
          pick('Life area',state.options,old?.area)+pick('Time type',timeTypes,old?.type)+pick('Focus',timeFocus,old?.focus):
          '<label class="le-field">Planned hours<input inputmode="decimal" type="number" min="0" step="any" value="'+esc(old?.hours??'')+'"></label>')+'</article>'
      }).join('')+'</form>'+wellRow(wellBtn('ttSave','Done','',true)+wellBtn('back','Back')))
  }
  async function timeAction(action,value,prepare){
    if(action==='ttHome')change('ttHome')
    else if(action==='ttLoad'){
      if(timeBusy||browser)return
      const token=++timeRequest
      timeBusy=true
      timeFailure=''
      render()
      try{
        const result=await native({op:'timeTotals'})
        if(token!==timeRequest)return
        const x=result?.value
        if(result.status!==200||x?.kind!=='timeTotals'||!Journal.validDate(x.from)||!Journal.validDate(x.through)||
          !Array.isArray(x.rows)||!x.rows.every(([d,k,n])=>Journal.validDate(d)&&(k===null||typeof k==='string')&&Number.isSafeInteger(n)&&n>0))throw Error()
        timeSnapshot=x
      }catch{
        timeFailure='Unable to read totals. Check pairing and connectivity.'+(timeSnapshot?' Showing the previous snapshot.':'')
      }finally{if(token===timeRequest)timeBusy=false}
      if(!['ttHome','xpCompare','fiSection','fwAlign','fwPage'].includes(state.view)||token!==timeRequest)return
    }else if(action==='ttDisconnect'){
      timeRequest++
      timeSnapshot=null
      timeFailure=''
      state.timeAnchor=null
    }else if(!timeSnapshot)return
    else if(action==='ttUnit'){state.timeUnit=value;state.timeAnchor=timeSnapshot.through}
    else if(action==='ttShift')state.timeAnchor=adjacentReview(timePeriod(),Number(value))
    else if(action==='ttMap'||action==='ttPlan'){
      const p=timePeriod(), mapping=action==='ttMap'
      const key=mapping?'mapping':p.kind+p.start
      change(action,key)
      state.label=p.label
      state.before=timePrefs()[key]||null
      state.options=timeAreas()
      state.names=mapping?uniq([...timeSnapshot.rows.map(r=>r[1]),...(state.before||[]).map(m=>m.name)]).filter(Boolean).sort((a,b)=>a.localeCompare(b)):
        orderAreas(uniq([...state.options,...(state.before||[]).map(m=>m.area)]))
    }else if(action==='ttSave'){
      const values=[]
      for(const [i,card] of Array.from($('#tt-editor').querySelectorAll('article')).entries()){
        const name=state.names[i]
        if(state.view==='ttMap'){
          const [area,type,focus]=Array.from(card.querySelectorAll('select'),el=>el.value)
          if(area||type||focus)values.push({name,area,type,focus})
        }else{
          const input=card.querySelector('input')
          if(!input.validity.valid||Number(input.value)>8785)return notify('Enter valid hours for '+name)
          if(input.value!=='')values.push({area:name,hours:Number(input.value)})
        }
      }
      if(prepare)return prepare({type:'timePreference',id:state.ref,before:state.before,value:values})
      if(!await savePlanEdit({type:'timePreference',id:state.ref,before:state.before,value:values}))return
      undo()
    }
    render()
  }
  const rhythms=['Ordinary week','Vacation','Busy season','Retirement','Custom']
  const rhythmFields=['My intention','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','Flexible time and rest']
  const alignmentFields=['What brought me the most joy?','What felt most demanding?','Did I spend enough time with the people I love?',
    'Which areas received too little attention?','How did my actions reflect my values?','What deserves more of my time?',
    'What can I simplify?','What could I stop doing?','What would make next week more fulfilling?',
    'What might I regret neglecting if I lived this way for five more years?']
  const rhythmData=()=>replica.view.data.lifeRhythm||{}
  const rhythmKey=p=>p.kind+':'+p.start
  const rhythmWeek=()=>reviewPeriod('Weekly',today())
  const rhythmNote=t=>'<p class="le-mini">'+esc(t)+'</p>'
  function rhythmSources(){
    const db=replica.view.data
    const groups={'Life Vision & Goals':[],'Personal Commitments':[],'Weekly Focus':[],'Relationships & Connections':[],'Personal Values & Life Principles':[]}
    const add=(i,key,title,action,ref)=>groups[Object.keys(groups)[i]].push({key,title,action,ref})
    for(const [id,g] of Object.entries(goals()))add(0,'goal:'+id,g.title,'seeGoal',id)
    for(const [id,r] of plans())add(1,'plan:'+id,r.plan.title,'seePlan',id)
    for(const [slot,v] of Object.entries(db.focus||{}))if(slot.startsWith('week:'))
      for(const item of v.items)add(2,'week:'+item.id,slot.slice(5)+' · '+item.title,'fwOpen','fwWeek:'+slot.slice(5))
    for(const x of Object.values(db.relationships||{}))if(x.kind==='circle'&&x.person)
      add(3,'person:'+x.id,PeopleMerge.normalize(db,x.person),'rcNotice',x.id)
    for(const x of Object.values(db.valuesLibrary||{}))if(['value','principle'].includes(x.kind))
      add(4,'value:'+x.id,x.title,'pvDetail',x.id)
    return groups
  }
  function rhythmEvidence(p){
    const periodEnd=p.end<today()?p.end:today()
    const entries=stories.filter(x=>!meta.has(x.id)&&x.date>=p.start&&x.date<=periodEnd)
    const meaningful=entries.filter(x=>wellness()['moment:'+x.id]?.answers[0]==='Yes')
    const time=timeSnapshot&&timeSnapshot.through>=p.start&&timeSnapshot.from<=p.end?timeStats(p):null
    const top=time&&[...time.byCategory].filter(([name])=>name!==null).sort((a,b)=>b[1]-a[1])[0]
    const intentions=replica.view.data.focus?.['week:'+p.start]?.items.filter(x=>x.status!=='Released')||[]
    const assigned=rhythmData()['use:'+p.start]
    const facts=[['Tracked time',time?duration(time.total):'No snapshot'],['Most tracked',top?top[0]:'No category'],
      ['Family time',time?.byFocus.has('Family')?duration(time.byFocus.get('Family')):'No mapped time'],
      ['Marked meaningful',meaningful.length?String(meaningful.length):'None marked']]
    if(p.kind==='Weekly')facts.push(['Intention',assigned?.answers[0]||intentions[0]?.title||'Not set'])
    return {facts,meaningful,intentions,assigned,time}
  }
  function rhythmFacts(x){
    return '<div class="rh-facts">'+x.facts.map(([label,value])=>'<div><span class="le-mini">'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>').join('')+'</div>'+
      (x.time?rhythmNote('Time Tracker · '+timeSnapshot.asOf.replace('T',' ')+' · Eastern time'):'')
  }
  function rhythmDashboard(){
    const p=rhythmWeek(), x=rhythmEvidence(p)
    return '<section class="lc-box pv-summary rh-summary">'+wellRow(link('rhWeek','My Life This Week')+rhythmNote(p.label))+
      rhythmFacts(x)+wellRow(link('rhIdeal','My Ideal Week')+link('rhReview','Life Alignment Review',rhythmKey(p)))+
      rhythmNote('Week ends '+p.end+' · '+(rhythmData()[rhythmKey(p)]?'Review saved':'Optional reflection'))+'</section>'
  }
  function rhythmWeekPage(){
    const p=rhythmWeek(), x=rhythmEvidence(p)
    state.asOf=today()
    cover('My Life This Week',p.label)
    const collection=(name,items)=>'<details class="lc-box"><summary>'+name+' ('+items.length+')</summary>'+items.map(i=>compact(i)).join('')+'</details>'
    return wellBox(rhythmFacts(x)+wellRow(wellBtn('rhIdeal','My Ideal Week')+wellBtn('rhReview','Life Alignment Review',rhythmKey(p),true))+
      (x.assigned?rhythmCard(x.assigned,rhythmFields):rhythmNote('No rhythm selected for this week.'))+
      '<h3>Weekly focus</h3>'+x.intentions.map(i=>rhythmNote(i.title)).join('')+link('fwOpen','Review weekly priorities','fwWeek:'+p.start)+
      collection('Marked meaningful',x.meaningful)+
      wellRow(link('wbWellbeing','My Well-being')+link('wbMeaning','Meaningful Time')+(browser?'':link('ttHome','Where My Time Goes'))))
  }
  function rhythmCard(record,labels){
    const sources=Object.values(rhythmSources()).flat()
    return '<article class="lc-box"><h3>'+esc(record.title)+'</h3>'+record.answers.map((text,i)=>text?
      '<h4>'+esc(labels[i])+'</h4><p class="bk-prose">'+esc(text)+'</p>':'').join('')+
      wellRow(record.refs.map(key=>{
        const s=sources.find(r=>r.key===key)
        return s?link(s.action,s.title,s.ref):rhythmNote('Link unavailable')
      }).join(''))+'</article>'
  }
  function rhythmIdeal(){
    const p=reviewPeriod('Weekly',state.rhDate||today()), db=rhythmData(), applied=db['use:'+p.start]
    const id='template:'+(state.rhIndex||0), record=db[id]
    cover('My Ideal Week','Life rhythm · '+p.label)
    return wellBox(wellRow(rhythms.map((name,i)=>wellBtn('rhSelect',name,i,id==='template:'+i)).join(''))+
      rhythmNote('Design a reusable week. Applying a template copies it only to the week you choose. No targets or reminders are created.')+
      wellRow(wellBtn('rhEdit',drafts['rh:'+id]?'Continue template':record?'Edit template':'Design this week',id,true)+
        (record?wellBtn('rhUse','Use for this week',id):''))+
      wellRow(wellBtn('rhMove','Previous week','-1')+rhythmNote(p.label)+wellBtn('rhMove','Next week','1'))+
      (applied?'<details class="lc-box"><summary>Selected · '+esc(applied.title)+'</summary>'+rhythmCard(applied,rhythmFields)+'</details>':rhythmNote('No rhythm selected.'))+
      (record?rhythmCard(record,rhythmFields):'<article class="lc-box"><h3>'+rhythms[state.rhIndex||0]+'</h3>'+rhythmNote('Start with one intention, such as a family dinner, an afternoon walk or a quiet Sunday. Leave any day open.')+'</article>')+
      wellRow(link('fwOpen','Weekly Focus','fwWeek:'+p.start)+link('rhReview','Life Alignment Review',rhythmKey(p))))
  }
  function rhythmReview(){
    const p=reviewPeriod(state.rhKind,state.rhDate), key=rhythmKey(p), db=rhythmData(), record=db[key]
    cover('Life Alignment Review',p.label)
    return wellBox(wellRow(reviewKinds.map(k=>wellBtn('rhUnit',k,k,k===p.kind)).join(''))+
      wellRow(wellBtn('rhMove','Earlier','-1')+rhythmNote(p.label)+wellBtn('rhMove','Later','1'))+
      wellRow(wellBtn('rhEdit',drafts['rh:'+key]?'Continue review':record?'Edit answers':'Reflect now',key,true)+link('rhIdeal','My Ideal Week'))+
      (record?rhythmCard(record,alignmentFields)+'<label class="le-field">Choose an answer<select id="rh-choice">'+
        record.answers.map((text,i)=>text?'<option value="'+i+'">'+esc(alignmentFields[i])+'</option>':'').join('')+'</select></label>'+
        wellRow(wellBtn('rhPlan','Draft commitment')+wellBtn('rhFocus','Draft weekly priority'))+rhythmNote('Review and save separately. Weekly priorities open in the current week.'):'')+
      '<h3>From this period</h3>'+rhythmFacts(rhythmEvidence(p))+
      '<h3>Saved reviews</h3>'+ (Object.keys(db).filter(k=>reviewKinds.includes(k.split(':')[0])).sort((a,b)=>b.slice(-10).localeCompare(a.slice(-10))).map(k=>link('rhReview',db[k].title,k)).join('')||rhythmNote('No reviews saved yet.')))
  }
  function rhythmEditor(){
    const x=state.rhFields, template=state.ref.startsWith('template:'), labels=template?rhythmFields:alignmentFields
    cover(template?'Design my week':'Life Alignment Review',x.title)
    const links=Object.entries(rhythmSources()).map(([label,items])=>'<details class="lc-box"><summary>'+esc(label)+'</summary>'+
      (items.map(s=>'<label class="fw-choice"><input type="checkbox" value="'+esc(s.key)+'" '+(x.refs.includes(s.key)?'checked':'')+'>'+esc(s.title)+'</label>').join('')||rhythmNote('Nothing to link yet.'))+'</details>').join('')
    return wellBox('<div id="rh-fields" class="le-form">'+rhythmNote('Every prompt is optional.')+
      (template?'<label class="le-field">Rhythm name<input name="rhTitle" value="'+esc(x.title)+'"></label>':'')+
      labels.map((label,i)=>(!template&&(i===0||i===5)?'<h3>'+(i?'Looking forward':'Looking back')+'</h3>':'')+
        '<label class="le-field">'+esc(label)+'<textarea rows="2" name="rh'+i+'">'+esc(x.answers[i])+'</textarea></label>').join('')+
      '<h3>Optional links</h3>'+links+wellRow(wellBtn('rhSave',template?'Save template':'Save alignment review','',true)+wellBtn('rhDiscard','Discard draft'))+'</div>')
  }
  function rhythmRead(){
    const x=state.rhFields, root=$('#rh-fields')
    x.title=root.querySelector('input[name=rhTitle]')?.value??x.title
    x.answers=Array.from(root.querySelectorAll('textarea'),el=>el.value.trim())
    const refs=new Set(x.refs)
    for(const el of root.querySelectorAll('input[type=checkbox]'))el.checked?refs.add(el.value):refs.delete(el.value)
    x.refs=[...refs]
  }
  function rhythmDraft(){
    state.rhDiscarding=false
    $('[data-do=rhDiscard]').textContent='Discard draft'
    rhythmRead()
    drafts['rh:'+state.ref]={id:state.ref,areas:[],originalAreas:[],fields:state.rhFields,base:state.rhBase}
    persistDrafts().then(ok=>{if(!ok)notify('Could not store the draft on this device.')})
  }
  async function rhythmAction(action,value,prepare){
    const db=rhythmData()
    if(action==='rhWeek'||action==='rhIdeal')change(action)
    else if(action==='rhReview'){
      const [kind,date]=(value||rhythmKey(rhythmWeek())).split(':')
      change(action)
      state.rhKind=kind
      state.rhDate=date
    }else if(action==='rhSelect')state.rhIndex=Number(value)
    else if(action==='rhUnit')state.rhKind=value
    else if(action==='rhMove')state.rhDate=adjacentReview(reviewPeriod(state.rhKind||'Weekly',state.rhDate||today()),Number(value))||today()
    else if(action==='rhEdit'){
      const draft=drafts['rh:'+value], [kind,d]=value.split(':')
      change('rhEditor',value)
      state.rhBase=draft?draft.base:db[value]||null
      state.rhFields=JSON.parse(JSON.stringify(draft?.fields||state.rhBase||{title:kind==='template'?rhythms[Number(d)]:kind+' · '+reviewPeriod(kind,d).label,answers:[],refs:[]}))
    }else if(action==='rhUse'){
      const id='use:'+reviewPeriod('Weekly',state.rhDate||today()).start
      if(!db[value])return
      if(db[id]&&!Journal.equal(db[id],db[value])&&state.rhConfirm!==id+value){
        state.rhConfirm=id+value
        return notify('Tap again to replace this week’s selection.')
      }
      if(!await savePlanEdit({type:'rhythm',id,before:db[id]||null,value:db[value]}))return
      state.rhConfirm=''
    }else if(action==='rhSave'||action==='rhDiscard'){
      if(action==='rhDiscard'&&drafts['rh:'+state.ref]&&!state.rhDiscarding){
        state.rhDiscarding=true
        $('[data-do=rhDiscard]').textContent='Confirm discard'
        return
      }
      if(action==='rhSave'){
        rhythmRead()
        const x=state.rhFields
        if(!x.title.trim()||(!x.answers.some(Boolean)&&(!state.ref.startsWith('template:')||!x.refs.length)))return notify(state.ref.startsWith('template:')?'Keep a name and add an intention or link.':'Write at least one answer to save this review.')
        const op={type:'rhythm',id:state.ref,before:state.rhBase,value:JSON.parse(JSON.stringify(x))}
        if(prepare)return prepare(op)
        if(!await savePlanEdit(op))return
      }
      delete drafts['rh:'+state.ref]
      if(!await persistDrafts())notify('Could not clear the local draft.')
      undo()
    }else if(action==='rhPlan'||action==='rhFocus'){
      const record=db[rhythmKey(reviewPeriod(state.rhKind,state.rhDate))]
      const title=record?.answers[Number($('#rh-choice')?.value)]
      if(!title)return
      if(action==='rhPlan')openPlan(null,{title,purpose:'Life Alignment Review · '+record.title})
      else{
        const start=rhythmWeek().start, items=replica.view.data.focus?.['week:'+start]?.items||[]
        if(drafts['focus:fwWeek:'+start])return notify('Finish your weekly focus draft first.')
        if(items.length>=3)return notify('This week already has three priorities.')
        if(items.some(x=>x.title===title))return notify('Already in weekly focus.')
        change('fwWeek',start)
        state.rhPriority=title
      }
    }
    render()
  }
  function balanceAreaView() {
    const report = balanceData(state.days,state.anchor)
    state.asOf = today()
    cover('<h1>'+areaLabel(state.ref)+'</h1>',report.range,true)
    const row = report.rows.find(r => r.name === state.ref)
    if (!row) return '<p>This area is no longer visible.</p>'
    const period = (label,range,items,share) => `<section class="le-block">
      <h3>${label} · ${percentage(share)}</h3>
      <p>${range} · ${memories(items.length)}</p>
      ${items.map(x=>compact(x)).join('')}</section>`
    return `<div class="le-length le-balance">
      ${row.target===null ? '' : '<p>Personal target · '+esc(row.target)+'%</p>'}
      ${satisfaction(row.name)}
      ${period('Current',report.range,row.now,row.share)}
      ${period('Previous',report.previous,row.prior,row.before)}</div>`
  }
  let dismissedPatterns = new Set(), patternRows = []
  const patternStore = 'life-patterns-v1'
  async function loadPatterns(){
    try {
      const keys = browser ? JSON.parse(sessionStorage.getItem(patternStore)||'[]') :
        (await native({op:'patterns'})).keys
      if(Array.isArray(keys)) dismissedPatterns = new Set(keys)
    } catch { /* Reading the journal remains available without preferences. */ }
  }
  function discoverPatterns(){
    const groups = new Map()
    function add(kind,label,x,evidence,match=true){
      label = label.normalize('NFKC').trim().replace(/\s+/g,' ').replace(/[.!。]+$/,'')
      if(!label) return
      const key = JSON.stringify([kind,label.toLowerCase()])
      if(!groups.has(key)) groups.set(key,{key,kind,label,hits:new Map(),total:new Set()})
      const g = groups.get(key)
      g.total.add(x.id)
      if(match) g.hits.set(x.id,{x,evidence})
    }
    for(const x of stories){
      const r=x.raw, topic=x.topic.trim() || r.title?.trim() || ''
      add('Repeated lesson',x.lesson,x,x.lesson)
      if(r.decision && ['Yes','No','With changes'].includes(r.again))
        add('Decision',x.topic.trim() || r.area || topic,x,'Would choose again · Yes',r.again==='Yes')
      if(!r.actionStatus || r.actionStatus==='Open') add('Unfinished intention',x.next,x,x.next)
    }
    return [...groups.values()].filter(g=>{
      if(g.hits.size<2 || (g.kind==='Decision' && g.hits.size!==g.total.size)) return false
      return true
    }).sort((a,b)=>b.hits.size-a.hits.size)
  }
  function patternsView(){
    cover('Patterns','Across all years')
    patternRows=discoverPatterns()
    const hidden=patternRows.filter(g=>dismissedPatterns.has(g.key)).length
    const cards=patternRows.map((g,i)=>{
      if(dismissedPatterns.has(g.key)!==!!state.showHidden) return ''
      return `<article class="le-block" style="overflow-wrap:anywhere">
        <p class="le-mini">${g.kind} · ${g.hits.size} matches${g.total.size>g.hits.size?' of '+g.total.size+' rated entries':''}</p>
        <h3>${esc(g.label)}</h3>
        <details><summary>Dates &amp; evidence</summary>${[...g.hits.values()].map(({x,evidence})=>
          `<p>${esc(displayDate(x))} · ${link('read',x.title,x.id)}<br>${esc(evidence)}</p>`).join('')}</details>
        <div class="le-row le-plan-actions">${state.showHidden?'':btn('patternPlan','Make commitment','le-ghost',i)}
        ${btn('patternHide',state.showHidden?'Restore':'Dismiss','le-ghost',i)}</div></article>`
    }).join('')
    return `<div class="le-length"><p>Patterns require at least two matching entries. Decisions require unanimous Yes by topic or area. Lessons and open steps match wording.</p>
      <p class="le-mini">Matches show associations only. Dismissals stay ${browser?"in this tab until sign-out or close":"on this device"}.</p>
      ${hidden||state.showHidden?btn('patternToggle',state.showHidden?'Back to patterns':'Dismissed · '+hidden,'le-ghost'):''}
      ${cards||'<p>No matching patterns yet.</p>'}</div>`
  }
  // A commitment is separate from its supporting memories. Only an explicit
  // completion counts toward the target. Never derive activity from a link.
  function planId(prefix) {
    return prefix + '-' + Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2,'0')).join('')
  }
  const planRecords = () => replica.view.data.commitments ?? {}
  // Reserve a disjoint length from random 32-digit manual log IDs.
  function evidenceKey(id) {
    return 'log-f' + Array.from(id,
      char=>char.codePointAt(0).toString(16).padStart(6,'0')).join('')
  }
  function progress(record,now,findMatches=true) {
    const p = record.plan
    const entries = Object.entries(record.log ?? {}).filter(([,x])=>Journal.validDate(x.date))
    const logs = entries.filter(([,x])=>!x.removed && !x.sourceId)
    const manual = new Set(logs.map(([,x])=>x.date))
    const review = []
    if(!findMatches&&!entries.some(([,x])=>x.sourceId&&!x.removed)){
      logs.sort((a,b)=>b[1].date.localeCompare(a[1].date))
      return {logs,review}
    }
    const groups = [
      ['meet','met','meeting'],['friend','friends','朋友','好友'],
      ['exercise','exercised','exercising','workout','锻炼','运动','健身'],
      ['walk','walked','walking','散步'],['run','ran','running','跑步'],
      ['read','reading','读书','阅读']
    ]
    const words = text=>text.normalize('NFKC').toLowerCase().match(/[a-zà-ž]+|[\p{Script=Han}]+/gu) || []
    const contains = (list,w)=>list.includes(w) || (/\p{Script=Han}/u.test(w) && list.some(t=>t.includes(w)))
    const title = words(p.title)
    const terms = groups.filter(g=>g.some(w=>contains(title,w)))
    for (const w of title) {
      if (w.length>=4 && !terms.some(g=>g.includes(w)) &&
          !'every with from have more this once twice times week weekly month monthly daily year each about after before spend time make take'.split(' ').includes(w)) terms.push([w])
    }
    for (const x of stories) {
      if (meta.has(x.id) || !x.id) continue
      const key = evidenceKey(x.id)
      const old = record.log?.[key] ?? null
      if (old && !old.removed) {
        if (!manual.has(old.date)) logs.push([key,old])
        else review.push({key,x,old,covered:true})
        continue
      }
      if (!findMatches || p.status!=='Active' || x.date<p.start || x.date>now || (p.end && x.date>p.end) ||
          manual.has(x.date) || !Journal.validDate(x.date)) continue
      const body = words(x.title+' '+x.note)
      const hits = terms.map(g=>g.find(w=>contains(body,w))).filter(Boolean)
      if (hits.length>=Math.max(1,Math.min(2,terms.length))) review.push({key,x,old,hits})
    }
    logs.sort((a,b)=>b[1].date.localeCompare(a[1].date))
    return {logs,review}
  }
  function evidenceView(id,review) {
    const row = ({key,x,old,hits,covered})=>`<div class="le-log">
      ${esc(displayDate(x))} · ${link('read',x.title,x.id)}
      <p class="le-mini">${covered?'Manual log takes precedence on '+longdate(old.date)+'. This confirmation is not counted.':'Journal mentions “'+esc(hits.join('”, “'))+'”.'}</p>
      <div class="le-row">${covered ? '' : btn('confirmMatch','Confirm completion','le-go',id+':'+key)}
      ${old?.removed?'':btn('ignoreMatch',covered?'Remove confirmation':'Ignore','le-ghost',id+':'+key)}</div></div>`
    const pending = review.filter(r=>!r.old)
    const ignored = review.filter(r=>r.old?.removed)
    return review.filter(r=>r.covered).map(row).join('') +
      (pending.length?`<details open><summary>Possible matches · ${pending.length}</summary>${pending.map(row).join('')}</details>`:'') +
      (ignored.length?`<details><summary>Ignored · ${ignored.length}</summary>${ignored.map(row).join('')}</details>`:'')
  }
  const prompts = ['What went well?', 'What got in the way?', 'Is this still important to you?', 'What would you do differently?']
  const choices = {Continue:'Active', Increase:'Active', Reduce:'Active', Pause:'Paused', Complete:'Completed', Retire:'Abandoned'}
  function termsOf(p) {
    const {start,end,status,target,frequency} = p
    return {start,end,status,target,frequency}
  }
  function preserveTerms(before,after) {
    if (before && before.title!==after.title)
      after.previousTitles = [...(before.previousTitles||[]),{until:today(),title:before.title}]
    if (before && !Journal.equal(termsOf(before),termsOf(after))) {
      after.history = [...(before.history || []),{until:today(),title:before.title,...termsOf(before)}]
    }
    return after
  }
  function resultFor(p,logs,period) {
    let target = 0
    const entries = logs.filter(([,x])=>x.date>=period.start && x.date<=period.end)
    const versions = [...(p.history || []),p]
    for (let day=period.start; day && day<=period.end; day=adjacentReview({end:day},1)) {
      const v = versions.find(x=>!x.until || day<x.until)
      if (day<v.start || (v.end && day>v.end) || v.status!=='Active') continue
      const span = v.frequency==='Daily'?null:reviewPeriod(v.frequency,day)
      target += v.target / (span ? 1+(Date.parse(span.end)-Date.parse(span.start))/86400000 : 1)
    }
    const actual = entries.length
    const goal = target ? Number(target.toFixed(3)) : 0
    const summary = 'Target '+goal+' · Actual '+actual+(goal?' · '+Math.round(100*actual/target)+'%':'')
    return {summary,entries,goal,actual}
  }
  function trends(id,p,logs,now) {
    const first = [p.start,...(p.history||[]).map(v=>v.start),...logs.map(([,x])=>x.date)].sort()[0]
    return ['Weekly','Monthly','Yearly'].map(kind=>{
      let period = reviewPeriod(kind,now)
      const rows = []
      for (let i=0;i<12 && period && period.end>=first;i++) {
        const {summary,entries,goal} = resultFor(p,logs,period)
        const key = kind+':'+period.start
        const saved = p.reviews?.[key]
        const evidence = entries.map(([,x])=>'<p>'+longdate(x.date)+' · '+(x.sourceId && get(x.sourceId)?link('read',get(x.sourceId).title,x.sourceId):esc(x.note||'Manual completion'))+'</p>').join('')
        rows.push(`<div class="le-log"><details><summary>${period.label}${i?'':' · In progress'}<br>${summary}</summary>
          ${evidence || '<p>No recorded completions.</p>'}</details>
          ${saved?`<details><summary>Reviewed · ${esc(saved.choice)}</summary><p class="le-note">${esc(saved.notes)}</p>
          <p>Preview a personal reflection. Only Save in the journal editor adds it to Life Compass.</p>
          ${btn('publishPlan','Preview journal reflection','le-ghost',id+':'+key)}</details>`:
          i && kind!=='Yearly' && (goal || entries.length)?btn('adjust','Review & adjust','le-ghost',id+':'+key):''}</div>`)
        const previous = adjacentReview(period,-1)
        period = previous && reviewPeriod(kind,previous)
      }
      return `<details><summary>${kind} progress</summary>${rows.join('')||'Tracking begins on '+longdate(p.start)+'.'}</details>`
    }).join('')
  }
  function adjustment() {
    const p = state.original
    cover('Review & Adjustment',p.title)
    return `<form id="le-plan-form" class="le-length le-form le-plans">
      <h3>${esc(p.title)} · ${state.periodInfo.label}</h3><p>${state.result.summary}</p>
      <p>Optional reflection</p>
      ${prompts.map((q,i)=>`<label class="le-field">${q}<textarea rows="2" name="q${i}">${esc(state.values['q'+i]||'')}</textarea></label>`).join('')}
      <label class="le-field">From today · currently ${p.target} / ${p.frequency.toLowerCase()} (${p.status})<select name="decision">${Object.keys(choices).map(x=>`<option ${x===state.values.decision?'selected':''}>${x}</option>`).join('')}</select></label>
      <label class="le-field">New target for Increase or Reduce<input type="number" name="target" value="${esc(state.values.target)}"></label>
      <p>Reviews stay with this commitment. You can choose to share one with your journal later.</p>
      <p class="le-error" role="alert"></p>${btn('planSave','Save review','le-go')}${btn('back','Cancel','le-ghost')}</form>`
  }
  function planCard(id,record,now) {
    const p = record.plan
    const {logs,review} = progress(record,now)
    const anchor = now < p.start ? p.start : p.end && now > p.end ? p.end : now
    const period = p.frequency === 'Daily' ? {start:anchor,end:anchor,label:longdate(anchor)}
      : reviewPeriod(p.frequency,anchor)
    const count = logs.filter(([,x]) => x.date >= period.start && x.date <= period.end &&
      x.date >= p.start && (!p.end || x.date <= p.end)).length
    const linked = p.linkedIds.map(get).filter(Boolean)
    const active = p.status === 'Active'
    const phase = !active ? p.status : now < p.start ? 'Upcoming' : now > anchor ? 'Ended' : 'Active'
    const span = longdate(p.start) + (p.end ? ' – '+longdate(p.end) : ' onward')
    return `<article class="le-plan">
      <div class="le-split le-mini"><strong>${phase}</strong><span>${p.frequency} · ${period.label}</span></div>
      <h3 class="area-heading"${areaAccent(p.area)}>${esc(p.title)}</h3>
      ${p.purpose ? `<p>${esc(p.purpose)}</p>` : ''}
      ${supportingGoals(id,p)}
      <div class="le-plan-count"><strong>${count} / ${p.target}</strong> done</div>
      <div class="le-track"${areaAccent(p.area)}><span style="width:${Math.min(100,100*count/p.target)}%"></span></div>
      <p class="le-mini">${span}</p>
      <div class="le-row">
        ${active && now >= p.start ? btn('planLog',phase === 'Ended' ? 'Log past completion' : 'Log completion','le-go',id) : ''}
        ${valueLinks('plan:'+id)}
        ${btn('planEdit','Edit commitment','le-ghost',id)}
      </div>
      ${p.reviews ? `<details><summary>Saved reviews · ${Object.keys(p.reviews).length}</summary>
        ${Object.entries(p.reviews).reverse().map(([key,r])=>`<section><p class="le-note">${esc(r.notes)}</p>
        ${btn('publishPlan','Preview journal reflection','le-ghost',id+':'+key)}</section>`).join('')}</details>` : ''}
      <h3>Progress trends</h3>
      <p class="le-mini">Last 12 periods including this one. Targets reflect active days, prorated across calendar periods. Open a date for evidence. Review a finished week or month below.</p>
      ${trends(id,p,logs,now)}
      ${evidenceView(id,review)}
      <details><summary>Completion history · ${logs.length}</summary>
        ${logs.map(([key,x])=>`<div class="le-log"><b>${longdate(x.date)}</b>
          ${x.sourceId ? link('read',get(x.sourceId).title,x.sourceId) : ''}
          ${x.note ? `<p>${esc(x.note)}</p>` : ''}
          <details><summary>Correct entry</summary>
            ${btn('planRemove','Remove this completion','le-ghost',id+':'+key)}</details></div>`).join('') ||
          '<p>Each saved completion will appear here.</p>'}
      </details>
      ${linked.length ? `<details><summary>Supporting memories · ${linked.length}</summary>
        ${linked.map(x=>`<p>${esc(displayDate(x))} · ${link('read',x.title,x.id)}</p>`).join('')}</details>` : ''}
    </article>`
  }
  function commitmentsView() {
    state.asOf = today()
    const records = Object.entries(planRecords()).filter(([,r])=>Journal.validPlan(r?.plan))
    records.sort(([,a],[,b])=>Journal.commitmentStates.indexOf(a.plan.status) -
      Journal.commitmentStates.indexOf(b.plan.status) || b.plan.start.localeCompare(a.plan.start))
    cover('Personal Commitments','Across all years')
    return `<div class="le-length le-plans">
      <h2>Progress Tracking</h2>
      <p><strong>Commitment Review &amp; Adjustment</strong></p>
      <p class="le-mini">Each finished week and month is ready to review automatically. Explore weekly, monthly and yearly trends, reflect or adjust your plan.</p>
      <p class="le-mini">Review journal matches by keyword. Confirm only completed activities. A manual log covers that date and takes priority over matches.</p>
      <div class="le-balance-actions">${btn('planNew','New commitment','le-go')}
        ${btn('patterns','Explore patterns','le-ghost') }${btn('lessons','Review lessons','le-ghost')}</div>
      ${records.length ? records.filter(([id])=>!state.focusId||state.focusId===id).map(([id,r])=>planCard(id,r,state.asOf)).join('') :
        `<section class="le-look"><h3>What would you like to keep doing?</h3>
        <p>Start with a small, specific action. For example, meet a friend twice a month.</p>
        <p>Choose a target and link the memories that inspired it. Log each time you follow through.</p></section>`}
      <p class="le-mini">Only completions you log or confirm count toward your target. Weeks start on Monday. You can pause a commitment and keep its history.</p>
    </div>`
  }
  function openPlan(id,seed={}) {
    const original = id ? planRecords()[id].plan : null
    change('planEditor',id || planId('plan'))
    state.original = original
    state.values = {...(original || {title:'',purpose:'',start:today(),end:'',frequency:'Monthly',
      target:1,status:'Active',linkedIds:[],...seed})}
    state.links = new Set(state.values.linkedIds)
  }
  function planSources() {
    const query = (state.planQuery || '').trim().toLowerCase()
    const selected = stories.filter(x=>state.links.has(x.id))
    const matches = stories.filter(x=>!state.links.has(x.id) &&
      [x.title,x.date,x.topic,x.lesson,x.raw.decision,x.note,...x.people].join(' ').toLowerCase().includes(query)).slice(0,12)
    const row = x => `<label><input type="checkbox" data-source="${esc(x.id)}" ${state.links.has(x.id)?'checked':''}>
      <span>${esc(x.title)}<small>${esc(displayDate(x))}${x.lesson?' · Lesson':''}${x.raw.decision?' · Decision':''}</small></span></label>`
    return `<strong>Linked · ${selected.length}</strong>${selected.map(row).join('')}
      <strong>${query?'Search results':'Recent memories'}</strong>${matches.map(row).join('') || '<p>No other matches.</p>'}`
  }
  function planEditor() {
    const p = state.values
    const options = (list,key) => list.map(x=>`<option ${x===p[key]?'selected':''}>${x}</option>`).join('')
    const logging = state.view === 'planLog'
    cover(logging ? 'Log completion' : state.original ? 'Edit commitment' : 'New commitment','Personal Commitments')
    return `<form id="le-plan-form" class="le-length le-form le-plans" novalidate>
    ${logging ? `<h3>${esc(state.original.title)}</h3>
      <label class="le-field">Date completed<input type="date" name="date" min="${state.original.start}" max="${state.latest}" value="${esc(p.date)}"></label>
      <label class="le-field">Note (optional)<textarea name="note" rows="3">${esc(p.note)}</textarea></label>` :
      `<label class="le-field">Commitment<input name="title" placeholder="Meet a friend" value="${esc(p.title)}"></label>
      <label class="le-field">Purpose<textarea name="purpose" rows="2" placeholder="Why does this matter to you?">${esc(p.purpose)}</textarea></label>
      <div class="le-pair"><label class="le-field">Target per period<input name="target" type="number" inputmode="numeric" min="1" max="9999" value="${esc(p.target)}"></label>
      <label class="le-field">Frequency<select name="frequency">${options(Journal.frequencies,'frequency')}</select></label></div>
      <div class="le-pair"><label class="le-field">Start date<input type="date" name="start" value="${esc(p.start)}"></label>
      <label class="le-field">End date (optional)<input type="date" name="end" value="${esc(p.end)}"></label></div>
      <label class="le-field">Status<select name="status">${options(Journal.commitmentStates,'status')}</select></label>
      <details id="le-plan-links" ${state.sourcesOpen?'open':''}><summary>Supporting memories · <span id="le-linked-count">${stories.filter(x=>state.links.has(x.id)).length}</span></summary>
      <label class="le-field">Find a memory<input name="lookup" type="search" placeholder="Title, person, lesson or date" value="${esc(state.planQuery||'')}"></label>
      <div id="le-sources">${planSources()}</div></details>`}
      <p class="le-error" role="alert"></p>
      <div class="le-row">${btn('planSave',logging?'Save completion':'Save commitment','le-go') }${btn('back','Cancel','le-ghost')}</div>
    </form>`
  }
  function rememberPlanInput(el) {
    if (el.name==='status' && el.value==='Completed' && $('#pg-completion')) $('#pg-completion').open=true
    if (state.view==='goalEditor' && el.name==='horizon') {
      state.values.horizon = el.value
      const parent = el.form.elements.parentGoal
      parent.innerHTML = parentGoalOptions(state.ref,el.value,parent.value)
    } else if (el.name==='milestoneDue') {
      state.values.milestoneDates = readMilestoneDates(el.form)
    } else if (state.view==='goalEditor' && ['steps','doneStep'].includes(el.name)) {
      state.values.completedSteps = new FormData(el.form).getAll('doneStep').map(text=>({text}))
      if (el.name==='steps') {
        state.values.steps = el.value
        $('#le-milestones').innerHTML = milestoneControls(state.values)
      }
    } else if (el.dataset.source !== undefined) {
      if (el.checked) state.links.add(el.dataset.source)
      else state.links.delete(el.dataset.source)
      $('#le-linked-count').textContent = stories.filter(x=>state.links.has(x.id)).length
    } else if (el.name === 'lookup') {
      state.planQuery = el.value
      $('#le-sources').innerHTML = planSources()
    } else if (el.name) state.values[el.name] = el.value
    state.sourcesOpen = $('#le-plan-links')?.open
  }
  // Share validation and operation construction with the explicit save actions.
  // Keep the live controls mounted, including the caret and any composed text.
  const yearWritingSpec=['#year-writing','saveYear','form:','yearBase']
  const writingForms={
    year:yearWritingSpec, reviewReflection:yearWritingSpec,
    xpEditor:['#xp-fields','xpSave','xp:','base'],
    bkBuilder:['#bk-form','bkSave','bk:','base'],
    drEditor:['#dream-fields','drSave','dream:','base'],
    pvEditor:['#pv-form','pvSave','values:','base'],
    rcEditor:['#rc-form','rcSave','rc:','base'],
    lsEditor:['#ls-form','lsSave','ls:','base'],
    wbEditor:['#wb-fields','wbSave','wb:','base'],
    rhEditor:['#rh-fields','rhSave','rh:','rhBase'],
    fwDay:['#fw-form','fwSave','focus:fwDay:','focusBase'],
    fwWeek:['#fw-form','fwSave','focus:fwWeek:','focusBase']
  }
  function writingSpec(){
    if(state.view==='ttPlan'||state.view==='ttMap')return ['#tt-editor','ttSave','form:','before']
    if(state.editFocus?.before)return ['#lc-focus','focusSave','form:','priorityBase']
    if(state.view==='growthLesson'&&state.original?.lessonApplication)return ['#pg-lesson','growthSave','form:','lessonBase']
    if(state.view==='reflect'||state.view==='lesson')return ['#le-editor','save','form:', 'editBase']
    if(state.view==='goalEditor'&&state.original&&!state.editVision)return ['#le-plan-form','goalSave','form:','original']
    if(state.view==='planEditor'&&state.original)return ['#le-plan-form','planSave','form:','original']
    if(state.cycleEdit&&!state.cycleEdit.add&&state.cycleEdit.kind!=='dates')return ['#tw-form','twSave','form:','cycleBase']
    if(state.editVision)return ['#le-plan-form','goalSave','vision:','original']
    // A new private project remains a draft until its first explicit creation.
    if(['xpEditor','bkBuilder','drEditor'].includes(state.view)&&!state.base &&
      !(state.view==='xpEditor'&&['transformation','observation','checkin','compare'].includes(state.work?.kind)))return
    return writingForms[state.view]
  }
  function activeWriting(){
    const spec=writingSpec()
    return spec && main.querySelector(spec[0])
  }
  function writingAction(){return writingSpec()?.[1]}
  function writingKey(){
    if(writingSpec()?.[2]==='form:')return activeWriting()?.dataset.localForm
    const date=Journal.validDate(state.ref)?state.ref:today()
    const id=state.editVision || (state.view==='fwWeek'?reviewPeriod('Weekly',date).start:state.view==='fwDay'?date:state.ref)
    return writingSpec()[2]+id
  }
  let writingTimer,writingPending
  function cancelWriting(){
    clearTimeout(writingTimer)
    writingTimer=null
  }
  function writingStatus(form,message){
    let status=form.querySelector('[data-writing-status]')
    if(!status){
      status=document.createElement('small')
      status.dataset.writingStatus=''
      status.setAttribute('role','status')
      form.append(status)
    }
    status.textContent=message
  }
  function scheduleWriting(event){
    const form=activeWriting()
    if(!form?.contains(event.target)||event.target.type==='search')return
    const draft=drafts[writingKey()]
    if(!draft)return
    cancelWriting()
    const discard=form.querySelector('[data-do$="Discard"]')
    if(discard)discard.hidden=false
    if(event.isComposing||composing)return
    // Moving items to another week and sending a letter reply are explicit actions.
    if(draft.carry?.length || draft.fields.response?.trim() || draft.reordered){
      writingStatus(form,'Draft only · Save to confirm')
      return
    }
    writingStatus(form,'Saving…')
    writingTimer=setTimeout(()=>{
      if(activeWriting()===form && drafts[writingKey()]===draft)flushWriting()
      else cancelWriting()
    },750)
  }
  function flushWriting(){
    cancelWriting()
    if(writingPending)return writingPending.then(flushWriting)
    const form=activeWriting()
    if(!form || composing)return
    const key=writingKey(), draft=drafts[key], screen=state
    if(!draft)return
    const base=writingSpec()[3], action=writingAction(), owner=editor
    let accepted=false
    async function commit(op){
      const yearly=action==='saveYear'
      if(op){
        // Books and experiments keep working copies that can change during a save.
        if(['book','experiment','dream'].includes(op.type))op=JSON.parse(JSON.stringify(op))
        const payload=op.type==='reflection'?op.text:op.type==='event'?op.fields:op.value
        const value=op.type==='focus'?payload[op.id]:payload
        // One history checkpoint per editing session, not one per typing pause.
        if(!yearly && form.lastWritten===screen[base] && screen[base]){
          for(const field of ['history','versions'])if(value[field])value[field]=screen[base][field]||[]
        }
        if(!Journal.equal(payload,op.before)){
          if(Journal.project({data:replica.view.data,pending:[op]}).conflicts.length){
            writingStatus(form,'Record changed · Draft kept for review')
            accepted=true
            return
          }
          await replica.enqueue(op,browser?{background:true}:undefined)
          if(!browser)replica.sync()
        }
        if(action==='save')owner.accepted(op.type==='reflection'?{reflection:value}:value)
        if(action==='growthSave')screen.original={...screen.original,...value}
        if(action==='focusSave')screen.editFocus.before=value
        if(action==='twSave'){
          const e=screen.cycleEdit
          e.plan=e.before=value
          e.goal=value.goals.find(g=>g.id===e.goal.id)
          if(e.tactic)e.tactic=e.goal.tactics.find(t=>t.id===e.tactic.id)
        }
        if(form.dataset.localForm){
          if(yearly)form.originalText=value
          form.savedControls=draft.fields.controls
          if(drafts[key])drafts[key].initial=form.savedControls
        }
        form.lastWritten=screen[base]=value
        if(screen.view==='lsEditor'||screen.view==='rcEditor')screen.initial=value
        if(drafts[key])drafts[key].base=value
      }
      accepted=true
      if(drafts[key]===draft){
        delete drafts[key]
        writingStatus(form,browser?'Saved':'Saved on this device')
        for(const save of form.querySelectorAll('[data-do="'+action+'"]'))save.textContent='Done'
        const discard=form.querySelector('[data-do$="Discard"]')
        if(discard)discard.hidden=true
        for(const el of form.querySelectorAll('#pv-status,#ls-status,#fw-draft,.le-error'))el.textContent=''
      }
      if(!await persistDrafts())notify('Could not update the local draft.')
    }
    async function write(){
      switch(action){
        case 'ttSave':return timeAction('ttSave','',commit)
        case 'focusSave':{
          const {key,before}=screen.editFocus
          if(key!=='focus:'+quarterPeriod(today()).start)return
          const items=new FormData(form).getAll('priority').map(x=>x.trim()).filter(Boolean)
          if(Journal.equal(items,before.items))return commit()
          return commit({type:'dashboardSetting',id:key,before,value:{items,date:today(),history:[{date:before.date,items:before.items},...before.history]}})
        }
        case 'growthSave':{
          const before=screen.original.lessonApplication
          const raw=replica.view.data.events.find(x=>x.id===screen.ref)
          if(!raw||raw.lesson!==screen.original.lesson)throw new Error('Lesson changed')
          const fields=readApplication()
          if(!PersonalGrowth.stages.includes(fields.status))return
          const {history=[],date,...old}=before
          if(Journal.equal(old,fields))return commit()
          const next={...fields,date:today(),history:form.lastWritten?history:[{...old,date},...history]}
          return commit(Journal.patch(screen.original,{lessonApplication:next}))
        }
        case 'saveYear':return saveYear(screen.year,form,commit)
        case 'xpSave':return experiments().act(action,'',commit)
        case 'bkSave':return bookshelf().act(action,'',commit)
        case 'drSave':return dreams().act(action,'',commit)
        case 'save':return commit(owner.save())
        case 'twSave':return saveCycle(false,commit)
        case 'planSave':return savePlan(commit)
        case 'goalSave':return state.editVision?saveVision(commit):saveGoal(commit)
        case 'pvSave':return lifeValues().save(commit)
        case 'rcSave':return relationships().act('rcSave','',commit)
        case 'lsSave':return legacy().act('lsSave','',commit)
        case 'fwSave':return lifeFocus().act('fwSave','',commit)
        case 'wbSave':return wellAction('wbSave','',commit)
        case 'rhSave':return rhythmAction('rhSave','',commit)
      }
    }
    writingPending=write().then(()=>{
      if(!accepted && drafts[key]===draft)writingStatus(form,'Incomplete · Check required fields')
    }).catch(()=>{
      writingStatus(form,'Not saved · Draft retained')
      if(action==='saveYear')form.querySelector('[data-writing-status]').innerHTML='Not saved · '+btn('retryYear','Retry','le-link')
    }).finally(()=>{writingPending=null})
    return writingPending
  }
  window.addEventListener('pagehide',()=>{if(writingTimer)flushWriting()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden && writingTimer)flushWriting()})

  // Scope unfinished forms to their parent record, period and operation.
  function localFormKey(form){
    const e=state.cycleEdit
    if(form.id==='tw-form')return JSON.stringify(['cycle',e.before?.id||e.source?.id||'new',e.kind,
      e.kind==='tactic'||!e.add?e.goal?.id:'',e.add?'new':e.tactic?.id])
    if(form.id==='tt-editor')return 'time:'+state.ref
    if(form.id==='le-editor')return state.view+':'+state.ref
    if(form.id==='year-writing')return 'year:'+state.year
    if(form.id==='lc-focus')return state.editFocus.key
    if(form.id==='pg-lesson')return 'lesson:'+state.ref
    return JSON.stringify([state.view,state.original?state.ref:'new',state.key,state.fromGoal,
      state.original?null:state.values?.parentGoal,state.original?null:state.values?.linkedIds])
  }
  function clearFormDraft(){
    const key=main.querySelector('[data-local-form]')?.dataset.localForm
    if(!key||!drafts[key])return
    delete drafts[key]
    persistDrafts().then(ok=>{if(!ok)notify('Could not clear the local draft.')})
  }
  function mountFormDraft(){
    const form=main.querySelector('#tw-form,#le-plan-form,#pg-lesson,#lc-focus,#year-writing,#tt-editor') || (['reflect','lesson'].includes(state.view)&&$('#le-editor'))
    if(!form)return
    if(form.id==='tt-editor')Array.from(form.children).forEach((row,i)=>{
      row.querySelectorAll('input,select').forEach((el,j)=>el.name=JSON.stringify([state.names[i],j]))
    })
    const key=state.editVision?writingKey():'form:'+localFormKey(form)
    form.dataset.localForm=key
    const old=drafts[key]
    const fields=()=>Array.from(form.elements).filter(el=>el.name && el.type!=='search' && el.type!=='button')
    // Keep the old yearly draft shape without rendering retired fields.
    if(form.id==='year-writing')form.legacyAhead=yearParts(form.originalText||'').slice(1)
    const snapshot=()=>fields().map(el=>[el.name,el.value,el.checked??null])
      .concat((form.legacyAhead||[]).map((value,i)=>['ahead'+i,value,null]))
    const initial=snapshot()
    const yearly=form.id==='year-writing', automatic=!!activeWriting()
    function restore(saved){
      const seen=new Map()
      for(const [name,value,checked] of saved.fields.controls){
        if(form.legacyAhead && /^ahead[012]$/.test(name)){
          form.legacyAhead[Number(name.at(-1))]=value
          continue
        }
        const index=seen.get(name)||0
        seen.set(name,index+1)
        const controls=fields().filter(el=>el.name===name)
        const el=controls[index]
        if(!el)continue
        if(['radio','checkbox'].includes(el.type)){
          const option=controls.find(x=>x.value===value)
          if(option)option.checked=checked
        }else el.value=value
        if(name==='steps'||name==='horizon')rememberPlanInput(el)
      }
      if(form.id==='pg-lesson')state.application=readApplication()
      if(form.id==='lc-focus')state.editFocus.items=new FormData(form).getAll('priority')
      if(saved.links && state.links){
        state.links=new Set(saved.links)
        $('#le-sources').innerHTML=planSources()
        $('#le-linked-count').textContent=state.links.size
      }
      if(form.elements.mode)form.querySelector('.cr-choices').hidden=form.elements.mode.value!=='copy'
      writingStatus(form,yearly?'Draft restored':'Draft restored · Check before saving')
      if(yearly)scheduleWriting({target:form})
    }
    if(old?.fields?.controls){
      const previousYearForm=form.id==='year-writing' && old.initial?.length===4 &&
        initial.slice(0,3).every(([,value])=>!value) && Journal.equal(old.initial,initial.slice(3))
      if(previousYearForm || Journal.equal(old.initial,initial))restore(old)
      else{
        const button=document.createElement('button')
        button.type='button'
        button.textContent='Restore earlier draft · Saved record changed'
        button.onclick=()=>{restore(old);button.remove()}
        form.prepend(button)
      }
    }
    function capture(event){
      if(event.target.type==='search')return
      if(event.target.hasAttribute('data-source'))rememberPlanInput(event.target)
      if(event.target.name==='steps')rememberPlanInput(event.target)
      const pending=drafts[key]={id:key,areas:[],originalAreas:[],fields:{controls:snapshot()},
        links:state.links?[...state.links]:null,initial:form.savedControls||initial}
      persistDrafts().then(ok=>{
        if(drafts[key]!==pending)return
        if(!ok)writingStatus(form,'Draft unavailable · Save before leaving')
        else if(!automatic)writingStatus(form,'Draft saved '+draftLocation)
      })
    }
    if(!automatic){
      const discard=document.createElement('button')
      discard.type='button'
      discard.className='le-ghost'
      discard.hidden=!old
      discard.textContent='Discard draft'
      discard.onclick=()=>{
        if(discard.textContent==='Discard draft'){discard.textContent='Confirm discard';return}
        clearFormDraft()
        run(form.id==='lc-focus'?'focusCancel':'back')
      }
      form.append(discard)
      form.addEventListener('input',()=>{discard.hidden=false;discard.textContent='Discard draft'})
    }
    form.addEventListener('input',capture)
    form.addEventListener('change',capture)
  }
  async function savePlanEdit(operation,background=false) {
    saving = true
    if(!background)main.inert = true
    try {
      await replica.enqueue(operation)
      if (!browser) replica.sync()
      return true
    } catch {
      if (browser) browser.showFailure()
      else notify('Could not save. Please try again.')
      return false
    } finally {
      saving = false
      main.inert = false
    }
  }
  async function savePlan(prepare) {
    const fail = message => {
      const error = $('#le-plan-form .le-error')
      error.textContent = message
      error.scrollIntoView({block:'nearest'})
    }
    const values = Object.fromEntries(new FormData($('#le-plan-form')))
    const id = state.ref
    let operation
    if (state.view === 'adjustment') {
      const p = state.original
      const record = planRecords()[id]
      if (!Journal.equal(p,record.plan) || !Journal.equal(state.result,resultFor(p,progress(record,today()).logs,state.periodInfo)))
        return fail('Progress changed. Reopen the review to see the latest results.')
      const choice = values.decision
      const target = ['Increase','Reduce'].includes(choice)?Number(values.target):p.target
      if (!Number.isInteger(target) || target<1 || target>9999 || (choice==='Increase' && target<=p.target) || (choice==='Reduce' && target>=p.target))
        return fail('Choose a whole target from 1 to 9,999 in the direction selected.')
      if (choices[choice]==='Active' && p.end && p.end<today()) return fail('Extend the end date in Edit commitment before continuing.')
      const notes = [state.periodInfo.label,state.result.summary,...prompts.map((q,i)=>values['q'+i].trim()?q+'\n'+values['q'+i].trim():''),
        choice+' · '+p.frequency+' · '+p.target+' → '+target+' · '+today()].filter(Boolean).join('\n\n')
      const review = {choice,notes,title:p.title,linkedIds:[...new Set([...p.linkedIds,...state.result.entries.map(([,x])=>x.sourceId).filter(Boolean)])]}
      const next = {...p,target,status:choices[choice],reviews:{...p.reviews,[state.key]:review}}
      operation = Journal.commitment(id,p,preserveTerms(p,next))
    } else if (state.view === 'planLog') {
      const p = planRecords()[id].plan
      if (!Journal.equal(p,state.original)) return fail('This commitment changed. Reopen it before logging.')
      if (!Journal.validDate(values.date) || values.date < p.start || values.date > today() ||
          (p.end && values.date > p.end)) return fail('Choose a date within the commitment, no later than today.')
      operation = Journal.commitment(id,null,{date:values.date,note:values.note.trim()},state.logId)
    } else {
      const {title,purpose,start,end,frequency,status} = values
      const target = Number(values.target)
      if (!title.trim()) return fail('Name the action you want to take.')
      if (!Number.isInteger(target) || target < 1 || target > 9999) return fail('Use a whole target from 1 to 9,999.')
      if (!Journal.validDate(start) || (end && (!Journal.validDate(end) || end < start)))
        return fail('Choose a start date and an optional end date on or after it.')
      if (state.fromGoal && !goals()[state.fromGoal])
        return fail('This goal was deleted. Start a new commitment from Personal Commitments.')
      const plan = {...state.original,...(state.fromGoal?{area:goals()[state.fromGoal].area,alignment:[{date:today(),ids:[state.fromGoal]}]}:{}),title:title.trim(),purpose:purpose.trim(),target,frequency,start,end,status,
        linkedIds:[...state.links]}
      if (!Journal.equal(state.original,plan)) operation = Journal.commitment(id,state.original,preserveTerms(state.original,plan))
    }
    if(prepare)return prepare(operation)
    if (operation && !await savePlanEdit(operation)) return
    clearFormDraft()
    undo()
    if (!['commitments','dashSection'].includes(state.view)) change('commitments')
    render()
  }

  // Resolve links against one projection per revision or local edit, even in long reviews.
  let goalCache, goalRecords
  function goals() {
    if (goalCache !== replica.cache) {
      goalRecords = replica.view.data.goals ?? {}
      goalCache = replica.cache
    }
    return goalRecords
  }
  const horizons = [...Journal.goalHorizons,'Custom']
  const goalIds = () => Object.keys(goals()).filter(id=>id.startsWith('goal-'))
  const plans = () => Object.entries(planRecords()).filter(([,r])=>Journal.validPlan(r?.plan))
  const aligned = p => availableAlignment(p.alignment?.at(-1))
  const supports = (p,id) => aligned(p).ids.includes(id)
  const livePlan = (p,d) => p.status==='Active' && p.start<=d && (!p.end || p.end>=d)
  function consistency(record,id,now,logs=progress(record,now,false).logs) {
    const p = record.plan
    const since = id ? [...p.alignment].reverse().find((a,i,list)=>a.ids.includes(id) && !list[i+1]?.ids.includes(id)).date :
      [p.start,...(p.history||[]).map(v=>v.start)].sort()[0]
    const versions = [...(p.history||[]),p]
    const results = []
    let day = adjacentReview({start:now},-1)
    while(day && day>=since && results.length<4) {
      const index = versions.findIndex(v=>!v.until || day<v.until)
      const v = versions[index]
      const span = v.frequency==='Daily'?{start:day,end:day}:reviewPeriod(v.frequency,day)
      if (v.status==='Active' && span.end<=day && span.start>=since && span.start>=v.start &&
          (!v.end || span.end<=v.end) && (!index || span.start>=versions[index-1].until) &&
          (!id || [goals()[id],...goals()[id].history].filter((g,i,all)=>g.changed<=span.end &&
            (!i || all[i-1].changed>span.start)).every(g=>g.status==='Active'))) {
        const count = logs.filter(([,x])=>x.date>=span.start && x.date<=span.end).length
        results.push({...span,count,target:v.target})
      }
      // If the cadence changed inside the period, resume at the previous
      // version boundary so older, shorter periods remain eligible.
      const start = index && versions[index-1].until>span.start?versions[index-1].until:span.start
      day = adjacentReview({start},-1)
    }
    return results
  }
  function supportInfo(id,rowsFor,records=plans()) {
    const now = today()
    const rows = records.filter(([,r])=>supports(r.plan,id)).map(([key,r])=>{
      const p = r.plan
      const span = p.frequency==='Daily'?{start:now,end:now,label:now}:reviewPeriod(p.frequency,now)
      const active = livePlan(p,now)
      if (rowsFor) return {active,past:active?consistency(r,id,now,rowsFor(r)):[]}
      const count = progress(r,now).logs.filter(([,x])=>x.date>=span.start && x.date<=now && x.date>=p.start && (!p.end || x.date<=p.end)).length
      const past = consistency(r,id,now)
      return {active,past,html:'<article>'+btn('seePlan',esc(p.title),'le-ghost',key)+
        '<p>'+areaLabel(p.area||'')+' · '+(active?'Active':p.status==='Active'?(now<p.start?'Upcoming':'Ended'):p.status)+' · '+p.frequency+' · '+span.label+' · '+count+' / '+p.target+'</p>'+
        past.map(x=>'<p class="le-mini">'+x.start+' – '+x.end+' · '+x.count+' / '+x.target+(x.count>=x.target?' · Met':' · Below target')+'</p>').join('')+
        btn('detach','Unlink','le-ghost',key+':'+id)+'</article>'}
    })
    const periods = rows.filter(r=>r.active).flatMap(r=>r.past)
    const met = periods.filter(x=>x.count>=x.target).length
    const rate = met/periods.length
    const status = goals()[id].status
    const health = status!=='Active'?status:!rows.length?'No supporting commitments':
      !rows.some(r=>r.active)?'Needs attention':periods.length<2?'Building history':
      rate>=.8?'On track':rate>=.5?'Needs attention':'At risk'
    return {health,rows,met,total:periods.length}
  }
  function alignmentHistory(p,id) {
    return (p.alignment||[]).map((a,i,list)=>{
      const prior = list[i-1]?.ids||[]
      const changes = [...new Set([...prior,...a.ids])].filter(k=>(!id||id===k)&&prior.includes(k)!==a.ids.includes(k))
        .map(k=>(a.ids.includes(k)?'Linked · ':'Unlinked · ')+esc(id?p.title:goals()[k]?.title||'Deleted goal'))
      if (!id && !!a.independent!==!!list[i-1]?.independent) changes.push(a.independent?'Independent':'Independent designation removed')
      return changes.length?'<p class="le-mini">'+a.date+' · '+changes.join(' · ')+'</p>':''
    }).join('')
  }
  function supportingGoals(key,p) {
    const a = aligned(p)
    return '<h4>Supporting Goals</h4>'+areaLabel(p.area||'')+
      a.ids.map(id=>btn('seeGoal',esc(goals()[id]?.title||id),'le-ghost',id)+btn('detach','Unlink','le-ghost',key+':'+id)).join('')+
      (!a.ids.length?btn('independent',a.independent?'Independent · undo':'Mark independent','le-ghost',key):'')+
      '<details><summary>Link a goal</summary>'+(goalIds().filter(id=>!supports(p,id)).map(id=>btn('attach',esc(goals()[id].title),'le-ghost',key+':'+id)).join('')||'No other goals')+'</details>'+
      btn('vision','All planning periods','le-ghost','periods')+'<details><summary>Alignment history</summary>'+alignmentHistory(p)+'</details>'
  }
  function supportingPlans(id,info) {
    return '<h4>Goal Health · '+info.health+'</h4><h4>Supporting Commitments</h4>'+info.rows.map(r=>r.html).join('')+
      btn('fromGoal','New commitment','le-ghost',id)+'<details><summary>Link existing commitment</summary>'+
      (plans().filter(([,r])=>!supports(r.plan,id)).map(([k,r])=>btn('attach',esc(r.plan.title)+(aligned(r.plan).independent?' · replaces independent status':''),'le-ghost',k+':'+id)).join('')||'No other commitments')+
      '</details><details><summary>Alignment history</summary>'+plans().map(([,r])=>alignmentHistory(r.plan,id)).join('')+'</details>'
  }
  function goalSummary(p) {
    return `<p class="le-mini">${[areaLabel(p.area),...[p.horizon,p.deadline,p.status].map(esc)].filter(Boolean).join(' · ')}</p>
      <h3 class="area-heading"${areaAccent(p.area)}>${esc(p.title)}</h3>
      ${p.why ? '<p><strong>Why it matters</strong><br>'+esc(p.why)+'</p>' : ''}
      ${p.strategy ? '<p class="lc-strategy"><strong>Strategy</strong><br>'+esc(p.strategy)+'</p>' : ''}
      ${p.steps ? '<ol>'+p.steps.split('\n').filter(Boolean).map(s=>'<li>'+(p.completedSteps?.some(x=>x.text===s.trim())?'✓ ':'')+esc(s)+
        (p.milestoneDates?.find(x=>x.text===s.trim())?' · '+esc(p.milestoneDates.find(x=>x.text===s.trim()).date):'')+'</li>').join('')+'</ol>' : ''}
      <div class="le-row">${p.linkedIds.map(get).filter(Boolean).map(x=>btn('read',esc(x.title),'le-ghost',x.id)).join('')}</div>`
  }
  const goalLabels = {
    'Ten years':'10-year goals', 'Five years':'5-year goals', 'Three years':'3-year goals', Annual:'Annual goals',
    Quarterly:'Quarterly goals', Monthly:'Monthly milestones', Weekly:'Weekly priorities',
    Daily:'Daily actions', Custom:'Custom goals'
  }
  const goalHorizon = id => goals()[id]?.horizon || 'Annual'
  function parentGoalOptions(id, horizon, parent) {
    const db = goals()
    const names = [...(db.vision?['vision']:[]), ...goalIds()]
      .filter(key=>Journal.canParentGoal(db,id,horizon,key))
    const option = key => {
      const label = key==='vision'?'My life vision':goalHorizon(key)+' · '+db[key].title
      return '<option value="'+esc(key)+'"'+(key===parent?' selected':'')+'>'+esc(label)+'</option>'
    }
    const invalid = parent && !names.includes(parent)
    return '<option value="">Standalone goal</option>'+
      (invalid?'<option selected value="'+esc(parent)+'">Choose a different parent</option>':'')+
      names.map(option).join('')
  }
  // Read progress from the records that own it. Moving an intention or changing
  // a goal's parent must never increment a second counter or finish a parent.
  function goalProgress(data) {
    const db = data.goals || {}
    const paths = new Map(Object.keys(db).map(id=>[id,Journal.goalPath(db,id)]))
    const children = new Map(), activity = new Map()
    const priorities = CompassFlow.priorityIndex(data)
    const active = CompassFlow.active(data)
    const add = (group,id,row) => {
      if (!group.has(id)) group.set(id,[])
      group.get(id).push(row)
    }
    for (const [id,path] of paths) if (path.length>1) add(children,path[1],id)
    for (const [slot,record] of Object.entries(data.focus||{})) {
      const [period,date] = slot.split(':')
      if (!['day','week'].includes(period)) continue
      for (const item of record.items) {
        if (item.to || item.status==='Rescheduled') continue
        const targets = CompassFlow.goalIdsForItem(data,item,priorities)
        const ancestors = new Set(targets.flatMap(id=>paths.get(id)||[]))
        for (const id of ancestors) add(activity,id,{item,date,period})
      }
    }
    const tally = rows => rows.filter(x=>x.status==='Completed').length+' / '+rows.length
    const goalLink = id => link('seeGoal',id==='vision'?'My life vision':
      goalHorizon(id)+' · '+db[id].title+' · '+(db[id].status==='Abandoned'?'Retired':db[id].status||'Active'),id)
    function detail(id) {
      const ancestors = (paths.get(id)||[]).slice(1).reverse()
      const childIds = children.get(id)||[]
      const rows = (activity.get(id)||[]).sort((a,b)=>b.date.localeCompare(a.date))
      const plans = active.filter(p=>p.goal===id)
      const show = (period,title) => {
        const list = rows.filter(row=>row.period===period)
        return !list.length?'':'<details><summary>'+title+' · '+tally(list.map(x=>x.item))+' completed</summary>'+
          list.map(({item,date})=>link('fwOpen',date+' · '+item.title+' · '+item.status,
            (period==='day'?'fwTrack:':'fwWeek:')+date)).join('')+'</details>'
      }
      const next = id==='vision'?0:Journal.goalHorizons.indexOf(goalHorizon(id))+1
      const canAdd = id==='vision'||db[id].status==='Active'
      return '<div class="lc-goal-links">'+
        (ancestors.length?'<h4>Supports</h4>'+ancestors.map(goalLink).join(''):'')+
        (childIds.length?'<h4>Supporting goals · '+tally(childIds.map(k=>db[k]))+' completed</h4>'+
          childIds.map(goalLink).join(''):'')+
        plans.map(p=>link('lifePlan','My priorities · '+p.quarter+' · '+p.month,p.id)).join('')+
        show('week','Weekly priorities')+show('day','Daily actions')+
        (canAdd?'<div class="le-row">'+(next<Journal.goalHorizons.length?
          btn('goalChild','Add supporting goal','le-ghost',id):'')+
          (id==='vision'?'':(goalHorizon(id)==='Daily'?'':btn('goalWeek','Plan this week','le-link',id))+
            btn('goalDay','Plan today','le-link',id))+'</div>':'')+'</div>'
    }
    return {detail,tally,priorities,active}
  }
  const cycleDate=(start,days)=>new Date(Date.parse(start)+days*86400000).toISOString().slice(0,10)
  const cycleDays=13*7 // Twelve execution weeks and one planning week.
  const cycleLabel=(start,days=84)=>[start,cycleDate(start,days-1)].map(d=>mo(d).slice(0,3)+' '+Number(d.slice(8))+', '+d.slice(0,4)).join(' – ')
  const cycles=()=>Object.values(replica.view.data.twelveWeekPlans||{}).map(Journal.splitTactics).sort((a,b)=>a.start.localeCompare(b.start))
  const weekNumbers=Array.from({length:12},(_,i)=>i+1)
  function tacticSchedule(t) {
    if(t.frequency==='once')return 'Week '+t.weeks[0]
    // Keep previously saved recurring tactics readable until explicitly rescheduled.
    const rate={once:'Once',weekly:'Weekly',daily:'Daily',multiple:t.count+' times/week'}[t.frequency]
    if(t.weeks.length===12)return rate
    const ranges=[]
    for(const w of t.weeks) {
      if(ranges.at(-1)?.end===w-1)ranges.at(-1).end=w
      else ranges.push({start:w,end:w})
    }
    return rate+' · Week'+(t.weeks.length===1?' ':'s ')+ranges.map(r=>r.start===r.end?r.start:r.start+'–'+r.end).join(', ')
  }
  const cycleGoalTypes=['Personal','Business']
  const goalAccent = g => areaAccent(g.area || (g.goalType==='Business'?'Career':''))
  function goalLabel(g,label) {
    const type=cycleGoalTypes.includes(g.goalType)?g.goalType:'Unclassified'
    return '<small data-goal-type="'+type+'">'+(label||type)+'</small>'
  }
  function cycleGoalLabel(g,n) {
    const label=n?'Goal '+n:'Goal'
    return cycleGoalTypes.includes(g.goalType)?g.goalType+' '+label:label+' · Unclassified'
  }
  function cycleForm() {
    const {kind,goal,tactic,plan,source}=state.cycleEdit
    const item=tactic||goal
    let fields=''
    if(kind==='dates') {
      fields='<label class="le-field">Start date<input name="start" type="date" required value="'+plan.start+'"></label>'+
        '<output>Ends '+longdate(cycleDate(plan.start,83))+'</output>'
      if(source?.goals.length)fields+='<fieldset class="cr-copy"><legend>Next cycle</legend>'+
        '<label><input type="radio" name="mode" value="fresh" checked>Start fresh</label>'+
        '<label><input type="radio" name="mode" value="copy">Carry forward selected goals and tactics</label>'+
        '<div hidden class="cr-choices">'+source.goals.map((g,i)=>'<section'+goalAccent(g)+'><label><input type="checkbox" name="goal" value="'+esc(g.id)+'">'+cycleGoalLabel(g,source.goals.length>1?i+1:null)+' · '+esc(g.title)+'</label>'+
          g.tactics.map(t=>'<label><input type="checkbox" name="tactic" value="'+esc(t.id)+'">'+esc(t.title)+' · '+tacticSchedule(t)+'</label>').join('')+
          '</section>').join('')+'</div></fieldset>'
    } else {
      const prompt=kind==='goal'?'What will I accomplish in 12 weeks?':'What action will I take? Enter one tactic per line.'
      fields='<label class="le-field">'+prompt+'<textarea required name="title" rows="2">'+esc(item.title)+'</textarea></label>'
      if(kind==='goal') {
        fields+='<label class="le-field">Goal type<select name="goalType"><option value="">Unclassified</option>'+
          cycleGoalTypes.map(type=>'<option'+(item.goalType===type?' selected':'')+'>'+type+'</option>').join('')+'</select></label>'+
          '<label class="le-field">Life area (optional)<select name="area"><option value="">Unassigned (Business defaults to Career)</option>'+
          defaultAreas.map(name=>'<option'+(name===item.area?' selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>'
      } else {
        fields+='<fieldset><legend>Weeks (select one or more)</legend>'+
          '<div class="tw-weeks">'+weekNumbers.map(w=>'<label><input name="week" type="checkbox" value="'+w+'" '+
            (tactic.weeks.includes(w)?'checked':'')+'><span>'+w+'</span></label>').join('')+'</div></fieldset>'
      }
    }
    return '<form class="le-form" id="tw-form" novalidate>'+fields+'<p class="le-error" role="alert"></p><div class="le-row">'+
      (item && !state.cycleEdit.add?btn('twDelete','Delete '+kind,'le-link le-delete'):'')+
      btn('back','Cancel','le-ghost')+btn('twSave','Save','le-go')+'</div></form>'
  }
  function mountCycle() {
    const form=$('#tw-form')
    if(!form)return
    const f=form.elements
    if(f.mode)form.onchange=({target})=>{
      if(target.name==='mode')form.querySelector('.cr-choices').hidden=f.mode.value!=='copy'
      const group=target.closest('.cr-choices section')
      if(!group)return
      if(target.name==='tactic' && target.checked)group.querySelector('[name=goal]').checked=true
      if(target.name==='goal' && !target.checked)group.querySelectorAll('[name=tactic]').forEach(t=>t.checked=false)
    }
    if(f.start) f.start.oninput=()=>{form.querySelector('output').textContent=Journal.validDate(f.start.value)?'Ends '+longdate(cycleDate(f.start.value,83)):''}
  }
  const cycleWeek=(plan,date)=>1+Math.floor((Date.parse(date)-Date.parse(plan.start))/(7*86400000))
  const activeCycle=(list,date)=>list.find(p=>p.start<=date && cycleWeek(p,date)<=12)
  // Daily completions are evidence for the score, not edits to manual checks.
  // Read only current items in this cycle week, never saved history or titles.
  function focusCompletion(plan,t,week){
    const focus=replica.view.data.focus
    if(!focus)return null
    const link=[plan.id,plan.start,week,t.id].join('/')
    for(let day=0;day<7;day++){
      const date=cycleDate(plan.start,(week-1)*7+day)
      if(focus['day:'+date]?.items?.some(x=>x.status==='Completed'&&x.tacticLink===link))return date
    }
    return null
  }
  const tacticDone=(plan,t,week)=>t.completedWeeks?.includes(week)||!!focusCompletion(plan,t,week)
  function cycleScores(plan,actual){
    const weeks=weekNumbers.map(n=>{
      const groups=plan.goals.map((g,i)=>({title:g.title,goalType:g.goalType,area:g.area,number:i+1,tactics:g.tactics.filter(t=>t.weeks.includes(n))}))
        .filter(g=>g.tactics.length)
      const tasks=groups.flatMap(g=>g.tactics)
      const count=tasks.filter(t=>tacticDone(plan,t,n)).length
      return {n,groups,count,total:tasks.length,percent:tasks.length?100*count/tasks.length:null}
    })
    const percent=x=>{
      if(x===null)return '—'
      // Avoid rounding an unfinished score up to a target or to 100%.
      const rounded=Math.round(x)
      return (rounded>x && [70,85,100].includes(rounded)?Math.floor(x*10)/10:rounded)+'%'
    }
    const tone=x=>x===null?'empty':x>=85?'good':x>=70?'attention':'low'
    const scored=weeks.filter(w=>w.n<=actual && w.total)
    const average=scored.length?scored.reduce((sum,w)=>sum+w.percent,0)/scored.length:null
    return {weeks,average,percent,tone}
  }
  function weeklyScore(){
    const list=cycles(), now=today()
    state.asOf=now
    const current=activeCycle(list,now)
    const daily=state.view==='today'
    const plan=daily?current:list.find(p=>p.id===state.ref)||current||list.find(p=>p.start>now)||list.at(-1)
    if(daily&&!plan){
      delete state.score
      const next=list.find(p=>p.start>now)
      return todayView(now,'<section class="td-empty"><p>'+(next?'Next cycle starts '+longdate(next.start)+'.':'No active 12-week plan.')+
        '</p>'+link('twelveWeekPlan','Open 12-Week Plan')+'</section>')
    }
    const title=stepTitles[state.view]
    if(!plan){
      cover(title,'')
      return '<div class="le-length">'+reviewDrafts()+'<p>Add goals and tactics to your 12-Week Plan to see them here.</p>'+link('twelveWeekPlan','Open 12-Week Plan')+'</div>'
    }
    const final=state.view==='finalReview'
    const actual=cycleWeek(plan,now)
    const week=daily?actual:state.week||Math.max(1,Math.min(12,actual))
    const start=cycleDate(plan.start,(week-1)*7)
    const phase=actual<1?'Upcoming plan · ':actual>12?'Past plan · ':''
    if(!daily)cover(title,final?cycleLabel(plan.start):phase+'Week '+week+' of 12 · '+longdate(start)+' – '+longdate(cycleDate(start,6)))
    const {weeks,average,percent,tone}=cycleScores(plan,actual)
    const selected=weeks[week-1]
    state.score={plan,week,tasks:selected.groups.flatMap(g=>g.tactics)}
    if(final)return finalReviewBody(plan,list,actual,average,executionChart(actual,weeks,average,percent,true),percent,tone,current)
    if(daily){
      const last=now===cycleDate(start,6)
      const links=(last?link('weeklyReview','Weekly Review'):'')+(last&&week===12?link('finalReview','12-Week Review'):'')
      return todayView(now,(selected.total?'':link('scoreEdit','Edit 12-Week Plan',plan.id))+
        (links?'<div class="td-links">'+links+'</div>':''),week,start,plan)
    }
    const pct=week>actual&&!selected.count?null:selected.percent
    const nav='<div class="ws-nav">'+btn('scoreWeek',I('left',16)+'Previous','le-link',week-1,week===1?'disabled':'')+
      btn('scorePlan','This Week','le-ghost',current?.id||'',current?'':'disabled')+
      btn('scoreWeek','Next'+I('right',16),'le-link',week+1,week===12?'disabled':'')+'</div>'
    const summary='<section class="ws-score" data-tone="'+tone(pct)+'" aria-live="polite">'+
      '<div class="le-split" title="'+percent(pct)+'"><h2>Progress</h2>'+
      (tacticProgress(selected.count,selected.total)||'—')+'</div></section>'
    const picker=list.length<2?'':'<details class="tw-picker"><summary>Switch plan</summary>'+
      list.slice().reverse().map(p=>link('scorePlan',cycleLabel(p.start),p.id)).join('')+'</details>'
    if(state.view==='weeklyReview'){
      const arrow=(dir,icon)=>btn('scoreWeek',I(icon,17),'le-ghost',week+dir,
        'aria-label="'+(dir<0?'Previous':'Next')+' week"'+(week+dir<1||week+dir>12?' disabled':''))
      const options=weeks.map(({n})=>'<option value="'+n+'"'+(n===week?' selected':'')+'>Week '+n+'</option>').join('')
      const weekNav='<div class="le-period-nav">'+arrow(-1,'left')+
        '<select id="wr-week" aria-label="Choose week">'+options+'</select>'+arrow(1,'right')+
        btn('scorePlan','This Week','le-ghost',current?.id||'',current?'':'disabled')+'</div>'
      return '<div class="le-length lc-page pg fw-page ws-page">'+weekNav+
        reviewGoals(plan,week,week)+reviewBody(plan,selected,start,percent,pct)+reviewDrafts()+picker+'</div>'
    }
    const goals=selected.groups.map(g=>'<section class="ws-goal"'+goalAccent(g)+'>'+
      goalLabel(g,cycleGoalLabel(g,selected.groups.length>1?g.number:null))+
      '<h3>'+esc(g.title)+'</h3>'+
      g.tactics.map(t=>{
        const checked=tacticDone(plan,t,week)
        return btn('scoreCheck','<span>'+(checked?I('check',12):'')+'</span>'+esc(t.title),'ws-task',t.id,
          'role="checkbox" aria-checked="'+checked+'"')
      }).join('')+'</section>').join('')
    return '<div class="le-length le-plans ws-page">'+nav+summary+goals+
      '<div class="le-split">'+link('scoreEdit','Edit 12-Week Plan',plan.id)+picker+'</div></div>'
  }
  const reviewQuestions=[
    ['wins','What went well?'],
    ['obstacles','What got in the way?'],
    ['adjustment','What will I do differently next week?']
  ]
  const finalQuestions=[
    ['accomplished','What did I accomplish?'],
    ['learned','What did I learn?'],
    ['next','What will I do differently in the next 12 weeks?']
  ]
  function reflectionFields(title,questions,fields){
    const icons={wins:'🌟',obstacles:'⛰️',adjustment:'🌱',accomplished:'🏆',learned:'💡',next:'🌱'}
    return '<section class="wr-fields le-form" aria-label="'+esc(title)+'">'+
      questions.map(([name,label])=>'<label class="le-field"><span>'+Journal.reviewPrompt(label,esc,icons[name])+
        '</span><textarea rows="2" name="'+name+'">\n'+esc(fields[name]||'')+'</textarea></label>').join('')+'</section>'
  }
  function reviewFields(){
    const final=state.view==='finalReview'
    const fields=Object.fromEntries((final?finalQuestions:reviewQuestions).map(([name])=>[name,main.querySelector('.wr-fields [name="'+name+'"]').value]))
    if(final){
      fields.outcomes=Object.fromEntries(Array.from(main.querySelectorAll('.cr-outcome input[data-outcome]'),el=>[el.name,el.dataset.outcome]))
    }
    return fields
  }
  function finalReviewBody(plan,list,actual,average,history,percent,tone,current){
    const id=plan.id,key='finalReview:'+id
    const saved=replica.view.data.finalReviews?.[id]||null
    const draft=drafts[key],fields=draft?.fields||saved||{}
    state.review={id,key,label:cycleLabel(plan.start),before:draft?draft.before:saved}
    const index=list.indexOf(plan),prev=list[index-1],next=list[index+1]
    const arrow=(target,icon,label)=>btn('finalSwitch',I(icon,17),'le-ghost',target?.id||'',
      'aria-label="'+label+' cycle"'+(target?'':' disabled'))
    const options=list.map(p=>'<option value="'+esc(p.id)+'"'+(p.id===id?' selected':'')+'>'+esc(longdate(p.start))+'</option>').join('')
    const nav='<div class="le-period-nav">'+arrow(prev,'left','Previous')+
      '<select id="cr-cycle" aria-label="Choose cycle by start date">'+options+'</select>'+arrow(next,'right','Next')+
      btn('finalSwitch','Current','le-ghost',current?.id||'',current?'':'disabled')+'</div>'
    const summary='<section class="ws-score" data-tone="'+tone(average)+'">'+
      '<div class="le-split"><h2>Overall Execution</h2><strong>'+percent(average)+'</strong></div>'+
      '<div class="ws-track"><span style="width:'+(average||0)+'%"></span></div>'+
      '<div class="le-split"><span>'+(actual<1?'Upcoming cycle':actual<12?'Through Week '+actual:'Weekly average')+'</span></div></section>'
    const goals=plan.goals.map(g=>{
      let count=0,total=0
      for(const t of g.tactics)for(const w of t.weeks)if(w<=actual){
        total++
        if(tacticDone(plan,t,w))count++
      }
      const outcome=fields.outcomes?.[g.id]
      const detail=g.title.match(/\s+\((\d+ in [^()]+)\)$/i)
      const title=detail?g.title.slice(0,detail.index):g.title
      return '<label class="cr-outcome"'+goalAccent(g)+'>'+
        '<input type="checkbox" name="'+esc(g.id)+'" aria-label="'+esc(g.title)+'"'+
        (outcome?' data-outcome="'+esc(outcome)+'"':'')+(outcome==='yes'?' checked':'')+'>'+
        '<span><strong>'+esc(title)+'</strong><small><b>'+cycleGoalLabel(g)+'</b> · Execution '+percent(total?100*count/total:null)+'</small>'+
        (detail?'<small>'+esc(detail[1].replace(/,\s*/g,' · '))+'</small>':'')+'</span></label>'
    }).join('')
    const notes=weekNumbers.map(n=>{
      const review=replica.view.data.cycleReviews?.[id+':'+n]
      if(!review)return ''
      const answers=reviewQuestions.filter(([k])=>review[k].trim()).map(([k,q])=>'<strong>'+q+'</strong><p>'+esc(review[k])+'</p>').join('')
      return '<section>'+link('reviewWeek','Week '+n,n)+(answers||'<p>No written reflection.</p>')+'</section>'
    }).join('')
    const upcoming=next?link('scoreEdit','View Next 12-Week Plan',next.id):link('nextFromReview','Create Next 12-Week Plan')
    return '<div class="le-length lc-page pg fw-page ws-page cr-page">'+nav+
      reviewGoals(plan)+reflectionFields('Final Reflection',finalQuestions,fields)+summary+
      '<section class="ws-history"><h2>Weekly Execution History</h2>'+history+'</section>'+
      (goals?'<h2>Goal Review</h2>'+goals:'<p>No goals planned.</p>')+
      disclosureRow('weeklyNotes','Weekly Reflections','<div class="cr-notes">'+(notes||'<p>No saved weekly reviews yet.</p>')+'</div>')+
      reviewSaveRow(draft,saved)+reviewDrafts()+
      '<section class="wr-next"><h2>Next Cycle</h2>'+upcoming+'</section></div>'
  }
  function reviewBody(plan,selected,start,percent,pct){
    const week=selected.n, id=plan.id+':'+week, key='cycleReview:'+id
    const saved=replica.view.data.cycleReviews?.[id]||null
    const draft=drafts[key], fields=draft?.fields||saved||{}
    state.review={id,key,label:longdate(start),before:draft?draft.before:saved}
    const rows=selected.groups.length>1?selected.groups.map(g=>{
      const total=g.tactics.length, count=g.tactics.filter(t=>tacticDone(plan,t,week)).length
      return '<tr><th scope="row"'+goalAccent(g)+'>'+(cycleGoalTypes.includes(g.goalType)?'<small>'+g.goalType+'</small> <br>':'')+esc(g.title)+'</th><td>'+count+'/'+total+'</td><td>'+
        percent(pct===null?null:100*count/total)+'</td></tr>'
    }).join(''):''
    const goals=rows?'<section class="wr-goals"><table aria-label="Execution by goal"><thead><tr><th>Goal</th><th>Completed</th><th>Score</th></tr></thead><tbody>'+rows+'</tbody></table></section>':''
    const reflection=reflectionFields('Weekly Reflection',reviewQuestions,fields)
    return reflection+'<div class="wr-status" role="status">'+
      (draft?(weeklyTimers.has(key)||weeklySaving.has(key)?'Saving…':weeklyRetry()):saved?'Review saved':'')+'</div>'+goals
  }
  const weeklyTimers=new Map(), weeklySaving=new Set()
  function weeklyRetry(){
    return 'Review not saved. '+btn('saveCycleReview','Retry','le-link')
  }
  async function saveWeekly(key){
    clearTimeout(weeklyTimers.get(key))
    weeklyTimers.delete(key)
    const draft=drafts[key]
    if(!draft || weeklySaving.has(key))return
    const {id,before,fields:value}=draft
    weeklySaving.add(key)
    try{
      if(!Journal.equal(before,value) && !await savePlanEdit({type:key.startsWith('finalReview:')?'finalReview':'cycleReview',id,before,value},true)){
        if(state.review?.key===key)main.querySelector('.wr-status').innerHTML=weeklyRetry()
        return
      }
      if(state.review?.key===key){
        state.review.before=value
        if(drafts[key]===draft)main.querySelector('.wr-status').textContent='Review saved'
      }
      if(drafts[key]===draft)delete drafts[key]
      else if(drafts[key])drafts[key].before=value
      if(!await persistDrafts())notify('Could not update the local draft.')
    }finally{
      weeklySaving.delete(key)
      if(drafts[key] && drafts[key]!==draft && !weeklyTimers.has(key))saveWeekly(key)
    }
  }
  function flushWeekly(){
    for(const key of weeklyTimers.keys())saveWeekly(key)
  }
  window.addEventListener('pagehide',flushWeekly)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flushWeekly()})
  function scheduleWeekly(key){
    main.querySelector('.wr-status').textContent='Saving…'
    clearTimeout(weeklyTimers.get(key))
    weeklyTimers.set(key,setTimeout(()=>saveWeekly(key),350))
  }
  function reviewSaveRow(draft,saved){
    const key=state.review.key
    return '<div class="wr-status" role="status">'+
      (draft?(weeklyTimers.has(key)||weeklySaving.has(key)?'Saving…':weeklyRetry()):saved?'Review saved':'')+'</div>'
  }
  async function scoreCheck(id,score=state.score){
    const {plan,week,tasks}=score
    const tactic=tasks.find(t=>t.id===id)
    if(!tactic||saving)return
    const linked=focusCompletion(plan,tactic,week)
    if(linked)return notify('Completed in Daily Focus on '+longdate(linked)+'. Reopen the linked intention there first.')
    const offset=scroller.scrollTop, screen=state
    if(!await savePlanEdit({type:'tacticCheck',id:plan.id,start:plan.start,week,tactic:id,title:tactic.title,
      done:!tactic.completedWeeks?.includes(week)}) || state!==screen)return
    render(offset)
    const target=score===screen.score?id:week+':'+id
    Array.from(main.querySelectorAll('[data-do=scoreCheck],[data-do=twCheck]')).find(b=>b.dataset.value===target)?.focus({preventScroll:true})
  }
  function goalTimelineHeader(g,week) {
    const weeks='<div class="tg-weeks">'+weekNumbers.map(n=>
      '<div'+(week===n?' aria-current="date"':'')+'>W'+n+'</div>').join('')+'</div>'
    return '<div class="tg-head"><div><b>'+esc(g.title)+'</b></div>'+weeks+'</div>'
  }
  function goalPlanCard(plan,g,week,rows,action) {
    const mode=state.goalViews?.[g.id]||'Timeline'
    const tabs=['Timeline','List','This Week'].map(name=>btn('twView',name,'',g.id+':'+name,
      'aria-pressed="'+(name===mode)+'"'+(name==='This Week'&&!weekNumbers.includes(week)?' disabled':''))).join('')
    const top='<section class="tw-goal tg"'+goalAccent(g)+'><div class="le-split"><h2>'+cycleGoalLabel(g)+'</h2><div class="tg-tabs">'+tabs+'</div></div>'
    if(mode!=='Timeline'){
      const list=mode==='List'?rows:g.tactics.filter(t=>t.weeks.includes(week)).map(t=>
        '<div class="tw-row">'+check(t,week,esc(t.title))+'<small>'+tacticSchedule(t)+'</small>'+
          action('twTactic','Edit',g.id+':'+t.id)+'</div>').join('')
      return top+'<div class="le-look"><h3>'+esc(g.title)+'</h3>'+action('twGoal','Edit',g.id)+
        '<h4>'+(mode==='List'?'Tactics':'Week '+week)+'</h4>'+(list||'No tactics scheduled.')+
        action('twTactic','+ Add tactic',g.id)+'</div></section>'
    }
    function check(t,n,label=''){
      const done=tacticDone(plan,t,n)
      const hint=esc(t.title+' · Week '+n+' · '+tacticSchedule(t))
      return btn('twCheck','<span>'+(done?'✓':'')+'</span>'+label,'tg-check',n+':'+t.id,
        'aria-pressed="'+done+'" aria-label="'+hint+'" title="'+hint+'"')
    }
    const counts=weekNumbers.map(n=>g.tactics.filter(t=>t.weeks.includes(n)).length)
    const last=counts.findLastIndex(Boolean)+1
    const grid=g.tactics.map((t,i)=>'<div class="tg-line">'+btn('twTactic','<small>'+(i+1)+'</small>'+esc(t.title),'tg-name',g.id+':'+t.id)+
      weekNumbers.map(n=>t.weeks.includes(n)?
        '<div class="tg-slot">'+check(t,n)+'</div>':
        '<div class="tg-empty">·</div>').join('')+'</div>').join('')
    const header=goalTimelineHeader(g,week)
    return top+'<div class="tg-card"><div class="tg-scroll" tabindex="0" aria-label="12-week plan">'+
      '<div class="tg-grid">'+header+grid+
      '<div class="tg-line"><strong>Scheduled tactics per week</strong>'+counts.map(c=>'<div>'+c+'</div>').join('')+'</div></div></div>'+
      '<div class="tg-foot">'+action('twTactic','+ Add tactic',g.id)+action('twGoal','Edit goal',g.id)+
      (last<11?'<span>Weeks '+(last+1)+'–12 are open</span>':'')+'</div></div></section>'
  }
  function twelveWeekPlan() {
    const list=cycles(),now=today(),edit=state.cycleEdit
    const plan=edit?.plan||list.find(x=>x.id===state.ref)||list.find(x=>cycleDate(x.start,83)>=now)||list.at(-1)||
      {id:planId('cycle'),start:reviewPeriod('Weekly',now).start,goals:[]}
    state.cycle=plan
    const action=(a,label,id='')=>edit?'':btn(a,label,'le-link',id)
    const dates=cycleLabel(plan.start)
    cover('<h1>12-Week Plan</h1><div class="le-deck">'+(edit?dates:action('twDates',dates+I('pen',14)))+'</div>','',true)
    const status=x=>x.start>now?'Upcoming':cycleDate(x.start,83)<now?'Previous':'Current'
    const picker=list.length<2?'':'<details class="tw-picker"><summary>Switch plan</summary>'+
      list.slice().reverse().filter(x=>x.id!==plan.id).map(x=>action('twSelect',status(x)+' · '+cycleLabel(x.start),x.id)).join('')+'</details>'
    const footer=edit||!list.length?'':'<div class="le-split">'+picker+action('twNext','+ Create next plan')+'</div>'
    const goalCard=g=>{
      const editing=edit?.goal?.id===g.id
      let nextNumber=1
      const rows=g.tactics.map(t=>{
        const lines=t.title.split(/\r?\n/).filter(line=>line.trim())
        const start=nextNumber
        nextNumber+=lines.length
        if(editing && edit.tactic?.id===t.id)return cycleForm()
        return '<div class="tw-row"><ol start="'+start+'">'+
          lines.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ol><small>'+tacticSchedule(t)+'</small>'+
          action('twTactic','Edit',g.id+':'+t.id)+'</div>'
      }).join('')
      if(!edit && ['Business','Personal'].includes(g.goalType))return goalPlanCard(plan,g,cycleWeek(plan,now),rows,action)
      return '<section class="tw-goal"'+goalAccent(g)+'><div class="le-split"><h2>'+cycleGoalLabel(g)+'</h2>'+action('twGoal','Edit',g.id)+'</div><div class="le-look">'+
        (editing && edit.kind==='goal'?cycleForm():'<h3>'+esc(g.title)+'</h3>')+
        '<h4>Tactics</h4>'+rows+(editing && edit.tactic && edit.add?cycleForm():action('twTactic','+ Add tactic',g.id))+'</div></section>'
    }
    return '<div class="le-length le-plans tw-plan">'+(edit?.kind==='dates'?cycleForm():'')+
      plan.goals.map(goalCard).join('')+(edit?.kind==='goal' && edit.add?'<div class="le-look">'+cycleForm()+'</div>':
      action('twGoal','+ Add goal'))+footer+'</div>'
  }
  function startCycleEdit(action,value,source) {
    const list=cycles()
    if(action==='twSelect') {state.ref=value;return render()}
    if(action==='twNext')source=source||list.at(-1)
    const plan=source?{id:planId('cycle'),start:cycleDate(source.start,cycleDays),goals:[]}:state.cycle
    const [gid,tid]=value.split(':')
    const kind=action==='twGoal'?'goal':action==='twTactic'?'tactic':'dates'
    const edit={kind,plan,source,before:list.find(x=>x.id===plan.id)??null}
    if(kind!=='dates'){
      edit.goal=gid?plan.goals.find(g=>g.id===gid):{id:planId('aim'),title:'',tactics:[]}
      edit.add=kind==='goal'?!gid:!tid
      if(kind==='tactic')edit.tactic=tid?edit.goal.tactics.find(t=>t.id===tid):
        {id:planId('tactic'),title:'',frequency:'once',weeks:[]}
    }
    const offset=scroller.scrollTop
    change('twelveWeekPlan',plan.id)
    state.cycleEdit=edit
    render(offset)
    const first=$('#tw-form input, #tw-form textarea')
    first.focus({preventScroll:true})
    first.scrollIntoView({block:'nearest'})
  }
  async function saveCycle(remove=false,prepare) {
    const {kind,goal,tactic,plan,before,source}=state.cycleEdit
    const f=$('#tw-form').elements
    const fail=message=>{ $('#tw-form .le-error').textContent=message }
    const next={...plan}
    if(kind==='dates'){
      next.start=f.start.value
      if(!Journal.validDate(next.start)||next.start>'9999-09-30')return fail('Choose a valid start date.')
      if(Journal.cycleOverlap(replica.view.data.twelveWeekPlans||{},next))return fail('These dates overlap another plan. Choose another start date.')
      if(source && next.start<cycleDate(source.start,84))return fail('These dates overlap or precede the previous plan. Choose a later start date.')
      if(source && f.mode?.value==='copy'){
        const chosen=new FormData($('#tw-form'))
        const goals=new Set(chosen.getAll('goal')), tactics=new Set(chosen.getAll('tactic'))
        if(!goals.size)return fail('Choose at least one goal or start fresh.')
        next.goals=source.goals.filter(g=>goals.has(g.id)).map(g=>({
          id:planId('aim'),title:g.title,...(g.goalType?{goalType:g.goalType}:{}),...(g.area?{area:g.area}:{}),
          tactics:g.tactics.filter(t=>tactics.has(t.id)).map(t=>({
            id:planId('tactic'),title:t.title,frequency:t.frequency,weeks:[...t.weeks],
            ...(t.frequency==='multiple'?{count:t.count}:{})
          }))
        }))
      }
    } else {
      const title=f.title.value.trim()
      if(!title && !remove)return fail('Enter a '+kind+'.')
      const replace=(items,item)=>remove?items.filter(x=>x.id!==item.id):
        items.some(x=>x.id===item.id)?items.map(x=>x.id===item.id?item:x):[...items,item]
      if(kind==='goal') {
        const updated={...goal,title}
        if(f.goalType.value)updated.goalType=f.goalType.value
        else delete updated.goalType
        if(f.area.value)updated.area=f.area.value
        else if(defaultAreas.includes(goal.area))delete updated.area
        next.goals=replace(plan.goals,updated)
      }
      else {
        const weeks=Array.from(f.week).filter(input=>input.checked).map(input=>Number(input.value))
        if(!remove && !weeks.length)return fail('Choose at least one week.')
        const t={...tactic,title,weeks}
        if(t.frequency==='once' || t.frequency==='weekly')t.frequency=weeks.length===1?'once':'weekly'
        if(t.completedWeeks)t.completedWeeks=t.completedWeeks.filter(w=>weeks.includes(w))
        next.goals=plan.goals.map(g=>g.id===goal.id?{...goal,tactics:replace(goal.tactics,t)}:g)
      }
    }
    if(prepare&&kind==='tactic'&&(f.title.value.includes('\n')||tactic.completedWeeks?.some(w=>!Array.from(f.week).some(el=>el.checked&&Number(el.value)===w))))
      return fail('Draft saved · Confirm changes to completed weeks or multiple tactics.')
    next.goals=Journal.splitTactics(next).goals
    if(prepare)return prepare({type:'twelveWeekPlan',id:plan.id,before,value:next})
    if(!Journal.equal(before,next) && !await savePlanEdit({type:'twelveWeekPlan',id:plan.id,before,value:next}))return
    clearFormDraft()
    undo()
    if(state.view==='finalReview')change('twelveWeekPlan',plan.id)
    else state.ref=plan.id
    render(state.offset)
  }
  const visionTitles = {vision:'Long-Term Aspirational Vision', vision36:'36-Month Vision'}
  const visionRecord = id => id==='vision' ? goals().vision : replica.view.data.vision36
  function visionTargetMonth() {
    const day=today()
    return (Number(day.slice(0,4))+3)+day.slice(4,7)
  }
  function visionForm(id) {
    const p=state.values
    const near=id==='vision36'
    return '<form id="le-plan-form" class="le-form">'+
      (near?'<label class="le-field">Target month<input name="targetMonth" type="month" required placeholder="YYYY-MM" value="'+esc(p.targetMonth)+'"></label>':'')+
      '<label class="le-field">'+(near?'What does my life look like in three years?':'What kind of life do I ultimately want to live?')+
      '<textarea name="title" rows="6" required>'+esc(p.title||'')+'</textarea></label>'+
      (near?'':'<label class="le-field">Why it matters (optional)<textarea name="why" rows="4">'+esc(p.why||'')+'</textarea></label>')+
      '<p class="le-error" role="alert"></p><div class="le-row">'+btn('back','Back','le-ghost')+btn('goalSave','Save','le-go')+'</div></form>'
  }
  function lifeVision() {
    cover('Life Vision','The life I want to live')
    function section(id) {
      const p=visionRecord(id)
      const editing=state.editVision===id
      const near=id==='vision36'
      const title=visionTitles[id]
      const action=state.editVision?'':btn('goalEdit',p?I('pen',15)+'Edit':I('plus',16)+'Write my vision',
        'le-link',id,'aria-label="'+(p?'Edit ':'Write ')+title+'"')
      const target=near && !editing && (p?.targetMonth||visionTargetMonth())
      const month=target?'<time datetime="'+esc(target)+'">'+esc(monthLabel(target))+'</time>':''
      const statement=p?'<p class="lc-vision-text">'+esc(p.title)+'</p>'+
        (!near && p.why?'<details><summary>Why it matters</summary><p>'+esc(p.why)+'</p></details>':''):
        '<p class="lc-vision-question">'+(near?'What does my life look like three years from now?':'What kind of life do I ultimately want to live?')+'</p>'+action
      return '<section aria-labelledby="lc-'+id+'"><div class="le-split"><h2 id="lc-'+id+'">'+title+'</h2>'+
        (p?action:'')+'</div>'+month+'<div class="le-look">'+(editing?visionForm(id):statement)+'</div></section>'
    }
    return '<div class="le-length le-plans lc-life-vision">'+section('vision')+section('vision36')+
      (state.editVision?'':'<div class="le-row">'+link('pvEdit','Mission','principle-mission')+link('twelveWeekPlan','View 12-Week Plan')+
        (['vision','vision36'].some(id=>visionRecord(id)?.history?.length)?link('vision','Vision history','history'):'')+'</div>')+'</div>'
  }
  async function saveVision(prepare) {
    const id=state.editVision, before=state.original
    const form=$('#le-plan-form')
    const fail = message => { form.querySelector('.le-error').textContent=message }
    const title=form.elements.title.value
    if (!title.trim()) return fail('Write your vision before saving.')
    const {history=[],changed,...old}=before||{}
    const next={...old,title:title===old.title?old.title:title.trim()}
    if (id==='vision36') {
      next.targetMonth=form.elements.targetMonth.value
      if (!Journal.validDate(next.targetMonth+'-01')) return fail('Choose a target month and year (YYYY-MM).')
    } else {
      next.linkedIds=old.linkedIds||[]
      if (form.elements.why.value || 'why' in old) next.why=form.elements.why.value
    }
    if (!Journal.equal(old,next)) {
      const value={...next,changed:today(),history:before?[{...old,changed},...history]:[]}
      const op={type:id==='vision'?'goal':'vision36',id,before,value}
      if(prepare)return prepare(op)
      if (!await savePlanEdit(op)) return
    }
    if(prepare)return prepare(null)
    clearFormDraft()
    undo()
    render(state.offset)
  }
  function vision() {
    if (state.ref==='history' && !state.focusId) {
      cover('Vision history','Life Vision')
      const history=(id,label)=>{
        const records=visionRecord(id)?.history||[]
        return records.length?'<section><h2>'+label+'</h2>'+records.map(old=>
          '<article class="le-look"><small>'+esc(old.changed)+(old.targetMonth?' · '+esc(monthLabel(old.targetMonth)):'')+
          '</small><p>'+esc(old.title)+'</p>'+(old.why?'<p>'+esc(old.why)+'</p>':'')+'</article>').join('')+'</section>':''
      }
      return '<div class="le-length le-plans lc-vision-history">'+history('vision','Long-Term Aspirational Vision')+
        history('vision36','36-Month Vision')+'</div>'
    }
    if (state.focusId==='vision' || (!state.focusId && (!state.ref || state.ref==='statement'))) return lifeVision()
    const data = replica.view.data
    const period = Object.hasOwn(goalLabels,state.ref)?state.ref:''
    const progress = goalProgress(data)
    const ids = goalIds()
    const group = h => ids.filter(id=>goalHorizon(id)===h)
    const parts = {Annual:'annual',Quarterly:'quarter',Monthly:'month',Weekly:'week',Daily:'task'}
    const scheduled = h => progress.active.filter(p=>p[parts[h]])
    function currentItems(h) {
      const slot = h==='Weekly'?'week:'+reviewPeriod('Weekly',today()).start:h==='Daily'?'day:'+today():''
      return (data.focus?.[slot]?.items||[]).filter(x=>!x.to)
    }
    cover(visionSteps[state.ref]||(period?goalLabels[period]:'Goals'),'Direction & Goals')
    const records = plans()
    const info = Object.fromEntries(ids.map(id=>[id,supportInfo(id,null,records)]))
    const card = id => {
      const p = goals()[id]
      return `<section class="le-look" style="overflow-wrap:anywhere">
        ${goalSummary(p)+valueLinks('goal:'+id)+progress.detail(id)}
        <div class="le-row">${btn('goalEdit','Edit goal','le-ghost',id)+
          btn('askDeleteGoal','Delete goal','le-ghost le-delete',id,'aria-haspopup="dialog"')}</div>
        ${supportingPlans(id,info[id])}
        ${p?.history.length ? '<details><summary>History · '+p.history.length+'</summary>'+p.history.map(old=>'<article><small>'+esc(old.changed)+'</small>'+goalSummary(old)+'</article>').join('')+'</details>' : ''}
      </section>`
    }
    const page = content => '<div class="le-length le-plans">'+content+'</div>'
    if(state.focusId && goals()[state.focusId]) return page(card(state.focusId)+link('vision','All planning periods','periods'))
    if (period) {
      const selected = group(period)
      const quick = {
        Weekly:link('fwOpen','Open Weekly Focus','fwWeek:'+today()),
        Daily:link('fwOpen','Plan my day','fwDay:'+today()),
        Annual:link('lifePlan','My priorities'),
        Quarterly:link('lifePlan','My priorities'),
        Monthly:link('lifePlan','My priorities')
      }
      const part = parts[period]
      const planned = scheduled(period)
      const week = period==='Weekly'
      const current = currentItems(period)
      return page('<div class="le-row">'+
        btn('goalEdit','New goal','le-go')+(quick[period]||'')+'</div>'+
        (current.length?'<section class="le-look"><h3>'+(week?'This week':'Today')+'</h3>'+
          current.map(x=>link('fwOpen',x.title+' · '+x.status,(week?'fwWeek:':'fwTrack:')+today())+
            CompassFlow.trace(data,x,esc,link,progress.priorities)).join('')+'</section>':'')+
        (planned.length?'<section class="le-look"><h3>My priorities</h3>'+
          planned.map(p=>link('lifePlan',p[part]+(part==='month'?' · '+p.due:''),p.id)).join('')+'</section>':'')+
        (selected.length?selected.map(card).join(''):'<p class="le-mini">No goals for this period yet. Add one here or skip this period.</p>')+
        link('vision','All planning periods','periods'))
    }
    const strategic=state.ref==='goals'
    const periods = (strategic?strategicPeriods:Journal.goalHorizons).concat(group('Custom').length?['Custom']:[])
    const overview = periods.map(h=>{
      const list = group(h).map(k=>goals()[k])
      const current = currentItems(h)
      const count = scheduled(h).length
      const detail = list.length?progress.tally(list)+' completed':
        current.length?progress.tally(current)+(h==='Weekly'?' this week':' today'):
        count?count+(count===1?' plan':' plans'):''
      return btn('vision','<span>'+goalLabels[h]+'</span><small>'+detail+'</small>'+I('right',16),'lc-horizon',h)
    }).join('')
    const listed=strategic?ids.filter(id=>periods.includes(goalHorizon(id))):ids
    const prior = data.goals?.vision
    const records36=data.vision36?.history||[]
    const archive = strategic?'':'<div class="le-row">'+link('vision','Life Vision')+link('values','Personal Values & Life Principles')+'</div>'+
      (prior?'<details class="lc-vision-history"><summary>Vision history &amp; supporting goals</summary>'+
        goalSummary(prior)+valueLinks('goal:vision')+progress.detail('vision')+
        (prior.history||[]).map(old=>'<article><small>'+esc(old.changed)+'</small>'+goalSummary(old)+'</article>').join('')+'</details>':'')+
      (records36.length?'<details class="lc-vision-history"><summary>36-Month Vision history</summary>'+records36.map(old=>
        '<article><small>'+esc(old.changed)+' · '+esc(monthLabel(old.targetMonth))+'</small><p>'+esc(old.title)+'</p></article>').join('')+'</details>':'')
    return page(archive+
      '<div class="le-row"><h2>Planning periods</h2>'+btn('goalEdit','New goal','le-go')+'</div>'+
      '<p class="le-mini">Choose any period. Link a goal to a longer-term goal or directly to your vision.</p>'+
      '<div class="lc-horizons">'+overview+'</div>'+
      (strategic?'<div class="le-row">'+link('actionPlan','Open Action Plan')+link('vision','All planning periods','periods')+'</div>':'')+
      (listed.length?'<h2>'+(strategic?'My goals':'All goals')+'</h2>'+[...listed].sort((a,b)=>horizons.indexOf(goalHorizon(a))-horizons.indexOf(goalHorizon(b))).map(card).join(''):''))
  }
  function readMilestoneDates(form) {
    return [...form.querySelectorAll('[name="milestoneDue"]')].filter(el=>Journal.validDate(el.value))
      .map(el=>({text:el.dataset.step,date:el.value}))
  }
  function milestoneControls(p) {
    const lines = uniq(milestoneLines(p))
    return lines.length?`<fieldset class="le-milestones"><legend>Milestones · check when complete</legend>
      ${lines.map(text=>`<label><input type="checkbox" name="doneStep" value="${esc(text)}"
        ${p.completedSteps?.some(x=>x.text===text)?'checked':''}><span>${esc(text)}</span></label>
        <label class="lc-due">Due date (optional)<input type="date" name="milestoneDue" data-step="${esc(text)}"
          value="${esc(p.milestoneDates?.find(x=>x.text===text)?.date||'')}"></label>`).join('')}</fieldset>`:''
  }
  function goalEditor() {
    const p = state.values
    cover(state.original?'Edit goal':'New goal','Goals')
    const field = (label,key) => `<label class="le-field">${label}<textarea rows="3" name="${key}">${esc(p[key]||'')}</textarea></label>`
    const select = (label,key,list) => `<label class="le-field">${label}<select name="${key}">${list.map(v=>'<option value="'+esc(v)+'" '+(v===p[key]?'selected':'')+'>'+esc(v==='Abandoned'?'Retired':v)+'</option>').join('')}</select></label>`
    return `<form id="le-plan-form" class="le-length le-form le-plans">
      ${field('Goal','title')}
      ${select('Life area','area',orderAreas(areas))+select('Horizon','horizon',horizons)+
        '<label class="le-field">Parent goal (optional)<select name="parentGoal">'+
          parentGoalOptions(state.ref,p.horizon||'Annual',p.parentGoal)+'</select></label>'+
        '<label class="le-field">Target date (required for Custom)<input type="date" name="deadline" value="'+esc(p.deadline||'')+'"></label>'+select('Status','status',Journal.commitmentStates)}
      ${field('Why it matters','why')}${field('Strategy · how will I reach this goal?','strategy')+field('Milestones · one per line','steps')+'<div id="le-milestones">'+milestoneControls(p)+'</div>'}
      <details id="pg-completion" ${p.status==='Completed'?'open':''}><summary>Goal completion reflection · optional</summary>${PersonalGrowth.completion.map(([key,label])=>field(label,key)).join('')}</details>
      <details id="le-plan-links" ${state.sourcesOpen?'open':''}><summary>Memories, lessons &amp; decisions · <span id="le-linked-count">${stories.filter(x=>state.links.has(x.id)).length}</span></summary>
      <label class="le-field">Search<input type="search" name="lookup" value="${esc(state.planQuery||'')}"></label>
      <div id="le-sources">${planSources()}</div></details>
      <p class="le-error" role="alert"></p><div class="le-row">${btn('goalSave','Save goal','le-go')}${btn('back','Cancel','le-ghost')}</div></form>`
  }
  async function saveGoal(prepare) {
    const id = state.ref
    const before = state.original
    const form = new FormData($('#le-plan-form'))
    const fields = Object.fromEntries(form)
    for(const [key] of PersonalGrowth.completion) if(!fields[key] && !before?.[key]) delete fields[key]
    if (!fields.strategy && !before?.strategy) delete fields.strategy
    delete fields.doneStep
    delete fields.milestoneDue
    fields.milestoneDates = readMilestoneDates($('#le-plan-form')).filter(x=>milestoneLines(fields).includes(x.text))
    fields.completedSteps = uniq(form.getAll('doneStep')).filter(text=>milestoneLines(fields).includes(text))
      .map(text=>before?.completedSteps?.find(x=>x.text===text)||{text,date:today()})
    delete fields.lookup
    fields.title = fields.title.trim()
    const fail = message => $('#le-plan-form .le-error').textContent = message
    if (before && !goals()[id]) return fail('This goal was deleted on another device. Copy any edits you want to keep before leaving.')
    if (!fields.title) return fail('Describe what you want to achieve.')
    if (fields.horizon==='Custom' && !fields.deadline) return fail('Choose a custom target date.')
    if (!Journal.canSetGoalHierarchy(goals(),id,fields.horizon,fields.parentGoal))
      return fail('Choose a longer-term parent or a standalone goal. Supporting goals need a shorter time frame.')
    const {history=[],changed,...old} = before || {}
    const next = {...old,...fields,linkedIds:[...state.links]}
    if (!fields.parentGoal) delete next.parentGoal
    if (!Journal.equal(old,next)) {
      const value = {...next,changed:today(),history:before?[{...old,changed},...history]:[]}
      if(prepare)return prepare({type:'goal',id,before,value})
      if (!await savePlanEdit({type:'goal',id,before,value})) return
    }else if(prepare)return prepare()
    clearFormDraft()
    undo()
    if (state.view==='vision' && fields.horizon && (Object.hasOwn(goalLabels,state.ref) ||
        (state.ref==='goals' && actionPeriods.includes(fields.horizon)))) {
      state.ref=fields.horizon
      state.offset=0
    }
    render()
  }
  const centers = {lsLearning:'My Learning Journey',lsJoy:'Joy & Happiness',lsFuture:'My Future Life',...(!window.LifeJournalWeb?{haHome:'Health, Longevity & Healthy Aging',fiHome:'Financial Freedom & Life Planning'}:{}),xpHome:'My Life Experiments',drHome:'My Bucket List',drAges:'Experiences Before Certain Ages',drTimeline:'My Dream Timeline',rhIdeal:'My Ideal Week',rhReview:'Life Alignment Review',rhWeek:'My Life This Week',bookshelf:'My Bookshelf',legacy:'My Life Story & Legacy',relationships:'Relationships & Connections',values:'Personal Values & Life Principles',growth:'Personal Growth', vision:'Life Vision', commitments:'Personal Commitments', patterns:'Patterns',...(!window.LifeJournalWeb?{ttHome:'Where My Time Goes'}:{}), wbWellbeing:'My Well-being',wbMeaning:'Meaningful Time', insights:"Insights", lessons:'Lessons Library', decisions:'Decision Journal'}
  const statuses = ['Open','Deferred','Completed','Abandoned']
  function decisionInfo(x) {
    const r=x.raw
    if (!r.decision) return ''
    return `<section class="le-reflect"><h3>Decision · ${esc(r.reviewStatus || 'Open')}</h3>
      ${[['Reason',r.reason],['Expected',r.expected],['Review date',r.reviewDate],['Actual',r.actual],['Met expectations',r.outcomeMatch],['Would I do it again?',r.again]].filter(([,v])=>v).map(([k,v])=>`<p><strong>${k}</strong> · ${esc(v)}</p>`).join('')}
      ${link('edit','Review decision',x.id)}${link('pvEdit','Values & trade-offs','entry:'+x.id)}</section>`
  }
  function center(){
    const lessons=state.view==='lessons'
    cover(centers[state.view], 'Across all years')
    const rows=[]
    const counts=new Map()
    for(const x of stories){
      const key=x.lesson.trim().toLowerCase().replace(/\s+/g,' ').replace(/[.!。]+$/,'')
      if(lessons){
        if(x.lesson.trim()){
          counts.set(key,(counts.get(key)||0)+1)
          rows.push({x,key,text:x.lesson})
        }
      }else{
        if(x.raw.decision) rows.push({x,text:'Review decision',field:'reviewStatus'})
      }
    }
    const options=(items,current)=>items.map(v=>`<option ${v===current?'selected':''} value="${esc(v)}">${esc(v)}</option>`).join('')
    const pickFilter=(key,title,values)=>`<select class="le-select" aria-label="${title}" data-filter="${key}"><option value="">${title}</option>${options(uniq(values),state[key])}</select>`
    if (!lessons) rows.sort((a,b)=> {
      const date = row => row.field==='reviewStatus' ? row.x.raw.reviewDate || '9999' : '9999'
      return date(a).localeCompare(date(b))
    })
    const items=rows.map(r=>r.x)
    const controls=lessons?`<label class="le-field">Search lessons<input type="search" id="le-lesson-query" value="${esc(state.query||'')}"></label>
      <div class="le-pair">${pickFilter('areaFilter','All life areas',orderAreas(uniq(items.flatMap(x=>x.tags.map(i=>areas[i])))))}
      ${pickFilter('personFilter','All people',items.flatMap(x=>x.people).sort())}</div>
      <div class="le-pair">${pickFilter('yearFilter','All years',items.map(x=>x.period.slice(0,4)))}
      ${pickFilter('kindFilter','All lessons',['Bookmarked','Recurring'])}</div>`:
      `${btn('decide','New decision','le-go')}${pickFilter('statusFilter','All statuses',statuses)}`
    const cards=rows.filter(({x,key,field})=> lessons?
      (!state.areaFilter||x.tags.some(i=>areas[i]===state.areaFilter)) &&
      (!state.personFilter||x.people.includes(state.personFilter)) &&
      (!state.yearFilter||x.period.startsWith(state.yearFilter)) &&
      (!state.kindFilter||(state.kindFilter==='Recurring'?counts.get(key)>1:x.fav)) &&
      [x.lesson,x.title].join(' ').toLowerCase().includes((state.query||'').trim().toLowerCase()):
      !state.statusFilter || (x.raw[field]||'Open')===state.statusFilter
    ).map(({x,key,text,field})=>{
      return `<article class="le-block">${tags(x)}<p class="le-mini">${esc(displayDate(x))} · ${link('read',x.title,x.id)}</p>
      ${lessons?`<h3>${esc(text)}</h3>`:decisionInfo(x)}
      ${lessons?`<div class="le-row">${btn('bookmark',x.fav?'Bookmarked':'Bookmark','le-ghost',x.id)}
      ${btn('pvLesson','Create principle','le-ghost',x.id)}
      ${valueLinks('entry:'+x.id)}
      ${btn('lessonPlan',plans().some(([,r])=>r.plan.linkedIds.includes(x.id))?'Add another commitment':'Make commitment','le-ghost',x.id)}
      ${btn('growthLesson','Application · '+esc(x.raw.lessonApplication?.status||'Recognized'),'le-ghost',x.id)}
      ${counts.get(key)>1?esc(counts.get(key))+' occurrences':''}</div>`:
      `<div class="le-row"><label>Status <select class="le-select" data-status="${field}" data-id="${esc(x.id)}">${options(statuses,x.raw[field]||'Open')}</select></label></div>`}
      </article>`
    })
    return `<div class="le-length le-form le-center">${controls}<div id="le-center-results">${cards.join('')||'<p>No matching entries.</p>'}</div></div>`
  }
  // The directory and area shortcuts open the original tools. They do not load
  // any private modules or copy personal records into the navigation.
  const areaLinks = {
    Health:['haHome','wbWellbeing'],Character:['values','growth'],Intellectual:['lsLearning','lessons'],
    Career:['vision','fiHome'],Financial:['fiHome'],Love:['relationships'],Parent:['relationships'],
    Social:['people','relationships'],Emotional:['lsJoy','wbWellbeing'],Spiritual:['values','wbMeaning'],
    'Quality of Life':['drHome','lsJoy'],'Life Vision':['vision','lsFuture','commitments']
  }
  const dashboardLink = () => link('dashboard','Planning')
  function areaTools(area) {
    const keys=Object.hasOwn(areaLinks,area)?areaLinks[area]:[]
    return '<div class="le-row lc-area-links"'+areaAccent(area)+'>'+keys.map(k=>link(k,centers[k]||navs[k])).join('')+dashboardLink()+'</div>'
  }
  // Reminder content stays in EventKit and the current view, outside the journal replica.
  const reminderCall=(action,fields={})=>native({op:'reminders',action,...fields})
  const reminderKey=(kind,id)=>kind+'/'+encodeURIComponent(id)
  function reminderSources(kind) {
    if(kind==='goal')return goalIds().map(id=>[id,goals()[id].title])
    if(kind==='person')return Object.entries(replica.view.data.relationships||{}).filter(([,r])=>r.person)
      .map(([id,r])=>[id,PeopleMerge.normalize(replica.view.data,r.person)||'Relationship'])
    return stories.filter(x=>!meta.has(x.id)&&(x.journal||x.next)).map(x=>[x.id,displayDate(x)+' · '+x.title])
  }
  function reminderOrder(rows,now,all) {
    const rank=r=>r.list==='Work'?0:r.list==='Life'?1:2
    return rows.filter(r=>all||(r.due&&r.due<=now)).sort((a,b)=>
      (a.due||'9999').localeCompare(b.due||'9999')||
      rank(a)-rank(b)||a.title.localeCompare(b.title))
  }
  let reminderRequest=0
  async function refreshReminders(connect=false) {
    const panel=main.querySelector('#lc-reminders')
    if(!panel)return
    const request=++reminderRequest
    try {
      const result=await reminderCall(connect?'connect':'list')
      if(!panel.isConnected||request!==reminderRequest)return
      if(result.access!=='ok'){
        panel.innerHTML=result.access==='ask'?btn('remConnect','Connect Apple Reminders','le-ghost'):
          '<p>Allow Life Compass in Settings → Privacy & Security → Reminders.</p>'+link('remRefresh','Check access')
        return
      }
      const now=today(), rows=reminderOrder(result.rows,now,false)
      panel.innerHTML=rows.length?'':'<p>Nothing due today or overdue.</p>'
      const names=new Map()
      for(const r of rows){
        const row=document.createElement('div')
        row.className='lc-rem-row'
        const kind=r.source.split('/')[0], route=new Map([['journal','read'],['goal','seeGoal'],['person','rcNotice']]).get(kind)
        if(route&&!names.has(kind))names.set(kind,new Map(reminderSources(kind).map(([id,name])=>[reminderKey(kind,id),[id,name]])))
        const source=names.get(kind)?.get(r.source)
        const date=r.due===now?'Today':r.due<now&&r.due?'Overdue · '+r.due:r.due||'No date'
        row.innerHTML=(r.editable?'<input type="checkbox" aria-label="Complete '+esc(r.title)+'">':'')+
          '<div><strong>'+esc(r.title)+'</strong><small>'+esc(date+' · '+r.list)+'</small>'+
          (source?link(route,source[1],source[0]):'')+'</div>'+(r.editable?'<button type="button" class="le-link">Edit</button>':'Read only')
        if(r.editable){
          row.lastElementChild.onclick=()=>reminderEditor(r)
          row.firstElementChild.onchange=async e=>{
            const box=e.target
            box.disabled=true
            try {
              const result=await reminderCall('complete',{id:r.id,version:r.version})
              if(result.access!=='ok')throw Error('Check Reminders access.')
              row.remove()
              await refreshReminders()
            }catch(err){box.checked=false;box.disabled=false;notify(String(err))}
          }
        }
        panel.append(row)
      }
    }catch(err){if(request===reminderRequest)panel.innerHTML=esc(String(err))+' '+link('remRefresh','Retry')}
  }
  window.refreshCompassReminders=()=>refreshReminders()
  function reminderEditor(r={}) {
    if(document.querySelector('#lc-rem-editor'))return
    const dialog=document.createElement('dialog')
    dialog.id='lc-rem-editor'
    dialog.innerHTML=`<form class="le-form"><h2>${r.id?'Edit':'New'} reminder</h2>
      <label>Title<input name="task" required value="${esc(r.title||'')}"></label>
      <label>Due date<input type="date" name="due" value="${esc(r.due??today())}" ${r.recurring?'disabled':''}></label>
      <small>${r.id?esc(r.list):'Saves to your default Apple Reminders list.'} Manage alerts and repeats in Reminders.</small>
      <label>Link to<select name="kind"><option value="">None</option><option value="journal">Journal entry</option><option value="goal">Goal</option><option value="person">Relationship</option></select></label>
      <input type="search" placeholder="Find a link" aria-label="Find a link">
      <select name="source" aria-label="Linked record"></select>
      <small class="rem-info"></small><div role="alert"></div>
      <div class="le-row"><button type="submit" class="le-go">Save</button><button type="button" class="le-ghost">Cancel</button></div></form>`
    const form=dialog.firstElementChild, {kind,source,task,due}=form.elements
    const search=form.querySelector('[type=search]'), info=form.querySelector('.rem-info')
    kind.value=r.source?.split('/')[0]||''
    kind.disabled=!!r.hasURL
    function fill(selected){
      search.hidden=source.hidden=!kind.value
      source.required=!!kind.value
      info.textContent=r.hasURL?'Existing reminder URL preserved.':kind.value?'A record identifier will be visible in the reminder URL, including on shared lists.':''
      source.replaceChildren(new Option('Choose a record',''))
      if(!kind.value)return
      const results=reminderSources(kind.value).filter(([,name])=>name.toLowerCase().includes(search.value.toLowerCase()))
      for(const [id,name] of results.slice(0,100))source.add(new Option(name,reminderKey(kind.value,id)))
      if(selected){
        if(!Array.from(source.options).some(o=>o.value===selected))
          source.add(new Option(results.find(([id])=>reminderKey(kind.value,id)===selected)?.[1]||'Current link',selected))
        source.value=selected
      }
    }
    fill(r.source)
    kind.onchange=()=>{search.value='';fill()}
    search.oninput=()=>fill()
    dialog.onclose=()=>dialog.remove()
    form.querySelector('[type=button]').onclick=()=>dialog.close()
    form.onsubmit=async e=>{
      e.preventDefault()
      const save=form.querySelector('[type=submit]')
      if(save.disabled)return
      save.disabled=true
      try {
        const result=await reminderCall('save',{id:r.id||'',version:r.version||0,title:task.value,due:due.value,source:source.value})
        if(result.access!=='ok')throw Error('Allow Reminders access in Settings and try again.')
        dialog.close()
        notify('Saved to Apple Reminders')
        await refreshReminders()
      }catch(err){form.querySelector('[role=alert]').textContent=String(err);save.disabled=false}
    }
    document.body.append(dialog)
    dialog.showModal()
    task.focus()
  }
  function tacticProgress(count,total){
    return total?'<span class="review-count" role="img" aria-label="'+count+' of '+total+' completed">'+
      count+' of '+total+'<span class="review-dots" aria-hidden="true">'+
      '<i class="done"></i>'.repeat(count)+'<i></i>'.repeat(total-count)+'</span></span>':''
  }
  function reviewGoals(plan,first=1,last=12,annual=false,interactive=false) {
    if(!plan?.goals.length)return ''
    const mid=cycleDate(plan.start,42)
    const quarter=Math.ceil(Number(mid.slice(5,7))/3)
    const outcomes=annual?replica.view.data.finalReviews?.[plan.id]?.outcomes:null
    const actual=annual?cycleWeek(plan,today()):0
    const goals=plan.goals.map((g,i)=>{
      const result={yes:'Achieved',partial:'Partially achieved',no:'Not achieved'}[outcomes?.[g.id]]
      const status=annual?'<small class="le-mini"> · '+(result||'No result recorded')+'</small>':''
      return '<li'+goalAccent(g)+'><b>'+ (i+1) +'</b><span>'+esc(g.title)+status+'</span></li>'
    }).join('')
    const weekly=first===last
    let count=0,total=0
    const tactics=plan.goals.map((g,i)=>{
      const tasks=g.tactics.filter(t=>t.weeks.some(w=>w>=first&&w<=last))
      if(!tasks.length)return ''
      return tasks.map(t=>{
        const done=first===last&&tacticDone(plan,t,first)
        if(weekly){
          total++
          if(done)count++
        }
        const elapsed=annual?t.weeks.filter(w=>w<=actual):[]
        const annualCount=elapsed.filter(w=>tacticDone(plan,t,w)).length
        const mark=annual?'<small class="le-mini"> · '+(elapsed.length?annualCount+' of '+elapsed.length+' completed':'Upcoming')+'</small>':weekly?'<span class="review-mark" role="img" aria-label="'+(done?'Completed':'Incomplete')+'">'+(done?I('check',14):'')+'</span>':''
        const label=interactive?btn('scoreCheck',esc(t.title),'td-tactic',t.id,
          'role="checkbox" aria-checked="'+Boolean(done)+'"'):esc(t.title)
        return '<li'+goalAccent(g)+(done?' class="review-done"':'')+'>'+'<b aria-label="Goal '+(i+1)+'">'+(i+1)+'</b><span>'+label+mark+'</span></li>'
      }).join('')
    }).join('')
    const meter=tacticProgress(count,total)
    return '<div class="review-goals"><section><h2>'+I('visionTarget',21)+'Q'+quarter+' Goals · '+mid.slice(0,4)+'</h2>'+
      '<ol>'+goals+'</ol></section><section><h2>'+I('reviewList',21)+(weekly?'Weekly Tactics'+meter:'Tactics')+'</h2>'+
      (tactics?'<ul>'+tactics+'</ul>':'<p class="le-mini">No tactics scheduled for this period.</p>')+'</section></div>'
  }
  function periodGoals(period){
    return cycles().filter(p=>p.start<=period.end&&cycleDate(p.start,83)>=period.start)
      .map(p=>reviewGoals(p,Math.max(1,cycleWeek(p,period.start)),Math.min(12,cycleWeek(p,period.end)))).join('')
  }
  function cycleTimeline(now,week,start,plan) {
    const shortDate=d=>mo(d).slice(0,3)+' '+Number(d.slice(8))
    const dated=d=>shortDate(d)+', '+d.slice(0,4)
    const elapsed=(Date.parse(now)-Date.parse(plan.start))/86400000
    const remaining=83-elapsed
    const count=n=>n+(n===1?' day':' days')
    const weeks=Array.from({length:12},(_,w)=>{
      const days=Array.from({length:7},(_,d)=>{
        const index=w*7+d
        const status=index<elapsed?'past':index===elapsed?'today':'future'
        return '<i class="'+status+'" title="'+dated(cycleDate(plan.start,index))+'"></i>'
      }).join('')
      return '<span'+(w+1===week?' class="current"':'')+'>'+days+'</span>'
    }).join('')
    return `<div class="td-dates">
      <div class="td-cycle-head"><strong>Week ${week} of 12</strong>
        <span>${shortDate(start)} – ${shortDate(cycleDate(start,6))}</span>
        <b>Day ${elapsed+1} of 84</b></div>
      <div class="td-strip" aria-hidden="true">${weeks}</div>
      <div class="td-cycle-foot"><b>${count(elapsed)} passed</b>
        <span>${dated(plan.start)} – ${dated(cycleDate(plan.start,83))}</span>
        <span>${count(remaining)} left after today</span></div>
    </div>`
  }
  function todayView(now,execution,week,start,plan) {
    const goals=reviewGoals(plan,week,week,false,true)
    const weekday=new Date(now+'T12:00:00').toLocaleDateString('en-US',{weekday:'long'})
    cover('Today',weekday+', '+longdate(now))
    const dates=plan?cycleTimeline(now,week,start,plan):''
    return '<div class="le-length ws-page td-page">'+dates+goals+lifeFocus().todayIntentions()+execution+(browser?'':'<section class="td-follow"><h2>Apple Reminders</h2><div id="lc-reminders"></div></section>')+'</div>'
  }
  function priorityLabel() {
    if(drafts.lifePlan)return 'Continue plan'
    const data=replica.view.data
    return CompassFlow.active(data).some(p=>CompassFlow.status(data,p,today())==='Needs review')?'Review priorities':'My priorities'
  }
  const assessmentLink=()=>link('lifeAssessment',drafts.lifeAssessment?'Continue assessment':'Life Assessment',drafts.lifeAssessment?'draft':'')
  function compassLinks() {
    return '<div class="le-row lc-tools-row lc-plan-links">'+assessmentLink()+link('lifePlan',priorityLabel())+'</div>'
  }
  function compassPage() {
    cover(state.view==='lifePlan'?'My priorities':'Life Assessment','Direction & Goals')
    return '<div id="lc-compass" class="le-length"></div>'
  }
  function mountCompass() {
    const page=state
    CompassFlow.mount($('#lc-compass'),{view:page.view,ref:page.ref,assessment:page.assessment,
      replica,now:today(),ctxToday:today,stories,planId,reviewPeriod,drafts,persistDrafts,
      draftsReadable,savePlanEdit,notify,
      open(view,ref,assessment){
        if (assessment) page.ref=assessment
        change(view,ref)
        state.assessment=assessment
        render()
      },
      close(){undo();render(state.offset)},
      reload(){if (state===page) {state.ref='';render()}}
    })
  }
  // Remember open groups only in the current navigation stack, including on Back.
  function disclosureRow(key,title,body,hint='') {
    return `<details class="lc-disclosure" data-group="${key}" ${state.groups?.[key]?'open':''}>
      <summary><span>${esc(title)}${hint?`<small>${esc(hint)}</small>`:''}</span>${I('down',17)}</summary>
      ${body}</details>`
  }
  const stepTitles={yearCalendar:'Calendar',finalReview:'12-Week Review',weeklyReview:'Weekly Review',weeklyScore:'Weekly Plan',twelveWeekPlan:'12-Week Plan',strategies:'Strategies',actionPlan:'Action Plan',reviewReflection:'Review and Reflection'}
  const visionSteps={statement:'Life Vision',history:'Vision history',goals:'Goals',periods:'All planning periods'}
  const strategicPeriods=Journal.goalHorizons.slice(0,Journal.goalHorizons.indexOf('Annual')+1)
  const actionPeriods=Journal.goalHorizons.slice(strategicPeriods.length)
  const reviewCadence=[
    ['Yearly','Core values, mission, vision and long-term goals (10, 5 and 3 years)'],
    ['Quarterly','Annual goals'],['Monthly','Quarterly plans'],
    ['Weekly','Monthly plans'],['Daily','Weekly plans']
  ]
  function reviewGuide() {
    return disclosureRow('reviewCadence','When to review',
      '<p class="le-mini">These are suggested check-ins. Keep what still fits, even from one year to the next.</p>'+
      '<dl class="lc-cadence">'+reviewCadence.map(([when,what])=>'<dt>'+when+'</dt><dd>'+what+'</dd>').join('')+'</dl>')
  }
  function planningStep() {
    state.asOf=today()
    cover(stepTitles[state.view],'')
    if(state.view==='actionPlan') {
      const periods=actionPeriods.map(h=>link('vision',goalLabels[h],h)).join('')
      return '<div class="le-length lc-directory"><div class="lc-links">'+periods+'</div>'+
        '<h2 class="lc-plan-heading">Follow through</h2><div class="lc-links">'+
        link('fwOpen','Day & week','fwHome:'+state.asOf)+link('commitments','Commitments')+'</div></div>'
    }
    const cards=goalIds().filter(id=>goals()[id].status==='Active')
      .sort((a,b)=>horizons.indexOf(goalHorizon(a))-horizons.indexOf(goalHorizon(b)))
      .map(id=>{
        const goal=goals()[id]
        return '<section class="le-look"><p class="le-mini">'+esc(goalHorizon(id))+'</p><h3>'+esc(goal.title)+'</h3>'+
          (goal.strategy?'<p class="lc-strategy">'+esc(goal.strategy)+'</p>':'')+
          link('goalEdit',goal.strategy?'Edit strategy':'Add strategy',id)+'</section>'
      }).join('')
    return '<div class="le-length le-plans"><p class="le-mini">How will you reach each goal?</p>'+
      (cards||link('vision','Choose or create a goal','goals'))+
      '<h2 class="lc-plan-heading">Try an approach</h2><div class="lc-links">'+
      link('rhIdeal','Design my ideal week')+link('xpHome','Try an experiment')+'</div></div>'
  }
  function executionChart(week,weeks,average,percent,review=false,selectedWeek=week){
    const scoreTone=value=>value==null?'':value>=85?'met':'below'
    const marks=weeks.map(({n,percent:value,count})=>{
      const upcoming=n>week&&!count
      const score=upcoming?'':percent(value)
      const label=upcoming?'Upcoming':value===null?'No tactics':score
      const mark='<span role="img" aria-label="Week '+n+', '+label+'" data-number="'+score.replace('%','')+'" data-score="'+score+'"'+
        (!upcoming?' data-tone="'+scoreTone(value)+'"':'')+
        (n===week?' aria-current="step"':n<week?' class="past"':'')+
        '><i style="--score:'+(!upcoming?value||0:0)+'%"></i>'+n+'</span>'
      return btn(review?'reviewWeek':'scoreWeek',mark,'cr-bar',n,'aria-label="Week '+n+', '+label+'"'+(n===selectedWeek?' aria-current="step"':''))
    }).join('')
    if(review)return '<section class="lc-cycle"><div class="lc-weeks" role="group" aria-label="Weekly execution">'+marks+'</div></section>'
    const stats=week<1||week>12?[]:[['This week',weeks[week-1]?.percent],['Last week',weeks[week-2]?.percent??null],['Average',average]]
    return '<section class="lc-cycle" style="margin-bottom:12px">'+
      '<div class="lc-weeks" role="group" aria-label="Weekly execution">'+marks+'</div>'+
      (stats.length?'<dl>'+
      stats.map(([label,value])=>'<div><dt>'+label+'</dt><dd data-tone="'+scoreTone(value)+'">'+percent(value)+'</dd></div>').join('')+'</dl>':'<p>Average execution · '+percent(average)+'</p>')+'</section>'
  }
  const activityColor = area => areaArt.get(area)?.[0] || '#cccccc'
  function calendarCycle(date) {
    const starts=cycles().map(plan=>plan.start)
    const anchor=starts.filter(start=>start<=date).at(-1) || starts[0] || reviewPeriod('Weekly',date).start
    return cycleDate(anchor,cycleDays*Math.floor((Date.parse(date)-Date.parse(anchor))/(cycleDays*86400000)))
  }
  function yearCalendar() {
    cover('Calendar','')
    const year = state.calendarYear ??= Number(today().slice(0,4))
    state.calendarMode ??= 'weeks'
    const weekly = state.calendarMode==='weeks'
    if(weekly && !state.calendarStart){
      const focus=today().startsWith(year+'-')?today():year+'-01-01'
      const plans=cycles()
      const active=plans.slice().reverse().find(p=>p.start<=focus && cycleDate(p.start,cycleDays-1)>=focus)
      const next=plans.find(p=>p.start>=focus && p.start.startsWith(year+'-'))
      state.calendarStart=active?.start || next?.start || calendarCycle(focus)
    }
    const begin = weekly ? state.calendarStart : year+'-01-01'
    const end = weekly ? cycleDate(begin,cycleDays-1) : year+'-12-31'
    const all = Object.values(replica.view.data.yearActivities || {})
      .filter(a => a.start <= end && a.end >= begin)
      .sort((a,b)=>a.start.localeCompare(b.start)||b.end.localeCompare(a.end))
    const visible = all.filter(a=>!state.filterArea || a.area===state.filterArea)
    const key = defaultAreas.map(area=>{
      const count = all.filter(a=>a.area===area).length
      return btn('ycFilter',areaSymbol(areaArt.get(area),16)+'<span>'+count+'</span>',
        'yc-key',area,`title="${esc(area)}" aria-label="${esc(area)}, ${count}" aria-pressed="${area===state.filterArea}"`)
    }).join('')
    const rowDays = weekly ? 7 : 37
    const shift = weekly ? (new Date(begin).getUTCDay()+6)%7 : 0
    const weekdays = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
    const isWeekend = column => (column+shift)%7>=5
    const header = '<div class="yc-row yc-head"><strong>'+(weekly?'Week':year)+'</strong>'+
      Array.from({length:rowDays},(_,i)=>'<span>'+weekdays[(i+shift)%7]+'</span>').join('')+'</div>'
    const rows = Array.from({length:weekly?13:12},(_,m)=>{
      const first = new Date(year,m,1)
      const planning = weekly && m===12
      const month = planning ? 'Planning Week' : weekly ? 'Week '+(m+1) : first.toLocaleString('en-US',{month:'long'})
      const offset = weekly ? 0 : (first.getDay()+6)%7
      const days = weekly ? 7 : new Date(year,m+1,0).getDate()
      const start = weekly ? cycleDate(begin,m*7) : year+'-'+String(m+1).padStart(2,'0')+'-01'
      const dates = Array.from({length:days},(_,i)=>cycleDate(start,i))
      const cells = dates.map((date,i)=>{
        const label = weekly ? Number(date.slice(5,7))+'/'+Number(date.slice(8)) : i+1
        return btn('ycAdd',label,'yc-day'+(isWeekend(offset+i)?' yc-weekend':''),date,
          'aria-label="Add activity on '+date+'" style="grid-column:'+(offset+i+2)+'"'+
          (today()===date?' aria-current="date"':''))
      }).join('')
      const lanes = []
      const blocks = visible.filter(a=>a.start<=dates.at(-1) && a.end>=dates[0]).map(a=>{
        const from = a.start<=dates[0]?1:dates.indexOf(a.start)+1
        const to = a.end>=dates.at(-1)?days:dates.indexOf(a.end)+1
        let lane = lanes.findIndex(last=>last<from)
        if(lane<0) lane=lanes.length
        lanes[lane]=to
        const label=esc(a.title+' · '+a.area+' · '+a.start+' – '+a.end)
        return btn('ycEdit',esc(a.title),'yc-block',a.id,
          'aria-label="'+label+'" title="'+label+'" style="background:'+activityColor(a.area)+
          ';grid-column:'+(offset+from+1)+' / span '+(to-from+1)+';grid-row:'+(lane+2)+'"')
      }).join('')
      const layout = weekly && lanes.length===1 ? ' yc-single' : weekly && lanes.length===2 ? ' yc-double' : ''
      return '<div class="yc-row yc-month'+(planning?' yc-planning':'')+layout+'"><strong style="grid-column:1 / span '+(offset+1)+'">'+month+'</strong>'+cells+blocks+'</div>'
    }).join('')
    const list = visible.map(a=>btn('ycEdit',
      '<i style="background:'+activityColor(a.area)+'"></i><span>'+esc(a.title)+'</span><small>'+
      areaLabel(a.area)+' · '+a.start+(a.end===a.start?'':' – '+a.end)+'</small>','yc-item',a.id)).join('')
    const date = today()>=begin && today()<=end ? today() : begin
    const unit = weekly?'cycle':'year'
    const toggle = '<div class="yc-mode" role="group" aria-label="Calendar view">'+
      btn('ycMode','12 Weeks','','weeks','aria-pressed="'+weekly+'"')+
      btn('ycMode','Year','','year','aria-pressed="'+!weekly+'"')+'</div>'
    return '<section class="yc'+(weekly?' yc-weeks':'')+'"><div class="yc-bar">'+toggle+
      btn('ycPrev','‹','','','aria-label="Previous '+unit+'" '+(begin<'1000-04-02'?'disabled':''))+
      '<strong>'+(weekly?cycleLabel(begin,cycleDays):year)+'</strong>'+
      btn('ycNext','›','','','aria-label="Next '+unit+'" '+(end>'9999-10-01'?'disabled':''))+
      btn('ycAdd','+ Add activity','yc-primary',date)+'</div>'+
      '<div class="yc-keys">'+key+
      '<span class="yc-planned">'+new Set(all.map(a=>a.area)).size+' of '+defaultAreas.length+' areas planned</span></div>'+
      (state.filterArea?'<p class="le-mini">Showing '+areaLabel(state.filterArea)+'. '+btn('ycFilter','Show all')+'</p>':'')+
      '<div class="yc-scroll">'+header+rows+'</div>'+list+'</section>'
  }

  function activityDialog(before,date) {
    const page=state
    const dialog=document.createElement('dialog')
    dialog.className='yc-editor'
    dialog.setAttribute('aria-labelledby','yc-title')
    const area=before?.area||state.filterArea
    dialog.innerHTML='<form><h2 id="yc-title">'+(before?'Edit':'Add')+' activity</h2>'+
      '<label>Activity<input name="activity" autofocus required maxlength="120" value="'+esc(before?.title||'')+'"></label>'+
      '<label>Life area<select required name="area"><option value="">Choose an area</option>'+
      defaultAreas.map(a=>'<option '+(a===area?'selected':'')+'>'+esc(a)+'</option>').join('')+'</select></label>'+
      '<label>Start<input type="date" name="start" required min="1000-01-01" max="9999-12-31" value="'+(before?.start||date)+'"></label>'+
      '<label>End (inclusive)<input type="date" name="end" required max="9999-12-31" value="'+(before?.end||date)+'"></label>'+
      '<div class="yc-bar">'+(before?'<button type="button" class="yc-delete">Delete</button>':'')+
      '<button type="button" class="yc-cancel">Cancel</button><button class="yc-primary">Save</button></div></form>'
    app.append(dialog)
    dialog.onclose=()=>dialog.remove()
    const form=dialog.querySelector('form')
    paintAreaSelect(form.elements.area)
    const {start,end,activity}=form.elements
    end.min=start.value
    start.onchange=()=>{
      if(end.value===end.min||end.value<start.value)end.value=start.value
      end.min=start.value
    }
    dialog.querySelector('.yc-cancel').onclick=()=>dialog.close()
    async function save(value){
      if(dialog.inert)return
      dialog.inert=true
      const ok=await savePlanEdit({type:'yearActivity',id:before?.id||value.id,before,value})
      dialog.inert=false
      if(!ok)return
      dialog.close()
      if(state!==page)return
      if(value){
        if(value.area!==state.filterArea)state.filterArea=''
        if(state.calendarMode==='weeks'){
          if(value.start>cycleDate(state.calendarStart,cycleDays-1)||value.end<state.calendarStart)
            state.calendarStart=calendarCycle(value.start)
        }else state.calendarStart=null
        if(value.start>state.calendarYear+'-12-31'||value.end<state.calendarYear+'-01-01')
          state.calendarYear=Number(value.start.slice(0,4))
      }
      const left=$('.yc-scroll')?.scrollLeft||0
      render(scroller.scrollTop)
      $('.yc-scroll').scrollLeft=left
      if(value) $('.yc-block[data-value="'+value.id+'"]')?.scrollIntoView?.({block:'nearest',inline:'nearest'})
    }
    if(before)dialog.querySelector('.yc-delete').onclick=event=>{
      if(event.target.textContent==='Confirm delete')return save(null)
      event.target.textContent='Confirm delete'
    }
    form.onsubmit=event=>{
      event.preventDefault()
      if(!activity.value.trim()){activity.value='';activity.reportValidity();return}
      save({...before,id:before?.id||planId('activity'),title:activity.value.trim(),
        area:form.elements.area.value,start:start.value,end:end.value})
    }
    dialog.showModal()
  }
  function dashboardTools(now) {
    const reviewing=state.view==='reviews'
    const sections=reviewing?[
      ['Review',[
        ['fwOpen','Daily Review','sun','fwEvening:'+now],
        ['weeklyReview','Weekly Review','calendar'],
        ['finalReview','12-Week Review','finishFlag'],
        ['year','Yearly Review','clock']]],
    ]:state.view==='dashboard'?[
      ['Planning',[
        ['yearCalendar','Calendar','calendar'],
        ['twelveWeekPlan','12-Week Plan','visionTarget'],
        ['weeklyScore','Weekly Plan','trend']]]
    ]:[
      [null,[
        ['vision','Life Vision','compass','statement'],
        ['values','My Core Values','heart','core'],['values','My Life Principles','star','rules'],
        ['lifeWeeks','Life in Weeks','weekDots'],
        ['drHome','Bucket List','bookmark']]]
    ]
    const steps=sections.map(([title,items])=>
      '<section class="lc-plan-group">'+(title?'<h2 class="lc-plan-heading">'+title+'</h2>':'')+
      items.map(([key,label,icon,value])=>
        btn(key,I(icon,20)+'<span>'+esc(label)+'</span>'+I('right',17),'lc-tool',value)).join('')+'</section>').join('')
    return '<div class="le-length lc-directory">'+steps+'</div>'
  }
  // Use the same commitment history as Goal Health. A shared commitment
  // needs one log lookup even when it supports several goals.
  function alignmentReview(now) {
    const records = plans(), logs = new Map(), items = []
    const rowsFor = record => {
      if (!logs.has(record)) logs.set(record,progress(record,now,false).logs)
      return logs.get(record)
    }
    const item = (action,id,title,reason) => btn(action,
      '<span class="lc-copy"><span>'+esc(title)+'</span><small>'+esc(reason)+'</small></span>'+I('arrow',15),
      'le-link',id)
    for (const id of goalIds()) {
      const goal = goals()[id]
      if (goal.status!=='Active') continue
      const {health,met,total} = supportInfo(id,rowsFor,records)
      if (!['No supporting commitments','Needs attention','At risk'].includes(health)) continue
      const reason = health==='No supporting commitments'?'No supporting commitments':
        !total?'No active commitments':'Met '+met+' of '+total+' recent targets'
      items.push(item('seeGoal',id,goal.title,'Goal · '+reason))
    }
    for (const [id,{plan}] of records) {
      if (!livePlan(plan,now)) continue
      const {ids,independent} = aligned(plan)
      if (!ids.length && !independent)
        items.push(item('seePlan',id,plan.title,'Commitment · Link to a goal or mark independent'))
    }
    if (!items.length) return ''
    const hint = items.length===1?'1 item needs attention':items.length+' items need attention'
    return disclosureRow('alignment','Goals & commitments','<div class="lc-links">'+items.join('')+'</div>',hint)
  }
  function reviewAnchor() {
    const now=today()
    return state.anchor || (state.year===now.slice(0,4)?now:
      stories.find(x=>!meta.has(x.id)&&x.period.startsWith(state.year))?.date || state.year+'-01-01')
  }
  // Keep a single readable yearly reflection compatible with earlier clients.
  const yearLabels=['Continue','Stop','Start']
  function yearParts(text){
    const parts=/^([\s\S]*?)\n\nLooking Ahead\n\nContinue\n([\s\S]*?)\n\nStop\n([\s\S]*?)\n\nStart\n([\s\S]*)$/.exec(text)
    return parts?parts.slice(1):[text,'','','']
  }
  const yearQuestions=[
    ['accomplished','What did I accomplish?'],
    ['learned','What did I learn?'],
    ['next','What will I do differently next year?']
  ]
  // Keep previous free-form writing separate from the three answers.
  function yearAnswers(note){
    const match=/^What did I accomplish\?\n([\s\S]*?)\n\nWhat did I learn\?\n([\s\S]*?)\n\nWhat will I do differently next year\?\n([\s\S]*?)(?:\n\nEarlier reflection\n([\s\S]*))?$/.exec(note)
    return match?[match[1],match[2],match[3],match[4]||'']:['','','',note]
  }
  function yearWriting(year){
    const [note]=yearParts(reflections[year]||'')
    const [accomplished,learned,next,earlier]=yearAnswers(note)
    const priorDraft=drafts['form:year:'+year]?.fields?.controls?.some(([name,value])=>name==='thoughts' && value)
    return `<form id="year-writing" class="le-form">
      ${reflectionFields('Yearly review questions',yearQuestions,{accomplished,learned,next})}
      <label ${earlier||priorDraft?'class="le-field"':'hidden'}>Earlier reflection
        <textarea name="thoughts" rows="3">
${esc(earlier)}</textarea></label>
      <small data-writing-status role="status"></small>
    </form>`
  }
  async function saveYear(year,form,commit){
    const fields=[...form.querySelectorAll('textarea')]
    const values=fields.map(el=>el.value)
    const answers=values.slice(0,3)
    const earlier=values[3], ahead=form.legacyAhead
    const note=answers.some(Boolean)
      ? yearQuestions.map(([,q],i)=>q+'\n'+answers[i]).join('\n\n')+(earlier?'\n\nEarlier reflection\n'+earlier:'')
      : earlier
    // Preserve the original suffix verbatim unless restoring a different older draft.
    const original=form.originalText||''
    const [oldNote,...savedAhead]=yearParts(original)
    const suffix=Journal.equal(savedAhead,ahead)?original.slice(oldNote.length):
      '\n\nLooking Ahead'+yearLabels.map((name,i)=>'\n\n'+name+'\n'+ahead[i]).join('')
    const text=note+suffix
    if(!Journal.equal(yearParts(text),[note,...ahead]) || !Journal.equal(yearAnswers(note),values.slice(0,4)))
      throw new Error('Ambiguous reflection headings')
    return commit(Journal.reflection(year,form.originalText,text))
  }
  function reviewYears(){
    if(!['year','reviewReflection'].includes(state.view))return years()
    return uniq([...years(),today().slice(0,4),...cycles().map(p=>cycleDate(p.start,42).slice(0,4)),
      ...Object.keys(reflections).filter(k=>/^\d{4}$/.test(k))]).sort().reverse()
  }
  function review() {
    state.asOf=today()
    const year=state.year
    cover(periodChooser('year',reviewYears(),year,x=>x+' in review','year'),'',true)
    const plans=cycles().filter(p=>cycleDate(p.start,42).startsWith(year))
      .map(p=>reviewGoals(p,1,12,true)).join('')
    const saved=stories.filter(x=>x.raw.reviewPeriod?.kind==='Yearly' && x.raw.reviewPeriod.start.startsWith(year))
    return `<div class="le-length le-review">
      ${plans||'<p class="le-mini">No goals or tactics recorded for '+esc(year)+'.</p>'}
      ${saved.map(x=>compact(x)).join('')}${reviewDrafts()}
      ${yearWriting(year)}
      ${state.view==='reviewReflection'?reviewGuide():''}
      <div id="year-alignment">${alignmentReview(state.asOf)}</div>
    </div>`
  }
  function compare() {
    const axis = state.axis ?? 'all'
    const set =
      axis === 'all'
        ? ordered()
        : axis.startsWith('t:')
          ? byTopic(axis.slice(2))
          : ordered().filter((x) => x.tags.includes(Number(axis.slice(2))))
    const options = [
      'all',
      ...uniq(
        ordered()
          .map((x) => x.topic)
          .filter(Boolean),
      ).map((t) => 't:' + t),
      ...orderAreas(areas.keys(), i=>areas[i]).map(i => 'a:' + i),
    ]
    const labelKey = (k) =>
      k === 'all'
        ? 'All memories'
        : k.startsWith('t:')
          ? 'Topic · ' + k.slice(2)
          : 'Area · ' + areas[+k.slice(2)]
    const ys = uniq(set.map((x) => x.date.slice(0, 4)))
    const first = state.first ?? (ys.includes(state.year) ? state.year : ys[0] || state.year)
    const second = state.second ?? ys.find((y) => y !== first) ?? years().find((y) => y !== first) ?? first
    const pair = [first, second]
      .map((y, i) => {
        const entries = set.filter((x) => x.period.startsWith(y))
        const story = (x) =>
          compact(x, !!displayNote(x)) +
          (x.lesson || x.next
            ? `<div class="le-reflect">${x.lesson ? label('What I learned') + '<p>' + esc(x.lesson) + '</p>' : ''}${x.next ? label('Next step') + '<p>' + esc(x.next) + '</p>' : ''}</div>`
            : '')
        return `<section class="le-block"><div class="le-split">${pick(i ? 'second' : 'first', years(), y, i ? 'Second year' : 'First year')}${label(memories(entries.length), true)}</div>${entries.length ? entries.map(story).join('') : `<p class="le-mini le-cue">No matching memories in ${esc(y)}.</p>`}</section>`
      })
      .join('')
    cover('Compare years', 'Follow a topic or life area over time')
    return `<div class="le-compare"><div class="le-split le-headrow"><h2>Then and now</h2>${pick('axis', options, axis, 'Topic or area', labelKey)}</div><div class="le-pair">${pair}</div></div>`
  }
  // Apple Journal exports the pin snapshot as a trailing HEIC without a photo pin.
  function mapResource(raw) {
    const pins = raw.appleJournalLocations
    const path = raw.appleResources?.at?.(-1)
    if (!raw.appleExportFile || !Array.isArray(pins) || !pins.some(p => p?.source === 'multiPinMap') ||
        !/^\.\.\/Resources\/[a-f0-9-]{36}\.heic$/i.test(path)) return null
    return pins.some(p => p?.source === 'photo' && String(p.file || '').split('/').pop().toLowerCase() === path.split('/').pop().toLowerCase()) ? null : path
  }

  function memoryPins(raw) {
    const imported = Array.isArray(raw.appleJournalLocations) ? raw.appleJournalLocations : []
    const pins = new Map()
    const selected = raw.journalPin?.placeName === raw.journalPlace ? raw.journalPin : null
    for (const p of [selected,...imported]) {
      const {latitude, longitude} = p || {}
      if (!Number.isFinite(latitude) || Math.abs(latitude)>90 ||
          !Number.isFinite(longitude) || Math.abs(longitude)>180) continue
      const key = latitude + ',' + longitude
      if (!pins.has(key) || p.source === 'multiPinMap')
        pins.set(key, {latitude, longitude, name:String(p.placeName || p.city || 'Location')})
    }
    return [...pins.values()]
  }

  function inlineMap(x) {
    const pins = memoryPins(x.raw)
    if (!pins.length || !window.webkit?.messageHandlers?.journal) return ''
    return (x.detail ? '' : '<p class="le-note">Location</p>') +
      `<div class="le-live-map" data-pins="${esc(JSON.stringify(pins))}"></div>
       <button type="button" class="le-ghost le-open-map">Open in Apple Maps ↗</button>
       <button type="button" class="le-ghost le-recenter">Recenter</button>`
  }

  let detachMap
  function mountMap(main) {
    const slot = main.querySelector('.le-live-map')
    detachMap?.(!slot)
    detachMap = null
    if (!slot) return
    const pins = JSON.parse(slot.dataset.pins)
    const send = args => native({op:'memoryMap', ...args}).catch(() => {})
    slot.nextElementSibling.onclick = () => send({open:true})
    let pending
    const recenter = main.querySelector('.le-recenter')
    if (recenter) recenter.onclick = () => positionMap(true)
    function layout() {
      pending = null
      positionMap(false)
    }
    function positionMap(recenter) {
      const r = slot.getBoundingClientRect(), s = scroller.getBoundingClientRect()
      send({pins, recenter, frame:[r.left,r.top,r.width,r.height,s.top,s.bottom]})
    }
    function queue() {
      if (!pending) pending = requestAnimationFrame(layout)
    }
    const observer = window.ResizeObserver && new ResizeObserver(queue)
    for (const el of [scroller,main,slot]) observer?.observe(el)
    scroller.addEventListener('scroll',queue)
    window.addEventListener('resize',queue)
    positionMap(true)
    detachMap = clear => {
      observer?.disconnect?.()
      scroller.removeEventListener('scroll',queue)
      window.removeEventListener('resize',queue)
      if (pending) cancelAnimationFrame(pending)
      if (clear) send({clear:true})
    }
  }

  function mediaGrid(raw, editing = false, timeline = false) {
    const place = raw.journalPlace ? '<p class="le-mini">⌖ '+esc(raw.journalPlace)+'</p>' : ''
    if (!window.webkit?.messageHandlers?.journal) return place
    const resources = [...(Array.isArray(raw.appleResources) ? raw.appleResources : []), ...(Array.isArray(raw.journalFiles) ? raw.journalFiles : []).map(name=>'../Resources/'+name)]
    if (!resources.length) return place
    const map = mapResource(raw)
    let position = 0
    const items = resources.map((path,index) => {
      if (path === map) return ''
      const match = /^\.\.\/Resources\/([a-f0-9-]{36}\.(jpeg|png|heic|gif|mov|mp4|m4a|mp3|wav))$/i.exec(path)
      if (!match) return ''
      const video = /^(mov|mp4)$/i.test(match[2])
      const audio = /^(m4a|mp3|wav)$/i.test(match[2])
      const label = (audio ? '♫ Audio ' : video ? '▶ Video ' : 'Photo ') + (++position)
      const preview = `<button type="button" data-media="${match[1]}"${index >= (raw.appleResources?.length ?? 0) ? ' data-journal-file' : ''} aria-label="${label}"><img hidden alt=""><span>${audio || video ? label : ''}</span></button>`
      const offset = raw.appleResources?.length ?? 0
      if (timeline && !browser && !video && !audio) {
        const field = index < offset ? 'appleResources' : 'journalFiles'
        const slot = index < offset ? index : index - offset
        return `<div class="le-timeline-photo">${preview}<button type="button" class="le-remove-photo" data-entry="${esc(raw.id)}" data-field="${field}" data-slot="${slot}" data-file="${match[1]}" title="Remove from entry" aria-label="Remove ${label} from entry">×</button></div>`
      }
      if (!editing || (index < offset && (video || audio))) return preview
      return `<div class="le-preview">${preview}<button type="button" class="le-unlink" data-index="${index}" aria-label="Remove ${label} from entry">×</button></div>`
    }).join('')
    const location = map && !memoryPins(raw).length ? `<div class="le-media le-map"><button type="button" data-media="${map.split('/').pop()}"><img hidden alt=""><span>Location map</span></button></div>` : ''
    return place + location + (items ? `<div class="le-media">${items}</div>` : '')
  }

  async function loadThumbnail(button, attempt = 0) {
    if (!button.isConnected || /\.(m4a|mp3|wav)$/i.test(button.dataset.media)) return
    try {
      const image = button.querySelector('img')

      image.src = 'data:image/jpeg;base64,' + await native({op:'mediaPreview', name:button.dataset.media})
      image.hidden = false
    } catch (error) {
      // The entry revision can arrive before its separate file upload.
      // Retry only linked journal media, never missing imported originals.
      if (button.hasAttribute('data-journal-file') && button.isConnected &&
          String(error).includes('missing') && attempt < 8)
        setTimeout(() => loadThumbnail(button, attempt + 1), 150 * 2 ** attempt)
    }
  }
  let mediaObserver
  function loadMedia(main) {
    mediaObserver?.disconnect()
    const buttons = main.querySelectorAll('.le-media button[data-media]')
    for (const button of buttons) {
      // Decode the arriving preview immediately, ahead of the lazy thumbnail queue.
      if (livePreview?.name === button.dataset.media) {
        const image = button.querySelector('img')
        image.src = 'data:image/jpeg;base64,' + livePreview.preview
        image.hidden = false
        image.decode?.().then(() => afterPhotoPaint(button,4)).catch(() => {})
      }
      button.onclick = async () => {
        try { await native({op:'mediaOpen', name:button.dataset.media}) }
        catch { button.querySelector('span').textContent = 'Not downloaded yet. Sync and try again.' }
      }
    }
    if (!buttons.length) return
    if (!window.IntersectionObserver) {
      buttons.forEach(button => loadThumbnail(button))
      return
    }
    let queue = Promise.resolve()
    mediaObserver = new IntersectionObserver((entries, observer) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        queue = queue.then(() => loadThumbnail(target))
      }
    }, { rootMargin: '400px 0px' })
    buttons.forEach(button => mediaObserver.observe(button))
  }

  // Saved notes share the Timeline surface. Decisions have a structured form.
  function timelineNote(x) {
    return !!x && !x.raw.decision
  }
  function inlineMemory() {
    if (state.timelineEdit) return timelineNote(get(state.ref))
    if (browser || state.view !== 'read') return false
    const x = get(state.ref)
    return x?.journal && !reviewKinds.includes(x.raw.reviewPeriod?.kind)
  }
  function detail() {
    const writing = inlineMemory() ? create() : ''
    const x = get(state.ref)
    const note = displayNote(x)
    cover(
      displayDate(x),
      meta.has(x.id) ? 'From the archive' : day(x.date) + ' · ' + orderAreas(x.tags.map((a) => areas[a])).join(' · '),
    )
    const editable = x.journal || !x.raw.decision
    const direct = field => editable ? ' data-direct="'+field+'" style="cursor:text"' : ''
    const content = writing ? '' : `${editable ? '<div class="le-entry-text" tabindex="0" role="group" aria-label="Edit entry text">' : ''}<div class="le-split le-detail-header">${tags(x, editable, true)}${editable ? '' : btn('edit', I('pen', 16) + 'Edit', 'le-ghost', x.id)}</div>${x.journal && !x.raw.title ? '' : `<h2${direct("title")}>${esc(x.title)}</h2>`}${note || editable ? `<p class="le-note"${direct("notes")}>${note ? prose(x, note) : ''}</p>` : ''}${editable ? '</div>' : ''}${x.detail ? `<p class="le-note">${esc(x.detail)}</p>` : ''}${inlineMap(x)}${mediaGrid(x.raw)}${entryFooter(x)}`
    const links = memoryLinks(x, editable)
    if (writing) return `<div class="le-length">${inlineStory(x, writing, links)}</div>`
    return `<div class="le-length le-detail${x.journal || x.raw.noteFormat ? ' le-prose' : ''}">${content}${links}</div>`
  }
  function memoryLinks(x, editable) {
    const more = byTopic(x.topic).filter((s) => s.id !== x.id)
    return `${decisionInfo(x)}${savedQuarter(x)}
      ${valueLinks('entry:'+x.id)}
      ${x.raw.focusDate?lifeFocus().savedPlan(x.raw):''}
      ${x.raw.focusDate?link('fwOpen','Evening alignment','fwAlign:'+x.raw.focusDate)+link('fwOpen','Revisit intentions · '+x.raw.focusDate,'fwTrack:'+x.raw.focusDate):''}
      <div class="le-row">${btn('growthMark',x.raw.growthMilestone?'Remove personal growth milestone':'Mark as personal growth milestone','le-ghost',x.id)}
      ${x.lesson.trim()?btn('growthLesson','Lesson application · '+esc(x.raw.lessonApplication?.status||'Recognized'),'le-ghost',x.id):''}</div>
 <div class="le-reflect"><div class="le-row le-rhead">${I('leaf')}What I learned</div><p>${esc(x.raw.focusDate && x.lesson ? bulletNotes(x.lesson) : x.lesson || 'What do you want to remember about this moment?')}</p>${x.next ? `<div class="le-row le-rhead">Next step</div><p>${esc(x.next)}</p>` : ''}${link('lesson', x.next || x.lesson ? 'Edit reflection' : 'Add reflection', x.id)}</div>
 ${
   x.topic && more.length
     ? `<div class="le-cue"><div class="le-split"><h3>More on ${esc(x.topic)}</h3>${link('topic', 'See all', x.topic)}</div>${more
         .slice(0, 2)
         .map((v) => compact(v))
         .join('')}</div>`
     : ''
 }
 ${connections(x)}
 ${editable ? '' : `<details id="le-history" class="le-cue" data-id="${esc(x.id)}"><summary>Entry history</summary>
 <p class="le-mini">Compare the original and up to 24 recent journal revisions. Restoring creates a new revision.</p><section></section></details>
 <details class="le-cue"><summary>Delete this entry</summary><p class="le-mini">Move to Recently deleted for 30 days, then keep in the archive. Restore from Journal sync.</p>${btn('trash', 'Move to Recently deleted', 'le-ghost', x.id)}</details>
 <details class="le-cue"><summary>Archive this memory</summary><p class="le-mini">This hides it across your journal. Restore it from Journal sync.</p>${btn('archive', 'Move to archive', 'le-ghost', x.id)}</details>`}`
  }
  const scopes = ['All', 'Content', 'Life Areas', 'Tag', 'Person', 'Year']
  let scope = 'All'
  let excluding = false
  const memoryFilters = new Map()
  const exclusions = []
  const groupLabels = {All: 'terms', Content: 'terms', Tag: 'tags', Person: 'people', 'Life Areas': 'life areas', Year: 'years'}
  const textScope = name => name === 'All' || name === 'Content'
  const multiple = name => Object.hasOwn(groupLabels, name)
  function pinnedIncludes(name) {
    return memoryFilters.get(name)?.items?.filter(item => item.pinned) || []
  }
  function searchValues(x, field, filters = memoryFilters) {
    // An exclusion checks the whole memory, even tags outside the included branch.
    const tag = filters?.get('Tag')
    const manual = x.journal && x.manualTags.length > 0
    // Manual areas apply to the entire journal, across all tag branches.
    if (manual && field === 'Life Areas') return x.manualTags.map(i => areas[i])
    const area = manual ? null : filters?.get('Life Areas')
    if (tag && field === 'Life Areas') {
      // Resolve these facets from matching tags, never from unrelated tags on the memory.
      const keys = searchValues(x, 'Tag', filters).filter(name => matchesValue(name, tag))
        .map(name => name.toLowerCase())
      return keys.map(key => tagAreas.get(key)).filter(Boolean)
    }
    switch (field) {
      case 'Content': return [x.title, x.note, x.detail, x.lesson, x.next]
      case 'Tag': return area ? x.filterTags.filter(name =>
        matchesValue(tagAreas.get(name.toLowerCase()), area)) : x.filterTags
      case 'Life Areas': return x.tags.map(i => areas[i])
      case 'Person': return x.people
      case 'Year': return [x.date.slice(0, 4)]
      default: return [x.title, x.note, x.detail, x.date, x.topic,
        ...x.filterTags.map(name => '#' + name), ...x.people, ...x.people.flatMap(formerNames),
        x.lesson, x.next, ...x.tags.map(a => areas[a])]
    }
  }
  function find() {
    cover('Search memories', '')
    const categories = scopes.map(name => btn('searchScope', name,
      scope === name ? 'le-go' : 'le-ghost', name, `aria-pressed="${scope === name}"`)).join('')
    const mode = `<div class="le-filters le-search-mode" role="group" aria-label="Filter mode">
      ${btn('searchMode', 'Include', '', 'include', `aria-pressed="${!excluding}"`)}
      ${btn('searchMode', 'Exclude', '', 'exclude', `aria-pressed="${excluding}"`)}
    </div>`
    return `<div class="le-length"><div class="le-form${scope === 'Tag' ? ' le-tag-search' : ''}">
      <div class="le-search-tools">
        <div class="le-search-row" role="group" aria-label="Search by">${categories}</div>
        ${explorer && (scope === 'Tag' || state.explore) ?
          btn('browseTags', state.explore ? 'Exit journal browsing' : 'Browse tag hierarchy', 'le-ghost', '',
            `aria-expanded="${!!state.explore}" aria-controls="le-found"`) : ''}
      </div>
      <div class="le-search-row" id="le-filters"></div>
      ${state.explore && scope === 'Tag' ? '' : `<div class="le-field">
        <div class="le-split"><label for="le-query">${scope === 'All' ? 'All fields' : scope === 'Tag' ? 'Find tags' : scope}</label>${mode}</div>
        <div class="le-search-input">
          <input type="search" id="le-query" autocomplete="off" placeholder="${scope === 'Year' ? 'YYYY' : excluding ? 'Type to exclude' : textScope(scope) ? 'Keyword or phrase' : scope === 'Tag' ? 'Search parent or child tags' : 'Search in English or Chinese'}" value="${esc(search)}">
          ${excluding ? btn('addExclusion', 'Add', 'le-ghost', '', 'aria-label="Add exclusion"') :
            textScope(scope) ? btn('addContent', 'Add', 'le-ghost', '', 'aria-label="Add keyword or phrase"') : ''}
        </div>
      </div>`}
      <div class="le-search-row" id="le-suggestions"></div>
      <div class="le-search-flags">
        <label class="le-inline"><input type="checkbox" id="le-only" ${flagged ? 'checked' : ''}>Bookmarked only</label>
        <label class="le-inline"><input type="checkbox" id="le-untagged-only" ${untaggedOnly ? 'checked' : ''}>Untagged only</label>
      </div>
      <div id="le-found" aria-live="polite"></div></div></div>`
  }
  function memoryResults() {
    const entries = ordered()
    const active = [...memoryFilters.values()]
    const selected = excluding ? [] : pinnedIncludes(scope)
    const current = excluding || multiple(scope) ? queryFilter(search) : memoryFilters.get(scope)
    const other = excluding ? active : active.filter(f => f.name !== scope)
    const negatives = excluding && current ? [...exclusions, current] : exclusions
    const browsingTags = state.explore && scope === 'Tag'
    if (excluding && !browsingTags) $('[data-do="addExclusion"]').disabled = !current
    const includes = active.flatMap(group => group.items || [group])
    if (!excluding && textScope(scope)) $('[data-do="addContent"]').disabled = !current
    $('#le-filters').innerHTML = active.map(group => {
      const {name, items, all} = group
      if (!items || items.length < 2) return ''
      if (name === 'Year') return '<span class="le-mini">Any selected year</span>'
      const what = groupLabels[name]
      const field = name === 'All' ? 'All fields' : name
      const caption = textScope(name) ? '<span class="le-mini">' + field + '</span>' : ''
      return caption + '<div class="le-filters le-search-mode" role="group" aria-label="Match ' + what + ' in ' + field + '">' +
        ['Any', 'All'].map((mode, i) => btn('matchIncludes', textScope(name) && !i ? 'Any term' : mode + ' ' + what, '', name + ':' + mode,
          `aria-pressed="${all === Boolean(i)}"`)).join('') + '</div>'
    }).join('') + includes.map(item => {
      const {name, text} = item
      const index = memoryFilters.get(name).items?.indexOf(item)
      return btn('removeFilter', esc((name === 'All' ? 'All fields' : name) + ': ' + text) + ' ×', 'le-ghost', index ? name + ':' + index : name,
        `aria-label="Remove ${name} filter ${esc(text)}"`)
    }).join('') +
      negatives.map(({name, text, exact}, index) => {
        const label = exact ? `${name}: ${text}` : `“${text}” in ${name === 'All' ? 'all fields' : name}`
        return btn('removeExclusion', 'Exclude ' + esc(label) + ' ×', 'le-ghost le-excluded', index,
          `aria-label="Remove exclusion for ${esc(label)}"`)
      }).join('') +
      (includes.length + negatives.length > 1 ? btn('clearFilters', 'Clear filters', 'le-ghost') : '')
    const choices = new Set()
    const suggest = !browsingTags && !textScope(scope) && !current?.exact
    // Related facets must not restrict suggestions to the already selected branch.
    const facets = new Map(other.map(f => [f.name, f]))
    const matches = entries.filter(x => {
      if (untaggedOnly && x.entryTags.length) return false
      if (flagged && !x.fav) return false
      const hidden = exclusions.some(f => matchesFilter(x, f, null))
      // Overlapping exclusions should not hide other tags from the picker.
      const pickingTag = excluding && scope === 'Tag'
      if (hidden && !pickingTag) return false
      // Offer exact choices before the live query can hide its own matches.
      if (suggest && other.every(f => matchesFilter(x, f, facets))) {
        for (const value of searchValues(x, scope, excluding ? null : facets)) {
          if (value && (!current || matchesValue(value, current)) &&
              !(pickingTag && exclusions.some(f => f.name === scope && f.exact && matchesValue(value, f))) &&
              !selected.some(item => matchesValue(value, item))) choices.add(value)
        }
      }
      if (hidden || !other.every(f => matchesFilter(x, f))) return false
      if (!excluding && multiple(scope)) {
        const group = memoryFilters.get(scope)
        return !group || matchesFilter(x, group)
      }
      if (!current) return true
      const matched = matchesFilter(x, current, excluding ? null : memoryFilters)
      return excluding ? !matched : matched
    })
    function suggestion(value) {
      const label = excluding ? `aria-label="Exclude ${esc(value)}"` : ''
      const name = esc(value)
      if (scope !== 'Life Areas') return btn('searchExact', name, 'le-ghost', value, label)
      const id = areas.indexOf(value)
      return btn('searchExact', areaIcon(id) + name, 'le-tag', value, `${label} style="${badgePaint(id)}"`)
    }
    const container = $('#le-suggestions')
    if (browsingTags) return matches
    if (scope !== 'Tag') {
      const options = scope === 'Life Areas' ? orderAreas(choices) : [...choices].sort().slice(0, 8)
      container.innerHTML = options.map(suggestion).join('')
      return matches
    }
    // Keep every path for shared children. Ancestors outside the current
    // choices provide context without reintroducing filtered-out buttons.
    const roots = new Map()
    for (const value of choices) {
      for (const path of hierarchy.paths(value)) {
        let branch = roots
        for (const name of path) {
          const key = name.toLowerCase()
          if (!branch.has(key)) branch.set(key, {name, children: new Map()})
          const node = branch.get(key)
          if (name === value) node.value = value
          branch = node.children
        }
      }
    }
    function tagList(branch) {
      if (!branch.size) return ''
      const nodes = [...branch.values()].sort((a,b) => a.name.localeCompare(b.name))
      return '<ul>' + nodes.map(({name, value, children}) =>
        `<li>${value ? suggestion(value) : '<span class="le-mini">' + esc(name) + '</span>'}${tagList(children)}</li>`
      ).join('') + '</ul>'
    }
    container.innerHTML = tagList(roots)
    return matches
  }
  function matchesValue(value, {term, exact, items, symptomAlias}) {
    if (items) return items.some(item => matchesValue(value, item))
    const text = (value || '').toLowerCase()
    return exact ? text === term : text.includes(term) || (symptomAlias === true && text === 'symptoms')
  }
  function matchesFilter(x, filter, filters = memoryFilters) {
    const values = searchValues(x, filter.name, filters)
    if (filter.all) return filter.items.every(item => values.some(value => matchesValue(value, item)))
    return values.some(value => matchesValue(value, filter))
  }
  function queryFilter(value, exact = false) {
    const text = ['All', 'Tag'].includes(scope) ? value.trim().replace(/^[#＃]+/, '').trim() : value.trim()
    if (!text) return null
    const term = text.toLowerCase()
    const filter = {name: scope, text, term, exact}
    if (excluding && scope === 'Tag' && !exact && term === 'sum') filter.symptomAlias = true
    return filter
  }
  function setFilter(value, pinned = false) {
    // Pinned text terms still match phrases anywhere within a field.
    const filter = queryFilter(value, pinned && !textScope(scope))
    if (multiple(scope)) {
      const items = pinnedIncludes(scope)
      if (filter && !items.some(item => item.term === filter.term && (pinned || textScope(scope))))
        items.push({...filter, pinned})
      if (items.length) memoryFilters.set(scope, {name: scope, items, all: memoryFilters.get(scope)?.all ?? (scope !== 'Year')})
      else memoryFilters.delete(scope)
      return
    }
    if (filter) memoryFilters.set(scope, filter)
    else memoryFilters.delete(scope)
  }
  function addExclusion(value, exact = false) {
    const filter = queryFilter(value, exact)
    if (filter && !exclusions.some(f => f.name === scope && f.term === filter.term && f.exact === exact))
      exclusions.push(filter)
    search = ''
  }
  function clearMemoryFilters() {
    untaggedOnly = false
    memoryFilters.clear()
    exclusions.length = 0
    excluding = false
    search = ''
  }
  function updateSearch(action, value) {
    switch (action) {
      case 'searchScope':
        if (excluding && scope !== value) addExclusion(search)
        if (state.explore && scope !== value) {
          state.explore.active = value === 'Tag' ? 0 : -1
          state.explore.query = ''
        }
        scope = value
        break
      case 'searchMode':
        if (excluding === (value === 'exclude')) break
        if (excluding) addExclusion(search)
        excluding = value === 'exclude'
        search = ''
        break
      case 'searchExact':
        if (excluding) addExclusion(value, true)
        else setFilter(value, true)
        break
      case 'addContent':
        setFilter(search, true)
        break
      case 'addExclusion':
        addExclusion(search)
        break
      case 'removeExclusion':
        if (Number(value) === exclusions.length) search = ''
        else exclusions.splice(Number(value), 1)
        break
      case 'matchIncludes': {
        const [name, mode] = value.split(':')
        memoryFilters.get(name).all = mode === 'All'
        break
      }
      case 'removeFilter': {
        const [name, index] = value.split(':')
        const group = memoryFilters.get(name)
        if (group.items?.length > 1) {
          group.items.splice(Number(index || 0), 1)
        } else memoryFilters.delete(name)
        break
      }
      case 'clearFilters':
        state.explore = null
        clearMemoryFilters()
        break
    }
    if (!excluding) {
      const group = memoryFilters.get(scope)
      search = group?.items?.find(item => !item.pinned)?.text || group?.text || ''
    }
    state.limit = 5
    render()
    if (['searchScope', 'searchMode', 'addExclusion', 'addContent'].includes(action)) $('#le-query')?.select()
  }
  function results() {
    const list = memoryResults()
    if (state.explore) {
      $('#le-found').innerHTML = explorer.show(state.explore, list, areas)
      return
    }
    $('#le-found').innerHTML =
      label(memories(list.length), true) +
      list.slice(0, state.limit || 5).map(x => compact(x)).join('') +
      (list.length > (state.limit || 5) ? `<div class="le-more">${link('more', 'Show more')}</div>` : '')
  }
  const healthSession={generation:0,records:null,work:null,busy:false,clear(){
    const wasOpen=this.records!==null
    this.generation++
    this.names=null
    this.catalog=false
    this.feed=null
    this.records=null
    this.work=null
    if(wasOpen)native({op:'localHealth',mode:'close'}).catch(()=>{})
  }}
  function health(){
    return window.LifeHealth({rhythmSources,reviewPeriod,duration,state,current:()=>state,session:healthSession,native,now:today(),esc,btn,cover,change,undo,render,notify,stories,data:replica.view.data,wellLabels})
  }
  function lockHealth(){
    if(state.view==='haEditor')undo()
    healthSession.clear()
    if(state.view==='haSection')render()
  }
  const healthPage=()=>health().page()
  const financePrivacy={open:false}
  function freedom(){
    return window.LifeFreedom({stories,reviewPeriod,state,getState:()=>state,data:replica.view.data,now:today(),planId,esc,btn,link,cover,native,
      drafts,persistDrafts,change,undo,render,savePlanEdit,notify,timeBusy,timeSnapshot,timeStats,timeFailure,duration,privacy:financePrivacy})
  }
  function lockFinance(){
    if(!financePrivacy.open)return
    financePrivacy.open=false
    if(state.view==='fiEditor')undo()
    if(state.view.startsWith('fi'))render()
  }
  const financePage=()=>freedom().page()
  function experiments(){
    return window.LifeExperiments({reviewPeriod,adjacentReview,state,getState:()=>state,data:replica.view.data,stories,areas,now:today(),
      planningSources:rhythmSources,planId,esc,btn,link,cover,drafts,persistDrafts,change,undo,render,savePlanEdit,notify,
      browser,timeSnapshot,timeStats,timeBusy,timeFailure,duration})
  }
  const experimentPage=()=>experiments().page()
  function dreams(){
    return window.LifeDreams({planningSources:rhythmSources,browser,state,getState:()=>state,data:replica.view.data,stories,people:people(),areas,
      now:today(),planId,esc,btn,link,cover,mediaGrid,mapResource,drafts,persistDrafts,change,undo,render,savePlanEdit,notify})
  }
  const dreamPage=()=>dreams().page()
  function bookshelf() {
    return window.LifeBookshelf({state,getState:()=>state,data:replica.view.data,stories,mediaGrid,mapResource,scroller,
      now:today(),esc,btn,link,cover,planId,drafts,persistDrafts,change,undo,render,savePlanEdit,notify})
  }
  const bookPage=()=>bookshelf().page()
  function legacy() {
    return window.LifeLegacy({learningAreas:orderAreas([...new Set([...defaultAreas,...areas])].filter(a=>a&&a!=='Apple Journal')),state,getState:()=>state,data:replica.view.data,stories,people:people(),mediaGrid,
      reviewPeriod,adjacentReview,rhythms,rhythmSources,native,duration,sources:()=>lifeValues().sources,now:today(),esc,btn,link,I,cover,planId,drafts,draftsReadable,persistDrafts,
      change,undo,render,savePlanEdit,notify})
  }
  const legacyPage=()=>legacy().page()
  function relationships() {
    return window.LifeRelationships({journalPerson,state,getState:()=>state,data:replica.view.data,stories,people:people(),byPerson,
      sources:()=>lifeValues().sources,now:today(),esc,btn,link,I,cover,planId,drafts,persistDrafts,
      change,undo,render,savePlanEdit,notify})
  }
  const relationshipPage=()=>relationships().page()
  function lifeValues() {
    return window.LifeValues({state,getState:()=>state,data:replica.view.data,stories,areas,plans:plans(),goals:goals(),
      livePlan,reviewPeriod,now:today(),esc,btn,link,I,cover,planId,drafts,draftsReadable,persistDrafts,
      change,undo,render,savePlanEdit,notify})
  }
  // Resolve reverse links from their owners. A checklist step and a direct
  // reference to the same dream produce a single link, with no mirror writes.
  function workIndex() {
    const data=replica.view.data, index=new Map()
    function add(key,action,title,id){
      if(!index.has(key))index.set(key,new Map())
      index.get(key).set(action+':'+id,link(action,title,id))
    }
    for(const [id,g] of Object.entries(goals()))
      for(const memory of g.linkedIds||[])add('entry:'+memory,'seeGoal',(id==='vision'?'Vision':'Goal')+' · '+g.title,id)
    for(const [id,{plan}] of plans())
      for(const memory of plan.linkedIds)add('entry:'+memory,'seePlan','Commitment · '+plan.title,id)
    for(const d of Object.values(data.dreams||{})){
      const dream=key=>add(key,'drDetail','Dream · '+d.title,d.id)
      dream('entry:memory-'+d.id)
      for(const ref of d.refs){
        if(ref.startsWith('g:'))dream('goal:'+ref.slice(2))
        else if(ref.startsWith('m:'))dream('entry:'+ref.slice(2))
        else if(ref.startsWith('p:'))dream('person:'+PeopleMerge.normalize(data,ref.slice(2)))
        else if(ref.startsWith('plan:'))dream(ref)
      }
      for(const t of d.checklist||[])if(t.ref?.startsWith('goal:')||t.ref?.startsWith('plan:'))dream(t.ref)
    }
    for(const r of Object.values(data.relationships||{}))if(r.kind==='shared'){
      const name=PeopleMerge.normalize(data,r.person)
      const shared=key=>add(key,'rcNotice','Shared · '+[name,r.title||r.date].filter(Boolean).join(' · '),r.id)
      shared('entry:'+(r.memory||'memory-'+r.id))
      shared('person:'+name)
      for(const ref of r.refs||[])if(ref.startsWith('goal:')||ref.startsWith('plan:')||ref.startsWith('item:'))shared(ref)
    }
    // Explicit Joy links are already provided by LifeLegacy.related().
    for(const r of Object.values(data.lifeStory||{}))if(r.kind==='joyPlan'&&!r.refs.includes('entry:memory-'+r.id))
      add('entry:memory-'+r.id,'lsOpen','Life story · '+r.title,r.id)
    return index
  }
  let relatedValues,relatedWork
  const workLinks=key=>[...((relatedWork??=workIndex()).get(key)?.values()||[])].join('')
  const valueLinks=key=>(relatedValues??=lifeValues()).related(key)+legacy().related(key)+workLinks(key)
  const valuesPage=()=>lifeValues().page()
  const failedIntentions=new WeakSet()
  let intentionTimer
  function scheduleIntentions(key,pending){
    clearTimeout(intentionTimer)
    intentionTimer=setTimeout(async()=>{
      intentionTimer=null
      if(state.view!=='today'||key!=='focus:fwDay:'+(state.intentionsDate||state.asOf||today())||
         drafts[key]!==pending||!$('#fw-form'))return
      if(saving)return scheduleIntentions(key,pending)
      const input=document.activeElement
      const editing=input?.closest('#fw-form')&&input.name
      const caret=editing&&input.selectionStart
      const offset=scroller.scrollTop
      await run('fwSave')
      if(state.view!=='today')return
      const next=editing&&$('#fw-form')?.elements.namedItem(editing)
      if(next&&next!==input&&input.value.trim()===next.value){
        next.value=input.value
        next.focus({preventScroll:true})
        if(caret!=null)next.setSelectionRange(caret,caret)
        scroller.scrollTop=offset
      }
    },800)
  }
  function lifeFocus() {
    return window.LifeFocus({areaAccent,goalAccent,reviewGoals,cycles,activeCycle,cycleWeek,compassLinks,disclosureRow,fromToday:history.at(-1)?.view==='today',showIdeal:d=>{change('rhIdeal');state.rhDate=d;render()},defaultAreas,timeSnapshot,timeStats,timeBusy,timeFailure,duration,connections:valueLinks,state,now:today(),data:replica.view.data,stories,areas,plans:plans(),goals:goals(),goalIds:goalIds(),
      meta,reviewPeriod,adjacentReview,quarterPlan,quarterRate,progress,planId,esc,btn,link,I,cover,longdate,compact,
      drafts,draftsReadable,persistDrafts,run,scheduleIntentions,failedIntentions,change,undo,
      // Inline intention updates stay on Today. Opening a different page starts at the top.
      render:()=>render(state.view==='today'?scroller.scrollTop:0),savePlanEdit,notify})
  }
  const focusPage=()=>lifeFocus().page()
  function lifeDashboard() {
    state.asOf = today()
    if(['foundation','dashboard','reviews'].includes(state.view)){
      cover(primaryTabs[state.view],longdate(state.asOf))
      return dashboardTools(state.asOf)
    }
    return window.LifeCompassDashboard({
      state,now:state.asOf,stories,reflections,goals:goals(),records:plans(),settings:replica.view.data.dashboardSettings||{},
      esc,btn,link,I,cover,num,longdate,meta,reviewPeriod,adjacentReview,reviewKinds,reviewKey,drafts,
      progress,livePlan,consistency,supportInfo,milestoneLines,goalIds,quarterRate,quarterPlanView,
    })
  }
  function growthView() {
    state.asOf=today()
    return PersonalGrowth.render({state,data:replica.view.data,now:state.asOf,stories,areas,defaultAreas,meta,
      plans:plans(),goals:goals(),goalIds:goalIds(),goalAt,alignmentAt,progress,reviewPeriod,esc,btn,link,I,cover,compact})
  }
  function readApplication() {
    const form=$('#pg-lesson')
    const values=new FormData(form)
    const shown=new Set([...form.querySelectorAll('[name=evidence]')].map(el=>el.value))
    const retained=state.application.evidence.filter(key=>!shown.has(key))
    return {status:values.get('status'),theme:values.get('theme'),note:values.get('note'),evidence:[...values.getAll('evidence'),...retained]}
  }
  const explorer = typeof createTagExplorer === 'function' && createTagExplorer({
    tagPaths: name => hierarchy.paths(name),
    btn, esc, compact, pageIcon,
    resultPeople: (x, selected) => peerRow(x, false, selected),
    resultPaths: (x, selected) => cardPaths(x, sortedAreaIds(x.tags), selected),
    relationshipsFor: name => explorerLabels.get(name) || [],
    areaBadge(name) {
      const id = areas.indexOf(name)
      return `<span class="le-tag" style="${badgePaint(id)}">${areaIcon(id)}${esc(name)}</span>`
    }
  })
  let tagManager
  const manager = () => tagManager ??= createTagManager({areaIcon,badgePaint,reviewEntry,timelineTags,areas,replica,btn,esc,cover,render,notify,main})
  const renderers = {
    yearCalendar,twelveWeekPlan,weeklyScore,weeklyReview:weeklyScore,finalReview:weeklyScore,
    lifeAssessment:compassPage,lifePlan:compassPage,
    tagManager: () => manager().show(),
    bkPrivacy:()=>bookshelf().printBook().page(),bkLayout:()=>bookshelf().printBook().page(),bkConfirm:()=>bookshelf().printBook().page(),
    bkAnnual:bookPage,bookshelf:bookPage,bkBuilder:bookPage,bkReader:bookPage,
    lsLearning:legacyPage,lsJoy:legacyPage,lsFuture:legacyPage,lsExample:legacyPage,legacy:legacyPage,lsSection:legacyPage,lsDetail:legacyPage,lsEditor:legacyPage,
    relationships:directory,rcSection:relationshipPage,rcEditor:relationshipPage,
    values:valuesPage,pvRecord:valuesPage,pvSection:valuesPage,pvEditor:valuesPage,
    fwPage:focusPage,fwOrdinary:focusPage,fwPatterns:focusPage,fwAlign:focusPage,fwHome:focusPage,fwDay:focusPage,fwWeek:focusPage,fwTrack:focusPage,fwEvening:focusPage,
    growth:growthView, growthSection:growthView, growthLesson:growthView,
    haHome:healthPage,haSecurity:healthPage,haSection:healthPage,haExample:healthPage,haEditor:healthPage,
    fiHome:financePage,fiSection:financePage,fiEditor:financePage,fiSample:financePage,fiConsent:financePage,fiSecurity:financePage,
    xpTransform:experimentPage,xpBoard:experimentPage,xpStats:experimentPage,xpWorks:experimentPage,xpHabits:experimentPage,xpPath:experimentPage,xpRecord:experimentPage,xpObservation:experimentPage,
    xpHome:experimentPage,xpCompare:experimentPage,xpJournal:experimentPage,xpDetail:experimentPage,xpEditor:experimentPage,xpReview:experimentPage,
    drPrepare:dreamPage,drFulfilled:dreamPage,drBoard:dreamPage,drPreview:dreamPage,drMap:dreamPage,drShared:dreamPage,drFamily:dreamPage,drPlace:dreamPage,drHome:dreamPage,drAges:dreamPage,drTimeline:dreamPage,drDetail:dreamPage,drEditor:dreamPage,
    rhIdeal:rhythmIdeal,rhWeek:rhythmWeekPage,rhReview:rhythmReview,rhEditor:rhythmEditor,
    today: weeklyScore, foundation: lifeDashboard, dashboard: lifeDashboard, reviews: lifeDashboard, dashSection: lifeDashboard,
    sync: syncView,
    edit: create,
    timeline, lifeWeeks,
    areas: areaView,
    people: directory,
    merge: mergePeople,
    strategies:planningStep, actionPlan:planningStep, reviewReflection:review, vision, goalEditor, commitments: commitmentsView, adjustment, planEditor, planLog: planEditor,
    patterns: patternsView, ttHome:timeReport,ttMap:timeEditor,ttPlan:timeEditor,wbWellbeing:wellbeingView,wbMeaning:meaningfulView,wbEditor:wellEditor,balanceArea: balanceAreaView,
    insights:insightsView, lessons:center, decisions:center,
    year: review,
    guide,
    compare,
    person: filtered,
    untagged() {
      const all = untagged()
      const area = state.reviewArea || ''
      const list = area ? all.filter(x => x.tags.includes(areas.indexOf(area))) : all
      const counts = new Map()
      for (const x of all) for (const i of x.tags) counts.set(areas[i], (counts.get(areas[i]) || 0) + 1)
      const filter = `<div class="le-field" role="group" aria-label="Life area">Life area
        <div class="le-cats" id="le-review-area">
          ${btn('urArea', 'All life areas (' + all.length + ')', 'le-tag', '', `aria-pressed="${!area}"`)}
          ${orderAreas(areas).map(name => {
            const id = areas.indexOf(name)
            return btn('urArea', areaIcon(id) + esc(name) + ' (' + (counts.get(name) || 0) + ')',
              'le-tag', name, `aria-pressed="${area === name}" style="${badgePaint(id)}"`)
          }).join('')}
        </div></div>`
      return manager().review(stories,all,list,filter)
    },
    entryTag() {
      const list = ordered().filter(x => x.filterTags.some(name => name.toLowerCase() === state.ref.toLowerCase()))
      cover('#' + state.ref, memories(list.length))
      return '<div class="le-length">' + list.map(x => compact(x, true)).join('') + '</div>'
    },
    topic: filtered,
    area: filtered,
    read: detail,
    entryHistory: () => {
      const item = get(state.ref)
      cover(item.title, displayDate(item))
      return `<div class="le-length" id="le-history" data-id="${esc(item.id)}"><p class="le-mini">Compare the original and up to 24 recent journal revisions. Restoring creates a new revision.</p><section></section></div>`
    },
    lesson: refForm,
    reflect: refForm,
    new: create,
    search: find,
  }
  let lastPaint = '',
    theme = matchMedia('(prefers-color-scheme: dark)')
  function positionBackButton() {
    const leading = $('.le-leading')
    const back = leading.querySelector('[data-do=back]') || heading.querySelector(':scope > .le-header-link[data-do=back]')
    if (!back || back.textContent.trim() === 'Cancel') return
    // Some pages hide the cover at specific widths. Keep navigation accessible there.
    const target = getComputedStyle($('#le-cover')).display === 'none' ? leading : heading
    if (back.parentElement !== target) target.prepend(back)
  }
  function landscape() {
    const banner = $('#le-cover canvas')
    const m = Number(state.period.slice(5, 7)),
      season =
        state.tab === 'timeline'
          ? m === 12 || m <= 2
            ? 'winter'
            : m <= 5
              ? 'spring'
              : m <= 8
                ? 'summer'
                : 'fall'
          : 'fall'
    const key = [
      banner.clientWidth,
      banner.clientHeight,
      season,
      theme.matches,
      getComputedStyle(app).colorScheme,
    ].join('-')
    if (key !== lastPaint && banner.clientWidth) {
      paint(banner, season)
      lastPaint = key
    }
    const thumb = $('canvas[data-art]')
    if (thumb && thumb.clientWidth) paint(thumb, thumb.dataset.art, true)
  }
  const tabIcons = { today:'sun', foundation:'mountain', assessment:'checklist', dashboard:'calendar', reviews:'clock', timeline:'journal', people:'people', areas:'grid' }
  // Match the 1962 × 900 banner. Layer the left rim and two wedges
  // in front of the raised hand and draw the curled fingers over the rim.
  function wheelIcons() {
    const foreground = `
      <path fill="#ffe9aa" d="M571 530A419 419 0 0 1 573 350L610 359V521Z"/>
      <path fill="#ec6a27" d="M601 342A394 394 0 0 0 601 546L841 482V406Z"/>
      <path fill="#137296" d="M601 342A394 394 0 0 1 703 165L878 341L841 407Z"/>
      <defs>
        <radialGradient id="leather" cx=".65" cy=".24" r=".78">
          <stop stop-color="#575459"/><stop offset=".44" stop-color="#302e33"/>
          <stop offset="1" stop-color="#100f13"/>
        </radialGradient>
      </defs>
      <g fill="url(#leather)">
        <path d="M525 478Q542 450 548 425C552 405 573 398 587 413L600 468Q578 479 562 506Z"/>
        <path d="M552 425C550 403 575 387 601 391C632 395 635 426 608 425L570 430Z"/>
        <path d="M550 440C554 416 592 413 614 420C638 429 629 455 607 452L562 460Z"/>
        <path d="M552 461C562 443 597 441 610 449C626 460 617 479 597 476Q568 475 562 485Z"/>
        <path d="M521 478Q525 466 535 466L571 494Q576 504 563 510Z"/>
      </g>
      <path fill="#278348" d="M1273 452H1367V548L1273 523Z"/>
      <path fill="#db8633" d="M1273 522L1361 546L1355 571H1273Z"/>
      <g fill="url(#leather)" transform="rotate(9 1380 513)">
        <path d="M1416 483Q1396 459 1365 464L1358 548Q1391 547 1414 538Z"/>
        <path d="M1406 493C1402 461 1375 450 1340 455C1312 459 1313 489 1340 489L1384 492Z"/>
        <path d="M1406 513C1403 486 1376 480 1338 484C1308 488 1311 517 1335 519L1384 522Z"/>
        <path d="M1407 531C1399 513 1363 509 1337 514C1315 520 1319 543 1341 545Q1386 552 1407 531Z"/>
        <path d="M1400 482Q1409 473 1418 481Q1426 508 1417 538Q1406 546 1397 536Q1406 504 1400 482Z"/>
      </g>
      <path d="M566 309Q577 268 601 233M553 290Q561 264 574 243"
        fill="none" stroke="#865536" stroke-width="7" stroke-linecap="round"/>`
    const slots = [
      [981,145,'087796'], [1129,184,'b73755'], [1238,291,'614d9d'],
      [1240,435,'278348','M1235 390H1313V455L1301 464L1281 478H1235Z'],
      [1238,585,'db8633'], [1129,701,'155982'], [981,741,'d53a48'],
      [833,698,'138e89'], [724,584,'794889'],
      [684,444], [724,296], [833,182,'149f80'],
    ]
    const icons = defaultAreas.map((name, i) => {
      const [x, y, color, outline] = slots[i]
      // Mask printed symbols on the remaining wedges.
      const mask = outline || `M${x - 49} ${y - 49}h98v98h-98Z`
      const cover = color ? `<path fill="#${color}" d="${mask}"/>` : ''
      const [, ...art] = areaArt.get(name)
      const icon = areaSymbol(['#fff', ...art], 76)
      return `${cover}<g transform="translate(${x - 38} ${y - 38})">${icon}</g>`
    })
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1962 900">${foreground}${icons.join('')}</svg>`
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  }
  function phoneChrome(v) {
    const editor = ['new', 'lesson', 'reflect', 'edit'].includes(v)
    const tagList = v === 'tagManager' && manager().browsing()
    const assessmentRoot = v==='lifeAssessment' && state.tab==='assessment' && !history.length
    const child = (!tagList && !assessmentRoot && !Object.hasOwn(navs, v)) || (v==='people' && history.at(-1)?.view==='dashboard')
    app.dataset.view = v
    if (v === 'areas' && !app.style.getPropertyValue('--wheel-icons'))
      app.style.setProperty('--wheel-icons', wheelIcons())
    app.toggleAttribute('data-child', child)
    app.toggleAttribute('data-edit', editor)
    $('nav:not(.lp-body nav)').innerHTML = Object.entries(primaryTabs).map(([id,name]) =>
      btn(id, I(tabIcons[id], narrow.matches ? 23 : 18) + esc(name), '', '', !tagList && state.tab === id ? 'aria-current="page"' : '')
    ).join('')
    const title = {
      lifeAssessment:'Life Assessment',lifePlan:'My priorities',
      edit: get(state.ref)?.journal ? 'Edit journal entry' : 'Edit event',
      merge: state.rename ? 'Edit Person' : 'Merge people',
      bkPrivacy:'Book privacy',bkLayout:'Print layouts',bkConfirm:state.archive?'Archive review':'PDF review',
      bkAnnual:'Annual yearbook',bkBuilder:'Book Builder',bkReader:'Reading Mode',
      lsExample:'Fictional example',lsSection:'My Life Story',lsDetail:'My Life Story',lsEditor:'My Life Story',
      rcSection:'Relationships',rcEditor:'Relationships',pvRecord:'Values & Principles',pvSection:'Values & Principles',pvEditor:state.ref==='principle-mission'?'Mission':'Values & Principles',
      fwPage:'My Day in One Page',fwOrdinary:'Ordinary Days Worth Remembering',fwPatterns:'Daily Patterns & Discoveries',fwAlign:'Evening alignment',fwHome:'Day & week',fwWeek:'Weekly focus',fwDay:'Daily intentions',fwEvening:'Daily reflection',fwTrack:'Follow-through',
      ...stepTitles, yearCalendar:'', twelveWeekPlan:'', people:'People', dashboard:'Planning', sync: 'Journal sync', dashSection:'Planning', growthSection:'Personal Growth', growthLesson:'Personal Growth',
      new: state.seed?.reviewPeriod ? state.seed.reviewPeriod.kind + ' review' : state.ref === 'journal' ? 'Write in Journal' : 'New event',
      lesson: 'Reflection',
      reflect: 'Reflection',
      person: 'People',
      read: 'Memory', entryHistory: 'Entry history',
      tagManager: tagManager?.cleaning() ? 'Tag Cleanup' : 'Tag Manager', untagged: 'Untagged Review', entryTag: 'Tag',
      topic: 'Topic',
      area: 'Life areas',
      year:'Yearly Review',compare: 'Year in review',
      goalEditor:'Goals', adjustment:'Commitment review', planEditor: state.original ? 'Edit commitment' : 'New commitment', planLog:'Log completion',
      ...centers, haHome:'Healthy aging',haEditor:'Private entry',haSection:'Healthy aging',haExample:'Example',haSecurity:'Health lock', fiHome:'Financial Freedom', fiSection:'Financial Freedom',fiSample:'Example',fiConsent:'Privacy',fiEditor:'Private entry',fiSecurity:'Device lock', xpTransform:'Transformation review',xpBoard:'Learning About Myself',xpStats:'Learning About Myself', xpWorks:'Discoveries',xpHabits:'Practices',xpPath:'Transformation',xpRecord:'My experience',xpObservation:'Observation',xpCompare:'Comparison',xpJournal:'Observations',xpDetail:'Experiment',xpReview:'Reflection',xpEditor:'Experiment', drPrepare:'Prepare',drFulfilled:'Reflect',drBoard:'Dreams & Adventures',drPreview:'Memory preview', drMap:'Adventure map',drPlace:'Destination',drShared:'Shared Dreams',drFamily:'Family Adventures', drDetail:'Dream', drEditor:state.simpleWish?'My Bucket List':'My dream', rhEditor:'Life rhythm', ttMap:'Map categories',ttPlan:'Plan hours', wbEditor:'Reflection', balanceArea: 'Life area', guide: 'Guided reflection',
      search: flagged ? 'Bookmarks' : 'Search',
    }
    $('.le-navtitle').textContent = v==='vision' && (visionSteps[state.ref]||goalLabels[state.ref]) ? visionSteps[state.ref]||goalLabels[state.ref] : title[v] || ''
    heading.querySelector(':scope > .le-header-link[data-do=back]')?.remove()
    $('.le-leading').innerHTML = child
      ? btn('back', isJournalEditor() || state.direct || ['lesson','reflect'].includes(v) ? 'Back' : editor ? 'Cancel' : I('left', 22) + 'Back', 'le-header-link')
      : ''
    const shortcuts = iconBtn('areas', tabIcons.areas, navs.areas, '', 20, 'le-icon',
        'title="Life Areas"' + (!tagList && state.tab === 'areas' ? ' aria-current="page"' : '')) +
      (!browser ? btn('tagManager', pageIcon('tags', 20), 'le-icon', '', 'aria-label="Tags" title="Tags"' +
        (tagList ? ' aria-current="page"' : '')) : '') +
      iconBtn('people','people','People','',20) +
      iconBtn('sync', 'sync', navs.sync, '', 20, 'le-icon', v === 'sync' ? 'aria-current="page"' : '') +
      iconBtn('compose','plus','New entry','',22,'le-add','title="New entry"') +
      iconBtn('search', 'search', 'Search journal', '', 22)
    const nav = $('nav:not(.lp-body nav)')
    const header = $('.le-top')
    const tools = $('.le-tools')
    if (narrow.matches) app.insertBefore(nav, $('.le-safe'))
    else header.insertBefore(nav, tools)
    header.querySelector('.le-global')?.remove()
    // Keep navigation separate from the writing toolbar and its save controls.
    const writing = editor || inlineMemory() || (v === 'read' && get(state.ref)?.journal)
    if (!narrow.matches && writing) {
      const row = document.createElement('div')
      row.className = 'le-global'
      row.innerHTML = '<div class="le-tools">'+shortcuts+'</div>'
      row.prepend(nav)
      header.append(row)
    }
    tools.innerHTML = editor
      ? (v === 'edit' && isJournalEditor() ? btn('askDelete', 'Delete', 'le-header-link le-delete') : '') +
        btn('save', isJournalEditor() || ['lesson','reflect'].includes(v) ? 'Done' : v === 'new' ? 'Add' : 'Save', 'le-header-link le-header-save')
      : !narrow.matches ? (writing ? '' : shortcuts)
      : v === 'search' || v === 'merge' ? ''
      : child ? iconBtn('search', 'search', 'Search journal', '', 21) : shortcuts
    if (v === 'lifeWeeks' && !weekData()?.birth) {
      $('.le-tools').insertAdjacentHTML('beforeend', btn('weekEdit', 'Set birthday', 'le-go', 'birth'))
    }
  }
  function change(view, ref = '', tab = state.tab, {confirmDelete = false, reveal = false} = {}) {
    delete state.joyReport
    delete state.businessReport
    if(state.view==='haEditor')undo()
    if(view!=='haEditor'&&(healthSession.records||healthSession.feed||healthSession.catalog))healthSession.clear()
    if(!view.startsWith('fi'))financePrivacy.open=false
    if(state.view==='fiEditor')undo()
    if (history.length > 16) history.shift()
    history.push({ ...state, offset: scroller.scrollTop })
    const item = !browser && !confirmDelete && view === 'read' && get(ref)
    // Keep structured review and event details available from their own workflows.
    // Search results always reveal the editable row, including year-only imports.
    if (timelineNote(item) && (reveal || state.view === 'search' || /^sheet-import-\d+$/.test(ref) ||
        item.journal && !item.raw.focusDate && !reviewKinds.includes(item.raw.reviewPeriod?.kind) && !meta.has(ref))) {
      state = {view:'timeline', tab:'timeline', ref:'', period:item.period, year:item.period.slice(0,4),
        flash:state.flash, revealEntry:ref, returnEntry:state.view === 'timeline' ? '' : ref}
      return
    }
    state = { view, ref, tab, period: state.period, year: state.year, flash: state.flash }
  }
  function undo() {
    if(healthSession.records||healthSession.feed||healthSession.catalog)healthSession.clear()
    if(state.view.startsWith('fi'))financePrivacy.open=false
    if (!history.length && state.tab==='assessment') return home('today')
    state = history.pop() || {
      view: state.tab,
      tab: state.tab,
      period: state.period,
      year: state.year,
      flash: state.flash,
      ref: '',
    }
  }
  function home(tab) {
    if(healthSession.records||healthSession.feed||healthSession.catalog)healthSession.clear()
    financePrivacy.open=false
    if (state.view === 'timeline' && tab !== 'timeline') state.year = state.period.slice(0, 4)
    if (tab === 'timeline' && state.period.slice(0, 4) !== state.year)
      state.period = months().find((m) => m.startsWith(state.year)) || months()[0]
    history = []
    const assessment = tab === 'assessment'
    state = { view: assessment ? 'lifeAssessment' : tab, ref: assessment && drafts.lifeAssessment ? 'draft' : '', tab, period: state.period, year: state.year, flash: state.flash }
  }
  function jump(type, p) {
    if (type === 'period') delete state.returnEntry
    state[type] = p
    if (type === 'period') state.year = p.slice(0, 4)
  }

  const narrow = matchMedia('(max-width:759px)')
  const today = () => {
    const now = new Date()
    return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  }
  let state = { view: 'today', tab: 'today', period: '', year: '', ref: '', flash: 0 }
  let history = [],
    selected = [],
    search = '',
    flagged = false,
    untaggedOnly = false,
    stories = [],
    areas = defaultAreas.slice(),
    meta = new Set()
  let monthIndex = [],
    timelineReviews = [],
    personIndex = [],
    personMap = new Map(),
    reflections = {},
    archive = [],
    editor = null,
    saving = false
  let renderedCache,
    firstLoad = true,
    conflictSnapshot = []
  const native = (input) => window.webkit.messageHandlers.journal.postMessage(input)
  const browser = window.LifeJournalWeb
  // The authenticated watch already has the committed revision. Show its
  // attachment on the matching card while the local snapshot is persisted.
  let liveCard
  function showLivePhoto(previous,event,revision) {
    if (!window.lifeFastCache || editor || event.deletedAt || event.archived ||
        !Journal.equal({...previous,journalFiles:event.journalFiles},event)) return
    const body = Array.from(main.querySelectorAll('[data-timeline-body]'))
      .find(node => node.dataset.timelineBody === event.id)
    if (!body || !Journal.equal(get(event.id)?.raw,previous)) return
    const grid = body.parentElement.querySelector(':scope > .le-media:not(.le-map)')
    const template = document.createElement('template')
    template.innerHTML = mediaGrid(event, false, true)
    const next = template.content.querySelector('.le-media:not(.le-map)')
    if (next) {
      if (grid) grid.replaceWith(next)
      else body.after(next)
      for (const button of next.querySelectorAll('[data-media]')) {
        const name = button.dataset.media
        const old = grid && Array.from(grid.querySelectorAll('[data-media]')).find(b => b.dataset.media === name)
        if (old) button.replaceWith(old)
        else if (livePreview?.name === name) {
          const image = button.querySelector('img')
          image.src = 'data:image/jpeg;base64,' + livePreview.preview
          image.hidden = false
          image.decode().then(() => afterPhotoPaint(button,4)).catch(() => {})
          button.onclick = () => native({op:'mediaOpen',name}).catch(() => notify('Photo is downloading.'))
        }
      }
    } else grid?.remove()
    liveCard = {body,revision,event,base:replica.cache}
    if (previous.journalFiles?.some(n => !event.journalFiles?.includes(n))) afterPhotoPaint(body,5)
  }
  function afterPhotoPaint(el,stage) {
    if (!window.lifeFastCache) return
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect()
      if (el.isConnected && !document.hidden && rect.width && rect.bottom > 0 && rect.top < innerHeight)
        photoTime(stage)
    }))
  }
  let livePreview
  // 0/1 picker return or unlink, 2/3 request, 4/5 receiving paint.
  function photoTime(stage, ms = Date.now()) {
    if (window.lifeFastCache) native({op:'photoTime',stage,ms}).catch(() => {})
  }
  let preparedPhoto
  function preparePhoto(name,preview) {
    if (!browser && state.view === 'timeline' && /[.](jpeg|png|gif|heic)$/i.test(name))
      preparedPhoto = {name, result:preview ? Promise.resolve(preview) : native({op:'mediaPreview',name,compact:true}).catch(() => null)}
  }
  async function nativeExchange(input) {
    if (input.op === 'pull' && window.lifeFastCache) {
      // Keep the unchanged journal out of the WebKit reply on safety polls.
      const local = replica.cache
      const reply = await native({...input, knownRevision:local.revision})
      if (reply?.unchanged && reply.revision === local.revision)
        return {status:200,revision:local.revision,data:local.data}
      return reply
    }
    if (input.op === 'write' && window.lifeFastCache)
      return native({op:'write', serialized:JSON.stringify(input.cache)})
    // Use the compact protocol only for one replacement with an identical base.
    // Never discard a metadata change or a second edit to fit this path.
    if (input.op !== 'push' || input.revision !== replica.cache.revision || state.view !== 'timeline')
      return native(input)
    const { events: before, ...prior } = replica.cache.data
    const { events, ...rest } = input.data
    if (events.length !== before.length || !Journal.equal(prior, rest)) return native(input)
    let index = -1
    for (let i = 0; i < events.length; i++) {
      if (Journal.equal(events[i], before[i])) continue
      if (index !== -1 || events[i].id !== before[i].id) return native(input)
      index = i
    }
    if (index < 0) return native(input)
    const event = events[index]
    const change = { op:'event', revision:input.revision, index, event }
    const name = Array.isArray(event.journalFiles) && event.journalFiles.find(n =>
      !before[index].journalFiles?.includes(n) && /[.](jpeg|png|gif|heic)$/i.test(n))
    if (name) {
      try {
        const preview = await (preparedPhoto?.name === name
          ? preparedPhoto.result : native({op:'mediaPreview',name,compact:true}))
        preparedPhoto = null
        if (preview?.length <= 131072) Object.assign(change,{name,preview})
      } catch { /* Original files still transfer independently. */ }
    }
    if (name) photoTime(2)
    else if (before[index].journalFiles?.some(n => !event.journalFiles?.includes(n))) photoTime(3)
    const answer = await native(change)
    if ([400,404,413].includes(answer?.status)) return native(input)
    if (answer?.status !== 200) return answer
    if (answer.value?.revision !== input.revision + 1) return {status:503}
    return {status:200, revision:answer.value.revision, data:input.data}
  }
  const replica = browser ? browser.create(updated) : new Journal.Replica(nativeExchange, updated)
  const recovery = window.JournalRecovery({ app, replica, native, browser, esc, notify, render })
  function displayDate(x) {
    if (!x) return ''
    if (meta.has(x.id)) return x.period.slice(0, 4) + ' · Yearly note'
    const end = x.raw.endDate
    return longdate(x.date) + (end !== x.date && Journal.validDate(end) ? ' – ' + longdate(end) : '')
  }
  function locationDetail(raw) {
    if (!Array.isArray(raw.appleJournalLocations)) return ''
    const lines = [], seen = new Set()
    for (const pin of raw.appleJournalLocations) {
      const place = typeof pin?.placeName === 'string' ? pin.placeName.trim() : ''
      if (!place || seen.has(place)) continue
      seen.add(place)
      const city = typeof pin.city === 'string' ? pin.city.trim() : ''
      const label = pin.source === 'multiPinMap' ? 'Location' : 'Media location'
      lines.push(label + ' · ' + place + (city && !place.includes(city) ? ', ' + city : ''))
    }
    return lines.join('\n')
  }

  let hierarchy
  let tagAreas = new Map()
  function story(raw) {
    const { id, date, area } = raw
    const topic = raw.sourceColumn || ''
    const note = raw.notes || ''
    const yearly = Journal.isYearly(raw) || !Journal.validDate(date)
    if (yearly) meta.add(id)
    const year = /^\d{4}/.test(date) ? date.slice(0, 4) : '0000'
    const period = yearly ? year + '-00' : date.slice(0, 7)
    const entryTags = Journal.entryTags(raw.entryTags)
    const mapped = raw.entryType === 'journal'
      ? uniq(entryTags.map(name => tagAreas.get(name.toLowerCase())).filter(Boolean)) : []
    // Preserve legacy classifications only when no tag resolves to an area.
    const derived = mapped.length || (raw.entryType === 'journal' && raw.areasFromTags === true)
    const names = derived ? mapped : uniq([area, ...(Array.isArray(raw.areas) ? raw.areas : [])].filter(Boolean))
    const tags = names.map(name => {
      if (!areas.includes(name)) areas.push(name)
      return areas.indexOf(name)
    })
    const manualTags = derived || (raw.areasFromTags === true && entryTags.some(name => tagAreas.get(name.toLowerCase()))) ? [] : tags.slice()
    const people = uniq(PeopleMerge.split(PeopleMerge.normalize(replica.cache.data, raw.people)))
    const generated = [year, date].some((prefix) => raw.title === prefix + ' ' + area + ' - ' + topic)
    const line = note
      .trim()
      .split('\n')[0]
      .replace(/^[\s•*-]+/, '')
    const short = Array.from(line).slice(0, 56).join('')
    const title = (raw.entryType === 'journal' && !raw.title && line !== short && 'Journal entry') ||
      (!generated && reviewTitle(raw)) || short + (line !== short ? '…' : '') || topic || area
    return {
      raw,
      detail: locationDetail(raw),
      journal: raw.entryType === 'journal',
      id,
      date,
      period,
      tags,
      topic,
      entryTags, filterTags: hierarchy.expand(entryTags), manualTags,
      title,
      note,
      people,
      fav: !!raw.bookmarked,
      lesson: /^Imported from Google Sheet tab /.test(raw.lesson) ? '' : raw.lesson || '',
      next: raw.action === 'Review and decide the next concrete action.' ? '' : raw.action || '',
    }
  }
  // An attachment changes no sort keys, tag ancestry, or people indexes.
  // Reuse those indexes only after proving every other field is unchanged.
  function updateAttachmentIndex(data) {
    if (!renderedCache || state.view !== 'timeline' || browser) return false
    const {events:old, ...prior} = Journal.project(renderedCache).data
    const {events, ...rest} = data
    if (events.length !== old.length || !Journal.equal(prior,rest)) return false
    let changed
    for (let i=0; i<events.length; i++) {
      if (events[i] === old[i]) continue
      if (changed || !Journal.equal({...old[i], journalFiles:events[i].journalFiles},
                                    {...events[i], journalFiles:events[i].journalFiles})) return false
      changed = events[i]
    }
    if (!changed) return false
    const item = stories.find(x => x.id === changed.id)
    if (!item) return false
    item.raw = changed
    renderedCache = replica.cache
    return true
  }
  function rebuild() {
    const { data } = replica.view
    if (renderedCache !== replica.cache && updateAttachmentIndex(data)) return
    suggestions = undefined
    reflections = data.reflections
    meta.clear()
    const catalog = window.relationshipCatalog(data)
    hierarchy = tagGraph(catalog)
    tagAreas = new Map(resolveTagAreas(catalog).catalog.map(t=>[t.name.toLowerCase(),t.area]))
    stories = data.events
      .filter((e) => !e.archived && !Journal.hidden(e, data))
      .map(story)
      .sort((a, b) => b.period.localeCompare(a.period) || b.date.localeCompare(a.date) ||
        (b.raw.entryTime || '').localeCompare(a.raw.entryTime || '') ||
        (b.journal && a.journal ? (b.raw.createdAt || '').localeCompare(a.raw.createdAt || '') : 0))
    explorerLabels = window.circleLabels(data)
    if (!browser) circleLabels = explorerLabels
    personMap.clear()
    for (const x of stories)
      for (const name of x.people) {
        if (!personMap.has(name)) personMap.set(name, [])
        personMap.get(name).push(x)
      }
    for (const profile of Object.values(data.relationships || {})) {
      if (profile.kind !== 'circle') continue
      const name = PeopleMerge.normalize(data, profile.person)
      if (name && !personMap.has(name)) personMap.set(name, [])
    }
    personIndex = [...personMap.keys()].sort(
      (a, b) => byPerson(b).length - byPerson(a).length || a.localeCompare(b),
    )
    // Index saved reviews by the period they close, without creating journal records.
    timelineReviews = []
    for(const plan of cycles()){
      const id=plan.id
      for(const n of weekNumbers){
        const saved=data.cycleReviews?.[id+':'+n]
        if(saved)timelineReviews.push({date:cycleDate(plan.start,n*7-1),plan,n,saved})
      }
      const saved=data.finalReviews?.[id]
      if(saved)timelineReviews.push({date:cycleDate(plan.start,83),plan,saved})
    }
    monthIndex = uniq([
      ...timelineReviews.map(r=>r.date.slice(0,7)),
      ...stories.map((x) => x.period),
      ...Object.keys(reflections).filter((k) => /^\d{4}-(0\d|1[012])$/.test(k)),
    ])
      .sort()
      .reverse()
    if (!monthIndex.length) monthIndex = [today().slice(0, 7)]
    if (!months().includes(state.period))
      state.period = months().find((p) => p <= today() && !p.endsWith('-00')) || months()[0]
    if (!reviewYears().includes(state.year)) state.year = state.period.slice(0, 4)
    renderedCache = replica.cache
  }
  function flashcard(list) {
    const previous = stories.filter((x) => x.period.slice(0, 4) < state.year)
    if (!previous.length) return ''
    const peers = new Set(list.flatMap((x) => x.people)),
      topics = new Set(list.map((x) => x.topic).filter(Boolean))
    const score = (x) =>
      (x.period.slice(5) === state.period.slice(5) ? 3 : 0) +
      (x.people.some((p) => peers.has(p)) ? 2 : 0) +
      (topics.has(x.topic) ? 1 : 0)
    archive = previous.sort((a, b) => score(b) - score(a))
    const x = archive[state.flash % archive.length]
    const dinner = /聚餐|晚饭|晚餐|dinner|supper/i.test(x.title + ' ' + x.note)
    const illustration = dinner
      ? $('#le-supper').innerHTML
      : `<canvas data-art="${['fall', 'spring', 'summer', 'winter'][state.flash % 4]}" aria-hidden="true"></canvas>`
    const art = btn('read', illustration, 'le-art', x.id, `aria-label="Read ${esc(x.title)}"`)
    const title = `<h3>${btn('read', esc(x.title), 'le-open', x.id)}</h3>`
    const next = archive.length > 1
    if (narrow.matches)
      return `<section class="le-flash" aria-label="Looking back">${art}<div class="le-caption"><div class="le-kicker">${I('clock', 15)}Looking back · ${x.period.slice(0, 4)}</div>${title}</div>${next ? iconBtn('nextflash', 'right', 'Next memory', '', 18, 'le-next') : ''}</section>`
    const controls = next
      ? iconBtn('prevflash', 'left', 'Previous memory', '', 15) +
        iconBtn('nextflash', 'right', 'Next memory', '', 15)
      : ''
    const more = x.people.length
      ? link('person', 'See memories with ' + x.people[0], x.people[0])
      : link('read', 'Revisit memory', x.id)
    return `<section class="le-flash"><div class="le-split"><div class="le-row le-rhead">${I('clock', 17)}Looking back</div><div class="le-when">${controls}</div></div>${art}<div class="le-caption"><div class="le-kicker">${esc(displayDate(x))}</div>${title}${more}</div></section>`
  }
  let timelineDay
  const weekData = () => replica.view.data.dashboardSettings?.lifeWeeks ?? null
  const formatWeekAge = (age,weeks) => age+' year'+(age===1?'':'s')+', '+weeks+' week'+(weeks===1?'':'s')+' old'
  const weekLabel = n => 'Age '+Math.floor(n/52)+' · Week '+(n%52+1)
  // Anchor each row to a birthday. Week 52 includes the remaining day or two.
  function weekDates(birth,n) {
    if(!birth)return ''
    const start = i => {
      const year=Number(birth.slice(0,4))+Math.floor(i/52)
      const d=new Date(year+birth.slice(4)+'T00:00:00Z')
      if(birth.endsWith('02-29') && d.getUTCMonth()===2)d.setUTCDate(0)
      return d.getTime()+i%52*7*86400000
    }
    const iso=t=>new Date(t).toISOString().slice(0,10)
    return [iso(start(n)),iso(start(n+1)-86400000)]
  }
  let weekObserver
  function mountWeekLabels(chart) {
    const grid=chart.querySelector('.lw-grid')
    const labels=[...chart.querySelectorAll('.lw-label')]
    if(!labels.length)return
    const svg=chart.querySelector('svg.lw-lines')
    const cells=grid.querySelectorAll('.lw-cell')
    function layout(){
      const split=getComputedStyle(grid).getPropertyValue('--split').trim()==='1'
      const first=split?labels.filter(label=>Number(label.dataset.value)<45*52):[]
      const rest=split?labels.filter(label=>Number(label.dataset.value)>=45*52):labels
      svg.innerHTML=lines(first,true)+lines(rest,false)
    }
    function lines(labels,left){
      const box=chart.getBoundingClientRect()
      let bottom=0
      const positions=labels.map(label=>{
        const cell=cells[Number(label.dataset.value)].getBoundingClientRect()
        const x=cell.left-box.left+cell.width/2,y=cell.top-box.top+cell.height/2
        const rect=label.getBoundingClientRect()
        const top=Math.max(bottom,y-rect.height/2)
        bottom=top+rect.height+6
        return {x,y,top,end:(left?rect.right:rect.left)-box.left,mid:top+rect.height/2}
      })
      const overview=chart.closest('.lw').dataset.mode==='all'
      const height=grid.getBoundingClientRect().height
      // Pack late milestones upward. Keep overflow entries in the full list.
      let edge=height
      for(let i=positions.length-1;i>=0;i--){
        const pos=positions[i], h=2*(pos.mid-pos.top)
        if(overview){
          pos.top=Math.min(pos.top,edge-h)
          pos.mid=pos.top+h/2
          edge=pos.top-5
        }
        labels[i].style.visibility=pos.top<0?'hidden':''
      }
      chart.style.minHeight=overview?'':bottom+'px'
      return positions.map(({x,y,top,end,mid},i)=>{
        if(top<0)return ''
        labels[i].style.top=top+'px'
        const color=cells[Number(labels[i].dataset.value)].style.backgroundColor || '#096881'
        labels[i].style.setProperty('--ink',color)
        const points=x+','+y+' '+(end+(left?14:-14))+','+mid+' '+end+','+mid
        return '<g stroke="'+color+'" fill="none"><polyline points="'+points+'" stroke="white" stroke-width="3"/>'+
          '<polyline points="'+points+'" stroke-width="1.5"/><circle cx="'+x+'" cy="'+y+'" r="4" fill="white" stroke-width="2.5"/></g>'
      }).join('')
    }
    weekObserver=new ResizeObserver(layout)
    for(const el of [grid,...labels])weekObserver.observe(el)
    layout()
  }
  function lifeWeeks() {
    cover('Life in Weeks','90 years · 52 weeks per row')
    return weekChart()
  }
  function weekIndex(birth,date) {
    if(!birth || !Journal.validDate(date) || date<birth)return -1
    let age=Number(date.slice(0,4))-Number(birth.slice(0,4))
    if(age>90)return -1
    if(date<weekDates(birth,age*52)[0])age--
    if(age>=90)return -1
    const days=(Date.parse(date)-Date.parse(weekDates(birth,age*52)[0]))/86400000
    return age*52+Math.min(51,Math.floor(days/7))
  }
  function chartItems(settings) {
    const items=(settings.dated||[]).map(e=>({...e,action:'datedEvent'}))
    for(const x of stories)if(x.raw.showOnLifeChart)
      items.push({id:x.id,title:x.title,date:x.date,action:'edit',area:x.area})
    return items.sort((a,b)=>a.date.localeCompare(b.date)).map(e=>({...e,n:weekIndex(settings.birth,e.date)}))
  }
  function editDatedEvent(id) {
    const before=weekData()
    if(!before?.birth)return editWeek('birth')
    const dated=before.dated||[], old=dated.find(e=>e.id===id)
    if(id && !old)return
    const dialog=document.createElement('dialog')
    dialog.className='lw-dialog'
    dialog.innerHTML='<form class="le-form"><h2>'+(old?'Edit event':'Add event')+'</h2>'+
      '<label>Event name<input name="title" required maxlength="200"></label>'+
      '<label>Date<input type="date" required name="date" min="'+before.birth+'" max="'+weekDates(before.birth,4679)[1]+'"></label>'+
      '<label>Life area color<select name="area"><option value="">Default</option>'+
      defaultAreas.map(a=>'<option>'+esc(a)+'</option>').join('')+'</select></label>'+
      '<div role="alert"></div><footer>'+(old?'<button type="button" class="remove">Delete</button>':'')+
      '<button type="button" class="cancel">Cancel</button><button>Save</button></footer></form>'
    document.body.append(dialog)
    const form=dialog.querySelector('form'), {title,date,area}=form.elements
    title.value=old?.title||''
    date.value=old?.date||today()
    area.value=old?.area||''
    dialog.onclose=()=>dialog.remove()
    dialog.querySelector('.cancel').onclick=()=>dialog.close()
    async function save(remove){
      const error=form.querySelector('[role=alert]')
      if(!remove && !title.value.trim()){error.textContent='Enter an event name.';return}
      const next=dated.filter(e=>e!==old)
      if(!remove)next.push({id:old?.id||planId('event'),title:title.value.trim(),date:date.value,area:area.value})
      const top=scroller.scrollTop, mode=$('.lw').dataset.mode
      dialog.inert=true
      if(!await savePlanEdit({type:'dashboardSetting',id:'lifeWeeks',before,value:{...before,dated:next}})){
        dialog.inert=false
        error.textContent='Could not save changes. Please try again.'
        return
      }
      dialog.close()
      dialog.remove()
      render(top)
      weekScale(mode,false)
    }
    form.onsubmit=e=>{e.preventDefault();save(false)}
    if(old){
      const remove=dialog.querySelector('.remove')
      remove.onclick=()=>{
        remove.textContent='Confirm delete'
        remove.onclick=()=>save(true)
      }
    }
    dialog.showModal()
  }
  function weekChart() {
    const settings=weekData()||{}
    const {birth='',colors=[],events:notes={}}=settings
    const events={...notes}, markers={}, rows=[]
    for(const [k,t] of Object.entries(notes))rows.push({n:+k,html:link('weekEdit',weekLabel(+k)+' — '+t.replaceAll('\n',' · '),k)})
    for(const item of chartItems(settings)){
      const {n,title,date,action,id,area}=item
      if(n>=0){
        events[n]=[events[n],title].filter(Boolean).join('\n')
        markers[n] ||= defaultAreas.includes(area)?activityColor(area):''
      }
      rows.push({n:n<0?Infinity:n,html:link(action,date+' · '+title+' — '+(n<0?'Outside chart':weekLabel(n)),id)})
    }
    const now=today()
    let current=-1, ageText=""
    if(birth)for(let age=0;age<90;age++){
      const first=weekDates(birth,age*52)[0]
      if(now>=first && now<=weekDates(birth,age*52+51)[1]){
        const weeks=Math.floor((Date.parse(now)-Date.parse(first))/604800000)
        current=age*52+Math.min(51,weeks)
        ageText=formatWeekAge(age,weeks)
        break
      }
    }
    const pastWeeks=current>=0?current:(birth && now>weekDates(birth,4679)[1]?4680:0)
    let grid='<b>Age</b>'
    for(let i=1;i<=52;i++)grid+='<span>'+(i===1||i%5===0||i===52?i:'')+'</span>'
    const header=grid
    grid='<div class="lw-half">'+header
    for(let n=0;n<4680;n++){
      if(n===45*52)grid+='</div><div class="lw-half">'+header
      if(n%52===0)grid+='<b>'+n/52+'</b>'
      const label=esc([weekLabel(n),events[n],current===n?'This week':''].filter(Boolean).join(' · '))
      const color=markers[n]||colors[n]||(events[n]?'#f9b574':n<pastWeeks?'#404040':'')
      grid+=btn('weekEdit',events[n]?'●':'','lw-cell',n,
        'aria-label="'+label+'" title="'+label+'" '+(current===n?'aria-current="date" ':'')+
        (/^#[0-9a-f]{6}$/i.test(color)?'style="background:'+color+'"':''))
    }
    const labels=Object.keys(events).map(k=>btn('weekEdit',esc(events[k].replaceAll('\n',' · ')),Number(k)<45*52?'lw-label lw-early':'lw-label',k)).join('')
    const list=rows.sort((a,b)=>a.n-b.n).map(row=>row.html).join('')
    return '<section class="lw" data-mode="all">'+
      '<div class="lw-controls"><div class="lw-modes" role="group" aria-label="Chart scale">'+
      btn('weekScale','Entire Life','','all','aria-pressed="true"')+
      btn('weekScale','Zoom to edit','','edit','aria-pressed="false"')+'</div>'+
      (birth ? btn('datedEvent', '+ Add Event', 'le-go') : '')+'</div>'+
      '<div class="lw-options">'+link('weekEdit',birth?'Birthday · '+birth:'Set birthday for dates','birth')+
      (current>=0?link('weekEdit','This week · '+ageText,current):'')+'</div>'+
      '<div class="lw-scroll"><div class="lw-chart"><div class="lw-grid">'+grid+'</div></div>'+
      (labels?'<svg class="lw-lines" aria-hidden="true"></svg>'+labels:'')+'</div></div>'+
      '<div class="lw-options"><h2>Important events</h2></div>'+(list||'<p>Events you add will appear here in order.</p>')+'</section>'
  }
  function weekScale(mode,center=true){
    const root=$('.lw'), scroll=root.querySelector('.lw-scroll')
    state.weekZoom=mode==='edit'
    root.dataset.mode=mode
    for(const button of root.querySelectorAll('[data-do=weekScale]'))
      button.setAttribute('aria-pressed',String(button.dataset.value===mode))
    const anchor=mode==='edit' && center && root.querySelector('.lw-cell[aria-current]')
    const box=scroll.getBoundingClientRect(), cell=anchor && anchor.getBoundingClientRect()
    scroll.scrollLeft=cell?scroll.scrollLeft+cell.left-box.left+(cell.width-box.width)/2:0
    scroll.scrollTop=cell?scroll.scrollTop+cell.top-box.top+(cell.height-box.height)/2:0
  }
  function editWeek(key) {
    const before=weekData()
    const {birth='',colors=[],events={}}=before||{}
    const birthday=key==='birth', n=Number(key)
    const dialog=document.createElement('dialog')
    dialog.className='lw-dialog'
    const palette=defaultAreas.map(name=>({name,color:activityColor(name)}))
    dialog.innerHTML='<h2>'+(birthday?'Birthday':weekLabel(n))+'</h2>'+
      (birthday?'<p>Rows start on your birthday. Week 52 runs until the next birthday. Changing this date keeps colors and events at the same ages.</p><input type="date" aria-label="Birthday" min="1000-01-01" max="'+today()+'" value="'+esc(birth)+'">':
      '<p>At the start of this week · '+formatWeekAge(Math.floor(n/52),n%52)+'</p>'+
      (birth?'<p>'+weekDates(birth,n).join(' – ')+'</p>':'')+
      '<div class="lw-palette">'+palette.map(({name,color})=>'<button aria-label="'+esc(name)+'" title="'+esc(name)+'" style="background:'+color+'" data-color="'+color+'"></button>').join('')+'</div>'+
      '<label>Custom color <input type="color" value="'+esc(colors[n]||palette[0].color)+'"></label>'+
      '<button data-color="">Clear fill</button><p class="lw-status" role="status"></p>'+
      '<div>Fill through age <input aria-label="End age" type="number" min="0" max="89" required value="'+Math.floor(n/52)+'"> week <input aria-label="End week" type="number" min="1" max="52" required value="'+(n%52+1)+'"></div>'+
      chartItems(before||{}).filter(e=>e.n===n).map(e=>'<p>'+esc(e.date+' · '+e.title)+'</p>').join('')+
      '<label>Important events for this week<textarea rows="3" maxlength="2000" placeholder="One event per line">'+esc(events[n])+'</textarea></label>')+
      '<div role="alert"></div><footer><button>Cancel</button><button>Save</button></footer>'
    document.body.append(dialog)
    const find=s=>dialog.querySelector(s)
    const close=()=>{dialog.close();dialog.remove()}
    dialog.oncancel=e=>{e.preventDefault();close()}
    find('footer button').onclick=close
    let fill=colors[n]||''
    if(!birthday){
      const picker=find('[type=color]')
      const choose=c=>{
        fill=c
        if(c)picker.value=c
        const area=palette.find(item=>item.color===c.toLowerCase())
        find('.lw-status').textContent=area?area.name:c?'Custom color · '+c:'No fill'
        dialog.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===c.toLowerCase())))
      }
      choose(fill)
      picker.oninput=()=>choose(picker.value)
      dialog.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>choose(b.dataset.color))
    }
    find('footer button:last-child').onclick=async()=>{
      const error=find('[role=alert]')
      if([...dialog.querySelectorAll('input')].some(x=>!x.reportValidity()))return
      const value={...before,birth,colors:[...colors],events:{...events}}
      if(birthday)value.birth=find('input').value
      else {
        const end=52*Number(find('[aria-label="End age"]').value)+Number(find('[aria-label="End week"]').value)-1
        if(end<n){error.textContent='Choose an end week at or after the selected week.';return}
        while(value.colors.length<=end)value.colors.push('')
        value.colors.fill(fill,n,end+1)
        const note=find('textarea').value.trim()
        if(note)value.events[n]=note
        else delete value.events[n]
      }
      const top=scroller.scrollTop, scroll=$('.lw-scroll')
      const x=scroll?.scrollLeft,y=scroll?.scrollTop,mode=$('.lw')?.dataset.mode
      dialog.inert=true
      if(!await savePlanEdit({type:'dashboardSetting',id:'lifeWeeks',before,value})){
        dialog.inert=false
        error.textContent='Could not save changes. Please try again.'
        return
      }
      close()
      render(top)
      const next=$('.lw-scroll')
      if(next){weekScale(mode,false);next.scrollLeft=x;next.scrollTop=y}
    }
    dialog.showModal()
  }
  function timeline(keepEditor = false) {
    timelineDay = today()
    const p = state.period,
      list = byPeriod(p)
    const missing = untagged().length
    const reviewTags = missing
      ? btn('untagged', `Untagged (${missing}) · All years` + I('right', 14), 'le-tag-review', '',
          `aria-label="Untagged (${missing}) · All years — Review journal entries and older memories"`) : ''
    const resume = Object.entries(drafts).map(([key,draft])=>{
      if(key==='new' && !draft.reviewPeriod)return link('write','Continue journal draft')
      if(!key.startsWith('edit:'))return ''
      const item=get(draft.id)
      if(!browser && timelineNote(item))return link('revealTimeline','Continue edit · '+displayDate(item),draft.id)
      return item?.journal?link('edit','Continue edit · '+draft.fields.date+' '+draft.fields.entryTime,draft.id):''
    }).filter(Boolean)
    const plan=p===timelineDay.slice(0,7) && activeCycle(cycles(),timelineDay)
    let context=''
    if(plan){
      const n=cycleWeek(plan,timelineDay),start=cycleDate(plan.start,(n-1)*7)
      const short=d=>mo(d).slice(0,3)+' '+Number(d.slice(8))
      context='Week '+n+' of 12 · '+short(start)+' – '+short(cycleDate(start,6))
    }
    cover(periodChooser('period', months(), p, monthLabel, 'month'),context,true)
    // Search and Open note target a single editable source, even after revealEntry clears.
    const focused = list.find(x => x.id === (state.timelineEdit ? state.ref : state.returnEntry))
    const annual = /^[1-9]\d{3}-00$/.test(p) && list.length
    const show=[]
    if(annual&&!focused)show.push(annualCard(p.slice(0,4),list))
    else {
      // Keep stories as direct stream children so a sync can preserve the active editor.
      const reviews=timelineReviews.filter(r=>r.date.startsWith(p))
      const rows=[...reviews,...(annual?[focused]:list)].sort((a,b)=>b.date.localeCompare(a.date))
      const scores=new Map()
      let previous
      for(const x of rows){
        if(!annual && previous!==x.date){
          const label=new Date(x.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'numeric',day:'numeric',year:'numeric'})
          show.push('<h2 class="tl-day">'+esc(label)+'</h2>')
          previous=x.date
        }
        if(x.plan){
          if(!scores.has(x.plan))scores.set(x.plan,cycleScores(x.plan,cycleWeek(x.plan,timelineDay)))
          show.push(timelineReviewCard(x,scores.get(x.plan)))
        }else show.push(keepEditor && x.id===state.ref?'<template data-active-story></template>':
          meta.has(x.id) && (browser || !timelineNote(x)) ? compact(x,true) : entry(x))
      }
    }
    if (!show.length) show.push(`<div class="le-empty">No matching entries this month. ${link('compose', 'New entry')}</div>`)
    const tools=resume.length?'<div class="lc-timeline-tools">'+disclosureRow('drafts','Continue Drafts ('+resume.length+')',resume.join(''))+'</div>':''
    const tags=browser?btn('tagManager','Tag Manager'+I('right',14),'le-tag-review')+reviewTags:''
    return '<section aria-label="Memories" class="le-stream">'+tags+tools+show.join('')+'</section>'
  }
  function timelineReviewCard({plan,n,saved},{weeks,percent,average}){
    const w=n && weeks[n-1]
    const title=w?'Weekly Review · Week '+n:'12-Week Review'
    const result=w?w.percent:average
    const metric=w?w.count+' of '+w.total+' tactics completed':'Average weekly execution'
    const fields=w?reviewQuestions:[finalQuestions[1],finalQuestions[0],finalQuestions[2]]
    const answer=fields.find(([name])=>saved[name]?.trim())
    const excerpt=answer?'<p><strong>'+answer[1]+'</strong>'+esc(saved[answer[0]].trim())+'</p>':''
    const open=w?link('resumeCycleReview','View Weekly Review',plan.id+':'+n):link('finalReview','View 12-Week Review',plan.id)
    return '<article class="tl-review"><div class="le-split"><h3>'+title+'</h3><strong>'+percent(result)+'</strong></div>'+
      '<small>'+(result===null?'No tactics planned':metric)+'</small>'+excerpt+open+'</article>'
  }
  // Older tools may no longer be in navigation. Keep their local drafts recoverable.
  function recoverToolDrafts(){
    const links=Object.entries(drafts).map(([key,draft])=>{
      if (key==='decision:new') return link('decide','Continue decision draft')
      if (key.startsWith('decision:') && get(draft.id))return link('edit','Continue decision · '+get(draft.id).title,draft.id)
      if (key==='lifeAssessment') return link(key,'Continue life assessment','draft')
      if (key==='lifePlan') return link(key,'Continue priority plan')
      if (key.startsWith('dream:')) return link('drEdit','Continue dream · '+(draft.fields.title||'Untitled'),key.slice(6))
      if (key.startsWith('rh:')) return link('rhEdit','Continue draft · '+draft.fields.title,key.slice(3))
      if (key.startsWith('wb:')) return draft.fields.kind==='moment'&&!stories.some(s=>s.id===draft.fields.source)?'':link('wbEdit','Continue reflection · '+draft.fields.date,key.slice(3))
      if (key.startsWith('bk:')) return link('bkEdit','Continue book draft · '+(draft.fields.title||'Untitled'),key.slice(3))
      if (key.startsWith('ls:')) return link('lsEdit','Continue life story draft · '+draft.fields.date,key.slice(3))
      if (key.startsWith('rc:')) return link('rcEdit','Continue relationship draft · '+draft.fields.date,key.slice(3))
      if (key.startsWith('values:')) return link('pvEdit','Continue values draft · '+(draft.fields.title||draft.fields.date),key.slice(7))
      if (key.startsWith('focus:')) {
        const [,name,d]=key.split(':')
        return link('fwOpen','Continue '+({fwDay:'intentions',fwWeek:'weekly focus',fwEvening:'daily reflection'})[name]+' · '+d,name+':'+d)
      }
      return ''
    }).filter(Boolean)
    return links.length?disclosureRow('toolDrafts','Local tool drafts ('+links.length+')',links.join('')):''
  }
  function reviewDrafts(view=state.view){
    const links=Object.entries(drafts).map(([key,draft])=>{
      if(view==='finalReview' && key.startsWith('finalReview:'))return link('finalReview','Continue 12-week review · '+draft.label,draft.id)
      if(view==='weeklyReview' && key.startsWith('cycleReview:'))return link('resumeCycleReview','Continue weekly review · '+draft.label,draft.id)
      if(view!=='year' && view!=='reviewReflection')return ''
      if(key==='new'&&draft.reviewPeriod)return link('write','Continue journal review')
      if(key.startsWith('review:')&&draft.reviewPeriod)
        return link('resumeReview','Continue '+draft.reviewPeriod.kind.toLowerCase()+' review · '+draft.reviewPeriod.label,key)
      return ''
    }).filter(Boolean)
    return links.length?disclosureRow('reviewDrafts','Continue Reviews ('+links.length+')',links.join('')):''
  }
  // Only the completed entry enters the replica. Each edit retains the original
  // values so resuming after sync uses the usual field-by-field conflict checks.
  let drafts = {}, draftKey, draftsReadable = true, pendingDraft = Promise.resolve(true)
  const draftLocation = browser ? 'in this tab' : 'on this device'
  const isJournalEditor = () => state.view === 'new' ? state.ref === 'journal'
    : (inlineMemory() || state.view === 'edit') && get(state.ref)?.journal
  function loadDrafts() {
    try {
      const value = browser ? sessionStorage.getItem('life-journal-drafts') ?? '{}' : replica.drafts
      const parsed = JSON.parse(value === undefined ? '{}' : value)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
      for (const d of Object.values(parsed)) {
        if (!d?.fields || typeof d.id !== 'string' || !Array.isArray(d.areas) ||
            !Array.isArray(d.originalAreas)) throw new Error()
      }
      drafts = parsed
    } catch {
      draftsReadable = false
    }
  }
  function persistDrafts() {
    const value = JSON.stringify(drafts)
    const store = async () => {
      try {
        if (!draftsReadable) return false
        if (browser) {
          if (value === '{}') sessionStorage.removeItem('life-journal-drafts')
          else sessionStorage.setItem('life-journal-drafts', value)
          return true
        }
        return !!(await native({ op: 'drafts', value }))?.ok
      } catch {
        return false
      }
    }
    // Web storage is synchronous even during page exit. Serialize native writes.
    pendingDraft = browser ? store() : pendingDraft.then(store)
    return pendingDraft
  }
  let editTimer, composing = false
  const pendingEdits = new Map()
  function cancelEditTimer() {
    clearTimeout(editTimer)
    editTimer = null
  }
  function scheduleEdit() {
    cancelEditTimer()
    if (!composing && draftKey?.startsWith('edit:') && (editor?.raw?.entryType === 'journal' || timelineNote(get(state.ref))))
      editTimer = setTimeout(flushEdit, 900)
  }
  main.addEventListener('compositionstart', () => {
    composing = true
    cancelEditTimer()
  }, true)
  main.addEventListener('compositionend', () => {
    composing = false
    if (drafts[draftKey]) scheduleEdit()
  }, true)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && editTimer) flushEdit()
  })

  window.addEventListener('pagehide',()=>{if(editTimer)flushEdit()})
  async function flushEdit() {
    cancelEditTimer()
    const owner = editor, key = draftKey, draft = drafts[key]
    if (!draft || !owner || composing || saving || !key?.startsWith('edit:')) return
    if (pendingEdits.has(key)) {
      await pendingEdits.get(key)
      if (owner === editor && drafts[key]) return flushEdit()
      return
    }
    let op
    try {
      op = owner.save()
      if (op && Journal.hidden({...owner.raw,...op.fields}, replica.view.data))
        return notify('Choose a visible topic to save your changes.')
    } catch (error) {
      return notify(error.message)
    }
    const write = async () => {
      try {
        if (op) {
          await replica.enqueue(op, browser?{background:true}:!!op.fields.journalFiles)
          owner.accepted(op.fields)
          if(!browser)replica.sync(true)
          rebuild()
        }
        // Keystrokes during the native write belong to the next save.
        if (drafts[key] === draft) delete drafts[key]
        else if (drafts[key]?.base === draft.base) drafts[key].base = owner.raw
        const cleared = await persistDrafts()
        if (owner === editor && !drafts[key]) {
          const status = $('#le-draft-status')
          if (status) status.textContent = cleared ? (browser?'Saved':'Saved on this device') : 'Couldn’t clear the local draft.'
        }
        if (op) {
          if (!browser && !drafts[key]) notify(cleared ? 'Saved on this device' : 'Saved, but couldn’t clear the local draft.')
        }
      } catch {
        notify(browser?'Save unconfirmed. Your draft is in this tab.':'Couldn’t save on this device. Use the checkmark to retry.')
      } finally {
        pendingEdits.delete(key)
      }
    }
    const pending = Promise.resolve().then(write)
    pendingEdits.set(key, pending)
    return pending
  }

  function autosave() {
    if (!draftKey || saving) return
    drafts[draftKey] = editor.snapshot()
    scheduleEdit()
    const status = $('#le-draft-status')
    status.textContent = 'Saving draft…'
    const write = persistDrafts()
    const key = draftKey
    write.then((ok) => {
      if (pendingDraft === write && drafts[key])
        status.textContent = ok ? 'Draft saved ' + draftLocation : 'Draft unavailable. Save before leaving.'
    })
  }
  async function clearDraft() {
    if (!draftKey || !drafts[draftKey]) return true
    const previous = drafts[draftKey]
    delete drafts[draftKey]
    if (!draftsReadable || await persistDrafts()) return true
    drafts[draftKey] = previous
    return false
  }
  async function leaveDraft(discard) {
    if (!discard && editTimer) await flushEdit()
    cancelEditTimer()
    if (pendingEdits.has(draftKey)) await pendingEdits.get(draftKey)
    saving = true
    const form = $('#le-editor')
    form.inert = true
    try {
      const ok = discard ? await clearDraft() : await pendingDraft
      if (!ok) notify(discard ? 'Couldn’t clear the draft.' : 'Draft unavailable. Save or discard before leaving.')
      return ok
    } finally {
      saving = false
      form.inert = false
    }
  }
  function mountMemoryToolbar() {
    const tools = $('.le-detail-header .le-entry-tools')
    tools.insertAdjacentHTML('afterbegin', '<div class="le-memory-strip"></div>')
    tools.insertAdjacentHTML('beforeend', '<div class="le-memory-actions">' +
      btn('askDelete','', 'le-delete', '', 'aria-label="Delete entry" title="Delete entry"') +
      btn(editor ? 'save' : 'back','Done','le-header-save') + '</div>')
    const strip = tools.querySelector('.le-memory-strip')
    const icon = mountWritingToolbar(tools.querySelector('.le-header-save'), $('#le-choices'), strip)
    tools.querySelector('.le-memory-actions .le-delete').innerHTML = icon('trash',19)
    strip.after(tools.querySelector('[data-page=format]'))
    strip.querySelector('[data-page=more]').innerHTML = icon('details',20)
    if (editor) return icon
    for (const control of app.querySelectorAll('.le-leading [data-page=date], .le-entry-tools [data-page]')) {
      control.onclick = () => {
        if (saving || state.view !== 'read') return
        const name = control.dataset.page
        change('edit', state.ref)
        render()
        const target = $('.le-top [data-page="'+name+'"]')
        if (target && target.getAttribute('aria-expanded') !== 'true') target.click()
        if (name === 'format') focusDirect({field:'notes'})
      }
    }
  }
  function mountWritingToolbar(done, areaPanel, strip = $('.le-navtitle')) {
    const back = $('.le-leading [data-do=back]')
    if (back) back.setAttribute('aria-label',back.textContent.trim())
    if (back) back.innerHTML = I('left',21)
    done.setAttribute('aria-label','Done')
    done.innerHTML = I('check',19) || '✓'
    function tool(name,label,text) {
      return `<button type="button" data-page="${name}" aria-label="${label}" title="${label}">${text || pageIcon(name, 21)}</button>`
    }
    strip.innerHTML = (browser ? '' : tool('photo','Add photo')) +
      tool('place','Location') + tool('tags','Tags') + tool('people','People') + (areaPanel ? tool('areas','Life areas') : '') +
      tool('more','Additional details')
    // The editor still uses the button to label existing people chips.
    if (isReviewEntry(editor?.raw ?? get(state.ref)?.raw) ||
        (state.view === 'new' && (state.seed?.reviewPeriod || drafts[draftKey]?.reviewPeriod)))
      strip.querySelector('[data-page=people]').style.display = 'none'
    if (strip.closest('.le-inline-story')) {
      strip.insertAdjacentHTML('afterbegin',tool('date','Edit date and time','Date'))
      done.parentElement.insertAdjacentHTML('afterbegin',btn('back','Close','le-ghost'))
    } else $('.le-leading').insertAdjacentHTML('beforeend',tool('date','Edit date and time','Date'))
    done.insertAdjacentHTML('beforebegin',tool('format','Formatting','Aa'))
    return pageIcon
  }
  function mountPlaceSearch(panel, place, journalPlace, location) {
    const results = document.createElement('div')
    results.className = 'le-place-results'
    results.setAttribute('aria-live','polite')
    panel.append(results)
    let placeTimer, placeGeneration = 0, worldwide = false
    function previewPlace() {
      const pin = location.pin
      results.innerHTML = pin ? inlineMap({detail:true,raw:{journalPin:pin,journalPlace:journalPlace.value}}) : ''
      mountMap(results)
    }
    function lookupPlace(event) {
      clearTimeout(placeTimer)
      const current = ++placeGeneration
      if (location.pin?.placeName !== journalPlace.value) location.pin = null
      previewPlace()
      const query = journalPlace.value.trim()
      if (browser || event?.isComposing || location.pin || [...query].length < 2 || query.length > 200) return
      const valid = () => current === placeGeneration && panel.isConnected && !place.hidden
      const scope = document.createElement('button')
      scope.type = 'button'
      scope.className = 'le-ghost'
      scope.textContent = worldwide ? 'Prefer nearby places' : 'Search worldwide'
      scope.onclick = () => {
        worldwide = !worldwide
        lookupPlace()
      }
      const status = document.createElement('span')
      status.textContent = 'Searching Apple Maps…'
      results.replaceChildren(status,scope)
      placeTimer = setTimeout(async () => {
        if (!valid()) return
        try {
          const rows = await native({op:'searchPlace',query,worldwide})
          if (!valid()) return
          status.textContent = rows.length ? '' : 'No matches. Try adding a city or save as text.'
          for (const row of rows) {
            const choice = document.createElement('button')
            choice.type = 'button'
            choice.className = 'le-ghost'
            choice.textContent = row.placeName
            choice.onclick = () => {
              location.pin = row
              journalPlace.value = row.placeName
              journalPlace.dispatchEvent(new Event('input',{bubbles:true}))
            }
            results.insertBefore(choice,scope)
          }
        } catch {
          if (valid()) status.textContent = 'Apple Maps is unavailable. You can still save as text.'
        }
      },320)
    }
    journalPlace.addEventListener('input',lookupPlace)
    journalPlace.addEventListener('compositionend',lookupPlace)
    function resetPlace() {
      ++placeGeneration
      clearTimeout(placeTimer)
      results.replaceChildren()
    }
    return {results, lookupPlace, resetPlace}
  }

  function timelineDate(item) {
    const stamp = [...main.querySelectorAll('.le-edit-stamp')].find(el => el.dataset.value === String(item.id))
    const heading = stamp?.closest('.le-story').querySelector('.le-story-heading')
    if (!heading) return
    const existing = main.querySelector('.le-date-only[open]')
    if (existing) return existing.focus()
    const raw = item.raw
    const dialog = document.createElement('dialog')
    dialog.className = 'le-date-only'
    dialog.setAttribute('aria-label','Date and time')
    dialog.innerHTML = `<div class="le-date-actions">
      <button type="button">Cancel</button><strong>Date and time</strong>
      <button type="button">Done</button>
    </div>
    <label>Date<input name="date" type="date" required></label>
    <label>Time<input name="entryTime" type="time" required></label>
    <span role="alert" hidden></span>`
    const [cancel, done] = dialog.querySelectorAll('button')
    const [date, time] = dialog.querySelectorAll('input')
    date.value = raw.date ?? ''
    time.value = raw.entryTime ?? ''
    const warning = dialog.querySelector('[role=alert]')
    const warn = message => {
      warning.textContent = message
      warning.hidden = false
    }
    cancel.onclick = () => dialog.close()
    dialog.onclose = () => dialog.remove()
    done.onclick = () => {
      const fields = {date:date.value, entryTime:time.value}
      if (fields.date === raw.date && fields.entryTime === (raw.entryTime ?? '')) return dialog.close()
      if (!Journal.validDate(fields.date)) return warn('Enter a valid date.')
      if (!time.value || !time.validity.valid) return warn('Enter a valid time.')
      if (raw.endDate && raw.endDate < fields.date) return warn('Choose a date on or before the end date.')
      const draft = drafts['edit:'+item.id]
      if (Object.keys(fields).some(key => draft?.fields?.[key] != null &&
          draft.fields[key] !== (draft.base?.[key] ?? '')))
        return warn('Finish the date or time draft in Edit entry before changing it here.')
      return saveTimelineSelection(dialog, raw, fields, warn)
    }
    heading.after(dialog)
    dialog.open = true
    dialog.onkeydown = event => {
      if (event.key === 'Escape' && !dialog.inert) {
        event.stopPropagation()
        dialog.close()
        stamp.focus()
      }
    }
    dialog.focus({preventScroll:true})
  }

  function timelinePlace(item) {
    const raw = item.raw
    const location = {pin: raw.journalPin ?? null}
    const dialog = document.createElement('dialog')
    dialog.className = 'lp-browser le-place-only'
    dialog.setAttribute('aria-label','Location')
    dialog.innerHTML = `<div class="lp-top">
      <button type="button">Cancel</button><strong>Location</strong>
      <button type="button">Done</button>
    </div>
    <label class="lp-tools"><input type="search" name="journalPlace" aria-label="Place or address"
      placeholder="Place or address" autofocus></label>
    <span role="alert" hidden></span>`
    const [cancel, done] = dialog.querySelectorAll('button')
    const input = dialog.querySelector('input')
    input.value = raw.journalPlace ?? ''
    const warning = dialog.querySelector('[role=alert]')
    const warn = message => {
      warning.textContent = message
      warning.hidden = false
    }
    const {lookupPlace, resetPlace} = mountPlaceSearch(dialog, input.parentElement, input, location)
    cancel.onclick = () => dialog.close()
    dialog.onclose = () => {
      resetPlace()
      dialog.remove()
      mountMap(main)
    }
    done.onclick = () => {
      const journalPlace = input.value.trim()
      const journalPin = location.pin?.placeName === journalPlace ? location.pin : null
      if (journalPlace === (raw.journalPlace ?? '') && Journal.equal(journalPin, raw.journalPin ?? null))
        return dialog.close()
      const draft = drafts['edit:'+item.id]
      if (draft?.fields?.journalPlace != null && (draft.fields.journalPlace !== (draft.base?.journalPlace ?? '') ||
          !Journal.equal(draft.journalPin ?? null, draft.base?.journalPin ?? null)))
        return warn('Finish the location draft in Edit entry before changing it here.')
      return saveTimelineSelection(dialog, raw, {journalPlace, journalPin}, warn)
    }
    main.append(dialog)
    dialog.showModal()
    lookupPlace()
  }

  function mountWritingPage() {
    const form = $('#le-editor'), options = $('.page-options')
    const box = form.querySelector('.le-note-editor, textarea[name=notes]:not([hidden])'), extras = $('.page-extras')
    const {date, entryTime, journalPlace} = form.elements
    const files = editor.files
    const areaPanel = form.querySelector('#le-choices')
    const pageIcon = inlineMemory() ? mountMemoryToolbar() : mountWritingToolbar($('.le-header-save'), areaPanel)
    const button = name => $('[data-page="'+name+'"]')
    const newRow = form.closest('.le-new-note')
    if (newRow) {
      const title = form.elements.title.closest('.le-field')
      title.insertAdjacentHTML('beforebegin', '<div class="le-story-heading"><h3></h3><details class="le-entry-actions"><summary aria-label="Entry actions">⋯</summary><div></div></details></div>')
      newRow.querySelector('h3').append(title)
      const menu = newRow.querySelector('.le-entry-actions')
      for (const name of ['photo','place','more']) {
        const control = button(name)
        control.classList.add('le-entry-option')
        control.textContent = control.title
        menu.querySelector('div').append(control)
      }
      box.classList.add('le-note','le-texttap')
      button('tags').hidden = button('people').hidden = true
      form.elements.title.focus({preventScroll:true})
    }
    const pair = date.closest('.event-dates') || date.closest('.le-pair'), place = journalPlace.closest('label')
    const panel = document.createElement('div')
    panel.className = 'page-panel'
    form.prepend(panel)
    panel.append(pair,place)
    const {results, lookupPlace, resetPlace} = mountPlaceSearch(panel, place, journalPlace, editor.location)
    const bar = form.querySelector('.le-format')
    const groups = {
      tags: form.elements.entryTags.parentElement,
      people: form.querySelector('#le-people'),
      ...(areaPanel ? {areas: areaPanel} : {})
    }
    const draft = form.querySelector('#le-draft-status')?.parentElement
    if (draft) form.append(draft)
    if (inlineMemory()) {
      form.dataset.inline = ''
      panel.after(options)
    }
    const summary = document.createElement('div')
    summary.className = 'page-summary le-cats le-entry-links'
    if (newRow || inlineMemory()) box.closest('.le-field').after(summary)
    else options.before(summary)
    const sections = {...groups}
    const more = document.createElement('section')
    more.className = 'le-form'
    more.append(...[...options.children].filter(el => !Object.values(groups).includes(el)))
    options.append(more)
    sections.more = more
    function refreshSummary() {
      summary.replaceChildren()
      function chip(name, label, value) {
        button(name).classList.toggle('filled', Boolean(value))
        if (!value) return
        const item = document.createElement('button')
        item.type = 'button'
        if (Object.hasOwn(groups, name)) {
          item.dataset.summary = name
          item.setAttribute('aria-label', label + ' · ' + value)
          item.innerHTML = pageIcon(name, 16)
          item.append(value)
        } else item.textContent = label + ' · ' + value
        item.onclick = () => openTool(name)
        summary.append(item)
      }
      const selectedLabels = group => [...group.querySelectorAll('[role=group] > span > span:first-child')]
      let personAreas = areaPanel
        ? uniq(selectedLabels(areaPanel).map(el => areas.indexOf(el.textContent)).filter(id => id >= 0))
        : []
      for (const [name,group] of Object.entries(groups)) {
        const labels = selectedLabels(group)
        if (name === 'areas') {
          chip(name, button(name).title, labels.map(el => el.textContent).join(', '))
          continue
        }
        button(name).classList.toggle('filled', labels.length > 0)
        if (newRow && name === 'tags' && !labels.length) newRow.style.cssText = ac(0)
        if (!labels.length && !newRow) continue
        const row = document.createElement('div')
        row.className = 'le-link-row'
        row.innerHTML = timelineShortcut({id:''}, name, button(name).title)
        if (labels.length && name === 'tags') {
          const entryTags = labels.map(el => el.dataset.tagName || el.textContent)
          const ids = uniq(entryTags.map(t => areas.indexOf(tagAreas.get(t.toLowerCase()))).filter(id => id >= 0))
          if (!areaPanel) personAreas = ids
          if (newRow) newRow.style.cssText = ac(ids[0] ?? 0)
          row.insertAdjacentHTML('beforeend', '<div class="le-link-values">' +
            cardPaths({entryTags}, sortedAreaIds(ids)) + '</div>')
        } else if (labels.length) {
          row.insertAdjacentHTML('beforeend', peerRow({tags: personAreas, people: labels.map(el => el.textContent)}, false))
        }
        // Timeline buttons edit the draft here instead of navigating to filters.
        for (const item of row.querySelectorAll('button')) {
          delete item.dataset.do
          delete item.dataset.value
          item.dataset.summary = name
          item.onclick = () => openTool(name)
        }
        summary.append(row)
      }
      chip('place','Location',journalPlace.value.trim())
      button('more').classList.toggle('filled', Boolean(sections.more.querySelector('#le-picked > *') ||
        [...sections.more.querySelectorAll('input:not([type=search]),textarea')].some(el => el.value.trim())))
    }
    function refresh(event) {
      if (event?.target === form.elements.title) return
      const day = new Date(date.value+'T12:00')
      const yearOnly = form.elements.exactDate && !form.elements.exactDate.checked &&
        Journal.isYearly(editor.raw) && date.value === editor.raw.date
      button('date').textContent = yearOnly ? date.value.slice(0,4) : inlineMemory() && narrow.matches ? 'Date' : isNaN(day) ? 'Set date' :
        day.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',...(day.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})})+(entryTime.value ? ' · '+entryTime.value : '')
      if (newRow) {
        const stamp = newRow.querySelector('time')
        stamp.dateTime = date.value
        stamp.innerHTML = timelineStamp(date.value, journalTime({journal:true, raw:{entryTime:entryTime.value}}))
      }
      if (form.closest('.le-inline-story')) {
        const time = journalTime({journal:true,raw:{entryTime:entryTime.value}})
        $('.le-inline-story .le-cats:not(.page-summary)').textContent = yearOnly ? 'Yearly note' : [isNaN(day) ? '' : day.toLocaleDateString('en-US',{month:'short',day:'numeric'}),time].filter(Boolean).join(' · ')
      }
      box.toggleAttribute('data-empty', !box.textContent.trim())
      if (event?.target !== box) refreshSummary()
    }
    form.addEventListener('input',refresh)
    refresh()
    const panels = {date:pair,place,...sections}
    if (newRow) {
      button('format').remove()
      if (bar) bar.hidden = true
    } else if (!browser && bar) {
      button('format').hidden = true
      bar.hidden = false
    } else if (bar) panels.format = bar
    else button('format').hidden = true
    function finishPicker(dialog) {
      // A delayed close event must never submit a replacement editor.
      if (dialog.returnValue === 'done' && form.isConnected && state.view === 'edit' && isJournalEditor()) {
        return save()
      }
    }
    function openPicker(name) {
      const content = sections[name]
      const title = 'Select people'
      const trigger = button(name)
      const marker = document.createComment(name + ' picker')
      const dialog = document.createElement('dialog')
      dialog.className = 'lp-browser lp-' + name + '-only'
      dialog.setAttribute('aria-label',title)
      dialog.innerHTML = '<div class="lp-top"><strong>' + title + '</strong><button type="button" autofocus>Done</button></div>'
      show(null)
      content.replaceWith(marker)
      content.hidden = false
      dialog.append(content)
      form.append(dialog)
      const input = content.querySelector('#le-person-query')
      if (input) input.placeholder = 'Search or add a person'
      trigger.setAttribute('aria-expanded','true')
      dialog.querySelector('button').onclick = () => {
        if (input?.value.trim()) {
          input.focus()
          content.querySelector('#le-person-hint').textContent = 'Choose a person, add the name, or clear the search.'
          return
        }
        dialog.close('done')
      }
      dialog.onclose = () => {
        content.hidden = true
        input?.removeAttribute('placeholder')
        marker.replaceWith(content)
        dialog.remove()
        trigger.setAttribute('aria-expanded','false')
        trigger.focus({preventScroll:true})
        finishPicker(dialog)
      }
      dialog.showModal()
      input?.dispatchEvent(new Event('browsePeople'))
    }
    function openTool(name) {
      if (inlineMemory()) {
        show(name)
        if (name === 'tags' && !groups.tags.querySelector('.lp-inline')) groups.tags.querySelector('.lp-browse')?.click()
        if (name === 'people') $('#le-person-query').dispatchEvent(new Event('browsePeople'))
        return
      }
      if (name === 'people') return openPicker(name)
      const browse = name === 'tags' && groups.tags.querySelector('.lp-browse')
      if (!browse) return show(name)
      const trigger = button('tags')
      trigger.setAttribute('aria-expanded','true')
      browse.click()
      document.querySelector('dialog.lp-browser[open]')?.addEventListener('close', event => {
        trigger.setAttribute('aria-expanded',String(!groups.tags.hidden))
        finishPicker(event.currentTarget)
      }, {once:true})
    }
    function show(name) {
      for (const [key,element] of Object.entries(panels)) {
        element.hidden = key !== name
        button(key).setAttribute('aria-expanded',String(!element.hidden))
      }
      options.hidden = !Object.hasOwn(sections,name)
      if (inlineMemory()) {
        form.querySelector('.page-capture[open]')?.close()
        if (name) $('.le-detail-header').scrollIntoView({block:'start'})
      } else if (!options.hidden) options.scrollIntoView({block:'start'})
      else scroller.scrollTop = 0
      results.hidden = name !== 'place'
      if (name === 'place') {
        main.querySelector('.le-memory-map')?.replaceChildren()
        journalPlace.focus()
        lookupPlace()
      } else {
        resetPlace()
        const map = main.querySelector('.le-memory-map')
        if (map) {
          map.innerHTML = inlineMap({raw:{...editor.raw,journalPlace:journalPlace.value,journalPin:editor.location.pin}})
        }
        mountMap(map || results)
      }
    }
    show(!newRow && !inlineMemory() && !browser && bar ? 'format' : null)
    for (const [key,element] of Object.entries(panels)) {
      button(key).onmousedown = e => e.preventDefault()
      button(key).onclick = () => openTool((!inlineMemory() && ['tags','people'].includes(key)) || element.hidden ? key : null)
    }
    if (panels.format) {
      // WebKit may blur the body before Aa receives even pointerdown.
      // Track the last editing position while typing, then restore it
      // after the toolbar has changed the layout.
      const toggle = button('format')
      let caret
      function rememberCaret() {
        const selection = window.getSelection()
        if (!selection.rangeCount || !box.contains(selection.getRangeAt(0).commonAncestorContainer)) return
        caret = selection.getRangeAt(0).cloneRange()
      }
      for (const name of ['input','keyup','pointerup','beforeinput']) box.addEventListener(name, rememberCaret)
      toggle.addEventListener('pointerdown', event => {
        if (event.button !== 0) return
        rememberCaret()
        event.preventDefault()
      })
      toggle.addEventListener('click', () => {
        const range = caret
        if (!range || !box.contains(range.commonAncestorContainer)) return
        box.focus({preventScroll:true})
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
      })
    }
    const reveal = message => {
      const warning = form.querySelector('.le-error')
      form.prepend(warning)
      if (/date|time/i.test(message)) return show('date')
      if (/life area|tag|person|people/i.test(message)) {
        show(/person|people/i.test(message) ? 'people' : areaPanel && /life area/i.test(message) ? 'areas' : 'tags')
        options.prepend(warning)
        return
      }
      if (!form.elements.title.value.trim()) return form.elements.title.focus()
      if (!date.value || (isJournalEditor() && !entryTime.value)) return show('date')
      if ($('#le-person-query[aria-invalid=true]')) show('people')
      else if (!form.elements.entryTags.value.trim()) show('tags')
    }
    form.revealInvalid = reveal
    if (browser) return
    if (window.lifeMacPicker) box.closest('.le-field').before(extras)
    const previews = document.createElement('div')
    previews.className = 'page-previews'
    box.closest('.le-field').after(previews)
    function attachmentChanged() {
      form.dispatchEvent(new Event('input',{bubbles:true}))
      // A completed picker or unlink is a discrete edit, with no typing delay.
      if (editTimer) flushEdit()
      // Queue the durable edit before requesting full-resolution thumbnails.
      if (window.lifeMacPicker && inlineMemory()) {
        requestAnimationFrame(() => { if (form.isConnected) renderFiles() })
      } else renderFiles()
    }
    function renderFiles() {
      const imported = editor.imported
      previews.innerHTML = mediaGrid({...editor.raw, journalPlace:'', appleResources:imported, journalFiles:files}, true)
      loadMedia(previews)
      for (const remove of previews.querySelectorAll('.le-unlink')) {
        remove.onclick = () => {
          photoTime(1)
          const index = Number(remove.dataset.index)
          if (index < imported.length) imported.splice(index,1)
          else files.splice(index - imported.length,1)
          attachmentChanged()
        }
      }
      button('photo').classList.toggle('filled',!!previews.querySelector('img') || files.some(name => /[.](png|jpe?g|heic|gif)$/i.test(name)))
      extras.hidden = !files.length
      extras.textContent = files.length ? 'Attachments sync after saving.' : ''
    }
    renderFiles()
    button('photo').onclick = photoChooser(form, button('photo').title, dialog => {
      if (inlineMemory()) {
        show(null)
        panel.after(dialog)
        dialog.show()
      } else dialog.showModal()
    }, (names, dialog) => {
      files.push(...names)
      attachmentChanged()
      dialog.close()
    })
  }

  main.addEventListener('click', async event => {
    const button = event.target.closest('.le-remove-photo')
    if (!button || state.view !== 'timeline' || browser) return
    event.stopPropagation()
    const {entry,field,slot,file} = button.dataset
    if (!['appleResources','journalFiles'].includes(field)) return
    const expected = field === 'appleResources' ? '../Resources/' + file : file
    const files = get(entry)?.raw[field]
    const stale = () => notify('Photos changed. Select the photo again.')
    if (files?.[slot] !== expected) return stale()
    const label = button.previousElementSibling.getAttribute('aria-label')
    if (editor && !await leaveDraft(false)) return
    confirmDeletion(label, 'Remove this photo from the entry on all synced devices? The original file will stay intact.',
      'Remove photo', async () => {
        const raw = get(entry)?.raw
        if (saving || editor || state.view !== 'timeline' || !raw || !Journal.equal(raw[field], files)) return stale()
        const remaining = files.slice()
        remaining.splice(Number(slot), 1)
        try {
          photoTime(1)
          await replica.enqueue(Journal.patch(raw, {[field]:remaining}))
          replica.sync(true)
        } catch { notify('Couldn’t remove this photo. Please try again.') }
      })
  })

  function timelinePhoto(item) {
    const raw = item.raw
    const open = photoChooser(main, 'Add photo', dialog => {
      dialog.setAttribute('aria-label','Add photo')
      dialog.addEventListener('close', () => dialog.remove(), {once:true})
      dialog.showModal()
    }, (names, dialog, status) => {
      const journalFiles = [...(raw.journalFiles ?? []), ...names]
      return saveTimelineSelection(dialog, raw, {journalFiles}, message => { status.textContent = message })
    })
    open()
  }

  function photoChooser(host, title, present, accept) {
    const dialog = document.createElement('dialog')
    dialog.className = 'page-capture'
    dialog.innerHTML = '<strong></strong><p>Attachments sync after saving. Up to 12 MB each.</p><video muted playsinline autoplay hidden></video><p role="status"></p><button type="button" class="record" hidden></button><button type="button" class="choose">Choose file</button><button type="button" class="cancel">Cancel</button>'
    host.append(dialog)
    const video = dialog.querySelector('video'), status = dialog.querySelector('[role=status]')
    const record = dialog.querySelector('.record'), choose = dialog.querySelector('.choose')
    // Keep the input mounted while iOS Photos or Files covers the web view.
    const attachmentInput = document.createElement('input')
    attachmentInput.type = 'file'
    attachmentInput.hidden = true
    attachmentInput.oninput = event => event.stopPropagation()
    dialog.append(attachmentInput)
    let stream, recorder, generation = 0
    function stop() {
      generation++
      attachmentInput.onchange = null
      attachmentInput.value = ''
      if (recorder?.state === 'recording') recorder.stop()
      stream?.getTracks().forEach(track => track.stop())
      video.srcObject = stream = recorder = null
    }
    dialog.onclose = stop

    dialog.querySelector('.cancel').onclick = () => dialog.close()
    async function addAttachments(load,token) {
      const active = () => dialog.open && token === generation && dialog.isConnected
      if (!active()) return
      choose.disabled = record.disabled = true
      status.textContent = 'Adding…'
      try {
        const items = await load(active)
        if (!active() || !items.length) return
        const names = items.map(item => item.name).filter(Boolean)
        const failed = items.length - names.length
        if (!names.length) {
          status.textContent = items.some(item => item.error === 'size')
            ? 'Choose a nonempty file up to 12 MB.'
            : 'Could not add the selected files. Check the format and try again.'
          return
        }
        for (const item of items) if (item.name) preparePhoto(item.name,item.preview)
        await accept(names,dialog,status)
        if (failed) notify('Added '+names.length+' of '+items.length+'. Check file format and the 12 MB limit per file.')
      } catch { status.textContent = 'Could not add this file. Try another.' }
      finally { choose.disabled = record.disabled = false }
    }
    async function storeAttachment(blob,ext,active) {
      if (!blob?.size || blob.size > 12*1024*1024) return {error:'size'}
      try {
        const data = await new Promise((resolve,reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.onerror = reject
          reader.readAsDataURL(blob)
        })
        if (!active()) return {}
        const name = await native({op:'journalAttachment',data,ext})
        return {name}
      } catch { return {error:'read'} }
    }
    function attach(blob,ext,token) {
      return addAttachments(async active => [await storeAttachment(blob,ext,active)],token)
    }
    return () => {
      if (dialog.open) return dialog.close()
      const mode = 'photo'
      const audio = mode === 'audio'
      const token = ++generation
      dialog.querySelector('strong').textContent = title
      status.textContent = ''
      video.hidden = true
      record.hidden = mode === 'photo' || !navigator.mediaDevices?.getUserMedia
      record.textContent = audio ? 'Start recording' : 'Open camera'
      choose.hidden = false
      const input = attachmentInput
      input.accept = audio ? '.m4a,.wav,.mp3' : 'image/*'
      if (mode === 'camera') input.setAttribute('capture','environment')
      else input.removeAttribute('capture')
      choose.textContent = audio ? 'Choose audio' : mode === 'photo' ? 'Choose photos' : 'Choose picture'
      choose.onclick = () => {
        if (window.lifeMacPicker) return addAttachments(async () => {
          const result = await native({op:'pickAttachment',audio})
          if (!audio && !result.cancelled) photoTime(0,Number(result.items?.[0]?.selected ?? result.selected) || Date.now())
          return result.cancelled ? [] : result.items ?? [result]
        },token)
        input.value = ''
        input.multiple = mode === 'photo'
        input.onchange = event => {
          event.stopPropagation()
          if (!audio) photoTime(0)
          return addAttachments(async active => {
            const results = []
            for (const file of input.files) {
              if (!active()) break
              const ext = file.name.split('.').pop().toLowerCase().replace(/^jpg$/,'jpeg')
              const allowed = audio ? ['m4a','wav','mp3'] : ['jpeg','png','gif','heic']
              results.push(allowed.includes(ext) ? await storeAttachment(file,ext,active) : {error:'format'})
            }
            return results
          },token)
        }
        input.click()
      }
      record.onclick = async () => {
        if (recorder) { recorder.stop(); record.hidden = true; return }
        if (stream) {
          if (!video.videoWidth) return
          const canvas = document.createElement('canvas')
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
          canvas.getContext('2d').drawImage(video,0,0)
          canvas.toBlob(blob=>attach(blob,'jpeg',token),'image/jpeg',0.9)
          return
        }
        try {
          record.disabled = true
          const source = await navigator.mediaDevices.getUserMedia(audio ? {audio:true} : {video:{facingMode:'environment'}})
          if (!dialog.open || token !== generation) return source.getTracks().forEach(track=>track.stop())
          stream = source
          if (audio) {
            const chunks = []
            recorder = new MediaRecorder(stream,{mimeType:'audio/mp4'})
            recorder.ondataavailable = e => chunks.push(e.data)
            recorder.onstop = () => {
              source.getTracks().forEach(track=>track.stop())
              attach(new Blob(chunks,{type:'audio/mp4'}),'m4a',token)
            }
            recorder.start()
            const current = recorder
            setTimeout(() => { if (current.state === 'recording') current.stop() }, 300000)
            record.textContent = 'Stop and attach'
            status.textContent = 'Recording… Up to 5 minutes.'
          } else {
            video.hidden = false
            video.srcObject = source
            record.textContent = 'Take photo'
          }
          choose.hidden = true
        } catch {
          stream?.getTracks().forEach(track=>track.stop())
          stream = recorder = null
          status.textContent = 'Capture unavailable. Check permissions or choose a file.'
        } finally { record.disabled = false }
      }
      present(dialog)
    }
  }

  function create() {
    const mode = inlineMemory() ? 'edit' : state.view
    const item = ['edit', 'lesson'].includes(mode) ? get(state.ref) : undefined
    const journal = isJournalEditor()
    if (journal || inlineMemory()) draftKey = item ? 'edit:' + item.id : state.seed?.reviewPeriod ? reviewKey(state.seed.reviewPeriod) : 'new'
    if(mode==='new' && state.seed?.decision)draftKey='decision:new'
    if(mode==='edit' && item?.raw.decision)draftKey='decision:'+item.id
    const draft = draftKey && drafts[draftKey]
    if (draft) {
      for (const name of [...draft.originalAreas, ...draft.areas])
        if (!areas.includes(name)) areas.push(name)
    }
    selected = item ? [...item.manualTags] : !journal && state.view === 'new' && state.ref !== '' ? [Number(state.ref)] : []
    const period = mode === 'reflect' ? state.ref : state.period
    editor = window.JournalEditor({
      decorateArea(element, caption, name) {
        const id = areas.indexOf(name)
        element.setAttribute('style', badgePaint(id))
        caption.insertAdjacentHTML('afterbegin', areaIcon(id))
      },
      esc,
      btn,
      cover: state.timelineEdit ? () => {} : cover,
      areas,
      selected,
      tagAreas,
      story: item,
      period,
      text: reflections[period],
      today: today(),
      journal, inline: inlineMemory(), draft, draftLocation, seed: state.seed,
      candidates: stories.filter(x => x !== item),
      reflectionQuestions, reviewKinds, reviewEntries, quarterSnapshot,
      mode,
    })
    if (!browser && mode === 'new' && journal && !state.seed?.reviewPeriod && !draft?.reviewPeriod) {
      app.dataset.view = 'timeline'
      return `<section class="le-stream"><article class="le-story le-prose le-new-note" style="${ac(0)}">
        <time class="le-date"></time><div class="le-item">${editor.html}</div></article></section>`
    }
    return editor.html
  }
  function refForm() {
    return create()
  }
  let snapshot
  if (!browser) replica.onVerified = async () => {
    snapshot = null
    if (window.lifeFastCache && state.view === 'timeline') {
      // A dashboard receipt must not keep the next live edit waiting.
      const revision = replica.cache.revision
      native({op:'dashboard'}).then(result => {
        if (revision === replica.cache.revision && result?.status === 200 && result.value?.rows)
          snapshot = {...result.value,fetched:Date.now()}
      }).catch(() => {})
      return
    }
    try {
      const result = await native({ op: 'dashboard' })
      if (result?.status === 200 && result.value?.rows)
        snapshot = { ...result.value, fetched: Date.now() }
    } catch { /* Metadata outages must never interrupt journal sync. */ }
  }
  function dashboard(verified) {
    const d = snapshot
    const age = d ? (Date.now() - d.fetched) / 1000 : Infinity
    let matched = d?.server === replica.cache.revision
    let waiting = replica.cache.pending.length > 0 || replica.cache.revision < d?.server
    let fresh = !!verified && age >= 0 && age < 120 && navigator.onLine !== false
    const time = t => t ? esc(new Date(t * 1000).toLocaleString()) : 'Unknown'
    const devices = ['mac', 'iphone'].map(key => {
      const row = d?.rows[key]
      const behind = row && row.revision < d.server
      const confirmed = row?.clean === true && row.success > 0 &&
        row.success === row.checked && row.revision === d.server
      const recent = confirmed && row.checked <= d.now && d.now - row.checked + age < 120
      if (behind || row?.clean === false) waiting = true
      if (!confirmed) matched = false
      if (!recent) fresh = false
      const state = !row ? 'Unknown' : behind ? 'Behind' : !row.clean ? 'Pending changes' :
        !confirmed ? 'Unverified' : recent ? 'Confirmed' : 'Last confirmed'
      return `<h3>${key === 'mac' ? 'Mac' : 'iPhone'} · ${esc(row?.revision ?? '—')} · ${state}</h3>
        <p>Last successful sync · ${time(row?.success)}<br>Silent push received · ${time(row?.received)}</p>`
    }).join('')
    const status = waiting ? '<strong style="color:#956000">● Awaiting synchronization</strong>' :
      !matched ? '<strong>Confirmation unavailable</strong>' :
      fresh ? '<strong style="color:#197447">✓ Fully synchronized</strong>' :
      '<strong style="color:#656565">○ Last confirmed synchronized</strong>'
    const detail = waiting ? 'A revision is behind or changes are waiting to upload.' :
      !matched ? 'Sync now to check both devices.' :
      'Both devices confirmed this revision by ' + time(Math.max(d.rows.mac.success, d.rows.iphone.success)) +
        (fresh ? '.' : '. Newer offline edits may still be waiting.')
    return `<section class="le-block"><h2>Sync Dashboard</h2>
      ${status}<p>${detail}</p>
      <p>Server revision ${esc(d?.server ?? '—')} · Checked ${time(d?.now)}</p>${devices}</section>`
  }
  function syncView() {
    const { data, conflicts } = replica.view,
      cache = replica.cache
    conflictSnapshot = conflicts
    const verified = replica.mode === 'Up to date' && !cache.pending.length &&
      replica.serverRevision === cache.revision && replica.lastSync
    cover('Journal sync', verified ? 'Local copy up to date' :
      cache.pending.length && replica.mode === 'Up to date' ? 'Changes pending' : replica.mode)
    const receipt = replica.background
    const status = browser ? '' : `<p>Local revision ${cache.revision} · Last server revision ${replica.serverRevision ?? 'Unknown'}</p>
      <p>Pending uploads ${cache.pending.length} · Pending downloads ${verified ? '0 at last check' : 'Checking on next sync'}</p>
      <p>Background sync · ${replica.paired ? 'Automatic when available' : 'Connect device first'}</p>
      ${receipt?.time ? `<p>Last background check · ${esc(new Date(receipt.time).toLocaleString())} · Revision ${esc(receipt.revision)}</p>` : ''}`
    const summary = cache.revision
      ? `<section class="le-block"><h2>${memories(stories.length)}</h2><p>${data.events.filter((x) => Journal.hidden(x, data) && !x.archived).length} hidden · ${data.events.filter((x) => x.archived).length} archived · Revision ${cache.revision}</p><p>${num(cache.pending.length, 'change')} waiting to sync</p></section>`
      : ''
    const when = replica.lastSync ? 'Last synced ' + new Date(replica.lastSync).toLocaleString() : ''
    const recoverable = data.events.filter((e) => e.archived && !e.duplicateOf && !Journal.hidden(e, data))
    const days = (e) => Math.ceil(30 - (Date.now() - Date.parse(e.deletedAt)) / 86400000)
    const recent = recoverable.filter((e) => days(e) > 0)
    const archived = recoverable.filter((e) => !(days(e) > 0))
    const trash = recent.length ? `<details class="le-cue"><summary>Recently deleted (${recent.length})</summary>
      <p class="le-mini">After 30 days, these entries move to Archived memories.</p>
      ${recent.map(e => `<div class="le-recent"><div>${esc(e.date)} · ${esc(e.title || e.notes?.slice(0, 80) || e.area)}
      <p class="le-mini">${num(days(e), 'day')} until archived</p></div>${btn('restore', 'Restore', 'le-ghost', e.id)}</div>`).join('')}</details>` : ''
    const restore = archived.length
      ? `<details class="le-cue"><summary>Archived memories (${archived.length})</summary>${archived.map((e) => `<div class="le-split le-cue"><span>${esc(e.date.slice(0, 4))} · ${esc(e.title || e.notes?.slice(0, 60) || e.area)}</span>${btn('restore', 'Restore', 'le-ghost', e.id)}</div>`).join('')}</details>`
      : ''
    const value = (x) =>
      esc(x == null || x === '' ? 'Empty' : typeof x === 'object' ? JSON.stringify(x) : String(x))
    const pendingSummary = record => {
      const rows = record.level
        ? [['Review', record.level+' · '+record.date],['Life satisfaction',record.overall+'/10'],
          ...LifeAssessment.areas.map(a=>[a.name,record.scores[a.id]===null?'N/A':record.scores[a.id]+'/10'])]
        : [['Dimension',record.dimension],['Year',record.annual],['Quarter',record.quarter],
          ['Month',record.month],['Due',record.due],['Week',record.week],['Action',record.task],['Date',record.date]]
      return rows.filter(([,v])=>v).map(([k,v])=>'<p><strong>'+esc(k)+'</strong> · '+esc(v)+'</p>').join('')
    }
    const review = conflicts
      .map(
        (c, i) => c.goalLinkError?
          '<section class="le-saved"><h3>'+esc(c.mine?.title || 'Goal link')+'</h3><p>'+esc(c.goalLinkError)+'</p>'+
          '<details><summary>Review my pending edit</summary><blockquote>'+value(c.mine)+'</blockquote></details>'+
          btn('theirs','Discard pending edit','le-ghost',i)+'</section>':
          replica.cache.pending[c.index]?.type==='deleteGoal'?
          '<section class="le-saved"><h3>'+esc(c.other.title)+'</h3><p>This goal changed on another device. It was kept. Review the updated goal before deleting it again.</p>'+
          btn('theirs','Keep updated goal','le-ghost',i)+'</section>':
          replica.cache.pending[c.index]?.type==='goal' && c.field==='id'?
          '<section class="le-saved"><h3>'+esc(c.mine.title)+'</h3><p>This goal was deleted on another device. Copy any edits you want to keep before discarding them.</p>'+
          '<details><summary>Review my pending edit</summary><blockquote>'+value(c.mine)+'</blockquote></details>'+
          btn('theirs','Discard pending edit','le-ghost',i)+'</section>':
          ['compassPlan','lifeAssessment'].includes(replica.cache.pending[c.index]?.type)?
          '<section class="le-saved"><h3>'+(replica.cache.pending[c.index].type==='compassPlan'?'My priorities':'Life Assessment')+'</h3>'+
          '<p>Another device saved a change first. Using the synced version discards this pending edit.</p>'+
          '<details><summary>Review my pending edit</summary>'+pendingSummary(c.mine)+'</details>'+
          btn('theirs','Use synced version','le-ghost',i)+'</section>':
          replica.cache.pending[c.index]?.type==='financialPlan'?
          '<section class="le-saved"><h3>Private financial record</h3><p>Conflicting versions · Contents hidden</p>'+btn('mine','Use mine','le-go',i)+btn('theirs','Use synced version','le-ghost',i)+'</section>':
          `<section class="le-saved"><h3>${esc(c.mine?.title || get(c.id)?.title || c.id)} · ${['book','reading'].includes(replica.cache.pending[c.index]?.type) ? 'My Bookshelf' : replica.cache.pending[c.index]?.type === 'legacy' ? 'Life Story' : replica.cache.pending[c.index]?.type === 'relationship' ? 'Relationships' : replica.cache.pending[c.index]?.type === 'values' ? 'Values & Principles' : replica.cache.pending[c.index]?.type === 'focus' ? 'Daily or weekly plan' : replica.cache.pending[c.index]?.type === 'dashboardSetting' ? 'Compass' : replica.cache.pending[c.index]?.type === 'priorities' ? 'Targets' : replica.cache.pending[c.index]?.type === 'commitment' ? 'Commitment' : replica.cache.pending[c.index]?.type === 'finalReview' ? '12-Week Review' : replica.cache.pending[c.index]?.type === 'cycleReview' ? 'Weekly Review' : replica.cache.pending[c.index]?.type === 'tacticCheck' ? 'Weekly Scorecard' : replica.cache.pending[c.index]?.type === 'twelveWeekPlan' ? '12-Week Plan' : replica.cache.pending[c.index]?.type === 'vision36' ? '36-Month Vision' : replica.cache.pending[c.index]?.type === 'goal' ? 'Life Vision &amp; Goals' : esc(c.field || 'Reflection')}</h3><p>This device</p><blockquote>${value(c.mine)}</blockquote><p>Synced version</p><blockquote>${value(c.other)}</blockquote><div class="le-row">${c.field === 'id' ? '' : btn('mine', 'Use mine', 'le-go', i)}${btn('theirs', 'Use synced version', 'le-ghost', i)}</div></section>`,
      )
      .join('')
    return `<div class="le-length le-sync">${browser ? '' : dashboard(verified)}${summary}${status}<p>${esc(when)}</p>
 <div class="le-row">${!replica.paired && replica.ready ? btn('pair', 'Connect device', 'le-go') : ''}${btn('retry', I('sync') + 'Sync now', 'le-ghost')}</div>
 ${review}${recovery.controls()}${recoverToolDrafts()}${trash}${restore}<p class="le-mini">Your iPhone, Mac and paired Personal website use the same private journal. ${browser ? 'This browser needs a connection to save changes.' : 'Changes save on this device first.'}</p>
 ${browser ? '<button type="button" class="le-ghost" id="web-signout">Disconnect browser</button>' : ''}</div>`
  }
  function banner() {
    const el = $('#le-banner')
    if (!replica.cache.revision || state.view === 'sync') {
      el.innerHTML = ''
      return
    }
    // Timeline already confirms saves with a floating status message.
    const timeline = !browser && state.view === 'timeline'
    el.classList.toggle('le-floating-warning', timeline)
    const pending = replica.cache.pending.length
    const trouble = !['Up to date', 'Syncing…', 'Checking for changes'].includes(replica.mode)
    const message = replica.view.conflicts.length
      ? 'Review overlapping edits'
      : trouble
        ? replica.mode
        : pending && !timeline
          ? 'Saved on this device'
          : ''
    el.innerHTML = message ? btn('sync', esc(message) + I('right', 14), 'le-link') : ''
  }
  // A fixed scrollTop alone loses the reading position when a newer story
  // changes height. Remember visible stories in order in case one is removed.
  function timelinePosition() {
    if (browser || state.view !== 'timeline' || scroller.scrollTop <= 0) return
    const viewport = scroller.getBoundingClientRect()
    const visible = new Map()
    for (const title of main.querySelectorAll('.le-story .le-open')) {
      const rect = title.closest('.le-story').getBoundingClientRect()
      if (rect.top >= viewport.bottom) break
      if (rect.bottom > viewport.top) visible.set(title.dataset.value, rect.top - viewport.top)
    }
    return visible
  }

  function restoreTimelinePosition(visible) {
    if (!visible?.size || state.view !== 'timeline') return
    const titles = new Map(Array.from(main.querySelectorAll('.le-story .le-open'), el => [el.dataset.value, el]))
    for (const [id, top] of visible) {
      const story = titles.get(id)?.closest('.le-story')
      if (!story) continue
      scroller.scrollTop += story.getBoundingClientRect().top - scroller.getBoundingClientRect().top - top
      break
    }
  }

  // Keep the editor attached so WebKit retains the caret, composition and
  // undo history. Remote changes to other cards must still be visible.
  function refreshAroundEditor() {
    const stream = main.querySelector('.le-stream')
    const active = textSurface?.box.closest('.le-story') || stream?.querySelector('.le-inline-story')
    if (!active || active.parentNode !== stream) return
    const position = timelinePosition()
    const top = active.getBoundingClientRect().top
    const offset = scroller.scrollTop
    rebuild()
    const next = document.createElement('template')
    next.innerHTML = timeline(true)
    const slot = next.content.querySelector('[data-active-story]')
    // A remotely deleted or moved entry remains editable until resolved.
    if (!slot) return
    for (const child of [...stream.children]) if (child !== active) child.remove()
    while (slot.previousElementSibling) stream.insertBefore(slot.parentNode.firstElementChild, active)
    while (slot.nextElementSibling) stream.append(slot.nextElementSibling)
    loadMedia(main)
    if (position?.size) restoreTimelinePosition(position)
    else if (offset > 0) scroller.scrollTop += active.getBoundingClientRect().top - top
  }

  function updated() {
    if (!replica.ready) {
      main.innerHTML = `<div class="le-length"><h2>Couldn’t open your journal</h2><p>Unlock this device and try again. Your saved entries have not been changed.</p>${btn('retry', 'Try again', 'le-go')}</div>`
      return
    }
    // Keep the newly decoded card, scroll position and controls intact on
    // receipt. Only a single, exact, server-confirmed attachment change qualifies.
    if (liveCard && replica.cache !== liveCard.base) {
      const {body,revision,event,base} = liveCard
      liveCard = null
      if (body.isConnected && !editor && !saving && state.view === 'timeline' &&
          renderedCache === base && replica.cache.revision === revision &&
          !replica.cache.pending.length && replica.cache.data.events.includes(event) &&
          updateAttachmentIndex(replica.view.data)) {
        for (const button of body.parentElement.querySelectorAll('[data-journal-file]')) {
          if (button.dataset.media === livePreview?.name) loadThumbnail(button)
        }
        return banner()
      }
    }
    // Refresh the picker and captions without replacing the live draft or caret.
    if (renderedCache !== replica.cache)
      main.querySelector('.le-tag-picker')?.dispatchEvent(new Event('journal-catalog'))
    if (editor && renderedCache !== replica.cache) {
      if (!saving && state.view === 'timeline' && state.timelineEdit &&
          !replica.cache.pending.length && !pendingEdits.has(draftKey)) refreshAroundEditor()
      const data = replica.view.data
      explorerLabels = window.circleLabels(data)
      if (!browser) circleLabels = explorerLabels
      for (const el of main.querySelectorAll('[data-profile-name]')) {
        const name = el.dataset.profileName
        el.textContent = PeopleMerge.resolve(data,name)
      }
    }
    if(['weeklyReview','finalReview'].includes(state.view) && document.activeElement?.closest('.wr-fields, .cr-outcome'))return
    // Refresh synced commitments without remounting the yearly draft or moving its caret.
    const panel = main.querySelector('#year-alignment')
    if (panel && !saving && !editor && renderedCache !== replica.cache) {
      if (panel.alignmentCache === replica.cache) return
      const open = panel.querySelector('details')?.open
      panel.innerHTML = alignmentReview(today())
      panel.alignmentCache = replica.cache
      const details = panel.querySelector('details')
      if (details && open !== undefined) details.open = open
      return
    }
    if(activeWriting() || main.querySelector('[data-local-form]'))return
    if ((state.view==='fwEvening'&&$('#fw-form')) || renameField?.isConnected || saving || editor || state.editVision || state.cycleEdit || ['lifeAssessment','lifePlan','lsEditor','bkBuilder','haEditor','fiEditor','xpEditor','drEditor','rhEditor','wbEditor','ttPlan','ttMap'].includes(state.view)) return
    if (state.view === 'merge' && renderedCache !== replica.cache && $('#lm-confirm'))
      state.mergeMessage = 'Your journal changed. Review the latest memories before confirming again.'
    if (renderedCache !== replica.cache || state.view === 'sync' || !replica.cache.revision) {
      const before = scroller.scrollTop
      const position = timelinePosition()
      const inputSelector = state.view === 'people' ? '#le-people-filter' : '#le-query'
      const focused = $(inputSelector) === document.activeElement
      const caret = focused ? $(inputSelector).selectionStart : null
      rebuild()
      if (firstLoad && replica.cache.revision) {
        firstLoad = false
        if (browser && location.hash === '#merge-people') {
          home('people')
          change('merge')
          window.history.replaceState(null, '', location.pathname + location.search)
        } else home('today')
      }
      render(before)
      restoreTimelinePosition(position)
      if (focused && $(inputSelector)) {
        $(inputSelector).focus({ preventScroll: true })
        $(inputSelector).setSelectionRange(caret, caret)
      }
    } else banner()
  }
  let textSurface
  function releaseTextSurface() {
    if (!textSurface) return
    const {controller,host,bar} = textSurface
    controller.abort()
    host.remove()
    for (const button of bar.children) button.removeAttribute('aria-pressed')
    textSurface = null
  }

  function bindTimelineBody(box) {
    if (textSurface?.box === box) return
    const id = box.dataset.timelineBody
    const item = box.closest('.le-item')
    const anchor = item.querySelector(browser ? '[data-do=edit]' : '[data-do=bookmark]')
    if (!anchor || !get(id) || saving) return
    if (textSurface) {
      if (editTimer) flushEdit()
      releaseTextSurface()
      editor = null
      draftKey = null
      undo()
    }
    change('timeline',id)
    state.timelineEdit = true
    const host = document.createElement('div')
    host.hidden = true
    host.innerHTML = create()
    main.append(host)
    const controller = new AbortController()
    const bar = browser ? browser.timelineMenu(box, controller.signal, () => run('save'), !!drafts[draftKey]) :
      item.querySelector('.le-format')
    textSurface = {box,bar,host,controller}
    // Reuse the journal form's validation, rich text codec and conflict-aware
    // draft/save paths without swapping the visible card for that form.
    editor.mount(personIndex,replica.cache.data.peopleAliases,
      name => PeopleMerge.resolve(replica.cache.data,name),{box,bar,signal:controller.signal})
    host.querySelector('form').addEventListener('input', autosave)
    const saveText = anchor.cloneNode(false)
    saveText.dataset.do = 'save'
    if (browser) saveText.textContent = 'Save text'
    else {
      saveText.innerHTML = I('check',19)
      saveText.title = 'Save text'
      saveText.setAttribute('aria-label',saveText.title)
    }
    anchor.before(saveText)
    controller.signal.addEventListener('abort', () => saveText.remove(), {once:true})
  }
  main.addEventListener('focusin', event => {
    if (event.target.matches('[data-timeline-body]')) bindTimelineBody(event.target)
  })
  if (!browser) main.classList.add('le-native-timeline')
  if (window.lifeMacPicker) {
    main.classList.add('le-mac-timeline')
    // Leave WebKit's standard editing and lookup menu intact.
    const editable = box => (box.contentEditable ?? box.getAttribute('contenteditable')) === 'true'
    let context
    document.addEventListener('contextmenu', event => {
      context = null
      const box = event.target.closest('[data-timeline-body], .le-note-editor')
      if (box && main.contains(box) && editable(box) && !saving) {
        const selection = window.getSelection()
        const range = selection.rangeCount && selection.getRangeAt(0).cloneRange()
        box.focus({preventScroll:true})
        const bar = box.hasAttribute('data-timeline-body')
          ? (textSurface?.box === box && textSurface.bar) : box.previousElementSibling
        if (bar && bar.matches('.le-format')) {
          context = {box,bar,range:range && box.contains(range.commonAncestorContainer) ? range : null}
        }
      }
      native({op:'timelineContext', editable:!!context}).catch(() => {})
    }, true)
    window.lifeTimelineFormat = index => {
      if (!context || saving) return
      const {box,bar,range} = context
      context = null
      if (!box.isConnected || !bar.isConnected || !editable(box)) return
      const command = timelineFormatButtons()[index]?.[2]
      const button = bar.querySelector('[data-format-command="'+command+'"]')
      if (!button) return
      box.focus({preventScroll:true})
      if (range && box.contains(range.commonAncestorContainer)) {
        // Insert a break before selected text without replacing it.
        if (command === 'insertParagraph') range.collapse(true)
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
      }
      button.click()
    }
    // WebKit retains the caret while another window is active.
    window.addEventListener('blur', () => main.classList.add('le-window-inactive'))
    window.addEventListener('focus', () => main.classList.remove('le-window-inactive'))
  } else if (!browser) {
    window.lifeTimelineCanFormat = () => !!textSurface?.box.isConnected &&
      document.activeElement === textSurface.box && !saving
    window.lifeTimelineFormat = index => {
      if (window.lifeTimelineCanFormat()) textSurface.bar.children[index]?.click()
    }
  }
  function prepareFormat(event) {
    const button = event.target.closest('[data-do^="quick-style-"]')
    const box = button?.closest('.le-item')?.querySelector('[data-timeline-body]')
    if (!box) return
    if (saving) { event.preventDefault(); event.stopPropagation(); return }
    if (event.type === 'pointerdown') {
      if (event.button !== 0) return
      event.preventDefault()
    }
    if (textSurface?.box !== box) {
      const top = scroller.scrollTop
      box.focus({preventScroll:true})
      const selection = window.getSelection()
      if (!box.contains(selection.anchorNode)) {
        selection.selectAllChildren(box)
        selection.collapseToEnd()
      }
      scroller.scrollTop = top
    }
  }
  main.addEventListener('pointerdown',prepareFormat,true)
  main.addEventListener('dblclick', event => {
    const option = event.target.closest('.rc-page [data-rename-option]')
    if (!option) return
    event.preventDefault()
    relationships().act('rcRenameOption', option.dataset.renameOption)
  })
  main.addEventListener('click',prepareFormat,true)

  // Color only explicit area controls, never a person or free-text tag with the same name.
  const areaControls = [
    'select[name="area"]','select[data-filter="areaFilter"]',
    'select[name="area0"]','select[name="area1"]','select[name="area2"]',
    '#tm-area-filter','#tm-destination','#tm-merge-area','#tm-jump',
    '#tt-editor .le-field:first-of-type select'
  ].join(',')
  function paintAreaSelect(el) {
    const area = el.closest('.cp-view') ? LifeAssessment.areas.find(a=>a.id===el.value)?.journal : el.value
    const paint = areaArt.get(area)
    if (paint) el.style.setProperty('--area-accent',paint[0])
    else el.style.removeProperty('--area-accent')
    el.classList.toggle('le-area-select',!!paint)
  }
  app.addEventListener('change',event=>{
    if (event.target.matches(areaControls)) paintAreaSelect(event.target)
  })
  function render(offset = 0) {
    cancelEditTimer()
    composing = false
    releaseTextSurface()
    if (renderedCache !== replica.cache) rebuild()
    if (!months().includes(state.period))
      state.period = months().find((p) => p.startsWith(state.year)) || months()[0]
    if (!reviewYears().includes(state.year)) state.year = state.period.slice(0, 4)
    const hasData = !!replica.cache.revision
    const v = hasData ? state.view : 'sync'
    if (window.lifeFastCache)
      native({op:'timelineVisible',visible:v === 'timeline'}).catch(() => {})
    if (v === 'person' && !personMap.has(state.ref)) {
      state.ref = PeopleMerge.resolve(replica.cache.data, state.ref)
      if (!byPerson(state.ref).length) {
        home('people')
        return render()
      }
    }
    if ((v === 'read' || v === 'entryHistory') && !get(state.ref)) {
      home('timeline')
      return render()
    }
    if (state.timelineEdit && !get(state.ref)) {
      undo()
      return render(state.offset)
    }
    editor = null
    draftKey = null
    app.removeAttribute("data-page-editor")
    phoneChrome(v)
    app.toggleAttribute('data-timeline-edit', !!state.timelineEdit)
    const memoryTools = inlineMemory() || v === 'read' && !!get(state.ref)?.journal
    app.toggleAttribute('data-memory-tools', memoryTools)
    app.toggleAttribute('data-start', !hasData)
    relatedValues=null
    relatedWork=null
    const previousWeeks=state.weekZoom && main.querySelector('.lw-scroll')
    const weekX=previousWeeks?.scrollLeft,weekY=previousWeeks?.scrollTop
    weekObserver?.disconnect()
    main.innerHTML = renderers[v]()
    main.querySelectorAll(areaControls).forEach(paintAreaSelect)
    const chart=main.querySelector('.lw-chart')
    if(chart){
      if(state.weekZoom){
        weekScale('edit',!previousWeeks)
        if(previousWeeks){
          chart.parentElement.scrollLeft=weekX
          chart.parentElement.scrollTop=weekY
        }
      }
      mountWeekLabels(chart)
    }
    if (v==='twelveWeekPlan') mountCycle()
    if($('#year-writing'))$('#year-writing').originalText=reflections[state.year]??null
    mountFormDraft()
    const autoForm=activeWriting()
    if(autoForm){
      for(const button of autoForm.querySelectorAll('button[data-do]')){
        if(button.dataset.do===writingAction())button.textContent='Done'
        if(['back','focusCancel'].includes(button.dataset.do)&&button.textContent==='Cancel')button.textContent='Back'
        if(button.dataset.do.endsWith('Discard')&&!drafts[writingKey()])button.hidden=true
      }
    }
    if (v === 'tagManager') {
      manager().filterBrowser()
      for (const el of main.querySelectorAll('[data-tm-art]')) paintTagArea(el,el.dataset.tmArt)
      for (const el of main.querySelectorAll('.tm-browse section[data-section], [data-tm-tint]')) {
        const area = el.dataset.section || el.dataset.tmTint
        if (area) el.style.setProperty('--tag-area', tagAreaPaint(area)[0])
      }
    }
    if (memoryTools && !editor) mountMemoryToolbar()
    if (v==='lifeAssessment'||v==='lifePlan') mountCompass()
    void refreshReminders()
    mountMap(main)
    void loadMedia(main)
    if(v.startsWith("bk")||v==="bookshelf"||v==="dashboard") bookshelf().mount(main)
    if(v==='today'||v.startsWith('fw')) lifeFocus().restore()
    recovery.mount()
    editor?.mount(personIndex, replica.cache.data.peopleAliases, name => PeopleMerge.resolve(replica.cache.data, name))
    mountTagSuggestions()
    if (editor && $('.page-options')) {
      if (!memoryTools && !state.direct) $('#le-editor [name=title]').focus({preventScroll:true})
      app.setAttribute('data-page-editor','')
      mountWritingPage()
    }
    if (v === 'planEditor' || v === 'goalEditor') {
      const links = $('#le-plan-links')
      links.ontoggle = () => { if (links.isConnected) state.sourcesOpen = links.open }
    }
    if (state.direct && editor) {
      const direct = state.direct
      $('#le-editor').addEventListener('input', () => { direct.changed = true })
    }
    if (draftKey) {
      $('#le-editor').addEventListener('input', autosave)
      if (!draftsReadable) $('#le-draft-status').textContent = 'Draft unavailable. Save before leaving.'


    }
    if (v === 'merge')
      window.JournalMergeView({
        root: $('#le-merge'),
        state,
        data: replica.view.data,
        revision: replica.cache.revision,
        people: personIndex,
        matches: state.rename ? null : matches(),
        markPair,
        displayDate,
        byPerson,
        get,
        esc,
        icon: I,
        confirm: confirmMerge,
        scrollTop: () => {
          scroller.scrollTop = 0
        },
      })
    banner()
    if (v === 'search') results()
    positionBackButton()
    scroller.scrollTop = offset
    if (state.revealEntry) {
      const target = Array.from(main.querySelectorAll('.le-story-heading .le-open'))
        .find(button => button.dataset.value === state.revealEntry)
      delete state.revealEntry
      if (target && target.getBoundingClientRect().bottom > scroller.getBoundingClientRect().bottom)
        target.closest('.le-story').scrollIntoView({block:'start'})
    }
    if (editor && state.direct) focusDirect(state.direct)
    requestAnimationFrame(landscape)
  }

  async function save() {
    if (!editor || saving) return
    if (textSurface) history.at(-1).offset = scroller.scrollTop
    let op
    if (inlineMemory() && !drafts[draftKey]) {
      undo()
      return render(state.offset)
    }
    try {
      op = editor.save()
    } catch (error) {
      if (textSurface) return notify(error.message)
      const warning = $('.le-error')
      warning.textContent = error.message
      $('#le-editor').revealInvalid?.(error.message)
      const invalid = $('#le-person-query[aria-invalid="true"]')
      ;(invalid || warning).scrollIntoView({ block: 'center' })
      return
    }
    if (!op) {
      if (draftKey && !await leaveDraft(true)) return
      undo()
      render(state.offset)
      return
    }
    if (op.type !== 'reflection' && Journal.hidden({ ...get(op.id)?.raw, ...op.fields }, replica.view.data)) {
      notify('This topic is hidden. Choose another topic to keep the memory visible.')
      return
    }
    return commitEditor(op)
  }

  function confirmDeletion(title, message, label, accept) {
    const dialog = document.createElement('dialog')
    dialog.className = 'le-delete-dialog'
    dialog.setAttribute('aria-labelledby', 'le-delete-title')
    dialog.setAttribute('aria-describedby', 'le-delete-message')
    dialog.innerHTML = '<strong id="le-delete-title">Delete “' + esc(title) + '”?</strong>' +
      '<p id="le-delete-message">' + esc(message) + '</p>' +
      '<button type="button" class="le-header-link" autofocus>Cancel</button>' +
      '<button type="button" class="le-header-link le-delete">' + esc(label) + '</button>'
    dialog.onclose = () => dialog.remove()
    dialog.querySelector('button').onclick = () => dialog.close()
    dialog.lastElementChild.onclick = () => {
      dialog.close()
      return accept()
    }
    app.append(dialog)
    dialog.showModal()
  }

  function askDeleteGoal(id) {
    const before = goals()[id]
    if (state.view !== 'vision' || !before || !/^goal-[a-f0-9]+$/.test(id)) return
    const hasChildren = () => goalIds().some(key=>goals()[key].parentGoal===id)
    const blocked = 'Move or unlink the supporting goals before deleting this goal.'
    if (hasChildren()) return notify(blocked)
    const current = state
    confirmDeletion(before.title,
      'This deletes the goal, its milestones and its history on all synced devices. Linked commitments and memories stay. You can’t undo this.',
      'Delete goal', async () => {
        if (saving || current !== state) return
        if (hasChildren()) return notify(blocked)
        if (!Journal.equal(goals()[id],before)) return notify('This goal changed. Review it before deleting.')
        if (replica.view.conflicts.some(c=>c.id===id)) return notify('Resolve this goal’s sync conflict first.')
        const offset = state.focusId ? 0 : scroller.scrollTop
        const saved = await savePlanEdit({type:'deleteGoal',id,before})
        // During the save, updated() deferred any concurrent rename received by the browser.
        if (browser && goals()[id] && renderedCache !== replica.cache) render(offset)
        if (!saved) return
        if (goals()[id]) return notify('This goal changed. Review it in Journal sync.')
        delete state.focusId
        render(offset)
        notify('Goal deleted')
      })
  }

  function askDelete() {
    const item = get(state.ref)
    const reading = state.view === 'read' && !editor
    if (!item || (reading ? item.raw.decision : !inlineMemory() && state.view !== 'edit' || !timelineNote(item) || !editor)) return
    const message = (reading ? '' : 'Unsaved edits will be discarded. ') + 'You can restore this entry from Recently deleted in Journal sync for 30 days.'
    confirmDeletion(item.raw.title || item.title, message, 'Delete entry', () => {
      const current = get(item.id)
      if (saving || state.ref !== item.id || !current) return
      if (reading) {
        if (state.view === 'read') run('trash', item.id)
        return
      }
      if (!editor || !timelineNote(current)) return
      return commitEditor(Journal.patch(current.raw, { archived: true, deletedAt: new Date().toISOString() }), true)
    })
  }

  async function commitEditor(op, deleting = false) {
    cancelEditTimer()
    saving = true
    let cleared
    if (textSurface) textSurface.box.contentEditable = 'false'
    const form = $('#le-editor')
    form.inert = true
    try {
      await replica.enqueue(op)
      cleared = await clearDraft()
    } catch {
      if (browser) browser.showFailure()
      else notify('Couldn’t save on this device. Your draft is still open.')
      return
    } finally {
      saving = false
      form.inert = false
      if (textSurface) textSurface.box.contentEditable = 'true'
    }
    const position = textSurface && timelinePosition()
    rebuild()
    if (deleting) home('timeline')
    else if (op.type === 'create' && get(op.id)) {
      home('timeline')
      jump('period', get(op.id).period)
      change('read', op.id)
    } else undo()
    render(state.offset)
    restoreTimelinePosition(position)
    notify(deleting ? (cleared ? 'Moved to Recently deleted' : 'Entry deleted, but couldn’t clear the local draft.') : !cleared ? 'Saved, but couldn’t clear the local draft.' : browser ? 'Journal updated' : 'Saved on this device')
    if (!browser) replica.sync(true)
  }
  async function act(action, value = '') {
    if (saving) return
    if(writingTimer || writingPending){
      if(/Discard$/.test(action)||writingAction()===action)cancelWriting()
      if(writingPending)await writingPending
      if(writingTimer)await flushWriting()
    }
    const writing=activeWriting()
    if(writing?.lastWritten && action===writingAction() && !drafts[writingKey()] &&
       ['pvSave','lsSave','rcSave','rhSave','wbSave','goalSave','xpSave','bkSave','drSave','twSave','planSave','ttSave','growthSave','save'].includes(action))action='back'
    if(state.view==='fwEvening'&&$('#fw-form')&&!['fwSave','fwDiscard'].includes(action)){
      const key='focus:fwEvening:'+state.ref
      if(drafts[key]){
        await lifeFocus().act('fwSave')
        if(drafts[key])return
      }
    }
    if(state.view==='today'&&action!=='fwMove'&&(intentionTimer||['fwOpen','fwToggle','fwTomorrow','fwCorrect','fwBrowse'].includes(action))){
      clearTimeout(intentionTimer)
      intentionTimer=null
      const key='focus:fwDay:'+(state.intentionsDate||state.asOf||today())
      if(drafts[key]&&$('#fw-form')&&!['fwSave','fwDiscard'].includes(action)){
        await lifeFocus().act('fwSave')
        if(drafts[key]&&['fwOpen','fwToggle','fwTomorrow','fwCorrect','fwBrowse'].includes(action))return
      }
    }
    if (pendingEdits.has(draftKey)) await pendingEdits.get(draftKey)
    if (['save','discard'].includes(action)) cancelEditTimer()
    if (action === 'retry') {
      notify('Checking for changes…')
      await replica.sync()
      return
    }
    if (action === 'pair') {
      const reply = await native({ op: 'pair' })
      if (reply.paired) await replica.sync()
      return
    }
    if (!replica.cache.revision) return
    let offset = 0
    const inStream = !browser && state.view === 'timeline' && (['read','edit','inlineNotes'].includes(action) || action.startsWith('quick-'))
    const targetEntry = inStream && value && get(value)
    if (['quick-tags','quick-people','quick-photo','quick-place','quick-date'].includes(action) && timelineNote(targetEntry) && (targetEntry.journal || !['quick-date','quick-tags'].includes(action))) {
      if (editor && !await leaveDraft(false)) return
      const item = get(value)
      if (!item) return
      if (action === 'quick-date') return timelineDate(item)
      if (action === 'quick-place') return timelinePlace(item)
      if (action === 'quick-photo') return timelinePhoto(item)
      return action === 'quick-people' ? timelinePeople(item) : timelineTags(item)
    }
    const editHere = timelineNote(targetEntry) && (action !== 'read' ||
      targetEntry.journal && !reviewKinds.includes(targetEntry.raw.reviewPeriod?.kind))
    if (editHere &&
        Array.from(main.querySelectorAll('.le-story-heading [data-do=quick-more], .le-timeline-tools [data-do=save]')).some(el => el.dataset.value === value)) {
      if (editor && !await leaveDraft(false)) return
      const offset = scroller.scrollTop
      if (!state.timelineEdit) change('timeline',value)
      state.timelineEdit = true
      state.ref = value
      render(offset)
      $('.le-inline-story .le-detail-header').scrollIntoView({block:'start'})
      if (action === 'inlineNotes') return focusDirect({field:'notes'})
      if (!action.startsWith('quick-')) return $('#le-editor [name=title]').focus({preventScroll:true})
      const name = action.slice(6)
      if (name.startsWith('style-')) {
        const index = journalFormatButtons().findIndex(([, ,command]) => command === name.slice(6))
        focusDirect({field:'notes'})
        return $('#le-editor .le-format')?.children[index]?.click()
      }
      $('[data-page="'+name+'"]')?.click()
      if (name === 'format') focusDirect({field:'notes'})
      return
    }
    if (action === 'askDelete') {
      if (state.view === 'timeline' && timelineNote(get(value)) && value !== state.ref) {
        if (state.timelineEdit) {
          if (!await leaveDraft(false)) return
          undo()
        }
        change('read', value, state.tab, {confirmDelete:true})
        render()
      }
      return askDelete()
    }
    if (!editor && state.view === 'timeline' && action.startsWith('quick-') && get(value)?.journal) {
      change('edit', value)
      render()
      const name = action.slice(6)
      if (name.startsWith('style-')) {
        const index = journalFormatButtons().findIndex(([, ,command]) => command === name.slice(6))
        focusDirect({field:'notes'})
        $('#le-editor .le-format')?.children[index]?.click()
        return
      }
      const target = $('.le-top [data-page="'+name+'"]')
      if (target && target.getAttribute('aria-expanded') !== 'true') target.click()
      if (name === 'format') focusDirect({field:'notes'})
      return
    }
    if (textSurface && action === 'bookmark') {
      if (!await leaveDraft(false)) return
      releaseTextSurface()
      undo()
      editor = null
      draftKey = null
    }
    if (state.timelineEdit && editor && !['save','discard','back','bookmark'].includes(action)) {
      if (!await leaveDraft(false)) return
      undo()
      editor = null
    }
    if (editor && !['back', 'save', 'discard'].includes(action)) {
      if (!inlineMemory()) {
        if (narrow.matches || !(Object.hasOwn(navs, action) || ['tagManager','compose','search'].includes(action))) return
        if (state.direct?.changed) {
          const current = editor
          await save()
          if (editor === current) return
        } else {
          if (!draftKey) return notify('Save or cancel your edits before switching sections.')
          if (!await leaveDraft(false)) return
          undo()
        }
        editor = null
        draftKey = null
      }
      if (action === 'edit') return $('[data-page=tags]').click()
      if (action === 'lesson') {
        const more = $('[data-page=more]')
        if (more.getAttribute('aria-expanded') !== 'true') more.click()
        const lesson = $('#le-editor [name=lesson]')
        lesson.closest('details').open = true
        lesson.focus()
        return
      }
      if (action !== 'bookmark' && drafts[draftKey] && !await leaveDraft(false)) return
    }
    if (action === 'revealTimeline') {
      change('read', value, state.tab, {reveal:true})
      return render()
    }
    if (action === 'memoryDetail') action = 'read'
    if (state.view === 'search' && action === 'browseTags') {
      if (!state.explore && excluding) addExclusion(search)
      state.explore = state.explore ? null : explorer.initial()
      return render()
    }
    if (state.view === 'search' && state.explore && action.startsWith('te')) {
      explorer.act(state.explore,action,value)
      return render(action==='teMore'?scroller.scrollTop:0)
    }
    if (action === 'tagManager') {
      if (state.view === 'tagManager') return
      manager().reset()
      change(action)
      return render()
    }
    if (action==='back' && state.view==='tagManager' && tagManager?.cleaning())
      return tagManager.act(tagManager.cleanupBack())
    if (action==='back' && state.view==='untagged' && tagManager?.reviewing())
      return manager().act('tmCancel')
    if (action==='untagged') manager().reset()
    if (action.startsWith('tm') && ['tagManager','untagged'].includes(state.view)) return manager().act(action,value)
    if(!browser&&/^ha[A-Z]/.test(action))return health().act(action,value)
    if(!browser&&/^fi[A-Z]/.test(action))return freedom().act(action,value)
    if(/^xp[A-Z]/.test(action))return experiments().act(action,value)
    if(/^dr[A-Z]/.test(action))return dreams().act(action,value)
    if(action.startsWith('rh'))return rhythmAction(action,value)
    if(action.startsWith('tt'))return timeAction(action,value)
    if(action.startsWith('wb')) return wellAction(action,value)
    if(action.startsWith('bp')) return bookshelf().printBook().act(action,value)
    if(action.startsWith('bk')) return bookshelf().act(action,value)
    if(action.startsWith('ls')) return legacy().act(action,value)
    if(action.startsWith('rc')) return relationships().act(action,value)
    if(action.startsWith('pv')) return lifeValues().act(action,value)
    if(action.startsWith('fw')) return lifeFocus().act(action,value)
    if (action==='peopleFavorite') return savePersonCard(value,'favorite',!personCard(value).favorite)
    if (action==='peopleRemovePhoto') return savePersonCard(value,'photo',null)
    if (action==='peoplePreview') {
      state.peoplePreview = state.peoplePreview === value ? '' : value
      const directory = $('#le-directory')
      const popular = directory.querySelector('details')
      if (popular) state.peopleCollapsed = !popular.open
      directory.innerHTML = directoryResults()
      const trigger = [...directory.querySelectorAll('.people-history')].find(el=>el.dataset.value===value)
      trigger?.focus({preventScroll:true})
      directory.querySelector('.people-preview')?.scrollIntoView?.({block:'nearest'})
      return
    }
    if (action==='peopleFavorites') {
      state.favoritesOnly = !state.favoritesOnly
      $('.people-favorites').setAttribute('aria-pressed',String(state.favoritesOnly))
      return updateDirectory()
    }
    if (action==='peopleGroup') return choosePeopleGroup(value)
    if (action==='people' && state.view==='dashboard') change('people')
    else if (Object.hasOwn(navs, action)) home(action)
    else
      switch (action) {
        case 'remConnect': return refreshReminders(true)
        case 'remRefresh': return refreshReminders()
        case 'remStep': {
          const x=get(value)
          if(!x)return
          try {
            const result=await reminderCall('connect')
            if(result.access!=='ok')return notify('Allow Life Compass access to Reminders in Settings.')
            const source=reminderKey('journal',value)
            return reminderEditor(result.rows.find(r=>r.source===source&&r.title===x.next)||{title:x.next,source})
          } catch(err){return notify(String(err))}
        }
        case 'lifeAssessment':
        case 'lifePlan':
          change(action,value)
          break
        case 'growthOpen':
          if (!Object.hasOwn(PersonalGrowth.sections,value)) return
          change('growthSection',value)
          state.unit='Quarterly'
          break
        case 'growthPick':
          state.unit=value.split(':')[1]
          break
        case 'growthReset':
          delete state.compare
          delete state.range
          break
        case 'growthMore':
          state.limit=(state.limit||(state.ref==='timeline'?50:40))+50
          offset=scroller.scrollTop
          break
        case 'growthApply': {
          const form=new FormData($('#pg-range'))
          const compare=state.ref==='compare'
          const ranges=(compare?['then','now']:['range']).map(k=>({start:form.get(k+'Start'),end:form.get(k+'End')}))
          const fail=text=>$('#pg-range .le-error').textContent=text
          if(ranges.some(r=>!Journal.validDate(r.start)||!Journal.validDate(r.end)||r.start>r.end||r.end>today()))
            return fail('Choose valid dates in order through today.')
          if(compare) {
            if(Journal.equal(...ranges)) return fail('Choose two different periods.')
            state.compare=ranges
          } else state.range=ranges[0]
          break
        }
        case 'growthJournal': {
          if(drafts.new||!draftsReadable) return notify('Check your existing journal draft first.')
          const title=state.comparisonTitle
          change('new','journal')
          state.seed={title,notes:PersonalGrowth.prompts.join('\n\n')}
          render()
          autosave()
          return
        }
        case 'growthMark': {
          const x=get(value)
          if(!x||!await savePlanEdit(Journal.patch(x.raw,{growthMilestone:!x.raw.growthMilestone}))) return
          offset=scroller.scrollTop
          break
        }
        case 'growthLesson': {
          const x=get(value)
          if(!x?.lesson.trim()) return
          change('growthLesson',value)
          state.original=x.raw
          const a=x.raw.lessonApplication
          state.application={status:a?.status||'Recognized',theme:a?.theme||'',note:a?.note||'',evidence:[...(a?.evidence||[])]}
          break
        }
        case 'growthSave': {
          const raw=get(state.ref)?.raw
          const before=state.original.lessonApplication
          if(!raw||raw.lesson!==state.original.lesson||!Journal.equal(raw.lessonApplication,before))
            return notify('This lesson changed. Reopen it before editing.')
          const fields=readApplication()
          if(!PersonalGrowth.stages.includes(fields.status)) return
          const {history=[],date,...old}=before||{}
          if(!Journal.equal(old,fields)) {
            const next={...fields,date:today(),history:before?[{...old,date},...history]:[]}
            if(!await savePlanEdit(Journal.patch(state.original,{lessonApplication:next}))) return
          }
          clearFormDraft()
          undo()
          break
        }
        case 'dashOpen':
          change('dashSection',value)
          break
        case 'dashReview': {
          const [kind,anchor] = value.split(':')
          if (!reviewKinds.includes(kind) || !Journal.validDate(anchor)) return
          change('guide',kind)
          state.anchor = anchor
          break
        }
        case 'focusEdit':
          state.editFocus = {...state.currentFocus,items:[...state.currentFocus.items]}
          break
        case 'focusCancel':
          delete state.editFocus
          break
        case 'focusSave': {
          const {key,before} = state.editFocus
          if (key!=='focus:'+quarterPeriod(today()).start) return notify('The quarter has changed. Reopen priorities.')
          const items = new FormData($('#lc-focus')).getAll('priority').map(x=>x.trim()).filter(Boolean)
          const history = before?[{date:before.date,items:before.items},...before.history]:[]
          const value = {date:today(),items,history}
          if (!await savePlanEdit({type:'dashboardSetting',id:key,before,value})) return
          clearFormDraft()
          delete state.editFocus
          break
        }
        case 'lifeWeeks': change('lifeWeeks'); break
        case 'weekScale': return weekScale(value)
        case 'datedEvent': return editDatedEvent(value)
        case 'weekEdit': return editWeek(value)
        case 'dashRestore':
        case 'dashDefer': {
          const id = 'defer:'+value
          const before = replica.view.data.dashboardSettings?.[id] ?? null
          const until = action==='dashRestore'?'':new Date(Date.parse(today())+7*86400000).toISOString().slice(0,10)
          if (!await savePlanEdit({type:'dashboardSetting',id,before,value:{until}})) return
          offset = scroller.scrollTop
          break
        }
        case 'annual':
          change('guide','Yearly')
          state.anchor = value+'-01-01'
          state.year = value
          break
        case 'annualArea':
          state.annualArea = value
          render(scroller.scrollTop)
          main.querySelector('.annual-areas [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
          return
        case 'annualToggle': {
          const rows = [...main.querySelectorAll('.annual-review details')]
          const expand = rows.some(row => !row.open)
          for (const row of rows) row.open = expand
          main.querySelector('[data-do=annualToggle]').textContent = expand ? 'Collapse all' : 'Expand all'
          return
        }
        case 'guide': {
          const anchor = reviewAnchor()
          if (state.view !== 'guide') change('guide', value)
          delete state.otherDate
          state.ref = value
          state.anchor = anchor
          break
        }
        case 'shiftReview': {
          const date = adjacentReview(reviewPeriod(state.ref, state.anchor), Number(value))
          if (date) state.anchor = date
          delete state.otherDate
          break
        }
        case 'compareReviews':
          state.comparing = !state.comparing
          break
        case 'resumeReview':
        case 'begin': {
          const period = action === 'begin' ? reviewPeriod(state.ref, state.anchor) : drafts[value]?.reviewPeriod
          if (!period || !reviewKinds.includes(period.kind)) return
          change('new', 'journal')
          state.seed = { reviewPeriod: period, promptIndex: value === '' || action === 'resumeReview' ? undefined : Number(value) }
          break
        }
        case 'respond': {
          if (drafts.new) return notify('Finish or discard your current journal draft first.')
          const seed = { linkedIds: [value] }
          change('new', 'journal')
          state.seed = seed
          render()
          autosave()
          return
        }
        case 'compose':
        case 'write':
          change('new', 'journal')
          break
        case 'discard':
          if (!await leaveDraft(true)) return
          undo()
          break
        case 'back':
          if (state.direct?.changed) return save()
          if (draftKey && drafts[draftKey] && !await leaveDraft(false)) return
          undo()
          offset = state.offset || 0
          break
        case 'save':
          return save()
        case 'earlier':
        case 'later': {
          const items = value === 'period' ? months() : reviewYears()
          const next = items[items.indexOf(state[value]) + (action === 'earlier' ? 1 : -1)]
          if (next) jump(value, next)
          state.flash = 0
          break
        }
        case 'prevflash':
        case 'nextflash':
          state.flash = (state.flash + (action === 'prevflash' ? -1 : 1) + archive.length) % archive.length
          offset = scroller.scrollTop
          break
        case 'searchScope':
        case 'searchMode':
        case 'addContent':
        case 'addExclusion':
        case 'removeExclusion':
        case 'matchIncludes':
        case 'removeFilter':
        case 'clearFilters':
        case 'searchExact':
          return updateSearch(action, value)
        case 'search':
        case 'marks':
          scope = 'All'
          clearMemoryFilters()
          flagged = action === 'marks'
          change('search', value)
          render()
          if (!flagged) $('#le-query').focus()
          return
        case 'more':
          state.limit = (state.limit || 5) + 25
          results()
          return
        case 'trash':
        case 'archive':
        case 'restore': {
          const raw = replica.view.data.events.find((e) => e.id === value)
          if (!raw || raw.duplicateOf) return
          const archived = action !== 'restore'
          const changes = { archived }
          if (action === 'trash') changes.deletedAt = new Date().toISOString()
          else if (raw.deletedAt) changes.deletedAt = null
          await replica.enqueue(Journal.patch(raw, changes))
          notify(action === 'trash' ? 'Moved to Recently deleted' :
            archived ? 'Archived · Restore in Journal sync' : 'Memory restored')
          if (!browser) replica.sync()
          return
        }
        case 'decide':
          change('new')
          state.seed={decision:true}
          break
        case "heat":
          state.heat=value
          state.heatYear=value.slice(0,4)
          break
        case 'balanceArea': {
          const days = state.days || 30
          const anchor=state.anchor
          change('balanceArea',value)
          state.anchor=anchor
          state.days = days
          break
        }
        case 'patternToggle':
          state.showHidden=!state.showHidden
          break
        case 'patternHide': {
          const keys=new Set(dismissedPatterns), key=patternRows[value].key
          if(state.showHidden) keys.delete(key)
          else keys.add(key)
          try {
            if(browser) sessionStorage.setItem(patternStore,JSON.stringify([...keys]))
            else if(!(await native({op:'patterns',keys:[...keys]})).ok) throw Error()
            dismissedPatterns=keys
          } catch { notify('Could not save pattern preferences.') }
          break
        }
        case 'askDeleteGoal': return askDeleteGoal(value)
        case 'seeGoal':
        case 'seePlan':
          if (action==='seeGoal' && !goals()[value]) return notify('This goal is no longer available.')
          change(action==='seeGoal'?'vision':'commitments',action==='seeGoal' && value!=='vision'?'goals':'')
          state.focusId=value
          break
        case 'fromGoal':
          if (!goals()[value]) return notify('This goal is no longer available.')
          openPlan(null,{linkedIds:goals()[value].linkedIds})
          state.fromGoal=value
          break
        case 'attach':
        case 'detach':
        case 'independent': {
          const [key,id]=value.split(':')
          if (action==='attach' && !goals()[id]) return notify('This goal is no longer available.')
          const p=planRecords()[key].plan
          const a=aligned(p)
          const ids=new Set(a.ids)
          if(action==='attach') ids.add(id)
          if(action==='detach') ids.delete(id)
          const entry={date:today(),ids:[...ids],independent:action==='independent'&&!a.independent&&!ids.size}
          const next={...p,alignment:[...(p.alignment||[]),entry]}
          if(await savePlanEdit(Journal.commitment(key,p,next))) render(scroller.scrollTop)
          return
        }
        case 'planNew':
          openPlan()
          break
        case 'planEdit':
          openPlan(value)
          break
        case 'patternPlan': {
          const group = patternRows[value]
          openPlan(null,{purpose:group.kind+' · '+group.label, linkedIds:[...group.hits.keys()]})
          break
        }
        case 'lessonPlan': {
          const x = get(value)
          openPlan(null,{purpose:x.lesson,linkedIds:[x.id]})
          break
        }
        case 'planLog': {
          const p = planRecords()[value].plan
          if (p.status!=='Active' || p.start>today()) return
          change('planLog',value)
          state.original = p
          state.logId = planId('log')
          state.latest = p.end && p.end<today() ? p.end : today()
          state.values = {date:state.latest,note:''}
          break
        }
        case 'publishPlan':
        case 'adjust': {
          const [id,kind,start] = value.split(':')
          const record = planRecords()[id]
          const key = kind+':'+start
          const saved = record.plan.reviews?.[key]
          if (action==='publishPlan') {
            if (drafts.new || !draftsReadable) return notify('Check your existing journal draft first.')
            change('new','journal')
            state.seed = {title:'Personal reflection · '+saved.title,notes:saved.notes,linkedIds:saved.linkedIds.filter(get)}
          } else if (!saved) {
            change('adjustment',id)
            state.original = record.plan
            state.key = key
            state.periodInfo = reviewPeriod(kind,start)
            state.result = resultFor(record.plan,progress(record,today()).logs,state.periodInfo)
            state.values = {target:record.plan.target}
          }
          break
        }
        case 'planSave':
          return savePlan()
        case 'confirmMatch':
        case 'ignoreMatch': {
          const [id,key] = value.split(':')
          const record = planRecords()[id]
          const match = record && progress(record,today()).review.find(r=>r.key===key)
          if (!match || (match.covered && action==='confirmMatch')) return
          const {old,x} = match
          const entry = {sourceId:x.id,date:x.date,note:'',removed:action==='ignoreMatch'}
          if (!await savePlanEdit(Journal.commitment(id,old,entry,key))) return
          offset = scroller.scrollTop
          break
        }
        case 'planRemove': {
          const [id,key] = value.split(':')
          const entry = planRecords()[id].log[key]
          if (!entry.removed && !await savePlanEdit(Journal.commitment(id,entry,{...entry,removed:true},key))) return
          offset = scroller.scrollTop
          break
        }
        case 'goalWeek':
        case 'goalDay':
          if (goals()[value]?.status!=='Active') return notify('Choose an active goal.')
          change(action==='goalWeek'?'fwWeek':'fwDay',today())
          state.fromGoal=value
          break
        case 'goalChild':
        case 'goalEdit': {
          const child = action==='goalChild'
          if (!child && Object.hasOwn(visionTitles,value)) {
            offset=scroller.scrollTop
            change('vision','statement')
            state.editVision=value
            state.original=visionRecord(value)??null
            state.values={...(state.original || (value==='vision36'?{targetMonth:visionTargetMonth()}:{}))}
            render(offset)
            const form=$('#le-plan-form')
            form.elements.title.focus({preventScroll:true})
            form.elements.title.scrollIntoView({block:'nearest'})
            return
          }
          if (value && !goals()[value]) return notify('This goal is no longer available.')
          const period = state.view==='vision' && horizons.includes(state.ref)?state.ref:'Annual'
          const next = value==='vision'?0:Journal.goalHorizons.indexOf(goalHorizon(value))+1
          if (child && next>=Journal.goalHorizons.length) return
          change('goalEditor',child || !value?planId('goal'):value)
          state.original = goals()[state.ref] ?? null
          state.values = state.original?{...state.original}:child?
            {area:goals()[value].area,parentGoal:value,horizon:Journal.goalHorizons[next]}:{horizon:period}
          state.links = new Set(state.values.linkedIds || [])
          break
        }
        case 'goalSave': return state.editVision?saveVision():saveGoal()
        case 'twDates': case 'twNext': case 'twSelect': case 'twGoal': case 'twTactic':
          return startCycleEdit(action,value)
        case 'twView': {
          const [id,mode]=value.split(':')
          state.goalViews={...state.goalViews,[id]:mode}
          return render(scroller.scrollTop)
        }
        case 'twCheck': {
          const [n,id]=value.split(':'),week=Number(n),plan=state.cycle
          return scoreCheck(id,{plan,week,tasks:plan.goals.flatMap(g=>g.tactics).filter(t=>t.weeks.includes(week))})
        }
        case 'twSave': return saveCycle()
        case 'twDelete': {
          const current=state
          const {goal,tactic}=state.cycleEdit
          return confirmDeletion((tactic||goal).title,tactic?'Remove this tactic from the plan?':'Remove this goal and its tactics from the plan?',
            'Delete',()=>{if(state===current && !saving)return saveCycle(true)})
        }
        case 'resumeCycleReview': {
          const [id,week]=value.split(':')
          change('weeklyReview',id)
          state.week=Number(week)
          break
        }
        case 'saveCycleReview': return saveWeekly(state.review.key)
        case 'scoreWeek':
          state.week=Number(value)
          return render()
        case 'finalSwitch':
        case 'scorePlan':
          state.ref=value
          delete state.week
          return render()
        case 'scoreCheck': return scoreCheck(value)
        case 'scoreEdit': change('twelveWeekPlan',value);break
        case 'nextFromReview': return startCycleEdit('twNext','',state.score.plan)
        case 'reviewWeek':
          change('weeklyReview',state.score.plan.id)
          state.week=Number(value)
          break
        case 'finalReview':
        case 'today':
        case 'values':
        case 'year':
          change(action,value)
          break
        case 'ycMode':
          state.calendarMode=value
          break
        case 'ycPrev': case 'ycNext': {
          const step=action==='ycPrev'?-1:1
          if(state.calendarMode==='weeks'){
            const start=state.calendarStart
            const target=cycleDate(start,cycleDays*step)
            const nearby=cycles().map(p=>p.start).filter(d=>step>0?d>start&&d<=target:d<start&&d>=target)
            state.calendarStart=(step>0?nearby[0]:nearby.at(-1)) || target
            state.calendarYear=Number(cycleDate(state.calendarStart,Math.floor(cycleDays/2)).slice(0,4))
          }else{
            state.calendarYear+=step
            state.calendarStart=null
          }
          break
        }
        case 'ycFilter':
          state.filterArea=state.filterArea===value?'':value
          break
        case 'ycAdd':return activityDialog(null,value)
        case 'ycEdit':return activityDialog(replica.view.data.yearActivities[value])
        case 'yearCalendar':
        case 'weeklyReview':
        case 'weeklyScore':
        case 'twelveWeekPlan':
        case 'strategies': case 'actionPlan': case 'reviewReflection':
        case 'bookshelf':
        case 'legacy':
        case 'growth':
        case 'vision':
        case 'commitments':
        case 'patterns':
        case "insights":
        case 'lessons':
        case 'decisions':
          change(action,action==='vision' && (Object.hasOwn(goalLabels,value)||Object.hasOwn(visionSteps,value))?value:'')
          break
        case 'actionStatus':
        case 'reviewStatus': {
          const [id,status]=value
          const item=get(id)
          if(!item || !statuses.includes(status)) return
          await replica.enqueue(Journal.patch(item.raw,{[action]:status}))
          rebuild()
          render(scroller.scrollTop)
          if(!browser) replica.sync()
          return
        }
        case 'bookmark': {
          const x = get(value)
          if (!x) return
          await replica.enqueue(Journal.patch(x.raw, { bookmarked: !x.fav }))
          if (inlineMemory()) {
            rebuild()
            if (value === state.ref) $('.le-detail-header .le-star').outerHTML = star(get(value))
          }
          if(['lessons','fwPage','fwOrdinary'].includes(state.view)) render(scroller.scrollTop)
          notify(x.fav ? 'Bookmark removed' : 'Bookmarked')
          if (!browser) replica.sync()
          return
        }
        case 'retryYear':
          return flushWriting()
        case 'compare':
          change('compare')
          state.axis = value ? 't:' + value : 'all'
          break
        case 'mine':
        case 'theirs':
          if (!Journal.equal(conflictSnapshot, replica.view.conflicts)) {
            render()
            notify('The synced version changed. Please review it again.')
            return
          }
          await replica.choose(Number(value), action === 'mine')
          replica.sync()
          return
        case 'new':
          change('new', state.view === 'area' ? state.ref : value)
          break
        case 'monthArea': {
          const [area, month = $('#le-areaMonth').value] = value.split(':')
          change('area', area, 'areas')
          state.areaMonth = month
          break
        }
        case 'area': {
          const source = state.view === 'read' ? get(state.ref) : null
          change(action, value, 'areas')
          if (source) state.year = source.period.slice(0, 4)
          break
        }
        case 'relationships':
          change('people', '', 'people')
          break
        case 'person':
          change(action, value, 'people')
          break
        case 'rename':
        case 'merge':
          change('merge', value, 'people')
          state.rename = action === 'rename'
          break
        case 'entryHistory':
        case 'read':
        case 'untagged':
        case 'entryTag':
        case 'topic':
        case 'edit':
        case 'lesson':
        case 'reflect':
          change(action, value)
          break
        default:
          return
      }
    render(offset)
  }
  const run = (action, value) =>
    act(action, value).catch(() => {
      if (browser) browser.showFailure()
      else notify('Couldn’t finish. Try again on this device.')
    })
  main.addEventListener('toggle', event => {
    const el=event.target
    if(el.matches('details[data-group]') && main.contains(el)){
      state.groups={...state.groups,[el.dataset.group]:el.open}
      const annual = el.closest('.annual-review')
      const toggle = annual?.querySelector('[data-do=annualToggle]')
      if (toggle) toggle.textContent = annual.querySelector('details:not([open])') ? 'Expand all' : 'Collapse all'
    }
  },true)
  // List labels and paragraph gaps in the reader aren't editable characters.
  function directOffset(element, event) {
    const point = document.caretPositionFromPoint?.(event.clientX, event.clientY)
    const range = point ? document.createRange() : document.caretRangeFromPoint?.(event.clientX, event.clientY)
    if (point) range.setStart(point.offsetNode, point.offset)
    if (!range || !element.contains(range.startContainer)) return element.textContent.length
    range.collapse(true)
    // Reader icons and bullets are real spans. Find the matching editable
    // row and count from its end, excluding all preceding decorations.
    const node = range.startContainer
    const rows = '.le-review-question,.le-review-answer'
    const review = (node.nodeType === 1 ? node : node.parentElement).closest(rows)
    if (review && element.contains(review)) {
      range.setEndAfter(review)
      return {reviewIndex:[...element.querySelectorAll(rows)].indexOf(review), remaining:range.toString().length}
    }
    range.setStart(element, 0)
    const prefix = range.cloneContents()
    prefix.querySelectorAll('[data-list-label]').forEach(label => label.remove())
    if (element.dataset.direct === 'notes' && !element.closest('.le-detail.le-prose')) {
      // Plain event rows may gain a display-only bullet. Count from the
      // right so both generated and saved markers land on the same word.
      const rows = prefix.textContent.split('\n')
      const line = rows.length - 1
      return {line, remaining:element.textContent.split('\n')[line].length - rows[line].length}
    }
    return prefix.textContent.length
  }
  function focusDirect({field, offset}) {
    const title = field === 'title'
    const target = title ? $('#le-editor [name="title"]') :
      $('#le-editor .le-note-editor') || $('#le-editor [name="notes"]')
    target.focus({preventScroll:true})
    if (offset === undefined) {
      if (target.tagName === 'TEXTAREA') target.setSelectionRange(target.value.length, target.value.length)
      else {
        const selection = window.getSelection()
        selection.selectAllChildren(target)
        selection.collapseToEnd()
      }
      return target.scrollIntoView({block:'nearest'})
    }
    if (typeof offset === 'object') {
      const {line, remaining} = offset
      const row = offset.reviewIndex === undefined ? target.children[line] :
        target.querySelectorAll(':scope > [data-review-icon],:scope > [data-review-answer]')[offset.reviewIndex]
      if (row) {
        window.getSelection().collapse(row.firstChild || row, Math.max(0,row.textContent.length - remaining))
        row.scrollIntoView({block:'nearest'})
        return
      }
      const rows = (target.value || '').split('\n')
      offset = rows.slice(0,line).reduce((n,row) => n + row.length + 1,0)
        + Math.max(0,(rows[line] || '').length - remaining)
    }
    if (title || target.tagName === 'TEXTAREA') target.setSelectionRange(offset, offset)
    else {
      const walker = document.createTreeWalker(target, 4)
      let node = walker.nextNode()
      while (node && offset > node.length) {
        offset -= node.length
        node = walker.nextNode()
      }
      window.getSelection().collapse(node || target, node ? offset : target.childNodes.length)
    }
    target.scrollIntoView({block:'nearest'})
  }
  document.addEventListener('click', event => {
    const menu = app.querySelector('.le-entry-actions[open]')
    if (menu && (!menu.contains(event.target) || event.target.closest('button'))) menu.open = false
  }, true)
  app.addEventListener('keydown', event => {
    if (event.target.id === 'le-query' && (excluding || textScope(scope)) && event.key === 'Enter' && !event.isComposing) {
      event.preventDefault()
      if (queryFilter(search)) run(excluding ? 'addExclusion' : 'addContent')
      return
    }
    const menu = app.querySelector('.le-entry-actions[open]')
    if (menu && event.key === 'Escape') {
      event.preventDefault()
      menu.open = false
      menu.querySelector('summary').focus()
    }
  })
  function openEntryText(element, event) {
    if (state.view !== 'read' || saving) return
    const field = element?.dataset.direct || 'notes'
    const offset = element?.textContent ? directOffset(element, event) : undefined
    change('edit', state.ref)
    state.direct = {field, offset}
    render()
  }
  app.addEventListener('keydown', event => {
    if (event.target.matches('.le-entry-text') && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      openEntryText()
    }
  })
  let renameField
  function renameInPlace(button, item) {
    const input = document.createElement('textarea')
    input.rows = 1
    input.className = 'le-rename-text'
    renameField = input
    input.setAttribute('aria-label', 'Rename entry title')
    input.value = item.raw.title || ''
    input.style.cssText = 'font:inherit;color:inherit;width:100%;box-sizing:border-box'
    const mobile = !window.lifeMacPicker
    const field = mobile ? document.createElement('span') : input
    if (mobile) {
      field.className = 'le-title-rename'
      field.append(input)
      input.enterKeyHint = 'done'
      for (const label of ['Cancel','Save']) {
        const action = document.createElement('button')
        action.type = 'button'
        action.textContent = label
        action.className = 'le-ghost'
        action.onclick = () => label === 'Save' ? commit() : close()
        field.append(action)
      }
    }
    button.replaceWith(field)
    function fitTitle() {
      input.style.height = 'auto'
      input.style.height = (input.scrollHeight + input.offsetHeight - input.clientHeight) + 'px'
    }
    fitTitle()
    input.addEventListener('input', fitTitle)
    input.focus()
    input.select()
    function close() {
      input.onblur = null
      field.replaceWith(button)
      renameField = null
      updated()
    }
    if (mobile) {
      field.addEventListener('click', event => event.stopPropagation())
      field.cancelRename = close
    } else input.onblur = () => { if (!saving) close() }
    input.onkeydown = async event => {
      if (event.isComposing || event.keyCode === 229 || !['Escape','Enter'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') return close()
      return commit()
    }
    async function commit() {
      if (saving) return
      const title = input.value.replace(/[\r\n]+/g, ' ').trim()
      if (title === item.raw.title) return close()
      if (!title) return notify('Enter a title to save.')
      const offset = scroller.scrollTop
      if (!await savePlanEdit(Journal.patch(item.raw, {title}))) return input.focus()
      renameField = null
      rebuild()
      render(offset)
    }
  }
  app.addEventListener('click', (event) => {
    if (!saving) main.querySelector('.le-title-rename')?.cancelRename()
    const heading = event.target.closest('.le-story-heading .le-open')
    if (heading && !browser && state.view === 'timeline' && event.detail > 0) {
      const id = heading.dataset.value
      if (saving || !timelineNote(get(id))) return
      if (!editor) return renameInPlace(heading, get(id))
      if (!textSurface || composing) return
      const surface = textSurface
      leaveDraft(false).then(ok => {
        if (!ok || surface !== textSurface || !heading.isConnected || drafts[draftKey] || saving) return
        releaseTextSurface()
        undo()
        editor = null
        draftKey = null
        state.timelineEdit = false
        const item = get(id)
        if (timelineNote(item)) renameInPlace(heading, item)
      })
      return
    }
    if (event.target.closest('.le-entry-text') && !event.target.closest('.le-entry-actions,a,button,input,select,textarea,[role="button"],[data-do]')) {
      if (!window.getSelection().isCollapsed) return
      return openEntryText(event.target.closest('[data-direct]'), event)
    }
    const button = event.target.closest('button[data-do], .le-ring path[data-do]')
    if (button && !button.disabled && state.view==='untagged' && button.dataset.do.startsWith('ur')) {
      if (button.dataset.do === 'urArea') state.reviewArea = button.dataset.value
      return manager().reviewAction(button.dataset.do,button.dataset.value,button)
    }
    if (button && !button.disabled) {
      if (!browser && button.matches('.le-compact[data-do=read]') && timelineNote(get(button.dataset.value)))
        return run('revealTimeline', button.dataset.value)
      const note = button.matches('.le-story .le-texttap') && button.closest('.le-item').querySelector('.le-timeline-tools')
      run(note && !reviewKinds.includes(get(button.dataset.value)?.raw.reviewPeriod?.kind) ? 'inlineNotes' : button.dataset.do, button.dataset.value)
    }
  })
  app.addEventListener('submit', (event) => {
    event.preventDefault()
    if (event.target.id==='tw-form') return run('twSave')
    if (event.target.id==='bk-form') return run('bkSave')
    if (event.target.id==='ls-form') return run('lsSave')
    if (event.target.id==='rc-form') return run('rcSave')
    if(event.target.id==='tt-editor')return run('ttSave')
    if (event.target.id==='year-writing')return flushWriting()
    if (event.target.id==='pv-form') return run('pvSave')
    if (event.target.id==='fw-form') return run('fwSave')
    if (event.target.id==='pg-range') return run('growthApply')
    if (event.target.id==='pg-lesson') return run('growthSave')
    if (event.target.id==='lc-focus') return run('focusSave')
    if (state.editVision && event.target.id==='le-plan-form') return run('goalSave')
    if (event.target.id !== 'le-plan-form') run('save')
  })
  app.addEventListener('input', (event) => {
    if(['weeklyReview','finalReview'].includes(state.view) && event.target.closest('.wr-fields, .cr-outcome')){
      // Keep untouched legacy partial and unanswered outcomes intact during autosave.
      if(event.target.matches('.cr-outcome input'))event.target.dataset.outcome=event.target.checked?'yes':'no'
      const {id,key,before,label}=state.review
      state.ref=state.score.plan.id
      state.week=state.score.week
      drafts[key]={id,label,before,fields:reviewFields(),areas:[],originalAreas:[]}
      scheduleWeekly(key)
      persistDrafts().then(ok=>{if(!ok)notify('Could not store the draft '+draftLocation+'.')})
      return
    }
    if(event.target.id==='rc-career-search'){
      const section=event.target.closest('.rc-career'), q=event.target.value.trim().toLowerCase()
      for(const group of section.querySelectorAll('details')){
        if(q && !group.hasAttribute('data-was-open')) group.dataset.wasOpen=String(group.open)
        const labels=group.querySelectorAll('summary,[data-tag],.rc-career-person')
        group.hidden=!!q&&![...labels].some(el=>el.textContent.toLowerCase().includes(q))
        if(q){
          if(group.querySelector('.le-ghost[data-tag=""]')) group.querySelector('[data-tag=""]').click()
          group.open=!group.hidden
        }else if(group.hasAttribute('data-was-open')){
          group.open=group.dataset.wasOpen==='true'
          delete group.dataset.wasOpen
        }
      }
      section.querySelector('.rc-none').hidden=!!section.querySelector('details:not([hidden])')
      return
    }
    if (state.view==='search' && state.explore && event.target.id==='te-search') return explorer.search(state.explore,event.target)
    if(['ha-food-search','ha-weekly','ha-category'].includes(event.target.id))return health().filter()
    if(event.target.closest('#ha-fields'))return health().input()
    if(event.target.closest('#fi-fields'))return freedom().input()
    if(event.target.closest('#xp-fields'))return experiments().input(event.target)
    if(event.target.id==='dr-year'){
      state.wishYear=event.target.value
      return render()
    }
    if(event.target.closest('#dream-fields'))return dreams().input(event.target)
    if(event.target.closest('#rh-fields'))return rhythmDraft()
    if(event.target.closest('#wb-fields')) return void wellDraft().then(ok=>{if(!ok) notify('Draft could not be stored on this device.')})
    if(event.target.id==='wb-query'){
      state.find=event.target.value
      state.limit=20
      $('#wb-list').innerHTML=momentRows(state.find)
      return
    }
    if (state.view === 'tagManager') return manager().input(event.target)
    if (event.target.closest('#bp-form')) return bookshelf().printBook().input(event.target)
    if (event.target.closest('#bk-form')) return bookshelf().input(event.target)
    if(event.target.id==='joy-filter')return legacy().filter(event.target.value)
    if (event.target.closest('#ls-form')) return legacy().input(event.target)
    if (event.target.closest('#rc-form')) return relationships().remember()
    if (event.target.id==='rc-person') return run('rcPerson',event.target.value)
    if (event.target.id==='pv-find'||event.target.id==='pv-source') return lifeValues().search()
    if (event.target.closest('#pv-form')) return lifeValues().remember()
    if (event.target.closest('.td-correct')) return
    if (event.target.closest('#fw-form')) return lifeFocus().remember()
    if (event.target.closest('#pg-lesson')) {
      if(event.target.id==='pg-find') {
        const q=event.target.value.trim().toLowerCase()
        for(const label of app.querySelectorAll('.pg-evidence label')) label.hidden=!label.textContent.toLowerCase().includes(q)
      } else state.application=readApplication()
      return
    }
    if (event.target.closest('#lc-focus')) {
      state.editFocus.items = new FormData(event.target.form).getAll('priority')
      return
    }
    if (event.target.closest('#le-plan-form')) return rememberPlanInput(event.target)
    if(event.target.id==='le-lesson-query'){
      state.query=event.target.value
      const temp=document.createElement('div')
      temp.innerHTML=center()
      $('#le-center-results').replaceWith(temp.querySelector('#le-center-results'))
      return
    }
    if (event.target.id === 'le-people-filter') {
      state.peopleFilter = event.target.value
      updateDirectory()
      return
    }
    if (event.target.id === 'le-query') {
      search = event.target.value
      if (!excluding) setFilter(search)
      state.limit = 5
      results()
    }
  })
  app.addEventListener('change', (event) => {
    const { id, value, checked } = event.target
    if (event.target.matches('.people-photo input')) return choosePersonPhoto(event.target)
    if (id === 'le-people-sort') {
      state.peopleSort = value
      return updateDirectory()
    }
    if (id === 'le-people-group') {
      choosePeopleGroup(value)
      return
    }
    if(id==='cr-cycle') return run('finalSwitch',value)
    if(id==='wr-week') return run('scoreWeek',value)
    if(id==='fw-date') return run('fwDate',value)
    if(event.target.closest('.td-correct')) return
    if(event.target.closest('#fw-form')) return lifeFocus().remember()
    if(event.target.closest('[id^=fw-item-]') && event.target.name==='status') {
      event.target.closest('[id^=fw-item-]').querySelector('[name=move]').parentElement.hidden=value!=='Rescheduled'
      return
    }
    if (event.target.closest('#le-plan-form')) return rememberPlanInput(event.target)
    const data=event.target.dataset
    if(['area','plan','filter','yearKey','category','stage'].includes(data.growth)) {
      state[data.growth]=value
      delete state.limit
      render()
      return
    }
    if(data.filter){
      state[data.filter]=value
      render()
      return
    }
    if(data.status) return run(data.status,[data.id,value])
    if (id === 'le-other-date' || id === 'le-anchor') {
      if (Journal.validDate(value)) {
        if (id === 'le-other-date') state.otherDate = value
        else {
          state.anchor = value
          delete state.otherDate
        }
      }
      render()
      return
    }
    if (id === 'le-only' || id === 'le-untagged-only') {
      if (id === 'le-only') flagged = checked
      else untaggedOnly = checked
      results()
      return
    }
    const type = id.slice(3)
    if (!['areaMonth', 'year', 'period', 'axis', 'first', 'second'].includes(type)) return
    if(type==='year' && activeWriting()?.id==='year-writing'){
      if(state.year===value)return
      if(writingPending){
        const form=activeWriting()
        writingPending.then(()=>{if(form.isConnected && event.target.value===value)event.target.dispatchEvent(new Event('change',{bubbles:true}))})
        return
      }
      if(writingTimer)flushWriting()
    }
    jump(type, value)
    if (type === 'axis') {
      delete state.first
      delete state.second
    }
    if (type === 'first' || type === 'second') {
      const other = type === 'first' ? 'second' : 'first'
      const current = $('#le-' + other).value
      state[other] = current === value ? event.target.querySelector('option[selected]')?.value : current
    }
    state.flash = 0
    render(type === 'first' || type === 'second' ? scroller.scrollTop : 0)
  })
  function refreshDay() {
    if ((['actionPlan','reviewReflection','balanceArea','commitments','today','year','dashboard','weeklyScore','weeklyReview','finalReview','rhWeek','dashSection','growthSection','fwHome','fwAlign'].includes(state.view) || (state.view==='guide' && state.ref==='Quarterly')) && !document.hidden && state.asOf !== today())
      render(scroller.scrollTop)
    if (timelineDay && state.view === 'timeline' && !document.hidden && timelineDay !== today())
      render(scroller.scrollTop)
  }
  document.addEventListener('visibilitychange', refreshDay)
  window.addEventListener('journal-command', (e) => {
    if (e.detail === 'healthLock')return lockHealth()
    if (e.detail === 'financeLock')return lockFinance()
    if (e.detail === 'active') refreshDay()
    if (!browser && (e.detail === 'active' || e.detail === 'push')) wakeTimeline()
    else if (e.detail === 'push') replica.sync()
    else if (e.detail === 'active' || e.detail === 'sync') replica.sync()
    else if (e.detail === 'new') run('compose')
    else if (e.detail === 'search') run('search')
  })
  narrow.addEventListener('change', () => {
    if (!editor && replica.ready) render(scroller.scrollTop)
  })
  theme.addEventListener('change', landscape)
  new ResizeObserver(() => { positionBackButton(); landscape() }).observe($('#le-cover'))
  window.addEventListener('offline', () => { if (state.view === 'sync') updated() })
  setInterval(() => {
    if (snapshot && state.view === 'sync' && !document.hidden &&
        Object.values(snapshot.rows).some(r => snapshot.now - r.checked + (Date.now()-snapshot.fetched)/1000 >= 120)
        && document.querySelector('.le-sync strong')?.textContent.includes('Fully synchronized')) updated()
  }, 1000)
  window.addEventListener('online', () => replica.sync())
  // Hold one authenticated request while Timeline is visible. A save wakes it.
  // Keep the normal full exchange as fallback if receipts are unavailable.
  let checkingTimeline = 0, nextTimelineCheck = 0, watchID = 0, lastWatch = 0
  let waking
  function wakeTimeline() {
    if (document.hidden) return
    if (!window.lifeFastCache || state.view !== 'timeline' || !replica.ready || !replica.paired)
      return replica.resume()
    if (waking) return waking
    // Focus, visibility and silent notifications can arrive together. Adopt a
    // background save first, otherwise keep the in-flight compact watch alive.
    waking = native({op:'backgroundRevision'}).then(result => {
      if (result.revision > replica.cache.revision || replica.cache.pending.length || !replica.lastSync)
        return replica.resume()
      nextTimelineCheck = 0
      return checkTimelineRevision()
    }).catch(() => replica.resume()).finally(() => { waking = null })
    return waking
  }
  if (!browser && window.lifeFastCache) {
    document.addEventListener('visibilitychange', wakeTimeline)
    window.addEventListener('pageshow', e => { if (e.persisted) wakeTimeline() })
  }
  function canCheckTimeline() {
    return state.view === 'timeline' && !document.hidden && navigator.onLine !== false &&
      replica.ready && replica.paired && !replica.busy && !replica.retryTimer &&
      !saving && replica.cache.revision > 0 && !replica.cache.pending.length
  }
  async function checkTimelineRevision() {
    const now = Date.now()
    if (now < nextTimelineCheck || !canCheckTimeline()) return
    // The server waits at most eight seconds. A suspended WebKit reply must
    // never own the watch forever. Ignore replies from superseded requests.
    if (checkingTimeline && now >= checkingTimeline && now - checkingTimeline < 12000) return
    checkingTimeline = now
    const id = ++watchID
    nextTimelineCheck = Date.now() + 4000
    try {
      const base = replica.cache.revision
      const result = await native({ op:'watch', revision:base })
      if (id !== watchID) return
      const {server:revision, index, event, name, preview} = result?.value || {}
      if (result?.status !== 200 || !Number.isSafeInteger(revision)) return
      lastWatch = Date.now()
      nextTimelineCheck = 0
      if (replica.cache.revision !== base || revision <= base || !canCheckTimeline()) return
      const data = replica.cache.data
      if (revision === base + 1 && Number.isInteger(index) && event?.id &&
          data.events[index]?.id === event.id) {
        const events = data.events.slice()
        events[index] = event
        livePreview = name && event.journalFiles?.includes(name) && typeof preview === 'string'
          ? {name,preview} : null
        const removed = data.events[index].journalFiles?.find(n => !event.journalFiles?.includes(n))
        const wasVisible = removed && Array.from(main.querySelectorAll('[data-media]')).some(b => b.dataset.media === removed)
        if (livePreview || removed) showLivePhoto(data.events[index],event,revision)
        await replica.sync(false, {status:200,revision,data:{...data,events}})
        if (replica.cache.revision === base && !editor && state.view === 'timeline') render(scroller.scrollTop)
        if (wasVisible && replica.cache.revision === revision &&
            !Array.from(main.querySelectorAll('[data-media]')).some(b => b.dataset.media === removed))
          afterPhotoPaint(main,5)
      } else await replica.sync()
    } catch { /* The regular sync handles connectivity and retries. */ }
    finally {
      if (id === watchID) {
        checkingTimeline = 0
        if (window.lifeFastCache && !nextTimelineCheck && canCheckTimeline())
          setTimeout(checkTimelineRevision, 0)
      }
    }
  }
  if (!browser) setInterval(checkTimelineRevision, 200)
  setInterval(
    () => {
      refreshDay()
      if (!browser && canCheckTimeline() && Date.now() - lastWatch < 12000) return
      if (!document.hidden && replica.paired && !replica.busy) replica.sync()
    },
    browser ? 30000 : 60000,
  )
  for(const type of ['input','change','compositionend'])app.addEventListener(type,scheduleWriting)
  async function start() {
    try {
      if (browser) loadDrafts()
      await replica.load()
      await loadPatterns()
      if (!browser) loadDrafts()
    } catch {
      updated()
      return
    }
    updated()
    if (replica.paired && !browser) replica.sync()
  }
  start()
})()
