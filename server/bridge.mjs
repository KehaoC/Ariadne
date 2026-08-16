/**
 * Travel Planning Agent bridge.
 *
 * Spawns the `dsh-jsonrpc-agent` runtime (a deepseek-harness composition) as a
 * child process and speaks newline-delimited JSON-RPC 2.0 over its stdio —
 * the exact wire protocol implemented by @deepseek-ai/dsh-sdk-jsonrpc-server.
 * A tiny HTTP server exposes two endpoints to the browser:
 *
 *   GET  /api/stream    Server-Sent Events: every `session.event` and
 *                       `session.status` notification, forwarded verbatim.
 *   POST /api/message   { text } -> enqueue one user prompt on the session.
 *   GET  /api/health    { ok, sessionId, childAlive }
 *   GET  /api/ui-state  Current UI state (the plan the user last edited).
 *   POST /api/ui-state  Replace the UI state; also broadcast it so every
 *                       open page stays in sync.
 *
 * No third-party dependencies: child_process + http + crypto + fs are built in.
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { StringDecoder } from 'node:string_decoder'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PORT = Number(process.env.PORT ?? 8899)
const HARNESS_BIN = process.env.HARNESS_BIN
const TRAVEL_CORDIS = process.env.TRAVEL_CORDIS
const MODEL = process.env.DSH_MODEL ?? 'deepseek-v4-flash'
const PROVIDER = process.env.DSH_PROVIDER ?? 'deepseek-official'
const SESSION_ROOT = process.env.DSH_SESSION_ROOT ?? './.sessions'
const WORKSPACE = process.env.DSH_CWD ?? process.cwd()
const STATE_DIR = process.env.UI_STATE_DIR ?? join(fileURLToPath(new URL('.', import.meta.url)), '.ui-state')

if (!HARNESS_BIN || !TRAVEL_CORDIS) {
  console.error('bridge: HARNESS_BIN and TRAVEL_CORDIS must be set (see .env.example)')
  process.exit(1)
}

// ---------------------------------------------------------------------------
// UI state store: a single JSON document, persisted to a file so edits survive
// restarts. The bridge is the single source of truth for the UI state.
// ---------------------------------------------------------------------------

mkdirSync(STATE_DIR, { recursive: true })
const STATE_FILE = join(STATE_DIR, 'ui-state.json')
const STATE_TMP = STATE_FILE + '.tmp'

let uiState = { plan: null, updatedAt: null }
if (existsSync(STATE_FILE)) {
  try {
    const parsed = JSON.parse(readFileSync(STATE_FILE, 'utf8'))
    if (parsed && typeof parsed === 'object') uiState = { plan: parsed.plan ?? null, updatedAt: parsed.updatedAt ?? null }
  } catch (err) {
    console.error('[bridge] failed to load ui-state, starting fresh:', err.message)
  }
}

function saveUiState(state) {
  uiState = state
  // Atomic-ish write: tmp then rename, so a crash never leaves a torn file.
  writeFileSync(STATE_TMP, JSON.stringify({ plan: uiState.plan, updatedAt: uiState.updatedAt }))
  renameSync(STATE_TMP, STATE_FILE)
  broadcast({ kind: 'ui-state', plan: uiState.plan, updatedAt: uiState.updatedAt })
}

// ---------------------------------------------------------------------------
// Document snapshot: the canvas document (nodes/edges/selection/camera) the
// frontend owns. The browser POSTs its in-memory document here so the agent's
// tools can read it; when the agent mutates it (via its tools), the bridge
// broadcasts the new document back to every page.
// ---------------------------------------------------------------------------

let documentSnapshot = null

function saveDocument(doc, { fromAgent = false } = {}) {
  documentSnapshot = doc
  if (fromAgent) {
    broadcast({ kind: 'document', document: doc })
  }
}

// ---------------------------------------------------------------------------
// Destination catalog: curated places with local real-media paths, served to
// the agent (search_catalog tool) so every card carries a real photo/video.
// ---------------------------------------------------------------------------

const CATALOG_FILE = join(fileURLToPath(new URL('.', import.meta.url)), 'data', 'catalog.json')
let catalog = null
try {
  catalog = JSON.parse(readFileSync(CATALOG_FILE, 'utf8'))
} catch (err) {
  console.error('[bridge] failed to load catalog:', err.message)
}

// ---------------------------------------------------------------------------
// Bookings ("pay with agent"): the agent proposes a list of bookable items
// (flights / hotels / tickets / transfers); the user pays or declines them in
// the checkout sheet. Persisted so the state survives restarts.
// ---------------------------------------------------------------------------

const BOOKINGS_FILE = join(STATE_DIR, 'bookings.json')
const BOOKINGS_TMP = BOOKINGS_FILE + '.tmp'

let bookingsState = { items: [], updatedAt: null }
if (existsSync(BOOKINGS_FILE)) {
  try {
    const parsed = JSON.parse(readFileSync(BOOKINGS_FILE, 'utf8'))
    if (parsed && Array.isArray(parsed.items)) bookingsState = { items: parsed.items, updatedAt: parsed.updatedAt ?? null }
  } catch (err) {
    console.error('[bridge] failed to load bookings, starting fresh:', err.message)
  }
}

function persistBookings() {
  writeFileSync(BOOKINGS_TMP, JSON.stringify(bookingsState))
  renameSync(BOOKINGS_TMP, BOOKINGS_FILE)
  broadcast({ kind: 'bookings', items: bookingsState.items, updatedAt: bookingsState.updatedAt })
}

/** Agent proposes (replaces) the booking list. Paid items survive re-proposal. */
function proposeBookings(items) {
  const paid = new Map(bookingsState.items.filter((i) => i.status === 'paid').map((i) => [i.id, i]))
  const next = items.map((i) => {
    const prev = paid.get(i.id)
    if (prev) return { ...i, status: 'paid', paidAt: prev.paidAt }
    return { ...i, status: i.status === 'declined' ? 'declined' : 'proposed' }
  })
  bookingsState = { items: next, updatedAt: new Date().toISOString() }
  persistBookings()
}

