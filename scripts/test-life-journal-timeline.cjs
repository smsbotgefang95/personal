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
      assert.equal(headers.has('Authorization'), false)
      // The public site updater polls independently of the journal transport.
      if (url === '/site-revisions.json') {
        assert.equal(method, 'GET')
        assert.equal(mode, null)
        assert.equal(init.body, undefined)
        return Response.json({ 'life-events.html': { 'life-events.html': 'a'.repeat(64) } })
      }
      const body = init.body ? JSON.parse(init.body) : null
      assert.equal(new URL(url, 'https://example.test').href, 'https://example.test/api/life-journal')
      assert.equal(init.credentials, 'same-origin')
      assert.equal(init.cache, 'no-store')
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
      if (headers.get('X-Life-Action') === '1') {
        assert.equal(method, 'POST')
        if (body.kind === 'history') return respond(200, { revision: server.revision, versions: server.versions })
        if (body.kind === 'backup') return respond(200, { receipt: { revision: 5, entries: 4, verifiedAt: '2020-01-01T01:00:00Z' } })
        if (body.kind === 'unlock' && body.code !== '12345678') return respond(423, {})
        if (body.kind === 'lock') server.shielded = true
        if (body.kind === 'unlock') server.shielded = false
        return respond(200, { minutes: body.minutes || 5, seconds: 300 })
      }
      if (server.shielded) return respond(423, {})
      const snapshot = () => ({ revision: server.revision, data: server.data })
      if (method === 'GET') return respond(200, {
        privacy: { minutes: 5, seconds: 300 },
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

async function screen(t, { phone = false, locked = false, data = fixture(), drafts, landing = false } = {}) {
  const server = { data, revision: 7, locked, log: [] }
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
  if (drafts) w.sessionStorage.setItem("life-journal-drafts", drafts)
  t.after(() => {
    w.close()
    assert.deepEqual(errors, [])
  })
  w.innerWidth = phone ? 390 : 1120
  w.matchMedia = (query) => ({ matches: phone && query.includes('max-width'), addEventListener() {} })
  w.ResizeObserver = class { observe() {} }
  w.HTMLElement.prototype.scrollIntoView = () => {}
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  w.HTMLDialogElement.prototype.close = function (value = '') {
    this.returnValue = value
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
    if(name==='year' && !select('[data-do=year]'))await click('reviews')
    if (name === 'legacyTool') {
      const main=get('main')
      const button=main.ownerDocument.createElement('button')
      button.dataset.do=value[0]
      button.dataset.value=value[1]||''
      main.append(button)
      button.click()
      button.remove()
      return settle()
    }
    if (name === 'entryText') {
      get('.le-detail .le-entry-text').click()
      return settle()
    }
    if (name === 'choose') {
      const input = get('#le-area-query')
      showDetails(get, input)
      input.focus()
      input.click()
      const option = [...select('#le-area-options').children].find(o => o.lastElementChild.textContent === value)
      assert.ok(option, 'Missing Life Area ' + value)
      option.click()
      return settle()
    }
    const selector = '[data-do="' + name + '"]' + (value === undefined ? '' : '[data-value="' + value + '"]')
    const control = get(selector)
    const groups = []
    for (let parent = control.parentElement; parent; parent = parent.parentElement) {
      if (parent.matches('details:not([open])')) groups.unshift(parent)
    }
    for (const group of groups) group.querySelector(':scope > summary').click()
    control.click()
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
    await click('entryText')
  }
  const ready = () => get('#web-gate').hidden && !!select('#le-period')
  await settle()
  if (!locked) {
    await wait(() => get('#web-gate').hidden && !!select('nav [data-do=timeline]'), 'navigation')
    if (!landing) await click('timeline')
    else return { server, select, get, click }
  }
  await wait(() => locked ? !get('#web-gate').hidden && server.log.length > 0 : ready(), 'journal startup')
  return { server, select, get, click, field, focus, edit, wait, ready }
}

async function recordEvent(click) {
  await click('dashboard')
  await click('legacyTool',['dashOpen','calendar'])
  await click('new')
}

async function openTool(click, tool) {
  await click('dashboard')
  await click('legacyTool',[tool])
}

function showDetails(get, field) {
  if (field.id === 'le-person-query') {
    if (!field.closest('dialog[open]')) get('[data-page=people]').click()
    assert.ok(field.closest('dialog[open]'))
  } else if (field.id === 'le-area-query' && field.closest('.page-options')?.hidden) {
    get('[data-page=areas]').click()
    assert.equal(field.closest('.page-options').hidden,false)
  }
}

function peoplePicker(get) {
  const query = get('#le-person-query[role="combobox"]')
  showDetails(get, query)
  assert.equal(query.placeholder, 'Search or add a person')
  assert.equal(get('#le-tag-query').placeholder, 'Quick add tag')
  const w = query.ownerDocument.defaultView
  const names = () => Array.from(get('#le-person-tags').querySelectorAll('button[aria-label^="Remove "]'),
    (button) => button.getAttribute('aria-label').slice('Remove '.length))
  const options = () => Array.from(get('#le-person-options').querySelectorAll('[role="option"]'))
  const type = (value) => {
    query.focus()
    query.value = value
    query.dispatchEvent(new w.Event('input', { bubbles: true }))
  }
  const key = (key) => {
    query.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  }
  const paste = (text) => {
    query.focus()
    const event = new w.Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: { getData: () => text } })
    // jsdom doesn't insert clipboard text when the browser's default action is allowed.
    if (query.dispatchEvent(event)) {
      query.setRangeText(text, query.selectionStart, query.selectionEnd, 'end')
      query.dispatchEvent(new w.InputEvent('input', {
        bubbles: true, inputType: 'insertFromPaste', data: text,
      }))
    }
  }
  return { query, names, options, type, key, paste }
}

test('phone event picker adds an existing person by tap and a new name with Enter', async (t) => {
  const { server, click, get, field } = await screen(t, { phone: true })
  await recordEvent(click)
  field('title', 'A walk with friends')
  field('date', '2024-04-23')
  await click('choose','Health')
  const picker = peoplePicker(get)
  assert.deepEqual(picker.names(), [])
  picker.type('tEsT')
  const matches = picker.options().filter((el) => el.textContent.includes('Test person'))
  assert.equal(matches.length, 1, 'A person from multiple memories should appear only once')
  matches[0].click()
  assert.deepEqual(picker.names(), ['Test person'])
  assert.equal(picker.query.value, '')
  picker.type('林小雨')
  picker.key('Enter')
  assert.deepEqual(picker.names(), ['Test person', '林小雨'])
  finishPicker(get)
  assert.equal(server.revision, 7, 'Choosing a person must not submit the form')
  await click('save')
  assert.equal(server.revision, 8)
  const added = server.data.events.find((e) => e.title === 'A walk with friends')
  assert.equal(added.people, 'Test person, 林小雨')
  assert.deepEqual(server.data.events.filter((e) => e.id !== added.id), fixture().events)
  await click('entryText')
  const edited = peoplePicker(get)
  assert.deepEqual(edited.names(), ['Test person', '林小雨'])
  edited.type('')
  const order = () => edited.options().map(o => o.lastElementChild.textContent)
  assert.deepEqual(order().slice(0,2),[...edited.names()].sort((a,b) => a.toLowerCase().localeCompare(b.toLowerCase())))
  edited.options().find(o => o.lastElementChild.textContent === 'Test person').click()
  assert.deepEqual(edited.names(),['林小雨'])
  assert.equal(order()[0],'林小雨')
  const rest = order().slice(1)
  assert.deepEqual(rest,[...rest].sort((a,b) => a.toLowerCase().localeCompare(b.toLowerCase())))
})

test('a partial person search keeps the draft open until the user chooses a suggestion', async (t) => {
  const { server, click, get, field } = await screen(t)
  await recordEvent(click)
  field('title', 'Keyboard selection')
  field('date', '2024-04-23')
  await click('choose','Health')
  const picker = peoplePicker(get)
  picker.type('Tes')
  get('dialog[open] .lp-top button').click()
  assert.ok(get('dialog.lp-people-only[open]'))
  assert.match(get('#le-person-hint').textContent,/Choose a person/)
  assert.equal(get('#le-person-query').value, 'Tes')
  assert.equal(get('#le-editor [name="title"]').value, 'Keyboard selection')
  assert.equal(server.log.some((r) => r.method === 'POST'), false)
  picker.query.focus()
  picker.key('ArrowDown')
  picker.key('Enter')
  assert.deepEqual(picker.names(), ['Test person'])
  assert.equal(picker.query.value, '')
  finishPicker(get)
  await click('save')
  assert.equal(server.data.events.find((e) => e.title === 'Keyboard selection').people, 'Test person')
})

test('mixed comma paste deduplicates names and removing one tag preserves unrelated edits', async (t) => {
  const { server, edit, get, click } = await screen(t)
  await edit()
  const picker = peoplePicker(get)
  assert.deepEqual(picker.names(), ['Test person'])
  picker.paste('Morgan Lee， 王小明, TEST PERSON, mOrGaN lee， Jordan')
  assert.deepEqual(picker.names(), ['Jordan', 'Morgan Lee', 'Test person', '王小明'])
  get('#le-person-tags button[aria-label="Remove Morgan Lee"]').click()
  assert.deepEqual(picker.names(), ['Jordan', 'Test person', '王小明'])
  finishPicker(get)
  server.beforePush = (data) => {
    data.events[0].notes = '另一个设备上的笔记'
    data.events[0].bookmarked = true
  }
  const expected = fixture()
  server.beforePush(expected)
  expected.events[0].people = 'Test person, 王小明, Jordan'
  await click('save')
  assert.deepEqual(server.data, expected)
})

