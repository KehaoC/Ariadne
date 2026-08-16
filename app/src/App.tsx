import { useAgent } from './lib/agent'
import { PlanPanel } from './panels/PlanPanel'
import { ChatPanel } from './panels/ChatPanel'
import { TopBar } from './panels/TopBar'
import { Onboarding } from './panels/Onboarding'
import { InfiniteCanvas } from './canvas/InfiniteCanvas'
import { CanvasNodeView } from './canvas/CanvasNodeView'
import type { CanvasNode } from './canvas/nodes'

// Seed nodes so the workspace is not empty on first render. Real components
// (text / image / map) will be added by the agent over time.
const SEED_NODES: CanvasNode[] = [
  { id: 'welcome', type: 'text', x: 160, y: 120, content: 'Your trip workspace\nDrag to pan · scroll to zoom' },
]

export default function App() {
  const { connected, running, sessionId, messages, plan, send, updatePlan } = useAgent()

  // First screen until the user starts a conversation.
  const showOnboarding = messages.length === 0 && plan == null

  return (
    <div className="app">
      <TopBar />
      <div className="app-main">
        {/* The infinite canvas is always present and fills the main area. */}
        <InfiniteCanvas>
          {SEED_NODES.map((node) => (
            <CanvasNodeView key={node.id} node={node} />
          ))}
        </InfiniteCanvas>

        {/* Floating rounded panels over the canvas. */}
        {showOnboarding ? (
          <div className="float-panel float-onboarding">
            <Onboarding connected={connected} onSend={send} />
          </div>
        ) : (
          <>
            <aside className="float-panel float-left">
              <PlanPanel plan={plan} running={running} onPlanChange={updatePlan} />
            </aside>
            <main className="float-panel float-right">
              <ChatPanel messages={messages} running={running} connected={connected} onSend={send} />
            </main>
          </>
        )}
      </div>
      <footer className="app-status">
        {connected ? `Connected · session ${sessionId?.slice(0, 8) ?? '—'}` : 'Connecting…'}
      </footer>
    </div>
  )
}
