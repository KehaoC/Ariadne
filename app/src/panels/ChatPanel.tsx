import { useEffect, useRef, useState } from 'react'
import type { ChatMessage } from '../types'
import type { ToolActivity } from '../lib/agent'
import { Markdown } from '../lib/markdown'
import type { TripPhase } from '../canvas/document'
import { useLanguage } from '../lib/i18n'

/** Contextual quick replies nudging the demo through the loop. */
const QUICK_REPLIES: Record<TripPhase, string[]> = {
  explore: ["Done rating — let's plan the trip ✨"],
  plan: ['This route works — refine the details', 'Add one more stop I rated maybe'],
  detail: ['Propose the bookings for this plan', 'I paid — please verify'],
}

const QUICK_REPLIES_ZH: Record<TripPhase, string[]> = {
  explore: ['选择完成，开始规划行程 ✨'],
  plan: ['路线没问题，继续完善细节', '再加入一个“感兴趣”的地点'],
  detail: ['为这份计划生成预订清单', '我已付款，请核实'],
}

export function ChatPanel({
  messages,
  activities,
  running,
  connected,
  onSend,
  phase,
}: {
  messages: ChatMessage[]
  activities: ToolActivity[]
  running: boolean
  connected: boolean
  onSend: (text: string) => void
  phase: TripPhase
}) {
  const { language, pick } = useLanguage()
  const [input, setInput] = useState('')
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, activities])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!input.trim()) return
    onSend(input)
    setInput('')
  }

  const replies = (language === 'zh' ? QUICK_REPLIES_ZH : QUICK_REPLIES)[phase] ?? []

  return (
    <div className="chat-panel">
      <header className="chat-header">
        <span className="chat-dot" data-state={connected ? 'on' : 'off'} />
        <span className="chat-title">Ariadne</span>
        {running && (
          <span className="chat-thinking">
            <span className="chat-thinking-dot" />
            {pick('思考中…', 'Thinking…')}
          </span>
        )}
      </header>

      <div className="chat-messages">
        {/* Tool-call activity belongs to the CURRENT turn, so it sits above the
            agent's final reply — it happened before the words arrived. */}
        {messages.slice(0, -1).map((m) => (
          <div key={m.id} className={`chat-msg chat-msg-${m.role}`}>
            <div className="chat-bubble">
              {m.role === 'assistant' ? <Markdown text={m.text} /> : m.text}
            </div>
          </div>
        ))}
        {activities.length > 0 && (
          <div className="chat-activities">
            {activities.map((a) => (
              <div key={a.id} className={`chat-act is-${a.status}`}>
                <span className="chat-act-icon">
                  {a.status === 'done' ? '✓' : <span className="chat-act-spin" />}
                </span>
                <span className="chat-act-label">{a.label}{a.status === 'running' ? '…' : ''}</span>
                <code className="chat-act-tool">{a.name}</code>
              </div>
            ))}
          </div>
        )}
        {messages.length > 0 && (
          <div className={`chat-msg chat-msg-${messages[messages.length - 1].role}`}>
            <div className="chat-bubble">
              {messages[messages.length - 1].role === 'assistant'
                ? <Markdown text={messages[messages.length - 1].text || (messages[messages.length - 1].streaming ? '…' : '')} />
                : messages[messages.length - 1].text}
            </div>
          </div>
        )}
        {running && messages[messages.length - 1]?.role === 'user' && (
          <div className="chat-msg chat-msg-assistant">
            <div className="chat-bubble chat-bubble-pending">
              <span className="typing"><i /><i /><i /></span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {replies.length > 0 && (
        <div className="chat-quick">
          {replies.map((r) => (
            <button key={r} type="button" className="chat-chip" disabled={!connected || running} onClick={() => onSend(r)}>
              {r}
            </button>
          ))}
        </div>
      )}

      <form className="chat-input" onSubmit={submit}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={pick('告诉智能体你的想法…', 'Tell the agent anything…')}
          disabled={!connected}
        />
        <button type="submit" disabled={!connected || !input.trim()}>
          {pick('发送', 'Send')}
        </button>
      </form>
    </div>
  )
}
