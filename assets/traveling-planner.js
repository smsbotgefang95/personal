// Work on the same visit records as the editor and phone feed. No writes during preview.
const dayPlanHistory = new Map();
const plannerName = v => v.labelEn || v.en;
const plannerClock = minutes => [Math.floor(minutes / 60), minutes % 60]
  .map(n => String(n).padStart(2, "0")).join(":");
const plannerRange = v => [v.arrive, v.depart].map(displayClock).filter(Boolean).join(" – ");

function plannerWalk(a, b) {
  const p = a.coordinate, q = b.coordinate;
  const km = 111.2 * Math.hypot(p.latitude - q.latitude,
    (p.longitude - q.longitude) * Math.cos((p.latitude + q.latitude) * Math.PI / 360));
  // Use the same model on both sides of a comparison, even with a partial route cache.
  const distance = km * 1.3;
  return {distance, minutes:Math.ceil(distance * 60 / 4.5)};
}

function walkablePair(a, b) {
  return a?.coordinate && b?.coordinate && !a.after.length && !b.before.length &&
    !b.duration && (!b.inboundMode || b.inboundMode === "Walk");
}

function walkInto(visit) {
  return {...visit, inboundMode:"Walk", duration:undefined, before:[]};
}

function plannerFlexible(v, locked = new Set()) {
  return v.kind === "sight" && !v.entry && !v.indoor && !v.transfer && !v.stayID &&
    v.coordinate && !v.before.length && !v.after.length && !locked.has(v.id) &&
    ((!v.arrive && !v.depart) || (v.arrive?.startsWith("≈") && v.depart?.startsWith("≈")));
}

const plannerPoint = v => [v.coordinate.latitude,v.coordinate.longitude];
const plannerPair = (a,b) => plannerPoint(a).join(",") + "|" + plannerPoint(b).join(",");
const timedName = v => [plannerRange(v),plannerName(v)].filter(Boolean).join(" · ");

function routeSuggestions(visits, walk = plannerWalk, locked = new Set()) {
  const suggestions = [];
  const flexible = v => plannerFlexible(v,locked);
  const lastHotel = visits.findLastIndex(v => v.stayID);
  const tail = visits.slice(lastHotel+1);
  const roundTrip = lastHotel >= 0 && visits[lastHotel].coordinate && tail.length >= 2 &&
    tail.every(v => flexible(v) && !v.arrive);
  if (roundTrip) visits = [...visits, {...walkInto(visits[lastHotel]), arrive:null}];
  for (let start = 1; start < visits.length - 1;) {
    let end = start;
    while (end < visits.length - 1 && flexible(visits[end]) &&
      walkablePair(visits[end-1], visits[end]) && walkablePair(visits[end], visits[end+1])) end++;
    if (end - start < 2) { start++; continue; }
    const index = start, left = visits[start-1], right = visits[end];
    const original = visits.slice(start, end);
    start = end + 1;
    const measure = order => {
      const legs = [...order,right].map((v,i) => walk(order[i-1] || left,v));
      if (legs.some(leg => !leg)) return null;
      return {legs, distance:legs.reduce((sum,l)=>sum+l.distance,0),
        minutes:legs.reduce((sum,l)=>sum+l.minutes,0)};
    };
    const before = measure(original);
    if (!before) continue;
    let best = before, proposal;
    for (let i = 0; i < original.length - 1; i++) {
      for (let j = i + 1; j < original.length; j++) {
        const order = original.slice();
        order.splice(i, j-i+1, ...original.slice(i,j+1).reverse());
        const cost = measure(order);
        if (!cost || cost.distance > before.distance - 0.05 || cost.distance >= best.distance ||
            cost.minutes > before.minutes) continue;
        let cursor = minuteOfDay(left.depart);
        const deadline = minuteOfDay(right.arrive);
        const timed = order.some(v => v.arrive || v.depart);
        if (timed && (cursor == null || deadline == null)) continue;
        const duration = v => v.arrive ? minuteOfDay(v.depart) - minuteOfDay(v.arrive) : 15;
        if (cursor != null && deadline != null &&
          cursor + order.reduce((sum,v)=>sum+duration(v),0) + cost.minutes > deadline) continue;
        proposal = order.map((v,k) => {
          const next = walkInto(v);
          if (timed) {
            cursor += cost.legs[k].minutes;
            next.arrive = plannerClock(cursor);
            cursor += duration(v);
            next.depart = plannerClock(cursor);
          }
          return next;
        });
        best = cost;
      }
    }
    if (!proposal) continue;
    const virtual = roundTrip && end === visits.length-1;
    const summary = cost => cost.distance.toFixed(2) + " km · " + routeMinutes(cost.minutes);
    suggestions.push({
      title:"Save ≈" + Math.round((before.distance-best.distance)*1000) + " m · " +
        (before.minutes-best.minutes) + " min walking",
      lines:[plannerName(left) + " → " + plannerName(right) + (virtual ? " (return for comparison only)" : ""),
        "Before · " + summary(before), ...original.map(timedName),
        "After · " + summary(best), ...proposal.map(timedName)],
      apply(rows) {
        rows.splice(index, proposal.length, ...proposal);
        if (!virtual) rows[index + proposal.length] = walkInto(right);
      }
    });
  }
  return suggestions;
}

