import { useEffect, useMemo, useRef } from 'react'
import { useAgent } from './lib/agent'
import { ChatPanel } from './panels/ChatPanel'
import { Onboarding } from './panels/Onboarding'
import { PhaseSwitcher } from './panels/PhaseSwitcher'
import { Sidebar } from './panels/Sidebar'
import { CheckoutSheet } from './panels/CheckoutSheet'
import { StackOverlay } from './panels/StackOverlay'
import { InfiniteCanvas } from './canvas/InfiniteCanvas'
import { DocumentProvider, useDocument } from './canvas/store'
import { createDocument } from './canvas/document'
import { tweenCamera, fitRect } from './canvas/tween'

const CHAT_W = 432 // chat panel + margins
const SIDEBAR_W = 396 // left sidebar + margins

/**
 * Workspace shell. The infinite canvas is the base layer; panels float above
 * it. Left = the recommendation feed; center = the canvas (stacks in explore,
 * the day-column board in plan); right = the agent chat.
 */
function Workspace() {
  const { connected, running, messages, activities, plan, bookings, send, updatePlan, setBookingStatus } = useAgent()
  const { doc, dispatch, stacks, onCanvas } = useDocument()
  const framedRef = useRef(false)
  const cancelCamRef = useRef<(() => void) | null>(null)
  const prevPhaseRef = useRef(doc.phase)

  const started = messages.length > 0 || stacks.length > 0 || plan != null
  const phase = doc.phase
  // The curating shimmer only shows while the agent is actually working its
  // turn — never as a stuck default before the user has asked for a trip.
  const curating = started && running && phase === 'explore' && stacks.length === 0
  const dayHeaders = onCanvas.filter((n) => n.type === 'text' && n.id.startsWith('day-header-')).length
  // Plan skeleton: the moment the user asks to plan, we flip to the board view
  // and shimmer day columns while the agent composes — no dead air.
  const planSkeleton = started && phase === 'plan' && running && dayHeaders === 0

  // Optimistically enter plan as soon as the user asks, so the explore stacks
  // clear and the board skeleton shows instantly (the agent catches up).
  function sendWithPlanHint(text: string) {
    if (/let'?s plan|plan the trip|start planning/i.test(text) && phase === 'explore') {
      dispatch({ type: 'setPhase', phase: 'plan' })
      if (stacks.length > 0) dispatch({ type: 'removeNodes', ids: stacks.map((s) => s.id) })
    }
    send(text)
  }

  async function newTrip() {
    if (!window.confirm('Start a new trip? This clears the current canvas and chat.')) return
    await fetch('/api/reset', { method: 'POST' })
    // The bridge broadcasts `reset`; the page reloads itself in agent.ts.
  }

  // EXPLORE: when the agent's stacks land, settle at a generous fixed zoom on
  // the middle of the row — the outer stacks peek in from the edges, inviting
  // a pan. Fit-to-width would shrink the cards into thumbnails.
  useEffect(() => {
    if (framedRef.current || stacks.length === 0) return
    framedRef.current = true
    const zoom = 0.72
    const cy = stacks.reduce((s, n) => s + n.y, 0) / stacks.length + 30
    const cx = stacks.reduce((s, n) => s + n.x, 0) / stacks.length
    const freeW = Math.max(600, window.innerWidth - CHAT_W)
    const freeH = Math.max(400, window.innerHeight - 120)
    const pose = { zoom, x: freeW / 2 - cx * zoom, y: freeH / 2 - cy * zoom }
    cancelCamRef.current?.()
    cancelCamRef.current = tweenCamera(dispatch, doc.camera, pose, 900)
  }, [stacks, dispatch, doc.camera])

  // PLAN: the day-column board just landed — reframe to show it whole.
  useEffect(() => {
    if (prevPhaseRef.current === phase) return
    prevPhaseRef.current = phase
    if (phase === 'explore') return
    // The card stacks have served their purpose: clear them so the board owns
    // the canvas. Their unrated children stay as candidate places → feed rail.
    if (stacks.length > 0) {
      dispatch({ type: 'removeNodes', ids: stacks.map((s) => s.id) })
    }
    const framed = onCanvas.filter((n) => n.type === 'place' || n.type === 'text' || n.type === 'map')
    if (framed.length === 0) return
    const xs = framed.map((n) => n.x)
    const ys = framed.map((n) => n.y)
    const pose = fitRect(
      { minX: Math.min(...xs) - 220, maxX: Math.max(...xs) + 220, minY: Math.min(...ys) - 200, maxY: Math.max(...ys) + 220 },
      {
        width: Math.max(600, window.innerWidth - CHAT_W - SIDEBAR_W),
        height: Math.max(400, window.innerHeight - 120),
        pad: 80,
        offsetX: SIDEBAR_W,
      },
    )
    cancelCamRef.current?.()
    cancelCamRef.current = tweenCamera(dispatch, doc.camera, pose, 900)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, stacks])

  useEffect(() => () => cancelCamRef.current?.(), [])

  return (
    <div className="app">
      <div className="app-main">
        <InfiniteCanvas />

        {curating && (
          <div className="curating" style={{ left: 0, right: CHAT_W }}>
            <div className="curating-row">
              {[0, 1, 2].map((i) => (
                <div key={i} className="curating-card" style={{ animationDelay: `${i * 130}ms` }} />
              ))}
            </div>
            <div className="curating-label">
              <span className="curating-spinner" />
              Curating your destination — dealing the cards…
            </div>
          </div>
        )}

        {planSkeleton && (
          <div className="planskeleton" style={{ left: SIDEBAR_W, right: CHAT_W }}>
            <div className="planskeleton-row">
              {['Day 1', 'Day 2', 'Day 3'].map((d, di) => (
                <div key={d} className="planskeleton-col">
                  <div className="planskeleton-header" style={{ animationDelay: `${di * 120}ms` }}>{d}</div>
                  {[0, 1, 2].map((r) => (
                    <div key={r} className="planskeleton-card" style={{ animationDelay: `${di * 120 + r * 160}ms` }} />
                  ))}
                </div>
              ))}
            </div>
            <div className="curating-label">
              <span className="curating-spinner" />
              Weaving your must-gos into a 3-day route…
            </div>
          </div>
        )}

        {!started && <Onboarding connected={connected} onSend={send} />}

        {started && (
          <>
            <PhaseSwitcher />
            <button className="newtrip-btn" onClick={newTrip} title="Start a new trip">
              <span>＋</span> New trip
            </button>
            {phase !== 'explore' && (
              <aside className="float-panel float-sidebar">
                <Sidebar plan={plan} running={running} onPlanChange={updatePlan} />
              </aside>
            )}
            <main className="float-panel float-chat">
              <ChatPanel
                messages={messages}
                activities={activities}
                running={running}
                connected={connected}
                onSend={sendWithPlanHint}
                phase={phase}
              />
            </main>

            <CheckoutSheet bookings={bookings} onSetStatus={setBookingStatus} phase={phase} />
            <StackOverlay onSend={sendWithPlanHint} />
          </>
        )}
      </div>
    </div>
  )
}

export default function App() {
  // Seed an empty document with a single map node anchored on Bali; the agent
  // fills the canvas with stacks, then the day-column plan board.
  const initialDoc = useMemo(() => {
    const doc = createDocument()
    doc.camera = { x: 420, y: 300, zoom: 1 }
    doc.nodes.push({
      id: 'map-bali',
      type: 'map',
      state: 'on-canvas',
      source: 'user',
      x: -160,
      y: 340,
      width: 900,
      height: 600,
      z: 0,
      map: {
        center: { lat: -8.65, lng: 115.2 },
        zoom: 9,
        subscribed: [],
      },
    })
    return doc
  }, [])

  return (
    <DocumentProvider initial={initialDoc}>
      <Workspace />
    </DocumentProvider>
  )
}
