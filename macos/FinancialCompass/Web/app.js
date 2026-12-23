'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const paths = {
    x: 'M6 6l12 12M6 18 18 6',
    menu: 'M3 6h18M3 12h18M3 18h18',
    right: 'M9 5l7 7-7 7',
    down: 'M5 9l7 7 7-7',
    eye: 'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
    hidden: 'M3 3l18 18M6 6Q4 8 2 12q5 9 14 7M10 5q7-2 12 7l-3 4M10 10a3 3 0 0 0 4 4',
    refresh: 'M20 5v6h-6M20 11a8.2 8.2 0 1 0-.7 5',
    search: 'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0ZM15 15l6 6',
    calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4M16 3v4',
    clock: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0ZM12 7v5l3 2',
    all: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    good: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0ZM8 12l3 3 5-6',
    warning: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0ZM12 7v6m0 3v.3',
    card: 'M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M7 15h3',
    transfer: 'M3 8h17l-4-4M21 16H4l4 4',
    bag: 'M5 8h14l1 13H4ZM9 11V6a3 3 0 1 1 6 0v5',
    food: 'M4 3v5q0 3 3 3t3-3V3M7 3v18M19 14h-4q0-9 4-11v18',
    home: 'M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9',
    trend: 'M3 19h18M4 15l6-6 4 3 6-7m-5 0h5v5',
    incoming: 'M19 5 5 19M5 8v11h11',
    travel: 'M3 13h18M5 13l2-7h10l2 7M4 13v6h16v-6M7 16h1m8 0h1M6 19v2m12-2v2',
    receipt: 'M5 3h14v18l-4-2-3 2-3-2-4 2ZM9 8h6m-6 4h6'
  };
  function icon(key) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    for (const [name, value] of Object.entries({ viewBox:'0 0 24 24', width:19, height:19,
      fill:'none', stroke:'currentColor', 'stroke-linecap':'round', 'stroke-linejoin':'round',
      'stroke-width':1.75, 'aria-hidden':true })) svg.setAttribute(name, value);
    path.setAttribute('d', paths[key]);
    svg.append(path);
    return svg;
  }
  document.querySelectorAll('[data-icon]').forEach(el => el.append(icon(el.dataset.icon)));

  // Provider strings are always text, never markup or URLs.
  function node(tag, classes, ...parts) {
    const el = document.createElement(tag);
    el.className = classes;
    el.append(...parts);
    return el;
  }
  const span = (classes, ...parts) => node('span', classes, ...parts);
  const ledger = byId('ledger'), nav = byId('accounts'), query = byId('query');
  const range = byId('range'), pending = byId('pending'), privacy = byId('privacy');
  const scope = byId('scopeName'), dialog = byId('details'), sync = byId('sync');
  const compact = window.matchMedia('(max-width:820px)');
  const usd = new Intl.NumberFormat('en-US', { style:'currency', currency:'USD' });
  const dayLabel = new Intl.DateTimeFormat('en-US', { timeZone:'UTC', weekday:'long', month:'short', day:'numeric' });
  const fullDate = new Intl.DateTimeFormat('en-US', { timeZone:'UTC', month:'short', day:'numeric', year:'numeric' });
  const timestamp = new Intl.DateTimeFormat('en-US', { timeZone:'America/New_York', month:'short', day:'numeric',
    hour:'numeric', minute:'2-digit', timeZoneName:'short' });
  const dateOf = day => new Date(day + 'T00:00:00Z');
  const shift = (day, n) => new Date(+dateOf(day) + n * 86400000).toISOString().slice(0, 10);
  const lastUpdate = a => a.updatedAt ? timestamp.format(new Date(a.updatedAt)) : 'Time unavailable';
  let snapshot, selected = '', view = 'personal', hidden = false, failed = false;
  const accounts = new Map(), collapsed = new Set();
  const views = {personal:'Personal accounts', business:'Business accounts', all:'All accounts'};
  const groups = {cash:'Cash', credit:'Credit cards', investment:'Investments', business:'Business', inactive:'Inactive'};
  const bankMarks = new Map([
    ['Bank of America',['BA','rose']], ['Chase',['Ch','blue']], ['Fidelity',['F','mint']],
    ['CIT Bank',['CT','lilac']], ['Citi',['Ci','blue']], ['Capital One',['C1','rose']],
    ['Merrill',['M','sand']], ['Apple Wallet',['A','pearl']]
  ]);
  const primary = a => a.calculated ? a.name : a.institution;
  const shortName = a => primary(a) + (a.mask ? ' · ' + a.mask : '');
  const subtitle = a => a.calculated ? 'Calculated' : (a.mask ? a.mask + ' · ' : '') + a.name;
  const fullName = a => a.calculated ? a.name : shortName(a) + ' · ' + a.name;
  const groupOf = a => a.inactive ? 'inactive' : a.business && view === 'all' ? 'business' : a.kind;
  function filterAccounts() {
    accounts.clear();
    for (const a of snapshot.accounts) {
      if (view === 'all' || (!a.inactive && (view === 'business') === a.business)) accounts.set(a.id, a);
    }
    if (!accounts.has(selected)) selected = '';
  }
  const countLabel = n => n.toLocaleString('en-US') + (n === 1 ? ' transaction' : ' transactions');

  function money(value, activity = false) {
    if (value == null) return span('money', 'Unavailable');
    const sign = value < 0 ? '−' : activity && value > 0 ? '+' : '';
    const color = !hidden && activity && value > 0 ? ' incoming' : '';
    return span('money' + color, hidden ? '••••' : sign + usd.format(Math.abs(value) / 100));
  }
  function setDrawer(open) {
    byId('shell').classList.toggle('open', open);
    byId('shade').hidden = !open;
    byId('main').inert = open;
    byId('openNav').setAttribute('aria-expanded', String(open));
    if (open) byId('closeNav').focus();
    else if (compact.matches) byId('openNav').focus();
  }
  function choose(id) {
    selected = id;
    setDrawer(false);
    nav.querySelectorAll('[data-account]').forEach(btn =>
      btn.setAttribute('aria-current', String(btn.dataset.account === id)));
    render();
  }
  function accountButton(id, style, ...content) {
    const el = node('button', style, ...content);
    el.setAttribute('aria-current', String(selected === id));
    el.dataset.account = id;
    el.onclick = () => choose(id);
    return el;
  }
  function drawAccounts() {
    const scroll = nav.scrollTop;
    const total = accounts.size + (accounts.size === 1 ? ' account' : ' accounts');
    const all = accountButton('', 'all', icon('all'), 'All transactions', span('total', total));
    nav.replaceChildren(all);
    for (const [key, label] of Object.entries(groups)) {
      const items = [...accounts.values()].filter(a => groupOf(a) === key);
      if (!items.length) continue;
      const head = node('button', 'group', label, icon('down'));
      const list = node('div', 'accountList');
      list.hidden = collapsed.has(key);
      head.setAttribute('aria-expanded', String(!list.hidden));
      head.onclick = () => {
        list.hidden = !list.hidden;
        if (list.hidden) collapsed.add(key);
        else collapsed.delete(key);
        head.setAttribute('aria-expanded', String(!list.hidden));
      };
      nav.append(head, list);
      items.sort((a,b) => shortName(a).localeCompare(shortName(b)));
      for (const a of items) {
        const [mark, tint] = bankMarks.get(a.institution) || ['B','pearl'];
        const title = span('primary', primary(a));
        if (a.warning) {
          const dot = span('dot');
          dot.setAttribute('role', 'img');
          dot.setAttribute('aria-label', a.warning);
          title.prepend(dot);
        }
        const badge = span('mark ' + tint, mark);
        badge.setAttribute('aria-hidden','true');
        const button = accountButton(a.id, 'account', badge,
          span('copy', title, span('secondary', subtitle(a))), money(a.balance));
        button.title = [fullName(a), a.warning, lastUpdate(a)].filter(Boolean).join(' · ');
        list.append(button);
      }
    }
    nav.scrollTop = scroll;
    const delays = new Set(snapshot.accounts.filter(a => a.warning).map(a => a.institution));
    const problem = failed || delays.size > 0 || snapshot.issues.length > 0;
    const short = delays.size === 1 ? [...delays][0] + ' · Check sync' : delays.size + ' sources to check';
    byId('syncText').textContent = failed || snapshot.issues.length ? 'Some data unavailable' :
      delays.size ? short : 'Sync status';
    sync.classList.toggle('warn', problem);
    byId('syncIcon').replaceChildren(icon(problem ? 'warning' : 'good'));
    sync.disabled = false;
  }

  function tile(t,a) {
    const d = t.detail.toLowerCase();
    let [key, color] = ['receipt','pearl'];
    if (a.kind === 'investment') [key,color] = ['trend','lilac'];
    else if (/transfer|loan payments/.test(d)) [key,color] = ['transfer','blue'];
    else if (t.amount > 0) [key,color] = ['incoming','mint'];
    else if (/food|drink/.test(d)) [key,color] = ['food','sand'];
    else if (/merchandise|shopping/.test(d)) [key,color] = ['bag','rose'];
    else if (/home|rent/.test(d)) [key,color] = ['home','mint'];
    else if (/transportation/.test(d)) [key,color] = ['travel','blue'];
    else if (a.kind === 'credit') [key,color] = ['card','lilac'];
    return span('tile ' + color, icon(key));
  }
  function matchesPeriod() {
    const today = snapshot.today, start = today.slice(0, 8) + '01';
    let first, end = today;
    switch (range.value) {
      case '7': case '30': first = shift(today, 1 - Number(range.value)); break;
      case 'month': first = start; break;
      case 'previous': end = shift(start, -1); first = end.slice(0, 8) + '01'; break;
      default: return () => true;
    }
    return t => first <= t.date && t.date <= end;
  }
  function render(keepPosition = false) {
    if (!snapshot) return;
    const a = accounts.get(selected), scroll = ledger.scrollTop;
    scope.textContent = a ? shortName(a) : views[view];
    scope.disabled = !a && !compact.matches;
    scope.title = compact.matches ? 'Choose account' : a ? 'Show ' + views[view].toLowerCase() : '';
    scope.setAttribute('aria-label', [scope.textContent,scope.title].filter(Boolean).join(', '));
    byId('balance').hidden = !a;
    byId('balance').replaceChildren(...(a ? [money(a.balance)] : []));
    const issue = failed ? 'Reload failed. Showing earlier data.' :
      snapshot.issues.length ? snapshot.issues.join(' ') : a?.warning || '';
    const note = byId('notice');
    note.hidden = !issue;
    if (issue) note.replaceChildren(icon('warning'), issue, icon('right'));
    const words = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const onlyPending = pending.getAttribute('aria-pressed') === 'true';
    const inPeriod = matchesPeriod();
    byId('when').textContent = range.selectedOptions[0].textContent;
    const fragment = document.createDocumentFragment();
    let previous, count = 0;
    const yesterday = shift(snapshot.today, -1);
    for (const t of snapshot.transactions) {
      if ((selected && t.accountId !== selected) || (onlyPending && !t.pending) || !inPeriod(t)) continue;
      const account = accounts.get(t.accountId);
      if (!account) continue;
      const source = shortName(account) + (account.business ? ' · Business' : '');
      if (words.length) {
        const text = [t.name, t.detail, fullName(account), groups[account.kind],
          account.business ? 'Business' : 'Personal', t.date].join(' ').toLowerCase();
        if (!words.every(word => text.includes(word))) continue;
      }
      if (t.date !== previous) {
        previous = t.date;
        const day = dateOf(t.date);
        const label = t.date === snapshot.today ? 'Today' : t.date === yesterday ? 'Yesterday' : '';
        const date = t.date.slice(0,4) === snapshot.today.slice(0,4) ? dayLabel.format(day) : fullDate.format(day);
        fragment.append(node('h2', 'date', label ? label + ' · ' + fullDate.format(day).split(',')[0] : date));
      }
      const line = span('secondary');
      if (t.pending) line.append(span('pill','Pending'));
      line.append(span('category', t.detail || (account.kind === 'credit' ? 'Card activity' : 'Account activity')),
        span('extra', source));
      const row = node('button', 'row', tile(t,account),
        span('copy', span('primary',t.name), line), span('source',source), money(t.amount,true));
      row.onclick = () => showTransaction(t,account);
      fragment.append(row);
      count++;
    }
    byId('count').textContent = countLabel(count);
    if (!accounts.size && snapshot.accounts.length) {
      fragment.append(empty('No ' + views[view].toLowerCase(), 'Choose a different account view.',
        'Show all accounts', () => switchView('all')));
    } else if (!count) {
      const filtered = words.length || range.value !== 'all' || onlyPending;
      const title = !accounts.size ? 'Accounts unavailable' : filtered ? 'No matching transactions' : 'No saved transactions';
      const message = !accounts.size ? 'Check sync status for details.' : filtered ?
        'Try a different search or date range.' : 'There’s no activity in the saved history for this selection.';
      fragment.append(empty(title, message, filtered ? 'Clear filters' : !a ? 'Reload' : 'Show all transactions',
        filtered ? clearFilters : !a ? reload : () => choose('')));
    }
    ledger.replaceChildren(fragment);
    ledger.scrollTop = keepPosition ? scroll : 0;
  }
  function empty(title, description, label, handler) {
    const action = node('button','action',label);
    action.onclick = handler;
    return node('div','empty',icon('search'),node('h2','',title),node('p','',description),action);
  }
  function clearFilters() {
    query.value = '';
    range.value = 'all';
    pending.setAttribute('aria-pressed','false');
    render();
  }

  function show(title, ...elements) {
    byId('detailTitle').textContent = title;
    byId('detailBody').replaceChildren(...elements);
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function pair(label, ...values) {
    return node('div','',node('dt','',label),node('dd','',...values));
  }
  function showTransaction(t,a) {
    const fields = node('dl','',pair('Account', fullName(a) + (a.business ? ' · Business' : '')),
      pair('Status', t.pending ? 'Pending' : 'Posted'),
      pair(t.pending ? 'Date' : 'Posted',fullDate.format(dateOf(t.date))));
    if (t.authorizedDate && t.authorizedDate !== t.date) {
      fields.append(pair('Authorized',fullDate.format(dateOf(t.authorizedDate))));
    }
    if (t.detail && !a.calculated) fields.append(pair(a.kind === 'investment' ? 'Activity' : 'Category',t.detail));
    fields.append(pair('Source updated',lastUpdate(a)));
    const notes = [];
    if (a.warning) notes.push(node('p','warning',a.warning));
    if (a.calculated) notes.push(node('p','','Apple Wallet balances are calculated. This export has no merchant names.'));
    if (a.kind === 'investment') notes.push(node('p','','The amount shows cash moving into or out of the investment account’s cash balance.'));
    show(t.name,money(t.amount,true),fields,...notes);
  }
  function showSync() {
    const sources = new Map();
    for (const a of snapshot.accounts) {
      if (!sources.has(a.institution) || a.warning) sources.set(a.institution,a);
    }
    const list = node('dl','');
    for (const [name,a] of [...sources].sort(([a],[b]) => a.localeCompare(b))) {
      const status = a.warning ? [node('small','',a.warning)] : [];
      list.append(pair(name, lastUpdate(a), ...status));
    }
    const issues = snapshot.issues.map(issue => node('p','warning',issue));
    if (failed) issues.unshift(node('p','warning','Reload failed. Showing earlier data.'));
    show('Sync status',
      node('p','','Last successful source updates across all accounts. Reload reads the saved data on this Mac.'),
      ...issues, list, node('p','','Last read ' + timestamp.format(new Date(snapshot.asOf)) + '. Apple balances are calculated from Wallet activity.'));
  }

  function loading(value) {
    byId('reload').disabled = value;
    ledger.setAttribute('aria-busy',String(value));
  }
  const viewButtons = document.querySelectorAll('#views button');
  function switchView(next) {
    view = next;
    selected = '';
    for (const button of viewButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    }
    if (!snapshot) return;
    filterAccounts();
    nav.scrollTop = 0;
    drawAccounts();
    render();
  }
  for (const button of viewButtons) button.onclick = () => switchView(button.dataset.view);
  window.receiveCompass = data => {
    if (dialog.open) dialog.close();
    snapshot = data;
    failed = false;
    filterAccounts();
    drawAccounts();
    render(true);
    loading(false);
  };
  window.compassFailed = () => {
    loading(false);
    failed = true;
    if (snapshot) {
      drawAccounts();
      render(true);
    } else {
      byId('syncText').textContent = 'Couldn’t read saved data';
      ledger.replaceChildren(empty('Couldn’t load accounts',
        'Open Financial Compass on the Mac that runs your daily sync, then try again.', 'Try again', reload));
    }
  };
  function reload() {
    if (byId('reload').disabled) return;
    loading(true);
    if (!snapshot) ledger.replaceChildren(node('div','empty','Reading saved transactions…'));
    try { window.webkit.messageHandlers.compass.postMessage('refresh'); }
    catch { window.compassFailed(); }
  }
  privacy.onclick = () => {
    hidden = !hidden;
    const label = hidden ? 'Show amounts' : 'Hide amounts';
    privacy.title = label;
    privacy.setAttribute('aria-label',label);
    privacy.replaceChildren(icon(hidden ? 'hidden' : 'eye'));
    if (snapshot) { drawAccounts(); render(true); }
  };
  byId('reload').onclick = reload;
  byId('closeDialog').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (!dialog.open) {
      byId('detailTitle').textContent = '';
      byId('detailBody').replaceChildren();
    }
  };
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
  };
  query.oninput = range.onchange = () => render();
  pending.onclick = () => {
    pending.setAttribute('aria-pressed', String(pending.getAttribute('aria-pressed') !== 'true'));
    render();
  };
  sync.onclick = byId('notice').onclick = showSync;
  byId('openNav').onclick = () => setDrawer(true);
  byId('closeNav').onclick = byId('shade').onclick = () => setDrawer(false);
  scope.onclick = () => compact.matches ? setDrawer(true) : choose('');
  compact.addEventListener('change', () => { setDrawer(false); render(true); });
  document.addEventListener('keydown', event => {
    if (dialog.open) return;
    if (event.key === 'Escape' && !byId('shade').hidden) setDrawer(false);
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      setDrawer(false);
      query.focus();
      query.select();
    }
  });
  reload();
})();
