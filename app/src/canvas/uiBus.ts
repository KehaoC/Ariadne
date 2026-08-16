/**
 * Tiny ephemeral UI bus: values that drive presentation (not document state)
 * and therefore must NOT be persisted or synced to the bridge. Currently it
 * carries the screen rect of the stack node the user clicked, so the overlay
 * can perform a shared-element FLIP transition from the canvas into focus.
 */

export interface StackOpenRect {
  x: number
  y: number
  width: number
  height: number
}

let lastStackOpenRect: StackOpenRect | null = null

export function setStackOpenRect(rect: StackOpenRect) {
  lastStackOpenRect = rect
}

export function takeStackOpenRect(): StackOpenRect | null {
  const r = lastStackOpenRect
  lastStackOpenRect = null
  return r
}
