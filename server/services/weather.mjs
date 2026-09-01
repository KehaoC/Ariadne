const CACHE_TTL_FORECAST = 30 * 60 * 1000
const CACHE_TTL_CLIMATE = 24 * 60 * 60 * 1000
const cache = new Map()

const FORECAST_DAILY = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'precipitation_probability_max',
  'precipitation_sum',
  'snowfall_sum',
  'wind_speed_10m_max',
  'uv_index_max',
  'sunrise',
  'sunset',
]

const HISTORICAL_DAILY = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'precipitation_sum',
  'snowfall_sum',
  'wind_speed_10m_max',
]

const TOKYO_SEASONALITY = [
  {
    id: 'tokyo-cherry-blossom',
    type: 'cherry_blossom',
    name: 'Tokyo cherry blossoms',
    nameZh: '东京樱花季',
    start: '03-20',
    peakStart: '03-25',
    peakEnd: '04-05',
    end: '04-10',
    period: 'Late March to early April',
    periodZh: '3 月下旬至 4 月上旬',
    confidence: 0.82,
    sourceUrl: 'https://www.gotokyo.org/en/story/guide/hanami-guide/index.html',
  },
  {
    id: 'tokyo-autumn-foliage',
    type: 'autumn_foliage',
    name: 'Tokyo autumn foliage',
    nameZh: '东京红叶季',
    start: '11-01',
    peakStart: '11-15',
    peakEnd: '12-05',
    end: '12-10',
    period: 'Mid-November to early December',
    periodZh: '11 月中旬至 12 月上旬',
    confidence: 0.84,
    sourceUrl: 'https://www.gotokyo.org/en/story/guide/autumn-leaves-forecast/index.html',
  },
]

function isoDate(date) {
  return date.toISOString().slice(0, 10)
}

function parseDate(value) {
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

function dateRange(startDate, endDate) {
  const start = parseDate(startDate)
  const end = parseDate(endDate)
  if (!start || !end || end < start) throw new Error('A valid date range is required')
  const count = Math.round((end - start) / 86_400_000) + 1
  if (count > 31) throw new Error('Weather view supports trips up to 31 days')
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start)
    date.setUTCDate(date.getUTCDate() + index)
    return isoDate(date)
  })
}

async function fetchJson(url, timeoutMs = 12_000) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) {
      const body = await response.text()
      throw new Error(`weather provider ${response.status}: ${body.slice(0, 160)}`)
    }
    return await response.json()
  } finally {
    clearTimeout(timeout)
  }
}

async function geocode(destination) {
  const params = new URLSearchParams({ name: destination, count: '1', language: 'en', format: 'json' })
  const url = `https://geocoding-api.open-meteo.com/v1/search?${params}`
  const payload = await fetchJson(url)
  const place = payload?.results?.[0]
  if (!place || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) {
    throw new Error(`Could not geocode destination: ${destination}`)
  }
  return {
    name: place.name,
    country: place.country,
    admin1: place.admin1,
    latitude: place.latitude,
    longitude: place.longitude,
    timezone: place.timezone ?? 'auto',
    sourceUrl: url,
  }
}

function humidityByDay(hourly = {}) {
  const sums = new Map()
  const counts = new Map()
  const times = Array.isArray(hourly.time) ? hourly.time : []
  const values = Array.isArray(hourly.relative_humidity_2m) ? hourly.relative_humidity_2m : []
  times.forEach((time, index) => {
    const value = values[index]
    if (!Number.isFinite(value)) return
    const day = String(time).slice(0, 10)
    sums.set(day, (sums.get(day) ?? 0) + value)
    counts.set(day, (counts.get(day) ?? 0) + 1)
  })
  return new Map([...sums].map(([day, sum]) => [day, Math.round(sum / counts.get(day))]))
}

