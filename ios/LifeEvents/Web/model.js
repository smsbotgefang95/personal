'use strict'
// Preserve the source document, including fields from legacy and newer clients.
// A pending patch includes the values seen by its editor. It stays on disk
// until the server confirms it, even after a timeout or process restart.
const Journal = (() => {
  const equal = (a, b) => {
    if (a === b) return true
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
      return false
    return (
      Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
    )
  }
  function check(test) {
    if (!test) throw new Error('Invalid Life Events snapshot')
  }
  const blank = () => ({
    events: [],
    reflections: {},
    deletedImportIds: [],
    hiddenTopicRows: {},
    topicOrderByArea: {},
  })
  const initial = () => ({ revision: 0, data: blank(), pending: [] })
  const validDate = (d) =>
    typeof d === 'string' &&
    /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(d) &&
    !isNaN(Date.parse(d)) &&
    new Date(d).toISOString().startsWith(d)
  const isYearly = (e) => /^sheet-import-\d+$/.test(e.id) && /-12-31$|-01-01$/.test(e.date) && !e.exactDate
  function validate(s) {
    check(Number.isSafeInteger(s.revision) && s.revision >= 0)
    const d = s.data
    check(
      d &&
        Array.isArray(d.events) &&
        Array.isArray(d.deletedImportIds) &&
        d.reflections &&
        d.topicOrderByArea &&
        d.hiddenTopicRows,
    )
    check(s.revision === 0 || d.events.length)
    const ids = new Set()
    for (const x of d.events) {
      check(x && typeof x.id === 'string' && x.id.length && typeof x.date === 'string' && !ids.has(x.id))
      ids.add(x.id)
    }
    return s
  }
  function hidden(e, data) {
    const column = e.sourceColumn || 'Manual entry'
    return (
      (e.area === 'Parent' && ['视频', '妈妈'].includes(column)) ||
      data.hiddenTopicRows[e.area]?.includes?.(column) ||
      (data.deletedImportIds.includes(e.id) && !(e.area === 'Parent' && column === '健康'))
    )
  }
  const knownFields = [
    'date',
    'endDate',
    'area',
    'areas',
    'sourceColumn',
    'title',
    'notes',
    'people',
    'lesson',
    'action',
    'bookmarked',
    'archived',
    'exactDate',
  ]
  function patch(event, fields) {
    if (!event) return { type: 'create', id: fields.id, fields }
    check(Object.keys(fields).every((k) => knownFields.includes(k)))
    const delta = Object.entries(fields).filter(([key, value]) => !equal(value, event[key]))
    return {
      type: 'event',
      id: event.id,
      fields: Object.fromEntries(delta),
      before: Object.fromEntries(delta.map(([key]) => [key, event[key] ?? null])),
    }
  }
  function reflection(period, old, text) {
    check(/^\d{4}(-\d\d)?$/.test(period))
    return { type: 'reflection', id: period, before: old ?? null, text }
  }
  function project(cache) {
    const data = {
      ...cache.data,
      reflections: { ...cache.data.reflections },
      events: cache.data.events.slice(),
    }
    const lookup = new Map(data.events.map((x, i) => [x.id, i]))
    const conflicts = []
    const clash = (index, p, field, other, mine) => conflicts.push({ index, id: p.id, field, other, mine })
    for (const [index, p] of cache.pending.entries()) {
      if (p.type === 'reflection') {
        const other = data.reflections[p.id] ?? null
        if (other !== p.before && other !== p.text) clash(index, p, null, other, p.text)
        data.reflections[p.id] = p.text
        continue
      }
      const pos = lookup.get(p.id)
      if (p.type === 'create') {
        if (pos === undefined) {
          lookup.set(p.id, data.events.length)
          data.events.push(p.fields)
        } else if (!equal(p.fields, data.events[pos])) clash(index, p, 'id', data.events[pos], p.fields)
      } else {
        check(p.type === 'event' && pos !== undefined)
        const row = data.events[pos]
        for (const [field, value] of Object.entries(p.fields)) {
          check(knownFields.includes(field))
          const other = row[field] ?? null
          if (!equal(other, p.before[field]) && !equal(other, value)) clash(index, p, field, other, value)
        }
        data.events[pos] = { ...row, ...p.fields }
      }
    }
    return { data, conflicts }
  }
  function resolve(cache, index, useLocal) {
    const conflict = project(cache).conflicts[index]
    check(conflict)
    const queue = cache.pending.map((p) => ({ ...p }))
    const p = queue[conflict.index],
      key = conflict.field
    if (key === null) {
      if (useLocal) p.before = conflict.other
      else queue.splice(conflict.index, 1)
    } else if (key === 'id') {
      check(!useLocal)
      queue.splice(conflict.index, 1)
    } else if (useLocal) {
      p.before = { ...p.before, [key]: conflict.other }
    } else {
      p.fields = { ...p.fields }
      delete p.fields[key]
      if (!Object.keys(p.fields).length) queue.splice(conflict.index, 1)
    }
    return { ...cache, pending: queue }
  }
  function rebase(cache, remote, ack = 0) {
    validate(remote)
    check(remote.revision >= cache.revision)
    if (remote.revision === cache.revision) check(equal(remote.data, cache.data))
    const newIDs = new Set(remote.data.events.map((e) => e.id))
    check(cache.data.events.every((e) => newIDs.has(e.id)))
    const next = { revision: remote.revision, data: remote.data, pending: cache.pending.slice(ack) }
    if (!next.pending.length) return next
    if (!ack) {
      const prior = project(cache)
      if (!prior.conflicts.length && equal(prior.data, remote.data)) return { ...next, pending: [] }
    }
    const view = project(next)
    // An acknowledged write may have reached the server even when the device
    // lost its connection before seeing the response.
    if (!view.conflicts.length && equal(view.data, next.data)) next.pending = []
    return next
  }
  async function stats(cache) {
    const view = project(cache).data
    const ids = view.events.map((e) => e.id).sort()
    const receipt = {
      revision: cache.revision,
      events: ids.length,
      pending: cache.pending.length,
      visible: view.events.filter((e) => !hidden(e, view) && !e.archived).length,
    }
    if (globalThis.crypto?.subtle) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(ids)))
      receipt.idsSha256 = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
    }
    return receipt
  }
  class Replica {
    constructor(bridge, onChange = () => {}) {
      this.call = bridge
      this.changed = onChange
      this.tail = Promise.resolve()
      this.cache = initial()
      this.ready = false
      this.paired = false
      this.mode = 'Opening journal'
      this.busy = null
    }
    get view() {
      return project(this.cache)
    }
    async load() {
      const { cache, paired } = await this.call({ op: 'read' })
      if (!this.ready && cache) {
        validate(cache)
        check(Array.isArray(cache.pending))
        project(cache)
        this.cache = cache
      }
      this.paired = paired === true
      this.ready = true
      this.mode = this.paired ? 'Checking for changes' : 'Connect this device'
    }
    // Serialize local commits. No disk save waits for a network round trip.
    commit(update) {
      const work = this.tail.then(async () => {
        const next = update(this.cache)
        if (!next || equal(next, this.cache)) return
        const receipt = await stats(next)
        const saved = await this.call({ op: 'write', cache: { ...next, stats: receipt } })
        check(saved?.ok)
        this.cache = next
        this.changed()
      })
      this.tail = work.catch(() => {})
      return work
    }
    enqueue(p) {
      check(this.ready && this.cache.revision > 0)
      return this.commit((c) => ({ ...c, pending: [...c.pending, p] }))
    }
    choose(index, local) {
      return this.commit((c) => resolve(c, index, local))
    }
    sync() {
      if (!this.busy) {
        this.busy = this.exchange()
          .catch(() => {
            this.mode = 'Sync interrupted'
          })
          .finally(() => {
            this.busy = null
            this.changed()
            if (this.again) {
              this.again = false
              this.sync()
            }
          })
      } else this.again = true
      return this.busy
    }
    failed(r) {
      if (r.status === 401 || r.status === 403) {
        this.paired = false
        this.mode = 'Reconnect this device'
      } else if (r.status === 413) this.mode = 'Journal exceeds sync limit'
      else if (r.status === 422) this.mode = 'Sync paused to protect existing records'
      else this.mode = r.status === 0 ? 'Offline' : 'Sync unavailable'
    }
    async exchange() {
      if (!this.ready || !this.paired) await this.load()
      if (!this.paired) return
      this.mode = 'Syncing…'
      const remote = await this.call({ op: 'pull' })
      if (remote.status !== 200) return this.failed(remote)
      if (remote.data === null) {
        this.mode = 'Waiting for the first transfer'
        return
      }
      await this.commit((c) => rebase(c, remote))
      for (let i = 0; i < 5; i++) {
        await this.tail
        const cache = this.cache
        const { data, conflicts } = project(cache)
        if (conflicts.length) {
          this.mode = 'Review overlapping edits'
          return
        }
        if (!cache.pending.length) {
          this.mode = 'Up to date'
          this.lastSync = Date.now()
          return
        }
        const answer = await this.call({ op: 'push', revision: cache.revision, data })
        if (answer.status === 409) {
          await this.commit((c) => rebase(c, answer))
          continue
        }
        if (answer.status !== 200) return this.failed(answer)
        check(answer.revision === cache.revision + 1 && equal(data, answer.data))
        await this.commit((c) => rebase(c, answer, cache.pending.length))
      }
      this.mode = 'Retrying changes'
    }
  }
  return {
    Replica,
    patch,
    reflection,
    project,
    rebase,
    resolve,
    validate,
    initial,
    equal,
    validDate,
    isYearly,
    hidden,
  }
})()
if (typeof module !== 'undefined') module.exports = Journal
