/**
 * Wire shapes mirroring the deepseek-harness session-event vocabulary that the
 * bridge forwards. Only the leaf fields the UI renders are declared here.
 */

export type ActivityCategory = 'transport' | 'stay' | 'food' | 'attraction' | 'shopping' | 'other'

export interface Activity {
  time: string
  title: string
  description: string
  location: string
  cost: string
  category: ActivityCategory
}

export interface DayPlan {
  day: number
  date: string
  title: string
  notes: string
  activities: Activity[]
}

export interface TravelPlan {
  title: string
  destination: string
  startDate: string
  endDate: string
  summary: string
  days: DayPlan[]
}

export interface TextBlock {
  type: 'text'
  text: string
}

/** A single assistant message content block (subset the UI renders). */
export interface AssistantBlock {
  type: string
  text?: string
  [k: string]: unknown
}

/** `tool/call` event data — the raw arguments string exactly as the model produced it. */
export interface ToolCallData {
  turn: number
  step: number
  callId: string
  name: string
  arguments: string
}

/** `tool/result` event data. */
export interface ToolResultData {
  turn: number
  step: number
  message: { content: unknown[] }
  error?: { name: string; code: string }
}

/** `assistant/message` event data. */
export interface AssistantMessageData {
  turn: number
  step: number
  message: { content: AssistantBlock[] }
}

/** `assistant/chunk` event data (token-level streaming). */
export interface AssistantChunkData {
  turn: number
  step: number
  chunk: { type: string; text?: string; index?: number }
}

export type BridgeEvent =
  | { kind: 'event'; sessionId: string; event: { type: string; seq: number; data: unknown } }
  | { kind: 'status'; sessionId: string; status: 'idle' | 'running' }
  | { kind: 'ui-state'; plan: TravelPlan | null; updatedAt: string | null }
  | { kind: 'bookings'; items: import('./lib/agent').BookingItem[]; updatedAt: string | null }
  | { kind: 'document'; document: unknown }
  | { kind: 'reset' }
  | { kind: 'child-closed'; code?: number | null; signal?: string | null }

/** A chat bubble shown in the right panel. */
export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  streaming?: boolean
}
