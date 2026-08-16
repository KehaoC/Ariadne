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
 * A stack node: a photo-covered pile of cards on the canvas. Hover fans the
 * pile; clicking opens the rating overlay with a shared-element FLIP — the
 * cover image grows out of this exact spot on the canvas.
 */
export function StackNodeView({ node, selected, spawnDelay }: Props) {
  const { dispatch, placesById } = useDocument()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const meta = STACK_META[node.stack.category] ?? STACK_META.other

  const children = node.stack.children
  const places = children.map((id) => placesById.get(id)).filter((p): p is NonNullable<typeof p> => p != null)
  const unrated = places.filter((p) => !p.place.intent)
  const mustCount = places.filter((p) => p.place.intent === 'must').length
  const cover = unrated[0] ?? places[0]
  const done = places.length > 0 && unrated.length === 0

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
          <span className="stack-card stack-card-1" />
          <span className="stack-card stack-card-2" />
          {cover?.place.imageUrl && (
            <img className="stack-cover" src={cover.place.imageUrl} alt="" draggable={false} />
          )}
          <span className="stack-cover-shade" />
          <span className="stack-badge">
            {meta.icon} {unrated.length > 0 ? `${unrated.length} new` : '✓ rated'}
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