// Request only connected local walks. Keep missing paths out of routed comparisons.
async function plannerMatrix(group, signal) {
  const points = group.map(v => ({lat:v.coordinate.latitude,lon:v.coordinate.longitude}));
  const url = new URL("https://valhalla1.openstreetmap.de/sources_to_targets");
  url.searchParams.set("json",JSON.stringify({sources:points,targets:points,
    costing:"pedestrian",units:"kilometers",verbose:true}));
  const response = await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",
    signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
  if (!response.ok) throw new Error(String(response.status));
  const {sources_to_targets:matrix} = await response.json();
  const results = new Map();
  group.forEach((a,i) => group.forEach((b,j) => {
    const cell = matrix?.[i]?.[j];
    if (Number.isFinite(cell?.time) && Number.isFinite(cell.distance) && cell.time >= 0 && cell.distance >= 0)
      results.set(plannerPair(a,b),{distance:cell.distance,minutes:Math.ceil(cell.time/60)});
  }));
  return results;
}

// Move an estimated visit only when the following connection still fits.
// A final estimated hotel return can move with it, without changing the stay.
function walkTimingChange(visits,i,walk,locked) {
  const a = visits[i-1], b = visits[i], next = visits[i+1];
  if (!next || !plannerFlexible(b,locked) || !b.arrive || !walkablePair(a,b) || !walkablePair(b,next)) return null;
  const start = minuteOfDay(a.depart), limit = minuteOfDay(next.arrive);
  const inbound = walk(a,b), outbound = walk(b,next);
  if (start == null || limit == null || !inbound || !outbound) return null;
  const duration = minuteOfDay(b.depart)-minuteOfDay(b.arrive);
  const earliest = start+inbound.minutes;
  const latest = limit-outbound.minutes-duration;
  const moveReturn = i+2 === visits.length && next.stayID && !next.depart && next.arrive.startsWith("≈");
  if (earliest > latest && !moveReturn) return null;
  const arrival = Math.max(earliest,Math.min(minuteOfDay(b.arrive),latest));
  const back = arrival+duration+outbound.minutes;
  if (back >= 1440 || (arrival === minuteOfDay(b.arrive) && back <= limit)) return null;
  const before = [b,next];
  const after = [{...b,arrive:plannerClock(arrival),depart:plannerClock(arrival+duration)},
    back > limit ? {...next,arrive:plannerClock(back)} : next];
  return {title:"Allow enough time to walk · " + plannerName(b),
    lines:["Before",...before.map(timedName),"After",...after.map(timedName)],
    apply(rows) { rows.splice(i,2,...after); }};
}

function plannerElement(tag,text,parent) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

