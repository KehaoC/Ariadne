const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const cache = new Map()

function baseName(name) {
  return name.replace(/\s*[\(（][^)）]*[\)）]/gu, '').replace(/\s+/g, ' ').trim()
}

function localAlias(name) {
  const aliases = [...name.matchAll(/[\(（]([^()（）]+)[\)）]/gu)].map((match) => match[1].trim())
  return aliases.find((alias) => /[^\x00-\x7f]/u.test(alias))
}

function trimExtract(value, max = 260) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  return `${text.slice(0, max).replace(/[，,；;：:\s]+$/u, '')}…`
}

async function getJson(url, timeoutMs = 4500) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': 'AriadneTravelDemo/0.1 (local development)' },
      signal: controller.signal,
    })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function searchArticle(language, name, destination) {
  const searchName = baseName(name)
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    generator: 'search',
    gsrsearch: `"${searchName}" ${destination}`,
    gsrnamespace: '0',
    gsrlimit: '1',
    prop: 'extracts|pageimages|info',
    exintro: '1',
    explaintext: '1',
    piprop: 'thumbnail',
    pithumbsize: '900',
    inprop: 'url',
    redirects: '1',
    origin: '*',
  })
  const payload = await getJson(`https://${language}.wikipedia.org/w/api.php?${params}`)
  const page = payload?.query?.pages?.[0]
  if (!page || page.missing) return null
  return {
    title: page.title,
    description: trimExtract(page.extract),
    image: page.thumbnail?.source,
    sourceUrl: page.fullurl,
  }
}

async function searchCommonsImage(name, destination) {
  const searchName = baseName(name)
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    generator: 'search',
    gsrsearch: `${searchName} ${destination}`,
    gsrnamespace: '6',
    gsrlimit: '1',
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: '900',
    origin: '*',
  })
  const payload = await getJson(`https://commons.wikimedia.org/w/api.php?${params}`)
  const page = payload?.query?.pages?.[0]
  const info = page?.imageinfo?.[0]
  if (!page || !info) return null
  return {
    image: info.thumburl ?? info.url,
    sourceUrl: info.descriptionurl,
  }
}

async function officialPreview(website) {
  if (!website) return null
  let url
  try { url = new URL(website) } catch { return null }
  if (!['http:', 'https:'].includes(url.protocol)) return null
  if (/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(url.hostname)) return null
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': 'Mozilla/5.0 AriadneTravelDemo/0.1', accept: 'text/html' },
      redirect: 'follow',
      signal: controller.signal,
    })
    if (!response.ok || !String(response.headers.get('content-type')).includes('text/html')) return null
    const html = (await response.text()).slice(0, 700_000)
    const tags = html.match(/<meta\b[^>]*>/gi) ?? []
    for (const tag of tags) {
      const property = tag.match(/(?:property|name)=["']([^"']+)["']/i)?.[1]?.toLowerCase()
      if (property !== 'og:image' && property !== 'twitter:image') continue
      const content = tag.match(/content=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g, '&')
      if (!content) continue
      try { return { image: new URL(content, response.url).href, sourceUrl: response.url } } catch { /* try next tag */ }
    }
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
  return null
}

async function articlesByTitle(language, titles) {
  const usable = [...new Set(titles.filter(Boolean))]
  if (usable.length === 0) return new Map()
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    titles: usable.join('|'),
    prop: 'extracts|pageimages|info',
    exintro: '1',
    explaintext: '1',
    piprop: 'thumbnail',
    pithumbsize: '900',
    inprop: 'url',
    redirects: '1',
    origin: '*',
  })
  const payload = await getJson(`https://${language}.wikipedia.org/w/api.php?${params}`, 9000)
  const aliases = new Map()
  for (const item of payload?.query?.normalized ?? []) aliases.set(item.from, item.to)
  for (const item of payload?.query?.redirects ?? []) aliases.set(item.from, item.to)
  const pages = new Map((payload?.query?.pages ?? []).filter((page) => !page.missing).map((page) => [page.title.toLowerCase(), page]))
  const result = new Map()
  for (const input of usable) {
    let title = input
    for (let i = 0; i < 3 && aliases.has(title); i += 1) title = aliases.get(title)
    const page = pages.get(String(title).toLowerCase())
    if (!page) continue
    result.set(input, {
      title: page.title,
      description: trimExtract(page.extract),
      image: page.thumbnail?.source,
      sourceUrl: page.fullurl,
    })
  }
  return result
}

async function enrichOne(place, destination, prefetched = {}) {
  const key = `${destination.toLowerCase()}|${place.name.toLowerCase()}`
  const cached = cache.get(key)
  if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) return { ...place, ...cached.value }

  const zh = prefetched.zh ?? await searchArticle('zh', place.name, destination)
  const en = prefetched.en ?? await searchArticle('en', place.name, destination)
  let image = zh?.image ?? en?.image
  let contentSourceUrl = zh?.sourceUrl ?? en?.sourceUrl
  if (!image) {
    const commons = await searchCommonsImage(place.name, destination)
    image = commons?.image
    contentSourceUrl ??= commons?.sourceUrl
  }
  if (!image) {
    const official = await officialPreview(place.officialWebsite)
    image = official?.image
    contentSourceUrl ??= official?.sourceUrl
  }

  const value = {
    nameZh: place.nameZh ?? zh?.title,
    descriptionZh: place.descriptionZh ?? zh?.description,
    description: place.description ?? en?.description,
    image: place.image ?? image,
    contentSourceUrl,
  }
  cache.set(key, { savedAt: Date.now(), value })
  return { ...place, ...value }
}

export async function enrichPlacesWithWikipedia(places, destination, concurrency = 6) {
  const englishTitles = places.map((place) => baseName(place.name))
  const localTitles = places.map((place) => localAlias(place.name) ?? baseName(place.name))
  const [enByTitle, zhByTitle] = await Promise.all([
    articlesByTitle('en', englishTitles),
    articlesByTitle('zh', localTitles),
  ])
  const results = new Array(places.length)
  let cursor = 0
  async function worker() {
    for (;;) {
      const index = cursor++
      if (index >= places.length) return
      const place = places[index]
      const en = enByTitle.get(englishTitles[index])
      const zh = zhByTitle.get(localTitles[index])
      results[index] = await enrichOne(place, destination, { en, zh })
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.min(concurrency, 2), places.length) }, worker))
  return results
}
