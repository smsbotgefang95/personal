'use strict'
// Selection is local to this visit. Only the review screen can submit a change.
window.JournalMergeView = function ({
  root,
  state,
  data,
  revision,
  people,
  byPerson,
  get,
  esc,
  icon,
  confirm,
  scrollTop,
}) {
  const $ = (selector) => root.querySelector(selector)
  const action = (id, title, kind = 'le-go') =>
    `<button type="button" class="${kind}" id="lm-${id}">${title}</button>`
  const count = (n) => n + (n === 1 ? ' memory' : ' memories')
  const names = (state.names ??= new Set(state.ref && people.includes(state.ref) ? [state.ref] : []))
  for (const name of names) if (!people.includes(name)) names.delete(name)
  const error = (message) => {
    $('#lm-error').textContent = message
    $('#lm-error').scrollIntoView({ block: 'nearest' })
  }
  const alert = '<p id="lm-error" role="alert"></p>'
  function choose() {
    if (state.rename) {
      root.innerHTML = `<section class="lm-review le-length">
        <div class="lm-selection">
          <label class="le-field">Display name<input id="lm-custom" autocomplete="off" value="${esc(state.custom ?? state.ref)}"></label>
          <p>Rename this person across all memories. Titles and notes stay unchanged.</p>
          ${action('review', 'Review changes ' + icon('arrow', 16))}
        </div>${alert}</section>`
      const input = $('#lm-custom')
      input.oninput = () => {
        state.custom = input.value
        $('#lm-error').textContent = ''
      }
      $('#lm-review').onclick = () => review(false)
      if (state.mergeMessage) error(state.mergeMessage)
      state.mergeMessage = ''
      return
    }
    const last = data.lastPeopleMerge
    root.innerHTML = `<div class="lm-choose">
      <section>
        <h2>Which names belong to one person?</h2>
        <label class="lm-search">${icon('search', 18)}<input type="search" id="lm-search" aria-label="Search people" placeholder="Search by name" autocomplete="off" spellcheck="false" value="${esc(state.filter)}"></label>
        <div id="lm-names" role="group" aria-label="Names to merge"></div>
      </section>
      <section class="lm-summary">
        <div class="lm-selection">
          <h3 id="lm-total" aria-live="polite"></h3>
          <div id="lm-chips"></div>
          <label class="le-field">Name to keep<select id="lm-keep"></select></label>
          <label class="le-field" id="lm-new" hidden>New display name<input id="lm-custom" autocomplete="off" placeholder="Full name" value="${esc(state.custom)}"></label>
          ${action('review', 'Review changes ' + icon('arrow', 16))}
        </div>
        ${last ? `<div class="lm-last"><span class="le-mini">${last.names?.length === 1 ? 'Last rename' : 'Last merge'}</span><strong>${esc(last.keep)}</strong>${action('undo', last.names?.length === 1 ? 'Undo last rename' : 'Undo last merge', 'le-link')}</div>` : ''}
        ${alert}
      </section>
    </div>`
    const search = $('#lm-search'),
      choices = $('#lm-names'),
      keep = $('#lm-keep')
    function filter() {
      const q = search.value.trim().toLowerCase()
      const matches = people.filter((name) => name.toLowerCase().includes(q))
      choices.innerHTML =
        matches
          .map((name) => {
            const stories = byPerson(name)
            return `<label class="lm-name">
          <input type="checkbox" value="${esc(name)}" aria-label="${esc(name)}" ${names.has(name) ? 'checked' : ''}>
          <span><strong>${esc(name)}</strong><small>${esc(stories[0]?.title)}</small></span>
          <span class="le-mini">${count(stories.length)}</span>
        </label>`
          })
          .join('') || '<p class="le-mini">No matches. Try another spelling.</p>'
      choices.scrollTop = 0
    }
    function syncKeep() {
      state.keep = keep.value
      $('#lm-new').hidden = keep.value !== ''
      $('#lm-review').disabled = names.size < 2 || (!keep.value && !$('#lm-custom').value.trim())
    }
    function selection() {
      $('#lm-error').textContent = ''
      $('#lm-total').textContent = names.size ? names.size + ' selected' : 'Select at least two names'
      $('#lm-chips').innerHTML = Array.from(
        names,
        (name) =>
          `<button type="button" value="${esc(name)}" aria-label="Remove ${esc(name)}">${esc(name)} ${icon('close', 14)}</button>`,
      ).join('')
      const current = state.keep
      keep.innerHTML =
        Array.from(names, (name) => `<option value="${esc(name)}">${esc(name)}</option>`).join('') +
        (names.size
          ? '<option value="">Use a different name…</option>'
          : '<option value="">Choose names first</option>')
      keep.disabled = !names.size
      if ((current === '' && state.useCustom) || names.has(current)) keep.value = current
      if (!names.size) state.useCustom = false
      syncKeep()
      $('#lm-new').hidden = !names.size || keep.value !== ''
    }
    search.oninput = () => {
      state.filter = search.value
      filter()
    }
    choices.onchange = (e) => {
      const box = e.target
      if (box.checked) names.add(box.value)
      else names.delete(box.value)
      selection()
    }
    $('#lm-chips').onclick = (e) => {
      const chip = e.target.closest('button')
      if (!chip) return
      names.delete(chip.value)
      for (const box of choices.querySelectorAll('input')) if (box.value === chip.value) box.checked = false
      selection()
    }
    keep.onchange = () => {
      state.useCustom = !keep.value
      syncKeep()
      if (state.useCustom) $('#lm-custom').focus()
    }
    $('#lm-custom').oninput = (e) => {
      state.custom = e.target.value
      syncKeep()
    }
    $('#lm-review').onclick = () => review(false)
    if (last) $('#lm-undo').onclick = () => review(true)
    filter()
    selection()
    if (state.mergeMessage) {
      error(state.mergeMessage)
      state.mergeMessage = ''
    }
  }
  function review(undo) {
    let plan
    try {
      plan = undo ? PeopleMerge.undo(data) : state.rename ? PeopleMerge.rename(data, state.ref, state.custom ?? state.ref) : PeopleMerge.plan(data, [...names], state.keep || state.custom)
    } catch (e) {
      error(e.message)
      return
    }
    const visible = plan.changes.filter((c) => get(c.id))
    const privateCount = plan.changes.length - visible.length
    const title = undo ? 'Restore the original names?' : state.rename ? 'Rename to ' + plan.keep + '?' : 'Keep ' + plan.keep + '?'
    const caption = undo ? 'Original names' : state.rename ? 'Current name' : 'Selected names'
    const affected = count(plan.changes.length)
    const undoNotice =
      !undo && data.lastPeopleMerge
        ? '<p class="le-mini">This replaces the previous undo. Only the latest rename or merge can be undone.</p>'
        : ''
    root.innerHTML = `<section class="lm-review le-length">
      <div class="lm-selection">
        <h2>${esc(title)}</h2>
        <div><span class="le-mini">${caption}</span><div class="lm-list">${plan.names.map((name) => `<span>${esc(name)}</span>`).join('')}</div></div>
        <p>${undo ? 'Restore the previous People tags in ' : 'Update People tags in '}${affected} across your journal. Notes and titles stay unchanged.</p>
        ${undo ? '' : '<p class="le-mini">Searching an old name will find the person you keep. Each memory will list them once.</p>'}
        ${privateCount ? `<p class="le-mini">Includes ${count(privateCount)} outside the timeline. Hidden and archived memories will stay that way.</p>` : ''}
        ${undoNotice}
      </div>
      <div class="lm-actions">${action('edit', 'Go back', 'le-ghost')}${action('confirm', undo ? 'Restore names' : state.rename ? 'Save name' : 'Merge people')}</div>
      ${alert}
      ${visible.length ? '<h3>Memories that will change</h3>' : ''}
      ${visible
        .map((c) => {
          const story = get(c.id)
          const date = story.period.endsWith('-00') ? story.date.slice(0, 4) : story.date
          return `<article class="lm-change"><div class="le-mini">${esc(date)}</div><strong>${esc(story.title)}</strong>
          <div class="lm-before">${esc(c.before)}</div>
          <div class="lm-after">${icon('arrow', 16)}<span>${esc(c.after)}</span></div></article>`
        })
        .join('')}
    </section>`
    $('#lm-edit').onclick = () => {
      choose()
      scrollTop()
    }
    $('#lm-confirm').onclick = () => confirm(revision, plan, undo)
    scrollTop()
  }
  choose()
}
