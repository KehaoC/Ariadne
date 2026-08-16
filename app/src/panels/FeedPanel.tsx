import { useDocument } from '../canvas/store'
import type { Node } from '../canvas/document'

const CATEGORY_ICON: Record<string, string> = {
  food: '🍜',
  attraction: '🎡',
  stay: '🏨',
  shopping: '🛍️',
  activity: '🎟️',
  transport: '🚗',
}

/** A card in the recommendation feed. */
function FeedCard({ node }: { node: Node }) {
  const { dispatch } = useDocument()
  const isSaved = node.state === 'saved'

  function toggleSave() {
    dispatch({ type: 'setNodeState', id: node.id, state: isSaved ? 'candidate' : 'saved' })
  }

  function addToCanvas() {
    // Place near the center of the viewport; the canvas camera is the origin
    // offset, so a small jitter avoids overlap.
    dispatch({
      type: 'setNodeState',
      id: node.id,
      state: 'on-canvas',
    })
    const jitter = Math.floor(Math.random() * 120) - 60
    dispatch({ type: 'moveNode', id: node.id, x: 200 + jitter, y: 160 + jitter })
  }

  return (
    <div className={`feed-card${isSaved ? ' is-saved' : ''}`}>
      {node.type === 'place' ? (
        <div className="feed-card-main">
          <div className="feed-card-icon">{CATEGORY_ICON[node.place.category] ?? '📍'}</div>
          <div className="feed-card-body">
            <div className="feed-card-title">{node.place.name}</div>
            {node.place.description && <div className="feed-card-desc">{node.place.description}</div>}
            <div className="feed-card-meta">
              {node.place.price?.level && <span className="feed-chip">{node.place.price.level}</span>}
              <span className="feed-chip">{node.place.category}</span>
            </div>
          </div>
        </div>
      ) : node.type === 'media' ? (
        <div className="feed-card-main">
          <div className="feed-card-icon">{node.media.kind === 'video' ? '▶️' : '🖼️'}</div>
          <div className="feed-card-body">
            <div className="feed-card-title">{node.media.author ?? 'Media'}</div>
            <div className="feed-card-meta">
              <span className="feed-chip">{node.media.platform ?? 'media'}</span>
            </div>
          </div>
        </div>
      ) : null}
      <div className="feed-card-actions">
        <button className="feed-btn" type="button" onClick={toggleSave}>
          {isSaved ? '★ Saved' : '☆ Save'}
        </button>
        <button className="feed-btn feed-btn-primary" type="button" onClick={addToCanvas} disabled={node.state === 'on-canvas'}>
          {node.state === 'on-canvas' ? 'On canvas' : 'Add to trip'}
        </button>
      </div>
    </div>
  )
}

/**
 * Left panel: a vertically-scrollable recommendation feed of candidate and
 * saved nodes. Saving marks a node `saved`; "Add to trip" promotes it onto the
 * canvas. (Drag-onto-canvas uses the same promote action.)
 */
export function FeedPanel() {
  const { candidates, saved } = useDocument()
  const feed = [...saved, ...candidates]

  return (
    <div className="feed-panel">
      <header className="feed-header">
        <span className="feed-title">Recommended</span>
        <span className="feed-count">{feed.length}</span>
      </header>
      <div className="feed-scroll">
        {feed.length === 0 ? (
          <div className="feed-empty">
            <p>Tell the agent where you want to go to get recommendations.</p>
          </div>
        ) : (
          feed.map((node) => <FeedCard key={node.id} node={node} />)
        )}
      </div>
    </div>
  )
}
