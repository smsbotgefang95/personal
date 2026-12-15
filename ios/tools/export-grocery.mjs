// Build a clean, offline Grocery catalog from the trusted checkout. No server
// requests, saved browser state, or JavaScript runtime on the phone.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const root = new URL("../../", import.meta.url);
const output = new URL("ios/Grocery/Resources/grocery.json", root);
const read = path => readFileSync(new URL(path, root), "utf8");
const html = read("smart-shopping.html");
const scripts = [...html.matchAll(/<script src="(smart-shopping-[\w-]+\.js)(?:\?[^"]*)?"/g)];
const start = html.indexOf("    const listMeta =");
const end = html.indexOf("    function matchesStore(");
assert(start >= 0 && end > start && start === html.lastIndexOf("    const listMeta ="),
  "Shopping logic moved. Review the boundaries of the catalog exporter.");

// Load the same data and corrections in page order, stopping before rendering,
// installing listeners or starting sync. Use the original parser and helpers.
const site = runInNewContext([
  "const localStorage = { getItem() { return null; } };",
  "const window = { localStorage };",
  "const document = { getElementById() { return { addEventListener() {} }; } };",
  ...scripts.map(([, file]) => read(file)),
  html.slice(start, end),
  `({ sourceListNames, parsedByList, getSourceItems, itemTargetList, itemNames,
    itemBrand, itemStores, productFacts, editableFactValue, isWeeklyStaple,
    photoByName, foodPhoto, categoryFamilies, categoryLabel, categoryEmojis,
    nutritionRecord, nutritionValue, glycemicIndexRecord, purchaseStorageKey })`
].join("\n"), {}, { timeout: 3000 });
assert(site.sourceListNames.length && site.photoByName.size, "Missing grocery data or photos");

const categories = site.categoryFamilies.flatMap(([group, , children]) =>
  [group, ...children].map(name => {
    const emoji = site.categoryEmojis.get(name);
    const title = site.categoryLabel(name);
    assert(emoji && title.startsWith(emoji + " "), "Unknown category label " + title);
    return { name, label: title.slice(emoji.length + 1), group, emoji };
  }));
const categoryNames = new Set(categories.map(category => category.name));
assert.equal(categoryNames.size, categories.length);

// Keep the site's last matching record when photo names differ only by quantity.
const assets = new Set(readdirSync(new URL("assets/food/", root), { withFileTypes: true })
  .filter(entry => entry.isFile()).map(entry => entry.name));
const photos = [...site.photoByName.values()].filter(photo => photo.file)
  .map(({ name, file, overrideCustomPhoto }) => {
    assert(assets.has(file), "Missing local food photo " + file);
    return { name, file, overrideCustomPhoto: Boolean(overrideCustomPhoto) };
  });

function nutrition(item) {
  const record = site.nutritionRecord(item);
  if (!record || record.confidence === "manual label needed") return [];
  // A nutrient amount without its serving basis is ambiguous.
  const basis = record.basis === "per 100 g" ? "USDA estimate · per 100 g"
    : record.basis.replace(/^label serving /, "Per serving · ");
  assert(basis, "Missing nutrition basis for " + item.name);
  const fields = [
    ["Calories", record.calories, " kcal"], ["Protein", record.protein_g],
    ["Carbs", record.carbs_g], ["Fat", record.fat_g], ["Sodium", record.sodium_mg, " mg"],
    ["Fiber", record.fiber_g], ["Sugar", record.sugars_g], ["Added sugar", record.added_sugars_g],
    ["ALA omega-3", record.ala_omega_3_mg, " mg"], ["Whole grains", record.whole_grains_g]
  ];
  return [{ label: "Basis", value: basis }, ...fields
    .filter(([, value]) => value != null && value !== "")
    .map(([label, value, unit = " g"]) => ({ label, value: site.nutritionValue(value, unit) }))];
}

// Iterate original collections, not the visible shopping list. Sync keys must
// survive name changes, moves to another collection and changes of status.
const ids = new Set();
const factNames = ["price", "weight", "unitPrice", "salePrice", "discount", "saleUnitPrice"];
const items = site.sourceListNames.flatMap(sourceList => site.getSourceItems(sourceList).map(source => {
  const item = { ...source, sourceList };
  const { key, name, category } = item;
  const id = site.purchaseStorageKey(item);
  assert(key && name && !ids.has(id), "Invalid or duplicate item " + id);
  ids.add(id);
  assert(categoryNames.has(category), "Unknown grocery category " + category);
  const facts = site.productFacts(item);
  const photoFile = site.foodPhoto(item)?.file || "";
  assert(!photoFile || assets.has(photoFile), "Missing product photo " + photoFile);
  const gi = site.glycemicIndexRecord(item);
  return {
    sourceList, key, name, ...site.itemNames(item), brand: site.itemBrand(item), category,
    stores: site.itemStores(item),
    facts: Object.fromEntries(factNames.map(field => [field, site.editableFactValue(facts[field])])),
    photoFile, weeklyStaple: site.isWeeklyStaple(item),
    later: site.itemTargetList(sourceList, key) === "备选",
    nutrition: nutrition(item),
    glycemicIndex: gi.value == null ? gi.label : `${gi.value} · ${gi.label}`
  };
}));
assert.equal(items.length, Object.values(site.parsedByList).flat().length);
assert(items.length && items.some(item => item.nutrition.length), "Missing items or nutrition data");

const json = JSON.stringify({ items, categories, photos }, null, 2) + "\n";
if (process.argv[2] === "--check") {
  if (readFileSync(output, "utf8") !== json) {
    throw new Error("Grocery catalog is stale. Run node ios/tools/export-grocery.mjs and review the changes.");
  }
} else {
  assert(!process.argv[2], "Only --check is supported");
  mkdirSync(new URL(".", output), { recursive: true });
  writeFileSync(output, json);
}
console.log("Grocery", items.length, "items,", items.filter(item => item.photoFile).length,
  "with photos,", items.filter(item => item.nutrition.length).length, "with nutrition facts,",
  items.filter(item => item.weeklyStaple).length, "weekly staples");
