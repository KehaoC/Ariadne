/**
 * Session-local catalog cache: the Discover feed fetches the destination
 * catalog once and parks it here so the canvas drop handler can materialize
 * catalog-only places without a second fetch.
 */

export interface CatalogPlaceLite {
  id: string
  name: string
  nameZh?: string
  category: string
  area?: string
  geo?: { lat: number; lng: number }
  price?: { amount?: number; currency?: string; level?: string }
  durationH?: number
  tags?: string[]
  description?: string
  image?: string
}

let cache: CatalogPlaceLite[] = []

export function setCatalogCache(places: CatalogPlaceLite[]) {
  cache = places
}

export function getCatalogPlace(id: string): CatalogPlaceLite | undefined {
  return cache.find((p) => p.id === id)
}
