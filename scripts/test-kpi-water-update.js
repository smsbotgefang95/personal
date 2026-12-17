#!/usr/bin/env node
// Run the bound Apps Script's water update against a two-cell sheet double.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const code = fs.readFileSync(path.join(__dirname, 'kpi-water-update.gs'), 'utf8');
const day = '2026-12-28';
const request = { date: day, water: '0', stopWaterTime: '', previousWater: '175', previousStopWaterTime: '10:14' };
let cells, locked = false, formula = '', flushes = 0;
const sheet = {
  getRange(row,col,n,m) {
    assert.equal(locked,true);
    assert.deepEqual([row,col,n,m],[6,16,1,2]);
    return {
      getValues: () => [cells],
      getFormulas: () => [['',formula]],
      clearContent() { cells = ['', '']; },
      setValues(values) { cells = [...values[0]]; }
    };
  }
};
const ctx = {
  LockService: { getScriptLock: () => ({
    waitLock() { assert.equal(locked,false); locked = true; },
    releaseLock() { locked = false; }
  }) },
  SpreadsheetApp: { flush() { assert.ok(locked); flushes++; } },
  submitEntryLocked_: data => ctx.reduceWater_(sheet, data.date === day ? 6 : -1, data)
};
vm.runInNewContext(code,ctx);
for (const time of ['10:14','10:14 AM','Sat Dec 30 1899 10:14:00 GMT-0500 (Eastern Standard Time)']) {
  cells = [175,time];
  assert.ok(ctx.submitEntry(request).waterUpdated);
  assert.deepEqual(cells,['','']);
  assert.equal(locked,false);
}
assert.equal(flushes,3);
for (const original of [[176,'10:14'], [175,'10:15'], [175,'invalid'], [175,''], [0,'10:14']]) {
  cells = [...original];
  assert.equal(ctx.submitEntry(request).success,false);
  assert.deepEqual(cells,original);
}
cells = [175,'10:14'];
for (const patch of [{date:'2027-01-02'}, {water:'200'}, {water:'-1'}, {water:''}, {stopWaterTime:'11:11'}]) {
  assert.equal(ctx.submitEntry({...request,...patch}).success,false);
  assert.deepEqual(cells,[175,'10:14']);
}
formula = '=NOW()';
assert.equal(ctx.submitEntry(request).success,false);
formula = '';
assert.ok(ctx.submitEntry({...request,water:'100'}).success);
assert.deepEqual(cells,[100,'']);
cells = [0,'10:14'];
assert.ok(ctx.submitEntry({...request,previousWater:'0'}).success);
assert.deepEqual(cells,['','']);
assert.equal(ctx.waterClock_('12:00 AM'),'00:00');
assert.equal(ctx.waterClock_('4:27 PM'),'16:27');
assert.equal(ctx.waterClock_('0:14 am'),'00:14');
console.log('Tracker sheet water reduction tests passed');
