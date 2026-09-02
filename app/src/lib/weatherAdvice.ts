import type { PackingItem, TripWeather, WeatherDay } from '../types'

type LocalizedText = { zh: string; en: string }

const PACKING: Record<string, Omit<PackingItem, 'checked'>> = {
  tops: { id: 'system-tops', labelZh: '日常上衣', labelEn: 'Everyday tops', category: 'clothing', origin: 'system' },
  bottoms: { id: 'system-bottoms', labelZh: '裤装或裙装', labelEn: 'Bottoms', category: 'clothing', origin: 'system' },
  underwear: { id: 'system-underwear', labelZh: '内衣与袜子', labelEn: 'Underwear and socks', category: 'clothing', origin: 'system' },
  shoes: { id: 'system-shoes', labelZh: '舒适步行鞋', labelEn: 'Comfortable walking shoes', category: 'clothing', origin: 'system' },
  lightLayer: { id: 'system-light-layer', labelZh: '薄外套或开衫', labelEn: 'Light jacket or cardigan', category: 'clothing', origin: 'system' },
  warmLayer: { id: 'system-warm-layer', labelZh: '保暖外套与叠穿衣物', labelEn: 'Warm coat and layers', category: 'clothing', origin: 'system' },
  coldGear: { id: 'system-cold-gear', labelZh: '围巾、手套与保暖内层', labelEn: 'Scarf, gloves and thermals', category: 'clothing', origin: 'system' },
  umbrella: { id: 'system-umbrella', labelZh: '折叠伞或防水外套', labelEn: 'Umbrella or waterproof jacket', category: 'weather', origin: 'system' },
  waterproofShoes: { id: 'system-waterproof-shoes', labelZh: '防水防滑鞋', labelEn: 'Waterproof non-slip shoes', category: 'weather', origin: 'system' },
  windbreaker: { id: 'system-windbreaker', labelZh: '防风外层', labelEn: 'Windproof outer layer', category: 'weather', origin: 'system' },
  sun: { id: 'system-sun', labelZh: '防晒霜、帽子与太阳镜', labelEn: 'Sunscreen, hat and sunglasses', category: 'weather', origin: 'system' },
  passport: { id: 'system-passport', labelZh: '证件与签证资料', labelEn: 'ID and visa documents', category: 'essentials', origin: 'system' },
  charger: { id: 'system-charger', labelZh: '充电器、转换插头与充电宝', labelEn: 'Chargers, adapter and power bank', category: 'essentials', origin: 'system' },
  medicine: { id: 'system-medicine', labelZh: '常用药品', labelEn: 'Regular medication', category: 'essentials', origin: 'system' },
  bottle: { id: 'system-bottle', labelZh: '随身水杯', labelEn: 'Reusable water bottle', category: 'essentials', origin: 'system' },
}

function finite(values: Array<number | undefined>) {
  return values.filter((value): value is number => Number.isFinite(value))
}

function minimum(values: Array<number | undefined>) {
  const usable = finite(values)
  return usable.length ? Math.min(...usable) : undefined
}

function maximum(values: Array<number | undefined>) {
  const usable = finite(values)
  return usable.length ? Math.max(...usable) : undefined
}

export function weatherCodePresentation(code?: number): LocalizedText & { icon: string } {
  if (code === 0) return { icon: '☀️', zh: '晴朗', en: 'Clear' }
  if (code === 1 || code === 2) return { icon: '🌤️', zh: '少云', en: 'Partly cloudy' }
  if (code === 3) return { icon: '☁️', zh: '阴天', en: 'Overcast' }
  if (code === 45 || code === 48) return { icon: '🌫️', zh: '有雾', en: 'Fog' }
  if (code === 51 || code === 53 || code === 55 || code === 56 || code === 57) return { icon: '🌦️', zh: '毛毛雨', en: 'Drizzle' }
  if (code === 61 || code === 63 || code === 65 || code === 66 || code === 67 || code === 80 || code === 81 || code === 82) return { icon: '🌧️', zh: '有雨', en: 'Rain' }
  if (code === 71 || code === 73 || code === 75 || code === 77 || code === 85 || code === 86) return { icon: '🌨️', zh: '有雪', en: 'Snow' }
  if (code === 95 || code === 96 || code === 99) return { icon: '⛈️', zh: '雷暴', en: 'Thunderstorm' }
  return { icon: '🌡️', zh: '天气变化', en: 'Variable weather' }
}

