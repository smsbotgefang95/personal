// Node 20+ and jsdom 26.1.0:
// NODE_PATH=<test-prefix>/node_modules node --test scripts/test-life-journal-timeline.cjs
// Only the site's real HTML and deferred scripts are loaded. All journal data is synthetic.
'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { JSDOM, VirtualConsole } = require('jsdom')

const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8')
const requestId = 'bc'.repeat(12)
function fixture() {
  return {
    events: [
      {
        id: 'first', date: '2024-04-10', title: 'Walk <b>outside</b>', area: 'Health',
        areas: ['Health', 'Social'], sourceColumn: 'Walking', notes: '中文\nTesting',
        people: 'Test person', tags: 'test', importance: 4, extra: { keep: ['原文', 42] },
      },
      { id: 'sheet-import-3', date: '2020-12-31', sourceColumn: 'Walking', notes: '  A walk  ', area: 'Health' },
      { id: 'older', date: '2021-03-01', area: 'Social', title: 'Dinner together', people: 'Test person' },
      { id: 'hidden', date: '2024-05-09', area: 'Social', title: 'Excluded', sourceColumn: 'Hidden' },
      { id: 'archive', date: '2024-06-23', area: 'Social', title: 'Archived visit', archived: true },
    ],
    reflections: { '2024-04': '初春', 2023: 'Looking back' },
    deletedImportIds: ['sheet-import-8'],
    hiddenTopicRows: { Social: ['Hidden'] },
    topicOrderByArea: { Health: ['Walking'] },
    futureMetadata: { preserve: true },
  }
}

function transport(server, errors) {
  return async (url, init = {}) => {
    try {
      const method = init.method || 'GET'
      const headers = new Headers(init.headers)
      const mode = headers.get('X-Life-Journal')
      const body = init.body ? JSON.parse(init.body) : null
      assert.equal(new URL(url, 'https://example.test').href, 'https://example.test/api/life-journal')
      assert.equal(init.credentials, 'same-origin')
      assert.equal(init.cache, 'no-store')
      assert.equal(headers.has('Authorization'), false)
      const respond = (status, value) => {
        server.log.push({ mode, method, status, body })
        return Response.json(value, { status })
      }
      if (method === 'POST') assert.match(headers.get('Content-Type'), /^application\/json/)
      if (mode === 'pair' || mode === 'signout') {
        assert.equal(method, 'POST')
        assert.deepEqual(body, {})
        if (mode === 'signout') server.locked = true
        return respond(200, mode === 'pair' ? { requestId } : { ok: true })
      }
      assert.equal(mode, 'web')
      if (server.locked) return respond(401, { error: 'device_required' })
      const snapshot = () => ({ revision: server.revision, data: server.data })
      if (method === 'GET') return respond(200, {
        ...snapshot(), directory: { known: ['Test person'], topics: [['Health', 'Walking']] },
      })
      assert.equal(method, 'POST')
      assert.deepEqual(Object.keys(body).sort(), ['data', 'revision'])
      if (server.beforePush) {
        server.beforePush(server.data)
        server.beforePush = null
        server.revision++
      }
      if (body.revision !== server.revision) return respond(409, snapshot())
      server.data = body.data
      server.revision++
      return respond(200, snapshot())
    } catch (error) {
      errors.push(error)
      throw error
    }
  }
}

