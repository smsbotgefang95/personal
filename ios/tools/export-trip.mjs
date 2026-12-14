// Build-time adapter for the trusted, checked-out trip plan. No browser profile,
// network access, or JS runtime in the phone app.
import { readFileSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";

const root = new URL("../../", import.meta.url);
const output = new URL("ios/Traveling/Resources/italy-2027.json", root);
const read = path => readFileSync(new URL(path, root), "utf8");
const html = read("traveling.html");

function between(start, end) {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from + start.length);
  assert(from >= 0 && to > from && from === html.lastIndexOf(start),
    "Traveling plan boundaries changed. Review the exporter near " + start);
  return html.slice(from, to);
}

// Use the site's own hotel date scheduler. Skip the DOM rendering loops and
// browser-only time overrides. A fresh browser has no overrides either.
const { tripDays, stays, sightDetails, stateKey } = runInNewContext([
  read("assets/traveling-places.js"),
  "function registerVisitTimes() {}",
  "function plannedTime(stop) { return stop.time; }",
  between("const michelangeloStay =", "for (const stay of stays)"),
  between("function hotelStop(", "let saved = {};"),
  "({ tripDays, stays, sightDetails, stateKey })"
].join("\n"), {}, { timeout: 2000 });
assert.equal(stateKey, "personal.traveling.italy-2027.v1");
assert(tripDays.length && stays.length);

function coordinate(point) {
  if (point == null) return undefined;
  const [latitude, longitude] = point;
  assert(Number.isFinite(latitude) && Number.isFinite(longitude));
  return { latitude, longitude };
}

const stayIDs = new Map(stays.map(stay => [stay, stay.city + "-" + stay.checkIn]));
const waypoint = ({ labelEn, labelZh, point }) =>
  ({ en: labelEn, zh: labelZh, coordinate: coordinate(point) });

function visit(stop, day) {
  const { time, en, zh, entry, visitNote, labelEn, labelZh } = stop;
  const stay = stop.stay ?? stop.routeStay;
  if (stay) assert(stayIDs.has(stay));
  const sight = sightDetails[labelEn || en];
  assert(stop.planKey);
  return {
    id: day.id + ":" + stop.planKey,
    en, zh, labelEn, labelZh, entry, visitNote,
    kind: stop.placeType ?? (stop.transfer ? "break" : "sight"),
    transfer: !!stop.transfer,
    indoor: !!stop.indoor,
    stayID: stayIDs.get(stay),
    coordinate: coordinate(stop.point ?? stay?.point),
    arrive: time.arrive, depart: time.depart,
    inboundMode: time.mode?.label, duration: time.duration,
    before: (stop.mapBefore ?? []).map(waypoint),
    after: (stop.mapAfter ?? []).map(waypoint),
    ticketURL: sight?.ticket, ticketLabel: sight?.ticketLabel
  };
}

const snapshot = {
  schemaVersion: 1,
  id: "italy-2027",
  title: "Italy 2027",
  stays: stays.map(stay => ({
    id: stayIDs.get(stay), name: stay.name, heading: stay.heading,
    address: stay.address, checkIn: stay.checkIn, checkOut: stay.checkOut,
    coordinate: coordinate(stay.point), notes: stay.notes, checkoutNotes: stay.checkoutNotes
  })),
  days: tripDays.map(day => ({
    date: day.isoDate, city: day.city, area: day.area, tip: day.tip,
    flight: day.flight, lodgingNote: day.lodgingNote,
    visits: day.timeline.map(stop => visit(stop, day))
  }))
};
const json = JSON.stringify(snapshot, null, 2) + "\n";
if (process.argv[2] === "--check") {
  if (readFileSync(output, "utf8") !== json) {
    throw new Error("Trip snapshot is stale. Run node ios/tools/export-trip.mjs and review the changes.");
  }
} else {
  assert(!process.argv[2], "Only --check is supported");
  writeFileSync(output, json);
}
const visits = snapshot.days.flatMap(day => day.visits);
console.log(snapshot.title, snapshot.days.length, "days,", visits.length, "visits,",
  visits.filter(v => v.coordinate).length, "with locations,", stays.length, "stays");
