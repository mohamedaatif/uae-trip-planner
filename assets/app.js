/* UAE Trip Planner v2
   Static app (GitHub Pages) + Firebase Realtime Database for live, shared state.
   All trip content (places, area guides, day plan) lives in Firebase under plans/<room>/
   so people and AI agents can change it without redeploying. data/seed.json is the
   offline fallback and the self-heal source if the room is ever wiped.
   Schema + agent rules: see AGENTS.md. */

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyA7soUnpicfi27MGv72jdkpqOKJgLDMEVc",
  authDomain: "dubai-trip-planner.firebaseapp.com",
  databaseURL: "https://dubai-trip-planner-default-rtdb.firebaseio.com",
  projectId: "dubai-trip-planner",
};
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";

/* ------------------------------------------------------------------ basics */
const params = new URLSearchParams(location.search);
const ROOM = (params.get("room") || "dubai-dec-2026").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "dubai-dec-2026";
const BASE = `plans/${ROOM}`;
const CACHE_KEY = `uaeTrip2:${ROOM}`;
const NAME_KEY = "uaeTrip2:name";
const SLOTS = ["morning", "afternoon", "evening"];
const SLOT_META = {
  morning: { label: "Morning", color: "var(--morning)" },
  afternoon: { label: "Afternoon", color: "var(--afternoon)" },
  evening: { label: "Evening", color: "var(--evening)" },
};
const DURATION = { morning: "Morning", afternoon: "Afternoon", "half-day": "Half day", "full-day": "Full day", evening: "Evening", "1-2h": "1–2 hrs" };

const EMIRATE_ORDER = ["Dubai", "Abu Dhabi", "Sharjah", "Hatta", "Desert", "Al Ain", "Fujairah", "Ras Al Khaimah", "Umm Al Quwain", "Al Dhafra"];
const AREA_GRAD = {
  Dubai: ["#0e7468", "#22a593"], "Abu Dhabi": ["#a8671a", "#e0a64a"], Sharjah: ["#2f5fb3", "#5a92e6"], Hatta: ["#3f7d3a", "#73ad64"],
  "Al Ain": ["#8a5a2b", "#c48d55"], Desert: ["#c2410c", "#f08a4b"], Fujairah: ["#0f6b8f", "#3ca3c9"], "Ras Al Khaimah": ["#6b4fb3", "#9e86e3"],
  "Umm Al Quwain": ["#1f7a8c", "#58abba"], "Al Dhafra": ["#a16207", "#d9a23a"], _: ["#5b6170", "#8b91a0"],
};
const VIBES = {
  culture: { label: "Culture", c: "#7c3aed" }, food: { label: "Food", c: "#c47f00" }, adventure: { label: "Adventure", c: "#dc2626" },
  nature: { label: "Nature", c: "#16a34a" }, scenic: { label: "Scenic", c: "#0284c7" }, shopping: { label: "Shopping", c: "#db2777" },
  fun: { label: "Fun", c: "#ea580c" }, relaxing: { label: "Relaxing", c: "#0d9488" },
};
const CATEGORIES = {
  museum: { one: "Museum", many: "Museums & galleries" }, heritage: { one: "Heritage site", many: "Heritage & old towns" },
  landmark: { one: "Landmark", many: "Landmarks & views" }, food: { one: "Restaurant / café", many: "Restaurants & cafés" },
  market: { one: "Souk / mall", many: "Souks & malls" }, outdoors: { one: "Outdoors", many: "Outdoors & nature" },
  tour: { one: "Tour / experience", many: "Tours & experiences" }, themepark: { one: "Attraction", many: "Theme parks & attractions" },
  show: { one: "Show / event", many: "Shows & events" }, wellness: { one: "Spa", many: "Spa & wellness" },
  wildlife: { one: "Wildlife", many: "Zoos & aquariums" },
};
const catOf = (p) => (p && CATEGORIES[p.category] ? CATEGORIES[p.category].one : "");
const WHO = { family: "Family", couple: "Couple", friends: "Friends" };
const LEGACY_VIBE = { rest: "relaxing", chill: "relaxing" };
const vibesOf = (p) => [...new Set((p && p.tags || []).map((t) => LEGACY_VIBE[t] || t).filter((t) => VIBES[t]))];
const whoOf = (p) => (p && p.tags || []).filter((t) => WHO[t]);
const vibeChips = (p, max = 9) => { const v = vibesOf(p); return v.length ? `<span class="vbs">${v.slice(0, max).map((t) => `<span class="vb" style="--c:${VIBES[t].c}">${VIBES[t].label}</span>`).join("")}${v.length > max ? `<span class="vb more">+${v.length - max}</span>` : ""}</span>` : ""; };
const vibeDots = (p) => vibesOf(p).map((t) => `<i class="vd" style="--c:${VIBES[t].c}" title="${VIBES[t].label}"></i>`).join("");
const AV_COLORS = ["#0e7468", "#c2410c", "#2f5fb3", "#6a54d1", "#b7791f", "#be185d", "#3f7d3a", "#0f6b8f"];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (typeof u === "string" && /^https?:\/\//i.test(u.trim()) ? u.trim() : "");
const slug = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 48);
const keyOf = (name) => slug(name) || "someone";
const clone = (o) => JSON.parse(JSON.stringify(o ?? null));
const arr = (v) => (Array.isArray(v) ? v.filter((x) => x != null) : v && typeof v === "object" ? Object.keys(v).sort((a, b) => a - b).map((k) => v[k]).filter((x) => x != null) : []);
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const avColor = (name) => AV_COLORS[hash(keyOf(name)) % AV_COLORS.length];
const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
const icon = (id, cls = "") => `<svg class="i ${cls}"><use href="#i-${id}"/></svg>`;

function isoParts(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return { y, m, d, wd: dt.getUTCDay(), dt };
}
function addDays(iso, n) { const { dt } = isoParts(iso); dt.setUTCDate(dt.getUTCDate() + n); return dt.toISOString().slice(0, 10); }
function diffDays(a, b) { return Math.round((isoParts(b).dt - isoParts(a).dt) / 864e5); }
function localISO(tz) { return new Intl.DateTimeFormat("en-CA", tz ? { timeZone: tz } : {}).format(new Date()); }
function dayLabel(iso, long) { const p = isoParts(iso); return long ? `${WD[p.wd]}, ${p.d} ${MON[p.m - 1]}` : `${WD[p.wd]} ${p.d}`; }
function ago(t) {
  if (!t) return "";
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)}d ago`;
  const d = new Date(t); return `${d.getDate()} ${MON[d.getMonth()]}`;
}

// Shared schedule for Timeline, Today and Map. Keep the plan's stop order.
const plannerViews = { plan: "Plan", today: "Today", timeline: "Timeline", map: "Map" };
let selectedDay = location.hash.split("/")[1];
function schedule(date) {
  const day = dayData(date), stops = [];
  for (const slot of SLOTS) {
    for (const id of day[slot]) {
      const p = place(id);
      if (!p) continue;
      const geo = !p.hidden && Number.isFinite(p.geo?.lat) && Number.isFinite(p.geo?.lng) ? p.geo : null;
      const timing = S.days[date]?.times?.[slot]?.[id];
      const arrival = S.trip.flights?.arrive;
      const landing = id === "g-arrive" && arrival?.date === date
        ? arrival.label?.match(/\b(?:[01]\d|2[0-3]):[0-5]\d\b/)?.[0] : "";
      const custom = typeof timing?.start === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(timing.start);
      const start = custom ? timing.start : landing || "";
      const duration = custom && Number.isInteger(timing.minutes) && timing.minutes > 0 && timing.minutes <= 720 ? timing.minutes : "";
      stops.push({id, p, slot, geo, start, duration, custom, number:stops.length+1});
    }
  }
  return {stops};
}
// Fold state belongs to this browser, never to the shared itinerary.
const foldsKey = "uae-folds:" + ROOM;
let folded;
try { folded = new Set(JSON.parse(localStorage.getItem(foldsKey) || "[]")); }
catch { folded = new Set(); }

function sectionMenu() {
  return `<select id="day-sections" aria-label="Show or hide sections across all days">
    <option value="">All days · Sections</option>
    <option value="hide-both">Collapse notes &amp; parking</option>
    <option value="show-both">Expand notes &amp; parking</option>
    <option value="hide-notes">Collapse all notes</option>
    <option value="show-notes">Expand all notes</option>
    <option value="hide-parking">Collapse all parking</option>
    <option value="show-parking">Expand all parking</option>
  </select>`;
}
function foldSection(date, kind, content) {
  if (!content) return "";
  const key = kind + "-" + date;
  const open = !folded.has(key);
  const label = kind === "notes" ? "Notes" : "Parking";
  return `<div class="day-section">
    <button class="fold-toggle" data-act="fold" aria-controls="${key}" aria-expanded="${open}"
      aria-label="${label} · ${dayLabel(date,true)}">${label}</button>
    <div id="${key}" ${open?"":"hidden"}>${content}</div>
  </div>`;
}
function applyFolds() {
  try { localStorage.setItem(foldsKey, JSON.stringify([...folded])); } catch {}
  for (const button of $$(".fold-toggle")) {
    const key = button.getAttribute("aria-controls");
    const panel = document.getElementById(key);
    const closed = folded.has(key);
    button.setAttribute("aria-expanded", String(!closed));
    if (panel.hidden === closed) continue;
    panel.hidden = closed;
    const note = $(".dnote",panel);
    if (!closed && note) autoGrow(note);
  }
}
document.addEventListener("change", e => {
  if (e.target.id !== "day-sections" || !e.target.value) return;
  const [action, kind] = e.target.value.split("-");
  for (const date of tripDates()) {
    for (const name of kind === "both" ? ["notes","parking"] : [kind]) {
      const key = name + "-" + date;
      if (action === "hide") folded.add(key);
      else folded.delete(key);
    }
  }
  e.target.value = "";
  applyFolds();
});

function planNotes(iso, raw) {
  const note = splitParking(raw);
  // Show parking lines in their own section, keeping the complete editable note intact.
  const preview = note.entries.length ? `<button class="note-preview" data-act="edit-note">${esc(note.text || "Edit notes and parking")}</button>` : "";
  return foldSection(iso,"notes",`${preview}<textarea class="dnote" data-fk="note:${iso}" data-date="${iso}" rows="2"
    aria-label="Notes for ${iso}" placeholder="Notes, timings, who's joining…">${esc(raw)}</textarea>${note.text?`<button class="clear-notes" data-act="clear-notes" data-date="${iso}">Clear notes</button>`:""}`);
}

function plannerNav() {
  return `<nav class="trip-nav" aria-label="Itinerary views">${Object.entries(plannerViews).map(([v,label]) =>
    `<button data-act="trip-view" data-mode="${v}" aria-pressed="${ui.view===v}">${label}</button>`).join("")}</nav>`;
}
function chooseDay(date) {
  const dates = tripDates();
  return `<div class="trip-picker">${[-1,0,1].map(dir => {
    const next = dates[dates.indexOf(date)+dir];
    return dir ? `<button class="btn" aria-label="${dir<0?"Previous":"Next"} day" data-act="trip-view" data-mode="${ui.view}" data-date="${next||""}" ${next?"":"disabled"}>${dir<0?"‹":"›"}</button>` :
      `<select aria-label="Trip day" id="trip-date">${dates.map(x=>`<option value="${x}" ${x===date?"selected":""}>${dayLabel(x,true)}</option>`).join("")}</select>`;
  }).join("")}</div>`;
}
function editTiming(date, index) {
  const stop = schedule(date).stops[index];
  if (!stop || !/^[\w-]+$/.test(stop.id)) return;
  const {id,p,start,duration,slot} = stop;
  openModal(`<h2>${esc(p.name)}</h2><p>${dayLabel(date,true)} · Dubai time · Shared with everyone</p>
    <form id="trip-time"><label>Start<input required type="time" name="start" value="${start}"></label>
    <label>Minutes here (optional)<input type="number" name="minutes" min="1" max="720" value="${duration}"></label>
    <div class="trip-actions"><button class="btn primary">Save</button>${stop.custom ? '<button type="button" class="btn" id="clear-time">Clear time</button>' : ""}<button type="button" class="btn" id="dismiss-time">Cancel</button></div></form>`, m=>{
    function save(value) {
      if (!dayData(date)[slot].includes(id)) return toast("Stop moved. Reopen the timeline.");
      closeModal();
      patch({[`days/${date}/times/${slot}/${id}`]: value}, `${value?"set":"reset"} timing for ${p.name} on ${dayLabel(date)}`, id);
    }
    $("#trip-time",m).onsubmit = e=>{
      e.preventDefault();
      const fields = new FormData(e.target);
      const minutes = Number(fields.get("minutes"));
      save({start:fields.get("start"), ...(minutes ? {minutes} : {})});
    };
    if (stop.custom) $("#clear-time",m).onclick = ()=>save(null);
    $("#dismiss-time",m).onclick = closeModal;
  });
}
const doneKey = (date,s) => `trip-done:${ROOM}:${date}:${s.slot}:${s.id}`;
// Restricted agent connectors can supply parking in a human-readable note line.
function splitParking(note) {
  const lines = [], entries = [];
  for (const line of String(note || "").split("\n")) {
    const match = /^Parking(?: \[([^\]]+)\])?:\s*([^|]+)\|\s*Waze:\s*([^|]+)(?:\|(.*))?$/i.exec(line.trim());
    if (!match || !match[2].trim() || !match[3].trim()) { lines.push(line); continue; }
    entries.push({area:match[1]?.trim(), name:match[2].trim(), waze:match[3].trim(), instructions:match[4]?.trim(), inline:true});
  }
  return {text:lines.join("\n").trim(),entries};
}
function parkingRecords(entity, label, date) {
  return Object.entries(entity?.parking || {}).flatMap(([key,record]) => {
    if (!record || typeof record.name !== "string" || !record.name.trim() ||
        typeof record.waze !== "string" || !record.waze.trim()) return [];
    return [{...record,area:record.area || label,key,date,inline:false}];
  });
}
function dayParking(date) {
  const day = S.days[date];
  const entries = [...parkingRecords(day,"Whole day",date), ...splitParking(day?.note).entries];
  // A day-specific plan replaces generic suggestions for the outing.
  if (entries.length) return entries;
  const seen = new Set();
  for (const slot of SLOTS) for (const id of arr(day?.[slot])) {
    const p = place(id);
    if (!p || p.hidden) continue;
    const area = areaGuideFor(p);
    for (const entity of [p,area]) {
      if (!entity || seen.has(entity)) continue;
      seen.add(entity);
      entries.push(...parkingRecords(entity,entity.name));
    }
  }
  return entries;
}
function parkingCards(entries, daily=false) {
  if (!entries.length) return "";
  return `<section class="parking" aria-label="Parking">${daily?"":'<h3><span aria-hidden="true">P</span> Parking</h3>'}
    ${entries.map(r=>{
      const q = encodeURIComponent(r.waze);
      const source = safeUrl(r.source);
      const edit = ui.view === "plan" && r.date && /^[a-zA-Z0-9_-]+$/.test(r.key);
      return `<div class="park-entry">
        ${edit?`<button class="park-edit" data-act="parking" data-date="${r.date}" data-key="${r.key}">Edit</button>`:""}
        <small>${esc(r.area || "Whole day")}</small>
        <strong>${esc(r.name)}</strong>
        ${r.instructions?`<p>${esc(r.instructions)}</p>`:""}
        <div class="park-query">Waze · <b>${esc(r.waze)}</b></div>
        <div class="park-actions">
          <a class="btn primary" href="https://www.waze.com/ul?q=${q}" target="_blank" rel="noopener noreferrer">Open Waze ↗</a>
          <button class="btn" data-act="copy-search" data-v="${esc(r.waze)}">Copy search</button>
          <a class="btn" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
          ${source?`<a href="${esc(source)}" target="_blank" rel="noopener noreferrer">Source ↗</a>`:""}
        </div></div>`;
    }).join("")}</section>`;
}
function parkingEditor(date,key) {
  if (!tripDates().includes(date) || (key && !/^[\w-]+$/.test(key))) return;
  const current = S.days[date]?.parking?.[key] || {};
  const field = (name,label,required=false)=>`<label>${label}<input type="text" name="${name}" value="${esc(current[name])}" ${required?'required pattern=".*\\S.*"':""}></label>`;
  openModal(`<h2>${key?"Edit":"Add"} parking</h2><p>${dayLabel(date,true)} · Leave the area blank for the whole day. Add another entry if you move the car.</p>
    <button class="btn" type="button" id="copy-parking-task">Copy request for AI</button>
    <form id="parking-form">${field("area","Area or stop")}${field("name","Where to park",true)}${field("waze","Exact Waze search",true)}
      <label>Instructions<textarea name="instructions" rows="3" placeholder="Entrance, fees, walking route or backup lot">${esc(current.instructions)}</textarea></label>
      <label>Source (optional)<input type="url" name="source" value="${esc(current.source)}"></label>
      <div class="trip-actions"><button class="btn primary">Save</button>
      <button class="btn" type="button" data-act="modal-close">Cancel</button>
      ${key?'<button class="btn" type="button" id="remove-parking">Remove</button>':""}</div>
    </form>`,m=>{
    $("#copy-parking-task",m).onclick = ()=>{
      const task = `Plan parking for ${date} in the UAE trip planner. Read the day and verify one convenient car park per driving area. Preserve existing notes and add or update one line per car park in the day note using this exact format:
