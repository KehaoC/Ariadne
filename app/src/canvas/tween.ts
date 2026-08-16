/**
 * Camera tweening for the infinite canvas: dispatch-driven rAF animation so
 * framing moves (zoom-to-fit, phase transitions) glide instead of jumping.
 */
import type { Dispatch } from 'react'
import type { DocumentAction } from './store'

export interface CameraPose {
  x: number
  y: number
  zoom: number
}

const easeOutQuint = (t: number) => 1 - Math.pow(1 - t, 5)

/** Animate the canvas camera from `from` to `to`. Returns a cancel function. */
export function tweenCamera(
  dispatch: Dispatch<DocumentAction>,
  from: CameraPose,
  to: CameraPose,
  durationMs = 750,
): () => void {
  const start = performance.now()
  let raf = 0
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / durationMs)
    const k = easeOutQuint(t)
    // Zoom interpolates exponentially so scale feels linear to the eye.
    const zoom = from.zoom * Math.pow(to.zoom / from.zoom, k)
    dispatch({
      type: 'setCamera',
      x: from.x + (to.x - from.x) * k,
      y: from.y + (to.y - from.y) * k,
      zoom,
    })
    if (t < 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(raf)
}

/** Fit a world-space rect into a screen-space viewport rect; returns the pose. */
export function fitRect(
  world: { minX: number; minY: number; maxX: number; maxY: number },
  viewport: { width: number; height: number; pad?: number; offsetX?: number; offsetY?: number },
  maxZoom = 1,
): CameraPose {
  const pad = viewport.pad ?? 120
  const offsetX = viewport.offsetX ?? 0
  const offsetY = viewport.offsetY ?? 0
  const w = Math.max(1, world.maxX - world.minX)
  const h = Math.max(1, world.maxY - world.minY)
  const zoom = Math.min(maxZoom, (viewport.width - pad * 2) / w, (viewport.height - pad * 2) / h)
  const cx = (world.minX + world.maxX) / 2
  const cy = (world.minY + world.maxY) / 2
  return {
    zoom,
    x: offsetX + viewport.width / 2 - cx * zoom,
    y: offsetY + viewport.height / 2 - cy * zoom,
  }
}
