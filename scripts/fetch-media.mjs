/**
 * Fetch real photos for every catalog place.
 * Strategy: Wikimedia Commons search (high-res, stable) → Openverse fallback.
 * Downloads a ~1280px derivative into app/public/media/places/<id>.jpg and
 * writes a manifest with attribution info.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const catalogPath = join(root, 'server/data/catalog.json')
const outDir = join(root, 'app/public/media/places')
mkdirSync(outDir, { recursive: true })

const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'))
const UA = 'AriadneDemo/1.0 (travel demo; contact: local dev)'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** fetch with retry on 429 (exponential backoff). */
async function fetchRetry(url, tries = 4) {
  let lastErr
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(25000) })
      if (res.status === 429) {
        await sleep(4000 * (i + 1))
        continue
      }
      if (!res.ok) throw new Error(`http ${res.status}`)
      return res
    } catch (e) {
      lastErr = e
      await sleep(2000 * (i + 1))
    }
  }
  throw lastErr ?? new Error('fetch failed after retries')
}

async function commonsSearch(query) {
  const url =
    'https://commons.wikimedia.org/w/api.php?action=query&generator=search' +
    `&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=8` +
    '&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata&iiurlwidth=1280&format=json'
  const res = await fetchRetry(url)
  const data = await res.json()
  const pages = Object.values(data.query?.pages ?? {})
  return pages
    .map((p) => p.imageinfo?.[0] && {
      title: p.title,
      thumb: p.imageinfo[0].thumburl?.split('?')[0],
      width: p.imageinfo[0].width,
      height: p.imageinfo[0].height,
      mime: p.imageinfo[0].mime,
      artist: p.imageinfo[0].extmetadata?.Artist?.value?.replace(/<[^>]+>/g, '') ?? '',
      license: p.imageinfo[0].extmetadata?.LicenseShortName?.value ?? '',
    })
    .filter(Boolean)
    .filter((i) => i.mime === 'image/jpeg' && i.thumb && i.width >= 1200 && i.width >= i.height)
    .sort((a, b) => b.width - a.width)
}

async function openverseSearch(query) {
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&per_page=8`
  const res = await fetchRetry(url)
  const data = await res.json()
  return (data.results ?? [])
    .map((r) => ({ title: r.title, thumb: r.url, width: r.width ?? 0, height: r.height ?? 0, artist: r.creator ?? '', license: r.license ?? '' }))
    .filter((r) => r.thumb && /\.(jpe?g|png)/i.test(r.thumb) && (r.width ?? 2000) >= 900)
}

async function download(url, dest) {
  const res = await fetchRetry(url)
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(dest, buf)
  return buf.length
}

/** Generic thematic fallbacks per place id (real photos, venue-adjacent). */
const FALLBACK_TERMS = {
  'att-handara-gate': ['bali temple gate', 'candi bentar bali'],
  'food-sisterfields': ['bali cafe brunch', 'smoothie bowl bali'],
  'food-locavore': ['fine dining tasting menu plating', 'gourmet dish restaurant'],
  'food-warung-mangku': ['nasi campur', 'indonesian food rice plate'],
  'food-ibu-oka': ['babi guling', 'suckling pig bali', 'indonesian roast pork'],
  'stay-hanging-gardens': ['bali infinity pool jungle resort', 'ubud jungle pool villa'],
  'stay-alila-uluwatu': ['bali cliff pool ocean villa', 'uluwatu infinity pool'],
  'stay-capella': ['glamping tent jungle luxury', 'bali jungle tent pool'],
  'other-sundays': ['bali beach club white sand', 'bali private beach turquoise'],
  'other-finns': ['bali beach club pool party sunset', 'canggu beach sunset'],
  'other-batu-bolong': ['canggu surf bali', 'bali surfing longboard'],
  'exp-kecak-uluwatu': ['kecak dance bali', 'balinese fire dance'],
  'exp-kelingking': ['nusa penida', 'kelingking'],
}

const manifest = {}
let ok = 0
const failures = []

for (const place of catalog.places) {
  const dest = join(outDir, `${place.id}.jpg`)
  if (existsSync(dest) && statSync(dest).size > 30000) {
    ok++
    continue
  }
  let picked = null
  let source = ''
  const terms = [place.imageSearch, ...(FALLBACK_TERMS[place.id] ?? [])]
  for (const term of terms) {
    if (picked) break
    try {
      const cands = await commonsSearch(term)
      if (cands.length) { picked = cands[0]; source = 'commons' }
    } catch (e) {
      console.log(`[${place.id}] commons error: ${e.message}`)
    }
    await sleep(1500)
    if (picked) break
    try {
      const cands = await openverseSearch(term)
      if (cands.length) { picked = cands[0]; source = 'openverse' }
    } catch (e) {
      console.log(`[${place.id}] openverse error: ${e.message}`)
    }
    await sleep(2500)
  }
  if (!picked) {
    failures.push(place.id)
    console.log(`[${place.id}] NO CANDIDATE for "${place.imageSearch}"`)
    continue
  }
  try {
    const bytes = await download(picked.thumb, dest)
    if (bytes < 15000) throw new Error(`too small (${bytes}b)`)
    manifest[place.id] = { source, title: picked.title, artist: picked.artist, license: picked.license, bytes }
    ok++
    console.log(`[${place.id}] ok ${(bytes / 1024).toFixed(0)}KB ${source} ${picked.title?.slice(0, 60)}`)
  } catch (e) {
    failures.push(place.id)
    console.log(`[${place.id}] download failed: ${e.message}`)
  }
  await sleep(400)
}

writeFileSync(join(root, 'server/data/media-manifest.json'), JSON.stringify(manifest, null, 2))
console.log(`\nDONE ok=${ok} failed=${failures.length}`)
if (failures.length) console.log('failures:', failures.join(', '))
