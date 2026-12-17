// NODE_PATH=<test-prefix>/node_modules node --test ios/Tests/LifeEventsUITests.cjs
// Requires jsdom 26.1.0. Never starts a network request or accesses a device cache.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { JSDOM } = require('jsdom')
const copy = (x) => JSON.parse(JSON.stringify(x))
const read = (file) => fs.readFileSync(path.join(__dirname, '../LifeEvents/Web', file), 'utf8')
const fixtures = [
  {
    id: 'first',
    area: 'Health',
    title: 'Walk <b>outside</b>',
    date: '2024-04-10',
    sourceColumn: 'Walking',
    notes: '中文\nTesting',
    people: 'Test person',
    extra: 42,
  },
  { id: 'sheet-import-3', date: '2020-12-31', sourceColumn: 'Walking', notes: 'A walk', area: 'Health' },
  { id: 'older', date: '2021-03-01', area: 'Social', title: 'Dinner together', people: 'Test person' },
  { id: 'hidden', date: '2024-05-09', area: 'Social', title: 'Excluded', sourceColumn: 'Hidden' },
]
async function screen(t, phone) {
  let revision = 1,
    cache = null
  let data = {
    events: copy(fixtures),
    reflections: {},
    deletedImportIds: [],
    topicOrderByArea: {},
    hiddenTopicRows: { Social: ['Hidden'] },
  }
  const dom = new JSDOM(read('index.html'), { runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window
  t.after(() => w.close())
  w.matchMedia = (query) => ({ matches: phone && query.includes('max-width'), addEventListener() {} })
  w.ResizeObserver = class {
    observe() {}
  }
  w.HTMLElement.prototype.scrollIntoView = () => {}
  w.webkit = {
    messageHandlers: {
      journal: {
        async postMessage(input) {
          const msg = copy(input)
          if (msg.op === 'read') return { paired: true, cache: copy(cache) }
          if (msg.op === 'write') {
            cache = msg.cache
            return { ok: true }
          }
          if (msg.op === 'push') {
            if (revision !== msg.revision) return { status: 409, revision, data: copy(data) }
            data = msg.data
            revision++
          }
          return { status: 200, revision, data: copy(data) }
        },
      },
    },
  }
  for (const script of w.document.querySelectorAll('script[src]')) {
    const name = script.getAttribute('src')
    vm.runInContext(read(name), dom.getInternalVMContext(), { filename: name })
  }
  const select = (s) => w.document.querySelector(s)
  const action = (a, v) => select(`[data-do="${a}"]${v === undefined ? '' : '[data-value="' + v + '"]'}`)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const click = async (a, v) => {
    const el = action(a, v)
    assert.ok(el, 'Missing button ' + a)
    el.click()
    await settle()
  }
  const field = (name, value) => {
    select('[name="' + name + '"]').value = value
  }
  const remote = async (change) => {
    change(data)
    revision++
    w.dispatchEvent(new w.CustomEvent('journal-command', { detail: 'active' }))
    await settle()
  }
  await settle()
  return { select, click, field, action, remote, data: () => data, cache: () => cache }
}
function peoplePicker(select) {
  const query = select('#le-person-query[role="combobox"]')
  assert.ok(query, 'People search is available in the event editor')
  const w = query.ownerDocument.defaultView
  const search = (value) => {
    query.focus()
    query.value = value
    query.dispatchEvent(new w.Event('input', { bubbles: true }))
  }
  const key = (key) =>
    query.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  const options = () => [...select('#le-person-options').querySelectorAll('[role="option"]')]
  const tags = () =>
    [...select('#le-person-tags').querySelectorAll('button[aria-label^="Remove "]')].map((button) =>
      button.getAttribute('aria-label').slice('Remove '.length),
    )
  return { search, key, options, tags }
}
for (const phone of [false, true]) {
  const platform = phone ? 'iPhone' : 'Mac'
  test(platform + ' finds existing people and adds unique typed tags to a new memory', async (t) => {
    const { select, click, field, data, cache } = await screen(t, phone)
    await click('new')
    field('title', 'Shared walk')
    field('date', '2024-04-23')
    await click('choose', '0')
    const { search, options, tags, key } = peoplePicker(select)
    assert.deepEqual(tags(), [])
    search('perS')
    const matches = options().filter((option) => option.textContent.includes('Test person'))
    assert.equal(matches.length, 1, 'Two memories with the same person give one suggestion')
    matches[0].click()
    assert.deepEqual(tags(), ['Test person'])
    search('小林')
    key('Enter')
    search('小林')
    key('Enter')
    assert.deepEqual(tags(), ['Test person', '小林'])
    assert.deepEqual(data().events, fixtures, 'Typing Enter edits tags without submitting the form')
    await click('save')
    const created = data().events.at(-1)
    assert.equal(created.title, 'Shared walk')
    assert.deepEqual(created.people.split(/[,，]/).map((name) => name.trim()), ['Test person', '小林'])
    assert.deepEqual(data().events.slice(0, -1), fixtures)
    assert.deepEqual(cache().data, data())
    assert.equal(cache().pending.length, 0)
    await click('edit')
    assert.deepEqual(peoplePicker(select).tags(), ['Test person', '小林'])
  })
  test(platform + ' cancels people edits, preserves original formatting and syncs only the edited memory', async (t) => {
    const { select, click, field, remote, data, cache } = await screen(t, phone)
    await remote((d) => {
      d.events[0].people = '  Test person ，   Alex Friend  '
      d.events[2].people = 'Test person, Pat Friend'
    })
    const before = copy(data().events)
    await click('read', 'first')
    await click('edit')
    const original = peoplePicker(select)
    assert.deepEqual(original.tags(), ['Test person', 'Alex Friend'])
    select('#le-person-tags button[aria-label="Remove Test person"]').click()
    assert.deepEqual(original.tags(), ['Alex Friend'])
    await click('back')
    assert.deepEqual(data().events, before)
    await click('edit')
    assert.deepEqual(peoplePicker(select).tags(), ['Test person', 'Alex Friend'])
    field('notes', 'A longer walk')
    await click('save')
    assert.deepEqual(data().events[0], { ...before[0], notes: 'A longer walk' })
    await click('edit')
    const { search, options, tags, key } = peoplePicker(select)
    select('#le-person-tags button[aria-label="Remove Test person"]').click()
    search('pat')
    assert.ok(options().some((option) => option.textContent.includes('Pat Friend')))
    assert.ok(options().every((option) => !option.textContent.includes('Test person')))
    key('ArrowDown')
    key('Enter')
    assert.deepEqual(tags(), ['Alex Friend', 'Pat Friend'])
    await click('save')
    const edited = data().events[0]
    assert.deepEqual(edited.people.split(/[,，]/).map((name) => name.trim()), ['Alex Friend', 'Pat Friend'])
    assert.deepEqual(edited, { ...before[0], notes: 'A longer walk', people: edited.people })
    assert.deepEqual(data().events.slice(1), before.slice(1))
    assert.deepEqual(cache().data, data())
    assert.equal(cache().pending.length, 0)
  })
  test(platform + ' archives and restores without losing fields or IDs', async (t) => {
    const { click, data, cache } = await screen(t, phone)
    await click('read', 'first')
    await click('archive', 'first')
    assert.equal(data().events.length, 4)
    assert.equal(cache().stats.visible, 2)
    await click('sync')
    await click('restore', 'first')
    assert.equal(cache().stats.visible, 3)
    assert.deepEqual(data().events[0], { ...fixtures[0], archived: false })
  })
  test(platform + ' journal navigation and real save handlers', async (t) => {
    const { select, click, field, data, cache, action } = await screen(t, phone)
    assert.equal(select('#le-period').value, '2024-04')
    assert.equal(cache().stats.visible, 3)
    assert.equal(select('.le-story b'), null)
    assert.equal(select('nav').parentElement.matches('.le-top'), !phone)
    await click('bookmark', 'first')
    assert.equal(data().events[0].bookmarked, true)
    await click('read', 'first')
    await click('edit')
    field('notes', 'Hike\n徒步')
    await click('save')
    assert.equal(data().events[0].notes, 'Hike\n徒步')
    assert.equal(data().events[0].extra, 42)
    await click('lesson', 'first')
    field('lesson', 'Leave early')
    await click('save')
    assert.equal(data().events[0].lesson, 'Leave early')
    await click('back')
    await click('reflect')
    field('reflection', 'Another walk together')
    await click('save')
    assert.equal(data().reflections['2024-04'], 'Another walk together')
    await click('people')
    await click('person', 'Test person')
    await click('read', 'older')
    await click('area', '6')
    assert.ok(action('read', 'older'), 'Open the life area in the year of the selected memory')
    await click('back')
    await click('back')
    await click('back')
    await click('year')
    await click('compare')
    assert.notEqual(select('#le-first').value, select('#le-second').value)
    await click('back')
    await click('new')
    field('title', 'Morning in the park')
    field('date', '2024-04-23')
    await click('save')
    assert.ok(select('.le-error').textContent)
    await click('choose', '0')
    await click('choose', '6')
    await click('save')
    assert.deepEqual(data().events.at(-1).areas, ['Health', 'Social'])
    assert.equal(cache().pending.length, 0)
    await click('search')
    assert.equal(select('#le-found').textContent.includes('Excluded'), false)
    assert.ok(select('#le-found').textContent.includes('2020 · Yearly note'))
  })
  test(platform + ' keeps open drafts and lets the user resolve overlapping edits', async (t) => {
    const { select, click, field, remote, data, cache } = await screen(t, phone)
    await click('read', 'first')
    await click('edit')
    field('notes', 'My draft')
    await remote((d) => {
      d.events[0].notes = 'Another edit'
      d.events[0].people = 'Friend'
    })
    assert.equal(select('[name="notes"]').value, 'My draft')
    await click('save')
    assert.equal(data().events[0].notes, 'Another edit')
    assert.equal(cache().pending.length, 1)
    await click('sync')
    assert.match(select('.le-sync').textContent, /Another edit/)
    await click('mine')
    assert.equal(data().events[0].notes, 'My draft')
    assert.equal(data().events[0].people, 'Friend')
    assert.equal(cache().pending.length, 0)
  })
}
