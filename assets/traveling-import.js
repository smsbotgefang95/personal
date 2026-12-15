// Applying a feed replaces the rendered itinerary. Let the editor finish first.
function travelHasDrafts() {
  if (document.getElementById?.("editPlaceDialog")?.open || visitTimeDialog.open || noteDrafts.size || document.activeElement === placeNote) return true;
  for (const field of dayList.querySelectorAll(".day-note textarea")) {
    const original = saved[field.closest(".day-card").id]?.note ?? "";
    if (field.value !== original.replace(/\r\n?/g, "\n")) return true;
  }
  for (const field of document.querySelectorAll(".add-place-form input, .route-location-form input")) {
    if (field.closest("#placeCard[hidden]")) continue;
    if (field.value !== field.defaultValue) return true;
  }
  return [...dayList.querySelectorAll(".add-place-form select")].some(field => field.selectedIndex > 0);
}

// Check a staged edit against the *whole* snapshot before touching storage.
// Only editable fields are copied. The website supplies all planned places,
// photos, links, lodging details and original route metadata.
function importTravelSnapshot(trip) {
  if (travelHasDrafts()) throw new Error("Finish editing the itinerary before syncing.");
  function requireCompatible(ok) {
    if (!ok) throw new Error("This itinerary does not match the website’s travel plan.");
  }
  requireCompatible(Array.isArray(trip?.days) && trip.days.length === tripDays.length);

  const previous = saved;
  const previousVisits = new Map(visitsByTimeKey);
  const previousRoutes = new Map(routePreferences);
  const previousTimes = new Map();
  const placeNotes = new Map();
  const writes = new Map();
  const undo = [];
  const openDays = [...dayList.querySelectorAll(".day-card[open]")].map(card => card.id);
  let rendering = false;

  function copyText(target, field, value) {
    requireCompatible(value == null || typeof value === "string");
    if (value == null) delete target[field];
    else target[field] = value;
  }

  function applyDay(day, remote) {
    requireCompatible(remote?.date === day.isoDate && Array.isArray(remote.visits));
    const edit = {...previous[day.id]};
    copyText(edit, "note", remote.note);
    copyText(edit, "subheading", remote.subheading);
    const planned = new Map(day.timeline.map(stop => [stop.planKey, stop]));
    const order = [], places = [];
    for (const visit of remote.visits) {
      requireCompatible(typeof visit?.id === "string" && visit.id.startsWith(day.id + ":"));
      const key = visit.id.slice(day.id.length + 1);
      order.push(key);
      if (planned.delete(key)) continue;
      requireCompatible(/^added:[a-zA-Z0-9._!~*'()%-]+$/.test(key) &&
        (visit.kind === "sight" || placeTypes.has(visit.kind)) &&
        typeof visit.en === "string" && visit.en.trim() && typeof visit.zh === "string" && visit.zh.trim());
      places.push({id:key.slice(6), en:visit.en, zh:visit.zh, placeType:visit.kind, useVisitID:true});
    }
    requireCompatible(!planned.size && new Set(order).size === order.length);
    if (places.length) edit.places = places;
    else delete edit.places;
    if (day.timeline.every((stop, i) => stop.planKey === order[i])) delete edit.order;
    else edit.order = order;
    if (Object.keys(edit).length) saved[day.id] = edit;
    else delete saved[day.id];
    const stops = itineraryStops(day).map(entry => entry.stop);
    registerVisitTimes(day, stops);
    stops.forEach((stop, i) => {
      const visit = remote.visits[i];
      const record = visitTimes.get(stop);
      const overrides = {};
      for (const field of timeFields) {
        const value = visit[field] ?? null;
        if (value === (stop.time?.[field] ?? null)) continue;
        requireCompatible(value === null || (typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)));
        overrides[field] = value;
      }
      if (visit.arrive && visit.depart && visit.arrive !== "TBD" && visit.depart !== "TBD") {
        requireCompatible(visit.arrive.replace(/^≈/, "") < visit.depart.replace(/^≈/, ""));
      }
      previousTimes.set(record, record.overrides);
      record.overrides = overrides;
      if (Object.keys(overrides).length) writes.set(record.key, JSON.stringify(overrides));

      const photo = stop.point && sightDetails[stop.labelEn || stop.en]?.photo;
      if (photo) {
        const key = stateKey + ".place-note." + photo;
        requireCompatible(visit.placeNote == null || typeof visit.placeNote === "string");
        placeNotes.set(key, visit.placeNote);
        writes.set(key, visit.placeNote ?? null);
      }
      if (!stop.point && !stop.routeStay?.point && visit.coordinate) {
        const point = [visit.coordinate.latitude, visit.coordinate.longitude];
        requireCompatible(validPoint(point));
        routePreferences.set(locationKey(stop), point);
      }
      if (!i) return;
      const from = stops[i - 1];
      const original = isPlannedLeg(from, stop);
      if (original && !visit.inboundMode && stop.time?.mode?.label) {
        // Moving a pair back together in a later edit does not restore a
        // deleted leg on the phone. Leave its directions open for planning.
        routePreferences.set(routeModeKey(from, stop), "unplanned");
      } else if (visit.inboundMode && (!original || stop.time?.mode?.label !== visit.inboundMode ||
          (stop.time?.duration ?? null) !== (visit.duration ?? null))) {
        const mode = Object.keys(routeModes).find(id => routeModes[id].label === visit.inboundMode);
        requireCompatible(mode && modeChoices(from, stop).has(mode));
        routePreferences.set(routeModeKey(from, stop), mode);
      }
    });
  }

  function store(key, value) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  }
  function redraw() {
    renderDays();
    for (const card of dayList.children) card.open = openDays.includes(card.id);
    closePlaceCard();
    refreshMapItinerary();
  }
  try {
    saved = {...previous};
    copyText(saved, "lodgingNote", trip.lodgingNote);
    for (const [key, {day, stop}] of previousVisits) {
      if (!day.timeline.includes(stop)) visitsByTimeKey.delete(key);
    }
    // Invalidate old time, location and pair choices, including now-hidden
    // overrides. Leave routing results, publisher credentials and other trips alone.
    routePreferences.clear();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(stateKey + ".visit-time.")) writes.set(key, null);
      if (key.startsWith(routePrefix + "mode.") || key.startsWith(routePrefix + "location.")) {
        routePreferences.set(key.slice(routePrefix.length), null);
      }
    }
    tripDays.forEach((day, i) => applyDay(day, trip.days[i]));
    requireCompatible(canonicalTravelSnapshot(buildTravelSnapshot({placeNotes})) === canonicalTravelSnapshot(trip));

    writes.set(stateKey, JSON.stringify(saved));
    for (const [key, value] of routePreferences) {
      writes.set(routePrefix + key, value === null ? null : JSON.stringify(value));
    }
    // Try shrinking writes before growing ones, then delete stale keys.
    // This avoids deleting anything if storage has become read-only.
    const changes = [];
    for (const [key, value] of writes) {
      const old = localStorage.getItem(key);
      if (old !== value) changes.push({key, value, old, growth:value === null ? Infinity : value.length - (old?.length || 0)});
    }
    for (const {key, value, old} of changes.sort((a, b) => a.growth - b.growth)) {
      store(key, value);
      undo.push([key, old]);
    }
    routePreferences.clear();
    rendering = true;
    redraw();
    return true;
  } catch (error) {
    saved = previous;
    for (const [record, overrides] of previousTimes) record.overrides = overrides;
    visitsByTimeKey.clear();
    for (const [key, visit] of previousVisits) visitsByTimeKey.set(key, visit);
    routePreferences.clear();
    for (const [key, value] of previousRoutes) routePreferences.set(key, value);
    for (const [key, value] of undo.reverse()) store(key, value);
    if (rendering) redraw();
    throw error;
  }
}

