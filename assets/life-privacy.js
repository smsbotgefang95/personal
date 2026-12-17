// The server owns the idle deadline. Background sync and focus never renew it.
'use strict'
window.LifePrivacy = (() => {
  let until = 0, lastSent = 0, locked = false, timer, panel, refresh, minutes = 5
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('life-events-lock') : null
  if (channel) channel.onmessage = () => shield()
  function shield(broadcast = false) {
    if (locked) return
    locked = true
    clearTimeout(timer)
    document.documentElement.classList.add('life-locked')
    if (broadcast) channel?.postMessage('lock')
    if (!panel) {
      panel = document.createElement('dialog')
      panel.id = 'life-locked'
      panel.innerHTML = `<h1>Life Compass is locked</h1>
        <p>On your iPhone or Mac, open Life Compass → Journal sync → Get browser code.</p>
        <form><label>One-time code<input type="password" inputmode="numeric" autocomplete="one-time-code"
          maxlength="8" pattern="[0-9]{8}" required></label>
        <button type="submit">Unlock</button></form><p role="status"></p>`
      panel.oncancel = (event) => event.preventDefault()
      document.body.append(panel)
      const input = panel.querySelector('input')
      const button = panel.querySelector('button')
      const message = panel.querySelector('[role=status]')
      panel.querySelector('form').onsubmit = async (event) => {
        event.preventDefault()
        if (button.disabled) return
        const code = input.value
        input.value = ''
        button.disabled = true
        message.textContent = 'Checking…'
        try {
          const result = await action('unlock', { code })
          locked = false
          accept(result)
          panel.close()
          message.textContent = ''
          document.documentElement.classList.remove('life-locked')
          await refresh?.()
        } catch (error) {
          message.textContent = error.message
          input.focus()
        } finally {
          button.disabled = false
        }
      }
    }
    if (!panel.open) panel.showModal()
    panel.querySelector('input').focus()
  }
  function check() {
    if (until && Date.now() >= until) shield()
    return locked
  }
  function validateRead(value) {
    const privacy = value?.privacy
    if (![1, 5, 15, 30].includes(privacy?.minutes) || !Number.isInteger(privacy.seconds) ||
        privacy.seconds <= 0 || privacy.seconds > privacy.minutes * 60) {
      throw new Error('Privacy settings unavailable')
    }
    return value
  }
  function accept(value) {
    if (locked || !value) return
    minutes = value.minutes
    until = Date.now() + value.seconds * 1000
    clearTimeout(timer)
    timer = setTimeout(check, value.seconds * 1000 + 10)
    check()
  }
  async function action(kind, fields = {}) {
    const response = await fetch('/api/life-journal', {
      method: 'POST', mode: 'same-origin', credentials: 'same-origin', cache: 'no-store',
      redirect: 'error', referrerPolicy: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Life-Journal': 'web', 'X-Life-Action': '1' },
      body: JSON.stringify({ ...fields, kind }),
      signal: AbortSignal.timeout(15000),
    })
    if (response.status === 423) {
      shield()
      throw new Error('Use a fresh eight-digit code from Life Compass.')
    }
    if (response.status === 401) throw new Error('Browser access expired. Reload to pair again.')
    if (!response.ok) throw new Error('Couldn’t reach your journal. Try again.')
    const result = await response.json()
    if (kind === 'delay' || kind === 'activity') accept(result)
    return result
  }
  function activity(event) {
    if (!event.isTrusted || (event.type === 'input' && !(event instanceof InputEvent)) || document.hidden || !until || check()) return
    if (Date.now() - lastSent < 10000) return
    lastSent = Date.now()
    action('activity').catch(() => {}) // Never extend a deadline without confirmation.
  }
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove', 'input'])
    document.addEventListener(type, activity, { capture: true, passive: true })
  window.addEventListener('focus', check, true)
  window.addEventListener('pageshow', check, true)
  document.addEventListener('visibilitychange', () => {
    check()
    document.documentElement.classList.toggle('life-away', document.hidden)
  }, true)
  return {
    connect(callback) { refresh = callback },
    accept, action, shield, check, validateRead,
    get minutes() { return minutes },
    async lock() {
      shield(true)
      try { await action('lock') } catch { /* This page remains covered offline. */ }
    },
  }
})()
