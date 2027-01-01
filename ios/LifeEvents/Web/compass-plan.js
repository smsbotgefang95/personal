'use strict'
// Work back from an outcome. Only the host can save plans and schedule actions.
window.CompassPlan = (() => {
  const horizons = [
    ['annual', 'Year', 'What will be different a year from now?'],
    ['quarter', 'Quarter', 'What would be a meaningful result in 90 days?'],
    ['month', 'Month', 'Which milestone will I reach this month?'],
    ['week', 'Week', 'What will I finish in Weekly Focus?'],
    ['task', 'Day', 'What is my next concrete action?']
  ]
  const examples = {
    'career/Independence': [
      'Take a two-week vacation without managing daily operations.',
      'Let the team handle routine decisions on its own for five workdays.',
      'Hand off routine lead follow-up and test the process for one full day.',
      'Agree with the team on which decisions need my input.',
      'List the three lead follow-up decisions my team most often asks me to make.'
    ],
    'caregiving/Companionship': [
      'Make regular time together beyond errands and appointments.',
      'Find a twice-monthly routine we both look forward to.',
      'Try two outings and find out which one we want to repeat.',
      'Spend an unhurried afternoon together.',
      'Call my parent and ask what would be fun to do together this weekend.'
    ],
    'quality/Creativity': [
      'Create and print a book of twelve travel stories to share with family.',
      'Finish the first three stories for a travel photo book.',
      'Complete a four-page travel story.',
      'Finish the first page with photos and captions.',
      'Choose five favorite travel photos for the first page of my photo book.'
    ]
  }
  // A small practice and a first step for each dimension, in assessment order.
  const practices = {
    health: [
      ['make time for physical well-being', 'List two activities that leave me feeling well.'],
      ['protect a break in the afternoon', 'Block ten minutes for a break during my usual afternoon slump.'],
      ['make movement enjoyable', 'Pick an activity I enjoy and block time for it.'],
      ['plan a meal I look forward to', 'Choose a recipe and list the ingredients I need.'],
      ['make space for rest before bed', 'Choose one evening task to move earlier.'],
      ['appreciate what my body can do', 'Write down one thing my body made possible today.']
    ],
    intellectual: [
      ['explain an idea in my own words', 'Record a one-minute explanation of something I recently learned.'],
      ['explore an unfamiliar question', 'Write down a question I keep coming back to.'],
      ['learn a new skill', 'Choose one skill and bookmark a first lesson.'],
      ['work through a challenging problem', 'Pick a problem and write down what makes it difficult.'],
      ['question one assumption', 'Write down evidence that would change my mind about a decision.'],
      ['put a new idea into practice', 'Choose one idea from my reading and name a way to test it.']
    ],
    emotional: [
      ['name what I am feeling', 'Write down a feeling and what happened just before it.'],
      ['acknowledge a difficult feeling without judgment', 'Describe a recent feeling without labeling it good or bad.'],
      ['pause before a difficult response', 'Choose one conversation where taking a pause could help.'],
      ['make time for a small pleasure', 'Set aside ten minutes for something I enjoy.'],
      ['protect a quiet moment', 'Choose a quiet place for a short break today.'],
      ['reflect on how I recovered from a setback', 'Note one thing that helped me through a previous setback.']
    ],
    character: [
      ['keep one small daily promise', 'Choose a five-minute habit and a cue to start it.'],
      ['put things back in their places', 'Choose a permanent home for three frequently misplaced things.'],
      ['offer practical help', 'Ask a friend what would make their week easier.'],
      ['share a lighthearted moment', 'Send a funny memory to someone who was there.'],
      ['recognize when I have done enough', 'Set a stopping point for one open-ended task.'],
      ['follow through on a difficult decision', 'Choose one unresolved decision and take the first step.']
    ],
    spiritual: [
      ['explore a question about existence', 'Write down one question about the universe I want to understand.'],
      ['reflect on the nature of awareness', 'Observe my thoughts for five minutes and record what surprised me.'],
      ['reflect on how I use my limited time', 'Write down one experience I would regret postponing.'],
      ['notice what gives my days meaning', 'Describe a moment that felt meaningful this week.'],
      ['practice living with uncertainty', 'Name one unanswered question I can set aside today.'],
      ['apply my philosophy to a decision', 'Write down a principle to guide one choice I face today.']
    ],
    love: [
      ['listen to each other without distractions', 'Ask my partner when we could have an uninterrupted conversation.'],
      ['offer the kind of help my partner wants', 'Ask what would make this week easier.'],
      ['make time for closeness', 'Choose one evening activity we both enjoy.'],
      ['keep an agreement we make together', 'Check in about an outstanding promise.'],
      ['protect time for our individual interests', 'Discuss one personal activity each of us wants to make time for.'],
      ['make room for our differences', 'Notice one preference I can respect without needing to share it.']
    ],
    caregiving: [
      ['spend unhurried time together', 'Ask my parent what would be fun to do together.'],
      ['listen to a family story', 'Ask my parent about a favorite childhood memory.'],
      ['help with a practical need', 'Ask which errand or household task would be most helpful.'],
      ['pause before responding', 'Choose a calm response to a recurring frustration.'],
      ['try a new outing together', 'Find two accessible places to visit together.'],
      ['express gratitude to my parent', 'Share a specific memory of something I appreciate.']
    ],
    social: [
      ['make time for a close friend', 'Invite a close friend to have a long conversation.'],
      ['join a shared-interest activity', 'Find a local activity I would like to try.'],
      ['ask for support when I need it', 'Identify a friend I could ask for help and reach out.'],
      ['make space for mutual care', 'Ask a friend about something important in their life and share my own update.'],
      ['plan something playful with friends', 'Invite a friend to try a fun activity together.'],
      ['balance company and solitude', 'Mark one social block and one quiet block on my calendar.']
    ],
    financial: [
      ['check in on everyday expenses', 'List recurring expenses I want to understand better.'],
      ['review my retirement plans', 'Write down a question for my next retirement review.'],
      ['review progress toward a savings goal', 'Find the latest figure I use to track that goal.'],
      ['review where my money goes', 'Set aside fifteen minutes to review recent spending.'],
      ['keep financial records organized', 'Make a list of financial documents I still need to organize.'],
      ['check my emergency preparations', 'List essential documents and where to find them.']
    ],
    career: [
      ['review profitability by project', 'Choose one completed project and list its direct costs.'],
      ['delegate a recurring decision', 'Name a routine decision I can hand off.'],
      ['simplify a repetitive process', 'List three manual steps in a routine workflow.'],
      ['make time for work I enjoy', 'Identify a task I enjoyed last week and reserve time for another.'],
      ['protect a flexible block in my schedule', 'Choose a meeting that could become an asynchronous update.'],
      ['track work hours alongside results', 'Estimate the hours spent on my three largest tasks last week.']
    ],
    quality: [
      ['improve one area of my home', 'Choose one corner to refresh and take a before photo.'],
      ['explore a new destination', 'Shortlist two places I would enjoy visiting.'],
      ['protect time for a hobby', 'Reserve half an hour for a favorite hobby.'],
      ['try something new', 'Choose a local experience I have never tried.'],
      ['remove a source of daily clutter', 'Clear one small surface I use every day.'],
      ['finish a small creative project', 'Gather materials for a first draft.']
    ],
    vision: [
      ['describe my ideal future', 'Write three details of a typical day in my ideal life.'],
      ['align my schedule with my values', 'Choose a value and identify a calendar entry that supports it.'],
      ['focus on what matters most', 'Pick one activity to stop or postpone this week.'],
      ['connect two life goals', 'Identify a shared activity that supports two different goals.'],
      ['break a goal into dated steps', 'Write the next milestone for one active goal.'],
      ['complete one meaningful next step', 'Choose a priority and spend ten minutes on its first task.']
    ]
  }
  function suggest(area, dimension) {
    const i = area.dims.findIndex(d => d?.name === dimension)
    const preset = examples[area.id + '/' + dimension]
    const [habit, first] = practices[area.id]?.[i] || ['review my priorities', 'Choose my next action.']
    const phrases = preset || [
      `Build a lasting routine to ${habit}.`,
      `During 8 of the next 12 weeks, ${habit}.`,
      `Find two opportunities to ${habit} and note what worked.`,
      `${habit[0].toUpperCase() + habit.slice(1)} and record how it went.`,
      first
    ]
    return Object.fromEntries(horizons.map(([key], index) => [key, phrases[index]]))
  }
  function monthEnd(date) {
    const [year, month] = date.split('-').map(Number)
    return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
  }
  const isoDate = d => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d
  const showDate = d => isoDate(d) ? new Date(d).toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'}) : ''
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]))
  const button = (key, label, value = '', style = 'le-ghost') =>
    `<button type="button" class="${style}" data-cp="${key}" value="${esc(value)}">${esc(label)}</button>`
  const select = (key, title, list, value, empty) => {
    const options = list.map(x => [x.id, x.title])
    if (empty) options.unshift(['', empty])
    if (value && !options.some(([id]) => id === value)) options.push([value, 'Previous selection unavailable'])
    return `<label class="le-field">${title}<select name="${key}"${key==='area' ? window.lifeAreaAccent?.(window.LifeAssessment?.areas.find(a=>a.id===value)?.journal)||'' : ''}>${options.map(([id, text]) =>
      `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`
  }
  const currentDate = p => isoDate(p.scheduledDate) ? p.scheduledDate : p.date
  function reviewFlag(p, today) {
    if (p.due < today) return 'Milestone date passed. Review the outcome.'
    if (p.status === 'Completed') return 'Action complete. Choose a next step.'
    if (currentDate(p) < today) return 'Action date passed. Check progress or reschedule.'
    if (currentDate(p) > p.due) return 'Action moved past the milestone. Review the dates.'
    if (p.status === 'Needs review') return 'Review this action in Follow-through.'
    if (p.status !== 'Scheduled') return 'Action not yet scheduled.'
    return ''
  }

  function mount(el, options) {
    const { today, areas, record, plans = [], goals = [], commitments = [] } = options
    const lookup = id => areas.find(a => a.id === id)
    const active = id => plans.find(p => p.area === id)
    const approved = (record?.priorities || []).filter(lookup)
    const room = plans.length < 3
    const node = document.createElement('section')
    node.className = 'cp-view le-length'
    el.replaceChildren(node)
    const find = selector => node.querySelector(selector)
    const field = name => find(`[name="${name}"]`)
    const original = id => plans.find(p => p.id === id)
    const opened = original(options.openId)
    let plan = options.draft ? {...options.draft} : opened ? {...opened} : null
    let dirty = !!options.draft
    let busy = false
    const generated = new Set()
    function priorityText(id) {
      const score = record?.scores?.[id]
      const area = lookup(id)
      return `<span class="area-name"${window.lifeAreaAccent?.(area?.journal)||''}>${esc(area?.name || id)}</span>` + (typeof score === 'number' ? ` · ${score}/10` : '')
    }
    function direction(id) {
      const goal = goals.find(g=>g.id===id)
      if (!goal) return ''
      const chain = [...(goal.parents||[])]
      if (goal.horizon && goal.horizon!=='Annual') chain.push({label:goal.horizon,title:goal.title})
      return chain.length?'<dl>'+chain.map(g=>'<div><dt>'+esc(g.label)+'</dt><dd>'+esc(g.title)+'</dd></div>').join('')+'</dl>':''
    }
    function summary(p) {
      const warning = reviewFlag(p, today)
      const moved = currentDate(p) !== p.date
      return `<article class="cp-summary">
        <div class="cp-line"><h3>${priorityText(p.area)}</h3><span class="cp-chip">${esc(p.status || 'Planned')}</span></div>
        <p class="cp-muted">${esc(p.dimension)} · ${moved ? 'Moved to ' : ''}${showDate(currentDate(p))}</p>
        <p class="cp-task">${esc(p.task)}</p>
        ${warning ? `<p class="cp-note">${warning}</p>` : ''}
        <details><summary>Why this matters</summary>${direction(p.goal)}<dl>${horizons.slice(0,4).reverse().map(([k,label]) =>
          `<div><dt>${label}</dt><dd>${esc(p[k])}${k === 'month' ? ' · ' + showDate(p.due) : ''}</dd></div>`).join('')}</dl></details>
        <div class="cp-buttons">
          ${button('edit', 'Review plan', p.id, 'le-go')}
          ${button('next', 'Plan next action', p.id)}
          ${options.onArchive ? button('archive', 'Archive', p.id, 'cp-link') : ''}
        </div>
      </article>`
    }
    function overview() {
      const pending = approved.filter(id => !active(id))
      const remaining = areas.filter(a => !active(a.id)).map(a => ({id:a.id, title:a.name}))
      const first = pending[0] || remaining[0]?.id
      return `<div class="cp-line"><h2>My priorities</h2><span class="cp-chip">${plans.length} of 3</span></div>
        ${options.onDirection ? `<div class="cp-review">
          <div class="cp-buttons">${button('direction','Life Vision & Goals','','le-link')}</div>
          <p class="cp-muted">Review your values, mission and vision alongside your 10-, 5- and 3-year goals. Then connect an annual goal to this plan.</p></div>` : ''}
        ${record ? `<div class="cp-review">
          <strong>${esc(record.level)} assessment · ${showDate(record.date)}</strong>
          ${record.improve ? `<p>${esc(record.improve)}</p>` : ''}
          ${pending.length ? `<p class="cp-muted">Still to plan</p>
          <div class="cp-buttons">${pending.map(id => room ? button('start', 'Plan ' + lookup(id).name, id, 'le-go') :
            `<span>${priorityText(id)}</span>`).join('')}</div>` : ''}
        </div>` : ''}
        ${plans.map(summary).join('')}
        ${room ? `<div class="cp-add">${select('area', 'Life area', remaining, first)}
          ${button('add', 'New plan', '', pending.length ? 'le-ghost' : 'le-go')}</div>` :
          `<p class="cp-muted">Archive a priority to make room for another. Existing goals and scheduled actions stay in place.</p>`}
        ${!plans.length ? '<p class="cp-muted">Work back from your yearly goal to one small action. Scheduling is optional.</p>' : ''}
        <div class="cp-buttons">${button('close','Close')}</div>`
    }
    function scheduleNote() {
      return (plan.goal ? 'Scheduling adds the milestone to the selected goal.' : 'Scheduling creates a yearly goal with this milestone.') +
        ' It adds the 90-day outcome to the quarterly dashboard and links Weekly Focus and a daily intention for the selected date. Earlier actions stay in place.'
    }
    function editor() {
      const area = lookup(plan.area)
      const source = plan.assessment && plan.assessment === record?.id ? record : null
      const dims = area.dims.map((dimension, i) => {
        if (!dimension) return null
        const {name, zh} = dimension
        const score = source?.dimensions?.[area.id]?.[i]
        return {id:name, title:name + ' ' + zh + (typeof score === 'number' ? ` · ${score}/10` : score === null ? ' · N/A' : '')}
      }).filter(Boolean)
      const prompts = suggest(area,plan.dimension)
      const choices = goals.map(g=>({id:g.id,title:[g.horizon,g.title].filter(Boolean).join(' · ')}))
      const linked = select('goal', 'Life Vision &amp; Goals', choices, plan.goal, 'Create a goal when scheduled')+
        '<div data-direction>'+direction(plan.goal)+'</div>'
      const habit = select('commitment', 'Linked commitment or habit', commitments, plan.commitment, 'None')
      const dateField = (key,title) => `<label class="le-field">${title}<input type="date" name="${key}" value="${esc(plan[key])}"></label>`
      const steps = horizons.map(([key,title,prompt]) =>
        `<div class="cp-step"><div class="cp-step-name">${title}</div><div class="cp-controls">
          ${key==='annual' ? linked : ''}
          <label class="le-field"><span>${prompt}</span>
            <textarea rows="2" name="${key}" maxlength="200" placeholder="${esc(prompts[key])}">${esc(plan[key])}</textarea>
          </label>
          ${key==='month' ? dateField('due','Milestone due') : key==='task' ? dateField('date','Action date') + habit : ''}
        </div></div>`).join('')
      const saved = original(plan.id)
      return `<div class="cp-line"><h2><span class="area-name"${window.lifeAreaAccent?.(area.journal)||''}>${esc(area.name)}</span></h2>${button('back', 'All priorities')}</div>
        ${source ? `<details class="cp-review"><summary>${esc(source.level)} assessment · ${showDate(source.date)}</summary>
          <p>${priorityText(plan.area)}</p>
          ${['goals','preserve','improve','release'].filter(k=>source[k]).map(k =>
            `<p><strong>${k === 'goals' ? 'Annual goals' : k[0].toUpperCase()+k.slice(1)}</strong> ${esc(source[k])}</p>`).join('')}</details>` : ''}
        ${saved && currentDate(saved) !== saved.date ? `<p class="cp-note">Your scheduled action moved to ${showDate(currentDate(saved))}. This plan keeps its original date. Use Follow-through to change the existing action.</p>` : ''}
        <div class="cp-add">${select('dimension', 'Focus dimension', dims, plan.dimension)}
          ${button('suggest','Fill empty steps')}</div>
        <p class="cp-muted" data-hint aria-live="polite">What would make this area one point better? Use your own words or try editable suggestions.</p>
        <div class="cp-steps">${steps}</div>
        <div class="cp-review">
          <strong>Save plan only</strong><p>Keep these steps together without adding anything to your schedule.</p>
          <strong>Save and schedule</strong><p data-scheduling>${scheduleNote()}</p>
          <div class="cp-buttons">${button('save','Save plan only') + button('activate','Save and schedule','','le-go')}</div>
        </div>
        <div class="cp-buttons">${button('back','All priorities')}
          ${saved && options.onArchive ? button('archive','Archive plan',saved.id,'cp-link') : ''}</div>`
    }
    function draw(move = true) {
      node.innerHTML = (plan ? editor() : overview()) + '<p class="le-error" role="alert"></p>'
      if (move) {
        const heading = find('h2')
        heading.tabIndex = -1
        heading.focus({preventScroll:true})
        heading.scrollIntoView?.({block:'nearest'})
      }
    }
    function notice(message) {
      const alert = find('[role="alert"]')
      alert.textContent = message
      if (message) alert.scrollIntoView?.({block:'nearest'})
    }
    function remember() {
      dirty = true
      return options.onDraft?.({...plan})
    }
    function start(id) {
      const area = lookup(id)
      if (!area || active(id) || !room) return
      const idPart = Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('')
      plan = {
        id:'plan-' + idPart, area:id, dimension:area.dims[0].name,
        annual:'', quarter:'', month:'', due:monthEnd(today), week:'', task:'', date:today,
        goal:'', commitment:'', assessment:record?.id || ''
      }
      draw()
    }
    function update(event) {
      const {name, value} = event.target
      if (!plan || busy || !name || value === plan[name]) return
      notice('')
      plan[name] = value
      generated.delete(name)
      if (name === 'dimension') {
        const prompts = suggest(lookup(plan.area), value)
        for (const [k] of horizons) {
          field(k).placeholder = prompts[k]
          if (generated.has(k)) field(k).value = plan[k] = prompts[k]
        }
        find('[data-hint]').textContent = generated.size ? 'Updated suggested steps. Your own wording stays the same.' : 'Use your own words or fill empty steps with editable suggestions.'
      }
      if (name === 'goal') {
        const goal = goals.find(g => g.id === value)
        find('[data-direction]').innerHTML=direction(value)
        if (goal && (!goal.horizon || goal.horizon==='Annual') && (!plan.annual.trim() || generated.has('annual'))) {
          field('annual').value = plan.annual = goal.title.slice(0,200)
          generated.delete('annual')
        }
        find('[data-scheduling]').textContent = scheduleNote()
      }
      remember()
    }
    function applySuggestions() {
      const prompts = suggest(lookup(plan.area), plan.dimension)
      let count = 0
      for (const [k] of horizons) if (!plan[k].trim()) {
        field(k).value = plan[k] = prompts[k]
        generated.add(k)
        count++
      }
      find('[data-hint]').textContent = count ? 'Review and edit these suggestions before saving.' : 'All steps have text. Clear a step to try a suggestion.'
      if (count) remember()
    }
    function validate(schedule) {
      if (!original(plan.id) && (!room || active(plan.area))) return 'This area or all three priority slots are already in use.'
      if (!lookup(plan.area)?.dims.some(d => d?.name === plan.dimension)) return 'Choose a focus dimension.'
      for (const [key,label] of horizons) {
        if (!plan[key].trim() || plan[key].trim().length>200) {
          field(key).focus()
          return `Enter the ${label.toLowerCase()} step in 200 characters or fewer.`
        }
      }
      if (!isoDate(plan.due) || !isoDate(plan.date)) return 'Choose both the milestone date and the action date.'
      if (plan.date > plan.due) return 'Choose an action date on or before the milestone date.'
      if (schedule && plan.date < today) return 'Choose today or a later date to schedule this action.'
      if (schedule && plan.goal && !goals.some(g=>g.id===plan.goal)) return 'Choose an available goal or create a new one.'
      if (schedule && plan.commitment && !commitments.some(c=>c.id===plan.commitment)) return 'Review the unavailable commitment before scheduling.'
      return ''
    }
    async function submit(action, data) {
      busy = true
      node.setAttribute('aria-busy','true')
      node.inert = true
      try {
        await action(data)
      } catch (error) {
        notice(error?.message || 'Could not save this change. Review your plan and try again.')
      } finally {
        node.inert = false
        node.removeAttribute('aria-busy')
        busy = false
      }
    }
    node.oninput = node.onchange = update
    node.onclick = async event => {
      const b = event.target.closest('[data-cp]')
      if (!b || busy) return
      const op = b.dataset.cp
      const saved = original(b.value)
      if (op === 'close') return options.onClose()
      if (op === 'direction') return options.onDirection?.()
      if (op === 'add' || op === 'start') return start(op === 'add' ? field('area').value : b.value)
      if (op === 'archive' && saved) return submit(options.onArchive, saved)
      if (op === 'edit' || op === 'next') {
        if (!saved) return
        plan = {...saved}
        if (op === 'next') {
          plan.task = ''
          plan.date = today
          if (plan.due < today) {
            plan.due = monthEnd(today)
            plan.month = ''
            plan.week = ''
          }
          remember()
        }
        draw()
        if (op === 'next') field(plan.month ? 'task' : 'month').focus()
      } else if (op === 'suggest') applySuggestions()
      else if (op === 'back' || op === 'discard') {
        if (op === 'back' && dirty) {
          find('[role="alert"]').innerHTML = `<div class="cp-review">Return to all priorities and discard these unsaved edits?
            <div class="cp-buttons">${button('keep','Keep editing') + button('discard','Discard edits')}</div></div>`
          find('[data-cp="keep"]').focus()
          return
        }
        if (dirty) await options.onDraft?.(null)
        dirty = false
        generated.clear()
        plan = null
        draw()
      } else if (op === 'keep') notice('')
      else if (op === 'save' || op === 'activate') {
        const error = validate(op === 'activate')
        if (error) return notice(error)
        const data = {...plan}
        for (const [key] of horizons) data[key] = data[key].trim().replace(/[\r\n]+/g,' ')
        return submit(op === 'activate' ? options.onActivate : options.onSave, data)
      }
    }
    draw(false)
  }
  return {mount, suggest}
})()
