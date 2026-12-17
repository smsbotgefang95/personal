'use strict'
// Only user-editable entry fields participate in restoration. The client keeps
// current identifiers, bookmarks, import evidence, archive state and metadata.
window.JournalRecovery = function ({ app, replica, native, browser, esc, notify, render }) {
  const fields = {
    date: 'Date', entryTime: 'Time', endDate: 'End date', exactDate: 'Exact date',
    title: 'Title', notes: 'Notes', area: 'Primary area', areas: 'Life areas',
    people: 'People', sourceColumn: 'Topic', lesson: 'Lesson', action: 'Next step',
  }
  const show = (value) => esc(Array.isArray(value) ? value.join(', ') : value === false ? 'No' : value || '—')
  const format = (date) => new Date(date).toLocaleString()
  const privacy = (action, minutes) =>
    native({ op: 'privacy', action, ...(minutes ? { minutes } : {}) })
  if (!browser) {
    let sent = 0
    function activity(event) {
      if (!event.isTrusted || (event.type === 'input' && !(event instanceof InputEvent)) || Date.now() - sent < 1500) return
      sent = Date.now()
      privacy('activity').catch(() => {})
    }
    for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove', 'input'])
      document.addEventListener(type, activity, { capture: true, passive: true })
  }
  async function service(kind, fields = {}) {
    if (browser) return window.LifePrivacy.action(kind, fields)
    const reply = await native({ op: 'service', kind, ...fields })
    if (reply.status !== 200) throw new Error('Unavailable')
    return reply.value
  }
  let activeCode, expiry
  const controls = () => `<section class="le-block le-safety">
    <h2>Privacy and recovery</h2>
    <div class="le-split"><label for="le-delay">Lock after inactivity</label>
    <select id="le-delay" class="le-select" disabled>${[1, 5, 15, 30].map(n =>
      `<option value="${n}">${n} minute${n === 1 ? '' : 's'}</option>`).join('')}</select></div>
    <div class="le-row"><button type="button" id="le-lock" class="le-ghost">Lock now</button>
    ${browser ? '' : '<button type="button" id="le-code" class="le-ghost">Get browser code</button>'}</div>
    <output id="le-code-result"></output>
    <details id="le-backups"><summary>Encrypted backups</summary>
    <p class="le-mini" role="status"></p></details></section>`
  function setup() {
    const delay = app.querySelector('#le-delay')
    if (!delay) {
      activeCode = null
      clearTimeout(expiry)
      return
    }
    const minutes = () => browser ? Promise.resolve({ minutes: window.LifePrivacy.minutes }) : privacy('get')
    minutes().then(result => {
      delay.value = String(result.minutes || 5)
      delay.disabled = false
    }).catch(() => notify('Couldn’t read lock settings.'))
    delay.onchange = async () => {
      const value = Number(delay.value)
      delay.disabled = true
      try {
        const result = browser ? await window.LifePrivacy.action('delay', { minutes: value }) : await privacy('delay', value)
        delay.value = String(result.minutes)
        notify('Lock time saved')
      } catch {
        delay.value = String((await minutes()).minutes)
        notify('Couldn’t change the lock time.')
      } finally { delay.disabled = false }
    }
    app.querySelector('#le-lock').onclick = () => browser ? window.LifePrivacy.lock() : privacy('lock')
    const code = app.querySelector('#le-code')
    const output = app.querySelector('#le-code-result')
    if (activeCode) output.textContent = activeCode
    if (code) code.onclick = async () => {
      code.disabled = true
      output.textContent = 'Requesting a code…'
      try {
        const reply = await service('code')
        if (!/^\d{8}$/.test(reply.code)) throw new Error()
        if (!app.querySelector('#le-code-result')) return
        activeCode = reply.code + ' · Valid once for two minutes'
        app.querySelector('#le-code-result').textContent = activeCode
        clearTimeout(expiry)
        expiry = setTimeout(() => {
          activeCode = null
          const current = app.querySelector('#le-code-result')
          if (current) current.textContent = 'Code expired'
        }, reply.seconds * 1000)
      } catch { output.textContent = 'Connect to your journal and try again.' }
      finally { code.disabled = false }
    }
    const backups = app.querySelector('#le-backups')
    backups.ontoggle = async () => {
      if (!backups.open) return
      const message = backups.querySelector('p')
      message.textContent = 'Checking…'
      try {
        const { receipt } = await service('backup')
        const age = Date.now() - Date.parse(receipt.verifiedAt)
        message.textContent = !receipt.verifiedAt ? 'No verified backup reported yet.' :
          `${age > 36 * 3600000 ? 'Backup overdue. ' : ''}Last encrypted backup and restore check · ${format(receipt.verifiedAt)} · ${receipt.entries} entries · Revision ${receipt.revision}` +
          (receipt.revision < replica.cache.revision ? '. Newer changes are waiting for backup.' : '')
      } catch { message.textContent = 'Backup status unavailable. Try again when online.' }
    }
  }
  function history() {
    const box = app.querySelector('#le-history')
    if (!box) return
    const id = box.dataset.id
    const list = box.querySelector('section')
    box.ontoggle = async () => {
      if (!box.open) return
      list.textContent = 'Checking earlier revisions…'
      try {
        const { revision, versions, truncated } = await service('history', { id })
        if (!box.isConnected || !box.open) return
        const cache = replica.cache
        const current = cache.data.events.find(e => e.id === id)
        if (!current || current.archived || cache.revision !== revision || cache.pending.length) {
          list.textContent = 'Sync your changes, then reopen entry history.'
          return
        }
        list.replaceChildren()
        for (const { revision: number, event } of versions) {
          if (event.id !== id || event.entryType !== current.entryType || !event.area) continue
          const changed = {}
          for (const key of Object.keys(fields)) {
            const value = event[key] ?? (key === 'areas' ? [event.area] : key === 'exactDate' ? false : '')
            const next = key === 'people' ? PeopleMerge.normalize(cache.data, value) : value
            if ((key in event || key in current) && !Journal.equal(current[key], next)) changed[key] = next
          }
          if (!Object.keys(changed).length) continue
          const restored = { ...current, ...changed }
          if (Journal.hidden(restored, cache.data)) continue
          const section = document.createElement('details')
          section.className = 'le-version'
          section.innerHTML = `<summary>Revision ${number} · ${esc(event.date)}</summary>
            ${Object.entries(changed).map(([key, value]) => `<h3>${fields[key]}</h3>
            <p>Current</p><blockquote>${show(current[key])}</blockquote>
            <p>Earlier</p><blockquote>${show(value)}</blockquote>`).join('')}
            <button type="button" class="le-ghost">Restore these changes</button>`
          const button = section.querySelector('button')
          button.onclick = async () => {
            if (button.textContent === 'Restore these changes') {
              button.textContent = 'Confirm restore of revision ' + number
              return
            }
            button.disabled = true
            try {
              if (replica.cache !== cache || cache.pending.length) throw new Error()
              const data = { ...cache.data, events: cache.data.events.map(e => e.id === id ? restored : e) }
              await replica.applyReviewed(revision, data)
              if (box.isConnected) render()
              notify('Earlier version restored')
            } catch {
              list.textContent = 'Restore unconfirmed. Sync and review the entry again.'
            }
          }
          list.append(section)
        }
        if (!list.children.length) list.textContent = 'No earlier editable version was found.'
        if (truncated) list.append(' Some large revisions were omitted.')
      } catch { list.textContent = 'History unavailable. Reopen when connected.' }
    }
  }
  return { controls, mount() { setup(); history() } }
}