test('cancelling person edits and changing only the title preserves the original people string', async (t) => {
  const data = fixture()
  Object.assign(data.events[0], {
    entryType: 'journal', entryTime: '09:30', entryTags: 'Reflection', people: '  Test person， 李老师 , Alex  ',
  })
  const original = structuredClone(data)
  const { server, edit, get, click, field } = await screen(t, { data })
  await edit()
  const picker = peoplePicker(get)
  assert.deepEqual(picker.names(), ['Alex', 'Test person', '李老师'])
  get('#le-person-tags button[aria-label="Remove Test person"]').click()
  picker.type('Taylor')
  picker.key('Enter')
  assert.deepEqual(picker.names(), ['Alex', 'Taylor', '李老师'])
  get('dialog.lp-people-only[open]').close()
  get('.le-discard summary').click()
  await click('discard')
  assert.deepEqual(server.data, original)
  assert.equal(server.revision, 7)
  await click('entryText')
  assert.deepEqual(peoplePicker(get).names(), ['Alex', 'Test person', '李老师'])
  get('dialog.lp-people-only[open]').close()
  field('title', 'Only the title changed')
  await click('save')
  original.events[0].title = 'Only the title changed'
  assert.deepEqual(server.data, original)
})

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
    const social = get('.le-detail .le-tag[data-do="area"]')
    assert.equal(social.textContent, 'Social')
    await click('area', social.dataset.value)
    assert.ok(select('[data-do="read"][data-value="older"]'))
    await click('back')
    await click('back')
    await click('back')
    await click('year')
    await click('compare')
    assert.notEqual(get('#le-first').value, get('#le-second').value)
    await click('back')
    await recordEvent(click)
    field('title', 'Morning in the park')
    field('date', '2024-04-23')
    field('sourceColumn', '新主题 & tea')
    await click('choose','Health')
    await click('choose','Social')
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
  await recordEvent(click)
  field('title', 'Only once')
  field('date', '2024-04-23')
  await click('choose','Health')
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

async function mergePreview(t, phone = false) {
  const data = fixture()
  data.events[0].people = '  A. Chen， Alex Chen, 李华  '
  data.events[0].notes = 'A. Chen\n原文不得改动'
  data.events[1].people = 'A. Chen'
  data.events[2].people = 'Alex Chen, Alex Chen Jr.'
  data.events[3].people = 'A. Chen'
  data.events[4].people = 'A. Chen, 李华'
  const original = structuredClone(data)
  const { server, get, click, select } = await screen(t, { phone, data })
  const posts = () => server.log.filter((r) => r.method === 'POST')
  const press = async (id) => {
    get('#lm-' + id).click()
    await new Promise((done) => setImmediate(done))
  }
  await click('people')
  await click('merge')
  const search = get('#lm-search')
  const w = search.ownerDocument.defaultView
  const filter = (query) => {
    search.value = query
    search.dispatchEvent(new w.Event('input', { bubbles: true }))
  }
  const name = (value) => '#lm-names input[type="checkbox"][value="' + value + '"]'
  filter('A. Ch')
  assert.equal(select(name('Alex Chen')), null)
  get(name('A. Chen')).click()
  filter('lex Ch')
  get(name('Alex Chen')).click()
  filter('')
  assert.equal(get(name('A. Chen')).checked, true)
  assert.equal(get(name('Alex Chen')).checked, true)
  assert.equal(get(name('Alex Chen Jr.')).checked, false)
  const keep = get('#lm-keep')
  keep.value = 'Alex Chen'
  keep.dispatchEvent(new w.Event('change', { bubbles: true }))
  await press('review')
  assert.ok(get('#lm-confirm'))
  assert.equal(get('.lm-review').querySelectorAll('.lm-change').length, 2)
  assert.match(get('.lm-review').textContent, /2 memories outside the timeline/)
  assert.doesNotMatch(get('#le-content').textContent, /Excluded|Archived visit/)
  assert.deepEqual(posts(), [], 'Preview must not send a write')
  return { server, original, posts, press, click, select }
}

test('People merge commits one snapshot, removes duplicate tags and supports exact undo', async (t) => {
  const { server, original, posts, press, click, select } = await mergePreview(t)
  await press('confirm')
  assert.deepEqual(posts().map((r) => [r.body.revision, r.status]), [[7, 200]])
  assert.equal(server.revision, 8)
  const { peopleAliases, lastPeopleMerge, ...journal } = server.data
  const expected = structuredClone(original)
  expected.events[0].people = 'Alex Chen, 李华'
  expected.events[1].people = 'Alex Chen'
  expected.events[3].people = 'Alex Chen'
  expected.events[4].people = 'Alex Chen, 李华'
  assert.deepEqual(journal, expected)
  assert.deepEqual(peopleAliases, [['A. Chen', 'Alex Chen']])
  assert.deepEqual([...lastPeopleMerge.names].sort(), ['A. Chen', 'Alex Chen'])
  assert.equal(lastPeopleMerge.keep, 'Alex Chen')
  assert.equal(lastPeopleMerge.changes.length, 4)
  assert.ok(select('[data-do="person"][data-value="Alex Chen"]'))
  assert.equal(select('[data-do="person"][data-value="A. Chen"]'), null)
  await click('merge')
  await press('undo')
  assert.equal(posts().length, 1, 'Undo is also previewed before writing')
  await press('confirm')
  assert.deepEqual(posts().map((r) => [r.body.revision, r.status]), [[7, 200], [8, 200]])
  const { peopleAliases: aliases, lastPeopleMerge: undo, ...restored } = server.data
  assert.deepEqual(restored, original)
  assert.deepEqual(aliases ?? [], [])
  assert.ok(!undo)
  assert.ok(select('[data-do="person"][data-value="A. Chen"]'))
})

test('phone Back cancels a People merge without changing the journal', async (t) => {
  const { server, original, posts, click, select } = await mergePreview(t, true)
  await click('back')
  assert.equal(select('#lm-confirm'), null)
  assert.deepEqual(posts(), [])
  assert.deepEqual(server.data, original)
})

test('a stale merge cannot retry automatically against a different set of people', async (t) => {
  const { server, original, posts, press } = await mergePreview(t)
  server.beforePush = (data) => {
    data.events[1].people = 'A. Chen, New person'
    data.events[1].notes = 'A new note on the phone'
  }
  server.beforePush(original)
  await press('confirm')
  assert.deepEqual(posts().map((r) => [r.body.revision, r.status]), [[7, 409]])
  assert.equal(server.revision, 8)
  assert.deepEqual(server.data, original)
})

test('bilingual suggestions show context before review and sync only an explicit choice', async (t) => {
  const data = fixture()
  data.events[0].people = 'Chen Yu 陈雨'
  data.events[1].people = '陈雨'
  data.events[2].people = 'T. Lane'
  data.events[3].people = 'Tony Lane'
  data.events[4].people = 'Toby Lane'
  const original = structuredClone(data)
  const { get, select, click, server, wait } = await screen(t, { phone: true, data })
  await click('people')
  assert.match(get('.lm-notice').textContent, /1 possible duplicate/)
  get('.lm-notice').click()
  assert.match(get('.lm-reason').textContent, /Chinese name/)
  assert.match(get('.lm-match').textContent, /Walk <b>outside<\/b>/)
  assert.equal(select('.lm-match b'), null)
  assert.doesNotMatch(get('#lm-suggestions').textContent, /Tony|Toby|Archived visit|Excluded/)
  assert.equal(select('#lm-names input:checked'), null)
  get('[data-pair]').click()
  assert.equal(get('#lm-keep').value, 'Chen Yu 陈雨')
  assert.equal(get('#lm-found').open, false)
  assert.equal(server.revision, 7)
  get('#lm-found').open = true
  get('[data-dismiss]').click()
  await wait(() => !!select('#lm-dismissed'), 'saving different people')
  assert.equal(get('#lm-review').disabled, true)
  assert.equal(server.revision, 8)
  assert.deepEqual(server.data, { ...original, ignoredPeoplePairs: [['Chen Yu 陈雨', '陈雨']] })
  const other = await screen(t, { data: structuredClone(server.data) })
  await other.click('people')
  assert.equal(other.select('.lm-notice'), null)
  await other.click('merge')
  assert.equal(other.select('[data-pair]'), null)
  other.get('#lm-dismissed').open = true
  other.get('[data-restore]').click()
  await other.wait(() => !!other.select('[data-pair]'), 'restoring pair')
  assert.deepEqual(other.server.data, { ...original, ignoredPeoplePairs: [] })
  other.get('[data-pair]').click()
  other.get('#lm-review').click()
  assert.equal(other.server.revision, 8)
  other.get('#lm-confirm').click()
  await other.wait(() => !!other.select('[data-do="person"]'), 'return to People')
  assert.equal(other.server.revision, 9)
  assert.equal(other.select('.lm-notice'), null)
  const expected = structuredClone(original.events)
  expected[1].people = 'Chen Yu 陈雨'
  assert.deepEqual(other.server.data.events, expected)
})

test('a stale Different people action cannot overwrite a newer journal revision', async (t) => {
  const data = fixture()
  data.events[0].people = 'Claire Wood'
  data.events[2].people = 'CLAIRE WOOD'
  const { server, get, click, wait } = await screen(t, { data })
  await click('people')
  await click('merge')
  server.beforePush = (newer) => { newer.events[0].notes = 'Saved elsewhere' }
  get('[data-dismiss]').click()
  await wait(() => get('.lm-feedback').textContent.trim(), 'suggestion conflict')
  assert.match(get('.lm-feedback').textContent, /journal changed/)
  assert.equal(server.data.ignoredPeoplePairs, undefined)
  assert.equal(server.data.events[0].notes, 'Saved elsewhere')
  assert.deepEqual(server.log.filter((r) => r.method === 'POST').map((r) => r.status), [409])
})

test('a dismissed pair follows a rename, and a device can undo the dismissal independently', async (t) => {
  const data = fixture()
  data.events[0].people = 'Jamie Lane'
  data.events[2].people = 'JAMIE LANE'
  data.ignoredPeoplePairs = [['Former spelling', 'Jamie Lane']]
  data.peopleAliases = [['Former spelling', 'JAMIE LANE']]
  const { server, get, select, click, wait } = await screen(t, { data })
  await click('people')
  await click('merge')
  assert.equal(select('[data-pair]'), null)
  const ignored = get('#lm-dismissed')
  assert.doesNotMatch(ignored.textContent, /Former spelling/)
  ignored.open = true
  get('[data-restore]').click()
  await wait(() => !!select('[data-pair]'), 'renamed pair')
  assert.deepEqual(server.data.ignoredPeoplePairs, [])
  assert.deepEqual(server.data.peopleAliases, data.peopleAliases)
})

