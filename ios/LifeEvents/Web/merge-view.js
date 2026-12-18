'use strict'
// Choosing names is local. Only the review screen can change memory tags.
window.JournalMergeView = function ({
  root,
  state,
  data,
  revision,
  people,
  byPerson,
  displayDate,
  matches,
  markPair,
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
  function showSuggestions(selectPair) {
    const related = (pair) => !state.ref || pair.names.includes(state.ref)
    const active = matches.active.filter(related)
    const dismissed = matches.dismissed.filter(related)
    const container = $('#lm-suggestions')
    const limit = matchMedia('(max-width:759px)').matches ? 1 : 2
    const more = active.length - limit
    function person(name) {
      const memories = byPerson(name)
      const latest = memories[0]
      return `<div class="lm-sample">
        <strong>${esc(name)}</strong><span>${count(memories.length)}</span>
        <small>${esc(displayDate(latest))} · ${esc(latest.title)}</small>
      </div>`
    }
    function card({ names: pair, reason }, index) {
      const together = byPerson(pair[0]).some((story) => story.people.includes(pair[1]))
      return `<article class="lm-match" aria-label="${esc(pair.join(' · '))}">
        <p class="lm-reason">${icon('search', 15)}${esc(reason)}</p>
        ${pair.map(person).join('')}
        ${together ? '<p class="le-mini">Both names appear together in a memory.</p>' : ''}
        <div class="lm-pair-actions">
          <button type="button" data-dismiss="${index}">Different people</button>
          <button type="button" data-pair="${index}" class="le-ghost">Select pair ${icon('arrow', 15)}</button>
        </div>
      </article>`
    }
    const list = state.allMatches ? active : active.slice(0, limit)
    container.innerHTML = `
      ${
        active.length
          ? `<details id="lm-found" ${state.showMatches === false ? '' : 'open'}>
        <summary>Suggested matches <span>${active.length}</span></summary>
        <p class="le-mini">Select a pair to review. Nothing merges until you confirm.</p>
        <div class="lm-cards">${list.map(card).join('')}</div>
        ${more > 0 ? action('more', state.allMatches ? 'Show fewer' : 'Show all ' + active.length + ' matches', 'le-link') : ''}
      </details>`
          : `<p class="le-mini">${dismissed.length ? 'No more suggested matches.' : 'No suggested matches. You can still choose names below.'}</p>`
      }
      ${
        dismissed.length
          ? `<details id="lm-dismissed" ${state.showDismissed ? 'open' : ''}>
        <summary>Different people (${dismissed.length})</summary>
        ${dismissed
          .map(
            ({ names }, index) => `<div class="lm-ignored">
          <span>${names.map(esc).join(' · ')}</span><button type="button" class="le-link" data-restore="${index}">Restore</button>
        </div>`,
          )
          .join('')}
      </details>`
          : ''
      }
      <p class="lm-feedback" role="alert">${esc(state.matchError)}</p>`
    state.matchError = ''
    container.onclick = (event) => {
      const button = event.target.closest('button')
      if (!button) return
      const { pair, dismiss, restore } = button.dataset
      if (pair != null) {
        state.showMatches = false
        state.showDismissed = false
        selectPair(active[pair].names)
      } else if (button.id === 'lm-more') {
        state.allMatches = !state.allMatches
        state.showMatches = true
        showSuggestions(selectPair)
        if (!state.allMatches) $('#lm-found').scrollIntoView({ block: 'start' })
      } else if (dismiss != null || restore != null) {
        state.showDismissed = Boolean($('#lm-dismissed')?.open)
        button.textContent = 'Saving…'
        markPair(
          revision,
          restore != null ? dismissed[restore].names : active[dismiss].names,
          restore != null,
        )
      }
    }
    for (const [id, field] of [
      ['#lm-found', 'showMatches'],
      ['#lm-dismissed', 'showDismissed'],
    ]) {
      const group = $(id)
      if (group)
        group.ontoggle = () => {
          if (group.isConnected) state[field] = group.open
        }
    }
  }
  function choose() {
    if (state.rename) {
      root.innerHTML = `<section class="lm-review le-length">
        <div class="lm-selection">
          <label class="le-field">Display name<input id="lm-custom" autocomplete="off" value="${esc(state.custom ?? state.ref)}"></label>
          <p>Rename this person in People and any linked memories. Titles and notes stay unchanged.</p>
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
    root.innerHTML = `<section id="lm-suggestions" aria-label="Possible duplicates"></section><div class="lm-choose">
      <section>
        <h2>Which names belong to one person?</h2>
        <label class="lm-search">${icon('search', 18)}<input type="search" id="lm-search" aria-label="Search people" placeholder="Search by name" autocomplete="off" spellcheck="false" value="${esc(state.filter)}"></label>
        <div id="lm-names" role="group" aria-label="Names to merge"></div>
      </section>
      <section class="lm-summary">
        <div class="lm-selection">
          <h3 id="lm-total" tabindex="-1" aria-live="polite"></h3>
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
      if (!q) matches.sort((a, b) => Number(names.has(b)) - Number(names.has(a)))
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
    showSuggestions((pair) => {
      names.clear()
      for (const name of pair) names.add(name)
      state.keep = pair[0]
      state.custom = state.filter = ''
      state.useCustom = false
      choose()
      scrollTop()
      $('#lm-total').focus({ preventScroll: true })
      $('.lm-selection').scrollIntoView({ block: 'nearest' })
    })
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
      plan = undo
        ? PeopleMerge.undo(data)
        : state.rename
          ? PeopleMerge.rename(data, state.ref, state.custom ?? state.ref)
          : PeopleMerge.plan(data, [...names], state.keep || state.custom)
    } catch (e) {
      error(e.message)
      return
    }
    const visible = plan.changes.filter((c) => get(c.id))
    const privateCount = plan.changes.length - visible.length
    const title = undo
      ? 'Restore the original names?'
      : state.rename
        ? 'Rename to ' + plan.keep + '?'
        : 'Keep ' + plan.keep + '?'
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
        <p>${plan.changes.length ? (undo ? 'Restore the previous People tags in ' : 'Update People tags in ') + affected + ' across your journal.' : 'Only the names in People change. No memories need updating.'} Notes and titles stay unchanged.</p>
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
