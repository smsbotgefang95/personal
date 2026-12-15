// A road estimate is keyed by endpoints and mode. A traveler's mode choice is
// keyed by the two visit occurrences, so the return journey can be different.
const routePrefix = "personal.traveling.italy-2027.routes.v1.";
const routePreferences = new Map();
const routeResults = new Map();
const visibleConnections = new Set();
const routeModes = {
  walk: {label:"Walk", icon:"walk", costing:"pedestrian", directions:"walking"},
  taxi: {label:"Taxi", icon:"taxi", costing:"taxi", directions:"driving"},
  bike: {label:"Bicycle", icon:"bike", costing:"bicycle", directions:"bicycling"},
  transit: {label:"Public transit", icon:"bus", directions:"transit"},
  coach: {label:"Tour bus", icon:"bus", costing:"bus", directions:"driving"}
};
function readRouteValue(key) {
  try { return JSON.parse(localStorage.getItem(routePrefix + key)); } catch { return null; }
}
function preference(key) {
  return routePreferences.has(key) ? routePreferences.get(key) : readRouteValue(key);
}
function savePreferences(entries) {
  for (const [key, value] of entries) {
    routePreferences.set(key, value);
    try { localStorage.setItem(routePrefix + key, JSON.stringify(value)); }
    catch { showToast("Travel change saved for this session"); }
  }
  refreshConnections(entries.map(([key]) => key));
  if (entries.some(([key]) => key.startsWith("location."))) refreshMapItinerary();
  document.dispatchEvent(new Event("travel:edited"));
}
function locationKey(stop) {
  const stay = stop.routeStay || stop.stay;
  return "location." + (stay ? stay.city + "." + stay.labelEn : visitTimes.get(stop).key);
}
function routeModeKey(from, to) {
  return "mode." + visitTimes.get(from).key + ">" + visitTimes.get(to).key;
}
function isPlannedLeg(from, to) {
  const {day} = visitsByTimeKey.get(visitTimes.get(to).key);
  const index = day.timeline.indexOf(to);
  return index > 0 && day.timeline[index - 1] === from;
}
function validPoint(point) {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
    Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180;
}
function routePoint(stop) {
  const point = stop.point || stop.routeStay?.point || preference(locationKey(stop));
  return validPoint(point) ? point : null;
}
function placeName(stop) {
  return stop.labelEn || stop.routeStay?.labelEn || stop.stay?.labelEn || stop.en;
}
function destinationZh(stop, mode, modeId) {
  const name = stop.labelZh || stop.routeStay?.labelZh || stop.stay?.labelZh || stop.zh;
  if (stop.transfer && !stop.placeType) return "下一站 · " + name;
  const actions = {
    walk:"步行前往", taxi:"乘出租车前往", bike:"骑行前往", transit:"乘公共交通前往",
    coach:"乘旅游巴士前往", airport:"乘飞机前往", rail:"乘火车前往",
    "rail+walk":"乘地铁并步行前往", "ferry+walk":"乘水上巴士或步行前往"
  };
  const action = modeId === "plan" ? mode.icons.join("+") : modeId;
  return (actions[action] || "前往") + name;
}
function routeMinutes(minutes) {
  return minutes >= 60 ? Math.floor(minutes / 60) + "h" + (minutes % 60 ? " " + minutes % 60 + "m" : "") : minutes + " min";
}
function minuteOfDay(clock) {
  const normalized = clockInput(clock);
  if (!normalized) return null;
  const [h, m] = normalized.split(":").map(Number);
  return h * 60 + m;
}
function choiceFor(stop) {
  const mode = stop.time?.mode;
  if (!mode || mode === pendingTransfer) return "walk";
  if (stop.indoor || stop.time?.duration || mode === boat) return "plan";
  if (mode === tour) return "coach";
  if (mode === taxi) return "taxi";
  return mode.icons.includes("walk") ? "walk" : "plan";
}
function isVeniceIsland(stop) {
  const point = routePoint(stop);
  return stop.region === "venice" || stop.routeStay?.city === "venice" ||
    (point && point[0] > 45.423 && point[0] < 45.452 && point[1] > 12.318 && point[1] < 12.375);
}
function modeChoices(from, to) {
  const planned = isPlannedLeg(from, to);
  const original = choiceFor(to);
  const plan = to.time?.mode;
  const flight = plan?.icons.includes("airport");
  const choices = new Map();
  if (!planned && plan) choices.set("unplanned", pendingTransfer);
  if (planned && original === "plan") {
    choices.set("plan", {...plan, icon:plan.icons[0], directions:to.indoor || plan === walk ? "walking" : "transit"});
    if (flight || to.indoor) return choices;
    if (plan === walk) choices.get("plan").label = "Planned walk";
  }
  if (original === "coach") choices.set("coach", routeModes.coach);
  choices.set("walk", routeModes.walk);
  if (!isVeniceIsland(from) && !isVeniceIsland(to)) {
    choices.set("taxi", routeModes.taxi);
    choices.set("bike", routeModes.bike);
  }
  if (!planned || original !== "plan") choices.set("transit", routeModes.transit);
  return choices;
}
function directionsUrl(a, b, mode) {
  const url = new URL("https://www.google.com/maps/dir/");
  url.search = new URLSearchParams({api:"1", origin:a.join(","), destination:b.join(","), travelmode:mode});
  return url.href;
}
function routeQuery(a, b, mode) {
  return {locations:[a,b].map(([lat,lon]) => ({lat,lon})), costing:mode.costing, units:"kilometers", directions_type:"none", format:"osrm"};
}
function cachedRoute(key) {
  const value = routeResults.get(key) || readRouteValue("result." + key);
  if (!value || !Number.isFinite(value.at) || !Number.isFinite(value.minutes) || !Number.isFinite(value.km)) return null;
  const lifetime = value.roadOnly ? 5 * 60000 : 30 * 86400000;
  if (Date.now() - value.at > lifetime) return null;
  routeResults.set(key, value);
  return value;
}
let nextRoutingRequest = 0;
async function fetchSegment(query) {
  const wait = nextRoutingRequest - Date.now();
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
  nextRoutingRequest = Date.now() + 1100;
  const url = new URL("https://valhalla1.openstreetmap.de/route");
  url.searchParams.set("json", JSON.stringify(query));
  const response = await fetch(url, {signal:AbortSignal.timeout(12000), credentials:"omit"});
  if (!response.ok) throw new Error(String(response.status));
  const {routes, waypoints} = await response.json();
  const route = routes?.[0];
  if (!Number.isFinite(route?.duration) || !Number.isFinite(route.distance)) throw new Error("Missing route");
  return {seconds:route.duration, km:route.distance / 1000, waypoints};
}
async function fetchRoute(query) {
  const road = await fetchSegment(query);
  const result = {at:Date.now(), minutes:Math.round(road.seconds / 60), km:road.km};
  if (query.costing === "taxi" || query.costing === "bicycle") {
    let walkSeconds = 0, walkKm = 0;
    try {
      for (const [i, point] of query.locations.entries()) {
        const access = road.waypoints?.[i];
        if (!Number.isFinite(access?.distance)) throw new Error("Missing access point");
        if (access.distance < 25) continue;
        const curb = [access.location[1], access.location[0]];
        const pin = [point.lat, point.lon];
        const walk = await fetchSegment(routeQuery(i === 0 ? pin : curb, i === 0 ? curb : pin, routeModes.walk));
        walkSeconds += walk.seconds;
        walkKm += walk.km;
      }
      result.walkMinutes = Math.round(walkSeconds / 60);
      result.minutes = Math.round((road.seconds + walkSeconds) / 60);
      result.km += walkKm;
    } catch (error) {
      if (error.message === "429") throw error;
      result.roadOnly = true;
    }
  }
  if (result.km > 0) result.minutes = Math.max(1, result.minutes);
  return result;
}
let routingBusy = false;
async function loadVisibleRoutes() {
  if (routingBusy) return;
  const next = [...visibleConnections].find(leg => leg.query && !leg.result && !leg.failed);
  if (!next) return;
  routingBusy = true;
  const {query, queryKey} = next;
  let result = null, delay = 1100;
  try {
    result = await fetchRoute(query);
    routeResults.set(queryKey, result);
    try { localStorage.setItem(routePrefix + "result." + queryKey, JSON.stringify(result)); } catch {}
  } catch (error) {
    if (error.message === "429") delay = 60000;
  }
  for (const leg of document.querySelectorAll("travel-connection")) {
    if (leg.queryKey !== queryKey) continue;
    leg.result = result;
    leg.failed = !result;
    leg.showEstimate();
  }
  setTimeout(() => { routingBusy = false; loadVisibleRoutes(); }, delay);
}
const routeVisibility = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting && entry.target.isConnected) visibleConnections.add(entry.target);
    else visibleConnections.delete(entry.target);
  }
  loadVisibleRoutes();
});
function refreshConnections(keys) {
  for (const leg of document.querySelectorAll("travel-connection")) {
    if (keys.includes(leg.modeKey) || keys.includes(locationKey(leg.from)) || keys.includes(locationKey(leg.to))) leg.refresh();
  }
}
window.addEventListener("storage", event => {
  if (!event.key?.startsWith(routePrefix)) return;
  const key = event.key.slice(routePrefix.length);
  if (key.startsWith("result.")) return;
  routePreferences.delete(key);
  refreshConnections([key]);
});
document.addEventListener("visit-times-changed", () => {
  document.querySelectorAll("travel-connection").forEach(leg => leg.showEstimate());
});
function locationEditor(from, to) {
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Set route location";
  details.append(summary);
  const form = document.createElement("form");
  form.className = "route-location-form";
  const fields = new Map();
  for (const stop of [from,to]) {
    if (stop.point || stop.routeStay?.point) continue;
    const key = locationKey(stop);
    if (fields.has(key)) continue;
    const label = document.createElement("label");
    label.append(placeName(stop) + " · Latitude, longitude");
    const input = document.createElement("input");
    input.placeholder = "41.89094, 12.49190";
    input.defaultValue = routePoint(stop)?.join(", ") || "";
    label.append(input);
    fields.set(key, input);
    form.append(label);
    input.addEventListener("input", () => input.setCustomValidity(""));
  }
  const save = document.createElement("button");
  save.type = "submit";
  save.textContent = "Save location";
  form.append(save);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const entries = [];
    for (const [key,input] of fields) {
      if (!input.value.trim()) continue;
      const pair = input.value.split(",").map(x => x.trim());
      const point = pair.map(Number);
      if (!pair.every(x => x.length) || !validPoint(point)) {
        input.setCustomValidity("Enter latitude, longitude");
        input.reportValidity();
        return;
      }
      entries.push([key, point]);
    }
    savePreferences(entries);
  });
  details.append(form);
  return details;
}
class TravelConnection extends HTMLElement {
  connectedCallback() {
    this.refresh();
    routeVisibility.observe(this);
  }
  disconnectedCallback() {
    routeVisibility.unobserve(this);
    visibleConnections.delete(this);
  }
  refresh() {
    const {from, to} = this;
    const choices = modeChoices(from, to);
    const key = routeModeKey(from, to);
    this.modeKey = key;
    const savedMode = preference(key);
    if (savedMode === "unplanned") choices.set("unplanned", pendingTransfer);
    this.modeId = choices.has(savedMode) ? savedMode : choices.has("unplanned") ? "unplanned" : choiceFor(to);
    const mode = choices.get(this.modeId);
    const a = routePoint(from), b = routePoint(to);
    this.flight = this.modeId === "plan" && to.time?.mode?.icons.includes("airport");
    this.query = a && b && mode.costing ? routeQuery(a, b, mode) : null;
    this.queryKey = this.query && [mode.costing, a.join(","), b.join(",")].join("|");
    this.result = this.queryKey && cachedRoute(this.queryKey);
    this.failed = false;
    const icons = document.createElement("span");
    icons.className = "leg-icons";
    for (const icon of mode.icons || [mode.icon]) icons.append(createTravelIcon(icon));
    const heading = document.createElement("div");
    heading.className = "leg-heading";
    let routeDetail;
    if (choices.size === 1) heading.append(mode.label);
    else {
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Transport from " + placeName(from) + " to " + placeName(to));
      for (const [id, option] of choices) {
        // Let station names wrap outside the single-line transport picker.
        const [label, ...details] = option.label.split(" · ");
        select.add(new Option(option.icon === "transfer" ? "Transfer" : label, id));
        if (id === this.modeId) routeDetail = details.join(" · ");
      }
      select.value = this.modeId;
      select.addEventListener("change", () => {
        savePreferences([[key, select.value]]);
        this.querySelector("select")?.focus({preventScroll:true});
      });
      heading.append(select);
    }
    const destination = document.createElement("span");
    destination.className = "leg-destination";
    destination.textContent = placeName(to);
    heading.append(to.transfer && !to.placeType ? " → " : " to ", destination);
    const chinese = document.createElement("div");
    chinese.className = "leg-destination-zh";
    chinese.lang = "zh-Hans";
    chinese.textContent = destinationZh(to, mode, this.modeId);
    this.estimate = document.createElement("strong");
    this.estimate.setAttribute("role","status");
    const summary = document.createElement("div");
    summary.className = "leg-summary";
    summary.append(this.estimate);
    this.warning = document.createElement("span");
    this.warning.className = "short";
    this.warning.setAttribute("role", "status");
    this.accessNote = document.createElement("small");
    this.replaceChildren(icons, heading, chinese);
    if (routeDetail) {
      const detail = document.createElement("span");
      detail.textContent = routeDetail;
      this.append(detail);
    }
    this.append(summary, this.warning);
    if (a && b && mode.directions && !this.flight && !to.indoor) {
      const link = document.createElement("a");
      link.textContent = "Directions";
      link.setAttribute("aria-label", "Directions to " + placeName(to));
      link.href = directionsUrl(a, b, mode.directions);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      summary.append(link);
    }
    this.retry = document.createElement("button");
    this.retry.type = "button";
    this.retry.className = "route-retry";
    this.retry.onclick = () => {
      this.result = null;
      this.failed = false;
      this.showEstimate();
      loadVisibleRoutes();
    };
    this.append(this.retry, this.accessNote);
    if ((!from.point && !from.routeStay?.point) || (!to.point && !to.routeStay?.point)) {
      this.append(locationEditor(from, to));
    }
    this.showEstimate();
    if (visibleConnections.has(this)) loadVisibleRoutes();
  }
  showEstimate() {
    const {from,to} = this;
    const start = plannedTime(from).depart, end = plannedTime(to).arrive;
    const departure = minuteOfDay(start), arrival = minuteOfDay(end);
    let text;
    if (this.result) {
      const miles = (this.result.km / 1.609344).toFixed(2);
      text = routeMinutes(this.result.minutes) + " · " + miles + " mi";
      this.estimate.title = "Estimated travel time along the mapped route";
    } else if (this.failed) text = "Route unavailable";
    else if (this.query) text = "Calculating";
    else if (this.modeId === "unplanned") text = "Choose transport";
    else if (this.modeId === "plan" && to.time.duration) text = to.time.duration.replace(/^≈/, "");
    else if (!routePoint(from) || !routePoint(to)) text = "Location needed";
    else text = "Check timetable";
    this.estimate.textContent = text;
    this.accessNote.hidden = !(this.result && (this.modeId === "taxi" || this.result.walkMinutes || this.result.roadOnly));
    if (!this.accessNote.hidden) {
      const {walkMinutes, roadOnly} = this.result;
      const access = roadOnly ? "Road time only. Access walk unverified. " :
        (walkMinutes ? "Includes " + routeMinutes(walkMinutes) + " walking. " : "");
      this.accessNote.textContent = access + (this.modeId === "taxi" ? "Pickup wait and live traffic excluded." : "");
    }
    this.retry.hidden = !(this.failed || this.result?.roadOnly);
    this.retry.textContent = this.result?.roadOnly ? "Retry access walk" : "Retry";
    const gap = !this.flight && departure !== null && arrival !== null ? arrival - departure : null;
    let needed = this.result?.minutes;
    if (this.modeId === "plan" && to.time.duration) {
      const match = /^≈?(?:(\d+)h\s*)?(?:(\d+)\s*(?:min|m))?$/.exec(to.time.duration);
      if (match) needed = Number(match[1] || 0) * 60 + Number(match[2] || 0);
    }
    let warning = "";
    if (gap !== null && gap < 0) warning = "⚠ " + -gap + " min overlap";
    else if (gap !== null && needed > gap) warning = "⚠ " + (needed - gap) + " min short";
    this.warning.textContent = warning;
  }
}
customElements.define("travel-connection", TravelConnection);
function itineraryLeg(from, to) {
  const leg = document.createElement("travel-connection");
  leg.className = "travel-leg";
  leg.from = from;
  leg.to = to;
  return leg;
}
