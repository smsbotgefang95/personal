// Same wire format as ios/tools/export-trip.mjs, with the open browser's edits.
// Called after renderDays has registered visit identities, including added places.
function buildTravelSnapshot() {
  const stayIDs = new Map(stays.map(stay => [stay, stay.city + "-" + stay.checkIn]));
  const coordinate = point => point ? {latitude: point[0], longitude: point[1]} : undefined;
  const waypoint = place => ({
    en: place.labelEn, zh: place.labelZh, coordinate: coordinate(place.point)
  });

  function placeNote(sight) {
    if (!sight?.photo) return;
    const key = stateKey + ".place-note." + sight.photo;
    if (typeof noteDrafts !== "undefined" && noteDrafts.has(key)) return noteDrafts.get(key);
    return localStorage.getItem(key) ?? undefined;
  }

  // The planned mode, duration and waypoints belong to one *ordered pair*.
  // A moved visit retains its clocks but does not carry its old leg with it.
  function leg(day, from, to) {
    const index = day.timeline.indexOf(to);
    const original = index > 0 && day.timeline[index - 1] === from;
    const key = "mode." + visitTimes.get(from).key + ">" + visitTimes.get(to).key;
    const selected = preference(key);
    if (selected && selected !== "plan" && modeChoices(from, to).has(selected)) {
      if (!original || selected !== choiceFor(to)) return {mode: routeModes[selected].label};
    }
    return original ? {planned: true, mode: to.time?.mode?.label, duration: to.time?.duration} : {};
  }

  function snapshotDay(day) {
    const entries = itineraryStops(day);
    const inbound = entries.map(({stop}, i) => i ? leg(day, entries[i - 1].stop, stop) : {});
    return {
      date: day.isoDate, city: day.city, area: day.area, tip: day.tip,
      flight: day.flight, lodgingNote: day.lodgingNote,
      note: saved[day.id]?.note, subheading: saved[day.id]?.subheading,
      visits: entries.map(({stop, key}, i) => {
        const {en, zh, labelEn, labelZh, entry, visitNote} = stop;
        const sight = stop.point ? sightDetails[labelEn || en] : undefined;
        const time = plannedTime(stop);
        return {
          id: day.id + ":" + key,
          en, zh, labelEn, labelZh, entry, visitNote, placeNote: placeNote(sight),
          kind: stop.placeType ?? (stop.transfer ? "break" : "sight"),
          transfer: !!stop.transfer, indoor: !!stop.indoor,
          stayID: stayIDs.get(stop.stay ?? stop.routeStay),
          coordinate: coordinate(routePoint(stop)),
          arrive: time.arrive, depart: time.depart,
          inboundMode: inbound[i].mode, duration: inbound[i].duration,
          before: inbound[i].planned ? (stop.mapBefore ?? []).map(waypoint) : [],
          after: inbound[i + 1]?.planned ? (stop.mapAfter ?? []).map(waypoint) : [],
          ticketURL: sight?.ticket, ticketLabel: sight?.ticketLabel
        };
      })
    };
  }

  return {
    schemaVersion: 1, id: "italy-2027", title: "Italy 2027",
    lodgingNote: saved.lodgingNote,
    stays: stays.map(stay => ({
      id: stayIDs.get(stay), name: stay.name, heading: stay.heading,
      address: stay.address, checkIn: stay.checkIn, checkOut: stay.checkOut,
      coordinate: coordinate(stay.point), notes: stay.notes, checkoutNotes: stay.checkoutNotes
    })),
    days: tripDays.map(snapshotDay)
  };
}
