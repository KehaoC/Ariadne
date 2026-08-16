import type { CSSProperties } from 'react'
import type { Node } from './document'
import { MapNodeView } from './MapNodeView'
import { StackNodeView } from './StackNodeView'

interface Props {
  node: Node
  spawnIndex: number
  selected: boolean
  onPointerDown: (e: React.PointerEvent, node: Node) => void
}

/** Renders one canvas node at its world position, with a spawn pop-in. */
export function CanvasNodeView({ node, spawnIndex, selected, onPointerDown }: Props) {
  const style: CSSProperties = {
    left: node.x,
    top: node.y,
    width: node.width,
    height: node.height,
    // Stagger the deal-in: each node pops 90ms after the previous one.
    ['--pop-delay' as string]: `${Math.min(spawnIndex, 9) * 90}ms`,
  }
  const cls = `canvas-node canvas-node-${node.type} node-pop${selected ? ' is-selected' : ''}`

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
        <MapNodeView node={node} selected={selected} onPointerDown={onPointerDown} />
      )
    case 'stack':
      return (
        <StackNodeView node={node} selected={selected} spawnDelay={Math.min(spawnIndex, 9) * 90} />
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
  const scheduled = Boolean(p.time)
  return (
    <div className={`place-body${scheduled ? ' is-scheduled' : ''}`}>
      {p.time && <div className="place-time">{p.time}</div>}
      {p.imageUrl && (
        <img className="place-thumb" src={p.imageUrl} alt="" draggable={false} />
      )}
      <div className="place-info">
        <div className="place-name">{p.nameZh ?? p.name}</div>
        {scheduled && p.note ? (
          <div className="place-note">{p.note}</div>
        ) : (
          p.description && <div className="place-desc">{p.description}</div>
        )}
        {p.durationH != null && p.durationH < 24 && scheduled && (
          <div className="place-dur">⏱ {p.durationH}h</div>
        )}
      </div>
      <div className="place-intent-dot" data-intent={p.intent ?? ''} />
    </div>
  )
}
