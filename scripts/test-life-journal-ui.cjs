// Run with Node 20+ and jsdom 26 on NODE_PATH:
// node --test scripts/test-life-journal-ui.cjs
// No HTTP server or user data. The page runs in jsdom against a fake in-memory journal.
'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const vm = require('node:vm')
const { JSDOM, VirtualConsole } = require('jsdom')

const source = (file) => readFileSync(resolve(__dirname, '..', file), 'utf8')
const html = source('life-events-table.html')
const mergeApp = source('assets/life-merge.js')
const peopleApp = source('assets/life-people.js')
const app = source('assets/life-journal-web.js')
const requestId = 'ab'.repeat(12)
const mobile = {
  id: 'phone-1', date: '2026-05-10', area: 'Social', areas: ['Social', 'Health'],
  sourceColumn: '城市漫步 & 茶', title: 'Afternoon walk', notes: '公园散步\n下雨了 ☔️',
  people: 'Alex, Casey', bookmarked: true, exactDate: true,
  futureField: { history: ['α', '原文'] },
}
const imported = {
  id: 'sheet-import-1', date: '2025-12-31', area: 'Social', sourceColumn: '聚会',
  title: 'Dinner', notes: '  Dinner\n一起喝茶  ', tags: 'test, imported',
  impact: 1, importance: 4, energy: 'Energizing', pattern: 'Watch',
}

function fixture() {
  return structuredClone({
    events: [
      mobile, imported,
      { ...imported, id: 'sheet-import-2', notes: 'deleted note' },
      { ...imported, id: 'hidden', sourceColumn: 'Quiet', notes: 'hidden note' },
      { ...imported, id: 'archived', archived: true, notes: 'archived note' },
      { ...imported, id: 'legacy-hidden', area: 'Parent', sourceColumn: '视频', notes: 'hidden parent' },
    ],
    reflections: { 2025: 'Original thought', '2026-05': '五月小记' },
    deletedImportIds: ['sheet-import-2'],
    hiddenTopicRows: { Social: ['Quiet'] },
    topicOrderByArea: { Social: ['聚会', 'Quiet'] },
    futureMetadata: { keep: ['未知', 1, false] },
  })
}

