import { useEffect, useMemo, useRef, useState } from 'react'
import { placeNodeFromCatalog, setCatalogCache, type CatalogPlaceLite } from '../canvas/catalogCache'
import { useDocument } from '../canvas/store'
import { buildAttractionPlan, matchesAttractionFilters, tripDayCount } from '../lib/attractionPlanner'
import type { PlaceIntent } from '../canvas/document'
import type { Node } from '../canvas/document'
import type { TravelPlan } from '../types'
import { useLanguage } from '../lib/i18n'
import { localizedDescription, localizedTag } from '../lib/catalogTranslations'

const CATEGORY_LABELS: Record<string, { zh: string; en: string }> = {
  attraction: { zh: '景点', en: 'Attraction' },
  activity: { zh: '体验', en: 'Experience' },
  food: { zh: '餐饮', en: 'Food' },
  shopping: { zh: '购物', en: 'Shopping' },
  stay: { zh: '住宿', en: 'Stay' },
  transport: { zh: '交通', en: 'Transport' },
}

const STATUS_OPTIONS: Array<{ intent: PlaceIntent; label: string; icon: string }> = [
  { intent: 'must', label: '必去', icon: '♥' },
  { intent: 'maybe', label: '感兴趣', icon: '＋' },
  { intent: 'pass', label: '移除', icon: '×' },
]

const ATTRACTION_CATEGORIES = new Set(['attraction', 'activity', 'shopping'])

interface CatalogPayload {
  destination?: string
  destinationZh?: string
  center?: { lat: number; lng: number }
  places?: CatalogPlaceLite[]
  source?: 'foursquare'
  live?: boolean
  page?: number
  hasMore?: boolean
}

