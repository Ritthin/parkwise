import { STATUSES, VEHICLE_TYPES, type Booking, type Slot, type Vehicle } from './parking'

const PREFIX = 'pw_'
export function read<T>(key: string, fallback: T, valid?: (v: unknown) => boolean): T {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (raw == null) return fallback
    const v = JSON.parse(raw)
    if (v == null) return fallback
    return valid && !valid(v) ? fallback : (v as T)
  } catch { return fallback }
}
export function save(key: string, value: unknown) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)) } catch { /* private mode / quota — app keeps working in memory */ }
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
export const validSlots = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(s => isObj(s) && typeof s.id === 'string' && STATUSES.includes(s.status as Slot['status']) && VEHICLE_TYPES.includes(s.type as Slot['type']) && typeof s.level === 'string')
export const validBookings = (v: unknown) => Array.isArray(v) && v.every(b => isObj(b) && typeof b.id === 'string' && typeof b.slot === 'string' && typeof b.hours === 'number' && typeof b.amount === 'number' && ['Confirmed', 'Cancelled', 'Completed'].includes(b.status as Booking['status']))
export const validVehicles = (v: unknown) => Array.isArray(v) && v.every(x => isObj(x) && typeof x.name === 'string' && typeof x.plate === 'string' && VEHICLE_TYPES.includes(x.type as Vehicle['type']))
export const validTheme = (v: unknown) => v === 'dark' || v === 'light'
