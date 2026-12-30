// Browser journal adapter. The signed-in session belongs to the server.
// Keep drafts in this tab and wait for an acknowledgement before closing the editor.
'use strict'
window.LifeJournalWeb = (() => {
  const el = (id) => document.getElementById(id)
  const app = el('le-journal'),
    gate = el('web-gate'),
    state = el('web-state')
  const retry = el('web-retry'),
    pair = el('web-pair'),
    dialog = el('web-conflict')
  let pendingUntil = 0,
    failure = '',
    writing = false,
    reading,
    connecting = false
  let replica, draft
  function edited() {
    draft = el('le-editor')
    if (draft && !writing) status('Unsaved', true)
  }
  app.addEventListener('input', (event) => {
    if (event.target.closest('#le-editor')) edited()
  })
  app.addEventListener('click', (event) => {
    if (event.target.closest('[data-do="choose"]')) edited()
  })
  new MutationObserver(() => {
    if (draft && !draft.isConnected) {
      draft = null
      if (gate.hidden && ['Unsaved', 'Not synced'].includes(state.textContent))
        status(replica.mode === 'Up to date' ? 'Synced' : 'Sync paused')
    }
  }).observe(el('le-content'), { childList: true })

  function status(text, warn = false) {
    if (text === 'Synced' && draft?.isConnected && !writing) {
      text = 'Unsaved'
      warn = true
    }
    if (text === 'Unsaved' && el('le-draft-status')) text = 'Not synced'
    state.textContent = text
    state.toggleAttribute('data-warn', warn)
  }
  function lock(message, canPair = true) {
    app.hidden = true
    if (dialog.open) el('web-cancel').click()
    gate.hidden = false
    replica.paired = false
    status('')
    el('web-message').textContent = message
    pair.hidden = !canPair
    const canvas = el('web-landscape')
    if (canvas.clientWidth) paint(canvas, 'fall')
  }
  function expire() {
    pendingUntil = 0
    pair.textContent = 'Connect this browser'
    el('web-request').textContent = ''
  }
  function unauthorized() {
    if (pendingUntil <= Date.now()) expire()
    lock(
      pendingUntil
        ? 'Ask Codex to approve this browser on Personal using the code below. It expires in 10 minutes.'
        : 'Connect this browser to see the same private journal as your iPhone and Mac.',
    )
  }
  async function request(mode = 'web', payload) {
    const headers = { 'X-Life-Journal': mode, 'X-Life-Privacy': '1' }
    if (payload) headers['Content-Type'] = 'application/json'
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20000)
    try {
      const response = await fetch('/api/life-journal', {
        method: payload ? 'POST' : 'GET',
        credentials: 'same-origin',
        mode: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'same-origin',
        headers,
        body: payload ? JSON.stringify(payload) : undefined,
        signal: controller.signal,
      })
      if (response.status === 423) {
        LifePrivacy.shield()
        throw new Error('locked')
      }
      if ([401, 403].includes(response.status)) {
        unauthorized()
        throw new Error('locked')
      }
      if (![200, 409].includes(response.status)) throw new Error('unavailable')
      const value = await response.json()
      if (!payload && mode === 'web') LifePrivacy.validateRead(value)
      return { status: response.status, value }
    } finally {
      clearTimeout(timeout)
    }
  }
  function accept(snapshot) {
    LifePrivacy.accept(snapshot.privacy)
    // Rebase rejects stale or malformed responses and missing event IDs.
    if (!snapshot.revision) throw new Error('empty')
    const next = Journal.rebase(replica.cache, snapshot)
    if (next.revision !== replica.cache.revision) replica.cache = next
    replica.paired = true
    replica.lastSync = Date.now()
    replica.mode = 'Up to date'
    expire()
    gate.hidden = true
    app.hidden = false
    status('Synced')
    state.title = 'Last checked ' + new Date().toLocaleTimeString()
  }
  function refresh() {
    if (writing || connecting || LifePrivacy.check()) return
    if (reading) return reading
    retry.disabled = true
    reading = request()
      .then(({ status, value }) => {
        if (status !== 200) throw new Error('unavailable')
        accept(value)
      })
      .catch((error) => {
        if (error.message === 'locked') return
        replica.mode = 'Sync paused'
        if (!gate.hidden)
          lock('Couldn’t reach your private journal. Check your connection and try again.', false)
        else status('Sync paused', true)
      })
      .finally(() => {
        retry.disabled = false
        reading = null
        if (gate.hidden) replica.changed()
      })
    return reading
  }
  pair.onclick = async () => {
    if (reading) await reading
    if (gate.hidden || connecting || writing) return
    pair.disabled = retry.disabled = connecting = true
    try {
      const { status, value } = await request('pair', {})
      if (status === 409) {
        connecting = false
        await refresh()
        return
      }
      if (!/^[a-f0-9]{24}$/.test(value.requestId)) throw new Error('invalid')
      pendingUntil = Date.now() + 600000
      el('web-request').textContent = value.requestId
      el('web-message').textContent =
        'Ask Codex to approve this browser on Personal using the code below. It expires in 10 minutes.'
      pair.textContent = 'New request'
    } catch {
      el('web-message').textContent = 'Couldn’t start pairing. Try again shortly.'
    } finally {
      pair.disabled = retry.disabled = connecting = false
    }
  }
  retry.onclick = refresh
  app.addEventListener('click', async (event) => {
    if (
      event.target.id !== 'web-signout' ||
      writing ||
      connecting ||
      !window.confirm('Disconnect this browser and clear journal drafts in this tab? You will need to pair it again.')
    )
      return
    connecting = true
    app.inert = true
    try {
      await reading
      const { status, value } = await request('signout', {})
      if (status !== 200 || !value.ok) throw new Error('unavailable')
      try { sessionStorage.removeItem('life-journal-drafts'); sessionStorage.removeItem('life-patterns-v1') } catch {}
      lock('This browser is disconnected.')
      location.reload()
    } catch {
      status('Sign-out failed', true)
    } finally {
      connecting = false
      app.inert = false
    }
  })

  // Resolve each changed field against the exact values seen by the editor.
  // If a second device saves again, the next revision check repeats the comparison.
  function decide(conflict, type) {
    const text = (x) => (x == null || x === '' ? '(empty)' : typeof x === 'string' ? x : JSON.stringify(x))
    el('web-field').textContent = type === "priorities" ? "Choose which Life Balance priorities to keep." :
      type === "values" ? "Review this values or principles change." :
      type === "focus" ? "Choose which daily or weekly plan to keep." :
      type === "dashboardSetting" ? "Choose which dashboard change to keep." :
      type === "deleteGoal" ? "This goal changed on another device. Review the synced version before deleting." :
      conflict.goalLinkError ? conflict.goalLinkError :
      type === "twelveWeekPlan" ? "Choose which version of this 12-week plan to keep." :
      type === "vision36" ? "Choose which 36-month vision to keep." :
      type === "goal" ? "Choose which version of this vision or goal to keep." :
      type === "commitment" ? "Choose which version of this commitment to keep." :
      'Choose which version of this ' + (conflict.field || 'reflection') + ' to keep.'
    el('web-mine').textContent = text(conflict.mine)
    el('web-remote').textContent = text(conflict.other)
    el('web-use-mine').hidden = conflict.field === 'id'
    return new Promise((resolve) => {
      function close(answer) {
        if (dialog.close) dialog.close()
        else dialog.open = false
        dialog.oncancel = null
        for (const id of ['web-use-mine', 'web-use-remote', 'web-cancel']) el(id).onclick = null
        el('web-remote').textContent = el('web-mine').textContent = ''
        resolve(answer)
      }
      el('web-use-mine').onclick = () => close(true)
      el('web-use-remote').onclick = () => close(false)
      el('web-cancel').onclick = () => close(null)
      dialog.oncancel = (event) => {
        event.preventDefault()
        close(null)
      }
      if (dialog.showModal) dialog.showModal()
      else dialog.open = true
    })
  }
  async function save(operation, options) {
    if (writing || connecting || !gate.hidden) throw new Error('busy')
    writing = true
    if(!options?.background)app.inert = true
    failure = ''
    try {
      await reading
      if (!gate.hidden) throw new Error('locked')
      status('Saving…')
      let pending = [operation]
      for (let attempt = 0; attempt < 5; attempt++) {
        const { revision, data } = replica.cache
        let proposed = { revision, data, pending }
        let view = Journal.project(proposed)
        while (view.conflicts.length) {
          const answer = await decide(view.conflicts[0], operation.type)
          if (answer === null) throw new Error('cancel')
          proposed = Journal.resolve(proposed, 0, answer)
          view = Journal.project(proposed)
        }
        pending = proposed.pending
        if (Journal.equal(data, view.data)) {
          status('Synced')
          return
        }
        const response = await request('web', { revision, data: view.data })
        if (response.status === 409) {
          accept(response.value)
          status('Saving…')
          continue
        }
        if (response.value.revision !== revision + 1 || !Journal.equal(response.value.data, view.data))
          throw new Error('invalid')
        accept(response.value)
        return
      }
      throw new Error('retry')
    } catch (error) {
      if (error.message === 'cancel') {
        failure = 'Your changes are still in this tab.'
        status('Unsaved', true)
      } else {
        failure = 'Save unconfirmed. Keep this tab open and try again.'
        if (gate.hidden) status('Check save', true)
      }
      throw error
    } finally {
      writing = false
      if(!options?.background)app.inert = false
      if (gate.hidden) replica.changed()
    }
  }
  async function applyReviewed(revision, data) {
    if (writing || connecting || !gate.hidden) throw new Error('Reconnect to the journal and try again.')
    writing = true
    try {
      await reading
      if (!gate.hidden) throw new Error('Reconnect to the journal and try again.')
      status('Saving…')
      await Journal.publishReviewed(
        replica.cache,
        revision,
        data,
        async (payload) => {
          const response = await request('web', payload)
          return { revision: response.value.revision, data: response.value.data, status: response.status }
        },
        accept,
      )
    } catch (error) {
      if (gate.hidden && replica.cache.revision === revision) status('Check sync', true)
      throw error
    } finally {
      writing = false
    }
  }
  function showFailure() {
    const warning = app.querySelector('.le-error')
    if (warning) {
      warning.textContent = failure || 'Couldn’t save. Please try again.'
      warning.scrollIntoView({ block: 'center' })
    } else status('Check save', true)
  }
  function create(changed) {
    LifePrivacy.connect(refresh)
    replica = {
      cache: Journal.initial(),
      ready: true,
      paired: false,
      mode: 'Connecting',
      get view() {
        return Journal.project(this.cache)
      },
      get busy() {
        return writing || reading || connecting
      },
      load: refresh,
      sync: refresh,
      enqueue: save,
      applyReviewed,
      changed,
    }
    setInterval(() => {
      if (!document.hidden && pendingUntil && !gate.hidden) {
        if (Date.now() < pendingUntil) refresh()
        else unauthorized()
      }
    }, 4000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refresh()
    })
    window.addEventListener('pagehide', () => {
      app.hidden = true
    })
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        lock('Reconnecting to your journal…', false)
        refresh()
      }
    })
    window.addEventListener('personal-before-refresh', event => {
      if (writing || connecting || draft?.isConnected) event.preventDefault()
    })
    window.addEventListener('beforeunload', (event) => {
      if (writing || draft?.isConnected) {
        event.preventDefault()
        event.returnValue = ''
      }
    })
    return replica
  }
  // A web page cannot extend the browser's system edit menu. Keep this
  // selection palette outside the story so it never displaces the text.
  function timelineMenu(box, signal, save, hasDraft) {
    const bar = document.createElement('div')
    bar.className = 'le-format'
    bar.dataset.webFormat = ''
    bar.hidden = true
    for (const title of ['Heading', 'Bulleted List', 'Numbered List', 'Paragraph Break']) {
      const button = document.createElement('button')
      button.textContent = title
      bar.append(button)
    }
    app.append(bar)
    const done = document.createElement('button')
    done.type = 'button'
    done.textContent = 'Save'
    done.id = 'web-save-text'
    done.hidden = !hasDraft
    state.after(done)
    done.addEventListener('click', save, {signal})
    box.addEventListener('input', () => { done.hidden = false }, {capture:true,signal})
    signal.addEventListener('abort', () => { bar.remove(); done.remove() }, {once:true})

    function hide() { bar.hidden = true }
    function place(rect) {
      const viewport = window.visualViewport
      const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0
      const right = left + (viewport?.width || innerWidth)
      const bottom = top + (viewport?.height || innerHeight)
      bar.hidden = false
      bar.style.maxWidth = (right - left - 16) + 'px'
      const width = bar.offsetWidth, height = bar.offsetHeight
      const heading = box.previousElementSibling.getBoundingClientRect()
      const below = rect.bottom + 10
      let above = rect.top - height - 10
      if (above < heading.bottom && above + height > heading.top) above = heading.top - height - 10
      const y = (matchMedia('(pointer:coarse)').matches && below + height < bottom) ||
        above < top + 8 ? below : above
      bar.style.left = Math.max(left + 8, Math.min(rect.left, right - width - 8)) + 'px'
      bar.style.top = Math.max(top + 8, Math.min(y, bottom - height - 8)) + 'px'
    }
    function selected() {
      if (bar.contains(document.activeElement)) return
      const selection = window.getSelection()
      if (document.activeElement !== box || !selection.rangeCount || selection.isCollapsed ||
          !box.contains(selection.anchorNode) || !box.contains(selection.focusNode)) return hide()
      place(selection.getRangeAt(0).getBoundingClientRect())
    }
    document.addEventListener('selectionchange', selected, {signal})
    box.addEventListener('contextmenu', event => {
      // Shift-right-click leaves the browser's own context menu available.
      if (event.shiftKey || matchMedia('(pointer:coarse)').matches) return
      event.preventDefault()
      requestAnimationFrame(() => {
        if (!signal.aborted && document.activeElement === box)
          place({left:event.clientX, top:event.clientY, bottom:event.clientY})
      })
    }, {signal})
    box.addEventListener('keydown', event => {
      if (event.key === 'Escape') hide()
      else if (event.key === 'F10' && event.shiftKey && window.getSelection().rangeCount) {
        event.preventDefault()
        place(window.getSelection().getRangeAt(0).getBoundingClientRect())
        bar.firstElementChild.focus({preventScroll:true})
      }
    }, {signal})
    bar.addEventListener('keydown', event => {
      if (event.key === 'Escape') { hide(); box.focus({preventScroll:true}) }
    })
    bar.addEventListener('click', hide, true)
    document.addEventListener('pointerdown', event => {
      if (!bar.contains(event.target)) hide()
    }, {signal,capture:true})
    document.addEventListener('focusin', event => {
      if (event.target !== box && !bar.contains(event.target)) hide()
    }, {signal})
    document.addEventListener('scroll', hide, {signal,capture:true})
    window.addEventListener('resize', hide, {signal})
    return bar
  }
  return { create, showFailure, timelineMenu }
})()
