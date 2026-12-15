const areaPicker = document.getElementById("mapArea");
const transportToggle = document.getElementById("transportToggle");
const mapPanel = document.querySelector(".map-column");
const mapHome = mapPanel.parentElement;
const mapDialog = document.getElementById("fullMapDialog");
const headerMapButton = document.getElementById("toggleMapButton");
let expandButton, mapOpener, expansion;
const legend = document.getElementById("dayLegend");
const mapStays = document.getElementById("mapStays");
const mapTransport = document.getElementById("mapTransport");
const areas = new Map(Array.from(areaPicker.options, option => [option.value, option.text]));
let travelMap, pins, routes, leaders;
let visits = [], sights = [];
function refreshMapItinerary() {
  visits = tripDays.flatMap((day, i) => {
    const rows = [];
    let nextNumber = 1;
    for (const {stop} of itineraryStops(day)) {
      for (const place of [...(stop.mapBefore || []), stop, ...(stop.mapAfter || [])]) {
        const point = place.planKey ? place.point || place.routeStay?.point : routePoint(place);
        if (!point) continue;
        const departure = !rows.length && place.routeStay && place.transfer;
        rows.push({
          day, stop:place, point, region:place.region || (place.routeStay ? "stay" : undefined),
          color:dayColors[i], number:departure ? 0 : nextNumber++,
          en:place.labelEn || place.en, zh:place.labelZh || place.zh
        });
      }
    }
    return rows;
  });
  sights = visits.filter(v => areas.has(v.region));
  if (travelMap) showMap(displayMode);
}
refreshMapItinerary();
window.addEventListener("itinerary:reordered", refreshMapItinerary);
const placeCard = document.getElementById("placeCard");
const placeNote = document.getElementById("placeNote");
const noteStatus = document.getElementById("placeNoteStatus");
const noteDrafts = new Map();
let cardMarker, noteKey;

function closePlaceCard(restoreFocus = false) {
  if (placeCard.hidden) return;
  placeCard.hidden = true;
  if (restoreFocus || placeCard.contains(document.activeElement)) {
    cardMarker?.getElement()?.focus({preventScroll:true});
  }
  cardMarker = null;
  noteKey = null;
}
function appendNextLeg(row, day, stop) {
  const entries = itineraryStops(day);
  const index = entries.findIndex(entry => entry.stop === stop);
  if (index >= 0 && entries[index + 1]) row.append(itineraryLeg(stop, entries[index + 1].stop));
}
placeCard.querySelector(".place-card-close").addEventListener("click", () => closePlaceCard(true));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !visitTimeDialog.open && !placeCard.hidden) {
    event.preventDefault();
    event.stopPropagation();
    closePlaceCard(true);
  }
}, true);
placeNote.addEventListener("input", () => {
  if (!noteKey) return;
  let message;
  try {
    if (placeNote.value) localStorage.setItem(noteKey, placeNote.value);
    else localStorage.removeItem(noteKey);
    noteDrafts.delete(noteKey);
    message = "Saved in this browser";
  } catch {
    noteDrafts.set(noteKey, placeNote.value);
    message = "Saved for this page session only";
  }
  if (message !== noteStatus.textContent) noteStatus.textContent = message;
  document.dispatchEvent(new Event("travel:edited"));
});
function openPlaceCard(visit, marker) {
  travelMap.closePopup();
  cardMarker = marker;
  const details = sightDetails[visit.en];
  const heading = document.getElementById("placeCardName");
  document.getElementById("placeWalking").replaceChildren(walkingLinks(visit.point, visit.en));
  heading.replaceChildren(...nameBlock(visit).children);
  const photo = document.getElementById("placePhoto");
  photo.alt = visit.en;
  photo.src = "assets/travel-places/" + details.photo + ".webp";
  const credit = document.getElementById("placePhotoCredit");
  credit.href = "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(details.file.replaceAll(" ", "_"));
  credit.textContent = details.author;
  const license = document.getElementById("placePhotoLicense");
  license.href = photoLicenses[details.license];
  license.textContent = details.license;
  const times = document.getElementById("placeVisits");
  times.replaceChildren();
  const scheduled = displayMode === visit.day.id ? [visit] : sights.filter(s => s.en === visit.en);
  for (const {day, stop} of scheduled) {
    const row = document.createElement("li");
    row.append(day.nav, renderVisitTime(day, stop));
    const detail = stop.entry ? "Entry target " + displayPlanClocks(stop.entry) : stop.visitNote;
    if (detail) {
      const note = document.createElement("span");
      note.className = "visit-detail";
      note.textContent = summaryLabel(detail);
      row.append(note);
    }
    appendNextLeg(row, day, stop);
    times.append(row);
  }
  const tickets = document.getElementById("placeTickets");
  tickets.hidden = !details.ticket;
  if (details.ticket) {
    tickets.href = details.ticket;
    tickets.textContent = summaryLabel(details.ticketLabel || "") || "Official tickets";
  } else {
    tickets.removeAttribute("href");
    tickets.textContent = "";
  }
  noteKey = stateKey + ".place-note." + details.photo;
  noteStatus.textContent = "Autosaves in this browser";
  try {
    placeNote.value = noteDrafts.get(noteKey) ?? localStorage.getItem(noteKey) ?? "";
  } catch {
    placeNote.value = noteDrafts.get(noteKey) ?? "";
    noteStatus.textContent = "Browser storage unavailable";
  }
  placeCard.hidden = false;
  placeCard.querySelector(".place-card-body").scrollTop = 0;
  heading.focus({preventScroll:true});
  // Keep the pin in the exposed part of the map above or beside the card.
  const map = travelMap.getContainer().getBoundingClientRect();
  const card = placeCard.getBoundingClientRect();
  const point = travelMap.latLngToContainerPoint(visit.point);
  const right = card.right - map.left;
  const top = card.top - map.top;
  if (point.x < right + 30 && point.y > top - 30) {
    const offset = map.width - right > 150
      ? [point.x - (right + map.width) / 2, 0]
      : [0, point.y - top / 2];
    travelMap.panBy(offset, {animate:false});
  }
}
// A station can serve several legs on one day. Give it one locator and retain each visit time.
const dailyTransport = new Map();
const tripTransport = new Map();
for (const day of tripDays) {
  const places = new Map();
  for (const stop of day.timeline) {
    for (const place of [...(stop.mapBefore || []), stop, ...(stop.mapAfter || [])]) {
      if (place.region !== "transit") continue;
      tripTransport.set(place.labelEn, place);
      if (!places.has(place.labelEn)) places.set(place.labelEn, {place, calls:[]});
      if (place.time) places.get(place.labelEn).calls.push(place);
    }
  }
  dailyTransport.set(day.id, places);
}
const dateOptions = document.createElement("optgroup");
dateOptions.label = "Daily routes";
tripDays.forEach(day => dateOptions.append(new Option(day.nav + " · " + day.city.split(" · ")[0], day.id)));
areaPicker.append(dateOptions);

