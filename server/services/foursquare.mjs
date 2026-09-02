const API_ROOT = 'https://places-api.foursquare.com'
const API_VERSION = '2025-06-17'
const CACHE_TTL_MS = 15 * 60 * 1000
const SEARCH_PAGES = [
  ['attractions'],
  ['museum', 'landmark'],
  ['park garden', 'temple shrine'],
  ['observation deck', 'historic site'],
  ['shopping market', 'entertainment'],
  ['local experience', 'tour'],
]

import { enrichPlacesWithWikipedia } from './wikipedia.mjs'

const cache = new Map()

function categoryOf(categories = []) {
  const value = categories.map((category) => category.name ?? category.short_name ?? '').join(' ').toLowerCase()
  if (/market|shop|store|mall/.test(value)) return 'shopping'
  if (/tour|adventure|rafting|surf|dance|entertainment|recreation|spa/.test(value)) return 'activity'
  return 'attraction'
}

function isTravelCandidate(place) {
  const value = `${place.name ?? ''} ${(place.categories ?? []).map((category) => category.name ?? category.short_name ?? '').join(' ')}`.toLowerCase()
  return !/airport|airfield|railway station|train station|metro station|subway station|bus station|bus stop|platform|transportation service|convention hall|museum shop|museum store/.test(value)
}

function normalizePlace(place) {
  const providerTags = (place.categories ?? [])
    .map((category) => category.short_name ?? category.name)
    .filter(Boolean)
    .map((tag) => String(tag).toLowerCase())
  return {
    id: `fsq-${place.fsq_place_id}`,
    providerId: place.fsq_place_id,
    name: place.name,
    category: categoryOf(place.categories),
    area: place.location?.locality ?? place.location?.region,
    geo: { lat: place.latitude, lng: place.longitude },
    address: place.location?.formatted_address ?? place.location?.address,
    durationH: 2,
    tags: [...new Set(providerTags)],
    officialWebsite: place.website,
    verification: {
      // A live third-party listing is useful provenance, but it is not the
      // attraction's own official source. Never overstate that distinction.
      verified: false,
      sourceUrl: `https://foursquare.com/places/${place.fsq_place_id}`,
      checkedAt: new Date().toISOString(),
    },
  }
}

async function searchFoursquare({ apiKey, destination, query }) {
  const params = new URLSearchParams({
    near: destination,
    query,
    limit: '30',
    sort: 'POPULARITY',
  })
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  let response
  try {
    response = await fetch(`${API_ROOT}/places/search?${params}`, {
      headers: {
        authorization: `Bearer ${apiKey}`,
        'x-places-api-version': API_VERSION,
      },
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timeout)
  }
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`Foursquare ${response.status}: ${body.slice(0, 180)}`)
  }
  return response.json()
}

export async function getFoursquareCatalog({ apiKey, destination, page = 0 }) {
  if (!apiKey) throw new Error('FOURSQUARE_API_KEY is not configured')
  const requestedDestination = destination?.trim()
  if (!requestedDestination) throw new Error('destination is required')
  const key = requestedDestination.toLowerCase()
  const requestedPage = Math.max(0, Math.min(SEARCH_PAGES.length - 1, Number(page) || 0))
  let entry = cache.get(key)
  if (!entry || Date.now() - entry.savedAt >= CACHE_TTL_MS) {
    entry = { savedAt: Date.now(), pages: [], seen: new Set(), center: undefined }
    cache.set(key, entry)
  }
  if (entry.pages[requestedPage]) return entry.pages[requestedPage]

  const payloads = await Promise.all(SEARCH_PAGES[requestedPage].map((query) => searchFoursquare({
    apiKey,
    destination: requestedDestination,
    query,
  })))
  const payload = payloads[0]
  const rawPlaces = payloads.flatMap((item) => Array.isArray(item?.results) ? item.results : [])
  const normalized = rawPlaces
    .filter((place) => place?.fsq_place_id && Number.isFinite(place.latitude) && Number.isFinite(place.longitude) && isTravelCandidate(place))
    .map(normalizePlace)
  const unique = normalized.filter((place) => {
    if (entry.seen.has(place.providerId)) return false
    entry.seen.add(place.providerId)
    return true
  })
  const places = await enrichPlacesWithWikipedia(unique, requestedDestination)
  if (places.length === 0 && requestedPage === 0) throw new Error('Foursquare returned no usable places')

  const center = payload?.context?.geo_bounds?.circle?.center
  if (center) entry.center = { lat: center.latitude, lng: center.longitude }
  const value = {
    destination: requestedDestination,
    center: entry.center,
    places,
    source: 'foursquare',
    live: true,
    page: requestedPage,
    hasMore: requestedPage < SEARCH_PAGES.length - 1,
    fetchedAt: new Date().toISOString(),
  }
  entry.pages[requestedPage] = value
  return value
}
