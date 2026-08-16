# Ariadne

**Travel, designed with an agent.** Ariadne is a demo of a complete
explore → plan → book loop for trip planning, co-created with an AI agent on a
shared visual canvas.

Say *"I want to go to Bali"* and the agent deals five stacks of cards onto the
canvas — **Experiences / Sights / Food & Drink / Stays / More** — every card
backed by real photography and video. Rate them Tinder-style (**Must go /
Maybe / Pass** — drag, keys, or buttons). The agent then weaves your must-gos
into a day-by-day route on the map, refines times and transfers with you, and
finally prices the whole trip with **live Fliggy inventory** (flights, hotels,
tickets) into a checkout sheet you actually pay through.

## The loop

```
Onboarding ──▶ Explore                ──▶ Plan                  ──▶ Book
destination      5 card stacks dealt      must-gos → day route,      live prices from
input            with real media;         map pins + route lines,    Fliggy → checkout
                 swipe-rate cards         co-edited itinerary        sheet → pay → confirm
                 ▲________________________________|___________________|
                    any phase can pull new places in; conflicts go back
```

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│  app/ (React + Vite + TS, :5173)                              │
│  infinite canvas (stacks, map, places) + floating panels      │
│  (chat / plan / checkout) · GSAP-driven interaction design    │
└───────────┬──────────────────────────────────────────────────┘
            │ SSE (/api/stream) + REST (document / ui-state / bookings / catalog)
            ▼
┌──────────────────────────────────────────────────────────────┐
│  server/bridge.mjs (Node, :8899, zero deps)                   │
│  source of truth: document snapshot, plan, bookings, catalog  │
└───────────┬──────────────────────────────────────────────────┘
            │ stdio JSON-RPC 2.0
            ▼
┌──────────────────────────────────────────────────────────────┐
│  deepseek-harness runtime (dsh-jsonrpc-agent)                 │
│  tools: search_catalog · read/update_document · update_plan   │
│  read_ui_context · propose/read_bookings · flyai (Fliggy)     │
└──────────────────────────────────────────────────────────────┘
```

- `server/data/catalog.json` — 32 curated Bali places; photos + videos live in
  `app/public/media/` (fetched by `scripts/fetch-media.mjs` from Wikimedia
  Commons / Flickr / Mixkit; attribution in `server/data/media-manifest.json`).
- The agent never invents image URLs: `addStack`/`addPlace` hydrate catalog
  entries server-side inside the `update_document` tool.
- Fliggy access: `@fly-ai/flyai-cli` wrapped as harness tools
  (`examples/travel-agent/flyai.js` in the harness checkout); set
  `FLYAI_API_KEY` in `.env`.

## Run

```sh
cp .env.example .env     # fill DEEPSEEK_API_KEY (and optional FLYAI_API_KEY)
npm run dev              # bridge :8899 + web :5173
# open http://localhost:5173
```

## Verify

```sh
node scripts/demo-assert.mjs   # 18 DOM/visual assertions against the live demo
node scripts/demo-shots.mjs    # storyboard screenshots into /tmp/ariadne-shots
```