function openRoutePlanner(day,visits,dialog,options,apply) {
  const intro = document.getElementById("plannerIntro");
  const hint = document.getElementById("plannerHint");
  const controller = new AbortController();
  dialog.onclose = () => controller.abort();
  options.replaceChildren();
  const entries = itineraryStops(day);
  const pairs = [];
  const groups = [];
  visits.forEach((b,i) => {
    const a = visits[i-1];
    if (!a?.coordinate || !b.coordinate || a.after.length || b.before.length || b.duration ||
        ![undefined,null,"Walk","Taxi","Public transit"].includes(b.inboundMode) ||
        a.indoor || b.indoor || plannerWalk(a,b).distance > 20) return;
    const modes = modeChoices(entries[i-1].stop,entries[i].stop);
    if (!modes.has("walk")) return;
    pairs.push({i,a,b,modes});
    if (groups.at(-1)?.at(-1) !== a || groups.at(-1).length >= 12) groups.push([a]);
    groups.at(-1).push(b);
  });
  apply.hidden = true;
  apply.onclick = null;
  intro.textContent = "Review the estimated times that can move. Entry targets, exact times and transport connections stay fixed. An estimated hotel return can shift.";
  hint.textContent = "Check opening hours and reservation details. Changed times are saved as fixed times. Allow 15 minutes for untimed sights in a timed section.";
  if (!pairs.length) {
    plannerElement("strong","No local legs with two mapped stops to compare.",options);
    dialog.showModal();
    return;
  }
  const locked = new Set();
  const flexible = visits.filter(v=>plannerFlexible(v));
  if (flexible.length) {
    const locks = plannerElement("details","",options);
    plannerElement("summary","Keep reservations fixed · " + flexible.length + (flexible.length === 1 ? " flexible stop" : " flexible stops"),locks);
    plannerElement("small","Check booked visits to protect them in this preview. A ticket link alone does not confirm a booking.",locks);
    for (const v of flexible) {
      const label = plannerElement("label","",locks);
      const box = plannerElement("input","",label);
      box.type = "checkbox";
      plannerElement("span",timedName(v),label);
      box.onchange = () => {
        if (box.checked) locked.add(v.id);
        else locked.delete(v.id);
        render();
      };
    }
  }
  const online = plannerElement("button","Calculate walking routes",options);
  online.className = "action-button";
  plannerElement("small","Online walking and taxi requests send map coordinates, including hotel pins on those legs, to Valhalla at openstreetmap.de.",options);
  const status = plannerElement("p","",options);
  status.setAttribute("role","status");
  const comparison = plannerElement("div","",options);
  const section = plannerElement("div","",options);
  plannerElement("strong","Compare travel modes",comparison);
  const leg = plannerElement("select","",comparison);
  leg.setAttribute("aria-label","Compare travel modes for");
  for (const {a,b,i} of pairs) leg.add(new Option(plannerName(a)+" → "+plannerName(b),i));
  const longest = pairs.reduce((x,y)=>plannerWalk(x.a,x.b).distance >= plannerWalk(y.a,y.b).distance ? x : y);
  leg.value = String(longest.i);
  const modesPanel = plannerElement("div","",comparison);
  const transit = new Map(), taxis = new Map();
  let matrix = null, busy = false;
  const walk = (a,b) => matrix ? matrix.get(plannerPair(a,b)) : plannerWalk(a,b);
  const description = value => value ? routeMinutes(value.minutes) + " · " + value.distance.toFixed(2) + " km" : "Unavailable";
  online.onclick = async () => {
    busy = true;
    online.disabled = true;
    render();
    try {
      const results = new Map();
      for (const [i,group] of groups.entries()) {
        if (i) await new Promise(resolve=>setTimeout(resolve,1200));
        if (controller.signal.aborted) return;
        for (const [key,value] of await plannerMatrix(group,controller.signal)) results.set(key,value);
      }
      if (!pairs.some(({a,b})=>results.has(plannerPair(a,b)))) throw new Error("No paths");
      matrix = results;
      online.textContent = "Refresh walking routes";
    } catch (error) {
      matrix = null;
      online.textContent = "Walking lookup failed · Retry";
    } finally {
      busy = false;
      online.disabled = false;
      if (!controller.signal.aborted) render();
    }
  };
  leg.onchange = render;
  function render() {
    const {a,b,i,modes} = pairs.find(pair=>pair.i === Number(leg.value));
    const walking = pairs.filter(p=>p.b.inboundMode === "Walk").map(p=>walk(p.a,p.b));
    const available = walking.filter(Boolean);
    status.textContent = busy ? "Calculating pedestrian paths…" :
      (matrix ? "Routed walks" : "Rough estimates · straight line × 1.3 at 4.5 km/h") +
      " · " + available.length + "/" + walking.length + " walking legs · " +
      description({minutes:available.reduce((n,v)=>n+v.minutes,0),distance:available.reduce((n,v)=>n+v.distance,0)});
    modesPanel.replaceChildren();
    section.replaceChildren();
    apply.hidden = true;
    if (busy) return;
    const current = b.inboundMode;
    const times = new Map([["Walk",walk(a,b)?.minutes]]);
    plannerElement("strong","Current · " + (current || "Unplanned"),modesPanel);
    plannerElement("small","Walk · " + description(walk(a,b)),modesPanel);
    const link = mode => {
      const anchor = plannerElement("a",mode.label + " directions ↗",modesPanel);
      anchor.href = directionsUrl(plannerPoint(a),plannerPoint(b),mode.directions);
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
    };
    link(routeModes.walk);
    if (modes.has("taxi")) {
      const taxi = taxis.get(i);
      if (taxi?.minutes != null) {
        plannerElement("small","Taxi · " + description(taxi) + " · excludes pickup wait and traffic",modesPanel);
        times.set("Taxi",taxi.minutes);
      } else {
        const request = plannerElement("button",taxi || "Get taxi time",modesPanel);
        request.className = "action-button";
        request.disabled = taxi === "Checking taxi…";
        request.onclick = async () => {
          taxis.set(i,"Checking taxi…");
          render();
          try {
            const result = await fetchRoute(routeQuery(plannerPoint(a),plannerPoint(b),routeModes.taxi));
            if (result.roadOnly) throw new Error("Missing walking access");
            taxis.set(i,{minutes:result.minutes,distance:result.km});
          } catch { taxis.set(i,"Taxi unavailable · Retry"); }
          if (!controller.signal.aborted) render();
        };
      }
    } else plannerElement("small","Road taxi unavailable on this leg.",modesPanel);
    if (modes.has("transit")) {
      link(routeModes.transit);
      const field = plannerElement("input","",modesPanel);
      field.type = "number";
      field.min = 1;
      field.max = 720;
      field.placeholder = "Transit minutes from Maps";
      field.setAttribute("aria-label",field.placeholder);
      field.value = transit.get(i) ?? "";
      field.oninput = () => {
        if (field.value && field.validity.valid) transit.set(i,field.valueAsNumber);
        else transit.delete(i);
        drawChoices();
      };
      plannerElement("small","Use door-to-door time for your travel date, including waits. Only the chosen mode is saved.",modesPanel);
    }
    function drawChoices() {
      section.replaceChildren();
      times.set("Public transit",transit.get(i));
      const choices = routeSuggestions(visits,walk,locked);
      const baseline = times.get(current);
      const timing = walkTimingChange(visits,i,walk,locked);
      if (timing) choices.push(timing);
      const start = minuteOfDay(a.depart), end = minuteOfDay(b.arrive);
      if (baseline != null && start != null && end != null && baseline > end-start) {
        plannerElement("small","Current travel time exceeds this gap by " + (baseline-end+start) + " min.",section);
      }
      for (const [mode,minutes] of times) {
        if (mode === current || minutes == null || !current) continue;
        const slack = start == null || end == null ? null : end-start-minutes;
        const delta = baseline == null ? "" : baseline > minutes ? " · Save " + (baseline-minutes) + " min" :
          " · " + (minutes-baseline) + " min longer";
        if (slack != null && slack < 0) {
          plannerElement("small",mode + " exceeds the scheduled gap by " + -slack + " min.",section);
          continue;
        }
        choices.push({title:mode + " · " + routeMinutes(minutes) + delta,
          lines:["Before · " + current + (baseline == null ? "" : " · " + routeMinutes(baseline)),
            "After · " + mode + " · " + routeMinutes(minutes),plannerName(a)+" → "+plannerName(b)],
          apply(rows) { rows[i] = {...b,inboundMode:mode}; }});
      }
      if (!choices.length) plannerElement("strong","No shorter walking order found. Compare another leg or check transport times above.",section);
      else plannerElement("strong","Choose one change to preview and apply",section);
      apply.hidden = !choices.length;
      apply.disabled = true;
      apply.onclick = null;
      for (const choice of choices) {
        const label = plannerElement("label","",section);
        const radio = plannerElement("input","",label);
        radio.type = "radio";
        radio.name = "route-change";
        const body = plannerElement("span","",label);
        plannerElement("strong",choice.title,body);
        choice.lines.forEach(line=>plannerElement("small",line,body));
        radio.onchange = () => {
          apply.disabled = false;
          apply.onclick = () => {
            const changed = visits.slice();
            choice.apply(changed);
            dialog.close();
            saveDayPlan(day,visits,changed);
          };
        };
      }
    }
    drawChoices();
  }
  render();
  dialog.showModal();
}

