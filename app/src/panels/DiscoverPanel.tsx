import { useEffect, useMemo, useRef, useState } from 'react'
import { useDocument } from '../canvas/store'
import { placeOnCanvas } from '../canvas/layout'
import { tweenCamera } from '../canvas/tween'
import { setCatalogCache, getCatalogPlace, placeNodeFromCatalog, type CatalogPlaceLite } from '../canvas/catalogCache'
import type { PlaceNode } from '../canvas/document'
import { useLanguage } from '../lib/i18n'
import { localizedDescription } from '../lib/catalogTranslations'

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
  description?: string
  descriptionZh?: string
  intent?: 'must' | 'maybe' | 'pass'
  saved: boolean
  reason: string | null
  score: number
  inDoc: boolean
}

function priceLabelOf(p?: { amount?: number; currency?: string; level?: string }) {
  return p?.amount ? `~${Math.round(p.amount / 1000)}k ${p.currency}` : p?.level
}

/**
 * The left rail is the recommendation system — a vertical feed of full-bleed
 * cards (one-and-a-half visible, scroll-snapped). Every rating shapes what
 * surfaces; ♡ saves, "Add to workspace" pins a card straight into a day column.
 */
export function DiscoverPanel({ bare = false }: { bare?: boolean }) {
  const { doc, dispatch } = useDocument()
  const [catalog, setCatalog] = useState<CatalogPlaceLite[]>([])
  const [leaving, setLeaving] = useState<string | null>(null)
  const docRef = useRef(doc)
  docRef.current = doc

  useEffect(() => {
    let cancelled = false
    const destination = (doc.meta.destination ?? '').trim()
    if (!destination) {
      setCatalog([])
      return
    }
    const timer = window.setTimeout(() => fetch(`/api/catalog?destination=${encodeURIComponent(destination)}`)
      .then((r) => r.json())
      .then((c) => {
        if (cancelled) return
        const places = Array.isArray(c?.places) ? c.places : []
        setCatalog(places)
        setCatalogCache(places)
      })
      .catch(() => {}), 600)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [doc.meta.destination])

  const { saved, picks, unrated } = useMemo(() => {
    const places = doc.nodes.filter((n): n is PlaceNode => n.type === 'place')
    const rated = places.filter((p) => p.place.intent === 'must' || p.place.intent === 'maybe')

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
    const toItem = (p: PlaceNode): FeedItem => {
      const catScore = cat.get(p.place.category) ?? 0
      const areaScore = area.get(p.place.area ?? '') ?? 0
      const tagScore = (p.place.tags ?? []).reduce((s, t) => s + (tag.get(t) ?? 0), 0)
      return {
        id: p.id,
        name: p.place.name,
        nameZh: p.place.nameZh,
        area: p.place.area,
        priceLabel: priceLabelOf(p.place.price),
        durationH: p.place.durationH,
        imageUrl: p.place.imageUrl,
        description: p.place.description,
        descriptionZh: p.place.descriptionZh,
        intent: p.place.intent,
        saved: p.state === 'saved',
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
      }
    }

    const savedItems = places
      .filter((p) => p.state === 'saved' && p.place.intent !== 'pass')
      .map(toItem)

    const picked = places
      .filter((p) => p.state !== 'on-canvas' && p.state !== 'saved' && p.place.intent && p.place.intent !== 'pass')
      .map(toItem)
      .sort((a, b) => b.score - a.score)

    // Catalog-only discoveries: never dealt into a stack, never rated.
    for (const c of catalog) {
      if (inDocIds.has(c.id)) continue
      const catScore = cat.get(c.category) ?? 0
      const areaScore = area.get(c.area ?? '') ?? 0
      const tagScore = (c.tags ?? []).reduce((s, t) => s + (tag.get(t) ?? 0), 0)
      const topArea = c.area && (area.get(c.area) ?? 0) > 0 ? c.area : null
      picked.push({
        id: c.id,
        name: c.name,
        nameZh: c.nameZh,
        area: c.area,
        priceLabel: priceLabelOf(c.price),
        durationH: c.durationH,
        imageUrl: c.image,
        description: c.description,
        descriptionZh: c.descriptionZh,
        saved: false,
        reason: topArea ? `You ❤️ ${topArea}` : catScore > 0 ? `More ${CATEGORY_LABEL[c.category] ?? 'picks'} you like` : 'New for you',
        score: catScore + areaScore * 1.2 + tagScore,
        inDoc: false,
      })
    }
    picked.sort((a, b) => b.score - a.score)

    const pending: FeedItem[] = places
      .filter((p) => p.state !== 'on-canvas' && p.state !== 'saved' && !p.place.intent)
      .map((p) => ({
        id: p.id,
        name: p.place.name,
        nameZh: p.place.nameZh,
        area: p.place.area,
        priceLabel: priceLabelOf(p.place.price),
        durationH: p.place.durationH,
        imageUrl: p.place.imageUrl,
        description: p.place.description,
        descriptionZh: p.place.descriptionZh,
        saved: false,
        reason: null,
        score: 0,
        inDoc: true,
      }))

    return { saved: savedItems, picks: picked, unrated: pending }
  }, [doc.nodes, catalog])

  function ensureNode(item: FeedItem, asSaved = false) {
    if (item.inDoc) return
    const c = getCatalogPlace(item.id)
    if (c) dispatch({ type: 'addNode', node: placeNodeFromCatalog(c, asSaved ? 'saved' : 'candidate') })
  }

  function toggleSave(item: FeedItem) {
    if (!item.inDoc) {
      ensureNode(item, true)
      return
    }
    dispatch({ type: 'setNodeState', id: item.id, state: item.saved ? 'candidate' : 'saved' })
  }

  function add(item: FeedItem) {
    ensureNode(item)
    // Exit animation: the card lifts out of the rail before it lands on the
    // canvas — then the camera glides to the freshly placed node.
    setLeaving(item.id)
    setTimeout(() => {
      const actions = placeOnCanvas(docRef.current, item.id)
      for (const action of actions) dispatch(action)
      dispatch({ type: 'setSelection', ids: [item.id] })
      const move = actions.find((a) => a.type === 'moveNode')
      if (move && typeof move.x === 'number' && typeof move.y === 'number') {
        const SIDEBAR_W = 396
        const CHAT_W = 432
        const freeW = Math.max(600, window.innerWidth - SIDEBAR_W - CHAT_W)
        const cx = SIDEBAR_W + freeW / 2
        const cy = window.innerHeight / 2
        const zoom = 0.9
        tweenCamera(
          dispatch,
          docRef.current.camera,
          { zoom, x: cx - move.x * zoom, y: cy - move.y * zoom },
          700,
        )
      }
      setLeaving(null)
    }, 240)
  }

  function onDragStart(e: React.DragEvent, item: FeedItem) {
    ensureNode(item)
    e.dataTransfer.setData('ariadne/place', item.id)
    e.dataTransfer.effectAllowed = 'copy'
  }

  const empty = saved.length === 0 && picks.length === 0 && unrated.length === 0

  return (
    <div className="discover">
      {!bare && (
        <header className="discover-header">
          <span className="discover-title">For you</span>
          <span className="discover-count">{saved.length + picks.length + unrated.length}</span>
        </header>
      )}
      <div className="discover-scroll">
        {empty && (
          <div className="discover-empty">
            <p>Cards the agent deals — and the ones you love — pool here.</p>
            <p className="discover-empty-hint">Swipe down for more, ♡ to save, or add one to the workspace.</p>
          </div>
        )}

        {saved.length > 0 && (
          <>
            <div className="discover-section">Saved</div>
            {saved.map((item) => (
              <FeedCard key={item.id} item={item} leaving={leaving === item.id} onSave={() => toggleSave(item)} onAdd={() => add(item)} onDragStart={onDragStart} />
            ))}
          </>
        )}

        {picks.length > 0 && (
          <>
            <div className="discover-section">Picked for you</div>
            {picks.map((item) => (
              <FeedCard key={item.id} item={item} leaving={leaving === item.id} onSave={() => toggleSave(item)} onAdd={() => add(item)} onDragStart={onDragStart} />
            ))}
          </>
        )}

        {unrated.length > 0 && (
          <>
            <div className="discover-section">Still in your stacks</div>
            {unrated.map((item) => (
              <FeedCard key={item.id} item={item} leaving={leaving === item.id} onSave={() => toggleSave(item)} onAdd={() => add(item)} onDragStart={onDragStart} />
            ))}
          </>
        )}
      </div>
    </div>
  )
}

function FeedCard({
  item,
  leaving,
  onSave,
  onAdd,
  onDragStart,
}: {
  item: FeedItem
  leaving: boolean
  onSave: () => void
  onAdd: () => void
  onDragStart: (e: React.DragEvent, item: FeedItem) => void
}) {
  const { language } = useLanguage()
  const description = localizedDescription(item.id, item.description, item.descriptionZh, language)
  return (
    <div className={`discover-card${leaving ? ' is-leaving' : ''}`} draggable onDragStart={(e) => onDragStart(e, item)}>
      <div className="discover-hero">
        {item.imageUrl && <img src={item.imageUrl} alt="" draggable={false} />}
        <div className="discover-hero-shade" />
        <button className={`discover-heart${item.saved ? ' is-saved' : ''}`} onClick={onSave} title={item.saved ? 'Unsave' : 'Save'}>
          {item.saved ? '♥' : '♡'}
        </button>
        {item.intent && <span className="discover-intent" data-intent={item.intent} />}
      </div>
      <div className="discover-content">
        <div className="discover-name">{language === 'zh' ? item.nameZh ?? item.name : item.name}</div>
        <div className="discover-meta">
          {[item.area, item.priceLabel, item.durationH != null && item.durationH < 24 ? `${item.durationH}h` : null]
            .filter(Boolean)
            .join(' · ')}
        </div>
        {description && <div className="discover-desc">{description}</div>}
        {item.reason && <div className="discover-reason">{item.reason}</div>}
        <button className="discover-add-full" onClick={onAdd}>
          Add to workspace
        </button>
      </div>
    </div>
  )
}