test('journal draft survives reload, requires an area and retries the same ID after lost acknowledgement', async (t) => {
  const data = fixture()
  data.tagCatalog = [{name:'Walking',area:'Health'},{name:'Learning',area:'Intellectual'}]
  const first = await screen(t, { phone: true, data })
  await first.click('compose')
  const notes = '你好 <b>world</b>\n\nA new paragraph.'
  const title = first.get('#le-editor [name="title"]')
  assert.equal(title.closest('details'), null)
  assert.ok(title.compareDocumentPosition(first.get('[name="notes"]')) & 4)
  first.field('notes', notes)
  toggleTag(first.get,'Add “Reflection”','Reflection')
  finishPicker(first.get)
  first.field('date', '2024-04-10')
  first.field('entryTime', '21:42')
  assert.ok(title.required)
  assert.equal(title.checkValidity(), false)
  first.field('title', '   ')
  await first.click('save')
  assert.match(first.get('.le-error').textContent, /journal title/)
  assert.equal(first.server.revision, 7)
  first.field('title', 'Evening walk')
  await first.click('save')
  assert.match(first.get('.le-error').textContent, /life area/)
  assert.equal(first.server.revision, 7)
  const drafts = first.get('form').ownerDocument.defaultView.sessionStorage.getItem('life-journal-drafts')
  const { get, click, server, select, wait } = await screen(t, { data, drafts })
  await click('write')
  assert.equal(get('[name="notes"]').value, notes)
  assert.equal(get('[name="entryTime"]').value, '21:42')
  toggleTag(get,'Walking','Walk')
  toggleTag(get,'Learning','Learn')
  finishPicker(get)
  server.loseNextAck = true
  await click('save')
  await click('save')
  assert.equal(server.revision, 8)
  assert.deepEqual(server.data.events.slice(0, -1), fixture().events)
  const saved = server.data.events.at(-1)
  assert.equal(saved.id, JSON.parse(drafts).new.id)
  assert.equal(saved.notes, notes)
  assert.equal(saved.entryType, 'journal')
  assert.equal(saved.title, 'Evening walk')
  assert.equal(saved.area, 'Health')
  assert.deepEqual(saved.areas, ['Health','Intellectual'])
  assert.ok(Date.parse(saved.createdAt))
  const displayed = get('.le-detail .le-note')
  const gap = get('.le-detail .le-note .le-paragraph-gap')
  assert.equal(displayed.querySelectorAll('.le-paragraph-gap').length, 1)
  assert.deepEqual([gap.previousSibling.textContent, gap.nextSibling.textContent], notes.split('\n\n'))
  assert.equal(select('.le-detail b'), null)
  assert.equal(get('.le-detail').ownerDocument.defaultView.sessionStorage.getItem('life-journal-drafts'), null)
  await click('entryText')
  toggleTag(get,'Walking','Walk')
  toggleTag(get,'Learning','Learn')
  finishPicker(get)
  await wait(() => /life area/.test(get('.le-error').textContent), 'missing linked area warning')
  get('.le-discard summary').click()
  await click('discard')
  assert.equal(server.revision, 8)
})

test('editing an untitled journal entry requires a title before saving', async t => {
  const data = fixture()
  data.tagCatalog = [{name:'Reflection',area:'Health'}]
  data.events.push({ id: 'legacy', entryType: 'journal', entryTime: '08:30',
    notes: 'Old notes', title: '', area: 'Health', date: '2024-04-10' })
  const { click, field, get, server, wait } = await screen(t, { data })
  await click('read', 'legacy')
  await click('entryText')
  field('notes', 'Updated notes')
  await click('save')
  assert.equal(server.revision, 7)
  assert.equal(get('[name="notes"]').value, 'Updated notes')
  field('title', 'Morning')
  toggleTag(get,'Reflection','Reflect')
  finishPicker(get)
  await wait(() => server.revision === 8, 'legacy entry save')
  assert.equal(server.data.events.at(-1).title, 'Morning')
  assert.equal(server.data.events.at(-1).notes, 'Updated notes')
})

test('Timeline shows bookmarked and ordinary entries without a Favorites tab', async t => {
  const data = fixture()
  data.events.push({id: 'saved', date: '2024-04-10', entryType: 'journal', entryTime: '08:30',
    area: 'Health', title: 'Saved memory', notes: 'Saved', bookmarked: true})
  const { select, get } = await screen(t, { data })
  assert.equal(select('.le-stream .le-filters'), null)
  get('.le-stream [data-do="read"][data-value="first"]')
  get('.le-stream [data-do="read"][data-value="saved"]')
  get('[data-do="marks"]')
})

test('timeline same-day order, local editing and disjoint changes', async (t) => {
  const data = fixture()
  data.tagCatalog = [{name: 'Evening', area: 'Health'}]
  for (const entryTime of ['08:30', '21:00']) {
    data.events.push({ id: entryTime, entryType: 'journal', entryTime, notes: 'Test ' + entryTime,
      title: 'Original title', area: 'Health', date: '2024-04-10', bookmarked: entryTime === '08:30' })
  }
  const { click, field, get, select, focus, server } = await screen(t, { data })
  const ids = () => Array.from(get('.le-stream').querySelectorAll('h3 button'), b => b.dataset.value)
  assert.deepEqual(ids(), ['21:00', '08:30', 'first'])
  assert.equal(get('.le-story .le-date .le-story-time').textContent, '9:00 PM')
  assert.doesNotMatch(get('.le-story .le-item').textContent, /9:00 PM/)
  await click('read', '21:00')
  assert.equal(get('.le-detail.le-prose .le-entry-text h2').textContent, 'Original title')
  // Add tag opens the draft editor. Back in direct text editing would save instead.
  await click('edit', '21:00')
  field('notes', 'Local edit')
  field('entryTags','Evening')
  field('entryTime', '07:00')
  await click('back')
  await click('back')
  assert.equal(server.revision, 7)
  server.data.events.at(-1).title = 'Remote title'
  server.revision++
  await focus()
  await click('edit', '21:00')
  assert.equal(get('[name="notes"]').value, 'Local edit')
  await click('save')
  assert.equal(select('#le-editor'), null)
  assert.equal(server.data.events.at(-1).title, 'Remote title')
  assert.equal(server.data.events.at(-1).notes, 'Local edit')
  assert.deepEqual(ids(), ['08:30', '21:00', 'first'])
})

test('browser lock hides open entries, rejects a bad code and resumes an unfinished draft', async t => {
  const { click, field, get, wait, server, focus } = await screen(t)
  await click('compose')
  field('notes', 'Draft before locking')
  server.shielded = true
  await focus()
  const panel = get('#life-locked')
  assert.ok(panel.open)
  assert.ok(panel.ownerDocument.documentElement.classList.contains('life-locked'))
  const unlock = code => {
    get('#life-locked input').value = code
    get('#life-locked button').click()
  }
  unlock('11111111')
  await wait(() => get('#life-locked [role=status]').textContent.includes('fresh'), 'failed unlock')
  assert.equal(panel.open, true)
  unlock('12345678')
  await wait(() => !panel.open, 'successful unlock')
  assert.equal(get('[name=notes]').value, 'Draft before locking')
  assert.equal(server.revision, 7)
})

test('lock settings and backup status never modify entry data', async t => {
  const { click, get, wait, server } = await screen(t)
  await click('sync')
  const delay = get('#le-delay')
  assert.equal(delay.value, '5')
  delay.value = '15'
  delay.dispatchEvent(new delay.ownerDocument.defaultView.Event('change', { bubbles: true }))
  await wait(() => !delay.disabled, 'lock settings')
  assert.equal(server.log.at(-1).body.minutes, 15)
  get('#le-backups').open = true
  await wait(() => get('#le-backups').textContent.includes('Backup overdue'), 'backup status')
  get('#le-lock').click()
  await wait(() => get('#life-locked').open && server.shielded, 'manual lock')
  assert.deepEqual(server.data, fixture())
})

for (const stale of [false, true]) {
  test('restore only reviewed entry fields ' + (stale ? 'rejecting stale review' : 'while preserving metadata'), async t => {
    const { click, get, wait, server } = await screen(t)
    server.versions = [{ revision: 4, event: { ...server.data.events[0], notes: 'original <b>text</b>', extra: 'old', bookmarked: true } }]
    await click('read', 'first')
    get('.le-entry-actions summary').click()
    await click('entryHistory', 'first')
    await wait(() => get('#le-history').querySelector('button'), 'entry history')
    get('.le-version summary').click()
    assert.match(get('.le-version').textContent, /original <b>text/)
    assert.equal(get('.le-version').querySelector('b'), null)
    get('.le-version button').click()
    assert.match(get('.le-version button').textContent, /Confirm restore of revision 4/)
    assert.equal(server.revision, 7)
    if (stale) server.beforePush = data => { data.events[0].notes = 'Saved elsewhere' }
    get('.le-version button').click()
    await wait(() => server.revision === 8, 'restore')
    const expected = fixture()
    expected.events[0].notes = stale ? 'Saved elsewhere' : 'original <b>text</b>'
    assert.deepEqual(server.data, expected)
  })
}

test('recent deletion and restoration preserve entry type and existing archive', async t => {
  const { click, get, server, wait, select } = await screen(t)
  await click('read', 'first')
  const requestDelete = async () => {
    get('.le-entry-actions summary').click()
    await click('askDelete', 'first')
    assert.ok(get('.le-delete-dialog').open)
    assert.equal(get('#le-delete-title').textContent, 'Delete “' + fixture().events[0].title + '”?')
    assert.equal(server.revision, 7)
  }
  await requestDelete()
  get('.le-delete-dialog button[autofocus]').click()
  assert.equal(select('.le-delete-dialog'), null)
  assert.deepEqual(server.data, fixture())
  await requestDelete()
  const confirm = get('.le-delete-dialog .le-delete')
  assert.equal(confirm.textContent, 'Delete entry')
  confirm.click()
  await wait(() => server.revision === 8, 'confirmed deletion')
  assert.equal(select('.le-delete-dialog'), null)
  assert.ok(server.data.events[0].archived)
  assert.ok(Date.parse(server.data.events[0].deletedAt))
  await click('sync')
  assert.match(get('.le-sync').textContent, /Recently deleted \(1\)/)
  assert.match(get('.le-sync').textContent, /Archived memories \(1\)/)
  await click('restore', 'first')
  assert.deepEqual(server.data.events[0], { ...fixture().events[0], archived: false, deletedAt: null })
})