function openPage(t, { locked = false, data = fixture(), directory = {} } = {}) {
  const errors = []
  const virtualConsole = new VirtualConsole().on('jsdomError', (error) => errors.push(error))
  const dom = new JSDOM(html, {
    url: 'https://example.test/life-events-table.html',
    runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole,
  })
  const { window } = dom
  const { document } = window
  t.after(() => {
    window.close()
    assert.deepEqual(errors, [])
  })
  window.scrollTo = window.HTMLElement.prototype.scrollIntoView = () => {}
  window.ResizeObserver = class { observe() {} }
  Object.defineProperty(window, 'localStorage', {
    get() {
      errors.push(new Error('Life Events must not use localStorage'))
      throw errors.at(-1)
    },
  })

  const server = { revision: 7, data, requests: [], locked }
  window.confirm = () => true
  const snapshot = () => ({ revision: server.revision, data: server.data })
  window.fetch = async (url, init = {}) => {
    try {
      const method = init.method || 'GET'
      const headers = new Headers(init.headers)
      const mode = headers.get('X-Life-Journal')
      const body = init.body ? JSON.parse(init.body) : null
      assert.equal(new URL(url, window.location.href).href, 'https://example.test/api/life-journal')
      assert.equal(init.credentials, 'same-origin')
      assert.equal(init.cache, 'no-store')
      assert.equal(init.redirect, 'error')
      const respond = (status, value) => {
        server.requests.push({ method, mode, status, body })
        return Response.json(value, { status })
      }
      assert.equal(headers.has('Authorization'), false)
      if (mode === 'pair') {
        assert.equal(method, 'POST')
        assert.match(headers.get('Content-Type'), /^application\/json/)
        assert.deepEqual(body, {})
        return respond(200, { requestId })
      }
      assert.equal(mode, 'web')
      if (server.locked) return respond(401, { error: 'device_required' })
      if (method === 'GET') return respond(200, {
        privacy: { minutes: 5, seconds: 300 },
        ...snapshot(),
        directory: { known: ['Casey', 'Alex'], aliases: { Al: 'Alex' }, topics: [['Social', '聚会']], ...directory },
      })
      assert.equal(method, 'POST')
      assert.match(headers.get('Content-Type'), /^application\/json/)
      assert.deepEqual(Object.keys(body).sort(), ['data', 'revision'])
      if (body.revision !== server.revision) return respond(409, snapshot())
      server.data = body.data
      server.revision++
      return respond(200, snapshot())
    } catch (error) {
      errors.push(error)
      throw error
    }
  }

  const find = (selector) => document.querySelector(selector)
  const get = (selector) => {
    const element = find(selector)
    assert.ok(element, 'Missing control ' + selector)
    return element
  }
  const click = (selector) => get(selector).click()
  const fill = (selector, value) => {
    const element = get(selector)
    element.value = value
    for (const name of ['input', 'change']) element.dispatchEvent(new window.Event(name, { bubbles: true }))
  }
  const wait = async (predicate, description) => {
    const start = Date.now()
    while (!predicate()) {
      if (errors.length) throw errors[0]
      if (Date.now() - start > 2500) {
        assert.fail('Timed out waiting for ' + description + ' (' + get('#journalStatus').textContent + ')')
      }
      await new Promise((done) => setTimeout(done, 10))
    }
  }
  const showSocial = async () => {
    const tab = '[data-area-tab="Social"]'
    await wait(() => find(tab) && get('#journalGate').hidden, 'authorized timeline')
    click(tab)
  }
  const edit = (id) => {
    click('[data-entry="' + id + '"]')
    click('#entryMenu [data-edit]')
    assert.equal(get('#eventId').value, id)
  }
  const save = () => click('#eventForm [type="submit"]')
  assert.ok(find('link[rel="stylesheet"][href^="assets/life-people.css"]'))
  assert.ok(find('script[src^="assets/life-merge.js"] + script[src^="assets/life-people.js"]'))
  assert.ok(find('script[src^="assets/life-people.js"] + script[src^="assets/life-journal-web.js"]'))
  vm.runInContext(source('assets/life-privacy.js'), dom.getInternalVMContext(), { filename: 'assets/life-privacy.js' })
  vm.runInContext(mergeApp, dom.getInternalVMContext(), { filename: 'assets/life-merge.js' })
  vm.runInContext(peopleApp, dom.getInternalVMContext(), { filename: 'assets/life-people.js' })
  vm.runInContext(app, dom.getInternalVMContext(), { filename: 'assets/life-journal-web.js' })
  return { window, server, find, get, click, fill, wait, showSocial, edit, save }
}

test('an unpaired browser starts locked, and requesting access does not unlock it', async (t) => {
  const { server, find, get, click, wait } = openPage(t, { locked: true })
  await wait(() => !get('#journalPair').hidden && !get('#journalGate').hidden, 'access gate')
  assert.equal(server.requests[0].status, 401)
  assert.equal(get('#journalPage').hidden, true)
  assert.equal(find('[data-entry]'), null)
  click('#journalPair')
  await wait(() => get('#journalRequest').textContent.includes(requestId), 'pairing request ID')
  assert.equal(server.requests.filter((x) => x.mode === 'pair').length, 1)
  assert.equal(get('#journalGate').hidden, false)
  assert.equal(find('[data-entry]'), null)
  assert.equal(server.revision, 7)
  server.locked = false
  click('#journalRetry')
  await wait(() => get('#journalGate').hidden, 'browser approval')
  assert.equal(get('#journalRequest').textContent, '')
  assert.equal(get('#journalPage').hidden, false)
  assert.ok(find('[data-entry]'))
  server.locked = true
  click('#journalSyncNow')
  await wait(() => !get('#journalGate').hidden, 'revocation')
  assert.equal(get('#journalPage').hidden, true)
})