let visiblePins = [];
let displayMode = "rome";
let labelFrame;
const isMobile = () => matchMedia("(max-width:860px)").matches;
function revealMap() {
  if (isMobile() && !mapDialog.open) mapPanel.scrollIntoView({behavior:"smooth", block:"start"});
}
function openFullMap(event) {
  if (!travelMap || mapDialog.open) return;
  mapOpener = event.currentTarget;
  const bounds = travelMap.getBounds();
  const compactZoom = travelMap.getZoom();
  mapDialog.append(mapPanel);
  expandButton.textContent = "Close map";
  mapDialog.showModal();
  expandButton.focus({preventScroll:true});
  travelMap.invalidateSize({animate:false});
  const fullZoom = Math.max(compactZoom, travelMap.getBoundsZoom(bounds));
  travelMap.setZoom(fullZoom,{animate:false});
  expansion = {mode:displayMode,compactZoom,fullZoom};
  queueLabels();
}
mapDialog.addEventListener("close", () => {
  mapHome.append(mapPanel);
  expandButton.textContent = "Full map";
  travelMap.invalidateSize({animate:false});
  if (displayMode === expansion.mode && travelMap.getZoom() === expansion.fullZoom) {
    travelMap.setZoom(expansion.compactZoom,{animate:false});
  }
  queueLabels();
  mapOpener.focus({preventScroll:true});
});
function selectDay(day, view) {
  selectedDay = day.id;
  syncActiveDay();
  showMap(day.id);
  if (mapDialog.open) return;
  if (view === "itinerary" || (view === "map" && !isMobile())) revealItinerary();
  else if (view === "map") revealMap();
}
let linkedStop, linkedMarker;
function highlightStop(stop, marker) {
  timelineRows.get(linkedStop)?.classList.remove("is-linked");
  linkedMarker?.getElement()?.classList.remove("is-linked");
  linkedMarker?.setZIndexOffset(0);
  linkedStop = stop;
  linkedMarker = marker;
  timelineRows.get(stop)?.classList.add("is-linked");
  marker?.getElement()?.classList.add("is-linked");
  marker?.setZIndexOffset(3000);
}
function revealStop(visit, marker) {
  const day = visit.day;
  if (!day) return;
  const stop = timelineRows.has(visit.stop) ? visit.stop :
    itineraryStops(day).find(({stop}) => stop.transfer &&
      (visit.stop.stay ? stop.routeStay === visit.stop.stay : stop.labelEn === visit.en))?.stop;
  const row = timelineRows.get(stop);
  if (!row) return;
  selectedDay = day.id;
  syncActiveDay();
  highlightStop(stop, marker);
  const scroll = () => row.scrollIntoView({
    block:"center", behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
  });
  if (mapDialog.open) {
    mapDialog.addEventListener("close", scroll, {once:true});
    mapDialog.close();
  } else scroll();
}
function locateStop(day, stop) {
  if (!travelMap) return showToast("Map unavailable. Check your connection and reload the page.");
  if (selectedDay !== day.id || displayMode !== day.id) selectDay(day);
  const pin = visiblePins.find(pin => pin.visits.some(v => v.stop === stop)) ||
    (stop.routeStay && visiblePins.find(pin => visitStay(pin.visit) === stop.routeStay)) ||
    transportPin(stop);
  if (!pin) return showToast("No map marker is available for this stop.");
  highlightStop(stop, pin.marker);
  travelMap.setView(pin.visit.point, Math.max(16,travelMap.getZoom()), {animate:false});
  if (stop.point && sightDetails[pin.visit.en]?.photo) openPlaceCard(pin.visit, pin.marker);
  else pin.marker.openPopup();
  revealMap();
}
function visitStay(visit) {
  return visit.stop?.stay || visit.stop?.routeStay;
}
function transportPin(place) {
  return visiblePins.find(pin => pin.visit.region === "transit" && pin.visit.en === place.labelEn);
}
function transportVisit(place, day) {
  return {stop:place, day, point:place.point, region:"transit", en:place.labelEn, zh:place.labelZh};
}
function locateTransport(place) {
  let pin = transportPin(place);
  if (!pin) {
    transportToggle.checked = true;
    const day = tripDays.find(day => day.id === displayMode);
    drawPins(mapRows(day), day);
    pin = transportPin(place);
  }
  if (pin) {
    travelMap.setView(place.point, 16, {animate:false});
    pin.marker.openPopup();
  }
}
function transportLinks(places) {
  const links = document.createElement("div");
  links.className = "transport-group";
  for (const place of places) {
    const link = document.createElement(place.point ? "button" : "span");
    addPlaceIcon(link, place.placeType);
    link.append(place.labelEn);
    if (place.point) {
      link.type = "button";
      link.addEventListener("click", () => locateTransport(place));
    }
    links.append(link);
  }
  return links;
}
function localTransport(day) {
  const scheduled = dailyTransport.get(day?.id);
  const cities = day ? new Set([...hotelsOnMap(day).map(stay => stay.city), ...day.stops.map(stop => stop.region)]) : new Set([displayMode]);
  const places = new Set();
  for (const city of cities) {
    for (const place of cityTransport[city] || []) {
      if (tripTransport.has(place.labelEn) && !scheduled?.has(place.labelEn)) places.add(place);
    }
  }
  return places;
}
function renderTransport(day) {
  mapTransport.replaceChildren();
  const scheduled = dailyTransport.get(day?.id);
  if (scheduled?.size) {
    const label = document.createElement("strong");
    label.textContent = "Day’s transport";
    const links = transportLinks(Array.from(scheduled.values(), entry => entry.place));
    links.prepend(label);
    mapTransport.append(links);
  }
  const local = localTransport(day);
  if (local.size) {
    const group = document.createElement("details");
    const title = document.createElement("summary");
    title.textContent = "Local airports & stations";
    group.append(title, transportLinks(local));
    mapTransport.append(group);
  }
}
function hotelsOnMap(day) {
  return stays.filter(stay => day ? stayEventForDate(stay, day.isoDate) : stay.city === displayMode);
}
function renderDayHotels(day) {
  mapStays.replaceChildren();
  if (!day) return;
  if (day.lodgingNote) mapStays.append(day.lodgingNote);
  for (const stay of hotelsOnMap(day)) {
    const item = document.createElement(stay.point ? "button" : "span");
    addPlaceIcon(item, "hotel");
    if (stay.point) {
      item.type = "button";
      item.title = "Locate hotel";
      const status = stay.status || stayEventForDate(stay, day.isoDate)[0];
      item.append(stay.labelEn + " · " + status.split(" · ")[0]);
      item.addEventListener("click", () => {
        const pin = visiblePins.find(pin => visitStay(pin.visit) === stay);
        if (!pin) return;
        travelMap.setView(stay.point, 16, {animate:false});
        pin.marker.openPopup();
      });
    } else {
      item.append(stay.labelEn);
    }
    mapStays.append(item);
  }
}
function uniquePlaces(rows) {
  // One pin for repeat visits in city view, with the later scheduled visit on top.
  return [...new Map(rows.map(v => [v.point.join(","), v])).values()];
}
function nameBlock(v) {
  const names = document.createElement("span");
  names.className = "site-label";
  const en = document.createElement("span");
  en.textContent = v.en;
  names.append(en);
  return names;
}
function addPin(visit, kind = "sight", pinVisits = [visit]) {
  const shared = pinVisits.length > 1;
  const hub = kind === "hub";
  const contents = document.createElement("span");
  const placeType = (visit.stop && stopIconType(visit.stop)) || (kind === "sight" ? "sight" : undefined);
  const type = placeType === "sight"
    ? {label:"Sight", color:displayMode === visit.day.id ? sightColor : visit.color, ink:"#fff"}
    : placeTypes.get(placeType);
  const number = hub ? undefined : shared ? pinVisits.map(v => v.number).join(", ") : visit.number;
  const numberedIcon = type && number !== undefined;
  const size = 31;
  const color = type?.color || visit.color;
  contents.style.setProperty("--pin-color",color);
  const circle = document.createElement("span");
  circle.className = "pin";
  if (numberedIcon) {
    const badge = document.createElement("span");
    badge.className = shared ? "pin-number shared" : "pin-number";
    badge.textContent = number;
    if (pinVisits.length === 2) {
      badge.classList.add("pair");
      badge.textContent = number.replace(", ", ",");
      if (badge.textContent.length > 3) badge.style.fontSize = (26 / badge.textContent.length) + "px";
    }
    circle.append(badge);
  } else if (number !== undefined) circle.append(String(number));
  addPlaceIcon(circle, placeType, type);
  circle.removeAttribute("title");
  const label = nameBlock(visit);
  contents.append(circle, label);
  const icon = L.divIcon({className:"site-marker " + kind, html:contents, iconSize:[size,size], iconAnchor:[size/2,size/2]});
  const title = visit.en;
  const marker = L.marker(visit.point, {icon, title, riseOnHover:true, zIndexOffset:hub ? -2000 : 0}).addTo(pins);
  marker.getElement().setAttribute("aria-label",[hub ? "" : visit.day?.nav, number === 0 ? "0 · Departure" : number, title, type?.label].filter(Boolean).join(" · "));
  if (kind === "area") {
    marker.on("click", () => showMap(visit.region));
  } else if (visit.stop?.point && sightDetails[visit.en]?.photo) {
    marker.on("click", () => openPlaceCard(visit, marker));
    marker.getElement().setAttribute("aria-controls", placeCard.id);
    marker.getElement().addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        marker.fire("click");
      }
    });
  } else {
    marker.bindPopup(() => {
      const info = nameBlock(visit);
      const when = document.createElement("small");
      if (visit.region === "stay") {
        const stay = visitStay(visit);
        info.firstElementChild.textContent = stay.name || visit.en;
        const address = document.createElement("small");
        address.textContent = stay.address;
        info.append(address);
        when.textContent = stay.status || formatStayDates(stay);
      } else {
        when.textContent = hub ? type.label : visit.day.date;
      }
      info.append(when);
      const stationCalls = visit.stop.point && dailyTransport.get(visit.day?.id)?.get(visit.en)?.calls;
      const calls = shared ? pinVisits.map(v => v.stop) : stationCalls || (Object.keys(plannedTime(visit.stop)).length ? [visit.stop] : []);
      for (const [index,stop] of (hub ? [] : calls).entries()) {
        if (!Object.keys(plannedTime(stop)).length) continue;
        const clocks = document.createElement("small");
        const times = stopClocks(plannedTime(stop)).map(([label, value]) => label + " " + displayPlanClocks(value)).join(" · ");
        clocks.textContent = shared ? "Stop " + pinVisits[index].number + " · " + times : visit.stop.stay ? visit.day.nav + " · " + times : times;
        info.append(clocks);
        appendNextLeg(info, visit.day, stop);
      }
      info.append(walkingLinks(visit.point, visit.en));
      return info;
    },{offset:[0,-12],autoPanPadding:[25,35]});
  }
  if (visit.day) marker.on("click", () => revealStop(visit, marker));
  // Include the upper-left badge in collision checks without moving the map anchor.
  visiblePins.push({marker,visit,visits:pinVisits,kind,size,circle,label,color,number,overhang:numberedIcon ? 10 : 0});
}

