// Read-only views shared by the site and the signed offline page.
window.logicGuide = ({lessons, language, languageBar, icon, back, link, pad, drillButton=()=>''}) => {
  const {sections, rules, diagnoses, checklist} = window.logicRules;
  const byKey = new Map(rules.map(rule => [rule.key, rule]));
  // The first diagnosis is the only one that owns a lesson and its progress.
  // Secondary references are useful comparisons, even on rules with no primary lesson.
  const primary = id => byKey.get(diagnoses[id].keys[0]);
  const catalog = sections.map((title,index) => {
    const entries = rules.flatMap((rule,n) => rule.section===index ? [{
      rule, number:n+1,
      main:lessons.filter(l=>primary(l.id)===rule),
      related:lessons.filter(l=>diagnoses[l.id].keys.slice(1).includes(rule.key))
    }] : []);
    return {title,index,entries,items:entries.flatMap(entry=>entry.main)};
  });
  const studyOrder = catalog.flatMap(section=>section.items);
  const title = '逻辑基本规律与推理规则';
  const single = (zh,en) => language()==='en' ? en : zh;
  const pair = ([zh,en],tag='p') =>
    (language()==='en' ? '' : `<${tag}>${zh}</${tag}>`) +
    (language()==='zh' ? '' : `<${tag} lang="en">${en}</${tag}>`);
  const name = values => pair(values,'span');
  const intro = () => `<a class="guide-entry" href="#rules">
    <span class="guide-icon">${icon('book',23)}</span>
    <span><strong>${title}</strong><small>${single('从四条基本规律，读懂 28 种谬误','Principles and rules behind 28 fallacies')}</small></span>
    ${icon('next',18)}</a>`;
  const references = [
    ['https://iep.utm.edu/aristotle-logic/', 'Aristotle and logic'],
    ['https://plato.stanford.edu/entries/sufficient-reason/', 'Principle of sufficient reason'],
    ['https://iep.utm.edu/fallacy/', 'Fallacies'],
    ['https://plato.stanford.edu/entries/logic-informal/', 'Informal logic']
  ];
  function index() {
    return `<div class="narrow guide">
      <div class="guide-back">${back('library','谬误图鉴')}${link('drills','规则专项')}</div>
      <h1>${title}</h1>
      <div class="reading-copy">${pair([
        '谬误不一定直接违反某条基本规律。有时前提全真也推不出结论，有时问题出在证据的可靠性、相关性或分量上。',
        'A fallacy need not break a basic law. Sometimes true premises can lead to a false conclusion. Other times the evidence is unreliable, irrelevant or too weak.'
      ])}</div>
      ${languageBar()}
      <details class="guide-checklist"><summary>${single('遇到一个论证，先问这六个问题','Six questions for any argument')}</summary>
        <ol>${checklist.map(q=>`<li>${pair(q)}</li>`).join('')}</ol></details>
      ${sections.map((section,i)=>`<section class="rule-group group-${i}">
        <h2>${name(section)}</h2>
        <div class="rule-list">${rules.map((r,n)=>r.section===i ? `<a href="#rules/${r.key}">
          <b>${pad(n+1)}</b><span>${name(r.name)}</span>${icon('next',17)}</a>` : '').join('')}</div>
      </section>`).join('')}
      <details class="guide-sources"><summary>${single('参考资料与说明','Sources and notes')}</summary>
        ${pair(['这些对应关系根据每讲的例子归纳。一个论证可能有多处问题，链接也包括有助于辨析的相关原则。',
          'The links reflect the examples in these lessons. An argument can have several flaws. Some links point to related principles for comparison.'])}
        ${references.map(([href,label])=>`<a href="${href}" lang="en" target="_blank" rel="noopener noreferrer">${label} ↗</a>`).join('')}
      </details>
    </div>`;
  }
  const inferenceTable = forms => `<div class="inference-table">
    ${pair(['以下四种推法都以“如果 P，那么 Q”为前提。¬ 表示否定，∴ 表示“所以”。',
      'All four start with “If P, then Q.” Read ¬ as “not” and ∴ as “therefore.”'])}
    <ul>${forms.map(([form,valid,zh,en])=>`<li class="${valid?'valid':'invalid'}">
      <span>${name([zh,en])}</span><strong>${form}</strong>
      <b>${valid?single('有效','Valid'):single('无效','Invalid')}</b></li>`).join('')}</ul>
    </div>`;
  const definition = rule => `${rule.formula?`<div class="rule-formula">${rule.formula}</div>`:''}
    <div class="reading-copy">${pair(rule.body)}</div>
    ${rule.forms?inferenceTable(rule.forms):''}`;
  // The argument in the question determines this label, regardless of which
  // answer was selected. Valid checks can use a different rule from the lesson.
  function answer(q) {
    const rule=byKey.get(q.rule);
    if(!rule || !q.reasoning) return '';
    const type=q.valid ? single('符合的规则','Rule applied')
      : rule.section===2 ? single('未满足的论证要求','Unmet standard')
      : rule.section===0 ? single('涉及的逻辑规律','Principle at issue')
      : single('违反的推理规则','Rule violated');
    return `<section class="answer-rule${q.valid?' sound':''}">
      <button data-action="answer-rule/${q.key}" aria-haspopup="dialog">
        <span class="answer-label">${type}</span>
        <strong>${name(rule.name)}</strong>${icon('book',18)}
      </button>
      ${pair(q.reasoning)}
    </section>`;
  }
  function reference(q) {
    const rule=byKey.get(q?.rule);
    if(!rule) return null;
    return {title:single(...rule.name),body:`<div class="guide rule-reference">
      ${language()==='both'?`<p lang="en">${rule.name[1]}</p>`:''}
      ${definition(rule)}
      <div class="rule-application"><strong>${single('回到本题','In this question')}</strong>${pair(q.reasoning)}</div>
    </div>`};
  }
  function detail(rule,from,inLibrary) {
    const n=rules.indexOf(rule);
    const related=lessons.filter(l=>diagnoses[l.id].keys.includes(rule.key));
    const origin=related.find(l=>l.id===Number(from));
    const viaCatalog=from==='library'||inLibrary;
    const viaDrills=from==='drills';
    const viaReview=from==='review';
    const viaProgress=from==='progress';
    const suffix=viaCatalog?'/library':'';
    const nextSuffix=viaProgress?'/progress':viaReview?'/review':viaDrills?'/drills':suffix;
    const returnLink=origin ? back('lesson/'+origin.id+suffix,'返回'+origin.title)
      : viaProgress ? back('progress/'+rule.key,'我的进度')
      : viaReview ? back('review/'+rule.key,'错题本')
      : viaDrills ? back('drills/'+rule.key,'规则专项')
      : viaCatalog ? back('library/'+rule.key,'谬误图鉴') : back('rules','规律与规则目录');
    return `<div class="narrow guide">
      <div class="guide-back">${returnLink}
        ${origin||nextSuffix?link('rules','全部规则'):''}</div>
      <article class="sheet reading">
        <div class="eyebrow">${single(...sections[rule.section])} · ${pad(n+1)} / ${rules.length}</div>
        <h1>${name(rule.name)}</h1>
        ${languageBar()}
        ${definition(rule)}
        <section class="rule-try">
          <h2>${icon('light',20)}${single('想一想','Try it')}</h2>
          ${pair(rule.question)}
          <details><summary>${single('查看解析','Show explanation')}</summary>
            <strong class="tested-rule">${single('本题考查','Focus')} · ${name(rule.name)}</strong>
            ${pair(rule.answer)}</details>
        </section>
        ${drillButton(rule.key,'guide')}
        <section class="related-lessons"><h2>${single('相关谬误','Related fallacies')}</h2>
          ${related.map(l=>`<a href="#lesson/${l.id}${suffix}"><b>${pad(l.id)}</b><span>${name([l.title,l.en])}</span>${icon('next',16)}</a>`).join('')}
        </section>
      </article>
      <div class="spread adjacent">${n?back('rules/'+rules[n-1].key+nextSuffix,single('上一节','Previous')):'<span></span>'}
        ${n+1<rules.length?link('rules/'+rules[n+1].key+nextSuffix,single('下一节','Next')):link(nextSuffix.slice(1)||'rules',single('回到目录','All rules'))}</div>
    </div>`;
  }
  function diagnosis(id,inLibrary=false) {
    const {keys:[key,...related],note}=diagnoses[id];
    const rule=byKey.get(key);
    const route=k=>'rules/'+k+'/'+id+(inLibrary?'/library':'');
    return `<section class="diagnosis">
      <h2>${icon('light',18)}${single('错在哪里？','Where does it go wrong?')}</h2>
      <a class="rule-name" href="#${route(key)}"><span>${name(rule.name)}</span>${icon('next',17)}</a>
      ${pair(note)}
      ${related.map(k=>`<div class="rule-related">${single('关联阅读','See also')} ${link(route(k),single(...byKey.get(k).name))}</div>`).join('')}
    </section>`;
  }
  return {
    intro, diagnosis, answer, reference, catalog, primary, studyOrder,
    page:(key,from,inLibrary=false)=>byKey.has(key)?detail(byKey.get(key),from,inLibrary):index(),
    keywords:id=>[...sections[primary(id).section],...diagnoses[id].keys.flatMap(k=>byKey.get(k).name)].join(' ')
  };
};
