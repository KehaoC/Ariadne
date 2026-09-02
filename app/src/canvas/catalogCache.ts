import type { PlaceNode } from './document'

/**
 * Session-local catalog cache: the Discover feed fetches the destination
 * catalog once and parks it here so the canvas drop handler can materialize
 * catalog-only places without a second fetch.
 */

export interface CatalogPlaceLite {
  id: string
  providerId?: string
  name: string
  nameZh?: string
  category: string
  area?: string
  geo?: { lat: number; lng: number }
  price?: { amount?: number; currency?: string; level?: string }
  durationH?: number
  tags?: string[]
  description?: string
  descriptionZh?: string
  address?: string
  image?: string
  openingHours?: string
  officialWebsite?: string
  contentSourceUrl?: string
  reservation?: PlaceNode['place']['reservation']
  seasonality?: PlaceNode['place']['seasonality']
  verification?: PlaceNode['place']['verification']
}

let cache: CatalogPlaceLite[] = []

export function setCatalogCache(places: CatalogPlaceLite[]) {
  cache = places
}

export function getCatalogPlace(id: string): CatalogPlaceLite | undefined {
  return cache.find((p) => p.id === id)
}

export function placeNodeFromCatalog(c: CatalogPlaceLite, state: PlaceNode['state'] = 'candidate'): PlaceNode {
  return {
    id: c.id,
    type: 'place',
    state,
    source: 'feed',
    x: 0,
    y: 0,
    z: 0,
    place: {
      name: c.name,
      nameZh: c.nameZh,
      geo: c.geo ?? { lat: 0, lng: 0 },
      address: c.address,
      category: (c.category as PlaceNode['place']['category']) ?? 'attraction',
      area: c.area,
      price: c.price,
      durationH: c.durationH,
      tags: c.tags,
      description: c.description,
      descriptionZh: c.descriptionZh,
      media: [],
      imageUrl: c.image,
      openingHours: c.openingHours,
      officialWebsite: c.officialWebsite,
      contentSourceUrl: c.contentSourceUrl,
      reservation: c.reservation,
      seasonality: c.seasonality,
      verification: c.verification,
    },
  }
}