test('missing privacy metadata is rejected and idle expiry shields a visible journal', async t => {
  const { get, wait } = await screen(t)
  const w = get('#le-journal').ownerDocument.defaultView
  assert.throws(() => w.LifePrivacy.validateRead({}), /Privacy/)
  w.LifePrivacy.accept({ minutes: 1, seconds: 0 })
  await wait(() => get('#life-locked').open, 'idle lock')
  assert.ok(w.LifePrivacy.check())
})

for (const choice of ['use-remote', 'cancel']) {
  test('a goal renamed during deletion stays visible with its synced title (' + choice + ')', async t => {
    const data = fixture()
    data.goals = {
      'goal-a': { title: 'Go outside', area: 'Health', status: 'Active', changed: '2024-04-10', history: [], linkedIds: ['first'] },
    }
    const { click, get, server, wait } = await screen(t, { data })
    await click('dashboard')
    await click('legacyTool',['vision','periods'])
    await click('askDeleteGoal', 'goal-a')
    assert.equal(get('#le-delete-title').textContent, 'Delete “Go outside”?')
    server.beforePush = remote => { remote.goals['goal-a'].title = 'Walk in the woods' }
    get('.le-delete-dialog .le-delete').click()
    await wait(() => get('#web-conflict').open, 'concurrent goal edit')
    assert.match(get('#web-field').textContent, /goal changed on another device/)
    assert.equal(get('#web-use-mine').hidden, true)
    assert.match(get('#web-remote').textContent, /Walk in the woods/)
    get('#web-' + choice).click()
    await wait(() => !get('#le-content').inert, 'goal conflict resolution')
    const card = get('[data-do=askDeleteGoal]').closest('.le-look')
    assert.equal(card.querySelector('h3').textContent, 'Walk in the woods')
    assert.deepEqual(server.log.filter(r => r.method === 'POST').map(r => r.status), [409])
    assert.equal(server.data.goals['goal-a'].title, 'Walk in the woods')
    assert.equal(server.data.deletedGoalIds, undefined)
    await click('askDeleteGoal', 'goal-a')
    assert.equal(get('#le-delete-title').textContent, 'Delete “Walk in the woods”?')
    get('.le-delete-dialog button[autofocus]').click()
    assert.equal(server.revision, 8)
  })
}

for (const phone of [false,true]) test('guided web reflection compares prior notes and saves one next step, phone='+phone, async t => {
  const { click, get, server, field } = await screen(t, { phone })
  await click('year')
  await click('legacyTool',['guide','Monthly'])
  const date = get('#le-anchor')
  date.value = '2024-04-15'
  date.dispatchEvent(new date.ownerDocument.defaultView.Event('change', {bubbles:true}))
  await click('compareReviews')
  assert.match(get('.le-history').textContent, /March 2024/)
  assert.match(get('.le-history').textContent, /初春/)
  assert.equal(server.revision, 7)
  await click('compareReviews')
  await click('begin','0')
  assert.equal(get('[data-question="0"]').getAttribute('aria-pressed'), 'true')
  assert.equal(get('[name=notes]').value, '')
  field('notes', 'More time outdoors')
  toggleTag(get,'Add “Reflection”','Reflection')
  finishPicker(get)
  field('action', 'Plan a trail walk')
  await click('save')
  assert.equal(server.revision, 8)
  assert.equal(server.data.events.at(-1).reviewPeriod.start, '2024-04-01')
  assert.equal(server.data.events.at(-1).area,'Life Vision')
  assert.equal(server.data.events.at(-1).entryTags,'Monthly Review, Reflection')
  assert.deepEqual(server.data.events.slice(0,-1), fixture().events)
  assert.equal(server.data.events.at(-1).action,'Plan a trail walk')
  assert.equal(get('#le-journal').querySelector('[data-do="follow"]'),null)
})

for (const phone of [false,true]) test('Life Balance web priorities preserve entries during a competing device save, phone='+phone, async t=>{
  const {click,get,server,wait} = await screen(t,{phone})
  await click('year')
  await click('balance')
  await click('balanceDays','90')
  assert.equal(get('[data-value="90"]').getAttribute('aria-pressed'),'true')
  await click('priorities')
  const goal = get('[data-goal="Health"]')
  goal.value = '100'
  goal.dispatchEvent(new goal.ownerDocument.defaultView.Event('input',{bubbles:true}))
  assert.equal(server.revision,7)
  server.beforePush = data => {data.balanceTargets = {Social:100}}
  await click('saveTargets')
  await wait(()=>get('#web-conflict').open,'priority conflict')
  assert.match(get('#web-field').textContent,/Life Balance priorities/)
  get(phone?'#web-use-remote':'#web-use-mine').click()
  await wait(()=>!!get('#le-content').querySelector('.le-ring'),'saved targets')
  assert.deepEqual(server.data.balanceTargets,phone?{Social:100}:{Health:100})
  assert.deepEqual(server.data.events,fixture().events)
})

for (const phone of [false,true]) test('Patterns web evidence and local dismissal, phone='+phone, async t => {
  const data = fixture()
  for (const n of [1,2,3]) data.events.push({
    id:'walk'+n, date:'2024-0'+n+'-05', title:'Trail walk', area:'Health',
    energy:'Energizing', mood:'Great', lesson:'Take a walk', archived:n===3
  })
  const {click,get,server} = await screen(t,{phone,data})
  await openTool(click, 'patterns')
  assert.doesNotMatch(get('.le-length').textContent,/Energizing|Mood|Energy/i)
  assert.match(get('.le-length').textContent,/Repeated lesson · 2 matches/)
  get('.le-block details summary').click()
  assert.equal(get('.le-block details').open,true)
  await click('patternHide')
  await click('patternToggle')
  await click('patternHide')
  await click('patternToggle')
  await click('read','walk2')
  assert.doesNotMatch(get('.le-length').textContent,/Energizing|Mood|Energy/i)
  assert.equal(server.revision,7)
})

for (const phone of [false,true]) test('Personal Commitments web save, completion and pause, phone='+phone, async t => {
  const data = fixture()
  for (const n of [1,2]) data.events.push({
    id:'trail'+n, date:'2024-0'+n+'-05', title:'Trail walk', area:'Health', energy:'Energizing', mood:'Great', lesson:'Take a walk'
  })
  const {click,get,server} = await screen(t,{phone,data})
  const events = JSON.stringify(server.data.events)
  await openTool(click, 'commitments')
  await click('planNew')
  await click('back')
  assert.equal(server.revision,7)
  await click('patterns')
  await click('patternPlan')
  assert.equal(get('#le-linked-count').textContent,'2')
  get('[name=title]').value = 'Walk outside'
  get('[name=target]').value = '2'
  await click('planSave')
  assert.equal(get('.le-plan-count strong').textContent,'0 / 2')
  await click('planLog')
  await click('planSave')
  assert.equal(get('.le-plan-count strong').textContent,'1 / 2')
  await click('planEdit')
  get('[name=status]').value = 'Paused'
  await click('planSave')
  const [record] = Object.values(server.data.commitments)
  assert.equal(record.plan.status,'Paused')
  assert.equal(record.plan.linkedIds.length,2)
  assert.equal(Object.keys(record.log).length,1)
  assert.equal(JSON.stringify(server.data.events),events)
})

for (const phone of [false,true]) test('Closed week keeps original goal and journal preview is opt-in '+phone, async t=>{
  const data = fixture()
  const plan = {title:'Walking',purpose:'',frequency:'Weekly',target:2,start:'2020-01-01',end:'',linkedIds:[],status:'Active'}
  data.commitments = {'plan-ab':{plan}}
  const {click,get,server} = await screen(t,{phone,data})
  const events = JSON.stringify(server.data.events)
  await openTool(click, 'commitments')
  await click('adjust')
  get('[name=q0]').value = 'Fresh air'
  get('[name=decision]').value = 'Increase'
  await click('planSave')
  assert.match(get('.le-error').textContent,/direction/)
  get('[name=target]').value = 3
  await click('planSave')
  const saved = server.data.commitments['plan-ab'].plan
  assert.equal(saved.target,3)
  assert.equal(saved.history[0].target,2)
  assert.match(Object.values(saved.reviews)[0].notes,/Target 2 · Actual 0/)
  await click('publishPlan')
  assert.match(get('[name=notes]').value,/Fresh air/)
  assert.equal(JSON.stringify(server.data.events),events)
})

for (const [decision,status] of Object.entries({Continue:'Active',Pause:'Paused',Complete:'Completed',Retire:'Abandoned',Reduce:'Active'}))
test('Monthly review '+decision+' keeps evidence and requires explicit journal save', async t=>{
  const data = fixture()
  data.tagCatalog = [{name:'Monthly review',area:'Health'}]
  const plan = {title:'Walking',purpose:'',frequency:'Daily',target:2,start:'2020-01-01',end:'',linkedIds:[],status:'Active'}
  const date = new Date()
  date.setDate(0)
  const day = new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,10)
  data.commitments = {'plan-ab':{plan,log:{'log-ab':{date:day,note:'At the lake'}}}}
  const {click,get,server} = await screen(t,{phone:true,data})
  const count = server.data.events.length
  await openTool(click, 'commitments')
  await click('adjust','plan-ab:Monthly:'+day.slice(0,8)+'01')
  get('[name=decision]').value = decision
  get('[name=target]').value = 1
  await click('planSave')
  const saved = server.data.commitments['plan-ab']
  assert.equal(saved.plan.status,status)
  assert.equal(saved.plan.target,decision==='Reduce'?1:2)
  assert.equal(saved.log['log-ab'].note,'At the lake')
  assert.ok(Object.values(saved.plan.reviews)[0].notes.includes('Target '+2*date.getDate()+' · Actual 1'))
  await click('publishPlan')
  assert.equal(server.data.events.length,count)
  toggleTag(get,'Monthly review','Monthly')
  finishPicker(get)
  assert.equal(server.data.events.length,count)
  await click('save')
  assert.equal(server.data.events.length,count+1)
  const reflection = server.data.events.at(-1)
  assert.equal(reflection.area,'Health')
  assert.equal(reflection.entryTags,'Monthly review')
  assert.equal(reflection.notes,Object.values(saved.plan.reviews)[0].notes)
})

