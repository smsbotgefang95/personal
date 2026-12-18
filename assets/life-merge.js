/* Generated from ios/LifeEvents/Web by scripts/build-life-timeline.cjs. */
'use strict'
// Operate on the complete journal, including archived and hidden memories.
// Names are exact, case-sensitive tags. Alias pairs also work for names like "__proto__".
const PeopleMerge = (() => {
  const split = (value) =>
    String(value ?? '')
      .split(/[,，\r\n]/)
      .map((name) => name.trim())
      .filter(Boolean)
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)
  function nameOf(value) {
    if (typeof value !== 'string' || !value.trim() || /[,，\r\n]/.test(value))
      throw new Error('Enter one name without commas or line breaks.')
    return value.trim()
  }
  function aliases(pairs = []) {
    const map = new Map()
    const invalid = 'Saved people aliases are inconsistent. Sync and check the names again.'
    if (!Array.isArray(pairs)) throw new Error(invalid)
    for (const pair of pairs) {
      if (!Array.isArray(pair) || pair.length !== 2) throw new Error(invalid)
      const [from, to] = pair.map(nameOf)
      if (map.has(from)) throw new Error(invalid)
      map.set(from, to)
    }
    // Flatten chains in a private copy. Never persist a cycle or follow one indefinitely.
    for (const from of map.keys()) {
      const path = new Set()
      let to = from
      while (map.has(to)) {
        if (path.has(to)) throw new Error(invalid)
        path.add(to)
        to = map.get(to)
      }
      for (const name of path) map.set(name, to)
    }
    return map
  }
  function resolve(data, name) {
    const trimmed = String(name ?? '').trim()
    return aliases(data.peopleAliases).get(trimmed) ?? trimmed
  }
  function directory(data, map) {
    const names = new Set()
    for (const event of data.events)
      for (const name of split(event.people)) names.add(map.get(name) ?? name)
    for (const profile of Object.values(data.relationships || {})) {
      if (profile.kind !== 'circle') continue
      const name = profile.person?.trim()
      if (name) names.add(map.get(name) ?? name)
    }
    return names
  }
  const list = (data) => [...directory(data, aliases(data.peopleAliases))]

  // Deduplicate only destinations actually involved in this field. Leave a field
  // byte-for-byte unchanged if it contains no spelling that needs replacement.
  function replace(value, map) {
    const names = split(value)
    const targets = new Set(names.filter((name) => map.has(name)).map((name) => map.get(name)))
    if (!targets.size) return value
    const result = []
    for (const name of names) {
      const next = map.get(name) ?? name
      if (targets.has(next) && result.includes(next)) continue
      result.push(next)
    }
    if (same(names, result)) return value
    return Array.isArray(value) ? result : result.join(', ')
  }
  const normalize = (data, value) => replace(value, aliases(data.peopleAliases))

  function mergeMap(previous, names, keep) {
    const selected = new Set(names)
    const map = new Map()
    for (const [from, to] of previous)
      if (from !== keep) map.set(from, selected.has(to) ? keep : to)
    for (const name of names) if (name !== keep) map.set(name, keep)
    return map
  }
  function plan(data, names, keep) {
    return prepare(data, names, keep, false)
  }
  function rename(data, name, keep) {
    return prepare(data, [name], keep, true)
  }
  function prepare(data, names, keep, editing) {
    const previous = aliases(data.peopleAliases)
    const known = directory(data, previous)
    if (!Array.isArray(names)) throw new Error('Select at least two people.')
    names = [...new Set(names.map(nameOf))]
    if (!editing && names.length < 2) throw new Error('Select at least two different names.')
    if (names.some((name) => !known.has(name)))
      throw new Error('The selected people have changed. Review the names and try again.')
    keep = nameOf(keep)
    if (editing && keep === names[0]) throw new Error("Enter a different name.")
    const owner = previous.get(keep) ?? keep
    if (!names.includes(owner) && (known.has(owner) || [...previous.values()].includes(owner)))
      throw new Error(editing ? 'That name belongs to another person. Choose a different name or use Merge people.' : 'That name belongs to another person. Select that person too or choose a new name.')

    const merged = mergeMap(previous, names, keep)
    const target = new Map([...merged].filter(([, to]) => to === keep))
    target.set(keep, keep)
    const changes = []
    const unchanged = []
    const events = data.events.map((event) => {
      const { id, people: before } = event
      const after = replace(before, target)
      if (after === before) {
        // A pre-existing memory of the retained person also matters to safe undo.
        if (split(before).includes(keep)) unchanged.push({ id, people: before })
        return event
      }
      changes.push({ id, before, after })
      return { ...event, people: after }
    })
    const lastPeopleMerge = { names, keep, changes, unchanged, aliasesBefore: data.peopleAliases ?? [] }
    const next = { ...data, events, peopleAliases: [...merged], lastPeopleMerge }
    return { data: next, changes, names, keep }
  }

  function undo(data) {
    const last = data.lastPeopleMerge
    if (!last) throw new Error('There is no people merge to undo.')
    const { names, keep, aliasesBefore, unchanged } = last
    const stale = 'People changed after this merge. Undo would overwrite newer edits.'
    if (!Array.isArray(names) || !Array.isArray(last.changes) || !Array.isArray(unchanged))
      throw new Error(stale)
    const merged = mergeMap(aliases(aliasesBefore), names, keep)
    const current = aliases(data.peopleAliases)
    const target = new Map([...merged].filter(([, to]) => to === keep))
    target.set(keep, keep)
    for (const name of target.keys()) if ((current.get(name) ?? name) !== keep) throw new Error(stale)
    for (const [from, to] of current) if (to === keep && !target.has(from)) throw new Error(stale)

    const expected = new Map(unchanged.map(({ id, people }) => [id, people]))
    const restore = new Map()
    for (const { id, before, after } of last.changes) {
      if (!same(replace(before, target), after) || expected.has(id)) throw new Error(stale)
      expected.set(id, after)
      restore.set(id, before)
    }
    const changes = []
    const events = data.events.map((event) => {
      const { id, people: before } = event
      if (expected.has(id)) {
        if (!same(before, expected.get(id))) throw new Error(stale)
        expected.delete(id)
      } else if (split(before).some((name) => target.has(name))) throw new Error(stale)
      if (!restore.has(id)) return event
      const after = restore.get(id)
      changes.push({ id, before, after })
      return { ...event, people: after }
    })
    if (expected.size) throw new Error(stale)
    // Preserve independent aliases added since this merge. Clear the undo slot
    // without dropping top-level keys, which are protected by the sync service.
    const peopleAliases = same(data.peopleAliases, [...merged])
      ? aliasesBefore
      : [
          ...data.peopleAliases.filter(([from]) => !target.has(from)),
          ...aliasesBefore.filter(([from]) => target.has(from)),
        ]
    const next = { ...data, events, peopleAliases, lastPeopleMerge: null }
    return { data: next, changes, names, keep }
  }
  return { split, resolve, list, plan, rename, undo, normalize }
})()
if (typeof window !== 'undefined') window.PeopleMerge = PeopleMerge
if (typeof module !== 'undefined') module.exports = PeopleMerge