export function clothingAdvice(weather: TripWeather): LocalizedText[] {
  const lows = weather.days.map((day) => day.feelsLikeLow ?? day.temperatureLow)
  const highs = weather.days.map((day) => day.feelsLikeHigh ?? day.temperatureHigh)
  const low = minimum(lows)
  const high = maximum(highs)
  const result: LocalizedText[] = []

  if (low !== undefined && low < 5) result.push({ zh: '低温时穿保暖大衣和保暖内层，并带围巾与手套。', en: 'Wear a warm coat and thermal layers; pack a scarf and gloves.' })
  else if (low !== undefined && low < 12) result.push({ zh: '建议毛衣叠穿保暖外套，早晚注意保暖。', en: 'Layer a sweater with a warm jacket, especially morning and evening.' })
  else if (low !== undefined && low < 20) result.push({ zh: '薄外套或开衫适合温差变化。', en: 'A light jacket or cardigan will cover temperature changes.' })
  else if (high !== undefined && high >= 28) result.push({ zh: '以透气、速干的夏季衣物为主。', en: 'Choose breathable, quick-drying summer clothing.' })
  else result.push({ zh: '轻便日常衣物即可，建议保留一层可增减衣物。', en: 'Light everyday clothing is suitable; keep one removable layer.' })

  if (maximum(weather.days.map((day) => day.temperatureRange))! >= 10) result.push({ zh: '昼夜温差较大，采用可增减的叠穿方式。', en: 'The day-to-night range is large, so dress in removable layers.' })
  if (maximum(weather.days.map((day) => day.precipitationProbability))! >= 50 || maximum(weather.days.map((day) => day.precipitationAmount))! >= 5) result.push({ zh: '有明显降雨可能，准备防水外层和防滑鞋。', en: 'Meaningful rain is possible; bring a waterproof layer and non-slip shoes.' })
  if (maximum(weather.days.map((day) => day.windSpeed))! >= 30) result.push({ zh: '风力偏强，外层应具备防风性。', en: 'Winds may be strong; use a windproof outer layer.' })
  if ((maximum(weather.days.map((day) => day.humidity)) ?? 0) >= 75 && (high ?? 0) >= 24) result.push({ zh: '闷热潮湿时优先选择吸湿速干面料。', en: 'Prioritize moisture-wicking fabrics in warm, humid conditions.' })
  return result
}

export function suggestedPacking(weather: TripWeather): PackingItem[] {
  const keys = new Set(['tops', 'bottoms', 'underwear', 'shoes', 'passport', 'charger', 'medicine', 'bottle'])
  const low = minimum(weather.days.map((day) => day.feelsLikeLow ?? day.temperatureLow))
  const high = maximum(weather.days.map((day) => day.feelsLikeHigh ?? day.temperatureHigh))
  if (low !== undefined && low < 12) keys.add('warmLayer')
  else keys.add('lightLayer')
  if (low !== undefined && low < 5) keys.add('coldGear')
  if ((maximum(weather.days.map((day) => day.precipitationProbability)) ?? 0) >= 40 || (maximum(weather.days.map((day) => day.precipitationAmount)) ?? 0) >= 4) {
    keys.add('umbrella')
    keys.add('waterproofShoes')
  }
  if ((maximum(weather.days.map((day) => day.snowfallAmount)) ?? 0) > 0) keys.add('waterproofShoes')
  if ((maximum(weather.days.map((day) => day.windSpeed)) ?? 0) >= 30) keys.add('windbreaker')
  if ((maximum(weather.days.map((day) => day.uvIndex)) ?? 0) >= 5 || (high ?? 0) >= 27) keys.add('sun')
  return [...keys].map((key) => ({ ...PACKING[key], checked: false }))
}

export function mergePacking(existing: PackingItem[], suggested: PackingItem[]) {
  const existingById = new Map(existing.map((item) => [item.id, item]))
  const system = suggested.map((item) => ({
    ...item,
    checked: existingById.get(item.id)?.checked ?? false,
    dismissed: existingById.get(item.id)?.dismissed ?? false,
  }))
  return [...system, ...existing.filter((item) => item.origin === 'user')]
}

export function weatherImpact(day: WeatherDay): LocalizedText | null {
  const high = day.feelsLikeHigh ?? day.temperatureHigh
  if ((day.snowfallAmount ?? 0) > 0) return { zh: '可能降雪：建议增加室内备选并预留交通时间。', en: 'Snow is possible: add an indoor fallback and allow extra travel time.' }
  if ((day.precipitationProbability ?? 0) >= 60 || (day.precipitationAmount ?? 0) >= 8) return { zh: '降雨风险较高：建议准备室内备选；当前行程未自动调整。', en: 'Rain risk is high: consider an indoor fallback; your itinerary was not changed.' }
  if ((day.windSpeed ?? 0) >= 35) return { zh: '风力可能较强：建议避开暴露的高处或水边活动。', en: 'Strong winds are possible: consider avoiding exposed viewpoints or waterfronts.' }
  if ((high ?? 0) >= 32) return { zh: '体感炎热：建议把户外活动放在早晚，并增加补水休息。', en: 'It may feel hot: consider outdoor activities early or late and add hydration breaks.' }
  if ((day.temperatureRange ?? 0) >= 10) return { zh: '温差较大：当天适合叠穿，晚间活动注意保暖。', en: 'The temperature range is large: layer clothing and prepare for a cooler evening.' }
  return null
}
