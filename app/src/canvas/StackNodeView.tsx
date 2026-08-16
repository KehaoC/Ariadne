import { useRef } from 'react'
import { useDocument } from './store'
import { setStackOpenRect } from './uiBus'
import type { StackNode } from './document'

const STACK_META: Record<string, { icon: string; label: string }> = {
  experience: { icon: '🎟️', label: 'Experiences' },
  attraction: { icon: '🎡', label: 'Sights' },
  food: { icon: '🍜', label: 'Food & Drink' },
  stay: { icon: '🏨', label: 'Stays' },
  other: { icon: '✨', label: 'More' },
}

interface Props {
  node: StackNode
  selected: boolean
  spawnDelay: number
}

/**
 * A stack node: an unmistakable PILE of photo cards — three layered covers
 * fanned behind the top one, a count badge, and the must-go tally. Hover fans
 * the pile open; clicking grows the top card into the rating overlay (FLIP).
 */
export function StackNodeView({ node, selected, spawnDelay }: Props) {
  const { dispatch, placesById } = useDocument()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const meta = STACK_META[node.stack.category] ?? STACK_META.other

  const children = node.stack.children
  const places = children.map((id) => placesById.get(id)).filter((p): p is NonNullable<typeof p> => p != null)
  const unrated = places.filter((p) => !p.place.intent)
  const mustCount = places.filter((p) => p.place.intent === 'must').length
  const done = places.length > 0 && unrated.length === 0

  const covers = (unrated.length > 0 ? unrated : places)
    .map((p) => p.place.imageUrl)
    .filter((u): u is string => Boolean(u))
    .slice(0, 3)

  function open() {
    const el = rootRef.current
    if (el) {
      const r = el.getBoundingClientRect()
      setStackOpenRect({ x: r.x, y: r.y, width: r.width, height: r.height })
    }
    dispatch({ type: 'setActiveStack', stackId: node.id })
  }

  return (
    <div
      ref={rootRef}
      className={`canvas-node canvas-node-stack node-pop-stack${selected ? ' is-selected' : ''}${done ? ' is-done' : ''}`}
      style={{ left: node.x, top: node.y, ['--pop-delay' as string]: `${spawnDelay}ms` }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={open}
    >
      <div className="stack-body">
        <div className="stack-fan">
          {covers[2] && <img className="stack-layer stack-layer-3" src={covers[2]} alt="" draggable={false} />}
          {covers[1] && <img className="stack-layer stack-layer-2" src={covers[1]} alt="" draggable={false} />}
          {covers[0] && <img className="stack-cover" src={covers[0]} alt="" draggable={false} />}
          <span className="stack-cover-shade" />
          <span className="stack-badge">
            {meta.icon} {unrated.length > 0 ? `${unrated.length} new` : '✓ rated'}
          </span>
          <span className="stack-deck" aria-hidden>
            {children.length}
          </span>
        </div>
        <div className="stack-info">
          <div className="stack-title">{node.stack.label || meta.label}</div>
          <div className="stack-count">
            {children.length} cards
            {mustCount > 0 && <span className="stack-must"> · ❤ {mustCount}</span>}
          </div>
        </div>
      </div>
    </div>
  )
}