for (const phone of [true, false]) test('Yearly Review opens from Dashboard without a Review tab, phone=' + phone, async t => {
  const { get, click, server } = await screen(t, { phone })
  assert.deepEqual(Array.from(get('#le-journal nav').querySelectorAll('button'),el=>el.dataset.do),['today','foundation','assessment','dashboard','reviews','timeline'])
  await click('dashboard')
  assert.equal(get('.lc-plan-group button[data-do=year]').textContent.trim(),'Yearly Review')
  await click('year')
  assert.equal(get('#le-journal[data-view="year"] nav [aria-current="page"]').dataset.do, 'dashboard')
  assert.ok(get('#le-heading select'))
  assert.equal(server.revision, 7)
})

for (const phone of [false,true]) test('Quarterly web review freezes Q4 and opens the plan in the next year, phone='+phone, async t=>{
  const {click,get,field,server} = await screen(t,{phone})
  await click('year')
  await click('legacyTool',['guide','Quarterly'])
  const jump = value=>{
    const date = get('#le-anchor')
    date.value=value
    date.dispatchEvent(new date.ownerDocument.defaultView.Event('change',{bubbles:true}))
  }
  jump('2024-12-31')
  assert.match(get('.le-quarter').textContent,/Q4 2024/)
  await click('begin','0')
  field('notes','Winter reflection')
  toggleTag(get,'Add “Reflection”','Reflection')
  finishPicker(get)
  field('priority1','Start a garden')
  field('milestones','Order seeds')
  await click('save')
  assert.equal(server.revision,8)
  const review=server.data.events.at(-1)
  assert.equal(review.reviewPeriod.end,'2024-12-31')
  assert.equal(review.area,'Life Vision')
  assert.equal(review.entryTags,'Quarterly Review, Reflection')
  assert.equal(review.quarterSnapshot.next,'Q1 2025')
  assert.equal(review.quarterSnapshot.plan.milestones,'Order seeds')
  assert.deepEqual(server.data.events.slice(0,-1),fixture().events)
  await click('year')
  await click('legacyTool',['guide','Quarterly'])
  jump('2025-01-01')
  assert.match(get('.le-quarter').textContent,/Start a garden/)
  assert.equal(server.revision,8)
})

for(const phone of [true,false]) test('Dashboard web navigation and deferral leave journal events intact '+phone,async t=>{
  const data=fixture()
  Object.assign(data.events[0],{action:'Book another walk',decision:'Try walking',reviewDate:'2020-01-01'})
  const {click,get,server}=await screen(t,{phone,data})
  await click('dashboard')
  assert.equal(get('#le-content').querySelectorAll('.lc-tool').length,3)
  assert.ok(get('nav [data-do=today]'))
  assert.equal(get('nav [data-do=dashboard]').textContent.trim(), 'Planning')
  assert.equal(get('nav [data-do=timeline]').textContent.trim(), 'Journal')
  await click('today')
  assert.equal(get('#le-journal[data-view="today"] #le-heading h1').textContent, 'Today')
  assert.doesNotMatch(get('#le-content').textContent,/Follow-ups|Book another walk/)
  await click('dashboard')
  assert.ok(get('#le-journal[data-view="dashboard"] .lc-directory'))
  assert.equal(server.revision,7)
  await click('legacyTool',['dashOpen','attention'])
  assert.doesNotMatch(get('.lc-page').textContent,/Book another walk|Follow-up Center/)
  assert.match(get('.lc-page').textContent,/Review overdue/)
  assert.equal(server.revision,7)
  await click('dashDefer','entry:first')
  assert.equal(server.revision,8)
  assert.match(get('.lc-page').textContent,/Deferred here 1/)
  assert.deepEqual(server.data.events,data.events)
})

for(const phone of [true,false]) test('Growth opens on the shared web journal and marks the original entry '+phone,async t=>{
  const data=fixture()
  data.events[0].lesson='Practice'
  const {click,get,server}=await screen(t,{phone,data})
  await openTool(click, 'growth')
  for(const k of ['balance','goals','plans','compare','lessons']){
    await click('growthOpen',k)
    assert.ok(get('.pg'))
    await click('back')
  }
  await click('growthOpen','timeline')
  await click('read','first')
  assert.equal(server.revision,7)
  await click('growthMark','first')
  assert.equal(server.data.events[0].growthMilestone,true)
  assert.equal(server.data.events.length,data.events.length)
})

for (const phone of [true, false]) test('Back follows banner visibility on person pages ' + phone, async t => {
  const { click, get, select } = await screen(t, { phone })
  await click('people')
  const cover = get('#le-cover')
  for (const hidden of [false, true]) {
    cover.style.display = hidden ? 'none' : 'flex'
    await click('person', 'Test person')
    const parent = hidden ? '.le-leading' : '#le-heading'
    assert.equal(get(parent + ' > [data-do=back]').textContent.trim(), 'Back')
    assert.equal(cover.ownerDocument.querySelectorAll('[data-do=back]').length, 1)
    await click('back')
    assert.ok(select('#le-journal[data-view=people]'))
    assert.ok(!select('#le-heading > [data-do=back]'))
  }
})

for(const phone of [true,false]) test('Daily planning and a single private reflection on web '+phone,async t=>{
  const {click,get,server,wait}=await screen(t,{phone})
  const size=server.data.events.length
  const now=new Date()
  const date=new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
  await click('today')
  const title=get('[name=title0]')
  title.value='Go outside'
  title.dispatchEvent(new title.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await click('fwOpen','fwEvening:'+date)
  assert.equal(get('#le-cover [data-do=back]').textContent.trim(),'Back')
  assert.equal(server.data.events.length,size)
  assert.equal(server.data.focus['day:'+date].items[0].title,'Go outside')
  const answer=get('#fw-form [name=answer0]')
  const tomorrow=get('#fw-form [name=answer5]')
  assert.equal(tomorrow.previousElementSibling.textContent,'🌱 What will I do differently tomorrow?')
  assert.doesNotMatch(answer.form.textContent,/Save to journal/)
  const enter=(el,value)=>{
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  enter(answer,'Visit the park')
  await wait(()=>server.data.events.length===size+1,'reflection autosave')
  assert.equal(get('#fw-form [name=answer0]'),answer)
  enter(get('[name=answer1]'),'Rain')
  enter(tomorrow,'Bring an umbrella')
  await click('back')
  assert.equal(server.data.events.length,size+1)
  const reflection=server.data.events.find(e=>e.id==='daily-'+date)
  assert.match(reflection.notes,/Visit the park/)
  assert.match(reflection.notes,/Rain/)
  assert.ok(reflection.notes.includes('What will I do differently tomorrow?\nBring an umbrella'))
  assert.doesNotMatch(reflection.notes,/Go outside/)
  await click('fwOpen','fwEvening:'+date)
  await click('read',reflection.id)
  assert.match(get('.le-detail details.pg-fold').textContent,/Go outside · Unfinished/)
})

function finishPicker(find) {
  const dialog = find('dialog.lp-browser[open]')
  dialog.querySelector('.lp-top button').click()
  assert.equal(dialog.open,false)
}

function toggleTag(find, name, term) {
  const doc = find('#le-editor').ownerDocument
  const button = doc.querySelector('[data-page=tags]') || find('.lp-browse')
  if (!doc.querySelector('dialog[aria-label="Select tags"][open]')) button.click()
  const dialog = find('dialog[aria-label="Select tags"][open]')
  const query = dialog.querySelector('input[type=search]')
  query.value = term
  query.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}))
  for (const group of dialog.querySelectorAll('.lp-chips')) {
    const labels = [...group.children].map(item => item.textContent)
    assert.deepEqual(labels, [...labels].sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase())))
  }
  const option = [...dialog.querySelectorAll('.lp-groups button')].find(item => item.textContent === name)
  assert.ok(option,name)
  const wasSelected = option.getAttribute('aria-pressed') === 'true'
  option.click()
  const selected = find('[name=entryTags]').value.split(', ').filter(Boolean)
  const tag = name.replace(/^Add “(.*)”$/, '$1')
  assert.equal(selected.includes(tag),!wasSelected)
  const chips = [...dialog.querySelectorAll('.lp-picked [aria-label^="Remove "]')]
    .map(chip => chip.getAttribute('aria-label').slice(7))
  assert.deepEqual(chips,selected.sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase())))
}

for (const phone of [false, true]) test('compact Add tag opens the journal editor, phone=' + phone, async t => {
  const data = fixture()
  data.events[0].entryType = 'journal'
  const { get, click } = await screen(t, { phone, data })
  const add = get('.le-cats .le-missing-tag[data-value="first"]')
  assert.equal(add.textContent, '+ Add tag')
  assert.ok(!add.classList.contains('le-hashtag'))
  await click('edit', 'first')
  assert.ok(get('[name=entryTags]'))
})

for (const phone of [false, true]) test('Web Untagged Review saves tags immediately on Done, phone=' + phone, async t => {
  const data = fixture()
  data.tagCatalog = [{name:'Exercise',area:'Health'}, {name:'Walk',parents:['Exercise'],area:'Health'}]
  const { get, click, server, wait } = await screen(t, {phone,data})
  await click('untagged')
  const row = get('.le-stream .le-story [data-do=urTags][data-value=first]').closest('article')
  assert.ok(row.querySelector('.le-date'))
  assert.match(row.querySelector('.le-note').textContent,/中文/)
  for (const cancel of [true,false]) {
    await click('urTags','first')
    const dialog = get('dialog.lp-browser[open]')
    const walk = [...dialog.querySelectorAll('.lp-groups button')].find(b=>b.textContent==='Walk')
    walk.click()
    dialog.querySelector(cancel ? '.lp-top button' : '.lp-top button:last-child').click()
    assert.ok(!row.ownerDocument.querySelector('[data-do=urPreview]'))
    if (cancel) assert.equal(server.data.events[0].entryTags,undefined)
  }
  await wait(()=>server.data.events[0].entryTags==='Walk','immediate review save')
  assert.ok(!row.ownerDocument.querySelector('[data-do=urTags][data-value=first]'))
  assert.equal(server.data.events[0].entryTags,'Walk')
  await click('tmUndo')
  await click('tmApply')
  assert.equal(server.data.events[0].entryTags,undefined)
})

