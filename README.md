# Ariadne

The long-term Phase 2–7 product and engineering plan is stored in
[`TRAVEL_AGENT_MASTER_SPEC.md`](./TRAVEL_AGENT_MASTER_SPEC.md). Repository
development rules in [`AGENTS.md`](./AGENTS.md) require future work to follow
that specification while implementing only the phase explicitly requested.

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

- Place discovery uses the live Foursquare Places API. Descriptions and images
  are enriched only when Wikipedia, Wikimedia Commons, or the venue's official
  page provides them. There is no bundled place catalog or mock media fallback.
- Fliggy access: `@fly-ai/flyai-cli` wrapped as harness tools
  (`examples/travel-agent/flyai.js` in the harness checkout); set
  `FLYAI_API_KEY` in `.env`.

## Run

```sh
cp .env.example .env     # fill DEEPSEEK_API_KEY and FOURSQUARE_API_KEY
npm run dev              # bridge :8899 + web :5173
# open http://localhost:5173
```

## Verify

```sh
node scripts/phase1-data-assert.mjs   # live Foursquare integrity checks; app must be running
node scripts/phase1-flow-assert.mjs   # Phase 1 browser flow; app must be running
node scripts/demo-assert.mjs   # 18 DOM/visual assertions against the live demo
node scripts/demo-shots.mjs    # storyboard screenshots into /tmp/ariadne-shots
```

## Phase 1 attraction MVP

The current MVP supports a visual, user-controlled attraction loop:

1. Enter a destination and travel dates.
2. Browse live Foursquare attraction results.
3. Filter by category, tag, or text.
4. Mark places as Must Go, Interested, or Remove.
5. Use synchronized cards and map markers.
6. Generate explainable proximity-based day groups.
7. Return to the planner and change selections without losing state.

There is no bundled destination fallback. If Foursquare is unavailable or its
key is missing, the UI shows an error instead of substituting demo places.
Opening hours, prices, and reservation requirements remain unverified unless a
trusted source is attached to the record.

Run the deterministic checks with:

```sh
npm run verify:phase1:data
# with npm run dev already running:
npm run verify:phase1:flow
```

## Phase 2 weather and packing

Phase 2 adds trip preparation without changing the itinerary automatically:

- Daily Open-Meteo forecasts for trips fully inside the supported 16-day
  forecast window.
- Clearly labeled historical-climate estimates for farther dates, calculated
  from the same calendar dates across the previous five complete years.
- Rule-based clothing advice using temperature, rain, snow, humidity, wind,
  UV, and day/night temperature range.
- An editable packing checklist with check, add, and delete actions persisted
  in the shared trip document.
- Date-matched, source-linked seasonality records. The initial verified
  coverage is Tokyo cherry blossoms and autumn foliage from GO TOKYO; an empty
  state is shown where verified destination data is unavailable.
- Weather impact notes beside itinerary days. These are suggestions only and
  never move, delete, or rewrite activities.

Run the Phase 2 API and browser verification while the app is running:

```sh
npm run verify:phase2
```

Weather sources: [Open-Meteo Forecast API](https://open-meteo.com/en/docs),
[Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api),
and [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api).