function dailyRows(payload, mode) {
  const daily = payload?.daily ?? {}
  const humidity = humidityByDay(payload?.hourly)
  return (daily.time ?? []).map((date, index) => ({
    date,
    weatherCode: daily.weather_code?.[index],
    temperatureHigh: daily.temperature_2m_max?.[index],
    temperatureLow: daily.temperature_2m_min?.[index],
    feelsLikeHigh: daily.apparent_temperature_max?.[index],
    feelsLikeLow: daily.apparent_temperature_min?.[index],
    precipitationProbability: daily.precipitation_probability_max?.[index],
    precipitationAmount: daily.precipitation_sum?.[index],
    snowfallAmount: daily.snowfall_sum?.[index],
    humidity: humidity.get(date),
    windSpeed: daily.wind_speed_10m_max?.[index],
    uvIndex: daily.uv_index_max?.[index],
    sunrise: daily.sunrise?.[index],
    sunset: daily.sunset?.[index],
    temperatureRange: Number.isFinite(daily.temperature_2m_max?.[index]) && Number.isFinite(daily.temperature_2m_min?.[index])
      ? Math.round((daily.temperature_2m_max[index] - daily.temperature_2m_min[index]) * 10) / 10
      : undefined,
    dataType: mode,
  }))
}

async function forecast(location, startDate, endDate) {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    start_date: startDate,
    end_date: endDate,
    timezone: location.timezone,
    daily: FORECAST_DAILY.join(','),
    hourly: 'relative_humidity_2m',
  })
  const url = `https://api.open-meteo.com/v1/forecast?${params}`
  const payload = await fetchJson(url)
  return { days: dailyRows(payload, 'forecast'), sourceUrl: url }
}

function average(values) {
  const usable = values.filter(Number.isFinite)
  if (usable.length === 0) return undefined
  return Math.round((usable.reduce((sum, value) => sum + value, 0) / usable.length) * 10) / 10
}

function mostCommon(values) {
  const counts = new Map()
  for (const value of values.filter(Number.isFinite)) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]
}

async function historicalClimate(location, tripDates) {
  const tripStart = parseDate(tripDates[0])
  const currentYear = new Date().getUTCFullYear()
  const latestHistoricalYear = currentYear - 1
  const years = Array.from({ length: 5 }, (_, index) => latestHistoricalYear - 4 + index)
  const samples = await Promise.all(years.map(async (year) => {
    const start = new Date(Date.UTC(year, tripStart.getUTCMonth(), tripStart.getUTCDate()))
    const end = new Date(start)
    end.setUTCDate(end.getUTCDate() + tripDates.length - 1)
    const params = new URLSearchParams({
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      start_date: isoDate(start),
      end_date: isoDate(end),
      timezone: location.timezone,
      daily: HISTORICAL_DAILY.join(','),
      hourly: 'relative_humidity_2m',
    })
    const url = `https://archive-api.open-meteo.com/v1/archive?${params}`
    const payload = await fetchJson(url)
    return { rows: dailyRows(payload, 'historical_climate'), url }
  }))
  const days = tripDates.map((date, index) => {
    const rows = samples.map((sample) => sample.rows[index]).filter(Boolean)
    const high = average(rows.map((row) => row.temperatureHigh))
    const low = average(rows.map((row) => row.temperatureLow))
    return {
      date,
      weatherCode: mostCommon(rows.map((row) => row.weatherCode)),
      temperatureHigh: high,
      temperatureLow: low,
      feelsLikeHigh: average(rows.map((row) => row.feelsLikeHigh)),
      feelsLikeLow: average(rows.map((row) => row.feelsLikeLow)),
      precipitationAmount: average(rows.map((row) => row.precipitationAmount)),
      snowfallAmount: average(rows.map((row) => row.snowfallAmount)),
      humidity: average(rows.map((row) => row.humidity)),
      windSpeed: average(rows.map((row) => row.windSpeed)),
      temperatureRange: Number.isFinite(high) && Number.isFinite(low) ? Math.round((high - low) * 10) / 10 : undefined,
      dataType: 'historical_climate',
      sampleYears: years,
    }
  })
  return { days, sourceUrl: samples[0]?.url, sampleYears: years }
}

