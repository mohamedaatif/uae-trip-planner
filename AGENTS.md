# Agent guide: UAE trip planner

This is for AI agents (Claude, Codex, or any other) that help plan this trip. Read it before you change anything.

The trip is a family visit to the UAE from Sun 13 Dec 2026. Aatif leaves Sun 27 Dec; Zulfiya stays with her family until Sun 3 Jan 2027. Home base is with family in Al Qusais, east Dubai, right by the Sharjah border, about 15 min from DXB.
The live app is at <https://mohamedaatif.github.io/uae-trip-planner/>. People use it at the same time you edit, and every change shows up on their screens right away.

## How it works

When private access is active, use the agent role and a Firebase ID token via TRIP_ID_TOKEN as described in ACCESS.md. Never export authenticated data to the public seed. The open-access and export instructions below apply only to public rooms.

- `index.html`, `assets/app.js` and `assets/app.css` make up a static app on GitHub Pages. They contain **no trip content**.
- All content lives in **Firebase Realtime Database** under one room:
  `https://dubai-trip-planner-default-rtdb.firebaseio.com/plans/dubai-dec-2026`.
  That covers places, area guides, the day plan, bookings, likes, comments, the activity log and saved versions.
- The database rules allow open reads and writes under `plans/<room>` and nothing else. You need no API key for REST.
- `data/seed.json` is the offline fallback. If the room's `catalog` or `days` is ever missing, the app restores it from this file.

## The safe way to edit: `tools/trip.mjs`

`tools/trip.mjs` needs Node 18 or later and no install. It checks ids, dates, slots, areas and URLs, and records each change in the in-app Activity feed under your name.

```bash
node tools/trip.mjs help
node tools/trip.mjs plan                                   # readable itinerary with ids
node tools/trip.mjs validate                               # integrity check, run before and after
node tools/trip.mjs search hatta                           # find ids
node tools/trip.mjs --as "Claude" snapshot "Before Hatta rework"
node tools/trip.mjs --as "Claude" move hatta-heritage 2026-12-19 afternoon 2026-12-19 morning
node tools/trip.mjs --as "Claude" add 2026-12-22 afternoon etihad-museum
node tools/trip.mjs --as "Claude" note 2026-12-19 "Fireworks confirmed 8pm at the Hatta Sign"
node tools/trip.mjs --as "Claude" patch-place louvre '{"practical":{"hours":"10am–6:30pm, closed Mon"},"status":"open"}'
node tools/trip.mjs --as "Claude" add-photo al-seef "https://upload.wikimedia.org/…jpg" "Photographer" "Al Seef at dusk" "https://commons.wikimedia.org/wiki/File:…"
node tools/trip.mjs --as "Claude" put-place new-place.json
node tools/trip.mjs --as "Claude" comment burj-khalifa "7:30pm slots are AED 149 cheaper than sunset."
```

Always pass `--as "<your name>"` so people can tell who changed what. Use `--dry-run` to print a request without sending it. Use `--room v2-test` to experiment in a scratch room.

## Day alternatives

When asked for an alternative, preserve the active itinerary. Read the day and current alternatives first. Use a distinct title up to 80 characters and a description up to 180 characters explaining when to pick this option. Include parking and travel instructions in the note. Reference existing catalog IDs, ordered by visit. Never change bookings when proposing an option.

```bash
node tools/trip.mjs --as "Agent name" alternative 2026-12-16 '{"title":"Short evening","description":"One meal if we start late","evening":["logma"],"note":"Add verified parking advice here."}'
```

This creates one fresh child at `days/<date>/alternatives/<id>`. An alternative is a flat day object with title, description, morning, afternoon, evening, note, hint, routeFrom and optional times and parking. Omitted slots are empty. The CLI accepts the text fields and slot arrays. The app also preserves structured times and parking on copies. Never nest alternatives or include activeId. The day root remains the active plan. For the connected UAE Trip Assistant, call `listAlternatives` for the latest revision before each `createAlternative` or `updateAlternative`. Use `activateAlternative` only on an explicit request to switch to a named plan. The app also supports switching via **Use this plan**. Never replace the active day to save an alternative.

## Parking for driving days

Include parking when planning a driving day, without waiting for a separate request. Respect any explicit transit plan. Recommend one convenient lot for a walkable cluster. For a day with multiple drives, give each parking area its own entry in visit order. Account for picking up the car again. Verify the vehicle entrance and search phrase with a reliable source, cite it, and flag uncertain fees, hours or access. Never invent a Waze pin. Avoid changing existing guidance unless the request calls for it.

