'use strict'
window.JournalEditor = function ({ esc, cover, areas, decorateArea, selected, tagAreas, story, period, text, today, mode, journal, draft, btn, draftLocation, seed, candidates, reflectionQuestions, reviewKinds, reviewEntries, quarterSnapshot }) {
  let raw = mode === 'new' ? null : draft?.base ?? story?.raw
  // Display the single editable lesson separately from any journal prose.
  // Untouched legacy entries retain their exact original representation.
  let dailyNotes = raw?.focusDate ? Journal.withoutDailyLesson(raw) : null
  const decision = raw?.decision || seed?.decision
  const review = draft?.reviewPeriod ?? raw?.reviewPeriod ?? seed?.reviewPeriod
  const linked = new Set(draft?.linkedIds ?? raw?.linkedIds ?? seed?.linkedIds ?? [])
  const guided = journal && reviewKinds.includes(review?.kind)
  const reviewTag = guided && mode==='new' && !raw ? review.kind+' Review' : ''
  const tagsForSave = input => Journal.entryTags(reviewTag ? reviewTag+', '+input : input).join(', ')
  const quarterly = review?.kind==='Quarterly' && journal
  const quarter = quarterly && !raw ? draft?.quarter ?? quarterSnapshot(review) : null
  function planningFields() {
    if (!quarter) return quarterly?'<p class="le-mini">The original quarterly reflection and plan stay in the saved review. Write another review to create a new plan.</p>':''
    const values = draft?.planning ?? {}
    const text = (key,label)=>`<label class="le-field">${esc(label)}<textarea name="${key}" rows="2">${esc(values[key]||'')}</textarea></label>`
    const checks = (name,items,label)=>items.length?`<fieldset><legend>${label}</legend>${items.map((x,i)=>
      `<label><input type="checkbox" name="${name}" value="${i}" ${values[name]?.includes(String(i))?'checked':''}><span>${esc(x.text||x.title)}</span></label>`).join('')}</fieldset>`:''
    return `<section class="le-form le-quarter-form"><h3>Plan for ${esc(quarter.next)}</h3>
      <p class="le-mini">Optional · Based on the review opened ${esc(quarter.recorded)}. Saving records a plan. It won’t change your goals, commitments or follow-up statuses.</p>
      ${[1,2,3].map(n=>text('priority'+n,'Priority '+n)).join('')}
      ${checks('focus',quarter.objectives,'Goals to focus on')}
      ${text('newGoals','Other goals')}
      ${checks('retain',quarter.records,'Commitments to focus on')}
      ${text('adjust','Commitments to establish or adjust')}
      ${text('milestones','Important milestones')}
      ${text('oneChange','One thing I’ll do differently')}
      ${checks('carry',quarter.pending,'Carry forward only the items I select')}
    </section>`
  }
  function readPlanning(controls) {
    const data = new FormData(controls.namedItem('notes').form)
    const values = {}
    for (const key of ['priority1','priority2','priority3','newGoals','adjust','milestones','oneChange'])
      values[key] = data.get(key)||''
    for (const key of ['focus','retain','carry']) values[key] = data.getAll(key)
    return values
  }
  function freezeQuarter(controls) {
    const values = readPlanning(controls)
    const chosen = (items,ids)=>items.filter((_,i)=>ids.includes(String(i)))
    const {pending,...saved} = quarter
    const plan = {
      priorities:[values.priority1,values.priority2,values.priority3].map(x=>x.trim()).filter(Boolean),
      goals:[...chosen(quarter.objectives,values.focus).map(g=>g.title),values.newGoals.trim()].filter(Boolean),
      commitments:[...chosen(quarter.records,values.retain).map(r=>r.title),values.adjust.trim()].filter(Boolean),
      milestones:values.milestones,change:values.oneChange,carry:chosen(pending,values.carry),
    }
    return {...saved,plan,reflection:controls.namedItem('notes').value,savedAt:new Date().toISOString()}
  }

  let promptIndex = seed?.promptIndex ?? draft?.promptIndex ?? 0
  function guidance() {
    if (!guided) return ''
    const list = reviewEntries(review)
    const questions = reflectionQuestions(review, list)
    return `<section class="le-look le-writing"><h3>${esc(review.kind)} review · ${esc(review.label)}</h3>
      <div class="le-row">${questions.map(([label],i) => `<button type="button" class="le-ghost" data-question="${i}" aria-pressed="${i===promptIndex}">${label}</button>`).join('')}</div>
      ${questions.map(([label,q],i) => `<p data-prompt="${i}" ${i===promptIndex?'':'hidden'}>${Journal.periodPrompt(review.kind,label,q,esc)}</p>`).join('')}
      <p class="le-mini">${quarterly?'Switch questions as you write. Save keeps a dated copy of your review and plan.':'Switch questions as you write. Only your words are saved.'}</p>
      <details><summary>Revisit memories (${list.length})</summary><div class="le-sources">
      ${list.map(x => `<details><summary>${esc(x.date)} · ${esc(x.title)}</summary><p class="le-note">${esc([x.raw.mood && 'Mood · '+x.raw.mood, x.raw.energy && 'Energy · '+x.raw.energy, x.note, x.lesson, x.next].filter(Boolean).join('\n'))}</p></details>`).join('')}
      </div></details></section>`
  }
  function linkPicker() {
    if (!['edit','new'].includes(mode)) return ''
    return `<details class="le-links" ${linked.size ? 'open' : ''}><summary>Linked memories</summary>
      <div id="le-picked"></div><label class="le-field">Find a memory<input id="le-link-query" type="search" placeholder="Date, title, person or text"></label>
      <div class="le-sources" id="le-options"></div></details>`
  }
  function mountLinks() {
    const query = document.getElementById('le-link-query')
    const picked = document.getElementById('le-picked')
    const options = document.getElementById('le-options')
    function rows() {
      const term = query.value.trim().toLowerCase()
      const row = x => `<button type="button" data-link="${esc(x.id)}" aria-pressed="${linked.has(x.id)}">
        <span>${esc(x.date)} · ${esc(x.title)}</span><strong>${linked.has(x.id) ? 'Remove' : 'Link'}</strong></button>`
      picked.innerHTML = candidates.filter(x => linked.has(x.id)).map(row).join('')
      const matches = candidates.filter(x => !linked.has(x.id) &&
        [x.date,x.title,x.note,x.lesson,x.raw.decision?x.raw.reason:"",...x.people].join(' ').toLowerCase().includes(term))
      options.innerHTML = matches.slice(0,15).map(row).join('') ||
        '<p class="le-mini">No matching memories</p>'
    }
    query.addEventListener('input', rows)
    query.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault() })
    query.closest('details').addEventListener('click', e => {
      const button = e.target.closest('button[data-link]')
      if (!button) return
      const id = button.dataset.link
      if (!linked.delete(id)) linked.add(id)
      rows()
      query.form.dispatchEvent(new Event('input', { bubbles:true }))
    })
    rows()
  }
  const yearly = raw && Journal.isYearly(raw)
  const initialAreas = draft ? draft.originalAreas.map((name) => areas.indexOf(name)) : [...(selected || [])]
  if (draft) selected.splice(0, selected.length, ...draft.areas.map((name) => areas.indexOf(name)))
  if (reviewTag && !selected.length && areas.includes('Life Vision')) selected.push(areas.indexOf('Life Vision'))
  const initial = {}
  // A retry after an interrupted acknowledgement must refer to the same memory.
  const createdAt = draft?.createdAt ?? new Date().toISOString()
  let draftId = draft?.id
  function ensureId() {
    draftId ??= 'life-' + Array.from(crypto.getRandomValues(new Uint8Array(16)),
      (n) => n.toString(16).padStart(2, '0')).join('')
    return draftId
  }
  function field(name, label, placeholder = '', rows = 0) {
    let value = name === 'notes' && dailyNotes !== null ? dailyNotes : raw?.[name] ?? ''
    if (name === 'title' && !raw && review) {
      const titles = { Monthly: '每月回顾', Quarterly: '每季度回顾', Yearly: '每年回顾' }
      value = (titles[review.kind] ?? review.kind + ' review') + ' · ' + review.label
    }
    if (!raw && !draft && ['title','action','notes'].includes(name) && seed?.[name]) value=seed[name]
    if (name === 'date' && !raw) value = today
    if (name === 'entryTime' && !raw) value = new Date(createdAt).toTimeString().slice(0, 5)
    if (name === 'reflection') value = text ?? ''
    if (name === 'lesson' && /^Imported from Google Sheet tab "/.test(value)) value = ''
    if (name === 'action' && value === 'Review and decide the next concrete action.') value = ''
    const date = name === 'date' || name === 'endDate' || name === 'reviewDate'
    const type = name === 'entryTime' ? 'time' : date && (!value || Journal.validDate(value)) ? 'date' : 'text'
    // Native text controls normalize newlines. Keep untouched source values verbatim.
    initial[name] = String(value).replace(/\r\n?|\n/g, rows ? '\n' : '')
    const attrs = `name="${name}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}${journal && name === 'title' ? ' required' : ''}`
    const input = rows
      ? `<textarea ${attrs} rows="${rows}">\n${esc(initial[name])}</textarea>`
      : `<input ${attrs} type="${type}" value="${esc(initial[name])}">`
    if (!decision && name === 'notes') return `<div class="le-field"><span id="le-body-label">${label}</span>${input}</div>`
    return `<label class="le-field">${label}${input}</label>`
  }
  function lessonFields() {
    return (
      field('lesson', 'What did I learn?', '', mode === 'lesson' ? 6 : 3) +
      field('action', 'What will I do next?', 'One small step…', 2)
    )
  }
  function content() {
    if (mode === 'lesson' || mode === 'reflect') {
      cover('Reflection')
      const prompt =
        period?.length === 4
          ? 'Which choice would you make again, and why?'
          : 'What would you make time for again?'
      return (
        `<h3>${esc(mode === 'lesson' ? story.title : period.replace(/-00$/, ' · Yearly notes'))}</h3>` +
        (mode === 'lesson' ? lessonFields() : field('reflection', prompt, '', 8))
      )
    }
    if (journal) {
      cover(guided ? review.label : raw ? 'Edit journal entry' : 'Write in Journal')
      return `${field('title', 'Title (required)', 'Title')}
        ${guidance()}
        ${field('notes', quarterly?'Reflection (required)':'Journal', quarterly ? 'What’s on your mind?' : '', 10)}
        ${guided ? '' : '<div class="page-extras" hidden></div><section class="page-options le-form" hidden>'}
        ${guided ? '' : field('journalPlace','Location','Place or address')}
        ${field('entryTags', 'Tags (required)')}
        <div id="le-people"></div>
        <div class="le-split"><span class="le-mini" id="le-draft-status" role="status">${draft ? 'Draft restored' : 'Drafts stay ' + draftLocation}</span>
        <details class="le-discard"><summary>Discard draft</summary>${btn('discard', 'Confirm discard', 'le-ghost')}</details></div>
        ${planningFields()}
        ${guided ? `<section class="le-form le-next-step">${lessonFields()}
          <p class="le-mini">Your next step will appear in the Follow-up Center after saving.</p></section>` : ''}
        <details ${raw?.sourceColumn || draft?.fields.sourceColumn ? 'open' : ''}><summary>Topic</summary>
        <div class="le-form le-cue">
        ${field('sourceColumn', 'Topic')}</div></details>
        ${guided ? '' : `<details ${raw?.focusDate&&(draft?.fields?.lesson??raw.lesson)?'open':''}><summary>Lessons and next steps</summary><div class="le-form le-cue">${lessonFields()}</div></details>`}
        <div class="le-pair">${field('date', 'Date')}${field('entryTime', 'Time')}</div>`
    }
    cover(decision ? 'Decision Journal' : raw ? 'Edit event' : 'New event')
    if (decision) initial.outcomeMatch = raw?.outcomeMatch || ''
    if (decision) initial.again = raw?.again || ''
    const dates = `<div class="le-pair">${field('date', 'Date', 'YYYY-MM-DD')}${field('endDate', 'End date (optional)', 'YYYY-MM-DD')}</div>
   ${yearly ? '<p class="le-mini">Only the year is known. Change the date or confirm it below to record the exact day.</p><label class="le-inline"><input name="exactDate" type="checkbox">This is the exact date</label>' : ''}`
    const notes = field('notes', decision ? 'Notes' : 'Event', decision ? 'What stood out?' : '', decision ? 5 : 10)
    const people = '<div id="le-people"></div>'
    return `${field('title', decision ? 'Decision' : 'Title', decision ? 'What did you decide?' : 'Title')}
   ${decision ? dates + people : notes + '<div class="page-extras" hidden></div><section class="page-options le-form" hidden>' + field('journalPlace','Location','Place or address')}
   ${field('entryTags', 'Tags')}
   ${decision ? '' : people}
   <div id="le-choices"></div>
   ${decision ? `${field('reason','Why I chose this','',3)}${field('expected','Expected outcome','',2)}
   ${field('reviewDate','Review date')}
   <h3>Review</h3>${field('actual','Actual outcome','',3)}
   <label class="le-field">Did the outcome meet expectations?<select name="outcomeMatch">${['','Met','Partly met','Not met'].map(v => `<option value="${v}" ${initial.outcomeMatch===v?'selected':''}>${v || 'Unanswered'}</option>`).join('')}</select></label>
   <label class="le-field">Would I do it again?<select name="again">${['','Yes','With changes','No'].map(v => `<option value="${v}" ${initial.again===v?'selected':''}>${v || 'Undecided'}</option>`).join('')}</select></label>
   ${lessonFields()}` : ''}
   ${decision ? notes : ''}
   <details ${seed?.action ? "open" : ""}><summary>Topic and reflection</summary><div class="le-form le-cue">
    ${field('sourceColumn', 'Topic', 'Family, travel, milestones…')}${decision ? '' : lessonFields()}
   </div></details>
   ${linkPicker()}${decision ? '' : '<div class="event-dates le-form">' + dates + field('entryTime','Time (optional)') + '</div></section>'}`
  }
  const html = `<div class="le-length"><form id="le-editor" class="le-form">
  <p class="le-error" role="alert"></p>${content()}${journal ? linkPicker() : ''}${journal && !guided ? '</section>' : ''}</form></div>`
  let picker, areaPicker
  const linkedAreas = tags =>
    [...new Set(Journal.entryTags(tags).map(name => tagAreas.get(name.toLowerCase())).filter(Boolean))]
  let currentTags = ''
  function syncAreas(tags) {
    currentTags = tags
    const linked = linkedAreas(tags)
    for (const name of linked) if (!areas.includes(name)) areas.push(name)
    areaPicker?.setLinkedAreas(linked)
    const warning = document.querySelector('#le-editor .le-error')
    if (linked.length && /life area|at least one tag/i.test(warning?.textContent)) warning.textContent = ''
  }
  const personWarning = 'Choose a person, add the name, or clear the search.'
  function needsFirstBullet(text) {
    return /\S/.test(text) && !/^\s*(?:•|[-*](?:\s|$)|\d+[.)]\s)/.test(text)
  }
  const normalizeMarkers = (text) => text.replace(/^[ \t]*(•|[-*](?=[ \t]))[ \t]*/gm, '$1 ')
  function pastedNotes(text, prefix, suffix, collapsed) {
    const lines = normalizeMarkers(text.replace(/\r\n?|[\u2028\u2029]/g, '\n')).split('\n')
    const emptyMarker = /^\s*(?:[•*-]|\d+[.)])\s*$/.test(prefix)
    // Only a caret at the end of a filled bullet starts another item.
    // Keep replacements and mid-sentence pastes inline.
    const appendItem = collapsed && text.trim() && !suffix.trim() && /^\s*(?:•\s*|[-*]\s+)\S/.test(prefix)
    if (lines.length === 1 && !appendItem && (suffix.trim() || (prefix.trim() && !emptyMarker) || !text.trim())) return text
    return lines.map((line, index) => {
      if (!line.trim()) return ''
      const item = line.trimStart()
      if (!index && emptyMarker) {
        return (/\s$/.test(prefix) ? '' : ' ') + item.replace(/^[•*-]\s+/, '')
      }
      const separator = !index && prefix.trim() ? '\n' : ''
      return separator + (needsFirstBullet(item) ? '• ' : '') + item
    }).join('\n')
  }
  // A textarea can indent newly typed lines differently from loaded lines in
  // WebKit. Give each paragraph its own first line and keep form data plain.
  function mountNoteLines(notes) {
    if (!document.queryCommandSupported?.('insertText')) return false
    const box = document.createElement('div')
    box.className = 'le-note-editor'
    box.contentEditable = 'true'
    box.setAttribute('role', 'textbox')
    box.setAttribute('aria-label', decision ? 'Notes' : 'Event')
    if (!decision) box.classList.add('le-event-editor')
    box.setAttribute('aria-multiline', 'true')
    if (notes.placeholder) box.setAttribute('data-placeholder', notes.placeholder)
    const mark = (row) => {
      row.classList.toggle('le-bulleted', /^[•*-] /.test(row.textContent))
    }
    for (const line of notes.value.split('\n')) {
      const row = document.createElement('div')
      row.textContent = normalizeMarkers(line)
      if (!line) row.append(document.createElement('br'))
      box.append(row)
    }
    notes.hidden = true
    notes.after(box)
    function sync() {
      for (const row of box.children) mark(row)
      // A final <br> in an empty paragraph is a caret placeholder.
      const rows = Array.from(box.childNodes)
      const plain = rows.every((row) => row.nodeName === 'DIV' &&
        (!row.querySelector('*') || row.innerHTML === '<br>'))
        ? rows.map((row) => row.textContent).join('\n')
        : box.innerText
      box.classList.toggle('le-empty', !plain)
      return plain
    }
    const original = sync()
    // Wait for the IME to commit before changing its text node. Inserting
    // into the existing node keeps the caret after the first typed character.
    function updateNotes(event) {
      if (event.isComposing || box.classList.contains('le-rich')) return
      if (!notes.value.trim() && (event.type === 'compositionend' || event.inputType?.startsWith('insert'))) {
        const first = box.firstChild
        if (first && needsFirstBullet(first.textContent)) {
          const text = document.createTreeWalker(box, NodeFilter.SHOW_TEXT).nextNode()
          text?.insertData(0, '• ')
        }
      }
      const plain = sync()
      notes.value = plain === original ? initial.notes : plain
    }
    box.addEventListener('input', updateNotes)
    box.addEventListener('compositionend', updateNotes)
    // Prevent pasted markup, links and images from entering the journal.
    box.addEventListener('paste', (event) => {
      if (box.classList.contains('le-rich')) return
      event.preventDefault()
      const text = event.clipboardData?.getData('text/plain')
      const selection = window.getSelection()
      if (!text || !selection.rangeCount) return
      const before = selection.getRangeAt(0).cloneRange()
      const after = before.cloneRange()
      after.collapse(false)
      const last = paragraph(after.startContainer)
      if (last) after.setEnd(last, last.childNodes.length)
      before.collapse(true)
      const row = paragraph(before.startContainer)
      if (row) before.setStart(row, 0)
      inserting = true
      try {
        document.execCommand('insertText', false, pastedNotes(text, before.toString(), after.toString(), selection.isCollapsed))
      } finally {
        inserting = false
      }
    })
    box.addEventListener('drop', (event) => event.preventDefault())
    function paragraph(node) {
      return (node.nodeType === 1 ? node : node.parentElement)?.closest('.le-note-editor > div')
    }
    let inserting = false
    box.addEventListener('beforeinput', (event) => {
      if (inserting || box.classList.contains('le-rich')) return
      if (event.inputType.startsWith('format')) event.preventDefault()
      if (event.isComposing || !event.cancelable ||
          !['insertLineBreak', 'insertParagraph'].includes(event.inputType)) return
      const selection = window.getSelection()
      if (!selection.rangeCount) return
      const range = selection.getRangeAt(0)
      const row = paragraph(range.startContainer)
      event.preventDefault()
      if (row && range.collapsed && row.textContent.trim() === '•') {
        range.selectNodeContents(row)
        selection.removeAllRanges()
        selection.addRange(range)
        document.execCommand('delete')
        return
      }
      const tail = range.cloneRange()
      tail.collapse(false)
      const end = paragraph(tail.startContainer)
      if (end) tail.setEndAfter(end)
      const marked = /^\s*(?:•|[-*]\s|\d+[.)]\s)/.test(tail.toString())
      inserting = true
      try {
        document.execCommand('insertText', false, marked ? '\n' : '\n• ')
      } finally {
        inserting = false
      }
    })
    if (!decision) mountJournalTools(notes, esc, '', value => { noteFormat = value }, {eventBox:box})
    return true
  }
  let noteFormat = draft?.noteFormat ?? (draft?.formatted ? 'markdown' : raw?.noteFormat || '')
  function mount(names, aliases, displayPerson, surface) {
    const container = document.getElementById('le-people')
    if (!container) return
    mountLinks()
    const notes = document.querySelector('#le-editor textarea[name="notes"]')
    if (draft) {
      for (const name of Object.keys(initial)) {
        // A pre-upgrade draft can still contain the original generated lesson.
        if(name==='notes'&&dailyNotes!==null&&draft.fields.notes===raw.notes)continue
        notes.form.elements.namedItem(name).value = draft.fields[name] ?? initial[name]
      }
    }
    // Prefill after restoring older drafts, before the tag picker mounts.
    if (reviewTag) {
      const tags = notes.form.elements.namedItem('entryTags')
      tags.value = tagsForSave(tags.value)
    }
    if (guided) {
      const panel = notes.form.querySelector('.le-writing')
      panel.addEventListener('click', event => {
        const button = event.target.closest('[data-question]')
        if (!button) return
        promptIndex = Number(button.dataset.question)
        for (const tab of panel.querySelectorAll('[data-question]'))
          tab.setAttribute('aria-pressed', String(tab === button))
        for (const text of panel.querySelectorAll('[data-prompt]'))
          text.hidden = Number(text.dataset.prompt) !== promptIndex
      })
    }
    // Use the native input event so Return also works on the iPhone keyboard.
    if (journal || (!decision && (noteFormat || (document.execCommand && !document.queryCommandSupported?.('insertText'))))) {
      const context = journal && {focusDate:raw?.focusDate, reviewPeriod:review}
      mountJournalTools(notes, esc, noteFormat, value => { noteFormat = value }, {context,surface})
    } else if (!mountNoteLines(notes)) {
      let empty = !notes.value.trim()
      notes.addEventListener('paste', (event) => {
        const text = event.clipboardData?.getData('text/plain')
        if (!text) return
        event.preventDefault()
        const prefix = notes.value.slice(0, notes.selectionStart).split('\n').pop()
        const suffix = notes.value.slice(notes.selectionEnd).split('\n', 1)[0]
        const { selectionStart, selectionEnd } = notes
        notes.setRangeText(pastedNotes(text, prefix, suffix, selectionStart === selectionEnd), selectionStart, selectionEnd, 'end')
        notes.dispatchEvent(new Event('input', { bubbles: true }))
      })
      function startNote(event) {
        if (event.isComposing) return
        if (empty && (event.type === 'compositionend' || event.inputType?.startsWith('insert')) &&
            needsFirstBullet(notes.value.split('\n', 1)[0])) notes.setRangeText('• ', 0, 0, 'preserve')
        empty = !notes.value.trim()
      }
      notes.addEventListener('compositionend', startNote)
      notes.addEventListener('input', startNote)
      notes.addEventListener('input', (event) => {
        if (event.isComposing || !['insertLineBreak', 'insertParagraph'].includes(event.inputType)) return
        const pos = notes.selectionStart
        const value = notes.value
        if (!pos || value[pos - 1] !== '\n') return
        const start = value.slice(0, pos - 1).lastIndexOf('\n') + 1
        const previous = value.slice(start, pos - 1)
        const rest = value.slice(pos).split('\n', 1)[0]
        if (previous.trim() === '•' && !rest.trim()) {
          notes.setRangeText('', start, pos, 'end')
        } else if (!/^\s*(?:•|[-*]\s|\d+[.)]\s)/.test(rest)) {
          notes.setRangeText('• ', pos, pos, 'end')
        }
      })
    }
    const areaContainer = document.getElementById('le-choices')
    if (!journal) areaPicker = window.JournalPeople.mount(areaContainer, {
      decorateArea,
      label: 'Life areas',
      names: areas,
      value: selected.map(i => areas[i]),
      onAreasChange(names) {
        selected.splice(0, selected.length, ...names.map(name => areas.indexOf(name)))
        syncAreas(currentTags)
        const warning = areaContainer.closest('form').querySelector('.le-error')
        if (selected.length && warning.textContent === 'Choose at least one life area.') warning.textContent = ''
      },
    })
    picker = window.JournalPeople.mount(container, { value: draft?.people ?? raw?.people ?? '', names, aliases, displayPerson })
    container.addEventListener('input', () => {
      const warning = container.closest('form').querySelector('.le-error')
      if (warning.textContent === personWarning) warning.textContent = ''
    })
  }
  const location = {pin: draft && "journalPin" in draft ? draft.journalPin : raw?.journalPin ?? null}
  const imported = [...(draft?.appleResources ?? raw?.appleResources ?? [])]
  const files = [...(draft?.journalFiles ?? raw?.journalFiles ?? [])]
  function snapshot() {
    const controls = document.getElementById('le-editor').elements
    return {
      journalPin:location.pin,
      ...(!decision ? {noteFormat} : {}),
      ...(raw?.appleResources?.length ? {appleResources:imported.slice()} : {}),
      ...(files.length || raw?.journalFiles?.length ? {journalFiles:files.slice()} : {}),
      id: raw?.id ?? ensureId(), createdAt, base: raw,
      ...(quarter?{quarter,planning:readPlanning(controls)}:{}),
      linkedIds: [...linked], reviewPeriod: review, promptIndex: guided ? promptIndex : undefined,
      fields: Object.fromEntries(Object.keys(initial).map((key) => [key, controls.namedItem(key).value])),
      people: picker.value(), areas: selected.map((i) => areas[i]),
      originalAreas: initialAreas.map((i) => areas[i]),
    }
  }
  function save() {
    const controls = document.getElementById('le-editor').elements
    const fields = {}
    if (!Journal.equal(location.pin,raw?.journalPin ?? null)) fields.journalPin = location.pin
    if (!Journal.equal(imported,raw?.appleResources ?? [])) fields.appleResources = imported.slice()
    if (!Journal.equal(files,raw?.journalFiles ?? [])) fields.journalFiles = files.slice()
    for (const [key, original] of Object.entries(initial)) {
      const input = controls.namedItem(key).value
      const value = key === 'entryTags' ? tagsForSave(input) : input
      if (key === 'entryTags' && value === original) continue
      if (value !== original || (mode === "new" && !["mood","energy","outcomeMatch"].includes(key))) fields[key] = value
    }
    if (mode === 'reflect') {
      if (!('reflection' in fields)) return null
      if (!fields.reflection.trim()) throw new Error('Write a reflection before saving.')
      return Journal.reflection(period, text || null, fields.reflection)
    }
    if(dailyNotes!==null&&('lesson' in fields||'notes' in fields)){
      const notes=fields.notes??dailyNotes
      const lesson=fields.lesson??raw.lesson
      if(!notes.trim()){
        if(!lesson?.trim())throw new Error('Keep a journal note or a lesson in this reflection.')
        fields.notes=Journal.lessonText(lesson)
      }else if(raw.notes!==dailyNotes&&!('notes' in fields)){
        fields.notes=dailyNotes
      }
    }
    if (mode !== 'lesson') {
      if (!Journal.equal([...linked], raw?.linkedIds ?? [])) fields.linkedIds = [...linked]
      if (!raw && review) fields.reviewPeriod = review
      if (quarter) fields.quarterSnapshot = freezeQuarter(controls)
      if (!picker.validate()) {
        throw new Error(personWarning)
      }
      const value = picker.value()
      if (!raw || value !== (raw.people ?? '')) fields.people = value
      const values = { ...initial, ...fields }
      if (decision) {
        if (!values.title.trim()) throw new Error('Enter your decision.')
        if (!Journal.validDate(values.reviewDate)) throw new Error('Choose a review date.')
        if (!raw) fields.decision = true
        if (values.actual.trim() && values.again && ('actual' in fields || 'again' in fields)) fields.reviewStatus = 'Completed'
        else if ('reviewDate' in fields || 'actual' in fields || 'again' in fields) fields.reviewStatus = 'Open'
      }
      if (journal && !values.title.trim()) throw new Error('Enter a journal title before saving.')
      if (journal && !values.notes.trim() && !(raw?.focusDate&&values.lesson?.trim())) throw new Error('Write something in your journal before saving.')
      if (journal && !/^([01]\d|2[0-3]):[0-5]\d$/.test(values.entryTime)) throw new Error('Enter a valid time.')
      if ((!raw || 'title' in fields || 'notes' in fields) && !values.title.trim() && !values.notes.trim())
        throw new Error('Give this event a title or add a note.')
      if ('date' in fields || 'endDate' in fields || (yearly && controls.namedItem('exactDate').checked)) {
        if (!Journal.validDate(values.date)) throw new Error('Enter a valid date.')
        if (values.endDate && !Journal.validDate(values.endDate))
          throw new Error('Enter a valid end date or leave it empty.')
        if (values.endDate && values.endDate < values.date)
          throw new Error('The end date must be on or after the start date.')
        if (yearly && ('date' in fields || controls.namedItem('exactDate').checked)) fields.exactDate = true
      }
      let names
      if (journal) {
        if (!Journal.entryTags(values.entryTags).length) {
          document.getElementById('le-tag-query').focus()
          throw new Error('Add at least one tag before saving.')
        }
        names = linkedAreas(values.entryTags)
        if (names.length) fields.areasFromTags = true
        else if (raw && !('entryTags' in fields)) names = null
        else if (reviewTag) names = ['Life Vision']
        else throw new Error('Choose a tag linked to a life area or assign one in Manage Tags.')
      } else if (!raw || 'entryTags' in fields || initialAreas.length !== selected.length ||
                 initialAreas.some(i => !selected.includes(i)) || (!selected.length && linkedAreas(values.entryTags).length)) {
        names = [...new Set([...selected.map(i => areas[i]), ...linkedAreas(values.entryTags)])]
        if (!selected.length || raw?.areasFromTags) fields.areasFromTags = !selected.length
        if (!names.length) throw new Error('Choose at least one life area.')
      }
      if (names) {
        fields.area = names.includes(raw?.area) ? raw.area : names[0]
        fields.areas = [fields.area, ...names.filter(name => name !== fields.area)]
      }
      if (!raw) {
        fields.id = ensureId()
        if (journal) Object.assign(fields, { entryType: 'journal', createdAt })
      }
    }
    if (raw?.actionStatus && 'action' in fields) fields.actionStatus = 'Open'
    if (!decision && noteFormat !== (raw?.noteFormat || '')) fields.noteFormat = noteFormat
    const op = Journal.patch(raw, fields)
    return Object.keys(op.fields).length ? op : null
  }
  // Advance only fields written by this editor. Remote changes still need
  // the original conflict checks. Do not remount or reset live controls.
  function accepted(fields) {
    raw = { ...raw, ...fields }
    if (raw.focusDate) dailyNotes = Journal.withoutDailyLesson(raw)
    for (const key of Object.keys(initial))
      if (key in fields) initial[key] = key === 'notes' ? dailyNotes ?? fields.notes : fields[key]
  }
  return { html, mount, save, snapshot, accepted, guided, get raw() { return raw }, files, imported, location, syncAreas }
}