function seasonalDate(year, monthDay) {
  return new Date(`${year}-${monthDay}T00:00:00Z`)
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd
}

function seasonalityFor(destination, startDate, endDate, retrievedAt) {
  if (!/(tokyo|东京|東京)/i.test(destination)) return []
  const tripStart = parseDate(startDate)
  const tripEnd = parseDate(endDate)
  return TOKYO_SEASONALITY.map((item) => {
    const year = tripStart.getUTCFullYear()
    const windowStart = seasonalDate(year, item.start)
    let windowEnd = seasonalDate(year, item.end)
    let peakStart = seasonalDate(year, item.peakStart)
    let peakEnd = seasonalDate(year, item.peakEnd)
    if (windowEnd < windowStart) windowEnd = seasonalDate(year + 1, item.end)
    if (peakStart < windowStart) peakStart = seasonalDate(year + 1, item.peakStart)
    if (peakEnd < peakStart) peakEnd = seasonalDate(year + 1, item.peakEnd)
    const timing = overlaps(tripStart, tripEnd, peakStart, peakEnd)
      ? 'excellent'
      : overlaps(tripStart, tripEnd, windowStart, windowEnd) ? 'possible' : 'unlikely'
    return {
      id: item.id,
      type: item.type,
      name: item.name,
      nameZh: item.nameZh,
      startDate: `${year}-${item.start}`,
      peakStart: `${year}-${item.peakStart}`,
      peakEnd: `${year}-${item.peakEnd}`,
      endDate: `${year}-${item.end}`,
      bestPeriod: item.period,
      bestPeriodZh: item.periodZh,
      timing,
      confidence: item.confidence,
      source: {
        sourceType: 'official',
        sourceName: 'GO TOKYO',
        sourceUrl: item.sourceUrl,
        retrievedAt,
        lastChecked: retrievedAt,
        verified: true,
        confidence: item.confidence,
      },
    }
  })
}

export async function getTripWeather({ destination, startDate, endDate }) {
  const dates = dateRange(startDate, endDate)
  const key = `${destination.toLowerCase()}|${startDate}|${endDate}`
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  const forecastEnd = new Date(today)
  forecastEnd.setUTCDate(forecastEnd.getUTCDate() + 15)
  const tripStart = parseDate(startDate)
  const tripEnd = parseDate(endDate)
  const isForecast = tripStart >= today && tripEnd <= forecastEnd
  const ttl = isForecast ? CACHE_TTL_FORECAST : CACHE_TTL_CLIMATE
  const cached = cache.get(key)
  if (cached && Date.now() - cached.savedAt < ttl) return cached.value

  const location = await geocode(destination)
  const retrievedAt = new Date().toISOString()
  const weather = isForecast
    ? await forecast(location, startDate, endDate)
    : await historicalClimate(location, dates)
  const mode = isForecast ? 'forecast' : 'historical_climate'
  const value = {
    destination,
    location,
    startDate,
    endDate,
    mode,
    generatedAt: retrievedAt,
    days: weather.days,
    seasonality: seasonalityFor(destination, startDate, endDate, retrievedAt),
    source: {
      sourceType: 'weather',
      sourceName: isForecast ? 'Open-Meteo Forecast API' : 'Open-Meteo ERA5 Historical Weather API',
      sourceUrl: weather.sourceUrl,
      retrievedAt,
      lastChecked: retrievedAt,
      verified: true,
      confidence: isForecast ? 0.9 : 0.72,
    },
    methodology: isForecast
      ? 'Live model forecast within the supported 16-day horizon.'
      : `Seasonal estimate calculated from the same dates in ${weather.sampleYears?.join(', ')}. It is not a forecast.`,
  }
  cache.set(key, { savedAt: Date.now(), value })
  return value
}
