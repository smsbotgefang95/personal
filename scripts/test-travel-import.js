const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const html = read("traveling.html");
const times = read("assets/traveling-times.js");
const routes = read("assets/traveling-routes.js");
function between(source, start, end) {
  const i = source.indexOf(start), j = source.indexOf(end, i + start.length);
  assert(i >= 0 && j > i, "Missing test boundary near " + start);
  return source.slice(i, j);
}

// Exercise real plan generation, editor storage and snapshot code across reloads.
const data = new Map();
let failKey;
const localStorage = {
  get length() { return data.size; },
  key(i) { return [...data.keys()][i]; },
  getItem(key) { return data.get(key) ?? null; },
  setItem(key, value) {
    if (key === failKey) throw new Error("Quota exceeded");
    data.set(key, String(value));
  },
  removeItem(key) { data.delete(key); }
};
const source = [
  read("assets/traveling-places.js"),
  "const noteDrafts = new Map(), placeNote = {}, visitTimeDialog = {};",
  "const dayList = {children: [], querySelectorAll() { return []; }};",
  between(times, "const visitTimes =", "const visitTimeDialog ="),
  between(times, "const timeFields =", "function renderVisitTime("),
  between(routes, "const routePrefix =", "function directionsUrl("),
  between(html, "const placeTypes =", "function addPlaceIcon("),
  between(html, "const michelangeloStay =", "for (const stay of stays)"),
  between(html, "function hotelStop(", "let selectedDay ="),
  between(html, "function itineraryStops(", "function moveItineraryStop("),
  read("assets/traveling-snapshot.js"),
  read("assets/traveling-import.js"),
  `
  function renderDays() {
    for (const day of tripDays) registerVisitTimes(day, itineraryStops(day).map(row => row.stop));
  }
  function refreshMapItinerary() {}
  function closePlaceCard() {}
  renderDays();
  `
].join("\n");

function openBrowser() {
  // No event dispatch available. An import must never trigger a new publication.
  const context = vm.createContext({localStorage, document:{querySelectorAll:()=>[]}});
  const run = source => vm.runInContext(source, context, {timeout:3000});
  run(source);
  return {
    run,
    snapshot: () => JSON.parse(run("canonicalTravelSnapshot(buildTravelSnapshot())")),
    apply(trip) {
      context.remote = structuredClone(trip);
      assert.equal(run("importTravelSnapshot(remote)"), true);
    }
  };
}
let page = openBrowser();
const stateKey = page.run("stateKey"), routePrefix = page.run("routePrefix");
const initial = page.snapshot();
const meals = initial.days.flatMap(day => day.visits).filter(v => /lunch|dinner|晚餐|午餐/i.test(v.en + v.zh));
assert.equal(meals.length, 9);
for (const meal of meals) {
  assert.equal(meal.stayID, undefined);
  assert.notEqual(meal.kind, "hotel");
  assert(!initial.stays.some(stay => JSON.stringify(stay.coordinate) === JSON.stringify(meal.coordinate)));
}
assert.equal(page.run("stopIconType(tripDays[1].timeline[3])"), "hotel");
for (const meal of meals) {
  assert.equal(page.run("stopIconType(" + JSON.stringify({en:meal.en, zh:meal.zh}) + ")"), "restaurant", meal.en);
}
assert.equal(page.run('stopIconType({placeType:"restaurant"})'), "restaurant");
const unrelated = new Map([
  [stateKey + ".publisher", "private connection"],
  [routePrefix + "result.saved", "{}"],
  ["other.plan", "not this trip"]
]);
for (const [key, value] of unrelated) data.set(key, value);
data.set(stateKey, JSON.stringify({apr14:{checklist:["passport"]}, other:"kept"}));
data.set(routePrefix + "mode.obsolete", '"taxi"');
data.set(routePrefix + "location.obsolete", "[42,12]");
data.set(stateKey + ".visit-time.apr14.added.Deleted.1", '{"arrive":"12:00"}');
page = openBrowser();

// Real browser edits, including a route change, exported to a second browser.
page.run(`
  const [hotel, colosseum, hill] = tripDays[2].timeline;
  routePreferences.set(routeModeKey(colosseum, hill), "bike");
  visitTimes.get(colosseum).overrides = {arrive:"07:21", depart:null};
  saved.lodgingNote = "Luggage";
  saved.apr14.note = "Day note";
  saved.apr14.subheading = "A new heading";
  localStorage.setItem(stateKey + ".place-note." + sightDetails.Colosseum.photo, "Use gate 3");
`);
const edited = page.snapshot();
const day = edited.days[2];
assert.equal(day.visits[2].inboundMode, "Bicycle");
assert.equal(day.visits[1].placeNote, "Use gate 3");
assert.equal(day.visits[1].depart, undefined);
data.delete(stateKey + ".place-note.colosseum");
page = openBrowser();
page.apply(edited);
assert.deepEqual(page.snapshot(), edited);
assert.deepEqual(openBrowser().snapshot(), edited);
assert(![...data.keys()].some(key => /obsolete|Deleted/.test(key)));

