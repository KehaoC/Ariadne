import type { CanvasNode } from './nodes'

/** Renders one canvas node at its world position. */
export function CanvasNodeView({ node }: { node: CanvasNode }) {
  switch (node.type) {
    case 'text':
      return (
        <div className="canvas-node canvas-node-text" style={{ left: node.x, top: node.y }}>
          {node.content}
        </div>
      )
    case 'image':
      return (
        <div
          className="canvas-node canvas-node-image"
          style={{ left: node.x, top: node.y, width: node.width, height: node.height }}
        >
          <img src={node.src} alt={node.alt ?? ''} draggable={false} />
        </div>
      )
    case 'map':
      return (
        <div
          className="canvas-node canvas-node-map"
          style={{ left: node.x, top: node.y, width: node.width ?? 360, height: node.height ?? 240 }}
        >
          <div className="canvas-node-placeholder">🗺️ Map</div>
        </div>
      )
    default:
      return null
  }
}