// Work in map-container pixels. Reserve every visible icon, including unnamed
// transport pins, before placing any labels. Each final badge and label then
// replaces its original reservation.
const markerGap = 4;
function boxAt(x, y, width, height) {
  return {left:x, top:y, right:x+width, bottom:y+height};
}
function touchesBox(a, b) {
  return a.left < b.right + markerGap && a.right > b.left - markerGap &&
    a.top < b.bottom + markerGap && a.bottom > b.top - markerGap;
}
function axisSlots(ideal, length, low, high, obstacles, start, end) {
  const limit = high - length;
  if (limit < low) return [];
  const positions = new Set([Math.max(low, Math.min(ideal, limit)), low, limit]);
  for (const box of obstacles) {
    const before = box[start] - length - markerGap, after = box[end] + markerGap;
    if (before >= low && before <= limit) positions.add(before);
    if (after >= low && after <= limit) positions.add(after);
  }
  return [...positions].sort((a,b) => Math.abs(a-ideal) - Math.abs(b-ideal));
}
function placeMarker(pin, obstacles, width, height, withLabel) {
  const w = pin.size+pin.leftInset, h = pin.iconHeight+pin.overhang, lw = pin.labelWidth, lh = pin.labelHeight;
  // Move a numbered pin and its name together so the number always reads first.
  const gap = pin.overhang && width >= 360 ? 8 : markerGap;
  const offsets = withLabel ? [[w+gap,(h+pin.overhang-lh)/2]] : [[0,0]];
  if (withLabel && pin.number === undefined) {
    offsets.push([-lw-markerGap,(h-lh)/2],[(w-lw)/2,h+markerGap],[(w-lw)/2,-lh-markerGap]);
  }
  let best, shortest = Infinity;
  for (const [lx,ly] of offsets) {
    const left = Math.min(0,lx), top = Math.min(0,ly);
    const bw = Math.max(w,lx+(withLabel ? lw : 0))-left;
    const bh = Math.max(h,ly+(withLabel ? lh : 0))-top;
    const idealX = pin.anchorBox.left+left, idealY = pin.anchorBox.top+top;
    const xs = axisSlots(idealX,bw,markerGap,width-markerGap,obstacles,"left","right");
    const ys = axisSlots(idealY,bh,markerGap,height-markerGap,obstacles,"top","bottom");
    for (const y of ys) {
      const dy = y-idealY;
      if (dy*dy >= shortest) break;
      const neighbors = obstacles.filter(b=>b.top<y+bh+markerGap && b.bottom>y-markerGap);
      for (const x of xs) {
        const dx = x-idealX, distance = dx*dx+dy*dy;
        if (distance >= shortest) break;
        const iconBox = boxAt(x-left,y-top,w,h);
        const labelBox = withLabel ? boxAt(iconBox.left+lx,iconBox.top+ly,lw,lh) : null;
        if (neighbors.some(b => touchesBox(iconBox,b) || (labelBox && touchesBox(labelBox,b)))) continue;
        best = {dx,dy,lx,ly,iconBox,labelBox};
        shortest = distance;
        break;
      }
    }
    if (shortest === 0) break;
  }
  return best;
}
function planPlacements(items, controls, width, height) {
  const reserved = controls.slice();
  const pending = new Map(items.map(pin => [pin,pin.anchorBox]));
  const placements = new Map();
  let hiddenStops = 0;
  for (const pin of items) {
    pending.delete(pin);
    const obstacles = reserved.concat([...pending.values()]);
    let placement = placeMarker(pin,obstacles,width,height,true);
    // Keep optional transport icons near the stations they represent.
    if (!placement || (pin.kind === "hub" && Math.hypot(placement.dx,placement.dy)>24)) {
      placement = placeMarker(pin,obstacles,width,height,false);
    }
    // The original icon footprint stays clear of text even in a full viewport.
    placement ??= {dx:0,dy:0,lx:0,ly:0,iconBox:pin.anchorBox,labelBox:null};
    reserved.push(placement.iconBox);
    if (placement.labelBox) reserved.push(placement.labelBox);
    else if (pin.kind !== "hub") hiddenStops++;
    placements.set(pin,placement);
  }
  return {placements,hiddenStops};
}
function layoutPins() {
  if (!travelMap) return;
  leaders.clearLayers();
  const {x:width,y:height} = travelMap.getSize();
  const mapRect = travelMap.getContainer().getBoundingClientRect();
  const controls = Array.from(travelMap.getContainer().querySelectorAll(".leaflet-control"), control => {
    const r = control.getBoundingClientRect();
    return boxAt(r.left-mapRect.left,r.top-mapRect.top,r.width,r.height);
  });
  const items = visiblePins.map(pin => {
    const {x,y} = travelMap.latLngToContainerPoint(pin.visit.point);
    const onScreen = x>=0 && x<=width && y>=0 && y<=height;
    pin.marker.getElement().style.visibility = onScreen ? "visible" : "hidden";
    pin.label.hidden = false;
    return {...pin,x,y,onScreen};
  }).filter(p => p.onScreen);
  mapPanel.classList.toggle("dense", items.length>10 || width<360);
  for (const p of items) {
    p.labelWidth = Math.ceil(p.label.getBoundingClientRect().width);
    p.labelHeight = Math.ceil(p.label.getBoundingClientRect().height);
    p.iconHeight = p.circle.offsetHeight;
    const sharedBadge = p.circle.querySelector(".pin-number.shared:not(.pair)");
    p.leftInset = sharedBadge ? Math.ceil(sharedBadge.offsetWidth/2)+2 : p.overhang;
    p.anchorBox = boxAt(p.x-p.size/2-p.leftInset,p.y-p.iconHeight/2-p.overhang,
      p.size+p.leftInset,p.iconHeight+p.overhang);
  }
  const priority = p => p.kind === "hub" ? 2 : Number(p.visit.region === "transit");
  items.sort((a,b) => priority(a)-priority(b) || a.y-b.y);
  let plan = planPlacements(items,controls,width,height);
  if (plan.hiddenStops) {
    // A dense overview can fit more names by placing larger labels first.
    items.sort((a,b) => priority(a)-priority(b) || b.labelWidth*b.labelHeight-a.labelWidth*a.labelHeight);
    const alternative = planPlacements(items,controls,width,height);
    if (alternative.hiddenStops < plan.hiddenStops) plan = alternative;
  }
  for (const [p,placement] of plan.placements) {
    const {labelBox,dx,dy,lx,ly} = placement;
    p.label.hidden = !labelBox;
    if (Math.hypot(dx,dy)>p.size/2) {
      const shifted = travelMap.containerPointToLatLng([p.x+dx,p.y+dy]);
      L.polyline([p.visit.point,shifted],{color:p.color,interactive:false,weight:1.6,opacity:.9}).addTo(leaders);
      L.circleMarker(p.visit.point,{radius:3,weight:1,color:"white",fillColor:p.color,fillOpacity:1,interactive:false}).addTo(leaders);
    }
    p.circle.style.transform = "translate("+dx+"px,"+dy+"px)";
    p.label.style.left = (dx+lx-p.leftInset)+"px";
    p.label.style.top = (dy+(p.size-p.iconHeight)/2+ly-p.overhang)+"px";
  }
}
function queueLabels() {
  cancelAnimationFrame(labelFrame);
  labelFrame = requestAnimationFrame(layoutPins);
}
function updateLegend(rows,day) {
  sightKey.classList.toggle("by-day", !day);
  sightKey.lastChild.textContent = day ? "Sights" : "Sights by day";
  legend.replaceChildren();
  const count = document.createElement("span");
  count.className="map-count";
  const departure = day && rows[0]?.number === 0;
  const n = day ? rows.length - Number(departure) : uniquePlaces(rows).length;
  count.textContent = (departure ? "0 = Departure · " : "") + n + (n===1 ? " stop" : " stops");
  legend.append(count);
  const regions = new Set(rows.filter(v=>areas.has(v.region)).map(v=>v.region));
  if (day && regions.size === 0) regions.add("rome");
  if (day) {
    const all = document.createElement("button");
    all.type="button";
    all.textContent = "All sites";
    all.addEventListener("click",()=>showMap(regions.size===1 ? [...regions][0] : "italy"));
    legend.append(all);
  }
  const days = new Set(sights.filter(v=>regions.has(v.region)).map(v=>v.day));
  if (day) days.add(day);
  tripDays.forEach((d,i) => {
    if (!days.has(d)) return;
    const button = document.createElement("button");
    button.type="button";
    button.textContent=d.nav.split(" ")[1];
    button.title=d.date+" · "+summaryLabel(d.city);
    button.style.setProperty("--day-color",dayColors[i]);
    button.setAttribute("aria-pressed",String(d===day));
    button.addEventListener("click",()=>selectDay(d,"map"));
    legend.append(button);
  });
}
function drawPins(rows, day) {
  highlightStop();
  closePlaceCard();
  pins.clearLayers();
  visiblePins=[];
  const grouped = displayMode==="italy" && travelMap.getZoom()<10;
  if (grouped) {
    for (const [region,name] of areas) {
      const group = uniquePlaces(rows.filter(v=>v.region===region));
      if (!group.length) continue;
      const [en,zh] = name.split(" · ");
      const center = L.latLngBounds(group.map(v=>v.point)).getCenter();
      addPin({region,point:center,en,zh,number:group.length,color:"#4338ad"},"area");
    }
  } else {
    const shown = day ? rows : uniquePlaces(rows);
    // Group only the markers. The route still visits every stop in order.
    const groupKey = visit => visitStay(visit) || (visit.region === "transit" ? visit.point.join(",") : visit);
    const groups = new Map();
    for (const visit of shown) {
      const key = groupKey(visit);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(visit);
    }
    for (const group of groups.values()) addPin(group[0], "sight", group);
    // A scheduled check-in or bag pickup already has a numbered pin.
    for (const stay of hotelsOnMap(day)) {
      if (!stay.point || shown.some(visit => visitStay(visit) === stay)) continue;
      addPin({region:"stay", stop:{stay,placeType:"hotel"}, day, point:stay.point, en:stay.labelEn,
        zh:stay.labelZh}, "hotel");
    }
    const occupied = new Set(shown.map(visit => visit.point.join(",")));
    for (const {place} of dailyTransport.get(day?.id)?.values() || []) {
      if (!place.point || occupied.has(place.point.join(","))) continue;
      addPin(transportVisit(place, day), "transfer");
      occupied.add(place.point.join(","));
    }
    if (transportToggle.checked) {
      const extraPlaces = day ? localTransport(day) : tripTransport.values();
      for (const place of extraPlaces) {
        if (place.point && !occupied.has(place.point.join(","))) addPin(transportVisit(place), "hub");
      }
    }
  }
  layoutPins();
}
function mapRows(day) {
  return day ? visits.filter(v=>v.day===day) : sights.filter(v=>displayMode==="italy" || v.region===displayMode);
}
function showMap(mode) {
  if (!travelMap) return;
  displayMode=mode;
  areaPicker.value=mode;
  const day = tripDays.find(d=>d.id===mode);
  const rows = mapRows(day);
  routes.clearLayers();
  travelMap.closePopup();
  if (day && rows.length>1) {
    L.polyline(rows.map(v=>v.point),{color:sightColor,weight:3,opacity:.75,dashArray:"5 7",interactive:false}).addTo(routes);
  } else if (mode==="italy") {
    L.polyline([[41.9028,12.4964],[45.4408,12.3155],[43.7696,11.2558],[41.9028,12.4964]],{color:"#6e56b3",weight:3,dashArray:"6 8",interactive:false}).addTo(routes);
  }
  updateLegend(rows,day);
  renderDayHotels(day);
  renderTransport(day);
  travelMap.invalidateSize({pan:false});
  const sites = rows.filter(v=>areas.has(v.region) || v.region==="stay");
  // Arrivals and day trips open at the local sights. Every transfer can be located from the list.
  const fit = day && ["apr13","apr16","apr21"].includes(mode) ? sites : rows;
  const points = fit.map(v=>v.point);
  for (const {place} of dailyTransport.get(day?.id)?.values() || []) {
    // Keep distant connections reachable from the transport list without shrinking the city view.
    if (mode === "apr22" && place.labelEn === transit.smn.labelEn) continue;
    if (place.point && !(mode === "apr13" && place.labelEn === transit.lis.labelEn)) points.push(place.point);
  }
  for (const stay of hotelsOnMap(day)) {
    if (mode === "apr22" && stay.city !== "rome") continue;
    if (stay.point) points.push(stay.point);
  }
  travelMap.fitBounds(points,{paddingTopLeft:[51,47],paddingBottomRight:[53,60],maxZoom:16,animate:false});
  drawPins(rows,day);
}
function initMap() {
  if (!window.L) {
    document.getElementById("travel-map").textContent="Map unavailable. Reload to retry.";
    headerMapButton.disabled = true;
    return;
  }
  travelMap=L.map("travel-map",{scrollWheelZoom:!isMobile(),zoomControl:false,zoomSnap:0.25,zoomAnimation:false});
  travelMap.on("click popupopen", () => closePlaceCard());
  const zoomControl = L.control({position:"topleft"});
  zoomControl.onAdd = map => {
    const controls = map.getContainer().querySelector(".map-zoom-controls");
    const zoomIn = controls.querySelector("#mapZoomIn");
    const zoomOut = controls.querySelector("#mapZoomOut");
    L.DomEvent.disableClickPropagation(controls);
    // Keep rapid taps on controls out of Leaflet's touch double-click handler.
    controls.addEventListener("click", event => event.stopPropagation());
    L.DomEvent.disableScrollPropagation(controls);
    zoomIn.addEventListener("click", () => map.zoomIn());
    zoomOut.addEventListener("click", () => map.zoomOut());
    map.on("zoomend", () => {
      zoomIn.disabled = map.getZoom() >= map.getMaxZoom();
      zoomOut.disabled = map.getZoom() <= map.getMinZoom();
    });
    return controls;
  };
  zoomControl.addTo(travelMap);
  const expandControl = L.control({position:"topright"});
  expandControl.onAdd = () => {
    expandButton = document.createElement("button");
    expandButton.type = "button";
    expandButton.className = "map-expand";
    expandButton.textContent = "Full map";
    expandButton.setAttribute("aria-controls",mapDialog.id);
    L.DomEvent.disableClickPropagation(expandButton);
    expandButton.addEventListener("click", event => {
      event.stopPropagation();
      if (mapDialog.open) mapDialog.close();
      else openFullMap(event);
    });
    return expandButton;
  };
  expandControl.addTo(travelMap);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'}).addTo(travelMap);
  routes=L.layerGroup().addTo(travelMap);
  pins=L.layerGroup().addTo(travelMap);
  leaders=L.layerGroup().addTo(travelMap);
  if (travelMap.getSize().x < 470) selectDay(tripDays.find(day => day.id === "apr14"));
  else showMap("rome");
  travelMap.on("moveend resize", queueLabels);
  travelMap.on("zoomend",()=>{
    if (displayMode==="italy" && (travelMap.getZoom()<10)!==(visiblePins[0]?.kind==="area")) drawPins(sights);
  });
  new ResizeObserver(()=>travelMap.invalidateSize({pan:false})).observe(document.getElementById("travel-map"));
  document.fonts.ready.then(queueLabels);
}
areaPicker.addEventListener("change",()=>{
  const day=tripDays.find(d=>d.id===areaPicker.value);
  if (day) selectDay(day,"map");
  else showMap(areaPicker.value);
});
document.addEventListener("visit-times-changed", () => {
  visiblePins.find(pin => pin.marker.isPopupOpen())?.marker.getPopup().update();
});
transportToggle.addEventListener("change",()=>{
  if (!travelMap) return;
  const day=tripDays.find(d=>d.id===displayMode);
  drawPins(mapRows(day),day);
});
function showAllDays() {
  selectedDay = null;
  syncActiveDay();
  showMap("italy");
}
document.getElementById("tripOverviewButton").addEventListener("click",()=>{
  showAllDays();
  if (isMobile()) revealMap();
  else revealItinerary();
});
headerMapButton.addEventListener("click",openFullMap);
function revealItinerary() {
  if (isMobile()) itineraryColumn.scrollIntoView({behavior:"smooth",block:"start"});
  else itineraryColumn.scrollTo({top:0,behavior:"instant"});
}
document.getElementById("toggleListButton").addEventListener("click",revealItinerary);
function openFullItinerary() {
  showAllDays();
  revealItinerary();
}
allDaysButton.addEventListener("click",openFullItinerary);
document.getElementById("itineraryTab").addEventListener("click",openFullItinerary);
document.getElementById("placesTab").addEventListener("click",()=>{
  const current = visits.find(v=>v.day.id===selectedDay && areas.has(v.region));
  showMap(current?.region || "rome");
  revealMap();
});
initMap();
