#!/usr/bin/env node
// No arguments prints counts and SHA-256 only. No browser or server access.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { baselineFromHTML, prepare, TransferError } = require("../assets/life-events-transfer.js");
const root = fs.realpathSync(path.resolve(__dirname, ".."));

function trustedBaseline() {
  // Only execute selected pure functions from this repository's trusted local file.
  // No downloaded page, transfer file, storage value, or caller-supplied input enters vm.
  const filename = path.join(root, "life-events.html");
  if (fs.realpathSync(filename) !== filename) throw new TransferError("Expected the repository's own life-events.html.");
  const html = fs.readFileSync(filename, "utf8").replace(/\r\n?/g, "\n");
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
  if (built !== JSON.stringify(baselineFromHTML(html))) {
    throw new TransferError("The browser and website builders differ. Check the transfer tool before continuing.");
  }
  return JSON.parse(built);
}

function writePrivate(destination, contents) {
  const directory = fs.realpathSync(path.dirname(path.resolve(destination)));
  const target = path.join(directory, path.basename(destination));
  if (directory === root || directory.startsWith(root + path.sep)) {
    throw new TransferError("Choose a private location outside the website repository.");
  }
  fs.writeFileSync(target, contents, { encoding: "utf8", flag: "wx", mode: 0o600 });
}

async function main(args) {
  if (args.length && (args.length !== 2 || args[0] !== "--output" || !args[1])) {
    throw new TransferError("Usage: node scripts/life-events-export.cjs [--output /private/path/Life-Events-transfer.json]");
  }
  const { json, report } = await prepare(trustedBaseline());
  if (args.length) writePrivate(args[1], json);
  console.log(JSON.stringify(report, null, 2));
}

module.exports = { trustedBaseline, writePrivate };
if (require.main === module) main(process.argv.slice(2)).catch(error => {
  if (error instanceof TransferError) console.error(error.message);
  else if (error.code === "EEXIST") console.error("The destination already exists. No file was overwritten.");
  else console.error("The baseline could not be verified or written. Check the source and destination.");
  process.exitCode = 1;
});
