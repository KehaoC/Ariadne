import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import { useDocument } from './store'
import type { MapNode, Node } from './document'
import { matchesAttractionFilters } from '../lib/attractionPlanner'
import { useLanguage } from '../lib/i18n'
import { localizedDescription } from '../lib/catalogTranslations'

const CATEGORY_ICON: Record<string, string> = {
  food: '🍜',
  attraction: '🎡',
  stay: '🏨',
  shopping: '🛍️',
  activity: '🎟️',
  transport: '🚗',
}

/** Emoji pin via divIcon — avoids leaflet's default marker image path issues. */
function pinIcon(emoji: string, intent: string | undefined, selected: boolean) {
  const state = intent === 'must' ? 'must' : intent === 'maybe' ? 'maybe' : 'unselected'
  return L.divIcon({
    className: `map-pin is-${state}${selected ? ' is-selected' : ''}`,
    html: `<div class="map-pin-inner">${emoji}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

function MapSelectionEffect({ place }: { place?: Extract<Node, { type: 'place' }> }) {
  const map = useMap()
  useEffect(() => {
    if (!place) return
    map.flyTo([place.place.geo.lat, place.place.geo.lng], Math.max(map.getZoom(), 12), { duration: 0.55 })
  }, [map, place])
  return null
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
  fixed?: boolean
}

/**
 * A map node. The header bar is the drag HANDLE (moves the node on the
 * canvas); the map surface itself owns panning and wheel-zoom so you can
 * actually read the map — dragging it never teleports the node.
 */
export function MapNodeView({ node, selected, onPointerDown, fixed = false }: Props) {
  const { language, pick } = useLanguage()
  const { doc, dispatch } = useDocument()

  const subscribed = new Set(node.map.subscribed)
  const filters = doc.meta.categoryFilters ?? []
  const attractionCategories = new Set(['attraction', 'activity', 'shopping'])
  const requestedDestination = (doc.meta.destination ?? '').toLowerCase()
  const catalogDestination = (doc.meta.catalogDestination ?? '').toLowerCase()
  const catalogMatches = !requestedDestination || !catalogDestination || requestedDestination.includes(catalogDestination) || catalogDestination.includes(requestedDestination)
  const activeCatalogIds = doc.meta.catalogPlaceIds ? new Set(doc.meta.catalogPlaceIds) : null
  const places = doc.nodes
    .filter((n): n is Extract<Node, { type: 'place' }> => n.type === 'place')
    .filter((n) => !activeCatalogIds || activeCatalogIds.has(n.id))
    .filter((n) => doc.phase === 'explore'
      ? catalogMatches && attractionCategories.has(n.place.category) && n.place.intent !== 'pass' && matchesAttractionFilters(n, filters)
      : catalogMatches && attractionCategories.has(n.place.category) && (n.place.intent === 'must' || n.place.intent === 'maybe'))
    .filter((n) => subscribed.size === 0 || subscribed.has(n.id))
    .filter((n) => Number.isFinite(n.place.geo.lat) && Number.isFinite(n.place.geo.lng))
  const selectedPlace = places.find((place) => doc.selection.includes(place.id))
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
      className={`canvas-node-map${selected ? ' is-selected' : ''}${fixed ? ' is-fixed' : ''}`}
      style={fixed ? undefined : { width, height, left: node.x, top: node.y }}
    >
      <div
        className="map-handle"
        onPointerDown={(e) => {
          e.stopPropagation()
          if (!fixed) onPointerDown(e, node)
        }}
      >
        <span className="map-handle-title">🗺 {pick('景点地图', 'Attraction map')} <small>{places.length}</small></span>
        <span className="map-handle-hint">{fixed
          ? pick('固定地图 · 列表与标记双向联动', 'Fixed map · cards and markers stay in sync')
          : pick('列表与标记双向联动 · 滚轮缩放', 'Cards and markers stay in sync · scroll to zoom')}</span>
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
          <MapSelectionEffect place={selectedPlace} />
          <MapControls places={places} />
          {places.map((p) => (
            <Marker
              key={p.id}
              position={[p.place.geo.lat, p.place.geo.lng]}
              icon={pinIcon(CATEGORY_ICON[p.place.category] ?? '📍', p.place.intent, doc.selection.includes(p.id))}
              eventHandlers={{ click: () => dispatch({ type: 'setSelection', ids: [p.id] }) }}
            >
              <Popup>
                <div className="map-popup">
                  {p.place.imageUrl && (
                    <img
                      className="map-popup-image"
                      src={p.place.imageUrl}
                      alt={p.place.nameZh ?? p.place.name}
                      loading="lazy"
                    />
                  )}
                  <div className="map-popup-content">
                  <div className="map-popup-title">{CATEGORY_ICON[p.place.category] ?? '📍'} {p.place.nameZh ?? p.place.name}</div>
                  {localizedDescription(p.id, p.place.description, p.place.descriptionZh, language) && (
                    <div className="map-popup-desc">
                      {localizedDescription(p.id, p.place.description, p.place.descriptionZh, language)}
                    </div>
                  )}
                  <div className="map-popup-status">{p.place.intent === 'must' ? pick('♥ 必去', '♥ Must go') : p.place.intent === 'maybe' ? pick('＋ 感兴趣', '＋ Interested') : pick('尚未选择', 'Unselected')}</div>
                  </div>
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
      {!fixed && (
        <div className="map-resize" onPointerDown={onResizeStart} title="Drag to resize">
          <svg width="12" height="12" viewBox="0 0 12 12"><path d="M11 1 1 11 M6 11 11 6 M11 11 11 11" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>
        </div>
      )}
    </div>
  )
}