test('mobile notes and topics open in the editor without exposing archived or hidden entries', async (t) => {
  const { server, get, click, showSocial, edit, fill, save, wait } = openPage(t)
  await showSocial()
  assert.equal(server.requests[0].method, 'GET')
  const list = get('#eventList')
  assert.deepEqual(Array.from(list.querySelectorAll('[data-entry]'), (e) => e.dataset.entry).sort(),
    [mobile.id, imported.id].sort())
  assert.match(list.textContent, /城市漫步 & 茶/)
  assert.match(list.textContent, /公园散步/)
  assert.match(list.textContent, /下雨了 ☔️/)
  assert.doesNotMatch(list.textContent, /hidden note|archived note|deleted note/)
  click('[data-area-tab="Health"]')
  assert.match(list.textContent, /公园散步/)
  assert.doesNotMatch(list.textContent, /一起喝茶/)
  edit(mobile.id)
  assert.equal(get('#eventSourceColumn').value, mobile.sourceColumn)
  assert.equal(get('#eventNotes').value, mobile.notes)
  assert.equal(get('#eventBookmarked').checked, true)
  assert.equal(get('#eventOtherAreas [value="Health"]').checked, true)
  const notes = '沿河散步\n• 带了茶 🍵\n• <b>小雨</b>'
  fill('#eventNotes', notes)
  save()
  await wait(() => server.revision === 8, 'edited note')
  const updated = server.data.events.find((x) => x.id === mobile.id)
  assert.equal(updated.notes, notes)
  for (const key of ['sourceColumn', 'areas', 'bookmarked', 'exactDate', 'people', 'futureField']) {
    assert.deepEqual(updated[key], mobile[key], key)
  }
  const { events, ...metadata } = fixture()
  const { events: after, ...newMetadata } = server.data
  assert.deepEqual(newMetadata, metadata)
  assert.deepEqual(after.filter((x) => x.id !== mobile.id), events.slice(1))
  assert.equal(after.length, events.length)
})

test('People filter still uses checkboxes and editing notes preserves original aliases', async (t) => {
  const data = fixture()
  const original = 'Al， Casey'
  data.events[0].people = original
  const { server, find, get, click, showSocial, edit, fill, save, wait } = openPage(t, { data })
  await showSocial()
  click('#filterPeopleButton')
  assert.equal(get('#filterPeopleMenu').hidden, false)
  click('#filterPeople input[value="Alex"]')
  assert.equal(get('#filterPeople input[value="all"]').checked, false)
  assert.ok(find('[data-entry="' + mobile.id + '"]'))
  assert.equal(find('[data-entry="' + imported.id + '"]'), null)
  click('#filterPeople input[value="all"]')
  assert.ok(find('[data-entry="' + imported.id + '"]'))
  edit(mobile.id)
  fill('#eventNotes', 'Edited')
  save()
  await wait(() => server.revision === 8, 'note saved')
  assert.equal(server.data.events.find((entry) => entry.id === mobile.id).people, original)
})

