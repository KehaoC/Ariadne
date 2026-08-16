import { useEffect, useRef, useState } from 'react'
import type { ChatMessage } from '../types'

export function ChatPanel({
  messages,
  running,
  connected,
  onSend,
}: {
  messages: ChatMessage[]
  running: boolean
  connected: boolean
  onSend: (text: string) => void
}) {
  const [input, setInput] = useState('')
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!input.trim()) return
    onSend(input)
    setInput('')
  }

  return (
    <div className="chat-panel">
      <header className="chat-header">
        <span className="chat-dot" data-state={connected ? 'on' : 'off'} />
        <span>Ariadne</span>
        {running && <span className="chat-thinking">Thinking…</span>}
      </header>

      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="chat-empty">
            <p>👋 Hi! Tell me about your trip — destination, length, budget, and preferences.</p>
            <p className="chat-empty-hint">e.g. Plan a 5-day Tokyo trip with a budget of 8000 CNY.</p>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`chat-msg chat-msg-${m.role}`}>
            <div className="chat-bubble">{m.text || (m.streaming ? '…' : '')}</div>
          </div>
        ))}
        {running && messages[messages.length - 1]?.role === 'user' && (
          <div className="chat-msg chat-msg-assistant">
            <div className="chat-bubble chat-bubble-pending">…</div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form className="chat-input" onSubmit={submit}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Describe your trip…"
          disabled={!connected}
        />
        <button type="submit" disabled={!connected || !input.trim()}>
          Send
        </button>
      </form>
    </div>
  )
}
