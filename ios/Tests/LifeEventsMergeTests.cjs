// node --test ios/Tests/LifeEventsMergeTests.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { split, resolve, list, plan, undo, normalize } = require('../LifeEvents/Web/merge.js')

const copy = (value) => JSON.parse(JSON.stringify(value))
const journal = {
  events: [
    { id: 'a', people: '  Pat ，  Pat Li\nSam, pat, Sam, Pat', notes: 'Pat and pat', extra: { v: 3 } },
    { id: 'b', people: 'pat', archived: true },
    { id: 'c', people: 'Sam， P. Li', area: 'Social', sourceColumn: 'Quiet' },
    { id: 'd', people: '  Pat  ' },
    { id: 'e', people: ' Other，  Pat Li \n Sam, Sam ' },
    { id: 'f', people: 'P. Li' },
    { id: 'g', title: 'No people listed' },
  ],
  hiddenTopicRows: { Social: ['Quiet'] },
  deletedImportIds: ['f'],
  reflections: { 2026: 'Pat' },
  other: ['Pat', { pat: 'P. Li' }],
}
const selected = ['Pat', 'pat', 'P. Li']

test('split and list use exact whole names and include hidden and archived memories', () => {
  assert.deepEqual(split('  p,，  P\r\n甲  乙 ，\n Pat Li '), ['p', 'P', '甲  乙', 'Pat Li'])
  assert.deepEqual(split(undefined), [])
  assert.deepEqual(split(['Sam', ' Pat ']), ['Sam', 'Pat'])
  assert.deepEqual(list(journal), ['Pat', 'Pat Li', 'Sam', 'pat', 'P. Li', 'Other'])
  assert.equal(resolve(journal, '  pAt  '), 'pAt')
})

test('multi-name merge changes only affected tags and records a reversible preview', () => {
  const input = copy(journal)
  const result = plan(input, selected, ' Pat ')
  assert.deepEqual(input, journal)
  assert.deepEqual(result.names, selected)
  assert.equal(result.keep, 'Pat')
  assert.deepEqual(result.changes, [
    { id: 'a', before: journal.events[0].people, after: 'Pat, Pat Li, Sam, Sam' },
    { id: 'b', before: 'pat', after: 'Pat' },
    { id: 'c', before: 'Sam， P. Li', after: 'Sam, Pat' },
    { id: 'f', before: 'P. Li', after: 'Pat' },
  ])
  const expected = copy(journal.events)
  for (const change of result.changes) expected.find((e) => e.id === change.id).people = change.after
  assert.deepEqual(result.data.events, expected)
  assert.deepEqual(list(result.data), ['Pat', 'Pat Li', 'Sam', 'Other'])
  assert.deepEqual(result.data.peopleAliases, [['pat', 'Pat'], ['P. Li', 'Pat']])
  const persisted = copy(result.data)
  const restored = undo(persisted)
  assert.deepEqual(persisted, result.data)
  assert.deepEqual(restored.data, { ...journal, peopleAliases: [], lastPeopleMerge: null })
  assert.deepEqual(restored.changes, result.changes.map(({ id, before, after }) => ({
    id, before: after, after: before,
  })))
  assert.deepEqual(restored.names, selected)
  assert.equal(restored.keep, 'Pat')
  assert.throws(() => undo(restored.data), /no people merge/)
})

test('custom name and stale spellings normalize future edits without reformatting unrelated fields', () => {
  const { data } = plan(journal, selected, '林安')
  assert.equal(resolve(data, ' pat '), '林安')
  assert.equal(resolve(data, 'PAT'), 'PAT')
  assert.equal(resolve(data, 'Pat Li'), 'Pat Li')
  assert.equal(normalize(data, 'Other, Pat, Pat Li，林安\npat, Other'), 'Other, 林安, Pat Li, Other')
  const untouched = '  Sam， Other\nSam, 林安  '
  assert.equal(normalize(data, untouched), untouched)
  assert.equal(normalize(data, undefined), undefined)
  assert.deepEqual(normalize(data, ['Pat', 'pat', 'Other']), ['林安', 'Other'])
  assert.equal(normalize(data, normalize(data, 'Pat, Pat')), '林安')
})

