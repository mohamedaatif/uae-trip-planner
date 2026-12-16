#!/usr/bin/env node
// trip.mjs — safe, logged edits to the shared UAE trip plan (Firebase Realtime Database REST).
// Node 18+, no dependencies. Every write is validated and appended to the in-app activity feed.
// Run `node tools/trip.mjs help` for commands. Read AGENTS.md before editing.

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DB = "https://dubai-trip-planner-default-rtdb.firebaseio.com";
const SLOTS = ["morning", "afternoon", "evening"];
const DURATIONS = ["morning", "afternoon", "half-day", "full-day", "evening", "1-2h"];
const AREAS = ["Dubai", "Abu Dhabi", "Sharjah", "Hatta", "Desert", "Al Ain", "Fujairah", "Ras Al Khaimah", "Umm Al Quwain", "Al Dhafra"];
const VIBES = ["culture", "food", "adventure", "nature", "scenic", "shopping", "fun", "relaxing"];
const WHO = ["family", "couple", "friends"];
const TAGS = [...VIBES, ...WHO];
const CATEGORIES = ["museum", "heritage", "landmark", "food", "market", "outdoors", "tour", "themepark", "show", "wellness", "wildlife"];
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---- args
const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf("--" + name); if (i < 0) return def; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const flag = (name) => { const i = argv.indexOf("--" + name); if (i < 0) return false; argv.splice(i, 1); return true; };
const ROOM = (opt("room", process.env.TRIP_ROOM || "dubai-dec-2026")).replace(/[^a-zA-Z0-9_-]/g, "");
const AS = opt("as", process.env.TRIP_AGENT || "AI agent");
const DRY = flag("dry-run");
const QUIET_LOG = flag("no-log");
const BASE = `${DB}/plans/${ROOM}`;
const [cmd, ...args] = argv;

