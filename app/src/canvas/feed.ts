/**
 * Mock feed data: a set of candidate place/media nodes representing what the
 * recommendation stream would surface for a given destination. Real Instagram
 * / Xiaohongshu sources are wired in later; for now these are hand-authored.
 */
import type { Node, PlaceNode, MediaNode } from './document'

function place(partial: Omit<PlaceNode, 'type' | 'state' | 'source' | 'z'>): Node {
  return { type: 'place', state: 'candidate', source: 'feed', z: 0, ...partial }
}

function media(partial: Omit<MediaNode, 'type' | 'state' | 'source' | 'z'>): Node {
  return { type: 'media', state: 'candidate', source: 'feed', z: 0, ...partial }
}

/** Candidate nodes for Tokyo, the initial mock feed. */
export function tokyoFeed(): Node[] {
  return [
    place({
      id: 'place-tsukiji',
      x: 0, y: 0,
      place: {
        name: 'Tsukiji Outer Market',
        geo: { lat: 35.6654, lng: 139.7707 },
        address: 'Tsukiji, Chuo City, Tokyo',
        category: 'food',
        price: { level: '$$' },
        description: 'Lively market known for fresh sushi and street food stalls.',
        media: ['media-tsukiji-reel'],
      },
    }),
    place({
      id: 'place-sensoji',
      x: 0, y: 0,
      place: {
        name: 'Senso-ji Temple',
        geo: { lat: 35.7148, lng: 139.7967 },
        address: 'Asakusa, Taito City, Tokyo',
        category: 'attraction',
        price: { amount: 0, currency: 'JPY', level: 'free' },
        description: 'Tokyo\u2019s oldest temple, famous for the Kaminarimon gate.',
        media: ['media-sensoji-reel'],
      },
    }),
    place({
      id: 'place-shibuya',
      x: 0, y: 0,
      place: {
        name: 'Shibuya Sky',
        geo: { lat: 35.6580, lng: 139.7016 },
        address: 'Shibuya Scramble Square, Tokyo',
        category: 'attraction',
        price: { level: '$$' },
        description: 'Rooftop observation deck overlooking the Shibuya crossing.',
        media: ['media-shibuya-reel'],
      },
    }),
    place({
      id: 'place-ryokan',
      x: 0, y: 0,
      place: {
        name: 'Hoshinoya Tokyo',
        geo: { lat: 35.6886, lng: 139.7671 },
        address: 'Otemachi, Chiyoda City, Tokyo',
        category: 'stay',
        price: { level: '$$$$' },
        description: 'Modern ryokan-style hotel with rooftop onsen.',
        media: ['media-ryokan-reel'],
      },
    }),
    place({
      id: 'place-omotesando',
      x: 0, y: 0,
      place: {
        name: 'Omotesando Hills',
        geo: { lat: 35.6652, lng: 139.7083 },
        address: 'Jingumae, Shibuya City, Tokyo',
        category: 'shopping',
        price: { level: '$$$' },
        description: 'Upscale shopping complex on the tree-lined Omotesando avenue.',
        media: ['media-omotesando-reel'],
      },
    }),
    media({
      id: 'media-tsukiji-reel',
      x: 0, y: 0,
      media: {
        kind: 'video',
        url: '',
        platform: 'instagram',
        author: '@tokyofoodie',
        placeRef: 'place-tsukiji',
      },
    }),
    media({
      id: 'media-sensoji-reel',
      x: 0, y: 0,
      media: {
        kind: 'video',
        url: '',
        platform: 'xiaohongshu',
        author: '东京散步',
        placeRef: 'place-sensoji',
      },
    }),
    media({
      id: 'media-shibuya-reel',
      x: 0, y: 0,
      media: {
        kind: 'image',
        url: '',
        platform: 'instagram',
        author: '@shibuya_nights',
        placeRef: 'place-shibuya',
      },
    }),
    media({
      id: 'media-ryokan-reel',
      x: 0, y: 0,
      media: {
        kind: 'image',
        url: '',
        platform: 'xiaohongshu',
        author: '住进东京',
        placeRef: 'place-ryokan',
      },
    }),
    media({
      id: 'media-omotesando-reel',
      x: 0, y: 0,
      media: {
        kind: 'video',
        url: '',
        platform: 'instagram',
        author: '@omotesando_vibes',
        placeRef: 'place-omotesando',
      },
    }),
  ]
}
