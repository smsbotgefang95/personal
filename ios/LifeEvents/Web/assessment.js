'use strict'
// Assessment v1. Keep stable IDs and the dimension order for historical responses.
// A missing key means unanswered, null means deliberately not applicable, and zero is a real score.
window.LifeAssessment = (() => {
  const area = (id, name, subject, items, journal = name) => ({
    id, name, journal,
    question: 'How satisfied am I with ' + subject + '?',
    dims:items.map(item => item && ({ name:item[0], zh:item[1], question:'How satisfied am I with ' + item[2] + '?' }))
  })
  const areas = window.orderLifeAreas([
    area('health', 'Health & Fitness', 'my health and fitness at this stage of my life', [
      ['Physical health','身体健康','my overall physical health'],
      null, // Retired slot preserves historical answer indexes.
      ['Fitness','体能','my strength, endurance, flexibility and mobility'],
      ['Nutrition','营养','my eating habits'],
      ['Sleep','睡眠','the quality of my sleep and rest'],
      ['Body confidence','身体自信','how I look and feel in my body']
    ], 'Health'),
    area('intellectual', 'Intellectual', 'my intellectual life at this stage of my life', [
      ['Confidence','自信','my confidence in my intellectual abilities'],
      ['Curiosity','好奇心','my exploration of new ideas and interests'],
      ['Learning','学习','how intentionally and consistently I acquire new knowledge and skills'],
      ['Challenge','挑战','how much I stretch my intellectual abilities'],
      ['Critical thinking','批判性思维','my ability to evaluate information and form independent judgments'],
      ['Application','实践','how I apply what I learn to improve my life']
    ]),
    area('emotional', 'Emotional', 'my emotional life at this stage of my life', [
      ['Awareness','觉察','my ability to recognize and understand my emotions'],
      ['Acceptance','接纳','my ability to accept my feelings without judging myself'],
      ['Regulation','调节','the way I manage my emotions and choose my responses'],
      ['Happiness','快乐','the amount of joy, happiness and enjoyment I experience in daily life'],
      ['Inner peace','内心平静','the sense of calm and peace I experience in my everyday life'],
      ['Resilience','韧性','my ability to recover emotionally from difficulties and setbacks']
    ]),
    area('character', 'Character', 'the person I am and the character I demonstrate in my daily life', [
      ['Discipline','自律','my ability to maintain good habits and exercise self-control'],
      ['Order','条理','how I organize my time, environment, information and responsibilities'],
      ['Generosity','慷慨','my willingness to share my time, knowledge and resources with others'],
      ['Humor','幽默','my ability to appreciate humor, laugh at myself and bring lightheartedness into daily life'],
      ['Moderation','节制','my ability to avoid excess and recognize when enough is enough'],
      ['Resolution','决心','my ability to make firm decisions and carry them through despite obstacles']
    ]),
    area('spiritual', 'Spiritual', 'my understanding of existence and the personal philosophy that guides how I live', [
      ['Existence','存在','my exploration of the origins and nature of life, reality and the universe'],
      ['Consciousness','意识','my exploration of consciousness, the mind and the nature of the self'],
      ['Mortality','生死','my understanding and acceptance of death, impermanence and the finite nature of life'],
      ['Meaning','意义','the meaning and purpose I find or create in my life'],
      ['Acceptance','接纳','my ability to embrace uncertainty, change and things beyond my control'],
      ['Wisdom','智慧','how my understanding of life guides my decisions, priorities and way of living']
    ]),
    area('love', 'Love', 'my romantic relationship at this stage of my life', [
      ['Communication','沟通','how openly and honestly we communicate, listen and resolve disagreements'],
      ['Support','支持','how we support each other’s needs, challenges, aspirations and personal growth'],
      ['Connection','情感联结','how emotionally close, loved, appreciated and understood I feel'],
      ['Trust','信任','the honesty, reliability and sense of security in our relationship'],
      ['Independence','独立','the freedom we each have to pursue our interests, make personal choices and maintain our individuality'],
      ['Acceptance','接纳','how we accept each other’s personalities, differences and imperfections']
    ]),
    area('caregiving', 'Parent', 'my relationship with my parent and the care and companionship I provide', [
      ['Companionship','陪伴','the quality and amount of time I spend with my parent'],
      ['Communication','沟通','how we communicate, listen to and understand each other'],
      ['Support','关怀','how I support my parent’s physical, emotional and practical needs'],
      ['Patience','耐心','my ability to respond patiently and compassionately to my parent’s needs, behaviors and changing circumstances'],
      ['Experiences','共同经历','the enjoyable experiences and meaningful memories we create together'],
      ['Appreciation','感恩','how I express love, gratitude and appreciation toward my parent']
    ], 'Parent'),
    area('social', 'Social', 'my friendships and social life at this stage of my life', [
      ['Depth','深度','the closeness and meaningfulness of my personal friendships'],
      ['Breadth','广度','the variety of friends and social circles with whom I can share different interests and activities'],
      ['Support','支持','the emotional and practical support available to me through my friends'],
      ['Reciprocity','互惠','the mutual care, effort and appreciation in my friendships'],
      ['Enjoyment','乐趣','the fun, laughter and enjoyable experiences I share with my friends'],
      ['Balance','平衡','the balance between social interaction and time to myself']
    ]),
    area('financial', 'Financial', 'my financial life and my ability to provide for my present and future needs', [
      ['Security','安全感','my ability to live comfortably without financial worry'],
      ['Retirement','养老','my financial preparation for retirement and old age'],
      ['Growth','增值','the progress I am making in accumulating wealth and increasing my net worth'],
      ['Management','理财','how I manage my income, expenses, savings and investments'],
      ['Organization','条理','how well I organize, track and understand my financial affairs'],
      ['Preparedness','保障','my financial preparation for emergencies, unexpected events and future family responsibilities']
    ]),
    area('career', 'Career', 'my business and the lifestyle it enables me to live', [
      ['Profitability','盈利能力','my business’s profitability and its ability to consistently achieve my financial goals'],
      ['Independence','独立运营','my business’s ability to operate successfully without my daily involvement'],
      ['Efficiency','效率','how effectively my business uses systems, technology and automation to accomplish its work'],
      ['Enjoyment','乐趣','how much I enjoy my day-to-day work'],
      ['Flexibility','灵活性','my freedom to choose when, where and how I work'],
      ['Workload','工作负担','my progress toward working fewer hours while maintaining or increasing my personal income']
    ]),
    area('quality', 'Quality of Life', 'the lifestyle I am living and the quality of my everyday life', [
      ['Environment','居住环境','the beauty, comfort and organization of my home and surroundings'],
      ['Travel','旅行','how frequently I travel and the places, cultures and destinations I explore'],
      ['Leisure','闲暇','the time and opportunities I have to enjoy my hobbies, personal interests and recreational activities'],
      ['Experiences','体验','the variety of new, exciting and memorable experiences in my life'],
      ['Simplicity','简约','how simple, uncluttered and uncomplicated my daily life is'],
      ['Creativity','创造力','the opportunities I have to express my creativity and bring my ideas to life']
    ]),
    area('vision', 'Life Vision', 'the direction my life is taking and the future I am creating for myself', [
      ['Clarity','清晰度','how clearly I can describe the life I want to live in the coming years'],
      ['Alignment','一致性','how closely my current lifestyle, decisions and actions reflect my values and desired future'],
      ['Priorities','优先次序','my ability to identify and focus on what matters most at this stage of my life'],
      ['Integration','协调性','how well my goals across different life areas complement and support one another'],
      ['Planning','规划','the practical plans and milestones I have established to achieve my vision'],
      ['Execution','执行力','how consistently I translate my plans into meaningful actions and progress']
    ])
  ], a => a.journal)
  const levels = {Quick:'Monthly', Full:'Quarterly', Deep:'Yearly'}
  const progress = ['Improving','Stable','Declining']
  const priorities = ['High','Medium','Low']
  const prompts = {
    direction:['Life direction','If my life continued exactly as it is today for the next five years, how would I feel about it?'],
    giving:['Giving','To what extent am I able to use my financial resources to help others and contribute to causes I care about?'],
    vision:['Life vision','What do I want an ordinary day in my future life to look like?'],
    goals:['Annual goals','What would I like to accomplish over the next year?'],
  }
  const editorPrompts = {
    ...prompts,
    preserve:['Preserve','What is going well in my life that I want to continue?'],
    improve:['Improve','What would I most like to improve over the next three months?'],
    release:['Release','What should I stop doing, simplify or let go of to make room for what matters?']
  }
  const recommended = date => {
    const month = Number(date.slice(5,7))
    return month === 12 ? 'Deep' : month%3 === 0 ? 'Full' : 'Quick'
  }
  const scored = n => Number.isInteger(n) && n>=0 && n<=10
  // Saved reviews can contain zero. New answers start at one.
  const rating = n => scored(n) && n >= 1
  const answered = n => n === null || rating(n)
  const historicalAnswer = n => n === null || scored(n)
  const average = xs => {
    const ns = xs.filter(scored)
    return ns.length ? ns.reduce((a,b)=>a+b,0)/ns.length : null
  }
  const create = (date, level = recommended(date)) => ({
    id:'assess-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),
    date, level, step:0, scores:{}, dimensions:{}, alignment:{}, progress:{}, priority:{}, priorities:[]
  })
  const full = r => r.level !== 'Quick'
  const applicable = r => areas.filter(a=>scored(r.scores[a.id]))
  const areaReady = (r, a, accepts = answered) => {
    const id = a.id
    return Array.isArray(r.dimensions[id]) && r.dimensions[id].length===a.dims.length &&
      a.dims.every((d,i)=>!d||accepts(r.dimensions[id][i])) &&
      accepts(r.alignment[id]) && progress.includes(r.progress[id]) && priorities.includes(r.priority[id])
  }
  const hasShape = r => r && /^assess-[a-zA-Z0-9-]+$/.test(r.id) &&
    /^\d{4}-\d\d-\d\d$/.test(r.date) && Number.isFinite(Date.parse(r.date)) &&
    new Date(r.date).toISOString().slice(0,10)===r.date && Object.hasOwn(levels,r.level) &&
    ['scores','dimensions','alignment','priority','progress'].every(k=>r[k] && typeof r[k]==='object' && !Array.isArray(r[k])) &&
    Array.isArray(r.priorities) && ['values', ...Object.keys(editorPrompts)].every(k=> // Validate legacy answers too.
      r[k]===undefined || (typeof r[k]==='string' && r[k].length<=1000))
  const valid = r => {
    if (!hasShape(r) || !scored(r.overall) || Object.keys(r.scores).length!==areas.length ||
      !areas.every(a=>historicalAnswer(r.scores[a.id])) || !applicable(r).length ||
      r.priorities.length>3 ||
      new Set(r.priorities).size!==r.priorities.length ||
      !r.priorities.every(id=>areas.some(a=>a.id===id && scored(r.scores[id])))) return false
    return full(r) ? applicable(r).every(a=>areaReady(r,a,historicalAnswer)) : !r.priorities.length
  }

  const copy = v => JSON.parse(JSON.stringify(v))
  // Preserve hidden answers in an unfinished draft in case N/A was selected by
  // mistake. Never include those answers in the review, averages or saved copy.
  function snapshot(r) {
    const saved=copy(r)
    delete saved.step
    delete saved.hasResultsStep
    delete saved.revising
    for(const {id} of areas) if(saved.scores[id]===null) {
      for(const key of ['dimensions','progress','alignment','priority']) delete saved[key][id]
      if(id==='financial') delete saved.giving
    }
    return saved
  }
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const tag = s => '<p class="la-tag">'+esc(s)+'</p>'
  const note = s => '<p class="la-note">'+esc(s)+'</p>'
  const human = date => new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
  const score = v => scored(v) ? String(v) : 'N/A'
  const avg = values => average(values)?.toFixed(1) ?? 'N/A'
  const marks = Array.from({length:10},(_,i)=>i+1)
  const anchor = [null,'Completely dissatisfied','Very dissatisfied','Dissatisfied','Somewhat dissatisfied','Mixed','Somewhat satisfied','Satisfied','Very satisfied','Extremely satisfied','Completely satisfied']
  const title = (main, sub='',a) => '<h2>'+(a?areaName(a):esc(main))+'</h2>' + (sub ? note(sub) : '')
  const nav = (...items) => '<div class="la-nav">'+items.join('')+'</div>'
  const btn = (action,label,primary=false) =>
    `<button type="button" data-la="${esc(action)}" class="${primary?'le-go':'le-ghost'}">${esc(label)}</button>`
  const areaName = a => `<span class="area-name"${window.lifeAreaAccent?.(a.journal)||''}>${esc(a.name)}</span>`
  const label = (name,zh='') => '<strong>'+esc(name)+'</strong>'+(zh?' <span lang="zh-Hans">'+esc(zh)+'</span>':'')
  const comment = (r,key) => `<label class="le-field la-field">
    <span>${label(editorPrompts[key][0])} <small>Optional</small></span>
    <span>${esc(editorPrompts[key][1])}</span>
    <textarea rows="2" maxlength="1000" name="${key}">${esc(r[key])}</textarea></label>`
  const select = (key, value, values, text, detail='') => {
    const title=text+(detail?'<span class="la-detail">'+esc(detail)+'</span>':'')
    if(values===marks) {
      const id='la-'+esc(key)
      return `<div class="la-select la-rating" role="radiogroup" aria-labelledby="${id}">
        <span id="${id}">${title}</span>
        ${value===0?'<small>Choose (previously 0)</small>':''}
        <div class="la-number-line">${[...marks,null].map(n=>
          `<label style="--mark:${n===null?'var(--body)':n<4?'#f05252':n<8?'#ffcf28':'#35bd72'}"><input type="radio" name="${esc(key)}" value="${n??'na'}"${value===n?' checked':''}><span>${n??'N/A'}</span></label>`).join('')}</div></div>`
    }
    const id='la-'+esc(key)
    return `<div class="la-select la-rating" role="radiogroup" aria-labelledby="${id}">
      <span id="${id}">${title}</span>
      <div class="la-choices">${(values===progress?[...values].reverse():values).map((v,i)=>
        `<label style="--mark:${['#f05252','#ffcf28','#35bd72'][i]}">
          <input type="radio" name="${esc(key)}" value="${esc(v)}"${value===v?' checked':''}>
          <span>${esc(v)}</span>
        </label>`).join('')}</div></div>`
  }
  const scaleGuide = () =>
      `<div class="la-scale la-area-guide" role="group" aria-label="Rating guide">${marks.map(n=>
        `<div class="la-score"><strong style="color:${scoreColor(n)}">${n}</strong> <span>${anchor[n]}</span></div>`).join('')}</div>`
  function overall(r) {
    return title('Life satisfaction','Considering all aspects of my life, how satisfied am I with my life at this stage?')+
      `<div class="la-scale" role="group" aria-label="Overall life satisfaction">${marks.map(n=>
        `<div class="la-score"><button type="button" style="--rating:${scoreColor(n)}" data-la="rate:${n}" aria-label="${n} · ${anchor[n]}" aria-pressed="${r.overall===n}">${n}</button>
          <span aria-hidden="true">${anchor[n]}</span></div>`).join('')}</div>
        <div class="la-answer" aria-live="polite">${r.overall===0?'Previous rating was 0. Choose a rating from 1 to 10.':anchor[r.overall]||'Choose a rating from 1 to 10'}</div>`+
      comment(r,'direction')
  }
  function rateAreas(r) {
    return title('My 12 life areas','Give each area its own score. A 10 means you’re fully satisfied at this stage of life, even if you have more goals.')+
      scaleGuide()+
      note('Choose N/A if an area doesn’t apply.')+
      areas.map(a=>select('scores:'+a.id, r.scores[a.id], marks, '<strong>'+areaName(a)+'</strong>',a.question)).join('')
  }
  function dimensions(r, a) {
    const k = a.id
    return title(a.name,'These ratings help explain your score. Your own rating stays independent.',a)+
      scaleGuide()+note('Choose N/A if a rating doesn’t apply.')+
      a.dims.map((d,i)=>!d?'':select('dimensions:'+k+':'+i,r.dimensions[k]?.[i],marks,label(d.name,d.zh),d.question)).join('')+
      select('alignment:'+k,r.alignment[k],marks,label('Alignment'),'How satisfied am I with how closely this area reflects my vision for my life?')+
      select('progress:'+k,r.progress[k],progress,label('Progress'),'How has this area changed in the past three months?')+
      select('priority:'+k,r.priority[k],priorities,label('Priority'),'How much attention does this area need next quarter?')+
      (k==='financial'?comment(r,'giving'):'')
  }
  function prioritiesPage(r,reference) {
    return title('Looking ahead','Choose up to three areas for the next 90 days. You decide which goals become actions.')+
      reference()+
      ['preserve','improve','release'].map(k=>comment(r,k)).join('')+
      `<h3>Quarterly priorities</h3><div class="la-picks">${applicable(r).map(a=>
        `<label><input type="checkbox" name="priorities" value="${a.id}" ${r.priorities.includes(a.id)?'checked':''}>
          <span>${areaName(a)}<small>${esc(r.priority[a.id])} priority</small></span></label>`).join('')}</div>`
  }

  // One sector per area. Unrated areas never get a zero-radius score.
  const scoreColor = v => !Number.isFinite(v) ? 'var(--body)' :
    window.lifeAreaColor?.(scoreArea(v)) || (v < 4 ? 'var(--la-low)' : v < 8 ? 'var(--la-mid)' : 'var(--status-green)')
  const scoreArea = v => v < 4 ? 'Love' : v < 8 ? 'Financial' : 'Health'
  function wheel(r,previous) {
    const radius = 32.6
    const point = (i,d) => {
      const angle = i*Math.PI/6
      return [50+d*Math.sin(angle),50-d*Math.cos(angle)].map(n=>Number(n.toFixed(3)))
    }
    const labels = [], connectors = []
    const sectors = areas.map(({id,name,journal},i)=>{
      const v = r.scores[id]
      const arc = d => `M50 50 L${point(i-.475,d)} A${d} ${d} 0 0 1 ${point(i+.475,d)} Z`
      const [x,y] = point(i,radius)
      const side = i===3 || i===9
      const above = i<3 || i>9
      const align = side ? (i===3?'right':'left') : (above?'top':'bottom')
      // Fan the diagonals out so long names clear the rim.
      const [endX,endY] = point(i,side ? 35 : 39.5)
      const labelX = endX + ([2,4].includes(i)?3:[8,10].includes(i)?-3:0)
      const markX = side ? (i===3?92.5:7.5) : labelX
      const markY = side ? 56 : endY + (above?-7.2:7.2)
      labels.push(`<div class="la-result la-${align}" style="left:${labelX}%;top:${endY}%">${areaName({name,journal})}</div>`)
      connectors.push(`<g fill="var(--area-text,var(--body))"${window.lifeAreaAccent?.(journal)||''}>
        <line x1="${x}" y1="${y}" x2="${labelX}" y2="${endY}" stroke="var(--area-text,var(--body))" stroke-width=".24" stroke-opacity=".8"/>
        <circle cx="${x}" cy="${y}" r=".64" stroke="var(--paper)" stroke-width=".2"/></g>`)
      const change = previous ? comparison(v,previous.scores[id]) : ''
      return `<g class="la-slice"${window.lifeAreaAccent?.(journal)||''} tabindex="0" role="button" aria-label="${esc(name)}, ${score(v)}${change}">
        <path d="${arc(radius)}" fill="var(--soft)"/>
        ${scored(v)&&v>0?`<path d="${arc(radius*v/10)}"${window.lifeAreaAccent?.(scoreArea(v))||''} fill="var(--area-accent, var(--body))"/>`:''}
        <g class="la-tip" transform="translate(${markX} ${markY})" aria-hidden="true">
          <rect x="-6.4" y="-2.55" width="12.8" height="5.1" rx="2.55" fill="var(--paper)" stroke="var(--area-ink,var(--body))" stroke-width=".2"/>
          <text text-anchor="middle" dy=".35em" font-size="3.3" font-weight="650" fill="${scoreColor(v)}">${scored(v)?v+' / 10':'N/A'}</text>
        </g></g>`
    }).join('')
    const rings = [2,4,6,8,10].map(n=>`<circle cx="50" cy="50" r="${radius*n/10}"/>`).join('')
    return `<div class="la-wheel"><svg viewBox="0 0 100 100">${sectors}
      <g pointer-events="none"><g fill="none" stroke="var(--edge)" stroke-width=".19" opacity=".64">${rings}</g>
      ${connectors.join('')}</g></svg>${labels.join('')}</div>`
  }
  function wheelInteraction(e) {
    const slice = e.target.closest('.la-slice')
    if (!slice) return
    if (e.key==='Escape') return slice.blur()
    if (e.type==='keydown' && !['Enter',' '].includes(e.key)) return
    e.preventDefault()
    slice.focus({preventScroll:true})
  }
  function comparison(v,previous) {
    if (!scored(v)||!scored(previous)) return ''
    const delta = v-previous
    return delta===0 ? ', unchanged' : ', change '+(delta>0?'+':'')+delta
  }
  const metric = (name,value,suffix="") => `<div><small>${esc(name)}</small><b style="color:${scoreColor(Number(value))}">${esc(value)}${suffix}</b></div>`
  const dimensionScores=(r,a)=>(r.dimensions[a.id]||[]).filter((_,i)=>a.dims[i])
  function dimensionDetails(r,edit) {
    return `<section class="la-dimensions"><h3>Dimension details</h3>${applicable(r).map((a,i)=>{
      const k = a.id, value = r.scores[k], mean = avg(dimensionScores(r,a))
      const details=`<details class="la-key">
        <summary style="--rating:${scoreColor(value)}">
          <span class="la-detail-name">${window.lifeAreaIcon?.(a.journal) || ''}${areaName(a)}</span>
          <span class="la-meter" aria-hidden="true"><span style="width:${value*10}%"></span></span>
          <span class="la-detail-score">${score(value)}<small>/10</small></span>
        </summary>
        <dl>
          <div><dt>Average</dt><dd style="color:${scoreColor(Number(mean))}">${mean}</dd></div>
          <div><dt>Alignment</dt><dd style="color:${scoreColor(r.alignment[k])}">${score(r.alignment[k])}</dd></div>
          <div><dt>Progress</dt><dd>${esc(r.progress[k])}</dd></div>
          <div><dt>Priority</dt><dd>${esc(r.priority[k])}</dd></div>
        </dl>
        ${a.dims.map((d,i)=>!d?'':`<div class="la-line"><span>${d.name} <span lang="zh-Hans">${d.zh}</span></span><span class="la-detail-score" style="color:${scoreColor(r.dimensions[k][i])}">${score(r.dimensions[k][i])}</span></div>`).join('')}
      </details>`
      return edit ? `<div class="la-edit-row">${details}<button type="button" class="le-ghost" data-la="edit:${i+2}" aria-label="Edit ${esc(a.name)} dimensions">Edit</button></div>` : details
    }).join('')}</section>`
  }
  function summary(r,previous,ratingsOnly=false,steps,chartOnly=false) {
    const values=applicable(r).flatMap(a=>dimensionScores(r,a))
    const insights = []
    const ranked = applicable(r).sort((a,b)=>r.scores[b.id]-r.scores[a.id])
    const strongest = ranked[0]
    if (strongest && r.scores[strongest.id]!==r.scores[ranked.at(-1).id]) {
      const highest = ranked.filter(a=>r.scores[a.id]===r.scores[strongest.id])
      insights.push('Highest satisfaction in '+highest.map(a=>a.name).join(', ')+'.')
      if(ratingsOnly) {
        const lowest = ranked.filter(a=>r.scores[a.id]===r.scores[ranked.at(-1).id])
        insights.push('Lowest satisfaction in '+lowest.map(a=>a.name).join(', ')+'.')
      }
    }
    if(previous) {
      const down = ranked.filter(a=>scored(previous.scores[a.id]) && r.scores[a.id]<previous.scores[a.id])
      if(down.length) insights.push('Lower than last time in '+down.map(a=>a.name).join(', ')+'.')
    }
    const focus = ranked.filter(a=>r.priority[a.id]==='High' && (ratingsOnly || !r.priorities.includes(a.id)))
    if(focus.length) insights.push((ratingsOnly?'High priority — ':'High priority outside your current focus — ')+focus.map(a=>a.name).join(', ')+'.')
    if(chartOnly) return wheel(r,previous)+insights.map(note).join('')
    return `<div class="la-metrics">${metric('Overall',r.overall,' / 10')}${metric('Area average',avg(Object.values(r.scores)))}
       ${full(r)?metric('Dimension avg.',avg(values)):''}</div>`+
      note('Your own satisfaction ratings stand alone. Averages exclude N/A.')+
      (steps?`<div class="la-nav">${btn('edit:0','Edit overall score')}${btn('edit:1','Edit area scores')}</div>`:'')+
      '<h3>Life wheel</h3>'+
      wheel(r,previous)+
      (ratingsOnly && insights.length?'<div class="la-insights">'+insights.map(note).join('')+'</div>':'')+
      (full(r)?dimensionDetails(r,steps):'')+
      (steps && full(r)?`<div class="la-nav">${steps.map((step,i)=>['Assessment results','Annual review','Quarterly priorities'].includes(step.name)?btn('edit:'+i,(step.name==='Assessment results'?'View ':'Edit ')+step.name.toLowerCase()):'').join('')}</div>`:'')+
      (!ratingsOnly && r.priorities.length?'<h3>Quarterly priorities</h3>'+'<p class="la-note">'+r.priorities.map(k=>areaName(areas.find(a=>a.id===k))).join(', ')+'</p>':'')+
      (r.giving?.trim()?`<div class="la-answer-text"><strong>${prompts.giving[0]}</strong><p>${esc(r.giving)}</p></div>`:'')
  }
  function history(records,trend='overall') {
    if(!records.length) return note('Your saved assessments and trends will appear here.')
    const trendValue = r => trend==='overall'?r.overall:r.scores[trend]
    const key = areas.find(a=>a.id===trend)?.name || 'Life satisfaction'
    return '<h3>History & trends</h3>'+
      `<label class="le-field">Compare scores over time<select name="trend"${window.lifeAreaAccent?.(areas.find(a=>a.id===trend)?.journal)||''}>
       ${[{id:'overall',name:'Life satisfaction'},...areas].map(a=>`<option value="${a.id}" ${a.id===trend?'selected':''}>${a.name}</option>`).join('')}</select></label>
       <div class="la-trend" aria-label="${key} over time">${records.map(r=>{
         const v=trendValue(r)
         return `<button type="button" data-la="open:${esc(r.id)}"><span>${esc(human(r.date))}<small>${r.level}</small></span>
           <span class="la-track" aria-hidden="true"><span style="width:${scored(v)?v*10:0}%;background:${scoreColor(v)}"></span></span><b style="color:${scoreColor(v)}">${score(v)}</b>›</button>`
       }).join('')}</div>`
  }
  function home(today,draft,records) {
    const suggested = recommended(today)
    const captions = {
      Quick:'Life satisfaction and 12 area ratings · 3–5 min',
      Full:'Add dimensions, reflections and priorities · 20–30 min',
      Deep:'Include vision and annual goals · 1–2 hours'
    }
    const picker = draft ? `<div class="la-insights">${tag('In progress')}${title(draft.level+' assessment',human(draft.date))}
       ${nav(btn('resume','Continue assessment',true),btn('discard','Discard draft'))}
       <div class="la-confirm" hidden>${note('Delete the unfinished assessment? Saved assessments won’t change.')}${nav(btn('keep','Keep draft'),btn('remove','Delete draft'))}</div></div>` :
      '<div class="la-levels">'+Object.keys(levels).map(level=>
        `<button type="button" data-la="start:${level}" class="${suggested===level?'la-suggested':''}">
        <span>${tag(levels[level]+(suggested===level?' · Suggested':''))}<strong>${level}</strong>${note(captions[level])}</span>
        <span aria-hidden="true">›</span></button>`).join('')+'</div>'
    return title(draft?'Continue your review':'Choose a review',draft?'': 'A longer assessment includes the shorter one.')+
      picker+`<section class="la-history">${history(records)}</section>`+nav(btn('close','Done'))
  }

  function dropdown(name,text,value,options) {
    return `<label>${esc(text)}<select name="${name}">
      ${value===undefined||value===''?'<option value="" disabled selected>Choose</option>':''}
      ${options.map(v=>`<option value="${v??'na'}"${v===value?' selected':''}>${v??'N/A'}</option>`).join('')}
    </select></label>`
  }
  const symbol=a=>window.lifeAreaIcon?.(a.journal)||''
  const averages=r=>metric('Area average',avg(Object.values(r.scores)))+
    metric('Dimension avg.',avg(applicable(r).flatMap(a=>dimensionScores(r,a))))
  function areaEditor(r,index) {
    const a=areas[index], k=a.id, choices=[...marks,null]
    return `<small>AREA ${index+1} OF ${areas.length}</small><h3 tabindex="-1">${symbol(a)}${esc(a.name)}</h3>`+
      note(a.question)+(scored(r.scores[k])?
        a.dims.map((d,i)=>d?dropdown('dimensions:'+k+':'+i,d.name,r.dimensions[k]?.[i],choices):'').join('')+
        dropdown('alignment:'+k,'Alignment',r.alignment[k],choices)+
        dropdown('progress:'+k,'Progress',r.progress[k],progress)+
        dropdown('priority:'+k,'Priority',r.priority[k],priorities)+
        (k==='financial'?comment(r,'giving'):'')
        :note('Choose a score for this area to rate its details.'))+
      nav(index?btn('area:'+(index-1),'‹ Previous area'):'',index<areas.length-1?btn('area:'+(index+1),'Next area ›'):'')
  }
  function dashboard(r,previous,index) {
    return `<div class="la-overview">${title('Assessment results')}
      ${dropdown('overall','Overall',r.overall,marks)}<div class="la-averages">${averages(r)}</div></div>
      ${scaleGuide()}
      <div class="la-board">
      <div class="la-list"><h3>My 12 life areas</h3>${note('Choose a score, or select Details to review an area.')}
      ${areas.map((a,i)=>`<div class="la-row" data-index="${i}">
        <button type="button" data-la="area:${i}">${symbol(a)}${esc(a.name)}</button>
        <div role="radiogroup" aria-label="${esc(a.name)}">${[...marks,null].map(v=>
          `<label><input type="radio" name="scores:${a.id}" value="${v??'na'}"${v===r.scores[a.id]?' checked':''}><span>${v??'N/A'}</span></label>`).join('')}</div>
        <button type="button" class="la-open" aria-label="Details for ${esc(a.name)}" data-la="area:${i}" aria-pressed="${index===i}">${index===i?'Viewing ✓':'Details ›'}</button>
      </div>`).join('')}</div>
      <div class="la-side"><div class="la-tabs">${btn('details','Area details')}${btn('chart','Life wheel')}</div>
      <div class="la-editor">${areaEditor(r,index)}</div>
      <div class="la-chart" hidden>${summary(r,previous,true,null,true)}</div></div></div>`
  }
  // Screens are derived from the saved answers. N/A removes that area's follow-up page.
  function pages(r,previous,index=0) {
    const result=[
      {name:'Life satisfaction', draw:()=>overall(r), ready:()=>rating(r.overall)},
      {name:'Life areas', draw:()=>rateAreas(r), ready:()=>areas.every(a=>answered(r.scores[a.id])) && applicable(r).length>0}
    ]
    if(full(r)) {
      for(const a of applicable(r)) result.push({name:a.name,draw:()=>dimensions(r,a),ready:()=>areaReady(r,a)})
      const ratings = () => summary(snapshot(r),previous,true)
      const reference = () => `<details class="la-reference">
        <summary>View assessment results <span style="color:${scoreColor(r.overall)}">${r.overall} / 10 overall</span></summary>
        <div class="la-reference-body" role="region" aria-label="Assessment results" tabindex="0">${ratings()}</div>
      </details>`
      result.push({name:'Assessment results',draw:()=>dashboard(r,previous,index),
        ready:()=>applicable(r).length>0 && applicable(r).every(a=>areaReady(r,a)),
        next:r.level==='Deep'?'Continue to reflection':'Continue to priorities'})
      if(r.level==='Deep') result.push({name:'Annual review',draw:()=>title('A year ahead')+reference()+['vision','goals'].map(k=>comment(r,k)).join('')})
      result.push({name:'Quarterly priorities',draw:()=>prioritiesPage(r,reference)})
    }
    result.push({name:'Review',draw:()=>title('Review before saving',human(r.date))+summary(snapshot(r),null,false,result)})
    return result
  }
  function mount(root,opts) {
    const records=(opts.records||[]).filter(valid).slice().sort((a,b)=>
      b.date.localeCompare(a.date)||b.id.localeCompare(a.id))
    if(opts.draft && !hasShape(opts.draft)) {
      root.innerHTML='<section class="la-review">'+title('Draft unavailable','This draft could not be read. It was left unchanged.')+btn('close','Back')+'</section>'
      root.querySelector('button').onclick=opts.onClose
      return
    }
    let r=opts.draft ? copy(opts.draft) : null
    if(r && records.some(x=>x.id===r.id)) r=null
    // The first reflection in an older draft now opens on results. Later
    // drafts keep their place, including those already on the final review.
    if(r && full(r) && !r.hasResultsStep && Number.isInteger(r.step) && r.step>2+applicable(r).length) r.step++
    let current=records.find(x=>x.id===opts.openId)
    let editing=opts.openId==='draft' && !!r, saving=false
    const find = selector => root.querySelector(selector)
    function error(message) {
      const target=find('.la-error')
      if(!target) return
      target.textContent=message
      if(message) target.scrollIntoView?.({block:'nearest'})
    }
    let index=0, onResults=false
    const previous=()=>records.find(x=>x.date<=r.date)
    let boardObserver
    function alignTables() {
      boardObserver?.disconnect()
      const board=find('.la-board')
      if(!board) return
      const first=find('.la-row'), side=find('.la-side'), field=find('.la-editor label')
      first.style.removeProperty('--details-offset')
      if(!field || find('.la-editor').hidden || typeof ResizeObserver==='undefined') return
      const align=()=>{
        // Measure inside each column so sticky scrolling cannot change the gap.
        const top=el=>el.getBoundingClientRect().top
        const gap=top(field)-top(side)-(top(first)-top(board)-board.clientTop-
          parseFloat(getComputedStyle(board).paddingTop)-parseFloat(getComputedStyle(first).marginTop))
        first.style.setProperty('--details-offset',Math.max(0,gap)+'px')
      }
      boardObserver=new ResizeObserver(align)
      for(const el of board.querySelectorAll('.la-tabs, .la-list>h3, .la-list>.la-note, .la-editor>h3, .la-editor>.la-note')) boardObserver.observe(el)
      align()
    }
    function displayArea(i,chart=false) {
      index=i
      const side=find('.la-side')
      if(!side) return
      const rows=root.querySelectorAll('.la-row')
      rows.forEach((row,j)=>{
        const button=row.querySelector('.la-open'), active=!chart && j===i
        button.setAttribute('aria-pressed',String(active))
        button.textContent=active?'Viewing ✓':'Details ›'
      })
      find('.la-editor').hidden=chart
      find('.la-chart').hidden=!chart
      if(chart) find('.la-chart').innerHTML=summary(r,previous(),true,null,true)
      else find('.la-editor').innerHTML=areaEditor(r,i)
      rows[i].after(side)
      alignTables()
      const target=chart?find('.la-tabs'):find('.la-editor h3')
      target.focus({preventScroll:true})
      if(getComputedStyle(find('.la-list')).display!=='contents') rows[i].scrollIntoView({block:'start'})
    }
    function form() {
      const steps=pages(r,previous(),index)
      if(full(r)) r.hasResultsStep=true
      const limit=steps.findIndex(s=>s.ready&&!s.ready())
      const max=limit<0?steps.length-1:limit
      r.step=Math.min(Number.isInteger(r.step)&&r.step>=0?r.step:0,max)
      const step=steps[r.step]
      const resultsIndex=steps.findIndex(s=>s.name==='Assessment results')
      if(r.step>=resultsIndex && r.revising==='ratings') delete r.revising
      onResults=r.step===resultsIndex
      const last=r.step===steps.length-1
      const status=full(r)&&r.step<2?step.name:'Step '+(r.step+1)+' of '+steps.length
      return `<div class="la-bar">${tag(r.level+' · '+status)}${btn('pause','Save for later')}</div>
        <progress aria-label="Assessment progress" max="${full(r)&&r.step<2?steps.length+areas.length-applicable(r).length:steps.length}" value="${r.step+1}"></progress>
        ${step.draw()}
        ${nav(r.step?btn('back','Back'):'',r.revising==='ratings'?btn('results','Return to results'):r.revising&&!last?btn('review','Return to review'):'',last?btn('save','Save assessment',true):btn('next',step.next||'Next',true))}`
    }
    function result() {
      const previous=records[records.indexOf(current)+1]
      return tag('Saved · '+current.level)+title(human(current.date))+
        nav(btn('home','All assessments'),opts.onPlan?btn('plan','Plan next steps',true):'')+
        summary(current,previous)+nav(btn('close','Done'))
    }
    function render(scroll=true) {
      const html=editing?form():current?result():home(opts.today,r,records)
      root.innerHTML=`<section class="la-review" aria-label="Life assessment">${html}<p role="alert" class="la-error"></p></section>`
      if(editing && onResults) {
        const side=find('.la-side')
        if(side) find(`[data-index="${index}"]`).after(side)
      }
      alignTables()
      if(scroll) {
        const heading=find('h2')
        heading?.setAttribute('tabindex','-1')
        heading?.focus({preventScroll:true})
        find('.la-review')?.scrollIntoView?.({block:'start'})
      }
    }
    // Update the journal draft immediately. The journal serializes native writes.
    let writing=Promise.resolve(true)
    async function write() {
      try { if(await opts.onDraft(copy(r))!==false) return true } catch {}
      error('Could not save this draft. Keep this page open and try again.')
      return false
    }
    function remember() {return writing=write()}
    function move(to) {
      r.step=to
      render()
      remember()
    }
    function onChange(e) {
      const el=e.target
      if(!el.name || saving || (e.type==='input' && el.tagName!=='TEXTAREA')) return
      if(!editing) {
        if(el.name==='trend' && !current) {
          find('.la-history').innerHTML=history(records,el.value)
          find('select[name=trend]').focus({preventScroll:true})
        }
        return
      }
      const [field,k,i]=el.name.split(':')
      const value=el.value
      error('')
      if(field==='overall' && rating(Number(value))) r.overall=Number(value)
      else if(field==='priorities'){
        if(el.checked && r.priorities.length>=3) {
          el.checked=false
          return error('Choose up to three areas. Uncheck one to make room.')
        }
        r.priorities=Array.from(root.querySelectorAll('input[name=priorities]:checked'),x=>x.value)
      } else if(['scores','dimensions','alignment'].includes(field)) {
        const n=value==='na'?null:value===''?'':Number(value)
        if(n!=='' && !answered(n)) return
        el.closest?.('.la-rating')?.querySelector('small')?.remove()
        // Dense arrays keep blank and N/A distinct through JSON serialization.
        if(field==='dimensions') (r.dimensions[k]??=Array(6).fill(''))[i]=n
        else if(n==='') delete r[field][k]
        else r[field][k]=n
      } else if(field==='progress'||field==='priority') r[field][k]=value
      else if(Object.hasOwn(editorPrompts,field)) r[field]=value.slice(0,1000)
      else return
      if(onResults && ['scores','dimensions','priority'].includes(field)) {
        if(field==='scores') {
          r.step=2+applicable(r).length
          find('progress')?.setAttribute('max',pages(r).length)
          const bar=find('.la-bar .la-tag')
          if(bar) bar.textContent=r.level+' · Step '+(r.step+1)+' of '+pages(r).length
          const meter=find('progress')
          if(meter) meter.value=r.step+1
          if(areas[index].id===k && find('.la-editor')) {
            find('.la-editor').innerHTML=areaEditor(r,index)
            alignTables()
          }
        }
        const stats=find('.la-averages')
        if(stats) stats.innerHTML=averages(r)
        const chart=find('.la-chart')
        if(chart && !chart.hidden) chart.innerHTML=summary(r,previous(),true,null,true)
      }
      remember()
    }
    async function click(e) {
      const item=e.target.closest('button[data-la]')
      if(!item || item.disabled || saving) return
      const [action,arg]=item.dataset.la.split(':')
      if(action==='close') return opts.onClose()
      if(action==='plan') return opts.onPlan(copy(current))
      if(action==='home') {current=null; return render()}
      if(action==='open') {current=records.find(x=>x.id===arg);return render()}
      if(action==='keep'||action==='discard') {find('.la-confirm').hidden=action==='keep';return}
      if(action==='resume'||action==='start') {
        if(!r && action==='start') r=create(opts.today,arg)
        if(!r) return
        editing=true
        return move(r.step)
      }
      if(action==='pause'||action==='remove'||action==='save') {
        if(action==='save' && (!valid(r) || pages(r).some(s=>s.ready && !s.ready()))) return error('Check any missing ratings before saving.')
        saving=true
        const controls=Array.from(root.querySelectorAll('button,select,textarea,input'))
        controls.forEach(el=>el.disabled=true)
        try {
          if(action==='save') {
            await writing
            const saved=snapshot(r)
            if(await opts.onSave(copy(saved))===false) return error('Could not save. Your draft is still available.')
            current=saved
            records.unshift(saved)
            records.sort((a,b)=>b.date.localeCompare(a.date))
            r=null
          } else if(action==='remove') {
            await writing
            if(await opts.onDraft(null)===false) return error('Could not discard the draft. Try again.')
            r=null
          } else if(!await remember()) return
          editing=false
          render()
        } catch {
          error('Could not finish saving. Please try again.')
        } finally {
          saving=false
          controls.forEach(el=>el.disabled=false)
        }
        return
      }
      if(!editing) return
      if(action==='rate') {
        if(!rating(Number(arg))) return
        r.overall=Number(arg)
        root.querySelectorAll('.la-scale button').forEach(b=>b.setAttribute('aria-pressed',String(b===item)))
        find('.la-answer').textContent=anchor[r.overall]
        error('')
        return remember()
      }
      if(action==='area') return displayArea(Number(arg))
      if(action==='details'||action==='chart') return displayArea(index,action==='chart')
      if(action==='edit') {
        r.revising=true
        return move(Number(arg))
      }
      if(onResults && ['next','review','back'].includes(action)) {
        if(!applicable(r).length) return error('Choose a score for at least one area.')
        const missing=areas.findIndex(a=>scored(r.scores[a.id])&&!areaReady(r,a))
        if(missing>=0) {
          displayArea(missing)
          find('.la-editor select:has(option:checked[value=""])')?.focus()
          return error('Complete the ratings for '+areas[missing].name+'.')
        }
        r.priorities=r.priorities.filter(id=>scored(r.scores[id]))
      }
      if(action==='back') return move(r.step-1)
      if(action!=='results' && action!=='next' && action!=='review') return
      const step=pages(r)[r.step]
      if(step.ready&&!step.ready()) {
        const first=Array.from(root.querySelectorAll('.la-rating:not(:has(:checked)) input, select')).find(el=>el.type==='radio'||el.value==='')
        if(r.step===0) return error('Choose an overall rating from 1 to 10.')
        if(!first) return error('Choose a rating for at least one area.')
        error('Choose a response for each item. Use N/A if a rating does not apply.')
        first.focus()
        return
      }
      if(r.step===1) r.priorities=r.priorities.filter(id=>scored(r.scores[id]))
      if(action==='results') return move(pages(r).findIndex(s=>s.name==='Assessment results'))
      move(action==='review'?pages(r).length-1:r.step+1)
    }
    function interact(e) {
      const slice=e.target.closest('.la-slice')
      if(!slice) return e.type==='keydown'?undefined:click(e)
      if(!editing || !onResults || e.key==='Escape') return wheelInteraction(e)
      if(e.type==='keydown' && !['Enter',' '].includes(e.key)) return
      e.preventDefault()
      displayArea(Array.from(root.querySelectorAll('.la-chart .la-slice')).indexOf(slice))
    }
    root.onclick=root.onkeydown=interact
    root.oninput=onChange
    root.onchange=onChange
    render(false)
  }
  return {areas, recommended, create, valid, average, mount}
})()
