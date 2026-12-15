const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, "..", "assets", file), "utf8");
const context = vm.createContext({crypto:require("node:crypto"), document:{addEventListener(){}}});
const times = read("traveling-times.js"), routes = read("traveling-routes.js");
vm.runInContext([
  times.slice(times.indexOf("function clockInput"),times.indexOf("function displayPlanClocks")),
  routes.slice(routes.indexOf("function routeMinutes"),routes.indexOf("function choiceFor")),
  read("traveling-planner.js")
].join("\n"),context);

function stop(n, fields={}) {
  return {id:String(n),en:"Stop "+n,zh:"地点"+n,kind:"sight",before:[],after:[],
    coordinate:{latitude:41.905+n*.002,longitude:12.499},...fields};
}
const hotel = stop(0,{stayID:"rome",kind:"hotel",depart:"≈09:00"});
const route = [hotel,stop(2,{arrive:"≈09:10",depart:"≈09:30"}),
  stop(1,{arrive:"≈09:40",depart:"≈09:55"}),stop(3,{entry:"11:00",arrive:"≈10:45"})];
const choices = context.routeSuggestions(route);
assert.equal(choices.length,1);
const result = route.slice();
choices[0].apply(result);
assert.deepEqual(result.map(v=>v.id),["0","1","2","3"]);
assert.equal(result[1].depart,"09:19");
assert.equal(result[3].arrive,"≈10:45");
for (const lock of [{ticketURL:"ticket"},{entry:"09:15"},{arrive:"09:10"},
  {inboundMode:"Taxi"},{coordinate:null},{indoor:true}]) {
  assert.equal(context.routeSuggestions([hotel,{...route[1],...lock},...route.slice(2)]).length,0);
}
assert.equal(context.routeSuggestions([...route.slice(0,3),stop(3,{arrive:"09:20"})]).length,0);
const day = {id:"apr14"};
const evening = [{...hotel,depart:null,arrive:"≈18:00"}];
const ideas = context.fillSuggestions(day,evening);
assert.equal(ideas.length,2);
assert.equal(evening.length,1);
for (const selected of [[ideas[0]],[ideas[1]],ideas]) {
  const rows = evening.slice();
  selected.forEach(choice=>choice.apply(rows));
  assert.equal(rows.length,selected.length+2);
  assert.equal(rows.at(-1).kind,"hotel");
  assert(rows.at(-1).arrive <= "21:00");
}
assert.equal(context.fillSuggestions({...day,flight:"FCO"},evening).length,0);
assert.equal(context.fillSuggestions(day,[hotel,stop(1,{arrive:"09:10"})]).length,0);
assert.equal(context.fillSuggestions(day,[hotel,stop(1,{arrive:"10:00"})]).length,1);
console.log("Planner checks passed for walking order, fixed stops, time limits and independent selections.");