for (const phone of [false, true]) test('compact review link includes earlier years, phone=' + phone, async t => {
  const data = fixture()
  data.events[2].entryType = 'journal'
  const { get, click } = await screen(t, { phone, data })
  assert.equal(get('.le-stream .le-tag-review[data-do="untagged"]').textContent, 'Untagged (3) · All years')
  await click('untagged')
  await click('urArea','Health')
  assert.equal(get('#le-review-area [aria-pressed="true"]').dataset.value,'Health')
  assert.equal(get('#le-review-area').ownerDocument.querySelectorAll('.le-missing-tag').length,2)
  await click('urArea','Social')
  assert.equal(get('.le-story .le-missing-tag[data-value="older"]').textContent, 'Open full editor')
  await click('edit', 'older')
  assert.ok(get('[name=entryTags]'))
})

for (const phone of [false, true]) test('web journal saves multiple saved tags with typed tags, phone=' + phone, async t => {
  const data = fixture()
  data.tagCatalog = [{name:'家庭',area:'Health'}]
  data.events[0].entryTags = 'Humor, Travel, 家庭, A, B, C, D, E'
  data.events[2].entryTags = 'Travel'
  const { get, field, click, server, wait } = await screen(t, { phone, data })
  assert.equal(get('.le-cats .le-tag.le-entry-tag[data-value="Humor"]').textContent, '#Humor')
  await click('compose')
  assert.equal(get('[name=notes]').hasAttribute('placeholder'), false)
  assert.equal(get('[name=notes]').value, '')
  field('title', 'Travel notes')
  field('notes', 'Family vacation')
  toggleTag(get,'Add “Custom”','Custom')
  toggleTag(get,'Humor','hum')
  toggleTag(get,'家庭','＃庭')
  toggleTag(get,'Travel','')
  finishPicker(get)
  await click('save')
  assert.equal(server.data.events.at(-1).entryTags, 'Custom, Humor, 家庭, Travel')
  await click('entryText')
  get('[data-page=tags]').click()
  assert.equal(get('[name=entryTags]').value, 'Custom, Humor, 家庭, Travel')
  toggleTag(get,'Travel','Travel')
  toggleTag(get,'Humor','Humor')
  finishPicker(get)
  await wait(() => server.revision === 9, 'updated tag selection')
  assert.equal(server.data.events.at(-1).entryTags, 'Custom, 家庭')
})

test('existing entry can add a saved tag without changing its type', async t => {
  const data = fixture()
  data.events[0].entryTags = 'Custom'
  data.events[2].entryTags = 'Travel'
  const {get,click,server} = await screen(t,{phone:false,data})
  await click('read','first')
  await click('entryText')
  assert.equal(get("textarea[name=notes]").rows, 10)
  toggleTag(get,'Travel','#rAV')
  finishPicker(get)
  await click('save')
  assert.equal(server.data.events[0].entryTags,'Custom, Travel')
  assert.equal(server.data.events[0].entryType,undefined)
})

for (const phone of [false, true]) test('Web Tag Manager separates parents, areas and counts, phone=' + phone, async t => {
  const data = fixture()
  Object.assign(data.events[0], {entryType:'journal', entryTags:'Reading'})
  data.tagCatalog = [{name:'Reading', area:'Intellectual', parents:['Learning Resources']}, {name:'Learning Resources'}]
  const {click, get} = await screen(t, {phone, data})
  await click('tagManager')
  assert.equal(get('#le-journal').hasAttribute('data-child'), false)
  assert.ok(get('.le-tools [data-do=people]'))
  assert.ok(get('.tm-browse [data-do=back]'))
  assert.equal(get('.tm-popular button').dataset.value,'Reading')
  assert.equal(get('.tm-popular button b').textContent,'1')
  assert.equal(get('.tm-browse [data-section="Intellectual"] [data-value="Reading"]').textContent,'Reading')
  await click('tmStart')
  {
    const row = get('.tm-item[data-value="Reading"]')
    assert.equal(row.querySelector('b').textContent, '#Reading')
    assert.ok(row.querySelector('small svg'))
    assert.match(row.querySelector('small').textContent, /Learning Resources/)
    assert.equal(row.querySelector('.tm-area').textContent, 'Intellectual')
    assert.equal(row.querySelector('strong').textContent.trim(), '1 ›')
    assert.equal(get('.tm-item[data-value="Learning Resources"]').querySelector('small'), null)
  }
})

for (const phone of [false, true]) test('Web Tag Manager previews, merges, undoes and renames, phone=' + phone, async t => {
  const data = fixture()
  Object.assign(data.events[0], {entryType:'journal', entryTags:'Walk, Fun'})
  Object.assign(data.events[1], {entryType:'journal', entryTags:'Fun'})
  const {click, get, server} = await screen(t, {phone, data})
  await click('tagManager')
  await click('tmSelect','Walk')
  await click('tmPick','Fun')
  assert.equal(server.data.events[0].entryTags,'Walk, Fun')
  await click('tmApply')
  assert.equal(server.data.events[0].entryTags,'Fun')
  await click('tmUndo')
  await click('tmApply')
  assert.equal(server.data.events[0].entryTags,'Walk, Fun')
  await click('tmSelect','Walk')
  const input = get('#tm-name')
  input.value = 'Hike'
  input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await click('tmPreview')
  await click('tmApply')
  assert.equal(server.data.events[0].entryTags,'Hike, Fun')
})

for (const phone of [true,false]) for (const journal of [true,false]) test('timeline uses Life Area order and alphabetizes tags and people, journal='+journal+' phone='+phone, async t => {
  const fields = {area:'Social',areas:['Social','Health','Family'],entryTags:'Work, apple, Garden',people:'Zoe, amy, Ben'}
  if (journal) Object.assign(fields,{entryType:'journal',entryTime:'09:30'})
  const data = fixture()
  Object.assign(data.events[0], fields)
  data.relationships={ben:{id:'ben',kind:'circle',person:'Ben',group:'Friends',additionalGroups:['Business partners'],date:'2026-01-01',history:[],refs:[]}}
  const {get:find,server} = await screen(t,{phone,data})
  const original = server.data.events[0]
  const card = find('.le-story [data-do="read"][data-value="first"]').closest('.le-story')
  const labels = selector => [...card.querySelectorAll(selector)].map(el => el.textContent)
  assert.deepEqual(labels('[data-do="area"]'),['Health','Social','Family'])
  assert.equal(original.area,'Social')
  assert.deepEqual([...original.areas],['Social','Health','Family'])
  assert.deepEqual(labels('.le-entry-tag'),['#apple','#Garden','#Work'])
  assert.deepEqual(labels('.le-person'),['amy','Ben','Zoe'])
  assert.equal(card.querySelectorAll('.le-person')[1].dataset.value,'Ben')
  assert.equal(server.data.relationships.ben.group,'Friends')
  assert.equal(original.entryTags, fields.entryTags)
  assert.equal(original.people, fields.people)
})

for (const phone of [true,false]) for (const journal of [true,false]) test('consistent Life Areas on create and edit, journal='+journal+' phone='+phone, async t => {
  const data = fixture()
  data.relationships={pat:{id:'pat',kind:'circle',person:'Pat',group:'Friends',additionalGroups:['Coach','Business partners'],date:'2026-01-01',history:[],refs:[]}}
  if (journal) data.tagCatalog = [
    {name:'Friends',area:'Social'}, {name:'Work',area:'Career'}, {name:'Walk',area:'Health'}
  ]
  const {get:find,field,click,server,select,wait} = await screen(t,{phone,data})
  const saved = () => server.data.events.at(-1)
  const pat = (term = 'Pat') => {
    const input = find('#le-person-query')
    showDetails(find, input)
    input.focus()
    input.value = term
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
    const option = find('#le-person-options [role=option]')
    assert.equal(option.lastElementChild.textContent,'Pat')
    return option
  }
  if (journal) await click('compose')
  else await recordEvent(click)
  const checkPersonChip = () => assert.equal(find('#le-person-tags > span > span').textContent,'Pat')
  pat().click()
  checkPersonChip()
  finishPicker(find)
  field('title','Area order')
  field('notes','Check the primary area')
  if (journal) {
    // Journals derive Life Areas from tags. Event memories still use the manual picker.
    assert.equal(select('#le-area-query'),null)
    toggleTag(find,'Friends','Friends')
    toggleTag(find,'Work','Work')
    toggleTag(find,'Work','Work') // Remove, then restore the second linked area.
    toggleTag(find,'Work','Work')
    finishPicker(find)
    const areas = selector => [...find(selector).querySelectorAll('[data-do=area]')].map(el => el.textContent)
    await click('save')
    assert.equal(saved().areasFromTags,true)
    assert.equal(saved().area,'Social')
    assert.deepEqual(saved().areas,['Social','Career'])
    assert.deepEqual(areas('.le-detail'),['Social','Career'])
    assert.equal(saved().people,'Pat')
    await click('entryText')
    assert.equal(select('#le-area-query'),null)
    checkPersonChip()
    toggleTag(find,'Work','Work')
    toggleTag(find,'Walk','Walk')
    finishPicker(find)
    await wait(()=>server.revision===9,'saved journal tags')
    assert.deepEqual(saved().areas,['Social','Health'])
    assert.equal(saved().area,'Social')
    assert.equal(saved().people,'Pat')
    assert.deepEqual(areas('.le-detail'),['Health','Social'])
    return
  }
  showDetails(find,find('#le-area-query'))
  const query = () => find('#le-area-query')
  assert.equal(query().labels[0].textContent, 'Life areas')
  assert.equal(query().hasAttribute('placeholder'), false)
  assert.equal(query().value, '')
  const choices = () => [...find('#le-area-options').children]
  const names = () => choices().map(option => option.lastElementChild.textContent)
  const search = term => {
    query().focus()
    query().value = term
    query().dispatchEvent(new (query().ownerDocument.defaultView.Event)('input',{bubbles:true}))
  }
  search('')
  const lifeAreaOrder = ['Health','Intellectual','Emotional','Spiritual','Character','Love','Parent','Social','Career','Financial','Quality of Life','Life Vision']
  assert.deepEqual(Array.from(query().ownerDocument.defaultView.LifeAssessment.areas, a => a.journal), lifeAreaOrder)
  const artwork = el => [el.getAttribute('style'), el.querySelector('svg').outerHTML]
  const chips = () => [...find('#le-area-tags').children]
  const checkOrder = selected => {
    for (const option of choices()) {
      assert.match(option.getAttribute('style'), /--dot:.*--tint:/)
      assert.ok(option.firstElementChild.querySelector('svg'))
    }
    assert.deepEqual(choices().filter(o => o.getAttribute('aria-checked') === 'true').map(artwork), chips().map(artwork))
    for (const chip of chips()) {
      assert.ok(chip.classList.contains('le-tag'))
      assert.match(chip.getAttribute('style'),/--dot:.*--tint:/)
      assert.ok(chip.querySelector('svg'))
    }
    assert.equal(find('#le-area-options').hidden,false)
    assert.deepEqual(names(),lifeAreaOrder)
    assert.deepEqual(choices().filter(o => o.getAttribute('aria-checked') === 'true').map(o => o.lastElementChild.textContent),selected)
    assert.deepEqual([...find('#le-area-tags').children].map(chip => chip.firstElementChild.textContent),selected)
  }
  checkOrder([])
  search('No such area')
  assert.deepEqual(names(),[])
  search('oCiA')
  assert.deepEqual(names(),['Social'])
  choices()[0].click()
  checkOrder(['Social'])
  await click('choose','Career')
  checkOrder(['Social','Career'])
  await click('choose','Career')
  checkOrder(['Social'])
  await click('choose','Career')
  const created = chips().map(artwork)
  await click('save')
  const badges = [...find('.le-detail').querySelectorAll('[data-do="area"]')]
  assert.deepEqual(badges.map(artwork),created)
  assert.equal(saved().area,'Social')
  assert.deepEqual([...saved().areas],['Social','Career'])
  assert.equal(saved().people,'Pat')
  await click('entryText')
  showDetails(find, find('#le-person-query'))
  checkPersonChip()
  assert.equal(pat('').getAttribute('aria-checked'),'true')
  find('#le-person-tags button[aria-label="Remove Pat"]').click()
  assert.equal(find('#le-person-tags').children.length,0)
  pat().click()
  checkPersonChip()
  finishPicker(find)
  showDetails(find,find('#le-area-query'))
  search('')
  checkOrder(['Social','Career'])
  assert.deepEqual(chips().map(artwork),created)
  find('#le-area-tags button[aria-label="Remove Career"]').click()
  search('')
  checkOrder(['Social'])
  search('heal')
  query().dispatchEvent(new (query().ownerDocument.defaultView.KeyboardEvent)('keydown',{key:'Enter',bubbles:true}))

  checkOrder(['Health','Social'])
  await click('save')
  assert.equal(saved().area,'Social')
  assert.deepEqual([...saved().areas],['Social','Health'])
  assert.equal(saved().people,'Pat')
})

