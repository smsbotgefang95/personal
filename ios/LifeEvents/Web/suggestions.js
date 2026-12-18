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

// The visible story array is replaced on each journal rebuild. Keep the index
// in memory only and never send journal text to a service.
const JournalTagSuggestions = (() => {
  const indexes = new WeakMap()
  const clean = text => text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')
  // These are clues, never new tags. Match only keys already in the picker.
  const clues = {
    travel:'traveling|travelling|vacation|flight|airport|itinerary|旅行|旅游|机场|航班|行程',
    cooking:'recipe|cooked|baking|baked|烹饪|做饭|做菜|食谱|烘焙',
    reading:'read a book|finished reading|novel|audiobook|读书|阅读|看书|读完',
    exercise:'workout|gym|jogging|treadmill|yoga|锻炼|跑步|健身|瑜伽|运动',
    humor:'funny|hilarious|joke|笑话|搞笑|笑死|幽默|哈哈哈',
    sleep:'insomnia|slept|bedtime|失眠|睡眠|睡觉',
    dream:'dreamt|dreamed|做梦|梦见',
    english:'英语|英文', chinese:'中文|汉语|普通话',
    movie:'film|cinema|电影', music:'concert|音乐|演唱会',
    family:'家人|家庭', 家庭:'family', 旅行:'travel|vacation|flight',
    gratitude:'grateful|thankful|感恩', writing:'wrote|写作', shopping:'购物|买东西',
  }
  const stop = new Set('the and that this with from have for was had are you she they not but today yesterday about what when our his her some then were just would into there very also 我们 他们 今天 这个 一个 自己 没有 觉得 时候 还是 因为 所以 就是 但是'.split(' '))
  function terms(text) {
    const words = new Set()
    for (const part of text.match(/\p{Script=Han}+|[\p{Script=Latin}\d]+/gu) || []) {
      if (/\p{Script=Han}/u.test(part)) {
        const chars = Array.from(part)
        for (let i=1;i<chars.length;i++) words.add(chars[i-1]+chars[i])
      } else if (part.length>=3 && /[a-z]/.test(part)) words.add(part)
    }
    for (const word of stop) words.delete(word)
    return words
  }
  function build(stories) {
    const postings = new Map(), sizes = new Map()
    for (const x of stories) {
      if (!x.journal || !x.entryTags.length) continue
      const words = terms(clean([x.raw.title,x.note].join(' ').slice(0,4000)))
      sizes.set(x,words.size)
      for (const word of words) {
        if (!postings.has(word)) postings.set(word,[])
        postings.get(word).push(x)
      }
    }
    indexes.set(stories,{postings,sizes})
    return indexes.get(stories)
  }
  function matches(text, phrase) {
    if (phrase.length<2) return false
    if (/\p{Script=Han}/u.test(phrase)) return text.includes(phrase)
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
    return new RegExp('(?:^|[^a-z0-9])'+escaped+'(?:$|[^a-z0-9])').test(text)
  }
  function find(stories, names, id, content) {
    const text = clean(content.slice(0,8000))
    if (!text) return []
    const scores = new Map()
    for (const name of names) {
      const key = clean(name)
      const spaced = clean(name.replace(/([a-z])([A-Z])/g,'$1 $2'))
      if (matches(text,key) || (spaced!==key && matches(text,spaced)))
        scores.set(key,100)
      else if (Object.hasOwn(clues,key) && clues[key].split('|').some(term=>matches(text,term)))
        scores.set(key,70)
    }
    // Ignore common vocabulary. Require multiple shared words and prefer
    // independent support from several journals over a single long entry.
    const {postings,sizes} = indexes.get(stories) || build(stories)
    const overlap = new Map(), support = new Map(), signals = new Map()
    const query = terms(text)
    for (const word of query) {
      const entries = postings.get(word)
      if (!entries || entries.length>Math.max(4,stories.length*0.06)) continue
      const frequency = new Map()
      let total = 0
      for (const x of entries) if (x.id!==id) {
        overlap.set(x,(overlap.get(x)||0)+1)
        total++
        for (const tag of x.entryTags) {
          const key = clean(tag)
          frequency.set(key,(frequency.get(key)||0)+1)
        }
      }
      // A recurring phrase can identify a topic even across unrelated stories.
      for (const [key,n] of frequency) if (n>=3 && n/total>=0.7)
        signals.set(key,(signals.get(key)||0)+Math.min(8,n))
    }
    for (const [x,count] of overlap) if (count>=3 && count/Math.sqrt(sizes.get(x)*query.size)>=0.08) for (const tag of x.entryTags) {
      const key = clean(tag)
      support.set(key,(support.get(key)||0)+Math.min(5,count))
    }
    for (const [key,n] of signals) if (n>=5)
      scores.set(key,(scores.get(key)||0)+Math.min(60,30+n))
    for (const [key,weight] of support) if (weight>=4)
      scores.set(key,(scores.get(key)||0)+Math.min(30,weight))
    return names.filter(n=>scores.has(clean(n))).sort((a,b)=>scores.get(clean(b))-scores.get(clean(a)))
  }
  return {find}
})()