/** User flips one item's status (paid / declined / proposed). */
function setBookingStatus(id, status) {
  const item = bookingsState.items.find((i) => i.id === id)
  if (!item) return false
  item.status = status
  if (status === 'paid') item.paidAt = new Date().toISOString()
  else delete item.paidAt
  bookingsState.updatedAt = new Date().toISOString()
  persistBookings()
  return true
}

// ---------------------------------------------------------------------------
// Runtime subprocess + JSON-RPC
// ---------------------------------------------------------------------------

let child = null
const decoder = new StringDecoder('utf8')
let stdinBuf = ''
let stderrTail = ''
const pending = new Map()
let nextId = 1
let sessionId = randomUUID()
let initialized = false
let initializePromise = null

function startRuntime() {
  if (child && child.exitCode === null) child.kill('SIGKILL')
  stdinBuf = ''
  sessionId = randomUUID()
  initialized = false
  child = spawn(process.execPath, [HARNESS_BIN, TRAVEL_CORDIS], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, DSH_SESSION_ROOT: SESSION_ROOT },
  })
  wireChild(child)
  initializePromise = request('initialize', { cwd: WORKSPACE, provider: PROVIDER, model: MODEL })
    .then(() => { initialized = true })
  initializePromise.catch((err) => console.error('[bridge] initialize failed:', err.message))
}

function wireChild(c) {
  c.stdout.on('data', (chunk) => {
  stdinBuf += decoder.write(chunk)
  let idx
  while ((idx = stdinBuf.indexOf('\n')) >= 0) {
    const line = stdinBuf.slice(0, idx).trim()
    stdinBuf = stdinBuf.slice(idx + 1)
    if (!line) continue
    let msg
    try { msg = JSON.parse(line) } catch { continue }
    if (msg.method && msg.id === undefined) {
      // Server -> client notification
      if (msg.method === 'session.event') {
        broadcast({ kind: 'event', ...msg.params })
        // The bridge is the source of truth for the plan: capture the agent's
        // update_plan tool call directly, so the plan persists even with no
        // browser connected (and replays to any page that opens later).
        const evt = msg.params?.event
        if (evt?.type === 'tool/call' && evt.data?.name === 'update_plan' && typeof evt.data?.arguments === 'string') {
          try {
            const parsed = JSON.parse(evt.data.arguments)
            const plan = parsed?.plan ?? parsed
            if (plan && Array.isArray(plan.days)) {
              saveUiState({ plan, updatedAt: new Date().toISOString() })
            }
          } catch { /* malformed arguments stream — the browser path covers it */ }
        }
      } else if (msg.method === 'session.status') {
        broadcast({ kind: 'status', ...msg.params })
      }
    } else if (msg.id !== undefined && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message ?? 'JSON-RPC error'))
      else resolve(msg.result)
    }
  }
})

  c.stdout.on('end', () => broadcast({ kind: 'child-closed' }))
  c.stderr.on('data', (chunk) => {
    stderrTail = (stderrTail + String(chunk)).slice(-4000)
  })
  c.on('exit', (code, signal) => {
    console.error(`[bridge] runtime exited code=${code} signal=${signal}`)
    if (c === child) broadcast({ kind: 'child-closed', code, signal })
    // A stale child (killed by a reset) must NOT nuke the new child's pending
    // requests — its exit event fires after the replacement is already live.
    if (c !== child) return
    for (const { reject } of pending.values()) reject(new Error('runtime exited'))
    pending.clear()
  })
}

function request(method, params, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    if (!child || child.exitCode !== null) { reject(new Error('runtime not running')); return }
    const id = nextId++
    const timer = setTimeout(() => {
      if (pending.delete(id)) reject(new Error(`request timeout: ${method}`))
    }, timeoutMs)
    pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v) }, reject: (e) => { clearTimeout(timer); reject(e) } })
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
}

