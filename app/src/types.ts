/**
 * Wire shapes mirroring the deepseek-harness session-event vocabulary that the
 * bridge forwards. Only the leaf fields the UI renders are declared here.
 */

export type ActivityCategory = 'transport' | 'stay' | 'food' | 'attraction' | 'shopping' | 'activity' | 'other'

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

export interface SourceMetadata {
  sourceType: 'official' | 'maps' | 'social' | 'booking_platform' | 'weather' | 'transport' | 'ai_generated'
  sourceName?: string
  sourceUrl?: string
  retrievedAt?: string
  lastChecked?: string
  verified?: boolean
  confidence?: number
}

export type WeatherDataMode = 'forecast' | 'historical_climate'

export interface WeatherDay {
  date: string
  weatherCode?: number
  temperatureHigh?: number
  temperatureLow?: number
  feelsLikeHigh?: number
  feelsLikeLow?: number
  precipitationProbability?: number
  precipitationAmount?: number
  snowfallAmount?: number
  humidity?: number
  windSpeed?: number
  uvIndex?: number
  sunrise?: string
  sunset?: string
  temperatureRange?: number
  dataType: WeatherDataMode
  sampleYears?: number[]
}

export interface SeasonalOpportunity {
  id: string
  type: string
  name: string
  nameZh?: string
  startDate?: string
  peakStart?: string
  peakEnd?: string
  endDate?: string
  bestPeriod?: string
  bestPeriodZh?: string
  timing: 'excellent' | 'possible' | 'unlikely'
  confidence?: number
  source?: SourceMetadata
}

export interface TripWeather {
  destination: string
  location: {
    name: string
    country?: string
    admin1?: string
    latitude: number
    longitude: number
    timezone?: string
    sourceUrl?: string
  }
  startDate: string
  endDate: string
  mode: WeatherDataMode
  generatedAt: string
  days: WeatherDay[]
  seasonality: SeasonalOpportunity[]
  source: SourceMetadata
  methodology?: string
}

export type PackingCategory = 'clothing' | 'weather' | 'essentials'

export interface PackingItem {
  id: string
  labelZh: string
  labelEn: string
  category: PackingCategory
  checked: boolean
  origin: 'system' | 'user'
  /** A removed system suggestion stays as a tombstone so it is not re-added on reload. */
  dismissed?: boolean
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
