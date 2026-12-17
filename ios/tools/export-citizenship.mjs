// Build the offline study deck from the trusted checkout. Run the site's own
// word analysis with empty browser storage and the checked-in vocabulary edits.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const root = new URL("../../", import.meta.url);
const output = new URL("ios/Citizenship/Resources/citizenship.json", root);
const read = path => readFileSync(new URL(path, root), "utf8");
const html = read("citizenship-interview-prep.html");
const overrides = JSON.parse(read("data/vocabulary-overrides.json"));
const meanings = JSON.parse(read("ios/tools/citizenship-meanings.json"));

// Preserve the website's stable IDs, but spell out stems and proper names for
// study cards and speech. Explicitly edited labels still take priority.
const displayForms = {
  unit: "United", dur: "during", hundr: "hundred", th: "thing", advis: "advise",
  zon: "zoning", arm: "arms", thoma: "Thomas", massachusett: "Massachusetts",
  jame: "James", texa: "Texas", spangl: "spangled", thanksgiv: "Thanksgiving",
  christma: "Christmas", george: "George", alexander: "Alexander", john: "John",
  publius: "Publius", mexican: "Mexican", spanish: "Spanish", anthony: "Anthony",
  korean: "Korean", vietnam: "Vietnam", persian: "Persian", woodrow: "Woodrow",
  missouri: "Missouri", mississippi: "Mississippi", puerto: "Puerto", virgin: "Virgin",
  northern: "Northern", maine: "Maine", vermont: "Vermont", california: "California",
  african: "African", european: "European", japan: "Japan", july: "July", april: "April",
  november: "November", pacific: "Pacific", atlantic: "Atlantic", congress: "Congress",
  senate: "Senate", democratic: "Democratic"
};

function section(start, end) {
  const first = html.indexOf(start);
  const last = html.indexOf(end);
  assert(first >= 0 && last > first && first === html.lastIndexOf(start) && last === html.lastIndexOf(end),
    "Review the citizenship exporter boundaries for " + start);
  return html.slice(first, last);
}

const site = runInNewContext([
  "const localStorage = { getItem() { return null; }, setItem() {} };",
  section("const QUESTIONS =", "function formatTime("),
  section("function getQuestionWords(", "function getManualWordOverrideStatus("),
  section("const TRIBE_NAMES =", "let activeWordAudioBtn ="),
  section("const FORM_ALIASES =", "let wordFilter ="),
  `applyVocabularyPayload(overrides);
   ({ QUESTIONS, CIVICS_VIDEO_ID, CIVICS_VIDEO_STOP_PADDING_SECONDS, getSavedQuestionTiming, getQuestionWords,
      ...computeFrequency(), getDisplayWord, getMeaning, getWordTheme,
      WORD_THEME_LABELS, DEFAULT_WORD_OVERRIDES, getSelectedWordStatus })`
].join("\n"), { overrides }, { timeout: 3000 });

// The question index is also the website's persistent progress key.
assert.equal(site.QUESTIONS.length, 100, "Check question IDs against the progress API before changing the deck");
const questions = site.QUESTIONS.map(({ c, cZh, q, qZh, a, aZh }, id) => {
  assert([c, cZh, q, qZh, a, aZh].every(text => text.trim()), "Incomplete question " + id);
  // Keep the English prompts and progress keys intact. Narrow these translation
  // corrections to the current source wording so future website edits win.
  if (qZh === "美国最高法院是哪一家？") qZh = "美国级别最高的法院是哪一个？";
  if (qZh === "所有男性公民必须在什么时候进行兵役登记？") qZh = "所有男性必须在什么时候进行兵役登记？";
  aZh = aZh.replace("因为高额税收（无代表不纳税）", "因为税负过重（没有代议权却要纳税）");
  const timing = site.getSavedQuestionTiming(id);
  assert(timing, "Missing YouTube segment for question " + (id + 1));
  // Match playYouTubeSegment. The next question starts after an intentional gap.
  const clipStart = timing.start;
  const clipEnd = clipStart + Math.max(1, timing.duration - site.CIVICS_VIDEO_STOP_PADDING_SECONDS);
  assert(Number.isFinite(clipEnd) && clipEnd > clipStart, "Invalid segment for question " + (id + 1));
  const clipURL = `https://www.youtube.com/watch?v=${site.CIVICS_VIDEO_ID}&t=${Math.floor(clipStart)}s`;
  // getQuestionWords drops the final e in declare, vote and house. Resolve
  // each stem against the actual frequency entry for this question.
  const wordIDs = site.getQuestionWords(id).map(stem => {
    const key = site.wordToQs[stem]?.has(id) ? stem : stem + "e";
    assert(site.wordToQs[key]?.has(id), "Unlinked word " + stem + " in question " + id);
    return key;
  });
  return { id, c, cZh, q, qZh, a, aZh, wordIDs: [...new Set(wordIDs)], clipURL, clipStart, clipEnd };
});
for (let i = 1; i < questions.length; i++) {
  assert(questions[i - 1].clipEnd <= questions[i].clipStart, "Overlapping YouTube segments at question " + (i + 1));
}

const labels = { ...site.displayForm, ...displayForms };
const words = Object.entries(site.counts)
  .sort((a, b) => b[1] - a[1])
  .map(([id, count]) => {
    const display = site.getDisplayWord(id, labels);
    const original = site.getMeaning(id);
    const meaning = original === "—" ? meanings[id] : original;
    const label = site.WORD_THEME_LABELS[site.getWordTheme(id)] || "";
    const questionIDs = [...site.wordToQs[id]].sort((a, b) => a - b);
    assert(meaning && /\p{Script=Han}/u.test(meaning), "Missing Chinese meaning for " + id);
    assert(display.trim() && count >= questionIDs.length && questionIDs.length &&
      questionIDs.every(index => questions[index].wordIDs.includes(id)),
      "Invalid word " + id);
    return { id, display, meaning, label, count, questionIDs };
  });
assert(words.length, "Missing vocabulary");
const defaultWordStatuses = Object.fromEntries(
  Object.keys(site.DEFAULT_WORD_OVERRIDES).map(id => [id, site.getSelectedWordStatus(id)])
);

const json = JSON.stringify({ questions, words, defaultWordStatuses }, null, 2) + "\n";
if (process.argv[2] === "--check") {
  if (readFileSync(output, "utf8") !== json) {
    throw new Error("Study deck is stale. Run node ios/tools/export-citizenship.mjs and review the changes.");
  }
} else {
  assert(!process.argv[2], "Only --check is supported");
  mkdirSync(new URL(".", output), { recursive: true });
  writeFileSync(output, json);
}
console.log("Citizenship:", questions.length, "questions,", questions.filter(q => q.clipURL).length,
  "video links,", words.length, "words,", words.filter(w => w.meaning !== "—").length, "meanings");
