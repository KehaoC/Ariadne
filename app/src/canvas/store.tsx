/**
 * In-memory Document store: a single source of truth for nodes, edges, camera,
 * and selection. Components read through context and mutate through dispatch,
 * so the same actions will later be exposed to the agent as tools.
 */
import { createContext, useContext, useMemo, useReducer, type ReactNode, type Dispatch } from 'react'
import { createDocument, type Document, type Node, type NodeState, type NodeBase, type Edge } from './document'

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type DocumentAction =
  | { type: 'addNode'; node: Node }
  | { type: 'addNodes'; nodes: Node[] }
  | { type: 'removeNode'; id: string }
  | { type: 'removeNodes'; ids: string[] }
  | { type: 'updateNode'; id: string; patch: Partial<Omit<NodeBase, 'id' | 'type'>> }
  | { type: 'moveNode'; id: string; x: number; y: number }
  | { type: 'setNodeState'; id: string; state: NodeState }
  | { type: 'addEdge'; edge: Edge }
  | { type: 'removeEdge'; id: string }
  | { type: 'setSelection'; ids: string[] }
  | { type: 'addToSelection'; ids: string[] }
  | { type: 'toggleSelection'; id: string }
  | { type: 'clearSelection' }
  | { type: 'setCamera'; x: number; y: number; zoom: number }
  | { type: 'setDestination'; destination: string }

function nodeKey(n: Node) {
  return n.id
}

function reducer(doc: Document, action: DocumentAction): Document {
  const stamp = { ...doc.meta, updatedAt: new Date().toISOString() }
  switch (action.type) {
    case 'addNode': {
      if (doc.nodes.some((n) => n.id === action.node.id)) return doc
      return { ...doc, meta: stamp, nodes: [...doc.nodes, action.node] }
    }
    case 'addNodes': {
      const existing = new Set(doc.nodes.map(nodeKey))
      const fresh = action.nodes.filter((n) => !existing.has(n.id))
      if (fresh.length === 0) return doc
      return { ...doc, meta: stamp, nodes: [...doc.nodes, ...fresh] }
    }
    case 'removeNode': {
      if (!doc.nodes.some((n) => n.id === action.id)) return doc
      return {
        ...doc,
        meta: stamp,
        nodes: doc.nodes.filter((n) => n.id !== action.id),
        edges: doc.edges.filter((e) => e.from !== action.id && e.to !== action.id),
        selection: doc.selection.filter((id) => id !== action.id),
      }
    }
    case 'removeNodes': {
      const ids = new Set(action.ids)
      if (!doc.nodes.some((n) => ids.has(n.id))) return doc
      return {
        ...doc,
        meta: stamp,
        nodes: doc.nodes.filter((n) => !ids.has(n.id)),
        edges: doc.edges.filter((e) => !ids.has(e.from) && !ids.has(e.to)),
        selection: doc.selection.filter((id) => !ids.has(id)),
      }
    }
    case 'updateNode': {
      return {
        ...doc,
        meta: stamp,
        nodes: doc.nodes.map((n) => (n.id === action.id ? ({ ...n, ...action.patch } as Node) : n)),
      }
    }
    case 'moveNode': {
      return {
        ...doc,
        meta: stamp,
        nodes: doc.nodes.map((n) => (n.id === action.id ? { ...n, x: action.x, y: action.y } : n)),
      }
    }
    case 'setNodeState': {
      return {
        ...doc,
        meta: stamp,
        nodes: doc.nodes.map((n) => (n.id === action.id ? { ...n, state: action.state } : n)),
      }
    }
    case 'addEdge': {
      if (doc.edges.some((e) => e.id === action.edge.id)) return doc
      return { ...doc, meta: stamp, edges: [...doc.edges, action.edge] }
    }
    case 'removeEdge': {
      if (!doc.edges.some((e) => e.id === action.id)) return doc
      return { ...doc, meta: stamp, edges: doc.edges.filter((e) => e.id !== action.id) }
    }
    case 'setSelection': {
      return { ...doc, selection: action.ids }
    }
    case 'addToSelection': {
      const set = new Set(doc.selection)
      for (const id of action.ids) set.add(id)
      return { ...doc, selection: [...set] }
    }
    case 'toggleSelection': {
      const has = doc.selection.includes(action.id)
      return {
        ...doc,
        selection: has
          ? doc.selection.filter((id) => id !== action.id)
          : [...doc.selection, action.id],
      }
    }
    case 'clearSelection': {
      return { ...doc, selection: [] }
    }
    case 'setCamera': {
      return { ...doc, camera: { x: action.x, y: action.y, zoom: action.zoom } }
    }
    case 'setDestination': {
      return { ...doc, meta: { ...doc.meta, destination: action.destination, updatedAt: stamp.updatedAt } }
    }
    default:
      return doc
  }
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface StoreValue {
  doc: Document
  dispatch: Dispatch<DocumentAction>
  /** Selectors on top of the document. */
  onCanvas: Node[]
  candidates: Node[]
  saved: Node[]
  selectedNodes: Node[]
}

const StoreContext = createContext<StoreValue | null>(null)

export function DocumentProvider({ children, initial }: { children: ReactNode; initial?: Document }) {
  const [doc, dispatch] = useReducer(reducer, initial ?? createDocument())

  const value = useMemo<StoreValue>(() => {
    const onCanvas = doc.nodes.filter((n) => n.state === 'on-canvas')
    const candidates = doc.nodes.filter((n) => n.state === 'candidate')
    const saved = doc.nodes.filter((n) => n.state === 'saved')
    const sel = new Set(doc.selection)
    const selectedNodes = doc.nodes.filter((n) => sel.has(n.id))
    return { doc, dispatch, onCanvas, candidates, saved, selectedNodes }
  }, [doc])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useDocument(): StoreValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useDocument must be used within DocumentProvider')
  return ctx
}