// Only interpret markup for entries that opted in through the toolbar.
window.journalProse = (text, esc) => text.split(/\r?\n/).map(line => {
  const heading = line.startsWith('## ')
  const body = esc(heading ? line.slice(3) : line)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\p{L}\p{N}_])_([^_]+)_(?![\p{L}\p{N}_])/gu, '$1<em>$2</em>')
  return heading ? '<span class="le-section-title" role="heading" aria-level="3">'+body+'</span>' : body
}).join('\n')

// Keep prose available to search, export and older clients. Formatting stores
// only block types and UTF-16 run lengths. Never restore user-supplied HTML.
function renderJournalText(text, format, esc, editing, context) {
  if (!editing && format === 'markdown') return window.journalProse(text, esc)
  const reviewRow = context && Journal.reviewRows(context)
  let styles
  if (typeof format === 'string' && format.startsWith('rich1:')) {
    try { styles = JSON.parse(format.slice(6)) } catch { styles = null }
  }
  const lines = text.split('\n')
  let list = '', number = 0, html = ''
  // A third style field marks a continuation within the same paragraph.
  // Keep ordinary newlines in the searchable text and group only for display.
  let paragraph = '', paragraphStart = 0
  for (const [i,line] of lines.entries()) {
    let body = esc(line), kind = ''
    if (format === 'markdown') {
      const prefix = line.match(/^(##|•|\d+\.) /)?.[0] || ''
      kind = prefix === '## ' ? 'h' : prefix === '• ' ? 'ul' : prefix ? 'ol' : ''
      body = window.journalProse(line.slice(prefix.length), esc)
    } else if (Array.isArray(styles?.[i])) {
      const [block, runs] = styles[i]
      let offset = 0, result = ''
      if (Array.isArray(runs)) {
        for (const run of runs) {
          if (!Array.isArray(run) || !Number.isSafeInteger(run[0]) || run[0] <= 0) break
          const [length, flags] = run
          let part = esc(line.slice(offset,offset+length))
          if (flags & 1) part = '<strong>'+part+'</strong>'
          if (flags & 2) part = '<em>'+part+'</em>'
          result += part
          offset += length
        }
        if (offset === line.length) { body = result; kind = block }
      }
    }
    paragraph += body
    if (styles?.[i+1]?.[2] === true) {
      paragraph += '<br>'
      continue
    }
    body = paragraph
    paragraph = ''
    if (editing && body.endsWith('<br>')) body += '<br>'
    const next = kind === 'ul' || kind === 'ol' ? kind : ''
    if (list !== next) {
      if (editing && list) html += '</'+list+'>'
      list = next
      number = 0
      if (editing && list) html += '<'+list+'>'
    }
    const row = reviewRow?.(lines.slice(paragraphStart,i+1).join('\n'))
    if (editing) {
      const tag = list ? 'li' : kind === 'h' ? 'h2' : 'div'
      // Match spaceParagraphs before the first focus to avoid a layout shift.
      const gap = tag === 'div' && !body.trim() && paragraphStart > 0 && i+1 < lines.length
      const review = kind ? '' : row?.icon ? ' data-review-icon="'+row.icon+'"'
        : row?.answer ? ' data-review-answer="'+row.answer+'"' : ''
      html += '<'+tag+review+(gap ? ' class="le-blank-row"' : '')+'>'+(body || '<br>')+'</'+tag+'>'
    } else {
      // Keep review styling when a manual edit adds bold, italics or a soft break.
      if (row?.icon && !kind) body = '<span data-review-icon="'+row.icon+'">'+body+'</span>'
      if (row?.answer && !kind) body = '<span data-review-answer="'+row.answer+'">'+body+'</span>'
      if (paragraphStart) html += '\n'
      if (list) html += '<span data-list-label>'+(list === 'ol' ? ++number+'. ' : '• ')+'</span>'
      html += kind === 'h' ? '<span class="le-section-title" role="heading" aria-level="3">'+body+'</span>' : body
    }
    paragraphStart = i + 1
  }
  if (editing && list) html += '</'+list+'>'
  return html
}

function readJournalText(box) {
  const lines = [], styles = []
  let row, styled = false
  function begin(kind, soft = false) {
    row = []
    styles.push(soft ? [kind,row,true] : [kind,row])
    lines.push('')
    if (kind || soft) styled = true
  }
  function visit(node, flags = 0, kind = '') {
    if (node.nodeType === 3) {
      node.data.split('\n').forEach((text,i) => {
        if (i || !row) begin(kind, i > 0)
        if (!text) return
        lines[lines.length-1] += text
        if (flags) styled = true
        if (row.at(-1)?.[1] === flags) row.at(-1)[0] += text.length
        else row.push([text.length, flags])
      })
      return
    }
    if (node.nodeType !== 1) return
    const tag = node.localName
    if (tag === 'br') {
      if (!row || node.nextSibling) begin(kind, Boolean(row))
      return
    }
    const block = ['h2','div','p','li'].includes(tag)
    if (tag === 'li') kind = node.parentElement.localName === 'ol' ? 'ol' : 'ul'
    if (tag === 'h2') kind = 'h'
    if (block && !node.firstChild?.matches?.('div,p,h2,ul,ol')) begin(kind)
    if (tag === 'b' || tag === 'strong' || /bold|[6-9]00/.test(node.style.fontWeight)) flags |= 1
    if (tag === 'i' || tag === 'em' || node.style.fontStyle === 'italic') flags |= 2
    for (const child of node.childNodes) visit(child, flags, kind)
    if (block) row = null
  }
  for (const child of box.childNodes) visit(child)
  return [lines.join('\n'), styled ? 'rich1:'+JSON.stringify(styles) : '']
}

function journalFormatButtons() {
  return [
    ['Bold','B','bold'], ['Italic','I','italic'], ['Heading','Heading','formatBlock'],
    ['Bullets','• List','insertUnorderedList'], ['Numbers','1. List','insertOrderedList'],
    ['Paragraph break','¶ Paragraph','insertParagraph']
  ]
}

function timelineFormatButtons() {
  return journalFormatButtons().filter(([, ,command]) => command !== 'bold' && command !== 'italic')
}

function mountJournalTools(notes, esc, format, update, {eventBox,context,surface} = {}) {
  const bar = surface?.bar || document.createElement('div')
  const listen = (node, name, fn) => node.addEventListener(name,fn,surface ? {signal:surface.signal} : undefined)
  bar.className = 'le-format'
  bar.setAttribute('role','group')
  bar.setAttribute('aria-label',document.getElementById('le-body-label').textContent + ' formatting')
  // Keep event auto-bullets until the first formatting command. Reuse the
  // same editable DOM so WebKit retains the selection and undo history.
  const box = surface?.box || eventBox || document.createElement('div')
  function enableFormatting() {
    box.classList.add('le-rich')
    box.classList.remove('le-empty')
  }
  if (surface) notes.hidden = true
  else if (eventBox) box.before(bar)
  else {
    box.className = 'le-note-editor le-rich'
    box.contentEditable = 'true'
    box.setAttribute('role','textbox')
    box.setAttribute('aria-multiline','true')
    box.setAttribute('aria-labelledby','le-body-label')
    box.innerHTML = renderJournalText(notes.value, format, esc, true)
    notes.hidden = true
    notes.after(bar,box)
  }
  // Keep real blank rows for selection, undo and plain-text round trips.
  function spaceParagraphs() {
    const reviewRow = context && Journal.reviewRows(context)
    for (const row of box.children) {
      const gap = row.matches('div,p') && row.previousSibling && row.nextSibling &&
        !row.textContent.trim() && !row.querySelector('div,p,ul,ol,h2')
      row.classList.toggle('le-blank-row', Boolean(gap))
      if (!reviewRow) continue
      // Decorate the editable block without inserting characters, changing
      // the selection or turning automatic italics into a stored style.
      const style = reviewRow(row.textContent)
      const plain = row.matches('div,p') && !row.querySelector('div,p,ul,ol,h2')
      if (plain && style?.icon) row.dataset.reviewIcon = style.icon
      else delete row.dataset.reviewIcon
      if (plain && style?.answer) row.dataset.reviewAnswer = style.answer
      else delete row.dataset.reviewAnswer
    }
  }
  spaceParagraphs()
  function sync() {
    spaceParagraphs()
    const [value,style] = readJournalText(box)
    notes.value = value
    update(style)
    notes.dispatchEvent(new Event('input',{bubbles:true}))
  }
  listen(box,'input', event => {
    if (!box.classList.contains('le-rich')) return
    event.stopPropagation()
    sync()
  })
  listen(box,'paste', event => {
    if (!box.classList.contains('le-rich')) return
    event.preventDefault()
    const text = event.clipboardData?.getData('text/plain')
    if (text) document.execCommand('insertText',false,text)
  })
  listen(box,'drop', event => event.preventDefault())
  // iOS can blur the editable body before dispatching pointerdown to the
  // toolbar. Keep its row in the hit-test layout until the tap finishes.
  const phoneTimeline = surface && !window.lifeMacPicker
  if (phoneTimeline) {
    let hideTimer
    const hold = () => {
      clearTimeout(hideTimer)
      bar.classList.add('le-format-held')
    }
    const release = () => {
      clearTimeout(hideTimer)
      hideTimer = setTimeout(() => {
        if (document.activeElement !== box) bar.classList.remove('le-format-held')
      }, 400)
    }
    listen(box,'focus',hold)
    listen(box,'blur',release)
    listen(bar,'pointerdown',hold)
    listen(bar,'pointerup',release)
    listen(bar,'pointercancel',release)
    // Complete a tap before WebKit synthesizes a mouse click at the new
    // layout position. Leave scroll gestures and multi-touch alone.
    bar.addEventListener('touchend', event => {
      const button = event.target.closest('button')
      if (!button || !event.cancelable || event.touches.length || event.changedTouches.length !== 1) return
      const {clientX, clientY} = event.changedTouches[0]
      if (!button.contains(document.elementFromPoint(clientX, clientY))) return
      event.preventDefault()
      button.click()
    }, {passive:false, signal:surface.signal})
    surface.signal.addEventListener('abort', () => {
      clearTimeout(hideTimer)
      bar.classList.remove('le-format-held')
    }, {once:true})
    if (document.activeElement === box) hold()
  }
  const buttons = surface ? timelineFormatButtons() : journalFormatButtons()
  const commands = buttons.slice(0,-1)
  let saved
  const active = command => command === 'formatBlock'
    ? document.queryCommandValue?.(command)?.toLowerCase() === 'h2'
    : document.queryCommandState?.(command) || false
  function refresh() {
    if (phoneTimeline && document.activeElement !== box) return
    const selection = window.getSelection()
    if (!selection.rangeCount || !box.contains(selection.anchorNode) || !box.contains(selection.focusNode)) return
    saved = selection.getRangeAt(0).cloneRange()
    commands.forEach(([, ,command],i) => bar.children[i].setAttribute('aria-pressed',String(active(command))))
  }
  for (const [i,[name,label,command]] of buttons.entries()) {
    const button = surface ? bar.children[i] : document.createElement('button')
    button.type = 'button'
    if (!surface) button.textContent = label
    button.title = name
    button.setAttribute('aria-label',name)
    // iOS can move the caret to the first paragraph before click fires.
    // Capture the intended range before focus changes, even if a subsequent
    // selectionchange reports a different position inside the same editor.
    let pressed
    listen(button,"pointerdown", event => {
      if (event.button !== 0) return
      event.preventDefault()
      refresh()
      pressed = saved
    })
    listen(button,'pointercancel',() => { pressed = null })
    listen(button,'mousedown',event => event.preventDefault())
    listen(button,'click',event => {
      if (surface) event.stopPropagation()
      if (!pressed && document.activeElement === box) refresh()
      const range = pressed || saved
      pressed = null
      if (document.activeElement !== box) box.focus({preventScroll:true})
      const selection = window.getSelection()
      const current = selection.rangeCount && selection.getRangeAt(0)
      // Reapplying an unchanged caret clears WebKit's pending typing styles.
      if (range && box.contains(range.commonAncestorContainer) &&
          (!current || current.startContainer !== range.startContainer ||
           current.startOffset !== range.startOffset || current.endContainer !== range.endContainer ||
           current.endOffset !== range.endOffset)) {
        selection.removeAllRanges()
        selection.addRange(range)
      }
      const value = command === 'formatBlock' ? (active(command) ? 'div' : 'h2') : null
      enableFormatting()
      if (command === 'insertParagraph') {
        // Allow the toolbar's own paragraph event through.
        insertingParagraph = true
        try { document.execCommand(command,false,value) }
        finally { insertingParagraph = false }
      } else document.execCommand(command,false,value)
      refresh()
    })
    if (!surface) bar.append(button)
  }
  let insertingParagraph = false
  function softBreak(event) {
    if (event.isComposing || !event.cancelable) return
    const node = window.getSelection()?.anchorNode
    const element = node?.nodeType === 1 ? node : node?.parentElement
    if (!event.shiftKey && element?.closest('li')) return
    enableFormatting()
    if (document.execCommand?.('insertLineBreak')) event.preventDefault()
  }
  // Software keyboards may send only beforeinput.
  listen(box,'beforeinput', event => {
    if (!insertingParagraph && event.inputType === 'insertParagraph') softBreak(event)
  })
  listen(box,'keydown',event => {
    if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey && !event.altKey &&
        event.keyCode !== 229) return softBreak(event)
    const command = {b:'bold',i:'italic'}[event.key.toLowerCase()]
    if (!command || !(event.metaKey || event.ctrlKey) || event.altKey || event.isComposing) return
    event.preventDefault()
    enableFormatting()
    document.execCommand(command)
    refresh()
  })
  function selectionChanged() {
    if (!box.isConnected) document.removeEventListener('selectionchange',selectionChanged)
    else refresh()
  }
  listen(document,'selectionchange',selectionChanged)
}
