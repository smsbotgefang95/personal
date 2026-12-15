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

function walkingSummary(visits) {
  let legs = 0, distance = 0;
  for (let i = 1; i < visits.length; i++) {
    if (!walkablePair(visits[i-1],visits[i])) continue;
    legs++;
    distance += plannerWalk(visits[i-1],visits[i]).distance;
  }
  return legs ? legs + " mapped walking legs · ≈" + distance.toFixed(1) +
    " km · " + routeMinutes(Math.round(distance * 60 / 4.5)) + "." : "No mapped walking legs.";
}

function routeSuggestions(visits) {
  const suggestions = [];
  const flexible = v => v.kind === "sight" && !v.entry && !v.ticketURL && !v.indoor &&
    !v.transfer && !v.stayID && v.coordinate && !v.before.length && !v.after.length &&
    ((!v.arrive && !v.depart) || (v.arrive?.startsWith("≈") && v.depart?.startsWith("≈")));
  const length = rows => rows.slice(1).reduce((sum, v, i) => sum + plannerWalk(rows[i], v).distance, 0);
  // Include a return to the hotel when comparing unscheduled places appended after it.
  const lastHotel = visits.findLastIndex(v => v.stayID);
  const tail = visits.slice(lastHotel+1);
  const roundTrip = lastHotel >= 0 && visits[lastHotel].coordinate && tail.length >= 2 && tail.every(v => flexible(v) && !v.arrive);
  if (roundTrip) visits = [...visits, {...walkInto(visits[lastHotel]), arrive:null}];
  // Fixed endpoints allow independent changes in separate walking sections.
  for (let start = 1; start < visits.length - 1;) {
    let end = start;
    while (end < visits.length - 1 && flexible(visits[end]) &&
      walkablePair(visits[end-1], visits[end]) && walkablePair(visits[end], visits[end+1])) end++;
    if (end - start < 2) { start++; continue; }
    const startIndex = start;
    const left = visits[start-1], right = visits[end];
    const original = visits.slice(start, end);
    const before = length([left, ...original, right]);
    let best = before, proposal;
    // Try reversing every subpath, including adjacent swaps. Preserve visit durations.
    for (let i = 0; i < original.length - 1; i++) {
      for (let j = i + 1; j < original.length; j++) {
        const order = original.slice();
        order.splice(i, j-i+1, ...original.slice(i,j+1).reverse());
        const distance = length([left, ...order, right]);
        if (distance > before - 0.05 || distance >= best) continue;
        const timed = order.some(v => v.arrive || v.depart);
        let cursor = minuteOfDay(left.depart);
        const deadline = minuteOfDay(right.arrive);
        if (timed && (cursor == null || deadline == null || order.some(v => !v.arrive))) continue;
        // Keep unscheduled stops untimed. Require room for a short visit at each.
        if (!timed && cursor != null && deadline != null &&
          cursor + 15 * order.length + Math.ceil(distance * 60 / 4.5) > deadline) continue;
        const rows = order.map((v,k) => {
          const next = walkInto(v);
          if (timed) {
            cursor += plannerWalk(order[k-1] || left, v).minutes;
            next.arrive = plannerClock(cursor);
            cursor += minuteOfDay(v.depart) - minuteOfDay(v.arrive);
            next.depart = plannerClock(cursor);
          }
          return next;
        });
        if (timed && cursor + plannerWalk(rows.at(-1), right).minutes > deadline) continue;
        best = distance;
        proposal = rows;
      }
    }
    if (proposal) {
      const savedKm = before - best;
      const virtual = roundTrip && end === visits.length-1;
      suggestions.push({
        title:"Save ≈" + Math.round(savedKm * 1000) + " m · " + Math.round(savedKm * 60 / 4.5) + " min walking",
        lines:["From " + plannerName(left) + " to " + plannerName(right) + (virtual ? " (return used for estimate only)" : ""),
          "Current · " + original.map(plannerName).join(" → "),
          ...proposal.map(v => [plannerRange(v),plannerName(v)].filter(Boolean).join(" · "))],
        apply(rows) {
          rows.splice(startIndex, proposal.length, ...proposal);
          if (!virtual) rows[startIndex + proposal.length] = walkInto(right);
        }
      });
    }
    start = end + 1;
  }
  return suggestions;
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
  const choices = fill ? fillSuggestions(day, visits) : routeSuggestions(visits);
  document.getElementById("plannerTitle").textContent = (fill ? "Auto-fill day" : "Optimize route") + " · " + day.nav;
  document.getElementById("plannerIntro").textContent = fill
    ? "Keep all existing times. Check walking gaps and optional hotel outings ending by 9 PM."
    : walkingSummary(visits) + " Edited times, ticketed sights, hotels and transfers stay in place.";
  options.replaceChildren();
  if (!choices.length) {
    const empty = document.createElement("strong");
    empty.textContent = fill ? "No suitable opening found for these activities." :
      "No shorter walk found among flexible stops. Check that your added places have map locations.";
    options.append(empty);
  }
  document.getElementById("plannerHint").textContent =
    "Walking estimates use map distance × 1.3 at 4.5 km/h. Check actual paths and opening hours." +
    (fill ? " Food stops reserve time near the pin. Choose a venue separately." : "");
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
