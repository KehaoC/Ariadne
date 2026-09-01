import { useCallback, useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { useDocument } from '../canvas/store'
import { takeStackOpenRect, type StackOpenRect } from '../canvas/uiBus'
import type { PlaceIntent } from '../canvas/document'
import { useLanguage } from '../lib/i18n'
import { localizedDescription } from '../lib/catalogTranslations'

const STACK_ICON: Record<string, string> = {
  experience: '🎟️',
  attraction: '🎡',
  food: '🍜',
  stay: '🏨',
  other: '✨',
}

const INTENT_META: Record<PlaceIntent, { label: string; icon: string }> = {
  pass: { label: 'Pass', icon: '✕' },
  maybe: { label: 'Maybe', icon: '👀' },
  must: { label: 'Must go', icon: '❤️' },
}

const FLING_X = 130
const FLING_Y = 150

/**
 * Center overlay: the swipe-rating heart of the explore phase.
 * - Opens with a FLIP shared-element transition from the clicked stack.
 * - The card drags with the pointer, tilts, and flings out in the rated
 *   direction (or elastically snaps back below threshold).
 * - Keyboard: ← pass · ↓ maybe · → must · esc close.
 */
export function StackOverlay({ onSend }: { onSend: (text: string) => void }) {
  const { language } = useLanguage()
  const { doc, dispatch, placesById } = useDocument()
  const [closing, setClosing] = useState(false)
  const backdropRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const openRectRef = useRef<StackOpenRect | null>(null)
  const flipDoneRef = useRef(false)
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; dx: number; dy: number } | null>(null)
  const [dragIntent, setDragIntent] = useState<PlaceIntent | null>(null)
  const busyRef = useRef(false)

  const stackId = doc.activeStack
  const stackNode = stackId ? doc.nodes.find((n) => n.id === stackId) : null
  const stack = stackNode?.type === 'stack' ? stackNode.stack : null

  const places = (stack?.children ?? [])
    .map((id) => placesById.get(id))
    .filter((p): p is NonNullable<typeof p> => p != null)
  const unrated = places.filter((p) => !p.place.intent)
  const current = unrated[0] ?? null
  const nextUp = unrated[1] ?? null
  const total = places.length
  const rated = total - unrated.length
  const mustCount = places.filter((p) => p.place.intent === 'must').length
  const maybeCount = places.filter((p) => p.place.intent === 'maybe').length

  // The next unrated stack (left-to-right) — the flow continues there, not
  // straight into planning.
  const nextStack = doc.nodes
    .filter((n) => n.type === 'stack' && n.id !== stackId)
    .sort((a, b) => a.x - b.x)
    .find((n) =>
      n.type === 'stack' &&
      n.stack.children.some((cid) => !placesById.get(cid)?.place.intent),
    )
  const nextLabel = nextStack?.type === 'stack' ? nextStack.stack.label : ''
  const nextCount =
    nextStack?.type === 'stack'
      ? nextStack.stack.children.filter((cid) => !placesById.get(cid)?.place.intent).length
      : 0

  // --- FLIP in: grow the panel out of the clicked stack's screen rect. -----
  useEffect(() => {
    if (!stackId) {
      flipDoneRef.current = false
      setClosing(false)
      return
    }
    openRectRef.current = takeStackOpenRect()
    const panel = panelRef.current
    const rect = openRectRef.current
    if (!panel) return
    if (!rect) {
      flipDoneRef.current = true
      return
    }
    const pr = panel.getBoundingClientRect()
    const dx = rect.x + rect.width / 2 - (pr.x + pr.width / 2)
    const dy = rect.y + rect.height / 2 - (pr.y + pr.height / 2)
    const sx = rect.width / pr.width
    const sy = rect.height / pr.height
    gsap.fromTo(
      panel,
      { x: dx, y: dy, scaleX: sx, scaleY: sy, opacity: 0.4 },
      {
        x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1,
        duration: 0.52,
        ease: 'power3.out',
        onComplete: () => { flipDoneRef.current = true },
      },
    )
  }, [stackId])

  const closeAnimated = useCallback(() => {
    const panel = panelRef.current
    const rect = openRectRef.current
    if (!panel || !rect || !flipDoneRef.current) {
      dispatch({ type: 'setActiveStack', stackId: null })
      return
    }
    if (closing) return
    setClosing(true)
    const pr = panel.getBoundingClientRect()
    const dx = rect.x + rect.width / 2 - (pr.x + pr.width / 2)
    const dy = rect.y + rect.height / 2 - (pr.y + pr.height / 2)
    gsap.to(panel, {
      x: dx, y: dy,
      scaleX: rect.width / pr.width,
      scaleY: rect.height / pr.height,
      opacity: 0.25,
      duration: 0.34,
      ease: 'power2.in',
      onComplete: () => {
        setClosing(false)
        dispatch({ type: 'setActiveStack', stackId: null })
      },
    })
  }, [closing, dispatch])

  // --- Rating: fling the current card away, then commit the intent. --------
  const fling = useCallback(
    (intent: PlaceIntent) => {
      if (!current || busyRef.current) return
      busyRef.current = true
      const card = cardRef.current
      const commit = () => {
        dispatch({ type: 'setIntent', id: current.id, intent })
        busyRef.current = false
        setDragIntent(null)
      }
      if (!card) { commit(); return }
      const target =
        intent === 'must' ? { x: window.innerWidth, y: 60, rotation: 16 }
        : intent === 'pass' ? { x: -window.innerWidth, y: 60, rotation: -16 }
        : { x: 0, y: window.innerHeight * 0.7, rotation: 0 }
      gsap.to(card, {
        ...target,
        opacity: 0,
        duration: 0.3,
        ease: 'power2.in',
        onComplete: commit,
      })
    },
    [current, dispatch],
  )

  const resetStack = useCallback(() => {
    for (const p of places) dispatch({ type: 'setIntent', id: p.id, intent: undefined })
  }, [places, dispatch])

  // --- Keyboard shortcuts. --------------------------------------------------
  useEffect(() => {
    if (!stackId) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') closeAnimated()
      else if (!current) return
      else if (e.key === 'ArrowLeft') fling('pass')
      else if (e.key === 'ArrowRight') fling('must')
      else if (e.key === 'ArrowDown') fling('maybe')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stackId, current, fling, closeAnimated])

  // --- Drag physics on the current card. ------------------------------------
  function onCardPointerDown(e: React.PointerEvent) {
    if (!current || busyRef.current) return
    if (e.button !== 0) return
    const card = cardRef.current
    if (!card) return
    card.setPointerCapture(e.pointerId)
    dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0 }
    gsap.killTweensOf(card)
  }

  function onCardPointerMove(e: React.PointerEvent) {
    const d = dragRef.current
    const card = cardRef.current
    if (!d || !card || e.pointerId !== d.pointerId) return
    d.dx = e.clientX - d.startX
    d.dy = e.clientY - d.startY
    // Horizontal drags move freely; vertical drags resist a bit.
    const dy = d.dy * 0.72
    gsap.set(card, { x: d.dx, y: dy, rotation: d.dx / 16 })
    const intent: PlaceIntent | null =
      d.dx > 40 ? 'must' : d.dx < -40 ? 'pass' : d.dy > 80 ? 'maybe' : null
    setDragIntent(intent)
  }

  function onCardPointerUp(e: React.PointerEvent) {
    const d = dragRef.current
    const card = cardRef.current
    dragRef.current = null
    if (!d || e.pointerId !== d.pointerId) return
    const intent: PlaceIntent | null =
      d.dx > FLING_X ? 'must' : d.dx < -FLING_X ? 'pass' : d.dy > FLING_Y ? 'maybe' : null
    if (intent) {
      fling(intent)
    } else if (card) {
      setDragIntent(null)
      gsap.to(card, { x: 0, y: 0, rotation: 0, duration: 0.55, ease: 'elastic.out(1, 0.55)' })
    }
  }

  if (!stackId || !stack) return null

  const icon = STACK_ICON[stack.category] ?? '✨'
  const done = total > 0 && unrated.length === 0
  const priceLabel = current?.place.price?.amount
    ? `~${Math.round(current.place.price.amount / 1000)}k ${current.place.price.currency}`
    : current?.place.price?.level

  return (
    <div
      ref={backdropRef}
      className={`so-backdrop${closing ? ' is-out' : ' is-in'}`}
      onClick={closeAnimated}
    >
      <div ref={panelRef} className="so-panel" onClick={(e) => e.stopPropagation()}>
        <header className="so-header">
          <div className="so-title">
            <span className="so-title-icon">{icon}</span>
            <span>{stack.label}</span>
          </div>
          <div className="so-progress">
            <div className="so-progress-bar">
              <span style={{ width: `${total ? (rated / total) * 100 : 0}%` }} />
            </div>
            <span className="so-progress-text">{rated}/{total}</span>
          </div>
          <button className="so-close" onClick={closeAnimated} aria-label="Close">×</button>
        </header>

        {done ? (
          <div className="so-done">
            <div className="so-done-emoji">{nextStack ? '🎯' : '🎉'}</div>
            <h3>{stack.label} — done</h3>
            <p>❤️ {mustCount} must-go · 👀 {maybeCount} maybe · ✕ {total - mustCount - maybeCount} passed</p>
            <div className="so-done-actions">
              {nextStack ? (
                <>
                  <button
                    className="so-cta"
                    onClick={() => dispatch({ type: 'setActiveStack', stackId: nextStack.id })}
                  >
                    Next: {nextLabel} ({nextCount}) →
                  </button>
                  <button className="so-ghost" onClick={() => { closeAnimated(); onSend("I've rated the cards — let's plan the trip.") }}>
                    Skip to planning
                  </button>
                </>
              ) : (
                <>
                  <button className="so-cta" onClick={() => { closeAnimated(); onSend("I've rated the cards — let's plan the trip.") }}>
                    Start planning →
                  </button>
                  <button className="so-ghost" onClick={resetStack}>Rate again</button>
                </>
              )}
            </div>
          </div>
        ) : current ? (
          <>
            <div className="so-stage">
              {nextUp && (
                <div className="so-card so-card-next" key={`next-${nextUp.id}`}>
                  {nextUp.place.imageUrl && <img src={nextUp.place.imageUrl} alt="" draggable={false} />}
                </div>
              )}
              <div
                key={current.id}
                ref={cardRef}
                className="so-card so-card-current is-draggable"
                onPointerDown={onCardPointerDown}
                onPointerMove={onCardPointerMove}
                onPointerUp={onCardPointerUp}
                onPointerCancel={onCardPointerUp}
              >
                <div className="so-media">
                  {current.place.video ? (
                    <video src={current.place.video} poster={current.place.imageUrl} autoPlay muted loop playsInline />
                  ) : (
                    current.place.imageUrl && <img src={current.place.imageUrl} alt={current.place.name} draggable={false} />
                  )}
                  <div className="so-media-shade" />
                  <div className="so-media-top">
                    {current.place.area && <span className="so-chip">{current.place.area}</span>}
                    {priceLabel && <span className="so-chip so-chip-price">{priceLabel}</span>}
                    {current.place.durationH != null && current.place.durationH < 24 && (
                      <span className="so-chip">⏱ {current.place.durationH}h</span>
                    )}
                  </div>
                  <div className="so-media-info">
                    <h2 className="so-name">{current.place.nameZh ?? current.place.name}</h2>
                    {current.place.nameZh && <div className="so-name-en">{current.place.name}</div>}
                    {localizedDescription(current.id, current.place.description, current.place.descriptionZh, language) && (
                      <p className="so-desc">{localizedDescription(current.id, current.place.description, current.place.descriptionZh, language)}</p>
                    )}
                  </div>
                  <div className={`so-stamp so-stamp-must${dragIntent === 'must' ? ' is-on' : ''}`}>❤️ Must go</div>
                  <div className={`so-stamp so-stamp-pass${dragIntent === 'pass' ? ' is-on' : ''}`}>✕ Pass</div>
                  <div className={`so-stamp so-stamp-maybe${dragIntent === 'maybe' ? ' is-on' : ''}`}>👀 Maybe</div>
                </div>
              </div>
            </div>

            <div className="so-actions">
              {(Object.keys(INTENT_META) as PlaceIntent[]).map((intent) => {
                const m = INTENT_META[intent]
                return (
                  <button key={intent} className={`so-btn so-btn-${intent}`} onClick={() => fling(intent)}>
                    <span className="so-btn-icon">{m.icon}</span>
                    <span className="so-btn-label">{m.label}</span>
                  </button>
                )
              })}
            </div>
            <div className="so-keys">drag the card · ← pass · ↓ maybe · → must go · esc close</div>
          </>
        ) : (
          <div className="so-done">
            <div className="so-done-emoji">🃏</div>
            <h3>No cards in this stack yet</h3>
            <p>Ask the agent to deal some in.</p>
          </div>
        )}
      </div>
    </div>
  )
}