// ---- http
async function req(method, p, body) {
  const url = `${BASE}${p ? "/" + p : ""}.json`;
  if (DRY && method !== "GET") { console.log(`[dry-run] ${method} ${url}\n${JSON.stringify(body, null, 2)}`); return null; }
  const token = process.env.TRIP_ID_TOKEN;
  const endpoint = token ? url + "?auth=" + encodeURIComponent(token) : url;
  const r = await fetch(endpoint, { redirect: "error", method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${text}`);
  return text ? JSON.parse(text) : null;
}
const get = (p) => req("GET", p);
const patchRoom = (paths) => req("PATCH", "", { ...paths, "meta/updatedAt": { ".sv": "timestamp" }, "meta/updatedBy": AS });
async function log(text, ref) {
  if (QUIET_LOG) return;
  await req("POST", "log", { at: { ".sv": "timestamp" }, by: AS, kind: "agent", text, ...(ref ? { ref } : {}) });
}
const list = (v) => (Array.isArray(v) ? v.filter((x) => x != null) : v && typeof v === "object" ? Object.values(v) : []);
const fail = (m) => { throw new Error(m); };
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const readJsonArg = (a) => { if (!a) fail("missing JSON"); const s = fs.existsSync(a) ? fs.readFileSync(a, "utf8") : a; try { return JSON.parse(s); } catch (e) { fail("invalid JSON: " + e.message); } };
const isUrl = (u) => typeof u === "string" && /^https?:\/\/\S+$/.test(u);

async function tripDates() {
  const m = (await get("meta")) || {};
  const out = []; const start = m.startDate || "2026-12-13", end = m.endDate || "2027-01-03";
  for (let d = new Date(start + "T00:00:00Z"); d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}
async function assertDay(date) { if (!isDate(date)) fail(`bad date ${date} (YYYY-MM-DD)`); const ds = await tripDates(); if (!ds.includes(date)) fail(`${date} is outside the trip (${ds[0]} … ${ds.at(-1)})`); }
function assertSlot(s) { if (!SLOTS.includes(s)) fail(`slot must be one of ${SLOTS.join(", ")}`); }
async function assertPlace(id) { const p = await get(`catalog/${encodeURIComponent(id)}`); if (!p) fail(`no place with id "${id}" — run: node tools/trip.mjs search <words>`); return p; }

function validatePlace(p, { partial = false } = {}) {
  const errs = [];
  if (!partial) {
    if (!p.id || !/^[a-z0-9][a-z0-9-]{1,60}$/.test(p.id)) errs.push("id: kebab-case, 2–60 chars");
    if (!p.name) errs.push("name required");
    if (!AREAS.includes(p.area)) errs.push(`area must be one of: ${AREAS.join(", ")}`);
    if (!DURATIONS.includes(p.duration)) errs.push(`duration must be one of: ${DURATIONS.join(", ")}`);
    if (!p.description) errs.push("description required");
    if (!p.hidden && !CATEGORIES.includes(p.category)) errs.push(`category must be one of: ${CATEGORIES.join(", ")}`);
    if (!p.hidden && !(p.tags || []).some((x) => VIBES.includes(x))) errs.push(`tags need at least one vibe (${VIBES.join(", ")}) — add every vibe that fits`);
  } else {
    if ("area" in p && !AREAS.includes(p.area)) errs.push(`area must be one of: ${AREAS.join(", ")}`);
    if ("duration" in p && !DURATIONS.includes(p.duration)) errs.push(`duration must be one of: ${DURATIONS.join(", ")}`);
    if ("id" in p) errs.push("id cannot be changed");
    if ("category" in p && !CATEGORIES.includes(p.category)) errs.push(`category must be one of: ${CATEGORIES.join(", ")}`);
  }
  if (p.tags && (!Array.isArray(p.tags) || p.tags.some((t) => !TAGS.includes(t)))) errs.push(`tags must be from vibes [${VIBES.join(", ")}] and good-for [${WHO.join(", ")}]`);
  for (const k of ["link"]) if (p[k] != null && !isUrl(p[k])) errs.push(`${k} must be an http(s) URL or null`);
  if (p.practical && p.practical.bookingUrl != null && p.practical.bookingUrl !== "" && !isUrl(p.practical.bookingUrl)) errs.push("practical.bookingUrl must be a URL");
  if (p.photos && (!Array.isArray(p.photos) || p.photos.some((x) => !x || !isUrl(x.url)))) errs.push("photos must be [{url, credit?, license?, source?, caption?}]");
  if (p.geo && !(isFinite(p.geo.lat) && isFinite(p.geo.lng) && p.geo.lat > 22 && p.geo.lat < 27 && p.geo.lng > 51 && p.geo.lng < 57)) errs.push("geo must be {lat,lng} inside the UAE");
  if (p.status && !["open", "closed", "check"].includes(p.status)) errs.push("status must be open | closed | check");
  for (const k of ["todo", "tips", "sources"]) if (p[k] && !Array.isArray(p[k])) errs.push(`${k} must be an array of strings`);
  if (errs.length) fail("invalid place:\n  - " + errs.join("\n  - "));
}
const fmtSlot = (date, slot) => { const d = new Date(date + "T00:00:00Z"); return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()]} ${d.getUTCDate()} · ${slot}`; };

async function editDay(date, slot, fn) {
  await assertDay(date); assertSlot(slot);
  const cur = list(await get(`days/${date}/${slot}`));
  const next = fn(cur.slice());
  await patchRoom({ [`days/${date}/${slot}`]: next.length ? next : null });
  return { cur, next };
}

// ---- commands
const C = {
  help() {
    console.log(`Usage: node tools/trip.mjs <command> [args] [--as "Agent name"] [--room ${ROOM}] [--dry-run]

Read
  plan                               readable itinerary with ids
  day <date>                         one day as JSON
  place <id>                         one place as JSON
  search <words…>                    find place ids
  get <path>                         raw JSON at plans/<room>/<path>
  validate                           integrity check (ids, dates, URLs)

Day plan
  alternative <date> <file|json>      create a named alternative without changing the active plan
  add <date> <slot> <placeId> [index]
  remove <date> <slot> <placeId>
  move <placeId> <fromDate> <fromSlot> <toDate> <toSlot> [index]
  set-slot <date> <slot> <id,id,…|->  replace a whole slot ("-" empties it)
  title <date> "<text>"              day title ("-" clears)
  parking day|area|place <date-or-id> <key> <file|json|->  save one parking entry ("-" clears it)
  note <date> "<text>"               day note ("-" clears)

Places & areas
  put-place <file|json>              add a NEW place (full schema, see AGENTS.md)
  patch-place <id> <file|json>       merge fields into a place (practical is merged too)
  add-photo <id> <url> [credit] [caption] [source]
  put-area <file|json>               add/replace an area guide
  comment <placeId> "<text>"         leave a comment on a place

Other
  snapshot "<name>"                  save the current day plan as a version (do this before big changes)
  log "<text>"                       write a free-form entry to the activity feed
  export                             write the live catalog/areas/days/trip/meta to data/seed.json (offline fallback)
`);
  },
  async plan() {
    const [days, cat] = await Promise.all([get("days"), get("catalog")]);
    for (const date of await tripDates()) {
      const d = (days || {})[date] || {};
      console.log(`\n${fmtSlot(date, "").replace(" · ", "")}  ${date}${d.title ? "  — " + d.title : ""}`);
      for (const s of SLOTS) { const ids = list(d[s]); console.log(`  ${s.padEnd(9)} ${ids.map((id) => `${(cat[id] || {}).name || "??"} [${id}]`).join(", ") || "·"}`); }
      for (const [key,r] of Object.entries(d.parking || {})) console.log(`  parking   [${key}] ${r.area || "Whole day"} · ${r.name} · Waze: ${r.waze} · ${r.instructions || ""}`);
      for (const [key,v] of Object.entries(d.alternatives || {})) console.log(`  option    [${key}] ${v.title} · ${v.description || ""}`);
      if (d.note) console.log(`  note      ${d.note}`);
    }
  },
  async day(date) { console.log(JSON.stringify(await get(`days/${date}`), null, 2)); },
  async place(id) { console.log(JSON.stringify(await assertPlace(id), null, 2)); },
  async get(p = "") { console.log(JSON.stringify(await get(p), null, 2)); },
  async search(...words) {
    const cat = (await get("catalog")) || {}; const q = words.join(" ").toLowerCase().split(/\s+/).filter(Boolean);
    for (const p of Object.values(cat)) { const hay = `${p.id} ${p.name} ${p.area} ${p.neighborhood || ""} ${(p.tags || []).join(" ")}`.toLowerCase(); if (q.every((w) => hay.includes(w))) console.log(`${p.id.padEnd(32)} ${p.hidden ? "(block) " : ""}${p.name} — ${p.area}`); }
  },
  async add(date, slot, id, index) {
    const p = await assertPlace(id);
    await editDay(date, slot, (a) => { a.splice(index == null ? a.length : +index, 0, id); return a; });
    await log(`added ${p.name} to ${fmtSlot(date, slot)}`, id); console.log("✓ added");
  },
  async remove(date, slot, id) {
    const p = await assertPlace(id);
    const { cur } = await editDay(date, slot, (a) => { const i = a.indexOf(id); if (i < 0) fail(`${id} is not in ${date} ${slot}`); a.splice(i, 1); return a; });
    await log(`removed ${p.name} from ${fmtSlot(date, slot)}`, id); console.log("✓ removed", cur.length - 1, "left");
  },
  async move(id, fd, fs_, td, ts, index) {
    const p = await assertPlace(id); await assertDay(fd); await assertDay(td); assertSlot(fs_); assertSlot(ts);
    const days = (await get("days")) || {};
    const from = list((days[fd] || {})[fs_]); const i = from.indexOf(id); if (i < 0) fail(`${id} is not in ${fd} ${fs_}`);
    from.splice(i, 1);
    const to = fd === td && fs_ === ts ? from : list((days[td] || {})[ts]);
    to.splice(index == null ? to.length : +index, 0, id);
    await patchRoom({ [`days/${fd}/${fs_}`]: from.length ? from : null, [`days/${td}/${ts}`]: to.length ? to : null });
    await log(`moved ${p.name} to ${fmtSlot(td, ts)}`, id); console.log("✓ moved");
  },
  async "set-slot"(date, slot, ids) {
    const want = !ids || ids === "-" ? [] : ids.split(",").map((s) => s.trim()).filter(Boolean);
    for (const id of want) await assertPlace(id);
    await editDay(date, slot, () => want);
    await log(`set ${fmtSlot(date, slot)} to: ${want.join(", ") || "nothing"}`); console.log("✓ set");
  },
  async title(date, text) { await assertDay(date); await patchRoom({ [`days/${date}/title`]: !text || text === "-" ? null : text }); await log(`retitled ${fmtSlot(date, "").replace(" · ", "")}: “${text}”`); console.log("✓"); },
  async note(date, text) { await assertDay(date); await patchRoom({ [`days/${date}/note`]: !text || text === "-" ? null : text }); await log(`updated the note for ${fmtSlot(date, "").replace(" · ", "")}`); console.log("✓"); },
  async alternative(date, source) {
    await assertDay(date);
    const plan = readJsonArg(source);
    if (!plan || typeof plan.title !== "string" || !plan.title.trim() || plan.title.length > 80)
      fail("Give the alternative a title up to 80 characters");
    plan.title = plan.title.trim();
    if (typeof plan.description !== "string" || !plan.description.trim() || plan.description.length > 180)
      fail("Include a short description up to 180 characters");
    for (const [name,value] of Object.entries(plan)) {
      if (SLOTS.includes(name)) {
        if (!Array.isArray(value) || value.some(id=>typeof id !== "string")) fail(name+" must be an array of place IDs");
      } else if (!["title","description","note","hint","routeFrom"].includes(name) || typeof value !== "string") {
        fail("Unsupported alternative field: "+name);
      }
    }
    const [day,cat] = await Promise.all([get("days/"+date),get("catalog")]);
    const titles = [day?.title,...Object.values(day?.alternatives || {}).map(v=>v.title)];
    if (titles.some(t=>t?.trim().toLowerCase()===plan.title.toLowerCase())) fail("Choose a distinct title");
    for (const slot of SLOTS) for (const id of plan[slot] || []) {
      if (!cat || !Object.hasOwn(cat,id) || cat[id].status==="closed") fail("Unknown or closed place: "+id);
    }
    const key = randomUUID();
    await patchRoom({[`days/${date}/alternatives/${key}`]:plan});
    await log(`created alternative “${plan.title}” for ${date}`);
    console.log("✓ alternative",key);
  },
  async parking(scope, target, key, src) {
    const collection = new Map([["day","days"],["area","areas"],["place","catalog"]]).get(scope);
    const valid = value => typeof value === "string" && /^[a-zA-Z0-9_-]+$/.test(value) && !(value in Object.prototype);
    if (!collection || !valid(target) || !valid(key)) fail("Use parking day|area|place <date-or-id> <key> <json|->");
    const record = src === "-" ? null : readJsonArg(src);
    if (src !== "-") {
      if (!record || !["name","waze"].every(k=>typeof record[k] === "string" && record[k].trim())) fail("Parking needs name and waze");
      for (const [field,value] of Object.entries(record)) {
        if (!["area","name","waze","instructions","source"].includes(field) || typeof value !== "string") fail("Invalid parking field: " + field);
      }
      if (record.source && !isUrl(record.source)) fail("Invalid parking source URL");
    }
    if (scope === "day") await assertDay(target);
    else if (!await get(collection + "/" + target)) fail("Unknown " + scope + " " + target);
    await patchRoom({[`${collection}/${target}/parking/${key}`]:record});
    await log(`${record?"updated":"removed"} parking for ${target} (${key})`,scope==="place"?target:null);
    console.log("✓ parking " + key);
  },
  async "put-place"(src) {
    const p = readJsonArg(src); validatePlace(p);
    if (await get(`catalog/${p.id}`)) fail(`"${p.id}" already exists — use patch-place`);
    p.isNew = true; p.updatedBy = AS; p.updatedAt = { ".sv": "timestamp" };
    await patchRoom({ [`catalog/${p.id}`]: p }); await log(`added a new place: ${p.name}`, p.id); console.log("✓ added", p.id);
  },
  async "patch-place"(id, src) {
    await assertPlace(id); const p = readJsonArg(src); validatePlace(p, { partial: true });
    const paths = {};
    for (const [k, v] of Object.entries(p)) {
      if (k === "practical" && v && typeof v === "object") for (const [k2, v2] of Object.entries(v)) paths[`catalog/${id}/practical/${k2}`] = v2;
      else paths[`catalog/${id}/${k}`] = v;
    }
    paths[`catalog/${id}/updatedBy`] = AS; paths[`catalog/${id}/updatedAt`] = { ".sv": "timestamp" };
    await patchRoom(paths); await log(`updated ${Object.keys(p).join(", ")} for ${(await get(`catalog/${id}/name`))}`, id); console.log("✓ patched");
  },
  async "add-photo"(id, url, credit, caption, source) {
    const p = await assertPlace(id); if (!isUrl(url)) fail("url must be http(s)");
    const head = await fetch(url, { method: "HEAD" }).catch(() => null);
    if (!head || !head.ok || !(head.headers.get("content-type") || "").startsWith("image/")) fail(`url does not return an image (status ${head && head.status}, type ${head && head.headers.get("content-type")})`);
    const photos = list(p.photos); if (photos.some((x) => x.url === url)) fail("photo already present");
    photos.push({ url, ...(credit ? { credit } : {}), ...(caption ? { caption } : {}), ...(source ? { source } : {}) });
    await patchRoom({ [`catalog/${id}/photos`]: photos }); await log(`added a photo to ${p.name}`, id); console.log("✓ photo added (", photos.length, "total )");
  },
  async "put-area"(src) {
    const a = readJsonArg(src);
    if (!a.id || !/^[a-z0-9-]+$/.test(a.id) || !a.name) fail("area needs id (kebab-case) and name");
    await patchRoom({ [`areas/${a.id}`]: a }); await log(`updated the ${a.name} area guide`); console.log("✓ area", a.id);
  },
  async comment(id, text) { const p = await assertPlace(id); if (!text) fail("text required"); await req("POST", `comments/${id}`, { by: AS, kind: "agent", at: { ".sv": "timestamp" }, text }); await log(`commented on ${p.name}: “${text.slice(0, 80)}”`, id); console.log("✓"); },
  async snapshot(name) { if (!name) fail("name required"); const days = await get("days"); await req("POST", "snapshots", { name, by: AS, at: { ".sv": "timestamp" }, days }); await log(`saved a version: “${name}”`); console.log("✓ snapshot saved"); },
  async log(text) { if (!text) fail("text required"); await log(text); console.log("✓"); },
  async validate() {
    const [cat, days, meta] = await Promise.all([get("catalog"), get("days"), get("meta")]);
    const problems = []; const dates = await tripDates();
    if (!cat) problems.push("catalog is missing (the app will self-heal from data/seed.json on next load)");
    for (const [id, p] of Object.entries(cat || {})) {
      if (p.id !== id) problems.push(`catalog/${id}: id field is "${p.id}"`);
      if (!p.name) problems.push(`catalog/${id}: no name`);
      if (!p.hidden && !AREAS.includes(p.area)) problems.push(`catalog/${id}: unknown area "${p.area}"`);
      for (const ph of list(p.photos)) if (!isUrl(ph.url)) problems.push(`catalog/${id}: bad photo url`);
    }
    for (const [date, d] of Object.entries(days || {})) {
      for (const [key,v] of Object.entries(d.alternatives || {})) {
        const prefix = `days/${date}/alternatives/${key}`;
        if (!v.title) problems.push(prefix+": missing title");
        for (const slot of SLOTS) for (const id of list(v[slot])) {
          if (!cat || !Object.hasOwn(cat,id) || cat[id].status==="closed") problems.push(prefix+": unknown or closed place "+id);
        }
      }
      if (!dates.includes(date)) problems.push(`days/${date}: outside ${meta && meta.startDate}…${meta && meta.endDate}`);
      for (const s of SLOTS) for (const id of list(d[s])) {
        if (!cat || !cat[id]) problems.push(`days/${date}/${s}: unknown place "${id}"`);
        else if (cat[id].status === "closed") problems.push(`days/${date}/${s}: "${id}" is marked closed`);
      }
    }
    console.log(problems.length ? "Problems:\n  - " + problems.join("\n  - ") : `✓ OK — ${Object.keys(cat || {}).length} places, ${Object.keys(days || {}).length} days`);
    if (problems.length) process.exitCode = 1;
  },
  async export() {
    if (process.env.TRIP_ID_TOKEN) fail("Private trip data must stay out of the public fallback.");
    const [meta, trip, catalog, areas, days] = await Promise.all(["meta", "trip", "catalog", "areas", "days"].map(get));
    const file = path.join(ROOT, "data", "seed.json");
    fs.writeFileSync(file, JSON.stringify({ meta, trip, catalog, areas, days }, null, 1));
    console.log("✓ wrote", path.relative(process.cwd(), file), "— commit and push it so the offline fallback matches the live plan");
  },
};

if (!cmd || !C[cmd]) { C.help(); process.exit(cmd ? 1 : 0); }
try { await C[cmd](...args); } catch (e) { console.error("✖ " + e.message); process.exitCode = 1; }
