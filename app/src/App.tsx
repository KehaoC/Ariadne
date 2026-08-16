import { useEffect, useMemo, useRef } from 'react'
import { useAgent } from './lib/agent'
import { ChatPanel } from './panels/ChatPanel'
import { Onboarding } from './panels/Onboarding'
import { PhaseSwitcher } from './panels/PhaseSwitcher'
import { PlanPanel } from './panels/PlanPanel'
import { CheckoutSheet } from './panels/CheckoutSheet'
import { StackOverlay } from './panels/StackOverlay'
import { InfiniteCanvas } from './canvas/InfiniteCanvas'
import { DocumentProvider, useDocument } from './canvas/store'
import { createDocument } from './canvas/document'
import { tweenCamera, fitRect } from './canvas/tween'

const CHAT_W = 432 // chat panel + margins

/**
 * Workspace shell. The infinite canvas is the base layer; panels float above
 * it. What shows depends on the trip phase:
 *  - explore: card stacks dealt onto the canvas + chat
 *  - plan:    itinerary panel on the left + pinned places & routes on the map
 *  - detail:  itinerary + checkout sheet (pay with agent)
 */
function Workspace() {
  const { connected, running, messages, plan, bookings, send, updatePlan, setBookingStatus } = useAgent()
  const { doc, dispatch, stacks, onCanvas } = useDocument()
  const framedRef = useRef(false)
  const cancelCamRef = useRef<(() => void) | null>(null)
  const prevPhaseRef = useRef(doc.phase)

  const started = messages.length > 0 || stacks.length > 0 || plan != null
  const phase = doc.phase
  const curating = started && phase === 'explore' && stacks.length === 0

  // EXPLORE: when the agent's stacks first land, glide the camera so the
  // whole dealt row fits the free area left of the chat panel.
  useEffect(() => {
    if (framedRef.current || stacks.length === 0) return
    framedRef.current = true
    const xs = stacks.map((n) => n.x)
    const ys = stacks.map((n) => n.y)
    const pose = fitRect(
      {
        minX: Math.min(...xs) - 140,
        maxX: Math.max(...xs) + 140,
        minY: Math.min(...ys) - 150,
        maxY: Math.max(...ys) + 440,
      },
      { width: Math.max(600, window.innerWidth - CHAT_W), height: Math.max(400, window.innerHeight - 120), pad: 110 },
    )
    cancelCamRef.current?.()
    cancelCamRef.current = tweenCamera(dispatch, doc.camera, pose, 900)
  }, [stacks, dispatch, doc.camera])

  // PLAN: the agent pins must-go places and a route — reframe to show them.
  useEffect(() => {
    if (prevPhaseRef.current === phase) return
    prevPhaseRef.current = phase
    if (phase === 'explore') return
    const pinned = onCanvas.filter((n) => n.type === 'place')
    const map = onCanvas.find((n) => n.type === 'map')
    const targets = [...pinned, ...(map ? [map] : [])]
    if (targets.length === 0) return
    const xs = targets.map((n) => n.x)
    const ys = targets.map((n) => n.y)
    const pose = fitRect(
      { minX: Math.min(...xs) - 320, maxX: Math.max(...xs) + 320, minY: Math.min(...ys) - 260, maxY: Math.max(...ys) + 260 },
      { width: Math.max(600, window.innerWidth - CHAT_W - 420), height: Math.max(400, window.innerHeight - 120), pad: 90 },
    )
    cancelCamRef.current?.()
    cancelCamRef.current = tweenCamera(dispatch, doc.camera, pose, 900)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  useEffect(() => () => cancelCamRef.current?.(), [])

  return (
    <div className="app">
      <div className="app-main">
        <InfiniteCanvas />

        {curating && (
          <div className="curating" style={{ right: CHAT_W }}>
            <div className="curating-row">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="curating-card" style={{ animationDelay: `${i * 130}ms` }} />
              ))}
            </div>
            <div className="curating-label">
              <span className="curating-spinner" />
              Curating your destination — dealing the cards…
            </div>
          </div>
        )}

        {!started && <Onboarding connected={connected} onSend={send} />}

        {started && (
          <>
            <PhaseSwitcher />
            {(phase === 'plan' || phase === 'detail') && (
              <aside className="float-panel float-plan">
                <PlanPanel plan={plan} running={running} onPlanChange={updatePlan} />
              </aside>
            )}
            <main className="float-panel float-chat">
              <ChatPanel messages={messages} running={running} connected={connected} onSend={send} phase={phase} />
            </main>
            <CheckoutSheet bookings={bookings} onSetStatus={setBookingStatus} phase={phase} />
            <StackOverlay onSend={send} />
          </>
        )}
      </div>
    </div>
  )
}

export default function App() {
  // Seed an empty document with a single map node anchored on Bali; the agent
  // fills the canvas with stacks, then pinned places and routes.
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
      width: 460,
      height: 320,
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
