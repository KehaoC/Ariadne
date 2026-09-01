import { useEffect, useMemo, useRef, useState } from 'react'
import { useDocument } from './store'
import { CanvasNodeView } from './CanvasNodeView'
import { MapNodeView } from './MapNodeView'
import { EdgeLayer } from './EdgeLayer'
import { placeOnCanvas } from './layout'
import type { Node } from './document'

const MIN_ZOOM = 0.2
const MAX_ZOOM = 8
const GRID_SIZE = 24

type Drag =
  | { kind: 'pan'; startX: number; startY: number; camX: number; camY: number; moved: boolean }
  | { kind: 'marquee'; startX: number; startY: number; moved: boolean }
  | { kind: 'move'; startX: number; startY: number; moved: boolean; offsets: Map<string, { dx: number; dy: number }> }

/**
 * Infinite pan/zoom canvas (Excalidraw-style).
 *
 * Interactions:
 * - drag empty space   → pan the canvas
 * - shift + drag empty → rubber-band selection
 * - click node         → select (replace)
 * - shift + click node → toggle selection membership
 * - drag node          → move the node (and the whole selection)
 */
export function InfiniteCanvas() {
  const { doc, dispatch, onCanvas } = useDocument()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const [marquee, setMarquee] = useState<null | { x: number; y: number; w: number; h: number }>(null)

  // Entrance rhythm: cards appear one at a time. Day headers frame the board
  // first; places fill column-by-column, top-to-bottom; stacks deal left-right.
  // A just-focused (selected) card pops immediately instead of queuing.
  const spawnDelay = useMemo(() => {
    const map = new Map<string, number>()
    const sel = new Set(doc.selection)
    const stacks = onCanvas.filter((n) => n.type === 'stack').sort((a, b) => a.x - b.x)
    stacks.forEach((n, i) => map.set(n.id, i * 130))
    for (const n of onCanvas) {
      if (n.type === 'text') map.set(n.id, 40)
      else if (n.type === 'map') map.set(n.id, 200)
    }
    const places = onCanvas
      .filter((n) => n.type === 'place')
      .sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x))
    places.forEach((n, i) => map.set(n.id, sel.has(n.id) ? 0 : 120 + i * 200))
    return map
  }, [onCanvas, doc.selection])

  const { x, y, zoom } = doc.camera
  const fixedMap = onCanvas.find((node): node is Extract<Node, { type: 'map' }> => node.type === 'map')

  const gridStyle = {
    backgroundPosition: `${x}px ${y}px`,
    backgroundSize: `${GRID_SIZE * zoom}px ${GRID_SIZE * zoom}px`,
  }

  function screenToWorld(cx: number, cy: number) {
    return { x: (cx - x) / zoom, y: (cy - y) / zoom }
  }

  function screenPoint(e: React.PointerEvent) {
    const rect = rootRef.current!.getBoundingClientRect()
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top }
  }

  // Wheel zoom, anchored at the pointer.
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const target = el
    function onWheel(e: WheelEvent) {
      e.preventDefault()
      const rect = target.getBoundingClientRect()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * factor))
      const k = nextZoom / zoom
      dispatch({
        type: 'setCamera',
        zoom: nextZoom,
        x: mx - (mx - x) * k,
        y: my - (my - y) * k,
      })
    }
    target.addEventListener('wheel', onWheel, { passive: false })
    return () => target.removeEventListener('wheel', onWheel)
  }, [dispatch, x, y, zoom])

  function onBackgroundPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return
    const el = rootRef.current!
    el.setPointerCapture(e.pointerId)
    const { sx, sy } = screenPoint(e)
    if (e.shiftKey) {
      dragRef.current = { kind: 'marquee', startX: sx, startY: sy, moved: false }
    } else {
      // Plain background drag pans; it does NOT clear selection until it
      // actually moves (a click on empty space still clears selection).
      dragRef.current = { kind: 'pan', startX: sx, startY: sy, camX: x, camY: y, moved: false }
    }
  }

  function onNodePointerDown(e: React.PointerEvent, node: Node) {
    if (e.button !== 0) return
    e.stopPropagation()
    const el = rootRef.current!
    el.setPointerCapture(e.pointerId)
    const { sx, sy } = screenPoint(e)
    const world = screenToWorld(sx, sy)
    const selected = doc.selection.includes(node.id)

    let moveIds: string[]
    if (e.shiftKey) {
      dispatch({ type: 'toggleSelection', id: node.id })
      // After toggling, move the resulting selection.
      moveIds = selected ? doc.selection.filter((id) => id !== node.id) : [...doc.selection, node.id]
    } else {
      if (!selected) dispatch({ type: 'setSelection', ids: [node.id] })
      moveIds = selected ? doc.selection : [node.id]
    }

    const offsets = new Map<string, { dx: number; dy: number }>()
    for (const id of moveIds) {
      const n = onCanvas.find((o) => o.id === id)
      if (n) offsets.set(id, { dx: n.x - world.x, dy: n.y - world.y })
    }
    dragRef.current = { kind: 'move', startX: sx, startY: sy, moved: false, offsets }
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = dragRef.current
    if (!d) return
    const { sx, sy } = screenPoint(e)
    const dx = sx - d.startX
    const dy = sy - d.startY
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 3) d.moved = true

    if (d.kind === 'pan') {
      if (d.moved) dispatch({ type: 'setCamera', zoom, x: d.camX + dx, y: d.camY + dy })
    } else if (d.kind === 'marquee') {
      setMarquee({
        x: Math.min(sx, d.startX),
        y: Math.min(sy, d.startY),
        w: Math.abs(dx),
        h: Math.abs(dy),
      })
    } else if (d.kind === 'move') {
      if (!d.moved) return
      const world = screenToWorld(sx, sy)
      for (const [id, off] of d.offsets) {
        dispatch({ type: 'moveNode', id, x: world.x + off.dx, y: world.y + off.dy })
      }
    }
  }

  // --- Drop from the Discover feed: pin the card into the right day column. --
  function onDragOver(e: React.DragEvent) {
    if (e.dataTransfer.types.includes('ariadne/place')) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }

  function onDrop(e: React.DragEvent) {
    const id = e.dataTransfer.getData('ariadne/place')
    if (!id) return
    e.preventDefault()
    const rect = rootRef.current!.getBoundingClientRect()
    const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
    for (const action of placeOnCanvas(doc, id, world.x, world.y)) dispatch(action)
  }

  function onPointerUp(e: React.PointerEvent) {
    const d = dragRef.current
    if (d) {
      if (d.kind === 'pan' && !d.moved) {
        // A plain click on empty space clears the selection.
        dispatch({ type: 'clearSelection' })
      }
      if (d.kind === 'marquee' && marquee) {
        const m = marquee
        const a = screenToWorld(m.x, m.y)
        const b = screenToWorld(m.x + m.w, m.y + m.h)
        const minX = Math.min(a.x, b.x)
        const maxX = Math.max(a.x, b.x)
        const minY = Math.min(a.y, b.y)
        const maxY = Math.max(a.y, b.y)
        const ids = onCanvas
          .filter((n) => n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY)
          .map((n) => n.id)
        dispatch({ type: 'setSelection', ids })
      }
      dragRef.current = null
    }
    setMarquee(null)
    rootRef.current?.releasePointerCapture(e.pointerId)
  }

  return (
    <div
      ref={rootRef}
      className="canvas-root"
      style={gridStyle}
      onPointerDown={onBackgroundPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      {fixedMap && (
        <MapNodeView
          node={fixedMap}
          selected={false}
          fixed
          onPointerDown={() => {}}
        />
      )}
      <div
        className="canvas-world"
        style={{
          transform: `translate(${x}px, ${y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
      >
        <EdgeLayer />
        {onCanvas.filter((node) => node.id !== fixedMap?.id).map((node) => (
            <CanvasNodeView
              key={node.id}
              node={node}
              spawnDelay={spawnDelay.get(node.id) ?? 0}
              selected={doc.selection.includes(node.id)}
              onPointerDown={onNodePointerDown}
            />
          ))}
      </div>

      {marquee && (
        <div
          className="canvas-marquee"
          style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
        />
      )}
    </div>
  )
}