for (const phone of [false,true]) test('Timeline Life Area filter artwork, phone='+phone, async t => {
  const data = fixture()
  Object.assign(data.events[0], {entryType:'journal', area:'Social', areas:['Social','Health'],
    entryTags:'Zoo, art', people:'Zoe, Adam'})
  const {click,get} = await screen(t,{phone,data})
  await click('search')
  await click('searchScope','Tag')
  await click('browseTags')
  const checkOrder = () => {
    const labels = action => [...get('.te article').querySelectorAll(`.te-meta [data-do="${action}"]`)].map(el=>el.textContent)
    assert.deepEqual(labels('entryTag'),['#art','#Zoo'])
    assert.deepEqual(labels('area'),['Health','Social'])
    assert.deepEqual(labels('person'),['Adam','Zoe'])
  }
  checkOrder()
  await click('teGroup','1')
  const badge = () => get('[data-do="tePick"][data-value="Social"] .le-tag')
  assert.ok(badge().style.getPropertyValue('--area-ink'))
  const initial = badge().outerHTML
  assert.ok(badge().querySelector('svg'))
  assert.match(initial,/--dot:.*--tint:/)
  const sameBadge = el => el.innerHTML === badge().innerHTML && el.style.cssText === badge().style.cssText
  assert.ok([...get('.te').querySelectorAll('.te-meta [data-do=area]')].some(sameBadge))
  await click('tePick','Social')
  assert.equal(badge().outerHTML,initial)
  checkOrder()
  assert.ok(sameBadge(get('.te-meta strong [data-do=area]')))
  assert.equal(get('[data-do="teRemove"] .le-tag').outerHTML,initial)
  await click('tePick','Social')
  assert.equal(badge().outerHTML,initial)
})

test('Timeline keeps matching memories without an On This Day card', async (t) => {
  const data = fixture()
  data.events = [data.events[0]]
  const now = new Date()
  data.events[0].date = [now.getFullYear() - 4, now.getMonth() + 1, now.getDate()]
    .map(n => String(n).padStart(2, '0')).join('-')
  const { get, select } = await screen(t, { data })
  // A newer monthly reflection can be the opening period. Visit the memory's month.
  const period = get('#le-period')
  period.value = data.events[0].date.slice(0, 7)
  period.dispatchEvent(new period.ownerDocument.defaultView.Event('change', { bubbles: true }))
  assert.equal(get('#le-period').value, data.events[0].date.slice(0, 7))
  assert.equal(select('.le-anniversary'), null)
  assert.doesNotMatch(get('#le-journal').textContent, /on this day/i)
  assert.match(get("#le-journal").textContent, /Walk/)
})

