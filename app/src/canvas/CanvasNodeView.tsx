import type { Node } from './document'

const CATEGORY_ICON: Record<string, string> = {
  food: '🍜',
  attraction: '🎡',
  stay: '🏨',
  shopping: '🛍️',
  activity: '🎟️',
  transport: '🚗',
}

interface Props {
  node: Node
  selected: boolean
  onPointerDown: (e: React.PointerEvent, node: Node) => void
}

/** Renders one canvas node at its world position. */
export function CanvasNodeView({ node, selected, onPointerDown }: Props) {
  const style: React.CSSProperties = {
    left: node.x,
    top: node.y,
    width: node.width,
    height: node.height,
  }
  const cls = `canvas-node canvas-node-${node.type}${selected ? ' is-selected' : ''}`

  function handlePointerDown(e: React.PointerEvent) {
    // Let the canvas own selection/movement; do not start a pan here.
    e.stopPropagation()
    onPointerDown(e, node)
  }

  switch (node.type) {
    case 'text':
      return (
        <div className={cls} style={style} onPointerDown={handlePointerDown}>
          {node.content}
        </div>
      )
    case 'media':
      return (
        <div className={`${cls} canvas-node-media`} style={style} onPointerDown={handlePointerDown}>
          <MediaBody node={node} />
        </div>
      )
    case 'place':
      return (
        <div className={`${cls} canvas-node-place`} style={style} onPointerDown={handlePointerDown}>
          <PlaceBody node={node} />
        </div>
      )
    case 'map':
      return (
        <div className={`${cls} canvas-node-map`} style={style} onPointerDown={handlePointerDown}>
          <div className="canvas-node-placeholder">🗺️ Map</div>
        </div>
      )
    default:
      return null
  }
}

function MediaBody({ node }: { node: Node }) {
  if (node.type !== 'media') return null
  const m = node.media
  return (
    <div className="media-body">
      <div className="media-preview">
        {m.kind === 'video' ? '▶' : '🖼'}
      </div>
      <div className="media-caption">
        <span className="media-author">{m.author ?? 'media'}</span>
        <span className="media-platform">{m.platform ?? ''}</span>
      </div>
    </div>
  )
}

function PlaceBody({ node }: { node: Node }) {
  if (node.type !== 'place') return null
  const p = node.place
  return (
    <div className="place-body">
      <div className="place-icon">{CATEGORY_ICON[p.category] ?? '📍'}</div>
      <div className="place-info">
        <div className="place-name">{p.name}</div>
        {p.price?.level && <div className="place-price">{p.price.level}</div>}
        {p.description && <div className="place-desc">{p.description}</div>}
      </div>
    </div>
  )
}
