const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// No DOM, storage, or fetch available. This path has to work completely offline.
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../assets/books-assistant.js"), "utf8"), sandbox);
const { local } = sandbox.window.BooksAssistant;
const empty = local({ title: "Atomic Habits", notes: [{ id: "x", text: " " }] });
assert.equal(empty.source, "local");
assert.equal(empty.summary, "");
assert.equal(empty.ideas.length, 0);
assert.equal(empty.experiment, null);

const input = {
  title: "Notes",
  notes: [
    { id: "a", text: "Plan the day. Reduce distractions by batching email." },
    { id: "b", text: "Use a daily routine as a reminder." },
    { id: "c", text: "Plan the day." }
  ],
  profile: "I answer seller calls."
};
const original = JSON.stringify(input);
const focused = local({ ...input, situation: "Email distractions" });
assert.equal(focused.ideas[0].text, "Reduce distractions by batching email.");
assert.equal(focused.experiment.noteId, "a");
assert.match(focused.experiment.action, /unrelated tabs/);
assert.ok(focused.ideas.every(idea => input.notes.find(n => n.id === idea.noteId).text.includes(idea.text)));
assert.equal(local(input).ideas.length, 2);
const work = local({ ...input, noteId: "b", situation: "Seller follow-ups" });
assert.equal(work.ideas[0].noteId, "b");
assert.match(work.experiment.action, /callback/);
const home = local({ ...input, noteId: "b", area: "Learning" });
assert.match(home.experiment.action, /close my book/);
assert.doesNotMatch(home.summary, /seller/);
assert.equal(JSON.stringify(input), original);

const commitment = "After my morning routine, I’ll read a page.";
const own = local({ notes: [{ id: "n", text: commitment }], area: "Learning" });
assert.equal(own.experiment.action, commitment);
const varied = local({
  notes: Array.from({ length: 8 }, (_, index) => ({ id: String(index), text: index + "想法".repeat(155) })),
  situation: "Choosing an expense", area: "Money"
});
assert.equal(varied.ideas.length, 5);
assert.equal(varied.summary.split("\n").length, 3);
assert.ok(varied.ideas.every(idea => idea.text.endsWith("…") && idea.text.length <= 220));
assert.match(varied.experiment.action, /spending decision/);
assert.match(varied.experiment.recall, /Choosing an expense/);
console.log("Offline reading digest, source links, matching and practice checks passed.");
