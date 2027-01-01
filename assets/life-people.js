/* Generated from ios/LifeEvents/Web by scripts/build-life-timeline.cjs. */
'use strict'
// Shared by the journal, assessment and table. Stored records use names or stable IDs.
window.lifeAreaOrder = Object.freeze([
  'Health', 'Intellectual', 'Emotional', 'Spiritual', 'Character', 'Love',
  'Parent', 'Social', 'Career', 'Financial', 'Quality of Life', 'Life Vision'
])
;(() => {
  const defaultAreas = window.lifeAreaOrder
  const areaRank = new Map(defaultAreas.map((name, i) => [name, i]))
  const orderAreas = window.orderLifeAreas = (items, name = x => x) => {
    const rank = value => areaRank.get(value) ?? defaultAreas.length
    return [...items].sort((a, b) => {
      const left = name(a), right = name(b)
      return rank(left) - rank(right) || String(left).localeCompare(String(right), 'en')
    })
  }
})()
// Shared picker for people, tags and life areas. Nothing is written to the journal until the form saves.
window.JournalPeople = (() => {
  const clean = (name) => name.trim().replace(/\s+/g, ' ')
  const key = (name) => clean(name).normalize('NFC').toLowerCase()
  const split = (text) =>
    String(text || '')
      .split(/[,，\r\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
  function frequentTags(entries, directory, now = new Date()) {
    // Compare local calendar dates so daylight saving changes don't shift the cutoff.
    const end = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
    const first = new Date(end - 89 * 86400000).toISOString().slice(0,10)
    const last = new Date(end).toISOString().slice(0,10)
    const counts = new Map()
    for (const {date, entryTags} of entries) {
      if (!date || date < first || date > last) continue
      for (const id of new Set(entryTags.map(key))) {
        if (directory.has(id)) counts.set(id, (counts.get(id) || 0) + 1)
      }
    }
    return [...counts.keys()].sort((a,b) =>
      counts.get(b) - counts.get(a) || a.localeCompare(b)).slice(0,10)
  }
  function mount(container, { value = '', names = [], aliases = [], label = 'People', tagMode = false, recentEntries, tagPaths, tagAreas, paintFilter, areaTitle = name => name, onAreasChange, decorateArea, displayPerson } = {}) {
    const areaMode = Boolean(onAreasChange)
    const kind = areaMode ? 'area' : tagMode ? 'tag' : 'person'
    const parse = tagMode ? text => Journal.entryTags(split(text).join(',')) : split
    const typedValue = () => tagMode ? parse(input.value)[0] || '' : clean(input.value)
    const previous = new Map(aliases)
    const original = areaMode ? value : parse(value).map((name) => previous.get(name) || name)
    // Exact tags win. Only use a case-insensitive alias for typed input when
    // it cannot redirect a separate, still-active spelling to another person.
    const folded = new Map()
    for (const [old, keep] of aliases) {
      const id = key(old)
      folded.set(id, folded.has(id) && folded.get(id) !== keep ? null : keep)
    }
    for (const name of [...original, ...names]) if (!previous.has(name)) folded.delete(key(name))
    const canonical = (name) => previous.get(name) || folded.get(key(name)) || name
    // Preserve exact area identities, including custom names containing commas.
    const identity = areaMode ? name => name : key
    const selected = new Map()
    const directory = new Map()
    for (const name of original) if (!selected.has(identity(name))) selected.set(identity(name), name)
    for (const name of [...selected.values(), ...names.map(canonical)]) {
      if (key(name) && !directory.has(identity(name))) directory.set(identity(name), name)
    }
    const parents = new Set()
    const paths = new Map()
    const areaRanks = new Map()
    let refreshBrowser
    function indexTags() {
      paths.clear()
      parents.clear()
      areaRanks.clear()
      if (!tagPaths) return
      for (const [id,name] of directory) {
        const branches = tagPaths(name)
        paths.set(id, branches)
        for (const path of branches) {
          // An area-assigned root remains a heading even before its first child.
          if (path.length === 1 && tagAreas?.get(name.toLowerCase())) parents.add(id)
          for (const ancestor of path.slice(0,-1)) parents.add(key(ancestor))
        }
      }
      if (tagAreas) {
        const areas = [...new Set(tagAreas.values())].filter(Boolean)
        window.orderLifeAreas(areas).forEach((area, i) => areaRanks.set(area, i))
      }
    }
    indexTags()
    const branchRank = row => areaRanks.get(tagAreas?.get(row.path[0].toLowerCase())) ?? areaRanks.size
    function compareBranches(a,b) {
      const byArea = branchRank(a) - branchRank(b)
      if (byArea) return byArea
      for (let i = 0; i < Math.min(a.path.length,b.path.length); i++) {
        const order = key(a.path[i]).localeCompare(key(b.path[i]))
        if (order) return order
      }
      return a.path.length - b.path.length
    }
    const initial = [...selected.values()].join(', ')
    let active = -1,
      results = [],
      composing = false,
      touchingList = false
    // Only static markup here. Names and searches are always inserted as text.
    container.innerHTML = `<div class="lp-picker">
      <label for="le-${kind}-query"></label>
      <div id="le-${kind}-tags" role="group" aria-label="Selected ${areaMode ? 'life areas' : tagMode ? 'tags' : 'people'}"></div>
      <span id="le-${kind}-hint" aria-live="polite"></span>
      <div class="lp-find">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>
        <input id="le-${kind}-query" type="text" role="combobox" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="${tagMode ? 'none' : 'words'}" enterkeyhint="done" aria-expanded="false" aria-autocomplete="list" aria-controls="le-${kind}-options" aria-describedby="le-${kind}-hint">
        <button class="lp-clear" type="button" aria-label="Clear ${areaMode ? 'life area' : tagMode ? 'tag' : 'people'} search" hidden>×</button>
        <div id="le-${kind}-options" role="listbox" aria-label="${areaMode ? 'Life area' : tagMode ? 'Tag' : 'Name'} suggestions" hidden></div>
      </div>
    </div>`
    const root = container.firstElementChild
    const find = (selector) => root.querySelector(selector)
    const input = find('input'),
      list = find('[role="listbox"]'),
      tags = find('[role=group]')
    const hint = find('[aria-live]'),
      clear = find('.lp-clear')
    find('label').textContent = label
    if (areaMode) input.setAttribute('aria-required','true')
    // Keep room for suggestions when a phone keyboard shrinks the visible page.
    function keepVisible() {
      if (!input.isConnected || list.hidden) return
      const viewport = window.visualViewport
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight
      const rect = input.getBoundingClientRect()
      if (rect.bottom + Math.min(list.offsetHeight + 8, 145) > bottom)
        input.scrollIntoView({ block: 'center' })
    }
    function close() {
      window.visualViewport?.removeEventListener('resize', keepVisible)
      list.hidden = true
      input.setAttribute('aria-expanded', 'false')
      input.removeAttribute('aria-activedescendant')
      active = -1
      touchingList = false
    }
    function clearMessage() {
      hint.textContent = ''
      input.removeAttribute('aria-invalid')
    }
    function changed() {
      if (areaMode) onAreasChange([...selected.values()])
      renderTags()
      clearMessage()
      root.dispatchEvent(new Event('input', { bubbles: true }))
    }
    const alphabetical = (a,b) => key(a.name).localeCompare(key(b.name))
    // Sort a display copy so saving preserves the original selection order.
    const displayOrder = rows => areaMode ? window.orderLifeAreas(rows, row => row.name) : rows
    let linked = new Map()
    const sortedSelection = () => displayOrder([...new Map([...linked, ...selected])].map(([id,name]) => ({id,name})).sort(alphabetical))
    function captionFor(el,name) {
      if (displayPerson) el.dataset.profileName = name
      el.textContent = displayPerson ? displayPerson(name) : name
    }
    function tagCaption(name) {
      const area = tagAreas?.get(name.toLowerCase())
      return area && key(area) !== key(name) ? area + ' › ' + name : name
    }
    function renderTags() {
      tags.replaceChildren()
      for (const [idx, {id, name}] of sortedSelection().entries()) {
        const tag = document.createElement('span')
        const caption = document.createElement('span')
        if (tagMode) caption.dataset.tagName = name
        captionFor(caption,tagMode ? tagCaption(name) : name)
        if (decorateArea) tag.classList.add('le-tag')
        decorateArea?.(tag, caption, name)
        if (linked.has(id) && !selected.has(id)) {
          tag.title = 'Assigned by tag'
          tag.append(caption)
          tags.append(tag)
          continue
        }
        const remove = document.createElement('button')
        remove.type = 'button'
        remove.textContent = '×'
        remove.setAttribute('aria-label', 'Remove ' + name)
        remove.addEventListener('click', (event) => {
          selected.delete(id)
          close()
          changed()
          if (root.closest('.lp-people-only[open]')) suggest()
          hint.textContent = name + ' removed'
          setTimeout(() => {
            if (hint.textContent === name + ' removed') hint.textContent = ''
          }, 1600)
          if (event.detail === 0) {
            const remaining = tags.querySelectorAll('button')
            ;(remaining[idx] || remaining[idx - 1] || input).focus()
          }
        })
        tag.append(caption, remove)
        tags.append(tag)
      }
    }
    function add(names, fromSuggestion = false) {
      for (const name of names.map(canonical)) {
        const id = identity(name)
        if (!id || selected.has(id)) continue
        if (areaMode && !directory.has(id)) continue
        if (!directory.has(id)) directory.set(id, clean(name))
        selected.set(id, directory.get(id))
      }
      if (fromSuggestion) {
        close()
        changed()
        return
      }
      input.value = ''
      clear.hidden = true
      changed()
      input.focus({ preventScroll: true })
      suggest()
    }
    function choose(result) {
      if (linked.has(result.name) && !selected.has(result.name)) {
        add([result.name])
        return
      }
      if (result.checked) selected.delete(identity(result.name))
      add(result.checked ? [] : [result.name])
    }
    function browseTags() {
      const inline = root.closest('form[data-inline]')
      const dialog = document.createElement(inline ? 'div' : 'dialog')
      dialog.className = inline ? 'lp-browser lp-inline' : 'lp-browser'
      dialog.setAttribute('aria-label', 'Select tags')
      dialog.innerHTML = `<div class="lp-top"><strong>Select tags</strong><button type="button" autofocus>Done</button></div>
        <div class="lp-tools"><input type="search" placeholder="Search all tags" aria-label="Search all tags">
        <button type="button" class="lp-filter" aria-expanded="false"></button></div>
        <div style="min-width:0">
          <div class="lp-frequent" role="group" aria-label="Frequently Used" hidden>
            <b>Frequently Used</b><div></div>
          </div>
          <div class="lp-picked" aria-live="polite"></div>
        </div>
        <div class="lp-body"><nav aria-label="Life Areas"></nav><div class="lp-groups"></div></div>`
      const search = dialog.querySelector('input')
      const jump = dialog.querySelector('.lp-filter')
      const nav = dialog.querySelector('nav')
      const groups = dialog.querySelector('.lp-groups')
      const picked = dialog.querySelector('.lp-picked')
      function element(host, type, text, cls) {
        const el = document.createElement(type)
        if (cls) el.className = cls
        el.textContent = text
        if (type === 'button') el.type = 'button'
        host.append(el)
        return el
      }
      const browserRows = () => [...directory].flatMap(([id,name]) =>
        (paths.get(id) || [[name]]).map(path => ({name,path}))).sort(compareBranches)
      const frequent = dialog.querySelector('.lp-frequent')
      const shortcuts = new Map()
      for (const id of frequentTags(recentEntries?.() || [], directory)) {
        const chip = element(frequent.querySelector('div'),'button',directory.get(id))
        chip.onclick = () => toggle(id)
        shortcuts.set(chip,id)
      }
      let rows = browserRows()
      const buttons = new Map()
      function refresh() {
        frequent.hidden = !shortcuts.size || !!search.value || activeArea !== null
        for (const [chip,id] of shortcuts) chip.setAttribute('aria-pressed',String(selected.has(id)))
        picked.replaceChildren()
        element(picked,'span','Selected · ' + selected.size)
        for (const {name,id} of sortedSelection()) {
          const chip = element(picked,'button',tagCaption(name) + ' ×')
          chip.setAttribute('aria-label','Remove ' + name)
          chip.onclick = () => toggle(id)
        }
        if (!search.value && activeArea === null) {
          for (const suggestion of container.querySelectorAll('.le-tag-ideas:not([hidden]) button')) {
            const id = key(suggestion.textContent.slice(1))
            if (!directory.has(id) || selected.has(id)) continue
            const idea = element(picked,'button',suggestion.textContent,'lp-idea')
            idea.setAttribute('aria-label',suggestion.getAttribute('aria-label'))
            idea.onclick = () => toggle(id)
          }
        }
        for (const [button,id] of buttons) button.setAttribute('aria-pressed',String(selected.has(id)))
      }
      function toggle(id) {
        if (selected.has(id)) selected.delete(id)
        else selected.set(id,directory.get(id))
        changed()
        refresh()
      }
      let filters
      let activeArea = null
      function filter(index) {
        activeArea = filters[index]
        jump.replaceChildren(...Array.from(nav.children[index].childNodes,n=>n.cloneNode(true)))
        jump.style.cssText = nav.children[index].style.cssText
        if (dialog.classList.contains('lp-choosing')) toggleMenu(false)
        Array.from(nav.children).forEach((button,i) =>
          button.setAttribute('aria-pressed',String(i === index)))
        search.placeholder = activeArea === null ? 'Search all tags' : 'Search this area'
        search.setAttribute('aria-label',search.placeholder)
        draw()
      }
      refreshBrowser = () => {
        const offset = groups.scrollTop
        rows = browserRows()
        nav.replaceChildren()
        filters = [null,...window.orderLifeAreas([...new Set(rows.map(row =>
          tagAreas.get(row.name.toLowerCase())).filter(Boolean))])]
        if (rows.some(row => !tagAreas.get(row.name.toLowerCase()))) filters.push('')
        filters.forEach((area,index) => {
          const title = area === null ? 'All areas' : area || 'Unassigned'
          const option = element(nav,'button',title)
          if (area) paintFilter?.(option,area)
          option.onclick = () => filter(index)
        })
        filter(Math.max(0, filters.indexOf(activeArea)))
        groups.scrollTop = offset
      }
      function draw() {
        const term = key(search.value.trimStart().replace(/^[#＃]+/, ''))
        groups.replaceChildren()
        buttons.clear()
        const sections = new Map()
        const branches = new Map()
        const parentPaths = new Set(rows.map(({path}) => JSON.stringify(path.slice(0,-1).map(key))))
        for (const {name,path} of rows) {
          if (term && !path.some(part => key(part).includes(term))) continue
          const own = tagAreas.get(name.toLowerCase()) || ''
          // Shared Career tags also appear in the Social relationship branch.
          const branchArea = key(path[0])==='relationships' ? tagAreas.get('relationships') : own
          if (activeArea !== null && branchArea !== activeArea) continue
          const area = activeArea ?? (tagAreas.get(path[0].toLowerCase()) || '')
          let section = sections.get(area)
          if (!section) {
            const title = area ? areaTitle(area) : 'Unassigned'
            section = element(groups,'section','')
            sections.set(area,section)
            const heading = element(section,'h2',title)
            if (area) paintFilter?.(heading,area)
            const color = heading.style.getPropertyValue('--area')
            if (!inline && color) {
              section.dataset.section = area
              section.style.setProperty('--tag-area',color)
            }
          }
          const parent = parentPaths.has(JSON.stringify(path.map(key)))
          const lineage = path.slice(0,-1)
          const branchKey = parts => JSON.stringify([area,...parts.map(key)])
          const ancestor = branches.get(branchKey(lineage))
          let branch = ancestor
          if (parent || !branch) {
            const host = element((lineage.length && ancestor) || section,'div','','lp-branch')
            if (!parent && !ancestor && lineage.length)
              element(host,'small',lineage.join(' › '))
            else if (!parent) {
              host.classList.add('tm-standalone')
              element(host,'span','Standalone')
            }
            branch = element(host,'div','','tm-children lp-chips')
            branches.set(branchKey(parent ? path : lineage),branch)
          }
          const id = key(name)
          const button = element(branch,'button',name,parent ? 'lp-parent' : '')
          if (parent) {
            branch.before(button)
            if (!ancestor && lineage.length) element(button,'small',lineage.join(' › '))
          }
          button.title = path.join(' › ')
          if (own && own !== area) {
            if (inline) element(button,'small',own)
            else {
              button.title += ' · ' + own
              button.setAttribute('aria-description',own)
            }
          }
          buttons.set(button,id)
          button.onclick = () => toggle(id)
        }
        for (const section of sections.values()) {
          const standalone = section.querySelector('.tm-standalone')
          if (standalone) section.append(standalone)
        }
        if (!buttons.size) element(groups,'p','No matching tags')
        const names = parse(search.value)
        if (names.some(name => !directory.has(key(name)))) {
          const create = element(groups,'button','Add “' + names.join(', ') + '”')
          groups.prepend(create)
          create.onclick = () => {
            add(names,true)
            for (const [id,name] of directory) {
              if (!paths.has(id)) {
                paths.set(id,[[name]])
                rows.push({name,path:[name]})
              }
            }
            rows.sort(compareBranches)
            search.value = ''
            filter(0)
          }
        }
        groups.scrollTop = 0
        refresh()
      }
      function toggleMenu(open) {
        dialog.classList.toggle('lp-choosing',open)
        jump.setAttribute('aria-expanded',String(open))
        if (open) nav.querySelector('[aria-pressed=true]').focus()
        else jump.focus()
      }
      jump.onclick = () => toggleMenu(!dialog.classList.contains('lp-choosing'))
      search.onfocus = () => {
        dialog.classList.remove('lp-choosing')
        jump.setAttribute('aria-expanded','false')
      }
      search.oninput = draw
      if (inline) {
        dialog.querySelector('.lp-top').remove()
        jump.hidden = true
        root.append(dialog)
        refreshBrowser()
        return
      }
      dialog.querySelector('button').onclick = () => dialog.close('done')
      const viewport = window.visualViewport
      const resize = () => {
        if (viewport && viewport.height < window.innerHeight - 80) {
          dialog.style.height = viewport.height + 'px'
          dialog.style.top = viewport.offsetTop + 'px'
          dialog.style.marginBlock = '0'
        } else dialog.removeAttribute('style')
      }
      viewport?.addEventListener('resize',resize)
      // Dismiss private content if locking or navigation removes the editor.
      const owner = new MutationObserver(() => {
        if (!root.isConnected && dialog.open) dialog.close()
      })
      owner.observe(document.body,{childList:true,subtree:true})
      dialog.onclose = () => {
        refreshBrowser = undefined
        owner.disconnect()
        viewport?.removeEventListener('resize',resize)
        dialog.remove()
      }
      document.body.append(dialog)
      refreshBrowser()
      dialog.showModal()
      return dialog
    }
    if (tagPaths && tagAreas) {
      const browse = document.createElement('button')
      browse.type = 'button'
      browse.className = 'lp-browse'
      browse.textContent = 'Browse all tags'
      browse.setAttribute('aria-haspopup','dialog')
      browse.onclick = browseTags
      find('.lp-find').before(browse)
      input.setAttribute('aria-label','Quick add tag')
      input.placeholder = 'Quick add tag'
    }
    function highlight(index) {
      active = index
      for (const [i, option] of Array.from(list.children).entries()) {
        option.setAttribute('aria-selected', String(i === index))
      }
      if (index < 0) input.removeAttribute('aria-activedescendant')
      else {
        const option = list.children[index]
        input.setAttribute('aria-activedescendant', option.id)
        option.scrollIntoView({ block: 'nearest' })
      }
    }
    function suggest() {
      const typed = typedValue(),
        term = key(typed)
      clear.hidden = !input.value
      if (tagPaths && !term) return close()
      results = []
      const former = new Set()
      if (term) for (const [old, keep] of previous) if (key(old).includes(term)) former.add(key(keep))
      const matches = id => key(id).includes(term) || former.has(id)
      for (const [id, name] of directory) {
        if (!selected.has(id) && !linked.has(id) && matches(id)) results.push({ name })
      }
      // The journal supplies people by memory count, with alphabetical ties.
      // Directory insertion order puts initial selections first even after removal.
      if (kind === 'person') {
        const rank = new Map(names.map((name, i) => [identity(canonical(name)), i]))
        const position = row => rank.get(identity(row.name)) ?? names.length
        results.sort((a, b) => position(a) - position(b) || alphabetical(a, b))
      } else results.sort(alphabetical)
      const aliasKey = key(canonical(typed))
      const exact = directory.get(aliasKey) || previous.get(typed) || folded.get(term)
      if (!areaMode && term && !exact) results.splice(3, 0, { name: typed, create: true })
      const checked = sortedSelection().filter(({id}) => matches(id))
        .map(({name}) => ({name, checked:true}))
      results = displayOrder(checked.concat(results))
      if (tagPaths) {
        results = results.flatMap(row => row.create ? row :
          (paths.get(key(row.name)) || [[row.name]]).map(path => ({...row,path})))
        const createIndex = results.findIndex(row => row.create)
        const create = createIndex < 0 ? null : results.splice(createIndex, 1)[0]
        results.sort(compareBranches)
        if (create) results.splice(createIndex, 0, create)
      }
      list.replaceChildren()
      for (const [i, result] of results.entries()) {
        const option = document.createElement('div')
        option.setAttribute('role', 'option')
        option.id = 'lp-' + kind + '-' + i
        if (result.create) option.className = 'lp-create'
        const leading = document.createElement('span')
        leading.setAttribute('aria-hidden', 'true')
        leading.textContent = result.create ? '+' : Array.from(result.name)[0].toUpperCase()
        const text = document.createElement('span')
        if (result.create) text.textContent = 'Add “' + result.name + '”'
        else captionFor(text,result.name)
        option.append(leading, text)
        option.setAttribute('aria-checked', String(!!result.checked))
        if (decorateArea) {
          leading.textContent = ''
          decorateArea(option, leading, result.name)
        } else if (result.checked) leading.textContent = '✓'
        if (result.path) {
          const depth = result.path.length - 1
          const parent = parents.has(key(result.name))
          const full = result.path.join(' › ')
          if (term) text.textContent = full
          else if (depth) option.style.paddingInlineStart = (9 + Math.min(depth,5)*18) + 'px'
          if (parent) {
            text.style.fontWeight = '700'
            text.prepend('📁 ')
          }
          if (!result.checked && depth && !term) leading.textContent = '↳'
          const area = tagAreas?.get(result.name.toLowerCase())
          const inherited = depth && area === tagAreas?.get(result.path[depth - 1].toLowerCase())
          if (area && (term || !inherited)) {
            const caption = document.createElement('span')
            caption.className = 'lp-tag-area'
            caption.textContent = area
            option.append(caption)
          }
          option.setAttribute('aria-label', full + (parent ? ', parent tag' : '') + (area ? ', ' + area : ''))
        }
        option.onclick = () => choose(result)
        list.append(option)
      }
      if (areaMode) hint.textContent = results.length ? '' : 'No matching life areas'
      else if (selected.has(aliasKey)) hint.textContent = 'Already added'
      if (!results.length) return close()
      if (list.hidden) {
        list.hidden = false
        window.visualViewport?.addEventListener('resize', keepVisible)
        requestAnimationFrame(keepVisible)
      }
      list.scrollTop = 0
      input.setAttribute('aria-expanded', 'true')
      highlight(-1)
    }
    function inputChanged(event) {
      if (composing || event?.isComposing) return
      clearMessage()
      if (!areaMode && /[,，\r\n]/.test(input.value)) add(parse(input.value))
      else suggest()
    }
    input.addEventListener('input', inputChanged)
    input.addEventListener('compositionstart', () => {
      composing = true
    })
    input.addEventListener('compositionend', () => {
      composing = false
      inputChanged()
    })
    input.addEventListener('paste', (event) => {
      if (areaMode) return
      const text = event.clipboardData?.getData('text/plain')
      if (!text || !/[,，\r\n]/.test(text)) return
      event.preventDefault()
      add(parse(input.value.slice(0, input.selectionStart) + text + input.value.slice(input.selectionEnd)))
    })
    input.addEventListener('browsePeople', suggest)
    input.addEventListener('focus', suggest)
    input.addEventListener('click', () => {
      if (list.hidden) suggest()
    })
    input.addEventListener('keydown', (event) => {
      if (composing || event.isComposing || event.keyCode === 229) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        if (!list.hidden) close()
        else if (input.value) clear.click()
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        if (list.hidden) suggest()
        if (!results.length) return
        const up = event.key === 'ArrowUp'
        highlight(
          active < 0
            ? up
              ? results.length - 1
              : 0
            : (active + (up ? -1 : 1) + results.length) % results.length,
        )
      } else if (event.key === 'Enter') {
        event.preventDefault()
        event.stopPropagation()
        const name = typedValue()
        if (active >= 0) choose(results[active])
        else if (areaMode && name) {
          const match = results.find(r => key(r.name) === key(name)) || (results.length === 1 && results[0])
          if (match) choose(match)
        } else if (name) add([name])
        else close()
      }
    })
    // Keep focus while clicking or scrolling results. On touch WebKit, blur can
    // precede the synthesized click, so don't unmount its target on pointerdown.
    list.addEventListener('mousedown', (event) => event.preventDefault())
    list.addEventListener('pointerdown', () => {
      touchingList = true
    })
    for (const type of ['pointerup', 'pointercancel'])
      list.addEventListener(type, () => {
        touchingList = false
      })
    input.addEventListener('blur', () => {
      if (!touchingList && !root.closest('.lp-people-only[open]')) close()
    })
    clear.onclick = () => {
      input.value = ''
      clearMessage()
      input.focus()
      suggest()
    }
    renderTags()
    return {
      refreshTags(catalog, pathsFor) {
        tagPaths = pathsFor
        tagAreas.clear()
        for (const {name,area} of catalog) {
          tagAreas.set(name.toLowerCase(),area)
          directory.set(key(name),name)
        }
        indexTags()
        renderTags()
        if (!list.hidden) suggest()
        refreshBrowser?.()
      },
      setLinkedAreas(names) {
        if (!areaMode) return
        linked = new Map(names.map(name => [name, name]))
        renderTags()
        if (!list.hidden) suggest()
      },
      browseTags,
      suggestTag(name) {
        if (tagMode && directory.has(identity(name)) && !selected.has(identity(name))) add([name],true)
      },
      value() {
        const joined = [...selected.values()].join(', ')
        return joined === initial ? value : joined
      },
      validate() {
        if (!clean(input.value)) return true
        input.focus()
        suggest()
        input.setAttribute('aria-invalid', 'true')
        hint.textContent = 'Choose a name, add it, or clear the search before saving.'
        return false
      },
    }
  }
  return { mount, split }
})()