test('explicit merges override legacy spellings, pinyin and display order in the table, filters and editor', async (t) => {
  const data = fixture()
  data.peopleAliases = [['Alex', 'Al'], ['Alexandra', 'Al']]
  data.events[0].people = 'Alex, Al, Casey'
  data.events[1].people = 'Al'
  const directory = {
    known: ['Alex', 'Alexandra', 'Casey'],
    names: { Alex: 'Legacy', Al: 'Legacy' },
    pinyin: { 乐: 'Al' },
    order: { Casey: 1 },
  }
  const { server, get, find, click, showSocial, edit, fill, save, wait } = openPage(t, { data, directory })
  await showSocial()
  const link = get('#reviewTools a[href="life-events.html#merge-people"]')
  assert.equal(link.textContent, 'Merge people')
  assert.equal(link.closest('[hidden]'), null)
  assert.equal(get('[data-entry="phone-1"]').closest('.cell-entry').querySelector('.cell-meta').textContent,
    'Al, Casey')
  assert.deepEqual(Array.from(get('#peopleSignals').querySelectorAll('.rank-row'), (row) =>
    [row.querySelector('.rank-name').textContent, row.querySelector('.rank-score').textContent]),
    [['Al', '2'], ['Casey', '1']])
  assert.deepEqual(Array.from(get('#filterPeople').querySelectorAll('input'), (box) => box.value),
    ['all', 'Al', 'Casey'])
  click('#filterPeople input[value="Al"]')
  assert.equal(get('#eventList').querySelectorAll('[data-entry]').length, 2)
  edit(mobile.id)
  assert.ok(find('#le-person-tags [aria-label="Remove Al"]'))
  assert.equal(find('#le-person-tags [aria-label="Remove Alex"]'), null)
  fill('#eventTitle', 'Revised walk')
  save()
  await wait(() => server.revision === 8 && get('#eventWorkspace').hidden, 'saved title')
  assert.equal(server.data.events[0].people, 'Alex, Al, Casey')
  click('#newEventBtn')
  get('#le-person-query').focus()
  assert.doesNotMatch(get('#le-person-options').textContent, /Alex|Legacy|乐/)
  fill('#le-person-query', 'Alexandra')
  click('#le-person-options [role="option"]')
  assert.ok(find('#le-person-tags [aria-label="Remove Al"]'))
})

test('the editor removes tags, blocks unconfirmed text and adds a new name with Enter', async (t) => {
  const { window, server, get, click, showSocial, edit, fill, save, wait } = openPage(t)
  await showSocial()
  edit(mobile.id)
  click('#le-person-tags [aria-label="Remove Alex"]')
  const query = get('#le-person-query')
  fill('#le-person-query', 'Jordan')
  save()
  assert.equal(server.requests.filter((x) => x.method === 'POST').length, 0)
  assert.equal(window.document.activeElement, query)
  query.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  assert.ok(get('#le-person-tags [aria-label="Remove Jordan"]'))
  assert.equal(query.value, '')
  assert.equal(server.requests.filter((x) => x.method === 'POST').length, 0)
  save()
  await wait(() => server.revision === 8, 'people edited')
  const expected = fixture()
  expected.events[0].people = 'Casey, Jordan'
  assert.deepEqual(server.data, expected)
})

test('Archive preserves the entire imported record, with no deletion marker', async (t) => {
  const { window, server, get, find, click, showSocial, wait } = openPage(t)
  await showSocial()
  let confirmations = 0
  window.confirm = () => ++confirmations === 2
  click('[data-entry="' + imported.id + '"]')
  assert.match(get('#entryMenu [data-delete]').textContent, /archive/i)
  click('#entryMenu [data-delete]')
  assert.equal(confirmations, 1)
  assert.equal(server.requests.filter((x) => x.method === 'POST').length, 0)
  click('[data-entry="' + imported.id + '"]')
  click('#entryMenu [data-delete]')
  await wait(() => server.revision === 8, 'archived record')
  const expected = fixture()
  expected.events.find((x) => x.id === imported.id).archived = true
  assert.deepEqual(server.data, expected)
  await wait(() => !find('[data-entry="' + imported.id + '"]'), 'archived item hidden')
})

test('a new web event uses the selected area and is added once to the shared journal', async (t) => {
  const { server, get, click, showSocial, fill, save, wait } = openPage(t)
  await showSocial()
  click('#newEventBtn')
  assert.equal(get('#eventArea').value, 'Social')
  fill('#eventDate', '2026-05-11')
  fill('#eventSourceColumn', '聚会')
  fill('#eventTitle', 'Morning tea')
  fill('#eventNotes', '茶与点心')
  get('#le-person-query').focus()
  fill('#le-person-query', 'ale')
  assert.match(get('#le-person-options [role="option"]').textContent, /Alex/)
  click('#le-person-options [role="option"]')
  assert.ok(get('#le-person-tags [aria-label="Remove Alex"]'))
  click('#eventBookmarked')
  click('#eventOtherAreas [value="Health"]')
  save()
  await wait(() => server.revision === 8, 'new web event')
  const added = server.data.events.filter((x) => x.title === 'Morning tea')
  assert.equal(added.length, 1)
  assert.ok(added[0].id)
  assert.equal(added[0].area, 'Social')
  assert.deepEqual(added[0].areas, ['Social', 'Health'])
  assert.equal(added[0].bookmarked, true)
  assert.equal(added[0].sourceColumn, '聚会')
  assert.equal(added[0].notes, '茶与点心')
  assert.equal(added[0].people, 'Alex')
  assert.deepEqual(server.data.events.filter((x) => x.id !== added[0].id), fixture().events)
})

