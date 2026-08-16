import { useEffect, useRef, useState, type ReactNode } from 'react'

export interface Camera {
  x: number
  y: number
  zoom: number
}

const MIN_ZOOM = 0.2
const MAX_ZOOM = 8
const GRID_SIZE = 24 // grid spacing in world units

/**
 * An infinite pan/zoom canvas (Excalidraw-style) that fills its parent.
 * `children` are rendered into the world layer at world coordinates; the
 * dotted-grid background follows the camera.
 */
export function InfiniteCanvas({ children }: { children?: ReactNode }) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1 })
  const dragRef = useRef<{ startX: number; startY: number; camX: number; camY: number; panning: boolean } | null>(null)

  // Grid background tracks the camera (position for pan, size for zoom).
  const gridStyle = {
    backgroundPosition: `${camera.x}px ${camera.y}px`,
    backgroundSize: `${GRID_SIZE * camera.zoom}px ${GRID_SIZE * camera.zoom}px`,
  }

  // Wheel zoom, anchored at the pointer. Native listener (passive:false) so we
  // can preventDefault the browser's page zoom/scroll.
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    function onWheel(e: WheelEvent) {
      e.preventDefault()
      const rect = el!.getBoundingClientRect()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
      setCamera((c) => {
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, c.zoom * factor))
        const k = zoom / c.zoom
        return {
          zoom,
          x: mx - (mx - c.x) * k,
          y: my - (my - c.y) * k,
        }
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return
    const el = rootRef.current
    if (!el) return
    el.setPointerCapture(e.pointerId)
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      camX: camera.x,
      camY: camera.y,
      panning: false,
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.panning && Math.abs(dx) + Math.abs(dy) > 3) d.panning = true
    if (d.panning) {
      setCamera((c) => ({ ...c, x: d.camX + dx, y: d.camY + dy }))
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    dragRef.current = null
    rootRef.current?.releasePointerCapture(e.pointerId)
  }

  return (
    <div
      ref={rootRef}
      className="canvas-root"
      style={gridStyle}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div
        className="canvas-world"
        style={{
          transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`,
          transformOrigin: '0 0',
        }}
      >
        {children}
      </div>
    </div>
  )
}
