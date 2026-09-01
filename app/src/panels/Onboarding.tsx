import { useEffect, useState } from 'react'
import { useLanguage } from '../lib/i18n'

const SUGGESTIONS = [
  { icon: '🌋', label: 'Bali' },
  { icon: '🗼', label: 'Tokyo' },
  { icon: '🍁', label: 'Kyoto' },
  { icon: '🏝️', label: 'Sanya' },
]

export interface TripStartInput {
  destination: string
  startDate: string
  endDate: string
}

interface TripSummary {
  id: string
  title: string
  destination: string
  startDate?: string
  endDate?: string
  updatedAt: string
  placeCount: number
  selectedCount: number
  dayCount: number
}

function dateValue(offset: number) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/**
 * Cinematic entry screen: an aurora field on top, a React-Bits accordion
 * gallery of real destination photography along the bottom, and one glassy
 * command bar in between. One line — "I want to go to Bali" — starts the loop.
 */
export function Onboarding({
  connected,
  onStart,
}: {
  connected: boolean
  onStart: (trip: TripStartInput) => void
}) {
  const { pick } = useLanguage()
  const [destination, setDestination] = useState('Bali')
  const [startDate, setStartDate] = useState(() => dateValue(1))
  const [endDate, setEndDate] = useState(() => dateValue(4))
  const [leaving, setLeaving] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [history, setHistory] = useState<TripSummary[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [restoringId, setRestoringId] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void fetch('/api/trips', { signal: controller.signal })
      .then((response) => response.json())
      .then((payload) => setHistory(Array.isArray(payload?.trips) ? payload.trips : []))
      .catch(() => {})
      .finally(() => setHistoryLoading(false))
    return () => controller.abort()
  }, [])

  async function restoreTrip(id: string) {
    if (restoringId) return
    setRestoringId(id)
    try {
      const response = await fetch(`/api/trips/${encodeURIComponent(id)}/restore`, { method: 'POST' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      window.location.reload()
    } catch {
      setRestoringId(null)
    }
  }

  async function deleteTrip(id: string) {
    if (!window.confirm(pick('删除这条历史旅行？此操作无法撤销。', 'Delete this trip from history? This cannot be undone.'))) return
    const response = await fetch(`/api/trips/${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (response.ok) setHistory((items) => items.filter((trip) => trip.id !== id))
  }

  function submit(e?: React.FormEvent, preset?: string) {
    e?.preventDefault()
    const nextDestination = (preset ?? destination).trim()
    if (!nextDestination || !startDate || !endDate || endDate < startDate || leaving) return
    setLeaving(true)
    // Let the exit animation play before the parent swaps screens.
    setTimeout(() => onStart({ destination: nextDestination, startDate, endDate }), 620)
  }

  return (
    <div className={`ob${leaving ? ' is-leaving' : ''}`}>
      <div className="ob-reveal ob-reveal-live" aria-hidden />
      <div className="ob-scrim" aria-hidden />

      <button type="button" className="ob-history-entry" onClick={() => setHistoryOpen(true)}>
        <span>◷</span> {pick('历史旅行', 'Trip history')}
        {history.length > 0 && <strong>{history.length}</strong>}
      </button>

      {historyOpen && (
        <div className="ob-history-backdrop" onClick={() => setHistoryOpen(false)}>
          <section className="ob-history-panel" onClick={(event) => event.stopPropagation()}>
            <header>
              <div><small>{pick('你的旅行档案', 'YOUR TRAVEL ARCHIVE')}</small><h2>{pick('历史规划旅行', 'Previous trips')}</h2></div>
              <button type="button" onClick={() => setHistoryOpen(false)} aria-label={pick('关闭', 'Close')}>×</button>
            </header>
            <div className="ob-history-list">
              {historyLoading && <div className="ob-history-empty">{pick('正在读取历史旅行…', 'Loading trip history…')}</div>}
              {!historyLoading && history.length === 0 && (
                <div className="ob-history-empty">
                  <span>🧭</span>
                  <strong>{pick('还没有历史旅行', 'No previous trips yet')}</strong>
                  <p>{pick('开始一段旅行后，点击“新旅行”会自动把当前攻略保存在这里。', 'After planning a trip, “New trip” automatically saves it here.')}</p>
                </div>
              )}
              {history.map((trip) => (
                <article key={trip.id} className="ob-history-card">
                  <span className="ob-history-pin">⌖</span>
                  <span className="ob-history-main">
                    <strong>{trip.title || trip.destination}</strong>
                    <span>{trip.destination}{trip.startDate || trip.endDate ? ` · ${trip.startDate ?? '—'} → ${trip.endDate ?? '—'}` : ''}</span>
                    <small>{pick(`${trip.selectedCount} 个已选景点 · ${trip.dayCount} 天行程`, `${trip.selectedCount} selected places · ${trip.dayCount} itinerary days`)}</small>
                  </span>
                  <span className="ob-history-actions">
                    <button type="button" className="ob-history-open" disabled={Boolean(restoringId)} onClick={() => void restoreTrip(trip.id)}>{restoringId === trip.id ? pick('恢复中…', 'Restoring…') : pick('继续规划 →', 'Continue →')}</button>
                    <button type="button" className="ob-history-delete" disabled={Boolean(restoringId)} onClick={() => void deleteTrip(trip.id)}>{pick('删除', 'Delete')}</button>
                  </span>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      <div className="ob-content">
        <div className="ob-eyebrow">
          <span className="ob-eyebrow-dot" />
          {pick('与智能体共创旅行', 'TRAVEL, DESIGNED WITH AN AGENT')}
        </div>
        <h1 className="ob-title">ARIADNE</h1>
        <p className="ob-sub">
          {pick(
            '输入目的地和日期，先探索并选择真正想去的景点，再让系统按地理距离组织成合理的每日计划。',
            'Enter a destination and dates, choose the places you truly want to visit, then organize them into sensible days by location.',
          )}
        </p>

        <form className="ob-trip-form" onSubmit={(e) => submit(e)}>
          <label className="ob-field ob-field-destination">
            <span>{pick('目的地', 'DESTINATION')}</span>
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder={pick('例如：东京', 'e.g. Tokyo')} disabled={!connected} autoFocus />
          </label>
          <label className="ob-field">
            <span>{pick('开始日期', 'START DATE')}</span>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={!connected} />
          </label>
          <label className="ob-field">
            <span>{pick('结束日期', 'END DATE')}</span>
            <input type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} disabled={!connected} />
          </label>
          <button className="ob-go" type="submit" disabled={!connected || !destination.trim() || !startDate || !endDate || endDate < startDate}>
            {pick('开始规划', 'Start planning')} <span className="ob-go-arrow">→</span>
          </button>
        </form>

        <div className="ob-chips">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              type="button"
              className="ob-chip"
              disabled={!connected}
              onClick={(e) => { setDestination(s.label); submit(e, s.label) }}
            >
              <span>{s.icon}</span>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ob-gallery ob-live-source">
        <div>
          <span>⌖</span>
          <strong>{pick('真实地点数据', 'LIVE PLACE DATA')}</strong>
          <small>{pick('景点来自 Foursquare，图文来自 Wikipedia / Wikimedia', 'Places from Foursquare · content from Wikipedia / Wikimedia')}</small>
        </div>
        <div className="ob-hint">{connected ? pick('智能体已连接', 'Agent online') : pick('正在连接智能体…', 'Connecting to the agent…')}</div>
      </div>
    </div>
  )
}
