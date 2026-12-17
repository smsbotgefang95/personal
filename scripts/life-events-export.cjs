#!/usr/bin/env node
// No arguments prints counts and SHA-256 only. No browser or server access.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { baselineDigest, table, empty, prepare, TransferError } = require("../assets/life-events-transfer.js");
const root = fs.realpathSync(path.resolve(__dirname, ".."));
const source = "6d7a3c86b57c15110b0fcdf84951f282cd70e731:life-events.html";
const sourceDigest = "19db643dcda20658aeca220dccf1b8f1359774615b11a1e98168115beaeb106d";
const hash = value => createHash("sha256").update(value).digest("hex");

function trustedLegacyHTML() {
  let file;
  try {
    file = execFileSync("git", ["show", "--no-textconv", "--no-ext-diff", source], {
      cwd: root, timeout: 5000, stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_NO_REPLACE_OBJECTS: "1" }
    });
  } catch {
    throw new TransferError("The pinned Life Events source is unavailable. Use a checkout containing the original deployment commit.");
  }
  if (hash(file) !== sourceDigest) throw new TransferError("The historical Life Events page did not match its pinned SHA-256.");
  return file.toString("utf8");
}

function trustedBaseline() {
  // Only verified literals and pure functions from the pinned commit enter vm.
  const html = trustedLegacyHTML();
  const first = html.indexOf("  const KNOWN_PEOPLE = ");
  const last = html.indexOf("  const els = ", first);
  if (first < 0 || last < first) throw new TransferError("The built-in table boundaries changed.");
  const names = ["canonicalPersonName", "personDisplayName", "extractPeople",
    "yearEndPlaceholderDate", "eventDateFromNotes", "buildGoogleSheetEvents"];
  const selected = names.map(name => {
    const match = new RegExp("^  function " + name + "\\([^)]*\\) \\{[\\s\\S]*?^  \\}$", "m").exec(html);
    if (!match) throw new TransferError("Could not verify the source builder.");
    return match[0];
  });
  const program = [html.slice(first, last), ...selected, "JSON.stringify(buildGoogleSheetEvents())"].join("\n");
  const built = vm.runInNewContext(program, Object.create(null), {
    timeout: 2000, contextCodeGeneration: { strings: false, wasm: false }
  });
  const events = JSON.parse(built);
  if (events.length !== 140 || hash(JSON.stringify({ ...empty(), events }) + "\n") !== baselineDigest) {
    throw new TransferError("The generated entries did not match the historical transfer SHA-256.");
  }
  return events;
}

function writePrivate(destination, contents) {
  const directory = fs.realpathSync(path.dirname(path.resolve(destination)));
  const target = path.join(directory, path.basename(destination));
  if (directory === root || directory.startsWith(root + path.sep)) {
    throw new TransferError("Choose a private location outside the website repository.");
  }
  fs.writeFileSync(target, contents, { encoding: "utf8", flag: "wx", mode: 0o600 });
}

// Provision once via SSH stdin. No source names or notes in the web checkout.
function webResources() {
  const source = trustedLegacyHTML();
  const data = name => table(source, name);
  const baseline = trustedBaseline();
  const topics = [...new Set(baseline.map(e => JSON.stringify([e.area, e.sourceColumn])))].map(s => JSON.parse(s));
  return {baseline, directory: {
    known: data("KNOWN_PEOPLE"), aliases: data("PERSON_ALIASES"), order: data("PERSON_DISPLAY_ORDER"),
    names: data("PERSON_DISPLAY_NAMES"), pinyin: data("CHINESE_NAME_PINYIN"), topics
  }};
}

async function main(args) {
  if (args.length && (args.length !== 2 || args[0] !== "--output" || !args[1])) {
    throw new TransferError("Usage: node scripts/life-events-export.cjs [--output /private/path/Life-Events-transfer.json]");
  }
  const { json, report } = await prepare(trustedBaseline());
  if (args.length) writePrivate(args[1], json);
  console.log(JSON.stringify(report, null, 2));
}

module.exports = { trustedLegacyHTML, trustedBaseline, table, writePrivate, webResources };
if (require.main === module) main(process.argv.slice(2)).catch(error => {
  if (error instanceof TransferError) console.error(error.message);
  else if (error.code === "EEXIST") console.error("The destination already exists. No file was overwritten.");
  else console.error("The baseline could not be verified or written. Check the source and destination.");
  process.exitCode = 1;
});
