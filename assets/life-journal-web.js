(() => {
  "use strict";

  // Life Area artwork. Each symbol uses a single compound path on a 24-unit grid.
  const areaArt = new Map([
    ['Health', ['#4da888','#2c6552','#9edbc6','M12 6C12 3 14 1 18 1Q17 6 12 6ZM12 7.7C3 3-1 13 5 21Q8 24 12 21Q16 24 19 21C25 13 21 3 12 7.7ZM8 14a1.2 2.6 0 1 0 2.4 0a1.2 2.6 0 1 0-2.4 0M13.6 14a1.2 2.6 0 1 0 2.4 0a1.2 2.6 0 1 0-2.4 0']],
    ['Character', ['#80539b','#633979','#cca6e4','M5 2H19V4H23C23 11 21 13 17 14L13.5 16V19H17L18 22H6L7 19H10.5V16L7 14C3 13 1 11 1 4H5ZM5 6H3Q3 10 6 11ZM19 6L18 11Q21 10 21 6Z']],
    ['Intellectual', ['#429ed4','#25618a','#95d5fa','M8 23V19H5Q4 19 4 17V15L1.5 14L4 9A9 9 0 1 1 20 15L19 17V23ZM12 4C9 3 7 5 8 7C5 8 7 12 10 11L12 13V9L10 8V6.5L12 7.5ZM13.5 4V10L16 8V9.7L13.5 12Q16 16 17 12C21 12 21 8 19 7Q19 3 13.5 4Z']],
    ['Career', ['#4d6eb1','#34538b','#a5c1fa','M3 3H21Q23 3 23 5V17Q23 19 21 19H15V21H18V22H6V21H9V19H3Q1 19 1 17V5Q1 3 3 3ZM3 5V15H21V5Z']],
    ['Financial', ['#e5b400','#755b00','#ffdf74','M12 1L23 7V8H1V7ZM3 9H6V18H3ZM8 9H11V18H8ZM13 9H16V18H13ZM18 9H21V18H18ZM2 19H22V20H2ZM1 21H23V23H1Z']],
    ['Love', ['#da413c','#a52c28','#ffaaa6','M12 22C9 20 1 14 1 8C1 1 9 0 12 5C15 0 23 1 23 8C23 14 15 20 12 22Z']],
    ['Parent', ['#da367b','#a41d57','#ff9fc6','M3 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0M17 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0M10.5 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M0 13L3 7H7L10.8 13H13.2L17 7H21L24 13L22.4 14L20 10V14L22 22H20L19 16L17 22H15L18 14V10L14 15L14.8 22H13L12 18L11 22H9.2L10 15L6 10V14L9 22H7L5 16L4 22H2L4 14V10L1.6 14Z']],
    ['Social', ['#e25f73','#a03549','#ffacba','M2 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M1 21V15Q1 10 5 10C9 10 8 16 12 16C16 16 15 10 19 10Q23 10 23 15V21H16V17Q12 20 8 17V21Z']],
    ['Emotional', ['#83be63','#416b2d','#bce79e','M0 5L12 2L14 10Q15 16 9 19Q3 19 2 13ZM3 9L6 8L5 7L3 7.5ZM8 7.5L11 7L10 5.7L8 6ZM5 12Q9 18 12 10ZM14 5L24 8L22 16Q20 23 14 22L11 20Q17 16 15.5 10ZM16.5 10L19 11L19 9.5L17 9ZM20 11L22 12V10L20.5 10ZM14.5 18Q18 16 20 20Q19 13 14.5 18Z']],
    ['Spiritual', ['#59529d','#453d81','#bcb5ff','M9.5 4a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M1 9L5 12L9 8H15L19 12L23 9L24 11L19 15L15 12V17H21Q22 19 19 20L12 22L5 20Q2 19 3 17H9V12L5 15L0 11Z']],
    ['Quality of Life', ['#ed8934','#934708','#ffc38e','M1.65 12a10.35 10.35 0 1 0 20.7 0a10.35 10.35 0 1 0-20.7 0ZM7 12a5 10.35 0 1 0 10 0a5 10.35 0 1 0-10 0ZM12 1.65v20.7M1.65 12h20.7M3 7h18M3 17h18',1.25]],
    ['Life Vision', ['#80899b','#4e586b','#c5ccdb','M11 1H13V3H20L23 6L20 9H13V11H20V17H13V21H17V23H7V21H11V17H4L1 14L4 11H11V9H4V3H11Z']]
  ])
  const areaSymbol = ([color,,,path,strokeWidth], size) =>
    `<svg class="le-i le-area-symbol" style="--isz:${size}px" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" aria-hidden="true"><path ${strokeWidth ? `fill="none" stroke="${color}" stroke-width="${strokeWidth}"` : 'fill-rule="evenodd"'} d="${path}"/></svg>`
  // End Life Area artwork
  const artForArea = area => areaArt.get(area === 'Family' ? 'Parent' : area);
  function areaLabel(area) {
    const art = artForArea(area);
    return art ? `<span style="border-inline-start:4px solid ${art[0]};padding-inline-start:6px;color:${art[1]}">${escapeHtml(area)}</span>` : escapeHtml(area);
  }
  const GENERIC_NEXT_ACTION = "Review and decide the next concrete action.";
  const AREAS = [...window.lifeAreaOrder, "Family"];
  const HIDDEN_SOURCE_COLUMNS = {
    Parent: new Set(["视频", "妈妈"]),
  };
  let KNOWN_PEOPLE = [],
    PERSON_ALIASES = Object.create(null),
    PERSON_DISPLAY_ORDER = Object.create(null);
  let PERSON_DISPLAY_NAMES = Object.create(null),
    CHINESE_NAME_PINYIN = Object.create(null),
    sourceTopics = [];
  const els = {
    totalEvents: document.getElementById("totalEvents"),
    positiveEvents: document.getElementById("positiveEvents"),
    watchEvents: document.getElementById("watchEvents"),
    openActions: document.getElementById("openActions"),
    doMoreList: document.getElementById("doMoreList"),
    doLessList: document.getElementById("doLessList"),
    watchList: document.getElementById("watchList"),
    nextActionList: document.getElementById("nextActionList"),
    eventForm: document.getElementById("eventForm"),
    eventFormPanel: document.getElementById("eventFormPanel"),
    eventId: document.getElementById("eventId"),
    eventDate: document.getElementById("eventDate"),
    eventEndDate: document.getElementById("eventEndDate"),
    eventArea: document.getElementById("eventArea"),
    eventSourceColumn: document.getElementById("eventSourceColumn"),
    eventTitle: document.getElementById("eventTitle"),
    eventImpact: document.getElementById("eventImpact"),
    eventImportance: document.getElementById("eventImportance"),
    eventEnergy: document.getElementById("eventEnergy"),
    eventPattern: document.getElementById("eventPattern"),
    eventPeople: document.getElementById("eventPeople"),
    eventTags: document.getElementById("eventTags"),
    eventNotes: document.getElementById("eventNotes"),
    eventLesson: document.getElementById("eventLesson"),
    eventAction: document.getElementById("eventAction"),
    cancelEditBtn: document.getElementById("cancelEditBtn"),
    timelineTab: document.getElementById("timelineTab"),
    newEventBtn: document.getElementById("newEventBtn"),
    filterArea: document.getElementById("filterArea"),
    filterColumn: document.getElementById("filterColumn"),
    filterPeople: document.getElementById("filterPeople"),
    filterImpact: document.getElementById("filterImpact"),
    filterTime: document.getElementById("filterTime"),
    filterStartDate: document.getElementById("filterStartDate"),
    filterEndDate: document.getElementById("filterEndDate"),
    filterPattern: document.getElementById("filterPattern"),
    eventList: document.getElementById("eventList"),
    timelineSummary: document.getElementById("timelineSummary"),
    areaTabs: document.getElementById("areaTabs"),
    topic: document.getElementById("areaOptionSelect"),
    yearFrom: document.getElementById("yearFrom"),
    yearTo: document.getElementById("yearTo"),
    yearLabel: document.getElementById("yearLabel"),
    filters: document.getElementById("filters"),
    filterToggle: document.getElementById("filterToggle"),
    filterCount: document.getElementById("filterCount"),
    tools: document.getElementById("reviewTools"),
    modeSwitch: document.getElementById("modeSwitch"),
    manager: document.getElementById("topicManager"),
    entryMenu: document.getElementById("entryMenu"),
    timelinePanel: document.getElementById("timelinePanel"),
    statsRow: document.getElementById("statsRow"),
    eventWorkspace: document.getElementById("eventWorkspace"),
    insightsPanel: document.getElementById("insightsPanel"),
    insightTabs: [...document.querySelectorAll("[data-insight-tab]")],
    insightPanes: [...document.querySelectorAll(".insight-pane")],
    areaSignals: document.getElementById("areaSignals"),
    tagSignals: document.getElementById("tagSignals"),
    peopleSignals: document.getElementById("peopleSignals"),
    toast: document.getElementById("toast"),
  };

  let events = [],
    mergedPeople = new Map(),
    topicOrderByArea = {},
    hiddenTopicRows = {};
  let selectedAreaTab = "";
  let selectedAreaOption = "all";
  let timelineMode = "notes";
  let yearMode = "recent";
  let returnViewState = null;
  let lastTimelineViewState = null;
  let timelineViewStateTimer = null;
  // Only this in-memory snapshot can be submitted. Browser backups and the
  // former public feed are never inputs to a background refresh or a save.
  const node = (id) => document.getElementById(id);
  const gate = node("journalGate"),
    page = node("journalPage");
  const status = node("journalStatus"),
    syncNow = node("journalSyncNow");
  const pendingRequest = node("journalRequest");
  const panel = node("journalPanel");
  let snapshot,
    draft,
    draftInitial,
    busy = false,
    reading,
    pairingUntil = 0;
  let peopleEditor;
  let reflectionBase, reflectionPeriod;
  const same = (a, b) => {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b))
      return false;
    return (
      Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
    );
  };
  function belongs(event, area) {
    return event.area === area || (Array.isArray(event.areas) && event.areas.includes(area));
  }
  function reveal(dialog) {
    dialog.hidden = false;
    if (dialog.showModal) dialog.showModal();
    else dialog.open = true;
  }
  function dismiss(dialog) {
    if (dialog.close && dialog.open) dialog.close();
    else dialog.open = false;
    dialog.hidden = true;
  }
  function lock(message) {
    dismiss(panel);
    page.hidden = true;
    gate.hidden = false;
    closeEntryMenu();
    node("journalGateMessage").textContent = message;
    node("journalPair").hidden = false;
  }
  async function request(mode = "web", payload) {
    const write = payload !== undefined;
    const options = {
      method: write ? "POST" : "GET",
      credentials: "same-origin",
      mode: "same-origin",
      cache: "no-store",
      redirect: "error",
      // Keep the exact Origin on same-origin writes for the server's CSRF check.
      referrerPolicy: "same-origin",
      headers: { "X-Life-Journal": mode, "X-Life-Privacy": "1" },
    };
    if (write) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(payload);
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch("/api/life-journal", { ...options, signal: controller.signal });
      if (response.status === 423) {
        LifePrivacy.shield();
        throw new Error("locked");
      }
      if ([401, 403].includes(response.status)) {
        lock(
          pairingUntil > Date.now()
            ? "Waiting for approval on this browser."
            : "Connect this browser to your private journal.",
        );
        throw new Error("locked");
      }
      if (response.status !== 200 && response.status !== 409) throw new Error("unavailable");
      const value = await response.json();
      if (!write && mode === "web") LifePrivacy.validateRead(value);
      return { code: response.status, value };
    } finally {
      clearTimeout(timeout);
    }
  }
  function accept(next) {
    LifePrivacy.accept(next.privacy);
    const { revision, data, directory } = next;
    if (
      !Number.isSafeInteger(revision) ||
      revision < 1 ||
      !Array.isArray(data?.events) ||
      !data.events.length ||
      !Array.isArray(data.deletedImportIds) ||
      !data.topicOrderByArea ||
      !data.hiddenTopicRows ||
      !data.reflections
    )
      throw new Error("invalid");
    const ids = new Set(data.events.map((e) => e.id));
    if (
      ids.size !== data.events.length ||
      data.events.some((e) => !e.id || !e.area || typeof e.date !== "string") ||
      (snapshot &&
        (snapshot.revision > revision ||
          snapshot.data.events.some((e) => !ids.has(e.id)) ||
          (snapshot.revision === revision && !same(snapshot.data, data))))
    )
      throw new Error("invalid");
    const refresh = !snapshot || snapshot.revision !== revision || page.hidden;
    const first = !snapshot;
    if (refresh) {
      // Cache both alias and keeper spellings so rendering a table never
      // walks the alias chain for every cell, checkbox and ranking.
      const resolved = new Map();
      for (const name of new Set((data.peopleAliases || []).flat())) {
        resolved.set(name.trim(), window.PeopleMerge.resolve(data, name));
      }
      mergedPeople = resolved;
    }
    snapshot = { revision, data };
    if (directory) {
      KNOWN_PEOPLE = directory.known || [];
      PERSON_ALIASES = Object.assign(Object.create(null), directory.aliases);
      PERSON_DISPLAY_ORDER = Object.assign(Object.create(null), directory.order);
      PERSON_DISPLAY_NAMES = Object.assign(Object.create(null), directory.names);
      CHINESE_NAME_PINYIN = Object.assign(Object.create(null), directory.pinyin);
      sourceTopics = directory.topics || [];
    }
    pairingUntil = 0;
    pendingRequest.textContent = "";
    gate.hidden = true;
    page.hidden = false;
    if (refresh) {
      const removed = new Set(data.deletedImportIds);
      events = data.events.filter((e) => !e.archived && (!removed.has(e.id) || isProtectedImportedEvent(e)));
      topicOrderByArea = data.topicOrderByArea;
      hiddenTopicRows = data.hiddenTopicRows;
      if (first) {
        initSelects();
        resetForm();
        clearToolbarSelection();
      } else {
        updateColumnOptions();
        updatePeopleOptions();
      }
      const left = els.eventList.querySelector(".topic-body-scroll, .comparison-scroll")?.scrollLeft || 0;
      render();
      const scroller = els.eventList.querySelector(".topic-body-scroll, .comparison-scroll");
      if (scroller) scroller.scrollLeft = left;
      node("journalReceipt").textContent =
        `${visibleTimelineEvents(events).length} visible · ${data.events.length} total · Revision ${revision}`;
      renderJournalTools();
    }
    status.textContent = "Synced";
    status.title = "Open journal details";
    node("lastChecked").textContent = "Checked at " + new Date().toLocaleTimeString();
  }
  function failure(error, writing = false) {
    if (error.message === "locked") return;
    if (!snapshot) lock("Couldn’t reach the journal. Check your connection and try again.");
    status.textContent = writing ? "Save unconfirmed" : "Sync paused";
    showToast(
      writing ? "Save unconfirmed. Keep the page open and try again." : "Sync paused. Check your connection.",
    );
  }
  LifePrivacy.connect(refresh);
  function refresh() {
    if (busy || LifePrivacy.check()) return;
    if (reading) return reading;
    syncNow.disabled = true;
    reading = request()
      .then(({ value }) => accept(value))
      .catch((error) => failure(error))
      .finally(() => {
        reading = null;
        syncNow.disabled = false;
      });
    return reading;
  }
  node("journalPair").onclick = async () => {
    if (reading) await reading;
    if (gate.hidden) return;
    node("journalPair").disabled = true;
    try {
      const { code, value } = await request("pair", {});
      if (code === 409) {
        await refresh();
        return;
      }
      if (!/^[a-f0-9]{24}$/.test(value.requestId)) throw new Error("invalid");
      pendingRequest.textContent = value.requestId;
      pairingUntil = Date.now() + 600000;
      node("journalGateMessage").textContent =
        "Ask Codex to approve this browser request on Personal. It expires in 10 minutes.";
      node("journalPair").textContent = "New request";
    } catch {
      node("journalGateMessage").textContent = "Pairing could not start. Try again shortly.";
    } finally {
      node("journalPair").disabled = false;
    }
  };
  node("journalRetry").onclick = syncNow.onclick = refresh;
  node("journalSignOut").onclick = async () => {
    if (
      busy ||
      !window.confirm("Disconnect this browser? Reconnecting will require approval. Unsaved drafts will close.")
    )
      return;
    busy = true;
    try {
      await reading;
      await request("signout", {});
      window.removeEventListener("beforeunload", warnDraft);
      lock("This browser is disconnected.");
      location.reload();
    } catch {
      node("lastChecked").textContent = "Sign-out failed. Check your connection and try again.";
      busy = false;
    }
  };
  function askConflict(name, mine, remote) {
    const modal = node("journalConflict");
    const show = (x) => (x == null || x === "" ? "(empty)" : typeof x === "string" ? x : JSON.stringify(x));
    node("journalConflictName").textContent = name;
    node("journalMine").textContent = show(mine);
    node("journalRemote").textContent = show(remote);
    return new Promise((resolve) => {
      function done(choice) {
        dismiss(modal);
        resolve(choice);
      }
      node("journalKeepMine").onclick = () => done("mine");
      node("journalKeepRemote").onclick = () => done("remote");
      node("journalKeepEditing").onclick = () => done("cancel");
      modal.oncancel = (event) => {
        event.preventDefault();
        done("cancel");
      };
      reveal(modal);
    });
  }
  // Rebase each changed field on the latest revision, keeping all unrelated
  // event properties, tombstones, reflections and future app metadata.
  async function applyPatch(data, op) {
    // Resolve against this attempt's revision. Another device can merge
    // people while the form is open or between a rejected write and retry.
    if (op.create) {
      const created = { ...op.create, people: window.PeopleMerge.normalize(data, op.create.people) };
      const existing = data.events.find((e) => e.id === created.id);
      if (existing) {
        if (same(existing, created)) return data;
        throw new Error("collision");
      }
      return { ...data, events: [created, ...data.events] };
    }
    const isEvent = op.type === "events";
    const current = isEvent ? data.events.find((e) => e.id === op.before.id) : data[op.type];
    if (!current) throw new Error("missing");
    if (isEvent && current.archived && !op.before.archived && !Object.hasOwn(op.fields, "archived")) {
      showToast("This memory was archived on another device. Restore it before editing.");
      return null;
    }
    const updated = { ...current };
    for (const [key, change] of Object.entries(op.fields)) {
      const normalize = (value) =>
        isEvent && key === "people" ? window.PeopleMerge.normalize(data, value || "") : value;
      const value = normalize(change);
      const latest = normalize(current[key]);
      if (same(value, latest)) continue;
      if (!same(normalize(op.before[key]), latest)) {
        const decision = await askConflict(key, value, latest);
        if (decision === "cancel") return null;
        if (decision === "remote") continue;
      }
      updated[key] = value;
    }
    if (same(current, updated)) return data;
    return { ...data, [op.type]: isEvent ? data.events.map((e) => (e === current ? updated : e)) : updated };
  }
  async function commit(op) {
    if (!snapshot || busy || !gate.hidden) return false;
    busy = true;
    page.inert = true;
    panel.inert = true;
    try {
      if (reading) await reading;
      if (!gate.hidden) return false;
      status.textContent = "Saving…";
      for (let attempt = 0; attempt < 5; attempt++) {
        const { revision, data } = snapshot;
        const changed = await applyPatch(data, op);
        if (!changed) {
          status.textContent = "Not saved";
          return false;
        }
        if (changed === data) {
          status.textContent = "Synced";
          return true;
        }
        const { code, value } = await request("web", { revision, data: changed });
        if (code === 409) {
          accept(value);
          continue;
        }
        if (value.revision !== revision + 1 || !same(value.data, changed)) throw new Error("invalid");
        accept(value);
        return true;
      }
      throw new Error("busy");
    } catch (error) {
      failure(error, true);
      return false;
    } finally {
      page.inert = false;
      panel.inert = false;
      busy = false;
    }
  }
  function saveField(type, key, value) {
    return commit({ type, before: snapshot.data[type], fields: { [key]: value } });
  }
  function saveEvent(before, fields) {
    return commit({ type: "events", before, fields });
  }
  function renderJournalTools() {
    const { data } = snapshot;
    const archived = visibleTimelineEvents(
      data.events.filter(
        (e) =>
          e.archived && !e.duplicateOf && (!data.deletedImportIds.includes(e.id) || isProtectedImportedEvent(e)),
      ),
    );
    node("journalArchive").replaceChildren(
      ...archived.map((event) => {
        const row = document.createElement("div"),
          label = document.createElement("span"),
          button = document.createElement("button");
        const recent = Date.now() - Date.parse(event.deletedAt) < 30 * 86400000;
        label.textContent = (recent ? "Recently deleted · " : "") + event.date + " · " +
          (event.title || event.notes?.slice(0, 40) || event.area);
        button.type = "button";
        button.className = "btn btn-ghost";
        button.textContent = "Restore";
        button.onclick = async () => {
          const changes = event.deletedAt ? { archived: false, deletedAt: null } : { archived: false };
          if (await saveEvent(event, changes)) node("lastChecked").textContent = "Memory restored.";
        };
        row.append(label, button);
        return row;
      }),
    );
    node("journalArchiveBlock").hidden = !archived.length;
    if (!reflectionDirty()) setReflectionOptions();
  }
  function setReflectionOptions() {
    const periods = new Set(Object.keys(snapshot.data.reflections));
    for (const event of visibleTimelineEvents(events)) {
      if (!isIsoDate(event.date)) continue;
      periods.add(event.date.slice(0, 4));
      periods.add(isYearly(event) ? event.date.slice(0, 4) + "-00" : event.date.slice(0, 7));
    }
    const options = [...periods]
      .filter((key) => /^\d{4}(-\d\d)?$/.test(key))
      .sort()
      .reverse();
    const select = node("journalPeriod");
    select.replaceChildren(...options.map((key) => new Option(key.replace(/-00$/, " yearly notes"), key)));
    select.value = options.includes(reflectionPeriod) ? reflectionPeriod : options[0] || "";
    loadReflection();
  }
  function loadReflection() {
    reflectionPeriod = node("journalPeriod").value;
    reflectionBase = snapshot.data.reflections;
    node("journalReflection").value = reflectionBase[reflectionPeriod] || "";
    node("journalReflectionSave").disabled = true;
  }
  function reflectionDirty() {
    return !!reflectionBase && node("journalReflection").value !== (reflectionBase[reflectionPeriod] || "");
  }
  node("journalReflection").oninput = () => {
    node("journalReflectionSave").disabled = !reflectionDirty();
  };
  node("journalPeriod").onchange = () => {
    if (reflectionDirty() && !window.confirm("Discard the unsaved reflection?"))
      node("journalPeriod").value = reflectionPeriod;
    else loadReflection();
  };
  node("journalReflectionSave").onclick = async () => {
    const text = node("journalReflection").value;
    if (!reflectionPeriod || !text.trim()) {
      node("lastChecked").textContent = "Write a reflection first.";
      return;
    }
    if (await commit({ type: "reflections", before: reflectionBase, fields: { [reflectionPeriod]: text } })) {
      loadReflection();
      node("lastChecked").textContent = "Reflection synced.";
    } else node("lastChecked").textContent = "Reflection not saved. Your draft is still here.";
  };
  status.onclick = () => {
    if (!reflectionDirty()) setReflectionOptions();
    reveal(panel);
  };
  node("journalClose").onclick = () => {
    if (busy) return;
    if (reflectionDirty() && !window.confirm("Discard the unsaved reflection?")) return;
    dismiss(panel);
    loadReflection();
  };
  panel.oncancel = (event) => {
    event.preventDefault();
    node("journalClose").click();
  };
  function warnDraft(event) {
    if (
      busy ||
      reflectionDirty() ||
      (!els.eventWorkspace.hidden && draftInitial &&
        (node("le-person-query")?.value.trim() || !same(eventFromForm(), draftInitial)))
    ) {
      event.preventDefault();
      event.returnValue = true;
    }
  }
  window.addEventListener("beforeunload", warnDraft);
  window.addEventListener("personal-before-refresh", warnDraft);
  window.addEventListener("online", refresh);
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) refresh();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  setInterval(() => {
    if (!document.hidden && gate.hidden) refresh();
  }, 30000);
  setInterval(() => {
    if (!document.hidden && !gate.hidden && pairingUntil > Date.now()) refresh();
  }, 4000);

  function isImportedEventId(id) {
    return /^sheet-import-\d+$/.test(String(id || ""));
  }

  function cleanTopicOrderByArea(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value)
        .map(([area, topics]) => {
          const cleanArea = String(area || "").trim();
          if (!cleanArea || !Array.isArray(topics)) return null;
          const seen = new Set();
          const cleanedTopics = topics
            .map((topic) => String(topic || "").trim())
            .filter((topic) => {
              if (!topic || seen.has(topic)) return false;
              seen.add(topic);
              return true;
            });
          return cleanedTopics.length ? [cleanArea, cleanedTopics] : null;
        })
        .filter(Boolean),
    );
  }

  function isProtectedImportedEvent(event) {
    return event && event.area === "Parent" && event.sourceColumn === "健康";
  }

  function today() {
    const now = new Date();
    return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function isIsoDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
  }

  function eventEndDate(event) {
    const start = String((event && event.date) || "");
    const end = String((event && event.endDate) || "");
    return isIsoDate(end) && end >= start ? end : start;
  }

  function formatEventDateRange(event) {
    const start = formatDate(event.date);
    const endDate = eventEndDate(event);
    if (!isIsoDate(event.endDate) || endDate === event.date) return start;
    return `${start} - ${formatDate(endDate)}`;
  }

  function dateRangeOverlaps(event, filterStart, filterEnd) {
    const eventStart = String((event && event.date) || "");
    if (!isIsoDate(eventStart)) return false;
    const eventEnd = eventEndDate(event);
    if (filterStart && eventEnd < filterStart) return false;
    if (filterEnd && eventStart > filterEnd) return false;
    return true;
  }

  function isYearly(e) {
    return isImportedEventId(e.id) && /-(01-01|12-31)$/.test(e.date) && !e.exactDate;
  }

  function escapeHtml(value) {
    return String(value || "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  }

  function splitList(value) {
    return String(value || "")
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  // Both ends of an explicit merge take priority over the legacy directory.
  // In particular, the chosen spelling can itself be a legacy nickname.
  function personDisplayName(name) {
    const raw = String(name || "").trim();
    const value = PERSON_ALIASES[raw] || raw;
    const chosen = mergedPeople.get(raw) || mergedPeople.get(value);
    if (chosen) return chosen;
    const display = directoryDisplayName(value);
    return mergedPeople.get(display) || display;
  }

  function directoryDisplayName(value) {
    if (PERSON_DISPLAY_NAMES[value]) {
      return PERSON_DISPLAY_NAMES[value];
    }

    if (CHINESE_NAME_PINYIN[value]) {
      const displayName = CHINESE_NAME_PINYIN[value];
      return /[\u3400-\u9fff]/.test(displayName) ? displayName : `${displayName} ${value}`;
    }

    const chineseName = Object.keys(CHINESE_NAME_PINYIN).find((key) => CHINESE_NAME_PINYIN[key] === value);
    return chineseName ? `${value} ${chineseName}` : value;
  }

  function orderedPeople(names) {
    const unique = [...new Set(names)];
    if (unique.some((name) => mergedPeople.has(name))) return unique;
    return unique.sort((a, b) => {
      const orderA = PERSON_DISPLAY_ORDER[a] || Number.MAX_SAFE_INTEGER;
      const orderB = PERSON_DISPLAY_ORDER[b] || Number.MAX_SAFE_INTEGER;
      return orderA - orderB;
    });
  }

  function peopleList(value) {
    return orderedPeople(window.PeopleMerge.split(value).map(personDisplayName));
  }

  function eventEntryPeopleList(value) {
    return orderedPeople(
      window.PeopleMerge.split(value).map((name) => {
        const displayName = personDisplayName(name);
        if (mergedPeople.has(displayName)) return displayName;
        const chineseName = [...Object.keys(CHINESE_NAME_PINYIN), ...Object.keys(PERSON_DISPLAY_NAMES)].find(
          (key) => {
            return /[\u3400-\u9fff]/.test(key) && (key === name || personDisplayName(key) === displayName);
          },
        );
        return chineseName || displayName;
      }),
    );
  }

  function formatDate(value) {
    if (!value) return "No date";
    const [year, month, day] = String(value).split("-");
    if (!year || !month || !day) return String(value);
    return `${year}-${month}-${day}`;
  }

  function daysAgo(value) {
    const eventDate = new Date(value + "T00:00:00");
    const diff = Date.now() - eventDate.getTime();
    return diff / 86400000;
  }

  function impactClass(impact) {
    if (impact > 0) return "good";
    if (impact < 0) return "bad";
    return "";
  }

  function impactLabel(impact) {
    if (impact > 0) return `+${impact}`;
    return String(impact);
  }

  function weightedScore(event) {
    return Number(event.impact || 0) * Number(event.importance || 1);
  }

  function initSelects() {
    els.eventArea.innerHTML = AREAS.map((area) => `<option value="${area}">${area}</option>`).join("");
    els.filterArea.innerHTML = `<option value="all">All areas</option>${AREAS.map((area) => `<option value="${area}">${area}</option>`).join("")}`;
    updateEventSourceColumnOptions();
    updateEventTagOptions();
    updateColumnOptions();
    updatePeopleOptions();
  }

  function eventPeopleOptions() {
    const knownNames = KNOWN_PEOPLE.map(personDisplayName);
    const eventNames = visibleTimelineEvents(events).flatMap((event) => peopleList(event.people));
    return [...new Set([...knownNames, ...eventNames])].sort((a, b) => a.localeCompare(b));
  }

  function selectedCheckboxValues(container) {
    return Array.from(container.querySelectorAll("input[type='checkbox']:checked")).map((option) => option.value);
  }

  function peopleSummaryText(selectedValues, allLabel = "") {
    const people = selectedValues.filter((value) => value !== "all");
    if (!people.length) return allLabel || "No people";
    if (people.length === 1) return people[0];
    return `${people.length} people selected`;
  }

  function renderPeopleCheckboxes(container, options, selectedValues, allLabel = "") {
    const allOptions = allLabel ? ["all", ...options] : options;
    const selected = new Set(selectedValues);
    const menuId = `${container.id}Menu`;
    const buttonId = `${container.id}Button`;
    const optionMarkup = allOptions
      .map((person) => {
        const value = person === "all" ? "all" : person;
        const label = person === "all" ? allLabel : person;
        const checked = selected.has(value) ? " checked" : "";
        return `
        <label class="people-check">
          <input type="checkbox" value="${escapeHtml(value)}"${checked}>
          <span>${escapeHtml(label)}</span>
        </label>
      `;
      })
      .join("");
    container.innerHTML = `
      <button class="people-trigger" id="${buttonId}" type="button" aria-expanded="false" aria-controls="${menuId}">
        <span>${escapeHtml(peopleSummaryText(selectedValues, allLabel))}</span>
      </button>
      <div class="people-menu" id="${menuId}" hidden>
        ${optionMarkup}
      </div>
    `;
  }

  function updatePeopleTrigger(container, allLabel = "") {
    const trigger = container.querySelector(".people-trigger span");
    if (!trigger) return;
    trigger.textContent = peopleSummaryText(selectedCheckboxValues(container), allLabel);
  }

  function closePeopleMenu(container) {
    const menu = container.querySelector(".people-menu");
    const trigger = container.querySelector(".people-trigger");
    if (!menu || !trigger) return;
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  }

  function togglePeopleMenu(container) {
    const menu = container.querySelector(".people-menu");
    const trigger = container.querySelector(".people-trigger");
    if (!menu || !trigger) return;
    const willOpen = menu.hidden;
    menu.hidden = !willOpen;
    trigger.setAttribute("aria-expanded", String(willOpen));
  }

  function normalizePeopleFilterSelection(changedInput = null) {
    if (changedInput?.value === "all" && changedInput.checked) {
      els.filterPeople.querySelectorAll("input[type='checkbox']").forEach((input) => {
        if (input.value !== "all") input.checked = false;
      });
      updatePeopleTrigger(els.filterPeople, "All people");
      return;
    }
    if (changedInput?.value !== "all" && changedInput?.checked) {
      const allInput = els.filterPeople.querySelector("input[value='all']");
      if (allInput) allInput.checked = false;
    }
    const checked = selectedCheckboxValues(els.filterPeople);
    if (!checked.length) {
      const allInput = els.filterPeople.querySelector("input[value='all']");
      if (allInput) allInput.checked = true;
    }
    updatePeopleTrigger(els.filterPeople, "All people");
  }

  function eventTagOptions() {
    const eventTags = events.flatMap((event) => splitList(event.tags));
    return [...new Set(eventTags)].sort((a, b) => a.localeCompare(b));
  }

  function updateEventTagOptions(selectedValue = "") {
    els.eventTags.value = String(selectedValue || "");
  }

  function isHiddenSourceColumn(area, column) {
    return Object.hasOwn(HIDDEN_SOURCE_COLUMNS, area) && HIDDEN_SOURCE_COLUMNS[area].has(column);
  }

  function isHiddenTopicRow(area, topic) {
    return (hiddenTopicRows[area] || []).includes(topic);
  }

  function visibleTopicColumns(area, columns) {
    return columns.filter((column) => !isHiddenTopicRow(area, column));
  }

  function visibleTimelineEvents(sourceEvents) {
    return sourceEvents.filter((event) => {
      const column = event.sourceColumn || "Manual entry";
      return !isHiddenSourceColumn(event.area, column) && !isHiddenTopicRow(event.area, column);
    });
  }

  function defaultSourceColumnOptions(area) {
    const sheetColumns = sourceTopics
      .filter(([a, c]) => (area === "all" || a === area) && !isHiddenSourceColumn(a, c))
      .map(([, c]) => c);
    const live = events
      .filter((e) => (area === "all" || belongs(e, area)) && !isHiddenSourceColumn(e.area, e.sourceColumn))
      .map((e) => e.sourceColumn || "Manual entry");
    const columns = [...new Set([...sheetColumns, ...live])];
    if (area === "Parent") {
      const orderedColumns = moveColumnAfter(columns, "物品", "庆功宴");
      return moveColumnToEnd(orderedColumns, "留美事项");
    }
    if (area === "Intellectual") return moveColumnBefore(columns, "人工智能", "读书");
    if (area === "Quality of Life") return moveColumnAfter(columns, "种植", "旅行");
    if (area !== "Career") return columns;

    const orderedColumns = moveColumnBefore(columns, "KPI", "总结");
    const careerWorkflowColumns = ["Skip Tracing", "Marketing"];
    const movedColumns = careerWorkflowColumns.filter((column) => orderedColumns.includes(column));
    if (!movedColumns.length || !orderedColumns.includes("Pull Prospects")) return orderedColumns;

    const remainingColumns = orderedColumns.filter((column) => !careerWorkflowColumns.includes(column));
    const pullProspectsIndex = remainingColumns.indexOf("Pull Prospects");
    return [
      ...remainingColumns.slice(0, pullProspectsIndex + 1),
      ...movedColumns,
      ...remainingColumns.slice(pullProspectsIndex + 1),
    ];
  }

  function applyTopicOrder(area, columns) {
    const savedOrder = cleanTopicOrderByArea(topicOrderByArea)[area] || [];
    if (!savedOrder.length) return columns;
    const available = new Set(columns);
    const movedColumns = savedOrder.filter((column) => available.has(column));
    return [...movedColumns, ...columns.filter((column) => !movedColumns.includes(column))];
  }

  function sourceColumnOptions(area) {
    if (area === "all") return defaultSourceColumnOptions(area);
    return visibleTopicColumns(area, applyTopicOrder(area, defaultSourceColumnOptions(area)));
  }

  function persistTopicOrder(area, topics) {
    const currentColumns = defaultSourceColumnOptions(area);
    const topicSet = new Set(topics);
    return saveField("topicOrderByArea", area, [
      ...topics,
      ...currentColumns.filter((topic) => !topicSet.has(topic)),
    ]);
  }

  async function moveTopicRow(area, topic, direction) {
    const columns = sourceColumnOptions(area);
    const current = columns.indexOf(topic),
      next = current + direction;
    if (current < 0 || next < 0 || next >= columns.length) return;
    [columns[current], columns[next]] = [columns[next], columns[current]];
    if (await persistTopicOrder(area, columns)) {
      rememberTimelineViewState();
      showToast("Row moved.");
    }
  }

  async function hideTopicRow(area, topic) {
    if (!area || !topic) return;
    const changed = [...new Set([...(hiddenTopicRows[area] || []), topic])];
    if (await saveField("hiddenTopicRows", area, changed)) {
      rememberTimelineViewState();
      showToast("Row hidden.");
    }
  }

  async function restoreTopicRow(area, topic) {
    const changed = (hiddenTopicRows[area] || []).filter((t) => t !== topic);
    if (await saveField("hiddenTopicRows", area, changed)) {
      rememberTimelineViewState();
      showToast("Row restored.");
    }
  }

  function moveColumnBefore(columns, columnToMove, targetColumn) {
    if (!columns.includes(columnToMove) || !columns.includes(targetColumn)) return columns;

    const reorderedColumns = columns.filter((column) => column !== columnToMove);
    const targetIndex = reorderedColumns.indexOf(targetColumn);
    return [...reorderedColumns.slice(0, targetIndex), columnToMove, ...reorderedColumns.slice(targetIndex)];
  }

  function moveColumnAfter(columns, columnToMove, targetColumn) {
    if (!columns.includes(columnToMove) || !columns.includes(targetColumn)) return columns;

    const reorderedColumns = columns.filter((column) => column !== columnToMove);
    const targetIndex = reorderedColumns.indexOf(targetColumn);
    return [
      ...reorderedColumns.slice(0, targetIndex + 1),
      columnToMove,
      ...reorderedColumns.slice(targetIndex + 1),
    ];
  }

  function moveColumnToEnd(columns, columnToMove) {
    if (!columns.includes(columnToMove)) return columns;

    return [...columns.filter((column) => column !== columnToMove), columnToMove];
  }

  function updateColumnOptions() {
    const currentValue = els.filterColumn.value || "all";
    const options = sourceColumnOptions(els.filterArea.value || "all");
    els.filterColumn.innerHTML = `<option value="all">All topics</option>${options.map((column) => `<option value="${escapeHtml(column)}">${escapeHtml(column)}</option>`).join("")}`;
    els.filterColumn.value = options.includes(currentValue) ? currentValue : "all";
  }

  function updateEventSourceColumnOptions(selectedValue = "") {
    const options = sourceColumnOptions(els.eventArea.value || AREAS[0]);
    const selected = selectedValue === "all" ? "" : selectedValue;
    els.eventSourceColumn.replaceChildren(
      new Option("No topic", ""),
      ...[...new Set([...options, selected])].filter(Boolean).map((t) => new Option(t, t)),
    );
    els.eventSourceColumn.value = selected;
  }

  function paintAreaSelect(select) {
    const art = artForArea(select.value);
    select.style.borderInlineStart = art ? `4px solid ${art[0]}` : "";
  }

  function displayOtherAreas(selected) {
    paintAreaSelect(els.eventArea);
    node("eventOtherAreas").replaceChildren(
      ...AREAS.filter((a) => a !== els.eventArea.value).map((area) => {
        const label = document.createElement("label"),
          check = document.createElement("input");
        check.type = "checkbox";
        check.value = area;
        check.checked = selected.includes(area);
        const art = artForArea(area);
        if (art) {
          check.style.accentColor = art[0];
          label.style.color = art[1];
        }
        label.append(check, area);
        return label;
      }),
    );
  }

  function peopleOptions() {
    const names = visibleTimelineEvents(events).flatMap((event) => {
      if (isHiddenSourceColumn(event.area, event.sourceColumn || "Manual entry")) return [];
      return peopleList(event.people);
    });

    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  }

  function updatePeopleOptions() {
    const options = peopleOptions();
    const selectedValues = resolvePeopleFilters(selectedCheckboxValues(els.filterPeople), options);
    renderPeopleCheckboxes(
      els.filterPeople,
      options,
      selectedValues.size ? [...selectedValues] : ["all"],
      "All people",
    );
    updatePeopleTrigger(els.filterPeople, "All people");
  }

  function currentFilters() {
    const customStart = isIsoDate(els.filterStartDate.value) ? els.filterStartDate.value : "";
    const customEnd = isIsoDate(els.filterEndDate.value) ? els.filterEndDate.value : "";
    return {
      area: els.filterArea.value,
      column: els.filterColumn.value,
      people: selectedCheckboxValues(els.filterPeople).filter((value) => value !== "all"),
      impact: els.filterImpact.value,
      time: els.filterTime.value,
      startDate: customStart,
      endDate: customEnd,
      hasCustomDateRange: Boolean(customStart || customEnd),
      pattern: els.filterPattern.value,
    };
  }

  function filteredEvents(filters) {
    return events
      .filter((event) => {
        const impact = Number(event.impact || 0);
        if (isHiddenSourceColumn(event.area, event.sourceColumn || "Manual entry")) return false;
        if (filters.people.length && !filters.people.some((person) => peopleList(event.people).includes(person)))
          return false;
        if (filters.pattern !== "all" && event.pattern !== filters.pattern) return false;
        if (filters.impact === "positive" && impact <= 0) return false;
        if (filters.impact === "negative" && impact >= 0) return false;
        if (filters.impact === "neutral" && impact !== 0) return false;
        if (filters.hasCustomDateRange && !dateRangeOverlaps(event, filters.startDate, filters.endDate))
          return false;
        if (
          filters.time !== "custom" &&
          filters.time !== "all" &&
          daysAgo(eventEndDate(event)) > Number(filters.time)
        )
          return false;
        return true;
      })
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }

  function uniqueId() {
    return `event-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  const FIELD_BULLET = "• ";

  function seedBulletField(field) {
    if (field.value.trim()) return;
    field.value = FIELD_BULLET;
    field.setSelectionRange(FIELD_BULLET.length, FIELD_BULLET.length);
  }

  function keepBulletCaret(field) {
    if (field.value !== FIELD_BULLET) return;
    if (field.selectionStart >= FIELD_BULLET.length && field.selectionEnd >= FIELD_BULLET.length) return;
    field.setSelectionRange(FIELD_BULLET.length, FIELD_BULLET.length);
  }

  function cleanBulletField(value) {
    const text = String(value || "");
    const hasContent = text.split(/\n/).some((line) => line.replace(/^\s*[•-]\s*/, "").trim());
    return hasContent ? text.trimEnd() : "";
  }

  function handleBulletFieldKeydown(field, event) {
    keepBulletCaret(field);
    if (event.key !== "Enter") return;
    event.preventDefault();
    const start = field.selectionStart;
    const end = field.selectionEnd;
    field.setRangeText(`\n${FIELD_BULLET}`, start, end, "end");
  }

  function fallbackEventTitle(date, area, sourceColumn) {
    return [date, area].filter(Boolean).join(" ") + (sourceColumn ? ` - ${sourceColumn}` : "");
  }

  function eventFromForm() {
    const date = els.eventDate.value;
    const endDate = els.eventEndDate.value;
    const area = els.eventArea.value;
    const sourceColumn = els.eventSourceColumn.value;
    const event = {
      id: els.eventId.value || uniqueId(),
      date,
      area,
      title: els.eventTitle.value.trim() || fallbackEventTitle(date, area, sourceColumn),
      notes: cleanBulletField(els.eventNotes.value),
      impact: Number(els.eventImpact.value),
      importance: Number(els.eventImportance.value),
      energy: els.eventEnergy.value,
      pattern: els.eventPattern.value,
      people: peopleEditor.value(),
      tags: els.eventTags.value.trim() || area.toLowerCase(),
      sourceColumn,
      lesson: cleanBulletField(els.eventLesson.value),
      action: els.eventAction.value.trim(),
    };
    event.endDate = endDate;
    event.areas = [area, ...selectedCheckboxValues(node("eventOtherAreas"))];
    event.bookmarked = node("eventBookmarked").checked;
    return event;
  }

  function fillForm(event) {
    document.getElementById("eventFormTitle").textContent = event.id ? "Edit event" : "New event";
    draft = event.id ? event : null;
    els.eventId.value = event.id || uniqueId();
    els.eventDate.value = event.date || today();
    els.eventEndDate.value = event.endDate || "";
    els.eventArea.value = event.area || AREAS[0];
    updateEventSourceColumnOptions(event.sourceColumn || "");
    els.eventTitle.value = event.title || "";
    els.eventImpact.value = String(event.impact ?? 0);
    els.eventImportance.value = String(event.importance || 3);
    els.eventEnergy.value = event.energy || "Neutral";
    els.eventPattern.value = event.pattern || "One-time";
    peopleEditor = window.JournalPeople.mount(els.eventPeople, {
      value: window.PeopleMerge.normalize(snapshot.data, event.people || ""),
      names: eventPeopleOptions(),
      aliases: snapshot.data.peopleAliases || [],
      label: "People involved",
    });
    updateEventTagOptions(event.tags || "");
    els.eventNotes.value = event.notes || "";
    seedBulletField(els.eventNotes);
    els.eventLesson.value = event.lesson || "";
    seedBulletField(els.eventLesson);
    els.eventAction.value = event.action || "";
    displayOtherAreas(event.areas || []);
    node("eventBookmarked").checked = !!event.bookmarked;
    draftInitial = eventFromForm();
  }

  function resetForm(shouldFocus = false) {
    fillForm({ date: today(), area: AREAS[0], impact: 0, importance: 3, energy: "Neutral", pattern: "One-time" });
    if (shouldFocus) els.eventTitle.focus();
  }

  function makeRecommendation(event, reason) {
    return {
      id: event.id,
      title: event.title,
      area: event.area,
      date: event.date,
      reason,
      score: Math.abs(weightedScore(event)) + Number(event.importance || 1),
    };
  }

  function topItems(items, limit = 3) {
    const seen = new Set();
    return items
      .sort((a, b) => b.score - a.score || String(b.date).localeCompare(String(a.date)))
      .filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      })
      .slice(0, limit);
  }

  function buildRecommendations(sourceEvents) {
    const doMore = [];
    const doLess = [];
    const watch = [];
    const next = [];

    sourceEvents.forEach((event) => {
      const impact = Number(event.impact || 0);
      const importance = Number(event.importance || 1);
      if (impact > 0 || event.energy === "Energizing" || event.pattern === "Repeat more") {
        doMore.push(makeRecommendation(event, `${event.area}: positive, energizing, or repeatable.`));
      }
      if (impact < 0 || event.energy === "Draining" || event.pattern === "Reduce") {
        doLess.push(makeRecommendation(event, `${event.area}: negative, draining, or marked reduce.`));
      }
      if (event.pattern === "Watch" || (importance >= 4 && impact <= 0)) {
        watch.push(makeRecommendation(event, `${event.area}: high importance or needs monitoring.`));
      }
      if (importance >= 3 && (event.action || event.pattern === "Watch" || impact < 0)) {
        next.push(
          makeRecommendation(event, event.action ? event.action : `Define a follow-up for ${event.title}.`),
        );
      }
    });

    return {
      doMore: topItems(doMore),
      doLess: topItems(doLess),
      watch: topItems(watch),
      next: topItems(next, 5),
    };
  }

  function renderRecommendationList(node, items, emptyText) {
    if (!items.length) {
      node.innerHTML = `<p class="empty-text">${emptyText}</p>`;
      return;
    }
    node.innerHTML = items
      .map(
        (item) => `
      <div class="guidance-item">
        <strong>${escapeHtml(item.title)}</strong>
        <span>${escapeHtml(item.reason)}</span>
        <span>Source: ${areaLabel(item.area)} on ${escapeHtml(formatEventDateRange(item))}</span>
      </div>
    `,
      )
      .join("");
  }

  function renderStats(sourceEvents) {
    els.totalEvents.textContent = sourceEvents.length;
    els.positiveEvents.textContent = sourceEvents.filter((event) => Number(event.impact || 0) > 0).length;
    els.watchEvents.textContent = sourceEvents.filter(
      (event) =>
        event.pattern === "Watch" || (Number(event.importance || 1) >= 4 && Number(event.impact || 0) <= 0),
    ).length;
    els.openActions.textContent = sourceEvents.filter(
      (event) => event.action || event.pattern === "Watch" || Number(event.impact || 0) < 0,
    ).length;
  }

  function updateFilterBar(filters) {
    const count = [
      filters.people.length,
      filters.impact !== "all",
      filters.time !== "all",
      filters.pattern !== "all",
    ].filter(Boolean).length;
    els.filterCount.hidden = !count;
    els.filterCount.textContent = String(count);
    document.querySelectorAll(".custom-date").forEach((field) => (field.hidden = filters.time !== "custom"));
  }

  function renderYears(areaEvents) {
    const known = allKnownYears();
    if (yearMode === "custom") {
      for (const bound of [els.yearFrom.value, els.yearTo.value]) {
        if (bound && !known.includes(bound)) known.push(bound);
      }
      known.sort(sortYearsNewestFirst);
    }
    const populated = areaYears(areaEvents);
    // Recent shows up to three calendar years ending at this area's most recent entry.
    // Explicit bounds stay put when changing topics, including when no entry matches.
    const latest = Number(populated[0]);
    const recent = populated.filter((year) => !latest || Number(year) >= latest - 2);
    const custom = yearMode === "custom";
    const from = custom ? els.yearFrom.value : yearMode === "all" ? known.at(-1) : recent.at(-1);
    const to = custom ? els.yearTo.value : yearMode === "all" ? known[0] : recent[0];
    const options = known.map((year) => `<option>${escapeHtml(year)}</option>`).join("");
    for (const select of [els.yearFrom, els.yearTo]) select.innerHTML = options;
    els.yearFrom.value = from || known.at(-1) || "";
    els.yearTo.value = to || known[0] || "";
    document.querySelectorAll("[data-years]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.years === yearMode));
    });
    const label = from === to ? from : `${from} – ${to}`;
    els.yearLabel.textContent = yearMode === "all" ? "All years" : label || "Recent years";
    if (custom) return known.filter((year) => year >= from && year <= to);
    return yearMode === "all" ? populated : recent;
  }

  function renderTopicManager() {
    const topics = sourceColumnOptions(selectedAreaTab);
    const hidden = hiddenTopicRows[selectedAreaTab] || [];
    els.manager.innerHTML =
      topics
        .map((topic, i) => {
          const name = escapeHtml(topic);
          return `<div class="manage-row"><span>${name}</span>
        <button type="button" data-move-topic="${name}" data-direction="-1" aria-label="Move ${name} up" ${i === 0 ? "disabled" : ""}>↑</button>
        <button type="button" data-move-topic="${name}" data-direction="1" aria-label="Move ${name} down" ${i === topics.length - 1 ? "disabled" : ""}>↓</button>
        <button type="button" data-hide-topic="${name}" aria-label="Hide ${name}">Hide</button>
      </div>`;
        })
        .join("") +
      hidden
        .map(
          (topic) => `<div class="manage-row"><span>${escapeHtml(topic)}</span>
        <button type="button" data-restore-topic="${escapeHtml(topic)}">Restore</button></div>`,
        )
        .join("");
  }

  function renderEvents(sourceEvents) {
    closeEntryMenu();
    const areas = AREAS.filter((area) =>
      events.some((event) => belongs(event, area) && !isHiddenSourceColumn(area, event.sourceColumn)),
    );
    if (!areas.includes(selectedAreaTab)) selectedAreaTab = areas[0] || "";
    const tabs = areas
      .map((area) => {
        const active = area === selectedAreaTab;
        const art = artForArea(area);
        const icon = art ? areaSymbol(art, 19) : '';
        return `<button type="button" class="area-tab${active ? " active" : ""}" style="--area-color:${art?.[0] || 'var(--accent)'};--area-ink:${art?.[1] || 'var(--text)'}" data-area-tab="${escapeHtml(area)}" aria-pressed="${active}">${icon}${escapeHtml(area)}</button>`;
      })
      .join("");
    if (els.areaTabs.innerHTML !== tabs) els.areaTabs.innerHTML = tabs;
    const available = visibleTimelineEvents(events.filter((event) => belongs(event, selectedAreaTab)));
    const topics = areaColumns(available, sourceColumnOptions(selectedAreaTab));
    if (!topics.includes(selectedAreaOption)) selectedAreaOption = "all";
    els.topic.innerHTML =
      '<option value="all">All topics</option>' +
      topics.map((topic) => `<option>${escapeHtml(topic)}</option>`).join("");
    els.topic.value = selectedAreaOption;
    renderTopicManager();
    const areaEvents = sourceEvents.filter((event) => belongs(event, selectedAreaTab));
    const scoped = areaEvents.filter(
      (event) => selectedAreaOption === "all" || (event.sourceColumn || "Manual entry") === selectedAreaOption,
    );
    const years = renderYears(scoped);
    const entries = scoped.filter((event) => years.includes(eventYearLabel(event)));
    const visibleTopics = areaColumns(entries, topics);
    els.timelineSummary.textContent = `${entries.length} event${entries.length === 1 ? "" : "s"}`;
    els.modeSwitch.querySelectorAll("button").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.mode === timelineMode));
    });
    if (!entries.length) {
      const message = !events.length
        ? "Add your first event to start the timeline."
        : !available.length
          ? "All topics are hidden. Restore one in Manage topics."
          : "No events match this selection. Try another topic, year range or filter.";
      els.eventList.innerHTML = `<p class="empty-text">${message}</p>`;
      return;
    }
    if (timelineMode === "compare") {
      els.eventList.innerHTML = renderLifeComparison(entries, visibleTopics, years, yearMode === "custom");
      return;
    }
    els.eventList.innerHTML = `
      <section class="sheet-section" aria-label="${escapeHtml(selectedAreaTab)} notes" style="--year-count:${years.length}">
        <div class="topic-header-scroll" data-topic-header-scroll>
          <div class="topic-header">
            <div class="topic-corner">Topic</div>
            ${years.map((year) => `<div class="year-label">${escapeHtml(year)}</div>`).join("")}
          </div>
        </div>
        <div class="topic-body-scroll" data-topic-body-scroll>
          ${visibleTopics
            .map(
              (topic) => `<div class="topic-row">
            <div class="topic-label">${escapeHtml(topic)}</div>
            ${renderTopicYearCards(entries, topic, years)}
          </div>`,
            )
            .join("")}
        </div>
      </section>`;
    syncTopicScrollers();
  }

  function lifeMeasurements(text) {
    // Keep recorded values verbatim. Never infer percentages or evaluate expressions.
    const amount =
      /^[+−-]?[$€£¥￥]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*(?:[%％]|kg|lb[s]?|km|mi|mins?|minutes?|hrs?|hours?|steps?|次|步|分钟|小时|分|天|公斤|斤|公里|万元|元))?(?:\s*[（(][^）)]+[）)])?$/iu;
    const result = [];
    let heading = "";
    for (const raw of String(text || "").split(/\r?\n/)) {
      const line = raw.trim().replace(/^(?:[•*]\s*|-\s+)/, "");
      // The imported sheets also use “睡眠平均分” followed by “• 89”, or “按时起床55%”.
      const pair =
        line.match(/^([^:：=]{1,60})[:：=](.+)$/u) ||
        line.match(/^(.{0,59}\p{L})\s*(\d+(?:\.\d+)?\s*[%％](?:\s*[（(][^）)]+[）)])?)$/u);
      const label = pair ? pair[1].trim() : heading;
      const value = pair ? pair[2].trim() : line;
      if (label.length <= 60 && /\p{L}/u.test(label) && !/[，。；！？,;!?]/.test(label) && amount.test(value)) {
        result.push([label, value]);
      }
      heading = !pair && raw.trim() === line ? line.replace(/[:：]$/, "").trim() : "";
    }
    return result;
  }

  function renderLifeComparison(areaEvents, topics, years, keepEmptyYears = true) {
    const groups = new Map(topics.map((topic) => [topic, new Map()]));
    const measured = new Set();
    for (const event of areaEvents) {
      const rows = groups.get(event.sourceColumn || "Manual entry");
      const year = eventYearLabel(event);
      if (!rows || !years.includes(year)) continue;
      for (const [label, value] of lifeMeasurements(event.notes || event.lesson)) {
        measured.add(year);
        if (!rows.has(label)) rows.set(label, new Map());
        const cells = rows.get(label);
        if (!cells.has(year)) cells.set(year, []);
        cells.get(year).push(value);
      }
    }

    if (!keepEmptyYears) years = years.filter((year) => measured.has(year));
    const yearHeaders = years.map((year) => `<th scope="col">${escapeHtml(year)}</th>`).join("");
    const bodies = [];
    for (const [topic, rows] of groups) {
      if (!rows.size) continue;
      const metrics = [];
      for (const [label, cells] of rows) {
        const values = years
          .map((year) => {
            const entries = cells.get(year);
            return entries ? `<td>${entries.map(escapeHtml).join("<br>")}</td>` : '<td class="no-value">—</td>';
          })
          .join("");
        metrics.push(`<tr><th scope="row">${escapeHtml(label)}</th>${values}</tr>`);
      }
      bodies.push(
        `<tbody><tr><th scope="col">${escapeHtml(topic)}</th>${yearHeaders}</tr>${metrics.join("")}</tbody>`,
      );
    }
    if (!bodies.length) {
      return '<p class="empty-text">No labeled measurements found in these notes. Add a line like “Sleep score: 89” to compare values across years.</p>';
    }
    return `<div class="comparison-scroll" tabindex="0" role="region" aria-label="Yearly measurements">
      <table class="comparison-table" style="--year-count:${years.length}" aria-label="Measurements by topic and year">${bodies.join("")}</table>
    </div>
    <p class="comparison-hint">Only labeled measurements are shown. A dash means no matching value was found. See Notes for the full entries.</p>`;
  }

  function syncTopicScrollers() {
    document.querySelectorAll(".sheet-section").forEach((section) => {
      const header = section.querySelector("[data-topic-header-scroll]");
      const body = section.querySelector("[data-topic-body-scroll]");
      if (!header || !body) return;
      const syncHeader = () => {
        header.scrollLeft = body.scrollLeft;
      };
      body.addEventListener("scroll", syncHeader, { passive: true });
      syncHeader();
    });
  }

  function areaYears(areaEvents) {
    return [...new Set(areaEvents.map((event) => eventYearLabel(event)))].sort(sortYearsNewestFirst);
  }

  function allKnownYears() {
    return areaYears(visibleTimelineEvents(events));
  }

  function eventYearLabel(event) {
    return String(event.date || "").slice(0, 4) || "No year";
  }

  function sortYearsNewestFirst(a, b) {
    if (a === "No year") return 1;
    if (b === "No year") return -1;
    return Number(b) - Number(a) || b.localeCompare(a);
  }

  function areaColumns(areaEvents, columnOrder) {
    const eventColumns = [...new Set(areaEvents.map((event) => event.sourceColumn || "Manual entry"))];
    const knownColumns = columnOrder.filter((column) => eventColumns.includes(column));
    const extraColumns = eventColumns
      .filter((column) => !columnOrder.includes(column))
      .sort((a, b) => a.localeCompare(b));
    return [...knownColumns, ...extraColumns];
  }

  function renderTopicYearCards(areaEvents, topic, years) {
    const byYear = new Map();
    areaEvents.forEach((event) => {
      const column = event.sourceColumn || "Manual entry";
      if (column !== topic) return;
      const year = eventYearLabel(event);
      if (!byYear.has(year)) byYear.set(year, []);
      byYear.get(year).push(event);
    });

    return years
      .map((year) => {
        const cellEvents = byYear.get(year) || [];
        return `
        <article class="category-card${cellEvents.length ? "" : " empty"}">
          <div class="category-title year-card-title">
            <span>${escapeHtml(year)}</span>
            ${cellEvents.length ? `<span class="category-count">${cellEvents.length}</span>` : ""}
          </div>
          ${cellEvents.map(renderSheetCellEvent).join("")}
        </article>
      `;
      })
      .join("");
  }

  const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

  function renderSheetCellEvent(event) {
    const people = eventEntryPeopleList(event.people);
    const content = event.notes || "";
    const reflection = /^Imported from Google Sheet tab /.test(event.lesson) ? "" : event.lesson;
    const action = event.action === GENERIC_NEXT_ACTION ? "" : event.action;
    const date = formatEventDateRange(event);
    const day = new Date(event.date + "T00:00:00");
    const label = isYearly(event)
      ? "Yearly note"
      : date === event.date && Number.isFinite(day.getTime())
        ? shortDate.format(day)
        : date;
    return `
      <div class="cell-entry">
        <div class="cell-heading">
          <span class="cell-date" title="${escapeHtml(date)}">${event.bookmarked ? "★ " : ""}${escapeHtml(label)}</span>
          <button class="entry-more" type="button" data-entry="${escapeHtml(event.id)}" aria-controls="entryMenu" aria-expanded="false" aria-label="Actions for ${escapeHtml(event.title)} on ${escapeHtml(date)}">•••</button>
        </div>
        ${event.title && (!isImportedEventId(event.id) || event.title !== event.date.slice(0, 4) + " " + event.area + " - " + event.sourceColumn) ? `<strong>${escapeHtml(event.title)}</strong>` : ""}
        ${content ? `<div class="cell-content">${formatCellContent(content)}</div>` : ""}
        ${people.length ? `<div class="cell-meta">${escapeHtml(people.join(", "))}</div>` : ""}
        ${reflection ? `<div class="cell-meta"><strong>Reflection</strong> ${escapeHtml(reflection)}</div>` : ""}
        ${action ? `<div class="cell-meta"><strong>Next</strong> ${escapeHtml(action)}</div>` : ""}
      </div>
    `;
  }

  function formatCellContent(value) {
    const lines = String(value || "").split(/\r?\n/);
    const bullet = /^\s*[•-]\s+/;
    const chunks = [];
    // Imported notes often put one value on a bullet below its label.
    // Keep longer lists grouped, and leave the underlying event text intact.
    for (let i = 0; i < lines.length; ) {
      const heading = bullet.test(lines[i]) ? "" : lines[i++].trim();
      const items = [];
      while (i < lines.length && bullet.test(lines[i])) {
        items.push(lines[i++].replace(bullet, ""));
      }
      if (items.length === 1 && heading.length <= 24) {
        const prefix = heading ? `<span class="note-heading">${escapeHtml(heading)}</span>` : "";
        const text = items[0];
        const value = /^\d+(?:\.\d+)?[%％]?$/.test(text)
          ? `<strong>${escapeHtml(text)}</strong>`
          : escapeHtml(text);
        chunks.push(`<div>${prefix}${value}</div>`);
      } else {
        if (heading) chunks.push(`<div>${escapeHtml(heading)}</div>`);
        if (items.length)
          chunks.push(
            `<ul class="note-list">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`,
          );
      }
    }
    return chunks.join("");
  }

  function renderRankings(sourceEvents) {
    const areaScores = new Map();
    const tagCounts = new Map();
    const peopleCounts = new Map();

    sourceEvents.forEach((event) => {
      for (const area of new Set([event.area, ...(Array.isArray(event.areas) ? event.areas : [])])) {
        areaScores.set(area, (areaScores.get(area) || 0) + weightedScore(event));
      }
      splitList(event.tags).forEach((tag) => {
        const key = tag.toLowerCase();
        tagCounts.set(key, (tagCounts.get(key) || 0) + 1);
      });
      peopleList(event.people).forEach((person) => {
        peopleCounts.set(person, (peopleCounts.get(person) || 0) + 1);
      });
    });

    const areaRows = [...areaScores.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
    const maxArea = Math.max(1, ...areaRows.map((row) => Math.abs(row[1])));

    els.areaSignals.innerHTML = areaRows.length
      ? areaRows
          .map(
            ([area, score]) => `
      <div class="rank-row">
        <div>
          <div class="rank-name">${areaLabel(area)}</div>
          <div class="rank-bar"><div class="rank-fill" style="width:${Math.round((Math.abs(score) / maxArea) * 100)}%;background:${score < 0 ? "var(--bad)" : "var(--good)"}"></div></div>
        </div>
        <div class="rank-score">${score > 0 ? "+" : ""}${score}</div>
      </div>
    `,
          )
          .join("")
      : `<p class="empty-text">No area signals yet.</p>`;

    const tagRows = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    const maxTag = Math.max(1, ...tagRows.map((row) => row[1]));

    els.tagSignals.innerHTML = tagRows.length
      ? tagRows
          .map(
            ([tag, count]) => `
      <div class="rank-row">
        <div>
          <div class="rank-name">${escapeHtml(tag)}</div>
          <div class="rank-bar"><div class="rank-fill" style="width:${Math.round((count / maxTag) * 100)}%;"></div></div>
        </div>
        <div class="rank-score">${count}</div>
      </div>
    `,
          )
          .join("")
      : `<p class="empty-text">No repeated life areas yet.</p>`;

    const peopleRows = [...peopleCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8);
    const maxPeople = Math.max(1, ...peopleRows.map((row) => row[1]));

    els.peopleSignals.innerHTML = peopleRows.length
      ? peopleRows
          .map(
            ([person, count]) => `
      <div class="rank-row">
        <div>
          <div class="rank-name">${escapeHtml(person)}</div>
          <div class="rank-bar"><div class="rank-fill" style="width:${Math.round((count / maxPeople) * 100)}%;background:var(--warn)"></div></div>
        </div>
        <div class="rank-score">${count}</div>
      </div>
    `,
          )
          .join("")
      : `<p class="empty-text">No people found in visible events yet.</p>`;
  }

  function render() {
    paintAreaSelect(els.filterArea);
    const filters = currentFilters();
    updateFilterBar(filters);
    const timelineEvents = visibleTimelineEvents(filteredEvents(filters));
    const { area, column } = filters;
    const sourceEvents = timelineEvents.filter(
      (event) =>
        (area === "all" || belongs(event, area)) &&
        (column === "all" || (event.sourceColumn || "Manual entry") === column),
    );
    const recommendations = buildRecommendations(sourceEvents);
    renderStats(sourceEvents);
    renderRecommendationList(
      els.doMoreList,
      recommendations.doMore,
      "Add positive or repeatable events to see what to do more.",
    );
    renderRecommendationList(
      els.doLessList,
      recommendations.doLess,
      "Add draining or negative events to see what to reduce.",
    );
    renderRecommendationList(els.watchList, recommendations.watch, "High-importance risks will appear here.");
    renderRecommendationList(els.nextActionList, recommendations.next, "Important follow-ups will appear here.");
    renderEvents(timelineEvents);
    renderRankings(sourceEvents);
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    window.setTimeout(() => els.toast.classList.remove("show"), 2600);
  }

  function previousSitePage() {
    if (!document.referrer) return "";
    try {
      const previousUrl = new URL(document.referrer);
      const currentUrl = new URL(window.location.href);
      if (previousUrl.origin !== currentUrl.origin) return "";
      if (previousUrl.pathname === currentUrl.pathname && previousUrl.search === currentUrl.search) return "";
      return previousUrl.href;
    } catch (error) {
      return "";
    }
  }

  async function returnAfterEventSave() {
    if (returnViewState) {
      restoreReturnViewState(returnViewState);
      returnViewState = null;
      return;
    }
    const returnUrl = previousSitePage();
    if (returnUrl) {
      window.location.assign(returnUrl);
      return;
    }
    clearToolbarSelection();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function captureReturnViewState() {
    return {
      selectedAreaTab,
      selectedAreaOption,
      timelineMode,
      yearMode,
      yearFrom: els.yearFrom.value,
      yearTo: els.yearTo.value,
      filtersOpen: !els.filters.hidden,
      scrollLeft: els.eventList.querySelector(".topic-body-scroll, .comparison-scroll")?.scrollLeft || 0,
      scrollY: window.scrollY,
      filters: {
        area: els.filterArea.value,
        column: els.filterColumn.value,
        people: selectedCheckboxValues(els.filterPeople),
        impact: els.filterImpact.value,
        time: els.filterTime.value,
        startDate: els.filterStartDate.value,
        endDate: els.filterEndDate.value,
        pattern: els.filterPattern.value,
      },
    };
  }

  function isTimelineViewActive() {
    return !els.timelinePanel.hidden && els.eventWorkspace.hidden;
  }

  function rememberTimelineViewState() {
    if (!isTimelineViewActive()) return;
    lastTimelineViewState = captureReturnViewState();
  }

  function queueTimelineViewStateRemember() {
    if (timelineViewStateTimer) window.clearTimeout(timelineViewStateTimer);
    timelineViewStateTimer = window.setTimeout(() => {
      timelineViewStateTimer = null;
      rememberTimelineViewState();
    }, 120);
  }

  function resolvePeopleFilters(values, options) {
    const available = new Set(options);
    const selected = new Set();
    for (const value of values || []) {
      if (value === "all") continue;
      if (available.has(value)) selected.add(value);
      else if (mergedPeople.has(value)) selected.add(mergedPeople.get(value));
      else {
        // A filter captured before the merge can still contain a legacy
        // display label such as the pinyin spelling.
        for (const [original, chosen] of mergedPeople) {
          if (directoryDisplayName(PERSON_ALIASES[original] || original) === value) selected.add(chosen);
        }
      }
    }
    return new Set([...selected].filter((name) => available.has(name)));
  }

  function restoreFilterPeopleSelection(selectedValues) {
    const boxes = [...els.filterPeople.querySelectorAll("input[type='checkbox']")];
    const selected = resolvePeopleFilters(selectedValues, boxes.map((input) => input.value));
    boxes.forEach((input) => {
      input.checked = selected.has(input.value);
    });
    normalizePeopleFilterSelection();
  }

  function restoreScrollPosition(top) {
    const targetTop = top || 0;
    window.scrollTo({ top: targetTop, behavior: "auto" });
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetTop, behavior: "auto" });
      window.setTimeout(() => window.scrollTo({ top: targetTop, behavior: "auto" }), 120);
    });
  }

  function restoreReturnViewState(state) {
    clearToolbarSelection();
    const filters = state.filters || {};
    els.filterArea.value = filters.area || "all";
    updateColumnOptions();
    els.filterColumn.value = filters.column || "all";
    if (!els.filterColumn.value) els.filterColumn.value = "all";
    updatePeopleOptions();
    restoreFilterPeopleSelection(filters.people);
    els.filterImpact.value = filters.impact || "all";
    els.filterTime.value = filters.time || "all";
    els.filterStartDate.value = filters.startDate || "";
    els.filterEndDate.value = filters.endDate || "";
    els.filterPattern.value = filters.pattern || "all";
    selectedAreaTab = state.selectedAreaTab || "";
    selectedAreaOption = state.selectedAreaOption || "all";
    timelineMode = state.timelineMode;
    yearMode = state.yearMode;
    els.yearFrom.value = state.yearFrom;
    els.yearTo.value = state.yearTo;
    setFiltersOpen(state.filtersOpen);
    render();
    const scroller = els.eventList.querySelector(".topic-body-scroll, .comparison-scroll");
    if (scroller) scroller.scrollLeft = state.scrollLeft;
    restoreScrollPosition(state.scrollY);
    rememberTimelineViewState();
  }

  function showView(view) {
    const timeline = view === "timeline";
    const editor = view === "edit";
    const insights = !timeline && !editor;
    els.eventWorkspace.hidden = !editor;
    els.timelinePanel.hidden = !timeline;
    els.insightsPanel.hidden = els.statsRow.hidden = !insights;
    els.tools.hidden = editor;
    if (editor) setFiltersOpen(false);
    els.areaTabs.hidden = els.modeSwitch.hidden = els.timelineSummary.hidden = !timeline;
    document.getElementById("timelineTools").hidden = !timeline;
    document.getElementById("insightTools").hidden = !insights;
    els.manager.closest("details").hidden = !timeline;
    document.getElementById("insightsTitle").textContent = view === "area" ? "Area signals" : "Insights";
    [els.timelineTab, ...els.insightTabs].forEach((tab) => {
      const active = (tab.dataset.insightTab || "timeline") === view;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-pressed", String(active));
    });
    els.insightPanes.forEach((pane) => pane.classList.toggle("active", pane.id === view + "Pane"));
  }

  function clearToolbarSelection() {
    showView("timeline");
    rememberTimelineViewState();
  }

  function activateInsightTab(tabName) {
    rememberTimelineViewState();
    showView(tabName);
  }

  function activateNewEventTab() {
    showView("edit");
  }

  function editEvent(id) {
    const event = events.find((item) => item.id === id);
    if (!event) return;
    returnViewState = isTimelineViewActive()
      ? captureReturnViewState()
      : lastTimelineViewState || captureReturnViewState();
    fillForm(event);
    activateNewEventTab();
    els.eventFormPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    els.eventTitle.focus();
  }

  async function deleteEvent(id) {
    const event = events.find((item) => item.id === id);
    if (
      !event ||
      !window.confirm(`Archive "${event.title || event.date}" on all devices? Restore it from the sync menu.`)
    )
      return;
    if (await saveEvent(event, { archived: true })) showToast("Event archived.");
  }

  els.eventForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!peopleEditor.validate()) return;
    const next = eventFromForm();
    if (next.endDate && next.endDate < next.date) {
      showToast("End date must be on or after the start date.");
      els.eventEndDate.focus();
      return;
    }
    if (!next.area || !next.date || (!els.eventTitle.value.trim() && !next.notes)) {
      showToast("Enter a title or a note.");
      return;
    }
    // Compare against the normalized form as first shown. A title edit must
    // never trim a legacy note, remap an alias or fill absent scoring fields.
    const fields = Object.fromEntries(
      Object.entries(next).filter(([k, v]) => k !== "id" && !same(v, draftInitial[k])),
    );
    if (draft && fields.date && isImportedEventId(draft.id)) fields.exactDate = true;
    const saved = draft ? await saveEvent(draft, fields) : await commit({ create: next });
    if (!saved) return;
    showToast("Event synced.");
    resetForm();
    render();
    await returnAfterEventSave();
  });

  els.cancelEditBtn.addEventListener("click", () => {
    resetForm();
    if (returnViewState) restoreReturnViewState(returnViewState);
    else clearToolbarSelection();
    returnViewState = null;
  });
  els.timelineTab.addEventListener("click", clearToolbarSelection);
  els.newEventBtn.addEventListener("click", () => {
    returnViewState = isTimelineViewActive()
      ? captureReturnViewState()
      : lastTimelineViewState || captureReturnViewState();
    activateNewEventTab();
    resetForm(true);
    els.eventArea.value = selectedAreaTab || AREAS[0];
    updateEventSourceColumnOptions(selectedAreaOption);
    displayOtherAreas([]);
    draftInitial = eventFromForm();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  els.eventArea.addEventListener("change", () => {
    displayOtherAreas(selectedCheckboxValues(node("eventOtherAreas")));
    updateEventSourceColumnOptions();
  });

  [els.eventNotes, els.eventLesson].forEach((field) => {
    field.addEventListener("focus", () => seedBulletField(field));
    field.addEventListener("mouseup", () => window.requestAnimationFrame(() => keepBulletCaret(field)));
    field.addEventListener("keydown", (event) => handleBulletFieldKeydown(field, event));
  });

  els.filterArea.addEventListener("change", () => {
    updateColumnOptions();
    updatePeopleOptions();
    render();
    rememberTimelineViewState();
  });

  els.filterPeople.addEventListener("change", (event) => {
    normalizePeopleFilterSelection(event.target);
    render();
    rememberTimelineViewState();
  });

  els.filterPeople.addEventListener("click", (event) => {
    if (event.target.closest(".people-trigger")) togglePeopleMenu(els.filterPeople);
  });

  document.addEventListener("click", (event) => {
    if (event.target.closest(".people-multiselect")) return;
    closePeopleMenu(els.filterPeople);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closePeopleMenu(els.filterPeople);
  });

  function setFiltersOpen(open) {
    els.filters.hidden = !open;
    els.filterToggle.setAttribute("aria-expanded", String(open));
    if (!open) closePeopleMenu(els.filterPeople);
  }

  function refreshTimeline() {
    render();
    if (els.tools.getBoundingClientRect().top <= 0)
      window.scrollTo(0, document.querySelector(".topbar").offsetHeight);
    rememberTimelineViewState();
  }

  els.filterToggle.addEventListener("click", () => {
    setFiltersOpen(els.filters.hidden);
    if (!els.filters.hidden && els.filters.getBoundingClientRect().top < els.tools.offsetHeight) {
      window.scrollTo(0, document.querySelector(".topbar").offsetHeight);
    }
  });

  document.getElementById("clearFilters").addEventListener("click", () => {
    for (const field of [els.filterImpact, els.filterTime, els.filterPattern]) field.value = "all";
    els.filterStartDate.value = els.filterEndDate.value = "";
    restoreFilterPeopleSelection(["all"]);
    refreshTimeline();
  });

  [
    els.filterColumn,
    els.filterImpact,
    els.filterTime,
    els.filterStartDate,
    els.filterEndDate,
    els.filterPattern,
  ].forEach((node) => {
    node.addEventListener("change", () => {
      if (node === els.filterTime) {
        els.filterStartDate.value = els.filterEndDate.value = "";
        yearMode = node.value === "all" ? "recent" : "all";
      }
      refreshTimeline();
    });
  });

  els.insightTabs.forEach((tab) => {
    tab.addEventListener("click", () => activateInsightTab(tab.dataset.insightTab));
  });

  els.areaTabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-area-tab]");
    if (!button) return;
    selectedAreaTab = button.dataset.areaTab;
    selectedAreaOption = "all";
    refreshTimeline();
    const active = els.areaTabs.querySelector(".active");
    active.focus({ preventScroll: true });
    active.scrollIntoView({ block: "nearest", inline: "nearest" });
  });

  els.topic.addEventListener("change", () => {
    selectedAreaOption = els.topic.value;
    refreshTimeline();
  });
  els.modeSwitch.addEventListener("click", (event) => {
    const button = event.target.closest("[data-mode]");
    if (!button) return;
    timelineMode = button.dataset.mode;
    refreshTimeline();
  });
  document.querySelectorAll("[data-years]").forEach((button) => {
    button.addEventListener("click", () => {
      yearMode = button.dataset.years;
      button.closest("details").open = false;
      refreshTimeline();
    });
  });
  [els.yearFrom, els.yearTo].forEach((select) => {
    select.addEventListener("change", () => {
      yearMode = "custom";
      if (els.yearFrom.value > els.yearTo.value) {
        if (select === els.yearFrom) els.yearTo.value = select.value;
        else els.yearFrom.value = select.value;
      }
      refreshTimeline();
    });
  });

  els.manager.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { moveTopic, direction, hideTopic, restoreTopic } = button.dataset;
    if (moveTopic) moveTopicRow(selectedAreaTab, moveTopic, Number(direction));
    if (hideTopic) hideTopicRow(selectedAreaTab, hideTopic);
    if (restoreTopic) restoreTopicRow(selectedAreaTab, restoreTopic);
  });

  let menuTrigger = null;
  function closeEntryMenu(restoreFocus = false) {
    if (!menuTrigger) return;
    menuTrigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) menuTrigger.focus({ preventScroll: true });
    els.entryMenu.hidden = true;
    menuTrigger = null;
  }

  els.eventList.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-entry]");
    if (!trigger) return;
    if (menuTrigger === trigger) return closeEntryMenu();
    closeEntryMenu();
    menuTrigger = trigger;
    trigger.setAttribute("aria-expanded", "true");
    const rect = trigger.getBoundingClientRect();
    const menu = els.entryMenu;
    menu.hidden = false;
    menu.style.left = Math.max(8, rect.right - menu.offsetWidth) + "px";
    menu.style.top =
      (rect.bottom + menu.offsetHeight + 8 > window.innerHeight ? rect.top - menu.offsetHeight : rect.bottom) +
      "px";
    menu.querySelector("button").focus({ preventScroll: true });
  });
  els.entryMenu.addEventListener("click", (event) => {
    if (!menuTrigger || !event.target.closest("button")) return;
    const id = menuTrigger.dataset.entry;
    closeEntryMenu(true);
    if (event.target.hasAttribute("data-edit")) editEvent(id);
    if (event.target.hasAttribute("data-delete")) deleteEvent(id);
  });
  document.addEventListener(
    "click",
    (event) => {
      if (!event.target.closest("#entryMenu, [data-entry]")) closeEntryMenu();
      document.querySelectorAll(".picker[open]").forEach((picker) => {
        if (!picker.contains(event.target)) picker.open = false;
      });
    },
    true,
  );
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closeEntryMenu(true);
    document.querySelectorAll(".picker[open]").forEach((picker) => {
      picker.open = false;
      picker.querySelector("summary").focus();
    });
  });
  document.addEventListener("scroll", () => closeEntryMenu(), true);
  window.addEventListener("resize", () => closeEntryMenu());
  new ResizeObserver(() => {
    document.documentElement.style.setProperty("--tools-height", els.tools.offsetHeight + "px");
  }).observe(els.tools);

  window.addEventListener("scroll", queueTimelineViewStateRemember, { passive: true });
  refresh();
})();
