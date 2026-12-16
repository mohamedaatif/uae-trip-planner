# Activate private access

The site currently supports public link sharing. **Only the deployed Firebase rules enforce access.** GitHub Pages serves public files, including the pre-existing sample itinerary in `data/seed.json`. This release doesn't make published copies private.

## One-time owner setup

1. In [Firebase Authentication](https://console.firebase.google.com/project/dubai-trip-planner/authentication/providers), enable Google, set the support email and add `mohamedaatif.github.io` under Authentication → Settings → Authorized domains.
2. Open [the sign-in page](https://mohamedaatif.github.io/uae-trip-planner/?signin) in a normal browser and sign in. Compare the account ID with the UID of your own verified Google account in Firebase Authentication → Users.
3. In [Realtime Database](https://console.firebase.google.com/project/dubai-trip-planner/database), add the string `owner` at `members/dubai-dec-2026/YOUR_UID`. Use the Data tab to add only this child. The members tree sits alongside plans. The existing public rules deny reads of members, so the app will still show the access screen.
4. Prepare an authenticated agent connection if needed. The existing anonymous Custom GPT and Trip Assistant integrations will lose access. Review other rooms because private rules require membership for each one.
5. In the Rules tab, publish [database.private.rules.json](database.private.rules.json), or deploy with `firebase deploy --only database --project dubai-trip-planner` from this directory. The old `database.rules.json` grants public access. Never redeploy it for a private trip.
6. Reload the sign-in page, verify you have Owner access and check that an anonymous request for `plans/dubai-dec-2026/meta.json` is denied. A permission denial on the normal page will now switch clients to sign-in. Set `PRIVATE = true` in `assets/app.js` to start directly at sign-in, remove the public seed from the deployed files and service worker shell list, and bump the matching release versions in index.html and sw.js. Existing public copies can persist in Git history and on devices.

## Invitations

Have travelers sign in and send you their account ID privately. Verify the ID before granting access. Open the avatar → **Manage access**, enter their ID and select Viewer, Editor or Remove access. Only a project administrator can assign the Owner role. Revocation stops further live access. It cannot erase offline copies.

| Role | Access |
| --- | --- |
| Owner | Read and edit the room and manage other members |
| Editor | Read and edit room content |
| Viewer | Read room content, including bookings. Check off Today stops on this device |
| Agent | Read planning data, update itinerary, catalog, areas and metadata, append comments, log entries and snapshots. No access to bookings, votes or presence |

Agents need a dedicated Firebase user with the Agent role. Pass a short-lived Firebase ID token through the secret environment variable `TRIP_ID_TOKEN` to `tools/trip.mjs`. Renew it when it expires. Keep credentials out of links, chat, and committed files. The CLI disables export to the public seed for token-authenticated sessions. Anonymous integrations require an authenticated adapter before reuse.

## Offline storage

Open the app online on the device you will travel with. Check the avatar menu for both the offline download and the last saved itinerary time. On iPhone, use Safari → Share → Add to Home Screen, then open the installed app online once. Browser storage is local and unencrypted. Use a trusted device. Other apps on the same web origin share this storage. Signing out clears the current room's saved plan and progress on this device. When offline, Firebase sign-out finishes after reconnecting.

## Test the private rules

With the Firebase Realtime Database emulator running on 127.0.0.1 port 9104, install `@firebase/rules-unit-testing@3.0.3` and `firebase@10.12.2` locally and run `node tools/access.test.mjs`. The test uses the isolated demo-uae-trip emulator namespace.