// Outdoor stops only. Meal and coffee suggestions are time blocks near a known pin.
const plannerSights = [
  ["Piazza della Repubblica · Rome", "共和国广场（罗马）", 41.902536,12.496091],
  ["Piazza della Signoria", "领主广场", 43.7696,11.2558],
  ["Ponte degli Scalzi", "赤足桥", 45.441,12.3228]
].map(([en,zh,latitude,longitude]) => ({en,zh,coordinate:{latitude,longitude},kind:"sight"}));

function fillSuggestions(day, visits) {
  const suggestions = [];
  const used = new Set(visits.map(v => plannerName(v).toLowerCase()));
  const hotel = visits.at(-1);
  const evening = hotel?.stayID && hotel.arrive && !hotel.depart && !day.flight;
  const nearby = v => v && ["hotel","sight","restaurant"].includes(v.kind);
  for (let i = 0; i < visits.length; i++) {
    const a = visits[i], b = visits[i+1];
    const loop = !b && evening;
    if (a.indoor || b?.indoor || !nearby(a) || (!loop && (!nearby(b) || !walkablePair(a,b))) || !a.coordinate) continue;
    const start = loop ? minuteOfDay(a.arrive) : minuteOfDay(a.depart);
    const end = loop ? 21*60 : minuteOfDay(b.arrive);
    if (start == null || end == null || end - start < 25) continue;
    const destination = b || a;
    const meal = start >= 17*60 && !visits.some(v => /dinner|晚餐/i.test(v.en + v.zh) ||
      (v.kind === "restaurant" && minuteOfDay(v.arrive) >= 17*60));
    const ideas = [...plannerSights, {
      en:(meal ? "Dinner near " : "Coffee near ") + plannerName(a),
      zh:(meal ? "晚餐 · " : "咖啡 · ") + (a.labelZh || a.zh) + "附近",
      coordinate:a.coordinate, kind:"restaurant"
    }];
    let cursor = start + (loop ? 20 : 0);
    let from = a;
    const additions = [];
    for (const idea of ideas) {
      if (used.has(idea.en.toLowerCase()) || (idea.kind === "restaurant" &&
        (a.kind === "restaurant" || b?.kind === "restaurant" || (!meal && start >= 17*60)))) continue;
      const there = plannerWalk(from, idea), back = plannerWalk(idea,destination);
      if (there.distance > 1.2 || back.distance > 2) continue;
      const food = idea.kind === "restaurant";
      const arrival = cursor + there.minutes + (food ? 5 : 0);
      const leave = arrival + (food ? meal ? 60 : 20 : 15);
      if (leave + back.minutes + 5 > end) continue;
      const visit = walkInto({...idea, id:day.id + ":added:idea-" + crypto.randomUUID(),
        transfer:false, indoor:false, after:[], arrive:plannerClock(arrival), depart:plannerClock(leave)});
      additions.push(visit);
      used.add(idea.en.toLowerCase());
      cursor = leave;
      from = visit;
      if (!loop) break;
    }
    if (!additions.length) continue;
    const returnID = day.id + ":added:return-" + crypto.randomUUID();
    for (const visit of additions) {
      const backAt = plannerClock(minuteOfDay(visit.depart) + plannerWalk(visit,a).minutes + 5);
      // The starting point estimates walking time only. A nearby restaurant has no confirmed pin.
      if (visit.kind === "restaurant" && a.kind === "hotel") delete visit.coordinate;
      suggestions.push({
        title:visit.en,
        lines:[plannerRange(visit), loop ? "From " + plannerName(a) + " · Back by " + displayClock(backAt) +
          " if this is the last stop" : plannerName(a) + " → " + plannerName(b)],
        apply(rows) {
          if (loop) {
            // A later selection replaces only the return leg of the earlier outing.
            if (rows.at(-1).id === returnID) rows.pop();
            rows.push(visit, walkInto({id:returnID, en:"Return to " + plannerName(a),
              zh:"返回" + (a.labelZh || a.zh), kind:"hotel", transfer:false, indoor:false,
              coordinate:a.coordinate, after:[], arrive:backAt}));
          } else {
            const index = rows.findIndex(v => v.id === a.id);
            rows.splice(index+1, 1, visit, walkInto(b));
          }
        }
      });
    }
  }
  return suggestions;
}