test('manual sync refreshes the journal but keeps a draft based on the original event', async (t) => {
  const { server, get, click, showSocial, edit, fill, save, wait } = openPage(t)
  await showSocial()
  edit(mobile.id)
  const draft = 'Web draft'
  fill('#eventTitle', draft)
  const remote = server.data.events.find((x) => x.id === mobile.id)
  remote.notes = '手机上修改的笔记'
  remote.bookmarked = false
  server.data.reflections['2026-05'] = '在手机上回顾'
  server.revision++
  click('#journalSyncNow')
  await wait(() => server.requests.filter((x) => x.method === 'GET').length === 2 &&
    !get('#journalSyncNow').disabled, 'manual read')
  assert.equal(get('#eventTitle').value, draft)
  assert.equal(get('#eventId').value, mobile.id)
  save()
  await wait(() => server.revision === 9, 'merged remote notes and local title')
  const saved = server.data.events.find((x) => x.id === mobile.id)
  assert.equal(saved.title, draft)
  assert.equal(saved.notes, remote.notes)
  assert.equal(saved.bookmarked, false)
  assert.equal(server.data.reflections['2026-05'], '在手机上回顾')
  assert.deepEqual(server.requests.filter((x) => x.method === 'POST').map((x) => x.body.revision), [8])
})

test('a stale write retries at the server revision without reverting unrelated changes', async (t) => {
  const { server, showSocial, edit, fill, save, wait } = openPage(t)
  await showSocial()
  edit(mobile.id)
  fill('#eventNotes', 'Web notes')
  server.data.events.find((x) => x.id === imported.id).notes = 'Mac notes'
  server.data.reflections['2026'] = 'Mac reflection'
  server.revision++
  save()
  await wait(() => server.revision === 9, 'retry after 409')
  const posts = server.requests.filter((x) => x.method === 'POST')
  assert.deepEqual(posts.map((x) => [x.body.revision, x.status]), [[7, 409], [8, 200]])
  assert.equal(server.data.events.find((x) => x.id === mobile.id).notes, 'Web notes')
  assert.equal(server.data.events.find((x) => x.id === imported.id).notes, 'Mac notes')
  assert.equal(server.data.reflections['2026'], 'Mac reflection')
})

for (const creating of [true, false]) {
  test('a merge on another device survives a stale ' + (creating ? 'new' : 'edited') + ' event', async (t) => {
    const { server, showSocial, edit, click, get, find, fill, save, wait } = openPage(t)
    await showSocial()
    click('#filterPeople input[value="Alex"]')
    if (creating) {
      click('#newEventBtn')
      fill('#eventTitle', 'Tea')
      fill('#le-person-query', 'Alex')
      click('#le-person-options [role="option"]')
    } else {
      edit(mobile.id)
      click('#le-person-tags [aria-label="Remove Casey"]')
    }
    server.data.peopleAliases = [['Alex', 'Taylor']]
    server.data.events[0].people = 'Taylor, Casey'
    server.data.events[0].notes = 'Updated on another device'
    server.revision++
    save()
    await wait(() => server.revision === 9 && get('#eventWorkspace').hidden, 'save after remote merge')
    assert.deepEqual(server.requests.filter((x) => x.method === 'POST').map((x) => x.status), [409, 200])
    assert.deepEqual(server.data.peopleAliases, [['Alex', 'Taylor']])
    const saved = server.data.events.find((event) => creating ? event.title === 'Tea' : event.id === mobile.id)
    assert.equal(saved.people, 'Taylor')
    assert.equal(server.data.events.find((event) => event.id === mobile.id).notes, 'Updated on another device')
    assert.ok(get('#filterPeople input[value="Taylor"]').checked)
    assert.equal(find('#filterPeople input[value="Alex"]'), null)
  })
}