Parking [Area]: Car park name | Waze: Exact search phrase | Entrance, fees, walk back, backup and source URL
For one lot all day, start with "Parking:" instead. Flag uncertainty and skip transit-only stops. Keep the itinerary unchanged.`;
      const fallback = ()=>prompt("Copy this request",task);
      if (!navigator.clipboard) fallback();
      else navigator.clipboard.writeText(task).then(()=>toast("Request copied"),fallback);
    };
    const form = $("#parking-form",m);
    async function save(record) {
      if (!canEdit()) return blocked();
      const id = key || crypto.randomUUID();
      if (await patch({[`days/${date}/parking/${id}`]:record},`${record?"updated":"removed"} parking for ${dayLabel(date)}`)) {
        if (form.isConnected) closeModal();
      }
    }
    form.onsubmit = e=>{
      e.preventDefault();
      const record = Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
      if (!record.name || !record.waze) return toast("Enter a parking location and Waze search.");
      if (record.source && !safeUrl(record.source)) return toast("Use an http or https source.");
      save(record);
    };
    if (key) $("#remove-parking",m).onclick = ()=>{ if (confirm("Remove this parking entry?")) save(null); };
  });
}

function renderJourney() {
  const dates = tripDates(), now = localISO("Asia/Dubai"), today = ui.view === "today", map = ui.view === "map";
  const date = !today && dates.includes(selectedDay) ? selectedDay : dates.includes(now) ? now : now < dates[0] ? dates[0] : dates.at(-1);
  selectedDay = date;
  const day = dayData(date), {stops} = schedule(date);
  const note = splitParking(day.note).text;
  const next = stops.find(s=>!localStorage.getItem(doneKey(date,s)));
  const route = routeUrl(date);
  return `${today ? `<div class="trip-eyebrow">${date===now?"Today in Dubai":now<date?"First day preview":"Trip complete · Last day"} · ${dayLabel(date,true)}</div>` : chooseDay(date)}
    <h1>${esc(day.title || dayLabel(date,true))}</h1>
    <div class="trip-actions">${dayHints(date).map(h=>`<span class="chip accent">${esc(h.text)}</span>`).join("")}
    <button class="btn" data-act="goto-day" data-date="${date}">Edit day</button>
    ${route?`<a class="btn" href="${esc(route)}" target="_blank" rel="noopener">Route in Google Maps ↗</a>`:""}</div>
    ${variants(S.days[date]).length ? variantLink(date) : ""}
    ${map?`<div id="trip-map" data-date="${date}"></div><p id="tile-status">Lines show stop order. Use Google Maps for roads. Stops without coordinates are listed below.</p>`:""}
    ${today && stops.length ? `<div class="trip-next"><div class="trip-eyebrow">${next?"Up next":"All stops complete"}</div>
      ${next?`<h2>${next.start ? next.start+" · " : ""}${esc(next.p.name)}</h2>
      ${!next.p.hidden?`<a class="btn primary" href="${esc(mapsUrl(next.p))}" target="_blank" rel="noopener">Directions ↗</a>`:""}`:""}
      </div>`:""}
    ${foldSection(date,"notes",note ? `<div class="trip-note">${esc(note)}</div>` : "")}
    ${foldSection(date,"parking",parkingCards(dayParking(date),true))}
    ${stops.map((s,i)=>{
      const {p,slot,number,start,duration,id} = s;
      const done = today && localStorage.getItem(doneKey(date,s));
      const clock = start ? `${start}${duration ? `<small>${duration} min</small>` : ""}` : "";
      const time = today || !canEdit()
        ? (clock ? `<span class="trip-clock">${clock}</span>` : "")
        : `<button class="trip-clock" data-act="timing" data-date="${date}" data-index="${i}" aria-label="Time for ${esc(p.name)}">${clock || "+ Time"}</button>`;
      return `<div class="trip-stop ${done?"complete":""}">
        ${map?`<button class="trip-num" data-act="pin" data-index="${i}" ${s.geo?"":"disabled"} aria-label="Locate stop ${number}">${number}</button>`:time}
        <div><small style="color:var(--${slot})">${SLOT_META[slot].label}${map && !s.geo?" · No pin":""}</small>
        <button class="trip-name" data-act="open" data-id="${esc(id)}">${esc(p.name)}</button>
        ${needsBooking(p)?`<button class="chip sand" data-view="bookings">${({todo:"To book",booked:"Booked",skip:"Skipped"})[bookingOf(id).status]||"Booking"}</button>`:""}
        ${!p.hidden?`<a href="${esc(mapsUrl(p))}" target="_blank" rel="noopener">Directions ↗</a>`:""}</div>
        ${today?`<button class="btn" data-act="done" data-date="${date}" data-index="${i}" aria-pressed="${!!done}">${done?"Undo":"Done"}</button>`:""}</div>`;
    }).join("") || "<p>No stops scheduled.</p>"}`;
}

let tripMap, pins = [];
function mountMap() {
  const box = $("#trip-map");
  // Keep the viewport and open popup across unrelated Firebase updates.
  if (box && tripMap) {
    const current = tripMap.getContainer();
    if (current.dataset.date === box.dataset.date && current.dataset.stops === JSON.stringify(schedule(box.dataset.date).stops)) {
      box.replaceWith(current);
      tripMap.invalidateSize();
      return;
    }
  }
  const previous = tripMap && [tripMap.getContainer().dataset.date,tripMap.getCenter(),tripMap.getZoom()];
  tripMap?.remove();
  tripMap = null;
  pins = [];
  if (!box) return;
  const {date} = box.dataset;
  const all = schedule(date).stops;
  box.dataset.stops = JSON.stringify(all);
  const stops = all.filter(s=>s.geo);
  if (!stops.length || !window.L) {
    box.textContent = stops.length ? "Map unavailable" : "No mapped stops for this day";
    box.style.height = "auto";
    return;
  }
  const map = tripMap = L.map(box,{scrollWheelZoom:false});
  const points = stops.map(s=>[s.geo.lat,s.geo.lng]);
  if (previous?.[0] === date) map.setView(previous[1],previous[2]);
  else map.fitBounds(points,{padding:[32,32],maxZoom:15});
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).on("tileerror",()=>{
    if (tripMap === map) $("#tile-status").textContent = "Some map tiles are unavailable. Use the directions links below.";
  }).addTo(map);
  L.polyline(points,{color:"#0e7468",weight:4,dashArray:"6 7"}).addTo(map);
  stops.forEach((s,i)=>{
    const marker = L.marker(points[i],{title:String(s.p.name),icon:L.divIcon({
      className:"trip-num",html:String(s.number),iconSize:[34,34]
    })}).addTo(map);
    pins[s.number-1] = marker.bindPopup(`<button class="trip-name" data-act="open" data-id="${esc(s.id)}">${esc(s.p.name)}</button>${s.start}`);
  });
}
function showTripView(view,date) {
  selectedDay = date || (ui.view==="today" ? undefined : selectedDay);
  setView(view);
}
document.addEventListener("change",e=>{
  if (e.target.id==="trip-date") showTripView(ui.view,e.target.value);
});
let lastDubaiDay = localISO("Asia/Dubai");
setInterval(()=>{
  const now = localISO("Asia/Dubai");
  if (now !== lastDubaiDay && ui.view==="today") scheduleRender();
  lastDubaiDay = now;
},60000);

/* ------------------------------------------------------------------ state */
const S = { meta: {}, trip: {}, catalog: {}, areas: {}, days: {}, bookings: {}, votes: {}, comments: {}, log: [], presence: {}, snapshots: null };
const ui = {
  view: (location.hash.replace("#", "") || "plan").split("/")[0],
  drawer: null, galleryIdx: 0,
  lib: { q: "", show: null }, libOpen: localStorage.getItem("uaeTrip2:lib") !== "0",
  ex: { q: "", emirate: "", tag: "", cat: "", show: "all" },
  drag: null, me: localStorage.getItem(NAME_KEY) || "",
};
if (![...Object.keys(plannerViews), "explore", "bookings", "activity"].includes(ui.view)) ui.view = "plan";

let fb = null;           // { db, api }
let mode = "connecting"; // connecting | live | offline | local
let seedCache = null;

async function loadSeed() {
  if (seedCache) return seedCache;
  const r = await fetch("data/seed.json", { cache: "no-cache" });
  seedCache = await r.json();
  return seedCache;
}
function saveCache() {
  clearTimeout(saveCache.t);
  saveCache.t = setTimeout(() => {
    try {
      const { meta, trip, catalog, areas, days, bookings, votes, comments } = S;
      if (locked) return;
      const timestamp = Date.now();
      localStorage.setItem(cacheKey(), JSON.stringify({meta, trip, catalog, areas, days, bookings, votes, comments, savedAt:timestamp}));
      savedAt = timestamp;
      cacheFailed = false;
    } catch { cacheFailed = true; }
    updateAccess();
  }, 150);
}

/* ------------------------------------------------------------------ derived */
const place = (id) => S.catalog[id] || null;
function tripDates() {
  const start = S.meta.startDate || "2026-12-13";
  const end = S.meta.endDate || "2027-01-03";
  const out = [];
  for (let d = start; d <= end && out.length < 60; d = addDays(d, 1)) out.push(d);
  return out;
}
function dayData(iso) {
  const d = S.days[iso] || {};
  return { title: d.title || "", note: d.note || "", hint: d.hint || "", morning: arr(d.morning), afternoon: arr(d.afternoon), evening: arr(d.evening) };
}
function placements(id) {
  const out = [];
  for (const iso of tripDates()) { const d = dayData(iso); for (const s of SLOTS) d[s].forEach((x, i) => { if (x === id) out.push({ date: iso, slot: s, idx: i }); }); }
  return out;
}
function photosOf(p) {
  if (!p) return [];
  const list = arr(p.photos).map((x) => (typeof x === "string" ? { url: x } : x)).filter((x) => safeUrl(x && x.url));
  if (safeUrl(p.photo) && !list.some((x) => x.url === p.photo || x.full === p.photo)) list.unshift({ url: p.photo });
  return list;
}
const cover = (p) => (photosOf(p)[0] || {}).url || "";
function needsBooking(p) { return !!(p && p.practical && (p.practical.bookAhead === true || p.practical.bookAhead === "true")); }
function bookingOf(id) { return S.bookings[id] || { status: "todo" }; }
function likesOf(id) { const v = S.votes[id] || {}; return Object.keys(v).filter((k) => v[k]).map((k) => (typeof v[k] === "string" ? v[k] : k)); }
function meLikes(id) { const v = S.votes[id] || {}; return !!v[keyOf(ui.me)]; }
function visiblePlaces() { return Object.values(S.catalog).filter((p) => p && p.id && !p.hidden); }
function blocks() { return Object.values(S.catalog).filter((p) => p && p.id && p.hidden).sort((a, b) => a.name.localeCompare(b.name)); }
function emirateRank(a) { const i = EMIRATE_ORDER.indexOf(a); return i < 0 ? 99 : i; }
function areaGuideFor(p) {
  if (!p) return null;
  if (p.areaId && S.areas[p.areaId]) return S.areas[p.areaId];
  return null;
}
function dayHints(iso) {
  const t = S.trip || {}; const p = isoParts(iso); const out = [];
  const fl = t.flights || {};
  for (const [k, f] of Object.entries(fl)) if (k !== "outbound" && f && f.date === iso) out.push({ cls: "accent", icon: "plane", text: f.label || "Flight" });
  const wh = (t.weekdayHints || {})[p.wd];
  if (wh) out.push({ cls: p.wd === 0 || p.wd === 6 ? "accent" : "", text: wh });
  const dh = dayData(iso).hint;
  if (dh) out.push({ cls: "sand", text: dh });
  return out;
}
function routeUrl(iso) {
  const d = dayData(iso); const raw = S.days[iso] || {};
  const pts = [];
  for (const s of SLOTS) for (const id of d[s]) { const p = place(id); if (p && !p.hidden && p.geo && isFinite(p.geo.lat) && isFinite(p.geo.lng)) pts.push(`${p.geo.lat},${p.geo.lng}`); }
  const uniq = pts.filter((x, i) => pts.indexOf(x) === i);
  if (!uniq.length) return "";
  // start from home (trip.home.mapsQuery) unless the day says otherwise (days/<d>/routeFrom: "<query>" | "none")
  const from = raw.routeFrom === "none" ? "" : raw.routeFrom || (S.trip && S.trip.home && S.trip.home.mapsQuery) || "";
  const dest = uniq[uniq.length - 1], via = uniq.slice(0, -1);
  if (!from && !via.length) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dest)}`;
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving${from ? "&origin=" + encodeURIComponent(from) : ""}&destination=${encodeURIComponent(dest)}${via.length ? "&waypoints=" + encodeURIComponent(via.join("|")) : ""}`;
}
function mapsUrl(p) {
  if (safeUrl(p.mapsUrl)) return p.mapsUrl;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + ", " + (p.neighborhood || p.area || "") + ", UAE")}`;
}
function countdown() {
  const t = S.trip || {}; const dates = tripDates();
  const today = localISO(); const todayDxb = localISO("Asia/Dubai");
  const outbound = (t.flights && t.flights.outbound && t.flights.outbound.date) || addDays(dates[0], -1);
  if (todayDxb >= dates[0] && todayDxb <= dates[dates.length - 1]) return `Day ${diffDays(dates[0], todayDxb) + 1} of ${dates.length}`;
  if (today < outbound) { const n = diffDays(today, outbound); return n === 1 ? "Flying tomorrow" : `Flying in ${n} days`; }
  if (today === outbound) return "Flying today";
  if (today < dates[0]) return "In transit";
  return "Trip complete";
}

