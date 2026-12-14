// Reuse the website's local WebP files and its exact Wikimedia attribution.
import assert from "node:assert/strict";
import { lstatSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const root = new URL("../../", import.meta.url);
const folder = new URL("assets/travel-places/", root);
const output = new URL("ios/Traveling/Resources/place-photos.json", root);
const read = path => readFileSync(new URL(path, root), "utf8");
const check = process.argv[2] === "--check";
assert.equal(process.argv.length, check ? 3 : 2, "Usage: node ios/tools/export-photos.mjs [--check]");

const { sightDetails, photoLicenses } = runInNewContext(
  read("assets/traveling-places.js") + "\n({ sightDetails, photoLicenses })", {}, { timeout: 2000 }
);
const catalog = Object.create(null);
const files = new Set();
for (const name of Object.keys(sightDetails).sort()) {
  const { photo, file, author, license } = sightDetails[name];
  assert.match(photo, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  const licenseURL = photoLicenses[license];
  assert.match(licenseURL, /^https:\/\/creativecommons\.org\/(?:licenses|publicdomain)\//);
  for (const value of [name, file, author, license]) assert(value.trim(), "Missing credit for " + name);
  const sourceURL = "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(file.replaceAll(" ", "_"));
  catalog[name] = { photo, file, author, license, sourceURL, licenseURL };

  const filename = photo + ".webp";
  const path = new URL(filename, folder);
  assert(lstatSync(path).isFile(), "Expected local file " + filename);
  const image = readFileSync(path);
  assert(image.length >= 20 && image.toString("ascii", 0, 4) === "RIFF" &&
    image.toString("ascii", 8, 12) === "WEBP" && image.readUInt32LE(4) + 8 === image.length,
    "Invalid or incomplete WebP file " + filename);
  files.add(filename);
}
assert.deepEqual(readdirSync(folder).filter(name => !name.startsWith(".")).sort(), [...files].sort(),
  "Check the files in the bundled photo folder against the website credits.");
const trip = JSON.parse(read("ios/Traveling/Resources/italy-2027.json"));
const sights = trip.days.flatMap(day => day.visits).filter(v => v.kind === "sight" && !v.id.includes(":added:"));
for (const visit of sights) {
  const name = visit.labelEn ?? visit.en;
  assert(catalog[name], "Missing photo credit for " + name);
}

const json = JSON.stringify(catalog, null, 2) + "\n";
if (check) {
  assert(readFileSync(output, "utf8") === json, "Stale photo credits. Run node ios/tools/export-photos.mjs");
} else {
  writeFileSync(output, json);
}
console.log(files.size, "credited offline images for", sights.length, "sight visits");
