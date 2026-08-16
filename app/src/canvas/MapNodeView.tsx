import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import { useDocument } from './store'
import type { MapNode, Node } from './document'

const CATEGORY_ICON: Record<string, string> = {
  food: '🍜',
  attraction: '🎡',
  stay: '🏨',
  shopping: '🛍️',
  activity: '🎟️',
  transport: '🚗',
}

/** Emoji pin via divIcon — avoids leaflet's default marker image path issues. */
function pinIcon(emoji: string) {
  return L.divIcon({
    className: 'map-pin',
    html: `<div class="map-pin-inner">${emoji}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

/** Glides the map to cover every projected place whenever the set changes. */
function MapEffects({ places }: { places: Extract<Node, { type: 'place' }>[] }) {
  const map = useMap()
  const sig = places.map((p) => p.id).join(',')
  useEffect(() => {
    if (places.length === 0) return
    const bounds = L.latLngBounds(places.map((p) => [p.place.geo.lat, p.place.geo.lng] as [number, number]))
    map.flyToBounds(bounds.pad(0.4), { duration: 0.9 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])
  // Reflow the tile grid whenever the map node is resized.
  useEffect(() => {
    const el = map.getContainer()
    if (!el) return
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(el)
    return () => ro.disconnect()
  }, [map])
  return null
}

/** Zoom controls (＋/−) and a fit-to-places button in the header. */
function MapControls({ places }: { places: Extract<Node, { type: 'place' }>[] }) {
  const map = useMap()
  function fit() {
    if (places.length === 0) return
    const bounds = L.latLngBounds(places.map((p) => [p.place.geo.lat, p.place.geo.lng] as [number, number]))
    map.flyToBounds(bounds.pad(0.4), { duration: 0.8 })
  }
  return (
    <div className="map-controls">
      <button onClick={() => map.zoomIn()} title="Zoom in">＋</button>
      <button onClick={() => map.zoomOut()} title="Zoom out">−</button>
      <button onClick={fit} title="Fit places">⤢</button>
    </div>
  )
}

interface Props {
  node: MapNode
  selected: boolean
  onPointerDown: (e: React.PointerEvent, node: Node) => void
}

/**
 * A map node. The header bar is the drag HANDLE (moves the node on the
 * canvas); the map surface itself owns panning and wheel-zoom so you can
 * actually read the map — dragging it never teleports the node.
 */
export function MapNodeView({ node, selected, onPointerDown }: Props) {
  const { doc, dispatch } = useDocument()

  const subscribed = new Set(node.map.subscribed)
  const places = doc.nodes.filter(
    (n): n is Extract<Node, { type: 'place' }> =>
      n.type === 'place' && n.state === 'on-canvas' && (subscribed.size === 0 || subscribed.has(n.id)),
  )
  const placeById = new Map(places.map((p) => [p.id, p]))

  const routes = doc.edges
    .filter((e) => e.kind === 'sequence' && placeById.has(e.from) && placeById.has(e.to))
    .map((e) => {
      const from = placeById.get(e.from)!
      const to = placeById.get(e.to)!
      return { id: e.id, label: e.label, from: from.place.geo, to: to.place.geo, fromName: from.place.name, toName: to.place.name }
    })

  const center: [number, number] = [node.map.center.lat, node.map.center.lng]
  const width = node.width ?? 460
  const height = node.height ?? 320

  // Corner resize handle: drag to grow/shrink the map frame.
  function onResizeStart(e: React.PointerEvent) {
    e.stopPropagation()
    e.preventDefault()
    const startX = e.clientX
    const startY = e.clientY
    const startW = width
    const startH = height
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)
    function onMove(ev: PointerEvent) {
      const w = Math.max(300, Math.min(1400, startW + (ev.clientX - startX)))
      const h = Math.max(240, Math.min(1000, startH + (ev.clientY - startY)))
      dispatch({ type: 'updateNode', id: node.id, patch: { width: w, height: h } })
    }
    function onUp(ev: PointerEvent) {
      target.removeEventListener('pointermove', onMove)
      target.removeEventListener('pointerup', onUp)
      target.releasePointerCapture(ev.pointerId)
    }
    target.addEventListener('pointermove', onMove)
    target.addEventListener('pointerup', onUp)
  }

  return (
    <div
      className={`canvas-node-map${selected ? ' is-selected' : ''}`}
      style={{ width, height, left: node.x, top: node.y }}
    >
      <div
        className="map-handle"
        onPointerDown={(e) => {
          e.stopPropagation()
          onPointerDown(e, node)
        }}
      >
        <span className="map-handle-title">🗺 Route map</span>
        <span className="map-handle-hint">drag here to move · scroll to zoom</span>
      </div>
      <div
        className="map-surface"
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <MapContainer
          center={center}
          zoom={node.map.zoom}
          style={{ width: '100%', height: '100%' }}
          scrollWheelZoom
          dragging
          attributionControl
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapEffects places={places} />
          <MapControls places={places} />
          {places.map((p) => (
            <Marker key={p.id} position={[p.place.geo.lat, p.place.geo.lng]} icon={pinIcon(CATEGORY_ICON[p.place.category] ?? '📍')}>
              <Popup>
                <div className="map-popup">
                  <div className="map-popup-title">{CATEGORY_ICON[p.place.category] ?? '📍'} {p.place.nameZh ?? p.place.name}</div>
                  {p.place.description && <div className="map-popup-desc">{p.place.description}</div>}
                </div>
              </Popup>
            </Marker>
          ))}
          {routes.map((r) => (
            <Polyline
              key={r.id}
              positions={[[r.from.lat, r.from.lng], [r.to.lat, r.to.lng]]}
              pathOptions={{ color: '#ff385c', weight: 3, dashArray: '1 7', lineCap: 'round', className: 'map-route' }}
            />
          ))}
        </MapContainer>
      </div>
      <div
        className="map-resize"
        onPointerDown={onResizeStart}
        title="Drag to resize"
      >
        <svg width="12" height="12" viewBox="0 0 12 12"><path d="M11 1 1 11 M6 11 11 6 M11 11 11 11" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>
      </div>
    </div>
  )
}
