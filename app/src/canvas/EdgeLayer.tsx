import { useDocument } from './store'
import type { Node } from './document'

const CARD_H = 84 // approximate on-canvas place card height (world units)

/**
 * Draws the itinerary's connective tissue directly on the canvas: an arrow
 * between consecutive places with a leg tag ("Walk 8 min", "Drive 25 min")
 * riding the midpoint. Renders inside the transformed canvas world, so it
 * pans/zooms with the board and stays crisp.
 */
export function EdgeLayer() {
  const { doc } = useDocument()

  const places = new Map(
    doc.nodes
      .filter((n): n is Extract<Node, { type: 'place' }> => n.type === 'place' && n.state === 'on-canvas')
      .map((n) => [n.id, n]),
  )

  const legs = doc.edges
    .filter((e) => e.kind === 'sequence' && places.has(e.from) && places.has(e.to))
    .map((e) => {
      const from = places.get(e.from)!
      const to = places.get(e.to)!
      return { id: e.id, label: e.label, fx: from.x, fy: from.y, tx: to.x, ty: to.y }
    })

  return (
    <svg className="edge-layer" style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'visible' }}>
      <defs>
        <marker id="edge-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#ff385c" />
        </marker>
      </defs>
      {legs.map((leg) => {
        const sx = leg.fx
        const sy = leg.fy + CARD_H / 2
        const tx = leg.tx
        const ty = leg.ty - CARD_H / 2 - 6
        const mx = (sx + tx) / 2
        const my = (sy + ty) / 2
        const d = `M ${sx} ${sy} C ${sx} ${sy + (ty - sy) * 0.42}, ${tx} ${ty - (ty - sy) * 0.42}, ${tx} ${ty}`
        const hasLabel = leg.label && !/^D\d+$/.test(leg.label)
        return (
          <g key={leg.id} className="edge-leg">
            <path d={d} fill="none" stroke="#ff385c" strokeWidth={2.4} strokeLinecap="round" markerEnd="url(#edge-arrow)" />
            {hasLabel && (
              <g transform={`translate(${mx}, ${my})`}>
                <rect x={-46} y={-12} width={92} height={22} rx={11} fill="#ffffff" stroke="#ff385c" strokeOpacity={0.25} />
                <text x={0} y={3} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={650} fill="#e11d48">
                  {leg.label}
                </text>
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}