async function screen(t, { phone = false, locked = false } = {}) {
  const server = { data: fixture(), revision: 7, locked, log: [] }
  const errors = []
  const dom = new JSDOM(read('life-events.html'), {
    url: 'https://example.test/life-events.html', runScripts: 'outside-only', pretendToBeVisual: true,
    virtualConsole: new VirtualConsole().on('jsdomError', (error) => {
      // jsdom has no full-page navigation if signout ends with location.reload().
      if (error.type === 'not implemented' && /navigation/.test(error.message) &&
          server.log.at(-1)?.mode === 'signout') return
      errors.push(error)
    }),
  })
  const w = dom.window
  t.after(() => {
    w.close()
    assert.deepEqual(errors, [])
  })
  w.innerWidth = phone ? 390 : 1120
  w.matchMedia = (query) => ({ matches: phone && query.includes('max-width'), addEventListener() {} })
  w.ResizeObserver = class { observe() {} }
  w.HTMLElement.prototype.scrollIntoView = () => {}
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new w.Event('close'))
  }
  w.confirm = () => true
  Object.defineProperty(w, 'localStorage', {
    get() {
      errors.push(new Error('Journal access must not use localStorage'))
      throw errors.at(-1)
    },
  })
  const fetch = transport(server, errors)
  w.fetch = async (url, init) => {
    if (server.offline) throw new TypeError('Network unavailable')
    const response = await fetch(url, init)
    if (server.loseNextAck && init.method === 'POST' && response.ok) {
      server.loseNextAck = false
      throw new TypeError('Response lost after server commit')
    }
    return response
  }
  // Evaluate scripts in the same order as the deployed page, ignoring cache-busting query strings.
  for (const script of w.document.querySelectorAll('script[defer][src]')) {
    const url = new URL(script.src)
    assert.equal(url.origin, w.location.origin)
    const file = url.pathname.slice(1)
    if (file === 'assets/site-nav.js') continue
    vm.runInContext(read(file), dom.getInternalVMContext(), { filename: file })
  }
  const select = (selector) => w.document.querySelector(selector)
  const get = (selector) => {
    const element = select(selector)
    assert.ok(element, 'Missing control ' + selector)
    return element
  }
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const wait = async (predicate, description) => {
    const start = Date.now()
    while (!predicate()) {
      if (errors.length) throw errors[0]
      if (Date.now() - start > 2000) assert.fail('Timed out waiting for ' + description)
      await new Promise((done) => setTimeout(done, 10))
    }
  }
  const click = async (name, value) => {
    const selector = '[data-do="' + name + '"]' + (value === undefined ? '' : '[data-value="' + value + '"]')
    get(selector).click()
    await settle()
  }
  const field = (name, value) => {
    const element = get('#le-editor [name="' + name + '"]')
    element.value = value
    element.dispatchEvent(new w.Event('input', { bubbles: true }))
  }
  const focus = async () => {
    w.dispatchEvent(new w.Event('focus'))
    await settle()
  }
  const edit = async () => {
    await click('read', 'first')
    await click('edit')
  }
  const ready = () => get('#web-gate').hidden && !!select('#le-period')
  await settle()
  await wait(() => locked ? !get('#web-gate').hidden && server.log.length > 0 : ready(), 'journal startup')
  return { server, select, get, click, field, focus, edit, wait, ready }
}

for (const phone of [false, true]) {
  test((phone ? 'Phone' : 'Desktop') + ' timeline opens, navigates, edits, and adds a shared memory', async (t) => {
    const { server, select, get, edit, click, field } = await screen(t, { phone })
    assert.equal(server.log[0].method, 'GET')
    assert.equal(get('#le-period').value, '2024-04')
    assert.equal(get('#le-journal nav').parentElement.matches('.le-top'), !phone)
    assert.equal(select('.le-story b'), null)
    await click('bookmark', 'first')
    await edit()
    assert.equal(get('[name="notes"]').value, '中文\nTesting')
    field('notes', 'Hike\n徒步 🍵')
    await click('save')
    const expected = fixture()
    Object.assign(expected.events[0], { bookmarked: true, notes: 'Hike\n徒步 🍵' })
    assert.deepEqual(server.data, expected)
    await click('back')
    await click('people')
    await click('person', 'Test person')
    await click('read', 'older')
    await click('area', '6')
    assert.ok(select('[data-do="read"][data-value="older"]'))
    await click('back')
    await click('back')
    await click('back')
    await click('year')
    await click('compare')
    assert.notEqual(get('#le-first').value, get('#le-second').value)
    await click('back')
    await click('new')
    field('title', 'Morning in the park')
    field('date', '2024-04-23')
    field('sourceColumn', '新主题 & tea')
    await click('choose', '0')
    await click('choose', '6')
    await click('save')
    assert.equal(server.revision, 10)
    const added = server.data.events.filter((e) => e.title === 'Morning in the park')
    assert.equal(added.length, 1)
    assert.ok(added[0].id)
    assert.deepEqual(added[0].areas, ['Health', 'Social'])
    assert.equal(added[0].sourceColumn, '新主题 & tea')
    await click('search')
    assert.doesNotMatch(get('#le-found').textContent, /Excluded|Archived visit/)
    assert.match(get('#le-found').textContent, /2020 · Yearly note/)
  })
}

test('a racing device write rebases unrelated changes and preserves the server snapshot', async (t) => {
  const { server, edit, field, click } = await screen(t)
  await edit()
  field('notes', 'Website notes')
  server.beforePush = (data) => {
    data.events[0].people = 'Friend'
    data.reflections['2024-04'] = 'Updated on Mac'
  }
  const expected = fixture()
  server.beforePush(expected)
  expected.events[0].notes = 'Website notes'
  await click('save')
  const posts = server.log.filter((r) => r.method === 'POST')
  assert.deepEqual(posts.map((r) => [r.body.revision, r.status]), [[7, 409], [8, 200]])
  assert.deepEqual(server.data, expected)
})