// A phone adds two identically named places and moves a planned visit. A
// newly adjacent pair does not inherit the previous transport directions.
const phone = structuredClone(edited);
const visits = phone.days[2].visits;
const added = {
  id:"apr14:added:place-76212569-142a-498e-a6cc-2f3029a89e06",
  en:"<b>Snack</b>", zh:"小吃", kind:"restaurant", indoor:false, transfer:false,
  coordinate:{latitude:41.8, longitude:12.3}, arrive:"09:10", before:[], after:[]
};
visits.splice(1, 0, added);
delete visits[2].inboundMode;
visits.push({...added, id:"apr14:added:place-999-browser", arrive:"12:03",
  coordinate:{latitude:41.85, longitude:12.34}, inboundMode:"Taxi"});
const transfer = phone.days[1].visits;
[transfer[2], transfer[3]] = [transfer[3], transfer[2]];
transfer[1].after = [];
for (const i of [2,3,4]) {
  delete transfer[i].inboundMode;
  delete transfer[i].duration;
}
const reversed = Object.fromEntries(Object.entries(structuredClone(phone)).reverse());
reversed.days[2].visits[2].depart = null;
page.apply(reversed);
assert.deepEqual(page.snapshot(), phone);
page = openBrowser();
assert.deepEqual(page.snapshot(), phone);
assert.deepEqual(JSON.parse(data.get(stateKey)).apr14.checklist, ["passport"]);
for (const [key, value] of unrelated) assert.equal(data.get(key), value);

function mustReject(plan, reason) {
  const before = new Map(data), snapshot = page.snapshot();
  assert.throws(() => page.apply(plan), reason);
  assert.deepEqual(data, before);
  assert.deepEqual(page.snapshot(), snapshot);
}
for (const mutate of [
  trip => trip.days[2].visits.shift(),
  trip => trip.days[2].visits[2].ticketURL = "untrusted",
  trip => trip.days[2].visits[2].arrive = "29:37",
  trip => trip.days[2].visits[2].depart = "07:00",
  trip => trip.days[2].visits[1].coordinate.latitude = 91,
  trip => trip.days[2].visits[1].kind = "unknown",
  trip => trip.days[2].visits[1].id = trip.days[2].visits.at(-1).id,
  trip => trip.days[1].city = "Different base itinerary",
  trip => trip.days.flatMap(day => day.visits).find(v => v.labelEn === "Trevi Fountain" ||
      v.en === "Trevi Fountain").placeNote = "inconsistent repeated sight"
]) {
  const invalid = structuredClone(phone);
  mutate(invalid);
  mustReject(invalid, /does not match/);
}
page.run("visitTimeDialog.open = true");
mustReject(initial, /Finish editing/);
page.run("visitTimeDialog.open = false");
failKey = stateKey;
const tooLarge = structuredClone(phone);
tooLarge.days[2].visits[2].placeNote = "A"; // succeeds first, must be rolled back
tooLarge.days[2].note = "Longer day note";
mustReject(tooLarge, /Quota exceeded/);
failKey = undefined;
assert.deepEqual(openBrowser().snapshot(), phone);
page.run("refreshMapItinerary = () => { refreshMapItinerary = () => {}; throw Error('Map failed'); }");
mustReject(initial, /Map failed/);
assert.deepEqual(openBrowser().snapshot(), phone);

const changed = structuredClone(phone);
const stops = changed.days[2].visits;
stops.pop();
Object.assign(stops[1], {kind:"rail", en:"Station", zh:"车站"});
delete stops[1].coordinate;
delete stops[1].arrive;
page.apply(changed);
assert.deepEqual(openBrowser().snapshot(), changed);
stops.splice(1, 1);
page.apply(changed); // adjacency restored on the phone without original route data
assert.deepEqual(openBrowser().snapshot(), changed);
page.apply(initial);
assert.deepEqual(openBrowser().snapshot(), initial);
for (const [key, value] of unrelated) assert.equal(data.get(key), value);
assert.equal(data.size, unrelated.size + 1);

// Try each available transport choice on both moved and original pairs,
// including legs that normally supply a timetable or intermediate stations.
for (const choice of ["walk", "taxi", "bike", "transit", "coach", "plan"]) {
  const source = openBrowser();
  source.apply(phone);
  source.run(`
    for (const day of tripDays) {
      const stops = itineraryStops(day);
      for (let i = 1; i < stops.length; i++) {
        const from = stops[i - 1].stop, to = stops[i].stop;
        if (modeChoices(from, to).has("${choice}")) routePreferences.set(routeModeKey(from, to), "${choice}");
      }
    }
  `);
  const withRoutes = source.snapshot();
  openBrowser().apply(withRoutes);
  assert.deepEqual(openBrowser().snapshot(), withRoutes);
}
console.log("Travel imports survive reloads, preserve unrelated data and roll back unsafe edits.");
