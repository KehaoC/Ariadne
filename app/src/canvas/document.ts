/**
 * The Document is the single source of truth for the whole app. It is a plain,
 * JSON-serializable object (excalidraw-style): a flat list of nodes, a list of
 * edges, the canvas camera, and the current selection. The canvas is only a
 * renderer of this Document; the agent's tools mutate the Document.
 */

export type NodeType = 'place' | 'media' | 'text' | 'map'

/** Lifecycle of a node, driving Feed → canvas flow. */
export type NodeState = 'candidate' | 'saved' | 'on-canvas' | 'ordered'

export type NodeSource = 'agent' | 'feed' | 'user' | 'import'

export type PlaceCategory =
  | 'food'
  | 'attraction'
  | 'stay'
  | 'shopping'
  | 'activity'
  | 'transport'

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
    geo: Geo
    address?: string
    category: PlaceCategory
    price?: { amount?: number; currency?: string; level?: string }
    description?: string
    /** Referenced media node ids (videos/images about this place). */
    media: string[]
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

export type Node = PlaceNode | MediaNode | TextNode | MapNode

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
  }
  nodes: Node[]
  edges: Edge[]
  camera: { x: number; y: number; zoom: number }
  selection: string[]
}

/** Create an empty document. */
export function createDocument(id?: string): Document {
  const now = new Date().toISOString()
  return {
    version: 1,
    id: id ?? crypto.randomUUID(),
    meta: { title: 'Untitled trip', createdAt: now, updatedAt: now },
    nodes: [],
    edges: [],
    camera: { x: 0, y: 0, zoom: 1 },
    selection: [],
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