// Reuse the same identity-based import for edits to a place added on either
// device. Renaming a place must preserve its time and location after a reload.
function editAddedPlace(day, stopKey) {
  if (travelHasDrafts()) return showToast("Finish your other edit first.");
  const dialog = document.getElementById("editPlaceDialog");
  const form = document.getElementById("editPlaceForm");
  const status = document.getElementById("placeEditStatus");
  const {english, kind, lat, lon} = form.elements;
  const trip = buildTravelSnapshot();
  const visits = trip.days.find(d => d.date === day.isoDate).visits;
  const index = visits.findIndex(visit => visit.id === day.id + ":" + stopKey);
  if (index < 0 || !stopKey.startsWith("added:")) return;
  const visit = visits[index];
  if (kind.length === 1) {
    for (const [id, type] of placeTypes) kind.add(new Option(type.label, id));
  }
  english.value = visit.en;
  kind.value = visit.kind;
  lat.value = visit.coordinate?.latitude ?? "";
  lon.value = visit.coordinate?.longitude ?? "";
  status.textContent = "";
  document.getElementById("cancelPlaceEdit").onclick = () => dialog.close();
  document.getElementById("removePlace").onclick = () => {
    if (confirm("Remove this place from the itinerary?")) commit(true);
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (!english.value.trim()) {
      status.textContent = "Enter a place name.";
      return;
    }
    if (Boolean(lat.value) !== Boolean(lon.value)) {
      status.textContent = "Enter both coordinates or leave both blank.";
      return;
    }
    // Version 1 sync requires both fields, even for single-name places.
    if (visit.en !== english.value.trim()) visit.zh = english.value.trim();
    visit.en = english.value.trim();
    visit.kind = kind.value;
    visit.coordinate = lat.value ? {latitude:Number(lat.value), longitude:Number(lon.value)} : undefined;
    commit(false);
  };
  function commit(remove) {
    if (remove) {
      visits.splice(index, 1);
      if (index) visits[index-1].after = [];
      if (visits[index]) {
        visits[index].before = [];
        delete visits[index].duration;
        delete visits[index].inboundMode;
      }
    }
    dialog.close();
    try {
      importTravelSnapshot(trip);
      document.dispatchEvent(new Event("travel:edited"));
      showToast(remove ? "Place removed." : "Place saved.");
    } catch { showToast("Couldn’t save the place. Your previous plan is unchanged."); }
  }
  dialog.showModal();
}
