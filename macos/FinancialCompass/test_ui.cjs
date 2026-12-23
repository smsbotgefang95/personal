// Run with node --test test_ui.cjs and jsdom on the Node module path.
// No native process, network access, local ledgers or persistent storage.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');

const resource = name => readFileSync(join(__dirname, 'Web', name), 'utf8');
const asOf = '2024-03-01T23:30:00-05:00';
const bank = { id:'checking', kind:'cash', institution:'Chase', mask:'1111', name:'Checking',
  calculated:false, business:false, balance:123456, updatedAt:asOf, warning:'' };
const merchant = '<img src=x onerror=alert(1)> Café';
function entry(accountId, date, name, amount, pending = false) {
  return { accountId, date, name, amount, pending, authorizedDate:null, detail:'Transfer' };
}
function snapshot() {
  return { today:'2024-03-01', asOf, issues:[],
    accounts:[
      { ...bank },
      { ...bank, id:'work', mask:'2222', name:'Office', business:true, balance:45678 },
      { ...bank, id:'card', kind:'credit', institution:'Apple Wallet', mask:'', name:'Apple Card',
        calculated:true, balance:-9012, warning:'Wallet update delayed' }
    ],
    transactions:[
      entry('checking', '2024-03-01', merchant, -1799, true),
      entry('work', '2024-02-29', 'Office supplies', -9900, true),
      entry('checking', '2024-02-24', 'Deposit', 54321),
      entry('card', '2024-02-23', 'Apple Card debit', -4500),
      entry('work', '2024-02-01', 'Rebate', 125),
      entry('checking', '2024-01-31', 'Paper', -456)
    ] };
}

function screen(t, data = snapshot()) {
  const { window } = new JSDOM(resource('index.html'), { runScripts:'outside-only' });
  t.after(() => window.close());
  const $ = selector => window.document.querySelector(selector);
  const messages = [];
  window.matchMedia = () => ({ matches:false, addEventListener() {} });
  window.webkit = { messageHandlers:{ compass:{ postMessage:value => messages.push(value) } } };
  const dialog = $('#details');
  dialog.showModal = () => dialog.setAttribute('open', '');
  dialog.close = () => {
    dialog.removeAttribute('open');
    dialog.dispatchEvent(new window.Event('close'));
  };
  window.eval(resource('app.js'));
  assert.deepEqual(messages, ['refresh']);
  if (data) window.receiveCompass(data);
  function set(selector, value) {
    const input = $(selector);
    input.value = value;
    input.dispatchEvent(new window.Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles:true }));
  }
  const names = () => Array.from(window.document.querySelectorAll('#ledger .row .primary'), el => el.textContent);
  return { window, $, messages, set, names };
}

test('provider text stays inert in the list and transaction details', t => {
  const { $ } = screen(t);
  assert.equal($('#ledger .primary').textContent, merchant);
  assert.equal($('#ledger .money').textContent, '−$17.99');
  assert.equal($('#ledger .incoming').textContent, '+$543.21');
  $('#ledger .row').click();
  assert.ok($('#details[open]').textContent.includes(merchant));
  assert.ok($('#details').textContent.includes('−$17.99'));
  assert.equal($('img, [onerror]'), null);
});

test('date ranges use the supplied local day and include leap day and both endpoints', t => {
  const data = snapshot();
  data.transactions.unshift(entry('checking', '2024-03-02', 'Future', 100));
  const { $, set, names } = screen(t, data);
  $('[data-view="all"]').click();
  const firstWeek = [merchant, 'Office supplies', 'Deposit'];
  const firstMonth = [...firstWeek, 'Apple Card debit', 'Rebate'];
  for (const [range, expected] of [
    ['7', firstWeek], ['30', firstMonth], ['month', [merchant]],
    ['previous', firstMonth.slice(1)], ['all', ['Future', ...firstMonth, 'Paper']]
  ]) {
    set('#range', range);
    assert.deepEqual(names(), expected, range);
  }
});

test('search, pending and account filters combine and clear within the selected account', t => {
  const { $, names, set } = screen(t);
  $('[data-view="all"]').click();
  assert.match($('#accounts').textContent, /Business/);
  set('#query', '  SUPPLIES    business ');
  assert.deepEqual(names(), ['Office supplies']);
  assert.match($('#ledger .source').textContent, /Business/);
  set('#query', '');
  $('#pending').click();
  assert.deepEqual(names(), [merchant, 'Office supplies']);
  $('[data-account="work"]').click();
  assert.deepEqual(names(), ['Office supplies']);
  assert.equal($('#balance').textContent, '$456.78');
  set('#query', 'deposit');
  assert.deepEqual(names(), []);
  $('#ledger .action').click();
  assert.deepEqual(names(), ['Office supplies', 'Rebate']);
  $('[data-account="card"]').click();
  assert.match($('[data-account="card"]').textContent, /Calculated/);
  assert.equal($('#balance').textContent, '−$90.12');
  assert.match($('#notice').textContent, /Wallet update delayed/);
  assert.deepEqual(names(), ['Apple Card debit']);
  $('[data-account=""]').click();
  assert.equal(names().length, 6);
  assert.ok($('#balance').hidden);
});