Store one record at `days/<date>/parking/<key>` for that outing. Use a stable key such as `01-deira`. Reuse the same key when revising it. Use `areas/<areaId>/parking/<key>` or `catalog/<placeId>/parking/<key>` for general advice that applies to every visit. The app shows day-specific parking instead of reusable suggestions when present, so include every required car move on that day. Leave the area blank for whole-day parking.

```json
{"area":"Area or stop","name":"Parking facility and entrance","waze":"Exact search phrase","instructions":"Entrance, payment, walking directions, return and backup","source":"https://example.org/replace-with-verified-source"}
```

Only name and waze are required by the app. Replace all placeholders. Use `node tools/trip.mjs --as "Agent name" parking day YYYY-MM-DD 01-main parking.json`, or replace `day YYYY-MM-DD` with `area AREA_ID` or `place PLACE_ID`. Pass `-` instead of the file to remove only that key. Check existing keys first.

If a connector only supports changing the day note, preserve the current note and append one line per parking area in this format. Omit the bracketed label for the whole day. Include any source in the instructions. Update matching lines in place and keep other lines intact.

```text
Parking [Area or stop]: Facility name | Waze: Exact search phrase | Entrance and walking instructions
```

## Ground rules

These come from the travellers. The live copy is at `plans/dubai-dec-2026/trip/rules`.

1. **No Christmas-themed activities, ever.** Plan Dec 24 and 25 neutrally. Expo City's "Winter City" (Dec 11–31, evenings) is Christmas-themed, so don't schedule it.
2. **Her dad works Monday to Friday.** Full-family plans go on weekday evenings or on Saturday and Sunday. The Abu Dhabi leg stays on weekdays.
3. **Friday prayer is about 12:45pm.** Deira and Bur Dubai souks are quiet or closed on Friday mornings. Sharjah museums open only 4–8pm on Fridays.
4. **Rest days are low-key but active:** cultural breakfasts, hammam or spa, cafés, gentle sightseeing, food. Not pool or beach days.
5. **Transport:** the family car is likely free for the whole trip, so plan driving days freely. For Old Dubai and Deira, prefer the Metro Green Line from Al Qusais. Roads across the Dubai–Sharjah border jam from about 7 to 10am and 5 to 9pm. Day routes in the app start from `trip.home.mapsQuery`. Set `days/<d>/routeFrom` to `"none"` (or another start point) on days that begin away from home.
6. **A vacation, not a packed tour:** he grew up in Abu Dhabi and she grew up in Dubai. Some touristy highlights are welcome, but keep days unhurried: one main thing a day (two at most), slow mornings, good food, family time.
7. **Fixed times:** land DXB Sun 13 Dec at 20:55. Aatif flies out Sun 27 Dec at 17:00 (leave home about 13:45). Zulfiya flies Sun 3 Jan (time TBC). Dec 28 – Jan 3 are her days with family: keep them family-paced. Jan 1 is a public holiday.

## Guardrails

- **Take a snapshot before any change that touches more than two slots** (`snapshot "<why>"`). People can restore it from the Activity tab.
- **Never rename the room, and never write outside `plans/dubai-dec-2026/`.** Never `PUT` the room root or `catalog`/`days` as a whole: that wipes other people's work. Write the narrowest path you can, either with PATCH on the room using slash keys or through `trip.mjs`.
- **Never change or reuse a place `id`.** Day slots reference places by id. To retire a place, set `"status":"closed"` with a `statusNote`; don't delete it.
- **Don't touch `votes`, `comments` written by people, `bookings`, or `presence`.** Those belong to the humans. You may add your own comment.
- **Validate before and after:** `node tools/trip.mjs validate`.
- **Cite sources.** Put URLs in the place's `sources` array. Mark anything you couldn't confirm as `"status":"check"` and explain it in `statusNote`.
- **Photos:** use real, verified image URLs, preferably the 1280px `thumburl` from the Wikimedia Commons API, with `credit`, `license` and `source`. Never guess a file URL. `add-photo` rejects anything that isn't an image.
- **Keep the fallback fresh.** After a batch of edits, run `node tools/trip.mjs export`, then commit and push `data/seed.json`.
- Don't put booking references, passport details or other private data in the database: anyone with the link can read it.

## Schema (`plans/dubai-dec-2026/…`)

