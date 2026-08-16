# Ariadne

An independent travel planning agent web app: a **planning panel** (itinerary / daily activities) on the left, and a **conversation agent** on the right. The layout is inspired by Lovart.

The agent's "brain" is the [deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) agent loop: it runs in a `dsh-jsonrpc-agent` subprocess. While planning, the agent calls a custom tool `update_plan`, whose structured `tool/call` events flow through the backend bridge to the browser, where the left panel **re-renders automatically** — no page refresh.

## Architecture

```
┌───────────────────────────────────────────────────────┐
│  app/ (React + Vite + TS, :5173)                       │
│  ┌───────────────┬─────────────────────────────┐      │
│  │ PlanPanel     │ ChatPanel                    │      │
│  │ (itinerary)   │                              │      │
│  └───────────────┴─────────────────────────────┘      │
└───────────┬───────────────────────────────────────────┘
            │ SSE (GET /api/stream) + POST /api/message
            ▼  (Vite dev proxies to :8899)
┌───────────────────────────────────────────────────────┐
│  server/ (Node bridge, :8899, zero third-party deps)   │
│  spawns a dsh-jsonrpc-agent subprocess, relays events   │
└───────────┬───────────────────────────────────────────┘
            │ stdio JSON-RPC 2.0
            ▼
┌───────────────────────────────────────────────────────┐
│  deepseek-harness runtime (dsh-jsonrpc-agent)          │
│  examples/travel-agent/cordis.yml + update-plan.js     │
└───────────────────────────────────────────────────────┘
```

## Layout

```
Ariadne/
├── app/                    # frontend (React + Vite + TypeScript)
│   └── src/
│       ├── panels/PlanPanel.tsx   # left planning panel
│       ├── panels/ChatPanel.tsx   # right conversation
│       └── lib/agent.ts           # SSE client + update_plan parsing
├── server/
│   └── bridge.mjs         # backend bridge (spawns subprocess + SSE)
├── .env.example           # environment template
└── runtime lives in the harness repo:
    deepseek-harness/examples/travel-agent/
    ├── cordis.yml         # model adapter + jsonrpc-server + tools
    └── update-plan.js     # update_plan custom tool
```

## Run

Prerequisites: Node ≥ 22 and a valid `DEEPSEEK_API_KEY`.

```sh
# 1. Configure environment
cp .env.example .env
# edit .env, fill in DEEPSEEK_API_KEY (and optional DEEPSEEK_BASE_URL)

# 2. Install frontend deps (first time only)
cd app && npm install && cd ..

# 3. Start the backend bridge (terminal A)
cd server && npm run dev

# 4. Start the frontend (terminal B)
cd app && npm run dev
# open http://127.0.0.1:5173
```

## How it works

1. Type "Plan a 5-day Tokyo trip" on the right → `POST /api/message`
2. The bridge enqueues the prompt to the harness subprocess via `session/prompt`
3. The harness agent calls `update_plan`, producing a structured itinerary JSON
4. The `tool/call` event (with raw `arguments`) is pushed to the browser via SSE
5. The frontend `agent.ts` parses `arguments` and `setPlan(...)` drives the left panel re-render