for (const phone of [false,true]) test('Tag Explorer limits tags to matching entries and preserves group ordering, phone='+phone, async t => {
  const data = fixture()
  const groups = [
    ['Art','Books','Music','Travel'],
    ['Health','Social','Career','Travel'],
    ['Amy','Ben','Lin','Zoe']
  ]
  data.events = groups[0].map((entryTags,i) => ({
    id:'journal-'+i, date:'2024-04-10', entryType:'journal', entryTags,
    area:groups[1][i], people:groups[2][i], title:entryTags
  }))
  const {click,get} = await screen(t,{phone,data})
  await click('search')
  await click('searchScope','Tag')
  await click('browseTags')
  const names = () => [...get('.te-list').children].map(el=>el.dataset.name.replace(/^#/, ''))
  const pick = name => click('tePick',[...get('.te-list').children].find(el=>el.dataset.name.replace(/^#/, '')===name).dataset.value)
  for (const [i,group] of groups.entries()) {
    if (i) await click('teGroup',String(i))
    const [a,b,c,d] = group
    assert.deepEqual(names(),group)
    await pick(d)
    await pick(b)
    assert.deepEqual(names(),i<2?group:[b,d,a,c])
    const chips = () => [...get('.te-summary').querySelectorAll('[data-do="teRemove"]')]
      .filter(el=>JSON.parse(el.dataset.value)[0]===i)
    const labels = () => chips().map(el=>el.getAttribute('aria-label').replace(/^Remove #?/, ''))
    assert.deepEqual(labels(),[b,d])
    chips()[0].click()
    assert.deepEqual(labels(),[d])
    assert.equal(get('.te-head strong').textContent,'1 entry')
    assert.deepEqual(names(),i<2?group:[d,a,b,c])
  }
  await click('teGroup','0')
  assert.deepEqual(names(),['Travel'])
  await pick('Travel')
  assert.deepEqual(names(),['Travel'])
  await click('teReset')
  await click('teGroup','1')
  await pick('Health')
  await click('teGroup','0')
  assert.deepEqual(names(),['Art'])
  get('.te-summary [data-do=teRemove]').click()
  assert.deepEqual(names(),groups[0])
})

for(const phone of [false,true]) test('Relationship chips sorting and removal '+phone,async t=>{
 const data=fixture()
 Object.assign(data.events[0],{entryType:'journal',people:'Pat'})
 data.relationships={pat:{id:'pat',kind:'circle',person:'Pat',group:'Friends',additionalGroups:['Business partners'],date:'2026-01-01',history:[],refs:[]}}
 const {click,get}=await screen(t,{phone,data})
 await click('search')
  await click('searchScope','Tag')
  await click('browseTags')
 await click('teGroup','3')
 await click('tePick','friend')
 await click('tePick','business partner')
 assert.equal(get('.te article .te-meta [data-do=person]').textContent,'Pat')
 const chips=()=>[...get('.te-summary').querySelectorAll('[data-do=teRemove]')]
 const labels=()=>chips().map(el=>el.getAttribute('aria-label'))
 assert.deepEqual(labels(),['Remove Business partner','Remove Friend'])
 chips()[0].click()
 assert.deepEqual(labels(),['Remove Friend'])
})

test('memory exclusions work alone, with bookmarks and across scopes without changing entries', async t => {
  const data = fixture()
  data.events[0].bookmarked = data.events[2].bookmarked = true
  const {get, click, server} = await screen(t, {data})
  await click('search', '')
  const query = () => get('#le-query')
  const w = query().ownerDocument.defaultView
  const type = text => {
    const input = query()
    input.value = text
    input.dispatchEvent(new w.Event('input', {bubbles:true}))
  }
  const enter = isComposing => query().dispatchEvent(new w.KeyboardEvent('keydown', {key:'Enter', bubbles:true, isComposing}))
  const count = n => assert.match(get('#le-found').textContent, new RegExp('^' + n + ' memor'))
  for (const term of ['中文', '#中文', '  ＃中文']) {
    type(term)
    count(1)
  }
  type('')
  await click('searchMode', 'exclude')
  type('#中文')
  count(2)
  enter(true)
  assert.equal(query().value, '#中文')
  enter(false)
  assert.equal(query().value, '')
  get('#le-only').click()
  count(1)
  await click('searchScope', 'Content')
  type('DINNER')
  count(0)
  await click('addExclusion')
  await click('removeExclusion', '0')
  count(1)
  assert.match(get('#le-found').textContent, /Walk/)
  get('#le-only').click()
  await click('searchScope', 'Content')
  type('walk')
  count(0)
  await click('clearFilters')
  count(3)
  await click('searchMode', 'exclude')
  await click('searchScope', 'Year')
  type('2024')
  await click('searchMode', 'include')
  count(2)
  await click('back')
  await click('search', '')
  count(3)
  assert.equal(get('#le-filters').childElementCount, 0)
  assert.ok(server.log.every(request => request.method === 'GET'))
})

test('memory search combines exact metadata, year and independent text filters', async t => {
  const data = fixture()
  data.events[0].entryTags = 'Birthday, Outdoors'
  data.events[2].people = 'Test person Jr'
  data.events[2].notes = 'Test person'
  const {get, click} = await screen(t, {data, phone: true})
  await click('search', '')
  const type = text => {
    const input = get('#le-query')
    input.value = text
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input', {bubbles:true}))
  }
  const count = n => assert.match(get('#le-found').textContent, new RegExp('^' + n + ' memor'))
  await click('searchScope', 'Person')
  type('test')
  count(2)
  await click('searchExact', 'Test person')
  count(1)
  await click('searchScope', 'Tag')
  type('#birth')
  await click('searchExact', 'Birthday')
  await click('searchScope', 'Year')
  type('2021')
  count(0)
  type('2024')
  count(1)
  await click('clearFilters')
  await click('searchScope', 'Content')
  type('Test person')
  count(1)
  assert.match(get('#le-found').textContent, /Dinner together/)
  await click('removeFilter', 'Content')
  get('#le-only').click()
  count(0)
})

for (const phone of [false, true]) test('Web tag catalog previews area changes and restores mappings on undo, phone=' + phone, async t => {
  const data = fixture()
  Object.assign(data.events[0], {entryType:'journal', entryTags:'Walk'})
  const {click, get, server} = await screen(t, {phone, data})
  const input = (id, value) => {
    const el = get('#tm-' + id)
    el.value = value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input', {bubbles:true}))
  }
  await click('tagManager')
  await click('tmAdd')
  input('name', 'Trail')
  await click('tmChooseArea', 'Social')
  assert.equal(get('#tm-area [data-value="Social"]').getAttribute('aria-pressed'),'true')
  await click('tmSave')
  assert.equal(server.data.tagCatalog, undefined)
  await click('tmApply')
  assert.deepEqual(server.data.tagCatalog, [{name:'Trail', area:'Social'}])
  await click('tmSelect', 'Walk')
  await click('tmChooseArea', 'Career')
  assert.equal(get('#tm-area [data-value="Career"]').getAttribute('aria-pressed'),'true')
  await click('tmSave')
  await click('tmApply')
  assert.equal(server.data.tagCatalog[1].area, 'Career')
  assert.deepEqual(server.data.events[0].areas, ['Health','Social'])
  await click('tmSelect', 'Walk')
  await click('tmPick', 'Trail')
  await click('tmApply')
  assert.equal(server.data.events[0].entryTags, 'Trail')
  await click('tmUndo')
  await click('tmApply')
  assert.equal(server.data.tagCatalog[1].area, 'Career')
  assert.equal(server.data.events[0].entryTags, 'Walk')
})

for (const phone of [true, false]) test('Journal omits Mood and Energy controls, phone=' + phone, async t => {
  const { click, get } = await screen(t, { phone })
  await click('compose')
  const doc = get('#le-editor').ownerDocument
  assert.equal(doc.querySelector('[data-page=mood], [name=mood], [name=energy], .le-rating'), null)
  assert.ok(doc.querySelector('[data-page=more]'))
})

for (const phone of [false,true]) test('Timeline selection formats only the active journal and saves explicitly phone='+phone, async t => {
  const data = fixture()
  Object.assign(data.events[0], {entryType:'journal',entryTags:'Walk',entryTime:'09:30'})
  const {get,select,server,wait} = await screen(t,{phone,data})
  const box = get('[data-timeline-body="first"]')
  const doc = box.ownerDocument, w = doc.defaultView
  assert.equal(select('[data-timeline-body="older"]'),null)
  box.focus()
  const menu = get('[data-web-format]')
  assert.ok(menu.hidden)
  assert.deepEqual([...menu.children].map(b=>b.textContent),['Heading','Bulleted List','Numbered List','Paragraph Break'])
  const range = doc.createRange()
  range.selectNodeContents(box.firstChild)
  range.getBoundingClientRect = () => ({left:40,top:220,bottom:242})
  doc.getSelection().removeAllRanges()
  doc.getSelection().addRange(range)
  doc.dispatchEvent(new w.Event('selectionchange'))
  assert.equal(menu.hidden,false)
  const calls=[]
  doc.execCommand = command => { calls.push(command); return true }
  for (const button of menu.children) {
    doc.dispatchEvent(new w.Event('selectionchange'))
    button.click()
  }
  assert.deepEqual(calls,['formatBlock','insertUnorderedList','insertOrderedList','insertParagraph'])
  assert.ok(menu.hidden)
  box.firstChild.textContent='Updated'
  box.dispatchEvent(new w.Event('input',{bubbles:true}))
  assert.equal(server.revision,7)
  assert.equal(get('#web-save-text').hidden,false)
  get('#web-save-text').click()
  await wait(()=>!select('#web-save-text'),'saved Timeline text')
  assert.equal(server.revision,8)
  assert.equal(server.data.events[0].notes,'Updated\nTesting')
  assert.deepEqual(server.data.events[0].extra,{keep:['原文',42]})
  assert.equal(select('[data-web-format]'),null)
})

for (const phone of [false,true]) test('Retired ratings stay out of Insights and well-being, phone='+phone, async t => {
  const data=fixture()
  Object.assign(data.events[0],{energy:'Draining',mood:'Great'})
  const {click,get,server}=await screen(t,{phone,data})
  await openTool(click, 'insights')
  assert.match(get('.le-dashboard').textContent,/Most frequent lessons/)
  assert.doesNotMatch(get('.le-dashboard').textContent,/mood|energy|draining/i)
  await click('year')
  await click('balance')
  assert.doesNotMatch(get('.le-balance').textContent,/mood|energy|draining/i)
  await click('wbWellbeing')
  await click('wbDaily')
  const form=get('#wb-fields')
  assert.doesNotMatch(form.textContent,/mood|energy|draining/i)
  assert.deepEqual([...form.querySelectorAll('select')].map(x=>x.name),['answer2','answer3','answer4','answer5'])
  assert.equal(server.revision,7)
})

for (const phone of [false,true]) test('Search nests children in one Tag scope, phone='+phone, async t => {
  const data = fixture()
  data.tagCatalog = [{name:'Fitness'}, {name:'Running', parents:['Fitness']}]
  Object.assign(data.events[0], {entryType:'journal', entryTags:'Running'})
  const {click,get} = await screen(t,{phone,data})
  await click('search')
  const scopes = [...get('#le-journal').querySelectorAll('[data-do="searchScope"]')]
  assert.deepEqual(scopes.filter(b => b.textContent.includes('Tag')).map(b => b.textContent), ['Tag'])
  await click('searchScope','Tag')
  const child = get('#le-suggestions li li button[data-value="Running"]')
  assert.equal(child.closest('ul').parentElement.firstElementChild.textContent,'Fitness')
  await click('searchExact','Fitness')
  assert.match(get('#le-found').textContent, /^1 memory/)
  await click('searchExact','Running')
  assert.match(get('#le-found').textContent, /^1 memory/)
})

test('Life Vision keeps a 36-month draft on conflict and accepts the synced statement when chosen', async t => {
  const data = fixture()
  const original = structuredClone(data)
  const { click, get, server, wait } = await screen(t, { data })
  await click('dashboard')
  await click('vision', 'statement')
  await click('goalEdit','vision36')
  get('[name=title]').value = '  '
  await click('goalSave')
  assert.match(get('.le-error').textContent,/vision/)
  get('[name=title]').value = 'Create'
  get('[name=targetMonth]').value = ''
  await click('goalSave')
  assert.match(get('.le-error').textContent,/month/)
  assert.equal(server.log.filter(r => r.method === 'POST').length,0)
  get('[name=targetMonth]').value = '2030-01'
  const synced = {title:'Travel',targetMonth:'2030-05',changed:'2027-05-10',history:[]}
  server.beforePush = remote => { remote.vision36 = synced }
  await click('goalSave')
  await wait(() => get('#web-conflict').open, 'vision conflict')
  assert.match(get('#web-field').textContent,/36-month vision/)
  get('#web-cancel').click()
  await wait(() => !get('#le-content').inert, 'keep editing')
  assert.equal(get('[name=title]').value,'Create')
  await click('goalSave')
  await wait(() => get('#web-conflict').open, 'second vision conflict')
  get('#web-use-remote').click()
  await wait(() => !get('#le-content').inert, 'resolve vision')
  assert.match(get('.lc-life-vision').textContent,/May 2030.*Travel/s)
  assert.deepEqual(server.data,{...original,vision36:synced})
})

test('Desktop planning pages retain Compass navigation and writing preserves a draft across tabs', async t => {
  const {click, get, field, wait} = await screen(t)
  await click('dashboard')
  await click('twelveWeekPlan')
  assert.equal(get('.le-top nav [aria-current]').dataset.do, 'dashboard')
  for (const action of ['areas','people','sync','compose','search'])
    assert.ok(get('.le-top .le-tools [data-do="'+action+'"]'))
  await click('back')
  assert.equal(get('#le-journal').dataset.view, 'dashboard')
  await click('compose')
  field('title', 'Navigation draft')
  await click('reviews')
  await wait(() => get('#le-journal').dataset.view === 'reviews', 'Review tab')
  await click('compose')
  assert.equal(get('#le-editor [name=title]').value, 'Navigation draft')
})
for(const phone of [true,false]) test('Six primary tabs '+phone,async t=>{
  const {select,click}=await screen(t,{phone,landing:true})
  const root=select('#le-journal')
  const current=()=>select('nav [aria-current=page]').dataset.do
  const tools=()=>Array.from(root.querySelectorAll('.lc-tool'),x=>x.dataset.do)
  assert.equal(root.dataset.view,'today')
  assert.deepEqual(Array.from(root.querySelectorAll('nav button'),x=>x.textContent.trim()),
    ['Today','Foundation','Assessment','Planning','Review','Journal'])
  for(const tab of ['foundation','assessment','dashboard','reviews','timeline','today']){
    await click(tab)
    assert.equal(current(),tab)
    assert.equal(root.hasAttribute('data-child'),false)
    if(tab==='foundation') assert.deepEqual(tools(),['vision','values','values','lifeWeeks','drHome'])
    if(tab==='assessment') assert.ok(select('#lc-compass').children.length)
    if(tab==='dashboard') assert.deepEqual(tools(),['yearCalendar','twelveWeekPlan','weeklyScore'])
    if(tab==='reviews') assert.deepEqual(tools(),['fwOpen','weeklyReview','finalReview','year'])
  }
})
