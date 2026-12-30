// Run with osascript -l JavaScript. Change only the previously backed-up tile.
ObjC.import('Foundation')
function run(args) {
    const prefs = $.NSUserDefaults.alloc.initWithSuiteName('com.apple.dock')
    const tiles = prefs.arrayForKey('persistent-apps')
    const backup = $.NSDictionary.dictionaryWithContentsOfFile(args[0]).objectForKey('persistent-apps')
    if (!tiles.isEqualToArray(backup)) throw Error('Dock changed during backup')
    const index = Number(args[1])
    const old = ObjC.deepUnwrap(tiles.objectAtIndex(index))['tile-data']
    const url = 'file:///Applications/Life%20Compass.app/'
    if (old['bundle-identifier'] !== 'com.homehomehooray.personal.LifeEvents' ||
        old['file-data']._CFURLString !== url) throw Error('Unexpected Life Compass pin')
    const pins = tiles.mutableCopy
    pins.replaceObjectAtIndexWithObject(index, $({
        'tile-type': 'file-tile',
        'tile-data': {
            'file-data': {'_CFURLString': url, '_CFURLStringType': 15},
            'file-label': 'Life Compass'
        }
    }))
    if (args[2] === 'preview') return 'Pin validated'
    if (args[2] !== 'refresh') throw Error('Unknown operation')
    prefs.setObjectForKey(pins, 'persistent-apps')
    if (!prefs.synchronize) throw Error('Dock preferences did not synchronize')
}
