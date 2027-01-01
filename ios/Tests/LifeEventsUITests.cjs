function lessonDraft(){
  return JSON.stringify({['focus:fwEvening:'+balanceDate(0)]:{fields:{answer4:'Earlier lesson'},carry:[],areas:[],originalAreas:[],id:'',base:null}})
}
function editReflection(select) {
  const el=select('#fw-form textarea')
  el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
}
// NODE_PATH=<test-prefix>/node_modules NODE_OPTIONS=--max-old-space-size=4096 node --test ios/Tests/LifeEventsUITests.cjs
// Requires jsdom 26.1.0. Never starts a network request or accesses a device cache.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { JSDOM } = require('jsdom')
function chooseBulkAction(select,mode) {
  const menu=select('#tm-action')
  assert.equal(menu.hidden,false)
  menu.value=mode
  menu.dispatchEvent(new menu.ownerDocument.defaultView.Event('input',{bubbles:true}))
}
const copy = (x) => JSON.parse(JSON.stringify(x))
const read = (file) => fs.readFileSync(path.join(__dirname, '../LifeEvents/Web', file), 'utf8')
const lifeAreaOrder = ['Health','Intellectual','Emotional','Spiritual','Character','Love','Parent','Social','Career','Financial','Quality of Life','Life Vision']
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
async function screen(t, phone, drafts, tagCatalog, mac = false, landing = false) {
  let revision = 1,
    cache = null
  const bridge = { pushes: [], offline: false, drafts }
  let data = {
    events: copy(fixtures),
    ...(tagCatalog ? {tagCatalog} : {}),
    reflections: {},
    deletedImportIds: [],
    topicOrderByArea: {},
    hiddenTopicRows: { Social: ['Hidden'] },
  }
  const dom = new JSDOM(read('index.html'), { runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window
  const interval = w.setInterval.bind(w)
  w.setInterval = (fn, delay, ...args) => {
    if (fn.name === 'checkTimelineRevision') {
      bridge.tick = fn
      bridge.interval = delay
      return 0
    }
    return interval(fn, delay, ...args)
  }
  // jsdom 26 lacks the native dialog methods used by the tag browser.
  w.HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  w.HTMLDialogElement.prototype.close ??= function () { this.open = false }
  t.after(() => w.close())
  Object.defineProperty(w.navigator, 'platform', {value:phone ? 'iPhone' : 'MacIntel'})
  if (phone) Object.defineProperty(w.navigator, 'userAgent', {value:'Mozilla/5.0 (iPhone)'})
  w.matchMedia = (query) => ({ matches: phone && query.includes('max-width'), addEventListener() {} })
  w.ResizeObserver = class {
    disconnect() {}
    observe() {}
  }
  w.HTMLElement.prototype.scrollIntoView = () => {}
  if (mac) w.lifeMacPicker = true
  w.webkit = {
    messageHandlers: {
      journal: {
        async postMessage(input) {
          if(['dailyLayout','homeLayout'].includes(input.op)){bridge[input.op]=copy(input.layout);return true}
          const msg = copy(input)
          if(msg.op==='timelineContext'){bridge.timelineContext=msg.editable;return true}
          if(msg.op==='searchPlace'){bridge.search=msg;return bridge.places || []}
          if(msg.op==='memoryMap'){bridge.map=msg;return true}
          if(msg.op==='openItinerary'){bridge.opened=msg.url;return true}
          if(['joyActivities','businessTotals','shoppingPreferences','healthActivities'].includes(msg.op)){(bridge.reports??=[]).push(msg);return bridge[msg.op]}
          if(msg.op==='localHealth'){
            const all=bridge.vault??={}
            if(msg.mode==='open'){
              if(bridge.deny)throw Error('locked')
              return {records:copy(all)}
            }
            if(msg.mode==='remove')delete all[msg.id]
            if(msg.mode==='draft')all['draft:'+msg.id]=msg.value
            if(['save','discard'].includes(msg.mode))delete all['draft:'+msg.id]
            if(msg.mode==='save'){
              const id='h'+Object.keys(all).length
              all[id]={...msg.value,id,created:id}
            }
            return {ok:true}
          }
          if(msg.op==='financeAccess')return {ok:!bridge.deny,locked:!!bridge.deny}
          if(msg.op==='timeTotals'){bridge.reads=(bridge.reads||0)+1;return bridge.totals}
          if(msg.op==='bookPDF'){bridge.pdf=msg.payload;return {ok:true}}
          if(msg.op==='bookArchive'){bridge.archive=msg.payload;return {ok:true}}
          if(msg.op==='patterns') return {ok:true,keys:[]}
          if (msg.op === 'read') return { paired: true, cache: copy(cache), drafts: bridge.drafts }
          if (msg.op === 'service' && msg.kind === 'history' && bridge.versions) {
            bridge.historyId = msg.id
            return {status:200,value:{revision,versions:bridge.versions}}
          }
          if (msg.op === 'service' && msg.kind === 'code') {
            return { status: 200, value: { code: '01234567', seconds: 120 } }
          }
          if (msg.op === 'drafts') {
            bridge.drafts = msg.value
            return { ok: true }
          }
          if (msg.op === 'write') {
            if (bridge.failWrite) throw Error('storage unavailable')
            cache = msg.serialized ? JSON.parse(msg.serialized) : msg.cache
            return { ok: true }
          }
          if (bridge.offline) return { status: 0 }
          if (msg.op === 'watch') return {status:200,value:bridge.dashboard}
          if (msg.op === 'event') {
            bridge.change = copy(msg)
            const next = copy(data)
            next.events[msg.index] = msg.event
            const answer = await w.webkit.messageHandlers.journal.postMessage({op:'push',revision:msg.revision,data:next})
            return answer.status === 200 ? {status:200,value:{revision:answer.revision}} : answer
          }
          if (msg.op === 'dashboard') return {status:200, value:bridge.dashboard}
          if (msg.op === 'push') {
            bridge.pushes.push(copy(msg))
            if (bridge.beforePush) {
              bridge.beforePush(data)
              bridge.beforePush = null
              revision++
            }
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
    // Exercise history restoration independently of the removed page buttons.
    if(a==='back' && !action(a,v))return click('legacyTool',['back'])
    if(a==='year' && !action('year'))await click('reviews')
    if(a==='guide' && !action(a,v))return click('legacyTool',['guide',v])
    // Exercise retired tools through their existing action handlers, independent of Dashboard navigation.
    if (a === 'legacyTool') {
      const [name,ref='']=v
      const button=w.document.createElement('button')
      button.dataset.do=name
      button.dataset.value=ref
      select('main').append(button)
      button.click()
      button.remove()
      return settle()
    }
    // Exercise saved legacy relationship sections without restoring the old menu.
    if (a === 'legacyRelationshipSection') {
      const button = w.document.createElement('button')
      button.dataset.do = 'rcPage'
      button.dataset.value = v
      select('main').append(button)
      button.click()
      button.remove()
      return settle()
    }
    // Exercise the legacy memory editor independently of the Journal shortcut.
    if (a === 'legacyNew') {
      const button = w.document.createElement('button')
      button.dataset.do = 'new'
      button.dataset.value = ''
      select('main').append(button)
      button.click()
      button.remove()
      return settle()
    }
    if (a === 'choose') {
      const input = select('#le-area-query')
      input.focus()
      input.click()
      const option = [...select('#le-area-options').children].find(o => o.lastElementChild.textContent === v)
      assert.ok(option, 'Missing Life Area ' + v)
      option.click()
      return settle()
    }
    const el = a === 'entryText' ? select('.le-entry-text') : action(a, v)
    assert.ok(el, 'Missing button ' + a)
    // jsdom will click buttons inside closed details. Use their visible summaries first.
    const groups = []
    for (let group = el.closest('details'); group; group = group.parentElement.closest('details')) {
      if (!group.open && (group.matches('.lc-disclosure') || a === 'fwLayout')) groups.unshift(group)
    }
    for (const group of groups) {
      group.querySelector('summary').click()
      assert.ok(group.open)
      await new Promise(resolve => w.setTimeout(resolve, 0))
    }
    el.click()
    await settle()
  }
  const field = (name, value) => {
    select('[name="' + name + '"]').value = value
  }
  bridge.resume = async () => {
    w.dispatchEvent(new w.CustomEvent('journal-command', { detail: 'active' }))
    await settle()
  }
  bridge.publish = change => {
    change(data)
    revision++
    bridge.dashboard = {server:revision,device:'mac',now:100,rows:{iphone:{checked:99}}}
  }
  const remote = async (change) => {
    bridge.publish(change)
    await bridge.resume()
  }
  await settle()
  if (!landing) await click('timeline')
  return { select, click, field, action, remote, bridge, data: () => data, cache: () => cache }
}

async function openOldResults(click){
  await click('legacyTool',['fwOpen','fwTrack:'+balanceDate(0)])
}
async function setOldResult(click,select,status){
  select('#fw-item-0 [name=status]').value=status
  await click('fwStatus','0')
}
async function openDashboardTools(click) {
  await click('dashboard')
}

function displayedDetail(select) {
  const detail = select('.le-detail').cloneNode(true)
  detail.querySelectorAll('[hidden], textarea, input').forEach(node => node.remove())
  return detail.textContent
}

for (const phone of [true,false]) test('Writing page keeps tools accessible and reveals required details, phone='+phone, async t => {
  const {select,click,field,data,remote} = await screen(t,phone,undefined,undefined,!phone)
  await remote(d => { d.tagCatalog = [{name:'Health Issues',area:'Health'}] })
  await click('compose')
  const tool = name => select('[data-page="'+name+'"]')
  assert.equal(select('[name=title]').ownerDocument.activeElement,select('[name=title]'))
  assert.ok(select('.page-options').hidden)
  assert.equal(tool('camera'),null)
  assert.equal(tool('audio'),null)
  assert.ok(tool('photo'))
  assert.ok(select('.le-stream .le-new-note .le-story-heading input[name=title]'))
  assert.ok(select('.le-new-note time').dateTime)
  assert.equal(select('[data-page=format]'),null)
  assert.deepEqual(Array.from(select('.le-new-note .le-entry-actions').querySelectorAll('button'), el => el.textContent),
    ['Add photo','Location','Additional details'])
  assert.ok(select('.page-summary [data-summary=tags]'))
  assert.ok(select('.page-summary [data-summary=people]'))
  assert.equal(select('.le-format').hidden,true)
  tool('date').click()
  assert.equal(select('.le-format').hidden,true)
  assert.equal(select('[name=date]').closest('.le-pair').hidden,false)
  tool('place').click()
  field('journalPlace','Clarksburg')
  select('[name=showOnLifeChart]').click()
  field('title','Morning')
  field('notes','A walk')
  await click('save')
  assert.equal(select('.page-options').hidden,false)
  assert.ok(select('.page-options .le-error').textContent)
  assert.equal(tool('areas'),null)
  assert.equal(tool('tags').getAttribute('aria-expanded'),'true')
  const w = tool('people').ownerDocument.defaultView
  w.HTMLDialogElement.prototype.showModal = function(){ this.open=true }
  w.HTMLDialogElement.prototype.close = function(value){ this.returnValue=value; this.open=false; this.dispatchEvent(new w.Event('close')) }
  const finish = name => {
    const dialog = w.document.querySelector('dialog.lp-browser[open]')
    assert.ok(dialog)
    assert.equal(!!dialog.querySelector('#le-people'), name === 'people')
    assert.ok(!dialog.querySelector('[name=notes],[name=title],#le-tag-tags'))
    dialog.querySelector('.lp-top button').click()
    assert.ok(!dialog.isConnected)
  }
  assert.equal(tool('mood'),null)
  for (const name of ['more']) {
    tool(name).click()
    assert.equal(tool(name).getAttribute('aria-expanded'),'true')
    tool(name).click()
    assert.ok(select('.page-options').hidden)
  }
  select('.page-summary [data-summary=tags]').click()
  finish('tags')
  chooseSavedTag(select,'Health Issues','Health Issues')
  select('.page-summary [data-summary=people]').click()
  assert.ok(select('dialog #le-person-options [role=option]'))
  const picker = peoplePicker(select)
  picker.search('Test person')
  picker.key('Enter')
  finish('people')
  for (const [name, values] of [['tags',['Health','#Health Issues']],['people',['Test person']]]) {
    const shortcut = select('.page-summary .le-icon[data-summary="'+name+'"]')
    assert.equal(shortcut.getAttribute('aria-label'),tool(name).title)
    const icon = shortcut.querySelector('svg[aria-hidden=true] path')
    assert.equal(icon.getAttribute('d'),tool(name).querySelector('path').getAttribute('d'))
    const row = shortcut.closest('.le-link-row')
    const labels = [...row.querySelectorAll(name === 'tags' ? '.le-trail button' : '.le-person')]
    assert.deepEqual(labels.map(el => el.textContent),values)
    for (const control of [shortcut,...labels]) {
      assert.equal(control.dataset.summary,name)
      assert.equal(control.hasAttribute('data-do'),false)
      control.click()
      assert.equal(tool(name).getAttribute('aria-expanded'),'true')
      finish(name)
    }
  }
  assert.match(select('.page-summary').textContent,/Location · Clarksburg/)
  await click('save')
  const saved = data().events.at(-1)
  assert.equal(saved.showOnLifeChart,true)
  assert.equal(saved.journalPlace,'Clarksburg')
  assert.equal(saved.entryTags,'Health Issues')
  assert.equal(saved.people,'Test person')
  assert.ok(select('[data-timeline-body="'+saved.id+'"]'))
  assert.equal(select('#le-editor'),null)
})

for (const phone of [true,false]) test('Life event writing page preserves dates and optional tags '+phone, async t => {
  const {select,click,field,data} = await screen(t,phone)
  await click('legacyNew')
  const tool = name => select('[data-page="'+name+'"]')
  assert.ok(select('.page-options').hidden)
  tool('date').click()
  assert.equal(select('.event-dates').hidden,false)
  field('date','2026-04-10')
  field('endDate','2026-04-12')
  field('entryTime','10:45')
  tool('place').click()
  field('journalPlace','Clarksburg')
  field('notes','Walk')
  tool('tags').click()
  await click('choose','Health')
  await click('save')
  const item = data().events.at(-1)
  assert.equal(item.endDate,'2026-04-12')
  assert.equal(item.entryTime,'10:45')
  assert.equal(item.journalPlace,'Clarksburg')
  assert.equal(item.notes,'Walk')
})

// Use the UUID filenames that JournalMedia.store returns after a file is picked.
const photoFile = 'A0000000-1111-4222-8333-444444444444.png'
const audioFile = 'B0000000-1111-4222-8333-444444444444.wav'
function attachmentPreviews(select) {
  return Array.from(select('.page-previews').querySelectorAll('button[data-media]'),
    button => [button.dataset.media,button.getAttribute("aria-label") ?? button.textContent])
}
async function saveWithAttachments({select,click,field,data},kind,files) {
  field('title','Media')
  field('notes','Test')
  if (kind==='write') chooseSavedTag(select,'Custom','Custom')
  else await click('choose','Health')
  await click('save')
  assert.deepEqual(data().events.at(-1).journalFiles,files)
}

for (const kind of ['write','new']) test('Mac attachment picker handles cancel, retry and save for '+kind, async t => {
  const ui = await screen(t,false)
  const {select,click} = ui
  if (kind === "write") await ui.remote(d => { d.tagCatalog = [{name:"Custom",area:"Health"}] })
  const w = select('main').ownerDocument.defaultView
  w.lifeMacPicker = true
  w.HTMLDialogElement.prototype.showModal = function () { this.open=true }
  w.HTMLDialogElement.prototype.close = function () { this.open=false; this.onclose?.() }
  const bridge = w.webkit.messageHandlers.journal
  const send = bridge.postMessage.bind(bridge)
  const calls = []
  let reply
  bridge.postMessage = async input => {
    if (input.op !== 'pickAttachment') return send(input)
    calls.push(input.audio)
    return reply
  }
  await click(kind === 'write' ? 'compose' : 'legacyNew')
  const dialog = select('.page-capture')
  const choose = async value => {
    reply = value
    dialog.querySelector('.choose').click()
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(dialog.querySelector('.choose').disabled,false)
  }
  select('[data-page=photo]').click()
  await choose({cancelled:true})
  assert.ok(dialog.open && select('.page-extras').hidden)
  await choose({error:'size'})
  assert.match(dialog.querySelector('[role=status]').textContent,/12 MB/)
  assert.deepEqual(attachmentPreviews(select),[])
  const second = photoFile.replace('A','C')
  await choose({items:[{name:photoFile},{name:second}]})
  assert.ok(!dialog.open && !select('.page-extras').hidden)
  assert.deepEqual(attachmentPreviews(select),[[photoFile,'Photo 1'],[second,'Photo 2']])
  assert.equal(select('[data-page=audio]'),null)
  assert.deepEqual(calls,[false,false,false])
  await saveWithAttachments(ui,kind,[photoFile,second])
})

async function mergeScreen(t, phone) {
  const device = await screen(t, phone)
  const { select, click, remote } = device
  await remote((d) => {
    d.events[0].people = 'Test person， 小林, Lin'
    d.events[0].notes = 'Do not change 小林 in this note.'
    d.events[1].people = '  小林  '
    d.events[2].people = 'Lin, Lin Jr.'
    d.reflections['2024-04'] = 'A walk with 小林'
  })
  const original = copy(device.data())
  const press = async (id) => {
    const button = select('#lm-' + id)
    assert.ok(button, 'Missing merge button ' + id)
    button.click()
    await new Promise((done) => setImmediate(done))
  }
  const review = async () => {
    const search = select('#lm-search')
    const w = search.ownerDocument.defaultView
    for (const name of ['小林', 'Lin']) {
      search.value = name.slice(-1)
      search.dispatchEvent(new w.Event('input', { bubbles: true }))
      const box = select('#lm-names input[type="checkbox"][value="' + name + '"]')
      assert.ok(box, 'Missing merge candidate ' + name)
      box.click()
    }
    const keep = select('#lm-keep')
    keep.value = 'Lin'
    keep.dispatchEvent(new w.Event('change', { bubbles: true }))
    await press('review')
  }
  const preview = async () => {
    await click('people')
    await click('merge')
    await review()
    assert.ok(select('#lm-confirm'))
    assert.equal(device.bridge.pushes.length, 0)
    assert.deepEqual(device.cache().data, original)
  }
  return { ...device, original, press, review, preview }
}

for (const phone of [false, true]) {
  const platform = phone ? 'iPhone' : 'Mac'
  test(platform + ' previews, cancels, commits and undoes a merge in one push per confirmation', async (t) => {
    const { original, preview, click, press, bridge, data, cache, action } = await mergeScreen(t, phone)
    await preview()
    await click('back')
    assert.deepEqual(data(), original)
    assert.equal(bridge.pushes.length, 0)
    await preview()
    await press('confirm')
    assert.deepEqual(bridge.pushes.map((p) => p.revision), [2])
    const { peopleAliases, lastPeopleMerge, ...merged } = data()
    const expected = copy(original)
    expected.events[0].people = 'Test person, Lin'
    expected.events[1].people = 'Lin'
    assert.deepEqual(merged, expected)
    assert.deepEqual(peopleAliases, [['小林', 'Lin']])
    assert.equal(lastPeopleMerge.keep, 'Lin')
    assert.deepEqual([...lastPeopleMerge.names].sort(), ['Lin', '小林'])
    assert.equal(lastPeopleMerge.changes.length, 2)
    assert.deepEqual(cache().data, data())
    assert.deepEqual(cache().pending, [])
    assert.ok(action('person', 'Lin'))
    assert.equal(action('person', '小林'), null)
    await click('merge')
    await press('undo')
    assert.equal(bridge.pushes.length, 1)
    await press('confirm')
    assert.deepEqual(bridge.pushes.map((p) => p.revision), [2, 3])
    const { peopleAliases: aliases, lastPeopleMerge: undo, ...restored } = data()
    assert.deepEqual(restored, original)
    assert.deepEqual(aliases ?? [], [])
    assert.ok(!undo)
    assert.deepEqual(cache().data, data())
    assert.deepEqual(cache().pending, [])
    assert.ok(action('person', '小林'))
  })
}

test('a native merge cannot overwrite an entry another device changed after review', async (t) => {
  const { preview, press, original, bridge, data, cache } = await mergeScreen(t, false)
  await preview()
  bridge.beforePush = (d) => {
    d.events[0].people = 'Someone else'
    d.events[0].notes = 'Another edit'
  }
  bridge.beforePush(original)
  await press('confirm')
  assert.deepEqual(bridge.pushes.map((p) => p.revision), [2])
  assert.deepEqual(data(), original)
  assert.deepEqual(cache().data, original)
  assert.deepEqual(cache().pending, [])
})

test('a lost connection at confirmation does not queue a bulk merge for later', async (t) => {
  const { preview, press, original, bridge, data, cache } = await mergeScreen(t, true)
  await preview()
  bridge.offline = true
  await press('confirm')
  assert.deepEqual(cache().pending, [])
  assert.deepEqual(cache().data, original)
  bridge.offline = false
  await bridge.resume()
  assert.deepEqual(bridge.pushes, [])
  assert.deepEqual(data(), original)
})

test('an offline merge cannot join the queue or replace an unsynced bookmark', async (t) => {
  const { original, click, bridge, data, cache, select, review, press } = await mergeScreen(t, true)
  bridge.offline = true
  await click('bookmark', 'first')
  const pending = copy(cache().pending)
  assert.equal(pending.length, 1)
  await click('people')
  await click('merge')
  if (select('#lm-search')) await review()
  if (select('#lm-confirm')) await press('confirm')
  assert.deepEqual(cache().pending, pending)
  assert.deepEqual(cache().data, original)
  assert.deepEqual(data(), original)
  bridge.offline = false
  await bridge.resume()
  const expected = copy(original)
  expected.events[0].bookmarked = true
  assert.deepEqual(data(), expected)
  assert.deepEqual(cache().pending, [])
})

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
test('a merged alias cannot replace a separate active spelling when editing tags', async (t) => {
  const { remote, click, select, data } = await screen(t, true)
  await remote((d) => {
    d.peopleAliases = [['Pat', 'Patrick'], ['Paddy', 'Patrick']]
    d.events[0].people = 'pat'
    d.events[2].people = 'Patrick'
  })
  await click('read', 'first')
  await click('entryText')
  const { tags, key, search } = peoplePicker(select)
  assert.deepEqual(tags(), ['pat'])
  search('paddy')
  key('Enter')
  assert.deepEqual(tags(), ['pat', 'Patrick'])
  await click('save')
  assert.equal(data().events[0].people, 'pat, Patrick')
})
for (const phone of [false, true]) {
  const platform = phone ? 'iPhone' : 'Mac'
  test(platform + ' keeps selected people first and ranks remaining people by memory count', async t => {
    const {select,click,remote} = await screen(t,phone)
    await remote(d => {
      d.events[0].people = 'Zoe, Ben'
      d.events[1].people = 'Tara'
      d.events[2].people = 'Tara, amy, Chris'
    })
    await click('read','first')
    await click('entryText')
    const {search,options,tags} = peoplePicker(select)
    search('')
    const order = () => options().map(o => o.lastElementChild.textContent)
    assert.deepEqual(order().slice(0,2),['Ben','Zoe'])
    assert.equal(options()[0].getAttribute('aria-checked'),'true')
    assert.deepEqual(tags(),['Ben','Zoe'])
    options()[0].click()
    assert.deepEqual(tags(),['Zoe'])
    assert.equal(select('#le-person-options').hidden,false)
    assert.deepEqual(order().filter(n => ['Zoe','Ben','Tara','amy','Chris'].includes(n)),['Zoe','Tara','amy','Ben','Chris'])
    options().find(o => o.lastElementChild.textContent === 'Tara').click()
    assert.deepEqual(order().slice(0,2),['Tara','Zoe'])
  })
  test(platform + ' finds existing people and adds unique typed tags to a new memory', async (t) => {
    const { select, click, field, data, cache } = await screen(t, phone)
    await click('legacyNew')
    field('title', 'Shared walk')
    field('date', '2024-04-23')
    await click('choose','Health')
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
    await click('entryText')
    assert.deepEqual(peoplePicker(select).tags(), ['Test person', '小林'])
  })
  test(platform + ' saves people edits on Back, preserves original formatting and syncs only the edited memory', async (t) => {
    const { select, click, field, remote, data, cache } = await screen(t, phone)
    await remote((d) => {
      d.events[0].people = '  Test person ，   Alex Friend  '
      d.events[2].people = 'Test person, Pat Friend'
    })
    const before = copy(data().events)
    await click('read', 'first')
    await click('entryText')
    const original = peoplePicker(select)
    assert.deepEqual(original.tags(), ['Alex Friend', 'Test person'])
    select('#le-person-tags button[aria-label="Remove Test person"]').click()
    assert.deepEqual(original.tags(), ['Alex Friend'])
    await click('back')
    assert.equal(data().events[0].people, 'Alex Friend')
    await remote(d => { d.events[0].people = before[0].people })
    await click('entryText')
    assert.deepEqual(peoplePicker(select).tags(), ['Alex Friend', 'Test person'])
    field('notes', 'A longer walk')
    await click('save')
    assert.deepEqual(data().events[0], { ...before[0], notes: 'A longer walk' })
    await click('entryText')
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
  test(platform + ' bullets pasted lines without doubling the current marker', async (t) => {
    const { select, click } = await screen(t, phone)
    const doc = select('.le-story').ownerDocument
    doc.queryCommandSupported = (name) => name === 'insertText'
    await click('legacyNew')
    const box = select('.le-note-editor')
    assert.equal(select('[name=title]').getAttribute('placeholder'), 'Title')
    assert.equal(select('[name=notes]').hasAttribute('placeholder'), false)
    assert.equal(box.hasAttribute('data-placeholder'), false)
    assert.ok(select('.lp-browse'))
    for (const id of ['#le-person-query']) {
      assert.equal(select(id).hasAttribute('placeholder'), false)
    }
    assert.ok(box.classList.contains('le-event-editor'))
    assert.equal(box.getAttribute('aria-label'), 'Event')
    const row = box.firstChild
    function paste(prefix, text, suffix = '') {
      row.textContent = prefix + suffix
      const range = doc.createRange()
      if (row.firstChild) range.setStart(row.firstChild, prefix.length)
      else range.setStart(row, 0)
      range.collapse(true)
      const selection = doc.defaultView.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      let inserted
      doc.execCommand = (command, _, value) => {
        assert.equal(command, 'insertText')
        inserted = value
      }
      const event = new doc.defaultView.Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'clipboardData', { value: { getData: () => text } })
      box.dispatchEvent(event)
      assert.ok(event.defaultPrevented)
      return prefix + inserted
    }
    assert.equal(paste('', '聚餐'), '• 聚餐')
    assert.equal(paste('', '• Already marked'), '• Already marked')
    assert.equal(paste('• ', '• One'), '• One')
    assert.equal(paste('• ', 'One'), '• One')
    assert.equal(paste('', 'Before ', 'existing text'), 'Before ')
    assert.equal(paste('', '   '), '   ')
    assert.equal(paste('', '聚餐\r\n  • Already marked\n\nThird'), '• 聚餐\n• Already marked\n\n• Third')
    assert.equal(paste('• ', '• Fourth\nFifth'), '• Fourth\n• Fifth')
    assert.equal(paste('• Existing', 'One\nTwo'), '• Existing\n• One\n• Two')
    assert.equal(paste('• Existing', ' text'), '• Existing\n• text')
    assert.equal(paste('• 聚餐', '• 交谈'), '• 聚餐\n• 交谈')
    assert.equal(paste('• Existing', ' text', ' here'), '• Existing text')
    assert.equal(paste('Plain', ' text'), 'Plain text')
    assert.equal(paste('', '- One\n* Two\n3. Three'), '- One\n* Two\n3. Three')
  })

  test(platform + ' starts an empty note with one bullet after input commits', async (t) => {
    const { select, click } = await screen(t, phone)
    const doc = select('.le-story').ownerDocument
    doc.queryCommandSupported = (name) => name === 'insertText'
    await click('legacyNew')
    const box = select('.le-note-editor')
    const notes = select('[name="notes"]')
    const row = box.firstChild
    const input = (text, inputType = 'insertText', isComposing = false) => {
      row.textContent = text
      box.dispatchEvent(new doc.defaultView.InputEvent('input', { inputType, isComposing }))
    }
    assert.equal(notes.value, '')
    input('zhong', 'insertCompositionText', true)
    assert.equal(row.textContent, 'zhong')
    row.textContent = '中'
    box.dispatchEvent(new doc.defaultView.CompositionEvent('compositionend'))
    assert.equal(notes.value, '• 中')
    input('• 中文')
    assert.equal(notes.value, '• 中文')
    input('', 'deleteContentBackward')
    input('• Already marked')
    assert.equal(notes.value, '• Already marked')
    input('', 'deleteContentBackward')
    input('A')
    assert.equal(notes.value, '• A')
    assert.ok(row.classList.contains('le-bulleted'))
  })

  test(platform + ' gives each Notes bullet an independent paragraph and saves plain text', async (t) => {
    const { select, click, remote, data } = await screen(t, phone)
    const source = '• 庆祝乔迁之喜\n  • 在家里请朋友吃饭\n\n• Another long line'
    await remote((d) => { d.events[0].notes = source })
    const doc = select('.le-story').ownerDocument
    doc.queryCommandSupported = (name) => name === 'insertText'
    const rows = doc.querySelectorAll('[data-timeline-body="first"] > div')
    assert.deepEqual(Array.from(rows, row => row.textContent), source.split('\n'))
    assert.equal(rows[2].classList.contains('le-blank-row'), true)
    await click('read', 'first')
    await click('entryText')
    const box = select('.le-note-editor')
    assert.equal(box.querySelectorAll(':scope > .le-bulleted').length, 3)
    assert.equal(box.children[1].textContent, '• 在家里请朋友吃饭')
    assert.equal(select('[name="notes"]').value, source)
    box.lastChild.textContent += ' <test>'
    box.dispatchEvent(new doc.defaultView.InputEvent('input', { bubbles: true }))
    await click('save')
    assert.equal(data().events[0].notes, source.replace('  •', '•') + ' <test>')
  })

  test(platform + ' continues Notes bullets on Return and exits an empty bullet', async (t) => {
    const { select, click, data } = await screen(t, phone)
    await click('read', 'first')
    await click('entryText')
    const notes = select('[name="notes"]')
    function enter(type) {
      notes.setRangeText('\n', notes.selectionStart, notes.selectionEnd, 'end')
      notes.dispatchEvent(new notes.ownerDocument.defaultView.InputEvent('input', { inputType: type }))
    }
    notes.value = '聚餐'
    enter('insertLineBreak')
    assert.equal(notes.value, '聚餐\n• ')
    assert.equal(notes.selectionStart, notes.value.length)
    enter('insertParagraph')
    assert.equal(notes.value, '聚餐\n')
    notes.value = '聚餐• 交谈'
    notes.setSelectionRange(2, 2)
    enter('insertLineBreak')
    assert.equal(notes.value, '聚餐\n• 交谈')
    notes.setSelectionRange(5, 5)
    enter('insertParagraph')
    assert.equal(notes.value, '聚餐\n• \n• 交谈')
    await click('save')
    assert.equal(data().events[0].notes, notes.value)
  })

  test(platform + ' journal navigation and real save handlers', async (t) => {
    const { select, click, field, data, cache, action, remote } = await screen(t, phone)
    await remote(db => { db.reflections['2024-04'] = 'Another walk together' })
    assert.ok(select('.le-stream .le-story'))
    assert.equal(select('.le-flash, .le-reflect, .le-rail'), null)
    assert.equal(select('#le-period').value, '2024-04')
    assert.equal(cache().stats.visible, 3)
    assert.equal(select('.le-story b'), null)
    const body = select('[data-timeline-body="first"]')
    assert.equal(body.getAttribute('contenteditable'), 'true')
    assert.deepEqual(Array.from(body.children, row => row.textContent), ['中文', 'Testing'])
    assert.equal(data().events[0].notes, '中文\nTesting')
    assert.equal(select('nav').parentElement.matches('.le-top'), !phone)
    await click('bookmark', 'first')
    assert.equal(data().events[0].bookmarked, true)
    await click('read', 'first')
    await click('entryText')
    field('notes', 'Hike\n徒步')
    await click('save')
    assert.equal(data().events[0].notes, 'Hike\n徒步')
    assert.equal(data().events[0].extra, 42)
    await click('lesson', 'first')
    field('lesson', 'Leave early')
    await click('save')
    assert.equal(data().events[0].lesson, 'Leave early')
    await click('back')
    assert.ok(select('.le-stream'))
    assert.equal(select('[data-do=reflect]'), null)

    assert.equal(data().reflections['2024-04'], 'Another walk together')
    await click('people')
    await click('person', 'Test person')
    await click('read', 'older')
    const row = select('[data-timeline-body="older"]').closest('article')
    await click('area', row.querySelector('[data-do="area"]').dataset.value)
    assert.ok(action('read', 'older'), 'Open the life area in the year of the selected memory')
    await click('back')
    await click('back')
    await click('back')
    await click('year')
    await click('legacyTool',['compare'])
    assert.notEqual(select('#le-first').value, select('#le-second').value)
    await click('back')
    await click('legacyNew')
    field('title', 'Morning in the park')
    field('date', '2024-04-23')
    await click('save')
    assert.ok(select('.le-error').textContent)
    await click('choose','Health')
    await click('choose','Social')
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
    await click('entryText')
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

for (const phone of [false, true]) {
  test((phone ? 'iPhone' : 'Mac') + ' reviews and reverses a person rename', async (t) => {
    const { select, click, press, bridge, data, original } = await mergeScreen(t, phone)
    await click('people')
    await click('person', '小林')
    await click('rename')
    const input = select('#lm-custom')
    assert.equal(input.value, '小林')
    for (const name of ['Lin', 'Lin Chen']) {
      input.value = name
      input.dispatchEvent(new input.ownerDocument.defaultView.Event('input'))
      await press('review')
      if (name === 'Lin') assert.match(select('#lm-error').textContent, /another person/)
    }
    assert.equal(bridge.pushes.length, 0)
    await press('confirm')
    assert.equal(data().events[0].people, 'Test person, Lin Chen, Lin')
    assert.equal(data().events[1].people, 'Lin Chen')
    assert.equal(data().events[0].notes, original.events[0].notes)
    await click('merge')
    await press('undo')
    await press('confirm')
    assert.deepEqual(data().events, original.events)
  })
}

// Synthetic suggestions use the same in-memory bridge as the merge tests above.
async function suggestionScreen(t, phone) {
  const device = await screen(t, phone)
  const { select, click, remote } = device
  await remote((d) => {
    d.events[0].people = 'Jamie Lane, Robin Woods'
    d.events[1].people = 'JAMIE LANE'
    d.events[1].notes = 'JAMIE LANE · 保留原文'
    d.events[2].people = 'Emery Bell'
    d.events[3].people = 'ROBIN WOODS'
    d.events.push({ id: 'archived', area: 'Social', date: '2021-06-01', archived: true, people: 'EMERY BELL' })
    d.reflections['2024-04'] = 'A walk with Jamie Lane'
  })
  const original = copy(device.data())
  const press = async (selector) => {
    const button = select(selector)
    assert.ok(button, 'Missing suggestion control ' + selector)
    button.click()
    await new Promise((done) => setImmediate(done))
  }
  const pair = '#lm-suggestions .lm-match'
  const preview = async () => {
    await press(pair + ' [data-pair]')
    const selected = [...select('#lm-names').querySelectorAll('input[type="checkbox"]:checked')]
    assert.deepEqual(selected.map((el) => el.value).sort(), ['JAMIE LANE', 'Jamie Lane'])
    const keep = select('#lm-keep')
    keep.value = 'Jamie Lane'
    keep.dispatchEvent(new keep.ownerDocument.defaultView.Event('change', { bubbles: true }))
    await press('#lm-review')
    assert.ok(select('#lm-confirm'))
    assert.deepEqual(device.bridge.pushes, [], 'Selecting or reviewing a suggested pair must not write')
    assert.deepEqual(device.cache().data, original)
  }
  await click('people')
  await click('merge')
  assert.ok(select(pair), 'Expected a suggestion for the two visible spellings')
  assert.match(select(pair).textContent, /Jamie Lane/)
  assert.match(select(pair).textContent, /JAMIE LANE/)
  assert.equal(select('#lm-suggestions').querySelectorAll('.lm-match').length, 1)
  assert.doesNotMatch(select('#lm-suggestions').textContent, /ROBIN WOODS|EMERY BELL/)
  assert.deepEqual(device.bridge.pushes, [])
  return { ...device, original, press, pair, preview }
}

for (const phone of [false, true]) {
  const platform = phone ? 'iPhone' : 'Mac'
  test(platform + ' suggested pair replaces manual selections, previews, cancels, merges and undoes', async (t) => {
    const { original, select, preview, press, click, bridge, data, cache } = await suggestionScreen(t, phone)
    await press('#lm-names input[value="Robin Woods"]')
    await preview()
    await click('back')
    assert.deepEqual(data(), original)
    assert.deepEqual(bridge.pushes, [])
    await click('merge')
    await preview()
    await press('#lm-confirm')
    const expected = copy(original.events)
    expected[1].people = 'Jamie Lane'
    assert.deepEqual(data().events, expected)
    assert.deepEqual(data().reflections, original.reflections)
    assert.deepEqual(data().peopleAliases, [['JAMIE LANE', 'Jamie Lane']])
    assert.deepEqual(bridge.pushes.map((p) => p.revision), [2])
    await click('merge')
    assert.equal(select('#lm-suggestions .lm-match'), null)
    await press('#lm-undo')
    assert.equal(bridge.pushes.length, 1)
    await press('#lm-confirm')
    assert.deepEqual(bridge.pushes.map((p) => p.revision), [2, 3])
    assert.deepEqual(data().events, original.events)
    assert.deepEqual(data().peopleAliases ?? [], [])
    assert.deepEqual(cache().data, data())
    assert.deepEqual(cache().pending, [])
    await click('merge')
    assert.ok(select('#lm-suggestions .lm-match [data-pair]'))
  })
}

test('marking two people as different and restoring their suggestion never edits memories', async (t) => {
  const { original, pair, select, press, click, bridge, data, cache } = await suggestionScreen(t, true)
  await press(pair + ' [data-dismiss]')
  assert.deepEqual(bridge.pushes.map((p) => p.revision), [2])
  assert.deepEqual(data().events, original.events)
  assert.deepEqual(data().reflections, original.reflections)
  assert.deepEqual(data().peopleAliases ?? [], [])
  assert.deepEqual(cache().data, data())
  await click('back')
  await click('merge')
  assert.equal(select(pair), null)
  const dismissed = select('#lm-dismissed')
  assert.ok(dismissed)
  dismissed.open = true
  assert.match(dismissed.textContent, /Jamie Lane/)
  assert.match(dismissed.textContent, /JAMIE LANE/)
  await press('#lm-dismissed [data-restore]')
  assert.deepEqual(bridge.pushes.map((p) => p.revision), [2, 3])
  assert.ok(select(pair + ' [data-pair]'))
  assert.equal(select('#lm-dismissed [data-restore]'), null)
  assert.deepEqual(data().events, original.events)
  assert.deepEqual(data().reflections, original.reflections)
  assert.deepEqual(cache().data, data())
  assert.deepEqual(cache().pending, [])
})

test('a suggested merge reviewed before another device changed the names cannot overwrite it', async (t) => {
  const { original, preview, press, bridge, data, cache } = await suggestionScreen(t, false)
  await preview()
  bridge.beforePush = (d) => {
    d.events[1].people = 'Another person'
    d.events[1].notes = 'Changed on the phone'
  }
  bridge.beforePush(original)
  await press('#lm-confirm')
  assert.deepEqual(bridge.pushes.map((p) => p.revision), [2])
  assert.deepEqual(data(), original)
  assert.deepEqual(cache().data, original)
  assert.deepEqual(cache().pending, [])
})

test('iPhone keeps a single timeline and older memories remain searchable', async (t) => {
  const { select, click, action } = await screen(t, true)
  assert.ok(select('.le-stream'))
  assert.equal(select('.le-stream ~ .le-stream, .le-flash'), null)
  await click('search')
  assert.ok(action('read', 'older'))
})

function journalScreen(t, phone, drafts) {
  return screen(t, phone, drafts, [{name:'Health Issues',area:'Health'}])
}

async function chooseHealthTag(select) {
  assert.equal(select('#le-area-query'), null)
  const w = select("main").ownerDocument.defaultView
  w.HTMLDialogElement.prototype.showModal ??= function(){ this.open=true }
  w.HTMLDialogElement.prototype.close ??= function(){ this.open=false; this.dispatchEvent(new w.Event("close")) }
  const tags = select('[data-page="tags"]')
  if (tags) {
    tags.click()
    const dialog = select('dialog.lp-browser[open]')
    const option = [...dialog.querySelectorAll('.lp-groups button')].find(b => b.textContent === 'Health Issues')
    assert.ok(option)
    option.click()
    dialog.querySelector('.lp-top button').click()
  } else {
    chooseSavedTag(select,'Health Issues','Health Issues')
  }
  assert.match(select('#le-tag-tags').textContent,/Health › Health Issues/)
  await new Promise(resolve => setImmediate(resolve))
}

for (const phone of [true,false]) test('native draft stays local through restart and saves offline as a single classified journal entry phone='+phone, async (t) => {
  const first = await journalScreen(t, phone)
  await first.click('compose')
  first.field('title', 'Daily thoughts')
  first.field('notes', 'My private thoughts')
  await chooseHealthTag(first.select)
  assert.equal(first.bridge.pushes.length, 0)
  assert.ok(first.bridge.drafts)
  const { click, select, bridge, cache, data } = await journalScreen(t, phone, first.bridge.drafts)
  bridge.offline = true
  await click('compose')
  assert.equal(select('[name="title"]').value, 'Daily thoughts')
  assert.equal(select('[name="notes"]').value, 'My private thoughts')
  await click('save')
  assert.equal(bridge.drafts, '{}')
  assert.equal(cache().pending.length, 1)
  assert.equal(cache().pending[0].fields.entryType, 'journal')
  bridge.offline = false
  await bridge.resume()
  assert.equal(data().events.at(-1).area, 'Health')
  assert.equal(data().events.at(-1).notes, 'My private thoughts')
  assert.equal(data().events.length, fixtures.length + 1)
})


for (const phone of [true,false]) test('native recovery works without journal lock controls phone='+phone, async t => {
  const { click, select, bridge, cache } = await screen(t, phone)
  await click('sync')
  assert.equal(select('#le-delay, #le-lock, [data-do="verifyLock"]'), null)
  assert.ok(select('#le-backups'))
  await select('#le-code').onclick()
  assert.match(select('#le-code-result').textContent, /01234567/)
  await bridge.resume()
  assert.match(select('#le-code-result').textContent, /01234567/)
  assert.doesNotMatch(JSON.stringify(cache()), /01234567/)
  assert.equal(bridge.pushes.length, 0)
})

function changeControl(input, value) {
  input.value = value
  input.dispatchEvent(new input.ownerDocument.defaultView.Event('change', { bubbles: true }))
}

for (const phone of [true,false]) test('On this day is absent and memory details link a new reflection in both directions phone='+phone, async t => {
  const {remote, select, click, field, data, action} = await journalScreen(t, phone)
  const now = new Date()
  const date = String(now.getFullYear()-4) + '-' + [now.getMonth()+1,now.getDate()].map(n => String(n).padStart(2,'0')).join('-')
  await remote(d => {
    d.events[0].date = date
    d.events[3].date = date
    d.events.push({...d.events[0], id:'gone', archived:true})
  })
  assert.equal(select('.le-anniversary'), null)
  await click('read','first')
  assert.equal(action('respond','hidden'), null)
  assert.equal(action('respond','gone'), null)
  await click('respond','first')
  field('title','Looking back')
  field('notes','Remembering the walk')
  await chooseHealthTag(select)
  await click('save')
  const reflection = data().events.at(-1)
  assert.deepEqual(reflection.linkedIds,['first'])
  await click('quick-more',reflection.id)
  select('.le-saved-links').open = true
  await click('read','first')
  assert.ok(select('[data-timeline-body=first]'))
  await click('quick-more','first')
  select('.le-saved-links').open = true
  assert.ok(action('read',reflection.id))
  await click('back')
  await remote(d => { d.events.at(-1).archived = true })
  await click('quick-more','first')
  select('.le-saved-links').open = true
  assert.equal(action('read',reflection.id),null)
})

test('Life Areas sort filtered badges and imported names without rewriting the primary area', async t => {
  const {remote, select, data} = await screen(t, false)
  const original = ['Social','Zoo','Life Vision','Emotional','Family','Intellectual','Character','Career']
  await remote(d => Object.assign(d.events[0], {area:'Social', areas:original}))
  const card = select('.le-story [data-do="read"][data-value="first"]').closest('.le-story')
  assert.deepEqual(Array.from(card.querySelectorAll('[data-do="area"]'), el=>el.textContent),
    ['Intellectual','Emotional','Character','Social','Career','Life Vision','Family','Zoo'])
  assert.deepEqual([...data().events[0].areas], original)
  assert.equal(data().events[0].area, 'Social')
})

for (const phone of [false, true]) test('New entry immediately follows Search phone='+phone, async t => {
  const {select} = await screen(t, phone)
  assert.ok(select('.le-tools [data-do=search] + [data-do=compose]:last-child'))
})

for (const phone of [false, true]) test('Life Areas navigation placement phone='+phone, async t => {
  const {select, click} = await screen(t, phone)
  assert.equal(select('nav').querySelector('[data-do=areas]'), null)
  assert.ok(select('.le-tools [data-do=areas][aria-label="Life Areas"] + [data-do=tagManager][aria-label="Tags"] + [data-do=people]'))
  assert.match(select('.le-tools [data-do=tagManager] svg path').getAttribute('d'), /^M[0-9]/)
  await click('areas')
  assert.ok(select('.le-tools [data-do=areas][aria-current=page]'))
  assert.ok(select('.le-stats'))
  assert.equal(select('.le-headrow').querySelector('[data-do=tagManager]'), null)
  await click('tagManager')
  assert.ok(select('[data-do=untagged]'))
  assert.equal(select('#le-journal').hasAttribute('data-child'), false)
  assert.deepEqual(Array.from(select('.le-tools').children, el => el.dataset.do),
    ['areas','tagManager','people','sync','search','compose'])
  assert.ok(select('.le-tools [data-do=tagManager][aria-current=page]'))
  assert.equal(select('.le-top').querySelectorAll('[aria-current=page]').length, 1)
  await click('tagManager')
  await click('back')
  assert.ok(select('.le-stats'))
  await click('tagManager')
  await click('tmAdd')
  assert.equal(select('.le-leading [data-do=back]'),null)
  await click('tmCancel')
  await click('timeline')
  assert.ok(select('.le-stream'))
})

test('Life areas keeps Character links after moving the row and hiding Apple Journal', async t => {
  const {remote, select, click, action} = await screen(t, false)
  await remote(d => { d.events[0].areas = ['Health', 'Apple Journal', 'Character', 'Life Vision'] })
  await click('areas')
  const labels = Array.from(select('.le-stats').querySelectorAll('.le-area-name'), el => el.textContent.trim())
  assert.deepEqual(labels, lifeAreaOrder)
  const paths = Array.from(select('.le-stats').querySelectorAll('.le-area-name svg path'), el => el.getAttribute('d'))
  assert.equal(new Set(paths).size, labels.length)
  assert.ok(!labels.includes('Apple Journal'))
  const icons = [...select('.le-stats').querySelectorAll('.le-area-icon')]
  assert.equal(icons.length, 12)
  for (const icon of icons) {
    const symbol = icon.querySelector('svg.le-area-symbol')
    assert.equal(symbol.getAttribute('fill'), icon.style.getPropertyValue('--dot'))
    assert.equal(icon.style.getPropertyValue('--area-ink'), 'var(--tint)')
    assert.match(icon.style.getPropertyValue('--tint'), /^light-dark\(/)
    assert.match(icon.style.getPropertyValue('--area-bg'), /light-dark\(white, var\(--paper\)\)/)
  }
  assert.equal(new Set(icons.map(icon => icon.style.getPropertyValue('--dot'))).size, 12)
  assert.equal(new Set(icons.map(icon => icon.style.getPropertyValue('--tint'))).size, 12)
  assert.ok(icons.every(icon => icon.style.getPropertyValue('--area-ink')))
  assert.ok([...select('.le-stats').querySelectorAll('button')].every(cell => !cell.hasAttribute('style')))
  await select('[aria-label="Character, 1 in 2024"]').click()
  assert.ok(action('read','first'))
})

test('dashboard counts secondary tags and drills into the selected month', async t => {
  const {remote, select, click, action} = await screen(t, false)
  await remote(d => {
    d.events[0].areas = ['Health','Social']
    d.events.push({...d.events[0], date:'2024-03-05', id:'march'})
  })
  await click('areas')
  changeControl(select('#le-areaMonth'),'04')
  assert.equal(select('.le-stats label:first-of-type .le-picker span').textContent, 'April')
  assert.equal(select('.le-stats label:last-of-type .le-picker span').textContent, '2024')
  const social = select('[aria-label="Social, 1 in 2024-04"]')
  assert.equal(social.textContent,'1')
  assert.equal(select('[aria-label="Social, 2 in 2024"]').textContent,'2')
  await click('monthArea',social.dataset.value)
  assert.ok(action('read','first'))
  assert.equal(action('read','march'),null)
})

test('review boundaries, draft restart, automatic area and saved review discovery', async t => {
  const {click,select,remote,bridge} = await screen(t,true)
  await remote(d => {
    for (const date of ['2024-12-29','2024-12-30','2025-01-05','2025-01-06'])
      d.events.push({...d.events[0],id:date,date})
  })
  await click('year')
  await click('guide','Weekly')
  changeControl(select('#le-anchor'),'2025-01-01')
  const count = () => select('.le-look .le-mini').textContent
  assert.match(count(),/^2 memories/)
  await click('guide','Monthly')
  changeControl(select('#le-anchor'),'2024-12-31')
  assert.match(count(),/^2 memories/)
  await click('guide','Yearly')
  assert.match(count(),/^3 memories/)
  await click('begin')
  assert.match(select('.le-look').textContent,/milestones/)
  assert.equal(bridge.drafts, undefined, 'opening a guide must not create a draft')
  const notes = select('[name=notes]')
  notes.value = 'I started walking again.'
  notes.dispatchEvent(new notes.ownerDocument.defaultView.Event('input', {bubbles:true}))
  await click('back')
  const resumed = await screen(t,true,bridge.drafts)
  await resumed.click('year')
  await resumed.click('resumeReview','review:Yearly:2024-01-01')
  assert.equal(resumed.select('[name=notes]').value, 'I started walking again.')
  await resumed.click('save')
  const saved = resumed.data().events.at(-1)
  assert.deepEqual(saved.areas,['Life Vision'])
  assert.equal(saved.entryTags,'Yearly Review')
  assert.equal(saved.reviewPeriod.start,'2024-01-01')
  assert.equal(saved.entryType,'journal')
  await resumed.click('year')
  await resumed.click('guide','Yearly')
  changeControl(resumed.select('#le-anchor'),'2024-05-01')
  assert.ok(resumed.action('read',saved.id))
})

test('manual event links are editable without changing the target', async t => {
  const {click,select,data,action} = await screen(t,false)
  await click('read','first')
  await click('entryText')
  assert.equal(select('[data-link="hidden"]'),null)
  select('[data-link="older"]').click()
  await click('save')
  assert.deepEqual(data().events[0].linkedIds,['older'])
  assert.deepEqual(data().events[2],fixtures[2])
  assert.ok(action('read','older'))
  await click('entryText')
  select('[data-link="older"]').click()
  await click('save')
  assert.deepEqual(data().events[0].linkedIds,[])
})

for (const phone of [true,false]) test('Phase 3A review workflow phone='+phone, async t=>{
  const {click,field,select,remote,data,action}=await screen(t,phone)
  const change=async (selector,value,type='change')=>{
    const el=select(selector)
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event(type,{bubbles:true}))
    await new Promise(resolve=>setImmediate(resolve))
  }
  await remote(d=>{
    for(const x of d.events) x.lesson='Rest first.'
    d.events[1].archived=true
    d.events[0].action='Plan walk'
  })
  await openDashboardTools(click)
  await click('legacyTool',['lessons'])
  assert.match(select('#le-center-results').textContent,/2 occurrences/)
  await change('[data-filter=yearFilter]','2024')
  assert.ok(!action('read','older'))
  await change('#le-lesson-query','zzzz','input')
  assert.ok(!action('read','first'))
  await change('#le-lesson-query','Rest','input')
  await click('bookmark','first')
  assert.ok(data().events[0].bookmarked)
  await click('back')
  await click('legacyTool',['decisions'])
  await click('decide')
  field('title','Walk daily')
  field('reason','Enjoy nature')
  field('expected','Fresh air')
  field('reviewDate','2027-03-01')
  field('action','Get shoes')
  await click('save')
  assert.match(select('.le-error').textContent,/life area/)
  await click('choose','Health')
  await click('save')
  const decision=()=>data().events.find(x=>x.decision)
  assert.equal(decision().reason,'Enjoy nature')
  await click('back')
  await openDashboardTools(click)
  await click('legacyTool',['decisions'])
  await change('[data-status=reviewStatus]','Deferred')
  assert.equal(decision().reviewStatus,'Deferred')
  assert.equal(decision().action,'Get shoes')
  await change('[data-filter=statusFilter]','Deferred')
  await click('edit',decision().id)
  field('again','With changes')
  field('actual','More time outdoors')
  field('lesson','Start small')
  await click('save')
  assert.equal(decision().reviewStatus,'Completed')
  assert.equal(decision().again,'With changes')
})

for (const phone of [true, false]) test('dashboard requires two fresh confirmations phone='+phone, async t => {
  const {click,bridge,select}=await screen(t,phone)
  await click('sync')
  const status = () => select('.le-sync').textContent
  assert.doesNotMatch(status(), /Fully synchronized/)
  const row = {revision:1, clean:true, checked:500, success:500}
  bridge.dashboard = {now:500,server:1,rows:{mac:row,iphone:{...row}}}
  await click('retry')
  assert.match(status(), /Fully synchronized/)
  for (const [changes, expected] of [
    [{revision:0}, /Awaiting synchronization/],
    [{checked:380,success:380}, /Last confirmed synchronized/],
    [{clean:false}, /Awaiting synchronization/],
    [{success:499}, /Confirmation unavailable/],
  ]) {
    bridge.dashboard.rows.iphone = {...row,...changes}
    await click('retry')
    assert.match(status(), expected)
    assert.doesNotMatch(status(), /Fully synchronized/)
  }
})

for (const phone of [true,false]) test('historical ratings and visible insights '+phone, async t=>{
  const {click,select,field,data,action,remote}=await screen(t,phone)
  await remote(d => { d.tagCatalog = [{name:'Reflection',area:'Health'}] }); await click('compose')
  field('title','Sunny morning')
  field('notes','Outside')
  assert.equal(select('[name=mood],[name=energy]'),null)
  chooseSavedTag(select,'Reflection','Reflection')
  await click('save')
  const x=data().events.find(e=>e.title==='Sunny morning')
  assert.ok(!x.mood && !x.energy)
  await remote(d=>Object.assign(d.events.find(e=>e.id===x.id),{mood:'Great',energy:'High'}))
  await openDashboardTools(click)
  await click('legacyTool',['insights'])
  assert.doesNotMatch(select('.le-dashboard').textContent,/Mood|Energy|5\.0\/5/i)
  await click('heat',x.date.slice(0,4))
  await click('heat',x.date.slice(0,7))
  assert.ok(action('read',x.id))
  assert.ok(!action('read','hidden'))
  await click('read',x.id)
  const box = select('[data-timeline-body="'+x.id+'"]')
  box.focus()
  box.textContent = 'Outside again'
  box.dispatchEvent(new box.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await click('save')
  assert.match(data().events.find(e=>e.id===x.id).notes,/Outside again/)
  assert.equal(data().events.find(e=>e.id===x.id).mood,'Great')
  assert.equal(data().events.find(e=>e.id===x.id).energy,'High')
})

test('Insights limits lessons and decision rates to visible recorded evidence',async t=>{
  const {remote,click,select,action}=await screen(t,true)
  await remote(data=>{
    Object.assign(data.events[0],{mood:'Good',energy:'Normal',lesson:'Rest.',decision:true,again:'Yes',actual:'Worked'})
    Object.assign(data.events[1],{mood:'Low',lesson:'rest',decision:true,again:'With changes'})
    Object.assign(data.events[2],{mood:'Difficult',sourceColumn:'Walking',decision:true})
    Object.assign(data.events[3],{mood:'Good',people:'Invisible',decision:true,again:'Yes'})
    data.events.push({...data.events[0],id:'archived',people:'Invisible',archived:true})
  })
  await openDashboardTools(click)
  await click('legacyTool',['insights'])
  const result=select('.le-dashboard').textContent
  for(const value of ['50% Yes','rest · 2','With changes · 1','No recorded outcome · 2','Worked · 1']) assert.ok(result.includes(value),value)
  assert.ok(!result.includes('Invisible'))
  await click('heat','2024')
  await click('heat','2024-04')
  assert.ok(action('read','first'))
})

for (const phone of [true,false]) {
  test('guided reviews compare calendar periods and visible records only, phone='+phone, async t=>{
    const {click,select,remote,action}=await screen(t,phone)
    await remote(d=>{
      Object.assign(d.events[0],{bookmarked:true, mood:'Good',energy:'Normal',areas:['Social','Health']})
      d.events.push({...d.events[0], id:'private',archived:true, title:'Secret'})
      d.events.push({...d.events[0], id:'second', date:'2024-04-29',mood:'Low',energy:'High',title:'<b>Trip</b>'})
      d.events.push({...d.events[0], id:'reflection', date:'2024-04-30',entryType:'journal',
        reviewPeriod:{kind:'Monthly',start:'2024-03-01',end:'2024-03-31',label:'March 2024'},
        notes:'March review',action:'Call home',actionStatus:'Completed'})
      d.reflections['2024-04']='A spring <b>reflection</b>'
      d.reflections['2023-12']='Winter reflection'
      d.events[3].date='2024-04-20'
    })
    await click('year')
    await click('guide','Monthly')
    changeControl(select('#le-anchor'),'2024-04-11')
    const text=()=>select('.le-guide').textContent
    assert.match(text(),/2 memories/)
    assert.doesNotMatch(text(),/Mood ·|Energy ·|ratings/)
    assert.match(text(),/Apr 8/)
    assert.match(text(),/Apr 29/)
    assert.match(text(),/Social \(2\)/)
    assert.match(text(),/Trip/)
    assert.equal(select('.le-guide b'),null)
    assert.doesNotMatch(text(),/Secret|Excluded|March review/)
    await click('compareReviews')
    assert.match(text(),/March review/)
    assert.match(text(),/Next step · Completed · Call home/)
    assert.match(text(),/A spring <b>reflection/)
    assert.ok(action('read','reflection'))
    changeControl(select('#le-other-date'),'2023-12-20')
    assert.match(text(),/Winter reflection/)
    changeControl(select('#le-other-date'),'2024-04-30')
    assert.match(text(),/Choose a different period/)
    await click('shiftReview','-1')
    assert.match(text(),/February 2024/)
    await click('guide','Yearly')
    assert.match(text(),/2023/)
    await click('compareReviews')
    assert.match(text(),/time with Test person/)
    await click('guide','Weekly')
    changeControl(select('#le-anchor'),'2024-12-31')
    await click('shiftReview','1')
    assert.match(text(),/Jan 6 – Jan 12, 2025/)
    await click('shiftReview','-1')
    assert.match(text(),/Dec 30, 2024 – Jan 5, 2025/)
    assert.match(text(),/No memories recorded/)
  })
  test('guided draft is isolated, resumes offline and preserves the next step, phone='+phone, async t=>{
    const original=await journalScreen(t,phone)
    await original.click('compose')
    original.field('notes','Existing journal draft')
    await chooseHealthTag(original.select)
    const prior=JSON.parse(original.bridge.drafts).new
    await original.click('back')
    await original.click('year')
    await original.click('guide','Weekly')
    changeControl(original.select('#le-anchor'),'2024-04-10')
    await original.click('begin','1')
    assert.equal(original.select('[name=notes]').value,'')
    assert.equal(original.select('[data-question="1"]').getAttribute('aria-pressed'),'true')
    original.field('notes','My own words')
    original.select('[data-question="2"]').click()
    original.field('lesson','Go slowly')
    original.field('action','Schedule a walk')
    await chooseHealthTag(original.select)
    const {bridge,click,select,cache,data}=await journalScreen(t,phone,original.bridge.drafts)
    bridge.offline=true
    await click('year')
    await click('resumeReview','review:Weekly:2024-04-08')
    assert.equal(select('[data-question="2"]').getAttribute('aria-pressed'),'true')
    assert.equal(select('[name=notes]').value,'My own words')
    await click('save')
    assert.equal(cache().pending.length,1)
    assert.deepEqual(JSON.parse(bridge.drafts).new,prior)
    bridge.offline=false
    await bridge.resume()
    const x=data().events.at(-1)
    assert.equal(x.notes,'My own words')
    assert.equal(x.lesson,'Go slowly')
    assert.equal(x.reviewPeriod.end,'2024-04-14')
    assert.equal(x.promptIndex,undefined)
    assert.equal(x.action,'Schedule a walk')
    assert.equal(select('[data-do=follow]'),null)
  })
}

for (const phone of [true,false]) test('existing review draft in the original journal slot and a new period coexist phone='+phone, async t=>{
  const old = {id:'legacy',fields:{title:'Earlier draft',notes:'Unchanged text'},areas:['Health'],
    originalAreas:[],reviewPeriod:{kind:'Monthly',label:'April 2024',start:'2024-04-01',end:'2024-04-30'}}
  const {click,select,field,bridge}=await journalScreen(t,phone,JSON.stringify({new:old}))
  await click('year')
  await click('guide','Monthly')
  changeControl(select('#le-anchor'),'2024-04-01')
  await click('begin')
  assert.equal(select('[name=notes]').value,old.fields.notes)
  await click('back')
  await click('shiftReview','1')
  await click('begin')
  assert.equal(select('[name=notes]').value,'')
  field('notes','New month')
  await chooseHealthTag(select)
  const drafts=JSON.parse(bridge.drafts)
  assert.deepEqual(drafts.new,old)
  assert.equal(drafts['review:Monthly:2024-05-01'].fields.notes,'New month')
  await click('discard')
  assert.deepEqual(JSON.parse(bridge.drafts),{new:old})
})

test('year-only memories never supply a weekly or monthly prompt',async t=>{
  const {select,click}=await screen(t,false)
  await click('year')
  await click('guide','Weekly')
  changeControl(select('#le-anchor'),'2020-12-31')
  for(const kind of ['Weekly','Monthly','Yearly']){
    await click('guide',kind)
    assert.equal(select('.le-questions').textContent.includes('A walk'),kind==='Yearly')
  }
})

function balanceDate(age) {
  const now = new Date()
  const day = new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()-age))
  return day.toISOString().slice(0,10)
}
// Simulate an area link from Dreams independently of the removed chart.
function openLinkedArea(select,name) {
  const host=select('main')
  const link=host.ownerDocument.createElement('button')
  link.dataset.do='balanceArea'
  link.dataset.value=name
  host.append(link)
  link.click()
}
for (const phone of [true,false]) {
  test('Life Balance is absent and standalone tools remain, phone='+phone, async t=>{
    const {click,select,remote,action,bridge} = await screen(t,phone)
    await remote(d=>{
      const x = d.events[0]
      Object.assign(x,{date:balanceDate(0),areas:['Health','Social','Social'],mood:'Good',energy:'Normal'})
      d.events[3].date = balanceDate(0)
      for (const [id,age,area] of [['last',29,'Social'],['previous',30,'Career'],['old',59,'Career'],
        ['earlier',60,'Love'],['future',-1,'Love'],['archive',0,'Career'],['year',364,'Financial']])
        d.events.push({id,area,title:id,date:balanceDate(age),archived:id==='archive'})
    })
    await click('year')
    assert.equal(action('balance'),null)
    assert.equal(action('priorities'),null)
    assert.equal(action('rhReview'),null)
    await openDashboardTools(click)
    await click('legacyTool',['rhWeek'])
    assert.equal(action('balance'),null)
    for(const name of ['wbWellbeing','wbMeaning','ttHome']) assert.ok(action(name))
    assert.equal(bridge.pushes.length,0)
  })
}

test('Life Balance omits retired ratings while retaining the memories', async t=>{
  const {click,select,remote}=await screen(t,true)
  await remote(d=>{
    for (const energy of ['Neutral','Draining','Energizing','High'])
      d.events.push({id:energy, date:balanceDate(1),area:'Health',title:'Walk',energy})
  })
  await click('year')

  openLinkedArea(select,'Health')
  const detail=select('.le-balance')
  assert.doesNotMatch(detail.textContent,/Energy effect|Energy level|Mood/)
  for(const id of ['Neutral','Draining','Energizing','High'])
    assert.ok(detail.querySelector('[data-do="read"][data-value="'+id+'"]'))
})
test('Patterns group evidence, dismiss locally and retain commitment creation',async t=>{
 const {click,select,remote,data}=await screen(t,true)
 await remote(d=>{
   for(let i=1;i<=4;i++) d.events.push({id:'p'+i,date:'2025-0'+i+'-01',area:'Health',title:'Walk',people:'Alex',mood:i<3?'Good':'Low',energy:i<3?'Energizing':'High',decision:true,again:'Yes',lesson:'Rest',action:'Go outside'})
 })
 await openDashboardTools(click)
 await click('legacyTool',['patterns'])
 assert.doesNotMatch(select('.le-length').textContent,/Energy effect|Energy level|Mood/)
 for(const label of ['Decision','Repeated lesson','Unfinished intention'])
   assert.ok(select('.le-length').textContent.includes(label),label)
 await click('patternHide')
 await click('patternToggle')
 await click('patternHide')
 await click('patternToggle')
 assert.equal(select('[data-do=patternStep]'),null)
 assert.ok(select('[data-do=patternPlan]'))
})

for (const phone of [true,false]) {
  test('Progress Tracking reviews visible evidence offline, phone='+phone,async t=>{
    const {click,select,action,remote,field,data,bridge} = await screen(t,phone)
    await remote(d=>{
      for (let i=1;i<=2;i++) d.events.push({id:'trail'+i,area:'Health',title:'Trail walk',
        date:balanceDate(0),archived:i===2})
    })
    await openDashboardTools(click)
    await click('legacyTool',['actionPlan'])
    await click('commitments')
    await click('planNew')
    field('title','Walk')
    bridge.offline=true
    await click('planSave')
    assert.match(select('.le-plan').textContent,/Possible matches · 1/)
    await click('ignoreMatch')
    assert.match(select('.le-plan').textContent,/Ignored · 1/)
    await click('confirmMatch')
    const count = ()=>select('.le-plan-count strong').textContent
    assert.match(count(),/^1 /)
    await click('planRemove')
    assert.match(count(),/^0 /)
    await click('confirmMatch')
    await click('planLog')
    await click('planSave')
    assert.match(count(),/^1 /)
    assert.match(select('.le-plan').textContent,/takes precedence/)
    bridge.offline=false
    await bridge.resume()
    assert.equal(Object.keys(Object.values(data().commitments)[0].log).length,2)
  })

  test('Commitments link evidence, keep manual progress and support offline edits, phone='+phone, async t=>{
    const {click,select,action,remote,field,data,cache,bridge} = await screen(t,phone)
    await remote(d=>{
      for (let i=1;i<=3;i++) d.events.push({id:'trail'+i,area:'Health',title:'Trail walk',
        date:balanceDate(i),lesson:'Trail walk',archived:i===3})
    })
    const before = copy(data().events)
    await openDashboardTools(click)
    await click('legacyTool',['actionPlan'])
    await click('commitments')
    await click('planNew')
    await click('planSave')
    assert.match(select('.le-error').textContent,/Name/)
    field('title','Read')
    field('target','0')
    await click('planSave')
    assert.match(select('.le-error').textContent,/whole/)
    field('target','2')
    field('end',balanceDate(2))
    await click('planSave')
    assert.match(select('.le-error').textContent,/start/)
    await click('back')
    assert.equal(bridge.pushes.length,0)
    await click('patterns')
    await click('patternPlan')
    assert.equal(select('#le-linked-count').textContent,'2')
    assert.equal(select('[data-source="trail3"]'),null)
    assert.match(select('[name=purpose]').value,/Trail walk/)
    field('title','Walk <b>山</b>')
    field('target','2')
    field('frequency','Weekly')
    field('start',balanceDate(14))
    bridge.offline=true
    await click('planSave')
    assert.equal(cache().pending.length,1)
    assert.equal(select('.le-plan h3').textContent,'Walk <b>山</b>')
    assert.equal(select('.le-plan-count strong').textContent,'0 / 2')
    await click('planLog')
    field('date',balanceDate(-1))
    await click('planSave')
    assert.match(select('.le-error').textContent,/today/)
    field('date',balanceDate(10))
    await click('planSave')
    assert.equal(select('.le-plan-count strong').textContent,'0 / 2')
    await click('planLog')
    field('note','Park')
    await click('planSave')
    assert.equal(select('.le-plan-count strong').textContent,'1 / 2')
    assert.match(select('.le-plan').textContent,/Completion history · 2/)
    await click('planRemove')
    assert.equal(select('.le-plan-count strong').textContent,'0 / 2')
    for(const status of ['Paused','Completed','Abandoned','Active']){
      await click('planEdit')
      field('status',status)
      await click('planSave')
      assert.equal(!!action('planLog'),status==='Active')
      assert.match(select('.le-plan').textContent,/Completion history · 1/)
    }
    bridge.offline=false
    await bridge.resume()
    assert.equal(cache().pending.length,0)
    assert.deepEqual(data().events,before)
    assert.equal(Object.values(data().commitments)[0].plan.linkedIds.length,2)
    await click('read','trail1')
    assert.ok(select('.le-entry-text'))
  })
  test('Commitment from a lesson supports changing links without editing the source, phone='+phone,async t=>{
    const {click,select,remote,field,data} = await screen(t,phone)
    await remote(d=>{d.events[0].lesson='Make time for walks'})
    await openDashboardTools(click)
    await click('legacyTool',['lessons'])
    await click('lessonPlan','first')
    assert.equal(select('[name=purpose]').value,'Make time for walks')
    select('[data-source="first"]').click()
    field('title','Take a walk')
    await click('planSave')
    assert.deepEqual(Object.values(data().commitments)[0].plan.linkedIds,[])
    assert.equal(data().events[0].lesson,'Make time for walks')
  })
}

for (const phone of [true,false]) {
  test('Life Vision edits the long-term statement in place without losing history or links, phone='+phone,async t=>{
    const {remote,click,select,action,field,bridge,data}=await screen(t,phone)
    const original={title:'Keep learning',why:'Time with family',changed:'2025-01-01',linkedIds:['first'],
      history:[{title:'Earlier vision',changed:'2024-01-01',linkedIds:['older']}]}
    await remote(d=>{
      d.goals={vision:copy(original),'goal-a':{title:'Learn a language',horizon:'Annual',parentGoal:'vision',
        status:'Active',area:'Intellectual',linkedIds:[],history:[]}}
      d.valuesLibrary={'goal:vision':{refs:['value-a'],history:[]},
        'value-a':{id:'value-a',kind:'value',title:'Curiosity',refs:[],history:[]}}
    })
    const before=copy(data())
    await openDashboardTools(click)
    await click('vision','statement')
    const page=()=>select('#le-content').textContent
    assert.equal(select('.le-navtitle').textContent,'Life Vision')
    assert.match(page(),/Long-Term Aspirational Vision.*Keep learning.*36-Month Vision/s)
    assert.doesNotMatch(page(),/Earlier vision|Curiosity|Learn a language|Planning periods|Link values|Alignment history|Walk <b>/)
    for(const name of ['goalChild','read','values']) assert.equal(action(name),null)
    assert.ok(action('pvEdit','principle-mission'))
    await click('vision','history')
    assert.match(page(),/Earlier vision/)
    await click('back')
    assert.deepEqual(data(),before)
    const why=[...select('#le-content').querySelectorAll('summary')].find(el=>el.textContent.includes('Why it matters'))
    assert.equal(why.closest('details').open,false)
    why.click()
    assert.match(why.closest('details').textContent,/Time with family/)
    await click('goalEdit','vision')
    assert.match(page(),/36-Month Vision/)
    assert.equal(select('[name=why]').value,original.why)
    field('title','Discard this draft')
    await click('back')
    assert.match(page(),/Keep learning/)
    assert.deepEqual(data(),before)
    assert.equal(bridge.pushes.length,0)
    await click('goalEdit','vision')
    field('title','继续学习\nEnjoy <b>travel</b>')
    await click('goalSave')
    assert.match(page(),/继续学习\s+Enjoy <b>travel<\/b>/)
    const {history,...prior}=original
    assert.deepEqual(data().goals.vision.history,[prior,...history])
    assert.equal(data().goals.vision.why,original.why)
    assert.deepEqual(data().goals.vision.linkedIds,original.linkedIds)
    assert.deepEqual(data().goals['goal-a'],before.goals['goal-a'])
    assert.deepEqual(data().valuesLibrary,before.valuesLibrary)
    assert.deepEqual(data().events,before.events)
  })

  test('Life Vision opens from Dashboard with an independent, fixed 36-month target, phone='+phone,async t=>{
    const {click,select,field,data,bridge}=await screen(t,phone)
    await click('dashboard')
    await click('vision','statement')
    const page=()=>select('#le-content').textContent
    assert.match(page(),/Long-Term Aspirational Vision.*36-Month Vision/s)
    assert.doesNotMatch(page(),/Planning periods|Add supporting goal|Link values|Alignment history/)
    assert.equal(bridge.pushes.length,0)
    await click('goalEdit','vision36')
    assert.match(page(),/Long-Term Aspirational Vision/)
    const prompts=[...select('#le-content').querySelectorAll('summary')].find(el=>/questions|prompts/i.test(el.textContent))
    assert.equal(prompts,undefined)
    const today=balanceDate(0)
    const target=String(Number(today.slice(0,4))+3)+today.slice(4,7)
    assert.equal(select('[name=targetMonth]').value,target)
    field('title','Time to create')
    await click('goalSave')
    assert.match(page(),/Time to create/)
    assert.ok(!data().goals?.vision?.title)
    await click('goalEdit','vision36')
    assert.equal(select('[name=targetMonth]').value,target)
    const chosen=target==='2034-04'?'2035-04':'2034-04'
    field('targetMonth',chosen)
    field('title','Time to teach')
    await click('goalSave')
    const saved=copy(data())
    assert.deepEqual(saved.vision36.history,[{title:'Time to create',targetMonth:target,changed:today}])
    await click('goalEdit','vision36')
    await click('goalSave')
    assert.deepEqual(data(),saved)
    await click('back')
    await openDashboardTools(click)
    await click('vision','statement')
    assert.match(page(),/Time to teach/)
    await click('goalEdit','vision36')
    assert.equal(select('[name=targetMonth]').value,chosen)
    assert.equal(select('[name=title]').value,'Time to teach')
    field('targetMonth',target)
    field('title','Discard')
    await click('back')
    assert.match(page(),/Time to teach/)
    assert.deepEqual(data(),saved)
  })
}

for (const phone of [true,false]) test('Vision history offline '+phone,async t=>{
  const {click,field,data,bridge,select}=await screen(t,phone)
  await openDashboardTools(click)
  await click('vision','statement')
  bridge.offline=true
  await click('goalEdit','vision')
  field('title','Explore')
  await click('goalSave')
  await click('back')
  await click('legacyTool',['vision','goals'])
  await click('vision','periods')
  await click('goalEdit','')
  field('title','Hike')
  field('steps','Train\nPack')
  field('horizon','Custom')
  await click('goalSave')
  assert.match(select('.le-error').textContent,/date/)
  field('deadline','2030-01-01')
  await click('goalSave')
  bridge.offline=false
  await bridge.resume()
  const id=Object.keys(data().goals).find(k=>k.startsWith('goal-'))
  await click('goalEdit',id)
  field('title','Climb')
  await click('goalSave')
  assert.equal(data().goals[id].history[0].title,'Hike')
  assert.equal(data().goals.vision.title,'Explore')
  await click('fromGoal',id)
  field('title','Walk')
  await click('planSave')
  const key=Object.keys(data().commitments).find(k=>data().commitments[k].plan.title==='Walk')
  const plan=()=>data().commitments[key].plan
  assert.equal(plan().area,data().goals[id].area)
  await click('seeGoal',id)
  await click('seePlan',key)
  await click('detach',key+':'+id)
  await click('independent',key)
  assert.ok(plan().alignment.at(-1).independent)
  await click('attach',key+':'+id)
  assert.equal(plan().alignment.length,4)
})

for (const phone of [true,false]) {
  test('Planning periods connect vision, values, eight goals and real focus progress, phone='+phone, async t=>{
    const {remote,click,select,field,data,action}=await screen(t,phone)
    await remote(d=>{
      d.valuesLibrary=Object.fromEntries(['Learn','Create'].map((title,i)=>{
        const id='value-'+i
        return [id,{id,kind:'value',title,core:true,rank:i+1,refs:[],history:[]}]
      }))
    })
    await openDashboardTools(click)
    await click('vision','statement')
    await click('goalEdit','vision')
    field('title','Keep making things')
    await click('goalSave')
    await click('back')
    await click('legacyTool',['vision','goals'])
    await click('vision','periods')
    const periods=['Ten years','Five years','Three years','Annual','Quarterly','Monthly','Weekly','Daily']
    assert.deepEqual([...select('.lc-horizons').children].map(b=>b.dataset.value),periods)
    const ids=['vision']
    for (const horizon of periods) {
      const parent=ids.at(-1)
      await click('goalChild',parent)
      assert.equal(select('[name=horizon]').value,horizon)
      assert.equal(select('[name=parentGoal]').value,parent)
      field('title',horizon+' project')
      await click('goalSave')
      const id=Object.keys(data().goals).find(key=>data().goals[key].horizon===horizon)
      assert.equal(data().goals[id]?.parentGoal,parent)
      ids.push(id)
    }
    await click('pvEdit','goal:'+ids[1])
    select('[name=refs][value=value-0]').click()
    select('[name=refs][value=value-1]').click()
    await click('pvSave')
    assert.equal(data().valuesLibrary['goal:'+ids[1]].refs.length,2)
    await click('goalWeek',ids[7])
    assert.equal(select('[name=title0]').value,'Weekly project')
    assert.equal(select('[name=goal0]').value,ids[7])
    field('status0','Completed')
    await click('fwSave')
    const priority=Object.values(data().focus)[0].items[0]
    await click('goalDay',ids[8])
    assert.equal(select('[name=title0]').value,'Daily project')
    assert.equal(select('[name=goal0]').value,ids[8])
    field('priority0',priority.id)
    await click('fwSave')
    await click('today')
    await openOldResults(click)
    await setOldResult(click,select,'Completed')
    const trace=select('.lc-plan-trace')
    assert.deepEqual([...trace.querySelectorAll('[data-do=seeGoal]')].map(b=>b.dataset.value),[...ids].reverse())
    assert.equal(trace.querySelectorAll('[data-do=pvDetail]').length,2)
    await click('seeGoal',ids[1])
    const summary=select('.lc-goal-links').textContent
    assert.match(summary,/Weekly priorities · 1 \/ 1 completed/)
    assert.match(summary,/Daily actions · 1 \/ 1 completed/)
    assert.match(summary,/Supporting goals · 0 \/ 1 completed/)
    assert.equal(data().goals[ids[1]].status,'Active')
    await click('askDeleteGoal',ids[1])
    assert.equal(select('dialog'),null)
    assert.ok(data().goals[ids[1]])
    await click('seeGoal',ids[2])
    await click('seeGoal',ids[3])
    assert.ok(action('seeGoal',ids[1]))
    assert.ok(action('seeGoal',ids[4]))
    await click('goalEdit',ids[3])
    changeControl(select('[name=horizon]'),'Monthly')
    await click('goalSave')
    assert.match(select('.le-error').textContent,/shorter time frame/)
    assert.equal(data().goals[ids[3]].horizon,'Three years')
    await click('today')
    await click('legacyTool',['lifePlan'])
    await compassPress(select,'[data-cp=direction]')
    assert.equal(select('.lc-horizons').children.length,8)
    await click('back')
    await compassPress(select,'[data-cp=add]')
    assert.equal(select('[name=goal]').options.length,5)
    changeControl(select('[name=goal]'),ids[4])
    assert.match(select('[data-direction]').textContent,/Keep making things.*Ten years project.*Five years project.*Three years project/)
    assert.equal(select('[name=annual]').value,'Annual project')
  })
  test('Planning periods allow skipped levels and preserve independent goals, phone='+phone,async t=>{
    const {click,select,field,data,remote}=await screen(t,phone)
    await remote(d=>{
      d.goals={'goal-a':{title:'Explore',status:'Active',horizon:'Five years',linkedIds:[],history:[]}}
    })
    await openDashboardTools(click)
    await click('legacyTool',['vision','goals'])
    await click('vision','periods')
    await click('vision','Monthly')
    await click('goalEdit','')
    assert.equal(select('[name=horizon]').value,'Monthly')
    assert.equal(select('[name=parentGoal]').value,'')
    field('title','Plan a short trip')
    field('parentGoal','goal-a')
    field('deadline','2030-01-01')
    await click('goalSave')
    const id=Object.keys(data().goals).find(k=>k!=='goal-a')
    assert.equal(data().goals[id].parentGoal,'goal-a')
    assert.equal(data().goals[id].deadline,'2030-01-01')
    await click('goalEdit',id)
    changeControl(select('[name=horizon]'),'Five years')
    await click('goalSave')
    assert.match(select('.le-error').textContent,/longer-term parent/)
    field('parentGoal','')
    await click('goalSave')
    assert.equal(data().goals[id].parentGoal,undefined)
    assert.equal(data().goals[id].history[0].parentGoal,'goal-a')
    assert.equal(select('.le-navtitle').textContent,'5-year goals')
    assert.equal(data().focus,undefined)
  })
}

for (const phone of [true,false]) {
  test('Alignment Review sync preserves the yearly draft and selection, phone='+phone,async t=>{
    const {click,remote,select,bridge}=await screen(t,phone)
    await click('year')
    const field=select('#year-writing [name=thoughts]')
    field.focus()
    changeControl(field,'Unfinished reflection')
    field.setSelectionRange(2,7)
    await remote(d=>{d.goals={'goal-a':{title:'Read',changed:balanceDate(0),history:[],linkedIds:[],status:'Active'}}})
    const panel=()=>select('[data-group=alignment]')
    assert.match(panel().textContent,/Read/)
    panel().open=true
    await remote(d=>{d.goals['goal-a'].title='Read daily'})
    assert.equal(panel().open,true)
    assert.match(panel().textContent,/Read daily/)
    await remote(d=>{d.goals['goal-a'].status='Completed'})
    assert.equal(panel(),null)
    assert.equal(select('#year-writing [name=thoughts]'),field)
    assert.equal(field.ownerDocument.activeElement,field)
    assert.equal(field.value,'Unfinished reflection')
    assert.deepEqual([field.selectionStart,field.selectionEnd],[2,7])
    assert.equal(bridge.pushes.length,0)
  })
  test('Alignment Review follows unresolved items in Review only, phone='+phone,async t=>{
    const {click,remote,select,bridge,data}=await screen(t,phone)
    const panel=()=>select('[data-group=alignment]')
    await click('year')
    assert.equal(panel(),null)
    assert.doesNotMatch(select('.le-review').textContent,/Goals & commitments/)
    await click('legacyTool',['rhReview'])
    assert.equal(select('#le-journal').dataset.view,'rhReview')
    await click('back')
    const today=balanceDate(0)
    await remote(d=>{
      d.goals={'goal-a':{title:'Learn <more>',changed:today,history:[],linkedIds:[],status:'Active'}}
      d.commitments={'plan-a':{plan:{title:'Read every day',purpose:'',start:today,end:'',frequency:'Daily',
        target:1,status:'Active',linkedIds:[]}}}
    })
    assert.equal(panel().open,false)
    assert.match(panel().querySelector('summary').textContent,/Goals & commitments2 items need attention/)
    panel().querySelector('summary').click()
    const rows=[...panel().querySelectorAll('button')]
    assert.deepEqual(rows.map(b=>b.dataset.value),['goal-a','plan-a'])
    assert.match(rows[0].textContent,/Learn <more>.*No supporting commitments/)
    assert.equal(rows[0].querySelector('more'),null)
    assert.match(rows[1].textContent,/Link to a goal or mark independent/)
    assert.equal(bridge.pushes.length,0)
    await click('seeGoal','goal-a')
    assert.ok(select('[data-do=attach]'))
    await click('back')
    await openDashboardTools(click)
    await click('legacyTool',['vision','goals'])
    await click('vision','periods')
    assert.doesNotMatch(select('.le-plans').textContent,/Goals & commitments|How Goal Health works|Without support/)
    await click('back')
    await click('back')
    await click('year')
    await click('seePlan','plan-a')
    await click('independent','plan-a')
    await click('back')
    assert.match(panel().querySelector('summary').textContent,/1 item needs attention/)
    assert.equal(panel().querySelector('[data-do=seePlan]'),null)
    await click('seeGoal','goal-a')
    await click('attach','plan-a:goal-a')
    await click('back')
    assert.deepEqual(data().commitments['plan-a'].plan.alignment.at(-1).ids,['goal-a'])
    assert.equal(panel(),null)
    assert.equal(bridge.pushes.length,2)
  })
  test('Alignment Review filters by active dates, effective links and completed targets, phone='+phone,async t=>{
    const {select,click,remote,bridge}=await screen(t,phone)
    const start=balanceDate(4)
    const panel=()=>select('[data-group=alignment]')
    const goal=status=>({title:'Goal',changed:start,status,linkedIds:[],history:[]})
    const plan=(ids,extra={},met=0)=>({plan:{title:'Plan',purpose:'',frequency:'Daily',linkedIds:[],status:'Active',
      start,end:'',target:1,alignment:[{date:start,ids}],...extra},
      log:Object.fromEntries(Array.from({length:met},(_,i)=>['log-'+i,{date:balanceDate(i+1)}]))})
    await remote(d=>{
      d.goals={'goal-a':goal('Active'),'goal-b':goal('Paused'),'goal-c':goal('Completed'),'goal-d':goal('Abandoned')}
      d.commitments={'plan-a':plan(['goal-a'],{},4),'plan-b':plan([],{status:'Paused'}),
        'plan-c':plan([],{status:'Completed'}),'plan-d':plan([],{start:balanceDate(-1)}),
        'plan-e':plan([],{end:balanceDate(1)}),'plan-f':plan([],{alignment:[{date:start,ids:[],independent:true}]})}
    })
    await click('year')
    assert.equal(panel(),null)
    await remote(d=>{
      d.goals['goal-e']=goal('Active')
      d.goals['goal-f']=goal('Active')
      d.commitments['plan-1']=plan(['goal-a'],{},0)
      d.commitments['plan-2']=plan(['goal-e'],{},1)
      d.commitments['plan-3']=plan(['goal-f'],{status:'Paused'})
      d.commitments['plan-4']=plan(['goal-9'])
    })
    const items=[...panel().querySelectorAll('button')]
    assert.deepEqual(items.map(b=>b.dataset.value),['goal-a','goal-e','goal-f','plan-4'])
    assert.match(items[0].textContent,/Met 4 of 8 recent targets/)
    assert.match(items[1].textContent,/Met 1 of 4 recent targets/)
    assert.match(items[2].textContent,/No active commitments/)
    await remote(d=>{
      d.commitments['plan-1']=plan(['goal-a'],{},4)
      d.commitments['plan-2']=plan(['goal-e'],{},4)
      d.commitments['plan-4']=plan(['goal-f'],{start:balanceDate(0)})
    })
    assert.equal(panel(),null)
    assert.equal(bridge.pushes.length,0)
  })
}

async function goalDeletionScreen(t,phone) {
  const ui=await screen(t,phone)
  const {remote,select,click}=ui
  const proto=select('main').ownerDocument.defaultView.HTMLDialogElement.prototype
  proto.showModal=function(){this.open=true}
  proto.close=function(value){this.open=false;this.returnValue=value;this.onclose()}
  await remote(d=>{
    const g={title:'Hike <b>more</b>',status:'Active',changed:balanceDate(5),linkedIds:['first'],history:[]}
    d.goals={vision:{title:'Explore',linkedIds:[],history:[]},'goal-a':{...g,steps:'Pack'},'goal-b':{...g,title:'Rest'}}
    d.commitments={'plan-a':{plan:{title:'Walk',purpose:'',start:g.changed,end:'',frequency:'Daily',
      target:1,status:'Active',linkedIds:['first'],alignment:[{date:g.changed,ids:['goal-a','goal-b']}]},
      log:{'log-a':{date:balanceDate(1),note:'Trail'}}}}
  })
  await openDashboardTools(click)
  await click('legacyTool',['vision','goals'])
  await click('vision','periods')
  return ui
}

for(const phone of [true,false]) {
  test('Delete goal confirms only the selected goal and preserves linked commitments, phone='+phone,async t=>{
    const {click,select,action,data,bridge}=await goalDeletionScreen(t,phone)
    const before=copy(data())
    assert.equal(action('askDeleteGoal','vision'),null)
    assert.equal(action('askDeleteGoal','goal-a').textContent,'Delete goal')
    await click('askDeleteGoal','goal-a')
    const dialog=select('.le-delete-dialog[open]')
    assert.ok(dialog.textContent.includes(before.goals['goal-a'].title))
    assert.equal(dialog.querySelector('button[autofocus]').textContent,'Cancel')
    dialog.querySelector('button').click()
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(bridge.pushes.length,0)
    assert.deepEqual(data(),before)
    await click('seePlan','plan-a')
    await click('seeGoal','goal-a')
    await click('askDeleteGoal','goal-a')
    const confirm=select('.le-delete-dialog button:last-child')
    assert.equal(confirm.textContent,'Delete goal')
    confirm.click()
    await new Promise(resolve=>setImmediate(resolve))
    delete before.goals['goal-a']
    assert.deepEqual(data().goals,before.goals)
    assert.equal(data().deletedGoalIds['goal-a'],true)
    assert.deepEqual(data().events,before.events)
    assert.deepEqual(data().commitments,before.commitments)
    assert.equal(action('askDeleteGoal','goal-a'),null)
    await openDashboardTools(click)
    await click('legacyTool',['actionPlan'])
    await click('commitments')
    assert.equal(action('seeGoal','goal-a'),null)
    assert.ok(action('seeGoal','goal-b'))
  })

  test('Delete goal refuses a stale confirmation after another device edits the goal, phone='+phone,async t=>{
    const {click,select,remote,bridge,cache,data}=await goalDeletionScreen(t,phone)
    await click('askDeleteGoal','goal-a')
    const confirm=select('.le-delete-dialog button:last-child')
    await remote(d=>{d.goals['goal-a'].title='Revised on another device'})
    confirm.click()
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(bridge.pushes.length,0)
    assert.equal(cache().pending.length,0)
    assert.equal(data().goals['goal-a'].title,'Revised on another device')
  })
}

  for (const phone of [true,false]) {
    test('Quarterly review preserves history and retries offline without carrying retired follow-ups, phone='+phone, async t=>{
      const {remote,click,select,action,field,bridge,data,cache} = await screen(t,phone)
      await remote(d=>{
        Object.assign(d.events[0],{areas:['Social','Health'],bookmarked:true,lesson:'Stay steady',action:'Go outside'})
        d.events.push({...d.events[0],id:'early',date:'2024-02-29',areas:['Health'],action:'Do not carry'})
        d.events.push({...d.events[0],id:'late',date:'2024-07-01',title:'July entry',action:''})
        d.events.push({...d.events[0],id:'private',archived:true,title:'Secret'})
        d.balanceTargets = {Health:70,Social:30}
        const g = {area:'Health',title:'Fitness',changed:'2024-01-01',status:'Active',linkedIds:[],steps:'First walk',
          completedSteps:[{text:'First walk',date:'2024-04-01'}],history:[]}
        d.goals = {'goal-a':g,'goal-b':{...g,title:'Rest',steps:''}}
        const initial = {start:'2024-01-01',end:'',target:1,frequency:'Monthly',status:'Active'}
        d.commitments = {'plan-a':{plan:{...initial,title:'Walk outdoors',purpose:'',linkedIds:[],target:2,
          history:[{...initial,until:'2024-05-01'},{...initial,status:'Paused',until:'2024-06-01'}],
          alignment:[{date:'2024-01-01',ids:['goal-a','goal-b']}]},
          log:{'log-a':{date:'2024-04-01'},'log-b':{date:'2024-06-15'},'log-c':{date:'2024-06-17',removed:true}}}}
      })
      await click('year')
      await click('guide','Quarterly')
      changeControl(select('#le-anchor'),'2024-04-10')
      const text=()=>select('.le-guide').textContent
      assert.match(text(),/Q2 2024/)
      assert.equal(select('.le-guide').querySelectorAll('.le-question em.le-review-prompt').length,6)
      assert.match(text(),/1 milestone reached/)
      assert.match(text(),/1 of 2 met · 50%/)
      assert.match(text(),/Needs attention/)
      assert.match(text(),/Stay steady/)
      assert.doesNotMatch(text(),/Excluded|Secret|July entry/)
      assert.ok(action('seePlan','plan-a'))
      await click('shiftReview','-1')
      assert.match(text(),/Q1 2024/)
      await click('shiftReview','-1')
      assert.match(text(),/Q4 2023/)
      await click('shiftReview','1')
      await click('shiftReview','1')
      await click('begin','5')
      assert.equal(select('[data-question="5"]').getAttribute('aria-pressed'),'true')
      assert.equal(select('.le-writing').querySelectorAll('em.le-review-prompt').length,6)
      assert.match(select('[data-prompt="5"]').textContent,/🧭/)
      const response='Quarter notes\n• Time outside\n\nRead <more>'
      field('notes',response)
      assert.equal(select('[name=entryTags]').value,'Quarterly Review')
      field('priority1','Sleep <well>')
      field('oneChange','Walk before work')
      assert.equal(select('[name=carry]'),null)
      select('[name="focus"]').click()
      select('[name="retain"]').click()
      await click('back')
      await click('begin','')
      assert.equal(select('[name=carry]'),null)
      assert.equal(select('[name="priority1"]').value,'Sleep <well>')
      bridge.offline=true
      await click('save')
      assert.equal(cache().pending.length,1)
      bridge.offline=false
      await bridge.resume()
      const saved = data().events.at(-1)
      const q = saved.quarterSnapshot
      assert.equal(saved.area,'Life Vision')
      assert.equal(saved.entryTags,'Quarterly Review')
      assert.equal(q.reflection,response)
      assert.equal(saved.notes,response)
      assert.equal(q.next,'Q3 2024')
      assert.equal(q.plan.carry.length,0)
      assert.equal(data().events[0].action,'Go outside')
      assert.deepEqual(q.plan.goals,['Fitness'])
      assert.deepEqual(q.plan.commitments,['Walk outdoors'])
      assert.equal(q.records.length,1)
      assert.deepEqual(q.records[0].periods.map(x=>x.target),[1,2])
      assert.equal(q.records[0].actual,2)
      assert.deepEqual(q.balance.find(x=>x.name==='Health'),{name:'Health',share:50,prior:100,target:70})
      assert.deepEqual(q.sources,['first'])
      assert.equal(data().events[0].actionStatus,undefined)
      assert.equal(data().commitments['plan-a'].plan.target,2)
      assert.doesNotMatch(JSON.stringify(q),/Do not carry/)
      await remote(d=>{
        d.commitments['plan-a'].plan.target=9
        d.goals['goal-a'].title='Later title'
        d.balanceTargets={Health:100}
      })
      assert.match(select('.le-detail').textContent,/Fitness/)
      assert.equal(select('.le-detail well'),null)
      await click('year')
      await click('guide','Quarterly')
      changeControl(select('#le-anchor'),'2024-07-02')
      assert.match(text(),/My plan for Q3 2024/)
      assert.match(text(),/Sleep <well>/)
      await click('read',saved.id)
      assert.match(select('.le-detail').textContent,/Original reflection/)
      for (const section of ['.le-entry-text','.le-quarter']) {
        const lines=select('.le-detail '+section).querySelectorAll('.le-review-answer')
        assert.deepEqual(Array.from(lines,line=>line.textContent),['•Quarter notes','•Time outside','•Read <more>'])
      }
      assert.equal(data().events.filter(e=>e.quarterSnapshot).length,1)
    })
    test('Quarterly review keeps milestone and status decisions manual, phone='+phone,async t=>{
      const {click,select,field,data,remote} = await screen(t,phone)
      await remote(d=>{
        d.goals={'goal-c':{title:'Run',steps:'Start\nFinish',area:'Health',horizon:'Annual',deadline:'',why:'',
          changed:'2024-01-01',status:'Active',linkedIds:[],history:[]}}
      })
      await click('year')
      await click('guide','Quarterly')
      changeControl(select('#le-anchor'),'2024-04-01')
      await click('goalEdit','goal-c')
      select('[name=doneStep]').click()
      field('status','Paused')
      await click('back')
      assert.equal(data().goals['goal-c'].status,'Active')
      await click('goalEdit','goal-c')
      assert.equal(select('[name=doneStep]').checked,true)
      field('status','Paused')
      await click('goalSave')
      const g = data().goals['goal-c']
      assert.equal(g.status,'Paused')
      assert.equal(g.completedSteps[0].text,'Start')
      assert.equal(g.history[0].status,'Active')
    })
  }

for (const phone of [true,false]) {
  test('Dashboard omits legacy sections, preserves their records and isolates private records '+phone,async t=>{
    const {click,select,action,remote,bridge,data,field}=await screen(t,phone)
    const local=new Date()
    const today=new Date(local-local.getTimezoneOffset()*60000).toISOString().slice(0,10)
    const shift=n=>new Date(Date.parse(today)+86400000*n).toISOString().slice(0,10)
    const start=new Date(today).getUTCMonth()
    const q=Math.floor(start/3)+1
    const period='Q'+q+' '+today.slice(0,4)
    await remote(d=>{
      Object.assign(d.events[0],{date:today,decision:true,reviewDate:shift(-1),action:'Call back',bookmarked:true,lesson:'Breathe'})
      d.events.push({...d.events[0],archived:true,id:'secret',title:'Hidden decision'})
      d.events.push({id:'r',date:shift(-60),entryType:'journal',title:'Last review',notes:'First plan',area:'Health',
        reviewPeriod:{kind:'Quarterly',start:shift(-90),label:'Prior quarter'},
        quarterSnapshot:{version:1,next:period,plan:{priorities:['Try hiking'],goals:[],commitments:[],milestones:'',change:'',carry:[]}}})
      d.goals={vision:{title:'Be present',history:[],linkedIds:[]},'goal-a':{title:'Active goal',status:'Active',area:'Health',
        steps:'Walk\nRest',linkedIds:[],history:[],changed:shift(-9),completedSteps:[{text:'Rest',date:today}],
        milestoneDates:[{text:'Walk',date:shift(-1)},{text:'Rest',date:shift(-5)}]}}
      d.commitments={'plan-1':{plan:{title:'Read',purpose:'',linkedIds:[],target:2,start:shift(-4),end:'',status:'Active',frequency:'Daily'},log:{'log-b':{date:today}}}}
    })
    const before=copy(data())
    assert.equal(select('#le-journal').dataset.view,'timeline')
    assert.ok(action('people'))
    await click('dashboard')
    assert.equal(select('.lc-board, .lc-vision'),null)
    assert.doesNotMatch(select('#le-content').textContent,/Try hiking/)
    assert.equal(action('vision','statement').textContent,'Life Vision')
    assert.equal(action('vision','periods'),null)
    assert.match(action('twelveWeekPlan').textContent,/12-Week Plan/)
    await click('vision','statement')
    assert.match(select('.le-plans').textContent,/Be present/)
    await click('back')
    await click('legacyTool',['vision','periods'])
    assert.ok(action('values'))
    assert.equal(select('.lc-horizons').children.length,8)
    await click('back')
    assert.equal(select('#le-journal').dataset.view,'dashboard')
    for (const key of ['vision','goals','commitments','attention','growth','calendar']) {
      await click('legacyTool',['dashOpen',key])
      const content=()=>select('.lc-page').textContent
      assert.doesNotMatch(content(),/Hidden decision|Excluded/)
      if (key==='vision') assert.match(content(),/Be present/)
      if (key==='goals') {
        assert.match(content(),/Overdue 1/)
        assert.match(content(),/No supporting commitments 1/)
        assert.ok(action('seeGoal','goal-a'))
      }
      if (key==='commitments') {
        assert.match(content(),/1 \/ 2/)
        assert.match(content(),/0 of 4 met/)
        assert.ok(action('planLog','plan-1'))
      }

      if (key==='attention') {
        assert.equal(select('.lc-page').querySelectorAll('[data-value="defer:entry:first"]').length,0)
        assert.equal(select('.lc-page').querySelectorAll('[data-do=dashDefer][data-value="entry:first"]').length,1)
        assert.match(content(),/Review overdue/)
        assert.doesNotMatch(content(),/Call back/)
        assert.match(content(),/last two completed periods/)
      }
      if (key==='growth') {
        assert.match(content(),/Breathe/)
        assert.match(content(),/Rest/)
      }
      if (key==='calendar') {
        for(const label of ['Weekly','Monthly','Quarterly','Yearly']) assert.ok(content().includes(label))
        for(const name of ['write','new','goalEdit','decide','dashReview']) assert.ok(action(name))
        await click('dashReview','Weekly:'+today)
        assert.ok(select('.le-guide'))
        await click('back')
      }
      await click('back')
    }
    assert.equal(bridge.pushes.length,0)
    assert.deepEqual(data(),before)
    await click('legacyTool',['dashOpen','vision'])
    await click('focusEdit')
    field('priority','Walk each morning')
    await click('focusSave')
    assert.match(select('.lc-page').textContent,/Walk each morning/)
    assert.deepEqual(data().events,before.events)
    await click('back')
    await click('legacyTool',['dashOpen','attention'])
    await click('dashDefer','entry:first')
    assert.ok(action('dashRestore','entry:first'))
    assert.ok(!action('dashDefer','entry:first'))
    await click('dashRestore','entry:first')
    assert.ok(action('dashDefer','entry:first'))
    assert.deepEqual(data().events,before.events)
    await click('back')
    await click('legacyTool',['dashOpen','commitments'])
    await click('planLog','plan-1')
    await click('planSave')
    assert.match(select('.lc-page').textContent,/2 \/ 2/)
    assert.equal(Object.keys(data().commitments['plan-1'].log).length,2)
  })
  test('Dashboard handles empty goals and lets me date a milestone without completing it '+phone,async t=>{
    const {click,select,field,data}=await screen(t,phone)
    await click('dashboard')
    assert.equal(select('.lc-actions'),null)
    await click('legacyTool',['dashOpen','goals'])
    await click('goalEdit')
    field('title','Read a book')
    field('steps','Chapter one')
    changeControl(select('[name=steps]'),'Chapter one')
    field('milestoneDue','2023-01-03')
    await click('goalSave')
    const g=Object.values(data().goals)[0]
    assert.equal(g.milestoneDates[0].date,'2023-01-03')
    assert.deepEqual(g.completedSteps,[])
    assert.equal(select('#le-journal').dataset.view,'dashSection')
    await click('back')
    assert.equal(select('[data-group=progress]'),null)
    await click('legacyTool',['dashOpen','goals'])
    assert.match(select('.lc-page').textContent,/Overdue 1/)
  })
}

for(const phone of [true,false]) {
  test('Personal Growth reads five sections, dated changes and only full periods '+phone,async t=>{
    const {click,select,action,remote,data,field}=await screen(t,phone)
    const today=balanceDate(0)
    await remote(d=>{
      Object.assign(d.events[0],{date:balanceDate(3),lesson:'Pause first',decision:true,outcomeMatch:'Met',again:'With changes'})
      d.events.push({...d.events[0],id:'second',lesson:'Pause first.',date:today})
      d.events.push({...d.events[0],id:'archived',archived:true,title:'Secret record',lesson:'Secret lesson'})
      d.goals={'goal-a':{title:'Read more',changed:balanceDate(1),status:'Completed',area:'Health',linkedIds:['first'],
        history:[{title:'Read',changed:balanceDate(8),status:'Active',linkedIds:[]}],completedSteps:[{text:'Start',date:balanceDate(5)}]}}
      const terms={start:balanceDate(6),end:'',frequency:'Daily',target:1,status:'Active'}
      d.commitments={'plan-a':{plan:{...terms,title:'Book',purpose:'',linkedIds:[],target:2,
        alignment:[{date:balanceDate(6),ids:['goal-a']}],history:[{...terms,until:balanceDate(4)},{...terms,status:'Paused',until:balanceDate(2)}]},
        log:{a:{date:balanceDate(6)},b:{date:balanceDate(3)},c:{date:balanceDate(2)},d:{date:today}}}}
      d.balanceHistory=[{date:balanceDate(5),targets:{Health:55}}]
    })
    const before=copy(data())
    await openDashboardTools(click)
    await click('legacyTool',['growth'])
    assert.equal(select('.pg-menu').querySelectorAll('button').length,5)
    const content=()=>select('.pg').textContent
    for(const k of ['goals','plans','timeline','lessons','compare']){
      await click('growthOpen',k)
      assert.ok(select('.pg'),k)
      assert.doesNotMatch(content(),/Secret|Excluded|NaN|undefined/)

      if(k==='goals'){
        assert.match(content(),/7 elapsed days/)
        assert.match(content(),/Start/)
        assert.match(content(),/Pause first/)
        assert.ok(action('seePlan','plan-a'))
      }
      if(k==='plans'){
        assert.match(content(),/30 days · 25% · 1 of 4 met/)
        assert.match(content(),/Before · 50%/)
        assert.match(content(),/After · 0%/)
      }
      if(k==='timeline') assert.match(content(),/Completed · Read more/)
      if(k==='lessons'){
        assert.match(content(),/Pause first\.? · 2/)
        assert.match(content(),/Met · 2/)
        assert.match(content(),/With changes · 2/)
      }
      if(k==='compare'){
        field('thenStart',today)
        await click('growthApply')
        assert.match(select('#pg-range .le-error').textContent,/valid dates/)
        field('thenStart','2010-01-01')
        field('thenEnd','2011-01-01')
        field('nowStart',balanceDate(10))
        await click('growthApply')
        assert.match(content(),/25% · 1 of 4 met/)
        assert.match(content(),/Not recorded/)
      }
      await click('back')
    }
    assert.deepEqual(data(),before)
    await click('growthOpen','goals')
    await click('goalEdit','goal-a')
    field('helped','Practice')
    await click('goalSave')
    assert.equal(data().goals['goal-a'].helped,'Practice')
    assert.match(content(),/Practice/)
    await click('back')
    await click('growthOpen','compare')
    await click('growthJournal')
    assert.match(select('[name=notes]').value,/younger self/)
    assert.equal(data().events.length,before.events.length)
  })
  test('Growth marking, lesson evidence and decision assessment survive offline sync '+phone,async t=>{
    const {click,select,action,remote,data,field,bridge,cache}=await screen(t,phone)
    await remote(d=>{
      Object.assign(d.events[0],{lesson:'Be prepared',decision:true,reviewDate:balanceDate(0)})
      d.events.push({id:'later',title:'Try again',area:'Health',date:balanceDate(0)})
    })
    await click('dashboard')
    await click('legacyTool',['dashOpen','growth'])
    await click('growth')
    await click('growthOpen','lessons')
    await click('growthLesson','first')
    field('status','Applied')
    field('theme','Preparation')
    select('[value="entry:later"]').checked=true
    bridge.offline=true
    await click('growthSave')
    await click('growthLesson','first')
    field('status','Integrated')
    await click('growthSave')
    assert.equal(cache().pending.length,2)
    bridge.offline=false
    await bridge.resume()
    const a=data().events[0].lessonApplication
    assert.equal(a.status,'Integrated')
    assert.equal(a.history[0].status,'Applied')
    assert.deepEqual(a.evidence,['entry:later'])
    await click('growthLesson','first')
    assert.ok(action('read','later'))
    await click('read','first')
    await click('growthMark','first')
    assert.equal(data().events[0].growthMilestone,true)
    assert.equal(data().events.length,5)
    await click('edit','first')
    field('outcomeMatch','Partly met')
    await click('save')
    assert.equal(data().events[0].outcomeMatch,'Partly met')
    assert.deepEqual(data().events[0].lessonApplication,a)
    await openDashboardTools(click)
    await click('legacyTool',['growth'])
    await click('growthOpen','timeline')
    changeControl(select('[data-growth=category]'),'Milestones')
    assert.equal(select('.pg').querySelectorAll('[data-do=read]').length,1)
    await click('read','first')
    await click('growthMark','first')
    assert.equal(data().events[0].growthMilestone,false)
  })
}


for(const phone of [false,true]){
  test('Planning, explicit follow-through, a connected journal entry and selective carry '+phone,async t=>{
    const today=balanceDate(0)
    const draft={id:'',areas:[],originalAreas:[],base:null,carry:[],
      fields:{answer15:'Take a break',answer4:'Make time',...(phone?{memory:'first'}:{})}}
    const {click,select,action,remote,data,field,bridge,cache}=await screen(t,phone,
      JSON.stringify({['focus:fwEvening:'+today]:draft}))
    const monday=balanceDate((new Date(today).getUTCDay()+6)%7)
    const next=new Date(Date.parse(monday)+7*86400000).toISOString().slice(0,10)
    const d='day:'+today,w='week:'+monday
    await remote(db=>{
      Object.assign(db.events[0],{date:today,lesson:'Practice',bookmarked:true})
      db.goals={'goal-a':{title:'Move',status:'Active',changed:balanceDate(90),history:[],linkedIds:[]}}
      db.commitments={'plan-a':{plan:{title:'Walk',purpose:'',linkedIds:[],target:3,start:balanceDate(60),end:'',status:'Active',frequency:'Weekly'}}}
    })
    await click('dashboard')
    assert.equal(select('.lc-board, .fw-banner'),null)
    await click('legacyTool',['fwOpen','fwHome:'+today])
    assert.equal(select('[data-group=dayCards]').open,false)
    assert.match(select('[data-group=dayCards] summary').textContent,/Daily overview/)
    assert.equal(select('[data-group=dayHistory]').open,false)
    assert.match(select('[data-group=dayCards] details summary').textContent,/Customize on this device/)
    await click('fwLayout','0:down')
    assert.equal(select('[data-group=dayCards]').open,true)
    assert.equal(select('[data-group=dayCards] details').open,true)
    await click('fwLayout','0:toggle')
    assert.equal(action('rhIdeal'),null)
    await click('fwLayout','0:toggle')
    assert.ok(action('rhIdeal'))
    await click('fwOpen','fwWeek:'+today)
    field('title0','Exercise')
    field('area0','Health')
    field('goal0','goal-a')
    field('plan0','plan-a')
    field('lesson0','first')
    field('title1','Finish a book')
    field('status1','Completed')
    field('title2','Visit friends')
    assert.equal(select('[name=title0]').closest('label').querySelector('em').textContent,'Priority 1')
    assert.equal(select('#fw-form').querySelectorAll('em.le-review-prompt').length,7)
    field('answer3','My family\n• Rest')
    await click('fwSave')
    assert.equal(data().focus[w].answers[3],'My family\n• Rest')
    await click('fwOpen','fwWeek:'+today)
    assert.equal(select('.fw-page .le-review-question em').textContent,'What deserves more attention?')
    assert.equal(select('.fw-page').querySelectorAll('.le-review-answer').length,2)
    assert.equal(select('[name=answer3]').value,'My family\n• Rest')
    await click('back')
    const priority=data().focus[w].items[0]
    assert.equal(priority.goal,'goal-a')
    assert.equal(priority.lesson,'first')
    assert.equal(priority.area,'Health')
    await click('fwOpen','fwDay:'+today)
    field('title0','Walk a mile')
    field('priority0',priority.id)
    field('plan0','plan-a')
    field('answer0','Curious')
    field('answer5','Let go of rushing')
    field('title1','Read a chapter')
    changeControl(select('[name=answer1]'),'Enjoy the day')
    await click('back')
    await click('fwOpen','fwDay:'+today)
    assert.equal(select('[name=title0]').value,'Walk a mile')
    await click('fwSave')
    assert.equal(data().focus[d].items[0].priority,priority.id)
    assert.equal(data().events.length,4)
    changeControl(select('#fw-item-0 select'),'Completed')
    await click('fwStatus','0')
    assert.equal(data().commitments['plan-a'].log,undefined)
    bridge.offline=true
    await click('fwLog','0')
    assert.equal(action('fwLog','0'),null)
    assert.equal(cache().pending.length,1)
    bridge.offline=false
    await bridge.resume()
    assert.equal(Object.keys(data().commitments['plan-a'].log).length,1)
    changeControl(select('#fw-item-1 select'),'Partially completed')
    await click('fwStatus','1')
    assert.equal(data().focus[d].items[1].status,'Partially completed')
    await click('fwOpen','fwEvening:'+today)
    assert.doesNotMatch(select('.fw-page').textContent,/Curious/)
    field('answer0','Dinner with family')
    field('answer1','A quiet walk')
    assert.equal(select('#fw-form select[name=memory]'),null)
    assert.doesNotMatch(select('#fw-form').textContent,/Link a memory/)
    editReflection(select)
    await click('back')
    await click('fwOpen','fwEvening:'+today)
    await click('read','daily-'+today)
    const entry=data().events.find(e=>e.focusDate===today)
    assert.doesNotMatch(entry.notes,/Walk a mile · Completed|Curious|Let go of rushing|Make time/)
    const plan=select('.le-detail details.pg-fold').textContent
    assert.match(plan,/Walk a mile · Completed/)
    assert.match(plan,/Curious/)
    assert.match(plan,/Let go of rushing/)
    assert.match(entry.notes,/A quiet walk/)
    assert.deepEqual(entry.linkedIds||[],phone?['first']:[])
    assert.equal(entry.lesson,'Make time')
    assert.match(entry.notes,/Take a break/)
    await click('back')
    assert.ok(action('read',entry.id))
    assert.equal(select('#fw-form'),null)
    bridge.totals={status:200,value:{kind:'timeTotals',from:monday,through:today,asOf:today+'T18:00:00',
      rows:[[today,'Private category',5400000],[today,null,900000],[next,'Other day',3600000]]}}
    await click('fwOpen','fwAlign:'+today)
    assert.equal(bridge.reads,undefined)
    await click('ttLoad')
    assert.match(select('.fw-page').textContent,/Tracked · 1h 45m/)
    assert.match(select('.fw-page').textContent,/Unmapped/)
    assert.doesNotMatch(select('.fw-page').textContent,/Other day/)
    assert.doesNotMatch(JSON.stringify(data()),/Private category/)
    await click('ttDisconnect')
    assert.doesNotMatch(select('.fw-page').textContent,/Private category/)
    const tomorrow=new Date(Date.parse(today)+86400000).toISOString().slice(0,10)
    await click('fwOpen','fwDay:'+tomorrow)
    field('title0','Already planned')
    await click('fwCarryStep')
    assert.equal(select('[name=title0]').value,'Already planned')
    assert.equal(select('[name=title1]').value,'Take a break')
    assert.equal(data().focus['day:'+tomorrow],undefined)
    await click('dashboard')
    assert.equal(select('.fw-banner'),null)
    await click('legacyTool',['fwOpen','fwHome:'+today])
    await click('dashReview','Weekly:'+today)
    assert.match(select('.fw-review').textContent,/Intentions · 1 of 2 completed/)
    assert.match(select('.fw-review').textContent,/Meaningful memories · 1/)
    assert.equal(data().focus['week:'+next],undefined)
    await click('fwOpen','fwWeek:'+next)
    assert.equal(select('#fw-form').querySelectorAll('[name=carry]').length,2)
    select('[name=carry]').checked=true
    await click('fwSave')
    const carried=data().focus['week:'+next].items
    assert.equal(carried.length,1)
    assert.equal(carried[0].fromPriority,priority.id)
    assert.equal(data().focus[w].items.length,3)
    assert.equal(data().events.length,5)
  })
  test('Moves respect the three item limit, retain original dates and never log a commitment '+phone,async t=>{
    const {click,select,field,data,bridge,cache}=await screen(t,phone)
    const day=balanceDate(0),full=balanceDate(-1),later=balanceDate(-2)
    await click('dashboard')
    await click('legacyTool',['fwOpen','fwDay:'+day])
    changeControl(select('#fw-date'),full)
    for(let i=0;i<3;i++) field('title'+i,'Task '+i)
    await click('fwSave')
    await click('dashboard')
    await click('legacyTool',['fwOpen','fwDay:'+day])
    field('title0','Move this')
    field('title1','Skip this')
    await click('fwSave')
    changeControl(select('#fw-item-1 select'),'Released')
    await click('fwStatus','1')
    assert.equal(data().focus['day:'+day].items[1].status,'Released')
    changeControl(select('#fw-item-0 select'),'Rescheduled')
    field('move',full)
    await click('fwStatus','0')
    assert.equal(data().focus['day:'+day].items[0].status,'Unfinished')
    assert.equal(data().focus['day:'+full].items.length,3)
    field('move',later)
    bridge.offline=true
    await click('fwStatus','0')
    assert.equal(cache().pending.length,1)
    bridge.offline=false
    await bridge.resume()
    const first=data().focus['day:'+day].items[0]
    const moved=data().focus['day:'+later].items[0]
    assert.equal(first.to,later)
    assert.equal(first.status,'Rescheduled')
    assert.equal(moved.original,day)
    assert.equal(first.id,moved.id)
    assert.equal(moved.status,'Unfinished')
    assert.equal(data().events.length,4)
  })
}

for (const phone of [false,true]) test('Apple Journal media opens only the selected entry original on '+(phone?'phone':'Mac'), async t => {
  const {select,click,remote} = await screen(t,phone)
  const name = 'AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE.mov'
  await remote(d => {
    d.events[0].entryType = 'journal'
    d.events[0].appleResources = ['../Resources/'+name,'../Resources/../../private.mov']
    d.events[1].appleResources = ['../Resources/'+name.replace('mov','jpeg')]
  })
  const handler = select('main').ownerDocument.defaultView.webkit.messageHandlers.journal
  const post = handler.postMessage
  const calls = []
  handler.postMessage = input => {
    if (!input.op.startsWith('media')) return post(input)
    calls.push([input.op, input.name])
    return Promise.resolve('YWJj')
  }
  const photo = name.replace('mov','jpeg')
  await remote(d => {
    d.events[0].appleResources.push('../Resources/'+photo)
  })
  const grid = select('.le-story .le-media')
  assert.equal(grid.children.length,2)
  assert.deepEqual(Array.from(grid.querySelectorAll("button[data-media]"), b => b.getAttribute('aria-label')), ['▶ Video 1', 'Photo 2'])
  for (const button of grid.querySelectorAll("button[data-media]")) {
    assert.equal(button.querySelector('img').hidden,false)
    button.click()
  }
  assert.deepEqual(calls.splice(0),[['mediaPreview',name],['mediaPreview',photo],['mediaOpen',name],['mediaOpen',photo]])
  await click('read','first')
  assert.equal(select('.le-media').children.length,2)
  assert.equal(select('.le-media img').hidden,false)
  select('.le-media button').click()
  assert.deepEqual(calls.splice(0),[['mediaPreview',name],['mediaPreview',photo],['mediaOpen',name]])
  assert.ok(select('.le-detail #le-editor'))
  const previews = select('.page-previews .le-media')
  assert.equal(previews.children.length,2)
  assert.deepEqual(calls.splice(0), [], 'The inline editor reuses the loaded previews')
  const photoButton = previews.querySelector(`button[data-media="${photo}"]`)
  assert.equal(photoButton.querySelector('img').hidden,false)
  photoButton.click()
  assert.deepEqual(calls,[['mediaOpen',photo]])
  assert.ok(photoButton.isConnected)
})

for(const phone of [true,false]) test('Values opens separate lists without changing stored records '+phone,async t=>{
  const {click,select,remote,data,bridge}=await screen(t,phone)
  await remote(d=>{
    const record=(id,kind,title,extra={})=>({id,kind,title,date:'2025-03-20',updated:'2025-03-20',refs:[],history:[],...extra})
    d.valuesLibrary={
      'value-b':record('value-b','value','Second',{rank:2,core:true}),
      'value-a':record('value-a','value','First',{rank:1,core:true,history:[{title:'Earlier'}]}),
      'principle-mission':record('principle-mission','principle','Separate mission'),
      'principle-a':record('principle-a','principle','Protect time',{refs:['value-a']}),
      'review-a':record('review-a','review','Past review',{value:'value-a',refs:['value-a']}),
      'entry:first':record('entry:first','annotation','Journal link',{refs:['value-b']})
    }
  })
  const before=copy(data())
  await click('dashboard')
  await click('values','core')
  assert.equal(select('.pv-list h2'),null)
  assert.ok(select('.pv-list [data-do=pvNew]'))
  const items=()=>Array.from(select('.pv-page').querySelectorAll('.pv-item > div > span'),el=>el.textContent)
  assert.deepEqual(items(),['First','Second'])
  await click('back')
  await click('values','rules')
  assert.equal(select('.pv-list h2'),null)
  assert.ok(select('.pv-list [data-do=pvNew]'))
  assert.deepEqual(items(),['Protect time'])
  assert.doesNotMatch(select('.pv-page').textContent,/Past review|Journal link|Separate mission|Alignment|Decision Journal|Living My Values/)
  await click('back')
  assert.equal(select('#le-journal').dataset.view,'dashboard')
  assert.deepEqual(data(),before)
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [false,true]) test('Values library, origins, alignment, decisions, moments and integrity '+phone,async t=>{
  const {click,field,select,remote,data,bridge}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{lesson:'Plan ahead',decision:true,expected:'Time',actual:'More time'})
    d.goals={'goal-a':{title:'Long walk',changed:'2024-01-01',status:'Active',history:[],linkedIds:[]}}
  })
  const original=copy(data().events)
  await openDashboardTools(click)
  await click('legacyTool',['values'])
  const headings=()=>Array.from(select('.pv-page').querySelectorAll('h2'),el=>el.textContent)
  assert.deepEqual(headings(),['My Core Values','My Life Principles'])
  assert.equal(select('.pv-page [data-do=pvPage], .pv-page .pg-menu'),null)
  assert.equal(bridge.pushes.length,0)
  const library=()=>Object.values(data().valuesLibrary)
  for(let i=0;i<6;i++){
    await click('pvNew','value')
    field('title','Care '+i)
    assert.equal(select('[name=core]').checked,i<5)
    if(i===5) select('[name=core]').click()
    await click('pvSave')
    if(i===5){
      assert.match(select('.le-error').textContent,/Five/)
      select('[name=core]').click()
      await click('pvSave')
    }
    assert.equal(library().length,i+1)
  }
  assert.equal(select('.pv-list').querySelectorAll(':scope > ol > li').length,5)
  assert.match(select('.pv-list details').textContent,/Care 5/)
  const id=library()[0].id
  await click('pvEdit',id)
  field('definition','Supporting family')
  await click('pvSave')
  assert.equal(library()[0].history.length,1)
  await openDashboardTools(click)
  await click('legacyTool',['lessons'])
  await click('pvLesson','first')
  assert.equal(select('[name=title]').value,'Plan ahead')
  select('[name=refs]').click()
  await click('pvSave')
  assert.equal(library().at(-1).origin,'entry:first')
  await openDashboardTools(click)
  await click('legacyTool',['values'])
  assert.deepEqual(headings(),['My Core Values','My Life Principles'])
  assert.match(select('.pv-page').textContent,/Supporting family/)
  assert.match(select('.pv-list + .pv-list').textContent,/Plan ahead/)
  const saved=copy(data().valuesLibrary)
  const principle=library().at(-1).id
  await click('pvEdit',principle)
  field('why','Protect my time')
  await click('pvSave')
  assert.deepEqual(data().valuesLibrary[principle].refs,saved[principle].refs)
  assert.equal(data().valuesLibrary[principle].origin,'entry:first')
  assert.match(select('.pv-page').textContent,/Protect my time/)
  // Exercise retained record handlers independently of the simplified page.
  await click('legacyTool',['pvPage','align'])
  await click('pvEdit','goal:goal-a')
  select('[name=refs]').click()
  await click('pvSave')
  assert.match(select('.pv-page').textContent,/active goals or commitments · 1/)
  await click('back')
  await click('legacyTool',['pvPage','choices'])
  await click('pvEdit','entry:first')
  select('[name=refs]').click()
  field('impact-'+id,'Positive')
  field('moment','Lived my value')
  field('reflection','I showed up')
  await click('pvSave')
  await click('back')
  await click('legacyTool',['pvPage','living'])
  assert.match(select('.pv-page').textContent,/Lived my value/)
  await click('back')
  await click('legacyTool',['pvPage','integrity'])
  await click('pvReview',id)
  field('score','8')
  await click('pvSave')
  assert.match(select('.pv-page').textContent,/8\/10/)
  await click('pvDetail',id)
  assert.match(select('.pv-page').textContent,/I showed up/)
  assert.deepEqual(data().events,original)
})

test('All longer guided reviews open integrity and return to the selected period',async t=>{
  const {click,select,bridge}=await screen(t,true)
  await click('year')
  for(const kind of ['Monthly','Quarterly','Yearly']){
    await click('guide',kind)
    await click('pvPage','integrity')
    assert.ok(select('.pv-page'))
    await click('back')
    assert.ok(select('.le-guide'))
  }
  assert.equal(bridge.pushes.length,0)
})

for(const phone of [true,false]) test('relationship circle, sources and one linked memory '+phone,async t=>{
  const {click,field,select,action,data,bridge,remote}=await screen(t,phone)
  await openDashboardTools(click)
  await click('legacyTool',['relationships'])
  const kinds=['circle','timeline','stay','thanks','shared','review']
  for(const k of kinds){
    await click('legacyRelationshipSection',k)
    if(k==='timeline') assert.ok(action('read','first'))
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  for(const k of kinds){
    await click('legacyRelationshipSection',k)
    await click('rcNew',k)
    field('person','Test person')
    if(k==='shared'||k==='timeline') field('title','Walk')
    if(k==='shared') field('stage','Completed')
    if(k==='circle') field('group','Friends')
    await click('rcSave')
    assert.ok(action('rcEdit'),k)
    if(k==='shared'){
      await click('rcMemory')
      assert.equal(data().events.length,fixtures.length+1)
      assert.ok(!action('rcMemory'))
      assert.ok(action('read',data().events.at(-1).id))
    }
    await click('back')
  }
  assert.equal(Object.keys(data().relationships).length,6)
  await remote(d=>{d.peopleAliases=[['Test person','New name']]})
  await click('rcOptions')
  await click('rcEdit')
  assert.equal(select('[name=person]').value,'New name')
  field('group','Family')
  await click('rcSave')
  assert.equal(Object.values(data().relationships)[0].history[0].group,'Friends')
})

for (const phone of [false,true]) test('Journal locations keep the pin separate from media on '+(phone?'phone':'Mac'), async t => {
  const {select,click,remote} = await screen(t,phone)
  await remote(d => {
    d.events[0].appleJournalLocations = [
      {source:'multiPinMap',placeName:'<Park>',city:'Lisbon'},
      {source:'photo',placeName:'<Park>'},
      {source:'video',placeName:'Harbor'}
    ]
  })
  await click('read','first')
  const text = select('.le-detail').textContent
  assert.ok(text.includes('Location · <Park>, Lisbon'))
  assert.ok(text.includes('Media location · Harbor'))
  assert.equal(text.split('<Park>').length,2)
  assert.equal(select('.le-detail park'),null)
})

for (const phone of [false, true]) {
  test('entry tags are independent of life areas, phone=' + phone, async t => {
    const {click, field, data, select, text} = await screen(t, phone)
    await click('read', 'first')
    await click('entryText')
    field('entryTags', '#Weekend, weekend，家庭, Family time')
    await click('save')
    assert.equal(data().events[0].entryTags, 'Weekend, 家庭, Family time')
    assert.equal(data().events[0].area, 'Health')
    assert.equal(select('.le-cats .le-tag.le-entry-tag').textContent, '#Family time')
    await click('entryTag', 'Weekend')
    assert.match(select("body").textContent, /Walk/)
    assert.doesNotMatch(select("body").textContent, /Dinner together/)
    await click('read', 'first')
    await click('quick-tags','first')
    const tags=select('[name=entryTags]')
    assert.equal(tags.value, 'Weekend, 家庭, Family time')
    tags.value=''
    tags.dispatchEvent(new tags.ownerDocument.defaultView.Event('input',{bubbles:true}))
    await click('save')
    assert.equal(data().events[0].entryTags, '')
  })
}

for (const phone of [false, true]) test('compact Add tag opens the journal editor, phone=' + phone, async t => {
  const { remote, select, click } = await screen(t, phone)
  await remote(d => { d.events[0].entryType = 'journal' })
  const add = select('.le-cats .le-missing-tag[data-value="first"]')
  assert.equal(add.textContent, '+ Add tag')
  assert.ok(!add.classList.contains('le-hashtag'))
  await click('edit', 'first')
  assert.ok(select('[name=entryTags]'))
})

for (const phone of [true,false]) test('review untagged journals across years and suggest existing tags '+phone, async t => {
  const {remote,click,select,data,field,action} = await screen(t,phone)
  await remote(d => {
    d.events[1].entryTags = "Travel"
    d.tagCatalog = [{name:'Humor',area:'Character'}]
    d.events[0].entryTags = 'Humor, 家庭'
    d.events[2].entryType = 'journal'
    d.events[2].entryTime = '10:20'
    d.events[2].notes = 'Family dinner'
    d.events[3].entryType = 'journal'
  })
  await click('areas')
  await click('tagManager')
  assert.equal(action('untagged').textContent, 'Untagged Review (1)')
  await click('untagged')
  assert.equal(select('.le-story .le-missing-tag[data-value="older"]').textContent, 'Open full editor')
  await click('edit','older')
  field('entryTags',' # ,， ')
  await click('save')
  assert.match(select('.le-error').textContent,/at least one tag/)
  assert.equal(data().events[2].entryTags,undefined)
  chooseSavedTag(select,'Add “Dinner”','Dinner')
  chooseSavedTag(select,'Humor','hu')
  await click('save')
  assert.equal(data().events[2].entryTags,'Dinner, Humor')
  assert.match(select('body').textContent,/All visible memories have tags/)
})

for(const phone of [true,false]) test('Life story chapters, links, private letters and drafts '+phone,async t=>{
  const {select,action,click,field,data,bridge,remote}=await screen(t,phone)
  await remote(d=>{
    d.events[0].appleResources=['../Resources/11111111-1111-1111-1111-111111111111.jpeg']
    d.goals={g:{title:'Completed walk',status:'Completed',history:[],linkedIds:[]}}
    d.valuesLibrary={v:{id:'v',kind:'value',title:'Trust'}}
  })
  const original=copy(data().events)
  await openDashboardTools(click)
  await click('legacyTool',['legacy'])
  const kinds=['chapters','turns','achievements','challenges','wisdom','letters']
  for(const k of kinds){
    await click('lsPage',k)
    assert.ok(action('lsNew'))
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  for(const k of kinds){
    await click('lsPage',k)
    await click('lsNew')
    field('title',k+' <b>中文</b>')
    field('date','2020-01-01')
    if(k==='chapters'){
      field('end','2019-01-01')
      await click('lsSave')
      assert.match(select('#ls-status').textContent,/end date/)
      field('end','2024-12-31')
      await click('lsAdd','person:Test person')
      await click('lsAdd','entry:first')
      await click('back')
      await click('lsEdit')
      assert.equal(select('[name=title]').value,k+' <b>中文</b>')
      assert.ok(action('lsRemove','entry:first'))
    }
    if(k==='achievements') await click('lsAdd','goal:g')
    if(k==='wisdom') await click('lsAdd','pv:v')
    if(k==='letters'){
      field('body','Private text')
      field('revisit','2022-01-01')
    }
    await click('lsSave')
    await click('lsOpen')
    if(k==='chapters'){
      assert.ok(action('read','first'))
      assert.ok(action('read','older'))
      assert.equal(select('.ls-page [data-value="hidden"]'),null)
      assert.ok(select('.ls-page [data-media]'))
      assert.equal(select('.ls-page').querySelectorAll('[data-value="first"]').length,1)
    }
    if(k==='achievements') assert.ok(action('seeGoal','g'))
    if(k==='wisdom') assert.ok(action('pvDetail','v'))
    await click('back')
    await click('back')
  }
  assert.equal(Object.keys(data().lifeStory).length,6)
  assert.deepEqual(data().events,original)
  await click('dashboard')
  assert.equal(action('lsOpen'),null)
  assert.doesNotMatch(select('#le-journal').textContent,/ready to revisit/)
  assert.doesNotMatch(select('#le-journal').textContent,/Private text|letters <b>|challenges <b>/)
})

test('Life story links completed goals without copying source records and permits overlapping chapters',async t=>{
  const {select,action,click,field,data,remote}=await screen(t,false)
  await remote(d=>{d.goals={'goal-walk':{title:'Walk every day',changed:'2024-01-01',status:'Completed',history:[],linkedIds:[]}}})
  const original=copy(data().goals)
  await openDashboardTools(click)
  await click('legacyTool',['vision','goals'])
  await click('vision','periods')
  await click('lsAchieve','goal:goal-walk')
  assert.equal(select('[name=title]').value,'Walk every day')
  await click('lsSave')
  assert.ok(!action('lsAchieve','goal:goal-walk'))
  await click('lsOpen')
  assert.ok(action('seeGoal','goal-walk'))
  await openDashboardTools(click)
  await click('legacyTool',['legacy'])
  await click('lsPage','chapters')
  for(const title of ['Home','Work']){
    await click('lsNew')
    field('date','2020-01-01')
    field('title',title)
    await click('lsSave')
  }
  for(const x of Object.values(data().lifeStory).filter(x=>x.kind==='chapters')){
    await click('lsOpen',x.id)
    assert.ok(action('read','first'))
    await click('back')
  }
  assert.deepEqual(data().goals,original)
  assert.deepEqual(data().events,fixtures)
})

function chooseSavedTag(find, name, term) {
  const query = find('#le-tag-query')
  query.focus()
  query.value = term
  query.dispatchEvent(new query.ownerDocument.defaultView.Event('input',{bubbles:true}))
  const list = find('#le-tag-options')
  assert.equal(list.hidden,false)
  // Area roots show a folder prefix. Match the full label, including any ancestor path.
  const option = [...list.children].find(item => {
    const label = item.children[1].textContent
    return label === name || (label === '📁 ' + name &&
      item.getAttribute('aria-label')?.startsWith(name + ', parent tag'))
  })
  assert.ok(option,name)
  option.click()
  assert.equal(query.value,'')
  assert.equal(list.hidden,true)
  const selected = find('[name=entryTags]').value.split(', ')
  const chips = [...find('#le-tag-tags').querySelectorAll('button')].map(button => button.getAttribute('aria-label').slice(7))
  assert.deepEqual(chips,selected.sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase())))
}

for (const phone of [true,false]) test('new journal picks multiple saved tags alongside typed tags '+phone, async t => {
  const {remote,click,select,field} = await screen(t,phone)
  await remote(d => { d.events[0].entryTags = 'A,B,C,D,E,F,G,家庭' })
  await click('compose')
  assert.equal(select('[name=notes]').hasAttribute('placeholder'), false)
  assert.equal(select('[name=notes]').value, '')
  chooseSavedTag(select,'Add “Custom”','#Custom')
  chooseSavedTag(select,'A','a')
  chooseSavedTag(select,'家庭','庭')
  const query = select('#le-tag-query')
  const w = query.ownerDocument.defaultView
  query.value = 'g'
  query.dispatchEvent(new w.Event('input',{bubbles:true}))
  for (const key of ['ArrowDown','Enter'])
    query.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true}))
  assert.equal(select('[name=entryTags]').value,'Custom, A, 家庭, G')
  w.HTMLDialogElement.prototype.showModal = function(){ this.open = true }
  w.HTMLDialogElement.prototype.close = function(){ this.open = false; this.onclose() }
  select('.lp-browse').click()
  const dialog = w.document.querySelector('.lp-browser')
  const g = [...dialog.querySelectorAll('.lp-branch button')].find(b=>b.textContent==='G')
  assert.equal(g.getAttribute('aria-pressed'),'true')
  g.click()
  assert.ok(dialog.open)
  assert.equal(g.getAttribute('aria-pressed'),'false')
  dialog.querySelector('.lp-top button').click()
  assert.equal(dialog.isConnected,false)
  assert.equal(select('[name=entryTags]').value,'Custom, A, 家庭')
  assert.ok(select('#le-person-query'))
})

for (const phone of [true,false]) for (const journal of [true,false]) {
  test('edit with saved tags, phone='+phone+' journal='+journal, async t => {
    const {remote,click,select,data} = await screen(t,phone)
    await remote(d => {
      if (journal) d.tagCatalog = [{name:'Custom',area:'Health'}]
      if (journal) Object.assign(d.events[0], {entryType:'journal', entryTime:'10:20'})
      d.events[0].entryTags = 'Custom'
      d.events[1].entryTags = 'Travel, 家庭'
    })
    await click('read','first')
    if (journal) assert.ok(select('.le-detail #le-editor'))
    else await click('entryText')
    if (journal) {
      const people = select('#le-people')
      assert.equal(people.closest('details'), null)
      assert.ok(people.previousElementSibling.contains(select('#le-tag-tags')))
      assert.match(people.textContent, /Test person/)
    }
    select('#le-tag-tags button').click()
    assert.equal(select('[name=entryTags]').value,'')
    chooseSavedTag(select,'Custom','cus')
    chooseSavedTag(select,'Travel','VEL')
    chooseSavedTag(select,'家庭','家')
    select('#le-tag-tags [aria-label="Remove Travel"]').click()
    await click('save')
    assert.equal(data().events[0].entryTags,'Custom, 家庭')
    assert.equal(data().events[0].entryType === 'journal',journal)
    if (journal) await click('read', 'first')
    else await click('entryText')
    assert.equal(select('[name=entryTags]').value,'Custom, 家庭')
  })
}

for(const phone of [true,false]) test('Bookshelf private preview, drafts, captions, ordering and reading '+phone,async t=>{
  const {select,action,click,field,remote,data,bridge}=await screen(t,phone)
  await remote(d=>{
    d.events[0].appleResources=['../Resources/11111111-1111-1111-1111-111111111111.jpeg']
    d.events[0].bookmarked=true
    d.reflections={'2023':'Our year'}
    d.lifeStory={a:{id:'a',title:'Letter',kind:'letters',body:'Hello',date:'2020-01-01',refs:[]}}
  })
  const original=copy(data())
  await openDashboardTools(click)
  await click('legacyTool',['bookshelf'])
  await click('bkSample')
  await click('bkGo','gate')
  await click('bkMark')
  await click('bkMode')
  await click('back')
  assert.equal(bridge.pushes.length,0)
  await click('bkNew')
  field('title','Family · 家庭')
  field('chapterTitle','Together')
  assert.ok(!action('bkAdd','entry:hidden'))
  await click('bkAdd','entry:first')
  field('caption-0-0','Photo <b>1</b>')
  await click('bkAppend')
  field('chapterTitle','Earlier')
  await click('bkAdd','entry:older')
  await click('bkSort')
  await click('back')
  await click('bkEdit')
  assert.equal(select('[name=chapterTitle]').value,'Earlier')
  await click('bkPreview')
  assert.match(select('.bk-paper').textContent,/家庭/)
  await click('back')
  assert.equal(bridge.pushes.length,0)
  await click('bkSave')
  const b=Object.values(data().lifeBooks)[0]
  assert.deepEqual(b.chapters.map(c=>c.title),['Earlier','Together'])
  assert.equal(b.chapters[1].items[0].media[0].caption,'Photo <b>1</b>')
  assert.ok(!JSON.stringify(b).includes('Testing'))
  await click('bkRead',b.id)
  await click('bkGo','entry:first')
  assert.match(select('.bk-paper').textContent,/Testing/)
  assert.equal(select('.bk-paper figcaption').textContent,'Photo <b>1</b>')
  await click('bkMark')
  await click('back')
  await click('bkRead',b.id)
  assert.equal(action('bkMark').textContent,'Remove bookmark')
  await click('back')
  assert.deepEqual(data().events,original.events)
  assert.deepEqual(data().lifeStory,original.lifeStory)
  await remote(d=>{d.events[0].archived=true})
  await click('bkRead',b.id)
  assert.equal(action('bkGo','entry:first'),null)
  assert.doesNotMatch(select('.bk-page').textContent,/Testing/)
})

for (const phone of [true, false]) test('life event writing fields first and dates in toolbar panel, phone=' + phone, async t => {
  const { click, select } = await screen(t, phone)
  await click('read', 'first')
  await click('entryText')
  assert.equal(select('[name=title]').closest('label').textContent.trim(), 'Title')
  assert.equal(select('#le-body-label').textContent, 'Event')
  assert.equal(select('[name=notes]').rows, 10)
  assert.equal(select('[name=notes]').value, fixtures[0].notes)
  const fields = ['[name=title]', '[name=notes]', '[name=entryTags]', '#le-people', '#le-choices', '.le-links']
  assert.ok(select('.event-dates').hidden)
  select('[data-page=date]').click()
  assert.equal(select('.event-dates').hidden,false)
  assert.ok(select('.event-dates [name=date]'))
  assert.ok(select('.event-dates [name=endDate]'))
  for (let i = 1; i < fields.length; i++) {
    assert.ok(select(fields[i-1]).compareDocumentPosition(select(fields[i])) & 4, fields[i])
  }
})

for (const phone of [false,true]) test('Journal map precedes numbered photos on '+(phone?'phone':'Mac'), async t => {
  const {select,click,remote} = await screen(t,phone)
  const base = '../Resources/AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE'
  await remote(d => Object.assign(d.events[0], {
    appleExportFile:'entry.html', appleResources:[base+'.jpeg',base+'.heic'],
    appleJournalLocations:[{source:'multiPinMap',placeName:'Park'}]
  }))
  await click('read','first')
  const map = select('.le-detail .le-map')
  assert.match(map.previousElementSibling.textContent,/Location · Park/)
  assert.equal(map.textContent,'Location map')
  assert.equal(map.nextElementSibling.querySelector('button').getAttribute('aria-label'),'Photo 1')
  assert.equal(map.querySelector('button').dataset.media,base.split('/').pop()+'.heic')
})

for (const phone of [false,true]) test('Native memory map handles pins, directions and navigation on '+(phone?'phone':'Mac'), async t => {
  const {select,click,remote} = await screen(t,phone)
  const handler = select('main').ownerDocument.defaultView.webkit.messageHandlers.journal
  const post = handler.postMessage, calls = []
  handler.postMessage = input => {
    if (input.op !== 'memoryMap') return post(input)
    calls.push(copy(input))
    return Promise.resolve(true)
  }
  const base = '../Resources/AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE'
  const pin = {latitude:38, longitude:-78, placeName:'Park "A"'}
  await remote(d => {
    d.events[0].appleResources = [base+'.jpeg',base+'.heic']
    d.events[0].appleExportFile = 'entry.html'
    d.events[0].appleJournalLocations = [
      {...pin,source:'multiPinMap'}, {...pin,source:'photo'}, {...pin,latitude:95},
      {...pin,longitude:null}, {...pin,latitude:39}]
  })
  await click('read','first')
  const slot = select('.le-live-map')
  assert.match(slot.previousElementSibling.textContent,/Location · Park/)
  assert.equal(calls.at(-1).pins.length,2)
  const initial = calls.at(-1)
  select('.le-recenter').click()
  assert.notEqual(calls.at(-1),initial)
  assert.equal(calls.at(-1).recenter,true)
  assert.deepEqual(calls.at(-1).pins,initial.pins)
  assert.equal(calls.at(-1).pins[0].name,pin.placeName)
  assert.equal(select('.le-detail').querySelector('.le-map'),null)
  assert.equal(select('.le-media').querySelector('button').getAttribute('aria-label'),'Photo 1')
  select('.le-open-map').click()
  assert.ok(calls.at(-1).open)
  await click('back')
  assert.ok(calls.at(-1).clear)
  await remote(d => { d.events[0].appleJournalLocations = [pin]; delete d.events[0].appleResources })
  await click('read','first')
  assert.equal(calls.at(-1).pins.length,1)
})

for(const phone of [true,false]) test('Book PDF requires approval, enforces permissions and excludes unselected data '+phone,async t=>{
  const {select,click,remote,bridge,data}=await screen(t,phone)
  const id='book-'+'a'.repeat(32)
  await remote(d=>{
    d.lifeBooks={[id]:{id,title:'Private Title',subtitle:'Private Subtitle',style:'Classic Memoir',season:'fall',
      chapters:[{id:'one',title:'Excluded',intro:'Family tension',items:[{key:'entry:first',media:[]},{key:'entry:hidden',media:[]}]}]}}
  })
  const before=copy(data().events)
  function set(name,value){
    const el=select('[name="'+name+'"]')
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  const pick=i=>select('[name="pick-'+i+'"]')
  await openDashboardTools(click)
  await click('legacyTool',['bookshelf'])
  await click('bpStart',id)
  assert.equal(pick(0).checked,false)
  assert.ok(!pick(3))
  assert.match(select('#bp-form').textContent,/Health/)
  set('rule-1','Excluded')
  set('rule-2','Selected people')
  set('names-2','Amy, 小明')
  await click('bpStore')
  assert.equal(pick(1).disabled,true)
  set('audience','Family')
  assert.equal(pick(2).disabled,true)
  set('audience','Selected people')
  set('who','Am')
  assert.equal(pick(2).disabled,true)
  set('who','小明')
  pick(2).click()
  await click('bpFormat')
  await click('bpSize','Square')
  await click('bpConfirm')
  await click('bpGenerate')
  assert.ok(!bridge.pdf)
  select('#bp-agree').click()
  await click('bpGenerate')
  assert.equal(bridge.pdf.format,'Square')
  assert.equal(bridge.pdf.parts.length,1)
  assert.match(bridge.pdf.parts[0].body,/Testing/)
  assert.doesNotMatch(JSON.stringify(bridge.pdf),/Private Title|Private Subtitle|Family tension|Excluded|小明/)
  assert.deepEqual(before,data().events)
  bridge.pdf=null
  select('#bp-agree').click()
  await remote(d=>{d.events[0].notes='Unreviewed change'})
  assert.equal(select('#bp-agree'),null)
  assert.ok(!bridge.pdf)
})

test('Book PDF sample works without writes or journal content',async t=>{
  const {select,click,bridge}=await screen(t,true)
  await openDashboardTools(click)
  await click('legacyTool',['bookshelf'])
  await click('bpStart','')
  select('[name=pick-0]').click()
  select('[name=pick-4]').click()
  await click('bpFormat')
  await click('bpConfirm')
  select('#bp-agree').click()
  await click('bpGenerate')
  assert.equal(bridge.pdf.title,'The Long Way Home')
  assert.match(bridge.pdf.parts[0].body,/厨房/)
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [false,true]) test('Most Used tags rank direct visible uses by area '+phone, async t => {
  const {remote,click,select,bridge} = await screen(t,phone)
  await remote(d=>{
    d.tagCatalog = [{name:'Walk',area:'Health'}, {name:'Books',area:'Intellectual'}, {name:'Unused',area:'Health'}]
    Object.assign(d.events[0],{entryType:'journal',entryTags:'Books, Walk, A, B, C, D, E, F, G, H, I'})
    Object.assign(d.events[1],{entryType:'journal',entryTags:'Walk'})
    Object.assign(d.events[2],{entryType:'journal',entryTags:'Books',archived:true})
    Object.assign(d.events[3],{entryType:'journal',entryTags:'Books'})
  })
  await click('tagManager')
  const ranked=()=>Array.from(select('.tm-popular').querySelectorAll('button'),b=>[b.dataset.value,b.querySelector('b').textContent])
  assert.equal(ranked().length,10)
  assert.deepEqual(ranked().slice(0,2),[['Walk','2'],['A','1']])
  const tint = area => select(`section[data-section="${area}"]`).style.getPropertyValue('--tag-area')
  const popularTint = name => select(`.tm-popular [data-value="${name}"]`).style.getPropertyValue('--tag-area')
  const health = tint('Health'), intellectual = tint('Intellectual')
  assert.ok(health && intellectual && health !== intellectual)
  assert.equal(tint(''),'')
  assert.equal(popularTint('Walk'),health)
  assert.equal(popularTint('A'),'')
  await click('tmArea','Health')
  assert.equal(tint('Health'),health)
  await click('tmArea','*')
  assert.equal(tint('Health'),health)
  assert.equal(tint('Intellectual'),intellectual)
  const jump = select('#tm-jump')
  assert.deepEqual(Array.from(jump.options, o => o.textContent), ['All areas','Health','Intellectual','Unassigned'])
  jump.value = 'Intellectual'
  jump.dispatchEvent(new jump.ownerDocument.defaultView.Event('input', {bubbles:true}))
  assert.equal(select('#tm-jump').value, 'Intellectual')
  assert.equal(select('section[data-section="Intellectual"] h2').textContent, 'Intellectual')
  assert.equal(tint('Intellectual'),select('.tm-areas [aria-pressed=true]').style.getPropertyValue('--area'))
  assert.equal(popularTint('Books'),intellectual)
  assert.deepEqual(ranked(),[['Books','1']])
  const input=select('#tm-query')
  for (const value of ['zzz','']) {
    input.value=value
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
    assert.equal(select('.tm-popular').hidden,!!value)
  }
  await click('tmSelect','Books')
  assert.ok(select('#tm-name'))
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [false,true]) test('Tag Manager preview, merge, undo and stale review '+(phone?'phone':'Mac'), async t=>{
  const {remote,click,select,action,data,bridge} = await screen(t,phone)
  await remote(d=>{
    for(const i of [0,1,3]) Object.assign(d.events[i],{entryType:'journal',entryTags:i===1?'趣事, Walk':'#Walk， fun'})
    d.events[2].entryTags='Walk'
  })
  const original=copy(data())
  await click('areas')
  await click('tagManager')
  await click('tmSelect','Walk')
  assert.match(select('.tm').textContent,/Used in 2 journal entries/)
  await click('tmPick','趣事')
  assert.equal(select('.tm').querySelectorAll('article').length,2)
  assert.equal(bridge.pushes.length,0)
  await click('tmApply')
  assert.deepEqual(data().events.map(e=>e.entryTags),['趣事, fun','趣事','Walk','#Walk， fun'])
  await click('tmUndo')
  assert.equal(bridge.pushes.length,1)
  await click('tmApply')
  assert.deepEqual(data(),original)
  await click('tmSelect','Walk')
  const input=select('#tm-name')
  input.value='Hiking'
  input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await click('tmPreview')
  assert.match(select('.tm').textContent,/Hiking/)
  bridge.beforePush=d=>{d.events[0].entryTags='Other'}
  await click('tmApply')
  assert.equal(data().events[0].entryTags,'Other')
  assert.equal(data().events[1].entryTags,'趣事, Walk')
  assert.ok(!action('tmUndo'))
})

for (const phone of [false,true]) test('Convert to People review and safe undo '+(phone?'phone':'Mac'), async t=>{
  const {remote,click,select,action,data,bridge} = await screen(t,phone)
  const type = (id,value)=>{
    const input=select('#tm-'+id)
    input.value=value
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  await remote(d=>{
    d.peopleAliases=[['Old','Alex 张']]
    for (const i of [0,1,3]) Object.assign(d.events[i],{entryType:'journal',entryTags:i===1?'Alex':'#alex， Fun'})
    d.events[2].entryTags='Alex'
    d.events[2].people='Alex 张'
    d.events.push({...d.events[1],id:'linked',people:'Old，Ben'},
      {...d.events[1],id:'archive',archived:true})
  })
  const original=copy(data())
  async function start(){
    await click('areas')
    await click('tagManager')
    await click('tmSelect','alex')
    await click('tmConvert')
  }
  await start()
  await click('tmPerson','Alex 张')
  await click('tmConvertPreview')
  assert.ok(!action('tmApply'))
  type('topic','Family')
  await click('tmConvertPreview')
  await click('tmRevise')
  assert.equal(select('#tm-person').value,'Alex 张')
  assert.equal(select('#tm-topic').value,'Family')
  await click('tmConvertPreview')
  assert.match(select('.tm').textContent,/People after · Test person, Alex 张/)
  assert.equal(select('.tm').querySelectorAll('article').length,3)
  assert.equal(bridge.pushes.length,0)
  await click('tmCancel')
  assert.deepEqual(data(),original)
  await click('tmSelect','alex')
  await click('tmConvert')
  type('person','Old')
  type('topic','Family')
  await click('tmConvertPreview')
  await click('tmApply')
  const expected=copy(original)
  Object.assign(expected.events[0],{entryTags:'Fun',people:'Test person, Alex 张'})
  Object.assign(expected.events[1],{entryTags:'Family',people:'Alex 张'})
  expected.events[4].entryTags='Family'
  assert.deepEqual(data(),expected)
  await click('tmUndo')
  assert.equal(bridge.pushes.length,1)
  await click('tmApply')
  assert.deepEqual(data(),original)
  await click('tmSelect','alex')
  await click('tmConvert')
  await click('tmEmpty')
  type('person','New, Invalid')
  await click('tmConvertPreview')
  assert.ok(!action('tmApply'))
  type('person','New 新')
  await click('tmConvertPreview')
  await click('tmApply')
  assert.equal(data().events[1].entryTags,'')
  assert.equal(data().events[1].people,'New 新')
  await remote(d=>{d.events[1].people='Another name'})
  await click('tmUndo')
  assert.ok(!action('tmApply'))
  assert.equal(bridge.pushes.length,3)
})

for(const phone of [true,false]){
  test('Annual yearbook suggestions require explicit selection '+phone,async t=>{
    const {click,select,bridge,data}=await screen(t,phone)
    await openDashboardTools(click)
    await click('legacyTool',['bookshelf'])
    await click('bkYear')
    assert.equal(select('#bk-annual').querySelectorAll('article').length,10)
    assert.equal(select('#bk-annual input:checked'),null)
    await click('bkChooseYear',data().events[0].date.slice(0,4))
    const first=select('#bk-annual input')
    assert.ok(first)
    first.checked=true
    await click('bkBuildYear')
    assert.match(select('[name=title]').value,/Our Family/)
    assert.equal(select('#bk-order').children.length,10)
    assert.equal(bridge.pushes.length,0)
  })
  test('Digital archive sample requires approval '+phone,async t=>{
    const {click,select,bridge}=await screen(t,phone)
    await openDashboardTools(click)
    await click('legacyTool',['bookshelf'])
    await click('bpArchive')
    await click('bpSample')
    await click('bpFormat')
    await click('bpGenerate')
    assert.equal(bridge.archive,undefined)
    select('#bp-agree').checked=true
    await click('bpGenerate')
    assert.equal(bridge.archive.title,'The Long Way Home')
    assert.equal(bridge.archive.parts.length,4)
    assert.equal(bridge.pushes.length,0)
  })
}

for (const phone of [false,true]) test('Suggested Tags stay optional and local '+(phone?'phone':'Mac'),async t=>{
  const {remote,select,click,bridge,data}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog = [{name:'Family',area:'Social'}]
    Object.assign(d.events[2],{entryType:'journal',entryTags:'Travel, Cooking, Art',notes:'Basil tomato soup recipe'})
    Object.assign(d.events[1],{entryType:'journal',entryTags:'Garden',notes:'Planting purple tulips beside greenhouse'})
    Object.assign(d.events[3],{entryType:'journal',entryTags:'Hidden'})
    d.events.push({...d.events[1],id:'archived',archived:true,entryTags:'Secret'})
    Object.assign(d.events[0],{entryType:'journal',entryTime:'10:20',entryTags:'Family',title:'Travel',notes:'今晚做饭 Hidden Secret party'})
  })
  const original=copy(data())
  await click('read','first')
  assert.ok(select('.le-detail #le-editor'))
  const ideas=()=>[...select('.le-tag-ideas').querySelectorAll('button')].map(b=>b.textContent)
  const value=()=>select('[name=entryTags]').value
  assert.deepEqual(ideas(),['#Travel','#Cooking'])
  assert.equal(value(),'Family')
  assert.deepEqual(data(),original)
  assert.equal(bridge.pushes.length,0)
  await click('save')
  assert.equal(data().events[0].entryTags,'Family')
  await click('read', 'first')
  select('.le-tag-ideas button').click()
  assert.equal(value(),'Family, Travel')
  assert.deepEqual(ideas(),['#Cooking'])
  assert.equal(data().events[0].entryTags,'Family')
  select('#le-tag-tags [aria-label="Remove Travel"]').click()
  assert.equal(value(),'Family')
  const type=(s,v)=>{
    const el=select(s)
    el.value=v
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  type('[name=title]','Spring')
  type('[name=notes]','Planting purple tulips in the greenhouse')
  await new Promise(r=>setTimeout(r,320))
  assert.deepEqual(ideas(),['#Garden'])
  select('.le-tag-ideas button').click()
  await click('save')
  assert.equal(data().events[0].entryTags,'Family, Garden')
})

for (const phone of [false,true]) test('New journal suggestions use existing names and preserve typed tags '+phone,async t=>{
  const {remote,select,click,bridge}=await screen(t,phone)
  await remote(d=>{d.events[0].entryTags='Reading, Cooking, HomeHomeHooray'})
  await click('compose')
  const panel=select('.le-tag-ideas')
  assert.ok(panel.hidden)
  const type=(el,v)=>{
    el.value=v
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  type(select('[name=title]'),'Home Home Hooray')
  type(select('[name=notes]'),'今天读完一本书，还做饭了。旅行')
  await new Promise(r=>setTimeout(r,320))
  const tags=select('[name=entryTags]')
  assert.equal(tags.value,'')
  assert.equal(panel.querySelectorAll('button').length,3)
  assert.ok(!panel.textContent.includes('Travel'))
  const query=select('#le-tag-query')
  type(query,'Custom')
  panel.querySelector('[aria-label="Add suggested tag Reading"]').click()
  assert.equal(query.value,'Custom')
  assert.equal(tags.value,'Reading, Custom')
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [false,true]) test('Tag Cleanup reviews spelling, duplicates and selected vague tags '+phone,async t=>{
  const {remote,click,select,action,bridge,data}=await screen(t,phone)
  await remote(d=>{
    for (const e of d.events) Object.assign(e,{entryType:'journal',entryTime:'09:30'})
    d.events[0].entryTags='#AquisitionManager， Stuff, Travel'
    d.events[1].entryTags='Stuff, Travle, Travel'
    d.events[2].entryTags='travel, 家庭'
    d.events[3].entryTags='AquisitionManager, Hidden'
    d.events.push({...d.events[1],id:'archive',archived:true,entryTags:'Other'})
    d.events.push({id:'event',area:'Social',date:'2024-02-01',entryTags:'Stuff, Misc'})
  })
  const original=copy(data())
  const review=async name=>{
    if (select('.tc-group')) await click('back')
    await click('tmSection',name==='Stuff'?'vague':name==='AquisitionManager'?'spelling':'duplicates')
    const b=select('[aria-label="Review #'+name+'"]')
    assert.ok(b,name)
    await click('tmReview',b.dataset.value)
  }
  const type=val=>{
    const el=select('#tm-name')
    el.value=val
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  await click('areas')
  await click('tagManager')
  await click('tmCleanup')
  assert.match(select('.tm').textContent,/Spelling issues/)
  assert.match(select('.tm').textContent,/Vague tags/)
  assert.doesNotMatch(select('.tm').textContent,/Hidden|Other|Misc/)
  assert.equal(select('.le-navtitle').textContent,'Tag Cleanup')
  await click('tmSection','roots')
  assert.ok(action('tmSelect','Stuff'))
  assert.ok(!action('tmSelect','Hidden'))
  await click('tmSelect','Stuff')
  await click('back')
  assert.match(select('.tm').textContent,/Tags without parents/)
  await click('back')
  await click('tmSection','unused')
  assert.ok(!action('tmSelect','Stuff'))
  await click('back')
  await click('back')
  assert.equal(action('tmStart').textContent,'Filter tags')
  await click('tmCleanup')
  await review('AquisitionManager')
  assert.equal(select('#tm-name').value,'AcquisitionManager')
  await click('tmPreview')
  assert.equal(select('.tm').querySelectorAll('article').length,1)
  await click('tmCancel')
  assert.equal(bridge.pushes.length,0)
  await review('Travle')
  await click('tmPreview')
  assert.match(select('.tm').textContent,/After · Stuff, Travel/)
  await click('tmApply')
  assert.equal(data().events[1].entryTags,'Stuff, Travel')
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
  await click('tmCleanup')
  await review('travel')
  await click('tmSwap')
  assert.equal(select('#tm-name').value,'travel')
  await click('tmPreview')
  assert.equal(select('.tm').querySelectorAll('article').length,2)
  await click('tmCancel')
  await review('Stuff')
  assert.equal(select('#tc-count').textContent,'0 of 2 selected')
  type('家庭')
  await click('tmPreview')
  assert.ok(!action('tmApply'))
  select('[data-entry="first"]').click()
  await click('tmPreview')
  await click('tmRevise')
  assert.ok(select('[data-entry="first"]').checked)
  await click('tmPreview')
  await click('tmApply')
  const expected=copy(original)
  expected.events[0].entryTags='AquisitionManager, 家庭, Travel'
  assert.deepEqual(data(),expected)
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
  await click('tmCleanup')
  await review('AquisitionManager')
  await click('tmPreview')
  bridge.beforePush=d=>{d.events[0].entryTags='Different'}
  await click('tmApply')
  assert.equal(data().events[0].entryTags,'Different')
  assert.ok(!action('tmUndo'))
})

for (const phone of [false,true]) test('Untagged Review saves only one entry on Done and supports retry and undo '+phone,async t=>{
  const {remote,select,click,action,data,bridge}=await screen(t,phone)
  await remote(d=>{
    d.events[1].entryTags = d.events[2].entryTags = "Travel"
    Object.assign(d.events[0],{entryType:'journal',entryTags:'Travel, Cooking'})
    d.events[3].entryType='journal'
    for (let i=1;i<=12;i++) d.events.push({id:'j'+i,entryType:'journal',area:'Health',
      title:'Travel '+i,date:'2023-02-'+String(i).padStart(2,'0'),notes:'做饭 <b>test</b>',
      ...(i===7 ? {entryTags:'  ,， '} : {})})
    d.events.push({...d.events.at(-1),id:'archived',archived:true})
  })
  const original=copy(data())
  await click('areas')
  await click('tagManager')
  await click('untagged')
  assert.ok(!action('urPreview') && !action('urClear'))
  await click('urSize','5')
  assert.equal(select('.ur').querySelectorAll('[data-ur-row]').length,5)
  await click('urNext')
  assert.ok(!action('urTags','j12'))
  await click('urPrev')
  await click('urPick','Travel')
  const picker=()=>select('dialog.lp-browser[open]')
  assert.match(picker().querySelector('.lp-picked').textContent,/Travel/)
  picker().querySelector('.lp-top button').click()
  assert.deepEqual(data(),original)
  await click('urTags','j12')
  for (const name of ['Travel','Cooking'])
    Array.from(picker().querySelectorAll('.lp-groups button')).find(b=>b.textContent===name).click()
  const done=picker().querySelector('.lp-top button:last-child')
  bridge.failWrite=true
  await done.onclick()
  assert.ok(picker())
  assert.match(picker().querySelector('[role=alert]').textContent,/try again/)
  assert.deepEqual(data(),original)
  bridge.failWrite=false
  await done.onclick()
  await new Promise(resolve=>setImmediate(resolve))
  assert.ok(!action('urTags','j12'))
  const expected=copy(original)
  const saved=data().events.find(e=>e.id==='j12').entryTags
  assert.deepEqual(saved.split(', ').sort(),['Cooking','Travel'])
  expected.events.find(e=>e.id==='j12').entryTags=saved
  assert.deepEqual(data(),expected)
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
})

test('Last untagged entry keeps undo available after Done',async t=>{
  const {remote,select,click,action,data,bridge,cache}=await screen(t,true)
  await remote(d=>{
    d.events[2].entryTags = "Travel"
    Object.assign(d.events[0],{entryType:'journal',title:'Travel',entryTags:''})
    d.events[1].entryTags='Travel'
  })
  const original=copy(data())
  await click('areas')
  await click('tagManager')
  await click('untagged')
  await click('urPick','Travel')
  await select('dialog.lp-browser[open] .lp-top button:last-child').onclick()
  await new Promise(resolve=>setImmediate(resolve))
  assert.match(select('body').textContent,/All visible memories have tags/)
  assert.ok(action('tmUndo'))
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
})

for(const phone of [false,true]) test('Life rhythm calendar, optional observations and personal collections '+phone,async t=>{
  const {select,action,click,field,data,remote,bridge}=await screen(t,phone)
  await remote(d=>{d.events[0].date=balanceDate(0);d.events[0].area='Health'})
  const before=copy(data().events)
  await openDashboardTools(click)
  await click('legacyTool',['rhWeek'])
  openLinkedArea(select,'Health')
  await click('wbArea','Health')
  field('answer0','Satisfied')
  await click('wbSave')
  assert.match(select('main').textContent,/Satisfied/)
  await click('back')
  await click('wbWellbeing')
  await click('wbDaily')
  assert.doesNotMatch(select('#wb-fields').textContent,/energy|mood/i)
  field('answer4','High')
  field('note','Restful walk')
  await click('wbSave')
  assert.match(select('main').textContent,/Rest and recovery · High × 1/)
  await click('wbDaily')
  assert.equal(select('[name=answer4]').value,'High')
  assert.equal(select('[name=note]').value,'Restful walk')
  await click('wbDiscard')
  await click('wbMeaning')
  await click('wbMoment','first')
  field('answer0','Yes')
  select('[name=lists]').checked=true
  await click('wbSave')
  await click('wbCollection','Moments to repeat')
  assert.ok(action('read','first'))
  assert.deepEqual(data().events,before)
  assert.equal(Object.keys(data().wellness).length,3)
  await remote(d=>{d.events.find(e=>e.id==='first').archived=true})
  assert.equal(action('read','first'),null)
})


for (const phone of [true,false]) for (const journal of [true,false]) test('timeline uses Life Area order and alphabetizes tags and people, journal='+journal+' phone='+phone, async t => {
  const fields = {area:'Social',areas:['Social','Health','Family'],entryTags:'Work, apple, Garden',people:'Zoe, amy, Ben'}
  if (journal) Object.assign(fields,{entryType:'journal',entryTime:'09:30'})
  const {select:find,remote,data} = await screen(t,phone)
  await remote(d => {
    Object.assign(d.events[0],fields)
    d.relationships={ben:{id:'ben',kind:'circle',person:'Ben',group:'Friends',additionalGroups:['Business partners'],date:'2026-01-01',history:[],refs:[]}}
  })
  assert.equal(find('.le-stream .le-filters'),null)
  const original = data().events[0]
  const card = find('.le-story [data-do="read"][data-value="first"]').closest('.le-story')
  const labels = selector => [...card.querySelectorAll(selector)].map(el => el.textContent)
  assert.deepEqual(labels('[data-do="area"]'),['Health','Social','Family'])
  assert.equal(original.area,'Social')
  assert.deepEqual([...original.areas],['Social','Health','Family'])
  assert.deepEqual(labels('.le-entry-tag'),['#apple','#Garden','#Work'])
  assert.deepEqual(labels('.le-person'),['amy','Ben','Zoe'])
  assert.equal(card.querySelectorAll('.le-person')[1].dataset.value,'Ben')
  assert.equal(original.entryTags, fields.entryTags)
  assert.equal(original.people, fields.people)
})

for (const phone of [false,true]) test('Tag Explorer filters visible journals across groups without writes '+phone,async t=>{
  const {click,select,action,remote,data,bridge,cache}=await screen(t,phone)
  await remote(d=>{
    d.peopleAliases=[['Old name','Lin 林']]
    Object.assign(d.events[0],{entryType:'journal',entryTags:'Travel, 家庭',areas:['Social','Health'],people:'Old name, Ben'})
    Object.assign(d.events[1],{entryTags:'Travel',people:'Only on events'})
    Object.assign(d.events[2],{entryType:'journal',entryTags:'travel',people:'Ben'})
    Object.assign(d.events[3],{entryType:'journal',entryTags:'Secret'})
    d.events.push({...d.events[0],id:'archived',archived:true,entryTags:'Archive'})
    d.events.push({id:'none',date:'2022-01-02',entryType:'journal',area:'Career',title:'No tags yet'})
    d.events.push({id:'named',date:'2022-02-01',entryType:'journal',area:'Health',entryTags:'家庭',people:'Lin 林',title:'Family'})
  })
  const original=copy(data())
  const ids=()=>[...select('.te').querySelectorAll('[data-do=read]')].map(el=>el.dataset.value)
  await click('areas')
  await click('search')
  await click('searchScope','Tag')
  await click('browseTags')
  assert.deepEqual(ids(),['first','named','none','older'])
  assert.ok(!action('tePick','secret') && !action('tePick','archive'))
  const search=select('#te-search')
  search.value='庭'
  search.dispatchEvent(new search.ownerDocument.defaultView.Event('input',{bubbles:true}))
  assert.equal(action('tePick','travel').hidden,true)
  await click('tePick','家庭')
  await click('tePick','travel')
  assert.deepEqual(ids(),['first'])
  await click('teMode','any')
  assert.deepEqual(ids(),['first','named','older'])
  await click('teGroup','1')
  const badge = () => action('tePick','Social').querySelector('.le-tag')
  const artwork = badge().outerHTML
  assert.ok(badge().style.getPropertyValue('--area-ink'))
  assert.ok(badge().querySelector('svg'))
  assert.match(artwork,/--dot:.*--tint:/)
  // Timeline results use interactive area buttons. Compare the artwork inside the control.
  const sameBadge = el => el.innerHTML === badge().innerHTML && el.style.cssText === badge().style.cssText
  assert.ok([...select('.te').querySelectorAll('.te-meta [data-do=area]')].some(sameBadge))
  await click('tePick','Social')
  assert.equal(badge().outerHTML, artwork)
  assert.ok(sameBadge(select('.te-meta strong [data-do=area]')))
  assert.deepEqual(ids(),['first','older'])
  await click('tePick','Health')
  assert.deepEqual(ids(),['first'])
  await click('teMode','any')
  await click('teGroup','2')
  assert.ok(!action('tePick','Old name') && !action('tePick','Only on events'))
  assert.equal(action('tePick','Lin 林').querySelector('small').textContent,'2')
  await click('tePick','Lin 林')
  assert.deepEqual(ids(),['first','named'])
  await click('tePick','Ben')
  assert.deepEqual(ids(),['first'])
  await click('teClose')
  await click('read','first')
  await click('back')
  assert.deepEqual(ids(),['first'])
  select('[aria-label="Remove Ben"]').click()
  assert.deepEqual(ids(),['first','named'])
  await click('teOrder')
  assert.deepEqual(ids(),['named','first'])
  await click('teGroup','2')
  await click('tePick','')
  assert.deepEqual(ids(),[])
  await click('teReset')
  await click('teGroup','0')
  await click('tePick','')
  assert.deepEqual(ids(),['none'])
  await click('back')
  assert.equal(select('#le-journal').dataset.view,'areas')
  await click('search')
  await click('searchScope','Tag')
  await click('browseTags')
  assert.equal(ids().length,4)
  await click('browseTags')
  await click('searchScope','Year')
  await click('searchExact','2022')
  await click('searchScope','Tag')
  await click('browseTags')
  assert.deepEqual(ids(),['named','none'])
  await click('tePick','家庭')
  assert.deepEqual(ids(),['named'])
  await click('browseTags')
  assert.ok(select('#le-filters').textContent.includes('2022'))
  await click('back')
  await click('tagManager')
  assert.ok(!action('tagExplorer') && !action('browseTags'))
  assert.deepEqual(data(),original)
  assert.equal(bridge.pushes.length,0)
  assert.equal(cache().pending.length,0)
})

test('Tag Explorer pages through a long list and updates after sync',async t=>{
  const {remote,click,select,action,bridge}=await screen(t,true)
  await remote(d=>{
    for(let n=1;n<=24;n++) d.events.push({id:'j'+n,title:'Entry '+n,entryType:'journal',
      date:'2026-01-'+String(n).padStart(2,'0'),area:'Social',people:'Ben',entryTags:'Cooking, Travel'})
  })
  await click('areas')
  await click('search')
  await click('searchScope','Tag')
  await click('browseTags')
  await click('tePick','travel')
  const results=()=>select('.te').querySelectorAll('[data-do=read]')
  assert.equal(results().length,20)
  await click('teMore')
  assert.equal(results().length,24)
  assert.ok(!action('teMore'))
  await remote(d=>{d.events.at(-1).entryTags='Other'})
  assert.equal(results().length,23)
  assert.equal(bridge.pushes.length,0)
})
for(const phone of [true,false])test('Time Tracker is opt-in, read-only and outside the journal '+phone,async t=>{
  const {click,select,action,bridge,data}=await screen(t,phone)
  const original=copy(data())
  bridge.totals={status:200,value:{kind:'timeTotals',from:'2024-01-01',through:'2026-12-17',asOf:'2026-12-17T12:00:00-05:00',
    rows:[['2026-12-16','Study',5400000],['2026-12-16',null,1800000],['2026-12-01','Study',3600000],['2025-12-01','Study',7200000]]}}
  await openDashboardTools(click)
  await click('legacyTool',['rhWeek'])
  await click('ttHome')
  assert.equal(bridge.reads,undefined)
  await click('ttLoad')
  assert.match(select('main').textContent,/Tracked · 2h 00m/)
  await click('ttUnit','Monthly')
  assert.match(select('main').textContent,/Tracked · 3h 00m/)
  await click('ttUnit','Yearly')
  await click('ttShift','-1')
  assert.match(select('main').textContent,/Tracked · 2h 00m/)
  await click('ttShift','1')
  assert.equal(bridge.reads,1)
  assert.deepEqual(data(),original)
  await click('ttMap')
  const fields=select('#tt-editor').querySelectorAll('select')
  fields[0].value='Intellectual'
  fields[1].value='Personal'
  fields[2].value='Learning'
  await click('ttSave')
  assert.match(select('main').textContent,/Learning2h 30m/)
  await click('ttPlan')
  select('#tt-editor input').value='12'
  await click('ttSave')
  assert.match(select('main').textContent,/Planned 12h 00m/)
  assert.equal(data().timePreferences.Yearly2026,undefined)
  assert.equal(data().timePreferences['Yearly2026-01-01'][0].hours,12)
  bridge.totals={status:503}
  await click('ttLoad')
  assert.match(select('main').textContent,/previous snapshot/)
  await click('ttDisconnect')
  assert.ok(action('ttLoad'))
  assert.doesNotMatch(select('main').textContent,/Study/)
  assert.equal(JSON.stringify(data()).includes('5400000'),false)
  assert.deepEqual(data().events,original.events)
})

for (const phone of [true,false]) for (const journal of [true,false]) test('consistent Life Areas on create and edit, journal='+journal+' phone='+phone, async t => {
  const {select:find,field,click,data} = await screen(t,phone)
  const saved = () => data().events.at(-1)
  await click(journal ? 'compose' : 'legacyNew')
  field('title','Area order')
  field('notes','Check the primary area')
  if (journal) return assert.equal(find('#le-area-query'),null)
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
  const artwork = el => [el.getAttribute('style'), el.querySelector('svg').outerHTML]
  const chips = () => [...find('#le-area-tags').children]
  const checkOrder = selected => {
    for (const option of choices()) {
      assert.match(option.getAttribute('style'), /--dot:.*--tint:/)
      assert.ok(option.firstElementChild.querySelector('svg'))
    }
    assert.deepEqual(choices().filter(o => o.getAttribute('aria-checked') === 'true').map(artwork), chips().map(artwork))
    for (const chip of chips()) {
      assert.ok(chip.style.getPropertyValue('--area-ink'))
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
  await click('entryText')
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
})

for(const phone of [true,false]){
  test('Rhythm templates, applied snapshots and alignment choices '+phone,async t=>{
    const {click,field,select,action,data,bridge}=await screen(t,phone)
    const original=copy(data().events)
    await click('dashboard')
    assert.equal(select('.rh-summary'),null)
    assert.equal(bridge.reads,undefined)
    await click('legacyTool',['rhWeek'])
    await click('rhIdeal')
    await click('rhSelect','1')
    await click('rhEdit','template:1')
    field('rh0','Slow down')
    field('rh7','Family lunch')
    await click('rhSave')
    await click('rhUse','template:1')
    const id=Object.keys(data().lifeRhythm).find(k=>k.startsWith('use:'))
    assert.equal(data().lifeRhythm[id].answers[7],'Family lunch')
    await click('rhEdit','template:1')
    field('rh7','Reading')
    await click('rhSave')
    assert.equal(data().lifeRhythm[id].answers[7],'Family lunch')
    await click('back')
    assert.match(select('main').textContent,/Slow down/)
    await click('rhReview')
    await click('rhEdit')
    assert.equal(select('#rh-fields').querySelectorAll('textarea').length,10)
    field('rh5','Take a family walk')
    await click('rhSave')
    await click('rhPlan')
    assert.equal(select('[name=title]').value,'Take a family walk')
    await click('back')
    await click('rhFocus')
    assert.equal(select('[name=title0]').value,'Take a family walk')
    assert.equal(data().focus,undefined)
    await click('fwSave')
    assert.equal(data().focus['week:'+id.slice(4)].items[0].title,'Take a family walk')
    assert.deepEqual(data().events,original)
  })
  test('Rhythm optional guided links, autosaved answers and no automatic tracker reads '+phone,async t=>{
    const {click,action,select,bridge}=await screen(t,phone)
    await click('year')
    for(const kind of ['Weekly','Monthly','Quarterly','Yearly']){
      await click('guide',kind)
      assert.ok(action('rhReview').dataset.value.startsWith(kind+':'))
      await click('rhReview')
      await click('rhEdit')
      const note=select('[name=rh0]')
      note.value=kind
      note.dispatchEvent(new note.ownerDocument.defaultView.Event('input',{bubbles:true}))
      await click('back')
      await click('rhEdit')
      assert.equal(select('[name=rh0]').value,kind)
      await click('back')
      await click('back')
      await click('back')
    }
    assert.equal(bridge.pushes.length,4)
    assert.equal(bridge.reads,undefined)
  })
}

for(const phone of [true,false]){
  test('Bucket List keeps only wishes, supports fulfillment and preserves old records '+phone,async t=>{
    const {select,click,field,data,bridge,remote}=await screen(t,phone)
    const key='dream-'+'1'.repeat(32), prior='dream-'+'2'.repeat(32)
    const wish={id:key,title:'Paint',first:'2020-01-01',updated:'2024-01-01',stage:'Planning',category:'Creativity',
      refs:['m:first','p:Test person'],history:[{date:'2024-01-01',stage:'Planning',note:'Sketch'}],
      places:[{city:'Rome'}],checklist:[{text:'Get pencils',done:true}],why:'For fun',steps:'At home',maxAge:'65'}
    await remote(db=>{db.dreams={[key]:wish,[prior]:{...wish,id:prior,stage:'Reflected upon',title:'Hike',
      history:[{date:'2024-01-01',stage:'Reflected upon',note:'Done'}]}}})
    const original=copy(data())
    await click('dashboard')
    await click('drHome')
    const page=()=>select('.dr-page')
    assert.equal(select('.dr-done').open,false)
    assert.match(select('.dr-done').textContent,/Fulfilled.*Hike.*2024-01-01/)
    assert.match(page().textContent,/Paint.*Before age 65.*At home/s)
    assert.doesNotMatch(page().textContent,/fictional|Timeline|Shared Dreams|Preparation|Adventures|Sample/)
    assert.equal(bridge.pushes.length,0)
    await click('drEdit',key)
    field('title','Paint outside')
    await click('drSave')
    const edited=data().dreams[key]
    for(const k of Object.keys(wish))if(!['title','updated'].includes(k))assert.deepEqual(edited[k],original.dreams[key][k])
    await click('drToggle',key)
    assert.equal(data().dreams[key].experienced,balanceDate(0))
    assert.equal(data().dreams[key].stage,'Experienced')
    assert.equal(select('.dr-done').open,false)
    select('.dr-done summary').click()
    await click('drEdit',key)
    field('experienced','2024-05-02')
    await click('drSave')
    assert.equal(data().dreams[key].experienced,'2024-05-02')
    assert.match(select('.dr-done').textContent,/2024-05-02/)
    await click('drToggle',key)
    assert.equal(data().dreams[key].stage,'Planning')
    assert.equal(data().dreams[key].history.length,3)
    assert.deepEqual(data().dreams[prior],original.dreams[prior])
    assert.deepEqual(data().events,original.events)
    await click('drNew')
    assert.deepEqual(Array.from(select('#dream-fields').querySelectorAll('[name]'),el=>el.name),['title','wishType','steps','wishTarget'])
    await click('drSave')
    assert.match(select('#dr-status').textContent,/Enter an item/)
    field('title','Learn <b>Italian</b>')
    field('wishType','Want to have')
    field('wishTarget','2030')
    await click('drSave')
    assert.match(page().textContent,/Learn <b>Italian<\/b>.*2030/s)
    assert.equal(select('.dr-wish b'),null)
    assert.equal(Object.keys(data().dreams).length,3)
    const added=Object.keys(data().dreams).find(id=>id!==key&&id!==prior)
    assert.match(page().textContent,/Things I want to do.*Paint outside.*Things I want to have.*Learn/s)
    assert.deepEqual(Array.from(page().querySelectorAll(".dr-page h2.lc-plan-heading"), h=>h.textContent), ["Things I want to do","Things I want to have"])
    const filterYear=value=>{
      const menu=select('#dr-year')
      menu.value=value
      menu.dispatchEvent(new menu.ownerDocument.defaultView.Event('input',{bubbles:true}))
    }
    const writes=bridge.pushes.length
    filterYear('2030')
    assert.equal(select('#dr-year').value,'2030')
    assert.doesNotMatch(page().textContent,/Paint outside/)
    assert.match(page().textContent,/Learn.*Hike/s)
    filterYear('none')
    assert.match(page().textContent,/Paint outside/)
    assert.doesNotMatch(page().textContent,/Learn/)
    filterYear('')
    assert.match(page().textContent,/Paint outside.*Learn/s)
    assert.equal(bridge.pushes.length,writes)
    await click('drEdit',added)
    assert.equal(select('[name=wishType]').value,'Want to have')
    field('wishType','Want to do')
    await click('drSave')
    assert.equal(data().dreams[added].wishType,'Want to do')
    for(const [title,year] of [['Visit Rome','2027'],['Visit Tokyo','2032'],['Learn pottery','']]){
      await click('drNew')
      field('title',title)
      field('wishTarget',year)
      await click('drSave')
    }
    const titles=()=>Array.from(page().querySelectorAll('section .dr-wish strong'),el=>el.textContent)
    const expected=['Visit Rome','Learn <b>Italian</b>','Visit Tokyo','Learn pottery','Paint outside']
    assert.deepEqual(titles(),expected)
    filterYear('2027')
    assert.deepEqual(titles(),['Visit Rome'])
    filterYear('')
    assert.deepEqual(titles(),expected)
  })
  test('Dream library, age ranges and timeline keep source records intact '+phone,async t=>{
    const {select,click,field,data,bridge,action}=await screen(t,phone)
    const original=copy(data().events)
    await openDashboardTools(click)
    await click('drHome')
    await click('legacyTool',['drTimeline','sample'])
    assert.match(select('main').textContent,/Iceland/)
    assert.equal(bridge.pushes.length,0)
    await click('back')
    await click('legacyTool',['drPrepare'])
    await click('drNew')
    field('title','星空 <b>Trip</b>')
    field('first','2020-05-04')
    field('date','2021-05-04')
    field('stage','Exploring')
    field('entry','Look up trains')
    field('period','Custom milestone')
    field('milestone','Graduation')
    field('minAge','60')
    field('maxAge','50')
    select('[name=drLink]').checked=true
    await click('drSave')
    assert.match(select('#dr-status').textContent,/ascending/)
    field('maxAge','65')
    await click('drSave')
    const id=Object.keys(data().dreams)[0]
    assert.deepEqual(data().dreams[id].refs,['p:Test person'])
    assert.equal(select('main b'),null)
    await click('drEdit',id)
    field('stage','No longer interested')
    field('date','2023-02-10')
    await click('drSave')
    await click('drTimeline',id)
    const text=select('.dr-path').textContent
    assert.match(text,/2020-05-04.*Exploring.*Look up trains.*No longer interested/s)
    await click('back')
    await click('drAges')
    assert.match(select('main').textContent,/Graduation/)
    await click('drGroup','age')
    assert.match(select('main').textContent,/Ages 60–65/)
    assert.ok(action('drDetail',id))
    assert.deepEqual(data().events,original)
  })
  test('Dream draft remains private and can be resumed '+phone,async t=>{
    const {select,click,bridge,data}=await screen(t,phone)
    await click('dashboard')
    await click('drHome')
    await click('drNew')
    const title=select('[name=title]')
    title.value='An unexpected journey'
    title.dispatchEvent(new title.ownerDocument.defaultView.Event('input',{bubbles:true}))
    await click('back')
    await click('drEdit')
    assert.equal(select('[name=title]').value,'An unexpected journey')
    await click('drDiscard')
    await click('drDiscard')
    assert.equal(bridge.pushes.length,0)
    assert.equal(data().dreams,undefined)
  })
}

for (const phone of [true, false]) test('Add Person from People without a memory ' + phone, async t => {
  const {click, field, select, action} = await screen(t, phone)
  await click('people')
  assert.match(action('rcNew', 'circle').textContent, /Add Person/)
  await click('rcNew', 'circle')
  const options = select('[name=group]').options
  assert.deepEqual(Array.from(options, o => o.textContent), [
    'Optional', 'Business partner', 'Classmate', 'Close friend', 'Colleague', 'Custom', "Dad's friend", 'Family member', 'Friend', 'In-law', 'Mentee', 'Mentor', 'Neighbor', 'Other', 'Relative', 'Student', 'Teacher',
  ])
  assert.equal(options[0].form.querySelector('[name=additionalGroups][value=Coach], [name=additionalGroups][value=Coachee]'), null)
  const groups = Array.from(options, o => o.value)
  assert.ok(groups.includes('Colleagues') && groups.includes('Business partners'))
  assert.ok(!groups.includes('Colleagues / business partners'))
  field('newName', 'Alex Example')
  const group = phone ? 'Neighbor' : 'Relative'
  field('group', group)
  await click('rcSave')
  const names = Array.from(select('.le-entries').querySelectorAll('.le-name'), el => el.textContent)
  assert.ok(names.includes('Alex Example') && names.includes('Test person'))
  assert.deepEqual(names, [...names].sort(new Intl.Collator(undefined, { sensitivity: 'base' }).compare))
  assert.ok(select('#le-people-group'))
  await click('person','Alex Example')
  await click('rcEdit')
  assert.equal(select('[name=group]').value, group)
  for (const choice of ["Dad's friend", 'In-law', 'Student', 'Mentee']) {
    field('group', choice)
    await click('rcSave')
    await click('rcEdit')
    assert.equal(select('[name=group]').value, choice)
  }
})

for(const phone of [true,false]){
  test('Adventure map and shared family links use one dream '+phone,async t=>{
    const {select,click,field,data,bridge}=await screen(t,phone)
    await openDashboardTools(click)
    await click('drHome')
    await click('legacyTool',['drShared'])
    await click('drFamily')
    await click('drDetail','demo')
    assert.match(select('main').textContent,/Italy 2027/)
    assert.equal(bridge.pushes.length,0)
    await click('back')
    await click('drNew')
    assert.equal(select('[name=family]').value,'Yes')
    field('title','Rome together')
    field('place0_place','Rome')
    field('place0_country','Italy')
    field('place0_lat','99')
    field('place0_lon','12.5')
    field('place0_status','Planning')
    select('[name=drLink]').checked=true
    await click('drSave')
    assert.match(select('#dr-status').textContent,/coordinates/)
    field('place0_lat','41.9')
    await click('drAddPlace')
    field('place1_place','Naples')
    await click('drSave')
    const [d]=Object.values(data().dreams)
    assert.equal(d.places.length,2)
    assert.deepEqual(d.refs,['p:Test person'])
    await click('back')
    assert.match(select('main').textContent,/Rome together/)
    await click('drShared')
    assert.match(select('main').textContent,/Rome together/)
    await click('back')
    await click('back')
    await click('back')
    await click('legacyTool',['drMap'])
    await click('drKind','Planning')
    await click('drLevel','Country')
    assert.match(select('main').textContent,/Italy/)
    assert.ok(select('.dr-pin'))
    await click('drPlace','0')
    assert.match(select('main').textContent,/Rome together/)
    assert.equal(Object.keys(data().dreams).length,1)
  })
}

for(const phone of [true,false]){
  test('Dream preparation, selected dashboard and single linked experience '+phone,async t=>{
    const {select,click,field,data,bridge,action}=await screen(t,phone)
    const count=data().events.length
    await click('dashboard')
    await click('legacyTool',['drBoard'])
    await click('drPrepare')
    await click('drPrepare','example')
    assert.match(select('main').textContent,/Practice basic Italian/)
    await click('back')
    await click('back')
    await click('drFulfilled')
    await click('drFulfilled','example')
    assert.match(select('main').textContent,/green ribbon/)
    assert.equal(bridge.pushes.length,0)
    await click('back')
    await click('drNew')
    field('title','山 Walk')
    field('first','2020-02-01')
    field('stage','Planning')
    field('date','2021-02-01')
    field('featured','Yes')
    field('cherish','Yes')
    field('scheduled','2099-01-01')
    field('task0_text','Learn route')
    field('task0_ref','ideal')
    select('[name=task0_done]').checked=true
    await click('drStep')
    field('task1_text','Pack')
    field('before0','Quiet')
    await click('drSave')
    const [d]=Object.values(data().dreams)
    assert.equal(d.checklist.length,2)
    await click('drPrepare',d.id)
    assert.match(select('main').textContent,/Done · Learn route/)
    await click('rhIdeal')
    await click('back')
    await click('dashboard')
    await click('legacyTool',['drBoard'])
    assert.match(select('main').textContent,/Something to look forward to.*山 Walk.*Next adventure · 2099/s)
    await click('drDetail',d.id)
    await click('drEdit',d.id)
    field('stage','Experienced')
    field('experienced','2023-04-01')
    field('date','2023-04-01')
    field('after1','View from above')
    field('after4','Patience')
    await click('drSave')
    await click('drFulfilled',d.id)
    assert.match(select('main').textContent,/Quiet.*Patience/s)
    await click('drPreview',d.id)
    assert.equal(data().events.length,count)
    await click('drCreate',d.id)
    assert.equal(data().events.length,count+1)
    const m=data().events.find(x=>x.id==='memory-'+d.id)
    assert.equal(m.date,'2023-04-01')
    assert.equal(m.lesson,'Patience')
    await click('drDetail',d.id)
    assert.ok(!action('drPreview'))
    assert.ok(action('read',m.id))
  })
}

for (const phone of [true,false]) test('People directory cards and sorting '+phone, async t=>{
  const {click,select,action,remote,data}=await screen(t,phone)
  await remote(d=>{
    d.events.push({id:'new',date:'2025-01-02',area:'Health',title:'Today',people:'Avery'})
    for(let i=0;i<3;i++)d.events.push({id:'old'+i,date:'2019-01-01',area:'Health',title:'Earlier',people:'Test person'})
    d.events[3].people='Test person'
    d.relationships={a:{kind:'circle',id:'a',person:'Avery',date:'2025-01-01',group:'Neighbor',history:[]}}
  })
  const before=copy(data())
  await click('people')
  const sort=value=>{
    const el=select('#le-people-sort')
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('change',{bubbles:true}))
  }
  assert.equal(select('.le-person-row .le-name').textContent,'Avery')
  sort('count')
  assert.equal(select('.le-person-row .le-name').textContent,'Test person')
  sort('recent')
  assert.equal(select('.le-person-row .le-name').textContent,'Avery')
  await click('peopleGroup','__unassigned__')
  assert.ok(!action('rename','Avery'))
  await click('peoplePreview','Test person')
  const preview=select('.people-preview')
  assert.equal(preview.querySelectorAll('.people-memory').length,3)
  assert.ok(preview.textContent.includes('Walk <b>outside</b>'))
  assert.ok(!preview.textContent.includes('Excluded'))
  assert.deepEqual(data(),before)
  await click('peopleFavorite','Test person')
  assert.deepEqual(data().peopleCards,{'person:Test person':{favorite:true}})
  assert.deepEqual(data().events,before.events)
  assert.deepEqual(data().relationships,before.relationships)
  await click('peopleGroup','')
  assert.equal(select('.people-pinned button').textContent,'Test person')
  await click('peopleFavorites')
  assert.ok(!action('rename','Avery'))
  assert.ok(action('rename','Test person'))
  await click('peoplePreview','Test person')
  await click('peopleFavorite','Test person')
  assert.equal(data().peopleCards['person:Test person'].favorite,false)
  assert.ok(!action('rename','Test person'))
  await click('peopleFavorites')
  await remote(d=>{
    d.peopleAliases=[['Old name','Test person']]
    d.peopleCards['person:Old name']={photo:'data:image/jpeg;base64,/9j/2Q=='}
  })
  assert.ok(select('.le-person-row img'))
  if(!action('peopleRemovePhoto'))await click('peoplePreview','Test person')
  await click('peopleRemovePhoto','Test person')
  assert.equal(select('.le-person-row img'),null)
  assert.deepEqual(data().events,before.events)
})

for (const phone of [true, false]) test('People row Edit with and without memories ' + phone, async t => {
  const { click, field, action, select, press, data } = await mergeScreen(t, phone)
  await click('people')
  await click('rcNew', 'circle')
  field('newName', 'Alex Example')
  field('group', 'In-law')
  await click('rcSave')
  const events = copy(data().events)
  const filter = select('#le-people-filter')
  const typeName = value => {
    filter.value = value
    filter.dispatchEvent(new filter.ownerDocument.defaultView.Event('input', {bubbles:true}))
  }
  const frequent = select('#le-directory details')
  assert.ok(frequent.open)
  assert.ok(!frequent.querySelector('[data-value="Alex Example"]'))
  frequent.open = false
  await click('peopleGroup','In-law')
  assert.equal(select('#le-people-group').value,'In-law')
  assert.ok(action('rename','Alex Example'))
  assert.ok(!action('rename','小林'))
  assert.equal(action('person','Alex Example').title,'No memories yet')
  await click('peopleGroup','')
  assert.match(action('person','小林').title,/Latest memory/)
  typeName('in-law')
  assert.equal(select('#le-directory mark').textContent, 'In-law')
  assert.ok(!select('#le-directory details'))
  typeName('[')
  assert.match(select('#le-directory').textContent, /No matching names/)
  typeName('')
  assert.equal(select('#le-directory details').open, false)
  typeName('  aLeX ')
  assert.ok(action('rename','Alex Example'))
  assert.ok(!action('rename','小林'))
  assert.equal(select('#le-directory .le-name mark').textContent, 'Alex')
  typeName('林')
  assert.ok(action('rename','小林'))
  assert.ok(!action('rename','Alex Example'))
  typeName('no such name')
  assert.match(select('#le-directory').textContent, /No matching names/)
  typeName('')
  for (const [from, to] of [['Alex Example', 'Alex New'], ['小林', 'Lin Chen']]) {
    assert.equal(action('rename', from).getAttribute('aria-label'), 'Edit '+from)
    await click('rename', from)
    const input = select('#lm-custom')
    assert.equal(input.value, from)
    input.value = to
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input'))
    await press('review')
    await press('confirm')
    assert.ok(action('rename', to))
    assert.ok(!action('rename', from))
    if (from === 'Alex Example') assert.deepEqual(data().events, events)
  }
  assert.equal(data().events[1].people, 'Lin Chen')
  await click('person','Alex New')
  await click('rcEdit')
  assert.equal(select('[name=person]').value, 'Alex New')
  assert.equal(select('[name=group]').value, 'In-law')
})

for (const phone of [false,true]) test('Journal names stay plain across relationship changes without changing people or tags '+phone,async t=>{
  const {remote,select,action,click,data,bridge,field}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{entryType:'journal',entryTime:'10:20',people:'Pat, 小林, Sam',entryTags:'Travel'})
    Object.assign(d.events[2],{entryType:'journal',entryTime:'09:30',people:'Pat'})
    d.peopleAliases=[['Patti','Pat']]
    d.relationships={
      p:{id:'p',kind:'circle',person:'Patti',date:'2025-01-01',group:'Friends',history:[],refs:[]},
      l:{id:'l',kind:'circle',person:'小林',date:'2025-01-01',group:'Custom',custom:'姐姐 <家人>',history:[],refs:[]},
      other:{id:'other',kind:'thanks',person:'Sam',date:'2025-01-02',group:'Family',history:[],refs:[]}
    }
  })
  const original=copy(data().events)
  assert.equal(action('person','Pat').textContent,'Pat')
  assert.equal(action('person','小林').textContent,'小林')
  assert.equal(action('person','Sam').textContent,'Sam')
  await click('read','first')
  assert.equal(action('person','Pat').textContent,'Pat')
  await remote(d=>{d.relationships.p.group='Mentors'})
  assert.equal(action('person','Pat').textContent,'Pat')
  assert.ok(select('.le-detail #le-editor'))
  const chips=()=>select('#le-person-tags [data-profile-name="Pat"]').textContent
  assert.equal(chips(),'Pat')
  field('notes','Unsaved draft')
  await remote(d=>{d.relationships.p.custom='老师'})
  assert.equal(chips(),'Pat')
  assert.equal(select('[name=notes]').value,'Unsaved draft')
  field('notes',original[0].notes)
  assert.deepEqual(data().events,original)
  assert.equal(bridge.pushes.length,0)
  await click('save')
  assert.equal(data().events[0].people,original[0].people)
  assert.equal(data().events[0].entryTags,'Travel')
  await click('timeline')
  await click('areas')
  await click('search')
  await click('searchScope','Tag')
  await click('browseTags')
  assert.equal(select('.te').querySelectorAll('[data-do="teGroup"]').length,4)
  assert.ok(select('.te article').textContent.includes('Pat'))
  assert.ok(!select('.te').textContent.includes('Pat ('))
  await remote(d=>{delete d.relationships.p})
  assert.ok(!select('.te').textContent.includes('Pat (老师)'))
  assert.equal(data().events[2].people,'Pat')
})
for(const phone of [true,false]){
  test('Life experiments compare equal completed days and keep tracker data private '+phone,async t=>{
    const {select,click,field,data,bridge,cache,action}=await screen(t,phone)
    const events=copy(data().events)
    bridge.totals={status:200,value:{kind:'timeTotals',from:'2024-01-01',through:'2026-12-17',asOf:'2026-12-17T12:00:00-05:00',
      rows:[['2026-12-17','Private category',18000000],['2026-12-16','Private category',5400000],['2026-12-15',null,1800000],['2026-12-13','Private category',3600000],['2026-12-12','Private category',7200000]]}}
    await openDashboardTools(click)
    await click('legacyTool',['xpHome'])
    await click('xpNew')
    field('title','早晨 <b>Reading</b>')
    field('start','2026-12-15')
    field('end','2026-12-10')
    await click('xpSave')
    assert.match(select('#xp-status').textContent,/precede/)
    field('end','')
    field('stage','Experimenting')
    await click('xpSave')
    const [trial]=Object.values(data().experiments)
    assert.equal(select('main b'),null)
    await click('xpCompare',trial.id)
    assert.equal(bridge.reads,undefined)
    await click('ttLoad')
    assert.equal(bridge.reads,1)
    assert.match(select('main').textContent,/2026-12-13.*2026-12-14.*2026-12-15.*2026-12-16.*Recorded time1h 00m2h 00m.*Overlap/s)
    await click('xpEdit','compare-'+trial.id)
    field('before0','Tired')
    field('after0','Rested')
    await click('xpSave')
    assert.match(select('main').textContent,/Tired.*Rested/s)
    await click('ttDisconnect')
    assert.ok(action('ttLoad'))
    await click('back')
    await click('xpJournal',trial.id)
    for(const date of ['2025-02-02','2025-01-01']){
      await click('xpNote',trial.id)
      field('date',date)
      field('learned',date+' lesson')
      select('[name=xpLink]').checked=true
      await click('xpSave')
    }
    assert.match(select('main').textContent,/2025-01-01 lesson.*2025-02-02 lesson/s)
    assert.ok(action('read'))
    assert.deepEqual(data().events,events)
    assert.doesNotMatch(JSON.stringify([data(),cache(),bridge.pushes,bridge.drafts]),/Private category/)
  })
  test('Life experiments offline draft and retry '+phone,async t=>{
    const {select,click,field,bridge,cache}=await screen(t,phone)
    await openDashboardTools(click)
    await click('legacyTool',['xpHome'])
    bridge.offline=true
    await click('xpNew')
    field('title','Quiet hour')
    const el=select('[name=title]')
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
    await click('back')
    await click('xpEdit')
    assert.equal(select('[name=title]').value,'Quiet hour')
    await click('xpSave')
    assert.equal(cache().pending.at(-1).type,'experiment')
  })
}

for (const phone of [false,true]) test('Multiple relationship labels, directory membership and explorer filters '+phone,async t=>{
  const {click,select,action,remote,data,bridge,field}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{entryType:'journal',entryTags:'Travel',people:'Pat, Alex'})
    Object.assign(d.events[1],{entryType:'journal',entryTags:'Reading',people:'Pat'})
    Object.assign(d.events[2],{entryType:'journal',entryTags:'Travel',people:'Sam'})
    d.relationships={alex:{id:'alex',kind:'circle',person:'Alex',group:'Mentors',date:'2026-01-01',history:[],refs:[]}}
  })
  const original=copy(data().events)
  await openDashboardTools(click)
  await click('legacyTool',['relationships'])
  await click('rcNew','circle')
  field('person','Pat')
  field('group','Friends')
  field('additionalCustom','同学\nFriend\n同学')
  const partner=()=>select('[name=additionalGroups][value="Business partners"]')
  partner().click()
  assert.equal(select('#rc-labels').textContent,'Journal labels · Friend · Business partner · 同学')
  await click('rcSave')
  const profile=Object.values(data().relationships).find(p=>p.person==='Pat')
  assert.deepEqual(profile.additionalGroups,['Business partners'])
  await click('rcOptions')
  assert.equal(select('main').querySelectorAll('[data-do=person][data-value=Pat]').length,3)
  await click('rcEdit',profile.id)
  assert.ok(partner().checked)
  field('additionalCustom','同学')
  await click('rcSave')
  await click('timeline')
  assert.equal(action('person','Pat').textContent,'Pat')
  await click('areas')
  await click('search')
  await click('searchScope','Tag')
  await click('browseTags')
  const ids=()=>[...select('.te').querySelectorAll('[data-do=read]')].map(e=>e.dataset.value)
  await click('teGroup','3')
  await click('tePick','friend')
  await click('tePick','business partner')
  assert.ok(select('.te article').textContent.includes('Pat'))
  assert.ok(!select('.te').textContent.includes('Pat ('))
  const chips=()=>[...select('.te-summary').querySelectorAll('[data-do=teRemove]')]
  assert.deepEqual(chips().map(el=>el.getAttribute('aria-label')),['Remove Business partner','Remove Friend'])
  assert.deepEqual(ids(),['first','sheet-import-3'])
  await click('tePick','mentor')
  assert.deepEqual(ids(),['first'])
  chips()[2].click()
  assert.deepEqual(ids(),['first','sheet-import-3'])
  await click('tePick','mentor')
  await click('teMode','any')
  assert.equal(ids().length,2)
  await click('teGroup','0')
  await click('tePick','reading')
  assert.deepEqual(ids(),['sheet-import-3'])
  await click('teReset')
  await click('teGroup','3')
  await click('tePick','')
  assert.deepEqual(ids(),['older'])
  await click('tePick','同学')
  assert.equal(ids().length,2)
  const pushes=bridge.pushes.length
  await remote(d=>{d.relationships[profile.id].additionalCustom='邻居'})
  assert.deepEqual(ids(),[])
  assert.ok(action('tePick','邻居'))
  assert.equal(bridge.pushes.length,pushes)
  await openDashboardTools(click)
  await click('legacyTool',['relationships'])
  await click('rcOptions')
  await click('rcEdit',profile.id)
  partner().click()
  field('additionalCustom','')
  await click('rcSave')
  assert.deepEqual(data().relationships[profile.id].additionalGroups,[])
  assert.deepEqual(data().relationships[profile.id].history.at(-1).additionalGroups,['Business partners'])
  assert.deepEqual(data().events,original)
})

for(const phone of [true,false])test('Personal manual links discoveries, reviews and milestones without rewriting experiments '+phone,async t=>{
  const {select,click,field,data,bridge,action}=await screen(t,phone)
  const events=copy(data().events)
  await openDashboardTools(click)
  await click('legacyTool',['xpHome'])
  for(const view of ['xpWorks','xpHabits','xpPath']){
    await click(view)
    await click(view,'example')
    assert.match(select('main').textContent,/Fictional example/)
    await click('back')
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  await click('xpNew')
  field('title','Reading early')
  field('start','2020-02-01')
  await click('xpSave')
  const [trial]=Object.values(data().experiments)
  const one=kind=>Object.values(data().experiments).find(x=>x.kind===kind)
  await click('xpLearn',trial.id)
  field('title','Quiet <b>hours</b>')
  field('date','2021-03-01')
  field('group','Continue')
  field('context','Before email')
  await click('xpSave')
  const discovery=one('discovery')
  assert.ok(action('xpDetail',trial.id))
  assert.equal(select('main b'),null)
  await click('xpKeep',discovery.id)
  field('title','晨读')
  field('routine','Read 30 minutes')
  field('date','2022-05-01')
  select('[name=xpLink][value=ideal]').checked=true
  await click('xpSave')
  const practice=one('practice')
  assert.ok(action('xpRecord',discovery.id))
  await click('rhIdeal')
  await click('back')
  for(const [date,decision] of [['2024-01-01','Adjust'],['2023-01-01','Pause']]){
    await click('xpCheck',practice.id)
    field('date',date)
    field('decision',decision)
    field('meaning','More time to read')
    await click('xpSave')
  }
  assert.match(select('main').textContent,/2023-01-01 · Pause.*2024-01-01 · Adjust/s)
  await click('xpMark',practice.id)
  field('title','A new routine')
  field('date','2025-01-01')
  field('different','Quiet start')
  await click('xpSave')
  await openDashboardTools(click)
  await click('legacyTool',['xpHome'])
  await click('xpPath')
  assert.match(select('.dr-path').textContent,/2020-02-01.*2021-03-01.*晨读.*Pause.*Adjust.*Quiet start/s)
  assert.deepEqual(data().experiments[trial.id],trial)
  assert.deepEqual(data().events,events)
})

for(const phone of [true,false])test('Transformation reviews keep independent periods and only rotate selected discoveries '+phone,async t=>{
  const {select,click,field,data,action,bridge}=await screen(t,phone)
  const original=copy(data().events)
  for(const unit of ['Monthly','Quarterly','Yearly']){
    await click('year')
    await click('guide',unit)
    await click('xpTransform')
    const key=action('xpEdit').dataset.value
    assert.ok(key.startsWith('transformation-'+unit+'-'))
    await click('xpEdit',key)
    await click('xpSave')
    assert.match(select('#xp-status').textContent,/at least one/)
    field('happier',unit+' quieter mornings')
    field('next','Read outside')
    await click('xpSave')
    assert.match(select('main').textContent,new RegExp(unit+' quieter mornings'))
  }
  assert.equal(Object.keys(data().experiments).length,3)
  await click('year')
  await click('guide','Weekly')
  assert.ok(!action('xpTransform'))
  await openDashboardTools(click)
  await click('legacyTool',['xpHome'])
  for(const featured of ['Yes','No']){
    await click('xpWorks')
    await click('xpAdd','discovery')
    field('title',featured==='Yes'?'My selected discovery':'Private discovery')
    field('featured',featured)
    await click('xpSave')
    await click('back')
    await click('back')
  }
  await click('dashboard')
  await click('legacyTool',['xpBoard'])
  assert.match(select('main').textContent,/My selected discovery/)
  assert.doesNotMatch(select('main').textContent,/Private discovery/)
  assert.match(select('main').textContent,/Read outside/)
  await click('xpStats','2')
  assert.match(select('main').textContent,/Private discovery/)
  assert.deepEqual(data().events,original)
  assert.equal(bridge.reads,undefined)
})

for(const phone of [true,false])test('Financial Freedom private dated records, annualization, coverage and lock '+phone,async t=>{
  const {select,click,field,data,action,bridge}=await screen(t,phone)
  const events=copy(data().events)
  await openDashboardTools(click)
  await click('legacyTool',['fiHome'])
  const text=()=>select('main').textContent
  async function start(kind){
    await click('fiSection',kind)
    await click('fiSample',kind)
    assert.match(text(),/Illustrative figures/)
    await click('back')
    await click('fiConsent',kind)
    assert.match(text(),/not end-to-end encrypted/)
    await click('fiBegin',kind)
  }
  await start('definition')
  field('freedom','More time <b>一起</b>')
  await click('fiSave')
  assert.doesNotMatch(text(),/More time/)
  await click('fiReveal')
  assert.match(text(),/More time/)
  assert.equal(select('main b'),null)
  await click('fiCopy',Object.keys(data().financialPlans)[0])
  field('freedom','Time outdoors')
  await click('fiSave')
  assert.equal(Object.keys(data().financialPlans).length,2)
  await click('back')
  await start('lifestyle')
  field('title','Family')
  field('costs_0_amount','1000.10')
  field('costs_1_unit','Annual')
  field('costs_1_amount','1200')
  field('costs_2_unit','One-time')
  field('costs_2_amount','250')
  await click('fiSave')
  const lifestyle=Object.values(data().financialPlans).find(x=>x.kind==='lifestyle')
  await click('fiReveal')
  assert.match(text(),/13,201.20.*13,451.20/s)
  await click('back')
  await start('snapshot')
  field('source',lifestyle.id)
  field('assets_3_amount','600000')
  field('debts_0_amount','200000')
  field('income_0_unit','Monthly')
  field('income_0_amount','-900')
  await click('fiSave')
  assert.match(text(),/positive USD/)
  field('income_0_amount','900')
  await click('fiSave')
  assert.doesNotMatch(text(),/400,000/)
  bridge.deny=true
  await click('fiReveal')
  assert.doesNotMatch(text(),/400,000/)
  bridge.deny=false
  await click('fiReveal')
  assert.match(text(),/81.8%.*400,000.00.*10,800.00.*2,401.20/s)
  const w=select('main').ownerDocument.defaultView
  w.dispatchEvent(new w.CustomEvent('journal-command',{detail:'financeLock'}))
  assert.doesNotMatch(text(),/400,000/)
  await click('fiConsent','snapshot')
  await click('fiBegin','snapshot')
  field('manual','0')
  field('assets_0_amount','0')
  await click('fiSave')
  await click('fiReveal')
  assert.match(text(),/Net worth over time.*Not applicable/s)
  await click('dashboard')
  assert.doesNotMatch(text(),/400,000|Time outdoors/)
  assert.deepEqual(data().events,events)
  assert.equal(bridge.reads,undefined)
})
for(const phone of [true,false])test('Financial Freedom owner, scenarios and dreams '+phone,async t=>{
  const {select,click,field,data,bridge}=await screen(t,phone)
  const text=()=>select('main').textContent
  const events=copy(data().events)
  await openDashboardTools(click)
  await click('legacyTool',['fiHome'])
  await click('fiSection','owner')
  assert.equal(bridge.reads,undefined)
  bridge.totals={status:200,value:{kind:'timeTotals',from:'2026-01-01',through:'2026-12-17',rows:[['2026-12-16','Private category',3600000],['2026-01-03','Old category',60000]]}}
  await click('ttLoad')
  assert.match(text(),/Unassigned including overlaps1h 00m/)
  assert.doesNotMatch(text(),/Old category/)
  await click('ttDisconnect')
  assert.doesNotMatch(text(),/Private category/)
  for(const [kind,fields,pattern] of [
    ['owner',{hours:'45',target:'18',pay:'80000',residual:'40000'},/27 h.*-\$40,000/s],
    ['scenario',{living:'50000',business:'10000',other:'20000',earned:'30000',capital:'70000',once:'5000'},/20,000.*surplus.*10,000.*65,000/s],
    ['funding',{price:'700',saved:'125',monthly:'100'},/575.00.*Months to fund6/s]
  ]){
    if(kind!=='owner')await click('fiSection',kind)
    await click('fiSample',kind)
    assert.match(text(),/Illustrative/)
    await click('back')
    await click('fiConsent',kind)
    await click('fiBegin',kind)
    field('title','Private plan')
    if(kind==='owner'){
      field('hours','169')
      await click('fiSave')
      assert.match(text(),/cannot exceed/)
    }
    for(const [k,v] of Object.entries(fields))field(k,v)
    await click('fiSave')
    assert.doesNotMatch(text(),/Private plan/)
    await click('fiReveal')
    assert.match(text(),pattern)
    await click('back')
  }
  assert.equal(bridge.reads,1)
  assert.equal(Object.keys(data().financialPlans).length,3)
  assert.doesNotMatch(JSON.stringify(data().financialPlans),/Private category/)
  assert.deepEqual(data().events,events)
})

for(const phone of [true,false])test('Financial Freedom private money reflections, guided periods and dashboard '+phone,async t=>{
  const {select,click,action,field,data,bridge}=await screen(t,phone)
  const text=()=>select('main').textContent
  const events=copy(data().events)
  await openDashboardTools(click)
  await click('legacyTool',['fiHome'])
  for(const kind of ['live','lifeReview','money']){
    await click('fiSection',kind)
    await click('fiSample',kind)
    assert.match(text(),/Illustrative/)
    await click('back')
    if(kind!=='money')await click('back')
  }
  await click('fiConsent','money')
  await click('fiBegin','money')
  await click('fiSave')
  assert.match(text(),/Answer a question/)
  field('parents','A private lesson')
  field('wisdom','<b>Private wisdom</b>')
  await click('fiSave')
  assert.doesNotMatch(text(),/Private wisdom/)
  await click('fiReveal')
  assert.match(text(),/A private lesson.*Private wisdom/s)
  assert.equal(select('main b'),null)
  await click('back')
  await click('back')
  assert.equal(select('#le-journal').dataset.view,'dashboard')
  await click('year')
  await click('guide','Weekly')
  assert.equal(action('fiPeriod'),null)
  for(const period of ['Monthly','Quarterly','Yearly']){
    await click('guide',period)
    changeControl(select('#le-anchor'),'2024-12-20')
    const key=action('fiPeriod').dataset.value
    await click('fiPeriod',key)
    await click('fiConsent','lifeReview')
    await click('fiBegin','lifeReview')
    assert.equal(select('[name=period]').value,period)
    assert.equal(select('[name=anchor]').value,key.split(':')[1])
    field('milestone','Private milestone')
    await click('fiSave')
    assert.doesNotMatch(text(),/Private milestone/)
    await click('back')
  }
  await click('dashboard')
  assert.doesNotMatch(text(),/My Freedom to Live/)
  assert.doesNotMatch(text(),/Private milestone|Private wisdom/)
  bridge.deny=true
  await click('legacyTool',['fiBoard'])
  assert.doesNotMatch(text(),/Private milestone/)
  bridge.deny=false
  await click('legacyTool',['fiBoard'])
  assert.match(text(),/Private milestone/)
  await click('fiReveal')
  assert.doesNotMatch(text(),/Private milestone/)
  assert.equal(Object.keys(data().financialPlans).length,4)
  assert.deepEqual(data().events,events)
  assert.equal(bridge.reads,undefined)
})

for(const phone of [true,false])test('Healthy aging local-only drafts, history, metrics and lock '+phone,async t=>{
  const {select,click,action,field,data,bridge}=await screen(t,phone)
  const before=copy(data()),text=()=>select('main').textContent
  await openDashboardTools(click)
  await click('legacyTool',['haHome'])
  for(const kind of ['vision','metrics','history']){
    await click('haSection',kind)
    await click('haExample',kind)
    assert.match(text(),/Illustrative only/)
    await click('back')
    bridge.deny=true
    await click('haReveal')
    assert.equal(action('haNew'),null)
    bridge.deny=false
    await click('haReveal')
    await click('haNew')
    if(kind==='vision'){
      field('age','80')
      field('ability','Private walk <b>testing</b>')
      select("[name=ability]").dispatchEvent(new (select("main").ownerDocument.defaultView.Event)("input",{bubbles:true}))
      const w=select('main').ownerDocument.defaultView
      w.dispatchEvent(new w.CustomEvent('journal-command',{detail:'healthLock'}))
      assert.doesNotMatch(text(),/Private walk/)
      await click('haReveal')
      await click('haNew')
      assert.match(select('[name=ability]').value,/Private walk/)
    }else if(kind==='metrics'){
      field('amount','-4')
      field('unit','kg')
      await click('haSave')
      assert.ok(action('haSave'))
      field('amount','60.5')
    }else{
      field('title','Private examination')
      field('memory','first')
    }
    await click('haSave')
    assert.match(text(),/Private records hidden/)
    await click('haReveal')
    assert.match(text(),kind==='vision'?/Private walk/:kind==='metrics'?/60.5 kg.*Monthly and yearly averages/s:/Private examination.*Memory · Walk/s)
    assert.equal(select('main b'),null)
    if(kind==='vision'){
      await click('haRevise','h0')
      field('age','90')
      await click('haSave')
      await click('haReveal')
      assert.match(text(),/Age 90.*Age 80/s)
    }
    await click('back')
  }
  assert.equal(Object.keys(bridge.vault).length,4)
  await click('haSection','history')
  await click('haReveal')
  await click('haAsk','h3')
  await click('haCancel')
  assert.equal(Object.keys(bridge.vault).length,4)
  await click('haAsk','h3')
  await click('haRemove','h3')
  assert.equal(Object.keys(bridge.vault).length,3)
  assert.deepEqual(data(),before)
  assert.equal(bridge.pushes.length,0)
  assert.equal(bridge.drafts,undefined)
})

for(const phone of [true,false]) test('People relationship options '+phone,async t=>{
  const {click,field,select,action}=await screen(t,phone)
  await click('people')
  await click('rcOptions')
  field('relationshipOption','Teammate')
  await click('rcAddOption')
  assert.ok(action('rcRemoveOption','Teammate'))
  await click('rcRemoveOption','Teacher')
  await click('back')
  await click('rcNew','circle')
  assert.ok(select('[name=group] option[value=Teammate]'))
  assert.ok(select('[name=additionalGroups][value=Teammate]'))
  assert.equal(select('[name=group] option[value=Teacher]'),null)
  assert.equal(select('[name=additionalGroups][value=Teacher]'),null)
  field('newName','Alex Example')
  field('group','Teammate')
  await click('rcSave')
  await click('rcOptions')
  await click('rcRemoveOption','Teammate')
  field('relationshipOption','Teacher')
  await click('rcAddOption')
  await click('back')
  await click('person','Alex Example')
  await click('rcEdit')
  assert.equal(select('[name=custom]').value,'Teammate')
  assert.ok(select('[name=group] option[value=Teacher]'))
})

for(const phone of [true,false])test('Healthy aging living, shopping and activity mapping '+phone,async t=>{
  const {select,click,action,field,data,bridge}=await screen(t,phone)
  const initial=copy(data()),text=()=>select('main').textContent
  bridge.shoppingPreferences={status:200,value:{kind:'shoppingPreferences',items:{test:{name:'Synthetic lentils',category:'Beans',weeklyStaple:true}}}}
  bridge.healthActivities={status:200,value:{kind:'healthActivities',from:'2026-03-02',through:'2026-03-13',rows:[
    ['2026-03-04','Walk',3600000],['2026-03-11','Walk',5400000],['2026-03-10',null,60000],['2026-03-10','Unselected',3600000]]}}
  await openDashboardTools(click)
  await click('legacyTool',['haHome'])
  for(const k of ['fitness','nutrition','habits']){
    await click('haSection',k)
    await click('haExample',k)
    assert.match(text(),/Illustrative only/)
    await click('back')
    if(k==='nutrition'){
      assert.equal(bridge.reports,undefined)
      await click('haLoad')
      await click('haCatalog')
      assert.match(text(),/Synthetic lentils/)
      const el=select('#ha-food-search')
      el.value='lentils'
      el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
      assert.doesNotMatch(text(),/Organic Cucumber/)
      await click('haCatalog')
    }
    if(k==='habits')await click('haLoad')
    await click('haReveal')
    await click('haNew')
    if(k==='fitness')field('title','Walk in Rome')
    if(k==='nutrition'){field('food','test');field('meals','Soup')}
    if(k==='habits'){
      field('map1','Walking')
      field('hours0','169')
      await click('haSave')
      assert.ok(action('haSave'))
      field('hours0','3.5')
    }
    await click('haSave')
    assert.match(text(),/Private records hidden/)
    if(k!=='fitness')await click('haLoad')
    await click('haReveal')
    if(k==='fitness')assert.match(text(),/Walk in Rome/)
    if(k==='nutrition')assert.match(text(),/Soup.*Synthetic lentils/s)
    if(k==='habits'){
      assert.match(text(),/Walking1h 30m1h 00m3.5 h/)
      assert.match(text(),/Unassigned1h 00m/)
      assert.match(text(),/Overlap0h 01m/)
      assert.doesNotMatch(JSON.stringify(bridge.vault),/Unselected|5400000/)
    }
    if(k!=='fitness'){
      await click('haDisconnect')
      assert.doesNotMatch(text(),/Connected ·|Weekly comparison/)
    }
    await click('back')
  }
  assert.deepEqual(bridge.reports,['shoppingPreferences','shoppingPreferences','healthActivities','healthActivities'].map(op=>({op})))
  assert.deepEqual(data(),initial)
  assert.equal(bridge.pushes.length,0)
  assert.equal(bridge.drafts,undefined)
})

for(const phone of [true,false]) test('Rename built-in and added relationship options '+phone,async t=>{
  const {click,field,select,action,data}=await screen(t,phone)
  await click('people')
  await click('rcOptions')
  field('relationshipOption','Teammate')
  await click('rcAddOption')
  await click('back')
  await click('rcNew','circle')
  field('newName','Alex Example')
  field('group','Teacher')
  select('[name=additionalGroups][value=Teammate]').checked=true
  await click('rcSave')
  const original=JSON.stringify(data().relationships)
  await click('rcOptions')
  await click('rcRenameOption','Student')
  await click('rcCancelOption')
  assert.ok(action('rcRenameOption','Student'))
  for(const [from,to] of [['Teacher','Instructor'],['Teammate','Team member']]){
    assert.equal(select('main').textContent.includes('Manage labels'),false)
    assert.equal(select('main').querySelectorAll('[data-rename-option="'+from+'"]').length,1)
    const heading=select('summary[data-rename-option="'+from+'"]')
    heading.click()
    assert.ok(heading.parentElement.open)
    heading.dispatchEvent(new heading.ownerDocument.defaultView.MouseEvent('dblclick',{bubbles:true}))
    const input=select('[name=relationshipOption]')
    assert.equal(input.closest('[data-editing-option]').dataset.editingOption,from)
    assert.equal(action('rcRenameOption',from),null)
    assert.equal(input.value,from)
    assert.equal(input.ownerDocument.activeElement,input)
    assert.equal(select('[name=relationshipOption]').value,from)
    field('relationshipOption','student')
    await click('rcSaveOption')
    assert.equal(select('[data-editing-option]').dataset.editingOption,from)
    field('relationshipOption',to)
    await click('rcSaveOption')
    assert.ok(action('rcRenameOption',to))
    assert.equal(action('rcRenameOption',from),null)
  }
  assert.equal(JSON.stringify(data().relationships),original)
  await click('rcRemoveOption','Team member')
  field('relationshipOption','Team member')
  await click('rcAddOption')
  await click('back')
  await click('person','Alex Example')
  await click('rcEdit')
  assert.equal(select('[name=group] option:checked').textContent,'Instructor')
  assert.equal(select('[name=additionalGroups]:checked').parentElement.textContent,'Team member')
})

for(const phone of [true,false])test('Healthy aging care, experiences, period reviews and private dashboard '+phone,async t=>{
  const {select,click,action,field,data,bridge}=await screen(t,phone)
  const initial=copy(data()),text=()=>select('main').textContent
  await openDashboardTools(click)
  await click('legacyTool',['haHome'])
  for(const k of ['care','experience','longevity','enjoy']){
    await click('haSection',k)
    await click('haExample',k)
    assert.match(text(),/Illustrative only/)
    await click('back')
    if(k==='enjoy'){await click('back');continue}
    await click('haReveal')
    await click('haNew')
    if(k==='care'){
      field('title','Private visit')
      field('status','Scheduled')
      await click('haSave')
      assert.ok(action('haSave'))
      field('visit','2099-01-01')
      field('remind','2020-12-01')
    }
    if(k==='experience'){
      field('title','Private trip')
      field('priority','Preparing')
      field('prepare','Practice walking')
    }
    if(k==='longevity')field('next','Private next step')
    await click('haSave')
    assert.match(text(),/Private records hidden/)
    await click('back')
  }
  await click('back')
  assert.equal(select('#le-journal').dataset.view,'dashboard')
  await click('year')
  for(const period of ['Monthly','Quarterly','Yearly']){
    await click('guide',period)
    changeControl(select('#le-anchor'),'2024-11-12')
    const key=action('haPeriod').dataset.value
    await click('haPeriod',key)
    await click('haReveal')
    await click('haNew')
    assert.equal(select('[name=period]').value,period)
    assert.equal(select('[name=anchor]').value,key.split(':')[1])
    await click('back')
    await click('back')
  }
  await click('dashboard')
  assert.doesNotMatch(text(),/My Freedom to Enjoy Life/)
  assert.doesNotMatch(text(),/Private trip|Private visit|Private next step/)
  await click('legacyTool',['haSection','enjoy'])
  assert.doesNotMatch(text(),/Private trip|Private visit|Private next step/)
  await click('haReveal')
  assert.match(text(),/Personal reminders.*Private visit.*Private trip.*Private next step/s)
  await click('haSection','care')
  await click('haReveal')
  await click('haRevise','h0')
  field('status','Completed')
  field('visit','2024-11-12')
  await click('haSave')
  await click('haReveal')
  assert.match(text(),/Completed · Private visit.*Earlier versions/s)
  assert.doesNotMatch(text(),/Personal reminders/)
  await click('back')
  await click('haReveal')
  assert.doesNotMatch(text(),/Private visit/)
  assert.deepEqual(data(),initial)
  assert.equal(bridge.pushes.length,0)
  assert.equal(bridge.reports,undefined)
})

for(const phone of [true,false]) test('Future life visions, lifestyle links and replies '+phone,async t=>{
  const {click,field,data,action,select,bridge}=await screen(t,phone)
  await openDashboardTools(click)
  await click('legacyTool',['lsFuture'])
  for(const kind of ['ageVision','idealLife','letters']){
    await click('lsFuturePage',kind)
    await click('lsSample')
    assert.match(select('.ls-page').textContent,/park|Semi-retirement|notebook/)
    await click('back')
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  await click('lsFuturePage','ageVision')
  await click('lsAge','70')
  field('day','Walk home')
  await click('lsSave')
  await click('lsOpen')
  await click('lsEdit')
  field('day','Bike home')
  await click('lsSave')
  assert.match(select('.ls-page').textContent,/Walk home/)
  assert.match(select('.ls-page').textContent,/Bike home/)
  await click('back')
  await click('lsFutureNew','ageVision')
  field('age','92')
  field('home','A garden')
  select('[name=home]').dispatchEvent(new (select('body').ownerDocument.defaultView.Event)('input',{bubbles:true}))
  await click('back')
  await click('lsEdit')
  assert.equal(select('[name=age]').value,'92')
  await click('lsSave')
  await click('back')
  await click('lsFuturePage','idealLife')
  await click('lsFutureNew','idealLife')
  field('title','Two countries')
  field('week','Retirement')
  await click('lsAdd','person:Test person')
  await click('lsSave')
  await click('lsOpen')
  assert.ok(action('person','Test person'))
  assert.ok(action('fiSection','scenario'))
  assert.ok(action('haSection','fitness'))
  await click('lsWeek')
  assert.ok(action('rhEdit','template:3'))
  await click('back')
  await click('back')
  await click('back')
  await click('lsFuturePage','letters')
  await click('lsFutureNew','letters')
  field('title','Dear me')
  field('body','Still walking?')
  field('revisit','2020-01-01')
  await click('lsSave')
  assert.match(select('.ls-page').textContent,/Ready to revisit/)
  await click('lsOpen')
  await click('lsEdit')
  field('response','Every Friday')
  await click('lsSave')
  assert.match(select('.ls-page').textContent,/Every Friday/)
  assert.equal(Object.keys(data().lifeStory).length,4)
  assert.equal(Object.values(data().lifeStory).find(x=>x.kind==='letters').seen,true)
})

for(const phone of [true,false])test('Freedom readiness, paired business totals and transitions '+phone,async t=>{
  const {click,field,select,data,bridge,action,remote}=await screen(t,phone)
  await remote(d=>{
    d.experiments={trial:{kind:'trial',id:'trial',title:'Fridays off',start:'2026-01-01',updated:'2026-01-01'}}
    d.goals={g:{title:'More walks',history:[],linkedIds:[]}}
    d.focus={'week:2026-12-14':{items:[{id:'w',title:'Meet Sam'}]}}
  })
  const original=copy(data())
  await openDashboardTools(click)
  await click('legacyTool',['lsFuture'])
  for(const k of ['readiness','independence','transition']){
    await click('lsFuturePage',k)
    await click('lsSample')
    assert.match(select('.ls-page').textContent,/budget|deputy/)
    await click('back')
    await click('back')
  }
  assert.equal(bridge.reports,undefined)
  await click('lsFuturePage','independence')
  bridge.businessTotals={status:200,value:{kind:'businessTotals',from:'2026-11-20',through:'2026-12-17',asOf:'2026-12-17T12:00:00-05:00',
    rows:['In Business','On Business','Personal','Unclassified',null].map((g,i)=>['2026-12-17',g,(i+1)*3600000])}}
  await click('lsReadBusiness')
  const text=()=>select('.ls-page').textContent
  assert.match(text(),/In Business1h 00mOn Business2h 00mPersonal3h 00mUnclassified4h 00mOverlap5h 00m/)
  assert.match(text(),/per week · 0h 45m/)
  bridge.businessTotals={status:401}
  await click('lsReadBusiness')
  assert.match(text(),/Previous snapshot/)
  await click('lsDisconnect')
  assert.doesNotMatch(text(),/Connected|45m/)
  assert.deepEqual(data(),original)
  assert.equal(bridge.pushes.length,0)
  await click('lsFutureNew','independence')
  field('hours','170')
  await click('lsSave')
  assert.match(text(),/168 hours/)
  field('hours','20')
  field('quarter','Train deputy')
  await click('lsSave')
  await click('back')
  await click('lsFuturePage','readiness')
  assert.ok(action('haSection','enjoy'))
  assert.ok(action('fiSection','snapshot'))
  await click('lsFutureNew','readiness')
  field('location','Near family')
  await click('lsSave')
  await click('back')
  await click('lsFuturePage','transition')
  await click('lsFutureNew','transition')
  field('trial','One day off')
  for(const key of ['trial:trial','week:w','goal:g'])await click('lsAdd',key)
  await click('lsSave')
  await click('lsOpen')
  assert.ok(action('xpDetail','trial'))
  assert.ok(action('fwOpen','fwWeek:2026-12-14'))
  assert.ok(action('seeGoal','g'))
  await click('lsEdit')
  field('stage','Adopted')
  await click('lsSave')
  assert.match(text(),/Earlier version/)
  assert.equal(Object.keys(data().lifeStory).length,3)
  assert.deepEqual(data().focus,original.focus)
  assert.doesNotMatch(JSON.stringify(data()),/businessTotals|Unclassified/)
})

for(const phone of [true,false])test('Living my future today, private selections and review periods '+phone,async t=>{
  const {click,field,select,data,bridge,action}=await screen(t,phone)
  const text=()=>select('.ls-page').textContent
  await openDashboardTools(click)
  await click('legacyTool',['lsFuture'])
  for(const k of ['waiting','opportunities','chapterReview','present']){
    await click('lsFuturePage',k)
    await click('lsSample')
    assert.match(text(),/picnic|20 possible occasions|Fridays free/)
    await click('back')
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  await click('lsFuturePage','waiting')
  await click('lsFutureNew','waiting')
  field('title','A holiday')
  field('small','Picnic on Friday')
  field('feature','Show on dashboard')
  await click('lsSave')
  await click('back')
  await click('lsFuturePage','opportunities')
  await click('lsFutureNew','opportunities')
  field('title','Family trip')
  field('years','10')
  field('times','-2')
  await click('lsSave')
  assert.match(text(),/whole positive/)
  field('times','2')
  select('[name=times]').dispatchEvent(new (select('body').ownerDocument.defaultView.Event)('input',{bubbles:true}))
  assert.match(text(),/20 possible occasions/)
  await click('lsSave')
  assert.match(text(),/20 possible occasions/)
  await click('dashboard')
  await click('legacyTool',['lsFuturePage','present'])
  assert.match(text(),/Picnic on Friday/)
  assert.doesNotMatch(text(),/Family trip/)
  for(const k of ['Monthly','Quarterly','Yearly']){
    await click('year')
    await click('guide',k)
    await click('shiftReview','-1')
    const key=action('lsPeriod').dataset.value
    await click('lsPeriod',key)
    await click('lsFutureNew','chapterReview')
    assert.equal(select('[name=span]').value,k)
    assert.equal(select('[name=anchor]').value,key.split(':')[1])
    field('thanks','Make time for family')
    await click('lsSave')
    assert.ok(action('lsOpen'))
  }
  assert.equal(Object.keys(data().lifeStory).length,5)
})

for(const phone of [true,false])test('Joy collection, linked moments and evening ingredients '+phone,async t=>{
  const {action,select,field,data,bridge,click,remote}=await screen(t,phone)
  const day=balanceDate(0)
  const past=String(Number(day.slice(0,4))-4)+day.slice(4)
  await remote(d=>{
    d.events[0].date=past
    d.events[0].appleResources=['../Resources/11111111-1111-1111-1111-111111111111.jpeg']
    d.dreams={a:{id:'a',title:'A garden',refs:[]}}
    d.lifeStory={c:{id:'c',kind:'chapters',date:'1990-01-01',title:'Starting out',refs:[]}}
  })
  const original=copy(data().events)
  const text=()=>select('.ls-page').textContent
  await openDashboardTools(click)
  await click('legacyTool',['lsJoy'])
  for(const k of ['joySource','joyMoment','joyDay']){
    await click('lsJoyPage',k)
    await click('lsSample')
    assert.match(text(),/Gardening|dumplings|market/)
    await click('back')
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  await click('lsJoyPage','joySource')
  await click('lsFutureNew','joySource')
  field('title','Outdoor time')
  field('lastEnjoyed','2021-02-01')
  for(const k of ['dream:a','entry:first','person:Test person'])await click('lsAdd',k)
  await click('lsSave')
  await click('lsOpen')
  assert.ok(action('drDetail','a'))
  assert.ok(action('person','Test person'))
  assert.ok(select('.ls-page [data-media]'))
  await click('back')
  await click('back')
  await click('lsJoyPage','joyMoment')
  await click('lsFutureNew','joyMoment')
  field('myAge','52')
  field('activity','Walking')
  field('place','Park')
  field('scale','Simple pleasure')
  await click('lsAdd','entry:first')
  await click('lsSave')
  assert.match(text(),/Age · 52/)
  assert.match(text(),/People · Test person/)
  assert.match(text(),/Chapter · Starting out/)
  assert.match(text(),/Place · Park/)
  assert.match(text(),/Activity · Walking/)
  assert.match(text(),/Experience · Simple pleasure/)
  assert.equal(select('.ls-page').querySelectorAll('[data-do=read]').length,2)
  await click('lsFutureNew','joyMoment')
  await click('lsAdd','entry:first')
  await click('lsSave')
  assert.match(text(),/already in/)
  await click('back')
  await click('back')
  await click('lsJoyPage','joyDay')
  await click('lsFutureNew','joyRecipe')
  field('ingredients','A walk\nCooking together')
  await click('lsSave')
  await click('lsFutureNew','joyDay')
  select('[name=ingredient]').checked=true
  field('repeat','Walk on Sunday')
  await click('lsSave')
  const saved=Object.values(data().lifeStory).find(x=>x.kind==='joyDay')
  assert.equal(saved.picked[0],'A walk')
  assert.deepEqual(data().events,original)
})

for (const phone of [false,true]) test('Tag catalog creation, area inheritance, merge and undo '+(phone?'phone':'Mac'), async t=>{
  const {remote,click,select,data} = await screen(t,phone)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk'}))
  const input=(id,value)=>{
    const el=select('#tm-'+id)
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  await click('areas')
  await click('tagManager')
  const checkAreaMenu = () => {
    const chips = Array.from(select('#tm-area').querySelectorAll('button'))
    assert.deepEqual(chips.map(c=>c.textContent),lifeAreaOrder)
    assert.ok(chips.every(c=>c.querySelector('.le-area-symbol') && c.style.getPropertyValue('--area-bg')))
  }
  await click('tmAdd')
  checkAreaMenu()
  input('name','Trail')
  await click('tmChooseArea','Social')
  assert.equal(select('#tm-area [aria-pressed=true]').textContent,'Social')
  await click('tmSave')
  await click('tmApply')
  assert.deepEqual(data().tagCatalog,[{name:'Trail',area:'Social'}])
  await click('tmSelect','Walk')
  checkAreaMenu()
  await click('tmChooseArea','Career')
  await click('tmSave')
  await click('tmApply')
  assert.equal(data().events[0].area,'Health')
  assert.equal(data().tagCatalog[1].area,'Career')
  await click('tmSelect','Walk')
  await click('tmPick','Trail')
  await click('tmApply')
  assert.equal(data().events[0].entryTags,'Trail')
  assert.deepEqual(data().tagCatalog,[{name:'Trail',area:'Social'}])
  await click('tmUndo')
  await click('tmApply')
  assert.equal(data().tagCatalog[1].area,'Career')
  assert.equal(data().events[0].entryTags,'Walk')
})

for(const phone of [true,false])test('Joy time and hobby matching without retired energy links '+phone,async t=>{
  const {click,action,field,select,bridge,data,remote}=await screen(t,phone)
  await remote(d=>{
    d.wellness={day:{kind:'daily',date:'2026-12-12',answers:['Good','Rested']}}
  })
  const text=()=>select('.ls-page').textContent
  await openDashboardTools(click)
  await click('legacyTool',['lsJoy'])
  assert.equal(action('lsJoyPage','joyEnergy'),null)
  assert.doesNotMatch(text(),/Rested/)
  for(const k of ['joyTime','joyHobby']){
    await click('lsJoyPage',k)
    await click('lsSample')
    assert.match(text(),/Walking together|Sketch a leaf/)
    await click('back')
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  assert.equal(bridge.reports,undefined)
  await click('lsJoyPage','joyTime')
  bridge.joyActivities={status:200,value:{kind:'joyActivities',from:'2024-01-01',through:'2026-12-17',asOf:'2026-12-17T12:00:00-05:00',
    rows:[['2026-12-15','Walk',3600000],['2026-12-15',null,7200000],['2026-12-01','Walk',7200000],['2026-02-01','Walk',3600000],['2026-12-17','Not saved',60000]]}}
  await click('lsJoyRead')
  assert.match(text(),/Overlapping activities · 2h 00m/)
  assert.equal(bridge.pushes.length,0)
  await click('lsJoyPick','Walk')
  select('[name=benefit]').checked=true
  field('weekly','2')
  field('monthly','10')
  field('yearly','120')
  await click('lsSave')
  assert.doesNotMatch(text(),/Not saved/)
  await click('lsJoyRead')
  assert.match(text(),/1h 00m · Desired 2 h/)
  await click('lsJoyUnit','Monthly')
  assert.match(text(),/3h 00m · Desired 10 h/)
  await click('lsJoyUnit','Yearly')
  assert.match(text(),/4h 00m · Desired 120 h/)
  await click('lsJoyShift','-1')
  assert.match(text(),/No records/)
  await click('lsJoyClear')
  assert.doesNotMatch(text(),/Connected/)
  assert.doesNotMatch(JSON.stringify(data()),/Not saved|joyActivities/)
  await click('back')
  await click('lsJoyPage','joyHobby')
  await click('lsFutureNew','joyHobby')
  field('title','Sketch')
  field('minutes','15')
  field('effort','Low')
  field('budget','Free')
  field('setting','Anywhere')
  field('companyType','Either')
  await click('lsSave')
  field('minutes','5')
  await click('lsHobbyFind')
  assert.doesNotMatch(text(),/Sketch/)
  field('minutes','30')
  field('setting','At home')
  field('effort','Moderate')
  field('budget','Inexpensive')
  field('companyType','Alone')
  await click('lsHobbyFind')
  assert.match(text(),/Sketch/)
})

for(const phone of [true,false])test('Living joy dashboard, memories, gratitude and guided reviews '+phone,async t=>{
  const {click,action,field,select,bridge,data}=await screen(t,phone)
  await openDashboardTools(click)
  await click('legacyTool',['lsJoy'])
  for(const k of ['joyPlan','joyThanks','joyReview','joyLiving']){
    await click('lsJoyPage',k)
    await click('lsSample')
    assert.match(select('.ls-page').textContent,/ferry|garden|Sunday|tomatoes/)
    await click('back')
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  await click('lsJoyPage','joyThanks')
  await click('lsFutureNew','joyThanks')
  field('once','A quiet garden')
  await click('lsSave')
  assert.match(select('.ls-page').textContent,/A quiet garden/)
  await click('back')
  await click('lsJoyPage','joyPlan')
  await click('lsFutureNew','joyPlan')
  field('title','Ferry trip')
  field('outcome','Completed')
  field('afterward','Sunset')
  await click('lsSave')
  const x=Object.values(data().lifeStory).find(y=>y.kind==='joyPlan')
  await click('lsOpen',x.id)
  await click('lsPreview')
  await click('lsCreate')
  assert.equal(data().events.filter(e=>e.id==='memory-'+x.id).length,1)
  await click('back')
  assert.ok(!action('lsPreview'))
  for(const k of ['Monthly','Quarterly','Yearly']){
    await click('year')
    await click('guide',k)
    const key=action('lsJoyPeriod').dataset.value
    await click('lsJoyPeriod',key)
    await click('lsFutureNew','joyReview')
    assert.equal(select('[name=span]').value,k)
    field('happy','Swimming')
    await click('lsSave')
    assert.ok(action('lsOpen'))
  }
})
for (const phone of [false,true]) test('Tag hierarchy preserves direct tags and supports multiple parents '+phone,async t=>{
  const {remote,click,select,data,action} = await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{entryType:'journal',entryTags:'Employer, Laurel'})
    Object.assign(d.events[2],{entryType:'journal',entryTags:'Laurel'})
    d.tagCatalog=[{name:'Friends',area:''},{name:'Employer',area:'Career',parents:['Work']},{name:'Work',area:''}]
  })
  const original=copy(data())
  await click('areas')
  await click('tagManager')
  await click('tmSelect','Laurel')
  await click('tmParents')
  for(const name of ['Employer','Friends']) select('[data-related="'+name+'"] input').click()
  await click('tmLinksPreview')
  await click('tmApply')
  assert.deepEqual(data().events,original.events)
  assert.deepEqual(data().tagCatalog.at(-1).parents.sort(),['Employer','Friends'])
  await click('tmSelect','Work')
  await click('tmParents')
  select('[data-related="Laurel"] input').click()
  await click('tmLinksPreview')
  assert.ok(!action('tmApply'))
  await click('tmCancel')
  await click('search')
  await click('searchScope','Tag')
  await click('browseTags')
  await click('tePick','work')
  await click('tePick','friends')
  assert.equal(select('.te').querySelectorAll('[data-do=read]').length,2)
})

test('Tag hierarchy bulk children, removal and undo preserve journal records',async t=>{
  const {remote,click,select,data} = await screen(t,true)
  await remote(d=>{
    Object.assign(d.events[0],{entryType:'journal',entryTags:'A, B, C'})
    d.tagCatalog=[{name:'A',area:'Social'}]
  })
  const original=copy(data())
  await click('areas')
  await click('tagManager')
  for(const names of [['B','C'],['B']]){
    await click('tmSelect','A')
    await click('tmChildren')
    for(const name of names) select('[data-related="'+name+'"] input').click()
    await click('tmLinksPreview')
    await click('tmApply')
    assert.deepEqual(data().events,original.events)
    assert.equal(data().tagCatalog.filter(t=>t.parents?.includes('A')).length,names.length)
  }
  await click('tmUndo')
  await click('tmApply')
  assert.equal(data().tagCatalog.filter(t=>t.parents?.includes('A')).length,2)
  assert.deepEqual(data().events,original.events)
})

for (const phone of [true,false]) test('Filter tags and assign a Life Area in one reviewed batch '+phone,async t=>{
  const {remote,click,action,select,data,bridge}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk, Work, Notes'})
    d.tagCatalog=[{name:'Work',area:'Career'},{name:'Unused',area:''}]
  })
  const original=copy(data())
  const input=(id,value)=>{
    const el=select('#tm-'+id)
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  await click('areas')
  await click('tagManager')
  await click('tmStart')
  for (const button of ['tmList','tmAdd','tmCleanup','untagged']) assert.equal(action(button),null)
  assert.equal(select('[data-tag-choice]'),null)
  assert.equal(action('tmBulk').textContent,'Bulk Edit')
  input('area-filter','Career')
  await click('tmBulk')
  assert.equal(select('#tm-action').hidden,true)
  await click('tmShown')
  await click('tmEnd')
  assert.equal(select('#tm-area-filter').value,'Career')
  assert.equal(select('.tm-item[data-value=Work] .tm-area').style.getPropertyValue('--area-accent'),'#4d6eb1')
  assert.equal(select('.tm-item[data-value=Unused] .tm-area').hasAttribute('data-area-accent'),false)
  assert.equal(select('#tm-action'),null)
  await click('tmBulk')
  assert.equal(select('#tm-count').textContent,'0 selected')
  assert.equal(select('.tm-item[data-value=Walk]').hidden,true)
  assert.equal(select('.tm-item[data-value=Work]').hidden,false)
  input('area-filter','')
  assert.equal(select('.tm-item[data-value=Work]').hidden,true)
  input('search','wal')
  await click('tmShown')
  assert.equal(select('#tm-count').textContent,'1 selected')
  input('search','')
  select('[data-value="Unused"] input').click()
  chooseBulkAction(select,'tmAreaMode')
  input('destination','Health')
  await click('tmAssign')
  assert.match(select('.tm').textContent,/#Unused · Unassigned → Health/)
  assert.equal(bridge.pushes.length,0)
  await click('tmCancel')
  assert.equal(select('#tm-count').textContent,'2 selected')
  await click('tmAssign')
  await click('tmApply')
  assert.equal(bridge.pushes.length,1)
  assert.deepEqual(data().events,original.events)
  assert.deepEqual(data().tagCatalog,[original.tagCatalog[0],{...original.tagCatalog[1],area:'Health'},{name:'Walk',area:'Health'}])
  await click('tmStart')
  await click('tmBulk')
  input('area-filter','')
  assert.equal(select('.tm-item[data-value=Unused]').hidden,true)
  assert.equal(select('.tm-item[data-value=Notes]').hidden,false)
  await click('tmEnd')
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
})

for (const phone of [true,false]) test('Direct parent filters, reviewed multi-parent assignment and cycle protection '+phone,async t=>{
  const {remote,click,action,select,data,bridge}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk, Trail, Trip'})
    d.tagCatalog=[{name:'Work',area:'Career'},{name:'Trail',area:'Health',parents:['Work']},
      {name:'Run',area:'Health',parents:['Trail','Trip']},{name:'Trip',area:''}]
  })
  const original=copy(data())
  const input=(id,value)=>{
    const el=select('#tm-'+id)
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  await click('areas')
  await click('tagManager')
  await click('tmStart')
  await click('tmBulk')
  input('parent-filter','p:work')
  assert.equal(select('.tm-item[data-value=Trail]').hidden,false)
  assert.equal(select('.tm-item[data-value=Run]').hidden,true)
  input('parent-filter','none')
  input('area-filter','')
  input('search','walk')
  assert.equal(select('.tm-item[data-value=Walk]').hidden,false)
  assert.equal(select('.tm-item[data-value=Work]').hidden,true)
  await click('tmShown')
  input('search','')
  input('area-filter','Career')
  input('parent-filter','')
  await click('tmShown')
  select('[data-value="Work"] input').click()
  assert.equal(select('#tm-count').textContent,'3 selected')
  chooseBulkAction(select,'tmParentMode')
  input('parent-destination','p:walk')
  await click('tmAssign')
  assert.ok(!action('tmApply'))
  input('parent-destination','p:trip')
  await click('tmAssign')
  assert.match(select('.tm').textContent,/#Trail · #Work → #Work, #Trip/)
  assert.equal(bridge.pushes.length,0)
  await click('tmApply')
  assert.deepEqual(data().events,original.events)
  assert.deepEqual(data().tagCatalog[1],{name:'Trail',area:'Career',parents:['Work','Trip']})
  assert.deepEqual(data().tagCatalog[2],{...original.tagCatalog[2],area:'Career'})
  assert.deepEqual(data().tagCatalog.at(-1).parents,['Trip'])
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
  await click('tmStart')
  await click('tmBulk')
  input('area-filter','Career')
  select('[data-value="Work"] input').click()
  chooseBulkAction(select,'tmParentMode')
  input('parent-destination','p:run')
  await click('tmAssign')
  assert.ok(!action('tmApply'))
  assert.equal(bridge.pushes.length,2)
})

for (const phone of [false,true]) test('Remove or replace only one direct parent across selected tags '+phone,async t=>{
  const {remote,click,select,action,data,bridge}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=['Old','New','Keep'].map(name=>({name,area:''})).concat([
      {name:'A',area:'Career',parents:['Old','Keep']},
      {name:'B',area:'Career',parents:['Keep','Old','New']},
      {name:'C',area:'Career',parents:['Old']},
      {name:'D',area:'Career',parents:['Keep']},
      {name:'Leaf',area:'',parents:['A']}])
  })
  const original=copy(data())
  const pick=(name,value)=>{
    const el=select('#tm-'+name)
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  await click('areas')
  await click('tagManager')
  await click('tmStart')
  await click('tmBulk')
  pick('area-filter','Career')
  await click('tmShown')
  // Old has no assigned area. Keep the four selected children while broadening the filter.
  pick('area-filter','*')
  pick('parent-filter','p:old')
  chooseBulkAction(select,'tmRemoveParent')
  assert.equal(select('#tm-parent-source').value,'p:old')
  await click('tmAssign')
  assert.match(select('.tm').textContent,/3 tags · 2 skipped/)
  assert.equal(bridge.pushes.length,0)
  await click('tmApply')
  const expected=copy(original)
  expected.tagCatalog[7].area='Career'
  expected.tagCatalog[3].parents=['Keep']
  expected.tagCatalog[4].parents=['Keep','New']
  delete expected.tagCatalog[5].parents
  assert.deepEqual(data(),expected)
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
  await click('tmStart')
  await click('tmBulk')
  pick('area-filter','Career')
  pick('parent-filter','')
  await click('tmShown')
  chooseBulkAction(select,'tmReplaceParent')
  pick('parent-source','p:old')
  pick('parent-destination','p:old')
  assert.ok(action('tmAssign').disabled)
  for(const id of ['a','leaf']){
    pick('parent-destination','p:'+id)
    await click('tmAssign')
    assert.ok(!action('tmApply'))
    assert.deepEqual(data(),original)
  }
  pick('parent-destination','p:new')
  await click('tmAssign')
  await click('tmCancel')
  assert.equal(select('#tm-count').textContent,'5 selected')
  await click('tmAssign')
  await click('tmApply')
  expected.tagCatalog[3].parents=['New','Keep']
  expected.tagCatalog[5].parents=['New']
  assert.deepEqual(data(),expected)
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
  assert.equal(bridge.pushes.length,4)
})

for(const phone of [true,false])test('Learning journey links dated practice and preserves prior answers '+phone,async t=>{
  const {click,action,field,select,bridge,data,remote}=await screen(t,phone)
  await remote(d=>{d.lifeBooks={rome:{id:'rome',title:'Roman walks'}}})
  await openDashboardTools(click)
  await click('legacyTool',['lsLearning'])
  for(const k of ['curiosity','skill','discovery']){
    await click('lsPage',k)
    await click('lsSample',k)
    assert.match(select('.ls-page').textContent,/aqueducts|Evening photography|Light on the river/)
    await click('back')
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  await click('lsPage','curiosity')
  await click('lsNew','curiosity')
  field('title','Why does water look smooth?')
  field('subject','Photography')
  field('learningArea','Intellectual')
  await click('lsAdd','book:rome')
  await click('lsSave')
  const find=k=>Object.values(data().lifeStory).find(x=>x.kind===k)
  const q=find('curiosity')
  assert.equal(q.phase,'Curious')
  await click('lsFilter','subject:Photography')
  await click('lsOpen',q.id)
  assert.ok(action('bkRead','rome'))
  await click('lsEdit',q.id)
  field('phase','Exploring')
  await click('lsSave')
  assert.equal(find('curiosity').versions[0].phase,'Curious')
  await openDashboardTools(click)
  await click('legacyTool',['lsLearning'])
  await click('lsPage','skill')
  await click('lsNew','skill')
  field('title','Long exposures')
  field('currentLevel','Beginner')
  field('desiredLevel','Confident')
  await click('lsSave')
  const skill=find('skill')
  await click('lsOpen',skill.id)
  await click('lsPractice',skill.id)
  field('learned','A tripod helps')
  await click('lsAdd','story:'+q.id)
  await click('lsSave')
  const d=find('discovery')
  assert.deepEqual([...d.refs],['story:'+skill.id,'story:'+q.id])
  await click('lsOpen',d.id)
  assert.ok(action('lsOpen',skill.id))
  assert.ok(action('lsOpen',q.id))
})

for (const phone of [false,true]) test('Bulk merge keeps external parents, children and every journal '+phone,async t=>{
  const {remote,click,select,action,data,bridge}=await screen(t,phone)
  await remote(d=>{
    d.events.forEach((e,i)=>Object.assign(e,{entryType:'journal',entryTags:['A, Other, b, Main','B, A','C','A'][i]}))
    d.tagCatalog=[{name:'A',area:'Health',parents:['P']},{name:'B',area:'Social',parents:['A','Q','P']},
      {name:'Main',area:'Career',parents:['R']},{name:'Child',area:'',parents:['A','B','Other','Main']},
      ...['P','Q','R','Other'].map(name=>({name,area:name==='Q'?'Social':''}))]
  })
  const original=copy(data())
  const input=(id,value)=>{
    const el=select('#tm-merge-'+id)
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  const toggle=n=>select('.tm-item[data-value="'+n+'"] input').click()
  await click('areas')
  await click('tagManager')
  await click('tmStart')
  await click('tmBulk')
  for(const n of ['A','B','C']) toggle(n)
  chooseBulkAction(select,'tmMergeMode')
  input('name','main')
  await click('tmAssign')
  assert.equal(bridge.pushes.length,0)
  assert.match(select('.tm').textContent,/Parents · #R, #P, #Q/)
  await click('tmCancel')
  await click('tmAssign')
  await click('tmApply')
  assert.equal(bridge.pushes.length,1)
  assert.deepEqual(data().events,original.events.map((e,i)=>({...e,entryTags:['Main, Other','Main','Main','A'][i]})))
  assert.deepEqual(data().tagCatalog.at(-1),{name:'Main',area:'Social',parents:['R','P','Q']})
  assert.deepEqual(data().tagCatalog[0].parents,['Main','Other'])
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
  await click('tmStart')
  await click('tmBulk')
  toggle('A')
  toggle('Child')
  chooseBulkAction(select,'tmMergeMode')
  input('name','A')
  await click('tmAssign')
  assert.ok(!action('tmApply'))
  toggle('Child')
  toggle('B')
  input('name','New')
  await click('tmAssign')
  assert.ok(!action('tmApply'))
  input('area','Health')
  await click('tmAssign')
  await click('tmApply')
  assert.deepEqual(data().tagCatalog.at(-1),{name:'New',area:'Social',parents:['P','Q']})
  assert.equal(data().events[0].entryTags,'New, Other, Main')
  assert.equal(bridge.pushes.length,3)
})

for (const phone of [false,true]) test('Individual tag deletion previews, cancels and restores '+phone,async t=>{
  const {remote,click,select,action,data,bridge}=await screen(t,phone)
  await remote(d=>{
    d.events.forEach((e,i)=>Object.assign(e,{entryType:'journal',entryTags:['#Walk，Keep','walk','Walk','Walk'][i]}))
    d.events[2].archived=true
    d.tagCatalog=[{name:'Walk',area:'Health'},{name:'Unused',area:'Health',parents:['Walk']},
      {name:'Keep',area:'Social',parents:['Unused','Other','Walk']},{name:'Other',area:''}]
  })
  const original=copy(data())
  await click('areas')
  await click('tagManager')
  for (const name of ['Unused','Walk']) {
    await click('tmSelect',name)
    await click('tmDelete')
    assert.equal(action('tmApply').textContent,'Confirm deletion')
    assert.match(select('.tm').textContent,/#Keep → #/)
    await click('tmCancel')
    assert.equal(action('tmDelete').textContent,'Delete Tag')
    assert.deepEqual(data(),original)
    await click('tmCancel')
  }
  assert.equal(bridge.pushes.length,0)
  await click('tmSelect','Walk')
  await click('tmDelete')
  await click('tmApply')
  assert.deepEqual(data().events,original.events.map((e,i)=>i<2?{...e,entryTags:i?'':'Keep'}:e))
  assert.deepEqual(data().tagCatalog.map(t=>t.name),['Unused','Keep','Other'])
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
})

for (const phone of [false,true]) test('Usage filters and reviewed tag deletion preserve journals and unrelated links '+phone,async t=>{
  const {remote,click,select,action,data,bridge}=await screen(t,phone)
  await remote(d=>{
    d.events.forEach((e,i)=>Object.assign(e,{entryType:'journal',entryTags:['#Walk，Keep','walk','Walk','Walk'][i]}))
    d.events[2].archived=true
    d.tagCatalog=[{name:'Walk',area:'Health'},{name:'Unused',area:'Health',parents:['Walk']},
      {name:'Keep',area:'Social',parents:['Unused','Other','Walk']},{name:'Other',area:''}]
  })
  const original=copy(data())
  const input=(id,value)=>{
    const el=select('#tm-'+id)
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  await click('areas')
  await click('tagManager')
  await click('tmStart')
  await click('tmBulk')
  input('usage','once')
  assert.equal(select('.tm-item[data-value=Walk]').hidden,true)
  assert.equal(select('.tm-item[data-value=Keep]').hidden,false)
  input('usage','unused')
  input('area-filter','Health')
  assert.equal(select('#tm-shown').textContent,'1 shown')
  assert.equal(select('.tm-item[data-value=Unused]').hidden,false)
  await click('tmShown')
  chooseBulkAction(select,'tmDeleteMode')
  await click('tmAssign')
  assert.match(select('.tm').textContent,/#Keep → #Unused/)
  assert.equal(select('.tm article'),null)
  await click('tmCancel')
  input('usage','few')
  await click('tmShown')
  assert.equal(select('#tm-count').textContent,'2 selected')
  await click('tmAssign')
  assert.equal(bridge.pushes.length,0)
  assert.match(select('.tm').textContent,/1 entry will become untagged/)
  assert.equal(action('tmApply').textContent,'Confirm deletion')
  await click('tmApply')
  assert.equal(bridge.pushes.length,1)
  assert.deepEqual(data().events,original.events.map((e,i)=>i<2?{...e,entryTags:i?'':'Keep'}:e))
  assert.deepEqual(data().tagCatalog,[{name:'Keep',area:'Social',parents:['Other']},original.tagCatalog[3]])
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
  await click('tmStart')
  await click('tmBulk')
  await click('tmShown')
  chooseBulkAction(select,'tmDeleteMode')
  await click('tmAssign')
  bridge.beforePush=d=>{d.events[0].entryTags='Changed'}
  await click('tmApply')
  assert.equal(data().events[0].entryTags,'Changed')
  assert.deepEqual(data().tagCatalog,original.tagCatalog)
})

for(const phone of [true,false])test('Learning in practice, linked actions and opt-in activity totals '+phone,async t=>{
  const {click,action,field,select,bridge,data}=await screen(t,phone)
  const text=()=>select('.ls-page').textContent
  await openDashboardTools(click)
  await click('legacyTool',['lsLearning'])
  for(const k of ['knowledge','studyTime','applied']){
    await click('lsPage',k)
    await click('lsSample',k)
    assert.match(text(),/Small Workshop|Reading · 3h|repeatable handoff/)
    await click('back')
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  assert.equal(bridge.reports,undefined)
  await click('lsPage','knowledge')
  await click('lsNew','knowledge')
  field('title','The next step')
  field('medium','Book')
  field('bookLink','https://example.org/books.html#book/test')
  await click('lsSave')
  assert.equal(bridge.pushes.length,0)
  const url='https://personal.homehomehooray.com/books.html#book/test-id'
  field('bookLink',url)
  field('reality','Review handoffs')
  await click('lsSave')
  const find=k=>Object.values(data().lifeStory).find(x=>x.kind===k)
  const idea=find('knowledge')
  await click('lsOpen',idea.id)
  await click('lsBook',url)
  assert.equal(bridge.opened,url)
  await click('lsApply',idea.id)
  field('title','Team checklist')
  field('actionTaken','Wrote the checklist')
  field('wisdomGained','A clear handoff matters')
  await click('lsSave')
  const applied=find('applied')
  assert.deepEqual([...applied.refs],['story:'+idea.id])
  await click('lsOpen',applied.id)
  assert.ok(action('lsOpen',idea.id))
  await openDashboardTools(click)
  await click('legacyTool',['lsLearning'])
  await click('lsPage','studyTime')
  bridge.joyActivities={status:200,value:{kind:'joyActivities',from:'2024-01-01',through:'2026-12-17',asOf:'2026-12-17T12:00:00-05:00',
    rows:[['2026-12-15','Read',3600000],['2026-12-15',null,7200000],['2026-12-01','Read',7200000],['2026-02-01','Read',3600000],['2026-12-17','Listen',3600000],['2026-12-17','Unchosen pottery activity',60000]]}}
  for(const activity of ['Read','Listen']){
    await click('lsJoyRead')
    await click('lsJoyPick',activity)
    field('subject','History')
    field('weekly','3')
    await click('lsSave')
  }
  const writes=bridge.pushes.length
  await click('lsJoyRead')
  assert.match(text(),/History · 2h 00m/)
  assert.match(text(),/Recorded · 1h 00m · Desired 3 h/)
  await click('lsJoyUnit','Monthly')
  assert.match(text(),/History · 4h 00m/)
  await click('lsJoyUnit','Yearly')
  assert.match(text(),/History · 5h 00m/)
  await click('lsJoyClear')
  assert.doesNotMatch(text(),/Connected|Unchosen pottery activity/)
  assert.equal(bridge.pushes.length,writes)
  assert.doesNotMatch(JSON.stringify(data()),/Unchosen pottery activity|joyActivities/)
})

for(const phone of [true,false])test('Lifelong learning histories, teaching, guided reviews and dashboard '+phone,async t=>{
  const {click,action,field,select,bridge,data,remote}=await screen(t,phone)
  const text=()=>select('.ls-page').textContent
  await remote(d=>{d.valuesLibrary={kindness:{id:'kindness',kind:'value',title:'Kindness',refs:[]}}})
  await openDashboardTools(click)
  await click('legacyTool',['lsLearning'])
  for(const k of ['belief','teaching','studyReview','mind']){
    await click('lsPage',k)
    await click('lsSample',k)
    assert.match(text(),/good teacher|pass on a routine|Learning to teach|night photography/)
    await click('back')
    await click('back')
  }
  assert.equal(bridge.pushes.length,0)
  assert.equal(bridge.reports,undefined)
  await click('lsPage','belief')
  await click('lsNew','belief')
  field('title','Listening')
  field('former','Offer solutions quickly')
  field('presentView','Ask first')
  await click('lsAdd','pv:kindness')
  await click('lsSave')
  const find=k=>Object.values(data().lifeStory).find(x=>x.kind===k)
  const belief=find('belief')
  await click('lsOpen',belief.id)
  assert.ok(action('pvDetail','kindness'))
  await click('lsEdit',belief.id)
  field('presentView','Listen patiently')
  await click('lsSave')
  assert.equal(find('belief').versions[0].presentView,'Ask first')
  await click('back')
  await click('back')
  await click('lsPage','teaching')
  await click('lsNew','teaching')
  field('title','Listening sessions')
  field('teachCategory','Marriage and family')
  field('expertise','Reflect what you heard')
  await click('lsAdd','story:'+belief.id)
  await click('lsSave')
  await click('lsFilter','teachCategory:Marriage and family')
  assert.match(text(),/Listening sessions/)
  for(const span of ['Monthly','Quarterly','Yearly']){
    await click('year')
    await click('guide',span)
    await click('shiftReview','-1')
    const key=action('lsStudyPeriod').dataset.value
    await click('lsStudyPeriod',key)
    await click('lsNew','studyReview')
    assert.equal(select('[name=span]').value,span)
    assert.equal(select('[name=anchor]').value,key.split(':')[1])
    await click('lsSave')
    assert.match(text(),/Answer at least one/)
    field('valuable','Listening')
    await click('lsSave')
    assert.ok(action('lsOpen'))
  }
  assert.equal(Object.values(data().lifeStory).filter(x=>x.kind==='studyReview').length,3)
  await click('dashboard')
  await click('legacyTool',['lsPage','mind'])
  assert.match(text(),/Listening sessions/)
  assert.doesNotMatch(text(),/Excluded/)
  assert.equal(bridge.reports,undefined)
  assert.ok(action('lsJoyRead'))
})

for(const phone of [true,false])test('Life Compass Home, ordinary days and distinct daily patterns '+phone,async t=>{
  const {click,select,action,remote,data,bridge}=await screen(t,phone)
  const today=balanceDate(0),prior=balanceDate(9)
  await remote(db=>{
    for(const [i,e] of db.events.entries()){
      e.date=i===2?prior:today
      e.people='Sam'
      e.entryTags='Walk'
    }
  })
  await click('dashboard')
  const before=copy(data())
  assert.equal(select('.lc-board, .fw-banner, [data-group=cards]'),null)
  assert.ok(action('lifeAssessment'))
  assert.equal(bridge.dailyLayout,undefined)
  assert.equal(bridge.pushes.length,0)
  assert.deepEqual(data(),before)
  await click('legacyTool',['fwOpen','fwHome:'+today])
  await click('fwOpen','fwPage:'+today)
  assert.match(select('.fw-page').textContent,/Sam/)
  assert.doesNotMatch(select('.fw-page').textContent,/Excluded/)
  assert.equal(bridge.reads,undefined)
  await click('bookmark','first')
  assert.equal(data().events[0].bookmarked,true)
  await click('fwOpen','fwOrdinary:'+today)
  assert.ok(action('fwOpen','fwPage:'+today))
  await click('fwOpen','fwPage:'+today)
  await click('fwOpen','fwPatterns:'+today)
  assert.match(select('.fw-page').textContent,/Sam · 2 days/)
  assert.ok(action('fwOpen','fwPage:'+prior))
  await click('fwSpan','7')
  assert.doesNotMatch(select('.fw-page').textContent,/Sam · 2 days/)
  assert.equal(data().events.length,4)
})

for(const phone of [true,false]){
  test('Simplified tabs, Review, Dashboard tools and Timeline utilities '+phone,async t=>{
    const {click,select,action,bridge,data}=await screen(t,phone)
    const root=select('#le-journal'), initial=copy(data())
    const actions=selector=>Array.from(root.querySelectorAll(selector),b=>b.dataset.do)
    assert.equal(root.dataset.view,'timeline')
    assert.deepEqual(Array.from(root.querySelectorAll('nav button'),n=>n.dataset.do),['today','dashboard','reviews','timeline'])
    assert.equal(select('details[data-group=tags], .le-tag-review'),null)
    await click('areas')
    assert.ok(action('dashboard'))
    await click('area',select('.le-area-name').dataset.value)
    assert.ok(action('haHome')&&action('dashboard'))
    await click('year')
    assert.equal(select('nav [data-do=year]'),null)
    assert.equal(select('.le-navtitle').textContent,'Yearly Review')
    assert.equal(action('guide','Yearly'),null)
    assert.equal(select('[data-group=yearDetails]'),null)
    for(const tool of ['compare','rhReview','reflect'])assert.equal(action(tool),null)
    assert.equal(select('.le-centers'),null)
    assert.equal(action('allTools'),null)
    assert.equal(action('balance'),null)
    await openDashboardTools(click)
    await click('legacyTool',['rhWeek'])
    assert.equal(action('wbEnergy'),null)
    for(const name of ['ttHome','wbWellbeing','wbMeaning']){
      await click(name)
      assert.equal(root.dataset.view,name)
      await click('back')
      assert.equal(root.dataset.view,'rhWeek')
    }
    await click('year')
    await click('guide','Weekly')
    assert.equal(select('[data-group=topics]'),null)
    assert.equal(action('rhReview').closest('details'),null)
    await click('guide','Monthly')
    assert.equal(select('[data-group=topics]').open,false)
    assert.equal(select('[data-group=questions]').open,false)
    assert.equal(action('begin','').closest('details'),null)
    assert.deepEqual(actions('[data-group=topics] button'),
      ['rhReview','lsStudyPeriod','lsJoyPeriod','lsPeriod','haPeriod','fiPeriod','xpTransform','pvPage','rcReview'])
    await click('rhReview')
    await click('back')
    assert.equal(select('[data-group=topics]').open,true)
    await click('dashboard')
    assert.equal(action('allTools'),null)
    for(const key of ['lifeAssessment','drHome'])assert.equal(action(key).closest('details'),null)
    assert.equal(select('.lc-board, .lc-disclosure, [data-group=previousPlanning], [data-group=moreTools]'),null)
    assert.doesNotMatch(select('#le-content').textContent,/Previous Planning Tools|Other Tools/)
    assert.equal(root.dataset.view,'dashboard')
    assert.equal(root.hasAttribute('data-child'),false)
    assert.equal(select('nav [aria-current=page]').dataset.do,'dashboard')
    assert.equal(select('.lc-directory [data-do=dashboard]'),null)
    assert.deepEqual(actions('.lc-plan-group > button'),['twelveWeekPlan','weeklyScore','vision','values','values','lifeAssessment','drHome'])
    const directory=()=>Array.from(root.querySelectorAll('.lc-tool'),b=>[b.dataset.do,b.dataset.value])
    const compass=directory()
    await click('reviews')
    assert.equal(select('nav [aria-current=page]').dataset.do,'reviews')
    assert.equal(root.hasAttribute('data-child'),false)
    assert.equal(select('.lc-cycle'),null)
    assert.deepEqual(Array.from(root.querySelectorAll('.lc-tool span'),el=>el.textContent),['Daily Review','Weekly Review','12-Week Review','Yearly Review'])
    const reviews=directory()
    assert.deepEqual(reviews,[['fwOpen','fwEvening:'+balanceDate(0)],['weeklyReview',''],['finalReview',''],['year','']])
    for(const [tab,tools] of [['reviews',reviews],['dashboard',compass]]){
      await click(tab)
      const nested={drHome:[['drNew','']]}
      for(const [name,value] of tools){
        await click(name,value)
        const view=name==='fwOpen'?'fwEvening':name==='pvEdit'?'pvEditor':name==='relationships'?'people':name
        assert.equal(root.dataset.view,view)
        if(value==='statement') assert.ok(action('goalEdit','vision'))
        for(const [child,ref] of value==='statement'?[]:nested[view]||[]){
          await click(child,ref)
          assert.equal(root.dataset.view,child==='drNew'?'drEditor':child)
          await click('back')
          assert.equal(root.dataset.view,view)
        }
        assert.ok(action('back'))
        await click('back')
        assert.equal(root.dataset.view,tab)
      }
      assert.equal(root.dataset.view,tab)
      assert.equal(select('nav [aria-current=page]').dataset.do,tab)
    }
    assert.equal(action('back'),null)
    assert.equal(bridge.reads,undefined)
    assert.equal(bridge.pushes.length,0)
    assert.deepEqual(data(),initial)
  })
  test('Dashboard with all cards hidden and Review with no visible entries remain usable '+phone,async t=>{
    const {click,select,action,remote,bridge,data}=await screen(t,phone)
    // A synced journal must retain its source events even when all are archived.
    await remote(db=>{for(const event of db.events)event.archived=true})
    const initial=copy(data())
    const w=select('#le-journal').ownerDocument.defaultView
    w.homeLayout=['daily','mind','joy','future','freedom','health','rhythm','values','people',
      'story','books','dreams','experiments','overview'].map(k=>'-'+k)
    await click('dashboard')
    assert.ok(action('lifeAssessment'))
    assert.equal(action('vision','statement').closest('details'),null)
    assert.equal(select('.lc-board, .fw-banner, [data-group=cards]'),null)
    assert.equal(action('fwHomeLayout','reset'),null)
    assert.equal(select('#le-content').querySelectorAll('.lc-tool').length,11)
    assert.ok(w.homeLayout.every(key=>key.startsWith('-')))
    await click('year')
    assert.equal(select('.lc-highlights, [data-group=alignment]'),null)
    assert.ok(action('compare'))
    assert.ok(action('reflect',balanceDate(0).slice(0,4)))
    await click('guide','Monthly')
    assert.equal(select('[data-group=recorded]'),null)
    assert.ok(action('begin',''))
    await click('back')
    assert.equal(select('#le-journal').dataset.view,'year')
    assert.equal(bridge.pushes.length,0)
    assert.deepEqual(data(),initial)
  })
  test('Reviews is the primary tab for Yearly Review '+phone,async t=>{
    const {click,select,action,bridge,data}=await screen(t,phone)
    const initial=copy(data()),root=select('#le-journal')
    const current=()=>Array.from(root.querySelectorAll('nav [aria-current=page]'),el=>el.dataset.do)
    assert.deepEqual(current(),['timeline'])
    assert.equal(select('nav [data-do=dashboard]').textContent,'Planning')
    await click('dashboard')
    assert.equal(root.dataset.view,'dashboard')
    assert.deepEqual(current(),['dashboard'])
    assert.equal(root.hasAttribute('data-child'),false)
    assert.equal(action('back'),null)
    assert.equal(select('#le-cover h1').textContent,'Planning')
    assert.equal(select('.lc-board, [data-group=progress]'),null)
    await click('twelveWeekPlan')
    assert.equal(root.dataset.view,'twelveWeekPlan')
    await click('back')
    assert.equal(root.dataset.view,'dashboard')
    assert.deepEqual(current(),['dashboard'])
    await click('year')
    assert.deepEqual(current(),['reviews'])
    assert.equal(select('[data-group=periods]'),null)
    assert.ok(select('#year-writing'))
    await click('back')
    assert.equal(root.dataset.view,'reviews')
    assert.equal(action('allTools'),null)
    await click('dashboard')
    assert.equal(select('[data-group=progress]'),null)
    assert.deepEqual(current(),['dashboard'])
    assert.equal(action('back'),null)
    assert.equal(bridge.reads,undefined)
    assert.equal(bridge.pushes.length,0)
    assert.deepEqual(data(),initial)
  })
  test('Today keeps Reminders without Follow-ups and alignment names the selected dates '+phone,async t=>{
    const {click,select,action,bridge,data}=await screen(t,phone)
    const before=copy(data()), today=balanceDate(0)
    await click('today')
    assert.equal(action('allTools'),null)
    assert.equal(action('follow'),null)
    assert.ok(select('#lc-reminders'))
    assert.ok(select('.td-page [data-do=fwOpen]'))
    assert.equal(select('.td-journal'),null)
    assert.equal(select('#le-journal').dataset.view,'today')
    await click('legacyTool',['fwOpen','fwAlign:'+today])
    const label=(view,day)=>action('fwOpen',view+':'+day).textContent
    assert.equal(label('fwEvening',today),'Reflect on today')
    assert.equal(label('fwDay',balanceDate(-1)),'Plan tomorrow')
    const choose=async d=>{
      changeControl(select('#fw-date'),d)
      await new Promise(resolve=>setImmediate(resolve))
      assert.equal(select('#fw-date').value,d)
    }
    await choose('2024-12-31')
    assert.equal(label('fwEvening','2024-12-31'),'Reflect on December 31, 2024')
    assert.equal(label('fwDay','2025-01-01'),'Plan for January 1, 2025')
    await click('fwOpen','fwEvening:2024-12-31')
    assert.equal(select('#fw-date').value,'2024-12-31')
    await click('back')
    await click('fwOpen','fwDay:2025-01-01')
    assert.equal(select('#fw-date').value,'2025-01-01')
    assert.match(select('#fw-form').textContent,/What matters most on January 1, 2025/)
    await click('back')
    await choose('2024-02-28')
    assert.equal(label('fwDay','2024-02-29'),'Plan for February 29, 2024')
    await choose(balanceDate(-1))
    assert.doesNotMatch(select('.fw-page').textContent,/Reflect on today|Plan tomorrow/)
    await click('fwDate',today)
    assert.equal(label('fwEvening',today),'Reflect on today')
    assert.equal(bridge.pushes.length,0)
    assert.deepEqual(data(),before)
  })
  test('Legacy intentions retain drafts, explicit saves and reversible results '+phone,async t=>{
    const {click,select,action,bridge,data}=await screen(t,phone)
    const date=balanceDate(0)
    const visibleInputs=selector=>Array.from(select('#fw-form').querySelectorAll(selector)).filter(x=>!x.closest('details:not([open])')).map(x=>x.name)
    const enter=(name,value)=>{
      const el=select('[name='+name+']')
      el.value=value
      el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
    }
    await click('today')
    assert.ok(select('.td-page'))
    assert.equal(select('#le-content [data-do=dashboard]'),null)
    assert.equal(select('.lc-board'),null)
    assert.equal(bridge.reads,undefined)
    await click('legacyTool',['fwOpen','fwDay:'+date])
    assert.deepEqual(visibleInputs('input[name^=title],textarea'),['title0','title1','title2'])
    enter('title0','Walk after lunch')
    assert.doesNotMatch(select('.fw-page').textContent,/More morning questions|How do I want to show up today/)
    // Simulate a response carried over from a legacy draft.
    enter('answer2','Call Sam')
    await click('back')
    await click('legacyTool',['fwOpen','fwDay:'+date])
    assert.equal(select('[name=answer2]').type,'hidden')
    assert.equal(select('[name=answer2]').value,'Call Sam')
    await click('fwSave')
    assert.equal(select('#le-journal').dataset.view,'today')
    await openOldResults(click)
    await setOldResult(click,select,'Completed')
    assert.equal(data().focus['day:'+date].items[0].status,'Completed')
    assert.equal(select('#fw-item-0 [name=status]').value,'Completed')
    await setOldResult(click,select,'Unfinished')
    await click('back')
    await click('legacyTool',['fwOpen','fwEvening:'+date])
    assert.doesNotMatch(select('.fw-page').textContent,/My morning & evening summary|Update follow-through|Compare plans, time & reflection/)
    assert.doesNotMatch(select('#fw-form').textContent,/Your reflection will link|Answers save automatically|Back/)
    assert.deepEqual(visibleInputs('textarea'),['answer0','answer1','answer5'])
    for(const [name,icon] of [['answer0','🌟'],['answer1','⛰️'],['answer5','🌱']]){
      const caption=select('[name='+name+']').previousElementSibling
      assert.equal(caption.querySelector('[aria-hidden]').textContent,icon)
      assert.ok(caption.querySelector('.le-review-prompt'))
    }
    assert.deepEqual(Array.from(select('#fw-form').querySelectorAll('textarea'),el=>el.name),
      [0,1,5].map(i=>'answer'+i))
    enter('answer0','Our walk')
    enter('answer1','Leave time to talk')
    assert.equal(select('[name=area]'),null)
    assert.equal(select('[name=entryTags]'),null)
    assert.doesNotMatch(select('#fw-form').textContent,/Save to journal/)
    await new Promise(resolve=>setTimeout(resolve,1000))
    assert.match(select('#fw-draft').textContent,/Saved to journal/)
    assert.match(data().events.find(e=>e.focusDate===date).notes,/Our walk/)
    enter('answer0','Our walk together')
    await click('back')
    assert.equal(select('#le-journal').dataset.view,'today')
    const saved=data().events.filter(e=>e.focusDate===date)
    assert.equal(saved.length,1)
    assert.equal(saved[0].entryTags,'Daily Review')
    assert.equal(saved[0].area,'Life Vision')
    assert.equal(saved[0].notes.includes('Leave time to talk'),true)
    assert.match(saved[0].notes,/Our walk together/)
    await click('legacyTool',['fwOpen','fwEvening:'+date])
    assert.ok(action('read',saved[0].id))
  })
}

for(const phone of [false,true])test('Business independence links privately without retyping operational plans '+phone,async t=>{
  const {select,click,field,action,bridge,data,remote}=await screen(t,phone)
  const text=()=>select('main').textContent
  await remote(db=>{
    db.lifeStory={role:{kind:'independence',id:'role',title:'Team coverage',hours:'17.25',date:'2024-04-01',refs:[],delegate:'Share the approvals'}}
  })
  const before=copy(data())
  await openDashboardTools(click)
  await click('legacyTool',['lsFuture'])
  await click('lsFuturePage','independence')
  assert.match(text(),/In Business and On Business/)
  await click('lsOpen','role')
  await click('fiOwnerFrom','role')
  assert.match(text(),/Before you begin/)
  bridge.deny=true
  await click('fiBegin','owner')
  assert.equal(select('#fi-fields'),null)
  assert.deepEqual(data(),before)
  bridge.deny=false
  await click('fiBegin','owner')
  assert.equal(select('[name=target]').value,'17.25')
  assert.equal(select('[name=title]').value,'Team coverage')
  assert.equal(select('[name=independence]').value,'role')
  assert.equal(select('[name=delegate]').value,'')
  assert.equal(select('[name=delegate]').closest('details').open,false)
  field('hours','42')
  field('pay','123456')
  field('residual','98765')
  field('next','Private financial step')
  await click('fiSave')
  const saved=Object.values(data().financialPlans)[0]
  assert.equal(saved.independence,'role')
  assert.equal(saved.target,1725)
  assert.equal(saved.pay,12345600)
  assert.doesNotMatch(JSON.stringify(saved),/Share the approvals/)
  assert.deepEqual(data().lifeStory,before.lifeStory)
  assert.deepEqual(data().events,before.events)
  assert.match(text(),/mapped to Work/)
  assert.doesNotMatch(text(),/123,456|Private financial step/)
  await remote(db=>{db.lifeStory.role.hours='10'})
  await click('fiReveal')
  assert.match(text(),/17.25 h/)
  assert.ok(action('lsOpen','role'))
  await click('fiCopy',saved.id)
  assert.equal(select('[name=next]').value,'Private financial step')
  assert.equal(select('[name=next]').closest('details').open,true)
  await click('fiUseRole')
  assert.equal(select('[name=target]').value,'17.25')
  field('target','')
  await click('fiUseRole')
  assert.equal(select('[name=target]').value,'10')
  assert.equal(select('[name=pay]').value,'123456')
  await click('fiDiscard')
  await click('fiDiscard')
  await click('fiReveal')
  await click('lsOpen','role')
  assert.match(text(),/Share the approvals/)
  assert.doesNotMatch(text(),/123,456|Private financial step/)
  await click('back')
  assert.doesNotMatch(text(),/123,456|Private financial step/)
  assert.equal(Object.keys(data().financialPlans).length,1)
  assert.equal(bridge.reads,undefined)
  assert.equal(bridge.reports,undefined)
})

for(const phone of [true,false])test('Reuse a single visible memory across an outing, shared experience and joy plan '+phone,async t=>{
  const {select,click,remote,data,bridge,action}=await screen(t,phone)
  const dream='dream-'+'a'.repeat(32), shared='relationship-'+'b'.repeat(32), joy='story-'+'c'.repeat(32)
  const date='2024-04-10', person='Test person'
  await remote(db=>{
    db.events[3].date=date
    db.events.push({id:'archived',date,title:'Old',area:'Health',people:person,archived:true})
    db.dreams={[dream]:{id:dream,title:'Day outdoors',category:'Travel',stage:'Experienced',first:date,experienced:date,
      updated:date,refs:['p:'+person,'shared:'+shared],history:[{date,stage:'Experienced',note:''}]}}
    db.relationships={[shared]:{id:shared,kind:'shared',person,date:'2024-04-11',title:'Our trip',stage:'Completed',refs:[],history:[]}}
    db.lifeStory={[joy]:{id:joy,kind:'joyPlan',date:'2024-04-12',title:'Finally went!',outcome:'Completed',refs:['shared:'+shared]}}
  })
  const events=copy(data().events)
  await openDashboardTools(click)
  await click('drHome')
  await click('legacyTool',['drDetail',dream])
  assert.ok(action('rcNotice',shared))
  assert.equal(action('drReuse',dream+':hidden'),null)
  assert.equal(action('drReuse',dream+':archived'),null)
  assert.equal(bridge.pushes.length,0)
  await click('drReuse',dream+':first')
  assert.ok(data().dreams[dream].refs.includes('m:first'))
  assert.equal(action('drPreview'),null)
  assert.equal(select('main').querySelectorAll('[data-do=read][data-value=first]').length,1)
  await click('rcNotice',shared)
  assert.ok(action('drDetail',dream))
  await click('rcReuse',shared+':first')
  assert.equal(data().relationships[shared].memory,'first')
  assert.equal(data().relationships[shared].history.length,1)
  assert.equal(action('rcMemory'),null)
  await openDashboardTools(click)
  await click('legacyTool',['lsJoy'])
  await click('lsJoyPage','joyPlan')
  await click('lsOpen',joy)
  await click('lsChooseMemory',joy)
  assert.equal(select('#ls-type').value,'entries')
  assert.ok(action('lsAdd','entry:first'))
  assert.equal(action('lsAdd','entry:hidden'),null)
  await click('back')
  await click('lsReuse',joy+':first')
  assert.ok(data().lifeStory[joy].refs.includes('entry:first'))
  assert.ok(action('read','first'))
  assert.equal(action('lsPreview'),null)
  assert.deepEqual(data().events,events)
  await remote(db=>{db.events[0].archived=true})
  assert.equal(action('read','first'),null)
  assert.equal(action('lsPreview'),null)
})

for(const phone of [true,false]){
  test('Today reorders saved intentions and unsaved edits '+phone,async t=>{
    const {click,select,field,data}=await screen(t,phone)
    const items=()=>copy(data().focus['day:'+balanceDate(0)].items)
    await click('today')
    for(let i=0;i<3;i++)field('title'+i,'Task '+i)
    const input=select('[name=title0]')
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
    assert.equal(select('#fw-draft').textContent,'Saving…')
    await new Promise(resolve=>setTimeout(resolve,1100))
    assert.equal(select('#fw-draft').textContent,'✓ All changes saved')
    const original=items()
    assert.equal(select('.td-count').textContent,'0 of 3 complete')
    const slots=[...select('.td-slots').querySelectorAll('.fw-slot')]
    slots.forEach((slot,i)=>slot.getBoundingClientRect=()=>({left:0,right:300,top:i*55,bottom:i*55+55}))
    const grip=slots[0].querySelector('summary')
    grip.setPointerCapture=()=>{}
    grip.onpointerdown({button:0,isPrimary:true,pointerId:1})
    grip.onpointermove({pointerId:1,clientX:280,clientY:130})
    assert.ok(slots[2].classList.contains('td-target'))
    grip.onpointerup({pointerId:1})
    await new Promise(resolve=>setTimeout(resolve,20))
    const titles=()=>[0,1,2].map(i=>select('[name=title'+i+']').value)
    assert.deepEqual(titles(),['Task 1','Task 2','Task 0'])
    await click('fwMove','1:2')
    await click('fwMove','0:1')
    assert.deepEqual(titles(),['Task 0','Task 1','Task 2'])
    field('title2','Edited')
    await click('fwMove','2:1')
    await click('fwMove','1:0')
    assert.equal(select('[name=title0]').value,'Edited')
    for(let i=0;i<3;i++)assert.equal(select('[name=title'+i+']').closest('label').querySelector('em').textContent,String(i+1))
    assert.deepEqual(items(),original)
    await click('fwMove','1:2')
    await click('today')
    assert.equal(select('[name=title2]').value,'Task 0')
    await click('today')
    assert.deepEqual(items(),[{...original[2],title:'Edited'},original[1],original[0]])
    assert.equal(select('[name=title0]').value,'Edited')
  })
  test('Today shows three editable intentions and saves in place '+phone,async t=>{
    const {click,select,field,data}=await screen(t,phone)
    await click('today')
    for(let i=0;i<3;i++){
      const el=select('.td-page [name=title'+i+']')
      assert.equal(el.closest('details,[hidden]'),null)
      field('title'+i,'Walk '+i)
    }
    const input=select('[name=title0]')
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
    assert.equal(select('#fw-draft').textContent,'Saving…')
    await new Promise(resolve=>setTimeout(resolve,1100))
    assert.equal(select('#fw-draft').textContent,'✓ All changes saved')
    assert.equal(select('.td-page [name=title2]').value,'Walk 2')
    assert.deepEqual(copy(data().focus['day:'+balanceDate(0)].items.map(x=>x.title)),['Walk 0','Walk 1','Walk 2'])
  })
  test('Today retries a failed intention save '+phone,async t=>{
    const {click,select,bridge,data}=await screen(t,phone)
    await click('today')
    assert.ok(select('#fw-retry').hidden)
    assert.ok(select('#fw-form .le-go').textContent.includes('Daily Review'))
    const input=select('[name=title0]')
    bridge.failWrite=true
    input.value='Walk'
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
    await new Promise(resolve=>setTimeout(resolve,1100))
    assert.equal(select('#fw-draft').textContent,'Save failed')
    assert.equal(select('#fw-retry').hidden,false)
    const restored=await screen(t,phone,copy(bridge.drafts))
    await restored.click('today')
    await new Promise(resolve=>setTimeout(resolve,1100))
    assert.equal(restored.data().focus['day:'+balanceDate(0)].items[0].title,'Walk')
    bridge.failWrite=false
    await click('fwSave')
    assert.equal(data().focus['day:'+balanceDate(0)].items[0].title,'Walk')
    assert.equal(select('#fw-draft').textContent,'✓ All changes saved')
  })
  test('Three daily intentions appear immediately '+phone,async t=>{
    const {click,select}=await screen(t,phone)
    await click('today')
    await click('legacyTool',['fwOpen','fwDay:'+balanceDate(0)])
    for(const i of [0,1,2]){
      const input=select('[name=title'+i+']')
      assert.equal(input.value,'')
      assert.equal(input.closest('details,[hidden]'),null)
    }
  })
  test('Daily reflections display a current plan once and preserve its original version '+phone,async t=>{
    const {click,select,field,data,remote}=await screen(t,phone,lessonDraft())
    const day=balanceDate(0),id='daily-'+day,slot='day:'+day
    await click('today')
    await click('legacyTool',['fwOpen','fwDay:'+day])
    field('title0','Afternoon walk')
    assert.equal(select('[name=title0]').closest('label').querySelector('em').textContent,'What matters most today?')
    assert.equal(select('[name=answer0]').type,'hidden')
    field('answer0','Be present\nListen closely')
    await click('fwSave')
    await click('legacyTool',['fwOpen','fwEvening:'+day])
    field('answer1','Soft rain')
    field('answer4','Leave time for a walk')
    editReflection(select)
    await click('back')
    const raw=copy(data().events.find(x=>x.id===id))
    assert.equal(raw.entryTags,'Daily Review')
    assert.deepEqual(raw.areas,['Life Vision'])
    assert.match(raw.notes,/Soft rain/)
    assert.doesNotMatch(raw.notes,/Afternoon walk|Be present|Leave time for a walk/)
    await openOldResults(click)
    await setOldResult(click,select,'Completed')
    await click('back')
    await click('legacyTool',['fwOpen','fwPage:'+day])
    for(const view of ['fwPage','fwAlign']){
      if(view==='fwAlign'){
        await click('fwOpen',view+':'+day)
        assert.equal(select('[data-value="fwEvening:'+day+'"]').textContent,'Review saved entry')
      }
      const text=select('.fw-page').textContent
      assert.equal(select('.fw-page .le-review-question em').textContent,'How do I want to show up today?')
      assert.match(text,/•Listen closely/)
      assert.match(text,/Completed/)
      assert.doesNotMatch(text,/Unfinished/)
      for(const term of ['Afternoon walk','Be present','Leave time for a walk'])assert.equal(text.split(term).length,2)
    }
    await click('read',id)
    assert.match(select('.le-detail details.pg-fold').textContent,/Afternoon walk · Unfinished/)
    assert.equal(displayedDetail(select).split('Leave time for a walk').length,2)
    assert.deepEqual(data().events.find(x=>x.id===id),raw)
    await remote(db=>{db.focus[slot].history[0].items[0].title='Different branch'})
    // Reopen to read the new snapshot without replacing an active editor.
    await click('today')
    await click('legacyTool',['fwOpen','fwEvening:'+day])
    await click('read', id)
    assert.match(select('.le-detail').textContent,/plan from the time of this reflection is unavailable/)
    assert.doesNotMatch(select('.le-detail').textContent,/Different branch/)
  })
  test('Daily lesson-only edits and pre-upgrade snapshots keep the original journal readable '+phone,async t=>{
    const {click,select,field,data,remote,bridge}=await screen(t,phone,lessonDraft())
    const day=balanceDate(0),id='daily-'+day
    await click('today')
    await click('legacyTool',['fwOpen','fwEvening:'+day])
    field('answer4','Make time')
    editReflection(select)
    await click('back')
    await click('legacyTool',['fwOpen','fwEvening:'+day])
    await click('read',id)
    assert.equal(displayedDetail(select).split('Make time').length,2)
    assert.ok(select('.le-detail #le-editor'))
    assert.equal(select('[name=notes]').value,'')
    assert.equal(select('[name=lesson]').value,'Make time')
    assert.ok(select('[name=lesson]').closest('details').open)
    field('lesson','Take the long way')
    const lesson = select('[name=lesson]')
    lesson.dispatchEvent(new lesson.ownerDocument.defaultView.Event('input', { bubbles: true }))
    await click('save')
    assert.equal(data().events.find(x => x.id === id).lesson, 'Take the long way')
    await click('today')
    await click('legacyTool',['fwOpen','fwEvening:'+day])
    await click('read', id)
    assert.equal(displayedDetail(select).split('Take the long way').length,2)
    assert.doesNotMatch(select('.le-detail').textContent,/Make time/)
    const legacy='Family walk · Unfinished\n\nWhat did I learn?\nTake the long way\n\nWhat made me happy?\nSunset'
    await remote(db=>{
      const saved=db.events.find(x=>x.id===id)
      delete saved.focusPlanRef
      saved.notes=legacy
    })
    const writes=bridge.pushes.length
    await click('today')
    await click('legacyTool',['fwOpen','fwEvening:'+day])
    await click('read', id)
    assert.match(select('.le-detail details.pg-fold').textContent,/Family walk · Unfinished/)
    assert.equal(displayedDetail(select).split('Take the long way').length,2)
    assert.match(select('.le-detail').textContent,/Sunset/)
    await click('fwOpen','fwAlign:'+day)
    assert.doesNotMatch(select('.fw-page').textContent,/Unfinished/)
    assert.equal(select('.fw-page').textContent.split('Take the long way').length,2)
    assert.equal(data().events.find(x=>x.id===id).notes,legacy)
    assert.equal(bridge.pushes.length,writes)
    await remote(db=>{db.events.find(x=>x.id===id).notes=legacy.replace('long way','long way home')})
    assert.match(select('.fw-page').textContent,/long way home/)
  })
}

for (const phone of [true,false]) test('Journal card shows clickable area and full tag paths '+phone, async t=>{
  const {remote,select,data}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{entryType:'journal',areasFromTags:true,entryTags:'Coaching, Workshop, Run'})
    d.tagCatalog=[{name:'Coaching',area:'Career'},{name:'Workshop',area:'Career',parents:['Coaching']},
      {name:'Run',area:'Health',parents:['Trail','Sport']},{name:'Trail',area:'Health',parents:['Outside']}]
  })
  const card=select('.le-story [data-do="read"][data-value="first"]').closest('.le-story')
  for (const trail of card.querySelectorAll('.le-trail')) {
    const area = trail.querySelector('[data-do="area"]')
    assert.ok(area.style.getPropertyValue('--dot'))
    assert.ok(area.style.getPropertyValue('--area-ink'))
    assert.equal(trail.style.cssText, area.style.cssText)
  }
  assert.deepEqual([...card.querySelectorAll('.le-trail')].map(el=>el.textContent),
    ['Health›#Outside›#Trail›#Run','Health›#Sport›#Run','Career›#Coaching›#Workshop'])
  assert.equal(card.querySelectorAll('[data-do="entryTag"][data-value="Coaching"]').length,1)
  assert.equal(data().events[0].entryTags,'Coaching, Workshop, Run')
})

for(const phone of [true,false])test('Follow-ups stay hidden without changing original records '+phone,async t=>{
  const {remote,select,click,data,action,bridge}=await screen(t,phone)
  await remote(db=>{
    const date=balanceDate(0),id='dream-'+'a'.repeat(32)
    Object.assign(db.events[0],{title:'Garden walk',action:'Call Sam',decision:true,reviewDate:date})
    db.events[3].action='Hidden next step'
    db.goals={'goal-a':{title:'Visit the coast',area:'Health',status:'Active',changed:date,history:[],linkedIds:['first'],
      steps:'Check dates\nFinished step',completedSteps:[{text:'Finished step',date}],milestoneDates:[{text:'Check dates',date}]}}
    db.commitments={'plan-a':{plan:{title:'Take an evening walk',purpose:'',start:date,end:'',target:1,status:'Active',frequency:'Daily',linkedIds:['first']}}}
    db.dreams={[id]:{id,title:'Lakeside trip',stage:'Planning',category:'Travel',first:date,updated:date,history:[{date,stage:'Planning',note:''}],
      refs:['m:first','plan:plan-a','g:goal-a','shared:shared'],checklist:[{text:'Book a cabin',kind:'Travel',done:false,ref:'plan:plan-a'}]}}
    db.relationships={shared:{id:'shared',kind:'shared',person:'Test person',title:'Outing',date,stage:'Planned',
      refs:['plan:plan-a','goal:goal-a'],memory:'first',history:[]},
      stay:{id:'stay',kind:'stay',person:'Test person',date,promise:'Invite for lunch',reminder:date,done:false,refs:[],history:[]}}
  })
  const original=copy(data())
  await click('today')
  assert.equal(action('follow'),null)
  assert.equal(select('.lc-follow'),null)
  assert.deepEqual(data(),original)
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [false,true]) test('Memory search keeps the included tag while excluding several people '+phone,async t=>{
  const {click,select,action,remote,bridge}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{entryTags:'Humor',people:'Lee, Ann'})
    Object.assign(d.events[2],{entryTags:'Humor',people:'Anna'})
    Object.assign(d.events[3],{entryTags:'Humor',people:'Annie'})
  })
  const results=()=>Array.from(select('#le-found').querySelectorAll('[data-do=read]'),b=>b.dataset.value)
  await click('search')
  await click('searchScope','Tag')
  await click('searchExact','Humor')
  await click('searchScope','Person')
  await click('searchMode','exclude')
  const q=select('#le-query')
  q.value='ann'
  q.dispatchEvent(new q.ownerDocument.defaultView.Event('input',{bubbles:true}))
  assert.deepEqual(results(),[])
  assert.ok(!action('searchExact','Annie'))
  await click('searchExact','Ann')
  assert.equal(select('#le-query').value,'')
  assert.deepEqual(results(),['older'])
  await click('searchExact','Anna')
  assert.deepEqual(results(),[])
  await click('removeExclusion','0')
  assert.deepEqual(results(),['first'])
  await click('searchMode','include')
  await click('removeFilter','Tag')
  assert.deepEqual(results(),['first','sheet-import-3'])
  await click('searchMode','exclude')
  await click('searchExact','Lee')
  await click('clearFilters')
  assert.equal(action('searchMode','include').getAttribute('aria-pressed'),'true')
  assert.deepEqual(results(),['first','older','sheet-import-3'])
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [false,true]) test('Exclusions check every tag branch on a matching memory '+phone,async t=>{
  const {click,action,remote}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Run',area:'Health'},{name:'Friends',area:'Social',parents:['People']},{name:'People',area:'Social'}]
    Object.assign(d.events[0],{entryType:'journal',areasFromTags:true,entryTags:'Run, Friends'})
    Object.assign(d.events[1],{entryType:'journal',areasFromTags:true,entryTags:'Run'})
  })
  await click('search')
  await click('searchScope','Life Areas')
  await click('searchExact','Health')
  await click('searchScope','Tag')
  await click('searchExact','Run')
  await click('searchMode','exclude')
  for (const [scope,value] of [['Tag','Friends'],['Tag','People'],['Life Areas','Social']]) {
    await click('searchScope',scope)
    await click('searchExact',value)
    assert.ok(!action('read','first'))
    assert.ok(action('read','sheet-import-3'))
    await click('removeExclusion','0')
    assert.ok(action('read','first'))
    assert.ok(!action('read','older'))
  }
})

for (const phone of [false,true]) test('Parent Tag and Life Areas combine in memory search '+phone,async t=>{
  const {click,action,remote}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Walk',parents:['运动'],area:'Character'},{name:'运动',parents:['Activity'],area:'Health'},{name:'Activity',area:'Character'}]
    Object.assign(d.events[0],{entryType:'journal',areasFromTags:true,entryTags:'Walk'})
    Object.assign(d.events[2],{entryTags:'Activity'})
  })
  await click('search')
  assert.ok(action('searchScope','Content'))
  assert.ok(!action('searchScope','Parent Tag'))
  assert.ok(!action('searchScope','Memory'))
  assert.ok(!action('searchScope','Topic'))
  await click('searchScope','Content')
  await click('searchScope','Tag')
  assert.ok(action('searchExact','运动'))
  assert.ok(action('searchExact','Walk'))
  await click('searchExact','Activity')
  assert.ok(action('read','older'))
  await click('searchScope','Life Areas')
  assert.ok(!action('searchExact','Health'))
  assert.ok(!action('searchExact','Social'))
  await click('searchExact','Character')
  assert.ok(action('read','older'))
  await click('removeFilter','Tag')
  assert.ok(!action('read','older'))
  await click('searchScope','Tag')
  assert.ok(action('searchExact','运动'))
  assert.ok(action('searchExact','Activity'))
  await click('searchExact','Activity')
  assert.ok(action('read','first'))
  assert.ok(action('read','older'))
  await click('clearFilters')
  assert.ok(action('read','older'))
})

for (const phone of [false,true]) test('Tag suggestions respect area and ancestry on mixed memories '+phone,async t=>{
  const {click,select,remote}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Run',area:'Health',parents:['Sport']},{name:'Sport',area:'Health',parents:['Fitness']},
      {name:'Fitness',area:'Health'},{name:'Friends',area:'Social'},{name:'Sleep',area:'Health'}]
    Object.assign(d.events[0],{entryType:'journal',areasFromTags:true,entryTags:'Run, Friends, Sleep'})
  })
  const choices=()=>Array.from(select('#le-suggestions').querySelectorAll('button'),b=>b.textContent).sort()
  await click('search')
  await click('searchScope','Life Areas')
  await click('searchExact','Health')
  await click('searchScope','Tag')
  const branch=select('#le-suggestions > ul > li > ul > li > ul > li')
  assert.equal(branch.textContent,'Run')
  assert.equal(branch.parentElement.parentElement.firstElementChild.textContent,'Sport')
  assert.equal(branch.closest('#le-suggestions > ul > li').firstElementChild.textContent,'Fitness')
  assert.deepEqual(choices(),['Fitness','Run','Sleep','Sport'])
  await click('searchExact','Fitness')
  assert.deepEqual(choices(),['Run','Sleep','Sport'])
  const q=select('#le-query')
  q.value='Friends'
  q.dispatchEvent(new q.ownerDocument.defaultView.Event('input',{bubbles:true}))
  assert.equal(select('#le-found [data-do="read"]'),null)
})

for (const phone of [false,true]) test('Parent filter follows the parent life area '+phone,async t=>{
  const {remote,click,select}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Solo',area:'Career'},{name:'Work',area:'Career'},{name:'Friends',area:'Social'},{name:'Other',area:''},
      {name:'Child',area:'Career',parents:['Work','Friends','Other']}]
  })
  await click('areas')
  await click('tagManager')
  await click('tmStart')
  await click('tmBulk')
  const set=(id,value)=>{
    const el=select('#tm-'+id+'-filter')
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  const parents=()=>Array.from(select('#tm-parent-filter').options,o=>o.textContent).slice(2)
  assert.deepEqual(parents(),['#Friends','#Other','#Work'])
  set('parent','p:work')
  set('area','Career')
  assert.deepEqual(parents(),['#Work'])
  assert.equal(select('#tm-parent-filter').value,'p:work')
  assert.equal(select('.tm-item[data-value="Child"]').hidden,false)
  set('parent','none')
  assert.equal(select('.tm-item[data-value="Work"]').hidden,true)
  assert.equal(select('.tm-item[data-value="Child"]').hidden,true)
  assert.equal(select('.tm-item[data-value="Solo"]').hidden,false)
  set('parent','p:work')
  set('area','Social')
  assert.deepEqual(parents(),['#Friends'])
  assert.equal(select('#tm-parent-filter').value,'')
  assert.equal(select('.tm-item[data-value="Friends"]').hidden,false)
  set('area','')
  assert.deepEqual(parents(),['#Other'])
  set('area','*')
  assert.deepEqual(parents(),['#Friends','#Other','#Work'])
})

for (const phone of [false,true]) test('Shared child appears under both parents and limits areas on mixed memories '+phone,async t=>{
  const choices=()=>Array.from(select('#le-suggestions').children,b=>b.textContent)
  const {click,select,remote,action}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Run',area:'Health',parents:['Sport','Outside']},{name:'Sport',area:'Health',parents:['Fitness']},
      {name:'Fitness',area:'Health'},{name:'Outside',area:'Health'},{name:'Friends',area:'Social',parents:['People']},
      {name:'People',area:'Social'},{name:'Solo',area:'Social'}]
    Object.assign(d.events[0],{entryType:'journal',areasFromTags:true,entryTags:'Run, Friends, Solo'})
  })
  await click('search')
  await click('searchScope','Tag')
  const paths=select('#le-suggestions').querySelectorAll('button[data-value="Run"]')
  assert.equal(paths.length,2)
  await click('searchExact','Run')
  await click('searchScope','Life Areas')
  assert.deepEqual(choices(),['Health'])
  await click('searchExact','Health')
  assert.ok(action('read','first'))
  await click('clearFilters')
  await click('searchScope','Tag')
  await click('searchExact','Solo')
  await click('searchScope','Life Areas')
  assert.deepEqual(choices(),['Social'])
})

for (const phone of [true,false]) test('Life Areas search uses sidebar order, colors and icons '+phone, async t => {
  const {remote,select,click} = await screen(t,phone)
  await remote(d => Object.assign(d.events[0], {area:'Life Vision', areas:lifeAreaOrder.slice().reverse()}))
  await click('search')
  await click('searchScope','Life Areas')
  const buttons = Array.from(select('#le-suggestions').children)
  assert.deepEqual(buttons.map(b => b.textContent),lifeAreaOrder)
  assert.ok(buttons.every(b => b.matches('.le-tag[data-do="searchExact"]') && b.style.getPropertyValue('--dot')))
  assert.equal(new Set(buttons.map(b => b.style.getPropertyValue('--dot'))).size,12)
  assert.equal(new Set(buttons.map(b => b.querySelector('svg').innerHTML)).size,12)
  await click('searchExact','Health')
})

for (const phone of [true,false]) test('linked life areas follow journal tags '+phone, async t => {
  const {remote,click,select,field,data} = await screen(t,phone)
  await remote(d => { d.tagCatalog = ['Learning by Doing','Reading'].map(name => ({name,area:'Intellectual'})) })
  await click('compose')
  field('title','Practice')
  field('notes','Try a lesson')
  await click('save')
  const badges = () => select('#le-tag-tags').textContent
  chooseSavedTag(select,'Learning by Doing','learn')
  assert.match(select('#le-tag-tags').textContent,/Intellectual › Learning by Doing/)
  const trails = () => [...select('.page-summary').querySelectorAll('.le-trail')].map(el => el.textContent)
  assert.deepEqual(trails(),['Intellectual›#Learning by Doing'])
  assert.equal(select('.le-error').textContent,'')
  chooseSavedTag(select,'Reading','read')
  assert.deepEqual(trails(),['Intellectual›#Learning by Doing','Intellectual›#Reading'])
  assert.equal(select('#le-choices, [data-page=areas], [data-summary=areas]'),null)
  select('#le-tag-tags button[aria-label="Remove Reading"]').click()
  assert.match(badges(),/Intellectual/)
  assert.deepEqual(trails(),['Intellectual›#Learning by Doing'])
  select('#le-tag-tags button').click()
  assert.doesNotMatch(badges(),/Intellectual/)
  assert.deepEqual(trails(),[])
  chooseSavedTag(select,'Learning by Doing','learn')
  await click('save')
  assert.equal(data().events.at(-1).entryTags,'Learning by Doing')
  assert.equal(data().events.at(-1).area,'Intellectual')
})

for (const phone of [true,false]) test('linked life areas after saving and reopening '+phone, async t => {
  const {remote,click,select,field,data,action} = await screen(t,phone)
  await remote(d => { d.tagCatalog = [
    {name:'Learning by Doing',area:'Intellectual'}, {name:'Reading',area:'Intellectual'},
    {name:'Walking',area:'Health'}, {name:'Other',area:''}
  ] })
  await click('compose')
  field('title','Practice')
  field('notes','Try a lesson')
  const add = name => chooseSavedTag(select,name,name)
  const remove = name => select('#le-tag-tags button[aria-label="Remove '+name+'"]').click()
  const badges = () => select('#le-tag-tags').textContent
  add('Learning by Doing')
  add('Reading')
  add('Other')
  await click('save')
  const id = data().events.at(-1).id
  const saved = () => data().events.find(x => x.id === id)
  const reopen = async () => {
    if (!select('.le-detail #le-editor')) await click('read',id)
    assert.ok(select('.le-detail #le-editor'))

  }
  assert.equal(saved().areasFromTags,true)
  await reopen()
  remove('Learning by Doing')
  assert.match(badges(),/Intellectual/)
  await click('save')
  await reopen()
  remove('Reading')
  assert.doesNotMatch(badges(),/Intellectual/)
  await click('save')
  assert.match(select('.le-error').textContent,/life area/)
  add('Walking')
  await click('save')
  assert.deepEqual(saved().areas,['Health'])
  await reopen()
  add('Reading')
  await click('save')
  assert.equal(saved().areasFromTags,true)
  assert.deepEqual(saved().areas,['Health','Intellectual'])
  await reopen()
  remove('Walking')
  await click('save')
  assert.deepEqual(saved().areas,['Intellectual'])
})

for (const phone of [true,false]) test('Review entries keep names without People icons '+phone, async t => {
  const {remote,select,click} = await screen(t,phone)
  for (const kind of ['Daily','Weekly','Monthly','Quarterly','Yearly']) {
    await remote(d => {
      const row = d.events[0]
      delete row.focusDate
      Object.assign(row,{entryType:'journal', people:'Sam'})
      if (kind === 'Daily') row.focusDate = row.date
      else row.reviewPeriod = {kind,start:row.date,end:row.date,label:kind}
    })
    const card = select('.le-story h3 [data-value="first"]').closest('.le-story')
    assert.equal(card.querySelector('[data-do=quick-people], .le-peers svg'),null)
    assert.equal(card.querySelector('.le-person').textContent,'Sam')
  }
  await click('read','first')
  assert.equal(select('[data-page=people]').style.display,'none')
})

for (const phone of [true,false]) test('Daily review heading uses numeric date '+phone, async t => {
  const {remote,select,data} = await screen(t,phone)
  const title = '每日回顾 · December 22, 2026'
  await remote(d => Object.assign(d.events[0],{entryType:'journal',date:'2026-12-22',focusDate:'2026-12-22',title}))
  const heading = () => select('.le-story h3 [data-value="first"]').textContent
  assert.equal(heading(),'每日回顾 · 12/22/2026')
  assert.equal(data().events[0].title,title)
  await remote(d => { d.events[0].title = 'Personal review' })
  assert.equal(heading(),'Personal review')
})

for (const phone of [true,false]) test('Daily review formatting follows edits without rewriting the entry '+phone, async t => {
  const {click,select,field,data} = await screen(t,phone,lessonDraft())
  const day = balanceDate(0), saved = () => data().events.find(x => x.id === 'daily-'+day)
  await click('today')
  await click('legacyTool',['fwOpen','fwEvening:'+day])
  field('answer0','早晨散步')
  field('answer4','Keep going')
  field('answer1','Walk\n• Already marked\n2. Numbered\nRead <more>')
  editReflection(select)
  await click('back')
  const original = copy(saved())
  await click('legacyTool',['fwOpen','fwEvening:'+day])
  await click('read',original.id)
  const box = select('.le-detail .le-rich'), doc = box.ownerDocument
  const selection = doc.defaultView.getSelection()
  selection.collapse(box.lastChild.firstChild, 2)
  box.click()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(selection.anchorNode,box.lastChild.firstChild)
  assert.equal(selection.anchorOffset,2)
  const icons = () => Array.from(box.querySelectorAll('[data-review-icon]'),row => row.dataset.reviewIcon)
  const markers = () => Array.from(box.querySelectorAll('[data-review-answer]'),row => row.dataset.reviewAnswer)
  assert.deepEqual(icons(),['🌟','⛰️'])
  assert.deepEqual(markers(),['bullet','bullet','marked','marked','bullet'])
  assert.equal(box.querySelector('img,em,i'),null)
  const input = () => box.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}))
  input()
  assert.equal(select('[name=notes]').value,original.notes)
  const prompt = box.firstChild.textContent
  box.firstChild.textContent = 'Introduction'
  input()
  assert.deepEqual(icons(),['⛰️'])
  assert.equal(box.children[1].hasAttribute('data-review-answer'),false)
  box.firstChild.textContent = prompt
  box.lastChild.textContent = 'Read more'
  input()
  await click('save')
  assert.deepEqual(saved(),{...original,notes:original.notes.replace('Read <more>','Read more')})
  await click('today')
  await click('legacyTool',['fwOpen','fwEvening:'+day])
  await click('read',original.id)
  const reopened = select('.le-rich')
  assert.equal(reopened.lastChild.dataset.reviewAnswer,'bullet')
  reopened.lastChild.innerHTML = '<b>Read</b> more'
  reopened.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}))
  await click('save')
  assert.match(saved().noteFormat,/^rich1:/)
  assert.equal(saved().notes,original.notes.replace('Read <more>','Read more'))
  await click('today')
  await click('legacyTool',['fwOpen','fwEvening:'+day])
  await click('read',original.id)
  assert.equal(select('.le-detail [data-review-icon]').dataset.reviewIcon,'🌟')
  assert.equal(select('.le-rich [data-review-answer] strong').textContent,'Read')
})

for (const phone of [true,false]) test('Journal formatting survives editing '+phone, async t => {
  const {remote,click,select,data} = await screen(t,phone)
  await remote(d => Object.assign(d.events[0], {entryType:'journal',entryTime:'10:20',entryTags:'A',notes:'中文\nWalk\nSwim <img>'}))
  await click('read','first')
  assert.equal(select('.le-detail .le-rich').children.length,3)
  const box = select('.le-rich')
  assert.ok(select("[name=notes]").hidden)
  assert.equal(box.querySelector('h2'),null)
  box.innerHTML = '<h2>中文</h2><ol><li><b>Walk</b></li><li><i>Swim</i> &lt;img&gt;</li></ol>'
  box.dispatchEvent(new box.ownerDocument.defaultView.Event('input',{bubbles:true}))
  const expected = '中文\nWalk\nSwim <img>'
  assert.equal(select("[name=notes]").value,expected)
  await click('save')
  assert.equal(data().events[0].notes,expected)
  await click('read','first')
  assert.equal(select('.le-rich h2').textContent,'中文')
  assert.equal(select('.le-rich ol strong').textContent,'Walk')
  assert.equal(select('.le-rich ol em').textContent,'Swim')
  assert.equal(select('.le-rich').querySelector('img'),null)
})

test('Previous Journal formatting opens directly in rich text',async t=>{
  const {remote,click,select} = await screen(t,false)
  await remote(d => Object.assign(d.events[0],{entryType:'journal',entryTime:'10:20',entryTags:'A',notes:'## Hello\n• **Walk**\n• _Swim_',noteFormat:'markdown'}))
  await click('read','first')
  assert.equal(select('.le-rich ul').children.length,2)
  assert.equal(select('.le-rich h2').textContent,'Hello')
  assert.equal(select('.le-rich ul strong').textContent,'Walk')
  assert.equal(select('.le-rich ul em').textContent,'Swim')
})

for (const phone of [true,false]) test('Journal paragraph spacing preserves blank lines '+phone, async t => {
  const {remote,click,select} = await screen(t,phone)
  const notes = '中文\n\n\nEnglish'
  await remote(d => Object.assign(d.events[0], {entryType:'journal',entryTime:'10:20',entryTags:'A',notes}))
  await click('read','first')
  assert.ok(select('.le-detail #le-editor'))
  const box = select('.le-rich')
  assert.equal(box.querySelectorAll('.le-blank-row').length,2)
  const input = () => box.dispatchEvent(new box.ownerDocument.defaultView.Event('input',{bubbles:true}))
  input()
  assert.equal(select('[name=notes]').value,notes)
  box.children[1].textContent = 'More'
  input()
  assert.equal(box.querySelectorAll('.le-blank-row').length,1)
  assert.equal(select('[name=notes]').value,'中文\nMore\n\nEnglish')
})

for (const phone of [true,false])
for (const [title,command] of [['Bold','bold'],['Paragraph break','insertParagraph']])
for (const end of [1,4]) test('Journal toolbar restores '+(phone ? 'iPhone' : 'Mac')+' selection for '+title+', end='+end, async t=>{
  const {remote,click,select} = await screen(t,phone)
  await remote(d => Object.assign(d.events[0],{entryType:'journal',entryTime:'10:20',entryTags:'A',notes:'First\nSecond'}))
  await click('read','first')
  assert.ok(select('.le-detail #le-editor'))
  const box = select('.le-rich'), doc = box.ownerDocument, w = doc.defaultView
  const selection = w.getSelection(), target = box.lastElementChild.firstChild
  doc.queryCommandState = () => false
  doc.queryCommandValue = () => 'div'
  let actual
  doc.execCommand = cmd => { actual = [cmd, selection.anchorNode === target, selection.anchorOffset, selection.focusOffset] }
  selection.setBaseAndExtent(target,1,target,end)
  doc.dispatchEvent(new w.Event('selectionchange'))
  for (const event of [
    new w.KeyboardEvent('keydown',{key:'Enter',cancelable:true}),
    new w.InputEvent('beforeinput',{inputType:'insertParagraph',cancelable:true})
  ]) {
    doc.execCommand = cmd => { actual = [cmd, selection.anchorNode === target, selection.anchorOffset, selection.focusOffset]; return true }
    box.dispatchEvent(event)
    assert.equal(event.defaultPrevented,true)
    assert.deepEqual(actual,['insertLineBreak',true,1,end])
  }
  const button = select('.le-format [title="'+title+'"]')
  if (command === 'insertParagraph') assert.equal(button.hasAttribute('aria-pressed'),false)
  button.dispatchEvent(new w.MouseEvent('pointerdown',{cancelable:true}))
  box.focus = () => selection.collapse(box.firstElementChild.firstChild,0)
  selection.collapse(box.firstElementChild.firstChild,0)
  doc.dispatchEvent(new w.Event('selectionchange'))
  button.click()
  assert.deepEqual(actual,[command,true,1,end])
})

test('First Paragraph tap with visible toolbar preserves the caret without a body tap', async t => {
  const {click,select,remote} = await screen(t,true)
  await remote(d => Object.assign(d.events[0], {entryType:'journal',entryTime:'10:20',entryTags:'Walk'}))
  await click('read','first')
  const box = select('.le-rich'), doc = box.ownerDocument, w = doc.defaultView
  box.tabIndex = 0
  box.innerHTML = '<div>First<br>Second</div>'
  box.focus()
  const text = box.firstChild.lastChild, selection = w.getSelection()
  selection.collapse(text, 6)
  const down = el => el.dispatchEvent(new w.MouseEvent('pointerdown',{cancelable:true}))
  box.dispatchEvent(new w.KeyboardEvent('keyup',{key:'d'}))
  assert.equal(select(".le-format").hidden,false)
  assert.equal(doc.activeElement,box)
  const commands = []
  doc.execCommand = cmd => commands.push([cmd,selection.anchorNode === text,selection.anchorOffset])
  const paragraph = select('.le-format [title="Paragraph break"]')
  down(paragraph)
  paragraph.click()
  assert.deepEqual(commands,[['insertParagraph',true,6]])
})

for (const phone of [true,false]) test('Journal soft breaks survive save and reopen '+phone, async t => {
  const {remote,click,select,data} = await screen(t,phone)
  await remote(d => Object.assign(d.events[0], {entryType:'journal',entryTime:'10:20',entryTags:'A',notes:'First'}))
  await click('read','first')
  assert.ok(select('.le-detail #le-editor'))
  assert.ok(select('.le-format [title="Paragraph break"]'))
  const box = select('.le-rich')
  box.innerHTML = '<div>First\n第二行<br><b>Third</b></div><div>Next</div>'
  box.dispatchEvent(new box.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await click('save')
  assert.equal(data().events[0].notes,'First\n第二行\nThird\nNext')
  await click('read','first')
  const reopened = select('.le-rich')
  assert.equal(reopened.children.length,2)
  assert.equal(reopened.firstChild.querySelectorAll('br').length,2)
  assert.equal(reopened.querySelector('strong').textContent,'Third')
})

for (const phone of [true, false]) test('Journal editor confirms recoverable deletion, phone=' + phone, async t => {
  const { remote, click, select, data } = await screen(t, phone)
  await remote(d => { Object.assign(d.events[0], {entryType:'journal', entryTime:'10:20'}) })
  await click('read', 'first')
  assert.ok(select('.le-detail #le-editor'))
  const proto = select('#le-editor').ownerDocument.defaultView.HTMLDialogElement.prototype
  proto.showModal = function () { this.open = true }
  proto.close = function () { this.onclose() }
  await click('askDelete')
  select('.le-delete-dialog button').click()
  assert.ok(select('#le-editor'))
  assert.ok(!data().events[0].deletedAt)
  await click('askDelete')
  select('.le-delete-dialog button:last-child').click()
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(!select('#le-editor'))
  const entry = data().events.find(e => e.id === 'first')
  assert.ok(entry.archived && entry.deletedAt)
})

for (const phone of [false,true]) test('Event toolbar preserves formatted text on reopen '+phone, async t => {
  const { click, select, data } = await screen(t, phone)
  const doc = select('.le-story').ownerDocument
  doc.queryCommandSupported = name => name === 'insertText'
  await click('read','first')
  await click('entryText')
  const box = select('.le-event-editor')
  assert.equal(select('.le-format').nextElementSibling,box)
  assert.equal(select('.le-format').children.length,6)
  doc.execCommand = command => {
    assert.equal(command,'bold')
    box.innerHTML = '<div><b>中文</b></div><div>Testing</div>'
    box.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}))
  }
  select('.le-format [title=Bold]').click()
  await click('save')
  assert.equal(data().events[0].notes,fixtures[0].notes)
  assert.equal(select('.le-detail .le-note strong').textContent,'中文')
  await click('entryText')
  assert.equal(select('.le-rich strong').textContent,'中文')
})

for (const phone of [false,true]) test('direct journal editing saves with Done, phone='+phone, async t => {
  const {remote, click, select, data, field} = await screen(t,phone)
  await remote(d => Object.assign(d.events[0], {entryType:'journal',entryTime:'14:21',title:'施工',notes:'第一行\n第二行',entryTags:'Humor'}))
  await click('read','first')
  const title = select('.le-detail [name=title]')
  const doc = title.ownerDocument
  assert.equal(doc.activeElement,title)
  field('title','安全施工')
  title.dispatchEvent(new doc.defaultView.InputEvent('input',{bubbles:true}))
  const box = select('.le-detail .le-rich')
  box.lastChild.textContent += '。'
  box.dispatchEvent(new doc.defaultView.InputEvent('input',{bubbles:true}))
  await click('save')
  assert.equal(data().events[0].title,'安全施工')
  assert.equal(data().events[0].notes,'第一行\n第二行。')
  assert.equal(data().events[0].entryTags,'Humor')
})

for (const phone of [false,true]) test('direct event edits save on Done without adding display bullets '+phone, async t => {
  const {click, select, field, data} = await screen(t,phone)
  await click('read','first')
  const title = select('.le-detail h2')
  const doc = title.ownerDocument
  doc.queryCommandSupported = name => name === 'insertText'
  doc.caretPositionFromPoint = () => ({offsetNode:title.firstChild,offset:2})
  title.click()
  assert.equal(doc.activeElement.selectionStart,2)
  assert.equal(select('.le-leading [data-do=back]'),null)
  field('title','Walk')
  doc.activeElement.dispatchEvent(new doc.defaultView.InputEvent('input',{bubbles:true}))
  await click('save')
  assert.equal(data().events[0].title,'Walk')
  const note = select('.le-detail .le-note')
  doc.caretPositionFromPoint = () => ({offsetNode:note.lastChild,offset:3})
  note.click()
  const box = select('.le-event-editor')
  const selection = doc.defaultView.getSelection()
  assert.equal(selection.anchorNode,box.lastChild.firstChild)
  assert.equal(selection.anchorOffset,3)
  box.lastChild.textContent += '!'
  box.dispatchEvent(new doc.defaultView.InputEvent('input',{bubbles:true}))
  await click('save')
  assert.equal(data().events[0].notes,'中文\nTesting!')
  assert.equal(data().events[0].extra,42)
  await click("entryText")
  assert.equal(select('.le-leading [data-do=back]'),null)
})

for (const phone of [true,false]) for (const journal of [true,false]) {
  test('blank entry space opens editor, phone='+phone+' journal='+journal, async t => {
    const {click,select,remote,data} = await screen(t,phone)
    await remote(d => {
      d.events[0].notes = ''
      if (journal) Object.assign(d.events[0], {entryType:'journal',entryTime:'12:30',entryTags:'Family'})
    })
    await click('read','first')
    assert.equal(select('.le-detail-header .le-ghost[data-do="edit"]')?.dataset.value,journal ? undefined : 'first')
    const blank = journal ? select('.le-note-editor') : select('.le-entry-text .le-note:empty')
    const doc = blank.ownerDocument
    blank.click()
    const target = select('.le-note-editor') || select('[name=notes]')
    if (journal) assert.equal(target,blank)
    else assert.equal(doc.activeElement,target)
    if (journal) target.firstChild.textContent = 'New text'
    else target.value = 'New text'
    target.dispatchEvent(new doc.defaultView.InputEvent('input',{bubbles:true}))
    await click(journal?'save':'back')
    assert.equal(data().events[0].notes,'New text')
    if (journal) await click('read','first')
    else select('.le-entry-text').dispatchEvent(new doc.defaultView.KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
    assert.ok(select('#le-editor'))
  })
}

for (const phone of [true,false]) for (const journal of [true,false]) {
  for (const remove of [true,false]) test('entry actions menu phone='+phone+' journal='+journal+' delete='+remove, async t => {
    const {click,select,remote,data} = await screen(t,phone)
    if (journal) await remote(d => { d.events[0].entryType = 'journal' })
    await click('read','first')
    assert.equal(select('#le-history'), null)
    assert.doesNotMatch(select('.le-detail').textContent, /Delete this entry|Archive this memory/)
    assert.equal(select('.le-entry-actions [data-do=entryHistory]').textContent, 'Entry history')
    const menu = select('.le-detail-header .le-star + .le-entry-actions')
    const doc = menu.ownerDocument
    const summary = menu.querySelector('summary')
    summary.click()
    assert.ok(menu.open && Boolean(select('#le-editor')) === journal)
    summary.dispatchEvent(new doc.defaultView.KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
    assert.ok(!menu.open)
    summary.click()
    if (remove) {
      const proto = doc.defaultView.HTMLDialogElement.prototype
      proto.showModal = function () { this.open = true }
      proto.close = function () { this.onclose() }
      await click('askDelete')
      select('.le-delete-dialog button').click()
      assert.ok(!menu.open && !data().events[0].archived)
      summary.click()
      await click('askDelete')
      select('.le-delete-dialog button:last-child').click()
    } else menu.querySelector('[data-do=archive]').click()
    await new Promise(resolve => setImmediate(resolve))
    assert.ok(data().events[0].archived)
    assert.equal(Boolean(data().events[0].deletedAt),remove)
  })
}

for (const phone of [true,false]) test('Parent area cascades through descendants in preview, save and undo '+phone,async t=>{
  const {remote,click,select,data}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Leaf',area:'Career',parents:['Child']},
      {name:'Child',area:'Career',parents:['Root']},{name:'Root',area:'Career'},
      {name:'Other',area:'Social'},{name:'Shared',parents:['Root','Other'],area:'Health'}]
  })
  const original=copy(data())
  await click('areas')
  await click('tagManager')
  await click('tmSelect','Child')
  assert.match(select('.tm').textContent,/Inherited from parent/)
  assert.ok(!select('#tm-area'))
  await click('tmCancel')
  await click('tmSelect','Root')
  await click('tmChooseArea','Intellectual')
  await click('tmSave')
  assert.match(select('.tm').textContent,/#Leaf · Career → Intellectual/)
  assert.deepEqual(data(),original)
  await click('tmApply')
  assert.deepEqual(data().tagCatalog.map(t=>t.area),['Intellectual','Intellectual','Social','Health','Intellectual'])
  assert.deepEqual(data().events,original.events)
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
})

for (const phone of [true,false]) for (const journal of [true,false]) {
  test('entry history from menu phone='+phone+' journal='+journal, async t => {
    const {click,select,remote,data,bridge} = await screen(t,phone)
    if (journal) await remote(d => { d.events[0].entryType = 'journal' })
    bridge.versions = [{revision:1,event:{...data().events[0],notes:'Earlier text'}}]
    await click('read','first')
    assert.equal(select('#le-history'),null)
    select('.le-entry-actions summary').click()
    await click('entryHistory')
    assert.equal(bridge.historyId,'first')
    assert.match(select('#le-history').textContent,/Earlier text/)
    const restore = select('.le-version button')
    restore.click()
    assert.match(restore.textContent,/Confirm restore/)
    assert.equal(data().events[0].notes,fixtures[0].notes)
    restore.click()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(data().events[0].notes,'Earlier text')
    await click('back')
    assert.match(select(journal ? ".le-stream" : ".le-detail").textContent,/Earlier text/)
  })
}

for (const kind of ['write','new']) test('iPhone keeps photo input mounted through cancel and retry for '+kind, async t => {
  const ui = await screen(t,true)
  const {select,click} = ui
  if (kind === "write") await ui.remote(d => { d.tagCatalog = [{name:"Custom",area:"Health"}] })
  const w = select('main').ownerDocument.defaultView
  w.HTMLDialogElement.prototype.showModal = function () { this.open=true }
  w.HTMLDialogElement.prototype.close = function () { this.open=false; this.onclose?.() }
  await click(kind === 'write' ? 'compose' : 'legacyNew')
  const ext = 'png'
  const storedFile = photoFile
  assert.equal(select('[data-page=camera]'),null)
  assert.equal(select('[data-page=audio]'),null)
  select('[data-page=photo]').click()
  select('.page-capture .cancel').click()
  select('[data-page=photo]').click()
  const dialog = select('.page-capture')
  const input = dialog.querySelector('input[type=file]')
  assert.equal(input.accept,'image/*')
  assert.equal(input.hasAttribute('capture'),false)
  let opens = 0
  input.onclick = () => opens++
  dialog.querySelector('.choose').click()
  input.dispatchEvent(new w.Event('cancel'))
  dialog.querySelector('.choose').click()
  assert.equal(opens,2)
  assert.ok(input.isConnected)
  const bridge = w.webkit.messageHandlers.journal
  const original = bridge.postMessage.bind(bridge)
  let imports = 0
  bridge.postMessage = async msg => {
    if (msg.op !== 'journalAttachment') return original(msg)
    imports++
    assert.equal(msg.ext,ext)
    return imports === 1 ? storedFile : second
  }
  assert.equal(input.multiple,true)
  const second = 'C0000000-1111-4222-8333-444444444444.'+ext
  Object.defineProperty(input,'files',{value:[new w.File(['fixture'],'test.'+ext),new w.File([],'empty.png'),new w.File(['next'],'next.'+ext)]})
  input.dispatchEvent(new w.Event('change',{bubbles:true}))
  for (let i=0; dialog.open && i<50; i++) await new Promise(resolve=>setTimeout(resolve,10))
  assert.equal(imports,2)
  assert.ok(!dialog.open)
  assert.deepEqual(attachmentPreviews(select),[[storedFile,'Photo 1'],[second,'Photo 2']])
  assert.equal(input.onchange,null)
  await saveWithAttachments(ui,kind,[storedFile,second])
})

async function compassPress(select, selector) {
  const button = select(selector)
  assert.ok(button, 'Missing button ' + selector)
  assert.ok(!button.disabled, 'Disabled button ' + selector)
  button.click()
  await new Promise(resolve => setImmediate(resolve))
}

async function startCareerPlan(device) {
  const {click, select} = device
  await click('today')
  await click('legacyTool',['lifePlan'])
  changeControl(select('.cp-view [name=area]'), 'career')
  await compassPress(select, '[data-cp=add]')
  changeControl(select('[name=dimension]'), 'Independence')
  await compassPress(select, '[data-cp=suggest]')
  assert.match(select('[name=annual]').value, /vacation/)
  assert.match(select('[name=task]').value, /lead follow-up/)
  assert.equal(select('[name=date]').value, balanceDate(0))
}

for (const phone of [false, true]) {
  test('Compass plan saves separately from scheduling, links Today to the week and year, phone=' + phone, async t => {
    const device = await screen(t, phone)
    const {click, select, action, data, bridge} = device
    const press = key => compassPress(select, '[data-cp=' + key + ']')
    const today = balanceDate(0)
    const monday = balanceDate((new Date(today).getUTCDay() + 6) % 7)
    const day = () => data().focus['day:' + today].items
    const week = () => data().focus['week:' + monday].items
    await startCareerPlan(device)
    const titles = {
      annual:'Take two weeks away',
      quarter:'Test five business days away',
      month:'Hand off one routine process',
      week:'Agree on three escalation rules',
      task:'List the last three routine decisions'
    }
    for (const [name, value] of Object.entries(titles)) changeControl(select('[name=' + name + ']'), value)
    assert.equal(bridge.pushes.length, 0)
    await press('save')
    const ids = Object.keys(data().compassPlans)
    assert.equal(ids.length, 1)
    const id = ids[0]
    assert.equal(data().focus, undefined)
    assert.equal(data().goals, undefined)
    assert.equal(data().dashboardSettings, undefined)
    const edit = () => compassPress(select, '[data-cp=edit][value="' + id + '"]')
    await edit()
    for (const [name,value] of Object.entries(titles)) assert.equal(select('[name=' + name + ']').value, value)
    await press('activate')
    assert.deepEqual(week().map(x => x.title), [titles.week])
    assert.deepEqual(day().map(x => x.title), [titles.task])
    assert.equal(day()[0].priority, week()[0].id)
    assert.equal(week()[0].area, 'Career')
    assert.equal(week()[0].quarter, titles.quarter)
    const goalId = week()[0].goal
    const goal = data().goals[goalId]
    assert.equal(goal.title, titles.annual)
    assert.equal(goal.horizon, 'Annual')
    assert.deepEqual(goal.milestoneDates, [{text:titles.month,date:data().compassPlans[id].due}])
    assert.deepEqual(Object.values(data().dashboardSettings)[0].items, [titles.quarter])
    const firstDay = day()[0].id, firstWeek = week()[0].id
    const pushes = bridge.pushes.length
    await edit()
    await press('activate')
    assert.equal(bridge.pushes.length, pushes)
    assert.deepEqual(Object.keys(data().compassPlans), [id])
    assert.deepEqual(day().map(x => x.id), [firstDay])
    assert.deepEqual(week().map(x => x.id), [firstWeek])
    assert.deepEqual(Object.keys(data().goals), [goalId])
    assert.deepEqual(Object.values(data().dashboardSettings)[0].items, [titles.quarter])
    await openOldResults(click)
    const trace = select('.lc-plan-trace')
    assert.ok(trace)
    for (const key of ['annual','quarter','month','week']) assert.ok(trace.textContent.includes(titles[key]), key)
    assert.match(select('.fw-page').textContent, /last three routine decisions/)
    await setOldResult(click,select,'Completed')
    assert.equal(day()[0].status, 'Completed')
    assert.equal(week()[0].status, 'Unfinished')
    assert.ok(select('.lc-plan-trace'))
    await setOldResult(click,select,'Unfinished')
    assert.equal(day()[0].status, 'Unfinished')
    assert.deepEqual(data().events, fixtures)
  })
}

test('Compass plan cannot overwrite a full day or leave a partial weekly priority', async t => {
  const device = await screen(t, true)
  const {click, field, select, data, bridge} = device
  const today = balanceDate(0)
  await click('today')
  await click('legacyTool',['fwOpen','fwDay:' + today])
  for (let i = 0; i < 3; i++) field('title' + i, 'Existing item ' + i)
  await click('fwSave')
  const before = copy(data())
  const pushes = bridge.pushes.length
  await startCareerPlan(device)
  await compassPress(select, '[data-cp=activate]')
  assert.match(select('#le-journal').textContent, /three intentions|day is full|already full/i)
  assert.deepEqual(data(), before)
  assert.equal(bridge.pushes.length, pushes)
})

async function startLifeAssessment(t, phone, level) {
  const device = await screen(t, phone)
  const {click, select} = device
  const press = key => compassPress(select, '[data-la="' + key + '"]')
  const set = (name, value) => {
    const el = select('[name="' + name + '"]')
    assert.ok(el, 'Missing assessment answer ' + name)
    if (el.tagName === 'SELECT') changeControl(el, value)
    else {
      el.value = value
      el.dispatchEvent(new el.ownerDocument.defaultView.Event('input', {bubbles:true}))
    }
  }
  await click('dashboard')
  await click('lifeAssessment')
  await press('start:' + level)
  assert.ok(select('[name=direction]'))
  assert.equal(select('[name^="scores:"]'), null)
  assert.equal(select('.la-metrics'), null)
  return {...device, press, set}
}

test('Life assessment Quick keeps a private draft, distinguishes blank, zero and N/A, and reopens history', async t => {
  const {press, set, select, data, bridge} = await startLifeAssessment(t, true, 'Quick')
  const note = 'More time for <b>painting</b>'
  await press('rate:8')
  set('direction', note)
  await press('next')
  const scores = () => Array.from(select('main').querySelectorAll('select[name^="scores:"]'))
  assert.equal(scores().length, 12)
  assert.ok(scores().every(x => x.value === ''))
  set('scores:health', '0')
  set('scores:love', 'na')
  await press('next')
  assert.match(select('.la-error').textContent, /each item/)
  assert.equal(select('.la-metrics'), null)
  await press('pause')
  assert.equal(bridge.pushes.length, 0)
  assert.equal(data().lifeAssessments, undefined)
  assert.ok(bridge.drafts.includes(note))
  const reopened = await screen(t, true, bridge.drafts)
  await reopened.click('dashboard')
  await reopened.click('lifeAssessment', 'draft')
  assert.equal(reopened.select('[name="scores:health"]').value, '0')
  assert.equal(reopened.select('[name="scores:love"]').value, 'na')
  await press('resume')
  assert.equal(select('[name="scores:health"]').value, '0')
  assert.equal(select('[name="scores:love"]').value, 'na')
  assert.equal(select('[name="scores:career"]').value, '')
  for (const el of scores()) if (!el.value) set(el.name, '10')
  await press('next')
  const metrics = () => Array.from(select('.la-metrics').querySelectorAll('b'), x => x.textContent)
  assert.deepEqual(metrics(), ['8 / 10','9.1'])
  assert.equal(select('.la-wheel').querySelectorAll('.la-result').length, 12)
  assert.equal(select('.la-answer-text b'), null)
  assert.equal(select('.la-answer-text p').textContent, note)
  assert.equal(bridge.pushes.length, 0)
  await press('save')
  const [record] = Object.values(data().lifeAssessments)
  assert.equal(record.level, 'Quick')
  assert.equal(record.overall, 8)
  assert.equal(record.direction, note)
  assert.equal(record.scores.health, 0)
  assert.equal(record.scores.love, null)
  assert.equal(Object.keys(record.dimensions).length, 0)
  assert.equal(data().compassPlans, undefined)
  assert.deepEqual(data().events, fixtures)
  await press('home')
  set('trend', 'love')
  assert.equal(select('.la-trend b').textContent, 'N/A')
  set('trend', 'health')
  assert.equal(select('.la-trend b').textContent, '0')
  await press('open:' + record.id)
  assert.deepEqual(metrics(), ['8 / 10','9.1'])
  assert.equal(select('[data-la=save]'), null)
  assert.equal(bridge.pushes.length, 1)
})

for (const level of ['Full', 'Deep']) {
  test('Life assessment ' + level + ' saves independent scores, reflections and priorities before making a plan', async t => {
    const {press, set, select, data, bridge, click} = await startLifeAssessment(t, level === 'Full', level)
    await press('rate:9')
    await press('next')
    const areas = ['health','intellectual','emotional','spiritual','character','love',
      'caregiving','social','career','financial','quality','vision']
    for (const id of areas) set('scores:' + id, id === 'career' ? '4' : '8')
    await press('next')
    for (const id of areas) {
      for (let i = 0; i < 6; i++) {
        if (id === 'health' && i === 1) assert.equal(select('[name="dimensions:health:1"]'),null)
        else set('dimensions:' + id + ':' + i, id === 'career' && i === 1 ? '0' : '7')
      }
      set('alignment:' + id, '6')
      set('progress:' + id, 'Stable')
      set('priority:' + id, id === 'career' ? 'High' : 'Low')
      if (level === 'Deep' && id === 'career') {
        await press('pause')
        assert.equal(bridge.pushes.length, 0)
        await press('resume')
        assert.equal(select('[name="dimensions:career:1"]').value, '0')
        assert.equal(select('[name="priority:career"]').value, 'High')
      }
      if (id === 'financial') set('giving', 'Donate equipment')
      await press('next')
    }
    const checkResults = () => {
      assert.equal(select('.la-review h2').textContent, 'Assessment results')
      assert.equal(select('.la-metrics b').textContent, '9 / 10')
      const rows = Array.from(select('.la-wheel').querySelectorAll('.la-result'))
      assert.equal(rows.length, 12)
      assert.ok(rows.every(row => !/\d/.test(row.textContent)))
      assert.match(select('.la-slice[aria-label^="Career,"]').getAttribute('aria-label'), /^Career, 4\b/)
      assert.equal(select('main').querySelectorAll('.la-line').length, 71)
      assert.equal(select('.la-review textarea, [name=priorities], [data-la=save]'), null)
      assert.equal(data().lifeAssessments, undefined)
      assert.equal(bridge.pushes.length, 0)
    }
    const consultResults = () => {
      const reference = select('details.la-reference')
      const toggle = reference.querySelector('summary')
      assert.match(toggle.textContent, /assessment results/i)
      if (!reference.open) toggle.click()
      assert.ok(reference.open)
      assert.equal(reference.querySelectorAll('.la-wheel .la-result').length, 12)
      assert.equal(reference.querySelectorAll('.la-line').length, 71)
      toggle.click()
      assert.equal(reference.open, false)
      assert.equal(bridge.pushes.length, 0)
    }
    checkResults()
    await press('next')
    if (level === 'Deep') {
      assert.equal(select('.la-review h2').textContent, 'A year ahead')
      set('values', 'Curiosity')
      consultResults()
      assert.equal(select('[name=values]').value, 'Curiosity')
      set('vision', 'Quiet mornings')
      set('goals', 'Take time off')
      await press('back')
      checkResults()
      await press('next')
      assert.equal(select('[name=goals]').value, 'Take time off')
      await press('next')
    }
    assert.equal(select('.la-review h2').textContent, 'Looking ahead')
    set('preserve', 'Keep reading')
    consultResults()
    assert.equal(select('[name=preserve]').value, 'Keep reading')
    set('improve', 'Make handoffs easier')
    set('release', 'Stop checking after dinner')
    const check = id => select('[name=priorities][value=' + id + ']').click()
    check('career')
    if (level === 'Full') {
      check('love')
      check('social')
      check('quality')
      assert.equal(select('[name=priorities][value=quality]').checked, false)
      assert.match(select('.la-error').textContent, /three/)
      check('love')
      check('social')
      await press('back')
      checkResults()
      await press('next')
      assert.equal(select('[name=improve]').value, 'Make handoffs easier')
      assert.equal(select('[name=priorities][value=career]').checked, true)
    }
    await press('next')
    assert.equal(select('.la-metrics b').textContent, '9 / 10')
    assert.equal(select('.la-wheel').querySelectorAll('.la-result').length, 12)
    assert.equal(select('main').querySelectorAll('.la-line').length, 71)
    assert.equal(bridge.pushes.length, 0)
    await press('save')
    const [record] = Object.values(data().lifeAssessments)
    assert.equal(record.level, level)
    assert.equal(Object.hasOwn(record,'hasResultsStep'), false)
    assert.equal(record.overall, 9)
    assert.equal(record.scores.career, 4)
    assert.deepEqual(record.dimensions.career, [7,0,7,7,7,7])
    assert.equal(record.alignment.career, 6)
    assert.equal(record.progress.career, 'Stable')
    assert.equal(record.priority.career, 'High')
    assert.deepEqual(record.priorities, ['career'])
    assert.equal(record.giving, 'Donate equipment')
    assert.equal(record.preserve, 'Keep reading')
    assert.equal(record.improve, 'Make handoffs easier')
    assert.equal(record.release, 'Stop checking after dinner')
    if (level === 'Deep') {
      assert.equal(record.values, 'Curiosity')
      assert.equal(record.vision, 'Quiet mornings')
      assert.equal(record.goals, 'Take time off')
      await press('home')
      await press('open:' + record.id)
      assert.match(select('main').textContent, /Quiet mornings/)
      assert.equal(select('main').querySelectorAll('.la-line').length, 71)
    }
    assert.equal(data().focus, undefined)
    assert.equal(data().compassPlans, undefined)
    assert.deepEqual(data().events, fixtures)
    await press('plan')
    await compassPress(select, '[data-cp=start][value=career]')
    assert.ok(select('[name=annual]'))
    assert.match(select('.cp-review').textContent, /Make handoffs easier/)
    assert.match(select('[name=dimension] option[value=Independence]').textContent, /0\/10/)
    assert.equal(bridge.pushes.length, 1)
    if (level === 'Deep') {
      changeControl(select('[name=dimension]'), 'Independence')
      await compassPress(select, '[data-cp=suggest]')
      await compassPress(select, '[data-cp=activate]')
      const [plan] = Object.values(data().compassPlans)
      assert.equal(plan.assessment, record.id)
      assert.equal(plan.dimension, 'Independence')
      await openOldResults(click)
      await compassPress(select, '.lc-plan-trace [data-do=lifeAssessment]')
      assert.match(select('main').textContent, /Quiet mornings/)
      assert.deepEqual(data().lifeAssessments, {[record.id]:record})
    }
  })
}

test('Compass plan schedules an existing goal and commitment offline in one operation without logging completion', async t => {
  const device = await screen(t, true)
  const {remote, select, click, data, bridge, cache} = device
  const today = balanceDate(0)
  const original = {title:'Delegate daily operations',status:'Active',area:'Career',horizon:'Annual',
    steps:'Select a deputy',linkedIds:[],history:[],changed:balanceDate(1),completedSteps:[],
    milestoneDates:[{text:'Select a deputy',date:today}]}
  const habit = {plan:{title:'Daily handoff',purpose:'',linkedIds:[],target:1,start:balanceDate(5),
    end:'',status:'Active',frequency:'Daily'}}
  await remote(d => {
    d.goals = {'goal-a':copy(original)}
    d.commitments = {'plan-1':copy(habit)}
  })
  await startCareerPlan(device)
  changeControl(select('[name=goal]'), 'goal-a')
  changeControl(select('[name=commitment]'), 'plan-1')
  assert.equal(select('[name=annual]').value, original.title)
  const month = select('[name=month]').value, due = select('[name=due]').value
  bridge.offline = true
  await compassPress(select, '[data-cp=activate]')
  assert.deepEqual(cache().pending.map(p => p.type), ['compassPlan'])
  assert.equal(data().compassPlans, undefined)
  assert.deepEqual(data().goals['goal-a'], original)
  await openOldResults(click)
  assert.ok(select('.lc-plan-trace'))
  bridge.offline = false
  await bridge.resume()
  assert.equal(cache().pending.length, 0)
  assert.deepEqual(Object.keys(data().goals), ['goal-a'])
  const goal = data().goals['goal-a']
  assert.equal(goal.steps, original.steps + '\n' + month)
  assert.deepEqual(goal.milestoneDates, [...original.milestoneDates, {text:month, date:due}])
  const day = data().focus['day:' + today].items[0]
  assert.equal(day.plan, 'plan-1')
  await setOldResult(click,select,'Completed')
  assert.equal(data().focus['day:' + today].items[0].status, 'Completed')
  assert.deepEqual(data().commitments['plan-1'], habit)
  assert.deepEqual(data().goals['goal-a'].completedSteps, [])
})

test('Compass plan preserves the draft if another device edits the same plan', async t => {
  const device = await screen(t, false)
  const {select, data, remote, bridge} = device
  await startCareerPlan(device)
  await compassPress(select, '[data-cp=save]')
  await compassPress(select, '[data-cp=edit]')
  changeControl(select('[name=task]'), 'Local draft')
  const [saved] = Object.values(data().compassPlans)
  await remote(db => {
    const plan = db.compassPlans[saved.id]
    plan.version = 'other-device'
    plan.task = 'Changed elsewhere'
  })
  await compassPress(select, '[data-cp=activate]')
  assert.match(select('.cp-view [role=alert]').textContent, /another device/)
  assert.equal(select('[name=task]').value, 'Local draft')
  assert.equal(JSON.parse(bridge.drafts).lifePlan.fields.task, 'Local draft')
  assert.equal(data().compassPlans[saved.id].task, 'Changed elsewhere')
  assert.equal(data().focus, undefined)
  assert.equal(bridge.pushes.length, 1)
})

for(const [kind,count,icon] of [['Weekly',8,'🧗'],['Monthly',1,'🧭'],['Yearly',3,'🤝']])
for(const phone of [false,true]) test(kind+' Review formatting preserves the shared response '+phone,async t=>{
  const {click,select,field,data}=await screen(t,phone,undefined,[{name:kind+' Review',area:'Life Vision'},{name:'Reflection',area:'Health'}])
  await click('year')
  await click('guide',kind)
  assert.equal(select('.le-questions').querySelectorAll('.le-review-prompt').length,count)
  const index=count===1?'0':'1'
  await click('begin',index)
  assert.equal(select('.le-writing').querySelectorAll('em.le-review-prompt').length,count)
  assert.ok(select('[data-prompt="'+index+'"]').textContent.includes(icon))
  if(count>1) select('[data-question="2"]').click()
  assert.equal(select('[data-prompt="'+(count>1?'2':'0')+'"]').hidden,false)
  const answer='Walk outside\n• Call a friend\n\nRead <more>'
  field('notes',answer)
  assert.equal(select('[name=entryTags]').value,kind+' Review')
  if(phone) {
    chooseSavedTag(select,'Reflection','Reflection')
    field('entryTags','Reflection, '+kind.toLowerCase()+' review')
  }
  await click('save')
  const saved=data().events.at(-1)
  assert.equal(saved.reviewPeriod.kind,kind)
  assert.equal(saved.area,'Life Vision')
  assert.ok(saved.areas.includes('Life Vision'))
  if(phone) assert.ok(saved.areas.includes('Health'))
  assert.equal(saved.entryTags,kind+' Review'+(phone?', Reflection':''))
  assert.equal(saved.notes,answer)
  await click('year')
  await click('guide',kind)
  changeControl(select('#le-anchor'),saved.reviewPeriod.start)
  const recap=select('article.le-recap')
  assert.equal(recap.querySelectorAll('.le-review-answer').length,3)
  assert.match(recap.textContent,/Read <more>/)
  await click('read',saved.id)
  const body=select('[data-timeline-body="'+saved.id+'"]')
  assert.equal(body.querySelectorAll('[data-review-answer]').length,3)
  body.focus()
  assert.deepEqual(Array.from(body.querySelectorAll('[data-review-answer]'),
    row => row.dataset.reviewAnswer),['bullet','marked','bullet'])
  assert.equal(select('[name=notes]').value,answer)
})

test('review defaults preserve the chosen draft area and leave saved classifications alone',async t=>{
  const period={kind:'Monthly',label:'April 2024',start:'2024-04-01',end:'2024-04-30'}
  const draft={id:'earlier-review',fields:{title:'April',notes:'My notes',entryTags:'Family'},
    areas:['Health'],originalAreas:[],reviewPeriod:period}
  const {click,select,data,field}=await screen(t,true,JSON.stringify({'review:Monthly:2024-04-01':draft}),[{name:'Family',area:'Health'}])
  await click('year')
  await click('resumeReview','review:Monthly:2024-04-01')
  assert.equal(select('[name=entryTags]').value,'Monthly Review, Family')
  await click('save')
  const saved=data().events.at(-1)
  assert.deepEqual(saved.areas,['Health'])
  assert.equal(saved.entryTags,'Monthly Review, Family')
  await click('entryText')
  field('entryTags','Family')
  await click('save')
  await click('entryText')
  assert.equal(select('[name=entryTags]').value,'Family')
  field('notes','Updated notes')
  await click('save')
  const edited=data().events.find(x=>x.id===saved.id)
  assert.equal(edited.notes,'Updated notes')
  assert.deepEqual(edited.areas,['Health'])
  assert.equal(edited.entryTags,'Family')
})

for (const phone of [true,false]) test('Multiple included tags and people combine independently '+phone, async t=>{
  const {click,select,remote,bridge}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{entryTags:'Humor, Travel',people:'Ann, Lee'})
    Object.assign(d.events[1],{entryTags:'Travel',people:'Ann, Lee'})
    Object.assign(d.events[2],{entryTags:'Humor, Travel',people:'Lee'})
  })
  const count=n=>assert.equal(select('#le-found').querySelectorAll('[data-do=read]').length,n)
  await click('search')
  await click('searchScope','Tag')
  await click('searchExact','Humor')
  const input=select('#le-query')
  input.value='tra'
  input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await click('searchExact','Travel')
  count(2)
  await click('searchScope','Person')
  await click('searchExact','Ann')
  await click('searchExact','Lee')
  count(1)
  await click('matchIncludes','Person:Any')
  count(2)
  await click('matchIncludes','Tag:Any')
  count(3)
  await click('searchMode','exclude')
  await click('searchExact','Ann')
  count(1)
  await click('removeExclusion','0')
  await click('removeFilter','Person:1')
  count(2)
  await click('removeFilter','Tag')
  count(2)
  await click('clearFilters')
  count(3)
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [true,false]) test('Multiple parent tags, life areas and years across branches '+phone, async t=>{
  const {click,select,action,remote,bridge}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Run',parents:['Fitness'],area:'Health'},{name:'Fitness',area:'Health'},
      {name:'Visit',parents:['Friends'],area:'Social'},{name:'Friends',area:'Social'}]
    Object.assign(d.events[0],{entryType:'journal',areasFromTags:true,entryTags:'Run, Visit'})
    Object.assign(d.events[1],{entryType:'journal',areasFromTags:true,entryTags:'Run'})
    Object.assign(d.events[2],{entryType:'journal',areasFromTags:true,entryTags:'Visit'})
  })
  const count=n=>assert.equal(select('#le-found').querySelectorAll('[data-do=read]').length,n)
  await click('search')
  await click('searchScope','Tag')
  await click('searchExact','Fitness')
  await click('searchExact','Friends')
  count(1)
  await click('matchIncludes','Tag:Any')
  count(3)
  await click('searchScope','Life Areas')
  await click('searchExact','Health')
  count(2)
  await click('searchExact','Social')
  count(1)
  await click('matchIncludes','Life Areas:Any')
  count(3)
  await click('searchScope','Year')
  await click('searchExact','2020')
  await click('searchExact','2021')
  count(2)
  assert.ok(!action('matchIncludes','Year:All'))
  await click('searchMode','exclude')
  await click('searchScope','Tag')
  assert.equal(action('searchExact','Friends').textContent.trim(),'Friends')
  assert.equal(action('searchExact','Friends').getAttribute('aria-label'),'Exclude Friends')
  await click('searchExact','Friends')
  count(1)
  await click('removeFilter','Year')
  count(0)
  await click('clearFilters')
  count(3)
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [true,false]) test('Content combines phrases and keywords with Any or All '+phone,async t=>{
  const {click,select,remote,bridge}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{title:'Our lake walk today',notes:'中文 notes'})
    Object.assign(d.events[1],{notes:'Lake walk'})
    Object.assign(d.events[2],{notes:'中文 lake and walk'})
  })
  const count=n=>assert.equal(select('#le-found').querySelectorAll('[data-do=read]').length,n)
  const query=()=>select('#le-query')
  const w=select("#le-journal").ownerDocument.defaultView
  function type(text) {
    query().value=text
    query().dispatchEvent(new w.Event('input',{bubbles:true}))
  }
  const enter=isComposing=>query().dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing}))
  await click('search')
  await click('searchScope','Content')
  type('  LAKE walk  ')
  count(2)
  await click('addContent')
  assert.equal(query().value,'')
  type('中文')
  enter(true)
  assert.equal(query().value,'中文')
  enter(false)
  assert.equal(query().value,'')
  count(1)
  await click('matchIncludes','Content:Any')
  count(3)
  type('lake walk')
  await click('addContent')
  assert.equal(select('#le-filters').querySelectorAll('[data-do=removeFilter]').length,2)
  await click('searchMode','exclude')
  type('notes')
  await click('addExclusion')
  count(2)
  await click('removeFilter','Content:1')
  count(1)
  await click('clearFilters')
  count(3)
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [true,false]) test('All fields combines terms across fields but keeps phrases intact '+phone,async t=>{
  const {click,select,remote,bridge}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{title:'Morning lake walk',entryTags:'Humor'})
    Object.assign(d.events[1],{title:'By the lake',notes:'walk today'})
    Object.assign(d.events[2],{title:'Lake walk at sunset',people:'Lee'})
  })
  const count=n=>assert.equal(select('#le-found').querySelectorAll('[data-do=read]').length,n)
  await click('search')
  const w=select('#le-query').ownerDocument.defaultView
  const type=text=>{
    const q=select('#le-query')
    q.value=text
    q.dispatchEvent(new w.Event('input',{bubbles:true}))
    return q
  }
  for (const term of ['LAKE walk', '#LAKE walk', '  ＃lake walk']) {
    type(term)
    count(2)
  }
  type('LAKE walk')
  count(2)
  await click('addContent')
  type('test person').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
  count(1)
  type('#humor')
  await click('addContent')
  count(1)
  await click('matchIncludes','All:Any')
  count(2)
  await click('searchScope','Content')
  type('sunset')
  await click('addContent')
  type('morning')
  await click('addContent')
  count(0)
  await click('matchIncludes','Content:Any')
  count(2)
  await click('matchIncludes','All:All')
  count(1)
  await click('searchScope','All')
  await click('searchMode','exclude')
  type('2024')
  count(0)
  await click('clearFilters')
  count(3)
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [false,true]) test('mapped tags override legacy journal areas in search '+phone,async t=>{
  const {click,select,remote}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Travel',area:'Quality of Life'}]
    Object.assign(d.events[0],{entryType:'journal',area:'Parent',areas:['Parent','Love'],entryTags:'Travel'})
  })
  await click('search')
  await click('searchScope','Tag')
  await click('searchExact','Travel')
  await click('searchScope','Life Areas')
  assert.deepEqual(Array.from(select('#le-suggestions').children,b=>b.textContent).sort(),['Quality of Life'])
})

for (const phone of [true,false]) test('Memory toolbar beside Favorite opens Tags and saves, phone='+phone, async t => {
  const {click,select,remote,data,field} = await screen(t,phone)
  await remote(d => Object.assign(d.events[0], {entryType:'journal',entryTags:'Walk',entryTime:'10:20'}))
  await click('read','first')
  assert.ok(select('.le-detail #le-editor'))
  assert.equal(select('.le-detail-header .le-entry-tag, .le-detail-header .le-peers'),null)
  assert.ok(select('.le-inline-story .page-summary [data-summary=tags]'))
  assert.match(select('.le-inline-story .page-summary').textContent,/Test person/)
  assert.ok(select('.le-inline-story [data-page=date]'))
  assert.ok(select('[data-page=format] + .le-star + .le-entry-actions + .le-memory-actions'))
  assert.equal(select('.le-entry-tools [data-page=camera]'),null)
  assert.equal(select('.le-entry-tools [data-page=audio]'),null)
  for (const tool of ['people','tags','place','photo','format','more'])
    assert.ok(select('.le-entry-tools [data-page="'+tool+'"]'),tool)
  assert.ok(select(".le-memory-actions [data-do=askDelete] svg"))
  assert.equal(select(".le-entry-actions [data-do=askDelete]").textContent,"Delete")
  assert.ok(select('.le-entry-tools .le-header-save'))
  const w = select('[data-page=tags]').ownerDocument.defaultView
  w.HTMLDialogElement.prototype.showModal = function(){ this.open=true }
  w.HTMLDialogElement.prototype.close = function(value){ this.returnValue=value; this.open=false; this.dispatchEvent(new w.Event('close')) }
  select('[data-page=tags]').click()
  const dialog = select('.le-inline-story .lp-inline')
  assert.ok(dialog)
  assert.ok(!dialog.querySelector('[name=notes], [name=title], #le-people'))
  assert.equal(select('[data-page=tags]').getAttribute('aria-expanded'),'true')
  assert.equal(select('dialog[open]'),null)
  await new Promise(resolve=>setImmediate(resolve))
  assert.ok(select('.le-detail #le-editor'))
  assert.ok(select('.le-detail'))
  select('[data-page=format]').click()
  assert.equal(select('.le-format').hidden,false)
})

for (const phone of [true,false]) for (const tool of ['tags','people'])
  test('Picker stays inline until Memory saves once '+tool+' '+phone, async t=>{
    const {click,select,remote,data,bridge}=await screen(t,phone)
    await remote(d=>{
      Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',entryTime:'10:20'})
      d.tagCatalog=[{name:'Walk',area:'Health'},{name:'Sleep',area:'Health'}]
    })
    await click('read','first')
    const w=select('[data-page=tags]').ownerDocument.defaultView
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
    w.HTMLDialogElement.prototype.close=function(value){this.returnValue=value;this.open=false;this.dispatchEvent(new w.Event('close'))}
    const before=data().events[0]
    select('[data-page='+tool+']').click()
    const dialog=select('.le-inline-story .page-options')
    if(tool==='tags') [...dialog.querySelectorAll('.lp-branch button')].find(el=>el.textContent==='Sleep').click()
    else dialog.querySelector('#le-person-tags button').click()
    assert.equal(select('dialog[open]'),null)
    await new Promise(resolve=>setImmediate(resolve))
    assert.ok(select('.le-detail #le-editor'))
    assert.ok(select('.le-detail'))
    assert.equal(bridge.pushes.length,0); await click('save')
    const updated=data().events.find(e=>e.id==='first')
    assert.equal(updated.entryTags,tool==='tags'?'Walk, Sleep':'Walk')
    assert.equal(updated.people,tool==='tags'?before.people:'')
    assert.equal(updated.notes,before.notes)
    assert.equal(bridge.pushes.length,1)
  })

for (const phone of [true,false]) test('Picker keeps invalid edits and closing it does not save '+phone, async t=>{
  const {click,select,remote,bridge,data}=await screen(t,phone)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',entryTime:'10:20'}))
  await click('read','first')
  const w=select('[data-page=tags]').ownerDocument.defaultView
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  w.HTMLDialogElement.prototype.close=function(value){this.returnValue=value;this.open=false;this.dispatchEvent(new w.Event('close'))}
  select('[data-page=people]').click()
  select('[data-page=people]').click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.ok(select('#le-editor'))
  select('[data-page=tags]').click()
  const dialog=select('.le-inline-story .page-options')
  dialog.querySelector('[aria-label="Remove Walk"]').click()
  assert.equal(select('dialog[open]'),null)
  await new Promise(resolve=>setImmediate(resolve))
  await click('save')
  assert.ok(select('#le-editor'))
  assert.match(select('.le-error').textContent,/tag/i)
  assert.equal(bridge.pushes.length,0)
  assert.equal(data().events[0].entryTags,'Walk')
})

for (const phone of [true,false]) test('Untagged only searches journals and other memories '+phone, async t=>{
  const {click,select,remote,bridge}=await screen(t,phone)
  await remote(d=>{
    Object.assign(d.events[0],{entryType:'journal',entryTags:'  ',bookmarked:true})
    Object.assign(d.events[2],{entryTags:'Travel',bookmarked:true})
  })
  const count=n=>assert.equal(select('#le-found').querySelectorAll('[data-do=read]').length,n)
  await click('search')
  count(3)
  select('#le-untagged-only').click()
  count(2)
  select('#le-only').click()
  count(1)
  select('#le-only').click()
  await click('searchScope','Life Areas')
  await click('searchExact','Health')
  count(2)
  await click('searchScope','Person')
  await click('searchExact','Test person')
  count(1)
  await click('searchScope','Year')
  await click('searchExact','2024')
  count(1)
  assert.ok(select('#le-untagged-only').checked)
  await click('clearFilters')
  assert.equal(select('#le-untagged-only').checked,false)
  count(3)
  assert.equal(bridge.pushes.length,0)
})

for (const phone of [true,false]) test('Memory hides ratings and preserves prior values '+phone,async t=>{
  const {click,select,remote,data,field}=await screen(t,phone)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',mood:'Good',energy:'Energizing'}))
  await click('read','first')
  assert.equal(select('[data-page=mood],[name=mood],[name=energy]'),null)
  field('notes','Updated')
  await click('save')
  assert.equal(data().events[0].mood,'Good')
  assert.equal(data().events[0].energy,'Energizing')
})

for (const clear of [false,true]) test('Place suggests Apple Maps results, previews and saves the selected pin, clear='+clear, async t => {
  const {select,click,field,data,bridge} = await screen(t,false)
  bridge.places = [{placeName:'Seattle, WA',latitude:47.61,longitude:-122.33}]
  await click('legacyNew')
  field('notes','Walk')
  select('[data-page="place"]').click()
  field('journalPlace','Seattle')
  const input = select('[name=journalPlace]')
  input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await new Promise(resolve=>setTimeout(resolve,400))
  select('.le-place-results button').click()
  assert.equal(bridge.map.pins[0].name,'Seattle, WA')
  assert.ok(select('.le-live-map'))
  if (clear) {
    field('journalPlace','')
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
    assert.equal(select('.le-live-map'),null)
  }
  await click('choose','Health')
  await click('save')
  assert.deepEqual(data().events.at(-1).journalPin,clear ? undefined : bridge.places[0])
  assert.equal(data().events.at(-1).journalPlace,clear ? '' : 'Seattle, WA')
})

for (const phone of [true,false]) test('Existing recording opens from Memory, phone='+phone, async t => {
  const {click,select,remote} = await screen(t,phone)
  await remote(d => Object.assign(d.events[0], {entryType:'journal',journalFiles:[audioFile]}))
  await click('read','first')
  const audio = select('[data-media="'+audioFile+'"]')
  assert.match(audio.textContent,/Audio 1/)
  const bridge = audio.ownerDocument.defaultView.webkit.messageHandlers.journal
  const send = bridge.postMessage.bind(bridge)
  let opened
  bridge.postMessage = async msg => {
    if (msg.op === 'mediaOpen') { opened = msg.name; return }
    return send(msg)
  }
  audio.click()
  assert.equal(opened,audioFile)
})

for (const phone of [false,true]) test('Plus opens Journal directly and resumes unfinished writing, phone='+phone, async t => {
  const first = await screen(t,phone)
  await first.click('compose')
  assert.equal(first.select('.le-compose'),null)
  first.field('notes','Unfinished thoughts')
  const notes = first.select('[name=notes]')
  notes.dispatchEvent(new notes.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(first.bridge.drafts)
  const restarted = await screen(t,phone,first.bridge.drafts)
  await restarted.click('compose')
  assert.equal(restarted.select('.le-new-note [name=notes]').value,'Unfinished thoughts')
  assert.equal(restarted.bridge.pushes.length,0)
})

for (const phone of [false,true]) test('Journal list and Memory place links below content, phone='+phone, async t => {
  const {remote, select, click} = await screen(t, phone)
  await remote(d => Object.assign(d.events[0], {entryType:'journal',entryTime:'20:38',entryTags:'Walk, Travel',people:'Alex, Ben'}))
  const card = select('.le-story [data-do="read"][data-value="first"]').closest('.le-story')
  function check(container) {
    const links = container.querySelector('.le-entry-links')
    assert.ok(container.querySelector('.le-note, #le-editor').compareDocumentPosition(links) & 4)
    assert.equal(container.querySelector('.le-meta .le-tag, .le-meta .le-person'),null)
    assert.equal(links.querySelectorAll('.le-entry-tag').length,2)
    assert.equal(links.querySelectorAll('.le-person').length,2)
  }
  assert.equal(card.querySelector('.le-date small + .le-story-time').textContent,'8:38 PM')
  assert.doesNotMatch(card.querySelector('.le-item').textContent,/8:38 PM/)
  assert.ok(card.querySelector('.le-story-heading [data-do=bookmark]'))
  check(card)
  assert.ok(card.querySelector('[data-do=quick-tags] + .le-link-values .le-entry-tag'))
  assert.ok(card.querySelector('[data-do=quick-people] + .le-peers .le-person'))
  await click('read','first')
  assert.ok(select('.le-inline-story .page-summary [data-summary=people]'))
})

for (const phone of [false,true]) test('Timeline journal shortcuts phone='+phone, async t => {
  const {remote,click,select} = await journalScreen(t,phone)
  await remote(d => d.events.push({id:'sample',entryType:'journal',title:'Example',notes:'Note',date:'2024-04-11',area:'Health'}))
  await click('timeline')
  const tools = select('.le-timeline-tools')
  assert.ok(tools,select('main').textContent.slice(0,450))
  assert.deepEqual([...tools.children].map(el=>el.dataset.do || el.tagName),
    ['DIV'])
  const heading = tools.closest('.le-story-heading')
  const menu = heading.querySelector('h3 + details')
  assert.ok(menu)
  menu.querySelector('summary').click()
  assert.ok(menu.open)
  assert.deepEqual([...menu.querySelectorAll('button')].slice(0,3).map(b=>b.dataset.do),
    ['quick-photo','quick-place','quick-date'])
  assert.equal(tools.closest('.le-item').querySelectorAll('.le-link-row > .le-icon').length,2)
  assert.equal(heading.querySelector('details [data-do=quick-more]').textContent,'Additional details')
  assert.equal(heading.querySelector('details [data-do=edit]'),null)
  assert.equal(tools.querySelector('[data-do=quick-style-bold],[data-do=quick-style-italic]'),null)
  assert.ok(heading.querySelector('details [data-do=bookmark]'))
  await click('quick-place','sample')
  assert.ok(select('dialog.le-place-only[open] [name=journalPlace]'))
  assert.equal(select('#le-editor'),null)
})
for (const phone of [true,false]) test('Edit inside Memory without replacing the form phone='+phone,async t=>{
  const {click,select,remote,data,field}=await screen(t,phone)
  if (!phone) select('main').ownerDocument.defaultView.lifeMacPicker=true
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',entryTime:'10:20'}))
  await click('read','first')
  const form=select('.le-detail #le-editor')
  assert.ok(form)
  field('title','New title')
  field('notes','Updated 中文')
  form.dispatchEvent(new form.ownerDocument.defaultView.Event("input",{bubbles:true}))
  for(const name of ['date','place','more','format']){
    select('[data-page='+name+']').click()
    assert.equal(select('#le-editor'),form)
  }
  await click('bookmark','first')
  assert.equal(select('#le-editor'),form)
  await click('save')
  assert.equal(data().events[0].title,'New title')
  assert.equal(data().events[0].notes,'Updated 中文')
  assert.ok(data().events[0].bookmarked)
})

for (const command of ['formatBlock','insertUnorderedList','insertOrderedList','insertParagraph']) {
  for (const phone of [true,false]) test((phone ? 'iPhone' : 'Mac')+' direct Timeline formatting '+command, async t => {
    const {remote,click,select,bridge} = await screen(t,phone,undefined,[{name:'Health Issues',area:'Health'}],!phone)
    const doc = select('main').ownerDocument
    const calls = []
    doc.execCommand = name => { calls.push(name); return true }
    await remote(d => d.events.push({id:'sample',entryType:'journal',title:'Example',notes:'Note',date:'2024-04-11',area:'Health'}))
    await click('timeline')
    assert.equal(select('.le-timeline-tools [data-do=quick-format]'),null)
    const body = select('[data-timeline-body="sample"]')
    const toolbar = body.closest('.le-item').querySelector('.le-timeline-tools')
    const scroll = select('#le-scroll')
    scroll.scrollTop = 310
    if (!phone) {
      body.dispatchEvent(Object.assign(new doc.defaultView.MouseEvent('pointerover',{bubbles:true}),{pointerType:'mouse'}))
      assert.notEqual(doc.activeElement,body)
    }
    body.focus()
    assert.equal(doc.activeElement,body)
    if (!phone) {
      body.dispatchEvent(Object.assign(new doc.defaultView.MouseEvent('pointerout',{bubbles:true}),{pointerType:'mouse'}))
      assert.equal(doc.activeElement,body)
    }
    const range = doc.createRange()
    range.setStart(body.firstChild.firstChild,1)
    range.setEnd(body.firstChild.firstChild,3)
    doc.getSelection().removeAllRanges()
    doc.getSelection().addRange(range)
    if (phone) {
      const win = doc.defaultView
      assert.equal(win.lifeTimelineCanFormat(),true)
      win.lifeTimelineFormat(['formatBlock','insertUnorderedList','insertOrderedList','insertParagraph'].indexOf(command))
      assert.deepEqual(calls,[command])
      assert.equal(doc.activeElement,body)
    } else {
      const menu = new doc.defaultView.MouseEvent('contextmenu',{bubbles:true,cancelable:true})
      body.firstChild.dispatchEvent(menu)
      assert.equal(menu.defaultPrevented,false)
      assert.equal(bridge.timelineContext,true)
      doc.defaultView.lifeTimelineFormat(['formatBlock','insertUnorderedList','insertOrderedList','insertParagraph'].indexOf(command))
      toolbar.closest('.le-story-heading').dispatchEvent(new doc.defaultView.MouseEvent('contextmenu',{bubbles:true}))
      assert.equal(bridge.timelineContext,false)
    }
    assert.equal(select('[name=title]').value,'Example')
    assert.equal(doc.getSelection().toString(),!phone && command === 'insertParagraph' ? '' : 'ot')
    if (!phone) assert.equal(doc.getSelection().anchorOffset,1)
    assert.equal(select('[data-timeline-body="sample"]'),body)
    assert.equal(body.closest('.le-item').querySelector('.le-timeline-tools'),toolbar)
    assert.equal(scroll.scrollTop,310)
    assert.equal(select('.le-inline-story'),null)
    if (phone) {
      body.blur()
      assert.equal(doc.defaultView.lifeTimelineCanFormat(),false)
      doc.defaultView.lifeTimelineFormat(0)
      assert.deepEqual(calls,[command])
    }
    assert.ok(calls.includes(command),JSON.stringify(calls))
  })
}

for (const phone of [false,true]) test('Timeline tag picker only, phone='+phone, async t=>{
  const {select,click,remote,data,bridge}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Walk',area:'Health'},{name:'Run',area:'Health'}]
    Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',people:'Alex'})
  })
  const before=copy(data().events[0])
  await click('quick-tags','first')
  const dialog=select('dialog.lp-browser[open]')
  assert.ok(dialog)
  assert.equal(select('#le-editor'),null)
  assert.equal(dialog.querySelectorAll('input').length,1)
  const run=[...dialog.querySelectorAll('.lp-groups button')].find(b=>b.textContent==='Run')
  run.click()
  dialog.querySelector('.lp-top button').click()
  assert.equal(dialog.open,false)
  assert.equal(bridge.pushes.length,0)
  await click('quick-tags','first')
  const next=select('dialog.lp-browser[open]')
  const done=next.querySelector('.lp-top button:last-child')
  next.querySelector('.lp-picked button').click()
  done.click()
  assert.equal(next.open,true)
  assert.match(next.querySelector('[role=alert]').textContent,/at least one/)
  ;[...next.querySelectorAll('.lp-groups button')].find(b=>b.textContent==='Run').click()
  done.click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(next.open,false)
  const after=data().events[0]
  assert.equal(after.entryTags,'Run')
  for(const key of ['title','notes','people','date']) assert.equal(after[key],before[key])
})

for (const phone of [false,true]) test('Timeline people picker only, phone='+phone, async t=>{
  const {select,click,remote,data,bridge}=await screen(t,phone)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',people:'Alex, Sam',entryTags:'Walk'}))
  const before=copy(data().events[0])
  await click('quick-people','first')
  const dialog=select('dialog.lp-people-only[open]')
  assert.ok(dialog)
  assert.equal(select('#le-editor'),null)
  assert.equal(dialog.querySelectorAll('input').length,1)
  assert.ok(dialog.querySelector('#le-person-options [role=option]'))
  const remove='#le-person-tags button[aria-label="Remove Alex"]'
  dialog.querySelector(remove).click()
  dialog.querySelector('.lp-top button').click()
  assert.equal(dialog.open,false)
  assert.equal(bridge.pushes.length,0)
  await click('quick-people','first')
  const next=select('dialog.lp-people-only[open]')
  const done=next.querySelector('.lp-top button:last-child')
  const query=next.querySelector('#le-person-query')
  query.value='Unknown'
  done.click()
  assert.equal(next.open,true)
  assert.equal(bridge.pushes.length,0)
  query.value=''
  next.querySelector(remove).click()
  done.click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(next.open,false)
  const after=data().events[0]
  assert.equal(after.people,'Sam')
  for(const key of ['entryTags','area','title','notes','date']) assert.equal(after[key],before[key])
})

for (const phone of [false,true]) test('Timeline photo picker only, phone='+phone, async t=>{
  const {select,click,remote,data,bridge}=await screen(t,phone)
  const existing='A0000000-1111-4222-8333-444444444445.png'
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',people:'Alex',entryTags:'Walk',journalFiles:[existing]}))
  const before=copy(data().events[0])
  const w=select('main').ownerDocument.defaultView
  w.lifeMacPicker=!phone
  let compactRequests=0
  w.HTMLDialogElement.prototype.close=function(){
    this.open=false
    this.dispatchEvent(new w.Event('close'))
  }
  const api=w.webkit.messageHandlers.journal
  const send=api.postMessage.bind(api)
  api.postMessage=async msg=>{
    if(msg.op==='pickAttachment') {
      assert.equal(msg.audio,false)
      return {name:photoFile,preview:'YWJj'}
    }
    if (!phone && msg.op==='mediaPreview' && msg.compact) compactRequests++
    if(msg.op==='journalAttachment') return photoFile
    return send(msg)
  }
  await click('quick-photo','first')
  const dialog=select('.page-capture[open]')
  assert.ok(dialog)
  assert.equal(select('#le-editor'),null)
  assert.deepEqual([...dialog.querySelectorAll('button:not([hidden])')].map(b=>b.textContent),['Choose photos','Cancel'])
  dialog.querySelector('.cancel').click()
  assert.equal(select('.page-capture'),null)
  assert.equal(bridge.pushes.length,0)
  await click('quick-photo','first')
  const input=select('.page-capture input')
  assert.equal(input.accept,'image/*')
  select('.page-capture .choose').click()
  if(phone){
    Object.defineProperty(input,'files',{value:[new w.File(['sample'],'sample.png',{type:'image/png'})]})
    input.dispatchEvent(new w.Event('change'))
  }
  for(let i=0;i<30 && !bridge.pushes.length;i++) await new Promise(resolve=>setTimeout(resolve,5))
  assert.equal(select('.page-capture'),null)
  assert.equal(compactRequests,0)
  assert.deepEqual(data().events[0],{...before,journalFiles:[existing,photoFile]})
})

for (const phone of [false,true]) test('Timeline location picker only, phone='+phone, async t=>{
  const {select,click,remote,data,bridge}=await screen(t,phone)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',people:'Alex',entryTags:'Walk',journalPlace:'Home'}))
  const before=copy(data().events[0])
  bridge.places=[{placeName:'Seattle, WA',latitude:47.61,longitude:-122.33}]
  const w=select('main').ownerDocument.defaultView
  w.HTMLDialogElement.prototype.close=function(){
    this.open=false
    this.dispatchEvent(new w.Event('close'))
  }
  async function openPlace() {
    await click('quick-place','first')
    const dialog=select('dialog.le-place-only[open]')
    assert.ok(dialog)
    assert.equal(select('#le-editor'),null)
    assert.equal(dialog.querySelectorAll('input').length,1)
    return dialog
  }
  const change=(dialog,text)=>{
    const input=dialog.querySelector('input')
    input.value=text
    input.dispatchEvent(new w.Event('input',{bubbles:true}))
  }
  const done=async dialog=>{
    dialog.querySelector('.lp-top button:last-child').click()
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(dialog.open,false)
  }
  let dialog=await openPlace()
  assert.equal(dialog.querySelector('input').value,'Home')
  change(dialog,'Temporary')
  dialog.querySelector('button').click()
  assert.equal(bridge.pushes.length,0)
  dialog=await openPlace()
  change(dialog,'Seattle')
  await new Promise(resolve=>setTimeout(resolve,400))
  assert.equal(bridge.search.worldwide,false)
  const scope=dialog.querySelector('.le-place-results button:last-child')
  assert.equal(scope.textContent,'Search worldwide')
  scope.click()
  await new Promise(resolve=>setTimeout(resolve,400))
  assert.equal(bridge.search.worldwide,true)
  assert.equal(bridge.search.query,'Seattle')
  assert.equal(bridge.pushes.length,0)
  dialog.querySelector('.le-place-results button').click()
  assert.equal(bridge.map.pins[0].name,'Seattle, WA')
  await done(dialog)
  assert.deepEqual(data().events[0],{...before,journalPlace:'Seattle, WA',journalPin:bridge.places[0]})
  dialog=await openPlace()
  change(dialog,'')
  await done(dialog)
  assert.equal(data().events[0].journalPlace,'')
  assert.ok(!data().events[0].journalPin)
  dialog=await openPlace()
  change(dialog,'New address')
  await done(dialog)
  assert.equal(data().events[0].journalPlace,'New address')
})

for (const phone of [false,true]) test('Timeline date and time only, phone='+phone, async t=>{
  const {select,click,remote,data,bridge}=await screen(t,phone)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTime:'10:20',people:'Alex',entryTags:'Walk',journalPlace:'Home'}))
  const before=copy(data().events[0])
  const w=select('main').ownerDocument.defaultView
  w.HTMLDialogElement.prototype.close=function(){
    this.open=false
    this.dispatchEvent(new w.Event('close'))
  }
  async function openDate(){
    const stamp=select('.le-date button[data-value="first"]')
    assert.equal(stamp.dataset.do,'quick-date')
    stamp.querySelector('.le-story-time').click()
    const dialog=stamp.closest('.le-story').querySelector('.le-story-heading + dialog.le-date-only[open]')
    assert.ok(dialog)
    assert.equal(dialog.classList.contains('lp-browser'),false)
    assert.notEqual(dialog.ownerDocument.activeElement,dialog.querySelector('[name=date]'))
    assert.equal(select('#le-editor'),null)
    assert.deepEqual([...dialog.querySelectorAll('input,button')].map(el=>el.name||el.textContent),
      ['Cancel','Done','date','entryTime'])
    const [date,time]=dialog.querySelectorAll('input')
    assert.equal(date.value,before.date)
    assert.equal(time.value,before.entryTime)
    return {dialog,date,time,done:dialog.querySelector('.le-date-actions button:last-child')}
  }
  const first=await openDate()
  first.time.value='12:30'
  first.dialog.querySelector('button').click()
  assert.equal(bridge.pushes.length,0)
  const {dialog,date,time,done}=await openDate()
  date.value=''
  done.click()
  assert.match(dialog.querySelector('[role=alert]').textContent,/valid date/)
  date.value='2024-04-10'
  time.value=''
  done.click()
  assert.match(dialog.querySelector('[role=alert]').textContent,/valid time/)
  assert.equal(bridge.pushes.length,0)
  time.value='16:45'
  done.click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(dialog.open,false)
  assert.deepEqual(data().events[0],{...before,date:'2024-04-10',entryTime:'16:45'})
})

for (const tool of ['read','quick-more']) {
  test('Timeline inline control '+tool,async t=>{
    const {select,click,remote,data}=await screen(t,true)
    await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',entryTime:'10:20'}))
    const w=select('main').ownerDocument.defaultView
    w.HTMLDialogElement.prototype.show=function(){this.open=true}
    w.HTMLDialogElement.prototype.close=function(){this.open=false}
    await click(tool,'first')
    const form=select('.le-stream .le-inline-story #le-editor')
    assert.equal(form.closest(".le-story"),null,"The editor must not inherit the narrow Timeline date column")
    assert.ok(form)
    assert.equal(select('.le-stream .le-filters'),null)
    assert.equal(select('dialog.lp-browser'),null)
    if (tool!=='read') assert.equal(select('[data-page='+tool.slice(6)+']').getAttribute('aria-expanded'),'true')
    const title=form.elements.title
    title.value='Temporary'
    title.dispatchEvent(new w.Event('input',{bubbles:true}))
    for(const key of ['tags','people','more','date','format']){
      select('[data-page='+key+']').click()
      assert.equal(select('#le-editor'),form)
      assert.equal(select('dialog[open]'),null)
    }
    await click('save')
    assert.equal(data().events[0].title,'Temporary')
    assert.equal(select('#le-editor'),null)
    assert.ok(select('.le-stream .le-story'))
  })
}

for (const phone of [true,false]) test('Timeline body saves in place and keeps scroll '+phone, async t=>{
  const {select,click,remote,data,bridge}=await screen(t,phone)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',entryTime:'10:20'}))
  const box=select('[data-timeline-body="first"]')
  const w=box.ownerDocument.defaultView
  select('#le-scroll').scrollTop=274
  box.focus()
  box.innerHTML='<div>First <strong>word</strong></div><ul><li>Second</li></ul>'
  box.dispatchEvent(new w.Event('input',{bubbles:true}))
  let pendingBanner
  bridge.beforePush=()=>{ pendingBanner=select('#le-banner').textContent }
  await click('save','first')
  assert.equal(pendingBanner,'')
  assert.match(select('#le-status').textContent,/Saved on this device/)
  assert.equal(data().events[0].notes,'First word\nSecond')
  assert.equal(select('#le-scroll').scrollTop,274)
  assert.equal(select('[data-timeline-body="first"] strong').textContent,'word')
  assert.equal(select('[data-timeline-body="first"] li').textContent,'Second')
})

test('Timeline formatting from the toolbar works without a prior click in the body',async t=>{
  const {select,click,remote}=await screen(t,false)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',entryTime:'10:20',notes:'one\n\ntwo'}))
  const box=select('[data-timeline-body="first"]')
  const doc=box.ownerDocument
  const html=box.innerHTML
  let hits=0
  doc.execCommand=name=>{ if(name==='insertOrderedList') hits++; return true }
  await click('quick-style-insertOrderedList','first')
  assert.equal(doc.activeElement,box)
  assert.equal(box.innerHTML,html)
  assert.equal(hits,1)
  assert.equal(select('.le-inline-story'),null)
})

for (const phone of [true,false]) test('open Timeline receives photo changes without resume and preserves typing '+phone,async t=>{
  const {bridge,select,cache}=await screen(t,phone)
  assert.equal(bridge.interval,200)
  bridge.publish(d=>Object.assign(d.events[0],{entryType:'journal',entryTime:'10:20',entryTags:'Walk',journalFiles:[photoFile]}))
  await bridge.tick()
  assert.ok(select('[data-media="'+photoFile+'"]'))
  bridge.publish(d=>{d.events[0].journalFiles=[]})
  await bridge.tick()
  assert.equal(select('[data-media="'+photoFile+'"]'),null)
  const box=select('[data-timeline-body="first"]')
  box.focus()
  box.textContent='Unsaved test'
  box.dispatchEvent(new box.ownerDocument.defaultView.Event('input',{bubbles:true}))
  bridge.publish(d=>{d.events[1].notes='Remote change'})
  await bridge.tick()
  assert.equal(cache().revision,4)
  assert.equal(select('[data-timeline-body="first"]'),box)
  assert.equal(box.textContent,'Unsaved test')
  assert.equal(bridge.pushes.length,0)
})

test('open Timeline skips hidden, unchanged and overlapping checks',async t=>{
  const {bridge,select,cache}=await screen(t,false)
  const doc=select('main').ownerDocument
  const api=doc.defaultView.webkit.messageHandlers.journal
  const send=api.postMessage.bind(api)
  const requests=[]
  api.postMessage=msg=>{requests.push(msg.op);return send(msg)}
  Object.defineProperty(doc,'hidden',{value:true,configurable:true})
  await bridge.tick()
  assert.deepEqual(requests,[])
  Object.defineProperty(doc,'hidden',{value:false})
  bridge.dashboard={server:cache().revision,rows:{}}
  await Promise.all([bridge.tick(),bridge.tick()])
  assert.deepEqual(requests,['watch'])
})
for (const phone of [true,false]) test('Timeline autosaves repeated edits without leaving the card '+phone, async t=>{
  const {select,remote,data,bridge}=await screen(t,phone)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',entryTime:'10:20'}))
  const box=select('[data-timeline-body="first"]')
  const w=box.ownerDocument.defaultView
  box.focus()
  for(const text of ['你好','Second edit','你好']){
    box.innerHTML='<div>'+text+'</div>'
    box.dispatchEvent(new w.Event('input',{bubbles:true}))
    await new Promise(resolve=>setTimeout(resolve,1100))
    assert.equal(data().events[0].notes,text)
    assert.equal(select('[data-timeline-body="first"]'),box)
    assert.equal(bridge.drafts,'{}')
  }
})

test('Timeline autosave waits for composition and retains invalid edits as drafts', async t=>{
  const {select,remote,data,bridge,click}=await screen(t,true)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',entryTime:'10:20'}))
  await click('quick-more','first')
  const title=select('#le-editor [name=title]')
  const w=title.ownerDocument.defaultView
  const fire=name=>title.dispatchEvent(new w.Event(name,{bubbles:true}))
  const idle=()=>new Promise(resolve=>setTimeout(resolve,1100))
  const original=data().events[0].title
  fire('compositionstart')
  title.value='pin'
  fire('input')
  await idle()
  assert.equal(data().events[0].title,original)
  title.value='拼'
  fire('input')
  fire('compositionend')
  await idle()
  assert.equal(data().events[0].title,'拼')
  title.value=''
  fire('input')
  await idle()
  assert.equal(data().events[0].title,'拼')
  assert.equal(JSON.parse(bridge.drafts)['edit:first'].fields.title,'')
  title.value='Finished'
  fire('input')
  await click('today')
  assert.equal(data().events[0].title,'Finished')
})

for (const phone of [true,false]) test('Timeline pins the visible story when sync inserts or removes an earlier entry '+phone, async t=>{
  const {select,remote}=await screen(t,phone)
  const scroll=select('#le-scroll')
  const proto=scroll.ownerDocument.defaultView.HTMLElement.prototype
  const bounds=proto.getBoundingClientRect
  proto.getBoundingClientRect=function(){
    if(this===scroll) return {top:60,bottom:560}
    if(!this.matches('.le-story')) return bounds.call(this)
    const top=260+this.ownerDocument.querySelectorAll('.le-story .le-open[data-value="newer"]').length*160-scroll.scrollTop
    return this.querySelector('[data-value="newer"]') ? {top:top-160,bottom:top} : {top,bottom:top+400}
  }
  scroll.scrollTop=390
  await remote(d=>d.events.unshift({...d.events[0],id:'newer',date:'2024-04-11'}))
  assert.equal(scroll.scrollTop,550)
  await remote(d=>{d.events[0].date="2024-03-30"})
  assert.equal(scroll.scrollTop,390)
})

test('open Timeline retries a late photo without another revision',async t=>{
  const {bridge,select}=await screen(t,true)
  const w=select('main').ownerDocument.defaultView
  const api=w.webkit.messageHandlers.journal
  const send=api.postMessage.bind(api)
  let attempts=0
  api.postMessage=async msg=>{
    if(msg.op!=='mediaPreview')return send(msg)
    if(!attempts++)throw Error('missing')
    return 'AQID'
  }
  bridge.publish(d=>Object.assign(d.events[0],{entryType:'journal',journalFiles:[photoFile]}))
  await bridge.tick()
  const img=select('[data-media="'+photoFile+'"] img')
  assert.ok(img.hidden)
  await new Promise(resolve=>setTimeout(resolve,350))
  assert.equal(attempts,2)
  assert.equal(img.hidden,false)
})

for (const phone of [true,false]) test('open Timeline updates neighboring photos with a live caret '+phone,async t=>{
  const {bridge,select}=await screen(t,phone)
  bridge.publish(d=>{
    for(const e of d.events.slice(0,2))Object.assign(e,{entryType:'journal',entryTime:'09:45',entryTags:'Walk',date:'2024-04-10'})
  })
  await bridge.tick()
  const box=select('[data-timeline-body="first"]')
  box.focus()
  const doc=box.ownerDocument
  const photo='[data-media="'+photoFile+'"]'
  for(const files of [[photoFile],[]]){
    bridge.publish(d=>{d.events[1].journalFiles=files})
    await bridge.tick()
    assert.equal(Boolean(select(photo)),!!files.length)
    assert.equal(doc.activeElement,box)
    assert.ok(select('[data-timeline-body="sheet-import-3"]'))
    assert.equal(doc.querySelectorAll('.le-stream').length,1)
  }
})

for (const phone of [true,false]) test('Daily review Return and saved soft breaks create separate bullets '+phone, async t=>{
  const {select,remote,data,click}=await screen(t,phone)
  const notes='What challenged me?\n下午工作\n晚上聊天\n• 阅读'
  const noteFormat='rich1:'+JSON.stringify([null,null,['',[[4,1]],true],['',[[4,0]],true]])
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTime:'20:09',entryTags:'A',focusDate:d.events[0].date,notes,noteFormat}))
  const check=box=>{
    assert.deepEqual(Array.from(box.querySelectorAll('[data-review-answer]'),el=>el.dataset.reviewAnswer),
      ['bullet','bullet','marked'])
    assert.equal(box.querySelector('strong').textContent,'晚上聊天')
  }
  check(select('[data-timeline-body="first"]'))
  await click('read','first')
  const box=select('.le-detail .le-rich'), doc=box.ownerDocument, w=doc.defaultView
  check(box)
  w.getSelection().collapse(box.children[1].firstChild,4)
  doc.execCommand=cmd=>assert.fail(cmd)
  for (const event of [
    new w.KeyboardEvent('keydown',{key:'Enter',cancelable:true}),
    new w.InputEvent('beforeinput',{inputType:'insertParagraph',cancelable:true})
  ]) assert.equal(box.dispatchEvent(event),true)
  const row=doc.createElement('div')
  row.textContent='新内容'
  box.append(row)
  box.dispatchEvent(new w.Event('input',{bubbles:true}))
  assert.equal(row.dataset.reviewAnswer,'bullet')
  await click('save')
  assert.equal(data().events[0].notes,notes+'\n新内容')
  await click('read','first')
  assert.equal(select('.le-detail .le-rich').lastChild.dataset.reviewAnswer,'bullet')
})

for (const phone of [true,false]) test('Timeline displays review formatting before focus '+phone, async t=>{
  const {select,remote,data}=await screen(t,phone)
  const notes='What went well today?\n完成intention\n\nWhat challenged me?\n下午工作'
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',focusDate:d.events[0].date,notes}))
  const box=select('[data-timeline-body="first"]')
  assert.deepEqual(Array.from(box.querySelectorAll('[data-review-icon]'),el=>el.dataset.reviewIcon),['🌟','⛰️'])
  assert.equal(box.querySelectorAll('[data-review-answer="bullet"]').length,2)
  assert.equal(data().events[0].notes,notes)
})

test('open Timeline immediately saves a photo unlink without a typing pause',async t=>{
  const {select,click,remote,data}=await screen(t,true)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',entryTime:'10:20',journalFiles:[photoFile]}))
  await click('quick-more','first')
  select('.page-previews .le-unlink').click()
  for(let i=0;i<25 && data().events[0].journalFiles?.length;i++)
    await new Promise(resolve=>setTimeout(resolve,10))
  assert.equal(data().events[0].journalFiles?.length || 0,0)
  assert.ok(select('.le-stream #le-editor'))
})

test('open Timeline shows the received preview before the original without pulling the journal',async t=>{
  const {bridge,select,cache}=await screen(t,false)
  const api=select('main').ownerDocument.defaultView.webkit.messageHandlers.journal
  const send=api.postMessage.bind(api)
  const requests=[]
  api.postMessage=async msg=>{
    requests.push(msg.op)
    if(msg.op==='mediaPreview')throw Error('missing')
    return send(msg)
  }
  bridge.publish(d=>Object.assign(d.events[0],{entryType:'journal',journalFiles:[photoFile]}))
  Object.assign(bridge.dashboard,{index:0,event:{...cache().data.events[0],entryType:'journal',journalFiles:[photoFile]},name:photoFile,preview:'AQID'})
  await bridge.tick()
  assert.equal(requests.includes('pull'),false)
  assert.equal(select('[data-media] img').hidden,false)
  assert.match(select('[data-media] img').src,/AQID$/)
})

for (const phone of [false,true]) test('Untagged Review filters older memories and preserves manual life areas '+phone,async t=>{
  const {remote,select,click,action,data}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Checkup',area:'Health'}]
    d.events[0].areas=['Health','Social']
    d.events[1].tags='google sheet, health'
    d.events[2].entryType='journal'
    d.events.push({...d.events[0],id:'archived',archived:true})
  })
  const original=copy(data())
  await click('areas')
  await click('tagManager')
  assert.match(action('untagged').textContent,/\(3\)/)
  await click('untagged')
  for (const name of lifeAreaOrder) {
    const button=action('urArea',name)
    assert.ok(button.querySelector('.le-area-symbol'))
    assert.ok(button.textContent.includes(name))
  }
  await click('urArea','Career')
  assert.ok(!action('read','first'))
  await click('urArea','')
  assert.ok(action('read','older'))
  await click('urArea','Health')
  assert.ok(action('read','first'))
  assert.ok(!action('read','older'))
  await click('urTags','sheet-import-3')
  const dialog=select('dialog.lp-browser[open]')
  Array.from(dialog.querySelectorAll('.lp-groups button')).find(b=>b.textContent==='Checkup').click()
  await dialog.querySelector('.lp-top button:last-child').onclick()
  await new Promise(resolve=>setImmediate(resolve))
  await click('urArea','Social')
  assert.ok(action('read','first'))
  assert.ok(action('read','older'))
  assert.ok(!action('read','sheet-import-3'))
  const expected=copy(original)
  expected.events[1].entryTags='Checkup'
  assert.deepEqual(data(),expected)
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),original)
})

test('open Timeline recovers a suspended watch and ignores its late reply',async t=>{
  const {bridge,select}=await screen(t,true)
  const w=select('main').ownerDocument.defaultView
  const api=w.webkit.messageHandlers.journal
  const send=api.postMessage.bind(api)
  let release, count=0, now=w.Date.now()
  w.Date.now=()=>now
  api.postMessage=async msg=>{
    if(msg.op==='watch' && ++count===1) return new Promise(resolve=>{release=resolve})
    return send(msg)
  }
  const stalled=bridge.tick()
  await bridge.tick()
  assert.equal(count,1)
  now+=13000
  bridge.publish(data=>{data.events[0].journalFiles=[photoFile]})
  await bridge.tick()
  assert.equal(count,2)
  assert.ok(select('[data-media]'))
  release({status:200,value:{server:1}})
  await stalled
  assert.ok(select('[data-media]'))
})
for (const phone of [true,false]) test('open Timeline updates a visible photo without replacing the card '+phone,async t=>{
 const {bridge,remote,select,cache}=await screen(t,phone)
 await remote(d=>Object.assign(d.events[0],{entryType:'journal',journalFiles:[]}))
 const w=select('main').ownerDocument.defaultView
 w.lifeFastCache=true
 w.HTMLImageElement.prototype.decode=async()=>{}
 const api=w.webkit.messageHandlers.journal, send=api.postMessage.bind(api)
 let writes=0
 api.postMessage=async msg=>{
  if(msg.op==='mediaPreview')throw Error('missing')
  if(msg.op==='write'){
   assert.equal(typeof msg.serialized,'string')
   assert.equal(!!select('[data-media]'),writes===0)
   writes++
  }
  return send(msg)
 }
 for(const files of [[photoFile],[]]){
  bridge.publish(d=>{d.events[0].journalFiles=files})
  Object.assign(bridge.dashboard,{index:0,event:{...cache().data.events[0],journalFiles:files},name:photoFile,preview:'AQID'})
  await bridge.tick()
  assert.equal(!!select('[data-media]'),!!files.length)
  assert.deepEqual(copy(cache().data.events[0].journalFiles),files)
 }
 assert.equal(writes,2)
})

for (const phone of [true, false]) test('Timeline preserves the lesson without a reflection shortcut phone=' + phone, async t => {
  const {select, remote, data} = await screen(t, phone)
  await remote(d => Object.assign(d.events[0], {people: '', lesson: 'Keep this reflection'}))
  const card = select('.le-story [data-do="read"][data-value="first"]').closest('.le-story')
  assert.equal(card.querySelector('.le-insight'), null)
  assert.equal(data().events[0].lesson, 'Keep this reflection')
})

test('Mac Timeline omits the Tags menu and empty toolbar',async t=>{
  const {select}=await screen(t,false,undefined,undefined,true)
  assert.equal(select('#le-journal').dataset.view,'timeline')
  assert.equal(select('details[data-group=tags], .lc-timeline-tools, .le-tag-review'),null)
})

for (const phone of [false, true]) test('Timeline hashtag search saves the original tag name, phone=' + phone, async t => {
  const {select, click, remote, data, bridge} = await screen(t, phone, undefined, undefined, !phone)
  await remote(d => {
    d.tagCatalog = [{name:'Travel', area:'Intellectual'}, {name:'散步', area:'Intellectual'}]
    Object.assign(d.events[0], {entryType:'journal', entryTags:'散步'})
  })
  await click('quick-tags','first')
  const dialog = select('dialog.lp-browser[open]')
  const search = dialog.querySelector('input[type=search]')
  const heading = dialog.querySelector('.lp-groups h2')
  assert.equal(dialog.querySelector('nav button:nth-child(2)').textContent, 'Intellectual')
  assert.equal(heading.textContent, 'Intellectual')
  assert.equal(heading.style.getPropertyValue('--area'), heading.querySelector('svg').getAttribute('fill'))
  function results(term) {
    search.value = term
    search.dispatchEvent(new search.ownerDocument.defaultView.Event('input', {bubbles:true}))
    return [...dialog.querySelectorAll('.lp-groups button[title]')].map(button => button.title)
  }
  assert.deepEqual(results('#rAV'), ['Travel'])
  assert.deepEqual(results('＃步'), ['散步'])
  assert.deepEqual(results('  #Travel'), ['Travel'])
  assert.equal(bridge.pushes.length, 0)
  dialog.querySelector('button[title="Travel"]').click()
  dialog.querySelector('.lp-top button:last-child').click()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(data().events[0].entryTags.split(', ').sort(), ['Travel','散步'])
  await click('quick-tags','first')
  assert.equal(select('dialog[open] button[title="Travel"]').getAttribute('aria-pressed'), 'true')
})

for (const phone of [false,true]) test('Timeline single click renames only the title phone='+phone, async t => {
  const {remote,click,select,data} = await journalScreen(t,phone)
  await remote(d => d.events.push({id:'sample',entryType:'journal',entryTime:'14:47',entryTags:'Walk',title:'每日回顾 · December 31, 2026',notes:'Note',date:'2024-04-11',area:'Health'}))
  await click('timeline')
  const w = select('main').ownerDocument.defaultView
  w.lifeMacPicker = !phone
  const before = copy(data().events.find(x=>x.id==='sample'))
  const title = () => select('.le-open[data-value=sample]')
  const hit = detail => title().dispatchEvent(new w.MouseEvent('click',{bubbles:true,detail}))
  for (const key of ['Escape','Enter']) {
    hit(1)
    assert.equal(w.document.activeElement.getAttribute("aria-label"),"Rename entry title")
    const field = select('[aria-label="Rename entry title"]')
    assert.equal(field.tagName,'TEXTAREA')
    assert.equal(field.selectionStart,0)
    assert.equal(field.value,'每日回顾 · December 31, 2026')
    assert.equal(select('#le-editor'),null)
    field.value = '中文 New'
    if (phone) {
      field.blur()
      select('.le-title-rename button:'+(key==='Escape'?'first-of-type':'last-of-type')).click()
    } else field.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true}))
    await new Promise(resolve=>setTimeout(resolve,60))
    const expected = key==='Escape' ? '每日回顾 · December 31, 2026' : '中文 New'
    assert.equal(title().textContent,expected)
    assert.deepEqual(copy(data().events.find(x=>x.id==='sample')),{...before,title:expected})
  }
  const body = select('[data-timeline-body="sample"]')
  body.focus()
  assert.ok(select('#le-editor'))
  body.innerHTML = '<div>Edited note</div>'
  body.dispatchEvent(new w.Event('input',{bubbles:true}))
  hit(1)
  await new Promise(resolve=>setTimeout(resolve,60))
  assert.equal(data().events.find(x=>x.id==='sample').notes,'Edited note')
  const field = select('[aria-label="Rename entry title"]')
  assert.equal(field.value,'中文 New')
  field.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
  assert.equal(title().textContent,'中文 New')
  await click('quick-more','sample')
  assert.ok(select('.le-inline-story #le-editor'))
})

test('Mac Timeline photo persists while its compact preview is still rendering',async t=>{
  const {select,click,remote,bridge,cache}=await screen(t,false)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',entryTime:'10:20'}))
  const w=select('main').ownerDocument.defaultView
  w.lifeMacPicker=w.lifeFastCache=true
  w.HTMLDialogElement.prototype.show ??= function(){ this.open=true }
  const api=w.webkit.messageHandlers.journal, send=api.postMessage.bind(api)
  let resolvePreview, requests=0
  const preview=new Promise(resolve=>{resolvePreview=resolve})
  api.postMessage=async msg=>{
    if(msg.op==='pickAttachment')return {name:photoFile,selected:String(Date.now())}
    if(msg.op==='mediaPreview' && msg.compact){ requests++; return preview }
    return send(msg)
  }
  await click('quick-more','first')
  select('[data-page=photo]').click()
  select('.page-capture .choose').click()
  for(let i=0;i<50 && !cache().pending.length;i++)await new Promise(r=>setTimeout(r,10))
  assert.equal(requests,1)
  assert.equal(cache().pending.length,1)
  assert.equal(bridge.pushes.length,0)
  resolvePreview('YWJj')
  for(let i=0;i<50 && !bridge.change;i++)await new Promise(r=>setTimeout(r,10))
  assert.equal(bridge.change?.name,photoFile)
  assert.equal(bridge.change?.preview,'YWJj')
  assert.equal(requests,1)
})

for (const phone of [true,false]) test('Memory opens the full Timeline, phone='+phone, async t => {
  const {click,select,remote,data} = await screen(t,phone,undefined,undefined,!phone)
  await remote(d => Object.assign(d.events[0], {entryType:'journal',entryTags:'Walk',entryTime:'10:20'}))
  const card = () => select('[data-timeline-body="first"]').closest('.le-story')
  const screenParts = () => ['.le-top','nav','#le-heading','.le-stream'].map(q => select(q).outerHTML)
  const expected = screenParts()
  await click('read','first')
  select('.le-saved-links').open = true
  await click('memoryDetail','first')
  assert.deepEqual(screenParts(),expected)
  assert.equal(select('#le-journal').dataset.view,'timeline')
  assert.equal(select('#le-journal').hasAttribute('data-child'),false)
  assert.equal(select('#le-editor,.le-inline-story,.le-memory-actions'),null)
  await click('quick-more','first')
  assert.ok(select('.le-saved-links [data-do=growthMark]'))
  assert.ok(select('#le-editor'))
  await click('back')
  const box = select('[data-timeline-body="first"]')
  box.focus()
  box.textContent='Edited in Memory'
  box.dispatchEvent(new box.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await click('save')
  assert.match(data().events[0].notes,/Edited in Memory/)
  assert.equal(select('#le-editor'),null)
  assert.equal(card().querySelector('[data-timeline-body]').textContent.trim(),'Edited in Memory')
})

for (const phone of [true,false]) test('Search opens the correct Timeline month and seasonal banner, phone='+phone,async t=>{
  const {select,click,remote}=await screen(t,phone,undefined,undefined,!phone)
  await remote(d=>{
    Object.assign(d.events[2],{entryType:'journal',date:'2021-12-03'})
    d.events.push({...d.events[2],id:'neighbor',title:'Another memory',date:'2021-12-04'})
  })
  const canvas=select('#le-cover canvas'), w=canvas.ownerDocument.defaultView
  Object.defineProperty(canvas,'clientWidth',{value:390})
  let season
  w.paint=(_,value)=>{season=value}
  await click('search')
  const q=select('#le-query')
  q.value='Dinner together'
  q.dispatchEvent(new w.Event('input',{bubbles:true}))
  await click('read','older')
  await new Promise(resolve=>w.requestAnimationFrame(resolve))
  assert.equal(season,'winter')
  assert.equal(select('#le-period').value,'2021-12')
  assert.ok(select('nav [data-do=timeline][aria-current=page]'))
  assert.ok(select('[data-timeline-body=older]'))
  assert.ok(select('[data-timeline-body=neighbor]'))
  assert.equal(select('[data-timeline-body=first]'),null)
})

for (const phone of [false,true]) for (const kind of ['year','event','daily','monthly']) {
  test('Search edits existing Timeline row '+kind+' phone='+phone, async t=>{
    const {click,select,data,remote}=await screen(t,phone,undefined,undefined,!phone)
    const id=kind==='year'?'sheet-import-3':'first'
    if (kind==='daily'||kind==='monthly') await remote(d=>{
      const e=d.events[0]
      Object.assign(e,{entryType:'journal',entryTime:'11:10',entryTags:'Walk'},
        kind==='daily'?{focusDate:e.date}:{reviewPeriod:{kind:'Monthly',label:'April',start:'2024-04-01',end:'2024-04-30'}})
    })
    const current=()=>copy(data().events.find(x=>x.id===id))
    const original=current()
    await click('search')
    await click('read',id)
    const body=()=>select('[data-timeline-body="'+id+'"]')
    const box=body()
    assert.ok(box)
    if(kind==='year') assert.equal(box.closest('article').querySelector('time').textContent,'2020')
    box.focus()
    assert.equal(body(),box)
    assert.equal(select('.le-inline-story'),null)
    box.textContent='Updated walk'
    box.dispatchEvent(new box.ownerDocument.defaultView.Event('input',{bubbles:true}))
    await click('save')
    assert.equal(current().notes,'Updated walk')
    if(kind==='year'||kind==='event') assert.deepEqual(current(),{...original,notes:'Updated walk'})
    assert.equal(body().textContent,'Updated walk')
    if(kind==='year'){
      await click('quick-date',id)
      assert.ok(select('[name=exactDate]'))
      assert.equal(select('.le-memory-strip [data-page=date]').textContent,'2020')
      assert.ok(select('.le-memory-strip [data-page=areas]'))
    }
  })
}

for (const phone of [false,true]) test('Annual review grouping and original tags '+phone, async t=>{
  const {bridge,select,click,data}=await screen(t,phone,undefined,undefined,!phone)
  bridge.publish(d=>{
    d.events.push({id:'sheet-import-99',area:'Health',areas:['Social'],date:'2020-12-31',
      sourceColumn:'Sleep',entryTags:'Sleep, Habit',notes:'睡眠平均分：80'})
    d.events.push({id:'sheet-import-98',area:'Career',date:'2019-12-31',notes:'Previous year'})
  })
  await bridge.tick()
  const original=copy(data().events)
  for(const year of ['2019','2020']){
    changeControl(select('#le-period'),year+'-00')
    assert.equal(select('.le-stream').querySelectorAll('[data-do=annual]').length,1)
    assert.equal(select('.le-stream [data-do=read]'),null)
    assert.match(select('.le-stream').textContent,new RegExp(year+' Annual Review'))
  }
  await click('annual','2020')
  assert.deepEqual([...select('.annual-areas').children].map(b=>b.dataset.value),lifeAreaOrder)
  assert.deepEqual([...select('.annual-areas').children].map(b=>b.textContent),lifeAreaOrder)
  assert.equal(select('.annual-review').querySelectorAll('details').length,2)
  assert.match(select('.annual-review').textContent,/Sleep · Habit/)
  assert.equal(select('.annual-stats strong').textContent,'80')
  const colors=[...select('.annual-areas').children].map(b=>b.style.getPropertyValue('--area-accent'))
  assert.equal(new Set(colors.filter(Boolean)).size,12)
  assert.equal(colors[lifeAreaOrder.indexOf('Health')],'#4da888')
  await click('annualToggle')
  assert.equal(select('.annual-review').querySelectorAll('details[open]').length,2)
  await click('annualArea','Social')
  assert.equal(select('.annual-review h3 .area-name').style.getPropertyValue('--area-accent'),'#e25f73')
  assert.equal(select('.annual-review').querySelectorAll('details').length,1)
  assert.deepEqual(copy(data().events),original)
  await click('read','sheet-import-99')
  assert.ok(select('[data-timeline-body="sheet-import-99"]'))
  assert.equal(select('[data-timeline-body="sheet-import-3"]'),null)
})

for (const phone of [false,true]) test('Tag Explorer keeps shared children under each parent '+phone,async t=>{
  const {click,select,remote}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Work'},{name:'Study'},{name:'Books',parents:['Study','Work']}]
    Object.assign(d.events[0],{entryType:'journal',entryTags:'Books'})
  })
  await click('areas')
  await click('search')
  await click('searchScope','Tag')
  await click('browseTags')
  const search=select('#te-search')
  search.value='books'
  search.dispatchEvent(new search.ownerDocument.defaultView.Event('input',{bubbles:true}))
  const visible=[...select('.te-tree').querySelectorAll('.te-option:not([hidden])')]
  assert.deepEqual(visible.map(el=>el.dataset.value),['study','books','work','books'])
  await click('tePick','books')
  assert.equal(select('.te-tree').querySelectorAll('[aria-pressed=true]').length,2)
})

for (const phone of [false, true]) test('toolbar search stays universal on Timeline and People '+phone, async t => {
  const {click, select, action} = await screen(t, phone)
  for (const page of ['timeline', 'people']) {
    await click(page)
    const button = select('.le-tools [data-do="search"]')
    assert.equal(button.getAttribute('aria-label'), 'Search journal')
    button.click()
    assert.equal(action('searchScope','All').getAttribute('aria-pressed'), 'true')
    assert.deepEqual(Array.from(button.ownerDocument.querySelectorAll('[data-do="searchScope"]'), el => el.textContent.trim()),
      ['All', 'Content', 'Life Areas', 'Tag', 'Person', 'Year'])
    await click('searchScope','Tag')
    await click('browseTags')
    assert.ok(select('.te-tree'))
    await click('back')
  }
  assert.ok(!action('search','person'))
  assert.ok(select('#le-people-filter'))
})

for (const phone of [false,true]) test('Explicit parent without children '+phone,async t=>{
  const {remote,click,select,data}=await screen(t,phone)
  const name='Health Knowledge'
  await remote(d=>{d.tagCatalog=[{name,area:'Health'},{name:'Solo',area:'Health'}]})
  const before=copy(data())
  await click('areas')
  await click('tagManager')
  await click('tmSelect',name)
  await click('tmDesignation')
  assert.deepEqual(data(),before)
  await click('tmApply')
  const after=copy(before)
  after.tagCatalog[0].isParent=true
  assert.deepEqual(data(),after)
  await click('tmStart')
  const set=(id,value)=>{
    const el=select('#tm-'+id+'-filter')
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  set('area','Health')
  assert.ok(select('#tm-parent-filter option[value="p:health knowledge"]'))
  set('parent','none')
  assert.equal(select('.tm-item[data-value="Health Knowledge"]').hidden,true)
  assert.equal(select('.tm-item[data-value="Solo"]').hidden,false)
  set('parent','')
  await click('tmSelect',name)
  await click('tmDesignation')
  await click('tmApply')
  assert.deepEqual(data(),before)
  await click('tmUndo')
  await click('tmApply')
  assert.deepEqual(data(),after)
})

for(const phone of [true,false]) test('Social Circles in Relationships '+phone,async t=>{
  const {remote,click,select,action}=await screen(t,phone,undefined,undefined,!phone)
  await remote(d=>{
    d.tagCatalog=['BFSU','HOA'].map(name=>({name,area:'Social',parents:['Social Circles']}))
    d.tagCatalog.push({name:'Social Circles',area:'Social'},{name:'Reunion',area:'Social',parents:['BFSU']})
    d.events[2].entryTags='Reunion, BFSU'
    d.events[3].entryTags='HOA'
  })
  await click('people')
  await click('rcOptions')
  const circles=select('.rc-circles')
  assert.match(circles.textContent,/BFSU · 1 memory/)
  assert.match(circles.textContent,/HOA · 0 memories/)
  assert.match(circles.textContent,/Test person/)
  assert.equal(circles.querySelector('[data-rename-option]'),null)
  assert.ok(action('rcRenameOption','Student'))
  await click('read','older')
  assert.ok(select('main').textContent.includes('Dinner together'))
})

test('Mission statement saves and reopens from Life Vision',async t=>{
  const {click,select,field,data}=await screen(t,false)
  await click('dashboard')
  await click('vision','statement')
  await click('pvEdit','principle-mission')
  field('title','Help families find a home.')
  await click('pvSave')
  assert.equal(data().valuesLibrary['principle-mission'].title,'Help families find a home.')
  await click('pvEdit','principle-mission')
  assert.equal(select('[name=title]').value,'Help families find a home.')
})

test('Strategy follows its goal through editing, history and daily focus',async t=>{
  const {click,select,field,data}=await screen(t,false)
  await openDashboardTools(click)
  await click('legacyTool',['vision','goals'])
  await click('vision','Ten years')
  await click('goalEdit','')
  field('title','Own my time')
  await click('goalSave')
  const id=Object.keys(data().goals)[0]
  assert.equal(data().goals[id].horizon,'Ten years')
  await openDashboardTools(click)
  await click('legacyTool',['strategies'])
  await click('goalEdit',id)
  field('strategy','Remove repetitive work')
  await click('goalSave')
  assert.equal(select('.lc-strategy').textContent,'Remove repetitive work')
  await click('goalEdit',id)
  field('strategy','Automate <reports>')
  await click('goalSave')
  assert.equal(data().goals[id].history[0].strategy,'Remove repetitive work')
  await openDashboardTools(click)
  await click('legacyTool',['vision','goals'])
  await click('goalDay',id)
  field('title0','Choose one report to automate')
  await click('fwSave')
  await openOldResults(click)
  assert.match(select('.lc-plan-trace').textContent,/Automate <reports>/)
})

for(const phone of [true,false]) test('Career Circles show distinct people and filter memories '+phone,async t=>{
  const {remote,click,select,bridge}=await screen(t,phone,undefined,undefined,!phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Home Home Hooray',area:'Career'},{name:'Coaching',isParent:true,area:'Career'},
      ...['Buyer','Cold Caller','Vendor'].map(name=>({name,area:'Career',parents:['Home Home Hooray']})),
      {name:'Call review',area:'Career',parents:['Cold Caller']}]
    d.events[0].entryTags='Call review, Cold Caller'
    d.events[2].entryTags='Buyer'
    d.events[2].people='Test person, Another'
    d.events[3].entryTags='Vendor'
  })
  await click('people')
  await click('rcOptions')
  const group=select('#rc-career-1')
  assert.match(group.textContent,/Home Home Hooray · 2 people/)
  assert.equal(group.querySelectorAll('.rc-career-person').length,2)
  group.open=true
  const filter=tag=>click('rcCareerFilter',group.querySelector('[data-tag="'+tag+'"]').dataset.value)
  await filter('cold caller')
  assert.match(group.querySelector('.rc-caption').textContent,/1 person mentioned · 1 memory/)
  await filter('vendor')
  assert.match(group.querySelector('.rc-caption').textContent,/No people mentioned · 0 memories/)
  const search=select('#rc-career-search')
  search.value='another'
  search.dispatchEvent(new search.ownerDocument.defaultView.Event('input',{bubbles:true}))
  assert.ok(group.open&&!group.hidden&&select('#rc-career-0').hidden)
  assert.equal(group.querySelectorAll('.rc-career-person:not([hidden])').length,2)
  assert.equal(bridge.pushes.length,0)
  await click('person','Test person')
  assert.match(select('main').textContent,/Shared memories/)
})

test('Mac full journal context menu targets the selected text with six toolbar buttons',async t=>{
  const {remote,click,select,bridge}=await screen(t,false,undefined,undefined,true)
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',notes:'中文\nWalk'}))
  await click('read','first')
  const box=select('.le-detail .le-note-editor'), doc=box.ownerDocument
  const calls=[]
  doc.execCommand=name=>{calls.push([name,doc.getSelection().toString()]);return true}
  box.tabIndex=0
  box.focus()
  assert.equal(box.previousElementSibling.children.length,6)
  for (const index of [0,1,2,3]) {
    const range=doc.createRange()
    range.selectNodeContents(box)
    doc.getSelection().removeAllRanges()
    doc.getSelection().addRange(range)
    box.firstChild.dispatchEvent(new doc.defaultView.MouseEvent('contextmenu',{bubbles:true}))
    assert.equal(bridge.timelineContext,true)
    doc.getSelection().removeAllRanges()
    doc.defaultView.lifeTimelineFormat(index)
  }
  assert.deepEqual(calls,[['formatBlock','中文Walk'],['insertUnorderedList','中文Walk'],
    ['insertOrderedList','中文Walk'],['insertParagraph','']])
})

for(const phone of [true,false]) test('12-week plans keep cycles and tactic schedules independent '+phone,async t=>{
  const {click,field,select,bridge,data,action}=await screen(t,phone)
  const before=copy(data())
  await openDashboardTools(click)
  await click('vision','statement')
  await click('twelveWeekPlan')
  assert.equal(bridge.pushes.length,0)
  await click('twDates')
  field('start','2026-12-28')
  await click('twSave')
  assert.match(select('#le-heading').textContent,/Mar 21, 2027/)
  await click('twGoal')
  assert.equal(select('#tw-form select').value,'')
  field('goalType','Business')
  field('title','Read <more>')
  await click('twSave')
  const cycle=()=>Object.values(data().twelveWeekPlans)[0]
  const goal=()=>cycle().goals[0]
  const id=goal().id
  assert.match(select('.tw-plan').textContent,/Business Goal(?! \d)/)
  await click('twGoal',id)
  assert.equal(select('#tw-form select').value,'Business')
  assert.equal(select('#tw-form [name=area]').options.length,13)
  field('area','Intellectual')
  field('goalType','Personal')
  await click('twSave')
  assert.match(select('.tw-plan').textContent,/Personal Goal(?! \d)/)
  await click('twTactic',id)
  assert.equal(goal().area,'Intellectual')
  field('title','Read after breakfast')
  assert.equal(select('#tw-form [name=frequency], #tw-form [name=count], #tw-form [name=all]'),null)
  assert.equal(select('#tw-form').querySelectorAll('[name=week][type=checkbox]').length,12)
  await click('twSave')
  assert.match(select('#tw-form .le-error').textContent,/Choose/)
  for(const n of [2,6])select('[name=week][value="'+n+'"]').click()
  await click('twSave')
  const tactic=goal().tactics[0]
  assert.deepEqual(tactic.weeks,[2,6])
  assert.equal(select('.tw-row small').textContent,'Weekly · Weeks 2, 6')
  await click('twTactic',id+':'+tactic.id)
  const checked=select('#tw-form').querySelectorAll('[name=week]:checked')
  assert.deepEqual(Array.from(checked,input=>input.value),['2','6'])
  for(const input of checked)input.click()
  select('[name=week][value="8"]').click()
  await click('twSave')
  assert.deepEqual(goal().tactics[0].weeks,[8])
  assert.equal(goal().tactics[0].count,undefined)
  assert.equal(select('.tw-plan .tw-picker'),null)
  await click('twNext')
  assert.equal(select('[name=start]').value,'2027-03-29')
  field('start','2027-03-20')
  await click('twSave')
  assert.match(select('#tw-form .le-error').textContent,/overlap/)
  field('start','2027-03-29')
  await click('twSave')
  assert.equal(action('twGoal',id),null)
  assert.equal(select('.tw-plan summary').textContent,'Switch plan')
  await click('twSelect',cycle().id)
  assert.match(select('.tw-plan').textContent,/Read <more>/)
  assert.doesNotMatch(select('.tw-plan').textContent,/measurement|scorecard/i)
  await click('twGoal',id)
  assert.equal(select('#tw-form [name=area]').value,'Intellectual')
  field('title','Discard')
  await click('back')
  assert.equal(goal().title,'Read <more>')
  const {twelveWeekPlans,...rest}=data()
  assert.equal(Object.keys(twelveWeekPlans).length,2)
  assert.deepEqual(rest,before)
})

for (const phone of [true,false]) test('People manages the Relationships tag branch '+phone,async t=>{
  const {remote,click,select,action,field,data}=await screen(t,phone)
  await remote(d=>{
    d.tagCatalog=[{name:'Relationships',area:'Social'},
      ...['Stranger','Colleague','Teacher & Student','Friend'].map(name=>({name,area:'Social',parents:['Relationships']})),
      {name:'Work',area:'Career'},{name:'Seller',area:'Career',parents:['Work']}]
    d.relationshipOptions={'label:client':{key:'Client',name:'Seller',removed:false},
      'label:student':{key:'Student',name:'Student',removed:true}}
    d.relationships={p:{id:'p',kind:'circle',person:'Pat',group:'Colleagues',date:'2026-01-01'}}
    d.events[0].entryTags='Teacher & Student, Colleague, Seller'
  })
  const original=copy(data())
  await click('areas')
  await click('tagManager')
  const branch=()=>Array.from(select('.tm-browse').querySelectorAll('[data-path^="relationships › "]'),b=>b.dataset.value).sort()
  const names=branch()
  assert.ok(names.includes('Stranger') && names.includes('Seller') && names.includes('Teacher'))
  assert.ok(!names.includes('Student') && !names.includes('Teacher & Student'))
  assert.ok(action('tmSelect','Teacher & Student'))
  assert.ok(select('[data-path="work › seller"]'))
  await click('tmSelect','Stranger')
  assert.equal(action('tmDelete'),null)
  await click('rcOptions')
  assert.deepEqual(Array.from(select('main').querySelectorAll('[data-rename-option]'),b=>b.dataset.renameOption).sort(),names)
  assert.match(select('[data-rename-option="Colleague"]').textContent,/Colleague · 1/)
  await click('rcRenameOption','Stranger')
  field('relationshipOption','Acquaintance')
  await click('rcSaveOption')
  await click('rcRemoveOption','Friend')
  field('relationshipOption','Partner')
  await click('rcAddOption')
  await click('back')
  if(action('tmCancel')) await click('tmCancel')
  assert.deepEqual(branch(),names.filter(n=>!['Friend','Stranger'].includes(n)).concat('Acquaintance','Partner').sort())
  assert.deepEqual(data().tagCatalog,original.tagCatalog)
  assert.deepEqual(data().events,original.events)
  assert.deepEqual(data().relationships,original.relationships)
  const current=branch()
  await click('back')
  await click('compose')
  const w=select('main').ownerDocument.defaultView
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  select('.lp-browse').click()
  const dialog=select('.lp-browser')
  assert.deepEqual(Array.from(dialog.querySelectorAll('button[title^="Relationships › "]'),b=>b.title.split(' › ').at(-1)).sort(),current)
  assert.ok(dialog.querySelector('button[title="Work › Seller"]'))
})

for(const phone of [true,false])test('Weekly plan uses assigned weeks and plan edits '+phone,async t=>{
  const {click,select,action,remote,data,bridge,field}=await screen(t,phone)
  await click('dashboard')
  await click('weeklyScore')
  assert.ok(action('twelveWeekPlan'))
  assert.equal(bridge.pushes.length,0)
  await click('back')
  const id='cycle-'+'a'.repeat(32), old='cycle-'+'b'.repeat(32)
  const task=(id,weeks,completedWeeks=[])=>({id,title:'Read <'+id+'>',weeks,completedWeeks,frequency:weeks.length>1?'weekly':'once'})
  await remote(d=>{d.twelveWeekPlans={
    [old]:{id:old,start:balanceDate(120),goals:[]},
    [id]:{id,start:balanceDate(14),goals:[
      {id:'g',title:'Family',tactics:[task('a',[1,3],[1]),task('b',[3]),task('later',[4])]},
      {id:'h',title:'Growth',tactics:[task('c',[3]),task('d',[3])]}]}
  }})
  const before=copy(data())
  await click('weeklyScore')
  const score=()=>select('.ws-page').dataset.score
  assert.match(select('#le-heading').textContent,/Weekly Plan(?! & Scorecard)/)
  assert.match(select('#le-heading').textContent,/Week 3 of 12/)
  assert.equal(select('.ws-page').querySelectorAll('.ws-task').length,4)
  assert.equal(select('.ws-page').querySelectorAll('.ws-goal').length,2)
  assert.equal(action('scoreCheck','later'),null)
  const counts=()=>Array.from(select('.ws-page').querySelectorAll('.ws-goal-heading .review-count'),el=>el.textContent)
  assert.deepEqual(counts(),['0 of 2','0 of 2'])
  assert.equal(select('.ws-score'),null)
  assert.equal(score(),'0%')
  assert.equal(select('.ws-history'),null)
  assert.deepEqual(data(),before)
  for(const key of ['a','b','c'])await click('scoreCheck',key)
  assert.deepEqual(counts(),['2 of 2','1 of 2'])
  assert.equal(select('.ws-page').querySelectorAll('.review-dots i.done').length,3)
  assert.equal(score(),'75%')
  assert.equal(select('.ws-page').dataset.tone,'attention')
  await click('scoreCheck','d')
  assert.equal(score(),'100%')
  assert.equal(select('.ws-page').dataset.tone,'good')
  await click('scoreCheck','a')
  assert.equal(score(),'75%')
  await click('scoreWeek','2')
  assert.equal(score(),'—')
  await click('scoreWeek','1')
  assert.equal(score(),'100%')
  assert.equal(action('scoreWeek','0').disabled,true)
  for(let week=2;week<=12;week++)await click('scoreWeek',String(week))
  assert.equal(action('scoreWeek','13').disabled,true)
  await click('scorePlan',old)
  assert.match(select('#le-heading').textContent,/Past plan.*Week 12/)
  await click('scorePlan',id)
  assert.equal(score(),'75%')
  await click('scoreEdit',id)
  await click('twTactic','g:b')
  field('title','Read more')
  select('[name=week][value="8"]').click()
  await click('twSave')
  await click('twTactic','g:b')
  select('[name=week][value="8"]').click()
  await click('twSave')
  await click('back')
  assert.equal(action('scoreCheck','b').getAttribute('aria-checked'),'true')
  await click('scoreEdit',id)
  await click('twTactic','g:b')
  for(const input of select('#tw-form').querySelectorAll('[name=week]:checked'))input.click()
  select('[name=week][value="4"]').click()
  await click('twSave')
  await click('back')
  assert.equal(score(),'67%')
  await click('scoreWeek','4')
  assert.equal(action('scoreCheck','b').getAttribute('aria-checked'),'false')
  await click('back')
  await click('weeklyScore')
  assert.equal(score(),'67%')
  assert.deepEqual(data().twelveWeekPlans[old],before.twelveWeekPlans[old])
  assert.deepEqual(data().events,before.events)
})

test('Weekly scorecard thresholds and first day of a new week',async t=>{
  const {click,select,remote}=await screen(t,true)
  const id='cycle-'+'c'.repeat(32)
  const tasks=Array.from({length:20},(_,i)=>({id:'t'+i,title:'Task '+i,weeks:[1,2,3],
    frequency:'weekly',completedWeeks:i<17?[2]:[]}))
  await remote(d=>{d.twelveWeekPlans={[id]:{id,start:balanceDate(7),goals:[{id:'g',title:'Goal',tactics:tasks}]}}})
  await click('dashboard')
  await click('weeklyScore')
  assert.match(select('#le-heading').textContent,/Week 2 of 12/)
  const check=(score,tone)=>{
    assert.equal(select('.ws-page').dataset.score,score)
    assert.equal(select('.ws-page').dataset.tone,tone)
  }
  check('85%','good')
  for(const i of [0,1,2])await click('scoreCheck','t'+i)
  check('70%','attention')
  await click('scoreCheck','t3')
  check('65%','low')
  await click('scoreWeek','1')
  check('0%','low')
  await click('scoreWeek','2')
  await click('scoreWeek','3')
  check('—','empty')
})

for(const phone of [true,false])test('Weekly Review saves optional notes by week and leaves tactics alone '+phone,async t=>{
  const {click,select,action,remote,data,field}=await screen(t,phone)
  await click('reviews')
  await click('weeklyReview')
  assert.ok(action('twelveWeekPlan'))
  await click('back')
  const id='cycle-'+'d'.repeat(32)
  const task=(id,weeks,completedWeeks=[])=>({id,title:id,frequency:'weekly',weeks,completedWeeks})
  await remote(d=>{d.twelveWeekPlans={[id]:{id,start:balanceDate(14),goals:[
    {id:'g',title:'Family',tactics:[task('walk',[3],[3]),task('talk',[3])]},
    {id:'h',title:'Books',tactics:[task('read',[3,4],[3])]}
  ]}}})
  const before=copy(data())
  await click('fwOpen','fwEvening:'+balanceDate(0))
  assert.match(select('.review-goals').textContent,/Family.*Books.*Tactics.*walk.*talk.*read/)
  assert.deepEqual(Array.from(select('.review-goals ul').querySelectorAll('li > b:first-child'),b=>b.textContent),['1','1','2'])
  assert.equal(select('.review-goals').querySelectorAll('section > h2 > svg:first-child').length,2)
  assert.deepEqual(Array.from(select('.review-goals ul').querySelectorAll('.review-mark'),b=>b.getAttribute('aria-label')),['Completed','Incomplete','Completed'])
  assert.ok(select('.review-goals').compareDocumentPosition(select('#fw-form')) & 4)
  await click('back')
  await click('weeklyReview')
  assert.match(select('#le-heading').textContent,/Weekly Review.*Week 3/)
  assert.equal(select('#wr-week').value,'3')
  assert.ok(select('.review-goals + .wr-fields'))
  assert.match(select('.review-goals').textContent,/Family.*Books.*Tactics.*walk.*talk.*read/)
  assert.deepEqual(Array.from(select('.review-goals ul').querySelectorAll('li > b:first-child'),b=>b.textContent),['1','1','2'])
  assert.equal(select('.wr-fields').querySelectorAll('.le-field .le-review-prompt').length,3)
  assert.equal(select('.review-count').getAttribute('aria-label'),'2 of 3 completed')
  assert.equal(select('.review-goals h2 .review-count').textContent,'2 of 3')
  assert.equal(select('.review-dots').children.length,3)
  assert.equal(select('.review-dots').querySelectorAll('.done').length,2)
  assert.equal(select('.review-goals .ws-track'),null)
  assert.deepEqual(Array.from(select('.wr-goals tbody').rows,r=>Array.from(r.cells,c=>c.textContent)),[['Family','1/2','50%'],['Books','1/1','100%']])
  assert.equal(select('.wr-goals details'),null)
  assert.equal(select('.wr-incomplete'),null)
  assert.equal(select('.wr-goals ul'),null)
  assert.equal(select('.wr-next'),null)
  field('wins','<walk> 和爸爸')
  const el=select('[name=wins]')
  el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await click('scoreWeek','4')
  assert.equal(select('.wr-goals'),null)
  assert.match(select('.review-goals ul').textContent,/read/)
  assert.match(select('#le-heading').textContent,/Week 4/)
  assert.equal(select('[name=wins]').value,'')
  await click('scoreWeek','3')
  assert.equal(select('[name=wins]').value,'<walk> 和爸爸')
  assert.equal(action('saveCycleReview'),null)
  await new Promise(resolve=>setTimeout(resolve,500))
  assert.equal(select('.wr-status').textContent,'Review saved')
  await click('scoreWeek','2')
  assert.equal(select('[name=wins]').value,'')
  assert.equal(select('.review-count'),null)
  assert.equal(data().cycleReviews[id+':2'],undefined)
  await click('back')
  await click('weeklyReview')
  assert.equal(select('[name=wins]').value,'<walk> 和爸爸')
  field('adjustment','Try again')
  const answer=select('[name=adjustment]')
  answer.focus()
  answer.dispatchEvent(new answer.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await new Promise(resolve=>setTimeout(resolve,500))
  assert.equal(answer.ownerDocument.activeElement,answer)
  assert.deepEqual(data().cycleReviews,{[id+':3']:{wins:'<walk> 和爸爸',obstacles:'',adjustment:'Try again'}})
  for(let week=4;week<=12;week++)await click('scoreWeek',String(week))
  assert.equal(action('reviewNext'),null)
  assert.deepEqual(data().twelveWeekPlans,before.twelveWeekPlans)
  assert.deepEqual(data().events,before.events)
})

for(const phone of [true,false])test('Timeline groups days and opens saved reviews without creating memories '+phone,async t=>{
  const {click,select,data,bridge,remote}=await screen(t,phone)
  const id='cycle-'+'d'.repeat(32)
  await remote(d=>{
    d.events[1].date=d.events[0].date
    d.twelveWeekPlans={[id]:{id,start:'2024-04-04',goals:[{id:'a',title:'Family',tactics:[
      {id:'walk',title:'Walk',weeks:[1],frequency:'once',completedWeeks:[1]}
    ]}]}}
    d.cycleReviews={[id+':1']:{wins:'<Walk> outdoors',obstacles:'',adjustment:''}}
    d.finalReviews={[id]:{accomplished:'',learned:'Make time',next:'',outcomes:{}}}
  })
  const before=copy(data())
  const month=select('#le-period')
  month.value='2024-04'
  month.dispatchEvent(new month.ownerDocument.defaultView.Event('change',{bubbles:true}))
  assert.equal(select('[data-group=moments], #le-heading .le-deck'),null)
  assert.equal(Array.from(select('.le-stream').querySelectorAll('.tl-day')).filter(x=>x.textContent==='Wednesday, April 10').length,1)
  assert.match(select('.tl-review').textContent,/Weekly Review · Week 1.*100%.*1 of 1 tactics completed.*<Walk> outdoors/)
  await click('resumeCycleReview',id+':1')
  assert.equal(select('[name=wins]').value,'<Walk> outdoors')
  await click('back')
  assert.equal(select('#le-period').value,'2024-04')
  await click('later','period')
  assert.equal(select('#le-period').value,'2024-06')
  assert.match(select('.tl-review').textContent,/12-Week Review.*100%.*Make time/)
  assert.equal(select('.le-empty'),null)
  await click('finalReview',id)
  assert.equal(select('[name=learned]').value,'Make time')
  await click('back')
  assert.equal(select('#le-period').value,'2024-06')
  assert.deepEqual(data(),before)
  assert.equal(bridge.pushes.length,0)
})

for(const phone of [true,false])test('12-Week Review scores, reflections, outcomes and explicit carry-forward '+phone,async t=>{
  const {select,click,field,remote,data,action,bridge}=await screen(t,phone)
  await click('reviews')
  await click('finalReview')
  assert.ok(action('twelveWeekPlan'))
  await click('back')
  const id='cycle-'+'c'.repeat(32),old='cycle-'+'d'.repeat(32)
  const task=(id,weeks,completedWeeks=[])=>({id,title:id,frequency:'weekly',weeks,completedWeeks})
  await remote(d=>{
    d.twelveWeekPlans={
      [old]:{id:old,start:balanceDate(150),goals:[]},
      [id]:{id,start:balanceDate(14),goals:[
        {id:'one',area:'Intellectual',title:'Read <more>',tactics:[task('a',[1,2,4],[1,2]),task('b',[1])]},
        {id:'two',title:'Art',tactics:[task('c',[4])]}
      ]}
    }
    d.finalReviews={[id]:{accomplished:'',learned:'',next:'',outcomes:{two:'partial'}}}
    d.cycleReviews={[id+':1']:{wins:'Notes <b>中文</b>',obstacles:'Busy',adjustment:'Earlier'}}
  })
  const original=copy(data())
  await click('finalReview')
  assert.equal(select('#cr-cycle').value,id)
  assert.equal(select('.wr-fields').querySelectorAll('.le-field .le-review-prompt').length,3)
  assert.ok(select('.cr-page .review-goals + .wr-fields'))
  assert.equal(select('.ws-score strong').textContent,'75%')
  assert.equal(select('.ws-history').querySelectorAll('button').length,12)
  const bars=select('.ws-history .lc-weeks').querySelectorAll('button')
  assert.equal(bars.length,12)
  assert.equal(bars[0].querySelector('i').style.getPropertyValue('--score'),'50%')
  assert.equal(bars[1].getAttribute('aria-label'),'Week 2, 100%')
  assert.equal(bars[3].getAttribute('aria-label'),'Week 4, Upcoming')
  assert.match(select('.cr-outcome small').textContent,/67%/)
  assert.match(select('.cr-notes').textContent,/Notes <b>中文<.b>/)
  assert.equal(action('finalSwitch','').disabled,true)
  const goal=()=>select('.cr-outcome input')
  assert.equal(select('.cr-page').querySelectorAll('.cr-outcome input').length,2)
  assert.equal(goal().checked,false)
  goal().click()
  assert.equal(goal().checked,true)
  goal().click()
  assert.equal(goal().dataset.outcome,'no')
  goal().click()
  field('learned','Try earlier')
  const area=select('[name=learned]')
  area.dispatchEvent(new area.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await click('reviewWeek','1')
  assert.equal(select('[name=wins]').value,'Notes <b>中文</b>')
  await click('back')
  assert.equal(select('[name=learned]').value,'Try earlier')
  await click('finalSwitch',old)
  assert.equal(select('.ws-score strong').textContent,'—')
  assert.equal(select('[name=learned]').value,'')
  await click('finalSwitch',id)
  assert.equal(select('[name=learned]').value,'Try earlier')
  assert.equal(action('saveCycleReview'),null)
  await new Promise(resolve=>setTimeout(resolve,500))
  assert.deepEqual(data().finalReviews[id],{accomplished:'',learned:'Try earlier',next:'',outcomes:{one:'yes',two:'partial'}})
  await click('back')
  await click('finalReview')
  assert.equal(goal().checked,true)
  goal().click()
  await new Promise(resolve=>setTimeout(resolve,500))
  assert.deepEqual(data().finalReviews[id].outcomes,{one:'no',two:'partial'})
  await click('back')
  await click('finalReview')
  assert.equal(goal().checked,false)
  await click('nextFromReview')
  assert.equal(select('[name=start]').value,balanceDate(-77))
  assert.ok(select('[name=mode][value=fresh]').checked)
  await click('back')
  assert.deepEqual(data().twelveWeekPlans,original.twelveWeekPlans)
  await click('nextFromReview')
  select('[name=mode][value=copy]').click()
  await click('twSave')
  assert.match(select('#tw-form .le-error').textContent,/Choose at least/)
  select('[name=tactic][value=a]').click()
  assert.ok(select('[name=goal][value=one]').checked)
  field('start',balanceDate(0))
  await click('twSave')
  assert.match(select('#tw-form .le-error').textContent,/overlap/)
  field('start',balanceDate(-70))
  await click('twSave')
  assert.equal(select('#le-journal').dataset.view,'twelveWeekPlan')
  const plans=data().twelveWeekPlans
  const added=Object.values(plans).find(p=>p.id!==id&&p.id!==old)
  assert.equal(added.start,balanceDate(-70))
  assert.equal(added.goals.length,1)
  const g=added.goals[0]
  assert.notEqual(g.id,'one')
  assert.equal(g.area,'Intellectual')
  assert.equal(g.title,'Read <more>')
  assert.equal(g.tactics.length,1)
  assert.notEqual(g.tactics[0].id,'a')
  assert.deepEqual(g.tactics[0].weeks,[1,2,4])
  assert.equal(g.tactics[0].completedWeeks,undefined)
  assert.deepEqual(plans[id],original.twelveWeekPlans[id])
  assert.deepEqual(data().cycleReviews,original.cycleReviews)
  await click('back')
  assert.equal(action('nextFromReview'),null)
  await click('finalSwitch',added.id)
  await click('nextFromReview')
  await click('twSave')
  assert.equal(Object.values(data().twelveWeekPlans).length,4)
  assert.deepEqual(Object.values(data().twelveWeekPlans).at(-1).goals,[])
  assert.deepEqual(data().events,original.events)
})

for(const phone of [true,false])for(const multiple of [false,true])
test('Today tactic goal numbering '+phone+' '+multiple,async t=>{
  const {click,select,remote}=await screen(t,phone)
  const id='cycle-'+'a'.repeat(32)
  const goals=[{id:'g',goalType:'Business',title:'Work',tactics:[
    {id:'a',title:'Review deals',frequency:'once',weeks:[1]}
  ]}]
  if(multiple)goals.unshift({id:'other',title:'Home',goalType:'Personal',tactics:[]})
  await remote(d=>{d.twelveWeekPlans={[id]:{id,start:balanceDate(0),goals}}})
  await click('today')
  const tactic=()=>select('.review-goals ul li')
  assert.deepEqual(Array.from(select('.review-goals ol').querySelectorAll('li span'),el=>el.textContent),
    multiple?['Home','Work']:['Work'])
  assert.equal(tactic().querySelector('b').textContent,multiple?'2':'1')
  assert.equal(select('.review-count').textContent,'0 of 1')
  assert.equal(select('.review-dots .done'),null)
  assert.equal(tactic().style.getPropertyValue('--area-accent'),'#4d6eb1')
  await remote(d=>{d.twelveWeekPlans[id].goals.at(-1).area='Health'})
  assert.equal(tactic().style.getPropertyValue('--area-accent'),'#4da888')
})

for(const phone of [true,false])test('Today uses the active week and shares completion without copying tasks '+phone,async t=>{
  const {click,select,action,remote,data,bridge}=await screen(t,phone)
  const id='cycle-'+'a'.repeat(32),now=balanceDate(0)
  await remote(d=>{
    d.twelveWeekPlans={[id]:{id,start:balanceDate(6),goals:[{id:'g',title:'Family',tactics:[
      {id:'a',title:'Walk <together>',frequency:'once',weeks:[1]},
      {id:'b',title:'Cook',frequency:'weekly',weeks:[1,12],completedWeeks:[1]},
      {id:'c',title:'Next week',frequency:'once',weeks:[2]}
    ]}]}}
    Object.assign(d.events[0],{date:now,entryType:'journal',entryTime:'08:15',decision:true,reviewDate:balanceDate(1)})
    Object.assign(d.events[2],{decision:true,reviewDate:balanceDate(-1)})
    d.relationships={stay:{id:'stay',kind:'stay',person:'Pat',promise:'Lunch',reminder:now,done:false}}
  })
  const before=copy(data())
  await click('today')
  assert.match(select('.td-dates').textContent,/Week 1 of 12/)
  assert.equal(select('.review-count').textContent,'1 of 2')
  assert.equal(action('scoreCheck','c'),null)
  assert.ok(action('weeklyReview'))
  assert.equal(action('finalReview'),null)
  assert.equal(select('.td-journal'),null)
  assert.doesNotMatch(select('.td-page').textContent,/Today’s Journal|8:15 AM/)
  assert.doesNotMatch(select('.td-page').textContent,/Follow-ups|Lunch|Dinner together/)
  assert.equal(select('.fw-today, .lc-plan-trace'),null)
  assert.deepEqual(data(),before)
  assert.equal(bridge.pushes.length,0)
  await click('scoreCheck','a')
  assert.equal(select('.review-count').textContent,'2 of 2')
  assert.equal(action('weeklyScore'),null)
  await click('dashboard')
  await click('weeklyScore')
  assert.equal(action('scoreCheck','a').getAttribute('aria-checked'),'true')
  await click('scoreCheck','a')
  await click('today')
  assert.equal(select('.review-count').textContent,'1 of 2')
  await click('weeklyReview')
  assert.equal(select('.review-count').textContent,'1 of 2')
  await click('back')
  assert.equal(select('.td-journal'),null)
  assert.deepEqual(data().events,before.events)
  assert.deepEqual(data().relationships,before.relationships)
})
test('Today handles empty weeks, closing days and inactive plans',async t=>{
  const {click,select,action,remote,bridge}=await screen(t,false)
  const id='cycle-'+'b'.repeat(32)
  for(const age of [-1,0,1,7,45,82,83,84]){
    await remote(d=>{d.twelveWeekPlans={[id]:{id,start:balanceDate(age),goals:age===1?[]:[{id:'g',title:'Family',tactics:[]}]}}})
    await click('today')
    const strip=select('.td-strip')
    assert.equal(!!strip,age>=0 && age<84)
    if(strip){
      assert.equal(strip.children.length,12)
      assert.equal(strip.querySelectorAll('.past').length,age)
      assert.equal(strip.querySelectorAll('.future').length,83-age)
      assert.ok(strip.children[Math.floor(age/7)].children[age%7].matches('.current > .today'))
      assert.equal(select('.td-cycle-head b').textContent,'Day '+(age+1)+' of 84')
    }
    assert.equal(!!action('weeklyReview'),age===83)
    assert.equal(!!action('finalReview'),age===83)
    if(age===83){
      await click('finalReview')
      assert.ok(select('.cr-page'))
      await click('back')
    }
    if(age<0||age>83)assert.ok(action('twelveWeekPlan'))
    else if(age===1)assert.equal(select('.ws-score'),null)
    else assert.equal(select('.review-count'),null)
    assert.equal(select('.td-journal'),null)
    assert.equal(action('follow'),null)
  }
  assert.equal(bridge.pushes.length,0)
})

for(const phone of [true,false])test('Compass shows compact cycle dates and weekly plan shows progress and never writes on open '+phone,async t=>{
  const {click,select,remote,data,bridge}=await screen(t,phone)
  const id='cycle-'+'a'.repeat(32)
  for(const age of [-1,0,14,84,83]){
    await remote(d=>{
      d.twelveWeekPlans={[id]:{id,start:balanceDate(age),goals:[{id:'g',title:'Family',tactics:[
        {id:'a',title:'Walk',frequency:'weekly',weeks:[1,3,12],completedWeeks:[1,3]},
        {id:'b',title:'Call',frequency:'weekly',weeks:[3,12]}
      ]}]}}
    })
    const before=copy(data())
    await click('dashboard')
    assert.equal(select('.lc-weeks'),null)
    const stats=()=>Array.from(select('.lc-cycle').querySelectorAll('dd'),x=>x.textContent)
    if(age<0||age>83){
      assert.match(select('.lc-cycle').textContent,age<0?/Next cycle starts/:/No active cycle/)
      assert.deepEqual(stats(),[])
    }else{
      assert.deepEqual(stats(),[])
      assert.ok(select('.lc-summary p').textContent)
      assert.equal(select('.lc-summary strong').textContent,'Week '+(1+Math.floor(age/7))+' of 12')
      await click('weeklyScore')
      assert.equal(select('.ws-history'),null)
      assert.equal(select('.ws-page').dataset.score,age===0?'100%':age===14?'50%':'0%')
      await click('back')
    }
    assert.deepEqual(data(),before)
    assert.equal(bridge.pushes.length,0)
  }
  await click('weeklyScore')
  await click('scoreCheck','b')
  assert.equal(select('.ws-page').dataset.score,'50%')
  await click('back')
  assert.equal(select('.lc-weeks'),null)
})

for(const phone of [true,false])test('Review drafts open from their own pages across cycles '+phone,async t=>{
  const id='cycle-'+'a'.repeat(32), current='cycle-'+'b'.repeat(32)
  const draft=(id,fields)=>({id,fields,label:'Earlier',areas:[],originalAreas:[],before:null})
  const drafts=JSON.stringify({
    ['cycleReview:'+id+':2']:draft(id+':2',{wins:'Walked together'}),
    ['finalReview:'+id]:draft(id,{learned:'Start small'})
  })
  const {click,select,action,remote,data,bridge}=await screen(t,phone,drafts)
  await remote(d=>{d.twelveWeekPlans={[id]:{id,start:balanceDate(100),goals:[]},[current]:{id:current,start:balanceDate(1),goals:[]}}})
  const before=copy(data())
  await click('reviews')
  await click('weeklyReview')
  assert.equal(action('finalReview',id),null)
  await click('resumeCycleReview',id+':2')
  assert.equal(select('[name=wins]').value,'Walked together')
  await click('reviews')
  await click('finalReview')
  assert.equal(action('resumeCycleReview'),null)
  await click('finalReview',id)
  assert.equal(select('[name=learned]').value,'Start small')
  await click('reviews')
  await click('year')
  assert.equal(select('[data-group=reviewDrafts]'),null)
  assert.equal(bridge.drafts,drafts)
  assert.deepEqual(data(),before)
  assert.equal(bridge.pushes.length,0)
})

for(const phone of [true,false])test('New entry toolbar works from all three tabs '+phone,async t=>{
  const {select,click,data,bridge}=await screen(t,phone)
  const before=copy(data())
  for(const tab of ['timeline','today','dashboard']){
    await click(tab)
    assert.equal(select('nav [data-do=compose]'),null)
    assert.equal(select('.le-tools .le-add[data-do=compose]').getAttribute('aria-label'),'New entry')
    await click('compose')
    assert.ok(select('#le-editor'))
    await click('back')
    assert.equal(select('#le-journal').dataset.view,tab)
  }
  assert.deepEqual(data(),before)
  assert.equal(bridge.pushes.length,0)
})

for(const phone of [false,true])test('Apple Reminders on '+(phone?'phone':'Mac'),async t=>{
  const {select,click,bridge}=await screen(t,phone,{},undefined,!phone)
  const w=select('main').ownerDocument.defaultView
  const api=w.webkit.messageHandlers.journal, original=api.postMessage.bind(api)
  const calls=[], settle=()=>new Promise(resolve=>setImmediate(resolve))
  let access='ask'
  const rows=['2020-01-01','2099-01-01',''].map((due,i)=>({
    due,title:'<Task '+i+'>',id:String(i),source:'',list:'Home',editable:true,version:2
  }))
  api.postMessage=async msg=>{
    if(msg.op!=='reminders')return original(msg)
    calls.push(msg)
    if(msg.action==='connect')access='ok'
    return {access,rows}
  }
  await click('today')
  await click('remConnect')
  assert.equal(select('#lc-reminders').querySelectorAll('.lc-rem-row').length,1)
  assert.match(select('.lc-rem-row').textContent,/Overdue/)
  assert.doesNotMatch(select('#lc-reminders').textContent,/Add reminder|All open|Refresh/)
  select('.lc-rem-row input').click()
  await settle()
  assert.equal(calls.find(c=>c.action==='complete').id,'0')
  select('.lc-rem-row button').click()
  const edit=select('#lc-rem-editor')
  assert.equal(edit.querySelector('[name=task]').value,'<Task 0>')
  const form=select('#lc-rem-editor form')
  form.elements.kind.value='person'
  form.elements.kind.dispatchEvent(new w.Event('change'))
  assert.equal(form.elements.source.required,true)
  form.elements.kind.value=''
  form.elements.kind.dispatchEvent(new w.Event('change'))
  assert.equal(form.elements.source.required,false)
  edit.querySelector('[name=task]').value='Edited'
  edit.querySelector('[type=submit]').click()
  await settle()
  assert.equal(calls.find(c=>c.action==='save').title,'Edited')
  assert.equal(bridge.pushes.length,0)
})

for(const phone of [true,false])test('Linked intentions count once toward weekly scores '+phone,async t=>{
  const {click,select,field,remote,data}=await screen(t,phone)
  const id='cycle-'+'a'.repeat(32),start=balanceDate(0)
  await remote(d=>{d.twelveWeekPlans={[id]:{id,start,goals:[{id:'g',title:'Work',tactics:[
    {id:'a',title:'Setup\nReview',frequency:'once',weeks:[1]},
    {id:'b',title:'Later',frequency:'once',weeks:[2]}
  ]}]}}})
  await click('today')
  assert.equal(select('.td-page').querySelectorAll('[data-do=scoreCheck]').length,2)
  const source=select('[name=tacticLink1]')
  assert.equal(source.getAttribute('aria-label'),'Source')
  assert.equal(source.closest('label').textContent,source.textContent)
  assert.deepEqual(Array.from(source.options,o=>o.text),['Independent','Setup','Review'])
  field('title0','Payroll')
  source.selectedIndex=2
  source.dispatchEvent(new source.ownerDocument.defaultView.Event('input',{bubbles:true}))
  assert.equal(select('[name=title1]').value,'Review')
  const first=select('[name=tacticLink0]')
  first.value=source.value
  first.dispatchEvent(new first.ownerDocument.defaultView.Event('input',{bubbles:true}))
  assert.equal(select('[name=title0]').value,'Payroll')
  assert.equal(select('[name=title1]').readOnly,false)
  await click('fwMove','1:0')
  await new Promise(resolve=>setTimeout(resolve,1100))
  assert.equal(data().focus['day:'+start].items[0].title,'Review')
  const completion=()=>select('.td-intentions [role="checkbox"][data-do="fwToggle"][data-value="1"]')
  assert.ok(select('[name=tacticLink1]').closest('label').classList.contains('linked'))
  assert.equal(select('.td-count').textContent,'0 of 2 complete')
  assert.equal(completion().getAttribute('aria-checked'),'false')
  await click('fwToggle','1')
  assert.equal(select('.td-count').textContent,'1 of 2 complete')
  assert.equal(completion().getAttribute('aria-checked'),'true')
  assert.doesNotMatch(select('.td-intentions').textContent,/intentions completed|Completing a linked intention|Adjust weekly checks/)
  assert.equal(select('.review-count').textContent,'1 of 2')
  await click('fwToggle','0')
  assert.doesNotMatch(select('.td-intentions').textContent,/intentions completed|Completing a linked intention|Adjust weekly checks/)
  const items=data().focus['day:'+start].items
  assert.ok(items[0].tacticLink)
  assert.equal(items[1].tacticLink,items[0].tacticLink)
  assert.equal(items[1].title,'Payroll')
  assert.deepEqual(Array.from(items,x=>x.status),['Completed','Completed'])
  assert.equal(select('.review-count').textContent,'1 of 2')
  await click('scoreCheck',select('[data-do=scoreCheck][aria-checked="true"]').dataset.value)
  assert.equal(select('.review-count').textContent,'1 of 2')
  await click('fwToggle','0')
  assert.equal(select('.review-count').textContent,'1 of 2')
  await click('fwToggle','1')
  assert.equal(select('.review-count').textContent,'0 of 2')
  await click('scoreCheck','a')
  await click('fwToggle','0')
  assert.equal(select('.review-count').textContent,'2 of 2')
})

for(const phone of [true,false])test('Move to Tomorrow from Today '+phone,async t=>{
  const {click,select,data}=await screen(t,phone)
  await click('today')
  const start=balanceDate(0),next=balanceDate(-1)
  const edit=(i,title)=>{
    const input=select('[name=title'+i+']')
    input.value=title
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  edit(0,'Review')
  edit(1,'Payroll')
  await click('fwBrowse',next)
  edit(0,'Existing')
  await click('fwBrowse',start)
  await click('fwToggle','1')
  const items=data().focus['day:'+start].items
  const moves=()=>select('.td-intentions').querySelectorAll('[data-do="fwTomorrow"]')
  assert.equal(moves().length,1)
  await click('fwTomorrow',items[0].id)
  assert.equal(select('.td-count').textContent,'1 of 2 complete')
  assert.equal(select('.td-count').querySelectorAll('i.filled').length,1)
  const movedRow=select('.td-rescheduled')
  assert.equal(movedRow.querySelector('span').textContent,'Review')
  assert.equal(movedRow.dataset.do,'fwOpen')
  assert.equal(movedRow.dataset.value,'fwTrack:'+next)
  assert.equal(movedRow.closest('.fw-slot').querySelector('.le-review-prompt'),null)
  assert.equal(data().focus['day:'+start].items[0].to,next)
  assert.equal(data().focus['day:'+start].items[1].status,'Completed')
  const [existing,moved]=data().focus['day:'+next].items
  assert.equal(existing.title,'Existing')
  assert.equal(moved.from,start)
  assert.equal(moved.status,'Unfinished')
  assert.equal(moved.id,items[0].id)
  assert.equal(moves().length,0)
  await click('fwBrowse',next)
  assert.equal(select('[name=title1]').value,'Review')
  assert.equal(moves().length,0)
})

test('Linked intentions screen saves pending typing before Daily Review',async t=>{
  const {click,select,data}=await screen(t,false)
  await click('today')
  const input=select('[name=title0]')
  input.value='Read'
  input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
  await click('fwOpen','fwEvening:'+balanceDate(0))
  assert.equal(data().focus['day:'+balanceDate(0)].items[0].title,'Read')
})

for (const phone of [false,true]) test((phone ? 'iPhone' : 'Mac') + ' Timeline removes only the confirmed photo from the entry',async t=>{
  const {select,remote,data,bridge}=await screen(t,phone)
  const w=select('main').ownerDocument.defaultView
  w.lifeMacPicker=!phone
  const existing='A0000000-1111-4222-8333-444444444445.png'
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',entryTags:'Walk',journalPlace:'Park',journalFiles:[existing,photoFile],appleResources:['../Resources/'+existing]}))
  const before=copy(data().events[0])
  const target='.le-remove-photo[data-field="journalFiles"][data-slot="1"]'
  select(target).click()
  select('.le-delete-dialog[open] button').click()
  assert.equal(bridge.pushes.length,0)
  select(target).click()
  select('.le-delete-dialog[open] .le-delete').click()
  for(let i=0;i<30 && !bridge.pushes.length;i++) await new Promise(resolve=>setTimeout(resolve,10))
  assert.deepEqual(data().events[0],{...before,journalFiles:[existing]})
  assert.equal(select(target),null)
  assert.ok(select('.le-remove-photo[data-field="appleResources"]'))
})

for (const phone of [false,true]) test((phone ? 'iPhone' : 'Mac') + ' Timeline protects changed photos and removes an imported photo separately',async t=>{
  const {select,remote,data,bridge}=await screen(t,phone)
  select('main').ownerDocument.defaultView.lifeMacPicker=!phone
  const other='A0000000-1111-4222-8333-444444444445.png'
  await remote(d=>Object.assign(d.events[0],{entryType:'journal',journalFiles:[photoFile],appleResources:['../Resources/'+other]}))
  select('.le-remove-photo[data-field="journalFiles"]').click()
  await remote(d=>d.events[0].journalFiles=[other])
  select('.le-delete-dialog[open] .le-delete').click()
  await new Promise(resolve=>setTimeout(resolve,20))
  assert.equal(bridge.pushes.length,0)
  const before=copy(data().events[0])
  select('.le-remove-photo[data-field="appleResources"]').click()
  select('.le-delete-dialog[open] .le-delete').click()
  for(let i=0;i<30 && !bridge.pushes.length;i++) await new Promise(resolve=>setTimeout(resolve,10))
  assert.deepEqual(data().events[0],{...before,appleResources:[]})
})

function typeIn(select,name,value){
  const el=select('[name="'+name+'"]')
  el.focus()
  el.value=value
  el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  return el
}
for(const phone of [true,false]){
  test('Writing autosave keeps vision focus, history and mission '+phone,async t=>{
    const {click,select,data}=await screen(t,phone)
    await click('dashboard')
    await click('vision','statement')
    for(const id of ['vision','vision36']){
      await click('goalEdit',id)
      const input=typeIn(select,'title','First thought')
      await new Promise(r=>setTimeout(r,950))
      const record=()=>id==='vision'?data().goals.vision:data().vision36
      assert.equal(record().title,'First thought')
      assert.equal(input.ownerDocument.activeElement,input)
      typeIn(select,'title','Second thought')
      await click('back')
      assert.equal(record().title,'Second thought')
      assert.equal(record().history.length,0)
    }
    await click('pvEdit','principle-mission')
    typeIn(select,'title','My mission')
    await click('back')
    assert.equal(data().valuesLibrary['principle-mission'].title,'My mission')
  })
  test('Writing autosave keeps each focus period and reflective tool separate '+phone,async t=>{
    const {click,select,data}=await screen(t,phone)
    await click('dashboard')
    for(const v of ['fwWeek','fwDay']){
      await click('legacyTool',['fwOpen',v+':'+balanceDate(0)])
      typeIn(select,'title0',v)
      await click('back')
      assert.ok(Object.values(data().focus).some(x=>x.items[0].title===v))
    }
    await click('legacyTool',['wbWellbeing'])
    await click('wbDaily')
    typeIn(select,'note','Restful walk')
    await click('back')
    await click('wbDaily')
    assert.equal(select('[name=note]').value,'Restful walk')
    await click('back')
    await click('legacyTool',['rhReview'])
    await click('rhEdit')
    typeIn(select,'rh5','Walk together')
    await click('back')
    assert.match(select('main').textContent,/Walk together/)
  })
  test('Writing autosave preserves relationship and story without creating journal entries '+phone,async t=>{
    const {click,select,data}=await screen(t,phone)
    const before=copy(data().events)
    await click('dashboard')
    await click('legacyTool',['relationships'])
    await click('legacyRelationshipSection','circle')
    await click('rcNew','circle')
    typeIn(select,'person','Test person')
    await click('back')
    assert.equal(Object.values(data().relationships)[0].person,'Test person')
    await click('legacyTool',['legacy'])
    await click('lsPage','chapters')
    await click('lsNew')
    typeIn(select,'title','My story')
    await click('back')
    assert.equal(Object.values(data().lifeStory)[0].title,'My story')
    assert.deepEqual(data().events,before)
  })
  test('Writing autosave recovers unpublished decisions and unscheduled goals '+phone,async t=>{
    const {click,select,data}=await screen(t,phone)
    const before=copy(data())
    await click('dashboard')
    await click('legacyTool',['decisions'])
    await click('decide')
    typeIn(select,'reason','Compare options')
    await click('back')
    await click('decide')
    assert.equal(select('[name=reason]').value,'Compare options')
    await click('back')
    await click('legacyTool',['twelveWeekPlan'])
    await click('twGoal')
    typeIn(select,'title','Draft goal')
    await click('back')
    await click('twGoal')
    assert.equal(select('[name=title]').value,'Draft goal')
    assert.deepEqual(data(),before)
  })
}

test('Writing autosave restores commitments, milestones, quarterly priorities and lesson drafts without applying them',async t=>{
  const {click,select,data,remote}=await screen(t,false)
  await remote(d=>{d.events[0].lesson='Keep learning'})
  const before=copy(data())
  await click('dashboard')
  await click('legacyTool',['actionPlan'])
  await click('legacyTool',['commitments'])
  await click('planNew')
  typeIn(select,'purpose','Make room for reading')
  await click('back')
  await click('planNew')
  assert.equal(select('[name=purpose]').value,'Make room for reading')
  await click('back')
  await click('legacyTool',['vision','goals'])
  await click('vision','periods')
  await click('goalEdit','')
  typeIn(select,'steps','One\nTwo')
  typeIn(select,'milestoneDue','2030-01-02')
  await click('back')
  await click('goalEdit','')
  assert.equal(select('[name=steps]').value,'One\nTwo')
  assert.equal(select('[name=milestoneDue]').value,'2030-01-02')
  await click('back')
  await click('legacyTool',['dashOpen','vision'])
  await click('legacyTool',['focusEdit'])
  typeIn(select,'priority','Learn more')
  await click('focusCancel')
  await click('legacyTool',['focusEdit'])
  assert.equal(select('[name=priority]').value,'Learn more')
  await click('focusCancel')
  await click('legacyTool',['growth'])
  await click('growthOpen','lessons')
  await click('growthLesson','first')
  typeIn(select,'note','Practice')
  await click('back')
  await click('growthLesson','first')
  assert.equal(select('#pg-lesson [name=note]').value,'Practice')
  assert.deepEqual(data(),before)
})

test('Writing autosave keeps a sparse intention in the same box during repeated edits',async t=>{
  const {click,select,data}=await screen(t,false)
  const date=balanceDate(0)
  await click('dashboard')
  await click('legacyTool',['fwOpen','fwDay:'+date])
  typeIn(select,'title2','Third')
  await new Promise(r=>setTimeout(r,950))
  const id=data().focus['day:'+date].items[0].id
  typeIn(select,'title2','Third revised')
  typeIn(select,'title0','First')
  await click('back')
  const items=data().focus['day:'+date].items
  assert.deepEqual(items.map(x=>x.title),['First','Third revised'])
  assert.equal(items[1].id,id)
})

for (const phone of [true, false]) test('Sync navigation keeps main tabs and toolbar ' + phone, async t => {
  const { select, click } = await screen(t, phone)
  await click('sync')
  assert.equal(select('#le-journal').hasAttribute('data-child'), false)
  assert.ok(select('.le-tools [data-do="sync"][aria-current="page"]'))
  for (const tab of ['today', 'dashboard', 'reviews', 'timeline'])
    assert.ok(select('nav [data-do="' + tab + '"]'))
  await click('timeline')
  assert.equal(select('#le-journal').dataset.view, 'timeline')
})

test('People directory sync keeps independent changes and flags competing photos', () => {
  const journal = require('../LifeEvents/Web/model.js')
  const id = 'person:Alex'
  const cache = journal.initial()
  cache.data.events = copy(fixtures)
  const photo = 'data:image/jpeg;base64,/9j/2Q=='
  const operation = {type:'personCard',id,field:'favorite',before:null,value:true}
  cache.pending.push(operation)
  const remote = {revision:2,data:{...cache.data,peopleCards:{[id]:{photo}}}}
  const view = journal.project(journal.rebase(cache,remote))
  assert.deepEqual(view.conflicts,[])
  assert.deepEqual(view.data.peopleCards[id],{photo,favorite:true})
  assert.deepEqual(view.data.events,fixtures)
  cache.pending = [{...operation,field:'photo',value:'data:image/jpeg;base64,/9j/AAAA/9k='}]
  const conflict = journal.rebase(cache,remote)
  assert.equal(journal.project(conflict).conflicts.length,1)
  assert.deepEqual(journal.project(journal.resolve(conflict,0,false)).data,remote.data)
  assert.throws(()=>journal.project({...cache,pending:[{...operation,field:'photo',value:'https://example.com/photo.jpg'}]}))
})

for(const phone of [true,false])test('Yearly Review preserves notes and saves optional reflections '+phone,async t=>{
  const {click,select,action,data,remote}=await screen(t,phone)
  const suffix='\n\nLooking Ahead\n\nContinue\nWalk\n\nStop\nLate nights\n\nStart\nRead\nMore'
  await remote(d=>{
    d.reflections['2024']='Existing reflection'+suffix
    d.reflections['2024-04']='Monthly'
    const plan=(id,start,title)=>({id,start,goals:[{id:'g',title,tactics:[
      {id:'t',title:'Weekly walk',frequency:'weekly',weeks:[1,2],completedWeeks:[1]}]}]})
    d.twelveWeekPlans={a:plan('a','2023-12-28','First quarter'),b:plan('b','2024-12-30','Future quarter goal')}
    d.finalReviews={a:{outcomes:{g:'partial'}}}
  })
  const original=copy(data())
  await click('year')
  changeControl(select('#le-year'),'2024')
  assert.equal(select('.year-areas, .le-review [data-do=read], #le-cover .le-deck'),null)
  assert.equal(action('guide','Yearly'),null)
  assert.match(select('.review-goals').textContent,/First quarter.*Partially achieved.*Weekly walk.*1 of 2 completed/)
  assert.doesNotMatch(select('.le-review').textContent,/Future quarter goal|memories/i)
  assert.equal(select('[name=thoughts]').value,'Existing reflection')
  assert.deepEqual(copy(data()),original)
  assert.doesNotMatch(select('.le-review').textContent,/My Reflection/i)
  const prompts=()=>Array.from(select('#year-writing').querySelectorAll('.le-review-prompt'),el=>el.textContent)
  assert.deepEqual(prompts(),['What did I accomplish?','What did I learn?','What will I do differently next year?'])
  changeControl(select('[name=accomplished]'),'Finish a book')
  changeControl(select('[name=learned]'),'Small steps')
  changeControl(select('[name=next]'),'Read daily')
  assert.equal(select('#year-writing [name^=ahead], .year-ahead'),null)
  assert.doesNotMatch(select('#year-writing').textContent,/Looking Ahead|Late nights/)
  assert.equal(action('saveYear'),null)
  assert.doesNotMatch(select('#year-writing').textContent,/Discard draft/)
  const active=select('[name=next]')
  active.focus()
  active.setSelectionRange(1,4)
  await new Promise(r=>setTimeout(r,950))
  assert.equal(active.ownerDocument.activeElement,active)
  assert.deepEqual([active.selectionStart,active.selectionEnd],[1,4])
  assert.match(select('#year-writing [role=status]').textContent,/Saved/)
  assert.equal(data().reflections['2024-04'],'Monthly')
  assert.ok(data().reflections['2024'].endsWith('Existing reflection'+suffix))
  assert.deepEqual(copy(data().events),original.events)
  await click('legacyTool',['compare'])
  await click('back')
  assert.equal(select('[name=accomplished]').value,'Finish a book')
  assert.equal(select('[name=learned]').value,'Small steps')
  assert.equal(select('[name=next]').value,'Read daily')
  assert.equal(select('[name=thoughts]').value,'Existing reflection')
  changeControl(select('[name=thoughts]'),'Unsaved')
  changeControl(select('#le-year'),'2020')
  await new Promise(r=>setTimeout(r,50))
  assert.match(data().reflections['2024'],/Unsaved/)
  assert.equal(select('[name=thoughts]').value,'')
  assert.equal(select('.review-goals'),null)
  changeControl(select('#le-year'),'2025')
  assert.match(select('.review-goals').textContent,/Future quarter goal/)
  changeControl(select('#le-year'),'2024')
  assert.equal(select('[name=thoughts]').value,'Unsaved')
  assert.deepEqual(copy(data().events),original.events)
  await new Promise(resolve=>setImmediate(resolve))
})

test('Yearly Review carries older unsaved Looking Ahead answers through a draft restart',async t=>{
  const id='form:year:2024'
  const initial=['thoughts','ahead0','ahead1','ahead2'].map(name=>[name,'',null])
  const controls=copy(initial)
  controls[0][1]='Old draft'
  controls[1][1]='Walk'
  controls[3][1]='Read'
  const drafts=JSON.stringify({[id]:{id,initial,fields:{controls},areas:[],originalAreas:[]}})
  const first=await screen(t,true,drafts)
  await first.click('year')
  changeControl(first.select('#le-year'),'2024')
  assert.equal(first.select('[name=thoughts]').value,'Old draft')
  changeControl(first.select('[name=learned]'),'Small steps')
  await new Promise(resolve=>setImmediate(resolve))
  const resumed=await screen(t,true,first.bridge.drafts)
  await resumed.click('year')
  changeControl(resumed.select('#le-year'),'2024')
  assert.equal(resumed.select('[name=learned]').value,'Small steps')
  assert.equal(resumed.select('[name=ahead0]'),null)
  await resumed.click('back')
  assert.ok(resumed.data().reflections['2024'].endsWith('Old draft\n\nLooking Ahead\n\nContinue\nWalk\n\nStop\n\n\nStart\nRead'))
})

test('Yearly Review autosave retains a failed write for retry and protects remote edits',async t=>{
  const {select,click,bridge,data,remote}=await screen(t,false)
  await click('year')
  const year=select('#le-year').value
  bridge.failWrite=true
  const box=typeIn(select,'learned','First answer')
  await new Promise(r=>setTimeout(r,950))
  assert.equal(data().reflections[year],undefined)
  assert.ok(bridge.drafts.includes('First answer'))
  bridge.failWrite=false
  await click('retryYear')
  assert.match(data().reflections[year],/First answer/)
  assert.equal(select('[name=learned]'),box)
  typeIn(select,'learned','Second answer')
  await remote(d=>{d.reflections[year]='Changed on the other device'})
  await new Promise(r=>setTimeout(r,950))
  assert.equal(data().reflections[year],'Changed on the other device')
  assert.ok(bridge.drafts.includes('Second answer'))
  assert.match(select('#year-writing [role=status]').textContent,/Record changed/)
})

test('Writing autosave saves ordinary period reflections on leaving',async t=>{
  const {click,select,data}=await screen(t,true)
  await click('legacyTool',['reflect','2024-04'])
  typeIn(select,'reflection','Spring walk')
  await click('back')
  assert.equal(data().reflections['2024-04'],'Spring walk')
})

test('Writing autosave edits existing goals and tactics without losing completed weeks',async t=>{
  const {click,select,data,remote}=await screen(t,false)
  const id='cycle-'+'a'.repeat(32)
  const task={id:'t',title:'Walk',weeks:[1,2],completedWeeks:[1],frequency:'weekly'}
  await remote(d=>{d.twelveWeekPlans={[id]:{id,start:balanceDate(1),goals:[{id:'g',title:'Fitness',tactics:[task]}]}}})
  await click('dashboard')
  await click('twelveWeekPlan')
  await click('twGoal','g')
  typeIn(select,'title','Health')
  await click('back')
  const goal=()=>data().twelveWeekPlans[id].goals[0]
  assert.equal(goal().title,'Health')
  await click('twTactic','g:t')
  typeIn(select,'title','Walk outside')
  await click('back')
  assert.deepEqual(goal().tactics,[{...task,title:'Walk outside'}])
})

test('Writing autosave updates a saved wish and keeps its history',async t=>{
  const {click,select,data,remote}=await screen(t,true)
  const id='dream-'+'1'.repeat(32)
  const history=[{date:'2024-01-01',stage:'Planning',note:'Sketch'}]
  await remote(d=>{d.dreams={[id]:{id,title:'Paint',first:'2020-01-01',updated:'2024-01-01',stage:'Planning',refs:[],history,steps:'At home'}}})
  await click('dashboard')
  await click('drHome')
  await click('drEdit',id)
  typeIn(select,'steps','At the park')
  await click('back')
  assert.equal(data().dreams[id].steps,'At the park')
  assert.deepEqual(data().dreams[id].history,history)
})

test('Yearly Review autosave waits for composition and handles repeated edits',async t=>{
  const {click,select,data,bridge}=await screen(t,true)
  await click('year')
  const year=select('#le-year').value
  const box=select('[name=learned]')
  const emit=type=>box.dispatchEvent(new box.ownerDocument.defaultView.Event(type,{bubbles:true}))
  emit('compositionstart')
  typeIn(select,'learned','xue')
  await new Promise(r=>setTimeout(r,850))
  assert.equal(bridge.pushes.length,0)
  typeIn(select,'learned','学习')
  emit('compositionend')
  await new Promise(r=>setTimeout(r,950))
  assert.match(data().reflections[year],/学习/)
  typeIn(select,'learned','学习新东西')
  await click('back')
  assert.match(data().reflections[year],/学习新东西/)
  assert.doesNotMatch(data().reflections[year],/xue/)
})

for(const phone of [true,false])test('Year Calendar planning '+phone,async t=>{
  const {click,select,data}=await screen(t,phone)
  await click('dashboard')
  assert.equal(select('[data-do="yearCalendar"]').textContent.trim(),'Calendar')
  await click('yearCalendar')
  assert.equal(select('#le-heading').textContent.trim(),'Calendar')
  assert.equal(select('.yc-mode button').textContent,'12 Weeks')
  assert.equal(select('.yc-mode button').getAttribute('aria-pressed'),'true')
  assert.equal(select('.yc').querySelectorAll('.yc-day').length,91)
  await click('ycMode','year')
  assert.equal(select('.yc-mode button:last-child').getAttribute('aria-pressed'),'true')
  const count=s=>select('.yc').querySelectorAll(s).length
  assert.equal(count('.yc-key'),12)
  assert.equal(count('.yc-key svg.le-area-symbol'),12)
  assert.equal(count('.yc-key > span'),12)
  assert.equal(count('.yc-key b'),0)
  while(+select('.yc-bar strong').textContent<2028)await click('ycNext')
  while(+select('.yc-bar strong').textContent>2028)await click('ycPrev')
  assert.equal(count('.yc-day'),366)
  assert.equal(count('.yc-month'),12)
  assert.equal(count('.yc-head span'),37)
  Array.from(select('.yc').querySelectorAll('.yc-day')).forEach((cell,i)=>{
    assert.equal(cell.dataset.value,new Date(Date.UTC(2028,0,i+1)).toISOString().slice(0,10))
    const month = new Date(cell.dataset.value).getUTCMonth()
    assert.equal(cell.closest('.yc-month'),select('.yc').querySelectorAll('.yc-month')[month])
  })
  const headers = [...select('.yc-head').querySelectorAll('span')]
  assert.deepEqual(headers.slice(0,7).map(el=>el.textContent),['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])
  for(const el of headers)assert.equal(el.className,headers[0].className)
  for(const el of select('.yc').querySelectorAll('.yc-day')){
    const day = new Date(el.dataset.value).getUTCDay()
    assert.equal(headers[Number(el.style.gridColumn)-2].textContent,['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][day])
  }
  assert.equal(count('.yc-weekend'),106)
  assert.ok(select('.yc-weekend[data-value="2028-01-01"]'))
  assert.ok(select('.yc-weekend[data-value="2028-01-02"]'))
  assert.ok(!select('.yc-weekend[data-value="2028-01-03"]'))
  const submit=async(title,end,area="Health")=>{
    const f=select('.yc-editor[open] form')
    f.elements.activity.value=title
    f.elements.area.value=area
    f.elements.end.value=end
    f.querySelector('.yc-primary').click()
    await new Promise(resolve=>setImmediate(resolve))
  }
  await click('ycAdd','2028-02-29')
  await submit('Walk <park>','2028-03-02')
  assert.equal(count('.yc-block'),2)
  assert.match(select('.yc-block').style.gridColumn,/span 1/)
  assert.match(select('.yc-month:nth-child(4) .yc-block').style.gridColumn,/span 2/)
  assert.equal(parseInt(select('.yc-block').style.gridColumn),Number(select('.yc-day[data-value="2028-02-29"]').style.gridColumn))
  const id=select('.yc-block').dataset.value
  const color=()=>select('.yc-block[data-value="'+id+'"]').style.background
  assert.equal(color(),'rgb(77, 168, 136)')
  assert.equal(select('.yc-key[data-value="Health"] svg').getAttribute('fill'),'#4da888')
  assert.equal(data().yearActivities[id].title,'Walk <park>')
  await click('ycAdd','2028-02-29')
  await submit('Rest','2028-03-06')
  assert.equal(count('.yc-block'),4)
  await click('ycFilter','Career')
  assert.equal(count('.yc-block'),0)
  await click('ycFilter','Career')
  await click('ycFilter','Health')
  await click('ycEdit',id)
  assert.equal(select('.yc-editor[open] select').style.getPropertyValue('--area-accent'),'#4da888')
  await submit('Run','2028-02-29','Career')
  assert.equal(color(),'rgb(77, 110, 177)')
  assert.equal(select('.yc-key[data-value="Career"] svg').getAttribute('fill'),'#4d6eb1')
  assert.equal(data().yearActivities[id].title,'Run')
  assert.equal(count('.yc-block'),3)
  await click('ycEdit',id)
  const del=select('.yc-editor[open] .yc-delete')
  del.click()
  del.click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(count('.yc-block'),2)
})

for(const phone of [true,false]) test('Life in weeks preserves events across a range fill and clearing one week, phone='+phone, async t=>{
  const {select,click,data}=await screen(t,phone)
  await click('timeline')
  assert.equal(select('[data-do=lifeWeeks]'),null)
  await click('foundation')
  assert.equal(select('.lw-grid'),null)
  assert.equal(select('.lc-plan-group:last-child button.lc-tool:nth-of-type(4)[data-do=lifeWeeks] span').textContent,'Life in Weeks')
  await click('lifeWeeks')
  assert.equal(select('#le-heading [data-do=back], .le-leading [data-do=back]'),null)
  assert.equal(select('.lw-grid').querySelectorAll('.lw-cell').length,4680)
  assert.equal(select('.lw').dataset.mode,'all')
  await click('weekScale','edit')
  assert.equal(select('.lw').dataset.mode,'edit')
  const save=async()=>{
    select('.lw-dialog footer button:last-child').click()
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(select('.lw-dialog'),null)
  }
  await click('weekEdit','birth')
  select('.lw-dialog input').value='2000-02-29'
  await save()
  await click('weekEdit','51')
  assert.match(select('.lw-dialog').textContent,/2001-02-27/)
  const swatches=[...select('.lw-palette').querySelectorAll('button')]
  assert.deepEqual(swatches.map(b=>b.title),lifeAreaOrder)
  swatches[0].click()
  assert.equal(select('.lw-status').textContent,'Health')
  assert.equal(swatches[0].dataset.color,'#4da888')
  const custom=select('.lw-dialog input[type=color]')
  custom.value='#94caff'
  custom.dispatchEvent(new custom.ownerDocument.defaultView.Event('input',{bubbles:true}))
  select('[aria-label="End age"]').value=1
  select('[aria-label="End week"]').value=1
  select('.lw-dialog textarea').value='Graduation\nMoving day'
  await save()
  const record=()=>data().dashboardSettings.lifeWeeks
  assert.deepEqual([...record().colors.slice(50)],['','#94caff','#94caff'])
  assert.equal(select('.lw-label').textContent,'Graduation · Moving day')
  assert.ok(select('.lw-lines circle'))
  select('.lw-label').click()
  assert.equal(select('.lw-dialog textarea').value,'Graduation\nMoving day')
  assert.equal(select('.lw-dialog input[type=color]').value,'#94caff')
  select('.lw-dialog [data-color=""]').click()
  await save()
  assert.equal(select('.lw').dataset.mode,'edit')
  await click('weekScale','all')
  assert.equal(select('.lw').dataset.mode,'all')
  assert.equal(record().colors[51],'')
  assert.equal(record().colors[52],'#94caff')
  assert.equal(record().events[51],'Graduation\nMoving day')
  await click('back')
  await click('lifeWeeks')
  assert.equal(select('.lw-label').textContent,'Graduation · Moving day')
})

for(const phone of [true,false])test('Year Calendar shared 12 weeks '+phone,async t=>{
  const {click,select,remote,data}=await screen(t,phone)
  await remote(d=>{
    d.twelveWeekPlans={demo:{id:'demo',start:'2026-12-28',goals:[]}}
    d.yearActivities={trip:{id:'trip',area:'Quality of Life',title:'Trip',start:'2027-04-12',end:'2027-04-23'}}
  })
  await click('dashboard')
  assert.equal(select('[data-do="yearCalendar"]').textContent.trim(),'Calendar')
  await click('yearCalendar')
  assert.equal(select('#le-heading').textContent.trim(),'Calendar')
  assert.equal(select('.yc-mode button').textContent,'12 Weeks')
  assert.equal(select('.yc-mode button').getAttribute('aria-pressed'),'true')
  assert.equal(select('.yc').querySelectorAll('.yc-day').length,91)
  await click('ycMode','year')
  assert.equal(select('.yc-mode button:last-child').getAttribute('aria-pressed'),'true')
  while(+select('.yc-bar strong').textContent<2027)await click('ycNext')
  while(+select('.yc-bar strong').textContent>2027)await click('ycPrev')
  const before=copy(data())
  const count=s=>select('.yc').querySelectorAll(s).length
  await click('ycMode','weeks')
  assert.equal(select('.yc-day').dataset.value,'2026-12-28')
  assert.equal(count('.yc-day'),91)
  assert.equal(count('.yc-weekend'),26)
  assert.equal(count('.yc-block'),0)
  assert.equal(count('.yc-month'),13)
  assert.equal(select('.yc-planning strong').textContent,'Planning Week')
  const planning=select('.yc-planning').querySelectorAll('.yc-day')
  assert.equal(planning.length,7)
  assert.equal(planning[0].dataset.value,'2027-03-22')
  assert.equal(planning[6].dataset.value,'2027-03-28')
  await click('ycNext')
  assert.equal(select('.yc-day').dataset.value,'2027-03-29')
  assert.equal(count('.yc-block'),2)
  assert.equal(count('.yc-item'),1)
  await click('ycMode','year')
  assert.equal(count('.yc-block'),1)
  await click('ycMode','weeks')
  assert.equal(count('.yc-block'),2)
  await click('ycPrev')
  assert.equal(select('.yc-day').dataset.value,'2026-12-28')
  assert.deepEqual(copy(data()),before)
})

for(const phone of [true,false])test('Browse intentions from Today '+phone,async t=>{
  const {click,select,data}=await screen(t,phone)
  const yesterday=balanceDate(1),today=balanceDate(0)
  const edit=value=>{
    const input=select('[name=title0]')
    input.value=value
    input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  await click('today')
  edit('Current plan')
  await click('fwBrowse',yesterday)
  const current=copy(data().focus['day:'+today])
  assert.equal(current.items[0].title,'Current plan')
  assert.equal(select('[name=title0]').value,'')
  edit('Earlier plan')
  await new Promise(resolve=>setTimeout(resolve,1100))
  const old=()=>data().focus['day:'+yesterday].items[0]
  assert.equal(old().title,'Earlier plan')
  const id=old().id
  edit('Edited plan')
  await click('fwToggle','0')
  assert.equal(old().title,'Edited plan')
  assert.equal(old().id,id)
  assert.equal(old().status,'Completed')
  assert.equal(select('.td-count').textContent,'1 of 1 complete')
  await click('fwBrowse',balanceDate(2))
  assert.equal(select('[name=title0]').value,'')
  await click('fwBrowse',yesterday)
  assert.equal(select('[name=title0]').value,'Edited plan')
  assert.equal(select('.fw-complete').getAttribute('aria-checked'),'true')
  await click('fwToggle','0')
  assert.equal(old().status,'Unfinished')
  edit('Final edit')
  await click('fwBrowse',today)
  assert.equal(old().title,'Final edit')
  assert.deepEqual(copy(data().focus['day:'+today]),current)
  assert.equal(select('[name=title0]').value,'Current plan')
  const tomorrow=balanceDate(-1)
  const next=select('.td-days button:last-child')
  assert.equal(next.disabled,false)
  assert.equal(next.dataset.value,tomorrow)
  const scroll=select('#le-scroll')
  scroll.scrollTop=480
  await click('fwBrowse',tomorrow)
  assert.equal(scroll.scrollTop,480)
  assert.equal(select('.td-days h2').textContent,'Tomorrow’s Intentions')
  assert.ok(select('.td-days button:last-child').disabled)
  assert.equal(select('[name=title0]').value,'')
  edit('Tomorrow plan')
  await click('fwBrowse',today)
  assert.equal(scroll.scrollTop,480)
  assert.equal(data().focus['day:'+tomorrow].items[0].title,'Tomorrow plan')
  assert.equal(select('[name=title0]').value,'Current plan')
  await click('fwBrowse',tomorrow)
  assert.equal(scroll.scrollTop,480)
  assert.equal(select('[name=title0]').value,'Tomorrow plan')
  assert.equal(select('.td-intentions .fw-complete'),null)
  assert.equal(select('.td-footer [data-do=fwOpen]'),null)
  edit('Updated plan')
  await new Promise(resolve=>setTimeout(resolve,1100))
  assert.equal(scroll.scrollTop,480)
  assert.equal(data().focus['day:'+tomorrow].items[0].title,'Updated plan')
  assert.deepEqual(copy(data().focus['day:'+today]),current)
  assert.equal(old().title,'Final edit')
})

for(const phone of [true,false]) test('Chart links dated events and journal entries '+phone,async t=>{
  const {select,click,data,remote,field}=await screen(t,phone)
  await remote(d=>{
    d.dashboardSettings={lifeWeeks:{birth:'2000-02-29',colors:[],events:{51:'Original'}}}
    Object.assign(d.events[0],{entryType:'journal',entryTime:'10:00',date:'2001-02-27',entryTags:'Travel',title:'Trip',notes:'Walk'})
  })
  await click('legacyTool',['edit','first'])
  select('[name=showOnLifeChart]').click()
  await click('save')
  assert.equal(data().events[0].showOnLifeChart,true)
  await click('dashboard')
  await click('lifeWeeks')
  assert.equal(select('.lw-label').textContent,'Original · Trip')
  await click('datedEvent')
  const save=async()=>{
    select('.lw-dialog footer button:last-child').click()
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(select('.lw-dialog'),null)
  }
  select('.lw-dialog [name=title]').value='Move'
  select('.lw-dialog [name=date]').value='2001-02-26'
  select('.lw-dialog select').value='Health'
  await save()
  assert.equal(select('.lw-label').textContent,'Original · Move · Trip')
  const id=data().dashboardSettings.lifeWeeks.dated[0].id
  await click('datedEvent',id)
  select('.lw-dialog [name=date]').value='2001-02-28'
  await save()
  assert.equal(select('.lw-label[data-value="52"]').textContent,'Move')
  await click('datedEvent',id)
  select('.lw-dialog .remove').click()
  assert.equal(select('.lw-dialog .remove').textContent,'Confirm delete')
  select('.lw-dialog .remove').click()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(data().dashboardSettings.lifeWeeks.dated.length,0)
  await click('edit','first')
  assert.equal(select('[name=showOnLifeChart]').checked,true)
  field('date','2001-02-28')
  field('title','Return trip')
  await click('save')
  if(!select('.lw'))await click('legacyTool',['lifeWeeks'])
  assert.equal(select('.lw-label[data-value="52"]').textContent,'Return trip')
  assert.equal(select('.lw-label[data-value="51"]').textContent,'Original')
  await click('edit','first')
  select('[name=showOnLifeChart]').click()
  await click('save')
  assert.equal(data().events[0].showOnLifeChart,false)
})

for(const phone of [true,false]) test('business timeline shares scheduled weeks and checks '+phone,async t=>{
  const {click,select,remote,data,bridge}=await screen(t,phone)
  const id='cycle-'+'a'.repeat(32),title='Close 6 deals in Q2 (1 in Apr, 2 in May, 3 in Jun)'
  await remote(d=>{d.twelveWeekPlans={[id]:{id,start:balanceDate(14),goals:[
    {id:'g',goalType:'Business',title,tactics:[{id:'a',title:'Example <task>',frequency:'weekly',weeks:[1,3],completedWeeks:[1]}]}
  ]}}})
  await openDashboardTools(click)
  await click('legacyTool',['twelveWeekPlan'])
  assert.equal(select('.tg-head > div').textContent,title)
  assert.equal(select('.tg').querySelector('.tg-months'),null)
  assert.equal(select('.tg-head .tg-weeks').children.length,12)
  assert.equal(select('.tg-grid').querySelectorAll('.tg-slot').length,2)
  assert.equal(select('.tg-name').textContent,'1Example <task>')
  await click('twView','g:List')
  assert.equal(select('.tg-title h3 + [data-do="twGoal"]').textContent,'Edit')
  assert.equal(select('.tw-goal h3').textContent,title)
  await click('twView','g:This Week')
  assert.equal(select('.tg-title h3 + [data-do="twGoal"]').textContent,'Edit')
  assert.equal(bridge.pushes.length,0)
  await click('twCheck','3:a')
  await click('twView','g:Timeline')
  assert.equal(select('.tg-grid').querySelectorAll('[aria-pressed=true]').length,2)
  assert.equal(data().twelveWeekPlans[id].goals[0].title,title)
  await click('twView','g:List')
  await click('twGoal','g')
  assert.equal(select('[name=title]').value,title)
})

for(const phone of [true,false])test('Historical focus counts once across days in the exact cycle week '+phone,async t=>{
  const {click,select,remote,data,bridge}=await screen(t,phone)
  const id='cycle-'+'a'.repeat(32),start='2026-12-28'
  const item=(tactic,week=1,status='Completed')=>({id:tactic,title:tactic,status,tacticLink:[id,start,week,tactic].join('/')})
  await remote(d=>{
    d.twelveWeekPlans={[id]:{id,start,goals:[{id:'g',title:'Work',tactics:['a','b'].map(id=>({id,title:id,frequency:'weekly',weeks:[1,2]}))}]}}
    d.focus={}
    for(const date of ['2026-12-29','2026-12-30','2026-12-31']){
      d.focus['day:'+date]={updated:date,answers:[],items:[item('a'),item('b',1,'Partially completed')],
        history:[{items:[item('b')],updated:date,answers:[]}]}
    }
    d.focus['day:2026-12-29'].items.push(item('b',2))
    d.focus['day:2027-01-04']={updated:'2027-01-04',answers:[],items:[item('b')],history:[]}
  })
  const before=copy(data())
  await click('reviews')
  await click('fwOpen','fwEvening:'+balanceDate(0))
  changeControl(select('#fw-date'),'2027-01-01')
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(select('.review-count').getAttribute('aria-label'),'1 of 2 completed')
  assert.equal(select('.review-goals h2 .review-count').textContent,'1 of 2')
  assert.equal(select('.review-dots').children.length,2)
  assert.equal(select('.review-dots').querySelectorAll('.done').length,1)
  assert.equal(select('.review-goals .ws-track'),null)
  assert.deepEqual(data(),before)
  assert.equal(bridge.pushes.length,0)
})

for(const phone of [true,false])test('Correct intention date without counting today '+phone,async t=>{
  const {click,select,field,data}=await screen(t,phone)
  const prior=balanceDate(1),today=balanceDate(0),later=balanceDate(-5)
  await click('dashboard')
  await click('legacyTool',['fwOpen','fwDay:'+today])
  changeControl(select('#fw-date'),prior)
  field('title0','Office')
  await click('fwSave')
  changeControl(select('#fw-item-0 select'),'Rescheduled')
  field('move',today)
  await click('fwStatus','0')
  await click('today')
  const day=d=>data().focus['day:'+d].items
  const id=day(today)[0].id
  select('.td-correct').open=true
  changeControl(select('#td-date-0'),today)
  await click('fwCorrect',id)
  assert.equal(day(today).length,1)
  changeControl(select('#td-date-0'),later)
  await click('fwCorrect',id)
  assert.equal(day(today).length,0)
  assert.equal(day(prior)[0].to,later)
  assert.equal(day(later)[0].id,id)
  assert.equal(day(later)[0].from,prior)
  assert.equal(day(later)[0].status,'Unfinished')
})
for(const phone of [true,false]) test('Six primary tabs '+phone,async t=>{
  const {select,click}=await screen(t,phone,undefined,undefined,!phone,true)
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

for(const phone of [true,false])test('Today recovers a blank saved title and keeps date controls usable '+phone,async t=>{
  const {click,select,data,field,bridge}=await screen(t,phone)
  const today=balanceDate(0),later=balanceDate(-4),key='day:'+today
  await click('today')
  field('title0','Review')
  field('title1','Office')
  const edit=(i,value)=>{
    const el=select('[name=title'+i+']')
    el.value=value
    el.dispatchEvent(new el.ownerDocument.defaultView.Event('input',{bubbles:true}))
  }
  edit(1,'Office')
  await click('fwSave')
  const saved=copy(data().focus[key])
  edit(1,'')
  await new Promise(resolve=>setTimeout(resolve,50))
  const restored=await screen(t,phone,copy(bridge.drafts))
  await restored.remote(d=>{d.focus={[key]:copy(saved)}})
  await restored.click('today')
  await new Promise(resolve=>setTimeout(resolve,1100))
  assert.equal(restored.select('[name=title1]').value,'Office')
  assert.equal(restored.select('.td-slots').querySelectorAll('.fw-complete').length,2)
  assert.equal(restored.select('.td-slots').querySelectorAll('.td-correct').length,2)
  assert.deepEqual(copy(restored.data().focus[key]),saved)
  assert.equal(select('[name=title1]').value,'Office')
  edit(0,'Revised')
  edit(1,'  ')
  select('.td-correct').open=true
  changeControl(select('#td-date-0'),later)
  await click('fwCorrect',saved.items[0].id)
  assert.deepEqual(copy(data().focus[key].items),[saved.items[1]])
  assert.equal(data().focus['day:'+later].items[0].title,'Revised')
  assert.equal(data().focus['day:'+later].items[0].id,saved.items[0].id)
})
