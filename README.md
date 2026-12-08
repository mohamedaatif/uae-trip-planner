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

## Firebase

- Console: <https://console.firebase.google.com/project/dubai-trip-planner/database>
- Rules: see `database.rules.json`. They allow reads and writes under `plans/<room>` only, which is what's live now.
- Anyone who has the link can read and edit the plan, so keep passport numbers and booking PINs out of it.

## Deploy

Push to `main`. GitHub Pages republishes in about a minute.
