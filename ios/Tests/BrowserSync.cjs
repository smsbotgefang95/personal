// Run from the repo root with an available local static server, Playwright,
// Chrome, Swift and Python 3. No real credentials, browser profiles or phones.
const {chromium} = require("playwright");
const {spawn, execFileSync} = require("node:child_process");
const {once} = require("node:events");
const {randomBytes} = require("node:crypto");
const {mkdtempSync, rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const assert = require("node:assert/strict");

const site = "http://localhost:" + Number(process.env.TRAVEL_TEST_PORT || 8016);
const tmp = mkdtempSync(tmpdir() + "/two-way-test-");
const token = randomBytes(32).toString("base64url");
const api = spawn("python3", ["-B","-u","-c",`
import server.vocabulary_api as travel
s = travel.ThreadingHTTPServer(("127.0.0.1",0), travel.Handler)
print(s.server_port)
s.serve_forever()`], {
  env:{PATH:process.env.PATH, TRAVEL_ADMIN_KEY:token, TRAVEL_DATA_PATH:tmp + "/fake-trip.json"},
  stdio:["ignore","pipe","inherit"]
});
const endpoint = once(api.stdout,"data").then(([b]) => "http://127.0.0.1:" + String(b).trim() + "/api/traveling");
const wait = ms => new Promise(r => setTimeout(r,ms));
async function until(condition) {
  for (let i = 0; i < 100; i++) {
    if (await condition()) return;
    await wait(100);
  }
  throw Error("Timed out " + String(condition).slice(0,150));
}
let browser;
async function run() {
  const url = await endpoint;
  const bin = tmp + "/edit";
  const arch = process.arch === "x64" ? "x86_64" : process.arch;
  execFileSync("swiftc", ["-swift-version","5","-target",arch + "-apple-macosx14.0",
    "ios/Traveling/Trip.swift","ios/Traveling/TripStore.swift","ios/Traveling/TripSync.swift",
    "ios/Tests/PhoneEditFixture.swift","-o",bin]);
  browser = await chromium.launch({channel:"chrome", headless:true});
  const context = await browser.newContext({serviceWorkers:"block",viewport:{width:390,height:844}});
  const errors = [], tabs = new Set();
  context.on("page", p => tabs.add(p));
  const notesEndpoint = site + "/api/traveling/notes";
  const privateMarker = "Private fixture " + randomBytes(8).toString("hex");
  let drop = false, offline = false, leakedNote = false;
  try {
    await context.route("**/*", async route => {
      const request = route.request();
      const isNotes = request.url() === notesEndpoint;
      if (!isNotes && (request.postData() || "").includes(privateMarker)) leakedNote = true;
      if (isNotes || request.url() === site + "/api/traveling") {
        if (offline) return route.abort("internetdisconnected");
        const response = await route.fetch({url: isNotes ? url + "/notes" : url});
        if (!isNotes && drop && request.method() === "POST") {
          drop = false;
          return route.abort("connectionfailed");
        }
        return route.fulfill({response});
      }
      if (new URL(request.url()).origin !== site) return route.abort();
      return route.continue();
    });
    const page = await context.newPage();
    page.on("pageerror", err => errors.push(err.message));
    page.setDefaultTimeout(8000);
    await page.goto(site+"/traveling.html",{waitUntil:"domcontentloaded"});
    const click = selector => page.locator(selector).click();
    const ready = () => page.waitForSelector('#phoneSyncButton[data-state="ready"]');
    const state = () => page.evaluate(()=>JSON.parse(localStorage.getItem(stateKey+".publisher")));
    const snapshot = () => page.evaluate(()=>buildTravelSnapshot());
    const open = () => click("#phoneSyncButton");
    const close = () => click("#closeSync");
    const note = async value => {
      await click("#apr14 .round-action:first-child");
      await page.fill("#apr14 .day-note textarea",value);
      await click("#apr14 .day-note button");
    };
    const privateButton = "#apr14 .private-note-button";
    assert(!await page.isVisible(privateButton));
    await open();
    await page.fill("#travelSyncSecret",token);
    await click("#publishTravel");
    await ready();
    const {editKey,readKey,writeKey} = await state();
    assert(editKey && new Set([editKey,readKey,writeKey]).size === 3);
    assert((await page.inputValue("#travelReadKey")) === editKey);
    await page.selectOption("#travelAccess","read");
    assert((await page.inputValue("#travelReadKey")) === readKey);
    assert(!await page.evaluate(value => JSON.stringify(localStorage).includes(value),token));
    await close();

    const send = (key,change,path = "") => fetch(url + path,{method:change?"POST":"GET",headers:{
      "Authorization":"Bearer "+key,"Content-Type":"application/json"
    },body:change?JSON.stringify(change):undefined});
    const request = async (key,change,path) => {
      const res = await send(key,change,path);
      assert.equal(res.status,200);
      return res.json();
    };
    const read = () => request(readKey);
    const edit = async (modify,key = editKey) => {
      const current = await read();
      const trip = structuredClone(current.trip);
      modify(trip);
      return request(key,{baseTrip:current.trip,baseRevision:current.revision,trip});
    };
    // Migrate an existing paired browser. It must keep its original revision.
    const initial = await read();
    await page.evaluate(()=>{
      const id=stateKey+".publisher", p=JSON.parse(localStorage.getItem(id));
      delete p.editKey;
      delete p.baseTrip;
      localStorage.setItem(id,JSON.stringify(p));
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await ready();
    assert((await state()).editKey === editKey);
    assert.equal((await read()).revision,initial.revision);
    const update = JSON.parse(execFileSync(bin,[],{input:JSON.stringify(initial)}));
    const changed = await request(editKey,update);
    assert(!changed.editKey && !changed.writeKey);
    await page.evaluate(()=>window.dispatchEvent(new Event("online")));
    await until(async()=>(await state()).revision===changed.revision);
    await page.reload({waitUntil:"domcontentloaded"});
    await ready();
    const day = (await snapshot()).days[2];
    assert.equal(day.note, "On the phone · 罗马");
    assert.equal(day.visits[1].placeNote, "Use gate 1");
    assert.equal(day.visits[1].arrive, "08:02");
    assert.equal(day.visits[2].en, "Lunch · test");
    assert.equal(day.visits[2].coordinate.latitude,41.89);
    assert.equal((await read()).revision,changed.revision);
    console.log("Paired browser migration, Swift edit, import, reload and no echo passed.");

    await click('[data-day="apr14"]');
    await click("#apr14 .edit-stop");
    assert.equal(await page.inputValue('#editPlaceForm input[name="lat"]'),"41.89");
    await page.fill('#editPlaceForm input[name="english"]',"Lunch at noon");
    await click('#editPlaceForm button[type="submit"]');
    await until(async()=>(await read()).trip.days[2].visits[2].en==="Lunch at noon");
    await ready();
    assert.equal((await read()).trip.days[2].visits[2].arrive,"12:00");
    await click("#apr14 .edit-stop");
    page.once("dialog",d=>d.accept());
    await click("#removePlace");
    await until(async()=>(await read()).trip.days[2].visits.length===initial.trip.days[2].visits.length);
    await ready();
    console.log("Browser edits and removal of a phone-created place passed.");

    offline = true;
    await note("Saved offline");
    await until(async()=>/reconnect/i.test(await page.textContent("#travelSyncStatus")));
    await edit(trip=>trip.days[4].note="Independent edit");
    offline = false;
    await page.reload({waitUntil:"domcontentloaded"});
    await ready();
    assert.equal((await read()).trip.days[2].note,"Saved offline");
    assert.equal((await snapshot()).days[4].note,"Independent edit");
    await click('[data-day="apr14"]');
    await edit(trip=>trip.days[2].note="Phone version");
    await note("Browser version");
    await open();
    await page.waitForSelector("#takeTravelRemote");
    assert.equal((await read()).trip.days[2].note,"Phone version");
    page.once("dialog",d=>d.accept());
    await click("#takeTravelRemote");
    await ready();
    await close();
    assert.equal((await snapshot()).days[2].note,"Phone version");
    console.log("Offline replay, independent merge and conflict resolution passed.");

    drop=true;
    await note("Response lost");
    await until(async()=>!drop && (await page.textContent("#travelSyncStatus")).includes("Reconnect"));
    assert.equal((await read()).trip.days[2].note,"Response lost");
    await note("Phone version");
    await until(async()=>(await read()).trip.days[2].note==="Phone version");
    await ready();
    assert.equal((await snapshot()).days[2].note,"Phone version");
    console.log("Lost response and subsequent undo passed.");

    // A publisher can pair an owner's phone. Regular invitees must never
    // receive that credential or the owner's notes, even with editing access.
    const {ownerKey, notes} = await request(writeKey,undefined,"/notes");
    assert(ownerKey && new Set([ownerKey,editKey,readKey,writeKey]).size === 4);
    assert.deepEqual(notes,{});
    await open();
    await until(()=>page.isEnabled('#travelAccess option[value="owner"]'));
    await page.selectOption("#travelAccess","owner");
    await until(async()=>await page.inputValue("#travelReadKey") === ownerKey);
    await page.selectOption("#travelAccess","read");
    assert((await page.inputValue("#travelReadKey")) === readKey);
    await close();
    await until(async()=>!await page.inputValue("#travelReadKey"));
    const date = "2027-04-14", otherDate = "2027-04-12";
    const ownerNotes = async change => {
      const result = await request(ownerKey,change,"/notes");
      assert.deepEqual(Object.keys(result),["notes"]);
      return result.notes;
    };
    const revision = (await read()).revision;
    const incoming = privateMarker + " · 来自手机", outgoing = privateMarker + " · browser";
    const other = privateMarker + " · another day";
    await ownerNotes({date:otherDate,base:"",text:other});
    await ownerNotes({date,base:"",text:incoming});
    for (const key of [readKey, editKey]) {
      for (const change of [undefined, {date,base:incoming,text:"not allowed"}]) {
        const denied = await send(key,change,"/notes");
        assert.equal(denied.status,401);
        const body = await denied.text();
        assert(!body.includes(privateMarker) && !body.includes(ownerKey));
      }
    }
    const openPrivate = async expected => {
      await click(privateButton);
      await page.waitForSelector("#privateNoteDialog[open]");
      await until(async()=>await page.isEditable("#privateNoteText") &&
        await page.inputValue("#privateNoteText") === expected);
    };
    const savedPrivate = () => page.waitForSelector("#privateNoteDialog",{state:"hidden"});
    await openPrivate(incoming);
    await page.emulateMedia({media:"print"});
    assert(!await page.isVisible("#privateNoteDialog") && !await page.isVisible(privateButton));
    await page.emulateMedia({media:"screen"});
    await page.fill("#privateNoteText",outgoing);
    await click("#savePrivateNote");
    await savedPrivate();
    assert.deepEqual(await ownerNotes(),{[date]:outgoing,[otherDate]:other});
    assert.equal((await read()).revision,revision);
    for (const shared of [await read(), await request(editKey), await request(ownerKey),
                         await snapshot(), (await state()).baseTrip]) {
      const json = JSON.stringify(shared);
      assert(!json.includes(privateMarker) && !json.includes(ownerKey));
    }
    // Shared edits in both directions must leave private data separate.
    const ownerEdit = await edit(trip=>trip.days[0].note="Owner's shared edit",ownerKey);
    assert(!JSON.stringify(ownerEdit).includes(privateMarker) && !ownerEdit.ownerKey);
    await page.evaluate(()=>window.dispatchEvent(new Event("online")));
    await until(async()=>(await snapshot()).days[0].note==="Owner's shared edit");
    await note("Shared note only");
    await until(async()=>(await read()).trip.days[2].note==="Shared note only");
    await ready();
    assert(!leakedNote && !JSON.stringify(await read()).includes(privateMarker));
    console.log("Owner pairing, note exchange and isolation from shared access passed.");

    async function resolvePrivateConflict(base, keepLocal) {
      const hour = keepLocal ? 17 : 15;
      const draft = privateMarker + " · Pick up bags at " + hour + ":00";
      let remote = privateMarker + " · Pick up bags at " + (hour + 1) + ":00";
      await openPrivate(base);
      await page.fill("#privateNoteText",draft);
      await ownerNotes({date,base,text:remote});
      await click("#savePrivateNote");
      await page.waitForSelector("#keepRemoteNote");
      assert.equal(await page.inputValue("#privateNoteText"),draft);
      assert.equal(await page.textContent("#remoteNoteText"),remote);
      assert.equal((await ownerNotes())[date],remote);
      if (!keepLocal) {
        const revised = remote + " (updated)";
        await ownerNotes({date,base:remote,text:revised});
        await click("#keepRemoteNote");
        await until(async()=>await page.textContent("#remoteNoteText") === revised);
        assert.equal(await page.inputValue("#privateNoteText"),draft);
        remote = revised;
      }
      await click(keepLocal ? "#keepLocalNote" : "#keepRemoteNote");
      await savedPrivate();
      const chosen = keepLocal ? draft : remote;
      assert.deepEqual(await ownerNotes(),{[date]:chosen,[otherDate]:other});
      return chosen;
    }
    const remote = await resolvePrivateConflict(outgoing,false);
    const local = await resolvePrivateConflict(remote,true);

    // A queued empty string means delete this date, leaving all others intact.
    await openPrivate(local);
    offline = true;
    await page.fill("#privateNoteText","");
    await click("#savePrivateNote");
    await savedPrivate();
    assert.equal((await ownerNotes())[date],local);
    offline = false;
    await page.reload({waitUntil:"domcontentloaded"});
    await ready();
    await until(async()=>!Object.hasOwn(await ownerNotes(),date));
    assert.deepEqual(await ownerNotes(),{[otherDate]:other});
    await click('[data-day="apr14"]');
    await openPrivate("");
    await click("#closePrivateNote");
    await open();
    page.once("dialog",d=>d.accept());
    await click("#stopTravelSync");
    await close();
    assert(!await page.isVisible(privateButton));
    assert(await page.evaluate(()=>localStorage.getItem(stateKey + ".privateNotes") === null));
    assert(!leakedNote);
    assert.deepEqual(errors,[]);
    console.log("Both private conflict choices, offline deletion, reload and disconnect passed.");
  } finally {
    for (const tab of tabs) if (!tab.isClosed()) await tab.close();
    assert.equal(context.pages().length,0);
    await context.close();
    assert.equal(browser.contexts().length,0);
  }
}
run().catch(e => { console.error(e.message.slice(0,300),e.stack.split("\n").slice(-2)); process.exitCode=1; })
  .finally(async()=>{
    if (browser) await browser.close();
    api.kill();
    rmSync(tmp,{recursive:true,force:true});
  });
