// node --test ios/Tests/LifeEventsSuggestionTests.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { find } = require('../LifeEvents/Web/suggestions.js')

const stories = (name, count) =>
  Array.from({ length: count }, (_, i) => ({ id: name + i, people: [name], title: 'Lunch', topic: 'Meals' }))
function pair(a, b, reason, preferred = b) {
  for (const names of [[a, b], [b, a]]) {
    const results = find(names, (name) => stories(name, name === a ? 4 : 1))
    assert.equal(results.length, 1, names.join(' / '))
    assert.deepEqual(results[0].names, preferred === b ? [b, a] : [a, b])
    assert.match(results[0].reason, reason)
    assert.deepEqual(Object.keys(results[0]).sort(), ['names', 'reason'])
  }
}

test('formatting, Unicode and name order match, preferring natural case then the more used name', () => {
  pair('JANE DOE', 'Jane Doe', /capitalization/)
  pair('josé nuñez', 'Jose Nunez', /accents/)
  pair('Ｊａｎｅ Ｄｏｅ', 'Jane Doe', /characters/, 'Ｊａｎｅ Ｄｏｅ')
  pair('Ann-Marie O’Neill', 'Ann Marie ONeill', /punctuation/, 'Ann-Marie O’Neill')
  pair('Chen Xiao Lin', 'Xiao Lin Chen', /order/, 'Chen Xiao Lin')
  pair('陈 小 林', '陈小林', /spacing/, '陈 小 林')
})

test('exact bilingual components match with either script first and no fuzzy Han matching', () => {
  pair('陈小林', 'Xiaolin Chen 陈小林', /Chinese name/)
  pair('陈 小林', '陈小林 (Xiaolin Chen)', /Chinese name/)
  pair('Xiaolin Chen', '陈小林 Xiaolin Chen', /Latin name/)
  pair('Chen Xiaolin', 'Xiaolin Chen 陈小林', /Latin name/)
  pair('陈小林 Xiaolin Chen', 'Chen Xiaolin 陈小林', /order/, '陈小林 Xiaolin Chen')
  for (const people of [
    ['陈小林', '陈晓林'],
    ['陈小林', '陈晓林 Xiaolin Chen'],
    ['陈小林 Xiaolin Chen', '陈晓林 Xiaolin Chen', 'Xiaolin Chen'],
    ['陈', '陈 Chan'],
  ]) assert.deepEqual(find(people, () => []), [])
})

test('short forms, initials and missing middle names prefer the complete spelling', () => {
  pair('Alex Brooks', 'Alexander Brooks', /short form/)
  pair('Bob Nguyen', 'Robert Nguyen', /short form/)
  pair('J. Smith', 'Jordan Smith', /initial/)
  pair('J. T. Smith', 'Jordan Taylor Smith', /initial/)
  pair('Jordan S.', 'Jordan Smith', /initial/)
  pair('Jordan T. Smith', 'Jordan Taylor Smith', /initial/)
  pair('Jordan Smith', 'Jordan Taylor Smith', /middle/)
  pair('Jordan', 'Jordan Smith', /first name/)
})

test('bounded one-edit comparisons allow transpositions and anchored spelling differences', () => {
  pair('John Jones', 'Jhon Jones', /swapped/, 'John Jones')
  pair('Michael', 'Micheal', /swapped/, 'Michael')
  pair('Brian Green', 'Bryan Green', /One letter/, 'Brian Green')
  pair('Elena Brown', 'Elena Browwn', /extra letter/, 'Elena Brown')
  pair('Jennifer', 'Jenniffer', /extra letter/, 'Jennifer')
  const long = 'a'.repeat(200)
  assert.deepEqual(find([long + 'bc Smith', long + 'cb Smith'], () => []), [])
})

test('a first name alone requires one plausible person or a distinguishing shared contact', () => {
  const names = ['Jordan', 'Jordan Smith', 'Jordan Brown']
  assert.deepEqual(find(names, (name) => stories(name, 1)), [])
  const shared = (name) => [{ id: name, people: [name, name === 'Jordan Brown' ? 'Friend B' : 'Friend A'] }]
  const matches = find(names, shared)
  assert.equal(matches.length, 1)
  assert.deepEqual(matches[0].names, ['Jordan Smith', 'Jordan'])
  assert.match(matches[0].reason, /shared contact/)
  assert.deepEqual(find(names, (name) => [{ id: name, people: [name, 'Same friend'] }]), [])
})

test('family, vague resemblance, short names and shared events are insufficient', () => {
  for (const names of [
    ['Frank Jones', 'Rose Jones'],
    ['Ann Brown', 'Anna Brown'],
    ['Julie Smith', 'Julia Smith'],
    ['John Smith', 'Joan Smith'],
    ['Kate Smith Jr.', 'Kate Smith Sr.', 'Kate Smith'],
    ['Jordan', 'Jordan Smith', 'Jordan Smith Jr.'],
    ['Aaron Smith II', 'Aaron Smith III'],
    ['Jane A. Davis', 'Jane B. Davis'],
    ['Mom', 'Mom Taylor'],
    ['Li', 'Li Chen'],
    ['A', 'a'],
    ['A. B.', 'Alex Brown'],
    ['A. Lee', 'Alex Lee', 'Alice Lee'],
    ['Samantha', 'Sam'],
    ['Smith', 'Jane Smith'],
  ]) assert.deepEqual(find(names, () => []), [], names.join(' / '))
  for (const people of [['Bob Jones', 'Robert Jones'], ['Jordan', 'Jordan Brown'], ['Ali', 'Chris']]) {
    const event = { id: 'party', people, title: 'Two guests' }
    assert.deepEqual(find(people, () => [event]), [])
  }
})

test('strong evidence ranks first, metadata stays private and inputs remain untouched', () => {
  const people = Object.freeze(['Jordan', 'Jordan Smith', 'K. Davis', 'Kim Davis', 'ANA LOPEZ', 'Ana Lopez'])
  const visited = []
  const byPerson = (name) => {
    visited.push(name)
    return Object.freeze([Object.freeze({ id: name, people: Object.freeze([name]), title: 'Synthetic note' })])
  }
  const suggestions = find(people, byPerson)
  assert.deepEqual(visited, people)
  assert.deepEqual(suggestions.map((item) => item.names[0]), ['Ana Lopez', 'Kim Davis', 'Jordan Smith'])
  assert.ok(!JSON.stringify(suggestions).includes('Synthetic note'))
  assert.deepEqual(find([], byPerson), [])
})
