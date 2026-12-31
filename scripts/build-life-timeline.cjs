// Publish only the UI shared with the native apps. Keep the Swift bridge,
// signing files, browser adapter, and platform security policies separate.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const root = path.resolve(__dirname, '..')
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8')
const shared = (name) => read('ios/LifeEvents/Web/' + name)
const checking = process.argv.includes('--check')
function emit(name, content) {
  if (checking) {
    if (read(name) !== content) throw new Error('Run node scripts/build-life-timeline.cjs to refresh ' + name)
  } else fs.writeFileSync(path.join(root, name), content)
}
const header = '/* Generated from ios/LifeEvents/Web by scripts/build-life-timeline.cjs. */\n'
for (const file of ['SourceHanSerifCN-Bold.otf', 'LICENSE.txt']) {
  const source = fs.readFileSync(path.join(root, 'ios/LifeEvents/Web/fonts', file))
  const dest = path.join(root, 'assets/fonts', file)
  if (checking) {
    if (!source.equals(fs.readFileSync(dest))) throw new Error('Stale timeline font asset: ' + file)
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, source)
  }
}
// Native offline lookup. Omit stores, purchases, prices, photos and other shopping data.
const catalog = JSON.parse(read('ios/Grocery/Resources/grocery.json')).items.map(
  ({sourceList,key,name,category,nutrition,weeklyStaple})=>({id:sourceList+'::'+key,name,category,nutrition,weeklyStaple}))
emit('ios/LifeEvents/Web/food-reference.js','// Generated from the Smart Shopping catalog.\nwindow.LifeFoods='+JSON.stringify(catalog)+';\n')
emit('assets/life-people.css', header + shared('people.css'))
emit('assets/life-people.js', header + shared('people.js'))
emit('assets/life-merge.js', header + shared('merge.js'))
emit('assets/life-timeline.css', header + ['journal.css','merge-view.css','assessment.css','compass-plan.css'].map(shared).join('\n'))
emit(
  'assets/life-timeline.js',
  header +
    ['model.js', 'landscape.js', 'editor.js', 'suggestions.js', 'merge-view.js', 'recovery.js', 'dashboard.js', 'growth.js', 'focus.js', 'values.js', 'relationships.js', 'legacy.js', 'book-print.js', 'bookshelf.js', 'tag-manager.js', 'tag-explorer.js', 'health.js', 'freedom.js', 'experiments.js', 'dreams.js', 'assessment.js','compass-plan.js','compass.js','journal.js']
      .map(shared)
      .join('\n;\n'),
)

const block = /(<!-- Shared journal [^>]+-->)[\s\S]*?(<!-- End shared journal -->)/
const shell = read('life-events.html')
const ui = shared('index.html').split('<body>')[1].split('</body>')[0].replace('href="life-pink-bow.png"', 'href="assets/life-pink-bow.png"')
if (!block.test(shell) || !ui.includes('id="le-journal"')) throw new Error('Missing shared journal shell')
const version = (_, asset) =>
  asset + '?v=' + crypto.createHash('sha256').update(read(asset)).digest('hex').slice(0, 12)
emit(
  'life-events.html',
  shell
    .replace(block, (_, start, end) => start + ui.replace('id="le-journal"', 'id="le-journal" hidden') + end)
    .replace(/(assets\/life-(?:timeline|browser|privacy|people|merge)\.(?:js|css))(?:\?v=\w+)?/g, version),
)
emit(
  'life-events-table.html',
  read('life-events-table.html').replace(
    /(assets\/life-(?:people|merge|privacy|journal-web)\.(?:js|css))(?:\?v=[\w-]+)?/g,
    version,
  ),
)
