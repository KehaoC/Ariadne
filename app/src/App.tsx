import { useMemo } from 'react'
import { useAgent } from './lib/agent'
import { ChatPanel } from './panels/ChatPanel'
import { TopBar } from './panels/TopBar'
import { Onboarding } from './panels/Onboarding'
import { FeedPanel } from './panels/FeedPanel'
import { InfiniteCanvas } from './canvas/InfiniteCanvas'
import { DocumentProvider } from './canvas/store'
import { createDocument } from './canvas/document'
import { tokyoFeed } from './canvas/feed'

export default function App() {
  const { connected, running, sessionId, messages, plan, send } = useAgent()

  // Seed the document once with the Tokyo mock feed as candidate nodes.
  const initialDoc = useMemo(() => {
    const doc = createDocument()
    doc.nodes.push(...tokyoFeed())
    return doc
  }, [])

  // First screen until the user starts a conversation.
  const showOnboarding = messages.length === 0 && plan == null

  return (
    <DocumentProvider initial={initialDoc}>
      <div className="app">
        <TopBar />
        <div className="app-main">
          {/* The infinite canvas is always present and fills the main area. */}
          <InfiniteCanvas />

          {/* Floating rounded panels over the canvas. */}
          {showOnboarding ? (
            <div className="float-panel float-onboarding">
              <Onboarding connected={connected} onSend={send} />
            </div>
          ) : (
            <>
              <aside className="float-panel float-left">
                <FeedPanel />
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
    </DocumentProvider>
  )
}
