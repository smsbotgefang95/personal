// Run offline with node scripts/test-books-core.js.
"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
process.env.TZ = "America/New_York";
const C = require("../assets/books-core.js");

const date = "2026-12-31";
const sample = () => C.example(date);
const newNote = () => ({...sample().notes[0], step: 0, next: "2026-01-02", reviews: []});
const active = () => sample().trials.find(t => t.status === "active");

test("Calendar math stays local across both daylight transitions, leap day and year end", () => {
  for (const [before, after] of [
    ["2026-03-07", "2026-03-08"], ["2026-03-08", "2026-03-09"],
    ["2026-10-31", "2026-11-01"], ["2026-11-01", "2026-11-02"],
    ["2028-02-28", "2028-02-29"], ["2028-02-29", "2028-03-01"],
    ["2026-12-31", "2027-01-01"],
  ]) {
    assert.equal(C.plus(before, 1), after);
    assert.equal(C.plus(after, -1), before);
  }
});

test("On-time recall is due on days 1, 7, 30, 90 and 180, then stops", () => {
  const schedule = ["2026-01-02", "2026-01-08", "2026-01-31", "2026-04-01", "2026-06-30"];
  let note = newNote();
  for (const [index, due] of schedule.entries()) {
    assert.equal(note.next, due);
    const previous = note;
    note = C.review(previous, true, due);
    assert.equal(previous.step, index);
    assert.equal(previous.reviews.length, index);
    assert.equal(note.step, index + 1);
    assert.deepEqual(note.reviews.at(-1), {date: due, remembered: true});
  }
  assert.equal(note.next, "");
  assert.equal(note.reviews.length, 5);
  C.validate({...sample(), notes: [note], trials: []});
  assert.equal(C.review(note, true, "2026-07-01").next, "");
  assert.equal(C.review(note, false, "2026-07-01").next, "2026-07-02");
});

test("An overdue review uses the actual practice day and a miss restarts tomorrow", () => {
  const late = C.review(newNote(), true, "2026-03-02");
  assert.equal(late.next, "2026-03-08");
  const miss = C.review(late, false, "2026-03-08");
  assert.equal(miss.step, 0);
  assert.equal(miss.next, "2026-03-09");
  assert.deepEqual(miss.reviews, [
    {date: "2026-03-02", remembered: true}, {date: "2026-03-08", remembered: false},
  ]);
  assert.equal(C.review(miss, true, miss.next).next, "2026-03-15");
});

test("Early practice cannot skip scheduled reviews, and an early miss gets a retry", () => {
  const due = C.review(newNote(), true, "2026-01-02");
  const early = C.review(due, true, "2026-01-03");
  assert.equal(early.step, due.step);
  assert.equal(early.next, due.next);
  assert.deepEqual(early.reviews.at(-1), {date: "2026-01-03", remembered: true});
  assert.equal(C.review(early, true, early.next).next, "2026-01-31");
  const forgot = C.review(early, false, "2026-01-04");
  assert.equal(forgot.step, 0);
  assert.equal(forgot.next, "2026-01-05");
  assert.throws(() => C.review(due, false, "2026-02-30"));
});

test("A missed opportunity stays untested, even if a hidden rating was selected", () => {
  const trial = active();
  const later = C.checkIn(trial, {
    decision: "later", value: 5, result: "", next: "2027-01-07", principle: "Unused",
  }, date);
  assert.equal(later.status, "active");
  assert.equal(later.due, "2027-01-07");
  assert.equal(later.history[0].value, 0);
  assert.equal(later.action, trial.action);
  assert.equal(later.principle, "");
  assert.equal(C.tested(later), false);
});

test("Adjustments preserve the old action and evidence while changing the next test", () => {
  const trial = active();
  const plan = "Confirm the time during the call.";
  const adjusted = C.checkIn(trial, {
    decision: "adjust", result: "Missed two", value: 2, plan, next: "2027-01-07",
  }, date);
  assert.equal(trial.history.length, 0);
  assert.equal(adjusted.history[0].action, trial.action);
  assert.equal(adjusted.action, plan);
  assert.equal(adjusted.status, "active");
  assert.equal(adjusted.due, "2027-01-07");
  assert.equal(C.tested(adjusted), true);
  const kept = C.checkIn(adjusted, {
    decision: "keep", result: "All five logged", value: 5, principle: "Agree on the date before hanging up.",
  }, adjusted.due);
  assert.equal(kept.status, "kept");
  assert.equal(kept.due, "");
  assert.equal(kept.principle, "Agree on the date before hanging up.");
  assert.deepEqual(kept.history.map(h => [h.action, h.result, h.value]), [
    [trial.action, "Missed two", 2], [plan, "All five logged", 5],
  ]);
  const dropped = C.checkIn(adjusted, {
    decision: "drop", result: "Redundant", value: 1, principle: "Ignore this", next: "2027-02-01",
  }, adjusted.due);
  assert.equal(dropped.status, "dropped");
  assert.equal(dropped.due, "");
  assert.equal(dropped.principle, "");
  assert.equal(C.tested(dropped), true);
  assert.equal(adjusted.history.length, 1);
  for (const outcome of [adjusted, kept, dropped]) C.validate({...sample(), trials: [outcome]});
});

