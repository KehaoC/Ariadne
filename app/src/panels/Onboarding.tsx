import { useState } from 'react'

const SUGGESTIONS = [
  { icon: '🗼', title: 'Tokyo in 5 days', prompt: 'Plan a 5-day Tokyo trip. I love food and anime culture, budget around 8000 CNY.' },
  { icon: '🏝️', title: 'Island getaway', prompt: 'Plan a 4-day island getaway. I want to relax and unwind, budget around 6000 CNY.' },
  { icon: '🏔️', title: 'Kyoto autumn', prompt: 'Plan a 3-day Kyoto trip focused on autumn leaves and temples, budget around 5000 CNY.' },
  { icon: '🍜', title: 'Food tour', prompt: 'Plan a 3-day food-focused trip, budget around 4000 CNY, keep the pace relaxed.' },
]

export function Onboarding({
  connected,
  onSend,
}: {
  connected: boolean
  onSend: (text: string) => void
}) {
  const [input, setInput] = useState('')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const text = input.trim()
    if (!text) return
    onSend(text)
    setInput('')
  }

  return (
    <div className="onboarding">
      <div className="onboarding-center">
        <h1 className="onboarding-title">Where to?</h1>
        <p className="onboarding-subtitle">Tell the travel agent your destination, length of stay, and preferences — it will build a complete itinerary for you.</p>

        <form className="onboarding-input" onSubmit={submit}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. Plan a 5-day Tokyo trip with a budget of 8000 CNY…"
            rows={3}
            disabled={!connected}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                submit(e)
              }
            }}
          />
          <button type="submit" disabled={!connected || !input.trim()}>
            Plan my trip
          </button>
        </form>

        <div className="onboarding-cards">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.title}
              type="button"
              className="suggestion-card"
              disabled={!connected}
              onClick={() => onSend(s.prompt)}
            >
              <span className="suggestion-icon">{s.icon}</span>
              <span className="suggestion-title">{s.title}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
