// Run with Playwright and a local preview after generating site-revisions.json.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const base = new URL(process.env.SITE_TEST_URL || "http://localhost:8017/");
assert(["localhost","127.0.0.1"].includes(base.hostname));

(async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {});
  try {
    const page = await browser.newPage();
    const revisions = await (await page.request.get(new URL("site-revisions.json",base).href)).json();
    let checks = 0;
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== base.origin || url.pathname.startsWith("/api/")) return route.abort();
      if (url.pathname === "/site-revisions.json") {
        checks++;
        return route.fulfill({json:revisions});
      }
      return route.continue();
    });
    const settle = async () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await Promise.all([page.waitForResponse("**/site-revisions.json"),page.goto(base.href)]);
    await settle();
    assert.ok(checks);
    const trigger = () => page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.evaluate(() => {
      const dialog = document.createElement("dialog");
      document.body.append(dialog);
      dialog.showModal();
    });
    revisions["index.html"]["assets/site-nav.js"] = "a".repeat(64);
    await Promise.all([page.waitForResponse("**/site-revisions.json"), trigger()]);
    await settle();
    assert.equal(await page.locator("dialog[open]").count(), 1);
    await page.evaluate(() => document.querySelector("dialog[open]").close());
    const nextCheck = page.waitForResponse(response =>
      response.url().endsWith("/site-revisions.json") && checks >= 4, {timeout: 7000});
    await Promise.all([page.waitForEvent("framenavigated",{timeout:5000}), trigger(), nextCheck]);
    await page.waitForLoadState();
    assert.ok(checks >= 4);
    console.log("Browser deferred a linked script update during editing and reloaded after close");
  } finally {
    for (const context of browser.contexts()) {
      for (const tab of context.pages()) await tab.close();
      assert.equal(context.pages().length, 0);
    }
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