test('collapse prior chains and allow a former spelling as the new canonical name', () => {
  const first = plan(journal, selected, 'Pat').data
  first.peopleAliases.push(['P', 'P. Li'], ['P.L.', 'P'])
  assert.equal(resolve(first, 'P.L.'), 'Pat')
  const second = plan(first, ['Pat', 'Pat Li'], 'P. Li').data
  for (const name of ['P.L.', 'P', 'Pat', 'pat', 'Pat Li'])
    assert.equal(resolve(second, name), 'P. Li')
  assert.ok(second.peopleAliases.every(([from, to]) => from !== to && to === 'P. Li'))
  const restored = undo(copy(second)).data
  assert.deepEqual(restored, { ...first, lastPeopleMerge: null })
  assert.equal(resolve(restored, 'P.L.'), 'Pat')
  assert.throws(() => undo(restored), /no people merge/)
})

test('reject blank, duplicate, stale, and unrelated existing names including aliases', () => {
  for (const names of [[], ['Pat'], ['Pat', ' Pat '], ['Pat', ''], ['Pat', 'missing']])
    assert.throws(() => plan(journal, names, 'Pat'))
  for (const keep of ['', '  ', 'Sam,Other', '甲，乙', 'one\ntwo'])
    assert.throws(() => plan(journal, selected, keep), /one name/)
  const aliases = { ...journal, peopleAliases: [['Else', 'Other']] }
  for (const keep of ['Sam', 'Other', 'Else'])
    assert.throws(() => plan(aliases, selected, keep), /another person/)
  assert.throws(() => resolve({ peopleAliases: [['A', 'B'], ['B', 'A']] }, 'A'), /inconsistent/)
  assert.throws(() => list({ ...journal, peopleAliases: [['a', 'b'], ['a', 'c']] }), /inconsistent/)
})

test('undo preserves later edits to metadata, notes, unrelated tags, other aliases and new memories', () => {
  const { data } = plan(copy(journal), selected, 'Pat')
  data.events[0].notes = 'Later note'
  data.events[1].archived = false
  data.events[4].people = 'Another person'
  data.events.push({ id: 'new', people: 'Someone new' })
  data.events.reverse()
  data.peopleAliases.push(['S', 'Sam'])
  data.reflections[2026] = 'Later reflection'
  const beforeUndo = copy(data)
  const restored = undo(data).data
  assert.deepEqual(data, beforeUndo)
  assert.deepEqual(restored.peopleAliases, [['S', 'Sam']])
  assert.equal(restored.reflections[2026], 'Later reflection')
  assert.deepEqual(restored.events.map((e) => e.id), data.events.map((e) => e.id))
  assert.equal(restored.events.find((e) => e.id === 'a').notes, 'Later note')
  assert.equal(restored.events.find((e) => e.id === 'b').archived, false)
  assert.equal(restored.events.find((e) => e.id === 'e').people, 'Another person')
  assert.equal(restored.events.find((e) => e.id === 'new').people, 'Someone new')
  assert.equal(restored.events.find((e) => e.id === 'a').people, journal.events[0].people)
})

test('undo refuses modified, removed, newly tagged or reassigned people without a partial rollback', () => {
  for (const change of [
    (d) => { d.events[0].people += ', New' },
    (d) => { d.events[3].people = 'Other' },
    (d) => { d.events.splice(1, 1) },
    (d) => { d.events[6].people = 'P. Li' },
    (d) => { d.events.push({ id: 'new', people: 'Pat' }) },
    (d) => { d.peopleAliases.pop() },
    (d) => { d.peopleAliases.push(['Other', 'Pat']) },
    (d) => { d.peopleAliases.push(['Pat', 'Other']) },
    (d) => { d.peopleAliases[0][1] = 'Other' },
  ]) {
    const { data } = plan(copy(journal), selected, 'Pat')
    change(data)
    const original = copy(data)
    assert.throws(() => undo(data), /changed after this merge/)
    assert.deepEqual(data, original)
  }
})

test('object keys and legacy array fields are ordinary tags and remain reversible', () => {
  const data = { events: [{ id: '__proto__', people: ['__proto__', 'constructor', '张三'] }] }
  const merged = plan(data, ['__proto__', 'constructor'], 'toString').data
  assert.deepEqual(merged.events[0].people, ['toString', '张三'])
  assert.equal(resolve(merged, 'constructor'), 'toString')
  assert.deepEqual(undo(copy(merged)).data.events, data.events)
})
