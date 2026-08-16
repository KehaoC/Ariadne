/**
 * Thin client for the bridge API: one SSE stream for events, one POST to send
 * a prompt. `useAgent` wires both into React state.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { BridgeEvent, ChatMessage, TravelPlan } from '../types'

/** A bookable item proposed by the agent (checkout sheet). */
export interface BookingItem {
  id: string
  kind: 'flight' | 'hotel' | 'ticket' | 'transfer' | 'activity' | 'other'
  title: string
  subtitle?: string
  date?: string
  price?: { amount?: number; currency?: string }
  status: 'proposed' | 'paid' | 'declined'
  paidAt?: string
}

export interface AgentState {
  connected: boolean
  running: boolean
  sessionId: string | null
  messages: ChatMessage[]
  plan: TravelPlan | null
  bookings: BookingItem[]
  send: (text: string) => Promise<void>
  updatePlan: (plan: TravelPlan) => Promise<void>
  setBookingStatus: (id: string, status: BookingItem['status']) => Promise<void>
}

function parsePlan(text: string): TravelPlan | null {
  try {
    const parsed = JSON.parse(text) as { plan?: TravelPlan } | TravelPlan
    const plan = (parsed as { plan?: TravelPlan }).plan ?? (parsed as TravelPlan)
    if (plan && typeof plan === 'object' && Array.isArray(plan.days)) return plan
    return null
  } catch {
    return null
  }
}

export function useAgent(): AgentState {
  const [connected, setConnected] = useState(false)
  const [running, setRunning] = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [plan, setPlan] = useState<TravelPlan | null>(null)
  const [bookings, setBookings] = useState<BookingItem[]>([])
  const streamRef = useRef<AbortController | null>(null)

  // We track the in-flight assistant message outside state so token deltas do
  // not re-render the whole list on every chunk.
  const draftRef = useRef<string>('')

  useEffect(() => {
    const controller = new AbortController()
    streamRef.current = controller

    async function connect() {
      try {
        const res = await fetch('/api/stream', { signal: controller.signal })
        setConnected(true)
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
            let evt: BridgeEvent
            try { evt = JSON.parse(line.slice(6)) } catch { continue }
            handleEvent(evt)
          }
        }
      } catch (err) {
        if (!controller.signal.aborted) setConnected(false)
      }
    }

    function handleEvent(evt: BridgeEvent) {
      if (evt.kind === 'ui-state') {
        // Another tab (or the agent's own write-back) changed the UI state.
        setPlan(evt.plan)
        return
      }
      if (evt.kind === 'bookings') {
        setBookings(Array.isArray(evt.items) ? evt.items : [])
        return
      }
      if (evt.kind === 'status') {
        setSessionId((prev) => prev ?? evt.sessionId)
        setRunning(evt.status === 'running')
        if (evt.status === 'idle') {
          // Commit any unfinished draft as a final assistant message.
          if (draftRef.current !== '') {
            const text = draftRef.current
            draftRef.current = ''
            setMessages((prev) => {
              const last = prev[prev.length - 1]
              if (last && last.role === 'assistant' && last.streaming) {
                return [...prev.slice(0, -1), { ...last, text, streaming: false }]
              }
              return [...prev, { id: crypto.randomUUID(), role: 'assistant', text, streaming: false }]
            })
          }
        }
        return
      }
      if (evt.kind !== 'event') return
      const e = evt.event
      switch (e.type) {
        case 'assistant/chunk': {
          const data = e.data as { chunk?: { type?: string; text?: string } }
          if (data.chunk?.type === 'text-delta' && data.chunk.text) {
            draftRef.current += data.chunk.text
            setMessages((prev) => {
              const last = prev[prev.length - 1]
              if (last && last.role === 'assistant' && last.streaming) {
                return [...prev.slice(0, -1), { ...last, text: draftRef.current }]
              }
              return [...prev, { id: crypto.randomUUID(), role: 'assistant', text: draftRef.current, streaming: true }]
            })
          }
          break
        }
        case 'assistant/message': {
          const data = e.data as { message?: { content?: Array<{ type?: string; text?: string }> } }
          const text = (data.message?.content ?? [])
            .filter((b) => b.type === 'text' && b.text)
            .map((b) => b.text ?? '')
            .join('')
          if (text) {
            // This is the authoritative full message: replace the streaming
            // draft with it AND clear the draft so the `idle` handler below
            // does not append a second copy of the same text.
            draftRef.current = ''
            setMessages((prev) => {
              const last = prev[prev.length - 1]
              if (last && last.role === 'assistant' && last.streaming) {
                return [...prev.slice(0, -1), { ...last, text, streaming: false }]
              }
              return [...prev, { id: crypto.randomUUID(), role: 'assistant', text, streaming: false }]
            })
          }
          break
        }
        case 'tool/call': {
          const data = e.data as { name?: string; arguments?: string }
          if (data.name === 'update_plan' && data.arguments) {
            const p = parsePlan(data.arguments)
            if (p) {
              setPlan(p)
              // Persist the agent's write-back too, so read_ui_context later
              // sees the same state the UI is showing (single source of truth).
              void fetch('/api/ui-state', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ plan: p }),
              })
            }
          }
          break
        }
        case 'tool/result': {
          // The canonical value already reached the UI via tool/call arguments;
          // a tool/result here simply marks the plan as accepted. No extra parse
          // needed because the render text is prose, not the structured plan.
          break
        }
      }
    }

    void connect()
    return () => {
      controller.abort()
      streamRef.current = null
    }
  }, [])

  const send = useCallback(async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'user', text: trimmed }])
    draftRef.current = ''
    await fetch('/api/message', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: trimmed }),
    })
  }, [])

  const updatePlan = useCallback(async (nextPlan: TravelPlan) => {
    // Optimistic local update, then persist to the bridge (single source of
    // truth). The bridge broadcasts back so every open tab stays in sync.
    setPlan(nextPlan)
    await fetch('/api/ui-state', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ plan: nextPlan }),
    })
  }, [])

  const setBookingStatus = useCallback(async (id: string, status: BookingItem['status']) => {
    // Optimistic flip; the bridge broadcast is authoritative.
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)))
    await fetch('/api/bookings/status', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
  }, [])

  return { connected, running, sessionId, messages, plan, bookings, send, updatePlan, setBookingStatus }
}
