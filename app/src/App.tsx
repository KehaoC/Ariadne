import { useAgent } from './lib/agent'
import { PlanPanel } from './panels/PlanPanel'
import { ChatPanel } from './panels/ChatPanel'
import { TopBar } from './panels/TopBar'
import { Onboarding } from './panels/Onboarding'

export default function App() {
  const { connected, running, sessionId, messages, plan, send, updatePlan } = useAgent()

  // First screen until the user starts a conversation.
  const showOnboarding = messages.length === 0 && plan == null

  return (
    <div className="app">
      <TopBar />
      {showOnboarding ? (
        <main className="app-onboarding">
          <Onboarding connected={connected} onSend={send} />
        </main>
      ) : (
        <div className="app-workspace">
          <aside className="app-left">
            <PlanPanel plan={plan} running={running} onPlanChange={updatePlan} />
          </aside>
          <main className="app-right">
            <ChatPanel messages={messages} running={running} connected={connected} onSend={send} />
          </main>
        </div>
      )}
      <footer className="app-status">
        {connected ? `Connected · session ${sessionId?.slice(0, 8) ?? '—'}` : 'Connecting…'}
      </footer>
    </div>
  )
}
