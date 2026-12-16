// node --test scripts/test-logic-library.js
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = part => readFileSync(path.join(__dirname,'../assets/logic-'+part+'.js'),'utf8');
const window = {logicLessons:[]};
const context = vm.createContext({window});
for (const part of ['lessons-01','lessons-10','lessons-19','checks','skill-0','skill-1','skill-2','core','rules','guide']) {
  vm.runInContext(read(part),context);
}
const app = read('app');
const {sections,rules,diagnoses} = window.logicRules;
const lessonIds = Array.from(window.logicLessons,l=>l.id);

// Exercise the app's actual hash routes and filter actions with a local journal.
function library(initial={}) {
  const state = {...window.logicCore.empty(),...initial};
  const location = {hash:'#library',origin:'http://localhost'};
  const elements = new Map(), events = {};
  let destination;
  const document = {
    querySelector(selector) {
      if (selector==='#sync-info') return null;
      if (!elements.has(selector)) elements.set(selector,{dataset:{},addEventListener(name,cb){events[selector+name]=cb;},focus(){}});
      return elements.get(selector);
    },
    getElementById(id) {
      if(!elements.get('#app').innerHTML.includes('id="'+id+'"')) return null;
      return {focus(){},scrollIntoView({block}){destination={id,block};}};
    },
    querySelectorAll(){return [];},
    addEventListener(name,cb){events[name]=cb;}
  };
  const host = {...window,scrollTo(){},addEventListener(name,cb){events[name]=cb;},
    logicSync:{create:()=>({initialized:true,state})}};
  vm.runInNewContext(app,{window:host,document,location,navigator:{},setInterval(){}});
  const html = () => elements.get('#app').innerHTML;
  return {
    html,
    destination:()=>destination,
    search(value) {
      events['#appinput']({target:{type:'search',value}});
      return elements.get('#cards').innerHTML;
    },
    click(action) {
      events.click({target:{closest:()=>({dataset:{action}})}});
      return html();
    },
    visit(hash) {
      destination=undefined;
      location.hash=hash;
      events.hashchange();
      return html();
    }
  };
}

// Bound each block by the next sibling marker, allowing nested sections.
function blocks(html,pattern) {
  const starts = Array.from(html.matchAll(pattern));
  return starts.map((m,i)=>({key:m[1],html:html.slice(m.index,starts[i+1]?.index)}));
}
const primaryIds = html => Array.from(html.matchAll(/<article\b[^>]*data-lesson="(\d+)"/g),m=>Number(m[1]));
const sorted = ids => [...ids].sort((a,b)=>a-b);

test('the catalog gives all 28 lessons one primary home across three sections and 17 rules',()=>{
  const html=library().html();
  const groups=blocks(html,/<section\b[^>]*data-section="(\d+)"/g);
  assert.deepEqual(groups.map(g=>Number(g.key)),[0,1,2]);
  assert.deepEqual(groups.map(g=>primaryIds(g.html).length),[1,5,22]);
  assert.deepEqual(sorted(primaryIds(html)),lessonIds);
  assert.equal(rules.length,17);
  for (const [index,group] of groups.entries()) {
    assert.ok(group.html.includes(sections[index][0]));
    const entries=blocks(group.html,/<[^>]*\bdata-rule="([^"]+)"/g);
    const expected=Array.from(rules).filter(r=>r.section===index);
    assert.deepEqual(entries.map(e=>e.key),expected.map(r=>r.key));
    for (const {key,html:entry} of entries) {
      assert.ok(entry.includes('href="#rules/'+key+'/library"'),key);
      const primary=lessonIds.filter(id=>diagnoses[id].keys[0]===key);
      assert.deepEqual(sorted(primaryIds(entry)),primary,key);
      for (const id of primary) assert.ok(entry.includes('href="#lesson/'+id+'/library"'),key);
      const related=Array.from(entry.matchAll(/<a\b(?=[^>]*class="[^"]*\bcatalog-related\b)[^>]*href="#lesson\/(\d+)\/library"/g),m=>Number(m[1]));
      assert.deepEqual(sorted(related),lessonIds.filter(id=>diagnoses[id].keys.slice(1).includes(key)),key);
    }
  }
});

test('learned, unread and saved filters preserve the catalog without duplicating cross-references',()=>{
  const learned=[4,23,25], stars=[1,25];
  const view=library({learned,stars});
  assert.deepEqual(sorted(primaryIds(view.click('filter/已学'))),learned);
  assert.deepEqual(sorted(primaryIds(view.click('filter/未学'))),lessonIds.filter(id=>!learned.includes(id)));
  assert.deepEqual(sorted(primaryIds(view.click('filter/收藏'))),stars);
  assert.deepEqual(sorted(primaryIds(view.click('clear'))),lessonIds);
});

test('library lessons follow the displayed rule order while direct lesson links keep book order',()=>{
  const view=library();
  const order=primaryIds(view.html());
  assert.deepEqual(order.slice(0,2),[4,1]);
  for (const [i,id] of order.entries()) {
    const html=view.visit('#lesson/'+id+'/library');
    if (i>0) assert.ok(html.includes('href="#lesson/'+order[i-1]+'/library"'),'previous from '+id);
    if (i+1<order.length) assert.ok(html.includes('href="#lesson/'+order[i+1]+'/library"'),'next from '+id);
  }
  assert.ok(view.visit('#lesson/4').includes('href="#lesson/5"'));
});

test('rule searches find secondary lessons and study navigation respects the active filter',()=>{
  const view=library({learned:[4,23,25]});
  assert.deepEqual(sorted(primaryIds(view.search('排中律'))),[22,23]);
  assert.deepEqual(sorted(primaryIds(view.search('Law of excluded middle'))),[22,23]);
  view.search('');
  view.click('filter/已学');
  const html=view.visit('#lesson/4/library');
  assert.ok(html.includes('href="#lesson/23/library"'));
  assert.ok(!html.includes('href="#lesson/1/library"'));
  assert.ok(html.includes('href="#rules/identity/4/library"'));
  assert.ok(view.visit('#rules/identity/4/library').includes('href="#lesson/4/library"'));
});

test('a library return targets the specific lesson or rule, and clearing filters returns to the top',()=>{
  const view=library();
  assert.ok(view.visit('#lesson/21/library').includes('href="#library/21"'));
  view.visit('#library/21');
  assert.deepEqual(view.destination(),{id:'catalog-lesson-21',block:'center'});
  assert.ok(view.visit('#rules/relevance/library').includes('href="#library/relevance"'));
  view.visit('#library/relevance');
  assert.deepEqual(view.destination(),{id:'catalog-rule-relevance',block:'start'});
  view.click('filter/收藏');
  view.click('clear');
  assert.deepEqual(view.destination(),{id:'catalog-top',block:'start'});
});
