/**
 * Canvas node vocabulary. Each node is a world-space object placed on the
 * infinite canvas. The renderer is the single place that maps node type to
 * a positioned card; add new component kinds here as they are built.
 */

export type CanvasNodeType = 'text' | 'image' | 'map'

export interface CanvasNodeBase {
  id: string
  type: CanvasNodeType
  x: number
  y: number
}

export interface TextNode extends CanvasNodeBase {
  type: 'text'
  content: string
}

export interface ImageNode extends CanvasNodeBase {
  type: 'image'
  src: string
  alt?: string
  width?: number
  height?: number
}

export interface MapNode extends CanvasNodeBase {
  type: 'map'
  /** Placeholder until the map component is built. */
  query?: string
  width?: number
  height?: number
}

export type CanvasNode = TextNode | ImageNode | MapNode