function plannerVisits(trip, day) {
  return trip.days.find(d => d.date === day.isoDate).visits;
}

function refreshPlannerUndo() {
  for (const day of tripDays) {
    document.querySelector("#" + day.id + " .planner-undo").hidden = !dayPlanHistory.has(day.id);
  }
}
document.addEventListener("travel:days-rendered", refreshPlannerUndo);

function saveDayPlan(day, expected, replacement, undo = false) {
  const trip = buildTravelSnapshot();
  const visits = plannerVisits(trip, day);
  if (canonicalTravelSnapshot(visits) !== canonicalTravelSnapshot(expected)) {
    dayPlanHistory.delete(day.id);
    refreshPlannerUndo();
    return showToast("This day changed. Review the latest itinerary first.");
  }
  if (travelHasDrafts()) return showToast("Finish your open edits first.");
  visits.splice(0, visits.length, ...replacement);
  try {
    importTravelSnapshot(trip);
  } catch (error) {
    console.warn("Planning change failed", error);
    return showToast("Couldn’t save changes. Your plan is unchanged.");
  }
  document.getElementById(day.id).open = true;
  if (undo) dayPlanHistory.delete(day.id);
  else dayPlanHistory.set(day.id, {before:expected, after:replacement});
  refreshPlannerUndo();
  document.dispatchEvent(new Event("travel:edited"));
  showToast(undo ? "Previous plan restored." : "Day updated. Undo is available beside Show on map.");
}

