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

// Run the real planning and preference code without DOM handlers or networking.
const context = vm.createContext({ localStorage: { getItem(key) { return this[key] ?? null; } } });
const run = source => vm.runInContext(source, context, { timeout: 3000 });
run([
  read("assets/traveling-places.js"),
  "const noteDrafts = new Map();",
  between(times, "const visitTimes =", "const visitTimeDialog ="),
  between(times, "const timeFields =", "function renderVisitTime("),
  between(routes, "const routePrefix =", "function directionsUrl("),
  between(html, "const michelangeloStay =", "for (const stay of stays)"),
  between(html, "function hotelStop(", "let saved = {};"),
  "let saved = {};",
  between(html, "function itineraryStops(", "function moveItineraryStop("),
  read("assets/traveling-snapshot.js")
].join("\n"));
const snapshot = () => JSON.parse(run("JSON.stringify(buildTravelSnapshot())"));
assert.deepEqual(snapshot(), JSON.parse(read("ios/Traveling/Resources/italy-2027.json")));

run(`
  saved.lodgingNote = "Ask about luggage";
  saved.apr13 = { order: ["plan:0", "plan:1", "plan:3", "plan:2", "plan:4", "plan:5"] };
  const day = tripDays[2], pizza = { id: "new", en: "Pizza", zh: "披萨", placeType: "restaurant" };
  const order = day.timeline.map(stop => stop.planKey);
  order.splice(1, 0, "added:new");
  saved.apr14 = { note: "Day note", subheading: "Rome", places: [pizza], order };
  registerVisitTimes(day, itineraryStops(day).map(entry => entry.stop));
  const [hotel, colosseum, hill] = day.timeline;
  visitTimes.get(colosseum).overrides = { arrive: "08:02", depart: null };
  localStorage[stateKey + ".place-note." + sightDetails.Colosseum.photo] = "Gate 1";
  routePreferences.set(locationKey(pizza), [42, 12]);
  function choose(a, b, mode) {
    routePreferences.set("mode." + visitTimes.get(a).key + ">" + visitTimes.get(b).key, mode);
  }
  choose(hotel, pizza, "taxi");
  choose(hotel, colosseum, "taxi"); // obsolete after the insertion
  choose(colosseum, hill, "bike");
`);
const trip = snapshot(), day = trip.days[2];
assert.equal(trip.lodgingNote, "Ask about luggage");
assert.equal(trip.days[0].lodgingNote, "Overnight flight");
assert.equal(day.note, "Day note");
assert.equal(day.subheading, "Rome");
const [, pizza, colosseum, hill] = day.visits;
assert.equal(pizza.id, "apr14:added:new");
assert.deepEqual(pizza.coordinate, { latitude: 42, longitude: 12 });
assert.equal(pizza.inboundMode, "Taxi");
assert.equal(colosseum.placeNote, "Gate 1");
assert.equal(colosseum.arrive, "08:02");
assert.equal(colosseum.depart, null);
assert.equal(colosseum.inboundMode, undefined);
assert.equal(hill.inboundMode, "Bicycle");
const [, airport, hotel, dinner, station] = trip.days[1].visits;
assert.equal(hotel.id, "apr13:plan:3");
assert.equal(dinner.id, "apr13:plan:dinner");
assert.equal(dinner.coordinate, undefined);
assert.deepEqual(airport.after, []);
assert.equal(station.id, "apr13:plan:2");
assert.equal(station.duration, undefined);
assert.equal(station.inboundMode, undefined);
console.log("Travel snapshot matches the bundled plan and preserves browser edits.");
