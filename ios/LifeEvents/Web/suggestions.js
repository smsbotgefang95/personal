'use strict'
// Suggestions are evidence for review. No spelling is changed or linked here.
const PeopleSuggestions = (() => {
  const suffix = /^(?:jr|sr|jnr|snr|junior|senior|ii|iii|iv|v|2nd|3rd|4th|5th)$/
  const role = /^(?:mom|mum|mama|dad|papa|mother|father|grandma|grandpa|sister|brother|aunt|auntie|uncle|cousin|son|daughter|wife|husband|family|mr|mrs|miss|doctor|professor)$/
  const familiar = new Map([
    ['bob', 'robert'], ['bobby', 'robert'], ['bill', 'william'], ['billy', 'william'],
    ['jim', 'james'], ['jimmy', 'james'], ['liz', 'elizabeth'], ['beth', 'elizabeth'],
    ['mike', 'michael'], ['dave', 'david'], ['tony', 'anthony'], ['andy', 'andrew'],
    ['steve', 'stephen'], ['kate', 'katherine'], ['tom', 'thomas'], ['nick', 'nicholas'],
  ])
  const fold = (name) => name.normalize('NFKD').toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').replace(/['’]/g, '')
  const compact = (text) => text.replace(/[\p{P}\p{Z}\s]/gu, '')
  function describe(name, stories) {
    const folded = fold(name)
    const key = compact(folded)
    const han = (key.match(/\p{Script=Han}/gu) || []).join('')
    const parts = folded.replace(/\p{Script=Han}+/gu, ' ').split(/[\p{P}\p{Z}\s]+/u).filter(Boolean)
    const ending = suffix.test(parts.at(-1)) ? parts.pop() : ''
    const latin = parts.length > 0 && parts.every((word) => /^\p{Script=Latin}+$/u.test(word))
    const first = parts[0], last = parts.at(-1)
    const order = [...parts].sort().join(' ')
    const natural = !/\p{L}/u.test(name) || !/\p{Cased}/u.test(name) ||
      (/^\p{Lu}/u.test(name.trim().replace(/^\p{Script=Han}+\s*/u, '')) && /\p{Ll}/u.test(name))
    return { name, stories, key, han, parts, first, last, order, ending, latin, natural }
  }
  function preferred(a, b) {
    if (a.natural !== b.natural) return a.natural ? a : b
    return a.stories.length >= b.stories.length ? a : b
  }
  function shortFor(short, full) {
    return familiar.get(short) === full ||
      (short === 'steve' && full === 'steven') ||
      (short.length >= 3 && full.length >= short.length + 2 && full.startsWith(short))
  }
  // A single bounded operation, never a distance matrix. Endpoints anchor
  // substitutions so that close relatives such as Julie and Julia stay apart.
  function typo(x, y, standalone) {
    if (x.length > y.length) return typo(y, x, standalone)
    if (x.length < (standalone ? 5 : 4) || y.length > 32 || y.length - x.length > 1 || x[0] !== y[0]) return
    let i = 0
    while (i < x.length && x[i] === y[i]) i++
    if (x.length === y.length && i + 1 < x.length && x[i] === y[i + 1] &&
        x[i + 1] === y[i] && x.slice(i + 2) === y.slice(i + 2))
      return 'Two neighboring letters are swapped.'
    if (x.length < 5 || x.at(-1) !== y.at(-1)) return
    if (x.length < y.length && x.slice(i) === y.slice(i + 1) && (!standalone || y[i] === y[i - 1]))
      return 'One spelling has an extra letter.'
    if (!standalone && i >= 2 && x.slice(i + 1) === y.slice(i + 1))
      return 'One letter differs in an otherwise matching name.'
  }
  const attendees = (story) => Array.isArray(story.people) ? story.people : []
  function together(a, b) {
    const ids = new Set(a.stories.map((s) => s.id).filter(Boolean))
    return b.stories.some((s) => ids.has(s.id) || attendees(s).includes(a.name))
  }
  function sharedContact(a, b) {
    const contacts = new Set(a.stories.flatMap(attendees))
    contacts.delete(a.name)
    contacts.delete(b.name)
    return b.stories.some((s) => attendees(s).some((name) => contacts.has(name)))
  }
  function find(people, byPerson) {
    const profiles = people.map((name) => describe(name, byPerson(name)))
    const ranked = []
    const candidates = new Map()
    function add(a, b, rank, reason, best = preferred(a, b)) {
      const other = best === a ? b : a
      ranked.push({ rank, names: [best.name, other.name], reason })
    }
    // Only suggest an expansion when there is a single plausible identity.
    function expansion(short, full, rank, reason) {
      if (!candidates.has(short)) candidates.set(short, [])
      candidates.get(short).push({ full, rank, reason })
    }
    function compare(a, b) {
      if (a.key === b.key && Array.from(a.key).length >= 2) {
        const reason = a.name.toLowerCase() === b.name.toLowerCase()
          ? 'Only capitalization differs.'
          : compact(a.name.toLowerCase()) === compact(b.name.toLowerCase())
            ? 'Same spelling with different spacing or punctuation.'
            : 'Same spelling after normalizing accents and characters.'
        return add(a, b, 100, reason)
      }
      if (a.han || b.han) {
        if (a.han && b.han && a.han !== b.han) return
        const [mixed, other] = a.han && a.latin ? [a, b] : [b, a]
        if (!mixed.han || !mixed.latin || Array.from(mixed.han).length < 2) return
        if (other.key === mixed.han)
          return expansion(other, mixed, 98, 'Exact Chinese name in a bilingual entry.')
        if (mixed.ending !== other.ending || !other.latin || mixed.order !== other.order) return
        if (other.han) return add(a, b, 98, 'Same Chinese and Latin names in a different order.')
        if (mixed.parts.length >= 2)
          return expansion(other, mixed, 97, 'Exact full Latin name in a bilingual entry.')
        return
      }
      if (!a.latin || !b.latin || a.ending !== b.ending || role.test(a.first) || role.test(b.first)) return
      if (a.order === b.order && a.parts.every((part) => part.length > 1))
        return add(a, b, 95, 'Same name parts in a different order.')
      if (a.parts.length > b.parts.length) return compare(b, a)
      if (a.parts.length < b.parts.length) {
        if (a.first !== b.first || a.first.length < 3 || b.last.length < 2) return
        if (a.parts.length === 1 && !b.ending)
          return expansion(a, b, 65, 'This first name matches one full name.')
        if (a.parts.length === 2 && a.last === b.last)
          return expansion(a, b, 89, 'Same first and last names, one omits the middle name.')
        return
      }
      const single = a.parts.length === 1
      if (!single && a.first !== b.first && a.last !== b.last) return
      const different = []
      for (let i = 0; i < a.parts.length; i++) if (a.parts[i] !== b.parts[i]) different.push(i)
      if (!different.length) return
      const i = different[0]
      const [short, full] = a.parts[i].length <= b.parts[i].length ? [a, b] : [b, a]
      const initials = (j) => short.parts[j].length === 1 && full.parts[j].length > 1 &&
        full.parts[j].startsWith(short.parts[j])
      if (!single && different.every(initials) && a.parts.some((part, j) => part === b.parts[j] && part.length >= 2))
        return expansion(short, full, 80, 'The initials match and the other name parts agree.')
      if (different.length !== 1) return
      const x = short.parts[i], y = full.parts[i]
      if (!single && i === 0 && a.last.length >= 2 && shortFor(x, y))
        return expansion(short, full, 82, 'Same surname and a possible short form of the first name.')
      const reason = typo(x, y, single)
      if (reason && !together(a, b)) add(a, b, 75, reason)
    }
    for (let i = 0; i < profiles.length; i++)
      for (let j = i + 1; j < profiles.length; j++) compare(profiles[i], profiles[j])
    for (const [short, possible] of candidates) {
      // An unsuffixed name is still ambiguous when a relative uses Jr., III, etc.
      const family = !short.han && short.parts.length === 1 &&
        profiles.some((p) => p.first === short.first && p.ending !== short.ending)
      const ambiguous = possible.length > 1 || family
      const specific = ambiguous ? possible.filter(({ full }) => sharedContact(short, full)) : possible
      if (specific.length !== 1) continue
      const { full, rank, reason } = specific[0]
      if (rank < 90 && together(short, full)) continue
      add(short, full, rank, ambiguous ? 'Matching name and a shared contact distinguish this entry.' : reason, full)
    }
    return ranked.sort((a, b) => b.rank - a.rank).map(({ names, reason }) => ({ names, reason }))
  }
  return { find }
})()
if (typeof window !== 'undefined') window.PeopleSuggestions = PeopleSuggestions
if (typeof module !== 'undefined') module.exports = PeopleSuggestions
