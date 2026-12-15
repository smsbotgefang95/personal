// Each occurrence has its own local plan, including repeat visits to the same place.
const visitTimes = new WeakMap();
const visitsByTimeKey = new Map();
const visitTimeDialog = document.getElementById("visitTimeDialog");
const visitTimeForm = document.getElementById("visitTimeForm");
const visitTimeError = document.getElementById("visitTimeError");
const timeOptions = document.getElementById("visitTimeOptions");
const toggleTimeOptions = document.getElementById("toggleTimeOptions");
const timeFields = ["arrive", "depart"];
let editingVisit;
let activeTimeField;
let showAllTimeOptions = false;

function readVisitOverrides(key) {
  const overrides = {};
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    for (const field of timeFields) {
      if (stored && (stored[field] === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(stored[field]))) {
        overrides[field] = stored[field];
      }
    }
  } catch {}
  return overrides;
}
function registerVisitTimes(day, stops) {
  const occurrences = new Map();
  for (const stop of stops) {
    const group = day.timeline.includes(stop) ? "plan" : "added";
    const name = stop.labelEn || stop.en;
    const base = stateKey + ".visit-time." + day.id + "." + group + "." + encodeURIComponent(name);
    const ordinal = (occurrences.get(base) || 0) + 1;
    occurrences.set(base, ordinal);
    if (visitTimes.has(stop)) {
      visitsByTimeKey.get(visitTimes.get(stop).key).day = day;
      continue;
    }
    // Synced additions have stable IDs. Keep legacy keys until imported so
    // existing unsynced browser edits still resolve by name and occurrence.
    const key = group === "added" && stop.useVisitID
      ? stateKey + ".visit-time." + day.id + ".added-id." + encodeURIComponent(stop.id)
      : base + "." + ordinal;
    visitTimes.set(stop, {key, overrides:readVisitOverrides(key)});
    visitsByTimeKey.set(key, {day, stop});
  }
}
function plannedTime(stop) {
  return {...stop.time, ...visitTimes.get(stop)?.overrides};
}
function renderVisitTime(day, stop) {
  const control = document.createElement("span");
  control.className = "stop-time";
  control.dataset.visitKey = visitTimes.get(stop).key;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "time-chip";
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-controls", visitTimeDialog.id);
  button.addEventListener("click", () => openTimeEditor(day, stop, button));
  control.append(button, document.createElement("small"));
  updateVisitTime(control, stop);
  return control;
}
function updateVisitTime(control, stop) {
  const {arrive, depart} = plannedTime(stop);
  const start = displayClock(arrive), end = displayClock(depart);
  let range = "Add time";
  if (start && end) range = start + " – " + end;
  else if (start) range = "Arrive " + start;
  else if (end) range = "Depart " + end;
  const button = control.firstElementChild;
  button.textContent = range;
  button.setAttribute("aria-label", (stop.labelEn || stop.en) + " · " + range + " · Edit time");
  const duration = localDuration(arrive, depart);
  const stay = control.lastElementChild;
  stay.hidden = duration === "TBD";
  stay.textContent = stay.hidden ? "" : "· " + duration;
}
function clockInput(value) {
  return (value || "").replace("≈", "").replace("TBD", "");
}
function displayClock(value) {
  const clock = clockInput(value);
  if (!clock) return "";
  const [hour, minute] = clock.split(":");
  return (Number(hour) % 12 || 12) + ":" + minute + (Number(hour) < 12 ? " AM" : " PM");
}
// Keep the original bilingual plan and its synced visit identifiers unchanged.
function displayPlanClocks(text) {
  return text.replace(/\b(?:[01]\d|2[0-3]):[0-5]\d\b(?!\s*[AP]M\b)/gi, displayClock);
}
// Return null for an invalid entry so it can't be mistaken for a cleared field.
function parseClock(text) {
  const value = text.trim();
  if (!value) return "";
  const match = /^(\d{1,2})(?::?(\d{2}))?\s*(am|pm)?$/i.exec(value);
  if (!match) return null;
  let hour = Number(match[1]);
  const minutes = match[2] ?? "00";
  if (Number(minutes) >= 60 || hour >= 24) return null;
  if (match[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (match[3].toLowerCase() === "pm" ? 12 : 0);
  }
  return String(hour).padStart(2, "0") + ":" + minutes;
}
const halfHours = Array.from({length:48}, (_, i) =>
  String(Math.floor(i / 2)).padStart(2, "0") + (i % 2 ? ":30" : ":00"));

function highlightTimeOption(option, alignTop = false) {
  if (!option) return;
  timeOptions.querySelector(".active")?.classList.remove("active");
  option.classList.add("active");
  timeOptions.setAttribute("aria-activedescendant", option.id);
  const delta = option.getBoundingClientRect().top - timeOptions.getBoundingClientRect().top - timeOptions.clientTop;
  if (alignTop || delta < 0) timeOptions.scrollTop += delta;
  else if (delta + option.offsetHeight > timeOptions.clientHeight) {
    timeOptions.scrollTop += delta + option.offsetHeight - timeOptions.clientHeight;
  }
}
function showTimeOptions(field) {
  activeTimeField = field;
  const isEnd = field.name === "depart";
  const start = parseClock(visitTimeForm.elements.arrive.value);
  const value = parseClock(field.value);
  const choices = halfHours.filter(time => !isEnd || !start || time > start);
  for (const label of visitTimeForm.querySelectorAll(".time-fields label")) {
    label.classList.toggle("active", label.contains(field));
  }
  timeOptions.setAttribute("aria-label", isEnd ? "End time choices" : "Start time choices");
  timeOptions.removeAttribute("aria-activedescendant");
  timeOptions.replaceChildren();
  timeOptions.hidden = !choices.length;
  document.getElementById("noTimeOptions").hidden = Boolean(choices.length);
  const target = value || (isEnd && start ? start : "08:00");
  const suggested = choices.find(time => time >= target) || choices.at(-1);
  const suggestedIndex = choices.indexOf(suggested);
  const nearbyChoices = choices.slice(Math.max(0, suggestedIndex), Math.max(0, suggestedIndex) + 5);
  const visibleChoices = showAllTimeOptions ? choices : nearbyChoices;
  toggleTimeOptions.hidden = choices.length <= 5;
  toggleTimeOptions.textContent = showAllTimeOptions ? "Fewer times" : "More times";
  toggleTimeOptions.setAttribute("aria-expanded", String(showAllTimeOptions));
  for (const time of visibleChoices) {
    const option = document.createElement("div");
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", String(time === value));
    option.id = "visit-option-" + time.replace(":", "");
    option.dataset.time = time;
    option.textContent = displayClock(time);
    timeOptions.append(option);
    if (time === suggested) option.className = "active";
  }
  highlightTimeOption(timeOptions.querySelector(".active"), true);
}
toggleTimeOptions.addEventListener("click", () => {
  showAllTimeOptions = !showAllTimeOptions;
  showTimeOptions(activeTimeField);
});
function chooseTime(option) {
  if (!option) return;
  activeTimeField.value = displayClock(option.dataset.time);
  visitTimeError.hidden = true;
  // Keep the list available for both picks without opening a phone keyboard.
  showTimeOptions(visitTimeForm.elements.depart);
  if (!timeOptions.hidden) timeOptions.focus({preventScroll:true});
  else visitTimeForm.elements.depart.focus({preventScroll:true});
}
timeOptions.addEventListener("click", event => chooseTime(event.target.closest("[role=option]")));
timeOptions.addEventListener("keydown", event => {
  const active = timeOptions.querySelector(".active");
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    chooseTime(active);
    return;
  }
  const next = {
    ArrowDown:active?.nextElementSibling || active,
    ArrowUp:active?.previousElementSibling || active,
    Home:timeOptions.firstElementChild,
    End:timeOptions.lastElementChild
  }[event.key];
  if (next) {
    event.preventDefault();
    highlightTimeOption(next);
  }
});
for (const name of timeFields) {
  const field = visitTimeForm.elements[name];
  field.addEventListener("focus", () => showTimeOptions(field));
  field.addEventListener("input", () => showTimeOptions(field));
  field.addEventListener("blur", () => {
    const value = parseClock(field.value);
    if (value) field.value = displayClock(value);
  });
  field.addEventListener("keydown", event => {
    if (event.key === "ArrowDown" && !timeOptions.hidden) {
      event.preventDefault();
      timeOptions.focus({preventScroll:true});
    }
  });
}
function positionTimeEditor() {
  if (!visitTimeDialog.open || !editingVisit) return;
  const anchor = editingVisit.opener.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = (viewport?.offsetLeft || 0) + 8;
  const top = (viewport?.offsetTop || 0) + 8;
  const bottom = top + (viewport?.height || window.innerHeight) - 16;
  const right = left + (viewport?.width || window.innerWidth) - 16;
  visitTimeDialog.style.maxHeight = (bottom - top) + "px";
  const {height, width} = visitTimeDialog.getBoundingClientRect();
  const below = anchor.bottom + 5;
  const above = anchor.top - height - 5;
  const y = below + height <= bottom || above < top ? below : above;
  visitTimeDialog.style.top = Math.max(top, Math.min(y, bottom - height)) + "px";
  visitTimeDialog.style.left = Math.max(left, Math.min(anchor.left, right - width)) + "px";
}
new ResizeObserver(positionTimeEditor).observe(visitTimeDialog);
window.addEventListener("resize", positionTimeEditor);
window.addEventListener("scroll", event => {
  if (visitTimeDialog.open && !(event.target instanceof Node && visitTimeDialog.contains(event.target))) positionTimeEditor();
}, true);
window.visualViewport?.addEventListener("resize", positionTimeEditor);
window.visualViewport?.addEventListener("scroll", positionTimeEditor);
function openTimeEditor(day, stop, opener) {
  const time = plannedTime(stop);
  editingVisit = {day, stop, opener, initial:time};
  document.getElementById("visitTimePlace").textContent =
    [day.nav, stop.labelEn || stop.en, stop.labelZh || stop.zh].join(" · ");
  for (const field of timeFields) visitTimeForm.elements[field].value = displayClock(time[field]);
  document.getElementById("restoreVisitTime").hidden = !Object.keys(visitTimes.get(stop).overrides).length;
  visitTimeError.hidden = true;
  showAllTimeOptions = false;
  visitTimeDialog.showModal();
  const start = visitTimeForm.elements.arrive;
  const field = start.value && !visitTimeForm.elements.depart.value ? visitTimeForm.elements.depart : start;
  showTimeOptions(field);
  if (matchMedia("(pointer:fine)").matches) field.focus({preventScroll:true});
  positionTimeEditor();
}
function showTimeError(message) {
  visitTimeError.textContent = message;
  visitTimeError.hidden = false;
}
function applyVisitTimes(day, stop, overrides) {
  const record = visitTimes.get(stop);
  record.overrides = overrides;
  for (const control of document.querySelectorAll(".stop-time")) {
    if (control.dataset.visitKey === record.key) updateVisitTime(control, stop);
  }
  document.dispatchEvent(new CustomEvent("visit-times-changed", {detail:day}));
}
window.addEventListener("storage", event => {
  const visit = visitsByTimeKey.get(event.key);
  if (visit) applyVisitTimes(visit.day, visit.stop, readVisitOverrides(event.key));
});
function saveVisitTimes(overrides) {
  const {day, stop} = editingVisit;
  const {key} = visitTimes.get(stop);
  const time = {...stop.time, ...overrides};
  const start = clockInput(time.arrive), end = clockInput(time.depart);
  if (start && end && end <= start) {
    showTimeError("End must be later than start.");
    visitTimeForm.elements.depart.focus();
    return;
  }
  try {
    if (Object.keys(overrides).length) localStorage.setItem(key, JSON.stringify(overrides));
    else localStorage.removeItem(key);
  } catch {
    showTimeError("Couldn’t save in this browser.");
    return;
  }
  applyVisitTimes(day, stop, overrides);
  document.dispatchEvent(new Event("travel:edited"));
  visitTimeDialog.close();
}
visitTimeForm.addEventListener("submit", event => {
  event.preventDefault();
  const {stop, initial} = editingVisit;
  const overrides = readVisitOverrides(visitTimes.get(stop).key);
  for (const field of timeFields) {
    const input = visitTimeForm.elements[field];
    const value = parseClock(input.value);
    if (value === null) {
      showTimeError("Enter a time such as 1:10 PM.");
      input.focus();
      return;
    }
    if (value === clockInput(initial[field])) continue;
    if (value === clockInput(stop.time?.[field])) delete overrides[field];
    else overrides[field] = value || null;
  }
  saveVisitTimes(overrides);
});
visitTimeForm.addEventListener("input", () => { visitTimeError.hidden = true; });
document.getElementById("clearVisitTime").addEventListener("click", () => {
  for (const field of timeFields) visitTimeForm.elements[field].value = "";
  visitTimeError.hidden = true;
  showTimeOptions(visitTimeForm.elements.arrive);
});
document.getElementById("restoreVisitTime").addEventListener("click", () => saveVisitTimes({}));
document.getElementById("cancelVisitTime").addEventListener("click", () => visitTimeDialog.close());
visitTimeDialog.addEventListener("click", event => {
  if (event.target !== visitTimeDialog) return;
  const box = visitTimeDialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
    visitTimeDialog.close();
  }
});
visitTimeDialog.addEventListener("close", () => {
  editingVisit?.opener.focus({preventScroll:true});
  editingVisit = null;
});
