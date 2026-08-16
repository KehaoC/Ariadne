import { useState } from 'react'
import AccordionGallery from './AccordionGallery'
import HalftoneReveal from './HalftoneReveal'

const SUGGESTIONS = [
  { icon: '🌋', label: 'Bali', prompt: 'I want to go to Bali' },
  { icon: '🗼', label: 'Tokyo', prompt: 'I want to go to Tokyo' },
  { icon: '🍁', label: 'Kyoto', prompt: 'I want to go to Kyoto' },
  { icon: '🏝️', label: 'Sanya', prompt: 'I want to go to Sanya' },
]

/** Real catalog photos powering the hero accordion. */
const GALLERY_ITEMS = [
  { image: '/media/places/exp-kelingking.jpg', label: 'Nusa Penida', link: '#' },
  { image: '/media/places/exp-tegalalang.jpg', label: 'Tegalalang Rice Terraces', link: '#' },
  { image: '/media/places/att-tanah-lot.jpg', label: 'Tanah Lot', link: '#' },
  { image: '/media/places/exp-kecak-uluwatu.jpg', label: 'Kecak Fire Dance', link: '#' },
  { image: '/media/places/stay-alila-uluwatu.jpg', label: 'Uluwatu Cliffs', link: '#' },
  { image: '/media/places/food-jimbaran.jpg', label: 'Jimbaran Bay', link: '#' },
]

/**
 * Cinematic entry screen: an aurora field on top, a React-Bits accordion
 * gallery of real destination photography along the bottom, and one glassy
 * command bar in between. One line — "I want to go to Bali" — starts the loop.
 */
export function Onboarding({
  connected,
  onSend,
}: {
  connected: boolean
  onSend: (text: string) => void
}) {
  const [input, setInput] = useState('')
  const [leaving, setLeaving] = useState(false)

  function submit(e?: React.FormEvent, preset?: string) {
    e?.preventDefault()
    const text = (preset ?? input).trim()
    if (!text || leaving) return
    setLeaving(true)
    // Let the exit animation play before the parent swaps screens.
    setTimeout(() => onSend(text), 620)
  }

  return (
    <div className={`ob${leaving ? ' is-leaving' : ''}`}>
      {/* Halftone-reveal background: a black-and-white riso print of
          Kelingking that sharpens into the real photo under the cursor. */}
      <div className="ob-reveal" aria-hidden>
        <HalftoneReveal
          src="/media/places/exp-kelingking.jpg"
          mode="mono"
          inkColor="#f2efe9"
          paperColor="#0b0e14"
          dotDensity={54}
          angle={30}
          revealRadius={0.3}
          edge={0.75}
          borderRadius="0px"
        />
      </div>
      <div className="ob-scrim" aria-hidden />

      <div className="ob-content">
        <div className="ob-eyebrow">
          <span className="ob-eyebrow-dot" />
          TRAVEL, DESIGNED WITH AN AGENT
        </div>
        <h1 className="ob-title">ARIADNE</h1>
        <p className="ob-sub">
          Name a destination and the agent lays out five stacks of cards on your
          canvas — experiences, sights, food, stays and more. Explore, plan and
          book together, all the way to takeoff.
        </p>

        <form className="ob-bar" onSubmit={(e) => submit(e)}>
          <span className="ob-bar-icon">✈️</span>
          <input
            className="ob-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="I want to go to Bali…"
            disabled={!connected}
            autoFocus
          />
          <button className="ob-go" type="submit" disabled={!connected || !input.trim()}>
            Take off
            <span className="ob-go-arrow">→</span>
          </button>
        </form>

        <div className="ob-chips">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              type="button"
              className="ob-chip"
              disabled={!connected}
              onClick={(e) => submit(e, s.prompt)}
            >
              <span>{s.icon}</span>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ob-gallery">
        <AccordionGallery
          items={GALLERY_ITEMS}
          defaultIndex={2}
          expandRatio={0.4}
          trigger="hover"
          height={280}
          gap={10}
          radius={18}
          tilt={6}
        />
        <div className="ob-hint">{connected ? 'Agent online' : 'Connecting to the agent…'}</div>
      </div>
    </div>
  )
}