function undoDayPlan(day) {
  const change = dayPlanHistory.get(day.id);
  if (change) saveDayPlan(day, change.after, change.before, true);
}

function openDayPlanner(day, mode) {
  if (travelHasDrafts()) return showToast("Finish your open edits first.");
  const dialog = document.getElementById("dayPlanner");
  const options = document.getElementById("plannerOptions");
  const apply = document.getElementById("plannerApply");
  const visits = plannerVisits(buildTravelSnapshot(), day);
  const fill = mode === "fill";

  document.getElementById("plannerTitle").textContent = (fill ? "Auto-fill day" : "Optimize route") + " · " + day.nav;
  if (!fill) return openRoutePlanner(day,visits,dialog,options,apply);
  const choices = fillSuggestions(day, visits);
  document.getElementById("plannerIntro").textContent = "Keep all existing times. Check walking gaps and optional hotel outings ending by 9 PM.";
  options.replaceChildren();
  if (!choices.length) {
    const empty = document.createElement("strong");
    empty.textContent = "No suitable opening found for these activities.";
    options.append(empty);
  }
  document.getElementById("plannerHint").textContent =
    "Walking estimates use map distance × 1.3 at 4.5 km/h. Check actual paths and opening hours." +
    " Food stops reserve time near the pin. Choose a venue separately.";
  const inputs = choices.map(choice => {
    const label = document.createElement("label");
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = true;
    check.onchange = () => { apply.disabled = !inputs.some(input => input.checked); };
    const body = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = choice.title;
    body.append(title);
    for (const line of choice.lines) {
      const detail = document.createElement("small");
      detail.textContent = line;
      body.append(detail);
    }
    label.append(check,body);
    options.append(label);
    return check;
  });
  apply.hidden = !choices.length;
  apply.disabled = false;
  apply.onclick = () => {
    const changed = visits.slice();
    choices.forEach((choice,i) => { if (inputs[i].checked) choice.apply(changed); });
    dialog.close();
    saveDayPlan(day,visits,changed);
  };
  dialog.showModal();
}