for (const choice of ['cancel', 'use-mine', 'use-remote']) {
  test('overlapping changes require a choice before any overwrite (' + choice + ')', async (t) => {
    const { server, edit, field, click, get, select, wait } = await screen(t)
    await edit()
    field('notes', 'My draft')
    server.beforePush = (data) => {
      data.events[0].notes = 'Device update'
      data.events[0].people = 'Friend'
    }
    await click('save')
    await wait(() => get('#web-conflict').open, 'overlapping edits')
    assert.match(get('#web-mine').textContent, /My draft/)
    assert.match(get('#web-remote').textContent, /Device update/)
    assert.equal(server.revision, 8)
    get('#web-' + choice).click()
    await new Promise((done) => setImmediate(done))
    assert.equal(get('#web-conflict').open, false)
    if (choice === 'cancel') assert.equal(get('#le-editor [name="notes"]').value, 'My draft')
    else assert.equal(select('#le-editor'), null)
    assert.equal(server.revision, choice === 'use-mine' ? 9 : 8)
    assert.equal(server.data.events[0].notes, choice === 'use-mine' ? 'My draft' : 'Device update')
    assert.equal(server.data.events[0].people, 'Friend')
  })
}

test('offline save leaves the draft open for an explicit retry', async (t) => {
  const { server, edit, field, click, get, select } = await screen(t)
  await edit()
  field('notes', 'Unsaved draft')
  server.offline = true
  await click('save')
  assert.equal(get('#le-editor [name="notes"]').value, 'Unsaved draft')
  assert.deepEqual(server.data, fixture())
  server.offline = false
  await click('save')
  assert.equal(server.revision, 8)
  assert.equal(server.data.events[0].notes, 'Unsaved draft')
  assert.equal(select('#le-editor'), null)
})

test('retrying a new memory after a lost acknowledgement does not create a second record', async (t) => {
  const { server, field, click, get, select } = await screen(t)
  await click('new')
  field('title', 'Only once')
  field('date', '2024-04-23')
  await click('choose', '0')
  server.loseNextAck = true
  await click('save')
  assert.equal(server.revision, 8)
  assert.equal(get('#le-editor [name="title"]').value, 'Only once')
  const committed = structuredClone(server.data)
  const first = committed.events.find((e) => e.title === 'Only once')
  assert.ok(first?.id)
  await click('save')
  assert.equal(select('#le-editor'), null)
  assert.deepEqual(server.data.events.filter((e) => e.title === 'Only once').map((e) => e.id), [first.id])
  assert.deepEqual(server.data, committed)
  assert.equal(server.revision, 8)
})

test('returning to an open draft revalidates access and keeps unrelated device edits', async (t) => {
  const { server, edit, field, click, focus, get } = await screen(t)
  await edit()
  field('title', 'Web title')
  server.data.events[0].notes = 'Updated on iPhone'
  server.revision++
  const count = server.log.length
  await focus()
  assert.ok(server.log.slice(count).some((r) => r.method === 'GET'))
  assert.equal(get('[name="title"]').value, 'Web title')
  await click('save')
  assert.equal(server.data.events[0].notes, 'Updated on iPhone')
  assert.equal(server.data.events[0].title, 'Web title')
  assert.equal(server.revision, 9)
})

test('pairing requests cannot open the journal, and revocation locks an open page', async (t) => {
  const { server, get, select, focus, ready, wait } = await screen(t, { locked: true })
  assert.equal(server.log[0].status, 401)
  assert.equal(select('[data-do="read"]'), null)
  get('#web-pair').click()
  await wait(() => get('#web-request').textContent.includes(requestId), 'pair request')
  assert.equal(server.log.at(-1).mode, 'pair')
  assert.equal(get('#web-gate').hidden, false)
  server.locked = false
  get('#web-retry').click()
  await wait(ready, 'approved journal')
  server.locked = true
  await focus()
  await wait(() => !get('#web-gate').hidden, 'revocation')
  assert.equal(server.log.at(-1).status, 401)
  assert.equal(server.revision, 7)
})

test('an expired browser session hides the editor and its draft on focus', async (t) => {
  const { server, edit, field, get, focus, wait } = await screen(t)
  await edit()
  field('notes', 'Private draft')
  assert.equal(get('#le-journal').hidden, false)
  server.locked = true
  await focus()
  await wait(() => !get('#web-gate').hidden, 'editor lockout')
  assert.equal(server.log.at(-1).status, 401)
  assert.equal(get('#le-journal').hidden, true)
  assert.doesNotMatch(get('#web-gate').textContent, /Private draft/)
  assert.equal(get('#web-pair').hidden, false)
  assert.deepEqual(server.data, fixture())
})

test('a browser can sign out from the shared journal without writing any events', async (t) => {
  const { server, get, click, wait } = await screen(t)
  await click('sync')
  get('#web-signout').click()
  await wait(() => server.log.some((r) => r.mode === 'signout'), 'browser signout')
  assert.equal(server.locked, true)
  assert.equal(server.revision, 7)
})
