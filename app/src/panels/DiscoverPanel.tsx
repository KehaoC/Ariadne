import { useEffect, useMemo, useRef, useState } from 'react'
import { useDocument } from '../canvas/store'
import { placeOnCanvas } from '../canvas/layout'
import { setCatalogCache, getCatalogPlace, type CatalogPlaceLite } from '../canvas/catalogCache'
import type { PlaceNode } from '../canvas/document'

const CATEGORY_LABEL: Record<string, string> = {
  food: 'food',
  attraction: 'sights',
  stay: 'stays',
  shopping: 'shopping',
  activity: 'experiences',
  transport: 'getting around',
}

/** One feed row — a document place or a catalog-only discovery. */
interface FeedItem {
  id: string
  name: string
  nameZh?: string
  area?: string
  priceLabel?: string
  durationH?: number
  imageUrl?: string
  intent?: 'must' | 'maybe' | 'pass'
  reason: string | null
  score: number
  inDoc: boolean
}

function priceLabelOf(p?: { amount?: number; currency?: string; level?: string }) {
  return p?.amount ? `~${Math.round(p.amount / 1000)}k ${p.currency}` : p?.level
}

/** Materialize a catalog entry as a candidate place node (agent dedupes by id). */
function nodeFromCatalog(c: CatalogPlaceLite): PlaceNode {
  return {
    id: c.id,
    type: 'place',
    state: 'candidate',
    source: 'feed',
    x: 0,
    y: 0,
    z: 0,
    place: {
      name: c.name,
      nameZh: c.nameZh,
      geo: c.geo ?? { lat: 0, lng: 0 },
      category: (c.category as PlaceNode['place']['category']) ?? 'attraction',
      area: c.area,
      price: c.price,
      durationH: c.durationH,
      tags: c.tags,
      description: c.description,
      media: [],
      imageUrl: c.image,
    },
  }
}

/**
 * The left rail is the recommendation system: every rating shapes what
 * surfaces here — including catalog places the stacks never dealt. Drag any
 * card straight onto the canvas (it snaps into a day column in plan phase),
 * or tap ＋ to pin it.
 */
