export type Window = { usedPct: number; resetsAt?: string }

export type Reading = {
  key: string
  name: string
  ok: boolean
  error?: string
  fetchedAt: string
  windows: Record<string, Window>
  /** API orgs only: month-to-date spend, and how current the provider says it is. */
  spend?: { usd: number; asOf?: string }
}

export type Provider = 'claude' | 'codex' | 'antigravity' | 'anthropic-api' | 'openai-api'

export const isApiProvider = (provider: Provider) => provider === 'anthropic-api' || provider === 'openai-api'

export type SourceStatus = {
  id: string
  provider: Provider
  label: string
  configDir?: string
  enabled: boolean
  ok: boolean
  error?: string
  checkedAt?: string
  fixHint: string
  readings: Reading[]
  /** API orgs only: whether an Admin key is in the Keychain. */
  hasKey?: boolean
}

export type Fact = { label: string; value: string }

export type DebugSource = {
  id: string
  provider: Provider
  label: string
  enabled: boolean
  ok: boolean
  error?: string
  checkedAt?: string
  capturedAt?: string
  summary: Fact[]
  raw: Record<string, unknown> | null
}

/** A device as it reported itself when it asked for a key. */
export type WaitingDevice = { mac: string; model?: string; firmware?: string; width?: number; height?: number; at: string }

export type RegisteredDevice = { mac: string; friendlyId: string; approvedAt: string }

export type CheckIn = { at: string; batteryVoltage?: number; rssi?: number; firmware?: string; model?: string }

export type DeviceView = {
  /** The address to enter as the device's server, or null when this Mac has no home-network address. */
  serverUrl: string | null
  waiting?: WaitingDevice
  registered?: RegisteredDevice
  lastCheckIn?: CheckIn
}

export type ScreenRow = {
  name: string
  session?: number
  session_reset?: string
  weekly?: number
  weekly_reset?: string
  spend?: string
}

/** The image the device receives, with the rows and title time it was drawn from. `name` is null before the first draw. */
export type ScreenView = { name: string | null; rows: ScreenRow[]; updated: string | null }

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `The server answered ${res.status}`)
  return data as T
}

export const formatTime = (iso?: string) => (iso ? new Date(iso).toLocaleString() : '')

export const formatUsd = (usd: number) => `$${usd.toFixed(2)}`