/* ------------------------------------------------------------------ shortlist & fit */
const SLOT_FIT = {
  morning: { morning: 3, afternoon: 0, evening: -3 }, afternoon: { morning: 0, afternoon: 3, evening: -1 },
  "half-day": { morning: 2, afternoon: 2, evening: -2 }, "full-day": { morning: 2, afternoon: 0, evening: -4 },
  evening: { morning: -3, afternoon: -1, evening: 3 }, "1-2h": { morning: 1, afternoon: 1, evening: 1 },
};
function km(a, b) {
  const r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const hasGeo = (p) => p && p.geo && isFinite(p.geo.lat) && isFinite(p.geo.lng);
function placeDist(a, b) {
  if (hasGeo(a) && hasGeo(b)) return km(a.geo, b.geo);
  if (a.areaId && a.areaId === b.areaId) return 4;
  if (a.area === b.area) return a.area === "Dubai" ? 15 : 10;
  const near = [["Dubai", "Sharjah"], ["Dubai", "Desert"], ["Sharjah", "Desert"]];
  return near.some(([x, y]) => (a.area === x && b.area === y) || (a.area === y && b.area === x)) ? 30 : 120;
}
const likedIds = () => visiblePlaces().filter((p) => likesOf(p.id).length).map((p) => p.id);
const shortlist = () => likedIds().map(place).filter((p) => !placements(p.id).length);
function travelDay(iso) {
  const fl = (S.trip && S.trip.flights) || {};
  return Object.values(fl).some((x) => x && x.date === iso && x.blocksDay);
}
function fitFor(p, iso, slot) {
  if (!p || p.hidden || p.status === "closed") return null;
  const wd = isoParts(iso).wd, weekend = wd === 0 || wd === 6;
  const r = { date: iso, slot, score: 0, why: [], warn: [] };
  const sf = (SLOT_FIT[p.duration] || {})[slot] ?? 0;
  r.score += sf;
  if (sf >= 3) r.why.push(p.duration === "evening" ? "an evening place" : `best in the ${slot}`);
  else if (sf <= -2) r.warn.push(p.duration === "evening" ? "better in the evening" : "needs daylight hours");
  const d = dayData(iso);
  const here = d[slot].map(place).filter((x) => x && x.id !== p.id);
  const real = here.filter((x) => !x.hidden && x.id !== p.id), blk = here.filter((x) => x.hidden);
  if (!here.length) { r.score += 2; r.why.push("slot is free"); }
  else if (!real.length) { r.score += 1; r.why.push(`only “${blk[0].name}” there`); }
  else { r.score -= 2 * real.length; r.warn.push(`${real[0].name}${real.length > 1 ? ` +${real.length - 1}` : ""} already there`); }
  const others = SLOTS.flatMap((x) => d[x]).map(place).filter((x) => x && !x.hidden && x.id !== p.id);
  if (others.length) {
    let best = null;
    for (const o of others) { const dist = placeDist(p, o); if (!best || dist < best.d) best = { d: dist, o }; }
    if (best.d < 6) { r.score += 3; r.why.push(`near ${best.o.name}`); }
    else if (best.d < 20) { r.score += 1.5; r.why.push(`close to ${best.o.name}`); }
    else if (best.d > 60) { r.score -= 4; r.warn.push(`far from the day's plans (${best.o.area})`); }
  } else if (!["Dubai", "Sharjah"].includes(p.area)) r.score -= 1;
  else r.score += 0.5;
  if (travelDay(iso)) { r.score -= 8; r.warn.push("travel day"); }
  else if (S.trip && S.trip.flights) {
    const f = Object.values(S.trip.flights).find((x) => x && x.date === iso && x.slots);
    if (f && f.slots.includes(slot)) { r.score -= 8; r.warn.push(f.label || "flight"); }
  }
  if (whoOf(p).includes("family") && (weekend || slot === "evening")) { r.score += 1; r.why.push(weekend ? "weekend — whole family" : "evening — dad can come"); }
  if (wd === 5 && slot !== "evening") {
    if (p.area === "Sharjah" && ["museum", "heritage"].includes(p.category)) { r.score -= 6; r.warn.push("Sharjah museums open only 4–8pm on Fridays"); }
    if (p.areaId === "dubai-old" && p.category === "market" && slot === "morning") { r.score -= 4; r.warn.push("souks are shut Friday mornings"); }
  }
  if (p.id === "expo-city" && slot === "evening") { r.score -= 6; r.warn.push("Winter City evenings are Christmas-themed"); }
  r.score += Math.min(likesOf(p.id).length, 2) * 1.5;
  const pl = placements(p.id);
  if (pl.length) { r.score -= 3; r.warn.push(`already on ${dayLabel(pl[0].date)}`); }
  return r;
}
function bestSlots(p, n = 3) {
  const out = [];
  for (const iso of tripDates()) for (const sl of SLOTS) { const f = fitFor(p, iso, sl); if (f && !f.warn.some((w) => w === "travel day")) out.push(f); }
  return out.sort((a, b) => b.score - a.score).slice(0, n);
}
function fitLine(f) {
  if (!f) return "";
  if (f.warn.length && f.score < 2) return `<span class="fit bad">${icon("alert", "sm")}${esc(f.warn[0])}</span>`;
  return f.why.length ? `<span class="fit good">${icon("check", "sm")}${esc(f.why.slice(0, 2).join(" · "))}</span>` : "";
}
function likers(p, opts = {}) {
  const lk = likesOf(p.id);
  if (!lk.length) return "";
  const both = lk.length >= 2;
  return `<span class="likers ${both ? "both" : ""}" title="${esc(lk.join(", "))} want${lk.length === 1 ? "s" : ""} this">${lk.slice(0, 3).map((n) => `<span class="lav" style="background:${avColor(n)}">${esc(initials(n)[0])}</span>`).join("")}${both && !opts.compact ? `<span class="both-txt">${lk.length === 2 ? "Both" : lk.length} want it</span>` : ""}</span>`;
}
function fitButtons(id, fits) {
  if (!fits.length) return `<div class="muted" style="font-size:13px">No open slot fits well — pick a day below.</div>`;
  return fits.map((f) => `<button class="fitbtn" data-act="fit-add" data-id="${esc(id)}" data-date="${f.date}" data-slot="${f.slot}">
    <span class="fb-when"><b>${esc(dayLabel(f.date))}</b> · ${SLOT_META[f.slot].label}</span>
    <span class="fb-why ${f.why.length ? "" : "w"}">${esc((f.why.length ? f.why : f.warn).slice(0, 2).join(" · "))}</span>${icon("plus", "sm")}</button>`).join("");
}

/* ------------------------------------------------------------------ writes */
const me = () => ui.me || "Someone";
function setPathLocal(obj, path, val) {
  const ks = path.split("/"); let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== "object") o[ks[i]] = {}; o = o[ks[i]]; }
  if (val === null) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = val;
}
async function patch(paths, logText, logRef) {
  if (!canEdit()) { blocked(); return false; }
  const stamp = { "meta/updatedAt": fb ? fb.api.serverTimestamp() : Date.now(), "meta/updatedBy": me() };
  if (fb) {
    try { await fb.api.update(fb.api.ref(fb.db, BASE), { ...paths, ...stamp }); }
    catch (e) { toast("Couldn't save — " + (e.code || e.message)); return false; }
  } else {
    for (const [k, v] of Object.entries(paths)) setPathLocal(S, k, clone(v));
    S.meta.updatedAt = Date.now(); S.meta.updatedBy = me(); saveCache(); scheduleRender();
  }
  if (logText) addLog(logText, logRef);
  return true;
}
async function daysTxn(fn, logText, logRef) {
  if (!canEdit()) return blocked();
  const apply = (cur) => {
    const d = clone(cur || {});
    for (const iso of Object.keys(d)) for (const s of SLOTS) if (d[iso] && d[iso][s] != null) d[iso][s] = arr(d[iso][s]);
    const r = fn(d);
    return r === undefined ? d : r;
  };
  if (fb) {
    try {
      await fb.api.runTransaction(fb.api.ref(fb.db, `${BASE}/days`), (cur) => (cur == null && !Object.keys(S.days).length ? cur : apply(cur == null ? S.days : cur)));
      fb.api.update(fb.api.ref(fb.db, `${BASE}/meta`), { updatedAt: fb.api.serverTimestamp(), updatedBy: me() });
    } catch (e) { toast("Couldn't save — " + (e.code || e.message)); return; }
  } else {
    S.days = apply(S.days); S.meta.updatedAt = Date.now(); S.meta.updatedBy = me(); saveCache(); scheduleRender();
  }
  if (logText) addLog(logText, logRef);
}
function addLog(text, ref) {
  const entry = { at: fb ? fb.api.serverTimestamp() : Date.now(), by: me(), kind: "human", text };
  if (ref) entry.ref = ref;
  if (fb) fb.api.push(fb.api.ref(fb.db, `${BASE}/log`), entry).catch(() => {});
  else { S.log.push(entry); scheduleRender(); }
}
const slotName = (iso, slot) => `${dayLabel(iso)} · ${SLOT_META[slot].label.toLowerCase()}`;
function moveItem(id, from, to, idx) {
  const p = place(id); if (!p) return;
  daysTxn((d) => {
    d[to.date] = d[to.date] || {};
    let fromIdx = -1;
    if (from) {
      d[from.date] = d[from.date] || {};
      const a = arr(d[from.date][from.slot]);
      fromIdx = a[from.idx] === id ? from.idx : a.indexOf(id);
      if (fromIdx >= 0) a.splice(fromIdx, 1);
      d[from.date][from.slot] = a;
    }
    const t = arr(d[to.date][to.slot]);
    let i = idx == null ? t.length : idx;
    if (from && from.date === to.date && from.slot === to.slot && fromIdx >= 0 && fromIdx < i) i--;
    t.splice(Math.max(0, Math.min(i, t.length)), 0, id);
    d[to.date][to.slot] = t;
  }, from ? (from.date === to.date && from.slot === to.slot ? null : `moved ${p.name} to ${slotName(to.date, to.slot)}`) : `added ${p.name} to ${slotName(to.date, to.slot)}`, id);
}
function removeItem(id, date, slot, idx) {
  const p = place(id);
  daysTxn((d) => {
    if (!d[date]) return;
    const a = arr(d[date][slot]);
    const i = a[idx] === id ? idx : a.indexOf(id);
    if (i >= 0) a.splice(i, 1);
    d[date][slot] = a;
  }, `removed ${p ? p.name : id} from ${slotName(date, slot)}`, id);
  toast(`Removed ${p ? p.name : "item"}`, "Undo", () => moveItem(id, null, { date, slot }, idx));
}
const noteTimers = {};
const pendingDayFields = new Map();
function flushDayField(iso,field) {
  const key = iso + field;
  const draft = pendingDayFields.get(key);
  if (!draft) return;
  clearTimeout(noteTimers[key]);
  pendingDayFields.delete(key);
  if (draft.activeId !== S.days[iso]?.activeId) {
    toast("The active plan changed. Your edit was not saved.");
    return;
  }
  return patch({[`days/${iso}/${field}`]:draft.value || null});
}
function saveDayField(iso, field, value) {
  clearTimeout(noteTimers[iso + field]);
  pendingDayFields.set(iso + field,{value,activeId:S.days[iso]?.activeId});
  noteTimers[iso + field] = setTimeout(()=>flushDayField(iso,field),650);
}

/* ------------------------------------------------------------------ rendering */
let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; if (ui.drag) { scheduleRender.pending = true; return; } render(); });
}
function thumb(p, cls = "th") {
  const g = AREA_GRAD[p && !p.hidden ? p.area : "_"] || AREA_GRAD._;
  const url = cover(p);
  const ini = p ? (p.hidden ? initials(p.name).slice(0, 1) : initials(p.name)) : "?";
  return `<div class="${cls} ph" style="background-image:linear-gradient(135deg,${g[0]},${g[1]})">${ini}${url ? `<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" style="position:absolute;inset:0">` : ""}</div>`;
}
function avatar(name, extra = "") { return `<span class="av ${extra}" style="background:${avColor(name)}" title="${esc(name)}">${esc(initials(name))}</span>`; }
function statusChip(p) {
  if (!p) return "";
  if (p.status === "closed") return `<span class="chip bad">Closed</span>`;
  if (p.status === "check") return `<span class="chip warn">Check</span>`;
  return "";
}
function bookChip(p) {
  if (!needsBooking(p)) return "";
  const b = bookingOf(p.id).status;
  if (b === "booked") return `<span class="chip ok">${icon("check")}Booked</span>`;
  if (b === "skip") return "";
  return `<span class="chip sand">Book</span>`;
}

function render() {
  const main = $("#main");
  // preserve focus + scroll positions across re-render
  const ae = document.activeElement;
  const fk = ae && ae.dataset && ae.dataset.fk ? { k: ae.dataset.fk, v: ae.value, s: ae.selectionStart, e: ae.selectionEnd } : null;
  const scrolls = $$(".lib-list,.areas,.dr-scroll").map((el) => ({ sel: el.className.split(" ")[0], t: el.scrollTop, l: el.scrollLeft }));

  renderChrome();
  if (Object.hasOwn(plannerViews, ui.view)) {
    main.innerHTML = plannerNav() + sectionMenu() + (ui.view === "plan" ? renderPlan() : `<section class="journey">${renderJourney()}</section>`);
  }
  else if (ui.view === "explore") main.innerHTML = renderExplore();
  else if (ui.view === "bookings") main.innerHTML = renderBookings();
  else main.innerHTML = renderActivity();
  mountMap();
  if (ui.drawer) renderDrawer();

  for (const s of scrolls) { const el = $("." + s.sel); if (el) { el.scrollTop = s.t; el.scrollLeft = s.l; } }
  if (fk) {
    const el = $(`[data-fk="${CSS.escape(fk.k)}"]`);
    if (el) {
      if (el.previousElementSibling?.matches(".note-preview")) el.previousElementSibling.hidden = true;
      el.value = fk.v; el.focus(); try { el.setSelectionRange(fk.s, fk.e); } catch (e) {} }
  }
  updateAccess();
  $("#app").classList.remove("booting");
  if (ui.view === "plan") fitDayNotes();
}

function renderChrome() {
  updateAccess();
  const t = S.trip || {};
  const dates = tripDates();
  $("#tripTitle").textContent = t.title || "UAE Trip";
  $("#tripSub").textContent = t.subtitle || `${dayLabel(dates[0], true)} – ${dayLabel(dates[dates.length - 1], true)}`;
  $("#countdown").textContent = countdown();
  for (const b of $$("[data-view]")) b.classList.toggle("on", b.dataset.view === (Object.hasOwn(plannerViews,ui.view) ? "plan" : ui.view));
  const todo = bookingRows().filter((r) => r.status === "todo").length;
  const bb = $("#bookBadge"); bb.hidden = !todo; bb.textContent = todo;
  let mb = $("#bottomTabs [data-view=bookings] .badge");
  if (!mb) { mb = document.createElement("span"); mb.className = "badge"; $("#bottomTabs [data-view=bookings]").appendChild(mb); }
  mb.hidden = !todo; mb.textContent = todo;
  // presence
  const now = Date.now(); const seen = {};
  for (const v of Object.values(S.presence || {})) { if (!v || !v.name) continue; if (v.at && now - v.at > 20 * 60e3) continue; seen[keyOf(v.name)] = v.name; }
  $("#presence").innerHTML = Object.values(seen).filter((n) => keyOf(n) !== keyOf(ui.me)).slice(0, 5).map((n) => avatar(n, "live")).join("");
  $("#meBtn").innerHTML = ui.me ? `${avatar(ui.me)}<span class="nm">${esc(ui.me)}</span>` : `<span class="nm">Set name</span>`;
  const sb = $("#syncBtn");
  sb.className = "sync " + (mode === "live" ? "live" : mode === "local" ? "err" : "off");
  $("#syncText").textContent = mode === "live" ? "Live" : mode === "local" ? "Local only" : mode === "offline" ? "Reconnecting" : "Connecting";
  sb.title = mode === "live" ? `Live — synced with everyone in room “${ROOM}”` : mode === "local" ? "Can't reach the shared database. Changes stay on this device." : "Trying to reach the shared database…";
}

/* ---------- plan ---------- */
function renderPlan() {
  const dates = tripDates();
  const planned = new Set();
  for (const iso of dates) { const d = dayData(iso); for (const s of SLOTS) d[s].forEach((id) => { const p = place(id); if (p && !p.hidden) planned.add(id); }); }
  const lastBy = S.meta.updatedBy ? ` · last edit by ${esc(S.meta.updatedBy)} ${ago(S.meta.updatedAt)}` : "";
  return `
  <div class="view-head">
    <div><h1>Itinerary</h1><p>${dates.length} days · ${planned.size} places planned${lastBy}</p></div>
    <span class="spacer"></span>
    <button class="btn ghost sm lib-toggle" data-act="toggle-lib">${icon("panel", "sm")}${ui.libOpen ? "Hide places" : "Show places"}</button>
    <button class="btn sm primary event-add" data-act="event">${icon("plus","sm")}Add event</button>
  </div>
  <div class="plan ${ui.libOpen ? "" : "no-lib"}">
    ${ui.libOpen ? renderLib() : ""}
    <section>
      ${renderStrip(dates)}
      <div class="days">${dates.map((iso, i) => renderDay(iso, i)).join("")}</div>
    </section>
  </div>`;
}
function renderStrip(dates) {
  const today = localISO("Asia/Dubai");
  return `<div class="strip">${dates.map((iso, i) => {
    const p = isoParts(iso); const d = dayData(iso);
    const we = p.wd === 0 || p.wd === 6;
    return `${i && p.d === 1 ? `<span class="sd-mon">${MON[p.m - 1]}</span>` : ""}<button class="sd ${we ? "we" : ""} ${iso === today ? "today" : ""}" data-act="goto-day" data-date="${iso}" title="${esc(dayLabel(iso, true))}${d.title ? " — " + esc(d.title) : ""}">
      <span class="w">${WD[p.wd]}</span><span class="n">${p.d}</span>
      <span class="dots"><i class="${d.morning.length ? "m" : ""}"></i><i class="${d.afternoon.length ? "a" : ""}"></i><i class="${d.evening.length ? "e" : ""}"></i></span></button>`;
  }).join("")}</div>`;
}
function renderDay(iso, i) {
  const p = isoParts(iso); const d = dayData(iso);
  const we = p.wd === 0 || p.wd === 6; const today = iso === localISO("Asia/Dubai");
  const hints = dayHints(iso).map((h) => `<span class="chip ${h.cls}">${h.icon ? icon(h.icon) : ""}${esc(h.text)}</span>`).join("");
  const toBook = SLOTS.flatMap((s) => d[s]).map(place).filter((x) => x && needsBooking(x) && bookingOf(x.id).status === "todo");
  const route = routeUrl(iso);
  return `<article class="day ${we ? "we" : ""} ${today ? "today" : ""}" id="day-${iso}">
    <div class="dcol"><div class="w">${WD[p.wd]}</div><div class="n">${p.d}</div><div class="m">${MON[p.m - 1]}</div><div class="dn">Day ${i + 1}</div></div>
    <div class="dmain">
      <div class="dtop">
        <input class="dtitle" data-fk="title:${iso}" data-date="${iso}" value="${esc(d.title)}" placeholder="Name this day…" maxlength="80" aria-label="Day title">
        ${hints ? `<div class="dchips">${hints}</div>` : ""}
      </div>
      ${dayActions(iso)}
      ${variantLink(iso)}
      ${planNotes(iso,d.note)}
      ${foldSection(iso,"parking",parkingCards(dayParking(iso),true))}
      <div class="slots">${SLOTS.map((s) => renderSlot(iso, s, d[s])).join("")}</div>
      <div class="dfoot">
        <button class="park-edit" data-act="parking" data-date="${iso}">+ Parking</button>
        <button data-act="trip-view" data-mode="timeline" data-date="${iso}">Timeline</button>
        <button data-act="trip-view" data-mode="map" data-date="${iso}">Map</button>
        ${route ? `<a href="${esc(route)}" target="_blank" rel="noopener">${icon("route", "sm")}Route in Google Maps</a>` : ""}
        ${toBook.length ? `<button data-act="view" data-view="bookings">${icon("ticket", "sm")}<span style="color:var(--sand)">${toBook.length} to book</span></button>` : ""}
      </div>
    </div>
  </article>`;
}
function renderSlot(iso, slot, ids) {
  const m = SLOT_META[slot];
  return `<div class="slot" data-drop="1" data-date="${iso}" data-slot="${slot}">
    <div class="slot-h"><span class="d" style="background:${m.color}"></span>${m.label}
      <button class="add" data-act="pick" data-date="${iso}" data-slot="${slot}" title="Add to ${m.label.toLowerCase()}">${icon("plus", "sm")}</button></div>
    ${ids.length ? ids.map((id, idx) => renderItem(id, iso, slot, idx)).join("") : `<div class="slot-empty" data-act="pick" data-date="${iso}" data-slot="${slot}">Drop a place or tap +</div>`}
  </div>`;
}
function renderItem(id, iso, slot, idx) {
  const p = place(id);
  if (!p) return `<div class="item closed" data-id="${esc(id)}"><div class="tx"><div class="nm">Unknown: ${esc(id)}</div></div><button class="rm" data-act="rm" data-id="${esc(id)}" data-date="${iso}" data-slot="${slot}" data-idx="${idx}" title="Remove">${icon("x", "sm")}</button></div>`;
  const start = S.days[iso]?.times?.[slot]?.[id]?.start;
  const meta = p.hidden ? "" : `<div class="mt">${esc([catOf(p), p.neighborhood || p.area].filter(Boolean).join(" · "))} ${bookChip(p)} ${statusChip(p)}</div><div class="mt">${vibeChips(p, 3)}</div>`;
  return `<div class="item ${p.hidden ? "block" : ""} ${p.status === "closed" ? "closed" : ""}" draggable="true" data-act="open" data-id="${esc(id)}" data-date="${iso}" data-slot="${slot}" data-idx="${idx}">
    ${thumb(p)}<div class="tx"><div class="nm">${start?esc(start)+" · ":""}${esc(p.name)}</div>${meta}</div>
    <button class="rm" data-act="rm" data-id="${esc(id)}" data-date="${iso}" data-slot="${slot}" data-idx="${idx}" title="Remove from day">${icon("x", "sm")}</button>
  </div>`;
}
function libShow() {
  if (ui.lib.show) return ui.lib.show;
  return likedIds().length ? "shortlist" : "all";
}
function renderLib() {
  const sl = shortlist().length, show = libShow();
  return `<aside class="lib">
    <div class="lib-head">
      <h2>Places <span class="muted">${visiblePlaces().length}</span></h2>
      <label class="search">${icon("search", "sm")}<input data-fk="libq" id="libq" placeholder="Search places, vibes, categories…" value="${esc(ui.lib.q)}" autocomplete="off"></label>
      <div class="seg">${[["shortlist", `${icon("heart", "sm")}Shortlist${sl ? ` <b>${sl}</b>` : ""}`], ["all", "All"], ["unplanned", "Not in plan"]].map(([k, l]) => `<button data-act="lib-show" data-k="${k}" class="${show === k ? "on" : ""}">${l}</button>`).join("")}</div>
    </div>
    <div class="lib-list">${renderLibList()}</div>
    <div class="lib-foot">${icon("grip", "sm")}Drag onto a day, or tap + for the best slots</div>
  </aside>`;
}
function libRow(p, extra = "") {
  const pl = placements(p.id);
  return `<div class="lrow ${extra}" draggable="true" data-act="open" data-id="${esc(p.id)}">
      ${thumb(p)}<div class="tx"><div class="nm">${esc(p.name)}</div>
      <div class="mt"><span class="vds">${vibeDots(p)}</span>${pl.length ? `<span class="used">${esc(dayLabel(pl[0].date))}</span> · ` : ""}${esc([catOf(p), DURATION[p.duration]].filter(Boolean).join(" · "))}${p.status === "closed" ? ` · <span style="color:var(--bad)">closed</span>` : ""}</div></div>
      ${likers(p, { compact: true })}
      <button class="iconbtn add" data-act="add-to" data-id="${esc(p.id)}" title="Find the best slot">${icon("plus", "sm")}</button></div>`;
}
function matchQ(p, q) {
  if (!q) return true;
  const hay = [p.name, p.area, p.neighborhood, p.category, p.summary, (p.tags || []).join(" "), vibesOf(p).join(" "), catOf(p), (CATEGORIES[p.category] || {}).many].join(" ").toLowerCase();
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
}
function renderLibList() {
  const q = ui.lib.q.trim(), show = libShow();
  let html = "";
  if (show === "shortlist") {
    const liked = likedIds().map(place).filter((p) => matchQ(p, q));
    const todo = liked.filter((p) => !placements(p.id).length).sort((a, b) => likesOf(b.id).length - likesOf(a.id).length || a.name.localeCompare(b.name));
    const done = liked.filter((p) => placements(p.id).length);
    if (!liked.length) return `<div class="empty" style="margin:8px">${icon("heart")}<div style="margin-top:6px"><b>Your shortlist is empty.</b><br>Tap the heart on anything in <button class="linkbtn" data-act="view" data-view="explore">Explore</button> and it lands here, ready to drop into a day.</div></div>`;
    if (todo.length) {
      html += `<div class="lib-group">To schedule · ${todo.length}</div>`;
      for (const p of todo) {
        const b = bestSlots(p, 1)[0];
        html += libRow(p) + (b ? `<button class="lib-fit" data-act="fit-add" data-id="${esc(p.id)}" data-date="${b.date}" data-slot="${b.slot}">${icon("plus", "sm")}<span>Best fit: <b>${esc(dayLabel(b.date))} ${SLOT_META[b.slot].label.toLowerCase()}</b>${b.why.length ? " — " + esc(b.why[0]) : ""}</span></button>` : "");
      }
    } else html += `<div class="empty" style="margin:8px">Everything you hearted is scheduled.</div>`;
    if (done.length) { html += `<div class="lib-group">Scheduled · ${done.length}</div>`; for (const p of done) html += libRow(p, "dim"); }
    return html;
  }
  let list = visiblePlaces().filter((p) => matchQ(p, q));
  if (show === "unplanned") list = list.filter((p) => !placements(p.id).length);
  list.sort((a, b) => emirateRank(a.area) - emirateRank(b.area) || a.name.localeCompare(b.name));
  if (!q && show === "all") {
    html += `<div class="lib-group">Quick blocks</div><div class="blocks">${blocks().map((b) => `<span class="block-chip" draggable="true" data-act="open" data-id="${esc(b.id)}" title="${esc(b.description || "")}">${esc(b.name)}</span>`).join("")}</div>`;
  }
  let cur = null;
  for (const p of list) {
    if (p.area !== cur) { cur = p.area; html += `<div class="lib-group">${esc(cur)}</div>`; }
    html += libRow(p);
  }
  if (!list.length) html += `<div class="empty" style="margin:8px">Nothing matches.</div>`;
  return html;
}

