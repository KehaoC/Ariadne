import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import { useDocument } from './store'
import type { MapNode, Node } from './document'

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
  return null
}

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

interface Props {
  node: MapNode
  selected: boolean
  onPointerDown: (e: React.PointerEvent, node: Node) => void
}

/**
 * A map node (plan A): it subscribes to place nodes and projects them as pins.
 * Sequence edges between subscribed places are drawn as polylines. When
 * `subscribed` is empty, every on-canvas place is projected automatically.
 */
export function MapNodeView({ node, selected, onPointerDown }: Props) {
  const { doc } = useDocument()

  const subscribed = new Set(node.map.subscribed)
  const places = doc.nodes.filter(
    (n): n is Extract<Node, { type: 'place' }> =>
      n.type === 'place' && n.state === 'on-canvas' && (subscribed.size === 0 || subscribed.has(n.id)),
  )
  const placeById = new Map(places.map((p) => [p.id, p]))

  // Sequence edges whose both endpoints are projected places.
  const routes = doc.edges
    .filter((e) => e.kind === 'sequence' && placeById.has(e.from) && placeById.has(e.to))
    .map((e) => {
      const from = placeById.get(e.from)!
      const to = placeById.get(e.to)!
      return { id: e.id, label: e.label, from: from.place.geo, to: to.place.geo, fromName: from.place.name, toName: to.place.name }
    })

  const center: [number, number] = [node.map.center.lat, node.map.center.lng]
  const width = node.width ?? 480
  const height = node.height ?? 320

  return (
    <div
      className={`canvas-node-map${selected ? ' is-selected' : ''}`}
      style={{ width, height, left: node.x, top: node.y }}
      onPointerDown={(e) => {
        e.stopPropagation()
        onPointerDown(e, node)
      }}
    >
      <MapContainer
        center={center}
        zoom={node.map.zoom}
        style={{ width: '100%', height: '100%' }}
        scrollWheelZoom={false}
        dragging={true}
        attributionControl={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapEffects places={places} />
        {places.map((p) => (
          <Marker key={p.id} position={[p.place.geo.lat, p.place.geo.lng]} icon={pinIcon(CATEGORY_ICON[p.place.category] ?? '📍')}>
            <Popup>
              <div className="map-popup">
                <div className="map-popup-title">
                  {CATEGORY_ICON[p.place.category] ?? '📍'} {p.place.name}
                </div>
                {p.place.description && <div className="map-popup-desc">{p.place.description}</div>}
              </div>
            </Popup>
          </Marker>
        ))}
        {routes.map((r) => (
          <Polyline
            key={r.id}
            positions={[
              [r.from.lat, r.from.lng],
              [r.to.lat, r.to.lng],
            ]}
            pathOptions={{ color: '#ff385c', weight: 3, dashArray: '1 7', lineCap: 'round', className: 'map-route' }}
          />
        ))}
      </MapContainer>
    </div>
  )
}
