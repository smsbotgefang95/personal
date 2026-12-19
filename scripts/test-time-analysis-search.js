const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync(process.argv[2] || require.resolve("../time-analysis.html"), "utf8");
const context = vm.createContext({});
for (const name of ["cleanLabel", "trackerSearchText", "normalizedTrackerSearchText",
  "trackerSearchQuery", "cacheTrackerSearchText", "trackerSearchRank", "taskSearchRank",
  "rankedTaskResults", "applyTrackerSearchPreview"]) {
  const start = html.indexOf("  function " + name + "(");
  assert.ok(start >= 0, name);
  vm.runInContext(html.slice(start, html.indexOf("\n  }", start) + 4), context);
}
const names = ["Create a grocery list", "Eat out", "Treat a cavity", "🍔 Eat",
  "Eat at home", "Run AI_Work", "Visit Café", "购买 食物", "Do dishes", "Do laundry", "Do grocery shopping",
  "Do skincare", "Annual checkup_Primary Doctor", "Organize Mac docs", "See Doctor Zhu"];
const tasks = names.map(taskName => context.cacheTrackerSearchText({
  taskName, listName: taskName === "Run AI_Work" ? "On Business" : "Personal"
}));
function search(value) {
  return context.rankedTaskResults(tasks, context.trackerSearchQuery(value)).map(t => t.taskName);
}
assert.deepEqual(search("do d"), ["Do dishes"]);
assert.deepEqual(search("d do"), ["Do dishes"]);
assert.deepEqual(search("do do"), []);
assert.deepEqual(search(" EAT "), ["🍔 Eat", "Eat out", "Eat at home"]);
assert.deepEqual(search("pers eat ho"), ["Eat at home"]);
assert.deepEqual(search("work bus"), ["Run AI_Work"]);
assert.deepEqual(search("cafe"), ["Visit Café"]);
assert.deepEqual(search("食"), ["购买 食物"]);
assert.deepEqual(search("🍔"), ["🍔 Eat"]);
assert.deepEqual(search(""), names);
const rows = tasks.map(t => ({
  dataset: {trackerSearchText: t._trackerSearchText, trackerSearchNormalizedText: t._trackerNormalizedSearchText,
    trackerList: t.listName}, closest: () => null
}));
const input = {value: ""};
context.document = {getElementById: () => input, querySelectorAll: s => s.includes(".track-row") ? rows : []};
for (const value of ["eat", "do d", "d do", "work bus", "cafe", "🍔", ""]) {
  input.value = value;
  assert.ok(context.applyTrackerSearchPreview());
  assert.deepEqual(names.filter((_, i) => !rows[i].hidden).sort(), search(value).sort());
}
const details = context.trackerSearchQuery("eat");
assert.equal(context.taskSearchRank(tasks[0], details, "Creative"), Infinity);
assert.equal(context.taskSearchRank(tasks[0], details, "Eating habits"), 3);
console.log("Task ranking, search preview, clearing and detail field matching passed.");

const activities = [
  {listId: "home", taskName: "🤖 Run AI_Life", taskId: "native-task:run-ai-agent"},
  {listId: "work", taskName: "Run AI_Life", taskId: "work-id"}
];
Object.assign(context, {
  trackerActivities: () => activities,
  timePayload: {taskMerges: {"home|||native-task:copy": {targetKey: "home|||read", taskName: "Read"}}},
  taskOverrideFor: () => ({listId: "home"}),
  applyTaskOverride: entry => entry,
  listNameForId: value => value
});
for (const name of ["taskIdFor", "canonicalTaskId", "effectiveTaskId", "taskOverrideKey",
  "taskKeyParts", "taskMergeForKey", "applyTaskMerge", "nativeId", "activityIdForInput"]) {
  const start = html.indexOf("  function " + name + "(");
  assert.ok(start >= 0, name);
  vm.runInContext(html.slice(start, html.indexOf("\n  }", start) + 4), context);
}
assert.equal(context.activityIdForInput("home", " Run   AI_Life "), activities[0].taskId);
assert.equal(context.activityIdForInput("work", "Run AI_Life"), "work-id");
assert.equal(context.activityIdForInput("home", "Read", {listId: "old", taskId: "native-task:copy"}), "read");
assert.notEqual(context.activityIdForInput("home", "Run AI agent"), activities[0].taskId);
assert.notEqual(context.activityIdForInput("home", "Copy"), "native-task:copy");
assert.equal(context.activityIdForInput("home", "New activity"), "native-task:new-activity");
console.log("Renamed, moved, merged and separate-list task identities passed.");

let saved;
Object.assign(context, {
  selectedTaskKeys: new Set(), isoNow: () => "2026-12-19T12:00:00Z",
  saveTimePayload: async payload => { saved = payload; }, setTrackerStatus() {}
});
for (const name of ["taskIdAliases", "taskOverrideAliases", "taskOverrideKeysForEdit", "selectedTaskNameOptions", "applyBulkTaskMerge"]) {
  const start = html.indexOf((name === "applyBulkTaskMerge" ? "  async function " : "  function ") + name + "(");
  assert.ok(start >= 0, name);
  vm.runInContext(html.slice(start, html.indexOf("\n  }", start) + 4), context);
}
const kept = {listId: "home", taskId: "read", taskName: "Read"};
const moved = {listId: "home", taskId: "native-task:old", taskName: "Old",
  overrideKey: "work|||native-task:old", sourceOverrideKeys: ["work|||native-task:older"]};
context.applyBulkTaskMerge([kept, moved], {keepKey: "home|||read"}).then(() => {
  for (const key of ["home|||native-task:old", "work|||native-task:old", "work|||native-task:older"]) {
    assert.equal(saved.taskMerges[key].targetKey, "home|||read");
  }
  console.log("Bulk merge preserves original, moved and grouped aliases.");
}).catch(error => { console.error(error); process.exitCode = 1; });