```jsonc
meta:   { schema: 2, title, startDate: "2026-12-13", endDate: "2027-01-03", updatedAt, updatedBy }
trip:   { title, subtitle, base, home: {label, mapsQuery}, travelers: {key:{name}}, flights: {outbound|arrive|depart|departZulfiya: {date, title?, label, blocksDay?, slots?}},
          weekdayHints: {"0".."6": "chip text"}, rules: [string] }

days/<YYYY-MM-DD>: {
  title?: string,              // "Abu Dhabi · Saadiyat museums"
  morning?:   [placeId],       // ordered; empty slots are simply absent
  afternoon?: [placeId],
  evening?:   [placeId],
  note?: string,               // timings, caveats, who's joining
  hint?: string,               // optional extra chip in the day header
  routeFrom?: string           // start of the day's Google Maps route; defaults to trip.home.mapsQuery, "none" = no origin
}

catalog/<id>: {
  id, name, area,              // area ∈ Dubai | Abu Dhabi | Sharjah | Hatta | Desert | Al Ain | Fujairah | Ras Al Khaimah | Umm Al Quwain | Al Dhafra
  areaId?,                     // links to an area guide: dubai-old | dubai-downtown | dubai-jumeirah | dubai-marina | dubai-expo | abu-dhabi | sharjah | hatta | al-ain | desert | fujairah | ras-al-khaimah
  neighborhood?,
  category,                    // ONE of: museum | heritage | landmark | food | market | outdoors | tour | themepark | show | wellness | wildlife
  summary,                     // one line, shown on cards
  description,                 // 2–4 sentences
  duration,                    // morning | afternoon | half-day | full-day | evening | 1-2h
  bestTime?, location,         // location: address + how to get there (text)
  geo?: { lat, lng },          // used for "Route in Google Maps"
  link?: url|null, mapsUrl?: url,
  photos?: [{ url, full?, credit?, license?, source?, caption?, fallback? }],
  practical: { bookAhead: bool, fee?, hours?, note?, bookingUrl? },
  tags: [...vibes, ...goodFor], // vibes (ALL that fit): culture | food | adventure | nature | scenic | shopping | fun | relaxing
                               // goodFor: family | couple | friends   e.g. ["culture","scenic","family","couple"]
  todo?: [string],             // "Don't miss" list
  tips?: [string],
  status?: open|closed|check, statusNote?,
  sources?: [url], isNew?: bool,
  hidden?: true                // a generic "quick block" like "Family dinner at home"
}

areas/<areaId>: { id, name, emirate, tagline, summary, vibe:[..], highlights:[..], eat:[{name, what}],
                  tips:[..], gettingThere, bestFor, geo, photos:[..], sources:[..], order }

bookings/<placeId>: { status: todo|booked|skip, ref?, by, at }   // humans only
votes/<placeId>/<personKey>: "<Name>"                            // humans only
comments/<placeId>/<pushId>: { by, at, text, kind: human|agent }
log/<pushId>: { at, by, kind: human|agent, text, ref?: placeId } // the activity feed
snapshots/<pushId>: { name, by, at, days }                       // saved versions of `days`
presence/<sessionId>: { name, at, view }                         // who's online
```

## Raw REST, if you can't run Node

```bash
DB=https://dubai-trip-planner-default-rtdb.firebaseio.com/plans/dubai-dec-2026

# read
curl -s "$DB/days/2026-12-19.json"
curl -s "$DB/catalog/louvre.json"

# replace one slot (an ordered array of ids that exist in catalog)
curl -s -X PATCH "$DB.json" -d '{"days/2026-12-19/afternoon":["hatta-heritage","hatta-honey"],"meta/updatedBy":"Claude","meta/updatedAt":{".sv":"timestamp"}}'

# change a day note
curl -s -X PATCH "$DB.json" -d '{"days/2026-12-19/note":"Leave by 7:30am."}'

# update fields of a place, without replacing the whole object
curl -s -X PATCH "$DB/catalog/louvre.json" -d '{"practical/fee":"AED 70","status":"open","updatedBy":"Claude"}'

# add a new place (check that the id is unused first: GET should return null)
curl -s "$DB/catalog/my-new-place.json"
curl -s -X PUT "$DB/catalog/my-new-place.json" -d @my-new-place.json

# log what you did (shows in the Activity tab)
curl -s -X POST "$DB/log.json" -d '{"by":"Claude","kind":"agent","text":"moved Hatta heritage to the morning","at":{".sv":"timestamp"}}'
```

## Ideas for what to work on

- Keep vibes honest and complete: a place gets **every** vibe that fits (the Louvre is culture + scenic; Bu Qtair is food + scenic) and exactly one category.
- Fill gaps: places without `photos`, `geo`, `practical.hours` or `bookingUrl` (`node tools/trip.mjs validate` and `plan` help you spot them).
- Re-check `status: "check"` items close to their date, for example Hatta fireworks, Guggenheim hours and Qasr Al Hosn hours.
- Watch for weather, closures and event changes during the trip, and leave a comment on the affected place.
- Suggest swaps as comments first. Edit the plan directly only when asked, or when something is clearly broken, such as a closure.
