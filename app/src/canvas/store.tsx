/**
 * In-memory Document store: a single source of truth for nodes, edges, camera,
 * and selection. Components read through context and mutate through dispatch,
 * so the same actions will later be exposed to the agent as tools.
 */
import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode, type Dispatch } from 'react'
import { createDocument, type Document, type Node, type NodeState, type Edge, type TripPhase, type PlaceIntent } from './document'

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type DocumentAction =
  | { type: 'addNode'; node: Node }
  | { type: 'addNodes'; nodes: Node[] }
  | { type: 'removeNode'; id: string }
  | { type: 'removeNodes'; ids: string[] }
  | { type: 'updateNode'; id: string; patch: Record<string, unknown> }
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
  | { type: 'setPhase'; phase: TripPhase }
  | { type: 'setIntent'; id: string; intent: PlaceIntent | undefined }
  | { type: 'setActiveStack'; stackId: string | null }
  | { type: 'replaceDocument'; document: Document }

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
    case 'setPhase': {
      return { ...doc, phase: action.phase }
    }
    case 'setIntent': {
      return {
        ...doc,
        meta: stamp,
        nodes: doc.nodes.map((n) => {
          if (n.id !== action.id || n.type !== 'place') return n
          return { ...n, place: { ...n.place, intent: action.intent } } as Node
        }),
      }
    }
    case 'setActiveStack': {
      return { ...doc, activeStack: action.stackId }
    }
    case 'replaceDocument': {
      // Remote documents never carry the ephemeral overlay state; keep ours.
      return { ...action.document, activeStack: doc.activeStack }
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
  stacks: Node[]
  placesById: Map<string, Extract<Node, { type: 'place' }>>
}

const StoreContext = createContext<StoreValue | null>(null)

export function DocumentProvider({ children, initial }: { children: ReactNode; initial?: Document }) {
  const [doc, dispatch] = useReducer(reducer, initial ?? createDocument())

  // --- Sync with the bridge -------------------------------------------------
  // 0. On mount, ADOPT the bridge's document if it has content (the agent may
  //    already have dealt stacks / pinned places) — never blind-overwrite it.
  // 1. POST the document (debounced) whenever it changes locally.
  // 2. Subscribe to SSE `document` broadcasts (agent mutations) and replace
  //    the local document with the authoritative version.
  const [adopted, setAdopted] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function adopt() {
      try {
        const res = await fetch('/api/document')
        const body = await res.json()
        const remote = body?.document
        if (!cancelled && remote && Array.isArray(remote.nodes) && remote.nodes.length > 1 && remote.camera) {
          // activeStack is ephemeral UI state — never resume into an open overlay.
          dispatch({ type: 'replaceDocument', document: { ...remote, activeStack: null } })
        }
      } catch {
        // bridge unreachable — stay local
      } finally {
        if (!cancelled) setAdopted(true)
      }
    }
    void adopt()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!adopted) return
    const timer = setTimeout(() => {
      // Strip ephemeral UI state before syncing to the bridge.
      const syncDoc = { ...doc, activeStack: null }
      void fetch('/api/document', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ document: syncDoc }),
      })
    }, 400)
    return () => clearTimeout(timer)
  }, [doc, adopted])

  useEffect(() => {
    const controller = new AbortController()
    async function connect() {
      try {
        const res = await fetch('/api/stream', { signal: controller.signal })
        const reader = res.body?.getReader()
        if (!reader) return
        const decoder = new TextDecoder()
        let buffer = ''
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          let idx
          while ((idx = buffer.indexOf('\n\n')) >= 0) {
            const raw = buffer.slice(0, idx)
            buffer = buffer.slice(idx + 2)
            const line = raw.split('\n').find((l) => l.startsWith('data: '))
            if (!line) continue
            let evt: { kind?: string; document?: Document }
            try { evt = JSON.parse(line.slice(6)) } catch { continue }
            if (evt.kind === 'document' && evt.document) {
              dispatch({ type: 'replaceDocument', document: evt.document })
            }
          }
        }
      } catch {
        // stream closed (dev server restart, etc.); no-op
      }
    }
    void connect()
    return () => controller.abort()
  }, [])

  const value = useMemo<StoreValue>(() => {
    const onCanvas = doc.nodes.filter((n) => n.state === 'on-canvas')
    const candidates = doc.nodes.filter((n) => n.state === 'candidate')
    const saved = doc.nodes.filter((n) => n.state === 'saved')
    const sel = new Set(doc.selection)
    const selectedNodes = doc.nodes.filter((n) => sel.has(n.id))
    const stacks = doc.nodes.filter((n) => n.type === 'stack')
    const placesById = new Map(
      doc.nodes.filter((n): n is Extract<Node, { type: 'place' }> => n.type === 'place').map((p) => [p.id, p]),
    )
    return { doc, dispatch, onCanvas, candidates, saved, selectedNodes, stacks, placesById }
  }, [doc])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useDocument(): StoreValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useDocument must be used within DocumentProvider')
  return ctx
}
