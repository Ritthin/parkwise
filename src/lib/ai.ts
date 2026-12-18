import type { Booking, Slot, Vehicle, VehicleType } from './parking'
import { localDate, rates } from './parking'

/**
 * Talks ONLY to our own serverless endpoint (/api/assistant). The Groq API key
 * lives in Vercel's environment variables and is never present in this bundle.
 */
export type AiContext = { role: 'customer' | 'admin'; slots: Slot[]; bookings: Booking[]; vehicles: Vehicle[] }
export type ChatMessage = { role: 'user' | 'assistant'; content: string }
export class AiError extends Error { constructor(public code: string, message: string) { super(message) } }

const ENDPOINT = '/api/assistant'

const ctxPayload = (c: AiContext) => ({
  role: c.role, today: localDate(), rates,
  slots: c.slots, bookings: c.bookings.slice(0, 30), vehicles: c.vehicles.slice(0, 10),
})

async function post<T>(payload: Record<string, unknown>): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 30_000)
  let res: Response
  try {
    res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: ctrl.signal })
  } catch (e) {
    throw new AiError('network', (e as Error)?.name === 'AbortError' ? 'The AI took too long to respond.' : 'Could not reach the AI service. Check your connection.')
  } finally { clearTimeout(timer) }
  let data: any = null
  const ct = res.headers.get('content-type') || ''
  if (ct.includes('application/json')) { try { data = await res.json() } catch { /* ignore */ } }
  if (!res.ok || !data) {
    // A 404 / HTML response means the /api function isn't there (plain `npm run dev` without a key, or static hosting).
    if (res.status === 404 || !data) throw new AiError('unavailable', 'The AI service is not available in this environment.')
    throw new AiError(data.error || 'error', data.message || 'The AI service returned an error.')
  }
  return data as T
}

export async function aiStatus(): Promise<boolean> {
  try {
    const res = await fetch(ENDPOINT, { method: 'GET' })
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return false
    return Boolean((await res.json()).configured)
  } catch { return false }
}

export const aiChat = (messages: ChatMessage[], ctx: AiContext) =>
  post<{ reply: string }>({ mode: 'chat', messages, context: ctxPayload(ctx) }).then(r => r.reply)

export const aiRecommend = (vehicleType: VehicleType, hours: number, preference: string, ctx: AiContext) =>
  post<{ slotId: string | null; reason: string }>({ mode: 'recommend', vehicleType, hours, preference, context: ctxPayload(ctx) })

export const aiInsights = (ctx: AiContext) =>
  post<{ insights: string }>({ mode: 'insights', context: ctxPayload(ctx) }).then(r => r.insights)