/* ---------- explore ---------- */
function exploreList() {
  const f = ui.ex;
  let list = visiblePlaces().filter((p) => matchQ(p, f.q.trim()));
  if (f.emirate) list = list.filter((p) => p.area === f.emirate);
  if (f.cat) list = list.filter((p) => p.category === f.cat);
  if (f.tag) list = list.filter((p) => vibesOf(p).includes(f.tag) || whoOf(p).includes(f.tag));
  if (f.show === "unplanned") list = list.filter((p) => !placements(p.id).length);
  if (f.show === "planned") list = list.filter((p) => placements(p.id).length);
  if (f.show === "liked") list = list.filter((p) => likesOf(p.id).length);
  if (f.show === "book") list = list.filter(needsBooking);
  if (f.show === "new") list = list.filter((p) => p.isNew);
  return list.sort((a, b) => emirateRank(a.area) - emirateRank(b.area) || likesOf(b.id).length - likesOf(a.id).length || a.name.localeCompare(b.name));
}
function renderExplore() {
  const areas = Object.values(S.areas || {}).filter((a) => a && a.id).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  const counts = {}; for (const p of visiblePlaces()) if (p.areaId) counts[p.areaId] = (counts[p.areaId] || 0) + 1;
  const emirates = [...new Set(visiblePlaces().map((p) => p.area))].sort((a, b) => emirateRank(a) - emirateRank(b));
  return `
  <div class="view-head"><div><h1>Explore</h1><p>Area guides and every place on the shortlist. Heart what you want — it helps the plan.</p></div>
    <span class="spacer"></span><button class="btn sm" data-act="new-place">${icon("plus", "sm")}New place</button></div>
  ${areas.length ? `<div class="areas">${areas.map((a) => {
    const ph = photosOf(a)[0];
    const g = AREA_GRAD[a.emirate] || AREA_GRAD._;
    return `<button class="area" data-act="area" data-id="${esc(a.id)}" style="background:linear-gradient(135deg,${g[0]},${g[1]})">
      ${ph ? `<img class="bgimg" src="${esc(ph.url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}
      ${counts[a.id] ? `<span class="cnt">${counts[a.id]} places</span>` : ""}
      <span class="lbl"><span class="em">${esc(a.emirate || "")}</span><div class="an">${esc(a.name)}</div><div class="tg">${esc(a.tagline || "")}</div></span></button>`;
  }).join("")}</div>` : ""}
  <div class="filters">
    <label class="search">${icon("search", "sm")}<input data-fk="exq" id="exq" placeholder="Search…" value="${esc(ui.ex.q)}" autocomplete="off"></label>
    <select class="select" data-ex="emirate"><option value="">All areas</option>${emirates.map((e) => `<option ${ui.ex.emirate === e ? "selected" : ""}>${esc(e)}</option>`).join("")}</select>
    <select class="select" data-ex="cat"><option value="">All categories</option>${Object.entries(CATEGORIES).filter(([k]) => visiblePlaces().some((p) => p.category === k)).map(([k, c]) => `<option value="${k}" ${ui.ex.cat === k ? "selected" : ""}>${c.many}</option>`).join("")}</select>
    <select class="select" data-ex="tag"><option value="">Any vibe</option><optgroup label="Vibe">${Object.entries(VIBES).map(([t, v]) => `<option value="${t}" ${ui.ex.tag === t ? "selected" : ""}>${v.label}</option>`).join("")}</optgroup><optgroup label="Good for">${Object.entries(WHO).map(([t, l]) => `<option value="${t}" ${ui.ex.tag === t ? "selected" : ""}>${l}</option>`).join("")}</optgroup></select>
    <select class="select" data-ex="show">${[["all", "Everything"], ["unplanned", "Not in plan"], ["planned", "In the plan"], ["liked", "♥ Shortlist"], ["book", "Needs booking"], ["new", "Newly added"]].map(([k, l]) => `<option value="${k}" ${ui.ex.show === k ? "selected" : ""}>${l}</option>`).join("")}</select>
  </div>
  <div class="grid" id="exgrid">${renderExGrid()}</div>`;
}
function renderExGrid() {
  const list = exploreList();
  if (!list.length) return `<div class="empty" style="grid-column:1/-1">No places match these filters.</div>`;
  return list.map((p) => {
    const pl = placements(p.id); const lk = likesOf(p.id); const mine = meLikes(p.id);
    return `<article class="pcard" data-act="open" data-id="${esc(p.id)}" style="position:relative">
      ${thumb(p)}
      <div class="ov">${lk.length >= 2 ? `<span class="chip both">${icon("heart")}${lk.length === 2 ? "Both want it" : lk.length + " want it"}</span>` : ""}${p.status === "closed" ? `<span class="chip bad">Closed</span>` : ""}${pl.length ? `<span class="chip accent">${esc(dayLabel(pl[0].date))}</span>` : ""}${p.isNew ? `<span class="chip">New</span>` : ""}</div>
      <div class="bd">${catOf(p) ? `<div class="cat">${esc(catOf(p))}</div>` : ""}<div class="nm">${esc(p.name)}</div><div class="sm">${esc(p.summary || p.description || "")}</div>
      ${vibeChips(p)}<div class="ft"><span class="chip">${esc(p.neighborhood || p.area)}</span><span class="chip">${esc(DURATION[p.duration] || "")}</span>${bookChip(p)}
      <span class="card-acts">${likers(p, { compact: true })}<button class="likes ${mine ? "on" : ""}" data-act="like" data-id="${esc(p.id)}" title="${mine ? "Remove from shortlist" : "Add to shortlist"}">${icon("heart")}</button>${pl.length ? "" : `<button class="planbtn" data-act="add-to" data-id="${esc(p.id)}" title="Find the best slot">${icon("plus", "sm")}Plan</button>`}</span></div></div>
    </article>`;
  }).join("");
}

/* ---------- bookings ---------- */
function bookingRows() {
  const rows = []; const seen = new Set();
  for (const iso of tripDates()) {
    const d = dayData(iso);
    for (const s of SLOTS) for (const id of d[s]) {
      const p = place(id);
      if (!p || p.hidden || seen.has(id)) continue;
      if (!needsBooking(p) && !S.bookings[id]) continue;
      seen.add(id);
      const b = bookingOf(id);
      rows.push({ p, date: iso, slot: s, status: b.status || "todo", ref: b.ref || "", by: b.by || "", at: b.at });
    }
  }
  return rows;
}
function renderBookings() {
  const rows = bookingRows();
  const today = localISO("Asia/Dubai");
  const n = (st) => rows.filter((r) => r.status === st).length;
  return `
  <div class="view-head"><div><h1>Bookings</h1><p>Everything in the plan that needs a ticket or a slot. Mark it booked and paste the reference so everyone can see.</p></div></div>
  <div class="stats">
    <div class="stat sand"><div class="v">${n("todo")}</div><div class="l">To book</div></div>
    <div class="stat ok"><div class="v">${n("booked")}</div><div class="l">Booked</div></div>
    <div class="stat"><div class="v">${n("skip")}</div><div class="l">Not needed</div></div>
  </div>
  ${rows.length ? `<div class="btable">
    <div class="brow hd"><div>When</div><div>Place</div><div>Price</div><div>Status</div><div>Reference / notes</div></div>
    ${rows.map((r) => {
      const days = diffDays(today, r.date);
      const urgent = r.status === "todo" && days <= 4;
      const url = safeUrl(r.p.practical && r.p.practical.bookingUrl) || safeUrl(r.p.link);
      return `<div class="brow">
        <div class="when">${esc(dayLabel(r.date))}<span>${SLOT_META[r.slot].label}${urgent ? ` · <span class="urgent">${days <= 0 ? "today" : days + "d left"}</span>` : ""}</span></div>
        <div class="what" data-act="open" data-id="${esc(r.p.id)}">${thumb(r.p)}<div><div class="nm">${esc(r.p.name)}</div><div class="mt">${esc((r.p.practical && r.p.practical.note) ? r.p.practical.note.slice(0, 90) : r.p.area)}</div></div></div>
        <div class="fee">${esc((r.p.practical && r.p.practical.fee) || "—")}${url ? `<br><a href="${esc(url)}" target="_blank" rel="noopener" style="font-size:12.5px;font-weight:650">Book ${icon("ext", "sm")}</a>` : ""}</div>
        <div class="status">${[["todo", "To book"], ["booked", "Booked"], ["skip", "Not needed"]].map(([k, l]) => `<button class="${k} ${r.status === k ? "on" : ""}" data-act="book" data-id="${esc(r.p.id)}" data-k="${k}">${l}</button>`).join("")}</div>
        <input class="ref" data-fk="ref:${esc(r.p.id)}" data-id="${esc(r.p.id)}" value="${esc(r.ref)}" placeholder="${r.status === "booked" ? "Confirmation #, time…" : "Notes"}">
      </div>`;
    }).join("")}</div>` : `<div class="empty">Nothing in the plan needs booking yet.</div>`}`;
}

/* ---------- activity ---------- */
function renderActivity() {
  const t = S.trip || {};
  const log = S.log.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 120);
  const fl = t.flights || {};
  const share = location.origin + location.pathname + (ROOM !== "dubai-dec-2026" ? `?room=${ROOM}` : "");
  const snaps = S.snapshots ? Object.entries(S.snapshots).map(([k, v]) => ({ k, ...v })).sort((a, b) => (b.at || 0) - (a.at || 0)) : null;
  return `
  <div class="view-head"><div><h1>Activity</h1><p>What changed, who changed it, and the ground rules every planner — human or AI — follows.</p></div></div>
  <div class="act">
    <div class="card"><h2>${icon("pulse")}Recent changes</h2>
      <div class="feed">${log.length ? log.map((e) => {
        const agent = e.kind === "agent";
        return `<div class="ev">${agent ? `<span class="av agent">${icon("spark", "sm")}</span>` : avatar(e.by || "?")}
          <div><div class="t"><b>${esc(e.by || "Someone")}</b> ${esc(e.text || "")}</div>
          <div class="m">${agent ? `<span class="chip agent" style="height:18px;font-size:10.5px">AI agent</span>` : ""}${esc(ago(e.at))}${e.ref && place(e.ref) ? ` · <button data-act="open" data-id="${esc(e.ref)}" style="color:var(--accent-ink);font-weight:600;font-size:12px">open</button>` : ""}</div></div></div>`;
      }).join("") : `<div class="muted">No changes yet.</div>`}</div>
    </div>
    <div>
      <div class="card"><h2>${icon("plane")}Trip</h2>
        <div class="facts">
          ${fl.outbound ? `<div class="fact">${icon("plane", "sm")}<div>${esc(fl.outbound.label || "")}</div></div>` : ""}
          ${Object.entries(fl).filter(([k, f]) => k !== "outbound" && f && f.date).sort((a, b) => a[1].date.localeCompare(b[1].date)).map(([k, f]) => `<div class="fact">${icon("plane", "sm")}<div><b>${esc(f.title || (k === "arrive" ? "Arrive" : "Depart"))}</b> ${esc(dayLabel(f.date, true))} — ${esc(f.label || "")}</div></div>`).join("")}
          ${t.base ? `<div class="fact">${icon("pin", "sm")}<div>${esc(t.base)}</div></div>` : ""}
        </div>
      </div>
      ${arr(t.rules).length ? `<div class="card"><h2>${icon("check")}Ground rules</h2><ul class="rules">${arr(t.rules).map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>` : ""}
      <div class="card"><h2>${icon("history")}Versions</h2>
        <p class="muted" style="margin:-6px 0 10px;font-size:13px">Save the day plan before big changes. Restoring keeps a copy of the current plan first.</p>
        ${snaps === null ? `<div class="muted">Loading…</div>` : snaps.length ? snaps.slice(0, 12).map((s) => `<div class="snap"><div class="tx"><div><b>${esc(s.name || "Untitled")}</b></div><div>${esc(s.by || "")} · ${esc(ago(s.at))}</div></div><button class="btn sm ghost" data-act="compare" data-k="${esc(s.k)}">Compare</button><button class="btn sm" data-act="restore" data-k="${esc(s.k)}">Restore</button></div>`).join("") : `<div class="muted">No saved versions yet.</div>`}
        <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="snapshot">${icon("plus", "sm")}Save current plan</button><button class="btn sm ghost" data-act="export">${icon("download", "sm")}Download backup</button></div>
      </div>
      <div class="card"><h2>${icon("link")}Share</h2>
        <p class="muted" style="margin:-6px 0 10px;font-size:13px">${restricted?"Only invited members can open this plan.":"Anyone with this link can view and edit the plan."}</p>
        <div class="sharebox"><input readonly value="${esc(share)}"><button class="btn sm primary" data-act="copy" data-v="${esc(share)}">Copy</button></div>
        <p class="muted" style="margin:12px 0 0;font-size:12.5px">AI agents: read <a href="https://github.com/mohamedaatif/uae-trip-planner/blob/main/AGENTS.md" target="_blank" rel="noopener">AGENTS.md</a> — it explains the data and the safe way to edit it.</p>
      </div>
    </div>
  </div>`;
}

/* ---------- drawer ---------- */
function openDrawer(d) { ui.drawer = d; ui.galleryIdx = 0; renderDrawer(); $("#drawer").classList.add("on"); $("#scrim").classList.add("on"); $("#drawer .dr-scroll") && ($("#drawer .dr-scroll").scrollTop = 0); }
function closeDrawer() { ui.drawer = null; $("#drawer").classList.remove("on"); $("#scrim").classList.remove("on"); }
function renderDrawer() {
  const el = $("#drawer");
  const st = $(".dr-scroll", el); const top = st ? st.scrollTop : 0;
  const ae = document.activeElement; const fk = ae && el.contains(ae) && ae.dataset.fk ? { k: ae.dataset.fk, v: ae.value } : null;
  el.innerHTML = ui.drawer.type === "area" ? drawerArea(ui.drawer.id) : drawerPlace(ui.drawer.id);
  const ns = $(".dr-scroll", el); if (ns) ns.scrollTop = top;
  if (fk) { const f = $(`[data-fk="${CSS.escape(fk.k)}"]`, el); if (f) { f.value = fk.v; f.focus(); } }
}
function gallery(list, fallback) {
  if (!list.length) return `<div class="gallery">${fallback}</div>`;
  const i = Math.min(ui.galleryIdx, list.length - 1); const ph = list[i];
  const credit = [ph.caption, ph.credit ? `© ${ph.credit}` : "", ph.license].filter(Boolean).join(" · ");
  return `<div class="gallery"><img class="hero" src="${esc(ph.url)}" alt="${esc(ph.caption || "")}" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">
    ${list.length > 1 ? `<div class="thumbs">${list.map((x, k) => `<button class="${k === i ? "on" : ""}" data-act="gal" data-k="${k}"><img src="${esc(x.url)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join("")}</div>` : ""}
    ${credit ? `<div class="credit">${safeUrl(ph.source) ? `<a href="${esc(ph.source)}" target="_blank" rel="noopener">${esc(credit)}</a>` : esc(credit)}</div>` : ""}</div>`;
}
function drawerPlace(id) {
  const p = place(id);
  if (!p) return `<div class="dr-scroll"><div class="dr-body"><button class="dr-close" data-act="close">${icon("x")}</button><p>That place no longer exists.</p></div></div>`;
  const pr = p.practical || {}; const pl = placements(id); const ag = areaGuideFor(p);
  const lk = likesOf(id); const mine = meLikes(id);
  const dates = tripDates();
  const defDate = ui.drawer.date || pickDefaultDate(p);
  const defSlot = ui.drawer.slot || defaultSlot(p);
  const kv = [
    ["Duration", DURATION[p.duration] || p.duration], ["Hours", pr.hours], ["Price", pr.fee],
    ["Book ahead", needsBooking(p) ? "Yes" : pr.bookAhead === false ? "No" : ""], ["Best time", p.bestTime],
  ].filter(([, v]) => v);
  const links = [
    safeUrl(pr.bookingUrl) ? `<a class="btn sm primary" href="${esc(pr.bookingUrl)}" target="_blank" rel="noopener">${icon("ticket", "sm")}Book</a>` : "",
    safeUrl(p.link) ? `<a class="btn sm" href="${esc(p.link)}" target="_blank" rel="noopener">${icon("ext", "sm")}Website</a>` : "",
    p.hidden ? "" : `<a class="btn sm" href="${esc(mapsUrl(p))}" target="_blank" rel="noopener">${icon("pin", "sm")}Google Maps</a>`,
  ].join("");
  return `<button class="dr-close" data-act="close" aria-label="Close">${icon("x")}</button>
  <div class="dr-scroll">
    ${gallery(photosOf(p), thumb(p, "hero-ph"))}
    <div class="dr-body">
      <div class="dr-kicker">${ag ? `<button data-act="area" data-id="${esc(ag.id)}">${esc(ag.name)}</button>` : esc(p.hidden ? "Quick block" : p.area)}${p.neighborhood && !ag ? ` · ${esc(p.neighborhood)}` : ""}${catOf(p) ? `<span class="kcat">${esc(catOf(p))}</span>` : ""}</div>
      <div class="dr-title">${esc(p.name)}</div>
      <div class="dr-chips">${p.duration ? `<span class="chip">${icon("clock")}${esc(DURATION[p.duration] || p.duration)}</span>` : ""}${bookChip(p)}${p.isNew ? `<span class="chip agent">${icon("spark")}New</span>` : ""}</div>
      ${p.status === "closed" ? `<div class="alert bad">${icon("alert")}<div><b>Closed during the trip.</b> ${esc(p.statusNote || "")}</div></div>` : ""}
      ${p.status === "check" ? `<div class="alert warn">${icon("alert")}<div>${esc(p.statusNote || "Check opening details before going.")}</div></div>` : ""}
      ${vibesOf(p).length || whoOf(p).length ? `<div class="vibe-row">${vibeChips(p)}${whoOf(p).length ? `<span class="who-for">Good for ${esc(whoOf(p).map((t) => WHO[t].toLowerCase()).join(" · "))}</span>` : ""}</div>` : ""}
      ${p.summary ? `<p class="lead">${esc(p.summary)}</p>` : ""}

      <div class="planbox"><h4>${pl.length ? "In the plan" : "Best slots for this"}</h4>
        ${pl.length ? `<div class="inplan">${pl.map((x) => `<div class="r">${icon("cal", "sm")}${esc(dayLabel(x.date, true))} · ${SLOT_META[x.slot].label}<span class="spacer"></span><button class="btn sm ghost" data-act="goto-day" data-date="${x.date}">View</button><button class="btn sm ghost danger" data-act="rm" data-id="${esc(id)}" data-date="${x.date}" data-slot="${x.slot}" data-idx="${x.idx}">Remove</button></div>`).join("")}</div>` : ""}
        ${p.hidden ? "" : `${pl.length ? `<h4 style="margin-top:12px">Best open slots</h4>` : ""}<div class="fits">${fitButtons(id, bestSlots(p, 3))}</div><div class="or">or pick a day</div>`}
        <div class="row">
          <select class="select" id="addDate">${dates.map((iso) => `<option value="${iso}" ${iso === defDate ? "selected" : ""}>${esc(dayLabel(iso, true))}${dayData(iso).title ? " — " + esc(dayData(iso).title).slice(0, 28) : ""}</option>`).join("")}</select>
          <select class="select" id="addSlot">${SLOTS.map((s) => `<option value="${s}" ${s === defSlot ? "selected" : ""}>${SLOT_META[s].label}</option>`).join("")}</select>
          <button class="btn sm primary" data-act="add-here" data-id="${esc(id)}">${icon("plus", "sm")}${pl.length ? "Add again" : "Add to plan"}</button>
        </div>
      </div>

      ${aboutText(p) ? `<div class="sec"><h3>About</h3><p style="margin:0;font-size:14.5px;color:var(--ink-2)">${esc(aboutText(p))}</p></div>` : ""}
      ${kv.length || pr.note ? `<div class="sec"><h3>Practical</h3><dl class="kv">${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}${pr.note ? `<dt>Note</dt><dd>${esc(pr.note)}</dd>` : ""}</dl></div>` : ""}
      ${parkingCards([...parkingRecords(p,p.name),...parkingRecords(ag,ag?.name)])}
      ${p.location ? `<div class="sec"><h3>Getting there</h3><p style="margin:0 0 10px;font-size:14px;color:var(--ink-2)">${esc(typeof p.location === "string" ? p.location : p.location.text || "")}</p></div>` : ""}
      ${links ? `<div class="links" style="margin-top:10px">${links}</div>` : ""}
      ${arr(p.todo).length ? `<div class="sec"><h3>Don't miss</h3><ul class="checks">${arr(p.todo).map((t) => `<li>${icon("check", "sm")}<span>${esc(t)}</span></li>`).join("")}</ul></div>` : ""}
      ${arr(p.tips).length ? `<div class="sec"><h3>Tips</h3><ul class="list">${arr(p.tips).map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}
      ${p.hidden ? "" : `<div class="sec"><h3>Shortlist</h3><div class="votes"><button class="heart ${mine ? "on" : ""}" data-act="like" data-id="${esc(id)}">${icon("heart", "sm")}${mine ? "On your shortlist" : "Add to shortlist"}</button>${likers(p)}<span class="who">${lk.length ? esc(lk.join(", ")) : "No one yet"}</span></div></div>`}
      <div class="sec"><h3>Comments</h3>
        ${commentThread(id)}
      </div>
      <div style="margin-top:20px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="edit-place" data-id="${esc(id)}">Edit details</button></div>
      ${arr(p.sources).length ? `<div class="src">Sources: ${arr(p.sources).filter(safeUrl).map((u, k) => `<a href="${esc(u)}" target="_blank" rel="noopener">[${k + 1}]</a>`).join(" ")}</div>` : ""}
      ${p.updatedBy ? `<div class="src">Last updated by ${esc(p.updatedBy)}${p.updatedAt ? " · " + esc(ago(p.updatedAt)) : ""}</div>` : ""}
    </div>
  </div>`;
}
function aboutText(p) {
  const d = String(p.description || "").trim(), sm = String(p.summary || "").trim();
  return sm && d.startsWith(sm) ? d.slice(sm.length).trim() : d;
}
function drawerArea(id) {
  const a = S.areas[id];
  if (!a) return `<div class="dr-scroll"><div class="dr-body"><button class="dr-close" data-act="close">${icon("x")}</button><p>Area not found.</p></div></div>`;
  const places = visiblePlaces().filter((p) => p.areaId === id).sort((x, y) => placements(y.id).length - placements(x.id).length || x.name.localeCompare(y.name));
  const g = AREA_GRAD[a.emirate] || AREA_GRAD._;
  return `<button class="dr-close" data-act="close" aria-label="Close">${icon("x")}</button>
  <div class="dr-scroll">
    ${gallery(photosOf(a), `<div class="hero-ph ph" style="background-image:linear-gradient(135deg,${g[0]},${g[1]})">${esc(initials(a.name))}</div>`)}
    <div class="dr-body">
      <div class="dr-kicker">${esc(a.emirate || "")}</div>
      <div class="dr-title">${esc(a.name)}</div>
      ${a.tagline ? `<p class="lead" style="font-weight:600">${esc(a.tagline)}</p>` : ""}
      <div class="dr-chips">${arr(a.vibe).map((v) => `<span class="chip">${esc(v)}</span>`).join("")}</div>
      ${a.summary ? `<p style="font-size:14.5px;color:var(--ink-2);margin:0">${esc(a.summary)}</p>` : ""}
      ${arr(a.highlights).length ? `<div class="sec"><h3>Highlights</h3><ul class="checks">${arr(a.highlights).map((t) => `<li>${icon("check", "sm")}<span>${esc(t)}</span></li>`).join("")}</ul></div>` : ""}
      ${arr(a.eat).length ? `<div class="sec"><h3>Where to eat</h3><div class="eat">${arr(a.eat).map((e) => `<div><b>${esc(e.name)}</b> — ${esc(e.what || "")}</div>`).join("")}</div></div>` : ""}
      ${parkingCards(parkingRecords(a,a.name))}
      ${a.gettingThere ? `<div class="sec"><h3>Getting there</h3><p style="margin:0;font-size:14px;color:var(--ink-2)">${esc(a.gettingThere)}</p></div>` : ""}
      ${arr(a.tips).length ? `<div class="sec"><h3>Good to know</h3><ul class="list">${arr(a.tips).map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}
      ${places.length ? `<div class="sec"><h3>Places here · ${places.length}</h3><div class="mini-grid">${places.map((p) => `<div class="mini" data-act="open" data-id="${esc(p.id)}">${thumb(p)}<div class="nm">${esc(p.name)}${placements(p.id).length ? ` <span style="color:var(--accent-ink);font-size:11.5px">· ${esc(dayLabel(placements(p.id)[0].date))}</span>` : ""}</div></div>`).join("")}</div></div>` : ""}
      ${arr(a.sources).length ? `<div class="src">Sources: ${arr(a.sources).filter(safeUrl).map((u, k) => `<a href="${esc(u)}" target="_blank" rel="noopener">[${k + 1}]</a>`).join(" ")}</div>` : ""}
    </div>
  </div>`;
}
function defaultSlot(p) { return p.duration === "evening" ? "evening" : p.duration === "afternoon" ? "afternoon" : "morning"; }
function pickDefaultDate(p) {
  const dates = tripDates(); const slot = defaultSlot(p);
  const free = dates.find((iso) => !dayData(iso)[slot].length && iso !== dates[0]);
  return free || dates[1] || dates[0];
}

/* ------------------------------------------------------------------ modals */
function openModal(html, onMount, cls = "") {
  const m = $("#modal"); m.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div>`; m.classList.add("on");
  if (onMount) onMount(m);
  const f = $("input,select,textarea", m); if (f && !("ontouchstart" in window)) f.focus();
}
function closeModal() { $("#modal").classList.remove("on"); $("#modal").innerHTML = ""; }
function askName(force) {
  const people = Object.values((S.trip && S.trip.travelers) || {}).map((t) => t.name).filter(Boolean);
  openModal(`<h2>Who's planning?</h2><p>Your name shows next to your changes so everyone knows who did what.</p>
    <div class="people">${people.map((n) => `<button data-act="set-name" data-v="${esc(n)}">${avatar(n)}${esc(n)}</button>`).join("")}</div>
    <label>Someone else</label><form data-form="name" style="display:flex;gap:8px"><input type="text" name="n" placeholder="Your name" maxlength="30" value="${force ? esc(ui.me) : ""}"><button class="btn primary">Continue</button></form>`);
}
function setName(n) {
  if (restricted) return;
  n = String(n || "").trim().slice(0, 30); if (!n) return;
  ui.me = n; localStorage.setItem(NAME_KEY, n); closeModal(); updatePresence(); render();
  toast(`Hi ${n} 👋`);
}
// Keep dated discussions separate from reusable places and itinerary snapshots.
const openDiscussions = new Set();
const dayThread = date => "@" + date;
function ownComment(c) {
  if (!c || c.kind === "agent") return false;
  return c.uid ? c.uid === session?.uid : !!ui.me && c.by === ui.me;
}
function commentThread(id) {
  const comments = Object.entries(S.comments[id] || {}).sort(([,a],[,b])=>a.at-b.at);
  return `<div class="comments">${comments.map(([key,c])=>`
    <div class="cmt ${c.kind==="agent"?"agent":""}">
      ${c.kind==="agent"?`<span class="av" style="background:var(--agent)">${icon("spark","sm")}</span>`:avatar(c.by || "?")}
      <div class="b"><div class="h"><b>${esc(c.by || "Someone")}</b> · ${esc(ago(c.at))}
        ${ownComment(c)?`<button class="comment-delete" data-act="delete-comment" data-id="${esc(id)}" data-key="${esc(key)}">Delete</button>`:""}
      </div>${esc(c.text)}</div>
    </div>`).join("") || '<div class="muted">No comments yet.</div>'}</div>
    <form class="compose" data-form="comment" data-id="${esc(id)}"><input data-fk="cmt:${esc(id)}" name="t" placeholder="Add a comment…" aria-label="Add a comment" autocomplete="off" required><button class="btn sm primary">Post</button></form>`;
}
// A day's top-level fields remain the active itinerary for existing clients.
// Alternatives contain only itinerary fields, never the other alternatives.
const itineraryFields = ["title","description","note","hint","routeFrom","parking","times",...SLOTS];
function itineraryOf(day) {
  return Object.fromEntries(itineraryFields.filter(k=>day?.[k]!=null).map(k=>[k,clone(day[k])]));
}
function variants(day) {
  return Object.entries(day?.alternatives || {}).filter(([id,v])=>v && typeof v.title==="string" && /^[\w-]+$/.test(id));
}
function variantLink(date) {
  const day = S.days[date], options = variants(day);
  if (!options.length) return `<button class="variant-empty" data-act="options" data-date="${date}">+ Alternative</button>`;
  return `<button class="variant-overview" data-act="options" data-date="${date}">
    <span class="variant-label">Active · ${esc(day.title || "Original plan")}</span>
    ${day.description ? `<span>${esc(day.description)}</span>` : ""}
    <b>${options.length} alternative${options.length===1?"":"s"} · Compare ›</b>
    ${options.map(([,v])=>`<span class="variant-line"><strong>${esc(v.title)}</strong>${v.description?" · "+esc(v.description):""}</span>`).join("")}
  </button>`;
}
function variantCard(plan,id,index) {
  const active = !id;
  const sections = SLOTS.map(slot=>{
    const stops = arr(plan[slot]).map(key=>{
      const start = plan.times?.[slot]?.[key]?.start;
      return esc((start ? start+" " : "") + (place(key)?.name || key));
    });
    return `<div class="variant-period"><b style="border-color:var(--${slot})">${SLOT_META[slot].label}</b>${stops.join(" → ") || "Open"}</div>`;
  }).join("");
  const parking = parkingRecords(plan,"Whole day");
  return `<article class="variant-card ${active?"current":""}">
    <div class="variant-label">${active?"Active plan":"Option "+index}</div>
    <h3>${esc(plan.title || "Original plan")}</h3>
    ${plan.description?`<p>${esc(plan.description)}</p>`:""}${sections}
    ${plan.note || parking.length || plan.hint ? `<details><summary>Details</summary><div class="variant-text">${esc([plan.hint,plan.note].filter(Boolean).join("\n"))}</div>${parkingCards(parking)}</details>`:""}
    ${canEdit()?`<div class="variant-actions">
      ${active?"":`<button class="btn primary" data-switch="${id}">Use this plan</button>`}
      <button class="btn" data-edit="${id}">${active?"Name & description":"Edit"}</button>
      <button class="btn" data-copy="${id}">Copy</button>
      ${active?"":`<button class="btn ghost variant-delete" data-remove="${id}">Delete</button>`}
    </div>`:""}</article>`;
}

// Compare canonical values so a stale editor can never overwrite newer work.
function fingerprint(value) {
  return JSON.stringify(value,(_,v)=>v && typeof v==="object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
}
async function changeVariant(date, expected, change, message, snapshot=false) {
  if (!canEdit()) { blocked(); return false; }
  const panel = $("#modal .modal");
  if (panel.inert) return false;
  panel.inert = true;
  try {
    if (snapshot) await saveSnapshot("Before switching "+dayLabel(date,true));
    const result = await fb.api.runTransaction(fb.api.ref(fb.db,BASE+"/days/"+date), raw=>{
      const day = raw || {};
      if (fingerprint(day)!==fingerprint(expected)) return;
      return change(clone(day));
    }, {applyLocally:false});
    if (!result.committed) {
      alert("This day changed while you were reviewing it. Reopen the options to see the latest plan.");
      return false;
    }
    addLog(message+" · "+dayLabel(date,true));
    return true;
  } catch (error) {
    alert("Could not save the plan. "+error.message);
    return false;
  } finally { panel.inert = false; }
}
function openVariants(date) {
  const day = clone(S.days[date] || {});
  const choices = variants(day);
  const get = id=>id ? day.alternatives[id] : day;
  openModal(`<div class="variant-head"><h2>${dayLabel(date,true)} · Plans</h2><button class="btn" data-act="modal-close">Close</button></div>
    ${canEdit()?`<div class="variant-actions"><button class="btn primary" id="alt-new">+ New alternative</button>
    <button class="btn" id="alt-ai">From AI</button></div>`:""}
    <div class="variant-grid">${variantCard(day,"",0)}${choices.map(([id,v],i)=>variantCard(v,id,i+1)).join("")}</div>`,m=>{
    if (!canEdit()) return;
    $("#alt-new",m).onclick = ()=>variantEditor(date,day,null,{});
    $("#alt-ai",m).onclick = ()=>importVariant(date,day);
    for (const b of $$("[data-copy]",m)) b.onclick = ()=>{
      const draft = itineraryOf(get(b.dataset.copy));
      draft.title = ("Copy of "+(draft.title || "Original plan")).slice(0,80);
      variantEditor(date,day,null,draft);
    };
    for (const b of $$("[data-edit]",m)) b.onclick = ()=>variantEditor(date,day,b.dataset.edit,itineraryOf(get(b.dataset.edit)));
    for (const b of $$("[data-remove]",m)) b.onclick = async ()=>{
      const key = b.dataset.remove, title = get(key).title;
      if (!confirm(`Delete “${title}” for everyone? The active plan stays unchanged.`)) return;
      if (await changeVariant(date,day,d=>{delete d.alternatives[key];return d;}, "deleted alternative "+title)) openVariants(date);
    };
    for (const b of $$("[data-switch]",m)) b.onclick = async ()=>{
      const key = b.dataset.switch, option = get(key);
      if (SLOTS.some(slot=>arr(option[slot]).some(id=>!place(id)))) return alert("Edit the option to replace missing places first.");
      if (!confirm(`Use “${option.title}” on ${dayLabel(date,true)} for everyone? The current plan becomes an alternative. Existing reservations stay unchanged.`)) return;
      const oldId = typeof day.activeId==="string" && /^[\w-]+$/.test(day.activeId) && !(day.activeId in Object.prototype) && !Object.hasOwn(day.alternatives,day.activeId) ? day.activeId : crypto.randomUUID();
      const success = await changeVariant(date,day,d=>{
        const previous = itineraryOf(d);
        previous.title ||= "Original plan";
        d.alternatives[oldId] = previous;
        delete d.alternatives[key];
        for (const k of itineraryFields) delete d[k];
        return Object.assign(d,itineraryOf(option),{activeId:key});
      }, "activated "+option.title,true);
      if (success) { closeModal(); toast("Active plan: "+option.title); }
    };
  },"variant-modal");
}

function importVariant(date,day) {
  const request = `Suggest one alternative for ${date} in our UAE planner. Read the current day and trip rules. Keep the active plan unchanged. Return only JSON with title, description (under 180 characters), morning, afternoon, evening and note. Each period is an ordered array of existing catalog IDs, not place names. Include parking and practical instructions in note.`;
  openModal(`<h2>Alternative from AI</h2><p>Copy the request to your trip assistant and paste its reply here. You can edit everything before saving.</p>
    <button class="btn" id="alt-request">Copy request</button>
    <label>Reply for ${dayLabel(date,true)}<textarea id="alt-json" rows="6" placeholder="Paste JSON"></textarea></label>
    <p role="alert"></p><div class="variant-actions"><button class="btn" id="alt-back">Back</button><button class="btn primary" id="alt-review">Review</button></div>`,m=>{
    $("#alt-back",m).onclick = ()=>openVariants(date);
    $("#alt-request",m).onclick = async ()=>{
      try { await navigator.clipboard.writeText(request); toast("Request copied"); }
      catch { prompt("Copy this request",request); }
    };
    $("#alt-review",m).onclick = ()=>{
      try {
        const v = JSON.parse($("#alt-json",m).value.trim().replace(/^```(?:json)?\s*|\s*```$/gi,""));
        if (!v || typeof v.title!=="string" || (v.date && v.date!==date)) throw Error("Check the title and date.");
        const draft = {title:v.title,description:String(v.description || ""),note:String(v.note || "")};
        for (const slot of SLOTS) {
          const ids = v[slot] ?? [];
          if (!Array.isArray(ids) || ids.some(id=>typeof id!=="string" || !Object.hasOwn(S.catalog,id))) throw Error("Use existing place IDs in "+slot+".");
          draft[slot] = ids;
        }
        variantEditor(date,day,null,draft);
      } catch (e) { $('[role="alert"]',m).textContent = "Check the reply. "+e.message; }
    };
  });
}

function variantEditor(date,day,key,draft) {
  const active = key==="";
  const heading = active?"Active plan":key?"Edit alternative":"New alternative";
  openModal(`<h2>${heading} · ${dayLabel(date,true)}</h2>
    <form id="variant-form">
      <label>Name<input required type="text" name="title" maxlength="80" placeholder="Rainy day in Downtown" value="${esc(draft.title)}"></label>
      <label>Short description<textarea name="description" maxlength="180" rows="2" placeholder="Indoors, less walking, close to dinner">${esc(draft.description)}</textarea></label>
      ${active?"":`<div id="alt-stops"></div>
        <label>Notes<textarea name="note" rows="3" placeholder="Timings, parking and meeting points">${esc(draft.note)}</textarea></label>
        ${draft.parking?`<label><input type="checkbox" name="keepParking" checked> Keep saved parking entries</label>`:""}`}
      <p role="alert"></p>
      <div class="variant-actions"><button class="btn" type="button" id="alt-back">Cancel</button>
      <button class="btn primary">${active?"Save details":"Save alternative"}</button></div>
    </form>`,m=>{
    const form = $("#variant-form",m);
    $("#alt-back",m).onclick = ()=>openVariants(date);
    const slots = Object.fromEntries(SLOTS.map(slot=>[slot,arr(draft[slot])]));
    const names = Object.values(S.catalog).filter(p=>p?.id && p.name).sort((a,b)=>a.name.localeCompare(b.name));
    function draw() {
      const stops = $("#alt-stops",m);
      stops.innerHTML = SLOTS.map(slot=>`<div class="variant-period" data-period="${slot}">
        <b style="border-color:var(--${slot})">${SLOT_META[slot].label}</b>
        ${slots[slot].map((id,i)=>`<div class="variant-stop"><span>${esc(place(id)?.name || id)}</span>
          <input type="time" aria-label="Start time" value="${esc(draft.times?.[slot]?.[id]?.start)}">
          <button type="button" class="btn" aria-label="Move earlier" ${i?"":"disabled"}>↑</button>
          <button type="button" class="btn" aria-label="Remove stop">×</button></div>`).join("")}
        <input type="search" placeholder="+ Find a place or event" aria-label="Add to ${slot}" autocomplete="off">
        <div class="variant-results"></div></div>`).join("");
      for (const group of $$("[data-period]",stops)) {
        const slot = group.dataset.period, ids = slots[slot];
        $$(".variant-stop",group).forEach((row,i)=>{
          const [up,remove] = $$("button",row);
          up.onclick = ()=>{ [ids[i-1],ids[i]]=[ids[i],ids[i-1]]; draw(); };
          remove.onclick = ()=>{ ids.splice(i,1); draw(); };
          $("input",row).oninput = e=>{
            const id = ids[i];
            draft.times ||= {};
            draft.times[slot] ||= {};
            if (e.target.value) draft.times[slot][id] = {...draft.times[slot][id],start:e.target.value};
            else delete draft.times[slot][id];
          };
        });
        const input = $('input[type="search"]',group), results = $(".variant-results",group);
        input.oninput = input.onfocus = ()=>{
          const found = names.filter(p=>!ids.includes(p.id) && matchQ(p,input.value.trim())).slice(0,12);
          results.innerHTML = found.map(p=>`<button type="button">${esc(p.name)} <small>${esc(p.area)}</small></button>`).join("") || "No matching places";
          $$("button",results).forEach((b,i)=>b.onclick=()=>{ids.push(found[i].id); draw();});
        };
        input.onkeydown = e=>{ if (e.key==="Enter") { e.preventDefault(); $("button",results)?.click(); } };
        group.onfocusout = e=>{
          if (e.relatedTarget && !group.contains(e.relatedTarget)) results.replaceChildren();
        };
      }
    }
    if (!active) draw();
    form.onsubmit = async e=>{
      e.preventDefault();
      const fd = new FormData(form), title = fd.get("title").trim(), description = fd.get("description").trim();
      const error = message=>{ $('[role="alert"]',m).textContent=message; };
      if (!title || title.length>80 || description.length>180) return error("Use a name up to 80 characters and a description up to 180.");
      if ([["",day],...variants(day)].some(([id,p])=>id!==key && p.title?.trim().toLowerCase()===title.toLowerCase())) return error("Choose a distinct name for this plan.");
      draft.title = title;
      draft.description = description;
      if (!active) {
        draft.note = fd.get("note").trim();
        if (!fd.has("keepParking")) delete draft.parking;
        for (const slot of SLOTS) {
          draft[slot] = slots[slot];
          if (slots[slot].some(id=>!place(id))) return error("Remove missing places before saving.");
          for (const id of Object.keys(draft.times?.[slot] || {})) if (!slots[slot].includes(id)) delete draft.times[slot][id];
        }
      }
      const id = key || crypto.randomUUID();
      const saved = await changeVariant(date,day,d=>{
        if (active) return {...d,title,description};
        return {...d,alternatives:{...d.alternatives,[id]:draft}};
      },active?"renamed active plan":(key?"edited ":"created ")+"alternative "+title);
      if (saved) openVariants(date);
    };
  },"variant-editor");
}

function dayActions(date) {
  const thread = dayThread(date);
  const count = Object.keys(S.comments[thread] || {}).length;
  const open = openDiscussions.has(date);
  return `<div class="day-actions">
    <button class="btn primary event-add" data-act="event" data-date="${date}">${icon("plus","sm")}Add event</button>
    <button class="btn" data-act="discussion" data-date="${date}" aria-controls="talk-${date}" aria-expanded="${open}">Comments${count?" · "+count:""}</button>
  </div><div id="talk-${date}" class="day-talk" ${open?"":"hidden"}>${open?commentThread(thread):""}</div>`;
}
async function deleteComment(id,key) {
  const c = S.comments[id]?.[key];
  if (!ownComment(c) || !confirm("Delete your comment for everyone?")) return;
  if (await patch({[`comments/${id}/${key}`]:null})) toast("Comment deleted");
}
async function clearNotes(date) {
  const field = $("#day-"+date+" .dnote");
  const raw = field.value;
  if (!splitParking(raw).text || !confirm("Clear the shared notes for "+dayLabel(date,true)+"? Parking and comments will stay.")) return;
  clearTimeout(noteTimers[date+"note"]);
  pendingDayFields.delete(date+"note");
  const parking = raw.split("\n").filter(line=>splitParking(line).entries.length).join("\n");
  const expected = dayData(date).note;
  try {
    const result = await fb.api.runTransaction(fb.api.ref(fb.db,BASE+"/days/"+date+"/note"), value=>{
      if ((value || "") !== expected && value !== raw) return;
      return parking || null;
    });
    if (!result.committed) { toast("Notes changed. Review them before clearing."); return; }
    addLog("cleared notes for "+dayLabel(date));
    toast("Notes cleared");
  } catch { toast("Couldn't clear notes. Check your connection."); }
}

function openEvent(date,slot) {
  const dates = tripDates();
  if (!dates.includes(date)) {
    const today = localISO("Asia/Dubai");
    date = dates.includes(selectedDay) ? selectedDay : dates.includes(today) ? today : dates[0];
  }
  const area = SLOTS.flatMap(s=>dayData(date)[s]).map(id=>place(id)?.area).find(a=>EMIRATE_ORDER.includes(a));
  openModal(`<h2>Add event</h2>
    <form id="quick-event">
      <label>Event name<input type="text" name="name" placeholder="Dinner with family" required maxlength="80"></label>
      <div class="row2"><label>Day<select name="date">${dates.map(d=>`<option value="${d}" ${date===d?"selected":""}>${dayLabel(d,true)}</option>`).join("")}</select></label>
      <label>When<select name="slot">${SLOTS.map(s=>`<option value="${s}" ${slot===s?"selected":""}>${SLOT_META[s].label}</option>`).join("")}</select></label></div>
      <div class="row2"><label>Time (optional)<input type="time" name="time"></label>
      <label>Area<select name="area">${EMIRATE_ORDER.map(a=>`<option ${area===a?"selected":""}>${esc(a)}</option>`).join("")}</select></label></div>
      <label>Location (optional)<input type="text" name="location" maxlength="180"></label>
      <div class="actions"><button type="button" class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" type="submit">Add to plan</button></div>
    </form>`, m=>{
    const form = $("#quick-event",m);
    const submit = $("button[type=submit]",form);
    form.elements.time.onchange = e=>{
      if (e.target.value) form.elements.slot.value = e.target.value < "13:00" ? "morning" : e.target.value < "18:00" ? "afternoon" : "evening";
    };
    const id = "event-"+crypto.randomUUID();
    form.onsubmit = async e=>{
      e.preventDefault();
      if (!canEdit()) return blocked();
      if (submit.disabled) return;
      const fields = Object.fromEntries(new FormData(form));
      const {date,slot,area,time} = fields;
      const name = fields.name.trim(), location = fields.location.trim();
      if (!name) return toast("Enter an event name.");
      submit.disabled = true;
      try {
        const item = {id,name,area,category:"show",duration:slot,addedBy:me(),isNew:true};
        if (location) Object.assign(item,{location,summary:location,mapsUrl:"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(location+", "+area+", UAE")});
        if (!await patch({["catalog/"+id]:item})) return;
        // Append against the latest day so simultaneous additions don't overwrite each other.
        await fb.api.runTransaction(fb.api.ref(fb.db,BASE+"/days/"+date), current=>{
          const day = {...(current || {})};
          const ids = arr(day[slot]);
          if (!ids.includes(id)) day[slot] = [...ids,id];
          if (time) day.times = {...day.times,[slot]:{...day.times?.[slot],[id]:{start:time}}};
          return day;
        });
        addLog("added "+name+" to "+slotName(date,slot),id);
        if (form.isConnected) closeModal();
        gotoDay(date);
        toast("Added to "+slotName(date,slot));
      } catch { toast("Saved in Explore. Couldn't schedule it. Try again."); }
      finally { submit.disabled = false; }
    };
  });
}

function openPicker(date, slot) {
  const st = { tab: shortlist().length ? "shortlist" : "suggested", q: "" };
  const d = dayData(date);
  openModal(`<h2>Add to ${esc(dayLabel(date, true))} · ${SLOT_META[slot].label.toLowerCase()}</h2>
    <p>${esc([d.title, dayHints(date).map((h) => h.text).join(" · ")].filter(Boolean).join(" — "))}</p>
    <button class="btn primary" data-act="event" data-date="${date}" data-slot="${slot}">+ Create new event</button>
    <div class="ptabs" id="ptabs"></div>
    <label class="search">${icon("search", "sm")}<input id="pickq" placeholder="Search all places, vibes, categories…" autocomplete="off"></label>
    <div class="picker" id="picklist"></div>`, (m) => {
    const row = (p, f) => `<div class="lrow prow" data-act="pick-place" data-id="${esc(p.id)}" data-date="${date}" data-slot="${slot}">${thumb(p)}<div class="tx"><div class="nm">${esc(p.name)}</div>
      <div class="mt">${p.hidden ? "Quick block" : `<span class="vds">${vibeDots(p)}</span>` + esc([catOf(p), p.neighborhood || p.area].filter(Boolean).join(" · "))}</div>${fitLine(f)}</div>${p.hidden ? "" : likers(p, { compact: true })}<span class="pick-add">${icon("plus", "sm")}</span></div>`;
    const draw = () => {
      const q = st.q.trim(); const sl = shortlist();
      $("#ptabs", m).innerHTML = [["shortlist", `${icon("heart", "sm")}Shortlist <b>${sl.length}</b>`], ["suggested", "Suggested"], ["all", "All"]].map(([k, l]) => `<button data-act="pick-tab" data-k="${k}" class="${st.tab === k && !q ? "on" : ""}">${l}</button>`).join("");
      let list = [], html = "";
      const scored = (xs) => xs.map((p) => ({ p, f: fitFor(p, date, slot) })).sort((a, b) => (b.f ? b.f.score : -99) - (a.f ? a.f.score : -99));
      if (q) list = scored(visiblePlaces().filter((p) => matchQ(p, q)));
      else if (st.tab === "shortlist") {
        list = scored(sl);
        if (!list.length) html = `<div class="empty">Nothing on the shortlist yet. Heart places in Explore and they show up here, ranked for this slot.</div>`;
      } else if (st.tab === "suggested") list = scored(visiblePlaces().filter((p) => !placements(p.id).length)).filter((x) => x.f && x.f.score > 0).slice(0, 30);
      else {
        html = `<div class="lib-group">Quick blocks</div>` + blocks().map((b) => row(b, null)).join("") + `<div class="lib-group">All places</div>`;
        list = scored(visiblePlaces());
      }
      html += list.map(({ p, f }) => row(p, f)).join("");
      $("#picklist", m).innerHTML = html || `<div class="empty">Nothing matches.</div>`;
    };
    m._pickTab = (k) => { st.tab = k; st.q = ""; $("#pickq", m).value = ""; draw(); };
    $("#pickq", m).addEventListener("input", (e) => { st.q = e.target.value; draw(); });
    draw();
  }, "wide");
}
function openAddTo(id) {
  const p = place(id); if (!p) return;
  const dates = tripDates(); const fits = bestSlots(p, 4); const defDate = fits[0] ? fits[0].date : pickDefaultDate(p); const defSlot = fits[0] ? fits[0].slot : defaultSlot(p);
  openModal(`<h2>Plan ${esc(p.name)}</h2><p>${esc([catOf(p), p.area, DURATION[p.duration]].filter(Boolean).join(" · "))}</p>
    <div class="fits">${fitButtons(id, fits)}</div>
    <div class="or">or pick a day</div>
    <div class="row2"><select id="mdDate">${dates.map((iso) => `<option value="${iso}" ${iso === defDate ? "selected" : ""}>${esc(dayLabel(iso, true))}${dayData(iso).title ? " — " + esc(dayData(iso).title) : ""}</option>`).join("")}</select>
    <select id="mdSlot">${SLOTS.map((x) => `<option value="${x}" ${x === defSlot ? "selected" : ""}>${SLOT_META[x].label}</option>`).join("")}</select></div>
    <div class="actions"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" data-act="add-modal" data-id="${esc(id)}">Add</button></div>`);
}
function openPlaceForm(id) {
  const p = id ? place(id) : null; const pr = (p && p.practical) || {};
  const emirates = EMIRATE_ORDER;
  openModal(`<h2>${p ? "Edit " + esc(p.name) : "New place"}</h2><p>${p ? "Changes are visible to everyone right away." : "Add somewhere you've heard about — anyone (or an AI agent) can fill in the rest later."}</p>
    <form data-form="place" data-id="${esc(id || "")}">
      <label>Name</label><input type="text" name="name" required maxlength="80" value="${esc(p ? p.name : "")}">
      <div class="row2"><div><label>Area</label><select name="area">${emirates.map((e) => `<option ${p && p.area === e ? "selected" : ""}>${e}</option>`).join("")}</select></div>
      <div><label>How long</label><select name="duration">${Object.entries(DURATION).map(([k, l]) => `<option value="${k}" ${p && p.duration === k ? "selected" : !p && k === "half-day" ? "selected" : ""}>${l}</option>`).join("")}</select></div></div>
      <label>Category</label><select name="category"><option value="">—</option>${Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}" ${p && p.category === k ? "selected" : ""}>${c.many}</option>`).join("")}</select>
      <label>Vibes <span style="font-weight:500;color:var(--muted)">(pick all that fit)</span></label>
      <div class="pickchips">${Object.entries(VIBES).map(([k, v]) => `<label class="pc" style="--c:${v.c}"><input type="checkbox" name="vibe" value="${k}" ${vibesOf(p).includes(k) ? "checked" : ""}><span>${v.label}</span></label>`).join("")}</div>
      <label>Good for</label>
      <div class="pickchips">${Object.entries(WHO).map(([k, l]) => `<label class="pc" style="--c:var(--ink-2)"><input type="checkbox" name="who" value="${k}" ${whoOf(p).includes(k) ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
      <label>One-line summary</label><input type="text" name="summary" maxlength="160" value="${esc(p ? p.summary || "" : "")}">
      <label>Description</label><textarea name="description" rows="3">${esc(p ? p.description || "" : "")}</textarea>
      <div class="row2"><div><label>Price</label><input type="text" name="fee" value="${esc(pr.fee || "")}"></div><div><label>Hours</label><input type="text" name="hours" value="${esc(pr.hours || "")}"></div></div>
      <label>Website</label><input type="url" name="link" placeholder="https://…" value="${esc(p ? p.link || "" : "")}">
      <label>Booking link</label><input type="url" name="bookingUrl" placeholder="https://…" value="${esc(pr.bookingUrl || "")}">
      <label>Add a photo (image URL)</label><input type="url" name="photo" placeholder="https://…jpg">
      <label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" name="bookAhead" ${needsBooking(p) ? "checked" : ""}> Needs booking ahead</label>
      <div class="actions"><button type="button" class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary">${p ? "Save" : "Add place"}</button></div>
    </form>`);
}

/* ------------------------------------------------------------------ events */
function toast(msg, actLabel, act) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(msg)}</span>${actLabel ? `<button>${esc(actLabel)}</button>` : ""}`;
  t.classList.add("on");
  if (actLabel) t.querySelector("button").onclick = () => { act(); t.classList.remove("on"); };
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), actLabel ? 6000 : 2600);
}
function setView(v) {
  ui.view = v; history.replaceState(null, "", location.pathname + location.search + "#" + v + (["timeline","map"].includes(v) && selectedDay ? "/" + selectedDay : ""));
  if (v === "activity") loadSnapshots();
  updatePresence(); render(); window.scrollTo({ top: 0 });
}
function gotoDay(iso) {
  closeDrawer();
  selectedDay = iso;
  if (ui.view !== "plan") setView("plan");
  requestAnimationFrame(() => { const el = $("#day-" + iso); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); });
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-act],[data-view]");
  if (!t) return;
  if (t.matches("[data-view]") && !t.dataset.act) { setView(t.dataset.view); return; }
  const a = t.dataset.act; const id = t.dataset.id;
  switch (a) {
    case "open": if (e.target.closest(".rm,.likes,.add")) return; openDrawer({ type: "place", id, date: t.dataset.date, slot: t.dataset.slot }); break;
    case "area": openDrawer({ type: "area", id }); break;
    case "close": closeDrawer(); break;
    case "rm": e.stopPropagation(); removeItem(id, t.dataset.date, t.dataset.slot, +t.dataset.idx); break;
    case "pick": openPicker(t.dataset.date, t.dataset.slot); break;
    case "pick-place": closeModal(); moveItem(id, null, { date: t.dataset.date, slot: t.dataset.slot }); toast(`Added ${place(id).name}`); break;
    case "add-to": e.stopPropagation(); openAddTo(id); break;
    case "fit-add": { e.stopPropagation(); const date = t.dataset.date, slot = t.dataset.slot; closeModal(); moveItem(id, null, { date, slot }); toast(`Added ${place(id).name} to ${dayLabel(date)} ${SLOT_META[slot].label.toLowerCase()}`, "View", () => gotoDay(date)); break; }
    case "pick-tab": { const m = $("#modal"); if (m._pickTab) m._pickTab(t.dataset.k); break; }
    case "add-modal": { const date = $("#mdDate").value, slot = $("#mdSlot").value; closeModal(); moveItem(id, null, { date, slot }); toast(`Added to ${dayLabel(date)}`, "View", () => gotoDay(date)); break; }
    case "add-here": { const date = $("#addDate").value, slot = $("#addSlot").value; moveItem(id, null, { date, slot }); toast(`Added to ${dayLabel(date)}`, "View", () => gotoDay(date)); break; }
    case "trip-view": showTripView(t.dataset.mode,t.dataset.date); break;
    case "fold": {
      const key = t.getAttribute("aria-controls");
      if (folded.has(key)) folded.delete(key);
      else folded.add(key);
      applyFolds();
      break;
    }
    case "edit-note": {
      if (!canEdit()) return;
      const note = t.nextElementSibling;
      t.hidden = true;
      note.focus();
      autoGrow(note);
      break;
    }
    case "parking": parkingEditor(t.dataset.date,t.dataset.key); break;
    case "copy-search": {
      const query = t.dataset.v;
      const fallback = () => prompt("Copy this Waze search",query);
      if (!navigator.clipboard) fallback();
      else navigator.clipboard.writeText(query).then(()=>toast("Waze search copied"),fallback);
      break;
    }
    case "timing": editTiming(t.dataset.date,+t.dataset.index); break;
    case "done": {
      const date = t.dataset.date;
      const key = doneKey(date,schedule(date).stops[+t.dataset.index]);
      if (localStorage.getItem(key)) localStorage.removeItem(key);
      else localStorage.setItem(key,"1");
      render();
      break;
    }
    case "pin": {
      const marker = pins[+t.dataset.index];
      if (marker) {
        $("#trip-map").scrollIntoView({block:"center"});
        tripMap.setView(marker.getLatLng(),16,{animate:false});
        marker.openPopup();
      }
      break;
    }
    case "goto-day": gotoDay(t.dataset.date); break;
    case "view": setView(t.dataset.view); break;
    case "toggle-lib": ui.libOpen = !ui.libOpen; localStorage.setItem("uaeTrip2:lib", ui.libOpen ? "1" : "0"); render(); break;
    case "lib-show": ui.lib.show = t.dataset.k; render(); break;
    case "like": { e.stopPropagation(); const k = keyOf(me()); const on = !meLikes(id); if (!ui.me) return askName(); patch({ [`votes/${id}/${k}`]: on ? me() : null }, on ? `shortlisted ${place(id).name}` : null, id); if (on && !placements(id).length) toast(`Added ${place(id).name} to the shortlist`, "Plan it", () => openAddTo(id)); break; }
    case "book": { const p = place(id); patch({ [`bookings/${id}/status`]: t.dataset.k, [`bookings/${id}/by`]: me(), [`bookings/${id}/at`]: Date.now() }, t.dataset.k === "booked" ? `booked ${p.name}` : t.dataset.k === "skip" ? `marked ${p.name} as not needing a booking` : `marked ${p.name} as still to book`, id); break; }
    case "gal": ui.galleryIdx = +t.dataset.k; renderDrawer(); break;
    case "options": {
      const date = t.dataset.date;
      // Include unsaved note and title edits before copying or switching.
      flushDayField(date,"title");
      flushDayField(date,"note");
      openVariants(date);
      break;
    }
    case "event": openEvent(t.dataset.date,t.dataset.slot); break;
    case "delete-comment": deleteComment(id,t.dataset.key); break;
    case "clear-notes": clearNotes(t.dataset.date); break;
    case "discussion": {
      const date = t.dataset.date;
      const panel = document.getElementById("talk-"+date);
      panel.hidden = !panel.hidden;
      t.setAttribute("aria-expanded",String(!panel.hidden));
      if (panel.hidden) openDiscussions.delete(date);
      else {
        openDiscussions.add(date);
        if (!panel.firstElementChild) panel.innerHTML = commentThread(dayThread(date));
        if (canEdit()) $("input",panel).focus();
      }
      break;
    }
    case "new-place": openPlaceForm(null); break;
    case "edit-place": openPlaceForm(id); break;
    case "modal-close": closeModal(); break;
    case "set-name": setName(t.dataset.v); break;
    case "snapshot": saveSnapshot(); break;
    case "restore": restoreSnapshot(t.dataset.k); break;
    case "compare": openCompare(t.dataset.k); break;
    case "putback": putBackDay(t.dataset.k, t.dataset.date); break;
    case "export": exportJson(); break;
    case "copy": navigator.clipboard.writeText(t.dataset.v).then(() => toast("Link copied")); break;
  }
});
$("#meBtn").addEventListener("click", accountPanel);
$("#syncBtn").addEventListener("click", accountPanel);
$("#scrim").addEventListener("click", closeDrawer);
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" && ui.me) closeModal(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { if ($("#modal").classList.contains("on") && ui.me) closeModal(); else if (ui.drawer) closeDrawer(); }
  if (e.key === "/" && !e.target.closest("input,textarea") && ui.view === "plan") { const q = $("#libq"); if (q) { e.preventDefault(); q.focus(); } }
});
document.addEventListener("focusout", e => {
  const note = e.target;
  if (!note.matches(".dnote")) return;
  const preview = note.previousElementSibling;
  if (!preview?.matches(".note-preview")) return;
  preview.textContent = splitParking(note.value).text || "Edit notes and parking";
  preview.hidden = false;
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "libq") { ui.lib.q = t.value; const l = $(".lib-list"); if (l) l.innerHTML = renderLibList(); return; }
  if (t.id === "exq") { ui.ex.q = t.value; $("#exgrid").innerHTML = renderExGrid(); return; }
  if (!canEdit()) return;
  if (t.classList.contains("dnote")) { autoGrow(t); saveDayField(t.dataset.date, "note", t.value); return; }
  if (t.classList.contains("dtitle")) { saveDayField(t.dataset.date, "title", t.value); return; }
  if (t.classList.contains("ref")) { clearTimeout(noteTimers["ref" + t.dataset.id]); const id = t.dataset.id, v = t.value; noteTimers["ref" + id] = setTimeout(() => patch({ [`bookings/${id}/ref`]: v || null }), 700); }
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.ex) { ui.ex[t.dataset.ex] = t.value; $("#exgrid").innerHTML = renderExGrid(); }
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest("[data-form]"); if (!f) return;
  e.preventDefault();
  const kind = f.dataset.form; const fd = new FormData(f);
  if (kind === "name") setName(fd.get("n"));
  if (kind === "comment") {
    const text = String(fd.get("t") || "").trim(); if (!text) return;
    if (!ui.me) return askName();
    const id = f.dataset.id;
    const entry = { by: me(), at: fb.api.serverTimestamp(), text, kind:"human" };
    if (session?.uid) entry.uid = session.uid;
    const date = id.startsWith("@") ? id.slice(1) : null;
    const ref = fb.api.ref(fb.db,BASE+"/comments/"+id);
    fb.api.push(ref,entry).then(()=>{
      addLog("commented on "+(date ? dayLabel(date,true) : place(id)?.name || "a place"),date ? null : id);
    }).catch(()=>toast("Couldn't post the comment."));
    f.reset();
  }
  if (kind === "place") savePlaceForm(f.dataset.id, fd);
});
const nativeNoteSizing = CSS.supports("field-sizing", "content");
function autoGrow(t) {
  if (nativeNoteSizing) return;
  t.style.height = "auto";
  t.style.height = (t.scrollHeight + 2) + "px";
}
function fitDayNotes() {
  if (nativeNoteSizing) return;
  const notes = $$(".dnote");
  notes.forEach(t => t.style.height = "auto");
  const heights = notes.map(t => t.scrollHeight + 2);
  notes.forEach((t, i) => t.style.height = heights[i] + "px");
}
window.addEventListener("resize", fitDayNotes);
function savePlaceForm(id, fd) {
  const name = String(fd.get("name") || "").trim(); if (!name) return;
  const photo = safeUrl(String(fd.get("photo") || ""));
  const fields = {
    name, area: fd.get("area"), duration: fd.get("duration"), summary: String(fd.get("summary") || "").trim() || null,
    description: String(fd.get("description") || "").trim() || null, link: safeUrl(String(fd.get("link") || "")) || null,
    "practical/fee": String(fd.get("fee") || "").trim() || null, "practical/hours": String(fd.get("hours") || "").trim() || null,
    "practical/bookingUrl": safeUrl(String(fd.get("bookingUrl") || "")) || null, "practical/bookAhead": !!fd.get("bookAhead"),
    category: fd.get("category") || null, tags: [...fd.getAll("vibe"), ...fd.getAll("who")],
    updatedBy: me(), updatedAt: Date.now(),
  };
  if (!id) {
    let nid = slug(name) || "place"; let k = 2; while (S.catalog[nid]) nid = `${slug(name)}-${k++}`;
    const p = { id: nid, todo: [], isNew: true, addedBy: me(), photos: photo ? [{ url: photo, credit: `added by ${me()}` }] : [] };
    for (const [k2, v] of Object.entries(fields)) setPathLocal(p, k2, v);
    patch({ [`catalog/${nid}`]: p }, `added a new place: ${name}`, nid);
    closeModal(); openDrawer({ type: "place", id: nid });
  } else {
    const paths = {}; for (const [k2, v] of Object.entries(fields)) paths[`catalog/${id}/${k2}`] = v;
    if (photo) { const list = photosOf(place(id)); list.push({ url: photo, credit: `added by ${me()}` }); paths[`catalog/${id}/photos`] = list; }
    patch(paths, `edited details of ${name}`, id);
    closeModal();
  }
}

/* ---------- drag & drop (desktop) ---------- */
let dropMark = null;
document.addEventListener("dragstart", (e) => {
  const el = e.target.closest && e.target.closest("[draggable=true][data-id]"); if (!el) return;
  ui.drag = { id: el.dataset.id, from: el.classList.contains("item") ? { date: el.dataset.date, slot: el.dataset.slot, idx: +el.dataset.idx } : null };
  e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", el.dataset.id);
  requestAnimationFrame(() => el.classList.add("dragging"));
});
document.addEventListener("dragover", (e) => {
  if (!ui.drag) return;
  const slot = e.target.closest && e.target.closest("[data-drop]");
  $$(".slot.over").forEach((s) => s !== slot && s.classList.remove("over"));
  if (!slot) { dropMark && dropMark.remove(); return; }
  e.preventDefault(); e.dataTransfer.dropEffect = "move";
  slot.classList.add("over");
  const items = $$(".item", slot).filter((x) => !x.classList.contains("dragging"));
  let before = null;
  for (const it of items) { const r = it.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { before = it; break; } }
  if (!dropMark) { dropMark = document.createElement("div"); dropMark.className = "drop-mark"; }
  if (before) slot.insertBefore(dropMark, before); else if (items.length) items[items.length - 1].after(dropMark); else { const em = $(".slot-empty", slot); em ? em.before(dropMark) : slot.appendChild(dropMark); }
});
document.addEventListener("drop", (e) => {
  if (!ui.drag) return;
  const slot = e.target.closest && e.target.closest("[data-drop]"); if (!slot) return;
  e.preventDefault();
  let idx = 0; for (const ch of slot.children) { if (ch === dropMark) break; if (ch.classList.contains("item") && !ch.classList.contains("dragging")) idx++; }
  // idx counts items excluding the dragged one; convert to index in the original array
  const d = ui.drag; const to = { date: slot.dataset.date, slot: slot.dataset.slot };
  if (d.from && d.from.date === to.date && d.from.slot === to.slot && d.from.idx < idx + 1 && d.from.idx <= idx) idx++;
  endDrag();
  moveItem(d.id, d.from, to, idx);
});
document.addEventListener("dragend", endDrag);
function endDrag() {
  $$(".dragging").forEach((x) => x.classList.remove("dragging")); $$(".slot.over").forEach((x) => x.classList.remove("over"));
  dropMark && dropMark.remove(); ui.drag = null;
  if (scheduleRender.pending) { scheduleRender.pending = false; scheduleRender(); }
}

/* ------------------------------------------------------------------ versions & export */
async function saveSnapshot(name) {
  name = name || prompt("Name this version", `Plan on ${new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })}`);
  if (!name) return;
  const snap = { name, by: me(), at: Date.now(), days: clone(S.days) };
  if (fb) await fb.api.push(fb.api.ref(fb.db, `${BASE}/snapshots`), snap); else { S.snapshots = S.snapshots || {}; S.snapshots["s" + Date.now()] = snap; scheduleRender(); }
  addLog(`saved a version: “${name}”`); toast("Version saved");
}
function snapDiff(then) {
  const out = []; const nm = (id) => (place(id) || { name: id }).name;
  const dates = [...new Set([...tripDates(), ...Object.keys(then || {})])].sort();
  for (const iso of dates) {
    const a = (then || {})[iso] || {}, b = S.days[iso] || {}; const rows = [];
    if ((a.title || "") !== (b.title || "")) rows.push({ k: "Title", was: a.title || "—", now: b.title || "—" });
    for (const sl of SLOTS) {
      const x = arr(a[sl]), y = arr(b[sl]);
      if (x.join() !== y.join()) rows.push({ k: SLOT_META[sl].label, was: x.map(nm).join(", ") || "—", now: y.map(nm).join(", ") || "—" });
    }
    if (fingerprint(a.alternatives)!==fingerprint(b.alternatives)) {
      const labels = d=>variants(d).map(([,v])=>v.title).join(", ") || "None";
      rows.push({k:"Alternatives",was:labels(a),now:labels(b)});
    }
    if (rows.length) out.push({ iso, rows });
  }
  return out;
}
function openCompare(k) {
  const s = S.snapshots && S.snapshots[k]; if (!s) return;
  const diff = snapDiff(s.days);
  openModal(`<h2>Compare with “${esc(s.name || "Untitled")}”</h2><p>${esc(s.by || "")} · ${esc(ago(s.at))}. ${diff.length ? `${diff.length} day${diff.length > 1 ? "s" : ""} changed since then.` : "Nothing has changed since this version."}</p>
    <div class="cmp">${diff.map((d) => `<div class="cmp-day"><div class="cmp-h"><b>${esc(dayLabel(d.iso, true))}</b><button class="btn sm ghost" data-act="putback" data-k="${esc(k)}" data-date="${d.iso}">Put back</button></div>
      ${d.rows.map((r) => `<div class="cmp-r"><span class="cmp-k">${esc(r.k)}</span><span class="cmp-was">${esc(r.was)}</span><span class="cmp-now">${esc(r.now)}</span></div>`).join("")}</div>`).join("")}</div>
    <div class="actions"><button class="btn ghost" data-act="modal-close">Close</button>${diff.length ? `<button class="btn primary" data-act="restore" data-k="${esc(k)}">Restore all</button>` : ""}</div>`, null, "wide");
}
function putBackDay(k, iso) {
  const s = S.snapshots && S.snapshots[k]; if (!s) return;
  const then = (s.days || {})[iso];
  daysTxn((d) => { if (then) d[iso] = clone(then); else delete d[iso]; }, `put ${dayLabel(iso)} back to “${s.name}”`);
  setTimeout(() => openCompare(k), 400);
}
async function restoreSnapshot(k) {
  const s = S.snapshots && S.snapshots[k]; if (!s) return;
  if (!confirm(`Replace the current day plan with “${s.name}”? The current plan is saved as a version first.`)) return;
  await saveSnapshot(`Before restoring “${s.name}”`);
  daysTxn(() => clone(s.days || {}), `restored the version “${s.name}”`);
}
function loadSnapshots() {
  if (!fb || loadSnapshots.on) { if (!fb && S.snapshots === null) S.snapshots = {}; return; }
  loadSnapshots.on = true;
  fb.api.onValue(fb.api.ref(fb.db, `${BASE}/snapshots`), (s) => { S.snapshots = s.val() || {}; scheduleRender(); });
}
function exportJson() {
  const { meta, trip, catalog, areas, days, bookings, votes, comments } = S;
  const blob = new Blob([JSON.stringify({ room: ROOM, exportedAt: new Date().toISOString(), meta, trip, catalog, areas, days, bookings, votes, comments }, null, 2)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `uae-trip-${ROOM}-${localISO()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ------------------------------------------------------------------ presence */
const SID = Math.random().toString(36).slice(2, 10);
function updatePresence() {
  if (!fb || !ui.me || locked || role === "viewer") return;
  const r = fb.api.ref(fb.db, `${BASE}/presence/${SID}`);
  fb.api.set(r, { name: ui.me, at: fb.api.serverTimestamp(), view: ui.view }).catch(() => {});
  if (!updatePresence.armed) { updatePresence.armed = true; fb.api.onDisconnect(r).remove(); setInterval(updatePresence, 5 * 60e3); }
}

/* ------------------------------------------------------------------ boot */
function applyData(d) {
  for (const k of ["meta", "trip", "catalog", "areas", "days", "bookings", "votes", "comments"]) if (d[k]) S[k] = d[k];
}
// Deploy private rules after provisioning the owner. A permission denial also
// switches older, public-mode clients to the Google sign-in screen.
const PRIVATE = false;
const sessionKey = "uae-session:" + ROOM;
const lockKey = "uae-locked:" + ROOM;
let session = JSON.parse(localStorage.getItem(sessionKey) || "null");
let restricted = PRIVATE || !!session || !!localStorage.getItem(lockKey) || params.has("signin");
let role = restricted ? "viewer" : "editor";
let auth, api, savedAt, shellReady = false, cacheFailed = false, locked = false;
const cacheKey = () => restricted ? CACHE_KEY + ":" + session?.uid : CACHE_KEY;
const canEdit = () => !locked && mode === "live" && ["owner","editor"].includes(role);
const mutations = new Set("event delete-comment clear-notes parking rm pick pick-place add-to fit-add add-modal add-here timing like book new-place edit-place snapshot restore putback".split(" "));
const blocked = () => toast(mode === "live" ? "View only. Ask the owner for edit access." : "Reconnect to edit the shared plan.");
function updateAccess() {
  const readOnly = !canEdit();
  document.body.classList.toggle("read-only",readOnly);
  for (const field of $$(".dnote,.dtitle,.ref,[data-form=comment] input")) field.readOnly = readOnly;
  const banner = $("#connection");
  banner.hidden = !readOnly && !cacheFailed;
  const copy = savedAt ? "Saved " + new Date(savedAt).toLocaleString() : restricted ? "No saved copy" : "Bundled itinerary";
  banner.textContent = cacheFailed ? "Device storage full. Offline copy may be outdated." :
    mode === "live" ? "View only" : (mode === "connecting" ? "Connecting" : "Offline") + " · " + copy + " · View only";
  if (mode === "local") {
    const retry = document.createElement("button");
    retry.textContent = "Reconnect";
    retry.onclick = () => location.reload();
    banner.append(retry);
  }
}
function forgetSession() {
  clearTimeout(saveCache.t);
  localStorage.removeItem(cacheKey());
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("trip-done:"+ROOM+":")) localStorage.removeItem(key);
  }
  localStorage.removeItem(sessionKey);
  session = null;
}
async function logout() {
  locked = true;
  document.body.classList.add("locked");
  forgetSession();
  if (auth) await api.signOut(auth);
  else {
    localStorage.setItem("uae-logout","1");
    $("#main").replaceChildren();
    closeModal();
    gate("Signed out on this device. Reconnect to finish signing out of Firebase.");
    return;
  }
  location.reload();
}
function gate(message, user) {
  locked = true;
  document.body.classList.add("locked");
  $("#account")?.remove();
  const panel = document.createElement("section");
  panel.className = "account";
  panel.id = "account";
  panel.innerHTML = `<h1>UAE Trip</h1><p role="status">${esc(message)}</p>
    ${user?`<p>Account ID<br><code>${esc(user.uid)}</code></p><button class="btn" id="leave">Sign out</button>`:
    auth?'<button class="btn primary" id="google">Sign in with Google</button>':""}
    <button class="btn" id="retry">Retry</button>`;
  document.body.append(panel);
  $("#retry").onclick = () => location.reload();
  if (user) $("#leave").onclick = logout;
  if ($("#google")) $("#google").onclick = async () => {
    try {
      await api.signInWithPopup(auth,new api.GoogleAuthProvider());
      location.reload();
    } catch (e) { panel.querySelector("p").textContent = "Sign-in failed. " + e.code; }
  };
}
function manageMembers() {
  if (!restricted || role !== "owner" || !canEdit()) return blocked();
  openModal(`<h2>Trip access</h2><p>Check the account ID with the traveler before granting access.</p>
    <form id="members">
      <label>Firebase account ID<input required type="text" name="uid" pattern="[A-Za-z0-9_\\-]{1,128}" autocomplete="off"></label>
      <label>Role<select name="role"><option value="viewer">Viewer</option><option value="editor">Editor</option><option value="agent">Agent</option><option value="">Remove access</option></select></label>
      <div class="trip-actions"><button class="btn primary">Apply</button><button type="button" class="btn" data-act="modal-close">Cancel</button></div>
      <p role="status"></p>
    </form>`);
  const form = $("#members");
  form.onsubmit = async e => {
    e.preventDefault();
    const data = new FormData(form);
    const uid = data.get("uid");
    const status = $("p",form);
    if (uid === session.uid) { status.textContent = "You cannot change your own access."; return; }
    try {
      await api.set(api.ref(fb.db,"members/"+ROOM+"/"+uid),data.get("role") || null);
      status.textContent = "Access updated.";
      form.reset();
    } catch { status.textContent = "Could not update access. Check your connection and permissions."; }
  };
}
function accountPanel() {
  openModal(`<h2>Account & offline access</h2><div class="account-info">
    <p>${restricted ? esc(ui.me)+" · "+esc(role) : "Link sharing is active. Anyone with the link can edit."}</p>
    <p>${shellReady?"App saved for offline use.":"Offline app download unavailable or still in progress."}
    ${savedAt?"Itinerary saved "+esc(new Date(savedAt).toLocaleString())+".":"No synced itinerary saved yet."}</p>
    <p>Open once online on this device. Offline, you can view saved plans and addresses and check off stops. Maps, photos and syncing need internet.</p>
    ${restricted?'<button id="leave" class="btn">Sign out & clear saved plan</button>':'<button id="rename" class="btn">Change name</button>'}
    ${restricted && role==="owner" ? '<button class="btn" id="manage">Manage access</button>' : ""}
    <button id="clear-trip" class="btn">Clear saved plan</button>
    <button class="btn" data-act="modal-close">Close</button></div>`);
  if (restricted) $("#leave").onclick = logout;
  else $("#rename").onclick = () => askName(true);
  if ($("#manage")) $("#manage").onclick = manageMembers;
  $("#clear-trip").onclick = () => {
    clearTimeout(saveCache.t);
    localStorage.removeItem(cacheKey());
    savedAt = null;
    closeModal();
    updateAccess();
    toast("Saved plan cleared. Live updates will save a new copy.");
  };
}
document.addEventListener("click", e => {
  if (!canEdit() && mutations.has(e.target.closest("[data-act]")?.dataset.act)) {
    e.preventDefault(); e.stopImmediatePropagation(); blocked();
  }
},true);
document.addEventListener("dragstart", e => {
  if (!canEdit()) { e.preventDefault(); e.stopImmediatePropagation(); }
},true);
document.addEventListener("submit", e => {
  if (!canEdit() && e.target.matches("[data-form=comment],[data-form=place],#trip-time")) {
    e.preventDefault(); e.stopImmediatePropagation(); blocked();
  }
},true);
window.addEventListener("online", () => {
  if (!fb) location.reload();
});
window.addEventListener("offline", () => {
  mode = "offline";
  renderChrome();
});
window.addEventListener("storage", e => {
  if (e.key === sessionKey && session && e.newValue !== JSON.stringify(session)) {
    locked = true;
    clearTimeout(saveCache.t);
    location.reload();
  }
});
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").then(()=>navigator.serviceWorker.ready)
    .then(()=>{ shellReady = true; }).catch(e=>console.warn("Offline install failed",e));
}
function restoreCopy() {
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey()) || "null");
    if (c?.catalog && c.days) { applyData(c); savedAt = c.savedAt; return true; }
  } catch {}
  return false;
}
async function boot() {
  if (restricted) {
    localStorage.removeItem(CACHE_KEY);
    document.body.classList.add("locked");
    if (session && !localStorage.getItem("uae-logout") && restoreCopy()) {
      ui.me = session.name;
      document.body.classList.remove("locked");
      render();
    } else gate("Connecting to your private trip…");
  } else {
    if (!restoreCopy()) {
      try { applyData(await loadSeed()); } catch (e) { console.warn("Seed load failed",e); }
    }
    render();
    if (!ui.me && navigator.onLine) askName();
  }
  try {
    const [app, db, identity] = await Promise.all([import(SDK+"firebase-app.js"),import(SDK+"firebase-database.js"),
      restricted ? import(SDK+"firebase-auth.js") : null]);
    api = {...app,...db,...identity};
  } catch {
    mode = "local";
    if (locked) gate("Connect to the internet to sign in.");
    else render();
    return;
  }
  const appi = api.initializeApp(FIREBASE_CONFIG);
  const db = api.getDatabase(appi);
  if (restricted) {
    auth = api.getAuth(appi);
    await auth.authStateReady();
    api.onAuthStateChanged(auth,user=>{
      if (!locked && session && session.uid !== user?.uid) {
        forgetSession();
        location.reload();
      }
    });
    if (localStorage.getItem("uae-logout")) {
      await api.signOut(auth);
      localStorage.removeItem("uae-logout");
    }
    const user = auth.currentUser;
    if (!user) {
      forgetSession();
      return gate("Sign in with your invited Google account.");
    }
    if (session && user.uid !== session.uid) { forgetSession(); location.reload(); return; }
    const member = api.ref(db,"members/"+ROOM+"/"+user.uid);
    const deny = () => {
      localStorage.setItem(lockKey,"1");
      forgetSession();
      gate("Ask the trip owner to grant access to this account ID.",user);
    };
    let started = false;
    api.onValue(member,snap=>{
      const value = snap.val();
      if (!["owner","editor","viewer"].includes(value)) return deny();
      if (started && value !== role) return location.reload();
      if (started) return;
      started = true;
      role = value;
      session = {uid:user.uid,name:user.displayName || "Traveler"};
      localStorage.setItem(sessionKey,JSON.stringify(session));
      localStorage.setItem(lockKey,"1");
      ui.me = session.name;
      locked = false;
      $("#account")?.remove();
      document.body.classList.remove("locked");
      render();
      connect(db);
    },deny);
    return;
  }
  connect(db);
}
function connect(db) {
  fb = { db, api };
  const pending = new Set(["meta","trip","catalog","areas","days","bookings","votes","comments"]);
  let connected = false;
  const R = (p) => api.ref(db, `${BASE}/${p}`);
  api.onValue(api.ref(db, ".info/connected"), (s) => { connected = !!s.val(); mode = connected && !pending.size ? "live" : (mode === "connecting" ? "connecting" : "offline"); renderChrome(); if (s.val()) { updatePresence(); if (!pending.size) saveCache(); }
    if (ui.view === "timeline") scheduleRender(); });
  setTimeout(() => { if (mode === "connecting") { mode = "offline"; renderChrome(); } }, 8000);

  const healed = {};
  const heal = async (what) => {
    if (healed[what[0]]) return; healed[what[0]] = true;
    const seed = await loadSeed(); const up = {};
    for (const k of what) if (seed[k]) up[k] = seed[k];
    if (Object.keys(up).length) { await api.update(api.ref(db, BASE), up); console.info("Seeded room from data/seed.json:", Object.keys(up)); }
  };
  const errored = e => {
    if (locked) return;
    if (/permission.denied/i.test(e.code || e.message)) {
      locked = true;
      localStorage.setItem(lockKey,"1");
      forgetSession();
      if (!restricted) location.reload();
      else gate("This account cannot read the trip.",auth.currentUser);
      return;
    }
    mode = "offline"; renderChrome();
  };
  const listen = (k, opts = {}) => api.onValue(R(k), (s) => {
    const v = s.val();
    if (!restricted && v == null && opts.heal) heal(opts.heal);
    S[k] = v || (k === "log" ? [] : {});
    if (k === "log") S.log = Object.values(v || {});
    pending.delete(k);
    if (!pending.size && connected && !locked) {
      mode = "live";
      saveCache();
    }
    scheduleRender();
  }, errored);
  listen("meta"); listen("trip"); listen("catalog", { heal: ["catalog", "areas", "trip", "meta"] }); listen("areas", { heal: ["areas"] });
  listen("days", { heal: ["days"] }); listen("bookings"); listen("votes"); listen("comments");
  api.onValue(R("presence"), s => { S.presence = s.val() || {}; renderChrome(); }, errored);
  api.onValue(api.query(R("log"), api.limitToLast(150)), (s) => { S.log = Object.values(s.val() || {}); scheduleRender(); });
  if (ui.view === "activity") loadSnapshots();
  setInterval(() => renderChrome(), 60e3);
}
boot();
