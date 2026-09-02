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

/** A live tool-call activity shown in the chat while the agent works. */
export interface ToolActivity {
  id: string
  name: string
  label: string
  status: 'running' | 'done'
}

const TOOL_LABELS: Record<string, { zh: string; en: string }> = {
  search_catalog: { zh: '正在整理景点', en: 'Curating places' },
  read_document: { zh: '正在读取画布', en: 'Reading the canvas' },
  update_document: { zh: '正在整理画布', en: 'Arranging the canvas' },
  update_plan: { zh: '正在编排行程', en: 'Writing the itinerary' },
  read_ui_context: { zh: '正在读取你的修改', en: 'Reading your edits' },
  search_flights: { zh: '正在查询实时航班', en: 'Checking live flights' },
  search_hotels: { zh: '正在查找住宿', en: 'Finding stays' },
  search_pois: { zh: '正在查询门票', en: 'Checking tickets' },
  propose_bookings: { zh: '正在生成预订清单', en: 'Building your checkout' },
  read_bookings: { zh: '正在核实付款', en: 'Verifying payment' },
}

export interface AgentState {
  connected: boolean
  running: boolean
  sessionId: string | null
  messages: ChatMessage[]
  activities: ToolActivity[]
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

export function useAgent(responseLanguage: 'zh' | 'en' = 'en'): AgentState {
  const [connected, setConnected] = useState(false)
  const [running, setRunning] = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [activities, setActivities] = useState<ToolActivity[]>([])
  const [plan, setPlan] = useState<TravelPlan | null>(null)
  const [bookings, setBookings] = useState<BookingItem[]>([])
  const streamRef = useRef<AbortController | null>(null)

  // We track the in-flight assistant message outside state so token deltas do
  // not re-render the whole list on every chunk.
  const draftRef = useRef<string>('')

  useEffect(() => {
    const controller = new AbortController()
    void Promise.all([
      fetch('/api/ui-state', { signal: controller.signal }).then((response) => response.json()),
      fetch('/api/bookings', { signal: controller.signal }).then((response) => response.json()),
    ]).then(([savedUi, savedBookings]) => {
      setPlan(savedUi?.plan ?? null)
      setBookings(Array.isArray(savedBookings?.items) ? savedBookings.items : [])
    }).catch(() => {})
    return () => controller.abort()
  }, [])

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
      if (evt.kind === 'reset') {
        // The bridge respawned a fresh agent session for a new trip.
        window.location.reload()
        return
      }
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
          const data = e.data as { name?: string; arguments?: string; callId?: string }
          if (data.name) {
            const act: ToolActivity = {
              id: data.callId ?? crypto.randomUUID(),
              name: data.name,
              label: TOOL_LABELS[data.name]?.[responseLanguage] ?? data.name,
              status: 'running',
            }
            setActivities((prev) => [...prev.filter((a) => a.id !== act.id), act])
          }
          if (data.name === 'update_plan' && data.arguments) {
            const p = parsePlan(data.arguments)
            if (p) setPlan(p) // the bridge also captures it server-side
          }
          break
        }
        case 'tool/result': {
          // Mark the matching activity done (results carry no callId — settle
          // the oldest running one; tools here execute sequentially).
          setActivities((prev) => {
            const idx = prev.findIndex((a) => a.status === 'running')
            if (idx === -1) return prev
            const next = [...prev]
            next[idx] = { ...next[idx], status: 'done' }
            return next
          })
          break
        }
      }
    }

    void connect()
    return () => {
      controller.abort()
      streamRef.current = null
    }
  }, [responseLanguage])

  const send = useCallback(async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'user', text: trimmed }])
    setActivities([])
    draftRef.current = ''
    await fetch('/api/message', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        // Keep the visible user bubble clean, but explicitly bind every turn
        // to the UI language. This also overrides an older English session.
        text: responseLanguage === 'zh'
          ? `[Response language: Simplified Chinese. Answer all prose in Simplified Chinese unless I explicitly request another language.]\n\n${trimmed}`
          : `[Response language: English. Answer all prose in English unless I explicitly request another language.]\n\n${trimmed}`,
      }),
    })
  }, [responseLanguage])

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

  return { connected, running, sessionId, messages, activities, plan, bookings, send, updatePlan, setBookingStatus }
}
