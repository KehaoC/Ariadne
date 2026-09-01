import type { Document, Node, PlaceNode } from '../canvas/document'
import type { TravelPlan } from '../types'
import { localizedDescription } from './catalogTranslations'

type Place = Extract<Node, { type: 'place' }>

const EARTH_RADIUS_KM = 6371

export function haversineKm(a: PlaceNode['place']['geo'], b: PlaceNode['place']['geo']) {
  const toRad = (value: number) => (value * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h))
}

export function tripDayCount(startDate?: string, endDate?: string) {
  if (!startDate || !endDate) return 3
  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 3
  return Math.min(14, Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1))
}

export function matchesAttractionFilters(place: Place, filters: string[]) {
  if (filters.length === 0) return true
  const categoryFilters = filters.filter((f) => f.startsWith('category:')).map((f) => f.slice(9))
  const tagFilters = filters.filter((f) => f.startsWith('tag:')).map((f) => f.slice(4))
  const categoryMatch = categoryFilters.length === 0 || categoryFilters.includes(place.place.category)
  const tags = new Set((place.place.tags ?? []).map((tag) => tag.toLowerCase()))
  // Selected tags are cumulative: a place must contain every selected tag.
  // Category chips remain alternatives (for example, attraction OR activity).
  const tagMatch = tagFilters.length === 0 || tagFilters.every((tag) => tags.has(tag.toLowerCase()))
  return categoryMatch && tagMatch
}

function formatPlanDate(seedDate: string | undefined, offset: number) {
  if (!seedDate) return `Day ${offset + 1}`
  const parsed = new Date(`${seedDate}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return `Day ${offset + 1}`
  parsed.setDate(parsed.getDate() + offset)
  return parsed.toISOString().slice(0, 10)
}

function centerOf(group: Place[]) {
  return {
    lat: group.reduce((sum, p) => sum + p.place.geo.lat, 0) / group.length,
    lng: group.reduce((sum, p) => sum + p.place.geo.lng, 0) / group.length,
  }
}

/** Explainable, dependency-free proximity grouping with a small load-balancing penalty. */
function clusterPlaces(places: Place[], requestedDays: number) {
  const clusterCount = Math.min(requestedDays, places.length)
  const seeds: Place[] = [places[0]]

  while (seeds.length < clusterCount) {
    const next = places
      .filter((place) => !seeds.includes(place))
      .map((place) => ({
        place,
        distance: Math.min(...seeds.map((seed) => haversineKm(place.place.geo, seed.place.geo))),
      }))
      .sort((a, b) => b.distance - a.distance)[0]?.place
    if (!next) break
    seeds.push(next)
  }

  const groups = seeds.map((seed) => [seed])
  for (const place of places) {
    if (seeds.includes(place)) continue
    const target = groups
      .map((group, index) => ({
        index,
        score: haversineKm(place.place.geo, centerOf(group)) + group.length * 1.5,
      }))
      .sort((a, b) => a.score - b.score)[0]
    groups[target.index].push(place)
  }

  return groups.sort((a, b) => centerOf(a).lng - centerOf(b).lng)
}

function formatTime(hour: number) {
  const minutes = Math.round(hour * 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function dominantArea(group: Place[]) {
  const counts = new Map<string, number>()
  for (const place of group) {
    const area = place.place.area
    if (area) counts.set(area, (counts.get(area) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
}

export function buildAttractionPlan(doc: Document, language: 'zh' | 'en' = 'zh'): TravelPlan | null {
  const pick = (zh: string, en: string) => language === 'zh' ? zh : en
  const destination = doc.meta.destination || pick('目的地', 'Destination')
  const places = doc.nodes
    .filter((n): n is Place => n.type === 'place')
    .filter((n) => ['attraction', 'activity', 'shopping'].includes(n.place.category))
    .filter((n) => n.place.intent === 'must' || n.place.intent === 'maybe')
    .sort((a, b) => {
      const weight = (p: Place) => (p.place.intent === 'must' ? 2 : 1)
      return weight(b) - weight(a)
    })

  if (places.length === 0) return null

  const availableDays = tripDayCount(doc.meta.startDate, doc.meta.endDate)
  const groups = clusterPlaces(places, availableDays)
  const days = groups.map((group, index) => {
    let cursor = 9
    const area = dominantArea(group)
    const mustCount = group.filter((p) => p.place.intent === 'must').length
    const activities = group.map((p) => {
      const time = formatTime(cursor)
      cursor += Math.max(1, p.place.durationH ?? 2) + 0.75
      return {
        time,
        title: language === 'zh' ? p.place.nameZh ?? p.place.name : p.place.name,
        description: localizedDescription(p.id, p.place.description, p.place.descriptionZh, language)
          || pick('暂无可靠的详细介绍。', 'No reliable description is available.'),
        location: p.place.address || p.place.area || destination,
        cost: p.place.price?.amount
          ? pick(`约 ${Math.round(p.place.price.amount / 1000)}k ${p.place.price.currency ?? 'IDR'}`, `Approx. ${Math.round(p.place.price.amount / 1000)}k ${p.place.price.currency ?? 'IDR'}`)
          : p.place.price?.level || pick('价格待核实', 'Price unverified'),
        category: p.place.category,
      }
    })

    return {
      day: index + 1,
      date: formatPlanDate(doc.meta.startDate, index),
      title: area ? pick(`${area} 邻近景点`, `${area} nearby places`) : pick(`${destination} 景点组合`, `${destination} attraction group`),
      notes: pick(
        `按地理距离分组；包含 ${mustCount} 个必去和 ${group.length - mustCount} 个感兴趣地点。时间为建议值，请以官方营业信息为准。`,
        `Grouped by geographic proximity with ${mustCount} must-go and ${group.length - mustCount} interested places. Times are suggestions; verify official opening information.`,
      ),
      activities,
    }
  })

  return {
    title: pick(`${destination} 景点建议行程`, `${destination} suggested attraction plan`),
    destination,
    startDate: doc.meta.startDate || '',
    endDate: doc.meta.endDate || '',
    summary: pick(
      `根据 ${places.length} 个已选择地点和 ${availableDays} 天行程进行地理聚类，生成 ${days.length} 个紧凑游览分组。必去地点优先，感兴趣地点用于自然补充。`,
      `Grouped ${places.length} selected places across a ${availableDays}-day trip into ${days.length} compact geographic groups. Must-go places take priority and interested places fill natural gaps.`,
    ),
    days,
  }
}
