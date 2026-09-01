const base = process.env.ARIADNE_BRIDGE_URL ?? 'http://127.0.0.1:8899'
const destination = process.env.ARIADNE_TEST_DESTINATION ?? 'Tokyo'
const pages = await Promise.all([0, 4, 5].map(async (page) => {
  const response = await fetch(`${base}/api/catalog?destination=${encodeURIComponent(destination)}&page=${page}`)
  return { response, catalog: await response.json() }
}))
const { response, catalog } = pages[0]
const eligible = new Set(['attraction', 'activity', 'shopping'])
const places = pages.flatMap((item) => item.catalog.places ?? []).filter((place) => eligible.has(place.category))

let failures = 0
function check(label, condition, detail = '') {
  const ok = Boolean(condition)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures += 1
}

check('live catalog endpoints respond', pages.every((item) => item.response.ok), response.ok ? '' : `HTTP ${response.status}: ${catalog.error ?? 'unknown error'}`)
check('catalog source is Foursquare', pages.every((item) => item.catalog.source === 'foursquare' && item.catalog.live === true))
check('catalog has the requested destination', pages.every((item) => item.catalog.destination === destination))
check('catalog has at least 15 attraction candidates', places.length >= 15, `${places.length} found`)
check('candidate ids are unique', new Set(places.map((place) => place.id)).size === places.length)
check('every candidate has valid coordinates', places.every((place) => Number.isFinite(place.geo?.lat) && Number.isFinite(place.geo?.lng)))
check('every candidate has an estimated duration', places.every((place) => Number.isFinite(place.durationH) && place.durationH > 0))
check('every candidate has tags', places.every((place) => Array.isArray(place.tags) && place.tags.length > 0))
check('no place uses a bundled local media path', places.every((place) => !String(place.image ?? '').startsWith('/media/')))
check('every place has provider provenance', places.every((place) => place.providerId && place.verification?.sourceUrl?.includes('foursquare.com')))
check('catalog covers multiple extensible categories', new Set(places.map((place) => place.category)).size >= 3)

if (failures > 0) {
  console.error(`\n${failures} Phase 1 data assertion(s) failed.`)
  process.exit(1)
}

console.log(`\nPhase 1 live data is ready: ${places.length} Foursquare candidates for ${catalog.destination}.`)