test('privacy hides balances and signed transactions, including detail and reload', t => {
  const { $, window } = screen(t);
  $('[data-account="checking"]').click();
  $('#privacy').click();
  for (const selector of ['#accounts', '#balance', '#ledger']) {
    assert.match($(selector).textContent, /••••/);
    assert.doesNotMatch($(selector).outerHTML, /\$/);
  }
  $('#ledger .row').click();
  assert.match($('#details[open]').textContent, /••••/);
  assert.doesNotMatch($('#details').outerHTML, /\$/);
  $('#closeDialog').click();
  $('#reload').click();
  window.receiveCompass(snapshot());
  assert.doesNotMatch($('#shell').outerHTML, /\$/);
  $('#privacy').click();
  assert.equal($('#balance').textContent, '$1,234.56');
  assert.equal($('#ledger .money').textContent, '−$17.99');
});

test('failed reads can retry and a failed reload keeps the last good data visible', t => {
  const { window, $, messages, names } = screen(t, null);
  assert.equal($('#ledger').getAttribute('aria-busy'), 'true');
  window.compassFailed();
  assert.equal($('#reload').disabled, false);
  assert.match($('#ledger .action').textContent, /Try again/);
  $('#ledger .action').click();
  assert.deepEqual(messages, ['refresh', 'refresh']);
  window.receiveCompass(snapshot());
  $('[data-view="all"]').click();
  $('[data-account="work"]').click();
  $('#reload').click();
  $('#reload').click();
  assert.deepEqual(messages, ['refresh', 'refresh', 'refresh']);
  window.compassFailed();
  assert.deepEqual(names(), ['Office supplies', 'Rebate']);
  assert.equal($('#notice').hidden, false);
  assert.match($('#notice').textContent, /Reload failed/);
  $('#notice').click();
  assert.match($('#details[open]').textContent, /Wallet update delayed/);
  $('#closeDialog').click();
  $('#reload').click();
  const next = snapshot();
  next.accounts = next.accounts.filter(a => a.id !== 'work');
  next.transactions = next.transactions.filter(row => row.accountId !== 'work');
  window.receiveCompass(next);
  assert.equal($('#notice').hidden, true);
  assert.equal($('#balance').hidden, true);
  assert.deepEqual(names(), [merchant, 'Deposit', 'Apple Card debit', 'Paper']);
  assert.equal($('#ledger').getAttribute('aria-busy'), 'false');
});

test('personal opens first, scopes the account list and searches, and keeps Wallet', t => {
  const data = snapshot();
  data.accounts.push({ ...bank, id:'idle', kind:'investment', balance:0, inactive:true });
  const { $, names, set, window } = screen(t, data);
  assert.equal($('#views [aria-pressed="true"]').dataset.view, 'personal');
  assert.equal($('#scopeName').textContent, 'Personal accounts');
  assert.equal($('.total').textContent, '2 accounts');
  assert.equal($('[data-account="work"], [data-account="idle"]'), null);
  assert.deepEqual(names(), [merchant, 'Deposit', 'Apple Card debit', 'Paper']);
  set('#query', 'supplies');
  assert.deepEqual(names(), []);
  $('[data-view="business"]').click();
  assert.equal($('.total').textContent, '1 account');
  assert.deepEqual(names(), ['Office supplies']);
  set('#query', 'office');
  assert.deepEqual(names(), ['Office supplies', 'Rebate']);
  set('#query','');
  assert.equal($('[data-account="checking"], [data-account="card"]'), null);
  $('[data-account="work"]').click();
  $('#privacy').click();
  window.receiveCompass(data);
  assert.equal($('#views [aria-pressed="true"]').dataset.view, 'business');
  assert.equal($('#balance').textContent, '••••');
  $('[data-view="all"]').click();
  assert.equal($('#balance').hidden, true);
  assert.equal($('.total').textContent, '4 accounts');
  assert.equal(names().length, 6);
  assert.doesNotMatch($('#shell').outerHTML, /\$/);
  assert.match($('#accounts').textContent, /Inactive/);
  $('[data-account="idle"]').click();
  assert.deepEqual(names(), []);
  $('#ledger .action').click();
  assert.equal(names().length, 6);
  $('[data-view="personal"]').click();
  assert.equal($('#balance').hidden, true);
  assert.equal(names().length, 4);
});

test('reload clears an out-of-view selection and never leaks another group into an empty view', t => {
  const { $, window, names } = screen(t);
  $('[data-account="checking"]').click();
  const data = snapshot();
  data.accounts[0].business = true;
  window.receiveCompass(data);
  assert.equal($('#balance').hidden, true);
  assert.deepEqual(names(), ['Apple Card debit']);
  data.accounts = data.accounts.filter(a => a.business);
  window.receiveCompass(data);
  assert.deepEqual(names(), []);
  assert.equal($('#ledger h2').textContent, 'No personal accounts');
  $('#ledger .action').click();
  assert.equal($('#scopeName').textContent, 'All accounts');
  assert.equal(names().length, 5);
});
