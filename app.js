(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const input = $("#file-input");
  const welcome = $("#welcome");
  const workspace = $("#workspace");
  const calendar = $("#calendar");
  const eventsList = $("#events-list");
  const colors = { green: "#245b47", terra: "#c77954" };
  const state = {
    events: [],
    days: new Map(),
    selectedDay: null,
    visibleMonth: null,
    map: null,
    mapLoaded: false,
    markers: [],
    toastTimer: null,
  };

  const dateKey = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  function parseDate(value) {
    if (value == null || value === "") return null;
    if (typeof value === "number") {
      const millis = value > 1e12 ? value : value * 1000;
      const date = new Date(millis);
      return Number.isNaN(date.getTime()) ? null : date;
    }
    if (typeof value !== "string") return null;
    const numeric = /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : null;
    if (numeric !== null) return parseDate(numeric);
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function numberCoordinate(value, divisor = 1) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed / divisor : null;
  }

  function geoString(value) {
    if (typeof value !== "string") return null;
    const match = value.trim().match(/^(?:geo:\s*)?([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s*°?\s*,\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s*°?$/i);
    if (!match) return null;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    return validCoordinates(lat, lng) ? { lat, lng } : null;
  }

  function validCoordinates(lat, lng) {
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  }

  function coordinates(value) {
    if (typeof value === "string") return geoString(value);
    if (!value || typeof value !== "object") return null;
    const pairs = [
      ["latitudeE7", "longitudeE7", 1e7],
      ["latE7", "lngE7", 1e7],
      ["latitude", "longitude", 1],
      ["lat", "lng", 1],
      ["lat", "lon", 1],
    ];
    for (const [latKey, lngKey, divisor] of pairs) {
      if (value[latKey] == null || value[lngKey] == null) continue;
      const lat = numberCoordinate(value[latKey], divisor);
      const lng = numberCoordinate(value[lngKey], divisor);
      if (validCoordinates(lat, lng)) return { lat, lng };
    }
    for (const key of ["geo", "placeLocation", "location", "latLng", "coordinates", "point", "start", "end", "startLocation", "endLocation", "center"]) {
      const nested = value[key];
      if (key === "coordinates" && Array.isArray(nested) && nested.length >= 2) {
        const lng = Number(nested[0]);
        const lat = Number(nested[1]);
        if (validCoordinates(lat, lng)) return { lat, lng };
      }
      const parsed = coordinates(nested);
      if (parsed) return parsed;
    }
    return null;
  }

  function timelinePathPoints(value) {
    const path = Array.isArray(value) ? value : Array.isArray(value?.points) ? value.points : [];
    return path.flatMap((point) => {
      const latlng = coordinates(point);
      return latlng ? [{ latlng, date: parseDate(point.time || point.timestamp) }] : [];
    });
  }

  function centerOf(points) {
    if (!points.length) return null;
    return {
      lat: points.reduce((sum, point) => sum + point.lat, 0) / points.length,
      lng: points.reduce((sum, point) => sum + point.lng, 0) / points.length,
    };
  }

  function formatPlaceType(value) {
    if (/^unknown(?:_.*)?$/i.test(String(value || ""))) return "Place visit";
    return formatActivity(value || "Place visit");
  }

  function locationFromSegment(segment, side) {
    const raw = side === "start" ? segment.startLocation : segment.endLocation;
    return coordinates(raw) || geoString(raw);
  }

  function toEvent({ kind, date, end, latlng, title, subtitle = "", accuracy = null, source = "" }) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
    return {
      kind,
      date,
      end: end instanceof Date && end > date ? end : null,
      latlng: latlng && validCoordinates(latlng.lat, latlng.lng) ? latlng : null,
      title: String(title || (kind === "place" ? "Place visit" : "Location point")).trim(),
      subtitle: String(subtitle || "").trim(),
      accuracy: accuracy != null && accuracy !== "" && Number.isFinite(Number(accuracy)) ? Number(accuracy) : null,
      source,
    };
  }

  function parseRecords(data) {
    const records = Array.isArray(data) ? data : data.locations;
    if (!Array.isArray(records)) return [];
    return records.flatMap((record) => {
      const latlng = coordinates(record);
      const date = parseDate(record.timestamp || record.timestampMs || record.time);
      if (!latlng || !date) return [];
      const event = toEvent({
        kind: "record",
        date,
        latlng,
        title: "Location recorded",
        accuracy: Number(record.accuracy),
        source: "record",
      });
      return event ? [event] : [];
    });
  }

  function parseSemanticObjects(data) {
    const objects = Array.isArray(data) ? data : data.timelineObjects || data.timeline;
    if (!Array.isArray(objects)) return [];
    const events = [];
    for (const object of objects) {
      if (!object || typeof object !== "object") continue;
      const visit = object.placeVisit;
      if (visit) {
        const loc = visit.location || {};
        const date = parseDate(visit.duration?.startTimestamp || visit.duration?.startTimestampMs);
        const end = parseDate(visit.duration?.endTimestamp || visit.duration?.endTimestampMs);
        const event = toEvent({
          kind: "place",
          date,
          end,
          latlng: coordinates(loc),
          title: loc.name || loc.address || "Place visit",
          subtitle: [loc.name && loc.address, visit.location?.placeId && `Place ID ${visit.location.placeId}`].filter(Boolean).join(" · "),
          source: "visit",
        });
        if (event) events.push(event);
      }
      const activity = object.activitySegment;
      if (activity) {
        const start = parseDate(activity.duration?.startTimestamp || activity.duration?.startTimestampMs);
        const end = parseDate(activity.duration?.endTimestamp || activity.duration?.endTimestampMs);
        const type = activity.activityType || activity.activities?.[0]?.activityType || "Movement";
        const startLoc = locationFromSegment(activity, "start");
        const endLoc = locationFromSegment(activity, "end");
        const path = activity.simplifiedRawPath?.points || activity.waypointPath?.waypoints || [];
        const points = path.map((point) => coordinates(point)).filter(Boolean);
        const main = startLoc || points[0] || endLoc;
        if (start) {
          const event = toEvent({
            kind: "activity",
            date: start,
            end,
            latlng: main,
            title: formatActivity(type),
            subtitle: startLoc && endLoc ? "Movement between recorded locations" : "",
            source: "activity",
          });
          if (event) {
            event.path = points.length > 1 ? points : [startLoc, endLoc].filter(Boolean);
            events.push(event);
          }
        }
      }
    }
    return events;
  }

  function parseSemanticSegments(data) {
    const segments = Array.isArray(data) ? data : data.semanticSegments;
    if (!Array.isArray(segments)) return [];
    const events = [];
    for (const segment of segments) {
      if (!segment || typeof segment !== "object") continue;
      const pathPoints = timelinePathPoints(segment.timelinePath || segment.visit?.timelinePath || segment.activity?.timelinePath);
      const path = pathPoints.map((point) => point.latlng);
      const visit = segment.visit;
      if (visit) {
        const candidate = visit.topCandidate || visit.candidate || {};
        const place = candidate.placeLocation || visit.placeLocation;
        const latlng = coordinates(place) || coordinates(candidate) || coordinates(visit) || centerOf(path);
        const date = parseDate(segment.startTime || visit.startTime);
        const end = parseDate(segment.endTime || visit.endTime);
        const event = toEvent({
          kind: "place",
          date,
          end,
          latlng,
          title: candidate.placeName || visit.placeName || formatPlaceType(candidate.semanticType),
          subtitle: candidate.semanticType && !/^unknown(?:_.*)?$/i.test(candidate.semanticType)
            ? formatPlaceType(candidate.semanticType)
            : "",
          source: "visit",
        });
        if (event) events.push(event);
      }
      const activity = segment.activity;
      if (activity) {
        const candidate = activity.topCandidate || {};
        const start = parseDate(segment.startTime || activity.startTime);
        const end = parseDate(segment.endTime || activity.endTime);
        const startLoc = coordinates(activity.start) || coordinates(activity.startLocation);
        const endLoc = coordinates(activity.end) || coordinates(activity.endLocation);
        const points = path.length ? path : [startLoc, endLoc].filter(Boolean);
        const event = toEvent({
          kind: "activity",
          date: start,
          end,
          latlng: startLoc || points[0] || endLoc,
          title: formatActivity(candidate.type || activity.activityType || "Movement"),
          subtitle: candidate.type ? `Activity · ${candidate.type}` : "",
          source: "activity",
        });
        if (event) {
          event.path = points.length > 1 ? points : [startLoc, endLoc].filter(Boolean);
          events.push(event);
        }
      }
      if (pathPoints.length && !visit && !activity) {
        const points = pathPoints.map(({ latlng, date }) => {
          if (!date) return null;
          return toEvent({ kind: "record", date, latlng, title: "Location recorded", source: "record" });
        }).filter(Boolean);
        for (const point of points) events.push(point);
      }
    }
    return events;
  }

  function formatActivity(value) {
    const label = String(value || "Movement").replace(/_/g, " ").toLowerCase();
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  function parseData(data) {
    if (Array.isArray(data)) {
      return parseSemanticObjects(data).concat(parseSemanticSegments(data), parseRecords(data));
    }
    if (!data || typeof data !== "object") return [];
    let parsed = [];
    if (Array.isArray(data.locations)) parsed = parsed.concat(parseRecords(data));
    if (Array.isArray(data.timelineObjects) || Array.isArray(data.timeline)) parsed = parsed.concat(parseSemanticObjects(data));
    if (Array.isArray(data.semanticSegments)) parsed = parsed.concat(parseSemanticSegments(data));
    if (parsed.length) return parsed;
    return parseRecords(data);
  }

  function deduplicate(events) {
    const seen = new Set();
    return events.filter((event) => {
      const point = event.latlng ? `${event.latlng.lat.toFixed(5)},${event.latlng.lng.toFixed(5)}` : "";
      const key = `${event.kind}|${event.date.toISOString()}|${point}|${event.title}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).sort((a, b) => a.date - b.date);
  }

  async function readFiles(files) {
    let added = [];
    const errors = [];
    for (const file of files) {
      if (!file.name.toLowerCase().endsWith(".json") && file.type !== "application/json") {
        errors.push(`${file.name}: not a JSON file`);
        continue;
      }
      try {
        const parsed = parseData(JSON.parse(await file.text()));
        if (!parsed.length) errors.push(`${file.name}: no supported timeline data found`);
        else added = added.concat(parsed);
      } catch (error) {
        errors.push(`${file.name}: could not read valid JSON (${error.message})`);
      }
    }
    if (added.length) {
      state.events = deduplicate(state.events.concat(added));
      buildDays();
      showWorkspace();
      if (!state.selectedDay || !state.days.has(state.selectedDay)) {
        const latest = [...state.days.keys()].sort().at(-1);
        if (latest) selectDay(latest);
      } else {
        renderCalendar();
        renderDay();
        drawMap();
      }
      const message = `${added.length.toLocaleString()} timeline items loaded${errors.length ? `; ${errors.length} file${errors.length === 1 ? "" : "s"} skipped` : ""}.`;
      showToast(message);
    }
    if (errors.length) showToast(errors.join(" · "));
  }

  function buildDays() {
    state.days.clear();
    for (const event of state.events) {
      const key = dateKey(event.date);
      if (!state.days.has(key)) state.days.set(key, []);
      state.days.get(key).push(event);
    }
    for (const events of state.days.values()) events.sort((a, b) => a.date - b.date);
    const years = [...new Set([...state.days.keys()].map((key) => key.slice(0, 4)))].sort();
    const select = $("#year-select");
    const previous = select.value;
    select.replaceChildren(...years.map((year) => {
      const option = document.createElement("option");
      option.value = year;
      option.textContent = year;
      return option;
    }));
    select.value = years.includes(previous) ? previous : years.at(-1);
    $("#total-days").textContent = state.days.size.toLocaleString();
    $("#total-places").textContent = state.events.filter((event) => event.kind === "place").length.toLocaleString();
    const selected = state.selectedDay && state.days.has(state.selectedDay) ? state.selectedDay : [...state.days.keys()].sort().at(-1);
    state.visibleMonth = selected ? new Date(`${selected}T12:00:00`) : new Date();
  }

  function showWorkspace() {
    welcome.classList.add("hidden");
    workspace.classList.remove("hidden");
    if (!state.map && window.maplibregl) {
      state.map = new maplibregl.Map({
        container: "map",
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [0, 20],
        zoom: 2,
        attributionControl: false,
      });
      state.map.addControl(new maplibregl.NavigationControl(), "bottom-right");
      state.map.once("load", () => {
        state.mapLoaded = true;
        $("#map-fallback").classList.add("hidden");
        drawMap();
      });
      state.map.on("error", () => {
        if (!state.mapLoaded) $("#map-fallback").classList.remove("hidden");
      });
    } else if (!window.maplibregl) {
      $("#map-fallback").classList.remove("hidden");
    }
    if (state.map) setTimeout(() => state.map.resize(), 50);
  }

  function renderCalendar() {
    if (!state.visibleMonth) return;
    const year = state.visibleMonth.getFullYear();
    const month = state.visibleMonth.getMonth();
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(year, month + 1, 0).getDate();
    $("#month-label").textContent = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    calendar.replaceChildren();
    for (let index = 0; index < 42; index += 1) {
      const dayNumber = index - offset + 1;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "calendar-day";
      if (dayNumber < 1 || dayNumber > count) {
        button.classList.add("outside");
        button.setAttribute("aria-hidden", "true");
      } else {
        const key = dateKey(new Date(year, month, dayNumber));
        button.textContent = String(dayNumber);
        button.setAttribute("role", "gridcell");
        button.setAttribute("aria-label", new Date(year, month, dayNumber).toLocaleDateString(undefined, { dateStyle: "full" }));
        if (state.days.has(key)) {
          button.classList.add("has-data");
          button.addEventListener("click", () => selectDay(key));
        } else {
          button.disabled = true;
          button.tabIndex = -1;
        }
        if (key === state.selectedDay) {
          button.classList.add("selected");
          button.setAttribute("aria-selected", "true");
        }
      }
      calendar.append(button);
    }
  }

  function renderDay() {
    const key = state.selectedDay;
    const events = state.days.get(key) || [];
    const date = key ? new Date(`${key}T12:00:00`) : null;
    const formatted = date ? date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : "Select a day";
    $("#selected-date").textContent = date ? date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) : "Select a day";
    $("#day-title").textContent = formatted;
    const places = events.filter((event) => event.kind === "place").length;
    const movements = events.filter((event) => event.kind === "activity").length;
    const records = events.filter((event) => event.kind === "record").length;
    $("#selected-day-summary").textContent = `${places} place${places === 1 ? "" : "s"} · ${movements} movement${movements === 1 ? "" : "s"} · ${records} location point${records === 1 ? "" : "s"}`;
    $("#day-count").textContent = events.length ? `${events.length.toLocaleString()} items` : "";
    eventsList.replaceChildren();
    if (!events.length) {
      const empty = document.createElement("div");
      empty.className = "empty-day";
      empty.textContent = "Choose a highlighted day in the calendar to see its places and movement.";
      eventsList.append(empty);
      return;
    }
    const displayEvents = aggregateRecords(events);
    for (const event of displayEvents) {
      const row = document.createElement("article");
      row.className = `timeline-event ${event.kind}`;
      const time = document.createElement("time");
      time.className = "event-time";
      time.dateTime = event.date.toISOString();
      time.textContent = event.date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
      const track = document.createElement("span");
      track.className = "event-track";
      const marker = document.createElement("span");
      marker.className = "event-marker";
      track.append(marker);
      const copy = document.createElement("div");
      copy.className = "event-copy";
      const title = document.createElement("div");
      title.className = "event-title";
      title.textContent = event.title;
      copy.append(title);
      if (event.subtitle) {
        const subtitle = document.createElement("div");
        subtitle.className = "event-subtitle";
        subtitle.textContent = event.subtitle;
        copy.append(subtitle);
      }
      const meta = document.createElement("div");
      meta.className = "event-meta";
      meta.textContent = event.end ? duration(event.date, event.end) : event.accuracy ? `±${Math.round(event.accuracy)} m` : "";
      row.append(time, track, copy, meta);
      eventsList.append(row);
    }
  }

  function aggregateRecords(events) {
    const sorted = events.slice().sort((a, b) => a.date - b.date);
    const result = [];
    let cluster = [];
    const flush = () => {
      if (!cluster.length) return;
      if (cluster.length > 2) {
        result.push({
          ...cluster[0],
          title: `${cluster.length} location records`,
          subtitle: `From ${cluster[0].date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} to ${cluster.at(-1).date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`,
          accuracy: null,
          clusterCount: cluster.length,
        });
      } else {
        result.push(...cluster);
      }
      cluster = [];
    };
    for (const event of sorted) {
      if (event.kind === "record") cluster.push(event);
      else {
        flush();
        result.push(event);
      }
    }
    flush();
    return result;
  }

  function duration(start, end) {
    const minutes = Math.max(1, Math.round((end - start) / 60000));
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
  }

  function drawMap() {
    if (!state.map || !state.mapLoaded) return;
    for (const marker of state.markers) marker.remove();
    state.markers = [];
    if (state.map.getLayer("timeline-path")) state.map.removeLayer("timeline-path");
    if (state.map.getSource("timeline-path")) state.map.removeSource("timeline-path");
    const events = state.days.get(state.selectedDay) || [];
    const points = [];
    const records = events.filter((event) => event.kind === "record" && event.latlng);
    const places = events.filter((event) => event.kind === "place" && event.latlng);
    const activities = events.filter((event) => event.kind === "activity");
    const paths = [];

    for (const event of activities) {
      const path = (event.path || []).filter(Boolean);
      if (path.length > 1) {
        paths.push({
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: path.map((point) => [point.lng, point.lat]) },
        });
        points.push(...path);
      } else if (event.latlng) {
        points.push(event.latlng);
      }
    }
    if (paths.length) {
      state.map.addSource("timeline-path", {
        type: "geojson",
        data: { type: "FeatureCollection", features: paths },
      });
      state.map.addLayer({
        id: "timeline-path",
        type: "line",
        source: "timeline-path",
        paint: {
          "line-color": colors.green,
          "line-width": 3,
          "line-opacity": .8,
          "line-dasharray": [2, 2],
        },
        layout: { "line-cap": "round", "line-join": "round" },
      });
    }
    for (const event of places) {
      const element = document.createElement("div");
      element.className = "place-marker";
      const marker = new maplibregl.Marker({ element, anchor: "center" })
        .setLngLat([event.latlng.lng, event.latlng.lat])
        .setPopup(new maplibregl.Popup({ offset: 9 }).setHTML(`<strong>${escapeHtml(event.title)}</strong><br>${escapeHtml(event.date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))}`))
        .addTo(state.map);
      state.markers.push(marker);
      points.push(event.latlng);
    }
    const sampledRecords = records.length > 500
      ? records.filter((_, index) => index % Math.ceil(records.length / 500) === 0)
      : records;
    for (const event of sampledRecords) {
      const element = document.createElement("div");
      element.className = "record-marker";
      const marker = new maplibregl.Marker({ element, anchor: "center" })
        .setLngLat([event.latlng.lng, event.latlng.lat])
        .setPopup(new maplibregl.Popup({ offset: 6 }).setText(`${event.date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}${event.accuracy ? ` · ±${Math.round(event.accuracy)} m` : ""}`))
        .addTo(state.map);
      state.markers.push(marker);
      points.push(event.latlng);
    }
    if (points.length) {
      if (points.length === 1) {
        state.map.flyTo({ center: [points[0].lng, points[0].lat], zoom: 15 });
      } else {
        const bounds = new maplibregl.LngLatBounds();
        for (const point of points) bounds.extend([point.lng, point.lat]);
        state.map.fitBounds(bounds, { padding: 48, maxZoom: 15 });
      }
    } else {
      state.map.flyTo({ center: [0, 20], zoom: 2 });
    }
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[char]);
  }

  function selectDay(key) {
    if (!state.days.has(key)) return;
    state.selectedDay = key;
    state.visibleMonth = new Date(`${key}T12:00:00`);
    $("#year-select").value = key.slice(0, 4);
    renderCalendar();
    renderDay();
    drawMap();
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.remove("hidden");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.add("hidden"), 5000);
  }

  input.addEventListener("change", (event) => {
    if (event.target.files?.length) readFiles([...event.target.files]);
    input.value = "";
  });
  $("#year-select").addEventListener("change", () => {
    const year = Number($("#year-select").value);
    const month = state.visibleMonth?.getMonth() || 0;
    state.visibleMonth = new Date(year, month, 1);
    renderCalendar();
  });
  $("#prev-month").addEventListener("click", () => {
    if (!state.visibleMonth) return;
    state.visibleMonth.setMonth(state.visibleMonth.getMonth() - 1);
    if ([...$("#year-select").options].some((option) => option.value === String(state.visibleMonth.getFullYear()))) {
      $("#year-select").value = String(state.visibleMonth.getFullYear());
    }
    renderCalendar();
  });
  $("#next-month").addEventListener("click", () => {
    if (!state.visibleMonth) return;
    state.visibleMonth.setMonth(state.visibleMonth.getMonth() + 1);
    if ([...$("#year-select").options].some((option) => option.value === String(state.visibleMonth.getFullYear()))) {
      $("#year-select").value = String(state.visibleMonth.getFullYear());
    }
    renderCalendar();
  });
  $("#fit-map").addEventListener("click", () => drawMap());
  $("#clear-data").addEventListener("click", () => {
    state.events = [];
    state.days.clear();
    state.selectedDay = null;
    workspace.classList.add("hidden");
    welcome.classList.remove("hidden");
    for (const marker of state.markers) marker.remove();
    state.markers = [];
    if (state.map?.getLayer("timeline-path")) state.map.removeLayer("timeline-path");
    if (state.map?.getSource("timeline-path")) state.map.removeSource("timeline-path");
    showToast("Timeline data cleared from this tab.");
  });
  let dragDepth = 0;
  window.addEventListener("dragenter", (event) => {
    event.preventDefault();
    dragDepth += 1;
    $("#drop-overlay").classList.remove("hidden");
  });
  window.addEventListener("dragover", (event) => event.preventDefault());
  window.addEventListener("dragleave", (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) $("#drop-overlay").classList.add("hidden");
  });
  window.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    $("#drop-overlay").classList.add("hidden");
    if (event.dataTransfer?.files?.length) readFiles([...event.dataTransfer.files]);
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") $("#drop-overlay").classList.add("hidden");
  });
})();
