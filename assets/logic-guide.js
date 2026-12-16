// Read-only views shared by the site and the signed offline page.
window.logicGuide = ({lessons, language, languageBar, icon, back, link, pad}) => {
  const {sections, rules, diagnoses, checklist} = window.logicRules;
  const byKey = new Map(rules.map(rule => [rule.key, rule]));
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
      ${back('library','谬误图鉴')}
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
  function detail(rule,from) {
    const n=rules.indexOf(rule);
    const related=lessons.filter(l=>diagnoses[l.id].keys.includes(rule.key));
    const origin=related.find(l=>l.id===Number(from));
    return `<div class="narrow guide">
      <div class="guide-back">${origin?back('lesson/'+origin.id,'返回'+origin.title):back('rules','规律与规则目录')}
        ${origin?link('rules','全部规则'):''}</div>
      <article class="sheet reading">
        <div class="eyebrow">${single(...sections[rule.section])} · ${pad(n+1)} / ${rules.length}</div>
        <h1>${name(rule.name)}</h1>
        ${languageBar()}
        ${rule.formula?`<div class="rule-formula">${rule.formula}</div>`:''}
        <div class="reading-copy">${pair(rule.body)}</div>
        ${rule.forms?inferenceTable(rule.forms):''}
        <section class="rule-try">
          <h2>${icon('light',20)}${single('想一想','Try it')}</h2>
          ${pair(rule.question)}
          <details><summary>${single('查看解析','Show explanation')}</summary>${pair(rule.answer)}</details>
        </section>
        <section class="related-lessons"><h2>${single('相关谬误','Related fallacies')}</h2>
          ${related.map(l=>`<a href="#lesson/${l.id}"><b>${pad(l.id)}</b><span>${name([l.title,l.en])}</span>${icon('next',16)}</a>`).join('')}
        </section>
      </article>
      <div class="spread adjacent">${n?back('rules/'+rules[n-1].key,single('上一节','Previous')):'<span></span>'}
        ${n+1<rules.length?link('rules/'+rules[n+1].key,single('下一节','Next')):link('rules',single('回到目录','All rules'))}</div>
    </div>`;
  }
  function diagnosis(id) {
    const {keys:[key,...related],note}=diagnoses[id];
    const rule=byKey.get(key);
    const route=k=>'rules/'+k+'/'+id;
    return `<section class="diagnosis">
      <h2>${icon('light',18)}${single('错在哪里？','Where does it go wrong?')}</h2>
      <a class="rule-name" href="#${route(key)}"><span>${name(rule.name)}</span>${icon('next',17)}</a>
      ${pair(note)}
      ${related.map(k=>`<div class="rule-related">${single('关联阅读','See also')} ${link(route(k),single(...byKey.get(k).name))}</div>`).join('')}
    </section>`;
  }
  return {
    intro, diagnosis,
    page:(key,from)=>byKey.has(key)?detail(byKey.get(key),from):index(),
    keywords:id=>diagnoses[id].keys.flatMap(k=>byKey.get(k).name).join(' ')
  };
};