export function DiscoverPanel() {
  const { doc, dispatch } = useDocument()
  const [catalog, setCatalog] = useState<CatalogPlaceLite[]>([])
  const docRef = useRef(doc)
  docRef.current = doc

  useEffect(() => {
    fetch('/api/catalog')
      .then((r) => r.json())
      .then((c) => {
        const places = Array.isArray(c?.places) ? c.places : []
        setCatalog(places)
        setCatalogCache(places)
      })
      .catch(() => {})
  }, [])

  const { picks, unrated } = useMemo(() => {
    const places = doc.nodes.filter((n): n is PlaceNode => n.type === 'place')
    const rated = places.filter((p) => p.place.intent === 'must' || p.place.intent === 'maybe')

    // Preference signals from the user's ratings.
    const cat = new Map<string, number>()
    const area = new Map<string, number>()
    const tag = new Map<string, number>()
    const bump = (m: Map<string, number>, k: string | undefined, w: number) => {
      if (k) m.set(k, (m.get(k) ?? 0) + w)
    }
    for (const p of rated) {
      const w = p.place.intent === 'must' ? 3 : 1.4
      bump(cat, p.place.category, w)
      bump(area, p.place.area, w)
      for (const t of p.place.tags ?? []) bump(tag, t, w * 0.7)
    }

    const inDocIds = new Set(places.map((p) => p.id))
    const items: FeedItem[] = []

    for (const p of places) {
      if (p.state === 'on-canvas' || p.place.intent === 'pass') continue
      if (!p.place.intent) continue // unrated stack cards render in the second section
      const catScore = cat.get(p.place.category) ?? 0
      const areaScore = area.get(p.place.area ?? '') ?? 0
      const tagScore = (p.place.tags ?? []).reduce((s, t) => s + (tag.get(t) ?? 0), 0)
      items.push({
        id: p.id,
        name: p.place.name,
        nameZh: p.place.nameZh,
        area: p.place.area,
        priceLabel: priceLabelOf(p.place.price),
        durationH: p.place.durationH,
        imageUrl: p.place.imageUrl,
        intent: p.place.intent,
        reason:
          p.place.intent === 'must'
            ? 'Your must-go'
            : p.place.area && (area.get(p.place.area) ?? 0) > 0
              ? `You ❤️ ${p.place.area}`
              : catScore > 0
                ? `More ${CATEGORY_LABEL[p.place.category] ?? 'picks'} you like`
                : null,
        score: catScore + areaScore * 1.2 + tagScore,
        inDoc: true,
      })
    }

    // Catalog-only discoveries: never dealt into a stack, never rated.
    for (const c of catalog) {
      if (inDocIds.has(c.id)) continue
      const catScore = cat.get(c.category) ?? 0
      const areaScore = area.get(c.area ?? '') ?? 0
      const tagScore = (c.tags ?? []).reduce((s, t) => s + (tag.get(t) ?? 0), 0)
      const topArea = c.area && (area.get(c.area) ?? 0) > 0 ? c.area : null
      items.push({
        id: c.id,
        name: c.name,
        nameZh: c.nameZh,
        area: c.area,
        priceLabel: priceLabelOf(c.price),
        durationH: c.durationH,
        imageUrl: c.image,
        reason: topArea ? `You ❤️ ${topArea}` : catScore > 0 ? `More ${CATEGORY_LABEL[c.category] ?? 'picks'} you like` : 'New for you',
        score: catScore + areaScore * 1.2 + tagScore,
        inDoc: false,
      })
    }

    items.sort((a, b) => b.score - a.score)

    const pending: FeedItem[] = places
      .filter((p) => p.state !== 'on-canvas' && !p.place.intent)
      .map((p) => ({
        id: p.id,
        name: p.place.name,
        nameZh: p.place.nameZh,
        area: p.place.area,
        priceLabel: priceLabelOf(p.place.price),
        durationH: p.place.durationH,
        imageUrl: p.place.imageUrl,
        reason: null,
        score: 0,
        inDoc: true,
      }))

    return { picks: items, unrated: pending }
  }, [doc.nodes, catalog])

  /** Ensure a catalog-only item exists as a node before placing it. */
  function ensureNode(item: FeedItem) {
    if (item.inDoc) return
    const c = getCatalogPlace(item.id)
    if (c) dispatch({ type: 'addNode', node: nodeFromCatalog(c) })
  }

  function add(item: FeedItem) {
    ensureNode(item)
    // Place against the freshest document on the next tick (the addNode above
    // must land first for catalog-only items).
    setTimeout(() => {
      for (const action of placeOnCanvas(docRef.current, item.id)) dispatch(action)
    }, 0)
  }

  function onDragStart(e: React.DragEvent, item: FeedItem) {
    ensureNode(item)
    e.dataTransfer.setData('ariadne/place', item.id)
    e.dataTransfer.effectAllowed = 'copy'
  }

  const empty = picks.length === 0 && unrated.length === 0

  return (
    <div className="discover">
      <header className="discover-header">
        <span className="discover-title">For you</span>
        <span className="discover-count">{picks.length + unrated.length}</span>
      </header>
      <div className="discover-scroll">
        {empty && (
          <div className="discover-empty">
            <p>Cards the agent deals — and the ones you love — pool here.</p>
            <p className="discover-empty-hint">Drag any card onto the canvas, or tap ＋ to pin it into the plan.</p>
          </div>
        )}

        {picks.length > 0 && (
          <>
            <div className="discover-section">Picked for you</div>
            {picks.map((item) => (
              <FeedCard key={item.id} item={item} onAdd={() => add(item)} onDragStart={onDragStart} />
            ))}
          </>
        )}

        {unrated.length > 0 && (
          <>
            <div className="discover-section">Still in your stacks</div>
            {unrated.map((item) => (
              <FeedCard key={item.id} item={item} onAdd={() => add(item)} onDragStart={onDragStart} />
            ))}
          </>
        )}
      </div>
    </div>
  )
}

function FeedCard({
  item,
  onAdd,
  onDragStart,
}: {
  item: FeedItem
  onAdd: () => void
  onDragStart: (e: React.DragEvent, item: FeedItem) => void
}) {
  return (
    <div
      className="discover-card"
      draggable
      onDragStart={(e) => onDragStart(e, item)}
      title="Drag onto the canvas"
    >
      <div className="discover-thumb">
        {item.imageUrl && <img src={item.imageUrl} alt="" draggable={false} />}
        <span className="discover-intent" data-intent={item.intent ?? ''} />
      </div>
      <div className="discover-body">
        <div className="discover-name">{item.nameZh ?? item.name}</div>
        <div className="discover-meta">
          {[item.area, item.priceLabel, item.durationH != null && item.durationH < 24 ? `${item.durationH}h` : null]
            .filter(Boolean)
            .join(' · ')}
        </div>
        {item.reason && <div className="discover-reason">{item.reason}</div>}
      </div>
      <button className="discover-add" onClick={onAdd} title="Pin to canvas">
        ＋
      </button>
    </div>
  )
}