test('a selected pinyin label follows its merged name while a draft stays open', async (t) => {
  const data = fixture()
  data.events[0].people = '乐'
  const directory = { pinyin: { 乐: 'Le' } }
  const { server, get, click, showSocial, edit, fill, wait } = openPage(t, { data, directory })
  await showSocial()
  click('#filterPeople input[value="Le 乐"]')
  edit(mobile.id)
  fill('#eventNotes', 'Draft in progress')
  server.data.peopleAliases = [['乐', 'Taylor']]
  server.data.events[0].people = 'Taylor'
  server.revision++
  click('#journalSyncNow')
  await wait(() => get('#filterPeopleButton').textContent.trim() === 'Taylor', 'updated filter')
  assert.equal(get('#eventNotes').value, 'Draft in progress')
  click('#cancelEditBtn')
  assert.ok(get('#filterPeople input[value="Taylor"]').checked)
  assert.equal(get('#eventList').querySelectorAll('[data-entry]').length, 1)
})

test('a separate edit to People still asks before overwriting after a merge', async (t) => {
  const { server, get, click, showSocial, edit, save, wait } = openPage(t)
  await showSocial()
  edit(mobile.id)
  click('#le-person-tags [aria-label="Remove Casey"]')
  server.data.peopleAliases = [['Alex', 'Taylor']]
  server.data.events[0].people = 'Taylor, Jordan'
  server.revision++
  save()
  await wait(() => !get('#journalConflict').hidden, 'people conflict')
  assert.equal(get('#journalMine').textContent, 'Taylor')
  assert.equal(get('#journalRemote').textContent, 'Taylor, Jordan')
  click('#journalKeepMine')
  await wait(() => server.revision === 9, 'resolved names')
  assert.equal(server.data.events[0].people, 'Taylor')
})

for (const choice of ['Editing', 'Mine', 'Remote']) {
  test('simultaneous edits to the same field: keep ' + choice.toLowerCase(), async (t) => {
    const { server, get, click, showSocial, edit, fill, save, wait } = openPage(t)
    await showSocial()
    edit(mobile.id)
    fill('#eventNotes', 'Web draft')
    server.data.events.find((x) => x.id === mobile.id).notes = 'Mac edit'
    server.revision++
    save()
    await wait(() => !get('#journalConflict').hidden, 'conflict dialog')
    assert.equal(get('#journalMine').textContent, 'Web draft')
    assert.equal(get('#journalRemote').textContent, 'Mac edit')
    click('#journalKeep' + choice)
    await wait(() => get('#journalConflict').hidden && !get('#journalPage').inert, 'conflict choice')
    assert.equal(get('#eventWorkspace').hidden, choice !== 'Editing')
    if (choice === 'Editing') assert.equal(get('#eventNotes').value, 'Web draft')
    assert.equal(server.revision, choice === 'Mine' ? 9 : 8)
    assert.equal(server.data.events.find((x) => x.id === mobile.id).notes,
      choice === 'Mine' ? 'Web draft' : 'Mac edit')
  })
}

test('a web reflection updates only its period and preserves device edits', async (t) => {
  const { server, get, click, showSocial, fill, wait } = openPage(t)
  await showSocial()
  click('#journalStatus')
  fill('#journalPeriod', '2026-05')
  assert.equal(get('#journalReflection').value, '五月小记')
  fill('#journalReflection', '从这个月学到了什么？')
  server.data.events.find((x) => x.id === mobile.id).notes = 'iPhone update'
  server.revision++
  const expected = structuredClone(server.data)
  expected.reflections['2026-05'] = '从这个月学到了什么？'
  click('#journalReflectionSave')
  await wait(() => server.revision === 9, 'reflection retry')
  assert.deepEqual(server.data, expected)
})