test("Missing check-in choices, plans, principles and nonfuture dates are rejected", () => {
  for (const outcome of [
    {decision: "unknown"}, {decision: "constructor"}, {decision: "keep", principle: ""},
    {decision: "keep", principle: "   "}, {decision: "adjust", plan: "  ", next: "2027-01-01"},
    {decision: "adjust", next: "2027-01-07", plan: ""},
    {decision: "adjust", plan: "Revise", next: date},
    {decision: "later", next: ""}, {decision: "later", next: "2026-12-30"},
    {decision: "later", next: "2027-02-29"}, {decision: "later", next: "tomorrow"},
  ]) assert.throws(() => C.checkIn(active(), {result: "Tried", value: 3, ...outcome}, date));
});

test("The sample is independent, linked and usable on its first day", () => {
  const data = C.validate(sample());
  assert.ok(data.notes.some(n => n.next === date));
  assert.ok(data.trials.some(t => t.status === "active" && t.due === date));
  assert.ok(data.trials.some(t => t.status === "kept" && t.principle && C.tested(t)));
  data.books[0].sources = [{text: "One idea", noteId: data.notes[0].id}];
  data.books[0].summarySource = "My summary";
  data.reflections.push({id: "r1", date, text: "I remembered this."});
  assert.deepEqual(C.validate(JSON.parse(JSON.stringify(data))), data);
  data.books[0].title = "Changed";
  assert.notEqual(sample().books[0].title, "Changed");
  const old = C.blank();
  delete old.reflections;
  assert.deepEqual(C.validate(old), C.blank());
});

test("Search matches all terms across notes, authors and tags regardless of accents or order", () => {
  const fields = ["José", ["habits", "Follow-up"], "回访", null];
  assert.ok(C.matches("  FOLLOW    jose  回访 ", ...fields));
  assert.ok(C.matches("", ...fields));
  assert.equal(C.matches("habits missing", ...fields), false);
});

test("Situation matches rank relevant notes across books and retain evidence of earlier use", () => {
  const data=sample();
  data.books.push({...data.books[0],id:"another",title:"Sales"});
  data.notes.push({...data.notes[0],bookId:"another",id:"other",situation:"",tags:[],text:"Agree on a time for callbacks."});
  const results=C.relevant(data,"I keep forgetting seller callbacks");
  assert.deepEqual(results.map(r=>r.note.id),["cue","other"]);
  assert.equal(C.relevant(data,"reading")[0].practice.id,"sentence");
  assert.deepEqual(C.relevant(data,"tropical islands"),[]);
  assert.deepEqual(C.relevant(data,""),[]);
});

test("Corrupt backups fail as a unit, including invalid dates, IDs, links, ratings and histories", () => {
  for (const bad of [null, [], {}, {...sample(), schema: 2}]) assert.throws(() => C.validate(bad));
  for (const corrupt of [
    d => delete d.notes,
    d => d.profile = "x".repeat(2001),
    d => d.books.push({...d.books[0]}),
    d => d.books[0].title = "  ",
    d => d.books[0].finished = "2026-02-29",
    d => d.books[0].started = "2027-01-01",
    d => d.books[0].summarySource = 1,
    d => d.books[0].sources = null,
    d => d.books[0].sources = [{text: "Missing", noteId: "none"}],
    d => d.books.push({...d.books[0], id: "other", sources: [{text: "Wrong book", noteId: d.notes[0].id}]}),
    d => d.books[0].ratings.Impact = 6,
    d => d.books[0].ratings.Overall = 2.5,
    d => d.books[0].sources = [{text: "Missing note ID"}],
    d => d.notes[0].bookId = "missing",
    d => d.notes[0].step = 6,
    d => d.notes[0].step = 5,
    d => d.notes[0].next = "",
    d => d.notes[0].next = "2026-11-31",
    d => d.notes[0].reviews.push({date, remembered: "true"}),
    d => d.notes[0].tags.push(1),
    d => d.trials[0].id = "bad/id",
    d => d.trials[0].noteId = "missing",
    d => { d.books.push({...d.books[0], id: "other"}); d.trials[0].bookId = "other"; },
    d => d.trials[0].due = "",
    d => d.trials[1].due = date,
    d => d.trials[1].principle = "  ",
    d => d.trials[0].principle = "Untried",
    d => d.trials[1].history[0].decision = "later",
    d => d.trials[1].history[0].value = -1,
    d => d.trials[1].history[0].decision = "unknown",
    d => d.reflections.push({id: "r1", date: "2026-13-01", text: "Something"}),
  ]) {
    const data = sample();
    corrupt(data);
    assert.throws(() => C.validate(data), String(corrupt));
  }
});
