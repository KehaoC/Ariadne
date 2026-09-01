import type { PackingItem, TripWeather } from '../types'

/**
 * The Document is the single source of truth for the whole app. It is a plain,
 * JSON-serializable object (excalidraw-style): a flat list of nodes, a list of
 * edges, the canvas camera, and the current selection. The canvas is only a
 * renderer of this Document; the agent's tools mutate the Document.
 */

export type NodeType = 'place' | 'media' | 'text' | 'map' | 'stack'

/** Lifecycle of a node, driving Feed → canvas flow. */
export type NodeState = 'candidate' | 'saved' | 'on-canvas' | 'ordered'

export type NodeSource = 'agent' | 'feed' | 'user' | 'import'

/** Trip-planning phase. */
export type TripPhase = 'explore' | 'plan' | 'detail'

/** The user's expressed intent toward a place (orthogonal to node state). */
export type PlaceIntent = 'must' | 'maybe' | 'pass'

export type PlaceCategory =
  | 'food'
  | 'attraction'
  | 'stay'
  | 'shopping'
  | 'activity'
  | 'transport'

/** Explore card stack category (user-facing grouping). */
export type StackCategory = 'experience' | 'attraction' | 'food' | 'stay' | 'other'

export interface Geo {
  lat: number
  lng: number
}

export interface NodeBase {
  id: string
  type: NodeType
  state: NodeState
  source: NodeSource
  /** World-space position; meaningful when `on-canvas` (0,0 until placed). */
  x: number
  y: number
  width?: number
  height?: number
  /** Stacking order (higher = on top). */
  z: number
  /** Consume-signal fields; order flow is added later. */
  likedAt?: string
  editedBy?: ('user' | 'agent')[]
}

export interface PlaceNode extends NodeBase {
  type: 'place'
  place: {
    name: string
    /** Localized (Chinese) name, when from the catalog. */
    nameZh?: string
    geo: Geo
    address?: string
    /** Area cluster, e.g. "Ubud" — used to group itinerary days. */
    area?: string
    category: PlaceCategory
    price?: { amount?: number; currency?: string; level?: string }
    /** Typical visit duration in hours. */
    durationH?: number
    tags?: string[]
    description?: string
    descriptionZh?: string
    /** Frequently-changing facts stay optional until a trusted source exists. */
    openingHours?: string
    officialWebsite?: string
    /** Attribution page for externally supplied description/photo content. */
    contentSourceUrl?: string
    reservation?: {
      required?: boolean
      bookingUrl?: string
    }
    seasonality?: {
      type?: string
      bestPeriod?: string
      relevantForTrip?: boolean
    }
    verification?: {
      verified: boolean
      sourceUrl?: string
      checkedAt?: string
    }
    /** Referenced media node ids (videos/images about this place). */
    media: string[]
    /** Hero image URL (real photo, resolved via a provider). */
    imageUrl?: string
    /** Real video clip URL (autoplayed in the rating overlay). */
    video?: string
    /** Scheduled start time on the itinerary board (plan phase), e.g. "09:30". */
    time?: string
    /** Short agent note for the scheduled stop (plan phase). */
    note?: string
    /** The user's expressed intent toward this place. */
    intent?: PlaceIntent
  }
}

export interface MediaNode extends NodeBase {
  type: 'media'
  media: {
    kind: 'image' | 'video'
    url: string
    thumbnail?: string
    platform?: 'instagram' | 'xiaohongshu' | 'other'
    author?: string
    /** Weak reference: the place this media is about (if recognized). */
    placeRef?: string
  }
}

export interface TextNode extends NodeBase {
  type: 'text'
  content: string
}

export interface MapNode extends NodeBase {
  type: 'map'
  map: {
    center: Geo
    zoom: number
    /** Place node ids projected onto this map (plan A: subscription). */
    subscribed: string[]
  }
}

/**
 * A "stack" node: a categorized pile of cards shown during the explore phase.
 * It references place node ids by category; clicking a stack expands the cards
 * in a center overlay for the user to rate them.
 */
export interface StackNode extends NodeBase {
  type: 'stack'
  stack: {
    category: StackCategory
    label: string
    /** Place node ids in this stack. */
    children: string[]
  }
}

export type Node = PlaceNode | MediaNode | TextNode | MapNode | StackNode

/** A relationship between two nodes. */
export interface Edge {
  id: string
  from: string
  to: string
  /** sequence = itinerary order (day label); reference = media → place. */
  kind: 'sequence' | 'reference'
  label?: string
  order?: number
}

export interface Document {
  version: 1
  id: string
  meta: {
    title: string
    createdAt: string
    updatedAt: string
    /** The user's initial destination, a global anchor. */
    destination?: string
    /** Destination covered by the currently hydrated trusted catalog. */
    catalogDestination?: string
    /** IDs belonging to the active destination catalog. Old destinations stay
     * in the document so user choices survive, but are hidden from this view. */
    catalogPlaceIds?: string[]
    startDate?: string
    endDate?: string
    categoryFilters?: string[]
    /** Shared Phase 2 data used by both the weather workspace and itinerary. */
    weather?: TripWeather
    packing?: PackingItem[]
  }
  /** Current trip-planning phase. */
  phase: TripPhase
  nodes: Node[]
  edges: Edge[]
  camera: { x: number; y: number; zoom: number }
  selection: string[]
  /** The stack currently expanded in the center overlay (null = none). */
  activeStack: string | null
}

/** Create an empty document. */
export function createDocument(id?: string): Document {
  const now = new Date().toISOString()
  return {
    version: 1,
    id: id ?? crypto.randomUUID(),
    meta: { title: 'Untitled trip', createdAt: now, updatedAt: now, categoryFilters: [] },
    phase: 'explore',
    nodes: [],
    edges: [],
    camera: { x: 0, y: 0, zoom: 1 },
    selection: [],
    activeStack: null,
  }
}

export function serializeDocument(doc: Document): string {
  return JSON.stringify(doc)
}

export function deserializeDocument(text: string): Document {
  const parsed = JSON.parse(text) as Document
  if (parsed.version !== 1) throw new Error(`unsupported document version: ${parsed.version}`)
  return parsed
}
