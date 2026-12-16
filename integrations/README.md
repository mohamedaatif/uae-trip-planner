# Let ChatGPT or Claude edit the trip

**Private rooms** require authenticated requests. The anonymous instructions below apply only while public sharing is enabled. See [access setup](../ACCESS.md).

## ChatGPT on your phone: a Custom GPT (about 5 minutes, once)

You need a paid ChatGPT plan (Plus or higher) to create a GPT. You create it once on a computer; after that it's in the ChatGPT app on your phone.

1. On a computer, open <https://chatgpt.com/gpts/editor> and choose **Configure**.
2. **Name:** `UAE Trip Planner`. **Description:** `Reads and edits our live UAE itinerary.`
3. **Instructions:** paste everything in [`chatgpt/instructions.md`](chatgpt/instructions.md).
4. **Capabilities:** turn on Web Search, which it uses to check opening hours and prices.
5. **Actions → Create new action:**
   - Authentication: **None**.
   - Schema: paste everything in [`chatgpt/openapi.yaml`](chatgpt/openapi.yaml).
   - Privacy policy: `https://mohamedaatif.github.io/uae-trip-planner/`
6. **Create → Only me** (or **Anyone with the link** to give Zulfiya her own copy).
7. On your phone, open ChatGPT, then **GPTs**, then **UAE Trip Planner**, and pin it.

Try:

- "What's the plan for Tuesday?"
- "Swap Friday afternoon and Saturday afternoon."
- "Add Sharjah Aquarium to Mon 28 afternoon."
- "Find a good Emirati breakfast near Al Qusais and add it as a new place."

The first time it calls the trip database, ChatGPT asks you to **Allow** it. Choose **Always allow** for this domain.

Every change shows up live in the app under the name "ChatGPT" in **Activity**. If it gets something wrong, restore a saved version from **Activity → Versions**.

## Claude

- **Claude Code** (desktop app or terminal, in this repo): ask in plain English. It reads [`AGENTS.md`](../AGENTS.md) and uses `node tools/trip.mjs`, which validates every change and logs it.
- **Claude app on your phone**: Claude connects to outside tools through *connectors* (remote MCP servers). That needs a small hosted bridge in front of the database, for example a free Cloudflare Worker. It isn't set up yet; ask Claude Code to build it if you want it.

## Security note

The database is open to anyone who has its URL, by design, so the app works without logins. Keep booking references, passport numbers and other private details out of it, and don't share the GPT publicly. If you ever need it locked down, the next step is Firebase anonymous auth plus a per-traveller secret.
