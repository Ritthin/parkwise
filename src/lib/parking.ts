export type SlotStatus = 'available' | 'occupied' | 'reserved' | 'maintenance'
export type VehicleType = 'Car' | 'Bike' | 'EV'
export type Slot = { id: string; status: SlotStatus; type: VehicleType; level: string }
export type BookingStatus = 'Confirmed' | 'Cancelled' | 'Completed'
export type Booking = { id: string; slot: string; date: string; hours: number; vehicle: string; type: string; amount: number; status: BookingStatus; created: number; promo?: string; discount?: number }
export type Vehicle = { name: string; plate: string; type: VehicleType }

export const STATUSES: SlotStatus[] = ['available', 'occupied', 'reserved', 'maintenance']
export const VEHICLE_TYPES: VehicleType[] = ['Car', 'Bike', 'EV']
export const rates: Record<VehicleType, number> = { Car: 30, Bike: 10, EV: 25 }
export const MAX_HOURS = 12

export const money = (n: number) => `₹${Math.round(n)}`
const pad = (n: number) => String(n).padStart(2, '0')
export const dateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const localDate = (offsetDays = 0) => { const d = new Date(); d.setDate(d.getDate() + offsetDays); return dateStr(d) }

export const initialSlots: Slot[] = Array.from({ length: 30 }, (_, i) => ({
  id: `${String.fromCharCode(65 + Math.floor(i / 10))}${pad(i % 10 + 1)}`,
  status: ([1, 5, 8, 13, 17, 24].includes(i) ? 'occupied' : [3, 10, 20].includes(i) ? 'reserved' : [7, 26].includes(i) ? 'maintenance' : 'available') as SlotStatus,
  type: ([6, 14, 23].includes(i) ? 'EV' : [9, 18, 27].includes(i) ? 'Bike' : 'Car') as VehicleType,
  level: i < 10 ? 'Level 1' : i < 20 ? 'Level 2' : 'Level 3',
}))

export const makeSeedBookings = (): Booking[] => [
  { id: 'PW-20481', slot: 'A04', date: localDate(), hours: 2, vehicle: 'TN 01 AB 1234', type: 'Car', amount: 60, status: 'Confirmed', created: Date.now() - 3600000 },
  { id: 'PW-20463', slot: 'B02', date: localDate(-1), hours: 3, vehicle: 'TN 01 AB 1234', type: 'Car', amount: 90, status: 'Completed', created: Date.now() - 86400000 },
]
export const seedVehicles = (): Vehicle[] => [{ name: 'Daily driver', plate: 'TN 01 AB 1234', type: 'Car' }]

/** Which slot types a vehicle may use. EVs may use EV bays or regular car bays. */
export const fits = (vehicle: VehicleType, slot: VehicleType) => vehicle === slot || (vehicle === 'EV' && slot === 'Car')

export const PROMOS: Record<string, { label: string; pct: number; minHours?: number }> = {
  WISE10: { label: '10% off any booking', pct: 10 },
  LONGSTAY15: { label: '15% off bookings of 4+ hours', pct: 15, minHours: 4 },
}
export function priceFor(slotType: VehicleType, hours: number, code: string) {
  const subtotal = rates[slotType] * hours
  const key = code.trim().toUpperCase()
  const promo = PROMOS[key]
  if (!key) return { subtotal, discount: 0, total: subtotal, promo: '', error: '' }
  if (!promo) return { subtotal, discount: 0, total: subtotal, promo: '', error: 'Unknown promo code.' }
  if (promo.minHours && hours < promo.minHours) return { subtotal, discount: 0, total: subtotal, promo: '', error: `${key} needs ${promo.minHours}+ hours.` }
  const discount = Math.round(subtotal * promo.pct / 100)
  return { subtotal, discount, total: subtotal - discount, promo: key, error: '' }
}

export const normalizePlate = (p: string) => p.toUpperCase().replace(/\s+/g, ' ').trim()
export const validPlate = (p: string) => /^[A-Z0-9][A-Z0-9 -]{2,13}[A-Z0-9]$/.test(p)

/** Offline fallback used when the AI service is unavailable. */
export function heuristicPick(slots: Slot[], vehicle: VehicleType, preference: string): { slotId: string; reason: string } | null {
  const pref = preference.toLowerCase()
  const wantLevel = /level\s*([123])/.exec(pref)?.[1]
  const scored = slots
    .filter(s => s.status === 'available' && fits(vehicle, s.type))
    .map(s => {
      const n = Number(s.id.slice(1))
      let score = 100 - (s.level === 'Level 1' ? 0 : s.level === 'Level 2' ? 12 : 24) - n
      if (s.type === vehicle) score += 20
      if (vehicle === 'EV' && s.type === 'EV') score += 15
      if (wantLevel && s.level === `Level ${wantLevel}`) score += 40
      if (/quiet|far|less crowd/.test(pref)) score += (s.level === 'Level 3' ? 18 : 0)
      return { s, score }
    })
    .sort((a, b) => b.score - a.score)
  const best = scored[0]?.s
  return best ? { slotId: best.id, reason: `${best.id} on ${best.level} is free and close to the entrance route.` } : null
}

export function slotsByLevel(slots: Slot[]) {
  const levels = [...new Set(slots.map(s => s.level))]
  return levels.map(level => {
    const list = slots.filter(s => s.level === level)
    return { level, total: list.length, free: list.filter(s => s.status === 'available').length }
  })
}

export function receiptText(b: Booking) {
  return [
    'PARKWISE — DEMO PARKING RECEIPT', '--------------------------------',
    `Reference : ${b.id}`, `Slot      : ${b.slot} (${b.type})`, `Date      : ${b.date}`, `Duration  : ${b.hours} hr`, `Vehicle   : ${b.vehicle}`,
    ...(b.discount ? [`Promo     : ${b.promo} (-₹${b.discount})`] : []),
    `Amount    : ₹${b.amount}`, `Status    : ${b.status}`, '--------------------------------',
    'Demo receipt only. No real payment was taken.',
  ].join('\n')
}

export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const csvCell = (v: unknown) => {
  let s = String(v ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s // neutralise spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`
}