export function AttractionPlannerPanel({ onGenerate }: { onGenerate: (plan: TravelPlan) => void }) {
  const { language, pick } = useLanguage()
  const { doc, dispatch } = useDocument()
  const [catalog, setCatalog] = useState<CatalogPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [page, setPage] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [loadMoreError, setLoadMoreError] = useState('')
  const [query, setQuery] = useState('')
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let cancelled = false
    const destination = (doc.meta.destination ?? '').trim()
    if (!destination) {
      setCatalog(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setLoadError('')
    setLoadMoreError('')
    setPage(0)
    setHasMore(false)
    const timer = window.setTimeout(() => fetch(`/api/catalog?destination=${encodeURIComponent(destination)}&page=0`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<CatalogPayload>
      })
      .then((payload) => {
        if (cancelled) return
        const places = Array.isArray(payload.places) ? payload.places : []
        setCatalog(payload)
        setCatalogCache(places)
        setPage(payload.page ?? 0)
        setHasMore(Boolean(payload.hasMore))
        if (payload.destination) {
          dispatch({
            type: 'setTripMeta',
            patch: { catalogDestination: payload.destination, catalogPlaceIds: places.map((place) => place.id) },
          })
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError(pick('无法读取景点目录，请确认本地 bridge 已启动。', 'Could not load the attraction catalog. Make sure the local bridge is running.'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      }), 600)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
    // The catalog is session-scoped; existing nodes are intentionally captured once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, pick, doc.meta.destination])

  async function loadMore() {
    if (loading || loadingMore || !hasMore) return
    const destination = (doc.meta.destination ?? '').trim()
    if (!destination) return
    const nextPage = page + 1
    setLoadingMore(true)
    setLoadMoreError('')
    try {
      const response = await fetch(`/api/catalog?destination=${encodeURIComponent(destination)}&page=${nextPage}`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const payload = await response.json() as CatalogPayload
      const incoming = Array.isArray(payload.places) ? payload.places : []
      const mergedById = new Map((catalog?.places ?? []).map((place) => [place.id, place]))
      for (const place of incoming) mergedById.set(place.id, place)
      const merged = [...mergedById.values()]
      const nextCatalog = { ...catalog, ...payload, places: merged }
      setCatalog(nextCatalog)
      setCatalogCache(merged)
      setPage(payload.page ?? nextPage)
      setHasMore(Boolean(payload.hasMore))
      dispatch({
        type: 'setTripMeta',
        patch: { catalogDestination: payload.destination ?? destination, catalogPlaceIds: merged.map((place) => place.id) },
      })
    } catch {
      setLoadMoreError(pick('加载更多景点失败，请稍后重试。', 'Could not load more places. Please try again.'))
    } finally {
      setLoadingMore(false)
    }
  }

  function onPanelScroll(event: React.UIEvent<HTMLDivElement>) {
    const target = event.currentTarget
    if (target.scrollHeight - target.scrollTop - target.clientHeight < 420) void loadMore()
  }

  useEffect(() => {
    const places = Array.isArray(catalog?.places) ? catalog.places : []
    const requested = (doc.meta.destination ?? '').trim().toLowerCase()
    const names = [catalog?.destination, catalog?.destinationZh].filter(Boolean).map((name) => String(name).toLowerCase())
    const supported = !requested || names.some((name) => requested.includes(name) || name.includes(requested))
    if (!supported || places.length === 0) return
    const existing = new Set(doc.nodes.map((node) => node.id))
    const fresh = places.filter((place) => !existing.has(place.id)).map((place) => placeNodeFromCatalog(place))
    if (fresh.length) dispatch({ type: 'addNodes', nodes: fresh })
  }, [catalog, doc.meta.destination, doc.nodes, dispatch])

  const allPlaces = useMemo(
    () => {
      const activeIds = doc.meta.catalogPlaceIds ? new Set(doc.meta.catalogPlaceIds) : null
      return doc.nodes
      .filter((node): node is Extract<Node, { type: 'place' }> => node.type === 'place')
      .filter((node) => (!activeIds || activeIds.has(node.id)) && ATTRACTION_CATEGORIES.has(node.place.category))
    },
    [doc.nodes, doc.meta.catalogPlaceIds],
  )
  const categoryFilters = doc.meta.categoryFilters ?? []
  const selectedId = doc.selection.length === 1 ? doc.selection[0] : null
  const normalizedDestination = (doc.meta.destination ?? '').trim().toLowerCase()
  const catalogNames = [catalog?.destination, catalog?.destinationZh].filter(Boolean).map((name) => String(name).toLowerCase())
  const destinationSupported = !catalog || !normalizedDestination || catalogNames.some((name) => normalizedDestination.includes(name) || name.includes(normalizedDestination))

  const categoryOptions = useMemo(
    () => [...new Set(allPlaces.map((place) => place.place.category))].sort(),
    [allPlaces],
  )
  const tagOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const place of allPlaces) {
      for (const tag of place.place.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([tag]) => tag)
  }, [allPlaces])

  const visiblePlaces = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return allPlaces
      .filter((place) => matchesAttractionFilters(place, categoryFilters))
      .filter((place) => {
        if (!needle) return true
        return [place.place.name, place.place.nameZh, place.place.area, ...(place.place.tags ?? [])]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle))
      })
  }, [allPlaces, categoryFilters, query])

  const counts = useMemo(() => ({
    must: allPlaces.filter((place) => place.place.intent === 'must').length,
    maybe: allPlaces.filter((place) => place.place.intent === 'maybe').length,
    pass: allPlaces.filter((place) => place.place.intent === 'pass').length,
  }), [allPlaces])
  const planned = useMemo(() => buildAttractionPlan(doc, language), [doc, language])
  const dateError = Boolean(doc.meta.startDate && doc.meta.endDate && doc.meta.endDate < doc.meta.startDate)

  useEffect(() => {
    if (!selectedId) return
    listRef.current?.querySelector<HTMLElement>(`[data-place-id="${CSS.escape(selectedId)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selectedId])

  function toggleFilter(value: string) {
    const next = categoryFilters.includes(value)
      ? categoryFilters.filter((filter) => filter !== value)
      : [...categoryFilters, value]
    dispatch({ type: 'setCategoryFilter', categories: next })
  }

  function updateTripMeta(field: 'destination' | 'startDate' | 'endDate', value: string) {
    dispatch({ type: 'setTripMeta', patch: { [field]: value } })
  }

  function setIntent(id: string, current: PlaceIntent | undefined, next: PlaceIntent) {
    dispatch({ type: 'setIntent', id, intent: current === next ? undefined : next })
    dispatch({ type: 'setSelection', ids: [id] })
  }

  return (
    <div className="attraction-planner-panel" onScroll={onPanelScroll}>
      <header className="planner-header">
        <div>
          <div className="planner-kicker">{pick('景点工作区', 'Attraction workspace')}</div>
          <h2>{pick('景点发现与选择', 'Discover and select')}</h2>
        </div>
        <span className="planner-catalog-count">{pick(`${allPlaces.length} 个地点`, `${allPlaces.length} places`)}</span>
      </header>

      <div className="planner-form-grid">
        <label className="planner-input planner-input-wide">
          <span>{pick('目的地', 'Destination')}</span>
          <input value={doc.meta.destination ?? ''} placeholder="Bali" onChange={(e) => updateTripMeta('destination', e.target.value)} />
        </label>
        <label className="planner-input">
          <span>{pick('开始日期', 'Start date')}</span>
          <input type="date" value={doc.meta.startDate ?? ''} onChange={(e) => updateTripMeta('startDate', e.target.value)} />
        </label>
        <label className="planner-input">
          <span>{pick('结束日期', 'End date')}</span>
          <input type="date" min={doc.meta.startDate} value={doc.meta.endDate ?? ''} onChange={(e) => updateTripMeta('endDate', e.target.value)} />
        </label>
      </div>
      {dateError && <div className="planner-inline-error">{pick('结束日期不能早于开始日期。', 'The end date cannot be earlier than the start date.')}</div>}
      {destinationSupported && catalog && (
        <div className="planner-source-note">{pick('地点数据来自 Foursquare；图文补充来自 Wikipedia/Wikimedia。缺失信息会明确标为“待核实”。', 'Place data comes from Foursquare, with media and descriptions from Wikipedia/Wikimedia. Missing facts are marked unverified.')}</div>
      )}

      <div className="planner-filter-block">
        <div className="planner-filter-heading">
          <span className="planner-section-title">{pick('筛选', 'Filters')}</span>
          {categoryFilters.length > 0 && <button type="button" onClick={() => dispatch({ type: 'setCategoryFilter', categories: [] })}>{pick('清除', 'Clear')}</button>}
        </div>
        <div className="planner-chip-group">
          {categoryOptions.map((option) => {
            const value = `category:${option}`
            return <button key={value} type="button" className={`planner-chip${categoryFilters.includes(value) ? ' is-active' : ''}`} onClick={() => toggleFilter(value)}>{CATEGORY_LABELS[option]?.[language] ?? option}</button>
          })}
        </div>
        <div className="planner-chip-group planner-tag-group">
          {tagOptions.map((tag) => {
            const value = `tag:${tag}`
            return <button key={value} type="button" className={`planner-chip is-tag${categoryFilters.includes(value) ? ' is-active' : ''}`} onClick={() => toggleFilter(value)}>#{localizedTag(tag, language)}</button>
          })}
        </div>
        <div className="planner-search"><span>⌕</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={pick('搜索名称、区域或标签', 'Search name, area or tag')} /></div>
      </div>

      <div className="planner-summary-box">
        <div className="planner-metric is-must"><span>{pick('必去', 'Must go')}</span><strong>{counts.must}</strong></div>
        <div className="planner-metric is-maybe"><span>{pick('感兴趣', 'Interested')}</span><strong>{counts.maybe}</strong></div>
        <div className="planner-metric"><span>{pick('已移除', 'Removed')}</span><strong>{counts.pass}</strong></div>
        <div className="planner-metric"><span>{pick('可用天数', 'Trip days')}</span><strong>{tripDayCount(doc.meta.startDate, doc.meta.endDate)}</strong></div>
      </div>

      <div className="planner-list-heading"><span>{pick('景点列表', 'Attractions')}</span><small>{pick(`${visiblePlaces.length} 个可见 · 与地图同步`, `${visiblePlaces.length} visible · synced with map`)}</small></div>
      <div ref={listRef} className="planner-attraction-list">
        {loading && <div className="planner-state"><span className="curating-spinner" />{pick('正在读取景点目录…', 'Loading attraction catalog…')}</div>}
        {loadError && <div className="planner-state is-error">{loadError}</div>}
        {!loading && !loadError && !destinationSupported && <div className="planner-state">{pick('需要接入该目的地的可靠景点数据源后才能继续。', 'A reliable attraction source for this destination is required to continue.')}</div>}
        {!loading && destinationSupported && visiblePlaces.length === 0 && <div className="planner-state">{pick('没有符合当前筛选条件的地点。', 'No places match the current filters.')}</div>}
        {!loading && destinationSupported && visiblePlaces.map((place) => {
          const active = selectedId === place.id
          const intent = place.place.intent
          const price = place.place.price?.amount
            ? pick(`约 ${Math.round(place.place.price.amount / 1000)}k ${place.place.price.currency ?? ''}`, `Approx. ${Math.round(place.place.price.amount / 1000)}k ${place.place.price.currency ?? ''}`)
            : place.place.price?.level
          return (
            <article
              key={place.id}
              data-place-id={place.id}
              className={`planner-attraction-card${active ? ' is-selected' : ''}${intent === 'pass' ? ' is-removed' : ''}`}
              onClick={() => dispatch({ type: 'setSelection', ids: [place.id] })}
            >
              {place.place.imageUrl && <img className="planner-attraction-image" src={place.place.imageUrl} alt="" />}
              <div className="planner-attraction-body">
                <div className="planner-attraction-topline">
                  <div><h3>{place.place.nameZh ?? place.place.name}</h3>{place.place.nameZh && <small>{place.place.name}</small>}</div>
                  <span className="planner-category-label">{CATEGORY_LABELS[place.place.category]?.[language] ?? place.place.category}</span>
                </div>
                <p>{localizedDescription(place.id, place.place.description, place.place.descriptionZh, language) || pick('暂无可靠描述。', 'No reliable description is available.')}</p>
                <div className="planner-place-meta">
                  {place.place.area && <span>⌖ {place.place.area}</span>}
                  {place.place.durationH && <span>◷ {pick(`约 ${place.place.durationH} 小时`, `Approx. ${place.place.durationH}h`)}</span>}
                  {price && <span>{pick('票价', 'Price')} {price}</span>}
                </div>
                <div className="planner-place-tags">{(place.place.tags ?? []).slice(0, 4).map((tag) => <span key={tag}>#{localizedTag(tag, language)}</span>)}</div>
                <div className="planner-reliability-row">
                  <span>{place.place.openingHours ? pick(`开放 ${place.place.openingHours}`, `Hours ${place.place.openingHours}`) : pick('营业时间待核实', 'Hours unverified')}</span>
                  <span>{place.place.reservation?.required === true ? pick('需要预订', 'Reservation required') : place.place.reservation?.required === false ? pick('无需预订', 'No reservation required') : pick('预订信息待核实', 'Reservation unverified')}</span>
                  {place.place.officialWebsite && <a href={place.place.officialWebsite} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>{pick('官方网站', 'Official website')} ↗</a>}
                  {place.place.contentSourceUrl && <a href={place.place.contentSourceUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>{pick('图文来源', 'Content source')} ↗</a>}
                  {place.place.verification?.verified && <span className="is-verified">✓ {pick('官方来源已核实', 'Verified official source')}</span>}
                </div>
                {place.place.seasonality?.bestPeriod && <div className={`planner-season${place.place.seasonality.relevantForTrip ? ' is-relevant' : ''}`}>{place.place.seasonality.type ?? pick('季节信息', 'Seasonal')} · {place.place.seasonality.bestPeriod}</div>}
                <div className="planner-status-actions" onClick={(event) => event.stopPropagation()}>
                  {STATUS_OPTIONS.map((option) => <button key={option.intent} type="button" className={`planner-status is-${option.intent}${intent === option.intent ? ' is-active' : ''}`} onClick={() => setIntent(place.id, intent, option.intent)}><span>{option.icon}</span>{option.intent === 'must' ? pick('必去', 'Must go') : option.intent === 'maybe' ? pick('感兴趣', 'Interested') : pick('移除', 'Remove')}</button>)}
                </div>
              </div>
            </article>
          )
        })}
        {!loading && destinationSupported && (hasMore || loadingMore || loadMoreError) && (
          <div className="planner-load-more">
            {loadMoreError && <span>{loadMoreError}</span>}
            <button type="button" disabled={loadingMore} onClick={() => void loadMore()}>
              {loadingMore ? pick('正在加载更多景点…', 'Loading more places…') : pick('继续下拉或点击加载更多', 'Scroll or click to load more')}
            </button>
          </div>
        )}
      </div>

      <div className="planner-generate-wrap">
        <div><strong>{pick(`${counts.must + counts.maybe} 个已选地点`, `${counts.must + counts.maybe} selected`)}</strong><span>{pick('将按距离分成建议游览日', 'Grouped into days by distance')}</span></div>
        <button type="button" disabled={!planned || dateError} onClick={() => planned && onGenerate(planned)}>{pick('生成建议日程', 'Generate days')} →</button>
      </div>
    </div>
  )
}
