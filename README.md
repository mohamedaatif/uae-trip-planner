# UAE trip planner (Dec 13, 2026 – Jan 3, 2027)

A shared, live itinerary for the family trip. Open it, pick your name, and plan together. Changes sync to everyone instantly.

**Live:** <https://mohamedaatif.github.io/uae-trip-planner/>

- **Plan:** all 22 days. Drag places from the side panel onto a morning, afternoon or evening slot, or tap **+** to get the best-fitting places for that slot, starting with your shortlist. Name each day and add notes.
- **Explore:** area guides and every place we've found, with photos, hours, prices, tips and map links. Tap the heart to shortlist anything you want to do, then **Plan** to see the best open slots for it.
- **Bookings:** everything in the plan that needs a ticket. Mark it booked and add the reference.
- **Activity:** who changed what (people and AI agents), the trip's ground rules, saved versions you can restore, and the share link.

## How it's built

- A static site (`index.html`, `assets/`) served by GitHub Pages from `main`. There's no build step.
- Live data comes from Firebase Realtime Database, project `dubai-trip-planner`, path `plans/dubai-dec-2026`.
  - Use `?room=<name>` for a separate board, for example `?room=v2-test` for experiments.
- `data/seed.json` is the offline fallback. The app also uses it to restore a wiped room.
- AI agents edit the data directly (no redeploy) with `node tools/trip.mjs`. See [AGENTS.md](AGENTS.md).
- To let ChatGPT (including the phone app) or Claude edit the plan, see [integrations/README.md](integrations/README.md).

## Offline access and sign-in

Open the avatar menu to check offline readiness. Saved itineraries are read-only offline. Today checkmarks work on this device. [Private access setup and permissions](ACCESS.md) covers owner provisioning, Firebase rules and agent migration.

## Firebase

- Console: <https://console.firebase.google.com/project/dubai-trip-planner/database>
- Rules: see `database.rules.json`. They allow reads and writes under `plans/<room>` only, which is what's live now.
- Anyone who has the link can read and edit the plan, so keep passport numbers and booking PINs out of it.

## Deploy

Push to `main`. GitHub Pages republishes in about a minute.

### Day views

Open **Plan** to switch views. Timeline and Map accept links like
`#timeline/2026-12-16` and `#map/2026-12-16`. Today follows Dubai time,
shows the first or last day outside the trip, and remembers completed stops
on this device. The next stop is the first unchecked item in plan order.

Timeline follows the plan order. Tap **+ Time** to share a start time in Dubai
and an optional duration. Tap a saved time to edit or clear it. Stops without
times stay grouped by morning, afternoon or evening. The arrival block can
also show the scheduled landing time from the flight details.

Times live at `days/<date>/times/<slot>/<placeId>` as `{"start":"17:30","minutes":90}`.
They stay with that date, slot and place, including when a stop is removed and added back.

The interactive map uses bundled Leaflet 1.9.4 (license in assets/leaflet)
and requests visible tiles from OpenStreetMap. Numbered pins follow plan
order. The route link opens Google Maps for road directions.

### Parking

Use **+ Parking** below a day's stops to add a car park or copy a dated request for your AI assistant. Leave Area blank if you only park once. Include one entry per area when you move the car. Parking appears by the daily notes in Plan, Today, Timeline and Map. The search text and instructions work offline. Open Waze searches for the parking entrance, so confirm the result before starting navigation.

Agents can use [the parking schema and CLI](AGENTS.md#parking-for-driving-days). Day entries take priority over general advice from place and area guides. Assistants limited to note edits can use a separate line such as `Parking [Area]: Facility | Waze: Search phrase | Instructions`. Edit those lines directly in Notes.

### Showing and hiding day details

Tap **Notes** or **Parking** to collapse or expand that section for one day.
Use **All days · Sections** below the view tabs to change notes, parking, or
both for the entire trip. The same choices apply in Plan, Today, Timeline
and Map, and are saved in this browser for this trip. When a note includes
parking lines, tap the note in Plan to edit its full text.

### Events and comments

Use **Add event** at the top of Plan or on a day. A name is enough.
The day and time period can be changed before saving. Entering a time selects
the matching period. The slot **+** menu also offers **Create new event**.
Events are saved in Explore and appended to the chosen day.

Open **Comments** on a day for its discussion. Day threads use
`comments/@YYYY-MM-DD`, separate from place comments and day snapshots.
**Delete** is available for your own comments, with confirmation. In public
mode the app matches the selected display name. This is a convenience,
not an authenticated permission check. Private comments use the author's
account ID. Old Activity entries may still contain excerpts of older comments.
**Clear notes** removes shared note text while preserving formatted parking lines.

### Alternative itineraries

On **Plan**, tap **+ Alternative** on a day, or **Compare** if it has options.
Start blank with **New alternative** or choose **Copy** under any plan.
Name the option, describe when to use it, and search for places or events
in each part of the day. Add times and notes if needed.

**Use this plan** saves a snapshot and switches the shared active itinerary.
The previous itinerary stays available as an alternative. Each plan keeps
its stops, times, notes, parking, hint and route origin. Day comments remain
shared. Only the active itinerary drives Today, Timeline, Map and the booking
list. Switching doesn't make or cancel reservations.

Agents can [create an alternative directly](AGENTS.md#day-alternatives).
Ask the connected UAE Trip Assistant to create, compare or revise options
for a specific date. It will only switch the active plan on explicit request.
Saved plans can be compared offline. Changes require a live connection and edit access.