// ---------------------------------------------------------------------------
// SSE fan-out
// ---------------------------------------------------------------------------

const clients = new Set()
function broadcast(payload) {
  const frame = `data: ${JSON.stringify(payload)}\n\n`
  for (const res of clients) res.write(frame)
}

// ---------------------------------------------------------------------------
// Session lifecycle
// ---------------------------------------------------------------------------

startRuntime()

// ---------------------------------------------------------------------------
// HTTP server
// ---------------------------------------------------------------------------

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)

  if (req.method === 'GET' && url.pathname === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: initialized, sessionId, childAlive: child.exitCode === null }))
    return
  }

  if (req.method === 'GET' && url.pathname === '/api/stream') {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    })
    res.write(': connected\n\n')
    clients.add(res)
    req.on('close', () => clients.delete(res))
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/message') {
    let body = ''
    for await (const chunk of req) body += chunk
    let text
    try { text = JSON.parse(body).text } catch { text = '' }
    if (typeof text !== 'string' || text.trim() === '') {
      res.writeHead(400, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'text is required' }))
      return
    }
    try {
      await initializePromise
      const result = await request('session/prompt', {
        sessionId,
        contentBlocks: [
          { type: 'text', text: `[context] Today is ${new Date().toISOString().slice(0, 10)}.` },
          { type: 'text', text },
        ],
      })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true, messageId: result.messageId }))
    } catch (err) {
      console.error('[bridge] prompt failed:', err.message)
      res.writeHead(500, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: err.message }))
    }
    return
  }

  if (req.method === 'GET' && url.pathname === '/api/ui-state') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ plan: uiState.plan, updatedAt: uiState.updatedAt }))
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/ui-state') {
    let body = ''
    for await (const chunk of req) body += chunk
    let incoming
    try { incoming = JSON.parse(body) } catch { incoming = null }
    if (!incoming || typeof incoming !== 'object') {
      res.writeHead(400, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'invalid body' }))
      return
    }
    saveUiState({
      plan: incoming.plan ?? null,
      updatedAt: incoming.updatedAt ?? new Date().toISOString(),
    })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, plan: uiState.plan, updatedAt: uiState.updatedAt }))
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/reset') {
    // New trip: wipe every surface and respawn the agent with a fresh session.
    documentSnapshot = null
    saveUiState({ plan: null, updatedAt: null })
    bookingsState = { items: [], updatedAt: null }
    persistBookings()
    startRuntime()
    broadcast({ kind: 'reset' })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, sessionId }))
    return
  }

  if (req.method === 'GET' && url.pathname === '/api/catalog') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(catalog ?? { places: [] }))
    return
  }

  if (req.method === 'GET' && url.pathname === '/api/bookings') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(bookingsState))
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/bookings') {
    let body = ''
    for await (const chunk of req) body += chunk
    let incoming
    try { incoming = JSON.parse(body) } catch { incoming = null }
    if (!incoming || !Array.isArray(incoming.items)) {
      res.writeHead(400, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'items array is required' }))
      return
    }
    proposeBookings(incoming.items)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, ...bookingsState }))
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/bookings/status') {
    let body = ''
    for await (const chunk of req) body += chunk
    let incoming
    try { incoming = JSON.parse(body) } catch { incoming = null }
    const allowed = ['proposed', 'paid', 'declined']
    if (!incoming || typeof incoming.id !== 'string' || !allowed.includes(incoming.status)) {
      res.writeHead(400, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'id and status (proposed|paid|declined) are required' }))
      return
    }
    if (!setBookingStatus(incoming.id, incoming.status)) {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'booking not found' }))
      return
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, ...bookingsState }))
    return
  }

  if (req.method === 'GET' && url.pathname === '/api/document') {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ document: documentSnapshot }))
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/document') {
    let body = ''
    for await (const chunk of req) body += chunk
    let incoming
    try { incoming = JSON.parse(body) } catch { incoming = null }
    if (!incoming || typeof incoming !== 'object' || !incoming.document) {
      res.writeHead(400, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'document is required' }))
      return
    }
    // `from: 'agent'` means an agent tool wrote it → broadcast back to the UI.
    saveDocument(incoming.document, { fromAgent: incoming.from === 'agent' })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true }))
    return
  }

  res.writeHead(404, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ error: 'not found' }))
})

server.listen(PORT, () => {
  console.log(`[bridge] listening on http://127.0.0.1:${PORT}`)
  console.log(`[bridge] model=${PROVIDER}/${MODEL} session=${sessionId}`)
  console.log(`[bridge] runtime bin: ${HARNESS_BIN}`)
})

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

async function shutdown() {
  try { await request('shutdown', undefined, 5000) } catch {}
  child.stdin.end()
  setTimeout(() => { if (child.exitCode === null) child.kill('SIGKILL') }, 3000)
  process.exit(0)
}
