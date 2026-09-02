import { useEffect, useMemo, useRef, useState } from 'react'
import { useDocument } from '../canvas/store'
import { useLanguage } from '../lib/i18n'
import { clothingAdvice, mergePacking, suggestedPacking, weatherCodePresentation } from '../lib/weatherAdvice'
import type { PackingCategory, PackingItem, TripWeather } from '../types'

const CATEGORY_LABELS: Record<PackingCategory, { zh: string; en: string }> = {
  clothing: { zh: '衣物', en: 'Clothing' },
  weather: { zh: '天气用品', en: 'Weather gear' },
  essentials: { zh: '必需品', en: 'Essentials' },
}

function fmt(value: number | undefined, suffix: string) {
  return Number.isFinite(value) ? `${Math.round(value!)}${suffix}` : '—'
}

function timeOnly(value?: string) {
  return value?.includes('T') ? value.split('T')[1]?.slice(0, 5) : value ?? '—'
}

export function WeatherPanel() {
  const { doc, dispatch } = useDocument()
  const { language, pick } = useLanguage()
  const destination = doc.meta.destination
  const startDate = doc.meta.startDate
  const endDate = doc.meta.endDate
  const weather = doc.meta.weather
  const packing = doc.meta.packing ?? []
  const visiblePacking = packing.filter((item) => !item.dismissed)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [category, setCategory] = useState<PackingCategory>('essentials')
  const initializedPackingFor = useRef('')

  useEffect(() => {
    if (!destination || !startDate || !endDate) return
    if (weather?.destination === destination && weather.startDate === startDate && weather.endDate === endDate) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const params = new URLSearchParams({ destination, startDate, endDate })
        const response = await fetch(`/api/weather?${params}`, { signal: controller.signal })
        const body = await response.json()
        if (!response.ok) throw new Error(body?.error ?? `HTTP ${response.status}`)
        dispatch({ type: 'setWeather', weather: body as TripWeather })
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason))
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 350)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [destination, startDate, endDate, weather?.destination, weather?.startDate, weather?.endDate, dispatch])

  useEffect(() => {
    if (!weather) return
    const weatherKey = `${weather.destination}|${weather.startDate}|${weather.endDate}|${weather.generatedAt}`
    if (initializedPackingFor.current === weatherKey) return
    initializedPackingFor.current = weatherKey
    const merged = mergePacking(packing, suggestedPacking(weather))
    if (JSON.stringify(merged) !== JSON.stringify(packing)) dispatch({ type: 'setPacking', items: merged })
  }, [weather, packing, dispatch])

  const advice = useMemo(() => weather ? clothingAdvice(weather) : [], [weather])
  const checked = visiblePacking.filter((item) => item.checked).length

  function updatePacking(items: PackingItem[]) {
    dispatch({ type: 'setPacking', items })
  }

  function addItem() {
    const label = draft.trim()
    if (!label) return
    const item: PackingItem = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      labelZh: label,
      labelEn: label,
      category,
      checked: false,
      origin: 'user',
    }
    updatePacking([...packing, item])
    setDraft('')
  }

  if (!destination || !startDate || !endDate) {
    return (
      <div className="weather-panel weather-empty">
        <div className="weather-empty-icon">🌦️</div>
        <h2>{pick('天气与行李', 'Weather & packing')}</h2>
        <p>{pick('请先在新旅行页面填写目的地和日期。', 'Add a destination and travel dates first.')}</p>
      </div>
    )
  }

  return (
    <div className="weather-panel">
      <header className="weather-header">
        <div>
          <span className="weather-kicker">{pick('PHASE 2 · 出发准备', 'PHASE 2 · TRIP PREP')}</span>
          <h2>{pick('天气、季节与行李', 'Weather, seasons & packing')}</h2>
        </div>
        {weather ? (
          <a className={`weather-mode ${weather.mode}`} href={weather.source.sourceUrl} target="_blank" rel="noreferrer">
            {weather.mode === 'forecast' ? pick('逐日预报', 'Daily forecast') : pick('历史气候 · 非预报', 'Historical climate · not a forecast')}
          </a>
        ) : null}
      </header>

      {loading && <div className="weather-status">{pick('正在读取天气数据…', 'Loading weather data…')}</div>}
      {error && <div className="weather-error">{pick('天气数据暂时不可用：', 'Weather data is temporarily unavailable: ')}{error}</div>}

      {weather ? (
        <>
          {weather.mode === 'historical_climate' && (
            <div className="climate-notice">
              <strong>{pick('这是季节估算，不是天气预报。', 'This is a seasonal estimate, not a forecast.')}</strong>
              <span>{pick('数值来自相同日期的历史气候平均，仅用于准备参考。', 'Values are historical averages for the same dates and are for preparation only.')}</span>
            </div>
          )}

          <div className="weather-days" aria-label={pick('逐日天气', 'Daily weather')}>
            {weather.days.map((day) => {
              const condition = weatherCodePresentation(day.weatherCode)
              return (
                <article className="weather-day-card" key={day.date}>
                  <div className="weather-day-top"><strong>{day.date.slice(5)}</strong><span>{condition.icon}</span></div>
                  <div className="weather-condition">{language === 'zh' ? condition.zh : condition.en}</div>
                  <div className="weather-temp"><b>{fmt(day.temperatureHigh, '°')}</b><span>{fmt(day.temperatureLow, '°')}</span></div>
                  <div className="weather-facts">
                    <span>{pick('体感', 'Feels')} {fmt(day.feelsLikeLow, '°')}–{fmt(day.feelsLikeHigh, '°')}</span>
                    <span>☔ {day.precipitationProbability === undefined ? fmt(day.precipitationAmount, ' mm') : fmt(day.precipitationProbability, '%')}</span>
                    <span>💧 {fmt(day.humidity, '%')}</span>
                    <span>💨 {fmt(day.windSpeed, ' km/h')}</span>
                    {day.uvIndex !== undefined && <span>UV {fmt(day.uvIndex, '')}</span>}
                    {day.sunrise && <span>☀ {timeOnly(day.sunrise)}–{timeOnly(day.sunset)}</span>}
                  </div>
                  {(day.temperatureRange ?? 0) >= 10 && <span className="weather-range">{pick(`温差 ${fmt(day.temperatureRange, '°')}`, `Range ${fmt(day.temperatureRange, '°')}`)}</span>}
                </article>
              )
            })}
          </div>

          <section className="weather-section">
            <h3>🧥 {pick('穿衣建议', 'What to wear')}</h3>
            <ul>{advice.map((item, index) => <li key={index}>{language === 'zh' ? item.zh : item.en}</li>)}</ul>
            <p className="weather-rule-note">{pick('建议由温度、降水、风力和湿度规则生成。', 'Advice is generated by temperature, rain, wind and humidity rules.')}</p>
          </section>

          <section className="weather-section season-section">
            <h3>🌸 {pick('季节性机会', 'Seasonal opportunities')}</h3>
            {weather.seasonality.length ? weather.seasonality.map((item) => (
              <article className="season-card" key={item.id}>
                <div><strong>{language === 'zh' ? item.nameZh ?? item.name : item.name}</strong><span className={`season-timing ${item.timing}`}>{item.timing === 'excellent' ? pick('非常合适', 'Excellent') : item.timing === 'possible' ? pick('可能合适', 'Possible') : pick('可能错过', 'Unlikely')}</span></div>
                <p>{language === 'zh' ? item.bestPeriodZh : item.bestPeriod} · {pick('置信度', 'Confidence')} {Math.round((item.confidence ?? 0) * 100)}%</p>
                {item.source?.sourceUrl && <a href={item.source.sourceUrl} target="_blank" rel="noreferrer">{pick('查看官方来源', 'Official source')} ↗</a>}
              </article>
            )) : <p className="weather-muted">{pick('当前目的地没有已核实的季节性数据。', 'No verified seasonality data is available for this destination yet.')}</p>}
          </section>

          <section className="weather-section packing-section">
            <div className="packing-head"><h3>🧳 {pick('行李清单', 'Packing list')}</h3><span>{checked}/{visiblePacking.length}</span></div>
            {(['clothing', 'weather', 'essentials'] as PackingCategory[]).map((group) => {
              const items = visiblePacking.filter((item) => item.category === group)
              if (!items.length) return null
              return (
                <div className="packing-group" key={group}>
                  <h4>{language === 'zh' ? CATEGORY_LABELS[group].zh : CATEGORY_LABELS[group].en}</h4>
                  {items.map((item) => (
                    <label className={`packing-item${item.checked ? ' checked' : ''}`} key={item.id}>
                      <input type="checkbox" checked={item.checked} onChange={() => updatePacking(packing.map((candidate) => candidate.id === item.id ? { ...candidate, checked: !candidate.checked } : candidate))} />
                      <span>{language === 'zh' ? item.labelZh : item.labelEn}</span>
                      <button type="button" aria-label={pick(`删除${item.labelZh}`, `Delete ${item.labelEn}`)} onClick={(event) => {
                        event.preventDefault()
                        updatePacking(item.origin === 'system'
                          ? packing.map((candidate) => candidate.id === item.id ? { ...candidate, dismissed: true } : candidate)
                          : packing.filter((candidate) => candidate.id !== item.id))
                      }}>×</button>
                    </label>
                  ))}
                </div>
              )
            })}
            <div className="packing-add">
              <input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') addItem() }} placeholder={pick('添加自定义物品', 'Add a custom item')} />
              <select value={category} onChange={(event) => setCategory(event.target.value as PackingCategory)} aria-label={pick('物品分类', 'Item category')}>
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{language === 'zh' ? label.zh : label.en}</option>)}
              </select>
              <button type="button" onClick={addItem}>{pick('添加', 'Add')}</button>
            </div>
          </section>

          <footer className="weather-source">
            {pick('来源', 'Source')}: <a href={weather.source.sourceUrl} target="_blank" rel="noreferrer">{weather.source.sourceName}</a>
            {' · '}{pick('获取于', 'Retrieved')} {new Date(weather.source.retrievedAt ?? weather.generatedAt).toLocaleString(language === 'zh' ? 'zh-CN' : 'en')}
          </footer>
        </>
      ) : !loading && !error ? <div className="weather-status">{pick('等待天气数据…', 'Waiting for weather data…')}</div> : null}
    </div>
  )
}
