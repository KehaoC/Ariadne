/**
 * Shared canvas layout helpers: day-column math for the plan board. Used by
 * the Discover feed ("Add" button) and the canvas drop handler so both place
 * a card into the same tidy column structure the agent's layoutPlan produces.
 */
import type { Document, Node } from './document'
import type { DocumentAction } from './store'

export const COL_W = 340
export const ROW_H = 168
export const ORIGIN_X = -680
export const ORIGIN_Y = 40

/** Day columns as x positions, derived from day-header text nodes. */
export function dayColumns(doc: Document): { day: number; x: number }[] {
  return doc.nodes
    .filter((n) => n.type === 'text' && n.id.startsWith('day-header-'))
    .map((n) => ({ day: Number(n.id.replace('day-header-', '')), x: n.x }))
    .sort((a, b) => a.day - b.day)
}

/** On-canvas places in a given column (x within half a column width). */
export function columnPlaces(doc: Document, colX: number): Node[] {
  return doc.nodes
    .filter((n) => n.type === 'place' && n.state === 'on-canvas' && Math.abs(n.x - colX) < COL_W / 2)
    .sort((a, b) => a.y - b.y)
}

/**
 * Actions that place a candidate place onto the canvas. In plan/detail the
 * card snaps into the day column nearest `worldX` (appended at the end with a
 * sequence edge); in explore it lands as a free pin near the drop point.
 */
export function placeOnCanvas(
  doc: Document,
  placeId: string,
  worldX?: number,
  worldY?: number,
): DocumentAction[] {
  const node = doc.nodes.find((n) => n.id === placeId)
  if (!node) return []
  const cols = dayColumns(doc)

  if (cols.length === 0) {
    // Explore phase: free pin below the stack row.
    const x = worldX ?? -400 + Math.random() * 800
    const y = worldY ?? 420 + Math.random() * 120
    return [
      { type: 'setNodeState', id: placeId, state: 'on-canvas' },
      { type: 'moveNode', id: placeId, x, y },
    ]
  }

  let col = cols[cols.length - 1]
  if (worldX != null) {
    let best = Infinity
    for (const c of cols) {
      const d = Math.abs(c.x - worldX)
      if (d < best) { best = d; col = c }
    }
  }
  const existing = columnPlaces(doc, col.x)
  const last = existing[existing.length - 1]
  const y = last ? last.y + ROW_H : ORIGIN_Y

  const actions: DocumentAction[] = [
    { type: 'setNodeState', id: placeId, state: 'on-canvas' },
    { type: 'moveNode', id: placeId, x: col.x, y },
  ]
  if (last) {
    actions.push({
      type: 'addEdge',
      edge: {
        id: `edge-${last.id}-${placeId}-${Math.random().toString(36).slice(2, 6)}`,
        from: last.id,
        to: placeId,
        kind: 'sequence',
        label: `D${col.day}`,
      },
    })
  }
  return actions
}
