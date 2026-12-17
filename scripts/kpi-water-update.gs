// Bound tracker Code.gs. Keep submitEntry as the public entry point, rename
// the old implementation submitEntryLocked_, and forward previousWater and
// previousStopWaterTime from doGet's update parameters. In submitEntryLocked_
// call reduceWater_ before appendRow when previousWater is defined.
// getDataForDate should use String(r[15] == null ? '' : r[15]) to preserve 0.
function submitEntry(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return submitEntryLocked_(data);
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}

function waterClock_(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const match = text.match(/(?:^|[ T])(\d{1,2}):([0-5]\d)(?::\d\d)?\s*(AM|PM)?(?:$| GMT|GMT)/i);
  if (!match) return null;
  let hour = Number(match[1]);
  if (hour > (match[3] ? 12 : 23)) return null;
  if (match[3]) hour = hour % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  return String(hour).padStart(2, '0') + ':' + match[2];
}

function reduceWater_(sheet, targetRow, data) {
  const conflict = {success: false, message: 'Water changed. Refresh the day before deleting.'};
  if (targetRow < 2 || !/^\d{4}-\d\d-\d\d$/.test(data.date) ||
      !/^\d+$/.test(data.water) || data.stopWaterTime) return conflict;
  const pair = sheet.getRange(targetRow, 16, 1, 2);
  const [amount, time] = pair.getValues()[0];
  const remaining = Number(data.water);
  if (String(amount) !== data.previousWater || waterClock_(time) !== (data.previousStopWaterTime || '') ||
      !/^\d*$/.test(String(amount)) || remaining > Number(amount) ||
      pair.getFormulas()[0].some(Boolean)) return conflict;
  if (remaining === 0) pair.clearContent();
  else pair.setValues([[remaining, '']]);
  return {success: true, waterUpdated: true};
}
